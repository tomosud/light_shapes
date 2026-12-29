"""仕様書 (docs/spec.md) に載せる、読み込み時に作る絵の中身と、上から見たステージの図を作る。使い方: python tools/spec_img.py"""
import asyncio, base64, io, json, math, sys
import numpy as np
from PIL import Image
from shot import *
from docs import label, grid
FACES = ['+X', '-X', '+Y (上)', '-Y (下)', '+Z (手前)', '-Z (奥)']
READ = '''async(k)=>{const t=app.W.out[k],n=t.width,z=t.depthOrArrayLayers,B={r32float:4,rgba16float:8,rgba8unorm:4,rg11b10ufloat:4}[t.format],bpr=Math.ceil(n*B/256)*256,b=app.dev.createBuffer({size:bpr*n*z,usage:9}),e=app.dev.createCommandEncoder();e.copyTextureToBuffer({texture:t},{buffer:b,bytesPerRow:bpr,rowsPerImage:n},[n,n,z]);app.dev.queue.submit([e.finish()]);await b.mapAsync(1);const u=new Uint8Array(b.getMappedRange()),o=new Uint8Array(n*n*z*B);for(let l=0;l<z;l++)for(let y=0;y<n;y++)o.set(u.subarray((l*n+y)*bpr,(l*n+y)*bpr+n*B),(l*n+y)*n*B);let s='';for(let i=0;i<o.length;i+=32768)s+=String.fromCharCode(...o.subarray(i,i+32768));return{n,z,f:t.format,d:btoa(s)}}'''


def small(v, m, e):   # 11/10 bit の浮動小数
    return np.where(e == 0, m / 2.0**v * 2.0**-14, (1 + m / 2.0**v) * 2.0**(e.astype(float) - 15))


def decode(r):
    d = base64.b64decode(r['d']); n, z = r['n'], r['z']
    if r['f'] == 'r32float': return np.frombuffer(d, 'f4').reshape(z, n, n, 1)
    if r['f'] == 'rgba16float': return np.frombuffer(d, 'f2').reshape(z, n, n, 4).astype('f4')
    if r['f'] == 'rgba8unorm': return np.frombuffer(d, 'u1').reshape(z, n, n, 4).astype('f4')
    u = np.frombuffer(d, 'u4').reshape(z, n, n); return np.stack([small(6, u & 63, u >> 6 & 31), small(6, u >> 11 & 63, u >> 17 & 31), small(5, u >> 22 & 31, u >> 27 & 31)], -1)


def im(a, s=300): return Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')).resize((s, s), Image.NEAREST).transpose(Image.FLIP_TOP_BOTTOM)
def rgb(x): return np.repeat(x[..., None], 3, -1)
def ids_rgb(a):
    i = (a[..., 0] + a[..., 1] * 256).astype(int); h = np.stack([(np.sin(i * k) * 43758.5) % 1 for k in (12.9, 78.2, 37.7)], -1); return np.where(i[..., None] > 0, .2 + .8 * h, 0.0)
def tone(c): return np.clip(c * 1.6 / (1 + c * 1.2), 0, 1) ** (1 / 2.2)


