@group(0) @binding(0) var a: texture_2d<f32>;
@group(0) @binding(1) var b: texture_2d<f32>;
@group(0) @binding(2) var bloomT: texture_2d<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var<uniform> G: vec4f;   // 露出, にじみ, 分割線, 表示のみ (1 = 途中の値)
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn copy(@builtin(position) p: vec4f) -> @location(0) vec4f { return textureLoad(a, vec2u(p.xy), 0); }
@fragment fn join(@builtin(position) p: vec4f) -> @location(0) vec4f { let c = textureLoad(a, vec2u(p.xy), 0); let f = textureLoad(b, vec2u(p.xy), 0); if (f.a > 1.5) { return vec4f(c.rgb * (1.0 - (f.a - 2.0) * c.a) + f.rgb * c.a, 1.0); } return vec4f(c.rgb + f.rgb * (1.0 - c.a), 1.0); }   // a = 2 + 濃さ は濡れた壁など: 元の絵を少し暗くして反射を足す
@fragment fn down(@builtin(position) p: vec4f) -> @location(0) vec4f { let s = vec2f(textureDimensions(a)); let c = p.xy * 2.0; var o = vec3f(0.0); for (var i = 0; i < 4; i++) { o += min(textureSampleLevel(a, smp, (c + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * 2.0) / s, 0.0).rgb, vec3f(30.0)); } return vec4f(o * 0.25, 1.0); }
@fragment fn up(@builtin(position) p: vec4f) -> @location(0) vec4f { let s = vec2f(textureDimensions(a)); var o = vec3f(0.0); for (var y = -1; y < 2; y++) { for (var x = -1; x < 2; x++) { o += textureSampleLevel(a, smp, (p.xy * 0.5 + vec2f(f32(x), f32(y))) / s, 0.0).rgb * f32((2 - abs(x)) * (2 - abs(y))) / 16.0; } } return vec4f(o, 1.0); }
@fragment fn tone(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let d = fract(52.9829189 * fract(dot(floor(p.xy), vec2f(0.06711056, 0.00583715)))) - 0.5; let raw = textureLoad(a, vec2u(p.xy), 0).rgb; if (G.w > 0.5) { return vec4f(pow(saturate(raw), vec3f(1.0 / 2.2)), 1.0); }
  let x = (raw + textureSampleLevel(bloomT, smp, p.xy / vec2f(textureDimensions(a)), 0.0).rgb * G.y) * G.x; let c = clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0)); return vec4f(pow(c, vec3f(1.0 / 2.2)) + d / 255.0, 1.0);
}
