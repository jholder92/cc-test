// What the building itself comes with along its walls: radiators and fire extinguishers.
// Worked out from the layout alone, so the renderer draws them and people walk round them.
// They give way as soon as something is built there.
import type { GameState } from './types';
import { OBJ_BY_ID } from '../content/objects';
import { localToWorldXZ } from '../climbing/wallGeometry';
import { buildOccupancy, entranceCells, exteriorEdges, isOwned, objPlacement } from './layout';
import { hash2 } from '../util/math';

export type Prop = 'radiator' | 'extinguisher';
/** along the wall, out from the wall, height */
export const PROP_SIZE: Record<Prop, [number, number, number]> = { radiator: [1.5, 0.18, 0.75], extinguisher: [0.5, 0.26, 0.62] };
export interface Standing { kind: Prop; /** middle of the back edge */ x: number; z: number; /** way it faces */ nx: number; nz: number; seed: number }
/** A clear length of outer wall, `t` running along it. */
export interface Stretch { dir: 0 | 1; line: number; side: number; t0: number; t1: number }

export function clearStretches(st: GameState): Stretch[] {
  const occ = buildOccupancy(st), W = st.lot.w, out: Stretch[] = [];
  const used = new Set<number>(), cell = (x: number, z: number) => Math.floor(z) * W + Math.floor(x);
  for (const o of st.objects) { const d = OBJ_BY_ID[o.type]; for (const sp of d.spots) { const p = localToWorldXZ(objPlacement(o, d), sp.x, sp.z), r = sp.kind === 'staff' ? 1 : 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) used.add(cell(p.x + a, p.z + b)); } }
  const door = entranceCells(st), near = (x: number, z: number) => door.some((c) => Math.abs(c.x + 0.5 - x) < 2.2 && Math.abs(c.z + 0.5 - z) < 2.2) || st.partitions.some((p) => p.door && Math.hypot(p.x + (p.dir ? 0 : 0.5) - x, p.z + (p.dir ? 0.5 : 0) - z) < 1.3);
  const groups = new Map<string, number[]>();
  for (const e of exteriorEdges(st)) {
    const x = e.dir === 0 ? e.x + 0.5 : e.x - e.outsideSide * 0.5, z = e.dir === 0 ? e.z - e.outsideSide * 0.5 : e.z + 0.5;
    if (e.door || !isOwned(st, x, z) || occ[cell(x, z)] || used.has(cell(x, z)) || near(x, z)) continue;
    const k = `${e.dir}|${e.dir === 0 ? e.z : e.x}|${e.outsideSide}`, l = groups.get(k) ?? [];
    l.push(e.dir === 0 ? e.x : e.z); groups.set(k, l);
  }
  for (const [k, l] of groups) {
    const [dir, line, side] = k.split('|').map(Number); l.sort((a, b) => a - b);
    let a = l[0], b = a;
    for (const t of [...l.slice(1), 1e9]) { if (t !== b + 1) { out.push({ dir: dir as 0 | 1, line, side, t0: a, t1: b + 1 }); a = t; } b = t; }
  }
  return out;
}

export function standing(st: GameState): Standing[] {
  const out: Standing[] = [], order: Prop[] = ['radiator', 'extinguisher', 'radiator'];
  if (st.scenarioId === 'sandbox_empty') return out; // empty means empty
  for (const s of clearStretches(st)) {
    let t = s.t0 + 0.35, i = Math.floor(hash2(s.line * 7 + s.side, s.t0 + s.dir * 50) * order.length);
    while (t < s.t1 - 0.4) {
      const seed = hash2(Math.round(t * 10), s.line * 3 + s.dir);
      const kind = order[i++ % order.length], w = PROP_SIZE[kind][0];
      if (t + w > s.t1 - 0.2) { if (s.t1 - t < 0.9) break; if (w > 1) continue; }
      if (t + w > s.t1 - 0.05) break;
      const m = t + w / 2, off = 0.05;
      const nx = s.dir === 1 ? -s.side : 0, nz = s.dir === 0 ? -s.side : 0;
      out.push({ kind, x: s.dir === 0 ? m : s.line + nx * off, z: s.dir === 0 ? s.line + nz * off : m, nx, nz, seed });
      t += w + 2.6 + seed * 2.5;
      if (i > 400) return out;
    }
  }
  return out;
}
