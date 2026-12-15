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
  # as regras que o build pede (as moradas antigas da pré-visualização) vêm primeiro
  if [ -f _redirects.antes ]; then cat _redirects.antes; fi
  echo "/ /index.html 200"
  find . -mindepth 2 -name index.html | sed 's|^\./||; s|/index\.html$||' | LC_ALL=C sort | while read -r pasta; do
    echo "/$pasta/ /$pasta/index.html 200"
    echo "/$pasta /$pasta/ 301"
  done
} > _redirects
rm -f _redirects.antes

# O Worker aceita no máximo 2000 regras no _redirects.
N="$(grep -c '^/' _redirects)"
test "$N" -le 2000 || { echo "::error title=Publicação::O _redirects tem ${N} regras (máximo 2000)."; exit 1; }

# as fotografias e o vídeo da capa levam no nome um resumo do original (outra fotografia = outro nome): podem ficar em
# cache para sempre
cat > _headers <<'H'
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/assets/img/*
  Cache-Control: public, max-age=31536000, immutable
/assets/video/*
  Cache-Control: public, max-age=31536000, immutable
H

echo "_redirects: ${N} regras; _headers: $(grep -c '^/' _headers) regras"
