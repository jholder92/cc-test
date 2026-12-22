// Decorative bays follow the lot boundary (including extensions). Matching
// the shell's visibility groups keeps framing out of the camera-facing cut.
import { Color3, Mesh, Scene, Vector3, VertexData, type TransformNode } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';

type Point = [number, number, number];
export class Joinery {
  private pos: number[] = [];
  private norm: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  private col: number[] = [];
  // Rails are parameterised along their grain, even on diagonal braces.
  rail(a: Point, b: Point, width: number, height: number, hex: string) {
    const A = Vector3.FromArray(a),
      B = Vector3.FromArray(b);
    const x = B.subtract(A).normalize();
    const z = Vector3.Cross(x, Math.abs(x.y) > 0.99 ? Vector3.Forward() : Vector3.Up()).normalize();
    const y = Vector3.Cross(z, x);
    const mid = A.add(B).scale(0.5),
      color = Color3.FromHexString(hex).toLinearSpace();
    const axes = [x, y, z],
      lengths = [Vector3.Distance(A, B), height, width];
    for (let i = 0; i < 3; i++)
      for (const side of [-1, 1]) {
        const j = (i + 1) % 3,
          k = (i + 2) % 3;
        const normal = axes[i].scale(side);
        const c = mid.add(normal.scale(lengths[i] / 2));
        const start = this.pos.length / 3;
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          const p = c.add(axes[j].scale((u * lengths[j]) / 2)).add(axes[k].scale((v * lengths[k]) / 2));
          this.pos.push(p.x, p.y, p.z);
          this.norm.push(normal.x, normal.y, normal.z);
          this.uv.push((j === 0 ? u * lengths[j] : v * lengths[k]) / 3, (j === 0 ? v * lengths[k] : u * lengths[j]) / 2);
          const ao = 0.74 + 0.26 * Math.min(1, Math.max(0, p.y / 0.4));
          this.col.push(color.r * ao, color.g * ao, color.b * ao, 1);
        }
        const a = start,
          b = a + 1,
          d = a + 2,
          e = a + 3;
        if (side === 1) this.idx.push(a, d, b, a, e, d);
        else this.idx.push(a, b, d, a, d, e);
      }
  }
  build(name: string, scene: Scene, root: TransformNode, mats: MatLib) {
    const m = new Mesh(name, scene),
      v = new VertexData();
    v.positions = this.pos;
    v.indices = this.idx;
    v.normals = this.norm;
    v.colors = this.col;
    v.uvs = this.uv;
    if (this.idx.length) v.applyToMesh(m);
    m.parent = root;
    m.isPickable = false;
    m.receiveShadows = true;
    m.material = mats.get('joinery');
    return m;
  }
}
