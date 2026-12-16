/* A REVENDA DA ZABA ZABI (docs/ENCOMENDAS.md, §8): quem revende entra com o email (tem de estar na lista que a loja
 * autorizou) e um código de 6 algarismos que chega por email; vê os preços de revenda e manda um pedido, sem pagamento
 * (a loja responde por email).
 *
 * OS PREÇOS DE REVENDA E A LISTA DE EMAILS VIVEM SÓ NO KV DESTE WORKER (o repositório do site é público; o catálogo
 * publicado só leva as peças e os mínimos):
 *   revenda:emails               [{ email, nome, desde }]           (o painel muda-a)
 *   revenda:precos               { "<id>": cêntimos }               (o painel muda-os)
 *   revenda-codigo:<email>       { h, tentativas, em }, 15 min      (o resumo SHA-256 do código, nunca o código)
 *   revenda-pedido:<ZZ-…>        o pedido, 400 dias, com os metadados da lista do painel
 * Os códigos pedidos por email contam-se num objeto durável (Contador, janela de uma hora): no máximo 3 por hora.
 *
 * NUNCA SE DIZ SE UM EMAIL ESTÁ NA LISTA: o /revenda/codigo responde sempre { ok: true }. O token da entrada é assinado
 * com o REVENDA_SEGREDO (HMAC-SHA256) e vale 30 dias, mas cada pedido confere outra vez a lista: um email que saiu deixa
 * de entrar (401) mesmo com um token válido. Sem o segredo, a revenda está desligada (503). */

import { json, lerCorpoJson } from './http.js';
import { lerCatalogo, eObjecto } from './catalogo.js';
import { erro, emailValido, MAX } from '../../src/lib/regras.mjs';
import { limpar, hojeLisboa } from './validar.js';
import { aleatorio, iguais, agoraISO, cortar, TTL_ENCOMENDA } from './encomenda.js';
import { enviar, caixaDaLoja, emailCodigoRevenda, emailsPedidoRevenda, resumoDe } from './email.js';
import { pedirAoObjecto } from './objecto.js';

export const ROTAS_REVENDA = Object.freeze(['/revenda/codigo', '/revenda/entrar', '/revenda/precos', '/revenda/pedido']);

export const TTL_CODIGO = 15 * 60;
export const MAX_TENTATIVAS = 5;
export const MAX_CODIGOS_POR_HORA = 3;
export const DURACAO_TOKEN = 30 * 86400;
export const MAX_QTD = 999;
const MAX_LINHAS = 50;
const MAX_EMAILS = 500;
const PEDIDOS_NO_PAINEL = 50;
export const RE_PEDIDO = /^ZZ-\d{8}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;

const temProprio = (o, k) => eObjecto(o) && Object.prototype.hasOwnProperty.call(o, k);
const linguaDe = (x) => (x === 'en' ? 'en' : 'pt');
const lerJson = async (env, chave, omissao) => {
  const bruto = await env.ORDERS.get(chave);
  if (!bruto) return omissao;
  try { return JSON.parse(bruto); } catch { return omissao; }
};

/* ---------------------------------------------------------------- a lista e os preços */

export const lerEmails = async (env) => {
  const l = await lerJson(env, 'revenda:emails', []);
  return Array.isArray(l) ? l.filter((x) => eObjecto(x) && typeof x.email === 'string') : [];
};
export const lerPrecos = async (env) => {
  const p = await lerJson(env, 'revenda:precos', {});
  return eObjecto(p) ? p : {};
};
const autorizado = (lista, email) => lista.find((x) => x.email === email) || null;

/* ---------------------------------------------------------------- o código e o token */

/* Seis algarismos, sem viés (rejeita o resto que não chega a um milhão inteiro). */
export function codigoNovo() {
  const limite = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  for (;;) {
    const [n] = crypto.getRandomValues(new Uint32Array(1));
    if (n < limite) return String(n % 1_000_000).padStart(6, '0');
  }
}
const resumoDoCodigo = (email, codigo) => resumoDe(`${email}:${codigo}`);

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64url = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
async function hmac(segredo, texto) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(texto))));
}

