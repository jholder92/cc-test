// Management-sim camera: three-quarter orbit with smooth pan / zoom / rotate,
// edge scrolling, keyboard control and a follow mode for close inspection.
import { ArcRotateCamera, Scene, Vector3 } from '@babylonjs/core';
import { clamp, damp, dampAngle } from '../util/math';

export class CameraController {
  cam: ArcRotateCamera;
  target = new Vector3(20, 0, 14);
  alpha = -Math.PI / 4 - Math.PI / 2;
  beta = 0.95;
  radius = 38;
  bounds = { minX: 0, maxX: 64, minZ: 0, maxZ: 48 };
  follow: (() => Vector3 | null) | null = null;
  keys = new Set<string>();
  edgeScroll = true;
  private mouse = { x: -1, y: -1, inside: false };
  private drag: { btn: number; x: number; y: number } | null = null;
  blockInput = () => false;

  constructor(scene: Scene, private canvas: HTMLCanvasElement) {
    const cam = new ArcRotateCamera('cam', this.alpha, this.beta, this.radius, this.target.clone(), scene);
    cam.minZ = 0.3; cam.maxZ = 600; cam.fov = 0.72;
    this.cam = cam;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 1 || e.button === 2) { this.drag = { btn: e.button, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); }
    });
    canvas.addEventListener('pointerup', (e) => { if (this.drag && e.button === this.drag.btn) { this.drag = null; canvas.releasePointerCapture(e.pointerId); } });
    canvas.addEventListener('pointermove', (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true;
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      if (this.drag.btn === 2 && !e.shiftKey) { this.alpha -= dx * 0.006; this.beta = clamp(this.beta - dy * 0.005, 0.25, 1.42); }
      else this.panScreen(-dx, dy);
    });
    canvas.addEventListener('pointerleave', () => { this.mouse.inside = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const k = Math.exp(e.deltaY * 0.0012);
      this.radius = clamp(this.radius * k, 3.5, 140);
    }, { passive: false });
    window.addEventListener('keydown', (e) => { if (!(e.target instanceof HTMLInputElement)) this.keys.add(e.key.toLowerCase()); });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  panScreen(dx: number, dy: number) {
    const k = this.radius * 0.0016;
    const fx = Math.cos(this.alpha), fz = Math.sin(this.alpha);
    // camera right vector on the ground plane
    // right = (-fz, fx), forward (away from camera) = (-fx, -fz)
    this.target.x += (-fz * dx - fx * dy) * k;
    this.target.z += (fx * dx - fz * dy) * k;
    this.follow = null;
  }

  focus(x: number, z: number, radius?: number) { this.target.set(x, 0, z); if (radius) this.radius = radius; }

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
        // forward on screen = toward the camera target from the camera = -(fx,fz)
        this.target.x += (-fx * mz - fz * mx) * sp;
        this.target.z += (-fz * mz + fx * mx) * sp;
      }
      if (this.keys.has('q')) this.alpha += dt * 1.6;
      if (this.keys.has('e')) this.alpha -= dt * 1.6;
      if (this.keys.has('=') || this.keys.has('+')) this.radius = clamp(this.radius * (1 - dt * 1.5), 3.5, 140);
      if (this.keys.has('-')) this.radius = clamp(this.radius * (1 + dt * 1.5), 3.5, 140);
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
    c.radius = damp(c.radius, this.radius, 9, dt);
    const tgt = c.target;
    tgt.x = damp(tgt.x, this.target.x, 10, dt);
    tgt.y = damp(tgt.y, this.target.y + (this.radius < 12 ? 1.0 : 0.3), 10, dt);
    if ((window as any).__camY !== undefined) tgt.y = (window as any).__camY;
    tgt.z = damp(tgt.z, this.target.z, 10, dt);
    c.target = tgt;
  }
}
