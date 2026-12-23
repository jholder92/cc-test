// The neighbourhood: a ring of streets around the lot with raised pavements, terraces and
// shops on the far side, front gardens, trees, lamps and traffic, and the gym's own car park.
// Ground level always shows. Houses and trees on the camera's side step out of the way.
// Everything is laid out from one rectangle (the plot) and only rebuilt when that changes.
import { Color3, DynamicTexture, InstancedMesh, Matrix, Mesh, MeshBuilder, Quaternion, Vector3, StandardMaterial, TransformNode, VertexData, type AbstractMesh, type Scene, type ShadowGenerator, Effect, ShaderMaterial, type Material } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import { RNG, hash2 } from '../util/math';
import { Contact } from '../engine/contact';
import { Joinery } from './warehouse';
import { Faces } from './shell';
import { Foliage } from './foliage';
import { CarPark } from './cars';
import { PB, doubleDecker, type C } from './props';

type P3 = [number, number, number];
export interface Plot { x0: number; x1: number; z0: number; z1: number; /** way in, along x, on the +z side */ gate: number; /** the raised slab */ slab: { x0: number; x1: number; z0: number; z1: number }; door: { x: number; z: number } }

Effect.ShadersStore.lampPoolVertexShader = `precision highp float; attribute vec3 position; attribute vec2 uv; uniform mat4 world, viewProjection; varying vec2 vUV; void main() { vUV = uv * 2. - 1.; gl_Position = viewProjection * world * vec4(position, 1.); }`;
Effect.ShadersStore.lampPoolFragmentShader = `precision highp float; varying vec2 vUV; uniform float level; void main() { float q = min(dot(vUV, vUV), 1.), e = (1. - q) * (1. - q) / (1. + 4. * q); gl_FragColor = vec4(level * 1.7 * e * e * vec3(.2, .15, .098), 1.); }`;

const PAVE = 2.3, ROAD = 6.8, FAR_PAVE = 2.5, K = 0.13;
const CREAM: P3 = [0.86, 0.83, 0.76], BRICKS: P3[] = [[1, 0.86, 0.78], [0.86, 0.72, 0.66], [1.1, 1.02, 0.9], [0.78, 0.66, 0.62], [1.02, 0.8, 0.68]];
const RENDERS: P3[] = [[1.02, 0.98, 0.9], [0.98, 0.86, 0.66], [0.66, 0.8, 0.86], [0.96, 0.74, 0.66], [0.72, 0.84, 0.72], [0.94, 0.92, 0.94]];
const DOORS = ['#23507a', '#a8322b', '#2f6b4a', '#e0a526', '#2b2f36', '#7a3b6b', '#3f8f92', '#d8d4c8'];
const SHOPS: [string, string, string][] = [['THE CORNER CAFÉ', '#21443c', '#f3e6c8'], ['BROOK & DAUGHTERS', '#7c2a23', '#f6e7cf'], ['FERN & FIG', '#2f5d43', '#f4efd9'], ['PAGE TURNER BOOKS', '#1f3a5c', '#f0dfb8'], ['DOUGH', '#d9a441', '#2a2420'], ['SPOKES CYCLES', '#d4572f', '#fff3df'], ['THE LANTERN', '#22252b', '#e7bd62'], ['GOOD CUTS', '#5b8f98', '#fbf6ea']];

/** One facade's worth of geometry, addressed by distance along the street, height and depth. */
class Row {
  brick = new Faces(); render = new Faces(); roof = new Faces(); stone = new Faces(); glass = new Faces(); lit = new Faces(); wood = new Joinery(); hull = new Faces(); paint = new Faces(); path = new Faces();
  signs: { u0: number; u1: number; y0: number; y1: number; d: number; i: number }[] = [];
  constructor(readonly at: (u: number, y: number, d: number) => P3, readonly front: P3, readonly alongX: boolean) {}
  box(f: Faces, u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, tint = 1) {
    const a = this.at(u0, y0, d0), b = this.at(u1, y1, d1);
    f.box(Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), 0.5, tint);
  }
  bar(u0: number, y0: number, d0: number, u1: number, y1: number, d1: number, w: number, h: number, hex: string) { this.wood.rail(this.at(u0, y0, d0), this.at(u1, y1, d1), w, h, hex); }
  quad(f: Faces, u0: number, u1: number, y0: number, y1: number, d: number, tint = 1) { f.poly([this.at(u0, y0, d), this.at(u1, y0, d), this.at(u1, y1, d), this.at(u0, y1, d)], this.front, 0.5, tint); }
  get back(): P3 { return [-this.front[0], 0, -this.front[2]]; }
  get side(): P3 { return this.alongX ? [1, 0, 0] : [0, 0, 1]; }
}

interface Hole { u0: number; u1: number; y0: number; y1: number }
/** A wall face with real openings: brick around them, reveals into them. */
function facade(r: Row, f: Faces, u0: number, u1: number, y0: number, y1: number, d: number, holes: Hole[], depth = 0.16) {
  const hs = holes.slice().sort((a, b) => a.u0 - b.u0); let u = u0;
  for (const h of hs) {
    if (h.u0 > u + 1e-3) r.quad(f, u, h.u0, y0, y1, d);
    if (h.y0 > y0 + 1e-3) r.quad(f, h.u0, h.u1, y0, h.y0, d);
    if (h.y1 < y1 - 1e-3) r.quad(f, h.u0, h.u1, h.y1, y1, d);
    const s = r.side, n: P3 = [-s[0], 0, -s[2]];
    f.poly([r.at(h.u0, h.y0, d), r.at(h.u0, h.y0, d + depth), r.at(h.u0, h.y1, d + depth), r.at(h.u0, h.y1, d)], s, 0.5, 0.86);
    f.poly([r.at(h.u1, h.y0, d), r.at(h.u1, h.y0, d + depth), r.at(h.u1, h.y1, d + depth), r.at(h.u1, h.y1, d)], n, 0.5, 0.86);
    f.poly([r.at(h.u0, h.y1, d), r.at(h.u1, h.y1, d), r.at(h.u1, h.y1, d + depth), r.at(h.u0, h.y1, d + depth)], [0, -1, 0], 0.5, 0.6);
    f.poly([r.at(h.u0, h.y0, d), r.at(h.u1, h.y0, d), r.at(h.u1, h.y0, d + depth), r.at(h.u0, h.y0, d + depth)], [0, 1, 0], 0.5, 1);
    u = h.u1;
  }
  if (u < u1 - 1e-3) r.quad(f, u, u1, y0, y1, d);
}

const WHITE = '#efece4', GUTTER = '#33383e';
/** Panes, frame and glazing bars, and perhaps somebody home. */
function sash(r: Row, h: Hole, d: number, rng: RNG, cols = 2, frame = WHITE, bars = true) {
  r.quad(r.glass, h.u0, h.u1, h.y0, h.y1, d + 0.12, 0.8 + 0.4 * rng.next());
  const roll = rng.next();
  // blinds and curtains read as pale shapes behind the glass
  if (roll < 0.34) { r.paint.wash = CREAM; r.quad(r.paint, h.u0 + 0.04, h.u1 - 0.04, h.y1 - (h.y1 - h.y0) * (0.25 + 0.4 * rng.next()), h.y1 - 0.03, d + 0.115, 0.62); }
  if (rng.chance(0.55)) { const w = 0.55 + 0.45 * rng.next(), c: P3 = rng.chance(0.2) ? [0.6 * w, 0.78 * w, w] : [w, 0.72 * w, 0.4 * w]; r.lit.wash = c; r.quad(r.lit, h.u0, h.u1, h.y0, h.y1, d + 0.11); }
  const e = 0.035, D = d + 0.09;
  for (const u of [h.u0 + e, h.u1 - e]) r.bar(u, h.y0, D, u, h.y1, D, 0.07, 0.07, frame);
  for (const y of [h.y0 + e, h.y1 - e]) r.bar(h.u0, y, D, h.u1, y, D, 0.07, 0.07, frame);
  const mid = (h.y0 + h.y1) / 2; r.bar(h.u0, mid, D - 0.02, h.u1, mid, D - 0.02, 0.06, 0.06, frame);
  if (bars) for (let i = 1; i < cols; i++) { const u = h.u0 + ((h.u1 - h.u0) * i) / cols; r.bar(u, h.y0, D, u, h.y1, D, 0.03, 0.035, frame); }
}

