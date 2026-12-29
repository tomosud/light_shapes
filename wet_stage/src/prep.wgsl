// 読み込み時の計算: 街の広がる光の下ごしらえ
@group(1) @binding(0) var oR: texture_storage_3d<rgba16float, write>;
@group(1) @binding(1) var oG: texture_storage_3d<rgba16float, write>;
@group(1) @binding(2) var oB: texture_storage_3d<rgba16float, write>;
@group(1) @binding(3) var<uniform> off: vec4u;   // z の始まり, 灯の数
@group(1) @binding(4) var<storage, read> avg: array<vec4f>;
@compute @workgroup_size(4, 4, 1) fn irr(@builtin(global_invocation_id) id0: vec3u) {
  let id = id0 + vec3u(0u, 0u, off.x); let P = IRR_LO + vec3f(id) + 0.5; var r = vec4f(0.0); var g = r; var b = r;
  for (var i = 0u; i < min(off.y, 2048u); i++) {
    let L = light(i); let ax = oct(L.dir); let kind = L.kind & 3u; let n = select(1u, 3u, kind < 2u);
    for (var k = 0u; k < n; k++) {
      let c = L.c + select(vec3f(0.0), ax * L.half * (f32(k) - 1.0) * 0.66, kind < 2u); let v = c - P; let d2 = dot(v, v); if (d2 > 1600.0) { continue; } let d = sqrt(d2); let w = v / d; var e = 0.0;
      if (kind >= 2u) { let A = 4.0 * L.half * L.size; e = max(-dot(w, ax), 0.0) * A / (PI * d2 + A); } else if (kind == 1u) { e = 4.0 * L.half * L.size * length(cross(w, ax)) / (PI * d2 + 0.3) / 3.0; } else { e = f32(L.kind >> 2u) * L.size * L.size / (d2 + 0.1) / 3.0; }
      let q = avg[i].rgb * e; if (max(q.x, max(q.y, q.z)) < 2e-4) { continue; } let h = traceBox(P, w, d); if (h.t < d - 0.3) { continue; }
      let s = vec4f(w * 0.5, 0.25); r += s * q.r; g += s * q.g; b += s * q.b;
    }
  }
  textureStore(oR, id, r); textureStore(oG, id, g); textureStore(oB, id, b);
}
