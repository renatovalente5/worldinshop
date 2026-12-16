#!/usr/bin/env python3
"""As fotografias do site da World In Shop em versões para a web (e as duas que o painel mostra).

Lê:
  media/fotos/<nome>.jpg  os originais: os recortes que fiz das fotografias dela (scripts/fotos-cliente.py e
                          scripts/fotos.py) e as que o painel carrega. <nome> só com a-z, 0-9 e hífens.

Escreve em .cache/imagens/ (fica entre publicações: cada versão leva no nome um resumo do original, por isso só se
refaz o que mudou):
  <nome>-<resumo>-<largura>.webp   nas larguras de LARGURAS que a fotografia aguenta (nunca se aumenta)
  <nome>-<resumo>-<largura>.jpg    uma só, a maior, para as partilhas (o WhatsApp e o Facebook)
  miniatura-<nome>.webp            a miniatura do painel (320 px no lado maior)
  grande-<nome>.webp               a grande do painel (1024 px)
  manifesto.json                   { fotos: { <nome>: { w, h, resumo, larguras, jpg, painel } } }, que o src/util.mjs
                                   lê; o src/build.mjs copia as versões para _site/assets/img/ e as do painel para
                                   _site/assets/painel/fotos|grandes/<nome>.webp.

    python3 scripts/imagens.py              # faz o que falta
    python3 scripts/imagens.py --verificar  # só confere que tudo o que o conteúdo usa existe

No GitHub Actions, os erros vão também como anotações (::error): é o que o painel lê para dizer porque é que a
publicação parou.
"""
import glob
import hashlib
import json
import os
import re
import shutil
import site
import sys

sys.path.append(site.getusersitepackages())
from PIL import Image, ImageOps  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FOTOS = os.path.join(RAIZ, 'media', 'fotos')
CONTEUDO = os.path.join(RAIZ, 'content')
CACHE = os.path.join(RAIZ, '.cache', 'imagens')

LARGURAS = [360, 720, 1080]
QUALIDADE_WEBP = 80
QUALIDADE_JPEG = 84
VERSAO = f'v1-wis-{LARGURAS}-{QUALIDADE_WEBP}-{QUALIDADE_JPEG}'
NOME_VALIDO = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
# As duas versões que o PAINEL mostra (com nome fixo: uma fotografia nova tem sempre um nome novo).
PAINEL = {'miniatura': 320, 'grande': 1024}


def resumo(caminho, extra=''):
    h = hashlib.sha256((VERSAO + extra).encode())
    with open(caminho, 'rb') as f:
        h.update(f.read())
    return h.hexdigest()[:10]


def abrir(caminho):
    return ImageOps.exif_transpose(Image.open(caminho)).convert('RGB')


def guardar(im, destino, formato):
    if os.path.exists(destino):
        return
    tmp = destino + '.tmp'
    if formato == 'webp':
        im.save(tmp, 'WEBP', quality=QUALIDADE_WEBP, method=6)
    else:
        im.save(tmp, 'JPEG', quality=QUALIDADE_JPEG, optimize=True, progressive=True)
    os.replace(tmp, destino)


def versoes(nome, origem):
    """WebP nas larguras que a fotografia aguenta (nunca se aumenta), e um JPEG na maior."""
    h = resumo(origem)
    with Image.open(origem) as cabeca:
        largura, altura = ImageOps.exif_transpose(cabeca).size
    larguras = sorted(set([w for w in LARGURAS if w < largura] + [min(largura, LARGURAS[-1])]))
    jpg = larguras[-1]
    precisa = [f'{nome}-{h}-{w}.webp' for w in larguras] + [f'{nome}-{h}-{jpg}.jpg']
    if not all(os.path.exists(os.path.join(CACHE, f)) for f in precisa):
        im = abrir(origem)
        for w in larguras:
            reduzida = im if w == im.width else im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            guardar(reduzida, os.path.join(CACHE, f'{nome}-{h}-{w}.webp'), 'webp')
            if w == jpg:
                guardar(reduzida, os.path.join(CACHE, f'{nome}-{h}-{w}.jpg'), 'jpg')
    # w e h: as medidas da maior versão (os width/height dos <img>)
    return {'w': jpg, 'h': round(altura * jpg / largura), 'resumo': h, 'larguras': larguras, 'jpg': jpg}


def para_o_painel(nome, origem, tipo):
    destino = os.path.join(CACHE, f'{tipo}-{nome}.webp')
    marca = destino + '.resumo'
    h = resumo(origem, extra=f'{tipo}-{PAINEL[tipo]}')
    if os.path.exists(destino) and os.path.exists(marca) and open(marca).read() == h:
        return os.path.basename(destino)
    im = abrir(origem)
    im.thumbnail((PAINEL[tipo], PAINEL[tipo]), Image.LANCZOS)
    if os.path.exists(destino):
        os.remove(destino)
    guardar(im, destino, 'webp')
    with open(marca, 'w') as f:
        f.write(h)
    return os.path.basename(destino)


