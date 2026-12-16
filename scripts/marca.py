#!/usr/bin/env python3
"""O logótipo e os ícones da World In Shop para o site (correr à mão quando a marca mudar).

Lê   _cliente/marca/logo-preto.svg (o PDF do logótipo dela, passado a SVG) e
     _cliente/marca/World-In-Shop-foto-de-perfil-nitida-2160.png (o pássaro: a foto de perfil nítida, 16 dez 2026;
     antes era a foto do Instagram, 512 px e desfocada)
Escreve assets/marca/logo.svg (a tinta do logótipo), logo-branco.svg (o mesmo desenho, só recolorido a branco),
        os ícones (favicon.ico, icone-32/180/192/512.png) e partilha.jpg (a imagem das partilhas, 1200×630).

O desenho não muda: arredondam-se os números a uma casa (o ficheiro fica mais leve), tira-se o traço fino de 0,2 pt
que o PDF punha à volta de cada forma e recorta-se a moldura do PDF à volta do logótipo.

    python3 scripts/marca.py
"""
import os, re, site, sys
sys.path.append(site.getusersitepackages())
from PIL import Image, ImageDraw

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ORIGEM = os.path.join(RAIZ, '_cliente', 'marca')
SAIDA = os.path.join(RAIZ, 'assets', 'marca')
os.makedirs(SAIDA, exist_ok=True)

TINTA = '#1C1B17'
svg = open(os.path.join(ORIGEM, 'logo-preto.svg'), encoding='utf8').read()
caminhos = re.findall(r'<path\b[^>]*\bd="([^"]+)"', svg)
assert caminhos, 'o SVG não tem caminhos'

def arredondar(d):
    return re.sub(r'-?\d+\.\d+', lambda m: ('%.1f' % float(m.group())).rstrip('0').rstrip('.'), d)

# o PDF desenha de baixo para cima (cada caminho levava transform="matrix(1,0,0,-1,0,1700)"): vai para o grupo.
# a moldura: medida no PNG do mesmo PDF (logo-preto-sips.png, 2834×1700): o desenho ocupa y 77–1515
caixa = (0, 77, 2834, 1438)
for nome, cor in (('logo.svg', TINTA), ('logo-branco.svg', '#FFFFFF')):
    corpo = '\n'.join(f'<path d="{arredondar(d)}"/>' for d in caminhos)
    texto = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{caixa[0]} {caixa[1]} {caixa[2]} {caixa[3]}" '
             f'width="{caixa[2]}" height="{caixa[3]}" role="img" aria-label="World In Shop">'
             f'<g fill="{cor}" fill-rule="evenodd" transform="matrix(1 0 0 -1 0 1700)">\n{corpo}\n</g></svg>\n')
    open(os.path.join(SAIDA, nome), 'w', encoding='utf8').write(texto)
    print(nome, round(len(texto) / 1024), 'KiB')

# os ícones: o pássaro da foto de perfil nítida (fundo preto). Cantos redondos como os de antes (raio de 104 em 512),
# menos no de 180: o iPhone arredonda os cantos sozinho, quer o fundo cheio.
cheio = Image.open(os.path.join(ORIGEM, 'World-In-Shop-foto-de-perfil-nitida-2160.png')).convert('RGBA')
mascara = Image.new('L', cheio.size, 0)
ImageDraw.Draw(mascara).rounded_rectangle((0, 0, cheio.width - 1, cheio.height - 1), radius=round(cheio.width * 104 / 512), fill=255)
icone = cheio.copy()
icone.putalpha(mascara)
for lado in (32, 180, 192, 512):
    (cheio if lado == 180 else icone).resize((lado, lado), Image.LANCZOS).save(os.path.join(SAIDA, f'icone-{lado}.png'), optimize=True)
icone.resize((256, 256), Image.LANCZOS).save(os.path.join(SAIDA, 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])

# a imagem das partilhas: o logótipo ao centro, em fundo branco
png = Image.open(os.path.join(ORIGEM, 'logo-preto-sips.png')).convert('RGBA').crop((0, 77, 2834, 1515))
alto = 380
png = png.resize((round(png.width * alto / png.height), alto), Image.LANCZOS)
partilha = Image.new('RGBA', (1200, 630), (255, 255, 255, 255))
partilha.alpha_composite(png, ((1200 - png.width) // 2, (630 - png.height) // 2))
partilha.convert('RGB').save(os.path.join(SAIDA, 'partilha.jpg'), quality=86, optimize=True, progressive=True)
print('ícones e partilha.jpg')
