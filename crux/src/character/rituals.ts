// Hand-keyed activities: tying in, partner checks, chalking, clipping in, selfies,
// pizza-making and so on. Hands follow keyframed paths (metres on a 1.75 m body,
// height measured from the hips) and IK works out the arms.
import { V3, clamp, lerp, noise1, smooth } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import { armFK, fwdYaw, lookAt, relaxedArms, stand, strideOf, upTilt, type PoseCtx } from './poses';

type Key = [t: number, x: number, y: number, z: number];
const tv = new V3();

/** Smooth path through keys: eased segments that share tangents, so hands never stop dead. */
export function track(k: number, keys: Key[], out = new V3()) {
  let i = 0;
  while (i < keys.length - 2 && k > keys[i + 1][0]) i++;
  const a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(keys.length - 1, i + 2)];
  const u = clamp((k - b[0]) / Math.max(1e-4, c[0] - b[0]), 0, 1), u2 = u * u, u3 = u2 * u;
  const h = (j: 1 | 2 | 3) => {
    const m0 = (c[j] - a[j]) * 0.5 * ((c[0] - b[0]) / Math.max(1e-3, c[0] - a[0])) * 1.6, m1 = (d[j] - b[j]) * 0.5 * ((c[0] - b[0]) / Math.max(1e-3, d[0] - b[0])) * 1.6;
    return (2 * u3 - 3 * u2 + 1) * b[j] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * c[j] + (u3 - u2) * m1;
  };
  return out.set(h(1), h(2), h(3));
}

const FWD = new V3(0, 0.15, 1).normalize();
/** Put a hand at a keyed point. palm faces inward unless told otherwise. */
function hand(rig: Rig, side: number, p: V3, o: { fingers?: V3; palm?: V3; pole?: V3 } = {}) {
  const s = rig.layout.scaleY;
  tv.set(p.x * s, rig.restPelvis.y + p.y * s, p.z * s);
  rig.armIK(side, tv, o.pole ?? new V3(side, -0.7, -0.45), o.fingers ?? FWD, o.palm ?? new V3(-side, 0.1, 0));
}

/** Figure-of-eight: fetch the end, tie the eight, thread the harness, follow it back, dress it. */
export function poseTieIn(rig: Rig, c: PoseCtx) {
  const k = c.k;
  stand(rig, c, { lean: 0.1 + 0.08 * Math.sin(k * Math.PI), sway: 0.35, stance: 1.15 });
  const fid = Math.sin(c.t * 5.5) * 0.008;
  const R = track(k, [
    [0, 0.2, -0.02, 0.1], [0.07, 0.3, 0.2, 0.42], [0.14, 0.1, 0.2, 0.3],
    // around and through to make the eight
    [0.2, -0.06, 0.27, 0.3], [0.25, -0.03, 0.14, 0.33], [0.3, 0.12, 0.2, 0.28], [0.35, 0.02, 0.27, 0.27], [0.4, 0.13, 0.17, 0.3],
    // down through the leg loop, up behind the belt
    [0.46, 0.05, -0.1, 0.24], [0.52, 0.03, 0.0, 0.16], [0.57, 0.05, 0.1, 0.24],
    // follow the eight back round
    [0.63, -0.04, 0.12, 0.27], [0.68, 0.09, 0.03, 0.27], [0.73, -0.03, 0.02, 0.26], [0.79, 0.11, 0.12, 0.27],
    // pull each strand tight
    [0.85, 0.05, 0.05, 0.22], [0.9, 0.2, 0.1, 0.32], [0.94, 0.05, 0.05, 0.22], [0.98, 0.17, 0.16, 0.34], [1, 0.14, 0.02, 0.16],
  ]);
  const L = track(k, [
    [0, -0.18, -0.03, 0.08], [0.1, -0.08, 0.16, 0.3], [0.2, -0.05, 0.2, 0.31], [0.3, -0.07, 0.19, 0.3], [0.4, -0.06, 0.18, 0.3],
    [0.47, -0.07, 0.02, 0.2], [0.55, -0.05, 0.06, 0.2], [0.65, -0.05, 0.07, 0.24], [0.8, -0.05, 0.07, 0.24],
    [0.9, -0.08, -0.02, 0.2], [0.94, -0.05, 0.05, 0.22], [0.98, -0.1, -0.06, 0.2], [1, -0.16, 0, 0.12],
  ]);
  R.y += fid; L.y -= fid;
  hand(rig, 1, R, { fingers: new V3(-0.55, -0.15, 0.8).normalize(), palm: new V3(-0.6, -0.5, -0.3).normalize() });
  hand(rig, -1, L, { fingers: new V3(0.55, -0.1, 0.8).normalize(), palm: new V3(0.6, -0.4, -0.3).normalize() });
  rig.look(new V3(0.03 + (R.x - 0.03) * 0.6, k < 0.08 ? -0.2 : -0.95, 0.75), 1);
}

