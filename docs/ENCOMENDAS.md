# As encomendas da World In Shop: o contrato entre o site, o Worker e o painel

Escrito a 15 dez 2026, para o lançamento (a Brenda escolheu a B «Vitrine» com um vídeo; a conta da Stripe é a da
loja, já ativa, com o Renato como programador). Vem do contrato de outra loja que já cobra pela Stripe
(o «Worker de base», em dez 2026), com estas diferenças:

- **duas línguas** (PT na raiz, EN em `/en/`): a encomenda guarda a língua e os emails ao cliente vão nela;
- **cada linha do cesto é uma variante** do catálogo (`id`, `id~tamanho`, `id+opção`, `id~tamanho+opção`), com o seu
  preço e o seu peso: não há escolhas livres, textos nem observações por linha;
- **portes pelo peso** (as zonas `pt`, `ilhas` e `ue`), grátis a partir de 50 € em Portugal, e **levantar numa das duas
  lojas** de Albufeira (grátis);
- **quatro meios**: cartão (com o Apple Pay e o Google Pay), MB WAY, Multibanco e PayPal;
- sem códigos de desconto nem descontos de quantidade;
- **a revenda** (a marca dela, Zaba Zabi): entrada por email + código, preços que nunca vão para o repositório (é
  público) e pedidos de revenda sem pagamento (§8).

São três peças, e cada uma constrói-se a partir deste ficheiro:

- **O site** (este repositório, público). O `assets/js/site.js` guarda o cesto no browser em
  `localStorage['wis-cesto']` como `[{ id, q }]`, lê o catálogo publicado (§1), faz as contas com
  `src/lib/regras.mjs` (o build copia-o para `assets/js/regras.mjs`) e fala com o Worker no endereço que o build recebe
  em `--api=` (`<html data-api="…">`). Sem `--api`, o botão de pagar só avisa (a pré-visualização).
- **O Worker das encomendas** (`worker/encomendas/`, Worker `worldinshop-encomendas`; o de ensaio é
  `worldinshop-encomendas-ensaio`, o mesmo código com `--env ensaio`): refaz as contas com o catálogo publicado e o
  `regras.mjs`, grava a encomenda num objeto durável e no KV, abre a página segura da Stripe, ouve os webhooks, manda
  os emails e trata da revenda.
- **O painel** (`renatovalente5/worldinshop-painel`, privado, em `backoffice.worldinshop.pt`): lista e marca as
  encomendas e gere a revenda através do Worker, com o segredo partilhado `PAINEL_SEGREDO`. Nunca lê o KV diretamente.

Os preços andam sempre em cêntimos inteiros no Worker. O preço nunca vem do browser.

## 1. O catálogo que o Worker lê (`SITE_URL/assets/dados/catalogo.json`; `CATALOGO_URL` se vier de outro sítio)

Faz-se no `src/build.mjs`. O Worker só lê o `contrato: 1`; com outro, responde 503 nas encomendas e a
`/painel/saude` diz porquê. Lê-o pela ligação `SITE` ao Worker do site (`worldinshop-site`): um Worker não lê outro
do mesmo workers.dev por fetch (a Cloudflare responde 404), nem um site da mesma zona servido por outro Worker numa
rota. Sem a ligação (ou se ela não responder, como no `wrangler dev`), pela morada, com a cache da Cloudflare a 60 s
(`cacheTtl: 60, cacheEverything: true`).

