// Peças pequenas que as duas propostas usam: a configuração da construção, o conteúdo, as línguas (PT na raiz, EN em
// /en/ com os endereços traduzidos), escapar texto, imagens, preços, ícones e o «[por confirmar]».
//
// Os modelos escrevem SEMPRE os caminhos em português (url('/loja/ceramica/')); o url() traduz para a língua da
// construção. Os textos: t('português', 'english'); no conteúdo, os campos { pt, en } com L(campo).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const raiz = new URL('..', import.meta.url);
const ler = (f) => JSON.parse(readFileSync(new URL(f, raiz), 'utf8'));

export const MARCA = ler('content/marca.json');
export const CATEGORIAS = ler('content/categorias.json');
export const PRODUTOS = ler('content/produtos.json');
// Uma peça com tamanhos (cada um com o seu preço, escolhido na ficha): o preço da peça é o mais baixo, com «desde».
for (const p of PRODUTOS) {
  if (!p.tamanhos) continue;
  const precos = p.tamanhos.map((x) => x.preco).filter((v) => typeof v === 'number');
  p.preco = precos.length ? Math.min(...precos) : null;
  p.desde = new Set(precos).size > 1;
}
// As escolhas da ficha (os tamanhos e as opções) só podem apontar para fotografias da própria peça.
for (const p of PRODUTOS) {
  for (const x of [...(p.tamanhos || []), ...((p.opcoes && p.opcoes.valores) || [])]) {
    if (x.foto && !p.fotos.includes(x.foto)) throw new Error(`${p.id}: a escolha «${x.id}» aponta para a foto «${x.foto}», que não é da peça`);
  }
}
/** Os portes pelo peso da encomenda, por zona (content/portes.json: os da Limas'Crafts, como a Brenda pediu). */
export const PORTES = ler('content/portes.json');
export const REVENDA = ler('content/revenda.json');
export const IMAGENS = ler('content/imagens.json');
export const ANO = 2026;

/** A configuração da construção (o build.mjs preenche-a a partir da linha de comandos). */
export const CFG = {
  variante: 'a', lingua: 'pt', base: '', baseImg: '', site: 'http://127.0.0.1:8987', previa: true,
  propostas: { a: '' }, versao: '1',
};

export const LINGUAS = ['pt', 'en'];
export const HTML_LANG = { pt: 'pt-PT', en: 'en-GB' };
export const OG_LOCALE = { pt: 'pt_PT', en: 'en_GB' };
export const emIngles = () => CFG.lingua === 'en';

export const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** O texto na língua da construção. */
export const t = (pt, en) => (emIngles() ? en : pt);
/** Um campo { pt, en } do conteúdo, na língua da construção. */
export const L = (campo) => (campo && typeof campo === 'object' ? (campo[CFG.lingua] ?? campo.pt) : campo);

// ——— os caminhos nas duas línguas ———
const TOPO_EN = { loja: 'shop', produto: 'product', cesto: 'bag', encomenda: 'checkout', revenda: 'wholesale', lojas: 'visit', ajuda: 'help', termos: 'terms', privacidade: 'privacy' };
const CAT_EN = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.slug_en]));
/** O caminho português na língua pedida (sem a base). */
export function caminhoEm(caminho, lingua = CFG.lingua) {
  const [semHash, hash] = caminho.split('#');
  if (lingua === 'pt') return semHash + (hash ? '#' + hash : '');
  if (semHash === '/404.html') return '/en/404.html';
  const partes = semHash.split('/').filter(Boolean);
  if (partes[0] && TOPO_EN[partes[0]]) {
    if (partes[0] === 'loja' && partes[1]) partes[1] = CAT_EN[partes[1]] || partes[1];
    partes[0] = TOPO_EN[partes[0]];
  }
  return '/en/' + partes.map((p) => p + '/').join('') + (hash ? '#' + hash : '');
}
/** O endereço de uma página do site (com a base da proposta), na língua da construção. */
export const url = (caminho) => CFG.base + caminhoEm(caminho);
/** O endereço da mesma página noutra língua. */
export const urlNa = (caminho, lingua) => CFG.base + caminhoEm(caminho, lingua);
/** O endereço da mesma página noutra proposta. */
export const urlDaProposta = (v, caminho) => (CFG.propostas[v] ?? '') + caminhoEm(caminho);
/** Um ficheiro de assets/ (partilhado: fica na A). */
export const asset = (f) => `${CFG.baseImg}/assets/${f}`;
// Uma fotografia com a sua versão (8 letras do md5 do ficheiro): quando a fotografia muda (uma mala rodada, uma foto
// trocada), o endereço muda e nenhuma cache a mostra antiga; as que não mudam continuam em cache.
const versoes = new Map();
export const assetV = (f) => {
  if (!versoes.has(f)) versoes.set(f, createHash('md5').update(readFileSync(new URL(`assets/${f}`, raiz))).digest('hex').slice(0, 8));
  return `${asset(f)}?v=${versoes.get(f)}`;
};
export const absoluto = (u) => (u.startsWith('http') ? u : CFG.site + u);

