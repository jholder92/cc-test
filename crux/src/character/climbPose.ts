// Route-aware climbing animation. The climber's hands and feet are placed on
// the actual holds of the route via IK; the pelvis and torso are solved from
// the contact points, wall angle and reach constraints, so slabs, verticals,
// overhangs and roofs each produce visibly different body positions.
import { V3, clamp, lerp, smooth, smoother, noise1 } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import type { Route } from '../climbing/routes';
import { Limb, contactsAt } from '../climbing/routes';
import { wallBase, wallFacingYaw, wallNormal, wallPoint, wallUp, type WallFrame } from '../climbing/wallFrame';
import type { ClimbSession } from '../sim/agentTypes';

export interface ClimbGeom {
  key: string;
  frame: WallFrame;
  route: Route;
  hp: V3[]; hn: V3[]; hu: V3[];   // hold world pos / normal / up
  root: V3; yaw: number;
  anchor: V3;                      // top anchor (roped)
  qd: V3[];                        // quickdraws (lead)
  laneU: number;
}

export function buildClimbGeom(frame: WallFrame, route: Route): ClimbGeom {
  const hp: V3[] = [], hn: V3[] = [], hu: V3[] = [];
  for (const h of route.holds) {
    const n = wallNormal(frame, h.u, h.s);
    const p = wallPoint(frame, h.u, h.s);
    if (h.volume) p.addScaled(n, 0.05 * h.size);
    hp.push(p); hn.push(n); hu.push(wallUp(frame, h.u, h.s));
  }
  const laneU = (route.lane[0] + route.lane[1]) / 2;
  const root = wallBase(frame, laneU, new V3(), 0.42);
  const anchor = wallPoint(frame, laneU, frame.length - 0.15).addScaled(wallNormal(frame, laneU, frame.length - 0.15), 0.08);
  const qd = route.quickdraws.map((s) => wallPoint(frame, laneU + 0.18, s).addScaled(wallNormal(frame, laneU, s), 0.06));
  return { key: `${route.id}|${frame.key}`, frame, route, hp, hn, hu, root, yaw: wallFacingYaw(frame), anchor, qd, laneU };
}

const WUP = new V3(0, 1, 0);

export class ClimbAnimator {
  pelvisW = new V3();
  harnessW = new V3();
  handW = [new V3(), new V3()];
  released = new V3();
  releaseVel = new V3();
  lastPhase = '';
  hasPelvis = false;
  /** the landing follows a lower-off, so it starts from the harness, not a fall */
  landFromRope = false;
  freeFoot = [0, 0];
  private c = [0, 0, 0, 0];
  private c2 = [0, 0, 0, 0];

