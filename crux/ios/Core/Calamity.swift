import Foundation

/// Lots of small things joined into one shape, each of which can be moved about by itself. Only the points move: colours and triangles are laid down once.
public final class Herd {
    public struct Kind { var p: [F3], n: [F3], c: [F3], t: [Float], i: [UInt32] }
    public private(set) var shape = Shape(); private var from: [Int32] = [], bp: [F3] = [], bn: [F3] = []
    public var count: Int { from.count - 1 }
    init(_ l: [Kind]) {
        shape.p.reserveCapacity(l.reduce(0) { $0 + $1.p.count }); from = [0]
        for k in l { let o = UInt32(shape.p.count); shape.p += k.p; shape.n += k.n; shape.c += k.c; shape.t += k.t; shape.i += k.i.map { $0 + o }; from.append(Int32(shape.p.count)) }; bp = shape.p; bn = shape.n; for k in 0..<count { hide(k) }
    }
    /// Stand one of them somewhere: which way is right, up and out for it, and how big it is each way.
    func put(_ k: Int, _ at: F3, _ r: F3, _ u: F3, _ n: F3, _ s: F3) {
        let X = r * s.x, Y = u * s.y, Z = n * s.z, a = Int(from[k]), b = Int(from[k + 1])
        bp.withUnsafeBufferPointer { q in shape.p.withUnsafeMutableBufferPointer { o in for i in a..<b { let v = q[i]; o[i] = at + X * v.x + Y * v.y + Z * v.z } } }
        bn.withUnsafeBufferPointer { q in shape.n.withUnsafeMutableBufferPointer { o in for i in a..<b { let v = q[i]; o[i] = r * v.x + u * v.y + n * v.z } } }
    }
    func hide(_ k: Int) { let a = Int(from[k]), b = Int(from[k + 1]); shape.p.withUnsafeMutableBufferPointer { o in for i in a..<b { o[i] = F3(0, -60, 0) } } }

    // the parts nothing else in the game has: x right, y up, z out
    static func ball(_ at: F3, _ r: F3, _ c: F3, across: Int = 6, up: Int = 4) -> Kind {
        var k = Kind(p: [], n: [], c: [], t: [], i: []); for j in 0...up { for i in 0..<across { let a = Double(i) / Double(across) * 2 * .pi, b = Double(j) / Double(up) * .pi, d = F3(Float(sin(b) * cos(a)), Float(cos(b)), Float(sin(b) * sin(a))); k.p.append(at + d * r); let m = d / r; k.n.append(m / (m * m).sum().squareRoot()); k.c.append(c) } }
        for j in 0..<up { for i in 0..<across { let a = UInt32(j * across + i), b = UInt32(j * across + (i + 1) % across), q = UInt32(across); k.i += [a, b, b + q, a, b + q, a + q] } }; k.t = [Float](repeating: 0, count: k.p.count * 2); return k
    }
    static func join(_ l: [Kind]) -> Kind { var k = Kind(p: [], n: [], c: [], t: [], i: []); for q in l { let o = UInt32(k.p.count); k.p += q.p; k.n += q.n; k.c += q.c; k.t += q.t; k.i += q.i.map { $0 + o } }; return k }
    /// A leg one long, hanging from the hip, with a white trainer on the end of it.
    static let leg: Kind = {
        var k = Kind(p: [], n: [], c: [], t: [], i: []); let n = 7; for (y, r) in [(Float(0), Float(0.14)), (-0.5, 0.115), (-1, 0.1)] { for i in 0..<n { let a = Double(i) / Double(n) * 2 * .pi, d = F3(Float(cos(a)), 0, Float(sin(a))); k.p.append(F3(d.x * r, y, d.z * r)); k.n.append(d); k.c.append(F3(0.035, 0.04, 0.05)) } }
        for j in 0..<2 { for i in 0..<n { let a = UInt32(j * n + i), b = UInt32(j * n + (i + 1) % n), q = UInt32(n); k.i += [a, b, b + q, a, b + q, a + q] } }; k.t = [Float](repeating: 0, count: k.p.count * 2)
        return join([k, ball(F3(0, -0.96, 0.15), F3(0.17, 0.15, 0.33), F3(0.82, 0.8, 0.74), across: 8, up: 5), ball(F3(0, -1.07, 0.16), F3(0.18, 0.05, 0.35), F3(0.85, 0.12, 0.06), across: 8, up: 3)])
    }()
    static let eyes: Kind = join([-1, 1].flatMap { (s: Float) in [ball(F3(s * 0.031, 0.02, 0), F3(0.028, 0.032, 0.025), F3(0.93, 0.93, 0.9), across: 9, up: 6), ball(F3(s * 0.027, 0.018, 0.0205), F3(0.013, 0.016, 0.007), F3(0.008, 0.008, 0.01), across: 8, up: 4)] })
    static let chip: Kind = { let c = ball(F3(), F3(0.8, 0.62, 0.9), F3(1, 1, 1), across: 5, up: 3); return c }()
}