export function poseUntie(rig: Rig, c: PoseCtx) {
  const k = c.k;
  stand(rig, c, { lean: 0.09, sway: 0.4, stance: 1.1 });
  const w = Math.sin(c.t * 7) * 0.016 * during(k, -1, 0.6);
  const R = track(k, [[0, 0.16, 0, 0.14], [0.12, 0.05, 0.06, 0.22], [0.25, 0.08, 0.1, 0.27], [0.38, 0.02, 0.05, 0.24], [0.5, 0.13, 0.14, 0.31], [0.62, 0.04, 0.02, 0.2], [0.74, 0.2, 0.12, 0.42], [0.84, 0.34, -0.02, 0.4], [1, 0.2, -0.04, 0.06]]);
  const L = track(k, [[0, -0.16, 0, 0.12], [0.12, -0.05, 0.05, 0.21], [0.55, -0.06, 0.06, 0.22], [0.7, -0.05, 0.0, 0.18], [1, -0.18, -0.03, 0.06]]);
  hand(rig, 1, R.add(tv.set(w, w, 0)), { fingers: new V3(-0.5, -0.1, 0.85).normalize() });
  hand(rig, -1, L.add(tv.set(-w, 0, 0)), { fingers: new V3(0.5, -0.1, 0.85).normalize() });
  rig.look(new V3(k > 0.72 ? 0.5 : 0.04, -0.9, 0.8), 1);
}

/** Partner check. The climber shows the knot, tugs it, then points at the device. */
export function poseCheck(rig: Rig, c: PoseCtx) {
  const k = c.k;
  stand(rig, c, { sway: 0.6, lean: 0.04 });
  const tug = during(k, 0.12, 0.45) * (0.5 - 0.5 * Math.cos((k - 0.12) * 38)) * 0.05;
  hand(rig, 1, track(k, [[0, 0.15, 0, 0.12], [0.12, 0.04, 0.06, 0.24], [0.45, 0.04, 0.07, 0.25], [0.58, 0.24, 0.24, 0.3], [0.78, 0.23, 0.22, 0.3], [0.9, 0.1, 0.34, 0.3], [1, 0.2, -0.02, 0.08]]).add(tv.set(0, tug, tug)));
  hand(rig, -1, track(k, [[0, -0.16, 0, 0.1], [0.2, -0.13, -0.02, 0.15], [0.7, -0.13, -0.02, 0.15], [1, -0.18, -0.04, 0.05]]));
  if (k < 0.42) rig.look(new V3(0, -0.9, 0.8), 1); else lookAt(rig, c, 1, new V3(c.partnerSide * 0.8, -0.15, 1));
}

/** 1 between a and b, easing in and out over a short while either side */
const during = (k: number, a: number, b: number, e = 0.05) => smooth(clamp((k - a + e) / (2 * e), 0, 1)) * (1 - smooth(clamp((k - b + e) / (2 * e), 0, 1)));

