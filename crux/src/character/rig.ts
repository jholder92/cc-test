// Pose solver for the human rig: forward kinematics, analytic two-bone IK,
// aim constraints and torso shaping. All work is done in character space
// (root at the feet, facing +Z); the Babylon mesh carries the world transform.
import { V3, Q, clamp } from '../util/math';
import { B, BONE_COUNT, PARENT, JointLayout } from './skeletonDef';

const tmpV = [new V3(), new V3(), new V3(), new V3(), new V3(), new V3()];
const tmpQ = [new Q(), new Q(), new Q()];
const DEG = Math.PI / 180;

/** Human joint ranges of motion used by the solver (radians). */
export const LIM = {
  spine: 55 * DEG,                  // total bend/twist between pelvis and ribcage
  hipFlex: 135 * DEG, hipExt: 25 * DEG, hipAbd: 85 * DEG, hipAdd: 30 * DEG,
  hipOut: 80 * DEG, hipIn: 35 * DEG,  // knee direction swing (hip external/internal rotation)
  shOut: 110 * DEG, shIn: 40 * DEG,   // elbow direction swing (shoulder rotation)
  kneeInner: 32 * DEG, elbowInner: 28 * DEG,
  wrist: 75 * DEG,
  dorsi: 25 * DEG, plantar: 50 * DEG,
};

/** Limit the angle between axis and dir; returns dir rotated toward axis if needed. */
function coneClamp(axis: V3, dir: V3, maxAng: number, out: V3, isMin = false) {
  const d = new V3().copy(dir).normalize();
  const c = clamp(d.dot(axis), -1, 1);
  const a = Math.acos(c);
  if (isMin ? a >= maxAng : a <= maxAng) return out.copy(d);
  const perp = d.addScaled(axis, -c);
  if (perp.lenSq() < 1e-8) perp.set(0, 0, 1).addScaled(axis, -axis.z);
  perp.normalize();
  return out.copy(axis).scale(Math.cos(maxAng)).addScaled(perp, Math.sin(maxAng)).normalize();
}

export class Rig {
  restOff: V3[] = [];
  restDir: V3[] = [];
  restUp: V3[] = [];
  restBasisInv: Q[] = [];
  len: number[] = [];
  local: Q[] = [];
  pelvisPos = new V3();
  restPelvis = new V3();
  wr: Q[] = [];
  wp: V3[] = [];
  armLen: number; foreLen: number; thighLen: number; shinLen: number;
  layout: JointLayout;
  restAnkle = [Math.PI / 2, Math.PI / 2];
  /** set by the mopping pose: where the mop head touches the floor and the handle direction */
  mopHead: V3 | null = null;
  mopDir = new V3(0, 1, 0);

  constructor(layout: JointLayout) {
    this.layout = layout;
    const J = layout.joints;
    const child: (V3 | null)[] = [];
    child[B.root] = J[B.pelvis]; child[B.pelvis] = J[B.spine]; child[B.spine] = J[B.chest]; child[B.chest] = J[B.neck];
    child[B.neck] = J[B.head]; child[B.head] = layout.headTop;
    child[B.clavL] = J[B.armL]; child[B.armL] = J[B.foreL]; child[B.foreL] = J[B.handL]; child[B.handL] = layout.handTipL;
    child[B.clavR] = J[B.armR]; child[B.armR] = J[B.foreR]; child[B.foreR] = J[B.handR]; child[B.handR] = layout.handTipR;
    child[B.thighL] = J[B.shinL]; child[B.shinL] = J[B.footL]; child[B.footL] = layout.toeL;
    child[B.thighR] = J[B.shinR]; child[B.shinR] = J[B.footR]; child[B.footR] = layout.toeR;
    for (let b = 0; b < BONE_COUNT; b++) {
      const p = PARENT[b];
      this.restOff[b] = p < 0 ? J[b].clone() : V3.sub(J[b], J[p]);
      const c = child[b]!;
      const d = V3.sub(c, J[b]);
      this.len[b] = d.len();
      d.normalize();
      this.restDir[b] = d;
      let up: V3;
      if (b === B.handL) up = new V3(1, 0, 0);
      else if (b === B.handR) up = new V3(-1, 0, 0);
      else if (b === B.footL || b === B.footR || b === B.clavL || b === B.clavR) up = new V3(0, 1, 0);
      else up = new V3(0, 0, 1);
      up.addScaled(d, -up.dot(d)).normalize();
      this.restUp[b] = up;
      const c3 = V3.cross(d, up);
      this.restBasisInv[b] = new Q().setFromBasis(d, up, c3).conj();
      this.local[b] = new Q();
      this.wr[b] = new Q();
      this.wp[b] = new V3();
    }
    this.restPelvis.copy(this.restOff[B.pelvis]);
    this.pelvisPos.copy(this.restPelvis);
    this.armLen = this.len[B.armL]; this.foreLen = this.len[B.foreL];
    this.thighLen = this.len[B.thighL]; this.shinLen = this.len[B.shinL];
    this.restAnkle[0] = Math.acos(clamp(this.restDir[B.shinL].dot(this.restDir[B.footL]), -1, 1));
    this.restAnkle[1] = Math.acos(clamp(this.restDir[B.shinR].dot(this.restDir[B.footR]), -1, 1));
    this.fk();
  }

