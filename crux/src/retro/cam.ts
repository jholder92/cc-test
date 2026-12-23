// Getting about in the flat view. Same gestures as the main camera, but the picture only ever turns by
// quarters and only zooms by whole pixels, so everything stays crisp.
import { clamp } from '../util/math';
import { HX, HY, VY, backX, backZ, turnA, turnB } from './iso';

type P = { x: number; y: number };
export class RetroCam {
  target = { x: 20, y: 0, z: 14 }; radius = 24; rot = 0;
  bounds = { minX: 0, maxX: 64, minZ: 0, maxZ: 48 };
  follow: (() => { x: number; y: number; z: number } | null) | null = null;
  keys = new Set<string>(); edgeScroll = false; leftDragPans = () => true; lastDragDist = 0; touch = false; scroll: 'auto' | 'pan' | 'zoom' = 'auto'; blockInput = () => false;
  private shift = { x: 0, y: 0 }; private now = { x: 0, y: 0 }; private drag: { mode: 'pan' | 'turn' | 'wait'; x: number; y: number; sx: number; sy: number; id: number } | null = null; private fingers = new Map<number, P>(); private pinch: { d: number; a: number; cx: number; cy: number } | null = null; private spun = 0; private fling = { x: 0, y: 0, t: 0 }; private mouse = { x: -1, y: -1, inside: false }; private wheelPad = false; private wheelAt = 0; private off: (() => void)[] = [];
  setShift(x: number, y: number) { this.shift.x = x; this.shift.y = y; }

