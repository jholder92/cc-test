// Draws the flat pictures the pixel look uses: every item from four sides, with how near each pixel is.
// node scripts/sprites.mjs   →  src/retro/sprites.png, src/retro/sprites-depth.png, src/retro/sprites.json,
// and src/retro/held.json: everything people hold, as coloured points a pixel apart that turn with the hand.
import { NullEngine, Scene, Mesh, StandardMaterial, type AbstractMesh } from '@babylonjs/core';
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { propMeshes } from '../src/world/props';
import { sculpted } from '../src/world/models';
import { OBJECTS } from '../src/content/objects';
import { CarPark } from '../src/world/cars';
import { gear, guitar } from '../src/character/gear';
import { AXES, axeKey } from '../src/content/acts';
import { loadStars } from '../src/character/starParts';
import { fitting } from '../src/world/clutter';
import { PB, doubleDecker } from '../src/world/props';
import { dyed } from '../src/world/models';
import { Bird, Cat } from '../src/world/toys';
import { Lamb } from '../src/world/occasions';
import { Penguin } from '../src/world/penguin';
import { TransformNode } from '@babylonjs/core';
import { SAYS, skin, type Skin } from './skins';

// (some of these paint labels as they're made; there's nothing to paint on here)
const blank: any = new Proxy({}, { get: (t: any, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: (t: any, k, v) => ((t[k] = v), true) });
(globalThis as any).OffscreenCanvas ??= class { constructor(public width: number, public height: number) {} getContext() { return blank; } };

let HX = 24, HY = 12, VY = 29.4; const SS = 4, KD = 0.612, KY = 0.5;
const engine = new NullEngine(), scene = new Scene(engine);
const made = new Map<string, StandardMaterial>();
const mats = { get: (n: string) => { let m = made.get(n); if (!m) { m = new StandardMaterial(n, scene); made.set(n, m); } return m; }, wall: () => null, floor: () => null } as any;
const BY: Record<string, number[]> = { gold: [0.98, 0.75, 0.2], rope: [0.9, 0.85, 0.7], orange: [0.95, 0.45, 0.15], curtainA: [0.2, 0.65, 0.65], curtainB: [0.95, 0.55, 0.3], carPaint: [1, 1, 1], carGlass: [0.18, 0.3, 0.42], carRubber: [0.13, 0.13, 0.15], carAlloy: [0.75, 0.77, 0.8], carHead: [1, 0.97, 0.75], carTail: [0.85, 0.12, 0.12] };
const gam = (x: number) => Math.pow(Math.max(0, x), 1 / 2.2);
type Tri = { p: number[]; c: number[]; uv?: number[]; skin?: Skin };
type Face = { p: number[]; n: number[]; c: number[]; uv?: number[]; skin?: Skin };
const L = [0.12, 0.8, 0.58];

/** triangles in the item's own space, coloured flat */
function tris(meshes: AbstractMesh[], paint?: number[]): Face[] {
  const out: Face[] = [];
  for (const m of meshes) {
    const pos = m.getVerticesData('position'), idx = m.getIndices(); if (!pos || !idx) continue;
    const col = m.getVerticesData('color'), w = m.computeWorldMatrix(true).asArray(), mat = m.material?.name ?? '', base = mat === 'carPaint' && paint ? paint : col ? null : BY[mat] ?? [0.8, 0.8, 0.8];
    const P = (i: number) => { const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2]; return [x * w[0] + y * w[4] + z * w[8] + w[12], x * w[1] + y * w[5] + z * w[9] + w[13], x * w[2] + y * w[6] + z * w[10] + w[14]]; };
    const face = m.metadata?.face as string | undefined, fw = m.metadata?.w, fh = m.metadata?.h, art = face ? skin(face, Math.round(fw * 24), Math.round(fh * 29.4), face.startsWith('sign:') ? [SAYS[face.slice(5)] ?? '', m.metadata.ink] : undefined) ?? undefined : undefined;
    for (let f = 0; f < idx.length; f += 3) {
      const a = P(idx[f]), b = P(idx[f + 1]), c = P(idx[f + 2]);
      const n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])], l = Math.hypot(n[0], n[1], n[2]); if (l < 1e-12) continue;
      const cc = base ?? [0, 1, 2].map((k) => gam((col![4 * idx[f] + k] + col![4 * idx[f + 1] + k] + col![4 * idx[f + 2] + k]) / 3));
      // the front of a panel gets its drawing, the back and edges stay dark
      const on = art && [0, 1, 2].every((k) => pos[3 * idx[f + k] + 2] > 0.009);
      out.push({ p: [...a, ...b, ...c], n: n.map((q) => q / l), c: art && !on ? [0.16, 0.17, 0.22] : cc, ...(on ? { skin: art, uv: [0, 1, 2].flatMap((k) => [pos[3 * idx[f + k]] / fw + 0.5, pos[3 * idx[f + k] + 1] / fh + 0.5]) } : {}) });
    }
  }
  return even(out);
}
/** Shading is kept at the corners of each triangle, so a flat board made of two of them comes out as two wedges. Whatever lies in one plane and is nearly one colour becomes one colour. */
function even(ts: Face[]) {
  const by = new Map<string, { c: number[]; a: number; l: Face[] }[]>(), size = (p: number[]) => { const u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]]; return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) + 1e-9; };
  for (const t of ts) {
    if (t.skin) continue; const s = t.n[0] + t.n[1] * 1.01 + t.n[2] * 1.02 < 0 ? -1 : 1, d = (t.n[0] * t.p[0] + t.n[1] * t.p[1] + t.n[2] * t.p[2]) * s, k = `${t.n.map((v) => Math.round(v * s * 40)).join()}|${Math.round(d * 60)}`, l = by.get(k) ?? []; if (!l.length) by.set(k, l);
    const a = size(t.p); const m = Math.hypot(...t.c) + 0.02; let g = l.find((q) => { const n = Math.hypot(...q.c) + 0.02; return m / n < 1.7 && n / m < 1.7 && Math.hypot(...q.c.map((v, i) => v / n - t.c[i] / m)) < 0.09; }); if (!g) l.push((g = { c: [...t.c], a: 0, l: [] })); g.c = g.c.map((v, i) => (v * g!.a + t.c[i] * a) / (g!.a + a)); g.a += a; g.l.push(t);
  }
  for (const l of by.values()) for (const g of l) for (const t of g.l) t.c = g.c; return ts;
}
interface Pic { w: number; h: number; ax: number; ay: number; c: Uint8Array; d: Uint8Array }
/** richer, in fewer steps, the way a small palette would have it */
function poster(r: number, g: number, b: number) {
  const m = (r + g + b) / 3, s = 1.42, q = (x: number) => Math.max(0, Math.min(255, Math.round(Math.round(((m + (x - m) * s - 0.5) * 1.12 + 0.54) * 13) / 13 * 255)));
  return [q(r), q(g), q(b)];
}
function draw(ts: ReturnType<typeof tris>, cx: number, cz: number, turn: number): Pic {
  const cs = [1, 0, -1, 0][turn], sn = [0, 1, 0, -1][turn]; // same turns as localToWorldXZ
  const T: Tri[] = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const t of ts) {
    const q: number[] = []; const rn = [t.n[0] * cs - t.n[2] * sn, t.n[1], t.n[0] * sn + t.n[2] * cs], na = rn[0], nb = -rn[2];
    for (let k = 0; k < 9; k += 3) { const lx = t.p[k] - cx, lz = t.p[k + 2] - cz, x = lx * cs - lz * sn, z = lx * sn + lz * cs, a = x, b = -z, y = t.p[k + 1]; const sx = (a - b) * HX, sy = (a + b) * HY - y * VY; q.push(sx, sy, KD * (a + b) + KY * y); x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
    // which way round the triangles are wound differs between makers, so light whichever side faces the viewer
    const face = na * 0.612 + t.n[1] * 0.5 + nb * 0.612 < 0 ? -1 : 1, li = 0.6 + 0.46 * Math.max(0, face * (na * L[0] + t.n[1] * L[1] + nb * L[2]));
    const up = Math.max(0, 0.15 - Math.max(...t.c) * 0.6) * (0.25 + Math.max(0, li - 0.6) * 2.6); /* near-black things would lose their shape at this size */ T.push({ p: q, c: t.c.map((v, i) => (v + up * (i === 2 ? 1.35 : 1)) * li), uv: t.uv, skin: t.skin });
  }
  const ox = Math.floor(x0) - 2, oy = Math.floor(y0) - 2, w = Math.ceil(x1) + 2 - ox, h = Math.ceil(y1) + 2 - oy, W = w * SS, H = h * SS;
  const C = new Float32Array(W * H * 3), Z = new Float32Array(W * H).fill(-1e9), K = new Array<Skin | undefined>(W * H), U = new Float32Array(W * H * 2);
  for (const { p, c, uv, skin: art } of T) {
    const X = [0, 3, 6].map((k) => (p[k] - ox) * SS), Y = [1, 4, 7].map((k) => (p[k] - oy) * SS), area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(area) < 1e-9) continue;
    // whichever way it hangs, it reads from left to right
    const back = !!uv && ((uv[2] - uv[0]) * (Y[2] - Y[0]) - (uv[4] - uv[0]) * (Y[1] - Y[0])) / area < 0;
    const a0 = Math.max(0, Math.floor(Math.min(...X))), a1 = Math.min(W - 1, Math.ceil(Math.max(...X))), b0 = Math.max(0, Math.floor(Math.min(...Y))), b1 = Math.min(H - 1, Math.ceil(Math.max(...Y)));
    for (let y = b0; y <= b1; y++) for (let x = a0; x <= a1; x++) {
      const px = x + 0.5, py = y + 0.5, u = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) / area, v = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) / area, s = 1 - u - v;
      if (u < 0 || v < 0 || s < 0) continue; const z = u * p[2] + v * p[5] + s * p[8], i = y * W + x; if (z <= Z[i]) continue; Z[i] = z; K[i] = art; if (art && uv) { const e = u * uv[0] + v * uv[2] + s * uv[4]; U[2 * i] = back ? 1 - e : e; U[2 * i + 1] = u * uv[1] + v * uv[3] + s * uv[5]; } C[3 * i] = c[0]; C[3 * i + 1] = c[1]; C[3 * i + 2] = c[2];
    }
  }
  const out = new Uint8Array(w * h * 4), dep = new Uint8Array(w * h), D = new Float32Array(w * h).fill(-1e9);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0, r = 0, g = 0, b = 0, z = -1e9, art: Skin | undefined, sn = 0, su = 0, sv = 0;
    for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const k = (y * SS + j) * W + x * SS + i; if (Z[k] < -1e8) continue; n++; r += C[3 * k]; g += C[3 * k + 1]; b += C[3 * k + 2]; z = Math.max(z, Z[k]); if (K[k]) { art = K[k]; sn++; su += U[2 * k]; sv += U[2 * k + 1]; } }
    if (n < SS * SS * 0.42) continue; const k = y * w + x, q = art && sn >= n / 2 ? art.c[Math.min(art.h - 1, Math.max(0, Math.floor((1 - sv / sn) * art.h))) * art.w + Math.min(art.w - 1, Math.max(0, Math.floor((su / sn) * art.w)))] : poster(r / n, g / n, b / n); out[4 * k] = q[0]; out[4 * k + 1] = q[1]; out[4 * k + 2] = q[2]; out[4 * k + 3] = 255; D[k] = z;
  }
  // creases: where something stands well in front of what's behind it, a darker line on the far side
  const src = out.slice();
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; if (!src[4 * k + 3]) continue; for (const o of [k - 1, k + 1, k + w]) if (src[4 * o + 3] && D[o] - D[k] > 0.3) { for (let q = 0; q < 3; q++) out[4 * k + q] = src[4 * k + q] * 0.6; break; } }
  // and a dark line all round the outside
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = y * w + x; if (src[4 * k + 3]) continue; let best = -1; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= w || b >= h) continue; const o = b * w + a; if (src[4 * o + 3] && (best < 0 || D[o] > D[best])) best = o; } if (best < 0) continue; for (let q = 0; q < 3; q++) out[4 * k + q] = src[4 * best + q] * 0.3; out[4 * k + 3] = 255; D[k] = D[best]; }
  for (let k = 0; k < w * h; k++) dep[k] = Math.max(1, Math.min(255, Math.round(((D[k] + 5) / 11) * 255)));
  return { w, h, ax: -ox, ay: -oy, c: out, d: dep };
}
function png(w: number, h: number, ch: 1 | 4, data: Uint8Array) {
  const raw = Buffer.alloc((w * ch + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w * ch + 1)] = 0; Buffer.from(data.buffer, data.byteOffset + y * w * ch, w * ch).copy(raw, y * (w * ch + 1) + 1); }
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([l, b, c]); };
  const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = ch === 4 ? 6 : 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const pics: { key: string; turn: number; p: Pic }[] = [];
