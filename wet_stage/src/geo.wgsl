// 本物の形への光線追跡。正解の絵・街そのものの表示・読み込み時の撮影で使う。提案のマテリアルでは使わない
struct Node { lo: vec3f, a: u32, hi: vec3f, n: u32 }
struct Box { c: vec3f, yaw: f32, h: vec3f, kind: f32, alb: vec3f, s: f32 }
@group(2) @binding(0) var<storage, read> boxes: array<Box>;
@group(2) @binding(1) var<storage, read> nodeB: array<Node>;
@group(2) @binding(2) var<storage, read> nodeL: array<Node>;
@group(2) @binding(3) var<storage, read> orderL: array<u32>;
struct Geo { t: f32, id: i32, N: vec3f, q: vec3f }
fn slab(lo: vec3f, hi: vec3f, o: vec3f, iv: vec3f, tm: f32) -> f32 { let a = (lo - o) * iv; let b = (hi - o) * iv; let n = min(a, b); let f = max(a, b); let x = max(max(n.x, n.y), max(n.z, 0.0)); let y = min(min(f.x, f.y), min(f.z, tm)); return select(1e9, x, x <= y); }
fn safe(d: vec3f) -> vec3f { return select(d, vec3f(1e-8), abs(d) < vec3f(1e-8)); }
fn unyaw(v: vec3f, y: f32) -> vec3f { let s = sin(y); let k = cos(y); return vec3f(v.x * k - v.z * s, v.y, v.x * s + v.z * k); }
fn yawed(v: vec3f, y: f32) -> vec3f { let s = sin(y); let k = cos(y); return vec3f(v.x * k + v.z * s, v.y, -v.x * s + v.z * k); }
fn traceBox(o: vec3f, d0: vec3f, tm: f32) -> Geo {
  var g = Geo(tm, -1, vec3f(0.0), vec3f(0.0)); let d = safe(d0); let iv = 1.0 / d; var st: array<u32, 24>; var sp = 1; st[0] = 0u;
  for (var it = 0; it < 400; it++) {
    if (sp <= 0) { break; } sp--; let i = st[sp]; let n = nodeB[i]; if (slab(n.lo, n.hi, o, iv, g.t) >= 1e9) { continue; }
    if (n.n == 0u) { if (sp < 22) { st[sp] = n.a; st[sp + 1] = i + 1u; sp += 2; } continue; }
    for (var k = n.a; k < n.a + min(n.n, 4u); k++) {
      let b = boxes[k]; let q = unyaw(o - b.c, b.yaw); let e = safe(unyaw(d, b.yaw)); let v = 1.0 / e; let x = (-b.h - q) * v; let y = (b.h - q) * v; let a = min(x, y); let z = max(x, y); let t = max(a.x, max(a.y, a.z));
      if (t < min(z.x, min(z.y, z.z)) && t > 1e-4 && t < g.t) { g.t = t; g.id = i32(k); let m = select(select(vec3f(0, 0, 1), vec3f(0, 1, 0), a.y >= a.z), vec3f(1, 0, 0), a.x >= a.y && a.x >= a.z); g.N = yawed(-sign(e) * m, b.yaw); g.q = (q + e * t) / b.h; }
    }
  }
  return g;
}
// 灯の形そのものとの交差 (light_shapes の hit と同じ)
fn hitLight(L: Light, P: vec3f, R: vec3f, lod: f32) -> vec4f {
  let kind = L.kind & 3u; let ax = oct(L.dir); let to = P - L.c; let no = vec4f(0.0, 0.0, 0.0, 1e9);
  if (kind >= 2u) {
    let dn = dot(R, ax); let t = -dot(to, ax) / dn; if (dn >= 0.0 || t <= 1e-4) { return no; }
    let ex = rightOf(ax); let X = to + R * t; let q = vec2f(dot(X, ex), dot(X, cross(ax, ex))) / vec2f(L.half, L.size); if (any(abs(q) > vec2f(1.0))) { return no; }
    var c = rgbe(L.color); if (kind == 3u) { c *= textureSampleLevel(signs, smp, q * vec2f(0.5, -0.5) + 0.5, L.kind >> 2u, lod).rgb; }
    return vec4f(c, t);
  }
  let ra = dot(R, ax); let ta = dot(to, ax); let r = R - ax * ra; let o = to - ax * ta; let A = max(dot(r, r), 1e-9); let B = dot(r, o);
  if (kind == 1u) { let q = B * B - A * (dot(o, o) - L.size * L.size); if (q < 0.0) { return no; } let t = (-B - sqrt(q)) / A; if (t <= 0.0 || abs(ta + ra * t) > L.half) { return no; } return vec4f(rgbe(L.color), t); }
  let n = f32(L.kind >> 2u); let gap = 2.0 * L.half / n; let m = round((ta - ra * B / A + L.half) / gap - 0.5);
  for (var k = -1.0; k < 2.0; k += 1.0) { let i = m + k; if (i < 0.0 || i >= n) { continue; } let e = to - ax * ((i + 0.5) * gap - L.half); let b = dot(e, R); let q = b * b - dot(e, e) + L.size * L.size; if (q > 0.0 && b < 0.0) { return vec4f(rgbe(L.color), -b - sqrt(q)); } }
  return no;
}
struct LHit { c: vec3f, t: f32, id: u32 }
fn traceLight(o: vec3f, d0: vec3f, tm: f32, lod: f32) -> LHit {
  var r = LHit(vec3f(0.0), tm, 9999u); let d = safe(d0); let iv = 1.0 / d; var st: array<u32, 24>; var sp = 1; st[0] = 0u;
  for (var it = 0; it < 400; it++) {
    if (sp <= 0) { break; } sp--; let i = st[sp]; let n = nodeL[i]; if (slab(n.lo, n.hi, o, iv, r.t) >= 1e9) { continue; }
    if (n.n == 0u) { if (sp < 22) { st[sp] = n.a; st[sp + 1] = i + 1u; sp += 2; } continue; }
    for (var k = n.a; k < n.a + min(n.n, 4u); k++) { let id = orderL[k]; let h = hitLight(light(id), o, d, lod); if (h.w < r.t) { r = LHit(h.rgb, h.w, id); } }
  }
  return r;
}
// 箱の表面の色 (暗い面)。窓の柄は signs.js の窓明かりと同じ 6 列 × 10 段
fn wall(g: Geo, P: vec3f) -> vec3f {
  let b = boxes[g.id]; var a = b.alb;
  if (b.kind == 1.0) { let u = (g.q.xy * vec2f(0.5, -0.5) + 0.5) * vec2f(6.0, 10.0); let f = fract(u) * vec2f(100.0); let w = step(14.0, f.x) * step(f.x, 86.0) * step(22.0, f.y) * step(f.y, 80.0) * step(0.5, abs(g.q.z)); a = mix(a * (0.8 + 0.25 * step(90.0, f.y)), vec3f(0.025, 0.03, 0.04), w); }
  else if (b.kind == 2.0) { a *= 0.7 + 0.3 * step(0.25, fract(P.y * 8.0)); }
  else { a *= 0.85 + 0.3 * noise(vec2f(P.x + P.z, P.y) * 1.7); }
  return a * irradiance(P, g.N);
}
// 人物。カプセルとの交差
fn traceChar(o: vec3f, d: vec3f, tm: f32) -> Geo {
  var g = Geo(tm, -1, vec3f(0.0), vec3f(0.0));
  for (var i = 0u; i < min(u32(U.opt2.x), 40u); i++) {
    let A = chars[i * 3u]; let B = chars[i * 3u + 1u].xyz; let ba = B - A.xyz; let oa = o - A.xyz; let bb = dot(ba, ba); let bd = dot(ba, d); let bo = dot(ba, oa); let rd = dot(d, oa); let oo = dot(oa, oa); let a = max(bb - bd * bd, 1e-7); var b = bb * rd - bo * bd; var c = bb * oo - bo * bo - A.w * A.w * bb; var h = b * b - a * c; var t = 1e9;
    if (h >= 0.0) { t = (-b - sqrt(h)) / a; let y = bo + t * bd; if (y <= 0.0 || y >= bb) { let oc = select(o - B, oa, y <= 0.0); b = dot(d, oc); c = dot(oc, oc) - A.w * A.w; h = b * b - c; t = select(1e9, -b - sqrt(max(h, 0.0)), h > 0.0); } }
    if (t > 1e-3 && t < g.t) { let P = o + d * t; g = Geo(t, i32(i), normalize(P - A.xyz - ba * saturate(dot(P - A.xyz, ba) / bb)), vec3f(0.0)); }
  }
  return g;
}
// 光線の先に見える明るさ。a = 1 何かに当たった, 0 空
fn radiance(o: vec3f, d: vec3f, withChar: bool, lod: f32) -> vec4f { return radianceTo(o, d, withChar, lod, 400.0); }
fn radianceTo(o: vec3f, d: vec3f, withChar: bool, lod: f32, tm: f32) -> vec4f {
  let g = traceBox(o, d, tm); let l = traceLight(o, d, g.t + 0.02, lod); var tn = min(g.t, l.t);
  if (withChar) { let c = traceChar(o, d, tn); if (c.id >= 0) { return vec4f(chars[u32(c.id) * 3u + 2u].rgb * irradiance(o + d * c.t, c.N), 1.0); } }
  var col = vec3f(0.0); if (l.id != 9999u) { col = l.c; let L = light(l.id); if ((L.kind & 3u) != 3u || (L.kind >> 2u) < FACADE) { return vec4f(col, 1.0); } }
  if (g.id < 0) { return vec4f(sky(d), 0.0); }
  return vec4f(col + wall(g, o + d * g.t), 1.0);
}
