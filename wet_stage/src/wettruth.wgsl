@fragment fn fsWetTruth(v: W) -> @location(0) vec4f {
  seed = (u32(v.pos.x) * 1973u + u32(v.pos.y) * 9277u + u32(U.size.w) * 26699u) | 1u; let gx = dpdx(v.P); let gy = dpdy(v.P); let same = flag(8u); let pj = select(gx * (rnd() - 0.5) + gy * (rnd() - 0.5), vec3f(0.0), same || v.m.z >= 0.0);
  let Ng = normalize(v.N); let s = wetAt(v.P + pj, v.N, v.q, v.m, select(0.0, sqrt(length(gx) * length(gy)), same)); var o = vec3f(0.0); if (cover < 0.01) { return vec4f(0.0, 0.0, 0.0, 2.0 + dark); }
  let n = u32(U.opt2.z); for (var i = 0u; i < min(n, 64u); i++) { let g = ggx(s); if (g.w <= 0.0 || dot(g.xyz, Ng) <= 0.0) { continue; } let R = g.xyz; let O = s.P + Ng * 0.003; let tf = select(400.0, -O.y / R.y, R.y < -1e-4); var c = radianceTo(O, R, true, 0.0, tf); if (c.a == 0.0 && R.y < -1e-4) { c = vec4f(floorCol(O + R * tf), 1.0); } let H = normalize(R + s.V); o += c.rgb * (s.F0 + (1.0 - s.F0) * pow(saturate(1.0 - dot(s.V, H)), 5.0)) * g.w / f32(n); }
  return vec4f(o * cover, 2.0 + dark);
}
