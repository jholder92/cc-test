// Poses for the odder bits of kit: slackline, slide, ladder, treadwall, decks, bell and plunge.
import { V3, clamp, lerp, noise1, smooth } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import { armFK, fwdYaw, lookAt, sitBase, stand, upTilt, type PoseCtx } from './poses';
import { TREAD } from '../content/extras';

const t1 = new V3();
/** one foot in front of the other, arms out, everything wobbling */
export function poseSlack(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, w = noise1(c.time * 1.5, c.seed) * 0.8 + Math.sin(c.time * 5.2 + c.seed) * 0.35, step = c.time * 1.5 + c.seed, legs = [0, 0].map((_, i) => ((step / Math.PI + i) % 2 + 2) % 2);
  const pel = new V3(w * 0.05 * s, rig.restPelvis.y - 0.085 * s + Math.sin(c.time * 7) * 0.006, 0);
  rig.torso(pel, upTilt(-w * 0.12, 0), fwdYaw(0), upTilt(w * 0.17, 0.05), fwdYaw(-w * 0.12));
  for (const side of [-1, 1]) {
    // planted for one half of the cycle, swinging round the outside for the other
    const p = legs[side < 0 ? 0 : 1], air = p > 1, k = air ? p - 1 : p, z = air ? lerp(-0.2, 0.2, smooth(k)) : lerp(0.2, -0.2, k), out = air ? Math.sin(k * Math.PI) : 0;
    rig.legIK(side, t1.set(side * (0.012 + out * 0.13) * s, (0.085 + out * 0.07) * s, z * s), new V3(side * 0.5, 0, 1), new V3(side * 0.18, -0.1 - out * 0.3, 1).normalize());
    armFK(rig, side, -0.1 + w * side * 0.16, 1.28 - side * w * 0.42, 0.34 + 0.1 * Math.sin(c.time * 4 + side), 0);
  }
  rig.look(new V3(0, -0.22, 1), 1);
}
/** sat down with both arms in the air */
export function poseSlide(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, wave = Math.sin(c.time * 9 + c.seed);
  rig.torso(new V3(0, 0.125 * s, 0), upTilt(0, -0.32), fwdYaw(0), upTilt(0.03 * wave, -0.24), fwdYaw(0.06 * wave));
  for (const side of [-1, 1]) {
    rig.legIK(side, t1.set(side * 0.12 * s, 0.12 * s, 0.69 * s), new V3(side * 0.25, 1, 0.2), new V3(side * 0.1, 0.75, 0.6).normalize());
    armFK(rig, side, 2.55 + 0.12 * Math.sin(c.time * 11 + side * 2), 0.42, 0.35, 0);
  }
  rig.look(new V3(0, 0.05, 1), 1);
}
/** climbing a ladder: hand over hand, feet on the rungs */
export function poseLadder(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, ph = c.t * 4.6;
  rig.torso(new V3(0.015 * Math.sin(ph) * s, 0.72 * s, -0.02), upTilt(0.04 * Math.sin(ph), 0.1), fwdYaw(0), upTilt(-0.03 * Math.sin(ph), 0.1), fwdYaw(0));
  for (const side of [-1, 1]) {
    const k = 0.5 + 0.5 * Math.sin(ph + (side < 0 ? 0 : Math.PI));
    rig.armIK(side, t1.set(side * 0.19 * s, (1.12 + k * 0.32) * s, 0.36 * s), new V3(side, -0.8, -0.2), new V3(0, 0.6, 0.8).normalize(), new V3(0, -0.4, 0.9).normalize());
    rig.legIK(side, t1.set(side * 0.11 * s, (0.1 + (1 - k) * 0.3) * s, 0.2 * s), new V3(side * 0.4, 0.2, 1), new V3(0, -0.05, 1));
  }
  rig.look(new V3(0, 0.7, 1), 1);
}
/** Climbing without getting anywhere: each limb rides the belt down, lets go and reaches up again. */
export function poseTread(rig: Rig, c: PoseCtx, faceZ: number) {
  const s = rig.layout.scaleY, cyc = 2.35, sway = Math.sin((c.time / cyc) * Math.PI * 2 + c.seed);
  const pel = new V3(0.05 * sway * s, 0.84 * s + 0.025 * Math.sin((c.time / cyc) * Math.PI * 4), faceZ - 0.33 * s);
  rig.torso(pel, upTilt(0.05 * sway, 0.02), fwdYaw(0), upTilt(-0.04 * sway, 0.1), fwdYaw(0.1 * sway));
  const range = TREAD.speed * cyc * 0.72;
  for (let l = 0; l < 4; l++) {
    const side = l % 2 ? 1 : -1, hand = l < 2, p = (c.time / cyc + (l === 0 || l === 3 ? 0 : 0.5) + (hand ? 0 : 0.12) + c.seed) % 1, on = p < 0.72, k = on ? p / 0.72 : (p - 0.72) / 0.28;
    const y = on ? 1 - k : smooth(k), out = on ? 0 : Math.sin(k * Math.PI) * 0.13;
    if (hand) rig.armIK(side, t1.set(side * 0.2 * s, (1.5 + 0.12) * s - range / 2 + y * range, faceZ - (0.07 + out) * s), new V3(side, -0.9, -0.3), new V3(0, 0.8, 0.6).normalize(), new V3(0, 0, 1));
    else rig.legIK(side, t1.set(side * 0.15 * s, 0.28 * s - range * 0.3 + y * range * 0.75, faceZ - (0.13 + out) * s), new V3(side * 0.9, 0.3, 0.3), new V3(side * 0.1, -0.15, 1).normalize());
  }
  rig.look(new V3(0.2 * sway, 0.55, 1), 1);
}
/** one hand on the headphones, one on a record */
export function poseDJ(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, beat = c.time * 2.05 * Math.PI * 2, bob = Math.abs(Math.sin(beat / 2)), hype = Math.sin(c.time * 0.31 + c.seed) > 0.72;
  stand(rig, c, { crouch: 0.02 + 0.025 * bob, lean: 0.1, sway: 0.4 });
  const head = rig.joint(B.head).clone(), scr = Math.sin(c.time * 7) * 0.05 * (Math.sin(c.time * 0.9) > 0.2 ? 1 : 0.1);
  if (hype) armFK(rig, -1, 2.5 + 0.25 * Math.sin(beat), 0.25, 0.4);
  else rig.armIK(-1, t1.set(head.x - 0.17 * s, head.y + 0.1 * s, head.z + 0.02 * s), new V3(-1, -0.4, 0.2), new V3(0.3, 0.9, 0).normalize(), new V3(1, 0, 0));
  rig.armIK(1, t1.set((0.26 + scr) * s, 1.0 * s, 0.47 * s), new V3(1, -0.6, -0.2), new V3(-0.1, -0.35, 1).normalize(), new V3(0, -1, 0));
  rig.look(new V3(0.15, -0.32 - bob * 0.16, 1), 1);
}
/** hauling on the bell rope */
export function poseRing(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, k = 0.5 + 0.5 * Math.sin(c.t * 7.5);
  stand(rig, c, { crouch: 0.03 * k, lean: 0.03, sway: 0.2 });
  rig.armIK(1, t1.set(0.03 * s, (1.36 + 0.2 * k) * s, 0.42 * s), new V3(1, -0.7, 0), new V3(0, 1, 0.1).normalize(), new V3(-1, 0, 0)); armFK(rig, -1, 0.1, 0.35 + 0.1 * k, 0.6);
  rig.look(new V3(0, 0.65, 1), 1);
}
/** up to the neck in very cold water, thinking about it */
export function posePlunge(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, sh = Math.sin(c.time * 34) * 0.006; sitBase(rig, c, -0.04);
  for (const side of [-1, 1]) rig.armIK(side, t1.set(side * (0.42 + sh) * s, c.seatH + (0.44 + sh) * s, 0.18 * s), new V3(side, -0.4, -0.4), new V3(side * 0.7, -0.1, 0.5).normalize(), new V3(0, -1, 0));
  lookAt(rig, c, 0.6, new V3(sh * 8, clamp(0.25 + 0.2 * Math.sin(c.time * 0.7), 0, 0.5), 1));
}