/// What a disaster looks like, worked out from what's happening: holds with legs, a funnel of chalk, a bad smell, and bits of things. In the phone's own space.
public final class Calamity {
    private let moulds: Moulds; public private(set) var herd: Herd?, crowd = 0, time = 0.0; private weak var own: Trouble?; private var seen = 0, runners = 0, caught: Herd?, caughtN = -1
    struct Shard { var p: V3, v: V3, axis: V3, turn = 0.0, spin: Double, r: Double, tint: F3, t = 0.0 }
    var shards: [Shard] = []; private var dice = Dice(11)
    public init(_ m: Moulds) { moulds = m }
    /// New puffs since last time, for whatever draws them. Bits that fly off are kept here.
    public func fresh(_ sim: Sim, _ dt: Double) -> [Puff] {
        time += dt; let T = sim.trouble; if T !== own { own = T; seen = 0; herd = nil; caught = nil; caughtN = -1; runners = 0 }; var l: [Puff] = []
        for f in T?.puffs ?? [] where f.n > seen { seen = f.n; l.append(f); for c in f.tints where shards.count < 90 { func r() -> Double { dice.roll() - 0.5 }; shards.append(Shard(p: f.at + V3(f.dx * 0.15 + r() * 0.7, r() * 0.7, f.dz * 0.15 + r() * 0.7), v: V3(f.dx * 1.8 + r() * 2.6, 1.6 + dice.roll() * 2.4, f.dz * 1.8 + r() * 2.6), axis: V3(r(), r() + 0.01, r()).unit, spin: 6 + dice.roll() * 9, r: 0.03 + dice.roll() * 0.035, tint: c)) } }
        for i in shards.indices { var s = shards[i]; s.t += dt; s.v.y -= 9.8 * dt; s.p = s.p + s.v * dt; s.turn += s.spin * dt; let g = sim.nav.floor(s.p.x, s.p.z) + s.r * 0.6; if s.p.y < g { s.p.y = g; s.v = V3(s.v.x * 0.55, s.v.y * -0.3, s.v.z * 0.55); s.spin *= 0.4; if abs(s.v.y) < 0.4 { s.v = V3(); s.spin = 0 } }; shards[i] = s }; shards.removeAll { $0.t > 7 }; return l
    }
    private static func f(_ v: V3) -> F3 { F3(Float(v.x), Float(v.y), Float(-v.z)) }
    private static func unit(_ v: F3) -> F3 { let l = (v * v).sum().squareRoot(); return l > 1e-6 ? v / l : F3(0, 1, 0) }

