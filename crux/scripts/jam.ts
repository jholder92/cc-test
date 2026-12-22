// Does anybody ever hold up the reception line? npx tsx scripts/jam.ts [scenario] [days]
// Reports the longest time somebody was called to the desk without getting there.
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
const scen = process.argv[2] ?? 'local', days = +(process.argv[3] ?? 3), LIMIT = 15; let bad = 0;
for (const seed of [3, 7, 21]) {
  const { st } = newGame(scen, { seed }), sim = new Sim(st), t = new Map<object, { id: number; s: number }>(); st.money = 900000; let worst = 0, in0 = st.stats.totalVisitors;
  while (st.day < days) {
    sim.step(0.1); st.dilemmas.length = 0;
    for (const desk of sim.desks.values()) if (desk.b) for (const d of [desk, desk.b]) {
      const c = t.get(d); if (d.serving < 0 || d.serveT > 0 || c?.id !== d.serving) t.set(d, { id: d.serving, s: 0 }); else { c.s += 0.1; worst = Math.max(worst, c.s); }
    }
  }
  if (worst > LIMIT) bad++;
  console.log(scen, 'seed', seed, 'longest walk to the desk', worst.toFixed(0), 's, visitors', st.stats.totalVisitors - in0, worst > LIMIT ? '<-- look' : '');
}
console.log(bad ? `${bad} to look at` : 'all fine');
