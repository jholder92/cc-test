// New-game creation: scenario lots, starting layouts, population and staff.
import { addFriends } from './friends';
import { startSteps } from './pace';
import type { GameState, Person, Staff, StaffRole, ZoneType, Prices, ClimbWall, PlacedObject, Partition, MembershipKind } from './types';
import { SCENARIO_BY_ID, ROLE_BY_ID, STAFF_TRAITS, FIRST_NAMES_F, FIRST_NAMES_M, LAST_NAMES, type ScenarioDef } from '../content/progression';
import { OBJ_BY_ID } from '../content/objects';
import { WALL_BY_ID, WALL_PALETTES } from '../content/walls';
import { generateAppearance } from '../character/appearance';
import { RNG, clamp } from '../util/math';
import { canPlaceObject, canPlaceWall, isOwned } from './layout';
import { expandBlueprint } from '../content/blueprints';
import { setWall } from './setting';
import { gradeGives } from '../content/growth';

export const SAVE_VERSION = 1;

/** Chance that a climber of this kind and ability is a competent lead climber. */
export function leadChance(kind: string, ability: number) {
  if (ability < 3) return 0;
  const base = ability >= 6 ? 0.8 : ability >= 4.5 ? 0.6 : 0.35;
  return kind === 'regular' || kind === 'pro' ? Math.min(0.9, base + 0.15) : base;
}

export function defaultPrices(s: ScenarioDef): Prices {
  const k = s.priceTolerance;
  const r = (v: number) => Math.round(v * (0.85 + 0.15 * k));
  return { dayPass: r(14), member: r(58), premium: r(85), youth: r(38), offpeak: r(42), shoeHire: 4, harnessHire: 3, coffee: 3, food: 6, pizza: 9, retailMarkup: 1.35, classIntro: r(28), classKids: r(16), classCoaching: r(35) };
}

export function personName(rng: RNG, female: boolean) {
  return `${rng.pick(female ? FIRST_NAMES_F : FIRST_NAMES_M)} ${rng.pick(LAST_NAMES)}`;
}

export function makePerson(st: GameState, rng: RNG, kind: Person['kind'], opts: { membership?: MembershipKind; abilityMix?: number; age?: number; groupId?: number } = {}): Person {
  const female = rng.chance(kind === 'family' ? 0.55 : 0.45);
  let age: number;
  if (opts.age !== undefined) age = opts.age;
  else if (kind === 'youth') age = rng.int(11, 17);
  else if (kind === 'family') age = rng.int(31, 48);
  else age = Math.round(clamp(rng.gauss(29, 9), 18, 66));
  const mix = opts.abilityMix ?? 1;
  let ability: number;
  switch (kind) {
    case 'beginner': ability = rng.range(0, 1.5); break;
    case 'casual': ability = rng.range(0.3, 3.5) * Math.sqrt(mix); break;
    case 'family': ability = rng.range(0, 2); break;
    case 'youth': ability = rng.range(1, 8) * mix; break;
    case 'pro': ability = rng.range(13.5, 16.5); break;
    default: ability = clamp(Math.abs(rng.gauss(3.6 * mix, 2.4 * mix)) + 0.8, 0.5, 14);
  }
  if (age > 50) ability *= 0.8;
  const p: Person = {
    id: st.nextId++, name: personName(rng, female), age, female, appearanceSeed: rng.int(1, 1e9),
    ability: clamp(ability, 0, 17), potential: clamp(ability + rng.range(1, 6) * (age < 30 ? 1.2 : 0.7), 0, 17),
    prefBoulder: rng.range(0.4, 1), prefRope: rng.range(0, 1), prefTrain: kind === 'regular' || kind === 'pro' ? rng.range(0.1, 0.9) : rng.range(0, 0.3),
    social: rng.range(0.1, 1), patience: rng.range(0.25, 1), fitness: rng.range(0.3, 1), spend: rng.range(0.1, 1), priceSens: rng.range(0.1, 1),
    membership: opts.membership ?? 'none', memberSince: st.day, visitsPerWeek: 0, loyalty: rng.range(0.2, 0.7), satisfaction: 0.7,
    lastVisit: -99, visits: 0, groupId: opts.groupId ?? 0, kind, thoughts: [], sends: 0,
    canLead: leadChance(kind, ability) > rng.next(), belayCert: (ability > 1.5 && rng.chance(0.65)) || (kind === 'regular' && rng.chance(0.8)),
  };
  p.visitsPerWeek = p.membership !== 'none' ? clamp(rng.gauss(2.1, 0.8), 0.6, 5) : rng.range(0.05, 0.4);
  if (kind === 'pro') { p.canLead = true; p.belayCert = true; p.prefTrain = rng.range(0.5, 1); }
  if (p.canLead) p.belayCert = true;
  return p;
}

