import Foundation

/// The projector wall: dots to slap and ghostlets to catch, a score and a clock. It only knows where hands are; the climbing goes on as it would anywhere.
/// Everything is flat shapes in the wall's own space the way the phone draws it, painted one over another in order.
public final class Arcade {
    public struct Sheet { public var p: [F3] = [], c: [SIMD4<Float>] = [], i: [UInt32] = [] }
    private struct Dot { var u: Double, s: Double, r: Double, c: Int, age = 0.0, vu = 0.0, vs = 0.0 }
    private struct Pop { var u: Double, s: Double, c: Int, age = 0.0 }
    private let f: WallFrame, W: Double, L: Double, spots: [(Double, Double)]; private var dots: [Dot] = [], pops: [Pop] = [], time = 0.0, left = 45.0, wait = 0.0, dice: Dice
    public private(set) var score = 0, best = 40, ghosts = false, version = 0
    /// Slapped since anybody last asked.
    public var hits = 0
    static let neon: [F3] = [F3(0.05, 0.95, 0.75), F3(1, 0.13, 0.42), F3(1, 0.62, 0.04), F3(0.28, 0.36, 1), F3(0.62, 0.95, 0.08), F3(0.8, 0.2, 1)]

    public init(_ w: PlacedWall) {
        f = w.frame; W = f.shape.width; L = f.shape.length; dice = Dice(w.id &* 31 &+ 7); spots = w.routes.flatMap { r in r.holds.filter { !$0.foot && !$0.isVolume && $0.s > 1.1 && $0.s < w.frame.shape.length - 0.75 }.map { ($0.u, $0.s) } }
        for _ in 0..<6 { spawn() }; for i in dots.indices { dots[i].age = 0.4 + Double(i) * 0.9 }
    }
    private func spawn() {
        // never one on top of another
        for _ in 0..<8 {
            let at = ghosts || spots.isEmpty ? (dice.range(0.4, W - 0.4), dice.range(1.1, L - 0.9)) : dice.pick(spots), r = dice.range(0.17, 0.25); if dots.contains(where: { hypot($0.u - at.0, $0.s - at.1) < $0.r + r + 0.14 }) { continue }
            dots.append(Dot(u: clamp(at.0, 0.3, W - 0.3), s: at.1, r: r, c: dice.int(0, Arcade.neon.count - 1), vu: ghosts ? dice.range(-0.35, 0.35) : 0, vs: ghosts ? dice.range(-0.12, 0.12) : 0)); return
        }
    }
    /// `hands`: along the wall and up it, one for every hand near the panel.
    public func step(_ dt: Double, _ hands: [(u: Double, s: Double)]) {
        time += dt; left -= dt; if left < 0 { best = max(best, score); score = 0; left = 45; ghosts.toggle(); dots = [] }
        for i in dots.indices { dots[i].age += dt; dots[i].u += dots[i].vu * dt; dots[i].s += dots[i].vs * dt; if dots[i].u < 0.3 || dots[i].u > W - 0.3 { dots[i].vu *= -1; dots[i].u = clamp(dots[i].u, 0.3, W - 0.3) }; if dots[i].s < 0.8 || dots[i].s > L - 0.85 { dots[i].vs *= -1 } }
        for i in pops.indices { pops[i].age += dt }; pops.removeAll { $0.age > 0.7 }
        dots.removeAll { d in if d.age < 0.15 { return false }; if hands.contains(where: { hypot($0.u - d.u, $0.s - d.s) < d.r + 0.13 }) { pops.append(Pop(u: d.u, s: d.s, c: d.c)); score += 5; hits += 1; return true }; return d.age > 9 }
        var tries = 0; while dots.count < 5 + hands.count && tries < 12 { spawn(); tries += 1 }
        wait -= dt; if wait <= 0 { wait = 1 / 30; version += 1 }
    }

