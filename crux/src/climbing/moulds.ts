// Shape of each hold: half-width, half-height, protrusion, sweep of the lip, taper (metres at size 1).
// The renderer builds meshes from these and the animation places hands on them.
export const MOULDS = {
  jug: [0.147, 0.083, 0.088, 0.86, 0.29],
  edge: [0.137, 0.042, 0.041, 0.61, -0.22],
  crimp: [0.091, 0.035, 0.038, 0.41, 0.22],
  pinch: [0.051, 0.115, 0.067, 0.21, 0.01],
  pocket: [0.106, 0.085, 0.07, 0.31, 0.15],
  foot: [0.048, 0.038, 0.035, 0.2, -0.18],
  sloper: [0.153, 0.108, 0.08, 0.52, 0.23],
  rung: [0.32, 0.0225, 0.038, 0, 0],
};
/** How far a hold rises above its centre line and stands out from the panel, once rotated and scaled. */
export function holdReach(h: { shape: string; size: number; rot: number; volume?: boolean }) {
  if (h.volume) return { up: 0.2 * h.size, out: 0.12 * h.size, across: 0.24 * h.size };
  const m = (MOULDS as Record<string, number[]>)[h.shape] ?? MOULDS.jug, k = h.shape === 'rung' ? 1 : h.size;
  const c = Math.abs(Math.cos(h.rot)), s = Math.abs(Math.sin(h.rot));
  return { up: k * Math.hypot(m[1] * c, m[0] * s), out: k * m[2], across: k * Math.hypot(m[0] * c, m[1] * s) };
}
