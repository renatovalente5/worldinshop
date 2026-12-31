// O GET /encomenda e o desistir (§3 e §4) e as rotas do painel (§6): a autenticação, a saúde, a lista, as transições
// (levantar na loja e pelo correio), a nota e o reembolso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../index.js';
import { MAX_METADADOS, metadadosDe, resumoDeMetadados } from '../encomenda.js';
import {
  envWorker, redeFalsa, pedir, registar, pedidoDoSite, pedidoParaLevantar, clienteValido, lerDoObjecto, webhook, eventoDaSessao,
  eventoMultibanco, eventoReembolso, catalogoDeEnsaio, bearer, LOJA_EMAIL, ORIGEM, SEGREDO,
} from './ajuda.mjs';

async function comRede(fn, opcoes = {}) {
  const rede = redeFalsa(opcoes);
  try { return await fn(rede); } finally { rede.repor(); }
}
const site = { Origin: ORIGEM };
const ver = (env, q) => pedir(worker, env, 'GET', `/encomenda?${q}`, { cabecalhos: site });
const painel = (env, metodo, caminho, corpo, segredo = SEGREDO) => pedir(worker, env, metodo, `/painel${caminho}`, { corpo, cabecalhos: bearer(segredo) });
const estado = (env, id, corpo) => painel(env, 'POST', `/encomendas/${id}/estado`, { por: 'loja@exemplo.pt', ...corpo });
async function pagar(env, rede, reg, pi = `pi_${reg.sessao.slice(-4)}`) {
  rede.stripe.completar(reg.sessao, { pi });
  const r = await webhook(worker, env, eventoDaSessao('completed', reg.encomenda, reg.sessao, { paga: true, pi }));
  assert.equal(r.status, 200, r.texto);
}

test('GET /encomenda: só o que a pessoa já sabe, na língua da encomenda', () => comRede(async () => {
  const env = envWorker();
  const pt = await registar(worker, env, pedidoDoSite({ cliente: clienteValido({ nif: '123456789' }) }));
  const r = await ver(env, `e=${pt.encomenda}&c=${pt.chave}`);
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.json, {
    encomenda: pt.encomenda, estado: 'pendente', lingua: 'pt', entrega: 'ctt', zona: 'pt', loja: null, pagamento: 'mbway',
    linhas: [{ id: 'lata-de-ceramica+vermelho', nome: 'Lata de cerâmica (Vermelho)', qtd: 2, total_cents: 2980 }],
    subtotal_cents: 2980, portes_cents: 500, total_cents: 3480, cliente: { nome: 'Ana' },
  });
  for (const x of ['cliente@exemplo.pt', '912345678', 'Rua das Flores', '123456789', pt.chave]) assert.ok(!r.texto.includes(x), x);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGEM);

  const en = await registar(worker, env, pedidoParaLevantar({ lingua: 'en', loja: 'ii' }));
  const v = await ver(env, `e=${en.encomenda}&c=${en.chave}`);
  assert.equal(v.json.lingua, 'en');
  assert.equal(v.json.entrega, 'loja');
  assert.equal(v.json.loja, 'ii');
  assert.deepEqual(v.json.linhas.map((l) => l.nome), ['Ceramic sardine tin (Red)', 'Soap (Plum)']);
  // a chave errada, um número estragado ou sem nada
  assert.equal((await ver(env, `e=${pt.encomenda}&c=${'2'.repeat(20)}`)).status, 404);
  assert.equal((await ver(env, `e=WS-1&c=${pt.chave}`)).status, 404);
  assert.equal((await ver(env, '')).status, 400);
}));

test('GET /encomenda em inglês: uma variante que saiu do catálogo fica com o nome português', () => comRede(async () => {
  const env = envWorker();
  const en = await registar(worker, env, pedidoDoSite({ lingua: 'en' }));
  const semLata = catalogoDeEnsaio();
  delete semLata.produtos['lata-de-ceramica+vermelho'];
  const outra = redeFalsa({ catalogo: semLata });
  try {
    const v = await ver(env, `e=${en.encomenda}&c=${en.chave}`);
    assert.equal(v.json.linhas[0].nome, 'Lata de cerâmica (Vermelho)');
  } finally { outra.repor(); }
}));

