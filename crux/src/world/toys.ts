// Things to click on: the gym cat, a pigeon that got in, the golden hold, and the mirrorball
// that comes down when the place is buzzing.
import { Color3, DynamicTexture, Matrix, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, type Mesh, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { PB, type C } from './props';
import { hoop, maker } from './occasions';
import type { MatLib } from '../engine/materials';
import type { Sim } from '../sim/sim';
import { buzzing, findGold, petCat, shoo } from '../sim/play';
import { town } from '../sim/town';
import { NAV_RES } from '../sim/nav';
import { wallBase, wallFrame } from '../climbing/wallFrame';
import { clamp } from '../util/math';

const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);
const ease = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };

// ---------------------------------------------------------------- the cat
const FUR: C = [0.88, 0.55, 0.26], FUR2: C = [0.72, 0.39, 0.16], CREAM: C = [0.97, 0.93, 0.86], NOSE: C = [0.86, 0.5, 0.47], INK: C = [0.1, 0.1, 0.11], EYE: C = [0.55, 0.72, 0.35], TEAL: C = [0.16, 0.5, 0.52];
export class Cat {
  readonly root: TransformNode; private body: TransformNode; private head: TransformNode; private legs: Mesh[] = []; private tail: TransformNode[] = []; private lids: Mesh;
  private path: number[] = []; private at = 0; private x: number; private z: number; private y = 0; private yaw = 0; private t = Math.random() * 9; private rest = 3; private mood: 'sleep' | 'sit' = 'sit'; private low = 0; private up = 0; private happy = 0;
  constructor(scene: Scene, mats: MatLib, at: { x: number; z: number }, shadow?: ShadowGenerator) {
    this.root = new TransformNode('cat', scene); this.body = new TransformNode('cat body', scene); this.body.parent = this.root; this.head = new TransformNode('cat head', scene); this.head.parent = this.body; this.head.position.set(0, 0.275, 0.2); this.root.scaling.setAll(1.15);
    const make = maker(scene, mats, shadow);
    make((pb) => { pb.model('cat_body', 0, 0, 0); hoop(pb, 0, 0.259, 0.172, 0.062, 0.013, TEAL, 24); pb.sphere(0, 0.226, 0.232, 0.012, [0.93, 0.74, 0.3]); }, this.body);
    make((pb) => {
      pb.model('cat_head', 0, 0, 0);
      for (const s of [-1, 1]) { pb.oval(s * 0.037, 0.046, 0.0765, 0.03, 0.034, 0.02, EYE); pb.oval(s * 0.038, 0.046, 0.0862, 0.012, 0.028, 0.006, INK); pb.sphere(s * 0.034, 0.055, 0.0885, 0.0034, CREAM); for (let i = 0; i < 3; i++) pb.strut(s * 0.03, 0.004 - i * 0.006, 0.096, s * 0.105, 0.016 - i * 0.015, 0.082, 0.0016, CREAM); }
      pb.oval(0, 0.018, 0.1, 0.019, 0.013, 0.012, NOSE);
    }, this.head);
    this.lids = make((pb) => { for (const s of [-1, 1]) pb.oval(s * 0.038, 0.046, 0.083, 0.04, 0.042, 0.022, FUR); }, this.head);
    for (const [s, f] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) this.legs.push(make((pb) => { pb.model('cat_leg', 0, 0, 0); }, this.body, s * 0.048, 0.17, f * 0.125));
    let p: TransformNode = this.body; for (let i = 0; i < 7; i++) { const n = new TransformNode('cat tail', scene); n.parent = p; n.position.set(0, i ? 0 : 0.235, i ? -0.052 : -0.19); make((pb) => { pb.oval(0, 0, -0.026, 0.044 - i * 0.002, 0.044 - i * 0.002, 0.078, i === 6 ? CREAM : i % 2 ? FUR2 : FUR); }, n); this.tail.push(n); p = n; }
    this.x = at.x; this.z = at.z;
  }
  get pos() { return { x: this.x, y: this.y + 0.25, z: this.z }; }
  purr() { this.happy = 3; this.up = 0; }
  step(dt: number, sim: Sim) {
    this.t += dt; const moving = this.at * 2 < this.path.length;
    if (moving) {
      const tx = this.path[this.at * 2], tz = this.path[this.at * 2 + 1], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), m = Math.min(d, dt * 0.95 * (1 - this.low));
      if (d < 0.08) this.at++; else { this.x += (dx / d) * m; this.z += (dz / d) * m; this.yaw = turn(this.yaw, Math.atan2(dx, dz), dt * 6); }
    } else if ((this.rest -= dt) < 0 && this.happy <= 0) {
      // the warmest place is usually a mat somebody else wants
      let gx = this.x + (Math.random() - 0.5) * 12, gz = this.z + (Math.random() - 0.5) * 12; const nap = Math.random() < 0.6 && sim.st.walls.length > 0;
      if (nap) { const w = sim.st.walls[Math.floor(Math.random() * sim.st.walls.length)], b = wallBase(wallFrame(w), w.width * Math.random(), undefined, 1.4 + Math.random() * 0.9); gx = b.x; gz = b.z; }
      if (sim.nav.walkableW(gx, gz)) { const p = sim.nav.findPath(this.x, this.z, gx, gz); if (p?.length) { this.path = p; this.at = 0; } }
      this.mood = nap ? 'sleep' : 'sit'; this.rest = nap ? 25 + Math.random() * 45 : 6 + Math.random() * 12;
    }
    this.happy = Math.max(0, this.happy - dt);
    const asleep = !moving && this.mood === 'sleep' && this.happy <= 0, sits = !moving && !asleep;
    this.low += ((asleep ? 1 : 0) - this.low) * Math.min(1, dt * 2.2); this.up += ((sits ? 1 : 0) - this.up) * Math.min(1, dt * 3);
    this.y += (sim.nav.heightAt(this.x, this.z) - this.y) * Math.min(1, dt * 8); this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw;
    const L = this.low, U = this.up, k = this.t * 10, w = moving ? 1 - L : 0;
    this.body.position.y = -L * 0.105 - U * 0.012 + Math.abs(Math.sin(k)) * 0.008 * w + Math.sin(this.t * 1.6) * 0.003 * L; this.body.rotation.x = -U * 0.62; this.body.rotation.z = L * 0.12; this.body.position.z = -U * 0.02;
    this.legs.forEach((l, i) => { const front = i < 2; l.rotation.x = Math.sin(k + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 * w + (front ? -1.35 * L + 0.62 * U : 1.3 * L - 0.95 * U); l.scaling.y = 1 - 0.35 * L - (front ? -0.25 * U : 0.4 * U); });
    this.head.rotation.x = U * 0.6 + L * 0.42; this.head.position.y = 0.275 - L * 0.07; this.head.rotation.y = L * 0.55 + sits01(sits) * Math.sin(this.t * 0.5) * 0.5; this.head.rotation.z = L * 0.25 + (this.happy > 0 ? Math.sin(this.t * 5) * 0.14 : 0);
    this.lids.setEnabled(asleep || this.happy > 0 || Math.sin(this.t * 0.83) > 0.985);
    this.tail.forEach((n, i) => { n.rotation.y = L * 0.52 + U * 0.42 + (1 - L) * Math.sin(this.t * 1.7 - i * 0.55) * 0.2; n.rotation.x = i ? (w ? -0.13 : 0) : w * 1.0 + U * 0.62; });
  }
  dispose() { this.root.dispose(false, false); }
}
const sits01 = (b: boolean) => (b ? 1 : 0);

