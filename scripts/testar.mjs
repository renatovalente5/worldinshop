// Confere o site construído:  node scripts/testar.mjs [_site] [base]
// - cada ligação e cada ficheiro interno (href, src, srcset, poster, data-*) existe em _site;
// - cada página tem <title>, um só <h1> e o lang certo; noindex em todas enquanto o robots.txt fechar o site;
// - o catálogo do cesto (cada língua) e o do Worker das encomendas leem-se e apontam para o que existe;
// - nenhuma página traz texto por traduzir na versão inglesa (palavras portuguesas frequentes nos textos visíveis);
// - o custo da chamada (DL 59/2021, art. 3.º) junto de CADA número que se vê e de cada ligação tel:;
// - as visitas: no site a sério com o Worker das encomendas, o <body> de cada página leva data-contar com o /visita do
//   próprio domínio; na pré-visualização, nenhuma página conta.
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { conferirAssinatura } from '../src/assinatura-r-digital.mjs';

const SAIDA = process.argv[2] || '_site';
const TELEFONE_DA_MARCA = String(JSON.parse(readFileSync(new URL('../content/marca.json', import.meta.url), 'utf8')).telefone || '').replace(/\D/g, '').replace(/^351(?=\d{9}$)/, '');
const NOTA_DA_CHAMADA = /\((chamada para a rede (móvel|fixa) nacional|call to a Portuguese (mobile number|landline))\)/i;
const BASE = process.argv[3] || '';
const falhas = [];
const falha = (m) => falhas.push(m);
// a pré-visualização (o robots.txt fecha o site): todas as páginas com noindex
const PREVIA = existsSync(join(SAIDA, 'robots.txt')) && /Disallow: \/\s*$/m.test(readFileSync(join(SAIDA, 'robots.txt'), 'utf8'));

const todos = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? todos(join(d, f)) : [join(d, f)]));
const ficheiros = todos(SAIDA);
const paginas = ficheiros.filter((f) => f.endsWith('.html'));

