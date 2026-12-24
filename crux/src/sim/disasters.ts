// The things that go wrong in a big way: one at a time, and not often. The T. rex has its own file; the
// rest are here. Each is a script that moves the numbers along, and both looks draw what's in `sim.trouble`.
import type { Agent } from './agentTypes';
import type { AgentAI, Gen, Sim } from './sim';
import type { ClimbWall } from './types';
import { DAY_CLOSE, DAY_OPEN } from './types';
import { NEWS } from '../content/brands';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID, type HoldShape } from '../content/walls';
import { boardLayout } from '../climbing/boards';
import { isSpecial } from '../climbing/special';
import { wallBase, wallFrame, wallNormal, wallPoint, wallUp } from '../climbing/wallFrame';
import { V3, angleDiff, clamp, damp, smooth } from '../util/math';
import { elbowRoom, faceTo, finishVisit, roomAt, sat, setAnim, thought, wait, walkTo, type G } from './behaviours';
import { Standoff, ask, callOut, percent, round50, settle, type DisasterId } from './crisis';
import { makePerson } from './create';
import { newVisit } from './daily';
import { entrancePoints, isOwned, objWorldRect } from './layout';
import { NAV_RES } from './nav';
import { fright, march, rexReady, sendRex, startled, tasty, type Menace } from './rex';
import { PAVE, plotOf } from './site';
import { sponsoredBy } from './sponsors';
import { setWall, settingCost, wallLanes } from './setting';
import { announce, giveClips, post, town } from './town';
import type { GameState } from './types';

export const CAMPAIGN = NEWS.campaign, CLEANERS = 'Sole Survivors';
export type FxKind = 'chalk' | 'orange' | 'land' | 'smash' | 'mist';
export interface Puff { n: number; kind: FxKind; x: number; y: number; z: number; /** which way it's going */ dx: number; dz: number; /** bits that fly out of it, as hold colours */ cols?: number[] }
/** A hold with somewhere to be. */
export interface Runner {
  x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number; sp: number;
  /** still on the wall, on its way down, getting its breath back, off, gone */
  at: 'wall' | 'drop' | 'land' | 'run' | 'gone'; t: number; wait: number; gait: number;
  shape: HoldShape; size: number; /** a hold colour, or one below nought for a training board's own */ hue: number;
  /** how it sat on the wall: along it, up it and out from it */
  r: V3; u: V3; n: V3; seed: number; way: number;
}
export interface Twister { x: number; z: number; yaw: number; v: number; h: number; /** 0 before it forms and after it's gone */ power: number; spin: number; /** what's going round in it */ bits: { hue: number; shape: HoldShape; a: number; y: number; r: number }[] }
export interface Cloud { x: number; z: number; y: number; k: number; to: number; seed: number }
/** Everything about the one that's on. Nothing here is saved. */
export interface Trouble {
  id: Exclude<DisasterId, 'rex'>; t: number; gens: Gen[]; over: boolean; note: string;
  /** something people run from */ menace: Menace | null;
  /** walls nobody can climb for now */ shut: Set<number>;
  runners: Runner[]; twister: Twister | null; clouds: Cloud[]; crew: number[];
  fx: Puff[]; fxN: number; done: boolean;
  /** where to look */ x: number; z: number;
}
const puff = (T: Trouble, kind: FxKind, x: number, y: number, z: number, dx = 0, dz = 0, cols?: number[]) => { T.fx.push({ n: ++T.fxN, kind, x, y, z, dx, dz, cols }); if (T.fx.length > 40) T.fx.shift(); };
function begin(sim: Sim, id: Trouble['id'], note: string, x: number, z: number, run: (T: Trouble) => Gen): Trouble {
  const T: Trouble = (sim.trouble = { id, t: 0, gens: [], over: false, note, menace: null, shut: new Set(), runners: [], twister: null, clouds: [], crew: [], fx: [], fxN: 0, done: false, x, z }); T.gens.push(run(T)); return T;
}

// ---------------------------------------------------------------- which one, and when
interface Def { id: DisasterId; name: string; button: string; /** why it can't happen here, however long you wait */ cannot: (sim: Sim) => string | null; /** and why not just now */ busy?: (sim: Sim) => string | null; start: (sim: Sim) => boolean }
const eventOn = (sim: Sim) => (sim.events.some((e) => !e.done) ? 'Wait until the event is over' : null);
export const DISASTERS: Def[] = [
  { id: 'rex', name: 'T. rex attack', button: 'T. rex attack', cannot: (s) => (s.st.walls.some((w) => tasty(s, w)) ? null : 'There’s nothing here to bite'), start: (s) => sendRex(s) },
  { id: 'oil', name: `${CAMPAIGN} protest`, button: `${CAMPAIGN} protest`, cannot: (s) => (!s.st.walls.length ? 'There are no holds to protest about' : town(s.st).plant !== undefined ? 'Your holds are already plant-based' : null), busy: eventOn, start: startOil },
  { id: 'holds', name: 'The Great Hold Migration', button: 'Great Hold Migration', cannot: (s) => (movers(s).length ? null : 'There are no holds to run away'), busy: eventOn, start: startHolds },
  { id: 'nado', name: 'Chalknado', button: 'Chalknado', cannot: (s) => (s.st.walls.length && s.st.objects.length > 2 ? null : 'There’s not enough here to blow about'), busy: eventOn, start: startNado },
  { id: 'stink', name: 'Shoe Stink Epidemic', button: 'Shoe Stink Epidemic', cannot: (s) => (s.st.objects.length ? null : 'There’s nothing here to smell'), start: (s) => startStink(s) },
];
export const DISASTER = Object.fromEntries(DISASTERS.map((d) => [d.id, d])) as Record<DisasterId, Def>;
/** What's going on, if anything is. */
export const disasterOn = (sim: Sim): DisasterId | null => (sim.rex ? 'rex' : sim.trouble?.id ?? null);
/** Why this one can't be set off now, if it can't. */
export function notNow(sim: Sim, id: DisasterId): string | null {
  const on = disasterOn(sim); if (on) return on === id ? 'It’s happening now' : 'One disaster at a time';
  return DISASTER[id].cannot(sim) ?? rexReady(sim) ?? DISASTER[id].busy?.(sim) ?? null;
}
export function setOff(sim: Sim, id: DisasterId): boolean {
  if (notNow(sim, id)) return false; settle(sim); if (!DISASTER[id].start(sim)) return false; const f = sim.st.flags;
  f.disPrev = f.disKind ?? -1; f.disKind = DISASTERS.findIndex((d) => d.id === id); f.disLast = sim.st.day; sim.count('disasters'); return true;
}
/** Is today the day? Not in the first couple of weeks, never twice in three weeks, and not the same one again until there have been two others. */
export function planDisaster(sim: Sim) {
  const st = sim.st, f = st.flags; mend(sim); f.disMin = 0; if (f.stink) return;
  const last = Math.max(f.disLast ?? -99, f.rexLast ?? -99); if (st.day < 12 || st.day - last < 20) return;
  if (st.events.some((e) => e.day === st.day && (e.status === 'booked' || e.status === 'running')) || town(st).challenge?.day === st.day || !sim.rng.chance(0.06)) return;
  const can = DISASTERS.map((d, i) => ({ d, i })).filter(({ d, i }) => i !== (f.disKind ?? -1) && i !== (f.disPrev ?? -1) && !d.cannot(sim) && (d.id !== 'oil' || (st.walls.length > 2 && !sponsoredBy(st, 'pantagonia')))); if (!can.length) return;
  f.disNext = sim.rng.pick(can).i; f.disMin = Math.round(sim.rng.range(10.5 * 60, 16.5 * 60));
}
export function disasterTick(sim: Sim) {
  const st = sim.st, f = st.flags; if (f.stink && !disasterOn(sim) && st.minute > DAY_OPEN + 20 && st.minute < DAY_CLOSE - 90) { startStink(sim, f.stink); return; }
  if (!f.disMin || st.minute < f.disMin || disasterOn(sim)) return; if (st.minute > 18 * 60) { f.disMin = 0; return; }
  const d = DISASTERS[f.disNext ?? 0]; if (sim.agents.filter((a) => a.kind === 'customer' && a.visible).length < 5 || sim.st.dilemmas.length || notNow(sim, d.id)) return; f.disMin = 0; setOff(sim, d.id);
}
export function stepTrouble(sim: Sim, dt: number) {
  const T = sim.trouble; if (!T) return; T.t += dt;
  for (const g of [...T.gens]) { let over = true; try { over = !!g.next().done; } catch (e) { console.error(T.id, e); T.over = true; } if (over) T.gens.splice(T.gens.indexOf(g), 1); }
  const m = T.menace; if (m?.alarm) for (const a of sim.agents) { const ai = a.ai as AgentAI; if (!ai.fright && !a.led && startled(sim, a) && Math.hypot(a.x - m.x, a.z - m.z) < 13) ai.fright = fright(sim, a, m); }
  if (T.over) { sim.trouble = null; if (sim.crisis && sim.crisis.id === T.id && !T.done) settle(sim); }
}
/** Does the day have to wait for it? */
export const holdsTheDay = (sim: Sim) => !!sim.rex || (!!sim.trouble && sim.trouble.id !== 'stink');

