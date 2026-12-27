// As peças que as duas propostas partilham (cada uma arruma-as e pinta-as à sua maneira no seu CSS): o cartão de uma
// peça, a grelha, os separadores da loja, a ficha (fotografias e compra), o cesto, a encomenda, a revenda, as lojas,
// a ajuda e o rodapé de baixo.
import { livroReclamacoes, BOTAO_ENCOMENDA, avisoDe, normalizar } from '../legal-comum/index.mjs';
import {
  MARCA, CATEGORIAS, PRODUTOS, REVENDA, CFG, esc, t, L, textoDe, url, urlNa, foto, icone, preco, euros, temPreco, categoria,
  produtosDa, porConfirmar, pagamentosTexto, fora, instagramUrl, whatsappUrl, telefoneUrl, ANO, emIngles, eurosRedondo, logotipo, PORTES, PAISES_UE, PAGAMENTOS,
  esgotadaNoBuild, LINGUAS, HTML_LANG, porMedida,
} from './util.mjs';
import { emailHtml } from './legal.mjs';

// ——— navegação ———
export const NAV = () => [
  ...CATEGORIAS.map((c) => ({ href: url(`/loja/${c.id}/`), t: L(c.nome), id: c.id })),
];
export const textoBotaoEncomenda = () => t(BOTAO_ENCOMENDA, 'Order and pay');
// ——— a língua no cabeçalho (o Renato, 17 dez 2026): o botão de sempre, com as letras da outra língua («EN» nas páginas
// em português), mas um toque abre uma lista pequena em vez de trocar logo («Estava bem como estava antes, mas ao clicar
// tem de dar o dropdown em vez de mudar logo de lingua»; «não precisa de ocupar espaço desnecessário»). A lista tem só
// «PT» e «EN», cada uma para a mesma página nessa língua; a de agora fica marcada. Abre e fecha sem JS (<details>); o
// site.js fecha-a com Escape e com um toque fora. ———
const NOME_LINGUA = { pt: 'Português', en: 'English' };
export const escolhaLingua = (pg) => {
  const agora = emIngles() ? 'en' : 'pt';
  const outra = agora === 'en' ? 'pt' : 'en';
  const opcoes = LINGUAS.map((l) => `<li><a class="lingua__opcao" href="${urlNa(pg.caminho, l)}" hreflang="${HTML_LANG[l]}" lang="${HTML_LANG[l]}" data-lingua="${l}"${l === agora ? ' aria-current="true"' : ''}>${l.toUpperCase()}<span class="sr"> ${NOME_LINGUA[l]}</span></a></li>`).join('');
  return `<details class="lingua" data-lingua-escolha>
      <summary class="lingua__botao"><span class="sr">${t('Linguagem', 'Language')}: </span><span lang="${HTML_LANG[outra]}">${outra.toUpperCase()}</span></summary>
      <ul class="lingua__lista">${opcoes}</ul>
    </details>`;
};
/** O botão do cesto, com o contador (o site.js põe o número). */
export const botaoCesto = (classe = 'cesto-botao', { texto = true } = {}) =>
  `<a class="${classe}" href="${url('/cesto/')}" aria-label="${t('Cesto', 'Bag')}">${icone('cesto')}${texto ? `<span class="${classe}__texto">${t('Cesto', 'Bag')}</span>` : ''}<span class="${classe}__n" data-cesto-n hidden>0</span></a>`;

// ——— uma peça ———
export const nomeDe = (p) => L(p.nome);
export const urlDe = (p) => url(`/produto/${p.id}/`);
/** O cartão de uma peça: o cartão inteiro é a ligação para a ficha. */
export function cartao(p, { sizes = '(min-width: 1100px) 25vw, 50vw', classe = 'cartao', eager = false } = {}) {
  const cat = categoria(p.categoria);
  // o «Esgotado» (stock, 16 dez 2026): o site.js mostra-o quando todas as linhas da peça estão esgotadas
  const vende = !p.sobConsulta && temPreco(p);
  const esgotado = vende ? `<span class="${classe}__esgotado" data-esgotado${esgotadaNoBuild(p) ? '' : ' hidden'}>${t('Esgotado', 'Sold out')}</span>` : '';
  // a fotografia seguinte (a Brenda, 18 dez 2026, com o pedegalo.shop: «quando se passa pelas fotos dos produtos aquilo
  // vai mostrando a fotografia seguinte»): a 2.ª fotografia da peça, escondida por cima da 1.ª; aparece com o rato por
  // cima do cartão (o CSS) ou enquanto o dedo está nele (o site.js)
  const seguinte = p.fotos[1] ? foto(p.fotos[1], { alt: '', sizes, classe: `${classe}__seguinte`, prioridade: 'baixa' }) : '';
  return `<a class="${classe}" href="${urlDe(p)}" style="--cor:${cat.cor}"${vende ? ` data-peca="${p.id}"` : ''}${seguinte ? ' data-seguinte' : ''}>
  <span class="${classe}__foto">${foto(p.fotos[0], { alt: '', sizes, eager })}${seguinte}${esgotado}</span>
  <span class="${classe}__texto">
    <span class="${classe}__nome">${esc(nomeDe(p))}</span>
    ${p.marca ? `<span class="${classe}__marca">${esc(p.marca)}</span>` : ''}
    <span class="${classe}__preco">${preco(p)}</span>
  </span>
</a>`;
}
export const grelha = (lista, { classe = 'grelha', cartaoClasse = 'cartao', sizes, eager = 0 } = {}) =>
  `<ul class="${classe}" data-grelha>
${lista.map((p, i) => `<li>${cartao(p, { classe: cartaoClasse, sizes, eager: i < eager })}</li>`).join('\n')}
</ul>`;

