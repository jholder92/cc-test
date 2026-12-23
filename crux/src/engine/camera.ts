// Management-sim camera: three-quarter orbit where the ground sticks to whatever is
// dragging it.
//
// Input map
//   touch    one finger drags the ground · pinch zooms about the fingers · twist turns
//            the world with your hand · two fingers up/down together tilts
//   trackpad two-finger scroll drags the ground (follows the system scroll direction)
//            pinch zooms about the pointer · twist turns (Safari) · Shift+scroll turns
//   mouse    left-drag drags the ground · right-drag (or Alt/Shift+drag) turns and tilts
//            wheel zooms about the pointer · middle-drag pans
//   keys     WASD/arrows pan · Q/E turn · +/- zoom
import { ArcRotateCamera, Scene, Vector3 } from '@babylonjs/core';
import { clamp, damp, dampAngle } from '../util/math';

type Drag = { mode: 'pan' | 'rotate' | 'pending'; x: number; y: number; sx: number; sy: number; id: number };
type Pinch = { d: number; a: number; cx: number; cy: number; mode: 'free' | 'tilt' | 'undecided'; d0: number; a0: number; cx0: number; cy0: number; ya: number; yb: number; twist: boolean };

// Preserve the existing logical zoom scale used by controls, HUD and audio.
/** Vertical field of view: long enough to stay diorama-like, wide enough for depth. */
export const FOV = 0.5;
export const DOLLY = Math.tan(0.72 / 2) / Math.tan(FOV / 2);
export class CameraController {
  cam: ArcRotateCamera;
  target = new Vector3(20, 0, 14);
  focusHeight = 1.6;
  closeHeight = 1;
  alpha = -Math.PI / 4 - Math.PI / 2;
  beta = 0.95;
  radius = 38;
  bounds = { minX: 0, maxX: 64, minZ: 0, maxZ: 48 };
  follow: (() => Vector3 | null) | null = null;
  keys = new Set<string>();
  edgeScroll = false;
  /** whether a plain left-drag should pan (true for the select tool) */
  leftDragPans = () => true;
  /** distance in px the last primary pointer travelled (used to tell clicks from drags) */
  lastDragDist = 0;
  private mouse = { x: -1, y: -1, inside: false };
  private drag: Drag | null = null;
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: Pinch | null = null;
  /** ground velocity left over after a flick, metres per second */
  private fling = { x: 0, z: 0, t: 0 };
  /** true while fingers or the pointer are holding the ground: the view then follows without lag */
  private held = 0;
  /** last input came from a finger */
  touch = false;
  /** 'auto' tells a trackpad from a mouse wheel by the shape of its events */
  scroll: 'auto' | 'pan' | 'zoom' = 'auto';
  private wheelKind: 'pad' | 'mouse' = 'mouse'; private wheelAt = 0;
  private gesturing = false;
  /** how far the middle of the clear part of the screen is from the middle of the canvas, in pixels: an open menu pushes the gym into view beside it */
  private shift = { x: 0, y: 0 }; private shiftNow = { x: 0, y: 0 };
  setShift(x: number, y: number) { this.shift.x = x; this.shift.y = y; }
  blockInput = () => false;
  static readonly MIN_R = 3.5;
  static readonly MAX_R = 160;

