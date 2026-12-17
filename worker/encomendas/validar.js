/* A VALIDAÇÃO DO /checkout (docs/ENCOMENDAS.md, §3).
 *
 * O site manda só o que a pessoa escolheu: as variantes e as quantidades (`linhas: [{ id, qtd }]`), a entrega (e a loja,
 * se levanta), o meio de pagamento, os dados do cliente, a língua e o total que mostrou. O Worker refaz TUDO do seu lado
 * com o catálogo publicado, e as contas são as do site: `src/lib/regras.mjs`, importado e nunca copiado, a mesma função
 * para o browser e para o servidor. Nunca se cobra o que o browser diz. O total que o site mostrou compara-se no
 * index.js.
 *
 * Tudo em CÊNTIMOS INTEIROS e GRAMAS INTEIRAS.
 *
 * As frases das recusas são as das regras, na língua do pedido, com o `campo` que o formulário conhece (linhas, qtd,
 * entrega, loja, pagamento, nome, email, telefone, nif, morada, codigoPostal, localidade, pais) e, numa linha do cesto,
 * a posição dela (`linha`, a contar do 0). */

import {
  contas, erro, codigoPostalPt, codigoPostalUe, codigoDoPais, emailValido, nifValido, telefoneValido, MAX, ENTREGAS,
  PORTES_SEM_PAGAMENTO,
} from '../../src/lib/regras.mjs';
import { eObjecto, lojasDe } from './catalogo.js';
import { cortar } from './encomenda.js';

export { emailValido, nifValido, telefoneValido };

/* Os ids de `loja.pagamentos` do catálogo → o meio na Stripe (payment_method_types). O cartão leva o Apple Pay e o
   Google Pay sozinho. */
export const METODO_STRIPE = Object.freeze({ cartao: 'card', mbway: 'mb_way', multibanco: 'multibanco', paypal: 'paypal' });

const temProprio = (o, k) => eObjecto(o) && Object.prototype.hasOwnProperty.call(o, k);

/* ---------------------------------------------------------------- a data de Lisboa
   O Worker corre em UTC; o dia do id da encomenda é o de Lisboa. Faz-se à mão, sem o Intl (custa ~10 ms de CPU a
   frio). A regra é a da UE: hora de verão (UTC+1) da 01:00 UTC do último domingo de março à 01:00 UTC do último
   domingo de outubro. */
const HORA = 3600 * 1000;
const DIA = 24 * HORA;
function ultimoDomingo(ano, mes) {   // mes de 0 a 11 → a meia-noite UTC do último domingo
  const ultimoDia = Date.UTC(ano, mes + 1, 0);
  return ultimoDia - new Date(ultimoDia).getUTCDay() * DIA;
}
export function horaDeLisboa(d = new Date()) {
  const ms = d instanceof Date ? d.getTime() : new Date(d).getTime();
  const ano = new Date(ms).getUTCFullYear();
  const verao = ms >= ultimoDomingo(ano, 2) + HORA && ms < ultimoDomingo(ano, 9) + HORA;
  return new Date(ms + (verao ? HORA : 0));
}
export const hojeLisboa = (d = new Date()) => horaDeLisboa(d).toISOString().slice(0, 10);

/* A chave de um IP nos travões (o /checkout, a /revenda e o /visita): no IPv6, cada ligação tem uma rede /64 inteira, por
   isso conta-se a rede, não o endereço. */
export const chaveDoIp = (ip) => (String(ip).includes(':') ? String(ip).toLowerCase().split(':').slice(0, 4).join(':') + '::/64' : String(ip));

/* ---------------------------------------------------------------- os textos do cliente */

const ZWNJ = String.fromCodePoint(0x200c);
const ZWJ = String.fromCodePoint(0x200d);
const soJuntores = (s) => [...s].every((c) => c === ZWNJ || c === ZWJ || /\s/.test(c));

/* Limpa um texto do cliente: os caracteres de controlo passam a espaço e os de formatação (espaços de largura zero,
   marcas de direção, BOM) saem, ficando só os juntores dos emojis; junta os espaços (com `linhas`, guarda as mudanças
   de linha, com uma linha em branco seguida no máximo: as notas); um texto só de juntores fica vazio. Só texto (ou um
   número): o resto fica vazio. Sem `max` não corta (a validação mede e recusa). */
export function limpar(v, max = Infinity, { linhas = false } = {}) {
  if (typeof v !== 'string' && typeof v !== 'number') v = '';
  let s = String(v)
    .replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, (c) => (linhas && c === '\n' ? c : ' '))
    .replace(/\p{Cf}/gu, (c) => (c === ZWNJ || c === ZWJ ? c : ''));
  s = linhas ? s.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  s = s.trim();
  if (soJuntores(s)) return '';
  return cortar(s, max).trim();
}

/* ---------------------------------------------------------------- as recusas */

/* Um pedido recusado: a frase vai tal e qual para o site; `campo` diz o campo do formulário a marcar, e `linha` a linha
   do cesto. */
export class ErroDoPedido extends Error {
  constructor(mensagem, campo = null, linha = null) {
    super(mensagem);
    this.name = 'ErroDoPedido';
    this.campo = campo;
    this.linha = linha;
    this.status = 400;
  }