  /** Elbows, knees and wrists remember where they were, so they swing round instead of flipping when the sum has two answers. */
  dt = 0;
  private was = [0, 1, 2, 3].map(() => ({ on: false, p: new V3(), w: 0 }));
  private now = [0, 1, 2, 3].map(() => ({ on: false, p: new V3(), w: 0 }));
  private wrist = [0, 1].map(() => ({ on: false, was: new Q(), now: new Q(), set: false }));
  forget() { for (const m of this.was) m.on = false; for (const m of this.wrist) m.on = false; }
  private commit() {
    for (let i = 0; i < 4; i++) { const a = this.was[i], b = this.now[i]; a.on = b.on; a.p.copy(b.p); a.w = b.w; b.on = false; }
    for (const m of this.wrist) { m.on = m.set; m.was.copy(m.now); m.set = false; }
  }
  /** Turn a joint's bend direction toward the wanted one, about the line of the limb. */
  private swingPole(i: number, dir: V3, pole: V3, frame: Q) {
    const a = this.was[i], b = this.now[i];
    let w = 0;
    if (a.on && this.dt > 0) {
      const p = new V3().copy(a.p).applyQ(frame); p.addScaled(dir, -p.dot(dir));
      if (p.lenSq() > 0.02) {
        p.normalize();
        const q = V3.cross(dir, p, new V3()), ang = Math.atan2(pole.dot(q), pole.dot(p)), k = 19;
        w = a.w;
        let left = Math.min(this.dt, 0.2), turn = 0;
        while (left > 1e-5) { const h = Math.min(left, 1 / 60); left -= h; w = clamp(w + (k * k * (ang - turn) - 2 * k * w) * h, -11, 11); turn += w * h; }
        pole = p.scale(Math.cos(turn)).addScaled(q, Math.sin(turn));
      }
    }
    b.on = true; b.w = w; b.p.copy(pole).applyQ(new Q().copy(frame).conj());
    return pole;
  }

  reset() {
    this.commit();
    this.mopHead = null;
    for (let b = 0; b < BONE_COUNT; b++) this.local[b].identity();
    this.pelvisPos.copy(this.restPelvis);
    this.fk();
  }

  fk() { for (let b = 0; b < BONE_COUNT; b++) this.updateBone(b); }

  updateBone(b: number) {
    const p = PARENT[b];
    if (p < 0) { this.wr[b].copy(this.local[b]); this.wp[b].copy(this.restOff[b]); return; }
    this.wr[b].mulQ(this.wr[p], this.local[b]);
    const off = b === B.pelvis ? this.pelvisPos : this.restOff[b];
    if (b === B.pelvis) this.wp[b].copy(this.wp[p]).add(tmpV[0].copy(off).applyQ(this.wr[p]));
    else this.wp[b].copy(this.wp[p]).add(tmpV[0].copy(off).applyQ(this.wr[p]));
  }

  /** Update a bone and all of its descendants (bones are topologically ordered). */
  updateFrom(b: number) {
    this.updateBone(b);
    for (let c = b + 1; c < BONE_COUNT; c++) {
      let p = PARENT[c];
      while (p > b) p = PARENT[p];
      if (p === b) this.updateBone(c);
    }
  }

  setWorldRot(b: number, q: Q) {
    const p = PARENT[b];
    this.local[b].copy(tmpQ[2].copy(this.wr[p]).conj()).mul(q);
    this.updateBone(b);
  }

  /** world rotation mapping the bone's rest direction onto dir, with roll from upHint */
  aimQ(b: number, dir: V3, upHint: V3, out: Q) {
    const d = tmpV[1].copy(dir).normalize();
    const u = tmpV[2].copy(upHint).addScaled(d, -upHint.dot(d));
    if (u.lenSq() < 1e-8) u.copy(this.restUp[b]).addScaled(d, -this.restUp[b].dot(d));
    u.normalize();
    const c = tmpV[3].crossVectors(d, u);
    out.setFromBasis(d, u, c).mul(this.restBasisInv[b]);
    return out;
  }

