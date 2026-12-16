// A revenda (docs/ENCOMENDAS.md, §8): o código sem dizer quem está na lista, as tentativas e o prazo, o token, quem saiu
// da lista, os mínimos, os preços que nunca saem sem entrar, os pedidos e as rotas do painel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../index.js';
import { tokenPara, MAX_TENTATIVAS } from '../revenda.js';
import { envWorker, redeFalsa, pedir, bearer, catalogoDeEnsaio, LOJA_EMAIL, ORIGEM, SEGREDO_REVENDA } from './ajuda.mjs';

const REVENDEDOR = 'revenda@exemplo.pt';
const PRECOS = { 'rev-brincos-grandes': 420, 'rev-brincos-pequenos': 300, 'rev-copos': 350, 'rev-que-saiu': 999 };
async function comRede(fn, opcoes = {}) {
  const rede = redeFalsa(opcoes);
  try { return await fn(rede); } finally { rede.repor(); }
}
async function envRevenda(extra = {}) {
  const env = envWorker(extra);
  await env.ORDERS.put('revenda:emails', JSON.stringify([{ email: REVENDEDOR, nome: 'Loja do Porto', desde: '2026-12-01T00:00:00.000Z' }]));
  await env.ORDERS.put('revenda:precos', JSON.stringify(PRECOS));
  return env;
}
const site = { Origin: ORIGEM };
const rota = (env, metodo, caminho, corpo, cab = {}) => pedir(worker, env, metodo, caminho, { corpo, cabecalhos: { ...site, ...cab } });
const codigoDoEmail = (env, para = REVENDEDOR) => {
  const m = env.EMAIL.enviados.filter((x) => x.to === para).at(-1);
  return m ? /(\d{6})/.exec(m.subject)[1] : null;
};
async function entrar(env, lingua = 'pt') {
  await rota(env, 'POST', '/revenda/codigo', { email: REVENDEDOR, lingua });
  const r = await rota(env, 'POST', '/revenda/entrar', { email: REVENDEDOR, codigo: codigoDoEmail(env) });
  assert.equal(r.status, 200, r.texto);
  return r.json.token;
}

test('o código: sempre { ok: true }; só quem está na lista recebe, com o código guardado só em resumo', () => comRede(async () => {
  const env = await envRevenda();
  const fora = await rota(env, 'POST', '/revenda/codigo', { email: 'outra@exemplo.pt', lingua: 'pt' });
  assert.equal(fora.status, 200);
  assert.deepEqual(fora.json, { ok: true });
  assert.equal(env.EMAIL.enviados.length, 0);
  assert.equal(await env.ORDERS.get('revenda-codigo:outra@exemplo.pt'), null);

  const dentro = await rota(env, 'POST', '/revenda/codigo', { email: ' Revenda@Exemplo.PT ', lingua: 'en' });
  assert.deepEqual(dentro.json, { ok: true });
  assert.equal(dentro.texto, fora.texto, 'a resposta é igual');
  const [m] = env.EMAIL.enviados;
  assert.equal(m.to, REVENDEDOR);
  assert.match(m.subject, /^World In Shop wholesale code: \d{6}$/);
  assert.equal(m.replyTo, LOJA_EMAIL);
  const guardado = await env.ORDERS.get(`revenda-codigo:${REVENDEDOR}`);
  assert.ok(guardado);
  assert.ok(!guardado.includes(codigoDoEmail(env)), 'o código nunca fica no KV');
  const invalido = await rota(env, 'POST', '/revenda/codigo', { email: 'nao-e-email', lingua: 'pt' });
  assert.equal(invalido.status, 400);
  assert.equal(invalido.json.campo, 'email');
}));

test('no máximo 3 códigos por email por hora (o 4.º não sai, e a resposta é a mesma)', () => comRede(async () => {
  const env = await envRevenda();
  for (let i = 0; i < 4; i++) assert.deepEqual((await rota(env, 'POST', '/revenda/codigo', { email: REVENDEDOR })).json, { ok: true });
  assert.equal(env.EMAIL.enviados.length, 3);
}));

