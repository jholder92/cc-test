// Baked global illumination for the diorama.
//
// The gym is voxelised (0.5 m) whenever the layout changes. From a 1 m lattice of
// probes we trace rays through the voxels, pick up sky light and sunlit plywood,
// floor, brick and mats, and store the incoming light as first-order spherical
// harmonics in three small 3D textures (one per colour channel: xyz = directional
// part, w = average). A second pass re-lights the hits from the first pass, so light
// bounces twice. Every PBR material then reads the volume through a material plugin
// in place of a flat ambient term: plywood warms the floor, corners fall off softly,
// overhangs darken underneath.
import {
  Constants,
  MaterialPluginBase,
  PBRMaterial,
  RawTexture3D,
  RegisterMaterialPlugin,
  ShaderLanguage,
  Texture,
  ToHalfFloat,
  type AbstractEngine,
  type BaseTexture,
  type Material,
  type Scene,
  type SubMesh,
  type UniformBuffer,
} from '@babylonjs/core';

export type RGB = [number, number, number];
const CELL = 0.5;

/** Solid voxels with a diffuse colour each. */
export class Voxels {
  nx: number; ny: number; nz: number;
  mat: Uint8Array;
  palette: RGB[] = [[0, 0, 0]];
  constructor(public x0: number, public y0: number, public z0: number, x1: number, y1: number, z1: number) {
    // even counts, so a probe always sits on a voxel corner
    this.nx = 2 * Math.ceil(x1 - x0); this.ny = 2 * Math.ceil(y1 - y0); this.nz = 2 * Math.ceil(z1 - z0);
    this.mat = new Uint8Array(this.nx * this.ny * this.nz);
  }
  colour(c: RGB) { this.palette.push(c); return this.palette.length - 1; }
  set(x: number, y: number, z: number, m: number) {
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((y - this.y0) / CELL), k = Math.floor((z - this.z0) / CELL);
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return;
    this.mat[(k * this.ny + j) * this.nx + i] = m;
  }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, m: number) {
    for (let z = z0 + 0.05; z < z1; z += CELL) for (let y = y0 + 0.05; y < y1; y += CELL) for (let x = x0 + 0.05; x < x1; x += CELL) this.set(x, y, z, m);
  }
}

export interface Sunlight { dir: [number, number, number]; sun: RGB; sky: RGB; horizon: RGB }
/** A downlight: position in metres and strength. */
export interface Lamp { x: number; y: number; z: number; power: number; /** how narrow the beam is, 0..0.9 */ tight?: number }

class Volume {
  enabled = false;
  min = [0, 0, 0];
  inv = [1, 1, 1];
  size = [1, 1, 1];
  tint: RGB = [1, 1, 1];
  /** colour and strength of the gym's own lamps */
  lamp: RGB = [0, 0, 0];
  /** open-air light away from the building: from above, and off the ground */
  up: RGB = [0.8, 0.86, 0.95];
  down: RGB = [0.3, 0.3, 0.3];
  /** red, green, blue, then the lamps on their own */
  tex: RawTexture3D[] = [];
}

/** What shiny surfaces see: a cube map of the gym taken from its middle. */
export const mirror = {
  tex: null as BaseTexture | null,
  blank: null as BaseTexture | null,
  /** off while the cube itself is being drawn */
  on: false,
  pos: [0, 2, 0], min: [0, 0, 0], max: [1, 1, 1],
};
const volume = new Volume();
/** Baked light and reflections belong to one gym's graphics context. Forget them all when it closes, or the next gym opens in the dark. */
export function forgetLight() {
  for (const t of volume.tex) t.dispose();
  Object.assign(volume, new Volume());
  Object.assign(mirror, { tex: null, blank: null, on: false, pos: [0, 2, 0], min: [0, 0, 0], max: [1, 1, 1] });
}

const RAYS = 96;
const dirs: number[] = [];
for (let i = 0; i < RAYS; i++) {
  const y = 1 - (2 * i + 1) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  dirs.push(Math.cos(a) * r, y, Math.sin(a) * r);
}

