// Models sculpted in Blender (see /blender), unpacked into ordinary meshes.
import { Color3, Mesh, PBRMaterial, VertexData, type Scene } from '@babylonjs/core';
import food from '../models/food.json';
import gearModels from '../models/gear.json';
import animals from '../models/animals.json';
import holds from '../models/holds.json';
import feast from '../models/feast.json';
import retail from '../models/retail.json';
import soft from '../models/soft.json';
import things from '../models/things.json';
import fittings from '../models/fittings.json';
import facilities from '../models/facilities.json';
import stage from '../models/stage.json';
import tilting from '../models/tilting.json';

interface Packed { n: number; lo: number[]; hi: number[]; p: string; m: string; c: string; i: string; g?: string }
const ALL = { ...animals, ...holds, ...soft, ...things, ...gearModels, ...food, ...retail, ...feast, ...fittings, ...facilities, ...stage, ...tilting } as Record<string, Packed>;
export type ModelName = keyof typeof animals | keyof typeof holds | keyof typeof soft | keyof typeof things | keyof typeof gearModels | keyof typeof food | keyof typeof retail | keyof typeof feast | keyof typeof fittings | keyof typeof facilities | keyof typeof stage | keyof typeof tilting;
const bytes = (s: string) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
interface Raw { p: Float32Array; n: Float32Array; c: Uint8Array; i: Uint16Array | Uint32Array; g?: Uint8Array }
const cache = new Map<string, Raw>();
/** The gym is up: let go of the unpacked models. Anything new unpacks its own again. */
export const forgetModels = () => cache.clear();
/** Models that are fetched later, when they are wanted. */
export const addModels = (more: Record<string, unknown>) => { Object.assign(ALL, more); };
function raw(name: ModelName): Raw {
  let r = cache.get(name); if (r) return r;
  const d = ALL[name], q = new Uint16Array(bytes(d.p)), m = new Int8Array(bytes(d.m)), p = new Float32Array(d.n * 3), n = new Float32Array(d.n * 3), ib = bytes(d.i);
  for (let i = 0; i < p.length; i++) { const k = i % 3; p[i] = d.lo[k] + (q[i] / 65535) * (d.hi[k] - d.lo[k]); n[i] = m[i] / 127; }
  r = { p, n, c: new Uint8Array(bytes(d.c)), i: d.n < 65536 ? new Uint16Array(ib) : new Uint32Array(ib), g: d.g ? new Uint8Array(bytes(d.g)) : undefined }; cache.set(name, r); return r;
}
/** Build one. `tint` is multiplied in; colours and folds come from the model. */
export function sculpted(scene: Scene, name: ModelName, tint: [number, number, number] = [1, 1, 1]): Mesh {
  const r = raw(name), mesh = new Mesh(name, scene), v = new VertexData(), n = r.p.length / 3, col = new Float32Array(n * 4), uv = new Float32Array(n * 2), t = Color3.FromArray(tint).toLinearSpace(), one = new Color3(), lin = new Color3();
  for (let i = 0; i < n; i++) {
    one.set(r.c[4 * i] / 255, r.c[4 * i + 1] / 255, r.c[4 * i + 2] / 255); one.toLinearSpaceToRef(lin); const a = r.c[4 * i + 3] / 255;
    col[4 * i] = lin.r * t.r * a; col[4 * i + 1] = lin.g * t.g * a; col[4 * i + 2] = lin.b * t.b * a; col[4 * i + 3] = 1;
    const x = r.p[3 * i], y = r.p[3 * i + 1], z = r.p[3 * i + 2]; uv[2 * i] = 0.37 + 0.0002 * (x + z); uv[2 * i + 1] = 0.37 + 0.0002 * (y + z * 0.3);
    // timber: the grain runs along the plank, and every plank is cut from a different part of the tree
    const g = r.g ? r.g[i] & 3 : 0; if (!g) continue;
    const k = r.g![i] >> 2, w = [x, y, z], N = [Math.abs(r.n[3 * i]), Math.abs(r.n[3 * i + 1]), Math.abs(r.n[3 * i + 2])], ax = g - 1, [b, c] = [(ax + 1) % 3, (ax + 2) % 3], across = N[ax] > 0.75 ? w[b] + w[c] : N[b] > N[c] ? w[c] : w[b];
    uv[2 * i] = w[ax] * 0.45 + k * 0.29; uv[2 * i + 1] = across * 0.9 + k * 0.17;
  }
  v.positions = r.p.slice(); v.normals = r.n.slice(); v.colors = col; v.uvs = uv; v.indices = r.i.slice(); v.applyToMesh(mesh); return mesh;
}
/** One with two dyes: pure red in the model takes the main colour and pure green the accent. `mirror` makes the other hand's version. */
export function dyed(scene: Scene, name: ModelName, main: number, accent: number, mirror = false): Mesh {
  const mesh = sculpted(scene, name), r = raw(name), col = mesh.getVerticesData('color')!, two = [main, accent].map((h) => [16, 8, 0].map((s) => (((h >> s) & 255) / 255) ** 2.2));
  for (let i = 0; i < r.p.length / 3; i++) {
    const R = r.c[4 * i], G = r.c[4 * i + 1]; if (r.c[4 * i + 2] || !R === !G) continue;
    const d = two[R ? 0 : 1], k = ((R || G) / 255) ** 2.2 * (r.c[4 * i + 3] / 255); for (let j = 0; j < 3; j++) col[4 * i + j] = d[j] * k;
  }
  mesh.setVerticesData('color', col);
  if (mirror) { const p = mesh.getVerticesData('position')!, n = mesh.getVerticesData('normal')!, ix = mesh.getIndices()!; for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; n[i] = -n[i]; } for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } mesh.setVerticesData('position', p); mesh.setVerticesData('normal', n); mesh.setIndices(ix); }
  return mesh;
}
/** A climbing hold: plain tones only, because each route brings its own colour. */
export function mould(scene: Scene, name: keyof typeof holds): Mesh {
  const r = raw(name), mesh = new Mesh('hold_' + name, scene), v = new VertexData(), n = r.p.length / 3, col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const t = (r.c[4 * i] / 255) * (r.c[4 * i + 3] / 255) * 1.1; col[4 * i] = col[4 * i + 1] = col[4 * i + 2] = t; col[4 * i + 3] = 1; }
  v.positions = r.p.slice(); v.normals = r.n.slice(); v.colors = col; v.indices = r.i.slice(); v.applyToMesh(mesh); return mesh;
}
/** Painted metal and webbing: the colours come from the model. */
export function gearMetal(scene: Scene) {
  const had = scene.getMaterialByName('gear metalwork') as PBRMaterial | null; if (had) return had;
  const shiny = new PBRMaterial('gear metalwork', scene); shiny.albedoColor = Color3.White(); shiny.roughness = 0.36; shiny.metallic = 0.35; return shiny;
}
