// The open sky: a soft gradient with slow procedural cloud, and the picture that glass,
// paint and polished concrete reflect. The horizon always equals the fog colour, so the
// far streets melt into it.
import { Constants, Effect, Mesh, MeshBuilder, RawCubeTexture, ReflectionProbe, RenderTargetTexture, ShaderMaterial, Vector3, type AbstractMesh, type Color3, type Scene } from '@babylonjs/core';
import { mirror } from './gi';

Effect.ShadersStore.gymSkyVertexShader = `
precision highp float;
attribute vec3 position;
uniform mat4 world, viewProjection;
varying vec3 d;
void main() { d = position; gl_Position = viewProjection * world * vec4(position, 1.0); }`;
Effect.ShadersStore.gymSkyFragmentShader = `
precision highp float;
varying vec3 d;
uniform vec3 top, horizon, glow, sun;
uniform float time, cloud;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 v = normalize(d);
  float up = max(v.y, 0.0);
  vec3 c = mix(horizon, top, pow(up, 0.6));
  float s = max(dot(v, -sun), 0.0);
  c += glow * (0.35 * pow(s, 6.0) + 1.6 * pow(s, 90.0)) * smoothstep(-0.02, 0.12, v.y);
  if (v.y > 0.02) {
    vec2 p = v.xz / (v.y + 0.18) * 1.7 + time * 0.004;
    float f = 0.5 * n(p) + 0.27 * n(p * 2.1 + 7.0) + 0.15 * n(p * 4.3 + 3.0) + 0.08 * n(p * 8.7);
    float a = smoothstep(0.5, 0.78, f) * smoothstep(0.02, 0.3, v.y) * cloud;
    c = mix(c, mix(horizon * 1.12, vec3(1.05) * max(horizon.r, max(horizon.g, horizon.b)) * 1.25 + glow * 0.12, smoothstep(0.5, 0.9, f)), a);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

export class Sky {
  private mat: ShaderMaterial;
  dome: Mesh;
  private probes: ReflectionProbe[] = [];
  readonly mirror = mirror;
  private live = 0;
  private pending = 0;
  constructor(private scene: Scene, private reflections: boolean) {
    this.dome = MeshBuilder.CreateSphere('sky', { diameter: 1000, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
    this.dome.infiniteDistance = true; this.dome.isPickable = false; this.dome.applyFog = false; this.dome.alwaysSelectAsActiveMesh = true;
    const m = this.mat = new ShaderMaterial('gymSky', scene, 'gymSky', { attributes: ['position'], uniforms: ['world', 'viewProjection', 'top', 'horizon', 'glow', 'sun', 'time', 'cloud'] });
    m.backFaceCulling = false; m.disableDepthWrite = true;
    this.dome.material = m;
    let t = 0;
    scene.onBeforeRenderObservable.add(() => { t += scene.getEngine().getDeltaTime() / 1000; m.setFloat('time', t); });
    if (reflections) {
      const px = new Uint8Array([128, 128, 128, 255]);
      mirror.blank = new RawCubeTexture(scene, [px, px, px, px, px, px], 1, Constants.TEXTUREFORMAT_RGBA, Constants.TEXTURETYPE_UNSIGNED_BYTE, false);
    }
  }
  set(top: Color3, horizon: Color3, glow: Color3, sun: Vector3, cloud: number) {
    this.mat.setColor3('top', top); this.mat.setColor3('horizon', horizon); this.mat.setColor3('glow', glow); this.mat.setVector3('sun', sun); this.mat.setFloat('cloud', cloud);
  }
  /**
   * Take a fresh picture of the gym for shiny surfaces. Two cubes are used in turn, so the
   * old picture stays up until the new one is complete.
   */
  capture(size: number, pos: number[], min: number[], max: number[], meshes: () => AbstractMesh[]) {
    if (!this.reflections || this.pending) return;
    const i = 1 - this.live;
    this.probes[i]?.dispose();
    const p = this.probes[i] = new ReflectionProbe('mirror' + i, size, this.scene, true, true, true);
    p.position.set(pos[0], pos[1], pos[2]);
    p.renderList!.push(this.dome, ...meshes());
    const tex = p.cubeTexture;
    tex.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    this.pending = 1;
    tex.onBeforeRenderObservable.add(() => { mirror.on = false; });
    tex.onAfterRenderObservable.add(() => { mirror.on = !!mirror.tex; });
    tex.onAfterUnbindObservable.add(() => {
      if (!this.pending) return;
      this.pending = 0; this.live = i;
      this.scene.onAfterRenderObservable.addOnce(() => {
        this.scene.customRenderTargets = this.scene.customRenderTargets.filter((q) => q !== tex);
        mirror.tex = tex; mirror.on = true; mirror.pos = pos; mirror.min = min; mirror.max = max;
      });
    });
    this.scene.customRenderTargets.push(tex);
  }
}
