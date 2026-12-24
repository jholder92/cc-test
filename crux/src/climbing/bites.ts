// The mark a T. rex leaves on a wall: a scalloped hole through the ply, with a splintered pale edge. Both
// looks draw it from this, so it's the same bite either way.
import { clamp } from '../util/math';

export interface Bite { u: number; s: number; seed: number }
const rnd = (seed: number) => { let x = (seed * 7919 + 13) | 0; return () => { x = (Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) + 0x1f123bb5) | 0; return ((x ^ (x >>> 13)) >>> 0) / 4294967296; }; };
const N = 44, TEETH = 11;
/** points round the hole, and round the bare wood outside it, in wall coordinates (across, up the panel) */
export function biteShape(b: Bite, W: number, L: number) {
  const R = rnd(b.seed), turn = (R() - 0.5) * 0.5, wide = 0.36 + R() * 0.06, tall = 0.27 + R() * 0.05, hole: [number, number][] = [], rim: [number, number][] = [], jag = Array.from({ length: N }, () => R()), c = Math.cos(turn), s = Math.sin(turn);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, tooth = Math.abs(Math.sin((a * TEETH) / 2)), k = 0.8 + 0.2 * tooth, o = k + 0.1 + jag[i] * 0.17, put = (q: number): [number, number] => { const x = Math.cos(a) * wide * q, y = Math.sin(a) * tall * q; return [clamp(b.u + x * c - y * s, 0.03, W - 0.03), clamp(b.s + x * s + y * c, 0.05, L - 0.03)]; };
    hole.push(put(k)); rim.push(put(o));
  }
  return { hole, rim };
}
/** Is this point on the wall inside a bite? */
export const bitten = (bites: Bite[] | undefined, u: number, s: number, room = 0) => !!bites?.some((b) => Math.hypot((b.u - u) / (0.36 + room), (b.s - s) / (0.29 + room)) < 1);
