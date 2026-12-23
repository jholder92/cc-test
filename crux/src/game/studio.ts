// A photo studio for people: the same models that walk round the gym, sat in front of three
// lamps and photographed one at a time for the menus. It has its own small scene, so nothing
// in the gym is disturbed, and it only takes a picture when a menu asks for one.
import { ArcRotateCamera, Color3, Color4, Constants, DirectionalLight, HemisphericLight, ImageProcessingConfiguration, RenderTargetTexture, Scene, Vector3, type AbstractEngine } from '@babylonjs/core';
import type { Appearance } from '../character/appearance';
import { CharacterView, type CharacterWorld } from '../character/characterView';
import { V3 } from '../util/math';
import type { Agent } from '../sim/agentTypes';

const SIZE = 256, KEEP = 90;
interface Ask { key: string; ap: Appearance; mood: number; tell: ((url: string) => void)[] }
/** Faces come in three moods, so a small change of heart doesn't need a new picture. */
export const moodBand = (m: number) => (m > 0.72 ? 2 : m > 0.42 ? 1 : 0);

export class Studio {
  private scene: Scene | null = null; private cam!: ArcRotateCamera; private film!: RenderTargetTexture;
  private done = new Map<string, string>(); private queue: Ask[] = [];
  private sitter: { ask: Ask; view: CharacterView; age: number } | null = null; private busy = false; private closed = false;
  constructor(private engine: AbstractEngine) {}

  have(key: string) { return this.done.get(key); }
  /** Ask for a picture. The answer comes a moment later. */
  ask(key: string, ap: () => Appearance, mood: number, tell: (url: string) => void) {
    const has = this.done.get(key); if (has) { tell(has); return () => {}; }
    let q = this.queue.find((x) => x.key === key) ?? (this.sitter?.ask.key === key ? this.sitter.ask : undefined);
    if (!q) this.queue.push((q = { key, ap: ap(), mood, tell: [] }));
    const a = q; a.tell.push(tell);
    return () => { a.tell = a.tell.filter((f) => f !== tell); if (!a.tell.length) this.queue = this.queue.filter((x) => x !== a); };
  }

  private open() {
    const e = this.engine, s = (this.scene = new Scene(e, { virtual: true }));
    s.metadata = { studio: true }; s.autoClear = true; s.skipPointerMovePicking = true; s.clearColor = new Color4(0, 0, 0, 0); s.ambientColor = Color3.Black();
    const ip = s.imageProcessingConfiguration; ip.toneMappingEnabled = true; ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_KHR_PBR_NEUTRAL; ip.contrast = 1.12; ip.exposure = 1;
    const sky = new HemisphericLight('fill', Vector3.Up(), s); sky.diffuse = new Color3(1, 0.98, 0.96); sky.groundColor = new Color3(0.5, 0.44, 0.46); sky.intensity = 1.05; sky.specular = Color3.Black();
    const lamp = (x: number, y: number, z: number, c: string, k: number) => { const l = new DirectionalLight('lamp', new Vector3(-x, -y, -z).normalize(), s); l.diffuse = Color3.FromHexString(c); l.intensity = k; return l; };
    lamp(0.75, 0.8, 1, '#FFF0DC', 2.1); lamp(-1, 0.55, -0.7, '#9CC4FF', 2.6); lamp(0.9, 0.5, -0.9, '#FFC48A', 1.9);
    this.cam = new ArcRotateCamera('portrait', Math.PI / 2 + 0.3, 1.5, 1.5, new Vector3(0, 1.5, 0), s); this.cam.fov = 0.5; this.cam.minZ = 0.1; this.cam.maxZ = 20;
    this.film = new RenderTargetTexture('film', SIZE, s, { generateMipMaps: false, type: Constants.TEXTURETYPE_UNSIGNED_BYTE, samples: 4 }); this.film.clearColor = new Color4(0, 0, 0, 0);
    this.cam.outputRenderTarget = this.film;
  }

  /** Called once a frame, before the gym is drawn. Does nothing unless somebody is waiting. */
  step() {
    if (this.closed || this.busy) return;
    if (!this.sitter) {
      const q = this.queue.shift(); if (!q) return;
      if (!this.scene) this.open();
      const v = new CharacterView(this.scene!, q.ap, 1), a = { id: 1, kind: 'staff', x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vz: 0, anim: 'idle', animVar: 0, animT: 0, seatH: 0.45, look: { x: -0.42, y: 1.5, z: 2.2 }, climb: null, carry: 'none', shoes: 'street', harness: false, chalk: false, talking: -1, bubble: null, bubbleT: 0, visible: true, ai: {} } as unknown as Agent;
      const w: CharacterWorld = { wall: () => undefined, agent: () => undefined, time: 0.4 };
      for (let i = 0; i < 16; i++) { w.time += 0.05; a.animT += 0.05; v.update(0.05, a, w, 0); }
      v.express(q.mood); const h = v.headWorld(new V3());
      this.cam.target.set(h.x * 0.6 - 0.01, h.y + 0.085 * v.rig.layout.scaleY, 0.02); this.cam.radius = 1.3 * v.rig.layout.scaleY;
      this.sitter = { ask: q, view: v, age: 0 };
    }
    const it = this.sitter, s = this.scene!;
    if (!s.isReady(true) && it.age++ < 240) return; // the shaders are still being put together
    s.render(); this.busy = true;
    void Promise.resolve(this.film.readPixels()).then((px) => {
      if (this.closed) return;
      const url = px && develop(px as Uint8Array); it.view.dispose(); this.sitter = null; this.busy = false;
      if (!url) return;
      this.done.set(it.ask.key, url); if (this.done.size > KEEP) this.done.delete(this.done.keys().next().value!);
      for (const f of it.ask.tell) f(url);
    }, () => { it.view.dispose(); this.sitter = null; this.busy = false; });
  }
  dispose() { this.closed = true; this.scene?.dispose(); this.scene = null; this.queue = []; this.done.clear(); }
}

let table: HTMLCanvasElement | null = null;
function develop(px: Uint8Array) {
  const k = (table ??= document.createElement('canvas')); k.width = k.height = SIZE;
  const c = k.getContext('2d')!, im = c.createImageData(SIZE, SIZE), d = im.data;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, j = ((SIZE - 1 - y) * SIZE + x) * 4, a = px[j + 3]; if (!a) continue;
    for (let n = 0; n < 3; n++) d[i + n] = Math.min(255, (px[j + n] * 255) / a); d[i + 3] = a;
  }
  c.putImageData(im, 0, 0); return k.toDataURL('image/webp', 0.9);
}
