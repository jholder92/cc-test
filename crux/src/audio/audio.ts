// Procedural audio: generative ambient music, gym ambience (crowd murmur,
// distant hold clacks, chalk taps) and UI / world sound effects. Everything
// is synthesised with WebAudio, so the game ships no audio files.
import { LiveSet } from './liveSet';

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private amb!: GainNode;
  private sfx!: GainNode;
  private crowd!: GainNode;
  private crowdFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private nextBar = 0;
  private bar = 0;
  private timer: number | null = null;
  volumes = { music: 0.5, sfx: 0.7, ambience: 0.6 };
  occupancy = 0;
  paused = false;

  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || (window as any).webkitAudioContext;
    if (!C) return;
    const ctx = new C();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);
    this.music = ctx.createGain(); this.music.connect(this.master);
    this.amb = ctx.createGain(); this.amb.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.setVolumes(this.volumes);
    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = b * 6; }
    // crowd murmur: band-passed brown noise with slow modulation
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    this.crowdFilter = ctx.createBiquadFilter(); this.crowdFilter.type = 'bandpass'; this.crowdFilter.frequency.value = 420; this.crowdFilter.Q.value = 0.7;
    this.crowd = ctx.createGain(); this.crowd.gain.value = 0;
    src.connect(this.crowdFilter).connect(this.crowd).connect(this.amb);
    src.start();
    // room tone (HVAC hum)
    const hum = ctx.createBufferSource(); hum.buffer = this.noise; hum.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 120;
    const hg = ctx.createGain(); hg.gain.value = 0.08;
    hum.connect(lp).connect(hg).connect(this.amb); hum.start();
    this.nextBar = ctx.currentTime + 0.3;
    this.timer = window.setInterval(() => this.schedule(), 200);
  }

  setVolumes(v: { music: number; sfx: number; ambience: number }) {
    this.volumes = v;
    if (!this.ctx) return;
    this.music.gain.setTargetAtTime(v.music * 0.35, this.ctx.currentTime, 0.3);
    this.sfx.gain.setTargetAtTime(v.sfx * 0.6, this.ctx.currentTime, 0.1);
    this.amb.gain.setTargetAtTime(v.ambience * 0.7, this.ctx.currentTime, 0.3);
  }


  setOccupancy(n: number) {
    this.occupancy = n;
    if (!this.ctx) return;
    const g = this.paused ? 0 : Math.min(0.55, Math.sqrt(n) * 0.07);
    this.crowd.gain.setTargetAtTime(g, this.ctx.currentTime, 0.8);
    this.crowdFilter.frequency.setTargetAtTime(380 + Math.sin(this.ctx.currentTime * 0.3) * 80, this.ctx.currentTime, 0.5);
    // random hold clacks / chalk taps scaled by activity
    if (!this.paused && Math.random() < Math.min(0.5, n * 0.01)) this.clack(0.25 + Math.random() * 0.3);
  }

  // ---------------------------------------------------------------- music
  // Generative lo-fi: a 4-chord loop with soft pads, a plucked melody and a
  // brushed beat. New voicings each cycle keep it from repeating exactly.
  private progression = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]];
  private live: LiveSet | null = null;
  private stageBus: GainNode | null = null;
  /** A band is playing in the gym: the background music stops for them. */
  setLive(on: { act: string; song: number; title: string; quick?: boolean } | null) {
    if (!this.ctx) return;
    if (on && this.live?.title === on.title) return;
    if (this.live) { this.live.stop(); this.live = null; this.nextBar = Math.max(this.nextBar, this.ctx.currentTime + 1.5); }
    if (on && !this.paused) { this.stageBus ??= (() => { const g = this.ctx!.createGain(); g.gain.value = 0.62; g.connect(this.music); return g; })(); this.live = new LiveSet(this.ctx, this.stageBus, this.noise, on.act, on.song, on.title, on.quick); }
  }
  private schedule() {
    const ctx = this.ctx!;
    if (this.live) { this.live.schedule(); this.nextBar = Math.max(this.nextBar, ctx.currentTime + 0.5); return; }
    const beat = 60 / 78;
    while (this.nextBar < ctx.currentTime + 1.2) {
      const t0 = this.nextBar;
      const ch = this.progression[this.bar % 4];
      for (const n of ch) this.pad(t0, n, beat * 4);
      this.bass(t0, ch[0] - 12, beat * 1.8); this.bass(t0 + beat * 2.5, ch[0] - 12, beat * 1.2);
      const scale = [0, 2, 3, 5, 7, 9, 10];
      for (let i = 0; i < 8; i++) {
        if (Math.random() < 0.42) {
          const deg = scale[Math.floor(Math.random() * scale.length)];
          this.pluck(t0 + i * beat * 0.5 + (Math.random() * 0.02), ch[0] + 12 + deg, 0.12);
        }
      }
      for (let i = 0; i < 4; i++) {
        this.hat(t0 + i * beat + beat * 0.5, 0.05);
        if (i % 2 === 0) this.kick(t0 + i * beat);
        else this.snare(t0 + i * beat);
      }
      this.nextBar += beat * 4;
      this.bar++;
    }
  }
  private hz(n: number) { return 440 * Math.pow(2, (n - 69) / 12); }
  private env(g: GainNode, t: number, a: number, peak: number, dur: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  private pad(t: number, n: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = this.hz(n); o.detune.value = (Math.random() - 0.5) * 12;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = ctx.createGain(); this.env(g, t, 0.6, 0.05, dur + 0.4);
    o.connect(f).connect(g).connect(this.music); o.start(t); o.stop(t + dur + 0.5);
  }
  private bass(t: number, n: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = this.hz(n);
    const g = ctx.createGain(); this.env(g, t, 0.02, 0.18, dur);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + dur + 0.1);
  }
  private pluck(t: number, n: number, vol: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = this.hz(n);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.3);
    const g = ctx.createGain(); this.env(g, t, 0.005, vol * 0.4, 0.45);
    o.connect(f).connect(g).connect(this.music); o.start(t); o.stop(t + 0.5);
  }
  private noiseHit(t: number, freq: number, type: BiquadFilterType, vol: number, dur: number, dest: GainNode) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 3;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); this.env(g, t, 0.003, vol, dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  private hat(t: number, v: number) { this.noiseHit(t, 7000, 'highpass', v, 0.06, this.music); }
  private snare(t: number) { this.noiseHit(t, 1800, 'bandpass', 0.18, 0.18, this.music); }
  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    const g = ctx.createGain(); this.env(g, t, 0.003, 0.35, 0.25);
    o.connect(g).connect(this.music); o.start(t); o.stop(t + 0.3);
  }

  // ---------------------------------------------------------------- sfx
  private clack(v: number) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + Math.random() * 0.1;
    this.noiseHit(t, 2500 + Math.random() * 1500, 'bandpass', v * 0.25, 0.05, this.amb);
  }
  /** a deep thump, sliding from one pitch to another */
  private low(t: number, from: number, to: number, vol: number, dur: number) {
    const o = this.ctx!.createOscillator(), g = this.ctx!.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.8); this.env(g, t, 0.006, vol, dur); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  /** something with a throat: a rough tone sliding through four pitches, `gravel` being how fast it rattles */
  private voice(t: number, dur: number, f: [number, number, number, number], vol: number, gravel: number, tone: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), wob = ctx.createOscillator(), wg = ctx.createGain(), am = ctx.createGain(), ag = ctx.createGain(), q = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + dur;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f[0], t); f.slice(1).forEach((v, i) => o.frequency.exponentialRampToValueAtTime(v, t + dur * [0.22, 0.65, 1][i]));
    wob.frequency.value = gravel; wg.gain.value = f[1] * 0.07; ag.gain.value = 0.32; am.gain.value = 0.68; wob.connect(wg).connect(o.frequency); wob.connect(ag).connect(am.gain);
    q.type = 'lowpass'; q.Q.value = 2.4; q.frequency.setValueAtTime(tone * 0.6, t); q.frequency.linearRampToValueAtTime(tone * 1.5, t + dur * 0.3); q.frequency.linearRampToValueAtTime(tone * 0.5, end);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.09, dur * 0.2)); g.gain.setValueAtTime(vol, t + dur * 0.6); g.gain.linearRampToValueAtTime(0, end); o.connect(am).connect(q).connect(g).connect(this.sfx); o.start(t); wob.start(t); o.stop(end + 0.02); wob.stop(end + 0.02);
  }
  play(kind: string) {
    if (!this.ctx || this.paused) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    switch (kind) {
      case 'click': { const o = ctx.createOscillator(); o.frequency.value = 880; const g = ctx.createGain(); this.env(g, t, 0.002, 0.12, 0.06); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.08); break; }
      case 'build': this.noiseHit(t, 300, 'lowpass', 0.5, 0.25, this.sfx); this.noiseHit(t + 0.12, 600, 'lowpass', 0.3, 0.2, this.sfx); break;
      case 'cash': for (const [i, n] of [[0, 84], [1, 88]]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = this.hz(n); const g = ctx.createGain(); this.env(g, t + i * 0.08, 0.005, 0.12, 0.3); o.connect(g).connect(this.sfx); o.start(t + i * 0.08); o.stop(t + i * 0.08 + 0.35); } break;
      case 'clip': this.noiseHit(t, 5200, 'bandpass', 0.1, 0.035, this.sfx); { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(2900, t + 0.03); const g = ctx.createGain(); this.env(g, t + 0.03, 0.001, 0.05, 0.09); o.connect(g).connect(this.sfx); o.start(t + 0.03); o.stop(t + 0.16); } break;
      case 'rope': this.noiseHit(t, 700, 'bandpass', 0.16, 0.35, this.sfx); break;
      case 'horn': for (const n of [57, 61]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.hz(n + 12); const g = ctx.createGain(); this.env(g, t, 0.02, 0.05, 0.7); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.8); } break;
      case 'crowd': for (let i = 0; i < 26; i++) this.noiseHit(t + Math.random() * 2.2, 900 + Math.random() * 1700, 'bandpass', 0.035 + Math.random() * 0.05, 0.05 + Math.random() * 0.05, this.sfx); this.noiseHit(t, 1000, 'bandpass', 0.16, 1.8, this.sfx); break;
      case 'chime': for (const [i, n] of [[0, 79], [1, 76], [2, 72]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = this.hz(n); const g = ctx.createGain(); this.env(g, t + i * 0.24, 0.015, 0.1, 0.9); o.connect(g).connect(this.sfx); o.start(t + i * 0.24); o.stop(t + i * 0.24 + 0.95); } break;
      case 'flop': this.noiseHit(t, 380, 'lowpass', 0.16, 0.13, this.sfx); this.noiseHit(t + 0.05, 1500, 'bandpass', 0.04, 0.08, this.sfx); break;
      case 'bell': for (const [f, g0, d] of [[1174, 0.16, 2.2], [2360, 0.07, 1.4], [3490, 0.035, 0.9]]) for (const w of [0, 0.42, 0.86]) { const o = ctx.createOscillator(); o.frequency.value = f; const g = ctx.createGain(); this.env(g, t + w, 0.002, g0 * (1 - w * 0.4), d); o.connect(g).connect(this.sfx); o.start(t + w); o.stop(t + w + d + 0.1); } break;
      case 'whee': { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(420, t); o.frequency.linearRampToValueAtTime(980, t + 0.35); o.frequency.exponentialRampToValueAtTime(330, t + 1.5); const g = ctx.createGain(); this.env(g, t, 0.06, 0.055, 1.5); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 1.7); break; }
      case 'ice': this.noiseHit(t, 3400, 'bandpass', 0.16, 0.05, this.sfx); this.noiseHit(t + 0.02, 1100, 'lowpass', 0.14, 0.09, this.sfx); for (let i = 0; i < 4; i++) this.noiseHit(t + 0.1 + Math.random() * 0.35, 5200 + Math.random() * 2400, 'bandpass', 0.025, 0.03, this.sfx); break;
      case 'splash': this.noiseHit(t, 900, 'lowpass', 0.34, 0.32, this.sfx); this.noiseHit(t + 0.04, 2600, 'bandpass', 0.13, 0.7, this.sfx); for (let i = 0; i < 7; i++) this.noiseHit(t + 0.35 + Math.random() * 0.8, 1800 + Math.random() * 1600, 'bandpass', 0.03, 0.05, this.sfx); break;
      case 'motor': { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(62, t); o.frequency.linearRampToValueAtTime(94, t + 0.35); o.frequency.setValueAtTime(94, t + 2.1); o.frequency.linearRampToValueAtTime(58, t + 2.6); f.type = 'lowpass'; f.frequency.value = 520; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.2); g.gain.setValueAtTime(0.09, t + 2.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.7); o.connect(f).connect(g).connect(this.sfx); o.start(t); o.stop(t + 2.8); this.noiseHit(t, 420, 'bandpass', 0.05, 2.5, this.sfx); break; }
      case 'thud': this.noiseHit(t, 160, 'lowpass', 0.4, 0.3, this.sfx); break;
      case 'allez': // a few voices at once, all going up at the end
        for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), f0 = [165, 215, 280][i] * (0.94 + Math.random() * 0.12), t0 = t + i * 0.07 + Math.random() * 0.04; o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t0); o.frequency.linearRampToValueAtTime(f0 * 1.45, t0 + 0.34); f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(620, t0); f.frequency.linearRampToValueAtTime(1500, t0 + 0.3); this.env(g, t0, 0.03, 0.06, 0.42); o.connect(f).connect(g).connect(this.sfx); o.start(t0); o.stop(t0 + 0.55); }
        this.noiseHit(t + 0.1, 1300, 'bandpass', 0.05, 0.4, this.sfx); break;
      case 'coo': for (const [d, l] of [[0, 0.16], [0.2, 0.42]]) { const o = ctx.createOscillator(), g = ctx.createGain(), w = ctx.createOscillator(), wg = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(390, t + d); o.frequency.linearRampToValueAtTime(470, t + d + l * 0.4); o.frequency.linearRampToValueAtTime(370, t + d + l); w.frequency.value = 26; wg.gain.value = 22; w.connect(wg).connect(o.frequency); this.env(g, t + d, 0.04, 0.1, l); o.connect(g).connect(this.sfx); o.start(t + d); w.start(t + d); o.stop(t + d + l + 0.1); w.stop(t + d + l + 0.1); } break;
      case 'purr': for (let i = 0; i < 26; i++) this.noiseHit(t + i * 0.043, 190 + (i % 13) * 9, 'lowpass', 0.16 * Math.sin(((i % 13) / 12) * Math.PI * 0.8 + 0.3), 0.036, this.sfx); break;
      case 'shutter': this.noiseHit(t, 3200, 'bandpass', 0.14, 0.03, this.sfx); this.noiseHit(t + 0.07, 2100, 'bandpass', 0.1, 0.05, this.sfx); break;
      case 'baa': { // a small wobbly voice through a nose
        const o = ctx.createOscillator(), wob = ctx.createOscillator(), wg = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain(), f0 = 430 + Math.random() * 90, d = 0.5 + Math.random() * 0.2;
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.1, t + 0.1); o.frequency.linearRampToValueAtTime(f0 * 0.86, t + d);
        wob.frequency.value = 10.5; wg.gain.value = 26; wob.connect(wg).connect(o.frequency); f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 1.6;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.05); g.gain.setValueAtTime(0.06, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d);
        o.connect(f).connect(g).connect(this.sfx); o.start(t); wob.start(t); o.stop(t + d + 0.02); wob.stop(t + d + 0.02); break;
      }
      // ---------- the T. rex, and the people who come to fetch it
      case 'rumble': this.low(t, 46, 34, 0.3, 0.7); this.noiseHit(t, 90, 'lowpass', 0.34, 0.6, this.sfx); this.noiseHit(t + 0.05, 2600, 'bandpass', 0.02, 0.3, this.sfx); break;
      case 'stomp': this.low(t, 74, 31, 0.42, 0.34); this.noiseHit(t, 130, 'lowpass', 0.5, 0.3, this.sfx); this.noiseHit(t + 0.03, 900, 'bandpass', 0.05, 0.12, this.sfx); break;
      case 'roar': this.voice(t, 1.55, [92, 128, 118, 58], 0.3, 27, 620); this.voice(t + 0.02, 1.45, [139, 201, 176, 80], 0.15, 34, 980); this.noiseHit(t, 520, 'bandpass', 0.3, 1.5, this.sfx); this.low(t, 58, 36, 0.24, 1.5); break;
      case 'groan': this.voice(t, 1.7, [84, 78, 60, 34], 0.22, 11, 380); break;
      case 'scream': { const f = 620 + Math.random() * 460; this.voice(t, 0.5 + Math.random() * 0.4, [f, f * 1.35, f * 1.28, f * 0.9], 0.028, 7, 1900); break; }
      case 'crunch': for (let i = 0; i < 6; i++) this.noiseHit(t + i * 0.035 + Math.random() * 0.03, 700 + Math.random() * 2300, 'bandpass', 0.3 - i * 0.03, 0.05, this.sfx); this.low(t, 130, 60, 0.22, 0.14); break;
      case 'chomp': this.low(t, 190, 70, 0.3, 0.12); this.noiseHit(t, 420, 'lowpass', 0.4, 0.09, this.sfx); this.noiseHit(t + 0.01, 1900, 'bandpass', 0.09, 0.04, this.sfx); break;
      case 'gulp': this.low(t, 150, 320, 0.22, 0.13); this.low(t + 0.15, 250, 82, 0.28, 0.2); break;
      case 'burp': this.voice(t, 0.75, [96, 118, 88, 62], 0.24, 31, 420); break;
      case 'dart': this.noiseHit(t, 1500, 'bandpass', 0.24, 0.09, this.sfx); this.noiseHit(t + 0.02, 4600, 'highpass', 0.05, 0.13, this.sfx); this.low(t, 260, 120, 0.1, 0.07); break;
      case 'flump': this.low(t, 66, 26, 0.55, 0.6); this.noiseHit(t, 210, 'lowpass', 0.6, 0.55, this.sfx); this.noiseHit(t + 0.06, 1100, 'bandpass', 0.07, 0.4, this.sfx); break;
      case 'heave': for (const f of [118, 149, 172]) this.voice(t + Math.random() * 0.05, 0.42, [f, f * 1.12, f, f * 0.78], 0.05, 5, 700); this.noiseHit(t + 0.1, 300, 'lowpass', 0.1, 0.4, this.sfx); break;
      case 'scrape': this.noiseHit(t, 420, 'bandpass', 0.13, 0.55, this.sfx); break;
      case 'winch': for (let i = 0; i < 9; i++) this.noiseHit(t + i * 0.085, 2100, 'bandpass', 0.05, 0.03, this.sfx); this.voice(t, 0.8, [104, 112, 112, 108], 0.05, 22, 520); break;
      case 'brakes': this.voice(t, 0.7, [1480, 1420, 1390, 1310], 0.022, 14, 2400); this.noiseHit(t + 0.7, 3000, 'highpass', 0.12, 0.45, this.sfx); break;
      // ---------- the other disasters
      case 'wind': this.noiseHit(t, 420, 'bandpass', 0.26, 1.7, this.sfx); this.noiseHit(t + 0.25, 900, 'bandpass', 0.1, 1.3, this.sfx); this.low(t, 70, 96, 0.12, 1.4); break;
      case 'crash': for (let i = 0; i < 5; i++) this.noiseHit(t + i * 0.05 + Math.random() * 0.03, 500 + Math.random() * 2600, 'bandpass', 0.26 - i * 0.035, 0.08, this.sfx); this.low(t, 150, 55, 0.24, 0.16); break;
      case 'puff': this.noiseHit(t, 700, 'lowpass', 0.22, 0.3, this.sfx); this.low(t, 120, 70, 0.1, 0.1); break;
      case 'pop': { const f = 380 + Math.random() * 420; this.low(t, f, f * 1.9, 0.1, 0.06); break; }
      case 'patter': for (let i = 0; i < 11; i++) this.noiseHit(t + i * 0.05 + Math.random() * 0.03, 1500 + Math.random() * 1500, 'bandpass', 0.07, 0.022, this.sfx); break;
      case 'spray': this.noiseHit(t, 5200, 'highpass', 0.08, 0.42, this.sfx); break;
      case 'squelch': this.low(t, 210, 90, 0.16, 0.12); this.low(t + 0.12, 120, 260, 0.12, 0.09); this.noiseHit(t, 600, 'lowpass', 0.12, 0.16, this.sfx); break;
      case 'cheer': this.noiseHit(t, 1200, 'bandpass', 0.12, 0.6, this.sfx); break;
      case 'drill': { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 180; const g = ctx.createGain(); this.env(g, t, 0.02, 0.05, 0.5); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.55); break; }
      case 'good': case 'milestone': for (const [i, n] of [[0, 72], [1, 76], [2, 79], [3, 84]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = this.hz(n); const g = ctx.createGain(); this.env(g, t + i * 0.09, 0.01, 0.12, 0.5); o.connect(g).connect(this.sfx); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.55); } break;
      case 'bad': for (const [i, n] of [[0, 64], [1, 60]]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = this.hz(n); const g = ctx.createGain(); this.env(g, t + i * 0.14, 0.01, 0.14, 0.4); o.connect(g).connect(this.sfx); o.start(t + i * 0.14); o.stop(t + i * 0.14 + 0.45); } break;
      case 'warn': { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = this.hz(69); const g = ctx.createGain(); this.env(g, t, 0.01, 0.1, 0.3); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.35); break; }
    }
  }
  stop() { if (this.timer) clearInterval(this.timer); this.ctx?.close(); this.ctx = null; }
}

export const audio = new AudioEngine();