```json
{
  "contrato": 1,
  "versao": "a1b2c3d",
  "loja": {
    "nome": "World In Shop",
    "prazo": { "pt": "2 a 4 dias úteis", "en": "2 to 4 working days" },
    "pagamentos": ["cartao", "mbway", "multibanco", "paypal"],
    "empresa": { "nome": null, "nif": null, "email": "loja@exemplo.pt" },
    "telefone": "+351 928 371 887",
    "lojas": [
      { "id": "i", "nome": "World In Shop I", "morada": "Rua 5 de Outubro, 71, 8200-109 Albufeira",
        "zona": { "pt": "Baixa de Albufeira", "en": "Albufeira old town" } },
      { "id": "ii", "nome": "World In Shop II", "morada": "Rua Cais Herculano, 6, Albufeira",
        "zona": { "pt": "Praia dos Pescadores", "en": "Fishermen's Beach" } }
    ]
  },
  "produtos": {
    "lata-de-ceramica+vermelho": {
      "nome": { "pt": "Lata de cerâmica (Vermelho)", "en": "Ceramic sardine tin (Red)" },
      "preco_cents": 1490, "peso": 180, "categoria": "ceramica",
      "foto": "/assets/img/lata-ceramica-vermelha-360.webp",
      "url": { "pt": "/produto/lata-de-ceramica/", "en": "/en/product/lata-de-ceramica/" }
    }
  },
  "entrega": {
    "gratis_cents": 5000,
    "gratis_zonas": ["pt", "ilhas"],
    "embalagem": 0,
    "zonas": [
      { "id": "pt", "nome": { "pt": "Portugal continental", "en": "Mainland Portugal" },
        "escaloes": [{ "ate": 500, "preco_cents": 500 }, { "ate": 2000, "preco_cents": 700 }, { "ate": 5000, "preco_cents": 900 }, { "ate": 10000, "preco_cents": 1300 }] },
      { "id": "ilhas", "nome": { "pt": "Açores e Madeira", "en": "Azores and Madeira" },
        "escaloes": [{ "ate": 500, "preco_cents": 500 }, { "ate": 2000, "preco_cents": 700 }, { "ate": 5000, "preco_cents": 1200 }, { "ate": 10000, "preco_cents": 1700 }] },
      { "id": "ue", "nome": { "pt": "União Europeia", "en": "European Union" },
        "escaloes": [{ "ate": 100, "preco_cents": 700 }, { "ate": 250, "preco_cents": 800 }, { "ate": 500, "preco_cents": 1100 }, { "ate": 1000, "preco_cents": 1500 }, { "ate": 2000, "preco_cents": 2300 }] }
    ],
    "paises": { "AT": { "pt": "Áustria", "en": "Austria" }, "…": {} }
  },
  "revenda": {
    "lata-zaba": { "nome": { "pt": "…", "en": "…" }, "minimo": 12, "sortido": { "pt": "sortidas", "en": "assorted" }, "pvp_cents": 450 }
  }
}
```

- `produtos`: só o que se pode pôr no cesto. Uma peça com tamanhos ou opções só entra como variante (a peça-mãe não
  está lá); as peças «sob consulta» e as que não estão no site também não. O `peso` (gramas, inteiro) pode faltar
  enquanto a Brenda não o deu: aí os portes de envio não se calculam (§2).
- `loja.prazo`: o prazo de envio, nas duas línguas, ou `null` enquanto não se sabe (os emails não o dizem).
- `loja.empresa`: quem vende, para o «Vendido por … NIF …» dos emails. Antes de a loja pagar o site, `nome` e `nif`
  vêm a `null` (ficam de fora). **A morada da empresa nunca vai.** As moradas das lojas são públicas (o site mostra-as).
- `entrega.paises`: os 26 países da União Europeia sem Portugal (ISO 3166 alfa-2), com o nome nas duas línguas.
- `revenda`: as peças da revenda com o mínimo de cada uma (10, 12 ou 24) — **sem os preços de revenda** (esses vivem só
  no KV do Worker, §8). O `pvp_cents` (o preço de venda ao público recomendado) pode ser `null`.

## 2. As regras partilhadas (`src/lib/regras.mjs`)

Um módulo ES sem dependências, a mesma conta no site (o build copia-o para `assets/js/regras.mjs`; o `site.js` importa-o)
e no Worker (o wrangler junta-o no pacote). Exporta, pelo menos:

- `LIMITES`: `linhas` 1–50, `qtd` 1–99.
- `zonaDe({ entrega, pais, codigoPostal }, catalogo)` → `'loja' | 'pt' | 'ilhas' | 'ue' | null` (o `catalogo` só
  faz falta para a `ue`, pela lista `entrega.paises`):
  - `entrega: 'loja'` → `'loja'`;
  - `entrega: 'ctt'` → pelo código postal português (`NNNN-NNN`): 1000–8999 `pt`, 9000–9999 `ilhas`; outro → `null`;
  - `entrega: 'ue'` → `'ue'` se `pais` está em `entrega.paises`; senão `null`.
