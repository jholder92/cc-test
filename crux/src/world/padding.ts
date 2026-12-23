import { PB } from './props';
import { Contact } from '../engine/contact';
import { DynamicTexture, Mesh, MeshBuilder, PBRMaterial, type Scene, TransformNode, Vector3, VertexData, type ShadowGenerator } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import { wallLocalToWorld, wallNormal, wallPoint, type WallFrame } from '../climbing/wallFrame';
import { rotYaw } from '../climbing/wallGeometry';
import { GATE, gateProfile, type GatePose } from '../climbing/belayGate';
import { hash2 } from '../util/math';

type Point = [number, number];
// Extrude a convex outline in local XY. Separate perimeter rings describe
// the binding, recessed skirt and soft turnover onto the top fabric.
export class Cushion {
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
      [h, r * 1.36, 0.8], // a piped seam where the top panel is stitched to the sides
      [h + r * 0.12, r * 1.45, 1.12],
      [h + r * 0.12, r * 1.55, 1.12],
      [h, r * 1.66, 0.78],
      [h, r * 1.85, 1],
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

export function matField(f: WallFrame, root: TransformNode, mats: MatLib, shadow?: ShadowGenerator, freeL = true, freeR = true, span: [number, number] = [0, f.pl.w]) {
  // only the stretch of mat that isn't shared with the wall round the corner
  const w = span[1] - span[0],
    d = f.pl.d - f.baseZ,
    h = f.matH;
  const origin = wallLocalToWorld(f, span[1], 0, 0);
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
  pot.position.set(w - 0.22, h, 0.24); // tucked in the corner, clear of anybody starting a route
  const pb = new PB(scene); const [main, trim] = ([[0x4a6f9c, 0xf0a63a], [0xc94f34, 0x2b3038], [0x2f7d74, 0xf1e6cf], [0x6b7078, 0xf0642e]] as const)[Math.floor(shift * 100) % 4]; pb.dyed('chalkpot', main, trim, 0, 0, 0, { k: 1.2, yaw: w });
  const soft = pb.build('chalk'); soft.material = mats.get('volume'); soft.parent = pot; soft.isPickable = false; soft.receiveShadows = true; shadow?.addShadowCaster(soft);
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
export { autoAnchor, ropeAnchor } from '../climbing/anchors';
import { autoOut } from '../climbing/anchors';
export function belayDevice(f: WallFrame, u: number, root: TransformNode, mats: MatLib, lane: number, shadow?: ShadowGenerator) {
  const scene = root.getScene(),
    frame = new TransformNode('belay', scene);
  const p = wallLocalToWorld(f, u, 0, 0);
  frame.position.set(p.x, 0, p.z);
  frame.parent = root;
  frame.rotation.y = rotYaw(f.pl.rot);
  const upright = new TransformNode('gate', scene);
  upright.parent = frame;
  const H = f.height - 0.5, out = autoOut(f),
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
  box(0, H + 0.42, out + 0.06, 0.34, 0.2, 0.1, 'webbing');
  box(0, H + 0.36, out + 0.22, 0.09, 0.1, 0.36, 'webbing');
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
    part(drum, 0, H, out + z, name).rotation.x = Math.PI / 2;
  }
  // webbing from the drum down to the gate, with the carabiner that holds it up
  const top = gateProfile({ low: GATE.up, high: GATE.up });
  const a = new Vector3(0, H - 0.28, out + 0.32), b = new Vector3(0, top.ty + 0.13, top.tz), dv = b.subtract(a);
  const line = box(0, (a.y + b.y) / 2, (a.z + b.z) / 2, 0.026, 1, 0.005, 'webbing', upright);
  line.scaling.y = dv.length();
  line.rotation.x = Math.atan2(dv.z, dv.y);
  const clip = part(MeshBuilder.CreateTorus('clip', { diameter: 0.085, thickness: 0.015, tessellation: 16 }, scene), 0, top.ty + 0.055, top.tz, 'steelLight', upright);
  clip.rotation.x = Math.PI / 2;
  clip.scaling.z = 1.55;
  // two padded halves joined at a crease, hinged on straps at the foot of the wall
  const hinge = new TransformNode('gate low', scene), crease = new TransformNode('gate high', scene);
  hinge.parent = frame; crease.parent = frame;
  const total = GATE.low + GATE.high, w = (y: number) => GATE.half + (0.05 - GATE.half) * (y / total);
  const halves: [TransformNode, Point[], number][] = [
    [hinge, [[-w(0) + 0.05, 0], [w(0) - 0.05, 0], [w(0.05), 0.05], [w(GATE.low), GATE.low - 0.004], [-w(GATE.low), GATE.low - 0.004], [-w(0.05), 0.05]], 0],
    [crease, [[-w(GATE.low), 0.004], [w(GATE.low), 0.004], [w(total), GATE.high], [-w(total), GATE.high]], GATE.low],
  ];
  for (const [node, poly, from] of halves) {
    const pad = new Cushion();
    pad.add(poly, GATE.thick, 0.009);
    const m = pad.mesh(frame, mats, 'belay gate', mat, shadow);
    m.parent = node; m.material!.backFaceCulling = false;
    // piping round the outside edge, but not across the crease
    const rim = from ? [poly[1], poly[2], poly[3], poly[0]] : [poly[3], poly[2], poly[1], poly[0], poly[5], poly[4]];
    part(MeshBuilder.CreateTube('piping', { path: rim.map(([x, y]) => new Vector3(x, y, GATE.thick / 2)), radius: 0.013, tessellation: 6, cap: Mesh.CAP_ALL }, scene), 0, 0, 0, 'webbing', node);
    for (const back of [false, true]) {
      const print = decal(scene, poly, from, total, back);
      print.material = gatePrint(scene, back, lane); print.parent = node; print.isPickable = false; print.receiveShadows = true;
    }
  }
  // the pull loop, and the straps that keep its feet on the wall
  part(MeshBuilder.CreateTorus('loop', { diameter: 0.1, thickness: 0.014, tessellation: 14 }, scene), 0, GATE.high + 0.045, GATE.thick / 2, 'webbing', crease).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    const from = new Vector3(s * (GATE.half - 0.06), 0.03, GATE.z), to = new Vector3(s * (GATE.half + 0.09), 0.17, 0.03), d = to.subtract(from);
    const strap = box((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2, 0.028, 0.005, d.length(), 'webbing');
    strap.lookAt(strap.position.add(d));
    part(MeshBuilder.CreateCylinder('hanger', { height: 0.012, diameter: 0.07, tessellation: 14 }, scene), to.x, to.y, 0.018, 'steelLight').rotation.x = Math.PI / 2;
  }
  const set = (p: GatePose) => {
    const q = gateProfile(p);
    hinge.position.set(0, q.y0, GATE.z); hinge.rotation.x = Math.PI / 2 - p.low;
    crease.position.set(0, q.cy, q.cz); crease.rotation.x = Math.PI / 2 - p.high;
  };
  set({ low: GATE.up, high: GATE.up });
  return { upright, set };
}

/** The printed face of one half: a flat copy of its outline just proud of the vinyl. */
function decal(scene: Scene, poly: Point[], from: number, total: number, back: boolean) {
  const cx = poly.reduce((n, q) => n + q[0], 0) / poly.length, cy = poly.reduce((n, q) => n + q[1], 0) / poly.length, m = new Mesh('gate print', scene), d = new VertexData();
  const inset = (q: Point): Point => [q[0] + Math.sign(cx - q[0]) * Math.min(0.03, Math.abs(cx - q[0])), q[1] + Math.sign(cy - q[1]) * ((q[1] < 0.01 && from) || (q[1] > GATE.low - 0.01 && !from) ? 0.008 : 0.022)];
  const pts = poly.map(inset), z = back ? -0.0015 : GATE.thick + 0.0015;
  d.positions = pts.flatMap(([x, y]) => [x, y, z]);
  d.uvs = pts.flatMap(([x, y]) => { const u = x / (GATE.half * 2) + 0.5, v = (y + from) / total; return [1 - u, back ? 1 - v : v]; });
  d.normals = pts.flatMap(() => [0, 0, back ? -1 : 1]);
  d.indices = []; for (let i = 1; i < pts.length - 1; i++) d.indices.push(...(back ? [0, i, i + 1] : [0, i + 1, i]));
  d.applyToMesh(m); return m;
}

const prints = new WeakMap<Scene, Map<string, PBRMaterial>>();
/** Front: clip in before you climb. Back, which shows once it's down: a landing zone. */
function gatePrint(scene: Scene, back: boolean, lane: number) {
  let all = prints.get(scene); if (!all) prints.set(scene, (all = new Map()));
  const key = back ? 'back' : 'front' + (lane % 2), had = all.get(key); if (had) return had;
  const S = 1024, t = new DynamicTexture('gate ' + key, { width: S, height: S }, scene, true), k = t.getContext() as unknown as CanvasRenderingContext2D;
  const INK = '#1f2329', base = back ? '#f4c22f' : lane % 2 ? '#f0b52a' : '#e35a2d', ink = back || lane % 2 ? INK : '#fff6ea';
  k.fillStyle = base; k.fillRect(0, 0, S, S);
  const say = (s: string, y: number, px: number, wide: number) => { k.font = `900 ${px}px system-ui, "Helvetica Neue", Arial, sans-serif`; k.textAlign = 'center'; k.textBaseline = 'middle'; const w = k.measureText(s).width; k.save(); k.translate(S / 2, y); if (w > wide) k.scale(wide / w, 1); k.fillText(s, 0, 0); k.restore(); };
  const limb = (pts: number[][], w: number) => { k.lineWidth = w; k.lineCap = 'round'; k.lineJoin = 'round'; k.beginPath(); pts.forEach(([x, y], i) => (i ? k.lineTo(x, y) : k.moveTo(x, y))); k.stroke(); };
  const head = (x: number, y: number, r: number) => { k.beginPath(); k.arc(x, y, r, 0, 7); k.fill(); };
  k.fillStyle = k.strokeStyle = ink;
  if (back) {
    // the base of the triangle is at the top of this picture, so it reads right for anyone walking up
    k.save(); k.beginPath(); k.rect(0, 0, S, 74); k.clip(); for (let x = -80; x < S + 80; x += 92) { k.beginPath(); k.moveTo(x, 74); k.lineTo(x + 46, 74); k.lineTo(x + 100, 0); k.lineTo(x + 54, 0); k.fill(); } k.restore();
    say('CLIMBER ABOVE', 148, 104, 720); say('KEEP CLEAR', 238, 66, 420);
    k.lineWidth = 20; k.beginPath(); k.arc(S / 2, 452, 150, 0, 7); k.stroke();
    head(S / 2 + 14, 372, 24); limb([[S / 2 + 6, 412], [S / 2 - 2, 478]], 40); limb([[S / 2 + 8, 408], [S / 2 + 52, 368], [S / 2 + 50, 336]], 17); limb([[S / 2, 410], [S / 2 - 46, 386], [S / 2 - 52, 350]], 17); limb([[S / 2 + 4, 486], [S / 2 + 46, 512], [S / 2 + 30, 556]], 20); limb([[S / 2 - 8, 486], [S / 2 - 40, 530], [S / 2 - 34, 572]], 20);
    k.beginPath(); k.moveTo(S / 2, 742); k.lineTo(S / 2 - 40, 676); k.lineTo(S / 2 + 40, 676); k.fill();
  } else {
    say('CLIP IN', 800, 150, 600); say('BEFORE YOU CLIMB', 906, 74, 680);
    k.fillRect(110, 964, S - 220, 14);
    // a carabiner going on to a belay loop
    k.lineWidth = 30; k.beginPath(); k.roundRect(S / 2 - 64, 400, 128, 224, 62); k.stroke();
    k.strokeStyle = base; k.lineWidth = 34; k.beginPath(); k.moveTo(S / 2 + 64, 478); k.lineTo(S / 2 + 64, 560); k.stroke();
    k.strokeStyle = ink; limb([[S / 2 + 60, 566], [S / 2 + 26, 494]], 18); limb([[S / 2, 398], [S / 2, 250]], 24);
    k.lineWidth = 26; k.beginPath(); k.arc(S / 2, 664, 46, -0.5, Math.PI + 0.5); k.stroke();
  }
  t.update(); t.anisotropicFilteringLevel = 8;
  const m = new PBRMaterial('gate ' + key, scene); m.albedoTexture = t; m.roughness = 0.62; m.metallic = 0; m.backFaceCulling = false;
  all.set(key, m); return m;
}
