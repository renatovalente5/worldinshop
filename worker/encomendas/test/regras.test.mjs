// As regras partilhadas (src/lib/regras.mjs): as contas de fronteira do docs/ENCOMENDAS.md, §2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LIMITES, codigoPostalPt, codigoPostalUe, zonaDe, contas, portesDe, erro, FRASES, nifValido, telefoneValido, emailValido,
  nomeDosPortes, faltamParaGratis,
} from '../../../src/lib/regras.mjs';

const CATALOGO = JSON.parse(readFileSync(new URL('./catalogo.json', import.meta.url), 'utf8'));
const copia = () => structuredClone(CATALOGO);
/* Um catálogo com uma peça só, com o preço e o peso que o teste quer. */
function comPeca(preco_cents, peso, embalagem = 0) {
  const c = copia();
  c.produtos = { peca: { nome: { pt: 'Peça', en: 'Piece' }, preco_cents, ...(peso === undefined ? {} : { peso }) } };
  c.entrega.embalagem = embalagem;
  return c;
}
const CTT = { entrega: 'ctt', codigoPostal: '2735-000' };
const ILHAS = { entrega: 'ctt', codigoPostal: '9500-123' };
const UE = { entrega: 'ue', pais: 'ES', codigoPostal: '28001' };

test('os limites do cesto', () => {
  assert.deepEqual({ ...LIMITES }, { linhas: 50, qtd: 99 });
  assert.ok(Object.isFrozen(LIMITES));
});

test('o código postal português normaliza-se', () => {
  for (const s of ['2735000', '2735 000', '2735-000', ' 2735-000 ', '2735 - 000', '2735–000', 2735000]) assert.equal(codigoPostalPt(s), '2735-000', String(s));
  for (const s of ['273-5000', '27350000', '2735-00', 'abcd-efg', '', null, undefined, {}, '2735_000']) assert.equal(codigoPostalPt(s), null, String(s));
});

test('o código postal da UE: até 12 letras, algarismos, espaços e hífenes', () => {
  assert.equal(codigoPostalUe('28001'), '28001');
  assert.equal(codigoPostalUe(' d02  x285 '), 'D02 X285');
  assert.equal(codigoPostalUe('L-1234'), 'L-1234');
  assert.equal(codigoPostalUe('1234567890123'), null);
  assert.equal(codigoPostalUe('12<34'), null);
  assert.equal(codigoPostalUe(''), null);
});

test('a zona: loja, continente e ilhas pelo código postal, UE pelo país', () => {
  assert.equal(zonaDe({ entrega: 'loja' }), 'loja');
  assert.equal(zonaDe({ entrega: 'ctt', codigoPostal: '1000-001' }), 'pt');
  assert.equal(zonaDe({ entrega: 'ctt', codigoPostal: '8999-999' }), 'pt');
  assert.equal(zonaDe({ entrega: 'ctt', codigoPostal: '9000-001' }), 'ilhas');   // Funchal
  assert.equal(zonaDe({ entrega: 'ctt', codigoPostal: '9500 123' }), 'ilhas');   // Ponta Delgada
  assert.equal(zonaDe({ entrega: 'ctt', codigoPostal: '0999-999' }), null);
  assert.equal(zonaDe({ entrega: 'ctt', codigoPostal: 'Lisboa' }), null);
  assert.equal(zonaDe({ entrega: 'ue', pais: 'ES' }, CATALOGO), 'ue');
  assert.equal(zonaDe({ entrega: 'ue', pais: ' de ' }, CATALOGO), 'ue');
  assert.equal(zonaDe({ entrega: 'ue', pais: 'PT' }, CATALOGO), null);
  assert.equal(zonaDe({ entrega: 'ue', pais: 'US' }, CATALOGO), null);
  assert.equal(zonaDe({ entrega: 'ue', pais: 'ES' }), null, 'sem o catálogo não se sabem os países');
  assert.equal(zonaDe({ entrega: 'ue', pais: '__proto__' }, CATALOGO), null);
  assert.equal(zonaDe({ entrega: 'fora', pais: 'ES' }, CATALOGO), null);
  assert.equal(zonaDe(), null);
});

