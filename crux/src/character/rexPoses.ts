// What people do when there's a T. rex about: run for it, try to be invisible, go down head first; and
// the recovery crew, who shoot straight and pull hard.
import { V3, lerp, noise1 } from '../util/math';
import { B } from './skeletonDef';
import type { Rig } from './rig';
import { armFK, fwdYaw, lookAt, poseWalk, stand, upTilt, type PoseCtx } from './poses';

const tv = new V3();
/** Where the dart gun sits against the shoulder, on the chest bone, and pointing at what they're looking at. */
export const GUN = { pos: new V3(0.115, 0.235, 0.2), slung: new V3(0.02, 0.09, 0.19) };

/** Arms in the air, legs going like the clappers. */
export function poseFlee(rig: Rig, c: PoseCtx) {
  poseWalk(rig, { ...c, carry: 'none' });
  const w = c.time * 9 + c.seed * 3, up = Math.floor(c.seed * 11) % 3; // a third of people run properly
  if (!up) { lookAt(rig, c, 0.8, new V3(0, 0, 1)); return; }
  for (const d of [-1, 1]) armFK(rig, d, -2.55 + Math.sin(w + d * 1.3) * 0.26, 0.42 + Math.cos(w * 0.9 + d) * 0.2, 0.5 + Math.sin(w * 1.1 + d * 2) * 0.32);
  lookAt(rig, { ...c, look: null }, 0.9, new V3(Math.sin(c.time * 1.7 + c.seed) * 0.7, 0.05, 1));
}
/** Down small with both hands over the head, looking out between the elbows. */
export function poseCower(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, q = Math.sin(c.time * 23 + c.seed) * 0.006 * s;
  stand(rig, c, { sway: 0.1, lean: 0.62, crouch: 0.36 * s, stance: 1.35, side: q });
  const h = rig.joint(B.head);
  for (const d of [-1, 1]) { tv.set(h.x + d * 0.09 * s + q, h.y + 0.2 * s, h.z + 0.07 * s); rig.armIK(d, tv, new V3(d, -0.3, 0.75), new V3(-d * 0.8, 0.25, -0.3).normalize(), new V3(0, -1, -0.1).normalize()); }
  lookAt(rig, c, 0.75, new V3(0, 0.1, 1));
}
/** Head first into somebody's mouth: stiff in the middle and kicking at the other end. */
export function poseMunched(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, w = c.time * 13 + c.seed;
  rig.torso(rig.restPelvis.clone(), upTilt(0, 0), fwdYaw(0), upTilt(0, 0.06), fwdYaw(0));
  for (const d of [-1, 1]) {
    const k = Math.sin(w + (d > 0 ? Math.PI : 0)), o = Math.cos(w * 0.5 + d); armFK(rig, d, -0.1, 0.04, 0.12);
    tv.set(d * (0.17 + 0.05 * o) * s, (0.24 + 0.13 * Math.abs(k)) * s, (0.04 + k * 0.36) * s); rig.legIK(d, tv, new V3(d * 0.5, 0, 1), new V3(d * 0.3, -0.75, 0.55).normalize());
  }
  rig.look(new V3(0, 0, 1), 1);
}
/** The dart gun up at the shoulder; a little kick when it goes. */
export function poseAim(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, kick = c.t < 0.4 && c.variant ? Math.exp(-c.t * 11) : 0;
  stand(rig, c, { sway: 0.15, lean: 0.07 - kick * 0.14, stance: 1.55, crouch: 0.035 * s, yaw: 0.35, chestYaw: -0.35 });
  gunArms(rig, s, 0); lookAt(rig, c, 0.9, new V3(0.05, 0.02, 1));
}
/** Hands round the dart gun, at the shoulder or carried across the body. */
export function gunArms(rig: Rig, s: number, low: number) {
  const g = low ? GUN.slung : GUN.pos, o = rig.wp[B.chest], q = rig.wr[B.chest];
  const at = (x: number, y: number, z: number) => tv.set((g.x + x) * s, (g.y + y) * s, (g.z + z) * s).applyQ(q).add(o);
  if (low) { at(0.13, -0.02, -0.02); rig.armIK(1, tv, new V3(1, -0.7, -0.5), new V3(-0.5, 0.3, 0.6).normalize(), new V3(-0.5, 0.2, -0.5).normalize()); at(-0.17, 0.1, 0.02); rig.armIK(-1, tv, new V3(-1, -0.7, -0.4), new V3(0.5, 0.5, 0.5).normalize(), new V3(0.4, 0.6, -0.4).normalize()); return; }
  at(0.0, -0.075, -0.035); rig.armIK(1, tv, new V3(1, -0.75, -0.2), new V3(-0.15, 0.5, 0.85).normalize(), new V3(-1, 0, 0)); at(-0.01, -0.055, 0.27); rig.armIK(-1, tv, new V3(-0.8, -1, 0.1), new V3(0.45, 0.25, 0.85).normalize(), new V3(0.3, 0.9, 0));
}
/** Leaning right back into a rope over the shoulder, and digging the heels in. */
export function poseHaul(rig: Rig, c: PoseCtx) {
  const s = rig.layout.scaleY, beat = ((c.time * 0.8 + 0.2) % 1 + 1) % 1, k = Math.max(0, Math.sin(beat * Math.PI * 2));
  poseWalk(rig, { ...c, carry: 'none' });
  const lean = lerp(0.42, 0.62, k); rig.torso(new V3(0, rig.restPelvis.y - 0.09 * s, -0.05 * s), upTilt(0, lean * 0.6), fwdYaw(0), upTilt(noise1(c.time, c.seed) * 0.04, lean), fwdYaw(0));
  // the feet stay where the walk put them
  const L = 0.34 * s; for (const d of [-1, 1]) { const p = c.phase + (d > 0 ? Math.PI : 0), f = Math.cos(p), up = Math.max(0, -Math.sin(p)); tv.set(d * 0.11 * s, (0.085 + up * 0.09) * s, (f * 0.5 - 0.22) * L * 1.5); rig.legIK(d, tv, new V3(d * 0.2, 0, 1), new V3(d * 0.15, -0.35 + f * 0.2, 1).normalize()); }
  const o = rig.wp[B.chest], q = rig.wr[B.chest]; for (const d of [-1, 1]) { tv.set((d > 0 ? 0.1 : 0.03) * s, (d > 0 ? 0.24 : 0.12) * s, (d > 0 ? 0.2 : 0.24) * s).applyQ(q).add(o); rig.armIK(d, tv, new V3(d, -0.8, 0), new V3(-d * 0.7, 0.4, -0.3).normalize(), new V3(-d * 0.4, 0, -0.9).normalize()); }
  lookAt(rig, { ...c, look: null }, 0.8, new V3(0, -0.12, 1));
}