/** Os separadores da loja: mudam a grelha no sítio (site.js: fetch + pushState), sem saltar para o topo. */
export function separadores(atual, { classe = 'separadores' } = {}) {
  const itens = [{ id: null, t: t('Tudo', 'All'), href: url('/loja/') }, ...CATEGORIAS.map((c) => ({ id: c.id, t: L(c.nome), href: url(`/loja/${c.id}/`) }))];
  return `<nav class="${classe}" aria-label="${t('Categorias', 'Categories')}" data-separadores>
  <ul>${itens.map((i) => `<li><a href="${i.href}"${i.id === atual ? ' aria-current="page"' : ''}>${esc(i.t)}</a></li>`).join('')}</ul>
</nav>`;
}

// ——— a ficha ———
/** As fotografias da ficha: uma faixa que desliza (com os pontos no telemóvel) e as miniaturas. */
export function galeria(p, { modo = 'baixo', sizes = '(min-width: 900px) 50vw, 100vw' } = {}) {
  const n = p.fotos.length;
  const alt = (i) => `${nomeDe(p)}${n > 1 ? ` (${i + 1}/${n})` : ''}`;
  return `<div class="galeria galeria--${modo}" data-galeria>
  <div class="galeria__faixa" data-galeria-faixa${n > 1 ? ` tabindex="0" aria-label="${t('Fotografias', 'Photos')}"` : ''}>
    ${p.fotos.map((f, i) => `<figure class="galeria__foto">${foto(f, { alt: alt(i), sizes, eager: i === 0, prioridade: i === 0 })}</figure>`).join('\n    ')}
  </div>
  ${n > 1 ? `<div class="galeria__minis">
    ${p.fotos.map((f, i) => `<button type="button" class="galeria__mini" data-galeria-mini="${i}" aria-label="${t('Fotografia', 'Photo')} ${i + 1} ${t('de', 'of')} ${n}"${i === 0 ? ' aria-current="true"' : ''}>${foto(f, { alt: '', sizes: '96px' })}</button>`).join('\n    ')}
  </div>` : ''}
</div>`;
}

/* Quem vende a peça, com a morada e o email, e os avisos de segurança (Reg. (UE) 2023/988, art. 19.º). A loja revende
   peças de várias marcas: enquanto não se souber quem fabrica cada uma, a ficha diz quem a vende. O aviso vem do nome da
   peça, para uma vela ou um íman novos o trazerem logo. */
const AVISO_PELO_NOME = [[/\bvelas?\b/, 'vela-enfeitada'], [/\biman(es)?\b/, 'iman']];
function seguranca(p, classe) {
  const e = MARCA.empresa ?? {};
  const nome = normalizar(p.nome.pt);
  const chaves = AVISO_PELO_NOME.filter(([re]) => re.test(nome)).map(([, c]) => c);
  const quem = e.nome && e.morada && MARCA.email
    ? `<p class="${classe}__legal"><b>${t('Vendido por:', 'Sold by:')}</b> ${esc(e.nome)}, ${esc(e.morada)}, ${emailHtml()}</p>` : '';
  return `${quem}${chaves.length ? `
  <p class="${classe}__legal"><b>${t('Atenção:', 'Warning:')}</b> ${esc(t(avisoDe(chaves), avisoDe(chaves, { lingua: 'en' })))}</p>` : ''}`;
}

/* O que diz a etiqueta da peça (os ingredientes, os alergénios, a composição, a origem, quem a fabrica): escreve-o a loja no
   painel. Num alimento lê-se antes de comprar (Reg. (UE) 1169/2011, art. 14.º). */
function etiqueta(p, classe) {
  const texto = String(L(p.etiqueta) || p.etiqueta?.pt || '').trim();
  return texto ? `<p class="${classe}__legal"><b>${t('Na etiqueta:', 'On the label:')}</b> ${texto.split(/\s*\n\s*/).map(esc).join('<br>')}</p>
  ` : '';
}