- `codigoPostalPt(texto)` → `'2735-000'` (aceita `2735000`, `2735 000`, `2735-000`) ou `null`.
- `contas(catalogo, { linhas, entrega, pais, codigoPostal, lingua })` → `{ erro: null, linhas: [{ id, nome, qtd,
  unitario_cents, total_cents, peso }], subtotal_cents, peso, portes: { estado, cents, … }, total_cents }` (o `nome` na
  `lingua`; as linhas do mesmo `id` somam-se, até 99). Um cesto que não serve não lança: dá `erro: { chave, linha?, id? }`
  com `chave` `'cesto-vazio'`, `'linhas'`, `'variante'` ou `'qtd'`. `portes.estado` é:
  - `'loja'` (0), `'gratis'` (0; `pt`/`ilhas` com subtotal ≥ `gratis_cents`), `'ok'` (o preço do primeiro escalão com
    `ate ≥ peso`);
  - `'sem-peso'` (alguma linha sem peso, numa entrega por correio), `'acima'` (peso acima do último escalão),
    `'sem-zona'`: nestes três não se paga online (o site diz porquê e mostra o WhatsApp; o Worker recusa com 400).
  - O peso é Σ `peso × qtd` + `embalagem`. Os portes grátis vêm antes do peso: em `pt`/`ilhas` com subtotal ≥ 50 € não
    importa o peso.
- As frases de erro, nas duas línguas (`erro(chave, lingua)`), para o site e o Worker dizerem o mesmo.

Testes em `worker/encomendas/test/regras.test.mjs` (as contas de fronteira: 49,99 € e 50 €, 500 g e 501 g, 2 kg na UE,
ilhas pelo código postal, peça sem peso, variante inexistente, quantidade 0 e 100).

## 3. O que o site envia: `POST /checkout`

```json
{
  "lingua": "pt",
  "linhas": [{ "id": "lata-de-ceramica+vermelho", "qtd": 2 }],
  "entrega": "ctt",
  "loja": null,
  "pagamento": "mbway",
  "cliente": { "nome": "…", "email": "…", "telefone": "…", "nif": "",
               "morada": "…", "codigoPostal": "2735-000", "localidade": "…", "pais": "PT" },
  "total_cents": 3480
}
```

- `lingua`: `pt` ou `en` (outra → `pt`).
- `linhas`: de 1 a 50, cada `id` no `produtos` do catálogo, `qtd` inteiro de 1 a 99; o mesmo `id` duas vezes soma-se.
- `entrega`: `ctt` (Portugal, continental e ilhas, pelo código postal), `ue` (outro país da União Europeia) ou `loja`.
  - `ctt` e `ue`: `morada` (até 200), `codigoPostal` e `localidade` (até 80) obrigatórios; em `ctt` o código postal é
    português e o `pais` grava-se `PT`; em `ue`, `pais` é um dos `entrega.paises` e o código postal tem até 12
    caracteres (letras, algarismos, espaço e hífen).
  - `loja`: `loja` é `i` ou `ii`; a morada ignora-se e não se grava.
- `pagamento`: um dos `loja.pagamentos`. Na Stripe: `cartao` → `card` (com o Apple Pay e o Google Pay), `mbway` →
  `mb_way`, `multibanco` → `multibanco`, `paypal` → `paypal`.
- `cliente`: `nome` obrigatório (até 120); `email` válido; `telefone` 9 a 15 algarismos (aceita `+` e espaços);
  `nif` opcional (português, com o algarismo de controlo certo; vazio aceita-se).
- Portes com `estado` `sem-peso`, `acima` ou `sem-zona` → 400 com a frase das regras e `campo: "entrega"`.

O `total_cents` que o site mostrou serve só para comparar. Se o Worker chegar a outro, responde 409 com
`{ erro: 'Os preços mudaram entretanto. Confirme o total e carregue outra vez em «Encomendar e pagar».' }` (o botão
do site; em inglês na `lingua` `en`, com “Order and pay”). Recusas: 400 `{ erro, campo? }` na língua do pedido. Sem `STRIPE_SECRET_KEY`: 503 «O pagamento no site ainda
não está ligado.».

