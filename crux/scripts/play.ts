// Exercises the hands-on parts: cheering, picking people up, the pigeon, the golden hold, the cat and the buzz.
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { buzz, canLift, findGold, hideGold, lift, petCat, putDown, sendPigeon, shaky, shoo, shout } from '../src/sim/play';
import { HAPPENINGS } from '../src/sim/happenings';
import { resolveDilemma } from '../src/sim/progress';
import { town } from '../src/sim/town';

const days = +(process.argv[2] ?? 6), errs: string[] = [], ce = console.error; console.error = (...a) => { errs.push(a.map((x) => (x instanceof Error ? x.stack : String(x))).join(' ').slice(0, 500)); ce(...a); };
const asked = new Set<string>(); let visits = 0, friendDays = 0, total = 0;
for (const [scen, seed] of [['arch', 5], ['hackney', 11], ['arch', 23]] as [string, number][]) {
  const sim = new Sim(newGame(scen, { seed }).st), st = sim.st, c: Record<string, number> = {}, n = (k: string) => (c[k] = (c[k] ?? 0) + 1), seen: string[] = []; const dropped: { a: (typeof sim.agents)[number]; x: number; z: number; t: number }[] = [];
  sim.listeners.push({ message: (m: { title: string }) => { if (/buzzing|day$|trip|pigeon|golden|dropped in|Lamb|lamb|paella|Paella/i.test(m.title)) seen.push(`d${st.day} ${m.title}`); } } as never);
  if (seed === 23) town(st).cat = { name: 'Smear', since: 0 };
  let t = 0, day = st.day, met = false;
  while (st.day < days && t < 4e6) {
    t++; sim.step(0.1); const q = st.dilemmas[0]; if (q) { asked.add(q.title); resolveDilemma(sim, q.id, sim.rng.int(0, q.options.length - 1)); }
    if (st.day !== day) { total++; if (met) friendDays++; met = false; day = st.day; }
    for (const a of sim.agents) { if (shaky(a) && sim.rng.chance(0.02)) { shout(sim, a); n('shout'); } if ((a.ai as any).person?.friend) { if (!met) visits++; met = true; } }
    if (t % 97 === 0 && sim.agents.length) {
      const a = sim.rng.pick(sim.agents), no = canLift(sim, a);
      if (no) n('no'); else { lift(sim, a); for (let i = 0; i < 12; i++) sim.step(0.1); const w = sim.rng.pick(st.walls.length ? st.walls : [{ x: a.x, z: a.z }] as never[]) as { x: number; z: number }; if (a.held) { putDown(sim, a, w.x + sim.rng.range(-3, 3), w.z + sim.rng.range(-3, 3)); n('drop'); dropped.push({ a, x: a.x, z: a.z, t }); } }
    }
    while (dropped.length && t - dropped[0].t > 900) { const q = dropped.shift()!; if (sim.byId.get(q.a.id) === q.a && Math.hypot(q.a.x - q.x, q.a.z - q.z) < 0.05 && !q.a.climb && q.a.anim === 'idle') { n('stuck'); if (c.stuck < 4) console.log('  still there after 90 s:', q.a.kind, (q.a.ai as any).task); } }
    if (t % 4001 === 0) sendPigeon(sim); if (sim.pigeon && t % 61 === 0) shoo(sim);
    if (t % 6007 === 0 && hideGold(sim)) { findGold(sim); n('gold'); }
    if (t % 3001 === 0) petCat(sim, 5, 5);
  }
  console.log(scen, seed, 'days', st.day, JSON.stringify(c), 'tops', st.counters.shoutTops ?? 0, 'buzz', buzz(st).n, 'pigeons', st.counters.pigeons ?? 0, '\n   ', seen.slice(0, 26).join(' | '));
}
console.log("asked:", [...asked].join(" | ")); console.log('friends in on', friendDays, 'of', total, 'days; happenings', HAPPENINGS.length, '; errors', errs.length);
process.exit(errs.length ? 1 : 0);
