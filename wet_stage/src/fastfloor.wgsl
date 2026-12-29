// 軽い版の床の面
const FX = 104u; const FZ = 80u;
@vertex fn vsFast(@builtin(vertex_index) i: u32) -> V {   // 粗い格子。石畳などの細かい起伏は、画素ごとの法線だけに任せる
  let c = i / 6u; let k = array<vec2u, 6>(vec2u(0, 0), vec2u(0, 1), vec2u(1, 1), vec2u(0, 0), vec2u(1, 1), vec2u(1, 0))[i % 6u]; let g = vec2u(c % FX, c / FX) + k;
  let p = vec2f(spread(f32(g.x), f32(FX), 9.5, 0.22, 60.0), spread(f32(g.y), f32(FZ), 7.5, 0.22, 100.0) - 1.0); let P = vec3f(p.x, wave(p), p.y); return V(U.vp * vec4f(P, 1.0), P);
}
@fragment fn fsFast(v: V) -> @location(0) vec4f {
  let px = sqrt(length(dpdx(v.P)) * length(dpdy(v.P))); let s = surfaceAt(v.P, px); let base = albedo * irradiance(s.P, s.N); let l = lobeOf(s); let env = envBRDF(s.F0, s.rough, max(dot(s.N, s.V), 0.0));
  let N0 = normalize(cross(dpdy(v.P), dpdx(v.P))); var d = reflect(-s.V, N0 * sign(N0.y)); d = normalize(vec3f(d.x, max(d.y, 0.02), d.z));   // 追うのは、細かい凹凸を除いたなだらかな向き
  if (BLUR > 0.0) { let q = v.pos.xy; rand = vec2f(fract(52.9829189 * fract(dot(q, vec2f(0.06711056, 0.00583715)))), fract(52.9829189 * fract(dot(q, vec2f(0.00583715, 0.06711056))))); }
  if (FINE) { d = l.z; } S0 = s; var c: vec3f; if (TABLE) { if (MELT > 0.0) { let q = v.pos.xy; melt = fract(vec2f(52.9829189) * fract(vec2f(dot(q, vec2f(0.06711056, 0.00583715)), dot(q, vec2f(0.00583715, 0.06711056))))); } c = gleamTable(s.P, l); } else { c = gleam(s.P, l, d); } if (FOLK) { if (TABLE) { c = folk(s, l, c); } else { c = people(s, l, c); } } return vec4f(base + c * env, 1.0);
}
