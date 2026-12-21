// Decorative bays follow the lot boundary (including extensions). Matching
// the shell's visibility groups keeps framing out of the camera-facing cut.
import { Color3, Mesh, Scene, Vector3, VertexData, type TransformNode } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';

const stone = '#efe9de';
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

// A run of stock-brick terraces outside the buildable lot, batched per street.
export function terrace(x: number, z: number, nx: number, nz: number, count: number) {
  const row = new Joinery();
  const p = (u: number, y: number, d = 0): Point => [x + (nz ? u : 0) + nx * d, y, z + (nx ? u : 0) + nz * d];
  const line = (a: number, b: number, y: number, d: number, w: number, h: number, c: string) =>
    row.rail(p(a, y, d), p(b, y, d), w, h, c);
  for (let i = 0; i < count; i++) {
    const a = i * 5.4,
      b = a + 5.4,
      h = 7.1 + (i % 5 === 1 ? 0.25 : 0);
    line(a, b, h / 2, -2.5, 5, h, ['#cb8f6b', '#c78865', '#d09672', '#c38462'][i % 4]);
    line(a, b, h - 0.02, 0, 0.32, 0.29, stone);
    line(a, b, 0.2, 0, 0.22, 0.37, '#bfb39e');
    for (const y of [1.67, 4.98])
      for (const u of [a + 1.32, a + 3.86]) {
        line(u - 0.71, u + 0.71, y, 0.02, 0.1, 2.12, stone);
        line(u - 0.627, u + 0.627, y, 0.1, 0.084, 1.95, '#76828b');
        line(u - 0.8, u + 0.8, y - 1.08, 0.13, 0.22, 0.11, stone);
        line(u - 0.64, u + 0.64, y, 0.155, 0.058, 0.07, stone);
        line(u - 0.031, u + 0.031, y, 0.155, 0.058, 2, stone);
      }
    for (let j = 0; j < 12; j++) line(a, b, h + 0.12 + j * 0.12, -0.21 * j, 0.3, 0.2, '#7d838a');
    line(a, b, h + 1.5, -2.5, 0.25, 0.2, '#787a79');
    line(a, a + 0.88, h + 1.23, -1.6, 0.52, 1.28, '#c07f5c');
    line(a - 0.05, a + 0.93, h + 1.88, -1.6, 0.65, 0.13, stone);
    for (const u of [0.18, 0.44, 0.7]) line(a + u - 0.08, a + u + 0.08, h + 2.08, -1.6, 0.17, 0.32, '#c4744f');
  }
  return row;
}
