// A lista das páginas de uma proposta, na língua da construção (o build.mjs corre-a uma vez por língua).
import { CFG, MARCA, CATEGORIAS, PRODUTOS, REVENDA, PORTES, PAISES_UE, PAGAMENTOS, LINGUAS, t, L, fotoJpg, fotoMini, url, temPreco } from './util.mjs';
import { documento } from './layout.mjs';
import { cestoCorpo, encomendaCorpo, obrigadoCorpo, revendaCorpo, lojasCorpo, LOJAS_TEXTO, AJUDA, ajudaCorpo, ERRO, nomeDe } from './partes.mjs';
import { TERMOS, PRIVACIDADE } from './legal.mjs';

export function paginas(v) {
  const lista = [];
  // o mapa do site leva as páginas que alguém procura no Google (não o cesto, a encomenda, o obrigado nem os legais)
  const foraDoMapa = ['/cesto/', '/encomenda/', '/encomenda/obrigado/', '/termos/', '/privacidade/', '/404.html'];
  const juntar = (caminho, pg) => lista.push({ caminho, html: documento(v, { caminho, ...pg }), mapa: !foraDoMapa.includes(caminho) });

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
  juntar('/encomenda/obrigado/', { titulo: t('A sua encomenda', 'Your order'), corpo: v.pagina({ titulo: t('A sua encomenda', 'Your order'), corpo: obrigadoCorpo(), classe: 'obrigado' }), classe: 'obrigado', semIndice: true });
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

/** O catálogo que o site.js lê no cesto: { id: { n, p, d, f, u } }, na língua da construção. */
export const catalogo = () => Object.fromEntries(PRODUTOS.flatMap((p) => {
  // a peça sob consulta não entra no cesto (p: null)
  const base = { n: nomeDe(p), p: temPreco(p) && !p.sobConsulta ? p.preco : null, d: !!p.desde, f: fotoMini(p.fotos[0]), u: url(`/produto/${p.id}/`) };
  // a peça com tamanhos ou opções só entra no cesto com o que se escolheu na ficha: id~tamanho+opção
  if (!p.tamanhos && !p.opcoes) return [[p.id, base]];
  return [[p.id, { ...base, p: null }], ...variantes(p).map((x) => [x.id, { ...base, n: x.nome, p: base.p === null ? null : x.preco, d: false, f: fotoMini(x.foto) }])];
}));

/** As variantes de uma peça com tamanhos ou opções, na língua da construção: [{ id, nome, preco, peso, foto }]. */
function variantes(p) {
  const tams = p.tamanhos ? p.tamanhos.map((x) => ({ k: `~${x.id}`, n: L(x.nome), preco: x.preco, peso: x.peso ?? p.peso ?? null, foto: x.foto })) : [{ k: '', n: '', preco: p.preco, peso: p.peso ?? null }];
  const ops = p.opcoes ? p.opcoes.valores.map((x) => ({ k: `+${x.id}`, n: L(x.nome), foto: x.foto })) : [{ k: '', n: '' }];
  return tams.flatMap((a) => ops.map((o) => ({
    id: `${p.id}${a.k}${o.k}`, nome: `${nomeDe(p)} (${[a.n, o.n].filter(Boolean).join(', ')})`, preco: a.preco, peso: a.peso, foto: o.foto || a.foto || p.fotos[0],
  })));
}

/** Um valor nas duas línguas: corre `fn` com a construção em português e em inglês. */
const nasDuas = (fn) => {
  const antes = CFG.lingua;
  const r = Object.fromEntries(LINGUAS.map((l) => { CFG.lingua = l; return [l, fn()]; }));
  CFG.lingua = antes;
  return r;
};
const cents = (euros) => Math.round(euros * 100);

/** O catálogo do Worker das encomendas (docs/ENCOMENDAS.md, §1): só o que se pode pôr no cesto, com os preços em
 *  cêntimos e o peso em gramas; os preços de revenda nunca (vivem só no Worker). */
export function catalogoDoWorker() {
  const produtos = {};
  for (const p of PRODUTOS) {
    if (p.sobConsulta || !temPreco(p)) continue;
    const linhas = p.tamanhos || p.opcoes
      ? nasDuas(() => variantes(p)).pt.map((x, i) => ({ ...x, nomes: nasDuas(() => variantes(p)[i].nome) }))
      : [{ id: p.id, preco: p.preco, peso: p.peso ?? null, foto: p.fotos[0], nomes: nasDuas(() => nomeDe(p)) }];
    for (const x of linhas) {
      produtos[x.id] = {
        nome: x.nomes, preco_cents: cents(x.preco), peso: Number.isInteger(x.peso) && x.peso > 0 ? x.peso : null,
        categoria: p.categoria, foto: fotoMini(x.foto), url: nasDuas(() => url(`/produto/${p.id}/`)),
      };
    }
  }
  return {
    contrato: 1,
    versao: CFG.versao,
    loja: {
      nome: 'World In Shop',
      prazo: MARCA.prazoEnvio || null,
      pagamentos: PAGAMENTOS.map((x) => x.id),
      // quem vende: o nome e o NIF só depois de a loja pagar o site (até lá, null)
      empresa: { nome: MARCA.empresa?.nome || null, nif: MARCA.empresa?.nif || null, email: MARCA.email },
      telefone: MARCA.telefoneIntl.replace(/^\+351(\d{3})(\d{3})(\d{3})$/, '+351 $1 $2 $3'),
      lojas: MARCA.lojas.map((l) => ({ id: l.id, nome: l.nome, morada: [l.morada, l.cp].filter(Boolean).join(', '), zona: l.zona })),
    },
    produtos,
    entrega: {
      gratis_cents: cents(MARCA.portesGratis),
      gratis_zonas: PORTES.zonas.filter((z) => z.gratis).map((z) => z.id),
      embalagem: 0,
      zonas: PORTES.zonas.map((z) => ({ id: z.id, nome: z.nome, escaloes: z.escaloes.map((e) => ({ ate: e.ate, preco_cents: cents(e.preco) })) })),
      paises: PAISES_UE,
    },
    revenda: Object.fromEntries(REVENDA.pecas.map((r) => [r.id, { nome: r.nome, minimo: r.minimo, sortido: r.sortido, pvp_cents: r.pvp ? cents(r.pvp) : null }])),
  };
}
