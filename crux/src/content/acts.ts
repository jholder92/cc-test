// The pop acts who might turn up when you book one. You don't choose who: that's half the fun.
// Every one is an invented parody with a silly name and made-up songs.
import { guestAppearance, backingAppearance, type Appearance, type GuestLook } from '../character/appearance';
import { GUESTS } from './progression';
import { danceTempo, SONGS } from './songs';

/** What somebody does on stage. */
export type Part = 'sing' | 'stand' | 'guitar' | 'bass' | 'drums' | 'dancer' | 'bigsuit';
/** An instrument they arrive with: model, main colour, second colour. */
export type Axe = [model: 'guitar_semi' | 'guitar_solid' | 'guitar_offset' | 'guitar_single' | 'bass_guitar', main: number, second: number];
export interface Player { name: string; part: Part; look?: GuestLook; axe?: Axe }
export interface PopAct {
  id: string; name: string; what: string; songs: string[]; players: Player[];
  /** outfit colour for any dancers, and the drums and amps */
  color: number; tempo: number; arrives: string; after: string;
}
const RED: Axe = ['guitar_semi', 0xa81e22, 0xefe6d2], WHITE: Axe = ['guitar_solid', 0xefe9dc, 0x8a2a24], BURST: Axe = ['guitar_single', 0xd08a2c, 0xefe6d2], OFFSET: Axe = ['guitar_offset', 0xefe9dc, 0x8a2a24], BLONDE: Axe = ['guitar_semi', 0xc98a3a, 0xefe6d2], BLACK: Axe = ['guitar_solid', 0x1c1d21, 0xefe6d2], BASS: Axe = ['bass_guitar', 0x7a2a1c, 0xefe6d2], BASS2: Axe = ['bass_guitar', 0x2f5f6b, 0xefe6d2];
const dancers = (n: number): Player[] => Array.from({ length: n }, () => ({ name: 'Dancer', part: 'dancer' }));
const drummer: Player = { name: 'Drummer', part: 'drums' };

