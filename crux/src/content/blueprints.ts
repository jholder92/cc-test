// Ready-made rooms and bays. Everything is laid out with the back of the piece at
// z = 0 (it goes against a wall) and the open side facing +z, in metres.
import type { ZoneType } from '../sim/types';
import { localToWorldXZ, worldSize } from '../climbing/wallGeometry';
import { wallFootprint } from '../climbing/wallFrame';
import { OBJ_BY_ID } from './objects';

export interface BpObj { t: string; x: number; z: number; r: number }
export interface BpWall { t: string; x: number; z: number; r: number; w: number; c?: string }
export interface BpZone { z: ZoneType; x0: number; z0: number; x1: number; z1: number }
export interface BpPart { x: number; z: number; dir: 0 | 1; door?: boolean; window?: boolean }
export interface Blueprint {
  id: string; name: string; group: string; desc: string; w: number; d: number;
  objs: BpObj[]; walls: BpWall[]; zones: BpZone[]; parts?: BpPart[]; custom?: boolean;
}

const PLY = '#c8a57a';
const o = (t: string, x: number, z: number, r = 0): BpObj => ({ t, x, z, r });
const w = (t: string, x: number, z: number, wd: number, r = 0, c = PLY): BpWall => ({ t, x, z, r, w: wd, c });
/** Partition run on grid edges; doors given as positions along it. */
const run = (x0: number, z0: number, x1: number, z1: number, doors: number[] = [], win: number[] = []): BpPart[] => {
  const out: BpPart[] = [];
  if (z0 === z1) for (let x = x0; x < x1; x++) out.push({ x, z: z0, dir: 0, door: doors.includes(x) || undefined, window: win.includes(x) || undefined });
  else for (let z = z0; z < z1; z++) out.push({ x: x0, z, dir: 1, door: doors.includes(z) || undefined, window: win.includes(z) || undefined });
  return out;
};

