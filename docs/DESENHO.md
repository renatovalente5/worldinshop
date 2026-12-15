# World In Shop — o desenho do site (para quem constrói)

Loja de recordações e artesanato português com duas lojas em Albufeira (World In Shop I, Rua 5 de Outubro; World In
Shop II, Praia dos Pescadores). Clientes: sobretudo turistas. Dona: Brenda (fala pelo WhatsApp com o Renato).

## O que ela pediu (WhatsApp, 11 dez 2026)

- Loja online «na mesma onda» da Limas'Crafts, com pagamento online, mas **«linhas mais retas e menos rococós»**,
  «o mais simples e direto». Backoffice simples.
- **Português e inglês.**
- **Portes grátis acima de 50 €** (nacional). Sem cupões por agora. **Só produtos sempre em stock.**
- Exemplo dela: edicoes19deabril.com (fundo branco, logótipo ao centro, menu em maiúsculas centrado, linhas finas,
  rodapé em colunas, página de Revendedores com entrada).
- **Revenda** (a marca dela, Zaba Zabi): página à parte, preços NÃO públicos; quem quer revender tem de lhe pedir
  primeiro. Proposta: o revendedor dá o email, recebe um código por email e entra (o email tem de estar autorizado no
  backoffice).

## O que ela pediu ao ver as propostas (WhatsApp, 14 dez 2026)

- **Capa da B:** via-a parada (o telemóvel em poupança de bateria não deixa o vídeo começar). A imagem parada passou a
  ser a 1.ª fotografia da A («Made in Portugal»); o vídeo entra por cima quando começa a dar.
- **Revenda:** uma faixa com fotografias das peças Zaba Zabi no cimo da página (`revenda.json`, «faixa»), e a revenda
  também na página inicial (nas duas: na B numa faixa verde-clara, na A a preto e branco).
- **Peças e preços** que ela mandou com fotografias (`scripts/fotos-cliente.py`: quadradas e sem a marca «Dola AI» da
  aplicação dela). A travessa (mini e pequena) e a andorinha (pequena, média e grande) têm **tamanhos com preço**:
  escolhe-se na ficha e cada tamanho é uma linha à parte no cesto (`id~tamanho`). Os preços de revenda da Zaba Zabi
  são outros: ela manda-os.
- **Botão do WhatsApp** em todas as páginas (o 928 371 887, confirmado por ela); sai quando chega o rodapé, que tem o
  ícone ao lado do Instagram.
- **Envios para a União Europeia**, com **os portes da Limas'Crafts** («trabalhamos com os mesmos preços»): a tabela
  pelo peso em `content/portes.json` e na ajuda. Grátis a partir de 50 € em Portugal continua. As peças ainda não têm
  peso: até terem, o pedido mostra os portes a confirmar.
- **Mais verde na B** («está um pouco preto e branco»): o verde-salva das andorinhas do ícone, escuro nos botões
  (`#3B6D44`) e muito claro nas caixas, na faixa da revenda e no rodapé. A A fica a preto e branco. Ela gostou («está
  melhor assim com o verde») e pediu **o logótipo ao meio** no cabeçalho da B: o menu à esquerda, a língua e o cesto
  à direita. E **o cabeçalho verde** («gosto muito de cor»): verde-salva `#8FC799`, a cor das andorinhas sem escurecer,
  com o logótipo a tinta; no início fica transparente por cima da fotografia até se descer.

## As duas propostas (sites completos, não peles)

Partilhado: conteúdo (`content/`), regras, cesto, encomenda, revenda, PT na raiz e EN em `/en/`, páginas legais.
Endereços na pré-visualização: A em `/`, B em `/propostas/b/` (barrinha em baixo para trocar). A C «Mercado» (papel
quente, prateleiras com as cores dos pássaros) saiu a 14 dez 2026: o Renato quer só a A e a B para a Brenda escolher.
Está na história do git (commit 4402716).