test('entrar: o código errado gasta uma tentativa; ao fim de 5 o código morre; o certo gasta-se', () => comRede(async () => {
  const env = await envRevenda();
  await rota(env, 'POST', '/revenda/codigo', { email: REVENDEDOR });
  const certo = codigoDoEmail(env);
  const errado = certo === '000000' ? '000001' : '000000';
  for (let i = 0; i < MAX_TENTATIVAS; i++) {
    const r = await rota(env, 'POST', '/revenda/entrar', { email: REVENDEDOR, codigo: errado });
    assert.equal(r.status, 400);
    assert.equal(r.json.erro, 'O código está errado ou já não vale. Peça outro.');
  }
  assert.equal((await rota(env, 'POST', '/revenda/entrar', { email: REVENDEDOR, codigo: certo })).status, 400, 'morreu ao fim de 5');

  await rota(env, 'POST', '/revenda/codigo', { email: REVENDEDOR });
  const novo = codigoDoEmail(env);
  const ok = await rota(env, 'POST', '/revenda/entrar', { email: REVENDEDOR, codigo: novo.slice(0, 3) + ' ' + novo.slice(3) });
  assert.equal(ok.status, 200, ok.texto);
  assert.equal(ok.json.email, REVENDEDOR);
  assert.match(ok.json.token, /^[\w-]+\.[\w-]+$/);
  const dias = (Date.parse(ok.json.expira) - Date.now()) / 86400000;
  assert.ok(dias > 29.9 && dias <= 30, `expira em ${dias} dias`);
  assert.equal((await rota(env, 'POST', '/revenda/entrar', { email: REVENDEDOR, codigo: novo })).status, 400, 'gastou-se');
  const en = await rota(env, 'POST', '/revenda/entrar', { email: REVENDEDOR, codigo: '123456', lingua: 'en' });
  assert.equal(en.json.erro, 'The code is wrong or no longer valid. Ask for a new one.');
}));

test('os preços: só com o token, só das peças da revenda do catálogo; quem saiu da lista deixa de entrar', () => comRede(async () => {
  const env = await envRevenda();
  const sem = await rota(env, 'GET', '/revenda/precos');
  assert.equal(sem.status, 401);
  for (const c of Object.values(PRECOS)) assert.ok(!sem.texto.includes(String(c)), 'nenhum preço sem entrar');
  const token = await entrar(env);
  const r = await rota(env, 'GET', '/revenda/precos', undefined, { Authorization: `Bearer ${token}` });
  assert.equal(r.status, 200, r.texto);
  assert.deepEqual(r.json, { email: REVENDEDOR, precos: { 'rev-brincos-grandes': 420, 'rev-brincos-pequenos': 300, 'rev-copos': 350 } });
  // um token mexido, de outro segredo ou fora de prazo
  const [dados, assinatura] = token.split('.');
  const outroEmail = btoa(JSON.stringify({ e: 'outra@exemplo.pt', x: 9999999999 })).replace(/=+$/, '');
  for (const t of [`${dados}.${assinatura.slice(0, -2)}xx`, `${outroEmail}.${assinatura}`, (await tokenPara({ REVENDA_SEGREDO: 'outro' }, REVENDEDOR)).token,
    (await tokenPara({ REVENDA_SEGREDO: SEGREDO_REVENDA }, REVENDEDOR, Date.now() - 31 * 86400000)).token, 'lixo']) {
    assert.equal((await rota(env, 'GET', '/revenda/precos?lingua=en', undefined, { Authorization: `Bearer ${t}` })).status, 401, t);
  }
  // saiu da lista: o token válido já não serve
  await env.ORDERS.put('revenda:emails', JSON.stringify([]));
  const saiu = await rota(env, 'GET', '/revenda/precos?lingua=en', undefined, { Authorization: `Bearer ${token}` });
  assert.equal(saiu.status, 401);
  assert.equal(saiu.json.erro, 'Your wholesale sign-in has ended. Sign in again with your email.');
}));

