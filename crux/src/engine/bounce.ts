import { Constants, Effect, Matrix, PostProcess, RawTexture, type Camera, type Scene } from '@babylonjs/core';

// Two things a baked light volume can't give, worked out per pixel from the depth and normal
// pictures already drawn for ambient occlusion:
//   1. lamp shadows: everybody and everything throws a soft shadow away from the nearest
//      ceiling light, tight at the feet and softer further off
//   2. reflections: sealed concrete, oiled boards, tiles and wet tarmac pick up the walls, the
//      people and the lamps above them, stronger the lower you look across the floor
// Both are traced at half size with a little noise, smoothed without crossing edges, and laid
// over the full-size picture before tone mapping.

/** What the pass needs to know about the gym, kept up to date by the view and the scene rig. */
export const room = {
  /** lamp grid: first lamp x, z and spacing x, z */
  grid: [0, 0, 5, 5], count: [1, 1], lampY: 5.4,
  /** inside of the building: x0, z0, x1, z1 */
  box: [0, 0, 1, 1],
  /** how much of the light indoors comes from the lamps, 0..1, and their colour */
  lamps: 0.4, colour: [1, 0.83, 0.6],
  /** standing water outside, 0..1 */
  wet: 0,
  gloss: null as RawTexture | null, lot: [1, 1],
};
/** The floor's shine map belongs to the gym that made it. */
export function forgetGloss() { room.gloss?.dispose(); room.gloss = null; room.lot = [1, 1]; }
export function setGloss(scene: Scene, w: number, h: number, f: (x: number, z: number) => number) {
  const d = new Uint8Array(w * h * 4); for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) d[(z * w + x) * 4] = Math.round(255 * f(x, z));
  room.gloss?.dispose(); room.gloss = RawTexture.CreateRGBATexture(d, w, h, scene, false, false, Constants.TEXTURE_NEAREST_SAMPLINGMODE); room.lot = [w, h];
}

