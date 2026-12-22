# worldinshop-encomendas — o Worker das encomendas da World In Shop

O contrato (as rotas, o catálogo, a forma da encomenda, os estados, os emails, a revenda, as vars) está em
[`docs/ENCOMENDAS.md`](../../docs/ENCOMENDAS.md). Este Worker segue-o; o que o contrato não dizia está nas
[Decisões](#decisões). A base é o Worker de base das outras lojas, sem os códigos de desconto, e com as duas línguas,
o levantamento nas duas lojas, os portes por peso (continente, ilhas e União Europeia), o PayPal e a revenda.

**Ainda não publicado.**

## O que faz

- `POST /checkout`: refaz as contas com o catálogo publicado (`SITE_URL/assets/dados/catalogo.json`, ou `CATALOGO_URL`;
  só o `contrato: 1`, senão 503) e com `src/lib/regras.mjs` (as mesmas contas do site, importadas), confere o cliente e
  cada linha, compara o total com o que o site mostrou (409 se mudou) e abre a página da Stripe na língua da encomenda,
  só com o meio escolhido (cartão, MB WAY, Multibanco ou PayPal) e os portes numa linha à parte. Devolve
  `{ encomenda, chave, url, total_cents }`.
- `GET /encomenda?e=&c=` (ou `?s=<sessão>`): o que a página «obrigado» mostra, sem dados pessoais, com os nomes na
  língua da encomenda e a referência Multibanco, se houver.
- `POST /encomenda/desistir`: o cliente fecha a encomenda por pagar; a página da Stripe fecha-se.
- `POST /stripe/webhook`: os 6 eventos do contrato, com a assinatura conferida e a idempotência por evento. Um evento
  atrasado nunca rebaixa uma encomenda; pago depois de anulada só avisa a loja. Cada aviso reserva-se antes de sair:
  duas entregas ao mesmo tempo nunca mandam o mesmo email duas vezes. Se um email falhar, responde 500 e a Stripe volta
  a entregar; só se repete o que falhou.
- `/revenda/codigo`, `/revenda/entrar`, `/revenda/precos`, `/revenda/pedido`: a revenda (§8).
- `GET /stock`: as linhas esgotadas, para o site dizer «Esgotado» (§10). O `/checkout` reserva as peças contadas; o
  pagamento desconta-as; o que fica por pagar liberta-as; anulada ou reembolsada depois de paga, voltam.
- `POST /visita`: a contagem das visitas do site (§11): o beacon de cada página do site a sério, sempre 204, contado
  na D1 `VISITAS` depois da resposta (sem cookies e sem o IP). Chega por `worldinshop.pt/visita`, uma rota deste Worker
  no domínio do site; tudo o resto vem pelo workers.dev.
- `/painel/…` (`Authorization: Bearer <PAINEL_SEGREDO>`): a saúde, a lista, a ficha, mudar o estado, as notas, o
  reembolso, a revenda (a lista dos emails, os preços e os pedidos), o stock (ler e mudar as contas) e as visitas
  (os últimos 7, 30 ou 90 dias).

A verdade de cada encomenda está num objeto durável na UE, com escritas que conferem a versão; o KV `ORDERS` é a cópia
que serve a lista, e guarda a revenda. Os emails vão pela Cloudflare (Email Sending, binding `EMAIL`): ao cliente na
língua da encomenda, à loja sempre em português.

Ficheiros: `index.js` (as rotas, o CORS, os travões, o checkout, o webhook), `stock.js` (o stock e o objeto dele),
`visitas.js` (as visitas e a D1 delas; a tabela em `migracoes/`), `validar.js`, `catalogo.js`,
`encomenda.js`, `objecto.js` (os objetos duráveis), `stripe.js`, `email.js` + `email-html.js`, `painel.js`,
`revenda.js`, `http.js`. Sem dependências npm.

## Testar

```sh
cd ~/Websites/worldinshop/worker/encomendas && npm test
```

`node --test`, sem rede: a Stripe, o KV, os objetos, o catálogo e o email são de faz-de-conta. O catálogo dos testes é
`test/catalogo.json`, na forma do §1 (com pesos inventados e sem empresa). O `test/regras.test.mjs` prova as regras
partilhadas (os limites, os portes nas fronteiras, as frases nas duas línguas); o `test/configuracao.test.mjs` confere
o `wrangler.toml` e que não há chaves nem endereços a sério nesta pasta. O script lista os ficheiros
(`test/*.test.mjs`) porque o Node 22 não aceita a pasta.

## Publicar

O wrangler corre-se **sempre de dentro desta pasta e com `--config`**: sem ele, pode apanhar a configuração de outro
projeto numa pasta acima. `--env=""` é a produção (sem ele, o wrangler avisa que há mais de um ambiente). A versão é a
do `publicar.yml` do site.

```sh
cd ~/Websites/worldinshop/worker/encomendas
WR="npx --yes wrangler@4.145.0"
$WR deploy --dry-run --config ./wrangler.toml --env="" --outdir "$TMPDIR/ws-encomendas"   # o pacote, sem publicar
$WR deploy --config ./wrangler.toml --env=""                                              # a produção
$WR deploy --config ./wrangler.toml --env ensaio                                          # o ensaio
```

O pacote leva o `src/lib/regras.mjs` do site: publica-se de uma cópia em dia com o site publicado.

**Antes do primeiro deploy**, os ids que estão a `POR-CRIAR` no `wrangler.toml`: o KV de cada ambiente
(`$WR kv namespace create ORDERS --config ./wrangler.toml --env=""`, e o mesmo com `--env ensaio`) e os quatro
`namespace_id` dos travões (números inteiros únicos na conta da Cloudflare: dois para cada ambiente).

**A D1 das visitas** (`worldinshop-visitas` e `worldinshop-visitas-ensaio`, criadas a 17 dez 2026): numa base nova, a
tabela aplica-se antes do deploy com `$WR d1 migrations apply <nome> --remote --config ./wrangler.toml --env=""` (ou
`--env ensaio`).

**O ensaio** é o mesmo Worker noutro nome (`worldinshop-encomendas-ensaio`), com outro KV e as chaves de teste da
Stripe, para o site a correr no Mac (`http://127.0.0.1:8987`). O catálogo vem do `CATALOGO_URL` dele (um segredo: a
Cloudflare não lê o `127.0.0.1`). **Os emails «à loja» do ensaio vão para a caixa de testes, nunca para a da loja:**
com `ENSAIO = "1"` só escreve ao `STORE_EMAIL` dele; sem esse segredo, não manda email nenhum à loja.

### Segredos

Nunca no repositório. Cada um passa pelo stdin a partir de um ficheiro em `_cliente/segredos/` (fora do git), em cada
ambiente:

```sh
S=~/Websites/worldinshop/_cliente/segredos
tr -d '\n' < $S/STRIPE_SECRET_KEY     | $WR secret put STRIPE_SECRET_KEY     --config ./wrangler.toml --env=""
tr -d '\n' < $S/STRIPE_WEBHOOK_SECRET | $WR secret put STRIPE_WEBHOOK_SECRET --config ./wrangler.toml --env=""
tr -d '\n' < $S/PAINEL_SEGREDO        | $WR secret put PAINEL_SEGREDO        --config ./wrangler.toml --env=""
tr -d '\n' < $S/STORE_EMAIL           | $WR secret put STORE_EMAIL           --config ./wrangler.toml --env=""
tr -d '\n' < $S/REVENDA_SEGREDO       | $WR secret put REVENDA_SEGREDO       --config ./wrangler.toml --env=""
# o ensaio: os seus STRIPE_SECRET_KEY e STRIPE_WEBHOOK_SECRET (de teste), PAINEL_SEGREDO, REVENDA_SEGREDO,
# STORE_EMAIL (a caixa de testes) e CATALOGO_URL, cada um com --env ensaio
```

- `STRIPE_SECRET_KEY`: uma chave restrita (`rk_live_…`; no ensaio, `rk_test_…`) com escrita em Checkout Sessions,
  PaymentIntents (ler a referência Multibanco e cancelá-la numa encomenda anulada) e Charges and Refunds (o reembolso
  pelo painel; só com leitura, o botão diz que a chave não deixa).
- `STRIPE_WEBHOOK_SECRET`: o `whsec_…` do endpoint `/stripe/webhook`.
- `PAINEL_SEGREDO`: o mesmo do painel. Sem ele, `/painel` responde 503.
- `STORE_EMAIL`: a caixa da loja (recebe as encomendas pagas e os pedidos de revenda; é o «Responder para» dos emails
  ao cliente). Sem ele, a produção usa o `loja.empresa.email` do catálogo.
- `REVENDA_SEGREDO`: assina os tokens da revenda (por exemplo `openssl rand -base64 48`). Sem ele, a revenda responde
  503; mudá-lo faz sair toda a gente da revenda.

## O que falta para ligar

1. O build do site a publicar `assets/dados/catalogo.json` (§1), **com o `peso` de cada peça em gramas**: sem peso, uma
   encomenda pelo correio com essa peça não se paga online («sem-peso»); levantar na loja e os portes grátis (≥ 50 €
   em Portugal) funcionam sem ele.
2. Stripe, na conta da loja e no modo de teste:
   - os meios cartão (com Apple Pay e Google Pay), MB WAY, Multibanco e **PayPal** ligados no Dashboard (a sessão
     pede só o meio escolhido: um meio desligado faz a Stripe recusar, e o site recebe 502);
   - os recibos e as instruções do Multibanco desligados (os emails são deste Worker);
   - a chave restrita e o webhook `<endereço do Worker>/stripe/webhook` com os 6 eventos do §9, na versão
     `2026-08-26.dahlia`.
3. Os ids do `wrangler.toml` e os segredos acima, nos dois ambientes.
4. O Email Sending da Cloudflare para `worldinshop.pt`, com o remetente `encomendas@worldinshop.pt`.
5. O PNG do logótipo em `assets/marca/logo-email.png` no site (com 360 px de largura; mostra-se com 180).
6. A revenda: a lista dos emails e os preços postos pelo painel (`PUT /painel/revenda/emails` e `…/precos`).

## Decisões

O que o contrato não dizia, decidido pelo lado mais seguro:

- A frase do 409 nomeia o botão do site, «Encomendar e pagar» (“Order and pay”); o §3 dizia «Pagar» e foi acertado.
- `zonaDe` recebe o catálogo como segundo argumento (a lista dos países da `ue`); `contas` não lança: devolve
  `erro: { chave, linha?, id? }`. As linhas do mesmo `id` somam-se, até 99.
- Para a `ue`, um país fora da lista (ou Portugal) é 400 com `campo: "pais"`; o código postal de fora confere-se só na
  forma (até 12 letras, algarismos, espaços e hífenes).
- Quem levanta na loja não precisa de morada: a morada, o código postal, a localidade e o país gravam-se vazios, e a
  encomenda guarda em `levantar` o nome, a morada e a zona da loja do momento.
- A encomenda leva, além do §5: `stripe.metodo`, `prazo` (nas duas línguas), `empresa`, `levantar`, `avisos`,
  `stripe.multibanco` e o que vem do reembolso. Os `nome` das linhas gravam-se em português; o email e a página
  «obrigado» em inglês usam o nome inglês do catálogo do momento (se a variante saiu, o português).
- A página da Stripe expira em 30 minutos mais 60 s de folga. As fotografias só vão para a Stripe com endereço
  `https://` absoluto (o ensaio local não as manda). A morada, o NIF e o telefone nunca vão para a Stripe.
- Sem emails em «falhou», «expirou» nem «entregue». O «Falta pagar» só sai com a entidade e a referência, no máximo 3
  por endereço por dia. Quem levanta lê «Levantar na loja: Grátis» em vez de portes.
- A revenda: o `/revenda/codigo` responde `{ ok: true }` antes de fazer o trabalho (em `waitUntil`), para o tempo da
  resposta também não dizer quem está na lista; só um email mal escrito leva 400. O código guarda-se em resumo
  (SHA-256), nunca às claras. Cada pedido com token volta a ler a lista. A quantidade vai até 999. Uma peça sem preço de
  revenda no KV vai a «—» e o total estimado conta só as outras (`precos_por_confirmar`). O travão da revenda (5 por
  minuto por IP) vale para as quatro rotas.
- Os travões contam o IPv6 por /64. Além do rate limit da Cloudflare, vale sempre um travão de memória (10 por minuto
  por IP, em cada isolado), que fica sozinho se o da Cloudflare falhar.
