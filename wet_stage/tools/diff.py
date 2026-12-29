"""正解・方式・差を並べた絵。使い方: python tools/diff.py 出力名 '{"a":4}' '{"yaw":0}' [URL の設定]"""
import asyncio, json, sys
from shot import *
async def main(name, o, c, q=''):
    async with page('move=0&anim=0&wet=0&same=1&bloom=0&' + q, (1280, 720)) as p:
        await p.evaluate(f'run(1200,{{a:5}},{c})'); await save(p, f'{ROOT}/work/{name}_t.png'); await p.evaluate('(async()=>{window.ref=await app.grab()})()')
        await p.evaluate(f'run(16,{o})'); await save(p, f'{ROOT}/work/{name}_m.png'); print(await p.evaluate('(async()=>score(await app.grab(),ref))()'), await p.evaluate('window.bad'))
    from PIL import Image, ImageChops
    a, b = (Image.open(f'{ROOT}/work/{name}_{k}.png').convert('RGB') for k in 'tm'); h = a.height; y = h * 2 // 5
    d = ImageChops.difference(a, b).point(lambda v: min(255, v * 3)); im = Image.new('RGB', (a.width, (h - y) * 3))
    for i, x in enumerate((a, b, d)): im.paste(x.crop((0, y, a.width, h)), (0, (h - y) * i))
    im.save(f'{ROOT}/work/{name}.png')
asyncio.run(main(*sys.argv[1:]))
