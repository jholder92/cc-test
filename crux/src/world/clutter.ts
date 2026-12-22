// Small kit drawn from its back edge: the fittings a building comes with, and the loose
// things you can buy (crash pads, crates of holds, bikes, a setting trolley, stools, pots).
import type { Prop } from '../sim/dressing';
import type { PB, C } from './props';

const WOOD: C = [0.8, 0.62, 0.42], WOOD_D: C = [0.62, 0.45, 0.31], OAK: C = [0.55, 0.4, 0.28], STEEL: C = [0.29, 0.32, 0.36], STEEL_L: C = [0.62, 0.64, 0.67], WHITE: C = [0.92, 0.92, 0.9], BLACK: C = [0.07, 0.07, 0.08];
const CLAY: C = [0.74, 0.45, 0.32], TEAL: C = [0.17, 0.44, 0.45], NAVY: C = [0.2, 0.27, 0.38], ORANGE: C = [0.88, 0.45, 0.24], CREAM: C = [0.92, 0.87, 0.76], MOSS: C = [0.38, 0.48, 0.34], GOLD: C = [0.88, 0.68, 0.32];
export type Kit = 'pads' | 'crates' | 'bikes' | 'trolley' | 'stools' | 'pots';

export function fitting(pb: PB, kind: Prop | Kit, r: number) {
  const pick = (l: C[], k = 0) => l[Math.floor(r * 97 + k) % l.length];
  switch (kind) {
    case 'pads': // folded crash pads leaning on each other
      for (let i = 0; i < 4; i++) { const x = -0.72 + i * 0.36, c = pick([NAVY, CLAY, MOSS, TEAL, [0.34, 0.36, 0.4]], i * 2), h = 1.12 - (i % 3) * 0.09; pb.box(x, 0.015, 0.03, x + 0.15, h, 0.46, c); pb.box(x + 0.16, 0.015, 0.05, x + 0.31, h - 0.02, 0.44, [c[0] * 0.82, c[1] * 0.82, c[2] * 0.82]); for (const y of [0.32, 0.78]) pb.box(x - 0.004, y, 0.46, x + 0.314, y + 0.045, 0.47, BLACK); pb.box(x + 0.05, h * 0.52, 0.47, x + 0.25, h * 0.52 + 0.1, 0.476, CREAM); }
      break;
    case 'crates': // timber crates of holds
      for (const [x, y, z, w] of [[-0.63, 0, 0.04, 0.6], [0.02, 0, 0.06, 0.58], [-0.38, 0.36, 0.05, 0.56]]) {
        for (let k = 0; k < 3; k++) for (const zz of [z, z + 0.4]) pb.box(x, y + 0.02 + k * 0.105, zz, x + w, y + 0.105 + k * 0.105, zz + 0.016, k % 2 ? WOOD : WOOD_D);
        for (const xx of [x, x + w - 0.016]) for (let k = 0; k < 3; k++) pb.box(xx, y + 0.02 + k * 0.105, z, xx + 0.016, y + 0.105 + k * 0.105, z + 0.41, WOOD);
        pb.box(x + 0.01, y + 0.01, z + 0.01, x + w - 0.01, y + 0.2, z + 0.4, OAK);
        for (let i = 0; i < 9; i++) pb.oval(x + 0.09 + (i % 4) * (w - 0.17) / 3, y + 0.24 + (i % 2) * 0.04, z + 0.1 + Math.floor(i / 4) * 0.11, 0.16, 0.11, 0.14, ([[0.84, 0.3, 0.22], [0.24, 0.5, 0.78], [0.93, 0.74, 0.26], [0.34, 0.62, 0.36], [0.62, 0.34, 0.68], [0.92, 0.52, 0.24]] as C[])[(i + Math.floor(r * 9)) % 6], 0.3, i);
      }
      break;
    case 'bikes': { // two bikes on a low rack
      pb.bar(-0.9, 0.9, 0.05, 0.06, 0.02, STEEL); pb.bar(-0.9, 0.9, 0.05, 0.56, 0.02, STEEL);
      for (const [z, c] of [[0.18, pick([CLAY, TEAL, MOSS])], [0.44, pick([GOLD, NAVY, CREAM], 3)]] as [number, C][]) {
        for (const x of [-0.53, 0.53]) { pb.torus(x, 0.35, z, 0.66, 0.036, BLACK); pb.torus(x, 0.35, z, 0.6, 0.014, STEEL_L); for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; pb.strut(x - Math.cos(a) * 0.3, 0.35 - Math.sin(a) * 0.3, z, x + Math.cos(a) * 0.3, 0.35 + Math.sin(a) * 0.3, z, 0.005, STEEL_L); } }
        const t = (a: number[], b: number[], w = 0.032) => pb.strut(a[0], a[1], z, b[0], b[1], z, w, c), bb = [-0.08, 0.3], seat = [-0.2, 0.86], head = [0.38, 0.82];
        t(bb, seat); t(bb, head, 0.038); t([-0.18, 0.78], head); t([-0.53, 0.35], bb, 0.022); t([-0.53, 0.35], [-0.18, 0.78], 0.02); t(head, [0.53, 0.35], 0.026); t(head, [0.36, 0.95], 0.024);
        pb.oval(-0.22, 0.9, z, 0.25, 0.06, 0.13, BLACK); pb.strut(0.37, 0.95, z - 0.19, 0.37, 0.95, z + 0.19, 0.024, BLACK); pb.cyl(-0.08, z, 0.28, 0.32, 0.05, STEEL, 12);
      }
      break;
    }
    case 'pots':
      for (const [x, k, c] of [[-0.38, 1, CLAY], [0.02, 0.72, CREAM], [0.36, 0.86, TEAL]] as [number, number, C][]) { pb.cyl(x, 0.24, 0, 0.26 * k, 0.11 * k, c, 16, 0.155 * k); pb.cyl(x, 0.24, 0.25 * k, 0.262 * k, 0.14 * k, [0.22, 0.16, 0.11], 14); for (let i = 0; i < 11; i++) pb.leaf(x, 0.24 * k, 0.24, i * 2.4 + r * 6, 0.95 - i * 0.06, (0.36 + i * 0.022) * k, 0.055, i % 3 ? [0.3, 0.52, 0.24] : [0.44, 0.64, 0.32]); }
      break;
    case 'radiator':
      for (let i = 0; i < 15; i++) { pb.box(-0.72 + i * 0.097, 0.13, 0.05, -0.655 + i * 0.097, 0.72, 0.15, CREAM); } pb.box(-0.73, 0.6, 0.08, 0.73, 0.64, 0.12, CREAM); pb.box(-0.73, 0.2, 0.08, 0.73, 0.24, 0.12, CREAM); for (const x of [-0.6, 0.56]) pb.box(x, 0, 0.07, x + 0.05, 0.14, 0.13, CREAM); pb.cyl(-0.78, 0.1, 0, 0.24, 0.014, [0.72, 0.5, 0.36], 8); pb.cyl(-0.78, 0.1, 0.22, 0.29, 0.028, WHITE, 10);
      break;
    case 'trolley': // setters' trolley
      for (const x of [-0.5, 0.47]) for (const z of [0.05, 0.47]) { pb.box(x, 0.1, z, x + 0.03, 0.9, z + 0.03, STEEL); pb.sphere(x + 0.015, 0.05, z + 0.015, 0.05, BLACK); }
      for (const y of [0.22, 0.56, 0.86]) { pb.box(-0.5, y, 0.05, 0.5, y + 0.025, 0.5, ORANGE); pb.box(-0.5, y, 0.49, 0.5, y + 0.07, 0.505, ORANGE); }
      for (let i = 0; i < 9; i++) pb.oval(-0.38 + (i % 5) * 0.18, 0.64 - (i > 4 ? 0.34 : 0), 0.18 + (i % 2) * 0.16, 0.16, 0.11, 0.14, ([[0.84, 0.3, 0.22], [0.24, 0.5, 0.78], [0.93, 0.74, 0.26], [0.34, 0.62, 0.36]] as C[])[i % 4], 0.2, i);
      pb.box(-0.4, 0.885, 0.14, -0.18, 1.0, 0.3, STEEL); pb.cyl(0.05, 0.26, 0.885, 1.02, 0.05, WHITE, 12); pb.box(0.2, 0.885, 0.14, 0.42, 0.93, 0.38, [0.2, 0.42, 0.56]);
      break;
    case 'stools':
      for (const [x, h, c] of [[-0.38, 0.62, WOOD], [0.0, 0.46, CLAY], [0.38, 0.62, WOOD]] as [number, number, C][]) { pb.cyl(x, 0.23, h - 0.04, h, 0.16, c, 18); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) pb.strut(x + a * 0.13, 0, 0.23 + b * 0.13, x + a * 0.09, h - 0.03, 0.23 + b * 0.09, 0.024, OAK); }
      break;
    case 'extinguisher':
      pb.cyl(-0.1, 0.13, 0.05, 0.5, 0.075, [0.76, 0.17, 0.13], 14); pb.sphere(-0.1, 0.5, 0.13, 0.074, [0.76, 0.17, 0.13]); pb.box(-0.14, 0.56, 0.1, -0.04, 0.62, 0.16, BLACK); pb.cyl(0.13, 0.13, 0.05, 0.46, 0.06, [0.76, 0.17, 0.13], 14); pb.box(0.1, 0.5, 0.1, 0.18, 0.55, 0.16, BLACK); pb.box(-0.24, 0, 0.03, 0.24, 0.05, 0.24, STEEL);
      break;
  }
}
