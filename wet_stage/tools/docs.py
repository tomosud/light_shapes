"""README に載せる比較の画像と動画を作る。使い方: python tools/docs.py [名前(コンマ区切り)]  名前: main zoom cams debug signs hidden wet move signs_mp4 raw"""
import asyncio, base64, io, json, math, sys
from PIL import Image, ImageDraw, ImageFont
from shot import *
from measure import BASE, CAMS
N = {0: '反射なし', 1: '無限遠キューブマップ', 2: '箱のパララックス補正', 3: '1 段目: 色を追跡', 4: '2・3 段目: 番号を追跡', 5: '正解 (本物の形で光線追跡)'}
FONT = next((f for f in ('C:/Windows/Fonts/YuGothB.ttc', 'C:/Windows/Fonts/meiryob.ttc', 'C:/Windows/Fonts/meiryo.ttc') if os.path.exists(f)), None)


async def shot(p, o, c, k=None):
    await p.evaluate(f'run({k or (600 if o.get("a") == 5 else 48)},{json.dumps(o)},{json.dumps({**BASE, **c})})')
    return Image.open(io.BytesIO(base64.b64decode(await p.evaluate('png()')))).convert('RGB')


def label(im, t, s=22):
    im = im.copy(); d = ImageDraw.Draw(im, 'RGBA'); f = ImageFont.truetype(FONT, s); b = d.textbbox((0, 0), t, font=f); d.rectangle((8, 8, 8 + b[2] + 16, 8 + b[3] + 10), fill=(10, 12, 16, 210)); d.text((16, 11), t, font=f, fill=(255, 255, 255)); return im


