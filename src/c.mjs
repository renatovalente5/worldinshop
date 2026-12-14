// Proposta C «Mercado» — como uma banca bem arrumada: papel quente, uma faixa fina com as cores dos pássaros do
// logótipo, o título com um mosaico de três fotografias da loja e, a seguir, uma prateleira por categoria (cada uma
// com a cor de um pássaro). Na loja, as categorias numa coluna à esquerda; na ficha, as fotografias em grelha.
// Botões retangulares cor de vermelhão. Letra: Epilogue.
import { MARCA, CATEGORIAS, PRODUTOS, esc, t, L, url, foto, icone, logotipo, eurosRedondo, produtosDa } from './util.mjs';
import {
  ligacaoLingua, botaoCesto, cartao, grelha, galeria, compra, relacionados, rodapeBase, rodapeMarca, rodapeColunas,
} from './partes.mjs';

const riscas = '<div class="riscas" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>';

const cats = (atual, { classe = 'cats', separadores = true, troca = '' } = {}) => `<nav class="${classe}" aria-label="${t('Categorias', 'Categories')}"${separadores ? ' data-separadores' : ''}${troca ? ` data-troca="${troca}"` : ''}>
  <ul>
    <li><a href="${url('/loja/')}"${atual === null ? ' aria-current="page"' : ''}><span class="ponto" style="--cor:#1C1B17"></span>${t('Tudo', 'All')}</a></li>
    ${CATEGORIAS.map((c) => `<li><a href="${url(`/loja/${c.id}/`)}"${atual === c.id ? ' aria-current="page"' : ''}><span class="ponto" style="--cor:${c.cor}"></span>${esc(L(c.nome))}</a></li>`).join('\n    ')}
  </ul>
</nav>`;

/** A categoria da página: null em /loja/, o id em /loja/<id>/, undefined nas outras. */
const catDa = (caminho) => (caminho === '/loja/' ? null : /^\/loja\/([^/]+)\/$/.exec(caminho)?.[1]);

const cabecalho = (pg) => `${riscas}
<header class="topo" data-topo>
  <button class="topo__menu" type="button" data-menu-abrir aria-expanded="false" aria-controls="gaveta">${icone('menu')}<span class="sr">Menu</span></button>
  <a class="topo__logo" href="${url('/')}" aria-label="World In Shop, ${t('página inicial', 'home page')}">${logotipo()}</a>
  <nav class="topo__nav" aria-label="${t('Principal', 'Main')}">
    <ul>
      <li><a href="${url('/loja/')}"${/^\/(loja|produto)\//.test(pg.caminho) ? ' aria-current="page"' : ''}>${t('Loja', 'Shop')}</a></li>
      <li><a href="${url('/lojas/')}"${pg.caminho === '/lojas/' ? ' aria-current="page"' : ''}>${t('As lojas', 'Our shops')}</a></li>
      <li><a href="${url('/revenda/')}"${pg.caminho === '/revenda/' ? ' aria-current="page"' : ''}>${t('Revenda', 'Wholesale')}</a></li>
    </ul>
  </nav>
  <div class="topo__acoes">
    ${ligacaoLingua(pg)}
    ${botaoCesto('topo__cesto')}
  </div>
</header>
<div class="gaveta" id="gaveta" data-gaveta hidden>
  <div class="gaveta__painel" role="dialog" aria-modal="true" aria-label="Menu">
    <button class="gaveta__fechar" type="button" data-menu-fechar aria-label="${t('Fechar', 'Close')}">${icone('fechar')}</button>
    ${cats(catDa(pg.caminho), { classe: 'cats cats--gaveta', separadores: false, troca: 'cats-gaveta' })}
    <ul class="gaveta__mais">
      <li><a href="${url('/lojas/')}">${t('As lojas', 'Our shops')}</a></li>
      <li><a href="${url('/revenda/')}">${t('Revenda', 'Wholesale')}</a></li>
      <li><a href="${url('/ajuda/')}">${t('Ajuda', 'Help')}</a></li>
      <li>${ligacaoLingua(pg, 'lingua lingua--gaveta')}</li>
    </ul>
  </div>
</div>`;

