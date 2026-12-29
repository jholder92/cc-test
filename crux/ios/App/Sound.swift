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
        var e = Dice(8); make("crowd", 2.2, (0..<34).map { i in let at: Double = 0.03 + Double(i) * 0.05 + e.range(0, 0.04), loud: Double = 0.34 * (1 - Double(i) / 48); return hiss(at, 0.011, loud, 0.45) })
        // a few friendly claps rather than a crowd
        var d = Dice(3); make("cheer", 1.3, (0..<13).map { i in let at: Double = 0.05 + Double(i) * 0.075 + d.range(0, 0.04); return hiss(at, 0.011, 0.42, 0.45) })
    }
    private func make(_ n: String, _ secs: Double, _ parts: [(Double) -> Double]) {
        let count = Int(secs * 44100); var beats = [Int16](repeating: 0, count: count)
        for i in 0..<count { let t = Double(i) / 44100, fade = min(1, (secs - t) / 0.02); let v: Double = parts.reduce(0) { $0 + $1(t) } * fade; beats[i] = Int16(clamp(v, -0.95, 0.95) * 32767) }
        clips[n] = Sound.wave(beats)
    }
    /// The plainest kind of sound file: a short header, then the numbers.
    private static func wave(_ beats: [Int16]) -> Data {
        var d = Data(); func word(_ s: String) { d.append(contentsOf: Array(s.utf8)) }; func long(_ n: Int) { withUnsafeBytes(of: UInt32(n).littleEndian) { d.append(contentsOf: $0) } }; func short(_ n: Int) { withUnsafeBytes(of: UInt16(n).littleEndian) { d.append(contentsOf: $0) } }
        let size = beats.count * 2; word("RIFF"); long(36 + size); word("WAVE"); word("fmt "); long(16); short(1); short(1); long(44100); long(88200); short(2); short(16); word("data"); long(size); beats.withUnsafeBytes { d.append(contentsOf: $0) }; return d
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