const TRAITS = STAFF_TRAITS.map((t) => t.id);
export function makeStaff(st: GameState, rng: RNG, role: StaffRole, quality = 0.5): Staff {
  const female = rng.chance(0.48);
  const def = ROLE_BY_ID[role];
  const skill = clamp(rng.gauss(quality, 0.15), 0.1, 0.98);
  const traits: string[] = [];
  if (rng.chance(0.75)) traits.push(rng.pick(TRAITS));
  if (rng.chance(0.25)) { const t = rng.pick(TRAITS); if (!traits.includes(t)) traits.push(t); }
  if (role !== 'setter' && traits.includes('creative')) traits.splice(traits.indexOf('creative'), 1);
  const age = Math.round(clamp(rng.gauss(30, 7), 19, 58));
  return {
    id: st.nextId++, name: personName(rng, female), role, skill, speed: clamp(rng.gauss(0.6, 0.15), 0.25, 1),
    salary: Math.round(def.baseSalary * (0.75 + skill * 0.6)), experience: 0, level: 1 + Math.floor(skill * 2.2), morale: rng.range(0.65, 0.9), fatigue: 0,
    hiredDay: st.day, appearance: generateAppearance(rng.int(1, 1e9), { female, age, staffColor: def.color }), shift: 'all', traits,
  };
}

/** Generate candidate applicants for hiring. */
export function applicants(st: GameState, role: StaffRole, n: number, seed: number) {
  const rng = new RNG(seed);
  const out: Staff[] = [];
  const save = st.nextId;
  for (let i = 0; i < n; i++) out.push(makeStaff(st, rng, role, rng.range(0.3, 0.55 + st.reputation * 0.08)));
  st.nextId = save + n + 1;
  out.forEach((s, i) => (s.id = save + i));
  return out;
}

// ---------------- Starting layouts ----------------
interface Preset {
  entrance: { x: number; z: number; side: 0 | 1 | 2 | 3 };
  zones: { z: ZoneType; x0: number; z0: number; x1: number; z1: number }[];
  parts: { x0: number; z0: number; x1: number; z1: number; doors?: [number, number][] }[]; // straight runs
  walls: { t: string; x: number; z: number; r: number; w: number; c?: string; age?: number }[];
  objs: { t: string; x: number; z: number; r: number }[];
  staff: [StaffRole, number][];
  /** whole rooms: blueprint, corner, rotation */
  rooms?: [string, number, number, number][];
  holdSet?: string;
  wear?: number;
}

