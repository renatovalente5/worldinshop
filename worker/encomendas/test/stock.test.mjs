// O stock (docs/ENCOMENDAS.md, §10): o GET /stock do site, as rotas do painel, a reserva no /checkout, e o ciclo de uma
// encomenda (vender, libertar, repor) pelo estado dela — com a Stripe, o «desistir» e o painel —, as entregas repetidas e
// as avarias.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../index.js';
import {
  envWorker, redeFalsa, pedir, registar, pedidoDoSite, clienteValido, lerDoObjecto, webhook, bearer,
  eventoDaSessao, eventoMultibanco, eventoReembolso, eventoReembolsoFalhado, MB, ORIGEM,
} from './ajuda.mjs';
import { reservadoDe, esgotadosDe, RE_LINHA } from '../stock.js';

async function comRede(fn, opcoes = {}) {
  const rede = redeFalsa(opcoes);
  try { return await fn(rede); } finally { rede.repor(); }
}
const site = { Origin: ORIGEM };
const LATA = 'lata-de-ceramica+vermelho';
const MALA = 'mala-pequena';
const painel = (env, metodo, corpo) => pedir(worker, env, metodo, '/painel/stock', { corpo, cabecalhos: bearer() });
const contar = (env, mudancas) => painel(env, 'PUT', { mudancas, por: 'loja@exemplo.pt' });
const lerStock = async (env) => (await painel(env, 'GET')).json;
const esgotados = async (env) => (await pedir(worker, env, 'GET', '/stock', { cabecalhos: site })).json.esgotados;
const checkout = (env, corpo) => pedir(worker, env, 'POST', '/checkout', { corpo, cabecalhos: site });
/* O objeto do stock por dentro (as reservas e as marcas). */
const dentro = (env) => env.STOCK.instancias.get('loja').ctx.dados;
const pago = (encomenda, sessao) => eventoDaSessao('completed', encomenda, sessao, { paga: true, pi: `pi_${encomenda.slice(-6)}`, metodo: 'card' });

test('as contas: os ids das linhas, o reservado (sem as reservas que acabaram) e o esgotado', () => {
  for (const id of ['mala-pequena', 'mel-do-algarve~250g', 'lata-de-ceramica+vermelho', 'cha-em-lata~30g+pastel-de-nata']) assert.ok(RE_LINHA.test(id), id);
  for (const id of ['', 'Mala', 'mala pequena', 'mala~', '+azul', 'a~b~c', '../x', 'mala-']) assert.ok(!RE_LINHA.test(id), id);
  const reservas = { 'WS-1': { linhas: { a: 1, b: 2 }, ate: 2000 }, 'WS-2': { linhas: { a: 3 }, ate: 1000 }, 'WS-3': { linhas: { a: 1 }, ate: 3000 } };
  assert.deepEqual(reservadoDe(reservas, 1500), { a: 2, b: 2 });
  assert.deepEqual(reservadoDe(reservas, 1500, 'WS-1'), { a: 1 });
  assert.deepEqual(esgotadosDe({ a: 2, b: 3, c: 0 }, { a: 2, b: 1 }), ['a', 'c']);
});

test('GET /stock: sem contas, nada esgotado; com CORS do site e 15 s de cache; sem Origin (o build) também; 403 a outra origem', () => comRede(async () => {
  const env = envWorker();
  const r = await pedir(worker, env, 'GET', '/stock', { cabecalhos: site });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { esgotados: [] });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGEM);
  assert.equal(r.headers.get('Cache-Control'), 'public, max-age=15');
  const semOrigem = await pedir(worker, env, 'GET', '/stock');
  assert.equal(semOrigem.status, 200);
  assert.equal(semOrigem.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await pedir(worker, env, 'GET', '/stock', { cabecalhos: { Origin: 'https://outro.example' } })).status, 403);
  assert.equal((await pedir(worker, env, 'POST', '/stock', { corpo: {}, cabecalhos: site })).status, 405);
  assert.equal((await pedir(worker, env, 'OPTIONS', '/stock', { cabecalhos: { ...site, 'Access-Control-Request-Method': 'GET' } })).status, 204);
  // sem a ligação STOCK (um Worker antigo): nada está esgotado
  assert.deepEqual((await pedir(worker, envWorker({ STOCK: undefined }), 'GET', '/stock', { cabecalhos: site })).json, { esgotados: [] });
}));