for (const o of OBJECTS) {
  try { const ms = propMeshes(scene, mats, o.id), ts = tris(ms); for (let t = 0; t < 4; t++) pics.push({ key: o.id, turn: t, p: draw(ts, o.w / 2, o.d / 2, t) }); for (const m of ms) m.dispose(); } catch (e) { console.log('missing', o.id, String(e).slice(0, 120)); }
}
// the same things with somebody using them: a door shut, a curtain drawn, a laptop open
for (const id of ['toilet', 'shower', 'spa_change', 'desk']) { const o = OBJECTS.find((q) => q.id === id); if (!o) continue; const ms = propMeshes(scene, mats, id, true), ts = tris(ms); for (let t = 0; t < 4; t++) pics.push({ key: id + '#busy', turn: t, p: draw(ts, o.w / 2, o.d / 2, t) }); for (const m of ms) m.dispose(); }
try {
  const cars = new CarPark(scene) as any, hue = [[0.86, 0.2, 0.16], [0.2, 0.42, 0.85], [0.95, 0.78, 0.2], [0.9, 0.9, 0.92]];
  cars.built.forEach((b: any, i: number) => { const ts = tris([b.body, b.glass, b.dark, b.rims, b.head, b.tail], hue[i]); for (let t = 0; t < 4; t++) pics.push({ key: 'car' + i, turn: t, p: draw(ts, 0, 0, t) }); });
  { const bus = doubleDecker(scene, mats), ts = tris([bus as any, ...bus.getChildMeshes(false)].filter((m) => m.getTotalVertices?.())); for (let t = 0; t < 4; t++) pics.push({ key: 'bus', turn: t, p: draw(ts, 0, 0, t) }); }
} catch (e) { console.log('no cars', e); }
for (const [k, tint] of [['bagA', [0.95, 0.35, 0.25]], ['bagB', [0.25, 0.6, 0.95]], ['bagC', [0.98, 0.8, 0.25]]] as const) { const ts = tris([sculpted(scene, 'backpack', [...tint] as any)]); for (let t = 0; t < 4; t++) pics.push({ key: k, turn: t, p: draw(ts, 0, 0, t) }); }

