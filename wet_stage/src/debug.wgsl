// 検査用: キューブマップの追跡が当たった距離を、本物の形への光線の距離と比べる。赤 = 手前で止まった, 青 = 奥へ抜けた, 緑 = 合っている
@fragment fn fsDebug(v: V) -> @location(0) vec4f {
  let s = surfaceAt(v.P, 0.05); let l = lobeOf(s); var d = l.z; if (d.y < 0.02) { d = normalize(vec3f(d.x, 0.02, d.z)); }
  let h = traceMap(s.P, d); let g = traceBox(s.P, d, 1000.0); let q = traceLight(s.P, d, g.t, 0.0); let t = min(min(g.t, q.t), 400.0); let m = min(h.t, 400.0); let e = m - t; let tol = 0.25 + 0.05 * t;
  if (VIEW == 1) { return vec4f(h.t, t, f32(h.f) + 10.0 * f32(faceOf(s.P + d * t - U.cap.xyz)), f32(steps)); } if (VIEW == 2) { return vec4f(d, h.D); }
  // 見えない所: 本物の当たった点が、撮影点からは別の物に隠れている
  let X = s.P + d * t - U.cap.xyz; let r = length(X); var hid = 0.0; if (t < 399.0) { let c = traceBox(U.cap.xyz, X / r, r); if (c.t < r - 0.1 - 0.01 * r) { hid = 1.0; } }
  return vec4f(select(0.0, 1.0, e < -tol), select(0.0, 1.0, abs(e) <= tol), select(0.0, 1.0, e > tol), hid);
}
