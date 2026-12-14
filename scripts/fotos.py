#!/usr/bin/env python3
"""Os recortes das fotografias do Instagram da World In Shop (correr à mão quando a lista mudar).

Lê   _cliente/instagram/{media,destaques,zaba}/ (as publicações e os destaques descarregados)
Escreve media/fotos/<nome>.jpg: as peças a 1:1 (até 1200 px), as cenas e as categorias a 4:5 (até 1080×1350).
Depois: python3 scripts/imagens.py (as versões web).

Cada linha: nome → (ficheiro, formato, cx, cy, zoom). cx e cy: o centro do recorte, em frações da fotografia; zoom:
a parte do maior recorte possível que fica (1 = o maior). As peças ficam inteiras: conferir na folha de contacto.

    python3 scripts/fotos.py
"""
import os, site, sys
sys.path.append(site.getusersitepackages())
from PIL import Image, ImageOps

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ORIGEM = os.path.join(RAIZ, '_cliente', 'instagram')
SAIDA = os.path.join(RAIZ, 'media', 'fotos')

Q = (1, 1)   # as peças
R = (4, 5)   # as cenas, as categorias e as lojas
FOTOS = {
    # ——— cerâmica ———
    'caneca-1': ('media/DMGaAoyMAcD_05.jpg', Q, .5, .5, 1),
    'caneca-2': ('media/DMGaAoyMAcD_09.jpg', Q, .5, .5, 1),
    'caneca-3': ('media/DMGaAoyMAcD_16.jpg', Q, .5, .5, 1),
    'taca-1': ('media/CTFMlzyDhyd_01.jpg', Q, .5, .5, 1),
    'taca-2': ('media/CTFMlzyDhyd_03.jpg', Q, .5, .5, 1),
    'taca-3': ('media/CTFMlzyDhyd_02.jpg', Q, .5, .5, 1),
    'pratinho-1': ('media/CgEd3RBMCYw_01.jpg', Q, .5, .5, 1),
    'pratinho-2': ('media/CgEd3RBMCYw_02.jpg', Q, .5, .5, 1),
    'pratinho-3': ('media/CgEd3RBMCYw_03.jpg', Q, .5, .5, 1),
    'prato-relevo-1': ('media/CSwlGuCD7f0_01.jpg', Q, .5, .5, 1),
    'prato-relevo-2': ('media/CSwlGuCD7f0_02.jpg', Q, .5, .5, 1),
    'prato-relevo-3': ('media/CSwlGuCD7f0_04.jpg', Q, .5, .5, 1),
    'jarro-1': ('media/CSxQoU3D8Bj_01.jpg', Q, .5, .55, 1),
    'jarra-1': ('media/CgSQZbms-Lu_01.jpg', Q, .5, .5, 1),
    'jarra-2': ('media/CgSQZbms-Lu_03.jpg', Q, .5, .5, 1),
    'travessa-1': ('media/CgXGOE5sCLa_03.jpg', Q, .5, .55, 1),
    'pote-1': ('media/CgXGOE5sCLa_06.jpg', Q, .5, .45, 1),
    # ——— casa ———
    'azulejo-frase-1': ('media/DMGaAoyMAcD_08.jpg', Q, .5, .5, 1),
    'azulejo-frase-2': ('media/DMGaAoyMAcD_19.jpg', Q, .5, .5, 1),
    'azulejo-1': ('media/ChhXu9wswF2_01.jpg', Q, .5, .5, 1),
    'azulejo-2': ('media/ChhXu9wswF2_02.jpg', Q, .5, .5, 1),
    'azulejo-3': ('media/ChhXu9wswF2_03.jpg', Q, .5, .5, 1),
    'base-1': ('media/CBqYNHWn7Gp_01.jpg', Q, .5, .5, 1),
    'base-2': ('media/CBqYbbqnrlR_01.jpg', Q, .5, .5, 1),
    'peixe-1': ('media/CcdcyWOsJld_01.jpg', Q, .5, .5, 1),
    'andorinhas-1': ('media/CBqXu5vHUdH_01.jpg', Q, .5, .5, 1),
    'espanta-1': ('media/CU8M22PoQZ8_05.jpg', Q, .5, .5, 1),
    'espanta-2': ('media/CPc_3NAn_b__01.jpg', Q, .5, .5, 1),
    'cesto-1': ('media/CUxBv-kIuMf_04.jpg', Q, .5, .55, 1),
    'cesto-2': ('media/CUxBv-kIuMf_03.jpg', Q, .5, .55, 1),
    # ——— joias ———
    'zaba-1': ('media/C02JZN0MU1p_01.jpg', Q, .5, .5, 1),
    'zaba-2': ('media/CTHsNG7jx6r_01.jpg', Q, .5, .5, 1),
    'surf-1': ('media/CW6c_Jks8yl_02.jpg', Q, .5, .5, 1),
    'surf-2': ('media/CW6c_Jks8yl_01.jpg', Q, .5, .5, 1),
    'buzio-1': ('media/CRL3X01D_u1_01.jpg', Q, .42, .5, 1),
    'pulseira-1': ('media/CUNvhsKIWVZ_02.jpg', Q, .5, .5, 1),
    'pulseira-2': ('media/Cgw9CFxMWlx_01.jpg', Q, .5, .5, 1),
    'brincos-pedra-1': ('media/CUNwLKuIviz_02.jpg', Q, .5, .5, 1),
    'brincos-pedra-2': ('media/CUNwLKuIviz_03.jpg', Q, .5, .5, 1),
    'brincos-azulejo-1': ('media/CVDQxojIPoP_01.jpg', Q, .5, .5, 1),
    'anel-1': ('media/CUNv0Vaov5i_02.jpg', Q, .5, .5, 1),
    'anel-2': ('media/CUNv0Vaov5i_03.jpg', Q, .5, .5, 1),
    # ——— malas e acessórios ———
    'carteira-1': ('media/CgJ0BUjsKND_01.jpg', Q, .5, .5, 1),
    'carteira-2': ('media/CgJ0BUjsKND_02.jpg', Q, .5, .5, 1),
    'tiracolo-1': ('media/CBqY-GWH5um_04.jpg', Q, .5, .5, 1),
    'tiracolo-2': ('media/CBqY-GWH5um_05.jpg', Q, .5, .5, 1),
    'mala-1': ('media/CSt20FMDqJp_01.jpg', Q, .5, .5, 1),
    'pulseira-cabedal-1': ('media/CbdMbVxAfk-_01.jpg', Q, .5, .42, 1),
    'meias-1': ('destaques/01-stories_30.jpg', Q, .5, .3, .85),
    'pendente-1': ('media/CBqY-GWH5um_02.jpg', Q, .5, .5, 1),
    'pendente-2': ('media/CBqY-GWH5um_01.jpg', Q, .5, .5, 1),
    # ——— sabores ———
    'sal-1': ('media/CS9yeShDlkQ_01.jpg', Q, .5, .5, 1),
    'mel-tubo-1': ('media/CUdCtzbI6Hs_03.jpg', Q, .5, .5, 1),
    'mel-tubo-2': ('media/CUdCtzbI6Hs_01.jpg', Q, .5, .5, 1),
    'mel-1': ('media/CUdCN8GIihK_04.jpg', Q, .5, .5, 1),
    'livro-1': ('media/CS_hxoXjSol_01.jpg', Q, .5, .5, 1),
    'livro-2': ('media/CS_hxoXjSol_02.jpg', Q, .5, .5, 1),
    # ——— recordações ———
    'postal-1': ('media/CTCGgnlDAe5_01.jpg', Q, .5, .5, 1),
    'postal-2': ('media/CTCGgnlDAe5_06.jpg', Q, .5, .5, 1),
    'iman-areia-1': ('destaques/04-stories_18.jpg', Q, .5, .5, 1),
    'iman-portas-1': ('media/CU8M22PoQZ8_04.jpg', Q, .5, .5, 1),
    'postal-sementes-1': ('media/CWN3bcEIhC6_04.jpg', Q, .5, .5, 1),
    'kit-1': ('media/CWN3bcEIhC6_06.jpg', Q, .5, .5, 1),
    'sardinha-1': ('media/CBqWgmrn6er_01.jpg', Q, .5, .5, 1),
    'sardinha-2': ('media/CU8M22PoQZ8_06.jpg', Q, .5, .5, 1),
    # ——— revenda (Zaba Zabi) ———
    'rev-brincos-1': ('zaba/C2xWMxDs8Uy_01.jpg', Q, .5, .5, 1),
    'rev-brincos-2': ('zaba/C4k9M0vsJND_01.jpg', Q, .5, .5, 1),
    'rev-brincos-3': ('zaba/Cvk_WXMsI8t_01.jpg', Q, .5, .5, 1),
    'rev-brincos-4': ('zaba/C07jV3aM6iN_01.jpg', Q, .5, .5, 1),
    'rev-caneca-1': ('zaba/C63EcyRsGSB_01.jpg', Q, .5, .5, 1),
    'rev-caneca-2': ('zaba/C5yZXNgMD3w_01.jpg', Q, .5, .5, 1),
    'rev-taca-1': ('zaba/C4s-V2Gs2lw_01.jpg', Q, .5, .55, 1),
    # ——— as cenas da loja (capas, categorias, lojas) ———
    'cena-made-in-portugal': ('media/DPjP_-FDAJs_01.jpg', R, .5, .5, 1),
    'cena-corredor': ('media/CQ_tbTWjMNp_01.jpg', R, .5, .5, 1),
    'cena-corredor-2': ('media/CQ_tbTWjMNp_02.jpg', R, .5, .5, 1),
    'cena-saudade': ('media/DPjP_-FDAJs_06.jpg', R, .5, .5, 1),
    'cena-pratos': ('media/DPjP_-FDAJs_05.jpg', R, .5, .5, 1),
    'cena-neon': ('media/CfSKwulsri1_02.jpg', R, .5, .5, 1),
    'cena-imanes': ('media/CghpRCqsSf2_02.jpg', R, .5, .5, 1),
    'cena-portas': ('media/CQ_tbTWjMNp_06.jpg', R, .5, .5, 1),
    'cena-montra': ('media/CgALO4rM9iL_03.jpg', R, .5, .5, 1),
    'cena-loja-1': ('media/DMLDTp4MIkh_01.jpg', R, .5, .5, 1),
    'cena-malas': ('media/Cf8-x_GMCWX_01.jpg', R, .5, .5, 1),
    'cena-loja-2': ('media/DIleeqks5DO_01.jpg', R, .5, .5, 1),
    'cena-albufeira': ('media/Cf8_RG4M_K5_02.jpg', R, .5, .5, 1),
    'cena-jarras': ('media/CgSQZbms-Lu_01.jpg', R, .5, .5, 1),
    'cena-cestos': ('media/CUxBv-kIuMf_04.jpg', R, .5, .5, 1),
    'cena-pulseiras': ('media/Cgw9CFxMWlx_01.jpg', R, .5, .5, 1),
    'cena-mel': ('media/CUdCtzbI6Hs_03.jpg', R, .5, .5, 1),
}


