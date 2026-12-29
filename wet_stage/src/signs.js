// 看板と窓明かりの絵 (すべて架空)。ぼけた段 (ミップ) と、縦に 4 倍伸ばしてぼかした版を読み込み時に作る
// ミップと縦ぼかしの作り方は light_shapes/src/signs.js から写した
const N = 512;
const W = (c, w, h, f) => { c.save(); c.scale(N / w, N / h); f(c, w, h); c.restore(); };
const text = (c, s, x, y, px, col, w = 800) => { c.font = `${w} ${px}px "Yu Gothic UI",Meiryo,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); };
const fill = (c, k, x, y, w, h) => { c.fillStyle = k; c.fillRect(x, y, w, h); };
const grad = (c, w, h, a) => { const g = c.createLinearGradient(0, 0, 0, h); a.forEach((k, i) => g.addColorStop(i / (a.length - 1), k)); fill(c, g, 0, 0, w, h); };
const tate = (bg, fg, s, extra) => c => W(c, 100, 400, (c, w, h) => { grad(c, w, h, bg); const n = s.length, p = 380 / n; [...s].forEach((k, i) => text(c, k, 50, 10 + p * (i + 0.5), Math.min(p * 0.92, 82), fg)); extra?.(c, w, h); });
const yoko = (bg, fg, s, sub, subc) => c => W(c, 400, 200, (c, w, h) => { grad(c, w, h, bg); text(c, s, 200, sub ? 82 : 102, Math.min(110, 370 / s.length * (/^[\x20-\x7f]+$/.test(s) ? 1.5 : 1)), fg, 900); if (sub) text(c, sub, 200, 160, 38, subc); });
const rnd = s => () => { s = Math.imul(s ^ (s >>> 15), 1 | s); s = (s + Math.imul(s ^ (s >>> 7), 61 | s)) ^ s; return ((s ^ (s >>> 14)) >>> 0) / 4294967296; };
// 窓明かり: 6 列 × 10 段。scene.wgsl の壁の柄 (暗い窓) と同じ割り付け
const win = (seed, rate, tone) => c => W(c, 600, 1000, (c, w, h) => {
  fill(c, '#000', 0, 0, w, h); const r = rnd(seed);
  for (let y = 0; y < 10; y++) { const run = r() < 0.3 ? 1 : 0; const base = tone[r() * tone.length | 0]; for (let x = 0; x < 6; x++) {
    if (r() > rate + run * 0.5) continue; const k = r() < 0.75 ? base : tone[r() * tone.length | 0], X = x * 100 + 14, Y = y * 100 + 22, g = c.createLinearGradient(0, Y, 0, Y + 58); g.addColorStop(0, k); g.addColorStop(1, '#2a2118');
    c.globalAlpha = 0.45 + 0.55 * r(); fill(c, g, X, Y, 72, 58); c.globalAlpha = 1; fill(c, '#000', X + 34, Y, 4, 58); if (r() < 0.4) fill(c, '#00000090', X, Y, 34 * r() + 8, 58); if (r() < 0.25) fill(c, '#000000b0', X + 45, Y + 26, 14, 32);
  } }
});
const warm = ['#ffd9a0', '#ffc777', '#ffe9c8'], cool = ['#dff0ff', '#cfe6ff', '#fff3dc'], mixd = [...warm, ...cool, '#ffb0c0'];
const DRAW = [
  tate(['#c4122e', '#7a0820'], '#fff3cf', '夜灯市場', (c, w, h) => fill(c, '#ffd23c', 0, h - 10, w, 10)),
  tate(['#0a1a50', '#123a9a'], '#9ff0ff', 'カラオケ', (c, w, h) => { c.strokeStyle = '#ff4fd0'; c.lineWidth = 5; c.strokeRect(4, 5, w - 8, h - 10); }),
  tate(['#fff6e0', '#ffe2a0'], '#c01818', '中華そば'),
  tate(['#062a18', '#0b5a30'], '#d8ffd0', '麻雀荘'),
  tate(['#2a0a40', '#8a1f8a'], '#ffd0f4', 'BAR月', (c, w, h) => { c.strokeStyle = '#ffe14a'; c.lineWidth = 4; c.strokeRect(5, 6, w - 10, h - 12); }),
  tate(['#5a0a0a', '#c03010'], '#fff0c0', '焼鳥', (c, w, h) => fill(c, '#ffb030', 0, 0, w, 12)),
  tate(['#f0e4d0', '#e0c8a0'], '#4a2010', '純喫茶'),
  tate(['#04101e', '#0a3050'], '#40e8ff', 'ホテル', (c, w, h) => { c.strokeStyle = '#ff5a30'; c.lineWidth = 6; c.strokeRect(5, 6, w - 10, h - 12); }),
  yoko(['#041a3a', '#052a58'], '#ffffff', 'OPEN', '24 HOURS', '#ff4fa0'),
  yoko(['#ff8a00', '#e02a00'], '#fff8e0', '居酒屋', 'のれん横丁', '#ffe9a0'),
  yoko(['#f4f7f8', '#e6f0ee'], '#00a36c', 'くすり', '深夜営業', '#00764f'),
  yoko(['#12041e', '#3a0a5a'], '#3df0ff', 'GAME', 'ARCADE 3F', '#ffe14a'),
  c => W(c, 400, 200, (c, w, h) => { grad(c, w, h, ['#10226b', '#7a2fb0', '#ff6a5a', '#ffc861']); c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(200, 105, 48, 0, 7); c.fill(); c.fillStyle = '#0b0f2c'; for (let i = 0; i < 18; i++) { const y = [40, 70, 50, 90, 30, 80, 60, 45, 85][i % 9]; c.fillRect(i * 23, 200 - y, 21, y); } text(c, 'NIGHT CITY', 200, 34, 44, '#ffffff', 900); }),
  c => W(c, 400, 200, (c, w, h) => { ['#ff2d55', '#ff9500', '#ffe100', '#28e070', '#18b7ff', '#9b51ff'].forEach((k, i) => fill(c, k, i * w / 6, 0, w / 6 + 1, h)); fill(c, '#08080c', 0, 62, w, 76); text(c, 'FIGHT NIGHT', 200, 102, 54, '#ffffff', 900); }),
  c => W(c, 200, 200, (c, w, h) => { fill(c, '#eaf4ff', 0, 0, w, h); for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) { fill(c, ['#e02020', '#1060d0', '#20a040', '#f0b000', '#ffffff', '#602090'][(x * 5 + y * 2) % 6], 12 + x * 30, 14 + y * 46, 20, 34); fill(c, '#304050', 10 + x * 30, 50 + y * 46, 24, 5); } fill(c, '#203040', 20, 160, 160, 28); }),   // 自動販売機
  c => W(c, 400, 200, (c, w, h) => { grad(c, w, h, ['#fff2d8', '#ffdca0', '#b07840']); for (let i = 0; i < 9; i++) { fill(c, '#5a3418', i * 50 - 3, 0, 6, h); } for (let i = 0; i < 22; i++) fill(c, ['#a03020', '#304a70', '#e8e0d0', '#507040'][i % 4], 8 + i * 18, 110 + (i * 7 % 5) * 5, 12, 60); fill(c, '#3a2010', 0, 100, w, 5); }),   // 店先
  win(11, 0.32, warm), win(23, 0.45, cool), win(37, 0.22, mixd), win(51, 0.6, cool),
];
export const IMAGES = DRAW.length, FACADE = DRAW.length - 4, TATE = 8;   // 0〜TATE-1 は縦長、FACADE 以降は窓明かり (下の壁を隠さない)
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
function tall(a, n, d) { const o = new Float32Array(a.length), K = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16]; for (let y = 0; y < n; y++) for (let j = 0; j < 5; j++) { const s = Math.min(n - 1, Math.max(0, y + (j - 2) * d)) * n * 3, t = y * n * 3, k = K[j]; for (let i = 0; i < n * 3; i++) o[t + i] += a[s + i] * k; } return o; }
const enc = Uint8Array.from({ length: 4096 }, (_, i) => Math.round(255 * (i / 4095) ** (1 / 2.2)));
const bytes = (a, n) => { const b = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { for (let k = 0; k < 3; k++) b[i * 4 + k] = enc[Math.round(4095 * Math.min(1, a[i * 3 + k]))]; b[i * 4 + 3] = 255; } return b; };
// 返り値: layers[絵 + IMAGES*(縦伸ばし)][段]、avg[絵] = 平均の明るさ (rgb)
export function signMips(extra = []) {   // extra = 最後に足す絵 (縦伸ばしの分だけ)
  const cv = new OffscreenCanvas(N, N), c = cv.getContext('2d', { willReadFrequently: true }), flat = [], tallL = [], avg = [];
  for (const f of [...DRAW, ...extra]) {
    c.clearRect(0, 0, N, N); f(c); const px = c.getImageData(0, 0, N, N).data; let n = N, cur = new Float32Array(N * N * 3); const a = [], b = [];
    for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) cur[i * 3 + k] = lin[px[i * 4 + k]];
    for (;;) {
      a.push(bytes(cur, n)); b.push(bytes(tall(tall(cur, n, 1), n, 2), n)); if (n === 1) break;
      const m = n >> 1, K = [0.125, 0.375, 0.375, 0.125], at = i => Math.min(n - 1, Math.max(0, i)), t = new Float32Array(m * n * 3), nx = new Float32Array(m * m * 3);
      for (let y = 0; y < n; y++) for (let x = 0; x < m; x++) for (let j = 0; j < 4; j++) { const s = (y * n + at(x * 2 - 1 + j)) * 3, d = (y * m + x) * 3; for (let k = 0; k < 3; k++) t[d + k] += cur[s + k] * K[j]; }
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let j = 0; j < 4; j++) { const s = (at(y * 2 - 1 + j) * m + x) * 3, d = (y * m + x) * 3; for (let k = 0; k < 3; k++) nx[d + k] += t[s + k] * K[j]; }
      cur = nx; n = m;
    }
    avg.push([...cur]); flat.push(a); tallL.push(b);
  }
  return { size: N, layers: [...flat.slice(0, DRAW.length), ...tallL], avg };
}
