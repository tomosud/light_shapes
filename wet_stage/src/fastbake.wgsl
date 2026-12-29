// 軽い版の支度: キューブマップの 1 画素に、灯の番号 4 つ (R・G・B・A) を書く。隣り合う灯は別の列に分けてある
struct Cap { face: u32, res: u32, n: u32, zones: u32, tall: f32, a: f32, b: f32, c: f32 }
@group(1) @binding(0) var<uniform> C: Cap;
@group(1) @binding(1) var<storage, read> cls: array<vec4f>;   // 新しい番号順。列, 平均の明るさ, 見える割合, 元の番号
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
fn ray(p: vec2f) -> vec3f { return fromFace(vec3f((p / f32(C.res) * 2.0 - 1.0) * FACE_M, 1.0), C.face); }
fn choose(d: vec3f, w: f32, col: u32, jit: array<vec3f, 4>) -> u32 {
  var bi = array<u32, 6>(); var bs = array<f32, 6>(); let sx = rightOf(d); let sy = cross(d, sx);
  for (var i = 0u; i < min(C.n, 255u); i++) {
    let c = cls[i]; if (u32(c.x) != col) { continue; } let L = light(u32(c.w)); let v = nearestOn(L, U.cap.xyz, d); let r = length(v); if (dot(v, d) <= 0.0) { continue; }
    let e = v / r - d; let q = vec2f(dot(e, sx), dot(e, sy) / C.tall) / w; var area = 4.0 * L.half * L.size * abs(dot(oct(L.dir), v / r)); if ((L.kind & 3u) < 2u) { area = 2.0 * L.half * L.size; }
    let k = 1.0 + dot(q, q); var x = c.y * min(area / (r * r) / (w * w), 1.0) / (k * k); var y = i + 1u; for (var k = 0; k < 6; k++) { if (x > bs[k]) { let a = bs[k]; let b = bi[k]; bs[k] = x; bi[k] = y; x = a; y = b; } }
  }
  var best = -1.0; var id = 0u;
  for (var k = 0; k < 6; k++) {
    if (bi[k] == 0u) { continue; } let L = light(u32(cls[bi[k] - 1u].w)); var see = 0.0; var js = jit;
    for (var i = 0u; i < 4u; i++) { let v = nearestOn(L, U.cap.xyz, js[i]); let r = length(v); let g = traceBox(U.cap.xyz, v / r, r); if (g.t >= r - 0.12) { see += 0.25; } else { let b = traceBox(U.cap.xyz + v * (1.0 - 0.02 / r), -v / r, r); if (b.id == g.id && r - b.t - g.t < 2.0) { see += 0.05; } } }
    let s = bs[k] * (see + 0.01); if (s > best) { best = s; id = bi[k]; }
  }
  return id;
}
@fragment fn pack(@builtin(position) p: vec4f) -> @location(0) vec4u {
  let w = 2.0 * FACE_M / f32(C.res) * C.a; let jit = array<vec3f, 4>(normalize(ray(p.xy + vec2f(-0.37, -0.19))), normalize(ray(p.xy + vec2f(-0.12, 0.43))), normalize(ray(p.xy + vec2f(0.12, 0.04))), normalize(ray(p.xy + vec2f(0.37, -0.33)))); let d = normalize(ray(p.xy));
  return vec4u(choose(d, w, 0u, jit), choose(d, w, 1u, jit), choose(d, w, 2u, jit), choose(d, w, 3u, jit));
}

