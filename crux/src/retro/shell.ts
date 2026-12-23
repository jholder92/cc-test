// The gym's own building in the pixel view: brick arches, a church, whitewashed sheds or a pale hall,
// with windows in the same places as in 3D (src/sim/site.ts). The walls at the back stand at their full
// height with the edge of the roof on top; the ones in front are cut low so you can see in.
import type { GameState } from '../sim/types';
import { entrancePoints, exteriorEdges, isOwned } from '../sim/layout';
import { clearStretches, standing } from '../sim/dressing';
import { WALL_T, archAt, courseOf, hiddenBy, lookOf, openings, runsOf, shellHeight, type Look, type Opening, type Run } from '../sim/site';
import { frontDir } from '../climbing/wallGeometry';
import { HX, HY, VY, dim, hex, turnA, turnB } from './iso';
import { Flat, I, OUT, mix, mod, noise, words, type V } from './paint';
import { pic } from './pics';
import type { Room } from './room';
import { facingOf } from './town';

/** how high the cut walls in front are, and a back wall that would otherwise hide more of the gym */
export const LOW = 0.5, STUB = 3;
interface Skin { wall: number; joint: number; stone: number; stone2: number; plinth: number; frame: number; /** block length and height in pixels */ bl: number; bh: number; out: number; outJoint: number; vary: number }
const SKINS: Record<string, Skin> = {
  industrial: { wall: I('#e3cba6'), joint: I('#f0dfc2'), stone: I('#f3e8d0'), stone2: I('#c9b08a'), plinth: I('#8c7a68'), frame: I('#33475c'), bl: 8, bh: 4, out: I('#bd6a4a'), outJoint: I('#dcb096'), vary: 0.07 },
  church: { wall: I('#d6cdba'), joint: I('#bdb29b'), stone: I('#ece4d2'), stone2: I('#b3a78e'), plinth: I('#938975'), frame: I('#55606c'), bl: 16, bh: 9, out: I('#c9bea6'), outJoint: I('#a99e86'), vary: 0.06 },
  modern: { wall: I('#eef1ee'), joint: I('#dfe5e3'), stone: I('#ffffff'), stone2: I('#c6d0d1'), plinth: I('#7d8a94'), frame: I('#2c3a4c'), bl: 12, bh: 6, out: I('#e4e8e6'), outJoint: I('#c8d0d0'), vary: 0.025 },
  scandi: { wall: I('#f0e6d2'), joint: I('#e2d5bb'), stone: I('#fdf6e6'), stone2: I('#cfbe9e'), plinth: I('#9a8a74'), frame: I('#6f5a44'), bl: 10, bh: 5, out: I('#e9dcc2'), outJoint: I('#cdbd9c'), vary: 0.04 },
};
const SKY = I('#a9dbf2'), TIMBER = I('#9a6637'), TIMBER2 = I('#c08a50'), DARK = I('#5f3c20'), STEEL = I('#3d4a5c'), STEEL2 = I('#64748a'), SNOW = I('#f2f7ff'), SNOW2 = I('#dbe5f5');

export class Shell {
  /** where the windows are, so nothing gets hung over one */
  private holes: { r: Run; h: Opening[] }[] = []; private art = new Map<string, Flat>();
  constructor(private R: Room) {}
  /** which way a wall faces, and whether it's one of the ones at the back */
  private way(r: { dir: number; side: number }) { const nx = r.dir === 1 ? r.side : 0, nz = r.dir === 0 ? r.side : 0, A = turnA(this.R.turn, nx, nz), B = turnB(this.R.turn, nx, nz); return { nx, nz, A, B, back: A + B < 0 }; }