/** Both hands into the bag in turn, a clap and a rub, then a shake. */
export function poseChalkUp(rig: Rig, c: PoseCtx) {
  const k = c.k;
  const dip = Math.sin(c.t * 11) * 0.014;
  stand(rig, c, { lean: 0.02 + 0.03 * during(k, -1, 0.55), chestYaw: -0.18 * during(k, -1, 0.3) + 0.18 * during(k, 0.3, 0.55), sway: 0.4 });
  const back: V3 = new V3(0, -1, -0.15).normalize();
  const rub = during(k, 0.6, 0.84) * Math.sin(c.t * 13) * 0.045;
  hand(rig, 1, track(k, [[0, 0.2, -0.03, 0.05], [0.1, 0.17, 0.02, -0.12], [0.16, 0.045, -0.02, -0.2], [0.29, 0.045, -0.02, -0.2], [0.38, 0.24, 0.08, 0.05], [0.58, 0.03, 0.3, 0.29], [0.84, 0.03, 0.3, 0.29], [0.93, 0.26, 0.05, 0.18], [1, 0.2, -0.03, 0.07]]).add(tv.set(0, dip * during(k, -1, 0.29) + rub, 0)), k < 0.33 ? { fingers: back, palm: new V3(-0.4, 0, 1).normalize(), pole: new V3(1, 0.1, -0.5) } : { fingers: new V3(-0.2, 0.8, 0.5).normalize() });
  hand(rig, -1, track(k, [[0, -0.2, -0.03, 0.05], [0.12, -0.23, 0, -0.02], [0.24, -0.2, 0.01, -0.13], [0.37, -0.045, -0.02, -0.2], [0.48, -0.045, -0.02, -0.2], [0.55, -0.2, 0.12, 0.06], [0.62, -0.03, 0.3, 0.29], [0.84, -0.03, 0.3, 0.29], [0.93, -0.26, 0.05, 0.18], [1, -0.2, -0.03, 0.07]]).add(tv.set(0, dip * during(k, 0.36, 0.48) - rub, 0)), k > 0.24 && k < 0.5 ? { fingers: back, palm: new V3(0.4, 0, 1).normalize(), pole: new V3(-1, 0.1, -0.5) } : { fingers: new V3(0.2, 0.8, 0.5).normalize() });
  if (k > 0.56 && k < 0.86) rig.look(new V3(0, -0.45, 1), 1); else lookAt(rig, c, 1, new V3(0, 0.5, 1));
}

/**
 * Working a belay gate. In: unclip the carabiner from the top, walk the gate down as it folds,
 * clip the carabiner to the belay loop and give it two good tugs. Out: pick the gate up by its
 * loop, walk it back upright, then move the carabiner from harness to gate.
 * `loop` is where the gate's loop is right now, in the person's own space.
 */