test('de volta da Stripe: pela sessão, «paga» antes do webhook, e a referência Multibanco do PaymentIntent', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env);
  rede.stripe.completar(a.sessao, { pi: 'pi_a' });
  const pela = await ver(env, `e=${a.encomenda}&c=${a.chave}&s=${a.sessao}`);
  assert.equal(pela.json.estado, 'paga');
  assert.equal((await lerDoObjecto(env, a.encomenda)).estado, 'pendente', 'mostrar não grava');
  const so = await ver(env, `s=${a.sessao}`);
  assert.equal(so.json.encomenda, a.encomenda);
  assert.equal((await ver(env, 's=cs_test_que_nao_e_nossa_0001')).status, 404);

  const b = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(b.sessao, { paga: false, pi: 'pi_b' });
  rede.stripe.pis.set('pi_b', { id: 'pi_b', next_action: { multibanco_display_details: { entity: '11111', reference: '222333444', expires_at: 1800000000 } } });
  const mb = await ver(env, `e=${b.encomenda}&c=${b.chave}&s=${b.sessao}`);
  assert.deepEqual(mb.json.multibanco, { entidade: '11111', referencia: '222333444', validade: 1800000000 });
}));

test('desistir: a pendente fecha a página e fica «expirou» sem emails; uma feita diz `feita`; sem a chave, 404', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env);
  const r = await pedir(worker, env, 'POST', '/encomenda/desistir', { corpo: { e: a.encomenda, c: a.chave }, cabecalhos: site });
  assert.deepEqual(r.json, { estado: 'expirou' });
  assert.equal(rede.stripe.sessoes.get(a.sessao).status, 'expired');
  assert.equal(env.EMAIL.enviados.length, 0);
  assert.equal((await pedir(worker, env, 'POST', '/encomenda/desistir', { corpo: { e: a.encomenda, c: '3'.repeat(20) }, cabecalhos: site })).status, 404);

  const b = await registar(worker, env, pedidoParaLevantar());
  await pagar(env, rede, b);
  await estado(env, b.encomenda, { estado: 'pronta', avisar: false });
  const feita = await pedir(worker, env, 'POST', '/encomenda/desistir', { corpo: { e: b.encomenda, c: b.chave }, cabecalhos: site });
  assert.deepEqual(feita.json, { estado: 'pronta', feita: true, s: b.sessao });

  // a página já não fecha porque se completou (o Multibanco com a referência): a encomenda está feita
  const c = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(c.sessao, { paga: false, pi: 'pi_c' });
  const mb = await pedir(worker, env, 'POST', '/encomenda/desistir', { corpo: { e: c.encomenda, c: c.chave }, cabecalhos: site });
  assert.deepEqual(mb.json, { estado: 'pendente', feita: true, s: c.sessao });
  assert.equal((await lerDoObjecto(env, c.encomenda)).estado, 'pendente');
}));

test('o painel: sem o segredo no Worker 503, com o errado 401, sem CORS; a saúde diz o que está ligado', () => comRede(async () => {
  assert.equal((await painel(envWorker({ PAINEL_SEGREDO: '' }), 'GET', '/saude')).status, 503);
  const env = envWorker();
  const errado = await painel(env, 'GET', '/saude', undefined, 'outro');
  assert.equal(errado.status, 401);
  assert.equal((await pedir(worker, env, 'GET', '/painel/saude')).status, 401);
  const s = await painel(env, 'GET', '/saude');
  assert.deepEqual(s.json, { ok: true, stripe: true, webhook: true, email: true, loja: true, stock: true, catalogo: 'ok' });
  assert.equal(s.headers.get('Access-Control-Allow-Origin'), null);
  const sem = await painel(envWorker({ STRIPE_SECRET_KEY: '', STORE_EMAIL: '' }), 'GET', '/saude');
  assert.equal(sem.json.stripe, false);
  assert.equal(sem.json.loja, true, 'o empresa.email do catálogo serve');
}).then(() => comRede(async () => {
  const s = await painel(envWorker(), 'GET', '/saude');
  assert.match(s.json.catalogo, /contrato 2/);
}, { catalogo: { ...catalogoDeEnsaio(), contrato: 2 } })));

