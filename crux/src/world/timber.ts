// Sawn and planed timber: a beam with its edges eased, grain running along it, and the bolted steel shoe it stands in.
import { Mesh, VertexData, type Scene } from '@babylonjs/core';

/** An upright beam centred on the origin. `r` rounds the long edges; `offset` picks which part of the log it was cut from. */
export function beam(scene: Scene, w: number, h: number, d: number, r = 0.014, offset = 0, name = 'beam') {
  const ring: [number, number, number, number, number][] = [], x = w / 2 - r, z = d / 2 - r; // x, z, nx, nz, distance round
  let run = 0;
  for (const [i, [cx, cz]] of ([[x, z], [-x, z], [-x, -z], [x, -z]] as const).entries()) for (let k = 0; k < 4; k++) {
    const a = (i + k / 3) * (Math.PI / 2), nx = Math.cos(a), nz = Math.sin(a), px = cx + nx * r, pz = cz + nz * r, last = ring.at(-1);
    if (last) run += Math.hypot(px - last[0], pz - last[1]);
    ring.push([px, pz, nx, nz, run]);
  }
  ring.push([ring[0][0], ring[0][1], 1, 0, run + d - 2 * r]);
  const p: number[] = [], n: number[] = [], uv: number[] = [], c: number[] = [], ix: number[] = [], N = ring.length, H = h / 2;
  for (const [j, [y, inset, up]] of ([[-H, r * 0.7, -1], [-H + r * 0.7, 0, 0], [H - r * 0.7, 0, 0], [H, r * 0.7, 1]] as const).entries()) {
    for (const [px, pz, nx, nz, s] of ring) {
      p.push(px - nx * inset, y, pz - nz * inset); const l = Math.hypot(1, up * 0.8); n.push(nx / l, (up * 0.8) / l, nz / l);
      uv.push(s / 1.2 + offset, y / 1.2 + offset * 1.7); const t = Math.abs(nx * nz) > 0.1 || up ? 1.12 : 1; c.push(t, t, t, 1);
    }
    if (j) for (let k = 0; k < N - 1; k++) { const a = (j - 1) * N + k, b = a + N; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  for (const s of [-1, 1]) {
    const o = p.length / 3; for (const [px, pz, nx, nz] of ring) { p.push(px - nx * r * 0.7, s * H, pz - nz * r * 0.7); n.push(0, s, 0); uv.push(px / 1.2 + offset, pz / 1.2); c.push(0.86, 0.86, 0.86, 1); }
    for (let k = 1; k < N - 2; k++) if (s > 0) ix.push(o, o + k, o + k + 1); else ix.push(o, o + k + 1, o + k);
  }
  const m = new Mesh(name, scene), v = new VertexData(); v.positions = p; v.normals = n; v.uvs = uv; v.colors = c; v.indices = ix; v.applyToMesh(m); return m;
}