/** Trace the volume. Yields regularly so a rebuild can be spread over frames. */
function* bake(v: Voxels, L: Sunlight, lamps: Lamp[]): Generator<void, { d: Float32Array[]; n: number[] }> {
  const { nx, ny, nz, mat, palette } = v;
  const at = (i: number, j: number, k: number) => mat[(k * ny + j) * nx + i];
  const sl = Math.hypot(...L.dir), sd = L.dir.map((c) => -c / sl);
  let hi = 0, hj = 0, hk = 0, axis = 0;
  // DDA through the voxels. Returns the material hit (0 = left the grid).
  const march = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
    let i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const ax = Math.abs(1 / (dx || 1e-9)), ay = Math.abs(1 / (dy || 1e-9)), az = Math.abs(1 / (dz || 1e-9));
    let tx = (dx > 0 ? i + 1 - x : x - i) * ax, ty = (dy > 0 ? j + 1 - y : y - j) * ay, tz = (dz > 0 ? k + 1 - z : z - k) * az;
    for (;;) {
      if (tx < ty && tx < tz) { i += si; tx += ax; axis = 0; } else if (ty < tz) { j += sj; ty += ay; axis = 1; } else { k += sk; tz += az; axis = 2; }
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 0;
      const m = at(i, j, k);
      if (m) { hi = i; hj = j; hk = k; return m; }
    }
  };
  // sunlight reaching each air voxel, cached
  const sunSeen = new Int8Array(nx * ny * nz).fill(-1);
  const sunAt = (i: number, j: number, k: number) => {
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return 1;
    const o = (k * ny + j) * nx + i;
    if (sunSeen[o] < 0) sunSeen[o] = march(i + 0.5, j + 0.5, k + 0.5, sd[0], sd[1], sd[2]) ? 0 : 1;
    return sunSeen[o];
  };
  const px = nx / 2 + 1, py = ny / 2 + 1, pz = nz / 2 + 1, count = px * py * pz;
  let prev: Float32Array[] | null = null;
  let out: Float32Array[] = [];
  for (let pass = 0; pass < 2; pass++) {
    out = [0, 1, 2].map(() => new Float32Array(count * 4));
    const valid = new Uint8Array(count);
    for (let c = 0; c < pz; c++) {
      for (let b = 0; b < py; b++) for (let a = 0; a < px; a++) {
        const o = (c * py + b) * px + a;
        // start from an open voxel around the lattice point
        let sx = -1, sy = 0, sz = 0;
        for (let q = 0; q < 8 && sx < 0; q++) {
          const i = 2 * a - (q & 1), j = 2 * b - (q & 2 ? 1 : 0), k = 2 * c - (q & 4 ? 1 : 0);
          if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) continue;
          if (!at(i, j, k)) { sx = i + 0.5; sy = j + 0.5; sz = k + 0.5; }
        }
        if (sx < 0) continue;
        valid[o] = 1;
        const sum = new Float64Array(12);
        for (let r = 0; r < RAYS; r++) {
          const dx = dirs[3 * r], dy = dirs[3 * r + 1], dz = dirs[3 * r + 2];
          const m = march(sx, sy, sz, dx, dy, dz);
          let R: number, G: number, B: number;
          if (!m) {
            const h = Math.max(0, Math.min(1, dy * 1.6 + 0.25));
            R = L.horizon[0] + (L.sky[0] - L.horizon[0]) * h; G = L.horizon[1] + (L.sky[1] - L.horizon[1]) * h; B = L.horizon[2] + (L.sky[2] - L.horizon[2]) * h;
          } else {
            const nX = axis === 0 ? (dx > 0 ? -1 : 1) : 0, nY = axis === 1 ? (dy > 0 ? -1 : 1) : 0, nZ = axis === 2 ? (dz > 0 ? -1 : 1) : 0;
            const f = Math.max(0, nX * sd[0] + nY * sd[1] + nZ * sd[2]);
            const s = f > 0 ? f * sunAt(hi + nX, hj + nY, hk + nZ) : 0;
            let er = L.sun[0] * s, eg = L.sun[1] * s, eb = L.sun[2] * s;
            if (prev) {
              const qa = Math.min(px - 1, Math.max(0, Math.round((hi + 0.5 + nX) / 2))), qb = Math.min(py - 1, Math.max(0, Math.round((hj + 0.5 + nY) / 2))), qc = Math.min(pz - 1, Math.max(0, Math.round((hk + 0.5 + nZ) / 2)));
              const w = ((qc * py + qb) * px + qa) * 4;
              const e = (t: Float32Array) => Math.max(0, t[w + 3] + 0.667 * (t[w] * nX + t[w + 1] * nY + t[w + 2] * nZ));
              er += e(prev[0]); eg += e(prev[1]); eb += e(prev[2]);
            } else { er += 0.3 * L.sky[0]; eg += 0.3 * L.sky[1]; eb += 0.3 * L.sky[2]; }
            const p = palette[m];
            R = p[0] * er; G = p[1] * eg; B = p[2] * eb;
          }
          for (let ch = 0; ch < 3; ch++) {
            const l = ch === 0 ? R : ch === 1 ? G : B, w = ch * 4;
            sum[w] += l * dx; sum[w + 1] += l * dy; sum[w + 2] += l * dz; sum[w + 3] += l;
          }
        }
        for (let ch = 0; ch < 3; ch++) {
          for (let q = 0; q < 3; q++) out[ch][o * 4 + q] = (sum[ch * 4 + q] * 3) / RAYS;
          out[ch][o * 4 + 3] = sum[ch * 4 + 3] / RAYS;
        }
      }
      yield;
    }
    // bleed light into the lattice points buried in walls, so filtering stays clean
    for (let it = 0; it < 2; it++) {
      const was = valid.slice();
      for (let c = 0; c < pz; c++) for (let b = 0; b < py; b++) for (let a = 0; a < px; a++) {
        const o = (c * py + b) * px + a;
        if (was[o]) continue;
        let n = 0;
        const acc = new Float64Array(12);
        for (const [da, db, dc] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const A = a + da, B = b + db, C = c + dc;
          if (A < 0 || B < 0 || C < 0 || A >= px || B >= py || C >= pz) continue;
          const q = (C * py + B) * px + A;
          if (!was[q]) continue;
          n++;
          for (let ch = 0; ch < 3; ch++) for (let k = 0; k < 4; k++) acc[ch * 4 + k] += out[ch][q * 4 + k];
        }
        if (!n) continue;
        valid[o] = 1;
        for (let ch = 0; ch < 3; ch++) for (let k = 0; k < 4; k++) out[ch][o * 4 + k] = acc[ch * 4 + k] / n;
      }
    }
    prev = out;
  }
  // ---------- the lamps: direct light with real occlusion, then one bounce, in one channel
  const direct = new Float32Array(count * 4), glow = new Float32Array(count * 4);
  const clear = (x: number, y: number, z: number, X: number, Y: number, Z: number) => {
    const d = Math.hypot(X - x, Y - y, Z - z), n = Math.ceil(d * 1.4);
    for (let q = 1; q < n; q++) {
      const t = q / n, i = Math.floor(x + (X - x) * t), j = Math.floor(y + (Y - y) * t), k = Math.floor(z + (Z - z) * t);
      if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && at(i, j, k)) return false;
    }
    return true;
  };
  const LV = lamps.map((l) => ({ x: (l.x - v.x0) / CELL, y: (l.y - v.y0) / CELL, z: (l.z - v.z0) / CELL, p: l.power, tight: l.tight ?? 0.42 }));
  for (let c = 0; c < pz; c++) {
    for (let b = 0; b < py; b++) for (let a = 0; a < px; a++) {
      const o = ((c * py + b) * px + a) * 4;
      const x = 2 * a, y = 2 * b + 0.3, z = 2 * c;
      for (const l of LV) {
        const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = (dx * dx + dy * dy + dz * dz) * CELL * CELL;
        if (d2 > 170 || dy < -1) continue;
        const d = Math.sqrt(d2) + 1e-4, cs = (dy * CELL) / d;
        const cone = Math.max(0, Math.min(1, (cs - l.tight) / (0.94 - l.tight)));
        if (cone <= 0) continue;
        if (!clear(x, y, z, l.x, l.y, l.z)) continue;
        const e = (l.p * cone * cone * (3 - 2 * cone)) / (d2 + 2.5), k = (0.75 * e * CELL) / d;
        direct[o] += k * dx; direct[o + 1] += k * dy; direct[o + 2] += k * dz; direct[o + 3] += 0.25 * e;
      }
    }
    yield;
  }
  for (let c = 0; c < pz; c++) {
    for (let b = 0; b < py; b++) for (let a = 0; a < px; a++) {
      const o = ((c * py + b) * px + a) * 4;
      let sx = 0, sy = 0, sz = 0, sw = 0;
      for (let r = 0; r < RAYS; r += 2) {
        const dx = dirs[3 * r], dy = dirs[3 * r + 1], dz = dirs[3 * r + 2];
        const m = march(2 * a + 0.01, 2 * b + 0.01, 2 * c + 0.01, dx, dy, dz);
        if (!m) continue;
        const nX = axis === 0 ? (dx > 0 ? -1 : 1) : 0, nY = axis === 1 ? (dy > 0 ? -1 : 1) : 0, nZ = axis === 2 ? (dz > 0 ? -1 : 1) : 0;
        const w = ((Math.min(pz - 1, Math.max(0, Math.round((hk + 0.5 + nZ) / 2))) * py + Math.min(py - 1, Math.max(0, Math.round((hj + 0.5 + nY) / 2)))) * px + Math.min(px - 1, Math.max(0, Math.round((hi + 0.5 + nX) / 2)))) * 4;
        const e = Math.max(0, direct[w + 3] + 0.667 * (direct[w] * nX + direct[w + 1] * nY + direct[w + 2] * nZ));
        const p = palette[m], l = e * (0.4 * p[0] + 0.45 * p[1] + 0.15 * p[2]);
        sx += l * dx; sy += l * dy; sz += l * dz; sw += l;
      }
      const f = 2 / RAYS;
      glow[o] = direct[o] + 3 * f * sx; glow[o + 1] = direct[o + 1] + 3 * f * sy; glow[o + 2] = direct[o + 2] + 3 * f * sz; glow[o + 3] = direct[o + 3] + f * sw;
    }
    yield;
  }
  return { d: [...out, glow], n: [px, py, pz] };
}

