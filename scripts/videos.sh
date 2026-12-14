#!/bin/sh
# Os vídeos da capa da proposta B (correr à mão): três trechos de 8 s dos reels da World In Shop, ao alto (720×1280),
# sem som, com o 1.º fotograma em JPEG para o poster.
#   sh scripts/videos.sh
set -e
cd "$(dirname "$0")/.."
O=_cliente/instagram/media
S=assets/video
mkdir -p "$S"
corte() { # nome origem início
  ffmpeg -loglevel error -y -ss "$3" -i "$O/$2" -t 8 -an -vf "scale=720:1280:flags=lanczos,fps=30" \
    -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 28 -preset slow -movflags +faststart "$S/$1.mp4"
  ffmpeg -loglevel error -y -i "$S/$1.mp4" -frames:v 1 -q:v 3 "$S/$1.jpg"
}
corte loja CZ2Q79hgQTg_01.mp4 6
corte sardinhas CeEgPJcIk9c_01.mp4 2
corte malas CUqSl1cIels_01.mp4 1
ls -la "$S"