/* O token: «<dados>.<assinatura>», os dados { e: email, x: expira (segundos) } em base64url. */
export async function tokenPara(env, email, agora = Date.now()) {
  const expira = Math.floor(agora / 1000) + DURACAO_TOKEN;
  const dados = b64url(new TextEncoder().encode(JSON.stringify({ e: email, x: expira })));
  return { token: `${dados}.${await hmac(env.REVENDA_SEGREDO, dados)}`, expira: new Date(expira * 1000).toISOString() };
}

/* O email de um token válido (assinatura certa e dentro do prazo), ou null. */
export async function emailDoToken(env, token, agora = Date.now()) {
  const [dados, assinatura, ...resto] = String(token || '').split('.');
  if (!dados || !assinatura || resto.length || !env.REVENDA_SEGREDO) return null;
  if (!iguais(assinatura, await hmac(env.REVENDA_SEGREDO, dados))) return null;
  try {
    const { e, x } = JSON.parse(new TextDecoder().decode(deB64url(dados)));
    return typeof e === 'string' && Number.isInteger(x) && x * 1000 > agora ? e : null;
  } catch {
    return null;
  }
}

/* O revendedor do pedido: o token do Authorization e o email ainda na lista. → { email, nome } ou null. */
async function revendedorDe(request, env) {
  const m = /^Bearer\s+(\S+)$/i.exec(request.headers.get('Authorization') || '');
  const email = m ? await emailDoToken(env, m[1]) : null;
  if (!email) return null;
  return autorizado(await lerEmails(env), email);
}

/* ---------------------------------------------------------------- as rotas públicas */

export async function rotaRevenda(request, env, url, caminho, cors, ctx = null) {
  const linguaDaUrl = linguaDe(url.searchParams.get('lingua'));
  const metodo = caminho === '/revenda/precos' ? 'GET' : 'POST';
  if (request.method !== metodo) return json({ erro: 'Método não permitido.' }, 405, cors);
  if (!env.REVENDA_SEGREDO) return json({ erro: erro('revenda-desligada', linguaDaUrl) }, 503, cors);
  if (caminho === '/revenda/precos') return precos(request, env, linguaDaUrl, cors);
  const { corpo, resposta } = await lerCorpoJson(request, cors, linguaDaUrl);
  if (resposta) return resposta;
  const lingua = typeof corpo.lingua === 'string' ? linguaDe(corpo.lingua) : linguaDaUrl;
  if (caminho === '/revenda/codigo') return pedirCodigo(env, corpo, lingua, cors, ctx);
  if (caminho === '/revenda/entrar') return entrar(env, corpo, lingua, cors);
  return pedido(request, env, corpo, lingua, cors);
}

/* POST /revenda/codigo { email, lingua } → sempre { ok: true } (com um email bem escrito). Só a quem está na lista, e no
   máximo MAX_CODIGOS_POR_HORA por hora, vai um código novo (o anterior deixa de valer). O trabalho (o contador, o
   código, o email) faz-se depois da resposta (waitUntil): o tempo de resposta não diz se o email está na lista. */
async function pedirCodigo(env, corpo, lingua, cors, ctx) {
  const email = limpar(corpo.email).toLowerCase();
  if (!emailValido(email)) return json({ erro: erro('email', lingua), campo: 'email' }, 400, cors);
  const lista = await lerEmails(env);
  if (autorizado(lista, email)) {
    const trabalho = mandarCodigo(env, email, lingua).catch((e) => console.error('o código da revenda falhou:', e.message));
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(trabalho);
    else await trabalho;
  }
  return json({ ok: true }, 200, cors);
}

async function mandarCodigo(env, email, lingua) {
  const contador = `revenda-codigo:${await resumoDe(email)}`;
  try {
    const r = await pedirAoObjecto(env, 'CONTADOR', contador, { max: MAX_CODIGOS_POR_HORA, janela: 'hora' });
    if (r.ok === false) return;
  } catch (e) {
    console.error('o contador dos códigos da revenda falhou (não vai código):', e.message);
    return;
  }
  const codigo = codigoNovo();
  await env.ORDERS.put(`revenda-codigo:${email}`, JSON.stringify({ h: await resumoDoCodigo(email, codigo), tentativas: 0, em: Date.now() }), { expirationTtl: TTL_CODIGO });
  const m = emailCodigoRevenda(env, { codigo, lingua });
  const enviado = await enviar(env, { para: email, ...m, responderA: caixaDaLoja(env, null) || undefined });
  if (enviado !== 'enviado') {
    console.error('o código da revenda não seguiu:', enviado);
    await pedirAoObjecto(env, 'CONTADOR', contador, { menos: true, janela: 'hora' }).catch(() => {});
  }
}

