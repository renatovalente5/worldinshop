// As páginas legais (iguais nas duas propostas; noindex e fora do mapa do site). O português vem da legal-comum; o
// inglês é a tradução (prevalece o português). Quem vende fala no plural («nós»): são duas lojas.
// O que faltar na content/marca.json (firma, NIF, morada da sede, email, prazo de envio) aparece «[por confirmar: …]».
// QUANDO O PORTUGUÊS MUDAR (uma legal-comum nova), rever o inglês.
import {
  COMO_SE_FAZ_A_ENCOMENDA, LIVRE_RESOLUCAO, SEM_LIVRE_RESOLUCAO_PERSONALIZADO, FORMULARIO_LIVRE_RESOLUCAO, formularioLivreResolucao, textoGarantia,
  ralHtml, destinatariosHtml, direitosHtml, LIVRO_URL, CNPD_URL,
} from '../legal-comum/index.mjs';
import { MARCA, esc, url, euros, porConfirmar, pagamentosTexto, todosPagamentos, t, L, emIngles } from './util.mjs';

const e = MARCA.empresa;
// quem vende, para o formulário de livre resolução; enquanto faltar algum destes dados, sai o modelo por preencher
const vendedor = e.nome && e.morada && MARCA.email ? { nome: e.nome, morada: e.morada, email: MARCA.email } : null;
const valor = (v, falta) => (typeof v === 'string' && v.trim() ? esc(v.trim()) : porConfirmar(falta));
export const emailHtml = () => (MARCA.email ? `<a href="mailto:${esc(MARCA.email)}">${esc(MARCA.email)}</a>` : porConfirmar(t('email da loja', 'shop email')));
// o prazo de envio (content/marca.json, «prazoEnvio»): o mesmo que os emails das encomendas dizem
const prazo = (falta) => (MARCA.prazoEnvio ? esc(L(MARCA.prazoEnvio)) : porConfirmar(falta));
const paragrafos = (x) => x.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('');

export const identificacao = () => `<ul class="identificacao">
  <li><span>${t('Firma', 'Company')}</span> ${valor(e.nome, t('firma', 'company name'))}</li>
  <li><span>NIF</span> ${valor(e.nif, 'NIF')}</li>
  <li><span>${t('Sede', 'Registered office')}</span> ${valor(e.morada, t('morada da sede', 'registered address'))}</li>
  <li><span>${t('Lojas', 'Shops')}</span> ${MARCA.lojas.map((l) => `${esc(l.nome)}, ${esc(l.morada)}, ${esc(l.cp)}`).join('; ')}</li>
  <li><span>${t('Telefone', 'Phone')}</span> ${esc(MARCA.telefone)} <small>(${t('chamada para a rede móvel nacional', 'call to a Portuguese mobile number')})</small></li>
  <li><span>Email</span> ${emailHtml()}</li>
</ul>`;

const portesTexto = () => t(
  `Envio por CTT para Portugal (continental e ilhas): pelo peso da encomenda, como na <a href="${url('/ajuda/#portes')}">tabela dos portes</a>; grátis a partir de ${euros(MARCA.portesGratis)}. Para a União Europeia: pelo peso da encomenda, como na mesma tabela. Levantar numa das lojas, em Albufeira: sem custos.`,
  `Delivery by CTT within Portugal (mainland and islands): by the weight of the order, as in the <a href="${url('/ajuda/#portes')}">delivery table</a>; free from ${euros(MARCA.portesGratis)}. To the European Union: by the weight of the order, as in the same table. Collection from one of our shops in Albufeira: free.`,
);

