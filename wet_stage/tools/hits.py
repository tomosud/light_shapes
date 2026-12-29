"""追跡が本物の形の正しい位置に当たった割合。使い方: python tools/hits.py [URL の設定]"""
import asyncio, json, sys
from shot import *
from measure import CAMS, BASE
COMBOS = [('緩い24', {}), ('緩い12', dict(steps=12)), ('緩い48', dict(steps=48)), ('緩い96', dict(steps=96)), ('安全24', dict(cone=2)), ('安全96', dict(cone=2, steps=96)), ('等間隔96', dict(cone=0, steps=96)), ('緩い48 裏なし', dict(steps=48, thin=False)), ('緩い48 二分8', dict(steps=48, bin=8))]
async def main(q=''):
    async with page('move=0&anim=0&wet=0&aa=0&bloom=0&chars=0&bump=0&gain=.9&' + q, (960, 540)) as p:
        print('設定 | 合っている | 手前で止まる | 奥へ抜ける | うち撮影点から隠れた所 | 隠れていない所での正解率')
        for n, o in COMBOS:
            t = [0] * 5
            for c in CAMS.values():
                r = await p.evaluate(f'(async()=>{{const k={{...app.opt}};await run(1,{json.dumps({**o, "a": 6})},{json.dumps({**BASE, **c})});const g=await app.grab();Object.assign(app.opt,k);const r=[0,0,0,0,0,0];for(let i=0;i<g.w*g.h;i++){{if(g.city[i*4+3]>.01)continue;r[5]++;for(let j=0;j<4;j++)r[j]+=g.floor[i*4+j];if(!g.floor[i*4+3])r[4]+=g.floor[i*4+1]}}return [r[1]/r[5],r[0]/r[5],r[2]/r[5],r[3]/r[5],r[4]/(r[5]-r[3])]}})()')
                t = [a + b / len(CAMS) for a, b in zip(t, r)]
            print(n, '|', ' | '.join(f'{v*100:.1f}%' for v in t))
        await p.evaluate(f'run(1,{{a:6}},{json.dumps(BASE)})'); await save(p, f'{ROOT}/work/hits.png'); print(await p.evaluate('app.errors.slice(0,2)'))
if __name__ == '__main__': asyncio.run(main(*sys.argv[1:]))
