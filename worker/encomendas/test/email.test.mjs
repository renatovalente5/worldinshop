// Os emails (docs/ENCOMENDAS.md, §7): as cores da B com os contrastes medidos (também no escuro), o cliente na língua
// da encomenda, a loja sempre em português, os endereços e o ensaio.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mensagens, avisar, caixaDaLoja, responderPara, emailCodigoRevenda, MOMENTOS } from '../email.js';
import { CORES, CORES_ESCURAS } from '../email-html.js';
import { criarEncomenda, mudarEstado } from '../encomenda.js';
import { validarPedido } from '../validar.js';
import { envWorker, catalogoDeEnsaio, pedidoDoSite, pedidoParaLevantar, clienteValido, SITE, LOJA_EMAIL, REMETENTE } from './ajuda.mjs';

const CATALOGO = catalogoDeEnsaio();
function encomendaDe(pedido, { catalogo = CATALOGO, estado = 'paga' } = {}) {
  const p = validarPedido(pedido, catalogo);
  const enc = criarEncomenda({ id: 'WS-20261215-7K2Q9M', chave: 'ABCDEFGHJKLMNPQRSTUV', pedido: p, catalogo, termosPagina: `${SITE}/termos/`, em: '2026-12-15T10:00:00.000Z' });
  enc.stripe = { ...enc.stripe, session_id: 'cs_test_1', payment_intent: 'pi_1' };
  if (estado !== 'pendente') {
    mudarEstado(enc, 'paga', { por: 'stripe' });
    enc.stripe.pago_em = '2026-12-15T10:05:00.000Z';
    if (estado !== 'paga') mudarEstado(enc, estado, { por: 'loja' });
  }
  return enc;
}
const env = () => envWorker();
/* O texto que se lê num HTML (sem as etiquetas nem o <head>). */
const textoDoHtml = (html) => html.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');

/* ---------------------------------------------------------------- as cores */

