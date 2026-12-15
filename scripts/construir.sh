#!/bin/sh
# Constrói as duas propostas da pré-visualização em _site/: a A «Montra» na raiz e a B «Vitrine» em /propostas/b/,
# cada uma em português (raiz) e em inglês (/en/). Os ficheiros partilhados (assets/) ficam só na A. (A C «Mercado»
# saiu a 14 dez 2026: o Renato quer só a A e a B para a Brenda escolher; está na história do git.)
#   sh scripts/construir.sh                                                  local (http://127.0.0.1:8987)
#   sh scripts/construir.sh "" https://<endereço>                              como no CI (o endereço vem da variável SITE_URL)
# Depois: node scripts/testar.mjs _site [base]
set -eu
cd "$(dirname "$0")/.."
B="${1:-}"
S="${2:-http://127.0.0.1:8987}"
V="$(date +%s | tail -c 7)"
P="{\"a\":\"$B\",\"b\":\"$B/propostas/b\"}"
node src/build.mjs --variante=a --base="$B" --base-img="$B" --site="$S" --propostas="$P" --saida=_site --versao="$V"
node src/build.mjs --variante=b --base="$B/propostas/b" --base-img="$B" --site="$S" --propostas="$P" --saida=_site/propostas/b --versao="$V"