test('a lista: o resumo com a língua, a entrega e a loja; filtros por estado, dia e procura sem acentos', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env, pedidoDoSite({ cliente: clienteValido({ nome: 'João Conceição', telefone: '+351 913 000 111' }) }));
  const b = await registar(worker, env, pedidoParaLevantar({ lingua: 'en' }));
  await pagar(env, rede, b);
  const todas = await painel(env, 'GET', '/encomendas');
  assert.equal(todas.json.total, 2);
  const rb = todas.json.encomendas.find((x) => x.encomenda === b.encomenda);
  assert.equal(rb.estado, 'paga');
  assert.equal(rb.lingua, 'en');
  assert.equal(rb.entrega, 'loja');
  assert.equal(rb.loja, 'i');
  assert.deepEqual(rb.linhas, [{ nome: 'Lata de cerâmica (Vermelho)', qtd: 1, id: 'lata-de-ceramica+vermelho' }, { nome: 'Sabonete (Ameixa)', qtd: 1, id: 'sabonete+ameixa' }]);
  assert.deepEqual((await painel(env, 'GET', '/encomendas?estado=paga')).json.encomendas.map((x) => x.encomenda), [b.encomenda]);
  assert.deepEqual((await painel(env, 'GET', '/encomendas?q=joao conceicao')).json.encomendas.map((x) => x.encomenda), [a.encomenda]);
  assert.deepEqual((await painel(env, 'GET', '/encomendas?q=000111')).json.encomendas.map((x) => x.encomenda), [a.encomenda]);
  const dia = a.encomenda.slice(3, 11).replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3');
  assert.equal((await painel(env, 'GET', `/encomendas?desde=${dia}&ate=${dia}`)).json.total, 2);
  assert.equal((await painel(env, 'GET', '/encomendas?desde=2099-01-01')).json.total, 0);
  const ficha = await painel(env, 'GET', `/encomendas/${a.encomenda}`);
  assert.equal(ficha.json.cliente.email, 'cliente@exemplo.pt');
  assert.equal((await painel(env, 'GET', '/encomendas/WS-20261215-AAAAAA')).status, 404);
}));

test('a lista leva o id de cada linha (é por ele que o painel mostra a fotografia), cabe nos metadados, e lê as encomendas de antes', () => {
  const enc = { encomenda: 'WS-20261225-ABCDEF', estado: 'paga', cliente: { nome: 'Ana' }, linhas: [{ id: 'lata~grande+vermelho', nome: 'Lata (Grande, Vermelho)', qtd: 2, total_cents: 100 }] };
  assert.deepEqual(metadadosDe(enc).linhas, [['Lata (Grande, Vermelho)', 2, 'lata~grande+vermelho']]);
  assert.deepEqual(resumoDeMetadados('order:WS-20261225-ABCDEF', metadadosDe(enc)).linhas, [{ nome: 'Lata (Grande, Vermelho)', qtd: 2, id: 'lata~grande+vermelho' }]);
  // muitas linhas de nomes compridos: cabem nos 1 000 bytes, e as que saem contam-se
  const muitas = { ...enc, linhas: Array.from({ length: 30 }, (_, i) => ({ id: `peca-com-um-nome-comprido-${i}~grande+vermelho`, nome: `Peça com um nome comprido ${i} (Grande, Vermelho)`, qtd: 1 })) };
  const m = metadadosDe(muitas);
  assert.ok(new TextEncoder().encode(JSON.stringify(m)).length <= MAX_METADADOS);
  assert.ok(m.linhas.length > 0);
  assert.equal(m.linhas.length + m.mais, 30);
  // uma encomenda de antes de 25 dez 2026: só o nome e a quantidade
  assert.deepEqual(resumoDeMetadados('order:WS-20261201-ABCDEF', { estado: 'paga', linhas: [['Lata de cerâmica (Vermelho)', 2]] }).linhas, [{ nome: 'Lata de cerâmica (Vermelho)', qtd: 2 }]);
});

/* ---------------------------------------------------------------- todas, para o ficheiro */

