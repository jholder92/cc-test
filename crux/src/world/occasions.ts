// Little one-off visitors and decorations: the lamb that follows somebody about, the enormous
// paella outside the door, and the bunting and balloons on opening day.
import { MeshBuilder, TransformNode, type Mesh, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { PB, type C } from './props';
import type { MatLib } from '../engine/materials';
import type { Sim } from '../sim/sim';
import type { Agent } from '../sim/agentTypes';
import { entrancePoints } from '../sim/layout';
import { friendAgent, panAt } from '../sim/friends';
import { town } from '../sim/town';
import { clamp } from '../util/math';

const WOOL: C = [0.95, 0.92, 0.85], WOOL2: C = [0.89, 0.85, 0.77], FACE: C = [0.97, 0.94, 0.9], EAR: C = [0.93, 0.66, 0.62], INK: C = [0.07, 0.06, 0.07], HOOF: C = [0.2, 0.17, 0.16], MARK: C = [0.86, 0.22, 0.36];
const maker = (scene: Scene, mats: MatLib, shadow?: ShadowGenerator) => (f: (pb: PB) => void, at: TransformNode, x = 0, y = 0, z = 0) => {
  const pb = new PB(scene); f(pb); const m = pb.build('occasion'); m.material = mats.get('joinery'); m.parent = at; m.position.set(x, y, z); m.isPickable = false; m.receiveShadows = true; shadow?.addShadowCaster(m); return m;
};

/** a flat hoop, made of short rods */
const hoop = (pb: PB, x: number, y: number, z: number, r: number, w: number, c: C, n = 36) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1.08) / n) * 6.2832; pb.strut(x + Math.cos(a) * r, y, z + Math.sin(a) * r, x + Math.cos(b) * r, y, z + Math.sin(b) * r, w, c); } };

