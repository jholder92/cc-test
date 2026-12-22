// Lighter versions of detailed meshes, for when they are small on screen. Points that fall in the same
// little cell are gathered into one, which keeps the outline and the colours and drops what you couldn't see.
import { Mesh, VertexData } from '@babylonjs/core';
import { DOLLY } from '../engine/camera';

/** Number the distinct rows of an n-by-k table. Returns each row's number, and which row was the first of each. */
function rows(t: Int32Array, n: number, k: number) {
  let size = 16; while (size < n * 2) size *= 2;
  const slot = new Int32Array(size).fill(-1), id = new Int32Array(n), first: number[] = [];
  for (let i = 0; i < n; i++) {
    let h = 17; for (let c = 0; c < k; c++) h = Math.imul(h ^ t[i * k + c], 0x9e3779b1) ^ (h >>> 15);
    h = (h ^ (h >>> 13)) & (size - 1);
    for (;;) {
      const g = slot[h]; if (g < 0) { slot[h] = first.length; id[i] = first.length; first.push(i); break; }
      const f = first[g]; let same = true; for (let c = 0; c < k; c++) if (t[f * k + c] !== t[i * k + c]) { same = false; break; }
      if (same) { id[i] = g; break; }
      h = (h + 1) & (size - 1);
    }
  }
  return { id, first };
}

export interface Joined { at: Int32Array; part: Int32Array }
/** Which separate piece each point belongs to. Pieces that aren't joined never merge, so a sleeve can't fuse with an arm. */
export function pieces(pos: ArrayLike<number>, idx: ArrayLike<number>, weld: boolean): Joined {
  const n = pos.length / 3, at = new Int32Array(n), up = new Int32Array(n);
  for (let i = 0; i < n; i++) at[i] = up[i] = i;
  if (weld) { // points split for a hard edge sit in the same place
    const t = new Int32Array(n * 3); for (let i = 0; i < t.length; i++) t[i] = Math.round(pos[i] * 2e4);
    const { id, first } = rows(t, n, 3); for (let i = 0; i < n; i++) at[i] = up[i] = first[id[i]];
  }
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let f = 0; f < idx.length; f += 3) { const a = root(idx[f]); for (let k = 1; k < 3; k++) { const b = root(idx[f + k]); if (b !== a) up[b] = a; } }
  const part = new Int32Array(n); for (let i = 0; i < n; i++) part[i] = root(i);
  return { at, part };
}

/** Which point stands in for each point: the one nearest the middle of its cell. */
function gather(pos: ArrayLike<number>, { at, part }: Joined, cell: number): Int32Array {
  const n = pos.length / 3, t = new Int32Array(n * 4), q = 1 / cell;
  for (let i = 0; i < n; i++) { t[4 * i] = part[i]; for (let k = 0; k < 3; k++) t[4 * i + 1 + k] = Math.floor(pos[3 * i + k] * q); }
  const { id, first } = rows(t, n, 4), m = first.length, mid = new Float64Array(m * 4), best = new Int32Array(m), d = new Float64Array(m).fill(1e9), out = new Int32Array(n);
  for (let i = 0; i < n; i++) { const g = id[i] * 4; for (let k = 0; k < 3; k++) mid[g + k] += pos[3 * i + k]; mid[g + 3]++; }
  for (let i = 0; i < n; i++) { const g = id[i], w = mid[4 * g + 3], e = (pos[3 * i] - mid[4 * g] / w) ** 2 + (pos[3 * i + 1] - mid[4 * g + 1] / w) ** 2 + (pos[3 * i + 2] - mid[4 * g + 2] / w) ** 2; if (e < d[g]) { d[g] = e; best[g] = at[i]; } }
  for (let i = 0; i < n; i++) out[i] = best[id[i]];
  return out;
}

/** Fewer triangles over the same points. For people, whose points belong to their skeleton and mustn't be touched. */
export function sparse(pos: ArrayLike<number>, idx: ArrayLike<number>, joined: Joined, cell: number): number[] {
  const at = gather(pos, joined, cell), out: number[] = [];
  for (let f = 0; f < idx.length; f += 3) { const a = at[idx[f]], b = at[idx[f + 1]], c = at[idx[f + 2]]; if (a !== b && b !== c && a !== c) out.push(a, b, c); }
  return out;
}

/** A lighter copy of a finished mesh. */
function thinned(mesh: Mesh, joined: Joined, cell: number): VertexData {
  const pos = mesh.getVerticesData('position')!, nor = mesh.getVerticesData('normal')!, col = mesh.getVerticesData('color'), uv = mesh.getVerticesData('uv'), idx = mesh.getIndices()!;
  const at = gather(pos, joined, cell), kept: number[] = [];
  for (let f = 0; f < idx.length; f += 3) { const a = at[idx[f]], b = at[idx[f + 1]], c = at[idx[f + 2]]; if (a !== b && b !== c && a !== c) kept.push(idx[f], idx[f + 1], idx[f + 2]); }
  // corners share a point if they are in the same place, face much the same way and are about the same colour
  const t = new Int32Array(kept.length * 7);
  kept.forEach((i, r) => { t[7 * r] = at[i]; for (let k = 0; k < 3; k++) { t[7 * r + 1 + k] = Math.round(nor[3 * i + k] * 2); if (col) t[7 * r + 4 + k] = Math.round(col[4 * i + k] * 9); } });
  const { id, first } = rows(t, kept.length, 7), v = new VertexData(), m = first.length, P = new Float32Array(m * 3), N = new Float32Array(m * 3), C = new Float32Array(col ? m * 4 : 0), U = new Float32Array(uv ? m * 2 : 0);
  for (let q = 0; q < m; q++) { const i = kept[first[q]], j = at[i]; for (let k = 0; k < 3; k++) { P[3 * q + k] = pos[3 * j + k]; N[3 * q + k] = nor[3 * i + k]; } if (col) for (let k = 0; k < 4; k++) C[4 * q + k] = col[4 * i + k]; if (uv) { U[2 * q] = uv[2 * i]; U[2 * q + 1] = uv[2 * i + 1]; } }
  v.positions = P; v.normals = N; if (col) v.colors = C; if (uv) v.uvs = U; v.indices = new Uint32Array(id); return v;
}

/** big sharp screens keep the detail for longer */
const SHARP = typeof window === 'undefined' ? 1 : Math.min(2, Math.max(1, (window.innerHeight * (window.devicePixelRatio || 1)) / 1080));
/** How far away a cell this size shrinks to about two pixels. The points kept all lie on the real surface, so outlines are truer than that. */
export const farFor = (cell: number) => cell * 750 * DOLLY * SHARP;
export const CELLS = [0.018, 0.036];

/** Separate lighter meshes for a finished one, sharing its material. */
export function lighterCopies(mesh: Mesh, cells = CELLS): Mesh[] {
  const joined = pieces(mesh.getVerticesData('position')!, mesh.getIndices()!, true);
  return cells.map((cell) => { const v = thinned(mesh, joined, cell), m = new Mesh(mesh.name + ' far', mesh.getScene()); if (v.indices!.length) v.applyToMesh(m); m.material = mesh.material; m.receiveShadows = mesh.receiveShadows; m.isPickable = false; return m; });
}

/** Give a mesh, and every instance of it, lighter stand-ins for when it is far away. Call it once the material is set. */
export function withFar(mesh: Mesh, cells = CELLS): Mesh {
  if (mesh.getTotalIndices() < 1500) return mesh;
  lighterCopies(mesh, cells).forEach((m, i) => { if (m.getTotalVertices()) mesh.addLODLevel(farFor(cells[i]), m); else m.dispose(); });
  return mesh;
}
