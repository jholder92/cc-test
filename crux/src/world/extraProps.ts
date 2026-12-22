// Models, and moving parts, for the things in sim/extras.
import { DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3, type AbstractMesh, type Scene, type ShadowGenerator } from '@babylonjs/core';
import { Color3 } from '@babylonjs/core';
import type { MatLib } from '../engine/materials';
import type { PB } from './props';
import { SLIDE, TREAD, slideY } from '../content/extras';
import { hash2 } from '../util/math';

type C = [number, number, number];
const OAK: C = [0.8, 0.64, 0.46], OAK_D: C = [0.6, 0.45, 0.31], DARK: C = [0.17, 0.19, 0.22], STEEL: C = [0.44, 0.48, 0.52], PALE: C = [0.95, 0.93, 0.88], TEAL: C = [0.12, 0.42, 0.45], ORANGE: C = [0.89, 0.42, 0.2], GOLD: C = [0.93, 0.7, 0.24], CREAM: C = [0.94, 0.88, 0.76], BRASS: C = [0.82, 0.62, 0.26];
const HUES: C[] = [ORANGE, GOLD, TEAL, [0.79, 0.27, 0.22], [0.36, 0.53, 0.72], [0.55, 0.42, 0.68]];

/** Adds the geometry for one of these objects; false if it isn't one of them. */
export function extraModel(pb: PB, id: string): boolean {
  switch (id) {
    case 'slackline': {
      for (const x of [0.32, 5.68]) {
        const d = x < 3 ? -1 : 1;
        for (const z of [0.72, 1.28]) pb.strut(x + d * 0.14, 0.03, z, x, 0.5, 1, 0.032, OAK);
        pb.bar(x - 0.03, x + 0.03, 0.45, 1, 0.075, DARK, 18); pb.box(x + d * 0.02 - 0.12, 0, 0.62, x + d * 0.02 + 0.12, 0.05, 1.38, STEEL); pb.strut(x + d * 0.26, 0.02, 1, x, 0.46, 1, 0.02, STEEL);
      }
      // webbing with a printed edge, sagging a touch in the middle
      for (let i = 0; i < 24; i++) { const a = 0.32 + (5.36 * i) / 24, b = a + 5.36 / 24, y = (x: number) => 0.485 - 0.03 * Math.sin(((x - 0.32) / 5.36) * Math.PI); const y0 = (y(a) + y(b)) / 2; pb.box(a, y0 - 0.008, 0.965, b + 0.004, y0, 1.035, ORANGE); if (i % 2) pb.box(a, y0 - 0.0075, 0.99, b, y0 + 0.001, 1.01, CREAM); }
      pb.box(0.42, 0.46, 0.94, 0.66, 0.54, 1.06, STEEL); pb.strut(0.5, 0.52, 1, 0.74, 0.62, 1, 0.014, DARK);
      for (let i = 0; i < 3; i++) pb.mat(0.62 + i * 1.6, 0.3, 0.62 + (i + 1) * 1.6 - 0.03, 1.7, 0.055, i % 2 ? [0.16, 0.34, 0.42] : TEAL);
      return true;
    }
    case 'slide': {
      const { x0, top } = SLIDE, H = top;
      for (const x of [0.06, x0 - 0.06]) for (const z of [0.42, 1.58]) pb.box(x - 0.045, 0, z - 0.045, x + 0.045, H + 0.85, z + 0.045, OAK);
      pb.box(0.02, H - 0.1, 0.38, x0, H - 0.02, 1.62, OAK_D); for (let i = 0; i < 6; i++) pb.box(0.03 + i * 0.185, H - 0.02, 0.4, 0.2 + i * 0.185, H, 1.6, OAK);
      for (const y of [H + 0.32, H + 0.8]) { pb.box(0.03, y, 0.4, x0, y + 0.05, 0.45, OAK); pb.box(0.03, y, 0.4, 0.09, y + 0.05, 1.6, OAK); }
      // striped canopy
      for (let i = 0; i < 6; i++) { const a = -0.02 + i * 0.2; pb.strut(a + 0.1, H + 1.05, 0.34, a + 0.1, H + 1.32, 1, 0.012, i % 2 ? CREAM : ORANGE); const m = pb.box(a, 0, 0, a + 0.2, 0.03, 0.74, i % 2 ? CREAM : ORANGE); m.rotation.x = -0.36; m.position.set(0, H + 1.05, 0.32); m.bakeCurrentTransformIntoVertices(); const q = pb.box(a, 0, -0.74, a + 0.2, 0.03, 0, i % 2 ? CREAM : ORANGE); q.rotation.x = 0.36; q.position.set(0, H + 1.05, 1.68); q.bakeCurrentTransformIntoVertices(); }
      for (const x of [0.06, x0 - 0.06]) for (const z of [0.42, 1.58]) pb.box(x - 0.04, H + 0.84, z - 0.04, x + 0.04, H + 1.12, z + 0.04, OAK);
      // ladder up the front
      for (const x of [x0 / 2 - 0.24, x0 / 2 + 0.24]) pb.strut(x, 0, 1.78, x, H + 0.62, 1.66, 0.028, OAK_D); for (let i = 1; i < 8; i++) { const y = i * 0.27, z = 1.78 - 0.12 * (y / (H + 0.62)); pb.bar(x0 / 2 - 0.24, x0 / 2 + 0.24, y, z, 0.018, GOLD); }
      // the chute
      const n = 30, X = (i: number) => x0 + ((SLIDE.x1 - x0) * i) / n;
      for (let i = 0; i < n; i++) { const a = X(i), b = X(i + 1); pb.strut(a, slideY(a) - 0.05, 1, b, slideY(b) - 0.05, 1, 0.045, TEAL); for (const z of [0.66, 0.8, 0.94, 1.06, 1.2, 1.34]) pb.strut(a, slideY(a) - 0.045 + (Math.abs(z - 1) > 0.3 ? 0.012 : 0), z, b, slideY(b) - 0.045 + (Math.abs(z - 1) > 0.3 ? 0.012 : 0), z, 0.074, [0.93, 0.44, 0.21]); for (const z of [0.6, 1.4]) pb.strut(a, slideY(a) + 0.1, z, b, slideY(b) + 0.1, z, 0.036, GOLD); }
      for (const x of [2.1, 3.1, 4.3]) for (const z of [0.68, 1.32]) pb.box(x - 0.035, 0, z - 0.035, x + 0.035, slideY(x) - 0.08, z + 0.035, OAK);
      pb.mat(4.1, 0.35, 5.0, 1.65, 0.05, [0.16, 0.34, 0.42]);
      return true;
    }
    case 'treadwall': {
      const H = 3.08; for (const x of [0.06, 2.78]) { pb.box(x, 0, 0.08, x + 0.16, H, 0.56, DARK); pb.box(x - 0.02, 0, 0.02, x + 0.18, 0.08, 1.5, STEEL); }
      pb.box(0.2, 0.3, 0.12, 2.8, H - 0.18, TREAD.z - 0.1, [0.3, 0.32, 0.35]);
      pb.box(0.2, 0.08, 0.1, 2.8, TREAD.y0, TREAD.z + 0.14, DARK); pb.box(0.2, TREAD.y1, 0.1, 2.8, H + 0.02, TREAD.z + 0.14, DARK); pb.box(0.24, TREAD.y1 + 0.03, TREAD.z + 0.138, 2.76, H - 0.02, TREAD.z + 0.15, ORANGE);
      pb.box(2.94, 1.2, 0.34, 2.99, 1.55, 0.66, DARK); pb.box(2.9, 1.24, 0.655, 2.98, 1.52, 0.668, [0.45, 0.85, 0.75]);
      pb.mat(0.28, TREAD.z + 0.2, 2.72, 1.92, 0.07, [0.16, 0.34, 0.42]);
      return true;
    }
    case 'cold_plunge': {
      const n = 22, R = 0.8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, m = pb.box(-R * Math.PI / n - 0.003, 0.02, -0.03, R * Math.PI / n + 0.003, 0.84, 0.03, i % 3 ? OAK : [0.72, 0.55, 0.39]); m.rotation.y = -a + Math.PI / 2; m.position.set(1 + Math.cos(a) * R, 0, 1 + Math.sin(a) * R); m.bakeCurrentTransformIntoVertices(); }
      const hoop = (y: number, r: number, w: number, c: C) => { for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, b = ((i + 1.08) / 32) * Math.PI * 2; pb.strut(1 + Math.cos(a) * r, y, 1 + Math.sin(a) * r, 1 + Math.cos(b) * r, y, 1 + Math.sin(b) * r, w, c); } };
      for (const y of [0.16, 0.66]) hoop(y, R + 0.025, 0.03, STEEL); hoop(0.85, R, 0.07, OAK_D);
      pb.cyl(1, 1, 0.05, 0.665, R - 0.03, [0.42, 0.76, 0.83], 30);
      for (let i = 0; i < 17; i++) { const a = i * 2.4, r = 0.24 + 0.45 * Math.sqrt(hash2(i, 3)); const m = pb.box(-0.05, -0.02, -0.045, 0.05, 0.045, 0.045, [0.9, 0.97, 1]); m.rotation.set(hash2(i, 1), a, hash2(i, 2) * 0.6); m.position.set(1 + Math.cos(a) * r, 0.67, 1 + Math.sin(a) * r); m.bakeCurrentTransformIntoVertices(); }
      pb.box(0.62, 0, 1.76, 1.38, 0.22, 1.98, OAK); pb.box(0.7, 0.22, 1.76, 1.3, 0.42, 1.84, OAK);
      pb.box(0.02, 0, 0.02, 0.38, 0.62, 0.36, [0.86, 0.89, 0.9]); pb.box(0.06, 0.36, 0.36, 0.34, 0.54, 0.365, [0.3, 0.75, 0.9]); pb.strut(0.2, 0.4, 0.3, 0.44, 0.3, 0.5, 0.03, DARK);
      pb.bar(1.62, 1.98, 1.1, 0.12, 0.02, STEEL); pb.box(1.6, 0, 0.1, 1.64, 1.12, 0.14, STEEL); pb.box(1.96, 0, 0.1, 2.0, 1.12, 0.14, STEEL); pb.box(1.66, 0.62, 0.1, 1.94, 1.12, 0.15, ORANGE);
      return true;
    }
    case 'taproom': {
      pb.box(0.1, 0, 0.06, 3.9, 2.5, 0.16, OAK_D); for (let j = 0; j < 7; j++) for (let i = 0; i < 18; i++) pb.box(0.14 + i * 0.207 + (j % 2) * 0.01, 1.06 + j * 0.102, 0.16, 0.34 + i * 0.207, 1.155 + j * 0.102, 0.176, (i * 3 + j * 5) % 7 ? [0.13, 0.36, 0.4] : [0.2, 0.47, 0.5]);
      pb.box(0.1, 0, 0.5, 3.9, 0.98, 1.4, OAK); for (let i = 0; i < 15; i++) pb.box(0.14 + i * 0.25, 0.08, 1.4, 0.36 + i * 0.25, 0.92, 1.425, i % 3 ? OAK : [0.74, 0.57, 0.4]); pb.box(0.02, 0.98, 0.42, 3.98, 1.05, 1.52, [0.29, 0.31, 0.33]);
      // six taps on a copper pipe, drip trays, tags
      pb.bar(0.5, 3.5, 1.5, 0.72, 0.045, [0.78, 0.46, 0.3], 16); for (const x of [0.62, 3.38]) pb.cyl(x, 0.72, 1.05, 1.5, 0.035, [0.78, 0.46, 0.3], 14);
      for (let i = 0; i < 6; i++) { const x = 0.75 + i * 0.5; pb.cyl(x, 0.84, 1.36, 1.47, 0.017, STEEL, 10); pb.strut(x, 1.5, 0.74, x, 1.47, 0.85, 0.016, STEEL); pb.box(x - 0.026, 1.53, 0.77, x + 0.026, 1.76, 0.8, HUES[i]); pb.sphere(x, 1.77, 0.785, 0.034, HUES[i]); }
      pb.box(0.55, 1.05, 0.7, 3.45, 1.07, 1.02, STEEL);
      pb.box(0.4, 1.86, 0.16, 3.6, 1.9, 0.44, OAK); for (let i = 0; i < 16; i++) pb.cyl(0.52 + i * 0.198, 0.3 + (i % 2) * 0.07, 1.9, 2.06, 0.034, [0.8, 0.88, 0.89], 10, 0.042);
      // two poured pints, a board of what's on
      for (const [x, k] of [[1.72, 0], [2.32, 1]]) { pb.cyl(x, 1.25, 1.05, 1.2, 0.034, k ? [0.55, 0.28, 0.1] : [0.93, 0.66, 0.2], 14, 0.04); pb.cyl(x, 1.25, 1.2, 1.225, 0.041, PALE, 14); }
      pb.box(0.24, 1.05, 1.1, 0.3, 1.3, 1.34, DARK);
      for (let i = 0; i < 3; i++) pb.cyl(0.42 + i * 0.44, 0.33, 0, 0.62, 0.18, STEEL, 18);
      return true;
    }
    case 'dj_booth': {
      pb.box(0.42, 0, 0.85, 2.58, 1.0, 1.62, DARK); pb.box(0.34, 1.0, 0.76, 2.66, 1.05, 1.68, OAK);
      for (const x of [0.86, 2.14]) { pb.box(x - 0.27, 1.05, 0.88, x + 0.27, 1.12, 1.42, [0.24, 0.26, 0.29]); pb.cyl(x - 0.03, 1.15, 1.12, 1.135, 0.2, STEEL, 30); pb.strut(x + 0.21, 1.17, 1.32, x + 0.06, 1.16, 1.13, 0.01, PALE); pb.cyl(x + 0.21, 1.34, 1.12, 1.17, 0.025, STEEL, 12); }
      pb.box(1.24, 1.05, 0.9, 1.76, 1.14, 1.4, [0.3, 0.33, 0.37]); for (let i = 0; i < 4; i++) { pb.box(1.3 + i * 0.12, 1.14, 0.94, 1.315 + i * 0.12, 1.143, 1.14, DARK); pb.box(1.285 + i * 0.12, 1.14, 0.98 + ((i * 3) % 4) * 0.04, 1.33 + i * 0.12, 1.16, 1.01 + ((i * 3) % 4) * 0.04, PALE); for (let j = 0; j < 2; j++) pb.cyl(1.307 + i * 0.12, 1.22 + j * 0.09, 1.14, 1.165, 0.018, HUES[(i + j) % 6], 10); }
      for (const x of [0.02, 2.62]) { pb.box(x, 0, 0.95, x + 0.36, 1.55, 1.4, [0.14, 0.15, 0.17]); for (const [y, r] of [[0.42, 0.155], [0.86, 0.155], [1.26, 0.075]]) { pb.spin(x + 0.18, y, 1.405, r, 0.02, [0.3, 0.32, 0.35], 24); pb.spin(x + 0.18, y, 1.417, r * 0.45, 0.02, ORANGE, 16); } }
      pb.box(0.5, 0, 0.1, 1.5, 0.34, 0.42, OAK_D); for (let i = 0; i < 30; i++) pb.box(0.54 + i * 0.031, 0.06, 0.13, 0.556 + i * 0.031, 0.36, 0.4, HUES[(i * 5) % 6]);
      return true;
    }
    case 'send_bell': {
      pb.cyl(0.3, 0.42, 0, 0.06, 0.24, STEEL, 24); pb.box(0.25, 0.05, 0.37, 0.35, 2.3, 0.47, OAK); pb.strut(0.3, 2.22, 0.42, 0.78, 2.22, 0.42, 0.045, OAK); pb.strut(0.3, 1.88, 0.42, 0.58, 2.2, 0.42, 0.028, OAK_D);
      pb.box(0.12, 1.28, 0.475, 0.48, 1.6, 0.5, TEAL); return true;
    }
    case 'resole': {
      pb.box(0.06, 0.78, 0.12, 1.94, 0.85, 0.82, OAK); for (const x of [0.12, 1.8]) for (const z of [0.18, 0.7]) pb.box(x, 0, z, x + 0.07, 0.78, z + 0.07, OAK_D); pb.box(0.12, 0.24, 0.2, 1.86, 0.28, 0.76, OAK_D);
      pb.box(0.06, 0.85, 0.08, 1.94, 1.86, 0.13, OAK_D); for (let j = 0; j < 2; j++) pb.box(0.1, 1.14 + j * 0.34, 0.13, 1.9, 1.17 + j * 0.34, 0.33, OAK);
      const shoe = (x: number, y: number, z: number, c: C, f = 1) => { pb.box(x - 0.042, y, z - 0.11 * f, x + 0.042, y + 0.02, z + 0.11 * f, DARK); pb.pillow(x - 0.04, y + 0.012, z - 0.1, x + 0.04, y + 0.075, z + 0.1, c, 0.6); pb.pillow(x - 0.037, y + 0.03, z - 0.105 * f - 0.005, x + 0.037, y + 0.12, z - 0.02 * f + 0.005, c, 0.6); };
      for (let j = 0; j < 2; j++) for (let i = 0; i < 7; i++) if ((i * 3 + j) % 5) for (const d of [-0.048, 0.048]) shoe(0.24 + i * 0.25 + d, 1.17 + j * 0.34, 0.225, HUES[(i + j * 2) % 6]);
      // the last with a shoe upside down on it, a hammer, a pot of glue, a wheel of rubber
      pb.cyl(1.02, 0.5, 0.85, 1.08, 0.028, STEEL, 10); pb.box(0.92, 0.85, 0.4, 1.12, 0.87, 0.6, STEEL); shoe(1.02, 1.07, 0.5, ORANGE); pb.strut(0.52, 0.875, 0.42, 0.74, 0.875, 0.6, 0.014, OAK); pb.box(0.7, 0.855, 0.54, 0.8, 0.9, 0.66, STEEL);
      pb.cyl(1.4, 0.38, 0.85, 0.95, 0.05, GOLD, 14); pb.cyl(1.68, 0.5, 0.85, 0.99, 0.13, DARK, 24); pb.cyl(1.68, 0.5, 0.99, 0.995, 0.05, OAK, 14); pb.box(0.2, 0.28, 0.24, 0.8, 0.52, 0.7, TEAL); pb.box(0.95, 0.28, 0.24, 1.55, 0.46, 0.7, CREAM);
      return true;
    }
    case 'podcast': {
      const H = 2.3; pb.box(0.04, 0, 0.04, 2.96, 0.05, 1.96, [0.32, 0.35, 0.4]); pb.box(0.04, 0.05, 0.04, 2.96, H, 0.11, [0.22, 0.27, 0.34]); for (const x of [0.04, 2.89]) pb.box(x, 0.05, 0.11, x + 0.07, H, 1.3, [0.22, 0.27, 0.34]);
      for (const x of [0.04, 2.88]) pb.box(x, 0.05, 1.86, x + 0.08, H, 1.94, OAK); pb.box(0.04, H, 0.04, 2.96, H + 0.12, 1.96, OAK);
      // foam wedges on the back wall
      for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) { const c: C = (i + j) % 2 ? [0.86, 0.45, 0.25] : [0.27, 0.33, 0.41], x = 0.2 + i * 0.29, y = 0.62 + j * 0.3; pb.box(x, y, 0.11, x + 0.27, y + 0.28, 0.15, c); for (let k = 0; k < 3; k++) (i + j) % 2 ? pb.box(x + 0.02 + k * 0.085, y + 0.015, 0.15, x + 0.06 + k * 0.085, y + 0.265, 0.185, c) : pb.box(x + 0.015, y + 0.02 + k * 0.088, 0.15, x + 0.255, y + 0.06 + k * 0.088, 0.185, c); }
      pb.cyl(1.5, 1, 0.05, 0.7, 0.05, STEEL, 14); pb.cyl(1.5, 1, 0.7, 0.745, 0.42, OAK, 32);
      for (const d of [-1, 1]) {
        const x = 1.5 + d * 0.72, seat = d < 0 ? 0.55 : 2.45; pb.cyl(seat, 1, 0.05, 0.4, 0.04, STEEL, 10); pb.pillow(seat - 0.25, 0.36, 0.76, seat + 0.25, 0.5, 1.24, d < 0 ? TEAL : GOLD, 0.35); pb.pillow(d < 0 ? seat - 0.3 : seat + 0.18, 0.46, 0.78, d < 0 ? seat - 0.18 : seat + 0.3, 0.92, 1.22, d < 0 ? TEAL : GOLD, 0.35);
        pb.strut(1.5 + d * 0.3, 0.745, 1.18, 1.5 + d * 0.34, 1.12, 1.16, 0.012, DARK); pb.strut(1.5 + d * 0.34, 1.12, 1.16, x - d * 0.24, 1.16, 1.02, 0.012, DARK); pb.sphere(x - d * 0.22, 1.16, 1.0, 0.052, DARK, 1.25); pb.torus(x - d * 0.22, 1.13, 1.0, 0.1, 0.01, STEEL);
      }
      pb.box(1.38, 0.745, 0.86, 1.62, 0.79, 1.02, DARK); pb.cyl(1.36, 1.2, 0.745, 0.84, 0.036, ORANGE, 12);
      return true;
    }
  }
  return false;
}

