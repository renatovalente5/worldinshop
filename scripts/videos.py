#!/usr/bin/env python3
"""O vídeo da capa: de media/videos/<ficheiro> (o que content/capa.json diz) para as versões que o site serve.

O original pode vir do telemóvel tal e qual (o painel carrega-o): .mp4 ou .mov, H.264 ou HEVC, deitado ou ao alto
(a rotação do telemóvel aplica-se). Faz-se:
  capa-<resumo>-<lado>.mp4          H.264, sem som, no máximo 30 s e 30 fotogramas por segundo, com o lado curto
                                    em 720 e 1080 px (nunca se aumenta: um original mais pequeno fica no tamanho dele)
  capa-<resumo>-<lado>.webp         o primeiro fotograma de cada versão (a imagem parada por baixo do vídeo)
  manifesto.json                    { capa: { ficheiro, resumo, w, h, duracao, versoes: [{ lado, w, h, mp4, poster }] } }
em .cache/videos/ (fica entre publicações: só se refaz quando o vídeo muda). O src/build.mjs copia-as para
_site/assets/video/ e escreve _site/assets/painel/capa.json para o painel.

    python3 scripts/videos.py
    python3 scripts/videos.py --falta   # «sim» se há vídeo por converter (o CI só instala o ffmpeg nesse caso)

Precisa do ffmpeg e do ffprobe (no GitHub Actions instala-se com o apt, só quando a cache não tem o vídeo).
"""
import hashlib
import json
import os
import shutil
import site
import subprocess
import sys
import tempfile

sys.path.append(site.getusersitepackages())
from PIL import Image  # noqa: E402

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
ORIGEM = os.path.join(RAIZ, 'media', 'videos')
CAPA = os.path.join(RAIZ, 'content', 'capa.json')
CACHE = os.path.join(RAIZ, '.cache', 'videos')
LADOS = [720, 1080]
# o teto do débito de cada versão (um 4K do telemóvel não passa daqui)
TETO = {720: '1500k', 1080: '3000k'}
MAX_SEGUNDOS = 30
VERSAO = f'v1-wis-{LADOS}-crf27-{sorted(TETO.items())}-{MAX_SEGUNDOS}s'


def anotar(nivel, texto):
    if os.environ.get('GITHUB_ACTIONS') == 'true':
        limpo = texto.replace('%', '%25').replace('\n', '%0A')
        print(f'::{nivel} title=Capa::{limpo}')


def parar(texto):
    print(texto, file=sys.stderr)
    anotar('error', texto)
    sys.exit(1)


def resumo(caminho):
    h = hashlib.sha256(VERSAO.encode())
    with open(caminho, 'rb') as f:
        for bloco in iter(lambda: f.read(1 << 20), b''):
            h.update(bloco)
    return h.hexdigest()[:10]


def medidas(caminho):
    """(largura, altura, duração) como se vê: com a rotação do telemóvel já aplicada."""
    out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                          'stream=width,height:stream_side_data=rotation:format=duration', '-of', 'json', caminho],
                         capture_output=True, text=True)
    if out.returncode != 0:
        parar(f'O vídeo da capa não se consegue ler ({os.path.basename(caminho)}). Carrega outro vídeo no painel.')
    d = json.loads(out.stdout)
    s = (d.get('streams') or [{}])[0]
    w, h = int(s.get('width') or 0), int(s.get('height') or 0)
    rot = 0
    for sd in s.get('side_data_list') or []:
        if 'rotation' in sd:
            rot = int(float(sd['rotation']))
    if rot % 180:
        w, h = h, w
    if not w or not h:
        parar('O vídeo da capa não tem imagem. Carrega outro vídeo no painel.')
    return w, h, float((d.get('format') or {}).get('duration') or 0)


