#!/bin/sh
# Constrói o site em _site/ (PT na raiz, EN em /en/): primeiro as fotografias e o vídeo da capa em versões para a web
# (em .cache/, só se refaz o que mudou), depois as páginas.
#   sh scripts/construir.sh                                   local (http://127.0.0.1:8987), sem encomendas
#   sh scripts/construir.sh https://<site> https://<api> [nao]  como no CI («nao»: aberto ao Google)
# Depois: node scripts/testar.mjs _site
set -eu
cd "$(dirname "$0")/.."
S="${1:-http://127.0.0.1:8987}"
A="${2:-}"
P="${3:-sim}"
python3 scripts/imagens.py
python3 scripts/videos.py
node src/build.mjs --site="$S" --api="$A" --previa="$P" --saida=_site --versao="$(date +%s | tail -c 7)"
