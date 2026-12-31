// O documento HTML de uma página: o <head> (noindex na pré-visualização e nas páginas fora do Google, os dados
// estruturados e as verificações do src/seo.mjs), o cabeçalho, o rodapé e o aviso (o «role=status» que o site.js usa).
import { CFG, MARCA, IMAGENS, esc, t, L, url, urlNa, asset, absoluto, HTML_LANG, OG_LOCALE, emIngles, icone, whatsappUrl } from './util.mjs';
import { VERIFICACOES, foraDoGoogle } from './seo.mjs';

/** Os textos curtos que o site.js mostra (na língua da página). */
const textosJs = () => JSON.stringify({
  juntou: t('Juntou ao cesto', 'Added to your bag'),
  verCesto: t('Ver o cesto', 'View bag'),
  // o stock (16 dez 2026)
  esgotado: t('Esgotado', 'Sold out'),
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
  // os preços de revenda são sem IVA (a Brenda, 16 dez); uma peça sem preço diz-se «sob consulta»
  maisIva: t('+ IVA', '+ VAT'),
  sobConsulta: t('sob consulta', 'on request'),
  codigoEnviado: CFG.api ? t('Se o email {e} estiver autorizado, o código chega lá daqui a pouco.', 'If {e} is authorised, the code will arrive there shortly.') : t('Na versão final, o código chega a {e}.', 'In the final version, the code is sent to {e}.'),
  pedidoEnviado: t('Pedido {p} enviado. Respondemos por email.', 'Order {p} sent. We will reply by email.'),
  semRede: t('Não foi possível ligar (sem internet?). Tente outra vez daqui a pouco.', 'Could not connect (no internet?). Please try again shortly.'),
  abrir: t('A abrir o pagamento…', 'Opening the payment page…'),
  portesCodigo: t('com o código postal', 'with your postcode'),
  portesPais: t('escolha o país', 'choose the country'),
  naoConcluido: t('O pagamento não se concluiu e não se cobrou nada. Os seus dados estão aqui: pode tentar outra vez.', 'The payment was not completed and nothing was charged. Your details are still here: you can try again.'),
  porSaber: t('Não foi possível ver se o pagamento ficou feito. Se pagou, recebe um email com o resumo. Se não, tente outra vez daqui a pouco.', 'We could not check whether the payment went through. If you paid, you will get an email with the summary. If not, please try again shortly.'),
  whatsapp: t('Falar pelo WhatsApp', 'Chat on WhatsApp'),
  // O nome de cada loja, para o «obrigado» de quem levanta na loja (a encomenda só traz o id: i, ii).
  lojas: Object.fromEntries(MARCA.lojas.map((l) => [l.id, L(l.nome)])),
  ob: {
    titulo: t('Obrigado!', 'Thank you!'),
    falta: t('Falta pagar', 'Payment pending'),
    sua: t('A sua encomenda', 'Your order'),
    recebemos: t('{n}recebemos a sua encomenda {e}.', '{n}we have received your order {e}.'),
    paga: t('O pagamento entrou. Enviámos-lhe um email com o resumo.', 'Your payment went through. We have sent you an email with the summary.'),
    mb: t('Falta pagar: use a referência Multibanco abaixo, num multibanco ou na app do seu banco. Quando o pagamento entrar, recebe a confirmação por email.', 'Payment pending: use the Multibanco reference below, at an ATM or in your banking app. When the payment arrives, you will get a confirmation by email.'),
    espera: t('Assim que o pagamento entrar, recebe a confirmação por email.', 'As soon as the payment arrives, you will get a confirmation by email.'),
    loja: t('Avisamos por email quando estiver pronta para levantar na {l}.', 'We will email you when it is ready to collect at {l}.'),
    spam: t('Se não vir o email, espreite no Spam.', "If you can't see the email, check your spam folder."),
    entidade: t('Entidade', 'Entity'), referencia: t('Referência', 'Reference'), valor: t('Valor', 'Amount'), ate: t('Pagar até', 'Pay by'),
    subtotal: 'Subtotal', portes: t('Portes', 'Delivery'), total: 'Total', gratis: t('Grátis', 'Free'),
    un: t('un.', 'pcs'),
    anulada: t('Esta encomenda foi anulada. Se tiver alguma dúvida, fale connosco.', 'This order was cancelled. If you have any questions, get in touch.'),
    expirou: t('O pagamento não se concluiu e a encomenda ficou sem efeito. Não se cobrou nada.', 'The payment was not completed and the order was not placed. Nothing was charged.'),
    falhou: t('O pagamento falhou e não se cobrou nada. Pode tentar outra vez.', 'The payment failed and nothing was charged. You can try again.'),
    reembolsada: t('O pagamento desta encomenda foi devolvido.', 'The payment for this order was refunded.'),
    naoExiste: t('Não encontrámos esta encomenda. Se acabou de encomendar, tem o resumo no seu email.', "We couldn't find this order. If you have just ordered, the summary is in your email."),
    semEncomenda: t('Aqui aparece a sua encomenda logo depois de a fazer.', 'Your order appears here right after you place it.'),
    simples: t('Recebemos a sua encomenda {e}. Enviámos-lhe um email com o resumo.', 'We have received your order {e}. We have sent you an email with the summary.'),
    voltar: t('Voltar à encomenda', 'Back to checkout'),
  },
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
 * @param {object} v o desenho do site (src/b.mjs)
 * @param {{ caminho: string, titulo?: string, descricao?: string, corpo: string, classe?: string, imagem?: string,
 *   foto?: string, tipo?: string, ld?: object[] }} pg  (foto: a fotografia da imagem das partilhas, para as medidas;
 *   ld: os dados estruturados da página, do src/seo.mjs)
 */
/* A CONTAGEM DAS VISITAS (17 dez 2026: a Brenda quer ver as visitas do site no painel, como a Limas'Crafts). Só no site a
 * sério (--previa=nao) e com o Worker das encomendas (CFG.api): o <body> leva data-contar com o /visita, e o site.js
 * manda-lhe um beacon por página carregada (o caminho e de onde a pessoa veio), sem cookies, sem nada guardado no
 * browser e sem o IP (docs/ENCOMENDAS.md, §11). O /visita é do próprio domínio (uma rota do Worker das encomendas): os
 * bloqueadores de anúncios travam a contagem para outro. A pré-visualização e o servidor de ensaio não contam. */
const contarEm = () => (!CFG.previa && CFG.api ? ' data-contar="/visita"' : '');

export function documento(v, pg) {
  const inicio = pg.caminho === '/';
  const titulo = pg.titulo ? `${pg.titulo} — ${MARCA.nome}` : `${MARCA.nome} — ${t('Recordações e artesanato português em Albufeira', 'Portuguese souvenirs and crafts in Albufeira')}`;
  const descricao = pg.descricao || L(MARCA.descricao);
  const imagem = absoluto(pg.imagem || asset('marca/partilha.jpg'));
  // a imagem das partilhas: a da peça (a versão JPEG, que tem a largura «jpg» do manifesto) ou a da marca (1200 × 630)
  const im = pg.foto && IMAGENS[pg.foto];
  const [imW, imH] = im ? [im.jpg, Math.round((im.h * im.jpg) / im.w)] : [1200, 630];
  const aqui = absoluto(url(pg.caminho));
  // fora do Google (src/seo.mjs): noindex, sem canonical e sem as alternativas noutra língua; na pré-visualização,
  // todas as páginas com noindex
  const fora = foraDoGoogle(pg.caminho);
  const robots = CFG.previa ? '<meta name="robots" content="noindex, nofollow">\n' : fora ? '<meta name="robots" content="noindex">\n' : '';
  // as alternativas: o português para quem lê português (de qualquer país) e o inglês para todos os outros (x-default)
  const alternativas = fora ? '' : `<link rel="canonical" href="${esc(aqui)}">
<link rel="alternate" hreflang="pt" href="${esc(absoluto(urlNa(pg.caminho, 'pt')))}">
<link rel="alternate" hreflang="en" href="${esc(absoluto(urlNa(pg.caminho, 'en')))}">
<link rel="alternate" hreflang="x-default" href="${esc(absoluto(urlNa(pg.caminho, 'en')))}">
`;
  const verificacoes = inicio ? VERIFICACOES['google-site-verification'].map((c) => `<meta name="google-site-verification" content="${esc(c)}">\n`).join('') : '';
  const ld = (pg.ld || []).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>\n`).join('');
  return `<!DOCTYPE html>
<html lang="${HTML_LANG[CFG.lingua]}" class="v-${v.id}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descricao)}">
${robots}<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="${v.corTema}">
${alternativas}${verificacoes}<meta property="og:type" content="${pg.tipo || 'website'}">
<meta property="og:site_name" content="${esc(MARCA.nome)}">
<meta property="og:title" content="${esc(pg.titulo || MARCA.nome)}">
<meta property="og:description" content="${esc(descricao)}">
<meta property="og:url" content="${esc(aqui)}">
<meta property="og:image" content="${esc(imagem)}">
<meta property="og:image:width" content="${imW}">
<meta property="og:image:height" content="${imH}">
<meta property="og:locale" content="${OG_LOCALE[CFG.lingua]}">
<meta property="og:locale:alternate" content="${OG_LOCALE[emIngles() ? 'pt' : 'en']}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${asset('marca/favicon.ico')}" sizes="any">
<link rel="icon" type="image/png" sizes="32x32" href="${asset('marca/icone-32.png')}">
<link rel="icon" type="image/png" sizes="192x192" href="${asset('marca/icone-192.png')}">
<link rel="apple-touch-icon" href="${asset('marca/icone-180.png')}">
<link rel="preload" href="${asset(`fontes/${v.fonte}`)}" as="font" type="font/woff2" crossorigin>
${v.precarregar ? v.precarregar(pg) : ''}
<link rel="stylesheet" href="${asset('css/comum.css')}?v=${CFG.versao}">
<link rel="stylesheet" href="${asset(`css/${v.id}.css`)}?v=${CFG.versao}">
<script src="${asset('js/site.js')}?v=${CFG.versao}" defer></script>
${ld}</head>
<body class="pg-${pg.classe || 'pagina'}" data-catalogo="${CFG.base}${emIngles() ? '/en' : ''}/catalogo.json?v=${CFG.versao}" data-cesto-url="${url('/cesto/')}" data-encomenda-url="${url('/encomenda/')}" data-obrigado-url="${url('/encomenda/obrigado/')}" data-api="${esc(CFG.api)}" data-regras="${asset('js/regras.mjs')}?v=${CFG.versao}" data-dados="${asset('dados/catalogo.json')}?v=${CFG.versao}" data-whatsapp-url="${esc(whatsappUrl())}"${contarEm()}>
<a class="saltar" href="#conteudo">${t('Saltar para o conteúdo', 'Skip to content')}</a>
${v.cabecalho(pg)}
<main id="conteudo" tabindex="-1">
${pg.corpo}
</main>
${v.rodape(pg)}
${MARCA.whatsapp ? `<a class="whatsapp" href="${whatsappUrl()}" target="_blank" rel="noopener" aria-label="${t('Falar connosco pelo WhatsApp (abre numa nova janela)', 'Chat with us on WhatsApp (opens in a new window)')}" data-whatsapp>${icone('whatsapp')}</a>` : ''}
<div class="aviso" role="status" aria-live="polite" data-aviso hidden></div>
<script type="application/json" id="textos">${textosJs().replace(/</g, '\\u003c')}</script>
</body>
</html>
`;
}
