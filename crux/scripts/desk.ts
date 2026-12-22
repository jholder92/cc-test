// Level 1 as a player would build it: who queues, where the line goes, who gets a drink, a seat and a locker.
// npx tsx scripts/desk.ts [days] [seed] [desks] [receptionists] [benches] [scenario]
import { newGame, makeStaff } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { resolveDilemma, activeMembers } from '../src/sim/progress';
import * as A from '../src/sim/actions';
import { town, needScore } from '../src/sim/town';
import { zoneAt, objectsProviding } from '../src/sim/layout';
const [days, seed, desks, recs, benches] = [8, 7, 1, 1, 2].map((d, i) => +(process.argv[2 + i] ?? d)), scen = process.argv[7] ?? 'arch';
const { st } = newGame(scen, { seed }), sim = new Sim(st), TAG: Record<string, string> = { seat: 'change', locker: 'locker', toilet: 'toilet', water: 'water' };
st.money += 200000; // money isn't what is being tested
const put = (t: string) => { for (const r of [0, 1, 2, 3]) for (let z = 1; z < st.lot.h; z++) for (let x = 1; x < st.lot.w; x++) if (A.buildObject(sim, t, x, z, r).ok) return true; console.log('no room for', t); return false; };
for (let i = 1; i < desks; i++) put('desk'); for (let i = 1; i < recs; i++) A.hire(sim, makeStaff(st, sim.rng, 'reception'));
for (let i = st.objects.filter((o) => o.type === 'bench').length; i < benches; i++) put('bench'); for (const t of ['fountain', 'lockers', 'toilet']) if (!st.objects.some((o) => o.type === t)) put(t);
A.hire(sim, makeStaff(st, sim.rng, 'cleaner'));
let r = 0; while (st.walls.length < 4 && r++ < 4) for (let z = 1; z < st.lot.h; z++) for (let x = 1; x < st.lot.w; x++) if (st.walls.length < 4) A.buildWall(sim, 'b_slab', x, z, r % 4, 5, '#c8a57a');
const seen = new WeakMap<object, Set<string>>(), want: Record<string, { n: number; soon: number }> = {}, wait: { id: string; t: number }[] = []; let visits = 0, given = 0, maxQ = 0, out = 0, inq = 0, bad = 0, t = 0; const zones: Record<string, number> = {}, drank = new Set<string>(); let day = st.day, waitSum = 0;
const free = (tag: string) => objectsProviding(st, tag).some((o) => [0, 1, 2].some((i) => { const k = sim.reservations.get(sim.spotKey(o, i)); return i < 2 && (k === undefined || !sim.byId.has(k)); }));
const was = new Map<number, [number, number]>(), through: Record<string, number> = {}; let queueMax = 0, waits = 0, served = 0; const inQ = new Map<number, number>();
while (st.day < days) {
  sim.step(0.1); t++; if (st.dilemmas[0]) resolveDilemma(sim, st.dilemmas[0].id, 0);
  for (const a of sim.agents) { const v = (a.ai as any).visit; if (!v) continue; let s = seen.get(v); if (!s) { seen.set(v, (s = new Set())); visits++; }
    for (const c of v.craves ?? []) if (!s.has(c)) { s.add(c); (want[c] ??= { n: 0, soon: 0 }).n++; if (TAG[c]) wait.push({ id: c, t: t + 60 }); }
    if (v.thoughts.includes('Gave up waiting at reception.') && !s.has('gave')) { s.add('gave'); given++; } if (a.ai.task === 'Getting water') drank.add(a.id + ':' + st.day); }
  for (const a of sim.agents) { const b = was.get(a.id), v = sim.nav; if (b && !a.held) {
    // straight through a room wall or an outside wall?
    const [x0, z0] = v.cellOf(b[0], b[1]), [x1, z1] = v.cellOf(a.x, a.z), i = (x: number, z: number) => z * v.w + x; let hit = Math.abs(x1 - x0) > 1 || Math.abs(z1 - z0) > 1;
    if (!hit && x0 !== x1 && z0 === z1) hit = !!v.bx[i(Math.min(x0, x1), z0)]; if (!hit && z0 !== z1 && x0 === x1) hit = !!v.bz[i(x0, Math.min(z0, z1))];
    if (hit) { const k = `${a.ai.task}${a.ai.stepping ? ' (step)' : ''}`; through[k] = (through[k] ?? 0) + 1; } }
    was.set(a.id, [a.x, a.z]); }
  while (wait[0]?.t <= t) { const w = wait.shift()!; if (free(TAG[w.id])) want[w.id].soon++; }
  if (t % 10 === 0) for (const o of st.objects) { if (o.type !== 'desk') continue; const q = sim.desks.get(o.id)!.queue; maxQ = Math.max(maxQ, q.length);
    for (const id of q) { const a = sim.byId.get(id); if (!a) continue; inq++; const own = st.lot.owned[Math.floor(a.z / st.lot.plotSize) * Math.floor(st.lot.w / st.lot.plotSize) + Math.floor(a.x / st.lot.plotSize)]; const z = own ? zoneAt(st, a.x, a.z) : 'OUTSIDE'; zones[z] = (zones[z] ?? 0) + 1; if (!own) out++; if (z === 'toilets' || z === 'changing') bad++; } }
  if (st.day !== day) { const h = st.ledger.at(-1)!; waitSum += h.visitors; day = st.day; }
}
console.log(`${scen} seed ${seed} ${desks} desk ${recs} rec ${benches} bench: visits ${visits}, gave up queuing ${given} (${(100 * given / visits).toFixed(0)}%), longest line ${maxQ}, members ${activeMembers(st)}, happy ${st.ledger.slice(-3).map((h) => h.satisfaction.toFixed(2))}`);
console.log('  line stood in', JSON.stringify(zones), 'toilets/changing', bad, '| drank', drank.size, `(${(100 * drank.size / visits).toFixed(0)}%)`, '| wanted (free 6s later):', Object.entries(want).map(([k, v]) => `${k} ${v.n}${TAG[k] ? `(${v.soon})` : ''}`).join(', '));
console.log('  walked through walls:', JSON.stringify(through));
console.log('  themes', town(st).themes, Object.entries(town(st).needs).map(([k, n]) => k + ':' + needScore(n).toFixed(0)).join(' '), 'by day', st.ledger.map((h) => h.members).join(','));