const PRESETS: Record<string, Preset> = {
  // 24 x 20 warehouse: ropes down one side, bouldering across the back, shop and pizza by the front
  hackney: {
    entrance: { x: 19, z: 19, side: 2 },
    zones: [
      { z: 'retail', x0: 0, z0: 0, x1: 6, z1: 6 },
      { z: 'training', x0: 0, z0: 6, x1: 6, z1: 11 },
      { z: 'cafe', x0: 0, z0: 11, x1: 11, z1: 20 },
      { z: 'reception', x0: 11, z0: 14, x1: 19, z1: 20 },
    ],
    parts: [],
    walls: [
      { t: 'r_auto8', x: 20, z: 12, r: 1, w: 7, c: '#c8a57a', age: 8 },
      { t: 'r_feature', x: 20, z: 6, r: 1, w: 6, c: '#c8a57a', age: 10 },
      { t: 'l_feature', x: 18, z: 0, r: 1, w: 6, c: '#c8a57a', age: 7 },
      { t: 'b_feature', x: 6, z: 0, r: 0, w: 12, c: '#c8a57a', age: 6 },
    ],
    objs: [
      { t: 'shop_harness', x: 0, z: 0, r: 0 },
      { t: 'shop_shelf', x: 2, z: 0, r: 0 },
      { t: 'shop_chalk', x: 4, z: 0, r: 0 },
      { t: 'shop_counter', x: 1, z: 3, r: 0 },
      { t: 'fingerboard', x: 0, z: 6, r: 3 },
      { t: 'weights', x: 0, z: 8, r: 3 },
      { t: 'pullup', x: 3, z: 8, r: 0 },
      { t: 'desk', x: 13, z: 15, r: 0 },
      { t: 'shoe_rack', x: 16, z: 14, r: 0 },
      { t: 'rope_store', x: 14, z: 12, r: 0 },
      { t: 'noticeboard', x: 18, z: 14, r: 0 },
      { t: 'lockers', x: 11, z: 18, r: 0 },
      { t: 'bench', x: 14, z: 18, r: 0 },
      { t: 'cafe_counter', x: 0, z: 12, r: 0 },
      { t: 'pizza_counter', x: 8, z: 14, r: 1 },
      { t: 'table', x: 5, z: 14, r: 0 },
      { t: 'table', x: 1, z: 17, r: 0 },
      { t: 'table', x: 4, z: 17, r: 1 },
      { t: 'plant', x: 23, z: 19, r: 0 },
      { t: 'plant', x: 0, z: 16, r: 0 },
      { t: 'plant', x: 9, z: 19, r: 0 },
      { t: 'plant', x: 5, z: 5, r: 0 },
      { t: 'fountain', x: 10, z: 12, r: 0 },
      { t: 'first_aid', x: 12, z: 13, r: 0 },
    ],
    staff: [['reception', 0.6], ['setter', 0.6], ['cleaner', 0.55], ['cafe', 0.55], ['chef', 0.6], ['retail', 0.55], ['instructor', 0.5]],
    holdSet: 'macro', wear: 0.1,
  },
  // 16 x 20 under the railway: two walls at the back, a desk by the door
  arch: {
    entrance: { x: 7, z: 19, side: 2 },
    zones: [
      { z: 'reception', x0: 3, z0: 15, x1: 12, z1: 20 },
      { z: 'toilets', x0: 0, z0: 16, x1: 3, z1: 20 },
    ],
    parts: [
      { x0: 0, z0: 16, x1: 3, z1: 16 },
      { x0: 3, z0: 16, x1: 3, z1: 20, doors: [[3, 17]] },
    ],
    walls: [
      { t: 'b_vertical', x: 1, z: 0, r: 0, w: 6, c: '#c8a57a', age: 12 },
      { t: 'b_overhang', x: 8, z: 0, r: 0, w: 6, c: '#2f6f73', age: 9 },
    ],
    objs: [
      { t: 'desk', x: 9, z: 16, r: 1 },
      { t: 'shoe_rack', x: 4, z: 15, r: 0 },
      { t: 'toilet', x: 0, z: 18, r: 2 },
      { t: 'bench', x: 3, z: 8, r: 2 },
      { t: 'fingerboard', x: 14, z: 9, r: 1 },
    ],
    staff: [['reception', 0.5], ['setter', 0.45]],
    holdSet: 'basic', wear: 0.25,
  },
  // 24 x 16 building
  local: {
    entrance: { x: 4, z: 15, side: 2 },
    zones: [
      { z: 'reception', x0: 0, z0: 10, x1: 10, z1: 16 },
      { z: 'changing', x0: 0, z0: 0, x1: 5, z1: 6 },
      { z: 'toilets', x0: 5, z0: 0, x1: 9, z1: 3 },
    ],
    parts: [
      { x0: 5, z0: 3, x1: 5, z1: 6, doors: [[5, 4]] },
      { x0: 0, z0: 6, x1: 5, z1: 6 },
      { x0: 5, z0: 3, x1: 9, z1: 3, doors: [[7, 3]] },
      { x0: 9, z0: 0, x1: 9, z1: 3 },
    ],
    walls: [
      { t: 'b_vertical', x: 10, z: 0, r: 0, w: 6, c: '#8b9096', age: 38 },
      { t: 'b_overhang', x: 16, z: 0, r: 0, w: 6, c: '#3b3f46', age: 31 },
      { t: 'b_slab', x: 19, z: 9, r: 1, w: 5, c: '#c9b08c', age: 45 },
    ],
    objs: [
      { t: 'desk', x: 2, z: 11, r: 0 },
      { t: 'shoe_rack', x: 6, z: 11, r: 0 },
      { t: 'bench', x: 0, z: 0, r: 0 },
      { t: 'bench', x: 2, z: 0, r: 0 },
      { t: 'lockers', x: 0, z: 3, r: 3 },
      { t: 'toilet', x: 5, z: 0, r: 0 },
      { t: 'toilet', x: 6, z: 0, r: 0 },
      { t: 'sink', x: 7, z: 0, r: 0 },
      { t: 'sofa', x: 11, z: 7, r: 2 },
      { t: 'fountain', x: 9, z: 7, r: 0 },
      { t: 'vending', x: 8, z: 7, r: 0 },
      { t: 'plant', x: 0, z: 15, r: 0 },
      { t: 'plant', x: 9, z: 15, r: 0 },
      { t: 'first_aid', x: 9, z: 10, r: 0 },
      { t: 'stretch_mat', x: 13, z: 11, r: 0 },
    ],
    staff: [['reception', 0.5], ['setter', 0.45], ['cleaner', 0.45]],
    holdSet: 'basic', wear: 0.55,
  },
  // 16 x 16
  urban: {
    entrance: { x: 2, z: 15, side: 2 },
    zones: [
      { z: 'reception', x0: 0, z0: 11, x1: 7, z1: 16 },
      { z: 'cafe', x0: 7, z0: 11, x1: 16, z1: 16 },
      { z: 'changing', x0: 0, z0: 6, x1: 4, z1: 11 },
      { z: 'toilets', x0: 13, z0: 6, x1: 16, z1: 11 },
    ],
    parts: [
      { x0: 4, z0: 6, x1: 4, z1: 11, doors: [[4, 8]] },
      { x0: 0, z0: 6, x1: 4, z1: 6 },
      { x0: 13, z0: 6, x1: 13, z1: 11, doors: [[13, 9]] },
      { x0: 13, z0: 6, x1: 16, z1: 6 },
    ],
    walls: [
      { t: 'b_overhang', x: 0, z: 0, r: 0, w: 6, c: '#2b3a55', age: 8 },
      { t: 'b_vertical', x: 6, z: 0, r: 0, w: 5, c: '#e4e2dc', age: 12 },
      { t: 'b_slab', x: 11, z: 0, r: 0, w: 5, c: '#2f6f73', age: 5 },
    ],
    objs: [
      { t: 'desk', x: 1, z: 12, r: 0 },
      { t: 'shoe_rack', x: 4, z: 12, r: 0 },
      { t: 'cafe_counter', x: 10, z: 11, r: 0 },
      { t: 'table', x: 8, z: 14, r: 0 },
      { t: 'table', x: 13, z: 14, r: 0 },
      { t: 'bench', x: 0, z: 9, r: 2 },
      { t: 'lockers', x: 0, z: 7, r: 3 },
      { t: 'toilet', x: 14, z: 6, r: 2 },
      { t: 'toilet', x: 15, z: 6, r: 2 },
      { t: 'sink', x: 14, z: 10, r: 2 },
      { t: 'plant', x: 6, z: 15, r: 0 },
      { t: 'fountain', x: 11, z: 9, r: 2 },
    ],
    staff: [['reception', 0.55], ['setter', 0.55], ['cleaner', 0.5], ['cafe', 0.5]],
    holdSet: 'basic', wear: 0.25,
  },
  // 16 x 16
  community: {
    entrance: { x: 6, z: 15, side: 2 },
    zones: [
      { z: 'reception', x0: 3, z0: 11, x1: 11, z1: 16 },
      { z: 'changing', x0: 0, z0: 11, x1: 3, z1: 16 },
      { z: 'toilets', x0: 11, z0: 11, x1: 16, z1: 16 },
    ],
    parts: [
      { x0: 3, z0: 11, x1: 3, z1: 16, doors: [[3, 13]] },
      { x0: 0, z0: 11, x1: 3, z1: 11 },
      { x0: 11, z0: 11, x1: 11, z1: 16, doors: [[11, 13]] },
      { x0: 11, z0: 11, x1: 16, z1: 11 },
    ],
    walls: [
      { t: 'k_kids', x: 0, z: 0, r: 0, w: 4, c: '#f2c94c', age: 3 },
      { t: 'b_vertical', x: 4, z: 0, r: 0, w: 6, c: '#e4e2dc', age: 3 },
      { t: 'b_slab', x: 10, z: 0, r: 0, w: 6, c: '#c8a57a', age: 3 },
    ],
    objs: [
      { t: 'desk', x: 5, z: 12, r: 0 },
      { t: 'shoe_rack', x: 8, z: 12, r: 0 },
      { t: 'bench', x: 0, z: 14, r: 1 },
      { t: 'toilet', x: 14, z: 14, r: 2 },
      { t: 'toilet', x: 15, z: 14, r: 2 },
      { t: 'sofa', x: 1, z: 7, r: 2 },
      { t: 'fountain', x: 10, z: 10, r: 0 },
      { t: 'plant', x: 3, z: 15, r: 0 },
    ],
    staff: [['reception', 0.45], ['instructor', 0.5]],
    holdSet: 'basic', wear: 0.1,
  },
  // 24 x 16
  comp: {
    entrance: { x: 10, z: 15, side: 2 },
    zones: [
      { z: 'reception', x0: 6, z0: 11, x1: 15, z1: 16 },
      { z: 'changing', x0: 0, z0: 11, x1: 6, z1: 16 },
      { z: 'toilets', x0: 15, z0: 12, x1: 19, z1: 16 },
      { z: 'training', x0: 19, z0: 9, x1: 24, z1: 16 },
    ],
    parts: [
      { x0: 6, z0: 11, x1: 6, z1: 16, doors: [[6, 13]] },
      { x0: 0, z0: 11, x1: 6, z1: 11 },
      { x0: 15, z0: 12, x1: 15, z1: 16, doors: [[15, 14]] },
      { x0: 15, z0: 12, x1: 19, z1: 12 },
    ],
    walls: [
      { t: 'r_vertical', x: 0, z: 0, r: 0, w: 6, c: '#3b3f46', age: 6 },
      { t: 'b_overhang', x: 6, z: 0, r: 0, w: 7, c: '#2b3a55', age: 6 },
      { t: 'b_vertical', x: 13, z: 0, r: 0, w: 5, c: '#8b9096', age: 6 },
      { t: 'b_slab', x: 18, z: 0, r: 0, w: 6, c: '#e4e2dc', age: 6 },
    ],
    objs: [
      { t: 'desk', x: 8, z: 12, r: 0 },
      { t: 'shoe_rack', x: 12, z: 12, r: 0 },
      { t: 'bench', x: 0, z: 15, r: 2 },
      { t: 'bench', x: 3, z: 15, r: 2 },
      { t: 'lockers', x: 0, z: 12, r: 3 },
      { t: 'toilet', x: 16, z: 14, r: 2 },
      { t: 'toilet', x: 17, z: 14, r: 2 },
      { t: 'sink', x: 17, z: 12, r: 0 },
      { t: 'fingerboard', x: 20, z: 13, r: 2 },
      { t: 'fingerboard', x: 22, z: 13, r: 2 },
      { t: 'rope_store', x: 6, z: 9, r: 0 },
      { t: 'sofa', x: 10, z: 9, r: 2 },
    ],
    staff: [['reception', 0.6], ['setter', 0.65], ['setter', 0.55], ['instructor', 0.55], ['cleaner', 0.5]],
    holdSet: 'dual', wear: 0.2,
  },
  // 24 x 24
  // 48 x 24 hall fitted out with one of everything, for free building
  grand: {
    entrance: { x: 24, z: 23, side: 2 },
    // the training hall takes the last bay: two big boards at the back, power down the side
    zones: [], parts: [], walls: [
      { t: 't_spray', x: 52, z: 0, r: 0, w: 4, c: '#c8a57a', age: 4 }, { t: 't_kilter', x: 48, z: 0, r: 0, w: 4, c: '#c8a57a', age: 2 },
      { t: 't_board', x: 50, z: 8, r: 1, w: 3, c: '#c8a57a', age: 3 }, { t: 't_campus', x: 52, z: 12, r: 1, w: 3, c: '#c8a57a', age: 5 },
    ], objs: [{ t: 'bench', x: 50, z: 17, r: 0 }, { t: 'plant', x: 55, z: 17, r: 0 }, { t: 'fountain', x: 55, z: 19, r: 1 }, { t: 'sofa', x: 51, z: 21, r: 0 }, { t: 'tree', x: 47, z: 0, r: 0 }, { t: 'planter', x: 16, z: 17, r: 0 }, { t: 'planter', x: 30, z: 17, r: 0 }, { t: 'tree', x: 19, z: 23, r: 0 }, { t: 'tree', x: 29, z: 23, r: 0 }, { t: 'kiosk', x: 24, z: 17, r: 0 }, { t: 'kiosk', x: 26, z: 17, r: 0 }],
    rooms: [
      ['bp_ropes', 0, 0, 0], ['bp_auto', 14, 0, 0], ['bp_boulder', 22, 0, 0], ['bp_cave', 35, 0, 0],
      ['bp_toilets', 0, 9, 3], ['bp_changing', 0, 16, 3], ['bp_shop', 8, 10, 0], ['bp_den', 9, 19, 0],
      ['bp_reception', 20, 14, 0], ['bp_training', 31, 10, 0], ['bp_games', 32, 19, 0], ['bp_pizza', 41, 15, 1], ['bp_kids', 41, 8, 1],
    ],
    staff: [['reception', 0.6], ['setter', 0.6], ['cleaner', 0.6], ['cleaner', 0.5], ['chef', 0.6], ['retail', 0.55], ['instructor', 0.55]],
    holdSet: 'macro', wear: 0,
  },
  /** nothing at all: the empty sandbox */
  bare: { entrance: { x: 24, z: 23, side: 2 }, zones: [], parts: [], walls: [], objs: [], staff: [], holdSet: 'macro', wear: 0 },
  empty: {
    entrance: { x: 10, z: 23, side: 2 },
    zones: [{ z: 'reception', x0: 6, z0: 19, x1: 16, z1: 24 }],
    parts: [],
    walls: [],
    objs: [{ t: 'desk', x: 9, z: 20, r: 0 }],
    staff: [['reception', 0.5]],
    holdSet: 'basic', wear: 0,
  },
};