/* POST /revenda/entrar { email, codigo } → { token, email, expira }, ou 400. Gasta o código; cada erro gasta uma das
   MAX_TENTATIVAS. */
async function entrar(env, corpo, lingua, cors) {
  const email = limpar(corpo.email).toLowerCase();
  const codigo = String(corpo.codigo ?? '').replace(/\s/g, '');
  const recusa = () => json({ erro: erro('revenda-codigo', lingua), campo: 'codigo' }, 400, cors);
  if (!emailValido(email) || !/^\d{6}$/.test(codigo)) return recusa();
  const chave = `revenda-codigo:${email}`;
  const guardado = await lerJson(env, chave, null);
  if (!eObjecto(guardado) || typeof guardado.h !== 'string') return recusa();
  const tentativas = Number(guardado.tentativas) || 0;
  if (tentativas >= MAX_TENTATIVAS) { await env.ORDERS.delete(chave); return recusa(); }
  if (!iguais(guardado.h, await resumoDoCodigo(email, codigo))) {
    if (tentativas + 1 >= MAX_TENTATIVAS) await env.ORDERS.delete(chave);
    else {
      const resta = Math.max(60, TTL_CODIGO - Math.floor((Date.now() - (Number(guardado.em) || 0)) / 1000));
      await env.ORDERS.put(chave, JSON.stringify({ ...guardado, tentativas: tentativas + 1 }), { expirationTtl: resta });
    }
    return recusa();
  }
  await env.ORDERS.delete(chave);
  if (!autorizado(await lerEmails(env), email)) return recusa();   // saiu da lista entretanto
  const { token, expira } = await tokenPara(env, email);
  return json({ token, email, expira }, 200, cors);
}

/* GET /revenda/precos (Bearer <token>) → { email, precos } — só das peças que o catálogo ainda tem na revenda. */
async function precos(request, env, lingua, cors) {
  const quem = await revendedorDe(request, env);
  if (!quem) return json({ erro: erro('revenda-sessao', lingua) }, 401, cors);
  const todos = await lerPrecos(env);
  const lido = await lerCatalogo(env);
  const pecas = lido.ok && eObjecto(lido.catalogo.revenda) ? lido.catalogo.revenda : null;
  const visiveis = {};
  for (const [id, c] of Object.entries(todos)) if (Number.isInteger(c) && c > 0 && (!pecas || temProprio(pecas, id))) visiveis[id] = c;
  return json({ email: quem.email, precos: visiveis }, 200, cors);
}

/* As linhas de um pedido, conferidas: cada id na revenda do catálogo, a quantidade 0 ou ≥ mínimo (até MAX_QTD), o
   mesmo id somado, pelo menos uma peça. → { linhas } ou { recusa }. */
export function validarLinhasDaRevenda(catalogo, linhas, precosDaLoja, lingua) {
  const pecas = eObjecto(catalogo && catalogo.revenda) ? catalogo.revenda : {};
  const recusa = (chave, dados) => ({ recusa: { erro: erro(chave, lingua, dados), campo: 'linhas' } });
  if (!Array.isArray(linhas) || !linhas.length || linhas.length > MAX_LINHAS) return recusa('revenda-vazio');
  const somadas = new Map();
  for (const l of linhas) {
    const id = eObjecto(l) && typeof l.id === 'string' ? l.id : '';
    if (!id || !temProprio(pecas, id)) return recusa('revenda-peca');
    if (!Number.isInteger(l.qtd) || l.qtd < 0 || l.qtd > MAX_QTD) return recusa('revenda-qtd');
    somadas.set(id, (somadas.get(id) || 0) + l.qtd);
  }
  const contadas = [];
  for (const [id, qtd] of somadas) {
    if (qtd === 0) continue;
    const p = pecas[id];
    const nome = (eObjecto(p.nome) && (p.nome[lingua] || p.nome.pt)) || id;
    if (qtd > MAX_QTD) return recusa('revenda-qtd');
    if (Number.isInteger(p.minimo) && qtd < p.minimo) return recusa('revenda-minimo', { nome, minimo: p.minimo });
    const preco = Number.isInteger(precosDaLoja[id]) && precosDaLoja[id] > 0 ? precosDaLoja[id] : null;
    const nomePt = (eObjecto(p.nome) && p.nome.pt) || id;
    contadas.push({ id, nome: nomePt, qtd, unitario_cents: preco, total_cents: preco === null ? null : preco * qtd });
  }
  if (!contadas.length) return recusa('revenda-vazio');
  return { linhas: contadas };
}

