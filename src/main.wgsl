struct Uni { vp: mat4x4f, eye: vec4f, a: vec4f, b: vec4f, tex: vec4f }   // eye.w: 基準で 1 コマにばらまく数  a: 計算, 見る成分, 路面の粗さ, 水たまり  b: 灯数, コマ番号, 幅, くり返し  tex: 引き方, 幅の係数, 床の形, 遠くの凹凸を粗さへ回す
@group(0) @binding(0) var<uniform> U: Uni;
@group(0) @binding(1) var<storage, read> lights: array<Light>;
@group(0) @binding(2) var tex: texture_2d_array<f32>;
@group(0) @binding(3) var smp: sampler;
struct V { @builtin(position) pos: vec4f, @location(0) P: vec3f, @location(1) N: vec3f, @location(2) @interpolate(flat) m: vec4f }
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) m: vec4f) -> V {
  var q = p;
  if (m.w >= 9.0) {   // 床。レリーフの所には細かい板を重ねるので、下の粗い板は沈める
    q.y += height(p.xz); if (m.w < 9.5) { for (var i = 0u; i < 3u; i++) { let z = ZONES[i]; if (all(p.xz > z.xy + 0.05) && all(p.xz < z.zw - 0.05)) { q.y -= 0.07; } } }
  }
  return V(U.vp * vec4f(q, 1.0), q, n, m);
}

fn h21(p: vec2f) -> f32 { let q = fract(p * vec2f(123.34, 456.21)); let r = q + dot(q, q + 45.32); return fract(r.x * r.y); }
fn noise(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2f(1, 0)), u.x), mix(h21(i + vec2f(0, 1)), h21(i + vec2f(1, 1)), u.x), u.y); }

// ---- 基準: 光の面と反射の向きを大量にばらまいて足す (比べる用。本番では使わない)
var<private> seed: u32;
fn rnd() -> f32 { seed = seed * 747796405u + 2891336453u; let w = ((seed >> ((seed >> 28u) + 4u)) ^ seed) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }
fn hit(L: Light, P: vec3f, R: vec3f) -> vec4f {
  let kind = L.kind & 3u; let ax = oct(L.dir); let to = P - L.c; let no = vec4f(0.0, 0.0, 0.0, 1e9);
  if (kind >= 2u) {
    let dn = dot(R, ax); let t = -dot(to, ax) / dn; if (dn >= 0.0 || t <= 0.0) { return no; }
    let ex = rightOf(ax); let X = to + R * t; let q = vec2f(dot(X, ex), dot(X, cross(ax, ex))) / vec2f(L.half, L.size);
    if (any(abs(q) > vec2f(1.0))) { return no; }
    var c = rgbe(L.color); if (kind == 3u) { c *= textureSampleLevel(tex, smp, q * vec2f(0.5, -0.5) + 0.5, L.kind >> 2u, 0.0).rgb; }
    return vec4f(c, t);
  }
  let ra = dot(R, ax); let ta = dot(to, ax); let r = R - ax * ra; let o = to - ax * ta; let A = max(dot(r, r), 1e-9); let B = dot(r, o);
  if (kind == 1u) {
    let q = B * B - A * (dot(o, o) - L.size * L.size); if (q < 0.0) { return no; }
    let t = (-B - sqrt(q)) / A; if (t <= 0.0 || abs(ta + ra * t) > L.half) { return no; }
    return vec4f(rgbe(L.color), t);
  }
  let gap = 2.0 * L.half / f32(L.kind >> 2u); let m = round((ta - ra * B / A + L.half) / gap - 0.5);
  for (var k = -1.0; k < 2.0; k += 1.0) {
    let i = m + k; if (i < 0.0 || i >= f32(L.kind >> 2u)) { continue; }
    let e = to - ax * ((i + 0.5) * gap - L.half); let b = dot(e, R); let q = b * b - dot(e, e) + L.size * L.size;
    if (q > 0.0 && b < 0.0) { return vec4f(rgbe(L.color), -b - sqrt(q)); }
  }
  return no;
}
fn reference(s: Surf) -> Lit {
  var o: Lit; let rays = u32(U.eye.w); let nl = u32(U.b.x); let up = select(vec3f(0, 1, 0), vec3f(1, 0, 0), abs(s.N.y) > 0.9); let T = normalize(cross(up, s.N)); let B = cross(s.N, T);
  let nv = max(dot(s.N, s.V), 1e-3); let a2 = pow(s.rough, 4.0);
  for (var i = 0u; i < rays; i++) {
    let u = rnd(); let ph = 2.0 * PI * rnd(); let ch = sqrt((1.0 - u) / (1.0 + (a2 - 1.0) * u)); let sh = sqrt(max(1.0 - ch * ch, 0.0));
    let H = T * (cos(ph) * sh) + B * (sin(ph) * sh) + s.N * ch; let vh = dot(s.V, H); if (vh <= 0.0) { continue; }
    let R = 2.0 * vh * H - s.V; let nr = dot(s.N, R); if (nr <= 0.0) { continue; }
    var best = vec4f(0.0, 0.0, 0.0, 1e9); for (var k = 0u; k < nl; k++) { let q = hit(lights[k], s.P, R); if (q.w < best.w) { best = q; } }
    let G = 2.0 * nr * nv / (nv * sqrt(a2 + (1.0 - a2) * nr * nr) + nr * sqrt(a2 + (1.0 - a2) * nv * nv));
    o.spec += best.rgb * (s.F0 + (1.0 - s.F0) * pow(1.0 - vh, 5.0)) * (G * vh / (nv * ch)) / U.eye.w;
  }
  for (var k = 0u; k < nl; k++) {
    let L = lights[k]; let kind = L.kind & 3u; let ax = oct(L.dir); let col = rgbe(L.color); let n = select(16u, max(L.kind >> 2u, 1u), kind == 0u);
    for (var i = 0u; i < n; i++) {
      if (kind >= 2u) {
        let q = vec2f((f32(i % 4u) + rnd()) / 2.0 - 1.0, (f32(i / 4u) + rnd()) / 2.0 - 1.0); let ex = rightOf(ax);
        let r = L.c + ex * (q.x * L.half) + cross(ax, ex) * (q.y * L.size) - s.P; let d2 = dot(r, r); let w = r / sqrt(d2);
        var c = col; if (kind == 3u) { c *= textureSampleLevel(tex, smp, q * vec2f(0.5, -0.5) + 0.5, L.kind >> 2u, 2.0).rgb; }
        o.diff += c * max(dot(w, s.N), 0.0) * max(-dot(w, ax), 0.0) / d2 * 4.0 * L.half * L.size / (PI * f32(n));
      } else {
        let x = (f32(i) + select(rnd(), 0.5, kind == 0u)) / f32(n) * 2.0 - 1.0; let r = L.c + ax * (x * L.half) - s.P; let d2 = max(dot(r, r), L.size * L.size); let w = r / sqrt(d2);
        if (kind == 0u) { o.diff += col * max(dot(w, s.N), 0.0) * L.size * L.size / d2; }
        else { o.diff += col * max(dot(w, s.N), 0.0) * length(cross(w, ax)) / d2 * 4.0 * L.half * L.size / (PI * f32(n)); }
      }
    }
  }
  return o;
}