export interface Moving { step(dt: number, busy: boolean): void }
/** Parts that move on their own: the belt, the bell, the records. */
export function extraParts(scene: Scene, mats: MatLib, type: string, parent: AbstractMesh, shadow?: ShadowGenerator): Moving | null {
  const node = new TransformNode('moving', scene); node.parent = parent;
  const put = (m: Mesh, mat: string) => { m.material = mats.get(mat); m.parent = node; m.isPickable = false; m.receiveShadows = true; shadow?.addShadowCaster(m); return m; };
  if (type === 'treadwall') {
    const run = TREAD.y1 - TREAD.y0, pitch = 0.42, n = Math.ceil(run / pitch) + 1, cols = [0.5, 0.88, 1.3, 1.7, 2.12, 2.5]; let off = 0, sp = 0;
    const slats = put(MeshBuilder.CreateBox('slat', { width: 2.58, height: pitch - 0.02, depth: 0.05 }, scene), 'laminate'), hold = put(MeshBuilder.CreateSphere('grip', { diameterX: 0.2, diameterY: 0.12, diameterZ: 0.15, segments: 8 }, scene), 'hold');
    const sm = new Float32Array(n * 16), hm = new Float32Array(n * cols.length * 16), hc = new Float32Array(n * cols.length * 4), q = Quaternion.Identity(), one = Vector3.One(), p = new Vector3(), M = new Matrix(), sc = new Vector3();
    const col = HUES.map((c) => new Color3(...c).toLinearSpace());
    const place = () => {
      const base = Math.floor(off / pitch), frac = off - base * pitch;
      for (let i = 0; i < n; i++) {
        const y = TREAD.y0 + 0.02 + i * pitch - frac, id = i + base; p.set(1.5, y + pitch / 2 - 0.05, TREAD.z - 0.025); const show = y > TREAD.y0 - pitch && y < TREAD.y1 - 0.1 ? 1 : 0; one.setAll(show); Matrix.ComposeToRef(one, q, p, M); M.copyToArray(sm, i * 16);
        for (let k = 0; k < cols.length; k++) { const h = hash2(id * 7 + k, k * 13 + (id % 23)), on = h > 0.32 && show ? 0.7 + h * 0.6 : 0; p.set(cols[k] + (h - 0.5) * 0.18, y + 0.14 + hash2(k, id) * 0.16, TREAD.z + 0.03); if (p.y < TREAD.y0 + 0.05 || p.y > TREAD.y1 - 0.05) sc.setAll(0); else sc.set(on, on * (0.7 + h * 0.5), on); Matrix.ComposeToRef(sc, q, p, M); const o = i * cols.length + k; M.copyToArray(hm, o * 16); const c = col[Math.floor(h * 97) % 6]; hc.set([c.r, c.g, c.b, 1], o * 4); }
      }
    };
    place(); slats.thinInstanceSetBuffer('matrix', sm, 16, false); hold.thinInstanceSetBuffer('matrix', hm, 16, false); hold.thinInstanceSetBuffer('color', hc, 4, false); for (const m of [slats, hold]) m.alwaysSelectAsActiveMesh = true;
    return { step(dt, busy) { sp += ((busy ? TREAD.speed : 0) - sp) * Math.min(1, dt * 3); if (sp < 0.002) return; off += sp * dt; place(); slats.thinInstanceBufferUpdated('matrix'); hold.thinInstanceBufferUpdated('matrix'); hold.thinInstanceBufferUpdated('color'); } };
  }
  if (type === 'send_bell') {
    const b = MeshBuilder.CreateLathe('bell', { shape: [[0.001, 0], [0.05, -0.006], [0.074, -0.04], [0.082, -0.1], [0.094, -0.16], [0.13, -0.215], [0.134, -0.232], [0.118, -0.228], [0.082, -0.16]].map(([x, y]) => new Vector3(x, y, 0)), tessellation: 26, sideOrientation: Mesh.DOUBLESIDE }, scene);
    put(b, 'gold'); const rope = put(MeshBuilder.CreateTube('rope', { path: [new Vector3(0, -0.16, 0), new Vector3(0, -0.74, 0)], radius: 0.013, tessellation: 7 }, scene), 'rope'), knob = put(MeshBuilder.CreateSphere('knob', { diameter: 0.055, segments: 8 }, scene), 'orange'); knob.position.y = -0.74;
    node.position.set(0.66, 2.17, 0.42); let a = 0, v = 0; rope.receiveShadows = false;
    return { step(dt, busy) { v += (-a * 60 - v * 1.6) * dt + (busy && Math.abs(a) < 0.25 ? 5 * dt * Math.sign(v || 1) * 6 : 0); a = Math.max(-0.8, Math.min(0.8, a + v * dt)); node.rotation.z = a; } };
  }
  if (type === 'dj_booth') {
    const discs = [0.83, 2.11].map((x, i) => { const d = put(MeshBuilder.CreateCylinder('record', { height: 0.012, diameter: 0.37, tessellation: 34 }, scene), 'black'); d.position.set(x, 1.142, 1.15); const l = put(MeshBuilder.CreateCylinder('label', { height: 0.014, diameter: 0.12, tessellation: 20 }, scene), i ? 'gold' : 'orange'); l.parent = d; l.position.y = 0.001; const m = put(MeshBuilder.CreateBox('mark', { width: 0.02, height: 0.003, depth: 0.05 }, scene), 'ceramic'); m.parent = d; m.position.set(0.03, 0.008, 0); return d; });
    // an equaliser across the front
    const W = 256, H = 96, t = new DynamicTexture('eq', { width: W, height: H }, scene, false), c = t.getContext() as unknown as CanvasRenderingContext2D, m = new StandardMaterial('eq', scene); m.disableLighting = true; m.emissiveTexture = t; m.diffuseColor = m.specularColor = Color3.Black();
    const p = MeshBuilder.CreatePlane('eq', { width: 2.0, height: 0.75 }, scene); p.rotation.y = Math.PI; p.position.set(1.5, 0.5, 1.625); p.material = m; p.parent = node; p.isPickable = false; p.onDisposeObservable.add(() => { t.dispose(); m.dispose(); });
    let time = 0, wait = 0; const lv = new Array(16).fill(0.1);
    const draw = (busy: boolean) => { c.fillStyle = '#12151d'; c.fillRect(0, 0, W, H); for (let i = 0; i < 16; i++) { const want = busy ? 0.2 + 0.75 * Math.abs(Math.sin(time * (2.1 + (i % 5) * 0.7) + i * 1.3)) * (0.6 + 0.4 * Math.abs(Math.sin(time * 6.4))) : 0.08 + 0.04 * Math.sin(time * 0.8 + i * 0.5); lv[i] += (want - lv[i]) * 0.5; const n = Math.round(lv[i] * 8); for (let j = 0; j < n; j++) { c.fillStyle = j > 5 ? '#ff5f52' : j > 3 ? '#ffc53d' : '#35d6b4'; c.fillRect(8 + i * 15, H - 14 - j * 10, 11, 7); } } t.update(); };
    draw(false); return { step(dt, busy) { time += dt; for (const d of discs) d.rotation.y += dt * (busy ? 3.5 : 0.6); if ((wait -= dt) < 0) { wait = busy ? 0.06 : 0.25; draw(busy); } } };
  }
  node.dispose(); return null;
}
