// Every logo in the game is drawn here, from scratch, for the made-up companies in
// content/brands. None of them copies a real company's mark.
import type { Brand } from '../content/brands';
export type { Brand };
type Ctx = CanvasRenderingContext2D;

const FONT: Record<string, string> = { heavy: '900 {}px system-ui, "Helvetica Neue", Arial, sans-serif', slab: '800 {}px Georgia, "Times New Roman", serif', hand: 'italic 800 {}px "Trebuchet MS", system-ui, sans-serif', mono: '700 {}px ui-monospace, Menlo, Consolas, monospace', light: '600 {}px system-ui, "Helvetica Neue", Arial, sans-serif' };
function words(c: Ctx, lines: string[], x: number, y: number, w: number, h: number, font: string, align: CanvasTextAlign = 'center') {
  let px = h / lines.length; c.textAlign = align; c.textBaseline = 'middle';
  for (; px > 5; px *= 0.96) { c.font = FONT[font].replace('{}', String(Math.round(px * 0.92))); if (Math.max(...lines.map((l) => c.measureText(l).width)) <= w) break; }
  lines.forEach((l, i) => c.fillText(l, x, y + (i - (lines.length - 1) / 2) * px * 1.0 + px * 0.05));
}
const poly = (c: Ctx, p: number[][], fill = true) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (fill) c.fill(); else c.stroke(); };

/** Little pictures, drawn in a unit box centred on 0,0. */
const MARKS: Record<string, (c: Ctx, ink: string, bg: string) => void> = {
  // the south side of a mountain: upside down, with a smiling sun
  south: (c, ink, bg) => { c.fillStyle = ink; poly(c, [[-0.5, -0.36], [0.5, -0.36], [0.14, 0.4], [-0.02, 0.14], [-0.14, 0.32]]); c.fillStyle = bg; poly(c, [[0.14, 0.4], [0.03, 0.17], [0.1, 0.1], [0.17, 0.2], [0.24, 0.17]]); c.beginPath(); c.arc(-0.12, -0.14, 0.07, 0, 7); c.fill(); },
  // a pair of trousers on a washing line of peaks
  pants: (c, ink) => { c.fillStyle = ink; poly(c, [[-0.24, -0.4], [0.24, -0.4], [0.32, 0.44], [0.07, 0.44], [0, -0.06], [-0.07, 0.44], [-0.32, 0.44]]); c.lineWidth = 0.05; c.strokeStyle = ink; c.beginPath(); c.moveTo(-0.5, -0.36); c.quadraticCurveTo(-0.36, -0.46, -0.24, -0.4); c.moveTo(0.24, -0.4); c.quadraticCurveTo(0.36, -0.46, 0.5, -0.36); c.stroke(); },
  // a shoe leaving in a hurry
  run: (c, ink) => { c.fillStyle = ink; c.beginPath(); c.moveTo(-0.2, -0.3); c.lineTo(0.02, -0.3); c.quadraticCurveTo(0.08, 0.02, 0.44, 0.08); c.quadraticCurveTo(0.52, 0.22, 0.42, 0.3); c.lineTo(-0.2, 0.3); c.quadraticCurveTo(-0.28, 0, -0.2, -0.3); c.fill(); for (const [y, l] of [[-0.16, 0.16], [0.02, 0.24], [0.2, 0.18]]) c.fillRect(-0.3 - l, y - 0.025, l, 0.05); },
  // a beige diamond, unimpressed
  beige: (c, ink, bg) => { c.fillStyle = ink; poly(c, [[0, -0.48], [0.48, -0.08], [0, 0.48], [-0.48, -0.08]]); c.fillStyle = bg; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 0.13, -0.09, 0.045, 0, 7); c.fill(); } c.fillRect(-0.13, 0.08, 0.26, 0.045); },
  // a knot you can eat
  pretzel: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 0.13; c.lineCap = 'round'; c.beginPath(); c.moveTo(-0.3, 0.34); c.bezierCurveTo(0.1, 0.1, 0.52, -0.1, 0.36, -0.32); c.bezierCurveTo(0.22, -0.5, 0, -0.34, 0, -0.12); c.moveTo(0.3, 0.34); c.bezierCurveTo(-0.1, 0.1, -0.52, -0.1, -0.36, -0.32); c.bezierCurveTo(-0.22, -0.5, 0, -0.34, 0, -0.12); c.stroke(); },
  // a very calm bull, with a daisy
  bull: (c, ink, bg) => { c.fillStyle = ink; c.beginPath(); c.ellipse(-0.02, 0.06, 0.36, 0.22, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(0.35, -0.04, 0.15, 0.13, 0.3, 0, 7); c.fill(); for (const x of [-0.28, -0.16, 0.1, 0.22]) c.fillRect(x, 0.14, 0.07, 0.3); c.strokeStyle = ink; c.lineWidth = 0.05; c.lineCap = 'round'; c.beginPath(); c.arc(0.36, -0.2, 0.12, 0.3, 2.84); c.stroke(); c.beginPath(); c.moveTo(-0.36, 0); c.quadraticCurveTo(-0.5, 0.1, -0.46, 0.26); c.stroke(); c.fillStyle = bg; c.beginPath(); c.arc(0.38, -0.05, 0.022, 0, 7); c.fill(); c.lineWidth = 0.022; c.strokeStyle = bg; c.beginPath(); c.arc(0.42, 0.01, 0.04, 0.4, 2.4); c.stroke(); c.fillStyle = '#f7d046'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(0.27 + Math.cos(i * 1.047) * 0.05, -0.2 + Math.sin(i * 1.047) * 0.05, 0.03, 0, 7); c.fill(); } },
  // the bones of something small and pleased with itself
  bird: (c, ink) => { c.fillStyle = ink; c.beginPath(); c.ellipse(0, 0.06, 0.26, 0.22, -0.2, 0, 7); c.fill(); c.beginPath(); c.arc(0.2, -0.16, 0.13, 0, 7); c.fill(); poly(c, [[0.31, -0.2], [0.5, -0.14], [0.31, -0.1]]); poly(c, [[-0.2, 0.04], [-0.5, -0.12], [-0.22, 0.2]]); c.fillRect(-0.04, 0.24, 0.035, 0.2); c.fillRect(0.06, 0.24, 0.035, 0.2); },
  // someone else's tick, going the wrong way
  shrug: (c, ink) => { c.strokeStyle = ink; c.lineWidth = 0.1; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-0.46, -0.06); c.lineTo(-0.28, 0.1); c.lineTo(-0.12, 0.02); c.moveTo(0.46, -0.06); c.lineTo(0.28, 0.1); c.lineTo(0.12, 0.02); c.stroke(); c.beginPath(); c.arc(0, -0.1, 0.17, 0, 7); c.lineWidth = 0.08; c.stroke(); c.fillStyle = ink; c.fillRect(-0.09, -0.05, 0.18, 0.045); },
  // a kite losing an argument with a hill
  tilt: (c, ink) => { c.save(); c.rotate(-0.35); c.strokeStyle = ink; c.lineWidth = 0.08; c.strokeRect(-0.32, -0.32, 0.64, 0.64); c.fillStyle = ink; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-0.18 + (i % 3) * 0.18, -0.18 + Math.floor(i / 3) * 0.18, i % 4 === 1 ? 0.03 : 0.055, 0, 7); c.fill(); } c.restore(); },
  // tent, sale sticker
  tent: (c, ink, bg) => { c.fillStyle = ink; poly(c, [[-0.46, 0.34], [0, -0.38], [0.46, 0.34]]); c.fillStyle = bg; poly(c, [[-0.1, 0.34], [0, 0.02], [0.1, 0.34]]); },
  bar: (c, ink, bg) => { c.fillStyle = ink; poly(c, [[-0.5, -0.12], [-0.42, -0.2], [0.42, -0.2], [0.5, -0.12], [0.5, 0.16], [0.4, 0.24], [-0.42, 0.24], [-0.5, 0.16]]); c.fillStyle = bg; poly(c, [[0.5, -0.12], [0.34, -0.2], [0.26, 0], [0.36, 0.08], [0.28, 0.24], [0.5, 0.24]]); },
  camera: (c, ink, bg) => { c.fillStyle = ink; c.fillRect(-0.44, -0.26, 0.88, 0.56); c.fillRect(-0.18, -0.36, 0.36, 0.12); c.fillStyle = bg; c.beginPath(); c.arc(0, 0.02, 0.19, 0, 7); c.fill(); c.fillStyle = ink; c.beginPath(); c.arc(0, 0.02, 0.1, 0, 7); c.fill(); },
};
export function drawMark(c: Ctx, mark: string, x: number, y: number, size: number, ink: string, bg: string) { c.save(); c.translate(x, y); c.scale(size, size); MARKS[mark]?.(c, ink, bg); c.restore(); }