// what stands about against the walls, and the band's equipment
for (const [k, r] of [['radiator', 0.3], ['extinguisher', 0.3], ['pots', 0.4], ['stools', 0.4]] as const) { const pb = new PB(scene); fitting(pb, k, r); const ts = tris([pb.build(k)]); for (let t = 0; t < 4; t++) pics.push({ key: 'kit_' + k, turn: t, p: draw(ts, 0, 0, t) }); }
for (const [k, a, b] of [['drumkit', 0xd2483c, 0x2c2e33], ['amp', 0, 0x6d6a60], ['micstand', 0, 0]] as const) { const ts = tris([dyed(scene, k, a, b)]); for (let t = 0; t < 4; t++) pics.push({ key: k, turn: t, p: draw(ts, 0, 0, t) }); }

// ---------- things in the hand
await loadStars(['guitars']);
const held: Record<string, { pal: number[][]; at: number[] }> = {}, step = 0.021;
const cloud = (name: string, ts: ReturnType<typeof tris>) => {
  const seen = new Map<string, number[]>();
  for (const t of ts) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = t.p, l = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - ax, cy - ay, cz - az), Math.hypot(cx - bx, cy - by, cz - bz)), n = Math.max(1, Math.ceil(l / 0.008));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v, x = ax * w + bx * u + cx * v, y = ay * w + by * u + cy * v, z = az * w + bz * u + cz * v, k = `${Math.round(x / step)},${Math.round(y / step)},${Math.round(z / step)}`, q = seen.get(k); if (q) { for (let e = 0; e < 3; e++) q[e] += t.c[e]; q[3]++; } else seen.set(k, [...t.c, 1]); }
  }
  const pal: number[][] = [], at: number[] = [];
  for (const [k, q] of seen) { const c = poster(q[0] / q[3], q[1] / q[3], q[2] / q[3]).map((v) => Math.round(v / 24) * 24); let i = pal.findIndex((p) => p.every((v, e) => v === c[e])); if (i < 0) i = pal.push(c) - 1; at.push(...k.split(',').map(Number), i); }
  held[name] = { pal, at };
};
const lib = gear(scene); for (const k of Object.keys(lib)) if (!/^(harness|leg|hung|chalk|racked|knot|biner|device|badge|placardT|crampon|towel|backpack)/.test(k) && !k.includes('far')) cloud(k, tris([lib[k]]));
for (const a of AXES) { const m = guitar(scene, axeKey(a)); if (m) cloud(axeKey(a), tris([m])); }
// the animals, a joint at a time
const flat = (n: any) => { n.position.set(0, 0, 0); n.rotation.set(0, 0, 0); n.scaling.set(1, 1, 1); return n; }, own = (n: any) => n.getChildMeshes(true).filter((m: any) => m.getTotalVertices());
const joint = (name: string, node: any, ms = own(node)) => { let p = node; while (p) { flat(p); p = p.parent; } cloud(name, tris(ms)); };
{ const c = new Cat(scene, mats, { x: 0, z: 0 }) as any; joint('cat_tail', c.tail[1]); joint('cat_tip', c.tail[6]); joint('cat_leg', c.legs[0], [c.legs[0]]); joint('cat_body', c.body, own(c.body).filter((m: any) => !c.legs.includes(m))); joint('cat_head', c.head, own(c.head).filter((m: any) => m !== c.lids)); joint('cat_lids', c.head, [c.lids]); }
{ const b = new Bird(scene, mats, { x: 0, y: 0, z: 0 }) as any; joint('pigeon_wing', b.wings[1], [b.wings[1]]); joint('pigeon_head', b.head); joint('pigeon_body', b.root, own(b.root).filter((m: any) => !b.wings.includes(m))); }
{ const l = new Lamb(scene, mats, { x: 0, z: 0 }) as any; joint('lamb_ear', l.ears[1], [l.ears[1]]); joint('lamb_tail', l.tail, [l.tail]); joint('lamb_shin', l.legs[0].knee, [l.legs[0].knee]); joint('lamb_thigh', l.legs[0].hip, [l.legs[0].hip]); joint('lamb_head', l.head, own(l.head).filter((m: any) => !l.ears.includes(m))); joint('lamb_body', l.body, own(l.body).filter((m: any) => m !== l.tail && !l.legs.some((q: any) => q.hip === m))); }
{ const p = new Penguin(scene, mats, new TransformNode('ice', scene), 4, 3) as any; joint('penguin_wing', p.wings[1], [p.wings[1]]); joint('penguin_foot', p.feet[1], [p.feet[1]]); joint('penguin_body', p.body, own(p.body).filter((m: any) => !p.wings.includes(m))); }
writeFileSync('src/retro/held.json', JSON.stringify(held));
console.log(Object.entries(held).map(([k, v]) => `${k} ${v.at.length / 4}`).join(', '));