export class GlobalLight {
  private job: Generator<void, { d: Float32Array[]; n: number[] }> | null = null;
  private vox: Voxels | null = null;
  constructor(private scene: Scene) {}
  get ready() { return volume.enabled; }
  setTint(c: RGB) { volume.tint = c; }
  setLamps(c: RGB) { volume.lamp = c; }
  setOpenAir(up: RGB, down: RGB) { volume.up = up; volume.down = down; }
  get busy() { return !!this.job; }
  /** Called once a finished bake is on the GPU. */
  onDone: (() => void) | null = null;
  /** Begin (or restart) a bake. The first one runs to completion so the gym opens lit. */
  start(v: Voxels, light: Sunlight, lamps: Lamp[] = []) {
    this.vox = v;
    this.job = bake(v, light, lamps);
    if (!volume.enabled) {
      const t = performance.now();
      this.step(Infinity);
      console.info(`[render] first light bake ${Math.round(performance.now() - t)} ms`);
    }
  }
  /** Spend up to `ms` on a pending bake. */
  step(ms = 5) {
    if (!this.job) return;
    const t = performance.now();
    do {
      const r = this.job.next();
      if (r.done) { this.upload(r.value); this.job = null; this.onDone?.(); return; }
    } while (performance.now() - t < ms);
  }
  private upload({ d, n }: { d: Float32Array[]; n: number[] }) {
    const v = this.vox!;
    for (const t of volume.tex) t.dispose();
    volume.tex = d.map((f) => {
      const h = new Uint16Array(f.length);
      for (let i = 0; i < f.length; i++) h[i] = ToHalfFloat(f[i]);
      const t = new RawTexture3D(h, n[0], n[1], n[2], Constants.TEXTUREFORMAT_RGBA, this.scene, false, false, Texture.BILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_HALF_FLOAT);
      t.wrapU = t.wrapV = t.wrapR = Texture.CLAMP_ADDRESSMODE;
      return t;
    });
    volume.min = [v.x0 - 0.5, v.y0 - 0.5, v.z0 - 0.5];
    volume.inv = [1 / n[0], 1 / n[1], 1 / n[2]];
    volume.size = [n[0], n[1], n[2]];
    volume.enabled = true;
  }
  dispose() { for (const t of volume.tex) t.dispose(); volume.tex = []; volume.enabled = false; this.job = null; }
}

