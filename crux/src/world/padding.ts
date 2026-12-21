import { Contact } from '../engine/contact';
import { Mesh, MeshBuilder, TransformNode, Vector3, VertexData, type ShadowGenerator } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import { wallLocalToWorld, wallNormal, wallPoint, type WallFrame } from '../climbing/wallFrame';
import { rotYaw } from '../climbing/wallGeometry';
import { hash2 } from '../util/math';

type Point = [number, number];
// Extrude a convex outline in local XY. Separate perimeter rings describe
// the binding, recessed skirt and soft turnover onto the top fabric.
class Cushion {
  p: number[] = [];
  uv: number[] = [];
  c: number[] = [];
  i: number[] = [];
  add(poly: Point[], h: number, r: number, u = 0, v = 0, wall = false) {
    const n = poly.length,
      start = this.p.length / 3;
    const rings = [
      [0, r, 0.44],
      [0.012, r * 0.24, 0.63],
      [r, 0, 0.78],
      [h - r, 0, 0.85],
      [h - r * 0.3, r * 0.28, 0.93],
      [h, r, 0.96],
      [h, r * 1.36, 1],
      [h, r * 1.53, 0.95],
      [h, r * 1.75, 1],
      [h, r * 2, 1],
    ];
    const perp = (a: Point, b: Point) => new Vector3(a[1] - b[1], b[0] - a[0], 0).normalize();
    for (const [j, [z, inset, shade]] of rings.entries()) {
      for (let k = 0; k < n; k++) {
        const a = poly[k],
          left = perp(poly[(k + n - 1) % n], a),
          right = perp(a, poly[(k + 1) % n]);
        // Limit mitres on the truncated corners so cap triangles never fold.
        const d = left.add(right).scale(inset / (1 + Vector3.Dot(left, right)));
        const x = a[0] + d.x,
          y = a[1] + d.y;
        this.p.push(x, y, z);
        this.uv.push((x + u) / 4.8, (y + v + z - h) / 4.8);
        const ao = shade * (wall ? 1 - 0.35 * Math.exp(-Math.abs(y) / 0.11) : 1);
        this.c.push(ao, ao, ao, 1);
        if (j > 0) {
          const a = start + j * n + k,
            b = start + j * n + ((k + 1) % n);
          this.i.push(a - n, a, b, b, b - n, a - n);
        }
      }
    }
    const end = this.p.length / 3 - n;
    const cx = poly.reduce((v, p) => v + p[0], 0) / n,
      cy = poly.reduce((v, p) => v + p[1], 0) / n;
    this.p.push(cx, cy, h);
    this.uv.push((cx + u) / 4.8, (cy + v) / 4.8);
    this.c.push(1, 1, 1, 1);
    for (let k = 0; k < n; k++) this.i.push(end + n, end + ((k + 1) % n), end + k);
    for (let k = 1; k < n - 1; k++) this.i.push(start, start + k, start + k + 1);
  }
  mesh(root: TransformNode, mat: MatLib, name: string, material: string, shadow?: ShadowGenerator) {
    const m = new Mesh(name, root.getScene()),
      data = new VertexData();
    const normals: number[] = [];
    VertexData.ComputeNormals(this.p, this.i, normals);
    data.positions = this.p;
    data.indices = this.i;
    data.normals = normals;
    data.colors = this.c;
    data.uvs = this.uv;
    data.applyToMesh(m);
    m.material = mat.get(material);
    m.parent = root;
    m.receiveShadows = true;
    m.isPickable = false;
    shadow?.addShadowCaster(m);
    return m;
  }
}

