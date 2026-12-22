// Describes the current gym to the light bake as coloured voxels.
import { Voxels, type Lamp, type RGB } from '../engine/gi';
import type { GameState } from '../sim/types';
import { isOwned, objWorldRect } from '../sim/layout';
import { OBJ_BY_ID, ZONE_BY_ID } from '../content/objects';
import { wallFrame, wallLocalToWorld, wallPoint } from '../climbing/wallFrame';
import { ROOF_D } from './shell';
import { room } from '../engine/bounce';

/** how much each kind of floor reflects, 0..1 */
const GLOSS: Record<string, number> = { concrete: 0.85, wood: 0.7, tile: 1, spa: 1, rubber: 0.12, carpet: 0 };
export const glossOf = (st: GameState) => (x: number, z: number) => { const q = st.zones[z * st.lot.w + x]; return isOwned(st, x, z) ? GLOSS[q === 'none' ? 'concrete' : ZONE_BY_ID[q]?.floor ?? 'concrete'] ?? 0.6 : 0; };

const PLY: RGB = [0.78, 0.6, 0.36], BRICK: RGB = [0.52, 0.43, 0.37], CONCRETE: RGB = [0.4, 0.37, 0.33], TARMAC: RGB = [0.11, 0.135, 0.16];
const WOOD: RGB = [0.46, 0.27, 0.14], VINYL: RGB = [0.055, 0.073, 0.12], WHITE: RGB = [0.8, 0.77, 0.7], PLASTER: RGB = [0.6, 0.58, 0.54];
const HEIGHT: Record<string, number> = { plant: 0.5, shop_clothes: 0.6, slackline: 0.05, slide: 0, treadwall: 2.6, spa_change: 0, spa_lounger: 0.3, send_bell: 0, cold_plunge: 0.8, toilet: 0, shower: 0, sink: 0, arcade: 0, bookshelf: 0, kiosk: 0, fountain: 0, rug: 0, yoga: 0, cowork: 0, sauna: 0, crash_pads: 0, hold_crates: 0.4, set_trolley: 0.6, bike_rack: 0, stools: 0, pots: 0, beanbags: 0.3, foosball: 0.8, tree: 0.4, lamp: 0, planter: 0.5,  stretch_mat: 0, weights: 0, pullup: 0, fingerboard: 0, pizza_counter: 1, shop_harness: 0, shop_chalk: 1.3, shop_counter: 0.6, rope_store: 0, table: 0, softplay: 0, bench: 0.4, sofa: 0.7, lockers: 1.9, shoe_rack: 1.7, shop_shelf: 1.5, vending: 1.8 };

