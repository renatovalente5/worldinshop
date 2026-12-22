/* WORLD IN SHOP — O WORKER DAS ENCOMENDAS (worldinshop-encomendas; o de ensaio é o mesmo código com `--env ensaio`,
 * worldinshop-encomendas-ensaio). O contrato está em docs/ENCOMENDAS.md; o site (assets/js/site.js) e o painel são
 * escritos contra ele.
 *
 *   POST /checkout            a encomenda do site: refaz as contas com o catálogo publicado e o src/lib/regras.mjs (a
 *                             mesma função do site), abre a página segura da Stripe e grava a encomenda «pendente».
 *   GET  /encomenda?e=&c=     o que a página «obrigado» mostra (sem dados pessoais); ou ?s=<sessão>.
 *   POST /encomenda/desistir  { e, c } — a pessoa voltou da página da Stripe sem pagar: fecha-a, e a encomenda pendente
 *                             fica «expirou», sem emails.
 *   POST /stripe/webhook      os eventos da Stripe (a fonte da verdade do pagamento).
 *   /revenda/…                a revenda: o código por email, a entrada, os preços e o pedido (revenda.js).
 *   GET  /stock               as linhas esgotadas (stock.js): o site diz «Esgotado» e não as junta ao cesto.
 *   POST /visita              a contagem das visitas do site (o beacon das páginas do site a sério): responde sempre 204
 *                             e conta na D1 VISITAS depois da resposta (visitas.js).
 *   /painel/…                 as rotas do painel, com o PAINEL_SEGREDO (painel.js).
 *
 * A base é o Worker de base (uma loja que já cobra pela Stripe): os objetos duráveis com escritas que conferem a
 * versão, a idempotência por evento, o Multibanco pelo payment_intent.requires_action, a reserva dos avisos (duas
 * entregas ao mesmo tempo não mandam o mesmo email duas vezes), o «desistir», os reembolsos do painel. Sem códigos de
 * desconto nem descontos. Aqui há duas línguas, portes pelo peso, levantar numa das lojas e o PayPal. Sem dependências
 * npm: fetch puro.
 *
 * VARS (wrangler.toml, §9 do contrato): SITE_URL, ALLOWED_ORIGINS, CATALOGO_URL (opcional), LOGO_URL, FROM_EMAIL,
 * STRIPE_API_VERSION, ENSAIO. SEGREDOS (wrangler secret put, pelo stdin; nunca no repositório): STRIPE_SECRET_KEY,
 * STRIPE_WEBHOOK_SECRET, PAINEL_SEGREDO, STORE_EMAIL (o endereço da loja nunca vai para o repositório público),
 * REVENDA_SEGREDO e, no ensaio, também CATALOGO_URL. LIGAÇÕES: ORDERS (KV), ENCOMENDA, CONTADOR e STOCK (objetos
 * duráveis), TRAVAO_CHECKOUT, TRAVAO_REVENDA e TRAVAO_VISITAS (rate limits), EMAIL e VISITAS (a D1 das visitas).
 */

import { json, lerCorpoJson } from './http.js';
import { lerCatalogo, siteUrl } from './catalogo.js';
import { validarPedido, ErroDoPedido, hojeLisboa, chaveDoIp } from './validar.js';
import { criarEncomenda, idLivre, novaChave, lerEncomenda, gravarEncomenda, alterarEncomenda, mudarEstado, vistaPublica, iguais, RE_ID, RE_CHAVE, TTL_ENCOMENDA, TTL_EVENTO, agoraISO, FEITAS } from './encomenda.js';
import { criarSessao, stripeFetch, verificarAssinatura, aplicarEvento, idDoEvento, eDestaEncomenda, metodoDaCobranca, multibancoDe } from './stripe.js';
import { avisar, falhou, juntarAvisos, podeAvisarCliente, devolverAviso } from './email.js';
import { rotaPainel } from './painel.js';
import { rotaRevenda, ROTAS_REVENDA } from './revenda.js';
import { reservarStock, libertarStock, acertarStock, esgotados } from './stock.js';
import { visita } from './visitas.js';
import { erro } from '../../src/lib/regras.mjs';