// ——— o catálogo ———
export const categoria = (id) => CATEGORIAS.find((c) => c.id === id);
export const produtosDa = (cat) => PRODUTOS.filter((p) => p.cat === cat);
export const NOVIDADES = PRODUTOS.filter((p) => p.novo);

// ——— preços ———
export const euros = (n) => {
  const v = Number(n).toFixed(2);
  return emIngles() ? `€${v}` : `${v.replace('.', ',')} €`;
};
/** Um valor redondo sem os cêntimos («50 €»), para o limiar dos portes grátis. */
export const eurosRedondo = (n) => (Number.isInteger(n) ? (emIngles() ? `€${n}` : `${n} €`) : euros(n));
/** O «[por confirmar: …]»: só aparece na pré-visualização (o testar.mjs não deixa ir para o ar com um). */
export const porConfirmar = (o) => `<span class="por-confirmar">[${t('por confirmar', 'to be confirmed')}: ${esc(o)}]</span>`;
export const temPreco = (p) => typeof p.preco === 'number';
/** O preço de uma peça, como se mostra (com «desde» quando há tamanhos). */
export function preco(p) {
  if (!temPreco(p)) return porConfirmar(t('preço', 'price'));
  return `${p.desde ? `<small>${t('desde', 'from')}</small> ` : ''}${euros(p.preco)}`;
}
/** Todas as formas de pagamento: as do formulário e as carteiras (na Stripe, o Apple Pay e o Google Pay vêm com o cartão). */
export const todosPagamentos = () => [...L(MARCA.pagamentos), ...(MARCA.carteiras || [])];
export const pagamentosTexto = () => {
  const p = todosPagamentos();
  return `${p.slice(0, -1).join(', ')} ${t('ou', 'or')} ${p.at(-1)}`;
};

// ——— imagens ———
/**
 * Uma fotografia de media/fotos/ em versões web (content/imagens.json).
 * @param {string} nome
 * @param {{ alt?: string, sizes?: string, classe?: string, eager?: boolean, prioridade?: boolean }} o
 */
export function foto(nome, { alt = '', sizes = '100vw', classe = '', eager = false, prioridade = false } = {}) {
  const im = IMAGENS[nome];
  if (!im) throw new Error(`Fotografia que não existe: ${nome} (correr scripts/fotos.py e scripts/imagens.py)`);
  const srcset = im.larguras.map((w) => `${assetV(`img/${nome}-${w}.webp`)} ${w}w`).join(', ');
  const meio = im.larguras.find((w) => w >= 720) || im.larguras.at(-1);
  return `<img src="${assetV(`img/${nome}-${meio}.webp`)}" srcset="${srcset}" sizes="${esc(sizes)}" width="${im.w}" height="${im.h}" alt="${esc(alt)}"${classe ? ` class="${classe}"` : ''} loading="${eager ? 'eager' : 'lazy'}" decoding="async"${prioridade ? ' fetchpriority="high"' : ''}>`;
}
/** O <link rel="preload"> de uma fotografia (o mesmo srcset/sizes da <img>, para o browser a reaproveitar). */
export function fotoPreload(nome, sizes = '100vw') {
  const im = IMAGENS[nome];
  if (!im) throw new Error(`Fotografia que não existe: ${nome}`);
  const srcset = im.larguras.map((w) => `${assetV(`img/${nome}-${w}.webp`)} ${w}w`).join(', ');
  return `<link rel="preload" as="image" type="image/webp" imagesrcset="${srcset}" imagesizes="${esc(sizes)}" fetchpriority="high">`;
}

export const fotoJpg = (nome) => assetV(`img/${nome}-${IMAGENS[nome].jpg}.jpg`);

