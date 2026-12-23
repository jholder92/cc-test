// The visiting pop acts, famous climbers and your two friends, modelled one at a time (see /blender/stars.py), and the guitars. They
// turn up now and then, so nothing here is fetched until one is on the way.
import type { RGB } from './appearance';
import { unpack, type Cut, type Packed } from './figure';

export type StarId = 'woodworker' | 'wontiams' | 'nosea' | 'lessissey' | 'squirrel0' | 'squirrel1' | 'squirrel2' | 'squirrel3' | 'gallaghim' | 'freeze' | 'honnyoung' | 'topbo' | 'caldbad' | 'puffer' | 'flight';
interface File { meta: { eye: [number, number, number, number]; mouth: number[] }; [part: string]: unknown }
/** everything of theirs, unpacked: eyes are [x, y, z, radius] */
export interface StarKit { eye: [number, number, number, number]; /** how far forward the face is across the mouth, then how much lower than usual it sits */ mouth: number[]; parts: Record<string, Cut> }
/** how the eyes are made up: how far the lids open, their slant, colour and lashes */
export interface EyeLook { up?: number; low?: number; tilt?: number; lid?: RGB; lash?: number; liner?: number; iris?: number }

const FILES = import.meta.glob<{ default: File }>('../models/stars/*.json');
const kits = new Map<string, StarKit>(), waiting = new Map<string, Promise<boolean>>();
let axes: Record<string, unknown> | null = null;
const read = (name: string) => FILES[`../models/stars/${name}.json`]?.();
/** Fetch what's needed for these people. Answers true once it's all here. */
export function loadStars(who?: string[]): Promise<boolean> {
  const names = who ?? Object.keys(FILES).map((f) => f.split('/').pop()!.replace('.json', ''));
  return Promise.all(names.map((n) => {
    let w = waiting.get(n); if (w) return w;
    w = Promise.resolve(read(n)).then((m) => {
      if (!m) return false;
      if (n === 'guitars') { axes = m.default; return true; }
      const { meta, ...rest } = m.default, parts: Record<string, Cut> = {};
      for (const k in rest) parts[k] = unpack(rest[k] as Packed);
      kits.set(n, { eye: meta.eye, mouth: meta.mouth, parts }); return true;
    }).catch(() => { waiting.delete(n); return false; });
    waiting.set(n, w); return w;
  })).then((all) => all.every(Boolean));
}
export const starKit = (id?: string) => (id ? kits.get(id) : undefined);
export const guitarModels = () => axes;