/** O que se lê e se compra na ficha: nome, preço, uma frase, a quantidade, o botão e as duas linhas da entrega. */
export function compra(p, { classe = 'ficha' } = {}) {
  const cat = categoria(p.categoria);
  // nos alimentos e no que é de lavar ou de pôr na pele, o preço por litro ou por quilo ao lado do preço (o do tamanho escolhido)
  const aPeso = p.categoria === 'sabores' || /\b(sabonete|creme|oleo|gel)s?\b/.test(normalizar(p.nome.pt));
  const medida = (x) => (aPeso ? porMedida(x === p ? p.frase?.pt : x.nome?.pt, x.preco) : '');
  const medidaAgora = p.sobConsulta || !temPreco(p) ? '' : medida(p.tamanhos ? p.tamanhos[0] : p);
  // uma escolha da ficha (o tamanho, com o seu preço; ou a opção: a cor, o modelo, o sabor), em pastilhas
  const escolha = (nome, rotulo, valores, comPreco) => `<fieldset class="tamanhos">
      <legend>${esc(L(rotulo))}</legend>
      <div class="tamanhos__lista">
      ${valores.map((x, i) => `<label class="tamanho"><input type="radio" name="${nome}" value="${x.id}"${comPreco ? ` data-preco="${x.preco}"${medida(x) ? ` data-medida="${esc(medida(x))}"` : ''}` : ''}${x.foto ? ` data-foto="${p.fotos.indexOf(x.foto)}"` : ''}${i === 0 ? ' checked' : ''}><span>${esc(L(x.nome))}</span></label>`).join('\n      ')}
      </div>
    </fieldset>
    `;
  const tamanhos = (p.tamanhos ? escolha('tamanho', p.rotuloTamanho || { pt: 'Tamanho', en: 'Size' }, p.tamanhos, true) : '')
    + (p.opcoes ? escolha('opcao', p.opcoes.rotulo, p.opcoes.valores, false) : '');
  // a peça sob consulta não vai para o cesto: pergunta-se pelo WhatsApp, com o nome da peça já escrito
  const consulta = () => `<p class="${classe}__consulta">${t('Peça sob consulta: pergunte-nos o que há e o preço de cada uma.', 'On request: ask us what we have and the price of each piece.')}</p>
  <a class="botao ${classe}__perguntar" href="${esc(whatsappUrl(t(`Olá! Queria saber o que têm de «${nomeDe(p)}».`, `Hello! I would like to know what you have in “${nomeDe(p)}”.`)))}" target="_blank" rel="noopener">${icone('whatsapp')}<span>${t('Perguntar pelo WhatsApp', 'Ask on WhatsApp')}</span></a>`;
  const form = p.sobConsulta ? consulta() : temPreco(p)
    ? `<form class="${classe}__form" data-juntar data-id="${p.id}">
    ${tamanhos}<div class="quantidade" data-quantidade>
      <button type="button" data-menos aria-label="${t('Menos um', 'One less')}">${icone('menos')}</button>
      <input type="number" name="q" value="1" min="1" max="20" inputmode="numeric" aria-label="${t('Quantidade', 'Quantity')}">
      <button type="button" data-mais aria-label="${t('Mais um', 'One more')}">${icone('mais')}</button>
    </div>
    <button class="botao ${classe}__juntar" type="submit">${icone('cesto')}<span>${t('Adicionar ao cesto', 'Add to bag')}</span></button>
  </form>`
    : `<p class="${classe}__sem-preco">${t('Esta peça entra no cesto quando tiver o preço.', 'This piece can go in the bag once it has a price.')}</p>`;
  return `<div class="${classe}__info">
  <p class="${classe}__cat"><a href="${url(`/loja/${cat.id}/`)}">${esc(L(cat.nome))}</a></p>
  <h1 class="${classe}__nome">${esc(nomeDe(p))}</h1>
  ${p.marca ? `<p class="${classe}__marca">${esc(p.marca)}</p>` : ''}
  <p class="${classe}__preco"><span data-ficha-preco>${p.tamanhos ? euros(p.tamanhos[0].preco) : preco(p)}</span>${medidaAgora ? ` <small data-ficha-medida>${medidaAgora}</small>` : ''}</p>
  <p class="${classe}__frase">${esc(L(p.frase))}</p>
  ${form}
  <ul class="${classe}__linhas">
    <li>${icone('carrinha')}<span>${t(`Portes grátis em Portugal a partir de ${eurosRedondo(MARCA.portesGratis)}`, `Free delivery in Portugal from ${eurosRedondo(MARCA.portesGratis)}`)}</span></li>
    <li>${icone('globo')}<span>${t('Também enviamos para a União Europeia', 'We also deliver to the European Union')}</span></li>
    <li>${icone('loja')}<span>${t('Ou levante numa das lojas, em Albufeira', 'Or collect it from one of our shops in Albufeira')}</span></li>
  </ul>
  ${etiqueta(p, classe)}${seguranca(p, classe)}
</div>`;
}
export const relacionados = (p, n = 4) => PRODUTOS.filter((x) => x.categoria === p.categoria && x.id !== p.id).slice(0, n);

