// The building and the street it stands in, as measurements only: where the outer walls run and where
// their windows go, the plot, the ring of roads, and every house and shop across the road. Both looks
// are drawn from this.
import type { GameState } from './types';
import { OBJ_BY_ID } from '../content/objects';
import { wallFrame } from '../climbing/wallFrame';
import { entrancePoints, exteriorEdges, objWorldRect, wallWorldRect } from './layout';

export const WALL_T = 0.45, LIP = WALL_T + 0.35;

// ---------- the shell
export interface Run { a: number; b: number; line: number; dir: 0 | 1; side: number; doors: number[] }
/** Join unit exterior edges into straight runs. */
export function runsOf(edges: { x: number; z: number; dir: number; outsideSide: number; door?: boolean }[]) {
  const by = new Map<string, { t: number; door: boolean }[]>();
  for (const e of edges) {
    const key = `${e.dir}|${e.dir === 0 ? e.z : e.x}|${e.outsideSide}`;
    let l = by.get(key); if (!l) by.set(key, (l = []));
    l.push({ t: e.dir === 0 ? e.x : e.z, door: !!e.door });
  }
  const runs: Run[] = [];
  for (const [key, l] of by) {
    const [dir, line, side] = key.split('|').map(Number);
    l.sort((p, q) => p.t - q.t);
    let cur: Run | null = null;
    for (const e of l) {
      if (!cur || e.t !== cur.b) { cur = { a: e.t, b: e.t, line, dir: dir as 0 | 1, side, doors: [] }; runs.push(cur); }
      cur.b = e.t + 1;
      if (e.door) cur.doors.push(e.t);
    }
  }
  return runs;
}
/** What sets one building apart from the next: the colour of its brick and the shape of its windows. */
export interface Look { brick: [number, number, number]; win: number; gap: number; spring: (H: number) => number; rise: number; pointed?: boolean; bars: number }
const tall = (H: number) => Math.min(H - 2.2, 4.9 + Math.max(0, H - 11) * 0.9);
const LOOKS: Record<string, Look> = {
  industrial: { brick: [1, 1, 1], win: 2.4, gap: 2.4, spring: tall, rise: 0.62, bars: 4 },
  // pale stone, and lancet windows most of the way up the nave
  church: { brick: [1.16, 1.22, 1.26], win: 1.6, gap: 3.4, spring: (H) => H - 5, rise: 1.75, pointed: true, bars: 3 },
  // whitewashed sheds
  modern: { brick: [1.4, 1.62, 1.82], win: 3, gap: 2, spring: tall, rise: 0.02, bars: 3 },
  scandi: { brick: [1.3, 1.46, 1.6], win: 2.4, gap: 2.4, spring: tall, rise: 0.3, bars: 3 },
};
export const lookOf = (style = 'industrial') => LOOKS[style] ?? LOOKS.industrial;
/** how high the outer walls stand */
export function shellHeight(st: GameState) { let t = 0; for (const w of st.walls) t = Math.max(t, wallFrame(w).height); return st.lot.height ?? Math.max(6.4, Math.ceil((t + 0.55) * 2) / 2); }

export interface Opening { t0: number; t1: number; y0: number; spring: number }
/** The way in, and windows wherever nothing stands against the wall. */
export function openings(run: Run, H: number, look: Look, blocked: (t0: number, t1: number) => boolean) {
  const holes: Opening[] = [], W = look.win;
  if (run.doors.length) holes.push({ t0: Math.min(...run.doors), t1: Math.max(...run.doors) + 1, y0: 0, spring: 2.6 });
  for (let t = run.a + 0.5; t + W < run.b - 0.4; t += 0.5) {
    if (blocked(t - 0.2, t + W + 0.2) || holes.some((h) => t < h.t1 + look.gap && t + W > h.t0 - look.gap)) continue;
    holes.push({ t0: t, t1: t + W, y0: 1.25, spring: look.spring(H) });
  }
  return holes.sort((p, q) => p.t0 - q.t0);
}
/** the underside of the arch over a window, at `x` along the wall */
export const archAt = (h: Opening, look: Look, x: number) => { const mid = (h.t0 + h.t1) / 2, q = Math.min(1, Math.abs(x - mid) / ((h.t1 - h.t0) / 2)); return h.spring + look.rise * (look.pointed ? Math.sqrt(Math.max(0, 1 - ((q + 1) / 2) ** 2)) / 0.866 : 1 - q * q); };
/** the stone course above the windows */
export const courseOf = (holes: Opening[], look: Look) => Math.max(...holes.filter((h) => h.y0).map((h) => h.spring + look.rise), 3) + 0.62;
const AGAINST = ['lockers', 'shop_shelf', 'mural', 'toilet', 'shower', 'hold_rack', 'trophy', 'shoe_rack', 'sink'];
/** whether furniture or climbing walls hide a stretch of wall */
export function hiddenBy(st: GameState) {
  const solid = st.walls.map((w) => wallWorldRect(w)).concat(st.objects.filter((o) => AGAINST.includes(o.type)).map((o) => objWorldRect(o, OBJ_BY_ID[o.type])));
  return (r: Run) => (t0: number, t1: number) => {
    const a = r.dir === 0 ? [t0, r.line - (r.side > 0 ? 1.4 : 0), t1, r.line + (r.side > 0 ? 0 : 1.4)] : [r.line - (r.side > 0 ? 1.4 : 0), t0, r.line + (r.side > 0 ? 0 : 1.4), t1];
    return solid.some((q) => q.x0 < a[2] && q.x1 > a[0] && q.z0 < a[3] && q.z1 > a[1]) || st.partitions.some((p) => p.dir !== r.dir && (r.dir === 0 ? p.x > a[0] && p.x < a[2] && p.z >= a[1] && p.z <= a[3] : p.z > a[1] && p.z < a[3] && p.x >= a[0] && p.x <= a[2]));
  };
}

