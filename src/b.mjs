// O site (a proposta B «Vitrine», que a Brenda escolheu a 15 dez 2026) — a loja em movimento: a capa é UM vídeo da loja
// (content/capa.json: o vídeo, o enquadramento no computador e no telemóvel, o título e a frase, que o painel edita) com o logótipo branco
// por cima; o cabeçalho fica branco ao descer. No início: as
// categorias numa fila de fotografias 4:5, as novidades numa fila com setas e «Visite-nos». Loja com pastilhas e
// grelha de 3; ficha com as miniaturas ao lado. Cantos suaves, botões em cápsula cor de ferrugem. Letra: Red Hat Display.
import { MARCA, CATEGORIAS, PRODUTOS, NOVIDADES, REVENDA, CAPA, VIDEO, esc, t, L, textoDe, CFG, url, asset, foto, icone, logotipo, produtosDa } from './util.mjs';

// A capa: por baixo, o 1.º fotograma do vídeo (a imagem parada: é o que se vê no telemóvel em poupança de bateria); por
// cima, o vídeo, que entra quando começa a tocar (site.js). As duas com o mesmo enquadramento: object-position no foco e
// scale(zoom) à volta dele (o ponto X% Y% fica no X% Y% da caixa), com os valores do computador a partir de 900 px.
if (!VIDEO) throw new Error('Falta o vídeo da capa (correr python3 scripts/videos.py)');
const enquadramento = (o, nome) => {
  const ok = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
  if (!o || !ok(o.x, 0, 100) || !ok(o.y, 0, 100) || !ok(o.zoom, 1, 3)) throw new Error(`Conteúdo: o enquadramento da capa (${nome}) está estragado`);
  return o;
};
const PC = enquadramento(CAPA.pc, 'pc');
const TL = enquadramento(CAPA.telemovel, 'telemovel');
const VERSOES = [...VIDEO.versoes].sort((a, b) => a.lado - b.lado);
const POSTERS = VERSOES.map((v) => `${asset(`video/${v.poster}`)} ${v.w}w`).join(', ');
const capaMedia = () => {
  const tl = VERSOES[0];
  const pc = VERSOES.at(-1);
  const fontes = `${pc !== tl ? `<source media="(min-width: 900px)" src="${asset(`video/${pc.mp4}`)}" type="video/mp4">` : ''}<source src="${asset(`video/${tl.mp4}`)}" type="video/mp4">`;
  return `<img class="capa__foto" src="${asset(`video/${tl.poster}`)}" srcset="${POSTERS}" sizes="100vw" width="${tl.w}" height="${tl.h}" alt="" decoding="async" fetchpriority="high">
    <video class="capa__video" data-video muted loop playsinline preload="none" aria-hidden="true">${fontes}</video>`;
};
const capaEstilo = () => `--pc-x: ${PC.x}%; --pc-y: ${PC.y}%; --pc-z: ${PC.zoom}; --tl-x: ${TL.x}%; --tl-y: ${TL.y}%; --tl-z: ${TL.zoom}`;
import {
  escolhaLingua, botaoCesto, cartao, grelha, separadores, galeria, compra, relacionados, loja, rodapeBase, rodapeMarca, rodapeColunas,
} from './partes.mjs';
import { assinatura } from './assinatura-r-digital.mjs';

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
  <div class="topo__barra">
    <div class="topo__esq">
      <button class="topo__menu" type="button" data-menu-abrir aria-expanded="false" aria-controls="gaveta">${icone('menu')}<span class="sr">Menu</span></button>
      <nav class="topo__nav" aria-label="${t('Principal', 'Main')}">${navPrincipal(pg)}</nav>
    </div>
    <a class="topo__logo" href="${url('/')}" aria-label="World In Shop, ${t('página inicial', 'home page')}">${logotipo({ classe: 'logo logo--tinta' })}${pg.caminho === '/' ? logotipo({ cor: 'branco', classe: 'logo logo--branco' }) : ''}</a>
    <div class="topo__acoes">
      ${escolhaLingua(pg)}
      ${botaoCesto('topo__cesto', { texto: false })}
    </div>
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

const inicio = () => `<section class="capa" style="${capaEstilo()}">
  <div class="capa__media">
    ${capaMedia()}
  </div>
  <div class="capa__texto">
    <p class="capa__sobre">Albufeira · Algarve</p>
    <h1>${esc(textoDe(CAPA.titulo) || t('Leve Portugal consigo.', 'Take Portugal with you.'))}</h1>
    ${textoDe(CAPA.frase) ? `<p class="capa__frase">${esc(textoDe(CAPA.frase))}</p>` : ''}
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
${cabeca(cat ? L(cat.nome) : t('A loja', 'The shop'), cat ? L(cat.frase) : t('De Portugal e do mundo, escolhido em Albufeira.', 'From Portugal and around the world, chosen in Albufeira.'), true)}
${separadores(cat?.id, { classe: 'separadores pastilhas' })}
<div data-troca="grelha">
  ${grelha(lista, { classe: 'grelha grelha--3', sizes: '(min-width: 1100px) 360px, 50vw', eager: 3 })}
</div>
</div>`;
};

const produto = (p) => {
  const cat = CATEGORIAS.find((c) => c.id === p.categoria);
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
  ${assinatura({ lingua: CFG.lingua })}
</footer>`;

const precarregar = (pg) => (pg.caminho === '/' ? `<link rel="preload" as="image" type="image/webp" imagesrcset="${POSTERS}" imagesizes="100vw" fetchpriority="high">` : '');

export default {
  id: 'b', nome: 'Vitrine', fonte: 'red-hat-display.woff2', corTema: '#8fc799',
  precarregar, cabecalho, rodape, inicio, loja: lojaPg, produto, pagina,
};
