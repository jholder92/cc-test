import Foundation

/// Everything that turns a wall into a stage: lights that follow whoever's on, speakers, flags, bunting, the band's gear and a podium.
/// All of it is in the phone's own space, where z runs the other way.
public final class GigRig {
    public struct Piece { public let item: String; public internal(set) var at: V3, turn: Quat, size = 0.0, tall = 1.0; let after: Double }
    struct Beam { let pivot: V3, side: Double, warm: Bool, colour: V3, yoke: Int, lamp: Int; var to: V3 }
    /// One soft light for each pair of lamps: where it is, what it's pointing at, what colour and how strong.
    public struct Glow { public var at: V3, to: V3, colour: V3, power: Double }
    public private(set) var pieces: [Piece] = [], bunting = Shape(), haze = Shape(), pools = Shape(), glows: [Glow] = []
    private var beams: [Beam] = [], podium = -1, up = 0.0, time = 0.0, first = true
    static let cloths = ["#e07a3a", "#f1e6cf", "#2f7f86", "#e8b04a", "#c94f38"].map(GigRig.light)

    /// A colour from the web, the way light adds up.
    static func light(_ hex: String) -> V3 { let v = UInt32(hex.dropFirst(), radix: 16) ?? 0; func l(_ b: UInt32) -> Double { pow(Double(b & 255) / 255, 2.2) }; return V3(l(v >> 16), l(v >> 8), l(v)) }
    static func phone(_ x: Double, _ y: Double, _ z: Double) -> V3 { V3(x, y, -z) }
    private static func f(_ v: V3) -> F3 { F3(Float(v.x), Float(v.y), Float(v.z)) }

