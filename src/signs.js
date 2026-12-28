// サイネージの絵 (架空)。縦長 3 枚・横長 3 枚を描き、ぼけた段 (ミップ) まで作る
export const LAYERS = 6, STRETCH = 5;   // STRETCH: 縦のぼけが横の 1, 2, 4, 8, 16 倍
let N = 512;
const W = (c, w, h, f) => { c.save(); c.scale(N / w, N / h); f(c, w, h); c.restore(); };
const text = (c, s, x, y, px, col, w = 700) => { c.font = `${w} ${px}px "Yu Gothic UI",Meiryo,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, x, y); };
const grad = (c, w, h, a) => { const g = c.createLinearGradient(0, 0, 0, h); a.forEach((k, i) => g.addColorStop(i / (a.length - 1), k)); c.fillStyle = g; c.fillRect(0, 0, w, h); };
const DRAW = [
  c => W(c, 200, 400, (c, w, h) => { grad(c, w, h, ['#c4122e', '#7a0820']); [...'夜灯市場'].forEach((s, i) => text(c, s, 100, 62 + i * 82, 76, '#fff3cf')); c.fillStyle = '#ffd23c'; c.fillRect(0, 368, w, 32); }),
  c => W(c, 400, 200, (c, w, h) => { c.fillStyle = '#041a3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#19d3ff'; c.lineWidth = 9; c.strokeRect(14, 14, w - 28, h - 28); text(c, 'OPEN', 200, 82, 100, '#ffffff', 900); text(c, '24 HOURS', 200, 156, 36, '#ff4fa0'); }),
  c => W(c, 200, 400, (c, w, h) => { grad(c, w, h, ['#10226b', '#7a2fb0', '#ff6a5a', '#ffc861']); c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(100, 215, 52, 0, 7); c.fill(); c.fillStyle = '#0b0f2c'; for (let i = 0; i < 9; i++) { const y = [70, 120, 90, 150, 60, 130, 100, 80, 140][i]; c.fillRect(i * 23, 400 - y, 21, y); } text(c, 'NIGHT', 100, 56, 48, '#ffffff', 900); }),
  c => W(c, 400, 200, (c, w, h) => { ['#ff2d55', '#ff9500', '#ffe100', '#28e070', '#18b7ff', '#9b51ff'].forEach((k, i) => { c.fillStyle = k; c.fillRect(i * w / 6, 0, w / 6 + 1, h); }); c.fillStyle = '#08080c'; c.fillRect(0, 62, w, 76); text(c, 'COLOR TEST', 200, 102, 50, '#ffffff', 900); }),
  c => W(c, 200, 400, (c, w, h) => { c.fillStyle = '#f4f7f8'; c.fillRect(0, 0, w, h); c.fillStyle = '#00a36c'; c.fillRect(0, 0, w, 110); c.fillRect(82, 160, 36, 120); c.fillRect(40, 202, 120, 36); text(c, 'くすり', 100, 58, 54, '#ffffff'); text(c, '深夜営業', 100, 340, 42, '#00764f'); }),
  c => W(c, 400, 200, (c, w, h) => { grad(c, w, h, ['#ff8a00', '#e02a00']); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(270, 40); c.lineTo(372, 100); c.lineTo(270, 160); c.fill(); text(c, '駅はこちら', 140, 100, 48, '#ffffff'); }),
];
const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
// 縦だけさらにぼかす。間を 2 倍ずつ空けた 5 点の重みを重ねるので、幅が広くても軽い
function tall(a, n, d) {
  const o = new Float32Array(a.length), K = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];
  for (let y = 0; y < n; y++) for (let j = 0; j < 5; j++) { const s = Math.min(n - 1, Math.max(0, y + (j - 2) * d)) * n * 3, t = y * n * 3, k = K[j]; for (let i = 0; i < n * 3; i++) o[t + i] += a[s + i] * k; }
  return o;
}
const enc = Uint8Array.from({ length: 4096 }, (_, i) => Math.round(255 * (i / 4095) ** (1 / 2.2)));
const bytes = (a, n) => { const b = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { for (let k = 0; k < 3; k++) b[i * 4 + k] = enc[Math.round(4095 * a[i * 3 + k])]; b[i * 4 + 3] = 255; } return b; };
// 返り値は [伸ばし方][絵][段]。size = 1 辺の画素数
export function signMips(size) {
  N = size;
  const cv = new OffscreenCanvas(N, N), c = cv.getContext('2d', { willReadFrequently: true });
  const all = Array.from({ length: STRETCH }, () => []);
  DRAW.forEach(f => {
    c.clearRect(0, 0, N, N); f(c); const px = c.getImageData(0, 0, N, N).data; let n = N, cur = new Float32Array(N * N * 3); const out = [px], more = Array.from({ length: STRETCH - 1 }, () => []), wide = () => { let t = cur; for (let k = 0; k < STRETCH - 1; k++) { t = tall(t, n, 2 ** k); more[k].push(bytes(t, n)); } };
    for (let i = 0; i < N * N; i++) for (let k = 0; k < 3; k++) cur[i * 3 + k] = lin[px[i * 4 + k]];
    wide();
    while (n > 1) {   // 1:3:3:1 の重みで半分にする (箱より角が立たない)
      const m = n >> 1, K = [0.125, 0.375, 0.375, 0.125], at = i => Math.min(n - 1, Math.max(0, i)), t = new Float32Array(m * n * 3), nx = new Float32Array(m * m * 3);
      for (let y = 0; y < n; y++) for (let x = 0; x < m; x++) for (let j = 0; j < 4; j++) { const s = (y * n + at(x * 2 - 1 + j)) * 3, d = (y * m + x) * 3; for (let k = 0; k < 3; k++) t[d + k] += cur[s + k] * K[j]; }
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let j = 0; j < 4; j++) { const s = (at(y * 2 - 1 + j) * m + x) * 3, d = (y * m + x) * 3; for (let k = 0; k < 3; k++) nx[d + k] += t[s + k] * K[j]; }
      out.push(bytes(nx, m)); cur = nx; n = m; wide();
    }
    all[0].push(out); more.forEach((m, k) => all[k + 1].push(m));
  });
  return all;
}
