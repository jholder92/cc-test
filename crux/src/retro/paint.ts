// Puts pixels down. Works in metres, knows how near everything is, and keeps what each pixel belongs to.
import { HX, HY, KD, KY, VY, backX, backZ, dim, hex, ink, turnA, turnB, type Spr } from './iso';

export type V = [number, number, number];
/** A colour, or something that picks one from how far across and along a patch it is. Nothing (0) leaves a hole. */
export type Paint = number | ((u: number, v: number, at: number, x: number, y: number) => number);
export const noise = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const mod = (a: number, n: number) => a - Math.floor(a / n) * n;
export const I = (h: string) => ink(...hex(h));
export const mix = (a: number, b: number, k: number) => { const q = 1 - k; return ink((a & 255) * q + (b & 255) * k, ((a >> 8) & 255) * q + ((b >> 8) & 255) * k, ((a >> 16) & 255) * q + ((b >> 16) & 255) * k); };
/** Marks kept with a pixel so that night can fall properly: a light, a window of ours that goes dark blue, open air. */
export const LIT = -2000000000, PANE = -2000000001, OUT = -2000000002;

/** A flat drawing, bottom row first, to be hung on a wall. A mark of 1 is something that shines at night, 2 is glass you can see through. */
export class Flat {
  c: Uint32Array; t: Uint8Array;
  constructor(readonly w: number, readonly h: number) { this.c = new Uint32Array(w * h); this.t = new Uint8Array(w * h); }
  dot(x: number, y: number, C: number, t = 0) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const i = y * this.w + x; this.c[i] = C; this.t[i] = t; }
  rect(x: number, y: number, w: number, h: number, C: number, t = 0) { const x1 = Math.min(this.w, x + w), y1 = Math.min(this.h, y + h); for (let j = Math.max(0, y); j < y1; j++) for (let i = Math.max(0, x); i < x1; i++) { const k = j * this.w + i; this.c[k] = C; this.t[k] = t; } }
  each(f: (c: number, x: number, y: number) => number) { for (let j = 0, k = 0; j < this.h; j++) for (let i = 0; i < this.w; i++, k++) if (this.c[k]) this.c[k] = f(this.c[k], i, j); return this; }
  say(text: string, cx: number, cy: number, C: number, room = this.w - 6) { const t = words(text); if (t.w > room) return; const x0 = Math.round(cx - t.w / 2); for (const [x, y] of t.at) this.dot(x0 + x, cy - y, C); }
}

export class Painter {
  w = 0; h = 0; /** where the corner of the map lands in the picture */ ox = 0; oy = 0; turn = 0;
  c = new Uint32Array(0); d = new Float32Array(0); id = new Int32Array(0);
  /** set by a painter to mark the pixel it's about to give a colour to */
  tag = 0;

  px(x: number, y: number, z: number) { const a = turnA(this.turn, x, z), b = turnB(this.turn, x, z); return { x: (a - b) * HX + this.ox, y: (a + b) * HY - y * VY + this.oy, d: KD * (a + b) + KY * y }; }
  floorAt(px: number, py: number) { const s = (px - this.ox) / HX, t = (py - this.oy) / HY, a = (s + t) / 2, b = (t - s) / 2; return { x: backX(this.turn, a, b), z: backZ(this.turn, a, b) }; }
  stamp(s: Spr | null, X: number, Y: number, z: number, id: number) {
    if (!s) return; const x0 = Math.round(X) - s.ax, y0 = Math.round(Y) - s.ay;
    for (let j = Math.max(0, -y0); j < s.h && y0 + j < this.h; j++) for (let i = Math.max(0, -x0); i < s.w && x0 + i < this.w; i++) { const k = j * s.w + i, q = s.c[k]; if (!q) continue; const o = (y0 + j) * this.w + x0 + i, e = z + s.d[k] + 0.03; if (e < this.d[o]) continue; this.d[o] = e; this.c[o] = q; this.id[o] = id; }
  }
  dot(x: number, y: number, z: number, col: number, id = -1) { const X = Math.round(x), Y = Math.round(y); if (X < 0 || Y < 0 || X >= this.w || Y >= this.h) return; const i = Y * this.w + X; if (z < this.d[i]) return; this.d[i] = z; this.c[i] = col; if (id !== -1) this.id[i] = id; }
  shade(x0: number, z0: number, x1: number, z1: number, k: number) { this.quad([x0, 0.004, z0], [x1, 0.004, z0], [x1, 0.004, z1], [x0, 0.004, z1], (_u, _v, i) => dim(this.c[i], k), 0); }

