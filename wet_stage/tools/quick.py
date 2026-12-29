"""measure.py と同じ採点を速く: 正解をカメラごとに 1 回だけ撮り、表は条件ごとに 1 回だけ作る。1 行ずつ出す"""
import json, time
from shot import *
from measure import CAMS, BASE
JS = '''async([o,cams])=>{const A=window.app;for(const n in o)if(!(n in A.opt))throw Error('知らない設定: '+n);const k=A.bench().bakeKeys;let re=false;const w={...window.first0,...o};for(const n of k)if(w[n]!==A.opt[n])re=true;Object.assign(A.opt,w);if(re)await A.doBake();const r={};for(const c in cams){await run(12,{},cams[c]);r[c]=score(await A.grab(),window.refs[c],0,window.WETQ)}return r}'''
async def quick(conf, cams=('正面', '見下ろす'), rough=.1, frames=150, q='same=1&wet=0', wet=False):
    import wet as W
    cs = {c: {**W.BASE, **W.CAMS[c]} for c in W.CAMS} if wet else {c: {**BASE, **CAMS[c]} for c in cams}; q = 'same=1' if wet else q; t0 = time.time(); out = {}
    async with page('move=0&anim=0&' + q, (960, 540)) as p:
        await p.evaluate(f'(async()=>{{app.opt.rough={rough};window.first0={{...app.opt}};window.refs={{}};window.WETQ={int(wet)};const cs={json.dumps(cs)};for(const c in cs){{await run({frames},{{a:5}},cs[c]);refs[c]=await app.grab()}}}})()')
        for n, o in conf.items():
            r = out[n] = await p.evaluate(JS, [o, cs]); v = [s['psnr'] for s in r.values()]
            print(f'{n} | {sum(v)/len(v):.2f} | ' + ' | '.join(f'{c} {s["psnr"]:.1f}' for c, s in r.items()) + f' | 暗 {sum(s["less"] for s in r.values())/len(r):.3f} 明 {sum(s["more"] for s in r.values())/len(r):.3f}', flush=True)
        e = await p.evaluate('app.errors.slice(0,3)')
        if e: print(e)
    print(f'({time.time()-t0:.0f} 秒)')
    return out
TIERS = {'最高': dict(a=4), '前の軽い版': dict(a=6, tier=0), '高': dict(a=6, tier=3), '中': dict(a=6, tier=2), '低': dict(a=6, tier=1)}
if __name__ == '__main__':
    import asyncio
    asyncio.run(quick(TIERS, cams=tuple(CAMS))); asyncio.run(quick(TIERS, wet=True))