/* POST /revenda/pedido (Bearer <token>) { linhas, notas, lingua } → { pedido }. Grava-o e manda «Pedido de revenda» à
   loja (em português, com os preços de revenda; «Responder para» o revendedor) e a cópia ao revendedor. */
async function pedido(request, env, corpo, lingua, cors) {
  const quem = await revendedorDe(request, env);
  if (!quem) return json({ erro: erro('revenda-sessao', lingua) }, 401, cors);
  const lido = await lerCatalogo(env);
  if (!lido.ok) {
    console.error('catálogo por ler (revenda):', lido.razao);
    return json({ erro: erro('catalogo', lingua) }, 503, cors);
  }
  const notas = limpar(corpo.notas, Infinity, { linhas: true });
  if (notas.length > MAX.notas) return json({ erro: erro('revenda-notas', lingua), campo: 'notas' }, 400, cors);
  const precosDaLoja = await lerPrecos(env);
  const v = validarLinhasDaRevenda(lido.catalogo, corpo.linhas, precosDaLoja, lingua);
  if (v.recusa) return json(v.recusa, 400, cors);

  const conhecidos = v.linhas.filter((l) => l.total_cents !== null);
  const criado_em = agoraISO();
  let id;
  for (let i = 0; i < 5 && !id; i++) {
    const tentativa = `ZZ-${hojeLisboa().replace(/-/g, '')}-${aleatorio(6)}`;
    if (!(await env.ORDERS.get(`revenda-pedido:${tentativa}`))) id = tentativa;
  }
  if (!id) return json({ erro: erro('registo', lingua) }, 503, cors);
  const p = {
    pedido: id,
    email: quem.email,
    nome: typeof quem.nome === 'string' ? quem.nome : '',
    lingua,
    linhas: v.linhas,
    total_cents: conhecidos.reduce((s, l) => s + l.total_cents, 0),
    precos_por_confirmar: conhecidos.length !== v.linhas.length,
    notas,
    criado_em,
  };
  const ms = emailsPedidoRevenda(env, p, lido.catalogo);
  const loja = caixaDaLoja(env, null, lido.catalogo);
  const [paraLoja, paraRevendedor] = await Promise.all([
    loja ? enviar(env, { para: loja, ...ms.loja, responderA: quem.email }) : 'sem destinatário',
    enviar(env, { para: quem.email, ...ms.revendedor, responderA: loja || undefined }),
  ]);
  p.avisos = { em: agoraISO(), loja: paraLoja, revendedor: paraRevendedor };
  await env.ORDERS.put(`revenda-pedido:${id}`, JSON.stringify(p), {
    expirationTtl: TTL_ENCOMENDA,
    metadata: { email: cortar(quem.email, 80), total_cents: p.total_cents, criado_em, linhas: v.linhas.length },
  });
  return json({ pedido: id }, 200, cors);
}

/* ---------------------------------------------------------------- o painel (o segredo já se conferiu em painel.js) */

export async function rotaPainelRevenda(request, env, resto) {
  if (resto === '/revenda') return request.method === 'GET' ? painelRevenda(env) : json({ erro: 'Método não permitido.' }, 405);
  if (resto === '/revenda/emails' || resto === '/revenda/precos') {
    if (request.method !== 'PUT') return json({ erro: 'Método não permitido.' }, 405);
    const { corpo, resposta } = await lerCorpoJson(request);
    if (resposta) return resposta;
    return resto === '/revenda/emails' ? mudarEmails(env, corpo) : mudarPrecos(env, corpo);
  }
  return json({ erro: 'Rota desconhecida.' }, 404);
}

