// How far a climber can move sideways before meeting whatever stands beside the
// wall: brickwork, a partition, or the flank of the next wall leaning over them.
import { V3 } from '../util/math';
import { outline } from './clearance';
import { worldToLocalXZ } from './wallGeometry';
import { wallDirToWorld, wallFrame, wallNormal, wallPoint, type WallFrame } from './wallFrame';
import type { GameState } from '../sim/types';

const FAR = 1.3, DY = 0.2;
export interface ElbowRoom { /** free distance either side of the strip's centre line, by height */ lo: Float32Array; hi: Float32Array; origin: V3; along: V3 }
export type Solid = (x: number, y: number, z: number) => boolean;

/** Is there something solid at a point, other than the wall being climbed? */
export function solidsOf(st: GameState, except: number, owned: (x: number, z: number) => boolean): Solid {
  const others = st.walls.filter((w) => w.id !== except).map((w) => wallFrame(w)), loc = { x: 0, z: 0 };
  return (x, y, z) => {
    if (!owned(Math.floor(x), Math.floor(z))) return true;
    for (const f of others) {
      if (y > f.height) continue;
      worldToLocalXZ(f.pl, x, z, loc);
      if (loc.x < -0.02 || loc.x > f.pl.w + 0.02 || loc.z < 0 || loc.z > f.pl.d) continue;
      if (loc.z < f.baseZ + outline(f, f.pl.w - loc.x)[Math.max(0, Math.min(159, Math.round(y * 10)))]) return true;
    }
    for (const p of st.partitions) if (!p.door && y < 3 && (p.dir ? Math.abs(x - p.x) < 0.08 && z > p.z - 0.02 && z < p.z + 1.02 : Math.abs(z - p.z) < 0.08 && x > p.x - 0.02 && x < p.x + 1.02)) return true;
    return false;
  };
}

export function elbowRoom(f: WallFrame, u: number, solid: Solid): ElbowRoom | null {
  const n = Math.ceil(f.height / DY) + 12, lo = new Float32Array(n).fill(9), hi = new Float32Array(n).fill(9), along = wallDirToWorld(f, new V3(1, 0, 0)), origin = wallPoint(f, u, 0);
  let any = false;
  for (let s = 0.3; s < f.length + 1.2; s += DY * 0.8) {
    const p = wallPoint(f, u, Math.min(s, f.length)); if (s > f.length) p.y += s - f.length;
    const o = wallNormal(f, u, Math.min(s, f.length)), i = Math.min(n - 1, Math.round(p.y / DY)); o.y = 0; o.normalize();
    for (const [arr, dir] of [[lo, -1], [hi, 1]] as const) for (const out of [0.18, 0.42, 0.68]) for (let d = 0.12; d < Math.min(FAR, arr[i]); d += 0.05)
      if (solid(p.x + o.x * out + along.x * dir * d, p.y, p.z + o.z * out + along.z * dir * d)) { arr[i] = d - 0.05; any = true; break; }
  }
  if (!any) return null;
  // (a limb spans several of these, so each height answers for its neighbours too)
  for (const a of [lo, hi]) { const c = a.slice(); for (let i = 0; i < n; i++) a[i] = Math.min(c[Math.max(0, i - 1)], c[i], c[Math.min(n - 1, i + 1)]); }
  return { lo, hi, origin, along };
}

/** How far (and which way) a point is past the room there is, once it's given some breadth. */
export function squeeze(r: ElbowRoom, p: V3, breadth: number) {
  const c = (p.x - r.origin.x) * r.along.x + (p.z - r.origin.z) * r.along.z, i = Math.max(0, Math.min(r.lo.length - 1, Math.round(p.y / DY)));
  const over = c + breadth - r.hi[i], under = -c + breadth - r.lo[i];
  return over > 0 && under > 0 ? (under - over) / 2 : over > 0 ? -over : under > 0 ? under : 0;
}
