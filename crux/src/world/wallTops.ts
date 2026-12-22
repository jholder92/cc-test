// What lives on top of a climbing wall. From a manager's-eye view the top deck is half of what you see,
// so it gets a nosing, joints where the sheets meet, and the bits a setting team always leaves up there.
import type { Mesh, Scene } from '@babylonjs/core';
import { PB } from './props';
import type { WallFrame } from '../climbing/wallFrame';
import { wallLocalToWorld } from '../climbing/wallFrame';
import { surfaceLocal } from '../climbing/wallGeometry';
import { RNG, V3 } from '../util/math';

type C = [number, number, number];
const DARK: C = [0.2, 0.21, 0.23], ALU: C = [0.68, 0.7, 0.73], OAK: C = [0.72, 0.54, 0.34], LIP: C = [0.42, 0.27, 0.15];
const HUES: C[] = [[0.86, 0.26, 0.2], [0.95, 0.7, 0.18], [0.16, 0.5, 0.75], [0.26, 0.62, 0.34], [0.86, 0.36, 0.6], [0.93, 0.5, 0.16], [0.44, 0.3, 0.66], [0.13, 0.55, 0.53]];
const LOOSE = ['jug', 'bean', 'sloper', 'pinch', 'pocket', 'edge'] as const, BIG = ['volume', 'volume_wedge', 'volume_dome'] as const;

