// Decorative bays follow the lot boundary (including extensions). Matching
// the shell's visibility groups keeps framing out of the camera-facing cut.
import { Color3, Mesh, Scene, Vector3, VertexData, type TransformNode } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';

const timber = '#ad7850',
  oak = '#906043',
  iron = '#383b40',
  stone = '#e4d5bc';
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

export function bay(frame: Joinery, roof: Joinery, window: boolean, x: number, z: number, nx: number, nz: number, H: number) {
  const p = (u: number, y: number, d = 0): Point => [x + (nz ? u : 0) - nx * d, y, z + (nx ? u : 0) - nz * d];
  const pos = nz ? x : z;
  frame.rail(p(0, H, -0.12), p(1, H, -0.12), 0.46, 0.21, iron);
  frame.rail(p(0, H - 0.26, 0.04), p(1, H - 0.26, 0.04), 0.19, 0.24, oak);
  if (pos % 4 === 0) {
    frame.rail(p(0.08, 0), p(0.08, H), 0.18, 0.18, oak);
    frame.rail(p(0.08, 0), p(0.08, 0.39), 0.216, 0.213, iron);
  }
  if (H > 9 && pos % 4 !== 0) {
    for (const u of [0.022, 0.5, 0.978]) frame.rail(p(u, H - 3.65, -0.075), p(u, H - 0.8, -0.075), 0.055, 0.056, iron);
    for (const y of [H - 3.65, H - 2.7, H - 1.75, H - 0.8]) frame.rail(p(0, y, -0.075), p(1, y, -0.075), 0.065, 0.06, iron);
    frame.rail(p(0, H - 3.69), p(1, H - 3.69), 0.48, 0.14, stone);
  }
  if (window) {
    // Divided steel sash and brick arch, recessed into a real opening.
    for (const a of [0.02, 0.5, 0.98]) frame.rail(p(a, 1.45, -0.08), p(a, a === 0.5 ? 4.77 : 4.33, -0.08), 0.058, 0.061, iron);
    for (const y of [1.45, 2.35, 3.29, 4.28]) frame.rail(p(0, y, -0.08), p(1, y, -0.08), 0.083, 0.055, iron);
    frame.rail(p(-0.12, 1.43), p(1.12, 1.43), 0.53, 0.105, stone);
    const arch = (i: number, r: number, d: number) =>
      p(0.5 + r * Math.cos((Math.PI * i) / 12), 4.28 + r * Math.sin((Math.PI * i) / 12), d);
    for (let i = 0; i < 12; i++) {
      frame.rail(arch(i, 0.48, -0.08), arch(i + 1, 0.48, -0.08), 0.07, 0.058, iron);
      frame.rail(arch(i, 0.584, 0), arch(i + 1, 0.584, 0), 0.14, 0.186, i % 2 ? '#ad7255' : '#b87b5a');
    }
  }
  const rise = (d: number) => H + 0.53 * d;
  const r = (u: number, d: number, offset = 0) => p(u, rise(d) + offset, d);
  // A strip of exposed roof remains along the far walls in cutaway.
  roof.rail(r(0, -0.34), r(1, -0.34), 0.28, 0.16, iron);
  roof.rail(r(0, 4.12), r(1, 4.12), 0.21, 0.24, timber);
  for (const d of [1.33, 2.7]) roof.rail(r(0, d), r(1, d), 0.068, 0.078, iron);
  roof.rail(r(0, -0.25), r(0, 4.12), 0.073, 0.073, iron);
  if (pos % 4 === 0) {
    roof.rail(r(0.08, -0.33), r(0.08, 4.25), 0.26, 0.25, timber);
    roof.rail(p(0.08, H - 0.26), p(0.08, H - 0.26, 4.23), 0.22, 0.23, oak);
    roof.rail(p(0.08, H - 0.26, 4.04), r(0.08, 4.04), 0.19, 0.19, timber);
    roof.rail(p(0.08, H - 0.26, 1.72), r(0.08, 3.97), 0.163, 0.178, timber);
    roof.rail(p(0.08, H - 0.27, 1.74), r(0.08, 1.74), 0.14, 0.14, timber);
    roof.rail(p(0.08, H - 0.25, 3.94), p(0.08, H - 0.25, 4.16), 0.25, 0.28, iron);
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
    line(a, b, h / 2, -2.5, 5, h, ['#b4785a', '#c08b65', '#af7251', '#c69776'][i % 4]);
    line(a, b, h - 0.02, 0, 0.32, 0.29, stone);
    line(a, b, 0.2, 0, 0.22, 0.37, '#bfb39e');
    for (const y of [1.67, 4.98])
      for (const u of [a + 1.32, a + 3.86]) {
        line(u - 0.71, u + 0.71, y, 0.02, 0.1, 2.12, stone);
        line(u - 0.627, u + 0.627, y, 0.1, 0.084, 1.95, '#495766');
        line(u - 0.8, u + 0.8, y - 1.08, 0.13, 0.22, 0.11, stone);
        line(u - 0.64, u + 0.64, y, 0.155, 0.058, 0.07, stone);
        line(u - 0.031, u + 0.031, y, 0.155, 0.058, 2, stone);
      }
    for (let j = 0; j < 12; j++) line(a, b, h + 0.12 + j * 0.12, -0.21 * j, 0.3, 0.2, '#555961');
    line(a, b, h + 1.5, -2.5, 0.25, 0.2, '#787a79');
    line(a, a + 0.88, h + 1.23, -1.6, 0.52, 1.28, '#955f44');
    line(a - 0.05, a + 0.93, h + 1.88, -1.6, 0.65, 0.13, stone);
    for (const u of [0.18, 0.44, 0.7]) line(a + u - 0.08, a + u + 0.08, h + 2.08, -1.6, 0.17, 0.32, '#994e33');
  }
  return row;
}