// ——— o cesto ———
// O cesto desenha-o o site.js, depois de ler o catálogo; até lá, o rodapé ficava logo abaixo do título e saltava para
// baixo (16 dez 2026). Este bocadinho corre logo a seguir ao cesto, antes do primeiro desenho da página: sem peças
// guardadas, mostra já «O cesto está vazio.»; com peças, o rodapé espera escondido (.cesto-espera, comum.css) até o
// site.js desenhar o cesto. A chave é a do site.js (CHAVE).
const CESTO_CEDO = "(function(){try{var c=JSON.parse(localStorage.getItem('wis-cesto')||'[]');if(Array.isArray(c)&&c.length)document.body.classList.add('cesto-espera');else document.querySelector('[data-cesto-vazio]').hidden=false}catch(e){}})()";
export const cestoCorpo = () => `<div class="cesto" data-cesto>
  <div class="cesto__vazio" data-cesto-vazio hidden>
    <p>${t('O cesto está vazio.', 'Your bag is empty.')}</p>
    <a class="botao" href="${url('/loja/')}">${t('Ver a loja', 'Browse the shop')}</a>
  </div>
  <div class="cesto__cheio" data-cesto-cheio hidden>
    <ul class="cesto__lista" data-cesto-lista></ul>
    <aside class="cesto__resumo">
      <p class="cesto__linha"><span>${t('Subtotal', 'Subtotal')}</span><b data-cesto-subtotal></b></p>
      <p class="cesto__portes" data-cesto-portes></p>
      <p class="cesto__aviso" data-cesto-esgotado hidden>${t('Há peças esgotadas no cesto: tire-as para continuar.', 'Some items in your bag are sold out: remove them to continue.')}</p>
      <a class="botao botao--largo" href="${url('/encomenda/')}" data-cesto-seguir>${t('Finalizar encomenda', 'Checkout')}</a>
      <a class="cesto__continuar" href="${url('/loja/')}">${t('Continuar a comprar', 'Continue shopping')}</a>
      <button type="button" class="cesto__partilhar" data-cesto-partilhar>${icone('partilhar')}<span>${t('Partilhar o cesto', 'Share this bag')}</span></button>
    </aside>
  </div>
</div>
<script>${CESTO_CEDO}</script>`;

// ——— a encomenda ———
// As contas (os portes pelo peso e pela zona, o total) faz o site.js com as regras do Worker (assets/js/regras.mjs) e o
// catálogo da loja (assets/dados/catalogo.json): o que aqui se mostra é o que se paga.
const campo = (nome, rotulo, { tipo = 'text', auto = '', obrigatorio = true, extra = '' } = {}) =>
  `<label class="campo" data-campo="${nome}"><span>${rotulo}${obrigatorio ? '' : ` <small>(${t('opcional', 'optional')})</small>`}</span><input type="${tipo}" name="${nome}"${auto ? ` autocomplete="${auto}"` : ''}${obrigatorio ? ' required' : ''}${extra}></label>`;
