import { RNG } from '../util/math';
import type { BodyParams } from './skeletonDef';

export type RGB = [number, number, number];
export type HairStyle = 'short' | 'buzz' | 'crop' | 'long' | 'ponytail' | 'bun' | 'curly' | 'bob' | 'bald' | 'braid' | 'swept' | 'tidy' | 'waves';
export type TopStyle = 'tee' | 'tank' | 'longsleeve' | 'hoodie' | 'sportsbra' | 'staff';
export type BottomStyle = 'shorts' | 'leggings' | 'trousers' | 'climbpants' | 'joggers';
export type Headwear = 'none' | 'beanie' | 'headband' | 'cap';

export interface Appearance {
  seed: number;
  body: BodyParams;
  skin: RGB;
  lip: RGB;
  eye: RGB;
  hair: RGB;
  hairStyle: HairStyle;
  facialHair: 'none' | 'stubble' | 'beard' | 'moustache';
  top: TopStyle;
  topColor: RGB;
  topAccent: RGB;
  bottom: BottomStyle;
  bottomColor: RGB;
  streetShoe: RGB;
  climbShoe: RGB;
  climbShoeAccent: RGB;
  headwear: Headwear;
  headwearColor: RGB;
  glasses: boolean;
  chalkBag: RGB;
  /** use the clothing colours exactly as given (named guests) */
  exact?: boolean;
  /** dressed for the spa: swimwear and bare feet */
  swim?: boolean;
  /** outdoor jackets, taken off to climb */
  coat?: 'puffer' | 'flight';
  brow?: [number, number, number];
  /** frame shape when `glasses` is on */
  frames?: 'wire' | 'bold';
  smile?: 'open' | 'wide';
  wristband?: RGB; watch?: boolean;
  necklace?: RGB;
  /** a fringed party dress with silver beading, over shorts; the trim is the beading */
  dress?: boolean;
  /** made up for the stage: fine arched brows, long lashes and a little blusher */
  glam?: boolean;
  /** a pom-pom on the beanie */
  bobble?: RGB;
}

const SWIM = [0x1f6f78, 0xc8553d, 0x2b3a67, 0x3f7d58, 0x8a3b5c, 0xe0a030];
/** The same person in swimming things. */
export function swimwear(ap: Appearance): Appearance {
  const c = hex(SWIM[Math.abs(ap.seed) % SWIM.length]);
  return { ...ap, exact: true, swim: true, top: 'tank', topColor: c, bottom: 'shorts', bottomColor: c, headwear: 'none', glasses: false };
}

const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];

// Realistic skin tone ramp (sRGB), light to deep.
export const SKIN_TONES: RGB[] = [
  0xf6dccb, 0xefcfb6, 0xe8bf9f, 0xdfae8a, 0xd29d78, 0xc08a63, 0xa8734f, 0x8f5d3d, 0x744a30, 0x5c3924, 0x4a2d1c,
].map(hex);
const HAIR_COLORS: RGB[] = [0x1c1611, 0x2a1d14, 0x3b2a1d, 0x4d3524, 0x6a4a30, 0x8c6640, 0xb08a58, 0xd2b27c, 0xe3cda0, 0x7a3018, 0xa1461f, 0x101010].map(hex);
const GREY_HAIR: RGB[] = [0x9a9590, 0xb9b4ae, 0xd8d4cf, 0x6f6a66].map(hex);
const EYES: RGB[] = [0x3b2618, 0x50351f, 0x2a4a6b, 0x4a6a3a, 0x6b5a3a, 0x1f1a16].map(hex);

