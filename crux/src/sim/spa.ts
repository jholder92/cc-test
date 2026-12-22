// The spa: into a cubicle, curtain across, out again in swimwear with a towel. Hot, then cold,
// then flat out on a lounger, then back to the cubicle to get dressed before going home.
import type { Sim, Visit } from './sim';
import type { Agent } from './agentTypes';
import type { Person } from './types';
import type { AgentAI } from './sim';
import { spotWorld } from './layout';
import { act, goSpot, sat, stepTo, thought, useSpot, type G } from './behaviours';
import { crave } from './town';

/** Swap outfits behind a drawn curtain. Nobody is ever shown part-way. */
function* change(sim: Sim, a: Agent, swim: boolean): G<boolean> {
  const ai = a.ai as AgentAI;
  for (let go = 0; go < 10; go++) {
    const c = sim.findSpot('spachange', a);
    if (!c) { if (!sim.hasService('spachange') || go === 9) return false; ai.task = 'Waiting for a cubicle'; yield* act(sim, a, 'wait', 2.5, {}); continue; }
    const key = sim.spotKey(c.o, c.i); if (!sim.reserve(key, a.id)) continue;
    ai.task = swim ? 'Getting changed for the spa' : 'Getting dressed';
    const w = spotWorld(c.o, c.i), ok = yield* goSpot(sim, a, w, { approach: -1.4 });
    if (!ok || !sim.st.objects.includes(c.o)) { sim.release(key, a.id); return false; }
    c.o.uses++; c.o.usesToday++; c.o.dirt = Math.min(1, c.o.dirt + 0.01);
    a.curtain = true; yield* act(sim, a, 'idle', 0.9, {});
    a.visible = false; yield* act(sim, a, 'idle', sim.rng.range(4, 7), {});
    a.swim = swim; a.chalk = false; a.visible = true; yield* act(sim, a, 'idle', 0.3, {});
    a.curtain = false; yield* act(sim, a, 'idle', 0.5, {});
    sim.release(key, a.id);
    const out = sim.nav.nearestWalkable(w.x + Math.sin(w.yaw) * 1.4, w.z + Math.cos(w.yaw) * 1.4, 4);
    if (out) yield* stepTo(sim, a, (out[0] + 0.5) * 0.5, (out[1] + 0.5) * 0.5, a.yaw);
    return true;
  }
  return false;
}

export function* spa(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const ai = a.ai as AgentAI, r = sim.rng;
  if (!sim.hasService('spachange')) { crave(sim, a, v, 'spachange'); return; }
  if (!(yield* change(sim, a, true))) return;
  sim.count('spa'); if (p.membership !== 'premium') { sim.income('Spa', 9); v.spent += 9; }
  // hot, cold, and the keen go round again
  for (let round = 0; round < (r.chance(0.3) ? 2 : 1) && !ai.leaving; round++) {
    const s = sim.findSpot('sauna', a, ['sit']);
    if (s && (yield* useSpot(sim, a, s.o, s.i, 'sit', r.range(12, 20), { variant: 0, task: 'In the sauna', interruptible: true }))) { sim.count('saunas'); sat(v, 'facilities', 0.05); thought(a, v, 'The sauna is the best bit', 'happy'); }
    const c = !ai.leaving && r.chance(0.7) ? sim.findSpot('plunge', a, ['sit']) : null;
    if (c && (yield* useSpot(sim, a, c.o, c.i, 'plunge', r.range(9, 14), { task: 'In the cold plunge', onStart: () => sim.sound('splash', a.x, a.z) }))) { sim.count('plunges'); v.wet = true; sat(v, 'facilities', 0.06); sat(v, 'fun', 0.02); thought(a, v, r.pick(['I can see through time.', 'Two minutes in the plunge. I have become a new, colder person.', 'Why do I pay to do this?']), 'happy'); }
  }
  const l = !ai.leaving && r.chance(0.65) ? sim.findSpot('lounge', a, ['sit']) : null;
  if (l && (yield* useSpot(sim, a, l.o, l.i, 'recover', r.range(12, 20), { task: 'Lying down, being warm', interruptible: true }))) { sim.count('lounges'); sat(v, 'facilities', 0.04); thought(a, v, r.pick(['I may live here now.', 'I came to climb. I have mostly laid down.', 'Cucumber water. Look at me.'])); }
  yield* dressAgain(sim, a);
}

/** Back into day clothes, whatever cut the visit short. */
export function* dressAgain(sim: Sim, a: Agent): G {
  if (a.swim) yield* change(sim, a, false);
  a.swim = false; a.curtain = false; a.visible = true;
}
