// Models sculpted in Blender (see /blender), unpacked into ordinary meshes.
import { Color3, Mesh, VertexData, type Scene } from '@babylonjs/core';
import animals from '../models/animals.json';
import holds from '../models/holds.json';
import soft from '../models/soft.json';
import things from '../models/things.json';

interface Packed { n: number; lo: number[]; hi: number[]; p: string; m: string; c: string; i: string }
const ALL = { ...animals, ...holds, ...soft, ...things } as Record<string, Packed>;
export type ModelName = keyof typeof animals | keyof typeof holds | keyof typeof soft | keyof typeof things;
const bytes = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
interface Raw { p: Float32Array; n: Float32Array; c: Uint8Array; i: Uint16Array | Uint32Array }
const cache = new Map<string, Raw>();
function raw(name: ModelName): Raw {
  let r = cache.get(name); if (r) return r;
  const d = ALL[name], q = new Uint16Array(bytes(d.p)), m = new Int8Array(bytes(d.m)), p = new Float32Array(d.n * 3), n = new Float32Array(d.n * 3), ib = bytes(d.i);
  for (let i = 0; i < p.length; i++) { const k = i % 3; p[i] = d.lo[k] + (q[i] / 65535) * (d.hi[k] - d.lo[k]); n[i] = m[i] / 127; }
  r = { p, n, c: new Uint8Array(bytes(d.c)), i: d.n < 65536 ? new Uint16Array(ib) : new Uint32Array(ib) }; cache.set(name, r); return r;
}
/** Build one. `tint` is multiplied in; colours and folds come from the model. */
export function sculpted(scene: Scene, name: ModelName, tint: [number, number, number] = [1, 1, 1]): Mesh {
  const r = raw(name), mesh = new Mesh(name, scene), v = new VertexData(), n = r.p.length / 3, col = new Float32Array(n * 4), uv = new Float32Array(n * 2), t = Color3.FromArray(tint).toLinearSpace(), one = new Color3(), lin = new Color3();
  for (let i = 0; i < n; i++) {
    one.set(r.c[4 * i] / 255, r.c[4 * i + 1] / 255, r.c[4 * i + 2] / 255); one.toLinearSpaceToRef(lin); const a = r.c[4 * i + 3] / 255;
    col[4 * i] = lin.r * t.r * a; col[4 * i + 1] = lin.g * t.g * a; col[4 * i + 2] = lin.b * t.b * a; col[4 * i + 3] = 1;
    const x = r.p[3 * i], y = r.p[3 * i + 1], z = r.p[3 * i + 2]; uv[2 * i] = 0.37 + 0.0002 * (x + z); uv[2 * i + 1] = 0.37 + 0.0002 * (y + z * 0.3);
  }
  v.positions = r.p.slice(); v.normals = r.n.slice(); v.colors = col; v.uvs = uv; v.indices = r.i.slice(); v.applyToMesh(mesh); return mesh;
}
/** A climbing hold: plain tones only, because each route brings its own colour. */
export function mould(scene: Scene, name: keyof typeof holds): Mesh {
  const r = raw(name), mesh = new Mesh('hold_' + name, scene), v = new VertexData(), n = r.p.length / 3, col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const t = (r.c[4 * i] / 255) * (r.c[4 * i + 3] / 255) * 1.1; col[4 * i] = col[4 * i + 1] = col[4 * i + 2] = t; col[4 * i + 3] = 1; }
  v.positions = r.p.slice(); v.normals = r.n.slice(); v.colors = col; v.indices = r.i.slice(); v.applyToMesh(mesh); return mesh;
}
