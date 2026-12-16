/* O STOCK (docs/ENCOMENDAS.md, §10): quantas há de cada linha do catálogo (o id da linha: a peça, ou a variante
 * peça~tamanho+opção), para o site dizer «Esgotado» e o /checkout não vender o que já não há. Pedido da Brenda a 16 dez
 * 2026: o número de cada peça no painel; as vendas do site descontam sozinhas, as das lojas acerta ela; a 0, a peça
 * fica no site com «Esgotado».
 *
 * SÓ SE CONTA O QUE A LOJA CONTOU: uma linha sem número vende-se sempre (como antes do stock). Uma com número vende-se
 * até ao que há.
 *
 * UM OBJETO DURÁVEL SÓ (o «loja», na jurisdição da UE, como os outros): as contas, as reservas das encomendas por
 * pagar e o passo em que cada encomenda vai. Tudo passa por ele, um pedido de cada vez (blockConcurrencyWhile): dois
 * pagamentos abertos ao mesmo tempo pela última peça, só um a leva.
 *
 * O CICLO DE UMA ENCOMENDA (a marca `enc:<id>` diz o passo; cada passo faz-se uma vez, por mais que se repita):
 *   reservar  o /checkout, antes de abrir a página da Stripe: há o que se pede? (as contas menos as reservas das
 *             outras); se não, nada se reserva e o /checkout diz o que falta. A reserva vale até `ate`: a página da
 *             Stripe dura 31 minutos; com o Multibanco, até a referência deixar de valer (prolongar).
 *   vender    o pagamento entrou (paga, pronta, enviada, entregue): desconta-se das contas.
 *   libertar  ficou por pagar (expirou, falhou, a pessoa desistiu, ou a loja anulou antes do pagamento): a reserva sai.
 *   repor     anulada ou reembolsada depois de paga: volta às contas o que se descontou.
 * O stock acerta-se pelo ESTADO da encomenda (acertarStock), e não pela mudança: uma entrega repetida da Stripe, ou uma
 * que falhou a meio, acaba sempre no mesmo sítio.
 *
 * O PAINEL muda as contas com o que tinha lido (definir): se uma venda entrou entretanto, a mudança dele soma-se por
 * cima (leu 5, escreveu 6, vendeu-se uma entretanto: ficam 5). Sem número (`depois: null`), a linha deixa de se contar.
 *
 * O SITE só lê os ids esgotados (GET /stock: sem as contas). */