class Lamb {
  readonly root: TransformNode; private body: TransformNode; private head: TransformNode; private legs: Mesh[] = []; private ears: Mesh[] = []; private tail: Mesh;
  private trail: { x: number; z: number; y: number }[] = []; private x: number; private z: number; private y = 0; private yaw = 0; private t = 0; private hop = 0; private sit = 0; private sp = 0; private bleat = 6;
  constructor(scene: Scene, mats: MatLib, start: { x: number; z: number }, shadow?: ShadowGenerator) {
    this.root = new TransformNode('lamb', scene); this.body = new TransformNode('lamb body', scene); this.body.parent = this.root; this.head = new TransformNode('lamb head', scene); this.head.parent = this.body; this.head.position.set(0, 0.55, 0.2);
    const make = maker(scene, mats, shadow), h = (n: number) => { const q = Math.sin(n * 91.7) * 4375.5; return q - Math.floor(q); };
    make((pb) => {
      pb.oval(0, 0.4, 0, 0.27, 0.27, 0.46, WOOL2);
      // curls of wool, tightest along the back
      for (let i = 0; i < 130; i++) { const v = 1 - (i / 129) * 1.72, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - v * v)), r = 0.044 + h(i) * 0.02; pb.oval(Math.cos(a) * q * 0.125, 0.4 + v * 0.125, Math.sin(a) * q * 0.215, r, r * 0.9, r, i % 3 ? WOOL : WOOL2); }
      // the farmer's paint, so everybody knows whose it is
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) pb.oval(0.02 + i * 0.022, 0.548 - i * i * 0.0042, s * 0.028 - 0.03 + i * 0.004, 0.036, 0.022, 0.026, MARK);
      pb.oval(0, 0.5, 0.18, 0.15, 0.18, 0.14, WOOL);
    }, this.body);
    make((pb) => {
      pb.oval(0, 0.035, 0.035, 0.135, 0.145, 0.15, FACE); pb.oval(0, 0.0, 0.105, 0.092, 0.092, 0.115, FACE); pb.oval(0, 0.012, 0.162, 0.04, 0.026, 0.018, INK);
      for (const s of [-1, 1]) { pb.oval(s * 0.056, 0.045, 0.082, 0.021, 0.03, 0.024, INK); pb.sphere(s * 0.06, 0.053, 0.093, 0.0045, WOOL); pb.strut(0, -0.002, 0.163, s * 0.014, -0.014, 0.158, 0.004, INK); }
      for (let i = 0; i < 9; i++) pb.oval((h(i) - 0.5) * 0.1, 0.096 + h(i + 9) * 0.026, -0.005 + h(i + 20) * 0.05, 0.05, 0.045, 0.05, i % 2 ? WOOL : WOOL2);
    }, this.head);
    for (const s of [-1, 1]) this.ears.push(make((pb) => { pb.oval(s * 0.062, 0, 0, 0.13, 0.03, 0.062, FACE); pb.oval(s * 0.064, -0.005, 0.009, 0.1, 0.026, 0.044, EAR); }, this.head, s * 0.058, 0.062, 0.01));
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) this.legs.push(make((pb) => { pb.oval(0, -0.05, 0, 0.082, 0.13, 0.09, WOOL2); pb.cyl(0, 0, -0.27, -0.06, 0.021, FACE, 10, 0.027); pb.cyl(0, 0.004, -0.31, -0.262, 0.027, HOOF, 10, 0.023); }, this.body, sx * 0.076, 0.31, sz * 0.14));
    this.tail = make((pb) => { pb.oval(0, -0.05, -0.012, 0.05, 0.12, 0.05, WOOL); }, this.body, 0, 0.45, -0.225);
    this.x = start.x; this.z = start.z;
  }
  step(dt: number, lead: Agent | undefined, floor: (x: number, z: number) => number, baa: () => void) {
    this.t += dt; const T = this.trail, mat = 0.06;
    // walk exactly where they walked, a little way behind, so it never cuts through a wall
    if (lead?.visible && lead.anim !== 'climb') { const p = T.at(-1); if (!p || Math.hypot(p.x - lead.x, p.z - lead.z) > 0.18) { if (p && Math.hypot(p.x - lead.x, p.z - lead.z) > 3) T.length = 0; T.push({ x: lead.x, z: lead.z, y: floor(lead.x, lead.z) }); if (T.length > 400) T.shift(); } }
    const up = !!lead && floor(lead.x, lead.z) > mat; let left = 0; for (let i = T.length - 1; i > 0; i--) left += Math.hypot(T[i].x - T[i - 1].x, T[i].z - T[i - 1].z);
    let go = 0; const next = T[0];
    if (next && left > 0.95 && !(up && next.y > mat && this.y < mat)) {
      const dx = next.x - this.x, dz = next.z - this.z, d = Math.hypot(dx, dz), want = left > 4 ? 2.6 : left > 1.8 ? 1.5 : 1.05; this.sp += (want - this.sp) * Math.min(1, dt * 4); go = this.sp * dt;
      if (d <= go + 0.05) T.shift(); if (d > 1e-3) { const m = Math.min(d, go); this.x += (dx / d) * m; this.z += (dz / d) * m; const q = Math.atan2(dx, dz) - this.yaw; this.yaw += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 7); }
    } else {
      this.sp += -this.sp * Math.min(1, dt * 8);
      if (lead) { const q = Math.atan2(lead.x - this.x, lead.z - this.z) - this.yaw; this.yaw += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 2.5); }
    }
    const moving = this.sp > 0.3 ? 1 : 0; this.sit = clamp(this.sit + (moving ? -dt * 3 : dt * 0.35), -1, 1); const down = Math.max(0, this.sit), S = down * down * (3 - 2 * down);
    if (moving && this.hop <= 0 && Math.sin(this.t * 0.9) > 0.985) this.hop = 1; this.hop = Math.max(0, this.hop - dt * 1.8);
    this.y += (floor(this.x, this.z) - this.y) * Math.min(1, dt * 9);
    const k = this.t * (this.sp > 1.3 ? 15 : 11), boing = Math.sin(Math.max(0, this.hop) * Math.PI) * 0.16;
    this.root.position.set(this.x, this.y + boing, this.z); this.root.rotation.y = this.yaw;
    this.body.position.y = -S * 0.19 + moving * Math.abs(Math.sin(k)) * 0.018; this.body.rotation.x = boing * 0.8 - moving * 0.03 * Math.sin(k * 2);
    this.legs.forEach((l, i) => { l.rotation.x = moving * Math.sin(k + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.62 + S * (i < 2 ? -1.35 : 1.35) - boing * (i < 2 ? 3 : -3); l.scaling.y = 1 - 0.42 * S; });
    // looking up at them, then around the room
    const look = lead && !moving ? clamp((lead.y + 1.3 - 0.5) / Math.max(0.9, Math.hypot(lead.x - this.x, lead.z - this.z)), -0.2, 1) : 0.1;
    this.head.rotation.x += (-look * 0.48 + Math.sin(this.t * 0.7) * 0.06 - this.head.rotation.x) * Math.min(1, dt * 3); this.head.rotation.y = moving ? 0 : Math.sin(this.t * 0.45) * 0.32; this.head.rotation.z = moving ? 0 : Math.sin(this.t * 0.31) * 0.16;
    this.ears.forEach((e, i) => { const s = i ? 1 : -1; e.rotation.z = s * (-0.28 + moving * Math.sin(k * 2) * 0.14 + (Math.sin(this.t * 1.3 + i * 2) > 0.95 ? Math.sin(this.t * 34) * 0.3 : 0)); e.rotation.y = -s * 0.2; });
    this.tail.rotation.z = Math.sin(this.t * 22) * (Math.sin(this.t * 0.8) > 0.2 || moving ? 0.5 : 0.05); this.tail.rotation.x = 0.3;
    if ((this.bleat -= dt) < 0) { this.bleat = 14 + Math.random() * 22; baa(); }
  }
  get at() { return { x: this.x, z: this.z }; }
  dispose() { this.root.dispose(false, false); }
}

