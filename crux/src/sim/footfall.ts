// Where people go in the gym, and where they were pleased or fed up. Two coarse maps over the
// plot, kept only while the game runs, that can be shown on the floor (see world/heatmap.ts).
import type { Sim } from './sim';
import { WEATHER } from '../content/town';
import { clamp } from '../util/math';
import { rule, town } from './town';
import { DAY_OPEN } from './types';

export const CELL = 2;
export type MapKind = 'busy' | 'mood';

export class Footfall {
  w: number; h: number; busy: Float32Array; mood: Float32Array;
  constructor(private sim: Sim) {
    const l = sim.st.lot;
    this.w = Math.ceil(l.w / CELL); this.h = Math.ceil(l.h / CELL);
    this.busy = new Float32Array(this.w * this.h); this.mood = new Float32Array(this.w * this.h);
  }
  at(x: number, z: number) { return clamp(Math.floor(z / CELL), 0, this.h - 1) * this.w + clamp(Math.floor(x / CELL), 0, this.w - 1); }
  owned(i: number) {
    const l = this.sim.st.lot, x = (i % this.w) * CELL + 1, z = Math.floor(i / this.w) * CELL + 1, pw = Math.floor(l.w / l.plotSize);
    return x < l.w && z < l.h && !!l.owned[Math.floor(z / l.plotSize) * pw + Math.floor(x / l.plotSize)];
  }
  /** Once per game minute. */
  tick() {
    const sim = this.sim, st = sim.st; let climbing = 0;
    for (const a of sim.agents) if (a.visible) { this.busy[this.at(a.x, a.z)] += 1; if (a.climb) climbing++; }
    // chalk ends up on the floor, less of it if it comes out of a bottle
    if (Math.floor(st.minute) % 10 === 0) st.floorDirt = clamp(st.floorDirt + 0.0003 * Math.min(1.5, climbing / 8) * (rule(sim, 'liquid') ? 0.25 : 1), 0, 1);
  }
  /** Nobody's here overnight, so the maps start fading. */
  night() { for (let i = 0; i < this.busy.length; i++) { this.busy[i] *= 0.35; this.mood[i] *= 0.5; } }
  mark(x: number, z: number, d: number) { const i = this.at(x, z); this.mood[i] = clamp(this.mood[i] + d, -6, 6); }
  /** For the floor map: busy is 0..1, mood is -1..1 */
  value(kind: MapKind, i: number) {
    if (kind === 'mood') return clamp(this.mood[i] / 3, -1, 1);
    return clamp(Math.sqrt(this.busy[i] / Math.max(20, (this.sim.st.minute - DAY_OPEN) * 1.6)), 0, 1);
  }
}
export const weatherOf = (sim: Sim) => WEATHER[town(sim.st).weather[0]];
