// Quem volta da página do pagamento sem pagar, num browser de verdade (Playwright, o do carimbo):
//   node scripts/test-voltar.mjs          (SO=<palavras>: só os casos com essas palavras no nome)
// O site é o verdadeiro (construído em .cache/ensaio-voltar). O Worker das encomendas e a Stripe são a fingir: o /checkout
// reserva as peças, e só o /encomenda/desistir as solta, ao fim de 600 ms (a Stripe demora). Sem essa espera, o defeito não
// se via: o stock respondia depois. O browser guarda a resposta do stock 1 s (a do verdadeiro, 15), e a pessoa demora mais
// do que isso na página do pagamento. No Chromium e no WebKit (o do iPhone), cada caso com o seu Worker.
// As fotografias e o vídeo da capa têm de estar feitos (sh scripts/construir.sh, uma vez).
// O Playwright: PLAYWRIGHT=<pasta>, senão o do carimbo ($WEBSITES_DIR/carimbo/node_modules/playwright; sem a variável,
// ~/Websites).
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const SAIDA = '.cache/ensaio-voltar';
let pw = null;
for (const c of [process.env.PLAYWRIGHT, join(process.env.WEBSITES_DIR || join(homedir(), 'Websites'), 'carimbo', 'node_modules', 'playwright')].filter(Boolean)) {
  try { pw = createRequire(import.meta.url)(c); break; } catch { /* o seguinte */ }
}
if (!pw) { console.error('FALHA: o Playwright não abre (PLAYWRIGHT=…, ou o do carimbo em $WEBSITES_DIR)'); process.exit(1); }

const API_DO_BUILD = 'https://encomendas.ensaio.test'; // cada servidor troca-o pelo dele, ao servir a página
execFileSync(process.execPath, ['src/build.mjs', '--site=https://loja.ensaio.test', `--api=${API_DO_BUILD}`, '--previa=nao', `--saida=${SAIDA}`, '--versao=1'], { cwd: RAIZ, stdio: 'pipe' });
const catalogo = JSON.parse(readFileSync(join(RAIZ, SAIDA, 'assets/dados/catalogo.json'), 'utf8'));
const [ULTIMA, OUTRA] = Object.keys(catalogo.produtos); // há uma só da primeira; a segunda não se conta
const ID = 'WS-20261231-ABC234';
const CHAVE = 'abcdefghjkmnpqrstuvw';
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2' };

let falhou = 0;
const certo = (sim, texto, achado) => { if (!sim) falhou += 1; console.log(`${sim ? 'ok    ' : 'FALHA '} ${texto}${sim ? '' : `\n         ${JSON.stringify(achado)}`}`); };

/** Um servidor com o site e o Worker a fingir (em localhost: outra origem, como o verdadeiro). */
async function ensaio() {
  const w = { reservada: false, pedidos: [], fechar: null, checkout: null, demora: 600, imagens: 0, pecas: 0 };
  const servidor = createServer(async (req, res) => {
    const { port } = servidor.address();
    const u = new URL(req.url, 'http://x');
    if ((req.headers.host || '').startsWith('localhost')) {
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
      let b = '';
      for await (const c of req) b += c;
      if (req.method === 'OPTIONS') { res.writeHead(204, cors).end(); return; }
      if (u.pathname === '/stripe') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Stripe</title><p>a página do pagamento, a fingir</p>'); return; }
      if (u.pathname === '/fica') { res.writeHead(204).end(); return; } // o browser não sai da página: ela fica como a memória dele a guarda
      const p = { rota: `${req.method} ${u.pathname}`, corpo: b ? JSON.parse(b) : null, chegou: Date.now(), respondido: 0 };
      w.pedidos.push(p);
      let r = [404, {}];
      if (p.rota === 'GET /stock') r = [200, { esgotados: w.reservada ? [ULTIMA] : [] }];
      else if (p.rota === 'POST /checkout') {
        const falta = w.reservada && p.corpo.linhas.some((l) => l.id === ULTIMA);
        if (falta) r = [409, { campo: 'stock', erro: 'Esgotado.', esgotados: [{ id: ULTIMA, ha: 0 }] }];
        else { w.reservada = true; r = [200, { encomenda: ID, chave: CHAVE, url: w.checkout || `http://localhost:${port}/stripe`, total_cents: p.corpo.total_cents }]; }
      } else if (p.rota === 'POST /encomenda/desistir') {
        await new Promise((ok) => { setTimeout(ok, w.demora); });
        r = w.fechar || [200, { estado: 'expirou' }];
        if (r[0] === 200 && r[1].estado === 'expirou') w.reservada = false;
      } else if (p.rota === 'GET /encomenda') r = [200, { encomenda: ID, estado: 'paga', linhas: [], total_cents: 1 }];
      p.respondido = Date.now();
      res.writeHead(r[0], { ...cors, 'Content-Type': 'application/json', ...(p.rota === 'GET /stock' ? { 'Cache-Control': 'public, max-age=1' } : {}) }).end(JSON.stringify(r[1]));
      return;
    }
    let f = join(RAIZ, SAIDA, normalize(decodeURIComponent(u.pathname)));
    if ((await stat(f).catch(() => null))?.isDirectory()) f = join(f, 'index.html');
    const corpo = await readFile(f).catch(() => null);
    if (!corpo) { res.writeHead(404).end(); return; }
    const imagem = /\.(svg|webp|avif|png|jpg)$/.test(f); // sem ficar guardada: ao voltar atrás, o browser pede-a outra vez
    const lento = imagem ? w.imagens : f.endsWith('.json') ? w.pecas : 0;
    if (lento) await new Promise((ok) => { setTimeout(ok, lento); });
    res.writeHead(200, { 'Content-Type': TIPOS[extname(f)] || 'application/octet-stream', 'Cache-Control': imagem ? 'no-store' : 'no-cache' })
      .end(f.endsWith('.html') ? corpo.toString().replaceAll(API_DO_BUILD, `http://localhost:${port}`) : corpo);
  });
  await new Promise((ok) => { servidor.listen(0, ok); });
  return { w, servidor, site: `http://127.0.0.1:${servidor.address().port}` };
}