  aim(b: number, dir: V3, upHint: V3) {
    this.setWorldRot(b, this.aimQ(b, dir, upHint, tmpQ[0]));
  }

  /** Torso: pelvis frame and chest frame, with the spine bone interpolated. */
  torso(pelvisPos: V3, pelvisUp: V3, pelvisFwd: V3, chestUp: V3, chestFwd: V3) {
    this.pelvisPos.copy(pelvisPos);
    this.local[B.root].identity();
    this.updateBone(B.root);
    const qp = this.aimQ(B.pelvis, pelvisUp, pelvisFwd, new Q());
    this.local[B.pelvis].copy(qp);
    this.updateBone(B.pelvis);
    const qc = this.aimQ(B.chest, chestUp, chestFwd, new Q());
    // the spine can bend and twist only so far between pelvis and ribcage
    const rel = qp.clone().conj().mul(qc);
    const ang = 2 * Math.acos(clamp(Math.abs(rel.w), 0, 1));
    if (ang > LIM.spine) qc.copy(qp.clone().slerp(qc, LIM.spine / ang));
    const qs = qp.clone().slerp(qc, 0.5);
    this.setWorldRot(B.spine, qs);
    this.setWorldRot(B.chest, qc);
    // carry neck/head/clavicles/thighs with their parents
    this.updateFrom(B.neck);
    this.updateFrom(B.clavL); this.updateFrom(B.clavR);
    this.updateFrom(B.thighL); this.updateFrom(B.thighR);
  }

  /** Point head (and neck partially) toward a look direction in character space. */
  look(dir: V3, weight = 1, upHint?: V3) {
    const chestQ = this.wr[B.chest];
    const fwd = tmpV[4].set(0, 0, 1).applyQ(chestQ);
    const up = upHint ? upHint : tmpV[5].set(0, 1, 0).applyQ(chestQ);
    const d = new V3().copy(fwd).lerp(dir.clone().normalize(), clamp(weight, 0, 1)).normalize();
    // limit how far the head can turn relative to the chest
    const dot = d.dot(fwd);
    if (dot < 0.15) d.addScaled(fwd, 0.15 - dot).normalize();
    const neckDir = new V3().copy(up).addScaled(d, 0.08).normalize();
    this.aim(B.neck, neckDir, d);
    const headUp = new V3().copy(up).addScaled(d, -d.dot(up)).normalize();
    // head bone points up: aim up axis = headUp tilted, front = d
    this.aim(B.head, headUp, d);
  }

  /** Two-bone IK for an arm. side -1 = left, 1 = right. */
  armIK(side: number, target: V3, pole: V3, fingerDir?: V3, palmN?: V3, clavLift = 0) {
    const cl = side < 0 ? B.clavL : B.clavR;
    // clavicle elevation & protraction toward high targets
    const cw = this.wp[cl];
    const toT = V3.sub(target, cw, tmpV[0]);
    const chestUp = new V3(0, 1, 0).applyQ(this.wr[B.chest]);
    const elev = clamp(toT.clone().normalize().dot(chestUp), 0, 1) * 0.35 + clavLift;
    const rest = new V3().copy(this.restDir[cl]).applyQ(this.wr[B.chest]);
    const clavDir = rest.clone().addScaled(chestUp, elev).normalize();
    const chestFwd = new V3(0, 0, 1).applyQ(this.wr[B.chest]);
    clavDir.addScaled(chestFwd, clamp(toT.dot(chestFwd) * 0.12, -0.05, 0.12)).normalize();
    this.aim(cl, clavDir, chestUp);
    this.updateFrom(cl);
    const S = this.wp[cl + 1];
    const dir = V3.sub(target, S, new V3()).normalize();
    const p = this.swingPole(side < 0 ? 0 : 1, dir, this.limitPole(dir, pole, this.wr[B.chest], side, false), this.wr[B.chest]);
    this.twoBone(cl + 1, cl + 2, target, p, false);
    if (fingerDir && palmN) {
      // wrist: flexion/extension and deviation stay within ~75° of the forearm
      const fore = new V3().copy(this.restDir[cl + 2]).applyQ(this.wr[cl + 2]);
      this.aim(cl + 3, coneClamp(fore, fingerDir, LIM.wrist, tmpV[5]), palmN);
      const m = this.wrist[side < 0 ? 0 : 1], q = this.local[cl + 3];
      if (m.on && this.dt > 0) { const c = Math.min(1, Math.abs(q.x * m.was.x + q.y * m.was.y + q.z * m.was.z + q.w * m.was.w)), ang = 2 * Math.acos(c), k = Math.min(1 - Math.exp(-20 * this.dt), (10 * this.dt) / Math.max(1e-6, ang)); q.copy(new Q().copy(m.was).slerp(q, k)); this.updateBone(cl + 3); }
      m.now.copy(q); m.set = true;
    } else this.updateBone(cl + 3);
  }

