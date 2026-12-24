// The parts of a climbing wall that aren't somebody's route: big wooden volumes, the projector wall's
// spare holds, the plywood that closes a corner, and which walls share a mat. Both looks draw from these,
// so a wall is the same wall whichever way you're seeing it.
import { HOLD_COLORS, type HoldShape } from '../content/walls';
import { matCut, sharedMat, wallWorldRect } from '../sim/layout';
import type { ClimbWall } from '../sim/types';
import { RNG, V3 } from '../util/math';
import type { Hold } from './routes';
import { wallFrame, wallLocalToWorld, wallNormal, wallPoint, type WallFrame } from './wallFrame';

export const VOLUME_HUES = ['#2f6fa8', '#e8e2d3', '#c98a4a', '#3a4049', '#2f7d74', '#d7b98c', '#c9553a'];
export const VOLUME_KINDS = ['volume', 'volume_wedge', 'volume_dome'] as const;
/** half as wide as a volume of size 1 */
export const VOLUME_R = 0.34;
export interface Volume { u: number; s: number; k: number; kind: number; hue: number }

/** Where each volume ends up. Only these decorative ones move: every hand and foot hold stays exactly where it was set. */
export function placeVolumes(w: ClimbWall, f: WallFrame): Map<Hold, Volume> {
  const out = new Map<Hold, Volume>();
  // the folded panels do this job on rope walls
  if (f.def.style !== 'free' || f.def.discipline !== 'boulder' || !w.routes.some((r) => r.holds.some((h) => h.volume))) return out;
  const occupied = w.routes.flatMap((r) => r.holds.filter((h) => !h.volume).map((h) => ({ u: h.u, s: h.s, r: h.size * (h.foot ? 0.064 : 0.134) })));
  const folds = [0, f.length]; let height = 0; for (const seg of f.shape.profile) folds.push((height += seg.len));
  for (const r of w.routes) for (const h of r.holds) {
    if (!h.volume) continue;
    let u = h.u, t = h.s, k = h.shape === 'rung' ? 1 : h.size, best = -Infinity, room = 0;
    for (let j = 0; j < 38; j++) {
      const x = h.u + 0.145 * Math.sqrt(j) * Math.sin(j * 2.4), y = h.s + 0.145 * Math.sqrt(j) * Math.cos(j * 2.4);
      let gap = Math.min(x, w.width - x, y - f.matH);
      if (f.shape.fold) gap = Math.min(gap, Math.abs(x - w.width / 2));
      for (const z of folds) gap = Math.min(gap, Math.abs(y - z));
      for (const a of occupied) { if (Math.abs(x - a.u) > 1.3 || Math.abs(y - a.s) > 1.3) continue; gap = Math.min(gap, Math.hypot(x - a.u, y - a.s) - a.r); }
      const score = Math.min(VOLUME_R * k, gap) - 0.002 * j;
      if (score > best) { best = score; u = x; t = y; room = gap; }
    }
    if (room < 0.17) continue;
    k = Math.min(k, room / VOLUME_R); occupied.push({ u, s: t, r: VOLUME_R * k });
    const kind = r.id * 5 + r.holds.indexOf(h);
    out.set(h, { u, s: t, k, kind: kind % 3, hue: (kind * 3 + w.id) % VOLUME_HUES.length });
  }
  return out;
}

