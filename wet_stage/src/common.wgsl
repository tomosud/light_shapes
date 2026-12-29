// 全部の段で使う土台: 数値の受け渡し、灯の表、キューブマップの面の座標、街の暗い面の明るさ
struct Uni {
  vp: mat4x4f, inv: mat4x4f,
  eye: vec4f,    // カメラ, w 時刻
  size: vec4f,   // 画面の幅・高さ, 分割線 (画素), コマ番号
  mat: vec4f,    // 濡れた所の粗さ, 水たまり, 波の高さ, 凹凸の切り替え (1 細かい凹凸 2 レリーフ 4 遠くの凹凸を粗さへ)
  cap: vec4f,    // 撮影した点, w = いちばん近い物までの距離 zn (奥行きは zn/z で 0〜1 に収める)
  boxA: vec4f, boxB: vec4f,   // 「箱のパララックス補正」で使う箱。boxA.w = 床以外の濡れ具合
  opt: vec4f,    // 歩数の上限, 薄い物とみなす厚み (m), 色の段の補正, 番号の段の補正
  opt2: vec4f,   // 人物の数 (カプセル), 宙に浮く灯の数, 正解の本数, 暗い面の足し方
  jit: vec4f,    // 画素の中のずらし xy, 灯の数, 繰り返し
}
@group(0) @binding(0) var<uniform> U: Uni;
@group(0) @binding(1) var lightTex: texture_2d<u32>;          // 灯の表。1 灯 2 画素
@group(0) @binding(2) var signs: texture_2d_array<f32>;       // 看板の絵。後ろ半分は縦に 4 倍伸ばした絵
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var irrR: texture_3d<f32>;              // 街の壁・人・床の「広がる光」。試験場面の下ごしらえで、提案の一部ではない
@group(0) @binding(5) var irrG: texture_3d<f32>;
@group(0) @binding(6) var irrB: texture_3d<f32>;
@group(0) @binding(7) var<uniform> chars: array<vec4f, 120>;  // 人物のカプセル
const IRR_LO = vec3f(-32.0, 0.0, -98.0); const IRR_N = vec3f(64.0, 32.0, 126.0);
const FACE_M = 1.125;   // 面の端の余白 (1 = ちょうど 90 度)
const IMAGES = 20u; const FACADE = 16u;   // signs.js と同じ数
const PI = 3.14159265;

struct Light { c: vec3f, half: f32, dir: u32, size: f32, kind: u32, color: u32 }
fn light(i: u32) -> Light {
  let p = vec2u((i % 64u) * 2u, i / 64u); let a = textureLoad(lightTex, p, 0); let b = textureLoad(lightTex, p + vec2u(1u, 0u), 0);
  return Light(bitcast<vec3f>(a.xyz), bitcast<f32>(a.w), b.x, bitcast<f32>(b.y), b.z, b.w);
}
fn oct(p: u32) -> vec3f { let e = unpack2x16snorm(p); var v = vec3f(e, 1.0 - abs(e.x) - abs(e.y)); let t = max(-v.z, 0.0); v = vec3f(v.xy - select(vec2f(-t), vec2f(t), v.xy >= vec2f(0.0)), v.z); return normalize(v); }
fn rgbe(p: u32) -> vec3f { return vec3f(f32(p & 511u), f32((p >> 9u) & 511u), f32((p >> 18u) & 511u)) * exp2(f32(p >> 27u) - 24.0); }
fn rightOf(n: vec3f) -> vec3f { return normalize(select(cross(vec3f(0.0, 1.0, 0.0), n), vec3f(1.0, 0.0, 0.0), abs(n.y) > 0.99)); }
fn h21(p: vec2f) -> f32 { let q = fract(p * vec2f(123.34, 456.21)); let r = q + dot(q, q + 45.32); return fract(r.x * r.y); }
fn noise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2f(1, 0)), u.x), mix(h21(i + vec2f(0, 1)), h21(i + vec2f(1, 1)), u.x), u.y); }
var<private> seed: u32;
fn rnd() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }

// キューブマップの面。0 +X, 1 -X, 2 +Y, 3 -Y, 4 +Z, 5 -Z。(横, 縦, 奥) に並べかえるだけで、横の 4 面はどれも縦 = 世界の上
fn faceOf(p: vec3f) -> u32 { let a = abs(p); if (a.x >= a.y && a.x >= a.z) { return select(0u, 1u, p.x < 0.0); } if (a.y >= a.z) { return select(2u, 3u, p.y < 0.0); } return select(4u, 5u, p.z < 0.0); }
fn toFace(p: vec3f, f: u32) -> vec3f { let s = 1.0 - 2.0 * f32(f & 1u); switch (f >> 1u) { case 0u: { return vec3f(p.z, p.y, p.x * s); } case 1u: { return vec3f(p.x, p.z, p.y * s); } default: { return vec3f(p.x, p.y, p.z * s); } } }
fn fromFace(q: vec3f, f: u32) -> vec3f { let s = 1.0 - 2.0 * f32(f & 1u); switch (f >> 1u) { case 0u: { return vec3f(q.z * s, q.y, q.x); } case 1u: { return vec3f(q.x, q.z * s, q.y); } default: { return vec3f(q.x, q.y, q.z * s); } } }
fn faceUv(u: vec2f) -> vec2f { return u * (0.5 / FACE_M) + 0.5; }

fn irradiance(P: vec3f, N: vec3f) -> vec3f {
  let t = (P + N * 0.7 - IRR_LO) / IRR_N; let n = vec4f(N, 1.0);
  return max(vec3f(dot(textureSampleLevel(irrR, smp, t, 0.0), n), dot(textureSampleLevel(irrG, smp, t, 0.0), n), dot(textureSampleLevel(irrB, smp, t, 0.0), n)), vec3f(0.0)) + vec3f(0.008, 0.010, 0.018) * (0.7 + 0.3 * N.y);
}
fn floorCol(P: vec3f) -> vec3f { return vec3f(0.055) * irradiance(vec3f(P.x, 0.0, P.z), vec3f(0.0, 1.0, 0.0)); }   // 下を向いた反射の先の床。床の映り込みの映り込みは入れない
fn sky(d: vec3f) -> vec3f { return mix(vec3f(0.016, 0.012, 0.016), vec3f(0.002, 0.003, 0.008), smoothstep(0.0, 0.5, d.y)); }
// 灯の形の上で、点 O から向き d にいちばん近い点 (O からの相対位置)
fn nearestOn(L: Light, O: vec3f, d: vec3f) -> vec3f {
  let v = L.c - O; let ax = oct(L.dir);
  if ((L.kind & 3u) < 2u) { let a = dot(d, d); let b = dot(d, ax); let den = a - b * b; let t = clamp((dot(d, v) * b - dot(ax, v) * a) / max(den, 1e-6), -L.half, L.half); return v + ax * t; }
  let ex = rightOf(ax); let ey = cross(ax, ex); let dn = dot(d, ax); var X = d * dot(d, v) / dot(d, d); if (dn < -1e-3) { X = d * (dot(v, ax) / dn); }
  let q = vec2f(dot(X - v, ex), dot(X - v, ey)); let k = clamp(q, -vec2f(L.half, L.size), vec2f(L.half, L.size)); return v + ex * k.x + ey * k.y;
}
