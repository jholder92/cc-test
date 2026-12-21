import { Constants, PostProcess, ShaderLanguage, ShaderStore, type Camera } from '@babylonjs/core';

// Miniature lens, after HDR resolve and ACES, in display space.
// Pass A blurs horizontally, pass B vertically, then grades and vignettes. The blur
// radius follows a screen-aligned focus band: sharp through the middle of play,
// soft on the far roofline (top) and the near corner (bottom, heavier on the left),
// so orbiting or following an agent never pulls focus off the centre.
// Uniforms: dir (texel step along the pass axis), strength (0..1 quality scale),
// grade (1 on the last pass only).
const band = {
  wgsl: `fn blurAmount(uv: vec2f) -> f32 {
  let top = smoothstep(0.66, 1.0, uv.y);
  let bottom = smoothstep(0.2, 0.0, uv.y) * 0.8 * mix(1.0, 0.5, smoothstep(0.15, 0.85, uv.x));
  let corner = smoothstep(0.42, 0.0, length(vec2f(uv.x, uv.y * 1.4))) * 0.55;
  return clamp(max(max(top, bottom), corner), 0.0, 1.0);
}`,
  glsl: `float blurAmount(vec2 uv) {
  float top = smoothstep(0.66, 1.0, uv.y);
  float bottom = smoothstep(0.2, 0.0, uv.y) * 0.8 * mix(1.0, 0.5, smoothstep(0.15, 0.85, uv.x));
  float corner = smoothstep(0.42, 0.0, length(vec2(uv.x, uv.y * 1.4))) * 0.55;
  return clamp(max(max(top, bottom), corner), 0.0, 1.0);
}`,
};

ShaderStore.ShadersStoreWGSL.miniLensPixelShader = `
varying vUV: vec2f;
var textureSamplerSampler: sampler;
var textureSampler: texture_2d<f32>;
uniform dir: vec2f;
uniform strength: f32;
uniform grade: f32;
${band.wgsl}
fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(textureSampler, textureSamplerSampler, uv, 0.0).rgb; }
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
  let uv = input.vUV;
  let r = blurAmount(uv) * uniforms.strength * 3.0;
  let o1 = uniforms.dir * r * 1.3846;
  let o2 = uniforms.dir * r * 3.2308;
  var c = tap(uv) * 0.2270 + (tap(uv + o1) + tap(uv - o1)) * 0.3162 + (tap(uv + o2) + tap(uv - o2)) * 0.0703;
  if (uniforms.grade > 0.5) {
    let luma = dot(c, vec3f(0.2126, 0.7152, 0.0722));
    let tone = smoothstep(0.12, 0.85, luma);
    // cool slate shadows, warm highlights, a touch more hold saturation in the mids
    c = c + mix(vec3f(-0.006, 0.004, 0.022), vec3f(0.018, 0.006, -0.014), tone);
    c = mix(vec3f(luma), c, 1.08);
    let v = uv - vec2f(0.5);
    c = c * (1.0 - 0.22 * dot(v, v));
  }
  fragmentOutputs.color = vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0);
}`;

ShaderStore.ShadersStore.miniLensPixelShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 dir;
uniform float strength;
uniform float grade;
${band.glsl}
vec3 tap(vec2 uv) { return texture2D(textureSampler, uv).rgb; }
void main() {
  vec2 uv = vUV;
  float r = blurAmount(uv) * strength * 3.0;
  vec2 o1 = dir * r * 1.3846, o2 = dir * r * 3.2308;
  vec3 c = tap(uv) * 0.2270 + (tap(uv + o1) + tap(uv - o1)) * 0.3162 + (tap(uv + o2) + tap(uv - o2)) * 0.0703;
  if (grade > 0.5) {
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float tone = smoothstep(0.12, 0.85, luma);
    c += mix(vec3(-0.006, 0.004, 0.022), vec3(0.018, 0.006, -0.014), tone);
    c = mix(vec3(luma), c, 1.08);
    vec2 v = uv - 0.5;
    c *= 1.0 - 0.22 * dot(v, v);
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

/** Adds the two lens passes to the camera; returns them for disposal. */
export function finish(camera: Camera, strength = 1, tiltShift = false) {
  const lang = camera.getEngine().isWebGPU ? ShaderLanguage.WGSL : ShaderLanguage.GLSL;
  const pass = (name: string, horizontal: boolean) => {
    const pp = new PostProcess(name, 'miniLens', {
      camera,
      uniforms: ['dir', 'strength', 'grade'],
      samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
      shaderLanguage: lang,
    });
    pp.onApply = (e) => {
      const h = pp.height || 1, w = pp.width || 1;
      // scale with resolution so the look is the same on hi-dpi screens
      const k = h / 900;
      e.setFloat2('dir', horizontal ? k / w : 0, horizontal ? 0 : k / h);
      e.setFloat('strength', tiltShift ? strength : 0);
      e.setFloat('grade', horizontal ? 0 : 1);
    };
    return pp;
  };
  // The tilt-shift blur is off by default; only the grade and vignette run.
  return tiltShift ? [pass('Lens blur H', true), pass('Lens blur V + grade', false)] : [pass('Grade', false)];
}
