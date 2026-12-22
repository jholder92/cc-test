// Leaves as real geometry: thousands of small folded blades around a dark core, lit as one
// soft volume. They stay crisp at any zoom, need no sorting and share one draw per kind.
import { finishOf } from '../engine/gi';
import { MaterialPluginBase, Mesh, PBRMaterial, VertexData, type Material, type Scene, type UniformBuffer } from '@babylonjs/core';
import { hash2 } from '../util/math';

type V = [number, number, number];
class Leafy {
  p: number[] = []; n: number[] = []; c: number[] = []; i: number[] = []; private k = 0;
  constructor(private seed: number) {}
  r() { return hash2(this.k++, this.seed); }
  leaf(at: V, dir: V, size: number, col: V) {
    // two triangles folded along the midrib, facing roughly outward
    const a = this.r() * 6.283, t: V = [Math.cos(a), (this.r() - 0.5) * 1.3, Math.sin(a)];
    const cr = (u: V, v: V): V => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const nz = (u: V): V => { const l = Math.hypot(...u) || 1; return [u[0] / l, u[1] / l, u[2] / l]; };
    const s = nz(cr(dir, t)), f = nz(cr(s, dir)), w = size * 0.42, b = this.p.length / 3;
    const pt = (x: number, y: number, z: number) => this.p.push(at[0] + f[0] * x + s[0] * y + dir[0] * z, at[1] + f[1] * x + s[1] * y + dir[1] * z, at[2] + f[2] * x + s[2] * y + dir[2] * z);
    pt(-size * 0.5, 0, 0); pt(0, -w, size * 0.14); pt(size * 0.5, 0, -size * 0.05); pt(0, w, size * 0.14);
    const N = nz([dir[0], dir[1] + 0.35, dir[2]]);
    for (let q = 0; q < 4; q++) { const g = q === 1 ? 0.88 : q === 3 ? 1.08 : 1; this.n.push(...N); this.c.push(col[0] * g, col[1] * g, col[2] * g, 1); }
    this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  /** Dark lumpy core that stops daylight showing through. */
  core(x: number, y: number, z: number, rx: number, ry: number, rz: number, col: V, rings = 6, segs = 9) {
    const b = this.p.length / 3;
    for (let j = 0; j <= rings; j++) for (let k = 0; k < segs; k++) {
      const a = (j / rings) * Math.PI, o = (k / segs) * 6.283, d: V = [Math.sin(a) * Math.cos(o), Math.cos(a), Math.sin(a) * Math.sin(o)];
      this.p.push(x + d[0] * rx, y + d[1] * ry, z + d[2] * rz); this.n.push(...d); const g = 0.55 + 0.45 * (d[1] * 0.5 + 0.5); this.c.push(col[0] * g, col[1] * g, col[2] * g, 1);
      if (j < rings) { const k1 = (k + 1) % segs, A = b + j * segs; this.i.push(A + k, A + k1, A + segs + k, A + k1, A + segs + k1, A + segs + k); }
    }
  }
  limb(a: V, b: V, r0: number, r1: number, col: V) {
    const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), u: V = Math.abs(d[1]) / l > 0.95 ? [1, 0, 0] : [0, 1, 0];
    const x: V = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], xl = Math.hypot(...x); x[0] /= xl; x[1] /= xl; x[2] /= xl;
    const y: V = [(d[1] * x[2] - d[2] * x[1]) / l, (d[2] * x[0] - d[0] * x[2]) / l, (d[0] * x[1] - d[1] * x[0]) / l], k = this.p.length / 3, S = 7;
    for (let j = 0; j < 2; j++) for (let q = 0; q < S; q++) {
      const o = (q / S) * 6.283, n: V = [x[0] * Math.cos(o) + y[0] * Math.sin(o), x[1] * Math.cos(o) + y[1] * Math.sin(o), x[2] * Math.cos(o) + y[2] * Math.sin(o)], P = j ? b : a, R = j ? r1 : r0, g = 0.85 + 0.3 * hash2(q, 5);
      this.p.push(P[0] + n[0] * R, P[1] + n[1] * R, P[2] + n[2] * R); this.n.push(...n); this.c.push(col[0] * g, col[1] * g, col[2] * g, 1);
      if (!j) { const q1 = (q + 1) % S; this.i.push(k + q, k + S + q, k + q1, k + q1, k + S + q, k + S + q1); }
    }
  }
  build(name: string, scene: Scene, mat: PBRMaterial) {
    const m = new Mesh(name, scene), d = new VertexData();
    d.positions = this.p; d.normals = this.n; d.colors = this.c; d.indices = this.i; d.applyToMesh(m);
    m.material = mat; m.isPickable = false; m.receiveShadows = true; m.setEnabled(false);
    return m;
  }
}

