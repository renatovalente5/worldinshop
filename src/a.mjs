// Proposta A «Montra» — segue de perto o exemplo que a Brenda deu (edicoes19deabril.com): fundo branco, uma linha fina
// em cima com a língua, a revenda e o cesto, o logótipo ao centro, as categorias em maiúsculas espaçadas (ficam presas
// em cima ao descer), uma faixa de fotografias da loja, as novidades em grelha de 4 e o rodapé em colunas. Linhas
// retas, cantos retos, botões cor de tinta. Letra: Spline Sans.
import { MARCA, CATEGORIAS, PRODUTOS, NOVIDADES, REVENDA, esc, t, L, url, foto, icone, logotipo, eurosRedondo, produtosDa } from './util.mjs';
import {
  NAV, ligacaoLingua, botaoCesto, grelha, separadores, galeria, compra, relacionados, loja, rodapeBase, rodapeMarca, rodapeColunas,
} from './partes.mjs';

const CAPA = ['cena-made-in-portugal', 'cena-corredor', 'cena-saudade', 'cena-montra', 'cena-imanes', 'cena-neon', 'cena-pratos', 'cena-portas'];
const ALT_CAPA = () => ({
  'cena-made-in-portugal': t('Expositor de brincos e sardinhas com a placa «Made in Portugal»', 'Earring and sardine display with a “Made in Portugal” sign'),
  'cena-corredor': t('O corredor da loja, com prateleiras cheias de cor', 'The shop aisle, with colourful shelves'),
  'cena-saudade': t('Prato pintado com a palavra «Saudade»', 'Plate painted with the word “Saudade”'),
  'cena-montra': t('A entrada da World In Shop, com cerâmica pintada', 'The entrance of World In Shop, with painted ceramics'),
  'cena-imanes': t('Ímanes de madeira pintados com paisagens de Portugal', 'Wooden magnets painted with Portuguese landscapes'),
  'cena-neon': t('Letreiro luminoso «Ética & Sustentável»', 'Neon sign “Ética & Sustentável” (ethical and sustainable)'),
  'cena-pratos': t('Pratos de cerâmica empilhados', 'Stacked ceramic plates'),
  'cena-portas': t('Ímanes com as portas coloridas de Portugal', 'Magnets with Portugal’s colourful doors'),
});

const nav = (pg, troca) => `<ul data-troca="${troca}"${troca === 'nav-topo' ? ' data-separadores' : ''}>
      <li><a href="${url('/loja/')}"${pg.caminho === '/loja/' ? ' aria-current="page"' : ''}>${t('Loja', 'Shop')}</a></li>
      ${NAV().map((n) => `<li><a href="${n.href}"${pg.caminho === `/loja/${n.id}/` ? ' aria-current="page"' : ''}>${esc(n.t)}</a></li>`).join('\n      ')}
    </ul>`;

const cabecalho = (pg) => `<header class="topo" data-topo>
  <div class="topo__barra">
    <div class="topo__acoes">
      <a href="${url('/lojas/')}">${t('As lojas', 'Our shops')}</a>
      <a href="${url('/revenda/')}">${t('Revenda', 'Wholesale')}</a>
      ${ligacaoLingua(pg)}
      ${botaoCesto('topo__cesto')}
    </div>
  </div>
  <div class="topo__marca">
    <button class="topo__menu" type="button" data-menu-abrir aria-expanded="false" aria-controls="gaveta">${icone('menu')}<span class="sr">Menu</span></button>
    <a class="topo__logo" href="${url('/')}" aria-label="World In Shop, ${t('página inicial', 'home page')}">${logotipo()}</a>
    ${botaoCesto('topo__cesto-movel', { texto: false })}
  </div>
  <nav class="topo__nav" aria-label="${t('Loja', 'Shop')}">
    <a class="topo__mini" href="${url('/')}" aria-hidden="true" tabindex="-1">${logotipo({ classe: 'logo logo--mini' })}</a>
    ${nav(pg, 'nav-topo')}
    ${botaoCesto('topo__cesto-preso', { texto: false })}
  </nav>
</header>
<div class="gaveta" id="gaveta" data-gaveta hidden>
  <div class="gaveta__painel" role="dialog" aria-modal="true" aria-label="Menu">
    <button class="gaveta__fechar" type="button" data-menu-fechar aria-label="${t('Fechar', 'Close')}">${icone('fechar')}</button>
    ${nav(pg, 'nav-gaveta')}
    <ul class="gaveta__mais">
      <li><a href="${url('/lojas/')}">${t('As lojas', 'Our shops')}</a></li>
      <li><a href="${url('/revenda/')}">${t('Revenda', 'Wholesale')}</a></li>
      <li><a href="${url('/ajuda/')}">${t('Ajuda', 'Help')}</a></li>
      <li>${ligacaoLingua(pg, 'lingua lingua--gaveta')}</li>
    </ul>
  </div>
</div>`;

