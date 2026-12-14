// Proposta B «Vitrine» — a loja em movimento: a capa é o vídeo da loja (três vídeos ao alto lado a lado no computador,
// um a ecrã inteiro no telemóvel) com o logótipo branco por cima; o cabeçalho fica branco ao descer. No início: as
// categorias numa fila de fotografias 4:5, as novidades numa fila com setas e «Visite-nos». Loja com pastilhas e
// grelha de 3; ficha com as miniaturas ao lado. Cantos suaves, botões em cápsula cor de ferrugem. Letra: Red Hat Display.
import { MARCA, CATEGORIAS, PRODUTOS, NOVIDADES, REVENDA, esc, t, L, url, foto, fotoPreload, video, icone, logotipo, produtosDa } from './util.mjs';

// A imagem parada da capa: a 1.ª fotografia da A (a Brenda, 14 dez 2026). O vídeo da loja entra por cima quando dá.
const CAPA_FOTO = 'cena-made-in-portugal';
const CAPA_SIZES = '(min-width: 900px) 34vw, 100vw';
import {
  ligacaoLingua, botaoCesto, cartao, grelha, separadores, galeria, compra, relacionados, loja, rodapeBase, rodapeMarca, rodapeColunas,
} from './partes.mjs';

const navPrincipal = (pg) => {
  const itens = [
    ['/loja/', t('Loja', 'Shop')],
    ['/lojas/', t('As lojas', 'Our shops')],
    ['/revenda/', t('Revenda', 'Wholesale')],
    ['/ajuda/', t('Ajuda', 'Help')],
  ];
  return `<ul>${itens.map(([c, n]) => `<li><a href="${url(c)}"${pg.caminho === c || (c === '/loja/' && /^\/(loja|produto)\//.test(pg.caminho)) ? ' aria-current="page"' : ''}>${n}</a></li>`).join('')}</ul>`;
};

const cabecalho = (pg) => `<header class="topo${pg.caminho === '/' ? ' topo--sobre' : ''}" data-topo>
  <div class="topo__esq">
    <button class="topo__menu" type="button" data-menu-abrir aria-expanded="false" aria-controls="gaveta">${icone('menu')}<span class="sr">Menu</span></button>
    <nav class="topo__nav" aria-label="${t('Principal', 'Main')}">${navPrincipal(pg)}</nav>
  </div>
  <a class="topo__logo" href="${url('/')}" aria-label="World In Shop, ${t('página inicial', 'home page')}">${logotipo({ classe: 'logo logo--tinta' })}${pg.caminho === '/' ? logotipo({ cor: 'branco', classe: 'logo logo--branco' }) : ''}</a>
  <div class="topo__acoes">
    ${ligacaoLingua(pg)}
    ${botaoCesto('topo__cesto', { texto: false })}
  </div>
</header>
<div class="gaveta" id="gaveta" data-gaveta hidden>
  <div class="gaveta__painel" role="dialog" aria-modal="true" aria-label="Menu">
    <button class="gaveta__fechar" type="button" data-menu-fechar aria-label="${t('Fechar', 'Close')}">${icone('fechar')}</button>
    <nav aria-label="${t('Principal', 'Main')}">${navPrincipal(pg)}</nav>
    <ul class="gaveta__cats">
      ${CATEGORIAS.map((c) => `<li><a href="${url(`/loja/${c.id}/`)}">${foto(c.foto, { alt: '', sizes: '56px' })}<span>${esc(L(c.nome))}</span></a></li>`).join('\n      ')}
    </ul>
  </div>
</div>`;

const inicio = () => `<section class="capa">
  <div class="capa__videos">
    <div class="capa__slot">
      ${foto(CAPA_FOTO, { alt: '', sizes: CAPA_SIZES, classe: 'capa__foto', eager: true, prioridade: true })}
      ${video('loja', { classe: 'capa__video capa__video--1', poster: false })}
    </div>
    ${video('sardinhas', { classe: 'capa__video capa__video--2' })}
    ${video('malas', { classe: 'capa__video capa__video--3' })}
  </div>
  <div class="capa__texto">
    <p class="capa__sobre">Albufeira · Algarve</p>
    <h1>${t('Portugal, para levar consigo.', 'Portugal, to take home.')}</h1>
    <p class="capa__frase">${t('Cerâmica, azulejos, joias e sabores portugueses, das nossas lojas para a sua casa.', 'Portuguese ceramics, tiles, jewellery and flavours, from our shops to your home.')}</p>
    <div class="capa__botoes">
      <a class="botao" href="${url('/loja/')}">${t('Ver a loja', 'Shop now')}</a>
      <a class="botao botao--vidro" href="${url('/lojas/')}">${t('Visitar as lojas', 'Visit our shops')}</a>
    </div>
  </div>
</section>
<section class="bloco bloco--cats" data-fila>
  <div class="bloco__cabeca"><h2>${t('Categorias', 'Categories')}</h2></div>
  <ul class="categorias" data-fila-faixa>
    ${CATEGORIAS.map((c) => `<li><a class="categoria" href="${url(`/loja/${c.id}/`)}"><span class="categoria__foto">${foto(c.foto, { alt: '', sizes: '(min-width: 1100px) 200px, 38vw' })}</span><span class="categoria__nome">${esc(L(c.nome))}</span></a></li>`).join('\n    ')}
  </ul>
</section>
<section class="bloco" data-fila>
  <div class="bloco__cabeca">
    <h2>${t('Novidades', 'New in')}</h2>
    <div class="setas">
      <button type="button" data-fila-seta="-1" aria-label="${t('Anteriores', 'Previous')}">${icone('seta-esq')}</button>
      <button type="button" data-fila-seta="1" aria-label="${t('Seguintes', 'Next')}">${icone('seta')}</button>
    </div>
  </div>
  <ul class="fila" data-fila-faixa>
    ${NOVIDADES.map((p) => `<li>${cartao(p, { sizes: '(min-width: 1100px) 300px, 62vw' })}</li>`).join('\n    ')}
  </ul>
  <p class="bloco__mais"><a class="ligacao-seta" href="${url('/loja/')}">${t('Ver todas as peças', 'See all pieces')}${icone('seta')}</a></p>
</section>
<div class="banda">
<section class="bloco revenda-inicio">
  <div class="revenda-inicio__texto">
    <h2>${t('Revenda Zaba Zabi', 'Zaba Zabi wholesale')}</h2>
    <p>${esc(L(REVENDA.frase))}</p>
    <a class="botao" href="${url('/revenda/')}">${t('Ver a revenda', 'See wholesale')}</a>
  </div>
  <ul class="revenda-inicio__fotos">${REVENDA.faixa.slice(0, 3).map((f) => `<li>${foto(f.foto, { alt: L(f.alt), sizes: '(min-width: 900px) 200px, 30vw' })}</li>`).join('')}</ul>
</section>
</div>
<section class="bloco bloco--visite">
  <div class="bloco__cabeca">
    <h2>${t('Visite-nos', 'Visit us')}</h2>
    <p>${t('Duas lojas em Albufeira, abertas todos os dias.', 'Two shops in Albufeira, open every day.')}</p>
  </div>
  <div class="lojas">
    ${MARCA.lojas.map((l) => loja(l, { sizes: '(min-width: 900px) 45vw, 100vw' })).join('\n    ')}
  </div>
</section>`;

const cabeca = (titulo, frase, troca = false) => `<header class="cabeca"${troca ? ' data-troca="cabeca"' : ''}>
  <h1>${esc(titulo)}</h1>
  ${frase ? `<p>${esc(frase)}</p>` : ''}
</header>`;

const lojaPg = (cat) => {
  const lista = cat ? produtosDa(cat.id) : PRODUTOS;
  return `<div class="pagina pagina--loja">
${cabeca(cat ? L(cat.nome) : t('A loja', 'The shop'), cat ? L(cat.frase) : t('Feito em Portugal, escolhido em Albufeira.', 'Made in Portugal, chosen in Albufeira.'), true)}
${separadores(cat?.id, { classe: 'separadores pastilhas' })}
<div data-troca="grelha">
  ${grelha(lista, { classe: 'grelha grelha--3', sizes: '(min-width: 1100px) 360px, 50vw', eager: 3 })}
</div>
</div>`;
};

const produto = (p) => {
  const cat = CATEGORIAS.find((c) => c.id === p.cat);
  const outros = relacionados(p, 6);
  return `<div class="pagina pagina--ficha">
<nav class="migalhas" aria-label="${t('Está em', 'You are in')}"><a href="${url('/loja/')}">${t('Loja', 'Shop')}</a>${icone('divisa')}<a href="${url(`/loja/${cat.id}/`)}">${esc(L(cat.nome))}</a></nav>
<div class="ficha">
  ${galeria(p, { modo: 'lado', sizes: '(min-width: 900px) 520px, 100vw' })}
  ${compra(p)}
</div>
${outros.length ? `<section class="bloco" data-fila>
  <div class="bloco__cabeca">
    <h2>${t('Também pode gostar', 'You may also like')}</h2>
    <div class="setas">
      <button type="button" data-fila-seta="-1" aria-label="${t('Anteriores', 'Previous')}">${icone('seta-esq')}</button>
      <button type="button" data-fila-seta="1" aria-label="${t('Seguintes', 'Next')}">${icone('seta')}</button>
    </div>
  </div>
  <ul class="fila" data-fila-faixa>
    ${outros.map((x) => `<li>${cartao(x, { sizes: '(min-width: 1100px) 300px, 62vw' })}</li>`).join('\n    ')}
  </ul>
</section>` : ''}
</div>`;
};

const pagina = ({ titulo, frase, corpo, classe }) => `<div class="pagina pagina--${classe}">
${cabeca(titulo, frase)}
${corpo}
</div>`;

const rodape = () => `<footer class="rodape">
  <div class="rodape__cima">
  ${rodapeMarca()}
  ${rodapeColunas()}
  </div>
  ${rodapeBase()}
</footer>`;

const precarregar = (pg) => (pg.caminho === '/' ? fotoPreload(CAPA_FOTO, CAPA_SIZES) : '');

export default {
  id: 'b', nome: 'Vitrine', fonte: 'red-hat-display.woff2', corTema: '#8fc799',
  precarregar, cabecalho, rodape, inicio, loja: lojaPg, produto, pagina,
};