  /** Feet never go through the floor: a leg that would is bent until the sole rests on it. */
  keepAbove(left: number, right = left) {
    for (const side of [-1, 1]) {
      const a = (side < 0 ? left : right) + 0.085 * this.layout.scaleY;
      const th = side < 0 ? B.thighL : B.thighR, f = this.wp[th + 2]; if (f.y >= a - 0.002) continue;
      const hip = this.wp[th], knee = this.wp[th + 1], pole = new V3((hip.x + f.x) / 2, (hip.y + f.y) / 2, (hip.z + f.z) / 2); V3.sub(knee, pole, pole);
      const front = new V3(0, 0, 1).applyQ(this.wr[B.pelvis]); front.y = 0; if (pole.lenSq() < 4e-4) pole.copy(front);
      const toe = new V3().copy(this.restDir[th + 2]).applyQ(this.wr[th + 2]); toe.y = Math.max(toe.y, -0.45); if (toe.x * toe.x + toe.z * toe.z < 0.05) toe.add(front);
      this.legIK(side, new V3(f.x, a, f.z), pole.addScaled(front, 0.06).normalize(), toe.normalize(), new V3(0, 1, 0.01));
    }
  }

  legIK(side: number, target: V3, pole: V3, toeDir?: V3, footUp?: V3) {
    const th = side < 0 ? B.thighL : B.thighR;
    const S = this.wp[th];
    const pq = this.wr[B.pelvis];
    const fwd = tmpV[3].set(0, 0, 1).applyQ(pq), up = tmpV[4].set(0, 1, 0).applyQ(pq), out = tmpV[5].set(side, 0, 0).applyQ(pq);
    // hip range of motion: flexion 135°, extension 25°, abduction 85°, adduction 30°
    const toT = V3.sub(target, S, new V3());
    const dist = toT.len();
    const d = toT.clone().scale(1 / Math.max(1e-6, dist));
    const df = d.dot(fwd), du = d.dot(up), dout = d.dot(out);
    let flex = Math.atan2(df, -du);
    let abd = Math.asin(clamp(dout, -1, 1));
    const flex2 = clamp(flex, -LIM.hipExt, LIM.hipFlex), abd2 = clamp(abd, -LIM.hipAdd, LIM.hipAbd);
    let tgt = target;
    if (flex2 !== flex || abd2 !== abd) {
      flex = flex2; abd = abd2;
      const c = Math.cos(abd);
      const nd = new V3().addScaled(fwd, Math.sin(flex) * c).addScaled(up, -Math.cos(flex) * c).addScaled(out, Math.sin(abd)).normalize();
      tgt = new V3().copy(S).addScaled(nd, dist);
      d.copy(nd);
    }
    const p = this.swingPole(side < 0 ? 2 : 3, d, this.limitPole(d, pole, pq, side, true), pq);
    this.twoBone(th, th + 1, tgt, p, true);
    if (toeDir) {
      // ankle: about 25° of dorsiflexion and 50° of plantarflexion from neutral
      const shin = new V3().copy(this.restDir[th + 1]).applyQ(this.wr[th + 1]);
      const neutral = this.restAnkle[side < 0 ? 0 : 1];
      const a = Math.acos(clamp(shin.dot(new V3().copy(toeDir).normalize()), -1, 1));
      let td = toeDir;
      const lo = neutral - LIM.dorsi, hi = neutral + LIM.plantar;
      if (a < lo || a > hi) td = coneClamp(shin, toeDir, a < lo ? lo : hi, new V3(), a < lo);
      this.aim(th + 2, td, footUp ?? new V3(0, 1, 0));
    } else this.updateBone(th + 2);
  }

