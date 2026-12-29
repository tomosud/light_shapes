import { bake, CAP0 } from './bake.js';
import { fighters, PARTS, cross, dot, mad, norm } from './scene.js';
import { TATE } from './signs.js';
const $ = s => document.querySelector(s), url = new URLSearchParams(location.search), VER = window.VER || '';
export const MODES = ['反射なし', '無限遠', '箱の補正', '1 段目: 色を追跡', '2・3 段目: 番号を追跡', '正解'];
const opt = { a: 4, b: 3, cmp: 0, cut: 0.5, rough: 0.1, puddle: 0.6, wet: 0.5, wetTaps: 2, near: 1, wave: 0.35, bump: true, relief: true, chars: true, move: true, cam: 0, taps: 4, multi: true, layers: 4, steps: 24, cone: 1, thin: true, view: 0, colorRes: 64, idRes: 64, depthRes: 64, dimRes: 128, dim: true, anim: true, bloom: true, gain: 1.1, aa: true, rep: 1, thick: 0.3, cb: 1.2, ib: 0.25, bin: 5, raw: false, lost: true, wide: true, behind: true, scene: 0, same: false, vis: 2, cutoff: 0.02, hidden: true, gather: false };
const START = { 1: 1, 2: 1, 3: 1 }[url.get('scene')]; if (START) { opt.rough = 0.06; opt.puddle = 1; }
for (const [k, v] of url) if (k in opt) opt[k] = typeof opt[k] === 'boolean' ? v === '1' : +v;
const first = { ...opt }, cap = url.get('cap')?.split(',').map(Number) || CAP0, cam = { yaw: 0, pitch: -0.09, dist: 7.2, x: 0, y: 1.0, z: 0, fov: 46 }, cam0 = { ...cam };
// 場面ごとの最初のカメラ。1〜3 は絵の伸びがはっきり出る所
export const SCENES = [['格闘ステージ', {}, { rough: 0.1, puddle: 0.6 }], ['斜めの看板', { x: -3.6, y: 0.4, z: 1.2, dist: 4.8, pitch: -0.3 }, { rough: 0.06, puddle: 1 }], ['離れた床', { x: 0, z: -24, yaw: -1.0, dist: 5, pitch: -0.2 }, { rough: 0.06, puddle: 1 }], ['手前と奥の境目', { x: 1.2, y: 0.4, z: -3.4, yaw: -0.35, dist: 5, pitch: -0.3 }, { rough: 0.06, puddle: 1 }]];
const BAKED = ['scene', 'colorRes', 'idRes', 'depthRes', 'dimRes', 'layers', 'hidden', 'wide', 'behind'];