/** A slow breeze: tops move more than trunks, neighbours out of step. */
class Breeze extends MaterialPluginBase {
  static time = 0;
  constructor(m: Material) { super(m, 'Breeze', 120, { BREEZE: true }); this._enable(true); }
  override getClassName() { return 'Breeze'; }
  override prepareDefines(d: any) { d.BREEZE = true; }
  override getUniforms() { return { ubo: [{ name: 'breeze', size: 1, type: 'float' }], vertex: 'uniform float breeze;' }; }
  override bindForSubMesh(u: UniformBuffer) { u.updateFloat('breeze', Breeze.time); }
  override getCustomCode(t: string): Record<string, string> | null {
    return t !== 'vertex' ? null : {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
float bzK = max(0.0, positionUpdated.y - 0.4) * 0.012;
worldPos.xz += bzK * vec2(sin(breeze * 1.1 + worldPos.x * 0.35 + worldPos.z * 0.2), cos(breeze * 0.9 + worldPos.z * 0.4));
worldPos.xyz += 0.012 * step(0.6, positionUpdated.y) * sin(breeze * 2.7 + positionUpdated.yzx * 9.0);`,
    };
  }
}

export class Foliage {
  private mat: PBRMaterial;
  trees: Mesh[]; far: Mesh; hedge: Mesh; shrub: Mesh;
  constructor(scene: Scene) {
    const m = this.mat = new PBRMaterial('foliage leaf', scene); m.roughness = 0.62; m.metallic = 0; m.backFaceCulling = false; m.twoSidedLighting = false; finishOf(m, { snow: 0.78 });
    new Breeze(m);
    scene.onBeforeRenderObservable.add(() => { Breeze.time = (Breeze.time + scene.getEngine().getDeltaTime() / 1000) % 1000; });
    const G: V[] = [[0.17, 0.33, 0.055], [0.23, 0.36, 0.05], [0.12, 0.27, 0.065]];
    this.trees = G.map((g, i) => this.tree(scene, 'tree' + i, 11 + i, g, 950, 0.33));
    this.far = this.tree(scene, 'far tree', 29, [0.15, 0.27, 0.07], 480, 0.44);
    this.hedge = this.block(scene, 'hedge', 1.25, 0.95, 0.5, 210, [0.1, 0.22, 0.05]);
    this.shrub = this.block(scene, 'shrub', 0.8, 0.7, 0.8, 190, [0.16, 0.28, 0.07]);
  }
  private tree(scene: Scene, name: string, seed: number, g: V, leaves: number, size: number) {
    const t = new Leafy(seed), bark: V = [0.17, 0.12, 0.085];
    t.limb([0, 0, 0], [0.04, 1.2, 0.02], 0.2, 0.14, bark); t.limb([0.04, 1.15, 0.02], [0.02, 2.5, 0], 0.14, 0.11, bark);
    const lobes: number[][] = [[0, 4.35, 0, 1.45]];
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + t.r() * 0.6, r = 0.95 + t.r() * 0.45; lobes.push([Math.cos(a) * r, 3.25 + (i % 2) * 0.75 + t.r() * 0.3, Math.sin(a) * r, 0.92 + t.r() * 0.32]); }
    for (const [x, y, z, r] of lobes) { t.limb([0.02, 2.35, 0], [x * 0.8, y - 0.2, z * 0.8], 0.075, 0.03, bark); t.core(x, y, z, r * 0.8, r * 0.74, r * 0.8, [g[0] * 0.34, g[1] * 0.36, g[2] * 0.4]); }
    let area = 0; for (const l of lobes) area += l[3] ** 2;
    for (const [x, y, z, r] of lobes) for (let k = 0, n = Math.round((leaves * r * r) / area); k < n; k++) {
      const v = 1 - 2 * ((k + 0.5) / n), a = k * 2.39996, s = Math.sqrt(1 - v * v), d: V = [Math.cos(a) * s, v, Math.sin(a) * s], q = r * (0.82 + 0.24 * t.r());
      const p: V = [x + d[0] * q, y + d[1] * q * 0.92, z + d[2] * q];
      // hidden inside a neighbouring lobe
      if (lobes.some((l) => l[3] !== r && Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) < l[3] * 0.72)) continue;
      const lit = 0.62 + 0.5 * Math.max(0, Math.min(1, (p[1] - 2.4) / 3.2)) + (t.r() - 0.5) * 0.34, warm = t.r() > 0.86 ? 1.25 : 1;
      t.leaf(p, d, size * (0.75 + 0.5 * t.r()), [g[0] * lit * warm, g[1] * lit, g[2] * lit]);
    }
    return t.build(name, scene, this.mat);
  }
  private block(scene: Scene, name: string, w: number, h: number, d: number, leaves: number, g: V) {
    const t = new Leafy(w * 100 + h * 10);
    t.core(0, h * 0.45, 0, w * 0.52, h * 0.47, d * 0.47, [g[0] * 0.35, g[1] * 0.38, g[2] * 0.4], 5, 8);
    for (let k = 0; k < leaves; k++) {
      const f = t.r(), a = (t.r() - 0.5) * w, b = t.r() * h, c = (t.r() - 0.5) * d;
      const [p, n]: [V, V] = f < 0.36 ? [[a, h, c], [0, 1, 0]] : f < 0.62 ? [[a, b, d / 2], [0, 0.2, 1]] : f < 0.88 ? [[a, b, -d / 2], [0, 0.2, -1]] : f < 0.94 ? [[w / 2, b, c], [1, 0.2, 0]] : [[-w / 2, b, c], [-1, 0.2, 0]];
      const lit = 0.55 + 0.55 * (p[1] / h) + (t.r() - 0.5) * 0.35;
      t.leaf([p[0], p[1] + (t.r() - 0.5) * 0.07, p[2]], n, 0.16 + 0.08 * t.r(), [g[0] * lit, g[1] * lit, g[2] * lit]);
    }
    return t.build(name, scene, this.mat);
  }
}
