// Route setting: turning a wall + setter + hold set into concrete routes.
import type { ClimbWall, GameState, Staff } from './types';
import { WALL_BY_ID, HOLD_SETS, HOLD_COLORS } from '../content/walls';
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

/** Set (or reset) a single lane of a wall. */
export function setLane(st: GameState, w: ClimbWall, laneIdx: number, setter: Staff | null, rng: RNG, opts: { grade?: number; color?: number; day?: number } = {}): Route {
  const def = WALL_BY_ID[w.type];
  const f = wallFrame(w);
  const lanes = wallLanes(w);
  const lane = lanes[laneIdx];
  const skill = setter ? clamp(setter.skill * 0.75 + setter.level * 0.05, 0, 1) : 0.45;
  const hs = holdSetFor(st);
  const grade = def.speed ? 3 : opts.grade ?? pickGrade(st, w, rng, skill);
  const used = new Set(w.routes.filter((r) => r.lane[0] !== lane[0]).map((r) => r.color));
  // black and white sets are left for special requests: they vanish on plywood
  const bright = HOLD_COLORS.map((c, i) => (c.id === 'black' || c.id === 'white' ? -1 : i)).filter((i) => i >= 0);
  let color = opts.color ?? rng.pick(bright);
  for (let k = 0; k < HOLD_COLORS.length && used.has(color) && opts.color === undefined; k++) color = bright[(bright.indexOf(color) + 1) % bright.length];
  const creative = setter?.traits.includes('creative') ? 0.08 : 0;
  // a speed wall never changes: the same red route in both lanes, everywhere in the world
  if (def.speed) { rng = new RNG(15); color = HOLD_COLORS.findIndex((c) => c.id === 'red'); }
  const res = setRoute({ wall: def, shape: f.shape, lane, grade, setterSkill: skill, shapes: hs.shapes, holdQuality: hs.quality + creative, rng, color, seed: w.id });
  // grading accuracy: a less skilled setter's grade label is less accurate
  const err = (1 - skill) * rng.gauss() * 0.9;
  const r: Route = {
    id: st.nextId++, wallId: w.id, name: routeName(rng), lane, grade: clamp(grade, 0, 17), color,
    setterId: setter?.id ?? null, setterName: setter?.name ?? 'House setter', setDay: opts.day ?? st.day,
    quality: clamp(res.quality + creative, 0, 1), holdSet: hs.id, styles: res.styles, holds: res.holds, beta: res.beta,
    startContacts: res.startContacts, quickdraws: res.quickdraws, stats: emptyStats(), wear: 0, discipline: def.discipline,
  };
  (r as any).gradeErr = err;
  const old = w.routes.findIndex((x) => x.lane[0] === lane[0]);
  if (old >= 0) w.routes[old] = r; else w.routes.push(r);
  w.routes.sort((a, b) => a.lane[0] - b.lane[0]);
  return r;
}

export function setWall(st: GameState, w: ClimbWall, setter: Staff | null, rng: RNG, day = st.day) {
  const lanes = wallLanes(w);
  w.routes = w.routes.filter((r) => lanes.some((l) => l[0] === r.lane[0]));
  for (let i = 0; i < lanes.length; i++) setLane(st, w, i, setter, rng, { day });
}

export function settingCost(st: GameState, lanes: number) {
  const hs = holdSetFor(st);
  const disc = st.milestones.includes('holds_discount') ? 0.8 : 1;
  return Math.round(hs.costPerRoute * lanes * disc);
}

/** Display grade (perceived) — includes setter's grading error. */
export function perceivedGrade(r: Route) { return clamp(r.grade + ((r as any).gradeErr ?? 0), 0, 17); }
