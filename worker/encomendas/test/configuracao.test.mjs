// A configuração (docs/ENCOMENDAS.md, §9): o wrangler.toml tem as ligações que o código usa, nos dois ambientes; o
// ensaio nunca aponta ao site a sério; cada env.X do código está explicado; nada de segredos nem de endereços a sério.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as worker from '../index.js';
import { EVENTOS, VERSAO_DA_API } from '../stripe.js';

const PASTA = new URL('../', import.meta.url);
const TOML = readFileSync(new URL('wrangler.toml', PASTA), 'utf8');

/* Um leitor de TOML que chega para este ficheiro: as tabelas ([x] e [[x]]) e os valores de uma linha (texto, listas
   de texto, números e tabelas na linha), sem os comentários. */
function lerToml(texto) {
  const blocos = [{ cab: '', valores: {} }];
  for (const crua of texto.split('\n')) {
    const linha = crua.trim();
    if (!linha || linha.startsWith('#')) continue;
    const cab = /^\[\[?([^\]]+)\]\]?$/.exec(linha);
    if (cab) { blocos.push({ cab: cab[1].trim(), valores: {} }); continue; }
    const par = /^([A-Za-z_]+)\s*=\s*(.+)$/.exec(linha);
    assert.ok(par, `linha que não percebo: ${linha}`);
    const v = par[2].trim();
    blocos.at(-1).valores[par[1]] = v.startsWith('"') || v.startsWith('[') ? JSON.parse(v) : v;
  }
  return blocos;
}
const BLOCOS = lerToml(TOML);
const de = (cab) => BLOCOS.filter((b) => b.cab === cab).map((b) => b.valores);
const AMBIENTES = [['o a sério', ''], ['o ensaio', 'env.ensaio.']];

test('os nomes: worldinshop-encomendas e worldinshop-encomendas-ensaio, com o index.js', () => {
  assert.equal(de('')[0].name, 'worldinshop-encomendas');
  assert.equal(de('')[0].main, 'index.js');
  assert.equal(de('env.ensaio')[0].name, 'worldinshop-encomendas-ensaio');
});

test('os registos: só as linhas que o código escreve, sem a de cada pedido (guardava o IP de quem visita o site)', () => {
  assert.deepEqual(de('observability.logs'), [{ enabled: 'true', invocation_logs: 'false' }]);
  // mais nada mexe nos registos: nem um [observability] à parte, nem os traços, nem outra escolha no ensaio (herda esta)
  assert.deepEqual(BLOCOS.map((b) => b.cab).filter((c) => c.includes('observability')), ['observability.logs']);
});

test('as visitas no próprio domínio: a rota worldinshop.pt/visita, com o workers.dev ligado (o checkout e o webhook)', () => {
  assert.deepEqual(de('routes'), [{ pattern: 'worldinshop.pt/visita', zone_name: 'worldinshop.pt' }]);
  assert.equal(de('')[0].workers_dev, 'true', 'com uma rota e sem isto escrito, o wrangler desliga o workers.dev');
  const [ensaio] = de('env.ensaio');
  assert.deepEqual(ensaio.routes, [], 'o ensaio não herda a rota (tirava-a ao Worker a sério)');
  assert.equal(ensaio.workers_dev, 'true');
});

test('as ligações que o código usa existem nos dois ambientes (não passam de cima para o ensaio)', () => {
  for (const [qual, p] of AMBIENTES) {
    assert.deepEqual(de(`${p}kv_namespaces`).map((x) => x.binding), ['ORDERS'], qual);
    assert.deepEqual(de(`${p}durable_objects.bindings`).map((x) => [x.name, x.class_name]), [['ENCOMENDA', 'Encomenda'], ['CONTADOR', 'Contador'], ['STOCK', 'Stock']], qual);
    assert.deepEqual(de(`${p}migrations`).map((x) => [x.tag, x.new_sqlite_classes]), [['v1', ['Encomenda', 'Contador']], ['v2', ['Stock']]], qual);
    assert.deepEqual(de(`${p}ratelimits`).map((x) => x.name), ['TRAVAO_CHECKOUT', 'TRAVAO_REVENDA', 'TRAVAO_VISITAS'], qual);
    // as visitas: uma D1 em cada ambiente, com a migração de migracoes/ (o ensaio nunca conta nas visitas a sério)
    assert.deepEqual(de(`${p}d1_databases`).map((x) => [x.binding, x.database_name, x.migrations_dir]),
      [['VISITAS', p ? 'worldinshop-visitas-ensaio' : 'worldinshop-visitas', 'migracoes']], qual);
    assert.match(de(`${p}d1_databases`)[0].database_id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, qual);
    const [email] = de(`${p}send_email`);
    assert.equal(email.name, 'EMAIL', qual);
    assert.deepEqual(email.allowed_sender_addresses, [de(`${p}vars`)[0].FROM_EMAIL], qual);
    // o catálogo pela ligação ao Worker do site (um Worker não lê outro do mesmo workers.dev por fetch: 404)
    assert.deepEqual(de(`${p}services`).map((x) => [x.binding, x.service]), [['SITE', 'worldinshop-site']], qual);
  }
  assert.equal(typeof worker.Encomenda, 'function');
  assert.equal(typeof worker.Contador, 'function');
  assert.equal(typeof worker.Stock, 'function');
  assert.notEqual(de('d1_databases')[0].database_id, de('env.ensaio.d1_databases')[0].database_id, 'o ensaio tem a sua base');
  const numeros = [...de('ratelimits'), ...de('env.ensaio.ratelimits')].map((x) => x.namespace_id);
  assert.equal(new Set(numeros).size, numeros.length, 'cada travão com o seu número');
});