/** Pitched roof with the ridge along the street, chimney, and sometimes a dormer. */
function roof(r: Row, u0: number, u1: number, y: number, depth: number, rng: RNG, brick: P3, plain = false) {
  const rise = depth * 0.33, m = depth / 2, o = 0.28, tint = 0.82 + rng.next() * 0.3;
  const up = r.front;
  r.roof.wash = rng.chance(0.3) ? [1.5, 0.92, 0.72] : [1, 1, 1];
  r.roof.poly([r.at(u0, y - 0.09, -o), r.at(u1, y - 0.09, -o), r.at(u1, y + rise, m), r.at(u0, y + rise, m)], [up[0] * 0.3, 1, up[2] * 0.3], 0.5, tint);
  r.roof.poly([r.at(u0, y - 0.09, depth + o), r.at(u1, y - 0.09, depth + o), r.at(u1, y + rise, m), r.at(u0, y + rise, m)], [-up[0] * 0.3, 1, -up[2] * 0.3], 0.5, tint);
  r.roof.wash = [1, 1, 1];
  // party-wall gables close the step to a lower neighbour
  for (const [u, s] of [[u0, -1], [u1, 1]]) { r.brick.wash = brick; r.brick.poly([r.at(u, y, 0), r.at(u, y, depth), r.at(u, y + rise, m)], [r.side[0] * s, 0, r.side[2] * s], 0.5, 0.9); }
  r.hull.poly([r.at(u0, y, 0.2), r.at(u1, y, 0.2), r.at(u1, y + rise - 0.1, m), r.at(u0, y + rise - 0.1, m)], [0, 1, 0]);
  r.hull.poly([r.at(u0, y, depth - 0.2), r.at(u1, y, depth - 0.2), r.at(u1, y + rise - 0.1, m), r.at(u0, y + rise - 0.1, m)], [0, 1, 0]);
  if (plain) return;
  r.bar(u0, y + rise + 0.03, m, u1, y + rise + 0.03, m, 0.24, 0.12, '#9a6450');
  r.bar(u0, y - 0.1, -o - 0.05, u1, y - 0.1, -o - 0.05, 0.13, 0.11, GUTTER);
  r.bar(u0 + 0.09, 0.2, -0.07, u0 + 0.09, y - 0.1, -0.07, 0.08, 0.08, GUTTER);
  // chimney on the party wall
  r.brick.wash = brick; const cu = u0 + 0.05, cy = y + rise * 0.62;
  r.box(r.brick, cu, cu + 0.62, cy, y + rise + 1.15, m * 0.55, m * 0.55 + 1.35, 0.92); r.box(r.stone, cu - 0.05, cu + 0.67, y + rise + 1.15, y + rise + 1.25, m * 0.55 - 0.05, m * 0.55 + 1.4, 0.8);
  for (let i = 0; i < 3; i++) { const d = m * 0.55 + 0.25 + i * 0.42; r.bar(cu + 0.31, y + rise + 1.25, d, cu + 0.31, y + rise + 1.62, d, 0.2, 0.2, i % 2 ? '#c47a52' : '#a9623f'); }
  if (rng.chance(0.3)) { const a = cu + 0.3; r.bar(a, y + rise + 1.2, m * 0.5, a, y + rise + 2.4, m * 0.5, 0.03, 0.03, '#8d9399'); for (let i = 0; i < 4; i++) r.bar(a - 0.3 + i * 0.05, y + rise + 2.32, m * 0.5 - 0.3 + i * 0.2, a + 0.3 - i * 0.05, y + rise + 2.32, m * 0.5 - 0.3 + i * 0.2, 0.02, 0.02, '#8d9399'); }
  const c = (u0 + u1) / 2 + 0.25, kind = rng.next();
  if (kind < 0.26) {
    // dormer
    const w = 0.78, d0 = 1.05, y0 = y + 0.25, y1 = y + 1.75;
    r.render.wash = [0.55, 0.57, 0.6]; const h = { u0: c - w + 0.16, u1: c + w - 0.16, y0: y0 + 0.28, y1: y1 - 0.12 };
    facade(r, r.render, c - w, c + w, y0, y1, d0, [h]); sash(r, h, d0, rng);
    for (const s of [-1, 1]) r.render.poly([r.at(c + s * w, y0, d0), r.at(c + s * w, y1, d0), r.at(c + s * w, y1, d0 + 3.2)], [r.side[0] * s, 0, r.side[2] * s], 0.5, 0.9);
    r.box(r.roof, c - w - 0.12, c + w + 0.12, y1, y1 + 0.09, d0 - 0.15, d0 + 3.1, 0.9);
  } else if (kind < 0.6) for (const s of kind < 0.44 ? [0] : [-0.9, 0.9]) {
    // rooflight lying in the slope
    const P = (u: number, t: number, q: number) => r.at(u, y - 0.09 + (rise + 0.09) * t + q, -o + (m + o) * t);
    const a = c + s - 0.36, b = c + s + 0.36, n: P3 = [up[0] * 0.3, 1, up[2] * 0.3];
    r.roof.poly([P(a - 0.07, 0.42, 0.04), P(b + 0.07, 0.42, 0.04), P(b + 0.07, 0.72, 0.04), P(a - 0.07, 0.72, 0.04)], n, 0.5, 0.35);
    r.glass.poly([P(a, 0.44, 0.06), P(b, 0.44, 0.06), P(b, 0.7, 0.06), P(a, 0.7, 0.06)], n, 0.5, 1.3);
  }
}

function dwelling(r: Row, u0: number, w: number, seed: number) {
  const rng = new RNG(seed * 91 + 7), u1 = u0 + w, D = 8, painted = rng.chance(0.3), three = rng.chance(0.16);
  const brick = BRICKS[Math.floor(seed / 4) % BRICKS.length], f = painted ? r.render : r.brick;
  f.wash = painted ? rng.pick(RENDERS) : brick; const wash = f.wash;
  const G = 2.95, h = three ? 8.6 : 5.95 + (Math.floor(seed / 4) % 3) * 0.16, base = 0.36, flip = seed % 2 === 0;
  const X = (t: number) => (flip ? u0 + t * w : u1 - t * w);                    // t from the door side
  const span = (a: number, b: number): [number, number] => { const p = X(a), q = X(b); return p < q ? [p, q] : [q, p]; };
  const hole = (a: number, b: number, y0: number, y1: number): Hole => { const [p, q] = span(a, b); return { u0: p, u1: q, y0, y1 }; };
  const door = hole(0.09, 0.28, base, base + 2.45), bay = rng.chance(0.42);
  const low = bay ? null : hole(0.45, 0.85, 1.05, 2.6), ups: Hole[] = [];
  for (let fl = 1; fl < (three ? 3 : 2); fl++) { const y = G * fl + 0.72; ups.push(hole(0.1, 0.32, y, y + 1.45), hole(0.5, 0.8, y, y + 1.45)); }
  facade(r, f, u0, u1, K, G, 0, low ? [door, low] : [door]);
  for (let fl = 1; fl < (three ? 3 : 2); fl++) facade(r, f, u0, u1, G * fl, fl === (three ? 2 : 1) ? h : G * (fl + 1), 0, ups.slice((fl - 1) * 2, fl * 2));
  // sides and back, for corners and steps in height
  for (const [u, s] of [[u0, -1], [u1, 1]]) f.poly([r.at(u, K, 0), r.at(u, K, D), r.at(u, h, D), r.at(u, h, 0)], [r.side[0] * s, 0, r.side[2] * s], 0.5, 0.92);
  f.poly([r.at(u0, K, D), r.at(u1, K, D), r.at(u1, h, D), r.at(u0, h, D)], r.back, 0.5, 0.9);
  r.box(r.hull, u0 + 0.02, u1 - 0.02, 0, h, 0.2, D - 0.2);
  // stone: plinth, string course, sills, lintels
  r.box(r.stone, u0, u1, K, base, -0.05, 0, painted ? 0.62 : 0.78); r.box(r.stone, u0, u1, G - 0.06, G + 0.1, -0.045, 0);
  r.box(r.stone, u0, u1, h - 0.24, h, -0.12, 0, 1.02);
  for (const o of low ? [low, ...ups] : ups) { r.box(r.stone, o.u0 - 0.1, o.u1 + 0.1, o.y0 - 0.1, o.y0, -0.1, 0.02); r.box(r.stone, o.u0 - 0.12, o.u1 + 0.12, o.y1, o.y1 + 0.24, -0.03, 0.01); sash(r, o, 0, rng); }
  if (rng.chance(0.3)) { // window box in flower
    const o = ups[1]; r.bar(o.u0 + 0.05, o.y0 + 0.08, -0.17, o.u1 - 0.05, o.y0 + 0.08, -0.17, 0.2, 0.18, '#7a5438');
    for (let i = 0; i < 9; i++) { const u = o.u0 + 0.12 + i * ((o.u1 - o.u0 - 0.24) / 8), c = ['#d9483b', '#f0c23c', '#e88bb0', '#f4efe6'][(i + seed) % 4]; r.bar(u, o.y0 + 0.17, -0.17, u, o.y0 + 0.3 + hash2(i, seed) * 0.08, -0.17, 0.13, 0.13, i % 2 ? '#4a7a34' : c); }
  }
  // door: panelled leaf, fanlight, surround, steps and a brass knob
  const col = rng.pick(DOORS), dm = (door.u0 + door.u1) / 2; r.box(r.stone, door.u0 - 0.14, door.u0, base, door.y1 + 0.1, -0.09, 0.02); r.box(r.stone, door.u1, door.u1 + 0.14, base, door.y1 + 0.1, -0.09, 0.02); r.box(r.stone, door.u0 - 0.24, door.u1 + 0.24, door.y1 + 0.1, door.y1 + 0.27, -0.24, 0.02, 1.04);
  r.bar(door.u0, base + 1, 0.12, door.u1, base + 1, 0.12, 0.05, 2, col);
  for (const s of [-1, 1]) for (const [a, b] of [[0.16, 0.85], [1.02, 1.8]]) r.bar(dm + s * 0.23, base + a, 0.085, dm + s * 0.23, base + b, 0.085, 0.03, 0.32, col);
  r.bar(dm + 0.38, base + 0.98, 0.05, dm + 0.44, base + 0.98, 0.05, 0.06, 0.06, '#d8b25a');
  r.quad(r.glass, door.u0, door.u1, base + 2.02, door.y1, 0.1, 1.1); r.lit.wash = [1, 0.74, 0.42]; r.quad(r.lit, door.u0, door.u1, base + 2.02, door.y1, 0.09);
  r.box(r.stone, door.u0 - 0.2, door.u1 + 0.2, K, base, -0.62, 0, 0.9); r.box(r.stone, door.u0 - 0.2, door.u1 + 0.2, K, base - 0.12, -0.95, -0.62, 0.86);
  if (bay) {
    const [a, b] = span(0.42, 0.88), d = -0.75, y0 = 1.0, y1 = 2.62, s = 0.42; f.wash = wash;
    const pts: [number, number][] = [[a, 0], [a + s, d], [b - s, d], [b, 0]];
    for (let i = 0; i < 3; i++) {
      const [p, pd] = pts[i], [q, qd] = pts[i + 1], n: P3 = i === 1 ? r.front : [r.front[0] + r.side[0] * (i ? 1 : -1), 0, r.front[2] + r.side[2] * (i ? 1 : -1)];
      const face = (g: Faces, ya: number, yb: number, off: number, t: number) => g.poly([r.at(p, ya, pd + off), r.at(q, ya, qd + off), r.at(q, yb, qd + off), r.at(p, yb, pd + off)], n, 0.5, t);
      face(f, K, y0, 0, 0.95); face(r.glass, y0, y1, 0.03, 1); face(r.stone, y1, G - 0.02, 0, 1); if (i === 1 && rng.chance(0.6)) { r.lit.wash = [0.95, 0.68, 0.38]; face(r.lit, y0, y1, 0.02, 1); }
      r.bar(p, y0 + 0.03, pd - 0.02, q, y0 + 0.03, qd - 0.02, 0.13, 0.09, WHITE); r.bar(p, y1 - 0.03, pd, q, y1 - 0.03, qd, 0.08, 0.08, WHITE); r.bar(p, (y0 + y1) / 2, pd, q, (y0 + y1) / 2, qd, 0.05, 0.05, WHITE);
      r.bar(p, y0, pd, p, y1, pd, 0.11, 0.11, WHITE); if (i === 2) r.bar(q, y0, qd, q, y1, qd, 0.11, 0.11, WHITE);
    }
    r.roof.poly(pts.map(([u, q]) => r.at(u, G + 0.02 + (q ? 0 : 0.5), q ? q - 0.1 : 0)), [r.front[0], 1, r.front[2]], 0.5, 0.9);
  }
  roof(r, u0, u1, h, D, rng, brick);
}

