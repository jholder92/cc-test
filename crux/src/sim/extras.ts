// The things that make people travel to a gym: a slackline, a slide, a treadwall, a taproom,
// a DJ booth, a plunge pool, a podcast booth. Each is one go per person per visit, or it would
// be all anybody did.
import type { Sim, Visit } from './sim';
import type { Agent, AnimKind } from './agentTypes';
import type { Person, PlacedObject } from './types';
import { OBJ_BY_ID } from '../content/objects';
import { localToWorldXZ } from '../climbing/wallGeometry';
import { SLIDE, slideY } from '../content/extras';
import { act, sat, thought, useSpot, type G } from './behaviours';
import type { AgentAI } from './sim';
import { clamp } from '../util/math';
import { post } from './town';

const at = (o: PlacedObject, lx: number, lz: number) => { const d = OBJ_BY_ID[o.type]; return localToWorldXZ({ x: o.x, z: o.z, rot: o.rot, w: d.w, d: d.d }, lx, lz); };
const yawOf = (o: PlacedObject, y: number) => { const a = at(o, 0, 0), b = at(o, Math.sin(y), Math.cos(y)); return Math.atan2(b.x - a.x, b.z - a.z); };
const setA = (a: Agent, k: AnimKind) => { if (a.anim !== k) { a.anim = k; a.animT = 0; } };
/** move by hand along a line on an object, ignoring the floor plan */
function* glide(sim: Sim, a: Agent, o: PlacedObject, from: [number, number, number], to: [number, number, number], sec: number, yaw: number, anim: AnimKind, y?: (k: number) => number): G {
  const ai = a.ai as AgentAI; let t = 0; setA(a, anim); a.path = []; a.vx = a.vz = 0;
  while (t < sec) { const k = t / sec, p = at(o, from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k); a.x = p.x; a.z = p.z; a.yaw = yaw; ai.lockY = y ? y(k) : from[2] + (to[2] - from[2]) * k; a.y = ai.lockY; yield; t += sim.dt; }
}
function* offAt(sim: Sim, a: Agent, x: number, z: number): G { const ai = a.ai as AgentAI, c = sim.nav.nearestWalkable(x, z, 6); ai.lockY = null; if (c) { a.x = (c[0] + 0.5) * 0.5; a.z = (c[1] + 0.5) * 0.5; } a.y = sim.nav.heightAt(a.x, a.z); setA(a, 'idle'); yield; }

/** what this person would like a go on, most tempting first */
export function extrasFor(sim: Sim, p: Person, v: Visit): { o: PlacedObject; w: number }[] {
  const out: { o: PlacedObject; w: number }[] = [], done = (v.done ??= []), kid = p.age < 13, late = sim.st.minute > 17 * 60;
  const wt: Record<string, number> = {
    slackline: p.age > 8 ? 0.5 + p.prefTrain * 0.3 : 0.2, slide: kid ? 2.4 : 0.22 + p.social * 0.15, treadwall: !kid && p.ability > 1.5 ? 0.45 + p.prefTrain * 0.5 : 0,
    dj_booth: p.age > 15 && (late ? 0.7 : 0.1) * p.social, podcast: p.age > 17 && p.membership !== 'none' ? 0.45 * p.social : 0,
    resole: p.membership !== 'none' && p.age > 15 ? 0.13 : 0,
  } as Record<string, number>;
  for (const o of sim.st.objects) { const w = wt[o.type]; if (w && !o.broken && !done.includes(o.type) && !sim.reservations.has(sim.spotKey(o, 0))) out.push({ o, w }); }
  return out;
}

export function* extra(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const list = extrasFor(sim, p, v); if (!list.length) return;
  const o = sim.rng.weighted(list.map((x) => x.o), list.map((x) => x.w));
  (v.done ??= []).push(o.type); sim.count('extra_' + o.type);
  yield* useExtra(sim, a, p, v, o);
}

