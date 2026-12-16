// O site nos motores de busca (aberto ao Google a 16 dez 2026, a pedido do Renato: «Trata de toda a parte de SEO do
// site»): a posse no Search Console e no Bing Webmaster Tools, a chave do IndexNow, as páginas que ficam fora do Google
// e os dados estruturados (a loja, as duas lojas de Albufeira, as peças e as migalhas). Os códigos são públicos por
// natureza (a meta-etiqueta, o BingSiteAuth.xml e o ficheiro da chave estão no site); o do Bing é o da conta do Renato,
// o mesmo em todos os sites dele.
import { CFG, MARCA, CATEGORIAS, PAISES_UE, L, t, url, asset, absoluto, fotoJpg, instagramUrl, temPreco, HTML_LANG, esgotadaNoBuild } from './util.mjs';

export const VERIFICACOES = Object.freeze({
  // a propriedade https://worldinshop.pt/ no Search Console do Renato (a meta vai só nas duas páginas iniciais)
  'google-site-verification': Object.freeze(['GlPoud650dSUytxA8HZPus5DDApDzLRjB2XiKOZ9dyg']),
  'msvalidate.01': 'DE1BA388910A8DC62D873CAEEF7B2BB8',
});

/** A chave do IndexNow: o site serve-a em /<chave>.txt, e o scripts/indexnow.mjs avisa o Bing (e os outros) depois de
 * publicar. */
export const INDEXNOW = 'ffaf4c9d73bb4f2001a946be13698c8c';

/** As páginas (o caminho português) com noindex e fora do sitemap: o cesto, a encomenda e o obrigado (são de cada
 * pessoa), os legais (não são para quem procura recordações) e a 404. O scripts/testar.mjs confere-as. */
export const FORA_DO_GOOGLE = Object.freeze(['/cesto/', '/encomenda/', '/encomenda/obrigado/', '/termos/', '/privacidade/', '/404.html']);
export const foraDoGoogle = (caminho) => FORA_DO_GOOGLE.includes(caminho);

// ——— os dados estruturados (schema.org, em JSON-LD) ———
const SCHEMA = 'https://schema.org';
/** O @id da loja: a oferta de cada peça e as duas lojas de Albufeira apontam para ele. */
export const idDaLoja = () => `${CFG.site}/#loja`;
const pagina = (caminho) => absoluto(url(caminho));
const morada = (o = {}) => ({ '@type': 'PostalAddress', ...o, addressLocality: MARCA.concelho, addressRegion: 'Faro', addressCountry: 'PT' });
/** Os 14 dias da livre resolução, pelo correio, como dizem os Termos (que não dizem quem paga os portes da devolução:
 * por isso não há returnFees). Vai na loja e em cada oferta: o Google só lê a da própria página (16 dez 2026, o teste
 * das fichas de comerciantes dava-a «em falta» nas peças). */
const devolucoes = () => ({
  '@type': 'MerchantReturnPolicy', applicableCountry: ['PT', ...Object.keys(PAISES_UE)], returnPolicyCountry: 'PT',
  returnPolicyCategory: `${SCHEMA}/MerchantReturnFiniteReturnWindow`, merchantReturnDays: 14,
  returnMethod: `${SCHEMA}/ReturnByMail`, merchantReturnLink: `${pagina('/termos/')}#livre-resolucao`,
});

/** A página inicial: o site e a loja (com a política de devoluções, que vale para todas as peças). */
export function ldInicio() {
  return [
    {
      '@context': SCHEMA, '@type': 'WebSite', '@id': `${CFG.site}/#site`, name: MARCA.nome, alternateName: new URL(CFG.site).host,
      url: pagina('/'), inLanguage: HTML_LANG[CFG.lingua], publisher: { '@id': idDaLoja() },
    },
    {
      '@context': SCHEMA, '@type': 'OnlineStore', '@id': idDaLoja(), name: MARCA.nome, url: pagina('/'),
      logo: absoluto(asset('marca/icone-512.png')), image: absoluto(asset('marca/partilha.jpg')),
      description: L(MARCA.descricao), slogan: L(MARCA.lema), email: MARCA.email, telephone: MARCA.telefoneIntl,
      address: morada(), sameAs: [instagramUrl()], hasMerchantReturnPolicy: devolucoes(),
    },
  ];
}

/** As duas lojas de Albufeira (sem horário: muda com os meses, e a Brenda prefere que se veja no Google). */
export const ldLojas = () => MARCA.lojas.map((l) => {
  const cp = /\b\d{4}-\d{3}\b/.exec(l.cp || '')?.[0];
  return {
    '@context': SCHEMA, '@type': 'Store', '@id': `${pagina('/lojas/')}#loja-${l.id}`, name: l.nome, url: pagina('/lojas/'),
    image: absoluto(fotoJpg(l.foto)), telephone: MARCA.telefoneIntl, email: MARCA.email,
    address: morada({ streetAddress: l.morada, ...(cp ? { postalCode: cp } : {}) }), hasMap: l.mapa,
    parentOrganization: { '@id': idDaLoja() },
  };
});

/** As migalhas (BreadcrumbList): [[nome, caminho português], …], como as que a página mostra. */
export const migalhas = (itens) => ({
  '@context': SCHEMA, '@type': 'BreadcrumbList',
  itemListElement: itens.map(([name, caminho], i) => ({ '@type': 'ListItem', position: i + 1, name, item: pagina(caminho) })),
});
const migalhasDaCategoria = (c) => [[t('Loja', 'Shop'), '/loja/'], [L(c.nome), `/loja/${c.id}/`]];
export const ldCategoria = (c) => [migalhas(migalhasDaCategoria(c))];

/** Uma peça: o produto com a oferta (o preço, a disponibilidade, nova, vendida pela loja) e as migalhas. As peças sob
 * consulta não levam produto (não têm um preço para pagar no site); as que têm tamanhos com preços diferentes levam o
 * intervalo de preços (AggregateOffer). A disponibilidade: «esgotada» se todas as linhas estavam esgotadas quando se
 * construiu (--stock=sim); o site.js acerta-a com o stock de agora. */
export function ldProduto(p, nome) {
  const c = CATEGORIAS.find((x) => x.id === p.categoria);
  const caminho = `/produto/${p.id}/`;
  const ld = [migalhas([...migalhasDaCategoria(c), [nome, caminho]])];
  if (p.sobConsulta || !temPreco(p)) return ld;
  const comum = { priceCurrency: 'EUR', availability: `${SCHEMA}/${esgotadaNoBuild(p) ? 'OutOfStock' : 'InStock'}`, itemCondition: `${SCHEMA}/NewCondition`, url: pagina(caminho), seller: { '@id': idDaLoja() }, hasMerchantReturnPolicy: devolucoes() };
  const precos = (p.tamanhos || []).map((x) => x.preco);
  const offers = p.desde && precos.length
    ? { '@type': 'AggregateOffer', ...comum, lowPrice: Math.min(...precos).toFixed(2), highPrice: Math.max(...precos).toFixed(2), offerCount: precos.length * (p.opcoes?.valores.length || 1) }
    : { '@type': 'Offer', ...comum, price: p.preco.toFixed(2) };
  ld.unshift({
    '@context': SCHEMA, '@type': 'Product', name: nome, description: L(p.frase), image: p.fotos.map((f) => absoluto(fotoJpg(f))),
    sku: p.id, ...(p.marca ? { brand: { '@type': 'Brand', name: p.marca } } : {}), offers,
  });
  return ld;
}
