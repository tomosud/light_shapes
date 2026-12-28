// 試し部屋と、光の置き方
const V = { sub: (a, b) => a.map((v, i) => v - b[i]), cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: a => { const l = Math.hypot(...a); return a.map(v => v / l); }, mad: (a, b, s) => a.map((v, i) => v + b[i] * s) };
export { V };
const quad = (o, p, n, m) => { for (const i of [0, 1, 2, 0, 2, 3]) o.push(...p[i], ...(n[0].length ? n[i] : n), ...m); };
function box(o, c, h, m, yaw = 0) {
  const s = Math.sin(yaw), k = Math.cos(yaw), r = v => [v[0] * k + v[2] * s, v[1], -v[0] * s + v[2] * k];
  for (let a = 0; a < 3; a++) for (const d of [-1, 1]) {
    const n = [0, 0, 0]; n[a] = d; const u = (a + 1) % 3, w = (a + 2) % 3, P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const q = [0, 0, 0]; q[a] = d * h[a]; q[u] = x * h[u]; q[w] = y * h[w]; return V.mad(c, r(q), 1); });
    quad(o, P, r(n), m);
  }
}
function ball(o, c, R, m, e = 40) {
  const p = (i, j) => { const a = i / e * Math.PI, b = j / e * 2 * Math.PI; return [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; };
  for (let i = 0; i < e; i++) for (let j = 0; j < e; j++) { const n = [p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1)]; quad(o, n.map(v => V.mad(c, v, R)), n, m); }
}
function tube(o, a, b, R, m, e = 16) {
  const d = V.norm(V.sub(b, a)), x = V.norm(V.cross(Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], d)), y = V.cross(d, x), n = i => { const t = i / e * 2 * Math.PI; return x.map((v, k) => v * Math.cos(t) + y[k] * Math.sin(t)); };
  for (let i = 0; i < e; i++) { const p = n(i), q = n(i + 1); quad(o, [V.mad(a, p, R), V.mad(a, q, R), V.mad(b, q, R), V.mad(b, p, R)], [p, q, q, p], m); }
}
const f32 = new Float32Array(1), snorm = v => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff;
const packDir = d => { const n = V.norm(d), l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]); let x = n[0] / l, y = n[1] / l; if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; return (snorm(x) | snorm(y) << 16) >>> 0; };
const packCol = c => { const m = Math.max(...c, 1e-6), e = Math.max(0, Math.min(31, Math.ceil(Math.log2(m / 511)) + 24)), s = 2 ** (24 - e), q = c.map(v => Math.min(511, Math.round(v * s))); return (q[0] | q[1] << 9 | q[2] << 18 | e << 27) >>> 0; };
export const right = n => Math.abs(n[1]) > 0.99 ? [1, 0, 0] : V.norm(V.cross([0, 1, 0], n));

