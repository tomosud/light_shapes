// 使っているテクスチャをそのまま見せる、見るためだけの描画。反射のシェーダーとは別で、開いているときにしか走らない
@group(1) @binding(0) var coneTex: texture_2d_array<f32>;
@group(1) @binding(1) var colorTex: texture_2d_array<f32>;
@group(1) @binding(2) var idTex: texture_2d_array<f32>;
@group(1) @binding(3) var dimTex: texture_2d_array<f32>;
struct Tile { r: vec4f, src: vec4u, n: vec4u }   // 置く場所 (x y 幅 高さ), 層・裏返し (1 左右 2 上下)・読み始めの画素, 画素の数
struct View { at: vec4f, sel: vec4u, hov: vec4u, tone: vec4f, tiles: array<Tile, 64> }   // ずらし・倍率・画面, 種類とミップの段, 値を読む画素と層, 明るさ
@group(2) @binding(0) var<uniform> W: View;
struct Out { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) i: u32 }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let uv = vec2f(f32(v & 1u), f32(v >> 1u)); let t = W.tiles[min(i, 63u)]; let p = (t.r.xy + uv * t.r.zw) * W.at.z + W.at.xy; let s = vec2f(W.sel.zw); return Out(vec4f(p.x / s.x * 2.0 - 1.0, 1.0 - p.y / s.y * 2.0, 0.0, 1.0), uv, i);
}
fn load(p: vec2u, z: u32) -> vec4f {
  let l = W.sel.y;
  switch (W.sel.x) {
    case 0u, 1u: { return textureLoad(idTex, p, z, l); } case 2u, 3u, 4u: { return textureLoad(coneTex, p, z, 0); } case 5u: { return textureLoad(dimTex, p, z, l); } case 6u: { return textureLoad(colorTex, p, z, l); } case 7u: { return textureLoad(signs, p, z, l); }
    case 9u: { let q = vec3u(p.x, z, p.y); return vec4f(textureLoad(irrR, q, 0).w, textureLoad(irrG, q, 0).w, textureLoad(irrB, q, 0).w, 1.0); } default: { return vec4f(0.0); }
  }
}
fn idOf(r: vec4f) -> u32 { return u32(r.r * 255.0 + 0.5) + 256u * u32(r.g * 255.0 + 0.5); }
fn hue(i: u32) -> vec3f { let h = fract(f32(i) * 0.61803399); let k = 0.55 + 0.45 * fract(f32(i) * 0.3819 + 0.2); return mix(vec3f(1.0), saturate(abs(fract(h + vec3f(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0), 0.45 + 0.4 * fract(f32(i) * 0.7548)) * k; }
fn film(c: vec3f) -> vec3f { return pow(1.0 - exp(-max(c, vec3f(0.0)) * W.tone.x), vec3f(1.0 / 2.2)); }
@fragment fn fs(o: Out) -> @location(0) vec4f {
  let t = W.tiles[min(o.i, 63u)]; let q = clamp(floor(o.uv * vec2f(t.n.xy)), vec2f(0.0), vec2f(t.n.xy) - 1.0); var p = vec2u(q); if ((t.src.y & 1u) != 0u) { p.x = t.n.x - 1u - p.x; } if ((t.src.y & 2u) != 0u) { p.y = t.n.y - 1u - p.y; } p += t.src.zw;
  var c = vec3f(0.0); let k = W.sel.x; let r = load(p, t.src.x); let hatch = 0.05 + 0.05 * f32((u32(o.pos.x) / 6u + u32(o.pos.y) / 6u) & 1u);
  if (k == 0u) { let i = idOf(r); c = select(hue(i), vec3f(hatch), i == 0u); } else if (k == 1u) { c = select(vec3f(r.b), vec3f(0.12, 0.05, 0.05) + hatch * 0.5, idOf(r) == 0u); }
  else if (k == 2u) { c = select(vec3f(sqrt(r.r)), vec3f(0.03, 0.05, 0.12), r.r <= 0.0); } else if (k == 3u || k == 4u) { let v = select(r.b, r.g, k == 3u); c = vec3f(pow(v / (v + 1.0), 0.6)); }
  else if (k == 8u) { let i = p.y * 64u + p.x / 2u; if (i >= W.hov.w) { c = vec3f(hatch); } else { let L = light(i); if ((p.x & 1u) == 1u) { let v = rgbe(L.color); c = pow(v / max(max(v.r, max(v.g, v.b)), 1e-6), vec3f(1.0 / 2.2)); } else { c = array<vec3f, 4>(vec3f(0.95, 0.75, 0.25), vec3f(0.85, 0.35, 0.8), vec3f(0.35, 0.75, 0.95), vec3f(0.4, 0.8, 0.45))[L.kind & 3u] * 0.75; } } }
  else if (k == 7u) { c = pow(r.rgb, vec3f(1.0 / 2.2)); } else { c = film(r.rgb); }
  let cell = t.r.zw * W.at.z / vec2f(t.n.xy); if (min(cell.x, cell.y) >= 9.0) { let f = fract(o.uv * vec2f(t.n.xy)) * cell; if (min(f.x, f.y) < 1.0) { c = mix(c, vec3f(0.5), 0.35); } }   // 大きくしたときだけ、画素の境目に細い線
  return vec4f(c, 1.0);
}
@vertex fn vsRaw(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
// カーソルの下の 1 画素の値を、そのまま取り出す。番号の絵では、続けてその灯の表の中身も
@fragment fn raw(@builtin(position) pos: vec4f) -> @location(0) vec4u {
  let i = u32(pos.x); let p = W.hov.xy; let z = W.hov.z; let k = W.sel.x;
  if (k == 8u) { if (i == 0u) { return vec4u(p.y * 64u + p.x / 2u + 1u, 0u, 0u, 0u); } return textureLoad(lightTex, vec2u((p.x & ~1u) + i - 1u, p.y), 0); }
  if (k == 9u) { let q = vec3u(p.x, z, p.y); switch (i) { case 0u: { return bitcast<vec4u>(textureLoad(irrR, q, 0)); } case 1u: { return bitcast<vec4u>(textureLoad(irrG, q, 0)); } default: { return bitcast<vec4u>(textureLoad(irrB, q, 0)); } } }
  let r = load(p, z); if (i == 0u) { return bitcast<vec4u>(r); } if (k > 1u) { return vec4u(0u); } let id = idOf(r); if (id == 0u) { return vec4u(0u); } let j = id - 1u; return textureLoad(lightTex, vec2u((j % 64u) * 2u + i - 1u, j / 64u), 0);
}