// ---------------------------------------------------------------- putting it right afterwards
const broken = (st: GameState) => st.walls.filter((w) => w.routes.some((r) => r.broken));
const newHolds = (st: GameState, walls: ClimbWall[]) => walls.reduce((n, w) => n + settingCost(st, wallLanes(w).length), 0);
/** Somebody has been paid to have it all done by the morning. */
function mend(sim: Sim) {
  const st = sim.st; if (!st.flags.mend) return; st.flags.mend = 0; const walls = broken(st); let n = 0;
  for (const w of walls) { setWall(st, w, st.staff.find((s) => s.role === 'setter') ?? null, sim.rng, st.day); w.closedUntil = undefined; } st.setterQueue = st.setterQueue.filter((id) => !walls.some((w) => w.id === id));
  for (const o of st.objects) if (o.broken) { o.broken = false; o.condition = Math.max(o.condition, 0.85); n++; }
  sim.routeVersion++; if (walls.length || n) sim.notify('good', 'Everything is back where it should be', [walls.length ? `${walls.length} ${walls.length === 1 ? 'wall has' : 'walls have'} brand new routes` : '', n ? `${n} ${n === 1 ? 'thing has' : 'things have'} been mended` : ''].filter(Boolean).join(' and ') + '.');
}
/** Queue the lot with your own setters. */
function queueAll(sim: Sim, walls: ClimbWall[]) {
  const st = sim.st; for (const w of walls) { if (st.setterQueue.includes(w.id) || !st.walls.includes(w)) continue; const c = settingCost(st, wallLanes(w).length); sim.expense('Holds & setting', c); st.setterQueue.push(w.id); w.resetPaid = c; }
}

// ---------------------------------------------------------------- people, coming and going
function bring(sim: Sim, x: number, z: number, carry: Agent['carry'], life: (a: Agent) => Gen) {
  const p = makePerson(sim.st, sim.rng, 'casual', { groupId: -7 }); sim.persons.set(p.id, p);
  const a = sim.spawnCustomer(p, newVisit(sim, p, sim.st.minute, { event: 'crew', budget: 0 })); a.x = x; a.z = z; a.carry = carry; a.chalk = false; a.led = true; (a.ai as AgentAI).vip = true; a.ai.gen = life(a); return a;
}
function* goHome(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI, e = entrancePoints(sim.st), p = plotOf(sim.st); ai.task = 'Leaving'; a.look = null; a.led = false; const s = sim.rng.range(-0.5, 0.5);
  yield* walkTo(sim, a, e.inside.x + s, e.inside.z, 60, 1.1); yield* walkTo(sim, a, e.outside.x + s, e.outside.z, 30, 0.6);
  yield* march(sim, a, [[p.gate + s, p.z1 - 1], [p.gate + s, p.z1 + PAVE - 1], [p.gate - 14, p.z1 + PAVE - 1 + s]], 1.7); finishVisit(sim, a, ai.person!, ai.visit!);
}
/** In a line down the pavement and up the path. */
const queueUp = (sim: Sim, i: number) => { const p = plotOf(sim.st); return { x: p.gate + 4 + i * 1.15, z: p.z1 + PAVE - 1 + (i % 2 ? 0.4 : -0.4) }; };
function* comeIn(sim: Sim, a: Agent, i: number, v = 1.7): G {
  const p = plotOf(sim.st), e = entrancePoints(sim.st), s = i % 2 ? 0.45 : -0.45; yield* march(sim, a, [[p.gate + 0.4 + s, p.z1 + PAVE - 1 + s * 0.5], [p.gate + s, p.z1 - 1], [e.door.x + s, e.door.z + 4], [e.door.x + s * 0.6, e.door.z + 0.8], [e.door.x + s * 0.8, e.door.z - 1.4]], v); a.led = false;
}
/** Everyone who's free stops to look. What they were doing is put on hold. */
function* gawp(sim: Sim, a: Agent, T: Trouble): Gen {
  const { anim, animVar, yaw, look, carry, speed } = a, rng = sim.rng, pose = rng.pick(['phone', 'phone', 'cheer', 'idle', 'cower'] as const), path = a.path, at = a.pathIdx, ai = a.ai as AgentAI, task = ai.task, sat = /sit/i.test(anim); a.path = []; a.speed = 0; if (carry !== 'none') a.carry = 'none';
  setAnim(a, 'idle'); yield* wait(sim, rng.range(0.1, 1.6)); a.bubble = rng.pick(['question', 'alert', 'happy']); a.bubbleT = 2.2; ai.task = 'Watching the holds leave'; let q: Runner | undefined;
  for (let t = 0, n = rng.range(8, 20); t < n && sim.trouble === T && !T.done && (sat || sim.nav.walkableW(a.x, a.z)); t += sim.dt) { if (!q || q.at === 'gone' || Math.floor(t * 0.7) !== Math.floor((t - sim.dt) * 0.7)) { let d = 1e9; for (let k = 0; k < 24; k++) { const o = T.runners[rng.int(0, T.runners.length - 1)]; if (!o || o.at === 'gone' || o.at === 'wall') continue; const e = Math.hypot(o.x - a.x, o.z - a.z); if (e < d) { d = e; q = o; } } } if (q) { faceTo(a, q.x, q.z); a.look = { x: q.x, y: q.y, z: q.z }; } setAnim(a, pose); yield; }
  a.look = look; a.yaw = yaw; a.carry = carry; a.path = path; a.pathIdx = at; a.speed = speed; ai.task = task; setAnim(a, anim, animVar);
}

