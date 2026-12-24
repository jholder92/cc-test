// A player who presses everything at random, as fast as they can, while the gym is open: building on top of
// people, selling what they're using, undoing, saving and loading mid-climb. Then checks nothing broke.
//   npx tsx scripts/monkey.ts [scenario] [seed] [seconds]
import { newGame, applicants } from '../src/sim/create';
import { Sim } from '../src/sim/sim';
import * as A from '../src/sim/actions';
import * as G from '../src/sim/growth';
import { COURSES, IMPROVEMENTS } from '../src/content/growth';
import { acceptContract, resolveDilemma } from '../src/sim/progress';
import { copyGame } from '../src/sim/save';
import { undo, canUndo } from '../src/sim/undo';
import { isOwned, objWorldRect, sharedMat, wallWorldRect, canPlaceObject, canPlaceWall } from '../src/sim/layout';
import { OBJECTS, OBJ_BY_ID } from '../src/content/objects';
import { WALL_TYPES, WALL_BY_ID } from '../src/content/walls';
import { EVENT_TYPES as EVENTS, CLASS_TYPES } from '../src/content/progression';
import { answerChallenge, buyPerk, buyPrize, meetRival, replyTo, toggleRule, town } from '../src/sim/town';
import { dropSponsor, signSponsor, sponsors, turnDown } from '../src/sim/sponsors';
import { canLift, lift, putDown, shout } from '../src/sim/play';
import { DISASTERS, setOff } from '../src/sim/disasters';
import { choose } from '../src/sim/crisis';
import { RNG } from '../src/util/math';

const scen = process.argv[2] ?? 'hackney', seed = +(process.argv[3] ?? 1), secs = +(process.argv[4] ?? 50);
const rng = new RNG(seed * 31 + 7), t0 = Date.now(), faults = new Map<string, [number, string]>(), did: Record<string, number> = {};
let sim = new Sim(newGame(scen, { seed, sandbox: { infiniteMoney: false, allUnlocked: seed % 2 === 0, difficulty: 1 } }).st), last = '';
const fault = (k: string, more = '') => { const f = faults.get(k); if (f) f[0]++; else faults.set(k, [1, `day ${sim.st.day} ${Math.round(sim.st.minute)} after ${last}: ${more}`]); };
const ce = console.error; console.error = (...a) => fault('console.error: ' + a.map((x) => (x instanceof Error ? x.stack : String(x))).join(' ').slice(0, 400)); void ce;

