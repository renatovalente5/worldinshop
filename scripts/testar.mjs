// Confere o site construído:  node scripts/testar.mjs [_site] [base]
// - cada ligação e cada ficheiro interno (href, src, srcset, poster, data-catalogo) existe em _site;
// - cada página é noindex (é uma pré-visualização), tem <title>, um só <h1> e o lang certo;
// - o catálogo de cada proposta e língua lê-se e aponta para fichas e fotografias que existem;
// - nenhuma página traz texto por traduzir na versão inglesa (palavras portuguesas frequentes nos textos visíveis).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const SAIDA = process.argv[2] || '_site';
const BASE = process.argv[3] || '';
const falhas = [];
const falha = (m) => falhas.push(m);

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
  if (!/<meta name="robots" content="noindex/.test(html)) falha(`${rel}: falta o noindex`);
  if (!/<title>[^<]+<\/title>/.test(html)) falha(`${rel}: falta o <title>`);
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  if (h1 !== 1) falha(`${rel}: ${h1} <h1> (devia ser 1)`);
  const ingles = /(^|\/)en\//.test(rel);
  if (!html.includes(`<html lang="${ingles ? 'en-GB' : 'pt-PT'}"`)) falha(`${rel}: lang errado`);
  const enderecos = [];
  for (const m of html.matchAll(/\s(?:href|src|poster|data-catalogo|data-cesto-url)="([^"]*)"/g)) enderecos.push(m[1]);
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

for (const pasta of ['', 'propostas/b']) {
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
for (const f of ['index.html', '404.html', 'en/404.html', 'robots.txt', '.nojekyll', 'propostas/b/index.html', 'propostas/b/en/index.html']) {
  if (!existsSync(join(SAIDA, f))) falha(`falta ${f}`);
}
if (existsSync(join(SAIDA, 'propostas/c'))) falha('a proposta C saiu a 14 dez 2026: não se publica');
if (existsSync(join(SAIDA, 'robots.txt')) && !/Disallow: \/\s*$/m.test(readFileSync(join(SAIDA, 'robots.txt'), 'utf8'))) falha('o robots.txt devia fechar o site (pré-visualização)');

if (falhas.length) {
  for (const m of falhas.slice(0, 60)) console.log('✗', m);
  if (falhas.length > 60) console.log(`… e mais ${falhas.length - 60}`);
  console.log(`\n${falhas.length} problema(s) em ${paginas.length} páginas.`);
  process.exit(1);
}
console.log(`ok: ${paginas.length} páginas, ${vistos.size} ficheiros internos conferidos.`);