export function encomendaCorpo() {
  const entregas = MARCA.entregas.map((x, i) => `<label class="opcao">
        <input type="radio" name="entrega" value="${x.id}"${i === 0 ? ' checked' : ''}>
        <span class="opcao__texto"><strong>${esc(L(x.nome))}</strong><small>${esc(L(x.frase))}</small></span>
        <span class="opcao__preco" data-entrega-preco="${x.id}">${x.preco === 0 ? t('Grátis', 'Free') : `<small>${t('pelo peso', 'by weight')}</small>`}</span>
      </label>`).join('\n      ');
  const pagamentos = PAGAMENTOS.map((p, i) => `<label class="opcao opcao--curta"><input type="radio" name="pagamento" value="${p.id}"${i === 0 ? ' checked' : ''}><span class="opcao__texto"><strong>${esc(L(p.nome))}</strong>${p.carteiras && MARCA.carteiras ? `<small>${esc(MARCA.carteiras.join(t(' e ', ' and ')))}</small>` : ''}</span></label>`).join('\n      ');
  const paises = Object.entries(PAISES_UE).sort((a, b) => L(a[1]).localeCompare(L(b[1]), emIngles() ? 'en' : 'pt'))
    .map(([id, n]) => `<option value="${id}">${esc(L(n))}</option>`).join('');
  return `<form class="encomenda" data-encomenda data-previa="${esc(t('Esta é a pré-visualização: o pagamento liga-se quando o site for para o ar. Nenhuma encomenda foi enviada.', 'This is a preview: payment is switched on when the site goes live. No order was sent.'))}" novalidate>
  <div class="encomenda__passos">
    <p class="encomenda__aviso" data-encomenda-aviso role="status" hidden></p>
    <fieldset class="passo">
      <legend>${t('Os seus dados', 'Your details')}</legend>
      ${campo('nome', t('Nome', 'Name'), { auto: 'name', extra: ' maxlength="120"' })}
      ${campo('email', 'Email', { tipo: 'email', auto: 'email', extra: ' maxlength="160"' })}
      ${campo('telefone', t('Telemóvel', 'Mobile'), { tipo: 'tel', auto: 'tel', extra: ' maxlength="20"' })}
    </fieldset>
    <fieldset class="passo">
      <legend>${t('Entrega', 'Delivery')}</legend>
      ${entregas}
      <div class="encomenda__loja" data-so-loja hidden>
        <label class="campo" data-campo="loja"><span>${t('Em que loja?', 'Which shop?')}</span><select name="loja">${MARCA.lojas.map((l) => `<option value="${l.id}">${esc(l.nome)}, ${esc(L(l.zona))}</option>`).join('')}</select></label>
      </div>
      <div class="encomenda__morada" data-so-morada>
        <div data-so-ue hidden><label class="campo" data-campo="pais"><span>${t('País', 'Country')}</span><select name="pais" autocomplete="country"><option value="">${t('Escolha o país', 'Choose the country')}</option>${paises}</select></label></div>
        ${campo('morada', t('Morada', 'Address'), { auto: 'street-address', extra: ' maxlength="200"' })}
        <div class="campos-2">
          ${campo('codigoPostal', t('Código postal', 'Postcode'), { auto: 'postal-code', extra: ' maxlength="12"' })}
          ${campo('localidade', t('Localidade', 'Town'), { auto: 'address-level2', extra: ' maxlength="80"' })}
        </div>
      </div>
    </fieldset>
    <fieldset class="passo">
      <legend>${t('Pagamento', 'Payment')}</legend>
      <div class="opcoes-linha">
      ${pagamentos}
      </div>
      ${campo('nif', t('NIF para a fatura', 'Tax number (NIF) for the invoice'), { obrigatorio: false, extra: ' inputmode="numeric" maxlength="11"' })}
    </fieldset>
  </div>
  <aside class="encomenda__resumo">
    <h2>${t('Resumo', 'Summary')}</h2>
    <ul class="resumo__lista" data-resumo-lista></ul>
    <p class="resumo__linha"><span>${t('Subtotal', 'Subtotal')}</span><b data-resumo-subtotal></b></p>
    <p class="resumo__linha"><span>${t('Portes', 'Delivery')}</span><b data-resumo-portes></b></p>
    <p class="resumo__linha resumo__total"><span>Total</span><b data-resumo-total></b></p>
    <p class="resumo__aviso" data-resumo-aviso hidden></p>
    <p class="resumo__nota">${t('Ao encomendar, aceita os', 'By ordering, you accept the')} <a href="${url('/termos/')}">${t('termos e condições', 'terms and conditions')}</a>.</p>
    <button class="botao botao--largo" type="submit" data-encomendar>${icone('cadeado')}<span>${textoBotaoEncomenda()}</span></button>
    <p class="resumo__pagamentos">${esc(pagamentosTexto())}</p>
  </aside>
</form>`;
}

// ——— o obrigado (depois da Stripe): o site.js pergunta ao Worker como está a encomenda ———
export const obrigadoCorpo = () => `<div class="obrigado" data-obrigado>
  <div class="obrigado__corpo" data-obrigado-corpo aria-live="polite"><p>${t('A ver a sua encomenda…', 'Checking your order…')}</p></div>
  <p class="obrigado__voltar"><a class="botao" href="${url('/loja/')}">${t('Voltar à loja', 'Back to the shop')}</a></p>
</div>`;

/* O custo da chamada junto de CADA número que se vê (DL 59/2021, art. 3.º), na língua da página. */
const notaDaChamada = () => `<small>(${t('chamada para a rede móvel nacional', 'call to a Portuguese mobile number')})</small>`;

