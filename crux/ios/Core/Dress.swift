import Foundation

/// What somebody has on today besides their own clothes.
public struct Costume: Hashable {
    public var top: String? = nil, bottom: String? = nil, strips = false, whole = false, bare = false, hat: String? = nil, tash: String? = nil
    public init() {}
    /// Their clothes are a different colour, so they need a body of their own.
    public var dyed: Costume { var c = Costume(); c.top = top; c.bottom = bottom; c.strips = strips; c.whole = whole; c.bare = bare; return c }
    public var plain: Bool { top == nil && bottom == nil }
    /// What the shoe people wear.
    public static let suit: Costume = { var c = Costume(); c.top = "#f2c21c"; c.bottom = "#f2c21c"; c.whole = true; c.hat = "wear~hood"; return c }()
    /// Big Lizard Recovery: teal overalls and an orange cap.
    public static let recovery: Costume = { var c = Costume(); c.top = "#1f8f8a"; c.bottom = "#1b5d62"; c.whole = true; c.bare = true; c.hat = "wear~cap"; return c }()
    static let neon = ["#e8f03c", "#ff5fa8", "#35e0c8", "#ff8a2a", "#7cf04a"]
}

public extension Sim {
    /// Dressed for the day: neon, a moustache, a bobble hat, or hi-vis for the children on a school trip.
    func costume(_ a: Agent) -> Costume {
        var c = Costume(); if a.swim { return c }; if let o = a.outfit { return o }; if a.part != nil { if a.part == "suit" { c = .suit } else if a.part == "recovery" { c = .recovery }; return c }; let n = abs(a.person ?? a.id &* 7 &+ 3), p = person(a.person); if let i = a.person, pupils.contains(i) { c.top = "#d9ef2e"; c.strips = true }
        switch gym.theme {
        // friends come in their own jackets, whatever day it is; everybody else has one outfit for each body, so there are never many to keep
        case .neon: if p?.friend != true, !c.strips, a.worker == nil { let q = Costume.neon, k = a.look.utf8.reduce(0) { $0 &* 7 &+ Int($1) } & 0xffff; c.top = q[k % 5]; c.bottom = q[(k / 5 % 4 + k + 1) % 5] }; if n % 2 == 0, p?.friend != true, a.worker == nil { c.hat = "wear~band\((n / 2 + 2) % 5)" }
        case .tash: if (p?.age ?? 30) >= 18 { c.tash = "wear~tash\((p?.age ?? 30) > 54 ? 2 : n % 2)" }
        case .hats: c.hat = "wear~hat\(n % 6)"
        case nil: break }; return c
    }
}