  /** world → character-local (root frame) */
  private toLocal(g: ClimbGeom, p: V3, out = new V3()) {
    const dx = p.x - g.root.x, dy = p.y - g.root.y, dz = p.z - g.root.z;
    const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw);
    return out.set(dx * cy - dz * sy, dy, dx * sy + dz * cy);
  }
  private dirLocal(g: ClimbGeom, d: V3, out = new V3()) {
    const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw);
    return out.set(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  }

  handTarget(g: ClimbGeom, i: number, out: V3, s: number) {
    const h = g.route.holds[i];
    const n = g.hn[i], up = g.hu[i];
    return out.copy(g.hp[i]).addScaled(n, (0.03 + 0.022 * h.size) * s).addScaled(up, -0.1 * s);
  }
  footTarget(g: ClimbGeom, i: number, out: V3, s: number) {
    const h = g.route.holds[i];
    const n = g.hn[i], up = g.hu[i];
    return out.copy(g.hp[i]).addScaled(n, (0.1 + (h.volume ? 0.02 : 0.015 * h.size)) * s).addScaled(up, 0.075 * s).addScaled(WUP, 0.01);
  }

  /** Main entry. Returns false if this phase isn't handled (caller uses a standing pose). */
  pose(rig: Rig, sess: ClimbSession, g: ClimbGeom, time: number, seed: number, ability: number): { root: V3; yaw: number } {
    const s = rig.layout.scaleY;
    const r = g.route;
    const ph = sess.phase;
    const res = { root: g.root, yaw: g.yaw };
    if (ph === 'approach') { this.hasPelvis = false; return res; }
    if (ph === 'fall' || ph === 'jump' || ph === 'land') { this.poseFall(rig, sess, g, time, seed); return res; }
    if (ph === 'lower' || ph === 'hang') { this.poseLower(rig, sess, g, time, seed); return res; }

    // ---------- contacts ----------
    const reverse = !!sess.reverse && ph === 'move';
    const stepFrom = sess.step;
    contactsAt(r, stepFrom, this.c);
    let moving: Limb | -1 = -1;
    let mt = 0;
    let dyn = false;
    let target = -1;
    if (ph === 'move') {
      if (reverse) {
        if (stepFrom > 0) {
          const st = r.beta[stepFrom - 1];
          moving = st.limb;
          contactsAt(r, stepFrom - 1, this.c2);
          target = this.c2[moving];
        }
      } else if (stepFrom < r.beta.length) {
        const st = r.beta[stepFrom];
        moving = st.limb; target = st.hold; dyn = !!st.dyn;
      }
      mt = clamp(sess.t / Math.max(0.05, sess.dur), 0, 1);
    }
    const P = [new V3(), new V3(), new V3(), new V3()];
    const free = [false, false, false, false];
    for (let l = 0; l < 4; l++) {
      const hi = this.c[l];
      if (hi < 0) { free[l] = true; continue; }
      if (l < 2) this.handTarget(g, hi, P[l], s); else this.footTarget(g, hi, P[l], s);
    }
    // wall frame at body
    const n = new V3(), up = new V3();
    let cnt = 0;
    for (let l = 0; l < 4; l++) { const hi = this.c[l]; if (hi >= 0) { n.add(g.hn[hi]); up.add(g.hu[hi]); cnt++; } }
    if (!cnt) { n.copy(wallNormal(g.frame, g.laneU, 1.5)); up.copy(wallUp(g.frame, g.laneU, 1.5)); }
    n.normalize(); up.normalize();
    const overhang = clamp(-n.y, -0.5, 1); // + overhanging, - slab
    const right = V3.cross(up, n.clone().scale(-1)).normalize();
    // moving limb trajectory
    let failing = false;
    if (moving >= 0 && target >= 0) {
      const A = P[moving].clone();
      const Bt = new V3();
      if (moving < 2) this.handTarget(g, target, Bt, s); else this.footTarget(g, target, Bt, s);
      if (free[moving]) A.copy(Bt).addScaled(up, -0.4);
      failing = sess.failAt === stepFrom && !reverse;
      let k: number;
      if (dyn) k = mt < 0.45 ? 0 : smoother((mt - 0.45) / 0.4);
      else k = smoother(clamp((mt - 0.12) / 0.8, 0, 1));
      if (failing) k = Math.min(k, 0.82 + Math.sin(time * 30) * 0.03);
      const lift = (moving < 2 ? 0.1 : 0.12) * s * Math.sin(Math.PI * k) * (dyn ? 0.4 : 1);
      P[moving].copy(A).lerp(Bt, k).addScaled(n, lift);
      if (moving < 2 && !dyn) P[moving].addScaled(up, 0.035 * Math.sin(Math.PI * k) * s);
      free[moving] = false;
    }
    if (ph === 'clip' && r.quickdraws.length) {
      const qi = Math.min(g.qd.length - 1, Math.max(0, r.beta.slice(0, sess.step).filter((b) => b.clip !== undefined).length - 1));
      const side = this.c[0] >= 0 && this.c[1] >= 0 ? (g.route.holds[this.c[0]].s < g.route.holds[this.c[1]].s ? 0 : 1) : 0;
      const k = Math.sin(clamp(sess.t / Math.max(0.1, sess.dur), 0, 1) * Math.PI);
      const harnessGuess = P[side].clone().addScaled(up, -0.7 * s).addScaled(n, 0.25);
      const qdp = g.qd[qi] ?? P[side];
      const mid = harnessGuess.clone().lerp(qdp, clamp(sess.t / Math.max(0.1, sess.dur) * 2 - 0.4, 0, 1));
      P[side].lerp(mid.addScaled(n, 0.05), k);
    }
    // resting: shake out one arm
    let shakeSide = -1;
    if (ph === 'rest') {
      shakeSide = Math.floor((sess.t + seed) / 2.5) % 2;
      const bothSame = this.c[0] === this.c[1];
      if (!bothSame || true) free[shakeSide] = true;
    }

    // ---------- body solve ----------
    const hands = new V3(); let hc = 0;
    for (let l = 0; l < 2; l++) if (!free[l]) { hands.addScaled(P[l], moving === l ? 0.5 : 1); hc += moving === l ? 0.5 : 1; }
    if (hc) hands.scale(1 / hc); else hands.copy(this.pelvisW).addScaled(up, 0.8);
    const feet = new V3(); let fc = 0;
    for (let l = 2; l < 4; l++) if (!free[l]) { feet.addScaled(P[l], moving === l ? 0.4 : 1); fc += moving === l ? 0.4 : 1; }
    const cutLoose = fc === 0;
    if (fc) feet.scale(1 / fc); else feet.copy(hands).addScaled(WUP, -1.45 * s);
    const kVert = overhang > 0.5 ? 0.52 : overhang > 0.15 ? 0.44 : overhang < -0.1 ? 0.34 : 0.4;
    const P0 = feet.clone().lerp(hands, kVert);
    const off = (overhang < -0.1 ? 0.4 : overhang > 0.5 ? 0.3 : overhang > 0.15 ? 0.26 + (1 - ability) * 0.08 : 0.3) * s;
    const pel = P0.clone().addScaled(n, off);
    if (cutLoose) pel.copy(hands).addScaled(WUP, -(rig.armLen + rig.foreLen + 0.45) * s).addScaled(n, 0.05);
    // weight shift toward the target during reaches, and dynamic pump
    if (moving >= 0 && target >= 0 && moving < 2) {
      const Bt = this.handTarget(g, target, new V3(), s);
      const lat = V3.sub(Bt, pel, new V3()).dot(right);
      pel.addScaled(right, lat * 0.22 * smooth(mt));
      if (dyn) {
        const pump = mt < 0.45 ? -Math.sin((mt / 0.45) * Math.PI * 0.5) * 0.14 : -0.14 + smooth((mt - 0.45) / 0.25) * 0.38 - smooth((mt - 0.7) / 0.3) * 0.12;
        pel.addScaled(up, pump * s).addScaled(n, mt < 0.45 ? -0.05 : 0.04);
      } else pel.addScaled(up, 0.08 * s * Math.sin(Math.PI * mt));
    }
    if (moving >= 2) pel.addScaled(n, 0.06 * Math.sin(Math.PI * mt)); // sag out to look at feet
    // effort tremble
    const eff = sess.effort;
    if (eff > 0.4) {
      const a = (eff - 0.4) * 0.025 * s;
      pel.x += noise1(time * 9, seed) * a; pel.y += noise1(time * 11, seed + 3) * a; pel.z += noise1(time * 10, seed + 6) * a;
    }
    // breathing
    pel.addScaled(n, Math.sin(time * 2.2 + seed) * 0.006);
    // reach constraints
    const J = rig.layout.joints;
    const shH = (J[B.armL].y - J[B.pelvis].y);
    const shW = Math.abs(J[B.armL].x);
    const reach = (rig.armLen + rig.foreLen) * 0.985;
    const legR = (rig.thighLen + rig.shinLen) * 0.97;
    const bodyUp = new V3();
    for (let it = 0; it < 4; it++) {
      bodyUp.copy(hands).sub(pel).normalize().lerp(up, 0.45).normalize();
      for (let l = 0; l < 2; l++) {
        if (free[l]) continue;
        const side = l === 0 ? -1 : 1;
        const sh = pel.clone().addScaled(bodyUp, shH).addScaled(right, side * shW);
        const d = V3.sub(P[l], sh, new V3());
        const dl = d.len();
        if (dl > reach) pel.addScaled(d, ((dl - reach) / dl) * (moving === l ? 0.85 : 1));
        // good technique: hang on long arms and let the legs do the bending
        const straight = reach * (overhang > 0.15 ? 0.93 : 0.86) * (0.92 + ability * 0.08);
        if (l !== moving && dl < straight) pel.addScaled(d, -((straight - dl) / Math.max(0.05, dl)) * 0.45);
      }
      for (let l = 2; l < 4; l++) {
        if (free[l]) continue;
        const side = l === 2 ? -1 : 1;
        const hip = pel.clone().addScaled(right, side * 0.09 * s).addScaled(bodyUp, -0.05 * s);
        const d = V3.sub(P[l], hip, new V3());
        const dl = d.len();
        if (dl > legR) pel.addScaled(d, ((dl - legR) / dl) * 0.6);
        if (dl < 0.3 * s) pel.addScaled(n, 0.03);
      }
    }
    // keep hips out of the wall
    const wallRef = hands.clone().lerp(feet, 0.5);
    const dist = V3.sub(pel, wallRef, new V3()).dot(n);
    const minOff = 0.16 * s;
    if (dist < minOff) pel.addScaled(n, minOff - dist);
    // smooth pelvis over time to absorb discontinuities
    if (!this.hasPelvis) { this.pelvisW.copy(pel); this.hasPelvis = true; }
    else this.pelvisW.lerp(pel, 0.35);
    pel.copy(this.pelvisW);

    // ---------- torso orientation ----------
    const fwd = n.clone().scale(-1);
    const chestUp = hands.clone().sub(pel).normalize().lerp(up, 0.5).normalize();
    if (cutLoose) chestUp.copy(hands).sub(pel).normalize();
    let twist = 0;
    if (overhang > 0.3 && moving >= 0 && moving < 2) twist = (moving === Limb.LH ? 1 : -1) * 0.35 * Math.sin(Math.PI * mt) * ability;
    const pUp = chestUp.clone().lerp(up, 0.5).normalize();
    const pF = fwd.clone().addScaled(right, twist).normalize();
    const cF = fwd.clone().addScaled(right, -twist * 0.5).normalize();
    rig.torso(this.toLocal(g, pel), this.dirLocal(g, pUp), this.dirLocal(g, pF), this.dirLocal(g, chestUp), this.dirLocal(g, cF));

    // ---------- limbs ----------
    const tl = new V3();
    for (let l = 0; l < 2; l++) {
      const side = l === 0 ? -1 : 1;
      let tgt = P[l];
      let fingers = up.clone().addScaled(n, 0.25).normalize();
      let palm = n.clone().scale(-1);
      if (free[l]) {
        // shake out / chalk up
        const shake = Math.sin(time * 16 + l) * 0.05 * s;
        const chalk = Math.sin((sess.t + seed) * 1.3) > 0.6;
        if (chalk) tgt = pel.clone().addScaled(n, 0.15 * s).addScaled(WUP, -0.02).addScaled(right, side * 0.02);
        else tgt = pel.clone().addScaled(right, side * 0.28 * s).addScaled(WUP, -0.05 * s + shake).addScaled(n, 0.22 * s);
        fingers = WUP.clone().scale(-1); palm = right.clone().scale(-side);
      } else if (l === moving && dyn && mt > 0.4 && mt < 0.75) {
        fingers = up.clone(); palm = n.clone().scale(-1);
      }
      const hold = this.c[l] >= 0 ? r.holds[this.c[l]] : null;
      if (hold && !free[l] && l !== moving) {
        if (hold.shape === 'pinch') fingers.addScaled(right, -side * 0.7).normalize();
        else if (hold.shape === 'sloper') fingers.addScaled(n, -0.1).normalize();
        fingers.addScaled(right, Math.sin(hold.rot) * 0.4).normalize();
      }
      const pole = up.clone().scale(-0.8).addScaled(right, side * (0.55 + overhang * 0.3)).addScaled(n, 0.35 - overhang * 0.2);
      rig.armIK(side, this.toLocal(g, tgt, tl), this.dirLocal(g, pole), this.dirLocal(g, fingers), this.dirLocal(g, palm));
      this.handW[l].copy(tgt);
    }
    for (let l = 2; l < 4; l++) {
      const side = l === 2 ? -1 : 1;
      let tgt = P[l];
      let toe = n.clone().scale(-0.85).addScaled(up, -0.35).normalize();
      if (free[l]) {
        // dangling feet swing under the climber
        const sw = Math.sin(time * 2.1 + l + seed) * 0.12 * s;
        tgt = pel.clone().addScaled(WUP, -(legR * 0.88)).addScaled(right, side * 0.12 * s + sw * 0.3).addScaled(n, 0.12 * s + sw);
        toe = WUP.clone().scale(-0.6).addScaled(n, -0.4).normalize();
      }
      // knees point out to the side and toward the wall (hips turned out), never behind the climber
      const pole = n.clone().scale(-0.3).addScaled(right, side * 0.9).addScaled(up, 0.3 + overhang * 0.3);
      rig.legIK(side, this.toLocal(g, tgt, tl), this.dirLocal(g, pole), this.dirLocal(g, toe), this.dirLocal(g, up.clone().addScaled(n, 0.4).normalize()));
    }
    // ---------- head ----------
    let lookW: V3;
    if (moving >= 0 && target >= 0) lookW = moving < 2 ? this.handTarget(g, target, new V3(), s) : this.footTarget(g, target, new V3(), s);
    else {
      const next = r.beta[sess.step];
      if (ph === 'top') lookW = pel.clone().addScaled(n, 2).addScaled(WUP, -1 + Math.sin(time) * 0.5).addScaled(right, Math.sin(time * 0.7) * 2);
      else if (next && ph !== 'rest') lookW = next.limb < 2 ? g.hp[next.hold] : g.hp[next.hold];
      else lookW = pel.clone().addScaled(WUP, -1.5).addScaled(n, 0.6);
    }
    const headW = pel.clone().addScaled(chestUp, 0.62 * s);
    const ld = V3.sub(lookW, headW, new V3());
    rig.look(this.dirLocal(g, ld), 1, this.dirLocal(g, chestUp.clone()));
    // belay loop: front of the harness, between the hips and the wall
    this.harnessW.copy(pel).addScaled(n, -0.15 * s).addScaled(WUP, -0.05 * s);
    this.lastPhase = ph;
    return res;
  }

  /** Bouldering fall / jump down / landing crouch. */
  private poseFall(rig: Rig, sess: ClimbSession, g: ClimbGeom, time: number, seed: number) {
    const s = rig.layout.scaleY;
    const ph = sess.phase;
    if (this.lastPhase !== ph && ph !== 'land') {
      this.released.copy(this.pelvisW.lenSq() > 0 ? this.pelvisW : g.root.clone().addScaled(WUP, 1.5));
      sess.releaseY = this.released.y;
      this.landFromRope = false;
    }
    if (ph !== 'land') this.lastPhase = ph;
    const n = wallNormal(g.frame, g.laneU, 1);
    const floorY = g.root.y;
    const standY = floorY + rig.restPelvis.y;
    const h = Math.max(0, this.released.y - standY + 0.25 * s);
    const T = Math.sqrt((2 * h) / 9.81) + 0.01;
    const t = sess.t;
    const pel = new V3();
    let crouch = 0;
    if (ph !== 'land' && t < T) {
      pel.copy(this.released).addScaled(WUP, -0.5 * 9.81 * t * t).addScaled(n, (ph === 'jump' ? 0.45 : 0.6) * (t / T));
    } else {
      const lt = ph === 'land' ? sess.t : t - T;
      pel.copy(this.released).addScaled(n, this.landFromRope ? 0 : ph === 'jump' ? 0.45 : 0.6);
      crouch = lt < 0.15 ? smooth(lt / 0.15) : 1 - smooth((lt - 0.35) / 0.8) * (ph === 'jump' ? 1 : 0.4);
      pel.y = standY - crouch * 0.42 * s;
    }
    if (pel.y < floorY + 0.12 * s) pel.y = floorY + 0.12 * s;
    this.pelvisW.copy(pel);
    const fwd = n.clone().scale(-1);
    const chestUp = WUP.clone().addScaled(fwd, crouch * 0.5).normalize();
    rig.torso(this.toLocalP(g, pel), this.dirLocal(g, WUP.clone().addScaled(n, -0.1).normalize()), this.dirLocal(g, fwd), this.dirLocal(g, chestUp), this.dirLocal(g, fwd));
    const airborne = ph !== 'land' && t < T;
    for (const side of [-1, 1]) {
      const right = V3.cross(WUP, fwd).normalize();
      let foot: V3;
      if (airborne) foot = pel.clone().addScaled(WUP, -(rig.thighLen + rig.shinLen) * 0.85).addScaled(right, side * 0.14 * s).addScaled(fwd, 0.05);
      else foot = new V3(pel.x, floorY + 0.085 * s, pel.z).addScaled(right, side * 0.15 * s).addScaled(fwd, 0.1 * s);
      rig.legIK(side, this.toLocalP(g, foot), this.dirLocal(g, fwd.clone().addScaled(right, side * 0.4)), this.dirLocal(g, fwd.clone().addScaled(WUP, -0.1)));
      let hand: V3;
      if (airborne) hand = pel.clone().addScaled(WUP, 0.55 * s).addScaled(right, side * 0.45 * s).addScaled(n, 0.15);
      else hand = pel.clone().addScaled(right, side * 0.25 * s).addScaled(WUP, crouch > 0.5 ? -0.25 * s : 0.05).addScaled(fwd, 0.25 * s);
      rig.armIK(side, this.toLocalP(g, hand), this.dirLocal(g, WUP.clone().scale(-1).addScaled(right, side)), this.dirLocal(g, WUP.clone().scale(-1)), this.dirLocal(g, right.clone().scale(-side)));
    }
    rig.look(this.dirLocal(g, fwd.clone().addScaled(WUP, airborne ? -0.6 : 0.1)), 1);
    this.harnessW.copy(pel);
    void time; void seed;
  }

  private toLocalP(g: ClimbGeom, p: V3) { return this.toLocal(g, p, new V3()); }

  /** Roped: hanging in the harness and being lowered, feet walking down the wall. */
  private poseLower(rig: Rig, sess: ClimbSession, g: ClimbGeom, time: number, seed: number) {
    const s = rig.layout.scaleY;
    const sp = Math.max(0.9, sess.lowerS);
    const n = wallNormal(g.frame, g.laneU, sp);
    const up = wallUp(g.frame, g.laneU, sp);
    const wp = wallPoint(g.frame, g.laneU, sp);
    const right = V3.cross(up, n.clone().scale(-1)).normalize();
    const pel = wp.clone().addScaled(n, 0.72 * s);
    pel.y = Math.max(pel.y, g.root.y + rig.restPelvis.y * 0.92);
    if (this.hasPelvis) this.pelvisW.lerp(pel, 0.25); else { this.pelvisW.copy(pel); this.hasPelvis = true; }
    pel.copy(this.pelvisW);
    const fwd = n.clone().scale(-1);
    const chestUp = WUP.clone().addScaled(n, 0.35).normalize();
    rig.torso(this.toLocalP(g, pel), this.dirLocal(g, WUP.clone().addScaled(n, 0.6).normalize()), this.dirLocal(g, fwd.clone().addScaled(WUP, 0.4).normalize()), this.dirLocal(g, chestUp), this.dirLocal(g, fwd));
    const walking = sess.phase === 'lower';
    for (const side of [-1, 1]) {
      const st = walking ? Math.sin(time * 4 + (side > 0 ? Math.PI : 0)) : 0;
      const fs = Math.max(0.25, sp - 0.55 * s + st * 0.18 * s);
      const fp = wallPoint(g.frame, g.laneU + side * 0.15, fs).addScaled(wallNormal(g.frame, g.laneU, fs), 0.1 * s + Math.max(0, st) * 0.1 * s);
      if (fp.y < g.root.y + 0.085 * s) fp.y = g.root.y + 0.085 * s;
      rig.legIK(side, this.toLocalP(g, fp), this.dirLocal(g, WUP.clone().addScaled(n, -0.2).addScaled(right, side * 0.3)), this.dirLocal(g, fwd.clone().addScaled(up, 0.2).normalize()));
      // both hands on the rope in front of the chest
      const hp = pel.clone().addScaled(WUP, (0.42 + (side < 0 ? 0.12 : 0)) * s).addScaled(fwd, 0.18 * s).addScaled(right, side * 0.035);
      rig.armIK(side, this.toLocalP(g, hp), this.dirLocal(g, WUP.clone().scale(-1).addScaled(right, side)), this.dirLocal(g, WUP), this.dirLocal(g, right.clone().scale(-side)));
    }
    rig.look(this.dirLocal(g, WUP.clone().scale(-0.7).addScaled(n, 1).addScaled(right, Math.sin(time * 0.5 + seed) * 0.5)), 1);
    this.harnessW.copy(pel).addScaled(fwd, 0.12 * s);
    // the landing that follows starts from here
    this.released.copy(pel); sess.releaseY = pel.y;
    this.landFromRope = true; this.lastPhase = sess.phase;
  }
}