/** O ficheiro em _site a que um endereço interno corresponde (ou null, se for para fora). */
function ficheiroDe(endereco) {
  if (!endereco || /^(https?:|mailto:|tel:|#|data:)/.test(endereco)) return null;
  let c = endereco.split('#')[0].split('?')[0];
  if (!c) return null;
  if (BASE && !c.startsWith(BASE + '/')) return `FORA-DA-BASE:${c}`;
  c = c.slice(BASE.length);
  const f = join(SAIDA, decodeURIComponent(c));
  return c.endsWith('/') ? join(f, 'index.html') : f;
}

const vistos = new Set();
for (const p of paginas) {
  const html = readFileSync(p, 'utf8');
  const rel = relative(SAIDA, p);
  if (PREVIA && !/<meta name="robots" content="noindex/.test(html)) falha(`${rel}: falta o noindex`);
  if (!/<title>[^<]+<\/title>/.test(html)) falha(`${rel}: falta o <title>`);
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) falha(`${rel}: ${h1} <h1> (devia ser 1)`);
  for (const e of conferirAssinatura(html)) falha(`${rel}: ${e}`);
  const ingles = /(^|\/)en\//.test(rel);
  if (!html.includes(`<html lang="${ingles ? 'en-GB' : 'pt-PT'}"`)) falha(`${rel}: lang errado`);
  // o custo da chamada: depois de cada ligação tel: e de cada vez que o número da marca se lê na página, a nota vem logo a seguir
  const semScripts = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  for (const m of semScripts.matchAll(/<a\b[^>]*\shref="tel:[^"]*"[^>]*>[\s\S]*?<\/a>/g)) {
    if (!NOTA_DA_CHAMADA.test(semScripts.slice(m.index + m[0].length, m.index + m[0].length + 120)) && !NOTA_DA_CHAMADA.test(m[0])) falha(`${rel}: a ligação para o telefone não tem o custo da chamada junto (${m[0].replace(/<[^>]+>/g, '').trim().slice(0, 40)})`);
  }
  if (TELEFONE_DA_MARCA.length === 9) {
    const numero = new RegExp(`(?<![\\d])${TELEFONE_DA_MARCA.split('').join('[ .]?')}(?![\\d])`, 'g');
    for (const m of semScripts.matchAll(numero)) {
      if (semScripts.lastIndexOf('<', m.index) > semScripts.lastIndexOf('>', m.index)) continue; // dentro de uma etiqueta (um atributo), não se lê
      if (!NOTA_DA_CHAMADA.test(semScripts.slice(m.index, m.index + m[0].length + 150))) falha(`${rel}: o número ${m[0]} lê-se sem o custo da chamada junto`);
    }
  }
  // as visitas (docs/ENCOMENDAS.md, §11): no site a sério com o Worker das encomendas (data-api), o <body> leva
  // data-contar="/visita", uma vez, sempre no próprio domínio (os bloqueadores travam a contagem para outro); na
  // pré-visualização, ou sem o Worker, nenhuma página conta
  const api = /<body\b[^>]*?\sdata-api="([^"]*)"/.exec(html)?.[1] || '';
  const contar = [...html.matchAll(/\sdata-contar="([^"]*)"/g)].map((m) => m[1]);
  const contarEsperado = !PREVIA && api ? '/visita' : '';
  if (!contarEsperado) {
    if (contar.length) falha(`${rel}: ${PREVIA ? 'a pré-visualização' : 'sem o Worker das encomendas, o site'} não pode contar visitas (data-contar)`);
  } else if (contar.length !== 1 || contar[0] !== contarEsperado || !/<body\b[^>]*?\sdata-contar="/.test(html)) {
    falha(`${rel}: o <body> tem de levar data-contar="${contarEsperado}", uma vez`);
  }
  const enderecos = [];
  for (const m of html.matchAll(/\s(?:href|src|poster|data-catalogo|data-cesto-url|data-encomenda-url|data-obrigado-url|data-regras|data-dados)="([^"]*)"/g)) enderecos.push(m[1]);
  for (const m of html.matchAll(/\simagesrcset="([^"]*)"/g)) enderecos.push(...m[1].split(',').map((s) => s.trim().split(/\s+/)[0]));
  for (const m of html.matchAll(/\ssrcset="([^"]*)"/g)) enderecos.push(...m[1].split(',').map((s) => s.trim().split(/\s+/)[0]));
  for (const e of enderecos) {
    const f = ficheiroDe(e.replace(/&amp;/g, '&'));
    if (!f) continue;
    if (f.startsWith('FORA-DA-BASE:')) { falha(`${rel}: endereço fora da base «${BASE}»: ${e}`); continue; }
    if (vistos.has(f)) continue;
    vistos.add(f);
    if (!existsSync(f)) falha(`${rel}: não existe ${e}`);
  }
  if (ingles) {
    const texto = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\[(por confirmar|to be confirmed)[^\]]*\]/g, ' ');
    const pt = texto.match(/\b(Ver a loja|Adicionar ao cesto|Portes grátis|Recordações|Cerâmica|Termos|Privacidade|Encomenda|Quantidade|Levantar|Cesto)\b/g);
    if (pt) falha(`${rel}: texto em português na versão inglesa: ${[...new Set(pt)].join(', ')}`);
  }
}

