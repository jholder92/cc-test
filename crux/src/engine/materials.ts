// Canvas materials for the gym, CC0 PBR sets for the surrounding site.
import { handheld } from './device';
import { surface } from './surfaces';
import { finishOf } from './gi';
import { Color3, DynamicTexture, PBRMaterial, Scene, Texture } from '@babylonjs/core';

export interface MatLib {
  wall(color: string): PBRMaterial;
  get(name: string): PBRMaterial;
  floor(id: string): PBRMaterial;
}

export function createMaterials(scene: Scene): MatLib {
  const cache = new Map<string, PBRMaterial>();
  const mk = (
    name: string,
    o: { albedo?: Texture; normal?: Texture; color?: Color3; rough?: number; metal?: number; uv?: number; env?: number },
  ) => {
    const m = new PBRMaterial(name, scene);
    if (o.albedo) {
      m.albedoTexture = o.albedo;
    }
    if (o.normal) {
      m.bumpTexture = o.normal;
      m.invertNormalMapX = false;
      m.invertNormalMapY = false;
    }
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
      t = new Texture((handheld ? 'tex/s/' : 'tex/') + file, scene, { noMipmap: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
      t.uScale = scale;
      t.vScale = scale;
      t.anisotropicFilteringLevel = 8;
      if (linear) t.gammaSpace = false;
      texCache.set(key, t);
    }
    return t;
  };
  /** scale: texture repeats per UV unit (most batch UVs run 0.5 per metre). */
  const photo = (
    name: string,
    set: string,
    o: { scale?: number; tint?: Color3; rough?: number; metal?: number; env?: number; bump?: number },
  ) => {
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

  /** Scanned sets recoloured to the gym's palette (see RENDERING.md). `u` is repeats per UV unit. */
  const scan = (set: string, u: number, bump = 1, maps: { albedo?: boolean; rough?: boolean } = {}) => (m: PBRMaterial) => {
    if (maps.albedo !== false) m.albedoTexture = T(set + '.webp', u);
    m.bumpTexture = T(set + '_n.webp', u, true); m.bumpTexture.level = bump; m.invertNormalMapY = true;
    if (maps.rough !== false) { m.metallicTexture = T(set + '_r.webp', u, true); m.roughness = 1; m.metallic = 0; m.useRoughnessFromMetallicTextureGreen = true; m.useRoughnessFromMetallicTextureAlpha = false; m.useMetallnessFromMetallicTextureBlue = false; }
    return m;
  };
  const birch = scan('gym_ply', 1, 0.9);
  const timber = surface(scene, 'oak', 0.79);
  timber(mk('wood', {}));
  timber(mk('woodDark', { color: new Color3(0.68, 0.59, 0.53) }));
  scan('gym_oak', 0.9, 1)(mk('floor_wood', { env: 0.7 }));
  scan('gym_floor', 0.25, 1)(mk('floor_concrete', { env: 0.7, color: new Color3(0.6, 0.615, 0.645) }));
  scan('gym_vinyl', 1.5, 0.8, { albedo: false, rough: false })(surface(scene, 'vinyl', 0.62)(mk('mat', {})));
  surface(scene, 'brick', 0.91)(mk('brick', {}));
  scan('gym_brick', 0.625, 1)(mk('stock', {}));
  surface(scene, 'slate', 0.8)(mk('slate', {}));
  surface(scene, 'tarmac', 0.9, 1)(mk('ground', {}));
  scan('gym_board', 0.8, 1)(mk('soffit', { rough: 0.9 }));
  mk('stone', { color: Color3.FromHexString('#d9cfbf').toLinearSpace(), rough: 0.9 });
  mk('kerb', { color: Color3.FromHexString('#b4b1aa').toLinearSpace(), rough: 0.95 });
  mk('slabEdge', { color: Color3.FromHexString('#525d67').toLinearSpace(), rough: 0.7 });
  scan('gym_grain', 1, 0.8)(mk('joinery', {}));
  mk('laminate', {
    albedo: cache.get('joinery')!.albedoTexture as Texture,
    color: Color3.FromHexString('#d8b88d').toLinearSpace(),
    rough: 0.85,
  });
  mk('deckPly', { albedo: cache.get('joinery')!.albedoTexture as Texture, color: Color3.FromHexString('#e6d2b0').toLinearSpace(), rough: 0.8 });
  mk('post', { albedo: cache.get('joinery')!.albedoTexture as Texture, color: Color3.FromHexString('#94704e').toLinearSpace(), rough: 0.8 });
  mk('webbing', { color: Color3.FromHexString('#33363b').toLinearSpace(), rough: 0.91 });
  mk('orange', { color: Color3.FromHexString('#e2562c').toLinearSpace(), rough: 0.73 });
  mk('gold', { color: Color3.FromHexString('#edb428').toLinearSpace(), rough: 0.73 });
  mk('binding', { color: Color3.FromHexString('#c9451f').toLinearSpace(), rough: 0.78 });
  photo('floor_tile', 'tiles', { scale: 1, rough: 0.6, env: 0.8, tint: new Color3(1.25, 1.25, 1.25) });
  photo('floor_spa', 'tiles', { scale: 0.75, rough: 0.5, env: 0.8, tint: new Color3(0.3, 0.37, 0.4) });
  mk('curtainA', { color: Color3.FromHexString('#2f8f8a').toLinearSpace(), rough: 0.92, env: 0.3 }); mk('curtainB', { color: Color3.FromHexString('#e0d3ba').toLinearSpace(), rough: 0.92, env: 0.3 });
  photo('floor_rubber', 'rubber', { scale: 0.5, rough: 1, env: 0.3 });
  photo('floor_carpet', 'carpet', { scale: 1, rough: 1, env: 0.2, tint: new Color3(0.75, 0.8, 0.95) });
  photo('cladding', 'cladding', { scale: 0.5, rough: 0.8, metal: 0.55, env: 0.7, tint: new Color3(0.72, 0.76, 0.8) });
  photo('brickPaint', 'paintbrick', { scale: 1, rough: 1, env: 0.35, tint: new Color3(1.12, 1.11, 1.08) });
  mk('glassDark', { color: new Color3(0.08, 0.1, 0.12), rough: 0.1, metal: 0.3, env: 1 });
  photo('dado', 'plaster', { scale: 0.5, rough: 0.72, env: 0.6, tint: new Color3(0.3, 0.52, 0.53), bump: 0.4 });
  photo('plaster', 'plaster', { scale: 0.5, rough: 1, env: 0.4, tint: new Color3(1.55, 1.53, 1.48), bump: 0.5 });
  mk('steel', { color: new Color3(0.16, 0.17, 0.19), rough: 0.4, metal: 0.85, env: 0.9 });
  mk('duct', { color: new Color3(0.5, 0.52, 0.54), rough: 0.46, metal: 0.35, env: 0.8 });
  mk('steelLight', { color: new Color3(0.6, 0.62, 0.65), rough: 0.35, metal: 0.9, env: 0.9 });
  mk('white', { color: new Color3(0.92, 0.92, 0.9), rough: 0.6 });
  mk('black', { color: new Color3(0.06, 0.06, 0.07), rough: 0.5 });
  mk('bucket', { color: Color3.FromHexString('#8f979d').toLinearSpace(), rough: 0.45 });
  mk('chalkCanvas', { color: Color3.FromHexString('#566171').toLinearSpace(), rough: 0.93 });
  mk('fabric', { color: new Color3(0.25, 0.3, 0.38), rough: 0.95, env: 0.2 });
  mk('fabricWarm', { color: new Color3(0.62, 0.36, 0.25), rough: 0.95, env: 0.2 });
  mk('glass', { color: new Color3(0.75, 0.86, 0.88), rough: 0.05, metal: 0.1, env: 1 });
  const glass = cache.get('glass')!;
  glass.alpha = 0.22;
  glass.backFaceCulling = false;
  mk('rope', { color: Color3.FromHexString('#4f7590').toLinearSpace(), rough: 0.85 });
  mk('ropeBlue', { color: Color3.FromHexString('#3f6f9a').toLinearSpace(), rough: 0.85 });
  mk('ropeDark', { color: Color3.FromHexString('#33373d').toLinearSpace(), rough: 0.9 });
  mk('hold', { color: new Color3(1, 1, 1), rough: 0.5, env: 0.4 });
  mk('volume', { rough: 0.84 });
  mk('led', { color: new Color3(1, 1, 1), rough: 0.3 });
  const led = cache.get('led')!;
  led.emissiveColor = new Color3(1, 0.96, 0.88);
  led.emissiveIntensity = 1.6;
  cache.set('road', cache.get('ground')!);
  photo('paving', 'paving', { scale: 1, rough: 1, env: 0.3, tint: new Color3(0.96, 1.0, 1.08) });
  photo('grass', 'grass', { scale: 100, rough: 1, env: 0.15, tint: new Color3(0.8, 1.25, 0.5) });
  mk('foliage', { color: new Color3(0.2, 0.32, 0.14), rough: 0.9, env: 0.15 });
  // ---- landings: foam, the pit's padding, tiles and water
  mk('foam', { rough: 0.97, env: 0.3 });
  scan('gym_vinyl', 1.5, 0.8, { albedo: false, rough: false })(mk('dropPad', { color: Color3.FromHexString('#1f5b63').toLinearSpace(), rough: 0.6 }));
  {
    const S = 512, tl = new DynamicTexture('pool tiles', { width: S, height: S }, scene, true), k = tl.getContext() as unknown as CanvasRenderingContext2D;
    k.fillStyle = '#d7e6e4'; k.fillRect(0, 0, S, S);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const q = Math.abs(Math.sin(i * 12.99 + j * 78.2) * 43758.5) % 1; k.fillStyle = ['#2d8fa3', '#3aa2b0', '#25788f', '#56b5bd'][Math.floor(q * 4)]; k.fillRect(i * 64 + 3, j * 64 + 3, 58, 58); k.fillStyle = 'rgba(255,255,255,.13)'; k.fillRect(i * 64 + 6, j * 64 + 6, 52, 9); }
    tl.update(); tl.uScale = tl.vScale = 2; tl.wrapU = tl.wrapV = 1; tl.anisotropicFilteringLevel = 8; mk('poolTile', { albedo: tl as unknown as Texture, rough: 0.16, env: 0.9 });
    // looking down through the water: tiled floor, bent and dimmed, with light dancing on it
    const W = 1024, wt = new DynamicTexture('water', { width: W, height: W }, scene, true), c = wt.getContext() as unknown as CanvasRenderingContext2D;
    c.fillStyle = '#118a9c'; c.fillRect(0, 0, W, W);
    c.strokeStyle = 'rgba(190,240,238,.2)'; c.lineWidth = 4;
    for (let i = 0; i < 8; i++) for (const v of [0, 1]) { c.beginPath(); for (let p = 0; p <= W; p += 16) { const o = i * 128 + 64 + Math.sin((p / W) * Math.PI * 8 + i * 1.7) * 7 + Math.sin((p / W) * Math.PI * 18 + i) * 3; v ? c.lineTo(o, p) : c.lineTo(p, o); } c.stroke(); }
    const cell: number[][] = []; for (let i = 0; i < 90; i++) cell.push([(Math.sin(i * 127.1) * 43758.5 % 1 + 1) % 1 * W, (Math.sin(i * 311.7) * 43758.5 % 1 + 1) % 1 * W]);
    const Q = 256, im = c.getImageData(0, 0, W, W), d = im.data, g = new Float32Array(Q * Q);
    for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) { let a = 1e9, b = 1e9; const px = x * 4 + Math.sin(y * 0.0982) * 14, py = y * 4 + Math.sin(x * 0.0982) * 14; for (const [u, v] of cell) { let dx = Math.abs(px - u), dy = Math.abs(py - v); dx = Math.min(dx, W - dx); dy = Math.min(dy, W - dy); const r = dx * dx + dy * dy; if (r < a) { b = a; a = r; } else if (r < b) b = r; } g[y * Q + x] = Math.exp(-(Math.sqrt(b) - Math.sqrt(a)) / 7); }
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const fx = x / 4, fy = y / 4, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, G = (i: number, j: number) => g[(j % Q) * Q + (i % Q)], v = (G(x0, y0) * (1 - tx) + G(x0 + 1, y0) * tx) * (1 - ty) + (G(x0, y0 + 1) * (1 - tx) + G(x0 + 1, y0 + 1) * tx) * ty, o = (y * W + x) * 4; d[o] += v * 78; d[o + 1] += v * 66; d[o + 2] += v * 52; }
    c.putImageData(im, 0, 0); wt.update(); wt.wrapU = wt.wrapV = 1; wt.anisotropicFilteringLevel = 8;
    mk('water', { albedo: wt as unknown as Texture, rough: 0.06, env: 1 });
  }
  // ---- the freezer room, and carved rock
  mk('sandstone', { color: Color3.FromHexString('#b59c82').toLinearSpace(), rough: 0.92, env: 0.4 });
  { const m = scan('gym_floor', 0.6, 0.5, { albedo: false, rough: false })(mk('ice', { rough: 0.13, env: 1 })); m.emissiveColor = new Color3(0.03, 0.085, 0.12); }
  { const m = mk('snow', { color: new Color3(0.93, 0.96, 1), rough: 0.95, env: 0.6 }); m.emissiveColor = new Color3(0.05, 0.07, 0.09); }
  mk('coldPanel', { color: new Color3(0.83, 0.88, 0.9), rough: 0.36, env: 0.7 });
  { const m = mk('iceLight', { color: Color3.Black(), rough: 1 }); m.emissiveColor = new Color3(0.75, 0.95, 1.15); }
  { const m = mk('stripCurtain', { color: new Color3(0.72, 0.88, 0.94), rough: 0.12, env: 1 }); m.alpha = 0.26; m.albedoColor = new Color3(0.1, 0.12, 0.13); m.emissiveColor = new Color3(0.52, 0.66, 0.72); m.useRadianceOverAlpha = m.useSpecularOverAlpha = false; }
  mk('ceramic', { color: new Color3(0.95, 0.95, 0.95), rough: 0.15, env: 0.8 });
  mk('chrome', { color: new Color3(0.8, 0.8, 0.82), rough: 0.12, metal: 1, env: 1 });

  photo('asphalt', 'asphalt', { scale: 0.22, rough: 1, bump: 0.8, tint: new Color3(1.02, 1.04, 1.1) });
  photo('lawn', 'grass', { scale: 0.35, rough: 1, bump: 0.7 }).albedoTexture = T('lawn.webp', 0.35);
  photo('flags', 'paving', { scale: 0.42, rough: 1, tint: new Color3(1.5, 1.5, 1.56) });
  photo('townBrick', 'brick', { scale: 0.9, rough: 1, tint: new Color3(1.05, 0.98, 0.95) });
  mk('roadPaint', { rough: 0.7 });
  mk('enamel', { rough: 0.45 });
  photo('soil', 'grass', { scale: 0.5, rough: 1, tint: new Color3(0.75, 0.7, 0.75) });
  mk('townGlass', { color: new Color3(0.035, 0.05, 0.065), rough: 0.12 });
  // ---- how each surface wears and shines beyond its texture
  const wear: [string, Parameters<typeof finishOf>[1]][] = [
    ['floor_concrete', { macro: 0.24, polish: 1, coat: 0.55 }], ['floor_wood', { macro: 0.16, polish: 0.8, coat: 0.3 }], ['floor_tile', { polish: 0.9, coat: 0.3 }], ['floor_spa', { polish: 0.9, coat: 0.5, macro: 0.12 }], ['floor_rubber', { macro: 0.2 }], ['floor_carpet', { macro: 0.16 }],
    ['stock', { macro: 0.26 }], ['brick', { macro: 0.25 }], ['mat', { macro: 0.16, polish: 0.35 }], ['plaster', { macro: 0.12 }], ['dado', { macro: 0.14, polish: 0.5 }], ['slate', { sky: 0.9, macro: 0.4, polish: 0.4 }],
    ['asphalt', { sky: 1, snow: 0.52, macro: 0.42, polish: 0.35 }], ['ground', { sky: 1, snow: 0.8, macro: 0.4, polish: 0.35 }], ['flags', { sky: 1, snow: 0.74, macro: 0.24, polish: 0.2 }], ['lawn', { sky: 1, macro: 0.5 }], ['townBrick', { macro: 0.3 }], ['kerb', { sky: 1, snow: 0.8, macro: 0.2 }],
    ['hold', { coat: 0.25, grit: 0.36 }], ['volume', { macro: 0.06, grit: 0.22 }], ['ceramic', { coat: 0.9 }], ['sandstone', { macro: 0.24, grit: 0.36 }], ['ice', { coat: 0.8 }], ['snow', { grit: 0.35 }], ['coldPanel', { coat: 0.3 }], ['joinery', { polish: 0.3 }], ['glassDark', { coat: 1 }], ['townGlass', { coat: 1 }], ['roadPaint', { sky: 0.8, snow: 0.42, macro: 0.5 }], ['stone', { snow: 0.95, macro: 0.14 }],
  ];
  for (const [n, f] of wear) if (cache.has(n)) finishOf(cache.get(n)!, f);

  const wallCache = new Map<string, PBRMaterial>();
  return {
    wall(color: string) {
      let m = wallCache.get(color);
      if (!m) {
        m = new PBRMaterial('wall_' + color, scene);
        birch(m);
        // Keep a pale birch substrate even on older charcoal/grey saves.
        const tint = Color3.FromHexString(color).toLinearSpace();
        m.albedoColor = Color3.Lerp(Color3.White(), tint, 0.06);
        mk('trim_' + color, { color: tint, rough: 0.77 });
        finishOf(m, { macro: 0.12, polish: 0.12 });
        m.metallic = 0;
        m.environmentIntensity = 0.45;
        m.backFaceCulling = false;
        wallCache.set(color, m);
      }
      return m;
    },
    get(name: string) {
      return cache.get(name)!;
    },
    floor(id: string) {
      return cache.get('floor_' + id) ?? cache.get('floor_concrete')!;
    },
  };
}