// Até o domínio mudar, o site a sério está na pré-visualização (o workers.dev do worldinshop-site); no lançamento,
// SITE_URL e LOGO_URL passam para worldinshop.pt. As duas origens ficam sempre autorizadas.
const PRE_VISUALIZACAO = 'https://worldinshop-site.renato-lima-valente-dcb.workers.dev';

test('as vars do §9; o ensaio com ENSAIO = "1", o site de ensaio e sem os segredos', () => {
  const [v] = de('vars');
  assert.ok(['https://worldinshop.pt', PRE_VISUALIZACAO].includes(v.SITE_URL), v.SITE_URL);
  const origens = v.ALLOWED_ORIGINS.split(',').map((x) => x.trim());
  assert.ok(origens.includes(v.SITE_URL) && origens.includes('https://worldinshop.pt'), v.ALLOWED_ORIGINS);
  assert.ok(origens.every((o) => ['https://worldinshop.pt', PRE_VISUALIZACAO].includes(o)), v.ALLOWED_ORIGINS);
  assert.equal(v.LOGO_URL, `${v.SITE_URL}/assets/marca/logo-email.png`);
  assert.equal(v.FROM_EMAIL, 'encomendas@worldinshop.pt');
  assert.equal(v.STRIPE_API_VERSION, VERSAO_DA_API);
  assert.equal(v.ENSAIO, undefined);
  const [e] = de('env.ensaio.vars');
  assert.equal(e.ENSAIO, '1');
  assert.doesNotMatch(e.SITE_URL, /worldinshop\.pt/);
  assert.doesNotMatch(e.ALLOWED_ORIGINS, /worldinshop\.pt/);
  assert.equal(e.STRIPE_API_VERSION, VERSAO_DA_API);
  for (const segredo of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'PAINEL_SEGREDO', 'STORE_EMAIL', 'REVENDA_SEGREDO', 'CATALOGO_URL', 'ENCOMENDAS_LOCAL']) {
    assert.equal(v[segredo], undefined, segredo);
    assert.equal(e[segredo], undefined, segredo);
  }
});

test('cada env.X do código é uma var, uma ligação ou um segredo explicado no wrangler.toml', () => {
  const codigo = readdirSync(PASTA).filter((f) => f.endsWith('.js')).map((f) => readFileSync(new URL(f, PASTA), 'utf8')).join('\n');
  const nomes = new Set([...codigo.matchAll(/env\.([A-Z][A-Z_]+)/g)].map((m) => m[1]));
  nomes.delete('ENCOMENDAS_LOCAL');   // só no `wrangler dev` (objecto.js): nunca no wrangler.toml
  assert.ok(nomes.size >= 15);
  for (const nome of nomes) assert.match(TOML, new RegExp(`\\b${nome}\\b`), nome);
  const segredos = TOML.slice(TOML.indexOf('# SEGREDOS'), TOML.indexOf('[env.ensaio]'));
  for (const nome of ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'PAINEL_SEGREDO', 'STORE_EMAIL', 'REVENDA_SEGREDO']) {
    assert.match(segredos, new RegExp(`#\\s+${nome}\\s`), nome);
  }
  assert.doesNotMatch(TOML, /ENCOMENDAS_LOCAL/);
});

test('os eventos que o webhook trata são os do §9', () => {
  assert.deepEqual([...EVENTOS], [
    'checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed',
    'checkout.session.expired', 'payment_intent.requires_action', 'charge.refunded', 'refund.failed',
  ]);
});

test('o repositório é público: nada de chaves, e só endereços de exemplo ou da loja', () => {
  const ficheiros = [
    ...readdirSync(PASTA).filter((f) => /\.(js|toml|md|json)$/.test(f)).map((f) => new URL(f, PASTA)),
    ...readdirSync(new URL('test/', PASTA)).map((f) => new URL(`test/${f}`, PASTA)),
    new URL('../../src/lib/regras.mjs', PASTA),
  ];
  for (const f of ficheiros) {
    const t = readFileSync(f, 'utf8');
    assert.doesNotMatch(t, /\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{8,}/, f.pathname);
    assert.doesNotMatch(t, /\bwhsec_[A-Za-z0-9]{8,}/, f.pathname);
    for (const [endereco] of t.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g)) {
      assert.match(endereco, /@(exemplo\.pt|example\.com|worldinshop\.pt|worldinshop\.example)$/i, `${f.pathname}: ${endereco}`);
    }
  }
});
