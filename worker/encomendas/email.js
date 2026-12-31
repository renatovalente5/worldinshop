/* OS EMAILS DAS ENCOMENDAS E DA REVENDA (docs/ENCOMENDAS.md, §7 e §8), pela Cloudflare (o binding EMAIL).
 *
 * Texto E HTML com os mesmos factos, curtos. Ao cliente, na língua da encomenda: em português de Portugal, por «nós» e
 * «você»; em inglês britânico, por «we» e «you». Dizem só a encomenda: as peças, os portes, o total, a entrega (a morada,
 * ou a loja onde levantar) e o prazo; a livre resolução numa frase, sem nunca empurrar a desistência; uma ligação para
 * os Termos; «Vendido por …, NIF …» só quando os dados da empresa existem (antes de a loja pagar o site vêm a null).
 * Sem PDF. O NIF do cliente nunca vai nos emails ao cliente: só no da loja, que fatura.
 *
 * Os nomes das peças: o português é o gravado na encomenda; o inglês vem do catálogo do momento (`extras.catalogo`) e,
 * se a variante já lá não está, fica o português (encomenda.js, nomeDaLinha).
 *
 * Cada momento é uma entrada de AVISOS. Quem a chama é o webhook da Stripe (paga, porPagar, reembolsada,
 * reembolsoFalhou, pagaDepoisDeAnulada) e o painel (paga, pronta, enviada, anulada). O «falhou», o «expirou» e o
 * «entregue» não mandam nada. avisar() manda e devolve o que aconteceu a cada destinatário ({ em, cliente, loja }).
 *
 * À loja (STORE_EMAIL, ou o empresa.email do catálogo), sempre em português, só vai o que lhe pede alguma coisa: a
 * encomenda paga (fazer), o pagamento que chega a uma anulada (devolvê-lo), o reembolso feito, o que falhou (devolver o
 * dinheiro de outra forma) e o pedido de revenda.
 * NO ENSAIO (ENSAIO = "1") a loja é SÓ o STORE_EMAIL (a caixa de testes): nunca o email verdadeiro que o catálogo
 * publicado traz.
 *
 * ENDEREÇOS: o remetente é «World In Shop» <FROM_EMAIL>; ao cliente, o «Responder para» é a loja; à loja, o cliente.
 */

import { documento, tabelaArtigos, ficha, botao, caixaMultibanco, separador, bloco, h2, p, pequeno, ligacao, esc, linhas } from './email-html.js';
import { pedirAoObjecto } from './objecto.js';
import { primeiroNome, foiPaga, nomeDaLinha } from './encomenda.js';
import { horaDeLisboa } from './validar.js';
import { siteUrl, empresaDe, nomeDoPais, lojaDe as lojaDoCatalogo } from './catalogo.js';
import { nomeDosPortes } from '../../src/lib/regras.mjs';

export const MARCA = 'World In Shop';