const row = (a, b, r, col, n) => ({ kind: 0, a, b, size: r, col, n }), line = (a, b, r, col) => ({ kind: 1, a, b, size: r, col });
const rect = (c, dir, w, h, col) => ({ kind: 2, c, dir, half: w / 2, size: h / 2, col }), sign = (c, dir, w, h, gain, layer) => ({ kind: 3, c, dir, half: w / 2, size: h / 2, col: [gain, gain, gain], layer });
const warm = [60, 36, 15], mul = (c, s) => c.map(v => v * s);
export const SETS = [
  { name: '点の列', lights: n => [row([-6, 2.9, -3.2], [6, 2.9, -3.2], 0.05, mul(warm, 2.2), n), row([-4.6, 0.12, -5], [-4.6, 0.12, 4], 0.035, [12, 70, 110], n), row([4.6, 0.12, -5], [4.6, 0.12, 4], 0.035, [110, 22, 55], n)] },
  { name: 'ライン', lights: () => [line([-3.6, 0.35, -5.8], [-3.6, 3.4, -5.8], 0.03, [36, 5, 16]), line([-2.9, 0.35, -5.8], [-2.9, 3.4, -5.8], 0.03, [5, 20, 38]), line([0.2, 2.6, -4.6], [3.4, 2.6, -4.6], 0.03, [34, 33, 30]), line([5.4, 0.3, -3.5], [5.4, 0.3, 2.5], 0.03, [8, 34, 14])] },
  { name: '面', lights: () => [rect([-2.6, 1.75, -5.8], [0, 0, 1], 1.6, 2.6, [5, 4.6, 4]), rect([2.2, 1.5, -5.4], [-0.35, 0, 1], 2.4, 1.2, [1, 2.6, 5.4]), rect([0.4, 3.9, -1.2], [0, -1, 0], 1.6, 1.2, [3.4, 2.5, 1.6])] },
  { name: 'サイネージ', lights: () => [sign([-3.3, 1.75, -5.8], [0, 0, 1], 1.5, 3, 4.5, 0), sign([0.1, 2.3, -5.8], [0, 0, 1], 3.2, 1.6, 4.5, 3), sign([3.5, 1.65, -5.2], [-0.3, 0, 1], 1.4, 2.8, 4.5, 2)] },
  { name: '全部', lights: n => [row([-7, 3.5, -4.6], [7, 3.5, -4.6], 0.045, mul(warm, 1.6), n), sign([-3.3, 1.65, -5.8], [0, 0, 1], 1.4, 2.8, 4, 0), sign([0.1, 2.2, -5.8], [0, 0, 1], 2.8, 1.4, 4, 1), sign([5.6, 1.6, -3.4], [-0.9, 0, 0.5], 1.4, 2.8, 4, 4), line([1.9, 0.4, -5.8], [1.9, 3.1, -5.8], 0.03, [36, 5, 16]), rect([3.5, 1.3, -5.8], [0, 0, 1], 1.4, 2.2, [2.6, 2.2, 1.6]), line([-5.6, 0.25, -5], [-5.6, 0.25, 2], 0.025, [5, 20, 38])] },
];
const mid = l => l.a ? { c: l.a.map((v, i) => (v + l.b[i]) / 2), d: V.sub(l.b, l.a), half: Math.hypot(...V.sub(l.b, l.a)) / 2 } : { c: l.c, d: l.dir, half: l.half };
export function pack(L, slide) {
  const b = new ArrayBuffer(32 * Math.max(1, L.length)), f = new Float32Array(b), u = new Uint32Array(b);
  L.forEach((l, i) => { const m = mid(l), o = i * 8; f.set([...m.c, m.half], o); u[o + 4] = packDir(m.d); f[o + 5] = l.size; u[o + 6] = (l.kind | (l.kind === 0 ? l.n : l.kind === 3 ? (l.layer + slide * 2) % 6 : 0) << 2) >>> 0; u[o + 7] = packCol(l.col); });
  return b;
}
// coarse: スマホ用に、レリーフの板の目を 2 倍に粗くする (光の計算は画素ごとなので、減るのは輪郭の細かさだけ)
export function room(coarse) {
  const o = [], F = [0.075, 0.075, 0.08, 9];
  const plate = (x0, z0, x1, z1, st, m) => { const q = coarse && st < 0.05 ? st * 2 : st, a = Math.round((x1 - x0) / q), b = Math.round((z1 - z0) / q), X = i => x0 + (x1 - x0) * i / a, Z = i => z0 + (z1 - z0) * i / b; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) quad(o, [[X(i), 0, Z(j + 1)], [X(i + 1), 0, Z(j + 1)], [X(i + 1), 0, Z(j)], [X(i), 0, Z(j)]], [0, 1, 0], m); };
  const G = [...F.slice(0, 3), 10]; plate(-9.2, -6.1, 9.2, 9, 0.1, F); plate(-2.7, -1.4, -0.3, 1.8, 0.0125, G); plate(0.3, -1.6, 0.9, 3, 0.0075, G); plate(1.6, -0.6, 2.8, 0.6, 0.0125, G);   // floor.wgsl の ZONES と同じ
  quad(o, [[-14, -0.2, -6], [14, -0.2, -6], [14, 6, -6], [-14, 6, -6]], [0, 0, 1], [0.34, 0.33, 0.32, 0.75]);
  quad(o, [[-9, -0.2, 9], [-9, -0.2, -6], [-9, 6, -6], [-9, 6, 9]], [1, 0, 0], [0.34, 0.33, 0.32, 0.75]);
  quad(o, [[9, -0.2, -6], [9, -0.2, 9], [9, 6, 9], [9, 6, -6]], [-1, 0, 0], [0.34, 0.33, 0.32, 0.75]);
  [0.08, 0.2, 0.35, 0.55].forEach((r, i) => ball(o, [-2.1 + i * 1.4, 0.42, -2.3], 0.42, i % 2 ? [0.5, 0.5, 0.5, r] : [0.85, 0.83, 0.8, 2 + r]));
  box(o, [-3.7, 0.9, -1.4], [0.28, 0.9, 0.28], [0.45, 0.42, 0.4, 0.5], 0.5); box(o, [3.8, 0.35, -1.6], [0.6, 0.35, 0.35], [0.25, 0.27, 0.32, 0.25], -0.4);
  return new Float32Array(o);
}
export function shapes(L, slide) {
  const o = [];
  for (const l of L) {
    const m = mid(l), c = [...l.col, -1];
    if (l.kind === 0) { const d = V.norm(m.d), g = 2 * m.half / l.n; for (let i = 0; i < l.n; i++) ball(o, V.mad(m.c, d, (i + 0.5) * g - m.half), l.size, c, 10); }
    else if (l.kind === 1) tube(o, l.a, l.b, l.size, c);
    else { const n = V.norm(l.dir), x = right(n), y = V.cross(n, x), P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => V.mad(V.mad(l.c, x, a * l.half), y, b * l.size));
      quad(o, P, l.kind === 3 ? [[0, 1, 0], [1, 1, 0], [1, 0, 0], [0, 0, 0]] : n, l.kind === 3 ? [...l.col, -2 - (l.layer + slide * 2) % 6] : c);
      quad(o, P.map(p => V.mad(p, n, -0.03)).reverse(), n.map(v => -v), [0.05, 0.05, 0.05, 0.6]); }
  }
  return new Float32Array(o);
}
