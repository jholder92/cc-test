// Shared moulds, sculpted in Blender (see /blender/holds.py). X/Y lie on the panel and +Z points out
// towards the climber. The rung is plain turned wood, so it is still made here.
import { Mesh, Scene, VertexData } from '@babylonjs/core';
import type { HoldShape } from '../content/walls';
import { MOULDS } from '../climbing/moulds';
import { mould } from './models';

export const buildBean = (scene: Scene) => mould(scene, 'bean');
export type Extra = 'bean' | 'volume_wedge' | 'volume_dome';
export function buildHoldMesh(scene: Scene, shape: HoldShape) {
  if (shape !== 'rung') return mould(scene, shape as Parameters<typeof mould>[1]);
  const p: number[] = [], idx: number[] = [], n: number[] = [], colors: number[] = [], [w, h, d] = MOULDS.rung, S = 24;
  const put = (r: number, a: number) => { let x = r * Math.cos(a); const z = Math.sqrt(1 - r * r); x = Math.sign(x) * Math.abs(x) ** 0.27; p.push(x * w, r * Math.sin(a) * h, r === 1 ? -0.005 : z * d); const t = 1 + Math.max(0, r * Math.sin(a)) * 0.18 - 0.38 * r ** 7; colors.push(t, t, t, 1); };
  put(0, 0);
  for (const [j, r] of [0.3, 0.65, 0.9, 1].entries()) for (let i = 0; i < S; i++) {
    put(r, (i * Math.PI * 2) / S); const a = 1 + j * S + i, b = 1 + j * S + ((i + 1) % S);
    if (!j) idx.push(0, b, a); else idx.push(a - S, b, a, b - S, b, a - S);
  }
  VertexData.ComputeNormals(p, idx, n); const mesh = new Mesh('hold_rung', scene), vd = new VertexData();
  vd.positions = p; vd.normals = n; vd.indices = idx; vd.colors = colors; vd.applyToMesh(mesh); return mesh;
}