// Os objetos duráveis (objecto.js): cada encomenda e o contador (dos emails por endereço e dos códigos da revenda); e o
// do stock (stock.js).
export { Encomenda, Contador } from './objecto.js';
export { Stock } from './stock.js';
// O que o painel da R-Digital lê: só totais (resumo.js).
export { Resumo } from './resumo.js';

const JANELA_DE_REENTREGA_SEGUNDOS = 3600;   // até quando vale pedir à Stripe que reentregue
/* A reserva de um aviso (enc.avisando) deixa de valer ao fim disto: a entrega que a fez morreu antes de gravar. */
const RESERVA_MS = 120_000;
// O aviso ao cliente sem pagamento («Falta pagar»), com o travão por endereço (podeAvisarCliente).
const TRAVADOS = Object.freeze(['porPagar']);
/* O que o avisar() diz quando NADA saiu para o cliente por falta de condições (sem a ligação ao email, sem remetente,
   sem referência): o aviso não se dá como mandado, não conta para o travão, e um evento seguinte ainda o manda. */
const NAO_SAIU = Object.freeze(['sem referência', 'sem chave', 'sem remetente']);

/* ---------------------------------------------------------------- CORS
   Só as origens de ALLOWED_ORIGINS. Um pedido SEM Origin (o curl, um servidor) não é um pedido entre origens: segue
   sem cabeçalhos CORS. Um pedido com uma origem desconhecida, 403. */
