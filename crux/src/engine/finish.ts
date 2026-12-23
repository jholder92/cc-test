import { Constants, PostProcess, ShaderLanguage, ShaderStore, type Camera } from '@babylonjs/core';

// The last pass, after tone mapping and edge smoothing, in display space:
//   1. contrast-adaptive sharpening, so small things stay crisp from far away without halos
//      (strongest where neighbouring pixels are alike, backing off at hard edges)
//   2. a gentle film curve: deeper blacks, a soft shoulder, slightly richer mid colours,
//      cool in the shadows and warm in the light
//   3. a faint vignette, and half a step of noise so skies and walls never band
// Uniforms: texel (1/size), amount (sharpening 0..1).
ShaderStore.ShadersStore.gymFinishPixelShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 texel;
uniform float amount;
void main() {
  vec3 e = texture2D(textureSampler, vUV).rgb;
  vec3 b = texture2D(textureSampler, vUV + vec2(0.0, -texel.y)).rgb, h = texture2D(textureSampler, vUV + vec2(0.0, texel.y)).rgb;
  vec3 d = texture2D(textureSampler, vUV + vec2(-texel.x, 0.0)).rgb, f = texture2D(textureSampler, vUV + vec2(texel.x, 0.0)).rgb;
  vec3 mn = min(e, min(min(b, h), min(d, f))), mx = max(e, max(max(b, h), max(d, f)));
  vec3 w = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-3)), 0.0, 1.0)) * (-0.2 * amount);
  vec3 c = clamp((e + (b + h + d + f) * w) / (1.0 + 4.0 * w), 0.0, 1.0);
  vec3 s = c * c * (3.0 - 2.0 * c);
  c = mix(c, s, 0.32);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.12);
  c += mix(vec3(-0.004, 0.002, 0.014), vec3(0.006, 0.003, -0.003), smoothstep(0.08, 0.8, l));
  vec2 v = vUV - 0.5;
  c *= 1.0 - 0.2 * dot(v, v);
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
ShaderStore.ShadersStoreWGSL.gymFinishPixelShader = `
varying vUV: vec2f;
var textureSamplerSampler: sampler;
var textureSampler: texture_2d<f32>;
uniform texel: vec2f;
uniform amount: f32;
fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(textureSampler, textureSamplerSampler, uv, 0.0).rgb; }
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
  let uv = input.vUV; let t = uniforms.texel;
  let e = tap(uv);
  let b = tap(uv + vec2f(0.0, -t.y)); let h = tap(uv + vec2f(0.0, t.y)); let d = tap(uv + vec2f(-t.x, 0.0)); let f = tap(uv + vec2f(t.x, 0.0));
  let mn = min(e, min(min(b, h), min(d, f))); let mx = max(e, max(max(b, h), max(d, f)));
  let w = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, vec3f(0.001)), vec3f(0.0), vec3f(1.0))) * (-0.2 * uniforms.amount);
  var c = clamp((e + (b + h + d + f) * w) / (1.0 + 4.0 * w), vec3f(0.0), vec3f(1.0));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.32);
  let l = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  c = mix(vec3f(l), c, 1.12) + mix(vec3f(-0.004, 0.002, 0.014), vec3f(0.006, 0.003, -0.003), smoothstep(0.08, 0.8, l));
  let v = uv - vec2f(0.5);
  c = c * (1.0 - 0.2 * dot(v, v));
  fragmentOutputs.color = vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
}`;

/** Adds the finishing pass to the camera; returns it for disposal. */
export function finish(camera: Camera, sharpen: () => number) {
  const pp = new PostProcess('Finish', 'gymFinish', {
    camera,
    uniforms: ['texel', 'amount'],
    samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    shaderLanguage: camera.getEngine().isWebGPU ? ShaderLanguage.WGSL : ShaderLanguage.GLSL,
  });
  pp.onApply = (e) => { e.setFloat2('texel', 1 / (pp.width || 1), 1 / (pp.height || 1)); e.setFloat('amount', sharpen()); };
  return [pp];
}
