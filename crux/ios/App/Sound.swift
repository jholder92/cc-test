import AVFoundation
import QuartzCore

/// Every sound in the game is worked out from scratch when it opens; there are no recordings.
/// Each one is a short clip with a few players of its own. Players simply say no when the phone's audio is busy or switched off
/// (a call, a lock screen, headphones coming out), where an audio engine would stop the whole game. All of it happens off the main thread.
final class Sound {
    var on = true; private let line = DispatchQueue(label: "sound", qos: .userInitiated), hush = NSLock(); private var last: [String: Double] = [:], waiting = 0
    // only touched on `line`
    private var clips: [String: Data] = [:], players: [String: [AVAudioPlayer]] = [:], turn: [String: Int] = [:]
    init() { line.async { [self] in try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers); compose() } }
    private func compose() {
        func note(_ f: Double, _ at: Double, _ long: Double, _ loud: Double, soft: Double = 0.012, ring: [(Double, Double)] = [(1, 1), (2, 0.3), (3, 0.1)]) -> (Double) -> Double { return { t in let q = t - at; if q < 0 || q > long * 5 { return 0 }; var v = 0.0; for (k, much) in ring { let w: Double = 2 * Double.pi * f * k * q; v += sin(w) * much }; let shape: Double = exp(-q / long) * min(1, q / soft); return v * shape * loud } }
        func hiss(_ at: Double, _ long: Double, _ loud: Double, _ dull: Double) -> (Double) -> Double { var d = Dice(Int(at * 1000) + 9), low = 0.0; return { t in let q = t - at; if q < 0 { return 0 }; low += (d.range(-1, 1) - low) * dull; let shape: Double = exp(-q / long) * min(1, q / 0.003); return low * shape * loud } }
        make("tap", 0.09, [note(620, 0, 0.018, 0.16, soft: 0.002)])
        make("till", 0.8, [note(1318, 0, 0.12, 0.12), note(1760, 0.07, 0.2, 0.12)])
        make("join", 1.4, [note(659, 0, 0.2, 0.13), note(784, 0.1, 0.2, 0.13), note(1047, 0.2, 0.32, 0.15)])
        make("goal", 1.6, [note(523, 0, 0.22, 0.13), note(784, 0.12, 0.25, 0.13), note(988, 0.24, 0.35, 0.12)])
        make("star", 2.6, [note(523, 0, 0.4, 0.12), note(659, 0.13, 0.4, 0.12), note(784, 0.26, 0.4, 0.12), note(1047, 0.39, 0.7, 0.15), note(1319, 0.52, 0.7, 0.08)])
        make("day", 2.2, [note(392, 0, 0.5, 0.12), note(494, 0.16, 0.5, 0.1), note(587, 0.32, 0.7, 0.11)])
        make("build", 0.5, [note(150, 0, 0.05, 0.4, soft: 0.002), hiss(0, 0.03, 0.5, 0.3), note(190, 0.12, 0.05, 0.3, soft: 0.002), hiss(0.12, 0.025, 0.4, 0.3)])
        make("thud", 0.5, [note(72, 0, 0.09, 0.5, soft: 0.004, ring: [(1, 1), (1.6, 0.3)]), hiss(0, 0.05, 0.6, 0.06)])
        make("grip", 0.12, [hiss(0, 0.02, 0.16, 0.25)])
        make("bell", 3.2, [note(1046, 0, 0.62, 0.17, soft: 0.002, ring: [(1, 1), (2.41, 0.5), (3.9, 0.22), (5.3, 0.1)]), note(1046, 0.84, 0.62, 0.13, soft: 0.002, ring: [(1, 1), (2.41, 0.5), (3.9, 0.22)])])
        // down the slide: a long breath of air that falls away
        make("whoosh", 2, [hiss(0, 0.5, 0.35, 0.1), hiss(0.25, 0.6, 0.45, 0.2), hiss(0.9, 0.35, 0.3, 0.08)])
        make("flop", 0.6, [note(58, 0, 0.1, 0.4, soft: 0.01, ring: [(1, 1), (1.5, 0.25)]), hiss(0, 0.11, 0.7, 0.05)])
        make("splash", 1.6, [hiss(0, 0.1, 0.9, 0.35), hiss(0.09, 0.32, 0.5, 0.16), hiss(0.3, 0.42, 0.2, 0.4)])
        // the motor in an adjustable board
        make("motor", 3.4, [{ (t: Double) -> Double in let on: Double = min(1, t / 0.25) * min(1, max(0, 3.2 - t) / 0.4), a: Double = sin(2 * Double.pi * 96 * t), b: Double = sin(2 * Double.pi * 193 * t + 0.4 * sin(2 * Double.pi * 11 * t)), c: Double = sin(2 * Double.pi * 388 * t); return on * (0.05 * a + 0.03 * b + 0.008 * c) }])
        // the loudspeaker about to say something, a cat being stroked, and a lamb with an opinion
        make("chime", 1.5, [note(784, 0, 0.26, 0.11), note(1047, 0.16, 0.34, 0.11)])
        make("purr", 1.9, [{ (t: Double) -> Double in let breath: Double = 0.55 + 0.45 * sin(2 * Double.pi * 0.8 * t), beat: Double = pow(max(0, sin(2 * Double.pi * 25 * t)), 3), tone: Double = sin(2 * Double.pi * 74 * t) + 0.5 * sin(2 * Double.pi * 148 * t), ends: Double = min(1, t / 0.2) * min(1, max(0, 1.8 - t) / 0.5); return 0.24 * breath * beat * tone * ends }])
        make("baa", 0.75, [{ (t: Double) -> Double in let f: Double = 430 - 70 * t, shake: Double = 0.62 + 0.38 * sin(2 * Double.pi * 11 * t), a: Double = 2 * Double.pi * f * t, tone: Double = sin(a) + 0.55 * sin(2 * a) + 0.42 * sin(3 * a) + 0.2 * sin(4 * a), ends: Double = min(1, t / 0.05) * min(1, max(0, 0.72 - t) / 0.2); return 0.075 * tone * shake * ends }])
        // a few people shouting at once, somebody being picked up, a pigeon, a camera, and eight bars for the mirrorball
        func voice(_ f: Double, _ at: Double, _ long: Double, _ loud: Double, bend: Double) -> (Double) -> Double { return { (t: Double) -> Double in let q = t - at; if q < 0 || q > long { return 0 }; let up: Double = f * q + bend * q * q / (2 * long), a: Double = 2 * Double.pi * up, tone: Double = sin(a) + 0.7 * sin(2 * a) + 0.6 * sin(3 * a) + 0.35 * sin(4 * a) + 0.15 * sin(5 * a), shape: Double = min(1, q / 0.03) * min(1, (long - q) / 0.12); return tone * shape * loud } }
        make("shout", 0.8, [voice(262, 0, 0.3, 0.06, bend: 60), voice(330, 0.05, 0.34, 0.05, bend: -50), voice(196, 0.02, 0.36, 0.06, bend: 40), voice(392, 0.2, 0.4, 0.045, bend: 90), voice(247, 0.24, 0.42, 0.055, bend: -40)])
        make("whee", 0.7, [voice(420, 0, 0.62, 0.05, bend: 520)])
        make("coo", 1.1, [{ (t: Double) -> Double in var v = 0.0; for (at, long, f) in [(0.0, 0.2, 340.0), (0.27, 0.42, 390.0), (0.76, 0.24, 330.0)] { let q: Double = t - at; if q > 0 && q < long { let trill: Double = 0.7 + 0.3 * sin(2 * Double.pi * 24 * q), w: Double = sin(2 * Double.pi * f * q + 1.2 * sin(2 * Double.pi * 24 * q)); v += w * trill * sin(Double.pi * q / long) } }; return v * 0.16 }])
        var air = Dice(5), was = 0.0; let hats = { (t: Double) -> Double in let now = air.range(-1, 1), bright: Double = now - was; was = now; if t > 7.9 { return 0 }; let q: Double = (t * 2 + 0.5).truncatingRemainder(dividingBy: 1) / 2; return bright * exp(-q * 34) * 0.055 }
        make("disco", 8.2, [{ (t: Double) -> Double in
            let beat: Double = t * 2, b = Int(beat), q: Double = (beat - Double(b)) / 2, roots = [55.0, 73.42, 65.41, 82.41], root: Double = roots[(b / 4) % 4]; if b >= 16 { return 0 }
            let kick: Double = sin(2 * Double.pi * (48 * q + 5 * (1 - exp(-q * 28)))) * exp(-q * 13) * 0.32
            let off: Double = beat * 2, n = Int(off), h: Double = (off - Double(n)) / 4, bass: Double = sin(2 * Double.pi * root * (n % 2 == 0 ? 1 : 2) * h) * exp(-h * 9) * 0.2
            let stab: Double = q > 0.25 ? 1 : 0, s: Double = q - 0.25; var chord = 0.0; if stab > 0 { for k in [4.0, 4.757, 5.993] { let w: Double = 2 * Double.pi * root * k * s; chord += sin(w) + 0.4 * sin(2 * w) }; chord *= exp(-s * 16) * 0.035 }
            return (kick + bass + chord) * min(1, (8 - t) / 0.4) }, hats])
        var e = Dice(8); make("crowd", 2.2, (0..<34).map { i in let at: Double = 0.03 + Double(i) * 0.05 + e.range(0, 0.04), loud: Double = 0.34 * (1 - Double(i) / 48); return hiss(at, 0.011, loud, 0.45) })
        // disasters: a hundred small feet, a chalknado, something breaking, a spray can, a wet shoe, and a protest three streets away
        func breath(_ dull: Double, _ shape: @escaping (Double) -> Double) -> (Double) -> Double { let h = hiss(0, 9, 1, dull); return { (t: Double) -> Double in h(t) * shape(t) } }
        var f = Dice(21); make("patter", 0.75, (0..<12).map { i in hiss(Double(i) * 0.05 + f.range(0, 0.03), 0.009, 0.3, f.range(0.25, 0.5)) })
        make("wind", 2.1, [breath(0.07) { (t: Double) -> Double in let swell: Double = sin(Double.pi * min(1, t / 2.05)), gust: Double = 0.75 + 0.25 * sin(2 * Double.pi * 1.7 * t); return swell * gust * 0.75 }, breath(0.35) { (t: Double) -> Double in let s: Double = sin(Double.pi * min(1, t / 2.05)); return s * s * 0.09 }])
        make("crash", 0.9, (0..<6).map { i in hiss(Double(i) * 0.05 + f.range(0, 0.03), 0.045, 0.75 - Double(i) * 0.09, f.range(0.12, 0.55)) } + [note(74, 0, 0.09, 0.4, soft: 0.004), note(612, 0.1, 0.05, 0.06, soft: 0.002, ring: [(1, 1), (2.7, 0.5), (4.1, 0.3)])])
        make("spray", 0.55, [breath(0.8) { (t: Double) -> Double in let on: Double = min(1, t / 0.03), off: Double = min(1, max(0, 0.5 - t) / 0.12); return on * off * 0.085 }])
        make("squelch", 0.5, [voice(150, 0, 0.13, 0.12, bend: -70), voice(95, 0.12, 0.16, 0.13, bend: 150), hiss(0.02, 0.05, 0.5, 0.09)]); make("pop", 0.16, [voice(330, 0, 0.09, 0.1, bend: 420)]); make("puff", 0.5, [hiss(0, 0.13, 0.7, 0.07)])
        var chant: [(Double) -> Double] = []; for (k, at) in [0.0, 0.42, 0.84, 1.26].enumerated() { let long: Double = k == 3 ? 0.62 : 0.33, tune: Double = [1.0, 1.0, 1.12, 0.94][k], bend: Double = k == 3 ? -30 : 12; for (i, p) in [146.0, 175.0, 220.0, 262.0, 330.0].enumerated() { chant.append(voice(p * tune, at + Double(i) * 0.012, long, 0.038, bend: bend)) } }; make("chant", 2.2, chant)
        // ---------- the T. rex, and the people who come to fetch it. A phone's speaker can't do the bottom of any of this, so each has something higher up to go with it
        func low(_ a: Double, _ b: Double, _ at: Double, _ long: Double, _ loud: Double) -> (Double) -> Double {
            let k: Double = log(b / a) / (long * 0.8), edge: Double = min(0.012, long * 0.2)
            return { (t: Double) -> Double in let q = t - at; if q < 0 || q > long * 1.1 { return 0 }; let m = min(q, long * 0.8), turns: Double = a * (exp(k * m) - 1) / k + max(0, q - m) * b, w: Double = 2 * Double.pi * turns, tone: Double = sin(w) + 0.45 * sin(2 * w) + 0.3 * sin(3 * w) + 0.16 * sin(5 * w); return tone * exp(-q * 3 / long) * min(1, q / edge) * loud }
        }
        // something with a throat: a rough tone sliding through four pitches, rattling as it goes, and opening its mouth part of the way through
        func throat(_ f: [Double], _ at: Double, _ long: Double, _ loud: Double, rattle: Double, open: Double) -> (Double) -> Double {
            var turn = 0.0, last = at, y = 0.0, v = 0.0
            return { (t: Double) -> Double in let q = (t - at) / long; if q < 0 || q > 1 { last = t; return 0 }; let dt = max(0, t - last); last = t
                let i = q < 0.22 ? 0 : q < 0.65 ? 1 : 2, a = [0, 0.22, 0.65][i], b = [0.22, 0.65, 1][i], pitch: Double = f[i] * pow(f[i + 1] / f[i], (q - a) / (b - a)), shake: Double = sin(2 * Double.pi * rattle * t)
                turn += (pitch + f[1] * 0.07 * shake) * dt; let saw: Double = 2 * (turn - turn.rounded(.down)) - 1, rough: Double = saw * (0.68 + 0.32 * shake)
                let mouth: Double = open * (q < 0.3 ? 0.6 + 3 * q : 1.5 - (q - 0.3) / 0.7), w: Double = min(0.9, 2 * Double.pi * mouth * dt); v += w * (rough - y - 0.45 * v); y += w * v
                return y * min(1, q * long / min(0.09, long * 0.2)) * min(1, (1 - q) / 0.4) * loud }
        }
        var g = Dice(77)
        make("rumble", 0.95, [low(46, 34, 0, 0.75, 0.42), low(92, 68, 0.02, 0.6, 0.16), hiss(0, 0.2, 1.1, 0.02)] + (0..<5).map { i in note(1900 + Double(i) * 410, 0.08 + Double(i) * 0.07 + g.range(0, 0.03), 0.05, 0.012, soft: 0.002) })
        make("stomp", 0.55, [low(74, 31, 0, 0.36, 0.5), low(148, 62, 0, 0.2, 0.2), hiss(0, 0.07, 1.3, 0.035), hiss(0.02, 0.03, 0.22, 0.2)])
        make("roar", 2, [throat([92, 128, 118, 58], 0, 1.75, 0.34, rattle: 27, open: 620), throat([139, 201, 176, 80], 0.02, 1.65, 0.2, rattle: 34, open: 980), throat([231, 330, 296, 130], 0.05, 1.4, 0.08, rattle: 41, open: 1500), low(58, 36, 0, 1.6, 0.14), breath(0.11) { (t: Double) -> Double in let q: Double = min(1, t / 1.8); return sin(Double.pi * pow(q, 0.6)) * 0.42 }])
        make("groan", 1.9, [throat([84, 78, 60, 34], 0, 1.75, 0.4, rattle: 11, open: 480)]); make("scream", 0.8, [throat([760, 1026, 973, 684], 0, 0.62, 0.075, rattle: 7, open: 2100), throat([690, 890, 870, 600], 0.11, 0.6, 0.05, rattle: 6, open: 1900)])
        make("crunch", 0.55, (0..<9).map { i in hiss(Double(i) * 0.03 + g.range(0, 0.03), 0.028, 0.95 - Double(i) * 0.08, g.range(0.12, 0.5)) } + [low(130, 60, 0, 0.18, 0.3), hiss(0.28, 0.05, 0.3, 0.3)])
        make("chomp", 0.35, [low(190, 70, 0, 0.15, 0.36), hiss(0, 0.03, 0.9, 0.08), hiss(0.012, 0.012, 0.35, 0.4)]); make("gulp", 0.5, [voice(150, 0, 0.14, 0.12, bend: 210), voice(250, 0.16, 0.2, 0.15, bend: -170)])
        make("burp", 0.95, [throat([96, 118, 88, 62], 0, 0.82, 0.42, rattle: 31, open: 460)]); make("dart", 0.3, [hiss(0, 0.028, 0.7, 0.28), hiss(0.02, 0.05, 0.12, 0.8), low(260, 120, 0, 0.09, 0.14)])
        make("flump", 1, [low(66, 26, 0, 0.7, 0.62), low(132, 60, 0, 0.35, 0.2), hiss(0, 0.16, 1.5, 0.04), hiss(0.07, 0.13, 0.22, 0.2)]); make("heave", 0.62, [118.0, 149, 172].enumerated().map { i, f in throat([f, f * 1.12, f, f * 0.78], Double(i) * 0.024, 0.5, 0.13, rattle: 5, open: 760) } + [hiss(0.1, 0.12, 0.25, 0.05)])
        make("scrape", 0.8, [breath(0.09) { (t: Double) -> Double in let q: Double = min(1, t / 0.75); return sin(Double.pi * q) * (0.8 + 0.2 * sin(t * 130)) * 0.5 }]); make("winch", 1, (0..<10).map { i in hiss(Double(i) * 0.085, 0.008, 0.3, 0.45) } + [throat([104, 112, 112, 108], 0, 0.95, 0.11, rattle: 22, open: 620)])
        make("brakes", 1.3, [throat([1480, 1420, 1390, 1310], 0, 0.75, 0.035, rattle: 14, open: 2600), breath(0.75) { (t: Double) -> Double in let q = t - 0.72; return q < 0 ? 0 : min(1, q / 0.02) * exp(-q * 7) * 0.2 }]); make("horn", 0.8, [311.0, 392, 466].map { f in voice(f, 0, 0.62, 0.055, bend: 0) })
        // a few friendly claps rather than a crowd
        var d = Dice(3); make("cheer", 1.3, (0..<13).map { i in let at: Double = 0.05 + Double(i) * 0.075 + d.range(0, 0.04); return hiss(at, 0.011, 0.42, 0.45) })
    }
    // ---------------------------------------------------------------- live music
    // only touched on `line`
    private var tunes: [Int: AVAudioPlayer] = [:], playing = -1, whose = ""
    private var wanted: (song: Int, go: Bool, loud: Float) = (-1, false, 0)
    /// Work out tonight's songs while people are still coming in. It takes a second or so, a long way off the main thread.
    func rehearse(_ act: PopAct) {
        line.async { [self] in guard whose != act.id else { return }; whose = act.id; tunes = [:]; playing = -1; let high = ["woodworker", "wontiams", "nosea"].contains(act.id)
            #if os(WASI)
            // one thread for everything here: a bar or so at a time, between pictures
            let bench = DispatchQueue.global(qos: .utility); for (i, s) in act.set.enumerated() { bench.async { let p = Players.begin(s, high: high, secs: 25); @Sendable func on() { if p.more() { bench.async(execute: on); return }; let d = Sound.wave(p.done, Int(Players.rate)); self.line.async { [self] in if whose == act.id, let p = try? AVAudioPlayer(data: d) { p.prepareToPlay(); tunes[i] = p } } }; on() } }
            #else
            DispatchQueue.global(qos: .utility).async { for (i, s) in act.set.enumerated() { let d = Sound.wave(Players.play(s, high: high, secs: 25), Int(Players.rate)); self.line.async { [self] in if whose == act.id, let p = try? AVAudioPlayer(data: d) { p.prepareToPlay(); tunes[i] = p } } } }
            #endif
        }
    }
    /// `song`: which one, or -1 for none. `at`: how far through it they are.
    func band(_ song: Int, going: Bool, away: Double, at: Double) {
        let loud = on ? Float(clamp(1 / (1 + max(0, away - 6) * 0.055), 0.08, 1)) * 0.85 : 0; if wanted.song == song, wanted.go == going, abs(wanted.loud - loud) < 0.03 { return }; wanted = (song, going, loud)
        line.async { [self] in
            if playing != song { if let p = tunes[playing] { p.setVolume(0, fadeDuration: 0.5); line.asyncAfter(deadline: .now() + 0.6) { [self] in if playing != song || song < 0 { p.stop() } } }; playing = song; if let p = tunes[song], going { p.currentTime = min(at, max(0, p.duration - 0.1)); p.volume = loud; p.play() }; return }
            guard let p = tunes[song] else { playing = -1; return }; if going { p.setVolume(loud, fadeDuration: 0.2); if !p.isPlaying, at < p.duration - 0.3 { p.currentTime = max(0, at); p.play() } } else { p.pause() }
        }
    }
    private func make(_ n: String, _ secs: Double, _ parts: [(Double) -> Double]) {
        let count = Int(secs * 44100); var beats = [Int16](repeating: 0, count: count)
        for i in 0..<count { let t = Double(i) / 44100, fade = min(1, (secs - t) / 0.02); let v: Double = parts.reduce(0) { $0 + $1(t) } * fade; beats[i] = Int16(clamp(v, -0.95, 0.95) * 32767) }
        clips[n] = Sound.wave(beats, 44100)
    }
    /// The plainest kind of sound file: a short header, then the numbers.
    private static func wave(_ beats: [Int16], _ rate: Int) -> Data {
        var d = Data(); func word(_ s: String) { d.append(contentsOf: Array(s.utf8)) }; func long(_ n: Int) { withUnsafeBytes(of: UInt32(n).littleEndian) { d.append(contentsOf: $0) } }; func short(_ n: Int) { withUnsafeBytes(of: UInt16(n).littleEndian) { d.append(contentsOf: $0) } }
        let size = beats.count * 2; word("RIFF"); long(36 + size); word("WAVE"); word("fmt "); long(16); short(1); short(1); long(rate); long(rate * 2); short(2); short(16); word("data"); long(size); beats.withUnsafeBytes { d.append(contentsOf: $0) }; return d
    }
    func play(_ n: String, away: Double = 0) {
        guard on else { return }; let now = CACurrentMediaTime(), quiet = Float(clamp(1 / (1 + away * 0.07), 0, 1)) * 0.9; if now - (last[n] ?? 0) < (away > 0 ? 0.12 : 0.03) { return }; last[n] = now
        // if the phone is slow to answer, skip a sound rather than play it late
        hush.lock(); let full = waiting > 5; if !full { waiting += 1 }; hush.unlock(); if full { return }
        line.async { [self] in start(n, quiet); hush.lock(); waiting -= 1; hush.unlock() }
    }
    private func start(_ n: String, _ loud: Float) {
        guard let clip = clips[n] else { return }; var all = players[n] ?? []
        if let free = all.first(where: { !$0.isPlaying }) { free.volume = loud; free.play(); return }
        if all.count < 3 { guard let p = try? AVAudioPlayer(data: clip) else { return }; all.append(p); players[n] = all; p.volume = loud; p.play(); return }
        let i = (turn[n] ?? 0) % all.count; turn[n] = i + 1; all[i].currentTime = 0; all[i].volume = loud
    }
}
