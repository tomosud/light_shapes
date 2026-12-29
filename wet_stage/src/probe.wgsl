// 床の 1 点で、本物の反射の計算をそのまま 1 回走らせ、どの絵のどの画素を読んだかを取り出す (見るためだけ)
// reflect.wgsl と lights.wgsl の写しに、記録の行だけを viewer.js が差し込む
@group(2) @binding(0) var<uniform> PK: array<vec4f, 2>;   // 床の点 x z, 画素の幅, 1 = 光線から点を探す / 光線の向き
var<private> gUv: array<vec4f, 4>; var<private> gF: array<vec4f, 4>; var<private> gTex: array<vec4f, 4>; var<private> gFc: array<u32, 4>; var<private> gId: array<vec4u, 4>; var<private> gB: array<vec4f, 4>; var<private> gNt: u32;
var<private> gSol: array<u32, 24>; var<private> gSolN: u32; var<private> gSign: array<vec4f, 16>; var<private> gSignN: u32; var<private> gStep: array<vec4f, 160>; var<private> gStepN: u32; var<private> gRay: u32;
@vertex fn vsAll(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn fsProbe(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  var p = PK[0].xy; if (PK[0].w > 0.5) { let d = PK[1].xyz; p = U.eye.xz - d.xz * (U.eye.y / d.y); for (var i = 0; i < 6; i++) { p = U.eye.xz + d.xz * ((height(p) - U.eye.y) / d.y); } }
  let s = surfaceAt(vec3f(p.x, height(p), p.y), PK[0].z); let base = albedo * irradiance(s.P, s.N); let l = lobeOf(s); let r = reflection(s, l); let i = u32(pos.x);
  if (i < 4u) { return gUv[i]; } if (i < 8u) { return gF[i - 4u]; } if (i < 12u) { let t = gTex[i - 8u]; return vec4f(t.xyz, f32(gFc[i - 8u])); } if (i < 16u) { return vec4f(gId[i - 12u]); } if (i < 20u) { return gB[i - 16u]; }
  if (i < 26u) { let k = (i - 20u) * 4u; return vec4f(f32(gSol[k]), f32(gSol[k + 1u]), f32(gSol[k + 2u]), f32(gSol[k + 3u])); } if (i == 26u) { return vec4f(f32(gNt), f32(gStepN), f32(gSolN), f32(gSignN)); } if (i == 27u) { return vec4f(s.P, s.rough); }
  if (i == 28u) { return vec4f(base + people(s, l, r.c) * envBRDF(s.F0, s.rough, max(dot(s.N, s.V), 0.0)), f32(steps + reads)); } if (i >= 32u && i < 48u) { return gSign[i - 32u]; } if (i >= 48u && i < 208u) { return gStep[i - 48u]; } return vec4f(0.0);
}
