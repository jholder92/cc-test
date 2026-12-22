// Draws what lives on and against the outer walls: kit on the floor, lamps, ducting,
// framed prints, a painted mural, clocks and signs, and pendants under the trusses.
// Wall-hung things are grouped by wall so they leave with it when it's cut away.
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, StandardMaterial, TransformNode, VertexBuffer, type Scene, type ShadowGenerator } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import type { GameState } from '../sim/types';
import { clearStretches, standing, type Prop } from '../sim/dressing';
import { wallWorldRect, isOwned } from '../sim/layout';
import { ZONE_BY_ID } from '../content/objects';
import { hash2 } from '../util/math';
import { PB, figAt, type C } from './props';
import { Joinery } from './warehouse';
import { V3 } from '../util/math';
import { wallFrame, wallLocalToWorld, wallPoint } from '../climbing/wallFrame';

const WOOD: C = [0.8, 0.62, 0.42], WOOD_D: C = [0.62, 0.45, 0.31], OAK: C = [0.55, 0.4, 0.28], STEEL: C = [0.29, 0.32, 0.36], STEEL_L: C = [0.62, 0.64, 0.67], WHITE: C = [0.92, 0.92, 0.9], BLACK: C = [0.07, 0.07, 0.08];
const CLAY: C = [0.74, 0.45, 0.32], TEAL: C = [0.17, 0.44, 0.45], NAVY: C = [0.2, 0.27, 0.38], ORANGE: C = [0.88, 0.45, 0.24], CREAM: C = [0.92, 0.87, 0.76], MOSS: C = [0.38, 0.48, 0.34], GOLD: C = [0.88, 0.68, 0.32];
export interface WallInfo { dir: 0 | 1; line: number; side: number; a: number; b: number; holes: { t0: number; t1: number }[]; trusses: number[]; drop: number }

