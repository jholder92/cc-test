// Management-sim camera: three-quarter orbit with smooth pan / zoom / rotate.
//
// Input map
//   mouse   left-drag (select tool) pan · right-drag rotate+tilt · middle-drag pan
//           Alt/Shift + left-drag rotate+tilt · wheel zoom · Shift+wheel rotate
//   trackpad pinch zoom · two-finger horizontal swipe rotate · Safari rotate gesture
//   touch   one finger pan · two fingers pinch-zoom, twist-rotate, move-pan
//   keys    WASD/arrows pan · Q/E rotate · R/F tilt (when no tool) · +/- zoom
import { ArcRotateCamera, Scene, Vector3 } from '@babylonjs/core';
import { clamp, damp, dampAngle } from '../util/math';

type Drag = { mode: 'pan' | 'rotate' | 'pending'; x: number; y: number; sx: number; sy: number; id: number };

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
  private pinch: { d: number; a: number; cx: number; cy: number } | null = null;
  blockInput = () => false;
  static readonly MIN_R = 3.5;
  static readonly MAX_R = 160;

  constructor(scene: Scene, private canvas: HTMLCanvasElement) {
    const cam = new ArcRotateCamera('cam', this.alpha, this.beta, this.radius, this.target.clone(), scene);
    cam.minZ = 0.55; cam.maxZ = 700; cam.fov = FOV;
    cam.radius *= DOLLY;
    this.cam = cam;

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        canvas.setPointerCapture(e.pointerId);
        if (this.touches.size === 1) { this.lastDragDist = 0; this.drag = { mode: this.leftDragPans() ? 'pending' : 'pending', x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, id: e.pointerId }; }
        if (this.touches.size === 2) { this.drag = null; this.pinch = this.pinchState(); this.lastDragDist = 99; }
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
        if (this.touches.size === 0) this.drag = null;
        return;
      }
      if (this.drag && this.drag.id === e.pointerId) { this.drag = null; try { canvas.releasePointerCapture(e.pointerId); } catch { /* ignore */ } }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true;
      if (e.pointerType === 'touch') {
        if (!this.touches.has(e.pointerId)) return;
        this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this.touches.size >= 2 && this.pinch) {
          const p = this.pinchState();
          this.radius = clamp(this.radius * (this.pinch.d / Math.max(10, p.d)), CameraController.MIN_R, CameraController.MAX_R);
          let da = p.a - this.pinch.a; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
          this.alpha -= da;
          this.panScreen(-(p.cx - this.pinch.cx), -(p.cy - this.pinch.cy));
          this.pinch = p;
          return;
        }
      }
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      d.x = e.clientX; d.y = e.clientY;
      this.lastDragDist = Math.max(this.lastDragDist, Math.hypot(e.clientX - d.sx, e.clientY - d.sy));
      if (d.mode === 'pending') {
        if (this.lastDragDist < 6 || !this.leftDragPans()) return;
        d.mode = 'pan';
      }
      if (d.mode === 'rotate') this.rotateBy(dx * 0.006, dy * 0.005);
      else this.panScreen(-dx, -dy);
    });
    canvas.addEventListener('pointerleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dy = e.deltaY * unit, dx = e.deltaX * unit;
      if (e.ctrlKey) { this.zoomBy(Math.exp(dy * 0.01)); return; }       // trackpad pinch
      if (e.shiftKey && Math.abs(dx) < 1) { this.alpha -= dy * 0.004; this.follow = null; return; }
      if (Math.abs(dx) > Math.abs(dy) * 0.6) { this.alpha -= dx * 0.004; return; } // horizontal swipe rotates
      this.zoomBy(Math.exp(dy * 0.0012));
    }, { passive: false });
    // Safari trackpad gestures (pinch + rotate)
    let gs = { scale: 1, rotation: 0 };
    canvas.addEventListener('gesturestart', ((e: any) => { e.preventDefault(); gs = { scale: e.scale, rotation: e.rotation }; }) as EventListener);
    canvas.addEventListener('gesturechange', ((e: any) => {
      e.preventDefault();
      this.zoomBy(gs.scale / Math.max(0.01, e.scale));
      this.alpha -= ((e.rotation - gs.rotation) * Math.PI) / 180;
      gs = { scale: e.scale, rotation: e.rotation };
    }) as EventListener);
    window.addEventListener('keydown', (e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) this.keys.add(e.key.toLowerCase()); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.drag = null; this.touches.clear(); this.pinch = null; });
  }

  private pinchState() {
    const [a, b] = [...this.touches.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y), a: Math.atan2(b.y - a.y, b.x - a.x), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  }

  rotateBy(da: number, db: number) { this.alpha -= da; this.beta = clamp(this.beta - db, 0.28, 1.45); }
  zoomBy(k: number) { this.radius = clamp(this.radius * k, CameraController.MIN_R, CameraController.MAX_R); }
  /** Rotate by a quarter turn (on-screen buttons). */
  turn(dir: 1 | -1) { this.alpha += (dir * Math.PI) / 4; }
  tilt(dir: 1 | -1) { this.beta = clamp(this.beta + dir * 0.18, 0.28, 1.45); }

  panScreen(dx: number, dy: number) {
    // pixels → metres scales with distance and viewport height
    const k = (this.radius * 1.1) / Math.max(300, this.canvas.clientHeight);
    const fx = Math.cos(this.alpha), fz = Math.sin(this.alpha);
    // camera right on ground = (-fz, fx); screen-up on ground = (-fx, -fz)
    this.target.x += (-fz * dx + fx * dy) * k;
    this.target.z += (fx * dx + fz * dy) * k;
    this.follow = null;
  }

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
    if (this.follow) {
      const p = this.follow();
      if (p) { this.target.x = damp(this.target.x, p.x, 6, dt); this.target.z = damp(this.target.z, p.z, 6, dt); this.target.y = damp(this.target.y, Math.max(0, p.y - 0.9), 4, dt); }
      else this.follow = null;
    } else this.target.y = damp(this.target.y, 0, 3, dt);
    this.target.x = clamp(this.target.x, this.bounds.minX - 10, this.bounds.maxX + 10);
    this.target.z = clamp(this.target.z, this.bounds.minZ - 10, this.bounds.maxZ + 10);
    const c = this.cam;
    c.alpha = dampAngle(c.alpha, this.alpha, 10, dt);
    c.beta = damp(c.beta, this.beta, 10, dt);
    c.radius = damp(c.radius, this.radius * DOLLY, 9, dt);
    const tgt = c.target;
    tgt.x = damp(tgt.x, this.target.x, 12, dt);
    tgt.y = damp(tgt.y, this.target.y + (this.closeHeight + (this.focusHeight - this.closeHeight) * clamp((this.radius - 8) / 12, 0, 1)), 10, dt);
    tgt.z = damp(tgt.z, this.target.z, 12, dt);
    c.target = tgt;
  }
}
