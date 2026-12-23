// Two friends who drop into your gyms now and then. How often is up to you,
// and you can call them whatever you like: the names are remembered between games.
import type { RNG } from '../util/math';
import type { Sim } from './sim';
import type { GameState, Person } from './types';
import { makePerson } from './create';

export type FriendId = 'puffer' | 'flight';
export interface FriendDef { id: FriendId; name: string; about: string }
export const FRIENDS: FriendDef[] = [
  { id: 'puffer', name: 'Ash', about: 'The black puffer jacket, the round glasses and the big grin. Good with animals.' },
  { id: 'flight', name: 'Sam', about: 'The leather flight jacket and the bold glasses. Can smell lunch from the car park.' },
];
/** what they were called at first: a game or a browser that still has these gets the new ones */
const WAS: Record<FriendId, string> = { puffer: 'Puffer', flight: 'Ace' };
const KEY = 'crux.friends';
const tidy = (s: string) => s.replace(/\s+/g, ' ').trim().slice(0, 24);
export function friendNames(): Record<FriendId, string> {
  const out = Object.fromEntries(FRIENDS.map((f) => [f.id, f.name])) as Record<FriendId, string>;
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); for (const f of FRIENDS) if (typeof s[f.id] === 'string' && tidy(s[f.id]) && tidy(s[f.id]) !== WAS[f.id]) out[f.id] = tidy(s[f.id]); } catch { /* storage unavailable */ }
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
/** Games saved under their old names pick up the new ones. */
export function updateNames(st: GameState) { const names = friendNames(); for (const f of FRIENDS) { const p = friend(st, f.id); if (p && p.name === WAS[f.id]) p.name = names[f.id]; } }
/** Both of them in the gym right now, if they are. */
export const friendAgent = (sim: Sim, id: FriendId) => { const p = friend(sim.st, id); return p && sim.agents.find((a) => a.personId === p.id); };