// Sportswear palettes: muted base colours with occasional brights.
const TOPS: RGB[] = [
  0x23262d, 0x2f3b4c, 0x5a6b7d, 0xe9e6df, 0xf4f1ea, 0x8a9a5b, 0x46523a, 0xa6463a, 0xc7653b, 0xe2a33b, 0x2f6f73,
  0x3b5b8c, 0x7b4a6e, 0xb7b0a3, 0x4a4a4a, 0xd96f8a, 0x6c8ebf, 0x9fb7a5, 0x31475e, 0xc0392b,
].map(hex);
const BOTTOMS: RGB[] = [0x1d1f24, 0x2a2d33, 0x3a3f46, 0x4d4a42, 0x5e5340, 0x2f3c52, 0x6b6f5a, 0x7a6a55, 0x8b8b86, 0x34404a, 0x4a2f3a].map(hex);
const CLIMB_SHOES: RGB[] = [0xf2c94c, 0xff7a3d, 0x2f80ed, 0x27ae60, 0xeb5757, 0x9b51e0, 0x222222, 0x56ccf2, 0xf2994a, 0xd4d4d4].map(hex);
const STREET_SHOES: RGB[] = [0xf1f1f1, 0xe0e0e0, 0x2b2b2b, 0x5a5a5a, 0x7c8a99, 0xc9b79c, 0x3d4b5c].map(hex);
const CHALK: RGB[] = [0xff7a3d, 0x2f80ed, 0x27ae60, 0x222222, 0xd94f70, 0xf2c94c, 0x6fcf97, 0x9b51e0, 0x8d6e63].map(hex);

export interface AppearanceOpts {
  female?: boolean;
  age?: number;
  staffColor?: RGB;
}

export function generateAppearance(seed: number, opts: AppearanceOpts = {}): Appearance {
  const r = new RNG(seed * 7919 + 13);
  const female = opts.female ?? r.chance(0.46);
  const age = opts.age ?? Math.round(r.weighted([10, 16, 22, 28, 35, 45, 58], [0.06, 0.08, 0.22, 0.27, 0.2, 0.12, 0.05]) + r.range(-3, 3));
  let height: number;
  let headScale = 1;
  if (age < 15) {
    height = 1.15 + (age - 7) * 0.055 + r.gauss(0, 0.04);
    headScale = 1.08 - (age - 7) * 0.008;
  } else {
    height = female ? r.gauss(1.65, 0.065) : r.gauss(1.78, 0.07);
  }
  height = Math.max(1.05, Math.min(2.02, height));
  const climberFit = r.next();
  const body: BodyParams = {
    height, female,
    build: Math.max(0, Math.min(1, r.gauss(age > 40 ? 0.45 : 0.3, 0.2) - climberFit * 0.1)),
    muscle: Math.max(0, Math.min(1, r.gauss(0.45, 0.22) + climberFit * 0.15)),
    shoulder: r.gauss(1, 0.04),
    hip: r.gauss(1, 0.04),
    ape: Math.max(0.95, Math.min(1.08, r.gauss(1.01, 0.025))),
    legRatio: r.gauss(1, 0.02),
    headScale,
    age,
  };
  const skin = r.pick(SKIN_TONES);
  const darkSkin = skin[0] < 0.65;
  let hair = darkSkin ? r.weighted(HAIR_COLORS, [5, 4, 3, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.05, 0.05, 3]) : r.pick(HAIR_COLORS);
  if (age > 50 && r.chance(0.7)) hair = r.pick(GREY_HAIR);
  const fStyles: HairStyle[] = ['long', 'ponytail', 'bun', 'bob', 'braid', 'curly', 'crop', 'short'];
  const mStyles: HairStyle[] = ['short', 'crop', 'buzz', 'curly', 'long', 'bun', 'bald'];
  let hairStyle: HairStyle = female
    ? r.weighted(fStyles, [2, 3.5, 2.2, 1.2, 0.8, 1, 0.5, 0.4])
    : r.weighted(mStyles, [3.5, 2.5, 1.5, 1, 0.5, 0.4, age > 35 ? 1.4 : 0.2]);
  if (darkSkin && r.chance(0.3)) hairStyle = female ? r.pick<HairStyle>(['curly', 'braid', 'bun']) : r.pick<HairStyle>(['curly', 'buzz', 'crop']);
  const facialHair = !female && age >= 18 ? r.weighted(['none', 'stubble', 'beard', 'moustache'] as const, [4, 2.2, 2, 0.2]) : 'none';
  let top: TopStyle = r.weighted<TopStyle>(['tee', 'tank', 'longsleeve', 'hoodie', 'sportsbra'], [5, 2.2, 1.6, 1.5, female ? 0.9 : 0]);
  const bottom: BottomStyle = female
    ? r.weighted<BottomStyle>(['leggings', 'shorts', 'climbpants', 'joggers', 'trousers'], [4, 1.6, 2, 1.2, 0.5])
    : r.weighted<BottomStyle>(['shorts', 'climbpants', 'joggers', 'trousers', 'leggings'], [3, 3, 1.6, 0.8, 0.2]);
  let topColor = r.pick(TOPS);
  const topAccent = r.pick(TOPS);
  if (opts.staffColor) { top = 'staff'; topColor = opts.staffColor; }
  const headwear: Headwear = r.weighted<Headwear>(['none', 'beanie', 'headband', 'cap'], [10, hairStyle === 'bald' ? 2 : 0.9, female ? 0.7 : 0.25, 0.25]);
  return {
    seed,
    body,
    skin,
    lip: [skin[0] * 0.82 + 0.06, skin[1] * 0.6, skin[2] * 0.6],
    eye: r.pick(EYES),
    hair,
    hairStyle,
    facialHair,
    top, topColor, topAccent,
    bottom, bottomColor: r.pick(BOTTOMS),
    streetShoe: r.pick(STREET_SHOES),
    climbShoe: r.pick(CLIMB_SHOES),
    climbShoeAccent: r.pick([[0.08, 0.08, 0.08], [0.9, 0.9, 0.9], r.pick(CLIMB_SHOES)] as RGB[]),
    headwear,
    headwearColor: r.pick(TOPS),
    glasses: r.chance(age > 40 ? 0.35 : 0.1),
    chalkBag: r.pick(CHALK),
  };
}

