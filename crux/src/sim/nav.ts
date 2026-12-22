// Navigation grid (0.5 m cells) with edge blockers for walls/partitions,
// A* with octile heuristic and string-pulled paths, plus a crowd density map.
export const NAV_RES = 0.5;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

class Heap {
  private a: number[] = []; private f: Float32Array;
  constructor(size: number) { this.f = new Float32Array(size); }
  reset() { this.a.length = 0; }
  get size() { return this.a.length; }
  push(n: number, f: number) {
    this.f[n] = f; const a = this.a; a.push(n);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (this.f[a[p]] <= f) break; a[i] = a[p]; i = p; }
    a[i] = n;
  }
  pop() {
    const a = this.a; const top = a[0]; const last = a.pop()!;
    if (a.length) {
      let i = 0; const f = this.f[last];
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i; let mf = f;
        if (l < a.length && this.f[a[l]] < mf) { m = l; mf = this.f[a[l]]; }
        if (r < a.length && this.f[a[r]] < mf) { m = r; }
        if (m === i) break;
        a[i] = a[m]; i = m;
      }
      a[i] = last;
    }
    return top;
  }
}

export class NavGrid {
  w: number; h: number;
  blocked: Uint8Array;      // 1 = solid
  cost: Float32Array;       // extra traversal cost (e.g. mats, busy cells)
  floorY: Float32Array;     // standing height (mats)
  /** blocks between cell (x,z) and (x+1,z) */
  bx: Uint8Array;
  /** blocks between cell (x,z) and (x,z+1) */
  bz: Uint8Array;
  density: Float32Array;    // agents per nav cell (smoothed)
  /** the strip behind a counter: fine for whoever works there, no short cut for anyone else */
  staffOnly: Uint8Array;
  /** exact outlines of everything solid, so a body keeps its width clear of them (x0, z0, x1, z1) */
  private solids: number[][] = []; private near = new Map<number, number[][]>();
  private g: Float32Array; private came: Int32Array; private stamp: Uint32Array; private closed: Uint32Array; private cur = 1;
  private heap: Heap;
  version = 0;

