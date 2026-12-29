// 使っているテクスチャを見る画面。開いたときに初めて読み込まれ、閉じている間は GPU にも CPU にも仕事をさせない
import { hitBoxes, mad, norm, sub, dot, len } from './scene.js';
import { IMAGES, FACADE } from './signs.js';
const FACE_M = 1.125, FACES = [['右 +X', 2, 1, 2], ['左 −X', 0, 1, 3], ['上 +Y', 1, 0, 2], ['下 −Y', 1, 2, 0], ['手前 +Z', 3, 1, 3], ['奥 −Z', 1, 1, 2]];   // 名前, 展開図での列と行, 裏返し (1 左右 2 上下)
const KIND = ['点の列', '線', '面', '看板'], RAYS = ['#ff5d5d', '#ffd24a', '#5dff9b', '#5db8ff', '#e08cff'], $ = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
const f2 = v => !isFinite(v) ? '—' : Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(4), v3 = a => `(${[...a].map(v => v.toFixed(2)).join(', ')})`;

// 絵の一覧。k = 種類の番号 (viewer.wgsl と同じ), of = 読むテクスチャ
const LIST = [
  { id: 'ids', k: 0, name: '番号 (R・G)', of: W => W.out.ids, cube: 1, layers: 1, use: 'その方向に見える灯の番号。R＋256×G＝番号＋1、0 は灯なし。色分けは灯ごと。補間せずに読む', bpp: 4 },
  { id: 'mask', k: 1, name: '境界のマスク (B)', of: W => W.out.ids, cube: 1, layers: 1, use: 'その灯が撮影点から見えている割合。白＝丸見え、黒＝物の裏。番号の絵の B で、ここだけ補間して読む', bpp: 4 },
  { id: 'depth', k: 2, name: '奥行き', of: W => W.out.cone, cube: 1, use: '光線を追う形。zn÷奥行き (R)。明るいほど撮影点に近い。紺＝空', bpp: 8, note: '1 枚の絵に奥行き・緩い円錐・安全な円錐が入っている' },
  { id: 'cone', k: 3, name: '緩い円錐', of: W => W.out.cone, cube: 1, use: 'そこから 1 歩でどれだけ進んでよいか (G)。明るいほど大きく進める。既定の追跡で使う', bpp: 8, note: '奥行きと同じ絵の G' },
  { id: 'strict', k: 4, name: '安全な円錐', of: W => W.out.cone, cube: 1, use: '決して形に触れない進み方 (B)。比較用で、既定では使わない', bpp: 8, note: '奥行きと同じ絵の B' },
  { id: 'dim', k: 5, name: '暗い面', of: W => W.out.dim, cube: 1, gain: 12, use: '灯を除いた壁と空の色。番号の方式で、灯でない所の映り込みに足す', bpp: 4 },
  { id: 'color', k: 6, name: '色 (1 段目)', of: W => W.out.color, cube: 1, gain: 1.5, use: '灯も含めた街の色。1 段目・無限遠・箱の補正だけが使う。番号の方式は読まない', bpp: 4 },
  { id: 'signs', k: 7, name: '看板の絵', of: W => W.signs, use: '看板と窓明かりの絵。灯の式が、床から見た正しい位置で引く。反射は縦に 4 倍伸ばした写しを使う (小さいミップの段ほど、縦に長くぼけている)', bpp: 4 },
  { id: 'table', k: 8, name: '灯の表', of: W => W.lightTex, use: '1 灯＝2 画素＝32 バイト。左の画素の色は種類 (橙 点の列・紫 線・水色 面・緑 看板)、右の画素はその灯の色。毎コマ書き換えて点滅させる', bpp: 16 },
  { id: 'irr', k: 9, name: '広がる光', of: W => W.irr[0], gain: 3, use: '街の明るさを 1 m ごとに持つ 3D の絵。床の地の色と、映り込む人物の明るさに使う。試験場面の下ごしらえで、提案の外', bpp: 24 },
];
const dirOf = p => { let x = (p << 16 >> 16) / 32767, y = (p >> 16) / 32767, z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; return norm([x, y, z]); };
const decode = (u, o) => { const f = new Float32Array(u.buffer, u.byteOffset); const c = u[o + 7], e = 2 ** ((c >>> 27) - 24); return { c: [f[o], f[o + 1], f[o + 2]], half: f[o + 3], dir: dirOf(u[o + 4] | 0), size: f[o + 5], kind: u[o + 6] & 3, id: u[o + 6] >>> 2, col: [c & 511, c >>> 9 & 511, c >>> 18 & 511].map(v => v * e) }; };
const css = c => { const m = Math.max(...c, 1e-6); return `rgb(${c.map(v => Math.round(255 * (v / m) ** (1 / 2.2))).join()})`; };
const lightHtml = (n, l, W) => { const cl = W.cls[(n - 1) * 4], seen = W.cls[(n - 1) * 4 + 2], where = n > W.nFixed ? '宙に浮くので絵に入れず、いつも計算' : cl < 0 ? '絵に入れない (床から見えない)' : `${cl + 1} 枚目、撮影点から ${Math.round(seen * 100)}% 見える`;
  const size = l.kind === 0 ? `長さ ${f2(2 * l.half)} m、玉 ${l.id} 個、玉の半径 ${f2(l.size)} m` : l.kind === 1 ? `長さ ${f2(2 * l.half)} m、半径 ${f2(l.size)} m` : `幅 ${f2(2 * l.half)} × 高さ ${f2(2 * l.size)} m${l.kind === 3 ? `、絵 ${l.id}` : ''}`;
  return `<i style="background:${css(l.col)}"></i>灯 <b>${n}</b> ${KIND[l.kind]} ・ ${where}<br>位置 ${v3(l.c)} m ・ ${size}<br>${l.kind < 2 ? '軸' : '表の向き'} ${v3(l.dir)} ・ 色 R ${f2(l.col[0])} G ${f2(l.col[1])} B ${f2(l.col[2])}`; };

