// Every blueprint must fit an empty hall in all four directions.
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { BLUEPRINTS } from '../src/content/blueprints';
import { commitPlan, planBlueprint } from '../src/sim/planning';
import { undo } from '../src/sim/undo';
let bad = 0;
const { st } = newGame('sandbox', { seed: 1 } as any);
st.objects = []; st.walls = []; st.partitions = []; st.zones.fill('none'); st.lot.owned.fill(true);
st.sandbox = { ...(st.sandbox ?? {}), infiniteMoney: true, allUnlocked: true } as any;
const sim = new Sim(st);
for (const b of BLUEPRINTS) for (let r = 0; r < 4; r++) {
  const p = planBlueprint(sim, b, st.lot.w / 2, st.lot.h / 2 - 3, r);
  if (!p.ok) { bad++; console.log(`${b.id} rot ${r}: ${p.reason} — ${p.items.filter((i) => !i.ok).map((i) => i.type + ' ' + i.why).join('; ')}`); continue; }
  const n = st.objects.length + st.walls.length, c = commitPlan(sim, p, b.name), m = st.objects.length + st.walls.length;
  if (!c.ok || m - n !== p.items.length) { bad++; console.log(`${b.id} rot ${r}: did not build`, c); }
  undo(sim);
  if (st.objects.length + st.walls.length !== n || st.partitions.length) { bad++; console.log(`${b.id} rot ${r}: undo left things behind`); }
  if (!r) console.log(b.name.padEnd(18), `${b.w}×${b.d}`, '£' + p.cost);
}
console.log(bad ? `${bad} problems` : 'all blueprints fit');
process.exit(bad ? 1 : 0);
