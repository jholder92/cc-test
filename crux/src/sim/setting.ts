// Route setting: turning a wall + setter + hold set into concrete routes.
import type { ClimbWall, GameState, Staff } from './types';
import { WALL_BY_ID, HOLD_SETS, HOLD_COLORS, type WallTypeDef } from '../content/walls';
import { isSpecial } from '../climbing/special';
import { setRoute, emptyStats, routeName, type Route } from '../climbing/routes';
import { wallFrame } from '../climbing/wallFrame';
import { WALK } from '../climbing/landing';
import { BANDS } from '../climbing/grades';
import { RNG, clamp } from '../util/math';

export function wallLanes(w: ClimbWall): [number, number][] {
  const def = WALL_BY_ID[w.type];
  const from = def.landing ? WALK : 0, room = w.width - from; // no routes over the walkway
  const n = Math.max(1, Math.floor((room + 0.01) / def.laneWidth));
  const lw = room / n;
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) out.push([from + i * lw, from + (i + 1) * lw]);
  return out;
}

/** How many routes share each strip of a wall, each in its own colour. */
export function linesPer(def: WallTypeDef) {
  if (def.style !== 'free' || isSpecial(def) || def.speed || def.game) return 1;
  return 2; // any more and nobody can read the wall
}
const shiftFor = (slot: number, of: number, lane: [number, number]) => (of < 2 ? 0 : slot * 2 - 1) * Math.min(0.5, (lane[1] - lane[0]) * 0.2);

export function maxSettableGrade(st: GameState) {
  return st.unlocks.includes('r_grades') || st.sandbox?.allUnlocked ? 17 : 11;
}

/** Choose a grade for a lane following the gym's grade-mix policy. */
export function pickGrade(st: GameState, w: ClimbWall, rng: RNG, setterSkill: number) {
  const def = WALL_BY_ID[w.type];
  const [lo, hi0] = def.gradeRange;
  const hi = Math.min(hi0, maxSettableGrade(st));
  const mix = st.settingPolicy.gradeMix;
  const ws: number[] = [], bands: { min: number; max: number }[] = [];
  BANDS.forEach((b, i) => {
    const a = Math.max(lo, b.min), c = Math.min(hi, b.max);
    if (c - a > 0.2) { ws.push(mix[i] ?? 1); bands.push({ min: a, max: c }); }
  });
  if (!bands.length) return clamp(rng.range(lo, hi), 0, 17);
  const b = rng.weighted(bands, ws);
  // weaker setters struggle to produce hard routes reliably
  let g = rng.range(b.min, b.max);
  if (g > 9) g -= (1 - setterSkill) * rng.range(0, 2);
  return clamp(g, lo, hi);
}

export function holdSetFor(st: GameState) {
  return HOLD_SETS.find((h) => h.id === st.holdSet) ?? HOLD_SETS[0];
}

/** On a training board everyone picks their own problem: same route slot, new line, at their level. */
export function pickProblem(w: ClimbWall, r: Route, ability: number, rng: RNG) {
  const def = WALL_BY_ID[w.type], f = wallFrame(w);
  const grade = clamp(ability + rng.range(-1.6, 0.7), def.gradeRange[0], def.gradeRange[1]);
  const q = setRoute({ wall: def, shape: f.shape, lane: r.lane, grade, setterSkill: 0.8, shapes: HOLD_SETS[1].shapes, holdQuality: 0.1, rng, color: r.color, seed: w.id });
  r.holds = q.holds; r.beta = q.beta; r.startContacts = q.startContacts; r.grade = grade; (r as any).gradeErr = 0;
  if (def.style === 'board') r.name = routeName(rng);
  r.rev = (r.rev ?? 0) + 1;
}

const RGB = HOLD_COLORS.map((c) => [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16) / 255));
const unlike = (a: number, b: number) => Math.hypot(RGB[a][0] - RGB[b][0], RGB[a][1] - RGB[b][1], RGB[a][2] - RGB[b][2]);
// black and white sets are left for special requests: they vanish on plywood
const BRIGHT = HOLD_COLORS.map((c, i) => (c.id === 'black' || c.id === 'white' ? -1 : i)).filter((i) => i >= 0);
/** A colour that's easy to tell apart from the others on the strip, and from next door's if possible. */
function pickColor(w: ClimbWall, lane: [number, number], rng: RNG) {
  const same = w.routes.filter((r) => r.lane[0] === lane[0]), next = w.routes.filter((r) => r.lane[0] !== lane[0] && (Math.abs(r.lane[1] - lane[0]) < 0.05 || Math.abs(r.lane[0] - lane[1]) < 0.05));
  const score = (c: number) => Math.min(0.62, ...same.map((r) => unlike(r.color, c))) * 3 - (same.some((r) => r.color === c) ? 9 : 0) - (next.some((r) => r.color === c) ? 0.5 : 0) + rng.next() * 0.35;
  return BRIGHT.map((c) => ({ c, s: score(c) })).sort((x, y) => y.s - x.s)[0].c;
}