async function provar(motor) {
  const browser = await pw[motor].launch();
  const casos = [];
  const caso = (nome, fn, opcoes) => { if (nome.includes(process.env.SO || '')) casos.push(() => correr(nome, fn, opcoes)); };
  const correr = async (nome, fn, { previa = true } = {}) => {
    const { w, servidor, site } = await ensaio();
    const pedidosDe = (rota) => w.pedidos.filter((p) => p.rota === rota);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'pt-PT', reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    const erros = [];
    page.on('pageerror', (e) => erros.push(e.message));
    // tudo o que a página chegou a dizer que está esgotado, nem que fosse por um instante
    await page.addInitScript(() => {
      window.disse = [];
      const ver = () => {
        for (const s of ['[data-resumo-aviso]', '[data-cesto-esgotado]', '.cesto__esgotado', '[data-juntar] button[type="submit"]:disabled']) {
          const e = document.querySelector(s);
          if (e && !e.hidden && e.getClientRects().length && !window.disse.includes(e.textContent.trim())) window.disse.push(e.textContent.trim());
        }
        requestAnimationFrame(ver);
      };
      ver();
    });
    const abrir = async () => {
      await page.goto(`${site}/encomenda/`);
      await page.waitForFunction(() => document.querySelector('[data-resumo-lista] li'));
      for (const [k, v] of Object.entries({ nome: 'Ana Ensaio', email: 'ana@exemplo.test', telefone: '912345678', morada: 'Rua do Ensaio 1', codigoPostal: '1000-001', localidade: 'Lisboa' })) await page.fill(`[name="${k}"]`, v);
      await page.waitForFunction(() => /\d/.test(document.querySelector('[data-resumo-total]').textContent) && !document.querySelector('[data-encomendar]').disabled);
    };
    const pagar = async () => {
      await page.click('[data-encomendar]');
      await page.waitForURL(/\/stripe$/);
      await page.waitForTimeout(1100);
    };
    try {
      await page.goto(`${site}/ajuda/`);
      await page.evaluate((ids) => localStorage.setItem('wis-cesto', JSON.stringify(ids.map((id) => ({ id, q: 1 })))), [ULTIMA, OUTRA]);
      if (previa) { await abrir(); await pagar(); }
      await fn({ page, abrir, pagar, w, site, pedidosDe });
      certo(!erros.length, `${motor}: ${nome}: sem erros na página`, erros);
    } catch (e) { certo(false, `${motor}: ${nome}`, e.message.split('\n')[0]); }
    await ctx.close();
    servidor.closeAllConnections();
    servidor.close();
  };
  const aviso = (page, frase) => page.waitForFunction((f) => { const a = document.querySelector('[data-encomenda-aviso]'); return !a.hidden && a.textContent.includes(f); }, frase).then(() => true, () => false);
  const aVista = (page) => page.evaluate(() => { const r = document.querySelector('[data-encomenda-aviso]').getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; });
  /** Está tudo como estava: a última peça no cesto e à venda, o botão pronto e o aviso à vista. */
  const comoEstava = async (page, nome, frase = 'não se cobrou nada') => {
    const disseAviso = await aviso(page, frase);
    await page.waitForLoadState('load');
    await page.waitForTimeout(500);
    const e = await page.evaluate(() => ({ disse: window.disse, parado: document.querySelector('[data-encomendar]').disabled, linhas: document.querySelectorAll('[data-resumo-lista] li').length, cesto: JSON.parse(localStorage.getItem('wis-cesto')).length, nome: document.querySelector('[name="nome"]').value }));
    certo(!e.disse.length, `${motor}: ${nome}: a última peça nunca aparece como esgotada`, e.disse);
    certo(!e.parado && e.linhas === 2 && e.cesto === 2 && e.nome === 'Ana Ensaio', `${motor}: ${nome}: as peças e os dados ficam, e o botão está pronto`, e);
    certo(disseAviso && await aVista(page), `${motor}: ${nome}: o aviso diz «${frase}», e está à vista`, await page.textContent('[data-encomenda-aviso]'));
  };

  caso('o «Voltar» da Stripe', async ({ page, site }) => {
    await page.goto(`${site}/encomenda/?cancelado=${ID}&c=${CHAVE}`);
    await comoEstava(page, 'o «Voltar» da Stripe');
    certo(page.url() === `${site}/encomenda/`, `${motor}: a chave não fica na barra`, page.url());
  });
  /* O que se corrige depois de voltar fica, também o que se escreveu sem chegar a sair do campo: a morada antiga nunca volta sozinha. */
  caso('o que se corrigiu depois de voltar', async ({ page, site }) => {
    await page.goto(`${site}/encomenda/?cancelado=${ID}&c=${CHAVE}`);
    await comoEstava(page, 'o que se corrigiu depois de voltar');
    const outro = await page.locator('[name="pagamento"]:not(:checked)').first().getAttribute('value');
    await page.locator('label', { has: page.locator(`[name="pagamento"][value="${outro}"]`) }).click();
    await page.fill('[name="morada"]', 'Rua Corrigida 2');
    await page.goto(`${site}/ajuda/`);
    await page.goto(`${site}/encomenda/`);
    await page.waitForFunction(() => document.querySelector('[data-resumo-lista] li'));
    const e = await page.evaluate(() => ({ nome: document.querySelector('[name="nome"]').value, morada: document.querySelector('[name="morada"]').value, pagamento: document.querySelector('[name="pagamento"]:checked').value }));
    certo(e.nome === 'Ana Ensaio' && e.morada === 'Rua Corrigida 2' && e.pagamento === outro, `${motor}: o que se corrigiu depois de voltar fica`, { ...e, outro });
  });
  caso('a seta do browser', async ({ page }) => { await page.goBack(); await comoEstava(page, 'a seta do browser'); });
  /* Uma página que se abre de novo só volta ao sítio onde a pessoa estava quando acaba de carregar (no WebKit), e o resumo só se
     desenha com o catálogo: o aviso espera por isso, seja qual for a ordem em que chegam. */
  for (const [pecas, imagens, demora] of [[0, 0, 0], [0, 700, 600], [500, 700, 600], [500, 1500, 0], [1200, 0, 0]]) {
    const nome = `a seta do browser, com a página lenta (as peças ${pecas}, as imagens ${imagens}, o Worker ${demora})`;
    caso(nome, async ({ page, w }) => { Object.assign(w, { pecas, imagens, demora }); await page.goBack({ waitUntil: 'commit' }); await comoEstava(page, nome); });
  }
  for (const [nome, demora] of [['a seta do iPhone, com a página guardada', 600], ['a seta do iPhone, com a resposta logo', 0]]) {
    caso(nome, async ({ page, abrir, w, site }) => {
      Object.assign(w, { checkout: `${site.replace('127.0.0.1', 'localhost')}/fica`, demora });
      await abrir();
      await page.click('[data-encomendar]');
      await page.waitForFunction(() => sessionStorage.getItem('wis-pagamento'));
      await page.waitForTimeout(200);
      await page.evaluate(() => {
        const y = scrollY;
        scrollTo(0, 0);
        dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        setTimeout(() => scrollTo(0, y), 100);
      });
      await comoEstava(page, nome);
    }, { previa: false });
  }
  caso('carregar logo outra vez em pagar', async ({ page, pagar, pedidosDe }) => {
    await page.goBack();
    await page.waitForFunction(() => document.querySelector('[data-resumo-lista] li') && !document.querySelector('[data-encomendar]').disabled);
    await pagar();
    const [d] = pedidosDe('POST /encomenda/desistir'), c = pedidosDe('POST /checkout');
    certo(c.length === 2 && c[1].chegou >= d.respondido, `${motor}: a encomenda nova espera que a outra se feche`, { checkouts: c.length });
  });
  caso('o cesto, no mesmo separador', async ({ page, site }) => {
    await page.goto(`${site}/cesto/`);
    await page.waitForFunction(() => document.querySelectorAll('[data-cesto-lista] li').length === 2);
    await page.waitForTimeout(1200);
    const e = await page.evaluate(() => ({ disse: window.disse, seguir: !document.querySelector('[data-cesto-seguir]').hidden }));
    certo(!e.disse.length && e.seguir, `${motor}: no cesto, a última peça continua à venda`, e);
  });
  caso('a página da peça, no mesmo separador', async ({ page, site, pedidosDe }) => {
    await page.goto(`${site}${catalogo.produtos[ULTIMA].url.pt}`);
    await page.waitForTimeout(1200);
    const disse = await page.evaluate(() => window.disse);
    certo(!disse.length && pedidosDe('GET /stock').at(-1).chegou >= pedidosDe('POST /encomenda/desistir')[0]?.respondido, `${motor}: na página da peça, a última continua à venda`, disse);
  });
  for (const [nome, resposta] of [['sem resposta do Worker', [500, {}]], ['a página da Stripe que não se fechou', [200, { estado: 'pendente' }]]]) {
    caso(nome, async ({ page, w, site, pedidosDe }) => {
      w.fechar = resposta;
      await page.goto(`${site}/encomenda/?cancelado=${ID}&c=${CHAVE}`);
      await comoEstava(page, nome, 'ver se o pagamento ficou feito');
      const t = await page.textContent('[data-encomenda-aviso]');
      certo(!t.includes('não se cobrou'), `${motor}: ${nome}: não se diz que não se cobrou nada`, t);
      w.fechar = null;
      await page.click('[data-encomendar]');
      await page.waitForURL(/\/stripe$/);
      const d = pedidosDe('POST /encomenda/desistir'), c = pedidosDe('POST /checkout'); // o stock também a tenta fechar
      certo(d.length >= 2 && c.at(-1).chegou >= d.at(-1).respondido, `${motor}: ${nome}: antes de pagar outra vez, fecha-se`, w.pedidos.map((p) => p.rota));
    });
  }
  caso('afinal ficou paga', async ({ page, w }) => {
    w.fechar = [200, { estado: 'paga', feita: true, s: 'cs_test_1234567890' }];
    await page.goBack();
    const foi = await page.waitForURL((u) => u.pathname === '/encomenda/obrigado/' && u.searchParams.get('e') === ID && u.searchParams.get('s') === 'cs_test_1234567890').then(() => true, () => false);
    certo(foi, `${motor}: se afinal ficou paga, vai para o obrigado`, page.url());
  });
  caso('sem nada a meio', async ({ page, abrir, w, pedidosDe }) => {
    await abrir();
    await page.waitForTimeout(300);
    certo(await page.evaluate(() => sessionStorage.getItem('wis-dados')) === null, `${motor}: de quem não chegou a ir pagar, nada fica guardado`);
    certo(!pedidosDe('POST /encomenda/desistir').length && pedidosDe('GET /stock').length > 0 && await page.isHidden('[data-encomenda-aviso]'), `${motor}: sem nada a meio, não há nada a fechar nem a dizer`, w.pedidos.map((p) => p.rota));
    w.reservada = true; // outra pessoa levou a última
    await page.waitForTimeout(1100);
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('[data-resumo-aviso]').hidden);
    certo(await page.locator('[data-encomendar]').isDisabled(), `${motor}: uma peça que acabou mesmo continua a dizer-se`, await page.textContent('[data-resumo-aviso]'));
  }, { previa: false });
  // três casos de cada vez
  await Promise.all([0, 1, 2].map(async () => { while (casos.length) await casos.shift()(); }));
  await browser.close();
}
const motores = (process.env.NAVEGADOR || 'chromium,webkit').split(',');
await Promise.all(motores.map(provar));
rmSync(join(RAIZ, SAIDA), { recursive: true, force: true });
console.log(falhou ? `\n${falhou} falharam` : '\ntudo certo');
process.exit(falhou ? 1 : 0);