function prop(pb: PB, kind: Prop, r: number) {
  const pick = (l: C[], k = 0) => l[Math.floor(r * 97 + k) % l.length];
  switch (kind) {
    case 'pads': // folded crash pads leaning on each other
      for (let i = 0; i < 4; i++) { const x = -0.72 + i * 0.36, c = pick([NAVY, CLAY, MOSS, TEAL, [0.34, 0.36, 0.4]], i * 2), h = 1.12 - (i % 3) * 0.09; pb.box(x, 0.015, 0.03, x + 0.15, h, 0.46, c); pb.box(x + 0.16, 0.015, 0.05, x + 0.31, h - 0.02, 0.44, [c[0] * 0.82, c[1] * 0.82, c[2] * 0.82]); for (const y of [0.32, 0.78]) pb.box(x - 0.004, y, 0.46, x + 0.314, y + 0.045, 0.47, BLACK); pb.box(x + 0.05, h * 0.52, 0.47, x + 0.25, h * 0.52 + 0.1, 0.476, CREAM); }
      break;
    case 'crates': // timber crates of holds
      for (const [x, y, z, w] of [[-0.63, 0, 0.04, 0.6], [0.02, 0, 0.06, 0.58], [-0.38, 0.36, 0.05, 0.56]]) {
        for (let k = 0; k < 3; k++) for (const zz of [z, z + 0.4]) pb.box(x, y + 0.02 + k * 0.105, zz, x + w, y + 0.105 + k * 0.105, zz + 0.016, k % 2 ? WOOD : WOOD_D);
        for (const xx of [x, x + w - 0.016]) for (let k = 0; k < 3; k++) pb.box(xx, y + 0.02 + k * 0.105, z, xx + 0.016, y + 0.105 + k * 0.105, z + 0.41, WOOD);
        pb.box(x + 0.01, y + 0.01, z + 0.01, x + w - 0.01, y + 0.2, z + 0.4, OAK);
        for (let i = 0; i < 9; i++) pb.oval(x + 0.09 + (i % 4) * (w - 0.17) / 3, y + 0.24 + (i % 2) * 0.04, z + 0.1 + Math.floor(i / 4) * 0.11, 0.16, 0.11, 0.14, ([[0.84, 0.3, 0.22], [0.24, 0.5, 0.78], [0.93, 0.74, 0.26], [0.34, 0.62, 0.36], [0.62, 0.34, 0.68], [0.92, 0.52, 0.24]] as C[])[(i + Math.floor(r * 9)) % 6], 0.3, i);
      }
      break;
    case 'bikes': { // two bikes on a low rack
      pb.bar(-0.9, 0.9, 0.05, 0.06, 0.02, STEEL); pb.bar(-0.9, 0.9, 0.05, 0.56, 0.02, STEEL);
      for (const [z, c] of [[0.18, pick([CLAY, TEAL, MOSS])], [0.44, pick([GOLD, NAVY, CREAM], 3)]] as [number, C][]) {
        for (const x of [-0.53, 0.53]) { pb.torus(x, 0.35, z, 0.66, 0.036, BLACK); pb.torus(x, 0.35, z, 0.6, 0.014, STEEL_L); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; pb.strut(x - Math.cos(a) * 0.3, 0.35 - Math.sin(a) * 0.3, z, x + Math.cos(a) * 0.3, 0.35 + Math.sin(a) * 0.3, z, 0.005, STEEL_L); } }
        const t = (a: number[], b: number[], w = 0.032) => pb.strut(a[0], a[1], z, b[0], b[1], z, w, c), bb = [-0.08, 0.3], seat = [-0.2, 0.86], head = [0.38, 0.82];
        t(bb, seat); t(bb, head, 0.038); t([-0.18, 0.78], head); t([-0.53, 0.35], bb, 0.022); t([-0.53, 0.35], [-0.18, 0.78], 0.02); t(head, [0.53, 0.35], 0.026); t(head, [0.36, 0.95], 0.024);
        pb.oval(-0.22, 0.9, z, 0.25, 0.06, 0.13, BLACK); pb.strut(0.37, 0.95, z - 0.19, 0.37, 0.95, z + 0.19, 0.024, BLACK); pb.cyl(-0.08, z, 0.28, 0.32, 0.05, STEEL, 12);
      }
      break;
    }
    case 'fig': figAt(pb, 0, 0.36, 1 + r * 0.25); break;
    case 'pots':
      for (const [x, k, c] of [[-0.38, 1, CLAY], [0.02, 0.72, CREAM], [0.36, 0.86, TEAL]] as [number, number, C][]) { pb.cyl(x, 0.24, 0, 0.26 * k, 0.11 * k, c, 16, 0.155 * k); pb.cyl(x, 0.24, 0.25 * k, 0.262 * k, 0.14 * k, [0.22, 0.16, 0.11], 14); for (let i = 0; i < 11; i++) pb.leaf(x, 0.24 * k, 0.24, i * 2.4 + r * 6, 0.95 - i * 0.06, (0.36 + i * 0.022) * k, 0.055, i % 3 ? [0.3, 0.52, 0.24] : [0.44, 0.64, 0.32]); }
      break;
    case 'shelf': {
      for (const x of [-0.73, 0.69]) pb.box(x, 0, 0.02, x + 0.04, 1.2, 0.34, WOOD_D);
      for (const y of [0.12, 0.62, 1.16]) pb.box(-0.73, y, 0.02, 0.73, y + 0.035, 0.34, WOOD);
      for (let i = 0; i < 5; i++) { pb.flat(-0.52 + i * 0.26, 0.2, 0.18, 0.2, 0.05, pick([ORANGE, TEAL, NAVY, GOLD], i)); pb.flat(-0.52 + i * 0.26, 0.245, 0.18, 0.18, 0.045, pick([ORANGE, TEAL, NAVY, GOLD], i)); }
      let x = -0.66; for (let i = 0; i < 15; i++) { const w = 0.028 + ((i * 7) % 4) * 0.009; pb.box(x, 0.655, 0.07, x + w, 0.87 + ((i * 5) % 5) * 0.02, 0.29, pick([CLAY, TEAL, CREAM, GOLD, NAVY, MOSS], i)); x += w + 0.002; }
      pb.cyl(0.35, 0.18, 0.655, 0.78, 0.07, WHITE, 14, 0.085); for (let i = 0; i < 8; i++) pb.leaf(0.35, 0.77, 0.18, i * 0.8, 0.85, 0.22, 0.04, [0.34, 0.55, 0.27]);
      pb.oval(-0.42, 1.31, 0.18, 0.28, 0.2, 0.3, pick([ORANGE, WHITE, GOLD])); pb.oval(0.02, 1.31, 0.18, 0.28, 0.2, 0.3, pick([ORANGE, WHITE, GOLD], 1)); pb.box(0.3, 1.195, 0.06, 0.62, 1.36, 0.28, [0.72, 0.58, 0.4]);
      break;
    }
    case 'radiator':
      for (let i = 0; i < 15; i++) { pb.box(-0.72 + i * 0.097, 0.13, 0.05, -0.655 + i * 0.097, 0.72, 0.15, CREAM); } pb.box(-0.73, 0.6, 0.08, 0.73, 0.64, 0.12, CREAM); pb.box(-0.73, 0.2, 0.08, 0.73, 0.24, 0.12, CREAM); for (const x of [-0.6, 0.56]) pb.box(x, 0, 0.07, x + 0.05, 0.14, 0.13, CREAM); pb.cyl(-0.78, 0.1, 0, 0.24, 0.014, [0.72, 0.5, 0.36], 8); pb.cyl(-0.78, 0.1, 0.22, 0.29, 0.028, WHITE, 10);
      break;
    case 'trolley': // setters' trolley
      for (const x of [-0.5, 0.47]) for (const z of [0.05, 0.47]) { pb.box(x, 0.1, z, x + 0.03, 0.9, z + 0.03, STEEL); pb.sphere(x + 0.015, 0.05, z + 0.015, 0.05, BLACK); }
      for (const y of [0.22, 0.56, 0.86]) { pb.box(-0.5, y, 0.05, 0.5, y + 0.025, 0.5, ORANGE); pb.box(-0.5, y, 0.49, 0.5, y + 0.07, 0.505, ORANGE); }
      for (let i = 0; i < 9; i++) pb.oval(-0.38 + (i % 5) * 0.18, 0.64 - (i > 4 ? 0.34 : 0), 0.18 + (i % 2) * 0.16, 0.16, 0.11, 0.14, ([[0.84, 0.3, 0.22], [0.24, 0.5, 0.78], [0.93, 0.74, 0.26], [0.34, 0.62, 0.36]] as C[])[i % 4], 0.2, i);
      pb.box(-0.4, 0.885, 0.14, -0.18, 1.0, 0.3, STEEL); pb.cyl(0.05, 0.26, 0.885, 1.02, 0.05, WHITE, 12); pb.box(0.2, 0.885, 0.14, 0.42, 0.93, 0.38, [0.2, 0.42, 0.56]);
      break;
    case 'stools':
      for (const [x, h, c] of [[-0.38, 0.62, WOOD], [0.0, 0.46, CLAY], [0.38, 0.62, WOOD]] as [number, number, C][]) { pb.cyl(x, 0.23, h - 0.04, h, 0.16, c, 18); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pb.strut(x + a * 0.13, 0, 0.23 + b * 0.13, x + a * 0.09, h - 0.03, 0.23 + b * 0.09, 0.024, OAK); }
      break;
    case 'extinguisher':
      pb.cyl(-0.1, 0.13, 0.05, 0.5, 0.075, [0.76, 0.17, 0.13], 14); pb.sphere(-0.1, 0.5, 0.13, 0.074, [0.76, 0.17, 0.13]); pb.box(-0.14, 0.56, 0.1, -0.04, 0.62, 0.16, BLACK); pb.cyl(0.13, 0.13, 0.05, 0.46, 0.06, [0.76, 0.17, 0.13], 14); pb.box(0.1, 0.5, 0.1, 0.18, 0.55, 0.16, BLACK); pb.box(-0.24, 0, 0.03, 0.24, 0.05, 0.24, STEEL);
      break;
  }
}