// ---------------------------------------------------------------- Just Halt Oil
export const plantCost = (st: GameState) => round50(900 + st.walls.reduce((n, w) => n + wallLanes(w).length, 0) * 42);
const open = (sim: Sim, x: number, z: number, flat = true) => isOwned(sim.st, x, z) && [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([a, b]) => sim.nav.walkableW(x + a, z + b)) && (!flat || sim.nav.heightAt(x, z) < 0.1);
/** Loose rows just inside the door, to one side so people can still get in. */
function pitch(sim: Sim, n: number) {
  const ep = entrancePoints(sim.st), ix = -ep.normal.x, iz = -ep.normal.z, sx = -iz, sz = ix, out: { x: number; z: number }[] = [];
  const cell = (x: number, z: number) => { const [a, b] = sim.nav.cellOf(x, z); return sim.nav.idx(a, b); }, home = cell(ep.inside.x, ep.inside.z); let best = out;
  for (const out0 of [1.6, 3, 4.5]) for (const deep of [1.5, 3, 4.5, 6.5]) for (const side of [1, -1]) {
    const got: { x: number; z: number }[] = []; for (let row = 0; row < 3 && got.length < n; row++) for (let i = 0; i < 4 && got.length < n; i++) { const u = side * (out0 + i * 1.05 + (row % 2) * 0.45), v = deep + row * 0.95, x = ep.inside.x + sx * u + ix * v, z = ep.inside.z + sz * u + iz * v; if (open(sim, x, z) && sim.nav.lineClear(home, cell(x, z))) got.push({ x, z }); }
    if (got.length > best.length) best = got; if (best.length >= n) return best;
  }
  return best;
}
/** Where to sit so that nobody can climb this one. */
function sitSpots(sim: Sim, w: ClimbWall, n: number) {
  const f = wallFrame(w), out: { x: number; z: number; w: ClimbWall }[] = [], v = new V3();
  for (const far of [0.7, 1.2, 1.8, 2.4]) for (let i = 0; i < n && out.length < n; i++) { wallBase(f, w.width * ((i + 0.5) / n), v, f.pl.d - f.baseZ + far); if (open(sim, v.x, v.z, false) && elbowRoom(sim, v.x, v.z, 0.5) && !out.some((o) => Math.hypot(o.x - v.x, o.z - v.z) < 0.9)) out.push({ x: v.x, z: v.z, w }); }
  return out;
}
function startOil(sim: Sim) {
  const st = sim.st, e = entrancePoints(st), stand = pitch(sim, 5), walls = [...st.walls].filter((w) => { const d = WALL_BY_ID[w.type]; return !d.room && !d.landing; }).sort((a, b) => b.width * b.routes.length - a.width * a.routes.length).slice(0, 5), sit = walls.flatMap((w) => sitSpots(sim, w, w.width > 4 ? 2 : 1)).slice(0, 9);
  if (stand.length + sit.length < 3) return false;
  const T = begin(sim, 'oil', 'A protest is on its way in', e.outside.x, e.outside.z + 6, function* (T) {
    let how: 'plant' | 'climb' | 'bored' | null = null, came = 0; const all = [...stand.map((s) => ({ ...s, w: null as ClimbWall | null })), ...sit];
    sim.notify('warn', `${CAMPAIGN} are coming up the path`, 'They’ve brought placards. They’ve brought a flask.', { x: T.x, z: T.z }); sim.sound('chant', T.x, T.z);
    all.forEach((s, i) => { const q = queueUp(sim, i); T.crew.push(bring(sim, q.x, q.z, 'placard', function* (a) {
      const ai = a.ai as AgentAI; ai.task = 'Protesting'; ai.tagline = i; a.animVar = i; yield* wait(sim, i * 0.22); yield* comeIn(sim, a, i); yield* walkTo(sim, a, s.x, s.z, 60, 0.25); came++;
      if (s.w) { const b = wallBase(wallFrame(s.w), s.w.width / 2, new V3(), 0.3); if (st.walls.includes(s.w)) T.shut.add(s.w.id); ai.task = 'Sitting very firmly in front of a wall'; for (let k = 0; k < 3; k++) puff(T, 'orange', a.x + sim.rng.range(-0.7, 0.7), a.y + 1 + k * 0.4, a.z + sim.rng.range(-0.7, 0.7)); sim.sound('puff', a.x, a.z); st.floorDirt = clamp(st.floorDirt + 0.015, 0, 1); while (!how) { a.yaw = Math.atan2(a.x - b.x, a.z - b.z); setAnim(a, 'matsit', i); yield; } }
      else while (!how) { faceTo(a, e.inside.x, e.inside.z); setAnim(a, 'chant', i); yield; }
      if (how === 'climb') { a.carry = 'none'; setAnim(a, 'cheer'); a.bubble = 'happy'; a.bubbleT = 5; yield* wait(sim, 4 + i * 0.4); } else if (how === 'plant') { setAnim(a, 'cheer'); yield* wait(sim, 4 + (i % 4) * 0.5); } else { setAnim(a, 'stretch'); yield* wait(sim, 0.6 + (i % 5) * 0.7); }
      yield* goHome(sim, a);
    }).id); });
    while (came < Math.min(3, all.length) && T.t < 40) yield;
    T.note = 'A sit-in, with a flask'; T.x = stand[0]?.x ?? T.x; T.z = stand[0]?.z ?? T.z; announce(sim, 'Could whoever has glued their placard to the vending machine please make themselves known.');
    const base = plantCost(st), odds = [0.35, 0.45, 1]; let kind = false;
    const deal: Standoff = new Standoff(sim, 'oil', (n) => ({
      price: round50(base * [1, 1.35, 1.7][n]), chance: odds[n], pay: 'Switch to plant-based holds', wait: 'Wait for them to get bored',
      title: [`${CAMPAIGN} have occupied the gym`, 'They’ve opened the flask', 'They’ve started a second flask'][n],
      body: ['Climbing holds are made from oil-based plastic, and they’re sitting in front of your walls until something is done about it. Nobody can climb behind them.', 'They’ve settled in, and they’ve got sandwiches. The plant-based hold people have noticed you’re in a hurry.', 'One of them has put up a tent. Plant-based holds have gone up again.'][n],
      payDetail: 'Swaps every hold in the gym. They leave delighted, and never come back.',
      waitDetail: n < 2 ? `Free. About a ${percent(odds[n])} chance they pack up in the next couple of hours.` : 'Free. The flask is nearly empty, so they’ll be off before long.',
      more: kind ? [] : [{ label: 'Offer them all a free climb', detail: 'Free. About half the time they get hooked and it all ends happily. Otherwise they stay, nicely warmed up.', go: () => {
        kind = true; if (sim.rng.chance(0.5)) { how = 'climb'; deal.end('gone'); } else sim.notify('warn', 'They had a lovely time', 'They’re also still protesting, just with chalk on their hands.');
      } }],
    }), 'Holds & setting');
    while (deal.step() === 'waiting') { if (st.minute > DAY_CLOSE - 50) deal.end('gone'); else { if (sim.rng.chance(sim.dt * 0.07)) sim.sound('chant', T.x, T.z); yield; } }
    const end = (how ??= deal.state === 'paid' ? 'plant' : 'bored') as string; T.shut.clear(); T.note = 'They’re packing up';
    const p = { x: e.inside.x - e.normal.x * 3, z: e.inside.z - e.normal.z * 3 };
    if (end === 'plant') {
      town(st).plant = st.day; giveClips(sim, 1); st.reputation = clamp(st.reputation + 0.08, 0, 5); mod(st, 'plant', 'Plant-based holds in the news', 14, 1.08); sim.party = { ...p, n: (sim.party?.n ?? 0) + 1 };
      sim.notify('good', 'Every hold is now plant-based', 'The protest has turned into a round of applause. You earned a gold carabiner.'); announce(sim, 'Our holds are now made from plants. Please do not eat the green route.');
      post(sim, { who: CAMPAIGN, text: 'We asked nicely, we brought a flask, and they actually did it. Plant-based holds! Placards away.', tone: 1, likes: 340 });
    } else if (end === 'climb') {
      let n = 0; for (const q of st.people) if (q.membership === 'none' && q.kind !== 'pro' && n < 3) { q.loyalty = clamp(q.loyalty + 0.3, 0, 1); n++; } mod(st, 'hooked', 'Protesters telling their friends', 10, 1.06);
      sim.notify('good', 'They got hooked', 'One of them has asked what a kneebar is. The placards have been left by the door.'); post(sim, { who: CAMPAIGN, text: 'Today’s action is paused while we work out the purple one in the corner. It’s about the principle.', tone: 1, likes: 210 });
    } else {
      st.reputation = clamp(st.reputation - 0.05, 0, 5); mod(st, 'protest', 'Protest in the news', 4, 0.9); sim.notify('info', 'The protest has packed up', 'The flask ran out. They may be back one day.');
      post(sim, { who: CAMPAIGN, text: 'A good day’s sitting. The mats are extremely comfortable, which we will be raising separately.', tone: 0, likes: 260 });
    }
    while (T.crew.some((id) => sim.byId.has(id)) && T.t < 700) yield; T.over = true;
  }); return !!T;
}
const mod = (st: GameState, id: string, label: string, days: number, demand: number) => { st.modifiers = st.modifiers.filter((m) => m.id !== id); st.modifiers.push({ id, label, until: st.day + days, demand }); };

