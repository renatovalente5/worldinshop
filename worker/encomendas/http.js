/* Os utilitários HTTP comuns às rotas: a resposta JSON (sempre sem cache) e a leitura de um corpo JSON com teto de
   tamanho (nos bytes lidos, não só no Content-Length). */

import { erro } from '../../src/lib/regras.mjs';

/* 64 KiB: um cesto de 50 linhas `{ id, qtd }` com os dados do cliente não chega a 10 KiB, e um pedido de revenda leva
   no máximo 1000 caracteres de notas. Acima de 64 KiB já não é uma encomenda. */
export const MAX_CORPO_BYTES = 64 * 1024;

export function json(dados, status = 200, extra = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

/* O corpo como texto, ou null se passar de `max` bytes. Lê aos blocos e pára (cancela) ao passar do limite: um corpo
   sem Content-Length (ou com um que mente) não se lê até ao fim para só depois se recusar. */
export async function lerTextoComLimite(request, max = MAX_CORPO_BYTES) {
  if (parseInt(request.headers.get('Content-Length') || '0', 10) > max) return null;
  if (!request.body) return '';
  const leitor = request.body.getReader();
  const partes = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) { leitor.cancel().catch(() => {}); return null; }   // sem await: numa cópia (clone) o cancel só acaba quando a outra metade também for cancelada
    partes.push(value);
  }
  const todo = new Uint8Array(total);
  let em = 0;
  for (const p of partes) { todo.set(p, em); em += p.byteLength; }
  return new TextDecoder().decode(todo);
}

/* O corpo como JSON (um objeto), ou um erro já em forma de resposta ({ corpo } | { resposta }). A língua do pedido ainda
   não se sabe: a recusa vai na `lingua` dada (português por omissão). */
export async function lerCorpoJson(request, cors = {}, lingua = 'pt') {
  const bruto = await lerTextoComLimite(request);
  if (bruto === null) return { resposta: json({ erro: lingua === 'en' ? 'The request is too large.' : 'Pedido demasiado grande.' }, 413, cors) };
  try {
    const corpo = JSON.parse(bruto);
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return { resposta: json({ erro: erro('pedido', lingua) }, 400, cors) };
    return { corpo };
  } catch {
    return { resposta: json({ erro: erro('pedido', lingua) }, 400, cors) };
  }
}
