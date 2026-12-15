// O POST /checkout (docs/ENCOMENDAS.md, §3): a validação, as contas refeitas, a sessão da Stripe por meio e por língua,
// o 409 dos preços, o 503 sem a chave, o CORS e o travão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../index.js';
import {
  envWorker, redeFalsa, pedir, pedidoDoSite, pedidoParaLevantar, clienteValido, lerDoObjecto, catalogoDeEnsaio, SITE, ORIGEM,
} from './ajuda.mjs';

const comOrigem = { Origin: ORIGEM };
const checkout = (env, corpo, cabecalhos = comOrigem) => pedir(worker, env, 'POST', '/checkout', { corpo, cabecalhos });
const params = (rede, i = 0) => rede.stripe.pedidos.filter((p) => p.caminho === '/checkout/sessions')[i].params;

async function comRede(opcoes, fn) {
  const rede = redeFalsa(opcoes);
  try { return await fn(rede); } finally { rede.repor(); }
}

test('uma encomenda pelos CTT: grava-se pendente, com as contas do Worker e a forma do §5', () => comRede({}, async (rede) => {
  const env = envWorker();
  const r = await checkout(env, pedidoDoSite());
  assert.equal(r.status, 200, r.texto);
  assert.match(r.json.encomenda, /^WS-\d{8}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  assert.match(r.json.chave, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{20}$/);
  assert.equal(r.json.total_cents, 3480);
  assert.match(r.json.url, /^https:\/\/checkout\.stripe\.com\//);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGEM);

  const enc = await lerDoObjecto(env, r.json.encomenda);
  assert.equal(enc.estado, 'pendente');
  assert.equal(enc.lingua, 'pt');
  assert.equal(enc.entrega, 'ctt');
  assert.equal(enc.zona, 'pt');
  assert.equal(enc.loja, null);
  assert.equal(enc.pagamento, 'mbway');
  assert.deepEqual(enc.linhas, [{ id: 'lata-de-ceramica+vermelho', nome: 'Lata de cerâmica (Vermelho)', qtd: 2, unitario_cents: 1490, total_cents: 2980, peso: 180 }]);
  assert.equal(enc.subtotal_cents, 2980);
  assert.equal(enc.peso, 360);
  assert.equal(enc.portes_cents, 500);
  assert.equal(enc.total_cents, 3480);
  assert.deepEqual(enc.cliente, clienteValido());
  assert.equal(enc.termos.pagina, `${SITE}/termos/`);
  assert.equal(enc.stripe.metodo, 'mb_way');
  assert.equal(enc.stripe.session_id, r.json.url.split('/').pop());
  assert.deepEqual(enc.historico.map((h) => [h.estado, h.por]), [['pendente', 'site']]);
  assert.equal(enc.versao, 1);
  assert.equal(await env.ORDERS.get(`session:${enc.stripe.session_id}`), enc.encomenda);
  // a cópia no KV, com os metadados da lista do painel
  const k = env.ORDERS.dados.get(`order:${enc.encomenda}`);
  assert.equal(k.metadata.lingua, 'pt');
  assert.equal(k.metadata.entrega, 'ctt');
  assert.equal(k.metadata.loja, null);
}));

test('a sessão da Stripe: a forma, a versão, a idempotência, 31 minutos, a fotografia e os portes à parte', () => comRede({}, async (rede) => {
  const env = envWorker();
  const antes = Math.floor(Date.now() / 1000);
  const r = await checkout(env, pedidoDoSite());
  const p = params(rede);
  const pedido = rede.stripe.pedidos.find((x) => x.caminho === '/checkout/sessions');
  assert.equal(pedido.versao, '2026-08-26.dahlia');
  assert.equal(pedido.idem, `chk_${r.json.encomenda}`);
  assert.equal(p.get('mode'), 'payment');
  assert.equal(p.get('ui_mode'), 'hosted_page');
  assert.equal(p.get('locale'), 'pt');
  assert.equal(p.get('currency'), 'eur');
  assert.deepEqual(p.getAll('payment_method_types[]'), ['mb_way']);
  assert.equal(p.get('customer_email'), 'cliente@exemplo.pt');
  assert.equal(p.get('client_reference_id'), r.json.encomenda);
  assert.equal(p.get('metadata[encomenda]'), r.json.encomenda);
  assert.equal(p.get('payment_intent_data[metadata][encomenda]'), r.json.encomenda);
  assert.equal(p.get('success_url'), `${SITE}/encomenda/obrigado/?e=${r.json.encomenda}&c=${r.json.chave}&s={CHECKOUT_SESSION_ID}`);
  assert.equal(p.get('cancel_url'), `${SITE}/encomenda/?cancelado=${r.json.encomenda}&c=${r.json.chave}`);
  const expira = Number(p.get('expires_at'));
  assert.ok(expira - antes >= 31 * 60 && expira - antes <= 31 * 60 + 5, `expires_at = agora + ${expira - antes} s`);
  assert.equal(p.get('line_items[0][quantity]'), '2');
  assert.equal(p.get('line_items[0][price_data][unit_amount]'), '1490');
  assert.equal(p.get('line_items[0][price_data][currency]'), 'eur');
  assert.equal(p.get('line_items[0][price_data][product_data][name]'), 'Lata de cerâmica (Vermelho)');
  assert.deepEqual(p.getAll('line_items[0][price_data][product_data][images][]'), [`${SITE}/assets/img/lata-ceramica-vermelha-360.webp`]);
  assert.equal(p.get('line_items[1][price_data][product_data][name]'), 'Portes (CTT)');
  assert.equal(p.get('line_items[1][price_data][unit_amount]'), '500');
  assert.equal(p.get('line_items[1][quantity]'), '1');
  assert.equal(p.get('line_items[2][quantity]'), null);
  // o que fica só na encomenda nunca vai para a Stripe
  const tudo = [...p.values()].join(' ');
  for (const x of ['912345678', 'Rua das Flores', '2735-000', 'Sousa']) assert.ok(!tudo.includes(x), x);
}));

test('cada meio de pagamento abre a página só com esse meio', () => comRede({}, async (rede) => {
  const meios = { cartao: 'card', mbway: 'mb_way', multibanco: 'multibanco', paypal: 'paypal' };
  let i = 0;
  for (const [pagamento, stripe] of Object.entries(meios)) {
    const env = envWorker();
    const r = await checkout(env, pedidoDoSite({ pagamento }));
    assert.equal(r.status, 200, `${pagamento}: ${r.texto}`);
    assert.deepEqual(params(rede, i++).getAll('payment_method_types[]'), [stripe], pagamento);
    assert.equal((await lerDoObjecto(env, r.json.encomenda)).stripe.metodo, stripe);
  }
  // um meio que a loja não aceita (fora do loja.pagamentos do catálogo)
  const so2 = catalogoDeEnsaio();
  so2.loja.pagamentos = ['cartao', 'mbway'];
  rede.repor();
  const outra = redeFalsa({ catalogo: so2 });
  try {
    const r = await checkout(envWorker(), pedidoDoSite({ pagamento: 'paypal' }, so2));
    assert.equal(r.status, 400);
    assert.equal(r.json.campo, 'pagamento');
  } finally { outra.repor(); }
}));

test('em inglês: locale en, as páginas de volta em /en/, os nomes e os portes em inglês; o nome gravado fica em português', () => comRede({}, async (rede) => {
  const env = envWorker();
  const r = await checkout(env, pedidoDoSite({ lingua: 'en', linhas: [{ id: 'cha-em-lata~30g+pastel-de-nata', qtd: 1 }] }));
  assert.equal(r.status, 200, r.texto);
  const p = params(rede);
  assert.equal(p.get('locale'), 'en');
  assert.equal(p.get('success_url'), `${SITE}/en/checkout/thank-you/?e=${r.json.encomenda}&c=${r.json.chave}&s={CHECKOUT_SESSION_ID}`);
  assert.equal(p.get('cancel_url'), `${SITE}/en/checkout/?cancelado=${r.json.encomenda}&c=${r.json.chave}`);
  assert.equal(p.get('line_items[0][price_data][product_data][name]'), 'Tea in a tin (30 g, Custard tart)');
  assert.equal(p.get('line_items[1][price_data][product_data][name]'), 'Shipping (CTT)');
  const enc = await lerDoObjecto(env, r.json.encomenda);
  assert.equal(enc.lingua, 'en');
  assert.equal(enc.linhas[0].nome, 'Chá em lata (30 g, Pastel de nata)');
  assert.equal(enc.termos.pagina, `${SITE}/en/terms/`);
}));

test('para a UE: o país grava-se, os portes pelos escalões da UE e a linha «Portes (União Europeia)»', () => comRede({}, async (rede) => {
  const env = envWorker();
  const cliente = clienteValido({ morada: 'Calle Mayor 1', codigoPostal: '28013', localidade: 'Madrid', pais: 'es' });
  const r = await checkout(env, pedidoDoSite({ entrega: 'ue', linhas: [{ id: 'mel-do-algarve~250g', qtd: 1 }], cliente }));
  assert.equal(r.status, 200, r.texto);
  const enc = await lerDoObjecto(env, r.json.encomenda);
  assert.equal(enc.zona, 'ue');
  assert.equal(enc.cliente.pais, 'ES');
  assert.equal(enc.peso, 330);
  assert.equal(enc.portes_cents, 1100);
  assert.equal(params(rede).get('line_items[1][price_data][product_data][name]'), 'Portes (União Europeia)');
}));

test('para as ilhas: a zona sai do código postal; acima de 50 € os portes são grátis e não há linha de portes', () => comRede({}, async (rede) => {
  const env = envWorker();
  const ilhas = await checkout(env, pedidoDoSite({ cliente: clienteValido({ codigoPostal: '9500 123' }) }));
  assert.equal(ilhas.status, 200, ilhas.texto);
  const enc = await lerDoObjecto(env, ilhas.json.encomenda);
  assert.equal(enc.zona, 'ilhas');
  assert.equal(enc.cliente.codigoPostal, '9500-123');
  const gratis = await checkout(env, pedidoDoSite({ linhas: [{ id: 'mala-pequena', qtd: 1 }, { id: 'sardinha-de-ceramica', qtd: 1 }] }));
  assert.equal(gratis.status, 200, gratis.texto);
  assert.equal(gratis.json.total_cents, 5000);
  assert.equal(params(rede, 1).get('line_items[2][quantity]'), null);
  assert.equal(params(rede, 1).get('line_items[1][price_data][product_data][name]'), 'Sardinha pequena de cerâmica');
}));

test('levantar na loja: sem portes, a peça sem peso vende-se, a morada não se grava e a loja fica guardada', () => comRede({}, async (rede) => {
  const env = envWorker();
  const r = await checkout(env, pedidoParaLevantar({ cliente: clienteValido({ morada: 'Rua que não se grava', pais: 'PT' }) }));
  assert.equal(r.status, 200, r.texto);
  assert.equal(r.json.total_cents, 1490 + 550);
  const enc = await lerDoObjecto(env, r.json.encomenda);
  assert.equal(enc.entrega, 'loja');
  assert.equal(enc.zona, 'loja');
  assert.equal(enc.loja, 'i');
  assert.equal(enc.portes_cents, 0);
  assert.equal(enc.peso, null);
  assert.equal(enc.cliente.morada, '');
  assert.equal(enc.cliente.pais, '');
  assert.deepEqual(enc.levantar, { nome: 'World In Shop I', morada: 'Rua 5 de Outubro, 71, 8200-109 Albufeira', zona: { pt: 'Baixa de Albufeira', en: 'Albufeira old town' } });
  assert.equal(params(rede).get('line_items[2][quantity]'), null);
  const outra = await checkout(env, pedidoParaLevantar({ loja: 'iii' }));
  assert.equal(outra.status, 400);
  assert.equal(outra.json.campo, 'loja');
}));

test('as recusas: 400 com a frase na língua do pedido e o campo a marcar', () => comRede({}, async () => {
  const env = envWorker();
  const casos = [
    [{ linhas: [] }, 'linhas', /cesto está vazio/],
    [{ linhas: [{ id: 'lata-de-ceramica', qtd: 1 }] }, 'linhas', /já não está à venda/],
    [{ linhas: [{ id: 'lata-de-ceramica+vermelho', qtd: 0 }] }, 'qtd', /de 1 a 99/],
    [{ linhas: [{ id: 'lata-de-ceramica+vermelho', qtd: 100 }] }, 'qtd', /de 1 a 99/],
    [{ entrega: 'fora' }, 'entrega', /como quer receber/],
    [{ pagamento: 'bitcoin' }, 'pagamento', /como quer pagar/],
    [{ cliente: clienteValido({ nome: '  ' }) }, 'nome', /nome/],
    [{ cliente: clienteValido({ nome: 'x'.repeat(121) }) }, 'nome', /120/],
    [{ cliente: clienteValido({ email: 'cliente@exemplo' }) }, 'email', /email/],
    [{ cliente: clienteValido({ telefone: '9123' }) }, 'telefone', /telemóvel/],
    [{ cliente: clienteValido({ nif: '123456780' }) }, 'nif', /NIF/],
    [{ cliente: clienteValido({ morada: '' }) }, 'morada', /morada/],
    [{ cliente: clienteValido({ codigoPostal: '2735' }) }, 'codigoPostal', /2735-000/],
    [{ cliente: clienteValido({ localidade: '' }) }, 'localidade', /localidade/],
    [{ entrega: 'ue', cliente: clienteValido({ pais: 'US', codigoPostal: '10001' }) }, 'pais', /país/],
    [{ entrega: 'ue', cliente: clienteValido({ pais: 'PT' }) }, 'pais', /país/],
    [{ entrega: 'ue', cliente: clienteValido({ pais: 'FR', codigoPostal: '7500<1' }) }, 'codigoPostal', /código postal/],
    [{ cliente: clienteValido({ codigoPostal: '0123-456' }) }, 'entrega', /não enviamos para esta morada/],
    [{ linhas: [{ id: 'sabonete+ameixa', qtd: 1 }] }, 'entrega', /peso/],
    [{ entrega: 'ue', linhas: [{ id: 'mala-pequena', qtd: 6 }], cliente: clienteValido({ pais: 'DE', codigoPostal: '10115' }) }, 'entrega', /peso que enviamos/],
  ];
  for (const [sobre, campo, frase] of casos) {
    const r = await checkout(env, pedidoDoSite({ total_cents: 1, ...sobre }));
    assert.equal(r.status, 400, `${JSON.stringify(sobre)}: ${r.texto}`);
    assert.equal(r.json.campo, campo, JSON.stringify(sobre));
    assert.match(r.json.erro, frase, JSON.stringify(sobre));
  }
  const linha = await checkout(env, pedidoDoSite({ total_cents: 1, linhas: [{ id: 'mala-pequena', qtd: 1 }, { id: 'nao-existe', qtd: 1 }] }));
  assert.equal(linha.json.linha, 1);
  const en = await checkout(env, pedidoDoSite({ lingua: 'en', total_cents: 1, linhas: [{ id: 'sabonete+ameixa', qtd: 1 }] }));
  assert.equal(en.status, 400);
  assert.match(en.json.erro, /^We don't have the weight/);
  // nada se gravou nem se pediu à Stripe
  assert.equal([...env.ORDERS.dados.keys()].filter((k) => k.startsWith('order:')).length, 0);
}));

test('o preço nunca vem do browser: um total diferente é 409, em português ou em inglês', () => comRede({}, async (rede) => {
  const env = envWorker();
  const r = await checkout(env, pedidoDoSite({ total_cents: 100, linhas: [{ id: 'lata-de-ceramica+vermelho', qtd: 2, preco_cents: 1, unitario_cents: 1 }] }));
  assert.equal(r.status, 409);
  assert.equal(r.json.erro, 'Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».');
  const en = await checkout(env, pedidoDoSite({ lingua: 'en', total_cents: 3479 }));
  assert.equal(en.status, 409);
  assert.equal(en.json.erro, 'Prices have changed in the meantime. Check the total and press “Order and pay” again.');
  const sem = await checkout(env, (({ total_cents, ...resto }) => resto)(pedidoDoSite()));
  assert.equal(sem.status, 409);
  assert.equal(rede.stripe.pedidos.length, 0);
  // com o total certo, os preços que o browser mandou não contam
  const ok = await checkout(env, pedidoDoSite({ linhas: [{ id: 'lata-de-ceramica+vermelho', qtd: 2, preco_cents: 1 }] }));
  assert.equal(ok.status, 200);
  assert.equal(params(rede).get('line_items[0][price_data][unit_amount]'), '1490');
}));

test('sem a chave da Stripe: 503 «O pagamento no site ainda não está ligado.»; sem catálogo (ou outro contrato): 503', () => comRede({}, async () => {
  const r = await checkout(envWorker({ STRIPE_SECRET_KEY: '' }), pedidoDoSite());
  assert.equal(r.status, 503);
  assert.equal(r.json.erro, 'O pagamento no site ainda não está ligado.');
  const en = await checkout(envWorker({ STRIPE_SECRET_KEY: '' }), pedidoDoSite({ lingua: 'en' }));
  assert.equal(en.json.erro, "Payment on the website isn't switched on yet.");
})
  .then(() => comRede({ catalogo: { ...catalogoDeEnsaio(), contrato: 2 } }, async () => {
    const r = await checkout(envWorker(), pedidoDoSite());
    assert.equal(r.status, 503);
    assert.match(r.json.erro, /atualizada/);
  }))
  .then(() => comRede({ catalogo: null }, async () => {
    assert.equal((await checkout(envWorker(), pedidoDoSite())).status, 503);
  })));

test('a Stripe recusa a sessão: 502 e nada se grava', () => comRede({}, async (rede) => {
  rede.stripe.falhas.sessao = () => Response.json({ error: { message: 'The payment method type "paypal" is invalid.' } }, { status: 400 });
  const env = envWorker();
  const r = await checkout(env, pedidoDoSite({ pagamento: 'paypal' }));
  assert.equal(r.status, 502);
  assert.match(r.json.erro, /pagamento/);
  assert.equal(env.ORDERS.dados.size, 0);
}));

test('CORS só para ALLOWED_ORIGINS; OPTIONS nas rotas públicas (com o Authorization da revenda)', () => comRede({}, async () => {
  const env = envWorker();
  const fora = await checkout(env, pedidoDoSite(), { Origin: 'https://outro.example' });
  assert.equal(fora.status, 403);
  assert.equal(fora.headers.get('Access-Control-Allow-Origin'), null);
  const semOrigem = await checkout(env, pedidoDoSite(), {});
  assert.equal(semOrigem.status, 200);
  assert.equal(semOrigem.headers.get('Access-Control-Allow-Origin'), null);
  for (const rota of ['/checkout', '/encomenda', '/encomenda/desistir', '/revenda/codigo', '/revenda/entrar', '/revenda/precos', '/revenda/pedido']) {
    const o = await pedir(worker, env, 'OPTIONS', rota, { cabecalhos: { ...comOrigem, 'Access-Control-Request-Method': 'POST' } });
    assert.equal(o.status, 204, rota);
    assert.equal(o.headers.get('Access-Control-Allow-Origin'), ORIGEM);
    assert.match(o.headers.get('Access-Control-Allow-Headers'), /Authorization/);
  }
  assert.equal((await pedir(worker, env, 'OPTIONS', '/painel/saude', { cabecalhos: comOrigem })).headers.get('Access-Control-Allow-Origin'), null);
  assert.equal((await pedir(worker, env, 'OPTIONS', '/nada', { cabecalhos: comOrigem })).status, 404);
  assert.equal((await pedir(worker, env, 'GET', '/checkout', { cabecalhos: comOrigem })).status, 405);
}));

test('o travão do /checkout: 429 quando o rate limit da Cloudflare diz que não (e o de memória quando ele falha)', () => comRede({}, async (rede) => {
  const chaves = [];
  const env = envWorker({ TRAVAO_CHECKOUT: { limit: async ({ key }) => { chaves.push(key); return { success: false }; } } });
  const r = await checkout(env, pedidoDoSite({ lingua: 'en' }), { ...comOrigem, 'CF-Connecting-IP': '2001:db8:1:2:3:4:5:6' });
  assert.equal(r.status, 429);
  assert.match(r.json.erro, /Too many attempts/);
  assert.deepEqual(chaves, ['checkout:2001:db8:1:2::/64']);
  assert.equal(rede.stripe.pedidos.length, 0);
  // o binding a falhar: o de memória deixa 10 por minuto por IP
  const falha = envWorker({ TRAVAO_CHECKOUT: { limit: async () => { throw new Error('sem rede'); } } });
  const estados = [];
  for (let i = 0; i < 11; i++) estados.push((await checkout(falha, pedidoDoSite(), { ...comOrigem, 'CF-Connecting-IP': '192.0.2.77' })).status);
  assert.deepEqual(estados, [...Array(10).fill(200), 429]);
}));
