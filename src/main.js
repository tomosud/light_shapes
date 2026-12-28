import { SETS, pack, room, shapes, V } from './scene.js';
import { signMips, LAYERS, STRETCH } from './signs.js';
const $ = s => document.querySelector(s), url = new URLSearchParams(location.search);
// スマホ・タブレットでは、描く画素・絵の細かさ・基準の数を減らす。?phone=1 / 0 で切り替えて確かめられる
const phone = url.has('phone') ? url.get('phone') === '1' : matchMedia('(pointer: coarse)').matches, N = phone ? 256 : 512, RAYS = phone ? 6 : 48, MAXACC = phone ? 800 : 4096, MAXPX = phone ? 1.1e6 : 9e6;
const opt = { set: 3, mode: 0, part: 0, rough: 0.16, puddle: true, count: 24, tex: 3, move: false, gain: 1, rep: 1, wave: 0, bump: true, relief: true, widen: true }, first = { ...opt };
for (const [k, v] of url) if (k in opt) opt[k] = typeof opt[k] === 'boolean' ? v === '1' : +v;
const cam = { eye: [0, 1.6, 5.2], yaw: 0, pitch: -0.13, fov: 62 };
const PANEL = [
  ['光の形', 'set', SETS.map((s, i) => [s.name, i])], ['計算', 'mode', [['軽い式', 0], ['基準（総当たり）', 1], ['左右で比べる', 2]], '基準は数千回ばらまいて足したもの。止まっている間にノイズが消えます'],
  ['見る成分', 'part', [['両方', 0], ['広がる光', 1], ['つや', 2]]], ['路面の粗さ', 'rough', 'range', [0.05, 0.9, 0.01]], ['水たまり（粗さのむら）', 'puddle', 'check'],
  ['床の形', 'wave', [['平ら', 0], ['波打つ', 1]]], ['細かい凹凸（法線マップ相当）', 'bump', 'check'], ['一部をレリーフに', 'relief', 'check', null, '石畳・点字ブロック・マンホール'], ['遠くの凹凸を粗さへ回す', 'widen', 'check', null, '画素より細かい凹凸を消し、その分を粗くして、ちらつきを抑えます'],
  ['点の数（点の列）', 'count', 'range', [4, 200, 1], '数を増やしても式は 1 回のままです'], ['サイネージの絵の引き方', 'tex', [['縦 4 倍の絵', 3], ['単なるぼけ', 1], ['縦の伸びも選ぶ', 2], ['GPU 任せ', 0]], '縦 4 倍の絵 = 先に縦へ伸ばしてぼかした絵を、単なるぼけとして 1 回引く'],
  ['サイネージを切り替える', 'move', 'check'], ['露出', 'gain', 'range', [0.2, 4, 0.05]],
];
const sync = [];
const set = (k, v) => { opt[k] = v; sync.forEach(f => f()); };
for (const [label, k, kind, arg, tip] of PANEL) {
  const seg = Array.isArray(kind), row = document.createElement('div'); row.className = `row ${seg ? '' : kind}`; row.innerHTML = `<label for="c-${k}">${label}</label>`;
  if (seg) { const g = document.createElement('div'); g.className = 'segs'; g.id = `c-${k}`; g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); kind.forEach(([t, v]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => set(k, v); sync.push(() => b.setAttribute('aria-pressed', opt[k] === v)); g.append(b); }); row.append(g); }
  else { const i = document.createElement('input'); i.id = `c-${k}`; if (kind === 'range') { i.type = 'range'; [i.min, i.max, i.step] = arg; const o = document.createElement('output'); i.oninput = () => set(k, +i.value); sync.push(() => { i.value = opt[k]; o.textContent = opt[k]; }); row.append(o, i); } else { i.type = 'checkbox'; i.onchange = () => set(k, i.checked); sync.push(() => { i.checked = opt[k]; }); row.append(i); } }
  const h = seg ? arg : tip; if (typeof h === 'string') { const s = document.createElement('small'); s.textContent = h; row.append(s); } $('#controls').append(row);
}
{ const b = document.createElement('button'); b.textContent = '設定を最初に戻す'; b.onclick = () => { Object.assign(opt, first); Object.assign(cam, { eye: [0, 1.6, 5.2], yaw: 0, pitch: -0.13 }); sync.forEach(f => f()); }; $('#controls').append(b); }
$('#fold').onclick = () => { $('#fold').textContent = $('#panel').classList.toggle('closed') ? '設定を開く' : '閉じる'; };
if (phone || innerWidth <= 640) $('#fold').click();
sync.push(() => { $('#cut').hidden = opt.mode !== 2; }); sync.forEach(f => f());

