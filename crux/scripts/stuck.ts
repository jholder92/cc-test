// Does anybody end up standing or sliding against a wall? npx tsx scripts/stuck.ts [scenario] [seed]
import { newGame } from '../src/sim/create'; import { Sim } from '../src/sim/sim'; import { zoneAt, isOwned } from '../src/sim/layout';
const [scen, seed] = [process.argv[2] ?? 'hackney', +(process.argv[3] ?? 7)]; const { st } = newGame(scen, { seed }), s = new Sim(st); st.money = 900000; const by = new Map<string, number>(), ex = new Map<string, string>(), was = new Map<number, [number, number]>(); let jam = '';
while (st.day < 4) { s.step(0.1); st.dilemmas.length = 0; if (Math.round(s.time * 10) % 10) continue;
 for (const a of s.agents) { const p = was.get(a.id); was.set(a.id, [a.x, a.z]); if (!p || Math.hypot(p[0] - a.x, p[1] - a.z) > 0.08 || !isOwned(st, a.x, a.z) || a.climb) continue;
  if (![[0.32, 0], [-0.32, 0], [0, 0.32], [0, -0.32]].some(([x, z]) => s.nav.cuts(a.x, a.z, a.x + x, a.z + z))) continue;
  const k = `${a.kind} ${(a.ai as any).task} [${a.anim}] in ${zoneAt(st, a.x, a.z)}`.replace(/(Climbing|Resting after|Heading to|Waiting for|Getting ready for) [^\[]*/, '$1 '); by.set(k, (by.get(k) ?? 0) + 1); ex.set(k, `day ${st.day} ${Math.round(st.minute)} @${a.x.toFixed(1)},${a.z.toFixed(1)} arrived ${(a.ai as any).arrived} path ${a.path?.length}`); } }
console.log(scen, seed, '\n ' + [...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, n]) => `${n}s ${k} e.g. ${ex.get(k)}`).join('\n '));
const total = [...by].filter(([k]) => k.includes('[walk]')).reduce((m, [, n]) => m + n, 0); console.log(total > 60 ? `${total}s stuck: look at this` : `fine: ${total}s`);
