// Short-lived things: chalk, confetti, splashes, foam cubes, hearts, frosty breath, steam and snow.
import { ink } from './iso';
import type { Live } from './live';
import type { Room } from './room';

const PARTY = [ink(255, 170, 50), ink(60, 200, 200), ink(255, 90, 66), ink(255, 246, 220), ink(80, 150, 255), ink(140, 220, 80), ink(255, 110, 180)], FOAM = [ink(255, 106, 60), ink(255, 210, 60), ink(55, 182, 255), ink(99, 214, 90), ink(255, 95, 168)];
type Kind = 'puff' | 'paper' | 'drop' | 'cube' | 'heart' | 'spark' | 'steam' | 'note';
interface Bit { k: Kind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; c: number; r: number; floor: number }
const R0 = (n: number) => (Math.random() - 0.5) * 2 * n;
export class Bits {
  all: Bit[] = [];
  private add(k: Kind, x: number, y: number, z: number, v: [number, number, number], life: number, c: number, r = 1, floor = 0) { if (this.all.length < 1400) this.all.push({ k, x, y, z, vx: v[0], vy: v[1], vz: v[2], t: 0, life: life * (0.75 + Math.random() * 0.5), c, r, floor }); }
  puff(x: number, y: number, z: number, n = 8, spread = 0.08, rise = 0.25, c = ink(255, 252, 244), dx = 0, dz = 0) { for (let i = 0; i < n; i++) this.add('puff', x + R0(spread), y + R0(spread * 0.5), z + R0(spread), [R0(0.25 + spread * 0.5) + dx * (1.2 + Math.random()), Math.random() * rise + 0.05, R0(0.25 + spread * 0.5) + dz * (1.2 + Math.random())], 1, c, 1 + Math.random() * 1.6); }
  breath(x: number, y: number, z: number) { for (let i = 0; i < 4; i++) this.add('puff', x + R0(0.04), y + R0(0.03), z + R0(0.04), [R0(0.12), 0.18, R0(0.12)], 1, ink(236, 250, 255), 1.4); }
  steam(x: number, y: number, z: number, r = 0.2) { this.add('steam', x + R0(r), y, z + R0(r), [R0(0.05), 0.32, R0(0.05)], 1.9, ink(255, 255, 255), 2 + Math.random() * 1.6); }
  confetti(x: number, y: number, z: number, n = 150) { for (let i = 0; i < n; i++) this.add('paper', x + R0(0.3), y + Math.random() * 0.3, z + R0(0.3), [R0(2.3), 3.2 + Math.random() * 4.6, R0(2.3)], 4.2, PARTY[i % PARTY.length], 1, 0.02); }
  splash(x: number, y: number, z: number, k = 1) { for (let i = 0; i < 90 * k; i++) { const a = Math.random() * 6.3, s = 0.5 + Math.random() * 1.5; this.add('drop', x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, [Math.cos(a) * s, 1.5 + Math.random() * 3.6 * k, Math.sin(a) * s], 1.1, Math.random() < 0.4 ? ink(255, 255, 255) : ink(130, 226, 248), 1, y - 0.05); } }
  foam(x: number, y: number, z: number, n = 22) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, s = 0.5 + Math.random() * 1.3; this.add('cube', x + Math.cos(a) * 0.25, y, z + Math.sin(a) * 0.25, [Math.cos(a) * s, 1.6 + Math.random() * 2.4, Math.sin(a) * s], 1.5, FOAM[i % 5], 3, y); } }
  heart(x: number, y: number, z: number) { for (let i = 0; i < 3; i++) this.add('heart', x + R0(0.2), y + i * 0.12, z + R0(0.2), [R0(0.1), 0.5, R0(0.1)], 1.3, ink(255, 74, 110)); }
  spark(x: number, y: number, z: number, c: number, n = 12) { for (let i = 0; i < n; i++) this.add('spark', x, y, z, [R0(1.1), R0(1.1) + 0.3, R0(1.1)], 0.55, c); }
  note(x: number, y: number, z: number, c: number) { this.add('note', x + R0(0.3), y, z + R0(0.3), [R0(0.15), 0.55, R0(0.15)], 1.6, c); }
  step(dt: number) {
    if (!dt) return; let n = 0;
    for (const b of this.all) {
      b.t += dt; if (b.t > b.life) continue; const heavy = b.k === 'drop' || b.k === 'cube' ? 9.8 : b.k === 'paper' ? 3.4 : b.k === 'spark' ? 2 : 0, drag = b.k === 'paper' ? 1.5 : b.k === 'puff' || b.k === 'steam' ? 1.2 : 0; b.vy -= heavy * dt; if (drag) { const e = Math.exp(-drag * dt); b.vx *= e; b.vz *= e; if (b.k !== 'steam') b.vy *= e; }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (heavy && b.y < b.floor) { b.y = b.floor; if (b.k === 'cube' && b.vy < -1) b.vy *= -0.35; else b.vy = 0; b.vx *= 0.4; b.vz *= 0.4; if (b.k === 'drop') continue; } this.all[n++] = b;
    } this.all.length = n;
  }
  draw(L: Live, R: Room) {
    for (const b of this.all) {
      const p = R.px(b.x, b.y, b.z), x = Math.round(p.x), y = Math.round(p.y), q = b.t / b.life;
      if (b.k === 'puff' || b.k === 'steam') { const r = b.r + q * (b.k === 'steam' ? 4 : 2.6), k = (1 - q) * (b.k === 'steam' ? 0.34 : 0.62), n = Math.ceil(r); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (i * i + j * j <= r * r) L.wash(x + i, y + j, p.d + 0.15, b.c, k); }
      else if (b.k === 'paper') { const f = Math.sin(b.t * 11 + b.x * 40); if (q > 0.85 && (x + y) & 1) continue; L.dot(x, y, p.d + 0.05, b.c); if (f > 0) L.dot(x + 1, y, p.d + 0.05, b.c); if (f > -0.4) L.dot(x, y + 1, p.d + 0.05, b.c); }
      else if (b.k === 'cube') { for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) L.dot(x + i - 2, y + j - 4, p.d + 0.1, i === 0 || j === 4 || i === 4 ? 0xff30281e : b.c); }
      else if (b.k === 'heart' || b.k === 'note') (b.k === 'heart' ? ['.#.#.', '#####', '#####', '.###.', '..#..'] : ['..##', '..#.', '..#.', '###.', '###.']).forEach((r, j) => [...r].forEach((c, i) => { if (c === '#') L.dot(x + i - 2, y + j, p.d + 0.6, b.c); }));
      else { L.dot(x, y, p.d + 0.08, b.c); if (b.k === 'drop' && b.vy > 0) L.dot(x, y + 1, p.d + 0.08, b.c); if (b.k === 'spark' && q < 0.5) { L.dot(x + 1, y, p.d + 0.08, b.c); L.dot(x, y + 1, p.d + 0.08, b.c); } }
    }
  }
}