export function zonesRect(st: GameState, z: ZoneType, x0: number, z0: number, x1: number, z1: number) {
  for (let zz = z0; zz < z1; zz++) for (let xx = x0; xx < x1; xx++) if (xx >= 0 && zz >= 0 && xx < st.lot.w && zz < st.lot.h) st.zones[zz * st.lot.w + xx] = z;
}

export function newGame(scenarioId: string, opts: { seed?: number; gymName?: string; deposit?: number; sandbox?: { infiniteMoney: boolean; allUnlocked: boolean; difficulty: number } } = {}): { st: GameState; warnings: string[] } {
  const sc = SCENARIO_BY_ID[scenarioId];
  const seed = opts.seed ?? Math.floor(Math.random() * 1e9);
  const rng = new RNG(seed);
  const pw = Math.floor(sc.lot.w / sc.lot.plot), ph = Math.floor(sc.lot.h / sc.lot.plot);
  const owned = new Array(pw * ph).fill(false), locked = new Array(pw * ph).fill(false), plotCost: number[] = [];
  for (const [px, pz] of sc.lot.startPlots) owned[pz * pw + px] = true;
  for (const [px, pz] of sc.lot.locked ?? []) locked[pz * pw + px] = true;
  for (let pz = 0; pz < ph; pz++) for (let px = 0; px < pw; px++) {
    // plots farther from the starting building cost more
    let dmin = 99;
    for (const [sx, sz] of sc.lot.startPlots) dmin = Math.min(dmin, Math.abs(px - sx) + Math.abs(pz - sz));
    plotCost.push(Math.round(sc.lot.plotCost * (1 + 0.25 * Math.max(0, dmin - 1)) / 500) * 500);
  }
  const base = PRESETS[sc.preset] ?? PRESETS.empty, laid = (base.rooms ?? []).map(([id, x, z, r]) => expandBlueprint(id, x, z, r));
  const preset: Preset = laid.length ? { ...base, zones: [...base.zones, ...laid.flatMap((l) => l.zones)], walls: [...base.walls, ...laid.flatMap((l) => l.walls.map((w) => ({ ...w, age: 6 })))], objs: [...laid.flatMap((l) => l.objs), ...base.objs] } : base;
  const ox = Math.min(...sc.lot.startPlots.map((p) => p[0])) * sc.lot.plot;
  const oz = Math.min(...sc.lot.startPlots.map((p) => p[1])) * sc.lot.plot;
  // the preset sits at the back-left of the starting building; any extra depth becomes open
  // floor in front of it, so the entrance moves out to the real front wall
  const startDepth = (Math.max(...sc.lot.startPlots.map((p) => p[1])) + 1) * sc.lot.plot - oz;
  const extraZ = preset.entrance.side === 2 ? Math.max(0, startDepth - (preset.entrance.z + 1)) : 0;
  const sandbox = sc.sandbox ? (opts.sandbox ?? { infiniteMoney: false, allUnlocked: false, difficulty: 1 }) : undefined;
  const st: GameState = {
    version: SAVE_VERSION, scenarioId, gymName: opts.gymName ?? defaultGymName(sc.id), seed, rngState: 0,
    day: 0, minute: 6 * 60 + 50, money: sc.money + (opts.deposit ?? 0), loan: 0,
    lot: { w: sc.lot.w, h: sc.lot.h, plotSize: sc.lot.plot, plotCost, owned, locked, rentPerM2: sc.lot.rent, buildingStyle: sc.style, height: sc.height, entrance: { x: preset.entrance.x + ox, z: preset.entrance.z + oz + extraZ, side: preset.entrance.side } },
    zones: new Array(sc.lot.w * sc.lot.h).fill('none'), floors: [],
    objects: [], walls: [], partitions: [], staff: [], people: [], ledger: [],
    today: emptyDay(0), prices: defaultPrices(sc),
    unlocks: [...new Set([...gradeGives(sc.grade), ...sc.unlocks])], grade: sc.grade,
    contracts: [], milestones: [], reputation: sc.rep, repFactors: {}, satFactors: {},
    marketing: { budget: 0 }, classes: [], events: [], messages: [], dilemmas: [], modifiers: [], objectives: sc.objectives.map((o, i) => ({ id: 'o' + i, ...o })),
    scenarioDone: false,
    stats: { totalVisitors: 0, maxMembers: 0, totalSends: 0, compsHosted: 0, profitableMonths: 0, proVisits: 0, routesSet: 0, classesRun: 0 },
    nextId: 1, setterQueue: [], energyPrice: 1, competitorPressure: scenarioId === 'urban' ? 0.25 : 0.1,
    sandbox, difficulty: sandbox ? sandbox.difficulty : sc.difficulty, holdSet: preset.holdSet ?? 'basic',
    settingPolicy: { cadenceDays: 28, gradeMix: scenarioId === 'comp' ? [0.6, 1, 1.2, 1.3, 1.1] : scenarioId === 'community' ? [2, 1.5, 0.8, 0.3, 0.1] : [1.2, 1.4, 1.1, 0.6, 0.2], auto: true },
    floorDirt: (preset.wear ?? 0) * 0.4, counters: {}, history: { members: [], rep: [], money: [] }, flags: { friends1: 1, walls3: 1, moves2: 1, strips: 1, leadOdds2: 1 },
  };
  st.rngState = rng.state;
  const warnings: string[] = [];
  // the reception area moves forward with the entrance so the desk greets people at the door
  const recep = preset.zones.find((zr) => zr.z === 'reception');
  const inRecep = (x: number, z: number) => !!recep && x >= recep.x0 && x < recep.x1 && z >= recep.z0 && z < recep.z1;
  for (const zr of preset.zones) { const dz = zr === recep ? extraZ : 0; zonesRect(st, zr.z, zr.x0 + ox, zr.z0 + oz + dz, zr.x1 + ox, zr.z1 + oz + dz); }
  for (const p of preset.parts) {
    const doors = new Set((p.doors ?? []).map(([x, z]) => `${x + ox},${z + oz}`));
    if (p.x0 === p.x1) for (let z = p.z0; z < p.z1; z++) st.partitions.push({ x: p.x0 + ox, z: z + oz, dir: 1, door: doors.has(`${p.x0 + ox},${z + oz}`) || undefined });
    else for (let x = p.x0; x < p.x1; x++) st.partitions.push({ x: x + ox, z: p.z0 + oz, dir: 0, door: doors.has(`${x + ox},${p.z0 + oz}`) || undefined });
  }
  for (const l of laid) for (const p of l.parts) {
    const x = p.x + ox, z = p.z + oz;
    if (isOwned(st, x, z) && (p.dir === 0 ? isOwned(st, x, z - 1) : isOwned(st, x - 1, z)) && !st.partitions.some((q) => q.x === x && q.z === z && q.dir === p.dir)) st.partitions.push({ x, z, dir: p.dir, door: p.door || undefined, window: p.window || undefined });
  }
  // washrooms get a wall on any side left open to the gym
  if (!laid.length) for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) for (const dir of [0, 1] as const) {
    const px = dir ? x - 1 : x, pz = dir ? z : z - 1;
    if (!isOwned(st, x, z) || !isOwned(st, px, pz)) continue;
    const a = st.zones[z * st.lot.w + x], b = st.zones[pz * st.lot.w + px];
    if (a === b || !(['toilets', 'changing'].includes(a) || ['toilets', 'changing'].includes(b)) || st.partitions.some((q) => q.x === x && q.z === z && q.dir === dir)) continue;
    st.partitions.push({ x, z, dir });
  }
  for (const w of preset.walls) {
    const chk = canPlaceWall(st, w.t, w.x + ox, w.z + oz, w.r, w.w);
    if (!chk.ok) { warnings.push(`wall ${w.t}: ${chk.reason}`); continue; }
    const cw: ClimbWall = { id: st.nextId++, type: w.t, x: w.x + ox, z: w.z + oz, rot: w.r, width: w.w, color: w.c ?? WALL_PALETTES[0].color, condition: 1 - (preset.wear ?? 0) * 0.6, safety: 0.9, routes: [], builtDay: -(w.age ?? 0) * 10, usesToday: 0, lastInspectDay: 0 };
    st.walls.push(cw);
  }
  for (const o0 of preset.objs) {
    const o = inRecep(o0.x, o0.z) ? { ...o0, z: o0.z + extraZ } : o0;
    const chk = canPlaceObject(st, o.t, o.x + ox, o.z + oz, o.r);
    if (!chk.ok) { warnings.push(`obj ${o.t}@${o.x},${o.z}: ${chk.reason}`); continue; }
    st.objects.push(newObject(st, o.t, o.x + ox, o.z + oz, o.r, preset.wear ?? 0));
  }
  for (const [role, q] of preset.staff) { const s = makeStaff(st, rng, role, q); s.hiredDay = -rng.int(20, 400); s.experience = rng.int(50, 400); st.staff.push(s); }
  // routes: older layouts have stale routes
  for (const w of st.walls) {
    const age = preset.walls.find((p) => p.t === w.type)?.age ?? 0;
    setWall(st, w, st.staff.find((s) => s.role === 'setter') ?? null, rng, -Math.round(age * (0.4 + rng.next() * 0.6)));
    for (const r of w.routes) { r.wear = clamp((preset.wear ?? 0) * rng.range(0.5, 1.2), 0, 0.9); r.setDay = -rng.int(Math.round(age * 0.3), Math.max(1, age)); }
  }
  // starting membership base
  addFriends(st, rng);
  for (let i = Math.min(2, sc.members); i < sc.members; i++) {
    const kind = rng.chance(0.12) ? 'youth' : 'regular';
    const p = makePerson(st, rng, kind as Person['kind'], { membership: kind === 'youth' ? 'youth' : 'member', abilityMix: sc.abilityMix });
    p.memberSince = -rng.int(10, 600); p.visits = rng.int(5, 200); p.lastVisit = -rng.int(1, 6); p.loyalty = rng.range(0.4, 0.9);
    st.people.push(p);
  }
  st.floors = []; startSteps(st);
  st.stats.maxMembers = sc.members;
  // enough hire shoes for the size of the place, with room to want a few more
  const PAIRS: Record<string, number> = { local: 14, hackney: 24, urban: 24, comp: 30, community: 12, sandbox: 60 };
  for (const o of st.objects) if (o.type === 'shoe_rack' && PAIRS[sc.id]) o.stock = PAIRS[sc.id];
  st.messages.push({ id: st.nextId++, day: 0, minute: st.minute, kind: 'info', title: `Welcome to ${st.gymName}`, body: sc.desc, read: false });
  return { st, warnings };
}

