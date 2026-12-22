// Several routes to a strip: checks the setting on every wall type, and that people share the wall properly.
// npx tsx scripts/strips.ts [scenario] [days]
import { WALL_TYPES, HOLD_COLORS } from '../src/content/walls';
import { newGame } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import { setWall, wallLanes, linesPer } from '../src/sim/setting';
import { holdRoom, stripOf } from '../src/climbing/routes';
import { RNG } from '../src/util/math';
import { bandOf } from '../src/climbing/grades';
let bad = 0; const { st } = newGame('sandbox', { seed: 5 }); st.nextId += 5000;
console.log('wall             lines strips  holds/m2  overlapping%  worst cm  start gap');
for (const def of WALL_TYPES) {
  let holds = 0, over = 0, worst = 0, area = 0, n = 0, same = 0, start = 9;
  for (let k = 0; k < 6; k++) {
    const w: any = { id: 7000 + k, type: def.id, x: 0, z: 0, rot: 0, width: def.defW, color: '#fff', routes: [], condition: 1, safety: 1, usesToday: 0 };
    setWall(st, w, null, new RNG(k * 91 + 3)); area += def.defW * def.profile.reduce((a, q) => a + q.len, 0); n = wallLanes(w).length;
    if (w.routes.length !== n * linesPer(def)) { bad++; console.log('wrong number of routes', def.id, w.routes.length); }
    if (linesPer(def) < 2) continue;
    for (const r of w.routes) {
      const mates = w.routes.filter((q: any) => stripOf(q) === stripOf(r) && q !== r); same += mates.filter((q: any) => q.color === r.color).length;
      for (const h of r.holds) if (!h.volume) { holds++; let g = 9; for (const q of w.routes) if (q !== r) for (const o of q.holds) if (!o.volume) g = Math.min(g, Math.hypot(o.u - h.u, o.s - h.s) - (holdRoom(o) + holdRoom(h)) * 0.92); if (g < 0) { over++; worst = Math.max(worst, -g); } }
      for (const q of mates) start = Math.min(start, Math.hypot(q.holds[q.startContacts[0]].u - r.holds[r.startContacts[0]].u, q.holds[q.startContacts[0]].s - r.holds[r.startContacts[0]].s));
    }
  }
  if (same) { bad++; console.log('same colour twice on a strip', def.id, same); }
  if (over / Math.max(1, holds) > 0.03 || worst > 0.09) { bad++; }
  console.log(def.id.padEnd(16), String(linesPer(def)).padStart(4), String(n).padStart(6), (holds / area).toFixed(1).padStart(9), ((100 * over) / Math.max(1, holds)).toFixed(1).padStart(12), (worst * 100).toFixed(1).padStart(10), start < 9 ? start.toFixed(2).padStart(9) : '');
}
const g = new Sim(newGame(process.argv[2] ?? 'local', { seed: 3 }).st), days = +(process.argv[3] ?? 2); let clash = 0, two = 0; const by: Record<string, number> = {}, seen = new Set<any>(), used = new Set<number>(), lines = new Set<number>();
while (g.st.day < days) {
  g.step(0.125); g.st.dilemmas.length = 0; const on = new Map<number, number>();
  for (const a of g.agents) if (a.climb) { const q = g.routeById(a.climb.routeId); if (!q) continue; const k = stripOf(q.r); if (on.has(k)) clash++; on.set(k, a.id); used.add(q.r.id); if (!seen.has(a.climb)) { seen.add(a.climb); by[q.w.type] = (by[q.w.type] ?? 0) + 1; } }
}
const all = g.st.walls.flatMap((w) => w.routes), bands: Record<string, number> = {}; for (const r of all) bands[bandOf(r.grade)] = (bands[bandOf(r.grade)] ?? 0) + 1; void lines; void two; void HOLD_COLORS;
if (clash) bad++;
console.log('two people on one strip:', clash, ' climbs by wall', by, ' routes climbed', used.size, 'of', all.length, bands);
console.log(bad ? bad + ' to look at' : 'all fine');
