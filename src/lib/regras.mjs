/* AS CONTAS DA ENCOMENDA, iguais no site e no Worker das encomendas (docs/ENCOMENDAS.md, §2): os limites do cesto, a
 * zona de entrega, o peso, os portes (pelo peso; grátis a partir de 50 € em Portugal; levantar numa loja é grátis) e as
 * frases de erro nas duas línguas.
 *
 * Um módulo ES sem dependências e sem nada do Node: o build copia-o para assets/js/regras.mjs (o site.js importa-o) e o
 * wrangler junta-o no pacote do Worker (worker/encomendas importa-o daqui, nunca o copia). Os preços andam em cêntimos
 * inteiros e os pesos em gramas inteiras. Nada aqui lança erros: o que está mal volta como `erro`. */

export const LIMITES = Object.freeze({ linhas: 50, qtd: 99 });

/* As entregas que o Worker aceita: pelos CTT (Portugal, continental e ilhas), para outro país da União Europeia, ou
   levantar numa das lojas. */
export const ENTREGAS = Object.freeze(['ctt', 'ue', 'loja']);

/* Os estados dos portes em que não se paga online (o site diz porquê e mostra o WhatsApp; o Worker recusa com 400). */
export const PORTES_SEM_PAGAMENTO = Object.freeze(['sem-peso', 'acima', 'sem-zona']);

const tem = (o, k) => o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k);
const linguaDe = (lingua) => (lingua === 'en' ? 'en' : 'pt');

/* O nome na língua, ou em português se faltar o inglês. */
export function nomeNa(nome, lingua = 'pt') {
  if (typeof nome === 'string') return nome;
  if (!nome || typeof nome !== 'object') return '';
  const l = linguaDe(lingua);
  return (typeof nome[l] === 'string' && nome[l].trim()) || (typeof nome.pt === 'string' ? nome.pt : '');
}

/* ---------------------------------------------------------------- o código postal e o país */

/* O código postal português como os CTT o escrevem: aceita 2735000, 2735 000 e 2735-000 (também com o traço tipográfico)
   e devolve '2735-000'; outra coisa → null. */
export function codigoPostalPt(texto) {
  if (typeof texto !== 'string' && typeof texto !== 'number') return null;
  const m = /^(\d{4})\s*[-‐-―−]?\s*(\d{3})$/.exec(String(texto).trim());
  return m ? `${m[1]}-${m[2]}` : null;
}

/* O código postal de outro país da UE: até 12 caracteres, só letras, algarismos, espaços e hífenes (sem os juntar). */
export function codigoPostalUe(texto) {
  if (typeof texto !== 'string' && typeof texto !== 'number') return null;
  const s = String(texto).trim().replace(/\s+/g, ' ').toUpperCase();
  return s && s.length <= 12 && /^[A-Z0-9][A-Z0-9 -]*$/.test(s) ? s : null;
}

/* O código do país (ISO 3166 alfa-2) em maiúsculas, ou ''. */
export function codigoDoPais(pais) {
  const s = typeof pais === 'string' ? pais.trim().toUpperCase() : '';
  return /^[A-Z]{2}$/.test(s) ? s : '';
}

/* A zona de entrega: 'loja', 'pt' (continente, 1000–8999), 'ilhas' (Açores e Madeira, 9000–9999), 'ue' (um país de
   `entrega.paises` do catálogo, que não tem Portugal) ou null. O catálogo só faz falta para a 'ue'. */
export function zonaDe({ entrega, pais, codigoPostal } = {}, catalogo = null) {
  if (entrega === 'loja') return 'loja';
  if (entrega === 'ctt') {
    const cp = codigoPostalPt(codigoPostal);
    const n = cp ? Number(cp.slice(0, 4)) : 0;
    if (n >= 1000 && n <= 8999) return 'pt';
    if (n >= 9000 && n <= 9999) return 'ilhas';
    return null;
  }
  if (entrega === 'ue') {
    const p = codigoDoPais(pais);
    return p && p !== 'PT' && tem(catalogo?.entrega?.paises, p) ? 'ue' : null;
  }
  return null;
}

/* ---------------------------------------------------------------- os portes */

const inteiroPositivo = (n) => Number.isInteger(n) && n > 0;