public extension Pack {
    /// The same body in clothes of another colour. Folds, seams and prints stay; skin, hair and shoes are left alone.
    func dyed(_ h: Human, _ c: Costume) -> [SIMD4<Float>] {
        let m = head.meshes[h.mesh]; guard var k = colours(m), let made = makings(m), let at = m.bi, let by = m.bw else { return [] }; let bi = numbers(at, m.n * 4, UInt8.self), bw = numbers(by, m.n * 4, UInt8.self), p = points(m)
        func cloth(_ i: Int) -> Bool { made[1][2 * i + 1] < 0.5 && made[2][2 * i] < 0.5 && made[2][2 * i + 1] < 0.5 }
        // which half each point belongs to: by the bone that moves it, or round the hips by whichever half it matches
        var half = [UInt8](repeating: 0, count: m.n), sum = [SIMD4<Float>](repeating: .zero, count: 3); for i in 0..<m.n where cloth(i) { var b = 0, w: UInt8 = 0; for j in 0..<4 where bw[4 * i + j] > w { w = bw[4 * i + j]; b = Int(bi[4 * i + j]) }
            half[i] = [2, 3, 4, 6, 7, 8, 10, 11, 12].contains(b) ? 1 : (14...19).contains(b) ? 2 : b <= 1 ? 3 : 0; if half[i] == 1 || half[i] == 2 { sum[Int(half[i])] += SIMD4(k[i].x, k[i].y, k[i].z, 1) } }
        let mean = sum.map { $0 / max(1, $0.w) }; func far(_ a: SIMD4<Float>, _ b: SIMD4<Float>) -> Float { let d = a - b, p = a / (a.x + a.y + a.z + 0.02), q = b / (b.x + b.y + b.z + 0.02), h = p - q; return d.x * d.x + d.y * d.y + d.z * d.z + 0.6 * (h.x * h.x + h.y * h.y + h.z * h.z) }
        func light(_ s: String) -> SIMD3<Float> { let v = UInt32(s.dropFirst(), radix: 16) ?? 0; func l(_ q: UInt32) -> Float { pow(Float(q & 255) / 255, 2.2) }; return SIMD3(l(v >> 16), l(v >> 8), l(v)) }
        // a suit that covers everything below the neck, with rubber gloves and boots
        if c.whole, let on = c.top.map(light) { let neck = Float(h.joints[5][1]) + 0.02 * Float(h.scale), rubber = light("#2f8f5b"), boot = light("#3a2d24"), legs = c.bottom.map(light) ?? on, tall = Float(h.scale), waist = Float(h.joints[1][1]) + 0.05 * tall; for i in 0..<m.n where p[i].y < neck { var b = 0, w: UInt8 = 0; for j in 0..<4 where bw[4 * i + j] > w { w = bw[4 * i + j]; b = Int(bi[4 * i + j]) }; if b == 5 || b > 25 && bi[4 * i] != 5 && (26...31).contains(b) { continue }
            let hand = [9, 13].contains(b) || (20...25).contains(b), foot = p[i].y < 0.13 * tall; if c.bare && hand { continue }
            let arm = [6, 7, 8, 10, 11, 12].contains(b), over = p[i].y - waist
            let to = c.bare ? (foot ? boot : arm || over > 0 ? on : legs) : hand || foot ? rubber : on, y = p[i].y / Float(h.scale), fold: Float = 0.94 + 0.06 * sin(y * 46 + p[i].x * 21) * sin(y * 17 + 2); k[i] = SIMD4(to.x * fold, to.y * fold, to.z * fold, k[i].w) }; return k }
        let want = [nil, c.top.map(light), c.bottom.map(light)], hip = Float(h.joints[1][1]), s = Float(h.scale), grey = SIMD3<Float>(0.62, 0.65, 0.68)
        for i in 0..<m.n where half[i] > 0 { let q = half[i] == 3 ? (far(k[i], mean[1]) <= far(k[i], mean[2]) ? 1 : 2) : Int(half[i]); guard var to = want[q] else { continue }; let lum = (k[i].x + k[i].y + k[i].z) / max(0.03, mean[q].x + mean[q].y + mean[q].z)
            if c.strips, q == 1 { let y = (p[i].y - hip) / s, x = abs(p[i].x) / s, soft: (Float) -> Float = { min(1, max(0, 0.5 - $0 / 0.012)) }, on = max(soft(abs(y - 0.12) - 0.024), y < 0.245 ? 0 : max(soft(abs(y - 0.265) - 0.024), y > 0.26 ? soft(abs(x - 0.095) - 0.021) : 0)); to += (grey - to) * on }
            to *= min(1.15, max(0.45, 0.45 + 0.55 * lum)); k[i] = SIMD4(to.x, to.y, to.z, k[i].w) }
        return k
    }
    /// Where something goes on a head, from the head's own joint, and how much bigger it has to be for this one.
    /// The better model of something in somebody's hands. Everybody brings their own placard.
    static func held(_ n: String, _ who: Int) -> String { n == "placard" ? "placard\(who % 6)" : n == "guitar" ? "guitar\(who % 8)" : n == "strap0" ? "strap\(who % 8)" : n }
    func hat(_ h: Human) -> (at: V3, k: V3) { let s = h.scale, k = min(1.12, max(0.98, (lid(h) ?? 1.1) * 0.97)) * s; return (V3(0, (Pack.brow.up + 0.034) * s, (Pack.brow.back + 0.004) * s), V3(k, k, k)) }
    /// A sweatband, taken in until it sits on the forehead and goes round the hair.
    func band(_ h: Human) -> (at: V3, k: V3) {
        let s = h.scale, j = h.joints[5], y = Pack.brow.up * s, ring = points(head.meshes[h.mesh]).filter { abs(Double($0.y) - j[1] - y - 0.05 * s) < 0.02 * s && abs(Double($0.x)) < 0.3 * s }.map { (abs(Double($0.x)), Double($0.z) - j[2]) }; guard ring.count > 20 else { return (V3(0, y, Pack.brow.back * s), V3(s, s, s)) }
        let front = ring.filter { $0.0 < 0.05 * s }.map(\.1).min() ?? -0.17 * s, zs = ring.map(\.1).sorted(), xs = ring.map(\.0).sorted(), back = min(zs[zs.count * 97 / 100], 0.17 * s), side = min(xs[xs.count * 97 / 100], 0.175 * s); return (V3(0, y, (front + back) / 2), V3((side + 0.002 * s) / 0.158, s, ((back - front) / 2 + 0.002 * s) / 0.175))
    }
    func tash(_ h: Human) -> (at: V3, k: V3) { let e = h.extra.count > 7 ? h.extra[7].pos : h.joints[5], j = h.joints[5], s = h.scale; return (V3(e[0] - j[0], e[1] - j[1] + 0.0165 * s, e[2] - j[2] - 0.0045 * s), V3(s, s, s)) }
}

