#!/usr/bin/env python3
"""As fotografias do site em versões para a web (correr à mão depois de scripts/fotos.py).

Lê   media/fotos/*.jpg (os recortes das fotografias do Instagram da World In Shop, scripts/fotos.py)
     e media/fotos-cliente/*.jpg (as fotografias que a Brenda mandou, scripts/fotos-cliente.py)
Escreve assets/img/<nome>-<largura>.webp, assets/img/<nome>-720.jpg (para as partilhas) e content/imagens.json

    python3 scripts/imagens.py
"""
import json, os, site, sys
sys.path.append(site.getusersitepackages())
from PIL import Image, ImageOps

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SAIDA = os.path.join(RAIZ, 'assets', 'img')
LARGURAS = [360, 720, 1080]
os.makedirs(SAIDA, exist_ok=True)
for f in os.listdir(SAIDA):
    os.remove(os.path.join(SAIDA, f))
manifesto = {}
fontes = []
for pasta in ('fotos', 'fotos-cliente'):
    d = os.path.join(RAIZ, 'media', pasta)
    fontes += [(d, f) for f in sorted(os.listdir(d)) if f.lower().endswith('.jpg')] if os.path.isdir(d) else []
for d, f in sorted(fontes, key=lambda x: x[1]):
    nome = f[:-4]
    if nome in manifesto:
        raise SystemExit(f'Duas fotografias com o mesmo nome: {nome}')
    im = ImageOps.exif_transpose(Image.open(os.path.join(d, f))).convert('RGB')
    ws = sorted(set([w for w in LARGURAS if w < im.width] + [min(im.width, LARGURAS[-1])]))
    for w in ws:
        h = round(im.height * w / im.width)
        r = im if w == im.width else im.resize((w, h), Image.LANCZOS)
        r.save(os.path.join(SAIDA, f'{nome}-{w}.webp'), 'WEBP', quality=78, method=6)
    p = min(720, im.width)
    im.resize((p, round(im.height * p / im.width)), Image.LANCZOS).save(
        os.path.join(SAIDA, f'{nome}-{p}.jpg'), 'JPEG', quality=82, optimize=True, progressive=True)
    manifesto[nome] = {'w': ws[-1], 'h': round(im.height * ws[-1] / im.width), 'larguras': ws, 'jpg': p}
json.dump(manifesto, open(os.path.join(RAIZ, 'content', 'imagens.json'), 'w'), indent=1, ensure_ascii=False)
print(len(manifesto), 'imagens')
