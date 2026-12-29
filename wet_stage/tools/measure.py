"""正解との差。床の画素だけを、色調整後の PSNR と、線形の明るさの相対誤差で比べる
使い方: python tools/measure.py '{"名前": {"a": 4, "taps": 8}, ...}' [カメラ(コンマ区切り)] [粗さ(コンマ区切り)] [same=1]
same=1: 床の細かい凹凸の扱いを正解と同じにして、反射の計算の差だけを見る (既定)。same=0: 画素より細かい凹凸の差も入る"""
import asyncio, json, sys
from shot import *
CAMS = {'正面': {}, '右へ寄る': dict(x=3.5, yaw=-0.35, dist=6), '左を向く': dict(x=-2, yaw=0.7, dist=7), '低い': dict(y=0.55, pitch=0.02, dist=6.5), '見下ろす': dict(y=1.2, pitch=-0.38, dist=8), '横を見る': dict(yaw=1.35, dist=5), '後ろを見る': dict(yaw=2.9, dist=5)}
BASE = dict(yaw=0, pitch=-0.09, dist=7.2, x=0, y=1.0, z=0)
R = lambda n: dict(colorRes=n, idRes=n, depthRes=n)
MODES = {'反射なし': dict(a=0), '無限遠': dict(a=1), '箱の補正': dict(a=2), '1 段目 色': dict(a=3), '2・3 段目 番号': dict(a=4), '色 128': dict(a=3, **R(128)), '番号 128': dict(a=4, **R(128)), '色 256': dict(a=3, **R(256)), '番号 256': dict(a=4, **R(256))}
JS = '''async(o)=>{for(const n in o)if(!(n in app.opt))throw Error('知らない設定: '+n);const k={...app.opt},re=b=>['colorRes','idRes','depthRes','dimRes','layers','hidden','wide','behind','fRes','fTall','fThin','fWide','fFree','fHalf'].some(n=>n in o&&app.opt[n]!==b[n]);const old={...app.opt};Object.assign(app.opt,o);if(re(old))await app.doBake();await run(16);const s=score(await app.grab(),ref);const b=re(k);Object.assign(app.opt,k);if(b)await app.doBake();return s}'''
async def main(conf, cams=None, roughs=None, q='same=1', frames=700):
    cams = {k: v for k, v in CAMS.items() if not cams or k in cams}; roughs = roughs or [0.05, 0.12, 0.25, 0.4]; rows = {}
    async with page('move=0&anim=0&' + q, (960, 540)) as p:
        for cn, c in cams.items():
            for r in roughs:
                await p.evaluate(f'(async()=>{{await run({frames},{{a:5,rough:{r}}},{json.dumps({**BASE, **c})});window.ref=await app.grab()}})()')
                for n, o in conf.items(): rows.setdefault(n, {})[(cn, r)] = await p.evaluate(JS, o)
        err = await p.evaluate('app.errors.slice(0,3)')
        if err: print(err)
    keys = [(c, r) for c in cams for r in roughs]
    print('方式 | 平均dB | 相対誤差 | 明るすぎ | 暗すぎ |', ' | '.join(f'粗さ{r}' for r in roughs), '|', ' | '.join(cams))
    for n, d in rows.items():
        av = lambda f, sel=lambda k: True: sum(f(d[k]) for k in keys if sel(k)) / sum(1 for k in keys if sel(k)); P = lambda s: s['psnr']
        print(n, '|', f"{av(P):.2f} | {av(lambda s: s['rel']):.3f} | {av(lambda s: s['more']):.3f} | {av(lambda s: s['less']):.3f} |", ' | '.join(f'{av(P, lambda k: k[1] == r):.1f}' for r in roughs), '|', ' | '.join(f'{av(P, lambda k: k[0] == c):.1f}' for c in cams))
    return rows
if __name__ == '__main__':
    a = sys.argv + [''] * 5
    asyncio.run(main(json.loads(a[1]) if a[1] else MODES, a[2].split(',') if a[2] else None, [float(x) for x in a[3].split(',')] if a[3] else None, a[4] or 'same=1&wet=0'))