**Resposta (200):** `{ "encomenda": "WS-20261215-7K2Q9M", "chave": "…", "url": "https://checkout.stripe.com/…", "total_cents": 3480 }`.
O site segue para o `url`. A Stripe volta para:
- bem: `SITE_URL/encomenda/obrigado/?e=<id>&c=<chave>&s={CHECKOUT_SESSION_ID}` (EN: `/en/checkout/thank-you/…`);
- cancelou: `SITE_URL/encomenda/?cancelado=<id>&c=<chave>` (EN: `/en/checkout/?cancelado=…`).

**A sessão da Stripe** (`POST /v1/checkout/sessions`, versão `STRIPE_API_VERSION`):
- `mode: payment`, `locale: pt` ou `en`, `payment_method_types: [o meio]`, `customer_email`, `currency: eur`;
- `client_reference_id` e `metadata.encomenda` = o id; `expires_at` = agora + 31 min;
- uma linha por linha do cesto (o nome na língua, a quantidade e o preço da unidade; a fotografia em `images` com o
  endereço absoluto `SITE_URL + foto`, se houver);
- os portes numa linha à parte («Portes (CTT)», «Portes (União Europeia)»; EN «Shipping (…)»), quando são mais de 0.

O webhook só aceita sessões abertas por este Worker (o índice `session:` e o `metadata`).

**`POST /encomenda/desistir` `{ "e": "<id>", "c": "<chave>" }`**: como no Worker de base (fecha a sessão, passa a
pendente a `expirou` sem emails; se a sessão já estiver completa, `{ estado, feita: true, s }`; sem a chave, 404).
O site espera por esta resposta ANTES de perguntar o que está esgotado e de abrir outra encomenda: a que ficou a meio
ainda guarda as peças da própria pessoa. Sem resposta (ou `pendente`), não diz que não se cobrou nada e tenta outra vez ao
pagar. A prova, no browser: `node scripts/test-voltar.mjs`.

**CORS e travão:** CORS só para `ALLOWED_ORIGINS` (o site a sério; no ensaio, o local). `OPTIONS` nas rotas
públicas. Travões por IP (rate limit bindings): `/checkout` 5 por minuto; `/revenda/*` 5 por minuto.

## 4. O que o site lê: `GET /encomenda?e=<id>&c=<chave>` ou `?s=<sessão>`

Como no Worker de base: só o que a pessoa já sabe (sem email, telefone, morada nem NIF), o primeiro nome, e
`multibanco: { entidade, referencia, validade }` numa pendente à espera da referência. Leva também `lingua`, `entrega`,
`loja` (o id, na entrega `loja`) e `linhas: [{ id, nome, qtd, total_cents }]` (o `nome` na língua da encomenda).

## 5. Onde fica a encomenda

Como no Worker de base: objeto durável por encomenda (jurisdição UE) com escritas que conferem a `versao`,
cópia em `order:<id>` no KV `ORDERS`, índices `session:` e `pi:`, eventos tratados em `evt:`. Ids `WS-AAAAMMDD-XXXXXX`
e chave de 20 caracteres, do alfabeto `23456789ABCDEFGHJKLMNPQRSTUVWXYZ`.

```json
{
  "v": 1, "encomenda": "WS-20261215-7K2Q9M", "chave": "…", "estado": "pendente", "lingua": "pt",
  "entrega": "ctt", "zona": "pt", "loja": null, "pagamento": "mbway",
  "linhas": [{ "id": "lata-de-ceramica+vermelho", "nome": "Lata de cerâmica (Vermelho)", "qtd": 2,
               "unitario_cents": 1490, "total_cents": 2980, "peso": 180 }],
  "subtotal_cents": 2980, "peso": 360, "portes_cents": 500, "total_cents": 3480,
  "cliente": { "nome": "…", "email": "…", "telefone": "…", "nif": "…", "morada": "…", "codigoPostal": "…",
               "localidade": "…", "pais": "PT" },
  "termos": { "pagina": "https://worldinshop.pt/termos/", "aceites_em": "…" },
  "stripe": { "session_id": "cs_…", "payment_intent": "pi_…", "metodo": "mb_way", "pago_em": "…" },
  "historico": [{ "em": "…", "estado": "pendente", "por": "site" }],
  "notas_painel": [], "avisos": {}, "criada_em": "…", "actualizada_em": "…", "versao": 1
}
```