test('o painel: contar, ler, deixar de contar; as recusas; sem o segredo, 401', () => comRede(async () => {
  const env = envWorker();
  assert.deepEqual(await lerStock(env), { contas: {}, reservado: {} });
  const r = await contar(env, [{ id: LATA, antes: null, depois: 3 }, { id: MALA, antes: null, depois: 0 }]);
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.json, { contas: { [LATA]: 3, [MALA]: 0 }, reservado: {}, ajustadas: [] });
  assert.deepEqual(await lerStock(env), { contas: { [LATA]: 3, [MALA]: 0 }, reservado: {} });
  assert.deepEqual(await esgotados(env), [MALA]);
  // sem número: deixa de se contar (e de estar esgotada)
  await contar(env, [{ id: MALA, antes: 0, depois: null }]);
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 3 });
  assert.deepEqual(await esgotados(env), []);
  for (const mau of [
    {}, { mudancas: [] }, { mudancas: 'x' },
    { mudancas: [{ id: 'Lata', antes: null, depois: 1 }] },
    { mudancas: [{ id: LATA, antes: null, depois: -1 }] },
    { mudancas: [{ id: LATA, antes: null, depois: 1.5 }] },
    { mudancas: [{ id: LATA, antes: null, depois: 100000 }] },
    { mudancas: [{ id: LATA, antes: '3', depois: 1 }] },
    { mudancas: [{ id: LATA, antes: 3, depois: 1 }, { id: LATA, antes: 1, depois: 2 }] },
  ]) assert.equal((await painel(env, 'PUT', mau)).status, 400, JSON.stringify(mau));
  assert.equal((await painel(env, 'POST', { mudancas: [] })).status, 405);
  assert.equal((await pedir(worker, env, 'GET', '/painel/stock', { cabecalhos: bearer('outro-segredo-qualquer') })).status, 401);
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 3 }, 'as recusas não mudaram nada');
}));

test('o painel muda por cima de uma venda que entrou entretanto: leu 5, escreveu 6, vendeu-se 1 → 5', () => comRede(async (rede) => {
  const env = envWorker();
  await contar(env, [{ id: LATA, antes: null, depois: 5 }]);
  const a = await registar(worker, env, pedidoDoSite({ linhas: [{ id: LATA, qtd: 1 }] }));
  rede.stripe.completar(a.sessao);
  assert.equal((await webhook(worker, env, pago(a.encomenda, a.sessao))).status, 200);
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 4 });
  const r = await contar(env, [{ id: LATA, antes: 5, depois: 6 }]);
  assert.deepEqual(r.json.contas, { [LATA]: 5 });
  assert.deepEqual(r.json.ajustadas, [{ id: LATA, pedido: 6, ficou: 5 }]);
  // o que leu é o de agora: fica o que escreveu
  assert.deepEqual((await contar(env, [{ id: LATA, antes: 5, depois: 2 }])).json, { contas: { [LATA]: 2 }, reservado: {}, ajustadas: [] });
}));

