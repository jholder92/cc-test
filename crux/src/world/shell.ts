// The warehouse shell, modelled run by run: thick stock-brick walls with arched
// steel windows, a pitched roof with slate outside and white boarding underneath,
// skylights between timber trusses, and mitred corners. Each run's pieces are
// grouped by facing so the camera-side walls can be cut away.
import { Mesh, Scene, TransformNode, VertexData } from '@babylonjs/core';
import { Joinery } from './warehouse';
import type { MatLib } from '../engine/materials';

type P3 = [number, number, number];
export const TIMBER = '#917257', TIMBER_D = '#7d6049', IRON = '#4c5660', STONE = '#ddd3c4';
export const WALL_T = 0.45;
export const ROOF_D = 4.4;
const PITCH = 0.5;

/** Flat polygons with planar world UVs and vertex colours. */
export class Faces {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; i: number[] = [];
  /** Convex polygon; `out` fixes which side faces the viewer. */
  poly(pts: P3[], out: P3, uvScale = 0.5, tint = 1) {
    const k = this.p.length / 3;
    const [a, b, c] = pts;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    n = n.map((x) => x / l);
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    if (flip) n = n.map((x) => -x);
    for (const q of pts) {
      this.p.push(...q); this.n.push(n[0], n[1], n[2]); this.c.push(tint, tint, tint, 1);
      if (Math.abs(n[1]) > 0.6) this.uv.push(q[0] * uvScale, q[2] * uvScale);
      else if (Math.abs(n[0]) > 0.6) this.uv.push(q[2] * uvScale, q[1] * uvScale);
      else this.uv.push(q[0] * uvScale, q[1] * uvScale);
    }
    for (let j = 1; j < pts.length - 1; j++) if (flip) this.i.push(k, k + j, k + j + 1); else this.i.push(k, k + j + 1, k + j);
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, uv = 0.5, tint = 1) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    this.poly([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], uv, tint);
    this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], uv, tint);
    this.poly([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], uv, tint);
    this.poly([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], uv, tint);
    this.poly([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], uv, tint);
    this.poly([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], uv, tint);
  }
  build(name: string, scene: Scene, parent: TransformNode, material: ReturnType<MatLib['get']>) {
    const m = new Mesh(name, scene);
    if (this.i.length) {
      const d = new VertexData();
      d.positions = this.p; d.normals = this.n; d.uvs = this.uv; d.colors = this.c; d.indices = this.i;
      d.applyToMesh(m);
    }
    m.material = material; m.parent = parent; m.isPickable = false; m.receiveShadows = true;
    return m;
  }
}

export interface Run { a: number; b: number; line: number; dir: 0 | 1; side: number; doors: number[] }
/** Join unit exterior edges into straight runs. */
export function runsOf(edges: { x: number; z: number; dir: number; outsideSide: number; door?: boolean }[]) {
  const by = new Map<string, { t: number; door: boolean }[]>();
  for (const e of edges) {
    const key = `${e.dir}|${e.dir === 0 ? e.z : e.x}|${e.outsideSide}`;
    let l = by.get(key); if (!l) by.set(key, (l = []));
    l.push({ t: e.dir === 0 ? e.x : e.z, door: !!e.door });
  }
  const runs: Run[] = [];
  for (const [key, l] of by) {
    const [dir, line, side] = key.split('|').map(Number);
    l.sort((p, q) => p.t - q.t);
    let cur: Run | null = null;
    for (const e of l) {
      if (!cur || e.t !== cur.b) { cur = { a: e.t, b: e.t, line, dir: dir as 0 | 1, side, doors: [] }; runs.push(cur); }
      cur.b = e.t + 1;
      if (e.door) cur.doors.push(e.t);
    }
  }
  return runs;
}

export interface RunMeshes { nx: number; nz: number; always: Mesh[]; ends: { nx: number; nz: number; open: Mesh[]; mitred: Mesh[] }[]; solid: Mesh[]; holes: { t0: number; t1: number }[]; trusses: number[] }