import { pedirAoObjecto } from './objecto.js';
import { FEITAS } from './encomenda.js';

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* O id de uma linha do catálogo: a peça, e talvez ~tamanho e +opção (os ids de content/produtos). */
export const RE_LINHA = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:~[a-z0-9]+(?:-[a-z0-9]+)*)?(?:\+[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
export const MAX_CONTA = 99999;
export const MAX_MUDANCAS = 500;
/* A reserva do /checkout: a página da Stripe (31 min) e uma margem para o webhook chegar. */
export const RESERVA_CHECKOUT_MS = 41 * 60 * 1000;
/* Com o Multibanco: até a referência deixar de valer, mais uma hora; sem validade conhecida, 8 dias. */
const DEPOIS_DA_REFERENCIA_MS = 3600 * 1000;
const RESERVA_MULTIBANCO_MS = 8 * 86400 * 1000;

/* ---------------------------------------------------------------- o objeto */

/* O que está reservado agora (as reservas por acabar), por linha; `salvo`: sem a desta encomenda. */
export function reservadoDe(reservas, agora, salvo = null) {
  const r = {};
  for (const [enc, x] of Object.entries(reservas || {})) {
    if (enc === salvo || !(x && x.ate > agora)) continue;
    for (const [id, q] of Object.entries(x.linhas || {})) r[id] = (r[id] || 0) + q;
  }
  return r;
}

/* As linhas que estão esgotadas: contadas, e sem nada além do reservado. */
export const esgotadosDe = (contas, reservado) => Object.keys(contas).filter((id) => contas[id] - (reservado[id] || 0) <= 0).sort();

async function lerTudo(s, agora) {
  const contas = (await s.get('contas')) ?? {};
  const reservas = (await s.get('reservas')) ?? {};
  // as reservas que acabaram já não contam: saem (o passo da encomenda fica na marca dela)
  let limpou = false;
  for (const [k, x] of Object.entries(reservas)) if (!(x && x.ate > agora)) { delete reservas[k]; limpou = true; }
  return { contas, reservas, limpou };
}
const vista = (contas, reservas, agora) => ({ contas, reservado: reservadoDe(reservas, agora) });

const OPS = {
  async ler(s, c, agora) {
    const { contas, reservas } = await lerTudo(s, agora);
    return vista(contas, reservas, agora);
  },

  async definir(s, c, agora) {
    const { contas, reservas } = await lerTudo(s, agora);
    const ajustadas = [];
    for (const m of c.mudancas) {
      const ha = tem(contas, m.id) ? contas[m.id] : null;
      let fica;
      if (m.depois === null) fica = null;
      else if (ha === null || m.antes === null || ha === m.antes) fica = m.depois;
      else fica = Math.min(MAX_CONTA, Math.max(0, ha + (m.depois - m.antes)));
      if (fica === null) delete contas[m.id];
      else contas[m.id] = fica;
      if (fica !== m.depois) ajustadas.push({ id: m.id, pedido: m.depois, ficou: fica });
    }
    await s.put('contas', contas);
    return { ...vista(contas, reservas, agora), ajustadas };
  },

  async reservar(s, c, agora) {
    const marca = `enc:${c.encomenda}`;
    if (await s.get(marca)) return { ok: true, repetida: true };
    const { contas, reservas } = await lerTudo(s, agora);
    const reservado = reservadoDe(reservas, agora);
    const falta = [];
    for (const [id, q] of Object.entries(c.linhas)) {
      if (!tem(contas, id)) continue;
      const ha = contas[id] - (reservado[id] || 0);
      if (q > ha) falta.push({ id, ha: Math.max(0, ha) });
    }
    if (falta.length) return { ok: false, falta };
    reservas[c.encomenda] = { linhas: c.linhas, ate: c.ate };
    await s.put('reservas', reservas);
    await s.put(marca, { passo: 'reservada', em: agora });
    return { ok: true };
  },

  async prolongar(s, c, agora) {
    const marca = await s.get(`enc:${c.encomenda}`);
    if (!marca || marca.passo !== 'reservada') return { ok: true, repetida: true };
    const { reservas } = await lerTudo(s, agora);
    const x = reservas[c.encomenda];
    if (x && x.ate >= c.ate) return { ok: true, repetida: true };
    reservas[c.encomenda] = { linhas: c.linhas, ate: c.ate };
    await s.put('reservas', reservas);
    return { ok: true };
  },

  async vender(s, c, agora) {
    const chave = `enc:${c.encomenda}`;
    const marca = await s.get(chave);
    if (marca && (marca.passo === 'vendida' || marca.passo === 'reposta')) return { ok: true, repetida: true };
    const { contas, reservas } = await lerTudo(s, agora);
    const descontado = {};
    for (const [id, q] of Object.entries(c.linhas)) {
      if (!tem(contas, id)) continue;
      const fica = Math.max(0, contas[id] - q);
      if (contas[id] > fica) descontado[id] = contas[id] - fica;
      contas[id] = fica;
    }
    delete reservas[c.encomenda];
    await s.put('contas', contas);
    await s.put('reservas', reservas);
    await s.put(chave, { passo: 'vendida', descontado, em: agora });
    return { ok: true };
  },

  async libertar(s, c, agora) {
    const chave = `enc:${c.encomenda}`;
    const marca = await s.get(chave);
    if (marca && marca.passo !== 'reservada') return { ok: true, repetida: true };
    const { reservas } = await lerTudo(s, agora);
    delete reservas[c.encomenda];
    await s.put('reservas', reservas);
    await s.put(chave, { passo: 'libertada', em: agora });
    return { ok: true };
  },

  async repor(s, c, agora) {
    const chave = `enc:${c.encomenda}`;
    const marca = await s.get(chave);
    if (!marca || marca.passo === 'reservada') return OPS.libertar(s, c, agora);
    if (marca.passo !== 'vendida') return { ok: true, repetida: true };
    const { contas } = await lerTudo(s, agora);
    // o que se descontou volta (uma linha que entretanto deixou de se contar fica sem número)
    for (const [id, q] of Object.entries(marca.descontado || {})) if (tem(contas, id)) contas[id] = Math.min(MAX_CONTA, contas[id] + q);
    await s.put('contas', contas);
    await s.put(chave, { ...marca, passo: 'reposta', reposta_em: agora });
    return { ok: true };
  },
};

export class Stock {
  constructor(ctx) {
    this.ctx = ctx;
  }

  async fetch(request) {
    let corpo;
    try { corpo = await request.json(); } catch { return json({ erro: 'pedido' }, 400); }
    const op = corpo && typeof corpo.op === 'string' && tem(OPS, corpo.op) ? OPS[corpo.op] : null;
    if (!op) return json({ erro: 'operação' }, 400);
    let resposta;
    await this.ctx.blockConcurrencyWhile(async () => { resposta = await op(this.ctx.storage, corpo, Date.now()); });
    return json(resposta);
  }
}

/* ---------------------------------------------------------------- o que o Worker pede */

const pedirAoStock = (env, corpo) => pedirAoObjecto(env, 'STOCK', 'loja', corpo);
export const temStock = (env) => Boolean(env && env.STOCK);

/* As linhas de uma encomenda: { id: quantidade } (o mesmo id duas vezes soma-se). */
export function linhasDe(enc) {
  const out = {};
  for (const l of (enc && enc.linhas) || []) {
    if (!l || typeof l.id !== 'string' || !Number.isInteger(l.qtd) || l.qtd < 1) continue;
    out[l.id] = (out[l.id] || 0) + l.qtd;
  }
  return out;
}

/* A memória da resposta do GET /stock (10 s), por ligação: cada pedido do site não vai ao objeto. Uma escrita deste
   Worker apaga-a. */
const MEMORIA_MS = 10_000;
const memoria = new WeakMap();
const esquecer = (env) => { if (env && env.STOCK) memoria.delete(env.STOCK); };

/* Reservar as linhas de uma encomenda nova (o /checkout). → { ok: true } ou { ok: false, falta: [{ id, ha }] }; sem a
   ligação STOCK, null (vende-se como antes). */
export async function reservarStock(env, enc, agora = Date.now()) {
  if (!temStock(env)) return null;
  esquecer(env);
  return pedirAoStock(env, { op: 'reservar', encomenda: enc.encomenda, linhas: linhasDe(enc), ate: agora + RESERVA_CHECKOUT_MS });
}

export async function libertarStock(env, enc) {
  if (!temStock(env)) return null;
  esquecer(env);
  return pedirAoStock(env, { op: 'libertar', encomenda: enc.encomenda, linhas: linhasDe(enc) });
}

/* O stock de uma encomenda, pelo estado de agora (ver o ciclo, acima). Pode repetir-se: cada passo faz-se uma vez. */
export async function acertarStock(env, enc, agora = Date.now()) {
  if (!temStock(env) || !enc || !enc.encomenda) return null;
  const e = enc.estado;
  let corpo = null;
  if (FEITAS.includes(e)) corpo = { op: 'vender' };
  else if (e === 'expirou' || e === 'falhou') corpo = { op: 'libertar' };
  else if (e === 'anulada' || e === 'reembolsada') corpo = { op: 'repor' };
  else if (e === 'pendente' && enc.stripe && enc.stripe.multibanco) {
    const validade = Number(enc.stripe.multibanco.validade);
    corpo = { op: 'prolongar', ate: Number.isFinite(validade) && validade > 0 ? validade * 1000 + DEPOIS_DA_REFERENCIA_MS : agora + RESERVA_MULTIBANCO_MS };
  }
  if (!corpo) return null;
  esquecer(env);
  return pedirAoStock(env, { ...corpo, encomenda: enc.encomenda, linhas: linhasDe(enc) });
}

/* GET /stock (o site): só os ids esgotados. Sem a ligação, nada está esgotado. */
export async function esgotados(env) {
  if (!temStock(env)) return [];
  const m = memoria.get(env.STOCK);
  if (m && Date.now() - m.em < MEMORIA_MS) return m.esgotados;
  const { contas, reservado } = await pedirAoStock(env, { op: 'ler' });
  const lista = esgotadosDe(contas || {}, reservado || {});
  memoria.set(env.STOCK, { em: Date.now(), esgotados: lista });
  return lista;
}

/* ---------------------------------------------------------------- as rotas do painel (§10)
   GET /painel/stock → { contas, reservado }
   PUT /painel/stock { mudancas: [{ id, antes, depois }], por } → { contas, reservado, ajustadas }
   `antes` e `depois`: um inteiro de 0 a MAX_CONTA, ou null (sem número: não se conta). */
const eConta = (v) => v === null || (Number.isInteger(v) && v >= 0 && v <= MAX_CONTA);

export async function rotaPainelStock(request, env, corpoJson) {
  if (!temStock(env)) return json({ erro: 'O stock não está ligado neste Worker.' }, 503);
  if (request.method === 'GET') return json(await pedirAoStock(env, { op: 'ler' }));
  if (request.method !== 'PUT') return json({ erro: 'Método não permitido.' }, 405);
  const { corpo, resposta } = await corpoJson(request);
  if (resposta) return resposta;
  const lista = corpo && corpo.mudancas;
  if (!Array.isArray(lista) || !lista.length || lista.length > MAX_MUDANCAS) return json({ erro: 'As mudanças do stock vêm numa lista.' }, 400);
  const vistos = new Set();
  const mudancas = [];
  for (const m of lista) {
    const id = m && typeof m.id === 'string' ? m.id : '';
    if (!RE_LINHA.test(id) || id.length > 200 || vistos.has(id)) return json({ erro: 'Uma linha do stock não se percebe.', id: id.slice(0, 80) }, 400);
    if (!eConta(m.antes) || !eConta(m.depois)) return json({ erro: `O stock vai de 0 a ${MAX_CONTA}.`, id }, 400);
    vistos.add(id);
    mudancas.push({ id, antes: m.antes, depois: m.depois });
  }
  esquecer(env);
  return json(await pedirAoStock(env, { op: 'definir', mudancas }));
}