const NOISE = `
float gymHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gymNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gymHash(i), gymHash(i + vec2(1.0, 0.0)), f.x), mix(gymHash(i + vec2(0.0, 1.0)), gymHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/**
 * Finish of a surface beyond its texture. Set through `finishOf(material, …)` before first use.
 *   macro: strength of slow, room-sized variation in tone (0..1), so big areas never read as one flat colour
 *   polish: how much that variation also moves the gloss (sealed concrete, damp tarmac)
 *   coat: strength of a clear lacquer layer on top (car paint, resin holds, varnish)
 *   grit: depth of a fine cast texture, for polyurethane holds
 */
export interface SurfaceFinish { macro?: number; polish?: number; coat?: number; grit?: number; scale?: number; /** out in the weather: gets wet, holds snow */ sky?: number; /** how well snow settles, when that differs from `sky` */ snow?: number; /** a person: skin, hair and cloth each take the light differently (needs the gymRest and gymKind attributes) */ folk?: boolean }
/** What has fallen on everything outdoors, 0..1. */
export const ground = { wet: 0, snow: 0 };
const finishes = new WeakMap<Material, SurfaceFinish>();
export function finishOf<T extends Material>(m: T, f: SurfaceFinish) { finishes.set(m, { ...finishes.get(m), ...f }); return m; }

class GIPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, 'GymGI', 190, { GYMGI: false, GYMFOLK: false });
    this._enable(true);
  }
  override isCompatible(l: ShaderLanguage) { return l === ShaderLanguage.GLSL; }
  override getClassName() { return 'GIPlugin'; }
  override prepareDefines(defines: any) { defines.GYMGI = !this.studio; defines.GYMFOLK = !!finishes.get(this._material)?.folk; }
  override getAttributes(a: string[]) { if (finishes.get(this._material)?.folk) a.push('gymRest', 'gymKind'); }
  /** the portrait studio has its own lamps */
  private get studio() { return !!this._material.getScene().metadata?.studio; }
  override isReadyForSubMesh() { return this.studio || volume.enabled; }
  override getSamplers(s: string[]) { s.push('giR', 'giG', 'giB', 'giL', 'giCube'); }
  override getUniforms() {
    return {
      ubo: [
        { name: 'giMin', size: 4, type: 'vec4' },
        { name: 'giInv', size: 4, type: 'vec4' },
        { name: 'giSize', size: 4, type: 'vec4' },
        { name: 'giTint', size: 4, type: 'vec4' },
        { name: 'giLamp', size: 4, type: 'vec4' },
        { name: 'giUp', size: 4, type: 'vec4' },
        { name: 'giDown', size: 4, type: 'vec4' },
        { name: 'giPos', size: 4, type: 'vec4' },
        { name: 'giBoxA', size: 4, type: 'vec4' },
        { name: 'giBoxB', size: 4, type: 'vec4' },
        { name: 'giFinish', size: 4, type: 'vec4' },
        { name: 'giSky', size: 4, type: 'vec4' },
      ],
      fragment: 'uniform vec4 giMin, giInv, giSize, giTint, giLamp, giUp, giDown, giPos, giBoxA, giBoxB, giFinish, giSky;',
    };
  }
  override bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh) {
    if (!volume.enabled || this.studio) return;
    const v4 = (n: string, a: number[], w = 0) => ubo.updateFloat4(n, a[0], a[1], a[2], w);
    const f = finishes.get(this._material) ?? {};
    v4('giMin', volume.min); v4('giInv', volume.inv); v4('giSize', volume.size);
    v4('giTint', volume.tint, mirror.on && mirror.tex ? 1 : 0); v4('giLamp', volume.lamp);
    v4('giUp', volume.up); v4('giDown', volume.down);
    v4('giPos', mirror.pos); v4('giBoxA', mirror.min); v4('giBoxB', mirror.max);
    ubo.updateFloat4('giFinish', f.macro ?? 0, f.polish ?? 0, f.coat ?? 0, f.grit ?? 0);
    ubo.updateFloat4('giSky', ground.wet * (f.sky ?? 0), ground.snow * (f.snow ?? f.sky ?? 0), 0, 0);
    ubo.setTexture('giR', volume.tex[0]);
    ubo.setTexture('giG', volume.tex[1]);
    ubo.setTexture('giB', volume.tex[2]);
    ubo.setTexture('giL', volume.tex[3]);
    ubo.setTexture('giCube', (mirror.on && mirror.tex) || mirror.blank);
  }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: `