/** shell: which outer walls stand, as '1'/'0' for +x, -x, +z, -z. */
export function voxelise(st: GameState, H: number, shell: string) {
  let x0 = st.lot.w, x1 = 0, z0 = st.lot.h, z1 = 0;
  for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (isOwned(st, x, z)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
  const M = 5;
  const v = new Voxels(x0 - M, -1, z0 - M, x1 + M, H + 4, z1 + M);
  const m = { ply: v.colour(PLY), brick: v.colour(BRICK), concrete: v.colour(CONCRETE), tarmac: v.colour(TARMAC), wood: v.colour(WOOD), vinyl: v.colour(VINYL), white: v.colour(WHITE), plaster: v.colour(PLASTER) };
  v.box(x0 - M, -1, z0 - M, x1 + M, 0, z1 + M, m.tarmac);
  const lit = [shell[0] === '1', shell[1] === '1', shell[2] === '1', shell[3] === '1'];
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    if (!isOwned(st, x, z)) continue;
    const zone = st.zones[z * st.lot.w + x];
    const floor = zone === 'none' ? 'concrete' : ZONE_BY_ID[zone]?.floor;
    v.box(x, -1, z, x + 1, 0, z + 1, floor === 'wood' ? m.wood : m.concrete);
    // shell and its strip of roof
    for (const [i, dx, dz] of [[0, 1, 0], [1, -1, 0], [2, 0, 1], [3, 0, -1]]) {
      if (!lit[i] || isOwned(st, x + dx, z + dz)) continue;
      const wx = dx > 0 ? x + 1 : dx < 0 ? x - 0.5 : x, wz = dz > 0 ? z + 1 : dz < 0 ? z - 0.5 : z;
      v.box(wx, 0, wz, wx + (dx ? 0.5 : 1), H, wz + (dz ? 0.5 : 1), m.brick);
      const along = dx ? z - z0 : x - x0;
      for (let d = 0; d < ROOF_D; d += 0.5) {
        if (d > 1 && d < 4 && along % 5 > 0) continue; // skylights
        const px = dx ? (dx > 0 ? x + 1 - d - 0.5 : x + d) : x, pz = dz ? (dz > 0 ? z + 1 - d - 0.5 : z + d) : z;
        v.box(px, H + 0.5 * d, pz, px + (dx ? 0.5 : 1), H + 0.5 * d + 0.5, pz + (dz ? 0.5 : 1), m.white);
      }
    }
  }
  // washrooms are lit from inside, and their cubicles sit too close to the walls to share a voxel
  const wet = (x: number, z: number) => st.zones[z * st.lot.w + x] === 'toilets' || st.zones[z * st.lot.w + x] === 'spa';
  for (const p of st.partitions) if (!p.door && !wet(p.x, p.z) && !wet(p.dir ? p.x - 1 : p.x, p.dir ? p.z : p.z - 1)) v.box(p.x, 0, p.z, p.x + (p.dir === 0 ? 1 : 0.4), 2.7, p.z + (p.dir === 0 ? 0.4 : 1), m.plaster);
  for (const w of st.walls) {
    const f = wallFrame(w);
    const a = wallLocalToWorld(f, 0, 0, 0), b = wallLocalToWorld(f, w.width, 0, f.pl.d - f.baseZ);
    if (f.matH > 0.1) v.box(Math.min(a.x, b.x), -0.5, Math.min(a.z, b.z), Math.max(a.x, b.x), 0, Math.max(a.z, b.z), m.vinyl);
    const back = wallLocalToWorld(f, 0, 0, -f.baseZ), dx = Math.sign(back.x - a.x), dz = Math.sign(back.z - a.z);
    for (let u = 0.1; u < w.width; u += 0.3) for (let s = 0.1; s < f.length; s += 0.3) {
      const p = wallPoint(f, u, s);
      const depth = Math.abs(dx ? back.x - p.x : back.z - p.z);
      for (let d = 0.3; d < Math.max(0.6, depth); d += 0.4) v.set(p.x + dx * d, p.y, p.z + dz * d, m.ply);
    }
  }
  for (const o of st.objects) {
    const def = OBJ_BY_ID[o.type], h = HEIGHT[o.type] ?? 1;
    if (h < 0.3) continue;
    const r = objWorldRect(o, def);
    v.box(r.x0 + 0.1, 0, r.z0 + 0.1, r.x1 - 0.1, h, r.z1 - 0.1, o.type === 'vending' || o.type === 'lockers' ? m.vinyl : m.wood);
  }
  return v;
}

/**
 * Where the gym's own lights hang: high bays over the open floor, and a row of floods
 * washing down the face of every climbing wall.
 */
export function lampsOf(st: GameState, H: number): Lamp[] {
  const out: Lamp[] = [];
  let x0 = st.lot.w, x1 = 0, z0 = st.lot.h, z1 = 0;
  for (let z = 0; z < st.lot.h; z++) for (let x = 0; x < st.lot.w; x++) if (isOwned(st, x, z)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1); }
  const y = Math.min(H - 0.9, 5.4), step = (a: number, b: number) => Math.max(1, Math.round((b - a) / 5));
  const nx = step(x0, x1), nz = step(z0, z1);
  room.count = [nx, nz]; room.lampY = y; room.box = [x0, z0, x1, z1]; room.grid = [x0 + (0.5 * (x1 - x0)) / nx, z0 + (0.5 * (z1 - z0)) / nz, (x1 - x0) / nx, (z1 - z0) / nz];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + ((i + 0.5) * (x1 - x0)) / nx, z = z0 + ((j + 0.5) * (z1 - z0)) / nz;
    if (isOwned(st, Math.floor(x), Math.floor(z))) out.push({ x, y, z, power: 15, tight: 0.56 });
  }
  for (const w of st.walls) {
    const f = wallFrame(w), n = Math.max(1, Math.round(w.width / 3)), out0 = Math.max(0.6, f.maxZ) + 1.7;
    for (let i = 0; i < n; i++) { const p = wallLocalToWorld(f, ((i + 0.5) * w.width) / n, f.height + 0.9, out0); out.push({ x: p.x, y: Math.min(H - 0.3, p.y), z: p.z, power: 9 + f.height * 0.9 }); }
  }
  // a low warm light over every counter and table, so after dark the eye goes to where people gather
  const cosy: Record<string, number> = { desk: 3.4, kiosk: 2.6, cafe_counter: 4, pizza_counter: 4, shop_counter: 3.2, table: 2.6, sofa: 2.8, beanbags: 2.6, cowork: 2.6, bookshelf: 2.2, lamp: 4.5, sauna: 3.6, spa_lounger: 3, cold_plunge: 1.6, spa_change: 2.4 };
  for (const o of st.objects) {
    const p = cosy[o.type]; if (!p) continue;
    const def = OBJ_BY_ID[o.type]; if (!def) continue;
    const r = objWorldRect(o, def); out.push({ x: (r.x0 + r.x1) / 2, y: 2.5, z: (r.z0 + r.z1) / 2, power: p, tight: 0.25 });
  }
  return out;
}
