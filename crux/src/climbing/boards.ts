// Training walls whose holds never move: system boards on a fixed grid, spray
// walls packed with everything, and campus boards made of rungs. Problems are
// picked out of these layouts instead of being bolted on.
import { RNG } from '../util/math';
import { profileLength } from './wallGeometry';
import type { Hold } from './routes';
import type { HoldShape, WallTypeDef } from '../content/walls';

/** the colours board holds come in; on a spray wall, which of the route colours */
export const BOARD_TONES = ['#e2b52c', '#24262a', '#e9e6dc', '#c59a63', '#d8d6cf', '#4d5b69'];
export const SPRAY = [0, 1, 2, 3, 4, 5, 6, 9];
/** tone: index into BOARD_TONES, or 10 and up into SPRAY */
export interface BoardHold extends Hold { tone: number }

/** campus rungs: distance up the board of rung i, and how many there are */
export const RUNG0 = 2.0, RUNG_GAP = 0.22, RUNGS = 10;
export const rungS = (i: number) => RUNG0 + RUNG_GAP * i;

const cache = new Map<string, BoardHold[]>();
export function boardLayout(def: WallTypeDef, width: number, seed: number): BoardHold[] {
  const key = `${def.id}|${width}|${def.style === 'spray' ? seed : 0}`;
  const hit = cache.get(key); if (hit) return hit;
  const out: BoardHold[] = [], L = profileLength(def.profile), kick = def.profile[0].len;
  const rng = new RNG(def.style === 'spray' ? seed * 131 + 7 : 4242);
  const put = (u: number, s: number, shape: HoldShape, size: number, rot: number, tone: number, foot = false) => out.push({ u, s, shape, size, rot, foot, tone });
  if (def.style === 'spray') {
    // rows of whatever came out of the hold bins, big ones first, chips in the gaps
    const gap = 0.235, nx = Math.floor((width - 0.3) / gap), ny = Math.floor((L - 0.55 - kick) / gap);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = 0.16 + (i + (j & 1 ? 0.5 : 0)) * gap + rng.range(-0.035, 0.035), s = kick + 0.24 + j * gap + rng.range(-0.035, 0.035);
      if (u > width - 0.14) continue;
      const big = rng.chance(0.3);
      put(u, s, rng.pick(big ? ['jug', 'sloper', 'pinch', 'jug'] as HoldShape[] : ['crimp', 'edge', 'pocket', 'pinch', 'crimp', 'edge'] as HoldShape[]), big ? rng.range(0.72, 0.95) : rng.range(0.6, 0.95), rng.range(-0.8, 0.8), 10 + rng.int(0, 7));
      if (rng.chance(0.55)) put(Math.min(width - 0.1, u + gap / 2), s + gap / 2, 'foot', rng.range(0.6, 0.95), rng.range(-1, 1), 10 + rng.int(0, 7), true);
    }
  } else {
    const kilter = def.id === 't_kilter', gap = 0.2, nx = Math.floor((width - 0.24) / gap), u0 = (width - nx * gap) / 2, ny = Math.floor((L - kick - 0.34) / gap);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = u0 + i * gap, s = kick + 0.16 + j * gap;
      if (kilter) {
        // big moulded grips on the grid, small ones staggered between
        const main = (i + j) % 2 === 0;
        put(u, s, main ? rng.pick(['jug', 'pinch', 'sloper', 'jug', 'edge'] as HoldShape[]) : rng.pick(['edge', 'crimp', 'foot'] as HoldShape[]), main ? rng.range(0.6, 0.78) : rng.range(0.5, 0.7), rng.range(-0.5, 0.5), main && (i * 7 + j * 5) % 3 ? 4 : 5);
      } else {
        if (rng.chance(0.14)) continue;
        const tone = rng.weighted([0, 1, 2, 3], [4, 3, 2.4, 1.4]);
        put(u, s, rng.pick(['crimp', 'edge', 'pinch', 'pocket', 'sloper', 'jug', 'crimp'] as HoldShape[]), rng.range(0.52, 0.74), rng.range(-0.9, 0.9), tone);
      }
    }
  }
  // the row of foot chips along the kicker
  for (let u = 0.2; u < width - 0.1; u += 0.2) put(u, kick * 0.55 + 0.34 * 0.55, 'foot', 0.9, 0, def.style === 'spray' ? 13 : 1, true);
  if (cache.size > 80) cache.clear();
  cache.set(key, out);
  return out;
}

/** The layout hold nearest to where a move wants to go. */
export function nearestHold(layout: BoardHold[], u: number, s: number, foot: boolean, lane: [number, number]): Hold {
  let best = layout[0], bd = 1e9;
  for (const h of layout) {
    if (h.u < lane[0] + 0.05 || h.u > lane[1] - 0.05) continue;
    if (!foot && h.foot) continue;
    const d = (h.u - u) ** 2 + ((h.s - s) * 1.25) ** 2 + (foot ? 0 : 0.012 * (0.9 - h.size));
    if (d < bd) { bd = d; best = h; }
  }
  return { u: best.u, s: best.s, shape: best.shape, size: best.size, rot: best.rot, foot };
}
