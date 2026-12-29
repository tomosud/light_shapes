"""床の番号の表の、区画の境目だけの段差を測る。隣り合う画素の「正解との差」が、境目をまたぐ所で余分に跳ぶ量 (255 段階)。0 なら境目は見えない"""
import asyncio, json, sys
from shot import *
CAMS = {'車の横': dict(yaw=.7, pitch=-.5, dist=7), '正面': dict(), '見下ろす': dict(pitch=-.45), '右へ寄る': dict(x=3.5, yaw=-.35)}
CELL = [['fastfloor', 'return vec4f(base + c * env, 1.0);', 'let ce = floor(cellOf(s.P.xz)); return vec4f(ce, base.x + c.x * env.x * 0.0, 1.0);']]
JS = '''async([o,edit])=>{const tone=v=>255*(1-Math.exp(-1.5*Math.max(v,0)));
const g=await B.image({x:{opt:o}},'x'),t=window.TR,c=window.CE,W=g.w,n=[0,0,0,0];let big=0;
for(let y=1;y<g.h;y++)for(let x=1;x<W;x++){const p=y*W+x;for(const q of[p-1,p-W]){if(g.city[p*4+3]>.01||g.city[q*4+3]>.01||g.floor[p*4+3]<.5||g.floor[q*4+3]<.5)continue;let d=0;for(let k=0;k<3;k++)d+=Math.abs(tone(g.floor[p*4+k])-tone(g.floor[q*4+k])-(tone(t.floor[p*4+k])-tone(t.floor[q*4+k])))/3;
const st=p-q,ce=i=>c.floor[i*4]*999+c.floor[i*4+1];if(p+4*st>=W*g.h||q<4*st||[1,2,3,4].some(i=>ce(p+i*st)!==ce(p)||ce(q-i*st)!==ce(q)))continue;   // 区画が 5 画素より細かい遠くは数えない
const e=c.floor[p*4]!==c.floor[q*4]||c.floor[p*4+1]!==c.floor[q*4+1];if(e){n[0]+=d;n[1]++;big+=d>6}else{n[2]+=d;n[3]++}}}return [n[0]/n[1]-n[2]/n[3],100*big/n[1],n[1]]}'''
async def seam(V, cams=None):
    """V = {名前: 設定}。比べる相手は、表を使わない元の版 (境目が無い)"""
    async with page('move=0&anim=0&chars=0&bump=0&wet=0&aa=0&bloom=0', (960, 540)) as p:
        await p.evaluate("import('/tools/bench.js').then(m=>{window.B=m})"); await p.evaluate('(async()=>{await run(2);window.c0={...app.cam};window.o0={...app.opt}})()'); last = {}
        print('条件 | カメラ: 境目の余分な段差 / 大きな段 %')
        for n, o in V.items():
            b = {k: v for k, v in o.items() if k.startswith('zone')}
            if b != last: await p.evaluate(f'(async()=>{{for(const k in o0)if(k.startsWith("zone"))app.opt[k]=o0[k];Object.assign(app.opt,{json.dumps(b)});await app.doBake()}})()'); last = b
            r = []
            for c in cams or CAMS:
                await p.evaluate(f'(async()=>{{Object.assign(app.cam,c0,{json.dumps(CAMS[c])});await run(2)}})()')
                await p.evaluate(f'(async()=>{{window.CE=await B.image({json.dumps({"x": dict(opt=dict(a=6, tier=3), edit=CELL)})},"x");window.TR=await B.image({{x:{{opt:{{a:4}}}}}},"x")}})()')
                q = await p.evaluate(JS, [{k: v for k, v in o.items() if k not in b}, 0]); r.append(f'{c} {q[0]:.2f} / {q[1]:.1f}')
            print(n, '|', ' | '.join(r), flush=True)
        e = await p.evaluate('app.errors.slice(0,2)')
        if e: print('エラー', str(e)[:600])
if __name__ == '__main__': asyncio.run(seam({'元の版': dict(a=4), '前の軽い版': dict(a=6, tier=0), '高': dict(a=6, tier=3), '中': dict(a=6, tier=2), '低': dict(a=6, tier=1)}))
