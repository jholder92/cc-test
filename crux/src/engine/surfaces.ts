// Spatial frequencies are specified per repeat. All noise wraps in both axes.
import { hash2 } from '../util/math';
import { DynamicTexture, Texture, type Scene, type PBRMaterial } from '@babylonjs/core';

type Surface = 'birch' | 'oak' | 'deck' | 'brick' | 'screed' | 'vinyl' | 'grain' | 'stock' | 'tarmac' | 'slate';
type Ctx = CanvasRenderingContext2D;
const tau = Math.PI * 2;
const smooth = (x: number) => x * x * (3 - 2 * x);

function noise(x: number, y: number, nx: number, ny: number, seed = 0) {
  const a = Math.floor((x *= nx)),
    b = Math.floor((y *= ny));
  const u = smooth(x - a),
    v = smooth(y - b);
  const at = (i: number, j: number) => hash2((i + nx) % nx, ((j + ny) % ny) + seed);
  return ((1 - u) * at(a, b) + u * at(a + 1, b)) * (1 - v) + ((1 - u) * at(a, b + 1) + u * at(a + 1, b + 1)) * v - 0.5;
}

function plywood(c: Ctx, size: number, relief: boolean) {
  c.fillStyle = relief ? '#777' : '#c3a57a';
  c.fillRect(0, 0, size, 2);
  for (const x of [0, size / 2]) c.fillRect(x, 0, 2, size);
  if (!relief) {
    c.fillStyle = 'rgba(181,126,72,.05)';
    c.fillRect(0, 0, size / 2, size);
  }
  const step = size / 12;
  for (let row = 0; row < 12; row++)
    for (let col = 0; col < 12; col++) {
      const x = step * (col + (row % 2 ? 0.72 : 0.28)),
        y = step * (row + 0.5);
      const dot = (r: number, dy: number, color: string) => {
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, y + dy, r, 0, tau);
        c.fill();
      };
      if (!relief) {
        dot(3.2, 0.7, '#f0dcb6');
      }
      dot(2.1, 0, relief ? '#444' : '#a5834f');
    }
}

// Fragmented powder with a faint toe, tread and heel, not a radial stamp.
function chalk(c: Ctx, size: number) {
  c.fillStyle = '#dce4ec';
  for (let j = 0; j < 9; j++) {
    const x = (0.11 + hash2(j, 78) * 0.78) * size,
      y = (0.11 + hash2(j, 79) * 0.78) * size;
    c.save();
    c.translate(x, y);
    c.rotate(hash2(j, 81) * tau);
    for (let i = 0; i < 1450; i++) {
      const k = j * 1800 + i;
      const a = hash2(k, 90) * tau,
        r = Math.sqrt(hash2(k, 94));
      const dx = Math.cos(a) * r * 62,
        dy = Math.sin(a) * r * 38;
      const clump = noise((dx + 70) / 140, (dy + 60) / 120, 11, 9, j);
      c.globalAlpha = (0.06 + 0.27 * hash2(k, 22)) * (1 - r) * (0.7 + clump * 1.35);
      const f = 0.6 + hash2(k, 86) * 2.3;
      c.fillRect(dx, dy + 4 * Math.sin(dx * 0.1), f * 1.8, f);
    }
    if (j % 2 === 0) {
      c.translate(24, 24);
      c.beginPath();
      c.ellipse(0, -13, 10, 17, 0.17, 0, tau);
      c.ellipse(-2, 12, 7, 9, -0.17, 0, tau);
      c.clip();
      for (let i = -32; i < 23; i += 4) {
        c.globalAlpha = 0.045 + 0.1 * hash2(i, j);
        c.fillRect(-12, i, 24, 2.3);
      }
    }
    c.restore();
  }
}