/** Set one route on a strip of wall, around whatever else is up there. */
export function setLine(st: GameState, w: ClimbWall, laneIdx: number, slot: number, setter: Staff | null, rng: RNG, opts: { grade?: number; color?: number; day?: number } = {}): Route {
  const def = WALL_BY_ID[w.type];
  const f = wallFrame(w);
  const lane = wallLanes(w)[laneIdx], of = linesPer(def), roped = def.discipline !== 'boulder' && def.discipline !== 'kids';
  const skill = setter ? clamp(setter.skill * 0.75 + setter.level * 0.05, 0, 1) : 0.45;
  const hs = holdSetFor(st);
  const old = w.routes.findIndex((x) => x.lane[0] === lane[0] && (x.slot ?? 0) === slot); if (old >= 0) w.routes.splice(old, 1);
  const mates = w.routes.filter((x) => x.lane[0] === lane[0]);
  let grade = def.speed ? 3 : opts.grade ?? pickGrade(st, w, rng, skill);
  // something for different people on every strip
  for (let k = 0; k < 3 && opts.grade === undefined && mates.some((m) => Math.abs(m.grade - grade) < 1.2); k++) grade = pickGrade(st, w, rng, skill);
  let color = opts.color ?? pickColor(w, lane, rng);
  const creative = setter?.traits.includes('creative') ? 0.08 : 0;
  // a speed wall never changes: the same red route in both lanes, everywhere in the world
  if (def.speed) { rng = new RNG(15); color = HOLD_COLORS.findIndex((c) => c.id === 'red'); }
  const res = setRoute({ wall: def, shape: f.shape, lane, grade, setterSkill: skill, shapes: hs.shapes, holdQuality: hs.quality + creative, rng, color, seed: w.id,
    shift: shiftFor(slot, of, lane), taken: w.routes.flatMap((x) => x.holds), draws: def.discipline === 'lead' ? mates.find((m) => m.quickdraws.length)?.quickdraws : undefined });
  // grading accuracy: a less skilled setter's grade label is less accurate
  const err = (1 - skill) * rng.gauss() * 0.9;
  const r: Route = {
    id: st.nextId++, wallId: w.id, name: routeName(rng), lane, grade: clamp(grade, 0, 17), color,
    setterId: setter?.id ?? null, setterName: setter?.name ?? 'House setter', setDay: opts.day ?? st.day,
    quality: clamp(res.quality + creative, 0, 1), holdSet: hs.id, styles: res.styles, holds: res.holds, beta: res.beta,
    startContacts: res.startContacts, quickdraws: res.quickdraws, stats: emptyStats(), wear: 0, discipline: def.discipline,
  };
  (r as any).gradeErr = err;
  if (of > 1) { r.slot = slot; if (!roped) r.at = (lane[0] + lane[1]) / 2 + shiftFor(slot, of, lane); }
  w.routes.push(r);
  w.routes.sort((a, b) => a.lane[0] - b.lane[0] || (a.slot ?? 0) - (b.slot ?? 0));
  return r;
}

export function setWall(st: GameState, w: ClimbWall, setter: Staff | null, rng: RNG, day = st.day) {
  const lanes = wallLanes(w), of = linesPer(WALL_BY_ID[w.type]);
  w.routes = []; w.bites = undefined; w.bare = undefined;
  for (let i = 0; i < lanes.length; i++) for (let k = 0; k < of; k++) setLine(st, w, i, k, setter, rng, { day });
}

/** Walls from before routes shared a strip: put the extra ones up around what's there. */
export function fillStrips(st: GameState, w: ClimbWall, rng: RNG) {
  const lanes = wallLanes(w), of = linesPer(WALL_BY_ID[w.type]); if (of < 2) return;
  lanes.forEach((l, i) => {
    const was = w.routes.find((r) => Math.abs(r.lane[0] - l[0]) < 0.02); if (!was) return;
    was.lane = l; was.slot ??= 0;
    for (let k = 1; k < of; k++) if (!w.routes.some((r) => r.lane[0] === l[0] && r.slot === k)) Object.assign(setLine(st, w, i, k, null, rng, { day: was.setDay }), { quality: was.quality, wear: was.wear, setterId: was.setterId, setterName: was.setterName });
  });
}

/** Holds are bought by the strip, however many routes go on it. */
export function settingCost(st: GameState, lanes: number) {
  const hs = holdSetFor(st);
  const disc = st.milestones.includes('holds_discount') ? 0.8 : 1;
  return Math.round(hs.costPerRoute * lanes * disc);
}

/** Display grade (perceived) — includes setter's grading error. */
export function perceivedGrade(r: Route) { return clamp(r.grade + ((r as any).gradeErr ?? 0), 0, 17); }
