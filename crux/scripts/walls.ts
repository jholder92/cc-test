// Does anybody ever cross a wall, or stand with their middle inside one? Checked on every single step.
// npx tsx scripts/walls.ts [scenario] [seed] [days]
import { newGame } from '../src/sim/create'; import { Sim } from '../src/sim/sim'; import { isOwned } from '../src/sim/layout';
const list = process.argv[2] ? [process.argv[2]] : ['arch', 'local', 'hackney', 'urban', 'comp', 'community', 'sandbox'], seed = +(process.argv[3] ?? 5), days = +(process.argv[4] ?? 1);
let bad = 0;
for (const scen of list) {
  const { st } = newGame(scen, { seed }), s = new Sim(st); st.money = 900000; const was = new Map<number, [number, number]>(), by = new Map<string, number>(); let n = 0;
  const end = st.day + days, t0 = Date.now();
  while (st.day < end && Date.now() - t0 < 50000) { s.step(1 / 20); st.dilemmas.length = 0;
    for (const a of s.agents) { const p = was.get(a.id); was.set(a.id, [a.x, a.z]); if (!p || !a.visible || a.climb || (p[0] === a.x && p[1] === a.z)) continue; n++;
      const jump = Math.hypot(a.x - p[0], a.z - p[1]), cut = s.nav.cuts(p[0], p[1], a.x, a.z);
      if (!cut && jump < 0.45) continue; if (!isOwned(st, a.x, a.z) && !cut) continue;
      const k = `${cut ? 'CROSSED' : 'jumped'} ${a.kind} ${a.anim}${(a.ai as any).stepping ? ' step' : ''}: ${String((a.ai as any).task).replace(/(Heading to|Climbing|Resting after) .*/, '$1 ..')}`; const g = by.get(k) ?? 0; by.set(k, g + 1); if (!g) by.set(k + ` @${p[0].toFixed(2)},${p[1].toFixed(2)}>${a.x.toFixed(2)},${a.z.toFixed(2)}`, 0); } }
  const c = [...by].filter(([k, v]) => v).reduce((t, [k, v]) => t + v, 0); bad += c;
  console.log(scen, 'steps', n, 'crossings and jumps', c); for (const [k, v] of [...by].filter(([, v]) => v).sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log('   ', v, k, [...by.keys()].find((q) => q.startsWith(k + ' @'))?.slice(k.length));
}
console.log(bad ? 'look at this' : 'all fine');
