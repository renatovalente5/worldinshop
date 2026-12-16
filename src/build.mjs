// Constrói o site (o desenho B «Vitrine», que a Brenda escolheu a 15 dez 2026) nas duas línguas: PT na raiz, EN em
// /en/. Antes, as fotografias e o vídeo da capa em versões para a web (python3 scripts/imagens.py e scripts/videos.py,
// em .cache/; o scripts/construir.sh corre tudo):
//   node src/build.mjs --saida=_site --site=https://… [--api=https://…] [--previa=nao] [--versao=…]
// --api: o endereço do Worker das encomendas (sem ele, a encomenda e a revenda só mostram o aviso da pré-visualização).
// --previa=nao: aberto ao Google (sem noindex, o robots.txt aberto e o mapa do site).
// --stock=sim: lê as peças esgotadas no Worker das encomendas (GET /stock), para os cartões e os dados estruturados
// saírem já certos; se não responder, o site sai sem elas (o site.js acerta-as no browser).
import { mkdirSync, writeFileSync, cpSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, '').split('=');
  return [k, v.join('=')];
}));
for (const f of ['.cache/imagens/manifesto.json', '.cache/videos/manifesto.json']) {
  if (!existsSync(f)) {
    console.error(`Falta ${f}: correr primeiro python3 scripts/imagens.py e python3 scripts/videos.py (ou sh scripts/construir.sh).`);
    process.exit(1);
  }
}
const { CFG, LINGUAS, caminhoEm, IMAGENS, VIDEO } = await import('./util.mjs');
const { paginas, catalogo, catalogoDoWorker } = await import('./paginas.mjs');
const { VERIFICACOES, INDEXNOW } = await import('./seo.mjs');
const v = (await import('./b.mjs')).default;

CFG.base = '';
CFG.site = (args.site || CFG.site).replace(/\/$/, '');
CFG.api = (args.api || '').replace(/\/$/, '');
CFG.versao = args.versao || String(Date.now()).slice(-6);
CFG.previa = args.previa !== 'nao';
const saida = args.saida || '_site';

if (args.stock === 'sim' && CFG.api) {
  try {
    const r = await fetch(`${CFG.api}/stock`, { signal: AbortSignal.timeout(10_000) });
    const j = r.ok ? await r.json() : null;
    if (!j || !Array.isArray(j.esgotados)) throw new Error(`resposta ${r.status}`);
    CFG.esgotados = new Set(j.esgotados.filter((x) => typeof x === 'string'));
    console.log(`stock: ${CFG.esgotados.size} linhas esgotadas`);
  } catch (e) {
    console.log(`::warning title=Stock::Não li o stock (${e.message}): o site sai sem as peças esgotadas; o browser acerta-as.`);
  }
}

if (existsSync(saida)) rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });

// as páginas
let n = 0;
const mapa = new Map(); // as páginas abertas ao Google: o caminho português → os ficheiros de onde vem (para o sitemap)
for (const lingua of LINGUAS) {
  CFG.lingua = lingua;
  for (const pg of paginas(v)) {
    const rel = caminhoEm(pg.caminho);
    const ficheiro = rel.endsWith('/') ? join(saida, rel, 'index.html') : join(saida, rel);
    mkdirSync(dirname(ficheiro), { recursive: true });
    writeFileSync(ficheiro, pg.html);
    if (pg.mapa) mapa.set(pg.caminho, pg.fontes);
    n++;
  }
  // o catálogo do cesto, na língua
  const pasta = join(saida, lingua === 'en' ? 'en' : '');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'catalogo.json'), JSON.stringify(catalogo()));
}
CFG.lingua = 'pt';

// os ficheiros do site (o CSS, o JS, as fontes, a marca) e as regras das encomendas (as mesmas do Worker)
cpSync('assets', join(saida, 'assets'), { recursive: true });
copyFileSync('src/lib/regras.mjs', join(saida, 'assets/js/regras.mjs'));
// os ícones também na raiz: há apps de email que mostram ao lado de quem envia o ícone do site do domínio, e vão
// buscá-lo a /favicon.ico e /apple-touch-icon.png sem ler as páginas (com 404 ficava o do site antigo, 16 dez 2026)
copyFileSync('assets/marca/favicon.ico', join(saida, 'favicon.ico'));
for (const f of ['apple-touch-icon.png', 'apple-touch-icon-precomposed.png']) copyFileSync('assets/marca/icone-180.png', join(saida, f));
// o catálogo que o Worker das encomendas lê (docs/ENCOMENDAS.md, §1)
mkdirSync(join(saida, 'assets/dados'), { recursive: true });
writeFileSync(join(saida, 'assets/dados/catalogo.json'), JSON.stringify(catalogoDoWorker()));

