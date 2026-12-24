// The hands-on part: shouting at people who are about to fall off, picking people up and putting
// them somewhere else, chasing a pigeon, spotting the golden hold, and the buzz all of it builds.
import type { AgentAI, Sim } from './sim';
import type { Agent } from './agentTypes';
import type { ClimbWall, GameState, Person } from './types';
import { DAY_CLOSE, DAY_OPEN } from './types';
import { WALL_BY_ID } from '../content/walls';
import { wallBase, wallFrame, wallNormal, wallPoint } from '../climbing/wallFrame';
import { entrancePoints } from './layout';
import { giveClips, town } from './town';
import { NAV_RES } from './nav';
import { clamp } from '../util/math';

// ---------------------------------------------------------------- buzz
export interface Buzz { v: number; until: number; rest: number; n: number }
export const buzz = (st: GameState): Buzz => (st.buzz ??= { v: 0.1, until: -1, rest: -1, n: 0 });
export const buzzing = (sim: Sim) => buzz(sim.st).until > sim.absMinute();
export const PARTY_MIN = 75;
/** Something good happened. Fill it up and the whole place goes off. */
export function stoke(sim: Sim, k: number) {
  const b = buzz(sim.st), now = sim.absMinute(); if (b.until > now || now < b.rest) return;
  // a send means less in a room of eighty than in a room of eight
  b.v = Math.min(1, b.v + k / Math.max(1, Math.sqrt(sim.occupancyNow / 10)));
  if (b.v >= 1 && sim.occupancyNow >= 4 && sim.st.minute < DAY_CLOSE - 60) startBuzz(sim);
}
function startBuzz(sim: Sim) {
  const b = buzz(sim.st); b.until = sim.absMinute() + PARTY_MIN; b.n++;
  for (const a of sim.agents) { if (a.climb) continue; a.bubble = 'happy'; a.bubbleT = 5; const v = (a.ai as AgentAI).visit; if (v) v.sat.atmosphere = Math.min(0.3, (v.sat.atmosphere ?? 0) + 0.07); }
  const w = busiest(sim), at = w ? wallBase(wallFrame(w), w.width / 2) : entrancePoints(sim.st).inside;
  sim.party = { x: at.x, z: at.z, n: (sim.party?.n ?? 0) + 1 }; sim.sound('crowd', at.x, at.z);
  sim.notify('milestone', 'The gym is buzzing!', b.n === 1 ? 'The mirrorball is down. For a little while everybody climbs harder and falls in love with the place.' : sim.rng.pick(['Mirrorball down, grades up. Enjoy it while it lasts.', 'Somebody whooped, then everybody whooped.', 'Strangers are high-fiving. Make the most of it.']), { x: at.x, z: at.z });
  snap(sim, 'The gym was buzzing', at.x, 1.6, at.z, 13);
}
const busiest = (sim: Sim) => [...sim.st.walls].sort((a, b) => b.usesToday - a.usesToday)[0] as ClimbWall | undefined;

// ---------------------------------------------------------------- words in the air, and photographs
export interface Pop { x: number; y: number; z: number; text: string; t: number; big?: boolean }
export function pop(sim: Sim, x: number, y: number, z: number, text: string, big = false) { sim.pops.push({ x, y, z, text, t: 0, big }); if (sim.pops.length > 24) sim.pops.shift(); }
export function snap(sim: Sim, title: string, x: number, y: number, z: number, d = 7) { if (sim.shot && sim.time - sim.shot.at < 20) return; sim.shot = { title, x, y, z, d, at: sim.time, n: (sim.shot?.n ?? 0) + 1 }; }

