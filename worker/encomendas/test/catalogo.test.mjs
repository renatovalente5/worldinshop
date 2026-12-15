// O catálogo pela ligação SITE (catalogo.js): um Worker não consegue ler outro Worker do mesmo workers.dev por fetch (a
// Cloudflare responde 404), por isso vai pela ligação ao worldinshop-site; sem ela, ou se ela não responder, pela morada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lerCatalogo } from '../catalogo.js';
import { catalogoDeEnsaio, envFalso, redeFalsa, CATALOGO_URL } from './ajuda.mjs';

const ligacao = (responder) => {
  const pedidos = [];
  return { pedidos, async fetch(req) { pedidos.push(req.url); return responder(req); } };
};

test('com a ligação SITE, o catálogo vem por ela (e não pela rede)', async () => {
  const rede = redeFalsa({ catalogo: null });   // pela morada daria 404
  try {
    const SITE = ligacao(() => Response.json(catalogoDeEnsaio()));
    const lido = await lerCatalogo(envFalso({ SITE }));
    assert.equal(lido.ok, true, lido.razao);
    assert.deepEqual(SITE.pedidos, [CATALOGO_URL]);
    assert.equal(rede.chamadas.length, 0);
  } finally { rede.repor(); }
});

test('um 404 pela ligação é a resposta: não vai pela morada', async () => {
  const rede = redeFalsa();
  try {
    const SITE = ligacao(() => new Response('não há', { status: 404 }));
    const lido = await lerCatalogo(envFalso({ SITE }));
    assert.equal(lido.ok, false);
    assert.match(lido.razao, /HTTP 404/);
    assert.equal(rede.chamadas.length, 0);
  } finally { rede.repor(); }
});

test('se a ligação não responder (como no wrangler dev), vai pela morada', async () => {
  const rede = redeFalsa();
  try {
    const SITE = { async fetch() { throw new Error('a ligação não responde'); } };
    const lido = await lerCatalogo(envFalso({ SITE }));
    assert.equal(lido.ok, true, lido.razao);
    assert.deepEqual(rede.chamadas.map((c) => c.url), [CATALOGO_URL]);
  } finally { rede.repor(); }
});

test('sem a ligação, vai pela morada com a cache de 60 s', async () => {
  const rede = redeFalsa();
  try {
    const lido = await lerCatalogo(envFalso());
    assert.equal(lido.ok, true, lido.razao);
    assert.equal(rede.chamadas.length, 1);
    assert.equal(rede.chamadas[0].init.cf.cacheTtl, 60);
  } finally { rede.repor(); }
});