def grid(ims, cols, gap=4):
    w, h = ims[0].size; rows = -(-len(ims) // cols); g = Image.new('RGB', (w * cols + gap * (cols - 1), h * rows + gap * (rows - 1)), (0, 0, 0))
    for i, im in enumerate(ims): g.paste(im, ((w + gap) * (i % cols), (h + gap) * (i // cols)))
    return g


def out(im, name, w=None):
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(f'{ROOT}/docs/{name}.jpg', quality=88); print(name, im.size)


class Movie:
    def __init__(s, name, size, fps=30):
        s.p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{size[0]}x{size[1]}', '-r', str(fps), '-i', '-', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-crf', '20', f'{ROOT}/docs/{name}.mp4'], stdin=subprocess.PIPE); s.size = size; s.name = name
    def add(s, im): s.p.stdin.write(im.crop((0, 0, *s.size)).tobytes())
    def end(s): s.p.stdin.close(); s.p.wait(); print(s.name, s.size)


def path(t):   # 格闘ゲームのカメラ: 左右へ寄り、少し回り込み、低くなる。t = 0〜1
    a = t * 2 * math.pi; return dict(x=2.2 * math.sin(a), yaw=-0.42 * math.sin(a), dist=6.6 - 1.1 * math.sin(a * 2), y=0.95 - 0.2 * math.sin(a), pitch=-0.12 - 0.05 * math.cos(a))


async def main(which):
    big = [w for w in which if w in ('main', 'zoom', 'cams', 'debug', 'signs', 'hidden', 'wet')]
    if big:
        async with page('move=0&anim=0', (1600, 900)) as p:
            if 'main' in big: out(grid([label((await shot(p, dict(a=a, rough=.1), {})), N[a], 30) for a in range(6)], 2), 'methods', 2400)
            if 'zoom' in big:
                ims = []
                for r in (.05, .1, .25):
                    for a in (2, 3, 4, 5): ims.append(label((await shot(p, dict(a=a, rough=r), dict(x=1.5, dist=5.5, pitch=-.2))).crop((700, 440, 1500, 890)), f'{N[a].split(" (")[0]}  粗さ {r}', 26))
                out(grid(ims, 4), 'roughness', 2400)
            if 'cams' in big:
                ims = []
                for c in ('右へ寄る', '左を向く', '見下ろす', '横を見る'):
                    for a in (4, 5): ims.append(label(await shot(p, dict(a=a, rough=.1), CAMS[c]), f'{N[a]}  ({c})', 30))
                out(grid(ims, 2), 'cameras', 2000)
            if 'debug' in big:
                ims = [label(await shot(p, dict(a=4, rough=.1, view=v, chars=False), {}), t, 30) for v, t in ((0, '反射の仕上がり'), (1, 'RG: 灯の番号 (番号ごとに色分け)'), (4, 'B: 境界のマスク (白 = 撮影点から見える)'), (2, '追跡した距離 (黒いほど遠い)'), (3, '歩数 (40 歩で白)'))]
                ims.append(label(await shot(p, dict(a=6, view=0, chars=False, bloom=False, gain=.9), {}, 1), '追跡の正誤 (緑 = 正しい位置, 赤 = 手前, 青 = 奥へ抜けた)', 28)); await p.evaluate('Object.assign(app.opt,{chars:true,bloom:true,gain:1.1,view:0})'); out(grid(ims, 2), 'debug', 2400)
            if 'signs' in big:
                await p.evaluate('app.clock=9'); ims = [label(await shot(p, dict(a=a, rough=.1, anim=True), {}, 24), N[a] + ('  ※床だけ古い看板のまま' if a == 3 else '  表の書き換えだけ'), 30) for a in (3, 4)]; await p.evaluate('app.opt.anim=false'); await p.evaluate('run(1)'); out(grid(ims, 2), 'signs', 2400)
            if 'hidden' in big:
                ims = [label((await shot(p, dict(a=a, rough=.08), dict(x=4, yaw=.95, dist=4.2, pitch=-.3))), N[a], 30) for a in (3, 4, 5)]; out(grid(ims, 3), 'hidden', 2700)
            if 'wet' in big:
                ims = []
                for c in (dict(x=3, z=-3, yaw=.75, dist=4, pitch=-.05), dict(x=-1, y=1.1, yaw=.5, dist=3, pitch=-.05), dict(x=-4, z=-6, y=1.1, yaw=-.5, dist=3, pitch=0)):
                    for o, t in ((dict(a=4, wet=0), '床だけ (濡れ具合 0)'), (dict(a=4, wet=.5), '床以外も濡らす (既定 0.5)'), (dict(a=5, wet=.5), '正解 (0.5)')): ims.append(label(await shot(p, dict(rough=.1, **o), c), t, 30))
                await p.evaluate('app.opt.wet=.5'); out(grid(ims, 3), 'wet', 2700)
            print(await p.evaluate('app.errors.slice(0,2)'))
    if 'move' in which:
        async with page('anim=0', (960, 540)) as p:
            m = Movie('move', (1924, 1084)); n = 240
            for i in range(n):
                await p.evaluate(f'app.clock={i/30}'); m.add(grid([label(await shot(p, dict(a=a, rough=.1), path(i / n), 128 if a == 5 else 16), N[a]) for a in (2, 3, 4, 5)], 2))
            m.end()
    if 'signs_mp4' in which:
        async with page('anim=1', (960, 540)) as p:
            m = Movie('signs', (1924, 540)); n = 180
            for i in range(n):
                await p.evaluate(f'app.clock={i/30}'); m.add(grid([label(await shot(p, dict(a=a, rough=.1), dict(x=.6 * math.sin(i / n * 6.283), dist=6), 12), N[a]) for a in (3, 4)], 2))
            m.end()
    if 'raw' in which:   # 重ねない 1 コマ 1 回の絵。ちらつきがそのまま見える
        async with page('aa=0&anim=0', (960, 540)) as p:
            m = Movie('raw', (1924, 540)); n = 180
            for i in range(n):
                await p.evaluate(f'app.clock={i/30}'); m.add(grid([label(await shot(p, dict(a=a, rough=.1), path(i / n / 2), 1), N[a] + '  (1 画素 1 回)') for a in (3, 4)], 2))
            m.end()
if __name__ == '__main__':
    asyncio.run(main(sys.argv[1].split(',') if len(sys.argv) > 1 else ['main', 'zoom', 'cams', 'debug', 'signs', 'hidden', 'wet', 'move', 'signs_mp4', 'raw']))