// ---------------------------------------------------------------- shouting
const WORDS = ['Come on!', 'Allez!', 'You’ve got this!', 'Dig in!', 'Breathe!', 'Stick it!', 'Feet! Feet!', 'Go on!', 'So close!'];
/** Is this climber about to come off, and could a shout save them? */
export const shaky = (a: Agent) => !!a.climb?.shaky && !a.climb.shouted;
export function shout(sim: Sim, a: Agent): boolean {
  const s = a.climb; if (!s || !shaky(a)) return false;
  s.shouted = true; s.shaky = false; sim.count('shouts');
  const top = sim.routeById(s.routeId)?.r.beta.length ?? 0, saved = sim.rng.chance(buzzing(sim) ? 0.95 : 0.8);
  s.failAt = saved ? -1 : Math.min(Math.max(s.step + 2, s.failAt + 1), Math.max(0, top - 1));
  const fans = sim.agents.filter((b) => b !== a && b.visible && !b.climb && Math.hypot(b.x - a.x, b.z - a.z) < 7).sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
  const said = new Set<string>(); for (const b of fans.slice(0, 4)) { let w = sim.rng.pick(WORDS); while (said.has(w)) w = sim.rng.pick(WORDS); said.add(w); pop(sim, b.x + sim.rng.range(-0.2, 0.2), b.y + 1.95 + sim.rng.range(0, 0.4), b.z, w); b.look = { x: a.x, y: 2.5, z: a.z }; }
  if (!fans.length) pop(sim, a.x, 1.2, a.z, sim.rng.pick(WORDS));
  sim.sound('allez', a.x, a.z); stoke(sim, 0.035); return true;
}
/** They topped out after a shout. */
export function shoutPaid(sim: Sim, a: Agent, p: Person) {
  const n = (sim.st.counters.shoutTops ?? 0) + 1; sim.st.counters.shoutTops = n;
  const v = (a.ai as AgentAI).visit; if (v) v.sat.fun = (v.sat.fun ?? 0) + 0.06; p.loyalty = clamp(p.loyalty + 0.05, 0, 1);
  stoke(sim, 0.11);
  if (n === 1) sim.notify('good', `You talked ${p.name} to the top`, 'When somebody’s about to fall, press Cheer. Do it often enough and the whole gym joins in.', { x: a.x, z: a.z });
  else if (n % 10 === 0) { giveClips(sim, 1); sim.notify('milestone', `${n} climbers cheered to the top`, 'You’ve lost your voice and gained a gold carabiner.'); }
}

// ---------------------------------------------------------------- picking people up
/** thrown into a behaviour to make somebody drop what they were doing */
export const PUT_DOWN = Symbol('put down');
export function canLift(sim: Sim, a: Agent): string | null {
  const ai = a.ai as any, name = whoIs(sim, a);
  if (a.led || a.outfit) return `${name} has a T. rex to see to.`;
  if (sim.rex?.alarm || ai.fright) return `${name} is busy running away.`;
  if (a.climb) return `${name} is on the wall. Wait until they’re down.`;
  if (a.belaying !== undefined || ai.interrupt) return `${name} is holding somebody’s rope. Best not.`;
  if (a.guest || a.star || ai.visit?.event || ai.visit?.classId !== undefined || ai.visit?.party) return `${name} is busy with something special.`;
  if (a.swim || a.curtain || !a.visible) return 'They’d like some privacy.';
  if (ai.settingWall !== undefined || sim.classes.some((c) => c.instructor === a.id && c.phase !== 'done')) return `${name} is in the middle of a job.`;
  if (a.kind === 'staff' && (!ai.free || ai.leaving)) return `${name} is ${ai.leaving || ai.task === 'Going home' ? 'on their way home' : ai.task === 'Arriving for shift' ? 'just arriving' : 'having a breather'}.`;
  if (!ai.free || ai.leaving) return `${name} is on their way in or out.`;
  return null;
}
export const whoIs = (sim: Sim, a: Agent) => (a.kind === 'staff' ? sim.st.staff.find((s) => s.id === a.staffId)?.name : sim.persons.get(a.personId)?.name) ?? 'They';
export function lift(sim: Sim, a: Agent) { a.held = { x: a.x, z: a.z, ox: a.x, oz: a.z }; a.anim = 'dangle'; a.animT = 0; a.y = sim.nav.heightAt(a.x, a.z); a.carry = 'none'; a.path = []; a.speed = 0; a.bubble = null; a.want = undefined; sim.sound('whee', a.x, a.z); }
export function putDown(sim: Sim, a: Agent, x: number, z: number): boolean {
  const h = a.held; if (!h) return false;
  let ok = sim.nav.walkableW(x, z); if (!ok) { const c = sim.nav.nearestWalkable(x, z, 6); if (c) { x = (c[0] + 0.5) * NAV_RES; z = (c[1] + 0.5) * NAV_RES; ok = true; } }
  if (!ok) { x = h.ox; z = h.oz; }
  a.held = undefined; const ai = a.ai as any;
  a.x = x; a.z = z; a.y = sim.nav.heightAt(x, z); a.vx = a.vz = 0; a.path = []; a.anim = 'idle'; a.look = null; a.carry = 'none'; ai.goal = null; ai.stepping = null; ai.lockY = null; ai.stuck = 0; ai.arrived = a.kind === 'staff';
  sim.letGo(a); sim.dt = 0;
  // whatever they land next to is what they do next
  const v = ai.visit; let next = '';
  if (v) {
    const near = sim.st.walls.map((w) => { const b = wallBase(wallFrame(w), w.width / 2); return { w, d: Math.hypot(b.x - x, b.z - z) - w.width / 2 }; }).sort((p, q) => p.d - q.d)[0];
    if (near && near.d < 2.2 && WALL_BY_ID[near.w.type].discipline !== 'lead' && WALL_BY_ID[near.w.type].discipline !== 'toprope') { v.nudge = near.w.id; next = 'Oh! I suppose I’m climbing this one.'; }
    v.thoughts.push(next || sim.rng.pick(['I was over there. Now I’m over here.', 'Somebody picked me up. Quite gently, to be fair.', 'I don’t remember walking here.', 'That was the best view I’ve had all day.']));
    v.sat.fun = Math.min(0.4, (v.sat.fun ?? 0) + (h.ox === undefined ? 0 : 0.01));
  }
  pop(sim, x, a.y + 1.9, z, sim.rng.pick(['Oof!', 'Whoa!', 'Hello!', 'Again!', 'Oh!'])); sim.sound('flop', x, z); sim.count('lifts');
  try { ai.gen?.throw(PUT_DOWN); } catch (e) { if (e !== PUT_DOWN) console.error(e); ai.gen = null; }
  return true;
}