/** Um vídeo da capa (assets/video/<nome>.mp4), mudo, em ciclo; arranca depois do «load» (site.js). */
export const video = (nome, { classe = '', rotulo = '', poster = true } = {}) =>
  `<video class="${classe}" data-video muted loop playsinline preload="none"${poster ? ` poster="${asset(`video/${nome}.jpg`)}"` : ''}${rotulo ? ` aria-label="${esc(rotulo)}"` : ' aria-hidden="true"'}><source src="${asset(`video/${nome}.mp4`)}" type="video/mp4"></video>`;

/** O logótipo dela (assets/marca), na cor pedida: 'tinta' ou 'branco'. */
export const logotipo = ({ cor = 'tinta', classe = 'logo', eager = true } = {}) =>
  `<img class="${classe}" src="${asset(`marca/${cor === 'branco' ? 'logo-branco' : 'logo'}.svg`)}" width="2834" height="1438" alt="World In Shop"${eager ? '' : ' loading="lazy"'}>`;

// ——— ícones (traço 1,6, 24×24) ———
const ICONES = {
  cesto: '<path d="M5 8h14l-1.2 11.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  'seta-esq': '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  divisa: '<path d="m9 6 6 6-6 6"/>',
  'divisa-esq': '<path d="m15 6-6 6 6 6"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  partilhar: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M8.5 10.5H6.5a1 1 0 0 0-1 1V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7.5a1 1 0 0 0-1-1h-2"/>',
  menos: '<path d="M5 12h14"/>',
  lixo: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
  whatsapp: '<path fill="currentColor" stroke="none" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.42.25-.69.25-1.29.18-1.41-.08-.13-.27-.2-.57-.35Zm-5.42 7.4h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.88 9.88Zm8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41Z"/>',
  instagram: '<rect x="4" y="4" width="16" height="16" rx="4.5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r=".6" fill="currentColor"/>',
  telefone: '<path d="M7.6 4.5 9.8 4l1.6 3.8-1.9 1.3a10 10 0 0 0 5.4 5.4l1.3-1.9 3.8 1.6-.5 2.2A2 2 0 0 1 17.6 18 13.6 13.6 0 0 1 6 6.4a2 2 0 0 1 1.6-1.9Z"/>',
  mapa: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/>',
  relogio: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  carrinha: '<path d="M3 7h11v9H3zM14 10h3.5l3 3v3H14"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/>',
  loja: '<path d="M4 9.5 5.5 5h13L20 9.5M5 9.5V19h14V9.5M4 9.5h16M10 19v-5h4v5"/>',
  globo: '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.4 2.6 2.4 13.4 0 16M12 4c-2.4 2.6-2.4 13.4 0 16"/>',
  visto: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  email: '<rect x="3.5" y="6" width="17" height="12" rx="1.5"/><path d="m4 7 8 6 8-6"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="9.5" rx="1.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  ver: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  mao: '<path d="M8 12.5V6.8a1.4 1.4 0 0 1 2.8 0V11M10.8 10.5V5.4a1.4 1.4 0 0 1 2.8 0v5.1M13.6 10.5V6.4a1.4 1.4 0 0 1 2.8 0v6.4c0 4-2.2 6.7-5.5 6.7-2.2 0-3.4-1-4.6-2.9L4.4 13a1.4 1.4 0 0 1 2.3-1.5L8 13.3"/>',
};
export const icone = (nome, classe = 'icone') =>
  `<svg class="${classe}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONES[nome] || ''}</svg>`;

/** Uma ligação para fora do site: abre num separador novo. */
export const fora = (href, html, atributos = '') =>
  `<a href="${esc(href)}" target="_blank" rel="noopener"${atributos ? ' ' + atributos : ''}>${html}<span class="sr"> ${t('(abre numa nova janela)', '(opens in a new window)')}</span></a>`;
export const instagramUrl = (conta = MARCA.instagram) => `https://www.instagram.com/${conta}/`;
/** A conversa no WhatsApp da loja (o número confirmado pela Brenda a 14 dez 2026). */
/** A conversa do WhatsApp da loja; com «texto», a mensagem já vem escrita (as peças sob consulta). */
export const whatsappUrl = (texto = '') => `https://wa.me/${String(MARCA.whatsapp).replace(/\D/g, '')}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
export const telefoneUrl = () => `tel:${MARCA.telefoneIntl}`;
