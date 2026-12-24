// Persistent saves in localStorage (compressed via a compact JSON form of
// routes) with an autosave slot and manual slots.
import { pack, unpack } from './pack';
import { addFriends, updateNames } from './friends';
import type { GameState } from './types';
import { SAVE_VERSION, leadChance } from './create';
import { GYM_GRADES, gradeGives } from '../content/growth';
import { fillStrips, setWall } from './setting';
import { RNG } from '../util/math';
import { rethink } from '../climbing/routes';
import { wallFrame } from '../climbing/wallFrame';
import { WALL_BY_ID } from '../content/walls';
import { EVENT_WAS } from '../content/progression';

const PREFIX = 'crux.save.';
export interface SaveMeta { slot: string; gymName: string; scenarioId: string; day: number; money: number; reputation: number; savedAt: number; members: number }

export function migrate(st: any): GameState {
  st.version ??= 1;
  st.floorDirt ??= 0;
  st.counters ??= {};
  st.history ??= { members: [], rep: [], money: [] };
  st.flags ??= {};
  // the protest used to be a decision that hung about for days
  if (st.town?.protest) { delete st.town.protest; st.dilemmas = (st.dilemmas ?? []).filter((d: any) => d.defId !== 'protest'); st.modifiers = (st.modifiers ?? []).filter((m: any) => m.id !== 'protest'); }
  for (const s of st.staff ?? []) if (!Number.isFinite(s.morale)) s.morale = 0.7; // chefs used to lose theirs overnight
  st.settingPolicy.auto ??= true;
  st.prices.pizza ??= 9;
  // the two-storey hangboard tower was dropped: refund any that were built
  for (const o of (st.objects ?? []).filter((o: any) => o.type === 'mezzanine')) { st.objects.splice(st.objects.indexOf(o), 1); st.money += 4800; }
  // so were the DJ and podcast booths
  for (const [t, back] of [['dj_booth', 3200], ['podcast', 3900]] as const) for (const o of (st.objects ?? []).filter((o: any) => o.type === t)) { st.objects.splice(st.objects.indexOf(o), 1); st.money += back; }
  // some visitors go by other names now, and bookings go with them
  for (const e of st.events ?? []) e.type = EVENT_WAS[e.type] ?? e.type;
  for (const [was, now] of Object.entries(EVENT_WAS)) { const k = 'lastEv:' + was; if (st.flags?.[k] !== undefined) { st.flags['lastEv:' + now] = st.flags[k]; delete st.flags[k]; } }
  // older saves made almost nobody a lead climber: re-roll once with the current odds
  if (!st.flags.leadOdds2) {
    for (const p of st.people ?? []) {
      const h = ((p.id * 2654435761) >>> 0) / 4294967296;
      if (!p.canLead && h < leadChance(p.kind, p.ability)) { p.canLead = true; p.belayCert = true; }
    }
    st.flags.leadOdds2 = 1;
  }
  // research became grades, courses and improvements: keep everything already earned
  if (st.research) {
    st.unlocks = [...st.research.done]; if (st.research.active) st.unlocks.push(st.research.active.id);
    st.grade = Math.max(1, ...GYM_GRADES.filter((g) => g.n <= Math.round(st.reputation + 0.6)).map((g) => g.n));
    st.unlocks = [...new Set([...st.unlocks, ...gradeGives(st.grade)])]; delete st.research;
  }
  // some walls changed height or became proper training boards: put fresh routes on them
  if (!st.flags.walls3) {
    for (const w of st.walls ?? []) if (['l_feature', 'r_vertical', 'r_slab', 't_campus', 't_board', 't_kilter', 't_spray'].includes(w.type)) setWall(st, w, null, new RNG(w.id * 77 + 5));
    st.flags.walls3 = 1;
  }
  // climbers got better technique: the moves on routes that are already up are worked out again
  if (!st.flags.moves2) {
    for (const w of st.walls ?? []) if (WALL_BY_ID[w.type]) for (const r of w.routes ?? []) rethink(r, WALL_BY_ID[w.type], wallFrame(w).shape, w.id);
    st.flags.moves2 = 1;
  }
  // every strip of wall now has a few routes on it, each in its own colour
  if (!st.flags.strips) {
    for (const w of st.walls ?? []) if (WALL_BY_ID[w.type] && w.routes?.length) fillStrips(st as GameState, w, new RNG(w.id * 53 + 11));
    st.flags.strips = 1;
  }
  // your two friends join any gym that was started before they turned up
  if (!st.flags.friends1) { addFriends(st, new RNG(st.seed + 91)); st.flags.friends1 = 1; }
  updateNames(st);
  // the lunch event was taken out: forget one that was waiting for an answer
  st.dilemmas = (st.dilemmas ?? []).filter((d: { defId: string }) => d.defId !== 'paella'); st.modifiers = (st.modifiers ?? []).filter((m: { label: string }) => m.label !== 'That paella');
  // land next to the railway arch got much cheaper
  if (st.scenarioId === 'arch' && !st.flags.land1) { st.lot.plotCost = st.lot.plotCost.map((c: number) => Math.min(c, Math.max(1000, Math.round((c * 0.34) / 500) * 500))); st.flags.land1 = 1; }
  st.version = SAVE_VERSION;
  return st as GameState;
}

export function saveGame(st: GameState, slot: string) {
  // five decimal places is a hundredth of a millimetre: nobody will miss the rest
  const data = pack(JSON.stringify(st, (k, v) => (k.startsWith('_') ? undefined : typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e5) / 1e5 : v)));
  const meta: SaveMeta = { slot, gymName: st.gymName, scenarioId: st.scenarioId, day: st.day, money: Math.round(st.money), reputation: st.reputation, savedAt: Date.now(), members: st.people.filter((p) => p.membership !== 'none').length };
  try {
    localStorage.setItem(PREFIX + slot, data);
    localStorage.setItem(PREFIX + slot + '.meta', JSON.stringify(meta));
    return true;
  } catch { // storage full. Never make room by throwing away somebody's save: say so, and let them choose
    return false;
  }
}

/** The game as it would come back from a save, without needing one. */
export const copyGame = (st: GameState): GameState => migrate(JSON.parse(JSON.stringify(st, (k, v) => (k.startsWith('_') ? undefined : v))));
export function loadGame(slot: string): GameState | null {
  try {
    const s = localStorage.getItem(PREFIX + slot);
    return s ? migrate(JSON.parse(unpack(s))) : null;
  } catch { return null; }
}

export function listSaves(): SaveMeta[] {
  const out: SaveMeta[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith(PREFIX) && k.endsWith('.meta')) { try { out.push(JSON.parse(localStorage.getItem(k)!)); } catch { /* skip */ } }
    }
  } catch { /* storage unavailable */ }
  return out.sort((a, b) => b.savedAt - a.savedAt);
}
export function deleteSave(slot: string) { try { localStorage.removeItem(PREFIX + slot); localStorage.removeItem(PREFIX + slot + '.meta'); } catch { /* storage unavailable */ } }

const PROG = 'crux.progress';
export function scenarioProgress(): Record<string, number> { try { return JSON.parse(localStorage.getItem(PROG) ?? '{}'); } catch { return {}; } }
export function recordScenarioStars(id: string, stars: number) {
  const p = scenarioProgress();
  if ((p[id] ?? 0) < stars) { p[id] = stars; try { localStorage.setItem(PROG, JSON.stringify(p)); } catch { /* storage unavailable */ } }
}