    public init(_ s: Show, _ sim: Sim) {
        let door = Gym.door.outside, flag = "flag_" + (s.act?.id ?? s.def.id); if s.def.id != "corporate" { for k in [-1.0, 1] { add(flag, door.x + k * 2.1, door.z - 2.1, 0, after: 0) } }
        guard let v = s.venue else { return }; let yaw = v.facing; var tips: [V3] = []
        for (k, q) in s.sides.enumerated() {
            if let p = q.light {
                add("stand", p.x, p.z, yaw, after: Double(k) * 0.12); tips.append(GigRig.phone(p.x, 3.66, p.z)); let act = s.act.map { GigRig.light($0.color) }
                for o in [-0.42, 0.42] {
                    let hang = GigRig.phone(p.x + v.nz * o, 3.39, p.z - v.nx * o), warm = (q.side > 0) == (o > 0), cool: V3 = act.map { $0 * 0.75 + V3(0.25, 0.25, 0.25) } ?? V3(0.17, 0.69, 0.89), c: V3 = warm ? V3(1, 0.48, 0.12) : cool
                    pieces.append(Piece(item: "yoke", at: hang, turn: Quat(), after: Double(k) * 0.12 + 0.35)); pieces.append(Piece(item: "lamp", at: hang, turn: Quat(), after: Double(k) * 0.12 + 0.35))
                    beams.append(Beam(pivot: hang, side: q.side * (warm ? 1 : 2), warm: warm, colour: c, yoke: pieces.count - 2, lamp: pieces.count - 1, to: GigRig.phone(v.x, 1.5, v.z)))
                }
                glows.append(Glow(at: GigRig.phone(p.x, 3.3, p.z), to: GigRig.phone(v.x, 1.2, v.z), colour: V3(1, 1, 1), power: 0))
            }
            if let p = q.speaker { add("speaker", p.x, p.z, yaw, after: 0.2 + Double(k) * 0.12) }; if let p = q.flag { add(flag, p.x, p.z, yaw, after: 0.3 + Double(k) * 0.12) }
        }
        band(s, v, sim, yaw); podium = pieces.count; add("podium", v.x, v.z, yaw, after: 0)
        // over the stage from one stand to the other, and back up to the wall
        if tips.count == 2, let w = sim.gym.walls.first(where: { $0.id == v.wall }) {
            let back = -(w.frame.depth - w.frame.base + 0.7), h = min(w.frame.shape.height - 0.2, 5.2), a = v.at(-v.wide / 2, back), b = v.at(v.wide / 2, back), ends = [GigRig.phone(a.x, h, a.z), GigRig.phone(b.x, h, b.z)]
            GigRig.string(tips[0], tips[1], 0.75, &bunting); for (t, e) in zip(tips, ends) { GigRig.string(t, e, 0.4, &bunting) }
        }
    }
    private func add(_ n: String, _ x: Double, _ z: Double, _ yaw: Double, y: Double = 0, after: Double) { pieces.append(Piece(item: n, at: GigRig.phone(x, y, z), turn: Quat(axis: V3.up, angle: -yaw), after: after)) }
    /// Drums, amplifiers, something to sing into, and somebody's living-room rug.
    private func band(_ s: Show, _ v: Venue, _ sim: Sim, _ yaw: Double) {
        guard let act = s.act else { return }; var used: [(Double, Double)] = []
        func free(_ x: Double, _ z: Double) -> Bool { sim.within(x, z) && sim.nav.open(x, z) && sim.nav.floor(x, z) < 0.05 && !s.stage.contains { q in q.map { hypot($0.x - x, $0.z - z) < ($0.part == "drums" ? 1.15 : 0.62) } ?? false } && !used.contains { hypot($0.0 - x, $0.1 - z) < 0.75 } }
        for (i, q) in s.stage.enumerated() { guard let q else { continue }; let along = (q.x - v.x) * v.nz - (q.z - v.z) * v.nx, side = along < 0 ? -1.0 : 1.0
            func by(_ a: Double, _ o: Double) -> (Double, Double) { (q.x + v.nz * a + v.nx * o, q.z - v.nx * a + v.nz * o) }
            if q.part == "drums" { add("drums", q.x, q.z, yaw, y: q.y, after: 0.4); add("shell_" + act.id, q.x, q.z, yaw, y: q.y, after: 0.4) }
            if q.part == "stand" { let p = by(0, 0.4); add("micstand", p.0, p.1, yaw, y: q.y, after: 0.5) }; if q.part == "bigsuit" { let p = by(0.5, 0.62); add("micstand", p.0, p.1, yaw, y: q.y, after: 0.5) }
            if q.part == "guitar" || q.part == "bass" { for (a, o) in [(side * 0.35, -0.95), (side * 0.95, -0.55), (side * 1.05, 0.0)] { let p = by(a, o); if free(p.0, p.1) { used.append(p); add("amp\(i % 2)", p.0, p.1, yaw, after: 0.3 + Double(i) * 0.1); break } } }
        }
        let corners = [-1.0, 1].flatMap { a in [-1.0, 1].map { o in v.at(a, o * 0.7 - 0.1) } }; if corners.allSatisfy({ sim.nav.floor($0.x, $0.z) < 0.05 }) { let c = v.at(0, -0.12); add("rug", c.x, c.z, yaw, after: 0.1) }
    }

