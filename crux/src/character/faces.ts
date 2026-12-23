// The faces and haircuts everybody else is made from (see /blender/heads.py). Each is shaped once and takes on the
// person's own skin and hair colour, so a dozen faces and a rack of haircuts make a whole crowd.
import type { Appearance } from './appearance';
import { unpack, type Cut, type Packed } from './figure';
import type { StarKit } from './starParts';

const FACES = import.meta.glob<Record<string, unknown>>('../models/faces/*.json', { eager: true, import: 'default' });
const HAIR = import.meta.glob<Record<string, Packed>>('../models/hair/*.json', { eager: true, import: 'default' });
const HATS = import.meta.glob<Record<string, Packed>>('../models/hats/*.json', { eager: true, import: 'default' });
const kits = new Map<string, StarKit>(), cuts = new Map<string, Record<string, Cut>>();
const open = (d: Record<string, unknown>) => { const parts: Record<string, Cut> = {}; for (const k in d) if (k !== 'meta') parts[k] = unpack(d[k] as Packed); return parts; };

export type FaceId = 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'f1' | 'f2' | 'f3' | 'f4' | 'f5' | 'k1';
/** which face somebody has: always the same one for the same person */
export function faceFor(ap: Appearance): FaceId {
  if (ap.face) return ap.face;
  const { age, female } = ap.body, n = Math.abs(ap.seed * 31 + 7 + (ap.seed >> 5));
  if (age < 13) return 'k1';
  if (age > 50) return female ? 'f5' : 'm5';
  return `${female ? 'f' : 'm'}${1 + (n % 4)}` as FaceId;
}
export function faceKit(id: FaceId): StarKit {
  let k = kits.get(id); if (k) return k;
  const d = FACES[`../models/faces/${id}.json`], meta = d.meta as StarKit; k = { eye: meta.eye, mouth: meta.mouth, parts: open(d) }; kits.set(id, k); return k;
}
export function haircut(style: string): Record<string, Cut> | undefined {
  let c = cuts.get(style); if (c) return c;
  const d = HAIR[`../models/hair/${style}.json`]; if (!d) return undefined;
  c = open(d); cuts.set(style, c); return c;
}
export function hat(name: string): Record<string, Cut> {
  let c = cuts.get('/' + name); if (!c) cuts.set('/' + name, c = open(HATS[`../models/hats/${name}.json`]));
  return c;
}