/** Stylised looks for visiting climbers. */
export type GuestLook = 'honnold' | 'midtbo' | 'caldwell' | 'carpenter';
export function guestAppearance(look: GuestLook): Appearance {
  if (look === 'carpenter') return {
    ...generateAppearance(818, { female: true, age: 27 }), exact: true, seed: 2, headwear: 'none', glasses: false, facialHair: 'none',
    body: { height: 1.53, female: true, build: 0.2, muscle: 0.35, shoulder: 0.98, hip: 1, ape: 1, legRatio: 1.01, headScale: 1, age: 27 },
    skin: hex(0xf3cdb4), lip: hex(0xb8626a), eye: hex(0x4f86b8), hair: hex(0xf3d9a2), brow: hex(0x7a5638), glam: true, hairStyle: 'waves', smile: 'open', necklace: hex(0xe4e8ee),
    top: 'tank', dress: true, topColor: hex(0xf2b3d3), topAccent: hex(0xdfe3ea), bottom: 'shorts', bottomColor: hex(0xe79cc4), streetShoe: hex(0xfbe3ec), climbShoe: hex(0xef6fa8), climbShoeAccent: hex(0xfdf4f7), chalkBag: hex(0xc9a4e6),
  };
  const base = generateAppearance(look.length * 101 + 7, { female: false, age: 38 });
  const body = (height: number, muscle: number, build: number, ape: number, shoulder: number): BodyParams => ({ height, female: false, build, muscle, shoulder, hip: 0.96, ape, legRatio: 1.01, headScale: 1, age: 38 });
  const common = { ...base, exact: true, headwear: 'none' as Headwear, glasses: false, topAccent: hex(0xe9e6df) };
  if (look === 'honnold') return { ...common, seed: 1, body: body(1.8, 0.55, 0.16, 1.03, 1.02), skin: hex(0xdba883), hair: hex(0x2a1d14), hairStyle: 'short', facialHair: 'none', top: 'tee', topColor: hex(0xc8472f), bottom: 'climbpants', bottomColor: hex(0x55585a), climbShoe: hex(0xe2b13c), chalkBag: hex(0x2f6f73) };
  if (look === 'midtbo') return { ...common, seed: 9, body: body(1.76, 1, 0.3, 1.02, 1.1), skin: hex(0xe6b894), hair: hex(0xc79a5a), hairStyle: 'short', facialHair: 'stubble', top: 'tank', topColor: hex(0x2c3138), bottom: 'shorts', bottomColor: hex(0x3f6f78), climbShoe: hex(0x2f80ed), chalkBag: hex(0xc7653b) };
  return { ...common, seed: 25, body: body(1.78, 0.62, 0.22, 1.01, 1.03), skin: hex(0xdfae8a), hair: hex(0x8c6640), hairStyle: 'crop', facialHair: 'stubble', top: 'longsleeve', topColor: hex(0x3f6d8f), bottom: 'climbpants', bottomColor: hex(0x7d6a4c), climbShoe: hex(0xd0563a), chalkBag: hex(0x46523a) };
}

