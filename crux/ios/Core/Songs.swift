import Foundation

/// One short song: how fast, what beat, which instruments, and every tune in it. Notes are "degree.length" (a step of the scale, and how many sixteenths it lasts; r is a rest), with bars divided by |.
public struct Song: Codable {
    public var bpm: Double, key: Int, scale: String, swing: Double?, a: String, b: String, beat: [String], bass: [String], comp: [[String]], dirt: Double?, riff: String, on: String, under: String?, verse: String, chorus: String
    /// Very quick songs are danced at half speed.
    public var dance: Double { bpm > 150 ? bpm / 2 : bpm }
    struct Tone { var at: Int, long: Double, step: Int }
    static func read(_ t: String) -> [[Tone]] {
        t.split(separator: "|").map { bar in var at = 0, l: [Tone] = []; for w in bar.split(separator: " ") { let q = w.split(separator: "."), n = Int(q[1])!; if q[0] != "r" { l.append(Tone(at: at, long: Double(n), step: Int(q[0])!)) }; at += n }; return l }
    }
    private static let scales: [String: [Int]] = ["maj": [0, 2, 4, 5, 7, 9, 11], "min": [0, 2, 3, 5, 7, 8, 10], "mix": [0, 2, 4, 5, 7, 9, 10], "dor": [0, 2, 3, 5, 7, 9, 10]]
    /// A step of the scale as a piano key.
    func pitch(_ step: Int) -> Int { let d = step - 1, o = Int((Double(d) / 7).rounded(.down)); return key + Song.scales[scale]![d - o * 7] + 12 * o }
}
/// Somebody who might turn up when you book a pop act. All of them are made up.
public struct PopAct: Codable, Identifiable {
    public struct Player: Codable { public var name: String, part: String, look: String?, axe: Int? }
    public var id: String, name: String, what: String, songs: [String], players: [Player], color: String, tempo: Double, arrives: String, after: String, set: [Song]
}
/// A climber people will pay to hear talk.
public struct Star: Codable, Identifiable { public var id: String, name: String, title: String, ability: Double, style: String, look: String, sponsor: String? }

/// Plays a song into a sound file: drums, bass, guitars, keys, and a voice that sings without words. There are no recordings in it.
public final class Players {
    public static let rate = 32000.0
    enum Shape { case sine, tri, saw, square }
    enum Bus { case out, amp, echo }
    private let song: Song, high: Bool, count: Int; private var out: [Float], amp: [Float], echo: [Float], dice: Dice, noise: [Float]
    private static let beats: [String: (kick: String, snare: String, hat: String)] = [
        "four": ("x...x...x...x...", "....c.......c...", "..x...x...x...x."), "disco": ("x...x...x...x...", "....x.......x...", "x-o-x-o-x-o-x-o-"),
        "rock": ("x.....x.x.x.....", "....x.......x...", "x.x.x.x.x.x.x.x."), "punk": ("x..x..x.x..x..x.", "....x.......x...", "x.x.x.x.x.x.x.x."),
        "stomp": ("x.....x.x.......", "....c.......c...", "................"), "motown": ("x..x..x.x..x..x.", "x...x...x...x...", "x.x.x.x.x.x.x.x."),
        "shuffle": ("x.....x.x.......", "....x.......x...", "x..xx..xx..xx..x"), "half": ("x.........x.....", "........x.......", "x...x...x...x..."),
        "funk": ("x..x..x...x..x..", "....x..-.-..x..-", "x-x-x-x-x-x-x-o-"), "pop": ("x.....x.x.......", "....x.......x...", "x.-.x.-.x.-.x.-."),
        "skank": ("......x.......x.", "....-.......-...", "x.x.x.x.x.x.x.x."), "soft": ("x.......x.......", "....-.......-...", "..-...-...-...-."),
        "rnb": ("x..x......x..x..", "....c.......c..-", "x-x-xxx-x-x-x-xx"), "march": ("x...x...x...x...", "................", "................"), "none": ("................", "................", "................"),
    ]
    private static let vowels: [(Double, Double)] = [(780, 1150), (460, 820), (330, 2150), (520, 1750), (640, 1050)]