// ---------------------------------------------------------------- the pigeon
const GREY: C = [0.56, 0.6, 0.66], DARK: C = [0.27, 0.3, 0.36], NECK: C = [0.22, 0.5, 0.42], NECK2: C = [0.48, 0.32, 0.56], PINK: C = [0.86, 0.45, 0.4], ORANGE: C = [0.95, 0.5, 0.15];
export class Bird {
  readonly root: TransformNode; private head: TransformNode; private wings: Mesh[] = []; private n = -1; private from = new Vector3(); private to = new Vector3(); private k = 1; private span = 1; private t = 0; private yaw = 0;
  constructor(scene: Scene, mats: MatLib, start: { x: number; y: number; z: number }, shadow?: ShadowGenerator) {
    this.root = new TransformNode('pigeon', scene); this.root.scaling.setAll(1.5); this.head = new TransformNode('pigeon head', scene); this.head.parent = this.root; this.head.position.set(0, 0.2, 0.085); this.root.position.set(start.x, start.y, start.z);
    const make = maker(scene, mats, shadow);
    make((pb) => { pb.model('pigeon_body', 0, 0, 0);
      for (const s of [-1, 1]) { pb.strut(s * 0.03, 0.07, 0.01, s * 0.032, 0.008, 0.02, 0.009, PINK); for (const q of [-0.5, 0, 0.5]) pb.strut(s * 0.032, 0.006, 0.02, s * 0.032 + Math.sin(q) * 0.034, 0.004, 0.02 + Math.cos(q) * 0.036, 0.007, PINK); } }, this.root);
    make((pb) => { pb.model('pigeon_head', 0, 0, 0); for (const s of [-1, 1]) { pb.sphere(s * 0.028, 0.028, 0.026, 0.0095, ORANGE); pb.sphere(s * 0.0325, 0.028, 0.0275, 0.0055, INK); } }, this.head);
    for (const s of [-1, 1]) this.wings.push(make((pb) => { pb.model('pigeon_wing', 0, 0, 0, { k: [s, 1, 1] }); }, this.root, s * 0.062, 0.14, 0.02));
  }
  get pos() { return this.root.position; }
  step(dt: number, p: { x: number; y: number; z: number; n: number }) {
    this.t += dt; if (p.n !== this.n) { this.n = p.n; this.from.copyFrom(this.root.position); this.to.set(p.x, p.y, p.z); this.k = 0; this.span = Math.max(1.2, Vector3.Distance(this.from, this.to) / 4.4); }
    const air = this.k < 1; this.k = Math.min(1, this.k + dt / this.span);
    if (air) {
      const e = ease(this.k), P = this.root.position; Vector3.LerpToRef(this.from, this.to, e, P); P.y += Math.sin(this.k * Math.PI) * 1.0; P.x += Math.sin(this.k * 9) * 0.35 * Math.sin(this.k * Math.PI);
      this.yaw = turn(this.yaw, Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z), dt * 7); this.root.rotation.set(-0.25 * Math.sin(this.k * Math.PI * 2), this.yaw, Math.sin(this.t * 3) * 0.15);
    } else { if (Math.sin(this.t * 0.7) > 0.97) this.yaw += dt * 4; this.root.rotation.set(0, this.yaw, 0); }
    const f = Math.sin(this.t * 30); this.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = air ? s * (1.35 + f * 0.75) : s * 0.06; w.scaling.set(1, air ? 2.3 : 1, 1); });
    // the walk without the walking
    const bob = air ? 0 : Math.max(0, Math.sin(this.t * 5.5)) * (Math.sin(this.t * 0.6) > -0.3 ? 1 : 0); this.head.position.z = 0.085 + bob * 0.03; this.head.rotation.y = air ? 0 : Math.sin(this.t * 0.9) * 0.9; this.head.rotation.z = air ? 0 : Math.sin(this.t * 0.55) * 0.3;
  }
  dispose() { this.root.dispose(false, false); }
}

