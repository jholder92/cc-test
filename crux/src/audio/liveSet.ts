// The band's sound. Each act has its own style of drums, bass and guitars, and a voice that sings
// without words. Every song is made up on the spot from its title, so none of them is anybody's tune.
import type { Tune } from '../content/acts';

interface Style {
  /** key note of the singer's range, and scale degrees the tune can use */
  root: number; scale: number[]; voice: number; loops: number[][];
  kick: string; snare: string; hat: string; bass: string;
  /** what the guitars or keys do */
  comp: 'chug' | 'jangle' | 'chop' | 'strum' | 'stab' | 'sparkle' | 'angular'; dirt: number; swing: number;
}
const MIN = [0, 3, 5, 7, 10], MAJ = [0, 2, 4, 7, 9];
// sixteen steps to the bar; loops are chord roots in semitones, a bar each
const STYLES: Record<Tune, Style> = {
  disco: { root: 57, scale: MIN, voice: 69, loops: [[0, -4, 3, -2], [0, 5, -4, -2], [-4, -2, 0, 0]], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x.X.x.X.x.X.x.Xx', comp: 'chop', dirt: 0, swing: 0 },
  sparkle: { root: 60, scale: MAJ, voice: 72, loops: [[0, 5, -3, 7], [0, -3, 5, 7], [5, 7, 0, -3]], kick: 'x...x...x...x...', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', bass: 'x..x..x.x..x..x.', comp: 'sparkle', dirt: 0, swing: 0.12 },
  rock: { root: 52, scale: MIN, voice: 71, loops: [[0, 3, -4, -2], [0, -4, 3, 10], [-4, -2, 0, 3]], kick: 'x.x...x.x.x...x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', comp: 'chug', dirt: 1, swing: 0 },
  jangle: { root: 57, scale: MAJ, voice: 57, loops: [[0, -3, 5, 7], [2, 7, 0, -3], [5, 0, 7, -3]], kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x..x.xx.x..x.x.x', comp: 'jangle', dirt: 0, swing: 0.08 },
  indie: { root: 54, scale: MIN, voice: 57, loops: [[0, 0, 3, 5], [0, -2, 3, -4], [0, 5, 0, -2]], kick: 'x..x..x...x..x..', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', bass: 'x.xx..x.x.xx..x.', comp: 'angular', dirt: 0.55, swing: 0 },
  anthem: { root: 55, scale: MAJ, voice: 57, loops: [[0, 7, -3, 5], [0, 4, 5, 0], [-3, 5, 0, 7]], kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.......x.x...x.', comp: 'strum', dirt: 0.3, swing: 0.1 },
  funk: { root: 57, scale: MIN, voice: 57, loops: [[0, 0, 5, 0], [0, 3, 0, 5], [0, 0, -2, 3]], kick: 'x..x..x...x.x...', snare: '....x..x....x...', hat: 'x.xxx.xxx.xxx.xx', bass: 'x..x.X..x.x..X.x', comp: 'stab', dirt: 0, swing: 0.1 },
};
const VOWELS = [[780, 1150], [460, 820], [330, 2150], [520, 1750], [640, 1050]];

export class LiveSet {
  private next = 0; private bar = 0; private rnd = () => 0; private loop: number[] = []; private loop2: number[] = []; private riff: { at: number; len: number; deg: number }[][] = [];
  readonly out: GainNode; private drive: WaveShaperNode; private clean: GainNode; private echo: DelayNode;
  constructor(private ctx: AudioContext, dest: AudioNode, private noise: AudioBuffer, readonly tune: Tune, private tempo: number, readonly title: string) {
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.gain.setTargetAtTime(1, ctx.currentTime, 0.12); this.out.connect(dest);
    // guitars go through an amplifier, singers through a little echo off the back wall
    this.drive = ctx.createWaveShaper(); const n = 257, c = new Float32Array(n), k = 1 + STYLES[tune].dirt * 14; for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } this.drive.curve = c;
    const cab = ctx.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3400; this.clean = ctx.createGain(); this.clean.gain.value = 0.55 / (1 + STYLES[tune].dirt * 0.9); this.drive.connect(cab).connect(this.clean).connect(this.out);
    this.echo = ctx.createDelay(1); this.echo.delayTime.value = Math.min(0.9, 45 / tempo); const fb = ctx.createGain(), wet = ctx.createGain(); fb.gain.value = 0.28; wet.gain.value = 0.3; this.echo.connect(fb).connect(this.echo); this.echo.connect(wet).connect(this.out);
    let h = 7; for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0; this.rnd = () => ((h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296);
    const st = STYLES[tune], i = Math.floor(this.rnd() * st.loops.length); this.loop = st.loops[i]; this.loop2 = st.loops[(i + 1) % st.loops.length];
    for (let q = 0; q < 4; q++) this.riff.push(this.phrase(q));
    this.next = ctx.currentTime + 0.12;
  }
  /** a line to sing: a few notes that mostly move by step and end on a long one */
  private phrase(q: number) {
    const chorus = q >= 2, out: { at: number; len: number; deg: number }[] = []; let at = this.rnd() < 0.5 ? 0 : 2, deg = (chorus ? 4 : 1) + Math.floor(this.rnd() * 3);
    while (at < 26) {
      const len = this.rnd() < 0.2 ? 6 : this.rnd() < 0.55 ? 2 : 4; out.push({ at, len, deg }); at += len + (this.rnd() < 0.22 ? 2 : 0);
      const j = this.rnd(); deg += j < 0.36 ? 1 : j < 0.72 ? -1 : j < 0.84 ? 2 : j < 0.94 ? -2 : 0; deg = Math.max(-1, Math.min(chorus ? 8 : 6, deg));
    }
    const l = out[out.length - 1]; l.len = Math.max(l.len, 30 - l.at); return out;
  }
  schedule() {
    const st = STYLES[this.tune], s16 = 15 / this.tempo;
    if (this.next < this.ctx.currentTime - 0.3) this.next = this.ctx.currentTime + 0.05; // the tab was asleep
    while (this.next < this.ctx.currentTime + 0.7) {
      const sec = Math.floor(this.bar / 4) % 4, chorus = sec === 1 || sec === 3, ch = st.root + (chorus ? this.loop2 : this.loop)[this.bar % 4], t0 = this.next, minor = st.scale === MIN ? !([3, 10, -2, -4].includes(ch - st.root)) : [-3, 2, 4].includes(ch - st.root), last = this.bar % 4 === 3;
      const at = (k: number) => t0 + (k + (k % 2 ? st.swing : 0)) * s16, third = ch + (minor ? 3 : 4);
      for (let k = 0; k < 16; k++) {
        const t = at(k); if (st.kick[k] !== '.') this.kick(t); if (st.snare[k] !== '.' || (last && chorus && k > 11)) this.snare(t, last && k > 11 ? 0.2 : 0.3); if (st.hat[k] !== '.') this.hit(t, 8200, 'highpass', 0.05 + 0.04 * +(k % 4 === 0) + 0.03 * +chorus, 0.045);
        if (st.bass[k] !== '.') this.bass(t, ch - 12 + (st.bass[k] === 'X' ? 12 : 0) + (last && k > 13 ? 2 : 0), s16 * 1.7);
        this.comp(st, k, t, [ch, third, ch + 7, ch + 12], s16, chorus);
      }
      if (this.bar % 4 === 0) this.hit(t0, 5200, 'highpass', 0.16, 1.1);
      // two bars to a line
      if (this.bar % 2 === 0 && !(sec === 0 && this.bar % 16 < 2 && this.bar > 0)) for (const n of this.riff[(chorus ? 2 : 0) + ((this.bar >> 1) % 2)]) { const o = Math.floor(n.deg / 5), d = ((n.deg % 5) + 5) % 5; this.sing(at(n.at), st.voice + (st.root % 12) - (st.voice % 12) + st.scale[d] + o * 12, n.len * s16 * 0.92, chorus); }
      this.next += s16 * 16; this.bar++;
    }
  }
  private hz(n: number) { return 440 * 2 ** ((n - 69) / 12); }
  private osc(type: OscillatorType, f: number, t: number, dur: number, peak: number, a = 0.006, dest: AudioNode = this.out, cut = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, dur));
    if (cut) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.35), t + dur); o.connect(l).connect(g); } else o.connect(g);
    g.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o;
  }
  private hit(t: number, f: number, type: BiquadFilterType, vol: number, dur: number) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = 3; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  private kick(t: number) { const o = this.osc('sine', 130, t, 0.24, 0.75, 0.003); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11); }
  private snare(t: number, v: number) { this.hit(t, 1900, 'bandpass', v * 1.5, 0.17); this.osc('triangle', 190, t, 0.09, v * 0.7, 0.002); }
  private bass(t: number, n: number, d: number) { this.osc('sawtooth', this.hz(n - (n > 50 ? 12 : 0)), t, d, 0.24, 0.006, this.out, 700); this.osc('sine', this.hz(n - (n > 50 ? 12 : 0)), t, d, 0.2, 0.006); }
  private comp(st: Style, k: number, t: number, c: number[], s16: number, chorus: boolean) {
    const D = this.drive, G = (n: number, d: number, v: number, cut = 3000) => this.osc('sawtooth', this.hz(n), t, d, v, 0.004, D, cut);
    switch (st.comp) {
      case 'chug': if (k % 2 === 0) for (const n of [c[0], c[2], c[3]]) G(n, chorus ? s16 * 2.4 : s16 * 1.1, chorus ? 0.12 : 0.09, chorus ? 3600 : 1500); break;
      case 'angular': if ('x..x..x.x.x..x..'[k] === 'x') { const n = [c[3], c[2], c[1] + 12, c[2]][(k * 5) % 4]; G(n, s16 * 1.4, 0.2, 2600); if (chorus) G(c[0], s16 * 1.4, 0.16, 2000); } break;
      case 'jangle': if (k % 2 === 0 || chorus) { const n = [c[0] + 12, c[2] + 12, c[1] + 24, c[3] + 12, c[2] + 12, c[1] + 12][(k * 5 + (chorus ? 1 : 0)) % 6]; this.osc('triangle', this.hz(n), t, 0.55, 0.1, 0.003); this.osc('square', this.hz(n) * 1.004, t, 0.3, 0.028, 0.003, this.echo, 4200); } break;
      case 'strum': if ('x...x.x..xx.x.x.'[k] === 'x') c.forEach((n, i) => { this.osc('triangle', this.hz(n + (i % 2) * 12), t + i * 0.009, 0.5, 0.1, 0.004); if (chorus) G(n, 0.42, 0.07, 2400); }); break;
      case 'chop': if (k % 4 === 2) for (const n of [c[1] + 12, c[2] + 12, c[0] + 12]) this.osc('sawtooth', this.hz(n), t, 0.13, 0.055, 0.004, this.out, 4200); if (k === 0) for (const n of c) this.osc('triangle', this.hz(n + 12), t, s16 * 15, 0.03, 0.25); break;
      case 'sparkle': if (k % 2 === 0) this.osc('sine', this.hz([c[0], c[1], c[2], c[3], c[2], c[1]][(k / 2 + (chorus ? 2 : 0)) % 6] + 24), t, 0.32, 0.06, 0.003, this.echo); if (k % 8 === 4) for (const n of c) this.osc('triangle', this.hz(n + 12), t, 0.2, 0.05); break;
      case 'stab': if ('..x..x....x..x..'[k] === 'x') for (const n of [c[1] + 12, c[2] + 12, c[0] + 22]) this.osc('square', this.hz(n), t, 0.085, 0.045, 0.003, this.out, 3400); if (chorus && k % 4 === 0) this.osc('sine', this.hz(c[2] + 24), t, 0.14, 0.05); break;
    }
  }
  /** "Ooh", "aah" and so on: a buzz shaped by a mouth, with a wobble on the long notes. */
  private sing(t: number, n: number, d: number, loud: boolean) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = c.createGain(), f = this.hz(n), vw = VOWELS[Math.floor(this.rnd() * VOWELS.length)], k = this.tune === 'disco' || this.tune === 'sparkle' || this.tune === 'rock' ? 1.14 : 1;
    o.type = 'sawtooth'; o2.type = 'triangle'; for (const q of [o, o2]) { q.frequency.setValueAtTime(f * 0.955, t); q.frequency.exponentialRampToValueAtTime(f, t + 0.06); }
    v.frequency.value = 5.4; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(d > 0.45 ? f * 0.011 : 0, t + Math.min(d, 0.5)); v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const a = loud ? 0.3 : 0.22; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.045); g.gain.setValueAtTime(a * 0.85, t + d * 0.72); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    vw.forEach((fr, i) => { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = fr * k; b.Q.value = i ? 7 : 4.5; bg.gain.value = i ? 0.55 : 1; o.connect(b).connect(bg).connect(g); }); const l = c.createGain(); l.gain.value = 0.32; o2.connect(l).connect(g);
    g.connect(this.out); g.connect(this.echo); for (const q of [o, o2, v]) { q.start(t); q.stop(t + d + 0.05); }
  }
  stop() { const t = this.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.16); setTimeout(() => { this.out.disconnect(); this.echo.disconnect(); this.drive.disconnect(); }, 1500); }
}
