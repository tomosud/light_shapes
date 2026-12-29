"""パノラマの解像度を下げたときに、色と番号がどう崩れるか。色・番号・奥行きを同じ解像度にそろえる。使い方: python tools/lowres.py [場面]"""
from stretch import *
async def lowres(scenes):
    async with page('move=0&anim=0&wet=0&chars=0&same=1&bloom=0', (1280, 720)) as p:
        rows = []
        for s in scenes:
            conf = {f'{t} {n}': dict(a=a, colorRes=n, idRes=n, depthRes=n) for t, a in (('色', 3), ('番号＋式', 4)) for n in (1024, 256, 128, 64)}
            r, ims = await run_scene(p, s, conf); print(f'場面 {s}'); [print(f"  {n} | {v['psnr']} dB | 誤差 {v['rel']}") for n, v in r.items()]
            ims = [im.crop((0, 200, 1280, 720)) for im in ims]; k = [label(im, f"{n} 画素/面  {v['psnr']:.1f} dB", 28) for im, (n, v) in zip(ims, r.items())]; rows += k[:4] + [label(ims[-1], '正解', 28)] + k[4:] + [label(ims[-1], '正解', 28)]
        out(grid(rows, 5), 'lowres', 3200)
if __name__ == '__main__': asyncio.run(lowres([int(x) for x in (sys.argv + ['1,2'])[1].split(',')]))
