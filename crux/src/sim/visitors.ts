// People who turn up with something other than climbing in mind: a nature channel making a documentary, and the crew that follows a famous guest around.
// They're ordinary agents with their own short lives, so they walk in, stand about and leave.
import type { Agent } from './agentTypes';
import type { Sim, AgentAI, Gen } from './sim';
import { sightline, type EventRT } from './events';
import type { GameState } from './types';
import { DAY_CLOSE } from './types';
import { makePerson } from './create';
import { newVisit } from './daily';
import { entrancePoints, isOwned } from './layout';
import { faceTo, finishVisit, setAnim, walkTo, type G } from './behaviours';
import { giveClips, post, town } from './town';
import { wallBase, wallFrame } from '../climbing/wallFrame';
import { V3, clamp } from '../util/math';
import { NEWS } from '../content/brands';

export const CHANNEL = NEWS.channel;
const FEE = (st: GameState) => Math.round((1400 + st.reputation * 650) / 50) * 50;

function bring(sim: Sim, kind: 'casual' | 'regular', carry: Agent['carry'], life: (a: Agent) => Gen) {
  const p = makePerson(sim.st, sim.rng, kind, { groupId: -7 }); sim.persons.set(p.id, p);
  const a = sim.spawnCustomer(p, newVisit(sim, p, sim.st.minute, { event: 'crew', budget: 0 }));
  a.carry = carry; a.chalk = false; a.ai.gen = life(a); return a;
}
function* goHome(sim: Sim, a: Agent): G {
  const ai = a.ai as AgentAI, ep = entrancePoints(sim.st); ai.task = 'Leaving'; a.look = null;
  yield* walkTo(sim, a, ep.inside.x + sim.rng.range(-0.5, 0.5), ep.inside.z, 60, 1.1);
  yield* walkTo(sim, a, ep.outside.x + sim.rng.range(-1, 1), ep.outside.z, 30, 0.6);
  finishVisit(sim, a, ai.person!, ai.visit!);
}
const open = (sim: Sim, x: number, z: number) => isOwned(sim.st, x, z) && [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([a, b]) => sim.nav.walkableW(x + a, z + b)) && sim.nav.heightAt(x, z) < 0.1;
/** The clear bit of floor nearest a point. */
function near(sim: Sim, x: number, z: number, r = 3) {
  for (let d = 0; d <= r; d += 0.4) for (let k = 0; k < (d ? 10 : 1); k++) { const a = (k / 10) * Math.PI * 2, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (open(sim, X, Z)) return { x: X, z: Z }; }
  return null;
}

