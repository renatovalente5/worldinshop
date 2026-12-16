#!/usr/bin/env bash
# O QUE A CLOUDFLARE PRECISA NA _site, além das páginas. Corre no CI, no passo «Preparar para a
# Cloudflare» do .github/workflows/publicar.yml. Uso: scripts/preparar-cloudflare.sh _site
#
# O site é servido por um Worker só de ficheiros (sem código), com html_handling «none»: as moradas
# servem-se tal como estão. O que o GitHub Pages resolvia sozinho passa a estar no _redirects, gerado
# a partir das páginas que EXISTEM (uma página nova entra sem ninguém se lembrar):
#   · a raiz e cada pasta com index.html: reescrita (200) para o index.html dela;
#   · a pasta sem barra (/loja): 301 para a pasta com barra (/loja/), como fazia o GitHub.
# As regras do _redirects aplicam-se ANTES dos ficheiros: por isso nunca há uma regra genérica, que
# apanharia o robots.txt. O 404 é o 404.html da raiz (not_found_handling «404-page»).
set -euo pipefail
SITE="${1:?uso: scripts/preparar-cloudflare.sh <pasta>}"
cd "$SITE"
test -f index.html || { echo "::error title=Publicação::Falta o index.html em ${SITE}."; exit 1; }
test -f 404.html   || { echo "::error title=Publicação::Falta o 404.html em ${SITE}."; exit 1; }
rm -f .nojekyll

{
  echo "# Gerado por scripts/preparar-cloudflare.sh no CI — não editar à mão."
  echo "/ /index.html 200"
  find . -mindepth 2 -name index.html | sed 's|^\./||; s|/index\.html$||' | LC_ALL=C sort | while read -r pasta; do
    echo "/$pasta/ /$pasta/index.html 200"
    echo "/$pasta /$pasta/ 301"
  done
  # As regras que o build pede (as moradas antigas da pré-visualização, com «*») vêm no FIM. A Cloudflare conta como
  # dinâmica (máximo 100) a primeira regra com «*» ou «:nome» E TODAS AS QUE VÊM DEPOIS DELA: no topo, tornavam
  # dinâmicas as ~250 das páginas e a publicação falhava (15 dez 2026). Não se sobrepõem às das páginas.
  if [ -f _redirects.antes ]; then cat _redirects.antes; fi
} > _redirects
rm -f _redirects.antes

# O Worker aceita no máximo 2000 regras estáticas e 100 dinâmicas (contadas como a Cloudflare: da primeira regra com
# «*» ou «:nome» até ao fim).
N="$(grep -c '^/' _redirects)"
D="$(awk '/^\// { if (din || $1 ~ /\*|:[A-Za-z]/) { din = 1; n++ } } END { print n + 0 }' _redirects)"
test "$((N - D))" -le 2000 || { echo "::error title=Publicação::O _redirects tem $((N - D)) regras estáticas (máximo 2000)."; exit 1; }
test "$D" -le 100 || { echo "::error title=Publicação::O _redirects tem ${D} regras dinâmicas (máximo 100): as regras com «*» ou «:nome» têm de ficar no fim."; exit 1; }

# as fotografias e o vídeo da capa levam no nome um resumo do original (outra fotografia = outro nome): podem ficar em
# cache para sempre. O endereço workers.dev do Worker (o da pré-visualização) continua a responder, mas fora do Google:
# o site é o worldinshop.pt (a regra com o endereço inteiro só se aplica a esse nome, como na documentação da Cloudflare).
cat > _headers <<'H'
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
https://worldinshop-site.renato-lima-valente-dcb.workers.dev/*
  X-Robots-Tag: noindex
/assets/img/*
  Cache-Control: public, max-age=31536000, immutable
/assets/video/*
  Cache-Control: public, max-age=31536000, immutable
H

echo "_redirects: ${N} regras; _headers: $(grep -cE '^(/|https://)' _headers) regras"
