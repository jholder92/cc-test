// The sculpted person (see /blender/people.py): one standard figure, stretched to fit everybody.
import tops from '../models/tops.json';
import coats from '../models/coats.json';
import limbs from '../models/limbs.json';
import { V3 } from '../util/math';
import { B, computeJoints } from './skeletonDef';

export interface Packed { n: number; lo: number[]; hi: number[]; p: string; m: string; c: string; i: string; b?: string; w?: string; t?: string; s?: string; k?: number; /** phone models only: how far each point is from a seam, and what it is woven from */ e?: string }
const ALL = { ...tops, ...coats, ...limbs } as Record<string, Packed>;
export type Piece = keyof typeof tops | keyof typeof coats | keyof typeof limbs;
/** What a point is made of. Same order as in people.py. */
export const enum M { skin, top, legs, hair, dark, trim, pale, upper, sole, toe, lace, collar }
export interface Cut { n: number; p: Float32Array; m: Float32Array; tone: Float32Array; cls: Uint8Array; i: Uint16Array; b: Uint8Array | null; w: Float32Array | null; /** its own colours, linear, where it has them */ rgb?: Float32Array; /** hair: how far across and along the strands */ comb?: Float32Array; /** `rgb` says how much lighter or darker than the person's own colour each point is */ ratio?: boolean; sewn?: Uint8Array }
const bytes = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
const cache = new Map<string, Cut>();
export function piece(name: Piece): Cut {
  let r = cache.get(name); if (r) return r;
  r = unpack(ALL[name]); cache.set(name, r); return r;
}
export function unpack(d: Packed): Cut {
  const q = new Uint16Array(bytes(d.p)), nn = new Int8Array(bytes(d.m)), c = new Uint8Array(bytes(d.c)), p = new Float32Array(d.n * 3), m = new Float32Array(d.n * 3), tone = new Float32Array(d.n), cls = new Uint8Array(d.n);
  for (let i = 0; i < p.length; i++) { const k = i % 3; p[i] = d.lo[k] + (q[i] / 65535) * (d.hi[k] - d.lo[k]); m[i] = nn[i] / 127; }
  for (let i = 0; i < d.n; i++) { tone[i] = c[2 * i] / 200; cls[i] = c[2 * i + 1]; }
  const rgb = d.t ? Float32Array.from(new Uint8Array(bytes(d.t)), (x) => (d.k ? (x / 255) * 1.5 : x / 255) ** 2.2) : undefined;
  const comb = d.s ? Float32Array.from(new Int16Array(bytes(d.s)), (x) => x / 1e4) : undefined;
  return { n: d.n, sewn: d.e ? new Uint8Array(bytes(d.e)) : undefined, p, m, rgb, comb, ratio: !!d.k, tone, cls, i: new Uint16Array(bytes(d.i)), b: d.b ? new Uint8Array(bytes(d.b)) : null, w: d.w ? Float32Array.from(new Uint8Array(bytes(d.w)), (x) => x / 255) : null };
}

const STD = computeJoints({ height: 1.75, female: false, build: 0.3, muscle: 0.4, shoulder: 1.03, hip: 0.98, ape: 1, legRatio: 0.965, headScale: 1.2, age: 28 }).joints;
/** the same bone on the other side of the body */
const OTHER: Record<number, number> = { 10: 6, 11: 7, 12: 8, 13: 9, 17: 14, 18: 15, 19: 16, 22: 20, 23: 21, 25: 24 };
export const otherSide = (b: number) => OTHER[b] ?? b;
/** Moves a point of the standard figure to where it sits on this body. */
export function fitter(J: V3[], s: number, o: { breadth: number; build: number; muscle: number; fem: number; /** a suit several sizes too big: how much more jacket there is out to the sides, front to back, and round the legs */ vast?: { x: number; z: number; leg: number } }) {
  const V = o.vast;
  const home = (b: number) => (b < 20 ? b : b < 22 || b === 24 ? B.handL : B.handR), stretch = (a: number, b: number) => (J[a].y - J[b].y) / (STD[a].y - STD[b].y);
  const trunk = (J[B.neck].y - J[B.pelvis].y) / (STD[B.neck].y - STD[B.pelvis].y), scale: [number, number][] = [];
  for (let b = 0; b < 20; b++) {
    const arm = b === B.armL || b === B.armR, fore = b === B.foreL || b === B.foreR, thigh = b === B.thighL || b === B.thighR, shin = b === B.shinL || b === B.shinR, big = 1 + (o.muscle - 0.4) * 0.2 - o.fem * 0.05;
    scale[b] = b <= B.chest ? [s * o.breadth, trunk] : b === B.neck ? [s * (1 - o.fem * 0.06), stretch(B.head, B.neck)] : arm || fore ? [s * big, stretch(b, b + 1)] : thigh || shin ? [s * (1 + o.build * 0.06), stretch(b, b + 1)] : [s, s];
  }
  return (x: number, y: number, z: number, bones: ArrayLike<number>, w: ArrayLike<number>, at: number, mirror: boolean, out: V3) => {
    out.set(0, 0, 0);
    // a waist that follows the person's build
    const u = (y - 0.936) / 0.485, bell = Math.exp(-(((u - 0.27) / 0.3) ** 2)), wx = 1 + bell * (o.build * 0.18 - 0.06 - o.fem * 0.085), wz = 1 + bell * (o.build * 0.24 - 0.07 - o.fem * 0.03);
    for (let k = 0; k < 4; k++) {
      const v = w[at + k]; if (!v) continue;
      const b = home(mirror ? otherSide(bones[at + k]) : bones[at + k]), c = STD[b], j = J[b], [g, l] = scale[b], t = b <= B.chest;
      if (V) { // the middle stays put, so the lapels and buttons keep their shape
        const leg = b >= B.thighL && b <= B.footR ? V.leg : 1, X = t ? x + Math.sign(x) * Math.max(0, Math.abs(x) - 0.1) * V.x : c.x + (x - c.x) * leg;
        out.x += v * (j.x + (X - c.x) * g); out.y += v * (j.y + (y - c.y) * l); out.z += v * (j.z + (z - c.z) * g * (t ? V.z : leg)); continue;
      }
      out.x += v * (j.x + (x - c.x) * g * (t ? wx : 1)); out.y += v * (j.y + (y - c.y) * l); out.z += v * (j.z + (z - c.z) * g * (t ? wz : 1));
    }
    return out;
  };
}
