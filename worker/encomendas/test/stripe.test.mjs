// O webhook da Stripe (docs/ENCOMENDAS.md, §5 e §9): a assinatura, a idempotência, cada evento, as entregas repetidas
// ao mesmo tempo, o Multibanco no GET /encomenda e o travão do «Falta pagar».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../index.js';
import {
  envWorker, redeFalsa, pedir, registar, pedidoDoSite, pedidoParaLevantar, clienteValido, lerDoObjecto, webhook, assinarTeste,
  eventoDaSessao, eventoMultibanco, eventoReembolso, eventoReembolsoFalhado, bearer, MB, LOJA_EMAIL, SEGREDO_WEBHOOK, ORIGEM,
} from './ajuda.mjs';

async function comRede(fn, opcoes = {}) {
  const rede = redeFalsa(opcoes);
  try { return await fn(rede); } finally { rede.repor(); }
}
const assuntos = (env) => env.EMAIL.enviados.map((m) => `${m.to} | ${m.subject}`);
const paraCliente = (env) => env.EMAIL.enviados.filter((m) => m.to === 'cliente@exemplo.pt');
const paraLoja = (env) => env.EMAIL.enviados.filter((m) => m.to === LOJA_EMAIL);
const verEncomenda = (env, e, c, s) => pedir(worker, env, 'GET', `/encomenda?e=${e}&c=${c}${s ? `&s=${s}` : ''}`, { cabecalhos: { Origin: ORIGEM } });

test('a assinatura: sem ela, errada ou velha, 400; sem o segredo no Worker, 503', () => comRede(async () => {
  const env = envWorker();
  const corpo = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: {} } });
  const mandar = (cab, e = env) => worker.fetch(new Request('https://w.test/stripe/webhook', { method: 'POST', body: corpo, headers: cab ? { 'stripe-signature': cab } : {} }), e);
  assert.equal((await mandar(null)).status, 400);
  const t = Math.floor(Date.now() / 1000);
  assert.equal((await mandar(`t=${t},v1=${await assinarTeste(corpo, t, 'whsec_outro')}`)).status, 400);
  const velho = t - 301;
  assert.equal((await mandar(`t=${velho},v1=${await assinarTeste(corpo, velho, SEGREDO_WEBHOOK)}`)).status, 400);
  // várias v1 (a Stripe a rodar o segredo): basta uma certa
  const boa = await assinarTeste(corpo, t, SEGREDO_WEBHOOK);
  assert.equal((await mandar(`t=${t},v1=${'0'.repeat(64)},v1=${boa}`)).status, 200);
  assert.equal((await mandar(`t=${t},v1=${boa}`, envWorker({ STRIPE_WEBHOOK_SECRET: '' }))).status, 503);
}));

test('pago com cartão: «paga», o email ao cliente e à loja, a marca do evento; a reentrega não repete nada', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, sessao } = await registar(worker, env, pedidoDoSite({ pagamento: 'cartao' }));
  rede.stripe.completar(sessao, { pi: 'pi_cartao' });
  const ev = eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: 'pi_cartao', metodo: 'card' });
  const r = await webhook(worker, env, ev);
  assert.equal(r.status, 200, r.texto);
  const enc = await lerDoObjecto(env, encomenda);
  assert.equal(enc.estado, 'paga');
  assert.equal(enc.stripe.payment_intent, 'pi_cartao');
  assert.ok(enc.stripe.pago_em);
  assert.deepEqual(enc.historico.map((h) => [h.estado, h.por]), [['pendente', 'site'], ['paga', 'stripe']]);
  assert.equal(await env.ORDERS.get('pi:pi_cartao'), encomenda);
  assert.equal(await env.ORDERS.get(`evt:${ev.id}`), '1');
  assert.deepEqual(assuntos(env).sort(), [
    `cliente@exemplo.pt | Encomenda paga — ${encomenda}`,
    `${LOJA_EMAIL} | Nova encomenda paga ${encomenda} — 34,80 €`,
  ]);
  assert.equal(enc.avisos.paga.cliente, 'enviado');
  assert.equal(enc.avisos.paga.loja, 'enviado');
  const outra = await webhook(worker, env, ev);
  assert.equal(outra.texto, 'repetido');
  // o mesmo facto noutro evento (async_payment_succeeded) não manda outra vez
  await webhook(worker, env, eventoDaSessao('async_payment_succeeded', encomenda, sessao, { paga: true, pi: 'pi_cartao', metodo: 'card' }));
  assert.equal(env.EMAIL.enviados.length, 2);
}));

