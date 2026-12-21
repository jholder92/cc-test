// Pure geometry of climbing walls. A wall is a side profile (list of segments
// with an angle from vertical, +ve = overhanging) extruded across its width,
// optionally folded into an arête (+fold) or dihedral (-fold).
// Wall-local coordinates: u across the width (0..W), s = arc length up the
// profile; local frame x = u, y = up, z = out toward the climber.
import { V3 } from '../util/math';

export interface ProfileSeg { len: number; angle: number }

export interface WallShape {
  profile: ProfileSeg[];
  fold: number;     // depth of arête/dihedral at the centre line (m)
  width: number;
  relief?: Relief;
}

/** Faceted relief over the panel: heights at a lattice, joined by flat triangles. */
export interface Relief { cols: number[]; rows: number[]; h: number[][] }

/** Repeat a height pattern (one row of numbers per profile station) across a wall. */
export function makeRelief(width: number, tile: number, rows: number[], pattern: number[][]): Relief {
  const n = Math.max(2, Math.round(width / tile));
  const cols = Array.from({ length: n + 1 }, (_, i) => (width * i) / n);
  const h = pattern.map((r) => cols.map((_, i) => (i === 0 || i === n ? 0 : r[(i - 1) % r.length])));
  return { cols, rows, h };
}

function reliefAt(r: Relief, u: number, s: number) {
  const { cols, rows, h } = r;
  const n = cols.length - 2, m = rows.length - 2;
  const w = cols[1];
  const i = Math.max(0, Math.min(n, Math.floor(u / w)));
  let j = 0; while (j < m && s > rows[j + 1]) j++;
  const x = Math.max(0, Math.min(1, (u - cols[i]) / w)), y = Math.max(0, Math.min(1, (s - rows[j]) / (rows[j + 1] - rows[j])));
  const a = h[j][i], b = h[j][i + 1], c = h[j + 1][i + 1], d = h[j + 1][i];
  if ((i + j) & 1) return x + y < 1 ? a + (b - a) * x + (d - a) * y : c + (d - c) * (1 - x) + (b - c) * (1 - y);
  return x > y ? a + (b - a) * x + (c - b) * y : a + (d - a) * y + (c - d) * x;
}

export interface ProfileSample { y: number; z: number; ty: number; tz: number }

export function profileLength(p: ProfileSeg[]) { return p.reduce((a, s) => a + s.len, 0); }

export function sampleProfile(p: ProfileSeg[], s: number, out: ProfileSample = { y: 0, z: 0, ty: 1, tz: 0 }): ProfileSample {
  let y = 0, z = 0;
  for (let i = 0; i < p.length; i++) {
    const seg = p[i];
    const a = (seg.angle * Math.PI) / 180;
    const ty = Math.cos(a), tz = Math.sin(a);
    if (s <= seg.len || i === p.length - 1) {
      const t = Math.min(s, seg.len + (i === p.length - 1 ? 10 : 0));
      out.y = y + ty * t; out.z = z + tz * t; out.ty = ty; out.tz = tz;
      return out;
    }
    y += ty * seg.len; z += tz * seg.len; s -= seg.len;
  }
  out.y = y; out.z = z; return out;
}

export function profileExtents(p: ProfileSeg[]) {
  let y = 0, z = 0, minZ = 0, maxZ = 0, maxY = 0;
  for (const seg of p) {
    const a = (seg.angle * Math.PI) / 180;
    y += Math.cos(a) * seg.len; z += Math.sin(a) * seg.len;
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); maxY = Math.max(maxY, y);
  }
  return { minZ, maxZ, height: maxY, topZ: z };
}

const _ps: ProfileSample = { y: 0, z: 0, ty: 1, tz: 0 };

/** fold offset along the normal as a function of u */
function foldOffset(shape: WallShape, u: number) {
  if (!shape.fold) return 0;
  const c = 1 - Math.abs((2 * u) / shape.width - 1);
  return shape.fold * c;
}

/** local position on the wall surface */
export function surfaceLocal(shape: WallShape, u: number, s: number, out = new V3()) {
  const p = sampleProfile(shape.profile, s, _ps);
  // outward normal of the profile in (y,z): (-tz, ty)
  const f = foldOffset(shape, u) + (shape.relief ? reliefAt(shape.relief, u, s) : 0);
  out.set(u, p.y - p.tz * f, p.z + p.ty * f);
  return out;
}

export function surfaceNormalLocal(shape: WallShape, u: number, s: number, out = new V3()) {
  const e = 0.02;
  const a = surfaceLocal(shape, u - e, s, new V3()), b = surfaceLocal(shape, u + e, s, new V3());
  const c = surfaceLocal(shape, u, s - e, new V3()), d = surfaceLocal(shape, u, s + e, new V3());
  const du = b.sub(a), ds = d.sub(c);
  out.crossVectors(du, ds).normalize();
  // ensure it points out toward +z (the climbing side) on average
  const p = sampleProfile(shape.profile, s, _ps);
  if (out.y * -p.tz + out.z * p.ty < 0) out.scale(-1);
  return out;
}

/** tangent pointing up the wall (increasing s) */
export function surfaceUpLocal(shape: WallShape, u: number, s: number, out = new V3()) {
  const a = surfaceLocal(shape, u, s - 0.02, new V3()), b = surfaceLocal(shape, u, s + 0.02, out);
  return b.sub(a).normalize();
}

/** Footprint rotation helpers shared by every placed object. */
export interface Placement { x: number; z: number; rot: number; w: number; d: number }

/** local footprint coords (fx along width, fz along depth/front) to world XZ */
export function localToWorldXZ(pl: Placement, fx: number, fz: number, out: { x: number; z: number } = { x: 0, z: 0 }) {
  switch (pl.rot & 3) {
    case 0: out.x = pl.x + fx; out.z = pl.z + fz; break;
    case 1: out.x = pl.x + pl.d - fz; out.z = pl.z + fx; break;
    case 2: out.x = pl.x + pl.w - fx; out.z = pl.z + pl.d - fz; break;
    default: out.x = pl.x + fz; out.z = pl.z + pl.w - fx; break;
  }
  return out;
}
export function worldToLocalXZ(pl: Placement, x: number, z: number, out: { x: number; z: number } = { x: 0, z: 0 }) {
  switch (pl.rot & 3) {
    case 0: out.x = x - pl.x; out.z = z - pl.z; break;
    case 1: out.x = z - pl.z; out.z = pl.d - (x - pl.x); break;
    case 2: out.x = pl.w - (x - pl.x); out.z = pl.d - (z - pl.z); break;
    default: out.x = pl.w - (z - pl.z); out.z = x - pl.x; break;
  }
  return out;
}
/** direction of local +z (the object's front) in world */
export function frontDir(rot: number) {
  switch (rot & 3) { case 0: return { x: 0, z: 1 }; case 1: return { x: -1, z: 0 }; case 2: return { x: 0, z: -1 }; default: return { x: 1, z: 0 }; }
}
export function rotYaw(rot: number) { return [0, -Math.PI / 2, Math.PI, Math.PI / 2][rot & 3]; }
/** rotate a local direction (x,z) into world */
export function localDirToWorld(rot: number, x: number, z: number) {
  switch (rot & 3) { case 0: return { x, z }; case 1: return { x: -z, z: x }; case 2: return { x: -x, z: -z }; default: return { x: z, z: -x }; }
}
export function worldSize(pl: { rot: number; w: number; d: number }) {
  return (pl.rot & 1) ? { w: pl.d, d: pl.w } : { w: pl.w, d: pl.d };
}