test('o pedido: os mínimos, o 0, as notas; grava-se e vai à loja (com os preços) e ao revendedor na língua dele', () => comRede(async () => {
  const env = await envRevenda();
  const token = await entrar(env, 'en');
  const auth = { Authorization: `Bearer ${token}` };
  const pedidoR = (corpo) => rota(env, 'POST', '/revenda/pedido', corpo, auth);
  const abaixo = await pedidoR({ lingua: 'en', linhas: [{ id: 'rev-brincos-pequenos', qtd: 12 }] });
  assert.equal(abaixo.status, 400);
  assert.equal(abaixo.json.erro, '“Small earrings” needs at least 24 units (or 0).');
  const pt = await pedidoR({ lingua: 'pt', linhas: [{ id: 'rev-brincos-grandes', qtd: 11 }] });
  assert.equal(pt.json.erro, 'A peça «Brincos grandes» pede pelo menos 12 unidades (ou 0).');
  assert.equal((await pedidoR({ linhas: [{ id: 'rev-copos', qtd: 0 }] })).status, 400, 'pelo menos uma peça');
  assert.equal((await pedidoR({ linhas: [] })).status, 400);
  assert.equal((await pedidoR({ linhas: [{ id: 'lata-de-ceramica+vermelho', qtd: 12 }] })).status, 400, 'só peças da revenda');
  assert.equal((await pedidoR({ linhas: [{ id: 'rev-copos', qtd: 1000 }] })).status, 400);
  assert.equal((await pedidoR({ linhas: [{ id: 'rev-copos', qtd: 10 }], notas: 'x'.repeat(1001) })).status, 400);
  assert.equal(env.EMAIL.enviados.length, 1, 'só o código, até aqui');

  const ok = await pedidoR({ lingua: 'en', linhas: [{ id: 'rev-brincos-grandes', qtd: 12 }, { id: 'rev-brincos-pequenos', qtd: 0 }, { id: 'rev-copos', qtd: 10 }], notas: 'Mostly blue, please.' });
  assert.equal(ok.status, 200, ok.texto);
  assert.match(ok.json.pedido, /^ZZ-\d{8}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  const gravado = JSON.parse(await env.ORDERS.get(`revenda-pedido:${ok.json.pedido}`));
  assert.equal(gravado.email, REVENDEDOR);
  assert.deepEqual(gravado.linhas.map((l) => [l.id, l.qtd, l.unitario_cents, l.total_cents]), [['rev-brincos-grandes', 12, 420, 5040], ['rev-copos', 10, 350, 3500]]);
  assert.equal(gravado.total_cents, 8540);
  assert.deepEqual([gravado.avisos.loja, gravado.avisos.revendedor], ['enviado', 'enviado']);

  const loja = env.EMAIL.enviados.find((m) => m.to === LOJA_EMAIL);
  assert.equal(loja.subject, `Pedido de revenda ${ok.json.pedido} — Loja do Porto`);
  assert.equal(loja.replyTo, REVENDEDOR);
  assert.match(loja.text, /12 × Brincos grandes \(12 × 4,20 €\) — 50,40 €/);
  assert.match(loja.text, /Total estimado, sem IVA: 85,40 €/);
  assert.match(loja.text, /Mostly blue, please\./);
  assert.match(loja.text, /Língua: inglês/);
  const copia = env.EMAIL.enviados.filter((m) => m.to === REVENDEDOR).at(-1);
  assert.equal(copia.subject, `Your wholesale order ${ok.json.pedido}`);
  assert.match(copia.text, /12 × Large earrings \(12 × €4\.20\) — €50\.40/);
  assert.equal(copia.replyTo, LOJA_EMAIL);
}));

test('sem o REVENDA_SEGREDO a revenda está desligada (503); o travão da revenda dá 429', () => comRede(async () => {
  const sem = await envRevenda({ REVENDA_SEGREDO: '' });
  const r = await rota(sem, 'POST', '/revenda/codigo', { email: REVENDEDOR });
  assert.equal(r.status, 503);
  assert.equal(sem.EMAIL.enviados.length, 0);
  const travada = await envRevenda({ TRAVAO_REVENDA: { limit: async () => ({ success: false }) } });
  assert.equal((await rota(travada, 'POST', '/revenda/codigo', { email: REVENDEDOR })).status, 429);
  assert.equal((await rota(travada, 'POST', '/revenda/codigo', { email: REVENDEDOR }, { Origin: 'https://outro.example' })).status, 403);
}));

test('o painel da revenda: a lista dos emails, os preços (só ids da revenda, cêntimos inteiros) e os pedidos', () => comRede(async () => {
  const env = await envRevenda();
  const p = (metodo, caminho, corpo) => pedir(worker, env, metodo, `/painel/revenda${caminho}`, { corpo, cabecalhos: bearer() });
  assert.equal((await pedir(worker, env, 'GET', '/painel/revenda')).status, 401);
  const token = await entrar(env);
  await rota(env, 'POST', '/revenda/pedido', { linhas: [{ id: 'rev-copos', qtd: 10 }] }, { Authorization: `Bearer ${token}` });
  const tudo = await p('GET', '');
  assert.equal(tudo.status, 200);
  assert.deepEqual(tudo.json.emails.map((x) => x.email), [REVENDEDOR]);
  assert.equal(tudo.json.precos['rev-copos'], 350);
  assert.equal(tudo.json.pedidos.length, 1);
  assert.equal(tudo.json.pedidos[0].linhas[0].id, 'rev-copos');

  const emails = await p('PUT', '/emails', { por: 'loja', emails: [{ email: 'NOVA@exemplo.pt', nome: 'Nova' }, REVENDEDOR, 'nova@exemplo.pt'] });
  assert.equal(emails.status, 200, emails.texto);
  assert.deepEqual(emails.json.emails.map((x) => [x.email, x.nome]), [['nova@exemplo.pt', 'Nova'], [REVENDEDOR, '']]);
  assert.equal(emails.json.emails[1].desde, '2026-12-01T00:00:00.000Z', 'quem já lá estava guarda o «desde»');
  assert.equal((await p('PUT', '/emails', { emails: ['nao-e-email'] })).status, 400);
  assert.equal((await p('PUT', '/emails', { emails: 'x' })).status, 400);

  assert.equal((await p('PUT', '/precos', { precos: { 'rev-copos': 3.5 } })).status, 400);
  assert.equal((await p('PUT', '/precos', { precos: { 'rev-copos': 0 } })).status, 400);
  assert.match((await p('PUT', '/precos', { precos: { 'lata-de-ceramica+vermelho': 100 } })).json.erro, /não está na revenda/);
  const precos = await p('PUT', '/precos', { por: 'loja', precos: { 'rev-copos': 360, 'rev-brincos-grandes': 430 } });
  assert.deepEqual(precos.json.precos, { 'rev-copos': 360, 'rev-brincos-grandes': 430 });
  assert.deepEqual(JSON.parse(await env.ORDERS.get('revenda:precos')), { 'rev-copos': 360, 'rev-brincos-grandes': 430 });
  /* Uma peça que a loja tirou do site (já não está no catálogo) guarda o preço que tinha; uma que nunca o teve, não. */
  await env.ORDERS.put('revenda:precos', JSON.stringify({ 'rev-copos': 360, 'rev-tirada-do-site': 990 }));
  const guarda = await p('PUT', '/precos', { por: 'loja', precos: { 'rev-copos': 370, 'rev-tirada-do-site': 990 } });
  assert.equal(guarda.status, 200, guarda.texto);
  assert.deepEqual(JSON.parse(await env.ORDERS.get('revenda:precos')), { 'rev-copos': 370, 'rev-tirada-do-site': 990 });
  assert.match((await p('PUT', '/precos', { precos: { 'rev-copos': 370, 'rev-nunca-existiu': 100 } })).json.erro, /não está na revenda/);
  assert.equal((await p('POST', '/precos', {})).status, 405);
}));

test('os preços de revenda nunca estão no catálogo publicado (o do teste segue o §1)', () => {
  const c = catalogoDeEnsaio();
  for (const r of Object.values(c.revenda)) assert.deepEqual(Object.keys(r).sort(), ['minimo', 'nome', 'pvp_cents', 'sortido']);
});