// ---------------------------------------------------------------- things to find
export interface Pigeon { x: number; y: number; z: number; n: number; shoos: number; until: number; go?: boolean }
export interface Gold { x: number; y: number; z: number; nx: number; ny: number; nz: number; until: number }
function perch(sim: Sim) {
  const w = sim.rng.pick(sim.st.walls), f = wallFrame(w), u = sim.rng.range(w.width * 0.15, w.width * 0.85), p = wallPoint(f, u, f.length), n = wallNormal(f, u, f.length * 0.9);
  return { x: p.x - n.x * 0.22, y: p.y + 0.02, z: p.z - n.z * 0.22 };
}
export function sendPigeon(sim: Sim) {
  if (!sim.st.walls.length) return; sim.pigeon = { ...perch(sim), n: 1, shoos: 0, until: sim.absMinute() + 210 };
  sim.notify('warn', 'There’s a pigeon in the gym', 'It’s looking at everybody’s snacks. Click it a few times to chase it out.', { x: sim.pigeon.x, z: sim.pigeon.z });
}
export function shoo(sim: Sim) {
  const p = sim.pigeon; if (!p || p.go) return; p.shoos++; sim.sound('coo', p.x, p.z);
  if (p.shoos >= 3) {
    p.go = true; p.n++; const e = entrancePoints(sim.st).outside; p.x = e.x; p.y = 3; p.z = e.z; p.until = sim.absMinute() + 6; sim.count('pigeons'); stoke(sim, 0.2);
    for (const a of sim.agents) if (!a.climb && a.visible) { a.bubble = 'happy'; a.bubbleT = 4; }
    sim.notify('good', 'The pigeon has left the building', sim.rng.pick(['It got a round of applause, and half a flapjack.', 'It has left a one-star review.', 'It walked the last bit, out of the front door, like a customer.']));
  } else { const q = perch(sim); p.x = q.x; p.y = q.y; p.z = q.z; p.n++; pop(sim, p.x, p.y + 0.6, p.z, p.shoos === 1 ? 'Coo?' : 'COO!'); }
}
export function hideGold(sim: Sim) {
  const ws = sim.st.walls.filter((w) => w.routes.length && WALL_BY_ID[w.type].style !== 'ice' && !WALL_BY_ID[w.type].room); if (!ws.length) return false;
  for (let i = 0; i < 40; i++) {
    const w = sim.rng.pick(ws), f = wallFrame(w), u = sim.rng.range(0.4, w.width - 0.4), s = sim.rng.range(0.3, 0.86) * f.length;
    if (w.routes.some((r) => r.holds.some((h) => Math.hypot(h.u - u, h.s - s) < 0.34))) continue;
    const p = wallPoint(f, u, s), n = wallNormal(f, u, s); sim.gold = { x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, until: sim.absMinute() + 600 };
    sim.notify('info', 'Somebody has hidden a golden hold', 'It’s on one of your walls and it’s only here today. Click it if you spot it.'); return true;
  }
  return false;
}
export function findGold(sim: Sim) {
  const g = sim.gold; if (!g) return; sim.gold = null; giveClips(sim, 1); sim.count('gold'); stoke(sim, 0.12); pop(sim, g.x, g.y + 0.4, g.z, '+1 gold carabiner', true); sim.sound('milestone', g.x, g.z); sim.party = { x: g.x + g.nx, z: g.z + g.nz, n: (sim.party?.n ?? 0) + 1 };
  sim.notify('good', 'You found the golden hold', 'Worth one gold carabiner, and a lot of smugness.', { x: g.x, z: g.z });
}
export const catName = (st: GameState) => town(st).cat?.name ?? 'Smear';
export function petCat(sim: Sim, x: number, z: number) {
  const c = town(sim.st).cat; if (!c) return; pop(sim, x, 0.75, z, sim.rng.pick(['Purr', 'Prrp?', 'Mrow', 'Purrrr'])); sim.sound('purr', x, z);
  if ((c.pet ?? -99) + 45 > sim.absMinute()) return; c.pet = sim.absMinute(); stoke(sim, 0.05);
  for (const a of sim.agents) if (!a.climb && a.visible && Math.hypot(a.x - x, a.z - z) < 4) { a.bubble = 'love'; a.bubbleT = 4; }
}

