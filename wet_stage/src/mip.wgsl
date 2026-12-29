@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn half(@builtin(position) p: vec4f) -> @location(0) vec4f { let s = vec2f(textureDimensions(src)); let c = p.xy * 2.0; var o = vec4f(0.0); for (var i = 0; i < 4; i++) { o += textureSampleLevel(src, smp, (c + (vec2f(f32(i & 1), f32(i >> 1)) - 0.5) * 1.5) / s, 0.0) * 0.25; } return o; }
