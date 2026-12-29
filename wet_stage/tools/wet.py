"""床以外の濡れた面だけの、正解との差。元の絵を引いた「反射の明るさ」の相対誤差と、見た目 (色調整後) の PSNR
使い方: python tools/wet.py '{"名前": {...}}' [same=1]"""
import asyncio, json, sys
from shot import *
CAMS = {'正面': {}, '右の角': dict(x=3, z=-3, yaw=.75, dist=4, pitch=-.05), '人物に寄る': dict(x=-1, y=1.1, yaw=.5, dist=3, pitch=-.05), 'シャッター': dict(x=-4, z=-6, y=1.1, yaw=-.5, dist=3, pitch=0), '後ろを見る': dict(yaw=2.9, dist=5, z=2)}
BASE = dict(yaw=0, pitch=-.09, dist=7.2, x=0, y=1, z=0)
JS = '''async(o)=>{const k={...app.opt},K=['colorRes','idRes','depthRes','dimRes','layers'],re=(a,b)=>K.some(n=>a[n]!==b[n]);Object.assign(app.opt,o);if(re(k,app.opt))await app.doBake();await run(12);const s=score(await app.grab(),ref,0,1);const r=re(k,app.opt);Object.assign(app.opt,k);if(r)await app.doBake();return s}'''
async def main(conf, q='same=1', frames=400):
    rows = {}
    async with page('move=0&anim=0&' + q, (960, 540)) as p:
        for cn, c in CAMS.items():
            await p.evaluate(f'(async()=>{{await run({frames},{{a:5}},{json.dumps({**BASE, **c})});window.ref=await app.grab();app.opt.a=4}})()')
            for n, o in conf.items(): rows.setdefault(n, []).append(await p.evaluate(JS, o))
        err = await p.evaluate('app.errors.slice(0,3)')
        if err: print(err)
    print('方式 | 平均 dB | 反射の相対誤差 | 余り | 不足 |', ' | '.join(CAMS), '(各カメラの相対誤差)')
    for n, r in rows.items(): m = lambda k: sum(x[k] for x in r) / len(r); print(n, f"| {m('psnr'):.2f} | {m('rel'):.3f} | {m('more'):.3f} | {m('less'):.3f} |", ' | '.join(f"{x['rel']:.2f}" for x in r))
if __name__ == '__main__':
    a = sys.argv + ['', '']; R = lambda n: dict(colorRes=n, idRes=n, depthRes=n)
    asyncio.run(main(json.loads(a[1]) if a[1] else {'反射なし': dict(a=0), '無限遠': dict(a=1), '箱': dict(a=2), '色': dict(a=3), '番号 (既定)': {}, '番号 1 本': dict(wetTaps=1), '番号 4 本': dict(wetTaps=4), '番号 128': R(128), '番号 256': R(256)}, a[2] or 'same=1'))