  get corpo() {
    return { erro: this.message, ...(this.campo ? { campo: this.campo } : {}), ...(Number.isInteger(this.linha) ? { linha: this.linha } : {}) };
  }
}

/* ---------------------------------------------------------------- o cliente */

/* Os dados do cliente, limpos e conferidos. Acima dos limites recusa-se em vez de cortar. O NIF fica '' quando não
   vem. Na entrega `loja` a morada ignora-se e não se grava; em `ctt` o país é Portugal; em `ue`, um de
   `entrega.paises`. */
function validarCliente(bruto, entrega, catalogo, recusa) {
  const b = eObjecto(bruto) ? bruto : {};
  const nome = limpar(b.nome);
  if (!nome || nome.length > MAX.nome) throw recusa('nome', 'nome');
  const email = limpar(b.email).toLowerCase();   // sem cortar: um email comprido de mais, cortado, podia passar a ser outro
  if (!emailValido(email)) throw recusa('email', 'email');
  const telefone = limpar(b.telefone);
  if (!telefoneValido(telefone)) throw recusa('telefone', 'telefone');
  const nif = limpar(b.nif).replace(/\s/g, '');
  if (nif && !nifValido(nif)) throw recusa('nif', 'nif');
  if (entrega === 'loja') return { nome, email, telefone, nif, morada: '', codigoPostal: '', localidade: '', pais: '' };

  const morada = limpar(b.morada);
  if (!morada || morada.length > MAX.morada) throw recusa('morada', 'morada');
  let pais = 'PT';
  let codigoPostal;
  if (entrega === 'ctt') {
    codigoPostal = codigoPostalPt(limpar(b.codigoPostal));
    if (!codigoPostal) throw recusa('codigoPostal', 'codigoPostal');
  } else {
    pais = codigoDoPais(b.pais);
    if (!pais || pais === 'PT' || !temProprio(catalogo.entrega && catalogo.entrega.paises, pais)) throw recusa('pais', 'pais');
    codigoPostal = codigoPostalUe(limpar(b.codigoPostal));
    if (!codigoPostal) throw recusa('codigoPostal-ue', 'codigoPostal');
  }
  const localidade = limpar(b.localidade);
  if (!localidade || localidade.length > MAX.localidade) throw recusa('localidade', 'localidade');
  return { nome, email, telefone, nif, morada, codigoPostal, localidade, pais };
}

/* ---------------------------------------------------------------- o pedido inteiro */

/* O pedido do /checkout, conferido e recalculado com as regras. → { lingua, entrega, zona, loja, linhas (com o nome em
   português), subtotal_cents, peso, portes_cents, total_cents, pagamento, metodo, cliente }. Lança ErroDoPedido. */
export function validarPedido(corpo, catalogo) {
  if (!eObjecto(corpo)) throw new ErroDoPedido(erro('pedido', 'pt'));
  const lingua = corpo.lingua === 'en' ? 'en' : 'pt';
  const recusa = (chave, campo = null, linha = null) => new ErroDoPedido(erro(chave, lingua), campo, linha);
  const recusaDasContas = (e) => recusa(e.chave, e.chave === 'qtd' ? 'qtd' : 'linhas', Number.isInteger(e.linha) ? e.linha : null);

  // O cesto primeiro (as variantes e as quantidades não dependem da entrega).
  const soLinhas = contas(catalogo, { linhas: corpo.linhas, entrega: 'loja' });
  if (soLinhas.erro) throw recusaDasContas(soLinhas.erro);

  const entrega = typeof corpo.entrega === 'string' && ENTREGAS.includes(corpo.entrega) ? corpo.entrega : null;
  if (!entrega) throw recusa('entrega', 'entrega');
  let loja = null;
  if (entrega === 'loja') {
    loja = typeof corpo.loja === 'string' && lojasDe(catalogo).some((x) => x.id === corpo.loja) ? corpo.loja : null;
    if (!loja) throw recusa('loja', 'loja');
  }

  const meios = Array.isArray(catalogo.loja && catalogo.loja.pagamentos) ? catalogo.loja.pagamentos : [];
  const pagamento = typeof corpo.pagamento === 'string' && meios.includes(corpo.pagamento) && temProprio(METODO_STRIPE, corpo.pagamento) ? corpo.pagamento : null;
  if (!pagamento) throw recusa('pagamento', 'pagamento');

  const cliente = validarCliente(corpo.cliente, entrega, catalogo, recusa);

  const r = contas(catalogo, { linhas: corpo.linhas, entrega, pais: cliente.pais, codigoPostal: cliente.codigoPostal, lingua: 'pt' });
  if (r.erro) throw recusaDasContas(r.erro);
  if (PORTES_SEM_PAGAMENTO.includes(r.portes.estado)) throw recusa(r.portes.estado, 'entrega');

  return {
    lingua,
    entrega,
    zona: r.portes.zona,
    loja,
    linhas: r.linhas,
    subtotal_cents: r.subtotal_cents,
    peso: r.peso,
    portes_cents: r.portes.cents,
    total_cents: r.total_cents,
    pagamento,
    metodo: METODO_STRIPE[pagamento],
    cliente,
  };
}