/** `back` is how far behind the wall line the structure goes. */
export function dressTop(scene: Scene, f: WallFrame, id: number, back: number): Mesh | null {
  const W = f.pl.w, pb = new PB(scene), rng = new RNG(id * 7919 + 13), q = new V3();
  const lip = (u: number) => { surfaceLocal(f.shape, Math.max(0, Math.min(W, u)), f.length, q); return { y: q.y, z: q.z }; };
  const n = Math.max(1, Math.round(W / 1.2)), step = W / n;
  // nosing along the front edge, following whatever the face does, and one across each end
  const seg = Math.max(1, Math.round(W / 0.4));
  for (let i = 0; i < seg; i++) {
    const a = lip((W * i) / seg), b = lip((W * (i + 1)) / seg), z = Math.min(a.z, b.z), y = Math.min(a.y, b.y);
    if (Math.abs(a.z - b.z) < 0.06 && Math.abs(a.y - b.y) < 0.03) pb.box((W * i) / seg - 0.004, y - 0.012, z - 0.095, (W * (i + 1)) / seg + 0.004, y + 0.022, z - 0.018, LIP);
  }
  // sheet joints, with a row of screws either side
  for (let i = 1; i < n; i++) {
    const u = i * step, e = lip(u), d = e.z - back; if (d < 0.35) continue;
    pb.box(u - 0.004, e.y, back + 0.05, u + 0.004, e.y + 0.0025, e.z - 0.1, DARK);
    for (let z = back + 0.14; z < e.z - 0.14; z += 0.34) for (const s of [-1, 1]) pb.box(u + s * 0.035 - 0.006, e.y, z - 0.006, u + s * 0.035 + 0.006, e.y + 0.003, z + 0.006, DARK);
  }
  // somewhere to put things: one or two groups, well back from the edge people grab
  const used: [number, number][] = [];
  const spot = (w: number, d: number) => {
    for (let k = 0; k < 14; k++) {
      const u = rng.range(w / 2 + 0.15, W - w / 2 - 0.15), a = lip(u - w / 2), b = lip(u + w / 2), c = lip(u), room = Math.min(a.z, b.z, c.z) - 0.42 - back - 0.08;
      if (W < w + 0.4 || room < d || Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y) > 0.02 || used.some(([x, r]) => Math.abs(x - u) < r + w / 2 + 0.12)) continue;
      used.push([u, w / 2]); return { x: u, y: c.y, z: back + 0.1 + d / 2 + rng.range(0, Math.max(0, room - d)) };
    }
    return null;
  };
  const crate = () => {
    const s = spot(0.74, 0.5); if (!s) return; const { x, y, z } = s, c = rng.pick(HUES);
    for (const k of [-1, 1]) { for (const h of [0.03, 0.16]) { pb.box(x - 0.36, y + h, z + k * 0.23 - 0.01, x + 0.36, y + h + 0.1, z + k * 0.23 + 0.01, OAK); pb.box(x + k * 0.35 - 0.01, y + h, z - 0.23, x + k * 0.35 + 0.01, y + h + 0.1, z + 0.23, OAK); } }
    pb.box(x - 0.35, y + 0.01, z - 0.22, x + 0.35, y + 0.04, z + 0.22, OAK);
    for (let i = 0; i < 9; i++) pb.model(rng.pick(LOOSE), x - 0.22 + (i % 3) * 0.22 + rng.range(-0.03, 0.03), y + 0.1 + (i > 5 ? 0.09 : 0) + rng.range(0, 0.05), z - 0.12 + Math.floor((i % 6) / 3) * 0.22, { pitch: -Math.PI / 2 + rng.range(-0.4, 0.4), yaw: rng.range(0, 6), tint: i % 4 ? c : rng.pick(HUES), k: 0.85 });
  };
  const tubs = () => {
    const s = spot(0.8, 0.36); if (!s) return;
    for (const k of [-1, 1]) {
      const x = s.x + k * 0.2, z = s.z + k * 0.03, c = rng.pick(HUES);
      pb.cyl(x, z, s.y, s.y + 0.27, 0.13, [0.9, 0.9, 0.87], 20, 0.16); pb.cyl(x, z, s.y + 0.26, s.y + 0.28, 0.168, [0.82, 0.82, 0.8], 20);
      for (let i = 0; i < 5; i++) { const a = i * 1.26; pb.model(rng.pick(LOOSE), x + Math.cos(a) * 0.07 * (i ? 1 : 0), s.y + 0.27 + (i ? 0 : 0.05), z + Math.sin(a) * 0.07 * (i ? 1 : 0), { pitch: -Math.PI / 2 + rng.range(-0.5, 0.5), yaw: a, tint: c, k: 0.62 }); }
    }
  };
  const volumes = () => {
    const s = spot(1.15, 0.6); if (!s) return; const c = rng.pick(HUES);
    pb.model(rng.pick(BIG), s.x - 0.26, s.y, s.z, { pitch: -Math.PI / 2, yaw: rng.range(-0.3, 0.3), tint: c }); pb.model(rng.pick(BIG), s.x + 0.32, s.y, s.z, { pitch: -Math.PI / 2, yaw: rng.range(-0.5, 0.5), tint: rng.pick(HUES), k: 0.8 });
  };
  const kit = () => {
    // drill case, a brush and a coil of static line
    const s = spot(0.95, 0.4); if (!s) return; const { x, y, z } = s, c = rng.pick([HUES[5], HUES[7], HUES[2]]);
    pb.box(x - 0.42, y, z - 0.15, x - 0.02, y + 0.12, z + 0.15, DARK); pb.box(x - 0.42, y + 0.055, z - 0.152, x - 0.02, y + 0.075, z + 0.152, c); pb.box(x - 0.3, y + 0.12, z - 0.02, x - 0.14, y + 0.145, z + 0.02, c);
    pb.model('rope_round', x + 0.24, y, z, { yaw: rng.range(0, 6), k: 1.05 });
  };
  const ladder = () => {
    const L = 2.3, s = spot(L + 0.1, 0.4); if (!s) return;
    for (const k of [-1, 1]) pb.box(s.x - L / 2, s.y + 0.01, s.z + k * 0.17 - 0.025, s.x + L / 2, s.y + 0.07, s.z + k * 0.17 + 0.025, ALU);
    for (let i = 0; i < 8; i++) { const x = s.x - L / 2 + 0.16 + i * 0.285; pb.box(x - 0.018, s.y + 0.025, s.z - 0.16, x + 0.018, s.y + 0.055, s.z + 0.16, ALU); }
  };
  const all = [crate, tubs, volumes, kit, ladder], from = rng.int(0, all.length - 1), many = Math.min(4, Math.max(1, Math.round(W / 2.4)));
  for (let i = 0; i < many; i++) all[(from + i) % all.length]();
  if (!pb.parts.length) return null;
  const m = pb.build('wall top'), o = wallLocalToWorld(f, 0, 0, 0, new V3()), z1 = wallLocalToWorld(f, 0, 0, 1, new V3());
  m.position.set(o.x, o.y, o.z); m.rotation.y = Math.atan2(z1.x - o.x, z1.z - o.z); m.scaling.x = -1;   // the wall's own frame runs right to left
  m.bakeCurrentTransformIntoVertices(); m.isPickable = false; m.receiveShadows = true;
  return m;
}