for (const pasta of ['']) {
  for (const lingua of ['', 'en']) {
    const f = join(SAIDA, pasta, lingua, 'catalogo.json');
    if (!existsSync(f)) { falha(`falta ${relative(SAIDA, f)}`); continue; }
    const cat = JSON.parse(readFileSync(f, 'utf8'));
    for (const [id, p] of Object.entries(cat)) {
      for (const e of [p.u, p.f]) {
        const g = ficheiroDe(e);
        if (g && !existsSync(g)) falha(`${relative(SAIDA, f)}: ${id} aponta para ${e}, que não existe`);
      }
    }
  }
}
// o catálogo do Worker das encomendas (docs/ENCOMENDAS.md, §1)
const fw = join(SAIDA, 'assets/dados/catalogo.json');
if (!existsSync(fw)) falha('falta assets/dados/catalogo.json');
else {
  const w = JSON.parse(readFileSync(fw, 'utf8'));
  if (w.contrato !== 1) falha('assets/dados/catalogo.json: o contrato devia ser 1');
  if (!Object.keys(w.produtos || {}).length) falha('assets/dados/catalogo.json: sem peças');
  for (const [id, p] of Object.entries(w.produtos || {})) {
    if (!Number.isInteger(p.preco_cents) || p.preco_cents <= 0) falha(`catálogo do Worker: ${id} sem preço`);
    if (!p.nome?.pt || !p.nome?.en) falha(`catálogo do Worker: ${id} sem nome nas duas línguas`);
    if (p.peso !== null && !(Number.isInteger(p.peso) && p.peso > 0)) falha(`catálogo do Worker: ${id} com um peso estragado`);
    for (const e of [p.foto, p.url?.pt, p.url?.en]) {
      const g = ficheiroDe(e);
      if (!g || !existsSync(g)) falha(`catálogo do Worker: ${id} aponta para ${e}, que não existe`);
    }
  }
  if (Object.keys(w.entrega?.paises || {}).length !== 26) falha('catálogo do Worker: os países da UE deviam ser 26');
  if (JSON.stringify(w.revenda || {}).match(/"preco(_cents)?"/)) falha('catálogo do Worker: os preços de revenda NUNCA vão para o site');
}
const capa = join(SAIDA, 'assets/painel/capa.json');
if (!existsSync(capa)) falha('falta assets/painel/capa.json');
else for (const e of Object.values(JSON.parse(readFileSync(capa, 'utf8')).mp4 || {})) if (!existsSync(ficheiroDe(e))) falha(`a capa aponta para ${e}, que não existe`);
for (const f of ['index.html', '404.html', 'en/404.html', 'robots.txt', 'assets/js/regras.mjs', 'encomenda/obrigado/index.html', 'en/checkout/thank-you/index.html']) {
  if (!existsSync(join(SAIDA, f))) falha(`falta ${f}`);
}
if (existsSync(join(SAIDA, 'propostas'))) falha('as propostas acabaram (a Brenda escolheu a B a 15 dez 2026): o site está na raiz');