  constructor(lotW: number, lotH: number) {
    this.w = Math.round(lotW / NAV_RES); this.h = Math.round(lotH / NAV_RES);
    const n = this.w * this.h;
    this.blocked = new Uint8Array(n); this.cost = new Float32Array(n); this.floorY = new Float32Array(n);
    this.bx = new Uint8Array(n); this.bz = new Uint8Array(n); this.density = new Float32Array(n); this.staffOnly = new Uint8Array(n);
    this.g = new Float32Array(n); this.came = new Int32Array(n); this.stamp = new Uint32Array(n); this.closed = new Uint32Array(n);
    this.heap = new Heap(n);
  }
  clear() { this.blocked.fill(0); this.cost.fill(0); this.floorY.fill(0); this.bx.fill(0); this.bz.fill(0); this.staffOnly.fill(0); this.solids = []; this.near.clear(); this.version++; }
  addSolid(x0: number, z0: number, x1: number, z1: number) {
    const s = [Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]; this.solids.push(s);
    for (let z = Math.floor(s[1] - 0.4); z <= Math.floor(s[3] + 0.4); z++) for (let x = Math.floor(s[0] - 0.4); x <= Math.floor(s[2] + 0.4); x++) { const k = z * 4096 + x; let l = this.near.get(k); if (!l) this.near.set(k, (l = [])); l.push(s); }
  }
  /** Where somebody of this radius ends up if they can't be inside anything: shoved out sideways, never through a wall. */
  clearOf(x: number, z: number, r: number): [number, number] {
    let nx = x, nz = z;
    for (let pass = 0; pass < 2; pass++) {
      const l = this.near.get(Math.floor(nz) * 4096 + Math.floor(nx)); if (!l) break;
      let px = 0, pz = 0, n = 0;
      for (const s of l) {
        const cx = Math.max(s[0], Math.min(s[2], nx)), cz = Math.max(s[1], Math.min(s[3], nz)), dx = nx - cx, dz = nz - cz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d > 1e-4) { px += (dx / d) * (r - d); pz += (dz / d) * (r - d); n++; continue; }
        // right inside: out by the nearest side
        const e = [nx - s[0], s[2] - nx, nz - s[1], s[3] - nz], i = e.indexOf(Math.min(...e));
        if (i < 2) px += (i ? 1 : -1) * (e[i] + r); else pz += (i === 3 ? 1 : -1) * (e[i] + r); n++;
      }
      if (!n) break;
      nx += px; nz += pz;
    }
    return [nx, nz];
  }
  idx(x: number, z: number) { return z * this.w + x; }
  cellOf(wx: number, wz: number) { return [Math.floor(wx / NAV_RES), Math.floor(wz / NAV_RES)] as const; }
  inside(x: number, z: number) { return x >= 0 && z >= 0 && x < this.w && z < this.h; }
  walkable(x: number, z: number) { return this.inside(x, z) && !this.blocked[this.idx(x, z)]; }
  walkableW(wx: number, wz: number) { const [x, z] = this.cellOf(wx, wz); return this.walkable(x, z); }
  heightAt(wx: number, wz: number) { const [x, z] = this.cellOf(wx, wz); return this.inside(x, z) ? this.floorY[this.idx(x, z)] : 0; }

  blockRectW(x0: number, z0: number, x1: number, z1: number, v = 1) {
    const a = Math.max(0, Math.floor(x0 / NAV_RES + 1e-4)), b = Math.min(this.w, Math.ceil(x1 / NAV_RES - 1e-4));
    const c = Math.max(0, Math.floor(z0 / NAV_RES + 1e-4)), d = Math.min(this.h, Math.ceil(z1 / NAV_RES - 1e-4));
    for (let z = c; z < d; z++) for (let x = a; x < b; x++) this.blocked[z * this.w + x] = v;
  }
  setRectW(arr: Float32Array, x0: number, z0: number, x1: number, z1: number, v: number) {
    const a = Math.max(0, Math.floor(x0 / NAV_RES + 1e-4)), b = Math.min(this.w, Math.ceil(x1 / NAV_RES - 1e-4));
    const c = Math.max(0, Math.floor(z0 / NAV_RES + 1e-4)), d = Math.min(this.h, Math.ceil(z1 / NAV_RES - 1e-4));
    for (let z = c; z < d; z++) for (let x = a; x < b; x++) arr[z * this.w + x] = v;
  }
  /** Block a 1 m grid edge. dir 0: edge along x at world z (between z-1 and z); dir 1: edge along z at world x. */
  blockEdge1m(x: number, z: number, dir: 0 | 1) {
    const k = 1 / NAV_RES;
    if (dir === 0) { const nz = z * k - 1; if (nz < 0 || nz >= this.h) return; for (let i = 0; i < k; i++) { const nx = x * k + i; if (nx < this.w) this.bz[nz * this.w + nx] = 1; } }
    else { const nx = x * k - 1; if (nx < 0 || nx >= this.w) return; for (let i = 0; i < k; i++) { const nz = z * k + i; if (nz < this.h) this.bx[nz * this.w + nx] = 1; } }
  }
  canStep(x: number, z: number, dx: number, dz: number): boolean {
    const nx = x + dx, nz = z + dz;
    if (!this.walkable(nx, nz)) return false;
    if (dx === 1 && this.bx[this.idx(x, z)]) return false;
    if (dx === -1 && this.bx[this.idx(nx, z)]) return false;
    if (dz === 1 && this.bz[this.idx(x, z)]) return false;
    if (dz === -1 && this.bz[this.idx(x, nz)]) return false;
    if (dx && dz) return this.canStep(x, z, dx, 0) && this.canStep(x, z, 0, dz) && this.canStep(x + dx, z, 0, dz) && this.canStep(x, z + dz, dx, 0);
    return true;
  }

  /** Is there a wall between two nearby points? Furniture doesn't count. */
  cuts(ax: number, az: number, bx: number, bz: number) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2));
    let [x, z] = this.cellOf(ax, az);
    for (let i = 1; i <= n; i++) {
      const [nx, nz] = this.cellOf(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n);
      if (nx === x && nz === z) continue;
      if (this.inside(x, z) && this.inside(nx, nz)) {
        const ex = Math.min(x, nx), ez = Math.min(z, nz), side = (r: number) => nx !== x && this.bx[this.idx(ex, r)] === 1, ahead = (c: number) => nz !== z && this.bz[this.idx(c, ez)] === 1;
        // across a corner, both ways round have to be shut
        if (nx !== x && nz !== z ? (side(z) || ahead(nx)) && (ahead(x) || side(nz)) : side(z) || ahead(x)) return true;
      }
      x = nx; z = nz;
    }
    return false;
  }

  nearestWalkable(wx: number, wz: number, maxR = 8): [number, number] | null {
    const [cx, cz] = this.cellOf(wx, wz);
    if (this.walkable(cx, cz)) return [cx, cz];
    // spread out through furniture but never through a wall, so nobody steps off a seat into the next room
    const n = 2 * maxR + 1, seen = new Uint8Array(n * n), list = [cx, cz]; seen[maxR * n + maxR] = 1;
    let best: [number, number] | null = null, bd = Infinity;
    for (let q = 0; q < list.length; q += 2) {
      const x = list[q], z = list[q + 1];
      if (this.walkable(x, z)) { const d = Math.max(Math.abs(x - cx), Math.abs(z - cz)) + 0.01 * Math.hypot((x + 0.5) * NAV_RES - wx, (z + 0.5) * NAV_RES - wz); if (d < bd) { bd = d; best = [x, z]; } }
      for (const [dx, dz] of STEPS) {
        const nx = x + dx, nz = z + dz, ox = nx - cx + maxR, oz = nz - cz + maxR;
        if (ox < 0 || oz < 0 || ox >= n || oz >= n || !this.inside(nx, nz) || seen[oz * n + ox]) continue;
        if (this.inside(x, z) && (dx ? this.bx[this.idx(Math.min(x, nx), z)] : this.bz[this.idx(x, Math.min(z, nz))])) continue;
        seen[oz * n + ox] = 1; list.push(nx, nz);
      }
    }
    return best;
  }

  /** A* path in world coordinates (flattened x,z pairs). Returns null if unreachable. */
  findPath(sx: number, sz: number, tx: number, tz: number, maxNodes = 30000, staff = false): number[] | null {
    const s = this.nearestWalkable(sx, sz, 4), t = this.nearestWalkable(tx, tz, 6);
    if (!s || !t) return null;
    const W = this.w;
    const start = s[1] * W + s[0], goal = t[1] * W + t[0];
    const tIn = this.walkableW(tx, tz);
    const fx = tIn ? tx : (t[0] + 0.5) * NAV_RES, fz = tIn ? tz : (t[1] + 0.5) * NAV_RES;
    if (start === goal) return [fx, fz];
    const cur = ++this.cur;
    const heap = this.heap; heap.reset();
    this.g[start] = 0; this.stamp[start] = cur; this.came[start] = -1;
    const hx = t[0], hz = t[1];
    const H = (x: number, z: number) => { const dx = Math.abs(x - hx), dz = Math.abs(z - hz); return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz); };
    heap.push(start, H(s[0], s[1]));
    let expanded = 0;
    while (heap.size) {
      const n = heap.pop();
      if (n === goal) break;
      if (this.closed[n] === cur) continue;
      this.closed[n] = cur;
      if (++expanded > maxNodes) return null;
      const x = n % W, z = (n / W) | 0;
      const gn = this.g[n];
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        if (!this.canStep(x, z, dx, dz)) continue;
        const m = n + dz * W + dx;
        if (this.closed[m] === cur) continue;
        const step = (dx && dz ? Math.SQRT2 : 1) * (1 + this.cost[m] + this.density[m] * 0.6 + (staff || !this.staffOnly[m] ? 0 : 30));
        const ng = gn + step;
        if (this.stamp[m] !== cur || ng < this.g[m]) {
          this.stamp[m] = cur; this.g[m] = ng; this.came[m] = n;
          heap.push(m, ng + H(x + dx, z + dz));
        }
      }
    }
    if (this.stamp[goal] !== cur) return null;
    const cells: number[] = [];
    for (let n = goal; n !== -1; n = this.came[n]) cells.push(n);
    cells.reverse();
    // string pulling
    const out: number[] = [];
    let anchor = 0;
    const mid = (c: number) => [((c % W) + 0.5) * NAV_RES, (((c / W) | 0) + 0.5) * NAV_RES] as const;
    for (let i = 2; i < cells.length; i++) {
      const p = mid(cells[anchor]), q = mid(cells[i]);
      if (!this.lineClear(cells[anchor], cells[i]) || this.cuts(p[0], p[1], q[0], q[1])) {
        anchor = i - 1;
        const c = cells[anchor];
        out.push(((c % W) + 0.5) * NAV_RES, (((c / W) | 0) + 0.5) * NAV_RES);
      }
    }
    out.push(fx, fz);
    // starting close to a wall, step clear of it before setting off round the corner
    if (this.cuts(sx, sz, out[0], out[1])) out.unshift(...mid(start));
    return out;
  }

  /** Grid line-of-sight between two cells (conservative supercover). */
  lineClear(a: number, b: number) {
    const W = this.w;
    let x0 = a % W, z0 = (a / W) | 0;
    const x1 = b % W, z1 = (b / W) | 0;
    const dx = Math.abs(x1 - x0), dz = Math.abs(z1 - z0);
    const sx = x0 < x1 ? 1 : -1, sz = z0 < z1 ? 1 : -1;
    let err = dx - dz;
    let guard = 0;
    while (!(x0 === x1 && z0 === z1) && guard++ < 400) {
      const e2 = 2 * err;
      if (e2 > -dz && e2 < dx) {
        // diagonal step: require both orthogonal moves
        if (!this.canStep(x0, z0, sx, 0) || !this.canStep(x0, z0, 0, sz)) return false;
        if (!this.canStep(x0, z0, sx, sz)) return false;
        err -= dz; err += dx; x0 += sx; z0 += sz;
      } else if (e2 > -dz) { if (!this.canStep(x0, z0, sx, 0)) return false; err -= dz; x0 += sx; }
      else { if (!this.canStep(x0, z0, 0, sz)) return false; err += dx; z0 += sz; }
      if (this.cost[z0 * W + x0] > 0.5) return false;
    }
    return true;
  }
}