// ---- 床の表: 床を区画に分け、区画 × 反射の向き (上半分を正方形に展開) ごとに、実際に見えて効く灯を 8 つ選ぶ。書くのは番号だけで、光の結果は書かない ----
const Z_C = vec2f(0.0, -1.0); const Z_H = vec2f(9.5, 7.5); const Z_OCT = 4.0;   // fast.wgsl の cellOf の逆。区画の座標 → 床の場所
fn cellPos(c: vec2f, n: vec2f, o: vec2f) -> vec2f { let q = c - o - n * 0.5; let e = abs(q) - n * 0.5; return Z_C + Z_H * select(q / (n * 0.5), sign(q) * exp2(e / Z_OCT), e > vec2f(0.0)); }
const SPOTS = 8u; const CAND = 16;                               // 区画の中で見る場所の数, 隠れを調べる候補の数
fn behind(b: Box, P: vec3f, R: vec3f, v: vec3f) -> bool {   // 灯 (P + v) が、箱の奥の端より向こうにあるか。描く側の hider と同じ測り方
  let ce = max(length(R.xz), 0.05); let f = R.xz / ce; let s = sin(b.yaw); let k = cos(b.yaw); return dot(v, R) * ce > dot(b.c.xz - P.xz, f) + abs(dot(vec2f(k, -s), f)) * b.h.x + abs(dot(vec2f(s, k), f)) * b.h.z;
}
fn hemi(q: vec2f) -> vec3f { let u = q * 2.0 - 1.0; let v = vec2f(u.x + u.y, u.x - u.y) * 0.5; return normalize(vec3f(v.x, 1.0 - abs(v.x) - abs(v.y), v.y)); }
struct Spot { P: vec3f, R: vec3f, x: vec3f, y: vec3f, s: vec2f }   // 立つ場所, 反射の向き, ぼけの 2 方向と、幅の逆数
fn gleamOf(L: Light, S: Spot) -> f32 {   // その場所で、灯が反射にどれだけ効くか (目安)
  let v = nearestOn(L, S.P, S.R); let z = dot(v, S.R); if (z <= 0.05) { return 0.0; } let r2 = dot(v, v); let e = vec2f(dot(v, S.x), dot(v, S.y)) * S.s / z; let k = 1.0 + dot(e, e);
  var area = 2.0 * L.half * L.size; if ((L.kind & 3u) >= 2u) { area = 4.0 * L.half * L.size * max(-dot(oct(L.dir), v), 0.0) * inverseSqrt(r2); } return min(area * S.s.x * S.s.y / r2, 1.0) / (k * k);
}
@fragment fn zone(@builtin(position) p: vec4f) -> @location(0) vec4u {   // C.tall 濡れた床の粗さ, C.a 乾いた床は何倍粗いか, C.b 灯の数, C.c 棄却の割合
  let zn = vec2f(vec2u(C.zones & 255u, (C.zones >> 8u) & 255u)); let zo = vec2f(vec2u((C.zones >> 16u) & 255u, C.zones >> 24u)); let z = vec2u(p.xy) / C.res; let px = p.xy - vec2f(z * C.res); var S: array<Spot, 8>; var T: array<f32, 8>;
  for (var i = 0u; i < SPOTS; i++) {
    let a = fract(0.5 + f32(i) * vec2f(0.7548777, 0.5698403)); let b = fract(0.5 + f32(i) * vec2f(0.8191725, 0.6710436)); let q = cellPos(vec2f(z) + a, zn, zo); let R = hemi((px + b - 0.5) / f32(C.res));
    let w = 2.0 * C.tall * C.tall * select(1.0, C.a * C.a, (i & 1u) == 1u); let x = normalize(vec3f(1e-5, 1.0, 0.0) - R * dot(R, vec3f(1e-5, 1.0, 0.0))); S[i] = Spot(vec3f(q.x, 0.02, q.y), R, x, cross(R, x), vec2f(1.0 / w, 1.0 / (w * max(R.y, 0.02))));   // 半分の場所は、乾いて粗い床とみなす
  }
  // 点数 = 「その場所の反射の明るさのうち、この灯が占める割合」を全部の場所で足した物。まず隠れを無視して候補を選び、次に候補だけ光線で隠れを調べて並べ直す
  for (var i = 0u; i < min(C.n, 255u); i++) { let c = cls[i]; if (c.x > 3.5) { continue; } let L = light(u32(c.w)); for (var j = 0u; j < SPOTS; j++) { T[j] += c.y * gleamOf(L, S[j]); } }
  var bi: array<u32, 16>; var bs: array<f32, 16>;
  for (var i = 0u; i < min(C.n, 255u); i++) {
    let c = cls[i]; if (c.x > 3.5) { continue; } let L = light(u32(c.w)); var x = 0.0; for (var j = 0u; j < SPOTS; j++) { x += c.y * gleamOf(L, S[j]) / (T[j] + 0.01); } if (x <= bs[CAND - 1]) { continue; }
    var y = i + 1u; for (var k = 0; k < CAND; k++) { if (x > bs[k]) { let a = bs[k]; let b = bi[k]; bs[k] = x; bi[k] = y; x = a; y = b; } }
  }
  var V: array<array<f32, 8>, 16>; var H: array<array<i32, 8>, 16>; var all = 0.0; T = array<f32, 8>();   // H = 隠していた箱 (-1 見える、-2 式では解けない隠れ方)
  for (var k = 0; k < CAND; k++) {
    if (bi[k] == 0u) { break; } let c = cls[bi[k] - 1u]; let L = light(u32(c.w));
    for (var j = 0u; j < SPOTS; j++) { let v = nearestOn(L, S[j].P, S[j].R); let r = length(v); let g = traceBox(S[j].P, v / r, r); let x = c.y * gleamOf(L, S[j]); V[k][j] = x; var h = -1; if (g.t < r - 0.12) { h = -2; if (g.id >= 0 && behind(boxes[g.id], S[j].P, S[j].R, v)) { h = g.id; } } H[k][j] = h; all += x; }
  }
  // 灯を「半分だけ」隠している箱を 1 つ選ぶ。その箱は無い物として灯を選び直し、隠れる割合は描く側が式で解く (区画の境目で縁が階段にならない)
  var wb = -1; var ws = 0.0;
  if (C.face > 0u) { for (var k = 0; k < 4; k++) { for (var j = 0u; j < SPOTS; j++) {
    let b = H[k][j]; if (bi[k] == 0u || b < 0 || b == wb || cls[256 + b].x < 0.5) { continue; } var h = 0.0; for (var m = 0; m < CAND; m++) { for (var q = 0u; q < SPOTS; q++) { if (H[m][q] == b) { h += V[m][q]; } } }
    let s = h * (all - h); if (h > all * 0.02 && s > ws) { ws = s; wb = b; }
  } } }
  for (var k = 0; k < CAND; k++) {
    if (bi[k] == 0u) { break; } let L = light(u32(cls[bi[k] - 1u].w));
    for (var j = 0u; j < SPOTS; j++) {
      if (H[k][j] == -1) { T[j] += V[k][j]; continue; } var ok = false;
      if (H[k][j] == wb) { let v = nearestOn(L, S[j].P, S[j].R); let r = length(v); let d = v / r; let b = boxes[wb]; let e = 1.0 / safe(unyaw(d, b.yaw)); let q = -unyaw(S[j].P - b.c, b.yaw) * e; let o = q + abs(b.h * e); let t = min(o.x, min(o.y, o.z)) + 0.001; ok = t >= r - 0.12 || traceBox(S[j].P + d * t, d, r - t).t >= r - t - 0.12; }
      if (ok) { V[k][j] *= 0.5; T[j] += V[k][j]; } else { V[k][j] = 0.0; }
    }
  }
  var oi: array<u32, 8>; var os: array<f32, 8>;
  for (var k = 0; k < CAND; k++) { var x = 0.0; var y = bi[k]; for (var j = 0u; j < SPOTS; j++) { x += V[k][j] / (T[j] + 0.01); } for (var m = 0; m < 8; m++) { if (x > os[m]) { let a = os[m]; let b = oi[m]; os[m] = x; oi[m] = y; x = a; y = b; } } }
  for (var m = 0; m < 8; m++) { if (os[m] < os[0] * C.c || f32(m) >= C.b) { oi[m] = 0u; } }   // 効かない灯は 0 で棄却。描く側は、0 が出たらそこで止まる
  if (C.face > 0u) { oi[7] = 0u; if (wb >= 0) { oi[7] = u32(cls[256 + wb].x); } }   // 8 つ目の枠は、手前で隠す箱
  return vec4u(oi[0] | (oi[4] << 8u), oi[1] | (oi[5] << 8u), oi[2] | (oi[6] << 8u), oi[3] | (oi[7] << 8u));   // 16 bit に番号 2 つ。効く順に R・G・B・A の下 8 bit、次に上 8 bit
}
