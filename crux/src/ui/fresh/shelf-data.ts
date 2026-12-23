// What goes where on the build shelf. Everything about one kind of place sits together:
// whole rooms, single pieces, walls and the floor that goes under them.
import { OBJECTS } from '../../content/objects';
import { WALL_TYPES } from '../../content/walls';
import type { ZoneType } from '../../sim/types';
import type { PicKind } from './art';

export interface ShelfCat { id: string; name: string; pic: [PicKind, string]; color: string; walls?: string[]; cats?: string[]; objs?: string[]; rooms?: string[]; zones?: ZoneType[] }
export const CATS: ShelfCat[] = [
  { id: 'foryou', name: 'For you', pic: ['objects', 'gold_biner'], color: '#e8a317' },
  { id: 'boulder', name: 'Boulders', pic: ['walls', 'b_overhang'], color: '#e8622c', walls: ['Bouldering'], rooms: ['bp_boulder', 'bp_cave', 'bp_corner'] },
  { id: 'ropes', name: 'Ropes', pic: ['walls', 'r_vertical'], color: '#2f7fd6', walls: ['Roped'], rooms: ['bp_toprope', 'bp_lead', 'bp_auto', 'bp_ropes'], objs: ['rope_store'] },
  { id: 'train', name: 'Training', pic: ['objects', 'weights'], color: '#d8433f', walls: ['Training'], cats: ['Training'], rooms: ['bp_training', 'bp_board', 'bp_yoga'], zones: ['training', 'physio'] },
  { id: 'wow', name: 'Wow', pic: ['objects', 'slide'], color: '#a14bd1', walls: ['The big drop', 'Show-stoppers'], cats: ['Extras', 'Rewards'] },
  { id: 'kids', name: 'Kids', pic: ['objects', 'softplay'], color: '#f0a81f', walls: ['Kids'], cats: ['Kids'], rooms: ['bp_kids'], zones: ['kids'] },
  { id: 'front', name: 'Front desk', pic: ['objects', 'desk'], color: '#d98c1c', cats: ['Reception'], objs: ['first_aid'], rooms: ['bp_reception'], zones: ['reception', 'lobby'] },
  { id: 'food', name: 'Food', pic: ['objects', 'cafe_counter'], color: '#b9582f', cats: ['Café'], rooms: ['bp_cafe', 'bp_pizza'], zones: ['cafe'] },
  { id: 'chill', name: 'Hang out', pic: ['objects', 'sofa'], color: '#8a4fd0', cats: ['Seating', 'Events'], rooms: ['bp_social', 'bp_den', 'bp_games', 'bp_event'], zones: ['social', 'spectator'] },
  { id: 'wash', name: 'Washrooms', pic: ['objects', 'toilet'], color: '#2b9ec4', cats: ['Changing', 'Hygiene'], rooms: ['bp_toilets', 'bp_changing'], zones: ['toilets', 'changing'] },
  { id: 'spa', name: 'Spa', pic: ['objects', 'sauna'], color: '#2f9c95', cats: ['Spa'], rooms: ['bp_spa'], zones: ['spa'] },
  { id: 'shop', name: 'Shop', pic: ['objects', 'shop_shelf'], color: '#259b55', cats: ['Retail'], rooms: ['bp_shop'], zones: ['retail'] },
  { id: 'decor', name: 'Decor', pic: ['objects', 'tree'], color: '#5a9a3c', cats: ['Decor'] },
  { id: 'staff', name: 'Staff room', pic: ['objects', 'staff_table'], color: '#8d6e63', cats: ['Staff'], rooms: ['bp_staff'], zones: ['staff', 'office', 'storage'] },
  { id: 'frame', name: 'Building', pic: ['rooms', 'bp_reception'], color: '#5b6b7c', zones: [] },
];
export const CAT_BY_ID = Object.fromEntries(CATS.map((c) => [c.id, c]));
export const objectsIn = (c: ShelfCat) => OBJECTS.filter((o) => c.cats?.includes(o.cat) && o.id !== 'rope_store' && o.id !== 'first_aid' || c.objs?.includes(o.id));
export const wallsIn = (c: ShelfCat) => WALL_TYPES.filter((w) => c.walls?.includes(w.group));
export const catOfObject = (id: string) => CATS.find((c) => c.id !== 'foryou' && objectsIn(c).some((o) => o.id === id))?.id ?? 'decor';
export const catOfWalls = (group: string) => CATS.find((c) => c.walls?.includes(group))?.id ?? 'boulder';
export const catOfWall = (id: string) => catOfWalls(WALL_TYPES.find((w) => w.id === id)?.group ?? '');

const RK = 'crux.recent';
export type Pick = { k: 'object' | 'wall' | 'room'; id: string };
export function recents(): Pick[] { try { return JSON.parse(localStorage.getItem(RK) ?? '[]'); } catch { return []; } }
export function used(p: Pick) { try { localStorage.setItem(RK, JSON.stringify([p, ...recents().filter((q) => q.id !== p.id)].slice(0, 8))); } catch { /* storage unavailable */ } }
