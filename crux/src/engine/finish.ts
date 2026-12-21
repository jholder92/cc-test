import { Constants, PostProcess, ShaderLanguage, ShaderStore, type Camera } from '@babylonjs/core';

// Keep this after HDR resolve and ACES. Sample in display space, never blur the HUD.
// The focal band is screen-aligned so orbiting or following an agent can't pull
// focus off the centre of play.
ShaderStore.ShadersStoreWGSL.gymFinishPixelShader = `
varying vUV: vec2f;
var textureSamplerSampler: sampler;
var textureSampler: texture_2d<f32>;
uniform pixel: vec2f;
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
  let uv = input.vUV;
  let edge = smoothstep(0.37, 0.52, abs(uv.y - 0.5));
  let d = uniforms.pixel * edge * 1.65;
  let e = vec2f(d.x, -d.y);
  let center = textureSample(textureSampler, textureSamplerSampler, uv).rgb;
  let blur = (textureSample(textureSampler, textureSamplerSampler, uv+d).rgb
            + textureSample(textureSampler, textureSamplerSampler, uv-d).rgb
            + textureSample(textureSampler, textureSamplerSampler, uv+e).rgb
            + textureSample(textureSampler, textureSamplerSampler, uv-e).rgb) * 0.25;
  let c = mix(center, blur, edge * 0.67);
  let tone = smoothstep(0.15, 0.86, dot(c, vec3f(0.213, 0.715, 0.072)));
  let grade = mix(vec3f(0.003,0.01,0.024), vec3f(0.014,0.004,-0.012), tone);
  let r = uv - vec2f(0.5);
  fragmentOutputs.color = vec4f((c + grade) * (1.0 - 0.15 * dot(r,r)), 1.0);
}`;
ShaderStore.ShadersStore.gymFinishPixelShader = `
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 pixel;
void main() {
  float edge = smoothstep(0.37, 0.52, abs(vUV.y - 0.5));
  vec2 d = pixel * edge * 1.65, e = vec2(d.x,-d.y);
  vec3 blur = (texture2D(textureSampler,vUV+d).rgb + texture2D(textureSampler,vUV-d).rgb
             + texture2D(textureSampler,vUV+e).rgb + texture2D(textureSampler,vUV-e).rgb) * 0.25;
  vec3 c = mix(texture2D(textureSampler,vUV).rgb,blur,edge*0.67);
  float tone = smoothstep(0.15,0.86,dot(c,vec3(0.213,0.715,0.072)));
  vec3 grade = mix(vec3(0.003,0.01,0.024),vec3(0.014,0.004,-0.012),tone);
  vec2 r = vUV - 0.5;
  gl_FragColor = vec4((c + grade) * (1.0 - 0.15 * dot(r,r)),1.0);
}`;

export function finish(camera: Camera) {
  const pass = new PostProcess('Miniature', 'gymFinish', {
    camera,
    uniforms: ['pixel'],
    samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    shaderLanguage: camera.getEngine().isWebGPU ? ShaderLanguage.WGSL : ShaderLanguage.GLSL,
  });
  pass.onApply = (effect) => effect.setFloat2('pixel', 1 / pass.width, 1 / pass.height);
  return pass;
}
