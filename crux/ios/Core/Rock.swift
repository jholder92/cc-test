import Foundation

/// Walls that aren't climbed on bolted-on holds: rock split by cracks you jam your hands into, and a frozen face you swing axes at.
/// The shapes here are shared by the setter, the climber and the picture, so a hand always lands in the crack that's drawn.
public enum Rock {
    /// How far the carved face stands in front of the dark board behind it.
    public static let slab = 0.24
    static func special(_ d: WallDef) -> Bool { d.style == "crack" || d.style == "ice" }
    private static func hash(_ i: Int, _ j: Int) -> Double { var h = UInt64(bitPattern: Int64(i &* 374761393 &+ j &* 668265263)); h = (h ^ (h >> 13)) &* 1274126177; h ^= h >> 16; return Double(h & 0xffffff) / Double(0xffffff) }
    static func noise(_ x: Double, _ y: Double) -> Double {
        let i = Int(x.rounded(.down)), j = Int(y.rounded(.down)), a = smooth(x - Double(i)), b = smooth(y - Double(j)), low = mix(hash(i, j), hash(i + 1, j), a), high = mix(hash(i, j + 1), hash(i + 1, j + 1), a); return mix(low, high, b)
    }
    /// Middle and half width of the crack up a lane. It wanders, and goes from finger width to fist width.
    static func crack(_ centre: Double, _ s: Double) -> (u: Double, half: Double) {
        let k = Double(Int((centre * 10).rounded()) % 97) * 7.3; func n(_ y: Double, _ o: Double) -> Double { noise(k + o, y) * 2 - 1 }
        return (centre + 0.17 * n(s / 1.15, 0) + 0.025 * n(s / 0.21, 7), 0.035 + 0.021 * n(s / 0.8, 13) + 0.006 * n(s / 0.17, 3))
    }
    /// How far the ice stands out from its frame: frozen curtains, bulges and a thick foot.
    static func ice(_ u: Double, _ s: Double) -> Double {
        let curtain = 1 - abs(2 * noise(u * 1.35 + noise(u, s * 0.4) * 0.5, s * 0.16) - 1), drip = 1 - abs(2 * noise(u * 4.2 + 9, s * 0.42 + 4) - 1), lump = noise(u * 2.2 + 31, s * 1.5 + 17)
        return 0.015 + 0.15 * curtain * curtain + 0.05 * drip * drip + 0.05 * lump + 0.16 * smooth(1 - s / 0.7)
    }
    /// Hand over hand up a crack, or axe over axe up the ice.
    static func line(_ def: WallDef, _ shape: WallShape, _ left: Double, _ right: Double, _ grade: Double, _ dice: inout Dice) -> (holds: [Hold], moves: [Move], start: [Int]) {
        let c = (left + right) / 2, g = clamp(grade / 14, 0, 1), ice = def.style == "ice", top = shape.length - (ice ? 0.45 : 0.4); var holds: [Hold] = [], moves: [Move] = [], d = dice
        func put(_ side: Double, _ s: Double, _ foot: Bool) -> Int { let u = ice ? c + side * (foot ? 0.2 : 0.25) + d.range(-0.09, 0.09) + 0.16 * sin(s * 0.9 + c * 3) : crack(c, s).u; holds.append(Hold(u: u, s: s, shape: .edge, size: 0.3, rot: 0, foot: foot)); return holds.count - 1 }
        let up = (ice ? 0.52 : 0.4) + g * 0.12, mat = def.discipline == "autobelay" ? 0.03 : 0.34; var hs = [mat + (ice ? 1.6 : 1.16), mat + (ice ? 1.76 : 1.4)], fs = [mat + 0.22, mat + 0.4]
        let start = [put(-1, hs[0], false), put(1, hs[1], false), put(-1, fs[0], true), put(1, fs[1], true)]; holds[0].start = true; holds[1].start = true
        // an axe reaches half a metre past the hand that swings it
        let past = ice ? 0.5 : 0.0; var hand = 0, guardrail = 0
        while guardrail < 60 && min(hs[0], hs[1]) < top - 0.02 {
            guardrail += 1; let s = min(top - (hand == 1 ? 0 : 0.02), hs[1 - hand] + up * d.range(0.55, 0.95))
            // feet first: neither leg is ever left stretching for its place
            let now: Double = (hs[0] + hs[1]) / 2 - past, then: Double = (s + hs[1 - hand]) / 2 - past, low: Double = max(s - past - 1.34, then - 1.2)
            for f in fs[0] <= fs[1] ? [0, 1] : [1, 0] where fs[f] <= low { let least: Double = ice ? 0 : fs[1 - f] + 0.17, near: Double = then - 0.98 + d.range(-0.05, 0.05), at: Double = max(least, min(now - 0.62, near)), q = put(f == 1 ? 1 : -1, at, true); fs[f] = holds[q].s; moves.append(Move(limb: 2 + f, hold: q)) }
            let h = put(hand == 1 ? 1 : -1, s, false); hs[hand] = s; if s > top - 0.05 { holds[h].top = true }; moves.append(Move(limb: hand, hold: h, crux: d.chance(0.1))); hand = 1 - hand
        }
        dice = d; return (holds, moves, start)
    }

