// ステージの形 (箱) と灯。ここにあるものだけが「本物の形」で、正解の絵も、撮影用のキューブマップも、ここから光線を飛ばして作る
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), mad = (a, b, s) => a.map((v, i) => v + b[i] * s), len = a => Math.hypot(...a), norm = a => { const l = len(a) || 1; return a.map(v => v / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const rightOf = n => Math.abs(n[1]) > 0.99 ? [1, 0, 0] : norm(cross([0, 1, 0], n));
let seed = 7; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[rnd() * a.length | 0], range = (a, b) => a + (b - a) * rnd();
const VEND = 14, SHOP = 15, WIN = 16; let iv = 0, iw = 0; const vert = () => (iv += 3) % 8, wide = () => 8 + (iw += 5) % 6;
const NEON = [[30, 4, 12], [4, 18, 34], [28, 5, 26], [6, 30, 14], [34, 20, 4], [30, 30, 34]];

export function buildScene(test = 0) {
  seed = 7; iv = iw = 0; const boxes = [], L = [];
  const box = (c, h, alb, type = 0, yaw = 0, s = rnd()) => boxes.push({ c, h, alb, type, yaw, s });
  const rect = (c, n, w, h, col, img, o = {}) => L.push({ kind: img === undefined ? 2 : 3, c, dir: norm(n), half: w / 2, size: h / 2, col, id: img ?? 0, ...o });
  const line = (a, b, r, col, o = {}) => L.push({ kind: 1, c: a.map((v, i) => (v + b[i]) / 2), dir: norm(sub(b, a)), half: len(sub(b, a)) / 2, size: r, col, id: 0, ...o });
  const row = (a, b, r, col, n, o = {}) => L.push({ kind: 0, c: a.map((v, i) => (v + b[i]) / 2), dir: norm(sub(b, a)), half: len(sub(b, a)) / 2 * n / (n - 1 || 1), size: r, col, id: n, ...o });
  // type: 0 塗り壁など, 1 窓のある壁, 2 シャッター, 3 塗装した金属 (濡れ方だけが変わる)
  const g = k => [k, k, k];
  // 建物の正面 1 枚。o = 左下の角, r = 右向き, n = 表の向き, w = 幅, H = 高さ
  function front(o, r, n, w, H, near) {
    const at = (x, y, z) => mad(mad([o[0], y, o[2]], r, x), n, z), yaw = Math.atan2(n[0], n[2]), wall = [range(0.16, 0.4), range(0.15, 0.36), range(0.14, 0.34)];
    const cells = Math.max(1, Math.round(w / 8)), pw = w / cells, top = H - 0.6, ph = Math.min(top - 4.4, pw * range(1.3, 1.9));
    for (let i = 0; i < cells; i++) for (let y = 4.4; y + ph * 0.6 < top; y += ph) {
      const h = Math.min(ph, top - y); box(at((i + 0.5) * pw, y + h / 2, 0.06), [pw / 2 - 0.05, h / 2 - 0.03, 0.08], wall, 1, yaw);
      rect(at((i + 0.5) * pw, y + h / 2, 0.155), n, pw - 0.1, h - 0.06, g(range(0.35, 0.95)), WIN + (rnd() * 4 | 0));
    }
    // 1 階: 店先、ひさし、柱
    const shops = Math.max(1, Math.round(w / 5)), sw = w / shops;
    for (let i = 0; i < shops; i++) {
      const x = (i + 0.5) * sw, k = rnd();
      if (k < 0.62) rect(at(x, 1.55, 0.06), n, sw * 0.78, 2.4, [range(0.9, 1.7), range(0.8, 1.4), range(0.6, 1.2)], SHOP); else box(at(x, 1.5, 0.05), [sw * 0.4, 1.4, 0.05], [0.25, 0.26, 0.28], 2, yaw);
      if (rnd() < 0.75) rect(at(x, 3.55, 0.42), n, sw * 0.8, 0.95, g(range(1.5, 2.6)), wide()), box(at(x, 3.55, 0.2), [sw * 0.4 + 0.05, 0.52, 0.2], g(0.06), 3, yaw);
      if (rnd() < 0.7) { const c = pick([[0.5, 0.06, 0.05], [0.05, 0.2, 0.4], [0.4, 0.3, 0.1], [0.08, 0.3, 0.15]]); box(at(x, 2.92, 0.62), [sw * 0.42, 0.05, 0.6], c, 0, yaw); if (near || rnd() < 0.5) row(at(x - sw * 0.38, 2.8, 1.15), at(x + sw * 0.38, 2.8, 1.15), 0.05, [90, 52, 20], Math.round(sw * 2.4)); }
      box(at(i * sw, 2.1, 0.12), [0.14, 2.1, 0.16], g(0.18), 0, yaw);
    }
    // 袖看板 (壁から突き出す。両面)
    const m = near ? 2 : 1 + (rnd() < 0.5);
    for (let i = 0; i < m; i++) { const x = range(0.6, w - 0.6), sh = range(3.2, 6), sw2 = sh * 0.26, y = Math.min(4.8 + sh / 2 + rnd() * 3, H - sh / 2 - 0.5), id = vert(), col = g(range(1.5, 2.8)); box(at(x, y, 0.3 + sw2 / 2), [0.13, sh / 2 + 0.08, sw2 / 2 + 0.08], g(0.05), 3, yaw); rect(at(x + 0.145, y, 0.3 + sw2 / 2), r, sw2, sh, col, id); rect(at(x - 0.145, y, 0.3 + sw2 / 2), r.map(v => -v), sw2, sh, col, id); }
    // ネオン管
    if (near || rnd() < 0.55) { const c = pick(NEON), x = rnd() < 0.5 ? 0.18 : w - 0.18; line(at(x, 4.6, 0.22), at(x, Math.min(H - 1, range(8, 13)), 0.22), 0.03, c); if (rnd() < 0.6) line(at(0.3, 4.32, 0.24), at(w - 0.3, 4.32, 0.24), 0.028, pick(NEON)); }
    for (let i = 0; i < w / 3; i++) box(at(range(0.5, w - 0.5), range(4.8, H - 1.5), 0.36), [0.4, 0.3, 0.2], g(0.35), 0, yaw);   // 室外機
  }
  const block = (x0, x1, z0, z1, H, faces, near) => {
    box([(x0 + x1) / 2, H / 2 - 0.5, (z0 + z1) / 2], [(x1 - x0) / 2, H / 2 + 0.5, (z1 - z0) / 2], g(range(0.12, 0.28)));
    if (faces.includes('S')) front([x0, 0, z1], [1, 0, 0], [0, 0, 1], x1 - x0, H, near); if (faces.includes('N')) front([x1, 0, z0], [-1, 0, 0], [0, 0, -1], x1 - x0, H, near);
    if (faces.includes('E')) front([x1, 0, z1], [0, 0, -1], [1, 0, 0], z1 - z0, H, near); if (faces.includes('W')) front([x0, 0, z0], [0, 0, 1], [-1, 0, 0], z1 - z0, H, near);
  };
  // 奥の 2 つの角と、奥へ伸びる通り
  block(-11.5, -4.5, -19, -8.5, 17, 'SE', true); block(-20, -11.8, -19, -9.2, 22, 'S', true); block(4.8, 12.5, -18, -8.5, 20, 'SW', true); block(12.8, 21, -18, -9, 15, 'S', true);
  for (let z = -19.3, i = 0; z > -88; i++) { const d = range(9, 14), H = range(14, 27); block(-15, -4.5 - (i % 2) * 0.5, z - d, z, H, 'E'); z -= d + 0.3; }
  for (let z = -18.3, i = 0; z > -88; i++) { const d = range(9, 14), H = range(14, 27); block(4.8 + (i % 2) * 0.4, 15, z - d, z, H, 'W'); z -= d + 0.3; }
  block(-9, 9, -104, -94, 30, 'S'); rect([0, 15, -93.4], [0, 0, 1], 9, 4.5, g(3), 13);
  // 左右と手前
  block(-30, -17, -9.2, 1.5, 18, 'E', true); block(-30, -17, 5.5, 16, 14, 'E', true); block(-52, -30, -12, 20, 24, 'E'); block(17.5, 30, -9, 4, 16, 'W', true); block(17.5, 30, 7.5, 16, 21, 'W', true); block(30, 52, -12, 20, 25, 'W');
  block(-16, -5, 15, 26, 19, 'N', true); block(-4.7, 5, 15, 26, 13, 'N', true); block(5.3, 16.5, 15, 26, 23, 'N', true);
  // ステージのまわりの物
  const vend = (x, z, n, c) => { const yaw = Math.atan2(n[0], n[2]), r = rightOf(n); box([x, 0.95, z], [0.5, 0.95, 0.36], c, 3, yaw); rect(mad([x, 1.22, z], n, 0.375), n, 0.86, 1.1, g(2.2), VEND); };
  vend(-6.2, -7.75, [0, 0, 1], [0.5, 0.05, 0.05]); vend(-7.35, -7.75, [0, 0, 1], [0.08, 0.16, 0.45]); vend(6.6, -7.7, [0, 0, 1], [0.5, 0.5, 0.5]); vend(-15.6, 3.2, [1, 0, 0], [0.5, 0.05, 0.05]);
  for (const [x, z, k] of [[-4.6, -6.6, 1], [4.9, -6.4, -1], [-11, 9.5, 1], [11.5, 9.5, -1]]) { box([x, 2.7, z], [0.07, 2.7, 0.07], g(0.12)); box([x + k * 0.75, 5.4, z], [0.8, 0.04, 0.05], g(0.12)); box([x + k * 1.3, 5.36, z], [0.36, 0.05, 0.14], g(0.1)); rect([x + k * 1.3, 5.3, z], [0, -1, 0], 0.62, 0.24, [48, 36, 22]); }
  // 屋台 (赤ちょうちんの列)
  box([-9.4, 0.5, -4.9], [1.3, 0.5, 0.6], [0.3, 0.14, 0.07], 0, 0.12); box([-9.4, 2.3, -4.9], [1.65, 0.06, 1], [0.45, 0.06, 0.05], 0, 0.12); for (const s of [-1, 1]) box([-9.4 + s * 1.25, 1.5, -4.9 + s * 0.4], [0.04, 0.8, 0.04], g(0.15)); rect([-9.35, 1.55, -5.1], [0.12, 0, 1], 2.2, 0.9, [1.9, 1.3, 0.7], SHOP); box([-9.4, 1.55, -5.2], [1.15, 0.5, 0.04], g(0.1), 0, 0.12);
  row([-10.95, 1.95, -3.75], [-7.75, 1.95, -4.1], 0.13, [16, 2.6, 0.9], 6, { free: true });
  // 車 (箱 3 つ) と前後の灯
  const car = (x, z, yaw, c) => { const s = Math.sin(yaw), k = Math.cos(yaw), R = (a, b, y) => [x + a * k + b * s, y, z - a * s + b * k]; box(R(0, 0, 0.62), [2.1, 0.32, 0.85], c, 3, yaw); box(R(-0.15, 0, 1.2), [1.15, 0.3, 0.72], g(0.03), 3, yaw); for (const a of [-1.3, 1.3]) for (const b of [-0.8, 0.8]) box(R(a, b, 0.31), [0.31, 0.31, 0.1], g(0.02), 0, yaw); for (const b of [-0.6, 0.6]) { rect(R(2.12, b, 0.68), [k, 0, -s], 0.3, 0.16, [26, 25, 22]); rect(R(-2.12, b, 0.72), [-k, 0, s], 0.32, 0.14, [14, 0.6, 0.3]); } };
  car(9.6, -5.2, 0.12, [0.5, 0.5, 0.52]); car(1.6, -34, Math.PI / 2, [0.1, 0.12, 0.3]); car(-1.8, -52, -Math.PI / 2, [0.4, 0.05, 0.05]);
  // 立て看板・三角コーン・車止め
  box([-3.2, 0.55, -7.2], [0.3, 0.55, 0.12], g(0.08), 3, 0.3); rect([-3.16, 0.58, -7.065], [Math.sin(0.3), 0, Math.cos(0.3)], 0.52, 0.95, g(2.6), 4);
  box([3.5, 0.6, -7.4], [0.34, 0.6, 0.12], g(0.08), 3, -0.35); rect([3.455, 0.62, -7.27], [Math.sin(-0.35), 0, Math.cos(-0.35)], 0.6, 1.05, g(2.4), 5);
  for (const x of [-6.6, -5.6, 5.8, 6.9, 8]) box([x, 0.4, -6.35], [0.06, 0.4, 0.06], [0.5, 0.4, 0.05]);
  // 通りをまたぐ電球の列 (どこにも貼り付いていない「宙に浮く灯」)
  row([-4.6, 5.0, -8.2], [4.9, 5.2, -8.2], 0.06, [95, 60, 26], 24, { free: true }); row([-12, 5.6, -7.4], [-4.4, 4.9, -6.6], 0.06, [95, 60, 26], 18, { free: true }); row([4.9, 5.0, -6.5], [14, 5.8, -7.6], 0.06, [40, 62, 100], 20, { free: true });
  for (let z = -22; z > -80; z -= 13) row([-4.4, 5.6, z], [4.7, 5.6, z], 0.07, pick([[90, 56, 24], [90, 20, 30], [30, 60, 90]]), 16);
  // 絵の伸びを確かめるための物 (場面 1 と 3 だけ)
  const board = (x, y, z, n, w, h, col, id) => { const yaw = Math.atan2(n[0], n[2]); box(mad([x, y, z], n, -0.07), [w / 2 + 0.06, h / 2 + 0.06, 0.05], g(0.06), 0, yaw, 0.5); box([x - n[0] * 0.07, (y - h / 2) / 2, z - n[2] * 0.07], [0.07, (y - h / 2) / 2, 0.05], g(0.1), 0, yaw, 0.5); rect([x, y, z], n, w, h, g(col), id); };
  if (test === 1) { board(-4.6, 1.15, 0.1, [0, 0, 1], 2.6, 1.5, 2.2, 9); board(4.6, 1.15, 0.1, [0, 0, 1], 2.6, 1.5, 2.2, 11); }   // 撮影点からは 5 度ほどの角度で、薄くしか写らない
  if (test === 3) { box([-1.7, 1.5, -4.4], [0.5, 1.5, 0.3], [0.3, 0.3, 0.32], 0, 0, 0.5); box([1.6, 1.2, -3.6], [0.35, 1.2, 0.35], [0.35, 0.2, 0.1], 0, 0, 0.5); board(-1.8, 1.55, -7, [0, 0, 1], 3.2, 2.2, 2, 8); board(2, 1.55, -7, [0, 0, 1], 3.2, 2.2, 2, 12); }   // 手前の柱が、奥の看板を撮影点から隠す
  return { boxes, lights: L };
}

// 灯 1 つ = 32 バイト (表では 2 画素)。light_shapes と同じ中身
const snorm = v => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff;
export const packDir = d => { const n = norm(d), k = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]); let [x, y, z] = n.map(v => v / k); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; return (snorm(x) | snorm(y) << 16) >>> 0; };
export const packCol = c => { const m = Math.max(...c, 1e-9), e = Math.max(0, Math.min(31, Math.ceil(Math.log2(m / 511 * 512)) + 15)), s = 2 ** (e - 24), q = v => Math.min(511, Math.round(v / s)); return (q(c[0]) | q(c[1]) << 9 | q(c[2]) << 18 | e << 27) >>> 0; };
export function packLight(b, o, l, gain = 1, id = l.id) { b.f.set([...l.c, l.half], o); b.u[o + 4] = packDir(l.dir); b.f[o + 5] = l.size; b.u[o + 6] = (l.kind | id << 2) >>> 0; b.u[o + 7] = packCol(l.col.map(v => v * gain)); }

