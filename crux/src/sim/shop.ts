// The gear shop. Stock is physical: an item leaves the shelf when somebody picks it
// up, comes back if they change their mind, and is refilled by hand from a box.
import type { Agent } from './agentTypes';
import type { Sim, AgentAI, Visit } from './sim';
import type { Person, PlacedObject } from './types';
import { OBJ_BY_ID, SHOP_ITEMS, onShelf } from '../content/objects';
import { spotWorld } from './layout';
import { clamp } from '../util/math';
import { rangeOf, sponsoredBy } from './sponsors';
import { BRAND_BY_ID } from '../content/brands';
import { act, faceTo, goSpot, sat, setAnim, stays, thought, useSpot, waitUntil, walkTo, type G } from './behaviours';

export function shelfTake(sim: Sim, o: PlacedObject, n = 1) { o.stock = Math.max(0, onShelf(o) - n); sim.stockVersion++; }
export function shelfPut(sim: Sim, o: PlacedObject, n = 1) { o.stock = Math.min(OBJ_BY_ID[o.type].sells!.slots, onShelf(o) + n); sim.stockVersion++; }

export function* shop(sim: Sim, a: Agent, p: Person, v: Visit): G {
  const ai = a.ai as AgentAI;
  const st = sim.st;
  const till = st.objects.find((o) => OBJ_BY_ID[o.type].provides.includes('buy') && !o.broken);
  const desk = till && sim.desks.get(till.id);
  // chalk sells to anyone; a harness mostly to people who like ropes and don't own one
  const want: Record<string, number> = { shoes: SHOP_ITEMS.shoes.want * (p.visits > 2 ? 1 : 0.5), harness: SHOP_ITEMS.harness.want * (0.3 + p.prefRope) * (p.belayCert ? 1.2 : 0.7), chalk: SHOP_ITEMS.chalk.want, clothes: SHOP_ITEMS.clothes.want };
  const shelves = st.objects.filter((o) => OBJ_BY_ID[o.type].sells && !o.broken);
  if (!shelves.length) return;
  const stocked = shelves.filter((o) => onShelf(o) > 0);
  if (!stocked.length) { sat(v, 'facilities', -0.02); thought(a, v, 'The shop shelves were empty.', 'sad'); return; }
  const o = sim.rng.weighted(stocked, stocked.map((s) => { const it = OBJ_BY_ID[s.type].sells!.item; return want[it] * (rangeOf(sim, it, s.brand, SHOP_ITEMS[it]).want / SHOP_ITEMS[it].want); }));
  const item = OBJ_BY_ID[o.type].sells!.item, def = SHOP_ITEMS[item], range = rangeOf(sim, item, o.brand, def), brand = o.brand ? BRAND_BY_ID[o.brand] : null, pull = range.want / def.want;
  const spot = [0, 1].find((i) => !sim.byId.has(sim.reservations.get(sim.spotKey(o, i)) ?? -1));
  if (spot === undefined) return;
  if (!(yield* useSpot(sim, a, o, spot, 'browse', sim.rng.range(4, 8), { task: `Looking at ${range.name || def.name.toLowerCase()}` }))) return;
  const price = range.price, dear = brand ? Math.max(0, range.price / Math.max(1, def.cost * st.prices.retailMarkup * 1.25) - 1) : 0;
  // a name people like sells better; a price that makes them gasp doesn't
  if (dear > 0.25 && sim.rng.chance(dear * 0.6 * p.priceSens)) { if (sim.rng.chance(0.4)) thought(a, v, `£${price}? For ${item === 'clothes' ? 'a jacket' : 'that'}?`); return; }
  const tempted = sim.rng.chance(clamp((0.5 + p.spend * 0.4) * pull, 0, 0.95)) && sim.rng.next() < Math.exp(-Math.max(0, st.prices.retailMarkup - 1.35) * 1.6 * p.priceSens);
  if (!tempted || !st.objects.includes(o) || onShelf(o) <= 0) return;
  // ---------- take it off the shelf
  shelfTake(sim, o);
  a.carry = item === 'clothes' ? 'bag' : item;
  let keep = true;
  if (item === 'harness') {
    // step into it on the shop floor, turn, look in the mirror
    ai.task = 'Trying on a harness';
    const w = spotWorld(o, spot);
    yield* stepAside(sim, a, w.x + Math.sin(w.yaw + Math.PI) * 0.9, w.z + Math.cos(w.yaw + Math.PI) * 0.9);
    a.carry = 'none';
    const had = a.harness;
    a.harness = false;
    yield* act(sim, a, 'harness', 6.5);
    a.harness = true;
    yield* act(sim, a, 'mirror', 5);
    keep = sim.rng.chance(0.78);
    if (!keep) { yield* act(sim, a, 'harness', 3); a.harness = had; a.carry = 'harness'; } else { a.harness = had; a.carry = 'harness'; }
  } else if (item === 'shoes') {
    ai.task = 'Trying on shoes';
    const seat = sim.findSpot('change', a, ['sit']) ?? sim.findSpot('seat', a, ['sit']);
    const own = a.shoes;
    if (seat && Math.hypot(spotWorld(seat.o, seat.i).x - a.x, spotWorld(seat.o, seat.i).z - a.z) < 12) {
      yield* useSpot(sim, a, seat.o, seat.i, 'shoes', 7, { task: 'Trying on shoes' });
    } else yield* act(sim, a, 'mirror', 4);
    a.shoes = 'climb';
    yield* act(sim, a, 'mirror', 3.5);
    a.shoes = own;
    keep = sim.rng.chance(0.72);
    a.carry = 'shoes';
  }
  if (item === 'clothes') { ai.task = 'Trying it on'; const w = spotWorld(o, spot); yield* stepAside(sim, a, w.x + Math.sin(w.yaw + Math.PI) * 0.9, w.z + Math.cos(w.yaw + Math.PI) * 0.9); a.carry = 'none'; yield* act(sim, a, 'mirror', 6); keep = sim.rng.chance(0.75); a.carry = 'bag'; }
  const putBack = function* (): G {
    ai.task = 'Putting it back';
    const w = spotWorld(o, spot);
    if (st.objects.includes(o)) { yield* walkTo(sim, a, w.x, w.z, 25); a.yaw = w.yaw; yield* act(sim, a, 'browse', 1.4); shelfPut(sim, o); }
    a.carry = 'none';
  };
  if (!keep) { thought(a, v, 'Not quite the right fit.'); yield* putBack(); return; }
  // ---------- pay
  if (!till || !desk || desk.staff < 0) { sat(v, 'staff', -0.03); thought(a, v, 'Nobody was at the shop till.', 'sad'); yield* putBack(); return; }
  ai.task = 'Paying at the till';
  desk.queue.push(a.id);
  const tw = spotWorld(till, 0), still = stays(sim, till), pos = desk.queue.length - 1;
  if (pos) yield* walkTo(sim, a, tw.x - Math.sin(tw.yaw) * 0.8 * pos, tw.z - Math.cos(tw.yaw) * 0.8 * pos, 25);
  yield* waitUntil(sim, () => !still() || desk.queue[0] === a.id || !desk.queue.includes(a.id), 40);
  if (still()) yield* goSpot(sim, a, tw);
  ai.arrived = true;
  if (still()) setAnim(a, 'desk');
  const ok = (yield* waitUntil(sim, () => !still() || (desk.serving === a.id && desk.serveT >= 3), 40)) && still();
  const qi = desk.queue.indexOf(a.id); if (qi >= 0) desk.queue.splice(qi, 1);
  if (desk.serving === a.id) desk.serving = -1;
  if (!ok) { yield* putBack(); return; }
  sim.income('Retail', price * (sponsoredBy(st, 'arcterrific') ? 1.15 : 1), till);
  sim.count('shopSales');
  v.spent += price;
  (v as any).bag = true;
  a.carry = 'bag';
  sat(v, 'facilities', 0.03);
  sim.sound('cash', a.x, a.z);
  if (brand && sim.rng.chance(0.6)) thought(a, v, `Bought the ${range.name}. ${brand.slogan}.`, 'happy');
  else if (item !== 'chalk') thought(a, v, item === 'shoes' ? 'Treated myself to new shoes.' : item === 'clothes' ? 'New top. I climb a grade harder in it.' : 'My very own harness!', 'happy');
  if (item === 'chalk') a.chalk = true;
  // stow the bag before climbing again
  const lock = sim.findSpot('locker', a);
  if (lock) yield* useSpot(sim, a, lock.o, lock.i, 'browse', 1.6, { task: 'Stashing shopping', carry: 'bag' });
  a.carry = 'none';
}