const IRON: C = [0.13, 0.13, 0.14], RICE: C = [0.83, 0.62, 0.26], RICE2: C = [0.7, 0.46, 0.17], PRAWN: C = [0.95, 0.5, 0.34], PRAWN2: C = [0.98, 0.7, 0.55], MUSSEL: C = [0.12, 0.13, 0.2], PEA: C = [0.36, 0.56, 0.2], LEMON: C = [0.97, 0.84, 0.3], WOOD: C = [0.72, 0.52, 0.32];
function pan(scene: Scene, mats: MatLib, shadow?: ShadowGenerator) {
  const root = new TransformNode('paella', scene), h = (n: number) => { const q = Math.sin(n * 73.3) * 9173.7; return q - Math.floor(q); };
  maker(scene, mats, shadow)((pb) => {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; pb.strut(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5, Math.cos(a) * 0.34, 0.62, Math.sin(a) * 0.34, 0.03, IRON); }
    hoop(pb, 0, 0.56, 0, 0.36, 0.035, IRON, 20); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; pb.oval(Math.cos(a) * 0.36, 0.6, Math.sin(a) * 0.36, 0.04, 0.09, 0.04, [0.3, 0.6, 0.98]); }
    pb.cyl(0, 0, 0.64, 0.7, 0.56, IRON, 44, 0.62); hoop(pb, 0, 0.72, 0, 0.625, 0.05, IRON, 44); hoop(pb, 0, 0.752, 0, 0.632, 0.024, [0.42, 0.42, 0.43], 44); pb.cyl(0, 0, 0.7, 0.726, 0.612, RICE, 44);
    for (const s of [-1, 1]) { pb.strut(s * 0.63, 0.73, -0.1, s * 0.74, 0.78, -0.07, 0.022, [0.75, 0.2, 0.16]); pb.strut(s * 0.63, 0.73, 0.1, s * 0.74, 0.78, 0.07, 0.022, [0.75, 0.2, 0.16]); pb.strut(s * 0.74, 0.78, -0.08, s * 0.74, 0.78, 0.08, 0.022, [0.75, 0.2, 0.16]); }
    for (let i = 0; i < 330; i++) { const a = i * 2.39996, r = Math.sqrt(i / 330) * 0.585; pb.oval(Math.cos(a) * r, 0.728 + h(i) * 0.008, Math.sin(a) * r, 0.05, 0.024, 0.026, i % 3 ? RICE : RICE2, h(i + 5)); }
    for (let i = 0; i < 26; i++) { const a = h(i) * 6.28, r = Math.sqrt(h(i + 40)) * 0.52; pb.sphere(Math.cos(a) * r, 0.744, Math.sin(a) * r, 0.013, PEA); }
    // prawns the size of a shoe
    for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, r = i % 2 ? 0.42 : 0.27, x = Math.cos(a) * r, z = Math.sin(a) * r; for (let j = 0; j < 6; j++) { const b = a + 0.8 + j * 0.46, q = 0.062, w = 0.05 - j * 0.0055; pb.oval(x + Math.cos(b) * q, 0.757, z + Math.sin(b) * q, w, w, w, j % 2 ? PRAWN : PRAWN2); } }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.35, r = 0.5; for (const s of [-1, 1]) pb.oval(Math.cos(a) * r + s * 0.017, 0.765, Math.sin(a) * r, 0.03, 0.05, 0.075, MUSSEL, s * 0.5, a); pb.oval(Math.cos(a) * r, 0.758, Math.sin(a) * r, 0.026, 0.02, 0.045, PRAWN2); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283 + 0.9; pb.oval(Math.cos(a) * 0.15, 0.757, Math.sin(a) * 0.15, 0.08, 0.045, 0.045, LEMON, 0, a); }
    pb.strut(0.2, 0.745, -0.1, 0.62, 1.02, -0.34, 0.024, WOOD); pb.oval(0.17, 0.748, -0.085, 0.11, 0.02, 0.08, WOOD, 0, 0.5);
    // plates and a gas bottle
    for (let i = 0; i < 6; i++) pb.cyl(-0.95, 0.1, 0.66 + i * 0.012, 0.672 + i * 0.012, 0.13, FACE, 22, 0.14); pb.box(-1.22, 0.62, -0.2, -0.7, 0.66, 0.4, WOOD); for (const [x, z] of [[-1.18, -0.16], [-0.74, -0.16], [-1.18, 0.36], [-0.74, 0.36]]) pb.box(x - 0.02, 0, z - 0.02, x + 0.02, 0.62, z + 0.02, WOOD);
    pb.cyl(0.95, 0.35, 0, 0.42, 0.14, [0.9, 0.42, 0.14], 20); pb.oval(0.95, 0.42, 0.35, 0.28, 0.16, 0.28, [0.9, 0.42, 0.14]); pb.cyl(0.95, 0.35, 0.48, 0.56, 0.035, IRON, 10);
  }, root);
  return root;
}