const PANEL = [
  ['場面', 'scene', SCENES.map((s, i) => [s[0], i]), '後ろの 3 つは、色を写した絵だと伸びたり途切れたりする場面'],
  ['方式', 'a', MODES.map((s, i) => [s, i]), '正解は本物の形で光線を追う絵。止まっている間に重なって、数秒でなめらかになる'], ['比べ方', 'cmp', [['1 つだけ', 0], ['真ん中の線で分ける', 1], ['2 つ並べる', 2], ['正解も並べる', 3]]], ['もう片方の方式', 'b', MODES.map((s, i) => [s, i])],
  ['途中の値を見る', 'view', [['なし', 0], ['番号', 1], ['マスク', 4], ['奥行き', 2], ['歩数', 3], ['読み取り回数', 5], ['解いた灯の数', 6]], '番号・マスクは「2・3 段目」で、歩数は 40 歩で白、読み取りは 200 回、解いた灯は 20 灯で白'],
  ['濡れた所の粗さ', 'rough', [0.04, 0.6, 0.01]], ['水たまりの広さ', 'puddle', [0, 1, 0.05]], ['床以外の濡れ具合', 'wet', [0, 1, 0.05], '壁・シャッター・車・人物など。0 で乾いた元の見た目'], ['波の高さ', 'wave', [0, 2, 0.05]], ['細かい凹凸', 'bump', 'check'], ['石畳・点字ブロック・マンホール', 'relief', 'check'],
  ['看板を差し替えて点滅', 'anim', 'check', '番号の方式は表を書き換えるだけで床にも映る。色の方式は撮り直さないと変わらない'], ['人物', 'chars', 'check'], ['人物を動かす', 'move', 'check'],
  ['絵の解像度をまとめて変える', 'all', [64, 128, 256, 512, 1024, 2048].map(v => [v, v]), '色・番号・奥行きを同じ解像度にする'],
  ['色の解像度 (1 面)', 'colorRes', [64, 128, 256, 512, 1024, 2048, 4096].map(v => [v, v])], ['番号の解像度 (1 面)', 'idRes', [64, 128, 256, 512, 1024, 2048].map(v => [v, v])], ['奥行きの解像度 (1 面)', 'depthRes', [64, 128, 256, 512, 1024, 2048].map(v => [v, v])],
  ['番号の絵の枚数', 'layers', [[1, 1], [2, 2], [4, 4]], '1 枚が依頼の形。4 枚は、隣り合う灯を別の枚に分けて重なりを拾う'], ['1 枚のとき、隣の 4 画素から集める', 'gather', 'check'], ['光の伸びに沿って調べる本数', 'taps', [1, 2, 4].map(v => [v, v])], ['1 本ごとに奥行きを追う', 'multi', 'check'],
  ['円錐', 'cone', [['緩い円錐', 1], ['安全な円錐', 2], ['等間隔', 0]]], ['看板の絵の位置を、追跡した位置のまま使う', 'raw', 'check', '比較用。交点を計算し直さないと、番号にしても絵が伸びる'], ['撮影点から見えない灯を補う', 'behind', 'check', '物の裏に隠れた灯も番号を残し、裏へ回った光線では見えるとみなす'], ['歩数の上限', 'steps', [4, 96, 1]], ['薄い物の裏を通す', 'thin', 'check'], ['暗い面も足す', 'dim', 'check', '灯でない壁の映り込み。低い解像度の色を別に持つ'],
  ['正解も床の凹凸を同じ粗さ扱いにする', 'same', 'check', '入れると、反射の計算の差だけを比べられる'],
  ['静止中は重ねて縁をなめらかに', 'aa', 'check'], ['にじみ', 'bloom', 'check'], ['露出', 'gain', [0.3, 4, 0.05]],
];
// 並べ方: 区画の形が横長の画面に近くなる方 (縦に積む / 横に並べる)
const tiles = (W, H) => { const n = opt.cmp > 1 ? opt.cmp : 1, off = a => Math.abs(Math.log(a / 1.78)), rows = off(W / (H / n)) <= off(W / n / H), w = rows ? W : Math.floor(W / n), h = rows ? Math.floor(H / n) : H; return { w, h, x: i => rows ? 0 : i * w, y: i => rows ? i * h : 0 }; };
const sync = [], refresh = () => sync.forEach(f => f()); let rebake = () => {};
const look = () => Object.assign(cam, cam0, SCENES[opt.scene][1]); look();
const set = (k, v) => { if (k === 'all') { opt.colorRes = opt.idRes = opt.depthRes = v; } else opt[k] = v; if (k === 'behind') opt.lost = v; if (k === 'scene') { look(); Object.assign(opt, SCENES[v][2]); } refresh(); if (k === 'all' || BAKED.includes(k)) rebake(); };
for (const [label, k, kind, tip] of PANEL) {
  const row = document.createElement('div'); row.className = 'row'; row.innerHTML = `<label for="c-${k}">${label}</label>`;
  if (kind === 'check') { row.classList.add('check'); const i = Object.assign(document.createElement('input'), { type: 'checkbox', id: `c-${k}` }); i.onchange = () => set(k, i.checked); sync.push(() => { i.checked = opt[k]; }); row.prepend(i); }
  else if (Array.isArray(kind[0])) { const g = document.createElement('div'); g.className = 'segs'; g.id = `c-${k}`; g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); for (const [t, v] of kind) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t, onclick: () => set(k, v) }); sync.push(() => b.setAttribute('aria-pressed', k === 'all' ? opt.colorRes === v && opt.idRes === v && opt.depthRes === v : opt[k] === v)); g.append(b); } row.append(g); }
  else { const i = Object.assign(document.createElement('input'), { type: 'range', id: `c-${k}`, min: kind[0], max: kind[1], step: kind[2] }), o = document.createElement('output'); i.oninput = () => set(k, +i.value); sync.push(() => { i.value = opt[k]; o.textContent = opt[k]; }); row.classList.add('range'); row.append(o, i); }
  if (k === 'b') sync.push(() => { row.hidden = !opt.cmp; }); if (tip) { const s = document.createElement('small'); s.textContent = tip; row.append(s); } $('#controls').append(row);
}
$('#reset').onclick = () => { const re = BAKED.some(k => opt[k] !== first[k]); Object.assign(opt, first); look(); refresh(); if (re) rebake(); };
$('#fold').onclick = () => { $('#fold').textContent = $('#panel').classList.toggle('closed') ? '設定' : '閉じる'; };
sync.push(() => { const s = opt.cmp === 1; $('#tags').replaceChildren(...(opt.cmp > 1 ? [opt.a, opt.b, 5].slice(0, opt.cmp) : []).map((m, i) => { const b = document.createElement('b'), t = tiles(innerWidth, innerHeight); b.textContent = MODES[m]; b.style.left = `${t.x(i) + 8}px`; b.style.top = `${t.y(i) + t.h - 34}px`; return b; })); $('#cut').hidden = !s; $('#cut').style.left = `${opt.cut * 100}%`; $('#la').textContent = MODES[opt.a]; $('#lb').textContent = MODES[opt.b]; }); refresh(); addEventListener('resize', refresh);
if (innerWidth < 760) $('#fold').click();
if (url.get('ui') === '0') for (const s of ['#panel', '#ms', '#cut', '#tags']) $(s).style.display = 'none';

