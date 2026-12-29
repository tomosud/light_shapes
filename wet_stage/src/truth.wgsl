// 正解。同じ床から、本物の箱・灯・人物へ GGX どおりに光線をばらまき、何百コマも重ねる
// GGX の凹凸から 1 本選ぶ。xyz = 反射の向き, w = 重さ (フレネル抜き)。w = 0 は捨てる
fn ggx(s: Surf) -> vec4f {
  let up = select(vec3f(0, 1, 0), vec3f(1, 0, 0), abs(s.N.y) > 0.9); let T = normalize(cross(up, s.N)); let B = cross(s.N, T); let nv = max(dot(s.N, s.V), 1e-3); let a2 = pow(s.rough, 4.0);
  let u = rnd(); let ph = 2.0 * PI * rnd(); let ch = sqrt((1.0 - u) / (1.0 + (a2 - 1.0) * u)); let sh = sqrt(max(1.0 - ch * ch, 0.0)); let H = T * (cos(ph) * sh) + B * (sin(ph) * sh) + s.N * ch; let vh = dot(s.V, H); if (vh <= 0.0) { return vec4f(0.0); }
  let R = 2.0 * vh * H - s.V; let nr = dot(s.N, R); if (nr <= 0.0) { return vec4f(0.0); } let G = 2.0 * nr * nv / (nv * sqrt(a2 + (1.0 - a2) * nr * nr) + nr * sqrt(a2 + (1.0 - a2) * nv * nv)); return vec4f(R, G * vh / (nv * ch));
}
@fragment fn fsTruth(v: V) -> @location(0) vec4f {
  seed = (u32(v.pos.x) * 1973u + u32(v.pos.y) * 9277u + u32(U.size.w) * 26699u) | 1u; let gx = dpdx(v.P); let gy = dpdy(v.P); let same = flag(8u);   // same = 床の面は方式と同じ扱いにして、反射の差だけを比べる
  let s = surfaceAt(v.P + select(gx * (rnd() - 0.5) + gy * (rnd() - 0.5), vec3f(0.0), same), select(0.0, sqrt(length(gx) * length(gy)), same));
  var o = vec3f(0.0); let n = u32(U.opt2.z);
  for (var i = 0u; i < min(n, 64u); i++) {
    let g = ggx(s); if (g.w <= 0.0 || g.y <= 0.0) { continue; } let vh = dot(s.V, normalize(g.xyz + s.V)); o += radiance(s.P, g.xyz, true, 0.0).rgb * (s.F0 + (1.0 - s.F0) * pow(saturate(1.0 - vh), 5.0)) * g.w / f32(n);
  }
  return vec4f(albedo * irradiance(s.P, s.N) + o, 1.0);
}
