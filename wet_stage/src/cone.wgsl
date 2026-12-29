// 読み込み時の計算: 奥行きの絵の各画素に、円錐の広さを求める
// 高さ h = zn/z (撮影点に近いほど高い)。その画素の上に立てた円錐の中では、
//   緩い円錐 (relaxed) = 光線が形に入る回数が多くても 1 回 / 安全な円錐 = 形に 1 度も当たらない
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(2) var<uniform> R: vec4u;   // 面, 始まりの行, 方位の数
fn H(p: vec2f) -> f32 { let n = f32(textureDimensions(src).x); let q = clamp(p, vec2f(0.0), vec2f(n - 1.0)); return textureLoad(src, vec2i(q), i32(R.x), 0).r; }
// 方位は画素ごとに 16 通りずらして調べ、最後に 4×4 の最小を取る。細い柱を見落とさないため
@group(0) @binding(3) var raw: texture_2d_array<f32>;
@compute @workgroup_size(8, 8) fn shrink(@builtin(global_invocation_id) g: vec3u) {
  let n = i32(textureDimensions(raw).x); let id = vec2i(g.xy) + vec2i(0, i32(R.y)); if (any(id >= vec2i(n))) { return; } let c = textureLoad(raw, id, i32(R.x), 0); var m = c.gb;
  for (var y = -2; y < 2; y++) { for (var x = -2; x < 2; x++) { m = min(m, textureLoad(raw, clamp(id + vec2i(x, y), vec2i(0), vec2i(n - 1)), i32(R.x), 0).gb); } }
  textureStore(dst, id, R.x, vec4f(c.r, m, 1.0));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let n = textureDimensions(src).x; let id = g.xy + vec2u(0u, R.y); if (any(id >= vec2u(n))) { return; }
  let c = vec2f(id) + 0.5; let h0 = H(c); let px = 2.25 / f32(n); var relaxed = 1e4; var strict = 1e4;   // px = 1 画素の幅 (面の座標)。2.25 = 2 * FACE_M
  for (var a = 0u; a < min(R.z, 128u); a++) {
    let th = (f32(a) + (f32((g.x & 3u) + 4u * (g.y & 3u)) + 0.5) / 16.0) / f32(R.z) * 6.2831853; let d = vec2f(cos(th), sin(th)); var top = -1e9; var r = 1.0; let edge = min(select(c.x, f32(n) - c.x, d.x > 0.0) / max(abs(d.x), 1e-4), select(c.y, f32(n) - c.y, d.y > 0.0) / max(abs(d.y), 1e-4));
    for (var i = 0; i < 160; i++) {
      if (r > edge) { break; } let h = H(c + d * r); let u = (r - 0.7) * px;
      if (h > h0 + 1e-5) {
        strict = min(strict, u / (h - h0)); let k = (h - 1.0) / r;   // 真上の天井からこの点へ向かう線の傾き。今までより浅い線だけが、この点に先に当たる
        if (k > top + 1e-7) { top = k; var e = r + 1.0;
          for (var j = 0; j < 96; j++) {   // 形の中を進み、裏へ抜ける所を探す
            let y = 1.0 + k * e; if (y <= h0 + 1e-5 || e > edge) { break; }
            if (H(c + d * e) < y) { relaxed = min(relaxed, (e - 0.7) * px / (y - h0)); break; }
            e += max(1.0, (e - r) * 0.12);
          }
        }
      }
      r += max(1.0, r * 0.035);
    }
  }
  textureStore(dst, id, R.x, vec4f(h0, clamp(max(relaxed, strict), 0.0, 6e4), clamp(strict, 0.0, 6e4), 1.0));
}