function shop(r: Row, u0: number, w: number, seed: number, i: number) {
  const rng = new RNG(seed * 37 + 11), u1 = u0 + w, D = 8, G = 3.5, h = 7.3 + (seed % 3) * 0.5, [, hex, ink] = SHOPS[i % SHOPS.length];
  const brick = rng.pick(BRICKS), f = rng.chance(0.5) ? r.brick : r.render; f.wash = f === r.brick ? brick : rng.pick(RENDERS);
  const n = Math.max(2, Math.round(w / 2.2)), ups: Hole[] = Array.from({ length: n }, (_, k) => ({ u0: u0 + ((k + 0.5) * w) / n - 0.52, u1: u0 + ((k + 0.5) * w) / n + 0.52, y0: G + 0.95, y1: G + 2.65 }));
  facade(r, f, u0, u1, G, h, 0, ups);
  for (const [u, s] of [[u0, -1], [u1, 1]]) f.poly([r.at(u, K, 0), r.at(u, K, D), r.at(u, h, D), r.at(u, h, 0)], [r.side[0] * s, 0, r.side[2] * s], 0.5, 0.92);
  f.poly([r.at(u0, K, D), r.at(u1, K, D), r.at(u1, h, D), r.at(u0, h, D)], r.back, 0.5, 0.9);
  r.box(r.hull, u0 + 0.02, u1 - 0.02, 0, h, 0.3, D - 0.2);
  for (const o of ups) { r.box(r.stone, o.u0 - 0.1, o.u1 + 0.1, o.y0 - 0.1, o.y0, -0.1, 0.02); r.box(r.stone, o.u0 - 0.14, o.u1 + 0.14, o.y1, o.y1 + 0.26, -0.05, 0.01); sash(r, o, 0, rng, 2); }
  r.box(r.stone, u0, u1, h - 0.3, h, -0.2, 0);
  // shopfront: stallriser, big panes, slim mullions, recessed door
  const dA = u0 + w * 0.42, dB = dA + 1.15, gd = 0.22;
  for (const [a, b] of [[u0 + 0.22, dA], [dB, u1 - 0.22]]) {
    r.bar(a, K + 0.32, 0.1, b, K + 0.32, 0.1, 0.24, 0.64, hex); r.quad(r.glass, a, b, 0.75, 2.85, gd, 1.15); r.lit.wash = [1, 0.8, 0.52]; r.quad(r.lit, a, b, 0.75, 2.85, gd - 0.01);
    const m = Math.max(1, Math.round((b - a) / 1.3)); for (let k = 0; k <= m; k++) r.bar(a + ((b - a) * k) / m, 0.72, 0.16, a + ((b - a) * k) / m, 2.88, 0.16, 0.08, 0.08, hex);
    r.bar(a, 2.3, 0.17, b, 2.3, 0.17, 0.05, 0.05, hex);
    // things on display
    for (let k = 0; k < 7; k++) { const u = a + 0.3 + rng.next() * (b - a - 0.6), y = 0.78 + rng.next() * 0.1; r.bar(u, y, gd - 0.03, u, y + 0.25 + rng.next() * 0.45, gd - 0.03, 0.03, 0.2 + rng.next() * 0.2, rng.pick(['#d9774a', '#e6c15a', '#6fa08a', '#efe6d4', '#9a5b7a', '#6d8fb3'])); }
  }
  r.bar(dA + 0.03, K + 1.25, 0.24, dB - 0.03, K + 1.25, 0.24, 0.05, 2.45, hex); r.quad(r.glass, dA + 0.16, dB - 0.16, K + 0.75, K + 2.25, 0.2, 1.2); r.lit.wash = [1, 0.8, 0.52]; r.quad(r.lit, dA + 0.16, dB - 0.16, K + 0.75, K + 2.25, 0.19); r.quad(r.glass, dA, dB, 2.55, 2.85, 0.22);
  for (const u of [u0 + 0.11, u1 - 0.11]) r.bar(u, K, -0.02, u, 3.4, -0.02, 0.22, 0.22, hex);
  r.bar(u0, 3.13, -0.02, u1, 3.13, -0.02, 0.26, 0.56, hex); r.bar(u0 - 0.03, 3.46, -0.08, u1 + 0.03, 3.46, -0.08, 0.36, 0.1, ink); r.bar(u0, 2.85, -0.05, u1, 2.85, -0.05, 0.3, 0.05, ink);
  r.signs.push({ u0: u0 + 0.35, u1: u1 - 0.35, y0: 2.9, y1: 3.39, d: -0.16, i: i % SHOPS.length });
  if (i % 3 !== 2) { // striped awning on slim arms
    const s = Math.round((w - 0.5) / 0.36), a = u0 + 0.25, st = (w - 0.5) / s;
    for (let k = 0; k < s; k++) r.bar(a + (k + 0.5) * st, 2.86, -0.15, a + (k + 0.5) * st, 2.38, -1.35, st, 0.03, k % 2 ? hex : '#f3ecdc'), r.bar(a + k * st, 2.28, -1.36, a + (k + 1) * st, 2.28, -1.36, 0.02, 0.2, k % 2 ? hex : '#f3ecdc');
    for (const u of [a, u1 - 0.25]) r.bar(u, 2.3, -0.05, u, 2.38, -1.33, 0.03, 0.03, '#3a3f45');
  }
  // out on the pavement: tables and chairs, or crates
  if (i % 2 === 0) for (const u of [u0 + 1, u1 - 1.2]) {
    r.bar(u - 0.33, K + 0.74, -1.5, u + 0.33, K + 0.74, -1.5, 0.66, 0.04, '#d9c7a2'); r.bar(u, K, -1.5, u, K + 0.72, -1.5, 0.06, 0.06, '#33383e'); r.bar(u - 0.2, K + 0.02, -1.5, u + 0.2, K + 0.02, -1.5, 0.4, 0.03, '#33383e');
    for (const s of [-1, 1]) { r.bar(u + s * 0.52, K + 0.44, -1.5, u + s * 0.9, K + 0.44, -1.5, 0.38, 0.04, hex); r.bar(u + s * 0.89, K + 0.45, -1.5, u + s * 0.93, K + 0.88, -1.5, 0.38, 0.03, hex); for (const q of [-0.15, 0.15]) for (const p of [0.56, 0.86]) r.bar(u + s * p, K, -1.5 + q, u + s * p, K + 0.44, -1.5 + q, 0.03, 0.03, '#33383e'); }
  } else for (let k = 0; k < 5; k++) {
    const u = u0 + 0.7 + k * 0.52; if (u > dA - 0.3 && u < dB + 0.3) continue;
    r.bar(u - 0.22, K + 0.42, -0.6, u + 0.22, K + 0.42, -0.6, 0.45, 0.2, '#b98a58'); r.bar(u - 0.2, K + 0.17, -0.55, u + 0.2, K + 0.17, -0.55, 0.4, 0.34, '#8a6442');
    for (let q = 0; q < 6; q++) r.bar(u - 0.15 + (q % 3) * 0.15, K + 0.5, -0.7 + Math.floor(q / 3) * 0.18, u - 0.06 + (q % 3) * 0.15, K + 0.57, -0.7 + Math.floor(q / 3) * 0.18, 0.1, 0.1, ['#d9483b', '#e8a13a', '#6b9a3c', '#c9552f', '#e4cf5a'][k]);
  }
  roof(r, u0, u1, h, D, rng, brick, seed % 3 === 0);
}

