import { RNG } from '../util/math';
import type { BodyParams } from './skeletonDef';
import type { FaceId } from './faces';
import type { EyeLook, StarId } from './starParts';

export type RGB = [number, number, number];
export type HairStyle = 'short' | 'buzz' | 'crop' | 'long' | 'ponytail' | 'bun' | 'curly' | 'bob' | 'bald' | 'braid' | 'swept' | 'tidy' | 'waves' | 'quiff' | 'fringe';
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
  /** a hood goes over the top of that, so leave the hat itself off */
  hood?: boolean;
  glasses: boolean;
  /** a particular face, for people we want to look a certain way */
  face?: FaceId;
  chalkBag: RGB;
  /** use the clothing colours exactly as given (named guests) */
  exact?: boolean;
  /** dressed for the spa: swimwear and bare feet */
  swim?: boolean;
  /** outdoor jackets, taken off to climb */
  coat?: 'puffer' | 'flight' | 'suit';
  /** denim or wool rather than leather */
  cloth?: boolean;
  /** a jumper with a high ribbed neck */
  rollneck?: boolean;
  /** a spotted shirt collar showing at the neck of a jumper */
  collar?: RGB;
  /** a top covered in shiny discs, in these colours */
  sequins?: RGB[];
  /** flowers in the back pocket */
  posy?: boolean;
  /** how heavy the eyebrows are, 1 being usual */
  brows?: number;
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
  /** one of the visiting acts, with a head, hair and clothes modelled just for them */
  /** in their own lighter top, with the jacket off */
  light?: boolean;
  star?: StarId; eyes?: EyeLook;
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
  let hair = darkSkin ? r.weighted(HAIR_COLORS, [5, 4, 3, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.05, 0.05, 3]) : r.weighted(HAIR_COLORS, [3, 4, 5, 5, 4, 3, 2.5, 2, 1.5, 0.5, 0.5, 2]);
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