/** The projector wall has holds of every colour to slap. Everywhere else, every hold belongs to a route, so a colour always means something. */
export function gameHolds(w: ClimbWall, f: WallFrame) {
  const out: { u: number; s: number; size: number; shape: HoldShape | 'bean'; rot: number; color: number }[] = [];
  if (!f.def.game || !w.routes.length || w.bare) return out;
  const mixed = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'teal'].map((id) => HOLD_COLORS.findIndex((c) => c.id === id));
  const boulder = f.def.discipline === 'boulder' || f.def.discipline === 'kids', rng = new RNG(w.id * 977 + 11);
  const taken = w.routes.flatMap((r) => r.holds.map((h) => ({ u: h.u, s: h.s, r: h.volume ? 0.42 : h.foot ? 0.08 : 0.15 * h.size, chip: h.foot && !h.volume })));
  const tries = Math.round(w.width * f.length * (boulder ? 9 : 7));
  for (let k = 0; k < tries; k++) {
    const u = rng.range(0.25, w.width - 0.25), s = rng.range(f.matH + 0.35, f.length - 0.3), macro = boulder && k < tries * 0.45;
    const size = macro ? rng.range(1.15, 1.95) : rng.range(0.75, 1.3), rad = 0.17 * size + (macro ? 0.07 : 0.2);
    if (taken.some((o) => Math.hypot(o.u - u, o.s - s) < o.r + (o.chip ? rad - (macro ? 0.04 : 0.1) : rad))) continue;
    taken.push({ u, s, r: 0.17 * size, chip: false });
    const shape = macro ? 'bean' as const : rng.pick(['jug', 'edge', 'pocket', 'sloper', 'pinch', 'crimp'] as HoldShape[]), rot = rng.range(-0.9, 0.9);
    out.push({ u, s, size, shape, rot, color: rng.pick(mixed) });
  }
  return out;
}

/** Plywood carried on from one end of a wall to the wall standing at right angles to it: which way, and how far. */
export function cornerReturn(w: ClimbWall, f: WallFrame, all: ClimbWall[], end: number): { dir: V3; far: number } | null {
  const here = wallPoint(f, end, 0.2), dir = wallPoint(f, end, 0.2, new V3()), inner = wallPoint(f, w.width / 2, 0.2);
  dir.sub(inner); dir.y = 0; dir.normalize();
  let far = 5.2, hit = false;
  for (const o of all) {
    if (o === w || ((o.rot ^ w.rot) & 1) === 0 || wallFrame(o).def.tilts) continue;
    const g = wallFrame(o), n = wallNormal(g, o.width / 2, 0.2);
    const p0 = wallPoint(g, 0, 0.2), den = n.x * dir.x + n.z * dir.z;
    if (den > -0.5) continue;
    const t = ((p0.x - here.x) * n.x + (p0.z - here.z) * n.z) / den;
    const p1 = wallPoint(g, o.width, 0.2), hx = here.x + dir.x * t, hz = here.z + dir.z * t;
    const along = ((hx - p0.x) * (p1.x - p0.x) + (hz - p0.z) * (p1.z - p0.z)) / (o.width * o.width);
    if (t > 0.05 && t < far && along > -0.1 && along < 1.1) { far = t; hit = true; }
  }
  return hit ? { dir, far } : null;
}

/** The stretch of mat that belongs to this wall, and which outer corners stand clear of a neighbour. */
export function matSpan(w: ClimbWall, f: WallFrame, all: ClimbWall[]): { span: [number, number]; low: boolean; high: boolean } {
  const W = w.width, front = f.pl.d - f.baseZ, free = (u: number) => {
    const q = wallLocalToWorld(f, u, 0, front - 0.5, new V3());
    return !all.some((o) => { if (o === w) return false; const r = wallWorldRect(o); return q.x > r.x0 - 0.1 && q.x < r.x1 + 0.1 && q.z > r.z0 - 0.1 && q.z < r.z1 + 0.1; });
  };
  // two walls meeting in a corner: one lays the whole corner, the other stops at its edge
  const span: [number, number] = [0, W];
  for (const o of all) {
    const r = o === w ? null : sharedMat(w, o), mine = r && matCut(w, r); if (!r || !mine) continue;
    if (matCut(o, r) && w.id < o.id) continue;
    if (mine[0] <= 0) span[0] = Math.max(span[0], mine[1]); else span[1] = Math.min(span[1], mine[0]);
  }
  return { span, low: free(-0.4) && span[0] === 0, high: free(W + 0.4) && span[1] === W };
}