/* GET /painel/revenda → { emails, precos, pedidos: [os 50 últimos] }. */
async function painelRevenda(env) {
  const chaves = [];
  let cursor;
  do {
    const r = await env.ORDERS.list({ prefix: 'revenda-pedido:', cursor, limit: 1000 });
    chaves.push(...(r.keys || []));
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  const ultimas = chaves
    .sort((a, b) => {
      const ca = (a.metadata && a.metadata.criado_em) || a.name, cb = (b.metadata && b.metadata.criado_em) || b.name;
      return cb < ca ? -1 : cb > ca ? 1 : 0;
    })
    .slice(0, PEDIDOS_NO_PAINEL);
  const pedidos = (await Promise.all(ultimas.map((k) => lerJson(env, k.name, null)))).filter(Boolean);
  return json({ emails: await lerEmails(env), precos: await lerPrecos(env), pedidos });
}

/* PUT /painel/revenda/emails { emails, por } → { emails }. Cada email bem escrito, sem repetidos; o `desde` de quem já
   lá estava fica. */
async function mudarEmails(env, corpo) {
  if (!Array.isArray(corpo.emails)) return json({ erro: 'Manda a lista dos emails.', campo: 'emails' }, 400);
  if (corpo.emails.length > MAX_EMAILS) return json({ erro: `A lista tem mais de ${MAX_EMAILS} emails.`, campo: 'emails' }, 400);
  const antes = new Map((await lerEmails(env)).map((x) => [x.email, x]));
  const agora = agoraISO();
  const vistos = new Set();
  const lista = [];
  for (const x of corpo.emails) {
    const bruto = typeof x === 'string' ? x : eObjecto(x) ? x.email : '';
    const email = limpar(bruto).toLowerCase();
    if (!emailValido(email)) return json({ erro: `Este email não está bem escrito: «${cortar(limpar(bruto), 80)}».`, campo: 'emails' }, 400);
    if (vistos.has(email)) continue;
    vistos.add(email);
    const nome = eObjecto(x) ? limpar(x.nome, MAX.nome) : '';
    lista.push({ email, nome, desde: (antes.get(email) && antes.get(email).desde) || agora });
  }
  await env.ORDERS.put('revenda:emails', JSON.stringify(lista));
  console.log('lista da revenda mudada por', limpar(corpo.por, 160) || 'painel', `(${lista.length} emails)`);
  return json({ emails: lista });
}

/* PUT /painel/revenda/precos { precos, por } → { precos }. Só ids que estão em `revenda` no catálogo, ou que já
   tinham preço (uma peça que a loja tirou do site guarda o dela, para quando voltar); cêntimos inteiros > 0.
   Substitui a tabela inteira. */
async function mudarPrecos(env, corpo) {
  if (!eObjecto(corpo.precos)) return json({ erro: 'Manda os preços.', campo: 'precos' }, 400);
  const lido = await lerCatalogo(env);
  if (!lido.ok) return json({ erro: `Não se leu o catálogo: ${lido.razao}` }, 503);
  const pecas = eObjecto(lido.catalogo.revenda) ? lido.catalogo.revenda : {};
  const antes = await lerPrecos(env);
  const precosNovos = {};
  for (const [id, c] of Object.entries(corpo.precos)) {
    if (!temProprio(pecas, id) && !temProprio(antes, id)) return json({ erro: `A peça «${cortar(id, 80)}» não está na revenda do catálogo.`, campo: 'precos' }, 400);
    if (!Number.isInteger(c) || c <= 0 || c > 1_000_000) return json({ erro: `O preço de «${id}» tem de ser em cêntimos inteiros, maior que 0.`, campo: 'precos' }, 400);
    precosNovos[id] = c;
  }
  await env.ORDERS.put('revenda:precos', JSON.stringify(precosNovos));
  console.log('preços da revenda mudados por', limpar(corpo.por, 160) || 'painel', `(${Object.keys(precosNovos).length} peças)`);
  return json({ precos: precosNovos });
}