test('o /checkout reserva as peças contadas; a última vai para um só; «esgotou» e «só há» nas duas línguas', () => comRede(async () => {
  const env = envWorker();
  await contar(env, [{ id: LATA, antes: null, depois: 2 }]);
  const a = await checkout(env, pedidoDoSite());   // 2 latas
  assert.equal(a.status, 200, a.texto);
  assert.deepEqual((await lerStock(env)).reservado, { [LATA]: 2 });
  assert.deepEqual(await esgotados(env), [LATA], 'reservadas todas: esgotada para os outros');
  const b = await checkout(env, pedidoDoSite({ linhas: [{ id: LATA, qtd: 1 }] }));
  assert.equal(b.status, 409);
  assert.equal(b.json.erro, '«Lata de cerâmica (Vermelho)» esgotou entretanto. Tire essa peça do cesto para continuar.');
  assert.equal(b.json.campo, 'stock');
  assert.deepEqual(b.json.esgotados, [{ id: LATA, ha: 0 }]);
  // nada se gravou nem se abriu na Stripe por ela
  assert.equal([...env.ORDERS.dados.keys()].filter((k) => k.startsWith('order:')).length, 1);
  // mais do que há: «só há»
  await contar(env, [{ id: LATA, antes: 2, depois: 3 }]);
  const c = await checkout(env, pedidoDoSite({ lingua: 'en', linhas: [{ id: LATA, qtd: 2 }] }));
  assert.equal(c.status, 409);
  assert.equal(c.json.erro, 'Only 1 left of “Ceramic sardine tin (Red)”. Change the quantity to continue.');
  assert.deepEqual(c.json.esgotados, [{ id: LATA, ha: 1 }]);
  // a que não se conta vende-se sempre, com a contada que ainda há
  const d = await checkout(env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 7 }, { id: LATA, qtd: 1 }] }));
  assert.equal(d.status, 200, d.texto);
  assert.deepEqual((await lerStock(env)).reservado, { [LATA]: 3, [MALA]: 7 });
}));

test('dois /checkout ao mesmo tempo pela última peça: só um a leva', () => comRede(async () => {
  const env = envWorker();
  await contar(env, [{ id: MALA, antes: null, depois: 1 }]);
  const pedido = () => checkout(env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 1 }] }));
  const r = await Promise.all([pedido(), pedido(), pedido()]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409, 409]);
}));

test('pago: desconta e a reserva sai; a reentrega e os eventos seguintes não descontam outra vez', () => comRede(async (rede) => {
  const env = envWorker();
  await contar(env, [{ id: LATA, antes: null, depois: 2 }, { id: MALA, antes: null, depois: 5 }]);
  const a = await registar(worker, env, pedidoDoSite({ linhas: [{ id: LATA, qtd: 2 }, { id: MALA, qtd: 1 }] }));
  rede.stripe.completar(a.sessao);
  const ev = pago(a.encomenda, a.sessao);
  assert.equal((await webhook(worker, env, ev)).status, 200);
  assert.deepEqual(await lerStock(env), { contas: { [LATA]: 0, [MALA]: 4 }, reservado: {} });
  assert.deepEqual(await esgotados(env), [LATA]);
  assert.equal((await webhook(worker, env, ev)).status, 200);
  assert.equal((await webhook(worker, env, { ...ev, id: `${ev.id}_outro` })).status, 200);
  assert.equal((await webhook(worker, env, eventoDaSessao('expired', a.encomenda, a.sessao))).status, 200);
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 0, [MALA]: 4 });
  // o painel marca-a enviada: nada muda no stock
  assert.equal((await pedir(worker, env, 'POST', `/painel/encomendas/${a.encomenda}/estado`, { corpo: { estado: 'enviada', por: 'loja' }, cabecalhos: bearer() })).status, 200);
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 0, [MALA]: 4 });
}));

test('por pagar: a página expirou, falhou, ou a pessoa desistiu — a reserva sai e as contas ficam', () => comRede(async (rede) => {
  const env = envWorker();
  await contar(env, [{ id: MALA, antes: null, depois: 3 }]);
  const um = { linhas: [{ id: MALA, qtd: 1 }] };
  const a = await registar(worker, env, pedidoDoSite(um));
  const b = await registar(worker, env, pedidoDoSite(um));
  const c = await registar(worker, env, pedidoDoSite(um));
  assert.deepEqual((await lerStock(env)).reservado, { [MALA]: 3 });
  assert.equal((await webhook(worker, env, eventoDaSessao('expired', a.encomenda, a.sessao))).status, 200);
  assert.equal((await lerDoObjecto(env, a.encomenda)).estado, 'expirou');
  assert.deepEqual((await lerStock(env)).reservado, { [MALA]: 2 });
  rede.stripe.completar(b.sessao, { paga: false });
  assert.equal((await webhook(worker, env, eventoDaSessao('async_payment_failed', b.encomenda, b.sessao))).status, 200);
  assert.deepEqual((await lerStock(env)).reservado, { [MALA]: 1 });
  const d = await pedir(worker, env, 'POST', '/encomenda/desistir', { corpo: { e: c.encomenda, c: c.chave }, cabecalhos: site });
  assert.equal(d.json.estado, 'expirou');
  assert.deepEqual(await lerStock(env), { contas: { [MALA]: 3 }, reservado: {} });
  // expirou e pagou depois (um Multibanco pago no último dia): desconta na mesma
  rede.stripe.completar(a.sessao);
  assert.equal((await webhook(worker, env, eventoDaSessao('async_payment_succeeded', a.encomenda, a.sessao, { paga: true }))).status, 200);
  assert.equal((await lerDoObjecto(env, a.encomenda)).estado, 'paga');
  assert.deepEqual((await lerStock(env)).contas, { [MALA]: 2 });
}));