/* As frases dos emails ao cliente, nas duas línguas. */
const T = {
  pt: {
    ola: (n) => (n ? `Olá ${n},` : 'Olá,'),
    encomenda: 'Encomenda',
    contacto: 'Qualquer dúvida, responda a este email.',
    ver: 'Ver a encomenda',
    pecas: 'PEÇAS',
    portes: 'Portes',
    naLoja: 'Levantar na loja',
    gratis: 'Grátis',
    total: 'Total',
    entrega: 'Entrega',
    prazo: (x) => `Enviamos em ${x}.`,
    correio: (m) => `Enviamos para: ${m}.`,
    levantar: (l) => `Levanta na ${l}. Avisamos quando estiver pronta.`,
    desistir: 'Tem 14 dias, a contar da entrega, para desistir da compra.',
    termos: 'As condições da compra estão nos Termos',
    vendido: (e) => `Vendido por ${e.nome}${e.nif ? `, NIF ${e.nif}` : ''}.`,
    pagarMb: 'PAGAR POR MULTIBANCO',
    entidade: 'Entidade', referencia: 'Referência', valor: 'Valor', valida: 'Válida até',
    rodape: (d) => `Recebeu este email porque fez uma encomenda em ${d}. É sobre a sua encomenda, não é publicidade.`,
    paga: { assunto: (id) => `Encomenda paga — ${id}`, titulo: 'Encomenda paga', frase: 'Recebemos o seu pagamento. Obrigado pela sua encomenda!' },
    porPagar: { assunto: (id) => `Falta pagar: referência Multibanco da encomenda ${id}`, titulo: 'Falta pagar', frase: 'Para concluir a encomenda, pague a referência Multibanco abaixo. Quando o pagamento entrar, enviamos-lhe um email.' },
    enviada: { assunto: (id) => `A sua encomenda ${id} foi enviada`, titulo: 'Encomenda enviada', frase: (m) => (m ? `Enviámos a sua encomenda para ${m}.` : 'Enviámos a sua encomenda.') },
    pronta: { assunto: (id) => `A sua encomenda ${id} está pronta para levantar`, titulo: 'Pronta para levantar', frase: (l) => `A sua encomenda está pronta para levantar na ${l}. Confirme o horário no Google antes de vir.` },
    anulada: { assunto: (id) => `A sua encomenda ${id} foi anulada`, titulo: 'Encomenda anulada', frase: 'A sua encomenda foi anulada.', devolvemos: ' Como já estava paga, devolvemos-lhe o valor e enviamos-lhe um email quando estiver feito.' },
    reembolsada: { assunto: (id) => `Reembolso feito — encomenda ${id}`, titulo: 'Reembolso feito', frase: (v) => `Devolvemos ${v} ao meio de pagamento que usou. O banco pode demorar alguns dias a mostrá-lo.` },
  },
  en: {
    ola: (n) => (n ? `Hello ${n},` : 'Hello,'),
    encomenda: 'Order',
    contacto: 'Any questions? Just reply to this email.',
    ver: 'View your order',
    pecas: 'ITEMS',
    portes: 'Shipping',
    naLoja: 'Collect in shop',
    gratis: 'Free',
    total: 'Total',
    entrega: 'Delivery',
    prazo: (x) => `We ship in ${x}.`,
    correio: (m) => `We'll send it to: ${m}.`,
    levantar: (l) => `Collect it at ${l}. We'll let you know when it's ready.`,
    desistir: 'You have 14 days from delivery to cancel your purchase.',
    termos: 'The conditions of sale are in our Terms',
    vendido: (e) => `Sold by ${e.nome}${e.nif ? `, NIF ${e.nif}` : ''}.`,
    pagarMb: 'PAY BY MULTIBANCO',
    entidade: 'Entity', referencia: 'Reference', valor: 'Amount', valida: 'Valid until',
    rodape: (d) => `You're receiving this email because you placed an order at ${d}. It's about your order, not advertising.`,
    paga: { assunto: (id) => `Order paid — ${id}`, titulo: 'Order paid', frase: "We've received your payment. Thank you for your order!" },
    porPagar: { assunto: (id) => `Payment due: Multibanco reference for order ${id}`, titulo: 'Payment due', frase: "To complete your order, pay the Multibanco reference below. We'll email you once the payment comes through." },
    enviada: { assunto: (id) => `Your order ${id} has been sent`, titulo: 'Order sent', frase: (m) => (m ? `We've sent your order to ${m}.` : "We've sent your order.") },
    pronta: { assunto: (id) => `Your order ${id} is ready to collect`, titulo: 'Ready to collect', frase: (l) => `Your order is ready to collect at ${l}. Please check the opening hours on Google before you come.` },
    anulada: { assunto: (id) => `Your order ${id} has been cancelled`, titulo: 'Order cancelled', frase: 'Your order has been cancelled.', devolvemos: " As it was already paid, we'll refund you and email you when it's done." },
    reembolsada: { assunto: (id) => `Refund made — order ${id}`, titulo: 'Refund made', frase: (v) => `We've refunded ${v} to the payment method you used. Your bank may take a few days to show it.` },
  },
};
const linguaDe = (enc) => (enc && enc.lingua === 'en' ? 'en' : 'pt');

/* Os euros como se escrevem: «14,90 €» em português, «€14.90» em inglês. */
export const eur = (c, lingua = 'pt') => (!Number.isFinite(c) ? '—' : lingua === 'en' ? `€${(c / 100).toFixed(2)}` : `${(c / 100).toFixed(2).replace('.', ',')} €`);