// ---------- the street
export interface Plot { x0: number; x1: number; z0: number; z1: number; /** way in, along x, on the +z side */ gate: number; /** the raised slab */ slab: { x0: number; x1: number; z0: number; z1: number }; door: { x: number; z: number } }
export function plotOf(st: GameState): Plot {
  const edges = exteriorEdges(st), xs = edges.map((e) => e.x), zs = edges.map((e) => e.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), W = st.lot.w, H = st.lot.h, door = entrancePoints(st).door;
  const LX0 = Math.min(x0 - 1.5, Math.max(0, x0 - 3)), LX1 = Math.max(x1 + 1.5, Math.min(W, x1 + 3)), LZ0 = Math.min(0, z0 - 1.5), LZ1 = Math.max(H, z1 + 12.5);
  return { x0: LX0, x1: LX1, z0: LZ0, z1: LZ1, gate: Math.max(LX0 + 5, Math.min(LX1 - 5, door.x)), slab: { x0: x0 - LIP, x1: x1 + LIP, z0: z0 - LIP, z1: z1 + LIP }, door };
}
/** pavement round the plot, the road, the pavement across it, and the front gardens */
export const PAVE = 2.3, ROAD = 6.8, FAR_PAVE = 2.5, GARDEN = 3.2;
/** the lines of the kerbs: our own (X0 to Z1) and the far side of the road (RX0 to RZ1) */
export function kerbs(p: Plot) { const X0 = p.x0 - PAVE, X1 = p.x1 + PAVE, Z0 = p.z0 - PAVE, Z1 = p.z1 + PAVE; return { X0, X1, Z0, Z1, RX0: X0 - ROAD, RX1: X1 + ROAD, RZ0: Z0 - ROAD, RZ1: Z1 + ROAD }; }
/** the shops: name, paint and lettering */
export const SHOPS: [string, string, string][] = [['THE CORNER CAFÉ', '#21443c', '#f3e6c8'], ['BROOK & DAUGHTERS', '#7c2a23', '#f6e7cf'], ['FERN & FIG', '#2f5d43', '#f4efd9'], ['PAGE TURNER BOOKS', '#1f3a5c', '#f0dfb8'], ['DOUGH', '#d9a441', '#2a2420'], ['SPOKES CYCLES', '#d4572f', '#fff3df'], ['THE LANTERN', '#22252b', '#e7bd62'], ['GOOD CUTS', '#5b8f98', '#fbf6ea']];
export interface Home { /** start and width along the street */ u: number; w: number; id: number; /** which shop, or -1 for a house */ shop: number }
export interface Terrace { /** which side of the plot it's on */ ox: number; oz: number; /** where the fronts stand */ face: number; spans: [number, number][]; homes: Home[] }
/** Everything facing us across one of the four streets. */
export function terrace(p: Plot, ox: number, oz: number): Terrace {
  const { X0, X1, Z0, Z1, RX0, RX1, RZ0, RZ1 } = kerbs(p), L = ox ? (ox > 0 ? RX1 : RX0) : oz > 0 ? RZ1 : RZ0, homes: Home[] = [];
  const spans: [number, number][] = ox ? [[Z0 + 0.5, Z1 - 0.5]] : [[RX0 - 46, RX0 - 0.6], [X0 + 0.5, X1 - 0.5], [RX1 + 0.6, RX1 + 46]]; let id = (ox + 2) * 100 + (oz + 2) * 10, shopN = ox ? 3 : oz > 0 ? 6 : 0;
  spans.forEach(([a, b], si) => {
    // a parade of shops in the middle of the back street and on one corner; homes elsewhere
    const n = Math.max(1, Math.round((b - a) / 5.5)), w = (b - a) / n, isShop = (i: number) => (oz && si === 1 ? i >= Math.floor(n / 2) - 1 && i <= Math.floor(n / 2) + 1 : ox ? i === n - 1 || i === n - 2 : false);
    for (let i = 0; i < n; i++, id++) homes.push({ u: a + i * w, w, id, shop: isShop(i) ? shopN++ : -1 });
  });
  return { ox, oz, face: L + (ox + oz) * (FAR_PAVE + GARDEN), spans, homes };
}
/** Which of the cars parked along the kerbs are there today, and which way they point. */
export function kerbside(p: Plot) {
  const { X0, X1, Z0, Z1, RX0, RX1, RZ0 } = kerbs(p), out: { x: number; z: number; yaw: number; axis: 0 | 1; i: number; seed: number }[] = [];
  const row = (axis: 0 | 1, line: number, a: number, b: number, yaw: number, seed: number) => { for (let t = a, i = 0; t < b; t += 5.6, i++) out.push({ x: axis ? line : t, z: axis ? t : line, yaw, axis, i, seed }); };
  row(1, X0 - 1.1, Z0 + 5, Z1 - 7, Math.PI, 61); row(1, RX1 - 1.1, Z0 + 5, Z1 - 5, 0, 83); row(0, RZ0 + 1.1, X0 + 5, X1 - 6, Math.PI / 2, 97); row(0, RZ0 + 1.1, RX1 + 6, RX1 + 40, Math.PI / 2, 45); row(0, RZ0 + 1.1, RX0 - 40, RX0 - 6, Math.PI / 2, 29); return out;
}