test('portes grátis: 49,99 € paga portes e 50 € não, em Portugal e nas ilhas', () => {
  const a = contas(comPeca(4999, 120), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT });
  assert.equal(a.erro, null);
  assert.deepEqual(a.portes, { estado: 'ok', cents: 500, zona: 'pt', escalao: 500 });
  assert.equal(a.total_cents, 5499);
  const b = contas(comPeca(5000, 120), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT });
  assert.deepEqual(b.portes, { estado: 'gratis', cents: 0, zona: 'pt' });
  assert.equal(b.total_cents, 5000);
  assert.equal(contas(comPeca(4999, 120), { linhas: [{ id: 'peca', qtd: 1 }], ...ILHAS }).portes.estado, 'ok');
  assert.equal(contas(comPeca(5000, 120), { linhas: [{ id: 'peca', qtd: 1 }], ...ILHAS }).portes.estado, 'gratis');
  // Na UE não há portes grátis.
  assert.deepEqual(contas(comPeca(5000, 120), { linhas: [{ id: 'peca', qtd: 1 }], ...UE }).portes, { estado: 'ok', cents: 800, zona: 'ue', escalao: 250 });
});

test('os portes grátis vêm antes do peso (nem a peça sem peso nem o peso a mais contam)', () => {
  const r = contas(CATALOGO, { linhas: [{ id: 'sabonete+ameixa', qtd: 1 }, { id: 'mala-pequena', qtd: 1 }], ...CTT });
  assert.equal(r.subtotal_cents, 5050);
  assert.equal(r.peso, null);
  assert.equal(r.portes.estado, 'gratis');
  assert.equal(r.total_cents, 5050);
  assert.equal(contas(comPeca(5000, 20000), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT }).portes.estado, 'gratis');
});

test('500 g e 501 g mudam de escalão (com a embalagem a contar)', () => {
  const ate = contas(comPeca(1000, 500), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT });
  assert.equal(ate.peso, 500);
  assert.equal(ate.portes.cents, 500);
  const acima = contas(comPeca(1000, 501), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT });
  assert.equal(acima.peso, 501);
  assert.equal(acima.portes.cents, 700);
  assert.equal(contas(comPeca(1000, 450, 50), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT }).portes.cents, 500);
  const comEmbalagem = contas(comPeca(1000, 450, 51), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT });
  assert.equal(comEmbalagem.peso, 501);
  assert.equal(comEmbalagem.portes.cents, 700);
  // O peso soma peso × quantidade: 3 × 160 g + 330 g = 810 g; nas ilhas o escalão até 2 kg custa 7 €.
  const ilhas = contas(CATALOGO, { linhas: [{ id: 'mel-do-algarve~100g', qtd: 3 }, { id: 'mel-do-algarve~250g', qtd: 1 }], ...ILHAS });
  assert.equal(ilhas.peso, 810);
  assert.deepEqual(ilhas.portes, { estado: 'ok', cents: 700, zona: 'ilhas', escalao: 2000 });
  assert.equal(ilhas.total_cents, 3 * 500 + 600 + 700);
});

test('as ilhas e o continente têm escalões diferentes acima de 2 kg', () => {
  const c = comPeca(1000, 3000);
  assert.equal(contas(c, { linhas: [{ id: 'peca', qtd: 1 }], ...CTT }).portes.cents, 900);
  assert.equal(contas(c, { linhas: [{ id: 'peca', qtd: 1 }], ...ILHAS }).portes.cents, 1200);
});

test('na UE vai até 2 kg: 2000 g paga o último escalão e 2001 g fica «acima»', () => {
  const dois = contas(comPeca(1000, 2000), { linhas: [{ id: 'peca', qtd: 1 }], ...UE });
  assert.deepEqual(dois.portes, { estado: 'ok', cents: 2300, zona: 'ue', escalao: 2000 });
  assert.equal(dois.total_cents, 3300);
  const mais = contas(comPeca(1000, 2001), { linhas: [{ id: 'peca', qtd: 1 }], ...UE });
  assert.deepEqual(mais.portes, { estado: 'acima', cents: null, zona: 'ue', maximo: 2000 });
  assert.equal(mais.total_cents, null);
  // Em Portugal o último escalão é 10 kg.
  assert.equal(contas(comPeca(100, 10001), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT }).portes.estado, 'acima');
  assert.equal(contas(comPeca(100, 10000), { linhas: [{ id: 'peca', qtd: 1 }], ...CTT }).portes.cents, 1300);
});

