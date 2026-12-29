// 軽い版の本体 (床と、床以外の濡れた面で共通)。番号 4 つを RGBA 1 枚に詰めた絵を読み、どの種類の灯も同じ 1 つの式で解く。補間・ミップ・マスクは使わない
override TAKE: u32 = 2u;     // 番号の絵を読む回数 (反射の縦の伸びに沿って)
override HUNT: i32 = 1;      // 光線の距離の求め方: 0 箱, 1 緩い円錐で 1 本, 2 奥行きを見て n 回近づける
override TRIES: u32 = 4u;    // HUNT = 2 の回数
override DIM: bool = true; override DIM1: bool = false;   // DIM1 = 暗い面は真ん中の 1 点だけ読む
 override FOLK: bool = true; override SEE: i32 = 2;   // 隠れ: 0 調べない, 1 二択, 2 点ごとの距離を、灯に近い点ほど重く混ぜる
override FREE: u32 = 4u;    // 宙に浮く灯の数。表の先頭に並べ、番号を読まずにいつも解く
override ALL: bool = false;   // 調べ物用: 番号を使わず全部の灯を解く
override FORM: i32 = 3;      // 灯の式: 0 横 × 縦, 1 小さい灯の補正つき, 2 閉じた正確な式, 3 補正を灯のある向きで求める
override OLD: i32 = 0;    // 調べ物用: 元の版の式で解く (1 全部, 2 面だけ, 3 線と点の列だけ)
override FIX: bool = false;    // 斜めから見たときの正確な補正をかける
override FINE: bool = false;   // 調べ物用: 細かい凹凸のついた向きのまま追う
override ZIG: f32 = 0.7;     // 調べる点を左右へ互い違いにずらす幅 (ぼけの幅に対して)。細い柱に全部の点が当たるのを防ぐ
override SHARP: f32 = 0.7;   // 看板の絵のぼかし具合
override SOFT: f32 = 0.0;    // 隠れの境目のなだらかさ (距離に対する割合)
override BLUR: f32 = 0.0;    // 番号の絵の升目の境を、画素ごとの乱れで散らす幅 (升目に対して)
override EACH: bool = true;   // 番号を読む点ごとに距離を求める (false = 1 本を使い回す)
@group(3) @binding(0) var ids8: texture_2d_array<u32>;   // 面ごとに 1 枚。R・G・B・A = 灯の番号 (0 = なし)
@group(3) @binding(1) var rec: texture_2d<f32>;          // 灯 1 つ 4 画素: 中心と絵 / 横の向きと半幅 / 表の向きと半高 / 色と絵の繰り返し (負 = 線)
fn cdf(t: vec2f) -> vec2f { return t * inverseSqrt(1.0 + t * t); }
var<private> S0: Surf; var<private> rand: vec2f;
fn corner(x: f32, y: f32) -> f32 { let a = inverseSqrt(1.0 + x * x); let b = inverseSqrt(1.0 + y * y); return (x * a * atan(y * a) + y * b * atan(x * b)) * 0.63661977; }
fn part(X: vec2f, h: vec2f, w: vec2f, u: vec2f, dot0: f32) -> f32 {   // ぼけた円のうち、板に入る割合
  if (FORM == 2) { let a = (X - h) * w; let b = (X + h) * w; return max(corner(b.x, b.y) - corner(a.x, b.y) - corner(b.x, a.y) + corner(a.x, a.y), 0.0) * 0.25; }
  let c = cdf((h - X) * w) + cdf((h + X) * w); let p = c.x * c.y * 0.25; if (FORM == 0) { return p; }
  let d = max(abs(X) - h, vec2f(0.0)) * w; let q = 1.0 + d * d; let e = h * w; let s = 1.0 / (1.0 + e * e / (q.x + q.y - 1.0)); let k = s.x * s.y;   // 小さい灯は、横 × 縦では真ん中が暗く、裾の形も違う。大きさに応じて、点とみなした濃さの比を掛ける
  let t = q.x * q.y; if (FORM == 1) { let r = q.x + q.y - 1.0; return p * mix(1.0, 1.2732395 * t * sqrt(t) / (r * r), k); }
  let r = 1.0 + dot(u, u); return p * mix(1.0, clamp(1.2732395 * dot0 * t * sqrt(t) / (w.x * w.y * r * r), 0.0, 4.0), k);
}
fn shade(id: u32, P: vec3f, l: Lobe) -> vec3f {
  let a = textureLoad(rec, vec2u(0u, id), 0); let b = textureLoad(rec, vec2u(1u, id), 0); let e = textureLoad(rec, vec2u(2u, id), 0); let g = textureLoad(rec, vec2u(3u, id), 0);
  let ex = b.xyz; let hs = vec2f(b.w, e.w); let to = a.xyz - P;
  let n = select(e.xyz, normalize(ex * dot(l.z, ex) - l.z), g.w < 0.0); let ey = cross(n, ex);   // 線と点の列は、いつもこちらを向く細い板とみなす
  let h = -dot(to, n); let dn = min(dot(l.z, n), -0.03); let k = -h / dn; if (h <= 0.0) { return vec3f(0.0); }
  let z = vec2f(dot(l.z, ex), dot(l.z, ey)); let X = z * k - vec2f(dot(to, ex), dot(to, ey));   // 反射の線が板のどこを通るか
  let ja = (vec2f(dot(l.x, ex), dot(l.x, ey)) - z * (dot(l.x, n) / dn)) * (k / l.sx); let jb = (vec2f(dot(l.y, ex), dot(l.y, ey)) - z * (dot(l.y, n) / dn)) * (k / l.sy);
  let w = inverseSqrt(ja * ja + jb * jb + 1e-8);   // ぼけた円のうち、板に入る割合 (横 × 縦)
  let Q = clamp(X, -hs, hs); let near = to + ex * Q.x + ey * Q.y; var see = 1.0;
  let nz = max(dot(near, l.z), 0.05); let sl = vec2f(dot(near, l.x) * l.sx, dot(near, l.y) * l.sy) / nz; let got = part(X, hs, w, sl, h * l.sx * l.sy / (nz * nz * nz));
  if (SEE > 0) { let r = length(near) * 0.97 - 0.35; let u = sl.x - at; var e = on / (1.0 + u * u); e *= e; if (SEE == 1) { e = vec4f(1.0, 0.0, 0.0, 0.0); } see = dot(e, saturate((reach - r) / (SOFT * r + 0.01) + 0.5)) / dot(e, vec4f(1.0)); }
  if (OLD == 1 || (OLD == 2 && g.w > 0.0) || (OLD == 3 && g.w < 0.0)) { return specOf(light(u32(textureLoad(rec, vec2u(4u, id), 0).x)), S0, l) * see; }
  if (g.w < -1.5) { see /= -dn; }   // 玉は、斜めから見ても帯のようには細くならない
  let m = abs(g.w); let q = clamp(X / hs, vec2f(-1.0), vec2f(1.0)) * vec2f(0.4999, -0.4999) + 0.5;
  if (FIX) { return fix(S0, l, near) * g.rgb * textureSampleLevel(signs, smp, vec2f(fract(q.x * m), q.y), u32(a.w), log2(max(m / (w.x * hs.x) * SHARP * f32(textureDimensions(signs).x), 1.0))).rgb * (got * see); }
  return g.rgb * textureSampleLevel(signs, smp, vec2f(fract(q.x * m), q.y), u32(a.w), log2(max(m / (w.x * hs.x) * SHARP * f32(textureDimensions(signs).x), 1.0))).rgb * (got * see);
}
fn near(o: vec3f, d: vec3f, t0: f32, n: u32) -> f32 {   // いまの距離の先にある面の奥行きを見て、距離を直す。これを n 回
  var t = t0; for (var i = 0u; i < n; i++) { let v = o + d * t; let f = faceOf(v); let q = toFace(v, f); let D = U.cap.w / max(textureLoad(coneTex, vec2i(faceUv(q.xy / q.z) * f32(textureDimensions(coneTex).x)), f, 0).r, 0.01); t = max(t + (D - q.z) * length(v) / q.z, 0.2); } return min(t, 1e6);
}
fn hunt(P: vec3f, d: vec3f) -> f32 {
  if (HUNT == 1 || HUNT == 3) { return traceMap(P, d).t; }
  let iv = 1.0 / select(d, vec3f(1e-9), abs(d) < vec3f(1e-9)); let k = max((U.boxA.xyz - P) * iv, (U.boxB.xyz - P) * iv); var t = max(min(k.x, min(k.y, k.z)), 0.1); if (HUNT == 0) { return t; }
  return near(P - U.cap.xyz, d, t, min(TRIES, 8u));
}
var<private> reach: vec4f; var<private> fars: vec4f; var<private> at: vec4f; var<private> on: vec4f;   // 調べた点ごとの、光線の距離・伸びに沿った位置・使うか
fn along(k: u32) -> f32 { let q = (2.0 * f32(k) + 1.0) / f32(TAKE) - 1.0; return q * inverseSqrt(1.0 - q * q); }
fn lift(e: vec3f) -> vec3f { let d = normalize(e); let b = 0.02 - dot(d, geoN); if (b > 0.0) { return normalize(d + geoN * b); } return d; }   // 面の裏へ向かないようにする
fn gleam(P: vec3f, l: Lobe, d0: vec3f) -> vec3f {
  let o = P - U.cap.xyz; let n = f32(textureDimensions(ids8).x); var got = array<vec4u, 4>(); var sum = vec3f(0.0); var dim = vec3f(0.0); let m = min(TAKE, 4u); on = vec4f(0.0); fars = vec4f(0.0);
  for (var k = 0u; k < m; k++) {
    let a = along(k); let side = l.x * (a / l.sx) + l.y * (select(-ZIG, ZIG, (k & 1u) == 1u) / l.sy); at[k] = a; on[k] = 1.0; if (HUNT == 3 && k > 0u) { var e = d0 + side; e = lift(e); fars[k] = near(o, e, min(fars[0], 60.0), min(TRIES, 4u)); if (WET && fars[k] * dot(e, geoN) < ownTol) { fars[k] = fars[0]; } reach[k] = select(fars[k], 1e6, reach[0] > fars[0]); } else if (EACH || k == 0u) { var e = d0 + select(vec3f(0.0), side, EACH); lostNow = false; fars[k] = hunt(P, lift(e)); reach[k] = select(fars[k], 1e6, SEE == 3 && lostNow); } else { fars[k] = fars[0]; reach[k] = reach[0]; }
    let d = lift(l.z + side); if (WET && d.y < -1e-3 && fars[k] * d.y < -P.y) { fars[k] = -P.y / d.y; reach[k] = fars[k]; dim += floorCol(P + d * fars[k]); continue; }   // 下を向いた線は床で止まる
    let t = min(fars[k], 200.0); let v = o + d * t; let f = faceOf(v); let u = toFace(v, f); let uv = faceUv(u.xy / u.z); var id = textureLoad(ids8, vec2u(clamp(uv * n + (rand - 0.5) * BLUR, vec2f(0.0), vec2f(n - 1.0))), f, 0);
    if (DIM && (!DIM1 || k == TAKE / 2u)) { dim += select(1.0, f32(TAKE), DIM1) * textureSampleLevel(dimTex, smp, uv, f, lodOf(max(1.0 / l.sy, 0.8 / (l.sx * select(f32(TAKE), 1.5, DIM1))) * min(t / length(v), 8.0), textureDimensions(dimTex).x, U.opt.z)).rgb; }
    for (var j = 0u; j < k; j++) { id = select(id, vec4u(0u), id == got[j]); } got[k] = id;   // 灯はどれか 1 つの列にしか入らないので、同じ列だけ見れば重なりが分かる
  }
  if (WET && NEAR > 0.0 && m < 4u) {   // 壁のすぐ前の灯 (ひさしの電球など)
    let v = o + normalize(l.z + geoN * 0.5) * NEAR; let f = faceOf(v); let u = toFace(v, f); var id = textureLoad(ids8, vec2u(clamp(faceUv(u.xy / u.z) * n, vec2f(0.0), vec2f(n - 1.0))), f, 0);
    for (var j = 0u; j < m; j++) { id = select(id, vec4u(0u), id == got[j]); } got[m] = id;
  }
  if (ALL) { for (var i = 1u; i < 256u; i++) { sum += shade(i, P, l); } } else { for (var k = 0u; k < min(m + u32(WET && NEAR > 0.0), 4u); k++) { for (var c = 0u; c < 4u; c++) { if (got[k][c] != 0u) { sum += shade(got[k][c], P, l); } } } }
  for (var i = 0u; i < min(FREE, 8u); i++) { sum += shade(i + 1u, P, l); }
  return sum * l.gain + dim * (U.opt2.w / f32(TAKE));
}