// ——— português ———
const TERMOS_PT = () => `
<h2>1. Quem vende</h2>
${identificacao()}
<h2>2. Como se faz a encomenda</h2>
${COMO_SE_FAZ_A_ENCOMENDA({ canal: 'site', pagamentos: todosPagamentos(), linguas: ['português', 'inglês'], urlTermos: url('/termos/'), classe: 'passos-legais' })}
<h2>3. Preços e pagamento</h2>
<p>Os preços são finais, com o IVA incluído. Os portes aparecem no cesto, antes de pagar. Formas de pagamento: ${esc(pagamentosTexto())}. A encomenda fica confirmada com o pagamento.</p>
<h2>4. Entregas</h2>
<p>${portesTexto()}</p>
<p>Enviamos em ${prazo('prazo de envio')} depois do pagamento.</p>
<h2 id="livre-resolucao">5. Direito de livre resolução</h2>
<p>${esc(LIVRE_RESOLUCAO)}</p>
<p>${esc(SEM_LIVRE_RESOLUCAO_PERSONALIZADO)}</p>
<p>Pode dizer-nos por email para ${emailHtml()} ou usar este formulário:</p>
<pre>${esc(vendedor ? formularioLivreResolucao(vendedor) : FORMULARIO_LIVRE_RESOLUCAO)}</pre>
<h2>6. Garantia</h2>
${paragrafos(textoGarantia({ feitoAMao: true }))}
<p>Se a peça chegar partida ou com defeito, diga-nos, com uma fotografia se puder, e resolvemos sem custos para si.</p>
<h2>7. Litígios e reclamações</h2>
${ralHtml({ ambito: 'nacional' })}
<p>Pode também usar o <a href="${LIVRO_URL}" target="_blank" rel="noopener">Livro de Reclamações Eletrónico</a>.</p>`;

const PRIVACIDADE_PT = () => `
<h2>Quem trata os dados</h2>
${identificacao()}
<h2>Que dados e para quê</h2>
<ul>
  <li><strong>Encomendas:</strong> nome, email, telemóvel, morada de entrega e NIF (se o der), para preparar, entregar e faturar a encomenda (execução do contrato e obrigações fiscais). As encomendas ficam guardadas o tempo que a lei obriga; as faturas, 10 anos.</li>
  <li><strong>Pagamentos:</strong> são feitos na Stripe; nós não vemos os dados do cartão.</li>
  <li><strong>Revenda:</strong> o email de quem é revendedor, para lhe enviar o código de entrada e as encomendas de revenda (enquanto for revendedor).</li>
  <li><strong>Mensagens:</strong> o nome, o contacto e o que nos escreve por email, telefone ou Instagram, para responder. Guardamos estas mensagens enquanto fizerem falta para isso.</li>
  <li><strong>Este site</strong> não usa cookies. Para saber quantas visitas tem, contamos as páginas vistas no próprio site, sem guardar nada no seu browser nem o endereço IP: só a página, de onde veio a visita (por exemplo, do Google) e o país (interesse legítimo). O cesto fica guardado só no seu browser (armazenamento local), para não se perder de página para página.</li>
</ul>
<h2>A quem os damos</h2>
${destinatariosHtml({ alojamento: 'cloudflare', encomendas: 'cloudflare', email: 'google', pagamentos: ['stripe'], instagram: true, faturas: true, manutencao: { nome: 'R-Digital' } }, { formato: 'lista' })}
<p>Nas entregas por CTT, o nome, a morada e o telemóvel seguem para os CTT — Correios de Portugal.</p>
<h2>Os seus direitos</h2>
${MARCA.email ? direitosHtml({ email: MARCA.email }) : `<p>Pode exercer os seus direitos (acesso, retificação, apagamento, limitação, portabilidade e oposição) por email para ${emailHtml()}. Se achar que o tratamento não cumpre a lei, pode apresentar queixa à <a href="${CNPD_URL}" target="_blank" rel="noopener">Comissão Nacional de Proteção de Dados</a>.</p>`}`;