// ---------------------------------------------------------------- the mirrorball
const LIGHTS = ['#ffd27a', '#8fe3ff', '#ff9fc4', '#c9ffb0', '#fff4dc'];
class Ball {
  private root: TransformNode; private ball: Mesh; private cord: Mesh; private spots: { m: Mesh; dirs: Vector3[]; buf: Float32Array }[] = []; private k = 0; private t = 0;
  constructor(scene: Scene, mats: MatLib, private box: { x0: number; x1: number; z0: number; z1: number; h: number }, shadow?: ShadowGenerator) {
    const r = this.root = new TransformNode('mirrorball', scene); r.position.set((box.x0 + box.x1) / 2, box.h, (box.z0 + box.z1) / 2);
    const pb = new PB(scene), R = 0.42;
    pb.sphere(0, 0, 0, R * 0.965, [0.35, 0.37, 0.42]);
    for (let j = 1; j < 14; j++) { const v = (j / 14) * Math.PI, y = Math.cos(v) * R, q = Math.sin(v) * R, n = Math.max(6, Math.round((q * 6.283) / 0.1)); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + j * 0.2, tile = MeshBuilder.CreateBox('t', { width: 0.086, height: 0.084, depth: 0.012 }, scene), g = 0.62 + 0.38 * Math.abs(Math.sin(i * 12.9 + j * 78.2)); tile.rotation.set(-(Math.PI / 2 - v), Math.PI / 2 - a, 0); tile.position.set(Math.cos(a) * q, y, Math.sin(a) * q); tile.bakeCurrentTransformIntoVertices(); pb.col(tile, [g, g, g * 1.02]); } }
    pb.cyl(0, 0, R * 0.95, R + 0.09, 0.07, INK, 16); this.ball = pb.build('mirrorball'); this.ball.material = mats.get('chrome'); this.ball.parent = r; this.ball.isPickable = false; shadow?.addShadowCaster(this.ball);
    const c = new PB(scene); c.cyl(0, 0, 0, 1, 0.012, INK, 8); this.cord = c.build('cord'); this.cord.material = mats.get('joinery'); this.cord.parent = r; this.cord.isPickable = false;
    LIGHTS.forEach((h, c0) => {
      // a soft round spot in each colour, black at the rim so it adds nothing there
      const tex = new DynamicTexture('glint', 64, scene, true), x = tex.getContext() as CanvasRenderingContext2D, g = x.createRadialGradient(32, 32, 1, 32, 32, 31), c = Color3.FromHexString(h), at = (k: number) => `rgb(${[c.r, c.g, c.b].map((v) => Math.round(v * k * 255)).join()})`; g.addColorStop(0, at(0.62)); g.addColorStop(0.55, at(0.5)); g.addColorStop(0.85, at(0.1)); g.addColorStop(1, '#000'); x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); x.fillStyle = g; x.fillRect(0, 0, 64, 64); tex.update();
      const m = MeshBuilder.CreatePlane('glints', { size: 1 }, scene), mat = new StandardMaterial('glints', scene); mat.disableLighting = true; mat.emissiveTexture = tex; mat.diffuseColor = mat.specularColor = Color3.Black(); mat.emissiveColor = Color3.Black(); mat.alphaMode = 1; mat.alpha = 0.99; mat.disableDepthWrite = true; mat.backFaceCulling = false; mat.zOffset = -3; m.material = mat; m.isPickable = false; m.alwaysSelectAsActiveMesh = true; m.parent = null;
      const dirs: Vector3[] = []; for (let i = 0; i < 34; i++) { const q = i * 5 + c0, v = -0.97 + 1.2 * ((q * 0.754877) % 1), a = ((q * 0.569840) % 1) * 6.2832, s = Math.sqrt(1 - Math.min(1, v * v)); dirs.push(new Vector3(Math.cos(a) * s, v, Math.sin(a) * s)); }
      this.spots.push({ m, dirs, buf: new Float32Array(34 * 16) });
    });
  }
  /** returns false once it is back up and can be put away */
  step(dt: number, on: boolean) {
    this.t += dt; this.k = clamp(this.k + (on ? dt : -dt) / 2.6, 0, 1); const e = ease(this.k), drop = e * Math.min(1.5, this.box.h * 0.26), cy = this.box.h - drop; if (!on && this.k <= 0) return false;
    this.ball.position.y = -drop; this.ball.rotation.y = this.t * 0.5; this.cord.position.y = -drop + 0.45; this.cord.scaling.y = Math.max(0.01, drop + 0.6);
    const B = this.box, cx = this.root.position.x, cz = this.root.position.z, sc = new Vector3(), pos = new Vector3(), rot = new Quaternion(), M = new Matrix(), ca = Math.cos(this.t * 0.24), sa = Math.sin(this.t * 0.24);
    this.spots.forEach((s, c0) => {
      s.dirs.forEach((d, i) => {
        const x = d.x * ca - d.z * sa, z = d.x * sa + d.z * ca, y = d.y; let t = y < 0 ? (cy - 0.035) / -y : 1e9, wall = 0;
        const tx = x > 0 ? (B.x1 - 0.16 - cx) / x : x < 0 ? (B.x0 + 0.16 - cx) / x : 1e9, tz = z > 0 ? (B.z1 - 0.16 - cz) / z : z < 0 ? (B.z0 + 0.16 - cz) / z : 1e9; if (tx < t) { t = tx; wall = 1; } if (tz < t) { t = tz; wall = 2; }
        pos.set(cx + x * t, cy + y * t, cz + z * t); const far = 0.17 + t * 0.028, tw = 0.6 + 0.4 * Math.sin(this.t * 2 + i * 1.7 + c0), hide = pos.y > B.h + 0.2 ? 0 : 1; sc.setAll(far * tw * e * hide * 1.7);
        Quaternion.RotationYawPitchRollToRef(wall === 1 ? Math.PI / 2 : 0, wall ? 0 : Math.PI / 2, 0, rot); Matrix.ComposeToRef(sc, rot, pos, M); M.copyToArray(s.buf, i * 16);
      });
      s.m.thinInstanceSetBuffer('matrix', s.buf, 16, false);
    });
    return true;
  }
  dispose() { this.root.dispose(false, false); for (const s of this.spots) { s.m.material?.dispose(false, true); s.m.dispose(); } }
}

