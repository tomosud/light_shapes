// 床の形。高さの式から、頂点の位置と画素ごとの面の向きを出す
const ZONES = array<vec4f, 3>(vec4f(-2.7, -1.4, -0.3, 1.8), vec4f(0.3, -1.6, 0.9, 3.0), vec4f(1.6, -0.6, 2.8, 0.6));   // 石畳, 点字ブロック, マンホール (x0 z0 x1 z1)
fn flag(b: u32) -> bool { return (u32(U.tex.z) & b) != 0u; }   // 1 波, 2 細かい凹凸, 4 レリーフ
fn wave(p: vec2f) -> f32 { return 0.04 + 0.017 * sin(p.x * 2.3 + p.y * 0.7) + 0.014 * sin(p.y * 2.9 - p.x * 1.1 + 1.3) + 0.009 * sin(p.x * 4.1 + p.y * 3.7 + 4.0); }
fn relief(p: vec2f) -> f32 {
  let a = ZONES[0]; let b = ZONES[1]; let c = ZONES[2];
  if (all(p > a.xy) && all(p < a.zw)) {   // 石畳: 1 つずつ少し傾き、角が丸い
    let q = (p - a.xy) / vec2f(0.4, 0.2); let r = floor(q.y); let u = vec2f(q.x + 0.5 * (r % 2.0), q.y); let i = floor(u); let f = (fract(u) - 0.5) * vec2f(0.4, 0.2);
    let d = min(vec2f(0.2, 0.1) - abs(f), min(p - a.xy, a.zw - p)); let e = saturate(min(d.x, d.y) / 0.035); let t = vec2f(h21(i + 3.0), h21(i + 9.0)) - 0.5;
    return e * (2.0 - e) * (0.022 + dot(f, t) * 0.07);
  }
  if (all(p > b.xy) && all(p < b.zw)) {   // 点字ブロック: 30 cm の板に 5×5 の丸い突起
    let u = fract((p - b.xy) / 0.3) * 0.3; let j = smoothstep(0.0, 0.006, min(min(u.x, u.y), min(0.3 - u.x, 0.3 - u.y))); let f = (fract((p - b.xy) / 0.06) - 0.5) * 0.06;
    return 0.006 * j + 0.007 * smoothstep(0.022, 0.010, length(f));
  }
  let m = p - 0.5 * (c.xy + c.zw); let r = length(m); if (r > 0.58) { return 0.0; }   // マンホール: 輪と放射の溝
  let rim = smoothstep(0.58, 0.565, r) * smoothstep(0.50, 0.515, r); let w = atan2(m.y, m.x) * 24.0 / (2.0 * PI);
  let bar = smoothstep(0.22, 0.32, abs(fract(w + 0.5 * floor(r / 0.09)) - 0.5)) * smoothstep(0.0, 0.012, r % 0.09) * smoothstep(0.09, 0.078, r % 0.09);
  return 0.010 * max(rim, bar * smoothstep(0.49, 0.48, r) * smoothstep(0.09, 0.10, r));
}
fn height(p: vec2f) -> f32 { var h = 0.0; if (flag(1u)) { h += wave(p); } if (flag(4u)) { h += relief(p); } return h; }
fn slope(p: vec2f) -> vec2f { let e = 0.0015; let h = height(p); return vec2f(height(p + vec2f(e, 0.0)) - height(p - vec2f(e, 0.0)), height(p + vec2f(0.0, e)) - height(p - vec2f(0.0, e))) / (2.0 * e); }
fn grainSlope(p: vec2f) -> vec2f { let e = 0.02; let a = noise(p); return vec2f(noise(p + vec2f(e, 0.0)) - a, noise(p + vec2f(0.0, e)) - a) / e; }

struct Ground { N: vec3f, alb: vec3f, rough: f32, F0: vec3f, lost: f32 }   // lost = 細かすぎて描けない凹凸の傾きのばらつき
fn ground(P: vec3f, alb: vec3f, px: f32) -> Ground {
  var g: Ground; let p = P.xz; let n = noise(p * 38.0) * 0.5 + noise(p * 91.0) * 0.5; g.alb = alb * (0.7 + 0.6 * n); g.rough = U.a.z; g.F0 = vec3f(0.04); var dry = 1.0;
  if (U.a.w > 0.5) { let k = smoothstep(0.42, 0.62, noise(p * 0.55 + 3.7) * 0.7 + noise(p * 1.9) * 0.3); g.rough = mix(min(U.a.z + 0.22 + 0.1 * n, 1.0), U.a.z, k); g.alb *= mix(1.0, 0.55, k); dry = 1.0 - k; }
  var s = vec2f(0.0);
  if (flag(4u)) {
    let b = ZONES[1]; let c = ZONES[2];
    if (all(p > b.xy) && all(p < b.zw)) { g.alb = vec3f(0.36, 0.24, 0.03) * (0.8 + 0.4 * n); g.rough = max(g.rough, 0.22); }
    if (length(p - 0.5 * (c.xy + c.zw)) < 0.58) { g.alb = vec3f(0.0); g.F0 = vec3f(0.42, 0.40, 0.38); g.rough = max(g.rough, 0.24); }
  }
  if (flag(1u) || flag(4u)) { s += slope(p); }
  if (flag(2u)) {   // 細かい凹凸。粒が画素より小さくなる遠くでは消し、消した分を粗さへ回す (法線マップのミップと同じ考え)
    let amp = 0.16 * mix(0.12, 1.0, dry); let k = vec2f(55.0, 140.0); var keep = vec2f(1.0); if (U.tex.w > 0.0) { keep = 1.0 - smoothstep(vec2f(0.5), vec2f(2.0), px * k); }
    s += amp * (grainSlope(p * k.x) * keep.x + grainSlope(p * k.y + 7.0) * keep.y); let v = 1.0 - keep * keep; g.lost = amp * amp * 0.23 * (v.x + v.y);
  }
  g.N = normalize(vec3f(-s.x, 1.0, -s.y)); return g;
}
