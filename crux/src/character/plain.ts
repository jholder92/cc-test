// Character models are kept as plain lists of numbers (see scripts/plainchars.mjs). This packs one
// into the binary form the loader reads.
interface Plain { lists: number[][]; accessors: { componentType: number; bufferView?: number }[]; buffers?: unknown; bufferViews?: unknown; [k: string]: unknown }
const TYPE: Record<number, Float32ArrayConstructor | Uint16ArrayConstructor | Uint32ArrayConstructor> = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array };
export function pack({ lists, ...g }: Plain): Uint8Array {
  const views: { buffer: number; byteOffset: number; byteLength: number }[] = [], parts: Uint8Array[] = []; let at = 0;
  lists.forEach((l, i) => { const a = new TYPE[g.accessors[i].componentType](l), b = new Uint8Array(a.buffer); g.accessors[i].bufferView = i; views.push({ buffer: 0, byteOffset: at, byteLength: b.length }); parts.push(b); at += (b.length + 3) & ~3; });
  g.bufferViews = views; g.buffers = [{ byteLength: at }];
  const text = new TextEncoder().encode(JSON.stringify(g)), t = (text.length + 3) & ~3, out = new Uint8Array(12 + 8 + t + 8 + at), d = new DataView(out.buffer);
  [0x46546c67, 2, out.length, t, 0x4e4f534a].forEach((v, i) => d.setUint32(i * 4, v, true)); out.fill(0x20, 20, 20 + t); out.set(text, 20);
  d.setUint32(20 + t, at, true); d.setUint32(24 + t, 0x004e4942, true); parts.forEach((b, i) => out.set(b, 28 + t + views[i].byteOffset)); return out;
}
