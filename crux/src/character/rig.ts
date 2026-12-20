// Pose solver for the human rig: forward kinematics, analytic two-bone IK,
// aim constraints and torso shaping. All work is done in character space
// (root at the feet, facing +Z); the Babylon mesh carries the world transform.
import { V3, Q, clamp } from '../util/math';
import { B, BONE_COUNT, PARENT, JointLayout } from './skeletonDef';

const tmpV = [new V3(), new V3(), new V3(), new V3(), new V3(), new V3()];
const tmpQ = [new Q(), new Q(), new Q()];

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
    this.fk();
  }

  reset() {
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
    this.twoBone(cl + 1, cl + 2, target, pole, false);
    if (fingerDir && palmN) this.aim(cl + 3, fingerDir, palmN);
    else this.updateBone(cl + 3);
  }

  legIK(side: number, target: V3, pole: V3, toeDir?: V3, footUp?: V3) {
    const th = side < 0 ? B.thighL : B.thighR;
    this.twoBone(th, th + 1, target, pole, true);
    if (toeDir) this.aim(th + 2, toeDir, footUp ?? new V3(0, 1, 0));
    else this.updateBone(th + 2);
  }

  private twoBone(b1: number, b2: number, target: V3, pole: V3, isLeg: boolean) {
    const S = this.wp[b1];
    const l1 = this.len[b1], l2 = this.len[b2];
    const toT = V3.sub(target, S, new V3());
    let d = toT.len();
    const maxD = (l1 + l2) * 0.9995, minD = Math.abs(l1 - l2) + 0.01;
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