// ---------------------------------------------------------------- the Great Hold Migration
/** Walls with something on them that could leave. The ice stays, and so do cracks and the rungs of a campus board. */
const movers = (sim: Sim) => sim.st.walls.filter((w) => { const d = WALL_BY_ID[w.type]; return !isSpecial(d) && d.style !== 'rungs' && !w.bare && w.routes.some((r) => !r.broken || r.broken.length < r.holds.length); });
const MOST = 2600;
/** Which way is out, from every square of the floor. */
function wayOut(sim: Sim) {
  const { nav, st } = sim, e = entrancePoints(st), W = nav.w, H = nav.h, to = new Int32Array(W * H).fill(-1), [sx, sz] = nav.cellOf(e.door.x, e.door.z - 0.6), s = nav.idx(sx, sz), list = [s]; to[s] = s;
  const go = (solid: boolean) => { for (let k = 0; k < list.length; k++) { const i = list[k], x = i % W, z = (i / W) | 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue; const j = nz * W + nx; if (to[j] >= 0) continue; if (solid ? !isOwned(st, (nx + 0.5) * NAV_RES, (nz + 0.5) * NAV_RES) : nav.blocked[j] || !isOwned(st, (nx + 0.5) * NAV_RES, (nz + 0.5) * NAV_RES) || (dx ? nav.bx[Math.min(i, j)] : nav.bz[Math.min(i, j)])) continue; to[j] = i; list.push(j); } } };
  go(false); go(true); return to;
}
function startHolds(sim: Sim) {
  const st = sim.st, walls = movers(sim), e = entrancePoints(st), first = walls[0]; if (!first) return false; const f0 = wallBase(wallFrame(first), first.width / 2, new V3(), 2);
  begin(sim, 'holds', 'The holds are up to something', f0.x, f0.z, function* (T) {
    const rng = sim.rng; for (const w of walls) T.shut.add(w.id); sim.notify('warn', 'Something is moving on the walls', 'One of the jugs just blinked.', { x: T.x, z: T.z }); sim.sound('patter', T.x, T.z);
    for (let t = 0; t < 30 && (t < 2.5 || sim.agents.some((a) => a.climb && T.shut.has(a.climb.wallId))); t += sim.dt) yield;
    // ---------- every one of them, just where it was
    const total = walls.reduce((n, w) => { const d = WALL_BY_ID[w.type]; return n + (d.style === 'free' ? w.routes.reduce((k, r) => k + r.holds.length, 0) : boardLayout(d, w.width, w.id).length); }, 0), keep = Math.min(1, MOST / total);
    walls.forEach((w, k) => {
      const f = wallFrame(w), d = WALL_BY_ID[w.type], up = new V3(), n = new V3(), p = new V3(), base = 1.4 + (k % 4) * 2.2;
      const add = (h: { u: number; s: number; shape: HoldShape; size: number; rot: number }, hue: number) => {
        if (rng.next() > keep) return; wallPoint(f, h.u, h.s, p); wallNormal(f, h.u, h.s, n); wallUp(f, h.u, h.s, up); const c = Math.cos(h.rot), s = Math.sin(h.rot), r = V3.cross(up, n, new V3()).normalize(), R = new V3(r.x * c - up.x * s, r.y * c - up.y * s, r.z * c - up.z * s), U = new V3(up.x * c + r.x * s, up.y * c + r.y * s, up.z * c + r.z * s);
        T.runners.push({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(n.x, n.z), vx: 0, vy: 0, vz: 0, sp: rng.range(1.9, 3.1) * (h.shape === 'foot' ? 1.12 : 1), at: 'wall', t: 0, wait: base + rng.next() * 3 + (h.s / f.length) * 3.4 + (h.u / w.width) * 1.8, gait: rng.next() * 6, shape: h.shape, size: h.size, hue, r: R, u: U, n: n.clone(), seed: rng.next(), way: 0 });
      };
      if (d.style === 'free') for (const r of w.routes) { r.holds.forEach((h, i) => { if (!h.volume && !r.broken?.includes(i)) add(h, r.color); }); r.broken = r.holds.flatMap((h, i) => (h.volume ? [] : [i])); }
      else { for (const h of boardLayout(d, w.width, w.id)) add(h, h.tone >= 10 ? [0, 1, 2, 3, 4, 5, 6, 9][h.tone - 10] : -1 - h.tone); for (const r of w.routes) r.broken = r.holds.map((_, i) => i); }
      w.bare = true;
    });
    sim.routeVersion++; T.note = 'The holds are leaving'; sim.notify('bad', 'The holds have grown legs', 'All of them. They’re making for the door.', { x: T.x, z: T.z });
    announce(sim, rng.pick(['Please do not climb on the holds. They are not on the wall.', 'Would the purple route kindly come back.', 'Mind your feet, everyone. Mind their feet.']));
    for (const a of sim.agents) { const ai = a.ai as AgentAI; if (!ai.fright && !a.led && startled(sim, a) && isOwned(st, a.x, a.z) && rng.chance(0.75)) ai.fright = gawp(sim, a, T); }
    // ---------- down, and off
    let to = wayOut(sim), seen = sim.layoutVersion, beat = 0, tip = false; const p = plotOf(st), R = T.runners, W = sim.nav.w;
    for (let left = R.length, on = 0; left && on < 90; on += sim.dt) {
      if (seen !== sim.layoutVersion) { seen = sim.layoutVersion; to = wayOut(sim); } const dt = sim.dt; let lead = null as Runner | null, down = 0; left = 0;
      for (const q of R) {
        if (q.at === 'gone') continue; left++; q.t += dt;
        if (q.at === 'wall') { if (q.t > q.wait) { q.at = 'drop'; q.t = 0; const k = 0.7 + q.seed * 0.9; q.vx = q.n.x * k; q.vz = q.n.z * k; q.vy = 0.9 + q.seed * 0.8; q.yaw = Math.atan2(q.n.x, q.n.z); down++; } continue; }
        if (q.at === 'drop') { q.vy -= 9.8 * dt; q.x += q.vx * dt; q.z += q.vz * dt; q.y += q.vy * dt; const g = sim.nav.heightAt(q.x, q.z); if (q.y <= g) { q.y = g; if (q.vy < -2.5 && q.way < 1) { q.vy *= -0.28; q.way = 1; } else { q.at = 'land'; q.t = 0; q.way = 0; if (q.seed < 0.12) puff(T, 'land', q.x, g, q.z); } } continue; }
        if (q.at === 'land') { if (q.t > 0.25 + q.seed * 0.5) { q.at = 'run'; q.t = 0; } continue; }
        // indoors they follow the floor to the door, then the path, then the pavement
        let tx: number, tz: number; const o = (q.seed - 0.5) * 1.5;
        if (q.way === 0) { const c = sim.nav.cellOf(q.x, q.z), i = sim.nav.inside(c[0], c[1]) ? sim.nav.idx(c[0], c[1]) : -1; if (i < 0 || to[i] < 0 || q.z > e.door.z) { tx = e.door.x + o * 0.7; tz = e.door.z + 0.8; } else { let j = i; for (let k = 0; k < 2; k++) j = to[j]; tx = ((j % W) + 0.5 + (q.seed - 0.5) * 0.8) * NAV_RES; tz = (((j / W) | 0) + 0.5 + ((q.seed * 7) % 1 - 0.5) * 0.8) * NAV_RES; if (j === to[j]) { tx = e.door.x + o * 0.7; tz = e.door.z + 0.8; } } if (q.z > e.door.z + 0.4) q.way = 1; }
        else if (q.way === 1) { tx = p.gate + o; tz = p.z1 + 0.5; if (q.z > p.z1 - 0.2) q.way = 2; } else { const s = q.seed * 13 % 1 < 0.6 ? 1 : -1; tx = q.x + s * 3; tz = p.z1 + PAVE - 0.9 + o * 0.8; if (Math.abs(q.x - p.gate) > 24 + q.seed * 8) { q.at = 'gone'; continue; } }
        const want = Math.atan2(tx - q.x, tz - q.z) + Math.sin(q.t * 2.3 + q.seed * 40) * 0.22; q.yaw += clamp(angleDiff(q.yaw, want), -7 * dt, 7 * dt); const v = q.sp * smooth(q.t / 0.5) * (q.way ? 1.15 : 1); q.x += Math.sin(q.yaw) * v * dt; q.z += Math.cos(q.yaw) * v * dt; q.gait += v * dt * 13; q.y += (sim.nav.heightAt(q.x, q.z) - q.y) * Math.min(1, dt * 14); if (!lead && q.way === 0) lead = q;
      }
      if (lead) { T.x = lead.x; T.z = lead.z; } if (down && rng.chance(0.4)) sim.sound('pop', T.x, T.z); if (T.t > beat) { beat = T.t + 0.55; if (lead) sim.sound('patter', T.x, T.z); }
      if (!tip && on > 16) { tip = true; post(sim, { who: 'Somebody outside', text: 'I have just held the door open for about four hundred climbing holds. One of them said thank you.', tone: 0, likes: 2300 }); } yield;
    }
    T.runners = []; T.shut.clear(); T.done = true; sim.count('migrations'); st.reputation = clamp(st.reputation - 0.03, 0, 5); mod(st, 'holds', 'The holds left', 3, 0.92);
    post(sim, { who: 'Front desk', text: 'To answer everyone at once: yes, all of them. No, we don’t know where. The volumes stayed. We’re very proud of the volumes.', tone: 0, likes: 880 });
    const bare = walls.filter((w) => st.walls.includes(w)), own = newHolds(st, bare), crew = round50(own * 1.7 + callOut(sim, 0.25)), setter = st.staff.some((s) => s.role === 'setter'), n = bare.length; if (n) ask(sim, { id: 'holds', title: 'Every hold has gone', body: `${n === 1 ? 'Your wall is' : `${n === 2 ? 'Both' : `All ${n}`} of your walls are`} bare, so nobody can climb until ${n === 1 ? 'it’s' : 'they’re'} set again. You’ll need new holds, too. The old ones aren’t coming back.`, choices: [
      { label: 'Bring in a setting crew', cost: crew, detail: `New holds and new routes on every wall by the time you open tomorrow.`, go: () => { sim.expense('Holds & setting', crew); st.flags.mend = 1; sim.notify('info', 'A setting crew is coming', 'They’ll have every wall ready for the morning.'); } },
      { label: 'Your own setters do it', cost: own, no: setter ? undefined : 'You’d need a route setter for this.', detail: 'New holds for everything, and they work through the walls one at a time.', go: () => { queueAll(sim, bare); sim.notify('info', 'Every wall is in the queue', 'Your setters will take them one at a time.'); } },
      { label: 'I’ll sort it out myself', detail: 'Free for now. Click a wall and choose Reset when you’re ready.', go: () => { /* up to you */ } },
    ] }); T.over = true;
  }); return true;
}

