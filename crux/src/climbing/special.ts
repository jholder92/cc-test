// Walls that aren't climbed on bolted-on holds: a crack you jam your hands into and a frozen
// face you swing axes at. The shapes here are shared by the setter, the climber's pose and the
// mesh, so an axe always lands on the ice that's drawn.
import type { WallTypeDef } from '../content/walls';
import { RNG, clamp, hash2, smooth } from '../util/math';
import { matHeightFor } from './wallFrame';
import type { BetaStep, Hold } from './routes';
import type { Limb } from './routes';

/** the freezer room: panel thickness and the doorway at the low-u end */
export const ROOM = { wall: 0.14, door: 1.12, doorH: 2.25, over: 0.55 };
/** the axe: from the grip up to the pick, and how far the hand stays off the ice */
export const AXE = { len: 0.44, out: 0.17 };

const vnoise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), a = smooth(x - i), b = smooth(y - j);
  return (hash2(i, j) * (1 - a) + hash2(i + 1, j) * a) * (1 - b) + (hash2(i, j + 1) * (1 - a) + hash2(i + 1, j + 1) * a) * b;
};
/** How far the ice stands out from the frame at a point: frozen curtains, bulges and a thick foot. */
export function iceBump(u: number, s: number) {
  const curtain = 1 - Math.abs(2 * vnoise(u * 1.35 + vnoise(u, s * 0.4) * 0.5, s * 0.16) - 1);
  const drip = 1 - Math.abs(2 * vnoise(u * 4.2 + 9, s * 0.42 + 4) - 1);
  const lump = vnoise(u * 2.2 + 31, s * 1.5 + 17);
  return 0.015 + 0.15 * curtain * curtain + 0.05 * drip * drip + 0.05 * lump + 0.16 * smooth(1 - s / 0.7);
}

/** Centre line and half width of the crack up the middle of a lane. */
export function crackAt(center: number, s: number) {
  const k = Math.round(center * 10), n = (y: number, o: number) => { const j = Math.floor(y), t = y - j; return (hash2(k + o, j) * (1 - t) + hash2(k + o, j + 1) * t) * 2 - 1; };
  return { u: center + 0.17 * n(s / 1.15, 0) + 0.025 * n(s / 0.21, 7), half: 0.033 + 0.021 * n(s / 0.8, 13) + 0.006 * n(s / 0.17, 3) };
}

export const isSpecial = (d: WallTypeDef) => d.style === 'crack' || d.style === 'ice';

/** Hand over hand up a crack, or axe over axe up the ice. */
export function specialLine(def: WallTypeDef, length: number, lane: [number, number], grade: number, rng: RNG) {
  const c = (lane[0] + lane[1]) / 2, g = clamp(grade / 14, 0, 1), ice = def.style === 'ice', top = length - (ice ? 0.45 : 0.4);
  const holds: Hold[] = [], beta: BetaStep[] = [];
  const put = (side: number, s: number, foot: boolean) => {
    const u = ice ? c + side * (foot ? 0.2 : 0.25) + rng.range(-0.09, 0.09) + 0.16 * Math.sin(s * 0.9 + c * 3) : crackAt(c, s).u;
    holds.push({ u, s, shape: 'edge', size: 0.3, rot: 0, foot }); return holds.length - 1;
  };
  const up = (ice ? 0.52 : 0.4) + g * 0.12, mat = matHeightFor(def), hs = [mat + (ice ? 1.6 : 1.16), mat + (ice ? 1.76 : 1.4)], fs = [mat + 0.22, mat + 0.4];
  const start: [number, number, number, number] = [put(-1, hs[0], false), put(1, hs[1], false), put(-1, fs[0], true), put(1, fs[1], true)];
  holds[start[0]].start = holds[start[1]].start = true;
  // an axe reaches half a metre past the hand that swings it
  const past = ice ? 0.5 : 0; let hand = 0, guard = 0;
  while (guard++ < 60 && Math.min(hs[0], hs[1]) < top - 0.02) {
    const s = Math.min(top - (hand ? 0 : 0.02), hs[1 - hand] + up * rng.range(0.55, 0.95));
    // feet first: neither leg is ever left stretching for its place
    const now = (hs[0] + hs[1]) / 2 - past, then = (s + hs[1 - hand]) / 2 - past, low = Math.max(s - past - 1.34, then - 1.2);
    for (const f of fs[0] <= fs[1] ? [0, 1] : [1, 0]) {
      if (fs[f] > low) continue;
      const q = put(f ? 1 : -1, Math.max(ice ? 0 : fs[1 - f] + 0.17, Math.min(now - 0.62, then - 0.98 + rng.range(-0.05, 0.05))), true); fs[f] = holds[q].s; beta.push({ limb: (2 + f) as Limb, hold: q });
    }
    const h = put(hand ? 1 : -1, s, false); hs[hand] = s; if (s > top - 0.05) holds[h].top = true;
    beta.push({ limb: hand as Limb, hold: h, crux: rng.chance(0.1) || undefined });
    hand = 1 - hand;
  }
  return { holds, beta, startContacts: start, quickdraws: [] as number[], styles: [ice ? 'ice' : 'crack'], quality: 0.82 };
}