export function* useExtra(sim: Sim, a: Agent, p: Person, v: Visit, o: PlacedObject): G {
  const ai = a.ai as AgentAI, r = sim.rng, key = sim.spotKey(o, 0);
  switch (o.type) {
    case 'slackline': {
      if (!(yield* useSpotHold(sim, a, o, 0, 'idle', 0.7, 'Having a go on the slackline'))) return;
      sim.reserve(key, a.id); const good = clamp(0.25 + p.ability * 0.06 + p.prefTrain * 0.2, 0.2, 0.92), yaw = yawOf(o, Math.PI / 2); let made = false;
      for (let go = 0; go < 2 && !made; go++) {
        const end = r.chance(good + go * 0.15) ? 5.15 : r.range(1.7, 4.4); made = end > 5;
        yield* glide(sim, a, o, [0.85, 1, 0.46], [end, 1, 0.46], (end - 0.85) / 0.42, yaw, 'slack');
        if (!made) { sim.sound('flop', a.x, a.z); yield* glide(sim, a, o, [end, 1, 0.46], [end, 1.55, 0.04], 0.4, yaw, 'idle'); yield* act(sim, a, 'idle', 1.4, {}); if (go === 0) yield* glide(sim, a, o, [end, 1.55, 0.04], [0.85, 1.55, 0.04], (end - 0.85) / 1.1, yawOf(o, -Math.PI / 2), 'walk'); }
      }
      sim.release(key, a.id); const q = at(o, made ? 5.15 : 3, 2.4); yield* offAt(sim, a, q.x, q.z);
      sat(v, 'fun', made ? 0.06 : 0.035); if (made) { sim.sound('cheer', a.x, a.z); thought(a, v, 'Walked the whole slackline!', 'happy'); } else thought(a, v, 'The slackline is much wobblier than it looks.');
      return;
    }
    case 'slide': {
      if (!(yield* useSpotHold(sim, a, o, 0, 'idle', 0.4, 'Queueing for the slide'))) return;
      const goes = p.age < 13 ? 2 : 1, up = yawOf(o, Math.PI), along = yawOf(o, Math.PI / 2);
      for (let i = 0; i < goes && !ai.leaving; i++) {
        sim.reserve(key, a.id); ai.task = 'Up the ladder';
        yield* glide(sim, a, o, [SLIDE.x0 / 2, 1.98, 0.02], [SLIDE.x0 / 2, 1.98, SLIDE.top - 0.55], 2.6, up, 'ladder');
        yield* glide(sim, a, o, [SLIDE.x0 / 2, 1.8, SLIDE.top], [SLIDE.x0 / 2, 1, SLIDE.top], 0.8, up, 'walk'); yield* glide(sim, a, o, [SLIDE.x0 / 2, 1, SLIDE.top], [SLIDE.x0, 1, SLIDE.top], 0.7, along, 'slide');
        ai.task = 'Wheeeee'; sim.sound('whee', a.x, a.z);
        yield* glide(sim, a, o, [SLIDE.x0, 1, 0], [SLIDE.x1, 1, 0], 1.7, along, 'slide', (k) => slideY(SLIDE.x0 + (SLIDE.x1 - SLIDE.x0) * k)); yield* act(sim, a, 'idle', 0.8, {});
        if (i + 1 < goes) { yield* glide(sim, a, o, [SLIDE.x1 + 0.1, 1.95, 0.02], [SLIDE.x0 / 2, 2.3, 0.02], 3.2, yawOf(o, -Math.PI / 2), 'walk'); }
      }
      sim.release(key, a.id); const q = at(o, SLIDE.x1 + 0.6, 1); yield* offAt(sim, a, q.x, q.z);
      sat(v, 'fun', p.age < 13 ? 0.09 : 0.05); if (p.age > 24) thought(a, v, 'I am a grown adult and I have been down the slide twice.', 'happy'); else thought(a, v, 'There is a SLIDE.', 'happy');
      return;
    }
    case 'treadwall':
      if (yield* useSpotHold(sim, a, o, 0, 'tread', r.range(14, 24), 'On the treadwall', 0.42)) { sat(v, 'fun', 0.03); sat(v, 'facilities', 0.03); v.energy = clamp(v.energy - 0.08, 0, 1); thought(a, v, r.pick(['Climbed forty metres and went nowhere.', 'The treadwall never runs out of wall.'])); }
      return;
    case 'dj_booth':
      if (yield* useSpot(sim, a, o, 0, 'dj', r.range(28, 46), { task: 'On the decks' })) {
        sat(v, 'fun', 0.07); thought(a, v, 'They let me on the decks!', 'happy');
        for (const b of sim.agents) if (b.kind === 'customer' && b !== a && Math.hypot(b.x - a.x, b.z - a.z) < 11 && b.ai.visit) sat(b.ai.visit, 'fun', 0.015);
      }
      return;
    case 'podcast': {
      const i = sim.reservations.has(sim.spotKey(o, 0)) ? 1 : 0;
      if (yield* useSpot(sim, a, o, i, 'sit', r.range(26, 40), { variant: 2, task: 'Recording a podcast' })) {
        sat(v, 'social', 0.05); sat(v, 'facilities', 0.03); const st = sim.st;
        if ((st.flags as any).podDay !== st.day) { (st.flags as any).podDay = st.day; sim.count('episodes'); sim.income('Podcast ads', 35 + Math.round(st.reputation * 14), o); podPost(sim); }
      }
      return;
    }
    case 'resole':
      if (yield* useSpot(sim, a, o, 0, 'browse', 5, { carry: 'shoes', task: 'Dropping shoes off to be resoled' })) { sim.income('Shoe repairs', 38, o); v.spent += 38; sat(v, 'facilities', 0.04); thought(a, v, 'New rubber for the old shoes. They can stay.'); }
      return;
  }
}
/** like useSpot, with the feet held at a height */
function* useSpotHold(sim: Sim, a: Agent, o: PlacedObject, i: number, anim: AnimKind, sec: number, task: string, y?: number): G<boolean> {
  return yield* useSpot(sim, a, o, i, anim, sec, { task, onStart: () => { if (y !== undefined) (a.ai as AgentAI).lockY = y; } });
}