test('o Multibanco: a referência no requires_action, «Falta pagar» uma vez, o GET /encomenda mostra-a, e o pagamento depois', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, chave, sessao } = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb' });
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb', metodo: 'multibanco' }))).status, 200);
  assert.equal((await lerDoObjecto(env, encomenda)).estado, 'pendente');
  assert.equal(env.EMAIL.enviados.length, 0, 'sem referência ainda, nada sai');

  assert.equal((await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb' }))).status, 200);
  const enc = await lerDoObjecto(env, encomenda);
  assert.deepEqual(enc.stripe.multibanco, { entidade: '12345', referencia: '123 456 789', validade: MB.expires_at, url: MB.hosted_voucher_url });
  assert.deepEqual(assuntos(env), [`cliente@exemplo.pt | Falta pagar: referência Multibanco da encomenda ${encomenda}`]);
  const texto = env.EMAIL.enviados[0].text;
  assert.match(texto, /Entidade: 12345/);
  assert.match(texto, /Referência: 123 456 789/);
  assert.match(texto, /Valor: 34,80 €/);
  assert.equal(env.EMAIL.enviados[0].replyTo, LOJA_EMAIL);

  const vista = await verEncomenda(env, encomenda, chave);
  assert.deepEqual(vista.json.multibanco, { entidade: '12345', referencia: '123 456 789', validade: MB.expires_at });
  // outro requires_action (a Stripe a repetir o facto) não manda outro email
  await webhook(worker, env, eventoMultibanco(encomenda, { pi: 'pi_mb' }));
  assert.equal(env.EMAIL.enviados.length, 1);

  await webhook(worker, env, eventoDaSessao('async_payment_succeeded', encomenda, sessao, { paga: true, pi: 'pi_mb', metodo: 'multibanco' }));
  const paga = await lerDoObjecto(env, encomenda);
  assert.equal(paga.estado, 'paga');
  assert.equal(paraCliente(env).length, 2);
  assert.equal(paraLoja(env).length, 1);
  assert.match(paraLoja(env)[0].text, /Pagamento: Multibanco · Stripe: pi_mb/);
  const depois = await verEncomenda(env, encomenda, chave);
  assert.equal(depois.json.estado, 'paga');
  assert.equal(depois.json.multibanco, undefined);
}));

test('duas entregas ao mesmo tempo (o requires_action e a sessão completa) mandam o «Falta pagar» UMA vez', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, sessao } = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb2' });
  // as duas entregas chegam juntas: as duas pedem o «Falta pagar», e só a que reserva o aviso o manda
  const mb = eventoMultibanco(encomenda, { pi: 'pi_mb2' });
  const completa = eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb2', metodo: 'multibanco' });
  const [a, b] = await Promise.all([webhook(worker, env, mb), webhook(worker, env, completa)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 503], 'a segunda vê a reserva e pede reentrega');
  assert.equal(paraCliente(env).length, 1, 'um só «Falta pagar»');
  // a entrega que viu a reserva pede outra entrega (503); a reentrega acaba sem mandar nada
  for (const [r, ev] of [[a, mb], [b, completa]]) if (r.status === 503) assert.equal((await webhook(worker, env, ev)).status, 200);
  assert.equal(paraCliente(env).length, 1);
  // a mesma entrega duas vezes ao mesmo tempo também
  await Promise.all([webhook(worker, env, mb), webhook(worker, env, mb)]);
  assert.equal(paraCliente(env).length, 1);
  assert.equal((await lerDoObjecto(env, encomenda)).avisando, undefined, 'nenhuma reserva fica para trás');
}));

test('o «Falta pagar» sem a ligação ao email não se dá como mandado: o evento seguinte manda-o', () => comRede(async (rede) => {
  const env = envWorker();
  const email = env.EMAIL;
  const { encomenda, sessao } = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(sessao, { paga: false, pi: 'pi_mb3' });
  env.EMAIL = undefined;
  const ev = eventoMultibanco(encomenda, { pi: 'pi_mb3' });
  assert.equal((await webhook(worker, env, ev)).status, 200);
  assert.equal(await env.ORDERS.get(`evt:${ev.id}`), null, 'sem a marca: o evento pode voltar');
  env.EMAIL = email;
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { pi: 'pi_mb3', metodo: 'multibanco' }));
  assert.equal(paraCliente(env).length, 1);
}));