function* stepAside(sim: Sim, a: Agent, x: number, z: number): G {
  const c = sim.nav.nearestWalkable(x, z, 3);
  if (c) yield* walkTo(sim, a, (c[0] + 0.5) * 0.5, (c[1] + 0.5) * 0.5, 8);
}

/** Retail assistant: fetch a box and refill the emptiest fixture. Returns false if nothing needs doing. */
export function* restock(sim: Sim, a: Agent, below = 0.55): G<boolean> {
  const st = sim.st;
  if (st.autoRestock === false) return false;
  const o = st.objects.filter((q) => OBJ_BY_ID[q.type].sells && onShelf(q) < OBJ_BY_ID[q.type].sells!.slots * below).sort((p, q) => onShelf(p) / OBJ_BY_ID[p.type].sells!.slots - onShelf(q) / OBJ_BY_ID[q.type].sells!.slots)[0];
  if (!o) return false;
  const def = OBJ_BY_ID[o.type], unit = rangeOf(sim, def.sells!.item, o.brand, SHOP_ITEMS[def.sells!.item]).unit;
  if (!sim.canAfford(unit * 4)) return false;
  const ai = a.ai as AgentAI;
  ai.task = `Restocking the ${def.name}`;
  const store = sim.findSpot('holds', a);
  if (store) { const w = spotWorld(store.o, store.i); yield* walkTo(sim, a, w.x, w.z, 40); yield* act(sim, a, 'browse', 2); }
  a.carry = 'box';
  const w = spotWorld(o, 0), there = stays(sim, o);
  if (!(yield* walkTo(sim, a, w.x, w.z, 40)) || !there()) { a.carry = 'none'; return false; }
  faceTo(a, w.x + Math.sin(w.yaw), w.z + Math.cos(w.yaw));
  setAnim(a, 'restock');
  while (onShelf(o) < def.sells!.slots && !ai.leaving && there() && sim.canAfford(unit)) {
    let t = 0; while (t < 0.75) { yield; t += sim.dt; }
    sim.expense('Stock', unit);
    shelfPut(sim, o);
  }
  a.carry = 'none';
  setAnim(a, 'idle');
  ai.staff && (ai.staff.experience += 2);
  return true;
}