const cell = () => { const l = sim.st.lot; for (let i = 0; i < 40; i++) { const x = rng.int(0, l.w - 1), z = rng.int(0, l.h - 1); if (isOwned(sim.st, x, z)) return [x, z] as const; } return [2, 2] as const; };
const thing = () => { const all = [...sim.st.objects, ...sim.st.walls]; return all.length ? rng.pick(all) : null; };
const ACTS: Record<string, () => unknown> = {
  build: () => { const t = rng.pick(OBJECTS).id; for (let i = 0; i < 30; i++) { const [x, z] = cell(), r = rng.int(0, 3); if (canPlaceObject(sim.st, t, x, z, r).ok) return A.buildObject(sim, t, x, z, r); } },
  wall: () => { const d = rng.pick(WALL_TYPES), w = rng.int(d.minW, d.maxW); for (let i = 0; i < 40; i++) { const [x, z] = cell(), r = rng.int(0, 3); if (canPlaceWall(sim.st, d.id, x, z, r, w).ok) return A.buildWall(sim, d.id, x, z, r, w, '#8b9096'); } },
  move: () => { const t = thing(); if (!t) return; const [x, z] = cell(); return A.moveThing(sim, t.id, x, z, rng.int(0, 3)); },
  nudge: () => { const t = thing(); if (t) return A.moveThing(sim, t.id, t.x + rng.int(-1, 1), t.z + rng.int(-1, 1), t.rot); },
  sell: () => { const t = thing(); if (t && sim.st.objects.length > 8) return A.removeThing(sim, t.id); },
  resize: () => { const w = sim.st.walls.length ? rng.pick(sim.st.walls) : null; if (w) return A.resizeWall(sim, w.id, w.width + rng.int(-2, 2)); },
  undo: () => { if (canUndo(sim)) return undo(sim); },
  zone: () => { const [x, z] = cell(); return A.paintZone(sim, rng.pick(['none', 'cafe', 'toilets', 'changing', 'kids', 'retail', 'staff', 'lobby', 'reception', 'spa'] as never[]), x, z, x + rng.int(0, 5), z + rng.int(0, 5)); },
  partition: () => { const [x, z] = cell(); return A.cyclePartition(sim, x, z, rng.int(0, 1) as 0 | 1, rng.pick(['wall', 'door', 'window', 'remove'] as const)); },
  plot: () => { const L = sim.st.lot, pw = Math.floor(L.w / L.plotSize), n = rng.int(0, L.owned.length - 1); return A.buyPlot(sim, n % pw, Math.floor(n / pw)); },
  hire: () => { if (sim.st.staff.length < 22) return A.hire(sim, applicants(sim.st, rng.pick(['reception', 'setter', 'cleaner', 'maintenance', 'instructor', 'cafe', 'retail', 'coach', 'manager'] as const), 1, rng.int(0, 1e6))[0]); },
  fire: () => { if (sim.st.staff.length > 2) return A.fire(sim, rng.pick(sim.st.staff).id); },
  salary: () => { if (sim.st.staff.length) return A.setSalary(sim, rng.pick(sim.st.staff).id, rng.range(40, 300)); },
  train: () => { if (sim.st.staff.length) return A.trainStaff(sim, rng.pick(sim.st.staff).id); },
  shift: () => { if (sim.st.staff.length) return A.setShift(sim, rng.pick(sim.st.staff).id, rng.pick(['all', 'early', 'late'] as never[])); },
  reset: () => { if (sim.st.walls.length) return A.queueReset(sim, rng.pick(sim.st.walls).id); },
  unreset: () => { if (sim.st.setterQueue.length) return A.cancelReset(sim, sim.st.setterQueue[0]); },
  price: () => { const k = rng.pick(Object.keys(sim.st.prices)) as keyof typeof sim.st.prices; return A.setPrice(sim, k, rng.range(0, 90)); },
  market: () => A.setMarketing(sim, rng.range(0, 600)), campaign: () => A.runCampaign(sim), loan: () => A.takeLoan(sim, rng.range(100, 9000)), repay: () => A.repayLoan(sim, rng.range(100, 9000)),
  klass: () => A.addClass(sim, rng.pick(CLASS_TYPES).id, rng.int(0, 6), rng.int(8, 20)), unklass: () => { if (sim.st.classes.length) return A.removeClass(sim, rng.pick(sim.st.classes).id); },
  event: () => A.bookEvent(sim, rng.pick(EVENTS).id, rng.int(1, 3), 18), inspect: () => G.bookInspection(sim), course: () => { const c = rng.pick(COURSES), w = G.candidates(sim.st, c)[0]; if (w) return G.sendOnCourse(sim, c.id, w.id); }, improve: () => G.buyImprovement(sim, rng.pick(IMPROVEMENTS).id), roof: () => G.raiseRoof(sim),
  shoes: () => { const r = sim.st.objects.find((o) => o.type === 'shoe_rack'); if (r) return A.buyShoes(sim, r.id, rng.int(1, 8)); }, shelf: () => { const r = sim.st.objects.filter((o) => OBJ_BY_ID[o.type].sells); if (r.length) return A.restockShelf(sim, rng.pick(r).id); },
  contract: () => { const c = sim.st.contracts.find((q) => q.status === 'offer'); if (c) return acceptContract(sim, c.id); }, answer: () => { const q = sim.st.dilemmas[0]; if (q) return resolveDilemma(sim, q.id, rng.int(0, q.options.length - 1)); }, challenge: () => answerChallenge(sim, rng.chance(0.7)),
  rule: () => toggleRule(sim, rng.pick(['quiet', 'nochalk', 'liquid', 'barefoot', 'kids'])), reply: () => { const p = town(sim.st).posts?.[0]; if (p) return replyTo(sim, p.id); }, prize: () => buyPrize(sim, 'gold_hold'), perk: () => buyPerk(sim, 'pizza'), rival: () => { const r = town(sim.st).rivals[0]; if (r) return meetRival(sim, r.id); },
  sponsor: () => { const o = sponsors(sim.st).offers[0]; if (o) return rng.chance(0.6) ? signSponsor(sim, o.brand) : turnDown(sim, o.brand); }, unsponsor: () => { const d = sponsors(sim.st).deals[0]; if (d) return dropSponsor(sim, d.brand); },
  lift: () => { if (!sim.agents.length) return; const a = rng.pick(sim.agents); if (canLift(sim, a)) return; lift(sim, a); for (let i = 0; i < 8; i++) sim.step(0.05); const [x, z] = cell(); return putDown(sim, a, x + 0.5, z + 0.5); },
  disaster: () => setOff(sim, rng.pick(DISASTERS).id), crisis: () => { if (sim.crisis) return choose(sim, rng.int(0, sim.crisis.choices.length - 1)); },
  shout: () => { if (sim.agents.length) return shout(sim, rng.pick(sim.agents)); },
  reload: () => { const st = sim.st, was = [st.money, st.people.length, st.walls.length, st.objects.length, st.staff.length].join(); const st2 = copyGame(st), now = [st2.money, st2.people.length, st2.walls.length, st2.objects.length, st2.staff.length].join(); if (was !== now) fault('save changed something', was + ' > ' + now); sim = new Sim(st2); watch.clear(); },
};
const RARE = new Set(['disaster', 'fire', 'reload', 'sell', 'plot', 'inspect', 'roof', 'loan']);