const cv = $('#view'), keys = new Set(); let drag = null;
addEventListener('keydown', e => { if (!e.target.matches('input')) keys.add(e.code); }); addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, cut: opt.cmp === 1 && Math.abs(e.clientX / innerWidth - opt.cut) < 0.015, pan: e.button === 2 || e.shiftKey }; }; cv.onpointerup = cv.onpointercancel = () => { drag = null; }; cv.oncontextmenu = e => e.preventDefault();
cv.onpointermove = e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; if (drag.cut) { opt.cut = Math.min(0.98, Math.max(0.02, e.clientX / innerWidth)); refresh(); } else if (drag.pan) { cam.x -= dx * 0.01; cam.y += dy * 0.006; } else { cam.yaw -= dx * 0.004; cam.pitch -= dy * 0.003; } };
cv.onwheel = e => { e.preventDefault(); cam.dist *= Math.exp(e.deltaY * 0.0008); };
const lim = (v, a, b) => Math.min(b, Math.max(a, v));
// 格闘ゲームのように、2 人の間を見ながら限られた範囲を動くカメラ
function view() {
  cam.x = lim(cam.x, -5, 5); cam.y = lim(cam.y, 0.4, 2); cam.dist = lim(cam.dist, 3, 9); cam.pitch = lim(cam.pitch, -0.6, 0.25);
  const c = Math.cos(cam.pitch), f = [Math.sin(cam.yaw) * c, Math.sin(cam.pitch), -Math.cos(cam.yaw) * c], eye = mad([cam.x, cam.y, cam.z], f, -cam.dist); eye[1] = Math.max(eye[1], 0.25); return { eye, f };
}
function matrices({ eye, f }, a, jx, jy) {
  const r = norm(cross(f, [0, 1, 0])), u = cross(r, f), s = 1 / Math.tan(cam.fov * Math.PI / 360) * (a < 1.5 ? a / 1.5 : a > 2.2 ? a / 2.2 : 1), n = 0.05, F = 300, k = F / (n - F), v = [r, u, f.map(x => -x)], vp = []; for (let i = 0; i < 4; i++) { const g = j => i < 3 ? v[j][i] : -dot(v[j], eye); vp.push(g(0) * s / a - g(2) * jx, g(1) * s - g(2) * jy, g(2) * k + (i === 3 ? n * k : 0), -g(2)); }
  // 逆行列は、画面の端への向きを直接組み立てる (奥 = 1 の点だけ使う)
  const inv = [[...r.map(x => x * a / s * F), 0], [...u.map(x => x / s * F), 0], [0, 0, 0, 0], [...mad(eye, f, F), 1]].flat(); return { vp, inv };
}