const lin = (c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const luz = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255); };
const contraste = (a, b) => { const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('as cores da B e os contrastes (≥ 4,5:1), também no modo escuro', () => {
  assert.equal(CORES.faixa, '#8FC799');
  assert.equal(CORES.acento, '#3B6D44');
  assert.equal(CORES.tinta, '#1C1B17');
  const C = CORES, E = CORES_ESCURAS;
  const pares = [
    ['tinta no cartão', C.tinta, C.cartao], ['texto suave no cartão', C.tintaSuave, C.cartao], ['ligação no cartão', C.acento, C.cartao],
    ['botão', C.botaoTexto, C.acento], ['rótulo do Multibanco', C.rotuloAcento, C.acento], ['rodapé no fundo', C.tintaSuave, C.fundo],
    ['logótipo (tinta) na faixa', C.tinta, C.faixa],
    ['escuro: tinta', E.tinta, E.cartao], ['escuro: texto suave', E.tintaSuave, E.cartao], ['escuro: rodapé', E.tintaSuave, E.fundo],
    ['escuro: ligação', E.ligacao, E.cartao], ['escuro: botão (fica verde)', C.botaoTexto, C.acento],
  ];
  for (const [nome, a, b] of pares) assert.ok(contraste(a, b) >= 4.5, `${nome}: ${contraste(a, b).toFixed(2)}:1`);
});

test('todas as cores dos emails são das paletas medidas', () => {
  const medidas = new Set([...Object.values(CORES), ...Object.values(CORES_ESCURAS)].map((x) => x.toUpperCase()));
  const e = env();
  const casos = [
    ['paga', encomendaDe(pedidoDoSite()), { origem: 'stripe' }],
    ['paga', encomendaDe(pedidoParaLevantar({ lingua: 'en' })), { origem: 'stripe', catalogo: CATALOGO }],
    ['porPagar', Object.assign(encomendaDe(pedidoDoSite({ pagamento: 'multibanco' }), { estado: 'pendente' }), {}), {}],
    ['enviada', encomendaDe(pedidoDoSite(), { estado: 'enviada' }), { nota: 'Registo: RR1' }],
    ['pronta', encomendaDe(pedidoParaLevantar(), { estado: 'pronta' }), {}],
    ['anulada', encomendaDe(pedidoDoSite(), { estado: 'anulada' }), {}],
    ['reembolsada', encomendaDe(pedidoDoSite(), { estado: 'reembolsada' }), {}],
    ['reembolsoFalhou', encomendaDe(pedidoDoSite(), { estado: 'reembolsada' }), {}],
  ];
  casos[2][1].stripe.multibanco = { entidade: '12345', referencia: '123456789', validade: 1800600000 };
  let vistos = 0;
  for (const [aviso, enc, extras] of casos) {
    const m = mensagens(e, aviso, enc, extras);
    for (const x of [m.cliente, m.loja].filter(Boolean)) {
      vistos += 1;
      for (const cor of x.html.match(/#[0-9A-Fa-f]{6}\b/g) || []) assert.ok(medidas.has(cor.toUpperCase()), `${aviso}: ${cor} fora da paleta`);
      assert.doesNotMatch(x.html, /undefined|NaN|\[object Object\]/, aviso);
      assert.doesNotMatch(x.texto, /undefined|NaN|\[object Object\]/, aviso);
    }
  }
  assert.ok(vistos >= 10);
  assert.deepEqual([...MOMENTOS].sort(), ['anulada', 'enviada', 'paga', 'pagaDepoisDeAnulada', 'porPagar', 'pronta', 'reembolsada', 'reembolsoFalhou']);
});

test('«Encomenda paga» em português: as peças, os portes, o total, a entrega, o prazo, os 14 dias e os Termos', () => {
  const m = mensagens(env(), 'paga', encomendaDe(pedidoDoSite({ cliente: clienteValido({ nif: '123456789' }) })), { origem: 'stripe' }).cliente;
  assert.equal(m.assunto, 'Encomenda paga — WS-20261215-7K2Q9M');
  for (const t of [m.texto, textoDoHtml(m.html)]) {
    assert.match(t, /Olá Ana,/);
    assert.match(t, /Recebemos o seu pagamento\. Obrigado pela sua encomenda!/);
    assert.match(t, /2 × Lata de cerâmica \(Vermelho\)/);
    assert.match(t, /29,80 €/);
    assert.match(t, /Portes \(CTT\)/);
    assert.match(t, /34,80 €/);
    assert.match(t, /Enviamos para: Rua das Flores 1, 2735-000 Cacém\./);
    assert.match(t, /Enviamos em 2 a 4 dias úteis\./);
    assert.match(t, /Tem 14 dias, a contar da entrega, para desistir da compra\./);
    assert.match(t, /As condições da compra estão nos Termos/);
    assert.match(t, /Qualquer dúvida, responda a este email\./);
    assert.doesNotMatch(t, /Vendido por/, 'sem empresa, nada de «Vendido por»');
    assert.doesNotMatch(t, /123456789/, 'o NIF do cliente não vai ao cliente');
  }
  assert.match(m.texto, new RegExp(`${SITE}/termos/`));
  assert.match(m.html, new RegExp(`href="${SITE}/encomenda/obrigado/\\?e=WS-20261215-7K2Q9M&amp;c=ABCDEFGHJKLMNPQRSTUV"`));
  assert.match(m.html, /<html lang="pt-PT"/);
  assert.match(m.html, new RegExp(`<img src="${SITE}/assets/marca/logo-email.png" width="180" alt="World In Shop"`));
  assert.match(m.html, /background-color:#8FC799/);
});

test('«Vendido por …, NIF …» só quando a empresa existe', () => {
  const cat = catalogoDeEnsaio();
  cat.loja.empresa = { nome: 'Empresa de Teste, Lda.', nif: '123456789', email: 'loja@exemplo.pt' };
  const m = mensagens(env(), 'paga', encomendaDe(pedidoDoSite(), { catalogo: cat }), {}).cliente;
  assert.match(m.texto, /Vendido por Empresa de Teste, Lda\., NIF 123456789\./);
  const en = mensagens(env(), 'paga', encomendaDe(pedidoDoSite({ lingua: 'en' }), { catalogo: cat }), {}).cliente;
  assert.match(en.texto, /Sold by Empresa de Teste, Lda\., NIF 123456789\./);
});

test('em inglês: as frases, os euros à inglesa, os nomes do catálogo do momento e as páginas em /en/', () => {
  const enc = encomendaDe(pedidoDoSite({ lingua: 'en', linhas: [{ id: 'cha-em-lata~100g+amendoa', qtd: 1 }, { id: 'lata-de-ceramica+amarelo', qtd: 1 }] }));
  const m = mensagens(env(), 'paga', enc, { catalogo: CATALOGO }).cliente;
  assert.equal(m.assunto, 'Order paid — WS-20261215-7K2Q9M');
  for (const t of [m.texto, textoDoHtml(m.html)]) {
    assert.match(t, /Hello Ana,/);
    assert.match(t, /We've received your payment\. Thank you for your order!/);
    assert.match(t, /1 × Tea in a tin \(100 g, Algarve almond\)/);
    assert.match(t, /1 × Ceramic sardine tin \(Yellow\)/);
    assert.match(t, /Shipping \(CTT\)/);
    assert.match(t, /€34\.80/);
    assert.match(t, /We'll send it to: Rua das Flores 1, 2735-000 Cacém\./);
    assert.match(t, /We ship in 2 to 4 working days\./);
    assert.match(t, /You have 14 days from delivery to cancel your purchase\./);
    assert.match(t, /Any questions\? Just reply to this email\./);
    assert.doesNotMatch(t, /\b(Encomenda|Portes|Olá)\b/);
  }
  assert.match(m.texto, new RegExp(`${SITE}/en/terms/`));
  assert.match(m.html, new RegExp(`${SITE}/en/checkout/thank-you/\\?e=`));
  assert.match(m.html, /<html lang="en-GB"/);
  // sem o catálogo (ou sem a variante), o nome português
  assert.match(mensagens(env(), 'paga', enc, {}).cliente.texto, /1 × Chá em lata \(100 g, Amêndoa do Algarve\)/);
});

test('o português é de Portugal e o inglês é britânico', () => {
  const textos = [];
  for (const lingua of ['pt', 'en']) {
    const e = env();
    const correio = encomendaDe(pedidoDoSite({ lingua }));
    const loja = encomendaDe(pedidoParaLevantar({ lingua }));
    const pendente = encomendaDe(pedidoDoSite({ lingua, pagamento: 'multibanco' }), { estado: 'pendente' });
    pendente.stripe.multibanco = { entidade: '12345', referencia: '123456789', validade: 1800600000 };
    for (const [aviso, enc] of [['paga', correio], ['paga', loja], ['porPagar', pendente], ['enviada', correio], ['pronta', loja], ['anulada', correio], ['reembolsada', correio]]) {
      const m = mensagens(e, aviso, enc, { catalogo: CATALOGO });
      if (m.cliente) textos.push([lingua, m.cliente.assunto + '\n' + m.cliente.texto]);
    }
    textos.push([lingua, emailCodigoRevenda(e, { codigo: '123456', lingua }).texto]);
  }
  for (const [lingua, t] of textos) {
    if (lingua === 'pt') assert.doesNotMatch(t, /\b(contato|celular|cadastr\w*|registro|equipe|tela|ônibus|a gente|seu pedido)\b/i, t);
    else assert.doesNotMatch(t, /\b(color|center|favorite|canceled|zip code|cell phone|check out)\b/i, t);
    assert.doesNotMatch(t, /obriga[cç][aã]o de pagar/i);
  }
});

test('à loja, sempre em português: as peças com o id da variante, o cliente que se toca, o NIF, a língua e o peso', () => {
  const enc = encomendaDe(pedidoDoSite({ lingua: 'en', cliente: clienteValido({ nif: '123456789', codigoPostal: '9000-001', localidade: 'Funchal' }) }));
  const m = mensagens(env(), 'paga', enc, { origem: 'stripe', catalogo: CATALOGO }).loja;
  assert.equal(m.assunto, 'Nova encomenda paga WS-20261215-7K2Q9M — 34,80 €');
  assert.match(m.texto, /2 × Lata de cerâmica \(Vermelho\) — 29,80 €/);
  assert.match(m.texto, /Envio por CTT \(Açores e Madeira\)/);
  assert.match(m.texto, /Rua das Flores 1, 9000-001 Funchal/);
  assert.match(m.texto, /Peso: 360 g/);
  assert.match(m.texto, /NIF: 123456789/);
  assert.match(m.texto, /Língua: inglês/);
  assert.match(m.html, /lata-de-ceramica\+vermelho/);
  assert.match(m.html, /href="tel:912345678"/);
  assert.match(m.html, /href="mailto:cliente@exemplo.pt"/);
  assert.match(m.html, /<html lang="pt-PT"/);
  // pela mão do painel, a loja não recebe a sua própria marcação
  assert.equal(mensagens(env(), 'paga', enc, { origem: 'painel' }).loja, null);
  // para a UE, o país
  const ue = encomendaDe(pedidoDoSite({ entrega: 'ue', cliente: clienteValido({ pais: 'IE', codigoPostal: 'D02 X285', localidade: 'Dublin' }) }));
  assert.match(mensagens(env(), 'paga', ue, { origem: 'stripe', catalogo: CATALOGO }).loja.texto, /Envio para Irlanda \(União Europeia\)\n {2}Rua das Flores 1, D02 X285 Dublin, Irlanda/);
});

test('«O reembolso falhou»: só à loja, com o valor do último que falhou, o contacto do cliente e o que fazer', () => {
  const enc = encomendaDe(pedidoDoSite({ lingua: 'en' }), { estado: 'reembolsada' });
  enc.stripe.reembolsos_falhados = [{ id: 're_1', valor_cents: 1000 }, { id: 're_2', valor_cents: 1250 }];
  const m = mensagens(env(), 'reembolsoFalhou', enc, { origem: 'stripe', catalogo: CATALOGO });
  assert.equal(m.cliente, null);
  assert.equal(m.loja.assunto, 'O reembolso falhou: WS-20261215-7K2Q9M — 12,50 €');
  for (const t of [m.loja.texto, textoDoHtml(m.loja.html)]) {
    assert.ok(t.includes('O reembolso de 12,50 € da encomenda WS-20261215-7K2Q9M falhou, e o cliente não recebeu o dinheiro. É preciso devolvê-lo de outra forma, por exemplo por MB WAY.'), t);
    for (const f of ['912345678', 'cliente@exemplo.pt', 'Stripe: pi_1']) assert.ok(t.includes(f), f);
  }
});

test('os endereços: «World In Shop» <FROM_EMAIL>; ao cliente responde-se à loja, à loja responde-se ao cliente', async () => {
  const e = env();
  const r = await avisar(e, 'paga', encomendaDe(pedidoDoSite()), { origem: 'stripe' });
  assert.deepEqual([r.cliente, r.loja], ['enviado', 'enviado']);
  const [c, l] = [e.EMAIL.enviados.find((m) => m.to === 'cliente@exemplo.pt'), e.EMAIL.enviados.find((m) => m.to === LOJA_EMAIL)];
  assert.deepEqual(c.from, { email: REMETENTE, name: 'World In Shop' });
  assert.equal(c.replyTo, LOJA_EMAIL);
  assert.equal(l.replyTo, 'cliente@exemplo.pt');
  assert.equal(responderPara('a@exemplo.pt', 'A@Exemplo.pt '), undefined);
});

test('a caixa da loja: o STORE_EMAIL, ou o email da empresa; no ensaio SÓ o STORE_EMAIL', async () => {
  const enc = encomendaDe(pedidoDoSite());
  assert.equal(caixaDaLoja({ STORE_EMAIL: LOJA_EMAIL }, enc), LOJA_EMAIL);
  assert.equal(caixaDaLoja({}, enc), 'loja@exemplo.pt');
  assert.equal(caixaDaLoja({}, null, CATALOGO), 'loja@exemplo.pt');
  assert.equal(caixaDaLoja({ ENSAIO: '1' }, enc), '');
  assert.equal(caixaDaLoja({ ENSAIO: '1', STORE_EMAIL: 'ensaio@exemplo.pt' }, enc), 'ensaio@exemplo.pt');
  const e = envWorker({ ENSAIO: '1', STORE_EMAIL: '' });
  const r = await avisar(e, 'paga', enc, { origem: 'stripe' });
  assert.equal(r.loja, 'sem destinatário');
  assert.deepEqual(e.EMAIL.enviados.map((m) => m.to), ['cliente@exemplo.pt']);
});

test('o «Falta pagar» sem entidade nem referência não sai; sem a ligação ao email, «sem chave»', async () => {
  const enc = encomendaDe(pedidoDoSite({ pagamento: 'multibanco' }), { estado: 'pendente' });
  assert.equal((await avisar(env(), 'porPagar', enc)).cliente, 'sem referência');
  enc.stripe.multibanco = { entidade: '12345', referencia: '123456789', validade: 1800600000 };
  const m = mensagens(env(), 'porPagar', enc, {}).cliente;
  assert.match(m.texto, /Referência: 123 456 789/);
  assert.match(m.texto, /Válida até: \d{2}\/\d{2}\/\d{4}/);
  assert.match(m.html, /font-family:'Courier New'/);
  assert.equal((await avisar(envWorker({ EMAIL: undefined }), 'porPagar', enc)).cliente, 'sem chave');
  assert.equal((await avisar(envWorker({ FROM_EMAIL: '' }), 'porPagar', enc)).cliente, 'sem remetente');
});

test('o código da revenda: o código no assunto e numa caixa, na língua pedida', () => {
  const pt = emailCodigoRevenda(env(), { codigo: '042917', lingua: 'pt' });
  assert.equal(pt.assunto, 'Código da revenda World In Shop: 042917');
  assert.match(pt.texto, /Vale 15 minutos\./);
  assert.match(pt.html, />042917</);
  const en = emailCodigoRevenda(env(), { codigo: '042917', lingua: 'en' });
  assert.equal(en.assunto, 'World In Shop wholesale code: 042917');
  assert.match(en.texto, /valid for 15 minutes/);
});