const keys = new Set(), cv = $('#view'), fingers = new Map();
addEventListener('keydown', e => { if (!e.target.matches('input')) keys.add(e.code); }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
// 1 本指 (マウス) は見回す。2 本指は、ずらすと横と上下へ、つまむ・広げると前後へ動く
const pair = () => { const [a, b] = [...fingers.values()]; return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }; };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); cv.focus(); }; cv.onpointerup = cv.onpointercancel = e => fingers.delete(e.pointerId);
cv.onpointermove = e => {
  const o = fingers.get(e.pointerId); if (!o) return; const two = fingers.size === 2, p = two && pair(); fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 1) { const k = phone ? 0.005 : 0.0035; cam.yaw += (e.clientX - o[0]) * k; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch - (e.clientY - o[1]) * k)); }
  else if (two) { const q = pair(), m = basis(); cam.eye = V.mad(V.mad(cam.eye, m.f, (q.d - p.d) * 0.012), m.r, (p.x - q.x) * 0.008); cam.eye[1] += (q.y - p.y) * 0.008; }
};
const basis = () => { const c = Math.cos(cam.pitch), f = [Math.sin(cam.yaw) * c, Math.sin(cam.pitch), -Math.cos(cam.yaw) * c], r = V.norm(V.cross(f, [0, 1, 0])); return { f, r, u: V.cross(r, f) }; };
// 小さい画面でパネルを開いている間は、絵を空いている側 (縦長なら上、横長なら右) へずらす
const shift = () => { const p = $('#panel'); return !phone || p.hidden || p.classList.contains('closed') ? [0, 0] : innerHeight > innerWidth ? [0, p.offsetHeight / innerHeight] : [p.offsetWidth / innerWidth, 0]; };
function viewProj(a, [ox, oy]) {
  const { f, r, u } = basis(), e = cam.eye, d = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], s = 1 / Math.max(Math.tan(cam.fov * Math.PI / 360), 0.42 / a),   // 縦長の画面では上下を広げ、横が切れないようにする
     n = 0.05, F = 80, k = F / (n - F), v = [[r, 1], [u, 1], [f, -1]].map(([x, g]) => [x[0] * g, x[1] * g, x[2] * g, -d(x, e) * g]);
  const o = []; for (let i = 0; i < 4; i++) o.push(v[0][i] * s / a - v[2][i] * ox, v[1][i] * s - v[2][i] * oy, v[2][i] * k + (i === 3 ? n * k : 0), -v[2][i]); return o;
}

