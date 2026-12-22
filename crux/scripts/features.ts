// Does anybody use the clever stuff? npx tsx scripts/features.ts [days] [hire staff 0/1]
// Squeezes every new wall and extra into the furnished sandbox and counts what happens.
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { BLUEPRINTS } from '../src/content/blueprints';
import { commitPlan, planBlueprint } from '../src/sim/planning';
import { entrancePoints } from '../src/sim/layout';
import * as A from '../src/sim/actions';
import { WALL_TYPES } from '../src/content/walls';
import { OBJECTS } from '../src/content/objects';
import { gradeGives, IMPROVEMENTS } from '../src/content/growth';
const { st } = newGame('sandbox', { seed: +(process.argv[3] ?? 7) }); const days = +(process.argv[2] ?? 1);
st.reputation = 4; st.money = 5e6; for (const u of [...gradeGives(9), ...IMPROVEMENTS.map((i) => i.id)]) if (!st.unlocks.includes(u)) st.unlocks.push(u);
let errs = 0; const ce = console.error; console.error = (...a) => { if (errs++ < 5) ce(...a); };
const sim = new Sim(st); const miss: string[] = [];
const spot = (f: (x: number, z: number, r: number) => { ok: boolean; reason?: string }) => { let why = ''; for (let r = 0; r < 4; r++) for (let z = 1; z < st.lot.h - 1; z++) for (let x = 1; x < st.lot.w - 1; x++) { const q = f(x, z, r); if (q.ok) return ''; why = q.reason ?? why; } return why || 'no room'; };
if (process.argv[4] !== 'keep') for (const w of [...st.walls].slice(6)) A.removeThing(sim, w.id);
{ let ok = false; const ep = entrancePoints(st); for (let z = 4; z < st.lot.h - 3 && !ok; z++) for (let x = 5; x < st.lot.w - 5 && !ok; x++) { const pl = planBlueprint(sim, BLUEPRINTS.find((b) => b.id === 'bp_spa')!, x, z, 0); const d = pl.parts.find((p) => p.door); if (pl.ok && d && sim.nav.findPath(ep.inside.x, ep.inside.z, d.x + 0.5, d.z + 0.6)) ok = commitPlan(sim, pl, 'spa').ok; } if (!ok) miss.push('spa'); }
for (const w of WALL_TYPES.filter((w) => w.landing || w.room || w.game || w.style === 'crack' || w.id === 'b_wave')) { const e = spot((x, z, r) => A.buildWall(sim, w.id, x, z, r, Math.max(w.minW, 4), '#e8dcc4')); if (e) miss.push(`${w.id}: ${e}`); }
for (const o of OBJECTS.filter((o) => (o.cat as string) === 'Extras')) { const e = spot((x, z, r) => A.buildObject(sim, o.id, x, z, r)); if (e) miss.push(`${o.id}: ${e}`); }
console.log('could not place:', miss);
process.argv.slice(5).forEach((e, i) => { const r = A.bookEvent(sim, e, i + 1, 17); if (!r.ok) console.log('cannot book', e, r.reason); });
let strays = 0; const phases: string[] = []; let was = '';
const climbs: Record<string, number> = {}, tops: Record<string, number> = {}, seen = new WeakSet<object>(), stuck: Record<string, number> = {}, last = new Map<number, [number, number, number]>(); let n = 0; const t0 = Date.now();
while (st.day < days && Date.now() - t0 < 55000) {
  sim.update(0.1); n++;
  for (const a of sim.agents) if (a.climb) { const w = sim.wall(a.climb.wallId); if (!w) continue; if (!seen.has(a.climb)) { seen.add(a.climb); climbs[w.type] = (climbs[w.type] ?? 0) + 1; } if (a.climb.phase === 'top' && !(a.climb as any).c) { (a.climb as any).c = 1; tops[w.type] = (tops[w.type] ?? 0) + 1; } }
  for (const a of sim.agents) if (a.swim && st.zones[Math.floor(a.z) * st.lot.w + Math.floor(a.x)] !== 'spa') strays++;
  for (const e of sim.events) { const k = `${e.name}: ${e.label}${e.now ? ` (${e.now})` : ''}${e.venue ? ` @${sim.wall(e.venue.wallId)?.type}` : ''}`; if (k !== was) phases.push(was = k); }
  if (n % 100 === 0) for (const a of sim.agents) { const l = last.get(a.id), t = String(a.ai.task); if (l && Math.hypot(l[0] - a.x, l[1] - a.z) < 0.05 && a.anim === 'walk') { l[2]++; if (l[2] === 4) stuck[t] = (stuck[t] ?? 0) + 1; } else last.set(a.id, [a.x, a.z, 0]); }
}
console.log(`day ${st.day} ${Math.floor(st.minute / 60)}h, ${sim.agents.length} people, ${((Date.now() - t0) / 1000).toFixed(0)}s, errors ${errs}`);
if (phases.length) console.log(phases.join('\n')); console.log(st.events.map((e) => [e.type, e.status, JSON.stringify(e.result)]));
console.log('swimwear outside the spa (samples)', strays); console.log('climbs', climbs, 'tops', tops); console.log('stuck', stuck);
console.log(Object.fromEntries(Object.entries(st.counters).filter(([k]) => /extra_|spa|sauna|plunge|lounge|pints|bells|episodes|drops|ice/.test(k))));
console.log(Object.fromEntries(Object.entries((st as any).today?.income ?? {}).slice(0, 30)));
process.exit(errs ? 1 : 0);
