// People who turn up with something other than climbing in mind: a protest about plastic holds,
// a nature channel making a documentary, and the crew that follows a famous guest around.
// They're ordinary agents with their own short lives, so they walk in, stand about and leave.
import type { Agent } from './agentTypes';
import type { Sim, AgentAI, Gen } from './sim';
import { sightline, type EventRT } from './events';
import type { GameState } from './types';
import { DAY_CLOSE } from './types';
import { makePerson } from './create';
import { newVisit } from './daily';
import { entrancePoints, isOwned } from './layout';
import { faceTo, finishVisit, setAnim, wait, walkTo, type G } from './behaviours';
import { announce, giveClips, post, town } from './town';
import { wallBase, wallFrame } from '../climbing/wallFrame';
import { V3, clamp } from '../util/math';
import { wallLanes } from './setting';
import { NEWS } from '../content/brands';
import { sponsoredBy } from './sponsors';

export const CAMPAIGN = NEWS.campaign, CHANNEL = NEWS.channel;
export const plantCost = (st: GameState) => Math.round((900 + st.walls.reduce((n, w) => n + wallLanes(w).length, 0) * 42) / 50) * 50;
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

// ---------------------------------------------------------------- the protest
/** Two loose rows just inside the door, to one side so people can still get in. */
function pitch(sim: Sim, n: number) {
  const ep = entrancePoints(sim.st), ix = -ep.normal.x, iz = -ep.normal.z, sx = -iz, sz = ix, out: { x: number; z: number }[] = [];
  // in plain sight of the door, never tucked away behind the shoe rack
  const cell = (x: number, z: number) => { const [a, b] = sim.nav.cellOf(x, z); return sim.nav.idx(a, b); }, home = cell(ep.inside.x, ep.inside.z);
  let best = out;
  for (const out0 of [1.6, 3, 4.5]) for (const deep of [1.5, 3, 4.5, 6.5]) for (const side of [1, -1]) {
    const got: { x: number; z: number }[] = [];
    for (let row = 0; row < 3 && got.length < n; row++) for (let i = 0; i < 4 && got.length < n; i++) {
      const u = side * (out0 + i * 1.05 + (row % 2) * 0.45), v = deep + row * 0.95, x = ep.inside.x + sx * u + ix * v, z = ep.inside.z + sz * u + iz * v;
      if (open(sim, x, z) && sim.nav.lineClear(home, cell(x, z))) got.push({ x, z });
    }
    if (got.length > best.length) best = got; if (best.length >= n) return best;
  }
  return best;
}
function startProtest(sim: Sim) {
  const st = sim.st, t = town(st), pr = t.protest!, spots = pitch(sim, 7); if (spots.length < 3) return;
  const ep = entrancePoints(st), ids: number[] = [];
  spots.forEach((s, i) => ids.push(bring(sim, 'casual', 'placard', function* (a) {
    const ai = a.ai as AgentAI; a.animVar = i;
    yield* wait(sim, i * 1.1); ai.task = 'Protesting'; ai.tagline = i;
    yield* walkTo(sim, a, s.x, s.z, 60, 0.2);
    if (i === 0) arrived(sim, s);
    while (town(st).protest && !town(st).protest!.convert && st.minute < DAY_CLOSE - 60) { faceTo(a, ep.inside.x, ep.inside.z); setAnim(a, 'chant', i); if (i === 0 && sim.rng.chance(0.0016)) sim.sound('cheer', a.x, a.z); yield; }
    if (town(st).protest?.convert) {
      // they gave it a go: placards down, straight on to the easiest thing in the building
      a.carry = 'none'; setAnim(a, 'cheer'); a.bubble = 'happy'; a.bubbleT = 5; yield* wait(sim, 4 + i * 0.4);
    } else if (!town(st).protest && t.plant) { setAnim(a, 'cheer'); yield* wait(sim, 5); }
    a.carry = a.carry === 'none' ? 'none' : 'placard';
    yield* goHome(sim, a);
  }).id));
  pr.on = st.day; void ids;
}
function arrived(sim: Sim, at: { x: number; z: number }) {
  const st = sim.st, t = town(st); if (!t.protest || t.protest.told) return; t.protest.told = true;
  st.dilemmas.unshift({ id: st.nextId++, defId: 'protest', expires: st.day + 2, title: `${CAMPAIGN} are in reception`, body: 'Climbing holds are made from oil-based plastic, and a cheerful, very well-rehearsed group has come to tell everybody about it. They have brought placards. They have brought a flask.', options: [
    { label: 'Switch to plant-based holds', effect: 'plant', detail: `£${plantCost(st).toLocaleString()} to swap every hold in the gym. They leave delighted and never come back.` },
    { label: 'Offer them a free climb', effect: 'climb', detail: 'About half the time they get hooked. Otherwise they stay, and now they’re warmed up.' },
    { label: 'Wait for them to get bored', effect: 'wait', detail: 'Free, but they’ll be here for up to three days and it puts some people off.' },
  ] });
  sim.notify('warn', 'There’s a protest in reception', `${CAMPAIGN} would like a word about your holds.`, at);
}
export function answerProtest(sim: Sim, how: string) {
  const st = sim.st, t = town(st), pr = t.protest; if (!pr) return { ok: true };
  if (how === 'plant') {
    const c = plantCost(st); if (!sim.canAfford(c)) return { ok: false, reason: 'You can’t afford new holds yet, so they’re staying put' };
    sim.expense('Holds & setting', c); t.plant = st.day; t.protest = undefined; giveClips(sim, 1);
    st.reputation = clamp(st.reputation + 0.08, 0, 5); st.modifiers = st.modifiers.filter((m) => m.id !== 'protest'); st.modifiers.push({ id: 'plant', label: 'Plant-based holds in the news', until: st.day + 14, demand: 1.08 });
    const ep = entrancePoints(st); sim.party = { x: ep.inside.x - ep.normal.x * 3, z: ep.inside.z - ep.normal.z * 3, n: (sim.party?.n ?? 0) + 1 };
    sim.notify('good', 'Every hold is now plant-based', 'The protest has turned into a round of applause. You earned a gold carabiner.'); announce(sim, 'Our holds are now made from plants. Please do not eat the green route.');
    post(sim, { who: CAMPAIGN, text: 'We asked nicely, we brought a flask, and they actually did it. Plant-based holds! Placards away.', tone: 1, likes: 340 });
  } else if (how === 'climb' && sim.rng.chance(0.55)) {
    pr.convert = true; let n = 0; for (const p of st.people) if (p.membership === 'none' && p.kind !== 'pro' && n < 3) { p.loyalty = clamp(p.loyalty + 0.3, 0, 1); n++; }
    st.modifiers = st.modifiers.filter((m) => m.id !== 'protest'); st.modifiers.push({ id: 'hooked', label: 'Protesters telling their friends', until: st.day + 10, demand: 1.06 });
    sim.notify('good', 'They got hooked', 'One of them has asked what a kneebar is. The placards have been left by the door.');
    post(sim, { who: CAMPAIGN, text: 'Today’s action is paused while we work out the purple one in the corner. It’s about the principle.', tone: 1, likes: 210 });
  } else {
    if (how === 'climb') sim.notify('warn', 'They had a lovely time', 'They’re also still protesting, just with chalk on their hands.');
    if (!st.modifiers.some((m) => m.id === 'protest')) st.modifiers.push({ id: 'protest', label: 'Protest in reception', until: pr.until, demand: 0.86 });
  }
  st.dilemmas = st.dilemmas.filter((d) => d.defId !== 'protest'); return { ok: true };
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
  if (t.protest && t.protest.on !== st.day && m >= t.protest.minute && m < 18 * 60 && sim.occupancyNow > 1) startProtest(sim);
  if (t.tv && t.tv.day === st.day && !t.tv.on && m >= 720 && sim.occupancyNow > 1) { t.tv.on = true; startDocumentary(sim); }
}
export function visitorsDaily(sim: Sim) {
  const st = sim.st, t = town(st);
  if (t.tv && t.tv.day < st.day) t.tv = undefined;
  if (t.protest && (t.protest.convert || t.protest.until <= st.day)) {
    if (!t.protest.convert) sim.notify('info', 'The protest has packed up', 'The flask ran out. They may be back one day.');
    t.protest = undefined; t.quiet = st.day + 45;
  }
  if (!t.protest && t.plant === undefined && st.day >= 14 && st.day >= (t.quiet ?? 0) && st.walls.length > 2 && !sponsoredBy(st, 'pantagonia') && !st.dilemmas.length && sim.rng.chance(0.07)) t.protest = { minute: sim.rng.int(11 * 60, 15 * 60), until: st.day + 3 };
}