// 箱の木 (BVH)。items: {lo, hi}。返り値は節 (32 バイト) と並べかえた番号
export function bvh(items) {
  const idx = items.map((_, i) => i), nodes = [], mid = items.map(b => b.lo.map((v, i) => (v + b.hi[i]) / 2));
  const make = (s, n) => {
    const me = nodes.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; nodes.push(0); for (let i = s; i < s + n; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], items[idx[i]].lo[k]); hi[k] = Math.max(hi[k], items[idx[i]].hi[k]); }
    if (n <= 2) { nodes[me] = { lo, hi, a: s, n }; return me; }
    let best = [1e30, 0, 0]; const area = (l, h) => { const d = sub(h, l); return d[0] * d[1] + d[1] * d[2] + d[2] * d[0]; };
    for (let ax = 0; ax < 3; ax++) { const part = idx.slice(s, s + n).sort((p, q) => mid[p][ax] - mid[q][ax]), R = Array(n); let l = [1e9, 1e9, 1e9], h = [-1e9, -1e9, -1e9]; const grow = i => { l = l.map((v, k) => Math.min(v, items[i].lo[k])); h = h.map((v, k) => Math.max(v, items[i].hi[k])); }; for (let i = n - 1; i > 0; i--) { grow(part[i]); R[i] = area(l, h) * (n - i); } l = [1e9, 1e9, 1e9]; h = [-1e9, -1e9, -1e9]; for (let i = 1; i < n; i++) { grow(part[i - 1]); const c = area(l, h) * i + R[i]; if (c < best[0]) best = [c, ax, i]; } }
    const part = idx.slice(s, s + n).sort((p, q) => mid[p][best[1]] - mid[q][best[1]]); part.forEach((v, i) => { idx[s + i] = v; });
    make(s, best[2]); const r = make(s + best[2], n - best[2]); nodes[me] = { lo, hi, a: r, n: 0 }; return me;   // 左の子はいつも次の番号
  };
  make(0, items.length); const b = new ArrayBuffer(32 * nodes.length), f = new Float32Array(b), u = new Uint32Array(b); nodes.forEach((n, i) => { f.set(n.lo, i * 8); u[i * 8 + 3] = n.a; f.set(n.hi, i * 8 + 4); u[i * 8 + 7] = n.n; });
  return { data: b, idx, count: nodes.length };
}
export const boxBounds = b => { const s = Math.abs(Math.sin(b.yaw)), k = Math.abs(Math.cos(b.yaw)), e = [b.h[0] * k + b.h[2] * s, b.h[1], b.h[0] * s + b.h[2] * k]; return { lo: sub(b.c, e), hi: mad(b.c, e, 1) }; };
export const lightBounds = l => { const e = l.kind < 2 ? l.dir.map(v => Math.abs(v) * l.half + l.size + 0.01) : (() => { const x = rightOf(l.dir), y = cross(l.dir, x); return x.map((v, i) => Math.abs(v) * l.half + Math.abs(y[i]) * l.size + 0.005); })(); return { lo: sub(l.c, e), hi: mad(l.c, e, 1) }; };
export function hitBoxes(boxes, o, d, tmax) {   // CPU 版 (灯が撮影点から見えるかの下調べだけに使う)
  for (const b of boxes) { const s = Math.sin(b.yaw), k = Math.cos(b.yaw), p = sub(o, b.c), q = [p[0] * k - p[2] * s, p[1], p[0] * s + p[2] * k], e = [d[0] * k - d[2] * s, d[1], d[0] * s + d[2] * k]; let a = 0, z = tmax; for (let i = 0; i < 3 && a <= z; i++) { const v = 1 / (e[i] || 1e-12), x = (-b.h[i] - q[i]) * v, y = (b.h[i] - q[i]) * v; a = Math.max(a, Math.min(x, y)); z = Math.min(z, Math.max(x, y)); } if (a <= z && a > 1e-4) return true; }
  return false;
}
// 人物 2 人。1 人 = カプセル 17 本 (両端の点と太さ、色)
export const PARTS = 17;
export function fighters(t, ox = 0) {
  const out = [];
  [[-1.25 + ox, 1, [0.62, 0.1, 0.07], [0.09, 0.08, 0.1]], [1.25 + ox, -1, [0.1, 0.24, 0.55], [0.5, 0.48, 0.44]]].forEach(([x, f, top, bot], w) => {
    const b = Math.sin(t * 2.6 + w * 1.7) * 0.025, sw = Math.sin(t * 1.3 + w * 2) * 0.05, skin = [0.5, 0.31, 0.22], P = (a, y, z) => [x + (a + sw) * f, y + b, z], F = (a, y, z) => [x + a * f, y, z];
    const hip = P(0, 0.95, 0), chest = P(0.06, 1.32, 0), neck = P(0.1, 1.5, 0), head = P(0.14, 1.66, 0), sL = P(0.12, 1.42, 0.17), sR = P(-0.02, 1.42, -0.17), hL = P(0.02, 0.93, 0.1), hR = P(-0.02, 0.93, -0.1), kL = F(0.34, 0.55, 0.16), kR = F(-0.2, 0.5, -0.18), aL = F(0.3, 0.1, 0.2), aR = F(-0.48, 0.12, -0.22), eL = P(0.36, 1.2, 0.26), eR = P(0.16, 1.14, -0.28), wL = P(0.56, 1.42, 0.16), wR = P(0.36, 1.36, -0.12);
    out.push([hip, chest, 0.155, top], [chest, P(0.08, 1.42, 0), 0.165, top], [sL, sR, 0.085, top], [neck, head, 0.06, skin], [head, P(0.15, 1.71, 0), 0.105, skin], [P(0.1, 1.74, 0), P(0.12, 1.75, 0), 0.105, [0.04, 0.03, 0.03]], [hL, hR, 0.12, bot], [hL, kL, 0.095, bot], [kL, aL, 0.07, bot], [hR, kR, 0.095, bot], [kR, aR, 0.07, bot], [aL, F(0.46, 0.05, 0.2), 0.05, [0.05, 0.05, 0.05]], [aR, F(-0.34, 0.05, -0.24), 0.05, [0.05, 0.05, 0.05]], [sL, eL, 0.055, skin], [eL, wL, 0.048, skin], [sR, eR, 0.055, skin], [eR, wR, 0.048, skin]);
  });
  const a = new Float32Array(out.length * 12); out.forEach(([p, q, r, c], i) => a.set([...p, r, ...q, 0, ...c, 1], i * 12)); return a;
}