export class Dressing {
  private root: TransformNode | null = null;
  private groups: { nx: number; nz: number; m: Mesh[] }[] = [];
  private bulbs: StandardMaterial; private pool: StandardMaterial;
  private prints: PBRMaterial[] = []; private mural: PBRMaterial | null = null;
  constructor(private scene: Scene, private mats: MatLib, private shadow?: ShadowGenerator) {
    this.bulbs = new StandardMaterial('bulbs', scene); this.bulbs.disableLighting = true; this.bulbs.emissiveColor = new Color3(1, 0.86, 0.62);
    // a soft warm wash on the brick under each lamp
    const t = new DynamicTexture('wash', 128, scene, true), c = t.getContext() as CanvasRenderingContext2D, g = c.createRadialGradient(64, 22, 2, 64, 40, 78);
    g.addColorStop(0, 'rgba(255,214,150,.8)'); g.addColorStop(0.35, 'rgba(255,196,120,.3)'); g.addColorStop(1, 'rgba(255,190,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); t.update(); t.hasAlpha = true;
    const p = this.pool = new StandardMaterial('wash', scene); p.disableLighting = true; p.emissiveTexture = t; p.opacityTexture = t; p.emissiveColor = Color3.Black(); p.alphaMode = 1; p.disableDepthWrite = true; p.zOffset = -1; p.alpha = 0.3;
  }

  setNight(k: number) { this.pool.alpha = 0.16 + k * 0.6; const b = 0.92 + k * 0.3; this.bulbs.emissiveColor.set(b, b * 0.86, b * 0.62); }

  rebuild(st: GameState, H: number, walls: WallInfo[]) {
    this.root?.dispose(); this.groups = [];
    const root = this.root = new TransformNode('dressing', this.scene), joinery = this.mats.get('joinery');
    const add = (pb: PB, name: string, cast = true) => { if (!pb.parts.length) return null; const m = pb.build(name); m.material = joinery; m.parent = root; m.isPickable = false; m.receiveShadows = true; if (cast) this.shadow?.addShadowCaster(m); return m; };

    // ---------- on the floor
    const all: Mesh[] = [];
    for (const s of standing(st)) { const pb = new PB(this.scene); prop(pb, s.kind, s.seed); const m = pb.build(s.kind); m.rotation.y = Math.atan2(s.nx, s.nz); m.position.set(s.x, 0.01, s.z); m.bakeCurrentTransformIntoVertices(); all.push(m); }
    if (all.length) { const m = Mesh.MergeMeshes(all, true, true)!; m.name = 'kit'; m.material = joinery; m.parent = root; m.isPickable = false; m.receiveShadows = true; this.shadow?.addShadowCaster(m); }

    // ---------- brass strips where one floor meets another
    const strips = new PB(this.scene), W = st.lot.w, floor = (x: number, z: number) => (isOwned(st, x, z) ? (st.zones[z * W + x] === 'none' ? 'concrete' : ZONE_BY_ID[st.zones[z * W + x] as keyof typeof ZONE_BY_ID]?.floor ?? 'concrete') : null);
    for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < W; x++) {
      const f = floor(x, z); if (!f) continue;
      const e = floor(x + 1, z), n = floor(x, z + 1);
      if (e && e !== f) strips.box(x + 0.975, 0.008, z, x + 1.025, 0.017, z + 1, [0.66, 0.54, 0.36]);
      if (n && n !== f) strips.box(x, 0.008, z + 0.975, x + 1, 0.017, z + 1.025, [0.66, 0.54, 0.36]);
    }
    add(strips, 'thresholds', false);

    // ---------- studwork on the backs of climbing walls that stand in the open
    const studs = new Joinery(), rects = st.walls.map((w) => wallWorldRect(w)), v3 = new V3();
    for (const w of st.walls) {
      const f = wallFrame(w), back = Math.min(f.minZ + Math.min(0, f.shape.fold) - 0.25, -f.baseZ + 0.02);
      const P = (u: number, y: number, d: number): [number, number, number] => { const p = wallLocalToWorld(f, u, y, back - d, v3); return [p.x, p.y, p.z]; };
      const m = P(w.width / 2, 1, 0.6);
      if (!isOwned(st, Math.floor(m[0]), Math.floor(m[2])) || rects.some((r) => m[0] > r.x0 && m[0] < r.x1 && m[2] > r.z0 && m[2] < r.z1)) continue;
      const top = wallPoint(f, w.width / 2, f.length).y - 0.06, n = Math.max(2, Math.round(w.width / 1.2)), at = (i: number) => 0.07 + (i / n) * (w.width - 0.14);
      const mid = Math.min(1.35, top * 0.45);
      studs.rail(P(0.02, mid / 2, 0.012), P(w.width - 0.02, mid / 2, 0.012), 0.02, mid, '#2c5d63');
      studs.rail(P(0.02, mid + 0.17, 0.012), P(w.width - 0.02, mid + 0.17, 0.012), 0.02, 0.13, '#d9743f');
      for (let i = 0; i <= n; i++) studs.rail(P(at(i), 0, 0.075), P(at(i), top, 0.075), 0.1, 0.1, '#8a6a4b');
      for (const y of [0.06, mid, top - 0.05]) studs.rail(P(0.02, y, 0.07), P(w.width - 0.02, y, 0.07), 0.09, 0.1, '#8a6a4b');
      for (let i = 0; i < n; i++) studs.rail(P(at(i + (i % 2)), mid + 0.05, 0.06), P(at(i + 1 - (i % 2)), top - 0.1, 0.06), 0.05, 0.09, '#9c7a57');
    }
    this.shadow?.addShadowCaster(studs.build('studwork', this.scene, root, this.mats));

    // ---------- on each wall
    const climbs = rects, clear = clearStretches(st);
    let art = 0, muraled = false; const hung: [number, number][] = [];
    for (const w of walls) {
      const nx = w.dir === 1 ? -w.side : 0, nz = w.dir === 0 ? -w.side : 0, yaw = Math.atan2(nx, nz); // facing into the room
      const list: Mesh[] = []; this.groups.push({ nx: -nx, nz: -nz, m: list });
      const at = (t: number, d: number): [number, number] => (w.dir === 0 ? [t, w.line + nz * d] : [w.line + nx * d, t]);
      const covered = (t: number, d: number, pad = 0) => { const [x, z] = at(t, d); return climbs.some((r) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad); };
      const window = (t: number, pad: number) => w.holes.some((h) => t > h.t0 - pad && t < h.t1 + pad);
      const own = (m: Mesh | null) => { if (m) list.push(m); };
      const pb = new PB(this.scene), glow: Mesh[] = [], wash: Mesh[] = [];
      const local = (t: number, y: number, build: (q: PB) => void) => { const q = new PB(this.scene); build(q); for (const m of q.parts) { const [x, z] = at(t, 0); m.rotation.y = yaw; m.position.set(x, y, z); m.bakeCurrentTransformIntoVertices(); pb.parts.push(m); } };

      // spiral duct with hangers and grilles, wherever no climbing wall reaches the roof
      const dy = H - 0.95, run: [number, number][] = []; let s0 = -1;
      for (let t = Math.ceil(w.a) + 0.5; t <= w.b; t += 0.5) { const ok = t < w.b - 0.4 && !covered(t, 0.9, 0.3); if (ok && s0 < 0) s0 = t; if (!ok && s0 >= 0) { if (t - s0 > 3) run.push([s0, t - 0.5]); s0 = -1; } }
      if (s0 >= 0 && w.b - s0 > 3) run.push([s0, w.b - 0.6]);
      for (const [a, b] of run) {
        const [ax, az] = at(a, 0.62), [bx, bz] = at(b, 0.62);
        const duct = MeshBuilder.CreateCylinder('duct', { height: b - a, diameter: 0.42, tessellation: 20 }, this.scene); duct.rotation.set(w.dir === 0 ? 0 : Math.PI / 2, 0, w.dir === 0 ? Math.PI / 2 : 0); duct.position.set((ax + bx) / 2, dy, (az + bz) / 2); duct.material = this.mats.get('duct'); duct.parent = root; duct.isPickable = false; duct.receiveShadows = true; this.shadow?.addShadowCaster(duct); list.push(duct);
        for (let t = a + 0.3; t < b; t += 1.25) { const [x, z] = at(t, 0.62), r = MeshBuilder.CreateTorus('seam', { diameter: 0.43, thickness: 0.024, tessellation: 20 }, this.scene); r.rotation.set(w.dir === 0 ? 0 : Math.PI / 2, 0, w.dir === 0 ? Math.PI / 2 : 0); r.position.set(x, dy, z); r.bakeCurrentTransformIntoVertices(); r.setVerticesData(VertexBuffer.ColorKind, new Array(r.getTotalVertices() * 4).fill(0).map((_, i) => (i % 4 === 3 ? 1 : 0.32))); pb.parts.push(r); }
        for (let t = a + 1; t < b; t += 2.5) local(t, dy, (q) => { q.box(-0.2, -0.3, 0.52, 0.2, -0.19, 0.72, STEEL); for (let i = 0; i < 4; i++) q.box(-0.17, -0.305, 0.545 + i * 0.04, 0.17, -0.298, 0.56 + i * 0.04, BLACK); q.box(-0.02, 0.2, 0.61, 0.02, 0.62, 0.63, STEEL); });
      }
      // one big mural, high on the longest stretch of brick with no window or climbing wall
      let paint: [number, number] | null = null;
      if (!muraled && H > 6) {
        let g = -1, best: [number, number] = [0, 0];
        for (let t = w.a + 0.2; t <= w.b; t += 0.2) { const ok = t < w.b - 0.3 && !window(t, 0.15) && !covered(t, 0.4, 0.15); if (ok && g < 0) g = t; if (!ok && g >= 0) { if (t - g > best[1] - best[0]) best = [g, t]; g = -1; } }
        if (best[1] - best[0] > 5) {
          muraled = true; const m = (best[0] + best[1]) / 2, wd = Math.min(5.6, best[1] - best[0] - 0.3), y = Math.min(4.6, H - 1.35 - wd / 4); paint = [m - wd / 2 - 0.2, m + wd / 2 + 0.2];
          const [x, z] = at(m, 0.02), p = MeshBuilder.CreatePlane('mural', { width: wd, height: wd / 2 }, this.scene); p.rotation.y = yaw + Math.PI; p.position.set(x, y, z); p.material = this.muralMat(st.gymName); p.parent = root; p.isPickable = false; p.receiveShadows = true; list.push(p);
        }
      }
      // bracket lamps on the piers between windows
      for (let t = w.a + 2, k = 0; t < w.b - 1.4; t += 3.1, k++) {
        if (window(t, 0.35) || covered(t, 0.4, 0.4) || (paint && t > paint[0] && t < paint[1])) continue;
        const y = Math.min(3.7, H - 2.3);
        local(t, y, (q) => { q.cyl(0, 0.03, -0.09, 0.09, 0.05, STEEL, 12); q.strut(0, 0.02, 0.04, 0, 0.3, 0.2, 0.026, STEEL); q.strut(0, 0.3, 0.2, 0, 0.22, 0.44, 0.026, STEEL); q.cyl(0, 0.44, 0.02, 0.2, 0.2, [0.2, 0.36, 0.38], 20, 0.05); });
        const [bx, bz] = at(t, 0.44), b = MeshBuilder.CreateSphere('bulb', { diameter: 0.13, segments: 8 }, this.scene); b.position.set(bx, y + 0.03, bz); b.bakeCurrentTransformIntoVertices(); glow.push(b);
        const [px, pz] = at(t, 0.016), p = MeshBuilder.CreatePlane('p', { size: 2.7 }, this.scene); p.rotation.y = yaw + Math.PI; p.position.set(px, y - 0.75, pz); p.bakeCurrentTransformIntoVertices(); wash.push(p);
      }
      // framed prints and the odd clock on bare brick
      for (const c of clear) {
        if (c.dir !== w.dir || c.line !== w.line || c.side !== w.side) continue;
        let g0 = -1; const gaps: [number, number][] = [];
        for (let t = c.t0 + 0.25; t <= c.t1; t += 0.25) { const ok = t < c.t1 - 0.2 && !window(t, 0.3); if (ok && g0 < 0) g0 = t; if (!ok && g0 >= 0) { gaps.push([g0, t - 0.25]); g0 = -1; } }
        for (const [a, b] of gaps) {
          const m = (a + b) / 2, len = b - a;
          const n = Math.min(4, Math.floor(len / 0.95)); if (!n) continue;
          if (hash2(Math.round(m * 4), w.line) > 0.84) { local(m, 2.5, (q) => { q.oval(0, 0, 0.03, 0.62, 0.62, 0.05, BLACK); q.oval(0, 0, 0.045, 0.55, 0.55, 0.05, CREAM); q.strut(0, 0, 0.075, 0.09, 0.12, 0.075, 0.016, BLACK); q.strut(0, 0, 0.075, -0.17, 0.07, 0.075, 0.012, BLACK); }); continue; }
          for (let i = 0; i < n; i++) {
            const t = m + (i - (n - 1) / 2) * 0.95, k = art++, big = (k * 5) % 3 !== 1, pw = big ? 0.72 : 0.56, ph = big ? 0.96 : 0.56, y = 2.28 + (big ? 0 : (k % 2 ? 0.2 : -0.18));
            local(t, y, (q) => q.box(-pw / 2 - 0.035, -ph / 2 - 0.035, 0.005, pw / 2 + 0.035, ph / 2 + 0.035, 0.035, k % 3 ? OAK : BLACK));
            const [x, z] = at(t, 0.038), p = MeshBuilder.CreatePlane('print', { width: pw, height: ph }, this.scene); p.rotation.y = yaw + Math.PI; p.position.set(x, y, z); p.material = this.print(k % 8, big); p.parent = root; p.isPickable = false; p.receiveShadows = true; list.push(p);
          }
        }
      }
      // pendants on the ends of the trusses
      for (const t of w.trusses) {
        if (covered(t, w.drop, 0.2) || (paint && t > paint[0] - 0.8 && t < paint[1] + 0.8)) continue;
        const y = Math.min(4.3, H - 1.7), [x, z] = at(t, w.drop);
        if (hung.some(([a, b]) => Math.hypot(a - x, b - z) < 2.2)) continue;
        hung.push([x, z]);
        pb.cyl(x, z, y + 0.3, H - 0.2, 0.009, BLACK, 6); pb.cyl(x, z, y, y + 0.3, 0.31, [0.2, 0.36, 0.38], 26, 0.07); pb.cyl(x, z, y + 0.28, y + 0.4, 0.06, STEEL, 12); pb.cyl(x, z, y - 0.012, y, 0.318, [0.8, 0.66, 0.42], 26);
        const b = MeshBuilder.CreateSphere('bulb', { diameter: 0.2, segments: 8 }, this.scene); b.position.set(x, y + 0.05, z); b.bakeCurrentTransformIntoVertices(); glow.push(b);
      }
      own(add(pb, 'wall fittings'));
      const lit = (parts: Mesh[], name: string, mat: StandardMaterial) => { if (!parts.length) return; const m = Mesh.MergeMeshes(parts, true, true)!; m.name = name; m.material = mat; m.parent = root; m.isPickable = false; list.push(m); };
      lit(glow, 'bulbs', this.bulbs); lit(wash, 'wash', this.pool);
    }
  }