test('o travão do «Falta pagar»: 3 por endereço por dia', () => comRede(async (rede) => {
  const env = envWorker();
  for (let i = 0; i < 4; i++) {
    const { encomenda, sessao } = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco', cliente: clienteValido({ email: 'Cliente@Exemplo.pt' }) }));
    rede.stripe.completar(sessao, { paga: false, pi: `pi_t${i}` });
    await webhook(worker, env, eventoMultibanco(encomenda, { pi: `pi_t${i}` }));
    if (i === 3) assert.match((await lerDoObjecto(env, encomenda)).avisos.porPagar.cliente, /^travado/);
  }
  assert.equal(paraCliente(env).length, 3);
}));

test('falhou e expirou mudam a pendente sem emails; um evento atrasado nunca rebaixa', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env);
  await webhook(worker, env, eventoDaSessao('async_payment_failed', a.encomenda, a.sessao));
  assert.equal((await lerDoObjecto(env, a.encomenda)).estado, 'falhou');
  const b = await registar(worker, env);
  await webhook(worker, env, eventoDaSessao('expired', b.encomenda, b.sessao));
  assert.equal((await lerDoObjecto(env, b.encomenda)).estado, 'expirou');
  assert.equal(env.EMAIL.enviados.length, 0);
  const c = await registar(worker, env);
  rede.stripe.completar(c.sessao, { pi: 'pi_c' });
  await webhook(worker, env, eventoDaSessao('completed', c.encomenda, c.sessao, { paga: true, pi: 'pi_c' }));
  await webhook(worker, env, eventoDaSessao('expired', c.encomenda, c.sessao));
  await webhook(worker, env, eventoDaSessao('async_payment_failed', c.encomenda, c.sessao));
  assert.equal((await lerDoObjecto(env, c.encomenda)).estado, 'paga');
  // um pagamento que chega a uma «expirou» ainda a põe paga
  rede.stripe.completar(b.sessao, { pi: 'pi_b' });
  await webhook(worker, env, eventoDaSessao('async_payment_succeeded', b.encomenda, b.sessao, { paga: true, pi: 'pi_b' }));
  assert.equal((await lerDoObjecto(env, b.encomenda)).estado, 'paga');
}));

test('pago depois de anulada: o estado fica, o histórico diz que é para devolver e só a loja é avisada', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, sessao } = await registar(worker, env);
  const anular = await pedir(worker, env, 'POST', `/painel/encomendas/${encomenda}/estado`, { corpo: { estado: 'anulada', por: 'loja', avisar: false }, cabecalhos: { Authorization: `Bearer ${env.PAINEL_SEGREDO}` } });
  assert.equal(anular.status, 200, anular.texto);
  rede.stripe.sessoes.get(sessao).status = 'open';   // pagou nesse instante
  rede.stripe.completar(sessao, { pi: 'pi_tarde' });
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: 'pi_tarde' }));
  const enc = await lerDoObjecto(env, encomenda);
  assert.equal(enc.estado, 'anulada');
  assert.match(enc.historico.at(-1).nota, /depois de a encomenda ser anulada/);
  assert.deepEqual(assuntos(env), [`${LOJA_EMAIL} | Pagamento numa encomenda anulada: ${encomenda} — 34,80 €`]);
}));

test('reembolsos: o parcial fica no histórico; o total põe «reembolsada» e avisa o cliente e a loja (pelo índice pi:)', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, sessao } = await registar(worker, env);
  rede.stripe.completar(sessao, { pi: 'pi_r' });
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: 'pi_r' }));
  const antes = env.EMAIL.enviados.length;
  await webhook(worker, env, eventoReembolso(encomenda, { pi: 'pi_r', devolvido: 1000, total: 3480, metadata: {} }));
  let enc = await lerDoObjecto(env, encomenda);
  assert.equal(enc.estado, 'paga');
  assert.match(enc.historico.at(-1).nota, /Reembolso parcial: 10,00 €/);
  assert.equal(env.EMAIL.enviados.length, antes);
  await webhook(worker, env, eventoReembolso(encomenda, { pi: 'pi_r', devolvido: 3480, total: 3480, metadata: {} }));
  enc = await lerDoObjecto(env, encomenda);
  assert.equal(enc.estado, 'reembolsada');
  assert.deepEqual(assuntos(env).slice(antes).sort(), [
    `cliente@exemplo.pt | Reembolso feito — encomenda ${encomenda}`,
    `${LOJA_EMAIL} | Reembolso feito: ${encomenda} — 34,80 €`,
  ]);
}));

/* Uma encomenda paga (34,80 €), com o dinheiro na Stripe. */
async function paga(rede) {
  const env = envWorker();
  const x = await registar(worker, env);
  rede.stripe.completar(x.sessao, { pi: 'pi_1' });
  await webhook(worker, env, eventoDaSessao('completed', x.encomenda, x.sessao, { paga: true }));
  return { env, ...x, ler: () => lerDoObjecto(env, x.encomenda) };
}