  draw(st: GameState, sky: string) {
    const R = this.R, H = shellHeight(st), style = st.lot.buildingStyle ?? 'industrial', S = SKINS[style] ?? SKINS.industrial, look = lookOf(style), hidden = hiddenBy(st); this.holes = [];
    if (this.art.size > 60) this.art.clear();
    for (const r of runsOf(exteriorEdges(st))) {
      const { nx, nz, A, B, back } = this.way(r), at = (t: number, y: number, d: number): V => (r.dir === 0 ? [t, y, r.line + nz * d] : [r.line + nx * d, y, t]), len = r.b - r.a, T = WALL_T;
      const holes = openings(r, H, look, hidden(r)); this.holes.push({ r, h: holes });
      if (back) {
        // a tall wall with more of the gym behind it would hide it: that one stays low
        const h = this.covers(st, r, nx, nz, H) ? STUB : H, p = R.px(...at(r.a, 0, 0)), q = R.px(...at(r.b, 0, 0)), rev = q.x < p.x, k = B < 0 ? 1 : 0.9;
        const key = `${style}|${r.a}|${r.b}|${r.line}|${r.dir}|${h}|${rev}|${holes.map((o) => o.t0).join()}`; let b = this.art.get(key); if (!b) this.art.set(key, (b = this.inside(r, h, H, S, look, holes, rev)));
        R.hang(b, at(r.a, 0, 0), at(r.b, 0, 0), 0, 0, k);
        // the thickness of the wall where it stops, and along the top
        for (const [t, s] of [[r.a, -1], [r.b, 1]]) { const ex = r.dir === 0 ? s : 0, ez = r.dir === 1 ? s : 0; if (turnA(R.turn, ex, ez) + turnB(R.turn, ex, ez) <= 0 || isOwned(st, r.dir === 0 ? t + s * 0.5 : r.line + nx * 0.2, r.dir === 0 ? r.line + nz * 0.2 : t + s * 0.5)) continue; R.hang(this.cut(S, h), at(t, 0, 0), at(t, 0, T), 0, 0, turnA(R.turn, ex, ez) > 0 ? 0.8 : 0.92); }
        if (h === STUB) R.quad(at(r.a, h, 0), at(r.b, h, 0), at(r.b, h, T), at(r.a, h, T), S.stone, 0, 0.004); else this.eaves(r, at, h, sky);
        if (r.doors.length) this.name(st, r, at, h);
      } else {
        const n = len * HX, out = this.face(S, n, Math.round(LOW * VY), A > 0 ? 0.8 : 1), inn = this.face({ ...S, out: S.wall, outJoint: S.joint }, n, Math.round(LOW * VY), A > 0 ? 0.74 : 0.86);
        const bits: [number, number][] = r.doors.length ? [[r.a, Math.min(...r.doors)], [Math.max(...r.doors) + 1, r.b]] : [[r.a, r.b]];
        for (const [a, b] of bits) {
          if (b - a < 0.1) continue; R.hang(inn, at(a, 0, 0), at(b, 0, 0), 0); R.hang(out, at(a, 0, T), at(b, 0, T), OUT);
          R.quad(at(a, LOW, 0), at(b, LOW, 0), at(b, LOW, T), at(a, LOW, T), (_u, v, _i, x, y) => (v < 0.1 || v > 0.9 ? S.stone2 : noise(x >> 1, y) > 0.9 ? dim(S.stone, 0.95) : S.stone), 0, 0.003);
          for (const [t, s] of [[a, -1], [b, 1]]) { const ex = r.dir === 0 ? s : 0, ez = r.dir === 1 ? s : 0; if (turnA(R.turn, ex, ez) + turnB(R.turn, ex, ez) > 0) R.hang(this.cut(S, LOW), at(t, 0, 0), at(t, 0, T), 0, 0, 0.82); }
        }
      }
      // the corner between two walls is filled in
      for (const [t, s] of [[r.a, -1], [r.b, 1]]) { const ox = r.dir === 0 ? t + s * 0.5 : r.line + nx * 0.5, oz = r.dir === 0 ? r.line + nz * 0.5 : t + s * 0.5, ix = r.dir === 0 ? t + s * 0.5 : r.line - nx * 0.5, iz = r.dir === 0 ? r.line - nz * 0.5 : t + s * 0.5; if (isOwned(st, ox, oz) || isOwned(st, ix, iz)) continue; const e = { dir: 1 - r.dir, side: s }, back2 = this.way(e).back, h = back && back2 ? H : back || back2 ? 0 : LOW; if (h !== LOW) continue; const c = at(t, 0, 0), d = at(t + s * T, 0, T); R.box(Math.min(c[0], d[0]), 0, Math.min(c[2], d[2]), Math.max(c[0], d[0]), h, Math.max(c[2], d[2]), [S.out & 255, (S.out >> 8) & 255, (S.out >> 16) & 255], OUT); R.quad([Math.min(c[0], d[0]), h, Math.min(c[2], d[2])], [Math.max(c[0], d[0]), h, Math.min(c[2], d[2])], [Math.max(c[0], d[0]), h, Math.max(c[2], d[2])], [Math.min(c[0], d[0]), h, Math.max(c[2], d[2])], S.stone, 0, 0.004); }
    }
    this.door(st);
  }
  /** is there more of the gym in the shadow of this wall? */
  private covers(st: GameState, r: Run, nx: number, nz: number, H: number) { const far = Math.min(24, Math.ceil((H * VY) / HY)); for (let t = r.a - far; t < r.b + far; t++) for (let d = 1; d < far; d++) { const x = r.dir === 0 ? t + 0.5 : r.line + nx * (d - 0.5), z = r.dir === 0 ? r.line + nz * (d - 0.5) : t + 0.5; if (!isOwned(st, x, z)) continue; const s = r.dir === 0 ? t + 0.5 : t + 0.5, k = this.R.px(x, 0, z), p = this.R.px(...(r.dir === 0 ? [r.a, 0, r.line] : [r.line, 0, r.a]) as V), q = this.R.px(...(r.dir === 0 ? [r.b, 0, r.line] : [r.line, 0, r.b]) as V); void s; const u = (k.x - p.x) / (q.x - p.x); if (u < 0.02 || u > 0.98) continue; if (p.y + (q.y - p.y) * u - k.y < H * VY) return true; } return false; }

