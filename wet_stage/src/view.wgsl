// 街そのものの表示。箱と灯を光線で直接描く (どの方式でも同じ絵。提案の一部ではない)
struct Full { @builtin(position) pos: vec4f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> Full { return Full(vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0)); }
struct Out { @location(0) c: vec4f, @builtin(frag_depth) z: f32 }
override SPP: u32 = 4u;
@fragment fn city(v: Full) -> Out {
  var c = vec4f(0.0); var sees = false;
  for (var i = 0u; i < min(SPP, 16u); i++) {   // U.size = 区画の大きさ。並べて比べるときは同じ景色を区画ごとに描く
    let j = select(vec2f(0.5), vec2f(fract(f32(i) * 0.7549 + 0.375), (f32(i) + 0.5) / f32(SPP)), SPP > 1u) + U.jit.xy * select(0.0, 1.0, SPP <= 1u);
    let e = floor(v.pos.xy) % U.size.xy; let n = vec2f((e.x + j.x) / U.size.x * 2.0 - 1.0, 1.0 - (e.y + j.y) / U.size.y * 2.0); let q = U.inv * vec4f(n, 1.0, 1.0); let d = normalize(q.xyz / q.w - U.eye.xyz);
    let r = radiance(U.eye.xyz, d, true, 0.0); let g = traceChar(U.eye.xyz, d, 1e9).t; var isFloor = false;
    if (d.y < 0.0) { let t = -U.eye.y / d.y; let b = traceBox(U.eye.xyz, d, t).t; let l = traceLight(U.eye.xyz, d, t, 3.0).t; isFloor = min(min(b, l), g) >= t - 1e-4; }
    if (isFloor) { sees = true; } else { c += vec4f(r.rgb, 1.0) / f32(SPP); }
  }
  if (sees) { return Out(c, 1.0); }   // 床が見える画素は、床に譲る
  // 床以外は本当の奥行きを残し、濡れた面のメッシュが同じ場所に重なるようにする。灯そのものと空には重ねない
  let n = vec2f(((v.pos.x % U.size.x) - U.jit.x) / U.size.x * 2.0 - 1.0, 1.0 - ((v.pos.y % U.size.y) + U.jit.y) / U.size.y * 2.0); let q = U.inv * vec4f(n, 1.0, 1.0); let d = normalize(q.xyz / q.w - U.eye.xyz);
  let g = traceBox(U.eye.xyz, d, 250.0); let l = traceLight(U.eye.xyz, d, g.t + 0.02, 3.0); let ch = traceChar(U.eye.xyz, d, 250.0); var t = g.t; if (l.id != 9999u) { let L = light(l.id); if ((L.kind & 3u) != 3u || (L.kind >> 2u) < FACADE) { t = min(t, l.t); } } t = min(t, ch.t);
  if (t >= 249.0 || (d.y < 0.0 && t > -U.eye.y / d.y)) { return Out(c, 0.0); } let z = U.vp * vec4f(U.eye.xyz + d * t, 1.0); return Out(c, z.z / z.w);
}
