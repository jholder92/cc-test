// Milling around: people drift into small standing groups, take turns talking,
// laugh, and wander off again. Also pizza, because nobody mills on an empty stomach.
import type { Agent } from './agentTypes';
import type { Sim, AgentAI, Visit } from './sim';
import type { Person, PlacedObject } from './types';
import { OBJ_BY_ID } from '../content/objects';
import { spotWorld } from './layout';
import { clamp } from '../util/math';
import { crave, faceDid, menuWorth, served, uncrave } from './town';
import { LAST_ORDERS, act, faceTo, goSpot, rest, sat, setAnim, thought, useSpot, waitUntil, walkTo, type G } from './behaviours';

export interface Huddle { x: number; z: number; members: number[]; until: number; speaker: number; turn: number; laugh: number }

/** Talk poses: 10 = speaking, 11 = listening, 12 = laughing. */
export const SPEAK = 10, LISTEN = 11, LAUGH = 12;

function openSpot(sim: Sim, a: Agent): { x: number; z: number } | null {
  // near somewhere sociable if there is one: tables, counters, notice boards, sofas
  const anchors = sim.st.objects.filter((o) => ['table', 'cafe_counter', 'pizza_counter', 'noticeboard', 'sofa', 'shoe_rack', 'plant'].includes(o.type));
  for (let k = 0; k < 24; k++) {
    let x: number, z: number;
    if (anchors.length && k < 16) {
      const c = sim.objectCenter(sim.rng.pick(anchors)), r = sim.rng.range(1.8, 3.6), t = sim.rng.range(0, Math.PI * 2);
      x = c.x + Math.cos(t) * r; z = c.z + Math.sin(t) * r;
    } else { const r = sim.rng.range(1, 5), t = sim.rng.range(0, Math.PI * 2); x = a.x + Math.cos(t) * r; z = a.z + Math.sin(t) * r; }
    if (sim.huddles.some((h) => Math.hypot(h.x - x, h.z - z) < 2.2)) continue;
    let free = sim.nav.walkableW(x, z) && sim.nav.heightAt(x, z) < 0.1;
    for (let q = 0; q < 6 && free; q++) free = sim.nav.walkableW(x + Math.cos(q * 1.05) * 0.95, z + Math.sin(q * 1.05) * 0.95);
    if (free) return { x, z };
  }
  return null;
}

export function* mingle(sim: Sim, a: Agent, v: Visit): G {
  const ai = a.ai as AgentAI;
  // join a nearby chat with room, favouring friends
  let h = sim.huddles
    .filter((q) => q.members.length < 5 && q.until > sim.time + 6)
    .map((q) => ({ q, s: Math.hypot(q.x - a.x, q.z - a.z) - (q.members.some((m) => ai.group.includes(m)) ? 14 : 0) }))
    .filter((q) => q.s < 13)
    .sort((p, q) => p.s - q.s)[0]?.q;
  if (!h) {
    const c = openSpot(sim, a);
    if (!c) { yield* rest(sim, a, v, 8); return; }
    h = { x: c.x, z: c.z, members: [], until: sim.time + sim.rng.range(24, 45), speaker: -1, turn: 0, laugh: 0 };
    sim.huddles.push(h);
  }
  h.members.push(a.id);
  ai.task = 'Chatting';
  const place = () => {
    const i = h!.members.indexOf(a.id), n = Math.max(3, h!.members.length), t = (i / n) * Math.PI * 2 + (h!.x * 7) % 6;
    const r = 0.58 + n * 0.055;
    return { x: h!.x + Math.cos(t) * r, z: h!.z + Math.sin(t) * r };
  };
  const p0 = place();
  if (!(yield* walkTo(sim, a, p0.x, p0.z, 25))) { h.members.splice(h.members.indexOf(a.id), 1); return; }
  const cup = a.carry === 'cup';
  (ai as any).interruptible = true;
  let alone = 0, t = 0;
  while (sim.time < h.until && !ai.leaving) {
    yield; t += sim.dt;
    if (ai.resumed) { ai.resumed = false; break; }
    const here = h.members.map((m) => sim.byId.get(m)).filter((b): b is Agent => !!b && b.anim !== 'walk' && Math.hypot(b.x - h!.x, b.z - h!.z) < 1.5);
    faceTo(a, h.x, h.z);
    if (here.length < 2) {
      // waiting for company
      alone += sim.dt; setAnim(a, 'phone');
      if (alone > 9) break;
      continue;
    }
    alone = 0;
    if (here[0].id === a.id) {
      h.turn -= sim.dt; h.laugh -= sim.dt;
      if (h.turn <= 0) {
        const others = here.filter((b) => b.id !== h!.speaker);
        h.speaker = sim.rng.pick(others.length ? others : here).id;
        h.turn = sim.rng.range(2.6, 6.5);
        if (sim.rng.chance(0.28)) h.laugh = sim.rng.range(1.2, 2.2);
      }
    }
    a.talking = h.speaker;
    setAnim(a, 'talk', h.laugh > 0 ? LAUGH : h.speaker === a.id ? SPEAK : LISTEN);
    const s = h.speaker === a.id ? here[Math.floor(sim.time / 2.3) % here.length] : sim.byId.get(h.speaker);
    a.look = s && s.id !== a.id ? { x: s.x, y: s.y + 1.58, z: s.z } : { x: h.x, y: a.y + 1.4, z: h.z };
  }
  (ai as any).interruptible = false;
  a.talking = -1; a.look = null;
  if (!cup) a.carry = 'none';
  setAnim(a, 'idle', a.id % 8);
  const i = h.members.indexOf(a.id); if (i >= 0) h.members.splice(i, 1);
  if (!h.members.length) sim.huddles = sim.huddles.filter((q) => q !== h);
  if (t > 8) { faceDid(sim, ai.person, 'people'); sat(v, 'social', 0.025); v.energy = clamp(v.energy + 0.05, 0, 1); }
}

