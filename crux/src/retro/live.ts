// Everything that moves is drawn into this one layer, a pixel at a time, each pixel knowing how near it
// is. That is what lets a rope pass in front of a climber's legs and behind their head, somebody walk
// between two others, and a splash land on the right side of the pool edge.
import type { V3 } from '../util/math';
import type { Spr } from './iso';
import type { Room } from './room';

const T = 32;
export const blend = (a: number, b: number, k: number) => { const q = 1 - k; return (0xff000000 | ((((a >> 16) & 255) * q + ((b >> 16) & 255) * k) << 16) | ((((a >> 8) & 255) * q + ((b >> 8) & 255) * k) << 8) | ((a & 255) * q + (b & 255) * k)) >>> 0; };
type P = { x: number; y: number; d: number };
export class Live {
  canvas = document.createElement('canvas'); private g = this.canvas.getContext('2d')!; private img = new ImageData(1, 1); c = new Uint32Array(1); d = new Float32Array(1);
  X = 0; Y = 0; W = 0; H = 0; private tw = 0; private dirty = new Uint8Array(0); private was = new Uint8Array(0); private R!: Room;
  /** Start a frame: the window at (X, Y) in the room picture, W by H. */
  begin(R: Room, X: number, Y: number, W: number, H: number) {
    this.R = R; this.X = X; this.Y = Y;
    if (W !== this.W || H !== this.H) { this.W = this.canvas.width = W; this.H = this.canvas.height = H; this.img = new ImageData(W, H); this.c = new Uint32Array(this.img.data.buffer); this.d = new Float32Array(W * H).fill(-1e9); this.tw = Math.ceil(W / T); this.dirty = new Uint8Array(this.tw * Math.ceil(H / T)); this.was = new Uint8Array(this.dirty.length); }
    const { tw, was, dirty } = this; was.set(dirty); dirty.fill(0);
    // wiped a run of tiles at a time
    for (let r = 0, t = 0; t < was.length; r++, t += tw) for (let i = 0; i < tw; i++) { if (!was[t + i]) continue; let n = 1; while (i + n < tw && was[t + i + n]) n++; const x0 = i * T, x1 = Math.min(W, (i + n) * T), y1 = Math.min(H, (r + 1) * T); for (let y = r * T; y < y1; y++) { this.c.fill(0, y * W + x0, y * W + x1); this.d.fill(-1e9, y * W + x0, y * W + x1); } i += n; }
  }
  end(g: CanvasRenderingContext2D) {
    const { tw, was, dirty, W, H } = this;
    for (let t = 0; t < dirty.length; t++) if (dirty[t] || was[t]) { const x = (t % tw) * T, y = Math.floor(t / tw) * T; let n = 1; while ((t + n) % tw && (dirty[t + n] || was[t + n])) n++; this.g.putImageData(this.img, 0, 0, x, y, Math.min(W - x, T * n), Math.min(H - y, T)); t += n - 1; }
    g.drawImage(this.canvas, 0, 0);
  }
  /** one pixel, at a place in the room picture */
  dot(x: number, y: number, z: number, col: number) {
    x -= this.X; y -= this.Y; if (x < 0 || y < 0 || x >= this.W || y >= this.H) return; const i = y * this.W + x; if (z < this.d[i]) return; const R = this.R, X = x + this.X, Y = y + this.Y; if (X < 0 || Y < 0 || X >= R.w || Y >= R.h || z < R.d[Y * R.w + X]) return;
    this.c[i] = col; this.d[i] = z; this.dirty[(y >> 5) * this.tw + (x >> 5)] = 1;
  }
  /** tint whatever is there already: shadows, light, water, haze */
  wash(x: number, y: number, z: number, col: number, k: number) {
    x -= this.X; y -= this.Y; if (x < 0 || y < 0 || x >= this.W || y >= this.H) return; const i = y * this.W + x; if (z < this.d[i]) return; const R = this.R, X = x + this.X, Y = y + this.Y; if (X < 0 || Y < 0 || X >= R.w || Y >= R.h) return; const j = Y * R.w + X; if (z < R.d[j]) return;
    this.c[i] = blend(this.c[i] || R.c[j] || 0xff2e2016, col, k); this.dirty[(y >> 5) * this.tw + (x >> 5)] = 1;
  }
  /** the same, but only over something that's been drawn this frame */
  tint(x: number, y: number, z: number, col: number, k: number) { const X = x - this.X, Y = y - this.Y; if (X < 0 || Y < 0 || X >= this.W || Y >= this.H) return; const i = Y * this.W + X; if (this.c[i] && z >= this.d[i]) this.c[i] = blend(this.c[i], col, k); }
  put(s: Spr, x: number, y: number, z: number, flip = false) { x -= s.ax; y -= s.ay; for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const k = j * s.w + (flip ? s.w - 1 - i : i), q = s.c[k]; if (q) this.dot(x + i, y + j, z + s.d[k], q); } }
  /** a line in the room, `wide` pixels across, with a darker edge underneath */
  line(a: P, b: P, col: number, edge = 0, push = 0) {
    const dx = b.x - a.x, dy = b.y - a.y, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)))), steep = Math.abs(dy) >= Math.abs(dx);
    for (let i = 0; i <= n; i++) { const t = i / n, x = Math.round(a.x + dx * t), y = Math.round(a.y + dy * t), z = a.d + (b.d - a.d) * t + push; if (edge) this.dot(steep ? x + 1 : x, steep ? y : y + 1, z - 0.004, edge); this.dot(x, y, z, col); }
  }
  path(ps: P[], col: number, edge = 0, push = 0) { for (let i = 0; i + 1 < ps.length; i++) this.line(ps[i], ps[i + 1], col, edge, push); }
  /** a filled shape between corners in the room; the painter gets the pixel, or a colour does for all of it */
  poly(q: P[], paint: number | ((x: number, y: number, z: number) => void), push = 0) {
    for (let k = 1; k + 1 < q.length; k++) {
      const A = q[0], B = q[k], C = q[k + 1], ar = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y); if (Math.abs(ar) < 1e-6) continue;
      const x0 = Math.max(this.X, Math.floor(Math.min(A.x, B.x, C.x))), x1 = Math.min(this.X + this.W - 1, Math.ceil(Math.max(A.x, B.x, C.x))), y0 = Math.max(this.Y, Math.floor(Math.min(A.y, B.y, C.y))), y1 = Math.min(this.Y + this.H - 1, Math.ceil(Math.max(A.y, B.y, C.y)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + 0.5, Y = y + 0.5, a = ((B.x - X) * (C.y - Y) - (C.x - X) * (B.y - Y)) / ar, b = ((C.x - X) * (A.y - Y) - (A.x - X) * (C.y - Y)) / ar, c = 1 - a - b; if (a < -1e-4 || b < -1e-4 || c < (k > 1 ? -1e-4 : -1e-4)) continue; const z = a * A.d + b * B.d + c * C.d + push; if (typeof paint === 'number') this.dot(x, y, z, paint); else paint(x, y, z); }
    }
  }
  /** a small round thing with a dark rim */
  ball(p: P, r: number, col: number, rim = 0, push = 0) { const R = Math.ceil(r + (rim ? 1 : 0)), X = Math.round(p.x), Y = Math.round(p.y); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const e = Math.hypot(i, j); if (e <= r) this.dot(X + i, Y + j, p.d + push, col); else if (rim && e <= r + 1) this.dot(X + i, Y + j, p.d + push - 0.01, rim); } }
  /** the soft patch of dark under somebody's feet */
  under(p: P, r: number, k = 0.3) { const X = Math.round(p.x), Y = Math.round(p.y); for (let j = -Math.ceil(r / 2); j <= r / 2; j++) for (let i = -Math.ceil(r); i <= r; i++) if (Math.hypot(i, j * 2) <= r) this.wash(X + i, Y + j, p.d + 0.1 + j * 0.05, 0xff1f1510, k); }
}
/** where a point in the room lands in the picture */
export const at = (R: Room, p: V3) => R.px(p.x, p.y, p.z);