const inicio = () => `<section class="capa">
  <div class="capa__texto">
    <h1>${t('Um bocadinho de Portugal, feito à mão.', 'A little piece of Portugal, made by hand.')}</h1>
    <p>${t('Cerâmica, azulejos, joias, malas e sabores, escolhidos nas nossas lojas de Albufeira.', 'Ceramics, tiles, jewellery, bags and flavours, chosen in our shops in Albufeira.')}</p>
    <div class="capa__botoes">
      <a class="botao" href="${url('/loja/')}">${t('Ver a loja', 'Shop now')}</a>
      <a class="ligacao-seta" href="${url('/lojas/')}">${t('Visitar as lojas', 'Visit our shops')}${icone('seta')}</a>
    </div>
    <ul class="capa__factos">
      <li>${icone('carrinha')}${t(`Portes grátis a partir de ${eurosRedondo(MARCA.portesGratis)}`, `Free delivery from ${eurosRedondo(MARCA.portesGratis)}`)}</li>
      <li>${icone('loja')}${t('Levantar em Albufeira', 'Collect in Albufeira')}</li>
    </ul>
  </div>
  <div class="capa__mosaico">
    <figure class="capa__m1">${foto('cena-corredor-2', { alt: t('O interior da loja, com mesas cheias de peças', 'Inside the shop, with tables full of pieces'), sizes: '(min-width: 900px) 30vw, 58vw', eager: true, prioridade: true })}</figure>
    <figure class="capa__m2">${foto('cena-neon', { alt: t('Letreiro luminoso «Ética & Sustentável»', 'Neon sign “Ética & Sustentável” (ethical and sustainable)'), sizes: '(min-width: 900px) 18vw, 38vw', eager: true })}</figure>
    <figure class="capa__m3">${foto('cena-saudade', { alt: t('Prato pintado com a palavra «Saudade»', 'Plate painted with the word “Saudade”'), sizes: '(min-width: 900px) 18vw, 38vw', eager: true })}</figure>
  </div>
</section>
<div class="prateleiras">
${CATEGORIAS.map((c) => `<section class="prateleira" style="--cor:${c.cor}" data-fila>
  <div class="prateleira__cabeca">
    <h2><span class="ponto" style="--cor:${c.cor}"></span>${esc(L(c.nome))}</h2>
    <a class="ligacao-seta" href="${url(`/loja/${c.id}/`)}">${t('Ver tudo', 'See all')}<span class="sr"> — ${esc(L(c.nome))}</span>${icone('seta')}</a>
  </div>
  <ul class="prateleira__fila" data-fila-faixa>
    ${produtosDa(c.id).slice(0, 4).map((p) => `<li>${cartao(p, { sizes: '(min-width: 1100px) 260px, 42vw' })}</li>`).join('\n    ')}
  </ul>
</section>`).join('\n')}
</div>`;

const lojaPg = (cat) => {
  const lista = cat ? produtosDa(cat.id) : PRODUTOS;
  return `<div class="pagina pagina--loja">
<div class="catalogo">
  <aside class="catalogo__lado">${cats(cat ? cat.id : null)}</aside>
  <div class="catalogo__conteudo">
    <header class="cabeca" data-troca="cabeca"${cat ? ` style="--cor:${cat.cor}"` : ''}>
      <h1>${cat ? `<span class="ponto" style="--cor:${cat.cor}"></span>` : ''}${esc(cat ? L(cat.nome) : t('Todas as peças', 'All pieces'))}</h1>
      <p>${esc(cat ? L(cat.frase) : t('Feitas em Portugal, escolhidas nas nossas lojas.', 'Made in Portugal, chosen in our shops.'))}</p>
    </header>
    <div data-troca="grelha">
      ${grelha(lista, { classe: 'grelha grelha--3', sizes: '(min-width: 1100px) 280px, 50vw', eager: 3 })}
    </div>
  </div>
</div>
</div>`;
};

const produto = (p) => {
  const cat = CATEGORIAS.find((c) => c.id === p.cat);
  const outros = relacionados(p);
  return `<div class="pagina pagina--ficha" style="--cor:${cat.cor}">
<div class="ficha">
  ${galeria(p, { modo: 'grelha', sizes: '(min-width: 900px) 33vw, 100vw' })}
  ${compra(p)}
</div>
${outros.length ? `<section class="prateleira" style="--cor:${cat.cor}" data-fila>
  <div class="prateleira__cabeca">
    <h2><span class="ponto" style="--cor:${cat.cor}"></span>${t('Mais', 'More')} ${esc(L(cat.nome).toLowerCase())}</h2>
    <a class="ligacao-seta" href="${url(`/loja/${cat.id}/`)}">${t('Ver tudo', 'See all')}${icone('seta')}</a>
  </div>
  <ul class="prateleira__fila" data-fila-faixa>
    ${outros.map((x) => `<li>${cartao(x, { sizes: '(min-width: 1100px) 260px, 42vw' })}</li>`).join('\n    ')}
  </ul>
</section>` : ''}
</div>`;
};

const pagina = ({ titulo, frase, corpo, classe }) => `<div class="pagina pagina--${classe}">
<header class="cabeca">
  <h1>${esc(titulo)}</h1>
  ${frase ? `<p>${esc(frase)}</p>` : ''}
</header>
${corpo}
</div>`;

const rodape = () => `<footer class="rodape">
  <div class="riscas" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>
  <div class="rodape__cima">
  ${rodapeMarca()}
  ${rodapeColunas()}
  </div>
  ${rodapeBase()}
</footer>`;

export default {
  id: 'c', nome: 'Mercado', fonte: 'epilogue.woff2', corTema: '#F6F1E9',
  cabecalho, rodape, inicio, loja: lojaPg, produto, pagina,
};