export const POP_ACTS: PopAct[] = [
  { id: 'woodworker', name: 'Sabrina Woodworker', what: 'Pop star', songs: ['Decaf', 'Please Chalk Please', 'Dovetail', 'Bed Chalk'], color: 0xe79cc4, tempo: 112, players: [{ name: 'Sabrina Woodworker', part: 'sing', look: 'woodworker' }, ...dancers(2)], arrives: 'There is a great deal of pink in the car park.', after: 'The floor will be sparkling until about March.' },
  { id: 'wontiams', name: 'Hayley Won’tiams', what: 'Pop-punk singer', songs: ['Still Into Chalk', 'Misery Biscuits', 'Ain’t It Crimp', 'Hard Tines'], color: 0xe8792a, tempo: 148, players: [{ name: 'Hayley Won’tiams', part: 'sing', look: 'wontiams' }, { name: 'Guitarist', part: 'guitar', axe: BLACK }, { name: 'Bassist', part: 'bass', axe: BASS2 }, drummer], arrives: 'You can see the hair from the bus stop.', after: 'Everybody over thirty needed a sit-down.' },
  { id: 'nosea', name: 'Dua Nosea', what: 'Disco superstar', songs: ['New Gym Rules', 'Hovering', 'Don’t Start Belaying', 'Levitopping'], color: 0x4f6fc0, tempo: 118, players: [{ name: 'Dua Nosea', part: 'sing', look: 'nosea' }, ...dancers(2)], arrives: 'She has asked how far the gym is from the beach.', after: 'Three people have booked a holiday.' },
  { id: 'lessissey', name: 'Lessissey', what: 'Gloomy crooner', songs: ['This Charming Van', 'Girlfriend in a Comma', 'There Is a Light That Needs a New Bulb', 'Heaven Knows I’m Pumped Now'], color: 0x6f8f7a, tempo: 126, players: [{ name: 'Lessissey', part: 'sing', look: 'lessissey' }, { name: 'Guitarist', part: 'guitar', axe: BLONDE }, { name: 'Bassist', part: 'bass', axe: BASS }, drummer], arrives: 'He has brought his own flowers and one long sigh.', after: 'Everybody went home sad, and loved it.' },
  { id: 'squirrels', name: 'The Antarctic Squirrels', what: 'Guitar band', songs: ['I Bet You Look Good on the Crash Mat', 'When the Chalk Goes Down', 'Do I Wanna Clove', 'Fluorescent Adole-sends'], color: 0x23252b, tempo: 134, players: [{ name: 'Alex Turnip', part: 'stand', look: 'squirrel0', axe: OFFSET }, { name: 'Jamie Cooked', part: 'guitar', look: 'squirrel1', axe: BURST }, { name: 'Nick O’Mallet', part: 'bass', look: 'squirrel2', axe: BASS }, { name: 'Matt Heldhold', part: 'drums', look: 'squirrel3' }], arrives: 'Four of them, one small van and a lot of hair oil.', after: 'Leather jackets are up eighty percent.' },
  { id: 'gallaghim', name: 'Yesel Gallaghim', what: 'Britpop songwriter', songs: ['The Wonderful Wall', 'Don’t Look Back in Bangor', 'Half the Holds Away', 'Chalkpagne Supernova'], color: 0x2f3d55, tempo: 88, players: [{ name: 'Yesel Gallaghim', part: 'stand', look: 'gallaghim', axe: RED }, { name: 'Bassist', part: 'bass', axe: BASS2 }, drummer], arrives: 'He would like it known that his brother is not coming.', after: 'The whole gym sang the last chorus three times.' },
  { id: 'freeze', name: 'David Freeze', what: 'Art-rock frontman', songs: ['Once in a While', 'Psycho Climber', 'This Must Be the Pad', 'Cooling Down the House'], color: 0xb4b4ae, tempo: 116, players: [{ name: 'David Freeze', part: 'bigsuit', look: 'freeze' }, { name: 'Bassist', part: 'bass', axe: BASS2 }, { name: 'Guitarist', part: 'guitar', axe: WHITE }, drummer], arrives: 'The suit came through the door first. He followed a moment later.', after: 'People are still wobbling at the knees.' },
];
/** the people of theirs who were modelled one at a time, and whatever else has to be fetched for the night */
export const actFiles = (a: PopAct) => [...a.players.flatMap((p) => p.look ?? []), ...(a.players.some((p) => p.axe) ? ['guitars'] : [])];
export const axeKey = (a: Axe) => `${a[0]}_${a[1].toString(16)}`;
/** every guitar anybody turns up with */
export const AXES: Axe[] = [...new Map(POP_ACTS.flatMap((a) => a.players).filter((p) => p.axe).map((p) => [axeKey(p.axe!), p.axe!])).values()];
export const playerOf = (tag?: string): Player | undefined => { const [kind, id, i] = (tag ?? '').split(':'); return kind === 'act' ? ACT_BY_ID[id]?.players[+i] : undefined; };
/** how fast everybody moves to the song being played */
export const gigTempo = (e: { act?: string; song?: string }): number => { const a = ACT_BY_ID[e.act ?? ''], s = a && SONGS[a.id]?.[a.songs.indexOf(e.song ?? '')]; return s ? danceTempo(s) : a?.tempo ?? 120; };
export const ACT_BY_ID: Record<string, PopAct> = Object.fromEntries(POP_ACTS.map((a) => [a.id, a]));

/** How a visiting star looks. Agents carry a short tag: a climber's id, `act:<act>:<which player>`, and that's enough to dress them. */
export function starAppearance(tag: string, out = true): Appearance | null {
  if (GUESTS[tag]) return guestAppearance(GUESTS[tag].look, out);
  const [kind, id, i] = tag.split(':'), act = ACT_BY_ID[id], p = act?.players[+i];
  if (kind !== 'act' || !p) return null;
  if (p.look) return guestAppearance(p.look);
  return backingAppearance(p.part === 'dancer' ? 'dancer' : 'player', (id.charCodeAt(1) * 31 + id.charCodeAt(3) * 7 + +i * 53) % 997, act.color);
}
