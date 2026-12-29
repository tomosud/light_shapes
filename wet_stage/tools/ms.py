"""床の描画の GPU 時間 (中央値)。反射なしの床との差を反射の重さとする。wet を 0 より大きくした行は、床以外の濡れた面も同じ描画に入る。使い方: python tools/ms.py '{"名前": {...}}' [1920x1080]"""
import asyncio, json, sys
from shot import *
from measure import BASE
async def main(conf, size='1920x1080'):
    w, h = map(int, size.split('x'))
    print(subprocess.run(['nvidia-smi', '--query-gpu=name,utilization.gpu,clocks.gr,power.draw', '--format=csv,noheader'], capture_output=True, text=True).stdout.strip())
    async with page('move=0&bloom=0&aa=0', (w, h)) as p:
        KEYS = ['colorRes', 'idRes', 'depthRes', 'dimRes', 'layers']; first = await p.evaluate(f'Object.fromEntries({KEYS}.map(k=>[k,app.opt[k]]))'); now = dict(first)
        async def baked(o):   # 解像度や枚数が変わるときは、絵を撮り直してから測る
            nonlocal now; want = {k: o.get(k, first[k]) for k in KEYS}
            if want != now: await p.evaluate(f'(async()=>{{Object.assign(app.opt,{json.dumps(want)});await app.doBake()}})()'); now = want
        async def one(o):
            return await p.evaluate(f'(async()=>{{const k={{...app.opt}};await run(30,{json.dumps(o)},{json.dumps(BASE)});await new Promise(r=>setTimeout(r,60));app.raw.length=0;await run(120);await new Promise(r=>setTimeout(r,60));const m=app.raw.map(x=>x.a).sort((a,b)=>a-b);Object.assign(app.opt,k);return [m[m.length>>1],m[m.length*.9|0]]}})()')
        px = await p.evaluate('(async()=>{await run(1,{a:0});const g=await app.grab();let n=0;for(let i=0;i<g.w*g.h;i++)n+=g.city[i*4+3]<.01;return n/g.w/g.h})()'); base = (await one(dict(a=0)))[0]
        wp = await p.evaluate('(async()=>{await run(1,{a:4,wet:.5});const g=await app.grab();let n=0;for(let i=0;i<g.w*g.h;i++)n+=g.floor[i*4+3]>1.5&&g.city[i*4+3]>.99;return n/g.w/g.h})()'); print(f'床以外の濡れた面が占める割合 {wp*100:.0f}%'); print(f'床が占める割合 {px*100:.0f}%  反射なしの床 {base:.3f} ms'); print('方式 | 中央値 ms | 9 割の回が収まる ms | 反射だけ ms | 1 画素あたり読み取り | 解いた灯')
        for n, o in conf.items():
            await baked(o); m, q = await one(o); r = await p.evaluate(f'(async()=>{{const k={{...app.opt}};await run(1,{json.dumps({**o, "view": 5})});const g=await app.grab();Object.assign(app.opt,k);let s=0,c=0;for(let i=0;i<g.w*g.h;i++)if(g.city[i*4+3]<.01){{c++;s+=g.floor[i*4]*200}}return s/c}})()'); sv = await p.evaluate(f'(async()=>{{const k={{...app.opt}};await run(1,{json.dumps({**o, "view": 6})});const g=await app.grab();Object.assign(app.opt,k);let s=0,c=0;for(let i=0;i<g.w*g.h;i++)if(g.city[i*4+3]<.01){{c++;s+=g.floor[i*4]*20}}return s/c}})()') if o.get('a') == 4 else 0
            print(f'{n} | {m:.2f} | {q:.2f} | {m-base:.2f} | {r:.0f} | {sv:.1f}')
        e = await p.evaluate('app.errors.slice(0,2)')
        if e: print(e)
CONF = {'床だけ 無限遠': dict(a=1, wet=0), '床だけ 箱': dict(a=2, wet=0), '床だけ 色': dict(a=3, wet=0), '床だけ 番号 4 本 (既定)': dict(a=4, wet=0), '床だけ 番号 2 本': dict(a=4, taps=2, wet=0), '床だけ 番号 1 枚 4 本': dict(a=4, layers=1, wet=0), '床とほか (既定)': dict(a=4, wet=.5), '床とほか、ほかは 1 本': dict(a=4, wet=.5, wetTaps=1), '床 2 本とほか 1 本': dict(a=4, taps=2, wet=.5, wetTaps=1)}
if __name__ == '__main__':
    a = sys.argv + ['', '']
    asyncio.run(main(json.loads(a[1]) if a[1] else CONF, a[2] or '1920x1080'))
