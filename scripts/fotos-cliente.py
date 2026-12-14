#!/usr/bin/env python3
"""As fotografias de produto que a Brenda mandou pelo WhatsApp, em quadrado (correr à mão quando a lista mudar).

Lê   _cliente/whatsapp/<dia>/<n.º da mensagem>.jpg (as fotografias dela, fora do repositório)
Escreve media/fotos-cliente/<nome>.jpg — depois correr scripts/imagens.py

As fotografias vêm de uma aplicação que escreve «Dola AI» no canto de baixo, à direita: quando o fundo à volta é liso,
o canto é pintado com o fundo (de cima para baixo); senão, a faixa de baixo sai.
O recorte é um quadrado à volta da peça (achada pela diferença para o fundo claro), com folga. Uma peça alta que não cabe
num quadrado dentro da fotografia leva o fundo continuado para os lados (as colunas da borda repetidas), só quando a
borda é fundo liso; uma pilha que enche a fotografia fica cortada num quadrado dentro dela.

    python3 scripts/fotos-cliente.py
"""
import os, site, sys
sys.path.append(site.getusersitepackages())
from PIL import Image, ImageChops, ImageFilter, ImageOps

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ORIGEM = os.path.join(RAIZ, '_cliente', 'whatsapp')
SAIDA = os.path.join(RAIZ, 'media', 'fotos-cliente')
FOLGA = 1.16         # o quadrado tem a peça e mais 16 %
MAIOR = 1200

