// Tall walls you drop off instead of climbing down: into a foam pit, on to an airbag, or into
// deep water. A padded deck runs along the foot of the wall, with a walkway to it down one
// side; everything else in front is landing. Shared by the sim, the poses and the renderer.
import { clamp } from '../util/math';
import { V3 } from '../util/math';
import { wallLocalToWorld, type WallFrame } from './wallFrame';

export type Landing = 'pit' | 'bag' | 'pool';
/** depth of the deck, width of the walkway, thickness of the wall round the landing */
export const DECK = 1.5, WALK = 1, RIM = 0.3;
/** height of the foam, bag or water, and of the edge you climb out over */
export const SURFACE: Record<Landing, number> = { pit: 0.5, bag: 1.05, pool: 0.46 };
export const EDGE: Record<Landing, number> = { pit: 0.66, bag: 1.05, pool: 0.62 };
/** seconds spent sinking in and coming back up, getting to the side, and climbing out */
export const STAGES: Record<Landing, [number, number, number]> = { pit: [1.7, 2.8, 1.7], bag: [2.5, 1.6, 1.2], pool: [2.1, 3.2, 1.8] };

export const depthOf = (f: WallFrame) => f.pl.d - f.baseZ;
/** Inside edges of the landing, in wall coordinates (u along the wall, z out from it). */
export function landingBox(f: WallFrame) { return { u0: WALK + RIM * 0.5, u1: f.pl.w - RIM * 0.5, z0: DECK + 0.1, z1: depthOf(f) - RIM }; }

/** Where somebody letting go this far out ends up, and where they step out again. */
export function dropTo(f: WallFrame, u: number, z: number) {
  const b = landingBox(f);
  return { u: clamp(u, b.u0 + 0.7, b.u1 - 0.7), z: clamp(z + 0.95, b.z0 + 0.85, Math.max(b.z0 + 0.9, b.z1 - 1.1)) };
}
export const exitPoint = (f: WallFrame, u: number, out = new V3()) => wallLocalToWorld(f, dropTo(f, u, 0).u, 0, depthOf(f) + 0.45, out);
/** Long enough for the drop and everything after it. */
export const dropSeconds = (f: WallFrame) => { const s = STAGES[f.def.landing!]; return 1.35 + s[0] + s[1] + s[2]; };