export function poseGate(rig: Rig, c: PoseCtx, out: boolean, loop: V3) {
  const s = rig.layout.scaleY, k = c.k, ramp = (a: number, b: number) => smooth(clamp((k - a) / (b - a), 0, 1));
  // how much each hand belongs to the gate
  const left = out ? ramp(0.2, 0.3) * (1 - ramp(0.88, 0.97)) : ramp(0.02, 0.12) * (1 - ramp(0.33, 0.41)), right = out ? ramp(0.72, 0.8) * (1 - ramp(0.88, 0.96)) : ramp(0.03, 0.13) * (1 - ramp(0.2, 0.27));
  const low = clamp((1.02 * s - loop.y) / (0.85 * s), 0, 1) * left, bend = smooth(low);
  stand(rig, c, { sway: 0.3 * (1 - bend), lean: 0.05 });
  const go = smooth(clamp(c.speed / 0.4, 0, 1)), legs = Math.max(go, smooth(clamp(bend / 0.15, 0, 1)));
  if (legs > 0.001) {
    // a squat with a straight-ish back, one foot ahead of the other, stepping as the gate comes and goes
    const p = rig.pelvisPos, feet = [rig.wp[B.footL].clone(), rig.wp[B.footR].clone()], half = strideOf(Math.max(0.45, c.speed), s) * 0.5 * go;
    if (bend > 0.001) rig.torso(new V3(p.x, p.y - 0.36 * bend * s, p.z - 0.17 * bend * s), upTilt(0, 0.5 * bend), fwdYaw(0), upTilt(0, 0.05 + 0.92 * bend), fwdYaw(0));
    for (const side of [-1, 1]) {
      const ph = c.phase + (side > 0 ? Math.PI : 0), was = feet[side < 0 ? 0 : 1];
      tv.set(lerp(was.x, side * 0.12 * s, legs), lerp(was.y, (0.085 + Math.max(0, -Math.sin(ph)) * 0.07 * go) * s, legs), lerp(was.z, (side < 0 ? 0.11 : -0.1) * s * bend * (1 - go) + Math.cos(ph) * half, legs));
      rig.legIK(side, tv, new V3(side * 0.35, 0, 1), new V3(side * 0.2, -0.12, 1).normalize());
    }
  }
  const tug = out ? 0 : ramp(0.76, 0.8) * (1 - ramp(0.95, 1)) * Math.max(0, Math.sin((k - 0.76) * 58)) * 0.075, y0 = rig.pelvisPos.y;
  const R1 = out ? track(k, [[0, 0.22, -0.02, 0.06], [0.2, 0.2, 0.02, 0.1], [0.54, 0.16, 0.02, 0.16], [0.61, 0.04, 0.0, 0.19], [0.7, 0.04, 0.02, 0.2], [0.76, 0.1, 0.2, 0.3], [0.95, 0.2, 0.02, 0.12], [1, 0.2, -0.02, 0.07]])
    : track(k, [[0, 0.2, -0.02, 0.06], [0.26, 0.2, 0.34, 0.36], [0.44, 0.17, 0.26, 0.3], [0.58, 0.05, 0.06, 0.22], [0.66, 0.03, 0.0, 0.18], [0.73, 0.04, 0.02, 0.19], [0.79, 0.03, 0.3, 0.25], [0.95, 0.03, 0.3, 0.25], [1, 0.19, 0, 0.08]]);
  const L1 = out ? track(k, [[0, -0.2, -0.02, 0.06], [0.95, -0.2, 0, 0.1], [1, -0.2, -0.02, 0.06]]) : track(k, [[0, -0.2, -0.02, 0.06], [0.42, -0.2, 0.02, 0.12], [0.56, -0.07, 0.02, 0.19], [0.7, -0.05, 0.0, 0.18], [0.78, -0.12, -0.02, 0.14], [1, -0.2, -0.02, 0.06]]);
  const place = (side: number, q: V3, w: number) => {
    tv.set(lerp(q.x * s, loop.x + side * 0.035, w), lerp(y0 + (q.y - (side > 0 ? tug : 0)) * s, Math.max(0.09, loop.y + 0.015), w), lerp(q.z * s, loop.z - 0.075, w));
    rig.armIK(side, tv, new V3(side, lerp(-0.7, -0.35, bend), -0.45), w > 0.5 ? new V3(-side * 0.25, lerp(0.35, -0.85, bend), 0.9).normalize() : FWD, new V3(-side, 0.1, 0));
  };
  place(1, R1, right); place(-1, L1, left);
  const eye = rig.layout.joints[B.head].y;
  rig.look(left > 0.3 || right > 0.3 ? new V3(loop.x, loop.y - eye + 0.4 * bend * s, Math.max(0.25, loop.z)).normalize() : new V3(0.03, !out && k > 0.8 ? 0.75 : -0.85, 0.8), 1);
}