export function matField(f: WallFrame, root: TransformNode, mats: MatLib, shadow?: ShadowGenerator, freeL = true, freeR = true) {
  const w = f.pl.w,
    d = f.pl.d - f.baseZ,
    h = f.matH;
  const origin = wallLocalToWorld(f, w, 0, 0);
  const frame = new TransformNode('padding', root.getScene());
  frame.parent = root;
  frame.position.set(origin.x, 0, origin.z);
  frame.rotation.y = rotYaw(f.pl.rot);
  const nx = Math.max(1, Math.round(w / 2.4)),
    ny = Math.max(1, Math.round(d / 2.1));
  const cut = Math.min(0.95, (w / nx) * 0.45, (d / ny) * 0.6);
  const pads = new Cushion(),
    seam = new Cushion();
  const shift = hash2(f.pl.x, f.pl.z) * 4.8;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const l = (i * w) / nx + 0.009,
        r = ((i + 1) * w) / nx - 0.009,
        a = (-(j + 1) * d) / ny + 0.009,
        b = (-j * d) / ny - 0.009;
      const bl = j === ny - 1 && !i && freeL ? cut : 0.12,
        br = j === ny - 1 && i === nx - 1 && freeR ? cut : 0.12;
      pads.add(
        [
          [l + bl, a],
          [r - br, a],
          [r, a + br],
          [r, b - 0.12],
          [r - 0.12, b],
          [l + 0.12, b],
          [l, b - 0.12],
          [l, a + bl],
        ],
        h,
        0.045,
        shift,
        0,
        true,
      );
    }
  for (let i = 1; i < nx; i++) {
    const x = (i * w) / nx;
    seam.add(
      [
        [x - 0.024, -d + 0.025],
        [x + 0.024, -d + 0.025],
        [x + 0.024, 0],
        [x - 0.024, 0],
      ],
      h - 0.012,
      0.004,
    );
  }
  for (let j = 1; j < ny; j++) {
    const y = (-j * d) / ny;
    seam.add(
      [
        [0.025, y - 0.023],
        [w - 0.025, y - 0.023],
        [w - 0.025, y + 0.023],
        [0.025, y + 0.023],
      ],
      h - 0.014,
      0.004,
    );
  }
  const contact = new Contact();
  const path = [
    [0, 0],
    [0, d - (freeL ? cut : 0.05)],
    [freeL ? cut : 0.05, d],
    [w - (freeR ? cut : 0.05), d],
    [w, d - (freeR ? cut : 0.05)],
    [w, 0],
  ];
  for (const [i, [x, z]] of path.entries()) {
    const k = contact.point(x < 0.4 ? x + 0.03 : x - 0.03, 0.015, z - 0.025, 0.42);
    contact.point(x < 0.4 ? x - 0.17 : x + 0.17, 0.015, z + 0.15, 0);
    if (i) contact.strip(k - 2, k - 1, k + 1, k);
  }
  contact.build(frame);
  // Canvas chalk pot, rolled binding and a short brush at the landing edge.
  const scene = root.getScene();
  const pot = new TransformNode('chalk pot', scene);
  pot.parent = frame;
  pot.position.set(w - 0.35, h, 0.5);
  for (const [y, r, height, material] of [
    [0.15, 0.15, 0.3, 'bucket'],
    [0.3, 0.165, 0.025, 'bucket'],
    [0.302, 0.14, 0.03, 'white'],
  ] as const) {
    const m = MeshBuilder.CreateCylinder(
      'chalk',
      { height, diameterTop: r * 2, diameterBottom: r * 1.6, tessellation: 16 },
      scene,
    );
    m.position.y = y;
    m.material = mats.get(material);
    m.parent = pot;
    m.isPickable = false;
    m.receiveShadows = true;
    shadow?.addShadowCaster(m);
  }
  const loop = MeshBuilder.CreateTorus('pot loop', { diameter: 0.31, thickness: 0.012, tessellation: 18 }, scene);
  loop.parent = pot;
  loop.position.y = 0.26;
  loop.rotation.x = -0.35;
  loop.isPickable = false;
  loop.material = mats.get('steelLight');
  const spill = new Contact();
  spill.oval(-0.22, 0.003, -0.12, 0.225, 0.17, 0.091, true);
  spill.oval(0, 0.004, 0, 0.21, 0.18, 0.52);
  for (let i = 0; i < 69; i++) {
    const t = i * 2.4,
      k = Math.sqrt(i / 69);
    const r = 0.006 + 0.024 * (1 - k);
    spill.oval(-0.24 + k * 0.221 * Math.sin(t), 0.003, -0.12 + k * 0.15 * Math.cos(t), r * 1.57, r, 0.11, true);
  }
  spill.build(pot);
  const pad = pads.mesh(frame, mats, 'crash pads', 'mat', shadow);
  pad.rotation.x = -Math.PI / 2;
  if (seam.p.length) seam.mesh(frame, mats, 'seam tape', 'webbing').rotation.x = -Math.PI / 2;
}