# nome: (ficheiro, folga própria ou None[, graus a rodar para a esquerda, depois de tirar a marca])
FOTOS = {
    'travessa-pequena-vermelha': ('2026-12-14/59711.jpg', None),
    'polvo-crochet-1': ('2026-12-14/59714.jpg', None),
    'andorinhas-cores-1': ('2026-12-14/59715.jpg', None),
    'brincos-grandes-1': ('2026-12-14/59716.jpg', None),
    'azulejo-zaba-1': ('2026-12-14/59717.jpg', None),
    'copo-frase-1': ('2026-12-14/59718.jpg', 1.6),
    'copo-frase-2': ('2026-12-14/59719.jpg', None),
    'azulejo-zaba-2': ('2026-12-14/59720.jpg', None),
    'sardinha-ceramica-1': ('2026-12-14/59722.jpg', None),
    'sardinha-ceramica-2': ('2026-12-14/59723.jpg', None),
    'chavena-cafe-1': ('2026-12-14/59725.jpg', None),
    'chavena-cafe-2': ('2026-12-14/59726.jpg', 1.6),
    'copo-frase-3': ('2026-12-14/59729.jpg', None),
    'brincos-grandes-2': ('2026-12-14/59730.jpg', None),
    'mala-borla-1': ('2026-12-14/59732.jpg', None),
    'porta-chaves-tecido-1': ('2026-12-14/59733.jpg', None),
    'vela-taca-1': ('2026-12-14/59735.jpg', 1.6),
    'porta-chaves-olhos-1': ('2026-12-14/59736.jpg', None),
    'travessa-mini-azul': ('2026-12-14/60030.jpg', None),
    'travessa-mini-preta': ('2026-12-14/60031.jpg', None),
    'travessa-mini-colorida': ('2026-12-14/60032.jpg', None),
    'travessas-medidas': ('2026-12-14/60033.jpg', None),
    'travessa-mini-amarela': ('2026-12-14/60035.jpg', None),
    'travessa-pequena-azul': ('2026-12-14/60037.jpg', None),
    'travessa-pequena-amarela': ('2026-12-14/60038.jpg', None),
    'travessa-pequena-preta': ('2026-12-14/60039.jpg', None),
    'travessa-torteira-colorida': ('2026-12-14/60043.jpg', None),
    'travessa-torteira-azul': ('2026-12-14/60044.jpg', None),
    'lata-ceramica-vermelha': ('2026-12-14/60048.jpg', None),
    'lata-ceramica-amarela': ('2026-12-14/60049.jpg', None),
    'lata-ceramica-azul-escura': ('2026-12-14/60050.jpg', None),
    'lata-ceramica-azul-esverdeada': ('2026-12-14/60051.jpg', None),
    'rapa-alho-vermelho': ('2026-12-14/60053.jpg', None),
    'rapa-alho-azul-esverdeado': ('2026-12-14/60054.jpg', None),
    'linogravura-conchas': ('2026-12-14/60056.jpg', None),
    'linogravura-pontos-e-linhas': ('2026-12-14/60057.jpg', None),
    'linogravura-lagos': ('2026-12-14/60058.jpg', None),
    'linogravura-sardinhas': ('2026-12-14/60059.jpg', None),
    'linogravuras': ('2026-12-14/60060.jpg', None),
    'base-panelas-pequena': ('2026-12-14/60061.jpg', None),
    'base-panelas-grande': ('2026-12-14/60062.jpg', None),
    'base-copos-redonda': ('2026-12-14/60064.jpg', None),
    'base-copos-quadrada': ('2026-12-14/60065.jpg', None),
    'base-copos-quadrada-verde': ('2026-12-14/60066.jpg', None),
    'bases-copos': ('2026-12-14/60067.jpg', None),
    'pulseira-duas-pedras-branca': ('2026-12-14/60070.jpg', None),
    'pulseira-duas-pedras-branca-pulso': ('2026-12-14/60071.jpg', None),
    'pulseira-duas-pedras-laranja-pulso': ('2026-12-14/60072.jpg', None),
    'pulseira-duas-pedras-laranja': ('2026-12-14/60073.jpg', None),
    'pulseira-pedra-verde-escura': ('2026-12-14/60075.jpg', None),
    'pulseira-pedra-branca': ('2026-12-14/60076.jpg', None),
    'pulseira-pedra-verde-clara': ('2026-12-14/60077.jpg', None),
    'anel-pedra-roxa': ('2026-12-14/60079.jpg', None),
    'anel-olho-azul': ('2026-12-14/60080.jpg', None),
    'anel-pedras-verdes': ('2026-12-14/60082.jpg', None),
    'anel-pedras-vermelhas': ('2026-12-14/60083.jpg', None),
    'brincos-azulejo-redondos-pequenos': ('2026-12-14/60085.jpg', None),
    'brincos-azulejo-redondos-amarelos': ('2026-12-14/60086.jpg', None),
    'brincos-azulejo-ovais': ('2026-12-14/60087.jpg', None),
    'brincos-azulejo-redondos-azuis': ('2026-12-14/60088.jpg', None),
    'brincos-azulejo-losangos': ('2026-12-14/60089.jpg', None),
    'mala-pequena-1': ('2026-12-14/60092.jpg', None),
    'mala-pequena-2': ('2026-12-14/60093.jpg', None),
    'mala-grande-1': ('2026-12-14/60095.jpg', None, 90),  # fotografada deitada: a Brenda pediu-a de pé (14 dez)
    'mala-grande-2': ('2026-12-14/60096.jpg', None),
    'carteira-cartoes-verde': ('2026-12-14/60098.jpg', None),
    'carteira-cartoes-amarela': ('2026-12-14/60099.jpg', None),
    'porta-moedas': ('2026-12-14/60100.jpg', None),
    'azeite-lata': ('2026-12-14/60102.jpg', None),
    'cha-lata': ('2026-12-14/60103.jpg', None),
    'mel-algarve': ('2026-12-14/60104.jpg', None),
    'piri-piri': ('2026-12-14/60105.jpg', None),
    'sardinhas-chocolate': ('2026-12-14/60106.jpg', None),
    'postal-grande-abraco': ('2026-12-14/60109.jpg', None),
    'postal-grande-gatos': ('2026-12-14/60110.jpg', None),
    'postal-pequeno-gato-preto': ('2026-12-14/60112.jpg', None),
    'postal-pequeno-rapariga': ('2026-12-14/60113.jpg', None),
    'postal-pequeno-abraco': ('2026-12-14/60114.jpg', None),
    'iman-sardinhas': ('2026-12-14/60122.jpg', None),
    'iman-ceramica': ('2026-12-14/60124.jpg', None),
    'iman-ceramica-varios': ('2026-12-14/60125.jpg', None),
    'sabonetes': ('2026-12-14/60127.jpg', None),
    'brincos-grandes-3': ('2026-12-14/60131.jpg', None),
    'brincos-grandes-4': ('2026-12-14/60132.jpg', None),
    'brincos-grandes-5': ('2026-12-14/60133.jpg', None),
    'brincos-grandes-6': ('2026-12-14/60134.jpg', None),
    'brincos-pequenos-1': ('2026-12-14/60138.jpg', None),
    'brincos-pequenos-2': ('2026-12-14/60139.jpg', None),
    'brincos-pequenos-3': ('2026-12-14/60140.jpg', None),
    'brincos-pequenos-4': ('2026-12-14/60141.jpg', None),
    'brincos-pequenos-5': ('2026-12-14/60142.jpg', None),
    'brincos-pequenos-6': ('2026-12-14/60143.jpg', None),
    'brincos-pequenos-7': ('2026-12-14/60144.jpg', None),
    'brincos-pequenos-8': ('2026-12-14/60145.jpg', None),
    'brincos-pequenos-9': ('2026-12-14/60146.jpg', None),
    'brincos-pequenos-10': ('2026-12-14/60147.jpg', None),
    'brincos-pequenos-11': ('2026-12-14/60148.jpg', None),
    'azulejo-frase-plano': ('2026-12-14/60150.jpg', None),
    'azulejo-frase-inspirar': ('2026-12-14/60151.jpg', None),
    'azulejo-frase-gato-feliz': ('2026-12-14/60152.jpg', None),
    'azulejo-frase-casa-gato': ('2026-12-14/60153.jpg', None),
    'azulejo-frase-fluir': ('2026-12-14/60154.jpg', None),
    'azulejo-frase-terapeuta': ('2026-12-14/60155.jpg', None),
    'azulejo-frase-notificacao': ('2026-12-14/60156.jpg', None),
    'azulejo-frase-energia': ('2026-12-14/60157.jpg', None),
    'azulejo-frase-arte': ('2026-12-14/60160.jpg', None),
    'chavena-cafe-3': ('2026-12-14/60163.jpg', None),
    'caderno-people': ('2026-12-14/60168.jpg', None),
    'caderno-algarve': ('2026-12-14/60169.jpg', None),
    'caderno-weird': ('2026-12-14/60170.jpg', None),
    'caderno-inhale': ('2026-12-14/60171.jpg', None),
    'caderno-portugal': ('2026-12-14/60172.jpg', None),
    'caderno-gato': ('2026-12-14/60173.jpg', None),
    'caderno-limited': ('2026-12-14/60174.jpg', None),
    'peixe-ceramica-1': ('2026-12-14/60177.jpg', None),
    'peixe-ceramica-2': ('2026-12-14/60178.jpg', None),
    'peixe-ceramica-3': ('2026-12-14/60179.jpg', None),
    'peixe-ceramica-4': ('2026-12-14/60180.jpg', None),
    'peixe-ceramica-5': ('2026-12-14/60182.jpg', None),
    'copos-flores': ('2026-12-14/60183.jpg', None),
    'bloco-bordado': ('2026-12-14/60184.jpg', None),
}