  /** A flat patch between four corners. The painter gets how far across and along it is, 0 to 1; painting 0 leaves a hole. */
  quad(p: V, q: V, r: V, s: V, paint: number | ((u: number, v: number, at: number, x: number, y: number) => number), id = 0, push = 0) { this.tri(p, q, r, [0, 0], [1, 0], [1, 1], paint, id, push); this.tri(p, r, s, [0, 0], [1, 1], [0, 1], paint, id, push); }
  tri(p: V, q: V, r: V, tp: number[], tq: number[], tr: number[], paint: number | ((u: number, v: number, at: number, x: number, y: number) => number), id: number, push: number) {
    const A = this.px(...p), B = this.px(...q), C = this.px(...r), ar = (B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y); if (Math.abs(ar) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(A.x, B.x, C.x))), x1 = Math.min(this.w - 1, Math.ceil(Math.max(A.x, B.x, C.x))), y0 = Math.max(0, Math.floor(Math.min(A.y, B.y, C.y))), y1 = Math.min(this.h - 1, Math.ceil(Math.max(A.y, B.y, C.y))), e = -1e-4;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5, a = ((B.x - X) * (C.y - Y) - (C.x - X) * (B.y - Y)) / ar, b = ((C.x - X) * (A.y - Y) - (A.x - X) * (C.y - Y)) / ar, c = 1 - a - b; if (a < e || b < e || c < e) continue;
      const z = a * A.d + b * B.d + c * C.d + push, i = y * this.w + x; if (z < this.d[i]) continue;
      const k = typeof paint === 'number' ? paint : paint(a * tp[0] + b * tq[0] + c * tr[0], a * tp[1] + b * tq[1] + c * tr[1], i, x, y); if (!k) continue; this.d[i] = z; this.c[i] = k; if (id !== -1) this.id[i] = this.tag || id; this.tag = 0;
    }
  }
  /** a plain block, lit from the upper left like everything else */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, col: ArrayLike<number>, id = 0) {
    const C = ink(col[0], col[1], col[2]), t = dim(C, 1), l = dim(C, 0.86), r = dim(C, 0.68);
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], t, id);
    for (const [nx, nz, a, b] of [[1, 0, [x1, z0], [x1, z1]], [-1, 0, [x0, z0], [x0, z1]], [0, 1, [x0, z1], [x1, z1]], [0, -1, [x0, z0], [x1, z0]]] as const) { const A = turnA(this.turn, nx, nz), B = turnB(this.turn, nx, nz); if (A + B < 0) continue; this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], A > 0 ? r : l, id); }
  }
  block(at: (u: number, y: number, z: number) => V, u0: number, u1: number, z0: number, z1: number, y0: number, y1: number, C: number, id: number) { const a = at(u0, 0, z0), b = at(u1, 0, z1); this.box(Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), [C & 255, (C >> 8) & 255, (C >> 16) & 255], id); }
  /** a round hold: dark rim, a bright spot at the top left */
  disc(x: number, y: number, z: number, r: number, col: ArrayLike<number>, id: number, sq = 1) {
    const C = ink(col[0], col[1], col[2]), dk = dim(C, 0.36), sh = dim(C, 0.76), hi = ink(col[0] + 90, col[1] + 90, col[2] + 90), R = r + 0.9, X = Math.round(x), Y = Math.round(y);
    for (let j = -Math.ceil(R); j <= Math.ceil(R); j++) for (let i = -Math.ceil(R); i <= Math.ceil(R); i++) { const e = Math.hypot(i, j / sq); if (e > R) continue; this.dot(X + i, Y + j, z, e > r ? dk : r > 2 && i < 0 && j < 0 && e < r * 0.72 && e > r * 0.2 ? hi : i + j > r * 0.75 ? sh : C, id); }
  }
  /** Hang a drawing between two places, the first column at whichever is further left. */
  hang(b: Flat, p: V, q: V, id = 0, push = 0, k = 1) {
    let A = this.px(...p), B = this.px(...q); if (A.x > B.x) [A, B] = [B, A]; const x0 = Math.round(A.x), x1 = Math.round(B.x), n = x1 - x0; if (n < 1 || x1 < 0 || x0 >= this.w) return;
    for (let x = Math.max(0, -x0); x < n && x0 + x < this.w; x++) {
      const t = (x + 0.5) / n, col = Math.min(b.w - 1, Math.floor(t * b.w)), y0 = Math.round(A.y + (B.y - A.y) * t) - 1, d = A.d + (B.d - A.d) * t + push;
      for (let j = Math.max(0, y0 - this.h + 1); j < b.h && y0 - j >= 0; j++) {
        const o = j * b.w + col, C = b.c[o]; if (!C) continue; const i = (y0 - j) * this.w + x0 + x, z = d + (KY * j) / VY; if (z < this.d[i]) continue; const m = b.t[o];
        this.d[i] = z; this.c[i] = m === 2 ? mix(this.c[i], C, 0.52) : k === 1 ? C : dim(C, k); this.id[i] = m === 1 ? LIT : m === 2 ? PANE : id;
      }
    }
  }
  /** a line between two places, `wide` pixels across, with a darker edge if you give one */
  line(a: V, b: V, C: number, wide = 1, push = 0.03, under = 0, id = 0) {
    const p = this.px(...a), q = this.px(...b), n = Math.max(1, Math.ceil(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)))), flat = Math.abs(p.x - q.x) > Math.abs(p.y - q.y);
    for (let i = 0; i <= n; i++) { const t = i / n, x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t, d = p.d + (q.d - p.d) * t + push; for (let k = 0; k < wide; k++) this.dot(flat ? x : x + k, flat ? y + k : y, d, C, id); if (under) this.dot(flat ? x : x + wide, flat ? y + wide : y, d - 0.004, under, id); }
  }
  /** Words from one place to another. The first of the texts that fits is used; `each` repeats it with that much space between. */
  print(text: string[], a: V, b: V, C: number, id = 0, each = 0) {
    const p = this.px(...a), q = this.px(...b), l = p.x < q.x ? p : q, r = p.x < q.x ? q : p, k = (r.y - l.y) / (r.x - l.x), long = r.x - l.x - 8, t = text.map(words).find((n) => n.w <= long); if (!t) return;
    const n = each ? Math.max(1, Math.floor(long / (t.w + each))) : 1, gap = (r.x - l.x) / n;
    for (let i = 0; i < n; i++) { const x0 = Math.round(l.x + gap * (i + 0.5) - t.w / 2); for (const [x, yy] of t.at) { const X = x0 + x; if (X > l.x + 2 && X < r.x - 2) this.dot(X, Math.round(l.y + (X - l.x) * k) + yy, l.d + ((r.d - l.d) * (X - l.x)) / (r.x - l.x) - (yy / VY) * KY + 0.1, C, id); } }
  }
}

/** a name as pixels, in the game's own pixel type */
const said = new Map<string, { w: number; at: [number, number][] }>();
export function words(s: string) {
  const ready = document.fonts?.check?.("15px 'Jersey 15'") ?? true, key = s + ready, had = said.get(key); if (had) return had; const c = document.createElement('canvas'); c.width = 320; c.height = 24; const g = c.getContext('2d')!; g.font = "15px 'Jersey 15', monospace"; g.textBaseline = 'middle'; g.fillText(s.toUpperCase(), 2, 12);
  const d = g.getImageData(0, 0, 320, 24).data, at: [number, number][] = []; let w = 0; for (let y = 0; y < 24; y++) for (let x = 0; x < 320; x++) if (d[4 * (y * 320 + x) + 3] > 120) { at.push([x - 2, y - 12]); w = Math.max(w, x - 1); } const out = { w, at }; said.set(key, out); return out;
}