export function openViewer({ dev, src, opt, first, getW, consts, camera, close }) {
  const fmt = navigator.gpu.getPreferredCanvasFormat(), cv = $('canvas'), ov = $('canvas'), stage = $('div', { className: 'stage' }, cv, ov), tabs = $('div', { className: 'segs tabs' }), info = $('p', { className: 'info' }), tools = $('div', { className: 'tools' }), px = $('div', { className: 'px' }), pickBox = $('div', { className: 'px pick' }), wide = $('button', { type: 'button', textContent: '広げる' }), shut = $('button', { type: 'button', textContent: '閉じる' });
  const root = $('section', { id: 'tex' }, $('header', {}, $('h1', { textContent: '使っている絵' }), $('span', {}, wide, ' ', shut)), tabs, info, tools, stage, px, pickBox); root.setAttribute('aria-label', '使っている絵'); document.body.append(root);
  const dot0 = $('div', { id: 'dot', hidden: true }); document.body.append(dot0);
  const ctx = cv.getContext('webgpu'); ctx.configure({ device: dev, format: fmt }); const g = ov.getContext('2d');
  const G2 = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: 3, buffer: {} }] }), buf = dev.createBuffer({ size: 64 + 64 * 48, usage: 72 }), bg = dev.createBindGroup({ layout: G2, entries: [{ binding: 0, resource: { buffer: buf } }] }), pk = dev.createBuffer({ size: 32, usage: 72 }), bgK = dev.createBindGroup({ layout: G2, entries: [{ binding: 0, resource: { buffer: pk } }] });
  const mod = dev.createShaderModule({ code: src.common + src.viewer }), rawT = dev.createTexture({ size: [4, 1], format: 'rgba32uint', usage: 17 }), probeT = dev.createTexture({ size: [256, 1], format: 'rgba32float', usage: 17 }), rb = dev.createBuffer({ size: 256, usage: 9 }), pb = dev.createBuffer({ size: 4096, usage: 9 });
  // 反射のシェーダーの写しに、読んだ画素を書き留める行を差し込む。元の行が変わっていたら、黙って外れずに止まる
  const log = (code, pairs) => pairs.reduce((s, [a, b]) => { if (s.split(a).length !== 2) throw Error(`記録を差し込む行が見つかりません: ${a}`); return s.replace(a, () => b); }, code);
  const refl = log(src.reflect, [['fn cone(u: vec2f, f: u32) -> vec2f { steps++; let n = f32(textureDimensions(coneTex).x);', 'fn cone(u: vec2f, f: u32) -> vec2f { steps++; let n = f32(textureDimensions(coneTex).x); if (gStepN < 160u) { gStep[gStepN] = vec4f(floor(clamp(faceUv(u) * n, vec2f(0.0), vec2f(n - 1.0))), f32(f), f32(gRay)); gStepN++; }'],
    ['lostNow = false; let o = P - U.cap.xyz;', 'gRay++; lostNow = false; let o = P - U.cap.xyz;'], ['let rad = footprint(l, h); let uv = faceUv(h.u);', 'let rad = footprint(l, h); let uv = faceUv(h.u); gUv[k] = vec4f(uv, rad, h.t); gF[k] = vec4f(f32(h.f), f32(lostNow), 0.0, 0.0);'],
    ['let fr = min(u32(U.opt2.y), 8u);', 'gId = ids4; gB = b4; gTex = tex; gFc = fc; gNt = nt; let fr = min(u32(U.opt2.y), 8u);'], ['solved++; if ((L.kind & 3u) == 3u)', 'if (gSolN < 24u) { gSol[gSolN] = id + 1u; gSolN++; } solved++; if ((L.kind & 3u) == 3u)'], ['solved++; let e = max(c.r, max(c.g, c.b));', 'if (gSolN < 24u) { gSol[gSolN] = base + j + 1u; gSolN++; } solved++; let e = max(c.r, max(c.g, c.b));']]);
  const lit = log(src.lights, [['let uv = X * vec2f(0.5, -0.5) / hs + 0.5; c *=', 'let uv = X * vec2f(0.5, -0.5) / hs + 0.5; if (gSignN < 16u) { gSign[gSignN] = vec4f(clamp(uv, vec2f(0.0), vec2f(1.0)), f32(id + IMAGES), log2(max(k / (l.sy * hs.x) * 0.5 * f32(textureDimensions(signs).x) * 1.4, 1.0))); gSignN++; } c *=']]);
  const modK = dev.createShaderModule({ code: src.common + src.floor + lit + refl + src.surface + src.probe });
  let W, pipe, pipeRaw, probes = new Map(), cur = LIST.find(l => l.id === first) || LIST[0], layer = 0, level = 0, gain = 1, tiles = [], box = [1, 1], at = null, hov = null, dirty = true, reading = false, probing = false, pick = null, got = null, seenKey = '', again = false;

  const dims = () => { const t = cur.of(W); return cur.k === 9 ? [64, 126] : cur.k === 8 ? [t.width, t.height] : [t.width >> level, t.height >> level]; };
  function layout() {
    const t = cur.of(W), [w, h] = dims(); tiles = [];
    if (cur.cube) { FACES.forEach(([name, x, y, flip], f) => tiles.push({ x: x * 1.04, y: y * 1.04, w: 1, h: 1, z: f + 6 * (cur.layers ? layer : 0), flip, sx: 0, sy: 0, nx: w, ny: h, name, f })); box = [4.12, 3.08]; }
    else if (cur.k === 7) { for (let i = 0; i < IMAGES; i++) tiles.push({ x: i % 5 * 1.04, y: Math.floor(i / 5) * 1.04, w: 1, h: 1, z: i + layer * IMAGES, flip: 0, sx: 0, sy: 0, nx: w, ny: h, name: `${i}${i >= FACADE ? ' 窓明かり' : ''}` }); box = [5.16, 4.12]; }
    else if (cur.k === 8) { for (let y = 0; y < h; y++) for (let s = 0; s < 4; s++) tiles.push({ x: 0, y: (y * 4 + s) * 1.3, w: 32, h: 1, z: 0, flip: 0, sx: s * 32, sy: y, nx: 32, ny: 1, name: '' }); box = [32, h * 5.2]; }
    else { tiles.push({ x: 0, y: 0, w: 64, h: 126, z: layer, flip: 0, sx: 0, sy: 0, nx: 64, ny: 126, name: '上から見た図 (上が奥)' }); box = [64, 126]; } dirty = true;
  }
  const fit = () => { at = null; dirty = true; }, scaleOf = () => Math.min(cv.width / box[0], cv.height / box[1]) * 0.97, view = () => at || { s: scaleOf(), x: (cv.width - box[0] * scaleOf()) / 2, y: (cv.height - box[1] * scaleOf()) / 2 };
  const mem = () => { const t = cur.of(W); let n = 0; for (let m = 0; m < t.mipLevelCount; m++) n += (t.width >> m || 1) * (t.height >> m || 1) * t.depthOrArrayLayers; n *= t.format === 'rgba16float' && cur.k >= 5 && cur.k < 7 ? 8 : cur.bpp; return n >= 104858 ? `${(n / 1048576).toFixed(2)} MB` : `${(n / 1024).toFixed(1)} KB`; };
  const segs = (label, items, now, on) => { const s = $('div', { className: 'segs' }, $('span', { textContent: label })); for (const [t, v] of items) { const b = $('button', { type: 'button', textContent: t, onclick: () => on(v) }); b.setAttribute('aria-pressed', v === now()); s.append(b); } return s; };
  function ui() {
    const t = cur.of(W), sel = f => v => { f(v); hov = null; px.innerHTML = hint; layout(); ui(); };
    tabs.replaceChildren(...LIST.map(l => { const b = $('button', { type: 'button', textContent: l.name, onclick: () => { cur = l; layer = level = 0; gain = 1; at = null; hov = null; px.innerHTML = hint; layout(); ui(); } }); b.setAttribute('aria-pressed', l === cur); return b; }));
    const size = cur.k === 9 ? `64×32×126 × 3 枚 (R・G・B) ・ ${t.format}` : cur.k === 8 ? `${t.width}×${t.height} 画素 (${W.lights.length} 灯) ・ ${t.format}` : cur.k === 7 ? `${t.width}×${t.height} × ${t.depthOrArrayLayers} 枚 (元 ${IMAGES}＋縦に伸ばした写し ${IMAGES}) ・ ${t.format} ・ ミップ ${t.mipLevelCount} 段` : `1 面 ${t.width}×${t.height} × 6 面${cur.layers ? ` × ${t.depthOrArrayLayers / 6} 枚` : ''} ・ ${t.format} ・ ミップ ${t.mipLevelCount} 段`;
    info.innerHTML = `<b>${size} ・ ${mem()}</b><br>${cur.use}${cur.note ? `。${cur.note}` : ''}`;
    tools.replaceChildren();
    if (cur.layers) tools.append(segs('枚', Array.from({ length: t.depthOrArrayLayers / 6 }, (_, i) => [`${i + 1}`, i]), () => layer, sel(v => { layer = v; })));
    if (cur.k === 7) tools.append(segs('絵', [['元の絵', 0], ['縦に 4 倍伸ばした写し', 1]], () => layer, sel(v => { layer = v; })));
    if (cur.k < 8 && t.mipLevelCount > 1) tools.append(segs('ミップ', Array.from({ length: t.mipLevelCount }, (_, i) => [`${i} (${t.width >> i})`, i]), () => level, sel(v => { level = v; })));
    const slide = (label, min, max, step, val, on, show) => { const o = $('output', { textContent: show(val) }), i = $('input', { type: 'range', min, max, step, value: val, oninput: () => { on(+i.value); o.textContent = show(+i.value); dirty = true; } }); i.setAttribute('aria-label', label); return $('label', { className: 'slide' }, label, i, o); };
    if (cur.k === 9) tools.append(slide('高さ', 0, 31, 1, layer, v => { layer = v; layout(); }, v => `${v}〜${v + 1} m`));
    if (cur.gain) tools.append(slide('明るさ', -4, 4, 0.25, Math.log2(gain), v => { gain = 2 ** v; }, v => `×${(2 ** v).toFixed(2)}`));
    tools.append($('button', { type: 'button', textContent: '全体を見る', onclick: fit }), $('button', { type: 'button', textContent: '印へ寄る', onclick: near }));
  }
  const hint = '<span>絵の上: カーソル＝その画素の値、ホイール＝拡大、ドラッグ＝移動</span>'; px.innerHTML = hint;
  const hintPick = '<span>左の床をクリックすると、その点の反射が読んだ画素に印が付く</span>'; pickBox.innerHTML = hintPick;

  // 画面の点 → 絵の画素
  function near() {   // 床の点が読んだ所が、ちょうど収まる大きさに
    if (!got) return; const w = view(), pts = cur.k < 2 ? got.tex.slice(0, got.nt).map(t => uvPoint(t[3] + 6 * layer, t[0], t[1])) : cur.k < 7 ? got.uv.slice(0, got.taps).map((u, i) => uvPoint(got.face[i][0], u[0], u[1])) : cur.k === 7 ? got.signs.map(s => uvPoint(layer ? s[2] : s[2] - IMAGES, s[0], s[1])) : [], q = pts.filter(Boolean).map(p => [(p[0] - w.x) / w.s, (p[1] - w.y) / w.s]); if (!q.length) return;
    const lo = [0, 1].map(i => Math.min(...q.map(p => p[i]))), hi = [0, 1].map(i => Math.max(...q.map(p => p[i]))), d = Math.max(hi[0] - lo[0], hi[1] - lo[1], 0.12) * 1.6, s = Math.min(cv.width, cv.height) / d; at = { s, x: cv.width / 2 - (lo[0] + hi[0]) / 2 * s, y: cv.height / 2 - (lo[1] + hi[1]) / 2 * s }; dirty = true;
  }
  const texelAt = (mx, my) => { const v = view(), x = (mx - v.x) / v.s, y = (my - v.y) / v.s; for (const t of tiles) { const a = (x - t.x) / t.w, b = (y - t.y) / t.h; if (a < 0 || b < 0 || a >= 1 || b >= 1) continue; let i = Math.floor(a * t.nx), j = Math.floor(b * t.ny); const si = i, sj = j; if (t.flip & 1) i = t.nx - 1 - i; if (t.flip & 2) j = t.ny - 1 - j; return { t, si, sj, x: i + t.sx, y: j + t.sy, z: t.z, level }; } return null; };
  const dpr = () => cv.width / Math.max(1, stage.clientWidth); let drag = null;
  ov.onpointerdown = e => { ov.setPointerCapture(e.pointerId); drag = [e.offsetX, e.offsetY]; }; ov.onpointerup = ov.onpointercancel = () => { drag = null; }; ov.onpointerleave = () => { if (!drag) { hov = null; dirty = true; } };
  ov.onpointermove = e => { const k = dpr(); if (drag) { const v = view(); at = { s: v.s, x: v.x + (e.offsetX - drag[0]) * k, y: v.y + (e.offsetY - drag[1]) * k }; drag = [e.offsetX, e.offsetY]; } hov = texelAt(e.offsetX * k, e.offsetY * k); dirty = true; read(); };
  ov.onwheel = e => { e.preventDefault(); const k = dpr(), v = view(), s = Math.min(Math.max(v.s * Math.exp(-e.deltaY * 0.0015), scaleOf() * 0.5), scaleOf() * 400), mx = e.offsetX * k, my = e.offsetY * k; at = { s, x: mx - (mx - v.x) * s / v.s, y: my - (my - v.y) * s / v.s }; dirty = true; };
  wide.onclick = () => { wide.textContent = root.classList.toggle('wide') ? '戻す' : '広げる'; at = null; }; shut.onclick = close;

  function write(h) { const b = new ArrayBuffer(64 + 64 * 48), f = new Float32Array(b), u = new Uint32Array(b), v = view(); f.set([v.x, v.y, v.s, 0]); u.set([cur.k, level, cv.width, cv.height], 4); u.set([h?.x || 0, h?.y || 0, h?.z || 0, W.lights.length], 8); f[12] = (cur.gain || 1) * gain; tiles.forEach((t, i) => { f.set([t.x, t.y, t.w, t.h], 16 + i * 12); u.set([t.z, t.flip, t.sx, t.sy, t.nx, t.ny, 0, 0], 20 + i * 12); }); dev.queue.writeBuffer(buf, 0, b); }
  const run = (view, p, b, n, inst = 1) => { const e = dev.createCommandEncoder(), r = e.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0.027, 0.031, 0.043, 1] }] }); r.setPipeline(p); r.setBindGroup(0, W.main0); r.setBindGroup(1, W.maps); r.setBindGroup(2, b); r.draw(n, inst); r.end(); return e; };
  // カーソルの下の生の値
  async function read() {
    if (reading) { again = true; return; } if (!hov) return; reading = true; const h = hov, w = W, c = cur;
    try {
      write(h); const e = run(rawT.createView(), pipeRaw, bg, 3); e.copyTextureToBuffer({ texture: rawT }, { buffer: rb, bytesPerRow: 256 }, [4, 1]); dev.queue.submit([e.finish()]); await rb.mapAsync(1); const u = new Uint32Array(rb.getMappedRange().slice(0, 64)); rb.unmap(); if (w !== W || c !== cur || !hov) return; show(h, u);
    } catch (e) { if (root.isConnected) console.error(e); } finally { reading = false; if (again) { again = false; read(); } }
  }
  function show(h, u) {
    const r = new Float32Array(u.buffer), n = h.t.nx, head = `${h.t.name ? `${h.t.name} ・ ` : ''}画素 (${h.x}, ${h.y})${cur.k < 8 ? ` 層 ${h.z} ミップ ${h.level}` : ''}`; let s = '';
    const ray = cur.cube && (() => { const a = ((h.x + 0.5) / n * 2 - 1) * FACE_M, b = ((h.y + 0.5) / n * 2 - 1) * FACE_M, q = h.t.f & 1 ? -1 : 1, d = [[q, b, a], [a, q, b], [a, b, q]][h.t.f >> 1]; return { d: norm(d), k: len(d) }; })(); const dir = ray ? ` ・ 向き ${v3(ray.d)}` : '';
    if (cur.k < 2) { const b = [0, 1, 2].map(i => Math.round(r[i] * 255)), id = b[0] + 256 * b[1]; s = `${head}${dir}<br>R <b>${b[0]}</b> G <b>${b[1]}</b> B <b>${b[2]}</b> → 番号 <b>${id}</b>、見える割合 <b>${(b[2] / 255).toFixed(3)}</b><br>${id ? lightHtml(id, decode(u, 4), W) : '灯なし'}`; api.last = { id, b: b[2], light: id ? decode(u, 4) : null }; }
    else if (cur.k < 5) { const z = W.zn / r[0]; s = `${head}${dir}<br>奥行き R <b>${r[0].toFixed(5)}</b>${r[0] > 0 ? ` → 面の軸で ${f2(z)} m、撮影点から ${f2(z * ray.k)} m` : ' → 空'}<br>緩い円錐 G <b>${f2(r[1])}</b> ・ 安全な円錐 B <b>${f2(r[2])}</b>`; api.last = { raw: [...r.slice(0, 3)] }; }
    else if (cur.k < 7) { s = `${head}${dir}<br>R <b>${f2(r[0])}</b> G <b>${f2(r[1])}</b> B <b>${f2(r[2])}</b> (線形の明るさ)`; api.last = { raw: [...r.slice(0, 3)] }; }
    else if (cur.k === 7) { const e = v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); s = `${head}<br>入っている値 R <b>${e(r[0])}</b> G <b>${e(r[1])}</b> B <b>${e(r[2])}</b> ・ 読むと ${f2(r[0])}, ${f2(r[1])}, ${f2(r[2])} (線形)`; api.last = { raw: [...r.slice(0, 3)] }; }
    else if (cur.k === 8) { const id = u[0]; if (id > W.lights.length) s = `${head}<br>空き`; else { const o = 4 + 4 * (h.x & 1); s = `${head} ・ 生の値 ${[0, 1, 2, 3].map(i => u[o + i].toString(16).padStart(8, '0')).join(' ')}<br>${lightHtml(id, decode(u, 4), W)}`; api.last = { id, light: decode(u, 4) }; } }
    else { s = `${head} 高さ ${h.z} ・ x ${(h.x - 32)}〜${h.x - 31} m、z ${h.y - 98}〜${h.y - 97} m<br>` + ['R', 'G', 'B'].map((c, i) => `${c}: 平均 <b>${f2(r[i * 4 + 3])}</b> 傾き ${v3(r.slice(i * 4, i * 4 + 3))}`).join('<br>'); }
    px.innerHTML = s;
  }

  // 床の点。クリックした所へ光線を伸ばし、手前に物が無ければその床で反射の計算を 1 回走らせる
  const hitPeople = (o, d, tm) => { const c = camera().people; for (let i = 0; i + 11 < c.length; i += 12) { for (let j = 0; j <= 8; j++) { const p = [0, 1, 2].map(k => c[i + k] + (c[i + 4 + k] - c[i + k]) * j / 8 - o[k]), t = dot(p, d); if (t > 0 && t < tm && Math.sqrt(Math.max(0, dot(p, p) - t * t)) < c[i + 3]) return true; } } return false; };
  function pickAt(x, y) {
    const c = camera(), d = c.ray(x, y); if (d[1] > -1e-3) return miss('空か建物'); const t = -c.eye[1] / d[1]; if (hitBoxes(W.boxes, c.eye, d, t - 0.1) || hitPeople(c.eye, d, t)) return miss('建物か人物'); pick = { d }; seenKey = ''; probe();
  }
  const miss = s => { pick = got = null; dot0.hidden = true; pickBox.innerHTML = `<span>そこは${s}です。床をクリックしてください</span>`; dirty = true; };
  async function probe() {
    if (!pick || probing) return; const c = camera(), P = pick.P, foot = P || mad(c.eye, pick.d, -c.eye[1] / pick.d[1]), key = JSON.stringify([c.key, P, opt]); if (key === seenKey) return; probing = true; seenKey = key; const w = W, me = pick;
    try {
      const s = c.project(foot), h = foot[1], on = (x, y) => { const d = c.ray(x, y); return mad(c.eye, d, (h - c.eye[1]) / d[1]); }, o = on(s[0], s[1]), wpx = Math.sqrt(len(sub(on(s[0] + 1 / c.scale, s[1]), o)) * len(sub(on(s[0], s[1] + 1 / c.scale), o)));
      const k = consts(4), id = JSON.stringify(k); let p = probes.get(id); if (!p) probes.set(id, p = dev.createRenderPipeline({ layout: W.pl(W.L.g0, W.L.maps, G2), vertex: { module: modK, entryPoint: 'vsAll' }, fragment: { module: modK, entryPoint: 'fsProbe', targets: [{ format: 'rgba32float' }], constants: { ...k, VIEW: 0 } } }));
      dev.queue.writeBuffer(pk, 0, new Float32Array(P ? [P[0], P[2], wpx, 0, 0, 0, 0, 0] : [0, 0, wpx, 1, ...pick.d, 0])); const e = run(probeT.createView(), p, bgK, 3); e.copyTextureToBuffer({ texture: probeT }, { buffer: pb, bytesPerRow: 4096 }, [256, 1]); dev.queue.submit([e.finish()]); await pb.mapAsync(1); const f = new Float32Array(pb.getMappedRange().slice(0)); pb.unmap(); if (w !== W || me !== pick) return;
      const q = i => [...f.subarray(i * 4, i * 4 + 4)], many = (i, n) => Array.from({ length: n }, (_, j) => q(i + j)), n = q(26); pick.P = q(27).slice(0, 3); got = { taps: opt.taps, uv: many(0, 4), face: many(4, 4), tex: many(8, 4), ids: many(12, 4), b: many(16, 4), solved: many(20, 6).flat().slice(0, Math.min(24, n[2])), nt: n[0], signs: many(32, Math.min(16, n[3])), steps: many(48, Math.min(160, n[1])), rough: q(27)[3], out: q(28) }; api.got = got; told(); dirty = true;
    } catch (e) { if (root.isConnected) console.error(e); } finally { probing = false; }
  }
  function told() {
    const c = i => `<em style="background:${RAYS[i]}">${i + 1}</em>`, uniq = [...new Set(got.solved)]; pickBox.innerHTML = `床の点 ${v3(pick.P)} m ・ 粗さ ${got.rough.toFixed(2)} ・ 読み取り ${got.out[3].toFixed(0)} 回<br>` + got.uv.slice(0, got.taps).map((u, i) => `${c(i)}${FACES[got.face[i][0]][0]} ${u[3] > 1e5 ? '空' : `${f2(u[3])} m`}`).join(' ') + `<br>解いた灯 ${uniq.length}: ${uniq.join(', ')}`;
  }
  const uvRect = (z, u, v, n) => { const t = tiles.find(t => t.z === z); if (!t) return null; let i = Math.min(n - 1, Math.floor(u * n)), j = Math.min(n - 1, Math.floor(v * n)); if (t.flip & 1) i = n - 1 - i; if (t.flip & 2) j = n - 1 - j; const w = view(); return [w.x + (t.x + i / n * t.w) * w.s, w.y + (t.y + j / n * t.h) * w.s, t.w / n * w.s, t.h / n * w.s]; };
  const uvPoint = (z, u, v) => { const t = tiles.find(t => t.z === z); if (!t) return null; if (t.flip & 1) u = 1 - u; if (t.flip & 2) v = 1 - v; const w = view(); return [w.x + (t.x + u * t.w) * w.s, w.y + (t.y + v * t.h) * w.s, w.s]; };
  function marks() {
    const k = dpr(), w = view(); g.clearRect(0, 0, ov.width, ov.height); g.font = `${12 * k}px "Yu Gothic UI",Meiryo,sans-serif`; g.textBaseline = 'top';
    const text = (s, x, y, c = '#fff') => { const m = g.measureText(s).width; g.fillStyle = '#101319d8'; g.fillRect(x, y, m + 8 * k, 17 * k); g.fillStyle = c; g.fillText(s, x + 4 * k, y + 2 * k); }, ring = (r, c, lw = 2) => { const a = Math.max(0, 5 * k - r[2]) / 2; g.lineWidth = (lw + 2) * k; g.strokeStyle = '#000'; g.strokeRect(r[0] - a, r[1] - a, r[2] + 2 * a, r[3] + 2 * a); g.lineWidth = lw * k; g.strokeStyle = c; g.strokeRect(r[0] - a, r[1] - a, r[2] + 2 * a, r[3] + 2 * a); };
    const num = (r, i, c) => text(`${i}`, r[0] + r[2] + 4 * k, r[1] + r[3] / 2 - 8 * k, c);
    for (const t of tiles) if (t.name && t.w * w.s > 40 * k) text(t.name, w.x + t.x * w.s, w.y + t.y * w.s);
    if (cur.k === 8 && w.s > 9 * k) tiles.forEach((t, i) => text(`${i * 16 + 1}〜`, Math.max(0, w.x - 44 * k), w.y + t.y * w.s));
    if (got) {
      const n = cur.of(W).width;
      if (cur.k < 2) for (let i = 0; i < got.nt; i++) { const t = got.tex[i], r = uvRect(t[3] + 6 * layer, t[0], t[1], n >> t[2]); if (r) { ring(r, RAYS[i]); num(r, i + 1, RAYS[i]); } }
      else if (cur.k < 5) { for (const s of got.steps) { const r = uvRect(s[2], (s[0] + 0.5) / n, (s[1] + 0.5) / n, n), c = RAYS[Math.min(4, s[3] - 1)]; if (r) { g.fillStyle = '#000'; const m = Math.max(3 * k, Math.min(r[2] * 0.4, 9 * k)), x = r[0] + r[2] / 2, y = r[1] + r[3] / 2; g.fillRect(x - m / 2 - k, y - m / 2 - k, m + 2 * k, m + 2 * k); g.fillStyle = c; g.fillRect(x - m / 2, y - m / 2, m, m); } } for (let i = 0; i < got.taps; i++) { const r = uvRect(got.face[i][0], got.uv[i][0], got.uv[i][1], n); if (r) { ring(r, RAYS[i]); num(r, i + 1, RAYS[i]); } } }
      else if (cur.k < 7) for (let i = 0; i < got.taps; i++) { const p = uvPoint(got.face[i][0], got.uv[i][0], got.uv[i][1]); if (!p) continue; const rad = Math.max(4 * k, got.uv[i][2] * 0.5 / FACE_M * p[2]); for (const [c, lw] of [['#000', 4], [RAYS[i], 2]]) { g.beginPath(); g.arc(p[0], p[1], Math.min(rad, p[2] * 2), 0, 7); g.lineWidth = lw * k; g.strokeStyle = c; g.stroke(); } text(`${i + 1}`, p[0] + 3 * k, p[1] + 3 * k, RAYS[i]); }
      else if (cur.k === 7 && layer === 1) for (const s of got.signs) { const p = uvPoint(s[2], s[0], s[1]); if (!p) continue; for (const [c, lw] of [['#000', 5], ['#ffd24a', 2.5]]) { g.beginPath(); g.arc(p[0], p[1], Math.max(5 * k, 2 ** s[3] / n * p[2] / 2), 0, 7); g.lineWidth = lw * k; g.strokeStyle = c; g.stroke(); } }
      else if (cur.k === 8) for (const id of got.solved) { const i = id - 1, t = tiles[Math.floor(i / 16)]; if (t) ring([w.x + (t.x + i % 16 * 2) * w.s, w.y + t.y * w.s, 2 * w.s, w.s], '#ffffff'); }
    }
    if (hov) { const t = hov.t, c = [t.w / t.nx * w.s, t.h / t.ny * w.s]; g.lineWidth = 2 * k; g.strokeStyle = '#fff'; g.strokeRect(w.x + t.x * w.s + hov.si * c[0], w.y + t.y * w.s + hov.sj * c[1], c[0], c[1]); }
  }
  // 1 コマごとに呼ばれる。変わったときだけ描く
  function tick() {
    const w = getW(); if (!w) return; if (w !== W) { W = w; const lay = W.pl(W.L.g0, W.L.maps, G2), mk = (f, format, topology) => dev.createRenderPipeline({ layout: lay, vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: f, targets: [{ format }] }, primitive: { topology } }); pipe = mk('fs', fmt, 'triangle-strip'); pipeRaw = dev.createRenderPipeline({ layout: lay, vertex: { module: mod, entryPoint: 'vsRaw' }, fragment: { module: mod, entryPoint: 'raw', targets: [{ format: 'rgba32uint' }] } }); probes.clear(); hov = got = null; seenKey = ''; const t = cur.of(W); if (level >= t.mipLevelCount) level = 0; if (cur.layers && layer * 6 >= t.depthOrArrayLayers) layer = 0; px.innerHTML = hint; layout(); ui(); }
    const k = Math.min(devicePixelRatio, 2), cw = Math.max(8, Math.round(stage.clientWidth * k)), ch = Math.max(8, Math.round(stage.clientHeight * k)); if (cv.width !== cw || cv.height !== ch) { cv.width = ov.width = cw; cv.height = ov.height = ch; dirty = true; }
    if (pick) { probe(); if (pick?.P) { const p = camera().project(pick.P); dot0.hidden = !p[2]; dot0.style.left = `${p[0]}px`; dot0.style.top = `${p[1]}px`; } }
    if (cur.k === 8 && opt.anim) dirty = true; if (!dirty) return; dirty = false; write(hov); dev.queue.submit([run(ctx.getCurrentTexture().createView(), pipe, bg, 4, tiles.length).finish()]); marks();
  }
  const api = { tick, pickAt, last: null, got: null, state: () => ({ cur: cur.id, layer, level, tiles, view: view(), got, pick, idle: !reading && !probing }), select: (id, l = 0, m = 0) => { cur = LIST.find(x => x.id === id); layer = l; level = m; at = null; hov = null; px.innerHTML = hint; layout(); ui(); }, near, hover: (x, y) => { hov = texelAt(x, y); dirty = true; read(); return hov && { x: hov.x, y: hov.y, z: hov.z }; }, dispose: () => { pick = null; root.remove(); dot0.remove(); for (const x of [rawT, probeT, buf, pk, rb, pb]) x.destroy(); ctx.unconfigure(); } };
  return api;
}