/* As encomendas todas, lote a lote, como o painel as pede. */
async function todas(env) {
  const lotes = [];
  let cursor = '';
  do {
    const r = await painel(env, 'GET', `/exportar${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
    assert.equal(r.status, 200, r.texto);
    lotes.push(r.json.encomendas);
    cursor = r.json.cursor;
  } while (cursor);
  assert.equal(cursor, null);
  return lotes;
}

test('exportar: todas as encomendas, 40 de cada vez, até o cursor acabar: nenhuma falta nem se repete', async () => {
  const env = envWorker();
  assert.deepEqual((await painel(env, 'GET', '/exportar')).json, { encomendas: [], cursor: null }, 'ainda sem nenhuma');
  const A = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const numeros = Array.from({ length: 85 }, (_, i) => `WS-202701${String(1 + (i % 28)).padStart(2, '0')}-${A[i % 32]}${A[Math.floor(i / 32)]}AAAA`);
  for (const n of numeros) await env.ORDERS.put(`order:${n}`, JSON.stringify({ encomenda: n, cliente: { nome: `Conceição ${n}` } }), { metadata: { estado: 'paga' } });
  await env.ORDERS.put('session:cs_x', numeros[0]);
  const lotes = await todas(env);
  assert.deepEqual(lotes.map((l) => l.length), [40, 40, 5]);
  assert.deepEqual(lotes.flat().map((e) => e.encomenda).sort(), [...numeros].sort());
  assert.ok(lotes.flat().every((e) => e.cliente.nome === `Conceição ${e.encomenda}`));
});

test('exportar: cada encomenda inteira e como está agora, mesmo que a lista ainda a mostre como estava', () => comRede(async () => {
  const env = envWorker();
  const x = await registar(worker, env);
  const chave = `order:${x.encomenda}`, copia = env.ORDERS.dados.get(chave);
  const nota = await painel(env, 'POST', `/encomendas/${x.encomenda}/nota`, { texto: 'Para a Conceição; ela disse «sim» e "já"\nObrigada!', por: 'loja@exemplo.pt' });
  assert.equal(nota.status, 200, nota.texto);
  assert.equal((await painel(env, 'POST', `/encomendas/${x.encomenda}/estado`, { estado: 'paga', por: 'loja@exemplo.pt' })).status, 200);
  // a cópia do KV atrasa-se: a lista ainda diz o estado de antes
  env.ORDERS.dados.set(chave, copia);
  assert.notEqual((await painel(env, 'GET', '/encomendas')).json.encomendas[0].estado, 'paga');
  const [[e]] = await todas(env);
  assert.deepEqual(e, (await painel(env, 'GET', `/encomendas/${x.encomenda}`)).json);
  assert.equal(e.estado, 'paga');
  assert.match(e.notas_painel.at(-1).texto, /^Para a Conceição; ela disse «sim» e "já"\s+Obrigada!$/);
}));

test('exportar: uma que se apagou entre a lista e a leitura salta-se', () => comRede(async () => {
  const env = envWorker();
  const x = await registar(worker, env);
  const apagada = 'order:WS-20260101-ZZZZZZ', listar = env.ORDERS.list;
  await env.ORDERS.put(apagada, '{}', { metadata: { estado: 'paga' } });
  env.ORDERS.list = async (o) => { const r = await listar(o); await env.ORDERS.delete(apagada); return r; };
  assert.deepEqual((await todas(env)).flat().map((e) => e.encomenda), [x.encomenda]);
}));

test('exportar: uma que não se consegue ler falha o lote inteiro, sem dados de ninguém nos registos', (t) => comRede(async () => {
  const env = envWorker();
  const x = await registar(worker, env);
  const { cliente } = (await painel(env, 'GET', `/encomendas/${x.encomenda}`)).json;
  const dados = [...Object.values(cliente), x.chave].filter((v) => typeof v === 'string' && v);
  assert.ok(dados.length > 3, dados.join());
  const ditas = [], verdadeira = console.error;
  console.error = (...o) => { ditas.push(o.map(String).join(' ')); };
  t.after(() => { console.error = verdadeira; });
  env.ENCOMENDA.antes = (nome) => { if (nome === x.encomenda) throw new Error('em baixo'); };
  const r = await painel(env, 'GET', '/exportar');
  assert.equal(r.status, 500);
  assert.deepEqual(Object.keys(r.json), ['erro']);
  assert.match(ditas.join('\n'), /em baixo/);
  for (const d of dados) assert.ok(!ditas.join('\n').includes(d), 'um dado do cliente ficou no registo');
}));

test('exportar: só com o segredo, e só se lê', () => comRede(async () => {
  const env = envWorker();
  const x = await registar(worker, env);
  for (const cabecalhos of [{}, bearer('errado')]) {
    const r = await pedir(worker, env, 'GET', '/painel/exportar', { cabecalhos });
    assert.equal(r.status, 401);
    assert.ok(!r.texto.includes(x.encomenda));
  }
  assert.equal((await painel(env, 'POST', '/exportar', {})).status, 405);
}));

test('pelo correio: paga → enviada (com o registo no email); «pronta» e «entregue» não servem', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env);
  await pagar(env, rede, a);
  const antes = env.EMAIL.enviados.length;
  const pronta = await estado(env, a.encomenda, { estado: 'pronta' });
  assert.equal(pronta.status, 409);
  assert.match(pronta.json.erro, /vai pelo correio/);
  assert.equal((await estado(env, a.encomenda, { estado: 'entregue' })).status, 409);
  const enviada = await estado(env, a.encomenda, { estado: 'enviada', nota: 'Registo CTT: RR123456789PT' });
  assert.equal(enviada.status, 200, enviada.texto);
  assert.equal(enviada.json.estado, 'enviada');
  const [m] = env.EMAIL.enviados.slice(antes);
  assert.equal(m.subject, `A sua encomenda ${a.encomenda} foi enviada`);
  assert.match(m.text, /Enviámos a sua encomenda para Rua das Flores 1, 2735-000 Cacém\./);
  assert.match(m.text, /Registo CTT: RR123456789PT/);
  assert.equal(enviada.json.avisos.enviada.cliente, 'enviado');
  assert.match((await estado(env, a.encomenda, { estado: 'paga' })).json.erro, /só se passa a «anulada»/);
}));

test('levantar na loja: paga → pronta (email com a loja, a morada e o horário no Google) → entregue (sem email, final)', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env, pedidoParaLevantar({ lingua: 'en', loja: 'ii' }));
  await pagar(env, rede, a);
  assert.match((await estado(env, a.encomenda, { estado: 'enviada' })).json.erro, /levantar na loja/);
  const antes = env.EMAIL.enviados.length;
  const pronta = await estado(env, a.encomenda, { estado: 'pronta' });
  assert.equal(pronta.status, 200, pronta.texto);
  const [m] = env.EMAIL.enviados.slice(antes);
  assert.equal(m.subject, `Your order ${a.encomenda} is ready to collect`);
  assert.match(m.text, /ready to collect at World In Shop II, Rua Cais Herculano, 6, Albufeira\. Please check the opening hours on Google/);
  const entregue = await estado(env, a.encomenda, { estado: 'entregue' });
  assert.equal(entregue.status, 200);
  assert.equal(env.EMAIL.enviados.length, antes + 1, '«entregue» não manda email');
  assert.match((await estado(env, a.encomenda, { estado: 'anulada' })).json.erro, /não muda mais/);
  // direto de paga a entregue também se pode (levantou logo)
  const b = await registar(worker, env, pedidoParaLevantar());
  await pagar(env, rede, b);
  assert.equal((await estado(env, b.encomenda, { estado: 'entregue' })).status, 200);
}));

test('anular uma pendente fecha a página da Stripe (ou cancela a referência) e avisa o cliente; avisar: false não avisa', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env);
  const r = await estado(env, a.encomenda, { estado: 'anulada', nota: 'Sem stock.' });
  assert.equal(r.status, 200);
  assert.equal(rede.stripe.sessoes.get(a.sessao).status, 'expired');
  assert.equal(env.EMAIL.enviados.at(-1).subject, `A sua encomenda ${a.encomenda} foi anulada`);
  assert.doesNotMatch(env.EMAIL.enviados.at(-1).text, /devolvemos/);

  const b = await registar(worker, env, pedidoDoSite({ pagamento: 'multibanco' }));
  rede.stripe.completar(b.sessao, { paga: false, pi: 'pi_mbx' });
  await webhook(worker, env, eventoDaSessao('completed', b.encomenda, b.sessao, { pi: 'pi_mbx', metodo: 'multibanco' }));
  await webhook(worker, env, eventoMultibanco(b.encomenda, { pi: 'pi_mbx' }));
  const n = env.EMAIL.enviados.length;
  assert.equal((await estado(env, b.encomenda, { estado: 'anulada', avisar: false })).status, 200);
  assert.deepEqual(rede.stripe.canceladas, ['pi_mbx']);
  assert.equal(env.EMAIL.enviados.length, n);

  // anular uma paga pela Stripe promete a devolução
  const c = await registar(worker, env);
  await pagar(env, rede, c);
  await estado(env, c.encomenda, { estado: 'anulada' });
  assert.match(env.EMAIL.enviados.at(-1).text, /Como já estava paga, devolvemos-lhe o valor/);
}));

test('a encomenda mudou entre a leitura e a escrita: 409 com o estado de agora', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env);
  let uma = true;
  env.ENCOMENDA.antes = async (id, corpo) => {
    if (!uma || corpo.op !== 'gravar' || id !== a.encomenda) return;
    uma = false;
    // o webhook do pagamento grava primeiro
    rede.stripe.completar(a.sessao, { pi: 'pi_z' });
    env.ENCOMENDA.antes = null;
    await webhook(worker, env, eventoDaSessao('completed', a.encomenda, a.sessao, { paga: true, pi: 'pi_z' }));
  };
  const r = await estado(env, a.encomenda, { estado: 'anulada' });
  assert.equal(r.status, 409);
  assert.equal(r.json.erro, 'A encomenda mudou entretanto: está «paga».');
  assert.equal((await lerDoObjecto(env, a.encomenda)).estado, 'paga');
}));

test('a nota e o reembolso', () => comRede(async (rede) => {
  const env = envWorker();
  const a = await registar(worker, env);
  const vazia = await painel(env, 'POST', `/encomendas/${a.encomenda}/nota`, { texto: '  ', por: 'loja' });
  assert.equal(vazia.status, 400);
  const nota = await painel(env, 'POST', `/encomendas/${a.encomenda}/nota`, { texto: 'Embrulhar para oferta.\nCom fita.', por: 'loja' });
  assert.deepEqual(nota.json.notas_painel.map((x) => x.texto), ['Embrulhar para oferta.\nCom fita.']);

  assert.equal((await painel(env, 'POST', `/encomendas/${a.encomenda}/reembolso`, { por: 'loja' })).status, 409, 'por pagar');
  await pagar(env, rede, a, 'pi_reemb');
  const r = await painel(env, 'POST', `/encomendas/${a.encomenda}/reembolso`, { por: 'loja' });
  assert.equal(r.status, 200, r.texto);
  assert.equal(rede.stripe.reembolsos.length, 1);
  assert.equal(rede.stripe.reembolsos[0].idem, `reembolso-${a.encomenda}-0-0`);
  assert.equal(rede.stripe.reembolsos[0].params.get('payment_intent'), 'pi_reemb');
  assert.equal(r.json.estado, 'paga', 'o estado muda no webhook');
  await webhook(worker, env, eventoReembolso(a.encomenda, { pi: 'pi_reemb', devolvido: 3480, total: 3480 }));
  assert.equal((await lerDoObjecto(env, a.encomenda)).estado, 'reembolsada');
  const outra = await painel(env, 'POST', `/encomendas/${a.encomenda}/reembolso`, { por: 'loja' });
  assert.equal(outra.status, 409);
  assert.match(outra.json.erro, /já foi reembolsada/);
  assert.ok(env.EMAIL.enviados.some((m) => m.to === LOJA_EMAIL && /^Reembolso feito/.test(m.subject)));
}));

/* A Stripe repete durante um dia a primeira resposta de cada Idempotency-Key, também um erro: a chave conta as falhas. */
const recusaDaStripe = (message, status = 400, code) => () => Response.json({ error: { message, code } }, { status });
const SEM_SALDO = 'O saldo da tua conta da Stripe não chega para devolver 34,80 €. Tenta outra vez depois da próxima venda, ou devolve o dinheiro de outra forma e escreve-o numa nota.';
const SEM_RESPOSTA = 'A Stripe não respondeu, e não se sabe se o reembolso ficou feito. Se daqui a um minuto a encomenda não estiver «Reembolsada», tenta outra vez.';
const JA_DEVOLVIDO = 'A Stripe diz que já devolveu este dinheiro. Confirma no pagamento, na Stripe, antes de o devolveres de outra forma.';
/* Uma encomenda paga pela Stripe (34,80 €), com o «Reembolsar» à mão. */
const comUmaPaga = (t, fn) => comRede(async (rede) => {
  t.mock.method(console, 'error', () => {});
  const env = envWorker();
  const x = await registar(worker, env);
  await pagar(env, rede, x, 'pi_pago');
  await fn({ ...x, env, stripe: rede.stripe, reembolsar: () => painel(env, 'POST', `/encomendas/${x.encomenda}/reembolso`, { por: 'loja' }) });
});

test('dois cliques no «Reembolsar» são o mesmo pedido: devolve-se uma vez', (t) => comUmaPaga(t, async ({ encomenda, stripe, reembolsar }) => {
  assert.deepEqual([(await reembolsar()).status, (await reembolsar()).status], [200, 200]);
  assert.deepEqual(stripe.pedidos.filter((p) => p.caminho === '/refunds').map((p) => p.idem), [`reembolso-${encomenda}-0-0`, `reembolso-${encomenda}-0-0`]);
  assert.equal(stripe.reembolsos.length, 1);
}));

test('o reembolso que falhou à primeira tenta-se outra vez, e faz-se', (t) => comUmaPaga(t, async ({ stripe, reembolsar }) => {
  // com levantamentos todos os dias, o saldo da Stripe pode não chegar; depois da venda seguinte, já chega
  stripe.falhas.reembolso = recusaDaStripe('Insufficient funds in your Stripe balance.');
  const recusado = await reembolsar();
  assert.deepEqual([recusado.status, recusado.json], [409, { erro: SEM_SALDO }]);
  stripe.falhas.reembolso = null;
  const feito = await reembolsar();
  assert.equal(feito.status, 200, feito.texto);
  assert.equal(feito.json.stripe.reembolso.valor_cents, 3480);
  assert.equal(stripe.reembolsos.length, 1);
}));

test('um reembolso aceite já falhado, por falta de saldo: diz-se porquê, e pode pedir-se outra vez', (t) => comUmaPaga(t, async ({ env, encomenda, stripe, reembolsar }) => {
  Object.assign(stripe, { estadoReembolso: 'failed', razaoReembolso: 'insufficient_funds' });
  const recusado = await reembolsar();
  assert.deepEqual([recusado.status, recusado.json], [409, { erro: SEM_SALDO }]);
  assert.equal((await lerDoObjecto(env, encomenda)).stripe.reembolso, undefined, 'não fica «pedido»');
  Object.assign(stripe, { estadoReembolso: 'pending', razaoReembolso: null });
  const feito = await reembolsar();
  assert.equal(feito.status, 200, feito.texto);
  assert.equal(feito.json.stripe.reembolso.estado, 'pending');
}));

test('uma resposta que se perde, ou um erro da Stripe, depois de o dinheiro ser devolvido: não se devolve duas vezes, e o painel di-lo', async (t) => {
  for (const perder of [() => { throw new TypeError('a ligação caiu'); }, recusaDaStripe('An unknown error occurred', 500)]) {
    await comUmaPaga(t, async ({ stripe, reembolsar }) => {
      stripe.falhas.reembolso = () => { stripe.devolver('pi_pago'); return perder(); };
      const perdido = await reembolsar();
      assert.deepEqual([perdido.status, perdido.json], [409, { erro: SEM_RESPOSTA }]);
      stripe.falhas.reembolso = null;
      const outra = await reembolsar();
      assert.deepEqual([outra.status, outra.json], [409, { erro: JA_DEVOLVIDO }]);
      assert.equal(stripe.reembolsos.length, 1);
    });
  }
});

test('a recusa de um reembolso diz o que se passou: o mesmo pedido ainda a meio (409), sem a permissão, e outra razão', (t) => comUmaPaga(t, async ({ stripe, reembolsar }) => {
  for (const [recusa, erro] of [
    [recusaDaStripe('There is currently another in-progress request using this Idempotent Key.', 409), SEM_RESPOSTA],
    [recusaDaStripe('The provided key does not have the required permissions', 403), 'A Stripe não deixou: a chave do Worker das encomendas não tem a permissão dos reembolsos.'],
    [recusaDaStripe('This charge has been disputed.', 400, 'charge_disputed'), 'A Stripe recusou o reembolso: This charge has been disputed.'],
  ]) {
    stripe.falhas.reembolso = recusa;
    const r = await reembolsar();
    assert.deepEqual([r.status, r.json], [409, { erro }]);
  }
}));