/** Streets beyond: simple shapes with proper roofs and rows of windows, soft in the haze. */
function distant(r: Row, u0: number, w: number, d0: number, seed: number) {
  const rng = new RNG(seed * 53 + 5), u1 = u0 + w, h = 5.6 + rng.next() * 3.2, D = 7.5, g = rng.chance(0.3) ? r.render : r.brick; g.wash = g === r.brick ? rng.pick(BRICKS) : rng.pick(RENDERS);
  r.box(g, u0, u1, 0, h, d0, d0 + D);
  const m = d0 + D / 2, rise = 2.3; r.roof.wash = rng.chance(0.35) ? [1.5, 0.92, 0.72] : [1, 1, 1]; const t = 0.8 + 0.35 * rng.next();
  r.roof.poly([r.at(u0, h, d0 - 0.25), r.at(u1, h, d0 - 0.25), r.at(u1, h + rise, m), r.at(u0, h + rise, m)], [r.front[0] * 0.3, 1, r.front[2] * 0.3], 0.5, t);
  r.roof.poly([r.at(u0, h, d0 + D + 0.25), r.at(u1, h, d0 + D + 0.25), r.at(u1, h + rise, m), r.at(u0, h + rise, m)], [-r.front[0] * 0.3, 1, -r.front[2] * 0.3], 0.5, t);
  r.box(r.brick, u0 + 0.05, u0 + 0.6, h + rise * 0.5, h + rise + 0.9, m - 1.6, m - 0.5, 0.95);
  for (let y = 0.9; y + 1.4 < h; y += 2.7) for (let q = 0; q < 2; q++) { const c = u0 + w * (0.28 + q * 0.44); r.quad(r.stone, c - 0.58, c + 0.58, y - 0.08, y + 1.5, d0 - 0.02); r.quad(r.glass, c - 0.48, c + 0.48, y, y + 1.42, d0 - 0.04); if (rng.chance(0.45)) { const k = 0.4 + rng.next() * 0.5; r.lit.wash = [k, k * 0.72, k * 0.4]; r.quad(r.lit, c - 0.48, c + 0.48, y, y + 1.42, d0 - 0.05); } }
  r.roof.wash = [1, 1, 1];
}

interface Mover { node: TransformNode; axis: 'x' | 'z'; line: number; dir: number; pos: number; speed: number; from: number; to: number }
interface Screen { m: AbstractMesh; nx: number; nz: number }

export class Neighbourhood {
  private root: TransformNode; private key = '';
  private screens: Screen[] = []; private meshes: AbstractMesh[] = [];
  private foliage: Foliage; private parked: CarPark; private traffic: Mover[] = [];
  private lit: StandardMaterial; private bulbs: StandardMaterial; private pools: ShaderMaterial; private signMat: StandardMaterial; private hullMat: StandardMaterial;
  private bus: Mesh | null = null; private night = -1;
  constructor(private scene: Scene, private mats: MatLib, private shadow?: ShadowGenerator) {
    this.root = new TransformNode('neighbourhood', scene);
    this.foliage = new Foliage(scene);
    this.parked = new CarPark(scene, shadow);
    const glow = (n: string) => { const m = new StandardMaterial(n, scene); m.disableLighting = true; m.emissiveColor = Color3.Black(); return m; };
    this.lit = glow('lit windows'); this.bulbs = glow('street bulbs');
    // a faint pool of lamplight added to the ground, kept low so the tarmac keeps its texture
    const p = this.pools = new ShaderMaterial('light pools', scene, 'lampPool', { attributes: ['position', 'uv'], uniforms: ['world', 'viewProjection', 'level'], needAlphaBlending: true });
    p.alphaMode = 6; p.disableDepthWrite = true; p.zOffset = -2; p.backFaceCulling = false; p.setFloat('level', 0);
    const s = new DynamicTexture('shop signs', { width: 1024, height: 1024 }, scene, true), k = s.getContext() as CanvasRenderingContext2D;
    SHOPS.forEach(([name, bg, ink], i) => { k.fillStyle = bg; k.fillRect(0, i * 128, 1024, 128); k.fillStyle = ink; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = `${i % 3 === 1 ? 'italic ' : ''}700 82px ${i % 2 ? 'Georgia, "Times New Roman", serif' : '"Trebuchet MS", "Segoe UI", Arial, sans-serif'}`; k.fillText(name, 512, i * 128 + 68, 960); });
    s.update(); s.anisotropicFilteringLevel = 8;
    this.signMat = new StandardMaterial('shop signs', scene); this.signMat.diffuseTexture = s; this.signMat.specularColor = Color3.Black(); this.signMat.emissiveTexture = s; this.signMat.emissiveColor = new Color3(0.4, 0.4, 0.4); this.signMat.disableLighting = true;
    this.hullMat = new StandardMaterial('hull', scene); this.hullMat.disableColorWrite = true; this.hullMat.disableDepthWrite = true; this.hullMat.disableLighting = true;
  }

  private add(m: Mesh, mat: string | null, cast = false) {
    if (mat) m.material = this.mats.get(mat);
    m.parent = this.root; m.isPickable = false; m.receiveShadows = true; this.meshes.push(m); if (cast) this.shadow?.addShadowCaster(m);
    return m;
  }
  private put(src: Mesh, x: number, y: number, z: number, scale: number, yaw: number, side?: [number, number], squash = 1, cast = true) {
    if (src === this.foliage.hedge || src === this.foliage.shrub || src === this.foliage.far) return this.plant(src, x, y, z, scale, yaw, side, squash, cast);
    const i: InstancedMesh = src.createInstance(src.name); i.position.set(x, y, z); i.rotation.y = yaw; i.scaling.set(scale, scale * squash, scale); i.isPickable = false; i.parent = this.root;
    this.meshes.push(i); if (cast) this.shadow?.addShadowCaster(i); if (side) this.screens.push({ m: i, nx: side[0], nz: side[1] });
    return i;
  }