def usadas():
    """{nome: onde} de todas as fotografias que o conteúdo usa."""
    usos = {}
    def juntar(nome, onde):
        if isinstance(nome, str) and nome:
            usos.setdefault(nome, onde)
    for f in sorted(glob.glob(os.path.join(CONTEUDO, 'produtos', '*.json'))):
        p = json.load(open(f, encoding='utf-8'))
        onde = f'a peça «{os.path.basename(f)[:-5]}»'
        for n in p.get('fotos') or []:
            juntar(n, onde)
        for x in (p.get('tamanhos') or []) + ((p.get('opcoes') or {}).get('valores') or []):
            juntar(x.get('foto'), onde)
    for c in json.load(open(os.path.join(CONTEUDO, 'categorias.json'), encoding='utf-8')):
        juntar(c.get('foto'), f'a categoria «{c.get("id")}»')
    r = json.load(open(os.path.join(CONTEUDO, 'revenda.json'), encoding='utf-8'))
    for x in r.get('faixa') or []:
        juntar(x.get('foto'), 'a faixa da revenda')
    for f in sorted(glob.glob(os.path.join(CONTEUDO, 'revenda', '*.json'))):
        for n in json.load(open(f, encoding='utf-8')).get('fotos') or []:
            juntar(n, f'a peça da revenda «{os.path.basename(f)[:-5]}»')
    for loja in json.load(open(os.path.join(CONTEUDO, 'marca.json'), encoding='utf-8')).get('lojas') or []:
        juntar(loja.get('foto'), f'a loja «{loja.get("id")}»')
    return usos


def verificar():
    """→ (erros, avisos): uma fotografia que o conteúdo usa e não existe pára a publicação."""
    ficheiros = {}
    erros, avisos = [], []
    for f in sorted(os.listdir(FOTOS)):
        nome, ext = os.path.splitext(f)
        if f.startswith('.'):
            continue
        if ext != '.jpg' or not NOME_VALIDO.match(nome):
            erros.append(f'Fotografias: o ficheiro «media/fotos/{f}» tem um nome que o site não aceita '
                         '(só a-z, 0-9 e hífens, e .jpg)')
            continue
        ficheiros[nome] = f
    for nome, onde in sorted(usadas().items()):
        if nome not in ficheiros:
            erros.append(f'Fotografias: falta a fotografia «{nome}», que {onde} usa')
    return erros, avisos


def anotar(nivel, texto):
    if os.environ.get('GITHUB_ACTIONS') != 'true':
        return
    dados = lambda t: t.replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
    titulo, _, resto = texto.partition(': ')
    if resto:
        print(f'::{nivel} title={dados(titulo).replace(":", "%3A").replace(",", "%2C")}::{dados(resto)}')
    else:
        print(f'::{nivel}::{dados(texto)}')


def principal():
    erros, avisos = verificar()
    for a in avisos:
        print(f'  ! {a}', file=sys.stderr)
        anotar('warning', a)
    if erros:
        print('\n'.join(erros), file=sys.stderr)
        for e in erros[:10]:
            anotar('error', e)
        sys.exit(1)
    if '--verificar' in sys.argv:
        print('fotografias conferidas:', len(usadas()))
        return
    os.makedirs(CACHE, exist_ok=True)
    manifesto = {'fotos': {}}
    for f in sorted(os.listdir(FOTOS)):
        nome, ext = os.path.splitext(f)
        if ext != '.jpg' or f.startswith('.'):
            continue
        origem = os.path.join(FOTOS, f)
        manifesto['fotos'][nome] = versoes(nome, origem)
        manifesto['fotos'][nome]['painel'] = [para_o_painel(nome, origem, t) for t in PAINEL]
    # tira da cache o que já não é de nenhuma versão actual (fotografias trocadas ou apagadas)
    vivos = set()
    for nome, d in manifesto['fotos'].items():
        for w in d['larguras']:
            vivos.add(f'{nome}-{d["resumo"]}-{w}.webp')
        vivos.add(f'{nome}-{d["resumo"]}-{d["jpg"]}.jpg')
        for f in d['painel']:
            vivos.update([f, f + '.resumo'])
    for f in os.listdir(CACHE):
        caminho = os.path.join(CACHE, f)
        if f != 'manifesto.json' and f not in vivos:
            shutil.rmtree(caminho) if os.path.isdir(caminho) else os.remove(caminho)
    with open(os.path.join(CACHE, 'manifesto.json'), 'w', encoding='utf-8') as f:
        json.dump(manifesto, f, ensure_ascii=False, indent=1)
    print(f'imagens: {len(manifesto["fotos"])} fotografias')


if __name__ == '__main__':
    principal()