test('refund.failed, dias depois de a Stripe dar o reembolso como feito: a loja é avisada, uma vez, e o histórico di-lo', () => comRede(async (rede) => {
  const { env, encomenda, ler } = await paga(rede);
  await webhook(worker, env, eventoReembolso(encomenda, { devolvido: 3480, total: 3480 }));
  const antes = env.EMAIL.enviados.length;
  // feito no Dashboard: sem a nossa metadata, chega cá pelo índice do pagamento
  const falhou = eventoReembolsoFalhado(encomenda, { metadata: {} });
  assert.deepEqual(await webhook(worker, env, falhou), { status: 200, texto: 'ok' });
  const enc = await ler();
  assert.equal(enc.estado, 'reembolsada');
  assert.deepEqual(enc.stripe.reembolsos_falhados.map((f) => ({ ...f, em: 'x' })), [{ id: 're_1', valor_cents: 3480, em: 'x', razao: 'expired_or_canceled_card' }]);
  assert.equal(enc.historico.at(-1).nota, 'O reembolso de 34,80 € falhou, e o cliente não recebeu o dinheiro. É preciso devolvê-lo de outra forma.');
  assert.deepEqual(assuntos(env).slice(antes), [`${LOJA_EMAIL} | O reembolso falhou: ${encomenda} — 34,80 €`], 'só à loja');
  // o mesmo evento outra vez, e outro do mesmo reembolso: nem histórico, nem email
  await webhook(worker, env, falhou);
  await webhook(worker, env, eventoReembolsoFalhado(encomenda));
  assert.deepEqual([(await ler()).historico.length, env.EMAIL.enviados.length], [enc.historico.length, antes + 1]);
  // o de outro pagamento não é desta encomenda
  assert.equal((await webhook(worker, env, eventoReembolsoFalhado(encomenda, { pi: 'pi_doutro', re: 're_doutro' }))).texto, 'ignorado');
}));

const reembolsar = (env, encomenda) => pedir(worker, env, 'POST', `/painel/encomendas/${encomenda}/reembolso`, { corpo: { por: 'loja' }, cabecalhos: bearer() });

test('o reembolso pedido no painel que falha antes de a encomenda ficar «reembolsada»: pode pedir-se outra vez, e cada falha avisa', () => comRede(async (rede) => {
  const { env, encomenda, ler } = await paga(rede);
  rede.stripe.estadoReembolso = 'pending';
  for (const vez of [1, 2]) {
    const pedido = await reembolsar(env, encomenda);
    assert.equal(pedido.status, 200, `vez ${vez}: ${pedido.texto}`);
    assert.equal(rede.stripe.reembolsos.length, vez, 'outra chave: a Stripe faz um reembolso novo');
    const re = rede.stripe.reembolsos.at(-1);
    re.status = 'failed';
    assert.equal((await webhook(worker, env, eventoReembolsoFalhado(encomenda, { re: re.id, razao: 'insufficient_funds' }))).status, 200);
    const enc = await ler();
    assert.deepEqual([enc.estado, enc.stripe.reembolso.estado, enc.stripe.reembolsos_falhados.length], ['paga', 'failed', vez]);
    assert.equal(assuntos(env).filter((a) => a.includes('O reembolso falhou')).length, vez);
  }
}));

test('o refund.failed que chega antes de o painel gravar o pedido: o reembolso não fica «pedido»', () => comRede(async (rede) => {
  const { env, encomenda } = await paga(rede);
  rede.stripe.estadoReembolso = 'pending';
  const responder = rede.stripe.responder;
  rede.stripe.responder = async (...pedido) => {
    const r = await responder(...pedido);
    await webhook(worker, env, eventoReembolsoFalhado(encomenda, { re: rede.stripe.reembolsos.at(-1).id }));
    return r;
  };
  const r = await reembolsar(env, encomenda);
  assert.deepEqual([r.status, r.json.stripe.reembolso.estado], [200, 'failed']);
}));

test('o «O reembolso falhou» que não seguiu vai na reentrega, e o histórico não se repete', () => comRede(async (rede) => {
  const { env, encomenda, ler } = await paga(rede);
  await webhook(worker, env, eventoReembolso(encomenda, { devolvido: 3480, total: 3480 }));
  const antes = env.EMAIL.enviados.length;
  const falhou = eventoReembolsoFalhado(encomenda);
  env.EMAIL.falhar = () => true;
  assert.equal((await webhook(worker, env, falhou)).status, 500);
  const linhas = (await ler()).historico.length;
  env.EMAIL.falhar = null;
  assert.equal((await webhook(worker, env, falhou)).status, 200);
  assert.deepEqual([(await ler()).historico.length, env.EMAIL.enviados.length], [linhas, antes + 1]);
}));

