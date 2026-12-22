// Route-aware climbing animation. The climber's hands and feet are placed on
// the actual holds of the route via IK; the pelvis and torso are solved from
// the contact points, wall angle and reach constraints, so slabs, verticals,
// overhangs and roofs each produce visibly different body positions.
import { V3, clamp, lerp, smooth, smoother, noise1 } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import type { Route } from '../climbing/routes';
import { Limb, contactsAt, routeU } from '../climbing/routes';
import { wallBase, wallDirToWorld, wallFacingYaw, wallLocalToWorld, wallNormal, wallPoint, wallUp, type WallFrame } from '../climbing/wallFrame';
import { EDGE, RIM, STAGES, SURFACE, depthOf, dropTo } from '../climbing/landing';
import { GROUND_PHASES, type ClimbSession } from '../sim/agentTypes';
import { Follow } from './motion';
import { autoAnchor, boltAt, ropeAnchor } from '../climbing/anchors';
import { gapTo, standBase } from '../climbing/clearance';
import { holdReach } from '../climbing/moulds';
import { elbowRoom, squeeze, type ElbowRoom, type Solid } from '../climbing/elbowRoom';
import { AXE, iceBump } from '../climbing/special';

export interface ClimbGeom {
  key: string;
  frame: WallFrame;
  route: Route;
  hp: V3[]; hn: V3[]; hu: V3[];   // hold world pos / normal / up
  root: V3; yaw: number;
  anchor: V3;                      // top anchor (roped)
  qd: V3[];                        // quickdraws (lead): where the rope runs
  laneU: number;
  top: V3;                         // where the rope turns at the top
  room: ElbowRoom | null;          // how much space there is either side
}

const WUP = new V3(0, 1, 0);

export function buildClimbGeom(frame: WallFrame, route: Route, solid?: Solid): ClimbGeom {
  const hp: V3[] = [], hn: V3[] = [], hu: V3[] = [];
  for (const h of route.holds) {
    const n = wallNormal(frame, h.u, h.s);
    const p = wallPoint(frame, h.u, h.s);
    if (h.volume) p.addScaled(n, 0.05 * h.size);
    if (frame.def.style === 'ice') p.addScaled(n, iceBump(h.u, h.s) - 0.03);
    hp.push(p); hn.push(n); hu.push(wallUp(frame, h.u, h.s));
  }
  const laneU = routeU(route);
  const root = standBase(frame, laneU);
  const anchor = wallPoint(frame, laneU, frame.length - 0.15).addScaled(wallNormal(frame, laneU, frame.length - 0.15), 0.08);
  const qd = route.quickdraws.map((s) => boltAt(frame, laneU + 0.18, s).rope);
  const top = frame.def.discipline === 'autobelay' ? autoAnchor(frame, laneU) : ropeAnchor(frame, laneU);
  return { key: `${route.id}.${route.rev ?? 0}|${frame.key}`, frame, route, hp, hn, hu, root, yaw: wallFacingYaw(frame), anchor, qd, laneU, top, room: solid ? elbowRoom(frame, laneU, solid) : null };
}