def principal():
    capa = json.load(open(CAPA, encoding='utf-8'))
    nome = capa.get('video')
    if not nome or '/' in nome or nome.startswith('.'):
        parar('content/capa.json: falta o vídeo da capa («video»).')
    origem = os.path.join(ORIGEM, nome)
    if not os.path.exists(origem):
        parar(f'Falta o vídeo da capa: media/videos/{nome}.')
    os.makedirs(CACHE, exist_ok=True)
    r = resumo(origem)
    manifesto_cam = os.path.join(CACHE, 'manifesto.json')
    if os.path.exists(manifesto_cam):
        antigo = json.load(open(manifesto_cam, encoding='utf-8')).get('capa') or {}
        if antigo.get('resumo') == r and all(os.path.exists(os.path.join(CACHE, v[k]))
                                             for v in antigo.get('versoes', []) for k in ('mp4', 'poster')):
            print('nao' if '--falta' in sys.argv else f'capa: {nome} já convertido ({r})')
            return
    if '--falta' in sys.argv:
        print('sim')
        return
    w, h, duracao = medidas(origem)
    curto = min(w, h)
    lados = sorted(set([x for x in LADOS if x < curto] + [min(curto, LADOS[-1])]))
    versoes = []
    for lado in lados:
        # o lado curto fica em «lado» px (par: o H.264 pede medidas pares)
        escala = f'scale={lado}:-2' if w <= h else f'scale=-2:{lado}'
        mp4 = f'capa-{r}-{lado}.mp4'
        tmp = os.path.join(CACHE, mp4 + '.tmp.mp4')
        cmd = ['ffmpeg', '-v', 'error', '-y', '-i', origem, '-t', str(MAX_SEGUNDOS), '-an', '-sn', '-dn',
               '-vf', f'{escala}:flags=lanczos,fps=fps=\'min(source_fps,30)\',format=yuv420p',
               '-c:v', 'libx264', '-profile:v', 'high', '-crf', '27', '-preset', 'slow',
               '-maxrate', TETO[720] if lado <= 720 else TETO[1080], '-bufsize', '4M',
               '-movflags', '+faststart', tmp]
        if subprocess.run(cmd).returncode != 0:
            parar(f'Não consegui converter o vídeo da capa ({nome}). Carrega outro vídeo no painel.')
        os.replace(tmp, os.path.join(CACHE, mp4))
        vw, vh, _ = medidas(os.path.join(CACHE, mp4))
        poster = f'capa-{r}-{lado}.webp'
        with tempfile.TemporaryDirectory() as t:
            png = os.path.join(t, 'p.png')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(CACHE, mp4), '-frames:v', '1', png],
                           check=True)
            Image.open(png).convert('RGB').save(os.path.join(CACHE, poster), 'WEBP', quality=80, method=6)
        versoes.append({'lado': lado, 'w': vw, 'h': vh, 'mp4': mp4, 'poster': poster,
                        'bytes': os.path.getsize(os.path.join(CACHE, mp4))})
        print(f'capa: {mp4} {vw}×{vh}, {os.path.getsize(os.path.join(CACHE, mp4)) / 1e6:.1f} MB')
    manifesto = {'capa': {'ficheiro': nome, 'resumo': r, 'w': w, 'h': h, 'duracao': round(min(duracao, MAX_SEGUNDOS), 2),
                          'versoes': versoes}}
    vivos = {'manifesto.json'} | {v[k] for v in versoes for k in ('mp4', 'poster')}
    for f in os.listdir(CACHE):
        if f not in vivos:
            caminho = os.path.join(CACHE, f)
            shutil.rmtree(caminho) if os.path.isdir(caminho) else os.remove(caminho)
    with open(manifesto_cam, 'w', encoding='utf-8') as f:
        json.dump(manifesto, f, ensure_ascii=False, indent=1)
    if duracao > MAX_SEGUNDOS:
        anotar('warning', f'O vídeo da capa tem {round(duracao)} s: o site mostra só os primeiros {MAX_SEGUNDOS} s.')


if __name__ == '__main__':
    principal()