test('uma peça sem peso não se envia pelo site (mas levanta-se na loja)', () => {
  const linhas = [{ id: 'sabonete+ameixa', qtd: 2 }, { id: 'lata-de-ceramica+vermelho', qtd: 1 }];
  const ctt = contas(CATALOGO, { linhas, ...CTT });
  assert.equal(ctt.erro, null);
  assert.equal(ctt.peso, null);
  assert.equal(ctt.linhas[0].peso, null);
  assert.deepEqual(ctt.portes, { estado: 'sem-peso', cents: null, zona: 'pt' });
  assert.equal(ctt.total_cents, null);
  assert.equal(contas(CATALOGO, { linhas, ...UE }).portes.estado, 'sem-peso');
  const loja = contas(CATALOGO, { linhas, entrega: 'loja' });
  assert.deepEqual(loja.portes, { estado: 'loja', cents: 0, zona: 'loja' });
  assert.equal(loja.total_cents, 2 * 550 + 1490);
});

test('sem zona: país de fora da UE, código postal que não é português, entrega desconhecida', () => {
  const linhas = [{ id: 'sardinha-de-ceramica', qtd: 1 }];
  assert.deepEqual(contas(CATALOGO, { linhas, entrega: 'ue', pais: 'US' }).portes, { estado: 'sem-zona', cents: null, zona: null });
  assert.equal(contas(CATALOGO, { linhas, entrega: 'ctt', codigoPostal: '0123-456' }).portes.estado, 'sem-zona');
  assert.equal(contas(CATALOGO, { linhas, entrega: 'fora' }).portes.estado, 'sem-zona');
  const semEscaloes = copia();
  semEscaloes.entrega.zonas = semEscaloes.entrega.zonas.filter((z) => z.id !== 'ue');
  assert.deepEqual(contas(semEscaloes, { linhas, ...UE }).portes, { estado: 'sem-zona', cents: null, zona: 'ue' });
});

test('as linhas: variante inexistente, quantidade 0 e 100, o mesmo id soma-se', () => {
  const r = contas(CATALOGO, { linhas: [{ id: 'sardinha-de-ceramica', qtd: 1 }, { id: 'lata-de-ceramica', qtd: 1 }], ...CTT });
  assert.deepEqual(r.erro, { chave: 'variante', linha: 1, id: 'lata-de-ceramica' });   // a peça-mãe não se vende
  assert.equal(r.total_cents, null);
  for (const id of ['__proto__', 'constructor', 'toString', '', 42, null]) {
    assert.equal(contas(CATALOGO, { linhas: [{ id, qtd: 1 }], ...CTT }).erro.chave, 'variante', String(id));
  }
  for (const qtd of [0, 100, -1, 1.5, '2', null]) {
    assert.deepEqual(contas(CATALOGO, { linhas: [{ id: 'sardinha-de-ceramica', qtd }], ...CTT }).erro, { chave: 'qtd', linha: 0, id: 'sardinha-de-ceramica' }, String(qtd));
  }
  assert.equal(contas(CATALOGO, { linhas: [{ id: 'sardinha-de-ceramica', qtd: 99 }], ...CTT }).erro, null);
  const juntas = contas(CATALOGO, { linhas: [{ id: 'sardinha-de-ceramica', qtd: 2 }, { id: 'mel-do-algarve~100g', qtd: 1 }, { id: 'sardinha-de-ceramica', qtd: 3 }], ...CTT });
  assert.deepEqual(juntas.linhas.map((l) => [l.id, l.qtd, l.total_cents]), [['sardinha-de-ceramica', 5, 2500], ['mel-do-algarve~100g', 1, 500]]);
  assert.equal(juntas.peso, 5 * 120 + 160);
  assert.deepEqual(contas(CATALOGO, { linhas: [{ id: 'sardinha-de-ceramica', qtd: 60 }, { id: 'sardinha-de-ceramica', qtd: 40 }], ...CTT }).erro, { chave: 'qtd', linha: 1, id: 'sardinha-de-ceramica' });
  assert.equal(contas(CATALOGO, { linhas: [], ...CTT }).erro.chave, 'cesto-vazio');
  assert.equal(contas(CATALOGO, { ...CTT }).erro.chave, 'cesto-vazio');
  const cinquenta = Array.from({ length: 50 }, () => ({ id: 'sardinha-de-ceramica', qtd: 1 }));
  assert.equal(contas(CATALOGO, { linhas: cinquenta, ...CTT }).erro, null);
  assert.equal(contas(CATALOGO, { linhas: [...cinquenta, { id: 'sardinha-de-ceramica', qtd: 1 }], ...CTT }).erro.chave, 'linhas');
  // Um preço estragado no catálogo não se vende (nunca a 0 €).
  const estragado = comPeca(0, 100);
  assert.equal(contas(estragado, { linhas: [{ id: 'peca', qtd: 1 }], ...CTT }).erro.chave, 'variante');
});

