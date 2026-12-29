@fragment fn fsFloor(v: V) -> @location(0) vec4f {
  let px = sqrt(length(dpdx(v.P)) * length(dpdy(v.P))); let s = surfaceAt(v.P, px); let base = albedo * irradiance(s.P, s.N); let l = lobeOf(s); let env = envBRDF(s.F0, s.rough, max(dot(s.N, s.V), 0.0));
  var r = Refl(vec3f(0.0), vec3f(0.0)); for (var i = 0u; i < clamp(u32(U.jit.w), 1u, 64u); i++) { var q = s; q.P.y += f32(i) * 1e-5; let x = reflection(q, l); r.c += x.c; r.dbg = x.dbg; } r.c /= max(U.jit.w, 1.0);   // 繰り返しは重さを測るためだけ
  if (VIEW > 0) { return vec4f(r.dbg, 1.0); }
  if (MODE == 0) { return vec4f(base, 1.0); }
  return vec4f(base + people(s, l, r.c) * env, 1.0);
}