O nome de cada linha grava-se SEMPRE em português (é o que a loja lê); o `/encomenda` e os emails ao cliente em inglês
usam o nome inglês do catálogo do momento, e caem no português se a variante já não existir.

Os estados e as transições são os do Worker de base, com `pronta` e `entregue` só para a entrega `loja` e `enviada` só
para `ctt` e `ue`:

| estado | quem o põe | quando |
|---|---|---|
| `pendente` | Worker | a sessão abriu (com o Multibanco, até a referência ser paga) |
| `paga` | webhook (ou o painel) | o pagamento entrou |
| `pronta` | painel | está pronta para levantar na loja |
| `enviada` | painel | seguiu pelo correio; a nota pode levar o registo |
| `entregue` | painel | foi levantada na loja |
| `anulada` | painel | a loja anulou |
| `reembolsada` | webhook | a Stripe devolveu o dinheiro |
| `falhou` / `expirou` | webhook (ou o desistir) | o pagamento falhou, ou a página fechou sem pagar |

Transições do painel: `pendente` → `paga`|`anulada`; `paga` → `pronta`|`enviada`|`entregue`|`anulada`; `pronta` →
`entregue`|`anulada`; `enviada` → `anulada`; `falhou`|`expirou` → `paga`|`anulada`. `entregue`, `anulada` e
`reembolsada` são finais. Um pagamento atrasado nunca rebaixa um estado; um pagamento numa anulada avisa só a loja;
anular uma pendente fecha a sessão ou cancela a referência Multibanco.

## 6. O que o painel usa (`Authorization: Bearer <PAINEL_SEGREDO>`; sem ele, 401; sem CORS)

As rotas do Worker de base: `GET /painel/saude`, `GET /painel/encomendas?estado=&desde=&ate=&q=&pagina=`,
`GET /painel/encomendas/<id>`, `POST /painel/encomendas/<id>/estado` `{ estado, nota?, por, avisar? }`,
`POST /painel/encomendas/<id>/nota` `{ texto, por }`, `POST /painel/encomendas/<id>/reembolso` `{ por }`.
O resumo da lista leva também `lingua`, `entrega` e `loja`, e em cada linha o `id` (é por ele que o painel mostra a
fotografia; as encomendas de antes de 25 dez 2026 não o têm). Mais as da revenda (§8), as do stock (§10) e a das
visitas (§11).

**Todas de uma vez:** `GET /painel/exportar?cursor=` → `{ encomendas: [inteiras…], cursor }`, para o ficheiro que a loja
descarrega no painel. Vêm 40 de cada vez, pela ordem do número, cada uma como está nesse momento; pede-se outra vez com o
`cursor` que veio, até ele vir `null`. Se uma não se conseguir ler, falha o pedido inteiro: não sai um ficheiro com
encomendas a menos. A lista do KV atrasa-se até um minuto, e uma encomenda acabada de fazer pode ainda não vir. Os pedidos
da revenda (§8) não vão neste ficheiro.

**O reembolso** pede-se à Stripe, e o estado muda no webhook. Se a Stripe recusar, responde 409 com a razão, e pode
pedir-se outra vez. Um que falha depois de pedido (`refund.failed`: o banco recusou-o, ou o saldo não chegou) não muda o
estado nem o stock. Fica em `stripe.reembolsos_falhados` (`[{ id, valor_cents, em, razao }]`) e no histórico, avisa a
loja, e o `stripe.reembolso` passa a `estado: "failed"`: o painel deixa de o dar como pedido.

## 7. Emails (pela Cloudflare, o binding `EMAIL`)

- Texto e HTML com os mesmos factos, curtos: só os artigos, o total,
  a entrega, o prazo e uma ligação para os Termos (sem PDF). No topo o logótipo (`LOGO_URL`, PNG); as cores da
  B: verde-salva `#8FC799`, verde escuro `#3B6D44`, tinta `#1C1B17`. O site fala por «nós» e trata o cliente por
  «você» (EN: «we»/«you»).
