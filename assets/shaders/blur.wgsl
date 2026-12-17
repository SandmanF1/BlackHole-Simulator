struct BlurUniforms {
  uStep: vec2<f32>,
}
@group(0) @binding(0) var<uniform> B: BlurUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uSamp: sampler;

struct PostVSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex fn vs(@builtin(vertex_index) vi: u32) -> PostVSOut {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  let xy = p[vi];
  var out: PostVSOut;
  out.pos = vec4<f32>(xy, 0.0, 1.0);
  out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
  return out;
}

@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  var c = textureSample(uScene, uSamp, in.uv).rgb * 0.1887140;
  c += (textureSample(uScene, uSamp, in.uv + B.uStep).rgb + textureSample(uScene, uSamp, in.uv - B.uStep).rgb) * 0.1701919;
  c += (textureSample(uScene, uSamp, in.uv + 2.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 2.0 * B.uStep).rgb) * 0.1248370;
  c += (textureSample(uScene, uSamp, in.uv + 3.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 3.0 * B.uStep).rgb) * 0.0744763;
  c += (textureSample(uScene, uSamp, in.uv + 4.0 * B.uStep).rgb + textureSample(uScene, uSamp, in.uv - 4.0 * B.uStep).rgb) * 0.0361378;
  return vec4<f32>(c, 1.0);
}