/// The pigeon: flaps from one perch to the next, and otherwise looks at people's food.
public final class PigeonFlight {
    public struct Look { public var at = V3(), yaw = 0.0, tip = 0.0, lean = 0.0, wing = 0.06, spread = 1.0, poke = 0.0, turn = 0.0, nod = 0.0 }
    public static let neck = V3(0, 0.2, 0.085), shoulder = V3(0.05, 0.138, 0.005), size = 1.5
    public private(set) var look = Look(); private var n = -1, from = V3(), to = V3(), k = 1.0, span = 1.0, t = 0.0
    public init(_ at: V3) { look.at = at }
    public func step(_ dt: Double, _ p: Pigeon) {
        t += dt; if p.n != n { n = p.n; from = look.at; to = p.at; k = 0; span = max(1.2, (to - from).length / 4.4) }; let air = k < 1; k = min(1, k + dt / span)
        if air { let e = smooth(k), up: Double = sin(k * .pi), side: Double = sin(k * 9) * 0.35 * up; look.at = from + (to - from) * e + V3(side, up, 0); let d = atan2(to.x - from.x, to.z - from.z) - look.yaw; look.yaw += atan2(sin(d), cos(d)) * min(1, dt * 7); look.tip = -0.25 * sin(k * .pi * 2); look.lean = sin(t * 3) * 0.15 }
        else { look.at = to; if sin(t * 0.7) > 0.97 { look.yaw += dt * 4 }; look.tip = 0; look.lean = 0 }
        look.wing = air ? 1.35 + sin(t * 30) * 0.75 : 0.06; look.spread = air ? 2.3 : 1
        // the walk without the walking
        let bob: Double = air ? 0 : max(0, sin(t * 5.5)) * (sin(t * 0.6) > -0.3 ? 1 : 0); look.poke = bob * 0.03; look.turn = air ? 0 : sin(t * 0.9) * 0.9; look.nod = air ? 0 : sin(t * 1.7) * 0.12 + (sin(t * 0.37) > 0.86 ? 0.9 : 0)
    }
}