// ——— a revenda ———
export function revendaCorpo() {
  const pecas = REVENDA.pecas.map((r) => `<li class="revenda__peca" data-revenda-peca="${r.id}">
        <span class="revenda__foto">${foto(r.fotos[0], { alt: L(r.nome), sizes: '(min-width: 900px) 200px, 40vw' })}</span>
        <span class="revenda__texto">
          <strong>${esc(L(r.nome))}</strong>
          ${textoDe(r.frase) ? `<small>${esc(textoDe(r.frase))}</small>` : ''}
          <span class="revenda__minimo">${t('Mínimo', 'Minimum')}: ${r.minimo} ${r.minimo === 1 ? t('unidade', 'unit') : t('unidades', 'units')}${textoDe(r.sortido) ? `, ${esc(textoDe(r.sortido))}` : ''}</span>
          <span class="revenda__precos"><span>${t('Preço de revenda', 'Wholesale price')}: <b data-revenda-preco="${r.id}">${CFG.api ? '…' : `<span class="por-confirmar">[${t('aparece quando o site for para o ar', 'shown when the site goes live')}]</span>`}</b></span>${r.pvp ? `<span>${t('PVP', 'RRP')}: ${euros(r.pvp)}</span>` : ''}</span>
        </span>
        <label class="revenda__q"><span>${t('Quantidade', 'Quantity')}</span><input type="number" min="0" max="999" value="0" inputmode="numeric" name="${r.id}" data-minimo="${r.minimo}" data-nome="${esc(L(r.nome))}"></label>
      </li>`).join('\n      ');
  const contactos = `<ul class="revenda__contactos">
        <li>${icone('telefone')}<span class="revenda__telefone"><a href="${telefoneUrl()}">${esc(MARCA.telefone)}</a> ${notaDaChamada()}</span></li>
        <li>${icone('instagram')}${fora(instagramUrl(REVENDA.instagram), '@' + esc(REVENDA.instagram))}</li>
        <li>${icone('email')}${emailHtml()}</li>
      </ul>`;
  return `<div class="revenda" data-revenda data-previa="${esc(t('Esta é a pré-visualização: o pedido de revenda liga-se quando o site for para o ar. Nada foi enviado.', 'This is a preview: wholesale orders are switched on when the site goes live. Nothing was sent.'))}">
  <ul class="revenda__faixa" aria-label="${t('Peças da Zaba Zabi', 'Zaba Zabi pieces')}">
    ${REVENDA.faixa.map((f) => `<li>${foto(f.foto, { alt: L(f.alt), sizes: '(min-width: 1100px) 180px, (min-width: 760px) 16vw, 33vw' })}</li>`).join('\n    ')}
  </ul>
  <div class="revenda__portas" data-revenda-portas>
    <section class="revenda__porta">
      <h2>${icone('cadeado')}${t('Já é revendedor?', 'Already a reseller?')}</h2>
      <p>${t('Escreva o seu email. Enviamos um código para entrar e ver os preços de revenda.', 'Enter your email. We will send you a code to sign in and see the wholesale prices.')}</p>
      <form class="revenda__form" data-revenda-email novalidate>
        <label class="campo"><span>Email</span><input type="email" name="email" autocomplete="email" required></label>
        <button class="botao" type="submit">${t('Receber o código', 'Get the code')}</button>
      </form>
      <form class="revenda__form" data-revenda-codigo hidden novalidate>
        <label class="campo"><span>${t('Código de 6 algarismos', '6-digit code')}</span><input type="text" name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
        <button class="botao" type="submit">${t('Entrar', 'Sign in')}</button>
        ${CFG.api ? `<p class="revenda__demo">${t('O código chega por email daqui a pouco (espreite também no Spam).', 'The code arrives by email in a moment (check your spam folder too).')}</p>` : `<p class="revenda__demo">${t('Na pré-visualização não se envia nenhum email: escreva 123456.', 'In this preview no email is sent: type 123456.')}</p>`}
      </form>
    </section>
    <section class="revenda__porta">
      <h2>${icone('loja')}${t('Quer ser revendedor?', 'Want to become a reseller?')}</h2>
      <p>${t('Fale connosco. Depois de combinarmos, o seu email passa a entrar aqui.', 'Get in touch. Once we have agreed, your email will be able to sign in here.')}</p>
      ${contactos}
    </section>
  </div>
  <form class="revenda__catalogo" data-revenda-catalogo hidden>
    <div class="revenda__ola"><p data-revenda-ola></p><button type="button" class="ligacao" data-revenda-sair>${t('Sair', 'Sign out')}</button></div>
    <ul class="revenda__lista">
      ${pecas}
    </ul>
    <label class="campo revenda__notas"><span>${t('Notas', 'Notes')} <small>(${t('opcional', 'optional')})</small></span><textarea name="notas" rows="3" maxlength="1000" placeholder="${t('Por exemplo, os modelos de caderno que quer.', 'For example, the notebook designs you want.')}"></textarea></label>
    <button class="botao" type="submit">${t('Enviar o pedido de revenda', 'Send the wholesale order')}</button>
  </form>
</div>`;
}

