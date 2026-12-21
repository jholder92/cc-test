// Procedural PBR materials. All textures are generated at start-up on 2D
// canvases (albedo + derived normal maps), so the game ships without any
// external image assets yet gets rich surface detail.
import { Color3, DynamicTexture, PBRMaterial, Scene, Texture } from '@babylonjs/core';
import { hash2 } from '../util/math';

type Draw = (ctx: CanvasRenderingContext2D, size: number) => void;

function canvasTex(scene: Scene, name: string, size: number, draw: Draw, wrap = true) {
  const t = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const ctx = t.getContext() as unknown as CanvasRenderingContext2D;
  draw(ctx, size);
  t.update(true);
  if (wrap) { t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE; }
  t.anisotropicFilteringLevel = 8;
  return t;
}

/** Build a tangent-space normal map from a height function drawn on a canvas. */
function normalFromHeight(scene: Scene, name: string, size: number, draw: Draw, strength = 2) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  draw(ctx, size);
  const src = ctx.getImageData(0, 0, size, size).data;
  const h = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  const t = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const tctx = t.getContext() as unknown as CanvasRenderingContext2D;
  const out = tctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
    const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const nz = 1 / Math.sqrt(dx * dx + dy * dy + 1);
    const i = (y * size + x) * 4;
    out.data[i] = (-dx * nz * 0.5 + 0.5) * 255;
    out.data[i + 1] = (-dy * nz * 0.5 + 0.5) * 255;
    out.data[i + 2] = (nz * 0.5 + 0.5) * 255;
    out.data[i + 3] = 255;
  }
  tctx.putImageData(out, 0, 0);
  t.update(true);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