    // ---------------------------------------------------------------- the rock itself
    /// Smooth normals for a sheet of points in rows of `n`, `rows` of them, starting at `from`. The first way is across, the second up, and they face out.
    static func shade(_ o: inout Shape, from: Int, _ n: Int, _ rows: Int) {
        for j in 0..<rows { for i in 0..<n { let k = from + j * n + i, a = o.p[i > 0 ? k - 1 : k], b = o.p[i < n - 1 ? k + 1 : k], c = o.p[j > 0 ? k - n : k], d = o.p[j < rows - 1 ? k + n : k], e = d - c, f = b - a
            let x: Float = f.y * e.z - f.z * e.y, y: Float = f.z * e.x - f.x * e.z, z: Float = f.x * e.y - f.y * e.x, l = (x * x + y * y + z * z).squareRoot(); o.n[k] = l > 1e-9 ? F3(x / l, y / l, z / l) : F3(0, 0, -1) } }
    }
    static func weave(_ o: inout Shape, from: Int, _ n: Int, _ rows: Int) { for j in 0..<rows - 1 { for i in 0..<n - 1 { let a = UInt32(from + j * n + i), b = a + UInt32(n); o.i += [a, a + 1, b, a + 1, b + 1, b] } } }
    /// One block of rock between each pair of cracks, a little proud or shy of its neighbour, with the lips worn round where hands go in.
    /// In the wall's own space the way the phone draws it, like the holds.
    public static func face(_ def: WallDef, _ width: Int, fine: Bool = true) -> Shape {
        let shape = WallShape(def, width: Double(width)), W = Double(width), L = shape.length, base = WallFrame(def, x: 0, z: 0, rot: 0, width: width).base, strips = max(1, Int((W / def.laneWidth).rounded(.down))), lane = W / Double(strips), cs = (0..<strips).map { (Double($0) + 0.5) * lane }; var o = Shape(), d = Dice(width * 17 + 5)
        let step = fine ? 0.055 : 0.16, rows = Int((L / step).rounded()), lips: [(z: Double, du: Double, ao: Double)] = fine ? [(-slab, 0, 0.05), (-0.12, 0.002, 0.13), (-0.045, 0.006, 0.34), (-0.014, 0.018, 0.66), (0, 0.042, 0.9)] : [(-slab, 0, 0.05), (-0.03, 0.01, 0.4), (0, 0.042, 0.9)], m = lips.count
        func add(_ u: Double, _ s: Double, _ z: Double, _ c: F3) { let q = shape.point(u, s), n = shape.outward(u, s), a = q + n * z; o.p.append(F3(Float(W - a.x), Float(a.y), Float(-(base + a.z)))); o.n.append(F3(0, 0, -1)); o.c.append(c); o.t += [Float(-u / 1.3), Float(-s / 1.3)] }
        func height(_ u: Double, _ s: Double, _ b: Double) -> Double {
            let swell: Double = 0.085 * sin(u * 2.3 + s * 0.7 + b) * sin(s * 1.1 + 2), roll: Double = 0.03 * sin(s * 3.1 + 1.3 * sin(u * 1.7)), big = swell + roll, tilt: Double = 0.35 * sin(u * 1.3 + b), lay: Double = s * 2.1 + tilt + noise(u * 1.1, s * 0.7 + b * 9) * 0.8, k = lay - lay.rounded(.down)
            // beds of rock, each worn back under the one above
            let bed: Double = 0.03 * smooth(k * 5) * (1 - k), lumps: Double = 0.034 * (noise(u * 5 + 3, s * 5 + b) - 0.5), grit: Double = 0.014 * (noise(u * 14, s * 14 + 7) - 0.5); return big + bed + lumps + grit
        }
        for b in 0...strips {
            let off = b > 0 ? d.range(-0.02, 0.03) : 0, tone = d.range(0.92, 1.05), left = b > 0 ? cs[b - 1] : 0.0, right = b < strips ? cs[b] : W, cols = max(4, Int(((right - left) / step).rounded())), n = cols + 1 + 2 * (m - 1), from = o.p.count
            for j in 0...rows + 1 { let top = j > rows, s = min(L, Double(j) * step), l = b > 0 ? crack(cs[b - 1], s) : nil, r = b < strips ? crack(cs[b], s) : nil, a = l.map { $0.u + $0.half } ?? 0, z = r.map { $0.u - $0.half } ?? W, inset = lips[m - 1].du
                for i in 0..<n {
                    let near = min(i, n - 1 - i), lip = near < m ? lips[near] : nil, t = clamp(Double(i - (m - 1)) / Double(cols), 0, 1), u = near < m - 1 ? (i < m ? a + lip!.du : z - lip!.du) : a + inset + (z - a - 2 * inset) * t, edge = smooth(min(u - a, z - u) / 0.3), cap = smooth((L - s) / 0.25)
                    let h = near < m - 1 ? lip!.z + (lip!.z > -0.1 ? off : 0) : off + height(u, s, Double(b)) * edge * cap, ao = lip.map(\.ao) ?? clamp(0.95 + h * 1.6, 0.72, 1.06)
                    let st: Double = s * 2.6 + 0.5 * sin(u * 1.4 + Double(b)) + 0.5 * noise(u * 2, s * 3), wide: Double = 0.09 * sin(st), thin: Double = 0.05 * sin(st * 3.7 + 1), speck: Double = 0.12 * (noise(u * 9, s * 9) - 0.5), band = 0.93 + wide + thin + speck, q = tone * ao * band
                    // rubbed white with chalk where hands go in
                    let by: Double = min(l == nil ? 9 : u - a, r == nil ? 9 : z - u), close: Double = exp(-pow(max(0, by) / 0.075, 2)), patch: Double = smooth((noise(u * 3 + 40, s * 2.4) - 0.34) * 4), white: Double = near < 2 ? 0 : 0.5 * close * patch * smooth((s - 0.9) / 0.4), rust = noise(u * 0.9 + 60, s * 0.5)
                    let red: Double = q * mix(0.62, 0.7, rust), green: Double = q * mix(0.45, 0.4, rust), blue: Double = q * mix(0.3, 0.215, rust), rock = F3(Float(red), Float(green), Float(blue)), chalk = F3(0.78, 0.76, 0.72); add(u, s, top ? -slab : h, top ? rock * 0.5 : rock + (chalk - rock) * Float(white))
                } }
            shade(&o, from: from, n, rows + 2); weave(&o, from: from, n, rows + 2)
        }
        // the dark behind the cracks, and the board it's all fixed to
        for (z, c, us) in [(-slab + 0.004, F3(0.012, 0.01, 0.008), [0, W]), (-slab - 0.004, F3(0.3, 0.2, 0.11), [W, 0])] { let from = o.p.count; for s in [0, L] { for u in us { add(u, s, z, c) } }; weave(&o, from: from, 2, 2); shade(&o, from: from, 2, 2) }
        return o
    }
    /// A frozen waterfall: milky curtains and bulges, deep blue where it's hollow, icicles off its lip. A little of it hangs off the ceiling as well.
    public static func frozen(_ def: WallDef, _ width: Int, fine: Bool = true) -> Shape {
        let shape = WallShape(def, width: Double(width)), W = Double(width), L = shape.length, base = WallFrame(def, x: 0, z: 0, rot: 0, width: width).base, step = fine ? 0.055 : 0.17, side = Rock.side + 0.005, n = Int(((W - 2 * side) / step).rounded()) + 1, rows = Int((L / (step * 1.15)).rounded()) + 1; var o = Shape(), d = Dice(width * 31 + 3)
        func place(_ u: Double, _ s: Double, _ z: Double) -> F3 { let q = shape.point(u, s), k = shape.outward(u, s), a = q + k * z; return F3(Float(W - a.x), Float(a.y), Float(-(base + a.z))) }
        for j in 0..<rows { for i in 0..<n {
            let u = side + (W - 2 * side) * Double(i) / Double(n - 1), s = L * Double(j) / Double(rows - 1), b = ice(u, s), round = (ice(u + 0.09, s) + ice(u - 0.09, s) + ice(u, s + 0.12) + ice(u, s - 0.12)) / 4, hollow = clamp((round - b) * 26, 0, 1)
            let swirl: Double = 0.3 * sin(u * 2.7 + sin(s * 0.8) * 1.4), milk: Double = clamp((b - 0.085) * 7 + swirl + 0.5 * (noise(u * 6, s * 1.3) - 0.5), 0, 1), k: Double = (0.7 + 0.3 * milk) * (1 - 0.5 * hollow)
            o.p.append(place(u, s, b)); o.n.append(F3(0, 0, -1)); o.c.append(F3(Float((0.13 + 0.6 * milk) * k), Float((0.42 + 0.42 * milk) * k), Float((0.62 + 0.29 * milk) * k))); o.t += [Float(-u / 1.1), Float(-s / 1.1)]
        } }
        shade(&o, from: 0, n, rows); weave(&o, from: 0, n, rows)
        func spike(_ at: F3, _ h: Double, _ w: Double) {
            let m = fine ? 7 : 4, prof: [(r: Double, y: Double)] = fine ? [(1.1, 0.04), (1, 0), (0.62, -0.4), (0.4, -0.68), (0.17, -0.92), (0.01, -1)] : [(1.1, 0.04), (0.55, -0.45), (0.01, -1)], from = UInt32(o.p.count), lean = d.range(-0.05, 0.05)
            for (r, y) in prof { for k in 0...m { let a = Double(k) / Double(m) * 2 * .pi, x = cos(a), z = sin(a); o.p.append(at + F3(Float(x * r * w - lean * y * h), Float(y * h), Float(z * r * w))); o.n.append(F3(Float(x * 0.97), -0.24, Float(z * 0.97))); let t = Float(0.62 + 0.3 * -y); o.c.append(F3(t * 0.7, t * 0.92, t)); o.t += [Float(Double(k) / 7), Float(y * h)] } }
            for j in 0..<prof.count - 1 { for k in 0..<m { let a = from + UInt32(j * (m + 1) + k), b = a + UInt32(m + 1); o.i += [a, a + 1, b, a + 1, b + 1, b] } }
        }
        for _ in 0..<Int(W * (fine ? 12 : 5)) { let u = d.range(side + 0.06, W - side - 0.06), h = d.range(0.12, 0.42) + (d.chance(0.25) ? 0.4 : 0); spike(place(u, L - 0.05, max(0.02, ice(u, L - 0.05) - 0.01)), h, d.range(0.018, 0.032) + h * 0.03) }
        return o
    }
    public static let strips = 8
    /// Where each strip of the curtain in the doorway hangs from, in the wall's own space on the phone.
    public static func strip(_ k: Int, _ f: WallFrame) -> F3 { F3(Float(f.shape.width - door.from - door.width * (Double(k) + 0.5) / Double(strips)), Float(door.height - 0.05), Float(-(f.depth - 0.07 + (k & 1 == 0 ? 0.006 : -0.006)))) }
    /// How far the freezer's panels come in from each side.
    static let side = 0.14
    /// From the middle of the grip to the point of an axe's pick: up, and in towards the ice. The point goes in this far.
    static let axe = (up: 0.394, out: 0.192, bite: 0.03)
    /// Where the doorway into the freezer is: how far along, and how wide.
    public static let door = (from: 0.14, width: 1.12, height: 2.25)
}