    /// `secs` of it, as numbers for a sound file. `quick`: straight to the good bit.
    public static func play(_ s: Song, high: Bool, secs: Double, quick: Bool = false) -> [Int16] { let p = Players(s, high: high, secs: secs); p.rest = p.order(quick); while p.more() {}; return p.done }
    /// The same, part of a bar at a time, for wherever there's nobody else to do the work: keep asking until it says there's no more, and then it's in `done`.
    public static func begin(_ s: Song, high: Bool, secs: Double) -> Players { let p = Players(s, high: high, secs: secs); p.rest = p.order(false); return p }
    public private(set) var done: [Int16] = []
    private var rest: [Int] = [], bar = 0, t0 = 0.05, stage = 0, cab = Filter(), level: Float = 1
    public func more() -> Bool { if bar < rest.count * 5 { play(bar / 5, rest, bar % 5); bar += 1; return true }; mix(stage); stage += 1; return stage < 9 }
    private init(_ s: Song, high: Bool, secs: Double) { song = s; self.high = high; count = Int(secs * Players.rate); out = [Float](repeating: 0, count: count); amp = out; echo = out; dice = Dice(7); var d = Dice(3); noise = (0..<65536).map { _ in Float(d.range(-1, 1)) } }

    private func order(_ quick: Bool) -> [Int] {
        let s = song, s16 = 15 / s.bpm, slow = s.bpm < 100
        // there's only half a minute, so slow songs reach the chorus sooner
        var plan: [Int] = quick ? [0, 2, 2, 2, 2, 1, 1, 1, 1] : [Int](repeating: 0, count: slow ? 1 : 2) + [Int](repeating: 1, count: slow ? 2 : 4) + [Int](repeating: 2, count: slow ? 4 : s.bpm > 140 ? 8 : 4)
        let whole = plan, again = plan.firstIndex(of: 1)!; while Double(plan.count) * s16 * 16 < Double(count) / Players.rate + 1 { plan += whole[again...] }; return plan
    }
    private func play(_ i: Int, _ plan: [Int], _ part5: Int) {
        let s = song, s16 = 15 / s.bpm, sw = s.swing ?? 0, verse = Song.read(s.verse), chorus = Song.read(s.chorus), riff = Song.read(s.riff), a = s.a.split(separator: " ").compactMap { Int($0) }, b = s.b.split(separator: " ").compactMap { Int($0) }
        do {
            let part = plan[i], big = part == 2; var j = 0; while i - j > 0 && plan[i - j - 1] == part { j += 1 }
            let ch = (big ? b : a)[j % 4], last = i + 1 >= plan.count || plan[i + 1] != part, bar = i
            func at(_ k: Int) -> Double { t0 + (Double(k) + (k % 2 == 1 ? sw : 0)) * s16 }
            var root = s.pitch(ch); while root > 59 { root -= 12 }; while root < 47 { root += 12 }
            func up(_ d: Int) -> Int { var n = s.pitch(ch + d); while n < root { n += 12 }; return n }
            let c = [root, up(2), up(4), root + 12], quiet = part == 0 && bar == 0, beat = Players.beats[s.beat[big ? 1 : 0]]!, kick = Array(beat.kick), snare = Array(beat.snare), hat = Array(beat.hat), bass = Array(s.bass[big ? 1 : 0])
            // the band a beat at a time, then the tune and the voice
            if part5 < 4 { for k in part5 * 4..<part5 * 4 + 4 {
                let t = at(k), fill = last && k > 11 && s.beat[1] != "stomp" && part != 0
                if kick[k] == "x" { osc(.sine, 130, t, 0.24, 0.75, 0.003, bend: (46, 0.11)) }
                if snare[k] == "c" { clap(t) } else if snare[k] != "." { drum(t, snare[k] == "x" ? 0.3 : 0.1) } else if fill { drum(t, 0.1 + Double(k - 11) * 0.035) }
                if hat[k] != "." { hit(t, hat[k] == "o" ? 7000 : 8200, high: true, (hat[k] == "-" ? 0.025 : 0.055) + (big ? 0.02 : 0), hat[k] == "o" ? 0.15 : 0.045) }
                if bass[k] != ".", !quiet { var d = 1; while k + d < 16 && bass[k + d] == "." { d += 1 }; let n = root - 12 + (bass[k] == "X" ? 12 : 0), long = s16 * min(Double(d) * 0.9, 12); osc(.saw, hz(n), t, long, 0.24, 0.006, cut: 700); osc(.sine, hz(n), t, long, 0.2, 0.006); osc(.tri, hz(n) * 2, t, long, 0.05, 0.006) }
                for q in s.comp[big ? 1 : 0] { comp(q, k, t, c, s16, big, bar) }
            }
            return }
            if big && j % 4 == 0 { hit(t0, 5200, high: true, 0.15, 1.1) }
            if part == 0 || s.under == "both" || s.under == (big ? "chorus" : "verse") { for n in riff[(part == 0 ? bar : j) % 2] { tune(s.on, at(n.at), s.pitch(n.step), n.long * s16, part == 0 ? 1 : 0.5) } }
            if part != 0 { for n in (big ? chorus : verse)[j % 4] { sing(at(n.at), s.pitch(n.step) + (high ? 12 : 0) - (s.key > 60 && !high && big ? 12 : 0), n.long * s16 * 0.92, big) } }
            t0 += s16 * 16
        }
    }
    /// The amplifier, an echo off the back wall, and everything together at a sensible level.
    private func mix(_ step: Int) {
        // four goes at the amplifier, the echo in two, how loud it all is, and two more to write it down
        func part(_ k: Int, _ n: Int) -> Range<Int> { count * k / n..<count * (k + 1) / n }
        switch step {
        case 0...3: let dirt = song.dirt ?? 0, k = Float(1 + dirt * 14), top = tanh(k), gain = Float(0.55 / (1 + dirt * 0.9)); if step == 0 { cab.set(3400, 0.7) }; for i in part(step, 4) where amp[i] != 0 || cab.busy { out[i] += cab.low(tanh(amp[i] * k) / top) * gain }
        case 4, 5: let d = Int(min(0.9, 45 / song.bpm) * Players.rate); for i in part(step - 4, 2) where i >= d { echo[i] += echo[i - d] * 0.28; out[i] += echo[i - d] * 0.3 }
        case 6: var peak: Float = 0.001; for v in out { peak = max(peak, abs(v)) }; level = 1.5 / peak; done = [Int16](repeating: 0, count: count)
        default: let fade = Int(0.5 * Players.rate); for i in part(step - 7, 2) { let end = min(1, Float(count - i) / Float(fade)), v: Float = tanh(out[i] * level) * 0.8 * end; done[i] = Int16(v * 32767) }
        }
    }
    private func hz(_ n: Int) -> Double { 440 * pow(2, Double(n - 69) / 12) }