def caixa_da_peca(im):
    """A caixa da peça: os píxeis que se afastam do fundo (a cor mediana das bordas), sem os pontos soltos."""
    p = im.resize((im.width // 8, im.height // 8), Image.BILINEAR)
    w, h = p.size
    borda = [p.getpixel((x, 0)) for x in range(w)] + [p.getpixel((0, y)) for y in range(h)] + [p.getpixel((w - 1, y)) for y in range(h)]
    fundo = tuple(sorted(c[i] for c in borda)[len(borda) // 2] for i in range(3))
    dif = ImageChops.difference(p, Image.new('RGB', p.size, fundo)).convert('L').filter(ImageFilter.MaxFilter(3))
    mascara = dif.point(lambda v: 255 if v > 38 else 0).filter(ImageFilter.MinFilter(5))
    b = mascara.getbbox()
    if not b:
        return (0, 0, im.width, im.height)
    return tuple(v * 8 for v in b)


def lisa(px, limite=30):
    """Uma fila de píxeis é fundo liso quando quase todos ficam perto da cor mediana."""
    med = tuple(sorted(c[i] for c in px)[len(px) // 2] for i in range(3))
    d = sorted(max(abs(c[i] - med[i]) for i in range(3)) for c in px)
    return d[int(len(d) * 0.98) - 1] < limite


def sem_marca_dagua(im):
    """O «Dola AI» (no canto de baixo, à direita, sempre no mesmo sítio relativo): pintado com o fundo, de cima para
    baixo, quando o anel à volta é liso; senão, a faixa de baixo sai."""
    w, h = im.size
    x0, x1 = round(w * 0.79), min(w, round(w * 0.97))
    y0, y1 = h - round(w * 0.115), min(h, h - round(w * 0.018))
    anel = [im.getpixel((x, y0 - 3)) for x in range(x0, x1)] + [im.getpixel((x, min(h - 1, y1 + 2))) for x in range(x0, x1)] \
        + [im.getpixel((max(0, x0 - 3), y)) for y in range(y0, y1)] + [im.getpixel((min(w - 1, x1 + 2), y)) for y in range(y0, min(h, y1))]
    if not lisa(anel, 26):
        return im.crop((0, 0, w, y0)), False
    im = im.copy()
    px = im.load()
    for x in range(x0, x1):
        a = px[x, y0 - 3]
        b = px[x, min(h - 1, y1 + 2)]
        n = (min(h - 1, y1 + 2)) - (y0 - 3)
        for y in range(y0 - 2, min(h - 1, y1 + 2)):
            t = (y - (y0 - 3)) / n
            px[x, y] = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
    zona = im.crop((x0 - 4, y0 - 6, x1, min(h, y1 + 4))).filter(ImageFilter.GaussianBlur(3))
    im.paste(zona, (x0 - 4, y0 - 6))
    return im, True


def estender_lados(im, lado, cx, cy):
    """Um quadrado de lado «lado» (≤ altura) centrado em (cx, cy): o fundo continua para os lados (colunas repetidas)."""
    x0, y0 = round(cx - lado / 2), round(min(max(cy - lado / 2, 0), im.height - lado))
    tira = im.crop((0, y0, im.width, y0 + lado))
    tela = Image.new('RGB', (lado, lado))
    tela.paste(tira, (-x0, 0))
    if x0 < 0:
        tela.paste(tira.crop((0, 0, 1, lado)).resize((-x0, lado)), (0, 0))
    if x0 + lado > im.width:
        n = x0 + lado - im.width
        tela.paste(tira.crop((im.width - 1, 0, im.width, lado)).resize((n, lado)), (lado - n, 0))
    return tela


if __name__ == '__main__':
    os.makedirs(SAIDA, exist_ok=True)
    for f in os.listdir(SAIDA):
        if f.endswith('.jpg'):
            os.remove(os.path.join(SAIDA, f))
    for nome, (ficheiro, folga, *rodar) in FOTOS.items():
        im = ImageOps.exif_transpose(Image.open(os.path.join(ORIGEM, ficheiro))).convert('RGB')
        im, pintada = sem_marca_dagua(im)
        if rodar:
            im = im.rotate(rodar[0], expand=True)
        x0, y0, x1, y1 = caixa_da_peca(im)
        bw, bh = x1 - x0, y1 - y0
        lado = max(round(max(bw, bh) * (folga or FOLGA)), round(min(im.width, im.height) * 0.55))
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        bordas_lisas = lisa([im.getpixel((2, y)) for y in range(0, im.height, 4)]) and lisa([im.getpixel((im.width - 3, y)) for y in range(0, im.height, 4)])
        if lado <= min(im.width, im.height):
            modo = 'dentro'
        elif bh > bw and bh <= im.height and bordas_lisas:
            lado, modo = min(lado, im.height), 'lados'
        else:
            lado, modo = min(im.width, im.height), 'cortada'
        if modo == 'lados':
            r = estender_lados(im, lado, cx, cy)
        else:
            cx = min(max(cx, lado / 2), im.width - lado / 2)
            cy = min(max(cy, lado / 2), im.height - lado / 2)
            r = im.crop((round(cx - lado / 2), round(cy - lado / 2), round(cx - lado / 2) + lado, round(cy - lado / 2) + lado))
        if r.width > MAIOR:
            r = r.resize((MAIOR, MAIOR), Image.LANCZOS)
        r.save(os.path.join(SAIDA, nome + '.jpg'), 'JPEG', quality=88, optimize=True, progressive=True)
        print(f'{nome:24} {im.size} peça {bw}×{bh} → {lado} ({modo}; marca {"pintada" if pintada else "cortada"})')
    print(len(FOTOS), 'fotografias em media/fotos-cliente/')