/* As datas na hora de Lisboa, sem o Intl (validar.js diz porquê). */
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function dataPT(iso, lingua = 'pt') {
  const d = horaDeLisboa(new Date(iso));
  if (Number.isNaN(d.getTime())) return '';
  return lingua === 'en'
    ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
    : `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}
/* «13/12/2026»; aceita o texto ISO ou os segundos desde 1970. */
export function dataCurta(quando) {
  const d = horaDeLisboa(new Date(typeof quando === 'number' ? quando * 1000 : quando));
  if (Number.isNaN(d.getTime())) return '';
  const dois = (n) => String(n).padStart(2, '0');
  return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

const logoDe = (env) => env.LOGO_URL || `${siteUrl(env)}/assets/marca/logo-email.png`;
const dominioDe = (env) => siteUrl(env).replace(/^https?:\/\//, '');

/* A caixa da loja: o STORE_EMAIL, ou o empresa.email (guardado na encomenda, ou do catálogo). No ensaio, SÓ o
   STORE_EMAIL (a caixa de testes, um segredo): sem ele, nenhum email à loja, e nunca a caixa verdadeira que o catálogo
   publicado traz. */
export const caixaDaLoja = (env, enc, catalogo = null) => {
  const propria = String(env.STORE_EMAIL || '').trim();
  if (String(env.ENSAIO || '').trim() === '1') return propria;
  return propria || String((enc && enc.empresa && enc.empresa.email) || empresaDe(catalogo).email || '').trim();
};
export const remetenteDe = (env) => ({ email: String(env.FROM_EMAIL || '').trim(), name: MARCA });

const METODOS = Object.freeze({ card: 'cartão', mb_way: 'MB WAY', multibanco: 'Multibanco', paypal: 'PayPal' });
const METODO_DO_PEDIDO = Object.freeze({ cartao: 'card', mbway: 'mb_way', multibanco: 'multibanco', paypal: 'paypal' });
/* O meio de pagamento: o da Stripe (stripe.metodo, §5) e, sem ele, o do pedido. */
const metodoPT = (enc) => METODOS[(enc.stripe || {}).metodo] || METODOS[METODO_DO_PEDIDO[enc.pagamento]] || '—';

/* ---------------------------------------------------------------- as peças comuns */

/* Os portes: «Portes (CTT)», «Portes (União Europeia)» ou, a quem levanta, «Levantar na loja»; 0 € é «Grátis». */
const totais = (enc, lingua) => ({
  portes: {
    rotulo: enc.entrega === 'loja' ? T[lingua].naLoja : enc.zona ? nomeDosPortes(enc.zona, lingua) : T[lingua].portes,
    valor: enc.portes_cents ? eur(enc.portes_cents, lingua) : T[lingua].gratis,
  },
  total: eur(enc.total_cents, lingua),
  rotuloTotal: T[lingua].total,
});

const nomesDe = (enc, lingua, catalogo) => (enc.linhas || []).map((l) => nomeDaLinha(l, lingua, catalogo));

function artigosTexto(enc, lingua, catalogo) {
  const { portes, total } = totais(enc, lingua);
  const nomes = nomesDe(enc, lingua, catalogo);
  const ls = (enc.linhas || []).map((l, i) => `  ${l.qtd} × ${nomes[i]} — ${eur(l.total_cents, lingua)}`);
  return [T[lingua].pecas, ...ls, `  ${portes.rotulo}: ${portes.valor}`, `  ${T[lingua].total}: ${total}`];
}

/* A morada do cliente numa linha (com o país, fora de Portugal). */
export const moradaDe = (c, catalogo = null, lingua = 'pt') => {
  const pais = c.pais && c.pais !== 'PT' ? nomeDoPais(catalogo, c.pais, lingua) : '';
  return [c.morada, [c.codigoPostal, c.localidade].filter(Boolean).join(' '), pais].filter(Boolean).join(', ');
};

/* A loja onde se levanta: o nome e a morada gravados na encomenda; sem eles, os do catálogo; sem nada, o id. */
const sitioDe = (enc, catalogo) => enc.levantar || lojaDoCatalogo(catalogo, enc.loja) || { nome: enc.loja ? `${MARCA} ${String(enc.loja).toUpperCase()}` : MARCA, morada: '' };
/* Numa linha: «World In Shop I, Rua 5 de Outubro, 71, 8200-109 Albufeira». */
export const sitioDeLevantar = (enc, catalogo = null) => { const s = sitioDe(enc, catalogo); return [s.nome, s.morada].filter(Boolean).join(', '); };

/* Quem vende, só quando os dados existem. */
const vendidoPor = (enc, lingua) => ((enc.empresa || {}).nome ? T[lingua].vendido(enc.empresa) : '');

/* A referência Multibanco para mostrar: «123 456 789». */
const referenciaDe = (r) => { const d = String(r ?? '').replace(/\s/g, ''); return /^\d{9}$/.test(d) ? d.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : String(r ?? ''); };
/* Até quando a referência vale: `validade` (segundos desde 1970, como a Stripe a dá e o §4 a mostra). */
const validadeDe = (mb) => { const q = mb.expira_em ?? mb.validade; return q ? dataCurta(q) : ''; };
const camposMultibanco = (mb, totalCents, lingua = 'pt') => (mb && mb.entidade && mb.referencia ? [
  [T[lingua].entidade, String(mb.entidade), true],
  [T[lingua].referencia, referenciaDe(mb.referencia), true],
  [T[lingua].valor, eur(totalCents, lingua)],
  ...(validadeDe(mb) ? [[T[lingua].valida, validadeDe(mb)]] : []),
] : null);

const ligacaoDaEncomenda = (env, enc) => {
  if (!enc.chave) return null;
  const caminho = linguaDe(enc) === 'en' ? '/en/checkout/thank-you/' : '/encomenda/obrigado/';
  return `${siteUrl(env)}${caminho}?e=${encodeURIComponent(enc.encomenda)}&c=${encodeURIComponent(enc.chave)}`;
};
const termosDe = (env, enc) => `${siteUrl(env)}${linguaDe(enc) === 'en' ? '/en/terms/' : '/termos/'}`;

/* ---------------------------------------------------------------- o email ao cliente */

function emailCliente(env, enc, { assunto, titulo, frase, nota = '', completo = false, multibanco = null, catalogo = null }) {
  const lingua = linguaDe(enc);
  const t = T[lingua];
  const ola = t.ola(primeiroNome((enc.cliente || {}).nome));
  const subtitulo = `${t.encomenda} ${enc.encomenda} · ${dataPT(enc.criada_em, lingua)}`;
  const ver = ligacaoDaEncomenda(env, enc);
  let entrega = '';
  let prazo = '';
  if (completo) {
    entrega = enc.entrega === 'loja' ? t.levantar(sitioDeLevantar(enc, catalogo)) : t.correio(moradaDe(enc.cliente || {}, catalogo, lingua));
    const x = enc.entrega === 'loja' || !enc.prazo ? '' : (enc.prazo[lingua] || enc.prazo.pt || '');
    prazo = x ? t.prazo(x) : '';
  }
  const termos = termosDe(env, enc);
  const condicoes = completo ? [t.desistir, vendidoPor(enc, lingua)].filter(Boolean) : [];
  const mb = multibanco ? camposMultibanco(multibanco, enc.total_cents, lingua) : null;
  const nomes = nomesDe(enc, lingua, catalogo);
  const texto = [
    ola,
    '',
    frase,
    ...(nota ? ['', nota] : []),
    '',
    ...artigosTexto(enc, lingua, catalogo),
    '',
    ...(entrega ? [t.entrega.toUpperCase(), `  ${entrega}`, ...(prazo ? [`  ${prazo}`] : []), ''] : []),
    ...(mb ? [t.pagarMb, ...mb.map(([k, v]) => `  ${k}: ${v}`), ''] : []),
    ...(ver ? [`${t.ver}: ${ver}`, ''] : []),
    ...(condicoes.length ? [...condicoes, `${t.termos}: ${termos}`, ''] : []),
    t.contacto,
    MARCA,
  ].join('\n');
  const corpo = [
    bloco(p(esc(ola)) + p(esc(frase), !nota) + (nota ? p(linhas(nota), true) : '')),
    tabelaArtigos(enc, totais(enc, lingua), { nomes, lingua }),
    entrega ? bloco(h2(t.entrega) + p(esc(entrega), !prazo) + (prazo ? p(esc(prazo), true) : '')) : '',
    mb ? caixaMultibanco(mb) : '',
    ver ? botao(ver, t.ver) : '',
    separador(),
    bloco(
      condicoes.map((x) => pequeno(esc(x))).join('')
        + (condicoes.length ? pequeno(`${esc(t.termos)}: ${ligacao(termos, termos.replace(/^https?:\/\//, ''))}`) : '')
        + pequeno(esc(t.contacto)) + pequeno(esc(MARCA), true),
      '14px 40px 0 40px',
    ),
  ].join('');
  const html = documento({ assunto, preheader: frase, titulo, subtitulo, corpo, logo: logoDe(env), marca: MARCA, rodape: t.rodape(dominioDe(env)), lingua });
  return { assunto, texto, html };
}

/* ---------------------------------------------------------------- o email à loja (sempre em português) */

const LINGUAS = Object.freeze({ pt: 'português', en: 'inglês' });

/* A entrega como a loja a lê: o envio e a morada, ou a loja onde o cliente levanta. */
function entregaParaLoja(enc, catalogo) {
  const c = enc.cliente || {};
  if (enc.entrega === 'loja') return [`Levanta na ${sitioDe(enc, catalogo).nome}`];
  const morada = moradaDe(c, catalogo, 'pt');
  const como = enc.entrega === 'ue' ? `Envio para ${nomeDoPais(catalogo, c.pais, 'pt')} (União Europeia)` : `Envio por CTT (${enc.zona === 'ilhas' ? 'Açores e Madeira' : 'continente'})`;
  return [como, ...(morada ? [morada] : []), ...(Number.isInteger(enc.peso) ? [`Peso: ${enc.peso} g`] : [])];
}

/* Tudo o que a loja precisa para fazer a encomenda: cada peça com a variante (no nome) e o id; a entrega com a morada
   ou a loja; o cliente com o nome, o telemóvel e o email (que se tocam), a morada, o NIF e a língua. Responder a este
   email responde ao cliente. */
function emailLoja(env, enc, { assunto, titulo, cabecalho, rodape = [], catalogo = null }) {
  const c = enc.cliente || {};
  const morada = enc.entrega === 'loja' ? '' : moradaDe(c, catalogo, 'pt');
  const tel = String(c.telefone || '').replace(/[^\d+]/g, '');
  const entregaLinhas = entregaParaLoja(enc, catalogo);
  const clientePares = [
    ['Nome', c.nome || '—'],
    ['Telemóvel', c.telefone || '—'],
    ['Email', c.email || '—'],
    ...(morada ? [['Morada', morada]] : []),
    ['NIF', c.nif || '(não indicado)'],
    ['Língua', LINGUAS[linguaDe(enc)]],
  ];
  const clienteHtml = clientePares.map(([k, v]) => [k,
    k === 'Telemóvel' && tel ? ligacao(`tel:${tel}`, v)
      : k === 'Email' && c.email ? ligacao(`mailto:${c.email}`, v)
        : esc(v)]);
  const ids = (enc.linhas || []).map((l) => [l.id]);
  const texto = [
    cabecalho,
    '',
    ...artigosTexto(enc, 'pt', null),
    '',
    'ENTREGA',
    ...entregaLinhas.map((x) => `  ${x}`),
    '',
    'CLIENTE',
    ...clientePares.map(([k, v]) => `  ${k}: ${v}`),
    ...(rodape.length ? ['', ...rodape] : []),
  ].join('\n');
  const corpo = [
    bloco(p(esc(cabecalho), true)),
    tabelaArtigos(enc, totais(enc, 'pt'), { detalhes: ids, producao: true }),
    bloco(h2('Entrega') + entregaLinhas.map((x, i) => p(esc(x), i === entregaLinhas.length - 1)).join('')),
    bloco(h2('Cliente'), '20px 40px 0 40px'),
    ficha(clienteHtml),
    rodape.length ? separador() : '',
    rodape.length ? bloco(rodape.map((x, i) => pequeno(esc(x), i === rodape.length - 1)).join(''), '14px 40px 0 40px') : '',
  ].join('');
  const html = documento({
    assunto, preheader: cabecalho, titulo, subtitulo: `Encomenda ${enc.encomenda} · ${dataPT(enc.criada_em)}`, corpo,
    logo: logoDe(env), marca: MARCA, rodape: 'Email automático da loja online. Responder a este email é responder ao cliente.',
  });
  return { assunto, texto, html };
}

/* ---------------------------------------------------------------- os momentos */

const pagamentoTexto = (enc) => `Pagamento: ${metodoPT(enc)} · Stripe: ${(enc.stripe || {}).payment_intent || '—'}`;

/* Um pagamento que chega a uma encomenda já anulada não se festeja com o cliente: a loja é que tem de o devolver. */
const pagaDepoisDeAnulada = (env, enc, { origem, catalogo } = {}) => ({
  cliente: null,
  loja: origem === 'stripe' ? emailLoja(env, enc, {
    assunto: `Pagamento numa encomenda anulada: ${enc.encomenda} — ${eur(enc.total_cents)}`,
    titulo: 'Pagamento numa encomenda anulada',
    cabecalho: `O pagamento da encomenda ${enc.encomenda} (${eur(enc.total_cents)}) entrou depois de a encomenda ser anulada. É preciso devolvê-lo: no painel, na encomenda, «Reembolsar».`,
    rodape: [pagamentoTexto(enc)],
    catalogo,
  }) : null,
});

const AVISOS = {
  paga: (env, enc, extras = {}) => {
    if (enc.estado === 'anulada') return pagaDepoisDeAnulada(env, enc, extras);
    if (enc.estado === 'reembolsada') return { cliente: null, loja: null };
    const t = T[linguaDe(enc)].paga;
    return {
      cliente: emailCliente(env, enc, { assunto: t.assunto(enc.encomenda), titulo: t.titulo, frase: t.frase, completo: true, catalogo: extras.catalogo }),
      // Pela Stripe, a loja tem de saber (fazer, faturar); pelo painel, foi ela que marcou.
      loja: extras.origem === 'stripe' ? emailLoja(env, enc, {
        assunto: `Nova encomenda paga ${enc.encomenda} — ${eur(enc.total_cents)}`,
        titulo: 'Nova encomenda paga',
        cabecalho: `Nova encomenda paga ${enc.encomenda} — ${eur(enc.total_cents)}.`,
        rodape: [pagamentoTexto(enc)],
        catalogo: extras.catalogo,
      }) : null,
    };
  },
  pagaDepoisDeAnulada,
  // A referência Multibanco: o pagamento ainda não entrou. Sem email à loja: ela sabe quando pagar.
  porPagar: (env, enc, extras = {}) => {
    const t = T[linguaDe(enc)].porPagar;
    const mb = (enc.stripe || {}).multibanco;
    return {
      // Sem entidade e referência não há nada a pagar: não se manda um email vazio (avisar() diz 'sem referência').
      cliente: !camposMultibanco(mb, enc.total_cents) ? null
        : emailCliente(env, enc, { assunto: t.assunto(enc.encomenda), titulo: t.titulo, frase: t.frase, multibanco: mb, catalogo: extras.catalogo }),
      loja: null,
    };
  },
  enviada: (env, enc, { nota, catalogo } = {}) => {
    const lingua = linguaDe(enc);
    const t = T[lingua].enviada;
    return {
      cliente: emailCliente(env, enc, { assunto: t.assunto(enc.encomenda), titulo: t.titulo, frase: t.frase(moradaDe(enc.cliente || {}, catalogo, lingua)), nota, catalogo }),
      loja: null,
    };
  },
  pronta: (env, enc, { nota, catalogo } = {}) => {
    const t = T[linguaDe(enc)].pronta;
    return {
      cliente: emailCliente(env, enc, { assunto: t.assunto(enc.encomenda), titulo: t.titulo, frase: t.frase(sitioDeLevantar(enc, catalogo)), nota, catalogo }),
      loja: null,
    };
  },
  anulada: (env, enc, { nota, catalogo } = {}) => {
    const t = T[linguaDe(enc)].anulada;
    // Uma que já estava paga pela Stripe: a pessoa fica a saber do dinheiro, mesmo sem nota. Uma marcada «paga» à mão
    // (sem pagamento da Stripe) não tem reembolso nem email de reembolso: não se promete.
    const devolve = foiPaga(enc) && (enc.stripe || {}).pago_em;
    return {
      cliente: emailCliente(env, enc, { assunto: t.assunto(enc.encomenda), titulo: t.titulo, frase: t.frase + (devolve ? t.devolvemos : ''), nota, catalogo }),
      loja: null,
    };
  },
  reembolsada: (env, enc, { catalogo } = {}) => {
    const lingua = linguaDe(enc);
    const t = T[lingua].reembolsada;
    const cents = (enc.stripe || {}).reembolsado_cents || enc.total_cents;
    return {
      cliente: emailCliente(env, enc, { assunto: t.assunto(enc.encomenda), titulo: t.titulo, frase: t.frase(eur(cents, lingua)), catalogo }),
      loja: emailLoja(env, enc, {
        assunto: `Reembolso feito: ${enc.encomenda} — ${eur(cents)}`,
        titulo: 'Reembolso feito',
        cabecalho: `A Stripe devolveu ${eur(cents)} da encomenda ${enc.encomenda} ao cliente.`,
        rodape: [pagamentoTexto(enc)],
        catalogo,
      }),
    };
  },
  // Só à loja, com o contacto do cliente: ele ouve-o dela, com o dinheiro devolvido de outra forma.
  reembolsoFalhou: (env, enc, { catalogo } = {}) => {
    const falhado = ((enc.stripe || {}).reembolsos_falhados || []).at(-1);
    const valor = eur(falhado ? falhado.valor_cents : enc.total_cents);
    return {
      cliente: null,
      loja: emailLoja(env, enc, {
        assunto: `O reembolso falhou: ${enc.encomenda} — ${valor}`,
        titulo: 'O reembolso falhou',
        cabecalho: `O reembolso de ${valor} da encomenda ${enc.encomenda} falhou, e o cliente não recebeu o dinheiro. É preciso devolvê-lo de outra forma, por exemplo por MB WAY.`,
        rodape: [pagamentoTexto(enc)],
        catalogo,
      }),
    };
  },
};

export const MOMENTOS = Object.freeze(Object.keys(AVISOS));

/* As mensagens de um momento, sem as mandar (os testes lêem-nas). */
export function mensagens(env, aviso, enc, extras = {}) {
  const f = Object.hasOwn(AVISOS, aviso) ? AVISOS[aviso] : null;
  return f ? f(env, enc, extras) : { cliente: null, loja: null };
}

/* ---------------------------------------------------------------- o envio */

/* O «Responder para» só vai quando é outro endereço: igual ao destinatário é a marca das burlas, e o filtro manda-o
   para o Spam. */
export const responderPara = (para, responderA) => {
  const r = String(responderA || '').trim();
  return r && r.toLowerCase() !== String(para || '').trim().toLowerCase() ? r : undefined;
};

/* Pela Cloudflare (Email Sending, o binding EMAIL). Sem ele, ou sem remetente, não se manda nada e a encomenda fica
   na mesma: 'sem chave' / 'sem remetente'. */
export async function enviar(env, { para, assunto, texto, html, responderA }) {
  if (!env.EMAIL || typeof env.EMAIL.send !== 'function') { console.log('email não enviado (sem o binding EMAIL):', assunto); return 'sem chave'; }
  const de = remetenteDe(env);
  if (!de.email) { console.error('email não enviado (sem FROM_EMAIL):', assunto); return 'sem remetente'; }
  try {
    await env.EMAIL.send({ from: de, to: para, subject: assunto, text: texto, html, replyTo: responderPara(para, responderA) });
    return 'enviado';
  } catch (e) {
    console.error('a Cloudflare recusou o email', e && e.code, assunto, e && e.message);
    return 'falhou';
  }
}

/* Manda os emails de um momento e diz o que aconteceu a cada um: 'enviado' | 'falhou' | 'sem chave' | 'sem remetente'
   | 'sem email' (o cliente) | 'sem referência' (o «Falta pagar» sem entidade ou referência) | 'sem destinatário' (a
   loja) | 'não se aplica' | a razão do travão (`extras.semCliente`). `extras.so` ({ cliente, loja }): num reenvio, só
   para os que falharam da outra vez. `extras.catalogo`: o catálogo do momento (os nomes em inglês). */
export async function avisar(env, aviso, enc, extras = {}) {
  const email = (enc.cliente || {}).email;
  const loja = caixaDaLoja(env, enc, extras.catalogo);
  const m = mensagens(env, aviso, enc, extras);
  const so = extras.so || null;
  const [cliente, paraLoja] = await Promise.all([
    (so && !so.cliente) ? 'não se aplica'
      : !m.cliente ? (aviso === 'porPagar' ? 'sem referência' : 'não se aplica')
        : !email ? 'sem email'
          : extras.semCliente ? String(extras.semCliente)
            : enviar(env, { para: email, ...m.cliente, responderA: loja || undefined }),
    (so && !so.loja) || !m.loja ? 'não se aplica'
      : !loja ? 'sem destinatário'
        : enviar(env, { para: loja, ...m.loja, responderA: email || undefined }),
  ]);
  return { em: new Date().toISOString(), cliente, loja: paraLoja };
}

export const falhou = (r) => Boolean(r) && (r.cliente === 'falhou' || r.loja === 'falhou');

/* O resultado de um reenvio junto ao do envio anterior: o que já tinha ido fica como estava. */
export function juntarAvisos(antes, depois) {
  if (!antes) return depois;
  return { em: depois.em, cliente: antes.cliente === 'falhou' ? depois.cliente : antes.cliente, loja: antes.loja === 'falhou' ? depois.loja : antes.loja };
}

/* O TRAVÃO DOS EMAILS «FALTA PAGAR». Qualquer pessoa pode encomendar com o email de outra, e o «Falta pagar» leva a
   essa pessoa o que quem encomendou escreveu. Por endereço, no máximo MAX_EMAILS_POR_PAGAR por dia; o «Encomenda paga»
   não tem travão (houve pagamento). Conta-se num objeto durável por endereço (o resumo SHA-256 do email, nunca o
   email); se o contador falhar, o email segue (antes um a mais do que uma referência por mandar). */
export const MAX_EMAILS_POR_PAGAR = 3;
export async function resumoDe(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export async function podeAvisarCliente(env, email) {
  const canonico = String(email || '').trim().toLowerCase();
  if (!canonico || !env.CONTADOR) return true;
  try {
    const { ok } = await pedirAoObjecto(env, 'CONTADOR', `email:${await resumoDe(canonico)}`, { max: MAX_EMAILS_POR_PAGAR });
    return ok !== false;
  } catch (e) {
    console.error('o contador dos emails falhou (o email segue):', e.message);
    return true;
  }
}

/* Devolve ao travão o aviso que se contou e afinal não saiu (sem ligação ao email, sem remetente, a Cloudflare a
   recusar): só o que se manda conta para os MAX_EMAILS_POR_PAGAR do dia. Nunca rebenta. */
export async function devolverAviso(env, email) {
  const canonico = String(email || '').trim().toLowerCase();
  if (!canonico || !env.CONTADOR) return;
  try {
    await pedirAoObjecto(env, 'CONTADOR', `email:${await resumoDe(canonico)}`, { menos: true });
  } catch (e) {
    console.error('o contador dos emails não devolveu o aviso:', e.message);
  }
}

/* ---------------------------------------------------------------- a revenda (§8) */

const R = {
  pt: {
    codigo: { assunto: (c) => `Código da revenda World In Shop: ${c}`, titulo: 'O seu código', frase: 'Use este código para entrar na revenda. Vale 15 minutos.', rotulo: 'Código', ignorar: 'Se não pediu este código, pode ignorar este email.' },
    copia: { assunto: (id) => `O seu pedido de revenda ${id}`, titulo: 'Pedido de revenda', frase: 'Recebemos o seu pedido. Respondemos por email para o confirmar e combinar o pagamento.' },
    pedido: 'Pedido', notas: 'NOTAS', estimado: 'Total estimado, sem IVA', rodape: (d) => `Recebeu este email porque usou a revenda em ${d}.`,
  },
  en: {
    codigo: { assunto: (c) => `World In Shop wholesale code: ${c}`, titulo: 'Your code', frase: "Use this code to sign in to wholesale. It's valid for 15 minutes.", rotulo: 'Code', ignorar: "If you didn't ask for this code, you can ignore this email." },
    copia: { assunto: (id) => `Your wholesale order ${id}`, titulo: 'Wholesale order', frase: "We've received your order. We'll reply by email to confirm it and arrange payment." },
    pedido: 'Order', notas: 'NOTES', estimado: 'Estimated total, excluding VAT', rodape: (d) => `You're receiving this email because you used wholesale at ${d}.`,
  },
};

/* O email com o código de entrada na revenda, na língua pedida. */
export function emailCodigoRevenda(env, { codigo, lingua = 'pt' }) {
  const l = lingua === 'en' ? 'en' : 'pt';
  const t = R[l].codigo;
  const assunto = t.assunto(codigo);
  const texto = [t.frase, '', `${t.rotulo}: ${codigo}`, '', t.ignorar, '', MARCA].join('\n');
  const corpo = [
    bloco(p(esc(t.frase), true)),
    caixaMultibanco([[t.rotulo, String(codigo), true]]),
    separador(),
    bloco(pequeno(esc(t.ignorar)) + pequeno(esc(MARCA), true), '14px 40px 0 40px'),
  ].join('');
  const html = documento({ assunto, preheader: t.frase, titulo: t.titulo, subtitulo: MARCA, corpo, logo: logoDe(env), marca: MARCA, rodape: R[l].rodape(dominioDe(env)), lingua: l });
  return { assunto, texto, html };
}

/* Os dois emails de um pedido de revenda: à loja (em português, com os preços de revenda e «Responder para» o
   revendedor) e a cópia ao revendedor, na língua dele. `pedido`: { pedido, email, nome, lingua, linhas: [{ id, nome,
   qtd, unitario_cents, total_cents }] (os nomes em português), total_cents, notas, criado_em }. */
export function emailsPedidoRevenda(env, pedido, catalogo = null) {
  const lingua = pedido.lingua === 'en' ? 'en' : 'pt';
  const nomeNaLingua = (l, x) => {
    const r = catalogo && catalogo.revenda && Object.hasOwn(catalogo.revenda, l.id) ? catalogo.revenda[l.id] : null;
    return (r && r.nome && typeof r.nome[x] === 'string' && r.nome[x].trim()) || l.nome;
  };
  const precoUnidade = (l, x) => `${l.qtd} × ${eur(l.unitario_cents, x)}`;
  const montar = (x, { titulo, frase, assunto, subtitulo, rodape, loja }) => {
    const enc = { linhas: pedido.linhas.map((l) => ({ ...l, nome: nomeNaLingua(l, x) })) };
    const tot = { portes: null, total: eur(pedido.total_cents, x), rotuloTotal: R[x].estimado };
    const detalhes = pedido.linhas.map((l) => [precoUnidade(l, x)]);
    const texto = [
      frase,
      '',
      ...enc.linhas.map((l) => `  ${l.qtd} × ${l.nome} (${precoUnidade(l, x)}) — ${eur(l.total_cents, x)}`),
      `  ${R[x].estimado}: ${eur(pedido.total_cents, x)}`,
      ...(pedido.notas ? ['', R[x].notas, pedido.notas] : []),
      ...(loja ? ['', `Revendedor: ${pedido.nome ? `${pedido.nome} <${pedido.email}>` : pedido.email}`, `Língua: ${LINGUAS[lingua]}`] : []),
      '',
      MARCA,
    ].join('\n');
    const corpo = [
      bloco(p(esc(frase), true)),
      tabelaArtigos(enc, tot, { detalhes, producao: loja, lingua: x }),
      pedido.notas ? bloco(h2(R[x].notas.charAt(0) + R[x].notas.slice(1).toLowerCase()) + p(linhas(pedido.notas), true)) : '',
      loja ? bloco(h2('Revendedor'), '20px 40px 0 40px') : '',
      loja ? ficha([
        ['Nome', esc(pedido.nome || '—')],
        ['Email', ligacao(`mailto:${pedido.email}`, pedido.email)],
        ['Língua', esc(LINGUAS[lingua])],
      ]) : '',
    ].join('');
    const html = documento({ assunto, preheader: frase, titulo, subtitulo, corpo, logo: logoDe(env), marca: MARCA, rodape, lingua: x });
    return { assunto, texto, html };
  };
  const quando = dataPT(pedido.criado_em || new Date().toISOString(), lingua);
  return {
    loja: montar('pt', {
      titulo: 'Pedido de revenda',
      frase: `Pedido de revenda de ${pedido.nome || pedido.email}. Responder a este email é responder ao revendedor.`,
      assunto: `Pedido de revenda ${pedido.pedido} — ${pedido.nome || pedido.email}`,
      subtitulo: `Pedido ${pedido.pedido} · ${dataPT(pedido.criado_em || new Date().toISOString())}`,
      rodape: 'Email automático da revenda.',
      loja: true,
    }),
    revendedor: montar(lingua, {
      titulo: R[lingua].copia.titulo,
      frase: R[lingua].copia.frase,
      assunto: R[lingua].copia.assunto(pedido.pedido),
      subtitulo: `${R[lingua].pedido} ${pedido.pedido} · ${quando}`,
      rodape: R[lingua].rodape(dominioDe(env)),
      loja: false,
    }),
  };
}
