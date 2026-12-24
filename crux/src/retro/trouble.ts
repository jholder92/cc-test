// Disasters in pixels: holds with legs, a tornado of chalk, a bad smell, and cones by whatever is broken.
import { BOARD_TONES as TONES } from '../climbing/boards';
import { MOULDS } from '../climbing/moulds';
import { funnel, type Trouble } from '../sim/disasters';
import type { Sim } from '../sim/sim';
import { clamp } from '../util/math';
import { Pose, TroubleScene, hueOf } from '../world/troubleScene';
import type { Bits } from './bits';
import { PPM, VY, dim, hex, ink, vivid } from './iso';
import type { Live } from './live';
import type { Room } from './room';

const DARK = ink(28, 26, 38), WHITE = ink(255, 255, 255), PALE = ink(214, 224, 236), BLUE = ink(150, 168, 196), SHOE = ink(240, 232, 210), GREEN = ink(150, 214, 40), GREEN2 = ink(84, 140, 20), HAZE = ink(158, 214, 50);
const CONE = ['....o....', '....o....', '...owo...', '...www...', '..wwwww..', '..ooooo..', '..ooooo..', '.wwwwwww.', '.ooooooo.', 'kkkkkkkkk', '.kkkkkkk.'], CC: Record<string, number> = { o: ink(255, 106, 34), w: ink(255, 246, 232), k: ink(44, 40, 56) };
export class PixelTrouble {
  private act = new TroubleScene(); private pose = new Pose(); private inks = new Map<number, number>();
  private hue(h: number) { let c = this.inks.get(h); if (c === undefined) { const v = vivid(hex(hueOf(h, TONES)), 1.75); this.inks.set(h, (c = ink(v[0], v[1], v[2]))); } return c; }
  draw(L: Live, R: Room, dt: number, sim: Sim, bits: Bits) {
    const T = sim.trouble, A = this.act; A.update(dt, sim, (x, z) => sim.nav.heightAt(x, z), (x, y, z, n, s, r, tint, dx, dz) => bits.puff(x, y, z, n, s * 0.5, r, tint && (tint === 'orange' ? ink(255, 140, 34) : ink(238, 255, 150)), dx, dz));
    for (const c of A.cones) { const p = R.px(c.x, c.y, c.z), X = Math.round(p.x), Y = Math.round(p.y); L.under(p, 6, 0.24); CONE.forEach((r, j) => [...r].forEach((q, i) => { if (q !== '.') L.dot(X + i - 4, Y + j - 8, p.d + 0.12, i > 5 && q !== 'k' ? dim(CC[q], 0.8) : CC[q]); })); }
    for (const s of A.shards) { const p = R.px(s.p.x, s.p.y, s.p.z), x = Math.round(p.x), y = Math.round(p.y), C = this.hue(s.hue); L.dot(x, y, p.d + 0.05, C); if (s.r > 0.035) { L.dot(x + 1, y, p.d + 0.05, C); L.dot(x, y + 1, p.d + 0.05, dim(C, 0.5)); L.dot(x + 1, y + 1, p.d + 0.05, dim(C, 0.5)); } }
    if (!T) return; if (T.runners.length) this.run(L, R, T); if (T.clouds.length) this.reek(L, R, T); if (T.twister) this.spin(L, R, T);
  }
  private blob(L: Live, x: number, y: number, d: number, rx: number, ry: number, C: number) {
    const X = Math.round(x), Y = Math.round(y), a = Math.ceil(rx), b = Math.ceil(ry), rim = dim(C, 0.42), hi = (C & 255) + ((C >> 8) & 255) + ((C >> 16) & 255) > 620 ? WHITE : ink(Math.min(255, (C & 255) * 0.6 + 110), Math.min(255, ((C >> 8) & 255) * 0.6 + 110), Math.min(255, ((C >> 16) & 255) * 0.6 + 110)), lo = dim(C, 0.76), inn = (i: number, j: number) => (i / rx) ** 2 + (j / ry) ** 2 <= 1.02;
    for (let j = -b - 1; j <= b + 1; j++) for (let i = -a - 1; i <= a + 1; i++) { if (!inn(i, j)) { if (inn(i - 1, j) || inn(i + 1, j) || inn(i, j - 1) || inn(i, j + 1)) L.dot(X + i, Y + j, d - 0.01, rim); continue; } const top = !inn(i, j - 1), low = !inn(i, j + 1); L.dot(X + i, Y + j, d, top && i <= 0 ? hi : low && ry > 1.6 ? lo : C); }
  }
  private run(L: Live, R: Room, T: Trouble) {
    const P = this.pose, A = this.act; for (const q of T.runners) {
      if (q.at === 'gone') continue; const o = R.px(q.x, q.y, q.z); if (o.x < L.X - 12 || o.y < L.Y - 12 || o.x > L.X + L.W + 12 || o.y > L.Y + L.H + 20) continue; P.set(q, A.time); const p = R.px(P.at.x, P.at.y, P.at.z), m = (MOULDS as Record<string, number[]>)[q.shape] ?? MOULDS.jug, k = q.shape === 'rung' ? 1 : q.size, C = this.hue(q.hue);
      const r = R.px(P.at.x + P.r.x, P.at.y + P.r.y, P.at.z + P.r.z), n = R.px(P.at.x + P.n.x, P.at.y + P.n.y, P.at.z + P.n.z), u = R.px(P.at.x + P.u.x, P.at.y + P.u.y, P.at.z + P.u.z), rx = Math.max(1.3, Math.hypot((r.x - p.x) * m[0], (n.x - p.x) * m[2] * 0.7, (u.x - p.x) * m[1]) * k), ry = Math.max(1.1, Math.hypot((r.y - p.y) * m[0], (n.y - p.y) * m[2] * 0.7, (u.y - p.y) * m[1]) * k), z = p.d + 0.13;
      if (q.at !== 'wall' && q.at !== 'drop') L.under(o, rx + 1, 0.22);
      if (P.awake > 0.2) for (const s of [0, 1]) { const h = R.px(P.hip[s].x, P.hip[s].y, P.hip[s].z), f = R.px(P.foot[s].x, P.foot[s].y, P.foot[s].z); h.d = z - 0.03; f.d = z - 0.03; L.line(h, f, DARK); const X = Math.round(f.x), Y = Math.round(f.y); L.dot(X, Y, z - 0.02, SHOE); L.dot(X + (n.x > p.x ? 1 : -1), Y, z - 0.02, SHOE); }
      this.blob(L, p.x, p.y, z, rx, ry, C);
      // eyes, unless it's running the other way
      if (P.awake > 0.35 && n.d > p.d - 0.12) { const e = R.px(P.eyes.x, P.eyes.y, P.eyes.z), X = Math.round(e.x), Y = Math.round(e.y), g = n.x > p.x + 3 ? 1 : n.x < p.x - 3 ? 0 : -1, big = rx > 2.4; for (const s of [-1, 1]) { const x = X + (s < 0 ? (big ? -2 : -1) : big ? 1 : 1); if (P.blink) { L.dot(x, Y, z + 0.02, DARK); if (big) L.dot(x + 1, Y, z + 0.02, DARK); continue; } if (!big) { L.dot(x, Y - 1, z + 0.02, WHITE); L.dot(x, Y, z + 0.02, DARK); continue; } for (let j = -1; j <= 1; j++) for (let i = 0; i < 2; i++) L.dot(x + i, Y + j, z + 0.02, WHITE); L.dot(x + (g < 0 ? (s < 0 ? 1 : 0) : g), Y, z + 0.03, DARK); L.dot(x + (g < 0 ? (s < 0 ? 1 : 0) : g), Y + 1, z + 0.03, DARK); } }
    }
  }
  private spin(L: Live, R: Room, T: Trouble) {
    const w = T.twister!, t = this.act.time, top = w.h * Math.max(0.02, w.power), rows = Math.ceil(top * VY); { const o = R.px(w.x, 0.02, w.z); L.under(o, 13 * w.power, 0.3); }
    // things on the far side first; the ones in front are nearer, so they win by themselves
    this.act.carried(T, (x, y, z, i) => { const p = R.px(x, y, z); this.blob(L, p.x, p.y, p.d, 2.6, 1.9, this.hue(w.bits[i].hue)); });
    for (let j = 0; j <= rows; j++) {
      const y = (j / rows) * top, f = funnel(w, y, t), p = R.px(f.x, y, f.z), rx = f.r * PPM * (1 + 0.05 * Math.sin(t * 9 + j * 0.3)), n = Math.ceil(rx), X = Math.round(p.x), Y = Math.round(p.y);
      for (let i = -n; i <= n; i++) { const s = clamp(i / rx, -1, 1), a = Math.asin(s) / Math.PI, deep = Math.sqrt(1 - s * s), v = (((a * 1.15 - w.spin * 0.16 + y * 1.5 + 0.06 * Math.sin(j * 0.21 + t * 3)) % 1) + 1) % 1, v2 = (((a * 1.7 - w.spin * 0.24 + y * 2.35) % 1) + 1) % 1, d = p.d + f.r * deep * 0.6, edge = Math.abs(i) >= n - 1;
        const c = edge ? (v < 0.8 ? BLUE : 0) : v < 0.3 ? WHITE : v < 0.44 ? PALE : v < 0.5 ? BLUE : v2 < 0.2 ? WHITE : v2 < 0.3 ? PALE : v2 < 0.35 ? BLUE : 0; if (c) L.dot(X + i, Y, d, c); else L.wash(X + i, Y, d - 0.02, (i + Y) & 1 ? WHITE : PALE, 0.58); }
    }
    // the skirt of dust round its foot
    for (let i = 0; i < 40; i++) { const a = i * 2.4 + w.spin * 0.9, r = (0.45 + 0.35 * Math.sin(i * 7 + t * 4)) * w.power, p = R.px(w.x + Math.sin(a) * r, 0.06 + 0.12 * ((i * 0.37 + t) % 1), w.z + Math.cos(a) * r), x = Math.round(p.x), y = Math.round(p.y); for (let j = -2; j <= 2; j++) for (let k = -3; k <= 3; k++) if (k * k + j * j * 2 < 9) L.wash(x + k, y + j, p.d + 0.1, WHITE, 0.42); }
  }
  private reek(L: Live, R: Room, T: Trouble) {
    for (const q of T.clouds) if (q.k > 0.03) { const p = R.px(q.x, q.y - 0.1, q.z), rx = 27 * q.k * (1 + 0.07 * Math.sin(this.act.time * 1.3 + q.seed * 9)), ry = rx * 0.46, X = Math.round(p.x), Y = Math.round(p.y); for (let j = -Math.ceil(ry); j <= ry; j++) for (let i = -Math.ceil(rx); i <= rx; i++) { const e = (i / rx) ** 2 + (j / ry) ** 2; if (e > 1 || (e > 0.62 && (i + X + j + Y) & 1)) continue; L.wash(X + i, Y + j, p.d + 0.25 + j * 0.04, HAZE, e > 0.62 ? 0.16 : 0.2); } }
    this.act.whiffs(T, (x, y, z, k, t, yaw) => { const p = R.px(x, y, z), n = Math.round(15 * k), X = Math.round(p.x), Y = Math.round(p.y); for (let j = 0; j < n; j++) { const s = Math.round(Math.sin(j * 0.75 + yaw + t * 3) * 1.6); L.dot(X + s, Y - j, p.d + 0.2, GREEN); L.dot(X + s + 1, Y - j, p.d + 0.19, GREEN2); } });
  }
}