/** The whole logo, fitted inside w x h around x, y. Wide spaces put the picture beside the name; square ones above it. */
export function drawLogo(c: Ctx, b: Brand, x: number, y: number, w: number, h: number) {
  c.save(); const wide = w / h > 1.7;
  if (wide) {
    const m = h * 0.92, lines = b.lines ?? [b.name.toUpperCase()]; c.font = FONT[b.font].replace('{}', '100'); const ratio = Math.max(...lines.map((l) => c.measureText(l).width)) / (100 * 0.92), tw = Math.min(w - m * 1.12, ratio * (h * 0.86) / lines.length * 0.95 + 2), left = x - (m * 1.12 + tw) / 2;
    drawMark(c, b.mark, left + m / 2, y, m, b.ink, b.bg); c.fillStyle = b.ink; words(c, lines, left + m * 1.12, y, tw, h * 0.86, b.font, 'left');
  } else {
    const lines = b.lines ?? [b.name.toUpperCase()], th = h * (lines.length > 1 ? 0.36 : 0.24);
    drawMark(c, b.mark, x, y - th * 0.55, Math.min(w * 0.72, h - th) * 0.92, b.ink, b.bg); c.fillStyle = b.ink; words(c, lines, x, y + h / 2 - th / 2, w * 0.94, th, b.font);
  }
  c.restore();
}
/** For the menus: a small square badge as an image address. */
const urls = new Map<string, string>();
export function logoUrl(b: Brand, w = 192, h = 96) {
  const key = b.id + w + 'x' + h; let u = urls.get(key); if (u) return u;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d')!; c.fillStyle = b.bg; c.fillRect(0, 0, w, h); drawLogo(c, b, w / 2, h / 2, w * 0.88, h * 0.76); urls.set(key, (u = cv.toDataURL())); return u;
}
/** Just the picture, for very small spaces. */
export function markUrl(b: Brand, s = 80) {
  const key = 'm' + b.id; let u = urls.get(key); if (u) return u;
  const cv = document.createElement('canvas'); cv.width = cv.height = s; const c = cv.getContext('2d')!; c.fillStyle = b.bg; c.fillRect(0, 0, s, s); drawMark(c, b.mark, s / 2, s / 2, s * 0.78, b.ink, b.bg); urls.set(key, (u = cv.toDataURL())); return u;
}
