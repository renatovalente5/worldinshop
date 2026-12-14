// Constrói UMA proposta, nas duas línguas (PT na raiz, EN em /en/): src/build.mjs --variante=a|b|c --base=… --saida=…
// As três juntas: sh scripts/construir.sh. A A copia os ficheiros partilhados (assets/) e escreve o robots.txt; a B e a
// C usam os da A (--base-img).
import { mkdirSync, writeFileSync, cpSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CFG, LINGUAS, caminhoEm } from './util.mjs';
import { paginas, catalogo } from './paginas.mjs';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, ...v] = a.replace(/^--/, '').split('=');
  return [k, v.join('=')];
}));
CFG.variante = args.variante || 'a';
CFG.base = args.base ?? '';
CFG.baseImg = args['base-img'] ?? CFG.base;
CFG.site = args.site || CFG.site;
CFG.versao = args.versao || String(Date.now()).slice(-6);
CFG.propostas = args.propostas ? JSON.parse(args.propostas) : { [CFG.variante]: CFG.base };
CFG.previa = args.previa !== 'nao';
const saida = args.saida || '_site';

const v = (await import(`./${CFG.variante}.mjs`)).default;
if (CFG.variante === 'a' && existsSync(saida)) rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });

let n = 0;
for (const lingua of LINGUAS) {
  CFG.lingua = lingua;
  for (const pg of paginas(v)) {
    const rel = caminhoEm(pg.caminho);
    const ficheiro = rel.endsWith('/') ? join(saida, rel, 'index.html') : join(saida, rel);
    mkdirSync(dirname(ficheiro), { recursive: true });
    writeFileSync(ficheiro, pg.html);
    n++;
  }
  const pasta = join(saida, lingua === 'en' ? 'en' : '');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'catalogo.json'), JSON.stringify(catalogo()));
}
if (CFG.variante === 'a') {
  cpSync('assets', join(saida, 'assets'), { recursive: true });
  writeFileSync(join(saida, '.nojekyll'), '');
  writeFileSync(join(saida, 'robots.txt'), CFG.previa ? 'User-agent: *\nDisallow: /\n' : 'User-agent: *\nAllow: /\n');
}
console.log(`proposta ${CFG.variante.toUpperCase()}: ${n} páginas em ${saida}`);
