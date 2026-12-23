// The weather outside, what comes through the roof, and the coloured floor maps.
import type { GameState } from '../sim/types';
import type { Footfall, MapKind } from '../sim/footfall';
import { CELL } from '../sim/footfall';
import type { Sim } from '../sim/sim';
import { town } from '../sim/town';
import { WEATHER } from '../content/town';
import { RAMPS } from '../world/heatmap';
import { hash2 } from '../util/math';
import { ink } from './iso';
import type { Live } from './live';
import type { Room } from './room';

/** what today's weather has done to the ground outside */
export const underfoot = (st: GameState): 'dry' | 'wet' | 'snow' | 'frost' => { const w = WEATHER[town(st).weather[0]]; return w.id === 'snow' ? 'snow' : w.id === 'frost' ? 'frost' : w.wet ? 'wet' : 'dry'; };
export class Sky {
  private t = 0; private level = 0; private flash = 0; private snow = false; private wet = 0.35; private map: { key: string; t: number; c: Float32Array } | null = null;
  step(dt: number, sim: Sim) {
    this.t += dt; const w = WEATHER[town(sim.st).weather[0]], want = w.wet ? (w.id === 'storm' ? 1 : 0.7) : 0; this.level += Math.max(-dt * 0.5, Math.min(dt * 0.5, want - this.level)); if (want) this.snow = w.id === 'snow';
    this.flash = Math.max(0, this.flash - dt * 4); if (w.id === 'storm' && Math.random() < dt * 0.045) this.flash = 1; this.wet += ((w.wet === 1 ? 1 : 0.55) - this.wet) * Math.min(1, dt * 0.15);
  }
  /** rain and snow fall round the building, never across the view into it */
  draw(L: Live, R: Room, home: { x0: number; x1: number; z0: number; z1: number }) {
    if (this.level < 0.02) return; const { W, H, X, Y } = L, n = Math.round(((W * H) / (this.snow ? 420 : 520)) * this.level), top = 380, A = ink(190, 220, 246), B = ink(255, 255, 255);
    for (let i = 0; i < n; i++) {
      const h = hash2(i, 5), sp = this.snow ? 26 + h * 26 : 420 + h * 130, x = Math.floor((((hash2(i, 1) * W * 1.2 + (this.snow ? Math.sin(this.t * (0.5 + h) + i) * 10 : -this.t * sp * 0.2) - X) % W) + W) % W), y = Math.floor((((hash2(i, 2) * H + this.t * sp - Y) % H) + H) % H), up = hash2(i, 3) * top;
      // where on the ground this one is over
      const f = R.floorAt(x + X, y + Y + up); if (f.x > home.x0 - 1 && f.x < home.x1 + 1 && f.z > home.z0 - 1 && f.z < home.z1 + 1) continue; const g = R.floorAt(x + X, y + Y); if (g.x > home.x0 - 0.2 && g.x < home.x1 + 0.2 && g.z > home.z0 - 0.2 && g.z < home.z1 + 0.2) continue;
      const z = R.px(f.x, up / 29.4, f.z).d + 0.4;
      if (this.snow) { L.dot(x + X, y + Y, z, B); if (h > 0.6) { L.dot(x + X + 1, y + Y, z, B); L.dot(x + X, y + Y + 1, z, B); } } else for (let k = 0; k < 7; k++) L.wash(x + X - Math.round(k * 0.25), y + Y + k, z, A, 0.5);
    }
    // little rings where the rain lands
    if (!this.snow) for (let i = 0; i < n * 0.4; i++) { const q = (this.t * 1.7 + hash2(i, 8)) % 1, c = Math.floor(this.t * 1.7 + hash2(i, 8)), x = Math.floor(hash2(i, c) * W) + X, y = Math.floor(hash2(c, i) * H) + Y, f = R.floorAt(x, y); if (f.x > home.x0 - 1 && f.x < home.x1 + 1 && f.z > home.z0 - 1 && f.z < home.z1 + 1) continue; const z = R.px(f.x, 0, f.z).d, r = 1 + Math.floor(q * 3); L.wash(x - r, y, z + 0.02, B, 0.5 * (1 - q)); L.wash(x + r, y, z + 0.02, B, 0.5 * (1 - q)); L.wash(x, y - (r >> 1), z + 0.02, B, 0.4 * (1 - q)); L.wash(x, y + (r >> 1), z + 0.02, B, 0.4 * (1 - q)); }
  }
  /** a hole in the roof: a puddle, drips, a bucket if somebody has fetched one, and a warning sign */
  leak(L: Live, R: Room, sim: Sim) {
    const l = town(sim.st).leak; if (!l) return; const y0 = sim.nav.heightAt(l.x, l.z), P = R.px(l.x, y0 + 0.02, l.z), wet = WEATHER[town(sim.st).weather[0]].wet === 1, rx = 21 * this.wet, C = ink(96, 178, 226), LI = ink(214, 244, 255);
    for (let j = -14; j <= 14; j++) for (let i = -26; i <= 26; i++) { const a = Math.atan2(j * 2, i), r = Math.hypot(i, j * 2) / (rx * (1 + 0.16 * Math.sin(a * 2 + 1) + 0.1 * Math.sin(a * 5 + 2))); if (r > 1) continue; L.wash(P.x + i | 0, P.y + j | 0, P.d + j * 0.05 + 0.05, r > 0.88 ? LI : (i * 3 + j * 7 + Math.floor(this.t * 3)) % 23 === 0 ? LI : C, r > 0.88 ? 0.55 : 0.6); }
    const F = 6.5 * 29.4, end = l.bucket ? 9 : 0; if (wet) for (let i = 0; i < 3; i++) { const q = (this.t * 0.62 + i / 3) % 1, u = q * 1.4, y = F * (1 - u * u); if (y > end) for (let k = 0; k < 4; k++) L.dot(P.x | 0, (P.y - y - k) | 0, P.d + 0.3 + y / 60, k ? C : LI); else { const e = (u - Math.sqrt(1 - end / F)) * 4; if (e > 0 && e < 1) { const r = 2 + e * (l.bucket ? 3 : 14); for (let a = 0; a < 20; a++) L.wash((P.x + Math.cos(a * 0.314) * r) | 0, (P.y - end + Math.sin(a * 0.314) * r * 0.5) | 0, P.d + 0.4, LI, 0.8 * (1 - e)); } } }
    if (l.bucket) for (let y = 0; y < 10; y++) { const w = 4 + Math.floor(y / 4); for (let x = -w; x <= w; x++) L.dot((P.x + x) | 0, (P.y + 2 - y + Math.round(Math.sqrt(1 - (x / (w + 0.5)) ** 2) * 2)) | 0, P.d + 0.2, Math.abs(x) === w ? ink(18, 44, 84) : y > 8 ? ink(170, 220, 255) : x < -1 ? ink(74, 150, 240) : ink(44, 108, 200)); }
    const s = R.px(l.x + 1.02, y0, l.z); for (let y = 0; y < 17; y++) { const w = 1 + Math.floor((17 - y) / 3.4); for (let x = -w; x <= w; x++) L.dot((s.x + x) | 0, (s.y - y) | 0, s.d + 0.1 + y * 0.01, Math.abs(x) === w || y === 0 || y === 16 ? ink(90, 60, 8) : y > 6 && y < 12 && x === 0 ? ink(60, 40, 10) : ink(255, 210, 40)); }
  }
  /** how busy or happy each part of the gym is, as coloured squares */
  floor(L: Live, R: Room, dt: number, air: Footfall, kind: MapKind | null) {
    if (!kind) { this.map = null; return; } if (!this.map || this.map.key !== kind || (this.map.t -= dt) < 0) { const c = new Float32Array(air.w * air.h * 4); for (let i = 0; i < air.w * air.h; i++) { const [k, a] = RAMPS[kind].at(air.value(kind, i)); c.set([...k, air.owned(i) ? a : 0], i * 4); } this.map = { key: kind, t: 0.5, c }; }
    const c = this.map.c, { X, Y, W, H } = L; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const j = (y + Y) * R.w + x + X; if (x + X < 0 || y + Y < 0 || x + X >= R.w || y + Y >= R.h) continue; const f = R.floorAt(x + X, y + Y); if (f.x < 0 || f.z < 0) continue; const u = Math.floor(f.x / CELL), v = Math.floor(f.z / CELL); if (u >= air.w || v >= air.h) continue; const i = (v * air.w + u) * 4, a = c[i + 3]; if (a < 0.03) continue; const fd = R.px(f.x, 0, f.z).d; if (R.d[j] > fd + 0.3) continue; const e = f.x % CELL < 0.06 || f.z % CELL < 0.06; L.wash(x + X, y + Y, fd + 0.32, ink(c[i], c[i + 1], c[i + 2]), Math.min(0.86, a * (e ? 1.15 : 0.95))); }
  }
  /** a flash of lightning */
  light(g: CanvasRenderingContext2D, W: number, H: number) { if (this.flash > 0.02) { g.fillStyle = `rgba(230,240,255,${(this.flash * 0.35).toFixed(2)})`; g.fillRect(0, 0, W, H); } }
}