// ——— as lojas ———
export const loja = (l, { classe = 'loja-cartao', sizes = '(min-width: 900px) 40vw, 100vw' } = {}) => `<article class="${classe}">
  <div class="${classe}__foto">${foto(l.foto, { alt: `${l.nome}, ${L(l.zona)}`, sizes })}</div>
  <div class="${classe}__texto">
    <h3>${esc(l.nome)}</h3>
    <p class="${classe}__zona">${esc(L(l.zona))}</p>
    <p>${esc(l.morada)}<br>${esc(l.cp)}</p>
    <p>${esc(L(MARCA.horario))}${MARCA.horarioConfirmado ? '' : ` ${porConfirmar(t('horário de inverno', 'winter hours'))}`}</p>
    ${fora(l.mapa, `${icone('mapa')}<span>${t('Horário de hoje e como chegar, no Google', "Today's hours and directions, on Google")}</span>`, `class="${classe}__mapa"`)}
  </div>
</article>`;
/* A frase da página das lojas é a dos dados da loja (content/marca.json, fraseLojas: a Brenda muda-a no painel). */
export const LOJAS_TEXTO = () => ({
  titulo: t('As nossas lojas', 'Our shops'),
  frase: textoDe(MARCA.fraseLojas) || t('Visite as duas lojas em Albufeira.', 'Visit our two shops in Albufeira.'),
});
export const lojasCorpo = () => `<div class="lojas">
  ${MARCA.lojas.map((l) => loja(l)).join('\n  ')}
</div>
<ul class="lojas__extra">
  <li>${icone('telefone')}<a href="${telefoneUrl()}">${esc(MARCA.telefone)}</a> ${notaDaChamada()}</li>
  ${MARCA.email ? `<li>${icone('email')}${emailHtml()}</li>
  ` : ''}<li>${icone('instagram')}${fora(instagramUrl(), '@' + esc(MARCA.instagram))}</li>
  <li>${icone('ver')}${fora(MARCA.tourVirtual, t('Visita virtual a uma das lojas', 'Virtual tour of one of our shops'))}</li>
</ul>`;

// ——— a ajuda ———
export const AJUDA = () => ({
  titulo: t('Ajuda', 'Help'),
  frase: t('Como comprar, os portes, o pagamento e as trocas.', 'How to buy, delivery, payment and returns.'),
  seccoes: [
    {
      id: 'comprar', t: t('Como comprar', 'How to buy'), html: `<p>${t(
        'Escolha as peças, junte-as ao cesto e, no fim, diga como quer receber: em casa, por CTT, ou numa das lojas em Albufeira.',
        'Choose your pieces, add them to the bag and, at the end, tell us how you want to receive them: at home by CTT, or from one of our shops in Albufeira.')}</p>` },
    {
      id: 'portes', t: t('Portes e entregas', 'Delivery'), html: `<ul class="lista-entregas">
${MARCA.entregas.map((x) => `  <li><strong>${esc(L(x.nome))}</strong> <span>${esc(L(x.frase))}</span>${x.preco === 0 ? ` <b>${t('Grátis', 'Free')}</b>` : ''}</li>`).join('\n')}
</ul>
<p>${t(`Em Portugal, os portes são grátis a partir de ${eurosRedondo(MARCA.portesGratis)}.`, `In Portugal, delivery is free from ${eurosRedondo(MARCA.portesGratis)}.`)}</p>
${tabelaPortes()}` },
    {
      id: 'pagamento', t: t('Pagamento', 'Payment'), html: `<p>${t(
        `${esc(pagamentosTexto())}, no fim da encomenda. Recebe a confirmação por email.`,
        `${esc(pagamentosTexto())}, at the end of your order. You receive the confirmation by email.`)}</p>` },
    {
      id: 'trocas', t: t('Trocas e devoluções', 'Returns'), html: `<p>${t(
        'Tem 14 dias, a contar da entrega, para desistir da compra.',
        'You have 14 days from delivery to change your mind.')} <a href="${url('/termos/#livre-resolucao')}">${t('Como fazer', 'How to do it')}</a>.</p>
<p>${t('Se uma peça chegar partida, diga-nos com uma fotografia e resolvemos.', 'If a piece arrives broken, send us a photo and we will put it right.')}</p>` },
    {
      id: 'revenda', t: t('Revenda', 'Wholesale'), html: `<p>${t('Tem uma loja? Veja a', 'Do you have a shop? See our')} <a href="${url('/revenda/')}">${t('página da revenda', 'wholesale page')}</a>.</p>` },
  ],
});
/** Os portes pelo peso, uma coluna por zona (content/portes.json). */
const peso = (g) => (g < 1000 ? `${g} g` : `${String(g / 1000).replace('.', emIngles() ? '.' : ',')} kg`);
export const tabelaPortes = () => `<div class="portes">
${PORTES.zonas.map((z) => `  <section class="portes__zona">
    <h3>${esc(L(z.nome))}</h3>
    <ul>${z.escaloes.map((e) => `<li><span>${t('até', 'up to')} ${peso(e.ate)}</span><b>${euros(e.preco)}</b></li>`).join('')}</ul>
    ${z.gratis ? `<p>${t(`Grátis a partir de ${eurosRedondo(MARCA.portesGratis)}`, `Free from ${eurosRedondo(MARCA.portesGratis)}`)}</p>` : ''}
  </section>`).join('\n')}
</div>
<p class="portes__nota">${t('Para encomendas mais pesadas, dizemos os portes por email antes de enviar.', 'For heavier orders, we confirm the delivery cost by email before sending.')}</p>`;
export const ajudaCorpo = () => `<div class="ajuda">
${AJUDA().seccoes.map((s) => `  <section class="ajuda__seccao" id="${s.id}">
    <h2>${s.t}</h2>
    ${s.html}
  </section>`).join('\n')}
</div>`;