export const BLUEPRINTS: Blueprint[] = [
  // ---------------- climbing
  { id: 'bp_boulder', name: 'Bouldering Bay', group: 'Climbing', desc: 'A faceted feature wall with deep mats, and benches facing it.', w: 12, d: 8, zones: [], walls: [w('b_feature', 0, 0, 12)], objs: [o('bench', 1, 7, 2), o('bench', 5, 7, 2), o('plant', 11, 7), o('bench', 8, 7, 2)] },
  { id: 'bp_cave', name: 'The Cave', group: 'Climbing', desc: 'Steep 45° cave next to an overhang. Strong climbers will live here.', w: 11, d: 8, zones: [], walls: [w('b_steep', 0, 0, 5), w('b_overhang', 5, 0, 6)], objs: [o('bench', 1, 7, 2)] },
  { id: 'bp_corner', name: 'Corner Boulder', group: 'Climbing', desc: 'Slab and overhang meeting in the corner of the room, one big mat.', w: 11, d: 11, zones: [], walls: [w('b_overhang', 5, 0, 6), w('b_slab', 0, 6, 5, 3)], objs: [] },
  { id: 'bp_toprope', name: 'Top-Rope Bay', group: 'Climbing', desc: 'Feature top-rope wall, harness rail and somewhere to wait for your turn.', w: 9, d: 7, zones: [], walls: [w('r_feature', 0, 0, 8)], objs: [o('rope_store', 2, 6, 2), o('bench', 5, 6, 2)] },
  { id: 'bp_lead', name: 'Lead Bay', group: 'Climbing', desc: 'Nearly ten metres of lead climbing with room for belayers to move.', w: 8, d: 8, zones: [], walls: [w('l_feature', 0, 0, 8)], objs: [o('rope_store', 0, 7, 2), o('bench', 4, 7, 2)] },
  { id: 'bp_auto', name: 'Auto-Belay Bay', group: 'Climbing', desc: 'Four auto-belays for people climbing alone, with a bench behind.', w: 8, d: 6, zones: [], walls: [w('r_auto8', 0, 0, 7)], objs: [o('bench', 2, 5, 2), o('fountain', 7, 5, 2)] },
  { id: 'bp_ropes', name: 'Rope Hall', group: 'Climbing', desc: 'Lead and top-rope side by side with a shared belay floor.', w: 14, d: 8, zones: [], walls: [w('l_feature', 0, 0, 6), w('r_feature', 6, 0, 8)], objs: [o('rope_store', 6, 7, 2), o('bench', 10, 7, 2), o('bench', 2, 7, 2)] },
  { id: 'bp_kids', name: 'Kids’ Corner', group: 'Climbing', desc: 'Low wall, soft play and a sofa for grown-ups.', w: 7, d: 7, zones: [{ z: 'kids', x0: 0, z0: 3, x1: 3, z1: 7 }], walls: [w('k_kids', 0, 0, 6)], objs: [o('softplay', 0, 4), o('sofa', 4, 6, 2)] },
  // ---------------- training
  { id: 'bp_training', name: 'Training Corner', group: 'Training', desc: 'Hangboard, pull-up bar, weights and mats on a timber floor.', w: 8, d: 5, zones: [{ z: 'training', x0: 0, z0: 0, x1: 8, z1: 5 }], walls: [], objs: [o('fingerboard', 0, 0), o('pullup', 2, 0), o('weights', 5, 0), o('stretch_mat', 1, 3), o('stretch_mat', 4, 3)] },
  { id: 'bp_board', name: 'Board Room', group: 'Training', desc: 'System board, campus board and hangboard for the obsessed.', w: 8, d: 7, zones: [], walls: [w('t_board', 0, 0, 3), w('t_campus', 3, 0, 2)], objs: [o('fingerboard', 5, 0), o('bench', 5, 5, 2)] },
  { id: 'bp_yoga', name: 'Yoga Corner', group: 'Training', desc: 'A yoga studio with a plant at each end.', w: 7, d: 4, zones: [], walls: [], objs: [o('plant', 0, 0), o('yoga', 1, 0), o('plant', 6, 0)] },
  { id: 'bp_spa', name: 'The Spa', group: 'Facilities', desc: 'A room of its own: cubicles to get changed in, a sauna, a cold plunge and loungers to recover on.', w: 9, d: 6, zones: [{ z: 'spa', x0: 0, z0: 0, x1: 9, z1: 6 }], walls: [], objs: [o('spa_change', 0, 0), o('plant', 2, 0), o('sauna', 6, 0), o('cold_plunge', 3, 0), o('spa_lounger', 5, 4, 2), o('plant', 8, 5)], parts: [...run(0, 6, 9, 6, [2]), ...run(9, 0, 9, 6), ...run(0, 0, 0, 6), ...run(0, 0, 9, 0)] },
  // ---------------- front of house
  { id: 'bp_reception', name: 'Reception', group: 'Front of house', desc: 'Desk, shoe hire, lockers and a noticeboard: everything a visitor needs first.', w: 9, d: 5, zones: [{ z: 'reception', x0: 0, z0: 0, x1: 9, z1: 5 }], walls: [], objs: [o('desk', 0, 0), o('shoe_rack', 4, 0), o('lockers', 6, 0), o('plant', 8, 0), o('noticeboard', 7, 3)] },
  { id: 'bp_shop', name: 'Gear Shop', group: 'Front of house', desc: 'Shoes, harnesses, chalk and clothes on real shelves, with a till. Needs shop staff.', w: 7, d: 6, zones: [{ z: 'retail', x0: 0, z0: 0, x1: 7, z1: 6 }], walls: [], objs: [o('shop_harness', 0, 0), o('shop_shelf', 2, 0), o('shop_chalk', 4, 0), o('plant', 6, 0), o('shop_clothes', 1, 4), o('shop_counter', 5, 3, 1)] },
  { id: 'bp_cafe', name: 'Coffee Corner', group: 'Front of house', desc: 'Counter and two tables. Needs a barista.', w: 8, d: 6, zones: [{ z: 'cafe', x0: 0, z0: 0, x1: 8, z1: 6 }], walls: [], objs: [o('cafe_counter', 0, 0), o('table', 5, 0), o('table', 5, 3), o('plant', 7, 5), o('table', 1, 4)] },
  { id: 'bp_pizza', name: 'Pizza Corner', group: 'Front of house', desc: 'Wood-fired oven and tables to share at. Needs a pizza chef.', w: 9, d: 7, zones: [{ z: 'cafe', x0: 0, z0: 0, x1: 9, z1: 7 }], walls: [], objs: [o('pizza_counter', 0, 0), o('table', 5, 0), o('table', 1, 4), o('table', 4, 4), o('table', 7, 4), o('plant', 8, 0)] },
  { id: 'bp_social', name: 'Social Corner', group: 'Front of house', desc: 'Sofas, a table and plants. A place to hang about and chat.', w: 7, d: 5, zones: [{ z: 'social', x0: 0, z0: 0, x1: 7, z1: 5 }], walls: [], objs: [o('sofa', 0, 0), o('plant', 3, 0), o('sofa', 4, 0), o('table', 2, 2), o('plant', 6, 4)] },
  { id: 'bp_den', name: 'Chill-Out Den', group: 'Front of house', desc: 'Sofa, beanbags, guidebooks and a tree. People will need telling to go home.', w: 7, d: 5, zones: [{ z: 'social', x0: 0, z0: 0, x1: 7, z1: 5 }], walls: [], objs: [o('bookshelf', 0, 0), o('sofa', 2, 0), o('lamp', 5, 0), o('tree', 6, 0), o('beanbags', 0, 3), o('table', 4, 2)] },
  { id: 'bp_games', name: 'Games Corner', group: 'Front of house', desc: 'Table football, two arcade cabinets and somewhere to flop.', w: 7, d: 5, zones: [{ z: 'social', x0: 0, z0: 0, x1: 7, z1: 5 }], walls: [], objs: [o('arcade', 0, 0), o('arcade', 1, 0), o('tree', 6, 0), o('foosball', 4, 1), o('beanbags', 0, 3)] },
  // ---------------- back of house
  { id: 'bp_toilets', name: 'Toilets', group: 'Facilities', desc: 'Three cubicles and sinks behind a partition.', w: 6, d: 4, zones: [{ z: 'toilets', x0: 0, z0: 0, x1: 6, z1: 4 }], walls: [], objs: [o('toilet', 0, 0), o('toilet', 1, 0), o('toilet', 2, 0), o('sink', 4, 0)], parts: [...run(0, 4, 6, 4, [3, 4]), ...run(6, 0, 6, 4), ...run(0, 0, 0, 4), ...run(0, 0, 6, 0)] },
  { id: 'bp_changing', name: 'Changing Room', group: 'Facilities', desc: 'Lockers, benches and showers with a door.', w: 7, d: 5, zones: [{ z: 'changing', x0: 0, z0: 0, x1: 7, z1: 5 }], walls: [], objs: [o('lockers', 0, 0), o('lockers', 2, 0), o('shower', 5, 0), o('shower', 6, 0), o('bench', 1, 3), o('bench', 3, 3)], parts: [...run(0, 5, 7, 5, [5, 6]), ...run(7, 0, 7, 5), ...run(0, 0, 0, 5), ...run(0, 0, 7, 0)] },
  { id: 'bp_staff', name: 'Staff Room', group: 'Facilities', desc: 'Table, first aid and a manager’s desk. Staff come back from breaks happier.', w: 6, d: 4, zones: [{ z: 'staff', x0: 0, z0: 0, x1: 3, z1: 4 }, { z: 'office', x0: 3, z0: 0, x1: 6, z1: 4 }], walls: [], objs: [o('staff_table', 0, 1), o('office_desk', 4, 0), o('first_aid', 3, 0), o('plant', 5, 3)], parts: [...run(0, 4, 6, 4, [2], [0, 4]), ...run(6, 0, 6, 4)] },
  { id: 'bp_event', name: 'Event Seating', group: 'Facilities', desc: 'Two banks of raised seating and a trophy cabinet for comp nights.', w: 11, d: 4, zones: [], walls: [], objs: [o('bleacher', 0, 0), o('bleacher', 6, 0), o('trophy', 4, 0)] },
];
export const BLUEPRINT_GROUPS = ['Climbing', 'Front of house', 'Facilities', 'Training', 'My blueprints'];

