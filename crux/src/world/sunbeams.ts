// Daylight you can see in the air: chalk dust catching the sun behind each window. Every
// window sends a stack of faint sheets along the sun's direction; seen together from any
// side they read as one soft shaft. One mesh per wall, additive, no depth writes.
import { Color3, Mesh, StandardMaterial, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { SUN } from '../engine/sceneSetup';

export interface Opening { a: [number, number]; b: [number, number]; y0: number; y1: number; nx: number; nz: number }
const SHEETS = 18, STEPS = 6;

export class Sunbeams {
  private mat: StandardMaterial;
  private meshes: { m: Mesh; nx: number; nz: number }[] = [];
  constructor(private scene: Scene) {
    const m = this.mat = new StandardMaterial('sunbeams', scene);
    m.disableLighting = true; m.backFaceCulling = false; m.disableDepthWrite = true; m.alphaMode = 1; m.emissiveColor = Color3.Black(); m.fogEnabled = false;
  }
  rebuild(list: Opening[], root: TransformNode) {
    for (const { m } of this.meshes) m.dispose();
    this.meshes = [];
    const sides = new Map<string, Opening[]>();
    for (const o of list) {
      if (-(SUN.x * o.nx + SUN.z * o.nz) < 0.15) continue;
      const k = o.nx + ',' + o.nz;
      sides.set(k, [...(sides.get(k) ?? []), o]);
    }
    for (const l of sides.values()) {
      const p: number[] = [], c: number[] = [], idx: number[] = [];
      for (const o of l) for (let s = 0; s < SHEETS; s++) {
        const t = (s + 0.5) / SHEETS, x = o.a[0] + (o.b[0] - o.a[0]) * t, z = o.a[1] + (o.b[1] - o.a[1]) * t, edge = Math.sin(Math.PI * t);
        // rows run up the window, columns along the ray until it meets the floor
        const rows = [0, 0.15, 0.5, 0.85, 1], base = p.length / 3;
        rows.forEach((q, i) => {
          const y = o.y0 + (o.y1 - o.y0) * q, len = Math.min(9, (y - 0.03) / -SUN.y), soft = [0, 0.8, 1, 0.8, 0][i];
          for (let k = 0; k <= STEPS; k++) {
            const d = (len * k) / STEPS;
            p.push(x + SUN.x * d, y + SUN.y * d, z + SUN.z * d);
            c.push(1, 1, 1, edge * soft * 0.04 * (k ? 1 : 0.15) * Math.pow(1 - (k / STEPS) * 0.92, 1.3));
          }
        });
        for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < STEPS; k++) {
          const A = base + i * (STEPS + 1) + k, B = A + STEPS + 1;
          idx.push(A, B, A + 1, A + 1, B, B + 1);
        }
      }
      const m = new Mesh('sunbeams', this.scene), d = new VertexData();
      d.positions = p; d.colors = c; d.indices = idx; d.applyToMesh(m);
      m.hasVertexAlpha = true; m.material = this.mat; m.isPickable = false; m.parent = root; m.alphaIndex = 50;
      this.meshes.push({ m, nx: l[0].nx, nz: l[0].nz });
    }
  }
  set(c: Color3) { this.mat.emissiveColor.copyFrom(c); }
  cutaway(stands: (nx: number, nz: number) => boolean) {
    const on = this.mat.emissiveColor.r > 0.02;
    for (const { m, nx, nz } of this.meshes) m.setEnabled(on && stands(nx, nz));
  }
}
