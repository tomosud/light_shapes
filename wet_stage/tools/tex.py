"""「使っている絵を見る」の画面を 1 枚ずつ撮る。使い方: python tools/tex.py [出力フォルダー]"""
from shot import *
SHOTS = [('ids', 0, 0), ('mask', 0, 0), ('depth', 0, 0), ('cone', 0, 0), ('strict', 0, 0), ('dim', 0, 0), ('color', 0, 0), ('signs', 0, 0), ('signs', 1, 4), ('table', 0, 0), ('irr', 1, 0)]
async def main(out='work/tex', size=(1600, 900), query='', shots=SHOTS, click=(560, 640)):
    async with page('tex=ids&move=0&' + query, size, True) as p:
        os.makedirs(out, exist_ok=True); await asyncio.sleep(1.5)
        if click: await p.mouse.click(*click)
        for i, (t, layer, level) in enumerate(shots):
            await p.evaluate(f'app.viewer.select("{t}",{layer},{level})'); await asyncio.sleep(0.6); b = await p.locator('#tex .stage').bounding_box(); await p.mouse.move(b['x'] + b['width'] * 0.38, b['y'] + b['height'] * 0.45); await asyncio.sleep(0.5); await p.screenshot(path=f'{out}/{i:02d}_{t}{layer}.png')
        e = await p.evaluate('app.errors.slice(0,3)')
        if e: print(e)
if __name__ == '__main__': asyncio.run(main(*sys.argv[1:2]))