const inicio = () => `<section class="faixa" aria-label="${t('Fotografias das lojas', 'Photos of our shops')}" data-fila>
  <ul class="faixa__fila" data-fila-faixa>
    ${CAPA.map((f, i) => `<li>${foto(f, { alt: ALT_CAPA()[f], sizes: '(min-width: 1100px) 34vw, (min-width: 700px) 50vw, 86vw', eager: i < 3, prioridade: i === 0 })}</li>`).join('\n    ')}
  </ul>
  <button class="faixa__seta faixa__seta--esq" type="button" data-fila-seta="-1" aria-label="${t('Anteriores', 'Previous')}">${icone('divisa-esq')}</button>
  <button class="faixa__seta faixa__seta--dir" type="button" data-fila-seta="1" aria-label="${t('Seguintes', 'Next')}">${icone('divisa')}</button>
</section>
<section class="intro">
  <h1 class="intro__titulo">${t('Recordações e artesanato português', 'Portuguese souvenirs and crafts')}</h1>
  <p>${t('Peças feitas em Portugal, escolhidas nas nossas duas lojas em Albufeira.', 'Pieces made in Portugal, chosen in our two shops in Albufeira.')}</p>
  <ul class="intro__factos">
    <li>${icone('carrinha')}${t(`Portes grátis a partir de ${eurosRedondo(MARCA.portesGratis)}`, `Free delivery from ${eurosRedondo(MARCA.portesGratis)}`)}</li>
    <li>${icone('globo')}${t('Envios para a União Europeia', 'Delivery across the EU')}</li>
    <li>${icone('loja')}${t('Levantar em Albufeira', 'Collect in Albufeira')}</li>
  </ul>
</section>
<section class="bloco">
  <h2 class="titulo-linhas"><span>${t('Novidades', 'New in')}</span></h2>
  ${grelha(NOVIDADES, { classe: 'grelha grelha--4', sizes: '(min-width: 1100px) 260px, 50vw' })}
  <p class="bloco__mais"><a class="botao botao--linha" href="${url('/loja/')}">${t('Ver todas as peças', 'See all pieces')}</a></p>
</section>
<section class="bloco revenda-inicio">
  <h2 class="titulo-linhas"><span>${t('Revenda Zaba Zabi', 'Zaba Zabi wholesale')}</span></h2>
  <ul class="revenda-inicio__fotos">${REVENDA.faixa.slice(0, 3).map((f) => `<li>${foto(f.foto, { alt: L(f.alt), sizes: '(min-width: 900px) 200px, 30vw' })}</li>`).join('')}</ul>
  <p class="revenda-inicio__frase">${esc(L(REVENDA.frase))}</p>
  <p class="bloco__mais"><a class="botao botao--linha" href="${url('/revenda/')}">${t('Ver a revenda', 'See wholesale')}</a></p>
</section>
<section class="bloco bloco--lojas">
  <h2 class="titulo-linhas"><span>${t('As nossas lojas', 'Our shops')}</span></h2>
  <div class="lojas">
    ${MARCA.lojas.map((l) => loja(l, { sizes: '(min-width: 900px) 25vw, 40vw' })).join('\n    ')}
  </div>
</section>`;

const cabeca = (titulo, frase, troca = false) => `<header class="cabeca"${troca ? ' data-troca="cabeca"' : ''}>
  <h1>${esc(titulo)}</h1>
  ${frase ? `<p>${esc(frase)}</p>` : ''}
</header>`;

const lojaPg = (cat) => {
  const lista = cat ? produtosDa(cat.id) : PRODUTOS;
  return `<div class="pagina pagina--loja">
${cabeca(cat ? L(cat.nome) : t('Loja', 'Shop'), cat ? L(cat.frase) : t('Todas as peças das nossas lojas.', 'All the pieces from our shops.'), true)}
${separadores(cat?.id)}
<div data-troca="grelha">
  <p class="contagem">${lista.length} ${lista.length === 1 ? t('peça', 'piece') : t('peças', 'pieces')}</p>
  ${grelha(lista, { classe: 'grelha grelha--4', sizes: '(min-width: 1100px) 260px, 50vw', eager: 4 })}
</div>
</div>`;
};

const produto = (p) => {
  const cat = CATEGORIAS.find((c) => c.id === p.cat);
  return `<div class="pagina pagina--ficha">
<nav class="migalhas" aria-label="${t('Está em', 'You are in')}"><a href="${url('/loja/')}">${t('Loja', 'Shop')}</a><span aria-hidden="true">/</span><a href="${url(`/loja/${cat.id}/`)}">${esc(L(cat.nome))}</a></nav>
<div class="ficha">
  ${galeria(p, { modo: 'baixo', sizes: '(min-width: 900px) 560px, 100vw' })}
  ${compra(p)}
</div>
${relacionados(p).length ? `<section class="bloco">
  <h2 class="titulo-linhas"><span>${t('Da mesma categoria', 'From the same category')}</span></h2>
  ${grelha(relacionados(p), { classe: 'grelha grelha--4', sizes: '(min-width: 1100px) 260px, 50vw' })}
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

export default {
  id: 'a', nome: 'Montra', fonte: 'spline-sans.woff2', corTema: '#ffffff',
  cabecalho, rodape, inicio, loja: lojaPg, produto, pagina,
};