// ——— inglês (a tradução; se as duas versões forem diferentes, vale a mais favorável ao cliente) ———
const NOTA_EN = '<p class="aviso-legal">If the language versions ever differ, the one more favourable to you applies.</p>';
const RAL_EN = {
  enquadramento: 'In the event of a consumer dispute, the consumer may turn to an alternative dispute resolution (ADR) entity for consumer disputes. The competent centre is the one for the consumer’s place of residence or for the place where the contract was concluded; in disputes worth up to 5 000 €, arbitration or mediation is mandatory for the trader if the consumer chooses it (Lei n.º 24/96, Article 14(2); Lei n.º 144/2015, Article 18).',
  supletivoNacional: 'for those living outside the areas of the other centres',
  supletivoLocal: 'for those living outside the area of the centre above',
  supletivoLocalVarios: 'for those living outside the areas of the centres above',
  lista: 'The up-to-date list of these entities is on the Portuguese consumer portal,',
  portal: 'Portal do Consumidor',
};
const FORMULARIO_EN = `Withdrawal form
(complete and return this form only if you wish to withdraw from the contract)

— To ${vendedor ? `${vendedor.nome}, ${vendedor.morada}, ${vendedor.email}` : 'World In Shop, [address to be confirmed]'}:
— I/We (*) hereby give notice that I/We (*) withdraw from my/our (*) contract of sale of the following goods (*)/for the provision of the following service (*),
— Ordered on (*)/received on (*),
— Name of consumer(s),
— Address of consumer(s),
— Signature of consumer(s) (only if this form is notified on paper),
— Date

(*) Delete as appropriate.`;

const TERMOS_EN = () => `
${NOTA_EN}
<h2>1. Who is selling</h2>
${identificacao()}
<h2>2. How to place an order</h2>
<ol class="passos-legais" lang="en">
<li>Choose the items and add them to your bag.</li>
<li>Before confirming, you see a summary with the items, the quantities, the total price including VAT and the delivery costs, and you can correct any error.</li>
<li>The order is placed when you press “Order and pay”. You can pay by ${esc(pagamentosTexto())}.</li>
<li>As soon as the payment goes through, you receive the order confirmation by email, with the summary, the time you have to withdraw and the link to these conditions.</li>
<li>The contract is concluded in Portuguese or English. We keep the order and the confirmation for as long as the law requires, and you can ask us for a copy at any time.</li>
<li>The general terms and conditions can be saved and printed: <a href="${url('/termos/')}">general terms and conditions</a>.</li>
</ol>
<h2>3. Prices and payment</h2>
<p>Prices are final and include VAT. Delivery costs are shown in the bag, before you pay. Payment methods: ${esc(pagamentosTexto())}. The order is confirmed once it is paid.</p>
<h2>4. Delivery</h2>
<p>${portesTexto()}</p>
<p>We ship within ${prazo('shipping time')} of payment.</p>
<h2 id="livre-resolucao">5. Right of withdrawal</h2>
<p>You have 14 days to withdraw from the purchase, counting from the day you receive the goods. To withdraw, tell us by email or send the withdrawal form; return the goods within 14 days and we will refund everything, including the standard delivery costs, within 14 days and using the same means of payment (Decreto-Lei n.º 24/2014, Articles 10 to 13).</p>
<p>There is no right of withdrawal for items made to your specifications or clearly personalised — with your name, a text, a photograph, a drawing or your own measurements (Decreto-Lei n.º 24/2014, Article 17(1)). Choosing a colour, a size or a model from the catalogue is not personalisation: in those cases you have the 14 days.</p>
<p>You can tell us by email to ${emailHtml()} or use this form:</p>
<pre>${esc(FORMULARIO_EN)}</pre>
<h2>6. Guarantee</h2>
<p>Goods have a legal guarantee of 3 years from delivery (Decreto-Lei n.º 84/2021). During the first 2 years, a defect is presumed to have already existed at the time of delivery. Each repair adds 6 months to the guarantee of the repaired item.</p>
<p>What is made by hand can vary a little from piece to piece, in colour, size or finish. This does not affect the legal guarantee.</p>
<p>If a piece arrives broken or faulty, tell us, with a photograph if you can, and we will put it right at no cost to you.</p>
<h2>7. Disputes and complaints</h2>
${ralHtml({ ambito: 'nacional', lingua: 'en', textos: RAL_EN })}
<p>You can also use the <a href="${LIVRO_URL}" target="_blank" rel="noopener" lang="pt-PT">Livro de Reclamações Eletrónico</a> (the Portuguese electronic complaints book).</p>`;