const PARTY: C[] = [[0.91, 0.63, 0.23], [0.25, 0.56, 0.58], [0.85, 0.35, 0.24], [0.96, 0.92, 0.85], [0.3, 0.53, 0.75], [0.56, 0.72, 0.35]];
interface Balloon { node: TransformNode; at: number }
function opening(scene: Scene, mats: MatLib, sim: Sim, shadow?: ShadowGenerator) {
  const root = new TransformNode('opening day', scene), make = maker(scene, mats, shadow), st = sim.st, balloons: Balloon[] = [], strings: TransformNode[] = [];
  const own = (x: number, z: number) => { const s = st.lot.plotSize, w = Math.floor(st.lot.w / s), px = Math.floor(x / s), pz = Math.floor(z / s); return px >= 0 && pz >= 0 && px < w && !!st.lot.owned[pz * w + px]; };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (own(x + 0.5, z + 0.5)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
  const H = (st.lot.height ?? 6) - 0.75, ep = entrancePoints(st), n = ep.normal, side = Math.abs(n.x) > 0;
  // two strings of flags across the reception end of the room
  for (let k = 0; k < 2; k++) {
    const d = 3.2 + k * 3.4, ax = side ? ep.door.x - n.x * d : x0 + 0.15, az = side ? z0 + 0.15 : ep.door.z - n.z * d, bx = side ? ax : x1 - 0.15, bz = side ? z1 - 0.15 : az, L = Math.hypot(bx - ax, bz - az), node = new TransformNode('bunting', scene); node.parent = root;
    if (!own((ax + bx) / 2, (az + bz) / 2)) { node.dispose(); continue; }
    const loops = Math.max(2, Math.round(L / 6)), y = (t: number) => H - 0.62 * (1 - (2 * ((t * loops) % 1) - 1) ** 2);
    make((pb) => {
      const P = (t: number): [number, number, number] => [ax + (bx - ax) * t, y(t), az + (bz - az) * t], N = loops * 12;
      for (let i = 0; i < N; i++) { const a = P(i / N), b = P((i + 0.999) / N); pb.strut(a[0], a[1], a[2], b[0], b[1], b[2], 0.012, PARTY[3]); }
      const F = Math.round(L / 0.42);
      for (let i = 1; i < F; i++) {
        const p = P(i / F), m = MeshBuilder.CreateCylinder('p', { height: 0.3, diameterTop: 0.3, diameterBottom: 0.004, tessellation: 4 }, scene), lean = Math.sin(i * 2.7) * 0.16;
        m.rotation.y = Math.PI / 4; m.bakeCurrentTransformIntoVertices(); m.scaling.set(side ? 0.05 : 1, 1, side ? 1 : 0.05); m.rotation.set(side ? 0 : lean, 0, side ? lean : 0); m.position.set(p[0], p[1] - 0.15, p[2]); m.bakeCurrentTransformIntoVertices(); pb.col(m, PARTY[i % PARTY.length]);
      }
    }, node); strings.push(node);
  }
  // balloons either side of the door, tied to a little weight
  const r = side ? { x: 0, z: 1 } : { x: 1, z: 0 };
  for (const s of [-1, 1]) {
    const bx = ep.door.x - n.x * 1.0 + r.x * s * 1.65, bz = ep.door.z - n.z * 1.0 + r.z * s * 1.65; if (!sim.nav.walkableW(bx, bz) || st.objects.some((o) => o.type.includes('desk') && Math.hypot(o.x + 0.5 - bx, o.z + 0.5 - bz) < 3.2)) continue;
    make((pb) => { pb.cyl(0, 0, 0, 0.09, 0.09, PARTY[2], 18, 0.07); hoop(pb, 0, 0.09, 0, 0.07, 0.012, PARTY[3], 14); }, root, bx, 0, bz);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283 + s, node = new TransformNode('balloon', scene); node.parent = root; node.position.set(bx, 0.08, bz); const lx = Math.cos(a) * 0.24, lz = Math.sin(a) * 0.24, y = 1.72 + (i % 3) * 0.22, c = PARTY[(i * 2 + (s > 0 ? 1 : 0)) % PARTY.length];
      make((pb) => { pb.oval(lx, y, lz, 0.33, 0.4, 0.33, c); pb.cyl(lx, lz, y - 0.235, y - 0.19, 0.028, c, 10, 0.012); pb.strut(0, 0, 0, lx, y - 0.22, lz, 0.005, PARTY[3]); }, node); balloons.push({ node, at: i * 1.3 + s });
    }
  }
  return { root, step(t: number) { for (const b of balloons) { b.node.rotation.x = Math.sin(t * 0.8 + b.at) * 0.035; b.node.rotation.z = Math.cos(t * 0.63 + b.at * 1.7) * 0.035; } strings.forEach((q, i) => { q.position.y = Math.sin(t * 0.7 + i * 2) * 0.014; }); } };
}

