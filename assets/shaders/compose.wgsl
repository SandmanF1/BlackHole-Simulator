struct ComposeUniforms {
  uStrength: f32,
  uExposure: f32,
  uSceneTexel: vec2<f32>,
  uAA: f32,
}
@group(0) @binding(0) var<uniform> C: ComposeUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uBloom: texture_2d<f32>;
@group(0) @binding(3) var uSamp: sampler;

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

fn aces(x: vec3<f32>) -> vec3<f32> {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));
}
@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  let scene = textureSample(uScene, uSamp, in.uv);
  let bloom = textureSample(uBloom, uSamp, in.uv).rgb;
  var sc = scene.rgb;
  var sa = scene.a;
  if (C.uAA > 1.5) {
    let o = C.uSceneTexel * 0.5;
    let s00 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, -o.y));
    let s10 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, -o.y));
    let s01 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, o.y));
    let s11 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, o.y));
    sc = 0.25 * (s00.rgb + s10.rgb + s01.rgb + s11.rgb);
    sa = 0.25 * (s00.a + s10.a + s01.a + s11.a);
  }
  let scSafe = clamp(select(vec3<f32>(0.0), sc, sc == sc), vec3<f32>(0.0), vec3<f32>(65000.0));
  let blSafe = clamp(select(vec3<f32>(0.0), bloom, bloom == bloom), vec3<f32>(0.0), vec3<f32>(65000.0));
  let hdr = scSafe + C.uStrength * blSafe * sa;
  let c = aces(hdr * C.uExposure);
  let d = fract(52.9829189 * fract(0.06711056 * in.pos.x + 0.00583715 * in.pos.y));
  return vec4<f32>(c + (d - 0.5) * (0.5 / 255.0), 1.0);
}

