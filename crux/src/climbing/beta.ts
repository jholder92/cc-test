// Works out how a person would actually climb a line of holds: which hand goes to each one,
// when to match rather than cross over, and where the feet go so they're always on something.
import type { BetaStep, Hold } from './routes';
import { Limb } from './routes';
import { lerp, smooth } from '../util/math';

export interface HandGoal { hold: number; dyn?: boolean; crux?: boolean; clip?: number }
export interface BetaPlan {
  holds: Hold[];
  /** the hand holds in the order they're used */
  line: HandGoal[];
  start: [number, number];
  lane: [number, number];
  length: number;
  /** the holds are part of the wall and can't be changed */
  fixed?: boolean;
  /** size of the climber the line is for (1 = adult) */
  size: number;
  /** the lowest a foot can go: just clear of the mat */
  low: number;
  /** a foothold near here: a new one, or the closest there is on a wall whose holds never move */
  foot(u: number, s: number): Hold;
  /** how far the wall leans at a height, in degrees */
  angle(s: number): number;
  rand(a: number, b: number): number;
}

/** How awkward it is to hang there, left hand on l and right hand on r. */
function awkward(l: Hold, r: Hold, k: number) {
  if (l === r) return 0;
  const over = 0.05 - (r.u - l.u), span = Math.hypot(r.u - l.u, r.s - l.s) - 1.05 * k, apart = Math.abs(r.s - l.s) - 0.75 * k;
  return (over > 0 ? over * 14 + (over > 0.1 ? 8 : 0) : 0) + Math.max(0, span) * 16 + Math.max(0, apart) * 3;
}

/** The easiest way to share the hand holds out between two hands. */
function planHands(p: BetaPlan) {
  type State = { cost: number; m: 0 | 1; other: number; prev: State | null; match: boolean };
  const H = p.holds, cfg = (m: number, on: number, other: number) => (m ? awkward(H[other], H[on], p.size) : awkward(H[on], H[other], p.size));
  let states: State[] = [{ cost: 0, m: 0, other: p.start[1], prev: null, match: false }], at = p.start[0];
  for (const goal of p.line) {
    const best = new Map<string, State>(), g = goal.hold;
    const offer = (s: State) => { const key = s.m + ',' + s.other, was = best.get(key); if (!was || s.cost < was.cost) best.set(key, s); };
    for (const q of states) {
      const o = (1 - q.m) as 0 | 1;
      // the other hand comes through
      offer({ cost: q.cost + cfg(o, g, at), m: o, other: at, prev: q, match: false });
      // the same hand goes again
      offer({ cost: q.cost + 0.7 + cfg(q.m, g, q.other), m: q.m, other: q.other, prev: q, match: false });
      // match, then go again with the hand that was there first
      if (q.other !== at) offer({ cost: q.cost + 0.55 + (H[at].size < 0.7 ? 0.3 : 0) + cfg(q.m, g, at), m: q.m, other: at, prev: q, match: true });
    }
    states = [...best.values()].sort((a, b) => a.cost - b.cost).slice(0, 24); at = g;
  }
  const chain: State[] = []; for (let s: State | null = states[0]; s?.prev; s = s.prev) chain.unshift(s);
  const steps: BetaStep[] = []; at = p.start[0];
  chain.forEach((s, i) => {
    if (s.match) { steps.push({ limb: (1 - s.m) as Limb, hold: at }); if (!p.fixed) H[at].size = Math.max(H[at].size, H[at].shape === 'pinch' ? 1.25 : 1.05); }
    const { hold, dyn, crux, clip } = p.line[i], step: BetaStep = { limb: s.m as Limb, hold };
    if (dyn) step.dyn = true; if (crux) step.crux = true; if (clip !== undefined) step.clip = clip;
    steps.push(step); at = hold;
  });
  // finish with both hands on the last hold
  const last = chain[chain.length - 1];
  if (last && last.other !== at) steps.push({ limb: (1 - last.m) as Limb, hold: at });
  return steps;
}

