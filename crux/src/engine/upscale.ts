// Draw the picture smaller, then bring it up to the screen's own size without the blur.
// This is the edge-adaptive upscaler from AMD FidelityFX Super Resolution 1.0 (EASU), rewritten as a
// plain fragment shader that reads each neighbour once. FSR 1 is Copyright (c) 2021 Advanced Micro
// Devices, Inc., used under the MIT licence:
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
//   associated documentation files (the "Software"), to deal in the Software without restriction,
//   including without limitation the rights to use, copy, modify, merge, publish, distribute,
//   sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is
//   furnished to do so, subject to the following conditions: the above copyright notice and this
//   permission notice shall be included in all copies or substantial portions of the Software.
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
//   NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
//   NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
//   DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT
//   OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import { Constants, PostProcess, ShaderStore, type AbstractEngine, type Camera } from '@babylonjs/core';

// Twelve neighbours round the spot being drawn:   b c
//                                               e f g h
//                                               i j k l
//                                                 n o
// They say which way an edge runs and how sharp it is; the filter is then turned and stretched along it.
ShaderStore.ShadersStore.gymUpscalePixelShader = `
precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
vec3 at(ivec2 p, ivec2 top) { return min(texelFetch(textureSampler, clamp(p, ivec2(0), top), 0).rgb, 1.0); }
float bright(vec3 c) { return c.g + 0.5 * (c.r + c.b); }
void feel(inout vec2 dir, inout float len, float w, float up, float left, float mid, float right, float down) {
  float x = right - left, y = down - up;
  float lx = clamp(abs(x) / max(max(abs(right - mid), abs(mid - left)), 1e-5), 0.0, 1.0), ly = clamp(abs(y) / max(max(abs(down - mid), abs(mid - up)), 1e-5), 0.0, 1.0);
  dir += vec2(x, y) * w; len += (lx * lx + ly * ly) * w;
}
void tap(inout vec4 sum, vec2 off, vec2 dir, vec2 len, float lob, float clp, vec3 c) {
  vec2 v = vec2(dot(off, dir), dot(off, vec2(-dir.y, dir.x))) * len;
  float d = min(dot(v, v), clp), b = 0.4 * d - 1.0, a = lob * d - 1.0;
  float w = (1.5625 * b * b - 0.5625) * a * a;
  sum += vec4(c * w, w);
}
void main() {
  ivec2 size = textureSize(textureSampler, 0), top = size - 1;
  vec2 p = vUV * vec2(size) - 0.5, q = floor(p); ivec2 o0 = ivec2(q); p -= q;
  vec3 b = at(o0 + ivec2(0, -1), top), c = at(o0 + ivec2(1, -1), top);
  vec3 e = at(o0 + ivec2(-1, 0), top), f = at(o0, top), g = at(o0 + ivec2(1, 0), top), h = at(o0 + ivec2(2, 0), top);
  vec3 i = at(o0 + ivec2(-1, 1), top), j = at(o0 + ivec2(0, 1), top), k = at(o0 + ivec2(1, 1), top), l = at(o0 + ivec2(2, 1), top);
  vec3 n = at(o0 + ivec2(0, 2), top), o = at(o0 + ivec2(1, 2), top);
  float bL = bright(b), cL = bright(c), eL = bright(e), fL = bright(f), gL = bright(g), hL = bright(h), iL = bright(i), jL = bright(j), kL = bright(k), lL = bright(l), nL = bright(n), oL = bright(o);
  vec2 dir = vec2(0.0); float len = 0.0;
  feel(dir, len, (1.0 - p.x) * (1.0 - p.y), bL, eL, fL, gL, jL);
  feel(dir, len, p.x * (1.0 - p.y), cL, fL, gL, hL, kL);
  feel(dir, len, (1.0 - p.x) * p.y, fL, iL, jL, kL, nL);
  feel(dir, len, p.x * p.y, gL, jL, kL, lL, oL);
  float r = dot(dir, dir); dir = r < 1.0 / 32768.0 ? vec2(1.0, 0.0) : dir * inversesqrt(r);
  len *= 0.5; len *= len;
  float stretch = 1.0 / max(abs(dir.x), abs(dir.y));
  vec2 len2 = vec2(1.0 + (stretch - 1.0) * len, 1.0 - 0.5 * len);
  float lob = 0.5 - 0.29 * len, clp = 1.0 / lob;
  vec4 s = vec4(0.0);
  tap(s, vec2(0.0, -1.0) - p, dir, len2, lob, clp, b); tap(s, vec2(1.0, -1.0) - p, dir, len2, lob, clp, c);
  tap(s, vec2(-1.0, 1.0) - p, dir, len2, lob, clp, i); tap(s, vec2(0.0, 1.0) - p, dir, len2, lob, clp, j);
  tap(s, vec2(0.0, 0.0) - p, dir, len2, lob, clp, f); tap(s, vec2(-1.0, 0.0) - p, dir, len2, lob, clp, e);
  tap(s, vec2(1.0, 1.0) - p, dir, len2, lob, clp, k); tap(s, vec2(2.0, 1.0) - p, dir, len2, lob, clp, l);
  tap(s, vec2(2.0, 0.0) - p, dir, len2, lob, clp, h); tap(s, vec2(1.0, 0.0) - p, dir, len2, lob, clp, g);
  tap(s, vec2(1.0, 2.0) - p, dir, len2, lob, clp, o); tap(s, vec2(0.0, 2.0) - p, dir, len2, lob, clp, n);
  gl_FragColor = vec4(clamp(s.rgb / s.w, min(min(f, g), min(j, k)), max(max(f, g), max(j, k))), 1.0);
}`;

/** Every pass sizes itself from the engine's idea of the screen. This lets the engine give a smaller answer. */
export class InnerSize {
  k = 1; private whole = false;
  constructor(engine: AbstractEngine) {
    const e = engine as any, w = e.getRenderWidth, h = e.getRenderHeight, part = (n: number, screen: boolean) => (screen && !this.whole && this.k < 1 ? Math.max(1, Math.floor(n * this.k)) : n);
    e.getRenderWidth = (screen = false) => part(w.call(e, screen), screen); e.getRenderHeight = (screen = false) => part(h.call(e, screen), screen);
  }
  /** a pass that works at the screen's full size whatever the others do */
  full(p: PostProcess) {
    const run = p.activate.bind(p);
    p.activate = (...a: Parameters<PostProcess['activate']>) => { this.whole = true; try { return run(...a); } finally { this.whole = false; } };
    return p;
  }
}

/** WebGL 2 only; without it the browser stretches the picture instead. */
export const canUpscale = (engine: AbstractEngine) => !engine.isWebGPU && ((engine as any).webGLVersion ?? 2) >= 2;
export const upscale = (camera: Camera) => new PostProcess('Upscale', 'gymUpscale', { camera, samplingMode: Constants.TEXTURE_NEAREST_SAMPLINGMODE });