/** Rehearsing the moves from the ground, hands in the air. */
export function poseMime(rig: Rig, c: PoseCtx) {
  stand(rig, c, { sway: 0.9, lean: -0.05 });
  const beat = c.t * 0.95 + c.seed;
  for (const side of [-1, 1]) {
    const p = beat + (side > 0 ? 0.5 : 0), i = Math.floor(p), u = smooth((p - i) / 0.55);
    const at = (n: number, a: number) => noise1(n * 1.7 + side * 9, c.seed + a);
    const x = side * 0.16 + lerp(at(i, 1), at(i + 1, 1), u) * 0.14, y = 0.62 + lerp(at(i, 2), at(i + 1, 2), u) * 0.2, z = 0.36 + Math.sin(Math.PI * clamp((p - i) / 0.55, 0, 1)) * -0.08;
    hand(rig, side, new V3(x, y, z), { fingers: new V3(-side * 0.1, 0.85, 0.5).normalize(), palm: new V3(0, -0.2, 1).normalize(), pole: new V3(side, -0.8, 0) });
  }
  lookAt(rig, c, 1, new V3(0, 0.75, 1));
}

export function poseHighFive(rig: Rig, c: PoseCtx) {
  const k = clamp(c.t / 1.7, 0, 1);
  const hit = Math.exp(-(((k - 0.42) / 0.12) ** 2));
  stand(rig, c, { lean: 0.02 + hit * 0.08, chestYaw: -0.25 * hit, sway: 0.5 });
  hand(rig, 1, track(k, [[0, 0.2, -0.02, 0.06], [0.2, 0.34, 0.6, 0.02], [0.42, 0.22, 0.6, 0.42], [0.52, 0.24, 0.48, 0.36], [0.75, 0.22, 0.1, 0.2], [1, 0.2, -0.02, 0.06]]), { fingers: new V3(0, 1, 0.15).normalize(), palm: new V3(-0.1, 0, 1).normalize(), pole: new V3(1, -0.5, -0.4) });
  armFK(rig, -1, -0.1, 0.12, 0.35);
  lookAt(rig, c, 1);
}

/** Looking over new kit in the mirror: turn one way, then the other, smooth it down. */
export function poseMirror(rig: Rig, c: PoseCtx) {
  const a = Math.sin(c.t * 1.05);
  stand(rig, c, { yaw: a * 0.75, chestYaw: a * 0.18, sway: 0.4 });
  const pat = Math.sin(c.t * 3) * 0.03;
  hand(rig, 1, new V3(0.19, -0.02 + pat, 0.08 - a * 0.05), { fingers: new V3(-0.4, -0.7, 0.4).normalize() });
  hand(rig, -1, new V3(-0.19, -0.02 - pat, 0.08 + a * 0.05), { fingers: new V3(0.4, -0.7, 0.4).normalize() });
  rig.look(new V3(-a * 0.4, -0.55, 1), 1);
}

export function poseSelfie(rig: Rig, c: PoseCtx, guest: boolean) {
  const s = c.partnerSide;
  stand(rig, c, { sway: 0.5, side: -s * 0.02 });
  rig.torso(rig.pelvisPos.clone(), new V3(s * 0.06, 1, 0).normalize(), new V3(0, 0, 1), new V3(s * 0.12, 1, 0).normalize(), new V3(0, 0, 1));
  if (guest) {
    // thumbs up, arm round a shoulder
    hand(rig, s || 1, new V3((s || 1) * 0.42, 0.42, 0.02), { pole: new V3(s, 0.2, -0.6), fingers: new V3(s, 0.1, 0.1).normalize() });
    hand(rig, -(s || 1), new V3(-(s || 1) * 0.2, 0.3, 0.26), { fingers: new V3((s || 1) * 0.4, 0.6, 0.6).normalize() });
  } else {
    hand(rig, 1, new V3(0.24, 0.68 + Math.sin(c.t * 2) * 0.01, 0.5), { fingers: new V3(-0.1, 0.9, 0.3).normalize(), palm: new V3(-0.1, 0, -1).normalize() });
    hand(rig, -1, new V3(-0.2, 0.5, 0.22), { fingers: new V3(0.1, 1, 0.2).normalize(), palm: new V3(0, 0, 1) });
  }
  rig.look(new V3(guest ? s * 0.12 : 0.12, 0.12, 1), 1);
}