#ifdef GYMFOLK
attribute vec3 gymRest;
attribute vec4 gymKind;
varying vec3 vRest;
varying vec4 vKind;
#endif`,
      CUSTOM_VERTEX_MAIN_END: `
#ifdef GYMFOLK
vRest = gymRest;
vKind = gymKind;
#endif`,
    };
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef GYMGI
uniform highp sampler3D giR;
uniform highp sampler3D giG;
uniform highp sampler3D giB;
uniform highp sampler3D giL;
uniform highp samplerCube giCube;
float gymTone = 0.0;
float gymWet = 0.0;
#endif
#if defined(GYMGI) || defined(GYMFOLK)
${NOISE}
#endif
#ifdef GYMFOLK
varying vec3 vRest;
varying vec4 vKind;
float gymStrand = 0.5; vec3 gymComb = vec3(0.0, 1.0, 0.0);
#endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
#ifdef GYMFOLK
{
  float fSkin = vKind.x, fHair = vKind.y, fCloth = clamp(1.0 - vKind.x - vKind.y - vKind.z, 0.0, 1.0);
  float fPix = length(fwidth(vRest));
  // cloth hangs in soft folds, with a knit you only see up close
  vec2 fQ = vec2(vRest.x * 8.0 + vRest.z * 5.0, vRest.y * 9.0 + vRest.x * 3.0);
  float fold = gymNoise(fQ + 3.7) * 0.65 + gymNoise(fQ * 2.1 + 9.2) * 0.35;
  float fKnit = 1.0 - smoothstep(0.0012, 0.003, fPix);
  float knit = sin((vRest.x + vRest.z) * 1250.0) * sin(vRest.y * 1000.0);
  float fH = fCloth * (fold * 0.015 + knit * 0.00022 * fKnit);
  surfaceAlbedo *= 1.0 + fCloth * ((fold - 0.5) * 0.2 + knit * 0.05 * fKnit);
  // hair falls in locks from the crown
  vec2 fD = normalize(vRest.xz + vec2(1e-4, 0.012));
  float lock = gymNoise(fD * 7.0 + vRest.y * 2.0 + 20.0), strand = gymNoise(fD * 26.0 + vRest.y * 5.0 + 40.0);
  gymStrand = mix(lock, strand, 0.45 * (1.0 - smoothstep(0.004, 0.012, fPix)));
  float fCombed = fHair * step(vKind.w, 0.75);
  if (fCombed > 0.5) {
    // hair modelled lock by lock knows which way it's combed (x runs across it, y along it): fine strands, then the bunches they fall in
    float fFar = length(fwidth(vRest.xy));
    float s1 = mix(0.5, gymNoise(vec2(vRest.x * 620.0, vRest.y * 10.0)), 1.0 - smoothstep(0.0009, 0.0028, fFar)), s2 = mix(0.5, gymNoise(vec2(vRest.x * 230.0 + 9.0, vRest.y * 6.0)), 1.0 - smoothstep(0.0025, 0.007, fFar)), s3 = gymNoise(vec2(vRest.x * 80.0 + 31.0, vRest.y * 4.0));
    gymStrand = s1 * 0.42 + s2 * 0.36 + s3 * 0.22;
    fH += gymStrand * 0.0021;
    surfaceAlbedo *= 0.62 + gymStrand * 0.8;
    vec3 fAlong = dFdy(vPositionW) * dFdx(vRest.x) - dFdx(vPositionW) * dFdy(vRest.x);
    gymComb = length(fAlong) > 1e-12 ? normalize(fAlong) : vec3(0.0, 1.0, 0.0);
    // from further off the shine follows the rounded shape instead, so no single face catches it
    vec3 fDown = normalize(vec3(0.0, 1.0, 0.0) - normalW * normalW.y + 1e-4);
    gymComb = normalize(mix(gymComb * (dot(gymComb, fDown) < 0.0 ? -1.0 : 1.0), fDown, smoothstep(0.0012, 0.0045, fFar)) + 1e-5);
  } else {
    fH += fHair * gymStrand * 0.007;
    surfaceAlbedo *= 1.0 + fHair * vKind.w * (gymStrand - 0.5) * 0.75;
  }
  // a little warmth in the cheeks and the tip of the nose
  vec3 fC = vec3(abs(vRest.x), vRest.yz) - vec3(0.071, -0.044, 0.094), fN = vRest - vec3(0.0, -0.037, 0.13);
  float blush = fSkin * vKind.w * max(exp(-dot(fC, fC) * 1500.0), 0.6 * exp(-dot(fN, fN) * 4200.0));
  surfaceAlbedo *= mix(vec3(1.0), vec3(1.12, 0.79, 0.76), 0.62 * blush);
  // tilt the surface to match
  vec3 fX = dFdx(vPositionW), fY = dFdy(vPositionW), fA = cross(fY, normalW), fB = cross(normalW, fX);
  float fDet = dot(fX, fA);
  vec3 fG = sign(fDet) * (dFdx(fH) * fA + dFdy(fH) * fB);
  normalW = normalize(abs(fDet) * normalW - fG);
}
#endif
#ifdef GYMGI
{
  vec3 gM = abs(vNormalW);
  vec2 gP = gM.y > 0.6 ? vPositionW.xz : gM.x > gM.z ? vPositionW.zy : vPositionW.xy;
  if (giFinish.x > 0.0) {
    // room-sized drift, patches and faint wear, laid along whichever way the surface faces
    float n1 = gymNoise(gP * 0.17 + 3.1), n2 = gymNoise(gP * 0.61 + 11.7), n3 = gymNoise(gP * vec2(2.3, 2.1));
    gymTone = (n1 - 0.5) * 1.1 + (n2 - 0.5) * 0.7 + (n3 - 0.5) * 0.3;
    surfaceAlbedo *= 1.0 + giFinish.x * gymTone;
  }
  // weather stays outside
  float gOut = giTint.w > 0.5 ? step(0.0, max(max(giBoxA.x - vPositionW.x, vPositionW.x - giBoxB.x), max(giBoxA.z - vPositionW.z, vPositionW.z - giBoxB.z)) - 0.45) : 1.0;
  if (giSky.x * gOut > 0.0) {
    // damp all over, with standing water where the ground dips
    gymWet = giSky.x * (0.35 + 0.65 * smoothstep(0.52, 0.68, gymNoise(vPositionW.xz * 0.42 + 5.0)) * step(0.6, vNormalW.y));
    surfaceAlbedo *= 1.0 - 0.5 * giSky.x;
  }
  if (giSky.y * gOut > 0.0) {
    // drifts with a crisp, crumbly edge. Each layer is turned so no grid shows through
    vec2 gQ = vPositionW.xz, gR = mat2(0.8, 0.6, -0.6, 0.8) * gQ, gT = mat2(0.36, 0.93, -0.93, 0.36) * gQ;
    float gF = 1.0 - smoothstep(0.03, 0.12, length(fwidth(gQ)));
    float gS = gymNoise(gR * 0.33 + 1.7) * 0.5 + gymNoise(gT * 0.9 + 4.1) * 0.26 + gymNoise(gR * 2.7) * 0.15 + mix(0.5, gymNoise(gT * 9.0), gF) * 0.09;
    float gE = gS - (0.86 - giSky.y * 1.02), gA = max(fwidth(gS), 0.006);
    float gC = smoothstep(-gA, gA, gE) * smoothstep(0.42, 0.6, vNormalW.y);
    // thin and slushy at the rim, deep and bright further in
    vec3 gW = mix(vec3(0.6, 0.66, 0.74), vec3(0.83, 0.87, 0.93), smoothstep(0.0, 0.07, gE)) * (0.96 + 0.08 * gymNoise(gR * 1.3 + 9.0));
    surfaceAlbedo = mix(surfaceAlbedo, gW, gC * 0.95);
  }
  if (giFinish.w > 0.0) {
    // cast grit: only worth drawing while a grain covers more than a pixel
    vec2 gW = fwidth(gP * 95.0);
    float gFade = 1.0 - smoothstep(0.35, 1.0, max(gW.x, gW.y));
    if (gFade > 0.0) {
      vec2 q = gP * 95.0;
      // two sizes of grain, each turned its own way so the grid they come from never shows
      mat2 gR1 = mat2(0.8, 0.6, -0.6, 0.8), gR2 = mat2(0.36, 0.93, -0.93, 0.36) * 1.87;
      vec2 gX1 = q + vec2(0.45, 0.0), gY1 = q + vec2(0.0, 0.45);
      float c0 = gymNoise(gR1 * q) * 0.6 + gymNoise(gR2 * q + 7.3) * 0.4;
      float cx = gymNoise(gR1 * gX1) * 0.6 + gymNoise(gR2 * gX1 + 7.3) * 0.4, cy = gymNoise(gR1 * gY1) * 0.6 + gymNoise(gR2 * gY1 + 7.3) * 0.4;
      vec3 gX = gM.y > 0.6 ? vec3(1.0, 0.0, 0.0) : gM.x > gM.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
      vec3 gY = gM.y > 0.6 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      normalW = normalize(normalW - giFinish.w * gFade * (gX * (cx - c0) + gY * (cy - c0)));
      surfaceAlbedo *= 1.0 - 0.16 * gFade * (0.5 - c0);
    }
  }
}
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef GYMGI
{
  vec3 giN = normalize(normalW);
  vec3 giW = vPositionW + giN * 0.45 - giMin.xyz;
  vec3 giP = giW * giInv.xyz;
  vec4 r0 = texture(giR, giP), g0 = texture(giG, giP), b0 = texture(giB, giP), l0 = texture(giL, giP);
  // beyond the baked box the light settles to open sky
  vec3 giO = max(-giW, giW - giSize.xyz);
  float giFar = smoothstep(-3.5, 1.0, max(giO.x, giO.z));
  vec3 giE = max(vec3(0.0), vec3(r0.w, g0.w, b0.w) + 0.667 * vec3(dot(r0.xyz, giN), dot(g0.xyz, giN), dot(b0.xyz, giN))) * giTint.rgb;
  giE = mix(giE, mix(giDown.rgb, giUp.rgb, giN.y * 0.5 + 0.5), giFar);
  giE += max(0.0, l0.w + 0.667 * dot(l0.xyz, giN)) * giLamp.rgb * (1.0 - giFar);
  finalDiffuse += giE * surfaceAlbedo;
  // ---- what the surface mirrors
  vec3 giV = normalize(vEyePosition.xyz - vPositionW);
  vec3 giM = giN;
#ifdef NORMAL
  // sealed and worn-smooth surfaces mirror from the skin on top, not from every pit in the grain
  if (giFinish.y > 0.0) { vec3 giG = normalize(vNormalW); giG *= sign(dot(giG, giN) + 1e-5); giM = normalize(mix(giG, giN, 0.22)); }
#endif
  vec3 giRf = reflect(-giV, giM);
  float giNV = clamp(dot(giN, giV), 0.0, 1.0);
  vec3 giS = max(vec3(0.0), vec3(r0.w, g0.w, b0.w) + vec3(dot(r0.xyz, giRf), dot(g0.xyz, giRf), dot(b0.xyz, giRf))) * giTint.rgb;
  giS = mix(giS, mix(giDown.rgb, giUp.rgb, smoothstep(-0.2, 0.6, giRf.y)), giFar);
  giS += max(0.0, l0.w + dot(l0.xyz, giRf)) * giLamp.rgb * (1.0 - giFar);
  float giRough = clamp(roughness - giFinish.y * (0.16 + 0.45 * gymTone) - gymWet * 0.95, 0.08, 1.0);
#ifdef GYMFOLK
  giRough = mix(mix(mix(0.92, 0.5, vKind.x), 0.55, vKind.y), 0.38, vKind.z);
#endif
  // fine bumps too small to resolve blur the highlight instead of sparkling
  vec3 giDx = dFdx(giN), giDy = dFdy(giN);
  giRough = sqrt(min(1.0, giRough * giRough + min(0.6, 1.5 * (dot(giDx, giDx) + dot(giDy, giDy)))));
  vec3 giCoat = giS;
  if (giTint.w > 0.5) {
    // indoors the picture is pinned to the walls of the room, so reflections line up with windows
    vec3 bA = (giBoxB.xyz - vPositionW) / giRf, bB = (giBoxA.xyz - vPositionW) / giRf;
    vec3 bM = max(bA, bB);
    vec3 giHit = vPositionW + giRf * max(0.01, min(min(bM.x, bM.y), bM.z)) - giPos.xyz;
    float giIn = step(max(max(giBoxA.x - vPositionW.x, vPositionW.x - giBoxB.x), max(giBoxA.z - vPositionW.z, vPositionW.z - giBoxB.z)), 0.0);
    vec3 giD = mix(giRf, giHit, giIn);
    vec3 giBase = textureLod(giCube, giD, 6.0).rgb;
    // keep the picture's detail but the brightness the light field gives at this very spot
    vec3 giK = clamp((giS + 0.02) / (giBase + 0.02), vec3(0.0), vec3(3.0));
    vec3 giPic = textureLod(giCube, giD, giRough * 5.5).rgb * giK;
    // broad worn floors hold a soft gleam; glass and glaze stay sharp
    giCoat = textureLod(giCube, giD, giFinish.y > 0.7 ? 3.0 : 0.6).rgb * giK;
#ifndef GYMFOLK
    // people take the soft light field: a mirrored room reads as stripes on skin
    giS = mix(giPic, giS, smoothstep(0.75, 1.0, giRough));
#endif
  }
  vec4 giQ = giRough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float giA = min(giQ.x * giQ.x, exp2(-9.28 * giNV)) * giQ.x + giQ.y;
  vec2 giAB = vec2(-1.04, 1.04) * giA + giQ.zw;
  vec3 giF0 = mix(vec3(0.04), max(baseColor, vec3(0.04)), reflectivityOut.metallic);
  finalDiffuse += giS * (giF0 * giAB.x + giAB.y);
  if (giFinish.z > 0.0) {
    float giC = giFinish.z * (0.045 + 0.955 * pow(1.0 - giNV, 5.0));
    finalDiffuse = finalDiffuse * (1.0 - giC) + giCoat * giC;
  }
#ifdef GYMFOLK
  // light soaks into skin and glows at its edges, catches the nap of cloth, and runs in a band round hair
  float fEdge = pow(1.0 - giNV, 3.0), fCl = clamp(1.0 - vKind.x - vKind.y - vKind.z, 0.0, 1.0);
  finalDiffuse += giE * surfaceAlbedo * (vKind.x * (vec3(0.15, 0.075, 0.055) + fEdge * vec3(0.68, 0.48, 0.42)) + fCl * fEdge * 0.85)
    + giE * fEdge * fEdge * vec3(0.05, 0.058, 0.07);
  vec3 fT = normalize(vec3(0.0, 1.0, 0.0) - giN * giN.y + giN * (gymStrand - 0.5) * 0.45 + 1e-4);
  float fS = dot(fT, normalize(giV + normalize(vec3(0.3, 1.0, 0.2))));
  if (vKind.y > 0.5 && vKind.w < 0.75) {
    // two bands of light across the strands: a clear one, and a wider one in the colour of the hair a little further down
    vec3 fL = normalize(giV + normalize(vec3(0.3, 1.0, 0.2))); float fJ = (gymStrand - 0.5) * 0.5;
    float f1 = dot(normalize(gymComb + giN * (0.06 + fJ)), fL), f2 = dot(normalize(gymComb - giN * (0.16 - fJ)), fL);
    finalDiffuse += giE * (pow(max(0.0, 1.0 - f1 * f1), 48.0) * (surfaceAlbedo * 0.5 + 0.035) + pow(max(0.0, 1.0 - f2 * f2), 12.0) * surfaceAlbedo * 0.75);
  } else finalDiffuse += giE * vKind.y * vKind.w * pow(max(0.0, 1.0 - fS * fS), 22.0) * (surfaceAlbedo * 1.1 + 0.05);
#endif
}
#endif`,
    };
  }
}

/** Call for every new gym: the engine forgets its plugins when the last one closes. Registering again under the same name replaces it. */
export function installGI() {
  RegisterMaterialPlugin('GymGI', (m) => (m instanceof PBRMaterial ? new GIPlugin(m) : null));
}
