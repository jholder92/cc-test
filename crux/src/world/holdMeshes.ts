// Procedural climbing hold geometry. Each hold shape is a sculpted, noisy
// half-solid in a local frame where +Z points out of the wall and +Y is
// "up the wall". Instances are rendered with thin instances + per-instance colour.
import { Mesh, Scene, VertexData } from '@babylonjs/core';
import { hash2 } from '../util/math';
import type { HoldShape } from '../content/walls';
import { computeNormals, flipWinding } from '../character/humanMesh';

interface ShapeSpec { rx: number; ry: number; rz: number; f: (x: number, y: number, z: number) => [number, number, number] }

function noise3(x: number, y: number, z: number, k: number) {
  return hash2(Math.round(x * k + 50), Math.round(y * k + 50) * 31 + Math.round(z * k + 50) * 7) - 0.5;
}

const SPECS: Record<HoldShape, ShapeSpec> = {
  jug: {
    rx: 0.075, ry: 0.06, rz: 0.065,
    f: (x, y, z) => {
      // scooped top lip: hollow the upper front, bulge the bottom
      let zz = z * (1 + 0.35 * Math.max(0, -y));
      if (y > 0.1 && z > 0.2) zz -= 0.55 * (y - 0.1) * z * (1 - Math.abs(x));
      return [x * (1 + 0.15 * Math.max(0, -y)), y, zz];
    },
  },
  crimp: { rx: 0.075, ry: 0.024, rz: 0.03, f: (x, y, z) => [x * (1 - 0.15 * y), y > 0 ? y * 0.5 : y, z * (y > 0.3 ? 0.6 : 1)] },
  sloper: { rx: 0.11, ry: 0.085, rz: 0.048, f: (x, y, z) => [x, y, z * (1 - 0.25 * y)] },
  pinch: { rx: 0.032, ry: 0.085, rz: 0.06, f: (x, y, z) => [x * (1 + 0.2 * Math.abs(y)), y, z] },
  pocket: {
    rx: 0.07, ry: 0.065, rz: 0.055,
    f: (x, y, z) => {
      const d = Math.hypot(x, y + 0.05);
      return [x, y, d < 0.45 && z > 0.6 ? z - (0.45 - d) * 1.4 : z];
    },
  },
  edge: { rx: 0.13, ry: 0.026, rz: 0.034, f: (x, y, z) => [x, y > 0 ? y * 0.45 : y, z] },
  foot: { rx: 0.035, ry: 0.028, rz: 0.026, f: (x, y, z) => [x, y, z] },
  rung: { rx: 0.42, ry: 0.025, rz: 0.04, f: (x, y, z) => [Math.sign(x) * Math.min(1, Math.abs(x) * 1.6), y, z * (y > 0.4 ? 0.85 : 1)] },
  volume: {
    rx: 0.16, ry: 0.16, rz: 0.11,
    f: (x, y, z) => {
      // faceted pyramid: quantise direction toward a three-sided form
      const a = Math.atan2(y, x);
      const k = Math.cos(((a % (Math.PI * 2 / 3)) + Math.PI * 2 / 3) % (Math.PI * 2 / 3) - Math.PI / 3);
      const r = Math.hypot(x, y) * (0.55 + 0.45 * (1 / Math.max(0.5, k)));
      return [Math.cos(a) * r, Math.sin(a) * r, Math.max(0, 1 - Math.hypot(x, y)) * 1.0];
    },
  },
};

export function buildHoldMesh(scene: Scene, shape: HoldShape) {
  const spec = SPECS[shape];
  const U = shape === 'volume' ? 18 : 16, V = shape === 'volume' ? 8 : 10;
  const pos: number[] = [], idx: number[] = [];
  // hemisphere rings from the front pole (z=1) to the base (z=0)
  for (let j = 0; j <= V; j++) {
    const phi = (j / V) * (Math.PI / 2);
    for (let i = 0; i < U; i++) {
      const th = (i / U) * Math.PI * 2;
      let x = Math.sin(phi) * Math.cos(th), y = Math.sin(phi) * Math.sin(th), z = Math.cos(phi);
      [x, y, z] = spec.f(x, y, z);
      const n = shape === 'volume' || shape === 'rung' ? 0 : noise3(x, y, z, 3) * 0.18 + noise3(x, y, z, 7) * 0.08;
      const k = 1 + n;
      pos.push(x * spec.rx * k, y * spec.ry * k, Math.max(0, z * spec.rz * k) + (j === V ? -0.004 : 0));
    }
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
    const a = j * U + i, b = j * U + ((i + 1) % U), c = (j + 1) * U + ((i + 1) % U), d = (j + 1) * U + i;
    idx.push(a, b, c, a, c, d);
  }
  // front pole cap
  const pc = pos.length / 3;
  pos.push(...spec.f(0, 0, 1).map((v, i) => v * [spec.rx, spec.ry, spec.rz][i]));
  for (let i = 0; i < U; i++) idx.push(pc, (i + 1) % U, i);
  const p = new Float32Array(pos), ind = new Uint32Array(idx), nrm = new Float32Array(p.length);
  computeNormals(p, ind, nrm);
  // make sure normals face outward (+z-ish)
  let sum = 0; for (let i = 0; i < nrm.length; i += 3) sum += nrm[i + 2] * p[i + 2] + nrm[i] * p[i] + nrm[i + 1] * p[i + 1];
  if (sum < 0) { for (let i = 0; i < ind.length; i += 3) { const t = ind[i + 1]; ind[i + 1] = ind[i + 2]; ind[i + 2] = t; } computeNormals(p, ind, nrm); }
  flipWinding(ind);
  const m = new Mesh('hold_' + shape, scene);
  const vd = new VertexData();
  vd.positions = p; vd.indices = ind; vd.normals = nrm;
  vd.applyToMesh(m);
  return m;
}