/** Speaking to a crowd with a microphone. */
export function posePresent(rig: Rig, c: PoseCtx) {
  const g = (a: number, f = 0.8) => noise1(c.time * f, c.seed + a);
  stand(rig, c, { sway: 1.5, yaw: g(1, 0.3) * 0.35, chestYaw: g(2, 0.5) * 0.15 });
  hand(rig, 1, new V3(0.1, 0.47 + g(3) * 0.01, 0.25), { fingers: new V3(-0.85, 0.15, 0.3).normalize(), palm: new V3(-0.2, 0.2, -1).normalize(), pole: new V3(1, -1.1, 0.1) });
  const big = smooth(clamp(g(4, 0.45) * 2.4, 0, 1));
  hand(rig, -1, new V3(-0.24 - big * 0.2 + g(5) * 0.08, 0.14 + big * 0.42 + g(6) * 0.08, 0.26 + g(7) * 0.06), { fingers: new V3(-0.4, 0.4, 0.8).normalize(), palm: new V3(0.3, 0.9, 0.1).normalize() });
  lookAt(rig, c, 0.9, new V3(0, 0, 1));
}

export function poseWave(rig: Rig, c: PoseCtx) {
  stand(rig, c, { sway: 1, chestYaw: Math.sin(c.t * 0.9) * 0.25 });
  hand(rig, 1, new V3(0.3 + Math.sin(c.t * 7) * 0.1, 0.92, 0.1), { fingers: new V3(Math.sin(c.t * 7) * 0.35, 1, 0).normalize(), palm: new V3(0, 0, 1), pole: new V3(1, -0.4, -0.2) });
  armFK(rig, -1, -0.1, 0.12, 0.3);
  rig.look(new V3(Math.sin(c.t * 0.9) * 0.6, 0.05, 1), 1);
}

export function posePodium(rig: Rig, c: PoseCtx) {
  const v = c.variant, up = v === 0 ? 1 : 0.55 + 0.45 * Math.sin(c.t * 1.1 + v);
  const hop = Math.max(0, Math.sin(c.t * 4.2 + v)) * 0.025 * (v === 0 ? 1.6 : 0.8);
  stand(rig, c, { sway: 0.8, crouch: -hop });
  if (v === 0) for (const s of [-1, 1]) hand(rig, s, new V3(s * 0.1, 0.98 + Math.sin(c.t * 3) * 0.05, 0.1), { fingers: new V3(-s * 0.3, 1, 0).normalize(), pole: new V3(s, 0, -0.2) });
  else {
    hand(rig, 1, new V3(0.24, lerp(0.1, 0.95, up), 0.14), { fingers: new V3(0, 1, 0.1).normalize(), palm: new V3(0, 0, 1) });
    armFK(rig, -1, -0.1, 0.15, 0.4);
  }
  rig.look(new V3(Math.sin(c.t * 0.7 + v) * 0.5, 0.05, 1), 1);
}