export class Toys {
  private cat: Cat | null = null; private bird: Bird | null = null; private gold: TransformNode | null = null; private goldAt = ''; private ball: Ball | null = null; private t = 0;
  constructor(private scene: Scene, private mats: MatLib, private shadow: ShadowGenerator, private puff: (x: number, y: number, z: number) => void) {}
  step(dt: number, sim: Sim, box: { x0: number; x1: number; z0: number; z1: number; h: number }) {
    const st = sim.st; this.t += dt;
    if (town(st).cat && !this.cat) { const c = sim.nav.nearestWalkable((box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2, 14); if (c) this.cat = new Cat(this.scene, this.mats, { x: (c[0] + 0.5) * NAV_RES, z: (c[1] + 0.5) * NAV_RES }, this.shadow); }
    if (!town(st).cat && this.cat) { this.cat.dispose(); this.cat = null; }
    this.cat?.step(dt, sim);
    const p = sim.pigeon; if (p && !this.bird) this.bird = new Bird(this.scene, this.mats, { x: (box.x0 + box.x1) / 2, y: 2.4, z: box.z1 }, this.shadow);
    if (!p && this.bird) { this.bird.dispose(); this.bird = null; }
    if (p) this.bird!.step(dt, p);
    const g = sim.gold, key = g ? `${g.x},${g.y},${g.z}` : '';
    if (key !== this.goldAt) {
      this.goldAt = key; this.gold?.dispose(false, false); this.gold = null;
      if (g) {
        const n = this.gold = new TransformNode('golden hold', this.scene), pb = new PB(this.scene), G: C = [0.98, 0.72, 0.16];
        // a five-pointed jug
        pb.oval(0, 0, 0.045, 0.15, 0.15, 0.11, G); for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i / 5) * 6.2832; pb.strut(0, 0, 0.03, Math.cos(a) * 0.115, Math.sin(a) * 0.115, 0.026, 0.066, G); pb.sphere(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0.026, 0.033, G); }
        pb.sphere(0, 0, 0.1, 0.014, [0.45, 0.32, 0.1]); const m = pb.build('golden hold'); m.material = this.mats.get('joinery'); m.parent = n; m.isPickable = false; this.shadow.addShadowCaster(m);
        n.position.set(g.x, g.y, g.z); n.rotationQuaternion = Quaternion.FromLookDirectionLH(new Vector3(g.nx, g.ny, g.nz), Vector3.Up());
      }
    }
    if (g && dt > 0 && Math.random() < dt * 0.35) this.puff(g.x + g.nx * 0.15, g.y, g.z + g.nz * 0.15);
    const on = buzzing(sim); if (on && !this.ball) this.ball = new Ball(this.scene, this.mats, box, this.shadow);
    if (this.ball && !this.ball.step(dt, on)) { this.ball.dispose(); this.ball = null; }
  }
  /** Was one of these clicked? */
  poke(sim: Sim, sx: number, sy: number, screen: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean }, touch: boolean): boolean {
    const near = (p: { x: number; y: number; z: number } | null | undefined, r: number) => { if (!p) return false; const q = screen(p.x, p.y, p.z); return q.visible && Math.hypot(q.x - sx, q.y - sy) < r * (touch ? 1.5 : 1); };
    if (this.bird && sim.pigeon && !sim.pigeon.go && near({ x: this.bird.pos.x, y: this.bird.pos.y + 0.18, z: this.bird.pos.z }, 30)) { shoo(sim); return true; }
    if (sim.gold && near(sim.gold, 20)) { findGold(sim); return true; }
    if (this.cat && near(this.cat.pos, 22)) { this.cat.purr(); const c = this.cat.pos; petCat(sim, c.x, c.z); return true; }
    return false;
  }
  get birdAt() { return this.bird?.pos ?? null; } get catAt() { return this.cat?.pos ?? null; }
  reset() { this.cat?.dispose(); this.cat = null; this.bird?.dispose(); this.bird = null; this.gold?.dispose(false, false); this.gold = null; this.goldAt = ''; this.ball?.dispose(); this.ball = null; }
}
