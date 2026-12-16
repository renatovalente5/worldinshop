// Constrói o site (o desenho B «Vitrine», que a Brenda escolheu a 15 dez 2026) nas duas línguas: PT na raiz, EN em
// /en/. Antes, as fotografias e o vídeo da capa em versões para a web (python3 scripts/imagens.py e scripts/videos.py,
// em .cache/; o scripts/construir.sh corre tudo):
//   node src/build.mjs --saida=_site --site=https://… [--api=https://…] [--previa=nao] [--versao=…]
// --api: o endereço do Worker das encomendas (sem ele, a encomenda e a revenda só mostram o aviso da pré-visualização).
// --previa=nao: aberto ao Google (sem noindex, o robots.txt aberto e o mapa do site).
import { mkdirSync, writeFileSync, cpSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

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
const v = (await import('./b.mjs')).default;

CFG.base = '';
CFG.site = (args.site || CFG.site).replace(/\/$/, '');
CFG.api = (args.api || '').replace(/\/$/, '');
CFG.versao = args.versao || String(Date.now()).slice(-6);
CFG.previa = args.previa !== 'nao';
const saida = args.saida || '_site';

if (existsSync(saida)) rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });

// as páginas
let n = 0;
const mapa = [];
for (const lingua of LINGUAS) {
  CFG.lingua = lingua;
  for (const pg of paginas(v)) {
    const rel = caminhoEm(pg.caminho);
    const ficheiro = rel.endsWith('/') ? join(saida, rel, 'index.html') : join(saida, rel);
    mkdirSync(dirname(ficheiro), { recursive: true });
    writeFileSync(ficheiro, pg.html);
    if (pg.mapa) mapa.push(rel);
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
  const hoje = new Date().toISOString().slice(0, 10);
  writeFileSync(join(saida, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${mapa.map((u) => `<url><loc>${CFG.site}${u}</loc><lastmod>${hoje}</lastmod></url>`).join('\n')}
</urlset>
`);
}
// as moradas antigas da pré-visualização (a B esteve em /propostas/b/): para a mesma página na raiz
writeFileSync(join(saida, '_redirects.antes'), '/propostas/b/* /:splat 301\n/propostas/b /  301\n');
console.log(`site: ${n} páginas, ${Object.keys(IMAGENS).length} fotografias e o vídeo da capa em ${saida}${CFG.api ? ` (encomendas: ${CFG.api})` : ' (sem encomendas: pré-visualização)'}`);