// as fotografias (as versões web, com o resumo no nome) e as duas do painel
const img = join(saida, 'assets/img');
const pFotos = join(saida, 'assets/painel/fotos');
const pGrandes = join(saida, 'assets/painel/grandes');
for (const d of [img, pFotos, pGrandes]) mkdirSync(d, { recursive: true });
const cacheImg = '.cache/imagens';
for (const [nome, d] of Object.entries(IMAGENS)) {
  for (const w of d.larguras) copyFileSync(join(cacheImg, `${nome}-${d.resumo}-${w}.webp`), join(img, `${nome}-${d.resumo}-${w}.webp`));
  copyFileSync(join(cacheImg, `${nome}-${d.resumo}-${d.jpg}.jpg`), join(img, `${nome}-${d.resumo}-${d.jpg}.jpg`));
  copyFileSync(join(cacheImg, `miniatura-${nome}.webp`), join(pFotos, `${nome}.webp`));
  copyFileSync(join(cacheImg, `grande-${nome}.webp`), join(pGrandes, `${nome}.webp`));
}

// o vídeo da capa, e o que o painel lê dele (para as pré-visualizações)
const video = join(saida, 'assets/video');
mkdirSync(video, { recursive: true });
for (const x of VIDEO.versoes) for (const f of [x.mp4, x.poster]) copyFileSync(join('.cache/videos', f), join(video, f));
const porLado = (k) => Object.fromEntries(VIDEO.versoes.map((x) => [String(x.lado), `/assets/video/${x[k]}`]));
writeFileSync(join(saida, 'assets/painel/capa.json'), JSON.stringify({
  video: VIDEO.ficheiro, resumo: VIDEO.resumo, w: VIDEO.w, h: VIDEO.h, duracao: VIDEO.duracao, mp4: porLado('mp4'), poster: porLado('poster'),
}));

// o robots.txt e o mapa do site (só aberto ao Google)
writeFileSync(join(saida, 'robots.txt'), CFG.previa ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${CFG.site}/sitemap.xml\n`);
if (!CFG.previa) {
  // O SITEMAP (16 dez 2026): as páginas abertas ao Google nas duas línguas, cada uma com as alternativas (hreflang, com o
  // inglês como x-default) e a data do último commit que mudou o que ela mostra: o código (src/, legal-comum/), a marca,
  // as categorias e os portes, que entram em todas, e o conteúdo e as fotografias da própria página. A data do build
  // mentia («mudou hoje» a cada publicação). Sem a história do git (um checkout raso: o CI faz o seu com fetch-depth: 0)
  // não há data, em vez de uma data falsa.
  const COMUNS = ['src', 'legal-comum', 'content/marca.json', 'content/categorias.json', 'content/portes.json'];
  const git = (a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const comGit = (() => { try { return git(['rev-parse', '--is-shallow-repository']) === 'false'; } catch { return false; } })();
  if (!comGit) console.warn('~ sem a história do git: o sitemap vai sem <lastmod>');
  const dataDe = (fontes) => {
    if (!comGit) return null;
    try { return git(['log', '-1', '--format=%cI', '--', ...COMUNS, ...fontes.filter((f) => existsSync(f))]) || null; } catch { return null; }
  };
  const em = (caminho, lingua) => `${CFG.site}${caminhoEm(caminho, lingua)}`;
  const alternativas = (caminho) => [
    ...LINGUAS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${em(caminho, l)}"/>`),
    `<xhtml:link rel="alternate" hreflang="x-default" href="${em(caminho, 'en')}"/>`,
  ].join('');
  const entradas = [...mapa].flatMap(([caminho, fontes]) => {
    const d = dataDe(fontes);
    return LINGUAS.map((l) => `<url><loc>${em(caminho, l)}</loc>${d ? `<lastmod>${d}</lastmod>` : ''}${alternativas(caminho)}</url>`);
  });
  writeFileSync(join(saida, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entradas.join('\n')}
</urlset>
`);
}
// a posse no Bing Webmaster Tools (por ficheiro: a meta falhava com o noindex, noutro site) e a chave do IndexNow
writeFileSync(join(saida, 'BingSiteAuth.xml'), `<?xml version="1.0"?>\n<users>\n\t<user>${VERIFICACOES['msvalidate.01']}</user>\n</users>\n`);
writeFileSync(join(saida, `${INDEXNOW}.txt`), INDEXNOW);
// as moradas antigas: as do site antigo dela (um WordPress que só mostrava «em manutenção»; o Search Console conhece
// /index.php/maintenance/ e /index.php/about-us-3/, 16 dez 2026: o «sobre nós» vai para as lojas, o resto para a
// inicial) e as da pré-visualização (a B esteve em /propostas/b/), para a mesma página na raiz. As regras sem «*» primeiro.
writeFileSync(join(saida, '_redirects.antes'), [
  '/index.php/about-us-3/ /lojas/ 301', '/index.php/about-us-3 /lojas/ 301', '/index.php / 301',
  '/index.php/* / 301', '/propostas/b/* /:splat 301', '/propostas/b / 301',
].join('\n') + '\n');
console.log(`site: ${n} páginas, ${Object.keys(IMAGENS).length} fotografias e o vídeo da capa em ${saida}${CFG.api ? ` (encomendas: ${CFG.api})` : ' (sem encomendas: pré-visualização)'}`);