    /// Things arrive with a bit of a bounce.
    static func spring(_ t: Double) -> Double { if t <= 0 { return 0 }; if t >= 1 { return 1 }; let q = t - 1, c = 1.70158; return 1 + (c + 1) * q * q * q + c * q * q }
    /// `chest`: where somebody is, in the gym's own space.
    public func step(_ s: Show, _ sim: Sim, _ dt: Double, calm: Bool, chest: (Int) -> V3?) {
        time += dt; for i in pieces.indices { pieces[i].size = calm ? 1 : GigRig.spring((time - pieces[i].after) / 0.6) }
        guard let v = s.venue else { return }; let live = s.live, gig = s.beat * s.tempo / 60, star = live ? chest(s.star) : nil; up = clamp(up + (s.phase == "podium" ? dt / 0.7 : -dt / 0.4), 0, 1); pieces[podium].tall = max(0.01, calm ? (up > 0 ? 1 : 0) : GigRig.spring(up)); pieces[podium].size = up > 0.01 ? 1 : 0
        haze = Shape(); pools = Shape(); let k = first ? 1 : 1 - exp(-4 * dt), quick = first ? 1 : 1 - exp(-6 * dt); first = false
        for i in beams.indices { var b = beams[i]
            // half the lights stay on whoever's singing, and the rest sweep across the crowd
            if s.playing, abs(b.side) > 1, !calm { let a = gig * 0.4 * (b.side < 0 ? -1 : 1), p = v.at(sin(a * 0.7) * 3, 3 + sin(a) * 2.5); b.to = mix(b.to, GigRig.phone(p.x, 0.9, p.z), quick) }
            else if let c = star { b.to = mix(b.to, GigRig.phone(c.x, c.y, c.z), k) } else { let w = (calm ? 0 : sim.time * 0.5) + b.side * 1.7, p = v.at(sin(w) * v.wide * 0.35, -1.5); b.to = mix(b.to, GigRig.phone(p.x, 2 + cos(w * 0.7), p.z), k) }
            let way = b.to - b.pivot, long = max(0.4, way.length), d = way / long, turn = atan2(d.x, d.z), tip = acos(clamp(d.y, -1, 1)), round = Quat(axis: V3.up, angle: turn), aim = round * Quat(axis: V3(1, 0, 0), angle: tip)
            pieces[b.yoke].turn = round; pieces[b.lamp].turn = aim; beams[i] = b; let on = smooth((time - 0.9) / 0.6), beat = s.playing && !calm ? 0.8 + 0.7 * pow(0.5 + 0.5 * cos(gig * Double.pi), 3) : 1, glow = (live ? 0.17 : 0.09) * beat * on
            cone(b.pivot, aim, long * 1.02, b.colour * glow); pool(b.pivot, d, b.colour * (glow * 2.4)); let g = i / 2; if g < glows.count { if b.warm { glows[g].to = b.to }; glows[g].colour = V3(1, 0.86, 0.7); glows[g].power = (live ? 1 : 0.35) * beat * on }
        }
    }
    /// Light hanging in the dust: soft-edged sheets fanned round the middle of the beam, brightest at the lamp.
    private func cone(_ at: V3, _ aim: Quat, _ long: Double, _ c: V3) {
        let across = [-1.0, -0.66, -0.33, 0, 0.33, 0.66, 1], down = [0.0, 0.06, 0.2, 0.45, 0.72, 1], fan = 7
        for f in 0..<fan { let a = Double(f) / Double(fan) * Double.pi, base = UInt32(haze.p.count), out = V3(cos(a), 0, sin(a)); let face: V3 = aim * V3(-sin(a), 0, cos(a))
            for t in down { let reach: Double = 0.14 + t * long, wide: Double = 0.09 + 0.6 * t; for q in across { let p: V3 = V3(out.x * wide * q, reach, out.z * wide * q), soft: Double = pow(1 - q * q, 1.6) * pow(1 - t * 0.93, 1.25) * 3.2 / Double(fan); haze.p.append(GigRig.f(at + aim * p)); haze.n.append(GigRig.f(face)); haze.c.append(GigRig.f(c * soft)); haze.t += [Float(q), Float(t)] } }
            for j in 0..<(down.count - 1) { for i in 0..<(across.count - 1) { let A = base + UInt32(j * across.count + i), C = A + UInt32(across.count); haze.i += [A, C, A + 1, A + 1, C, C + 1] } } }
    }
    /// Where a beam meets the floor.
    private func pool(_ at: V3, _ d: V3, _ c: V3) {
        guard d.y < -0.12 else { return }; let t = -(at.y - 0.03) / d.y, hit = at + d * t; guard t < 14 else { return }; let far = V3(d.x, 0, d.z), l = max(1e-6, far.length), along = far / l, side = V3(along.z, 0, -along.x), r = 0.1 + 0.09 * t, long = r * min(2.4, 1 / -d.y), base = UInt32(pools.p.count)
        for (u, w) in [(-1.0, -1.0), (1, -1), (1, 1), (-1, 1)] { let p: V3 = hit + side * (u * r) + along * (w * long); pools.p.append(GigRig.f(p)); pools.n.append(F3(0, 1, 0)); pools.c.append(GigRig.f(c)); pools.t += [Float(u * 0.5 + 0.5), Float(w * 0.5 + 0.5)] }; pools.i += [base, base + 1, base + 2, base, base + 2, base + 3]
    }

