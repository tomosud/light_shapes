// 街そのものの表示。箱と灯を光線で直接描く (どの方式でも同じ絵。提案の一部ではない)
// 1 画素の 5 本 (色の 4 本 + 奥行きの 1 本) を束ね、木を 1 回だけたどる。木の節と箱は、束の広がりぶん太らせて 1 本で調べ、残った物だけ 5 本で正確に解く。答えは 1 本ずつ追うのと同じ
struct Full { @builtin(position) pos: vec4f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> Full { return Full(vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0)); }
struct Out { @location(0) c: vec4f, @builtin(frag_depth) z: f32 }
const SPP = 4u; const RAYS = 5u;
var<private> D: array<vec3f, 5>;   // 向き。最後の 1 本が奥行き用で、束の真ん中
var<private> T: array<f32, 5>; var<private> hit: array<i32, 5>;   // 箱までの距離と番号
var<private> TL: array<f32, 5>; var<private> lit: array<u32, 5>; var<private> glow: array<vec3f, 5>;   // 灯
var<private> TC: array<f32, 5>; var<private> who: array<i32, 5>;   // 人物
fn dirAt(x: f32, y: f32) -> vec3f { let q = U.inv * vec4f(x / U.size.x * 2.0 - 1.0, 1.0 - y / U.size.y * 2.0, 1.0, 1.0); return normalize(q.xyz / q.w - U.eye.xyz); }
fn castBoxes(o: vec3f, w: f32) {
  let d = safe(D[4]); let iv = 1.0 / d; var st: array<u32, 24>; var sp = 1; st[0] = 0u; var far = max(max(max(T[0], T[1]), max(T[2], T[3])), T[4]);
  for (var it = 0; it < 400; it++) {
    if (sp <= 0) { break; } sp--; let i = st[sp]; let n = nodeB[i]; let e = w * length(max(abs(n.lo - o), abs(n.hi - o))); if (slab(n.lo - e, n.hi + e, o, iv, far) >= 1e9) { continue; }
    if (n.n == 0u) { if (sp < 22) { st[sp] = n.a; st[sp + 1] = i + 1u; sp += 2; } continue; }
    for (var k = n.a; k < n.a + min(n.n, 4u); k++) {
      let b = boxes[k]; let s = sin(b.yaw); let c = cos(b.yaw); let p = o - b.c; let q = vec3f(p.x * c - p.z * s, p.y, p.x * s + p.z * c); let g = b.h + w * (length(p) + length(b.h));
      let v = 1.0 / safe(vec3f(d.x * c - d.z * s, d.y, d.x * s + d.z * c)); if (slab(-g, g, q, v, far) >= 1e9) { continue; }
      for (var r = 0u; r < RAYS; r++) {
        let u = safe(D[r]); let m = 1.0 / safe(vec3f(u.x * c - u.z * s, u.y, u.x * s + u.z * c)); let x = (-b.h - q) * m; let y = (b.h - q) * m; let a = min(x, y); let z = max(x, y); let t = max(a.x, max(a.y, a.z));
        if (t < min(z.x, min(z.y, z.z)) && t > 1e-4 && t < T[r]) { T[r] = t; hit[r] = i32(k); }
      }
      far = max(max(max(T[0], T[1]), max(T[2], T[3])), T[4]);
    }
  }
}
fn castLights(o: vec3f, w: f32) {
  let d = safe(D[4]); let iv = 1.0 / d; var st: array<u32, 24>; var sp = 1; st[0] = 0u; var far = max(max(max(TL[0], TL[1]), max(TL[2], TL[3])), TL[4]);
  for (var it = 0; it < 400; it++) {
    if (sp <= 0) { break; } sp--; let i = st[sp]; let n = nodeL[i]; let e = w * length(max(abs(n.lo - o), abs(n.hi - o))); if (slab(n.lo - e, n.hi + e, o, iv, far) >= 1e9) { continue; }
    if (n.n == 0u) { if (sp < 22) { st[sp] = n.a; st[sp + 1] = i + 1u; sp += 2; } continue; }
    for (var k = n.a; k < n.a + min(n.n, 4u); k++) {
      let id = orderL[k]; let L = light(id); if (misses(L.c - o, d, abs(L.half) + abs(L.size), w)) { continue; }
      for (var r = 0u; r < RAYS; r++) { let h = hitLight(L, o, safe(D[r]), 0.0); if (h.w < TL[r]) { TL[r] = h.w; lit[r] = id; glow[r] = h.rgb; } }
      far = max(max(max(TL[0], TL[1]), max(TL[2], TL[3])), TL[4]);
    }
  }
}
fn misses(c: vec3f, d: vec3f, rad: f32, w: f32) -> bool { let a = dot(c, d); let l = length(c); let e = rad + w * (l + rad) + 1e-3; return a < -e || dot(c, c) - a * a > e * e; }   // 束が、この球に 1 本も当たらない
fn castChars(o: vec3f, w: f32) {
  let n = min(u32(U.opt2.x) / 2u, 20u);
  for (var g = 0u; g < 2u; g++) {
    if (misses(chars[g * n * 3u].xyz - o, D[4], 1.6, w)) { continue; }
    for (var j = 0u; j < n; j++) {
      let i = g * n + j; let A = chars[i * 3u]; let B = chars[i * 3u + 1u].xyz; let ba = B - A.xyz; if (misses((A.xyz + B) * 0.5 - o, D[4], length(ba) * 0.5 + A.w, w)) { continue; }
      let oa = o - A.xyz; let bb = dot(ba, ba); let bo = dot(ba, oa); let oo = dot(oa, oa);
      for (var r = 0u; r < RAYS; r++) {
        let d = D[r]; let bd = dot(ba, d); let rd = dot(d, oa); let a = max(bb - bd * bd, 1e-7); var b = bb * rd - bo * bd; var c = bb * oo - bo * bo - A.w * A.w * bb; var h = b * b - a * c; var t = 1e9;
        if (h >= 0.0) { t = (-b - sqrt(h)) / a; let y = bo + t * bd; if (y <= 0.0 || y >= bb) { let oc = select(o - B, oa, y <= 0.0); b = dot(d, oc); c = dot(oc, oc) - A.w * A.w; h = b * b - c; t = select(1e9, -b - sqrt(max(h, 0.0)), h > 0.0); } }
        if (t > 1e-3 && t < TC[r]) { TC[r] = t; who[r] = i32(i); }
      }
    }
  }
}
fn boxAt(k: i32, o: vec3f, d0: vec3f, t: f32) -> Geo {   // 当たった箱の向きと、箱の中の位置
  let b = boxes[k]; let q = unyaw(o - b.c, b.yaw); let e = safe(unyaw(safe(d0), b.yaw)); let v = 1.0 / e; let a = min((-b.h - q) * v, (b.h - q) * v); let m = select(select(vec3f(0, 0, 1), vec3f(0, 1, 0), a.y >= a.z), vec3f(1, 0, 0), a.x >= a.y && a.x >= a.z);
  return Geo(t, k, yawed(-sign(e) * m, b.yaw), (q + e * t) / b.h);
}
fn solid(id: u32) -> bool { let L = light(id); return (L.kind & 3u) != 3u || (L.kind >> 2u) < FACADE; }   // 建物の窓明かり (壁に重ねる) ではない灯
fn colorOf(r: u32, o: vec3f) -> vec3f {
  let d = D[r]; if (who[r] >= 0) { let i = u32(who[r]) * 3u; let A = chars[i].xyz; let ba = chars[i + 1u].xyz - A; let P = o + d * TC[r]; return chars[i + 2u].rgb * irradiance(P, normalize(P - A - ba * saturate(dot(P - A, ba) / dot(ba, ba)))); }
  var c = vec3f(0.0); if (lit[r] != 9999u) { c = glow[r]; if (solid(lit[r])) { return c; } } if (hit[r] < 0) { return sky(d); } return c + wall(boxAt(hit[r], o, d, T[r]), o + d * T[r]);
}
@fragment fn city(v: Full) -> Out {
  let o = U.eye.xyz; let e = floor(v.pos.xy) % U.size.xy; var ground: array<f32, 5>;   // U.size = 区画の大きさ。並べて比べるときは同じ景色を区画ごとに描く
  D[4] = dirAt((v.pos.x % U.size.x) - U.jit.x, (v.pos.y % U.size.y) + U.jit.y); var w = 0.0;
  for (var r = 0u; r < SPP; r++) { D[r] = dirAt(e.x + fract(f32(r) * 0.7549 + 0.375), e.y + (f32(r) + 0.5) / f32(SPP)); w = max(w, distance(D[r], D[4])); } w = w * 1.02 + 1e-6;
  for (var r = 0u; r < RAYS; r++) { ground[r] = select(1e9, -o.y / D[r].y, D[r].y < 0.0); T[r] = min(ground[r], select(400.0, 250.0, r == 4u)); hit[r] = -1; lit[r] = 9999u; who[r] = -1; }
  castBoxes(o, w); for (var r = 0u; r < RAYS; r++) { TL[r] = T[r] + 0.02; } castLights(o, w); for (var r = 0u; r < RAYS; r++) { TC[r] = min(T[r], TL[r]); } castChars(o, w);
  var c = vec4f(0.0); var sees = false;
  for (var r = 0u; r < SPP; r++) { if (min(T[r], min(TL[r], TC[r])) >= ground[r] - 1e-4) { sees = true; } else { c += vec4f(colorOf(r, o), 1.0) / f32(SPP); } }
  if (sees) { return Out(c, 1.0); }   // 床が見える画素は、床に譲る
  // 床以外は本当の奥行きを残し、濡れた面のメッシュが同じ場所に重なるようにする。灯そのものと空には重ねない
  var t = T[4]; if (lit[4] != 9999u && solid(lit[4])) { t = min(t, TL[4]); } if (who[4] >= 0) { t = min(t, TC[4]); }
  if (t >= 249.0 || t > ground[4]) { return Out(c, 0.0); } let z = U.vp * vec4f(o + D[4] * t, 1.0); return Out(c, z.z / z.w);
}