test('anulada pelo painel: antes de paga liberta a reserva; depois de paga repõe — uma vez, também se for reembolsada', () => comRede(async (rede) => {
  const env = envWorker();
  await contar(env, [{ id: LATA, antes: null, depois: 4 }]);
  const estado = (id, e) => pedir(worker, env, 'POST', `/painel/encomendas/${id}/estado`, { corpo: { estado: e, por: 'loja' }, cabecalhos: bearer() });
  const a = await registar(worker, env, pedidoDoSite());   // 2 latas
  assert.equal((await estado(a.encomenda, 'anulada')).status, 200);
  assert.deepEqual(await lerStock(env), { contas: { [LATA]: 4 }, reservado: {} });
  const b = await registar(worker, env, pedidoDoSite());
  rede.stripe.completar(b.sessao);
  await webhook(worker, env, pago(b.encomenda, b.sessao));
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 2 });
  // entretanto a loja vendeu uma na loja e acertou: 1
  await contar(env, [{ id: LATA, antes: 2, depois: 1 }]);
  assert.equal((await estado(b.encomenda, 'anulada')).status, 200);
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 3 }, 'as duas da encomenda voltaram');
  // o reembolso dessa anulada (o dinheiro tinha entrado) não repõe outra vez
  await webhook(worker, env, eventoReembolso(b.encomenda, { pi: `pi_${b.encomenda.slice(-6)}`, devolvido: 3480, total: 3480 }));
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 3 });
  // paga e reembolsada pela Stripe: repõe
  const c = await registar(worker, env, pedidoDoSite());
  rede.stripe.completar(c.sessao);
  await webhook(worker, env, pago(c.encomenda, c.sessao));
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 1 });
  await webhook(worker, env, eventoReembolso(c.encomenda, { pi: `pi_${c.encomenda.slice(-6)}`, devolvido: 3480, total: 3480 }));
  assert.equal((await lerDoObjecto(env, c.encomenda)).estado, 'reembolsada');
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 3 });
  // o reembolso que falha dias depois não muda as contas: a peça voltou para a loja
  assert.equal((await webhook(worker, env, eventoReembolsoFalhado(c.encomenda, { pi: `pi_${c.encomenda.slice(-6)}` }))).texto, 'ok');
  assert.deepEqual((await lerStock(env)).contas, { [LATA]: 3 });
}));

test('marcada paga à mão no painel (o dinheiro entrou por outro lado): desconta', () => comRede(async () => {
  const env = envWorker();
  await contar(env, [{ id: MALA, antes: null, depois: 2 }]);
  const a = await registar(worker, env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 1 }] }));
  assert.equal((await pedir(worker, env, 'POST', `/painel/encomendas/${a.encomenda}/estado`, { corpo: { estado: 'paga', por: 'loja' }, cabecalhos: bearer() })).status, 200);
  assert.deepEqual(await lerStock(env), { contas: { [MALA]: 1 }, reservado: {} });
}));