- **Ao cliente, na língua da encomenda:** «Encomenda paga» (os artigos, o total, os portes, a entrega — a morada, ou a
  loja onde levantar com a morada e «avisamos quando estiver pronta» —, o prazo de envio se houver, os 14 dias para
  desistir numa frase sem empurrar, a ligação para os Termos e «Vendido por …» quando houver empresa); «Falta pagar»
  (a referência Multibanco, uma vez, com o travão de emails por endereço e por dia); «Enviada» (com a nota do
  registo); «Pronta para levantar» (a loja, a morada e o horário: «confirme o horário no Google»); «Reembolso feito»;
  «Encomenda anulada».
- **À loja** (`STORE_EMAIL`, ou `loja.empresa.email`), sempre em português: «Nova encomenda paga» (tudo para a fazer:
  as peças com as variantes, o cliente com o nome, o telefone e o email que se tocam, a entrega e a morada ou a loja,
  o NIF, a língua do cliente); os avisos raros (pagamento depois de anulada, reembolso feito, e o que falhou, para a
  loja o devolver de outra forma).
- **Endereços:** remetente «World In Shop» <`FROM_EMAIL`> (`encomendas@worldinshop.pt`); ao cliente, «Responder para»
  é o email da loja; à loja, «Responder para» é o cliente.

## 8. A revenda (Zaba Zabi)

Quem revende entra com o email (tem de estar na lista que a loja autorizou) e um código de 6 algarismos que chega por
email; vê os preços de revenda e manda um pedido (sem pagamento: a loja responde por email). **Os preços de revenda e
a lista de emails vivem só no KV do Worker** (`revenda:precos` = `{ "<id>": cents }`, `revenda:emails` =
`[{ "email": "…", "nome": "…", "desde": "…" }]`), nunca no repositório.

- `POST /revenda/codigo` `{ email, lingua }` → sempre 200 `{ ok: true }` (não diz se o email está autorizado). Se
  estiver: um código de 6 algarismos em `revenda-codigo:<email>` (TTL 15 min, no máximo 5 tentativas), mandado por
  email na língua. No máximo 3 códigos por email por hora.
- `POST /revenda/entrar` `{ email, codigo }` → 200 `{ token, email, expira }` (token assinado com HMAC-SHA256 e o
  segredo `REVENDA_SEGREDO`, 30 dias) ou 400 «O código está errado ou já não vale. Peça outro.». Gasta o código.
- `GET /revenda/precos` (`Authorization: Bearer <token>`) → `{ email, precos: { "<id>": cents } }`; um email que saiu
  da lista deixa de entrar (401) mesmo com um token válido.
- `POST /revenda/pedido` (`Authorization: Bearer <token>`) `{ linhas: [{ id, qtd }], notas, lingua }` → confere cada
  `id` em `revenda`, a `qtd` 0 ou ≥ `minimo`, pelo menos uma linha, `notas` até 1000; grava `revenda-pedido:<id>`
  (`ZZ-AAAAMMDD-XXXXXX`) e manda à loja «Pedido de revenda» (as peças, as quantidades, os preços de revenda e o total
  estimado; «Responder para» o revendedor) e ao revendedor a cópia na língua dele. → 200 `{ pedido }`.
- Painel: `GET /painel/revenda` → `{ emails, precos, pedidos: [os 50 últimos] }`; `PUT /painel/revenda/emails`
  `{ emails, por }`; `PUT /painel/revenda/precos` `{ precos, por }` (só ids que estão em `revenda` no catálogo; cêntimos
  inteiros > 0).

## 9. Vars e segredos

**Vars** (`worker/encomendas/wrangler.toml`): `SITE_URL` (`https://worldinshop.pt`, desde 15 dez 2026;
antes, o workers.dev do `worldinshop-site`), `ALLOWED_ORIGINS` (os dois: a pré-visualização continua a poder pagar), `LOGO_URL` (`SITE_URL/assets/marca/logo-email.png`), `FROM_EMAIL` (`encomendas@worldinshop.pt`),
`STRIPE_API_VERSION` (`2026-08-26.dahlia`, a das outras lojas).

