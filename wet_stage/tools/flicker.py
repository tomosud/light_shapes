"""カメラを少しずつ動かしたときの、ちらつき・跳ねの検査。
1 コマごとの明るさの 2 階差 (前後のコマの平均からのずれ) を、床の画素で測る。1 コマの動きは 1 mm と 0.006 度。なめらかな変化ならほぼ 0 になるので、残りが跳ね (無限遠は追跡をしないので、縁のぎざつきだけの目安)"""
import asyncio, json, sys
from shot import *
JS = '''async(o)=>{for(const n in o)if(!(n in app.opt))throw Error('知らない設定: '+n);const k={...app.opt},N=14,re=async()=>{if(app.bench().bakeKeys.some(n=>n in o&&o[n]!==k[n]))await app.doBake()};Object.assign(app.opt,o);await re();const seq=[];const tone=x=>{x*=1.1;return Math.min(1,Math.max(0,x*(2.51*x+.03)/(x*(2.43*x+.59)+.14)))**(1/2.2)};
for(let i=0;i<N;i++){if(window.FL.wave)app.opt.wave=.35+i*window.FL.wave;await run(o.a===5?160:1,{...o,aa:o.a===5},window.FL.wave?{yaw:.25,x:0,dist:6.5,y:1,pitch:-.12}:{yaw:.25+i*.0001,x:i*.001,dist:6.5,y:1,pitch:-.12});const g=await app.grab(),b=new Float32Array(g.w*g.h);for(let p=0;p<b.length;p++)b[p]=g.city[p*4+3]>.01?NaN:tone(.3*g.img[p*4]+.6*g.img[p*4+1]+.1*g.img[p*4+2]);seq.push(b)}
Object.assign(app.opt,k);await re();let s=0,n=0,big=0;for(let i=1;i<N-1;i++)for(let p=0;p<seq[0].length;p++){const d=Math.abs(seq[i][p]-(seq[i-1][p]+seq[i+1][p])/2);if(isNaN(d))continue;n++;s+=d*d;if(d>.04)big++}return[Math.sqrt(s/n)*255,big/n*100]}'''
async def main(conf, q='', wave=0):
    async with page('move=0&anim=0&chars=0&bump=0&same=1&' + q, (960, 540)) as p:
        await p.evaluate(f'window.FL={{wave:{wave}}}')
        print('方式 | 2 階差の大きさ (255 段階, rms) | 大きく跳ねた画素 %')
        for n, o in conf.items(): r = await p.evaluate(JS, o); print(f'{n} | {r[0]:.2f} | {r[1]:.3f}')
if __name__ == '__main__':
    a = sys.argv + ['', '']
    asyncio.run(main(json.loads(a[1]) if a[1] else {'無限遠': dict(a=1), '箱': dict(a=2), '色': dict(a=3), '番号 4本': dict(a=4), '番号 2本': dict(a=4, taps=2), '番号 1枚': dict(a=4, layers=1), '番号 B のみ': dict(a=4, vis=0), '番号 距離のみ': dict(a=4, vis=1)}, a[2]))
