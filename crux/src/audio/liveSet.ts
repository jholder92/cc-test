// The band's sound: plays one of the songs in content/songs.ts on drums, bass, guitars, keys and
// whatever else it asks for, with a voice that sings without words.
import { noteOf, readTune, SONGS, type Beat, type Comp, type Note, type Song, type Voice } from '../content/songs';

/** kick, snare and hat over sixteen steps. o is an open hat, c a clap, - a quiet hit */
const BEATS: Record<Beat, [string, string, string]> = {
  four: ['x...x...x...x...', '....c.......c...', '..x...x...x...x.'], disco: ['x...x...x...x...', '....x.......x...', 'x-o-x-o-x-o-x-o-'],
  rock: ['x.....x.x.x.....', '....x.......x...', 'x.x.x.x.x.x.x.x.'], punk: ['x..x..x.x..x..x.', '....x.......x...', 'x.x.x.x.x.x.x.x.'],
  stomp: ['x.....x.x.......', '....c.......c...', '................'], motown: ['x..x..x.x..x..x.', 'x...x...x...x...', 'x.x.x.x.x.x.x.x.'],
  shuffle: ['x.....x.x.......', '....x.......x...', 'x..xx..xx..xx..x'], half: ['x.........x.....', '........x.......', 'x...x...x...x...'],
  funk: ['x..x..x...x..x..', '....x..-.-..x..-', 'x-x-x-x-x-x-x-o-'], pop: ['x.....x.x.......', '....x.......x...', 'x.-.x.-.x.-.x.-.'],
  skank: ['......x.......x.', '....-.......-...', 'x.x.x.x.x.x.x.x.'], soft: ['x.......x.......', '....-.......-...', '..-...-...-...-.'],
  rnb: ['x..x......x..x..', '....c.......c..-', 'x-x-xxx-x-x-x-xx'], march: ['x...x...x...x...', '................', '................'], none: ['................', '................', '................'],
};
const VOWELS = [[780, 1150], [460, 820], [330, 2150], [520, 1750], [640, 1050]];
const HIGH = new Set(['woodworker', 'wontiams', 'nosea']);

