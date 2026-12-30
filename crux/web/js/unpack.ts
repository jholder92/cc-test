/** Puts one of the game's model files back together after pack.mjs: every column of numbers was stored as the steps between neighbours, low halves first and then high ones, because that squeezes far smaller. Runs in a worker too, so it can't use anything from outside itself. */
export function unpack(z: Uint8Array): Uint8Array {
  if (z.length < 8 || z[0] !== 0x50 || z[1] !== 0x41 || z[2] !== 0x4b || z[3] !== 0x31) return z; const v = new DataView(z.buffer, z.byteOffset, z.length), n = v.getUint32(4, true); let total = 0; for (let i = 0; i < n; i++) total += v.getUint32(8 + i * 8, true); const out = new Uint8Array(total); let from = 8 + n * 8, to = 0;
  for (let i = 0; i < n; i++) { const len = v.getUint32(8 + i * 8, true), how = v.getUint32(12 + i * 8, true), kind = how & 255, c = how >> 8;
    if (kind === 0) out.set(z.subarray(from, from + len), to);
    else if (kind === 2) { const rows = Math.floor(len / c); for (let k = 0; k < c; k++) { let a = 0, q = from + k * rows, p = to + k; for (let r = 0; r < rows; r++) { a = a + z[q++] & 255; out[p] = a; p += c; } } for (let r = rows * c; r < len; r++) out[to + r] = z[from + r]; }
    else { const rows = Math.floor(len / (2 * c)), half = rows * c; for (let k = 0; k < c; k++) { let a = 0, q = from + k * rows, p = to + k * 2; const w = c * 2; for (let r = 0; r < rows; r++) { const s = z[q] | z[q + half] << 8; q++; if (kind === 1) a = a + (s >> 1 ^ -(s & 1)) & 65535; else a = s; out[p] = a; out[p + 1] = a >> 8; p += w; } } for (let r = half * 2; r < len; r++) out[to + r] = z[from + r]; }
    from += len; to += len; }
  return out;
}
