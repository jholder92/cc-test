// Shared moulds. X/Y lie on the panel and +Z points out towards the climber.
import { Mesh, Scene, VertexData } from '@babylonjs/core';
import type { HoldShape } from '../content/walls';

const moulds = {
  // width, height, protrusion, sweep of the lip, taper
  jug: [0.147, 0.083, 0.088, 0.86, 0.29],
  edge: [0.137, 0.042, 0.041, 0.61, -0.22],
  crimp: [0.091, 0.035, 0.038, 0.41, 0.22],
  pinch: [0.051, 0.115, 0.067, 0.21, 0.01],
  pocket: [0.106, 0.085, 0.07, 0.31, 0.15],
  foot: [0.048, 0.038, 0.035, 0.2, -0.18],
  sloper: [0.153, 0.108, 0.08, 0.52, 0.23],
  rung: [0.42, 0.027, 0.044, 0, 0],
};

export function buildHoldMesh(scene: Scene, shape: HoldShape) {
  const p: number[] = [],
    idx: number[] = [],
    n: number[] = [],
    colors: number[] = [];
  if (shape === 'volume') {
    const corners = [
      [-0.32, -0.195, -0.007],
      [0.286, -0.158, -0.007],
      [0.103, 0.321, -0.007],
    ];
    for (let i = 0; i < 3; i++) {
      const j = p.length / 3;
      p.push(...corners[i], ...corners[(i + 1) % 3], 0.033, -0.032, 0.182);
      idx.push(j, j + 2, j + 1);
      colors.push(0.82, 0.82, 0.82, 1, 0.88, 0.88, 0.88, 1, 1, 1, 1, 1);
    }
  } else {
    const [w, h, d, curve, taper] = moulds[shape];
    const rung = shape === 'rung',
      pocket = shape === 'pocket';
    const segments = shape === 'foot' ? 12 : 24;
    const rings = rung ? [0.3, 0.65, 0.9, 1] : [0.052, 0.074, 0.097, 0.123, 0.19, 0.32, 0.46, 0.62, 0.78, 0.9, 0.97, 1];
    const put = (r: number, a: number) => {
      let x = r * Math.cos(a),
        y = r * Math.sin(a);
      let z = Math.sqrt(1 - r * r);
      const bolt = !rung && !pocket;
      if (rung) x = Math.sign(x) * Math.abs(x) ** 0.27;
      if (pocket) z *= 1 - 0.88 * Math.exp(-r * r * 13);
      if (bolt && r < 0.09) z -= 0.17;
      if (shape === 'jug') z *= 1 - 0.45 * Math.max(0, y) + 0.22 * Math.max(0, -y);
      if (shape === 'pinch') x += 0.32 * y * y;
      const chalk = Math.max(0, y) * 0.18;
      y = y * (1 - taper * x) + curve * (x * x - 0.12);
      p.push(x * w, y * h, r === 1 ? -0.005 : z * d);
      const tone = bolt && r < 0.09 ? (r < 0.06 ? 0.21 : 0.045) : 1 + chalk - 0.38 * r ** 7;
      colors.push(tone, tone, tone, 1);
    };
    put(0, 0);
    for (const [j, r] of rings.entries()) {
      for (let i = 0; i < segments; i++) {
        put(r, (i * Math.PI * 2) / segments);
        const a = 1 + j * segments + i,
          b = 1 + j * segments + ((i + 1) % segments);
        if (!j) idx.push(0, b, a);
        else idx.push(a - segments, b, a, b - segments, b, a - segments);
      }
    }
  }
  VertexData.ComputeNormals(p, idx, n);
  const mesh = new Mesh('hold_' + shape, scene);
  const vd = new VertexData();
  vd.positions = p;
  vd.normals = n;
  vd.indices = idx;
  vd.colors = colors;
  vd.applyToMesh(mesh);
  return mesh;
}