  private blocks(b: Flat, S: Skin, wall: number, joint: number) {
    const T = [dim(wall, 1 - S.vary), wall, wall, wall, wall, dim(wall, 1 + S.vary * 0.7)];
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) { const r = Math.floor(y / S.bh), q = x + (r & 1 ? S.bl >> 1 : 0); b.dot(x, y, y % S.bh === S.bh - 1 || q % S.bl === S.bl - 1 ? joint : T[Math.floor(noise(Math.floor(q / S.bl), r + S.bl) * 6)]); }
  }
  /** a plain piece of outside wall */
  private face(S: Skin, w: number, h: number, k: number) { const b = new Flat(w, h); this.blocks(b, S, S.out, S.outJoint); b.rect(0, 0, w, 3, S.plinth); return k === 1 ? b : b.each((c) => dim(c, k)); }
  /** the end of a wall, cut through */
  private cut(S: Skin, h: number) { const w = Math.round(WALL_T * HX), b = new Flat(w, Math.round(h * VY)); this.blocks(b, { ...S, bl: 6 }, S.out, S.outJoint); return b; }

  /** the inside of a back wall, as if you stood square on to it */
  private inside(r: Run, h: number, full: number, S: Skin, look: Look, holes: Opening[], rev: boolean) {
    const W = (r.b - r.a) * HX, T = Math.round(h * VY), b = new Flat(W, T), X = (t: number) => Math.round((rev ? r.b - t : t - r.a) * HX), up = (y: number) => Math.round(y * VY); this.blocks(b, S, S.wall, S.joint);
    const course = up(courseOf(holes, look)), tall = h === full;
    // brick piers between the windows, carrying the roof
    if (tall) for (let t = r.a, last = -9; t <= r.b; t += 0.5) { if (t - last < 4 || holes.some((o) => t > o.t0 - 0.62 && t < o.t1 + 0.62) || t < r.a + 0.6 || t > r.b - 0.6) continue; last = t; const x = X(t) - 7; for (let y = 0; y < T; y++) for (let i = 0; i < 14; i++) if (y < b.h) { const k = y * W + x + i, c = b.c[k]; if (c) b.c[k] = i === 0 ? dim(c, 1.06) : i > 11 ? dim(c, 0.84) : dim(c, 1.03); } b.rect(x - 2, 0, 18, 12, S.plinth); b.rect(x - 2, 11, 18, 2, S.stone); if (T - 14 > course) { b.rect(x - 2, T - 15, 18, 6, S.stone); b.rect(x - 1, T - 18, 16, 3, S.stone2); } }
    // skirting, and a stone course over the windows
    b.rect(0, 0, W, 7, S.plinth); b.rect(0, 7, W, 1, dim(S.plinth, 1.25)); b.rect(0, 0, W, 1, dim(S.plinth, 0.7)); if (course + 6 < T - 16) { b.rect(0, course, W, 5, S.stone); b.rect(0, course - 1, W, 1, S.stone2); b.rect(0, course + 5, W, 1, dim(S.wall, 1.06)); }
    for (const o of holes) {
      const x0 = Math.min(X(o.t0), X(o.t1)), w = Math.round((o.t1 - o.t0) * HX), y0 = up(o.y0); if (!o.y0) { this.way_in(b, x0, w, S); continue; }
      const top = (i: number) => Math.min(T - 8, up(archAt(o, look, o.t0 + (i + 0.5) / HX))), high = up(o.spring + look.rise), n = look.bars, F = S.frame, F2 = mix(F, I('#ffffff'), 0.25);
      if (y0 + 12 > T) continue;
      for (let i = -5; i < w + 5; i++) { const e = i < 0 || i >= w, t = top(Math.max(0, Math.min(w - 1, i))); for (let y = y0 - 5; y < Math.min(T - 1, t + 6); y++) { const ring = e || y >= t || y < y0; if (ring) { const j = y >= t && !e ? Math.floor(((i / w) * Math.PI * w) / 14) : Math.floor(y / 9); if (y < y0 - 1) b.dot(x0 + i, y, y === y0 - 5 ? S.stone2 : S.stone); else b.dot(x0 + i, y, e && (i === -5 || i === w + 4) ? S.stone2 : (y >= t && !e ? (i + 60) % 9 === 0 : y % 9 === 0) ? S.stone2 : j < 0 ? S.stone2 : S.stone); } } }
      for (let i = 0; i < w; i++) { const t = top(i); for (let y = y0; y < t; y++) {
        const bar = i < 2 || i >= w - 2 || y < y0 + 2 || y >= t - 2 || (i % (w / n) < 1.4 && i > 3 && i < w - 4) || (y - y0) % 24 < 1.4, deep = i < 4 || y >= t - 4; const g = mod(i + (y >> 1) + (o.t0 * 31 | 0), 64);
        if (bar) b.dot(x0 + i, y, i < 2 || y < y0 + 2 ? F2 : F); else b.dot(x0 + i, y, deep ? mix(SKY, F, 0.45) : g < 9 || (g > 12 && g < 15) ? I('#eefaff') : SKY, 2);
      } }
      void high; b.rect(x0 - 7, y0 - 7, w + 14, 3, S.stone); b.rect(x0 - 7, y0 - 8, w + 14, 1, S.stone2);
    }
    // it's a little darker under the roof and down by the floor
    for (let y = 0; y < T; y++) { const k = y > T - 9 ? 0.86 : y > T - 26 ? 0.94 : y < 3 ? 0.92 : 1; if (k !== 1) for (let x = 0; x < W; x++) { const i = y * W + x; if (b.t[i] !== 2) b.c[i] = dim(b.c[i], k); } }
    return b;
  }
  /** glass doors, when the way in is through a wall at the back */
  private way_in(b: Flat, x: number, w: number, S: Skin) { const H = Math.round(2.6 * VY); b.rect(x - 4, 0, w + 8, H + 5, S.stone); b.rect(x - 4, H + 4, w + 8, 1, S.stone2); b.rect(x, 0, w, H, S.frame); for (const i of [0, 1]) { const x0 = x + 2 + (i * w) / 2, k = w / 2 - 3; b.rect(x0, 3, k, H - 16, SKY, 2); b.rect(x0, H - 11, k, 8, SKY, 2); for (let j = 0; j < 40; j++) b.rect(x0 + 4 + (j >> 1), 14 + j, 3, 1, I('#eefaff'), 2); b.rect(i ? x0 + 1 : x0 + k - 3, 26, 2, 16, I('#e8b73a')); } }
  /** the gym's name over the door */
  private name(st: GameState, r: Run, at: (t: number, y: number, d: number) => V, h: number) {
    let c = (Math.min(...r.doors) + Math.max(...r.doors) + 1) / 2; const y = Math.min(h - 1.4, 3.2); if (y < 2.6) return; const size = r.b - r.a - 0.6, wide = (t: string) => Math.max(5, Math.ceil((words(t).w + 12) / HX * 2) / 2);
    // a long name gets a longer board, and a very long one two lines
    let lines = [st.gymName.trim()]; if (wide(lines[0]) > Math.min(6.5, size)) { const ws = lines[0].split(/\s+/); let best = 1e9; for (let i = 1; i < ws.length; i++) { const two = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')], n = Math.max(...two.map((t) => words(t).w)); if (n < best) { best = n; lines = two; } } }
    const w = Math.min(size, Math.max(...lines.map(wide))), H = lines.length > 1 ? 41 : 27; lines = lines.map((t) => { while (t.length > 1 && words(t).w > w * HX - 6) t = t.slice(0, -1).trimEnd(); return t; }); c = Math.max(r.a + 0.3 + w / 2, Math.min(r.b - 0.3 - w / 2, c));
    const b = new Flat(w * HX, H); b.rect(0, 0, b.w, H, I('#232b38')); b.rect(0, 0, b.w, 3, I('#f0862e')); b.rect(0, H - 1, b.w, 1, I('#4a586e')); lines.forEach((t, i) => b.say(t, b.w / 2, lines.length > 1 ? 29 - i * 14 : 14, I('#fff6e2'))); this.R.hang(b, at(c - w / 2, y, -0.06), at(c + w / 2, y, -0.06), 0, 0.02); }

  /** the edge of the roof along the top of a back wall: a strip of tiles with the timber trusses showing under it */
  private eaves(r: Run, at: (t: number, y: number, d: number) => V, H: number, sky: string) {
    const R = this.R, T = WALL_T, a = r.a, b = r.b, d1 = -1.1, y0 = H + 0.02, y1 = H + 0.62, C = I('#66748c'), P = R.px(...at(a, 0, 0)), Q = R.px(...at(b, 0, 0)), sl = (Q.y - P.y) / (Q.x - P.x) > 0 ? 1 : -1;
    // trusses: a rail along the bottom, one along the top, and the struts between
    for (const [y, w] of [[H - 0.3, 3], [H + 0.42, 3]]) R.line(at(a, y, d1 + 0.1), at(b, y, d1 + 0.1), y < H ? TIMBER2 : TIMBER, w, 0.02, DARK);
    const n = Math.max(1, Math.round((b - a) / 1.25)), s = (b - a) / n; for (let i = 0; i < n; i++) { const t = a + i * s; R.line(at(t, i & 1 ? H + 0.42 : H - 0.3, d1 + 0.1), at(t + s, i & 1 ? H - 0.3 : H + 0.42, d1 + 0.1), TIMBER, 2, 0.015, DARK); if (i % 3 === 0) { R.line(at(t, H - 0.3, d1 + 0.1), at(t, H - 0.75, 0), TIMBER2, 3, 0.01, DARK); R.line(at(t, H - 0.3, d1 + 0.1), at(t, H - 0.3, 0), TIMBER, 2, 0.01, DARK); } }
    R.line(at(b, H - 0.3, d1 + 0.1), at(b, H + 0.42, d1 + 0.1), TIMBER, 2, 0.015, DARK); R.line(at(a, H - 0.3, d1 + 0.1), at(a, H + 0.42, d1 + 0.1), TIMBER, 2, 0.015, DARK);
    const tile = (u: number, v: number, _i: number, x: number, y: number) => { const row = mod(y - (sl * x) / 2, 5) | 0; if (sky === 'snow') return v < 0.06 || noise(x >> 3, y >> 1) > 0.93 ? SNOW2 : SNOW; void u; const c = row === 0 ? dim(C, 0.76) : (x + (Math.floor((y - (sl * x) / 2) / 5) & 1) * 4) % 8 === 0 ? dim(C, 0.84) : noise(x >> 3, Math.floor((y - (sl * x) / 2) / 5)) > 0.7 ? dim(C, 1.08) : C; return sky === 'frost' && noise(x, y >> 1) > 0.5 ? mix(c, SNOW, 0.4) : sky === 'wet' ? dim(c, 0.86) : c; };
    R.quad(at(a - 0.2, y0, T + 0.35), at(b + 0.2, y0, T + 0.35), at(b + 0.2, y1, d1), at(a - 0.2, y1, d1), tile, OUT, 0.03);
    R.quad(at(a - 0.2, y1 - 0.17, d1), at(b + 0.2, y1 - 0.17, d1), at(b + 0.2, y1, d1), at(a - 0.2, y1, d1), (_u, v) => (v > 0.8 ? STEEL2 : STEEL), OUT, 0.035);
    for (const [t, s2] of [[a - 0.2, -1], [b + 0.2, 1]]) { const ex = r.dir === 0 ? s2 : 0, ez = r.dir === 1 ? s2 : 0; if (turnA(R.turn, ex, ez) + turnB(R.turn, ex, ez) > 0) R.quad(at(t, y0 - 0.17, T + 0.35), at(t, y1 - 0.17, d1), at(t, y1, d1), at(t, y0, T + 0.35), STEEL, OUT, 0.035); }
  }
  /** a striped awning over the way in, when that's at the front */
  private door(st: GameState) {
    const R = this.R, ep = entrancePoints(st), n = ep.normal, d = ep.door, ax = n.z ? 1 : 0, az = n.x ? 1 : 0, X = d.x + n.x * WALL_T, Z = d.z + n.z * WALL_T, front = turnA(R.turn, n.x, n.z) + turnB(R.turn, n.x, n.z) > 0; if (!front) return;
    for (const s of [-1.12, 1.12]) { R.box(X + ax * s - 0.09, 0, Z + az * s - 0.09, X + ax * s + 0.09, 2.4, Z + az * s + 0.09, hex('#3d4a5c')); R.box(X + ax * s - 0.16, 0, Z + az * s - 0.16, X + ax * s + 0.16, 0.12, Z + az * s + 0.16, hex('#64748a')); }
    const lo = [X - ax * 1.4, Z - az * 1.4], hi = [X + ax * 1.4, Z + az * 1.4], o = 0.95, red = I('#e8432e'), wh = I('#fff8ea');
    R.quad([lo[0] - n.x * 0.1, 2.85, lo[1] - n.z * 0.1], [hi[0] - n.x * 0.1, 2.85, hi[1] - n.z * 0.1], [hi[0] + n.x * o, 2.36, hi[1] + n.z * o], [lo[0] + n.x * o, 2.36, lo[1] + n.z * o], (u, v) => (v > 0.95 ? I('#8f2418') : Math.floor(u * 9) & 1 ? wh : red), 0, 0.02);
    R.quad([lo[0] + n.x * o, 2.1, lo[1] + n.z * o], [hi[0] + n.x * o, 2.1, hi[1] + n.z * o], [hi[0] + n.x * o, 2.36, hi[1] + n.z * o], [lo[0] + n.x * o, 2.36, lo[1] + n.z * o], (u, v) => { const q = mod(u * 9, 1); return v < 0.4 && (q < 0.18 || q > 0.82) ? 0 : dim(Math.floor(u * 9) & 1 ? wh : red, 0.85); }, 0, 0.02);
  }

  /** what stands against the walls, and what hangs on them between the windows */
  fittings(st: GameState) {
    const R = this.R; for (const s of standing(st)) { if (turnA(R.turn, s.nx, s.nz) + turnB(R.turn, s.nx, s.nz) <= 0) continue; let k = 0; for (let r = 0; r < 4; r++) { const f = frontDir(r); if (Math.abs(f.x - s.nx) < 0.1 && Math.abs(f.z - s.nz) < 0.1) k = facingOf(r, R.turn); } const p = R.px(s.x, 0.01, s.z); R.stamp(pic('kit_' + s.kind, k), p.x, p.y, p.d, 0); }
    if (st.scenarioId === 'sandbox_empty') return; let n = 0;
    for (const c of clearStretches(st)) {
      const nx = c.dir === 1 ? -c.side : 0, nz = c.dir === 0 ? -c.side : 0; if (turnA(R.turn, nx, nz) + turnB(R.turn, nx, nz) <= 0) continue; const q = (t: number, y: number): V => (c.dir === 0 ? [t, y, c.line + nz * 0.03] : [c.line + nx * 0.03, y, t]), own = this.holes.find((o) => o.r.dir === c.dir && o.r.line === c.line && o.r.side === c.side && o.r.a <= c.t0 && o.r.b >= c.t1)?.h ?? [];
      for (let m = c.t0 + 0.9, last = -9; m < c.t1 - 0.8; m += 0.25) {
        if (m - last < 4.4 || own.some((h) => m > h.t0 - 0.85 && m < h.t1 + 0.85)) continue; last = m;
        n++; if (n % 3 === 0) { const a = R.px(...q(m, 2.5)); R.disc(a.x, a.y, a.d + 0.06, 9.5, [40, 44, 60], 0); R.disc(a.x, a.y, a.d + 0.07, 8, [255, 252, 240], 0); for (let i = 0; i < 6; i++) R.dot(a.x, a.y - i, a.d + 0.08, I('#28303e')); for (let i = 0; i < 4; i++) R.dot(a.x + i, a.y + (i >> 1), a.d + 0.08, I('#e8432e')); continue; }
        const w = 0.48, y0 = 1.45, y1 = 2.75, P = [['#ff7a45', '#ffd45a', '#2d6f9e'], ['#3aa6a0', '#f6efd9', '#e9573f'], ['#6b4fb0', '#ffb84a', '#f7f0ff'], ['#2a4a7f', '#8fd0ea', '#ffffff']][(n * 7) % 4].map(I); // a print: hills, a sun and a frame
        R.quad(q(m - w, y0), q(m + w, y0), q(m + w, y1), q(m - w, y1), (u, v) => (u < 0.08 || u > 0.92 || v < 0.06 || v > 0.94 ? I('#4a3526') : u < 0.16 || u > 0.84 || v < 0.12 || v > 0.88 ? I('#fffaf0') : Math.hypot(u - 0.62, (v - 0.68) * 1.3) < 0.12 ? P[1] : v < 0.32 + 0.2 * Math.sin(u * 5 + n) ? P[2] : v < 0.45 + 0.13 * Math.sin(u * 7 + n * 2) ? dim(P[2], 1.3) : P[0]), 0, 0.03);
      }
    }
  }
}
