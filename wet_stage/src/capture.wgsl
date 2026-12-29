// 読み込み時に 1 回だけ行う撮影と下ごしらえ (実行時には走らない)
struct Cap { face: u32, res: u32, spp: u32, cls: u32, level: u32, lights: u32, wide: u32, behind: u32 }
@group(1) @binding(0) var<uniform> C: Cap;
@group(1) @binding(1) var<storage, read> cls: array<vec4f>;   // 灯ごと: 組の番号 (-1 = 撮影点から見えない), 平均の明るさ
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
fn ray(p: vec2f) -> vec3f { return fromFace(vec3f((p / f32(C.res) * 2.0 - 1.0) * FACE_M, 1.0), C.face); }
// 1 段目: 灯も含めた色
@fragment fn color(@builtin(position) p: vec4f) -> @location(0) vec4f {
  var s = vec3f(0.0); seed = (u32(p.x) * 1973u + u32(p.y) * 9277u + C.face * 26699u) | 1u; let n = min(C.spp, 32u);
  for (var i = 0u; i < n; i++) { let j = vec2f((f32(i) + 0.5) / f32(n), fract(f32(i) * 0.618034 + 0.31)) - 0.5; s += radiance(U.cap.xyz, normalize(ray(p.xy + j)), false, 0.0).rgb; }
  return vec4f(s / f32(n), 1.0);
}
// 2 段目で使う、灯を除いた暗い面だけの色 (低い解像度)
@fragment fn dim(@builtin(position) p: vec4f) -> @location(0) vec4f {
  var s = vec3f(0.0); let n = min(C.spp, 32u);
  for (var i = 0u; i < n; i++) { let j = vec2f((f32(i) + 0.5) / f32(n), fract(f32(i) * 0.618034 + 0.31)) - 0.5; let d = normalize(ray(p.xy + j)); let g = traceBox(U.cap.xyz, d, 400.0); let l = traceLight(U.cap.xyz, d, g.t + 0.02, 0.0);
    if (l.id != 9999u) { let L = light(l.id); if ((L.kind & 3u) != 3u || (L.kind >> 2u) < FACADE) { continue; } } if (g.id < 0) { s += sky(d); } else { s += wall(g, U.cap.xyz + d * g.t); } }
  return vec4f(s / f32(n), 1.0);
}
// 奥行き zn / z (0 = 空)。宙に浮く灯も形として入れる
@fragment fn depth(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let v = ray(p.xy); let k = length(v); let d = v / k; let g = traceBox(U.cap.xyz, d, 1000.0); let l = traceLight(U.cap.xyz, d, g.t, 0.0); let t = min(g.t, l.t);
  return vec4f(select(saturate(U.cap.w * k / t), 0.0, t >= 999.0), 0.0, 0.0, 1.0);
}
// 2 段目: 灯の番号 (RG) と境界のマスク (B)。灯の範囲の外にも番号を広げて書く。B = その灯が見えている割合
@fragment fn ids(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let d = normalize(ray(p.xy)); let w = 2.0 * FACE_M / f32(C.res) * 1.5; var bi = array<u32, 6>(9999u, 9999u, 9999u, 9999u, 9999u, 9999u); var bs = array<f32, 6>();
  for (var i = 0u; i < min(C.lights, 2048u); i++) {
    let c = cls[i]; if (i32(c.x) != i32(C.cls)) { continue; } let L = light(i); let v = nearestOn(L, U.cap.xyz, d); let r = length(v); let e = length(cross(v / r, d)); if (dot(v, d) <= 0.0 || (C.wide == 0u && e > w * 0.5)) { continue; }   // wide = 灯の外まで番号を広げて書く
    var area = 4.0 * L.half * L.size * abs(dot(oct(L.dir), v / r)); if ((L.kind & 3u) < 2u) { area = 2.0 * L.half * L.size; }
    let k = 1.0 + e * e / (w * w); let s = c.y * min(area / (r * r) / (w * w), 1.0) / (k * k);
    var x = s; var y = i; for (var k = 0; k < 6; k++) { if (x > bs[k]) { let a = bs[k]; let b = bi[k]; bs[k] = x; bi[k] = y; x = a; y = b; } }
  }
  var best = -1.0; var id = 0u; var vis = 0.0; let n = select(4u, 16u, C.level > 0u);
  for (var k = 0; k < 6; k++) {
    if (bi[k] == 9999u) { continue; } let L = light(bi[k]); var hit = 0.0; var behind = 0.0;
    for (var i = 0u; i < n; i++) { let j = vec2f((f32(i) + 0.5) / f32(n), fract(f32(i) * 0.618034 + 0.31)) - 0.5; let v = nearestOn(L, U.cap.xyz, normalize(ray(p.xy + j))); let r = length(v); let g = traceBox(U.cap.xyz, v / r, r); if (g.t >= r - 0.12) { hit += 1.0 / f32(n); }
      else if (C.behind != 0u) { let b = traceBox(U.cap.xyz + v * (1.0 - 0.02 / r), -v / r, r); if (b.id == g.id && r - b.t - g.t < 2.0) { behind += 1.0 / f32(n); } } }   // さえぎる物が 1 つだけ。その裏へ回り込む光線のために優先して残す
    let s = bs[k] * (hit + 0.2 * behind + 0.01); if (s > best) { best = s; id = bi[k] + 1u; vis = hit; }
  }
  return vec4f(f32(id & 255u) / 255.0, f32(id >> 8u) / 255.0, vis, 1.0);
}