  private beds = new Map<string, { src: Mesh; side?: [number, number]; cast: boolean; m: number[] }>();
  /** hedges, shrubs and far trees: hundreds of them and none ever moves, so each patch of street is planted as one */
  private plant(src: Mesh, x: number, y: number, z: number, scale: number, yaw: number, side: [number, number] | undefined, squash: number, cast: boolean) {
    const key = `${src.name}|${side ?? ''}|${cast}|${Math.floor(x / 40)}|${Math.floor(z / 40)}`; let b = this.beds.get(key); if (!b) this.beds.set(key, (b = { src, side, cast, m: [] }));
    Matrix.Compose(new Vector3(scale, scale * squash, scale), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, y, z)).copyToArray(b.m, b.m.length);
  }
  private growBeds() {
    for (const { src, side, cast, m } of this.beds.values()) {
      const bed = new Mesh(src.name, this.scene); // where they stand is stored with the shape, so each bed keeps its own
      for (const k of src.getVerticesDataKinds()) bed.setVerticesData(k, src.getVerticesData(k, false)!); bed.setIndices(src.getIndices(false)!); bed.material = src.material; bed.receiveShadows = src.receiveShadows; bed.isPickable = false; bed.parent = this.root; bed.thinInstanceEnablePicking = false;
      bed.thinInstanceSetBuffer('matrix', new Float32Array(m), 16, true); bed.thinInstanceRefreshBoundingInfo(false); bed.metadata = { tight: true };
      this.meshes.push(bed); if (cast) this.shadow?.addShadowCaster(bed); if (side) this.screens.push({ m: bed, nx: side[0], nz: side[1] });
    }
    this.beds.clear();
  }

  /** Lay the streets out around the plot. Cheap to call: does nothing unless the plot moved. */
  rebuild(p: Plot, y: number, full: boolean) {
    const key = JSON.stringify([p, full]); if (key === this.key) return; this.key = key;
    for (const m of this.meshes) { m.dispose(); } this.meshes = []; this.screens = []; this.parked.clear(); this.traffic = [];
    this.root.position.y = y; this.parked.y = y;
    const s = this.scene, rng = new RNG(1234);
    const asphalt = new Faces(), flags = new Faces(), kerb = new Faces(), lawn = new Faces(), paint = new Faces(), brick = new Faces(), stone = new Faces(), iron = new Joinery(), dirt = new Contact();
    const flat = (f: Faces, x0: number, z0: number, x1: number, z1: number, h: number, tint = 1) => { if (x1 > x0 && z1 > z0) f.poly([[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [0, 1, 0], 0.5, tint); };
    /** a raised pavement block with rounded corners and a granite kerb; `hole` leaves out the middle */
    const block = (x0: number, z0: number, x1: number, z1: number, edge: number, inner: Faces | null, rad = 2.4) => {
      const ring = (o: number, r: number) => { const q: [number, number][] = []; for (const [cx, cz, a] of [[x1 - rad, z1 - rad, 0], [x0 + rad, z1 - rad, 1], [x0 + rad, z0 + rad, 2], [x1 - rad, z0 + rad, 3]]) for (let i = 0; i <= 6; i++) { const t = ((a + i / 6) * Math.PI) / 2; q.push([cx + Math.cos(t) * r, cz + Math.sin(t) * r]); } void o; return q; };
      const A = ring(0, rad), B = ring(0, rad - 0.16), n = A.length;
      const inR: [number, number][] = B.map(([x, z]) => [Math.min(x1 - edge, Math.max(x0 + edge, x)), Math.min(z1 - edge, Math.max(z0 + edge, z))]);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, [ax, az] = A[i], [bx, bz] = A[j], [cx, cz] = B[i], [dx, dz] = B[j], mx = (ax + bx) / 2 - (x0 + x1) / 2, mz = (az + bz) / 2 - (z0 + z1) / 2, l = Math.hypot(bx - ax, bz - az) || 1, nx = (bz - az) / l, nz = -(bx - ax) / l, sg = nx * mx + nz * mz > 0 ? 1 : -1;
        if (l > 1e-3) { kerb.poly([[ax, 0, az], [bx, 0, bz], [bx, K, bz], [ax, K, az]], [nx * sg, 0, nz * sg], 0.5, 0.86); kerb.poly([[ax, K, az], [bx, K, bz], [dx, K, dz], [cx, K, cz]], [0, 1, 0], 0.5, 1.04); }
        const [ex, ez] = inR[i], [fx, fz] = inR[j], q: P3[] = [[cx, K, cz], [dx, K, dz], [fx, K, fz], [ex, K, ez]], u = q.filter((v, k) => q.findIndex((o) => Math.hypot(o[0] - v[0], o[2] - v[2]) < 1e-3) === k);
        if (u.length > 2) flags.poly(u, [0, 1, 0], 0.5, 1);
      }
      if (inner) flat(inner, x0 + edge, z0 + edge, x1 - edge, z1 - edge, K + 0.005);
    };
    const X0 = p.x0 - PAVE, X1 = p.x1 + PAVE, Z0 = p.z0 - PAVE, Z1 = p.z1 + PAVE;          // inner kerb line
    const RX0 = X0 - ROAD, RX1 = X1 + ROAD, RZ0 = Z0 - ROAD, RZ1 = Z1 + ROAD, REACH = 170;  // outer kerb line
    // ---------- roads: one sheet of tarmac under everything
    flat(asphalt, RX0 - REACH, RZ0 - REACH, RX1 + REACH, RZ1 + REACH, -0.01);
    // utility trenches and patched repairs, darker and newer than the road
    for (let i = 0; i < 16; i++) { const v = i % 2, a = v ? rng.range(X0, X1) : rng.pick([X0 - ROAD / 2, X1 + ROAD / 2]) + rng.range(-2, 2), b = v ? rng.pick([Z0 - ROAD / 2, Z1 + ROAD / 2]) + rng.range(-2, 2) : rng.range(Z0, Z1), w = v ? rng.range(2, 7) : rng.range(0.7, 1.6), d = v ? rng.range(0.7, 1.6) : rng.range(2, 7); flat(asphalt, a, b, a + w, b + d, 0.002, rng.range(0.6, 0.82)); }
    // ---------- our own pavement, with a dropped kerb at the gate, and the car park inside
    block(X0, Z0, X1, Z1, PAVE, null);
    flat(asphalt, p.x0, p.z0, p.x1, p.z1, 0.012, 1.16);
    flat(flags, p.gate - 3.4, p.z1 - 0.05, p.gate + 3.4, Z1 + 0.02, K + 0.006, 0.78);
    // ---------- the eight blocks across the road
    const far = 74;
    for (const [a0, a1, i] of [[RX0 - far, RX0, -1], [X0, X1, 0], [RX1, RX1 + far, 1]]) for (const [b0, b1, j] of [[RZ0 - far, RZ0, -1], [Z0, Z1, 0], [RZ1, RZ1 + far, 1]]) if (i || j) block(a0, b0, a1, b1, FAR_PAVE, lawn);
    // open ground beyond, so nothing ends in bare tarmac
    for (const [a, b, c, d] of [[-REACH, -REACH, REACH * 2, REACH - far - ROAD], [-REACH, 0, REACH - far - ROAD, 0]]) { void a; void b; void c; void d; }
    flat(lawn, RX0 - REACH, RZ0 - REACH, RX1 + REACH, RZ0 - far - ROAD, 0.05); flat(lawn, RX0 - REACH, RZ1 + far + ROAD, RX1 + REACH, RZ1 + REACH, 0.05);
    flat(lawn, RX0 - REACH, RZ0 - far, RX0 - far - ROAD, RZ1 + far, 0.05); flat(lawn, RX1 + far + ROAD, RZ0 - far, RX1 + REACH, RZ1 + far, 0.05);
    // ---------- road paint: worn centre lines, give-way teeth, double yellows, a zebra by the gate
    const W: P3 = [0.92, 0.92, 0.9], Y: P3 = [0.95, 0.72, 0.16]; paint.wash = W; const h = 0.012;
    const lane = (axis: 0 | 1, line: number, a: number, b: number) => { for (let t = a; t < b - 1; t += 4.6) if (axis === 0) flat(paint, t, line - 0.06, t + 2.3, line + 0.06, h); else flat(paint, line - 0.06, t, line + 0.06, t + 2.3, h); };
    const midX = [X0 - ROAD / 2, X1 + ROAD / 2], midZ = [Z0 - ROAD / 2, Z1 + ROAD / 2], G0 = p.gate - 8.5;
    for (const z of midZ) { lane(0, z, RX0 - far, RX0 - 1); if (z > Z0) { lane(0, z, X0 + 1, G0 - 2.5); lane(0, z, G0 + 3.5, X1 - 1); } else lane(0, z, X0 + 1, X1 - 1); lane(0, z, RX1 + 1, RX1 + far); }
    for (const x of midX) { lane(1, x, RZ0 - far, RZ0 - 1); lane(1, x, Z0 + 1, Z1 - 1); lane(1, x, RZ1 + 1, RZ1 + far); }
    for (const [cx, sx] of [[X0, -1], [X1, 1]]) for (const [cz, sz] of [[Z0, -1], [Z1, 1]]) { for (let i = 0; i < 6; i++) { const t = 0.3 + i * 0.52; flat(paint, cx + sx * (t + (sx > 0 ? ROAD / 2 : 0)) - 0.17, cz - sz * 0.75 - 0.12, cx + sx * (t + (sx > 0 ? ROAD / 2 : 0)) + 0.17, cz - sz * 0.75 + 0.12, h); } }
    for (let i = 0; i < 10; i++) flat(paint, G0 - 1.3, Z1 + 0.35 + i * 0.66, G0 + 1.3, Z1 + 0.35 + i * 0.66 + 0.34, h);
    paint.wash = Y; for (const o of [0.2, 0.36]) { flat(paint, X0 + 2.5, Z0 - o - 0.045, X1 - 2.5, Z0 - o + 0.045, h); flat(paint, p.gate + 4, Z1 + o - 0.045, X1 - 2.5, Z1 + o + 0.045, h); flat(paint, X0 + 2.5, RZ1 - o - 0.045, X1 - 2.5, RZ1 - o + 0.045, h); }
    paint.wash = W;
    // covers and gullies
    for (let i = 0; i < 12; i++) { const v = i % 4, x = v < 2 ? rng.range(X0, X1) : midX[v - 2] + 1.6, z = v < 2 ? midZ[v] - 1.4 : rng.range(Z0, Z1); iron.rail([x - 0.33, 0.004, z], [x + 0.33, 0.004, z], 0.6, 0.02, '#4a4d50'); for (let k = -2; k <= 2; k++) iron.rail([x - 0.28, 0.016, z + k * 0.11], [x + 0.28, 0.016, z + k * 0.11], 0.035, 0.012, '#63666a'); }
    // ---------- the plot's edge: a low brick wall with a stone cap, broken at the gate, hedge behind
    const wall = (a: number, b: number, line: number, alongX: boolean, inn: number) => {
      if (b - a < 0.6) return; const q = (f: Faces, u0: number, u1: number, y0: number, y1: number, e: number, t = 1) => (alongX ? f.box(u0, y0, line - e, u1, y1, line + e, 0.5, t) : f.box(line - e, y0, u0, line + e, y1, u1, 0.5, t));
      brick.wash = [0.95, 0.82, 0.74]; q(brick, a, b, 0, 0.62, 0.11); q(stone, a - 0.03, b + 0.03, 0.62, 0.7, 0.16, 0.9);
      for (const u of [a, b]) { q(brick, u - 0.2, u + 0.2, 0, 0.95, 0.2); q(stone, u - 0.25, u + 0.25, 0.95, 1.05, 0.25, 0.95); }
      for (let u = a + 0.85; u < b - 0.6; u += 1.2) this.put(this.foliage.hedge, alongX ? u : line + inn * 0.42, 0, alongX ? line + inn * 0.42 : u, 1, (alongX ? 0 : Math.PI / 2) + (hash2(Math.round(u * 10), 3) > 0.5 ? Math.PI : 0), undefined, 0.9 + 0.16 * hash2(Math.round(u * 10), 8), false);
      if (alongX) flat(lawn, a, Math.min(line, line + inn * 0.8), b, Math.max(line, line + inn * 0.8), 0.03, 0.55); else flat(lawn, Math.min(line, line + inn * 0.8), a, Math.max(line, line + inn * 0.8), b, 0.03, 0.55);
    };
    const S = p.slab, e = 0.25;
    if (S.z0 - p.z0 > 0.6) wall(p.x0 + e, p.x1 - e, p.z0 + e, true, 1);
    if (S.x0 - p.x0 > 0.6) wall(p.z0 + e, p.z1 - e, p.x0 + e, false, 1);
    if (p.x1 - S.x1 > 0.6) wall(p.z0 + e, p.z1 - e, p.x1 - e, false, -1);
    wall(p.x0 + e, p.gate - 3.7, p.z1 - e, true, -1); wall(p.gate + 3.7, p.x1 - e, p.z1 - e, true, -1);
    // ---------- parking: a marked row along the front wall, a flagged path from the gate to the door
    const depth = p.z1 - S.z1;
    flat(flags, p.door.x - 1.6, S.z1 + 2, p.door.x + 1.6, p.z1 + 0.05, 0.02, 0.96);
    if (depth > 11) {
      const zb = p.z1 - 1.35, za = zb - 4.9; let n = 0;
      for (const [a, b] of [[p.x0 + 1.6, p.gate - 4.6], [p.gate + 4.6, p.x1 - 1.6]]) {
        const k = Math.floor((b - a) / 2.65); if (k < 1) continue; const w = (b - a) / k;
        for (let i = 0; i <= k; i++) flat(paint, a + i * w - 0.05, za, a + i * w + 0.05, zb, 0.026);
        for (let i = 0; i < k; i++, n++) {
          const x = a + (i + 0.5) * w; flat(kerb, x - 0.85, zb - 0.35, x + 0.85, zb - 0.2, 0.05, 1.1); kerb.box(x - 0.85, 0.02, zb - 0.35, x + 0.85, 0.11, zb - 0.2, 0.5, 1.1);
          const near = Math.abs(x - p.gate);
          if (n === 0) { paint.wash = [0.2, 0.42, 0.8]; flat(paint, a + i * w + 0.12, za + 0.2, a + (i + 1) * w - 0.12, za + 1.9, 0.024); paint.wash = W; flat(paint, x - 0.09, za + 0.5, x + 0.09, za + 1.3, 0.03); flat(paint, x - 0.35, za + 0.5, x + 0.35, za + 0.64, 0.03); flat(paint, x - 0.09, za + 1.42, x + 0.09, za + 1.6, 0.03); continue; }
          if (n === 1) { paint.wash = [0.22, 0.62, 0.36]; flat(paint, a + i * w + 0.12, za + 0.1, a + (i + 1) * w - 0.12, zb - 0.5, 0.024); paint.wash = W; iron.rail([x + 1, 0, zb], [x + 1, 1.35, zb], 0.22, 0.34, '#eef0ee'); iron.rail([x + 1, 1.0, zb - 0.12], [x + 1, 1.2, zb - 0.12], 0.02, 0.2, '#2c6a4a'); }
          if (near > 5 && hash2(i * 7 + (a > p.gate ? 40 : 0), 21) < 0.56) this.parked.add(x + rng.range(-0.08, 0.08), (za + zb) / 2 - 0.1, (hash2(i, 5) > 0.72 ? Math.PI : 0) + rng.range(-0.02, 0.02), i * 131 + (a > p.gate ? 17 : 3));
        }
      }
      // cycle stands by the door, painted keep-clear hatching beside them
      const right = p.x1 - p.door.x > p.door.x - p.x0, bx = right ? p.door.x + 4.4 : p.door.x - 8.6, bz = S.z1 + 1.7;
      for (let i = 0; i < 5; i++) { const x = bx + i * 0.95; for (const o of [-0.38, 0.38]) iron.rail([x, 0, bz + o], [x, 0.8, bz + o], 0.05, 0.05, '#b8bdc1'); iron.rail([x, 0.8, bz - 0.4], [x, 0.8, bz + 0.4], 0.05, 0.05, '#b8bdc1'); }
      for (let i = 0; i < 4; i++) flat(paint, (right ? p.door.x + 9.8 : p.door.x - 13) + i * 0.95, S.z1 + 1, (right ? p.door.x + 10.05 : p.door.x - 12.75) + i * 0.95, S.z1 + 2.6, 0.026);
      // arrow on the way in
      paint.poly([[p.gate - 2.6, 0.026, p.z1 - 3.4], [p.gate - 2.2, 0.026, p.z1 - 3.4], [p.gate - 2.4, 0.026, p.z1 - 4.3]], [0, 1, 0]); flat(paint, p.gate - 2.46, p.z1 - 3.4, p.gate - 2.34, p.z1 - 2, 0.026);
      for (const sx of [-1, 1]) this.planter(iron, p.door.x + sx * 2.5, S.z1 + 1.35);
    }
    // soft occlusion where the building meets the ground
    { const o = 1.5, q = (x: number, z: number, a: number) => dirt.point(x, 0.022, z, a), i = [q(S.x0, S.z0, 0.55), q(S.x1, S.z0, 0.55), q(S.x1, S.z1, 0.55), q(S.x0, S.z1, 0.55)], u = [q(S.x0 - o, S.z0 - o, 0), q(S.x1 + o, S.z0 - o, 0), q(S.x1 + o, S.z1 + o, 0), q(S.x0 - o, S.z1 + o, 0)]; for (let k = 0; k < 4; k++) dirt.strip(i[k], i[(k + 1) % 4], u[(k + 1) % 4], u[k]); }
    // ---------- houses and shops, side by side along each street
    const heads: Mesh[] = [], pools: Mesh[] = [];
    const side = (ox: number, oz: number) => {
      const L = ox ? (ox > 0 ? RX1 : RX0) : oz > 0 ? RZ1 : RZ0, o = ox + oz, front = 3.2, face = L + o * (FAR_PAVE + front);
      const r = new Row((u, yy, d) => (ox ? [face + o * d, yy, u] : [u, yy, face + o * d]), [-ox, 0, -oz], !!oz);
      const n: [number, number] = [-ox, -oz], A = ox ? Z0 - ROAD : X0, B = ox ? Z1 + ROAD : X1;
      const spans: [number, number][] = ox ? [[Z0 + 0.5, Z1 - 0.5]] : [[RX0 - 46, RX0 - 0.6], [X0 + 0.5, X1 - 0.5], [RX1 + 0.6, RX1 + 46]];
      let id = (ox + 2) * 100 + (oz + 2) * 10, shopN = ox ? 3 : oz > 0 ? 6 : 0;
      spans.forEach(([a, b], si) => {
        // a parade of shops in the middle of the back street and on one corner; homes elsewhere
        const homes = Math.max(1, Math.round((b - a) / 5.5)), w = (b - a) / homes;
        const isShop = (i: number) => (oz && si === 1 ? i >= Math.floor(homes / 2) - 1 && i <= Math.floor(homes / 2) + 1 : ox ? i === homes - 1 || i === homes - 2 : false);
        for (let i = 0; i < homes; i++, id++) {
          const u = a + i * w;
          if (isShop(i)) { shop(r, u, w, id, shopN++); const g0 = r.at(u, 0, -front), g1 = r.at(u + w, 0, 0); flat(r.path, Math.min(g0[0], g1[0]), Math.min(g0[2], g1[2]), Math.max(g0[0], g1[0]), Math.max(g0[2], g1[2]), K + 0.012); continue; }
          dwelling(r, u, w, id);
          // front garden: wall, gate gap, path, hedge or shrubs, and the bins
          const flip = id % 2 === 0, dc = flip ? u + w * 0.185 : u + w * 0.815, gA = dc - 0.6, gB = dc + 0.6;
          r.brick.wash = BRICKS[Math.floor(id / 4) % BRICKS.length];
          for (const [q0, q1] of [[u, gA], [gB, u + w]]) if (q1 - q0 > 0.3) { r.box(r.brick, q0, q1, K, K + 0.55, -front, -front + 0.2, 0.95); r.box(r.stone, q0 - 0.02, q1 + 0.02, K + 0.55, K + 0.62, -front - 0.03, -front + 0.23, 0.9); }
          const p0 = r.at(gA + 0.12, 0, -front), p1 = r.at(gB - 0.12, 0, -0.6); flat(r.path, Math.min(p0[0], p1[0]), Math.min(p0[2], p1[2]), Math.max(p0[0], p1[0]), Math.max(p0[2], p1[2]), K + 0.014, 1.05);
          r.box(r.brick, u - 0.06, u + 0.06, K, K + 0.8, -front, 0, 0.9);
          const yaw = r.alongX ? 0 : Math.PI / 2, hu0 = flip ? gB + 0.75 : u + 0.75, hu1 = flip ? u + w - 0.5 : gA - 0.5;
          if (hash2(id, 4) < 0.55) for (let q = hu0; q < hu1; q += 1.18) { const c = r.at(q, K, -front + 0.55); this.put(this.foliage.hedge, c[0], K, c[2], 1, yaw + (Math.round(q) % 2 ? Math.PI : 0), n, 0.85 + 0.25 * hash2(id, 9), false); }
          else for (let k = 0; k < 3; k++) { const c = r.at(hu0 + (hu1 - hu0) * hash2(id, k), K, -front + 0.7 + 1.5 * hash2(k, id)); this.put(this.foliage.shrub, c[0], K, c[2], 0.75 + 0.5 * hash2(id, k + 9), id + k * 2, n, 1, false); }
          if (hash2(id, 6) < 0.6) for (let k = 0; k < 2; k++) { const c = flip ? gB + 0.42 + k * 0.02 : gA - 0.42, d = -0.6 - k * 0.68, hx = ['#2f6b4a', '#2b3036', '#27598c', '#7a4a2c'][(id + k) % 4]; r.bar(c, K + 0.06, d, c, K + 0.95, d, 0.52, 0.5, hx); r.bar(c - 0.28, K + 1.0, d, c + 0.3, K + 1.0, d, 0.58, 0.09, hx); r.bar(c - 0.3, K + 0.08, d, c - 0.24, K + 0.08, d, 0.5, 0.15, '#1c1e21'); }
        }
      });
      // back gardens: fences and trees, then rows of roofs into the haze
      const lo = ox ? Z0 + 1 : RX0 - 46, hi = ox ? Z1 - 1 : RX1 + 46;
      for (let u = lo; u < hi; u += 5.5) { r.bar(u, K + 0.8, 8.2, u, K + 0.8, 19, 0.05, 1.5, '#8a6a4b'); }
      r.bar(lo, K + 0.8, 19, hi, K + 0.8, 19, 0.05, 1.5, '#7d6046');
      const wide = ox ? [Z0 - ROAD - 4, Z1 + ROAD + 4] : [RX0 - 80, RX1 + 80];
      for (const [d0, k] of [[27, 1], [44, 2], [62, 3], [84, 4]]) if (full || k < 4) for (let u = wide[0]; u < wide[1]; ) { const w = 5 + 5 * hash2(Math.round(u), k); if (hash2(Math.round(u), k + 7) < 0.85) distant(r, u, w - 0.15, d0, Math.round(u) * 7 + k); u += w; }
      const T = this.foliage.trees;
      for (let u = lo + 2, k = 0; u < hi; u += 6.5, k++) { const c = r.at(u + 3 * hash2(k, 31), 0, 12 + 5 * hash2(k, 32)); if (hash2(k, 33 + o) < 0.75) this.put(this.foliage.far, c[0], K, c[2], 0.9 + 0.6 * hash2(k, 34), k * 2.1, n, 1, false); }
      for (let u = wide[0], k = 0; u < wide[1]; u += 8.5, k++) for (const d of [38, 56, 76]) if (hash2(k, d) < 0.6) { const c = r.at(u + 5 * hash2(k, d + 1), 0, d + 3 * hash2(k, d + 2)); this.put(this.foliage.far, c[0], 0, c[2], 1 + 0.6 * hash2(k, d + 3), k, n, 1, false); }
      // street trees in square pits, and lamps between them
      const tree = (u: number, d: number, k: number) => { const c = r.at(u, 0, d), a = 0.55; kerb.box(c[0] - a, K, c[2] - a, c[0] + a, K + 0.035, c[2] + a, 0.5, 0.8); flat(lawn, c[0] - a + 0.1, c[2] - a + 0.1, c[0] + a - 0.1, c[2] + a - 0.1, K + 0.04, 0.35); this.put(T[k % T.length], c[0], K, c[2], 0.95 + 0.22 * hash2(k, 71 + o), k * 1.7, n); };
      const lamp = (u: number, d: number, arm: number) => {
        const a = r.at(u, K, d), b = r.at(u, 5.4, d), c = r.at(u, 5.75, d + arm * 0.5), q = r.at(u, 5.75, d + arm * 1.25), f = r.at(u, K + 0.9, d);
        iron.rail(a, f, 0.17, 0.17, '#2b3138'); iron.rail(f, b, 0.09, 0.09, '#2b3138'); iron.rail(b, c, 0.07, 0.07, '#2b3138'); iron.rail(c, q, 0.07, 0.07, '#2b3138'); const t = r.at(u, 5.72, d + arm * 1.05), v = r.at(u, 5.72, d + arm * 1.6); iron.rail(t, v, 0.24, 0.1, '#2b3138');
        const w = r.at(u, 5.66, d + arm * 1.33), bulb = MeshBuilder.CreateBox('bulb', { width: 0.34, height: 0.03, depth: 0.34 }, s); bulb.position.set(w[0], 5.65, w[2]); bulb.bakeCurrentTransformIntoVertices(); heads.push(bulb);
        const g = MeshBuilder.CreateGround('pool', { width: 13, height: 13 }, s); g.position.set(w[0], K + 0.03, w[2]); g.bakeCurrentTransformIntoVertices(); pools.push(g);
      };
      const P = -front - FAR_PAVE; let k = Math.round(o * 5 + ox * 3 + 20);
      for (let u = (ox ? Z0 : RX0 - 40) + 4; u < (ox ? Z1 : RX1 + 40) - 2; u += 6.6, k++) { if (u > A - 2 && u < A + ROAD * 0 + 2) continue; if (!ox && ((u > RX0 - 1.5 && u < X0 + 2) || (u > X1 - 2 && u < RX1 + 1.5))) continue; if (k % 2) lamp(u, P + 0.45, -1); else tree(u, P + 0.85, k); }
      void B;
      // with the houses out of the way, their side of the street reads as a small park
      const bench2 = new Joinery(), away: [number, number] = [-n[0], -n[1]], back = (f: Faces, u0: number, u1: number, d0: number, d1: number, y: number, t = 1) => { const a = r.at(u0, y, d0), b = r.at(u1, y, d1); flat(f, Math.min(a[0], b[0]), Math.min(a[2], b[2]), Math.max(a[0], b[0]), Math.max(a[2], b[2]), y, t); };
      const walk = new Faces(), bed = new Faces();
      spans.forEach(([a, b], si) => {
        back(walk, a, b, 3.4, 5.2, K + 0.02);
        for (let u = a + 6, q = 0; u < b - 5; u += 13, q++) back(walk, u - 0.9, u + 0.9, -front, 3.4, K + 0.021);
        const crossing = (u: number) => { const t = (u - a - 6) / 13; return u < b - 5 && Math.abs(t - Math.round(t)) * 13 < 1.6; };
        for (let u = a + 0.6; u < b - 0.4; u += 1.2) if (!crossing(u)) { const c = r.at(u, K, -front + 0.35); this.put(this.foliage.hedge, c[0], K, c[2], 1, (r.alongX ? 0 : Math.PI / 2) + (Math.round(u) % 2 ? Math.PI : 0), away, 0.72, false); }
        for (let u = a + 12.5, q = 0; u < b - 4; u += 13, q++) {
          back(bed, u - 2, u + 2, 0, 1.7, K + 0.03, 1); 
          for (let k = 0; k < 7; k++) { const c = r.at(u - 1.7 + k * 0.57, K, 0.4 + (k % 2) * 0.8); this.put(this.foliage.shrub, c[0], K, c[2], 0.5 + 0.3 * hash2(k, q + si * 7), k + q, away, 1, false); }
          for (let k = 0; k < 26; k++) { const du = u - 1.8 + 3.6 * hash2(k, q + 50), dd = 0.15 + 1.4 * hash2(k, q + 51), hh = K + 0.2 + 0.25 * hash2(k, q + 52); r.at(0, 0, 0); const p = r.at(du, hh, dd), z = r.at(du, hh + 0.09, dd); bench2.rail(p, z, 0.12, 0.12, ['#d9483b', '#f0c23c', '#e88bb0', '#f6f1e6', '#8a6cc0'][(k + q) % 5]); }
          const sit = u + 6.5; if (sit < b - 2) { for (let k = 0; k < 4; k++) bench2.rail(r.at(sit - 0.9, K + 0.45, 5.5 + k * 0.13), r.at(sit + 0.9, K + 0.45, 5.5 + k * 0.13), 0.1, 0.04, '#9a6d44'); for (let k = 0; k < 3; k++) bench2.rail(r.at(sit - 0.9, K + 0.6 + k * 0.14, 6.05), r.at(sit + 0.9, K + 0.6 + k * 0.14, 6.05), 0.04, 0.1, '#9a6d44'); for (const w of [-0.75, 0.75]) bench2.rail(r.at(sit + w, K, 5.75), r.at(sit + w, K + 0.44, 5.75), 0.5, 0.07, '#2b3138'); }
        }
      });
      for (const [f, name, mat] of [[walk, 'park path', 'flags'], [bed, 'flower beds', 'soil']] as const) this.screens.push({ m: this.add(f.build(name, s, this.root, this.mats.get(mat)), null), nx: away[0], nz: away[1] });
      this.screens.push({ m: this.add(bench2.build('park seats', s, this.root, this.mats), 'enamel'), nx: away[0], nz: away[1] });
      // assemble
      const put = (f: Faces, name: string, mat: string, cast = false) => { if (!f.i.length) return; const m = this.add(f.build(name, s, this.root, this.mats.get(mat)), null, cast); this.screens.push({ m, nx: n[0], nz: n[1] }); return m; };
      put(r.brick, 'house brick', 'townBrick'); put(r.render, 'house render', 'plaster'); put(r.roof, 'house roofs', 'slate'); put(r.stone, 'house stone', 'stone'); put(r.glass, 'house glass', 'townGlass'); put(r.paint, 'blinds', 'stone'); put(r.path, 'paths', 'flags');
      const wd = this.add(r.wood.build('house joinery', s, this.root, this.mats), 'enamel'); this.screens.push({ m: wd, nx: n[0], nz: n[1] });
      const lm = r.lit.build('lit windows', s, this.root, this.mats.get('stone')); lm.material = this.lit; lm.receiveShadows = false; this.meshes.push(lm); this.screens.push({ m: lm, nx: n[0], nz: n[1] });
      const hm = r.hull.build('house shadow', s, this.root, this.mats.get('stone')); hm.material = this.hullMat; this.meshes.push(hm); this.shadow?.addShadowCaster(hm); this.screens.push({ m: hm, nx: n[0], nz: n[1] });
      if (r.signs.length) {
        const m = new Mesh('shop signs', s), d = new VertexData(), ps: number[] = [], uv: number[] = [], id2: number[] = [];
        // read left to right as seen from the street
        const rev = r.front[2] < 0 || r.front[0] > 0;
        r.signs.forEach((g, i) => { const [a, b] = rev ? [g.u0, g.u1] : [g.u1, g.u0]; ps.push(...r.at(a, g.y0, g.d), ...r.at(b, g.y0, g.d), ...r.at(b, g.y1, g.d), ...r.at(a, g.y1, g.d)); const v = 1 - (g.i + 1) / 8; uv.push(0, v + 0.004, 1, v + 0.004, 1, v + 0.121, 0, v + 0.121); id2.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
        d.positions = ps; d.uvs = uv; d.indices = id2; const nr: number[] = []; VertexData.ComputeNormals(ps, id2, nr); d.normals = nr; d.applyToMesh(m); m.material = this.signMat; m.parent = this.root; m.isPickable = false; this.signMat.backFaceCulling = false; this.meshes.push(m); this.screens.push({ m, nx: n[0], nz: n[1] });
      }
    };
    side(0, -1); side(0, 1); side(1, 0); side(-1, 0);
    // ---------- street furniture along our own pavement
    const round = new PB(s), RED: C = [0.72, 0.09, 0.06], INK: C = [0.09, 0.11, 0.13];
    { const x = p.gate + 5.2, z = Z1 - 0.7; round.cyl(x, z, K, K + 0.14, 0.27, INK, 24); round.cyl(x, z, K + 0.14, 1.4, 0.23, RED, 24); round.cyl(x, z, 1.4, 1.47, 0.285, RED, 24); round.cyl(x, z, 1.47, 1.58, 0.27, RED, 24, 0.1); round.box(x - 0.14, 1.2, z + 0.2, x + 0.14, 1.245, z + 0.236, INK); round.box(x - 0.1, 0.86, z + 0.2, x + 0.1, 1.08, z + 0.234, [0.93, 0.91, 0.85]); }
    for (const x of [p.gate - 3.6, p.gate + 3.6]) { round.cyl(x, Z1 - 0.4, K, K + 0.9, 0.075, INK, 14); round.cyl(x, Z1 - 0.4, K + 0.72, K + 0.78, 0.085, [0.86, 0.86, 0.84], 14); round.cyl(x, Z1 - 0.4, K + 0.9, K + 0.97, 0.085, INK, 14, 0.03); }
    for (const [x, z] of [[X0 + 5, Z1 - 0.8], [X1 - 1, Z0 + 6]]) { round.cyl(x, z, K, K + 0.92, 0.24, INK, 18); round.cyl(x, z, K + 0.92, K + 1.05, 0.26, INK, 18, 0.12); round.box(x - 0.13, K + 0.68, z + 0.2, x + 0.13, K + 0.84, z + 0.247, [0.02, 0.02, 0.02]); }
    this.add(round.build('street round'), 'joinery', true);
    const bench = (x: number, z: number) => { for (let i = 0; i < 4; i++) iron.rail([x - 0.85, K + 0.45, z - 0.2 + i * 0.13], [x + 0.85, K + 0.45, z - 0.2 + i * 0.13], 0.1, 0.04, '#9a6d44'); for (let i = 0; i < 3; i++) iron.rail([x - 0.85, K + 0.62 + i * 0.14, z - 0.28], [x + 0.85, K + 0.62 + i * 0.14, z - 0.28], 0.04, 0.1, '#9a6d44'); for (const o of [-0.7, 0.7]) { iron.rail([x + o, K, z - 0.26], [x + o, K + 0.95, z - 0.3], 0.06, 0.06, '#2b3138'); iron.rail([x + o, K, z + 0.2], [x + o, K + 0.43, z + 0.2], 0.06, 0.06, '#2b3138'); } };
    bench(Math.max(X0 + 4, p.gate - 13), Z1 - 1.3); if (X1 - p.gate > 14) bench(p.gate + 11, Z1 - 1.3);
    // belisha beacons at the zebra
    for (const [x, z] of [[G0 - 1.9, Z1 - 0.45], [G0 + 1.9, RZ1 + 0.45]]) { for (let i = 0; i < 6; i++) iron.rail([x, K + i * 0.42, z], [x, K + (i + 1) * 0.42, z], 0.09, 0.09, i % 2 ? '#22252a' : '#f1efe9'); const b = MeshBuilder.CreateSphere('beacon', { diameter: 0.36, segments: 10 }, s); b.position.set(x, K + 2.68, z); b.bakeCurrentTransformIntoVertices(); heads.push(b); }
    // ---------- cars parked along the kerbs
    const kerbside = (axis: 0 | 1, line: number, a: number, b: number, yaw: number, seed: number) => { for (let t = a, i = 0; t < b; t += 5.6, i++) if (hash2(i, seed) < 0.62) this.parked.add(axis ? line : t, axis ? t : line, yaw + (hash2(i, seed + 5) - 0.5) * 0.03, i * 77 + seed); };
    kerbside(1, X0 - 1.1, Z0 + 5, Z1 - 7, Math.PI, 61); kerbside(1, RX1 - 1.1, Z0 + 5, Z1 - 5, 0, 83); kerbside(0, RZ0 + 1.1, X0 + 5, X1 - 6, Math.PI / 2, 97); kerbside(0, RZ0 + 1.1, RX1 + 6, RX1 + 40, Math.PI / 2, 45); kerbside(0, RZ0 + 1.1, RX0 - 40, RX0 - 6, Math.PI / 2, 29);
    // ---------- the bus at its stop, and a few cars going by
    const bus = this.bus = doubleDecker(s, this.mats); bus.position.set(X1 + 1.45, 0, Math.max(Z0 + 8, Math.min(Z1 - 9, S.z0 + 6))); bus.parent = this.root; this.meshes.push(bus); this.shadow?.addShadowCaster(bus);
    const sh = [X1 - 1.5, bus.position.z - 1] as const; for (const z of [-1.5, 1.5]) for (const x of [-0.5, 0.6]) iron.rail([sh[0] + x, K, sh[1] + z], [sh[0] + x, 2.5, sh[1] + z], 0.07, 0.07, '#33383e'); iron.rail([sh[0] + 0.05, 2.54, sh[1] - 1.7], [sh[0] + 0.05, 2.54, sh[1] + 1.7], 1.5, 0.09, '#c3261d'); iron.rail([sh[0] - 0.3, K + 0.5, sh[1] - 1.2], [sh[0] - 0.3, K + 0.5, sh[1] + 1.2], 0.3, 0.06, '#c3261d');
    const drive = (axis: 'x' | 'z', line: number, dir: number, seed: number, from: number, to: number) => { const l = this.parked.add(0, 0, axis === 'x' ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : dir > 0 ? 0 : Math.PI, seed); void l; this.traffic.push({ node: this.parked.last!, axis, line, dir, pos: from + (to - from) * hash2(seed, 2), speed: 6.5 + 2.5 * hash2(Math.round(line * 3), 3), from, to }); };
    drive('x', midZ[1] - 1.7, -1, 311, RX0 - 100, RX1 + 100); drive('x', midZ[1] + 1.7, 1, 402, RX0 - 100, RX1 + 100); drive('x', midZ[0] + 1.6, -1, 518, RX0 - 100, RX1 + 100); drive('z', midX[0] - 1.6, 1, 640, RZ0 - 100, RZ1 + 100); if (full) drive('x', midZ[1] - 1.7, -1, 733, RX0 - 100, RX1 + 100);
    // ---------- the ground, in as few draws as possible
    this.add(asphalt.build('tarmac', s, this.root, this.mats.get('asphalt')), null); this.add(flags.build('pavements', s, this.root, this.mats.get('flags')), null); this.add(kerb.build('kerbs', s, this.root, this.mats.get('kerb')), null); this.add(lawn.build('lawns', s, this.root, this.mats.get('lawn')), null);
    this.add(paint.build('road paint', s, this.root, this.mats.get('roadPaint')), null); this.add(brick.build('garden walls', s, this.root, this.mats.get('townBrick')), null, true); this.add(stone.build('garden caps', s, this.root, this.mats.get('stone')), null); this.add(iron.build('street iron', s, this.root, this.mats), 'enamel', true);
    this.meshes.push(dirt.build(this.root));
    const merge = (l: Mesh[], n: string, m: Material) => { const g = Mesh.MergeMeshes(l, true, true)!; g.name = n; g.material = m; g.parent = this.root; g.isPickable = false; this.meshes.push(g); };
    merge(heads, 'street bulbs', this.bulbs); merge(pools, 'light pools', this.pools);
    // cars sharing a lane keep their distance
    for (const c of this.traffic) for (const o of this.traffic) if (o !== c && o.axis === c.axis && o.line === c.line) o.pos = c.from + ((c.pos - c.from + (c.to - c.from) * 0.45) % (c.to - c.from));
    this.night = -1; this.update(0);
    this.growBeds();
    // nothing out here moves until the plot does
    this.root.computeWorldMatrix(true); for (const m of this.meshes) if (!m.parent || m.parent === this.root) m.freezeWorldMatrix();
  }

  private planter(j: Joinery, x: number, z: number) {
    for (const [a, b, c, d] of [[-0.55, -0.55, 0.55, -0.55], [-0.55, 0.55, 0.55, 0.55], [-0.55, -0.5, -0.55, 0.5], [0.55, -0.5, 0.55, 0.5]]) for (let i = 0; i < 3; i++) j.rail([x + a, 0.12 + i * 0.2, z + b], [x + c, 0.12 + i * 0.2, z + d], 0.07, 0.17, i % 2 ? '#a9764a' : '#9c6c43');
    j.rail([x - 0.5, 0.5, z], [x + 0.5, 0.5, z], 1, 0.06, '#3a2b20'); this.put(this.foliage.shrub, x, 0.45, z, 1, x, undefined, 1.1);
  }

  /** Move the traffic along. */
  update(dt: number) {
    for (const c of this.traffic) {
      // the side road gives way to anything about to cross in front of it
      if (c.axis === 'z' && this.traffic.some((o) => { if (o.axis !== 'x') return false; const gap = (o.line - c.pos) * c.dir, away = (c.line - o.pos) * o.dir; return gap > 3.5 && gap < 6.5 && away > -5 && away < 16; })) continue;
      c.pos += c.dir * c.speed * dt; if (c.pos > c.to) c.pos = c.from; if (c.pos < c.from) c.pos = c.to;
      if (c.axis === 'x') c.node.position.set(c.pos, 0, c.line); else c.node.position.set(c.line, 0, c.pos);
      c.node.position.y = this.root.position.y;
    }
  }
  /** Lights on. */
  setNight(k: number) {
    if (Math.abs(k - this.night) < 0.01) return; this.night = k;
    this.lit.emissiveColor.set(1.5 * k, 1.5 * k, 1.5 * k); this.pools.setFloat('level', k); this.parked.setNight(k); this.bulbs.emissiveColor.set(0.75 + 1.4 * k, 0.7 + 0.95 * k, 0.6 + 0.35 * k); const g = 0.62 - 0.1 * k; this.signMat.emissiveColor.set(g, g, g);
    for (const m of this.meshes) if (m.name === 'lit windows' || m.name === 'light pools') m.isVisible = k > 0.02;
  }
  cutaway(x: number, z: number) { for (const { m, nx, nz } of this.screens) m.setEnabled(nx * x + nz * z > 0.12); }
}