const watch = new Map<number, { x: number; z: number; t: number; why: string }>();
let clock = 0;
function finite(o: unknown, path: string, depth = 0) {
  if (typeof o === 'number') { if (!Number.isFinite(o) && !/until|budget/i.test(path)) fault('not a number: ' + path.replace(/\d+/g, '#'), path.includes('staff') ? JSON.stringify(sim.st.staff[+/staff\.(\d+)/.exec(path)![1]]).slice(0, 300) : ''); }
  else if (o && typeof o === 'object' && depth < 5) for (const [k, v] of Object.entries(o)) if (!k.startsWith('_') && k !== 'holds' && k !== 'beta') finite(v, path + '.' + k, depth + 1);
}
const corner = (a: string, b: string) => { const f = (n: string) => sim.st.walls.find((w) => w.type + w.id === n), p = f(a), q = f(b); return !!p && !!q && !!sharedMat(p, q); };
function check() {
  const st = sim.st; finite(st, 'st');
  // two things in one place
  const occ = new Map<string, string>();
  for (const [t, r] of [...st.objects.map((o) => [o.type + o.id, objWorldRect(o, OBJ_BY_ID[o.type])] as const), ...st.walls.map((w) => [w.type + w.id, wallWorldRect(w)] as const)])
    for (let z = r.z0; z < r.z1; z++) for (let x = r.x0; x < r.x1; x++) { const k = x + ',' + z, o = occ.get(k); if (o && o !== t && !corner(o, t as string)) { fault('overlap', `${o} and ${t} at ${k}`); } occ.set(k, t as string); if (!isOwned(st, x, z)) fault('off the plot', t as string); }
  const spots = new Map<string, number>();
  for (const [k, v] of sim.reservations) { if (!sim.byId.get(v)) fault('spot kept by nobody', k.replace(/\d+/g, '#')); if (spots.has(k)) fault('spot kept twice', k); spots.set(k, v); const id = /^o(\d+):/.exec(k)?.[1]; if (id && !st.objects.some((o) => o.id === +id)) fault('spot kept on something sold', k.replace(/\d+/g, '#')); }
  for (const a of sim.agents) {
    if (![a.x, a.y, a.z, a.yaw].every(Number.isFinite)) fault('agent lost', a.anim);
    if (a.climb && !st.walls.some((w) => w.id === a.climb!.wallId)) fault('climbing a wall that has gone', a.anim);
    if (!a.climb && a.visible && a.y > 1.6 && !st.objects.some((o) => o.type === 'slide' && Math.hypot(o.x - a.x, o.z - a.z) < 9) && !/Whee|slackline/.test((a.ai as any).task ?? '') && !/climb|slide|dangle/.test(a.anim)) fault('left hanging in the air', `${a.anim} y ${a.y.toFixed(1)} ${a.activity ?? ""} ${a.x.toFixed(1)},${a.z.toFixed(1)} walls ${JSON.stringify(st.walls.map((w) => [w.type, w.x, w.z, w.rot]))}`);
    if (a.x < -30 || a.z < -30 || a.x > st.lot.w + 30 || a.z > st.lot.h + 30) fault('wandered off', `${a.x | 0},${a.z | 0}`);
  }
}
function stuckCheck(dt: number) {
  clock += dt;
  for (const a of sim.agents) {
    if (!a.visible || a.climb || /Whee|slackline/.test((a.ai as any).task ?? '') || a.anim !== 'idle' && a.anim !== 'walk') { watch.delete(a.id); continue; }
    const q = sim.nav.clearOf(a.x, a.z, 0.12), inside = Math.hypot(q[0] - a.x, q[1] - a.z) > 0.1; if (!inside || (a.ai as any).stepping) { watch.delete(a.id); continue; }
    const w = watch.get(a.id); if (!w) watch.set(a.id, { x: a.x, z: a.z, t: clock, why: last }); else if (clock - w.t > 6) { fault('stood inside something', `${a.kind} ${a.anim} ${(a.ai as any).task} at ${a.x.toFixed(2)},${a.z.toFixed(2)} since ${w.why}, by ${sim.st.objects.filter((o) => { const r = objWorldRect(o, OBJ_BY_ID[o.type]); return a.x > r.x0 - 0.3 && a.x < r.x1 + 0.3 && a.z > r.z0 - 0.3 && a.z < r.z1 + 0.3; }).map((o) => o.type)} ${sim.st.partitions.filter((p) => Math.hypot(p.x + 0.5 - a.x, p.z + 0.5 - a.z) < 1.2).map((p) => JSON.stringify(p))} speed ${a.speed.toFixed(2)} path ${a.path.slice(a.pathIdx, a.pathIdx + 4).map((q) => q.toFixed(1))} walkable ${sim.nav.walkableW(a.x, a.z)} noProg ${(a.ai as any).noProgress} goal ${JSON.stringify((a.ai as any).goal)} solids ${JSON.stringify((sim.nav as any).solids.filter((s: number[]) => a.x > s[0] - 0.13 && a.x < s[2] + 0.13 && a.z > s[1] - 0.13 && a.z < s[3] + 0.13))} entr ${JSON.stringify(sim.st.lot.entrance)}`); w.t = 1e9; }
  }
}
sim.st.money = 200000; let n = 0;
while (Date.now() - t0 < secs * 1000) {
  const names = Object.keys(ACTS), k = rng.pick(names); if (RARE.has(k) && rng.chance(0.7)) continue;
  const at = Date.now(); last = k; if (process.env.SAY) process.stderr.write(k + ' '); try { const r = ACTS[k]() as { ok?: boolean } | undefined; if (r && (r as any).ok !== false) did[k] = (did[k] ?? 0) + 1; } catch (e) { fault('threw in ' + k + ': ' + (e as Error).stack!.split('\n').slice(0, 4).join(' ')); }
  const steps = rng.int(2, 60); try { for (let i = 0; i < steps; i++) sim.step(0.1); } catch (e) { fault('threw while running: ' + (e as Error).stack!.split('\n').slice(0, 5).join(' ')); for (let i = 0; i < 5; i++) try { sim.step(0.1); } catch { /* again */ } }
  { const ms = Date.now() - at; if (ms > 1500) fault('slow: ' + k, ms + ' ms for ' + steps + ' steps'); }
  if (sim.st.money < 20000) sim.st.money = 200000; stuckCheck(steps * 0.1); if (++n % 12 === 0) check();
}
console.log(scen, seed, 'day', sim.st.day, 'presses', n, 'people', sim.agents.length, JSON.stringify(did));
for (const [k, [c, w]] of [...faults].sort((a, b) => b[1][0] - a[1][0])) console.log(`  ${c}x ${k}\n      first ${w}`);
console.log(faults.size ? 'look at this' : 'all fine'); process.exit(faults.size ? 1 : 0);