/** Stylised looks for visiting climbers and the acts who play the gym. All parody: none of these is a real person. */
export type GuestLook = 'honnyoung' | 'topbo' | 'caldbad' | Star;
type Star = 'woodworker' | 'wontiams' | 'nosea' | 'lessissey' | 'squirrel0' | 'squirrel1' | 'squirrel2' | 'squirrel3' | 'gallaghim' | 'freeze';
const STARS: Record<Star, () => Appearance> = {
  woodworker: () => ({
    ...star(818, true, 27), seed: 2, body: figure(true, 1.53, { build: 0.2, muscle: 0.35, shoulder: 0.98, age: 27 }),
    eyes: { up: 0.5, low: -0.5, tilt: 0.1, lid: hex(0xc08a72), lash: 0.0144, liner: 0.1 }, skin: hex(0xf6cfb6), lip: hex(0xb8626a), eye: hex(0x4f86b8), hair: hex(0xf3d9a2), brow: hex(0x7a5638), glam: true, hairStyle: 'waves', smile: 'open', necklace: hex(0xe4e8ee),
    top: 'tank', dress: true, topColor: hex(0xf2b3d3), topAccent: hex(0xdfe3ea), bottom: 'shorts', bottomColor: hex(0xe79cc4), streetShoe: hex(0xfbe3ec),
  }),
  wontiams: () => ({
    ...star(431, true, 34), body: figure(true, 1.58, { build: 0.16, muscle: 0.36, age: 34 }), eyes: { up: 0.44, low: -0.4, tilt: 0.06, lid: hex(0xd8a088), lash: 0.0122, liner: 0.06 }, skin: hex(0xfbdccb), lip: hex(0xd4705c), eye: hex(0x6f8a5c), hair: hex(0xf07818), brow: hex(0x9a5a34), glam: true, hairStyle: 'fringe', smile: 'open',
    top: 'longsleeve', rollneck: true, topColor: hex(0x1a1b1f), topAccent: hex(0x1a1b1f), bottom: 'trousers', bottomColor: hex(0x23252b), streetShoe: hex(0xf2efe8),
  }),
  nosea: () => ({
    ...star(977, true, 29), body: figure(true, 1.73, { build: 0.18, muscle: 0.42, age: 29 }), eyes: { up: 0.4, low: -0.42, tilt: 0.14, lid: hex(0x94664f), lash: 0.013, liner: 0.12 }, skin: hex(0xe2ad8c), lip: hex(0xa8584e), eye: hex(0x4a3020), hair: hex(0x15120f), brow: hex(0x241a14), glam: true, brows: 0.72, hairStyle: 'long',
    top: 'tank', sequins: [0x2f5fb8, 0x8fb8dc, 0x3b3f63, 0x6a5fc0, 0x5f8296, 0xb9cfe0, 0x274a7a].map(hex), topColor: hex(0x2f3a55), topAccent: hex(0x2f3a55), bottom: 'trousers', bottomColor: hex(0x17181c), streetShoe: hex(0x1f2024), watch: true,
  }),
  lessissey: () => ({
    ...star(604, false, 27), body: figure(false, 1.8, { build: 0.2, muscle: 0.35, age: 27 }), eyes: { up: 0.36, low: -0.42, tilt: -0.04 }, skin: hex(0xf0c4a4), lip: hex(0xc07a6c), eye: hex(0x4a6a84), hair: hex(0x2a1c14), brow: hex(0x2a1c14), brows: 1.25, hairStyle: 'quiff', posy: true, collar: hex(0xf08aa2),
    top: 'longsleeve', topColor: hex(0xe8a184), topAccent: hex(0xf08aa2), bottom: 'trousers', bottomColor: hex(0x34506f), streetShoe: hex(0x4a3224),
  }),
  squirrel0: () => ({ ...star(311, false, 29), body: figure(false, 1.74, { build: 0.1, muscle: 0.35, age: 29 }), eyes: { up: 0.38, low: -0.42 }, skin: hex(0xf0c2a2), hair: hex(0x23170f), brow: hex(0x23170f), brows: 1.05, hairStyle: 'quiff', top: 'tee', topColor: hex(0xe9e2d3), topAccent: hex(0xd8cfbd), bottom: 'trousers', bottomColor: hex(0x1f232b), streetShoe: hex(0x2b2320) }),
  squirrel1: () => ({ ...star(312, false, 29), body: figure(false, 1.83, { build: 0.3, muscle: 0.55, age: 29 }), eyes: { up: 0.42, low: -0.42 }, skin: hex(0xefc3a4), hair: hex(0x3a2818), hairStyle: 'tidy', top: 'tee', topColor: hex(0x2f3550), topAccent: hex(0x2f3550), bottom: 'trousers', bottomColor: hex(0x2c3a50), streetShoe: hex(0x2b2320) }),
  squirrel2: () => ({ ...star(313, false, 29), body: figure(false, 1.79, { build: 0.3, muscle: 0.45, age: 29 }), eyes: { up: 0.34, low: -0.36 }, skin: hex(0xf0c5a8), hair: hex(0x33241a), hairStyle: 'swept', smile: 'open', facialHair: 'stubble', brow: hex(0x33241a), top: 'tee', coat: 'flight', cloth: true, topColor: hex(0x9a673a), topAccent: hex(0x2a2723), bottom: 'trousers', bottomColor: hex(0x23252b), streetShoe: hex(0x4a3224) }),
  squirrel3: () => ({ ...star(314, false, 29), body: figure(false, 1.8, { build: 0.42, muscle: 0.6, shoulder: 1.05, age: 29 }), eyes: { up: 0.34, low: -0.34 }, skin: hex(0xecbb99), hair: hex(0x1d1510), hairStyle: 'crop', smile: 'open', top: 'tee', coat: 'flight', cloth: true, topColor: hex(0x5f86b4), topAccent: hex(0xc22a2c), bottom: 'trousers', bottomColor: hex(0x23252b), streetShoe: hex(0xe8e4da) }),
  gallaghim: () => ({ ...star(902, false, 56), body: figure(false, 1.73, { build: 0.3, muscle: 0.4, age: 56 }), eyes: { up: 0.3, low: -0.38, tilt: -0.08 }, skin: hex(0xe9b496), hair: hex(0x837a72), brow: hex(0x4a3c34), brows: 1.4, hairStyle: 'short', top: 'tee', coat: 'flight', cloth: true, topColor: hex(0x1d2026), topAccent: hex(0x15171b), bottom: 'trousers', bottomColor: hex(0x2f3d55), streetShoe: hex(0x6b4a33) }),
  freeze: () => ({ ...star(77, false, 32), body: figure(false, 1.8, { build: 0.1, muscle: 0.3, shoulder: 1.46, hip: 1.4, age: 32 }), eyes: { up: 0.52, low: -0.5 }, skin: hex(0xf2c9ae), lip: hex(0xc07f72), eye: hex(0x3a2a20), hair: hex(0x1b1512), brow: hex(0x1b1512), brows: 1.1, hairStyle: 'swept', top: 'tee', coat: 'suit', topColor: hex(0xb4b4ae), topAccent: hex(0xf1efe9), bottom: 'trousers', bottomColor: hex(0xaeaea8), streetShoe: hex(0xf0eee8) }),
};
const star = (seed: number, female: boolean, age: number): Appearance => ({ ...generateAppearance(seed, { female, age }), seed: seed % 16, exact: true, headwear: 'none', glasses: false, facialHair: 'none', topAccent: hex(0xe9e6df) });
const figure = (female: boolean, height: number, o: Partial<BodyParams>): BodyParams => ({ height, female, build: 0.2, muscle: 0.4, shoulder: 1, hip: female ? 1 : 0.96, ape: 1, legRatio: 1.01, headScale: 1, age: 30, ...o });
/** Session musicians in black, and dancers dressed to match whoever is out front. */
export function backingAppearance(kind: 'player' | 'dancer', seed: number, color: number): Appearance {
  const base = generateAppearance(seed, { female: kind === 'dancer' ? seed % 3 > 0 : seed % 2 > 0, age: 28 });
  const common = { ...base, exact: true, headwear: 'none' as Headwear, glasses: kind === 'player' && seed % 4 === 0, topAccent: hex(color) };
  return kind === 'player' ? { ...common, top: 'tee', topColor: hex(0x202228), bottom: 'trousers', bottomColor: hex(0x25272d), streetShoe: hex(0x26262a) } : { ...common, top: 'tank', topColor: hex(color), bottom: 'joggers', bottomColor: hex(0x2a2c33), streetShoe: hex(0xf3f0ea) };
}
/** `out` is in what they arrived in: jackets come off to climb */
export function guestAppearance(look: GuestLook, out = true): Appearance {
  if (look in STARS) return { ...STARS[look as Star](), star: look as StarId };
  const base = generateAppearance(look === 'topbo' ? 613 : look === 'caldbad' ? 815 : 714, { female: false, age: 38 });
  const body = (height: number, muscle: number, build: number, ape: number, shoulder: number): BodyParams => ({ height, female: false, build, muscle, shoulder, hip: 0.96, ape, legRatio: 1.01, headScale: 1, age: 38 });
  const common = { ...base, exact: true, headwear: 'none' as Headwear, glasses: false, facialHair: 'none' as const, topAccent: hex(0xe9e6df), star: look as StarId };
  if (look === 'honnyoung') return { ...common, seed: 1, body: body(1.8, 0.55, 0.16, 1.03, 1.02), eyes: { up: 0.6, low: -0.52 }, skin: hex(0xe9b390), lip: hex(0xc67d74), eye: hex(0x4a3420), hair: hex(0x261a13), brow: hex(0x30211a), hairStyle: 'short', top: 'tee', coat: out ? 'flight' : undefined, cloth: true, topColor: hex(out ? 0x352b27 : 0xb5482f), topAccent: hex(out ? 0xb5482f : 0x9c3c27), bottom: 'climbpants', bottomColor: hex(0x55585a), climbShoe: hex(0xe2b13c), chalkBag: hex(0x2f6f73) };
  if (look === 'topbo') return { ...common, seed: 9, body: body(1.76, 1, 0.34, 1.02, 1.12), eyes: { up: 0.34, low: -0.36, lid: hex(0xdca084) }, skin: hex(0xf0bd9c), lip: hex(0xc4786a), eye: hex(0x6a4526), hair: hex(0xb98a50), brow: hex(0xa8743f), hairStyle: 'short', smile: 'open', top: 'tee', topColor: hex(0xe3c3a0), topAccent: hex(0xd3b08c), bottom: 'shorts', bottomColor: hex(0x3f6f78), climbShoe: hex(0x2f80ed), chalkBag: hex(0xc7653b) };
  return { ...common, seed: 25, body: body(1.78, 0.62, 0.22, 1.01, 1.03), eyes: { up: 0.34, low: -0.36, tilt: -0.05, lid: hex(0xd89a80) }, skin: hex(0xecb397), lip: hex(0xbd7466), eye: hex(0x4d7fa8), hair: hex(0xa39a8c), brow: hex(0x9a7550), hairStyle: 'crop', smile: 'open', top: 'longsleeve', coat: out ? 'puffer' : undefined, cloth: true, light: !out, topColor: hex(out ? 0xc31d2f : 0x1d5876), topAccent: hex(0x1d5876), bottom: 'climbpants', bottomColor: hex(0x7d6a4c), climbShoe: hex(0xd0563a), chalkBag: hex(0x46523a) };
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

/** Big Lizard Recovery: teal overalls, a cream stripe and a cap. */
export const recovery = (ap: Appearance): Appearance => ({ ...ap, exact: true, top: 'longsleeve', topColor: hex(0x1f8f8a), topAccent: hex(0xf4e6c4), bottom: 'trousers', bottomColor: hex(0x1b5d62), streetShoe: hex(0x3a2d24), headwear: 'cap', headwearColor: hex(0xf08a3c), glasses: false });

/** The people who come about the shoes: yellow from top to toe, goggles on. */
export const hazmat = (ap: Appearance): Appearance => ({ ...ap, exact: true, top: 'longsleeve', topColor: hex(0xf6cc1f), topAccent: hex(0x2f8f5b), bottom: 'trousers', bottomColor: hex(0xf6cc1f), streetShoe: hex(0x2f8f5b), headwear: 'beanie', headwearColor: hex(0xf6cc1f), bobble: undefined, glasses: true, facialHair: 'none', hairStyle: 'short', hood: true });

export type FriendLook = 'puffer' | 'flight';
/** Two good friends of the gym. They keep their jackets on until it is time to climb. */
export function friendAppearance(look: FriendLook, outdoors: boolean): Appearance {
  const base = generateAppearance(look.length * 131 + 3, { female: false, age: 31 });
  const common = { ...base, exact: true, headwear: 'none' as Headwear, glasses: true, topAccent: hex(0xe9e6df), smile: undefined, star: look as StarId, light: !outdoors };
  if (look === 'puffer') return {
    ...common, seed: 4, eyes: { up: 0.36, low: -0.34, lid: hex(0xdca88e) }, eye: hex(0x6b7f88), skin: hex(0xf1c6aa), lip: hex(0xc4756a), hair: hex(0x5f4430), hairStyle: 'tidy', brow: hex(0x57402f), facialHair: 'none', frames: 'wire', smile: 'open',
    body: { height: 1.83, female: false, build: 0.1, muscle: 0.28, shoulder: 0.99, hip: 0.95, ape: 1.01, legRatio: 1.02, headScale: 1, age: 31 },
    top: 'longsleeve', topColor: outdoors ? hex(0x2b303c) : hex(0x1f4aa8), coat: outdoors ? 'puffer' : undefined,
    bottom: 'trousers', bottomColor: hex(0x20242d), streetShoe: hex(0x4b423b), climbShoe: hex(0xf2c94c), climbShoeAccent: hex(0x23262d), chalkBag: hex(0xd2543a),
  };
  return {
    ...common, seed: 6, eyes: { up: 0.38, low: -0.36, lid: hex(0xdfab93) }, eye: hex(0x5f8098), skin: hex(0xf4c8b0), lip: hex(0xc47a6e), hair: hex(0xa86a42), hairStyle: 'bald', brow: hex(0xb98a62), facialHair: 'stubble', frames: 'bold', smile: 'wide', wristband: hex(0x4aa3dc), watch: true,
    body: { height: 1.8, female: false, build: 0.46, muscle: 0.55, shoulder: 1.07, hip: 1, ape: 1, legRatio: 0.99, headScale: 1, age: 31 },
    top: 'longsleeve', topColor: outdoors ? hex(0x6f4c3a) : hex(0x23252c), topAccent: hex(0x262b38), coat: outdoors ? 'flight' : undefined,
    bottom: 'trousers', bottomColor: hex(0xc2ae8c), streetShoe: hex(0x6a4a35), climbShoe: hex(0x2f80ed), climbShoeAccent: hex(0x23262d), chalkBag: hex(0x3f7d58),
  };
}
