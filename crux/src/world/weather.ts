// Rain and snow over the streets. One mesh of thin quads whose vertices fall and wrap round in
// the shader, so the whole sky costs a single draw and nothing on the CPU. Nothing falls inside
// the building outline, because from up here you're looking in through the roof.
import { Color3, Constants, Effect, Mesh, ShaderMaterial, Vector4, VertexData, type Scene } from '@babylonjs/core';
import { RNG } from '../util/math';

Effect.ShadersStore.gymFallVertexShader = `
precision highp float;
attribute vec3 position; attribute vec4 color; attribute vec2 uv;
uniform mat4 viewProjection; uniform vec3 eye; uniform float time, snow, top; uniform vec4 inside;
varying vec2 q; varying float fade;
void main() {
  // color: x speed, y sway, z phase, w size
  float v = mix(15.0 + 6.0 * color.x, 1.3 + 0.8 * color.x, snow);
  float y = top * fract(color.z - time * v / top);
  vec3 p = vec3(position.x, y, position.z);
  p.x += mix((top - y) * 0.1, sin(time * (0.5 + color.y) + color.z * 40.0) * 0.7, snow);
  vec3 f = normalize(eye - p), right = normalize(cross(vec3(0.0, 1.0, 0.0), f)), up = mix(normalize(vec3(-0.1, 1.0, 0.0)), cross(f, right), snow);
  float d = distance(eye, p), w = mix(0.009 + d * 0.00022, 0.028 + 0.03 * color.w + d * 0.0003, snow), h = mix(0.3 + 0.35 * color.w, w, snow);
  p += right * uv.x * w + up * uv.y * h;
  q = uv; fade = smoothstep(0.0, 0.6, y) * smoothstep(top, top - 2.5, y) * smoothstep(5.0, 12.0, d);
  // nothing drifts across the view into the building, or right in front of the lens
  vec2 at = eye.xz + (p.xz - eye.xz) * (eye.y / max(0.5, eye.y - p.y)), in2 = min(at - inside.xy, inside.zw - at);
  if (eye.y > p.y) fade *= 1.0 - smoothstep(-1.0, 0.6, min(in2.x, in2.y));
  gl_Position = viewProjection * vec4(p, 1.0);
}`;
Effect.ShadersStore.gymFallFragmentShader = `
precision highp float;
varying vec2 q; varying float fade; uniform float snow, level; uniform vec3 tint;
void main() {
  float a = mix((1.0 - abs(q.x)) * (1.0 - q.y * q.y) * 0.3, smoothstep(1.0, 0.45, length(q)) * 0.85, snow);
  gl_FragColor = vec4(tint, a * fade * level);
}`;

export class Falling {
  private mesh: Mesh | null = null; private mat: ShaderMaterial; private key = ''; private t = 0; private level = 0; private kind = 0;
  constructor(private scene: Scene) {
    const m = this.mat = new ShaderMaterial('falling', scene, 'gymFall', { attributes: ['position', 'color', 'uv'], uniforms: ['viewProjection', 'eye', 'time', 'snow', 'top', 'level', 'tint', 'inside'], needAlphaBlending: true });
    m.backFaceCulling = false; m.disableDepthWrite = true; m.alphaMode = Constants.ALPHA_COMBINE; m.setFloat('top', 13);
  }
  /** Scatter drops round the building at x0..x1, z0..z1. */
  private lay(b: { x0: number; x1: number; z0: number; z1: number }) {
    const key = `${b.x0}|${b.x1}|${b.z0}|${b.z1}`; if (key === this.key) return; this.key = key; this.mesh?.dispose();
    const rng = new RNG(77), R = 26, p: number[] = [], c: number[] = [], uv: number[] = [], idx: number[] = [], n = 5200;
    for (let i = 0; i < n; i++) {
      let x = 0, z = 0; do { x = rng.range(b.x0 - R, b.x1 + R); z = rng.range(b.z0 - R, b.z1 + R); } while (x > b.x0 - 1.6 && x < b.x1 + 1.6 && z > b.z0 - 1.6 && z < b.z1 + 1.6);
      const v = [rng.next(), rng.next(), rng.next(), rng.next()], o = i * 4;
      for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(x, 0, z); c.push(...v); uv.push(u, w); }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const m = this.mesh = new Mesh('falling', this.scene), d = new VertexData(); d.positions = p; d.colors = c; d.uvs = uv; d.indices = idx; d.applyToMesh(m);
    m.material = this.mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.receiveShadows = false; m.applyFog = false; m.alphaIndex = 60;
  }
  /** wet: how hard it's coming down, 0..1 */
  step(dt: number, wet: number, snow: boolean, night: number, box: { x0: number; x1: number; z0: number; z1: number }) {
    this.level += Math.max(-dt * 0.5, Math.min(dt * 0.5, wet - this.level));
    if (this.level > 0.01) this.lay(box); if (wet) this.kind = snow ? 1 : 0;
    if (!this.mesh) return;
    this.mesh.setEnabled(this.level > 0.01); if (this.level <= 0.01) return;
    this.t += dt; const m = this.mat, e = this.scene.activeCamera!, k = 1 - night * 0.6;
    m.setFloat('time', this.t); m.setFloat('snow', this.kind); m.setFloat('level', this.level); m.setVector3('eye', e.globalPosition); m.setVector4('inside', new Vector4(box.x0, box.z0, box.x1, box.z1));
    m.setColor3('tint', new Color3(0.86 * k, 0.92 * k, k));
  }
}