// ——— O QUE O SITE AFIRMA (27 dez 2026) ———
// - os alimentos com a quantidade escrita levam o preço por litro ou por quilo (DL 138/90), também em cada tamanho;
// - a loja vende peças de Portugal e de fora: a frase da loja toda e a da cerâmica não dizem que tudo é feito em Portugal
//   (a Zaba Zabi, a marca da casa, diz: é a dona que o afirma nas páginas dela);
// - os emails das encomendas levam a ligação para os Termos, sem anexos: nenhuma página promete «em anexo»;
// - cada ficha diz quem vende a peça, com a morada e o email, e as velas e os ímanes trazem o aviso (Reg. (UE) 2023/988).
const { porMedida } = await import('../src/util.mjs');
const semAcentos = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const { empresa: EMPRESA = {}, email: EMAIL = '' } = JSON.parse(readFileSync(new URL('../content/marca.json', import.meta.url), 'utf8'));
for (const f of readdirSync(new URL('../content/produtos/', import.meta.url)).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(new URL(`../content/produtos/${f}`, import.meta.url), 'utf8'));
  for (const [pasta, quem, aviso] of [['produto', 'Vendido por:', 'Atenção:'], ['en/product', 'Sold by:', 'Warning:']]) {
    const pg = join(SAIDA, pasta, f.slice(0, -5), 'index.html');
    if (d.publicado === false || !existsSync(pg)) continue;
    const legal = [...readFileSync(pg, 'utf8').matchAll(/<p class="ficha__legal">([\s\S]*?)<\/p>/g)].map((m) => m[1]).join(' ');
    for (const x of [quem, EMPRESA.nome, EMPRESA.morada, EMAIL]) if (!x || !legal.includes(x)) falha(`${pasta}/${f}: a ficha não diz quem vende a peça (falta «${x}»)`);
    // (o nome lê-se como em src/partes.mjs: «Vela, grande» também é uma vela)
    if (/\b(velas?|iman(es)?)\b/.test(semAcentos(d.nome.pt)) && !legal.includes(`<b>${aviso}</b>`)) falha(`${pasta}/${f}: falta o aviso de segurança`);
    // o que a loja escreveu da etiqueta (os ingredientes, os alergénios, quem fabrica) lê-se na ficha
    if (d.etiqueta?.pt?.trim() && !legal.includes(`<b>${pasta === 'produto' ? 'Na etiqueta:' : 'On the label:'}</b>`)) falha(`${pasta}/${f}: a ficha não mostra o que diz a etiqueta`);
  }
}
for (const f of readdirSync(new URL('../content/produtos/', import.meta.url)).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(readFileSync(new URL(`../content/produtos/${f}`, import.meta.url), 'utf8'));
  // (as contas são as da ficha, src/util.mjs: o que a loja escreve no painel nunca pode parar a publicação)
  const medida = (x, texto) => porMedida(texto, x?.preco);
  const aVista = d.tamanhos?.length ? medida(d.tamanhos[0], d.tamanhos[0].nome?.pt) : medida(d, d.frase?.pt);
  if (!(d.categoria === 'sabores' || /\b(sabonete|creme|oleo|gel)s?\b/.test(semAcentos(d.nome.pt))) || d.publicado === false || d.sobConsulta) continue;
  for (const [pasta, moeda] of [['produto', /\d+,\d\d €\/(l|kg)/], ['en/product', /€\d+\.\d\d\/(l|kg)/]]) {
    const pg = join(SAIDA, pasta, f.slice(0, -5), 'index.html');
    if (!existsSync(pg)) continue;
    const html = readFileSync(pg, 'utf8');
    const com = (d.tamanhos || []).filter((x) => medida(x, x.nome?.pt)).length;
    if (com && (html.match(/\sdata-medida="/g) || []).length !== com) falha(`${pasta}/${f}: há tamanhos sem o preço por litro ou por quilo`);
    if (aVista && !moeda.test(/data-ficha-medida>([^<]*)</.exec(html)?.[1] || '')) falha(`${pasta}/${f}: falta o preço por litro ou por quilo`);
  }
}
for (const p of paginas) {
  const texto = readFileSync(p, 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
  const rel = relative(SAIDA, p);
  if (/^(loja|loja\/ceramica|en\/shop|en\/shop\/ceramics)\/index\.html$/.test(rel) && /feit[oa]s? em portugal|made in portugal/i.test(texto)) falha(`${rel}: diz «feito em Portugal», e a loja também vende peças de fora`);
  if (/condições[^.<]{0,40}em anexo|conditions attached/i.test(texto)) falha(`${rel}: promete as condições em anexo, e os emails levam só a ligação`);
}

// ——— O GOOGLE (src/seo.mjs; aberto ao Google a 16 dez 2026) ———
// Sempre: a posse no Bing e a chave do IndexNow, e os dados estruturados leem-se. Aberto: as páginas do FORA_DO_GOOGLE
// com noindex e sem canonical, as outras sem noindex, com o canonical delas e as três alternativas; o sitemap com
// exatamente as páginas abertas, cada uma com as alternativas e uma data ISO com hora; a loja com a política de
// devoluções na página inicial; as duas lojas de Albufeira; e o preço de cada peça igual ao do cesto.
const { FORA_DO_GOOGLE, VERIFICACOES, INDEXNOW } = await import('../src/seo.mjs');
const { caminhoEm } = await import('../src/util.mjs');
const bing = existsSync(join(SAIDA, 'BingSiteAuth.xml')) ? readFileSync(join(SAIDA, 'BingSiteAuth.xml'), 'utf8') : '';
if (!bing.includes(`<user>${VERIFICACOES['msvalidate.01']}</user>`)) falha('BingSiteAuth.xml: falta a verificação do Bing');
const chave = join(SAIDA, `${INDEXNOW}.txt`);
if (!existsSync(chave) || readFileSync(chave, 'utf8').trim() !== INDEXNOW) falha(`${INDEXNOW}.txt: falta a chave do IndexNow`);
const fora = new Set(FORA_DO_GOOGLE.flatMap((c) => [caminhoEm(c, 'pt'), caminhoEm(c, 'en')]));
const enderecoDe = (rel) => `/${rel.replace(/(^|\/)index\.html$/, '$1')}`;
const lds = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => {
  try { return JSON.parse(m[1]); } catch { return { erro: true }; }
});
const robotsTxt = existsSync(join(SAIDA, 'robots.txt')) ? readFileSync(join(SAIDA, 'robots.txt'), 'utf8') : '';
const SITE = /Sitemap: (\S+)\/sitemap\.xml/.exec(robotsTxt)?.[1] || '';
if (!PREVIA && !SITE) falha('robots.txt: aberto mas sem o Sitemap');
const abertas = new Set();
const catPt = existsSync(join(SAIDA, 'catalogo.json')) ? JSON.parse(readFileSync(join(SAIDA, 'catalogo.json'), 'utf8')) : {};
for (const p of paginas) {
  const rel = relative(SAIDA, p);
  const e = enderecoDe(rel);
  const html = readFileSync(p, 'utf8');
  const dados = lds(html);
  if (dados.some((d) => d.erro)) falha(`${rel}: dados estruturados que não se leem`);
  if (PREVIA) continue;
  const noindex = /<meta name="robots" content="noindex/.test(html);
  const canonical = /<link rel="canonical" href="([^"]+)">/.exec(html)?.[1];
  if (fora.has(e)) {
    if (!noindex) falha(`${rel}: devia ter noindex (está fora do Google)`);
    if (canonical) falha(`${rel}: uma página com noindex não leva canonical`);
    continue;
  }
  abertas.add(SITE + e);
  if (noindex) falha(`${rel}: tem noindex, mas devia estar no Google`);
  if (canonical !== SITE + e) falha(`${rel}: o canonical devia ser ${SITE + e}`);
  for (const l of ['pt', 'en', 'x-default']) if (!html.includes(`<link rel="alternate" hreflang="${l}" href="`)) falha(`${rel}: falta a alternativa ${l}`);
  const tipos = dados.flatMap((d) => [d['@type']]);
  if (e === '/' || e === '/en/') {
    const loja = dados.find((d) => d['@type'] === 'OnlineStore');
    if (!tipos.includes('WebSite') || !loja) falha(`${rel}: faltam o WebSite e a loja (OnlineStore) nos dados estruturados`);
    else if (loja.hasMerchantReturnPolicy?.merchantReturnDays !== 14) falha(`${rel}: a política de devoluções devia ter os 14 dias da livre resolução`);
    for (const c of VERIFICACOES['google-site-verification']) if (!html.includes(`<meta name="google-site-verification" content="${c}">`)) falha(`${rel}: falta a verificação do Search Console`);
  }
  if (/^\/(en\/)?(lojas|visit)\/$/.test(e) && dados.filter((d) => d['@type'] === 'Store' && d.address?.streetAddress).length !== 2) falha(`${rel}: faltam as duas lojas (Store) nos dados estruturados`);
  const peca = /^\/(?:en\/)?(?:produto|product)\/([^/]+)\/$/.exec(e)?.[1];
  if (peca) {
    if (!tipos.includes('BreadcrumbList')) falha(`${rel}: faltam as migalhas nos dados estruturados`);
    const prod = dados.find((d) => d['@type'] === 'Product');
    // os preços da peça no cesto: o dela, ou os das escolhas (id~tamanho+opção) quando tem tamanhos ou opções
    const precos = Object.entries(catPt).filter(([k, x]) => (k === peca || k.startsWith(`${peca}~`) || k.startsWith(`${peca}+`)) && typeof x.p === 'number').map(([, x]) => x.p);
    if (precos.length && !prod) falha(`${rel}: uma peça com preço tem de ter o produto nos dados estruturados`);
    if (!precos.length && prod) falha(`${rel}: uma peça sob consulta não leva produto (não se paga no site)`);
    if (prod && precos.length) {
      const o = prod.offers || {};
      const [baixo, alto] = [Math.min(...precos), Math.max(...precos)];
      const certo = o['@type'] === 'AggregateOffer' ? Number(o.lowPrice) === baixo && Number(o.highPrice) === alto && baixo !== alto : Number(o.price) === baixo && baixo === alto;
      if (!certo) falha(`${rel}: o preço nos dados estruturados (${o.price ?? `${o.lowPrice}–${o.highPrice}`}) não é o do cesto (${baixo === alto ? baixo : `${baixo}–${alto}`})`);
      if (o.priceCurrency !== 'EUR') falha(`${rel}: a oferta devia ser em euros`);
      if (o.hasMerchantReturnPolicy?.merchantReturnDays !== 14) falha(`${rel}: a oferta devia levar a política de devoluções (os 14 dias da livre resolução)`);
    }
  }
}
if (!PREVIA) {
  const mapa = existsSync(join(SAIDA, 'sitemap.xml')) ? readFileSync(join(SAIDA, 'sitemap.xml'), 'utf8') : '';
  if (!mapa) falha('falta o sitemap.xml');
  const noMapa = new Set();
  for (const [, corpo] of mapa.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const u = /<loc>([^<]+)<\/loc>/.exec(corpo)?.[1];
    noMapa.add(u);
    if (!abertas.has(u)) falha(`sitemap.xml: ${u} não é uma página aberta ao Google`);
    for (const l of ['pt', 'en', 'x-default']) if (!corpo.includes(`hreflang="${l}"`)) falha(`sitemap.xml: ${u} sem a alternativa ${l}`);
    const d = /<lastmod>([^<]+)<\/lastmod>/.exec(corpo)?.[1];
    if (d && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}([+-]\d{2}:\d{2}|Z)$/.test(d)) falha(`sitemap.xml: ${u} com uma data estranha (${d})`);
  }
  for (const u of abertas) if (!noMapa.has(u)) falha(`sitemap.xml: falta ${u}`);
}

