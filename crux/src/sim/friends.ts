// Two friends who drop into your gyms now and then. How often is up to you,
// and you can call them whatever you like: the names are remembered between games.
import { entrancePoints } from './layout';
import type { RNG } from '../util/math';
import type { Sim } from './sim';
import type { GameState, Person } from './types';
import { makePerson } from './create';

export type FriendId = 'puffer' | 'flight';
export interface FriendDef { id: FriendId; name: string; about: string }
export const FRIENDS: FriendDef[] = [
  { id: 'puffer', name: 'Puffer', about: 'The black puffer jacket, the round glasses and the big grin. Good with animals.' },
  { id: 'flight', name: 'Ace', about: 'The leather flight jacket and the bold glasses. Can smell lunch from the car park.' },
];
const KEY = 'crux.friends';
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 24);
export function friendNames(): Record<FriendId, string> {
  const out = Object.fromEntries(FRIENDS.map((f) => [f.id, f.name])) as Record<FriendId, string>;
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); for (const f of FRIENDS) if (typeof s[f.id] === 'string' && tidy(s[f.id])) out[f.id] = tidy(s[f.id]); } catch { /* storage unavailable */ }
  return out;
}
/** Remember a name for every gym, and use it in this one straight away. */
export function renameFriend(id: FriendId, name: string, st?: GameState) {
  const names = friendNames(); names[id] = tidy(name) || FRIENDS.find((f) => f.id === id)!.name;
  try { localStorage.setItem(KEY, JSON.stringify(names)); } catch { /* storage unavailable */ }
  const p = st && friend(st, id); if (p) p.name = names[id];
  return names[id];
}
export type Visits = 'never' | 'rarely' | 'often';
export const VISIT_CHANCE: Record<Visits, number> = { never: 0, rarely: 0.16, often: 0.6 };
export function friendVisits(): Visits { try { const v = localStorage.getItem('crux.friendVisits'); if (v && v in VISIT_CHANCE) return v as Visits; } catch { /* storage unavailable */ } return 'rarely'; }
export function setFriendVisits(v: Visits) { try { localStorage.setItem('crux.friendVisits', v); } catch { /* storage unavailable */ } }
export const friend = (st: GameState, id: FriendId): Person | undefined => st.people.find((p) => p.friend === id);
export const friendName = (st: GameState, id: FriendId) => friend(st, id)?.name ?? friendNames()[id];

export function addFriends(st: GameState, rng: RNG) {
  const names = friendNames(), gid = st.nextId++;
  for (const f of FRIENDS) {
    if (friend(st, f.id)) continue;
    const p = makePerson(st, rng, 'regular', { membership: 'member', age: 31, groupId: gid });
    Object.assign(p, {
      friend: f.id, name: names[f.id], female: false, ability: f.id === 'puffer' ? 4.4 : 3.8, potential: 11, prefBoulder: 0.85, prefRope: 0.85, prefTrain: f.id === 'flight' ? 0.5 : 0.2,
      social: 1, patience: 0.95, fitness: 0.85, spend: f.id === 'flight' ? 0.9 : 0.5, priceSens: 0.1, visitsPerWeek: 5, loyalty: 1, satisfaction: 0.85, visits: 40, memberSince: st.day - 200, lastVisit: st.day - 1, canLead: true, belayCert: true, lapsed: false,
    } satisfies Partial<Person>);
    st.people.push(p);
  }
}
/** Both of them in the gym right now, if they are. */
export const friendAgent = (sim: Sim, id: FriendId) => { const p = friend(sim.st, id); return p && sim.agents.find((a) => a.personId === p.id); };

/** Where the big pan stands, just outside the door, and the places around it. */
export function panAt(st: GameState) {
  const e = entrancePoints(st), side = Math.abs(e.normal.x) > 0, x = e.door.x + e.normal.x * 4.2 + (side ? 0 : 2.3), z = e.door.z + e.normal.z * 4.2 + (side ? 2.3 : 0);
  // the cook has their back to the building, everybody else stands on the street side
  const out = Math.atan2(e.normal.x, e.normal.z);
  return { x, z, place: (i: number) => { const a = i ? out + (i - 3.5) * 0.5 : out + Math.PI - 0.35, r = i ? 1.3 : 0.95; return { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r, yaw: a + Math.PI }; } };
}
