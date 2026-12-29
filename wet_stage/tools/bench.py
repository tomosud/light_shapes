"""GPU 時間を厳密に測る。全部の案を 1 回の送信に入れ、毎回順番を変え、案の間で GPU を待たせる。同じ案を 2 回入れて誤差も出す
使い方: python tools/bench.py              処理ごとの内訳 (積み上げと抜き取り)
        from bench import run; run(案, ...)  ほかの道具から"""
from shot import *
import statistics as st, threading, time

class Clock:   # 測っている間ずっと、クロックと使用率を記録する
    def __enter__(s):
        s.p = subprocess.Popen(['nvidia-smi', '--query-gpu=clocks.gr,utilization.gpu,power.draw,temperature.gpu,clocks_throttle_reasons.active', '--format=csv,noheader,nounits', '-lms', '100'], stdout=subprocess.PIPE, text=True); s.v = []
        def rd():
            for l in s.p.stdout:
                try: a = l.split(','); s.v.append([float(a[0]), float(a[1]), float(a[2]), float(a[3])])
                except ValueError: pass
        s.t = threading.Thread(target=rd, daemon=True); s.t.start(); time.sleep(0.3); return s
    def __exit__(s, *a): s.p.terminate(); s.t.join(2)
    def text(s):
        c = sorted(x[0] for x in s.v) or [0]; return f'GPU クロック {c[0]:.0f}〜{c[-1]:.0f} MHz (中央 {c[len(c)//2]:.0f})、使用率 {st.median([x[1] for x in s.v]):.0f}%、{st.median([x[2] for x in s.v]):.0f} W、{max(x[3] for x in s.v):.0f} 度'