// ---------------------------------------------------------------- a surprise for the day
export type Theme = 'neon' | 'tash' | 'hats';
const SAY: Record<Theme, [string, string]> = {
  neon: ['It’s neon day', 'Nobody planned it. Everybody has turned up dressed like a highlighter.'],
  tash: ['It’s moustache day', 'Every grown-up through the door has one. Some of them are even real.'],
  hats: ['It’s bobble hat day', 'Woolly hats for all, whatever the weather. The sweat is considerable.'],
};
export const theme = (st: GameState): Theme | undefined => { const s = st.town?.surprise; return s && s.day === st.day && s.id in SAY ? (s.id as Theme) : undefined; };
/** What today has up its sleeve, if anything. Never the same thing twice running. */
export function planSurprise(sim: Sim) {
  const st = sim.st, t = town(st), r = sim.rng, had = t.had ?? []; sim.gold = null; sim.pigeon = null;
  if (st.sandbox?.infiniteMoney && !st.walls.length) return;
  if (!r.chance(st.day === 0 ? 1 : st.day < 8 ? 0.7 : 0.5)) { t.surprise = undefined; return; }
  const kids = st.day % 7 < 5 ? 1 : 0;
  const pool: [string, number][] = ([['pigeon', 1.2], ['gold', 1.4], ['trip', kids], ['form', 0.6], ['neon', 0.6], ['tash', 0.6], ['hats', 0.5]] as [string, number][]).filter(([id, w]) => w > 0 && !had.includes(id));
  const [id] = r.weighted(pool, pool.map((p) => p[1])); t.had = [...had, id].slice(-4);
  const from = Math.max(st.minute, DAY_OPEN), early = st.day === 0 ? [35, 190] : [90, 560];
  t.surprise = { id, day: st.day, minute: id in SAY || id === 'form' ? from + 6 : Math.round(Math.min(DAY_CLOSE - 200, from + r.range(early[0], early[1]))) };
}
export function playTick(sim: Sim) {
  const st = sim.st, t = town(st), b = buzz(st), now = sim.absMinute();
  if (b.until > 0 && now >= b.until) { b.until = -1; b.v = 0.12; b.rest = now + 90; sim.notify('info', 'The mirrorball is back up', 'Everybody’s having a sit down.'); }
  else if (b.until < 0) b.v = Math.max(0, b.v - (b.v > 0.6 ? 0.001 : 0.0004));
  if (sim.gold && now > sim.gold.until) sim.gold = null;
  const p = sim.pigeon; if (p && now > p.until) { if (!p.go) { st.floorDirt = clamp(st.floorDirt + 0.04, 0, 1); sim.notify('info', 'The pigeon let itself out', 'It left a small thank-you on the mats.'); } sim.pigeon = null; }
  const s = t.surprise; if (!s || s.told || s.day !== st.day || st.minute < s.minute || st.minute > DAY_CLOSE - 120) return; s.told = true;
  if (s.id in SAY) sim.notify('good', ...SAY[s.id as Theme]);
  else if (s.id === 'pigeon') sendPigeon(sim);
  else if (s.id === 'gold') hideGold(sim);
  else if (s.id === 'form') { b.v = Math.max(b.v, 0.55); sim.notify('good', 'Everybody’s in a good mood today', 'You can hear it. The buzz is already half way up.'); }
  else if (s.id === 'trip') { const n = sim.admitTrip(); if (n) sim.notify('good', `A school trip: ${n} children and one teacher`, 'They’re all in hi-vis, and they’re all asking where the toilet is.', entrancePoints(st).inside); }
}
