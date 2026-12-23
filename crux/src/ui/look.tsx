// Which look the game is in, and the small line-drawn signs turned into pixels when it's the pixel one.
import { Children, Fragment, isValidElement, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';

/** Set before anything is drawn (App.tsx), and again when the setting changes. */
export const look = { pixel: false }, told = new Set<() => void>();
export const setLook = (pixel: boolean) => { if (look.pixel === pixel) return; look.pixel = pixel; queueMicrotask(() => told.forEach((f) => f())); };
const listen = (f: () => void) => { told.add(f); return () => { told.delete(f); }; };
/** the picture file for this look: `ui/icons.webp` in 3D, `ui/px-icons.png` in pixel art */
export const art = (dir: 'ui' | 'menu', name: string) => (look.pixel ? `${dir}/px-${name}.png` : `${dir}/${name}.webp`);

type Shape = { t: string; p: Record<string, any>; kids: Shape[] };
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const fromReact = (n: ReactNode): Shape[] => Children.toArray(n).flatMap((c) => { if (!isValidElement<Record<string, any>>(c)) return []; if (c.type === Fragment) return fromReact(c.props.children); if (typeof c.type !== 'string') return []; const p: Record<string, any> = {}; for (const [k, v] of Object.entries(c.props)) if (k !== 'children') p[k === 'viewBox' ? k : kebab(k)] = v; return [{ t: c.type, p, kids: fromReact(c.props.children) }]; });
const fromDom = (e: Element): Shape[] => [...e.children].map((c) => ({ t: c.tagName, p: Object.fromEntries([...c.attributes].map((a) => [a.name, a.value])), kids: fromDom(c) }));
const HERE = '#ff00fe', done = new Map<string, { d: string; c: string; o: number }[]>(); let pad: CanvasRenderingContext2D | null = null;
/** the shapes on a grid `n` across, as one path of squares for each colour. `mine` stands for "the text colour here". */
function squares(shapes: Shape[], box: number[], n: number) {
  const key = n + JSON.stringify(box) + JSON.stringify(shapes), was = done.get(key); if (was) return was;
  const S = 6, h = Math.max(1, Math.round((n * box[3]) / box[2])); pad ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!; const g = pad; g.canvas.width = n * S; g.canvas.height = h * S; g.setTransform((n * S) / box[2], 0, 0, (h * S) / box[3], (-box[0] * n * S) / box[2], (-box[1] * h * S) / box[3]);
  const cols: string[] = [], unit = box[2] / n, paint = (s: Shape, up: Record<string, any>) => {
    const p = { ...up, ...s.p }, o = +(p.opacity ?? 1), F = p.fill ?? '#000', K = p.stroke ?? 'none', num = (k: string) => parseFloat(p[k] ?? 0); g.save();
    const m = /rotate\(([-\d.]+)[ ,]*([-\d.]*)[ ,]*([-\d.]*)\)/.exec(s.p.transform ?? ''); if (m) { g.translate(+m[2] || 0, +m[3] || 0); g.rotate((+m[1] * Math.PI) / 180); g.translate(-m[2] || 0, -m[3] || 0); }
    let path: Path2D | null = null; if (s.t === 'path') path = new Path2D(p.d); else if (s.t === 'circle') { path = new Path2D(); path.arc(num('cx'), num('cy'), num('r'), 0, 7); } else if (s.t === 'ellipse') { path = new Path2D(); path.ellipse(num('cx'), num('cy'), num('rx'), num('ry'), 0, 0, 7); } else if (s.t === 'rect') { path = new Path2D(); path.rect(num('x'), num('y'), num('width'), num('height')); } else if (s.t === 'line') path = new Path2D(`M${p.x1} ${p.y1}L${p.x2} ${p.y2}`); else if (s.t === 'polyline' || s.t === 'polygon') path = new Path2D('M' + p.points + (s.t === 'polygon' ? 'z' : ''));
    const ink = (c: string) => { const q = c === 'currentColor' ? HERE : c; const k = q + '|' + o; if (!cols.includes(k)) cols.push(k); return `rgb(${(cols.indexOf(k) + 1) * 12},0,0)`; };
    if (path) { if (F !== 'none') { g.fillStyle = ink(F); g.fill(path, p['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero'); } if (K !== 'none') { g.strokeStyle = ink(K); g.lineWidth = Math.max(+(p['stroke-width'] ?? 1), unit * 1.12); g.lineCap = p['stroke-linecap'] ?? 'butt'; g.lineJoin = p['stroke-linejoin'] ?? 'miter'; if (p['stroke-dasharray']) g.setLineDash(String(p['stroke-dasharray']).split(/[ ,]+/).map(Number)); g.stroke(path); } }
    for (const k of s.kids) paint(k, Object.fromEntries(Object.entries(p).filter(([q]) => /^(fill|stroke|opacity)/.test(q)))); g.restore();
  };
  for (const s of shapes) paint(s, {}); const px = g.getImageData(0, 0, n * S, h * S).data, d: string[] = cols.map(() => '');
  for (let y = 0; y < h; y++) for (let x = 0, run = -1, from = 0; x <= n; x++) { let best = -1; if (x < n) { const t = cols.map(() => 0); let all = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = 4 * ((y * S + j) * n * S + x * S + i); if (px[k + 3] < 128) continue; const c = Math.round(px[k] / 12) - 1; if (t[c] !== undefined) { t[c]++; all++; } } if (all > S * S * 0.42) best = t.indexOf(Math.max(...t)); } if (best !== run) { if (run >= 0) d[run] += `M${from} ${y}h${x - from}v1h${from - x}z`; run = best; from = x; } }
  const out = cols.map((c, i) => { const [col, o] = c.split('|'); return { d: d[i], c: col === HERE ? 'currentColor' : col, o: +o }; }).filter((q) => q.d); done.set(key, out); return out;
}
interface SvgProps { viewBox: string; className?: string; width?: number | string; height?: number | string; style?: CSSProperties; children?: ReactNode; /** squares across, in the pixel look */ px?: number; 'aria-hidden'?: 'true' }
/** An ordinary little drawing in the 3D look; the same one on a pixel grid in the other. */
export function Svg({ children, px = 16, ...p }: SvgProps) {
  if (!useSyncExternalStore(listen, () => look.pixel)) return <svg {...p}>{children}</svg>;
  const box = p.viewBox.split(/[ ,]+/).map(Number), h = Math.max(1, Math.round((px * box[3]) / box[2]));
  return <svg {...p} viewBox={`0 0 ${px} ${h}`} shapeRendering="crispEdges">{squares(fromReact(children), box, px).map((q, i) => <path key={i} d={q.d} fill={q.c} opacity={q.o < 1 ? q.o : undefined} />)}</svg>;
}
/** The same for a drawing kept as text. */
export function pixelText(svg: string, px = 16) {
  if (!look.pixel) return svg; const e = new DOMParser().parseFromString(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml').documentElement, box = (e.getAttribute('viewBox') ?? '0 0 24 24').split(' ').map(Number);
  return `<svg viewBox="0 0 ${px} ${px}" shape-rendering="crispEdges" style="${e.getAttribute('style') ?? ''}">${squares(fromDom(e), box, px).map((q) => `<path d="${q.d}" fill="${q.c}" opacity="${q.o}"/>`).join('')}</svg>`;
}
