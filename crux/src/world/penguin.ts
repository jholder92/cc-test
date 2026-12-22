// Ice Tee. Walks about the freezer room, has a look at people, and now and then goes for a slide.
import { TransformNode, type Mesh, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { PB, type C } from './props';
import type { MatLib } from '../engine/materials';
import { clamp } from '../util/math';

const INK: C = [0.13, 0.15, 0.2], BELLY: C = [0.96, 0.95, 0.91], BEAK: C = [0.95, 0.55, 0.16], CHEEK: C = [0.97, 0.78, 0.32], CORD: C = [0.12, 0.45, 0.48];
export class Penguin {
  readonly root: TransformNode; private body: TransformNode; private wings: Mesh[] = []; private feet: Mesh[] = [];
  private x: number; private z: number; private yaw = 0; private tx: number; private tz: number; private wait = 2; private slide = 0; private t = 0; private lie = 0;
  constructor(scene: Scene, mats: MatLib, parent: TransformNode, private W: number, private D: number, shadow?: ShadowGenerator) {
    this.root = new TransformNode('penguin', scene); this.root.parent = parent; this.body = new TransformNode('penguin body', scene); this.body.parent = this.root; this.root.scaling.setAll(1.25);
    const make = (f: (pb: PB) => void, at: TransformNode, x = 0, y = 0, z = 0) => { const pb = new PB(scene); f(pb); const m = pb.build('penguin'); m.material = mats.get('joinery'); m.parent = at; m.position.set(x, y, z); m.isPickable = false; m.receiveShadows = true; m.setEnabled(true); shadow?.addShadowCaster(m); return m; };
    make((pb) => {
      pb.oval(0, 0.25, 0, 0.3, 0.42, 0.27, INK); pb.oval(0, 0.23, 0.035, 0.255, 0.37, 0.24, BELLY); pb.oval(0, 0.47, 0.005, 0.2, 0.2, 0.2, INK);
      for (const s of [-1, 1]) { pb.oval(s * 0.05, 0.462, 0.052, 0.085, 0.11, 0.11, BELLY); pb.sphere(s * 0.047, 0.487, 0.098, 0.0135, INK); pb.sphere(s * 0.043, 0.492, 0.109, 0.0045, BELLY); pb.oval(s * 0.078, 0.425, 0.052, 0.035, 0.05, 0.05, CHEEK); }
      pb.oval(0, 0.455, 0.12, 0.05, 0.035, 0.09, BEAK); pb.oval(0, 0.08, -0.125, 0.09, 0.05, 0.1, INK);
      // the lanyard, which is too long
      for (const s of [-1, 1]) { pb.strut(s * 0.075, 0.385, 0.03, s * 0.055, 0.32, 0.135, 0.008, CORD); pb.strut(s * 0.055, 0.32, 0.135, 0.0, 0.19, 0.163, 0.008, CORD); } pb.box(-0.032, 0.115, 0.158, 0.032, 0.195, 0.166, BELLY); pb.box(-0.022, 0.15, 0.166, 0.004, 0.185, 0.168, CORD);
    }, this.body);
    for (const s of [-1, 1]) { this.wings.push(make((pb) => { pb.oval(s * 0.012, -0.11, 0, 0.035, 0.25, 0.1, INK); }, this.body, s * 0.142, 0.35, 0)); this.feet.push(make((pb) => { pb.oval(0, 0.014, 0.03, 0.09, 0.03, 0.13, BEAK); }, this.root, s * 0.062, 0, 0.02)); }
    this.x = this.tx = W * 0.35; this.z = this.tz = D * 0.62;
  }
  step(dt: number, people: { x: number; z: number }[]) {
    this.t += dt; const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz); let sp = 0;
    if ((this.wait -= dt) < 0 && d < 0.05) {
      for (let i = 0; i < 12; i++) { const x = 0.5 + Math.random() * (this.W - 1.9), z = 1.05 + Math.random() * Math.max(0.1, this.D - 1.75); if (people.every((p) => Math.hypot(p.x - x, p.z - z) > 0.7)) { this.tx = x; this.tz = z; break; } }
      this.wait = 2 + Math.random() * 5; this.slide = Math.random() < 0.3 ? 1 : 0;
    } else if (d >= 0.05) {
      const want = Math.atan2(dx, dz); let q = want - this.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); this.yaw += clamp(q, -3 * dt, 3 * dt);
      const blocked = people.some((p) => Math.hypot(p.x - this.x - Math.sin(this.yaw) * 0.35, p.z - this.z - Math.cos(this.yaw) * 0.35) < 0.4);
      if (blocked) { this.tx = this.x; this.tz = this.z; } else if (Math.abs(q) < 0.6) { sp = this.slide ? 1.05 : 0.27; const m = Math.min(d, sp * dt); this.x += (dx / d) * m; this.z += (dz / d) * m; }
    } else {
      // somebody to look at
      const p = people.reduce((b, q) => (!b || Math.hypot(q.x - this.x, q.z - this.z) < Math.hypot(b.x - this.x, b.z - this.z) ? q : b), null as { x: number; z: number } | null);
      const want = p ? Math.atan2(p.x - this.x, p.z - this.z) : Math.sin(this.t * 0.3) * 0.6; let q = want - this.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); this.yaw += clamp(q, -1.4 * dt, 1.4 * dt); this.slide = 0;
    }
    this.lie += ((this.slide && d > 0.12 ? 1 : 0) - this.lie) * Math.min(1, dt * 7); const L = this.lie, gait = this.t * 9.5, walk = sp > 0 && !this.slide ? 1 : 0;
    this.root.position.set(this.x, 0.045, this.z); this.root.rotation.y = this.yaw;
    this.body.rotation.set(L * 1.42, 0, walk * 0.16 * Math.sin(gait) * (1 - L)); this.body.position.y = 0.02 + L * 0.1 + walk * 0.012 * Math.abs(Math.sin(gait));
    this.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = s * (0.22 + walk * 0.35 + L * 0.8 + (!walk && Math.sin(this.t * 0.9) > 0.93 ? 0.6 + 0.4 * Math.sin(this.t * 24) : 0)); });
    this.feet.forEach((f, i) => { const k = Math.sin(gait + (i ? 0 : Math.PI)) * walk; f.position.set((i ? 1 : -1) * 0.062, Math.max(0, k) * 0.03 + L * 0.06, 0.02 + k * 0.03 - L * 0.16); f.rotation.x = L * 1.3; });
  }
  dispose() { this.root.dispose(false, false); }
}