/* Os portes de uma encomenda já somada: `peso` em gramas (null se alguma peça não tem peso).
   → { estado, cents, zona, … }, com `estado`:
     'loja' (0) · 'gratis' (0: `gratis_zonas` com o subtotal ≥ `gratis_cents`, antes do peso) · 'ok' (o preço do primeiro
     escalão com `ate` ≥ peso; leva `escalao`) · 'sem-peso' · 'acima' (leva `maximo`) · 'sem-zona'; nos três últimos
     `cents` é null e não se paga online. */
export function portesDe(catalogo, { entrega, pais, codigoPostal, subtotal_cents = 0, peso = null } = {}) {
  const e = catalogo?.entrega && typeof catalogo.entrega === 'object' ? catalogo.entrega : {};
  const zona = zonaDe({ entrega, pais, codigoPostal }, catalogo);
  if (zona === 'loja') return { estado: 'loja', cents: 0, zona };
  if (!zona) return { estado: 'sem-zona', cents: null, zona: null };
  const gratis = Array.isArray(e.gratis_zonas) && e.gratis_zonas.includes(zona) && inteiroPositivo(e.gratis_cents);
  if (gratis && subtotal_cents >= e.gratis_cents) return { estado: 'gratis', cents: 0, zona };
  const z = Array.isArray(e.zonas) ? e.zonas.find((x) => x && x.id === zona) : null;
  const escaloes = (Array.isArray(z?.escaloes) ? z.escaloes : [])
    .filter((x) => x && inteiroPositivo(x.ate) && Number.isInteger(x.preco_cents) && x.preco_cents >= 0)
    .sort((a, b) => a.ate - b.ate);
  if (!escaloes.length) return { estado: 'sem-zona', cents: null, zona };
  if (!Number.isInteger(peso)) return { estado: 'sem-peso', cents: null, zona };
  const escalao = escaloes.find((x) => peso <= x.ate);
  if (!escalao) return { estado: 'acima', cents: null, zona, maximo: escaloes[escaloes.length - 1].ate };
  return { estado: 'ok', cents: escalao.preco_cents, zona, escalao: escalao.ate };
}

/* Quanto falta para os portes grátis (cêntimos; 0 se já há), para o cesto dizer «Faltam …». */
export function faltamParaGratis(catalogo, subtotal_cents) {
  const g = catalogo?.entrega?.gratis_cents;
  return inteiroPositivo(g) ? Math.max(0, g - (Number.isInteger(subtotal_cents) ? subtotal_cents : 0)) : null;
}

/* O nome da linha dos portes na página da Stripe e nos emails. */
export function nomeDosPortes(zona, lingua = 'pt') {
  const en = linguaDe(lingua) === 'en';
  if (zona === 'ue') return en ? 'Shipping (European Union)' : 'Portes (União Europeia)';
  return en ? 'Shipping (CTT)' : 'Portes (CTT)';
}

/* ---------------------------------------------------------------- as contas */

const falha = (chave, extra = {}) => ({ erro: { chave, ...extra }, linhas: [], subtotal_cents: 0, peso: null, portes: null, total_cents: null });

/* As contas do cesto: `linhas` = [{ id, qtd }] (o mesmo id duas vezes soma-se), com a entrega escolhida. Os nomes vêm na
   `lingua` (o Worker grava-os em português).
   → { erro: null, linhas: [{ id, nome, qtd, unitario_cents, total_cents, peso }], subtotal_cents, peso, portes,
       total_cents } — `peso` é null se alguma peça não tem peso, e `total_cents` é null quando os portes não se
       calculam (`portes.cents` null);
   → { erro: { chave, linha?, id? }, … } com `chave` 'cesto-vazio', 'linhas', 'variante' ou 'qtd' (`linha` a contar do
       0); a frase vem de `erro(chave, lingua)`. */