    // ---------------------------------------------------------------- bunting and balloons
    /// A string of little flags between two places.
    static func string(_ a: V3, _ b: V3, _ sag: Double, _ s: inout Shape) {
        let n = max(4, Int(((b - a).length / 0.36).rounded())), cord = V3(0.82, 0.78, 0.7), flat = V3(b.x - a.x, 0, b.z - a.z).unit, out = V3(-flat.z, 0, flat.x); func at(_ u: Double) -> V3 { let p = mix(a, b, u); return V3(p.x, p.y - sag * 4 * u * (1 - u), p.z) }
        func quad(_ p: [V3], _ m: V3, _ c: V3) { let k = UInt32(s.p.count); for v in p { s.p.append(f(v)); s.n.append(f(m)); s.c.append(f(c)); s.t += [0, 0] }; s.i += p.count == 4 ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 1, k + 2] }
        for i in 0..<n { let p = at(Double(i) / Double(n)), q = at(Double(i + 1) / Double(n)), t = V3(0, 0.007, 0); quad([p - t, q - t, q + t, p + t], out, cord); quad([p - out * 0.007, q - out * 0.007, q + out * 0.007, p + out * 0.007], .up, cord)
            let u = at((Double(i) + 0.12) / Double(n)), v = at((Double(i) + 0.88) / Double(n)), m = at((Double(i) + 0.5) / Double(n)), swing = 0.05 * sin(Double(i) * 2.4), c = cloths[i % cloths.count], low = m + out * swing - V3(0, 0.3, 0), hem = V3(0, 0.022, 0); quad([u, v, low], (out + V3(0, swing, 0)).unit, c); quad([u - hem, v - hem, v + hem, u + hem], out, c * 0.7) }
    }
    /// The first couple of days: flags over the door, and a bunch of balloons either side of it.
    public static func opening() -> (flags: Shape, balloons: Shape) {
        var s = Shape(), l = Shape(); let d = Gym.door.outside, z = d.z - 2.35; for k in [-1.0, 1] { string(phone(d.x + k * 5.2, 3.3, z), phone(d.x, 3.55, z), 0.45, &s) }
        var g = Dice(4); for k in [-1.0, 1] { let knot = V3(d.x + k * 1.75, 0.12, z + 0.3); for i in 0..<5 { let a = Double(i) * 1.257 + k, r = i == 0 ? 0 : 0.24, at = V3(knot.x + cos(a) * r, 1.75 + g.range(-0.12, 0.22) + (i == 0 ? 0.3 : 0), knot.z + sin(a) * r), lean = (at - knot).unit; balloon(at, lean, cloths[[0, 2, 3, 4, 1][i]], &l); let q = phone(knot.x, knot.y, knot.z), e = phone(at.x - lean.x * 0.2, at.y - lean.y * 0.2, at.z - lean.z * 0.2), t = V3(0.003, 0, 0), b = UInt32(s.p.count); for v in [q - t, q + t, e + t, e - t] { s.p.append(f(v)); s.n.append(F3(0, 0, -1)); s.c.append(F3(0.8, 0.78, 0.74)); s.t += [0, 0] }; s.i += [b, b + 1, b + 2, b, b + 2, b + 3] } }
        return (s, l)
    }
    private static func balloon(_ at: V3, _ way: V3, _ c: V3, _ s: inout Shape) {
        let N = 20, M = 14, base = UInt32(s.p.count), up = way, x = V3(0, 0, 1).cross(up).unit, z = up.cross(x)
        for j in 0...M { let t = Double(j) / Double(M) * Double.pi, h = -cos(t), wide = sin(t) * (0.86 + 0.14 * h) * 0.145, tall = h < 0 ? h * 0.2 : h * 0.155; for i in 0...N { let a = Double(i) / Double(N) * 2 * Double.pi, ring: V3 = x * cos(a) + z * sin(a), p: V3 = at + ring * wide + up * tall, n: V3 = (ring * sin(t) + up * h).unit; s.p.append(f(phone(p.x, p.y, p.z))); s.n.append(f(phone(n.x, n.y, n.z))); s.c.append(f(c)); s.t += [0, 0] } }
        for j in 0..<M { for i in 0..<N { let a = base + UInt32(j * (N + 1) + i), b = a + UInt32(N + 1); s.i += [a, a + 1, b, b, a + 1, b + 1] } }
    }
}