async function main() {
  const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) throw Error('このブラウザーでは WebGPU が使えません。新しい Chrome か Edge で開いてください');
  const hasT = ad.features.has('timestamp-query'), dev = await ad.requestDevice({ requiredFeatures: ['timestamp-query', 'rg11b10ufloat-renderable', 'float32-blendable', 'float32-filterable'].filter(f => ad.features.has(f)), requiredLimits: { maxBufferSize: ad.limits.maxBufferSize } }), errors = [];
  dev.onuncapturederror = e => { if (errors.length < 20) { errors.push(e.error.message); console.error(e.error.message); } }; dev.lost.then(i => { if (i.reason !== 'destroyed') { window.failed = i.message; $('#status').textContent = `GPU との接続が切れました。再読み込みしてください (${i.message})`; $('#status').hidden = false; } });
  const ctx = cv.getContext('webgpu'), fmt = navigator.gpu.getPreferredCanvasFormat(); ctx.configure({ device: dev, format: fmt });
  const names = ['common', 'geo', 'capture', 'prep', 'cone', 'mip', 'floor', 'lights', 'reflect', 'surface', 'material', 'truth', 'wet', 'wetmat', 'wettruth', 'view', 'post', 'debug'], src = Object.fromEntries(await Promise.all(names.map(async n => { const r = await fetch(`src/${n}.wgsl${VER}`); if (!r.ok) throw Error(`src/${n}.wgsl が読めません`); return [n, await r.text()]; })));
  const uni = new Float32Array(128), H = 'rgba16float', HA = dev.features.has('float32-blendable') && dev.features.has('float32-filterable') ? 'rgba32float' : H, say = s => { $('#status').hidden = false; $('#status').textContent = `${s}…`; }; let W = null, busy = false, want = false;
  async function doBake() { busy = true; do { want = false; const old = W; W = await bake(dev, src, { ...opt, cap }, uni, say); old?.dispose(); cache.clear(); key = ''; } while (want); busy = false; $('#status').hidden = true; }
  rebake = () => { if (busy) want = true; else doBake().catch(fail); };
  const cache = new Map(), modM = dev.createShaderModule({ code: src.common + src.floor + src.lights + src.reflect + src.surface + src.material }), modT = dev.createShaderModule({ code: src.common + src.geo + src.floor + src.lights + src.surface + src.truth }), modV = dev.createShaderModule({ code: src.common + src.geo + src.view }), modP = dev.createShaderModule({ code: src.post }), modW = dev.createShaderModule({ code: src.common + src.geo + src.floor + src.lights + src.reflect + src.wet + src.wetmat }), modX = dev.createShaderModule({ code: src.common + src.geo + src.floor + src.lights + src.surface + src.truth + src.wet + src.wettruth });
  let modD; const pipe = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); }, Z = { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' };
  const consts = m => ({ MODE: m, LAYERS: opt.layers, TAPS: opt.taps, MULTI: +opt.multi, CONE: opt.cone, VIEW: opt.view, THIN: +opt.thin, BIN: opt.bin, VIS: opt.vis, CUT: opt.cutoff, GATHER: +opt.gather, RAW: +opt.raw, LOST: +opt.lost });
  const floorPipe = m => m === 6 ? pipe(['debug', opt.view, opt.cone, opt.thin, opt.bin].join(), () => { modD ||= dev.createShaderModule({ code: src.common + src.geo + src.floor + src.lights + src.reflect + src.surface + src.debug }); return dev.createRenderPipeline({ layout: W.pl(W.L.g0, W.L.maps, W.L.geo), vertex: { module: modD, entryPoint: 'vsFloor' }, fragment: { module: modD, entryPoint: 'fsDebug', targets: [{ format: H }], constants: { CONE: opt.cone, THIN: +opt.thin, BIN: opt.bin, VIEW: opt.view } }, depthStencil: Z }); }) : m === 5 ? pipe('truth', () => dev.createRenderPipeline({ layout: W.pl(W.L.g0, W.L.maps, W.L.geo), vertex: { module: modT, entryPoint: 'vsFloor' }, fragment: { module: modT, entryPoint: 'fsTruth', targets: [{ format: H }] }, depthStencil: Z }))
    : pipe(['mat', m, opt.layers, opt.taps, opt.multi, opt.cone, opt.view, opt.thin, opt.bin, opt.vis, opt.cutoff, opt.gather, opt.raw, opt.lost].join(), () => dev.createRenderPipeline({ layout: W.pl(W.L.g0, W.L.maps, W.L.geo), vertex: { module: modM, entryPoint: 'vsFloor' }, fragment: { module: modM, entryPoint: 'fsFloor', targets: [{ format: H }], constants: consts(m) }, depthStencil: Z }));
  // 床以外の濡れた面。床と同じ描画の中で、床より先に描く (奥行きは比べるだけで書かない)
  const wetPipe = (m, v) => { const module = m === 5 ? modX : modW; return pipe(['wet', v, m, ...(m === 5 ? [] : Object.values(consts(m))), opt.wetTaps, opt.near].join(), () => dev.createRenderPipeline({ layout: W.pl(W.L.g0, W.L.maps, W.L.geo), vertex: { module, entryPoint: v }, fragment: { module, entryPoint: m === 5 ? 'fsWetTruth' : 'fsWet', targets: [{ format: H }], constants: m === 5 ? {} : { ...consts(m), VIEW: 0, WET: 1, NEAR: opt.near, TAPS: Math.min(opt.taps, opt.wetTaps) } }, depthStencil: { ...Z, depthWriteEnabled: false, depthCompare: 'less-equal' } })); };
  const wetDraw = (p, m) => { if (!(opt.wet > 0) || m === 0 || opt.view > 0 && !opt.cmp) return; p.setPipeline(wetPipe(m, 'vsBox')); p.draw(36, W.boxes.length); if (opt.chars) { p.setPipeline(wetPipe(m, 'vsChar')); p.draw(24 * 13 * 6, PARTS * 2); } };
  const cityPipe = () => pipe('city', () => dev.createRenderPipeline({ layout: W.pl(W.L.g0, W.L.maps, W.L.geo), vertex: { module: modV, entryPoint: 'vs' }, fragment: { module: modV, entryPoint: 'city', targets: [{ format: H }] }, depthStencil: { ...Z, depthCompare: 'always' } }));
  const gP = dev.createBindGroupLayout({ entries: [...[0, 1, 2].map(b => ({ binding: b, visibility: 2, texture: { sampleType: 'float' } })), { binding: 3, visibility: 2, sampler: {} }, { binding: 4, visibility: 2, buffer: {} }] }), lP = dev.createPipelineLayout({ bindGroupLayouts: [gP] }), post = (e, format, blend) => dev.createRenderPipelineAsync({ layout: lP, vertex: { module: modP, entryPoint: 'vs' }, fragment: { module: modP, entryPoint: e, targets: [{ format, blend }] } }), kb = { srcFactor: 'constant', dstFactor: 'one-minus-constant' }, add = { srcFactor: 'one', dstFactor: 'one' };
  const [pCopy, pJoin, pDown, pUp, pTone] = await Promise.all([post('copy', HA, { color: kb, alpha: kb }), post('join', H), post('down', H), post('up', H, { color: add, alpha: add }), post('tone', fmt)]), gb = dev.createBuffer({ size: 16, usage: 72 }), smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const qs = hasT && dev.createQuerySet({ type: 'timestamp', count: 6 }), qb = hasT && dev.createBuffer({ size: 48, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }), pool = [], stat = { city: 0, a: 0, b: 0 };
  let X, key = '', acc = 0, clock = 0, last = performance.now(), fps = 60, sizeFix = url.get('size')?.split('x').map(Number), frame = 0;
  function resize() {
    const s = Math.min(devicePixelRatio, 2), [w, h] = sizeFix || [Math.max(8, innerWidth * s | 0), Math.max(8, innerHeight * s | 0)]; if (X?.w === w && X.h === h) return; X?.all.forEach(t => t.destroy()); cv.width = w; cv.height = h;
    const t = (format, k = 1) => dev.createTexture({ size: [Math.max(1, w / k | 0), Math.max(1, h / k | 0)], format, usage: 16 | 4 | 1 }), C = t(H), F = t(H), S = t(H), A = t(HA), z = t('depth32float'), B = [2, 4, 8, 16, 32, 64].map(k => t(H, k)), one = dev.createTexture({ size: [1, 1], format: H, usage: 4 });
    const bg = (a, b, c) => dev.createBindGroup({ layout: gP, entries: [{ binding: 0, resource: a.createView() }, { binding: 1, resource: b.createView() }, { binding: 2, resource: c.createView() }, { binding: 3, resource: smp }, { binding: 4, resource: { buffer: gb } }] }), v = x => x.createView();
    X = { w, h, all: [C, F, S, A, z, one, ...B], C, F, A, S, vC: v(C), vF: v(F), vS: v(S), vA: v(A), vz: v(z), vB: B.map(v), joinS: bg(C, F, one), copyA: bg(S, one, one), toneS: bg(S, one, B[0]), toneA: bg(A, one, B[0]), down: [A, ...B].slice(0, 6).map(x => bg(x, one, one)), downS: bg(S, one, one), up: B.map(x => bg(x, one, one)) }; key = '';
  }
  const animOf = t => (l, i) => { if (l.kind === 3 && l.id < 14) { const k = Math.floor(t / 1.6 + i * 0.37); return [(i * 7 + k) % 9 === 0 ? 0.05 : 1, l.id < TATE ? (l.id + k) % TATE : TATE + (l.id - TATE + k) % 6]; } if (l.kind === 1) return [Math.sin(t * 5 + i) > -0.3 ? 1 : 0.04, l.id]; if (l.kind === 0) return [0.55 + 0.45 * Math.sin(t * 3 + i * 2), l.id]; return [1, l.id]; }; let wasAnim = false;
  function step(dt) {
    if (!W || busy && !W) return; resize(); const truth = opt.a === 5 || opt.cmp > 0 && opt.b === 5 || opt.cmp === 3; if (!truth) clock += dt; frame++; // 正解を出している間は時間を止めて重ねる
    const sp = dt * 3; cam.x += (keys.has('KeyD') - keys.has('KeyA')) * sp; cam.dist += (keys.has('KeyS') - keys.has('KeyW')) * sp; cam.y += (keys.has('KeyE') - keys.has('KeyQ')) * sp * 0.5;
    const t = opt.move ? clock : 0.4, v = view(), nc = opt.chars ? PARTS * 2 : 0, moving = opt.anim || (opt.move && opt.chars), k = JSON.stringify([{ ...opt, bloom: 0, gain: 0, view: opt.view }, cam, X.w, X.h, moving ? t : 0]); if (k !== key) { key = k; acc = 0; }
    const many = truth || opt.aa, max = truth ? 100000 : 64; acc = Math.min(acc + 1, max); const h = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = i / b | 0; } return r - 0.5; }, jx = many && acc > 1 ? h(acc, 2) : 0, jy = many && acc > 1 ? h(acc, 3) : 0, T = tiles(X.w, X.h), { vp, inv } = matrices(v, T.w / T.h, 2 * jx / T.w, 2 * jy / T.h);
    uni.set(vp, 0); uni.set(inv, 16); uni.set([...v.eye, t, T.w, T.h, opt.cut * X.w, frame % 65536, opt.rough, opt.puddle, opt.wave, opt.bump + 2 * opt.relief + 4 + 8 * opt.same], 32); uni.set([...cap, W.zn, -17, 0, -8.7, opt.wet, 17.5, 26, 15, 0, opt.steps, opt.thick, opt.cb, opt.ib, nc, W.free, 8, +opt.dim, jx, jy, W.nFixed, opt.rep], 44);
    dev.queue.writeBuffer(W.ub, 0, uni); if (nc) dev.queue.writeBuffer(W.cb, 0, fighters(t)); dev.queue.writeBuffer(gb, 0, new Float32Array([opt.gain, opt.bloom ? 0.02 : 0, 0, opt.view > 0 && !opt.cmp && opt.a < 5 ? 1 : 0]));
    if (opt.anim || wasAnim) W.writeLights(opt.anim ? animOf(clock) : null); wasAnim = opt.anim;
    const e = dev.createCommandEncoder(), pass = (view, o = {}) => e.beginRenderPass({ colorAttachments: [{ view, loadOp: o.load || 'clear', storeOp: 'store' }], ...(o.z && { depthStencilAttachment: { view: X.vz, depthLoadOp: o.z, depthStoreOp: 'store', ...(o.z === 'clear' && { depthClearValue: 1 }) } }), ...(hasT && o.q !== undefined && { timestampWrites: { querySet: qs, beginningOfPassWriteIndex: o.q, endOfPassWriteIndex: o.q + 1 } }) }), bind = p => { p.setBindGroup(0, W.main0); p.setBindGroup(1, W.maps); p.setBindGroup(2, W.geo); };
    let p = pass(X.vC, { z: 'clear', q: 0 }); p.setPipeline(cityPipe()); bind(p); if (opt.cmp > 1) p.setScissorRect(0, 0, T.x(opt.cmp - 1) + T.w, T.y(opt.cmp - 1) + T.h); p.draw(3); p.end();
    const cut = opt.cmp ? Math.round(opt.cut * X.w) : X.w, fl = (m, x, w, q, load) => { const p = pass(X.vF, { z: 'load', q, load }); bind(p); p.setScissorRect(x, 0, w, X.h); if (w > 0) { wetDraw(p, m); p.setPipeline(floorPipe(m)); p.draw(420 * 320 * 6); } p.end(); }; if (opt.cmp > 1) [opt.a, opt.b, 5].slice(0, opt.cmp).forEach((m, i) => { const p = pass(X.vF, { z: 'load', q: i < 2 ? 2 + i * 2 : undefined, load: i ? 'load' : 'clear' }); bind(p); p.setViewport(T.x(i), T.y(i), T.w, T.h, 0, 1); p.setScissorRect(T.x(i), T.y(i), T.w, T.h); wetDraw(p, m); p.setPipeline(floorPipe(m)); p.draw(420 * 320 * 6); p.end(); }); else { fl(opt.a, 0, cut, 2, 'clear'); fl(opt.cmp ? opt.b : opt.a, cut, X.w - cut, 4, 'load'); }
    const quad = (view, pl, bg, o = {}) => { const p = pass(view, o); p.setPipeline(pl); p.setBindGroup(0, bg); if (o.k) p.setBlendConstant(Array(4).fill(o.k)); p.draw(3); p.end(); };
    quad(X.vS, pJoin, X.joinS); if (many) quad(X.vA, pCopy, X.copyA, { load: acc === 1 ? 'clear' : 'load', k: 1 / acc });
    if (opt.bloom) { X.vB.forEach((b, i) => quad(b, pDown, i ? X.down[i] : many ? X.down[0] : X.downS)); for (let i = 5; i > 0; i--) quad(X.vB[i - 1], pUp, X.up[i], { load: 'load' }); }
    quad(ctx.getCurrentTexture().createView(), pTone, many ? X.toneA : X.toneS);
    let r; if (hasT) { r = pool.pop() || dev.createBuffer({ size: 48, usage: 9 }); e.resolveQuerySet(qs, 0, 6, qb, 0); e.copyBufferToBuffer(qb, 0, r, 0, 48); } dev.queue.submit([e.finish()]);
    if (r) r.mapAsync(1).then(() => { const q = new BigUint64Array(r.getMappedRange()), d = i => Number(q[i + 1] - q[i]) / 1e6, s = { city: d(0), a: d(2), b: d(4) }; r.unmap(); pool.push(r); if (Object.values(s).every(x => x >= 0 && x < 2000)) { api.raw.push(s); if (api.raw.length > 400) api.raw.shift(); for (const k in stat) stat[k] = stat[k] ? stat[k] * 0.93 + s[k] * 0.07 : s[k]; } }).catch(() => {});
  }
  // 測定用: 最後に描いた線形の色 (床だけのマスクつき)
  async function grab() {
    const read = async t => { const k = t.format === 'rgba32float' ? 4 : 2, bpr = Math.ceil(X.w * 4 * k / 256) * 256, b = dev.createBuffer({ size: bpr * X.h, usage: 9 }), e = dev.createCommandEncoder(); e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: bpr }, [X.w, X.h]); dev.queue.submit([e.finish()]); await b.mapAsync(1); const s = new (k === 4 ? Float32Array : Float16Array)(b.getMappedRange()), o = new Float32Array(X.w * X.h * 4); for (let y = 0; y < X.h; y++) o.set(s.subarray(y * bpr / k, y * bpr / k + X.w * 4), y * X.w * 4); b.destroy(); return o; };
    return { w: X.w, h: X.h, img: await read(opt.aa || opt.a === 5 || (opt.cmp && opt.b === 5) || opt.cmp === 3 ? X.A : X.S), city: await read(X.C), floor: await read(X.F) };
  }
  const api = window.app = { opt, cam, set, step, grab, raw: [], errors, get W() { return W; }, get acc() { return acc; }, set clock(v) { clock = v; }, get clock() { return clock; }, view, idle: () => dev.queue.onSubmittedWorkDone(), wait: async () => { while (busy) await new Promise(r => setTimeout(r, 20)); }, doBake, dev };
  await doBake(); window.ready = true;
  const ms = r => { $('#ms').innerHTML = r.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join(''); }, f2 = v => hasT ? `${v.toFixed(2)} ms` : '計測できません'; let n = 0;
  const loop = t => { const dt = Math.min(0.1, (t - last) / 1000); last = t; if (dt > 0) fps = fps * 0.95 + 0.05 / dt; if (!busy) step(dt); if (++n % 15 === 1 && W) { const m = W.mem, use = opt.a === 4 ? m.ids + m.cone + m.dim : opt.a === 3 ? m.color + m.cone : opt.a === 0 || opt.a === 5 ? 0 : m.color; const nm = opt.wet > 0 ? '濡れた面' : '床'; ms([[opt.cmp ? `${nm} ①: ${MODES[opt.a]}` : `${nm}: ${MODES[opt.a]}`, f2(stat.a)], ...(opt.cmp ? [[`${nm} ②: ${MODES[opt.b]}`, f2(stat.b)]] : []), ...(opt.cmp > 1 ? [['1 区画', (t => `${t.w}×${t.h}`)(tiles(X.w, X.h))]] : [['街の表示 (比較の外)', f2(stat.city)], ['画面', `${X.w}×${X.h}`], ['灯', `${W.lights.length}`], ['反射用の絵', `${use.toFixed(1)} MB`], ['毎秒', `${fps.toFixed(0)} コマ`]]), ...(opt.a === 5 || opt.cmp && opt.b === 5 || opt.cmp === 3 ? [['正解を重ねた回数', acc]] : [])]); } requestAnimationFrame(loop); };
  if (url.get('noloop') !== '1') requestAnimationFrame(loop);
}
const fail = e => { console.error(e); window.failed = String(e.stack || e); $('#status').textContent = e.message; $('#status').hidden = false; };
main().catch(fail);
