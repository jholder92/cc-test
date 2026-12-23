// World-space frame of a placed climbing wall: maps (u, s) on the wall to
// world positions, normals and up-tangents. Used by route setting, the
// simulation (where to stand) and rendering (meshes, holds, IK targets).
import { V3 } from '../util/math';
import { WALL_BY_ID, type WallTypeDef } from '../content/walls';
import { makeRelief, localDirToWorld, localToWorldXZ, profileExtents, profileLength, surfaceLocal, surfaceNormalLocal, surfaceUpLocal, type Placement, type WallShape } from './wallGeometry';
import type { ClimbWall } from '../sim/types';

export interface WallFrame {
  def: WallTypeDef;
  shape: WallShape;
  pl: Placement;          // footprint placement (w = width, d = depth)
  baseZ: number;          // local z of the wall base line inside the footprint
  length: number;         // profile arc length
  height: number;
  maxZ: number; minZ: number;
  matH: number;           // floor padding height in front of the wall
  key: string;
  /** the same, whatever angle a tilting board is at */
  spot: string;
}

/** How far a tilting board is leaning. */
export const leanOf = (w: ClimbWall) => w.angle ?? WALL_BY_ID[w.type].profile[1].angle;

const cache = new Map<number, WallFrame>();

export function matHeightFor(def: WallTypeDef) {
  return def.discipline === 'autobelay' ? 0.03 : 0.34;
}

export function wallFootprint(typeId: string, width: number) {
  const def = WALL_BY_ID[typeId];
  // a board that tilts keeps enough floor clear for its steepest
  const ext = profileExtents(def.tilts ? [def.profile[0], { ...def.profile[1], angle: def.tilts[1] }] : def.profile);
  const baseZ = Math.max(0.6, Math.ceil((-ext.minZ + 0.45) * 2) / 2);
  const d = Math.ceil(baseZ + Math.max(0, ext.maxZ) + def.fallZone);
  return { w: width, d, baseZ, ext };
}

export function wallFrame(w: ClimbWall): WallFrame {
  const tilts = WALL_BY_ID[w.type].tilts, spot = `${w.type}|${w.x}|${w.z}|${w.rot}|${w.width}`, key = tilts ? `${spot}|${leanOf(w).toFixed(2)}` : spot;
  const c = cache.get(w.id);
  if (c && c.key === key) return c;
  const def = WALL_BY_ID[w.type];
  const fp = wallFootprint(w.type, w.width), profile = tilts ? [def.profile[0], { ...def.profile[1], angle: leanOf(w) }] : def.profile, ext = tilts ? profileExtents(profile) : fp.ext;
  const f: WallFrame = {
    def,
    shape: { profile, fold: def.fold ?? 0, width: w.width, relief: def.relief && makeRelief(w.width, def.relief.tile, def.relief.rows, def.relief.h) },
    pl: { x: w.x, z: w.z, rot: w.rot, w: w.width, d: fp.d },
    baseZ: fp.baseZ,
    length: profileLength(def.profile),
    height: ext.height,
    maxZ: ext.maxZ, minZ: ext.minZ,
    matH: matHeightFor(def),
    key, spot,
  };
  cache.set(w.id, f);
  return f;
}

const _l = new V3();
const _xz = { x: 0, z: 0 };

// Note: u is mirrored so that increasing u runs to the climber's right while
// they face the wall (the footprint's local x runs to their left).
export function wallLocalToWorld(f: WallFrame, lx: number, ly: number, lz: number, out = new V3()) {
  localToWorldXZ(f.pl, f.pl.w - lx, f.baseZ + lz, _xz);
  return out.set(_xz.x, ly, _xz.z);
}

export function wallDirToWorld(f: WallFrame, d: V3, out = new V3()) {
  const r = localDirToWorld(f.pl.rot, -d.x, d.z);
  return out.set(r.x, d.y, r.z);
}

export function wallPoint(f: WallFrame, u: number, s: number, out = new V3()) {
  surfaceLocal(f.shape, u, s, _l);
  return wallLocalToWorld(f, _l.x, _l.y, _l.z, out);
}
export function wallNormal(f: WallFrame, u: number, s: number, out = new V3()) {
  surfaceNormalLocal(f.shape, u, s, _l);
  return wallDirToWorld(f, _l, out);
}
export function wallUp(f: WallFrame, u: number, s: number, out = new V3()) {
  surfaceUpLocal(f.shape, u, s, _l);
  return wallDirToWorld(f, _l, out);
}

/** Point on the floor in front of the wall where a climber stands to start (world). */
export function wallBase(f: WallFrame, u: number, out = new V3(), outward = 0.45) {
  // nobody stands about in the pool: past the deck means out in front of the landing
  const front = f.pl.d - f.baseZ;
  if (f.def.landing && outward > 1.45) outward = Math.max(outward, front + 0.55);
  localToWorldXZ(f.pl, f.pl.w - u, f.baseZ + outward, _xz);
  return out.set(_xz.x, f.def.landing && outward > front ? 0 : f.matH, _xz.z);
}
/** yaw of a character facing the wall */
export function wallFacingYaw(f: WallFrame) {
  return [Math.PI, Math.PI / 2, 0, -Math.PI / 2][f.pl.rot & 3];
}