test('só as sessões deste Worker: outra sessão com o mesmo número ignora-se; uma encomenda que ainda não se vê pede reentrega', () => comRede(async () => {
  const env = envWorker();
  const { encomenda } = await registar(worker, env);
  const outra = await webhook(worker, env, eventoDaSessao('completed', encomenda, 'cs_test_de_outra_integracao', { paga: true }));
  assert.equal(outra.texto, 'ignorado');
  assert.equal((await lerDoObjecto(env, encomenda)).estado, 'pendente');
  const cedo = await webhook(worker, env, eventoDaSessao('completed', 'WS-20261215-ABCDEF', 'cs_test_x', { paga: true }));
  assert.equal(cedo.status, 409);
  const tarde = await webhook(worker, env, { ...eventoDaSessao('completed', 'WS-20261215-ABCDEF', 'cs_test_x', { paga: true }), created: Math.floor(Date.now() / 1000) - 7200 });
  assert.equal(tarde.status, 200);
  assert.equal(tarde.texto, 'sem encomenda');
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', 'nao-e-nosso', 'cs_test_y', { paga: true }))).texto, 'sem encomenda');
}));

test('um email que falha: 500 para a Stripe reentregar, e na reentrega só esse destinatário', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, sessao } = await registar(worker, env);
  rede.stripe.completar(sessao, { pi: 'pi_f' });
  env.EMAIL.falhar = (m) => m.to === LOJA_EMAIL;
  const ev = eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: 'pi_f' });
  assert.equal((await webhook(worker, env, ev)).status, 500);
  assert.equal((await lerDoObjecto(env, encomenda)).estado, 'paga', 'o estado grava-se antes do email');
  assert.equal(paraCliente(env).length, 1);
  env.EMAIL.falhar = null;
  assert.equal((await webhook(worker, env, ev)).status, 200);
  assert.equal(paraCliente(env).length, 1, 'o cliente não recebe outra vez');
  assert.equal(paraLoja(env).length, 1);
  assert.deepEqual((await lerDoObjecto(env, encomenda)).avisos.paga, { em: (await lerDoObjecto(env, encomenda)).avisos.paga.em, cliente: 'enviado', loja: 'enviado' });
}));

test('em inglês: o cliente recebe em inglês; a loja recebe sempre em português', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, sessao } = await registar(worker, env, pedidoDoSite({ lingua: 'en', pagamento: 'paypal' }));
  rede.stripe.completar(sessao, { pi: 'pi_en' });
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: 'pi_en', metodo: 'paypal' }));
  const [cliente] = paraCliente(env);
  assert.equal(cliente.subject, `Order paid — ${encomenda}`);
  assert.match(cliente.text, /2 × Ceramic sardine tin \(Red\) — €29\.80/);
  assert.match(cliente.text, /Shipping \(CTT\): €5\.00/);
  assert.match(cliente.text, /We ship in 2 to 4 working days\./);
  assert.match(cliente.html, /<html lang="en-GB"/);
  const [loja] = paraLoja(env);
  assert.equal(loja.subject, `Nova encomenda paga ${encomenda} — 34,80 €`);
  assert.match(loja.text, /2 × Lata de cerâmica \(Vermelho\) — 29,80 €/);
  assert.match(loja.text, /Língua: inglês/);
  assert.match(loja.text, /Pagamento: PayPal/);
  assert.match(loja.html, /<html lang="pt-PT"/);
}));

test('levantar na loja, pago: o cliente sabe onde levantar e que avisamos quando estiver pronta', () => comRede(async (rede) => {
  const env = envWorker();
  const { encomenda, sessao } = await registar(worker, env, pedidoParaLevantar({ pagamento: 'cartao' }));
  rede.stripe.completar(sessao, { pi: 'pi_l' });
  await webhook(worker, env, eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: 'pi_l', metodo: 'card' }));
  const [cliente] = paraCliente(env);
  assert.match(cliente.text, /Levanta na World In Shop I, Rua 5 de Outubro, 71, 8200-109 Albufeira\. Avisamos quando estiver pronta\./);
  assert.doesNotMatch(cliente.text, /Enviamos em/);
  const [loja] = paraLoja(env);
  assert.match(loja.text, /Levanta na World In Shop I/);
  assert.doesNotMatch(loja.text, /Morada:/);
}));