export function planBeta(p: BetaPlan): { beta: BetaStep[]; startContacts: [number, number, number, number] } {
  const H = p.holds, k = p.size, hands = planHands(p), at = [p.start[0], p.start[1], -1, -1], beta: BetaStep[] = [];
  const mean = (l: number, r: number) => ({ u: (H[l].u + H[r].u) / 2, s: (H[l].s + H[r].s) / 2, top: Math.max(H[l].s, H[r].s) });
  type M = ReturnType<typeof mean>;
  // standing tall on anything near vertical, tucked up under a steep one
  const steep = (m: M) => { let a = 0, lo = 90, hi = -90; for (const d of [0, 0.3, 0.6, 0.9, 1.2]) { const q = p.angle(Math.max(0.1, m.s - d * k)); a = Math.max(a, Math.abs(q)); lo = Math.min(lo, q); hi = Math.max(hi, q); } return smooth((Math.max(a, (hi - lo) * 1.3) - 20) / 28); };
  const lowest = (m: M) => { const t = steep(m); return Math.max(m.top - lerp(1.62, 1.44, t) * k, m.s - lerp(1.44, 1.26, t) * k); }, highest = (m: M) => m.s - lerp(0.86, 0.74, steep(m)) * k;
  /** can this foot stay here with the hands there? */
  const fine = (side: number, h: Hold, m: M, slack = 0) => h.s > lowest(m) - slack && h.s < highest(m) + slack && (h.u - m.u) * side > -0.14 * k - slack && (h.u - m.u) * side < 0.52 * k + slack;
  const place = (f: number, now: M, next: M) => {
    const side = f === 2 ? -1 : 1, other = at[5 - f];
    const su = (now.u + next.u) / 2 + side * p.rand(0.15, 0.27) * k, ss = Math.max(p.low + 0.04, Math.min(highest(now) - 0.04, next.s - (p.rand(1.06, 1.18) - 0.14 * steep(next)) * k));
    const clear = (h: Hold) => other < 0 || ((h.u - H[other].u) * side > 0.1 && h !== H[other]);
    let best = -1, bd = 1e9;
    for (let i = 0; i < H.length; i++) {
      const h = H[i]; if (h.volume || h.s < p.low || i === at[0] || i === at[1] || !clear(h) || !fine(side, h, next, 0.02) || !fine(side, h, now, 0.12)) continue;
      const d = Math.hypot(h.u - su, h.s - ss) + (h.foot ? 0 : 0.03); if (d < bd) { bd = d; best = i; }
    }
    if (bd < 0.21) return best;
    // nothing there: bolt one on
    let made: Hold | null = null;
    for (const [du, ds] of [[0, 0], [side * 0.14, 0], [side * 0.05, -0.15], [side * 0.05, 0.14], [side * 0.26, -0.05], [-side * 0.08, -0.12]]) {
      const h = p.foot(su + du, Math.max(p.low, ss + ds)); if (!clear(h)) continue;
      if (H.some((q) => !q.volume && Math.abs(q.u - h.u) < 0.12 && Math.abs(q.s - h.s) < 0.12)) continue;
      made = h; break;
    }
    if (!made) return best;
    H.push(made); return H.length - 1;
  };
  const m0 = mean(at[0], at[1]); at[2] = place(2, m0, m0); at[3] = place(3, m0, m0);
  const startContacts = [...at] as [number, number, number, number];
  for (const step of hands) {
    const now = mean(at[0], at[1]), to = [at[0], at[1]]; to[step.limb] = step.hold;
    const next = mean(to[0], to[1]);
    // lower foot first; a second look in case moving one freed up room for the other
    const order = (at[2] < 0 ? -1 : H[at[2]].s) <= (at[3] < 0 ? -1 : H[at[3]].s) ? [2, 3] : [3, 2];
    for (const f of order) {
      const side = f === 2 ? -1 : 1, h = at[f] < 0 ? null : H[at[f]];
      if (h && fine(side, h, next)) continue;
      const to2 = place(f, now, next); if (to2 < 0 || to2 === at[f]) continue;
      beta.push({ limb: f as Limb, hold: to2 }); at[f] = to2;
    }
    beta.push(step); at[step.limb] = step.hold;
  }
  return { beta, startContacts };
}
