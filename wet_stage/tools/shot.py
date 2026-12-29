"""ブラウザーを裏で動かして撮る・測るための共通部品。サーバーは自分で起こし、終わったら自分の分だけ止める"""
import asyncio, base64, contextlib, json, os, socket, subprocess, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = ['--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--force-device-scale-factor=1', '--force-high-performance-gpu']


@contextlib.asynccontextmanager
async def page(query='', size=(1600, 900), ui=False):
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    srv = subprocess.Popen([sys.executable, os.path.join(ROOT, 'server.py'), str(port)], stdout=subprocess.DEVNULL)
    try:
        async with async_playwright() as pw:
            b = await pw.chromium.launch(channel='chrome', headless=True, args=ARGS)
            p = await b.new_page(viewport={'width': size[0], 'height': size[1]})
            seen = []
            p.on('console', lambda m: (seen.append(1), print('[console]', m.type, m.text[:1500])) if m.type in ('error', 'warning') and 'powerPreference' not in m.text and len(seen) < 6 else None)
            p.on('pageerror', lambda e: print('[pageerror]', e))
            q = ('' if ui else 'noloop=1&ui=0&') + f'a=4&b=6&size={size[0]}x{size[1]}&{query}'   # 測る基準は最高品質 (方式 4)。画面の初期の表示は軽い版
            for i in range(20):
                try:
                    await p.goto(f'http://127.0.0.1:{port}/?{q}'); break
                except Exception:
                    await asyncio.sleep(0.2)
            await p.wait_for_function('window.ready||window.failed', timeout=120000)
            f = await p.evaluate('window.failed'); 
            if f: raise RuntimeError(f)
            await p.evaluate(HELP)
            yield p
            await b.close()
    finally:
        srv.terminate(); srv.wait()

HELP = '''() => {
  window.run = async (n, o = {}, c = {}) => { Object.assign(app.opt, o); Object.assign(app.cam, c); for (let i = 0; i < n; i++) { app.step(0); if (i % 8 === 7) await app.idle(); } await app.idle(); };
  window.png = async () => { app.step(0); const u = document.querySelector('#view').toDataURL('image/png'); return u.slice(22); };
  const tone = x => { x *= 1.1; const c = Math.min(1, Math.max(0, x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14))); return c ** (1 / 2.2); };
  window.score = (g, r, box, wet) => { let s = 0, n = 0, e1 = 0, r1 = 0, more = 0, less = 0; for (let i = 0; i < g.w * g.h; i++) { if (box) { const x = i % g.w / g.w, y = (i / g.w | 0) / g.h; if (x < box[0] || y < box[1] || x > box[2] || y > box[3]) continue; } if (wet ? !(g.floor[i * 4 + 3] > 1.5 && r.floor[i * 4 + 3] > 1.5) : g.city[i * 4 + 3] > 0.01) continue; if (!isFinite(r.img[i * 4] + g.img[i * 4])) { window.bad = (window.bad || 0) + 1; continue; } n++; for (let k = 0; k < 3; k++) { const c = wet ? r.city[i * 4 + k] * (3 - r.floor[i * 4 + 3]) : 0, a = g.img[i * 4 + k] - c, b = r.img[i * 4 + k] - c, d = tone(a + c) - tone(b + c); s += d * d; e1 += Math.abs(a - b); r1 += b; if (a > b) more += a - b; else less += b - a; } } return { psnr: +(-10 * Math.log10(s / n / 3)).toFixed(2), rel: +(e1 / r1).toFixed(3), more: +(more / r1).toFixed(3), less: +(less / r1).toFixed(3), px: n }; };
}'''


async def save(p, path):
    d = base64.b64decode(await p.evaluate('png()')); os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(d)