def recortar(im, formato, cx, cy, zoom):
    fw, fh = formato
    w, h = im.size
    # o maior retângulo do formato que cabe, vezes o zoom
    if w / h > fw / fh:
        ch = h * zoom
        cw = ch * fw / fh
    else:
        cw = w * zoom
        ch = cw * fh / fw
    x = min(max(cx * w - cw / 2, 0), w - cw)
    y = min(max(cy * h - ch / 2, 0), h - ch)
    return im.crop((round(x), round(y), round(x + cw), round(y + ch)))


if __name__ == '__main__':
    os.makedirs(SAIDA, exist_ok=True)
    for f in os.listdir(SAIDA):
        if f.endswith('.jpg'):
            os.remove(os.path.join(SAIDA, f))
    for nome, (ficheiro, formato, cx, cy, zoom) in FOTOS.items():
        im = ImageOps.exif_transpose(Image.open(os.path.join(ORIGEM, ficheiro))).convert('RGB')
        r = recortar(im, formato, cx, cy, zoom)
        maior = 1200 if formato == Q else 1080
        if r.width > maior:
            r = r.resize((maior, round(r.height * maior / r.width)), Image.LANCZOS)
        r.save(os.path.join(SAIDA, nome + '.jpg'), 'JPEG', quality=88, optimize=True, progressive=True)
    print(len(FOTOS), 'fotografias em media/fotos/')
