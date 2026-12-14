// O documento HTML de uma página: o <head> (noindex na pré-visualização), o cabeçalho e o rodapé da proposta, a
// barrinha para trocar de proposta e o aviso (o «role=status» que o site.js usa).
import { CFG, MARCA, esc, t, L, url, urlNa, urlDaProposta, asset, absoluto, HTML_LANG, OG_LOCALE, emIngles, icone, whatsappUrl } from './util.mjs';

const NOMES = { a: 'Montra', b: 'Vitrine' };

/** Os textos curtos que o site.js mostra (na língua da página). */
const textosJs = () => JSON.stringify({
  juntou: t('Juntou ao cesto', 'Added to your bag'),
  verCesto: t('Ver o cesto', 'View bag'),
  remover: t('Tirar', 'Remove'),
  menos: t('Menos um', 'One less'),
  mais: t('Mais um', 'One more'),
  gratis: t('Grátis', 'Free'),
  portesConfirmar: t('[por confirmar: portes]', '[to be confirmed: shipping]'),
  aConfirmar: t('+ portes', '+ shipping'),
  faltam: t('Faltam {v} para os portes grátis em Portugal.', '{v} more for free delivery in Portugal.'),
  temGratis: t('Tem portes grátis em Portugal.', 'You have free delivery in Portugal.'),
  vazio: t('O cesto está vazio.', 'Your bag is empty.'),
  falta: t('Falta preencher', 'Please fill in'),
  ola: t('Olá, {e}. Estes são os preços de revenda.', 'Hello, {e}. These are the wholesale prices.'),
  codigoEnviado: t('Na versão final, o código chega a {e}.', 'In the final version, the code is sent to {e}.'),
  codigoErrado: t('O código não está certo.', 'That code is not right.'),
  emailErrado: t('Escreva um email válido.', 'Please enter a valid email.'),
  nadaPedido: t('Escolha a quantidade de pelo menos uma peça.', 'Choose a quantity for at least one piece.'),
  partilharTitulo: t('O cesto na World In Shop', 'Your bag at World In Shop'),
  ligacaoCopiada: t('Copiei a ligação do cesto: cole-a numa conversa, por exemplo no WhatsApp.', 'Bag link copied: paste it into a chat, for example on WhatsApp.'),
  ligacaoCopiar: t('Copie esta ligação:', 'Copy this link:'),
  cestoRecebido: t('Este é o cesto que lhe enviaram.', 'This is the bag that was shared with you.'),
  minimo: t('{p}: o mínimo são {n} unidades.', '{p}: the minimum is {n} units.'),
  moeda: emIngles() ? 'en' : 'pt',
});

/**
 * @param {object} v a proposta (src/a.mjs, b.mjs)
 * @param {{ caminho: string, titulo?: string, descricao?: string, corpo: string, classe?: string, imagem?: string,
 *   tipo?: string, legal?: boolean }} pg
 */
export function documento(v, pg) {
  const titulo = pg.titulo ? `${pg.titulo} — ${MARCA.nome}` : `${MARCA.nome} — ${L(MARCA.lema)}`;
  const descricao = pg.descricao || L(MARCA.descricao);
  const imagem = absoluto(pg.imagem || asset('marca/partilha.jpg'));
  const aqui = absoluto(url(pg.caminho));
  const propostas = Object.keys(CFG.propostas);
  return `<!DOCTYPE html>
<html lang="${HTML_LANG[CFG.lingua]}" class="v-${v.id}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
${CFG.previa ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="${v.corTema}">
<link rel="canonical" href="${esc(aqui)}">
<link rel="alternate" hreflang="pt-PT" href="${esc(absoluto(urlNa(pg.caminho, 'pt')))}">
<link rel="alternate" hreflang="en" href="${esc(absoluto(urlNa(pg.caminho, 'en')))}">
<meta property="og:type" content="${pg.tipo || 'website'}">
<meta property="og:site_name" content="${esc(MARCA.nome)}">
<meta property="og:title" content="${esc(pg.titulo || MARCA.nome)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${esc(aqui)}">
<meta property="og:image" content="${esc(imagem)}">
<meta property="og:locale" content="${OG_LOCALE[CFG.lingua]}">
<link rel="icon" href="${asset('marca/favicon.ico')}" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="${asset('marca/icone-32.png')}">
<link rel="apple-touch-icon" href="${asset('marca/icone-180.png')}">
<link rel="preload" href="${asset(`fontes/${v.fonte}`)}" as="font" type="font/woff2" crossorigin>
${v.precarregar ? v.precarregar(pg) : ''}
<link rel="stylesheet" href="${asset('css/comum.css')}?v=${CFG.versao}">
<link rel="stylesheet" href="${asset(`css/${v.id}.css`)}?v=${CFG.versao}">
<script src="${asset('js/site.js')}?v=${CFG.versao}" defer></script>
</head>
<body class="pg-${pg.classe || 'pagina'}" data-catalogo="${CFG.base}${emIngles() ? '/en' : ''}/catalogo.json" data-cesto-url="${url('/cesto/')}">
<a class="saltar" href="#conteudo">${t('Saltar para o conteúdo', 'Skip to content')}</a>
${v.cabecalho(pg)}
<main id="conteudo" tabindex="-1">
${pg.corpo}
</main>
${v.rodape(pg)}
${MARCA.whatsapp ? `<a class="whatsapp" href="${whatsappUrl()}" target="_blank" rel="noopener" aria-label="${t('Falar connosco pelo WhatsApp (abre numa nova janela)', 'Chat with us on WhatsApp (opens in a new window)')}" data-whatsapp>${icone('whatsapp')}</a>` : ''}
${propostas.length > 1 ? `<aside class="propostas" aria-label="${t('Propostas de desenho', 'Design proposals')}" data-propostas>
  <span class="propostas__rotulo">${t('Proposta', 'Proposal')}</span>
  ${propostas.map((p) => `<a href="${urlDaProposta(p, pg.caminho)}"${p === v.id ? ' aria-current="true"' : ''}><b>${p.toUpperCase()}</b> ${NOMES[p]}</a>`).join('\n  ')}
</aside>` : ''}
<div class="aviso" role="status" aria-live="polite" data-aviso hidden></div>
<script type="application/json" id="textos">${textosJs().replace(/</g, '\\u003c')}</script>
</body>
</html>
`;
}