// ——— o rodapé (o mesmo conteúdo nas duas; cada proposta arruma-o e pinta-o à sua maneira) ———
// A marca (logótipo, frase, e os ícones do email, do Instagram e do WhatsApp: o envelope à esquerda, onde a Brenda o
// marcou a 18 dez 2026, «como no site da Clarisa») e três colunas curtas: a Loja, a Ajuda e «Lojas e envios» (onde estão as lojas,
// como se envia e como se paga). Sem morada inteira, horário, telefone nem NIF: vivem nas páginas das lojas e nos termos.
export const rodapeMarca = () => `<div class="rodape__marca">
    <a class="rodape__logo" href="${url('/')}" aria-label="World In Shop, ${t('página inicial', 'home page')}">${logotipo({ eager: false })}</a>
    <p>${t('Recordações e artesanato português, em Albufeira.', 'Portuguese souvenirs and crafts, in Albufeira.')}</p>
    <p class="rodape__redes">${MARCA.email ? `<a href="mailto:${esc(MARCA.email)}" aria-label="Email ${esc(MARCA.email)}">${icone('email')}</a>` : ''}<a href="${instagramUrl()}" target="_blank" rel="noopener" aria-label="Instagram @${MARCA.instagram} ${t('(abre numa nova janela)', '(opens in a new window)')}">${icone('instagram')}</a><a href="${whatsappUrl()}" target="_blank" rel="noopener" aria-label="WhatsApp ${t('(abre numa nova janela)', '(opens in a new window)')}">${icone('whatsapp')}</a></p>
  </div>`;
export const rodapeColunas = () => `<nav class="rodape__col rodape__col--loja" aria-label="${t('Loja', 'Shop')}">
    <h2>${t('Loja', 'Shop')}</h2>
    <ul>${CATEGORIAS.map((c) => `<li><a href="${url(`/loja/${c.id}/`)}" style="--cor:${c.cor}">${esc(L(c.nome))}</a></li>`).join('')}<li><a href="${url('/revenda/')}">${t('Revenda', 'Wholesale')}</a></li></ul>
  </nav>
  <nav class="rodape__col rodape__col--ajuda" aria-label="${t('Ajuda', 'Help')}">
    <h2>${t('Ajuda', 'Help')}</h2>
    <ul>${AJUDA().seccoes.slice(0, 4).map((s) => `<li><a href="${url(`/ajuda/#${s.id}`)}">${s.t}</a></li>`).join('')}</ul>
  </nav>
  <div class="rodape__col rodape__col--envios">
    <h2>${t('Lojas e envios', 'Shops & delivery')}</h2>
    <ul class="rodape__envios">
      ${MARCA.lojas.map((l) => `<li>${icone('loja')}<a href="${url('/lojas/')}">${esc(L(l.curto))}</a></li>`).join('\n      ')}
      <li>${icone('carrinha')}<span>${t('Envios para Portugal e para a União Europeia', 'Delivery to Portugal and the European Union')}</span></li>
      <li>${icone('cadeado')}<span>${esc(pagamentosTexto())}</span></li>
    </ul>
  </div>`;

// ——— o rodapé de baixo (igual nas duas): «©» à esquerda, legais à direita ———
export const rodapeBase = (classe = 'rodape') => `<div class="${classe}__base">
  <span class="${classe}__copy">© ${ANO} World In Shop</span>
  <span class="${classe}__legais"><a href="${url('/termos/')}">${t('Termos', 'Terms')}</a> · <a href="${url('/privacidade/')}">${t('Privacidade', 'Privacy')}</a> · ${livroReclamacoes({ variante: 'discreto', texto: t('Livro de Reclamações', 'Complaints Book'), lingua: CFG.lingua === 'en' ? 'en' : 'pt' })}</span>
</div>`;
export const ERRO = () => ({
  titulo: t('Esta página não existe.', 'This page doesn’t exist.'),
  frase: t('Mas as peças continuam todas na loja.', 'But all the pieces are still in the shop.'),
});
