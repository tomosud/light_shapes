// 軽い版の支度: キューブマップの 1 画素に、灯の番号 4 つ (R・G・B・A) を書く。隣り合う灯は別の列に分けてある
struct Cap { face: u32, res: u32, n: u32, pad: u32, tall: f32, a: f32, b: f32, c: f32 }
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
