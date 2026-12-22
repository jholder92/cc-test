// Runs the spa on its own: npx tsx scripts/spa.ts [people] [seed]
import { Sim } from '../src/sim/sim';
import { BLUEPRINTS } from '../src/content/blueprints';
import { commitPlan, planBlueprint } from '../src/sim/planning';
import { makePerson, newGame } from '../src/sim/create';
import { newVisit } from '../src/sim/daily';
import { spa } from '../src/sim/spa';
const n = +(process.argv[2] ?? 4), seed = +(process.argv[3] ?? 5);
const { st } = newGame('sandbox_empty', { seed }), sim = new Sim(st);
st.unlocks.push('r_wellness'); st.minute = 700;
console.log(commitPlan(sim, planBlueprint(sim, BLUEPRINTS.find((b) => b.id === 'bp_spa')!, 24, 11, 0), 'spa'));
const log: string[] = []; const who = Array.from({ length: n }, () => { const p = makePerson(st, sim.rng, 'regular', { ability: 6 } as any); p.age = 30; st.people.push(p); sim.persons.set(p.id, p); sim.spawnCustomer(p, newVisit(sim, p, st.minute, {} as any)); const a = sim.agents[sim.agents.length - 1]; a.x = 25; a.z = 16; let over = false; a.ai.gen = (function* () { yield* spa(sim, a, p, a.ai.visit); over = true; while (true) { a.anim = 'idle'; yield; } })(); return { a, get over() { return over; }, last: '', bad: 0 }; });
let i = 0; const t0 = Date.now();
for (; i < 30 * 600 && who.some((w) => !w.over); i++) { sim.update(1 / 30); who.forEach((w, k) => { const s = `${w.a.ai.task} ${w.a.swim ? 'swim' : 'day'}`; if (s !== w.last) { log.push(`${(i / 30).toFixed(0)}s #${k} ${s}`); w.last = s; } if (['plunge', 'recover'].includes(w.a.anim) && !w.a.swim) w.bad++; }); }
console.log(log.join('\n')); console.log('steps', i, 'ms', Date.now() - t0, 'all done', who.every((w) => w.over), 'still in swimwear', who.filter((w) => w.a.swim).length, 'clothed in the water', who.reduce((s, w) => s + w.bad, 0));