/** `blocked(t0,t1)` reports whether furniture or climbing walls hide a stretch of wall. */
export function buildRun(run: Run, H: number, scene: Scene, root: TransformNode, mats: MatLib, blocked: (t0: number, t1: number) => boolean): RunMeshes {
  const nx = run.dir === 1 ? run.side : 0, nz = run.dir === 0 ? run.side : 0;
  // t along the run, d = depth into the building (negative = outside)
  const at = (t: number, y: number, d: number): P3 => (run.dir === 0 ? [t, y, run.line - nz * d] : [run.line - nx * d, y, t]);
  const inward: P3 = [-nx, 0, -nz], outward: P3 = [nx, 0, nz];
  const brick = new Faces(), stone = new Faces(), glass = new Faces(), iron = new Joinery();
  const box = (f: Faces, t0: number, t1: number, y0: number, y1: number, d0: number, d1: number, uv = 0.5, tint = 1) => {
    const p = at(t0, y0, d0), q = at(t1, y1, d1);
    f.box(Math.min(p[0], q[0]), y0, Math.min(p[2], q[2]), Math.max(p[0], q[0]), y1, Math.max(p[2], q[2]), uv, tint);
  };
  const T = WALL_T, len = run.b - run.a;
  // ---------- openings
  type Opening = { t0: number; t1: number; y0: number; spring: number };
  const holes: Opening[] = [];
  if (run.doors.length) holes.push({ t0: Math.min(...run.doors), t1: Math.max(...run.doors) + 1, y0: 0, spring: 2.6 });
  const W = 2.4;
  for (let t = run.a + 0.5; t + W < run.b - 0.4; t += 0.5) {
    if (blocked(t - 0.2, t + W + 0.2) || holes.some((h) => t < h.t1 + 2.4 && t + W > h.t0 - 2.4)) continue;
    holes.push({ t0: t, t1: t + W, y0: 1.25, spring: Math.min(H - 2.2, 4.9) });
  }
  holes.sort((p, q) => p.t0 - q.t0);
  let t = run.a - (len ? T : 0);
  const end = run.b + T;
  for (const h of holes) {
    box(brick, t, h.t0, 0, H, -T, 0);
    if (h.y0) {
      box(brick, h.t0, h.t1, 0, h.y0, -T, 0);
      box(stone, h.t0 - 0.12, h.t1 + 0.12, h.y0 - 0.12, h.y0, -T - 0.09, 0.08);
      // segmental arch: voussoirs over a shallow curve
      const N = 14, mid = (h.t0 + h.t1) / 2, half = (h.t1 - h.t0) / 2, rise = 0.62;
      const yAt = (x: number) => h.spring + rise * (1 - ((x - mid) / half) ** 2);
      for (let j = 0; j < N; j++) {
        const x0 = h.t0 + ((h.t1 - h.t0) * j) / N, x1 = h.t0 + ((h.t1 - h.t0) * (j + 1)) / N;
        const y0 = yAt(x0), y1 = yAt(x1);
        for (const [d, o] of [[0, inward], [-T, outward]] as [number, P3][]) {
          brick.poly([at(x0, y0, d), at(x1, y1, d), at(x1, H, d), at(x0, H, d)], o);
          const e = d === 0 ? 0.012 : -0.012;
          brick.poly([at(x0, y0, d + e), at(x1, y1, d + e), at(x1, y1 + 0.275, d + e), at(x0, y0 + 0.275, d + e)], o, 0.5, j % 2 ? 0.86 : 0.94);
        }
        brick.poly([at(x0, y0, -T), at(x1, y1, -T), at(x1, y1, 0), at(x0, y0, 0)], [0, -1, 0], 0.5, 0.7);
        iron.rail(at(x0, y0 - 0.04, -0.2), at(x1, y1 - 0.04, -0.2), 0.09, 0.08, IRON);
      }
      const top = h.spring + rise;
      glass.poly([at(h.t0, h.y0, -0.2), at(h.t1, h.y0, -0.2), at(h.t1, h.spring, -0.2), at(mid, top, -0.2), at(h.t0, h.spring, -0.2)], inward, 0.5);
      for (let j = 0; j <= 4; j++) { const x = h.t0 + 0.03 + ((h.t1 - h.t0 - 0.06) * j) / 4; iron.rail(at(x, h.y0, -0.2), at(x, yAt(x) - 0.03, -0.2), j % 4 ? 0.045 : 0.08, j % 4 ? 0.045 : 0.08, IRON); }
      for (let y = h.y0 + 0.03; y < h.spring + 0.2; y += 0.68) iron.rail(at(h.t0, y, -0.2), at(h.t1, y, -0.2), 0.045, 0.045, IRON);
    } else box(brick, h.t0, h.t1, h.spring, H, -T, 0);
    t = h.t1;
  }
  box(brick, t, end, 0, H, -T, 0);
  // brick piers and the steel eaves beam
  for (let q = run.a + 4; q < run.b - 1; q += 5) if (!holes.some((h) => q > h.t0 - 0.5 && q < h.t1 + 0.5) && !blocked(q - 0.4, q + 0.4)) box(brick, q - 0.24, q + 0.24, 0, H - 0.4, 0, 0.13, 0.5, 0.97);
  iron.rail(at(run.a - T, H - 0.13, 0.12), at(run.b + T, H - 0.13, 0.12), 0.2, 0.42, IRON);
  iron.rail(at(run.a - T - 0.1, H + 0.02, -T - 0.05), at(run.b + T + 0.1, H + 0.02, -T - 0.05), 0.26, 0.2, IRON);

  // ---------- roof
  const y = (d: number) => H + 0.12 + PITCH * (d + T);
  type Bay = { slate: Faces; soffit: Faces; timber: Joinery; glass: Faces };
  const bay = (): Bay => ({ slate: new Faces(), soffit: new Faces(), timber: new Joinery(), glass: new Faces() });
  const O = -T - 0.32; // eaves overhang
  // trusses land on a regular pitch, clear of both corners
  const n = Math.max(1, Math.round((len - 2 * ROOF_D) / 4.6));
  const step = (len - 2 * ROOF_D) / n;
  const trusses = len > 2 * ROOF_D + 1 ? Array.from({ length: n + 1 }, (_, i) => run.a + ROOF_D + i * step) : [run.a + len / 2];
  const strip = (b: Bay, t0: number, t1: number, lim0: number, lim1: number, light: boolean) => {
    // a roof panel between t0 and t1; lim = how far in it reaches at each side
    const quad = (f: Faces, d0: number, d1: number, off: number, out: P3, u0 = t0, u1 = t1, uv = 0.5, tint = 1) => {
      const cl = (u: number, d: number) => Math.min(d, lim0 + ((lim1 - lim0) * (u - t0)) / (t1 - t0));
      const e0 = cl(u0, d1), e1 = cl(u1, d1);
      if (e0 <= d0 && e1 <= d0) return;
      const pts = [at(u0, y(d0) + off, d0), at(u1, y(d0) + off, d0), at(u1, y(Math.max(d0, e1)) + off, Math.max(d0, e1)), at(u0, y(Math.max(d0, e0)) + off, Math.max(d0, e0))];
      // drop a degenerate corner on mitred triangles
      const uniq = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) > 1e-3);
      if (uniq.length > 2) f.poly(uniq, out, uv, tint);
    };
    const under: P3 = [-nx * PITCH, -1, -nz * PITCH], over: P3 = [nx * PITCH, 1, nz * PITCH];
    if (!light) {
      quad(b.slate, O, ROOF_D, 0.17, over, t0, t1, 0.5);
      quad(b.soffit, O, ROOF_D, 0.02, under, t0, t1, 0.5);
    } else {
      const a = 1.25, z = ROOF_D - 0.42, m = 0.42;
      for (const [f, off, out] of [[b.slate, 0.17, over], [b.soffit, 0.02, under]] as [Faces, number, P3][]) {
        quad(f, O, a, off, out); quad(f, z, ROOF_D, off, out);
        quad(f, a, z, off, out, t0, t0 + m); quad(f, a, z, off, out, t1 - m, t1);
      }
      // white reveal around the light
      const g = (u: number, d: number, off: number) => at(u, y(d) + off, d);
      const L = t0 + m, R = t1 - m;
      b.soffit.poly([g(L, a, 0.02), g(R, a, 0.02), g(R, a, 0.3), g(L, a, 0.3)], [-nx, 0, -nz], 0.5, 1.05);
      b.soffit.poly([g(L, z, 0.02), g(R, z, 0.02), g(R, z, 0.3), g(L, z, 0.3)], [nx, 0, nz], 0.5, 1.05);
      const s: P3 = run.dir === 0 ? [1, 0, 0] : [0, 0, 1];
      b.soffit.poly([g(L, a, 0.02), g(L, z, 0.02), g(L, z, 0.3), g(L, a, 0.3)], s, 0.5, 1.05);
      b.soffit.poly([g(R, a, 0.02), g(R, z, 0.02), g(R, z, 0.3), g(R, a, 0.3)], [-s[0], 0, -s[2]], 0.5, 1.05);
      b.glass.poly([g(L, a, 0.26), g(R, a, 0.26), g(R, z, 0.26), g(L, z, 0.26)], over, 0.5);
      for (const d of [a, z]) b.timber.rail(g(L, d, 0.27), g(R, d, 0.27), 0.13, 0.13, IRON);
      for (const u of [L, R]) b.timber.rail(g(u, a, 0.27), g(u, z, 0.27), 0.13, 0.13, IRON);
      const cols = Math.max(2, Math.round((R - L) / 0.95));
      for (let i = 1; i < cols; i++) b.timber.rail(g(L + ((R - L) * i) / cols, a, 0.26), g(L + ((R - L) * i) / cols, z, 0.26), 0.035, 0.05, IRON);
      for (let i = 1; i < 3; i++) b.timber.rail(g(L, a + ((z - a) * i) / 3, 0.26), g(R, a + ((z - a) * i) / 3, 0.26), 0.035, 0.05, IRON);
    }
    // purlins, ridge edge and wall plate
    const reach = Math.min(lim0, lim1);
    if (reach > 0.3 || lim0 !== lim1) {
      for (const d of [0.35, ROOF_D - 0.1]) {
        let u0 = t0, u1 = t1;
        if (lim0 < d && lim1 < d) continue;
        if (lim0 < d) u0 = t0 + ((t1 - t0) * (d - lim0)) / (lim1 - lim0);
        if (lim1 < d) u1 = t0 + ((t1 - t0) * (d - lim0)) / (lim1 - lim0);
        b.timber.rail(at(u0, y(d) - 0.08, d), at(u1, y(d) - 0.08, d), d > 1 ? 0.2 : 0.17, d > 1 ? 0.3 : 0.2, TIMBER);
      }
    }
  };
  const truss = (j: Joinery, u: number) => {
    const c = H - 0.12;
    j.rail(at(u, c, 0.1), at(u, c, ROOF_D + 0.45), 0.24, 0.27, TIMBER);
    j.rail(at(u, y(O) - 0.12, O), at(u, y(ROOF_D + 0.18) - 0.12, ROOF_D + 0.18), 0.23, 0.25, TIMBER);
    j.rail(at(u, c, ROOF_D - 0.35), at(u, y(ROOF_D - 0.35) - 0.2, ROOF_D - 0.35), 0.2, 0.21, TIMBER_D);
    j.rail(at(u, c + 0.08, ROOF_D - 0.5), at(u, y(1.75) - 0.2, 1.75), 0.15, 0.17, TIMBER_D);
    j.rail(at(u, c, ROOF_D - 0.35), at(u, c, ROOF_D - 0.34), 0.27, 0.3, TIMBER_D);
  };
  const make = (b: Bay, name: string) => {
    const roof = [b.slate.build('slate ' + name, scene, root, mats.get('slate')), b.soffit.build('soffit ' + name, scene, root, mats.get('soffit')), b.timber.build('roof timber ' + name, scene, root, mats)];
    const gl = b.glass.build('skylight ' + name, scene, root, mats.get('glass'));
    gl.receiveShadows = false;
    return { solid: [roof[0], roof[2]], all: [...roof, gl] };
  };
  const main = bay();
  for (let i = 0; i < trusses.length; i++) {
    truss(main.timber, trusses[i]);
    if (i) strip(main, trusses[i - 1], trusses[i], ROOF_D, ROOF_D, true);
  }
  const out: RunMeshes = { nx, nz, always: [], ends: [], solid: [], holes, trusses };
  const bm = brick.build('brickwork', scene, root, mats.get('stock')), im = iron.build('ironwork', scene, root, mats), sm = stone.build('sills', scene, root, mats.get('stone')), gm = glass.build('panes', scene, root, mats.get('glass'));
  gm.receiveShadows = false;
  const m = make(main, 'main');
  out.always.push(bm, im, sm, gm, ...m.all);
  out.solid.push(bm, im, ...m.solid);
  // end bays: a full-depth gable where the neighbour is cut away, a mitre where it stands
  for (const s of [0, 1]) {
    const u0 = s ? trusses[trusses.length - 1] : run.a, u1 = s ? run.b : trusses[0];
    const open = bay(), mit = bay();
    const oa = s ? u0 : u0 - T - 0.2, ob = s ? u1 + T + 0.2 : u1;
    strip(open, oa, ob, ROOF_D, ROOF_D, false);
    const g = s ? ob - 0.1 : oa + 0.1;
    open.timber.rail(at(g, y(O) - 0.06, O), at(g, y(ROOF_D) - 0.06, ROOF_D), 0.22, 0.3, TIMBER);
    const mid = (oa + ob) / 2;
    open.timber.rail(at(mid, y(0) - 0.08, 0), at(mid, y(ROOF_D) - 0.08, ROOF_D), 0.15, 0.2, TIMBER);
    // gable rake capping
    open.timber.rail(at(s ? ob : oa, y(O) + 0.12, O), at(s ? ob : oa, y(ROOF_D) + 0.12, ROOF_D), 0.16, 0.16, IRON);
    const reach = Math.abs(u1 - u0);
    strip(mit, u0 - (s ? 0 : 0), u1, s ? reach : 0, s ? 0 : reach, false);
    // hip rafter up the mitre, and the eaves return
    const c = s ? run.b : run.a, sg = s ? -1 : 1;
    mit.timber.rail(at(c, y(0) - 0.05, 0), at(c + sg * ROOF_D, y(ROOF_D) - 0.05, ROOF_D), 0.24, 0.28, TIMBER);
    mit.slate.poly([at(c, y(0) + 0.17, 0), at(c - sg * (T + 0.32), y(O) + 0.17, O), at(c, y(O) + 0.17, O)], [nx * PITCH, 1, nz * PITCH]);
    const A = make(open, 'gable'), B = make(mit, 'mitre');
    const e = run.dir === 0 ? { nx: s ? 1 : -1, nz: 0 } : { nx: 0, nz: s ? 1 : -1 };
    out.ends.push({ ...e, open: A.all, mitred: B.all });
    out.solid.push(...A.solid, ...B.solid);
  }
  return out;
}