test('o Multibanco: a reserva dura até a referência deixar de valer (e não os 41 minutos da página)', () => comRede(async (rede) => {
  const env = envWorker();
  await contar(env, [{ id: MALA, antes: null, depois: 1 }]);
  const a = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco', linhas: [{ id: MALA, qtd: 1 }] }));
  const antes = dentro(env).get('reservas')[a.encomenda].ate;
  assert.ok(antes > Date.now() + 40 * 60 * 1000 && antes < Date.now() + 42 * 60 * 1000, String(antes - Date.now()));
  assert.equal((await webhook(worker, env, eventoMultibanco(a.encomenda, { pi: 'pi_mb' }))).status, 200);
  assert.equal(dentro(env).get('reservas')[a.encomenda].ate, MB.expires_at * 1000 + 3600 * 1000);
  rede.stripe.completar(a.sessao, { paga: false, pi: 'pi_mb' });
  assert.equal((await webhook(worker, env, eventoDaSessao('completed', a.encomenda, a.sessao, { pi: 'pi_mb', metodo: 'multibanco' }))).status, 200);
  assert.equal(dentro(env).get('reservas')[a.encomenda].ate, MB.expires_at * 1000 + 3600 * 1000, 'não encurta');
  assert.deepEqual(await esgotados(env), [MALA]);
  rede.stripe.completar(a.sessao, { paga: true, pi: 'pi_mb' });
  await webhook(worker, env, eventoDaSessao('async_payment_succeeded', a.encomenda, a.sessao, { paga: true, pi: 'pi_mb', metodo: 'multibanco' }));
  assert.deepEqual(await lerStock(env), { contas: { [MALA]: 0 }, reservado: {} });
}));

test('as avarias: sem stock, o /checkout vende como antes; um webhook que não acerta o stock pede reentrega, que acerta', () => comRede(async (rede) => {
  const env = envWorker();
  await contar(env, [{ id: MALA, antes: null, depois: 1 }]);
  env.STOCK.antes = async (nome, corpo) => { if (corpo.op === 'reservar') throw new Error('o objeto não respondeu'); };
  const a = await checkout(env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 1 }] }));
  assert.equal(a.status, 200, 'a avaria do stock não pára a venda');
  env.STOCK.antes = null;
  assert.deepEqual((await lerStock(env)).reservado, {});

  const b = await registar(worker, env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 1 }] }));
  rede.stripe.completar(b.sessao);
  let falhas = 0;
  env.STOCK.antes = async (nome, corpo) => { if (corpo.op === 'vender' && falhas++ === 0) throw new Error('o objeto não respondeu'); };
  const ev = pago(b.encomenda, b.sessao);
  const r1 = await webhook(worker, env, ev);
  assert.equal(r1.status, 500);
  assert.equal((await lerDoObjecto(env, b.encomenda)).estado, 'paga', 'o pagamento ficou gravado');
  const emails = env.EMAIL.enviados.length;
  assert.ok(emails > 0);
  assert.deepEqual((await lerStock(env)).contas, { [MALA]: 1 });
  const r2 = await webhook(worker, env, ev);
  assert.equal(r2.status, 200);
  assert.deepEqual(await lerStock(env), { contas: { [MALA]: 0 }, reservado: {} });
  assert.equal(env.EMAIL.enviados.length, emails, 'a reentrega não repete os emails');
}));

test('a sessão da Stripe que não abre, e a encomenda que não se grava, largam a reserva', () => comRede(async (rede) => {
  const env = envWorker();
  await contar(env, [{ id: MALA, antes: null, depois: 1 }]);
  rede.stripe.falhas.sessao = () => Response.json({ error: { message: 'não' } }, { status: 500 });
  assert.equal((await checkout(env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 1 }] }))).status, 502);
  assert.deepEqual((await lerStock(env)).reservado, {});
  delete rede.stripe.falhas.sessao;
  const guardar = env.ENCOMENDA.antes;
  env.ENCOMENDA.antes = async (nome, corpo) => { if (corpo.op === 'gravar') throw new Error('o objeto não gravou'); };
  assert.equal((await checkout(env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 1 }], cliente: clienteValido({ nome: 'Outra Pessoa' }) }))).status, 503);
  env.ENCOMENDA.antes = guardar;
  assert.deepEqual((await lerStock(env)).reservado, {});
  assert.equal((await checkout(env, pedidoDoSite({ linhas: [{ id: MALA, qtd: 1 }] }))).status, 200, 'a peça continua à venda');
}));
