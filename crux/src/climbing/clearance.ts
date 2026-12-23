// How much room there is between a person and a wall: used to stand clear of
// overhangs, and to keep heads and hips out of the panels while climbing.
import { V3, clamp } from '../util/math';
import { surfaceLocal, worldToLocalXZ } from './wallGeometry';
import { wallBase, wallFrame, wallNormal, wallPoint, type WallFrame } from './wallFrame';
import type { ClimbWall } from '../sim/types';

const cache = new WeakMap<WallFrame, Map<number, Float32Array>>();
const tmp = new V3();

/** Furthest the panel sticks out at each 10 cm of height, within arm's width of one line up the wall. */
export function outline(f: WallFrame, u: number) {
  let m = cache.get(f); if (!m) cache.set(f, (m = new Map()));
  const k = Math.round(clamp(u, 0, f.pl.w) * 4);
  let o = m.get(k);
  if (o) return o;
  o = new Float32Array(160).fill(-9);
  for (const du of [-0.3, 0, 0.3]) for (let s = 0; s <= f.length; s += 0.05) {
    surfaceLocal(f.shape, clamp(k / 4 + du, 0, f.pl.w), s, tmp);
    const i = clamp(Math.round(tmp.y * 10), 0, 159);
    if (tmp.z > o[i]) o[i] = tmp.z;
  }
  for (let i = 1; i < 160; i++) if (o[i] < -8) o[i] = o[i - 1];
  m.set(k, o);
  return o;
}

/** Distance from the foot of the wall at which someone can stand upright without touching it. */
export function standOff(f: WallFrame, u: number, min = 0.5) {
  const o = outline(f, u), base = f.matH;
  let need = min;
  for (let y = 0.3; y < 1.95; y += 0.1) need = Math.max(need, o[clamp(Math.round((base + y) * 10), 0, 159)] + (y > 1.3 ? 0.38 : 0.34));
  return Math.min(need, 2.3);
}
export const standBase = (f: WallFrame, u: number, out = new V3()) => wallBase(f, u, out, standOff(f, u));

/** Largest overhang below head height across a whole wall. */
export function headroom(w: ClimbWall) {
  const f = wallFrame(w); let m = 0;
  for (let u = 0.25; u < w.width; u += 0.5) { const o = outline(f, u); for (let y = 0.4; y < 1.9; y += 0.1) m = Math.max(m, o[clamp(Math.round((f.matH + y) * 10), 0, 159)]); }
  return m;
}

const loc = { x: 0, z: 0 }, q = new V3(), n = new V3(), n2 = new V3();
const ROUND = [[-0.14, 0], [0.14, 0], [0, -0.14], [0, 0.14], [-0.12, 0.12], [0.12, 0.12]] as const;
/** Signed distance from a point to the panel near it, with the outward normal there. `hint` is the last s used. */
export function gapTo(f: WallFrame, p: V3, hint: { s: number }) {
  worldToLocalXZ(f.pl, p.x, p.z, loc);
  const u = clamp(f.pl.w - loc.x, 0.02, f.pl.w - 0.02);
  let best = 1e9, bs = hint.s;
  for (const [step, span] of [[0.35, 4], [0.1, 3], [0.03, 3]]) {
    const c = Math.round(bs / step) * step; // on a fixed grid, so the answer doesn't depend on where the search began
    for (let i = -span; i <= span; i++) {
      const s = clamp(c + i * step, 0.02, f.length - 0.02);
      wallPoint(f, u, s, q);
      const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2;
      if (d < best) { best = d; bs = s; }
    }
  }
  hint.s = bs;
  const at = (v: number, s: number) => { wallPoint(f, v, s, q); wallNormal(f, v, s, n2); return (p.x - q.x) * n2.x + (p.y - q.y) * n2.y + (p.z - q.z) * n2.z; };
  let d = at(u, bs); n.copy(n2);
  // on a faceted wall the nearest panel may be the one alongside, above or below
  if (f.shape.fold || f.shape.relief) for (const [du, ds] of ROUND) {
    const v = clamp(u + du, 0.02, f.pl.w - 0.02), s = clamp(bs + ds, 0.02, f.length - 0.02), e = at(v, s);
    // only if that panel really is next to the point, not just its plane carried on past its edge
    if (e < d && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < 0.34) { d = e; n.copy(n2); }
  }
  return { d, n };
}