/** Where a top rope runs over its anchor: out on a bracket, clear of the folds below. */
export function ropeAnchor(f: WallFrame, u: number) {
  const top = wallPoint(f, u, f.length - 0.15), n = wallNormal(f, u, f.length - 0.15);
  return top.addScaled(n, f.shape.relief ? 0.42 : 0.1);
}
export function autoAnchor(f: WallFrame, u: number) {
  return wallLocalToWorld(f, u, f.height - 0.76, 0.32);
}
export function belayDevice(f: WallFrame, u: number, root: TransformNode, mats: MatLib, lane: number, shadow?: ShadowGenerator) {
  const scene = root.getScene(),
    frame = new TransformNode('belay', scene);
  const p = wallLocalToWorld(f, u, 0, 0);
  frame.position.set(p.x, 0, p.z);
  frame.parent = root;
  frame.rotation.y = rotYaw(f.pl.rot);
  const upright = new TransformNode('gate', scene);
  upright.parent = frame;
  const H = f.height - 0.5,
    mat = lane % 2 ? 'gold' : 'orange';
  const part = (m: Mesh, x: number, y: number, z: number, color: string, parent = frame) => {
    m.position.set(x, y, z);
    m.material = mats.get(color);
    m.parent = parent;
    m.isPickable = false;
    m.receiveShadows = true;
    shadow?.addShadowCaster(m);
    return m;
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: string, parent = frame) =>
    part(MeshBuilder.CreateBox('web', { width: w, height: h, depth: d }, scene), x, y, z, color, parent);
  // wall bracket and arm
  box(0, H + 0.42, 0.06, 0.34, 0.2, 0.1, 'webbing');
  box(0, H + 0.36, 0.22, 0.09, 0.1, 0.36, 'webbing');
  const drums = [
    [0.18, 0.3, 0.06, 'webbing'],
    [0.27, 0.285, 0.14, 'binding'],
    [0.36, 0.3, 0.05, 'webbing'],
    [0.39, 0.2, 0.03, 'binding'],
    [0.41, 0.13, 0.03, 'webbing'],
    [0.43, 0.05, 0.03, 'steelLight'],
  ] as const;
  for (const [z, r, depth, name] of drums) {
    const drum = MeshBuilder.CreateCylinder('retractor', { height: depth, diameter: r * 2, tessellation: 28 }, scene);
    part(drum, 0, H, z, name).rotation.x = Math.PI / 2;
  }
  // The webbing hangs to a standing triangle that keeps people off the landing.
  const Z = 0.95, apex = 1.62;
  const line = MeshBuilder.CreateCylinder('line', { height: 1, diameter: 0.026, tessellation: 6 }, scene);
  const a = new Vector3(0, H - 0.28, 0.32), b = new Vector3(0, apex + 0.16, Z), dv = b.subtract(a);
  part(line, 0, (a.y + b.y) / 2, (a.z + b.z) / 2, 'webbing', upright);
  line.scaling.y = dv.length();
  line.rotation.x = Math.atan2(dv.z, dv.y);
  const clip = part(MeshBuilder.CreateTorus('clip', { diameter: 0.1, thickness: 0.018, tessellation: 14 }, scene), 0, apex + 0.09, Z, 'steelLight');
  clip.rotation.x = Math.PI / 2;
  clip.scaling.z = 1.5;
  const triangle: Point[] = [
    [-0.82, 0],
    [0.82, 0],
    [0.86, 0.07],
    [0.05, apex],
    [-0.05, apex],
    [-0.86, 0.07],
  ];
  const pad = new Cushion();
  pad.add(triangle, 0.045, 0.012);
  const m = pad.mesh(frame, mats, 'safety triangle', mat, shadow);
  m.position.set(0, 0.03, Z);
  m.rotation.x = -0.1;
  m.material!.backFaceCulling = false;
  const edge = triangle.concat([triangle[0]]).map(([x, y]) => new Vector3(x, y, 0.022));
  part(MeshBuilder.CreateTube('piping', { path: edge, radius: 0.016, tessellation: 6 }, scene), 0, 0, 0, mat, m);
  const stripe = part(MeshBuilder.CreateBox('stripe', { width: 1.24, height: 0.1, depth: 0.012 }, scene), 0, 0.42, 0.052, 'soffit', m);
  stripe.rotation.z = 0;
  for (const x of [-0.7, 0.7]) box(x, 0.035, Z - 0.02, 0.12, 0.03, 0.24, 'webbing');
  return upright;
}