/** Lay a blueprint down with its corner at (x, z), turned by `rot`. */
export function expandBlueprint(id: string, x: number, z: number, rot: number) {
  const b = BLUEPRINTS.find((q) => q.id === id)!, pl = { x, z, rot, w: b.w, d: b.d };
  const place = (ix: number, iz: number, ir: number, iw: number, d: number) => {
    const own = worldSize({ rot: ir, w: iw, d }), c = localToWorldXZ(pl, ix + own.w / 2, iz + own.d / 2), r = (rot + ir) & 3, sz = worldSize({ rot: r, w: iw, d });
    return { x: Math.round(c.x - sz.w / 2), z: Math.round(c.z - sz.d / 2), r };
  };
  return {
    walls: b.walls.map((q) => ({ t: q.t, w: q.w, c: q.c, ...place(q.x, q.z, q.r, q.w, wallFootprint(q.t, q.w).d) })),
    objs: b.objs.map((q) => ({ t: q.t, ...place(q.x, q.z, q.r, OBJ_BY_ID[q.t].w, OBJ_BY_ID[q.t].d) })),
    zones: b.zones.map((q) => { const p = localToWorldXZ(pl, q.x0, q.z0), e = localToWorldXZ(pl, q.x1, q.z1); return { z: q.z, x0: Math.min(p.x, e.x), z0: Math.min(p.z, e.z), x1: Math.max(p.x, e.x), z1: Math.max(p.z, e.z) }; }),
    parts: (b.parts ?? []).map((q) => { const p = localToWorldXZ(pl, q.x, q.z), e = localToWorldXZ(pl, q.x + (q.dir ? 0 : 1), q.z + (q.dir ? 1 : 0)); return { x: Math.round(Math.min(p.x, e.x)), z: Math.round(Math.min(p.z, e.z)), dir: (Math.abs(p.z - e.z) < 0.01 ? 0 : 1) as 0 | 1, door: q.door, window: q.window }; }),
  };
}
