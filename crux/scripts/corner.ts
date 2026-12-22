// Two boulder walls sharing a corner mat: does the blueprint fit every way round, and do people climb both? npx tsx scripts/corner.ts
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { BLUEPRINTS } from '../src/content/blueprints';
import { commitPlan, planBlueprint } from '../src/sim/planning';
import { matCut, sharedMat } from '../src/sim/layout';
import { wallSteps } from '../src/sim/growth';
import * as A from '../src/sim/actions';
const b = BLUEPRINTS.find((q) => q.id === 'bp_corner')!; let bad = 0;
for (const rot of [0, 1, 2, 3]) {
  const sim = new Sim(newGame('local', { seed: 7 }).st), st = sim.st; st.money = 900000;
  for (const w of [...st.walls]) A.removeThing(sim, w.id);
  let done = ''; for (let z = 8; z < 30 && !done; z++) for (let x = 20; x < 38 && !done; x++) { const p = planBlueprint(sim, b, x, z, rot); if (p.ok && commitPlan(sim, p, 'corner').ok) done = `${x},${z}`; }
  const [o, s] = st.walls, m = o && s && sharedMat(o, s); if (!done || !m) { bad++; console.log('rot', rot, 'does not fit', done); continue; }
  while (st.day < 1) { sim.step(0.1); st.dilemmas.length = 0; }
  const n = [o, s].map((w) => w.routes.reduce((t, r) => t + r.stats.attempts, 0)), ok = n[0] > 0 && n[1] > 0; if (!ok) bad++;
  console.log('rot', rot, 'at', done, 'shared', JSON.stringify(m), 'cut', matCut(o, m), matCut(s, m), 'climbs', n.join(' and '), ok ? '' : '<-- look');
}
for (const id of ['arch', 'local', 'hackney']) console.log(id, wallSteps(new Sim(newGame(id, { seed: 1 }).st), 'r_vertical').map((q) => q.text).join(' | ') || 'ready');
console.log(bad ? `${bad} to look at` : 'all fine');