function speckle(ctx: CanvasRenderingContext2D, size: number, base: string, n: number, cols: string[], rmax: number, seed = 1) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = cols[Math.floor(hash2(i, seed) * cols.length)];
    ctx.globalAlpha = 0.25 + hash2(i, seed + 7) * 0.5;
    const r = hash2(i, seed + 3) * rmax + 0.4;
    ctx.beginPath(); ctx.arc(hash2(i, seed + 1) * size, hash2(i, seed + 2) * size, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export interface MatLib {
  wall(color: string): PBRMaterial;
  get(name: string): PBRMaterial;
  floor(id: string): PBRMaterial;
}

export function createMaterials(scene: Scene): MatLib {
  const cache = new Map<string, PBRMaterial>();
  const mk = (name: string, o: { albedo?: Texture; normal?: Texture; color?: Color3; rough?: number; metal?: number; uv?: number; env?: number }) => {
    const m = new PBRMaterial(name, scene);
    if (o.albedo) { m.albedoTexture = o.albedo; }
    if (o.normal) { m.bumpTexture = o.normal; m.invertNormalMapX = false; m.invertNormalMapY = false; }
    m.albedoColor = o.color ?? new Color3(1, 1, 1);
    m.roughness = o.rough ?? 0.8;
    m.metallic = o.metal ?? 0;
    m.environmentIntensity = o.env ?? 0.5;
    cache.set(name, m);
    return m;
  };

  // ---- photographic PBR sets (Poly Haven, CC0): albedo, OpenGL normal, roughness ----
  const texCache = new Map<string, Texture>();
  const T = (file: string, scale: number, linear = false) => {
    const key = file + '|' + scale;
    let t = texCache.get(key);
    if (!t) {
      t = new Texture('tex/' + file, scene, { noMipmap: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
      t.uScale = scale; t.vScale = scale;
      t.anisotropicFilteringLevel = 8;
      if (linear) t.gammaSpace = false;
      texCache.set(key, t);
    }
    return t;
  };
  /** scale: texture repeats per UV unit (most batch UVs run 0.5 per metre). */
  const photo = (name: string, set: string, o: { scale?: number; tint?: Color3; rough?: number; metal?: number; env?: number; bump?: number }) => {
    const sc = o.scale ?? 1;
    const m = new PBRMaterial(name, scene);
    m.albedoTexture = T(set + '.webp', sc);
    m.bumpTexture = T(set + '_n.webp', sc, true);
    m.bumpTexture.level = o.bump ?? 1;
    m.invertNormalMapY = true;
    m.metallicTexture = T(set + '_r.webp', sc, true);
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = false;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useAmbientOcclusionFromMetallicTextureRed = false;
    m.albedoColor = o.tint ?? new Color3(1, 1, 1);
    m.roughness = o.rough ?? 1;
    m.metallic = o.metal ?? 0;
    m.environmentIntensity = o.env ?? 0.5;
    cache.set(name, m);
    return m;
  };

  // ---- plywood climbing panel: grain, panel seams and T-nut grid ----
  const plyDraw: Draw = (ctx, S) => {
    ctx.fillStyle = '#d8d8d8'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 300; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.015 + hash2(i, 4) * 0.02})`;
      ctx.lineWidth = 1 + hash2(i, 5) * 2;
      const y = hash2(i, 6) * S;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.bezierCurveTo(S * 0.3, y + 6, S * 0.6, y - 6, S, y); ctx.stroke();
    }
    speckle(ctx, S, 'rgba(0,0,0,0)', 1800, ['#ffffff', '#cfcfcf', '#bdbdbd'], 1.6, 9);
    // chalk smudges
    for (let i = 0; i < 26; i++) {
      const g = ctx.createRadialGradient(hash2(i, 31) * S, hash2(i, 32) * S, 0, hash2(i, 31) * S, hash2(i, 32) * S, 20 + hash2(i, 33) * 40);
      g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    }
    // panel seams (texture spans 2.4 m: seams at 0 and 1.2 m vertically, 0 horizontally)
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, S, 2); ctx.fillRect(0, S / 2, S, 2); ctx.fillRect(0, 0, 2, S);
    // T-nuts every 20 cm offset grid
    for (let gy = 0; gy < 12; gy++) for (let gx = 0; gx < 12; gx++) {
      const x = (gx + 0.5 + (gy % 2) * 0.5) * (S / 12), y = (gy + 0.5) * (S / 12);
      ctx.fillStyle = 'rgba(20,20,20,0.85)'; ctx.beginPath(); ctx.arc(x, y, S / 220, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, S / 120, 0, Math.PI * 2); ctx.stroke();
    }
  };
  const plyH: Draw = (ctx, S) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, S, 3); ctx.fillRect(0, S / 2, S, 3); ctx.fillRect(0, 0, 3, S);
    for (let gy = 0; gy < 12; gy++) for (let gx = 0; gx < 12; gx++) {
      const x = (gx + 0.5 + (gy % 2) * 0.5) * (S / 12), y = (gy + 0.5) * (S / 12);
      ctx.beginPath(); ctx.arc(x, y, S / 200, 0, Math.PI * 2); ctx.fill();
    }
  };
  const plyAlb = canvasTex(scene, 'plyA', 2048, plyDraw);
  const plyN = normalFromHeight(scene, 'plyN', 1024, plyH, 3);

  // ---- bouldering mats ----
  const matDraw: Draw = (ctx, S) => {
    ctx.fillStyle = '#2b3442'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, 'rgba(0,0,0,0)', 900, ['#3a4556', '#232b37', '#4a5568'], 2, 11);
    for (let i = 0; i < 40; i++) {
      const x = hash2(i, 51) * S, y = hash2(i, 52) * S, r = 15 + hash2(i, 53) * 45;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, S, 3); ctx.fillRect(0, 0, 3, S);
  };
  const matH: Draw = (ctx, S) => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S, S);
    const g = ctx.createLinearGradient(0, 0, 0, 14); g.addColorStop(0, '#000'); g.addColorStop(1, '#fff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, 14);
    const g2 = ctx.createLinearGradient(0, 0, 14, 0); g2.addColorStop(0, '#000'); g2.addColorStop(1, '#fff');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, 14, S);
  };
  mk('mat', { albedo: canvasTex(scene, 'matA', 1024, matDraw), normal: normalFromHeight(scene, 'matN', 512, matH, 4), rough: 0.92, env: 0.25 });

  // ---- floors ----
  const concrete = canvasTex(scene, 'concA', 512, (ctx, S) => {
    speckle(ctx, S, '#9a978f', 3500, ['#8a877f', '#a7a49c', '#77746d', '#b3b0a8'], 1.6, 21);
    for (let i = 0; i < 12; i++) {
      const x = hash2(i, 61) * S, y = hash2(i, 62) * S, r = 40 + hash2(i, 63) * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(60,55,50,0.10)'); g.addColorStop(1, 'rgba(60,55,50,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    }
  });
  photo('floor_concrete', 'concrete', { scale: 0.6, rough: 0.75, env: 0.55, tint: new Color3(1.75, 1.74, 1.7) });
  const wood = canvasTex(scene, 'woodA', 512, (ctx, S) => {
    const plank = S / 8;
    for (let i = 0; i < 8; i++) {
      const l = 0.48 + hash2(i, 71) * 0.12;
      ctx.fillStyle = `rgb(${Math.round(176 * l * 1.6)},${Math.round(128 * l * 1.6)},${Math.round(84 * l * 1.6)})`;
      ctx.fillRect(0, i * plank, S, plank);
      for (let k = 0; k < 40; k++) {
        ctx.strokeStyle = `rgba(70,40,20,${0.05 + hash2(i * 40 + k, 72) * 0.08})`;
        const y = i * plank + hash2(i * 40 + k, 73) * plank;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y + (hash2(k, i) - 0.5) * 4); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(40,25,15,0.5)'; ctx.fillRect(0, i * plank, S, 2);
      const cut = hash2(i, 74) * S; ctx.fillRect(cut, i * plank, 2, plank);
    }
  });
  photo('floor_wood', 'wood', { scale: 0.8, rough: 0.75, env: 0.6 });
  const tile = canvasTex(scene, 'tileA', 256, (ctx, S) => {
    ctx.fillStyle = '#d9dcdc'; ctx.fillRect(0, 0, S, S);
    speckle(ctx, S, 'rgba(0,0,0,0)', 400, ['#c9cccc', '#e6e8e8'], 1.2, 81);
    ctx.fillStyle = '#9ea3a4';
    for (let i = 0; i < 4; i++) { ctx.fillRect(0, (i * S) / 4, S, 2); ctx.fillRect((i * S) / 4, 0, 2, S); }
  });
  photo('floor_tile', 'tiles', { scale: 1, rough: 0.6, env: 0.8, tint: new Color3(1.25, 1.25, 1.25) });
  void tile;
  const rubber = canvasTex(scene, 'rubA', 256, (ctx, S) => speckle(ctx, S, '#3a3d42', 1800, ['#e2503c', '#3c79c8', '#e8e8e8', '#2b2d31'], 1.2, 91));
  photo('floor_rubber', 'rubber', { scale: 0.5, rough: 1, env: 0.3 });
  void rubber;
  const carpet = canvasTex(scene, 'carA', 256, (ctx, S) => speckle(ctx, S, '#4b4f5a', 3000, ['#565b67', '#41454f', '#5e6370'], 1, 101));
  photo('floor_carpet', 'carpet', { scale: 1, rough: 1, env: 0.2, tint: new Color3(0.75, 0.8, 0.95) });
  void carpet;

  // ---- building envelope ----
  const brick = canvasTex(scene, 'brickA', 512, (ctx, S) => {
    ctx.fillStyle = '#b9b4ab'; ctx.fillRect(0, 0, S, S);
    const bh = S / 16, bw = S / 6;
    for (let r = 0; r < 16; r++) for (let c = -1; c < 7; c++) {
      const x = c * bw + (r % 2) * bw * 0.5, y = r * bh;
      const l = 0.85 + hash2(r * 9 + c, 111) * 0.25;
      ctx.fillStyle = `rgb(${Math.round(150 * l)},${Math.round(72 * l)},${Math.round(52 * l)})`;
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  });
  photo('brick', 'brick', { scale: 1.3, rough: 1, env: 0.3 });
  void brick;
  const cladding = canvasTex(scene, 'cladA', 256, (ctx, S) => {
    const g = ctx.createLinearGradient(0, 0, S / 8, 0);
    g.addColorStop(0, '#5d6670'); g.addColorStop(0.5, '#7a838e'); g.addColorStop(1, '#5d6670');
    ctx.fillStyle = g;
    for (let i = 0; i < 8; i++) { ctx.save(); ctx.translate((i * S) / 8, 0); ctx.fillRect(0, 0, S / 8, S); ctx.restore(); }
  });
  photo('cladding', 'cladding', { scale: 0.5, rough: 0.8, metal: 0.55, env: 0.7, tint: new Color3(0.72, 0.76, 0.8) });
  void cladding;
  const brickP = canvasTex(scene, 'brickP', 512, (ctx, S) => {
    ctx.fillStyle = '#c9c7c2'; ctx.fillRect(0, 0, S, S);
    const bh = S / 16, bw = S / 6;
    for (let r = 0; r < 16; r++) for (let c = -1; c < 7; c++) {
      const x = c * bw + (r % 2) * bw * 0.5, y = r * bh;
      const l = 0.94 + hash2(r * 9 + c, 112) * 0.06;
      ctx.fillStyle = `rgb(${Math.round(236 * l)},${Math.round(234 * l)},${Math.round(229 * l)})`;
      ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  });
  photo('brickPaint', 'paintbrick', { scale: 1, rough: 1, env: 0.35, tint: new Color3(1.12, 1.11, 1.08) });
  void brickP;
  mk('glassDark', { color: new Color3(0.08, 0.1, 0.12), rough: 0.1, metal: 0.3, env: 1 });
  photo('plaster', 'plaster', { scale: 0.5, rough: 1, env: 0.4, tint: new Color3(1.55, 1.53, 1.48), bump: 0.5 });
  mk('steel', { color: new Color3(0.16, 0.17, 0.19), rough: 0.4, metal: 0.85, env: 0.9 });
  mk('steelLight', { color: new Color3(0.6, 0.62, 0.65), rough: 0.35, metal: 0.9, env: 0.9 });
  mk('wood', { albedo: wood, rough: 0.55, env: 0.5 });
  mk('woodDark', { albedo: wood, color: new Color3(0.55, 0.45, 0.38), rough: 0.5, env: 0.5 });
  mk('white', { color: new Color3(0.92, 0.92, 0.9), rough: 0.6 });
  mk('black', { color: new Color3(0.06, 0.06, 0.07), rough: 0.5 });
  mk('fabric', { color: new Color3(0.25, 0.3, 0.38), rough: 0.95, env: 0.2 });
  mk('fabricWarm', { color: new Color3(0.62, 0.36, 0.25), rough: 0.95, env: 0.2 });
  mk('glass', { color: new Color3(0.6, 0.75, 0.85), rough: 0.05, metal: 0.1, env: 1 });
  const glass = cache.get('glass')!; glass.alpha = 0.25;
  mk('rope', { color: new Color3(0.9, 0.32, 0.18), rough: 0.8 });
  mk('ropeBlue', { color: new Color3(0.15, 0.45, 0.85), rough: 0.8 });
  mk('hold', { color: new Color3(1, 1, 1), rough: 0.78, env: 0.4 });
  photo('volume', 'plywood', { scale: 1.5, rough: 1, env: 0.4 });
  mk('led', { color: new Color3(1, 1, 1), rough: 0.3 });
  const led = cache.get('led')!; led.emissiveColor = new Color3(1, 0.96, 0.88); led.emissiveIntensity = 1.6;
  photo('ground', 'asphalt', { scale: 1, rough: 1, env: 0.25 });
  photo('road', 'asphalt', { scale: 1, rough: 1, env: 0.25, tint: new Color3(0.7, 0.7, 0.72) });
  photo('paving', 'paving', { scale: 1, rough: 1, env: 0.3 });
  photo('grass', 'grass', { scale: 100, rough: 1, env: 0.15, tint: new Color3(0.8, 1.25, 0.5) });
  mk('foliage', { color: new Color3(0.2, 0.32, 0.14), rough: 0.9, env: 0.15 });
  photo('plywood', 'plywood', { scale: 1, rough: 1, env: 0.4 });
  void concrete;
  mk('ceramic', { color: new Color3(0.95, 0.95, 0.95), rough: 0.15, env: 0.8 });
  mk('chrome', { color: new Color3(0.8, 0.8, 0.82), rough: 0.12, metal: 1, env: 1 });

  const wallCache = new Map<string, PBRMaterial>();
  return {
    wall(color: string) {
      let m = wallCache.get(color);
      if (!m) {
        m = new PBRMaterial('wall_' + color, scene);
        m.albedoTexture = plyAlb;
        m.bumpTexture = plyN;
        m.albedoColor = Color3.FromHexString(color).toLinearSpace().scale(1.35);
        m.roughness = 0.82;
        m.metallic = 0;
        m.environmentIntensity = 0.45;
        m.backFaceCulling = false;
        wallCache.set(color, m);
      }
      return m;
    },
    get(name: string) { return cache.get(name)!; },
    floor(id: string) { return cache.get('floor_' + id) ?? cache.get('floor_concrete')!; },
  };
}