export function surface(scene: Scene, kind: Surface, rough: number, scale = 1) {
  const size = ['vinyl', 'birch', 'brick', 'stock', 'screed'].includes(kind) ? 1024 : 512;
  const texture = (name: string) => {
    const t = new DynamicTexture(kind + name, size, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    t.uScale = t.vScale = scale;
    return t;
  };
  const albedo = texture('Color'),
    map = texture('Roughness');
  const c = albedo.getContext() as unknown as Ctx;
  const rgb = c.createImageData(size, size),
    orm = c.createImageData(size, size);
  const wood = kind === 'birch' || kind === 'oak' || kind === 'deck' || kind === 'grain';
  const base = {
    birch: [226, 202, 168],
    oak: [176, 128, 88],
    deck: [184, 139, 98],
    brick: [181, 112, 80],
    stock: [212, 194, 180],
    screed: [170, 164, 157],
    vinyl: [68, 80, 102],
    tarmac: [90, 99, 107],
    slate: [112, 117, 124],
    grain: [244, 244, 244],
  }[kind];
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = i / size,
        y = j / size,
        k = (j * size + i) * 4;
      const broad = noise(x, y, 6, 6),
        grit = hash2(i, j) - 0.5;
      let d = broad * 9 + grit * 6,
        mortar = false;
      if (wood) {
        const v = y + 0.018 * noise(x, y, 3, 5) + 0.006 * Math.sin(tau * x);
        d += 11 * noise(x, v, 4, 110) + 6 * noise(x, v, 9, 247) + 3 * Math.sin(tau * (v * 30 + broad));
        if (kind === 'deck') {
          const row = Math.floor(y * 10);
          d += (hash2(row, 13) - 0.5) * 21;
          if (y * 10 - row < 0.022 || (x + hash2(row, 77)) % 1 < 0.003) d -= 46;
        }
      } else if (kind === 'brick' || kind === 'stock') {
        const v = y * 20,
          row = Math.floor(v),
          u = x * 7 + 0.5 * (row % 2);
        d += (kind === 'stock' ? 34 : 28) * (hash2(Math.floor(u) % 7, row) - 0.5) + noise(x, y, 56, 115) * 9;
        mortar = v - row < 0.082 || u % 1 < 0.029;
        if (v - row > 0.958) d -= 15;
      } else if (kind === 'vinyl') {
        const v = y + 0.023 * noise(x, y, 9, 9);
        d = broad * 6 + grit * 4 + 4 * noise(x, y, 38, 39) + Math.pow(Math.max(0, 2 * noise(x, v, 12, 136)), 4) * 11;
      } else if (kind === 'slate') {
        const row = Math.floor(y * 14), u = x * 10 + 0.5 * (row % 2);
        d += 26 * (hash2(Math.floor(u) % 10, row) - 0.5);
        if (y * 14 - row < 0.1) d -= 26;
        else if (u % 1 < 0.05) d -= 14;
      } else if (kind === 'tarmac') {
        d = broad * 10 + grit * 7 + 7 * noise(x, y, 13, 11) + 4 * noise(x, y, 64, 64);
      } else {
        // power-floated concrete: drifting clouds, trowel arcs and a few hairline marks
        const w = noise(x, y, 5, 4, 3) * 0.11;
        d = 34 * noise(x + w, y - w, 4, 5, 9) + 21 * noise(x - w, y + w, 11, 9, 5) + 8 * noise(x, y, 31, 37) + grit * 4;
        d += 17 * Math.max(0, 1 - Math.abs(noise(x + w, y, 6, 7, 21)) * 34) * Math.max(0, noise(x, y, 5, 5, 31));
      }
      for (let h = 0; h < 3; h++) rgb.data[k + h] = (mortar ? (kind === 'stock' ? [226, 216, 206] : [205, 160, 132])[h] : base[h]) + d;
      rgb.data[k + 3] = 255;
      orm.data[k] = orm.data[k + 3] = 255;
      orm.data[k + 1] = 255 * rough + broad * 9 + grit * 4 + 0.22 * d;
    }
  c.putImageData(rgb, 0, 0);
  if (kind === 'birch') plywood(c, size, false);
  if (kind === 'vinyl') chalk(c, size);
  map.getContext().putImageData(orm, 0, 0);
  map.gammaSpace = false;
  albedo.update(true);
  map.update(true);
  return (m: PBRMaterial) => {
    m.albedoTexture = albedo;
    m.metallicTexture = map;
    m.roughness = 1;
    m.metallic = 0;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useMetallnessFromMetallicTextureBlue = false;
    return m;
  };
}

export function birchHeight(c: Ctx, size: number) {
  c.fillStyle = '#fff';
  c.fillRect(0, 0, size, size);
  plywood(c, size, true);
}