const origensDe = (env) => String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
function corsDe(request, env) {
  const origem = request.headers.get('Origin');
  if (!origem) return {};
  if (!origensDe(env).includes(origem)) return null;
  return {
    'Access-Control-Allow-Origin': origem,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

/* ---------------------------------------------------------------- os travões do /checkout e da /revenda
   Primeiro o da Cloudflare (os bindings TRAVAO_CHECKOUT e TRAVAO_REVENDA, 5 por minuto por IP, contados em todas as
   localizações); se o binding faltar ou falhar, vale o de memória, que só trava este isolate. Cada /checkout aceite abre
   uma sessão na Stripe e grava no KV; cada código da revenda manda um email. No IPv6, cada ligação tem uma rede /64
   inteira: conta-se a rede, não o endereço. */
const batidas = new Map();
function travadoEmMemoria(chave, agora = Date.now()) {
  const r = batidas.get(chave);
  if (!r || agora - r.inicio > 60_000) { batidas.set(chave, { inicio: agora, n: 1 }); return false; }
  r.n += 1;
  if (batidas.size > 5000) batidas.clear();
  return r.n > 10;
}
export { chaveDoIp };
export async function travado(env, ip, qual = 'checkout') {
  const chave = `${qual}:${chaveDoIp(ip)}`;
  const binding = qual === 'revenda' ? env.TRAVAO_REVENDA : env.TRAVAO_CHECKOUT;
  if (binding && typeof binding.limit === 'function') {
    try {
      const { success } = await binding.limit({ key: chave });
      if (!success) return true;
    } catch (e) {
      console.error('travão da Cloudflare falhou (vale o de memória):', e.message);
    }
  }
  return travadoEmMemoria(chave);
}

/* ---------------------------------------------------------------- POST /checkout */

/* O nome de uma linha do catálogo na língua do pedido (o português, se faltar o inglês; o id, se não estiver lá). */
function nomeDaLinhaNoCatalogo(catalogo, id, lingua) {
  const n = catalogo && catalogo.produtos && catalogo.produtos[id] && catalogo.produtos[id].nome;
  if (!n) return id;
  return (lingua === 'en' && n.en) || n.pt || id;
}

async function checkout(request, env, cors) {
  const { corpo, resposta } = await lerCorpoJson(request, cors);
  if (resposta) return resposta;
  const lingua = corpo.lingua === 'en' ? 'en' : 'pt';
  const ip = request.headers.get('CF-Connecting-IP') || 'desconhecido';
  if (await travado(env, ip, 'checkout')) return json({ erro: erro('travao', lingua) }, 429, cors);
  // Sem a chave da Stripe não há encomendas (aqui só se vende com pagamento): diz-se já, sem ler o catálogo.
  if (!env.STRIPE_SECRET_KEY) return json({ erro: erro('sem-stripe', lingua) }, 503, cors);

  const lido = await lerCatalogo(env);
  if (!lido.ok) {
    console.error('catálogo por ler:', lido.razao);
    return json({ erro: erro('catalogo', lingua) }, 503, cors);
  }
  const catalogo = lido.catalogo;

  let pedido;
  try {
    pedido = validarPedido(corpo, catalogo);
  } catch (e) {
    if (e instanceof ErroDoPedido) return json(e.corpo, e.status, cors);
    throw e;
  }
  // O que o site mostrou tem de ser o que se cobra: se um preço mudou entretanto, o site redesenha (e o cesto fica).
  if (pedido.total_cents !== corpo.total_cents) return json({ erro: erro('precos', lingua) }, 409, cors);

  const em = agoraISO();
  const id = await idLivre(env, hojeLisboa());
  const termosPagina = `${siteUrl(env)}${lingua === 'en' ? '/en/terms/' : '/termos/'}`;
  const enc = criarEncomenda({ id, chave: novaChave(), pedido, catalogo, termosPagina, em });

  /* O STOCK (§10): as peças contadas reservam-se antes de abrir a página da Stripe. Se uma já não chega, 409 com o que
     falta (o site diz qual). Se o stock não responder (uma avaria), vende-se como antes: só uma falta a sério pára. */
  let reservou = false;
  try {
    const r = await reservarStock(env, enc);
    if (r && r.ok === false && Array.isArray(r.falta) && r.falta.length) {
      const [primeira] = r.falta;
      const nome = nomeDaLinhaNoCatalogo(catalogo, primeira.id, lingua);
      return json({ erro: erro(primeira.ha > 0 ? 'poucas' : 'esgotado', lingua, { nome, n: primeira.ha }), campo: 'stock', esgotados: r.falta }, 409, cors);
    }
    reservou = Boolean(r && r.ok);
  } catch (e) {
    console.error('STOCK POR RESERVAR (a encomenda segue sem ele)', id, e.message);
  }
  const largarReserva = () => (reservou ? libertarStock(env, enc).catch((err) => console.error('reserva do stock por largar', id, err.message)) : null);

  // A sessão da Stripe primeiro, a encomenda depois: um pedido que a Stripe recuse não gasta escritas. E a pessoa só
  // recebe o endereço da página de pagamento com a encomenda já gravada: não paga uma encomenda que não existe.
  let sessao;
  try {
    sessao = await criarSessao(env, enc, catalogo);
  } catch (e) {
    console.error('a Stripe não abriu a sessão', id, e.status, e.codigo, e.message);
    await largarReserva();
    return json({ erro: erro('stripe', lingua) }, 502, cors);
  }
  enc.stripe = { ...(enc.stripe || {}), session_id: sessao.id };
  try {
    await gravarEncomenda(env, enc, { em });
    await env.ORDERS.put(`session:${sessao.id}`, id, { expirationTtl: TTL_ENCOMENDA });
  } catch (e) {
    console.error('ENCOMENDA NÃO GRAVADA', id, sessao.id, e.message);
    // A página da Stripe fecha-se: ninguém paga uma encomenda que não ficou registada.
    await stripeFetch(env, `/checkout/sessions/${encodeURIComponent(sessao.id)}/expire`, { method: 'POST' })
      .catch((err) => console.error('a página da Stripe não fechou', id, sessao.id, err.status, err.message));
    await largarReserva();
    return json({ erro: erro('registo', lingua) }, 503, cors);
  }
  return json({ encomenda: id, chave: enc.chave, url: sessao.url, total_cents: enc.total_cents }, 200, cors);
}

/* ---------------------------------------------------------------- GET /encomenda */

/* A pessoa aterra na página «obrigado» segundos depois de pagar, antes de o webhook chegar: a sessão da Stripe é a
   fonte mais fresca. Só promove o que se mostra (gravar é do webhook), e só uma encomenda «pendente». Paga por
   Multibanco, a sessão completa-se sem pagamento: a referência lê-se do PaymentIntent dela (o webhook pode ainda não a
   ter trazido). */
async function promoverPelaSessao(env, s, vista) {
  if (!env.STRIPE_SECRET_KEY) return;
  try {
    const sessao = await stripeFetch(env, `/checkout/sessions/${encodeURIComponent(s)}?expand%5B%5D=payment_intent`, { method: 'GET' });
    if (sessao.payment_status && sessao.payment_status !== 'unpaid') {
      vista.estado = 'paga';
      delete vista.multibanco;   // paga: já não há referência para pagar
    } else if (!vista.multibanco) {
      const mb = multibancoDe(sessao.payment_intent);
      if (mb) vista.multibanco = { entidade: mb.entidade, referencia: mb.referencia, validade: mb.validade };
    }
  } catch (err) {
    console.error('sessão por ler', s, err.message);
  }
}

/* A vista pública na língua da encomenda: em inglês, os nomes vêm do catálogo do momento (com a cache de 60 s). */
async function vistaDe(env, enc) {
  const lido = enc.lingua === 'en' ? await lerCatalogo(env) : null;
  return vistaPublica(enc, lido && lido.ok ? lido.catalogo : null);
}

async function encomenda(url, env, cors) {
  const e = url.searchParams.get('e'), c = url.searchParams.get('c') || '', s = url.searchParams.get('s');
  const naoHa = () => json({ erro: erro('nao-encontrada', url.searchParams.get('lingua')) }, 404, cors);
  if (e) {
    if (!RE_ID.test(e) || !RE_CHAVE.test(c)) return naoHa();
    const enc = await lerEncomenda(env, e);
    if (!enc || !iguais(enc.chave, c)) return naoHa();
    const vista = await vistaDe(env, enc);
    // de volta da Stripe (o success_url leva o número, a chave e a sessão): a sessão é a mais fresca
    if (vista.estado === 'pendente' && s && enc.stripe && enc.stripe.session_id === s) await promoverPelaSessao(env, s, vista);
    return json(vista, 200, cors);
  }
  if (s) {
    // Só por sessões que este Worker abriu (o índice session:): não serve de procurador à Stripe.
    if (!/^cs_[A-Za-z0-9_]{10,}$/.test(s)) return naoHa();
    const id = await env.ORDERS.get(`session:${s}`);
    const enc = id && RE_ID.test(id) ? await lerEncomenda(env, id) : null;
    if (!enc || !enc.stripe || enc.stripe.session_id !== s) return naoHa();
    const vista = await vistaDe(env, enc);
    if (vista.estado === 'pendente') await promoverPelaSessao(env, s, vista);
    return json(vista, 200, cors);
  }
  return json({ erro: url.searchParams.get('lingua') === 'en' ? 'The order number is missing.' : 'Falta o número da encomenda.' }, 400, cors);
}

/* ---------------------------------------------------------------- POST /encomenda/desistir
   A pessoa voltou da página da Stripe sem pagar («Voltar», ou o «voltar» do browser): a página dela fecha-se já, e a
   encomenda pendente fica «expirou», sem emails (a pessoa está no site). A página fecha-se PRIMEIRO: se a pessoa pagou
   nesse instante, a Stripe recusa, e a encomenda fica para o webhook. Pede o número e a chave da encomenda (só quem a
   fez os tem). */
/* Os estados de uma encomenda já feita e paga (FEITAS, encomenda.js): quem pagou o Multibanco no banco — ou cuja página
   da Stripe voltou atrás depois de o webhook a marcar — e carrega em «Voltar» não pode ouvir «não se cobrou nada» e
   pagar outra vez. */
async function desistir(request, env, cors) {
  const { corpo, resposta } = await lerCorpoJson(request, cors);
  if (resposta) return resposta;
  const e = typeof corpo.e === 'string' ? corpo.e : '', c = typeof corpo.c === 'string' ? corpo.c : '';
  const naoHa = () => json({ erro: erro('nao-encontrada', corpo.lingua) }, 404, cors);
  if (!RE_ID.test(e) || !RE_CHAVE.test(c)) return naoHa();
  const enc = await lerEncomenda(env, e);
  if (!enc || !iguais(enc.chave, c)) return naoHa();
  const sessao = enc.stripe && enc.stripe.session_id;
  if (FEITAS.includes(enc.estado)) return json({ estado: enc.estado, feita: true, ...(sessao ? { s: sessao } : {}) }, 200, cors);
  if (enc.estado !== 'pendente') return json({ estado: enc.estado }, 200, cors);
  if (sessao && env.STRIPE_SECRET_KEY) {
    try {
      await stripeFetch(env, `/checkout/sessions/${encodeURIComponent(sessao)}/expire`, { method: 'POST' });
    } catch (err) {
      /* A página não fechou: pergunta-se à Stripe porquê. Completou-se — pagou nesse instante, ou escolheu Multibanco e
         já tem a referência (a Stripe fica na página da referência e não volta ao site; o «voltar» do browser traz a
         pessoa ao finalizar) —: a encomenda está feita, e o site leva-a à «obrigado» (`feita`, com a sessão, que mostra
         a referência). Já tinha expirado: segue para «expirou», como se fechasse agora. Sem resposta: fica. */
      const s = await stripeFetch(env, `/checkout/sessions/${encodeURIComponent(sessao)}`, { method: 'GET' }).catch(() => null);
      if (!s || s.status !== 'expired') {
        if (s && s.status === 'complete') return json({ estado: s.payment_status && s.payment_status !== 'unpaid' ? 'paga' : enc.estado, feita: true, s: sessao }, 200, cors);
        console.error('desistir: a página da Stripe não fechou', e, err.status, err.message);
        return json({ estado: enc.estado }, 200, cors);
      }
    }
  }
  const r = await alterarEncomenda(env, e, (x) => {
    if (x.estado !== 'pendente') return { parar: true };
    mudarEstado(x, 'expirou', { por: 'cliente', nota: 'Voltou da página de pagamento sem pagar.' });
    return {};
  });
  // a reserva do stock sai já (sem esperar pelo «expired» da Stripe)
  if (r.enc) await acertarStock(env, r.enc).catch((err) => console.error('stock por acertar (desistir)', e, err.message));
  return json({ estado: r.enc ? r.enc.estado : 'expirou' }, 200, cors);
}

/* ---------------------------------------------------------------- POST /stripe/webhook
   Sem CORS, sem Origin, sem travão: a Stripe não é um browser, e um 403/429 provocava reentregas sem fim. O estado
   grava-se ANTES do 200 (num waitUntil, uma falha perdia o pagamento); a marca do evento grava-se DEPOIS de aplicar e
   de enviar (antes, uma reentrega encontrava a marca e engolia o evento). Um 500 pede à Stripe que reentregue: um email
   que falhou (só esse destinatário se repete). */
async function webhook(request, env) {
  if (request.method !== 'POST') return new Response('método', { status: 405 });
  if (!env.STRIPE_WEBHOOK_SECRET) return new Response('webhook por ligar', { status: 503 });
  const bruto = await request.text();   // UMA vez: a assinatura é sobre os bytes crus
  let evento;
  try {
    evento = await verificarAssinatura(bruto, request.headers.get('stripe-signature'), env.STRIPE_WEBHOOK_SECRET, Math.floor(Date.now() / 1000));
  } catch (e) {
    console.error('webhook rejeitado:', e.message);
    return new Response('assinatura inválida', { status: 400 });
  }
  if (!evento || typeof evento.id !== 'string' || typeof evento.type !== 'string') return new Response('evento inválido', { status: 400 });
  const marca = `evt:${evento.id}`;
  if (await env.ORDERS.get(marca)) return new Response('repetido');

  const obj = (evento.data && evento.data.object) || {};
  const id = await idDoEvento(env, obj);
  const enc = id && RE_ID.test(id) ? await lerEncomenda(env, id) : null;
  if (!enc) {
    if (id && RE_ID.test(id)) {
      // Sabe-se a encomenda mas ela ainda não se vê (a Stripe entrega em segundos): pede-se reentrega em vez de
      // deitar fora um pagamento.
      const idade = Math.floor(Date.now() / 1000) - (evento.created || 0);
      if (idade < JANELA_DE_REENTREGA_SEGUNDOS) return new Response('encomenda ainda não visível', { status: 409 });
      console.error('ENCOMENDA NÃO ENCONTRADA', id, evento.type, 'ao fim de', idade, 's');
    } else {
      console.log('evento sem encomenda nossa', evento.type, obj.id);
    }
    return new Response('sem encomenda');
  }
  // Só as sessões que este Worker abriu para ESTA encomenda (e os pagamentos delas): outra integração na mesma conta
  // da Stripe, com o mesmo número na metadata, não mexe aqui.
  if (!eDestaEncomenda(enc, evento)) {
    console.log('evento de outra sessão ignorado', evento.type, obj.id, id);
    return new Response('ignorado');
  }

  /* O evento aplica-se à encomenda como está AGORA, e grava-se sem perder outra escrita (alterarEncomenda: se outra
     passou entretanto — o painel, outro evento —, relê-se e aplica-se outra vez). O meio de pagamento, quando a sessão
     não o diz, pergunta-se à cobrança antes de gravar. */
  const em = agoraISO();
  const r = await alterarEncomenda(env, id, async (x) => {
    const antes = JSON.stringify(x);
    const { avisos } = aplicarEvento(x, evento, em);
    if (avisos.includes('paga') && !x.stripe.metodo) {
      const metodo = await metodoDaCobranca(env, x.stripe.payment_intent);
      if (metodo) x.stripe.metodo = metodo;
    }
    const mudou = JSON.stringify(x) !== antes;
    return mudou ? { avisos, mudou } : { avisos, mudou, parar: true };
  }, { em });
  if (!r.enc) return new Response('sem encomenda');
  /* O STOCK (§10) pelo estado de agora, mesmo quando o evento não mudou nada: uma entrega que falhou a meio acaba aqui.
     Se não se acertar, a resposta é 500 (no fim, depois dos emails): a Stripe volta a entregar, e os emails já
     mandados não se repetem. */
  let stockPorAcertar = false;
  try {
    await acertarStock(env, r.enc);
  } catch (e) {
    stockPorAcertar = true;
    console.error('STOCK POR ACERTAR', id, r.enc.estado, e.message);
  }
  // O índice pi: quando se fica a saber o pagamento (é por ele que um reembolso chega cá).
  const pi = r.enc.stripe && r.enc.stripe.payment_intent;
  if (pi && (await env.ORDERS.get(`pi:${pi}`)) !== id) await env.ORDERS.put(`pi:${pi}`, id, { expirationTtl: TTL_ENCOMENDA });

  /* Cada aviso vai uma vez (a marca enc.avisos, lida da encomenda de agora). O resultado grava-se mesmo quando um email
     falha: na reentrega, só se repete o destinatário que falhou (o outro não recebe o mesmo email duas vezes). O «Falta
     pagar» tem o travão por endereço, e só conta quando SAI: se nada saiu (sem a ligação ao email, sem remetente, sem
     referência, ou a Cloudflare recusou), devolve-se o que se contou. Quando nada saiu por falta de condições, também
     não se grava como mandado: um evento seguinte (outro requires_action, ou a sessão a completar-se) ainda o manda.
     A RESERVA: duas entregas ao mesmo tempo (no Multibanco, o requires_action e a sessão completa chegam no mesmo
     segundo) liam as duas «ainda não foi» e o cliente recebia o «Falta pagar» duas vezes (visto no ensaio de 10 dez).
     Antes de mandar, a entrega reserva o aviso na encomenda (enc.avisando, numa escrita que confere a versão: só uma
     ganha); a outra vê a reserva e não manda. A reserva sai quando o resultado se grava (ou quando nada saiu), e uma
     que ficou (a entrega morreu a meio) deixa de valer ao fim de RESERVA_MS. */
  const largarReserva = (x, aviso) => {
    if (!x.avisando) return;
    delete x.avisando[aviso];
    if (!Object.keys(x.avisando).length) delete x.avisando;
  };
  let enviou = false;
  let porMandar = false;
  let emCurso = false;
  // O catálogo do momento (os nomes em inglês, a loja de levantar), só quando há avisos; sem ele, os emails seguem com
  // o que está gravado na encomenda.
  const lido = r.avisos.length ? await lerCatalogo(env) : null;
  const catalogo = lido && lido.ok ? lido.catalogo : null;
  for (const aviso of r.avisos) {
    const reservaEm = agoraISO();
    const reserva = await alterarEncomenda(env, id, (x) => {
      const feito = x.avisos && x.avisos[aviso];
      if (feito && !falhou(feito)) return { parar: true, saltar: true };
      const outra = x.avisando && x.avisando[aviso];
      if (outra && Date.now() - Date.parse(outra) < RESERVA_MS) return { parar: true, saltar: true, emCurso: true };
      x.avisando = { ...(x.avisando || {}), [aviso]: reservaEm };
      return {};
    }, { em: reservaEm });
    if (reserva.emCurso) emCurso = true;
    if (!reserva.enc || reserva.saltar) continue;
    // a reserva é nossa: se algo rebentar daqui até ao resultado gravado, larga-se, para a reentrega não ficar 2 minutos à espera
    let largada = false;
    try {
      const actual = reserva.enc;
      const anterior = actual.avisos && actual.avisos[aviso];
      const extras = { origem: 'stripe', catalogo };
      if (anterior) extras.so = { cliente: anterior.cliente === 'falhou', loja: anterior.loja === 'falhou' };
      const paraCliente = !extras.so || extras.so.cliente;
      const email = actual.cliente && actual.cliente.email;
      let contou = false;
      if (TRAVADOS.includes(aviso) && paraCliente) {
        if (await podeAvisarCliente(env, email)) contou = true;
        else extras.semCliente = 'travado: emails de mais para este endereço hoje';
      }
      const resultado = await avisar(env, aviso, actual, extras);
      if (contou && (NAO_SAIU.includes(resultado.cliente) || resultado.cliente === 'falhou')) await devolverAviso(env, email);
      if (TRAVADOS.includes(aviso) && NAO_SAIU.includes(resultado.cliente)) {
        porMandar = true;
        await alterarEncomenda(env, id, (x) => { largarReserva(x, aviso); return {}; });
        largada = true;
        continue;
      }
      const juntos = juntarAvisos(anterior, resultado);
      await alterarEncomenda(env, id, (x) => { x.avisos = { ...(x.avisos || {}), [aviso]: juntos }; largarReserva(x, aviso); return {}; });
      largada = true;
      if (falhou(juntos)) {
        console.error('EMAIL NÃO ENVIADO', aviso, id, JSON.stringify(juntos), '— 500 para a Stripe reentregar');
        return new Response('emails por enviar', { status: 500 });
      }
      enviou = true;
    } finally {
      if (!largada) await alterarEncomenda(env, id, (x) => { largarReserva(x, aviso); return {}; }).catch(() => {});
    }
  }
  /* Outra entrega tem o aviso reservado (e pode morrer antes de o gravar): 503 para a Stripe reentregar. Não bloqueia nada:
     o estado da encomenda já ficou gravado acima; a reentrega vê o aviso feito e acaba com 200, ou, passados RESERVA_MS
     (2 minutos), a reserva velha deixa de valer e é ela que manda. A Stripe reentrega com intervalos crescentes durante
     dias, por isso o ciclo acaba sempre numa destas duas saídas. */
  if (emCurso) return new Response('aviso a ser enviado por outra entrega', { status: 503 });
  if (stockPorAcertar) return new Response('stock por acertar', { status: 500 });
  // A marca do evento só quando houve efeitos que não se querem repetir (cada escrita conta) e nada ficou por mandar.
  if ((r.mudou || enviou) && !porMandar) await env.ORDERS.put(marca, '1', { expirationTtl: TTL_EVENTO });
  return new Response('ok');
}

/* ---------------------------------------------------------------- o encaminhador */

const PUBLICAS = Object.freeze(['/checkout', '/encomenda', '/encomenda/desistir', '/stock', '/visita', ...ROTAS_REVENDA]);

/* GET /stock: as linhas esgotadas, para o site (e para o build, sem Origin). Guarda-se 15 s no browser. Se o stock não
   responder, nada está esgotado (o /checkout confere outra vez). */
async function stockDoSite(env, cors) {
  let lista = [];
  try { lista = await esgotados(env); } catch (e) { console.error('stock por ler', e.message); return json({ esgotados: [] }, 200, { ...cors, 'Cache-Control': 'no-store' }); }
  return json({ esgotados: lista }, 200, { ...cors, 'Cache-Control': 'public, max-age=15', Vary: 'Origin' });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const caminho = url.pathname.replace(/\/+$/, '') || '/';
    let cors = {};
    try {
      if (caminho === '/stripe/webhook') return await webhook(request, env);
      if (caminho === '/painel' || caminho.startsWith('/painel/')) return await rotaPainel(request, env, url, caminho);

      const daOrigem = corsDe(request, env);
      if (!daOrigem) return json({ erro: 'Origem não autorizada.' }, 403);
      cors = daOrigem;
      if (request.method === 'OPTIONS') return PUBLICAS.includes(caminho) ? new Response(null, { status: 204, headers: cors }) : json({ erro: 'Rota desconhecida.' }, 404, cors);
      if (caminho === '/checkout') return request.method === 'POST' ? await checkout(request, env, cors) : json({ erro: 'Método não permitido.' }, 405, cors);
      if (caminho === '/encomenda') return request.method === 'GET' ? await encomenda(url, env, cors) : json({ erro: 'Método não permitido.' }, 405, cors);
      if (caminho === '/encomenda/desistir') return request.method === 'POST' ? await desistir(request, env, cors) : json({ erro: 'Método não permitido.' }, 405, cors);
      if (caminho === '/stock') return request.method === 'GET' ? await stockDoSite(env, cors) : json({ erro: 'Método não permitido.' }, 405, cors);
      if (caminho === '/visita') return request.method === 'POST' ? await visita(request, env, ctx, cors) : json({ erro: 'Método não permitido.' }, 405, cors);
      if (ROTAS_REVENDA.includes(caminho)) {
        const ip = request.headers.get('CF-Connecting-IP') || 'desconhecido';
        if (await travado(env, ip, 'revenda')) return json({ erro: erro('travao', url.searchParams.get('lingua')) }, 429, cors);
        return await rotaRevenda(request, env, url, caminho, cors, ctx);
      }
      if (caminho === '/') return json({ ok: true, servico: 'worldinshop-encomendas' }, 200, cors);
      return json({ erro: 'Rota desconhecida.' }, 404, cors);
    } catch (e) {
      console.error('erro não previsto', caminho, e && e.stack ? e.stack : e);
      return json({ erro: erro('imprevisto') }, 500, cors);
    }
  },
};
