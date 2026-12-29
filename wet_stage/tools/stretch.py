"""絵の伸びが出る場面で、色 / 番号 / 正解を並べて差を測る。使い方: python tools/stretch.py [場面 1,2,3] [設定の JSON] [出力名]
余り = 正解に無い光, 不足 = 正解にあるのに出ない光 (どちらも正解の光の量に対する割合)"""
from docs import *
BOX = {0: (0, 0, 1, 1), 1: (0, .45, 1, 1), 2: (0, .4, 1, 1), 3: (0, .4, 1, 1)}
CONF = {'1 段目: 色を追跡': dict(a=3), '番号だが位置は追跡のまま': dict(a=4, raw=True), '2・3 段目: 番号＋式': dict(a=4)}
async def run_scene(p, s, conf, rough=.06, frames=700, pic=True):
    await p.evaluate(f'(async()=>{{app.opt.scene={s};app.set("scene",{s});await new Promise(r=>setTimeout(r,50));await app.wait();Object.assign(app.opt,{{a:5,rough:{rough}}});await run({frames});window.ref=await app.grab()}})()')
    ims = [Image.open(io.BytesIO(base64.b64decode(await p.evaluate('png()')))).convert('RGB')]; out_ = {}
    for n, o in conf.items():
        r = await p.evaluate('''async([o,box])=>{const k={...app.opt},b=['colorRes','idRes','depthRes','dimRes','layers','hidden','wide','behind'].some(n=>n in o&&o[n]!==app.opt[n]);Object.assign(app.opt,o);if(b)await app.doBake();await run(32);const s=score(await app.grab(),ref,box),u=await png();Object.assign(app.opt,k);if(b)await app.doBake();return[s,u]}''', [o, BOX[s]])
        out_[n] = r[0]; ims.append(Image.open(io.BytesIO(base64.b64decode(r[1]))).convert('RGB'))
    return out_, ims[1:] + ims[:1]
async def main(scenes, conf, name, size=(1280, 720)):
    async with page('move=0&anim=0&wet=0&chars=0&same=1&bloom=0&colorRes=2048&idRes=256&depthRes=512', size) as p:
        rows = []
        for s in scenes:
            r, ims = await run_scene(p, s, conf); print(f'場面 {s}'); [print(f"  {n} | {v['psnr']} dB | 誤差 {v['rel']} | 余り {v['more']} | 不足 {v['less']}") for n, v in r.items()]
            rows += [label(im, t, 24) for im, t in zip(ims, [f"{n}  {v['psnr']:.1f} dB" for n, v in r.items()] + ['正解'])]
        out(grid(rows, len(conf) + 1), name, 3000); print(await p.evaluate('app.errors.slice(0,2)'))
if __name__ == '__main__':
    a = sys.argv + [''] * 4
    asyncio.run(main([int(x) for x in (a[1] or '1,2,3').split(',')], json.loads(a[2]) if a[2] else CONF, a[3] or 'stretch'))