    /// Holds on the run: where the legs go, how it leans, and whether it's blinking.
    public func run(_ l: [Runner]) -> Shape? {
        guard !l.isEmpty else { herd = nil; return nil }; if herd == nil || runners != l.count { runners = l.count; herd = Herd(l.flatMap { q in [moulds.one(q.hold, q.box, q.tint), Herd.leg, Herd.leg, Herd.eyes] }) }; let H = herd!, t = time
        for (i, q) in l.enumerated() {
            let b = i * 4; if q.at == .gone { for k in 0..<4 { H.hide(b + k) }; continue }
            let m = q.hold.shape.mould, k = q.hold.size, w = m.w * k, h = m.h * k, d = m.out * k, run = q.at == .run, up: Float = q.at == .wall ? 0 : q.at == .drop ? Float(smooth(q.t / 0.32)) : 1, a = q.at == .wall ? smooth((q.t - q.wait + 1.3) / 0.9) : 1, L = (0.062 + h * 0.5) * a
            // upright and facing the way it's going, or flat against the wall and trying to get off it
            let head = F3(Float(sin(q.yaw)), run ? Float(-0.16 + 0.07 * sin(q.gait * 2)) : 0, Float(-cos(q.yaw))), n = Calamity.unit(q.n + (head - q.n) * up); let wr = Float(q.at == .wall ? a * 0.32 * sin(t * 19 + q.seed * 30) : run ? 0.12 * sin(q.gait) : 0)
            var u = q.u * (1 - up) + F3(0, up, 0) + q.r * (wr * (1 - up)); u -= n * (u * n).sum(); u = Calamity.unit(u); var r = turn(u, n); if up > 0, run { u = Calamity.unit(u + r * wr); r = turn(u, n) }
            let land = q.at == .land ? max(0, 1 - q.t / 0.24) : 0, sq = 1 - 0.3 * land, bob = run ? abs(sin(q.gait)) * 0.022 : 0; var at = F3(Float(q.x), Float(q.y), Float(-q.z)); if up > 0 { at.y += Float(h * sq + L * (1 - 0.6 * land) + bob) * up } else { at += n * Float(0.012 * a) }
            // the moulds stand up along y with the wall behind them at z = 0
            H.put(b, at, r, u, n, F3(1, Float(sq), 1)); if a < 0.03 { for k in 1..<4 { H.hide(b + k) }; continue }
            for s in 0..<2 {
                let e: Double = s == 1 ? 1 : -1, ph = q.gait + (s == 1 ? .pi : 0), hip = at + r * Float(e * w * 0.42) - u * Float(h * 0.72) + n * Float(d * 0.35); var foot = hip
                if q.at == .wall || q.at == .drop { let kick = sin(t * 23 + q.seed * 20 + Double(s) * 3.1) * 0.55; foot = hip - u * Float(L * 0.85) + n * Float(L * (0.35 + kick)) + r * Float(e * L * 0.2) } else { if run { foot += n * Float(L * 1.05 * sin(ph)) }; foot.y = Float(q.y + 0.012 + (run ? max(0, cos(ph)) * L * 0.62 : 0)) }
                let v = hip - foot, long = max(0.004, (v * v).sum().squareRoot()), y = v / long, x = Calamity.unit(turn(y, n)), z = turn(x, y); H.put(b + 1 + s, hip, x, y, z, F3(Float(L), long, Float(L)))
            }
            let eye = Float(clamp(0.3 + w * 5.2, 0.5, 1.25) * a), blink = (t * 0.7 + q.seed * 9).truncatingRemainder(dividingBy: 1) < 0.06; H.put(b + 3, at + u * Float(h * (q.hold.shape == .pinch ? 0.62 : 0.8)) + n * Float(d * 0.78), r, u, n, F3(eye, eye * (blink ? 0.16 : 1), eye))
        }
        return H.shape
    }
    /// Holds going round in the funnel, and bits of them on the floor.
    public func debris(_ w: Twister?) -> Shape? {
        let bits = w?.bits ?? [], n = bits.count + shards.count; if n == 0 { caught = nil; caughtN = -1; return nil }; let key = bits.count * 1000 + shards.count
        if caught == nil || key != caughtN { caughtN = key; caught = Herd(bits.map { moulds.one($0.hold, 0, $0.tint) } + shards.map { s in var k = Herd.chip; k.c = k.c.map { _ in s.tint }; return k }) }; let H = caught!
        if let w { for (i, b) in bits.enumerated() { let y: Double = b.y + 0.18 * sin(time * 2 + Double(i)), f = w.funnel(y, time), a: Double = b.a + w.spin * (1.25 - 0.13 * b.y), q = Quat(axis: V3(sin(Double(i)), 0.6, cos(Double(i) * 2.1)).unit, angle: a * 1.7 + Double(i)), k = Float(0.95 * w.power); H.put(i, Calamity.f(V3(f.x + sin(a) * f.r * b.r, y, f.z + cos(a) * f.r * b.r)), Calamity.plain(q * V3(1, 0, 0)), Calamity.plain(q * V3(0, 1, 0)), Calamity.plain(q * V3(0, 0, 1)), F3(k, k, k)) } }
        for (i, s) in shards.enumerated() { let q = Quat(axis: s.axis, angle: s.turn), k = s.r * min(1, (7 - s.t) * 2); H.put(bits.count + i, Calamity.f(s.p), Calamity.plain(q * V3(1, 0, 0)), Calamity.plain(q * V3(0, 1, 0)), Calamity.plain(q * V3(0, 0, 1)), F3(Float(k * 1.6), Float(k), Float(k * 1.25))) }; return H.shape
    }
    private static func plain(_ v: V3) -> F3 { F3(Float(v.x), Float(v.y), Float(v.z)) }

