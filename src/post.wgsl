@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<uniform> gain: vec4f;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn copy(@builtin(position) p: vec4f) -> @location(0) vec4f { return textureLoad(src, vec2u(p.xy), 0); }
@fragment fn tone(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let x = textureLoad(src, vec2u(p.xy), 0).rgb * gain.x; let c = clamp(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14), vec3f(0.0), vec3f(1.0));
  let d = fract(52.9829189 * fract(dot(floor(p.xy), vec2f(0.06711056, 0.00583715)))) - 0.5;
  return vec4f(pow(c, vec3f(1.0 / 2.2)) + d / 255.0, 1.0);
}