/** Stretch and toss the dough, spread the sauce, slide it in with the peel, turn it, serve. */
export function posePizza(rig: Rig, c: PoseCtx) {
  const k = c.k; // 0..1 through one order, or idling when 0
  if (k <= 0) { stand(rig, c, { sway: 0.8 }); const w = Math.sin(c.time * 2.6) * 0.09; hand(rig, 1, new V3(0.12 + w, 0.08, 0.36), { fingers: new V3(0, -0.3, 1).normalize(), palm: new V3(0, -1, 0) }); hand(rig, -1, new V3(-0.2, 0.06, 0.3), { palm: new V3(0, -1, 0) }); lookAt(rig, c, 0.8, new V3(0.1, -0.2, 1)); return; }
  if (k < 0.38) {
    // toss: hands dip, throw, follow it up, catch
    const cyc = (c.t * 0.9) % 1, th = cyc < 0.3 ? -Math.sin((cyc / 0.3) * Math.PI) * 0.1 : Math.sin(((cyc - 0.3) / 0.7) * Math.PI) * 0.2;
    stand(rig, c, { sway: 0.3, crouch: Math.max(0, -th) * 0.35 });
    for (const s of [-1, 1]) hand(rig, s, new V3(s * 0.13, 0.36 + th, 0.3), { fingers: new V3(0, 0.3, 1).normalize(), palm: new V3(0, 1, 0) });
    rig.look(new V3(0, -0.1 + 0.6 * Math.sin(clamp((cyc - 0.22) / 0.78, 0, 1) * Math.PI), 1), 1);
  } else if (k < 0.62) {
    stand(rig, c, { lean: 0.16, sway: 0.2 });
    const a = c.t * 5, r = 0.05 + 0.06 * ((k - 0.38) / 0.24);
    hand(rig, 1, new V3(0.04 + Math.cos(a) * r, 0.16, 0.36 + Math.sin(a) * r), { fingers: new V3(-0.2, -0.8, 0.5).normalize(), palm: new V3(-1, 0, 0) });
    hand(rig, -1, new V3(-0.2, 0.08, 0.32), { palm: new V3(0, -1, 0) });
    rig.look(new V3(0, -0.8, 1), 1);
  } else {
    const u = (k - 0.62) / 0.38, push = Math.sin(clamp(u * 1.6, 0, 1) * Math.PI) * 0.22 + Math.sin(clamp((u - 0.62) * 2.6, 0, 1) * Math.PI) * 0.2;
    stand(rig, c, { lean: 0.06 + push * 0.4, stance: 1.3, sway: 0.2 });
    hand(rig, 1, new V3(0.09, 0.1, 0.2 + push), { fingers: new V3(-0.3, 0, 1).normalize() });
    hand(rig, -1, new V3(-0.07, 0.14, 0.42 + push), { fingers: new V3(0.3, 0, 1).normalize() });
    rig.look(new V3(0, -0.2, 1), 1);
  }
}

/** Waiting at a counter or eating on your feet. */
export function poseWaitOrder(rig: Rig, c: PoseCtx) {
  if (c.carry === 'pizza') {
    stand(rig, c, { sway: 0.8 });
    const b = (c.t + c.seed) % 4, bite = b > 2.6 ? Math.sin(((b - 2.6) / 1.4) * Math.PI) : 0;
    hand(rig, -1, new V3(-0.06, 0.2, 0.3), { fingers: new V3(0.6, 0, 0.8).normalize(), palm: new V3(0, 1, 0) });
    hand(rig, 1, new V3(0.08 - bite * 0.05, lerp(0.24, 0.6, bite), lerp(0.28, 0.16, bite)), { fingers: new V3(-0.5, 0.5, 0.4).normalize() });
    lookAt(rig, c, 0.8, new V3(0, -0.4 + bite * 0.4, 1));
    return;
  }
  stand(rig, c, { sway: 1.2, lean: 0.03 });
  if (c.seed % 2 > 1) { hand(rig, 1, new V3(0.18, 0.06, 0.34), { palm: new V3(0, -1, 0) }); relaxLeft(rig, c); } else relaxedArms(rig, c);
  lookAt(rig, c, 0.9, new V3(Math.sin(c.time * 0.4 + c.seed) * 0.4, 0, 1));
}
function relaxLeft(rig: Rig, c: PoseCtx) { armFK(rig, -1, -0.05 + noise1(c.time * 0.3, c.seed) * 0.04, 0.09, 0.22); }

/** Filling a shelf from a box held on one arm. */
export function poseRestock(rig: Rig, c: PoseCtx) {
  const p = (c.t / 0.75) % 1, up = smooth(p < 0.5 ? p * 2 : 2 - p * 2), row = Math.floor(c.t / 0.75) % 3;
  stand(rig, c, { sway: 0.2, chestYaw: lerp(0.1, -0.12, up), lean: 0.05 });
  hand(rig, -1, new V3(-0.1, 0.1, 0.28), { fingers: new V3(0.7, 0, 0.7).normalize(), palm: new V3(0, 1, 0) });
  hand(rig, 1, new V3(lerp(0.0, 0.16 - row * 0.1, up), lerp(0.2, 0.3 + row * 0.2, up), lerp(0.28, 0.5, up)), { fingers: new V3(-0.1, 0.1, 1).normalize() });
  rig.look(new V3(0.1, lerp(-0.5, 0.1, up), 1), 1);
}

