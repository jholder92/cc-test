// Phones and tablets share a small pot of memory between the page and its graphics, and the browser
// closes a page that takes too much of it. This is where the game finds out, and packs itself smaller.
import { Geometry, ThinEngine, VertexBuffer, type Mesh } from '@babylonjs/core';

export type Quality = 'low' | 'medium' | 'high';
export const lower = (q: Quality): Quality => (q === 'high' ? 'medium' : 'low');

/** A phone or tablet. (An iPad with a keyboard says it is a Mac, but no Mac has a touch screen.) */
export const handheld = typeof window !== 'undefined' && (/iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

/** Shapes built as plain lists of numbers take two or three times the room they need: pack them as they are stored. */
export function packGeometry() {
  const G = Geometry.prototype as any, E = ThinEngine.prototype as any; if (G.packed) return; G.packed = true;
  const setData = G.setVerticesData, setIndices = G.setIndices, create = E.createIndexBuffer;
  G.setVerticesData = function (kind: string, data: any, ...rest: any[]) { return setData.call(this, kind, Array.isArray(data) ? new Float32Array(data) : data, ...rest); };
  G.setIndices = function (ix: any, ...rest: any[]) { return setIndices.call(this, Array.isArray(ix) ? new Uint32Array(ix) : ix, ...rest); };
  E.createIndexBuffer = function (ix: any, ...rest: any[]) {
    if (ix instanceof Uint32Array) { let top = 0; for (let i = 0; i < ix.length; i++) if (ix[i] > top) top = ix[i]; if (top < 65535) ix = new Uint16Array(ix); }
    return create.call(this, ix, ...rest);
  };
}

/** Per-point numbers that don't need full precision: `max` 1 stores fractions, otherwise whole numbers. */
export function slim(mesh: Mesh, kind: string, data: Float32Array, how: 'whole' | 'byte' | 'short', updatable = false) {
  const engine = mesh.getEngine(), wide = how === 'short';
  const pack = (d: Float32Array) => { const k = how === 'whole' ? 1 : wide ? 65535 : 255, o = wide ? new Uint16Array(d.length) : new Uint8Array(d.length); for (let i = 0; i < d.length; i++) o[i] = Math.min(wide ? 65535 : 255, Math.max(0, Math.round(d[i] * k))); return o; };
  const vb = new VertexBuffer(engine, pack(data) as any, kind, { updatable, size: 4, stride: wide ? 8 : 4, useBytes: true, type: wide ? VertexBuffer.UNSIGNED_SHORT : VertexBuffer.UNSIGNED_BYTE, normalized: how !== 'whole' });
  mesh.setVerticesBuffer(vb); (vb as any)._buffer._data = null; // the graphics card has it now
  return (d: Float32Array) => { vb.update(pack(d) as any); (vb as any)._buffer._data = null; };
}

// ---- if the browser closed the game while it was being played, open it a little lighter next time ----
const KEY = 'crux.playing';
/** The quality that was on screen when the page last vanished without saying goodbye, if it did. */
export const vanished: Quality | null = (() => {
  try { const q = localStorage.getItem(KEY); localStorage.removeItem(KEY); return handheld && (q === 'high' || q === 'medium') ? q : null; } catch { return null; }
})();
/** Call when play starts; `away` runs when the player leaves the page. Returns a function to call when play stops. */
export function watchPlay(quality: () => Quality, away: () => void) {
  const mark = (on: boolean) => { try { if (on) localStorage.setItem(KEY, quality()); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ } };
  const seen = () => { mark(!document.hidden); if (document.hidden) away(); }, bye = () => mark(false), back = () => mark(true);
  document.addEventListener('visibilitychange', seen); window.addEventListener('pagehide', bye); window.addEventListener('pageshow', back); mark(!document.hidden);
  return { mark: () => mark(!document.hidden), stop() { document.removeEventListener('visibilitychange', seen); window.removeEventListener('pagehide', bye); window.removeEventListener('pageshow', back); mark(false); } };
}