const EPISODES = ['“Is It Aid If You Use A Dog?”', '“Crimps And Punishment”', '“My Forearms, My Journey”', '“Beta Late Than Never”', '“We Need To Talk About Trevor’s Belaying”', '“Chalk And Cheese: A Snack Special”', '“How I Nearly Climbed Outside”'];
function podPost(sim: Sim) {
  const st = sim.st, n = st.counters.episodes ?? 1, ep = EPISODES[(n - 1) % EPISODES.length];
  post(sim, { who: 'The Spray Wall Podcast', text: `Episode ${n}, ${ep}, recorded live at ${st.gymName}. You can hear somebody falling off in the background.`, tone: 1, likes: 20 + Math.round(st.reputation * 30) });
  if (n % 5 === 0) st.modifiers.push({ id: 'pod' + n, label: 'Podcast listeners visiting', until: st.day + 4, demand: 1.06 });
}

/** Two pints, or a kombucha. Only ever after climbing. */
export function* pint(sim: Sim, a: Agent, p: Person, v: Visit): G<boolean> {
  const sp = sim.findSpot('taps', a); if (!sp || p.age < 18) return false;
  const line = sim.rng.chance(0.3) ? 'a 0% pale ale' : sim.rng.chance(0.25) ? 'a kombucha' : 'a pint of Slab Dad IPA', price = 6;
  if (!(yield* useSpot(sim, a, sp.o, sp.i, 'browse', sim.rng.range(4, 6), { task: `Pouring ${line}` }))) return false;
  sim.income('Taproom', price, sp.o); v.spent += price; sim.count('pints'); a.carry = 'cup'; sat(v, 'facilities', 0.03); sat(v, 'social', 0.05);
  if (sim.rng.chance(0.3)) thought(a, v, sim.rng.pick(['Climb first, pint second. Those are the rules.', `Earned this ${line.replace(/^a (pint of )?/, '')}.`, 'Best view of other people falling off.']));
  return true;
}

/** Everybody within earshot looks up when somebody rings it. */
export function* ringBell(sim: Sim, a: Agent, v: Visit): G {
  const name = v.ring; v.ring = undefined; const sp = name && sim.findSpot('bell', a); if (!sp) return;
  if (yield* useSpot(sim, a, sp.o, sp.i, 'ring', 2.6, { task: `Ringing the bell for ${name}`, onStart: () => sim.sound('bell', a.x, a.z) })) {
    sat(v, 'fun', 0.06); a.bubble = 'happy'; a.bubbleT = 3; sim.count('bells');
    for (const b of sim.agents) { const bi = b.ai as AgentAI; if (b !== a && b.kind === 'customer' && Math.hypot(b.x - a.x, b.z - a.z) < 10 && bi.visit) { sat(bi.visit, 'social', 0.008); if (!b.climb && sim.rng.chance(0.4)) { b.bubble = 'happy'; b.bubbleT = 2; } } }
    if (sim.rng.chance(0.5)) sim.sound('cheer', a.x, a.z);
  }
}
