#!/bin/sh
# Constrói as três propostas da pré-visualização em _site/: a A «Montra» na raiz, a B «Vitrine» em /propostas/b/ e a
# C «Mercado» em /propostas/c/, cada uma em português (raiz) e em inglês (/en/). Os ficheiros partilhados (assets/)
# ficam só na A.
#   sh scripts/construir.sh                                                  local (http://127.0.0.1:8987)
#   sh scripts/construir.sh /worldinshop https://renatovalente5.github.io    como no GitHub Pages (o workflow)
# Depois: node scripts/testar.mjs _site [base]
set -eu
cd "$(dirname "$0")/.."
B="${1:-}"
S="${2:-http://127.0.0.1:8987}"
V="$(date +%s | tail -c 7)"
P="{\"a\":\"$B\",\"b\":\"$B/propostas/b\",\"c\":\"$B/propostas/c\"}"
node src/build.mjs --variante=a --base="$B" --base-img="$B" --site="$S" --propostas="$P" --saida=_site --versao="$V"
node src/build.mjs --variante=b --base="$B/propostas/b" --base-img="$B" --site="$S" --propostas="$P" --saida=_site/propostas/b --versao="$V"
node src/build.mjs --variante=c --base="$B/propostas/c" --base-img="$B" --site="$S" --propostas="$P" --saida=_site/propostas/c --versao="$V"
