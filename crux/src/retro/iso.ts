// The flat view's measurements. One metre of floor is 24 pixels across and 12 down, which is
// the two-to-one diamond grid the old management games were drawn on.
export const HX = 24, HY = 12, VY = 29.4;
/** pixels to a metre, square on to the viewer */
export const PPM = 33.94;
/** how much nearer something is for each metre along the floor, and for each metre up */
export const KD = 0.612, KY = 0.5;

/** The four ways round: the floor (x, z) turned to (a, b), where a runs down to the right and b down to the left. */
export const turnA = (v: number, x: number, z: number) => (v === 0 ? x : v === 1 ? -z : v === 2 ? -x : z);
export const turnB = (v: number, x: number, z: number) => (v === 0 ? -z : v === 1 ? -x : v === 2 ? z : x);
export const backX = (v: number, a: number, b: number) => (v === 0 ? a : v === 1 ? -b : v === 2 ? -a : b);
export const backZ = (v: number, a: number, b: number) => (v === 0 ? -b : v === 1 ? -a : v === 2 ? b : a);

/** A small picture that knows how near each of its pixels is. */
export interface Spr { w: number; h: number; ax: number; ay: number; c: Uint32Array; d: Float32Array }
/** colours are kept the way a canvas stores them */
export const ink = (r: number, g: number, b: number) => (0xff000000 | ((b < 0 ? 0 : b > 255 ? 255 : b) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r)) >>> 0;
export const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const dim = (c: number, k: number) => ink(((c & 255) * k) | 0, (((c >> 8) & 255) * k) | 0, (((c >> 16) & 255) * k) | 0);
/** brighter and in fewer steps, as a small palette would have it */
export function vivid(c: ArrayLike<number>, k = 1.35): [number, number, number] {
  const m = (c[0] + c[1] + c[2]) / 3, q = (x: number) => Math.max(0, Math.min(255, Math.round(((m + (x - m) * k) * 1.06 + 8) / 17) * 17));
  return [q(c[0]), q(c[1]), q(c[2])];
}