  constructor(scene: Scene, private canvas: HTMLCanvasElement) {
    const cam = new ArcRotateCamera('cam', this.alpha, this.beta, this.radius, this.target.clone(), scene);
    cam.minZ = 0.55; cam.maxZ = 700; cam.fov = FOV;
    cam.radius *= DOLLY;
    this.cam = cam;

    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      this.fling.x = this.fling.z = 0;
      this.touch = e.pointerType === 'touch';
      if (this.touch) {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        canvas.setPointerCapture(e.pointerId);
        if (this.touches.size === 1) { this.lastDragDist = 0; this.drag = { mode: 'pending', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId }; }
        if (this.touches.size === 2) { this.drag = null; this.startPinch(); this.lastDragDist = 99; }
        return;
      }
      if (e.button === 0) this.lastDragDist = 0;
      let mode: Drag['mode'] | null = null;
      if (e.button === 2) mode = 'rotate';
      else if (e.button === 1) mode = 'pan';
      else if (e.button === 0 && (e.altKey || e.shiftKey)) mode = 'rotate';
      else if (e.button === 0) mode = 'pending';
      if (mode) { this.drag = { mode, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); }
      if (e.button === 1) e.preventDefault();
    });
    const end = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.touches.delete(e.pointerId);
        if (this.touches.size < 2) this.pinch = null;
        // lifting one finger of a pinch hands the ground to the other without a jump
        if (this.touches.size === 1) { const [id, q] = [...this.touches.entries()][0]; this.drag = { mode: this.leftDragPans() ? 'pan' : 'pending', x: q.x, y: q.y, sx: q.x, sy: q.y, id }; this.fling.x = this.fling.z = 0; }
        if (this.touches.size === 0) { this.drag = null; if (performance.now() - this.fling.t > 60) this.fling.x = this.fling.z = 0; }
        return;
      }
      if (this.drag && this.drag.id === e.pointerId) { this.drag = null; this.fling.x = this.fling.z = 0; try { canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ } }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = e.pointerType !== 'touch';
      if (e.pointerType === 'touch') {
        if (!this.touches.has(e.pointerId)) return;
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size >= 2 && this.pinch) { this.movePinch(); return; }
      }
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const px = d.x, py = d.y;
      d.x = e.clientX; d.y = e.clientY;
      this.lastDragDist = Math.max(this.lastDragDist, Math.hypot(e.clientX - d.sx, e.clientY - d.sy));
      if (d.mode === 'pending') {
        if (this.lastDragDist < (e.pointerType === 'touch' ? 9 : 6) || !this.leftDragPans()) return;
        d.mode = 'pan'; // the first few pixels are swallowed, so nothing jumps
        return;
      }
      if (d.mode === 'rotate') { this.rotateBy(e.clientX - px, e.clientY - py); return; }
      this.slide(px, py, e.clientX, e.clientY);
    });
    canvas.addEventListener('pointerleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.touch = false;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dy = e.deltaY * unit, dx = e.deltaX * unit;
      if (this.gesturing) return;
      if (e.ctrlKey || e.metaKey) { this.zoomAt(Math.exp(clamp(dy, -60, 60) * 0.011), e.clientX, e.clientY); return; } // trackpad pinch
      if (e.shiftKey) { this.turnBy((Math.abs(dx) > Math.abs(dy) ? dx : dy) * -0.004); return; }
      // decide once per gesture, so one odd event can't flip a scroll into a zoom
      const now = performance.now();
      if (now - this.wheelAt > 260) {
        const w = (e as any).wheelDeltaY as number | undefined;
        const notch = e.deltaMode !== 0 || (Math.abs(dx) < 0.01 && w !== undefined && Math.abs(w) >= 120 && w % 120 === 0 && Math.abs(w + 3 * e.deltaY) > 0.5);
        this.wheelKind = notch ? 'mouse' : 'pad';
      }
      this.wheelAt = now;
      const pan = this.scroll === 'pan' || (this.scroll === 'auto' && this.wheelKind === 'pad');
      if (pan) { this.slide(e.clientX, e.clientY, e.clientX - dx, e.clientY - dy); this.fling.x = this.fling.z = 0; }
      else this.zoomAt(Math.exp(clamp(dy, -240, 240) * 0.0014), e.clientX, e.clientY);
    }, { passive: false });
    // Safari on a Mac reports pinch and twist as gestures. iOS sends the same events on top of
    // the touches already handled above, so they only count when no finger is on the glass.
    let gs = { scale: 1, rotation: 0 };
    const mine = () => this.touches.size === 0 && !this.touch;
    canvas.addEventListener('gesturestart', ((e: any) => { e.preventDefault(); if (e.pointerType !== 'touch') gs = { scale: e.scale, rotation: e.rotation }; this.gesturing = mine(); }) as EventListener);
    canvas.addEventListener('gesturechange', ((e: any) => {
      e.preventDefault();
      if (!mine()) return;
      this.zoomAt(gs.scale / Math.max(0.01, e.scale), e.clientX ?? this.mouse.x, e.clientY ?? this.mouse.y);
      this.turnBy(((e.rotation - gs.rotation) * Math.PI) / 180);
      gs = { scale: e.scale, rotation: e.rotation };
    }) as EventListener);
    canvas.addEventListener('gestureend', ((e: any) => { e.preventDefault(); this.gesturing = false; }) as EventListener);
    window.addEventListener('keydown', (e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) this.keys.add(e.key.toLowerCase()); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.drag = null; this.touches.clear(); this.pinch = null; });
  }

  private pinchState() {
    const [a, b] = [...this.touches.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  private startPinch() {
    const p = this.pinchState(), [a, b] = [...this.touches.values()];
    this.pinch = { ...p, mode: 'undecided', d0: p.d, a0: p.a, cx0: p.cx, cy0: p.cy, ya: a.y, yb: b.y, twist: false };
    this.fling.x = this.fling.z = 0;
  }

  private movePinch() {
    const q = this.pinch!, p = this.pinchState(), [a, b] = [...this.touches.values()];
    const wrap = (r: number) => (r > Math.PI ? r - Math.PI * 2 : r < -Math.PI ? r + Math.PI * 2 : r);
    if (q.mode === 'undecided') {
      const ma = a.y - q.ya, mb = b.y - q.yb, spread = Math.abs(p.d - q.d0), turned = Math.abs(wrap(p.a - q.a0)) * p.d * 0.5;
      const both = Math.min(Math.abs(ma), Math.abs(mb)), side = Math.abs(p.cx - q.cx0);
      if (Math.max(spread, turned, side, both) < 9) return;
      // both fingers sliding the same way, up or down, without spreading: tilt
      q.mode = ma * mb > 0 && both > spread * 1.3 && both > turned * 1.3 && both > side * 1.4 ? 'tilt' : 'free';
      Object.assign(q, p);
      return;
    }
    if (q.mode === 'tilt') { this.beta = clamp(this.beta - (p.cy - q.cy) * 0.006, 0.28, 1.45); Object.assign(q, p); this.held = 1; return; }
    // ground under the midpoint stays under the midpoint while it zooms, turns and moves
    const zoom = clamp(q.d / Math.max(20, p.d), 0.7, 1.4);
    if (!q.twist && Math.abs(wrap(p.a - q.a0)) > 0.14) { q.twist = true; q.a = p.a; }
    const da = q.twist ? wrap(p.a - q.a) : 0;
    const g = this.groundUnder(q.cx, q.cy);
    this.radius = clamp(this.radius * zoom, CameraController.MIN_R, CameraController.MAX_R);
    this.alpha += da;
    if (g) this.pin(g, p.cx, p.cy);
    q.d = p.d; q.a = p.a; q.cx = p.cx; q.cy = p.cy;
    this.held = 1; this.follow = null;
  }

  /** Where a screen point meets the floor, for the view the camera is heading to. */
  groundUnder(px: number, py: number): { x: number; z: number } | null {
    const r = this.canvas.getBoundingClientRect(), h = Math.max(1, r.height), t = Math.tan(this.cam.fov / 2);
    const sx = ((px - r.left) - r.width / 2) / (h / 2) * t, sy = (h / 2 - (py - r.top)) / (h / 2) * t;
    const ca = Math.cos(this.alpha), sa = Math.sin(this.alpha), cb = Math.cos(this.beta), sb = Math.sin(this.beta);
    // camera axes: d points from the target to the eye
    const dx = ca * sb, dy = cb, dz = sa * sb, rx = -sa, rz = ca, ux = -ca * cb, uy = sb, uz = -sa * cb;
    const R = this.radius * DOLLY;
    const q = 2 * t / h * R, ex = -this.shift.x * q, ey = this.shift.y * q; // the eye steps aside by as much
    const vx = -dx + rx * sx + ux * sy, vy = -dy + uy * sy, vz = -dz + rz * sx + uz * sy;
    if (vy > -0.04) return null;
    const k = Math.min(-(this.lookHeight() + dy * R + uy * ey) / vy, R * 3.2);
    return { x: this.target.x + dx * R + rx * ex + ux * ey + vx * k, z: this.target.z + dz * R + rz * ex + uz * ey + vz * k };
  }
  private lookHeight() { return this.target.y + this.closeHeight + (this.focusHeight - this.closeHeight) * clamp((this.radius - 8) / 12, 0, 1); }

  /** Move the camera so a floor point sits under a screen point. */
  private pin(g: { x: number; z: number }, px: number, py: number) {
    const n = this.groundUnder(px, py);
    if (!n) return { x: 0, z: 0 };
    const mx = g.x - n.x, mz = g.z - n.z;
    this.target.x += mx; this.target.z += mz;
    return { x: mx, z: mz };
  }

  /** Drag the floor from one screen point to another. */
  private slide(x0: number, y0: number, x1: number, y1: number) {
    const g = this.groundUnder(x0, y0) ?? this.groundUnder(x0, y0 + this.canvas.clientHeight * 0.25);
    if (!g) return;
    const n = this.groundUnder(x0, y0) ? this.pin(g, x1, y1) : this.pin(g, x1, y1 + this.canvas.clientHeight * 0.25);
    const now = performance.now(), dt = clamp((now - this.fling.t) / 1000, 0.004, 0.05);
    this.fling.x = this.fling.x * 0.55 + (n.x / dt) * 0.45; this.fling.z = this.fling.z * 0.55 + (n.z / dt) * 0.45; this.fling.t = now;
    this.held = 1; this.follow = null;
  }

  /** Orbit by a drag, as if the near edge of the floor were in your hand. */
  rotateBy(dx: number, dy: number) { this.alpha -= dx * 0.006; this.beta = clamp(this.beta - dy * 0.005, 0.28, 1.45); this.held = 1; }
  /** Turn the world: positive is clockwise on screen. */
  turnBy(a: number) { this.alpha += a; this.held = 1; }
  zoomBy(k: number) { this.radius = clamp(this.radius * k, CameraController.MIN_R, CameraController.MAX_R); }
  /** Zoom about a point on screen, keeping what's under it in place. */
  zoomAt(k: number, px: number, py: number) {
    if (this.follow) { this.zoomBy(k); return; }
    const g = this.groundUnder(px, py);
    this.zoomBy(k);
    if (g) this.pin(g, px, py);
  }
  /** Rotate by a quarter turn (on-screen buttons). */
  turn(dir: 1 | -1) { this.alpha += (dir * Math.PI) / 4; }
  tilt(dir: 1 | -1) { this.beta = clamp(this.beta + dir * 0.18, 0.28, 1.45); }

  /** Hero framing: set target and zoom so a box (the building) fills the view
   *  at the current alpha/beta, with a small margin for the HUD. */
  fitBox(x0: number, x1: number, z0: number, z1: number, h: number, aspect: number, margin = 1.06) {
    const a = this.alpha, b = this.beta;
    const d = [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
    const r = [-Math.sin(a), 0, Math.cos(a)];
    const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = h * 0.3;
    let hu = 0, hr = 0;
    for (const x of [x0, x1]) for (const y of [0, h]) for (const z of [z0, z1]) {
      const v = [x - cx, y - cy, z - cz];
      hr = Math.max(hr, Math.abs(v[0] * r[0] + v[1] * r[1] + v[2] * r[2]));
      hu = Math.max(hu, Math.abs(v[0] * u[0] + v[1] * u[1] + v[2] * u[2]));
    }
    const t = Math.tan(this.cam.fov / 2);
    const dist = Math.max(hu / t, hr / (t * aspect)) * margin;
    this.target.set(cx, 0, cz);
    this.radius = clamp(dist / DOLLY, CameraController.MIN_R, CameraController.MAX_R);
    this.follow = null;
  }

  focus(x: number, z: number, radius?: number) { this.target.set(x, 0, z); if (radius) this.radius = radius; this.follow = null; }

  update(dt: number) {
    if (!this.blockInput()) {
      const sp = this.radius * 1.1 * dt;
      const fx = Math.cos(this.alpha), fz = Math.sin(this.alpha);
      let mx = 0, mz = 0;
      if (this.keys.has('w') || this.keys.has('arrowup')) mz += 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) mz -= 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) mx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) mx += 1;
      if (this.edgeScroll && this.mouse.inside && !this.drag) {
        const m = 6, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
        if (this.mouse.x < m) mx -= 1; if (this.mouse.x > w - m) mx += 1;
        if (this.mouse.y < m) mz += 1; if (this.mouse.y > h - m) mz -= 1;
      }
      if (mx || mz) {
        this.follow = null;
        this.target.x += (-fx * mz - fz * mx) * sp;
        this.target.z += (-fz * mz + fx * mx) * sp;
      }
      if (this.keys.has('q')) this.alpha += dt * 1.6;
      if (this.keys.has('e')) this.alpha -= dt * 1.6;
      if (this.keys.has('=') || this.keys.has('+')) this.zoomBy(1 - dt * 1.5);
      if (this.keys.has('-')) this.zoomBy(1 + dt * 1.5);
    }
    // a flick carries on and slows down
    if (!this.drag && !this.pinch && (this.fling.x || this.fling.z)) {
      const v = Math.hypot(this.fling.x, this.fling.z), cap = this.radius * 2.2, q = v > cap ? cap / v : 1, f = Math.exp(-dt * 4.2);
      this.fling.x *= q * f; this.fling.z *= q * f;
      this.target.x += this.fling.x * dt; this.target.z += this.fling.z * dt;
      if (v < this.radius * 0.02) this.fling.x = this.fling.z = 0;
      this.held = Math.max(this.held, 0.6);
    }
    if (this.follow) {
      const p = this.follow();
      if (p) { this.target.x = damp(this.target.x, p.x, 6, dt); this.target.z = damp(this.target.z, p.z, 6, dt); this.target.y = damp(this.target.y, Math.max(0, p.y - 0.9), 4, dt); }
      else this.follow = null;
    } else this.target.y = damp(this.target.y, 0, 3, dt);
    this.target.x = clamp(this.target.x, this.bounds.minX - 7, this.bounds.maxX + 7);
    this.target.z = clamp(this.target.z, this.bounds.minZ - 7, this.bounds.maxZ + 7);
    const c = this.cam;
    // one shared rate, so zooming about a point doesn't drift; close to instant while held
    this.held = this.drag || this.pinch ? Math.max(this.held, 0.5) : Math.max(0, this.held - dt * 3);
    const rate = 11 + 34 * clamp(this.held, 0, 1);
    c.alpha = dampAngle(c.alpha, this.alpha, rate, dt);
    c.beta = damp(c.beta, this.beta, rate, dt);
    c.radius = damp(c.radius, this.radius * DOLLY, rate, dt);
    const tgt = c.target;
    tgt.x = damp(tgt.x, this.target.x, rate, dt);
    tgt.y = damp(tgt.y, this.lookHeight(), rate, dt);
    tgt.z = damp(tgt.z, this.target.z, rate, dt);
    c.target = tgt;
    const s = this.shiftNow; s.x = damp(s.x, this.shift.x, 9, dt); s.y = damp(s.y, this.shift.y, 9, dt);
    const px = 2 * Math.tan(c.fov / 2) / Math.max(1, this.canvas.clientHeight) * c.radius; c.targetScreenOffset.set(s.x * px, -s.y * px);
  }

  /** Portrait screens get a taller field of view so the room isn't seen through a letterbox. */
  fitScreen() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1, a = w / h;
    this.cam.fov = a >= 1 ? FOV : 2 * Math.atan(Math.tan(FOV / 2) * Math.min(1.75, Math.pow(1 / a, 0.8)));
  }
}