const NEON = [0xe8f03c, 0xff5fa8, 0x35e0c8, 0xff8a2a, 0x7cf04a, 0xb06bff].map(hex);
const WOOL = [0xd8453a, 0x2f8f96, 0xf0b13a, 0x3f6fb5, 0x6a9a48, 0xe9e2d2].map(hex);
/** Neon day, moustache day, bobble hat day. */
export function dressUp(ap: Appearance, day: 'neon' | 'tash' | 'hats', age: number): Appearance {
  const n = Math.abs(ap.seed), pick = <T,>(l: T[], k: number) => l[(n + k * 7) % l.length];
  if (day === 'neon') return { ...ap, exact: true, topColor: pick(NEON, 0), topAccent: pick(NEON, 2), bottomColor: n % 3 ? pick(NEON, 3) : hex(0x23262d), headwear: ap.hairStyle === 'bald' || n % 4 ? 'headband' : ap.headwear, headwearColor: pick(NEON, 1), wristband: pick(NEON, 4) };
  if (day === 'tash') return age < 16 ? ap : { ...ap, facialHair: 'moustache' };
  return { ...ap, headwear: 'beanie', headwearColor: pick(WOOL, 1), bobble: pick(WOOL, 2) };
}
/** A school group in bright tabards, so nobody gets left behind. */
export const hiVis = (ap: Appearance): Appearance => ({ ...ap, exact: true, top: 'tee', topColor: hex(0xd9ef2e), topAccent: hex(0xf2f2ee) });

export type FriendLook = 'puffer' | 'flight';
/** Two good friends of the gym. They keep their jackets on until it is time to climb. */
export function friendAppearance(look: FriendLook, outdoors: boolean): Appearance {
  const base = generateAppearance(look.length * 131 + 3, { female: false, age: 31 });
  const common = { ...base, exact: true, headwear: 'none' as Headwear, glasses: true, topAccent: hex(0xe9e6df), smile: undefined };
  if (look === 'puffer') return {
    ...common, seed: 4, skin: hex(0xeec4a6), lip: hex(0xc4756a), hair: hex(0x5f4430), hairStyle: 'tidy', brow: hex(0x57402f), facialHair: 'none', frames: 'wire', smile: 'open',
    body: { height: 1.83, female: false, build: 0.1, muscle: 0.28, shoulder: 0.99, hip: 0.95, ape: 1.01, legRatio: 1.02, headScale: 1, age: 31 },
    top: 'longsleeve', topColor: outdoors ? hex(0x2b303c) : hex(0x1f4aa8), coat: outdoors ? 'puffer' : undefined,
    bottom: 'trousers', bottomColor: hex(0x20242d), streetShoe: hex(0x4b423b), climbShoe: hex(0xf2c94c), climbShoeAccent: hex(0x23262d), chalkBag: hex(0xd2543a),
  };
  return {
    ...common, seed: 6, skin: hex(0xf0c5ab), lip: hex(0xc47a6e), hair: hex(0xa86a42), hairStyle: 'bald', brow: hex(0xb98a62), facialHair: 'stubble', frames: 'bold', smile: 'wide', wristband: hex(0x4aa3dc), watch: true,
    body: { height: 1.8, female: false, build: 0.46, muscle: 0.55, shoulder: 1.07, hip: 1, ape: 1, legRatio: 0.99, headScale: 1, age: 31 },
    top: 'longsleeve', topColor: outdoors ? hex(0x84604c) : hex(0x23252c), topAccent: hex(0x262b38), coat: outdoors ? 'flight' : undefined,
    bottom: 'trousers', bottomColor: hex(0xc2ae8c), streetShoe: hex(0x6a4a35), climbShoe: hex(0x2f80ed), climbShoeAccent: hex(0x23262d), chalkBag: hex(0x3f7d58),
  };
}