    public struct Sheet { public var p: [F3] = [], n: [F3] = [], c: [F3] = [], uv: [Float] = [], i: [UInt32] = [] }
    /// The funnel: two skins of streaks, one inside the other, going round at different speeds. `inner` is the one drawn first.
    public func funnel(_ w: Twister, inner: Bool, hour: F3) -> Sheet {
        let R = 30, S = 32, k = inner ? 0.72 : 1, turnU = -(w.spin / 6.2832) * (inner ? 0.66 : 0.42) + (inner ? 0.3 : 0), slide = -time * (inner ? 0.4 : 0.28); var o = Sheet(); let U = turnU - turnU.rounded(.down), V = slide - slide.rounded(.down)
        for j in 0...R { let v = Double(j) / Double(R), y = w.h * v * max(0.02, w.power), f = w.funnel(y, time), dusk = Float(inner ? 0.8 : 1) * Float(0.86 + 0.14 * v); for i in 0...S { let g = Double(i) / Double(S) * 6.2832, r: Double = (f.r * k + 0.34 * w.power * exp(-y * 7)) * (1 + 0.07 * sin(g * 3 + time * 9 + Double(j) * 0.8)); o.p.append(F3(Float(f.x + sin(g) * r), Float(y + 0.02 + 0.05 * sin(g * 2 - time * 7)), Float(-(f.z + cos(g) * r)))); o.n.append(F3(Float(sin(g)), 0, Float(-cos(g)))); let side = Float(0.9 + 0.1 * sin(g + 0.8)); o.c.append(hour * (dusk * side)); o.uv.append(Float(Double(i) / Double(S) * 2 + U)); o.uv.append(Float(v * 1.7 + V)) } }
        for j in 0..<R { for i in 0..<S { let a = UInt32(j * (S + 1) + i), b = a + UInt32(S + 1); o.i += [a, a + 1, b, a + 1, b + 1, b] } }; return o
    }
    /// A low bank of green in every patch, and wiggly lines coming up off it.
    public func smell(_ l: [Cloud], hour: F3) -> (haze: Sheet, lines: Sheet) {
        var a = Sheet(), b = Sheet(); let N = 14
        for q in l where q.k > 0.03 {
            let w = Float(q.k * 1.5 * (1 + 0.08 * sin(time * 1.3 + q.seed * 9))), o = UInt32(a.p.count), g0 = q.seed * 6.28 + time * 0.12, x = Float(q.x), y = Float(q.y - 0.08), z = Float(-q.z); a.p.append(F3(x, y + 0.26 * Float(q.k), z)); a.uv += [0.5, 0.5]
            for (e, h) in [(Float(0.5), Float(0.16)), (1, 0.02)] { for i in 0..<N { let g = g0 + Double(i) / Double(N) * 2 * .pi, c = Float(cos(g)), s = Float(sin(g)), g1 = g - g0; a.p.append(F3(x + c * e * w, y + h * Float(q.k), z + s * e * w)); a.uv += [0.5 + 0.5 * e * Float(cos(g1)), 0.5 + 0.5 * e * Float(sin(g1))] } }
            for i in 0..<UInt32(N) { let j = (i + 1) % UInt32(N), m = UInt32(N); a.i += [o, o + 1 + j, o + 1 + i, o + 1 + i, o + 1 + j, o + 1 + m + j, o + 1 + i, o + 1 + m + j, o + 1 + m + i] }
            for i in 0..<3 {
                let t = (time * 0.34 + q.seed + Double(i) / 3).truncatingRemainder(dividingBy: 1), k = q.k * sin(t * .pi); if k < 0.04 { continue }; let g = q.seed * 40 + Double(i) * 2.1, r = 0.28 + 0.4 * (q.seed * 17 + Double(i) * 0.37).truncatingRemainder(dividingBy: 1), at = F3(Float(q.x + sin(g) * r), Float(q.y + t * 0.75), Float(-(q.z + cos(g) * r))), wide = 0.5 + 0.8 * k, tall = 0.35 + 0.75 * k, M = 14, m = 5, from = UInt32(b.p.count), cg = cos(g), sg = sin(g)
                for j in 0...M { let v = Double(j) / Double(M), px: Double = sin(v * 9.4 - time * 2) * 0.055 * wide, pz: Double = cos(v * 9.4 - time * 2) * 0.035 * wide, thick: Double = (0.017 * sin(.pi * (Double(j) + 0.6) / (Double(M) + 1.2)) + 0.002) * wide; for i in 0..<m { let e = Double(i) / Double(m) * 2 * .pi, dx = cos(e), dz = sin(e), X = px + dx * thick, Z = pz + dz * thick; b.p.append(at + F3(Float(X * cg + Z * sg), Float(v * 0.62 * tall), Float(X * sg - Z * cg))); b.n.append(F3(Float(dx * cg + dz * sg), 0, Float(dx * sg - dz * cg))); b.c.append(F3(0.36, 0.56, 0.07) * (0.75 + 0.25 * hour) * Float(0.8 + 0.2 * dx)) } }
                for j in 0..<M { for i in 0..<m { let p = from + UInt32(j * m + i), q = from + UInt32(j * m + (i + 1) % m); b.i += [p, q, q + UInt32(m), p, q + UInt32(m), p + UInt32(m)] } }
            }
        }
        a.n = [F3](repeating: F3(0, 1, 0), count: a.p.count); a.c = [F3](repeating: 0.35 + 0.65 * hour, count: a.p.count); b.uv = [Float](repeating: 0, count: b.p.count * 2); return (a, b)
    }
    /// Somewhere on the open floor beside everything that's out of order, in front of it if there's room.
    public static func cones(_ sim: Sim) -> [(x: Double, y: Double, z: Double, yaw: Double)] {
        sim.gym.objects.filter(\.broken).compactMap { o in
            let s = o.place.size, x0 = Double(o.x), z0 = Double(o.z), x1 = x0 + s.w, z1 = z0 + s.d, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, g = 0.28, a = o.place.world(Double(o.def.w) / 2, 1), b = o.place.world(Double(o.def.w) / 2, 0), fx = a.x - b.x, fz = a.z - b.z; var best: (Double, Double, Double)?
            for (x, z) in [(x0, z1 + g), (x1, z1 + g), (x0, z0 - g), (x1, z0 - g), (x1 + g, z0), (x1 + g, z1), (x0 - g, z0), (x0 - g, z1), (mx, z1 + g), (mx, z0 - g), (x1 + g, mz), (x0 - g, mz)] where sim.nav.open(x, z) { let k = (x - mx) * fx + (z - mz) * fz; if best == nil || k > best!.2 + 0.01 { best = (x, z, k) } }
            return best.map { ($0.0, sim.nav.floor($0.0, $0.1), $0.1, Double(o.id * 37 % 63) / 10) }
        }
    }
}
extension Moulds {
    /// One hold by itself, from far away: x to its right, y up it and z out from the wall. Always the same casting as when it was on the wall.
    func one(_ h: Hold, _ box: Int, _ tint: F3) -> Herd.Kind {
        guard let l = far[h.shape], !l.isEmpty else { return Herd.chip }; let pick = Moulds.chance(h, 1) < 0.55 ? box % l.count : Int(Moulds.chance(h, 2) * Double(l.count)) % l.count, m = l[pick], flip: Float = Moulds.chance(h, 3) < 0.5 ? -1 : 1, k = Float(h.size), dual = Moulds.chance(h, 5) < (h.foot ? 0 : 0.6); var o = Herd.Kind(p: [], n: [], c: [], t: [], i: [])
        for i in m.p.indices { let p = m.p[i] * k, d = m.n[i]; o.p.append(F3(p.x * -flip, p.y, -p.z)); o.n.append(F3(d.x * -flip, d.y, -d.z)); if m.steel[i] > 0 { o.c.append(F3(0.78, 0.77, 0.75) * m.pale[i]); o.t += [0, 1] } else { let dust = m.chalk[i] * 0.3; o.c.append((tint * (1 - dust) + F3(0.86, 0.85, 0.83) * dust) * m.pale[i]); o.t += [dual ? m.gloss[i] : 0, 0] } }
        if flip > 0 { o.i = m.i } else { for f in stride(from: 0, to: m.i.count, by: 3) { o.i += [m.i[f], m.i[f + 2], m.i[f + 1]] } }; return o
    }
}
