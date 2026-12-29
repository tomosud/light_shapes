@fragment fn fsWet(v: W) -> @location(0) vec4f {
  let px = sqrt(length(dpdx(v.P)) * length(dpdy(v.P))); let s = wetAt(v.P, v.N, v.q, v.m, px); let env = envBRDF(s.F0, s.rough, max(dot(s.N, s.V), 0.0)) * cover; if (cover < 0.01) { return vec4f(0.0, 0.0, 0.0, 2.0 + dark); }
  geoN = normalize(v.N); ownPart = i32(v.m.z); let c = s.P - U.cap.xyz; let r = length(c); ownTol = select(0.0, 0.10 + 2.0 * FACE_M / f32(textureDimensions(coneTex).x) * r / max(abs(dot(c / r, geoN)), 0.2), ownPart < 0);   // 自分の面とみなす厚み = 奥行きの絵の 1 画素ぶん
  let l = lobeOf(s); var o = vec3f(0.0); for (var i = 0u; i < clamp(u32(U.jit.w), 1u, 64u); i++) { var q = s; q.P.y += f32(i) * 1e-5; o += reflection(q, l).c; } o /= max(U.jit.w, 1.0);
  return vec4f(people(s, l, o) * env, 2.0 + dark);   // a = 2: 床ではなく、元の絵に足す印
}