const COMMON = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D depthMap;
uniform sampler2D normalMap;
uniform mat4 eye;      // view to world
uniform vec2 lens;     // half-width and half-height of the view at 1 m
uniform vec4 grid; uniform vec3 lampN; // spacing and count of the lamps, and their height
uniform vec4 box; uniform vec4 mood; // lamps, wet, -, -
vec3 viewAt(vec2 uv) { float z = textureLod(depthMap, uv, 0.0).r; return vec3((uv * 2.0 - 1.0) * lens, 1.0) * z; }
vec2 screen(vec3 v) { return v.xy / (v.z * lens) * 0.5 + 0.5; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float inside(vec3 w) { vec2 a = min(w.xz - box.xy, box.zw - w.xz); return smoothstep(-0.1, 0.15, min(a.x, a.y)); }
vec2 lampNear(vec2 p) { return grid.xy + clamp(floor((p - grid.xy) / grid.zw + 0.5), vec2(0.0), lampN.xy - 1.0) * grid.zw; }
`;
Effect.ShadersStore.gymLampFragmentShader = COMMON + `
void main() {
  vec3 P = viewAt(vUV); float vis = 1.0;
  if (P.z > 0.1 && P.z < 160.0) {
    vec3 N = normalize(textureLod(normalMap, vUV, 0.0).rgb), W = (eye * vec4(P, 1.0)).xyz;
    float n1 = ign(gl_FragCoord.xy), n2 = ign(gl_FragCoord.yx + 37.0), in0 = inside(W);
    if (in0 > 0.0 && W.y < lampN.z - 0.6) {
      // a pixel between two lamps is shared between them
      vec2 L2 = lampNear(W.xz + (vec2(n1, n2) - 0.5) * grid.zw * 0.35);
      vec3 L = vec3(L2.x, lampN.z, L2.y) + vec3(n2 - 0.5, 0.0, n1 - 0.5) * 0.9;
      // lamps further off than a stride still light from fairly high up
      vec3 D = L - W; float dl = length(D.xz); D.xz *= clamp(1.7 * dl + 0.9, 0.0, 4.2) / max(0.01, dl); D = normalize(D);
      vec3 Dv = normalize(transpose(mat3(eye)) * D);
      if (dot(N, Dv) > 0.05) {
        vec3 S = P + N * (0.02 + P.z * 0.0012); float reach = 2.3;
        for (int i = 0; i < 18; i++) {
          float k = (float(i) + n1) / 18.0, t = 0.03 + reach * k * k; vec3 q = S + Dv * t; vec2 uv = screen(q);
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
          float z = textureLod(depthMap, uv, 0.0).r, d = q.z - z;
          if (d > 0.012 + P.z * 0.0008 && d < 0.5 && z > 0.1) { vis = smoothstep(0.5, 1.1, k); break; }
        }
      }
      vis = mix(1.0, vis, in0);
    }
  }
  gl_FragColor = vec4(vis, vis, vis, 1.0);
}`;
Effect.ShadersStore.gymMirrorFragmentShader = COMMON + `
uniform sampler2D glossMap; uniform vec2 lot; uniform mat4 proj;
void main() {
  gl_FragColor = vec4(0.0);
  vec3 P = viewAt(vUV); if (P.z < 0.1 || P.z > 140.0) return;
  vec3 W = (eye * vec4(P, 1.0)).xyz; mat3 V = transpose(mat3(eye));
  if (W.y > 0.05 || W.y < -0.3 || dot(normalize(textureLod(normalMap, vUV, 0.0).rgb), V * vec3(0.0, 1.0, 0.0)) < 0.94) return;
  float in0 = inside(W), g = in0 > 0.5 ? textureLod(glossMap, W.xz / lot, 0.0).r : mood.y; if (g < 0.02) return;
  float n1 = ign(gl_FragCoord.xy), n2 = ign(gl_FragCoord.yx + 71.0);
  // a floor is never quite flat: reflections stretch and soften as they climb away from it
  float r = in0 > 0.5 ? 0.05 : 0.03, a = n2 * 6.2832; vec3 N = normalize(vec3(cos(a) * r * n1, 1.0, sin(a) * r * n1));
  vec3 E = normalize(W - eye[3].xyz), R = reflect(E, N), Rv = V * R, S = P + V * vec3(0.0, 0.015, 0.0);
  float t = 0.05, step0 = 0.06, last = 0.0; float hit = 0.0; vec2 uv = vUV;
  for (int i = 0; i < 30; i++) {
    vec3 q = S + Rv * t; if (q.z < 0.1) break; uv = screen(q);
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break;
    float z = textureLod(depthMap, uv, 0.0).r, d = q.z - z;
    if (z > 0.1 && d > 0.0 && d < 0.35 + step0 * 1.6) {
      float lo = last, hi = t; for (int j = 0; j < 5; j++) { float m = 0.5 * (lo + hi); vec3 k = S + Rv * m; vec2 u = screen(k); if (k.z > textureLod(depthMap, u, 0.0).r) { hi = m; uv = u; } else lo = m; }
      hit = 1.0; t = hi; break;
    }
    last = t; step0 *= 1.17; t += step0 * (0.75 + 0.5 * n1);
  }
  if (hit > 0.0) {
    vec2 e = smoothstep(vec2(0.0), vec2(0.1), min(uv, 1.0 - uv)); float f = e.x * e.y * (1.0 - smoothstep(5.0, 12.0, t));
    gl_FragColor = vec4(min(textureLod(textureSampler, uv, 0.0).rgb, vec3(3.0)) * f, f);
  }
}`;
Effect.ShadersStore.gymSmoothFragmentShader = `
precision highp float;
varying vec2 vUV; uniform sampler2D textureSampler; uniform sampler2D depthMap; uniform vec2 dir;
void main() {
  float z = textureLod(depthMap, vUV, 0.0).r, w = 0.0; vec4 s = vec4(0.0);
  for (int i = -4; i <= 4; i++) {
    vec2 uv = vUV + dir * float(i); float q = textureLod(depthMap, uv, 0.0).r;
    float k = exp(-float(i * i) * 0.09) / (0.02 + abs(q - z) / max(0.2, z) * 9.0); s += textureLod(textureSampler, uv, 0.0) * k; w += k;
  }
  gl_FragColor = s / w;
}`;
Effect.ShadersStore.gymLayFragmentShader = COMMON + `
uniform sampler2D sceneMap; uniform sampler2D glossMap; uniform vec2 lot; uniform vec3 colour; uniform float mode; uniform vec2 dir;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec4 c = textureLod(sceneMap, vUV, 0.0), k = vec4(0.0);
  // up to full size, taking only from small pixels at the same distance
  float z0 = textureLod(depthMap, vUV, 0.0).r, kw = 0.0;
  for (int i = 0; i < 4; i++) { vec2 uv = vUV + (vec2(float(i & 1), float(i >> 1)) - 0.5) * dir; float w = 1.0 / (0.004 + abs(textureLod(depthMap, uv, 0.0).r - z0) / max(0.2, z0)); k += textureLod(textureSampler, uv, 0.0) * w; kw += w; }
  k /= kw;
  if (mode < 0.5) { c.rgb *= mix(vec3(1.0), mix(vec3(0.34, 0.37, 0.43), vec3(1.0), k.r), mood.x); gl_FragColor = c; return; }
  vec3 P = viewAt(vUV); gl_FragColor = c; if (P.z < 0.1 || P.z > 140.0) return;
  vec3 W = (eye * vec4(P, 1.0)).xyz, U = transpose(mat3(eye)) * vec3(0.0, 1.0, 0.0);
  float up = dot(normalize(textureLod(normalMap, vUV, 0.0).rgb), U); if (W.y > 0.05 || W.y < -0.3 || up < 0.94) return;
  float in0 = inside(W), g = in0 > 0.5 ? textureLod(glossMap, W.xz / lot, 0.0).r : mood.y; if (g < 0.02) return;
  vec3 E = normalize(W - eye[3].xyz); float nv = clamp(-E.y, 0.0, 1.0);
  // worn paths and puddles
  float worn = in0 > 0.5 ? 0.62 + 0.55 * noise(W.xz * 0.55 + 7.0) - 0.22 * noise(W.xz * 3.1) : smoothstep(0.42, 0.66, noise(W.xz * 0.42 + 5.0)) * 1.4;
  float f = clamp(g * worn * (0.13 + 0.95 * pow(1.0 - nv, 2.3)), 0.0, 0.8);
  c.rgb = c.rgb * (1.0 - f * k.a) + k.rgb * f;
  // the lamps themselves, as long soft gleams
  if (in0 > 0.5) {
    vec3 R = vec3(E.x, -E.y, E.z), H = W + R * ((lampN.z - W.y) / max(0.05, R.y)); vec2 d = H.xz - lampNear(H.xz), a = normalize(R.xz + 1e-4), q = vec2(dot(d, a), dot(d, vec2(-a.y, a.x)));
    float s = exp(-q.x * q.x * 0.35 - q.y * q.y * 1.5) + 0.35 * exp(-dot(q, q) * 0.16);
    c.rgb += colour * s * f * (1.0 - k.a) * mood.z * smoothstep(0.75, 0.3, nv);
  }
  gl_FragColor = c;
}`;

/** Add the passes to a camera. Call after ambient occlusion and before tone mapping. */
export function bounceLight(scene: Scene, camera: Camera, high: boolean) {
  const g = scene.enableGeometryBufferRenderer(); if (!g) return [];
  const engine = scene.getEngine(), half = Constants.TEXTURETYPE_HALF_FLOAT, inv = new Matrix(), out: PostProcess[] = [];
  const U = ['eye', 'lens', 'grid', 'lampN', 'box', 'mood', 'proj', 'lot', 'colour', 'mode', 'dir'], T = ['depthMap', 'normalMap', 'glossMap', 'sceneMap'];
  const pp = (name: string, frag: string, ratio: number, bind: (e: Effect, p: PostProcess) => void) => {
    const p = new PostProcess(name, frag, { uniforms: U, samplers: T, size: ratio, camera, samplingMode: Constants.TEXTURE_BILINEAR_SAMPLINGMODE, engine, textureType: half });
    p.onApply = (e) => {
      const tx = g.getGBuffer().textures; e.setTexture('depthMap', tx[0]); e.setTexture('normalMap', tx[1]);
      const m = camera.getProjectionMatrix().m; camera.getViewMatrix().invertToRef(inv);
      e.setMatrix('eye', inv); e.setFloat2('lens', 1 / m[0], 1 / m[5]);
      e.setFloat4('grid', room.grid[0], room.grid[1], room.grid[2], room.grid[3]); e.setFloat3('lampN', room.count[0], room.count[1], room.lampY);
      e.setFloat4('box', room.box[0], room.box[1], room.box[2], room.box[3]); e.setFloat4('mood', Math.min(0.85, 0.3 + 0.6 * room.lamps), room.wet, 1.3 * room.lamps ** 3, 0);
      e.setFloat3('colour', room.colour[0], room.colour[1], room.colour[2]); e.setFloat2('lot', room.lot[0], room.lot[1]); if (room.gloss) e.setTexture('glossMap', room.gloss);
      bind(e, p);
    };
    out.push(p); return p;
  };
  const size = high ? 0.5 : 0.4;
  const pass = (mode: number, trace: string) => {
    const keep = pp('gym keep' + mode, 'pass', 1, () => {});
    pp('gym trace' + mode, trace, size, () => {});
    for (const v of [0, 1]) pp(`gym smooth${mode}${v}`, 'gymSmooth', size, (e, p) => e.setFloat2('dir', v ? 0 : 1 / Math.max(1, p.width), v ? 1 / Math.max(1, p.height) : 0));
    pp('gym lay' + mode, 'gymLay', size, (e, p) => { e.setFloat('mode', mode); e.setFloat2('dir', 1 / Math.max(1, p.width), 1 / Math.max(1, p.height)); e.setTextureFromPostProcess('sceneMap', keep); });
  };
  pass(0, 'gymLamp'); pass(1, 'gymMirror');
  return out;
}
