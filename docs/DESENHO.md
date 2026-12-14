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

## As três propostas (sites completos, não peles)

Partilhado: conteúdo (`content/`), regras, cesto, encomenda, revenda, PT na raiz e EN em `/en/`, páginas legais.
Endereços na pré-visualização: A em `/`, B em `/propostas/b/`, C em `/propostas/c/` (barrinha em baixo para trocar).

| | A «Montra» (segue a referência dela) | B «Vitrine» | C «Mercado» |
|---|---|---|---|
| Fundo | branco | branco, capa escura | papel quente `#F6F1E9` |
| Letra | Spline Sans | Red Hat Display | Epilogue |
| Cabeçalho | linha fina em cima (As lojas, Revenda, PT/EN, Cesto; só no computador); logótipo empilhado ao centro; menu das categorias em maiúsculas espaçadas; ao descer fica só o menu, com logótipo pequeno e cesto | transparente sobre o vídeo, logótipo branco à esquerda, menu à direita; ao descer fica branco e opaco, logótipo original | riscas das 6 cores em cima; logótipo à esquerda, Loja/As lojas/Revenda, PT/EN e cesto; opaco |
| Capa | faixa larga de fotografias da loja (carrossel), sem texto por cima; por baixo o título, a frase e as duas vantagens (portes grátis a partir de 50 €, levantar em Albufeira) | vídeo da loja (3 vídeos ao alto lado a lado no computador, 1 a ecrã inteiro no telemóvel) | mosaico de 3 fotografias + título, botões e as duas vantagens |
| Início | Novidades (grelha 4) · As nossas lojas (2 colunas) | Categorias (fila de fotografias 4:5) · Novidades (fila com setas) · Visite-nos | uma prateleira por categoria, com a cor do seu pássaro (2 a 2 no computador, filas no telemóvel) |
| Loja | separadores em linha + grelha 4, quadrados, cantos retos | pastilhas + grelha 3 com cartões | coluna das categorias + lista/grelha |
| Ficha | fotografia grande, miniaturas em baixo | miniaturas ao lado | fotografias em grelha |
| Botões | retangulares, tinta `#1C1B17` | cápsula, ferrugem `#823E30` | retangulares, vermelhão `#B8402A` |
| Rodapé | igual nas três, cada uma com a sua letra: logótipo, frase e Instagram; colunas Loja, Ajuda e Lojas e envios; em baixo «© 2026 World In Shop» à esquerda e Termos · Privacidade · Livro de Reclamações à direita | | |

Cores medidas no logótipo/ícone: tinta `#1C1B17`; ferrugem `#823E30`; bordô `#4F161A`; pássaros: ocre `#EFA52D`,
vermelhão `#C9492F`, verde-salva `#8FC799`, areia `#E3B877`, laranja `#D98349`.

## Regras

- Fotografias reais do Instagram dela (`_cliente/instagram/media`), recortadas a 1:1 com a peça inteira
  (`scripts/fotos.py`). Nada de imagens geradas.
- O logótipo é o dela (`_cliente/marca/world-in-logo-preto.pdf`), só recolorido a branco para o fundo escuro.
- Preços: os que ela publicou no Instagram; os outros `[por confirmar]` (só na pré-visualização). Uma peça sem preço
  não entra no cesto.
- Pagamento (MB WAY, Multibanco, cartão — Stripe) NÃO está ligado na pré-visualização: o botão avisa.
- Entrega: CTT em Portugal (portes `[por confirmar]`, grátis a partir de 50 €), levantar numa das lojas (grátis),
  estrangeiro (a combinar).
- Alojamento: a pré-visualização no GitHub Pages (noindex). **Quando for para o ar com pagamentos, vai para um Worker da
  Cloudflare** (regra do CLAUDE.md: lojas nunca no GitHub Pages).

## Por confirmar com a Brenda

Lista de produtos e preços; portes nacionais abaixo de 50 € e para o estrangeiro; prazo de envio; preços de revenda
e quem pode entrar; email da loja; firma, NIF e morada (termos e privacidade); horário de inverno; fotografias das
peças em fundo liso, se as quiser (as de agora são do Instagram).