**Segredos** (nunca no repositório; pelo stdin a partir de `_cliente/segredos/`): `STRIPE_SECRET_KEY` (chave restrita),
`STRIPE_WEBHOOK_SECRET`, `PAINEL_SEGREDO`, `STORE_EMAIL`, `REVENDA_SEGREDO`. No ensaio há também `CATALOGO_URL` e os
seus próprios `PAINEL_SEGREDO` e `STORE_EMAIL` (a caixa de ensaio, nunca a da loja); `ENSAIO = "1"`.

**Ligações:** KV `ORDERS`; o serviço `SITE` (o Worker `worldinshop-site`, para o catálogo); objetos duráveis `Encomenda`, `Contador` e `Stock` (SQLite, jurisdição UE; o `Stock` desde a migração `v2`); rate limits
`TRAVAO_CHECKOUT`, `TRAVAO_REVENDA` e `TRAVAO_VISITAS`; a D1 `VISITAS` (`worldinshop-visitas`; no ensaio,
`worldinshop-visitas-ensaio`); `send_email` `EMAIL` só com o `FROM_EMAIL`.

**Endereços:** o workers.dev (`workers_dev = true`: o `--api` do site e o webhook da Stripe) e a rota
`worldinshop.pt/visita`, só para a contagem das visitas (§11). **Registos:** só as linhas do código (`console.*`), sem a
de cada pedido (`invocation_logs = false`, §11).

**Eventos do webhook:** `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
`checkout.session.async_payment_failed`, `checkout.session.expired`, `payment_intent.requires_action`,
`charge.refunded`, `refund.failed`.

## 10. O stock (pedido da Brenda a 16 dez 2026)

Quantas há de cada **linha do catálogo** (o id do §1: a peça, ou a variante `peça~tamanho+opção`). **Só se conta o que
a loja contou:** uma linha sem número vende-se sempre, como antes. A 0, a peça fica no site com «Esgotado» (não sai).

- **Onde vive:** num objeto durável só (`Stock`, o nome `loja`; `worker/encomendas/stock.js`): as contas
  (`{ "<linha>": n }`, de 0 a 99999), as reservas das encomendas por pagar (`{ "<encomenda>": { linhas, ate } }`) e o
  passo de cada encomenda (`enc:<id>`: `reservada`, `vendida`, `libertada` ou `reposta`). Um pedido de cada vez: a
  última peça vai para um só.
- **O ciclo de uma encomenda**, pelo estado dela (cada passo faz-se uma vez, por mais que se repita):
  - `POST /checkout` **reserva** as linhas contadas antes de abrir a página da Stripe, por 41 minutos. Se uma já não
    chega (as contas menos as reservas das outras), **409** `{ erro, campo: "stock", esgotados: [{ id, ha }] }`, com a
    frase `esgotado` (««{nome}» esgotou entretanto. Tire essa peça do cesto para continuar.») ou `poucas` («De «{nome}» só há
    {n}. Mude a quantidade para continuar.»), e nada se grava. Se o stock não responder (uma avaria), vende-se como
    antes. A página da Stripe que não abre, ou a encomenda que não se grava, largam a reserva.
  - `pendente` com a referência Multibanco: a reserva dura até a referência deixar de valer, mais uma hora (sem
    validade, 8 dias).
  - `paga`, `pronta`, `enviada`, `entregue` (pela Stripe ou marcada à mão no painel): **desconta** das contas (nunca
    abaixo de 0) e a reserva sai.
  - `expirou`, `falhou` (e o «desistir»): a reserva sai; as contas ficam.
  - `anulada` ou `reembolsada`: antes de paga, a reserva sai; depois de paga, **volta às contas** o que se descontou.
  - O webhook acerta o stock em cada entrega, mesmo sem mudança; se o stock falhar, responde 500 (a Stripe volta a
    entregar; os emails já mandados não se repetem).
- **`GET /stock`** (o site; CORS das `ALLOWED_ORIGINS`, e sem Origin para o build) → `{ esgotados: ["<linha>", …] }`:
  as linhas contadas sem nada além do reservado. Sem as contas. `Cache-Control: public, max-age=15`; o Worker guarda a
  resposta 10 s.
- **Painel:** `GET /painel/stock` → `{ contas, reservado }`; `PUT /painel/stock` `{ mudancas: [{ id, antes, depois }],
  por }` → `{ contas, reservado, ajustadas }`. `antes` é o que o painel tinha lido; se entretanto mudou (uma venda), a
  mudança soma-se por cima (leu 5, escreveu 6, vendeu-se uma: ficam 5, e vem em `ajustadas`). `depois: null` deixa de
  contar a linha. `/painel/saude` diz `stock: true` com a ligação.

## 11. As visitas (pedido da Brenda a 17 dez 2026)

O mesmo contador da Limas'Crafts: números exatos, **sem cookies, sem nada guardado no browser e sem guardar o IP**.

- **O site:** só no site a sério (o build com `--previa=nao` e com `--api`), o `<body>` leva `data-contar="/visita"`,
  e o `site.js` manda, uma vez por página carregada, um `navigator.sendBeacon` em `text/plain` com `{ c, o }`: o
  caminho da página (`location.pathname`) e o nome do sítio de onde a pessoa veio (o `hostname` do
  `document.referrer`; `''` sem ele; o do próprio site, se recarregou ou voltou atrás: não é outra visita). Nada com
  `navigator.webdriver`; nunca estraga a página. A pré-visualização não conta. A prova: `node scripts/test-visitas.mjs`.
- **O endereço** (desde 22 dez 2026): `https://worldinshop.pt/visita`, no próprio domínio, por uma rota do Worker das
  encomendas (`[[routes]]` no `wrangler.toml`; ganha à `worldinshop.pt/*` do `worldinshop-site` por ser mais
  específica). Antes ia para o workers.dev, que é outro domínio, e os bloqueadores de anúncios travavam-no (a regra
  `$ping,third-party` da EasyPrivacy, no uBlock e no Brave): essas visitas não contavam. Com uma rota no ficheiro, o
  `workers_dev = true` tem de estar escrito, ou o wrangler desliga o endereço do checkout e do webhook.