// 27 dez 2026: as páginas legais só dizem o que acontece — o servidor apaga as encomendas aos 400 dias (só as faturas ficam 10
// anos), a Cloudflare guarda-as e manda os emails, e entre as duas línguas vale a mais favorável ao cliente.
{
  const limpa = (rel) => { const f = join(SAIDA, rel); return existsSync(f) ? readFileSync(f, 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') : ''; };
  const pt = limpa('termos/index.html') + limpa('privacidade/index.html'); const en = limpa('en/terms/index.html') + limpa('en/privacy/index.html');
  if (!pt || !en) falha('faltam as páginas legais (termos, privacidade, en/terms, en/privacy)');
  if (/(durante|guardadas) 10 anos/.test(pt) || /kept for 10 years|confirmation for 10 years/.test(en)) falha('legais: diz que guarda as encomendas 10 anos');
  if (!pt.includes('guardar as encomendas feitas no site') || !pt.includes('Autoridade Tributária') || !en.includes('storing the orders made on the site') || !en.includes('Autoridade Tributária')) falha('legais: falta quem recebe os dados das encomendas');
  if (/Portuguese version prevails/.test(en)) falha('legais: entre as duas línguas, vale a mais favorável ao cliente');
}

if (falhas.length) {
  for (const m of falhas.slice(0, 60)) console.log('✗', m);
  if (falhas.length > 60) console.log(`… e mais ${falhas.length - 60}`);
  console.log(`\n${falhas.length} problema(s) em ${paginas.length} páginas.`);
  process.exit(1);
}
console.log(`ok: ${paginas.length} páginas, ${vistos.size} ficheiros internos conferidos.`);