    // ---------------------------------------------------------------- drawing
    private func at(_ u: Double, _ s: Double, _ lift: Double = 0) -> F3 { let q = f.shape.point(clamp(u, 0, W), clamp(s, 0, L)); return F3(Float(W - u), Float(q.y), Float(-(f.base + q.z + 0.012 + lift))) }
    private func fan(_ o: inout Sheet, _ mid: (Double, Double), _ rim: [(Double, Double)], _ c: F3, _ a: Double, edge: Double? = nil) {
        let k = UInt32(o.p.count); o.p.append(at(mid.0, mid.1)); o.c.append(SIMD4(c, Float(a))); for q in rim { o.p.append(at(q.0, q.1)); o.c.append(SIMD4(c, Float(edge ?? a))) }; let n = UInt32(rim.count); for j in 0..<n { o.i += [k, k + 1 + j, k + 1 + (j + 1) % n] }
    }
    private func ring(_ o: inout Sheet, _ u: Double, _ s: Double, _ r0: Double, _ r1: Double, _ c: F3, _ a0: Double, _ a1: Double, from: Double = 0, share: Double = 1) {
        let n = max(2, Int(30 * share)), k = UInt32(o.p.count); for j in 0...n { let t = .pi / 2 - from - Double(j) / Double(n) * share * 2 * .pi, x = cos(t), y = sin(t); o.p += [at(u + x * r0, s + y * r0), at(u + x * r1, s + y * r1)]; o.c += [SIMD4(c, Float(a0)), SIMD4(c, Float(a1))]; if j < n { let q = k + UInt32(j * 2); o.i += [q, q + 1, q + 3, q, q + 3, q + 2] } }
    }
    private func box(_ o: inout Sheet, _ u0: Double, _ s0: Double, _ u1: Double, _ s1: Double, _ c: F3, _ a: Double) { let k = UInt32(o.p.count); o.p += [at(u0, s0), at(u1, s0), at(u1, s1), at(u0, s1)]; o.c += [SIMD4<Float>](repeating: SIMD4(c, Float(a)), count: 4); o.i += [k, k + 1, k + 2, k, k + 2, k + 3] }
    /// Five dots wide, seven high, top row first.
    private static let font: [Character: [UInt8]] = [
        "0": [14, 17, 19, 21, 25, 17, 14], "1": [4, 12, 4, 4, 4, 4, 14], "2": [14, 17, 1, 2, 4, 8, 31], "3": [31, 2, 4, 2, 1, 17, 14], "4": [2, 6, 10, 18, 31, 2, 2], "5": [31, 16, 30, 1, 1, 17, 14], "6": [6, 8, 16, 30, 17, 17, 14], "7": [31, 1, 2, 4, 8, 8, 8], "8": [14, 17, 17, 14, 17, 17, 14], "9": [14, 17, 17, 15, 1, 2, 12],
        "A": [14, 17, 17, 31, 17, 17, 17], "B": [30, 17, 17, 30, 17, 17, 30], "C": [14, 17, 16, 16, 16, 17, 14], "D": [28, 18, 17, 17, 17, 18, 28], "E": [31, 16, 16, 30, 16, 16, 31], "G": [14, 17, 16, 23, 17, 17, 15], "H": [17, 17, 17, 31, 17, 17, 17], "L": [16, 16, 16, 16, 16, 16, 31], "O": [14, 17, 17, 17, 17, 17, 14], "R": [30, 17, 17, 30, 20, 18, 17], "S": [15, 16, 16, 14, 1, 1, 30], "T": [31, 4, 4, 4, 4, 4, 4]]
    /// `side`: 0 starts at u, 1 ends there, 0.5 has it in the middle. A climber reads it left to right as u goes up.
    private func text(_ o: inout Sheet, _ t: String, _ u: Double, _ top: Double, _ size: Double, _ side: Double, _ c: F3, _ a: Double) {
        let q = size / 7, wide = Double(t.count * 6 - 1) * q; var x = u - wide * side
        for ch in t { if let g = Arcade.font[ch] { for (row, bits) in g.enumerated() { var b = 0; while b < 5 { if bits >> UInt8(4 - b) & 1 == 0 { b += 1; continue }; var e = b; while e < 5 && bits >> UInt8(4 - e) & 1 == 1 { e += 1 }; box(&o, x + Double(b) * q, top - Double(row + 1) * q + q * 0.1, x + Double(e) * q - q * 0.1, top - Double(row) * q, c, a); b = e } } }; x += 6 * q }
    }
    /// What the projector is throwing at the wall this instant, with the dusty beam it comes down.
    public func sheet() -> Sheet {
        var o = Sheet(); let deep = F3(0.012, 0.016, 0.085), plum = F3(0.03, 0.008, 0.075), low = 0.42
        // the lit part of the panel, darker towards the floor
        do { let n = 12; for j in 0...n { let s = mix(low, L, Double(j) / Double(n)), t = Float(Double(j) / Double(n)); o.p += [at(0, s), at(W, s)]; let c = plum + (deep - plum) * t; o.c += [SIMD4(c, j == 0 ? 0.0 : 0.86), SIMD4(c, j == 0 ? 0.0 : 0.86)]; if j < n { let k = UInt32(j * 2); o.i += [k, k + 1, k + 3, k, k + 3, k + 2] } } }
        let line = F3(0.09, 0.14, 0.9); var u = (W / 2).truncatingRemainder(dividingBy: 0.5); while u < W { box(&o, u - 0.004, low + 0.25, u + 0.004, L, line, 0.42); u += 0.5 }; var s = low + 0.25 + (time * 0.11).truncatingRemainder(dividingBy: 0.5); while s < L { box(&o, 0, s - 0.004, W, s + 0.004, line, 0.42 * smooth((s - low) / 0.8)); s += 0.5 }
        for d in dots {
            let pop = min(1, d.age * 4), r = d.r * pop * (1 + 0.07 * sin(time * 6 + d.u * 5)), y = d.s + sin(time * 2 + d.u * 3) * 0.025, c = Arcade.neon[d.c], white = F3(1, 1, 1)
            fan(&o, (d.u, y), (0..<24).map { let t = Double($0) / 24 * 2 * .pi; return (d.u + cos(t) * r * 2.1, y + sin(t) * r * 2.1) }, c, 0.5, edge: 0)
            if ghosts {
                // a round little wisp with a tail that trails off behind it, stubby arms up, pleased with itself
                let sway = sin(time * 3 + d.u * 4) * 0.35 - clamp(d.vu * 1.6, -0.6, 0.6), rim: [(Double, Double)] = (0..<34).map { k in let t = Double(k) / 34 * 2 * .pi, x = sin(t), z = cos(t), low = max(0, -z), pull = pow(low, 2.2); return (d.u + x * r * (1 - 0.62 * pull) + sway * r * pull * 1.1, y + r * 0.1 + z * r * (1 + 0.75 * pull)) }
                for e in [-1.0, 1.0] { let lift = 0.35 + 0.2 * sin(time * 6 + e), ax = d.u + e * r * 1.02, ay = y + r * lift; fan(&o, (ax, ay), (0..<12).map { let t = Double($0) / 12 * 2 * .pi; return (ax + cos(t) * r * 0.26, ay + sin(t) * r * 0.2) }, c, 0.95) }
                fan(&o, (d.u, y), rim, c, 0.95); let dark = F3(0.01, 0.01, 0.06), aim = clamp(d.vu * 0.5, -1, 1) * r * 0.3
                for e in [-1.0, 1.0] { let ex = d.u + e * r * 0.33 + aim, ey = y + r * 0.3, blink = (time + d.s * 3).truncatingRemainder(dividingBy: 3) < 0.12 ? 0.15 : 1.0; fan(&o, (ex, ey), (0..<12).map { let t = Double($0) / 12 * 2 * .pi; return (ex + cos(t) * r * 0.12, ey + sin(t) * r * 0.17 * blink) }, dark, 1); box(&o, ex + r * 0.01, ey + r * 0.04, ex + r * 0.07, ey + r * 0.1 * blink, white, blink); let bx = d.u + e * r * 0.56 + aim, by = y + r * 0.08; fan(&o, (bx, by), (0..<10).map { let t = Double($0) / 10 * 2 * .pi; return (bx + cos(t) * r * 0.13, by + sin(t) * r * 0.08) }, white, 0.4) }
                let mx = d.u + aim, my = y + r * 0.08; fan(&o, (mx, my), (0...10).map { let t = .pi + Double($0) / 10 * .pi; return (mx + cos(t) * r * 0.2, my + sin(t) * r * 0.24) }, dark, 1)
            } else {
                fan(&o, (d.u, y), (0..<24).map { let t = Double($0) / 24 * 2 * .pi; return (d.u + cos(t) * r * 0.86, y + sin(t) * r * 0.86) }, c, 0.25, edge: 0.55); ring(&o, d.u, y, r * 0.86, r, c * 0.5 + white * 0.5, 1, 1)
                // the time left on it runs down round the outside
                ring(&o, d.u, y, r + 0.035, r + 0.055, white, 0.85, 0.85, share: max(0.02, 1 - d.age / 9))
            }
        }
        for p in pops { let k = p.age / 0.7, c = Arcade.neon[p.c]; ring(&o, p.u, p.s, 0.1 + 0.5 * smooth(k), 0.14 + 0.52 * smooth(k), c, 0, 1 - k); for j in 0..<10 { let t = Double(j) / 10 * 2 * .pi + p.u, r = 0.15 + smooth(k) * 0.55, z = 0.045 * (1 - k) + 0.012, x = p.u + cos(t) * r, y = p.s + sin(t) * r; box(&o, x - z, y - z, x + z, y + z, c, 1 - k) }; text(&o, "5", p.u, p.s + 0.12 + k * 0.3, 0.2, 0.5, F3(1, 1, 1), 1 - k) }
        let ink = F3(1, 1, 1), top = L - 0.16; text(&o, String(repeating: "0", count: max(0, 3 - "\(score)".count)) + "\(score)", 0.2, top, 0.3, 0, ink, 0.95); text(&o, "\(Int(max(0, left).rounded(.up)))", W - 0.2, top, 0.3, 1, left < 10 && left.truncatingRemainder(dividingBy: 1) > 0.5 ? Arcade.neon[1] : ink, 0.95)
        text(&o, ghosts ? "GHOSTLETS" : "DOT DASH", W / 2, top, 0.17, 0.5, Arcade.neon[ghosts ? 5 : 0], 0.95); text(&o, "BEST \(max(best, score))", W / 2, top - 0.25, 0.12, 0.5, ink, 0.7)
        // dust in the beam
        let k = UInt32(o.p.count); o.p.append(F3(Float(W / 2), Float(L + 0.02), Float(-(f.base + 2.02)))); o.c.append(SIMD4(0.35, 0.6, 1, 0.1)); for (x, y) in [(0.0, L), (W, L), (W, 0.6), (0.0, 0.6)] { o.p.append(at(x, y, 0.03)); o.c.append(SIMD4(0.35, 0.6, 1, 0)) }; for j in 0..<4 { o.i += [k, k + 1 + UInt32(j), k + 1 + UInt32((j + 1) % 4)] }
        return o
    }
}