// ---------------------------------------------------------------- cameras
interface Shoot { x: number; z: number; fx: number; fz: number; star: number; fy: number; over: boolean; talk: boolean }
/** Someone behind a camera, on the boom or in front of it, keeping up with whatever is being filmed. */
function* crewLife(sim: Sim, a: Agent, s: Shoot, role: 'camera' | 'boom' | 'host', lead?: () => Gen): Gen {
  const ai = a.ai as AgentAI; ai.task = role === 'camera' ? 'Filming' : role === 'boom' ? 'Recording sound' : 'Talking to the camera';
  let at = { x: 1e9, z: 0 }; const run = lead?.();
  while (!s.over && sim.st.minute < DAY_CLOSE - 12) {
    run?.next();
    const d = Math.hypot(s.fx - s.x, s.fz - s.z) || 1, ux = (s.fx - s.x) / d, uz = (s.fz - s.z) / d;
    const want = role === 'camera' ? s : role === 'boom' ? { x: s.x + uz * 1.15 + ux * 0.3, z: s.z - ux * 1.15 + uz * 0.3 } : { x: s.x - uz * 0.75 + ux * 1.7, z: s.z + ux * 0.75 + uz * 1.7 };
    if (Math.hypot(want.x - at.x, want.z - at.z) > 0.6) {
      at = { x: want.x, z: want.z }; const q = near(sim, at.x, at.z, 2.4); a.look = null;
      if (q) { const g = walkTo(sim, a, q.x, q.z, 40, 0.25); while (!g.next().done) { run?.next(); if (s.over) break; yield; } }
    }
    const star = sim.byId.get(s.star), fx = star?.x ?? s.fx, fz = star?.z ?? s.fz, fy = star ? (star.climb ? star.y : star.y) + 1.3 : s.fy;
    if (role === 'host') { faceTo(a, s.x, s.z); a.look = { x: s.x, y: 1.6, z: s.z }; setAnim(a, 'present'); }
    else { faceTo(a, fx, fz); a.look = { x: fx, y: fy, z: fz }; setAnim(a, role === 'camera' ? 'film' : 'boom'); }
    yield;
  }
  yield* goHome(sim, a);
}
function shootSpot(sim: Sim, a: Agent, s: Shoot) {
  const w = a.climb && sim.wall(a.climb.wallId); if (!w) return false;
  const f = wallFrame(w), p = wallBase(f, w.width / 2, new V3(), f.pl.d - f.baseZ + 0.9), q = wallBase(f, w.width / 2, new V3(), 0), l = Math.hypot(p.x - q.x, p.z - q.z) || 1, nx = (p.x - q.x) / l, nz = (p.z - q.z) / l;
  const spot = near(sim, a.x + nx * 4.2, a.z + nz * 4.2, 2.4); if (!spot) return false;
  Object.assign(s, { x: spot.x, z: spot.z, fx: a.x, fz: a.z, star: a.id }); return true;
}
/** The documentary: a few climbers, a few minutes each, then a cheque. */
function startDocumentary(sim: Sim) {
  const ep = entrancePoints(sim.st), st = sim.st, start = { x: ep.inside.x - ep.normal.x * 4, z: ep.inside.z - ep.normal.z * 4 };
  const s: Shoot = { x: start.x, z: start.z, fx: start.x - ep.normal.x * 3, fz: start.z - ep.normal.z * 3, fy: 1.5, star: -1, over: false, talk: true }, seen = new Set<number>();
  let shots = 0, until = st.minute + 12;
  const direct = function* (): Gen {
    while (true) {
      if (st.minute >= until || (s.star >= 0 && !sim.byId.get(s.star)?.climb && st.minute > until - 14)) {
        if (shots >= 5 || st.minute > 21 * 60) break;
        const next = sim.agents.filter((b) => b.climb && b.kind === 'customer' && !seen.has(b.id)).find((b) => shootSpot(sim, b, s));
        if (next) { seen.add(next.id); shots++; until = st.minute + 28; next.bubble = 'happy'; next.bubbleT = 4; } else until = st.minute + 8;
      }
      yield;
    }
    s.over = true; const tv = town(st).tv; if (!tv || tv.done) return; tv.done = true;
    const fee = Math.round((tv.fee * clamp(0.5 + shots * 0.1, 0.5, 1)) / 10) * 10;
    sim.income('Events', fee); giveClips(sim, 1); st.reputation = clamp(st.reputation + 0.1, 0, 5); st.modifiers.push({ id: 'tv', label: `On ${CHANNEL} this week`, until: st.day + 9, demand: 1.18 });
    sim.notify('good', 'That’s a wrap', `${CHANNEL} filmed ${shots} of your climbers and paid £${fee.toLocaleString()}. The episode is on tonight. You earned a gold carabiner.`);
    post(sim, { who: CHANNEL, text: 'Tonight: the indoor climber. Chalky, sociable, and rarely seen before eleven in the morning.', tone: 1, likes: 1200 });
  };
  bring(sim, 'regular', 'camera', (a) => crewLife(sim, a, s, 'camera', direct)); bring(sim, 'regular', 'boom', (a) => crewLife(sim, a, s, 'boom')); bring(sim, 'casual', 'mic', (a) => crewLife(sim, a, s, 'host'));
  sim.notify('good', `${CHANNEL} have arrived`, 'They’d like everyone to act naturally. Nobody is acting naturally.', start);
}
/** A famous guest brings the cameras with them, some of the time. */
export function filmGuest(sim: Sim, e: EventRT) {
  const v = e.venue; if (!v || !sim.rng.chance(0.75)) return;
  // off to one side, with a clear shot of the stage
  const sees = sightline(sim); let spot: { x: number; z: number } | null = null;
  for (const [a, out] of [[3, 1.6], [-3, 1.6], [2.3, 2.6], [-2.3, 2.6], [1.8, 1.8], [-1.8, 1.8], [0, 4]]) { const q = near(sim, v.x + v.nx * out + v.nz * a, v.z + v.nz * out - v.nx * a, 1.2); if (q && sees(q.x, q.z, v.x, v.z)) { spot = q; break; } }
  if (!spot) return;
  const s: Shoot = { x: spot.x, z: spot.z, fx: v.x, fz: v.z, fy: 1.5, star: e.guest, over: false, talk: false };
  const follow = function* (): Gen { while (!e.done && e.gen && e.phase !== 'open' && sim.byId.has(e.guest)) yield; s.over = true; };
  bring(sim, 'regular', 'camera', (a) => crewLife(sim, a, s, 'camera', follow)); bring(sim, 'regular', 'boom', (a) => crewLife(sim, a, s, 'boom'));
  const st = sim.st, fee = Math.round(FEE(st) * 0.6 / 50) * 50; sim.income('Events', fee); giveClips(sim, 1); st.modifiers.push({ id: 'filmed', label: 'Guest night on film', until: st.day + 7, demand: 1.12 });
  sim.notify('good', 'A film crew has turned up', `Word got out about tonight’s guest. They’ve paid £${fee.toLocaleString()} to film it, and you earned a gold carabiner.`, spot);
}

// ---------------------------------------------------------------- when things happen
export function tvOffer(sim: Sim) {
  const fee = FEE(sim.st);
  return { title: 'A nature channel would like to film here', body: `${CHANNEL} are making a series about creatures that live indoors, and would like an episode on yours. A camera, a microphone on a stick, and a presenter who whispers.`, options: [
    { label: 'Invite them in', effect: 'yes', detail: `They film tomorrow at midday. Up to £${fee.toLocaleString()}, a gold carabiner and a busy week after.` },
    { label: 'Ask for more money', effect: 'more', detail: `£${Math.round(fee * 1.6).toLocaleString()}, if they agree. They might just film a badger instead.` },
    { label: 'No, thank you', effect: 'no', detail: 'Everyone’s chalky and nobody has brushed their hair' },
  ], data: { fee } };
}
export function answerTv(sim: Sim, how: string, fee: number) {
  const t = town(sim.st); if (how === 'no') return;
  if (how === 'more' && sim.rng.chance(0.5)) { sim.notify('info', 'They went with the badger', 'It had an agent, but a cheaper one.'); return; }
  t.tv = { day: sim.st.day + 1, fee: how === 'more' ? Math.round(fee * 1.6) : fee };
  sim.notify('good', `${CHANNEL} are coming tomorrow`, 'They’ll be here at midday. More people climbing means more to film.');
}
export function visitorsTick(sim: Sim) {
  const st = sim.st, t = town(st), m = Math.floor(st.minute);
  if (t.tv && t.tv.day === st.day && !t.tv.on && m >= 720 && sim.occupancyNow > 1) { t.tv.on = true; startDocumentary(sim); }
}
export function visitorsDaily(sim: Sim) {
  const st = sim.st, t = town(st);
  if (t.tv && t.tv.day < st.day) t.tv = undefined;
}
