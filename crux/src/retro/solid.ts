// Turns a real model into one of the little pictures: seen from where the camera is, three tones, a few
// strong colours and a dark line round the outside. For the odd big thing that moves too much to be baked.
import type { Skin } from '../character/rexRig';
import type { V3 } from '../util/math';
import { HX, HY, KD, KY, VY, ink, turnA, turnB, vivid, type Spr } from './iso';
import { tone } from './people';

const C30 = Math.cos(Math.PI / 6), R2 = Math.SQRT1_2;
export interface Shape { n: number; p: Float32Array; m: Float32Array; i: Uint16Array | Uint32Array; /** one strong colour for each point */ dye: Float32Array }
export interface Stick { a: V3; b: V3; r0: number; r1: number; c: ArrayLike<number> }
/** the model's own colours, made stronger, and darkened a little in the creases */
export function dyed(m: Skin, k = 1.5): Float32Array { const o = new Float32Array(m.n * 3); for (let i = 0; i < m.n; i++) { const a = 0.6 + 0.4 * (m.c[4 * i + 3] / 255), c = vivid([m.c[4 * i] * a * 1.12, m.c[4 * i + 1] * a * 1.12, m.c[4 * i + 2] * a * 1.12], k); o.set(c, i * 3); } return o; }

let w = 0, h = 0, cb = new Uint32Array(0), zb = new Float32Array(0), sx = new Float32Array(0), sy = new Float32Array(0), sd = new Float32Array(0);
/** Draw it all as one picture pinned to the point (x, y, z) in the room. */
export function solid(shapes: Shape[], sticks: Stick[], x: number, y: number, z: number, turn: number): Spr {
  const total = shapes.reduce((n, s) => n + s.n, 0); if (sx.length < total) { sx = new Float32Array(total); sy = new Float32Array(total); sd = new Float32Array(total); }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, base = 0; const put = (X: number, Y: number, Z: number) => { const a = turnA(turn, X - x, Z - z), b = turnB(turn, X - x, Z - z); return [(a - b) * HX, (a + b) * HY - (Y - y) * VY, KD * (a + b) + KY * (Y - y)] as const; };
  for (const s of shapes) { for (let i = 0; i < s.n; i++) { const [u, v, d] = put(s.p[3 * i], s.p[3 * i + 1], s.p[3 * i + 2]), k = base + i; sx[k] = u; sy[k] = v; sd[k] = d; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; } base += s.n; }
  for (const s of sticks) for (const q of [s.a, s.b]) { const [u, v] = put(q.x, q.y, q.z), r = 8; x0 = Math.min(x0, u - r); x1 = Math.max(x1, u + r); y0 = Math.min(y0, v - r); y1 = Math.max(y1, v + r); }
  const ox = Math.floor(x0) - 2, oy = Math.floor(y0) - 2; w = Math.ceil(x1) - ox + 3; h = Math.ceil(y1) - oy + 3; if (!(w > 0 && w < 1400 && h > 0 && h < 1400)) return { w: 1, h: 1, ax: 0, ay: 0, c: new Uint32Array(1), d: new Float32Array(1) };
  if (cb.length < w * h) { cb = new Uint32Array(w * h); zb = new Float32Array(w * h); } cb.fill(0, 0, w * h); zb.fill(-1e9, 0, w * h); base = 0;
  for (const s of shapes) {
    const { i: T, m, dye } = s; for (let t = 0; t < T.length; t += 3) {
      const A = T[t], B = T[t + 1], C = T[t + 2], ax = sx[base + A] - ox, ay = sy[base + A] - oy, bx = sx[base + B] - ox, by = sy[base + B] - oy, cx = sx[base + C] - ox, cy = sy[base + C] - oy, ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(ar) < 1e-6) continue;
      const X0 = Math.ceil(Math.min(ax, bx, cx) - 0.5), X1 = Math.floor(Math.max(ax, bx, cx) - 0.5), Y0 = Math.ceil(Math.min(ay, by, cy) - 0.5), Y1 = Math.floor(Math.max(ay, by, cy) - 0.5); if (X1 < X0 || Y1 < Y0) continue;
      const nx = m[3 * A] + m[3 * B] + m[3 * C], ny = m[3 * A + 1] + m[3 * B + 1] + m[3 * C + 1], nz = m[3 * A + 2] + m[3 * B + 2] + m[3 * C + 2], l = 1 / (Math.hypot(nx, ny, nz) || 1), na = turnA(turn, nx, nz), nb = turnB(turn, nx, nz), g = (na + nb) * R2, col = tone([dye[3 * A], dye[3 * A + 1], dye[3 * A + 2]], (na - nb) * R2 * l, (ny * C30 - g * 0.5) * l, (g * C30 + ny * 0.5) * l), da = sd[base + A], db = sd[base + B], dc = sd[base + C];
      for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { const u = X + 0.5, v = Y + 0.5, p = ((bx - u) * (cy - v) - (cx - u) * (by - v)) / ar, q = ((cx - u) * (ay - v) - (ax - u) * (cy - v)) / ar, r = 1 - p - q; if (p < 0 || q < 0 || r < 0) continue; const d = p * da + q * db + r * dc, k = Y * w + X; if (d > zb[k]) { zb[k] = d; cb[k] = col; } }
    }
    base += s.n;
  }
  for (const s of sticks) {
    const A = put(s.a.x, s.a.y, s.a.z), B = put(s.b.x, s.b.y, s.b.z), ax = A[0] - ox, ay = A[1] - oy, dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy || 1e-6, a = s.r0 * 33.94, b = s.r1 * 33.94, m = Math.max(a, b) + 1;
    for (let Y = Math.max(0, Math.floor(Math.min(ay, ay + dy) - m)); Y <= Math.min(h - 1, ay + Math.max(0, dy) + m); Y++) for (let X = Math.max(0, Math.floor(Math.min(ax, ax + dx) - m)); X <= Math.min(w - 1, ax + Math.max(0, dx) + m); X++) { const u = X + 0.5 - ax, v = Y + 0.5 - ay, t = Math.max(0, Math.min(1, (u * dx + v * dy) / l2)), r = a + (b - a) * t, ex = u - dx * t, ey = v - dy * t, q = r * r - ex * ex - ey * ey; if (q < 0) continue; const n = Math.sqrt(q), d = A[2] + (B[2] - A[2]) * t + n / 33.94, k = Y * w + X; if (d > zb[k]) { zb[k] = d; cb[k] = tone(s.c, ex / r, -ey / r, n / r); } }
  }
  const c = new Uint32Array(w * h), d = new Float32Array(w * h), W = w;
  for (let i = W; i < W * (h - 1); i++) { if (cb[i]) { c[i] = cb[i]; d[i] = zb[i]; continue; } for (const o of [1, -1, W, -W]) { const q = cb[i + o]; if (q) { c[i] = ink(((q & 255) * 0.28) | 0, (((q >> 8) & 255) * 0.24) | 0, (((q >> 16) & 255) * 0.32) | 0); d[i] = zb[i + o] - 0.01; break; } } }
  return { w, h, ax: -ox, ay: -oy, c, d };
}
/** the same model somewhere else, turned and sized */
export function placed(m: Skin, dye: Float32Array, at: V3, q: { x: number; y: number; z: number; w: number }, k: number): Shape {
  const p = new Float32Array(m.n * 3), n = new Float32Array(m.n * 3), spin = (s: Float32Array, o: Float32Array, i: number, k: number, X: number, Y: number, Z: number) => { const x = s[i] * k, y = s[i + 1] * k, z = s[i + 2] * k, tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x); o[i] = x + q.w * tx + q.y * tz - q.z * ty + X; o[i + 1] = y + q.w * ty + q.z * tx - q.x * tz + Y; o[i + 2] = z + q.w * tz + q.x * ty - q.y * tx + Z; };
  for (let i = 0; i < m.n * 3; i += 3) { spin(m.p, p, i, k, at.x, at.y, at.z); spin(m.m, n, i, 1, 0, 0, 0); } return { n: m.n, p, m: n, i: m.i, dye };
}
