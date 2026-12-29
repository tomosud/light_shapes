"""docs/tiers.jpg: 正解・元の版・軽い版の段階を、場面ごとに並べた絵"""
import asyncio, io, json
from PIL import Image, ImageDraw, ImageFont
from shot import *
P = [('正解', dict(a=5)), ('元の版 (最高)', dict(a=4)), ('高', dict(a=6, tier=3)), ('中', dict(a=6, tier=2)), ('低', dict(a=6, tier=1))]
async def go(scenes=(0, 1, 3)):
    F = ImageFont.truetype('C:/Windows/Fonts/YuGothB.ttc', 20); w, h = 960, 330; out = Image.new('RGB', (w * len(scenes) + 6 * (len(scenes) - 1), (h + 6) * len(P) - 6))
    async with page('move=0&anim=0', (960, 540)) as p:
        for i, s in enumerate(scenes):
            await p.evaluate(f"(async()=>{{app.set('scene',{s});await new Promise(r=>setTimeout(r,50));await app.wait()}})()")
            for j, (n, o) in enumerate(P):
                await p.evaluate(f'run({400 if o["a"] == 5 else 24},{json.dumps(o)})'); im = Image.open(io.BytesIO(await p.screenshot())).convert('RGB').crop((0, 540 - h, w, 540)); d = ImageDraw.Draw(im); d.rectangle((6, 6, 18 + d.textlength(n, font=F), 36), fill=(0, 0, 0)); d.text((12, 8), n, font=F, fill='white'); out.paste(im, ((w + 6) * i, (h + 6) * j))
        print(await p.evaluate('app.errors.slice(0,3)'))
    out.resize((out.width * 3 // 4, out.height * 3 // 4), Image.LANCZOS).save(f'{ROOT}/docs/tiers.jpg', quality=88)
if __name__ == '__main__': asyncio.run(go())
