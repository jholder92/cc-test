// The gate at the foot of every auto belay: a padded triangle strapped to the bottom of the wall
// and held up by the auto belay's own carabiner. While it stands it covers the first footholds, so
// nobody can set off without clipping in. Take the carabiner off and it folds down to lie flat as
// a landing zone, "climber above" side up. Back on the ground you stand it up again and re-clip it.
// Shared by the model, the person's hands and the webbing, so all three always agree.
import { V3, clamp, lerp, smooth } from '../util/math';
import { wallLocalToWorld, type WallFrame } from './wallFrame';
import type { ClimbSession } from '../sim/agentTypes';

/** z: how far the bottom edge sits from the wall. low, high: length of the panel either side of the crease. */
export const GATE = { z: 0.2, low: 0.72, high: 0.76, half: 0.8, thick: 0.03, loop: 0.1, up: 1.44 };
/** Where people stand (metres from the wall): at arm's length from the gate, and clear of it once it's down. */
export const GATE_NEAR = 0.86, GATE_CLEAR = 1.95;

/** Angle of the lower and upper half, from flat on the floor (0) to upright. */
export interface GatePose { low: number; high: number }
const UP: GatePose = { low: GATE.up, high: GATE.up }, FLAT: GatePose = { low: 0, high: 0 };

const ramp = (k: number, a: number, b: number) => smooth(clamp((k - a) / (b - a), 0, 1));
/** Moments in the two rituals, as fractions of the phase. */
export const CLIP_IN = { off: 0.2, down: 0.5, on: 0.66 }, CLIP_OUT = { lift: 0.3, stood: 0.6, off: 0.7, on: 0.86 };

export function gatePose(s: ClimbSession | undefined): GatePose {
  if (!s || (s.phase === 'approach' && !s.tied)) return UP;
  const k = clamp(s.t / Math.max(0.05, s.dur), 0, 1);
  if (s.phase === 'clipin') {
    // the top flops over first, the crease follows it down, then the whole thing settles flat
    const a = ramp(k, CLIP_IN.off + 0.02, 0.38), b = ramp(k, 0.27, CLIP_IN.down), low = GATE.up * (1 - b);
    const floor = -Math.asin(clamp((GATE.low * Math.sin(low)) / GATE.high, 0, 1)) * 0.96;
    return { low, high: Math.max(floor, lerp(GATE.up, -0.95, a)) * (1 - ramp(k, 0.4, CLIP_IN.down)) };
  }
  if (s.phase === 'clipout') {
    // picked up by its loop, so the top half leads and the bottom half swings up after it
    const a = ramp(k, CLIP_OUT.lift, CLIP_OUT.stood - 0.06), b = ramp(k, CLIP_OUT.lift + 0.05, CLIP_OUT.stood);
    return { low: GATE.up * b, high: GATE.up * a };
  }
  return FLAT;
}
/** Distance along the floor and height of the crease and of the loop at the top. */
export function gateProfile(p: GatePose) {
  const y0 = GATE.thick * Math.cos(p.low) + 0.004, cz = GATE.z + Math.cos(p.low) * GATE.low, cy = y0 + Math.sin(p.low) * GATE.low, L = GATE.high + GATE.loop;
  return { y0, cz, cy, tz: cz + Math.cos(p.high) * L, ty: Math.max(0.03, cy + Math.sin(p.high) * L) };
}
export function gateLoop(f: WallFrame, u: number, p: GatePose, out = new V3()) { const q = gateProfile(p); return wallLocalToWorld(f, u, q.ty, q.tz, out); }
/** How far from the wall the person is standing through each ritual. */
export function gateStand(s: ClimbSession) {
  const k = clamp(s.t / Math.max(0.05, s.dur), 0, 1);
  return s.phase === 'clipin' ? lerp(GATE_NEAR, GATE_CLEAR, ramp(k, 0.22, 0.44)) : lerp(lerp(0.5, GATE_CLEAR + 0.05, ramp(k, 0, 0.22)), GATE_NEAR, ramp(k, 0.38, 0.58));
}
/** 1 while the auto belay's carabiner is on the gate, 0 once it's in somebody's hand or on their harness. */
export const onGate = (s: ClimbSession | undefined) => !s || (s.phase === 'approach' && !s.tied) || (s.phase === 'clipin' && s.t / s.dur < CLIP_IN.off) || (s.phase === 'clipout' && s.t / s.dur > CLIP_OUT.on);