export class ClimbAnimator {
  pelvisW = new V3();
  handW = [new V3(), new V3()];
  /** hand that is holding the rope while clipping or chalking: -1 left, 1 right, 0 none */
  ropeHand = 0;
  /** how far each axe is cocked back (radians) */
  swing = [0, 0];
  /** 0..1 how far a hand is into the chalk bag */
  dip = 0;
  /** body trackers, so weight shifts are continuous from one hold to the next */
  private fPel = new Follow(); private fHands = new Follow(); private fN = new Follow(); private fUp = new Follow(); private fLook = new Follow(); private fFing = [new Follow(), new Follow()]; private fPalm = [new Follow(), new Follow()]; private fToe = [new Follow(), new Follow()];
  /** the climber as a weight on a rope */
  private body = new V3(); private vel = new V3(); private hangT = -1; private ceil = 0; private wallS = 1;
  private feet = [new Follow(), new Follow()];
  private hipS = { s: 1 }; private headS = { s: 1.6 };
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
    // wrist in front of the hold and just under its lip, so the fingers hook over the top edge
    const h = g.route.holds[i], r = holdReach(h);
    const n = g.hn[i], up = g.hu[i], st = g.frame.def.style;
    if (st === 'ice') return out.copy(g.hp[i]).addScaled(n, AXE.out).addScaled(up, -AXE.len - 0.06 * s);
    if (st === 'crack') return out.copy(g.hp[i]).addScaled(n, 0.012 * s).addScaled(up, -0.02 * s);
    const over = h.shape === 'sloper' ? 0.3 : h.shape === 'pinch' ? 0.1 : 0.62;
    return out.copy(g.hp[i]).addScaled(n, r.out * (h.shape === 'pinch' ? 0.7 : 0.94) + 0.036 * s).addScaled(up, r.up * over - 0.074 * s);
  }
  footTarget(g: ClimbGeom, i: number, out: V3, s: number) {
    // toe on top of the hold, heel out in the air
    const h = g.route.holds[i], r = holdReach(h);
    const n = g.hn[i], up = g.hu[i], st = g.frame.def.style;
    if (st !== 'free' && (st === 'ice' || st === 'crack')) return out.copy(g.hp[i]).addScaled(n, (st === 'ice' ? 0.2 : 0.1) * s).addScaled(up, 0.02 * s);
    return out.copy(g.hp[i]).addScaled(n, Math.max(0.125 * s, r.out * 0.45 + 0.1 * s)).addScaled(up, r.up * 0.8 + 0.066 * s).addScaled(WUP, 0.008);
  }

  /** Main entry. Returns false if this phase isn't handled (caller uses a standing pose). */
  pose(rig: Rig, sess: ClimbSession, g: ClimbGeom, time: number, seed: number, ability: number, dt: number): { root: V3; yaw: number } {
    const s = rig.layout.scaleY;
    const r = g.route;
    const ph = sess.phase;
    const res = { root: g.root, yaw: g.yaw };
    const ice = g.frame.def.style === 'ice', crack = g.frame.def.style === 'crack';
    this.ropeHand = 0; this.dip = 0; this.swing[0] = this.swing[1] = 0;
    if (GROUND_PHASES.has(ph)) { this.hasPelvis = false; this.hangT = -1; this.lastPhase = ph; return res; }
    if (ph === 'fall' || ph === 'jump' || ph === 'land') { this.poseFall(rig, sess, g, time, seed); return res; }
    if (ph === 'lower' || ph === 'hang' || ph === 'take') { this.poseRope(rig, sess, g, time, seed, dt); return res; }
    this.hangT = -1;
    if (g.frame.def.style === 'rungs') { this.poseCampus(rig, sess, g, time, seed, dt); return res; }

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
      if (dyn) k = mt < 0.45 ? 0 : smoother((mt - 0.4) / 0.52);
      else k = smoother(clamp((mt - 0.16) / 0.72, 0, 1)); // the hips go first, the limb follows
      if (failing) k = Math.min(k, 0.82 + Math.sin(time * 30) * 0.03);
      const lift = (moving < 2 ? 0.1 : 0.12) * s * Math.sin(Math.PI * k) * (dyn ? 0.4 : 1);
      if (ice) {
        // pluck the axe out, reach past the mark, then swing it (or a boot) back in
        const hand = moving < 2, back = smooth(mt / 0.24) * (1 - smooth((mt - 0.74) / 0.1)); k = failing ? Math.min(k, 0.8) : smoother(clamp((mt - 0.12) / 0.5, 0, 1));
        P[moving].copy(A).lerp(Bt, k).addScaled(n, (hand ? 0.13 : 0.17) * back * s).addScaled(up, (hand ? 0.05 : -0.06) * back * s);
        if (hand) this.swing[moving] = (0.24 * smooth(mt / 0.2) + 0.75 * smooth((mt - 0.35) / 0.3)) * (1 - smoother((mt - 0.72) / 0.12)) - 0.05 * Math.exp(-(((mt - 0.86) / 0.03) ** 2));
      } else P[moving].copy(A).lerp(Bt, k).addScaled(n, lift);
      if (moving < 2 && !dyn) P[moving].addScaled(up, 0.035 * Math.sin(Math.PI * k) * s);
      free[moving] = false;
    }
    // one hand off: pulling up rope and clipping, or a dip in the chalk bag
    let off1 = -1, offTo: V3 | null = null, offK = 0, offFinger: V3 | null = null;
    if (ph === 'clip' && r.quickdraws.length) {
      const k = clamp(sess.t / Math.max(0.1, sess.dur), 0, 1);
      const qi = Math.min(g.qd.length - 1, k >= 0.72 ? Math.max(0, (sess.clips ?? 1) - 1) : sess.clips ?? 0);
      const both = this.c[0] >= 0 && this.c[1] >= 0;
      off1 = both ? (r.holds[this.c[0]].s <= r.holds[this.c[1]].s ? 0 : 1) : this.c[0] >= 0 ? 1 : 0;
      const loop = this.fPel.p.clone().addScaled(n, -0.1 * s).addScaled(WUP, 0.02), qd = g.qd[qi] ?? P[off1];
      // reach down for the rope, draw it up past the face, push it through the gate
      const chest = loop.clone().addScaled(WUP, 0.5 * s).addScaled(n, 0.16).addScaled(right, (off1 ? 1 : -1) * 0.14);
      const u = clamp((k - 0.26) / 0.4, 0, 1), snap = Math.exp(-(((k - 0.72) / 0.035) ** 2)) * 0.03;
      const a1 = loop.clone().lerp(chest, smooth(u)), b1 = chest.clone().lerp(qd.clone().addScaled(n, 0.04 - snap).addScaled(WUP, -0.06), smooth(u));
      offTo = a1.lerp(b1, smooth(u));
      offK = smoother(k / 0.2) * (1 - smoother((k - 0.78) / 0.2));
      offFinger = WUP.clone().scale(-1).addScaled(n, -0.3).lerp(up.clone().addScaled(n, -0.2), smooth((u - 0.2) / 0.4)).addScaled(right, 0.05);
      if (k > 0.2 && k < 0.74) this.ropeHand = off1 ? 1 : -1;
    } else if (ph === 'chalk') {
      const k = clamp(sess.t / Math.max(0.1, sess.dur), 0, 1);
      const nx = r.beta[sess.step];
      off1 = nx && nx.limb < 2 ? nx.limb : 0;
      const sd = off1 ? 1 : -1;
      const bag = this.fPel.p.clone().addScaled(n, 0.17 * s).addScaled(WUP, -0.03 * s);
      const inBag = smooth((k - 0.2) / 0.1) * (1 - smooth((k - 0.56) / 0.1));
      bag.addScaled(right, sd * 0.012 * Math.sin(sess.t * 15) * inBag).addScaled(WUP, (0.1 - 0.12 * inBag + 0.02 * Math.sin(sess.t * 12) * inBag) * s);
      const wide = this.fPel.p.clone().addScaled(right, sd * 0.34 * s).addScaled(n, 0.16).addScaled(WUP, 0.12 * s + Math.sin(sess.t * 26) * 0.035 * smooth((k - 0.62) / 0.06) * (1 - smooth((k - 0.76) / 0.08)));
      // the arm swings out wide on the way there and on the way back
      offTo = k < 0.2 ? wide.lerp(bag, smooth((k - 0.06) / 0.14)) : k > 0.62 ? bag.lerp(wide, smooth((k - 0.62) / 0.1)) : bag;
      offK = smoother(k / 0.16) * (1 - smoother((k - 0.8) / 0.18));
      offFinger = WUP.clone().scale(-0.5).addScaled(right, sd).normalize().lerp(WUP.clone().scale(-1).addScaled(n, 0.1), inBag);
      this.dip = inBag;
    }
    if (off1 >= 0 && offTo) {
      if (free[off1]) { P[off1].copy(offTo); free[off1] = false; } else P[off1].lerp(offTo, offK);
    }
    // two hands on one hold sit side by side: whichever got there first shuffles over to make room
    if (!ice && !crack && !free[0] && !free[1]) {
      const d = V3.sub(P[1], P[0], new V3()), side = d.dot(right), room = 0.118 * s * (1 - smooth((Math.abs(d.dot(up)) - 0.05 * s) / (0.1 * s))) * (1 - smooth((Math.abs(d.dot(n)) - 0.1 * s) / (0.12 * s)));
      if (side < room) { const k = side > -0.12 * s ? 1 : 1 - smooth((-side - 0.12 * s) / (0.1 * s)); P[0].addScaled(right, (-(room - side) / 2) * k); P[1].addScaled(right, ((room - side) / 2) * k); }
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
    for (let l = 0; l < 2; l++) if (!free[l]) {
      const w = moving === l ? 1 - 0.55 * Math.sin(Math.PI * mt) : l === off1 ? 1 - 0.88 * offK : 1;
      hands.addScaled(P[l], w); hc += w;
    }
    if (hc) hands.scale(1 / hc); else hands.copy(this.pelvisW).addScaled(up, 0.8);
    const feet = new V3(); let fc = 0;
    for (let l = 2; l < 4; l++) if (!free[l]) { const w = moving === l ? 1 - 0.7 * Math.sin(Math.PI * mt) : 1; feet.addScaled(P[l], w); fc += w; }
    const live = this.hasPelvis;
    if (live) { hands.copy(this.fHands.to(hands, 9, dt)); n.copy(this.fN.to(n, 7, dt)).normalize(); up.copy(this.fUp.to(up, 7, dt)).normalize(); }
    else { this.fHands.snap(hands); this.fN.snap(n); this.fUp.snap(up); }
    right.crossVectors(up, n.clone().scale(-1)).normalize();
    const cutLoose = fc === 0;
    if (fc) feet.scale(1 / fc); else feet.copy(hands).addScaled(WUP, -1.45 * s);
    const kVert = overhang > 0.5 ? 0.52 : overhang > 0.15 ? 0.44 : overhang < -0.1 ? 0.34 : 0.4;
    const P0 = feet.clone().lerp(hands, kVert);
    const off = (overhang < -0.1 ? 0.4 : overhang > 0.5 ? 0.3 : overhang > 0.15 ? 0.26 + (1 - ability) * 0.08 : ice ? 0.42 : crack ? 0.36 : 0.3) * s;
    const pel = P0.clone().addScaled(n, off);
    if (cutLoose) pel.copy(hands).addScaled(WUP, -(rig.armLen + rig.foreLen + 0.45) * s).addScaled(n, 0.05);
    // weight shift toward the target during reaches, and dynamic pump
    if (moving >= 0 && target >= 0 && moving < 2) {
      const Bt = this.handTarget(g, target, new V3(), s);
      const lat = V3.sub(Bt, pel, new V3()).dot(right);
      pel.addScaled(right, lat * 0.24 * smooth(mt * 1.35));
      if (dyn) {
        const pump = mt < 0.45 ? -Math.sin((mt / 0.45) * Math.PI * 0.5) * 0.14 : -0.14 + smooth((mt - 0.45) / 0.25) * 0.38 - smooth((mt - 0.7) / 0.3) * 0.12;
        pel.addScaled(up, pump * s).addScaled(n, mt < 0.45 ? -0.05 : 0.04);
      } else pel.addScaled(up, 0.09 * s * Math.sin(Math.PI * Math.min(1, mt * 1.1)));
    }
    if (moving >= 2) pel.addScaled(n, 0.06 * Math.sin(Math.PI * mt)); // sag out to look at feet
    // effort tremble
    const eff = sess.shaky ? 2.1 : sess.effort;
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
        if (dl > reach) pel.addScaled(d, ((dl - reach) / dl) * (moving === l ? 0.85 : 1) * (l === off1 ? 1 - offK : 1));
        // good technique: hang on long arms and let the legs do the bending
        const straight = reach * (overhang > 0.15 ? 0.93 : 0.86) * (0.92 + ability * 0.08);
        if (l !== moving && dl < straight) pel.addScaled(d, -((straight - dl) / Math.max(0.05, dl)) * 0.45 * (l === off1 ? 1 - offK : 1));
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
    if (!live) { this.fPel.snap(pel); this.hasPelvis = true; }
    else pel.copy(this.fPel.to(pel, dyn ? 20 : 11, dt));
    // lean out as far as it takes for elbows, knees and face to clear the panels (measured on the pose just gone)
    if (live) { this.ease.scale(Math.exp(-1.2 * dt)); if (this.ease.len() > 0.3) this.ease.scale(0.3 / this.ease.len()); pel.add(this.easeF.to(this.ease, 9, dt)); } else { this.ease.set(0, 0, 0); this.easeF.snap(this.ease); }
    // the limb on the move lets go of the body gradually, and takes its weight again gradually
    const held = (l: number) => (free[l] || l === off1 ? 0 : l !== moving ? 1 : failing ? 1 - smooth(mt / 0.2) : Math.max(1 - smooth(mt / 0.2), smooth((mt - 0.6) / 0.38)));
    if (!live) this.hipS.s = this.headS.s = Math.max(0.5, (r.holds[Math.max(0, this.c[0])]?.s ?? 1.5) - 0.3);
    const thick = ice ? 0.13 : 0, up0 = new V3();
    const clear = (at: V3, room: number, hint: { s: number }) => { const q = gapTo(g.frame, at, hint); if (q.d < room) pel.addScaled(q.n, (room - q.d) * 0.9); };
    const between = (at: V3, breadth: number) => { if (g.room) pel.addScaled(g.room.along, squeeze(g.room, at, breadth)); };
    // never let smoothing pull a gripping hand off its hold, nor a foot off what it's standing on,
    // and keep hips and head on this side of the panels
    for (let round = 0; round < 4; round++) {
      for (let it = 0; it < 3; it++) for (const l of [2, 3, 0, 1]) {
        const w = held(l); if (!w) continue;
        const foot = l > 1, sd = l & 1 ? 1 : -1, from = foot ? pel.clone().addScaled(right, sd * 0.09 * s).addScaled(bodyUp, -0.045 * s) : pel.clone().addScaled(bodyUp, shH).addScaled(right, sd * shW);
        const d = V3.sub(P[l], from, new V3()), dl = d.len(), max = foot ? (rig.thighLen + rig.shinLen) * 0.985 : (rig.armLen + rig.foreLen) * 0.995;
        if (dl > max) pel.addScaled(d, ((dl - max) / dl) * (foot ? 0.8 : 1) * w);
      }
      up0.copy(hands).sub(pel).normalize().lerp(up, 0.5).normalize();
      clear(pel, 0.175 * s + thick, this.hipS);
      clear(pel.clone().addScaled(up0, 0.68 * s), 0.235 * s + thick, this.headS);
      between(pel, 0.2 * s); between(pel.clone().addScaled(up0, 0.45 * s), shW + 0.06 * s);
      bodyUp.copy(up0);
    }
    this.pelvisW.copy(pel);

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
      let fingers = up.clone().addScaled(n, -0.62).normalize();
      let palm = n.clone().scale(-1);
      if (free[l]) {
        // shake out / chalk up
        const shake = Math.sin(time * 16 + l) * 0.05 * s;
        tgt = pel.clone().addScaled(right, side * 0.28 * s).addScaled(WUP, -0.05 * s + shake).addScaled(n, 0.22 * s);
        fingers = WUP.clone().scale(-1); palm = right.clone().scale(-side);
      } else if (l === off1 && offK > 0 && offFinger) {
        const k = smooth((offK - 0.1) / 0.6);
        fingers.lerp(offFinger.normalize(), k).addScaled(right, side * 0.9 * Math.sin(Math.PI * k)).normalize(); if (ph !== 'chalk') palm.lerp(right.clone().scale(-side), k).normalize();
      } else if (l === moving && dyn && mt > 0.4 && mt < 0.75) {
        fingers = up.clone(); palm = n.clone().scale(-1);
      }
      if (ice && l !== off1) { fingers = n.clone().scale(-1).addScaled(up, 0.25).normalize(); palm = right.clone().scale(-side); }
      else if (crack && !free[l] && l !== off1) { fingers = n.clone().scale(-1).addScaled(up, 0.2).normalize(); palm = right.clone().scale(-side); }
      const hold = this.c[l] >= 0 ? r.holds[this.c[l]] : null;
      if (hold && !free[l] && l !== moving && !ice && !crack) {
        if (hold.shape === 'pinch') fingers.addScaled(right, -side * 0.7).normalize();
        else if (hold.shape === 'sloper') fingers.addScaled(n, 0.3).normalize();
        fingers.addScaled(right, Math.sin(hold.rot) * 0.4).normalize();
      }
      // hands turn onto the next hold rather than snapping round to it
      if (live) { fingers.copy(this.fFing[l].to(fingers, 15, dt)).normalize(); palm.copy(this.fPalm[l].to(palm, 15, dt)).normalize(); } else { this.fFing[l].snap(fingers); this.fPalm[l].snap(palm); }
      const pole = up.clone().scale(-0.8).addScaled(right, side * (0.55 + overhang * 0.3)).addScaled(n, 0.35 - overhang * 0.2);
      this.keepOff(rig, g, l, pole, dt, live, (q) => rig.armIK(side, this.toLocal(g, tgt, tl), this.dirLocal(g, q), this.dirLocal(g, fingers), this.dirLocal(g, palm)));
      this.handW[l].copy(tgt);
    }
    for (let l = 2; l < 4; l++) {
      const side = l === 2 ? -1 : 1;
      let tgt = P[l];
      let toe = n.clone().scale(-0.85).addScaled(up, ice || crack ? 0.1 : -0.35).normalize();
      if (free[l]) {
        // dangling feet swing under the climber
        const sw = Math.sin(time * 2.1 + l + seed) * 0.12 * s * (cutLoose ? 1 : 0.4);
        tgt = pel.clone().addScaled(WUP, -(legR * 0.88)).addScaled(right, side * 0.12 * s + sw * 0.3).addScaled(n, 0.12 * s + sw);
        toe = WUP.clone().scale(-0.6).addScaled(n, -0.4).normalize();
      }
      if (live) toe.copy(this.fToe[l - 2].to(toe, 15, dt)).normalize(); else this.fToe[l - 2].snap(toe);
      // knees point out to the side and toward the wall (hips turned out), never behind the climber
      const pole = n.clone().scale(-0.3).addScaled(right, side * 0.9).addScaled(up, 0.3 + overhang * 0.3);
      this.keepOff(rig, g, l, pole, dt, live, (q) => rig.legIK(side, this.toLocal(g, tgt, tl), this.dirLocal(g, q), this.dirLocal(g, toe), this.dirLocal(g, up.clone().addScaled(n, 0.4).normalize())));
    }
    // ---------- head ----------
    let lookW: V3;
    if (moving >= 0 && target >= 0) lookW = moving < 2 ? this.handTarget(g, target, new V3(), s) : this.footTarget(g, target, new V3(), s);
    else {
      const next = r.beta[sess.step];
      if (off1 >= 0 && offK > 0.25) lookW = ph === 'clip' ? P[off1].clone() : pel.clone().addScaled(n, -1).addScaled(WUP, 1.6).addScaled(right, off1 ? 0.5 : -0.5);
      else if (ph === 'top') lookW = pel.clone().addScaled(n, 2).addScaled(WUP, -1 + Math.sin(time) * 0.5).addScaled(right, Math.sin(time * 0.7) * 2);
      else if (next && ph !== 'rest') lookW = next.limb < 2 ? g.hp[next.hold] : g.hp[next.hold];
      else lookW = pel.clone().addScaled(WUP, -1.5).addScaled(n, 0.6);
    }
    const headW = pel.clone().addScaled(chestUp, 0.62 * s);
    const ld = V3.sub(lookW, headW, new V3()).normalize();
    if (live) ld.copy(this.fLook.to(ld, 8, dt)); else this.fLook.snap(ld);
    rig.look(this.dirLocal(g, ld), 1, this.dirLocal(g, chestUp.clone()));
    // face and forehead
    const skull = rig.wp[B.head], face = this.dirLocal(g, n).scale(-0.1 * s);
    for (const [y, f, room] of [[0.1, 1, 0.045], [0.17, 0.3, 0.05], [0.09, 0, 0.12]]) {
      const e = gapTo(g.frame, this.toWorld(g, new V3(0, y * s, 0).applyQ(rig.wr[B.head]).add(skull).addScaled(face, f)), this.headS), need = room * s - e.d;
      if (need > 0) this.ease.addScaled(e.n, need * Math.min(1, dt * 14));
    }
    this.vel.copy(this.fPel.v);
    this.lastPhase = ph;
    return res;
  }

  /** Knees and elbows bend whichever way there's room: out from the panel, and in from whatever is beside it. */
  private ease = new V3(); private easeF = new Follow();
  private fallS: { s: number }[] | null = null;
  private shove = [new V3(), new V3(), new V3(), new V3()]; private limbS = [1, 1, 1, 1].map((s) => ({ s }));
  private keepOff(rig: Rig, g: ClimbGeom, l: number, pole: V3, dt: number, live: boolean, solve: (pole: V3) => void) {
    const v = this.shove[l], mid = [B.foreL, B.foreR, B.shinL, B.shinR][l], s = rig.layout.scaleY, room = (l > 1 ? 0.075 : 0.05) * s, q = new V3(), root = rig.wp[mid - 1], end = rig.wp[mid + 1];
    if (live) v.scale(Math.exp(-2.5 * dt)); else { v.set(0, 0, 0); this.limbS[l].s = this.hipS.s + (l > 1 ? -0.3 : 0.6); }
    for (let it = 0; it < 5; it++) {
      solve(q.copy(pole).add(v));
      let most = 0; const push = new V3();
      // the joint itself, and half way along each bone
      for (const [a, b, k] of [[rig.wp[mid], rig.wp[mid], 0], [root, rig.wp[mid], 0.6], [rig.wp[mid], end, 0.5]] as const) {
        const w = this.toWorld(g, q.copy(a).lerp(b, k)), e = gapTo(g.frame, w, this.limbS[l]), need = room * (k ? 0.75 : 1) - e.d;
        if (need > 0) { push.addScaled(e.n, need); most = Math.max(most, need); }
        const side = g.room ? squeeze(g.room, w, room) : 0; if (side) { push.addScaled(g.room!.along, side); most = Math.max(most, Math.abs(side)); }
      }
      if (most < 0.004) break;
      if (it === 4) { this.ease.addScaled(push, Math.min(1, dt * 14)); break; }
      v.addScaled(push, 6.5); if (v.len() > 3.2) v.scale(3.2 / v.len());
    }
  }
  private toWorld(g: ClimbGeom, p: V3) { const cy = Math.cos(g.yaw), sy = Math.sin(g.yaw); return new V3(p.x * cy + p.z * sy + g.root.x, p.y + g.root.y, -p.x * sy + p.z * cy + g.root.z); }

  private load = 0;
  /** Campus board: feet off, hanging plumb from the top hand and driving up off the lower one. */
  private poseCampus(rig: Rig, sess: ClimbSession, g: ClimbGeom, time: number, seed: number, dt: number) {
    const s = rig.layout.scaleY, r = g.route, ph = sess.phase, J = rig.layout.joints;
    const shH = J[B.armL].y - J[B.pelvis].y, arm = (rig.armLen + rig.foreLen) * 0.985;
    const flat = wallNormal(g.frame, g.laneU, 1); flat.y = 0; flat.normalize();
    const fwd = flat.clone().scale(-1), right = V3.cross(WUP, fwd).normalize();
    contactsAt(r, sess.step, this.c);
    const grip = (l: number, h: number) => this.handTarget(g, h, new V3(), s);
    const P = [grip(0, this.c[0]), grip(1, this.c[1])];
    const st = ph === 'move' ? r.beta[sess.step] : undefined, mt = clamp(sess.t / Math.max(0.05, sess.dur), 0, 1);
    // the shoulders sit under the higher hand, unless both hands are level
    const under = (a: V3, b: V3) => { const hi = Math.max(a.y, b.y), lo = Math.min(a.y, b.y); return Math.min(hi - arm * (hi - lo > 0.1 ? 0.9 : 0.955), lo + 0.08 * s); };
    let sh = under(P[0], P[1]), lat = (P[0].clone().sub(g.root).dot(right) + P[1].clone().sub(g.root).dot(right)) / 2, mover = -1;
    if (st && st.limb < 2) {
      mover = st.limb;
      const to = grip(mover, st.hold), other = P[1 - mover], a = P[mover].clone();
      const after = under(to, other);
      const slip = sess.failAt === sess.step;
      // sink a little, pull, and let go as the body goes light
      const rise = smoother((mt - 0.12) / 0.62), dip = Math.sin(Math.PI * clamp(mt / 0.24, 0, 1)) * 0.035 * s, float = Math.sin(Math.PI * clamp((mt - 0.42) / 0.5, 0, 1)) * 0.05 * s;
      sh = lerp(sh, after, slip ? rise * 0.8 : rise) - dip + float;
      const k = smoother((mt - 0.4) / 0.42) * (slip ? 0.86 : 1);
      P[mover].copy(a).lerp(to, k).addScaled(flat, Math.sin(Math.PI * k) * 0.13 * s).addScaled(right, (mover ? 1 : -1) * Math.sin(Math.PI * k) * 0.05);
      lat += (other.clone().sub(g.root).dot(right) - lat) * Math.sin(Math.PI * clamp(mt * 1.1, 0, 1)) * 0.7;
    }
    const mount = ph === 'mount' ? smoother((mt - 0.3) / 0.6) : 1, reach = ph === 'mount' ? smoother(mt / 0.42) : 1;
    this.load = mount;
    const grips = P[0].clone().add(P[1]).scale(0.5), out = grips.clone().sub(g.root).dot(flat);
    const tired = clamp((sess.effort - 0.3) * 1.2, 0, 1);
    const pel = g.root.clone().addScaled(right, lat).addScaled(flat, out + 0.17 * s);
    pel.y = sh - shH + Math.sin(time * 2.4 + seed) * 0.004;
    // never through the panel below the rungs
    const from = g.root.clone(); from.y += rig.restPelvis.y - (ph === 'mount' ? Math.sin(Math.PI * clamp(mt / 0.42, 0, 1)) * 0.05 * s : 0);
    pel.copy(from.lerp(pel, mount));
    if (!this.hasPelvis) { this.fPel.snap(pel); this.hasPelvis = true; for (const k of [0, 1]) this.feet[k].snap(new V3(g.root.x, g.root.y + 0.085 * s, g.root.z).addScaled(right, (k ? 1 : -1) * 0.1 * s)); }
    else pel.copy(this.fPel.to(pel, ph === 'mount' ? 16 : 19, dt));
    this.pelvisW.copy(pel);
    const push = clamp(this.fPel.v.y, -1, 1.4), tilt = mover < 0 ? 0 : (mover ? -1 : 1) * Math.sin(Math.PI * mt);
    const lean = WUP.clone().addScaled(flat, (0.05 + 0.1 * Math.max(0, push)) * mount).addScaled(right, tilt * 0.12).normalize();
    const face = fwd.clone().addScaled(right, tilt * 0.24).normalize();
    rig.torso(this.toLocalP(g, pel), this.dirLocal(g, WUP.clone().addScaled(right, -tilt * 0.06).normalize()), this.dirLocal(g, fwd.clone().addScaled(right, -tilt * 0.12).normalize()), this.dirLocal(g, lean), this.dirLocal(g, face));
    for (let l = 0; l < 2; l++) {
      const side = l ? 1 : -1, tgt = reach < 1 ? pel.clone().addScaled(right, side * 0.24 * s).addScaled(WUP, -0.05 * s).addScaled(fwd, 0.08 * s).lerp(P[l], reach).addScaled(flat, -Math.sin(Math.PI * reach) * 0.05) : P[l];
      rig.armIK(side, this.toLocalP(g, tgt), this.dirLocal(g, WUP.clone().scale(-0.75).addScaled(right, side * 0.75).addScaled(flat, 0.3)), this.dirLocal(g, reach < 0.5 ? fwd.clone().addScaled(WUP, 0.3).normalize() : WUP.clone().addScaled(flat, -0.45).normalize()), this.dirLocal(g, fwd));
      this.handW[l].copy(tgt);
    }
    // knees bent and shins trailing; they kick through a little on every pull
    for (let l = 0; l < 2; l++) {
      const side = l ? 1 : -1;
      const air = pel.clone().addScaled(right, side * 0.05 * s).addScaled(WUP, -(rig.thighLen * 0.9 + rig.shinLen * 0.32 + (l ? 0.03 : 0) * s)).addScaled(flat, (rig.shinLen * 0.78 + (l ? 0.03 : 0) * s) - clamp(push, -0.6, 1) * 0.16 * s);
      const floor = new V3(g.root.x, g.root.y + 0.085 * s, g.root.z).addScaled(right, side * 0.1 * s);
      const p = this.feet[l].to(floor.lerp(air, smooth(mount * 1.4)), 11, dt).clone();
      p.y = Math.max(p.y, g.root.y + 0.07 * s);
      rig.legIK(side, this.toLocalP(g, p), this.dirLocal(g, fwd.clone().addScaled(right, side * 0.14)), this.dirLocal(g, fwd.clone().lerp(WUP.clone().scale(-1).addScaled(flat, 0.35), mount).normalize()));
    }
    const eyes = pel.clone().addScaled(lean, 0.62 * s), at = st && mover >= 0 ? grip(mover, st.hold) : P[P[0].y > P[1].y ? 0 : 1].clone().addScaled(WUP, 0.25);
    rig.look(this.dirLocal(g, at.sub(eyes)), 1);
    if (tired > 0.1 && ph !== 'mount') rig.pelvisPos.x += Math.sin(time * 45) * 0.0015 * tired;
    this.vel.copy(this.fPel.v); this.lastPhase = ph;
  }

  /** where the hands last were, measured from the hips, and where they were on letting go */
  private handAt = [new V3(), new V3()]; private letGoAt = [new V3(), new V3()];
  noteHands(rig: Rig) { [B.handL, B.handR].forEach((b, k) => this.handAt[k].copy(rig.wp[b]).sub(rig.pelvisPos)); }
  /** The hands leave the holds and swing to the falling pose along a clean path, instead of whipping round. */
  private letGo(rig: Rig, side: number, to: V3, t: number) {
    const from = this.letGoAt[side < 0 ? 0 : 1], k = smooth(t / 0.5);
    return k >= 1 || !from.lenSq() ? to : to.lerp(from.clone().add(rig.pelvisPos), 1 - k);
  }

  /** Coming off a boulder: drop, soak it up through the legs, roll back onto the mat. */
  private poseFall(rig: Rig, sess: ClimbSession, g: ClimbGeom, time: number, seed: number) {
    const s = rig.layout.scaleY;
    const ph = sess.phase;
    if (this.lastPhase !== ph && !(ph === 'land' && this.landFromRope && this.lastPhase === 'land')) {
      if (ph !== 'land') { this.landFromRope = false; for (const k of [0, 1]) this.letGoAt[k].copy(this.handAt[k]); this.released.copy(this.pelvisW.lenSq() > 0 ? this.pelvisW : g.root.clone().addScaled(WUP, 1.5)); sess.releaseY = this.released.y; }
      else { this.released.copy(this.pelvisW); for (const v of this.letGoAt) v.set(0, 0, 0); }
      this.lastPhase = ph; this.fallS = null; this.wallS = clamp(this.released.y - g.root.y, 0.3, g.frame.length);
    }
    if (sess.drop && ph !== 'land') { this.poseDrop(rig, sess, g, seed); return; }
    const n = wallNormal(g.frame, g.laneU, 1);
    n.y = 0; n.normalize();
    const fwd = n.clone().scale(-1), right = V3.cross(WUP, fwd).normalize();
    const floorY = g.root.y, standY = floorY + rig.restPelvis.y;
    const pel = new V3();
    const t = sess.t;
    let crouch = 0, back = 0, air = false, up = 1, touch = 1;
    if (ph === 'land') {
      const u = clamp(t / 0.8, 0, 1);
      pel.copy(this.released).lerp(new V3(g.root.x, standY, g.root.z), smooth(u * 1.3));
      crouch = Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.35;
      pel.y = lerp(this.released.y, standY, smooth(u * 2.2)) - crouch * 0.3 * s;
    } else {
      const fall = ph === 'fall', out = fall ? 0.62 : 0.5;
      const h = Math.max(0, this.released.y - standY + 0.18 * s), T = Math.sqrt((2 * h) / 9.81) + 0.01;
      const legsOut = fall && h > 0.5, away = out * (T > 0.4 ? Math.min(1, t / T) : smooth(t / 0.45)); // a low drop is more of a step back
      if (t < T) {
        air = true;
        const hop = ph === 'jump' ? Math.sin(Math.min(1, t / 0.25) * Math.PI) * 0.03 : 0;
        pel.copy(this.released).addScaled(WUP, -0.5 * 9.81 * t * t + hop).addScaled(n, away);
        up = clamp(t / T, 0, 1);
      } else {
        const lt = t - T;
        touch = smooth(lt / 0.34);
        const sink = (T: number) => { const u = clamp(lt / T, 0, 1); return u * (2 - u); }; // the knees take the speed of the fall, then ease to a stop
        pel.copy(this.released).addScaled(n, away);
        const hard = clamp(h / 2, 0.35, 1);
        if (legsOut) {
          crouch = sink(0.2) * (1 - smooth((lt - 1.15) / 0.55));
          back = smooth((lt - 0.12) / 0.4) * (1 - smooth((lt - 0.8) / 0.4));
          pel.addScaled(n, back * 0.34 * s);
          pel.y = lerp(standY - crouch * 0.46 * s, floorY + 0.13 * s, back);
        } else {
          crouch = sink(0.16) * (1 - smooth((lt - 0.24) / 0.55));
          crouch *= hard;
          pel.y = standY - crouch * 0.42 * s;
        }
        // already nearly down there: get up from where they were
        const from = this.released.y - 4.905 * T * T; if (from < pel.y) pel.y = lerp(from, pel.y, smooth(lt / 0.55));
      }
    }
    // whatever the wall does below them (a slab, a volume, the next wall along), come down in front of it
    if (!this.fallS) this.fallS = [0, 0, 0, 0, 0, 0].map(() => ({ s: Math.max(0.4, this.wallS) }));
    for (let it = 0; it < 2; it++) [[-0.42, 0.2, 0], [0, 0.22, 0], [0.6, 0.2, 0], [-0.2, 0.1, 0.12 + 0.36 * crouch], [-0.55, 0.1, 0.12 + 0.2 * crouch], [-0.84, 0.09, 0.2]].forEach(([dy, room, front], i) => {
      const at = pel.clone().addScaled(WUP, dy * s).addScaled(fwd, front * s), w = clamp((at.y - floorY - 0.05) / 0.3, 0, 1); if (w <= 0) return;
      const e = gapTo(g.frame, at, this.fallS![i]), need = room * s - e.d; if (need > 0) pel.addScaled(n, (w * need) / Math.max(0.35, e.n.dot(n)));
      if (g.room) pel.addScaled(g.room.along, squeeze(g.room, at, 0.26 * s));
    });
    if (ph !== 'land') { sess.landX = pel.x; sess.landZ = pel.z; } else sess.landX = undefined;
    this.pelvisW.copy(pel); this.fPel.snap(pel); this.vel.set(0, 0, 0);
    const lean = crouch * 0.55 * (1 - back) - back * 0.85;
    rig.torso(this.toLocalP(g, pel), this.dirLocal(g, WUP.clone().addScaled(fwd, lean * 0.7 - (air ? 0.06 : 0)).normalize()), this.dirLocal(g, fwd.clone().addScaled(WUP, back * 0.6)), this.dirLocal(g, WUP.clone().addScaled(fwd, lean).normalize()), this.dirLocal(g, fwd.clone().addScaled(WUP, back * 0.4)));
    for (const side of [-1, 1]) {
      let foot: V3;
      if (air) foot = pel.clone().addScaled(WUP, -(rig.thighLen + rig.shinLen) * lerp(0.8, 0.93, up)).addScaled(right, side * 0.15 * s).addScaled(fwd, lerp(0.16, 0.02, up) + side * 0.05 * (1 - up));
      else {
        foot = new V3(pel.x, floorY + 0.085 * s, pel.z).addScaled(n, -back * 0.34 * s).addScaled(right, side * 0.16 * s).addScaled(fwd, (0.05 + 0.1 * crouch) * s + back * 0.14 * s);
        foot.y += back * (0.05 + (side > 0 ? 0.05 : 0)) * s;
      }
      rig.legIK(side, this.toLocalP(g, foot), this.dirLocal(g, fwd.clone().addScaled(right, side * 0.45).addScaled(WUP, back)), this.dirLocal(g, fwd.clone().addScaled(WUP, air ? -0.5 : back * 0.5 - 0.1).normalize()));
      const wind = Math.sin(t * 9 + side) * 0.12;
      let hand = pel.clone().addScaled(WUP, (0.62 + wind) * s).addScaled(right, side * (0.5 + wind * 0.3) * s).addScaled(n, 0.05 - wind);
      if (!air) {
        const rest = pel.clone().addScaled(right, side * 0.24 * s).addScaled(WUP, -0.06 * s).addScaled(fwd, 0.06 * s);
        const soak = pel.clone().addScaled(right, side * 0.3 * s).addScaled(WUP, 0.2 * s).addScaled(fwd, 0.36 * s);
        const cross = pel.clone().addScaled(right, side * 0.12 * s).addScaled(WUP, 0.42 * s).addScaled(fwd, 0.32 * s);
        hand = hand.lerp(rest.lerp(soak, crouch).lerp(cross, back), touch);
      }
      rig.armIK(side, this.letGo(rig, side, this.toLocalP(g, hand), t), this.dirLocal(g, WUP.clone().scale(-1).addScaled(right, side)), this.dirLocal(g, right.clone().scale(side).addScaled(WUP, 0.5).lerp(fwd.clone().addScaled(WUP, -0.6 + crouch), air ? 0 : touch).normalize()), this.dirLocal(g, right.clone().scale(-side)));
    }
    rig.look(this.dirLocal(g, fwd.clone().addScaled(WUP, air ? -0.7 : back * 0.5)), 1);
    void time; void seed;
  }

  /** Off the top: a proper drop into foam, on to the bag or under the water, then to the side and out over the edge. */
  private poseDrop(rig: Rig, sess: ClimbSession, g: ClimbGeom, seed: number) {
    const f = g.frame, kind = f.def.landing!, s = rig.layout.scaleY, S = SURFACE[kind], E = EDGE[kind], [tA, tB, tC] = STAGES[kind], D = depthOf(f);
    const n = wallDirToWorld(f, new V3(0, 0, 1)), side = wallDirToWorld(f, new V3(1, 0, 0)), stand = rig.restPelvis.y;
    const rel = this.released, zero = wallLocalToWorld(f, 0, 0, 0), ru = V3.sub(rel, zero, new V3()).dot(side), rz = V3.sub(rel, zero, new V3()).dot(n);
    const to = dropTo(f, ru, rz), P = (u: number, y: number, z: number) => wallLocalToWorld(f, u, y, z);
    // a little hop outwards, then gravity
    const hitY = S + (kind === 'bag' ? 0.34 : 0.8) * s, h = Math.max(0.2, rel.y - hitY), away = Math.hypot(to.z - rz, to.u - ru), T = Math.max(Math.sqrt((2 * h) / 9.81), away / 2.7), v0 = 4.905 * T - h / T;
    const vy = v0 - 9.81 * T, t = sess.t, lt = t - T;
    const pel = new V3(), F = n.clone().scale(-1);     // which way the chest faces
    let lean = 0, feet: V3[] = [], hands: V3[] = [], lookY = 0.1;
    const turn = (k: number) => { const a = smooth(k) * Math.PI * (seed % 2 < 1 ? 1 : -1); F.copy(n).scale(-Math.cos(a)).addScaled(side, Math.sin(a)); };
    const frame = () => ({ R: V3.cross(WUP, F).normalize() });
    const limb = (list: V3[], sd: number, x: number, y: number, z: number) => { const { R } = frame(); list[sd < 0 ? 0 : 1] = pel.clone().addScaled(R, sd * x * s).addScaled(WUP, y * s).addScaled(F, z * s); };
    if (lt < 0) {
      const k = t / T; pel.copy(P(ru + (to.u - ru) * k, rel.y + v0 * t - 4.905 * t * t, rz + (to.z - rz) * k));
      const w = sess.phase === 'fall' ? 1 : 0.55, a = t * 11 + seed;
      lean = kind === 'bag' ? -1.25 * smooth(k * 1.15) : -0.12 * k;
      for (const sd of [-1, 1]) {
        const c = Math.sin(a + sd * 1.3) * w, open = smooth(k * 3);
        if (kind === 'bag') { limb(feet, sd, 0.17, lerp(-0.8, 0.12, smooth(k * 1.2)), lerp(0.05, 0.72, smooth(k * 1.2))); limb(hands, sd, 0.3 + 0.45 * open, 0.5 + 0.12 * c, 0.1); }
        else { limb(feet, sd, 0.13, lerp(-0.84, kind === 'pool' ? -0.88 : -0.74, k), 0.06 + 0.16 * c * (1 - k * 0.5)); limb(hands, sd, 0.28 + 0.36 * open, 0.55 + 0.4 * open + 0.2 * c * (1 - k), 0.12 * c); }
      }
      lookY = -0.8;
    } else if (kind === 'bag') {
      // sprung: down into it, up again, and a wobble
      const rest = S + 0.12 * s, vv = Math.max(-6.5, vy), z = 0.3, w0 = 6.2, wd = w0 * Math.sqrt(1 - z * z), x0 = hitY - rest, e = Math.exp(-z * w0 * lt);
      const spring = Math.max(-0.62, e * (x0 * Math.cos(wd * lt) + ((vv + z * w0 * x0) / wd) * Math.sin(wd * lt)));
      const sit = smooth((lt - tA * 0.62) / (tA * 0.3)), k = clamp((lt - tA) / tB, 0, 1), o = clamp((lt - tA - tB) / tC, 0, 1);
      turn((lt - tA * 0.55) / (tA * 0.42));
      const shuffle = k * 5 - Math.floor(k * 5), zz = lerp(to.z, D - 0.34, (Math.floor(k * 5) + smooth(shuffle)) / 5);
      pel.copy(P(to.u, rest + spring + Math.sin(shuffle * Math.PI) * 0.06 * (k > 0 && k < 1 ? 1 : 0), zz));
      if (o > 0) { const q = smooth(o * 1.15); pel.copy(P(to.u, lerp(rest, stand, q) + Math.sin(q * Math.PI) * 0.12, lerp(D - 0.34, D + 0.45, smooth(o * 1.5)))); }
      lean = lerp(-1.3, 0.1, sit) * (1 - o);
      for (const sd of [-1, 1]) {
        const flop = e * Math.sin(lt * 9 + sd) * 0.18;
        limb(feet, sd, 0.18, lerp(0.05 + flop, lerp(-0.02, -0.88, o), sit), lerp(0.76, lerp(0.7 - 0.12 * Math.sin(shuffle * Math.PI), 0.04, smooth(o * 1.3)), sit));
        limb(hands, sd, lerp(0.72, 0.3, sit), lerp(0.42 + flop, lerp(0.02, -0.05, o), sit), lerp(0.05, lerp(-0.1, 0.03, o), sit));
        if (o > 0) feet[sd < 0 ? 0 : 1].y = Math.max(0.085 * s, feet[sd < 0 ? 0 : 1].y);
      }
    } else {
      const pool = kind === 'pool', deep = pool ? S - 1.55 * s : S - 0.52 * s, level = pool ? S - 0.42 * s : S - 0.12 * s, kk = Math.max(3, -vy / (hitY - deep));
      const sink = deep + (hitY - deep) * Math.exp(-kk * lt), up = smooth((lt - tA * 0.36) / (tA * 0.5)), k = clamp((lt - tA) / tB, 0, 1), o = clamp((lt - tA - tB) / tC, 0, 1);
      const cyc = k * (pool ? 3 : 6), move = pool ? (Math.floor(cyc) + smooth((cyc % 1) * 1.3)) / 3 : k, stroke = cyc % 1;
      turn((lt - tA * 0.6) / (tA * 0.4));
      const bob = Math.sin(lt * 3.1) * 0.025 * up, inner = D - RIM - 0.34;
      pel.copy(P(to.u, lerp(sink, level, up) + bob + (k > 0 && k < 1 && !pool ? Math.sin(cyc * Math.PI * 2) * 0.05 : 0), lerp(to.z, inner, Math.min(1, move))));
      const go = smooth(k * 6) * (1 - smooth((k - 0.86) / 0.14));
      lean = pool ? 0.15 + go * 0.85 : 0.1 + go * 0.36; lookY = pool ? 0.35 * go : 0;
      for (const sd of [-1, 1]) {
        if (pool) {
          // breaststroke, or treading water
          const r = smooth(stroke * 2.2), pull = smooth((stroke - 0.4) / 0.6);
          limb(feet, sd, 0.2 + 0.1 * Math.sin(stroke * 6), lerp(-0.72, -0.35, go), lerp(0.05, -0.55, go));
          limb(hands, sd, lerp(0.5, lerp(0.12, 0.5, pull), go), lerp(0.42 + 0.06 * Math.sin(lt * 5 + sd), 0.42, go), lerp(0.2, lerp(0.4 + 0.42 * r, 0.28, pull), go));
          hands[sd < 0 ? 0 : 1].y = lerp(hands[sd < 0 ? 0 : 1].y, S - 0.02, go);
        } else {
          const a = Math.sin(cyc * Math.PI + (sd > 0 ? 0 : Math.PI)), up2 = Math.exp(-lt * 2.5);
          limb(feet, sd, 0.14, -0.78, 0.22 * a * go); limb(hands, sd, 0.42 - 0.1 * go, 0.3 + 0.7 * up2 + 0.14 * Math.max(0, a) * go, 0.16 + 0.34 * a * go);
          hands[sd < 0 ? 0 : 1].y = Math.max(S + 0.05, hands[sd < 0 ? 0 : 1].y);
        }
      }
      if (o > 0) {
        // hands on the edge, knee up, over and down the other side
        const lift = smooth(o / 0.42), over = smooth((o - 0.5) / 0.42), rim = D - RIM * 0.5;
        pel.copy(P(to.u, lerp(lerp(level, E + 0.42 * s, lift), stand, over) + Math.sin(over * Math.PI) * 0.05, lerp(lerp(inner, rim - 0.06, lift), D + 0.45, over)));
        lean = 0.75 * Math.sin(Math.min(1, o * 1.25) * Math.PI) + 0.05; lookY = -0.35 * (1 - over);
        for (const sd of [-1, 1]) {
          const i = sd < 0 ? 0 : 1, { R } = frame(), on = smooth((o - (sd > 0 ? 0.12 : 0.34)) / 0.24), off = smooth((o - (sd > 0 ? 0.68 : 0.52)) / 0.26);
          const under = pel.clone().addScaled(WUP, -0.72 * s).addScaled(R, sd * 0.13 * s), top = P(to.u, E + 0.085 * s, rim).addScaled(R, sd * 0.13 * s), out = P(to.u, 0.085 * s, D + 0.47).addScaled(R, sd * 0.11 * s);
          feet[i] = under.lerp(top, on).lerp(out, off); feet[i].y += Math.sin(on * Math.PI) * 0.1 + Math.sin(off * Math.PI) * 0.12;
          const grip = P(to.u, E + 0.03, rim).addScaled(R, sd * 0.3 * s), rel2 = pel.clone().addScaled(R, sd * 0.25 * s).addScaled(WUP, -0.04 * s).addScaled(F, 0.05);
          hands[i] = hands[i].lerp(grip, smooth(o / 0.1)).lerp(rel2, smooth((o - 0.55) / 0.3));
        }
      }
    }
    sess.landX = pel.x; sess.landZ = pel.z;
    this.pelvisW.copy(pel); this.fPel.snap(pel); this.vel.set(0, 0, 0);
    const { R } = frame(), up = WUP.clone().scale(Math.cos(lean)).addScaled(F, Math.sin(lean)), front = F.clone().scale(Math.cos(lean)).addScaled(WUP, -Math.sin(lean));
    const hipUp = WUP.clone().scale(Math.cos(lean * 0.8)).addScaled(F, Math.sin(lean * 0.8)), hipF = F.clone().scale(Math.cos(lean * 0.8)).addScaled(WUP, -Math.sin(lean * 0.8));
    rig.torso(this.toLocalP(g, pel), this.dirLocal(g, hipUp), this.dirLocal(g, hipF), this.dirLocal(g, up), this.dirLocal(g, front));
    for (const sd of [-1, 1]) {
      const i = sd < 0 ? 0 : 1;
      rig.legIK(sd, this.toLocalP(g, feet[i]), this.dirLocal(g, F.clone().addScaled(R, sd * 0.4).addScaled(WUP, 0.35).normalize()), this.dirLocal(g, F.clone().addScaled(WUP, -0.25).normalize()));
      rig.armIK(sd, this.letGo(rig, sd, this.toLocalP(g, hands[i]), t), this.dirLocal(g, WUP.clone().scale(-1).addScaled(R, sd * 0.8).normalize()), this.dirLocal(g, F.clone().addScaled(R, sd * 0.4).addScaled(WUP, 0.2).normalize()), this.dirLocal(g, R.clone().scale(-sd).addScaled(WUP, -0.4).normalize()));
    }
    rig.look(this.dirLocal(g, F.clone().addScaled(WUP, lookY).normalize()), 1);
  }

  private toLocalP(g: ClimbGeom, p: V3) { return this.toLocal(g, p, new V3()); }

  /** nearest point on the wall profile to a world position */
  private nearestS(g: ClimbGeom, p: V3) {
    const f = g.frame; let best = 1e9, bs = this.wallS;
    const tmp = new V3();
    for (let k = -3; k <= 3; k++) for (const w of [0.6, 0.12]) { const q = clamp(this.wallS + k * w, 0.15, f.length - 0.05); wallPoint(f, g.laneU, q, tmp); const d = tmp.distTo(p); if (d < best) { best = d; bs = q; } }
    return (this.wallS = bs);
  }

  /** On the rope: a real weight on a spring. Falls run out and catch, swings hit the wall feet first. */
  private poseRope(rig: Rig, sess: ClimbSession, g: ClimbGeom, time: number, seed: number, dt: number) {
    const s = rig.layout.scaleY, f = g.frame;
    const lead = f.def.discipline === 'lead';
    if (this.hangT < 0) {
      this.hangT = 0;
      if (this.pelvisW.lenSq() === 0 || !this.hasPelvis) this.pelvisW.copy(wallPoint(f, g.laneU, Math.max(1, sess.lowerS))).addScaled(wallNormal(f, g.laneU, 1), 0.7);
      this.body.copy(this.pelvisW);
      this.wallS = clamp(this.body.y - g.root.y, 0.3, f.length);
      this.ceil = this.body.y - (sess.phase === 'hang' ? (lead ? 0.1 : 0.28) : 0.12);
      if (sess.phase === 'hang') this.vel.addScaled(wallNormal(f, g.laneU, this.wallS), lead ? 1.1 : 0.6);
      else this.vel.scale(0.3);
      this.hasPelvis = true;
      for (const k of [0, 1]) this.feet[k].snap(this.body.clone().addScaled(WUP, -0.8 * s));
    }
    this.hangT += dt;
    const top = sess.topped || !lead ? g.top : g.qd[Math.max(0, (sess.clips ?? 1) - 1)] ?? g.top;
    // where the rope would hold the climber once everything has settled
    const want = wallPoint(f, g.laneU, clamp(sess.phase === 'take' ? f.length - 0.35 : sess.lowerS, 0.3, f.length));
    const ty = Math.max(g.root.y + rig.restPelvis.y * 0.96, Math.min(want.y, this.ceil, top.y - 0.55 * s));
    const near = smooth((g.root.y + rig.restPelvis.y + 1.4 - ty) / 1.4); // drifting back over the mat spot
    const w = sess.auto ? 8.5 : lead && sess.phase === 'hang' ? 5.4 : 7, z = sess.auto ? 0.9 : lead ? 0.34 : 0.45;
    const L = Math.max(0.3, top.y - ty) - 9.81 / (w * w);
    const acc = new V3(), d = new V3(), nn = new V3();
    let left = Math.min(dt, 0.25), wd = 1;
    while (left > 1e-5) {
      const h = Math.min(left, 1 / 120); left -= h;
      acc.set(0, -9.81, 0);
      V3.sub(top, this.body, d); const dl = d.len(); d.scale(1 / Math.max(1e-6, dl));
      if (dl > L) { const vr = this.vel.dot(d); acc.addScaled(d, Math.max(0, w * w * (dl - L) - 2 * z * w * vr)); }
      // legs meet the wall and push back
      const cs = this.nearestS(g, this.body), cp = wallPoint(f, g.laneU, cs);
      wallNormal(f, g.laneU, cs, nn);
      wd = V3.sub(this.body, cp, new V3()).dot(nn);
      const reach = 0.62 * s;
      if (wd < reach) { const vn = this.vel.dot(nn); acc.addScaled(nn, (reach - wd) * 60 - Math.min(0, vn) * 9 - Math.max(0, vn) * 3); }
      // air drag, and the belayer's rope steadying the swing
      acc.x -= this.vel.x * 0.9; acc.z -= this.vel.z * 0.9;
      if (near > 0) { acc.x += ((g.root.x - this.body.x) * 14 - this.vel.x * 6) * near; acc.z += ((g.root.z - this.body.z) * 14 - this.vel.z * 6) * near; }
      this.vel.addScaled(acc, h);
      this.body.addScaled(this.vel, h);
      const floor = g.root.y + rig.restPelvis.y * 0.94;
      if (this.body.y < floor) { this.body.y = floor; if (this.vel.y < 0) this.vel.y = 0; }
    }
    const pel = this.pelvisW.copy(this.body);
    this.fPel.snap(pel);
    const cs = this.nearestS(g, pel), n = wallNormal(f, g.laneU, cs), up = wallUp(f, g.laneU, cs);
    const flat = new V3(n.x, 0, n.z).normalize();
    const fwd = flat.clone().scale(-1);
    const right = V3.cross(WUP, fwd).normalize();
    const falling = sess.phase === 'hang' && this.vel.y < -1.6;
    const drop = clamp(-this.vel.y / 6, 0, 1) * (sess.phase === 'hang' ? 1 : 0);
    // sit back into the harness; the body tips with the swing
    const sit = clamp(this.hangT / 0.5, 0, 1) * (1 - near * 0.75);
    const swing = this.vel.dot(flat);
    const chestUp = WUP.clone().addScaled(flat, 0.34 * sit - clamp(swing, -1.5, 1.5) * 0.12 - drop * 0.15).addScaled(right, noise1(time * 0.4, seed) * 0.06).normalize();
    rig.torso(this.toLocalP(g, pel), this.dirLocal(g, WUP.clone().addScaled(flat, 0.6 * sit).normalize()), this.dirLocal(g, fwd.clone().addScaled(WUP, 0.4 * sit).normalize()), this.dirLocal(g, chestUp), this.dirLocal(g, fwd));
    const walking = sess.phase === 'lower';
    const legR = (rig.thighLen + rig.shinLen) * 0.96;
    const onWall = 1 - smooth((wd - 0.85 * s) / (0.35 * s));
    for (const side of [-1, 1]) {
      const i = side < 0 ? 0 : 1;
      // little steps down the wall
      const ph = (sess.lowerS * 2.1 + (side > 0 ? 0.5 : 0)) % 1, st = walking ? 1 - ph * 2 : side * 0.25, lift = walking ? Math.max(0, Math.sin(ph * Math.PI * 2 + Math.PI)) : 0;
      const fs = clamp(cs - 0.42 * s - st * 0.13 * s, 0.05, f.length);
      const fp = wallPoint(f, g.laneU + side * 0.15, fs).addScaled(wallNormal(f, g.laneU, fs), 0.09 * s + lift * 0.09 * s);
      const air = pel.clone().addScaled(WUP, -legR * (0.8 + side * 0.05)).addScaled(right, side * 0.12 * s).addScaled(flat, -0.2 * s - clamp(swing, -1.5, 1.5) * 0.16 + Math.sin(time * 1.7 + side + seed) * 0.05);
      const goal = air.lerp(fp, onWall * lerp(1, 0.3, smooth((drop - 0.3) / 0.4)));
      const stand = new V3(g.root.x, g.root.y + 0.085 * s, g.root.z).addScaled(right, side * 0.1 * s);
      goal.lerp(stand, smooth((near - 0.35) / 0.6));
      if (goal.y < g.root.y + 0.085 * s) goal.y = g.root.y + 0.085 * s;
      const p = this.feet[i].to(goal, walking ? 15 : 10, dt);
      rig.legIK(side, this.toLocalP(g, p), this.dirLocal(g, WUP.clone().addScaled(fwd, 0.5).addScaled(right, side * 0.35)), this.dirLocal(g, fwd.clone().addScaled(up, lerp(-0.3, 0.45, onWall)).normalize()));
      let hp: V3, fing = WUP.clone();
      const ropeDir = V3.sub(top, pel, new V3()).normalize();
      const grip = pel.clone().addScaled(ropeDir, (0.44 + (side < 0 ? 0.13 : 0)) * s).addScaled(fwd, 0.19 * s).addScaled(right, side * 0.03);
      if (falling) { hp = grip.lerp(pel.clone().addScaled(WUP, 0.68 * s).addScaled(right, side * 0.42 * s).addScaled(fwd, 0.22 * s), drop); fing = WUP.clone().addScaled(right, side * 0.5).normalize(); }
      else if (walking && side > 0 && sess.lowerS > 1.6 && seed % 3 > 1) hp = pel.clone().addScaled(right, 0.34 * s).addScaled(WUP, (0.02 + Math.sin(time * 1.4) * 0.05) * s).addScaled(fwd, 0.12 * s), fing = fwd.clone().addScaled(WUP, -0.6).normalize();
      else hp = grip;
      rig.armIK(side, this.toLocalP(g, hp), this.dirLocal(g, WUP.clone().scale(-1).addScaled(right, side)), this.dirLocal(g, fing), this.dirLocal(g, right.clone().scale(-side)));
    }
    const lookDn = walking ? -0.7 : sess.phase === 'take' ? -0.5 : 0.55;
    rig.look(this.dirLocal(g, WUP.clone().scale(lookDn).addScaled(walking || sess.phase === 'take' ? flat : fwd, 1).addScaled(right, Math.sin(time * 0.5 + seed) * 0.5)), 1);
    // the landing that follows starts from here
    this.released.copy(pel); sess.releaseY = pel.y;
    this.landFromRope = true; this.lastPhase = sess.phase;
  }
}