def summary(v, base=None):   # 中央値、95% の幅 (中央値のばらつき)、1 割と 9 割
    s = sorted(v); n = len(s); k = 0.98 * n ** 0.5; return dict(ms=st.median(s), lo=s[max(0, int(n / 2 - k))], hi=s[min(n - 1, int(n / 2 + k))], p10=s[n // 10], p90=s[n * 9 // 10])
VIEWS = ['正面', '低い', '見下ろす']
CAMS = {'正面': {}, '右へ寄る': dict(x=3.5, yaw=-.35), '低い': dict(y=.5, pitch=-.02, dist=5), '見下ろす': dict(pitch=-.45), '横を見る': dict(yaw=1.2), '後ろを見る': dict(yaw=3.14)}

async def bench(plans, size='1920x1080', rounds=120, query='', cams=('正面',), runs=1, bake=None):   # bake = 絵の作り直しが要る設定 (全部の案に共通)
    w, h = map(int, size.split('x')); res = {}
    async with page(f'anim=0&move=0&aa=0&bloom=0&wet=0&{query}', (w, h)) as p:
        await p.evaluate("import('/tools/bench.js').then(m=>{window.B=m})"); start = await p.evaluate('({...app.cam})')
        if bake: await p.evaluate(f'(async()=>{{Object.assign(app.opt,{json.dumps(bake)});await app.doBake()}})()')
        with Clock() as c:
            for cam in cams:
                await p.evaluate(f'(async()=>{{Object.assign(app.cam,{json.dumps({**start, **CAMS[cam]})});await run(3)}})()')
                res[cam] = [await p.evaluate(f'B.measure({json.dumps(plans)},{rounds})') for _ in range(runs)]
                res[cam + '#n'] = await p.evaluate(f'B.pixels({json.dumps(plans)})')   # 案ごとに実際に塗った画素の数
                g = await p.evaluate('(async()=>{const g=await app.grab();let n=0;for(let i=0;i<g.w*g.h;i++)n+=g.city[i*4+3]<.01;return n})()'); res[cam + '#px'] = g
        e = await p.evaluate('app.errors.slice(0,3)')
        if e: print('エラー', e)
    return res, c.text()

def table(res, note, base):
    for cam, runs in res.items():
        if '#' in cam: continue
        px = res[cam + '#px']; N = res[cam + '#n']; print(f'\n[{cam}] 床 {px/1e6:.2f} 百万画素  {note}\n案 | ms | 95% の幅 | 1〜9 割 | 塗った画素 (百万) | 100 万画素あたり ms | {base} との比')
        for r in runs:
            b = summary(r[base])['ms']
            for n, v in r.items(): s = summary(v); print(f"{n} | {s['ms']:.3f} | {s['lo']:.3f}〜{s['hi']:.3f} | {s['p10']:.3f}〜{s['p90']:.3f} | {N[n]/1e6:.3f} | {s['ms']/N[n]*1e6:.3f} | {s['ms']/b*100:.0f}%")
def run(plans, base=None, **k): res, note = asyncio.run(bench(plans, **k)); table(res, note, base or next(iter(plans))); return res

R = 'reflect'; ALL = {'既定': dict(opt=dict(a=4))}
# 積み上げ: 反射の計算を途中で止める。止めた所までの値は色に足して、計算が消されないようにする
STAGE = [
    [R, 'struct Refl {', 'override STAGE: i32 = 99; var<private> keep: f32;\nstruct Refl {'],
    [R, 'let rad = footprint(l, h); let uv = faceUv(h.u); tapD[k] = vec4f(d, h.t); lost[k] = lostNow; reads++;', 'let rad = footprint(l, h); let uv = faceUv(h.u); tapD[k] = vec4f(d, h.t); lost[k] = lostNow; reads++; keep += h.t + h.u.x + h.u.y + rad; if (STAGE == 1) { continue; }'],
    [R, '  if (MODE == 4) {\n    var nt', '  if (STAGE <= 2) { o.c = col + keep * 1e-9; return o; }\n  if (MODE == 4) {\n    var nt'],
    [R, 'ids4[c] = id; b4[c] = bb;', 'ids4[c] = id; b4[c] = bb; keep += f32(id.x ^ id.y ^ id.z ^ id.w) + bb.x + bb.y + bb.z + bb.w;'],
    [R, '    for (var j = 0u; j < nc * 4u; j++) { let k', '    if (STAGE == 3) { o.c = col + keep * 1e-9; return o; }\n    for (var j = 0u; j < nc * 4u; j++) { let k'],
    [R, 'if (b < CUT) { return vec3f(0.0); } var v = B;', 'if (STAGE == 4) { return vec3f(b * 1e-9); } if (b < CUT) { return vec3f(0.0); } var v = B;'],
    [R, 'if (VIS == 5) { v = 1.0; }', 'if (STAGE == 5) { return vec3f(v * 1e-9); } if (VIS == 5) { v = 1.0; }'],
    [R, 'let fr = min(u32(U.opt2.y), 8u);', 'if (STAGE <= 7) { o.c = col + sum * l.gain; return o; } let fr = min(u32(U.opt2.y), 8u);'],
    [R, 'if (be > 0.02) { let v', 'if (STAGE == 8) { sum += best; } else if (be > 0.02) { let v'],
    ['lights', 'if (kind == 3u) { let uv', 'if (kind == 3u && STAGE != 6) { let uv'],
    ['material', 'return vec4f(base + people(s, l, r.c) * env, 1.0);', 'if (STAGE < 10) { return vec4f(base + r.c * env, 1.0); } return vec4f(base + people(s, l, r.c) * env, 1.0);'],
]
NAMES = ['0 床だけ (反射なし)', '1 ＋奥行きを追う (4 本)', '2 ＋暗い面を読む', '3 ＋番号とマスクを読む', '4 ＋灯の表と見積もり', '5 ＋見えるかを調べる', '6 ＋灯の式 (看板の絵なし)', '7 ＋看板の絵を読む', '8 ＋宙に浮く灯の式', '9 ＋宙に浮く灯の隠れ (5 本目)', '10 ＋人物']
def stages(): return {**{NAMES[0]: dict(opt=dict(a=0))}, **{n: dict(opt=dict(a=4), edit=STAGE, constants=dict(STAGE=i)) for i, n in enumerate(NAMES) if i}, '既定 (手を入れない元のシェーダー)': dict(opt=dict(a=4)), '既定をもう 1 回 (誤差を見る)': dict(opt=dict(a=4))}
OLD = '既定 (手を入れない元のシェーダー)'
A4 = dict(a=4); F = dict(a=6, tier=0)   # 前の軽い版
TIERS = {'最高': A4, '前の軽い版': F, '高': dict(a=6, tier=3), '中': dict(a=6, tier=2), '低': dict(a=6, tier=1)}
K = lambda **c: dict(opt=F, constants=c)
FAST = {'元の版': dict(opt=A4), '軽い版 (既定 3 点)': dict(opt=F), '同じ物をもう 1 回 (誤差を見る)': dict(opt=F), '人物の映り込みを抜く': K(FOLK=0), '灯の式を抜く': dict(opt=F, edit=[['fast', 'if (got[k][c] != 0u)', 'if (got[k][c] == 999u)']]), '看板の絵を読まない': dict(opt=F, edit=[['fast', '  return g.rgb * textureSampleLevel(', '  if (true) { return g.rgb * (got * see); }\n  return g.rgb * textureSampleLevel(']]),
        '隠れを調べない': dict(opt={**F, 'fSee': 0}), '暗い面を抜く': K(DIM=0), '奥行きを追わない (箱で代用)': dict(opt={**F, 'fHunt': 0}), '床だけ (反射なし・粗い格子)': dict(opt=dict(a=0), grid=4),
        '1 点': dict(opt={**F, 'fTake': 1}), '2 点': dict(opt={**F, 'fTake': 2}), '4 点': dict(opt={**F, 'fTake': 4}), '4 点・4 本とも追う': dict(opt={**F, 'fTake': 4, 'fHunt': 1})}
IDFIX = ['reflect', 'for (var j = 0u; j < nc * 4u; j++) { let k', 'for (var c = 0u; c < 4u; c++) { ids4[c] = vec4u(1u + c * 2u, 2u + c * 2u, 0u, 0u); }\n    for (var j = 0u; j < nc * 4u; j++) { let k']
PARTS = {'元の版': dict(opt=A4), '床の格子を 1/2 に粗く': dict(opt=A4, grid=2), '床の格子を 1/4 に': dict(opt=A4, grid=4), '床の格子を 1/10 に': dict(opt=A4, grid=10), '反射なし': dict(opt=dict(a=0)), '反射なし・格子 1/4': dict(opt=dict(a=0), grid=4), '全画素が同じ 8 灯を解く': dict(opt=A4, edit=[IDFIX]), '番号 1 枚だけ読む': dict(opt={**A4, 'layers': 1}),
         '光線 1 本': dict(opt={**A4, 'taps': 1}), '追うのは 1 本 (使い回す)': dict(opt={**A4, 'multi': False}), '使い回す・12 歩・二分 2 回': dict(opt={**A4, 'multi': False, 'steps': 12, 'bin': 2}), '同・格子 1/4': dict(opt={**A4, 'multi': False, 'steps': 12, 'bin': 2}, grid=4)}
SETS = {'tiers': (lambda: {f'{n} {w}': dict(opt=o, **({'wet': True} if w == '全部' else {})) for w in ('床', '全部') for n, o in TIERS.items()}, '最高 床', dict(rounds=60, bake=dict(wet=.5))), 'stage': (stages, OLD, {}), 'parts': (lambda: PARTS, '元の版', {}), 'fast': (lambda: FAST, '元の版', dict(cams=('正面', '低い', '見下ろす', '横を見る', '後ろを見る'))),
        'all': (lambda: {'元の版 床だけ': dict(opt=A4), '元の版 全部': dict(opt=A4, wet=True), '軽い版 床だけ': dict(opt=F), '軽い版 全部': dict(opt=F, wet=True)}, '元の版 全部', dict(bake=dict(wet=.5), cams=('正面', '低い', '見下ろす', '横を見る', '後ろを見る')))}
if __name__ == '__main__':   # python tools/bench.py [stage 元の版の積み上げ | parts 元の版を変えて見る | fast 軽い版 | all 床以外も]
    for n in sys.argv[1:] or SETS: f, b, k = SETS[n]; print(f'\n#### {n}'); run(f(), b, **k)