  /** Show only what hangs on walls that are standing. */
  cutaway(stands: (nx: number, nz: number) => boolean) { for (const g of this.groups) { const on = stands(g.nx, g.nz); for (const m of g.m) m.setEnabled(on); } }

  private print(i: number, tall: boolean) {
    const id = i * 2 + (tall ? 1 : 0); let m = this.prints[id]; if (m) return m;
    const W = 192, Hh = tall ? 256 : 192, t = new DynamicTexture('print' + id, { width: W, height: Hh }, this.scene, true), c = t.getContext() as CanvasRenderingContext2D, r = (n: number) => hash2(i * 31 + n, 17);
    const P = [['#f1e6d0', '#cf6a3c', '#2c5a62', '#e6b04a'], ['#2b4a55', '#f0dfc0', '#d9743f', '#8fb7b0'], ['#e9c98d', '#3b4f63', '#b9502f', '#f6eedd'], ['#dfe5df', '#51705d', '#d88f4a', '#2f3b46']][i % 4];
    c.fillStyle = P[0]; c.fillRect(0, 0, W, Hh);
    if (i % 4 === 0) { c.fillStyle = P[3]; c.beginPath(); c.arc(W * 0.66, Hh * 0.3, 30, 0, 7); c.fill(); for (let k = 0; k < 3; k++) { c.fillStyle = [P[2], P[1], P[2]][k]; c.globalAlpha = [0.45, 1, 1][k]; c.beginPath(); c.moveTo(0, Hh); for (let x = 0; x <= W; x += 24) c.lineTo(x, Hh * (0.48 + k * 0.17) - r(k * 9 + x / 24) * 46); c.lineTo(W, Hh); c.fill(); } c.globalAlpha = 1; }
    else if (i % 4 === 1) { for (let k = 0; k < 9; k++) { c.strokeStyle = P[1 + (k % 3)]; c.lineWidth = 3; c.beginPath(); for (let a = 0; a <= 6.4; a += 0.2) { const q = 12 + k * 11 + Math.sin(a * 3 + i) * 5 + Math.sin(a * 2 + k * 0.4) * 6; c.lineTo(W / 2 + Math.cos(a) * q, Hh / 2 + Math.sin(a) * q * 1.12); } c.stroke(); } }
    else if (i % 4 === 2) { for (let k = 0; k < 8; k++) { c.fillStyle = P[1 + (k % 3)]; c.save(); c.translate(30 + (k % 3) * 62, 38 + Math.floor(k / 3) * (Hh / 3.2)); c.rotate(r(k) * 6); c.beginPath(); c.ellipse(0, 0, 24 + r(k + 9) * 8, 14 + r(k + 5) * 7, 0, 0, 7); c.fill(); c.fillStyle = P[0]; c.beginPath(); c.arc(0, 0, 3, 0, 7); c.fill(); c.restore(); } }
    else { c.fillStyle = P[1]; c.fillRect(0, Hh * 0.56, W, Hh); c.strokeStyle = P[2]; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(28, Hh - 24); c.bezierCurveTo(70, Hh * 0.35, 120, Hh * 0.95, W - 34, 30); c.stroke(); c.fillStyle = P[3]; c.beginPath(); c.arc(W - 34, 30, 13, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 12; c.strokeRect(0, 0, W, Hh); t.update();
    m = this.prints[id] = new PBRMaterial('print' + id, this.scene); m.albedoTexture = t; m.roughness = 0.6; m.metallic = 0; return m;
  }

  /** Big peaks painted straight on to the brick, with the gym's name underneath. */
  private muralMat(name: string) {
    if (this.mural) return this.mural;
    const W = 1024, H = 512, t = new DynamicTexture('muralPaint', { width: W, height: H }, this.scene, true), c = t.getContext() as CanvasRenderingContext2D;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#e9b04c'; c.beginPath(); c.arc(690, 150, 92, 0, 7); c.fill();
    const ridge = (col: string, pts: number[][]) => { c.fillStyle = col; c.beginPath(); c.moveTo(pts[0][0], 372); for (const [x, y] of pts) c.lineTo(x, y); c.lineTo(pts[pts.length - 1][0], 372); c.fill(); };
    ridge('#7fa9a6', [[60, 372], [190, 210], [250, 262], [350, 120], [470, 290], [560, 215], [720, 372]]); ridge('#2f6670', [[250, 372], [410, 190], [470, 246], [585, 96], [700, 262], [760, 222], [940, 372]]);
    c.fillStyle = '#f3ead6'; c.beginPath(); c.moveTo(585, 96); c.lineTo(548, 145); c.lineTo(572, 158); c.lineTo(590, 140); c.lineTo(612, 166); c.lineTo(630, 158); c.fill();
    c.strokeStyle = '#d9683a'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(330, 372); c.bezierCurveTo(420, 330, 440, 260, 500, 262); c.bezierCurveTo(560, 262, 520, 170, 585, 104); c.stroke();
    c.fillStyle = '#f3ead6'; c.textAlign = 'center'; c.textBaseline = 'middle'; let f = 92; do { c.font = `800 ${f}px system-ui, sans-serif`; f -= 3; } while (c.measureText(name.toUpperCase()).width > 960 && f > 30); c.fillText(name.toUpperCase(), W / 2, 442);
    // worn thin where the brick shows through
    c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { c.globalAlpha = 0.1 + hash2(i, 3) * 0.4; c.fillRect(hash2(i, 1) * W, hash2(i, 2) * H, 1 + hash2(i, 4) * 5, 1 + hash2(i, 5) * 2); }
    c.globalAlpha = 0.16; for (let y = 6; y < H; y += 19.2) c.fillRect(0, y, W, 2.5);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; t.update(); t.hasAlpha = true;
    const m = this.mural = new PBRMaterial('mural', this.scene); m.albedoTexture = t; m.useAlphaFromAlbedoTexture = true; m.transparencyMode = 2; m.roughness = 0.92; m.metallic = 0; m.zOffset = -1; return m;
  }
  /** a new gym has a new name on the wall */
  reset() { this.mural?.dispose(true, true); this.mural = null; }
}