async def main():
    async with page('move=0&anim=0', (960, 540)) as p:
        T = {k: decode(await p.evaluate(READ, k)) for k in ('color', 'ids', 'dim', 'depth', 'cone')}
        geo = await p.evaluate('({boxes:app.W.boxes,lights:app.W.lights.map(l=>({kind:l.kind,c:l.c,dir:l.dir,half:l.half,size:l.size,id:l.id,col:l.col,free:!!l.free})),seen:Array.from(app.W.cls).filter((_,i)=>i%4===2),layer:Array.from(app.W.cls).filter((_,i)=>i%4===0)})')
    rows = [('色 (1 段目)', lambda f: tone(T['color'][f])), ('番号 R・G (1 枚目)', lambda f: ids_rgb(T['ids'][f])), ('境界マスク B (1 枚目)', lambda f: rgb(T['ids'][f][..., 2] / 255)), ('奥行き zn/z', lambda f: rgb(T['cone'][f][..., 0] ** .6)), ('緩い円錐の広さ', lambda f: rgb(np.log2(1 + np.minimum(T['cone'][f][..., 1], 64)) / 6)), ('暗い面の色 (128)', lambda f: tone(T['dim'][f] * 12))]
    order = [1, 5, 0, 4, 2, 3]; ims = [label(im(fn(f)), f'{n}  {FACES[f]}' if k == 0 else (n if j == 0 else FACES[f]), 17) for k, (n, fn) in enumerate(rows) for j, f in enumerate(order)]
    grid(ims, 6).save(f'{ROOT}/docs/maps.png'); grid([label(im(ids_rgb(T['ids'][5 + 6 * c]), 480), f'奥の面、{c + 1} 枚目', 22) for c in range(4)], 4).save(f'{ROOT}/docs/layers.png')
    # 上から見た図 (高さ方向はつぶす)
    S = 17; X0, Z0, X1, Z1 = -24, -24, 24, 20; X = lambda x: (x - X0) * S; Y = lambda z: (z - Z0) * S; o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {(X1-X0)*S} {(Z1-Z0)*S}" font-family="Yu Gothic UI,Meiryo,sans-serif"><rect width="100%" height="100%" fill="#f4f5f7"/>']
    for b in sorted(geo['boxes'], key=lambda b: b['c'][1] + b['h'][1]):
        if b['h'][1] > 3 and b['type'] == 0 and b['h'][0] > 1: fill = '#c9ced6'
        else: fill = {0: '#8d95a1', 1: '#7fa3c7', 2: '#b98e5a', 3: '#5c6470'}[b['type']]
        o.append(f'<rect x="{-b["h"][0]*S:.1f}" y="{-b["h"][2]*S:.1f}" width="{2*b["h"][0]*S:.1f}" height="{2*b["h"][2]*S:.1f}" fill="{fill}" transform="translate({X(b["c"][0]):.1f} {Y(b["c"][2]):.1f}) rotate({-math.degrees(b["yaw"]):.2f})"/>')
    for l, s in zip(geo['lights'], geo['seen']):
        if l['kind'] == 3 and l['id'] >= 16: continue
        c = '#d22' if l['free'] else ('#e8a200' if s > 0 else '#7a3fb0'); o.append(f'<circle cx="{X(l["c"][0]):.1f}" cy="{Y(l["c"][2]):.1f}" r="{3.4 if s > 0 or l["free"] else 3}" fill="{c}"/>')
    o.append(f'<rect x="{X(-5)}" y="{Y(0)-3}" width="{10*S}" height="6" fill="#2a7" opacity=".55"/><circle cx="{X(0)}" cy="{Y(.5)}" r="8" fill="none" stroke="#06c" stroke-width="3"/><circle cx="{X(0)}" cy="{Y(.5)}" r="2.5" fill="#06c"/>')
    for x in (-1.25, 1.25): o.append(f'<circle cx="{X(x)}" cy="{Y(0)}" r="5" fill="#111"/>')
    o.append(f'<path d="M{X(0)-7} {Y(7.2)+12} l7 -12 l7 12 z" fill="#06c"/><g font-size="15" fill="#111"><text x="{X(.7)}" y="{Y(1.6)}">撮影点</text><text x="{X(.7)}" y="{Y(7.9)}">カメラ (最初の位置)</text><text x="{X(5.3)}" y="{Y(.3)}">カメラの注視点が動く範囲</text></g></svg>')
    open(f'{ROOT}/docs/plan.svg', 'w', encoding='utf-8').write(''.join(o)); json.dump(geo, open(f'{ROOT}/work/geo.json', 'w')); print({k: (v.shape, float(v.min()), float(v.max())) for k, v in T.items()})
if __name__ == '__main__': asyncio.run(main())