test('as linhas levam o nome na língua pedida (português por omissão)', () => {
  const linhas = [{ id: 'cha-em-lata~30g+pastel-de-nata', qtd: 2 }];
  const pt = contas(CATALOGO, { linhas, ...CTT });
  assert.deepEqual(pt.linhas, [{ id: 'cha-em-lata~30g+pastel-de-nata', nome: 'Chá em lata (30 g, Pastel de nata)', qtd: 2, unitario_cents: 650, total_cents: 1300, peso: 90 }]);
  assert.equal(contas(CATALOGO, { linhas, ...CTT, lingua: 'en' }).linhas[0].nome, 'Tea in a tin (30 g, Custard tart)');
  const semIngles = copia();
  delete semIngles.produtos['cha-em-lata~30g+pastel-de-nata'].nome.en;
  assert.equal(contas(semIngles, { linhas, ...CTT, lingua: 'en' }).linhas[0].nome, 'Chá em lata (30 g, Pastel de nata)');
});

test('os portes à parte, o nome da linha dos portes e o que falta para os grátis', () => {
  assert.deepEqual(portesDe(CATALOGO, { entrega: 'loja' }), { estado: 'loja', cents: 0, zona: 'loja' });
  assert.equal(portesDe(CATALOGO, { ...CTT, subtotal_cents: 100, peso: 100 }).cents, 500);
  assert.equal(nomeDosPortes('pt'), 'Portes (CTT)');
  assert.equal(nomeDosPortes('ilhas', 'en'), 'Shipping (CTT)');
  assert.equal(nomeDosPortes('ue'), 'Portes (União Europeia)');
  assert.equal(nomeDosPortes('ue', 'en'), 'Shipping (European Union)');
  assert.equal(faltamParaGratis(CATALOGO, 4999), 1);
  assert.equal(faltamParaGratis(CATALOGO, 6000), 0);
});

test('as frases nas duas línguas', () => {
  for (const [chave, [pt, en]] of Object.entries(FRASES)) {
    assert.equal(erro(chave, 'pt'), pt.replace(/\{(\w+)\}/g, '{$1}'), chave);
    assert.ok(pt && en && pt !== en, chave);
    assert.doesNotMatch(pt, /\b(você está|vocês|tela|cadastr|celular|arquivo|equipe|ônibus|registro)\b/i, `${chave}: português do Brasil`);
    assert.doesNotMatch(en, /\b(color|center|favorite|zip code|cell phone)\b/i, `${chave}: inglês americano`);
  }
  assert.equal(erro('sem-peso', 'en'), FRASES['sem-peso'][1]);
  assert.equal(erro('sem-peso', 'fr'), FRASES['sem-peso'][0]);
  assert.equal(erro('precos'), 'Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».');
  assert.equal(erro('revenda-minimo', 'pt', { nome: 'Brincos grandes', minimo: 12 }), 'A peça «Brincos grandes» pede pelo menos 12 unidades (ou 0).');
  assert.equal(erro('revenda-minimo', 'en', { nome: 'Large earrings', minimo: 12 }), '“Large earrings” needs at least 12 units (or 0).');
  assert.match(erro('nao-existe'), /correu mal/);
  assert.match(erro('nao-existe', 'en'), /went wrong/);
  assert.match(erro('__proto__'), /correu mal/);
});

test('o NIF, o telemóvel e o email', () => {
  assert.ok(nifValido('123456789'));
  assert.ok(nifValido('123 456 789'));
  assert.ok(!nifValido('123456780'));
  assert.ok(!nifValido('023456789'));
  assert.ok(!nifValido('12345678'));
  assert.ok(telefoneValido('+351 912 345 678'));
  assert.ok(telefoneValido('912345678'));
  assert.ok(!telefoneValido('91234567'));
  assert.ok(!telefoneValido('912-345-678'));
  assert.ok(!telefoneValido('+1234567890123456'));
  assert.ok(emailValido('cliente@exemplo.pt'));
  assert.ok(!emailValido('cliente@exemplo'));
  assert.ok(!emailValido(`${'a'.repeat(160)}@exemplo.pt`));
});
