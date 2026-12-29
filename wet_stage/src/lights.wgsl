// 灯の表の 1 灯を、反射する点から見た正確な位置で光らせる式。light_shapes/src/lights.wgsl から鏡面だけを写した
struct Surf { P: vec3f, N: vec3f, V: vec3f, rough: f32, F0: vec3f }
struct Lobe { x: vec3f, y: vec3f, z: vec3f, sx: f32, sy: f32, gain: f32 }   // z 反射の向き, x 光が縦に伸びる向き, 1/sx・1/sy = ぼけの幅
fn lobeOf(s: Surf) -> Lobe {
  var l: Lobe; let nv = max(dot(s.N, s.V), 0.02); l.z = reflect(-s.V, s.N); let a = 2.0 * s.rough * s.rough; let e = s.N - l.z * dot(s.N, l.z); let e2 = dot(e, e); l.x = select(e * inverseSqrt(e2), rightOf(l.z), e2 < 1e-6); l.y = cross(l.z, l.x);
  l.sx = 1.0 / a; l.sy = 1.0 / (a * nv); l.gain = 2.0 / (1.0 + nv * inverseSqrt(nv * nv + a * a * (1.0 - nv * nv))); return l;
}
fn toLobe(l: Lobe, v: vec3f) -> vec3f { return vec3f(dot(v, l.x) * l.sx, dot(v, l.y) * l.sy, dot(v, l.z)); }
fn beads(b: f32, x: f32) -> f32 { let u = clamp(2.0 * PI * b, 0.02, 12.0); let c = cos(2.0 * PI * x); let e = exp(u); let ch = 0.5 * (e + 1.0 / e); let sh = 0.5 * (e - 1.0 / e); let i = 1.0 / (ch - c); return max(i * (sh - u * (1.0 - ch * c) * i), 0.0); }
fn smithV(nl: f32, nv: f32, a2: f32) -> f32 { return 2.0 * nl * nv / (nv * sqrt(a2 + (1.0 - a2) * nl * nl) + nl * sqrt(a2 + (1.0 - a2) * nv * nv)); }
fn fix(s: Surf, l: Lobe, v: vec3f) -> vec3f {
  let L = normalize(v); let nl = dot(s.N, L); if (nl <= 1e-3) { return vec3f(0.0); } let H = normalize(L + s.V); let nh = dot(s.N, H); let nv = max(dot(s.N, s.V), 0.02); let a = s.rough * s.rough; let a2 = a * a; let q = toLobe(l, L); let qq = dot(q, q); let m = nh * nh * (a2 - 1.0) + 1.0;
  let D = a2 * a2 * qq * qq / (m * m * max(q.z, 0.05)) * smithV(nl, nv, a2) / smithV(nv, nv, a2); let f0 = pow(1.0 - nv, 5.0); let f1 = pow(1.0 - saturate(dot(s.V, H)), 5.0); return clamp(D * (s.F0 + (1.0 - s.F0) * f1) / (s.F0 + (1.0 - s.F0) * f0), vec3f(0.0), vec3f(4.0));
}
fn edge(a: vec3f, b: vec3f) -> vec3f { let x = dot(a, b); let y = abs(x); let v = (0.8543985 + (0.4965155 + 0.0145206 * y) * y) / (3.4175940 + (4.1616724 + y) * y); return cross(a, b) * select(0.5 * inverseSqrt(max(1.0 - x * x, 1e-7)) - v, v, x > 0.0); }
fn envBRDF(F0: vec3f, rough: f32, nv: f32) -> vec3f { let r = rough * vec4f(-1.0, -0.0275, -0.572, 0.022) + vec4f(1.0, 0.0425, 1.04, -0.04); let a = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y; return F0 * (-1.04 * a + r.z) + 1.04 * a + r.w; }
fn glossLine(l: Lobe, c: vec3f, ax: vec3f, h: f32, r: f32, gap: f32) -> f32 {
  let q = toLobe(l, c); let g = toLobe(l, ax); let A = dot(g, g); let x0 = -dot(q, g) / A; let p = q + g * x0; var t = vec2f(-h, h) - x0; if (abs(g.z) > 1e-5) { let z = -p.z / g.z; t = select(min(t, vec2f(z)), max(t, vec2f(z)), g.z > 0.0); } else if (p.z <= 0.0) { return 0.0; }
  let xm = clamp(x0, -h, h); let L = c + ax * xm; let det = l.sx * l.sy; let across = length(cross(c, ax)); let k = select(2.0 * r * across / PI, r * r * length(L) / max(gap, 1e-6), gap > 0.0) * det / (A * A); let b2 = dot(p, p) / A + 1e-7; let b = sqrt(b2); let w = b2 + t * t;
  let I = p.z * (t.y / w.y - t.x / w.x + (atan(t.y / b) - atan(t.x / b)) / b) / (2.0 * b2) - g.z * 0.5 * (1.0 / w.y - 1.0 / w.x);
  var o = k * max(I, 0.0); if (gap > 0.0) { let e = clamp(x0, 0.5 * gap - h, h - 0.5 * gap); o *= beads(sqrt(b2 + (x0 - e) * (x0 - e)) / gap, (e + h) / gap - 0.5); } return select(o * inverseSqrt(1.0 + o * o), o / (1.0 + o), gap > 0.0);
}
fn glossRect(l: Lobe, c: vec3f, x: vec3f, y: vec3f) -> f32 { let a = normalize(toLobe(l, c - x - y)); let b = normalize(toLobe(l, c + x - y)); let d = normalize(toLobe(l, c + x + y)); let e = normalize(toLobe(l, c - x + y)); let F = edge(a, b) + edge(b, d) + edge(d, e) + edge(e, a); let m = length(F); return max((m * m + abs(F.z) * sign(dot(F, a + b + d + e)) * sign(F.z)) / (m + 1.0), 0.0); }
fn specOf(L: Light, s: Surf, l: Lobe) -> vec3f {
  let kind = L.kind & 3u; let id = L.kind >> 2u; let col = rgbe(L.color); let ax = oct(L.dir); let to = L.c - s.P;
  if (kind < 2u) { return col * glossLine(l, to, ax, L.half, L.size, select(0.0, 2.0 * L.half / f32(max(id, 1u)), kind == 0u)); }
  let ex = rightOf(ax); let ey = cross(ax, ex); let hs = vec2f(L.half, L.size); let h = -dot(to, ax); if (h <= 0.0) { return vec3f(0.0); }
  let p = -vec2f(dot(to, ex), dot(to, ey)); let dn = min(dot(l.z, ax), -0.03); let k = -h / dn; let X = p + k * vec2f(dot(l.z, ex), dot(l.z, ey)); var c = col;
  if (kind == 3u) { let uv = X * vec2f(0.5, -0.5) / hs + 0.5; c *= textureSampleLevel(signs, smp, clamp(uv, vec2f(0.0), vec2f(1.0)), id + IMAGES, log2(max(k / (l.sy * hs.x) * 0.5 * f32(textureDimensions(signs).x) * 1.4, 1.0))).rgb; }
  let q = clamp(X, -hs, hs); return c * glossRect(l, to, ex * hs.x, ey * hs.y) * fix(s, l, to + ex * q.x + ey * q.y);
}
