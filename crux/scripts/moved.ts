// Pick up furniture while people are using it. Nobody may be left sitting, serving, queuing or typing where it used to be.
//   npx tsx scripts/moved.ts [scenario] [seed] [move|sell]
import { newGame, makeStaff } from '../src/sim/create'; import { Sim } from '../src/sim/sim'; import * as A from '../src/sim/actions'; import { spotWorld } from '../src/sim/layout'; import { OBJ_BY_ID } from '../src/content/objects'; import { undo } from '../src/sim/undo';
const scen = process.argv[2] ?? 'sandbox', seed = +(process.argv[3] ?? 7), how = process.argv[4] ?? 'move', { st } = newGame(scen, { seed }), s = new Sim(st), T = Date.now(); let tried = 0, left = 0; const seen = new Map<string, number>(), types = new Set<string>();
st.money = 5e5; while (st.staff.filter((q) => q.role === 'reception').length < 2) A.hire(s, makeStaff(st, s.rng, 'reception'));
const go = (sec: number) => { for (let i = 0; i < sec * 20; i++) { s.step(1 / 20); st.dilemmas.length = 0; } };
while (Date.now() - T < 50000) {
  go(6); if (st.minute < 560 || st.minute > 1200) { go(20); continue; } st.money = 5e5;
  // somebody standing or sitting right on one of its places, not just walking by
  const used = st.objects.filter((o) => !types.has(o.type + ':' + (tried >> 5))).map((o) => ({ o, us: OBJ_BY_ID[o.type].spots.flatMap((_, i) => { const w = spotWorld(o, i); return s.agents.filter((a) => a.visible && a.anim !== 'walk' && !a.climb && Math.hypot(a.x - w.x, a.z - w.z) < 0.15); }) })).filter((q) => q.us.length);
  if (!used.length) continue; const { o, us } = used[s.rng.int(0, used.length - 1)], at = us.map((a) => ({ a, x: a.x, z: a.z, anim: a.anim, task: a.ai.task })); let ok = false;
  if (how === 'sell') ok = A.removeThing(s, o.id).ok; else for (let k = 0; k < 400 && !ok; k++) { const x = s.rng.int(1, st.lot.w - 2), z = s.rng.int(1, st.lot.h - 2); if (Math.hypot(x - o.x, z - o.z) > 4) ok = A.moveThing(s, o.id, x, z, s.rng.int(0, 3)).ok; }
  if (!ok) continue; tried++; types.add(o.type + ':' + (tried >> 5)); go(4);
  for (const q of at) if (s.byId.has(q.a.id) && q.a.anim === q.anim && Math.hypot(q.a.x - q.x, q.a.z - q.z) < 0.02 && !['idle', 'wait', 'phone', 'chat', 'instruct'].includes(q.anim)) { left++; const k = `${o.type} ${q.a.kind} ${q.anim} "${q.task}"`; seen.set(k, (seen.get(k) ?? 0) + 1); }
  if (how === 'sell') undo(s);
}
console.log(scen, how, 'tried', tried, 'on', new Set([...types].map((t) => t.split(':')[0])).size, 'kinds; left behind', left); for (const [k, n] of [...seen].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log('  ', n, k); console.log(left ? 'look at this' : 'all fine');