export function contas(catalogo, { linhas, entrega, pais, codigoPostal, lingua = 'pt' } = {}) {
  const produtos = catalogo?.produtos && typeof catalogo.produtos === 'object' ? catalogo.produtos : {};
  if (!Array.isArray(linhas) || !linhas.length) return falha('cesto-vazio');
  if (linhas.length > LIMITES.linhas) return falha('linhas');

  const juntas = new Map();
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i];
    const id = l && typeof l.id === 'string' ? l.id : '';
    const p = id && tem(produtos, id) ? produtos[id] : null;
    if (!p || typeof p !== 'object' || !inteiroPositivo(p.preco_cents)) return falha('variante', { linha: i, id });
    const qtd = l.qtd;
    if (!Number.isInteger(qtd) || qtd < 1 || qtd > LIMITES.qtd) return falha('qtd', { linha: i, id });
    const antes = juntas.get(id);
    if (antes && antes.qtd + qtd > LIMITES.qtd) return falha('qtd', { linha: i, id });
    if (antes) antes.qtd += qtd;
    else juntas.set(id, { id, p, qtd });
  }

  const contadas = [...juntas.values()].map(({ id, p, qtd }) => ({
    id,
    nome: nomeNa(p.nome, lingua) || id,
    qtd,
    unitario_cents: p.preco_cents,
    total_cents: p.preco_cents * qtd,
    peso: inteiroPositivo(p.peso) ? p.peso : null,
  }));
  const subtotal = contadas.reduce((s, l) => s + l.total_cents, 0);
  const embalagem = Number.isInteger(catalogo?.entrega?.embalagem) && catalogo.entrega.embalagem > 0 ? catalogo.entrega.embalagem : 0;
  const peso = contadas.some((l) => l.peso === null) ? null : contadas.reduce((s, l) => s + l.peso * l.qtd, 0) + embalagem;
  const portes = portesDe(catalogo, { entrega, pais, codigoPostal, subtotal_cents: subtotal, peso });
  return {
    erro: null,
    linhas: contadas,
    subtotal_cents: subtotal,
    peso,
    portes,
    total_cents: portes.cents === null ? null : subtotal + portes.cents,
  };
}

/* ---------------------------------------------------------------- os dados do cliente */

export const MAX = Object.freeze({ nome: 120, email: 160, morada: 200, localidade: 80, notas: 1000 });

export const RE_EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
export const emailValido = (v) => typeof v === 'string' && v.length <= MAX.email && RE_EMAIL.test(v);

/* O NIF português: 9 algarismos, o primeiro de 1 a 9, e o último é o de controlo (módulo 11). */
export function nifValido(nif) {
  const s = String(nif ?? '').replace(/\s/g, '');
  if (!/^[1-9][0-9]{8}$/.test(s)) return false;
  let soma = 0;
  for (let i = 0; i < 8; i++) soma += Number(s[i]) * (9 - i);
  const resto = soma % 11;
  return (resto < 2 ? 0 : 11 - resto) === Number(s[8]);
}

/* De 9 a 15 algarismos, e só algarismos, «+» e espaços. */
export function telefoneValido(t) {
  const s = String(t ?? '');
  const d = s.replace(/\D/g, '');
  return /^[+\d ]+$/.test(s) && d.length >= 9 && d.length <= 15;
}

/* ---------------------------------------------------------------- as frases */

