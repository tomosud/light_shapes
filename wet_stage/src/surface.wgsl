// 床のマテリアル。頂点は波とレリーフの高さを付けた格子、色はこのピクセルシェーダー 1 つで決まる
struct V { @builtin(position) pos: vec4f, @location(0) P: vec3f }
const GX = 420u; const GZ = 320u;
fn spread(i: f32, n: f32, core: f32, st: f32, far: f32) -> f32 { let x = i - n * 0.5; let a = abs(x) * st; let e = max(a - core, 0.0) / (n * 0.5 * st - core); return sign(x) * (min(a, core) + (e * 0.12 + e * e * e * 0.88) * (far - core)); }
@vertex fn vsFloor(@builtin(vertex_index) i: u32) -> V {
  let c = i / 6u; let k = array<vec2u, 6>(vec2u(0, 0), vec2u(0, 1), vec2u(1, 1), vec2u(0, 0), vec2u(1, 1), vec2u(1, 0))[i % 6u]; let g = vec2u(c % GX, c / GX) + k;
  let p = vec2f(spread(f32(g.x), f32(GX), 9.5, 0.055, 60.0), spread(f32(g.y), f32(GZ), 7.5, 0.055, 100.0) - 1.0); let P = vec3f(p.x, height(p), p.y); return V(U.vp * vec4f(P, 1.0), P);
}
fn surfaceAt(P: vec3f, px: f32) -> Surf {
  var s: Surf; s.P = P; let g = ground(P, px); s.N = g.N; s.F0 = g.F0; s.rough = g.rough; s.V = normalize(U.eye.xyz - P); albedo = g.alb;
  let back = 0.02 - dot(s.N, s.V); if (back > 0.0) { s.N = normalize(s.N + s.V * back); } s.rough = min(pow(pow(max(s.rough, 0.045), 4.0) + 2.0 * g.lost, 0.25), 1.0); return s;
}
var<private> albedo: vec3f;
