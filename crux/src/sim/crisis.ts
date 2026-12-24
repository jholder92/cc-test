// The choice you get in the middle of a disaster: pay somebody to deal with it, or see if it sorts itself
// out. It isn't a decision like the others. Nothing stops while you think, and saying nothing is waiting.
import type { Sim } from './sim';

export type DisasterId = 'rex' | 'oil' | 'holds' | 'nado' | 'stink';
export interface Choice { label: string; detail: string; /** what it costs, if anything */ cost?: number; /** why it can't be picked */ no?: string; go: () => void }
export interface Crisis { id: DisasterId; title: string; body: string; choices: Choice[]; since: number }

export const round50 = (n: number) => Math.round(n / 50) * 50;
/** What a call-out costs a gym this size. */
export const callOut = (sim: Sim, k = 1) => round50(k * (500 + sim.st.walls.length * 90 + sim.st.objects.length * 12 + sim.st.reputation * 260));

/** Put a card up. The last one goes. */
export function ask(sim: Sim, c: Omit<Crisis, 'since'>) { sim.crisis = { ...c, since: sim.time }; }
export function settle(sim: Sim, id?: DisasterId) { if (!id || sim.crisis?.id === id) sim.crisis = null; }
/** Somebody has picked one. False if there isn't the money for it. */
export function choose(sim: Sim, i: number): boolean {
  const c = sim.crisis?.choices[i]; if (!c || c.no || (c.cost && !sim.canAfford(c.cost))) return false; sim.crisis = null; c.go(); return true;
}

/** Pay up or wait and see. Each round that goes by without it leaving, the price goes up. */
export interface Round { title: string; body: string; price: number; /** chance it goes by itself before the next offer, 1 for certain */ chance: number; pay: string; payDetail: string; wait: string; waitDetail: string; more?: Choice[] }
export class Standoff {
  round = -1; state: 'waiting' | 'paid' | 'gone' = 'waiting'; /** what was handed over */ spent = 0; private goAt = 1e9; private until = 0;
  constructor(private sim: Sim, private id: DisasterId, private rounds: (n: number) => Round, private bill: string, private last = 3, private long = 120) { this.next(); }
  private next() {
    const { sim } = this, n = ++this.round, r = this.rounds(n), sure = r.chance >= 1 || n >= this.last - 1; this.until = sim.time + this.long;
    this.goAt = sure || sim.rng.chance(r.chance) ? sim.time + sim.rng.range(0.4, 0.95) * this.long : 1e9;
    ask(sim, { id: this.id, title: r.title, body: r.body, choices: [
      { label: r.pay, cost: r.price, detail: r.payDetail, go: () => { this.spent = r.price; if (r.price) sim.expense(this.bill, r.price); this.state = 'paid'; } }, ...(r.more ?? []),
      { label: r.wait, detail: r.waitDetail, go: () => { /* the clock is already running */ } },
    ] });
  }
  /** what has happened since the last look */
  step() { if (this.state === 'waiting') { if (this.sim.time >= this.goAt) this.state = 'gone'; else if (this.sim.time >= this.until) this.next(); } if (this.state !== 'waiting') settle(this.sim, this.id); return this.state; }
  end(how: 'paid' | 'gone') { this.state = how; settle(this.sim, this.id); }
}
export const percent = (k: number) => `${Math.round(k * 100)}%`;
