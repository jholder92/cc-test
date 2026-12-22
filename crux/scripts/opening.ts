// How lively are the first days of a level? npx tsx scripts/opening.ts [days] [seed] [quiet|loud] [watch|play] [scenario]
// "watch" does nothing but answer questions; "play" also spends money on whatever people ask for.
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { resolveDilemma } from '../src/sim/progress';
import * as A from '../src/sim/actions';
import { town, replyTo } from '../src/sim/town';
import { CRAVING_BY_ID } from '../src/content/town';
import { OBJ_BY_ID, OBJECTS } from '../src/content/objects';
import { makeStaff } from '../src/sim/create';
const days = +(process.argv[2] ?? 2), seed = +(process.argv[3] ?? 7), loud = process.argv[4] === 'loud', play = process.argv[5] === 'play', scen = process.argv[6] ?? 'arch';
const { st } = newGame(scen, { seed }), sim = new Sim(st);
let t = 0, last = 0, lastDay = st.day, id = st.messages.at(-1)?.id ?? 0; const beats: number[] = [], gaps: number[] = [], kinds: Record<string, number> = {};
const clock = () => `d${st.day + 1} ${String(Math.floor(st.minute / 60)).padStart(2, '0')}:${String(Math.floor(st.minute % 60)).padStart(2, '0')} ${(t / 60).toFixed(1)}min`;
const seenClimb = new WeakSet<object>(); let c = 0, firstIn = -1, firstClimb = -1, firstTop = -1;
const spot = (f: (x: number, z: number, r: number) => { ok: boolean }) => { for (let r = 0; r < 4; r++) for (let z = 1; z < st.lot.h - 1; z++) for (let x = 1; x < st.lot.w - 1; x++) if (f(x, z, r).ok) return true; return false; };
const say = (s: string) => { if (loud) console.log(clock(), s); };
function bot() {
  const f = town(st).feed.find((q) => !q.replied && q.pid !== undefined && q.tone < 0); if (f) replyTo(sim, f.id);
  if (st.money < 6000) return;
  const n = Object.keys(town(st).needs).find((k) => town(st).themes.includes(k)); const c = n && CRAVING_BY_ID[n];
  if (c) for (const b of c.build ?? []) if (OBJ_BY_ID[b] && OBJ_BY_ID[b].cost < st.money * 0.4 && st.objects.filter((o) => o.type === b).length < 2 && spot((x, z, r) => A.buildObject(sim, b, x, z, r))) { say(`   [bot] built ${b}`); const role = (OBJ_BY_ID[b] as any).staffRole; if (role) A.hire(sim, makeStaff(st, sim.rng, role)); return; }
  if (!st.staff.some((s) => s.role === 'cleaner')) { A.hire(sim, makeStaff(st, sim.rng, 'cleaner')); say('   [bot] hired a cleaner'); return; }
  if (st.walls.length < 5 && st.money > 14000 && spot((x, z, r) => A.buildWall(sim, 'b_slab', x, z, r, 5, '#c8a57a'))) { say('   [bot] built a wall'); return; }
  if (!st.stats.routesSet && !st.setterQueue.length) A.queueReset(sim, st.walls[0].id);
}
void OBJECTS;
let nextBot = 90;
while (st.day < days && t < 90 * 60) {
  sim.update(0.1); t += 0.1;
  for (const m of st.messages) if (m.id > id) { id = m.id; beats.push(t); gaps.push(t - last); last = t; kinds[m.kind] = (kinds[m.kind] ?? 0) + 1; say(`${m.kind.padEnd(9)} ${m.title} | ${(m.body ?? '').slice(0, 110)}`); }
  if (st.dilemmas.length) { const d = st.dilemmas[0]; say(`DECISION  ${d.title} -> ${d.options[0].label}`); resolveDilemma(sim, d.id, 0); beats.push(t); gaps.push(t - last); last = t; }
  if (play && t > nextBot) { nextBot = t + 45; bot(); }
  for (const a of sim.agents) { if (a.kind === 'customer' && firstIn < 0) firstIn = t; if (a.climb && !seenClimb.has(a.climb)) { seenClimb.add(a.climb); c++; if (firstClimb < 0) firstClimb = t; } }
  if (st.stats.totalSends && firstTop < 0) firstTop = t;
  if (st.day !== lastDay) { const h = st.ledger.at(-1)!; if (loud) console.log(`== day ${lastDay + 1}: visitors ${h.visitors}, members ${h.members}, happiness ${h.satisfaction.toFixed(2)}, money ${Math.round(st.money)}, climbs ${c}`); c = 0; lastDay = st.day; }
}
gaps.sort((a, b) => a - b); const h = st.ledger.at(-1)!, inF = (m: number) => beats.filter((b) => b < m * 60).length;
console.log(`${scen} seed ${seed} ${play ? 'play ' : 'watch'}: visitor ${firstIn.toFixed(0)}s climb ${firstClimb.toFixed(0)}s top ${firstTop.toFixed(0)}s | news in 5/15 min ${inF(5)}/${inF(15)}, in all ${beats.length} over ${(t / 60).toFixed(0)} min | gap: middle ${gaps[gaps.length >> 1]?.toFixed(0)}s, longest ${gaps.at(-1)?.toFixed(0)}s | members ${h.members}, happiness ${h.satisfaction.toFixed(2)}, stars ${st.reputation.toFixed(2)}, money ${Math.round(st.money)}, steps left ${st.steps?.length ?? '-'}`);