const W = 1024, meta: Record<string, number[][]> = {}; let x = 0, y = 0, row = 0; const order = [...pics].sort((a, b) => b.p.h - a.p.h), at = new Map<Pic, [number, number]>();
for (const { p } of order) { if (x + p.w > W) { x = 0; y += row; row = 0; } at.set(p, [x, y]); x += p.w; row = Math.max(row, p.h); }
const H = y + row, C = new Uint8Array(W * H * 4), D = new Uint8Array(W * H);
for (const { key, turn, p } of pics) { const [X, Y] = at.get(p)!; (meta[key] ??= [])[turn] = [X, Y, p.w, p.h, p.ax, p.ay]; for (let j = 0; j < p.h; j++) { C.set(p.c.subarray(j * p.w * 4, (j + 1) * p.w * 4), ((Y + j) * W + X) * 4); D.set(p.d.subarray(j * p.w, (j + 1) * p.w), (Y + j) * W + X); } }
writeFileSync('src/retro/sprites.png', png(W, H, 4, C)); writeFileSync('src/retro/sprites-depth.png', png(W, H, 1, D)); writeFileSync('src/retro/sprites.json', JSON.stringify(meta));
console.log(`${pics.length} pictures, ${W}×${H}`);

// ---------- the pictures on the build shelf: the same items, drawn to fit a tile
{
  const { ATLAS } = await import('../src/ui/fresh/atlas'), { ICONS, draw: icon } = await import('./pixelicons.mjs') as any, A = ATLAS.objects, CELL = 64, OW = A.cols * CELL, OH = A.rows * CELL, out = new Uint8Array(OW * OH * 4), none: string[] = [];
  A.ids.forEach((id, n) => {
    const o = OBJECTS.find((q) => q.id === id); let ts: ReturnType<typeof tris> | null = null;
    try {
      if (o) ts = tris(propMeshes(scene, mats, id)); else if (id === 'pots' || id === 'stools') { const pb = new PB(scene); fitting(pb, id, 0.4); ts = tris([pb.build(id)]); }
      else if (id === 'gym_cat') { const c = new Cat(scene, mats, { x: 0, z: 0 }) as any; ts = tris((c.root as TransformNode).getChildMeshes(false).filter((m) => m.getTotalVertices() && m !== c.lids)); }
    } catch { /* drawn as an icon below */ }
    let p: Pic | null = null; if (ts?.length) { const c = o ? [o.w / 2, o.d / 2] : [0, 0]; [HX, HY, VY] = [24, 12, 29.4]; const q = draw(ts, c[0], c[1], 2), k = 60 / Math.max(q.w - 4, q.h - 4); [HX, HY, VY] = [24 * k, 12 * k, 29.4 * k]; p = draw(ts, c[0], c[1], 2); }
    const X = (n % A.cols) * CELL, Y = Math.floor(n / A.cols) * CELL;
    if (p) { const ox = Math.floor((CELL - p.w) / 2), oy = Math.floor((CELL - p.h) / 2); for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) { const a = x + ox, b = y + oy, k = y * p.w + x; if (a < 0 || b < 0 || a >= CELL || b >= CELL || !p.c[4 * k + 3]) continue; out.set(p.c.subarray(4 * k, 4 * k + 4), 4 * ((Y + b) * OW + X + a)); } }
    else { none.push(id); const c = icon(ICONS[({ mirrorball: 'ball', hold_crates: 'holds', old_boulder: 'wall' } as Record<string, string>)[id] ?? 'star']); c.forEach((v: number[] | null, i: number) => { if (v) for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) out.set([...v, 255], 4 * ((Y + 8 + Math.floor(i / 24) * 2 + b) * OW + X + 8 + (i % 24) * 2 + a)); }); }
  });
  writeFileSync('public/ui/px-objects.png', png(OW, OH, 4, out)); console.log('drawn as icons:', none.join(', '));
  const I = ATLAS.icons, IW = I.cols * 24, IH = I.rows * 24, io = new Uint8Array(IW * IH * 4); I.ids.forEach((id, n) => { if (!ICONS[id]) throw new Error('no pixel icon for ' + id); icon(ICONS[id]).forEach((v: number[] | null, i: number) => { if (v) io.set([...v, 255], 4 * ((Math.floor(n / I.cols) * 24 + Math.floor(i / 24)) * IW + (n % I.cols) * 24 + (i % 24))); }); });
  writeFileSync('public/ui/px-icons.png', png(IW, IH, 4, io));
}