export function poseSign(rig: Rig, c: PoseCtx) {
  stand(rig, c, { sway: 0.7, lean: 0.05 });
  const w = c.time * 9;
  hand(rig, -1, new V3(-0.05, 0.24, 0.27), { fingers: new V3(0.6, 0.3, 0.7).normalize(), palm: new V3(0.2, 0.9, -0.2).normalize() });
  hand(rig, 1, new V3(0.05 + Math.sin(w) * 0.025, 0.3 + Math.cos(w * 1.3) * 0.012, 0.27), { fingers: new V3(-0.5, -0.4, 0.6).normalize() });
  if (Math.sin(c.time * 0.8) > 0.2) rig.look(new V3(0, -0.6, 1), 1); else rig.look(new V3(0.2, 0, 1), 1);
}

/** Walking the walls with a clipboard: study the holds, write something down, look again. */
export function poseInspect(rig: Rig, c: PoseCtx) {
  const u = ((c.t + c.seed) % 6) / 6, down = smooth((u - 0.52) / 0.1) * (1 - smooth((u - 0.92) / 0.08)), w = c.time * 10;
  stand(rig, c, { sway: 1, lean: 0.02 + down * 0.05 });
  hand(rig, -1, new V3(-0.1, 0.13, 0.27), { fingers: new V3(0.75, 0.1, 0.6).normalize(), palm: new V3(0.1, 1, -0.1).normalize() });
  const idle = new V3(0.2, -0.03, 0.08), wr = new V3(0.05 + Math.sin(w) * 0.02, 0.22 + Math.cos(w * 1.3) * 0.01, 0.3);
  hand(rig, 1, idle.lerp(wr, down), { fingers: new V3(-0.5 * down, -0.9 + 0.5 * down, 0.35 + 0.3 * down).normalize() });
  const up = c.look ? V3.sub(c.look, rig.joint(B.head), new V3()).normalize() : new V3(0, 0.45, 1).normalize();
  rig.look(up.lerp(new V3(-0.05, -0.75, 1).normalize(), down), 1);
}

/** Loading and unloading the belay device, checking a partner's knot, and lowering. */
export function poseBelayTask(rig: Rig, c: PoseCtx) {
  const v = c.variant;
  if (v === 1) {
    stand(rig, c, { lean: 0.09, sway: 0.5 });
    const f = c.t * 2.2;
    hand(rig, 1, new V3(0.06 + Math.sin(f) * 0.04, 0.06 + Math.cos(f * 1.3) * 0.03, 0.23));
    hand(rig, -1, new V3(-0.06 + Math.cos(f * 0.8) * 0.02, 0.04, 0.22));
    rig.look(new V3(0, Math.sin(c.t * 0.5) > 0.85 ? -0.1 : -0.95, 0.8), 1);
  } else if (v === 2) {
    const k = clamp(c.t / 3.2, 0, 1), tug = (0.5 - 0.5 * Math.cos(k * 26)) * 0.03 * during(k, 0.25, 0.6);
    stand(rig, c, { lean: 0.12, sway: 0.4 });
    hand(rig, 1, track(k, [[0, 0.1, 0, 0.18], [0.25, 0.06, 0.03, 0.5], [0.6, 0.06, 0.03, 0.5], [0.8, 0.12, 0.42, 0.32], [1, 0.14, 0, 0.16]]).add(tv.set(0, tug, 0)));
    hand(rig, -1, new V3(-0.1, 0, 0.18));
    if (k < 0.62) rig.look(new V3(0, -0.6, 1), 1); else lookAt(rig, c, 1);
  }
}
export { B };