  constructor(private canvas: HTMLCanvasElement) {
    canvas.style.touchAction = 'none';
    const on = <K extends string>(el: EventTarget, k: K, f: (e: any) => void, o?: AddEventListenerOptions) => { el.addEventListener(k, f, o); this.off.push(() => el.removeEventListener(k, f)); };
    on(canvas, 'pointerdown', (e: PointerEvent) => {
      this.fling.x = this.fling.y = 0; this.touch = e.pointerType === 'touch';
      if (this.touch) { this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); if (this.fingers.size === 2) { this.drag = null; this.pinch = this.span(); this.lastDragDist = 99; this.spun = 0; return; } }
      if (this.fingers.size > 1) return; if (e.button === 0) this.lastDragDist = 0;
      const mode = e.button === 2 || (e.button === 0 && (e.altKey || e.shiftKey)) ? 'turn' : e.button === 1 ? 'pan' : 'wait'; this.spun = 0;
      this.drag = { mode, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); if (e.button === 1) e.preventDefault();
    });
    const end = (e: PointerEvent) => {
      this.fingers.delete(e.pointerId); if (this.fingers.size < 2) this.pinch = null;
      if (this.fingers.size === 1) { const [id, q] = [...this.fingers.entries()][0]; this.drag = { mode: this.leftDragPans() ? 'pan' : 'wait', x: q.x, y: q.y, sx: q.x, sy: q.y, id }; this.fling.x = this.fling.y = 0; return; }
      if (this.drag?.id === e.pointerId) { this.drag = null; if (e.pointerType !== 'touch' || performance.now() - this.fling.t > 60) this.fling.x = this.fling.y = 0; }
    };
    on(canvas, 'pointerup', end); on(canvas, 'pointercancel', end);
    on(canvas, 'pointermove', (e: PointerEvent) => {
      this.mouse = { x: e.clientX, y: e.clientY, inside: e.pointerType !== 'touch' };
      if (this.fingers.has(e.pointerId)) { this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.pinch && this.fingers.size > 1) { const p = this.pinch, q = this.span(); this.slide(q.cx - p.cx, q.cy - p.cy); this.zoomAt(p.d / Math.max(20, q.d), q.cx, q.cy); let da = q.a - p.a; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2; this.spun += da; if (Math.abs(this.spun) > 0.7) { this.turn(this.spun > 0 ? 1 : -1); this.spun = 0; } this.pinch = q; return; } }
      const d = this.drag; if (!d || d.id !== e.pointerId) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; this.lastDragDist = Math.max(this.lastDragDist, Math.hypot(e.clientX - d.sx, e.clientY - d.sy));
      if (d.mode === 'wait') { if (this.lastDragDist >= (e.pointerType === 'touch' ? 9 : 6) && this.leftDragPans()) d.mode = 'pan'; return; }
      if (d.mode === 'turn') { this.rotateBy(dx); return; }
      this.slide(dx, dy); const t = performance.now(), dt = clamp((t - this.fling.t) / 1000, 0.004, 0.05); this.fling = { x: this.fling.x * 0.55 + (dx / dt) * 0.45, y: this.fling.y * 0.55 + (dy / dt) * 0.45, t };
    });
    on(canvas, 'pointerleave', () => { this.mouse.inside = false; }); on(canvas, 'contextmenu', (e: Event) => e.preventDefault());
    on(canvas, 'wheel', (e: WheelEvent) => {
      e.preventDefault(); this.touch = false; const u = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1, dy = e.deltaY * u, dx = e.deltaX * u;
      if (e.ctrlKey || e.metaKey) { this.zoomAt(Math.exp(clamp(dy, -60, 60) * 0.011), e.clientX, e.clientY); return; }
      const t = performance.now(); if (t - this.wheelAt > 260) { const w = (e as any).wheelDeltaY as number | undefined; this.wheelPad = !(e.deltaMode !== 0 || (Math.abs(dx) < 0.01 && w !== undefined && Math.abs(w) >= 120 && w % 120 === 0 && Math.abs(w + 3 * e.deltaY) > 0.5)); } this.wheelAt = t;
      if (this.scroll === 'pan' || (this.scroll === 'auto' && this.wheelPad)) this.slide(-dx, -dy); else this.zoomAt(Math.exp(clamp(dy, -240, 240) * 0.0022), e.clientX, e.clientY);
    }, { passive: false });
    on(window, 'keydown', (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return; const k = e.key.toLowerCase(); if (!e.repeat && (k === 'q' || k === 'e') && !this.blockInput()) this.turn(k === 'q' ? 1 : -1); this.keys.add(k); });
    on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase())); on(window, 'blur', () => { this.keys.clear(); this.drag = null; this.fingers.clear(); this.pinch = null; });
  }
  dispose() { for (const f of this.off) f(); }
  private span() { const [a, b] = [...this.fingers.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; }

  // ---------- how big a pixel is
  get dpr() { return Math.max(1, Math.round(window.devicePixelRatio || 1)); }
  /** screen pixels to each drawn pixel: always a whole number */
  get k() { return clamp(Math.round((40 / this.radius) * this.dpr), 1, 6 * this.dpr); }
  get zoom() { return this.k / this.dpr; }
  get cam() { return { radius: this.radius }; }
  /** the compass in the older menus thinks in angles */
  get alpha() { return (this.rot * Math.PI) / 2 + Math.PI / 4; } set alpha(v: number) { this.rot = ((Math.round((v - Math.PI / 4) / (Math.PI / 2)) % 4) + 4) % 4; }
  beta = 0.95;

  /** a point in the room to a point on the canvas, in page pixels */
  toScreen(x: number, y: number, z: number) { const a = turnA(this.rot, x - this.target.x, z - this.target.z), b = turnB(this.rot, x - this.target.x, z - this.target.z), q = this.zoom; return { x: this.canvas.clientWidth / 2 + this.now.x + (a - b) * HX * q, y: this.canvas.clientHeight / 2 + this.now.y + ((a + b) * HY - (y - this.target.y) * VY) * q }; }
  toFloor(px: number, py: number) { const q = this.zoom, s = (px - this.canvas.clientWidth / 2 - this.now.x) / (HX * q), t = (py - this.canvas.clientHeight / 2 - this.now.y - this.target.y * VY * q) / (HY * q), a = (s + t) / 2, b = (t - s) / 2; return { x: this.target.x + backX(this.rot, a, b), z: this.target.z + backZ(this.rot, a, b) }; }
  private slide(dx: number, dy: number) { const q = this.zoom, s = -dx / (HX * q), t = -dy / (HY * q), a = (s + t) / 2, b = (t - s) / 2; this.target.x += backX(this.rot, a, b); this.target.z += backZ(this.rot, a, b); this.follow = null; }
  zoomBy(k: number) { if (k < 0.8 || k > 1.25) { this.radius = (40 * this.dpr) / clamp(this.k + (k < 1 ? 1 : -1), 1, 5 * this.dpr); return; } this.radius = clamp(this.radius * k, 7.5, 38 * this.dpr * 1.5); }
  zoomAt(k: number, px: number, py: number) { const r = this.canvas.getBoundingClientRect(), x = px - r.left, y = py - r.top, g = this.toFloor(x, y), f = this.follow; this.zoomBy(k); if (f) return; const n = this.toFloor(x, y); this.target.x += g.x - n.x; this.target.z += g.z - n.z; }
  turn(d: 1 | -1) { this.rot = (this.rot + d + 4) % 4; }
  tilt(_d: 1 | -1) { /* always seen from the same height */ }
  rotateBy(dx: number, _dy = 0) { this.spun += dx; if (Math.abs(this.spun) > 110) { this.turn(this.spun > 0 ? -1 : 1); this.spun = 0; } }
  turnBy(a: number) { this.rotateBy(a * 140); }
  focus(x: number, z: number, radius?: number) { this.target.x = x; this.target.z = z; if (radius) this.radius = Math.max(radius, 13); this.follow = null; }

  update(dt: number) {
    if (!this.blockInput()) {
      let mx = 0, my = 0; const K = this.keys; if (K.has('w') || K.has('arrowup')) my = 1; if (K.has('s') || K.has('arrowdown')) my = -1; if (K.has('a') || K.has('arrowleft')) mx = 1; if (K.has('d') || K.has('arrowright')) mx = -1;
      if (this.edgeScroll && this.mouse.inside && !this.drag) { const w = innerWidth, h = innerHeight; if (this.mouse.x < 6) mx = 1; if (this.mouse.x > w - 6) mx = -1; if (this.mouse.y < 6) my = 1; if (this.mouse.y > h - 6) my = -1; }
      if (mx || my) this.slide(mx * 620 * dt, my * 620 * dt);
      if (K.has('=') || K.has('+')) this.zoomBy(1 - dt * 1.5); if (K.has('-')) this.zoomBy(1 + dt * 1.5);
    }
    if (!this.drag && !this.pinch && (this.fling.x || this.fling.y)) { const f = Math.exp(-dt * 5); this.fling.x *= f; this.fling.y *= f; this.slide(this.fling.x * dt, this.fling.y * dt); if (Math.hypot(this.fling.x, this.fling.y) < 12) this.fling.x = this.fling.y = 0; }
    const t = this.target; let ty = 0;
    if (this.follow) { const p = this.follow(); if (p) { const e = 1 - Math.exp(-dt * 6); t.x += (p.x - t.x) * e; t.z += (p.z - t.z) * e; ty = Math.max(0, p.y - 0.9); } else this.follow = null; }
    t.y += (ty - t.y) * (1 - Math.exp(-dt * 4)); t.x = clamp(t.x, this.bounds.minX - 6, this.bounds.maxX + 6); t.z = clamp(t.z, this.bounds.minZ - 6, this.bounds.maxZ + 6);
    const e = 1 - Math.exp(-dt * 9); this.now.x += (this.shift.x - this.now.x) * e; this.now.y += (this.shift.y - this.now.y) * e;
  }
}