| | A «Montra» (segue a referência dela) | B «Vitrine» |
|---|---|---|
| Fundo | branco | branco, capa escura |
| Letra | Spline Sans | Red Hat Display |
| Cabeçalho | linha fina em cima (As lojas, Revenda, PT/EN, Cesto; só no computador); logótipo empilhado ao centro; menu das categorias em maiúsculas espaçadas; ao descer fica só o menu, com logótipo pequeno e cesto | transparente sobre o vídeo, logótipo branco ao meio, menu à esquerda, língua e cesto à direita; ao descer (e nas outras páginas) fica verde-salva, logótipo original |
| Capa | faixa larga de fotografias da loja (carrossel), sem texto por cima; por baixo o título, a frase e as duas vantagens (portes grátis a partir de 50 €, levantar em Albufeira) | vídeo da loja (2 vídeos ao alto lado a lado no computador, a loja e a cerâmica; eram 3 até 14 dez, a Brenda achou confuso; 1 a ecrã inteiro no telemóvel) |
| Início | Novidades (grelha 4) · As nossas lojas (2 colunas) | Categorias (fila de fotografias 4:5) · Novidades (fila com setas) · Visite-nos |
| Loja | separadores em linha + grelha 4, quadrados, cantos retos | pastilhas + grelha 3 com cartões |
| Ficha | fotografia grande, miniaturas em baixo | miniaturas ao lado |
| Botões | retangulares, tinta `#1C1B17` | cápsula, verde `#3B6D44` (até 14 dez, ferrugem `#823E30`) |
| Rodapé | igual nas duas, cada uma com a sua letra: logótipo, frase e Instagram; colunas Loja, Ajuda e Lojas e envios; em baixo «© 2026 World In Shop» à esquerda e Termos · Privacidade · Livro de Reclamações à direita | |

Cores medidas no logótipo/ícone: tinta `#1C1B17`; ferrugem `#823E30`; bordô `#4F161A`; pássaros: ocre `#EFA52D`,
vermelhão `#C9492F`, verde-salva `#8FC799`, areia `#E3B877`, laranja `#D98349`.

## Regras

- Fotografias reais dela: desde 14 dez, as que mandou pelo WhatsApp (`_cliente/whatsapp/<dia>/<n.º>.jpg`, recortadas a
  1:1 e sem a marca «Dola AI» por `scripts/fotos-cliente.py`); antes, as do Instagram (`scripts/fotos.py`). Nada de
  imagens geradas.
- O logótipo é o dela (`_cliente/marca/world-in-logo-preto.pdf`), só recolorido a branco para o fundo escuro.
- Preços: os que ela publicou no Instagram; os outros `[por confirmar]` (só na pré-visualização). Uma peça sem preço
  não entra no cesto.
- Pagamento (MB WAY, Multibanco, cartão — Stripe; com o cartão, Apple Pay e Google Pay) NÃO está ligado na
  pré-visualização: o botão avisa. Ao ligar a Stripe: Apple Pay e Google Pay LIGADOS nas formas de pagamento (podem vir
  desligados) e o PayPal (pedido a 14 dez; juntá-lo então a `pagamentos` ou `carteiras` em content/marca.json).
- Entrega: CTT em Portugal, continental e ilhas (pelo peso, grátis a partir de 50 €), União Europeia (pelo peso),
  levantar numa das lojas (grátis). A tabela é a da Limas'Crafts (`content/portes.json`).
- Alojamento: a pré-visualização (noindex) num Worker da Cloudflare só de ficheiros (`worldinshop-site`, desde 14 dez 2026;
  o endereço está na variável `SITE_URL` do repositório). Nunca no GitHub Pages: uma loja não pode ficar lá. Ao ir para o ar
  com pagamentos, ganha domínio.

## O catálogo dela (WhatsApp, 14 dez 2026, à tarde)

- Mandou as peças de todas as categorias, com fotografias, preços, medidas e variantes. O catálogo passou a ser só o
  dela (`content/produtos.json`, 43 peças): as que eu tinha tirado do Instagram saíram.
- **Opções de uma peça** (`opcoes`: cor, modelo, sabor…), além dos `tamanhos`: cada opção pode ter a sua fotografia
  (escolher «Vermelho» mostra a lata vermelha) e entra no cesto com o nome (`id+opcao`, `id~tamanho+opcao`).
- **Zaba Zabi**: categoria nova, a marca dela (brincos, azulejos, copos, chávenas, velas e cadernos).
- **Sob consulta** (`consulta: true`): peças que nem sempre há (peixes de cerâmica, copos com flores, blocos bordados).
  Mostram o preço «desde» e, em vez do cesto, «Perguntar pelo WhatsApp» com o nome da peça já escrito.
- **Revenda**: as peças que vende às lojas, cada uma com o mínimo (10, 12 ou 24 unidades, sortidas ou à escolha) e um
  campo de notas. **Os preços de revenda não entram no repositório (é público)**: estão em
  `_cliente/revenda-precos.json` e só aparecem no site a sério, atrás da entrada das lojas.
- Fichas com muitas fotografias: as miniaturas deslizam numa fila (telemóvel) ou numa coluna da altura da fotografia (B).

## Por confirmar com a Brenda

O peso de cada peça (para os portes); prazo de envio; quem pode entrar na revenda; firma, NIF e morada (termos e
privacidade); horário de inverno. O email da loja deu-o a 14 dez (content/marca.json).
