// 床以外 (壁・シャッター・柱・車・看板の枠・人物など) のマテリアル。弱く濡れた膜の反射だけを、元の絵に足す
struct W { @builtin(position) pos: vec4f, @location(0) P: vec3f, @location(1) N: vec3f, @location(2) q: vec3f, @location(3) @interpolate(flat) m: vec4f }   // m = 種類, むらの種, 人物の部品の番号 (-1 = 動かない物), 角の高さ
fn put(P: vec3f, N: vec3f, q: vec3f, m: vec4f) -> W { let r = length(U.eye.xyz - P); return W(U.vp * vec4f(P + (U.eye.xyz - P) * (0.005 / max(r, 0.1) + 0.0004), 1.0), P, N, q, m); }   // 街の表示の奥行きと同じ面なので、わずかに手前へ
@vertex fn vsBox(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> W {
  let b = boxes[k]; let f = i / 6u; let c = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1))[i % 6u]; let q = fromFace(vec3f(c, 1.0), f); let N = yawed(fromFace(vec3f(0, 0, 1), f), b.yaw); let P = b.c + yawed(q * b.h, b.yaw);
  if (dot(U.eye.xyz - P, N) <= 0.0) { return W(vec4f(0.0, 0.0, 2.0, 1.0), P, N, q, vec4f(0.0)); } return put(P, N, q, vec4f(b.kind, b.s, -1.0, b.c.y + b.h.y));
}
const CU = 24u; const CV = 12u;
@vertex fn vsChar(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> W {
  let A = chars[k * 3u]; let B = chars[k * 3u + 1u].xyz; let ax = normalize(B - A.xyz); let x = rightOf(ax); let y = cross(ax, x); let c = i / 6u; let g = vec2u(c % CU, c / CU) + array<vec2u, 6>(vec2u(0, 0), vec2u(1, 0), vec2u(1, 1), vec2u(0, 0), vec2u(1, 1), vec2u(0, 1))[i % 6u];
  let a = f32(g.x) / f32(CU) * 2.0 * PI; let top = g.y > CV / 2u; let e = (f32(g.y - select(0u, 1u, top)) / f32(CV) - 0.5) * PI; let N = (x * cos(a) + y * sin(a)) * cos(e) + ax * sin(e); return put(select(A.xyz, B, top) + N * A.w * 1.004, N, vec3f(0.0), vec4f(9.0, f32(k) * 0.37, f32(k), 9.0));
}
var<private> cover: f32; var<private> dark: f32;   // 濡れた膜がどれだけ効くか, 水を吸って暗くなる分
fn wetAt(P: vec3f, N0: vec3f, q: vec3f, m: vec4f, px: f32) -> Surf {
  var s: Surf; s.P = P; s.V = normalize(U.eye.xyz - P); let N = normalize(N0); let kind = m.x; let up = smoothstep(0.45, 0.9, N.y); let under = smoothstep(0.3, 0.8, -N.y);
  let t = rightOf(N); let b = cross(N, t); let u = vec2f(dot(P, t), select(dot(P, b), P.y, abs(N.y) < 0.7)); let sd = m.y * 37.0;
  // 縦の流れ: 横に細かく、縦に長いむら。上の縁から始まり、下ほど広がる。画素より細かくなる分は消す
  let fine = 1.0 - smoothstep(0.25, 1.0, px * 14.0); let run = noise(vec2f(u.x * 4.3 + sd, u.y * 0.22 + sd)) * 0.62 + mix(0.5, noise(vec2f(u.x * 14.0 + sd, u.y * 0.5)), fine) * 0.38; let flow = smoothstep(0.46, 0.66, run);
  let blot = noise(u * 0.55 + sd); let low = saturate(1.15 - (P.y + 0.45 * (noise(vec2f(u.x * 2.3 + sd, 3.0)) - 0.5)) / 0.9);   // 足元のはね返り
  var wet = mix(saturate(0.10 + 0.75 * flow * (0.3 + 0.7 * smoothstep(0.25, 0.7, blot)) + 0.7 * low * low), 0.75 + 0.25 * blot, up) * (1.0 - 0.9 * under);
  var dry = 0.46; var film = 0.15; var f0 = 0.08; var soak = 0.55; var bump = 0.05; var tilt = vec2f(0.0);
  if (kind == 1.0) {   // 窓のある壁。ガラスはもともと滑らか
    let g = (q.xy * vec2f(0.5, -0.5) + 0.5) * vec2f(6.0, 10.0); let f = fract(g) * 100.0; let sh = 1.0 - smoothstep(0.08, 0.3, px); let w = step(0.5, abs(q.z)) * mix(0.42, step(14.0, f.x) * step(f.x, 86.0) * step(22.0, f.y) * step(f.y, 80.0), sh);
    soak = 0.0; wet = mix(wet, 0.55 + 0.3 * flow, w); f0 = mix(f0, 0.045, w); dry = mix(dry, 0.22, w); film = mix(film, 0.12, w); bump *= 1.0 - w; tilt = (vec2f(h21(floor(g) + sd), h21(floor(g) + sd + 5.0)) - 0.5) * 0.03 * w * sh;
  } else if (kind == 2.0) { let k = 1.0 - smoothstep(0.02, 0.07, px); tilt.y = 0.22 * cos(P.y * 8.0 * 2.0 * PI) * k; f0 = 0.10; soak = 0.15; dry = 0.38 + 0.1 * (1.0 - k); wet = saturate(wet + 0.15); }   // シャッター: 波板
  else if (kind == 3.0) { f0 = 0.06; soak = 0.0; dry = 0.24; film = 0.10; bump = 0.015; wet = saturate(wet + 0.30 * (1.0 - under)); }   // 車・自販機・看板の枠: 塗装した金属
  else if (kind == 9.0) { dry = 0.42; film = 0.17; bump = 0.07; f0 = 0.05; soak = 0.35; wet = saturate(0.30 + 0.3 * smoothstep(0.42, 0.62, noise(vec2f(u.x * 9.0 + sd, u.y * 3.0))) + 0.5 * smoothstep(0.0, 0.8, N.y) + 0.35 * low) * (1.0 - 0.7 * under); }   // 人物: 肩と頭の上がいちばん濡れる
  let kp = 1.0 - smoothstep(0.3, 1.2, px * 45.0); let gr = grainSlope(u * 45.0 + sd) * bump * (1.0 - 0.6 * wet); let lost = bump * bump * 0.23 * (1.0 - kp * kp);
  s.N = normalize(N - t * (gr.x * kp + tilt.x) - select(b * sign(b.y + 1e-6), b, abs(N.y) >= 0.7) * (gr.y * kp + tilt.y)); let back = 0.03 - dot(s.N, s.V); if (back > 0.0) { s.N = normalize(s.N + s.V * back); }
  s.rough = min(pow(pow(mix(dry, film, smoothstep(0.1, 0.8, wet)), 4.0) + 2.0 * lost, 0.25), 1.0); s.F0 = vec3f(f0); cover = saturate(wet * U.boxA.w * 2.0); dark = soak * smoothstep(0.15, 0.8, wet) * min(U.boxA.w * 2.0, 1.0); return s;
}