- **`POST /visita`** (CORS das `ALLOWED_ORIGINS`; `worker/encomendas/visitas.js`): responde **sempre 204**, depressa, e
  conta depois da resposta (`ctx.waitUntil`). Não contam: os robôs (e os pedidos sem `User-Agent`), um corpo acima de
  1 KiB ou que não é `{ c, o }`, um caminho com `?`, `#`, letras de fora ou mais de 150 caracteres, e quem passa do
  travão `TRAVAO_VISITAS` (60 por minuto por IP; no IPv6, a rede /64). O IP é só a chave do travão: não se guarda nem
  vai para os registos. O `wrangler.toml` tem `[observability.logs]` com `invocation_logs = false`: sem isso, a
  Cloudflare guardava até 7 dias uma linha por pedido, com os cabeçalhos e o IP (`cf-connecting-ip`). Ficam as linhas do
  código (`console.*`), que levam a rota e nunca os cabeçalhos.
- **A D1** (`VISITAS`; a tabela em `worker/encomendas/migracoes/0001_visitas.sql`): uma linha por **dia de Lisboa,
  caminho, origem e país**, com `paginas` (cada página vista) e `visitas` (as páginas a que se chegou de fora). A
  origem é o nome do sítio em minúsculas, sem `www.` (`direto` sem referrer; `outro` para um nome estranho). Quem vem
  do próprio site (o `SITE_URL` e as `ALLOWED_ORIGINS`, com e sem `www.`), o abre a partir do painel
  (`backoffice.<domínio>`) ou do da R-Digital (`painel.r-digital.pt`), ou volta de uma página de pagamento (Stripe,
  PayPal) está a andar pelo site: conta a página, não a visita, com a origem `''`. O país é o `request.cf.country`
  (`XX` quando não se sabe).
- **Painel:** `GET /painel/visitas?dias=7|30|90` → `{ dias, desde, ate, inicio, total: { visitas, paginas }, porDia:
  [{ dia, visitas, paginas }], paginas: [{ caminho, paginas, visitas }], origens: [{ origem, visitas }], paises:
  [{ pais, visitas }] }`: os últimos N dias até hoje (Lisboa), todos os dias com zeros; até 40 páginas (por páginas
  vistas), 10 origens e 10 países (por visitas, sem a navegação interna). `inicio` é o primeiro dia contado (null sem
  nada). Outros dias: 400; sem a D1 ou com ela em baixo: 503 («As visitas não estão disponíveis agora.»).