/// Heavy clear strips in a doorway, pushed aside by whoever walks through and swinging back after them.
public final class Curtain {
    public private(set) var angle = [Double](repeating: 0, count: Rock.strips); private var speed = [Double](repeating: 0, count: Rock.strips), f: WallFrame
    public init(_ f: WallFrame) { self.f = f }
    /// Says whether anything moved. `who`: where everybody's feet are.
    public func step(_ dt: Double, _ who: [V3]) -> Bool {
        var near: [(u: Double, z: Double)] = []; let line: Double = f.depth - f.base - 0.07, wide: Double = Rock.door.width / Double(Rock.strips)
        for p in who { let q = f.inside(p), z: Double = q.z - line; if abs(z) < 0.7, q.x > -0.3, q.x < 1.7 { near.append((q.x, z)) } }; var moved = !near.isEmpty
        for k in 0..<Rock.strips { let u: Double = Rock.door.from + wide * (Double(k) + 0.5); var a = angle[k], v = speed[k]; v += (-a * 30 - v * 2.6) * dt; a += v * dt
            for q in near where abs(q.u - u) < 0.3 { // it lies against them on whichever side it's already been pushed
                let side = abs(a) > 0.12 ? (a > 0 ? 1.0 : -1.0) : q.z < 0 ? 1 : -1, to = q.z + side * 0.24 * (1 - pow(abs(q.u - u) / 0.32, 2)); if to * side > 0 && abs(q.z) < 0.62 { let need = atan(to / 1.15); if (need - a) * side > 0 { v = clamp((need - a) / max(dt, 0.004), -5, 5); a += clamp(need - a, -5 * dt, 5 * dt) } } }
            if abs(a) > 0.002 || abs(v) > 0.01 { moved = true } else { a = 0; v = 0 }; angle[k] = clamp(a, -1.1, 1.1); speed[k] = v }
        return moved
    }
}
