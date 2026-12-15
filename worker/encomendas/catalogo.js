/* O CATÁLOGO PUBLICADO (docs/ENCOMENDAS.md, §1; faz-se em src/build.mjs): as variantes que se vendem (`produtos`, com o
 * preço em cêntimos e o peso em gramas), a entrega (zonas, escalões, países), a revenda (sem preços) e a `loja` (o nome,
 * o prazo, os meios de pagamento, quem vende e as duas lojas).
 *
 * Lê-se de CATALOGO_URL (por omissão SITE_URL/assets/dados/catalogo.json) pela ligação SITE ao Worker do site (um preço
 * mudado vale logo que o site se publica). Sem a ligação, pela morada, com a cache da Cloudflare a 60 s no máximo: um
 * pico de pedidos não martela o site. Um .json não entra na cache por omissão, daí o cacheEverything.
 *
 * Só se lê o `contrato: 1`. Outro contrato (outra forma) pára as encomendas com um 503, e a /painel/saude diz porquê:
 * antes isso do que contas feitas sobre uma forma que o Worker não conhece. */

import { nomeNa } from '../../src/lib/regras.mjs';

export const CONTRATO = 1;
export const CACHE = Object.freeze({ cf: Object.freeze({ cacheTtl: 60, cacheEverything: true }) });

export const siteUrl = (env) => String(env.SITE_URL || '').replace(/\/+$/, '');
export const urlDoCatalogo = (env) => String(env.CATALOGO_URL || `${siteUrl(env)}/assets/dados/catalogo.json`);

export const eObjecto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const temProprio = (o, k) => eObjecto(o) && Object.prototype.hasOwnProperty.call(o, k);

/* O pedido do catálogo. Com a ligação SITE (o Worker worldinshop-site, wrangler.toml), vai por ela: um Worker não
   consegue ir por fetch a outro Worker do mesmo workers.dev (a Cloudflare responde 404: o erro 1042), nem a um site da
   mesma zona servido por outro Worker numa rota. O worldinshop-site serve o ficheiro pelo caminho do URL. Pela ligação
   não há a cache da Cloudflare, mas é um ficheiro estático do mesmo Worker. Se a ligação falhar (no `wrangler dev` não
   responde), vai pela morada, com a cache de 60 s; um 404 pela ligação é a resposta (15 dez 2026). */
async function pedirCatalogo(env, url) {
  if (env.SITE && typeof env.SITE.fetch === 'function') {
    try {
      return await env.SITE.fetch(new Request(url));
    } catch {
      // a ligação não respondeu: vai pela morada
    }
  }
  return fetch(url, CACHE);
}

/* O catálogo, conferido no que as contas precisam: o contrato, o mapa dos produtos e a entrega. → { ok: true, catalogo }
   ou { ok: false, razao } (a razão é a que a /painel/saude mostra; nunca lança). Uma variante estragada só se recusa
   quando alguém a encomenda (as regras). */
export async function lerCatalogo(env) {
  const url = urlDoCatalogo(env);
  let catalogo;
  try {
    const r = await pedirCatalogo(env, url);
    if (!r.ok) return { ok: false, razao: `catálogo ${url}: HTTP ${r.status}` };
    try { catalogo = await r.json(); } catch { return { ok: false, razao: `catálogo ${url}: não é JSON` }; }
  } catch (e) {
    return { ok: false, razao: `catálogo ${url}: ${e.message}` };
  }
  if (!eObjecto(catalogo)) return { ok: false, razao: `catálogo ${url}: sem a forma esperada` };
  if (catalogo.contrato !== CONTRATO) {
    return { ok: false, razao: `catálogo ${url}: contrato ${JSON.stringify(catalogo.contrato ?? null)}, e o Worker só conhece o ${CONTRATO}` };
  }
  if (!eObjecto(catalogo.produtos) || !Object.keys(catalogo.produtos).length) return { ok: false, razao: `catálogo ${url}: sem os produtos` };
  if (!eObjecto(catalogo.entrega) || !Array.isArray(catalogo.entrega.zonas)) return { ok: false, razao: `catálogo ${url}: sem a entrega` };
  return { ok: true, catalogo };
}

/* O prazo de envio na língua (`loja.prazo`); sem ele (null enquanto não se sabe), vazio. */
export function prazoDe(catalogo, lingua = 'pt') {
  const p = eObjecto(catalogo) && eObjecto(catalogo.loja) ? catalogo.loja.prazo : null;
  if (typeof p === 'string') return p.trim();
  return eObjecto(p) ? nomeNa(p, lingua).trim() : '';
}

/* Quem vende (para o «Vendido por … NIF …» dos emails, e o email da loja quando falta o STORE_EMAIL). Antes de a loja
   pagar o site, o nome e o NIF vêm a null: ficam vazios. A morada da empresa nunca vem. */
export function empresaDe(catalogo) {
  const e = eObjecto(catalogo) && eObjecto(catalogo.loja) && eObjecto(catalogo.loja.empresa) ? catalogo.loja.empresa : {};
  const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  return { nome: texto(e.nome, 160), nif: texto(e.nif, 20), email: texto(e.email, 160) };
}

/* As lojas onde se levanta: [{ id, nome, morada, zona: { pt, en } }]. */
export function lojasDe(catalogo) {
  const l = eObjecto(catalogo) && eObjecto(catalogo.loja) && Array.isArray(catalogo.loja.lojas) ? catalogo.loja.lojas : [];
  return l.filter((x) => eObjecto(x) && typeof x.id === 'string' && typeof x.nome === 'string');
}

/* A loja pelo id, ou null. Sem catálogo (ou se a loja saiu dele), só o id: os emails dizem o que se sabe. */
export function lojaDe(catalogo, id) {
  if (!id) return null;
  return lojasDe(catalogo).find((x) => x.id === id) || null;
}

/* O nome de uma variante na língua, pelo catálogo do momento; null se a variante já lá não está. */
export function nomeDaVariante(catalogo, id, lingua = 'pt') {
  const p = eObjecto(catalogo) && temProprio(catalogo.produtos, id) ? catalogo.produtos[id] : null;
  const nome = p ? nomeNa(p.nome, lingua).trim() : '';
  return nome || null;
}

/* O nome do país na língua (`entrega.paises`); sem ele, o código. Portugal não está na lista. */
export function nomeDoPais(catalogo, codigo, lingua = 'pt') {
  if (codigo === 'PT') return 'Portugal';
  const paises = eObjecto(catalogo) && eObjecto(catalogo.entrega) ? catalogo.entrega.paises : null;
  return temProprio(paises, codigo) ? nomeNa(paises[codigo], lingua) || codigo : codigo || '';
}