export function newObject(st: GameState, type: string, x: number, z: number, rot: number, wear = 0): PlacedObject {
  void OBJ_BY_ID;
  return { id: st.nextId++, type, x, z, rot, condition: 1 - wear * 0.5, dirt: wear * 0.3, builtDay: st.day, uses: 0, usesToday: 0, revenue: 0 };
}

export function newWall(st: GameState, type: string, x: number, z: number, rot: number, width: number, color: string): ClimbWall {
  void WALL_BY_ID;
  return { id: st.nextId++, type, x, z, rot, width, color, condition: 1, safety: 1, routes: [], builtDay: st.day, usesToday: 0, lastInspectDay: st.day };
}

export function emptyDay(day: number) {
  return { day, income: {}, expense: {}, visitors: 0, newMembers: 0, cancellations: 0, members: 0, satisfaction: 0, reputation: 0, peakOccupancy: 0 };
}

function defaultGymName(id: string) {
  return ({ arch: 'Archway Boulders', hackney: 'Hackney Climbing Works', local: 'The Boulder Shed', urban: 'The Old Church', mega: 'Summit Central', comp: 'Apex Performance Centre', community: 'Hilltown Climbing Hub', sandbox: 'Dream Crag', sandbox_empty: 'Blank Slate' } as Record<string, string>)[id] ?? 'My Climbing Gym';
}
export type { Partition };
