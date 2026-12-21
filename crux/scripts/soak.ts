// Headless soak test: npx tsx scripts/soak.ts [scenario] [days] [event ids...]
// Runs the full simulation, books the given events on consecutive days and reports
// what people actually did. Exits non-zero on behaviour errors.
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { bookEvent } from '../src/sim/actions';
import { WALL_BY_ID } from '../src/content/walls';
const [scen = 'hackney', days = '3', ...evs] = process.argv.slice(2);
const { st } = newGame(scen, { seed: 11 });
if (evs.length) { st.reputation = Math.max(st.reputation, 3); st.money += 60000; st.research.done.push('r_events', 'r_lead'); }
let errors = 0;
const ce = console.error; console.error = (...a) => { errors++; if (errors < 6) ce(...a); };
const sim = new Sim(st);
const climbs: Record<string, number> = {}, tasks: Record<string, number> = {}, phases: Record<string, number> = {};
evs.forEach((e, i) => { const r = bookEvent(sim, e, i + 1, 17); if (!r.ok) console.log('cannot book', e, r.reason); });
const seen = new WeakSet<object>();
let lastPhase = '', huddle = 0, ticks = 0, maxAgents = 0;
sim.listeners.push({ message: (m) => { if (/rating|start|injur|broken|reach/i.test(m.title)) console.log(`  D${m.day + 1} ${Math.floor(m.minute / 60)}:${String(m.minute % 60).padStart(2, '0')} ${m.title} | ${m.body}`); } });
const t0 = Date.now();
while (st.day < +days) {
  sim.update(0.1); ticks++;
  maxAgents = Math.max(maxAgents, sim.agents.length);
  huddle = Math.max(huddle, sim.huddles.filter((h) => h.members.length > 1).length);
  for (const a of sim.agents) {
    if (a.climb && !seen.has(a.climb)) { seen.add(a.climb); const w = sim.wall(a.climb.wallId); const d = w ? WALL_BY_ID[w.type].discipline : '?'; climbs[d] = (climbs[d] ?? 0) + 1; }
    if (a.climb && ticks % 10 === 0) phases[a.climb.phase] = (phases[a.climb.phase] ?? 0) + 1;
    if (ticks % 50 === 0 && a.kind === 'customer') { const k = String(a.ai.task).replace(/ (on|for|to|up) .*|:.*| [A-Z].*/, ''); tasks[k] = (tasks[k] ?? 0) + 1; }
  }
  for (const e of sim.events) { const k = `${e.name} > ${e.label}${e.now ? ` (${e.now})` : ''}`; if (k !== lastPhase) { lastPhase = k; console.log(`  D${st.day + 1} ${Math.floor(st.minute / 60)}:${String(Math.floor(st.minute % 60)).padStart(2, '0')} ${k}`); } }
}
console.log('climbs', climbs);
console.log('phases', phases);
console.log('customer time', Object.fromEntries(Object.entries(tasks).sort((a, b) => b[1] - a[1]).slice(0, 26)));
console.log({ money: Math.round(st.money), rep: +st.reputation.toFixed(2), visitors: st.stats.totalVisitors, sat: st.ledger.map((d) => +d.satisfaction.toFixed(2)), pizzas: st.counters.pizzas, shopSales: st.counters.shopSales, huddles: huddle, maxAgents, income: st.ledger.at(-1)?.income, secs: (Date.now() - t0) / 1000, errors });
if (errors) process.exit(1);