@fragment fn fs(v: V) -> @location(0) vec4f {
  let gx = dpdx(v.N.xy); let gy = dpdy(v.N.xy); let px = dpdx(v.P); let py = dpdy(v.P);
  let isRef = (U.a.x > 1.5 && v.pos.x > U.b.z * 0.5) || U.a.x == 1.0;
  var s: Surf; s.P = v.P; s.N = normalize(v.N); s.F0 = vec3f(0.04); s.rough = v.m.w; var alb = v.m.rgb; var lost = 0.0;
  seed = (u32(v.pos.x) * 1973u + u32(v.pos.y) * 9277u + u32(U.b.y) * 26699u) | 1u;
  if (isRef) { s.P += px * (rnd() - 0.5) + py * (rnd() - 0.5); }   // 基準は画素の中もばらまいて平均する
  if (v.m.w >= 9.0) { let g = ground(s.P, alb, select(sqrt(length(px) * length(py)), 0.0, isRef)); s.N = g.N; alb = g.alb; s.rough = g.rough; s.F0 = g.F0; lost = g.lost; }
  else if (v.m.w >= 2.0) { s.rough = v.m.w - 2.0; s.F0 = alb; alb = vec3f(0.0); }
  if (v.m.w < 0.0) {   // 光っている形そのもの
    if (v.m.w < -1.5) { return vec4f(v.m.rgb * textureSampleGrad(tex, smp, v.N.xy, u32(-v.m.w - 2.0), gx, gy).rgb, 1.0); }
    return vec4f(v.m.rgb, 1.0);
  }
  s.V = normalize(U.eye.xyz - s.P); let back = 0.02 - dot(s.N, s.V); if (back > 0.0) { s.N = normalize(s.N + s.V * back); }   // 裏を向いた凹凸は、視線すれすれまで起こす
  s.rough = clamp(s.rough, 0.045, 1.0);
  s.rough = min(pow(pow(s.rough, 4.0) + 2.0 * lost, 0.25), 1.0);   // 画素より細かくて消した凹凸の分
  var o: Lit;
  if (isRef) { o = reference(s); }
  else {
    let rep = u32(U.b.w); let P = s.P; let lobe = lobeOf(s);   // くり返しは重さを測るためだけ
    for (var r = 0u; r < rep; r++) { s.P = P + s.N * (f32(r) * 1e-5); for (var i = 0u; i < u32(U.b.x); i++) { let q = evalLight(lights[i], s, lobe); o.diff += q.diff; o.spec += q.spec; } }
    o.diff /= f32(max(rep, 1u)); o.spec *= lobe.gain * envBRDF(s.F0, s.rough, max(dot(s.N, s.V), 0.0)) / f32(max(rep, 1u));
  }
  var c = vec3f(0.0); if (U.a.y != 2.0) { c += alb * o.diff; } if (U.a.y != 1.0) { c += o.spec; }
  return vec4f(c + alb * vec3f(0.010, 0.012, 0.018), 1.0);
}