    // ---------------------------------------------------------------- how each sound is made
    /// Lets through what's below, above or around a pitch.
    private struct Filter {
        var g: Float = 0, k: Float = 1, s1: Float = 0, s2: Float = 0, h: Float = 0
        mutating func set(_ f: Double, _ q: Double) { g = Float(tan(Double.pi * min(f, 15000) / Players.rate)); k = Float(1 / q); h = 1 / (1 + g * (g + k)) }
        var busy: Bool { abs(s1) + abs(s2) > 1e-6 }
        private mutating func run(_ x: Float) -> (Float, Float) { let v3 = x - s2, v1 = h * (s1 + g * v3), v2 = s2 + g * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; return (v1, v2) }
        mutating func low(_ x: Float) -> Float { run(x).1 }
        mutating func band(_ x: Float) -> Float { run(x).0 * k }
        mutating func high(_ x: Float) -> Float { let (b, l) = run(x); return x - k * b - l }
    }
    /// One wave, with its corners rounded off so high notes don't whistle.
    private struct Wave {
        var shape: Shape, at: Float = 0
        private static func round(_ t: Float, _ d: Float) -> Float { if t < d { let q = t / d; return q + q - q * q - 1 }; if t > 1 - d { let q = (t - 1) / d; return q * q + q + q + 1 }; return 0 }
        mutating func next(_ d: Float) -> Float {
            let t = at; at += d; if at >= 1 { at -= 1 }
            switch shape { case .sine: return sin(t * 6.2831853); case .tri: return 1 - 4 * abs(t - 0.5); case .saw: return 2 * t - 1 - Wave.round(t, d); case .square: let u = t < 0.5 ? t + 0.5 : t - 0.5; return (t < 0.5 ? 1 : -1) + Wave.round(t, d) - Wave.round(u, d) }
        }
    }
    private func add(_ i: Int, _ v: Float, _ bus: Bus) { switch bus { case .out: out[i] += v; case .amp: amp[i] += v; case .echo: echo[i] += v } }
    /// Struck or plucked: up quickly, then dying away. `bend`: slides to another pitch, in so many seconds.
    private func osc(_ shape: Shape, _ f: Double, _ t: Double, _ long: Double, _ peak: Double, _ rise: Double, _ bus: Bus = .out, cut: Double = 0, bend: (Double, Double)? = nil) {
        let R = Players.rate, first = Int(t * R), up = max(1, Int(rise * R)), n = max(up + Int(0.02 * R), Int(long * R)); guard first < count else { return }; var w = Wave(shape: shape), fil = Filter(), v = Float(0.0001), step = Float(f / R)
        let grow = Float(pow(peak / 0.0001, 1 / Double(up))), die = Float(pow(0.0001 / peak, 1 / Double(max(1, n - up)))), slide = bend.map { (Float(pow($0.0 / f, 1 / ($0.1 * R))), Int($0.1 * R)) }
        for i in 0..<min(n, count - first) {
            if cut > 0, i & 31 == 0 { fil.set(max(200, cut * pow(0.35, Double(i) / Double(n))), 0.8) }; var x = w.next(step); if cut > 0 { x = fil.low(x) }; add(first + i, x * v, bus); v *= i < up ? grow : die; if let (k, m) = slide, i < m { step *= k }
        }
    }
    /// A note held for its whole length: bows, breath and organ pipes.
    private func held(_ l: [(Shape, Double, Double)], _ n: Int, _ t: Double, _ long: Double, _ loud: Double, _ rise: Double, _ cut: Double, wob: Double = 0) {
        let R = Players.rate, first = Int(t * R), total = Int((long + 0.08) * R), f = hz(n), up = min(rise, long * 0.4); guard first < count else { return }; var fil = Filter(); fil.set(cut, 0.8)
        var w = l.map { (Wave(shape: $0.0), Float($0.1 * f / R), Float($0.2)) }, shake: Float = 1; let q = wob > 0 && long > 0.3
        for i in 0..<min(total, count - first) {
            let s = Double(i) / R; if q, i & 15 == 0 { shake = Float(1 + wob * min(1, s / 0.3) * sin(2 * Double.pi * 5.2 * s)) }; var x: Float = 0; for j in w.indices { x += w[j].0.next(w[j].1 * shake) * w[j].2 }
            let v = Float(loud * (s < up ? s / up : s < long * 0.8 ? 1 : max(0, 1 - (s - long * 0.8) / (long * 0.2 + 0.08)))), y = fil.low(x) * v; out[first + i] += y; echo[first + i] += y
        }
    }
    private func hit(_ t: Double, _ f: Double, high: Bool, _ loud: Double, _ long: Double) {
        let R = Players.rate, first = Int(t * R), n = Int(long * R); guard first < count else { return }; var fil = Filter(), v = Float(loud); fil.set(f, 1); let die = Float(pow(0.0001 / loud, 1 / Double(max(1, n)))), from = dice.int(0, 40000)
        for i in 0..<min(n, count - first) { let x = noise[(from + i) & 65535]; out[first + i] += (high ? fil.high(x) : fil.band(x)) * v; v *= die }
    }
    private func drum(_ t: Double, _ v: Double) { hit(t, 1900, high: false, v * 1.5, 0.17); osc(.tri, 190, t, 0.09, v * 0.7, 0.002) }
    private func clap(_ t: Double) { for (d, v) in [(0, 0.22), (0.011, 0.26), (0.024, 0.4)] { hit(t + d, 1350, high: false, v, d > 0.02 ? 0.16 : 0.02) } }
    private func piano(_ n: Int, _ t: Double, _ d: Double, _ v: Double) { let f = hz(n); osc(.tri, f, t, d, v, 0.003); osc(.sine, f * 2, t, d * 0.6, v * 0.4, 0.002); osc(.saw, f, t, 0.09, v * 0.25, 0.001, cut: 3800) }
    /// One note of the tune the band plays round the singing.
    private func tune(_ on: String, _ t: Double, _ n: Int, _ d: Double, _ loud: Double) {
        let f = hz(n), v = on == "fuzz" || on == "lead" ? loud : loud * 1.9
        switch on {
        case "glock": osc(.sine, f * 2, t, 0.7, 0.13 * v, 0.002, .echo); osc(.sine, f * 2, t, 0.6, 0.13 * v, 0.002); osc(.sine, min(14000, f * 5.4), t, 0.09, 0.05 * v, 0.001)
        case "marimba": osc(.sine, f, t, 0.32, 0.32 * v, 0.003); osc(.sine, f * 3.9, t, 0.06, 0.1 * v, 0.001)
        case "pluck": osc(.saw, f, t, 0.3, 0.3 * v, 0.003, cut: 3600); osc(.tri, f, t, 0.34, 0.24 * v, 0.003, .echo)
        case "synth": osc(.square, f, t, max(0.12, d * 0.8), 0.08 * v, 0.004, cut: 2600); osc(.saw, f * 1.006, t, max(0.12, d * 0.8), 0.08 * v, 0.004, .echo, cut: 2600)
        case "clean": osc(.tri, f, t, 0.6, 0.18 * v, 0.003); osc(.square, f * 1.004, t, 0.35, 0.05 * v, 0.003, .echo, cut: 4200)
        case "twang": osc(.saw, f * 0.94, t, max(0.6, d * 1.2), 0.13 * v, 0.004, cut: 2800, bend: (f, 0.09)); osc(.tri, f, t, d, 0.12 * v, 0.004, .echo)
        case "fuzz": osc(.saw, f / 2, t, d * 1.1, 0.5 * v, 0.004, .amp, cut: 2200); osc(.square, f / 2, t, d * 1.05, 0.09 * v, 0.004, cut: 1200)
        case "lead": osc(.saw, f, t, d * 1.25, 0.34 * v, 0.008, .amp, cut: 4200); held([(.tri, 1, 1)], n, t, d, 0.09 * v, 0.02, 3000, wob: 0.008)
        case "piano": piano(n, t, max(0.5, d * 1.4), 0.2 * v)
        case "strings": held([(.saw, 0.997, 0.5), (.saw, 1.004, 0.5), (.saw, 2.002, 0.22)], n, t, d, 0.13 * v, 0.07, 2600, wob: 0.005)
        case "brass": held([(.saw, 1, 0.6), (.saw, 1.005, 0.5), (.square, 0.5, 0.25)], n, t, d * 0.85, 0.16 * v, 0.025, 2300)
        case "flute": held([(.sine, 1, 1), (.tri, 2, 0.16)], n + 12, t, d, 0.13 * v, 0.05, 5000, wob: 0.007); hit(t, 5200, high: false, 0.02 * v, 0.07)
        default: held([(.sine, 1, 0.7), (.sine, 2, 0.45), (.sine, 3, 0.25)], n, t, d, 0.13 * v, 0.02, 5000, wob: 0.004)
        }
    }
    /// What the guitars and keys do behind it all.
    private func comp(_ how: String, _ k: Int, _ t: Double, _ c: [Int], _ s16: Double, _ big: Bool, _ bar: Int) {
        func G(_ n: Int, _ d: Double, _ v: Double, _ cut: Double) { osc(.saw, hz(n), t, d, v, 0.004, .amp, cut: cut) }
        func on(_ p: String) -> Bool { Array(p)[k] == "x" }
        let over = [c[1] + 12, c[2] + 12, c[0] + 12]
        switch how {
        case "chug": if k % 2 == 0 { for n in [c[0], c[2], c[3]] { G(n, big ? s16 * 2.2 : s16 * 1.1, big ? 0.1 : 0.09, big ? 3400 : 1500) } }
        case "ring": if k == 0 || k == 10 { for n in [c[0], c[2], c[3], c[1] + 12] { G(n, s16 * (k > 0 ? 5.5 : 9.5), 0.12, 3600) } }
        case "angular": if on("x..x..x.x.x..x..") { G([c[3], c[2], c[1] + 12, c[2]][(k * 5) % 4], s16 * 1.4, 0.18, 2600); if big { G(c[0], s16 * 1.4, 0.14, 2000) } }
        case "jangle": if k % 2 == 0 || big { let n = [c[0] + 12, c[2] + 12, c[1] + 24, c[3] + 12, c[2] + 12, c[1] + 12][(k * 5 + (big ? 1 : 0)) % 6]; osc(.tri, hz(n), t, 0.55, 0.085, 0.003); osc(.square, hz(n) * 1.004, t, 0.3, 0.022, 0.003, .echo, cut: 4200) }
        case "strum": if on("x...x.x..xx.x.x.") { for (i, n) in c.enumerated() { osc(.tri, hz(n + (i % 2) * 12), t + Double(i) * 0.009, 0.5, 0.085, 0.004); if big && (song.dirt ?? 0) > 0 { G(n, 0.4, 0.055, 2400) } } }
        case "chop": if k % 4 == 2 { for n in over { osc(.saw, hz(n), t, 0.13, 0.08, 0.004, cut: 4200) } }
        case "offbeat": if k % 4 == 2 { for n in over { osc(.tri, hz(n), t, 0.11, 0.1, 0.004); osc(.square, hz(n), t, 0.07, 0.02, 0.003, cut: 2600) } }
        case "pad": if k == 0 { for n in over { held([(.saw, 0.997, 0.5), (.saw, 1.003, 0.5)], n, t, s16 * 15.5, 0.035, 0.3, 1500) } }
        case "keys": if k % 4 == 0 { for n in [c[0] + 12, c[1] + 12, c[2] + 12] { piano(n, t, s16 * 5, big ? 0.095 : 0.075) }; if k % 8 == 0 { piano(c[0] - 12, t, s16 * 8, 0.11) } }
        case "bubble": let n = [c[0], c[2], c[3], c[1] + 12, c[2], c[3], c[2] + 12, c[3]][(k * 3) % 8] + 12, open: Double = 1800 + 1200 * sin((Double(bar) + Double(k) / 16) * 1.6); osc(.square, hz(n), t, 0.09, k % 4 == 0 ? 0.044 : 0.032, 0.003, k % 3 == 0 ? .echo : .out, cut: open)
        case "sparkle": if k % 2 == 0 { osc(.sine, hz([c[0], c[1], c[2], c[3], c[2], c[1]][(k / 2 + (big ? 2 : 0)) % 6] + 24), t, 0.32, 0.05, 0.003, .echo) }; if k % 8 == 4 { for n in c { osc(.tri, hz(n + 12), t, 0.2, 0.045, 0.006) } }
        case "stab": if on("..x..x....x..x..") { for n in over { osc(.square, hz(n), t, 0.085, 0.045, 0.003, cut: 3400) } }
        default: break
        }
    }
    /// "Ooh", "aah" and so on: a buzz shaped by a mouth, with a wobble on the long notes.
    private func sing(_ t: Double, _ n: Int, _ d: Double, _ loud: Bool) {
        let R = Players.rate, first = Int(t * R), total = Int(d * R), vw = Players.vowels[dice.int(0, 4)], k = high ? 1.14 : 1, f = hz(n), a = loud ? 0.34 : 0.27, rise = min(0.045, d * 0.35), scoop = min(0.06, d * 0.4), wob = d > 0.45 ? 0.011 : 0; guard first < count, total > 8 else { return }
        var buzz = Wave(shape: .saw), hum = Wave(shape: .tri), one = Filter(), two = Filter(); one.set(vw.0 * k, 4.5); two.set(vw.1 * k, 7); var step = Float(f / R)
        for i in 0..<min(total, count - first) {
            let s = Double(i) / R; if i & 15 == 0 { let slide = s < scoop ? 0.955 * pow(1 / 0.955, s / scoop) : 1, shake = 1 + wob * min(1, s / min(d, 0.5)) * sin(2 * Double.pi * 5.4 * s); step = Float(f * slide * shake / R) }
            let v = s < rise ? a * pow(0.001, 1 - s / rise) : s < d * 0.72 ? a * 0.85 : a * 0.85 * pow(0.0003, (s - d * 0.72) / (d * 0.28)), b = buzz.next(step), h = hum.next(step), y: Float = (one.band(b) + two.band(b) * 0.55 + h * 0.4) * Float(v); out[first + i] += y; echo[first + i] += y
        }
    }
}