export class Occasions {
  private lamb: Lamb | null = null; private pan: TransformNode | null = null; private party: ReturnType<typeof opening> | null = null; private t = 0; private puff = 0; private laid = -1;
  constructor(private scene: Scene, private mats: MatLib, private shadow: ShadowGenerator, private smoke: (x: number, y: number, z: number) => void) {}
  get lambAt() { return this.lamb?.at ?? null; }
  step(dt: number, sim: Sim) {
    const st = sim.st, t = town(st); this.t += dt;
    const here = t.lamb !== undefined && t.lamb >= st.day, lead = here ? friendAgent(sim, 'puffer') : undefined;
    if (here && !this.lamb) { const e = entrancePoints(st).inside; this.lamb = new Lamb(this.scene, this.mats, lead && lead.anim !== 'climb' ? { x: lead.x + 0.5, z: lead.z + 0.5 } : e, this.shadow); }
    if (!here && this.lamb) { this.lamb.dispose(); this.lamb = null; }
    this.lamb?.step(dt, lead, (x, z) => sim.nav.heightAt(x, z), () => { const a = this.lamb!.at; sim.sound('baa', a.x, a.z); });
    const cooking = t.paella === st.day;
    if (cooking && !this.pan) { const m = this.pan = pan(this.scene, this.mats, this.shadow), p = panAt(st); m.position.set(p.x, 0, p.z); }
    if (!cooking && this.pan) { this.pan.dispose(); this.pan = null; }
    if (this.pan && dt > 0 && (this.puff -= dt) < 0) { this.puff = 0.22; const p = this.pan.position; this.smoke(p.x + (Math.random() - 0.5) * 0.6, 0.85, p.z + (Math.random() - 0.5) * 0.6); }
    // bunting stays up for the first two days, and is hung again if the room changes shape
    const fresh = st.day < 2 && st.walls.length > 0; if (this.party && (!fresh || this.laid !== sim.layoutVersion)) { this.party.root.dispose(); this.party = null; }
    if (fresh && !this.party) { this.party = opening(this.scene, this.mats, sim, this.shadow); this.laid = sim.layoutVersion; }
    this.party?.step(this.t);
  }
  reset() { this.lamb?.dispose(); this.lamb = null; this.pan?.dispose(); this.pan = null; this.party?.root.dispose(); this.party = null; }
}