const DPF = 'USA: listed on the Data Privacy Framework List (European Commission adequacy decision).';
const PRIVACIDADE_EN = () => `
${NOTA_EN}
<h2>Who processes the data</h2>
${identificacao()}
<h2>What data and what for</h2>
<ul>
  <li><strong>Orders:</strong> name, email, mobile number, delivery address and tax number (NIF, if you give it), to prepare, deliver and invoice the order (performance of the contract and tax obligations). Orders are kept for as long as the law requires; invoices, for 10 years.</li>
  <li><strong>Payments:</strong> they are made with Stripe; we never see your card details.</li>
  <li><strong>Wholesale:</strong> the email address of each reseller, to send the sign-in code and the wholesale orders (for as long as they are a reseller).</li>
  <li><strong>Messages:</strong> your name, your contact details and what you write to us by email, phone or Instagram, so that we can reply. We keep these messages for as long as we need them for that.</li>
  <li><strong>This site</strong> doesn’t use cookies. To know how many visits it gets, we count the pages viewed on the site itself, without storing anything in your browser or keeping your IP address: only the page, where the visit came from (for example, Google) and the country (legitimate interest). Your bag is kept only in your browser (local storage), so that it isn’t lost between pages.</li>
</ul>
<h2>Who we share it with</h2>
<ul class="destinatarios" lang="en">
<li><strong>Cloudflare, Inc.</strong> (USA) — hosting and delivery of the site (Pages/Workers); technical access logs; storing the orders made on the site and sending their emails. ${DPF}</li>
<li><strong>Google LLC (EU contracting entity: Google Ireland Ltd.)</strong> (USA / Ireland) — mailbox (Gmail): the emails you send us and our replies. ${DPF}</li>
<li><strong>Stripe Payments Europe, Ltd. (Ireland) and Stripe, LLC (USA)</strong> — online payments (payment details go directly to Stripe). ${DPF}</li>
<li><strong>Meta Platforms, Inc. (EU contracting party: Meta Platforms Ireland Ltd.)</strong> (USA / Ireland) — Instagram profile and its statistics (joint controllership for “Page Insights”). ${DPF}</li>
<li><strong>Autoridade Tributária e Aduaneira</strong> (Portugal) — invoice details, as the law requires (it is the Portuguese tax authority). No transfer: the data stays in the European Union.</li>
<li><strong>R-Digital</strong> (Portugal) — maintenance of the site and the back office, as a processor (GDPR, Article 28). No transfer: the data stays in the European Union.</li>
</ul>
<p>For deliveries by CTT, your name, address and mobile number go to CTT — Correios de Portugal.</p>
<h2>Your rights</h2>
<p>You can exercise your rights (access, rectification, erasure, restriction, portability and objection) by email to ${emailHtml()}. We reply within one month (GDPR, Article 12(3)). If you believe the processing does not comply with the law, you can lodge a complaint with the Comissão Nacional de Proteção de Dados, the Portuguese data protection authority: <a href="${CNPD_URL}" target="_blank" rel="noopener">cnpd.pt</a>.</p>`;

export const TERMOS = () => ({
  titulo: t('Termos e condições', 'Terms and conditions'),
  frase: t('As condições das compras na World In Shop.', 'The conditions for buying from World In Shop.'),
  html: emIngles() ? TERMOS_EN() : TERMOS_PT(),
});
export const PRIVACIDADE = () => ({
  titulo: t('Política de privacidade', 'Privacy policy'),
  frase: t('Que dados tratamos, para quê, e os seus direitos.', 'What data we process, what for, and your rights.'),
  html: emIngles() ? PRIVACIDADE_EN() : PRIVACIDADE_PT(),
});
