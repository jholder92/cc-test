// Settles furniture into the big gaps of a starting layout, so a gym with room to grow
// still looks lived in. Everything placed is an ordinary object: it can be used, moved or sold.
import type { GameState } from './types';
import { OBJ_BY_ID } from '../content/objects';
import { localToWorldXZ } from '../climbing/wallGeometry';
import { buildOccupancy, canPlaceObject, entranceCells, isOwned, objPlacement } from './layout';
import { newObject } from './create';

interface Island { w: number; d: number; social?: boolean; objs: [string, number, number, number][] }
const ISLANDS: Island[] = [
  { w: 6, d: 4, social: true, objs: [['sofa', 0, 0, 0], ['lamp', 3, 0, 0], ['foosball', 4, 0, 0], ['beanbags', 0, 2, 0], ['tree', 5, 3, 0]] },
  { w: 3, d: 3, objs: [['sofa', 0, 0, 2], ['planter', 0, 1, 0], ['sofa', 0, 2, 0]] },
  { w: 5, d: 3, objs: [['tree', 0, 0, 0], ['planter', 1, 0, 0], ['tree', 4, 0, 0], ['stretch_mat', 0, 1, 0], ['stretch_mat', 3, 1, 0]] },
  { w: 5, d: 4, social: true, objs: [['table', 0, 0, 0], ['table', 3, 0, 0], ['planter', 0, 3, 0], ['lamp', 3, 3, 0], ['tree', 4, 3, 0]] },
  { w: 4, d: 3, objs: [['bench', 0, 0, 2], ['bench', 2, 0, 2], ['planter', 0, 1, 0], ['tree', 3, 1, 0], ['bench', 0, 2, 0], ['bench', 2, 2, 0]] },
];

export function furnish(st: GameState, wear = 0, most = 5) {
  const W = st.lot.w, H = st.lot.h, AISLE = 2;
  for (let k = 0, tries = 0; k < most && tries < ISLANDS.length * 2; tries++) {
    const is = ISLANDS[tries % ISLANDS.length], occ = buildOccupancy(st), busy = new Uint8Array(W * H);
    const mark = (x: number, z: number, r: number) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const cx = Math.floor(x) + a, cz = Math.floor(z) + b; if (cx >= 0 && cz >= 0 && cx < W && cz < H) busy[cz * W + cx] = 1; } };
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) if (occ[z * W + x] || !isOwned(st, x, z) || st.zones[z * W + x] !== 'none') busy[z * W + x] = 1;
    for (const o of st.objects) { const d = OBJ_BY_ID[o.type]; for (const s of d.spots) { const p = localToWorldXZ(objPlacement(o, d), s.x, s.z); mark(p.x, p.z, 0); } }
    for (const p of st.partitions) mark(p.x, p.z, p.door ? 1 : 0);
    for (const e of entranceCells(st)) mark(e.x, e.z, 3);
    // distance from every cell to the nearest busy one, then the roomiest fit
    const dist = new Int32Array(W * H).fill(99), q: number[] = [];
    for (let i = 0; i < busy.length; i++) if (busy[i]) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, z = (i / W) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const nx = x + a, nz = z + b; if (nx < 0 || nz < 0 || nx >= W || nz >= H) continue; const j = nz * W + nx; if (dist[j] > dist[i] + 1) { dist[j] = dist[i] + 1; q.push(j); } } }
    let best: { x: number; z: number; s: number } | null = null;
    for (let z = 0; z + is.d <= H; z++) for (let x = 0; x + is.w <= W; x++) {
      let lo = 99; for (let b = 0; b < is.d && lo > AISLE; b++) for (let a = 0; a < is.w; a++) lo = Math.min(lo, dist[(z + b) * W + x + a]);
      if (lo > AISLE && (!best || lo > best.s)) best = { x, z, s: lo };
    }
    if (!best) continue;
    k++;
    if (is.social) for (let b = 0; b < is.d; b++) for (let a = 0; a < is.w; a++) st.zones[(best.z + b) * W + best.x + a] = 'social';
    for (const [t, x, z, r] of is.objs) if (canPlaceObject(st, t, best.x + x, best.z + z, r).ok) st.objects.push(newObject(st, t, best.x + x, best.z + z, r, wear));
  }
}
