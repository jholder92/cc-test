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

class Volume {
  enabled = false;
  min = [0, 0, 0];
  inv = [1, 1, 1];
  tint: RGB = [1, 1, 1];
  tex: RawTexture3D[] = [];
}
const volume = new Volume();

const RAYS = 96;
const dirs: number[] = [];
for (let i = 0; i < RAYS; i++) {
  const y = 1 - (2 * i + 1) / RAYS, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  dirs.push(Math.cos(a) * r, y, Math.sin(a) * r);
}

/** Trace the volume. Yields regularly so a rebuild can be spread over frames. */
function* bake(v: Voxels, L: Sunlight): Generator<void, { d: Float32Array[]; n: number[] }> {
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
  return { d: out, n: [px, py, pz] };
}

export class GlobalLight {
  private job: Generator<void, { d: Float32Array[]; n: number[] }> | null = null;
  private vox: Voxels | null = null;
  constructor(private scene: Scene) {}
  get ready() { return volume.enabled; }
  setTint(c: RGB) { volume.tint = c; }
  /** Begin (or restart) a bake. The first one runs to completion so the gym opens lit. */
  start(v: Voxels, light: Sunlight) {
    this.vox = v;
    this.job = bake(v, light);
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
      if (r.done) { this.upload(r.value); this.job = null; return; }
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
    volume.enabled = true;
  }
  dispose() { for (const t of volume.tex) t.dispose(); volume.tex = []; volume.enabled = false; this.job = null; }
}

class GIPlugin extends MaterialPluginBase {
  constructor(material: Material) {
    super(material, 'GymGI', 190, { GYMGI: false });
    this._enable(true);
  }
  override isCompatible(l: ShaderLanguage) { return l === ShaderLanguage.GLSL; }
  override getClassName() { return 'GIPlugin'; }
  override prepareDefines(defines: any) { defines.GYMGI = true; }
  override isReadyForSubMesh() { return volume.enabled; }
  override getSamplers(s: string[]) { s.push('giR', 'giG', 'giB'); }
  override getUniforms() {
    return {
      ubo: [
        { name: 'giMin', size: 3, type: 'vec3' },
        { name: 'giInv', size: 3, type: 'vec3' },
        { name: 'giTint', size: 3, type: 'vec3' },
      ],
      fragment: 'uniform vec3 giMin;\nuniform vec3 giInv;\nuniform vec3 giTint;',
    };
  }
  override bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh) {
    if (!volume.enabled) return;
    ubo.updateFloat3('giMin', volume.min[0], volume.min[1], volume.min[2]);
    ubo.updateFloat3('giInv', volume.inv[0], volume.inv[1], volume.inv[2]);
    ubo.updateFloat3('giTint', volume.tint[0], volume.tint[1], volume.tint[2]);
    ubo.setTexture('giR', volume.tex[0]);
    ubo.setTexture('giG', volume.tex[1]);
    ubo.setTexture('giB', volume.tex[2]);
  }
  override getCustomCode(type: string): Record<string, string> | null {
    if (type !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef GYMGI
uniform highp sampler3D giR;
uniform highp sampler3D giG;
uniform highp sampler3D giB;
#endif`,
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
#ifdef GYMGI
{
  vec3 giN = normalize(normalW);
  vec3 giP = (vPositionW + giN * 0.45 - giMin) * giInv;
  vec4 r0 = texture(giR, giP), g0 = texture(giG, giP), b0 = texture(giB, giP);
  vec3 giE = max(vec3(0.0), vec3(r0.w, g0.w, b0.w) + 0.667 * vec3(dot(r0.xyz, giN), dot(g0.xyz, giN), dot(b0.xyz, giN)));
  finalDiffuse += giE * giTint * surfaceAlbedo;
  // broad reflection of the same light field, for sheen on vinyl, varnish and resin
  vec3 giV = normalize(vEyePosition.xyz - vPositionW);
  vec3 giRf = reflect(-giV, giN);
  vec3 giS = max(vec3(0.0), vec3(r0.w, g0.w, b0.w) + vec3(dot(r0.xyz, giRf), dot(g0.xyz, giRf), dot(b0.xyz, giRf)));
  float giF = 0.04 + max(0.0, 0.7 - roughness) * pow(1.0 - clamp(dot(giN, giV), 0.0, 1.0), 5.0);
  vec3 giF0 = mix(vec3(giF), max(baseColor, vec3(giF)), reflectivityOut.metallic);
  finalDiffuse += giS * giTint * giF0 * mix(1.0, 0.25, roughness * roughness);
}
#endif`,
    };
  }
}

let registered = false;
export function installGI() {
  if (registered) return;
  registered = true;
  RegisterMaterialPlugin('GymGI', (m) => (m instanceof PBRMaterial ? new GIPlugin(m) : null));
}
