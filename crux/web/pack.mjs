// Makes the game's model files about half the size for the web. Used by serve.mjs --out; js/unpack.ts is the other half.
import zlib from 'node:zlib';
/** 0 as it is, 1 steps between pairs of bytes in c columns, 2 steps between single bytes, 3 pairs of bytes with no steps. */
function change(a, kind, c) {
  if (kind === 0) return a; const o = Buffer.alloc(a.length);
  if (kind === 2) { const rows = Math.floor(a.length / c); let q = 0; for (let k = 0; k < c; k++) { let was = 0; for (let r = 0; r < rows; r++) { const v = a[r * c + k]; o[q++] = v - was; was = v; } } a.copy(o, rows * c, rows * c); return o; }
  const rows = Math.floor(a.length / (2 * c)), half = rows * c; let q = 0; for (let k = 0; k < c; k++) { let was = 0; for (let r = 0; r < rows; r++) { const p = (r * c + k) * 2, v = a[p] | a[p + 1] << 8; let s = v; if (kind === 1) { const d = (v - was) << 16 >> 16; s = (d << 1 ^ d >> 15) & 65535; was = v; } o[q] = s; o[q + half] = s >> 8; q++; } } a.copy(o, half * 2, half * 2); return o;
}
const ways = [[0, 1], ...[1, 2, 3, 4, 6].map(c => [1, c]), ...[1, 2, 3, 4, 8].map(c => [2, c]), ...[1, 2, 3, 4].map(c => [3, c])];
export function pack(file) {
  const raw = zlib.inflateRawSync(file), h = raw.readUInt32LE(0), head = JSON.parse(raw.toString('utf8', 4, 4 + h)), start = 4 + h, cuts = new Set([start]);
  const known = new Set(['p', 'm', 'i', 'i2', 'i3', 'i4', 'c', 'uv', 'bi', 'bw', 't', 'q']); const look = o => { for (const [k, v] of Object.entries(o)) if (known.has(k) && Number.isInteger(v) && v >= 0 && start + v < raw.length) cuts.add(start + v); }; for (const m of head.meshes ?? []) look(m); for (const c of head.clips ?? []) look(c);
  const at = [0, ...[...cuts].sort((a, b) => a - b), raw.length], table = [], out = [];
  for (let i = 0; i + 1 < at.length; i++) { const s = raw.subarray(at[i], at[i + 1]); if (!s.length) continue; let best = ways[0]; if (i > 0 && s.length > 64) { const probe = s.subarray(0, Math.min(s.length, 120000)); let least = 1e12; for (const w of ways) { const n = zlib.deflateRawSync(change(probe, ...w), { level: 5 }).length; if (n < least) { least = n; best = w; } } } table.push(s.length, best[0] | best[1] << 8); out.push(change(s, ...best)); }
  const t = Buffer.alloc(8 + table.length * 4); t.write('PAK1', 0, 'latin1'); t.writeUInt32LE(table.length / 2, 4); table.forEach((v, i) => t.writeUInt32LE(v, 8 + i * 4)); return { raw, packed: zlib.deflateRawSync(Buffer.concat([t, ...out]), { level: 9 }) };
}