// ---------------------------------------------------------------- Chalknado
/** The shape of it: how wide it is at a height, and how far it has bent. Both looks draw it from this. */
export function funnel(q: Twister, y: number, t: number) { const k = y / q.h; return { r: (0.22 + 1.25 * k ** 1.5 + 0.1 * Math.sin(t * 5 + y * 3)) * q.power, x: q.x + (Math.sin(t * 1.7 + k * 3.4) * 0.42 * k - Math.sin(q.yaw) * 0.35 * k) * q.power, z: q.z + (Math.cos(t * 1.35 + k * 2.9) * 0.42 * k - Math.cos(q.yaw) * 0.35 * k) * q.power }; }
/** Things it would be unkind to break: without them nobody can get in. */
const vital = new Set(['checkin', 'checkin_self', 'shoes', 'entrance']);
function startNado(sim: Sim) {
  const st = sim.st, e = entrancePoints(st), nav = sim.nav, rng = sim.rng, plain = st.walls.filter((w) => tasty(sim, w)), from = rng.pick(plain.length ? plain : st.walls), f0 = wallFrame(from), a0 = wallBase(f0, from.width / 2, new V3(), f0.pl.d - f0.baseZ + 1), c0 = nav.nearestWalkable(a0.x, a0.z, 10); if (!c0) return false; const X = (c0[0] + 0.5) * NAV_RES, Z = (c0[1] + 0.5) * NAV_RES;
  begin(sim, 'nado', 'Somebody has dropped a big bag of chalk', X, Z, function* (T) {
    const mid = (o: (typeof st.objects)[number]) => { const r = objWorldRect(o, OBJ_BY_ID[o.type]); return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }; }, reach = (x: number, z: number) => { const c = nav.nearestWalkable(x, z, 4); return c ? { x: (c[0] + 0.5) * NAV_RES, z: (c[1] + 0.5) * NAV_RES } : null; };
    const things = st.objects.filter((o) => { const d = OBJ_BY_ID[o.type]; return !o.broken && d.spots.length > 0 && !d.provides.some((p) => vital.has(p)); }).map((o) => ({ o, ...mid(o) })), nT = Math.min(things.length, clamp(Math.round(things.length * 0.2), 2, 9)), nW = Math.min(plain.length, Math.max(1, Math.round(plain.length * 0.4)), 4);
    const picks = [...things].sort(() => rng.next() - 0.5).slice(0, nT), hitW = [from, ...plain.filter((w) => w !== from).sort(() => rng.next() - 0.5)].slice(0, nW); type Goal = { x: number; z: number; go: () => void };
    const w: Twister = (T.twister = { x: X, z: Z, yaw: 0, v: 0, h: Math.min(4.6, 4.6), power: 0, spin: 0, bits: [] }), M: Menace = { x: X, z: Z, body: [{ x: X, z: Z }], alarm: false, prey: -1, down: 0, stage: 'rampage', what: 'a chalknado' }; let smashed = 0, lost = 0; const walls = new Set<number>();
    const fling = (hue: number, shape: HoldShape) => { if (w.bits.length < 46) w.bits.push({ hue, shape, a: rng.next() * 6.28, y: rng.range(0.4, 4.1), r: rng.range(0.85, 1.25) }); };
    const smash = (g: (typeof picks)[number]) => { if (!st.objects.includes(g.o)) return; g.o.broken = true; g.o.condition = Math.min(g.o.condition, 0.25); g.o.dirt = clamp(g.o.dirt + 0.3, 0, 1); smashed++; sim.sound('crash', g.x, g.z); puff(T, 'smash', g.x, 0.9, g.z, 0, 0, [0, 3, 6]); };
    const strip = (q: ClimbWall, u: number) => {
      if (!st.walls.includes(q)) return; const f = wallFrame(q), cols: number[] = []; for (const r of q.routes) r.holds.forEach((h, i) => { if (h.volume || r.broken?.includes(i) || Math.abs(h.u - u) > 1.35 || h.s > 4.6 || !rng.chance(0.62)) return; (r.broken ??= []).push(i); lost++; cols.push(r.color); if (rng.chance(0.35)) fling(r.color, h.shape); });
      const p = wallPoint(f, u, 1.7), n = wallNormal(f, u, 1.7); q.condition = clamp(q.condition - 0.08, 0.1, 1); walls.add(q.id); sim.routeVersion++; sim.sound('crash', p.x, p.z); puff(T, 'smash', p.x, p.y, p.z, n.x, n.z, cols.slice(0, 16));
    };
    const goals: Goal[] = []; for (const g of picks) { const a = reach(g.x, g.z); if (a) goals.push({ ...a, go: () => smash(g) }); } for (const q of hitW) for (const k of q.width > 3 ? [0.28, 0.72] : [0.5]) { const f = wallFrame(q), b = wallBase(f, q.width * k, new V3(), f.pl.d - f.baseZ + 0.7), a = reach(b.x, b.z); if (a) goals.push({ ...a, go: () => strip(q, q.width * k) }); }
    // ---------- a puff, a bigger puff, and then it stands up
    sim.notify('warn', 'Somebody has dropped a big bag of chalk', 'And somebody else has left the door open.', { x: X, z: Z }); sim.sound('puff', X, Z); for (let k = 0; k < 4; k++) { puff(T, 'chalk', X, 0.3 + k * 0.2, Z); yield* wait(sim, 0.35); }
    M.alarm = true; T.menace = M; sim.sound('wind', X, Z); T.note = 'Hold on to something'; const roar = { t: 0 }; for (let t = 0; t < 2.4; t += sim.dt) { w.power = smooth(t / 2.4); w.spin += sim.dt * 9 * w.power; if (rng.chance(sim.dt * 7)) puff(T, 'chalk', w.x, 0.3, w.z); yield; }
    sim.notify('bad', 'Chalknado!', 'It’s going round the gym, and it’s taking things with it.', { x: X, z: Z }); announce(sim, rng.pick(['Would everyone please stop chalking up. Please. Everyone.', 'If you can still see this announcement, you’re fine.', 'Loose items should be kept in the lockers. Lockers should be kept on the floor.']));
    // ---------- once round the gym, nearest thing first
    const drift = function* (tx: number, tz: number, near: number, most: number): G {
      const path = nav.findPath(w.x, w.z, tx, tz); const pts: number[] = path && path.length ? [...path] : [tx, tz]; let i = 0;
      for (let t = 0; t < most; t += sim.dt) {
        while (i < pts.length / 2 - 1 && Math.hypot(pts[i * 2] - w.x, pts[i * 2 + 1] - w.z) < 0.7) i++; const dx = pts[i * 2] - w.x, dz = pts[i * 2 + 1] - w.z, d = Math.hypot(dx, dz); if (Math.hypot(tx - w.x, tz - w.z) < near) return; const want = Math.atan2(dx, dz) + Math.sin(T.t * 2.1) * 0.35; w.yaw += clamp(angleDiff(w.yaw, want), -3.4 * sim.dt, 3.4 * sim.dt); w.v = damp(w.v, d < 0.4 ? 1 : 2.7, 3, sim.dt);
        w.x += Math.sin(w.yaw) * w.v * sim.dt; w.z += Math.cos(w.yaw) * w.v * sim.dt; blow(); yield;
      }
    }, blow = () => { w.spin += sim.dt * 9 * w.power; M.x = M.body[0].x = T.x = w.x; M.z = M.body[0].z = T.z = w.z; roar.t += sim.dt; if (roar.t > 1.5) { roar.t = 0; sim.sound('wind', w.x, w.z); } if (rng.chance(sim.dt * 5)) puff(T, 'chalk', w.x + rng.range(-0.5, 0.5), 0.15, w.z + rng.range(-0.5, 0.5)); st.floorDirt = clamp(st.floorDirt + sim.dt * 0.009, 0, 0.9); };
    while (goals.length && T.t < 85) { goals.sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z)); const g = goals.shift()!; yield* drift(g.x, g.z, 0.85, 14); g.go(); for (let t = 0; t < 1; t += sim.dt) { w.v = damp(w.v, 0.5, 4, sim.dt); w.x += Math.sin(w.yaw + t * 4) * w.v * sim.dt; w.z += Math.cos(w.yaw + t * 4) * w.v * sim.dt; blow(); yield; } }
    // ---------- and out through the door
    T.note = 'It’s on its way out'; yield* drift(e.inside.x, e.inside.z, 0.9, 25); const yard = e.door.z + 7; for (let t = 0; t < 7 && w.z < yard; t += sim.dt) { w.yaw += clamp(angleDiff(w.yaw, Math.atan2(e.door.x + 1.5 * +(w.z > e.door.z) - w.x, 3)), -4 * sim.dt, 4 * sim.dt); w.v = damp(w.v, 2.6, 3, sim.dt); w.x += Math.sin(w.yaw) * w.v * sim.dt; w.z += Math.cos(w.yaw) * w.v * sim.dt; blow(); yield; }
    M.alarm = false; for (let t = 0; t < 2; t += sim.dt) { w.power = 1 - smooth(t / 2); w.bits.length = Math.floor(w.bits.length * w.power + 0.5); blow(); yield; } puff(T, 'chalk', w.x, 0.5, w.z); T.twister = null; T.done = true; sim.count('chalknados');
    // ---------- the damage
    st.reputation = clamp(st.reputation - 0.04, 0, 5); mod(st, 'nado', 'The chalknado', 3, 0.94); post(sim, { who: 'Somebody very white', text: rng.pick(['I only came for a coffee.', 'Best friction I have ever had. Couldn’t see the wall, though.', 'It took my chalk bag. It didn’t need my chalk bag.']), tone: 0, likes: 1100 });
    const hurt = st.walls.filter((q) => walls.has(q.id) && q.routes.some((r) => r.broken?.length)), own = newHolds(st, hurt), all = round50(own * 1.6 + smashed * 70 + callOut(sim, 0.25)), setter = st.staff.some((s) => s.role === 'setter'), tech = st.staff.some((s) => s.role === 'maintenance');
    const what = [smashed ? `${smashed} ${smashed === 1 ? 'thing is' : 'things are'} broken` : '', hurt.length ? `${hurt.length} ${hurt.length === 1 ? 'wall has' : 'walls have'} lost holds and ${hurt.length === 1 ? 'needs' : 'need'} setting again` : ''].filter(Boolean).join(', and ');
    if (smashed || hurt.length) ask(sim, { id: 'nado', title: 'It has blown itself out', body: `${what}. ${lost ? `${lost} holds are in a hedge somewhere. ` : ''}There’s chalk on everything.`, choices: [
      { label: 'Emergency repairs', cost: all, detail: 'Everything mended and every wall set again by the time you open tomorrow.', go: () => { sim.expense('Repairs', all); st.flags.mend = 1; sim.notify('info', 'A repair crew is booked', 'They’ll have it all done for the morning.'); } },
      { label: 'Leave it to your team', cost: own, no: hurt.length && !setter ? 'You’d need a route setter for this.' : undefined, detail: `${tech ? 'Your maintenance tech mends what’s broken' : smashed ? 'Your setters see to the walls, but you’ll need a maintenance tech for the rest' : 'Your setters see to it'}${tech && hurt.length ? ', and your setters see to the walls. The price is for new holds.' : '.'}`, go: () => queueAll(sim, hurt) },
      { label: 'I’ll sort it out myself', detail: 'Free for now. Broken things have a sign next to them.', go: () => { /* up to you */ } },
    ] }); T.over = true;
  }); return true;
}