/// The mirrorball's lights, sliding across the floor and up the walls.
public struct Sparkle {
    public static let tints: [F3] = [F3(1, 0.62, 0.2), F3(0.28, 0.76, 1), F3(1, 0.33, 0.55), F3(0.6, 1, 0.45), F3(1, 0.9, 0.7)]
    /// `at`: the ball. `turn`: how far round it is. `glow`: 0 to 1.
    public static func spots(_ g: Gym, _ at: V3, turn: Double, glow: Double, count: Int = 120) -> Shape {
        var s = Shape(); let b = Gym.bounds, tall = Content.shared.arch.height, walls = g.walls.map { w -> (WallFrame, Placement) in let f = w.frame; return (f, Placement(x: Double(w.x), z: Double(w.z), rot: w.rot, w: Double(w.width), d: f.depth)) }
        for i in 0..<count {
            let y = -0.97 + 1.15 * (Double(i) * 0.754877).truncatingRemainder(dividingBy: 1), a = (Double(i) * 0.569840).truncatingRemainder(dividingBy: 1) * 6.2832 + turn, r = max(0, 1 - y * y).squareRoot(), d = V3(cos(a) * r, y, sin(a) * r)
            var t = d.y < -1e-3 ? (at.y - 0.03) / -d.y : 1e9, n = V3.up
            for (e, m) in [((b.x1 - at.x) / d.x, V3(-1, 0, 0)), ((b.x0 - at.x) / d.x, V3(1, 0, 0)), ((b.z1 - at.z) / d.z, V3(0, 0, -1)), ((b.z0 - at.z) / d.z, V3(0, 0, 1))] where e > 0 && e < t { t = e - 0.04; n = m }
            // a climbing wall in the way: walk along the light until it goes behind the panel
            for (f, p) in walls { let z = p.size, x0 = p.x - 0.1, x1 = p.x + z.w + 0.1, z0 = p.z - 0.1, z1 = p.z + z.d + 0.1; var lo = 0.0, hi = t
                for (o, v, l, h) in [(at.x, d.x, x0, x1), (at.z, d.z, z0, z1), (at.y, d.y, 0.0, f.shape.height)] { if abs(v) < 1e-9 { if o < l || o > h { hi = -1 }; continue }; let p = (l - o) / v, q = (h - o) / v; lo = max(lo, min(p, q)); hi = min(hi, max(p, q)) }; if lo >= hi { continue }
                func behind(_ e: Double) -> Double { let v = f.inside(at + d * e), q = f.shape.point(clamp(v.x, 0.02, f.shape.width - 0.02), clamp(v.y / f.shape.height, 0, 1) * f.shape.length); return v.z - q.z }
                var was = behind(lo); if was < 0 { continue }; let step = max(0.12, (hi - lo) / 14); var e = lo; while e < hi { let u = min(hi, e + step), now = behind(u); if now < 0.03 { t = e + (u - e) * clamp(was / max(1e-6, was - now), 0, 1) - 0.03; let v = f.inside(at + d * t); n = f.outward(clamp(v.x, 0.02, f.shape.width - 0.02), clamp(v.y / f.shape.height, 0, 1) * f.shape.length); break }; e = u; was = now } }
            if t > 200 || at.y + d.y * t > tall { continue }; let c = at + d * t + n * 0.03, u = (d - n * d.dot(n)), long = u.length < 1e-4 ? V3(1, 0, 0) : u.unit, across = n.cross(long), size = 0.07 + t * 0.022, lean = min(2.6, 1 / max(0.2, abs(d.dot(n)))), k = Float(s.p.count), tint = tints[i % 5] * Float(glow * clamp(1.5 - t * 0.05, 0.35, 1.2) * 0.75), up = V3(n.x, n.y, -n.z)
            for (x, y) in [(-1.0, -1.0), (1, -1), (1, 1), (-1, 1)] { let q = c + across * (x * size) + long * (y * size * lean); s.p.append(F3(Float(q.x), Float(q.y), Float(-q.z))); s.n.append(F3(Float(up.x), Float(up.y), Float(up.z))); s.c.append(tint); s.t += [Float(x + 1) / 2, Float(y + 1) / 2] }; let o = UInt32(k); s.i += [o, o + 1, o + 2, o, o + 2, o + 3]
        }
        return s
    }
    /// How far down it hangs, as it comes in and goes back up.
    public static func drop(_ k: Double) -> Double { let h = Content.shared.arch.height; return h + 0.6 - (h + 0.6 - max(3.1, h - 1.35)) * smoother(k) }
}