async function main() {
  const ad = await navigator.gpu?.requestAdapter(); if (!ad) throw Error('このブラウザーでは WebGPU が使えません。新しい Chrome か Edge、iPhone なら iOS 26 以降の Safari で開いてください。代わりに動画を流します');
  const hasT = ad.features.has('timestamp-query'), dev = await ad.requestDevice({ requiredFeatures: hasT ? ['timestamp-query'] : [] }), errors = [];
  dev.onuncapturederror = e => { errors.push(e.error.message); console.error(e.error.message); }; dev.lost.then(i => { if (i.reason !== 'destroyed') { $('#status').textContent = 'GPU との接続が切れました。再読み込みしてください'; $('#status').hidden = false; } });
  const ctx = cv.getContext('webgpu'), fmt = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device: dev, format: fmt });
  const get = n => fetch(`src/${n}.wgsl${window.VER || ''}`).then(r => { if (!r.ok) throw Error(n); return r.text(); }), [A, B, C, D] = await Promise.all(['main', 'lights', 'post', 'floor'].map(get));
  const mod = dev.createShaderModule({ code: A + B + D }), post = dev.createShaderModule({ code: C }), H = 'rgba16float';
  const pipe = await dev.createRenderPipelineAsync({ layout: 'auto', vertex: { module: mod, buffers: [{ arrayStride: 40, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x4' }] }] }, fragment: { module: mod, targets: [{ format: H }] }, primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' }, multisample: { count: 4 } });
  const full = (e, format, blend) => dev.createRenderPipelineAsync({ layout: 'auto', vertex: { module: post, entryPoint: 'vs' }, fragment: { module: post, entryPoint: e, targets: [{ format, blend }] } }), k = { srcFactor: 'constant', dstFactor: 'one-minus-constant' };
  const [accP, toneP] = await Promise.all([full('copy', H, { color: k, alpha: k }), full('tone', fmt)]);
  const ub = dev.createBuffer({ size: 128, usage: 72 }), gb = dev.createBuffer({ size: 16, usage: 72 }), lb = dev.createBuffer({ size: 32 * 16, usage: 136 });
  const tx = dev.createTexture({ size: [N, N, LAYERS * STRETCH], format: 'rgba8unorm-srgb', mipLevelCount: Math.log2(N) + 1, usage: 6 });
  const t0 = performance.now(), pics = signMips(N); window.signMs = performance.now() - t0; pics.flat().forEach((m, z) => m.forEach((d, i) => dev.queue.writeTexture({ texture: tx, mipLevel: i, origin: [0, 0, z] }, d, { bytesPerRow: (N >> i) * 4 }, [N >> i, N >> i])));
  const smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 16 });
  const bg = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ub } }, { binding: 1, resource: { buffer: lb } }, { binding: 2, resource: tx.createView({ dimension: '2d-array' }) }, { binding: 3, resource: smp }] });
  const qs = hasT && dev.createQuerySet({ type: 'timestamp', count: 2 }), qb = hasT && dev.createBuffer({ size: 16, usage: 516 }), rb = []; let T, sig = '', key = '', still = 0, resting = false, acc = 0, vb, vn = 0, nl = 0, ms = 0, fps = 60, last = performance.now(), clock = 0, sizeFix = url.get('size')?.split('x').map(Number);
  const rm = room(phone), roomB = dev.createBuffer({ size: rm.byteLength, usage: 40 }); dev.queue.writeBuffer(roomB, 0, rm);
  function resize() {
    const s = Math.min(devicePixelRatio, 2, Math.sqrt(MAXPX / (innerWidth * innerHeight))), [w, h] = sizeFix || [Math.max(1, innerWidth * s | 0), Math.max(1, innerHeight * s | 0)]; if (T?.w === w && T.h === h) return; if (T) for (const t of T.all) t.destroy(); cv.width = w; cv.height = h;
    const t = (format, sampleCount, usage) => dev.createTexture({ size: [w, h], format, sampleCount, usage }), ms4 = t(H, 4, 16), z = t('depth32float', 4, 16), one = t(H, 1, 20), sum = t(H, 1, 20);
    const b = (p, x, g) => dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: [{ binding: 0, resource: x.createView() }, ...(g ? [{ binding: 1, resource: { buffer: gb } }] : [])] });
    T = { w, h, all: [ms4, z, one, sum], ms4: ms4.createView(), z: z.createView(), one: one.createView(), sum: sum.createView(), acc: b(accP, one), tone: b(toneP, sum, true), toneNow: b(toneP, one, true) }; key = '';
  }
  function step(dt, rest) {
    resize(); clock += dt; const m = basis(), sp = dt * (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8 : 2.5), ax = (a, b) => (keys.has(a) - keys.has(b)) * sp;
    cam.eye = V.mad(V.mad(cam.eye, m.f, ax('KeyW', 'KeyS')), m.r, ax('KeyD', 'KeyA')); cam.eye[1] += ax('KeyE', 'KeyQ'); cam.eye = cam.eye.map((v, i) => Math.min([8.6, 5.6, 9][i], Math.max([-8.6, 0.15, -4.8][i], v)));
    const slide = opt.move ? Math.floor(clock / 2.5) % 3 : 0, s = [opt.set, opt.count, slide].join();
    if (s !== sig) { sig = s; const L = SETS[opt.set].lights(opt.count), d = shapes(L, slide); nl = L.length; dev.queue.writeBuffer(lb, 0, pack(L, slide)); if (!vb || vb.size < d.byteLength) { vb?.destroy(); vb = dev.createBuffer({ size: d.byteLength, usage: 40 }); } dev.queue.writeBuffer(vb, 0, d); vn = d.length / 10; }
    const off = shift(), k = JSON.stringify([opt, cam, sig, off]); if (k !== key) { key = k; acc = 0; still = 0; } const ref = opt.mode > 0; resting = rest && (ref ? acc >= MAXACC : ++still > 40); if (resting) return;   // 何も変わらない間は描かない (電池と熱のため)
    if (acc < MAXACC) acc++;
    dev.queue.writeBuffer(ub, 0, new Float32Array([...viewProj(T.w / T.h, off), ...cam.eye, RAYS, opt.mode, opt.part, opt.rough, +opt.puddle, nl, acc, T.w, opt.rep, opt.tex, [2, 2, 1.4, 1.4][opt.tex], opt.wave + 2 * opt.bump + 4 * opt.relief, +opt.widen])); dev.queue.writeBuffer(gb, 0, new Float32Array([opt.gain, 0, 0, 0]));
    const e = dev.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: T.ms4, resolveTarget: T.one, loadOp: 'clear', storeOp: 'discard', clearValue: [0.002, 0.003, 0.006, 1] }], depthStencilAttachment: { view: T.z, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' }, ...(hasT && { timestampWrites: { querySet: qs, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } }) });
    p.setPipeline(pipe); p.setBindGroup(0, bg); p.setVertexBuffer(0, vb); p.draw(vn); p.setVertexBuffer(0, roomB); p.draw(roomB.size / 40); p.end();
    if (ref) { const q = e.beginRenderPass({ colorAttachments: [{ view: T.sum, loadOp: acc === 1 ? 'clear' : 'load', storeOp: 'store' }] }); q.setPipeline(accP); q.setBlendConstant(Array(4).fill(1 / acc)); q.setBindGroup(0, T.acc); q.draw(3); q.end(); }
    const q = e.beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] }); q.setPipeline(toneP); q.setBindGroup(0, ref ? T.tone : T.toneNow); q.draw(3); q.end();
    let r; if (hasT) { r = rb.pop() || dev.createBuffer({ size: 16, usage: 9 }); e.resolveQuerySet(qs, 0, 2, qb, 0); e.copyBufferToBuffer(qb, 0, r, 0, 16); }
    dev.queue.submit([e.finish()]); if (r) r.mapAsync(1).then(() => { const t = new BigUint64Array(r.getMappedRange()), v = Number(t[1] - t[0]) / 1e6; r.unmap(); rb.push(r); if (v >= 0 && v < 1e3) { api.raw.push(v); if (api.raw.length > 200) api.raw.shift(); ms = ms ? ms * 0.95 + v * 0.05 : v; } }).catch(() => {});
  }
  const api = window.app = { opt, cam, set, step, raw: [], errors, idle: () => dev.queue.onSubmittedWorkDone(), get acc() { return acc; } };
  const row = r => { $('#ms').innerHTML = r.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }; let n = 0;
  const loop = t => { const dt = Math.min(0.1, (t - last) / 1000); last = t; if (dt > 0) fps = fps * 0.95 + 0.05 / dt; step(dt, true); if (++n % 15 === 1) row([['描画', hasT ? `${ms.toFixed(2)} ms` : '計測できません'], ['画面', `${T.w}×${T.h}`], ['灯', `${nl} 灯 × 8 個の数`], ['毎秒', resting ? '止まっています' : `${fps.toFixed(0)} コマ`], ...(opt.mode ? [['重ねた回数', acc]] : [])]); requestAnimationFrame(loop); };
  $('#status').hidden = true; window.ready = true; if (url.get('noloop') !== '1') requestAnimationFrame(loop);
}
main().catch(e => {   // 動かない端末では、代わりに動画を見せる
  console.error(e); window.failed = String(e.stack || e); $('#status').textContent = e.message; $('#status').hidden = false; $('#panel').hidden = $('#ms').hidden = true;
  const v = Object.assign(document.createElement('video'), { src: 'docs/demo.mp4', muted: true, loop: true, autoplay: true, playsInline: true, controls: true }); $('#status').append(v);
});
