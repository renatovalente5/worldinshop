// A lista das páginas de uma proposta, na língua da construção (o build.mjs corre-a uma vez por língua).
import { CATEGORIAS, PRODUTOS, REVENDA, t, L, fotoJpg, asset, url, temPreco, IMAGENS } from './util.mjs';
import { documento } from './layout.mjs';
import { cestoCorpo, encomendaCorpo, revendaCorpo, lojasCorpo, LOJAS_TEXTO, AJUDA, ajudaCorpo, ERRO, nomeDe } from './partes.mjs';
import { TERMOS, PRIVACIDADE } from './legal.mjs';

export function paginas(v) {
  const lista = [];
  const juntar = (caminho, pg) => lista.push({ caminho, html: documento(v, { caminho, ...pg }) });

  juntar('/', { corpo: v.inicio(), classe: 'inicio' });
  juntar('/loja/', { titulo: t('Loja', 'Shop'), corpo: v.loja(null), classe: 'loja' });
  for (const c of CATEGORIAS) {
    juntar(`/loja/${c.id}/`, { titulo: L(c.nome), descricao: L(c.frase), corpo: v.loja(c), classe: 'loja' });
  }
  for (const p of PRODUTOS) {
    juntar(`/produto/${p.id}/`, {
      titulo: nomeDe(p), descricao: L(p.frase), corpo: v.produto(p), classe: 'ficha', imagem: fotoJpg(p.fotos[0]), tipo: 'product',
    });
  }
  juntar('/cesto/', { titulo: t('Cesto', 'Bag'), corpo: v.pagina({ titulo: t('O seu cesto', 'Your bag'), corpo: cestoCorpo(), classe: 'cesto' }), classe: 'cesto' });
  juntar('/encomenda/', { titulo: t('Encomenda', 'Checkout'), corpo: v.pagina({ titulo: t('Encomenda', 'Checkout'), corpo: encomendaCorpo(), classe: 'encomenda' }), classe: 'encomenda' });
  juntar('/revenda/', {
    titulo: t('Revenda', 'Wholesale'),
    corpo: v.pagina({ titulo: t('Revenda Zaba Zabi', 'Zaba Zabi wholesale'), frase: L(REVENDA.frase), corpo: revendaCorpo(), classe: 'revenda' }),
    classe: 'revenda',
  });
  const lojas = LOJAS_TEXTO();
  juntar('/lojas/', { titulo: lojas.titulo, descricao: lojas.frase, corpo: v.pagina({ ...lojas, corpo: lojasCorpo(), classe: 'lojas' }), classe: 'lojas' });
  const ajuda = AJUDA();
  juntar('/ajuda/', { titulo: ajuda.titulo, corpo: v.pagina({ titulo: ajuda.titulo, frase: ajuda.frase, corpo: ajudaCorpo(), classe: 'ajuda' }), classe: 'ajuda' });
  for (const [caminho, texto] of [['/termos/', TERMOS()], ['/privacidade/', PRIVACIDADE()]]) {
    juntar(caminho, { titulo: texto.titulo, corpo: v.pagina({ titulo: texto.titulo, frase: texto.frase, corpo: `<div class="texto-legal">${texto.html}</div>`, classe: 'legal' }), classe: 'legal' });
  }
  const erro = ERRO();
  juntar('/404.html', {
    titulo: erro.titulo,
    corpo: v.pagina({ titulo: erro.titulo, frase: erro.frase, corpo: `<p class="erro__botao"><a class="botao" href="${url('/loja/')}">${t('Ver a loja', 'Browse the shop')}</a></p>`, classe: 'erro' }),
    classe: 'erro',
  });
  return lista;
}

/** O catálogo que o site.js lê no cesto e na encomenda: { id: { n, p, d, f, u } }. */
export const catalogo = () => Object.fromEntries(PRODUTOS.flatMap((p) => {
  const base = {
    n: nomeDe(p), p: temPreco(p) ? p.preco : null, d: !!p.desde,
    f: asset(`img/${p.fotos[0]}-${IMAGENS[p.fotos[0]].larguras[0]}.webp`), u: url(`/produto/${p.id}/`),
  };
  // a peça com tamanhos só entra no cesto com o tamanho escolhido na ficha
  if (!p.tamanhos) return [[p.id, base]];
  return [[p.id, { ...base, p: null }], ...p.tamanhos.map((x) => [`${p.id}~${x.id}`, { ...base, n: `${nomeDe(p)} (${L(x.nome)})`, p: x.preco, d: false }])];
}));