export class LiveSet {
  private next = 0; private bar = 0; private seed = 7; private plan: ('intro' | 'verse' | 'chorus')[]; private song: Song;
  private verse: Note[][]; private chorus: Note[][]; private riff: Note[][]; private a: number[]; private b: number[];
  readonly out: GainNode; private drive: WaveShaperNode; private clean: GainNode; private echo: DelayNode;
  constructor(private ctx: BaseAudioContext, dest: AudioNode, private noise: AudioBuffer, readonly act: string, n: number, readonly title: string, quick = false) {
    const s = this.song = SONGS[act]?.[n] ?? SONGS.freeze[0], dirt = s.dirt ?? 0;
    this.verse = readTune(s.verse); this.chorus = readTune(s.chorus); this.riff = readTune(s.riff); this.a = s.a.split(' ').map(Number); this.b = s.b.split(' ').map(Number);
    // they only get half a minute, so slow songs reach the chorus sooner
    const slow = s.bpm < 100; this.plan = [...(slow ? ['intro'] : ['intro', 'intro']), ...(slow ? ['verse', 'verse'] : ['verse', 'verse', 'verse', 'verse']), ...Array(slow ? 4 : s.bpm > 140 ? 8 : 4).fill('chorus')] as typeof this.plan;
    // with the clock running fast there is only time for the good bit
    if (quick) this.plan = ['intro', 'chorus', 'chorus', 'chorus', 'chorus', 'verse', 'verse', 'verse', 'verse'];
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.gain.setTargetAtTime(1, ctx.currentTime, 0.12); this.out.connect(dest);
    // guitars go through an amplifier, singers through a little echo off the back wall
    this.drive = ctx.createWaveShaper(); const N = 257, c = new Float32Array(N), k = 1 + dirt * 14; for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } this.drive.curve = c;
    const cab = ctx.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3400; this.clean = ctx.createGain(); this.clean.gain.value = 0.55 / (1 + dirt * 0.9); this.drive.connect(cab).connect(this.clean).connect(this.out);
    this.echo = ctx.createDelay(1); this.echo.delayTime.value = Math.min(0.9, 45 / s.bpm); const fb = ctx.createGain(), wet = ctx.createGain(); fb.gain.value = 0.28; wet.gain.value = 0.3; this.echo.connect(fb).connect(this.echo); this.echo.connect(wet).connect(this.out);
    this.next = ctx.currentTime + 0.12;
  }
  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  /** write out everything due in the next moment */
  schedule(ahead = 0.7) {
    const s = this.song, s16 = 15 / s.bpm, sw = s.swing ?? 0;
    if (this.next < this.ctx.currentTime - 0.3) this.next = this.ctx.currentTime + 0.05; // the tab was asleep
    while (this.next < this.ctx.currentTime + ahead) {
      const P = this.plan, i = this.bar < P.length ? this.bar : P.indexOf('verse') + ((this.bar - P.length) % (P.length - P.indexOf('verse'))), part = P[i]; let j = 0; while (i - j > 0 && P[i - j - 1] === part) j++;
      const big = part === 'chorus', ch = (big ? this.b : this.a)[j % 4], t0 = this.next, last = P[i + 1] !== part, at = (k: number) => t0 + (k + (k % 2 ? sw : 0)) * s16;
      let root = noteOf(s, ch); while (root > 59) root -= 12; while (root < 47) root += 12;
      const up = (d: number) => { let n = noteOf(s, ch + d); while (n < root) n += 12; return n; }, c = [root, up(2), up(4), root + 12], quiet = part === 'intro' && this.bar === 0;
      const [kick, snare, hat] = BEATS[s.beat[+big]], bass = s.bass[+big];
      for (let k = 0; k < 16; k++) {
        const t = at(k), fill = last && k > 11 && s.beat[1] !== 'stomp' && part !== 'intro';
        if (kick[k] === 'x') this.kick(t); if (snare[k] === 'c') this.clap(t); else if (snare[k] === 'x' || snare[k] === '-') this.snare(t, snare[k] === 'x' ? 0.3 : 0.1); else if (fill) this.snare(t, 0.1 + (k - 11) * 0.035);
        if (hat[k] !== '.') this.hit(t, hat[k] === 'o' ? 7000 : 8200, 'highpass', (hat[k] === '-' ? 0.025 : 0.055) + 0.02 * +big, hat[k] === 'o' ? 0.15 : 0.045);
        if (bass[k] !== '.' && !quiet) { let d = 1; while (k + d < 16 && bass[k + d] === '.') d++; this.bass(t, root - 12 + (bass[k] === 'X' ? 12 : 0), s16 * Math.min(d * 0.9, 12)); }
        for (const q of s.comp[+big]) this.comp(q, k, t, c, s16, big);
      }
      if (big && j % 4 === 0) this.hit(t0, 5200, 'highpass', 0.15, 1.1);
      if (part === 'intro' || s.under === 'both' || s.under === part) for (const n of this.riff[(part === 'intro' ? this.bar : j) % 2]) this.play(s.on, at(n.at), noteOf(s, n.deg), n.len * s16, part === 'intro' ? 1 : 0.5);
      if (part !== 'intro') for (const n of (big ? this.chorus : this.verse)[j % 4]) this.sing(at(n.at), noteOf(s, n.deg) + (HIGH.has(this.act) ? 12 : 0) - (s.key > 60 && !HIGH.has(this.act) && big ? 12 : 0), n.len * s16 * 0.92, big);
      this.next += s16 * 16; this.bar++;
    }
  }
  private hz(n: number) { return 440 * 2 ** ((n - 69) / 12); }
  private osc(type: OscillatorType, f: number, t: number, dur: number, peak: number, a = 0.006, dest: AudioNode = this.out, cut = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.02, dur));
    if (cut) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.setValueAtTime(cut, t); l.frequency.exponentialRampToValueAtTime(Math.max(200, cut * 0.35), t + dur); o.connect(l).connect(g); } else o.connect(g);
    g.connect(dest); o.start(t); o.stop(t + dur + 0.05); return o;
  }
  /** a note that is held for its whole length: bows, breath and organ pipes */
  private held(types: [OscillatorType, number, number][], n: number, t: number, d: number, v: number, a: number, cut: number, wob = 0) {
    const c = this.ctx, g = c.createGain(), l = c.createBiquadFilter(), f = this.hz(n), top = Math.min(a, d * 0.4); l.type = 'lowpass'; l.frequency.value = cut; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + top); g.gain.setValueAtTime(v, t + d * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.08); l.connect(g); g.connect(this.out); g.connect(this.echo);
    let m: GainNode | null = null; if (wob && d > 0.3) { const q = c.createOscillator(); m = c.createGain(); q.frequency.value = 5.2; m.gain.setValueAtTime(0, t); m.gain.linearRampToValueAtTime(f * wob, t + 0.3); q.connect(m); q.start(t); q.stop(t + d + 0.15); }
    for (const [type, mul, vol] of types) { const o = c.createOscillator(), w = c.createGain(); o.type = type; o.frequency.value = f * mul; w.gain.value = vol; m?.connect(o.frequency); o.connect(w).connect(l); o.start(t); o.stop(t + d + 0.15); }
  }
  private hit(t: number, f: number, type: BiquadFilterType, vol: number, dur: number) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = 3; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(b).connect(g).connect(this.out); s.start(t, this.rnd() * 0.5); s.stop(t + dur + 0.02);
  }
  private kick(t: number) { const o = this.osc('sine', 130, t, 0.24, 0.75, 0.003); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.11); }
  private snare(t: number, v: number) { this.hit(t, 1900, 'bandpass', v * 1.5, 0.17); this.osc('triangle', 190, t, 0.09, v * 0.7, 0.002); }
  private clap(t: number) { for (const [d, v] of [[0, 0.22], [0.011, 0.26], [0.024, 0.4]]) this.hit(t + d, 1350, 'bandpass', v, d > 0.02 ? 0.16 : 0.02); }
  private bass(t: number, n: number, d: number) { this.osc('sawtooth', this.hz(n), t, d, 0.24, 0.006, this.out, 700); this.osc('sine', this.hz(n), t, d, 0.2, 0.006); }
  /** one note of the tune the band plays */
  private play(on: Voice, t: number, n: number, d: number, v: number) {
    const f = this.hz(n); if (on !== 'fuzz' && on !== 'lead') v *= 1.9; // no amplifier behind these
    switch (on) {
      case 'glock': this.osc('sine', f * 2, t, 0.7, 0.13 * v, 0.002, this.echo); this.osc('sine', f * 2, t, 0.6, 0.13 * v, 0.002); this.osc('sine', f * 5.4, t, 0.09, 0.05 * v, 0.001); break;
      case 'marimba': this.osc('sine', f, t, 0.32, 0.32 * v, 0.003); this.osc('sine', f * 3.9, t, 0.06, 0.1 * v, 0.001); break;
      case 'pluck': this.osc('sawtooth', f, t, 0.3, 0.3 * v, 0.003, this.out, 3600); this.osc('triangle', f, t, 0.34, 0.24 * v, 0.003, this.echo); break;
      case 'synth': this.osc('square', f, t, Math.max(0.12, d * 0.8), 0.08 * v, 0.004, this.out, 2600); this.osc('sawtooth', f * 1.006, t, Math.max(0.12, d * 0.8), 0.08 * v, 0.004, this.echo, 2600); break;
      case 'clean': this.osc('triangle', f, t, 0.6, 0.18 * v, 0.003); this.osc('square', f * 1.004, t, 0.35, 0.05 * v, 0.003, this.echo, 4200); break;
      case 'twang': { const o = this.osc('sawtooth', f, t, Math.max(0.6, d * 1.2), 0.13 * v, 0.004, this.out, 2800); o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09); this.osc('triangle', f, t, d, 0.12 * v, 0.004, this.echo); break; }
      case 'fuzz': this.osc('sawtooth', f / 2, t, d * 1.1, 0.5 * v, 0.004, this.drive, 2200); this.osc('square', f / 2, t, d * 1.05, 0.09 * v, 0.004, this.out, 1200); break;
      case 'lead': this.osc('sawtooth', f, t, d * 1.25, 0.34 * v, 0.008, this.drive, 4200); this.held([['triangle', 1, 1]], n, t, d, 0.09 * v, 0.02, 3000, 0.008); break;
      case 'piano': this.piano(n, t, Math.max(0.5, d * 1.4), 0.2 * v); break;
      case 'strings': this.held([['sawtooth', 0.997, 0.5], ['sawtooth', 1.004, 0.5], ['sawtooth', 2.002, 0.22]], n, t, d, 0.13 * v, 0.07, 2600, 0.005); break;
      case 'brass': this.held([['sawtooth', 1, 0.6], ['sawtooth', 1.005, 0.5], ['square', 0.5, 0.25]], n, t, d * 0.85, 0.16 * v, 0.025, 2300); break;
      case 'flute': this.held([['sine', 1, 1], ['triangle', 2, 0.16]], n + 12, t, d, 0.13 * v, 0.05, 5000, 0.007); this.hit(t, 5200, 'bandpass', 0.02 * v, 0.07); break;
      case 'organ': this.held([['sine', 1, 0.7], ['sine', 2, 0.45], ['sine', 3, 0.25]], n, t, d, 0.13 * v, 0.02, 5000, 0.004); break;
    }
  }
  private piano(n: number, t: number, d: number, v: number) { const f = this.hz(n); this.osc('triangle', f, t, d, v, 0.003); this.osc('sine', f * 2, t, d * 0.6, v * 0.4, 0.002); this.osc('sawtooth', f, t, 0.09, v * 0.25, 0.001, this.out, 3800); }
  /** what the guitars and keys do behind it all */
  private comp(how: Comp, k: number, t: number, c: number[], s16: number, big: boolean) {
    const D = this.drive, G = (n: number, d: number, v: number, cut = 3000) => this.osc('sawtooth', this.hz(n), t, d, v, 0.004, D, cut);
    switch (how) {
      case 'chug': if (k % 2 === 0) for (const n of [c[0], c[2], c[3]]) G(n, big ? s16 * 2.2 : s16 * 1.1, big ? 0.1 : 0.09, big ? 3400 : 1500); break;
      case 'ring': if (k === 0 || k === 10) for (const n of [c[0], c[2], c[3], c[1] + 12]) G(n, s16 * (k ? 5.5 : 9.5), 0.12, 3600); break;
      case 'angular': if ('x..x..x.x.x..x..'[k] === 'x') { G([c[3], c[2], c[1] + 12, c[2]][(k * 5) % 4], s16 * 1.4, 0.18, 2600); if (big) G(c[0], s16 * 1.4, 0.14, 2000); } break;
      case 'jangle': if (k % 2 === 0 || big) { const n = [c[0] + 12, c[2] + 12, c[1] + 24, c[3] + 12, c[2] + 12, c[1] + 12][(k * 5 + +big) % 6]; this.osc('triangle', this.hz(n), t, 0.55, 0.085, 0.003); this.osc('square', this.hz(n) * 1.004, t, 0.3, 0.022, 0.003, this.echo, 4200); } break;
      case 'strum': if ('x...x.x..xx.x.x.'[k] === 'x') c.forEach((n, i) => { this.osc('triangle', this.hz(n + (i % 2) * 12), t + i * 0.009, 0.5, 0.085, 0.004); if (big && this.song.dirt) G(n, 0.4, 0.055, 2400); }); break;
      case 'chop': if (k % 4 === 2) for (const n of [c[1] + 12, c[2] + 12, c[0] + 12]) this.osc('sawtooth', this.hz(n), t, 0.13, 0.08, 0.004, this.out, 4200); break;
      case 'offbeat': if (k % 4 === 2) for (const n of [c[1] + 12, c[2] + 12, c[0] + 12]) { this.osc('triangle', this.hz(n), t, 0.11, 0.1, 0.004); this.osc('square', this.hz(n), t, 0.07, 0.02, 0.003, this.out, 2600); } break;
      case 'pad': if (k === 0) for (const n of [c[1] + 12, c[2] + 12, c[0] + 12]) this.held([['sawtooth', 0.997, 0.5], ['sawtooth', 1.003, 0.5]], n, t, s16 * 15.5, 0.035, 0.3, 1500); break;
      case 'keys': if (k % 4 === 0) { for (const n of [c[0] + 12, c[1] + 12, c[2] + 12]) this.piano(n, t, s16 * 5, 0.075 + 0.02 * +big); if (k % 8 === 0) this.piano(c[0] - 12, t, s16 * 8, 0.11); } break;
      case 'bubble': this.osc('square', this.hz([c[0], c[2], c[3], c[1] + 12, c[2], c[3], c[2] + 12, c[3]][(k * 3) % 8] + 12), t, 0.09, 0.032 + 0.012 * +(k % 4 === 0), 0.003, k % 3 ? this.out : this.echo, 1800 + 1200 * Math.sin((this.bar + k / 16) * 1.6)); break;
      case 'sparkle': if (k % 2 === 0) this.osc('sine', this.hz([c[0], c[1], c[2], c[3], c[2], c[1]][(k / 2 + (big ? 2 : 0)) % 6] + 24), t, 0.32, 0.05, 0.003, this.echo); if (k % 8 === 4) for (const n of c) this.osc('triangle', this.hz(n + 12), t, 0.2, 0.045); break;
      case 'stab': if ('..x..x....x..x..'[k] === 'x') for (const n of [c[1] + 12, c[2] + 12, c[0] + 12]) this.osc('square', this.hz(n), t, 0.085, 0.045, 0.003, this.out, 3400); break;
    }
  }
  /** "Ooh", "aah" and so on: a buzz shaped by a mouth, with a wobble on the long notes. */
  private sing(t: number, n: number, d: number, loud: boolean) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = c.createGain(), f = this.hz(n), vw = VOWELS[Math.floor(this.rnd() * VOWELS.length)], k = HIGH.has(this.act) ? 1.14 : 1;
    o.type = 'sawtooth'; o2.type = 'triangle'; for (const q of [o, o2]) { q.frequency.setValueAtTime(f * 0.955, t); q.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.06, d * 0.4)); }
    v.frequency.value = 5.4; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(d > 0.45 ? f * 0.011 : 0, t + Math.min(d, 0.5)); v.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const a = loud ? 0.34 : 0.27, r = Math.min(0.045, d * 0.35); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + r); g.gain.setValueAtTime(a * 0.85, t + d * 0.72); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    vw.forEach((fr, i) => { const b = c.createBiquadFilter(), bg = c.createGain(); b.type = 'bandpass'; b.frequency.value = fr * k; b.Q.value = i ? 7 : 4.5; bg.gain.value = i ? 0.55 : 1; o.connect(b).connect(bg).connect(g); }); const l = c.createGain(); l.gain.value = 0.4; o2.connect(l).connect(g);
    g.connect(this.out); g.connect(this.echo); for (const q of [o, o2, v]) { q.start(t); q.stop(t + d + 0.05); }
  }
  stop() { const t = this.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(0, t, 0.16); setTimeout(() => { this.out.disconnect(); this.echo.disconnect(); this.drive.disconnect(); }, 1500); }
}