/** Order at the wood-fired counter, wait while it bakes, then eat it at a table. */
export function* pizza(sim: Sim, a: Agent, p: Person, v: Visit): G {
  if (sim.st.minute > LAST_ORDERS && !v.event) return;
  const ai = a.ai as AgentAI;
  const o = sim.st.objects.find((q) => q.type === 'pizza_counter' && !q.broken);
  const d = o && sim.desks.get(o.id);
  if (!o || !d) return;
  if (d.staff < 0) { sat(v, 'facilities', -0.02); crave(sim, a, v, 'food'); v.hunger = 0.1; return; }
  if (d.queue.length > 5) { v.hunger = 0.25; return; }
  const price = sim.st.prices.pizza;
  if (sim.rng.next() > Math.exp(-Math.max(0, price / (9 * menuWorth(sim, 'pizza')) - 1) * 1.3 * p.priceSens)) { thought(a, v, 'The pizza costs a lot.'); v.hunger = 0.1; return; }
  d.queue.push(a.id);
  ai.task = 'Ordering a pizza';
  const w = spotWorld(o, d.queue.length % 2);
  yield* goSpot(sim, a, w);
  ai.arrived = true;
  setAnim(a, 'wait_order');
  a.look = { x: w.x - Math.sin(w.yaw) * -2, y: 1.4, z: w.z - Math.cos(w.yaw) * -2 };
  const ok = yield* waitUntil(sim, () => d.serving === a.id && d.serveT >= 9, 80);
  a.look = null;
  const qi = d.queue.indexOf(a.id); if (qi >= 0) d.queue.splice(qi, 1);
  if (d.serving === a.id) d.serving = -1;
  if (!ok) { sat(v, 'queue', -0.04); return; }
  sim.income('Pizza', price, o); v.spent += price;
  sim.count('pizzas'); served(sim, v, 'pizza'); uncrave(a, v, 'food');
  sat(v, 'facilities', 0.05);
  v.hunger = 0;
  a.carry = 'pizza';
  yield* eatAtTable(sim, a, v, 'pizza');
  v.energy = clamp(v.energy + 0.18, 0, 1);
}

export function* eatAtTable(sim: Sim, a: Agent, v: Visit, carry: 'pizza' | 'cup'): G {
  const near = (t: { o: PlacedObject }) => t;
  // sit with friends if one of them is already at a table
  const ai = a.ai as AgentAI;
  let seat = null as ReturnType<Sim['findSpot']>;
  for (const id of ai.group) {
    const f = sim.byId.get(id);
    if (!f || (f.anim !== 'eat' && f.anim !== 'sit')) continue;
    seat = sim.findSpot('eat', f, ['sit'], (o) => Math.hypot(sim.objectCenter(o).x - f.x, sim.objectCenter(o).z - f.z) < 1.8);
    if (seat) break;
  }
  seat ??= sim.findSpot('eat', a, ['sit']);
  void near;
  if (seat) {
    yield* useSpot(sim, a, seat.o, seat.i, 'eat', sim.rng.range(18, 30), { carry, variant: carry === 'pizza' ? 6 : 2, task: carry === 'pizza' ? 'Eating pizza' : 'Having a coffee', interruptible: true });
    sat(v, 'cleanliness', -seat.o.dirt * 0.04);
  } else {
    yield* act(sim, a, carry === 'pizza' ? 'wait_order' : 'drink', 9, { carry, task: 'Eating standing up' });
    sat(v, 'facilities', -0.02);
  }
  a.carry = 'none';
}
void OBJ_BY_ID;