/* As recusas, em português de Portugal («você») e em inglês britânico. {nome} e {minimo} enchem-se com `dados`. */
export const FRASES = Object.freeze({
  'cesto-vazio': ['O cesto está vazio.', 'Your bag is empty.'],
  linhas: [`O cesto tem peças a mais: no máximo ${LIMITES.linhas} linhas.`, `Your bag has too many items: ${LIMITES.linhas} lines at most.`],
  variante: ['Uma das peças do cesto já não está à venda. Tire-a do cesto e tente outra vez.', 'One of the pieces in your bag is no longer for sale. Remove it and try again.'],
  qtd: [`A quantidade de cada peça vai de 1 a ${LIMITES.qtd}.`, `Each piece can have a quantity from 1 to ${LIMITES.qtd}.`],
  'sem-peso': ['Ainda não temos o peso de uma das peças para calcular os portes. Fale connosco pelo WhatsApp ou escolha levantar numa loja.', "We don't have the weight of one of the pieces yet, so we can't work out the delivery. Talk to us on WhatsApp or choose to collect in a shop."],
  acima: ['A encomenda passa do peso que enviamos pelo site. Fale connosco pelo WhatsApp e combinamos o envio.', "This order is heavier than what we can send through the website. Talk to us on WhatsApp and we'll arrange the delivery."],
  'sem-zona': ['Pelo site não enviamos para esta morada. Fale connosco pelo WhatsApp.', "We can't send to this address through the website. Talk to us on WhatsApp."],
  precos: ['Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».', 'Prices have changed in the meantime. Check the total and press “Order and pay” again.'],
  esgotado: ['«{nome}» esgotou entretanto. Tire essa peça do cesto para continuar.', '“{nome}” has just sold out. Remove it from your bag to continue.'],
  poucas: ['De «{nome}» só há {n}. Mude a quantidade para continuar.', 'Only {n} left of “{nome}”. Change the quantity to continue.'],
  pedido: ['O pedido chegou incompleto. Recarregue a página e tente outra vez.', 'Something was missing from the request. Reload the page and try again.'],
  entrega: ['Escolha como quer receber a encomenda.', "Choose how you'd like to receive your order."],
  loja: ['Escolha a loja onde quer levantar a encomenda.', "Choose the shop where you'll collect your order."],
  pagamento: ['Escolha como quer pagar.', "Choose how you'd like to pay."],
  nome: [`Escreva o seu nome (até ${MAX.nome} caracteres).`, `Enter your name (up to ${MAX.nome} characters).`],
  email: ['Escreva um email como nome@exemplo.pt.', 'Enter an email address such as name@example.com.'],
  telefone: ['Escreva o telemóvel, com 9 a 15 algarismos.', 'Enter your phone number, with 9 to 15 digits.'],
  nif: ['O NIF não está certo. Confirme-o ou deixe-o em branco.', "The tax number (NIF) isn't right. Check it or leave it blank."],
  morada: [`Escreva a morada (até ${MAX.morada} caracteres).`, `Enter your address (up to ${MAX.morada} characters).`],
  codigoPostal: ['Escreva o código postal como 2735-000.', 'Enter the postcode as 2735-000.'],
  'codigoPostal-ue': ['Escreva o código postal (até 12 letras e algarismos).', 'Enter the postcode (up to 12 letters and digits).'],
  localidade: [`Escreva a localidade (até ${MAX.localidade} caracteres).`, `Enter your town or city (up to ${MAX.localidade} characters).`],
  pais: ['Escolha o país da entrega.', 'Choose the delivery country.'],
  'sem-stripe': ['O pagamento no site ainda não está ligado.', "Payment on the website isn't switched on yet."],
  catalogo: ['A loja está a ser atualizada. Tente outra vez daqui a um minuto.', 'The shop is being updated. Please try again in a minute.'],
  stripe: ['Não foi possível abrir o pagamento. Tente outra vez daqui a pouco.', "We couldn't open the payment page. Please try again shortly."],
  registo: ['Não foi possível registar a encomenda agora. Tente outra vez daqui a pouco.', "We couldn't save your order just now. Please try again shortly."],
  'nao-encontrada': ['Encomenda não encontrada.', 'Order not found.'],
  travao: ['Muitas tentativas seguidas. Espere um minuto e tente outra vez.', 'Too many attempts in a row. Wait a minute and try again.'],
  'revenda-desligada': ['A revenda ainda não está ligada.', "Wholesale isn't switched on yet."],
  'revenda-codigo': ['O código está errado ou já não vale. Peça outro.', 'The code is wrong or no longer valid. Ask for a new one.'],
  'revenda-sessao': ['A sua entrada na revenda acabou. Entre outra vez com o seu email.', 'Your wholesale sign-in has ended. Sign in again with your email.'],
  'revenda-peca': ['Uma das peças da revenda já não existe. Recarregue a página.', 'One of the wholesale pieces no longer exists. Reload the page.'],
  'revenda-minimo': ['A peça «{nome}» pede pelo menos {minimo} unidades (ou 0).', '“{nome}” needs at least {minimo} units (or 0).'],
  'revenda-qtd': ['A quantidade de cada peça vai até 999.', 'Each quantity can go up to 999.'],
  'revenda-vazio': ['Escolha pelo menos uma peça.', 'Choose at least one piece.'],
  'revenda-notas': [`As notas têm no máximo ${MAX.notas} caracteres.`, `Notes can have up to ${MAX.notas} characters.`],
});

const GERAL = ['Alguma coisa correu mal. Tente outra vez daqui a pouco.', 'Something went wrong. Please try again shortly.'];

/* A frase de uma recusa na língua ('en' → inglês; outra → português). */
export function erro(chave, lingua = 'pt', dados = {}) {
  const par = tem(FRASES, chave) ? FRASES[chave] : GERAL;
  const frase = par[linguaDe(lingua) === 'en' ? 1 : 0];
  return frase.replace(/\{(\w+)\}/g, (_, k) => (tem(dados, k) ? String(dados[k]) : `{${k}}`));
}