  /**
   * Constrain the bend direction of a knee or elbow. The neutral direction is
   * where the joint points for this limb direction with no axial rotation
   * (knee forward when standing, up when the hip is flexed; elbow back when the
   * arm hangs, down when raised forward). Hip and shoulder rotation then allow a
   * limited swing around the limb axis, mostly outward.
   */
  private limitPole(dir: V3, pole: V3, frame: Q, side: number, isLeg: boolean) {
    const fwd = new V3(0, 0, 1).applyQ(frame), up = new V3(0, 1, 0).applyQ(frame), outw = new V3(side, 0, 0).applyQ(frame);
    const th = Math.atan2(dir.dot(fwd), -dir.dot(up));
    const N = isLeg
      ? new V3().addScaled(fwd, Math.cos(th)).addScaled(up, Math.sin(th))
      : new V3().addScaled(fwd, -Math.cos(th)).addScaled(up, -Math.sin(th));
    N.addScaled(dir, -N.dot(dir));
    if (N.lenSq() < 1e-6) N.copy(isLeg ? fwd : up.clone().scale(-1)).addScaled(dir, -(isLeg ? fwd : up).dot(dir) * (isLeg ? 1 : -1));
    N.normalize();
    const L = V3.cross(dir, N, new V3()).normalize();
    const ref = isLeg ? outw : outw.clone().addScaled(up, -0.5);
    if (L.dot(ref) < 0) L.scale(-1);
    const pn = new V3().copy(pole).addScaled(dir, -pole.dot(dir));
    if (pn.lenSq() < 1e-8) return N;
    pn.normalize();
    let phi = Math.atan2(pn.dot(L), pn.dot(N));
    phi = isLeg ? clamp(phi, -LIM.hipIn, LIM.hipOut) : clamp(phi, -LIM.shIn, LIM.shOut);
    return new V3().addScaled(N, Math.cos(phi)).addScaled(L, Math.sin(phi));
  }

  private twoBone(b1: number, b2: number, target: V3, pole: V3, isLeg: boolean) {
    const S = this.wp[b1];
    const l1 = this.len[b1], l2 = this.len[b2];
    const toT = V3.sub(target, S, new V3());
    let d = toT.len();
    // knees flex to ~150°, elbows to ~150°: the joint's inner angle never closes below ~30°
    const inner = isLeg ? LIM.kneeInner : LIM.elbowInner;
    const maxD = (l1 + l2) * 0.9995, minD = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(inner));
    d = clamp(d, minD, maxD);
    const dir = toT.normalize();
    const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const sinA = Math.sqrt(1 - cosA * cosA);
    const pn = new V3().copy(pole).addScaled(dir, -pole.dot(dir));
    if (pn.lenSq() < 1e-8) pn.set(0, 0, 1).addScaled(dir, -dir.z);
    pn.normalize();
    const E = new V3().copy(S).addScaled(dir, l1 * cosA).addScaled(pn, l1 * sinA);
    const T = new V3().copy(S).addScaled(dir, d);
    const d1 = V3.sub(E, S, new V3()).normalize();
    const d2 = V3.sub(T, E, new V3()).normalize();
    // the bend happens toward -pn for arms (elbow out at pole); the "front" axis of the
    // upper bone faces the inside of the bend for arms and the outside for legs.
    const inside = new V3().copy(pn).scale(-1).addScaled(d1, pn.dot(d1)).normalize();
    const up1 = isLeg ? inside.clone().scale(-1) : inside;
    this.aim(b1, d1, up1);
    const toS = V3.sub(S, E, new V3());
    const up2a = toS.addScaled(d2, -toS.dot(d2));
    let up2: V3;
    if (up2a.lenSq() < 1e-6) up2 = up1.clone(); else up2 = up2a.normalize();
    if (isLeg) up2.scale(-1);
    this.aim(b2, d2, up2);
  }

  /** world position of a joint (character space) */
  joint(b: number) { return this.wp[b]; }
  handTip(side: number, out = new V3()) {
    const h = side < 0 ? B.handL : B.handR;
    return out.copy(this.restDir[h]).applyQ(this.wr[h]).scale(this.len[h]).add(this.wp[h]);
  }
}

/** A snapshot of local rotations used for cross-fading between activities. */
export class PoseSnapshot {
  q: Q[] = [];
  pelvis = new V3();
  constructor() { for (let b = 0; b < BONE_COUNT; b++) this.q[b] = new Q(); }
  capture(r: Rig) { for (let b = 0; b < BONE_COUNT; b++) this.q[b].copy(r.local[b]); this.pelvis.copy(r.pelvisPos); }
  blendInto(r: Rig, t: number) {
    // t = weight of the snapshot (1 = all snapshot)
    for (let b = 0; b < BONE_COUNT; b++) {
      const tmp = this.q[b].clone().slerp(r.local[b], 1 - t);
      r.local[b].copy(tmp);
    }
    r.pelvisPos.lerp(this.pelvis, t);
    r.fk();
  }
}
