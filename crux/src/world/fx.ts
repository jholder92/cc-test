// Short-lived effects: chalk clouds, building dust and confetti.
import { Color4, DynamicTexture, ParticleSystem, Vector3, type Scene } from '@babylonjs/core';

const PARTY = ['#e8a13a', '#3f8f94', '#d85a3c', '#f4ead8', '#4d86c0', '#8fb85a'].map((h) => Color4.FromHexString(h + 'ff'));

const CHALK = [new Color4(1, 0.98, 0.94, 0.42), new Color4(0.96, 0.93, 0.87, 0.26)], TINTS = { orange: [new Color4(1, 0.46, 0.06, 0.62), new Color4(0.96, 0.36, 0.03, 0.42)], lemon: [new Color4(0.97, 1, 0.5, 0.55), new Color4(0.9, 0.98, 0.62, 0.36)] };
export class Effects {
  private dust: ParticleSystem; private paper: ParticleSystem; private wet: ParticleSystem;
  private spot = new Vector3(); private spread = 0.05; private rise = 0.2; private push = new Vector3();
  constructor(private scene: Scene) {
    const soft = new DynamicTexture('puff', 64, scene, true);
    const c = soft.getContext() as CanvasRenderingContext2D, g = c.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.5, 'rgba(255,255,255,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64); soft.update(); soft.hasAlpha = true;
    const d = this.dust = new ParticleSystem('dust', 700, scene);
    d.particleTexture = soft; d.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    d.color1 = new Color4(1, 0.98, 0.94, 0.42); d.color2 = new Color4(0.96, 0.93, 0.87, 0.26); d.colorDead = new Color4(1, 1, 1, 0);
    d.minLifeTime = 0.6; d.maxLifeTime = 1.7; d.gravity = new Vector3(0, 0.05, 0); d.emitRate = 0; d.manualEmitCount = 0;
    d.addSizeGradient(0, 0.05, 0.09); d.addSizeGradient(1, 0.28, 0.42); d.addDragGradient(0, 0.2); d.addDragGradient(1, 0.9);
    d.startPositionFunction = (_w, p) => { p.set(this.spot.x + (Math.random() - 0.5) * this.spread, this.spot.y + (Math.random() - 0.5) * this.spread * 0.5, this.spot.z + (Math.random() - 0.5) * this.spread); };
    d.startDirectionFunction = (_w, v) => { const k = 1.4 + Math.random() * 1.6; v.set((Math.random() - 0.5) * 0.5 * (1 + this.spread) + this.push.x * k, Math.random() * this.rise, (Math.random() - 0.5) * 0.5 * (1 + this.spread) + this.push.z * k); };
    d.start();
    const sq = new DynamicTexture('paper', 16, scene, false), k = sq.getContext() as CanvasRenderingContext2D;
    k.fillStyle = '#fff'; k.fillRect(2, 4, 12, 8); sq.update(); sq.hasAlpha = true;
    const p = this.paper = new ParticleSystem('confetti', 1600, scene);
    p.particleTexture = sq; p.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    p.minLifeTime = 3; p.maxLifeTime = 5.5; p.minSize = 0.05; p.maxSize = 0.1; p.gravity = new Vector3(0, -1.5, 0); p.emitRate = 0; p.manualEmitCount = 0;
    p.minAngularSpeed = -9; p.maxAngularSpeed = 9; p.minInitialRotation = 0; p.maxInitialRotation = 6; p.minScaleY = 0.4; p.addDragGradient(0, 0.05); p.addDragGradient(1, 0.72);
    p.startPositionFunction = (_w, q) => { q.set(this.spot.x + (Math.random() - 0.5) * this.spread, this.spot.y + Math.random() * 0.3, this.spot.z + (Math.random() - 0.5) * this.spread); };
    p.startDirectionFunction = (_w, v, q) => { void q; v.set((Math.random() - 0.5) * 5, 3 + Math.random() * 5.5, (Math.random() - 0.5) * 5); };
    p.start();
    const w = this.wet = new ParticleSystem('drops', 900, scene);
    w.particleTexture = soft; w.blendMode = ParticleSystem.BLENDMODE_STANDARD; w.color1 = new Color4(0.86, 0.97, 1, 0.9); w.color2 = new Color4(0.7, 0.9, 0.95, 0.7); w.colorDead = new Color4(0.85, 0.96, 1, 0.1);
    w.minLifeTime = 0.45; w.maxLifeTime = 1.15; w.minSize = 0.04; w.maxSize = 0.14; w.gravity = new Vector3(0, -9.8, 0); w.emitRate = 0; w.manualEmitCount = 0; w.minScaleY = 1; w.maxScaleY = 1.8;
    w.startPositionFunction = (_w, q) => { const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * this.spread; q.set(this.spot.x + Math.cos(a) * r, this.spot.y, this.spot.z + Math.sin(a) * r); };
    w.startDirectionFunction = (_w, v, q) => { const dx = q.position.x - this.spot.x, dz = q.position.z - this.spot.z; v.set(dx * 3.4 + (Math.random() - 0.5) * 0.8, this.rise * (0.35 + Math.random() * 0.75), dz * 3.4 + (Math.random() - 0.5) * 0.8); };
    w.start();
  }
  splash(x: number, y: number, z: number, k = 1) { for (let i = 0; i < 3; i++) this.queue.push({ k: 2, x, y, z, n: Math.round((130 - i * 40) * k), spread: 0.42 - i * 0.09, rise: (3.2 + i * 1.5) * (0.45 + 0.55 * k) }); }
  /** particle systems place new particles when they animate, so one burst is let out per frame */
  private queue: { k: 0 | 1 | 2; x: number; y: number; z: number; n: number; spread: number; rise: number; c?: Color4; tint?: keyof typeof TINTS; dx?: number; dz?: number }[] = [];
  puff(x: number, y: number, z: number, n = 8, spread = 0.08, rise = 0.25, tint?: keyof typeof TINTS, dx = 0, dz = 0) { if (this.queue.length < 40) this.queue.push({ k: 0, x, y, z, n, spread, rise, tint, dx, dz }); }
  confetti(x: number, y: number, z: number, n = 260) { for (const c of PARTY) this.queue.push({ k: 1, x, y, z, n: Math.ceil(n / PARTY.length), spread: 0.6, rise: 0, c }); }
  step(dt: number) {
    this.dust.updateSpeed = this.paper.updateSpeed = this.wet.updateSpeed = Math.max(0, Math.min(0.08, dt));
    const q = this.queue.shift();
    if (!q) return;
    this.spot.set(q.x, q.y, q.z); this.spread = q.spread; this.rise = q.rise;
    if (!q.k) { const c = q.tint ? TINTS[q.tint] : CHALK; this.dust.color1.copyFrom(c[0]); this.dust.color2.copyFrom(c[1]); this.push.set(q.dx ?? 0, 0, q.dz ?? 0); }
    if (q.c) { this.paper.color1.copyFrom(q.c); this.paper.color2.copyFrom(q.c); this.paper.colorDead.copyFrom(q.c); }
    (q.k === 2 ? this.wet : q.k ? this.paper : this.dust).manualEmitCount = q.n;
  }
}