// ---------------------------------------------------------------- the Shoe Stink Epidemic
function startStink(sim: Sim, again = 0) {
  const st = sim.st, nav = sim.nav, rng = sim.rng, rack = st.objects.find((o) => OBJ_BY_ID[o.type].provides.includes('shoes')) ?? st.objects.find((o) => OBJ_BY_ID[o.type].provides.includes('locker')) ?? st.objects[0]; if (!rack) return false;
  const r = objWorldRect(rack, OBJ_BY_ID[rack.type]), ox = (r.x0 + r.x1) / 2, oz = (r.z0 + r.z1) / 2, c = nav.nearestWalkable(ox, oz, 8), e = entrancePoints(st); if (!c) return false; st.flags.stink = Math.max(1, again);
  begin(sim, 'stink', 'What is that smell?', ox, oz, function* (T) {
    // ---------- it spreads out from the shoes, round corners and through doors
    const seen = new Set([nav.idx(c[0], c[1])]), list = [[c[0], c[1]]], spots: Cloud[] = [{ x: ox, z: oz, y: 0.7, k: 0, to: 0, seed: rng.next() }]; for (let k = 0; k < list.length && spots.length < 64; k++) { const [x, z] = list[k], X = (x + 0.5) * NAV_RES, Z = (z + 0.5) * NAV_RES; if (!isOwned(st, X, Z)) continue; if (!spots.some((q) => Math.hypot(q.x - X, q.z - Z) < 1.9)) spots.push({ x: X, z: Z, y: nav.heightAt(X, Z) + 0.25, k: 0, to: 0, seed: rng.next() }); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = nav.inside(x + dx, z + dz) ? nav.idx(x + dx, z + dz) : -1; if (i < 0 || seen.has(i) || !nav.walkable(x + dx, z + dz)) continue; const j = nav.idx(x, z); if (dx ? nav.bx[Math.min(i, j)] : nav.bz[Math.min(i, j)]) continue; seen.add(i); list.push([x + dx, z + dz]); } }
    T.clouds = spots; let cleaning = false, over = false; const n = spots.length;
    if (!again) { sim.notify('warn', 'What is that smell?', 'It seems to be coming from the shoes.', { x: ox, z: oz }); sim.sound('squelch', ox, oz); } else sim.notify('bad', 'It still smells of feet', 'It had all night to go away, and it hasn’t.', { x: ox, z: oz });
    // ---------- what it does to people
    T.gens.push((function* (): Gen {
      for (let t = 0, beat = 0; !over; t += sim.dt) {
        if (!cleaning) { const on = Math.min(n, 1 + Math.floor((again ? 8 : 1.5) * t)); for (let i = 0; i < on; i++) spots[i].to = 1; } for (const q of spots) q.k += clamp(q.to - q.k, -0.9 * sim.dt, 0.5 * sim.dt);
        if (t > beat) { beat = t + 1; for (const a of sim.agents) { if (a.kind !== 'customer' || !a.visible || a.outfit || a.led || a.climb || (a.ai as AgentAI).visit?.event) continue; const v = (a.ai as AgentAI).visit; if (!v || !spots.some((q) => q.k > 0.5 && Math.hypot(q.x - a.x, q.z - a.z) < 1.6)) continue; if (!a.bubble && rng.chance(0.09)) { a.bubble = 'disgust'; a.bubbleT = 2.6; if (!v.sat.stink) { sat(v, 'stink', -0.09); thought(a, v, rng.pick(['It smells of other people’s feet in here.', 'I could taste the rental shoes from the door.', 'My own shoes asked to leave.'])); } } if (rng.chance(0.006)) { (a.ai as AgentAI).leaving = true; a.bubble = 'disgust'; a.bubbleT = 4; } } } yield;
      }
    })());
    yield* wait(sim, again ? 3 : 9); T.note = 'Breathe through your mouth'; if (!again) announce(sim, rng.pick(['Would the owner of the shoes please come and speak to them.', 'We are aware of the smell. We think it is aware of us.', 'Please keep your socks on. All of them.'])); mod(st, 'stink', 'The smell', 2, 0.8);
    const base = callOut(sim, 0.9), odds = [0.3, 0.4, 0.5], from = again;
    const deal = new Standoff(sim, 'stink', (k) => { const g = Math.min(2, k + from); return {
      price: round50(base * [1, 1.5, 2.1][g]), chance: odds[g], pay: `Call ${CLEANERS}`, wait: 'Open the doors and hope',
      title: ['A Shoe Stink Epidemic', 'It’s getting worse', 'It has a texture now'][g],
      body: [`The rental shoes have turned, and it’s spreading. People are leaving. ${CLEANERS} can come and decontaminate the place, or you can see if it clears.`, `The plants have started leaning away from it. ${CLEANERS} say it’s a bigger job now, so it costs more.`, `Next door have rung to ask if everything’s all right. ${CLEANERS} have put their price up again.`][g],
      payDetail: 'Four people in yellow suits with very strong lemon spray. They come straight away.', waitDetail: `Free. About a ${percent(odds[g])} chance it clears in the next couple of hours. If it’s still here at closing time it’ll be here tomorrow.`,
    }; }, 'Cleaning', 99, 130);
    while (deal.step() === 'waiting') { st.flags.stink = Math.min(3, 1 + from + deal.round); if (st.minute > DAY_CLOSE - 30) { settle(sim, 'stink'); T.note = 'Still smells'; while (st.minute > DAY_CLOSE - 31) yield; over = true; T.over = true; return; } if (rng.chance(sim.dt * 0.04)) sim.sound('squelch', ox, oz); yield; }
    if (deal.state === 'gone') { cleaning = true; for (const q of spots) q.to = 0; T.note = 'It’s clearing'; yield* wait(sim, 3); }
    else {
      // ---------- the yellow suits
      T.note = `${CLEANERS} are on the job`; sim.notify('info', `${CLEANERS} are here`, 'Please don’t touch the shoes. Please don’t touch the people who touched the shoes.', { x: e.outside.x, z: e.outside.z }); let busy = 0;
      for (let i = 0; i < 4; i++) { const q = queueUp(sim, i); const a = bring(sim, q.x - 2, q.z, 'sprayer', function* (a) {
        const ai = a.ai as AgentAI; ai.task = 'Decontaminating'; busy++; yield* wait(sim, i * 0.3); yield* comeIn(sim, a, i, 2.4); cleaning = true; a.maxSpeed = 2.3;
        for (;;) {
          let b: Cloud | null = null, s = 1e9; for (const q of spots) if (q.to > 0 && !mine.has(q)) { const d = Math.hypot(q.x - a.x, q.z - a.z); if (d < s) { s = d; b = q; } } if (!b) break; mine.add(b); const q = b, at = nearSpot(sim, a, q); if (at) yield* walkTo(sim, a, at.x, at.z, 9, 0.3, () => Math.hypot(a.x - q.x, a.z - q.z) < 1.5);
          for (let t = 0; t < 1.5; t += sim.dt) { faceTo(a, q.x, q.z); a.look = { x: q.x, y: q.y + 0.6, z: q.z }; setAnim(a, 'aim'); if (rng.chance(sim.dt * 14)) { const y = a.yaw; puff(T, 'mist', a.x + Math.sin(y) * 0.85, a.y + 1.35, a.z + Math.cos(y) * 0.85, Math.sin(y), Math.cos(y)); } if (Math.floor(t * 2) !== Math.floor((t - sim.dt) * 2)) sim.sound('spray', a.x, a.z); if (t > 0.6) q.to = 0; yield; } a.look = null;
        }
        setAnim(a, 'idle'); busy--; while (busy > 0) yield; a.carry = 'none'; setAnim(a, 'cheer'); yield* wait(sim, 1 + i * 0.3); yield* goHome(sim, a);
      }); a.outfit = 'hazmat'; T.crew.push(a.id); } const t0 = T.t; yield* wait(sim, 2); while (busy > 0 && T.t - t0 < 260) yield; for (const q of spots) q.to = 0; yield* wait(sim, 1.5);
    }
    over = true; st.flags.stink = 0; T.done = true; st.modifiers = st.modifiers.filter((m) => m.id !== 'stink'); for (const o of st.objects) if (deal.state === 'paid' && OBJ_BY_ID[o.type].provides.includes('shoes')) o.dirt = 0; sim.count('stinks');
    if (deal.state === 'paid') { st.floorDirt = 0; sim.notify('good', 'It smells of lemons', 'Quite strongly. The shoes have been spoken to, and the floor hasn’t been this clean since you opened.'); post(sim, { who: CLEANERS, text: 'Job done. Forty pairs treated, two buried with full honours.', tone: 1, likes: 540 }); }
    else { st.reputation = clamp(st.reputation - 0.03, 0, 5); sim.notify('good', 'The smell has gone', 'Nobody knows where. Nobody has asked.'); post(sim, { who: 'Next door', text: 'It was in our garden for a bit and then it moved on.', tone: 0, likes: 410 }); }
    for (const q of spots) q.k = Math.min(q.k, 0.05); while (T.crew.some((id) => sim.byId.has(id)) && T.t < 900) yield; T.over = true;
  }); return true;
}
const mine = new WeakSet<Cloud>();
function nearSpot(sim: Sim, a: Agent, q: Cloud) { let best: { x: number; z: number; s: number } | null = null; for (let k = 0; k < 10; k++) { const g = (k / 10) * 6.283, x = q.x + Math.sin(g) * 1.3, z = q.z + Math.cos(g) * 1.3; if (!sim.nav.walkableW(x, z) || sim.nav.cuts(x, z, q.x, q.z)) continue; const s = Math.hypot(x - a.x, z - a.z) + (roomAt(sim, a, x, z, 0.6) ? 0 : 3); if (!best || s < best.s) best = { x, z, s }; } return best; }
