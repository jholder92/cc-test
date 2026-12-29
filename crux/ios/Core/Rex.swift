import Foundation

/// The T. rex while it's here: where it is, what it's doing, and the people who've come to fetch it.
public final class Lizard {
    public enum Doing { case walk, roar, bite, snap, gulp, burp, sniff, sting, sway, fall, sleep }
    public enum Stage { case coming, rampage, crew, asleep, haul, load, away, off }
    public enum Rope { case none, crew, winch }
    public struct Lorry { public var x: Double, z: Double, yaw: Double, v: Double, ramp = 0.0 }
    /// A dart that has gone in: which bone it's in, where, and which way it points.
    public struct Dart { public var bone: Int, at: V3, dir: V3 }
    public struct Shot { public var from: V3, to: V3, t = 0.0, dur: Double }
    public internal(set) var stage = Stage.coming, t = 0.0, called = 0.0, x: Double, z: Double, yaw = -Double.pi / 2, speed = 0.0
    /// How far through its stride it is, in half turns: a foot lands on every whole number.
    public internal(set) var gait = 0.0
    /// Ducking under a doorway, half asleep, and lying down, each from 0 to 1.
    public internal(set) var duck = 0.0, dozy = 0.0, down = 0.0
    public internal(set) var act = Doing.walk, actT = 0.0
    /// How far its nose can reach before it meets a wall, and which way there's more room to turn its head.
    public internal(set) var ahead = 9.0, veer = 0.0
    /// What it's looking at, and what its teeth are about to meet.
    public internal(set) var aim: V3?, hit: V3?
    /// The line of its body on the ground from the tip of the tail to the nose, and how far each point is off the floor.
    public internal(set) var body: [V3]
    public internal(set) var mouth: Agent?, darts: [Dart] = [], flying: [Shot] = [], lorry: Lorry?, crew: [Int] = [], rope = Rope.none, shake = 0.0, eaten: [String] = []
    var ready = false, prey = -1, way = Track([]), pull = 0.0, bitten = Set<Int>(), shots = 0, roped = 0, sent = false, over = false, rear = 0.0, foot = 0.0
    init(_ x: Double, _ z: Double) { self.x = x; self.z = z; body = Tow.laid(x, z, -.pi / 2) }
    func doing(_ a: Doing) { act = a; actT = 0 }
    /// How far away the nearest part of it is.
    func near(_ x: Double, _ z: Double) -> Double { body.reduce(1e9) { min($0, hypot($1.x - x, $1.z - z)) } }
}
/// The land the gym stands on, as far as the middle of the road.
struct Plot: Equatable { static func == (a: Plot, b: Plot) -> Bool { a.x0 == b.x0 && a.x1 == b.x1 && a.z1 == b.z1 && a.gate == b.gate }
    private static var last: (owned: [Bool], here: String, plot: Plot)?
    /// The one round the gym we're in.
    static var here: Plot { if let l = last, l.here == Content.here, l.owned == Content.shared.lot.owned { return l.plot }; let p = Plot(); last = (Content.shared.lot.owned, Content.here, p); return p }
    static let pave = 2.3, road = 6.8; let x0: Double, x1: Double, z1: Double, gate: Double, door: (x: Double, z: Double)
    init() { let b = Gym.bounds, l = Content.shared.lot, e = l.entrance; door = (Double(e.x) + 1, Double(e.z) + 1); x0 = min(b.x0 - 1.5, max(0, b.x0 - 3)); x1 = max(b.x1 + 1.5, min(Double(l.w), b.x1 + 3)); z1 = max(Double(l.h), b.z1 + 12.5); gate = clamp(door.x, x0 + 5, x1 - 5) }
    /// The stretch of road that's shut while it's about.
    var shut: (line: ClosedRange<Double>, x: ClosedRange<Double>) { (z1...z1 + Plot.pave + Plot.road + 1, x0 - 66...x1 + 52) }
    /// The middle of the lane it's collected from.
    var kerbside: Double { z1 + Plot.pave + Plot.road / 2 - 0.5 }
    /// How high the ground is out of doors: down the ramp, across the yard, up on to the pavement and down again into the road.
    func ground(_ x: Double, _ z: Double) -> Double {
        if z > z1 - 0.15 { let k = z - z1; return k < 0.15 ? mix(-0.33, -0.21, (k + 0.15) / 0.3) : k < Plot.pave ? -0.21 : k < Plot.pave + 0.12 ? mix(-0.21, -0.34, (k - Plot.pave) / 0.12) : -0.34 }
        let off = clamp((abs(x - door.x) - 1.9) / 0.35, 0, 1); return -0.33 * max(off, clamp((z - door.z - 0.8) / 2.3, 0, 1))
    }
}
/// A line on the floor.
struct Track { var p: [(x: Double, z: Double)]; init(_ p: [(Double, Double)]) { self.p = p.map { (x: $0.0, z: $0.1) } }
    var length: Double { zip(p, p.dropFirst()).reduce(0) { $0 + hypot($1.1.x - $1.0.x, $1.1.z - $1.0.z) } }
    /// A point part of the way along, and which way the line is going there.
    func along(_ far: Double) -> (x: Double, z: Double, yaw: Double) {
        guard var a = p.first else { return (0, 0, 0) }; var d = far, yaw = 0.0
        for i in p.indices.dropFirst() { let b = p[i], dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz); if l < 1e-6 { continue }; yaw = atan2(dx, dz); if d <= l || i == p.count - 1 { let k = d / l; return (a.x + dx * k, a.z + dz * k, yaw) }; d -= l; a = b }
        return (a.x, a.z, yaw)
    }
    /// With the corners taken off, twice.
    static func round(_ q: [(Double, Double)]) -> Track {
        var p = q; for _ in 0..<2 where p.count > 2 { var o = [p[0]]; for i in 0..<p.count - 1 { let a = p[i], b = p[i + 1], k = min(0.25, 0.9 / max(0.1, hypot(b.0 - a.0, b.1 - a.1))); if i > 0 { o.append((mix(a.0, b.0, k), mix(a.1, b.1, k))) }; if i + 2 < p.count { o.append((mix(b.0, a.0, k), mix(b.1, a.1, k))) } }; o.append(p[p.count - 1]); p = o }; return Track(p)
    }
}

/// Metres of clear floor round every half-metre square. Doorways between rooms count as walls: it's too wide for those.
final class Clearance {
    let nav: Nav, w: Int, h: Int, door = Plot.here.door; private(set) var clear: [Double]; private let bulk: [Bool]
    init(_ s: Sim) {
        nav = s.nav; w = nav.w; h = nav.h; let W = w, H = h, nav = nav; var c = [Double](repeating: 99, count: W * H), b = [Bool](repeating: false, count: W * H)
        for i in 0..<W * H {
            if nav.solid[i] || !Gym.owns(i % W / 2, i / W / 2) { c[i] = 0 }
            if nav.east[i] { c[i] = min(c[i], 0.25); if i % W + 1 < W { c[i + 1] = min(c[i + 1], 0.25) } }; if nav.north[i] { c[i] = min(c[i], 0.25); if i + W < W * H { c[i + W] = min(c[i + W], 0.25) } }
        }
        for e in Content.shared.partitions where e.door == true { for k in 0..<2 { for s in [-1, 0] { let x = e.dir == 1 ? e.x * 2 + s : e.x * 2 + k, z = e.dir == 1 ? e.z * 2 + k : e.z * 2 + s; if x >= 0, z >= 0, x < W, z < H { c[z * W + x] = min(c[z * W + x], 0.2) } } } }
        for q in s.gym.walls { let f = q.frame, a = f.floor(0, 0), d = f.floor(Double(q.width), f.depth); nav.rect(a.x, a.z, d.x, d.z) { b[$0] = true; if f.def.room == true || f.def.landing != nil { c[$0] = 0 } } }; bulk = b
        func low(_ i: Int, _ j: Int, _ d: Double) { if c[j] + d < c[i] { c[i] = c[j] + d } }; let D = 0.5.squareRoot()
        for z in 0..<H { for x in 0..<W { let i = z * W + x; if x > 0 { low(i, i - 1, 0.5) }; if z > 0 { low(i, i - W, 0.5); if x > 0 { low(i, i - W - 1, D) }; if x + 1 < W { low(i, i - W + 1, D) } } } }
        for z in stride(from: H - 1, through: 0, by: -1) { for x in stride(from: W - 1, through: 0, by: -1) { let i = z * W + x; if x + 1 < W { low(i, i + 1, 0.5) }; if z + 1 < H { low(i, i + W, 0.5); if x + 1 < W { low(i, i + W + 1, D) }; if x > 0 { low(i, i + W - 1, D) } } } }
        // the way in is a gap in the wall, so the squares just inside it count as open
        for k in 0..<5 { for s in [-0.25, 0.25] { if let i = nav.at(door.x + s, door.z - 0.25 - Double(k) * 0.5), c[i] > 0 { c[i] = max(c[i], 0.75) } } }; clear = c
    }
    func room(_ x: Double, _ z: Double) -> Double { nav.at(x, z).map { clear[$0] } ?? 0 }
    /// Is this inside the bulk of a climbing wall?
    func inWall(_ x: Double, _ z: Double) -> Bool { nav.at(x, z).map { bulk[$0] && nav.solid[$0] } ?? false }
    /// Is there a thin wall or glass between two places indoors?
    func cut(_ a: (Double, Double), _ b: (Double, Double)) -> Bool { nav.at(a.0, a.1) != nil && nav.at(b.0, b.1) != nil && nav.parted(a.0, a.1, b.0, b.1) }
    /// The same without the steps, and which way is roomier.
    func soft(_ x: Double, _ z: Double) -> (room: Double, x: Double, z: Double) {
        let X = x * 2 - 0.5, Z = z * 2 - 0.5, i = Int(X.rounded(.down)), j = Int(Z.rounded(.down)), u = X - Double(i), v = Z - Double(j); func g(_ a: Int, _ b: Int) -> Double { a < 0 || b < 0 || a >= w || b >= h ? 0 : min(3, clear[b * w + a]) }
        let A = g(i, j), B = g(i + 1, j), C = g(i, j + 1), D = g(i + 1, j + 1); return (mix(mix(A, B, u), mix(C, D, u), v), mix(B - A, D - C, v), mix(C - A, D - B, u))
    }
    /// The least room along a straight line.
    func along(_ a: (Double, Double), _ b: (Double, Double)) -> Double { let n = max(1, Int((hypot(b.0 - a.0, b.1 - a.1) / 0.25).rounded(.up))); var m = 99.0; for i in 0...n { let k = Double(i) / Double(n); m = min(m, room(mix(a.0, b.0, k), mix(a.1, b.1, k))) }; return m }

    struct Flood { var dist: [Double], from: [Int], need: Double, count = 0; func reaches(_ i: Int) -> Bool { dist[i] < 1e8 } }
    /// How far everywhere is from here for something this wide, keeping to the open floor where it can.
    func flood(_ x: Double, _ z: Double, _ need: Double) -> Flood {
        let N = w * h; var f = Flood(dist: [Double](repeating: 1e9, count: N), from: [Int](repeating: -1, count: N), need: need), at = nav.at(x, z)
        if at == nil || clear[at!] < need { var b = 4.0; at = nil; for i in 0..<N where clear[i] >= need { let m = nav.mid(i), d = hypot(m.0 - x, m.1 - z); if d < b { b = d; at = i } } }
        guard let s = at else { return f }; f.dist[s] = 0; var rows: [[Int]] = [[s]], k = 0
        while k < rows.count { var n = 0; while n < rows[k].count { let i = rows[k][n]; n += 1; if Int(f.dist[i] * 4) != k { continue }; let X = i % w, Z = i / w
            for dz in -1...1 { for dx in -1...1 where dx != 0 || dz != 0 { if X + dx < 0 || Z + dz < 0 || X + dx >= w || Z + dz >= h { continue }; let j = i + dz * w + dx; if clear[j] < need { continue }
                let tight = max(0, 1.3 - clear[j]), d = f.dist[i] + (dx != 0 && dz != 0 ? 0.7071 : 0.5) * (1 + 3 * tight * tight); if d < f.dist[j] - 1e-6 { f.dist[j] = d; f.from[j] = i; let b = Int(d * 4); while rows.count <= b { rows.append([]) }; rows[b].append(j) } } } }; k += 1 }
        f.count = f.dist.reduce(0) { $0 + ($1 < 1e8 ? 1 : 0) }; return f
    }
    /// The way there, with the corners rounded off.
    func path(_ f: Flood, _ from: (Double, Double), _ to: (Double, Double)) -> [(Double, Double)] {
        var cells: [Int] = [], i = nav.at(to.0, to.1) ?? -1; while i >= 0, cells.count < w * h { cells.append(i); i = f.from[i] }; cells.reverse()
        var P = cells.map { c -> (Double, Double, Double) in let m = nav.mid(c); return (m.0, m.1, clear[c]) }; if P.isEmpty { return [from] }; P[0] = (from.0, from.1, P[0].2); if P.count > 1 { P[P.count - 1] = (to.0, to.1, P[P.count - 1].2) }
        var out = [(P[0].0, P[0].1)], a = 0; while a < P.count - 1 { var b = a + 1, worst = P[b].2; for j in stride(from: a + 2, to: P.count, by: 1) { worst = min(worst, P[j].2); if along((P[a].0, P[a].1), (P[j].0, P[j].1)) >= min(1.1, worst) - 0.05 { b = j } }; out.append((P[b].0, P[b].1)); a = b }; return out
    }
    /// From the doorway to the first bit of floor with room to look about.
    func lobby() -> [(Double, Double)] {
        for need in [0.75, 0.6, 0.5, 0.35] { let f = flood(door.x, door.z - 0.75, need); var b = -1, top = -1e9; for i in f.dist.indices where f.dist[i] > 1.8 && f.dist[i] < 6.5 { let q: Double = min(1.5, clear[i]) * 2 - abs(f.dist[i] - 3) * 0.5 - abs(nav.mid(i).0 - door.x) * 0.3; if q > top { top = q; b = i } }; if b >= 0 { return Array(Track.round(path(f, (door.x, door.z - 0.75), nav.mid(b))).p.dropFirst().map { ($0.x, $0.z) }) } }
        return [(door.x, door.z - 2.4)]
    }
    /// How far in from the door the way is clear dead ahead: it's too long to go round a corner in the doorway.
    var runway: Double { [4.2, 3.6, 3, 2.4, 1.8].first { along((door.x, door.z - 1.3), (door.x, door.z - $0)) >= 0.7 } ?? 1.2 }
    /// Ways to the door for something this wide, widest first.
    var exits: [Flood] { let k = runway; return [0.9, 0.75, 0.6, 0.5, 0.3].map { flood(door.x, door.z - k, $0) } }
    /// The line from the tip of its tail to the door.
    func towed(_ out: [Flood], _ tip: V3) -> [(Double, Double)]? {
        let k0 = runway, sill = (door.x, door.z - 1.2)
        // with its tail at the door already it goes straight out, not back into the room for a run-up
        if tip.z < door.z - 0.6, tip.z > door.z - k0 - 0.3, abs(tip.x - door.x) < 1.4, along((tip.x, tip.z), sill) > 0.2 { return tip.z < door.z - 1.5 ? [sill] : [] }
        for f in out { var at = nav.at(tip.x, tip.z).flatMap { f.reaches($0) ? $0 : nil }; if at == nil { var b = 2.2; for j in f.dist.indices where f.dist[j] < 1e8 { let m = nav.mid(j), d = hypot(m.0 - tip.x, m.1 - tip.z); if d < b { b = d; at = j } } }; guard let i = at else { continue }; return Array(Track.round(path(f, (door.x, door.z - k0), nav.mid(i))).p.reversed().dropFirst().map { ($0.x, $0.z) }) + [sill] }
        return nil
    }
    /// Eased away from anything solid.
    func clearOf(_ x: Double, _ z: Double, _ r: Double) -> (Double, Double) {
        guard let k = nav.at(x, z) else { return (x, z) }; var px = 0.0, pz = 0.0; for dz in -1...1 { for dx in -1...1 { let i = k % w + dx, j = k / w + dz; if i < 0 || j < 0 || i >= w || j >= h || !nav.solid[j * w + i] { continue }
            let x0 = Double(i) * 0.5, z0 = Double(j) * 0.5, cx = clamp(x, x0, x0 + 0.5), cz = clamp(z, z0, z0 + 0.5), ex = x - cx, ez = z - cz, d = hypot(ex, ez); if d >= r { continue }; if d > 1e-4 { px += ex / d * (r - d); pz += ez / d * (r - d) } else { let m = nav.mid(j * w + i), g = max(1e-3, hypot(x - m.0, z - m.1)); px += (x - m.0) / g * r; pz += (z - m.1) / g * r } } }
        let l = hypot(px, pz), m = l > r ? r / l : 1; return (x + px * m, z + pz * m)
    }
}
/// It, on the end of a rope: tail first, and every part of it follows the part in front.
struct Tow {
    var body: [V3], x: Double, z: Double, yaw: Double, pull = 0.0, way: Track
    static func laid(_ x: Double, _ z: Double, _ yaw: Double) -> [V3] { var d = -Beast.reach; return ([0] + Beast.links).enumerated().map { i, l in d += i == 0 ? 0 : l; return V3(x + sin(yaw) * d, 0, z + cos(yaw) * d) } }
    mutating func drag(_ f: Clearance) {
        let hip = Beast.hip, sill = f.door.z - 0.3, t = way.along(pull); body[0].x = t.x; body[0].z = t.z; var px = -sin(t.yaw), pz = -cos(t.yaw), d = 0.0
        for i in 1..<body.count {
            let q = body[i - 1], L = Beast.links[i - 1], was = body[i].z; var p = body[i]; d += L; var dx = p.x - q.x, dz = p.z - q.z; let l = max(1e-9, hypot(dx, dz)); dx /= l; dz /= l; let w = smooth((pull - d) / 0.8 + 1)
            // once a part reaches the line it's being pulled along it stays on it, so nothing clips the door frame
            if w > 0 { let o = way.along(max(0, pull - d)); var ox = o.x - q.x, oz = o.z - q.z; let m = hypot(ox, oz); if m > 0.1 { ox /= m; oz /= m; dx += (ox - dx) * w; dz += (oz - dz) * w; let n = max(1e-9, hypot(dx, dz)); dx /= n; dz /= n } }
            // its head flops round anything solid rather than going through it
            if i > hip { let ux = dx, uz = dz; func bad(_ a: Double) -> Bool { let c = cos(a), s = sin(a), ex = q.x + (ux * c + uz * s) * (L + 0.15), ez = q.z + (uz * c - ux * s) * (L + 0.15); return f.inWall(ex, ez) || f.inWall((ex + q.x) / 2, (ez + q.z) / 2) || f.cut((q.x, q.z), (ex, ez)) }
                if bad(0) { for k in 1..<26 { let e = Double(k) * 0.05, a = !bad(e) ? e : !bad(-e) ? -e : 0; if a != 0 { let c = cos(a), s = sin(a); dx = ux * c + uz * s; dz = uz * c - ux * s; break } } } }
            if i > 1 { let a = clamp(atan2(pz * dx - px * dz, px * dx + pz * dz), -0.75, 0.75), c = cos(a), s = sin(a); dx = px * c + pz * s; dz = pz * c - px * s }; p.x = q.x + dx * L; p.z = q.z + dz * L
            // it slides off the corners of things
            for _ in 0..<3 where i > 2 && p.z < sill { let g = f.soft(p.x, p.z), m = min(0.75, Beast.girth[i]) - g.room, l = hypot(g.x, g.z); if m <= 0 || l < 1e-3 { break }; dx = p.x + g.x / l * m * 0.6 - q.x; dz = p.z + g.z / l * m * 0.6 - q.z; let n = max(1e-9, hypot(dx, dz)); dx /= n; dz /= n; p.x = q.x + dx * L; p.z = q.z + dz * L }
            // and it only leaves by the door, not through the wall beside it
            if was < sill + 0.3, p.z > sill - 0.15, abs(p.x - f.door.x) > 0.85 { p.z = sill - 0.15; let o = p.z - q.z; if abs(o) < L { p.x = q.x + (p.x < q.x ? -1 : 1) * (L * L - o * o).squareRoot() }; dx = (p.x - q.x) / L; dz = o / L }
            body[i] = p; px = dx; pz = dz
        }
        let h = body[hip], a = body[hip + 1], b = body[hip - 1]; x = h.x; z = h.z; yaw = atan2(a.x - b.x, a.z - b.z)
    }
}

extension Sim {
    typealias Step = (Double) -> Bool
    public static let recovery = "Big Lizard Recovery"; static let darts = 5
    /// How high the floor, the ramp, the yard, the pavement or the road is somewhere.
    public func ground(_ x: Double, _ z: Double) -> Double { within(x, z) ? nav.floor(x, z) : Plot.here.ground(x, z) }

    // ---------------------------------------------------------------- moving about
    private func tread(_ r: Lizard, _ far: Double) {
        let was = r.gait.rounded(.down); r.gait += far / (0.75 + 0.4 * smooth(r.speed / 1.2) + 0.6 * smooth((r.speed - 2.6) / 2)); let now = r.gait.rounded(.down); if now == was { return }
        let s: Double = (now.truncatingRemainder(dividingBy: 2) == 0 ? -1 : 1) * 0.42, x = r.x + cos(r.yaw) * s + sin(r.yaw) * 0.4, z = r.z - sin(r.yaw) * s + cos(r.yaw) * 0.4; noise("stomp", x, z); trouble?.puff(.step, x, ground(x, z) + 0.06, z); r.shake = max(r.shake, r.speed > 3 ? 0.5 : 0.35)
    }
    private func noise(_ s: String, _ x: Double, _ z: Double) { if sounds.count < 24 { sounds.append((s, x, z)) } }
    /// Turn on the spot.
    private func swivel(_ r: Lizard, _ rate: Double = 1.5, _ to: @escaping () -> Double) -> Step {
        var w = 0.0, t = 0.0; return { [unowned self] dt in let d = turnBetween(r.yaw, to()); t += dt; if t > 6 || abs(d) <= 0.04 { return true }; w = damp(w, clamp(d * 3, -rate, rate), 7, dt); r.yaw += w * dt; tread(r, abs(w) * dt * 0.75); return false }
    }
    /// Along a line of points, turning like something with a long tail does. The line is worked out as it sets off.
    private func stomp(_ r: Lizard, _ fast: Double, stop: Bool = true, until: @escaping () -> Bool = { false }, _ line: @escaping () -> Track) -> Step {
        var p: [(x: Double, z: Double)]?, i = 0, w = 0.0, t = 0.0, ending = -1.0
        return { [unowned self] dt in
            if p == nil { p = line().p }; let P = p!, n = P.count; if n == 0 { return true }
            if ending >= 0 { if ending >= 0.25 { r.speed = 0; return true }; ending += dt; r.speed = damp(r.speed, 0, 14, dt); r.x += sin(r.yaw) * r.speed * dt; r.z += cos(r.yaw) * r.speed * dt; return false }
            func done() -> Bool { if stop { ending = 0; return false }; return true }
            t += dt; if t > 45 || until() { return done() }; while i < n - 1, hypot(P[i].x - r.x, P[i].z - r.z) < 0.9 { i += 1 }
            let dx = P[i].x - r.x, dz = P[i].z - r.z, d = hypot(dx, dz), last = i == n - 1; if last, d < 0.18 || (d < 0.7 && dx * sin(r.yaw) + dz * cos(r.yaw) < 0) { return done() }
            let err = turnBetween(r.yaw, atan2(dx, dz)), e = abs(err), sharp = e > 0.95; w = damp(w, clamp(err * 3.4, -1.9, 1.9) * (last && d < 0.5 ? d * 2 : 1), 9, dt); r.yaw += w * dt
            var left = d; if i < n - 1 { for k in i..<n - 1 { left += hypot(P[k + 1].x - P[k].x, P[k + 1].z - P[k].z) } }
            let v: Double = sharp ? 0 : fast * (1 - 0.62 * smooth(e / 0.95)) * (stop ? clamp(left / 1.4, 0.22, 1) : 1); r.speed = damp(r.speed, v, sharp ? 6 : 3.2, dt)
            r.x += sin(r.yaw) * r.speed * dt; r.z += cos(r.yaw) * r.speed * dt; tread(r, r.speed * dt + (sharp ? abs(w) * dt * 0.75 : 0)); return false
        }
    }
    private func during(_ r: Lizard, _ a: Lizard.Doing, _ sec: Double, _ cues: [(Double, () -> Void)] = []) -> Step {
        var t = -1.0, k = 0; return { dt in if t < 0 { t = 0; r.doing(a) } else { t += dt }; while k < cues.count, t >= cues[k].0 { cues[k].1(); k += 1 }; if t < sec { return false }; while k < cues.count { cues[k].1(); k += 1 }; r.doing(.walk); return true }
    }
    private func roar(_ r: Lizard) -> Step { during(r, .roar, 2.5, [(0.42, { [unowned self] in noise("roar", r.x, r.z); r.shake = 1 }), (1, { r.shake = max(r.shake, 0.8) })]) }
    /// The body follows the hips round: ahead of them it's straight, behind them it trails like a rope with some spring in it.
    private func trail(_ r: Lizard, _ f: Clearance?, _ dt: Double) {
        let hip = Beast.hip, s = sin(r.yaw), c = cos(r.yaw), most = 4.5 * dt; var b = r.body; let was = (0..<hip).map { atan2(b[$0].x - b[$0 + 1].x, b[$0].z - b[$0 + 1].z) }; b[hip] = V3(r.x, 0, r.z); var d = 0.0
        for i in hip + 1..<b.count { d += Beast.links[i - 1]; b[i] = V3(r.x + s * d, 0, r.z + c * d) }
        var px = -s, pz = -c; for i in stride(from: hip - 1, through: 0, by: -1) {
            let q = b[i + 1], L = Beast.links[i]; var dx = b[i].x - q.x, dz = b[i].z - q.z; let l = max(1e-9, hypot(dx, dz)); dx /= l; dz /= l
            // it bends only so far at each joint, and straightens out when nothing is pulling on it
            let a = clamp(atan2(px * dz - pz * dx, px * dx + pz * dz), -0.42, 0.42) * exp(-0.7 * dt), ca = cos(a), sa = sin(a); dx = px * ca - pz * sa; dz = pz * ca + px * sa; var p = V3(q.x + dx * L, 0, q.z + dz * L)
            if i < hip - 1, let f { let e = f.clearOf(p.x, p.z, 0.32 - 0.03 * Double(hip - i)); if e.0 != p.x || e.1 != p.z, within(e.0, e.1) { let k = 1 - exp(-7 * dt); dx = mix(p.x, e.0, k) - q.x; dz = mix(p.z, e.1, k) - q.z; let m = max(1e-9, hypot(dx, dz)); dx /= m; dz /= m; p = V3(q.x + dx * L, 0, q.z + dz * L) } }
            // however it got pushed, it swings there: it doesn't jump
            let g = turnBetween(was[i], atan2(dx, dz)); if abs(g) > most { let n = was[i] + (g < 0 ? -most : most); dx = sin(n); dz = cos(n); p = V3(q.x + dx * L, 0, q.z + dz * L) }; b[i] = p; px = dx; pz = dz
        }; r.body = b
    }

    // ---------------------------------------------------------------- walls to bite and people to eat
    private struct Mouthful { var id: Int, u: Double, s: Double, p: V3, n: V3, x: Double, z: Double, score: Double }
    private func mouthfuls(_ f: Clearance, _ g: Clearance.Flood) -> [Mouthful] {
        var out: [Mouthful] = []; for w in gym.walls where tasty(w) && w.closed == nil && w.bare != true {
            let F = w.frame, W = Double(w.width), holds = w.routes.flatMap { r in r.holds.enumerated().filter { !$1.isVolume && r.broken?.contains($0) != true }.map(\.element) }
            for u in stride(from: 0.7, through: W - 0.6, by: 0.4) { for y in [1.75, 2.3, 2.8] {
                let s = min(F.shape.length - 0.4, y), near = holds.reduce(0) { $0 + (hypot($1.u - u, $1.s - s) < 0.5 ? 1 : 0) }; if near < 2 { continue }; let p = F.point(u, s), n = F.outward(u, s), l = hypot(n.x, n.z); if l < 0.5 { continue }
                for (side, back) in [(0.0, 2.75), (0.5, 2.7), (-0.5, 2.7), (0, 3.1)] { let a = atan2(n.x, n.z) + side, x = p.x + sin(a) * back, z = p.z + cos(a) * back; guard let i = f.nav.at(x, z), g.reaches(i), f.clear[i] >= g.need else { continue }
                    out.append(Mouthful(id: w.id, u: u, s: s, p: p, n: n, x: x, z: z, score: Double(near) * 0.6 + dice.roll() * 3 - g.dist[i] * 0.05 - abs(side) * 2)); break }
            } }
        }; return out.sorted { $0.score > $1.score }
    }
    /// Teeth meet plywood: the holds there go everywhere, and every route that used them needs setting again.
    private func chomp(_ r: Lizard, _ q: Mouthful) {
        guard gym.walls.contains(where: { $0.id == q.id }) else { return }; let tints = Content.shared.holdColors.map { Town.light($0.value) }; var bits = (0..<7).map { [F3(0.72, 0.48, 0.21), F3(0.58, 0.35, 0.13), F3(0.85, 0.64, 0.35)][$0 % 3] }; let seed = dice.int(0, 999999)
        hurt(q.id) { w in for j in w.routes.indices { var b = w.routes[j].broken ?? []; for (i, h) in w.routes[j].holds.enumerated() where !h.isVolume && !b.contains(i) && hypot(h.u - q.u, h.s - q.s) < 0.52 { b.append(i); bits.append(tints[w.routes[j].color % tints.count]) }; if !b.isEmpty { w.routes[j].broken = b } }
            w.bites = (w.bites ?? []) + [Bite(u: q.u, s: q.s, seed: seed)]; w.condition = clamp(w.condition - 0.05, 0.1, 1) }
        r.bitten.insert(q.id); noise("crunch", q.p.x, q.p.z); r.shake = 0.7; let l = max(1e-6, hypot(q.n.x, q.n.z)); trouble?.puff(.chips, q.p.x, q.p.y, q.p.z, q.n.x / l, q.n.z / l, bits); trouble?.puff(.smash, q.p.x, q.p.y - 0.2, q.p.z, q.n.x / l, q.n.z / l)
        // anybody whose holds have just gone comes down
        for a in agents { if let c = a.climb, c.wall == q.id, let w = gym.walls.first(where: { $0.id == q.id }), w.routes.contains(where: { $0.id == c.route.id && $0.broken != nil }) { c.bail() } }
    }
    private func biteWall(_ r: Lizard, _ q: Mouthful) -> [Step] { [swivel(r) { atan2(q.p.x - r.x, q.p.z - r.z) }, Script.once { r.aim = q.p; r.hit = q.p }, during(r, .bite, 1.75, [(0.62, { [unowned self] in chomp(r, q) })]), Script.once { r.hit = nil; r.aim = nil }] }
    /// Grown-ups who came by themselves. Never children, friends, the team, or anybody who's here with a group.
    private func grown(_ a: Agent) -> Bool { guard let p = person(a.person), p.age >= 18, !p.friend, a.worker == nil, a.part == nil, !a.guest, !a.pupil, !a.lesson else { return false }; return startled(a) }
    /// The nearest one it can get its nose to.
    private func snack(_ f: Clearance, _ g: Clearance.Flood) -> (a: Agent, x: Double, z: Double)? {
        var best: (Agent, Double, Double)?, top = 1e9; for a in agents where grown(a) && !a.flight.isEmpty && a.y < nav.floor(a.x, a.z) + 0.3 { for k in 0..<12 { let q = Double(k) / 12 * 2 * .pi, x = a.x + sin(q) * 2.55, z = a.z + cos(q) * 2.55; guard let i = f.nav.at(x, z), g.reaches(i), f.clear[i] >= g.need, f.along((x, z), (a.x, a.z)) >= 0.2, !f.cut((x, z), (a.x, a.z)) else { continue }; let d = g.dist[i] + dice.roll() * 2; if d < top { top = d; best = (a, x, z) } } }
        return best.map { (a: $0.0, x: $0.1, z: $0.2) }
    }
    private func eat(_ r: Lizard, _ a: Agent) -> [Step] {
        func here() -> Bool { agents.contains { $0 === a } && a.held == nil && a.visible }
        return [swivel(r, 2.2) { atan2(a.x - r.x, a.z - r.z) }, Script.once { r.hit = V3(a.x, a.y + 0.95, a.z); r.aim = r.hit }, during(r, .snap, 0.95, [(0.52, { [unowned self] in guard here(), hypot(a.x - r.x, a.z - r.z) < 3.6 else { return }; r.mouth = a; a.path = []; a.home = nil; a.rush = false; a.speed = 0; a.task = "Being eaten by a T. rex"; a.flight = [.wait("munched0", 99, { _, _ in false }, { _, _, _ in })]; noise("chomp", a.x, a.z); noise("scream", a.x, a.z); r.shake = 0.4 })]), { [unowned self, unowned r] _ in
            r.hit = nil; r.aim = nil; guard r.mouth != nil, let S = trouble?.rexScript else { return true }; var l = [during(r, .gulp, 3.1, [(2.15, { [unowned self] in swallow(r); noise("gulp", r.x, r.z) })])]
            if dice.chance(0.6) { l.append(during(r, .burp, 1.15, [(0.4, { [unowned self] in noise("burp", r.x, r.z); trouble?.puff(.chalk, r.x + sin(r.yaw) * Beast.nose, 2.7, r.z + cos(r.yaw) * Beast.nose, sin(r.yaw), cos(r.yaw)) })])) }; S.now(l); return true }]
    }
    private func swallow(_ r: Lizard) {
        guard let a = r.mouth else { return }; r.mouth = nil; r.prey = -1; free(a); a.visible = false; a.flight = []; a.todo = []; let id = a.person; a.person = nil; guard let p = person(id) else { return }
        r.eaten.append(p.name); gym.people.removeAll { $0.id == p.id }; if gym.life.critic == p.id { gym.life.critic = nil }; fame(-0.04); gym.life.wreck.eaten += 1
    }

    // ---------------------------------------------------------------- the visit from beginning to end
    func startRex() -> Bool {
        let p = Plot.here, r = Lizard(p.x1 + 34, p.z1 + Plot.pave + 1.9), T = begin(.rex, "Something is coming down the road", p.gate, p.z1); T.rex = r; T.menace = Menace(x: r.x, z: r.z, near: 6.5, what: "a T. rex", all: true); r.gait = 0
        // the road is shut: people on their way over either wait or think better of it
        let now = gym.minute; for i in arrivals.indices.reversed() where arrivals[i].minute <= now + 130 { if dice.chance(0.55) { arrivals[i].minute = now + 130 + (arrivals[i].minute - now) * 0.5 } else { arrivals.remove(at: i) } }; arrivals.sort { $0.minute < $1.minute }
        let S = Script(rampage(T, r, p)); T.rexScript = S; T.scripts.append(S); return true
    }
    /// Pay to have it taken away, or hope.
    private func offer() -> Standoff {
        let base = callOut(), odds = [0.35, 0.45, 1.0], team = Sim.recovery
        return Standoff(self, .rex, bill: "Emergencies") { n in Standoff.Round(title: ["There’s a T. rex in your gym", "It’s still here", "It has started to look at home"][n], body: ["\(team) can come and take it away, or you can hope it gets bored. It eats people and bites holds off the walls for as long as it’s here.", "\(team) say they’re very busy today, so it’s going to cost more now.", "\(team) have seen the photos. The price has gone up again."][n], price: round50(base * [1, 1.6, 2.4][n]), chance: odds[n], pay: "Call \(team)", payDetail: "Four people, a lorry and a very large dart gun. They’re on their way as soon as you say so.", wait: "Wait it out", waitDetail: n < 2 ? "Free. About a \(Int(odds[n] * 100))% chance it wanders off by itself in the next couple of hours." : "Free. It’s nearly full, so it will go this time, but not before it’s ready.") }
    }
    private func rampage(_ T: Trouble, _ r: Lizard, _ p: Plot) -> [Step] {
        let e = p.door; var l: [Step] = []
        // ---------- something is coming
        for k in [0.25, 0.4, 0.6] { l += [Script.pause(0.95), Script.once { [unowned self] in noise("rumble", r.x, r.z); r.shake = k; for a in agents where a.visible && a.climb == nil && dice.chance(0.35) && pops.count < 12 { pops.append((a.x, a.y + 1.95, a.z, "?")) } }] }
        let way: [(Double, Double)] = [(p.gate + 2.2, p.z1 + Plot.pave + 1.7), (p.gate + 0.4, p.z1), (p.gate, p.z1 - 2.5)]
        l += [Script.once { r.aim = V3(e.x, 2, e.z) }, stomp(r, 6.4) { Track.round([(r.x, r.z), (p.gate + 9, r.z)] + way) }, Script.once { [unowned self, unowned T] in tell(.bad, "A T. rex has got in through the gate", "Everybody stay calm. It can smell chalk.", x: r.x, z: r.z); T.menace?.alarm = true; T.note = "It can smell chalk"; r.stage = .coming }, swivel(r) { atan2(e.x - r.x, e.z - r.z) }, roar(r),
              Script.once { [unowned self] in r.stage = .rampage; announce(dice.pick(["Would the owner of a large green lizard please come to reception.", "This is not a drill. Please make your way calmly towards anywhere else.", "A reminder that all visitors must sign in at reception. All visitors."])) }]
        // ---------- in through the door
        l += [stomp(r, 2.6) { [unowned self] in Track.round([(r.x, r.z), (e.x, e.z + 6.5), (e.x, e.z + 3), (e.x, e.z + 1), (e.x, e.z - 0.6)] + room().lobby()) }, Script.once { r.aim = nil }, roar(r)]
        l.append { [unowned self, unowned T] _ in roam(T, r, p); return true }; return l
    }
    /// The floor as it is now: a gym can change while it's here.
    private func room() -> Clearance { if let f = trouble?.clearance, trouble?.laid == plans { return f }; let f = Clearance(self); trouble?.clearance = f; trouble?.laid = plans; return f }
    /// The widest berth that still lets it get about.
    private func reach(_ r: Lizard, _ f: Clearance) -> Clearance.Flood { for need in [0.75, 0.6] { let g = f.flood(r.x, r.z, need); if g.count > 130 { return g } }; return f.flood(r.x, r.z, 0.5) }
    /// A bit of this and a bit of that, until somebody comes for it or it has had enough.
    private func roam(_ T: Trouble, _ r: Lizard, _ p: Plot) {
        let deal = offer(), crowd = agents.reduce(0) { $0 + (grown($1) ? 1 : 0) }, first = clamp((Double(crowd) * 0.18).rounded(), Double(min(2, crowd)), 5); var bites = 0, n = 0, walls: [Int] = []; T.note = "Helping itself"
        // pay and they set off, whatever it happens to be doing
        T.run([{ [unowned self, unowned T] _ in switch deal.step(self) { case .waiting: if gym.minute > Sim.shut - 40 { deal.end(.gone, self); return true }; return false; case .gone: return true; case .paid: r.sent = true; r.called = r.t; T.note = "\(Sim.recovery) are on their way"; tell(.info, "\(Sim.recovery) are on their way", "They’ve asked you to keep it away from the biscuits."); fetch(T, r, p); return true } }])
        guard let S = T.rexScript else { return }; var more: Step!
        // potter about, have a sniff at something and now and then shout
        func potter() { let f = room(), g = reach(r, f); var to = -1, top = -1e9; for _ in 0..<60 { let i = dice.int(0, g.dist.count - 1); if !g.reaches(i) || g.dist[i] < 3 { continue }; let q = min(1.6, f.clear[i]) - abs(g.dist[i] - 9) * 0.08 + dice.roll(); if q > top { top = q; to = i } }
            var l: [Step] = []; if to >= 0 { let m = f.nav.mid(to), w = Track.round(f.path(g, (r.x, r.z), m)); l.append(stomp(r, 2.1, until: { deal.state != .waiting }) { w }) }; l.append { [unowned self] _ in if deal.state != .waiting { return true }; S.now(dice.chance(0.3) ? [roar(r)] : [during(r, .sniff, 1.8), during(r, .walk, dice.range(1, 4))]); return true }; S.now(l + [more]) }
        more = { [unowned self, unowned T] _ in
            // once they've parked it's time to find somewhere to be found
            if deal.state == .gone { bored(T, r, p); return true }; if r.sent && (!r.crew.isEmpty || r.t - r.called > 40) { lieDown(T, r); return true }; defer { n += 1 }
            // the longer it stays the more it gets through, but it does slow down
            let menu = Int(first) + deal.round * 2, most = 5 + deal.round * 3; if r.eaten.count >= menu && bites >= most || n > 9 && n % 2 == 1 { potter(); return true }; let f = room(), g = reach(r, f), roars: [Step] = n == 2 ? [roar(r)] : []
            if r.eaten.count < menu, n % 2 == 0 || bites >= most {
                if let q = snack(f, g) { r.prey = q.a.id; freeze(q.a); r.aim = V3(q.a.x, q.a.y + 1.2, q.a.z); let a = q.a, w = Track.round(f.path(g, (r.x, r.z), (q.x, q.z)))
                    S.now([stomp(r, 3) { w }, { [unowned self] _ in r.aim = nil; let d = hypot(a.x - r.x, a.z - r.z); if agents.contains(where: { $0 === a }), grown(a), d < 3.4, d > 1.6 { S.now(eat(r, a) + [Script.once { r.prey = -1 }]) } else { r.prey = -1 }; return true }] + roars + [more]); return true }
                if bites >= most { potter(); return true }
            }
            if bites < most {
                let l = mouthfuls(f, g).filter { q in !agents.contains { $0.climb?.wall == q.id || hypot($0.x - q.p.x, $0.z - q.p.z) < 1 && $0.y > 0.7 } }; guard let q = l.first(where: { !walls.contains($0.id) && walls.count < 3 }) ?? l.first else { potter(); return true }
                walls.append(q.id); let w = Track.round(f.path(g, (r.x, r.z), (q.x, q.z))); bites += 1; var s = [stomp(r, 2.7) { w }] + biteWall(r, q)
                s.append { [unowned self] _ in if bites < most, dice.chance(0.75), let o = l.first(where: { $0.id == q.id && hypot($0.u - q.u, $0.s - q.s) > 0.75 && hypot($0.x - r.x, $0.z - r.z) < 1.4 }) { bites += 1; S.now(biteWall(r, o)) }; return true }; S.now(s + roars + [more]); return true
            }
            S.now(roars + [more]); return true
        }; S.now([more])
    }
    /// Keep very still. Or film it, for some reason.
    private func freeze(_ a: Agent) {
        a.path = []; a.rush = false; a.speed = 0; let id = a.id; a.flight = [.wait(id % 3 == 0 ? "phone0" : "cower0", 60, { s, a in guard let r = s.trouble?.rex, r.prey == id else { return true }; a.face(r.x, r.z); return false }, { s, a, _ in if s.trouble?.menace?.alarm == true { a.flight = []; let b = a.home; s.flee(a); if let b { a.home = b } } })]; if let b = a.home { homeward(a, b) }
    }
    /// Out the way it came and off down the road.
    private func bored(_ T: Trouble, _ r: Lizard, _ p: Plot) {
        guard let S = T.rexScript else { return }; let e = p.door, f = room(); T.note = "It has had enough"; T.done = true; var told = false
        S.now([during(r, .sniff, 1.8), roar(r), stomp(r, 2.7, stop: false) { [unowned self] in
            r.stage = .off; let k = [4.2, 3.6, 3, 2.4].first { f.along((e.x, e.z - 1), (e.x, e.z - $0)) >= 0.5 } ?? 1.8, g = [0.75, 0.6, 0.5].map { f.flood(r.x, r.z, $0) }.first { q in q.dist.indices.contains { q.reaches($0) && hypot(f.nav.mid($0).0 - e.x, f.nav.mid($0).1 - (e.z - 2.2)) < 1 } }; _ = self
            return Track.round((g.map { f.path($0, (r.x, r.z), (e.x, e.z - k)) } ?? [(r.x, r.z)]) + [(e.x, e.z - 1), (e.x, e.z + 1), (e.x, e.z + 3.5)])
        }, Script.once { [unowned self, unowned T] in T.menace?.alarm = false; tell(.good, "It’s going", "It has had enough of climbing, and it’s off down the road.", x: r.x, z: r.z) }, stomp(r, 6.2, stop: false, until: { [unowned self] in if !told, r.x < p.gate - 12 { told = true; farewell(r) }; return r.x < p.x0 - 44 }) {
            let z = p.z1 + Plot.pave + 1.9; return Track.round([(r.x, r.z), (e.x, e.z + 6.5), (p.gate, p.z1 - 2.5), (p.gate - 0.4, p.z1), (p.gate - 2.6, p.z1 + Plot.pave + 1.4), (p.gate - 9, z), (p.x0 - 48, z)])
        }, Script.once { [unowned self, unowned T] in if !told { farewell(r) }; T.over = true }])
    }
    /// Somewhere open enough to lie down in full length, pointing away from the way out. There's a lot to weigh up, so it has a sniff round while it decides.
    private func lieDown(_ T: Trouble, _ r: Lizard) {
        guard let S = T.rexScript else { return }; let f = room(), g = reach(r, f), home = f.flood(f.door.x, f.door.z - 1.5, g.need), cells = g.dist.indices.filter { g.reaches($0) && f.clear[$0] >= g.need }, out = f.exits; typealias Bed = (x: Double, z: Double, yaw: Double, score: Double); var list: [Bed] = [], at = 0, few: [Bed]?, k = 0, best: Bed?, top = -1e9, sway = 0.0, hitFloor = false, wait = 0.0
        r.doing(.sniff)
        S.now([{ [unowned self] _ in
            if at < cells.count { for i in cells[at..<min(cells.count, at + 90)] { let (x, z) = f.nav.mid(i); for q in 0..<8 { let yaw = Double(q) / 8 * 2 * .pi, s = bed(f, x, z, yaw), j = f.nav.at(x - sin(yaw) * 2, z - cos(yaw) * 2), tail: Double = j.map { home.dist[$0] < 1e8 ? home.dist[$0] : 40 } ?? 40; var v: Double = s * 6 + min(1.6, f.clear[i]) - tail * 0.12; v += (home.dist[i] - min(tail, 60) > 0.8 ? 0.7 : 0) - g.dist[i] * 0.02; list.append((x, z, yaw, v)) } }; at += 90; if at % 900 == 0 || at >= cells.count { list.sort { $0.score > $1.score }; if list.count > 80 { list.removeLast(list.count - 80) } }; if r.actT > 1.8 { r.doing(.sniff) }; return false }
            // of the best few, the one they can drag it out of without knocking over the reception desk
            if few == nil { var l: [Bed] = []; for b in list where l.count < 24 && !l.contains(where: { hypot($0.x - b.x, $0.z - b.z) < 0.8 && abs($0.yaw - b.yaw) < 0.1 }) { l.append(b) }; few = l; return false }
            if k < few!.count { let b = few![k], v = b.score - scrape(f, out, b.x, b.z, b.yaw) * 4; k += 1; if v > top { top = v; best = b }; return false }
            r.doing(.walk); return true
        }, stomp(r, 2.7) { let b = best ?? (r.x, r.z, r.yaw, 0); return Track.round(f.path(g, (r.x, r.z), (b.x, b.z))) }, Script.once { r.stage = .crew }, swivel(r) { best?.yaw ?? r.yaw }, Script.once { r.ready = true },
        // it notices them about when they notice it
        { [unowned self] dt in wait += dt; if !r.darts.isEmpty || !r.flying.isEmpty || wait > 60 { return true }; let c = agents.first { $0.id == r.crew.first }; r.aim = c.flatMap { within($0.x, $0.z) ? V3($0.x, 1.5, $0.z) : nil }; if r.act == .walk, wait > 3, (wait / 5).rounded(.down) != ((wait - dt) / 5).rounded(.down) { r.doing(.sniff) }; if r.act == .sniff, r.actT > 1.8 { r.doing(.walk) }; return false },
        during(r, .sting, 0.55), roar(r), { dt in if r.act == .sting, r.actT > 0.55 { r.doing(.walk) } else if r.act == .walk, r.actT > 0.5, r.darts.count < Sim.darts { r.doing(.sting) }; return r.darts.count >= Sim.darts || r.t - r.called > 150 },
        // ---------- goodnight
        { [unowned self] dt in if sway == 0 { r.doing(.sway) }; sway += dt; r.dozy = min(1, r.dozy + dt / 3.4); tread(r, 0.32 * dt); return sway > 4.2 },
        { [unowned self, unowned T] dt in if r.act != .fall { r.doing(.fall); r.aim = nil; noise("groan", r.x, r.z) }; r.down = smooth(r.actT / 1.15)
            if !hitFloor, r.actT > 1 { hitFloor = true; noise("flump", r.x, r.z); r.shake = 1; for k in 0..<6 { let q = r.body[Beast.hip - 2 + k]; T.puff(.smash, q.x, 0.15, q.z, k % 2 == 0 ? -1 : 1, 0) } }; return r.actT >= 2.1 },
        Script.once { [unowned self, unowned T] in r.down = 1; r.stage = .asleep; r.doing(.sleep); T.menace?.alarm = false; r.speed = 0; T.note = "It’s fast asleep"; tell(.good, "It’s asleep", "\(Sim.recovery) have put enough in it to send off a bus. They would like to get it on the lorry before it wakes up.", x: r.x, z: r.z); gather(r) }])
    }
    private func bed(_ f: Clearance, _ x: Double, _ z: Double, _ yaw: Double) -> Double {
        let s = sin(yaw), c = cos(yaw); var q = 0.0; for (d, w) in [(-3.4, 0.2), (-2.6, 0.3), (-1.6, 0.45), (-0.7, 0.65), (0.6, 0.8), (1.3, 0.75), (2, 0.7), (2.8, 0.6)] { let m = f.room(x + s * d, z + c * d); q += min(0, m - w); if m < 0.1 { q -= 0.8 } }
        if f.cut((x, z), (x + s * 1.9, z + c * 1.9)) || f.cut((x + s * 1.9, z + c * 1.9), (x + s * 3.2, z + c * 3.2)) { q -= 4 }; for d in [1.4, 2, 2.6, 3.3] where f.inWall(x + s * d, z + c * d) { q -= 1.5 }; return q
    }
    /// How much it would bump into on the way to the door from here.
    private func scrape(_ f: Clearance, _ out: [Clearance.Flood], _ x: Double, _ z: Double, _ yaw: Double) -> Double {
        let body = Tow.laid(x, z, yaw), e = f.door; guard let way = f.towed(out, body[0]) else { return 9 }; var t = Tow(body: body, x: x, z: z, yaw: yaw, way: Track.round([(body[0].x, body[0].z)] + way + [(e.x, e.z + 1), (e.x, e.z + 9)])), bump = 0.0, n = 0
        while n < 200, t.body[Beast.hip + 2].z < e.z { n += 1; t.pull += 0.25; t.drag(f); let b = t.body; for i in 3..<b.count where b[i].z < e.z - 0.9 { bump += max(0, Beast.girth[i] - f.room(b[i].x, b[i].z)) * 0.25 }; for i in 5..<b.count - 1 where abs(b[i].x - e.x) > 0.8 && f.cut((b[i].x, b[i].z), (b[i + 1].x, b[i + 1].z)) { bump += 0.35 } }; return bump
    }

    // ---------------------------------------------------------------- the people who come and get it
    private func fetch(_ T: Trouble, _ r: Lizard, _ p: Plot) {
        let z = p.kerbside, park = p.gate - 8.6, e = p.door; var near = false, t = 0.0, f: Clearance!, total = 0.0, ramp = 0.0, v = 0.0, k = 0.0, quiet = false
        T.run([Script.pause(5), Script.once { [unowned self] in r.lorry = Lizard.Lorry(x: p.x1 + 46, z: z, yaw: -.pi / 2, v: 11); noise("horn", p.gate, z) }, { [unowned self] dt in
            guard var L = r.lorry else { return true }; let d = L.x - park; L.v = min(L.v, max(0.25, (2 * 3.2 * max(0, d)).squareRoot())); L.x = max(park, L.x - L.v * dt); if !near, d < 14 { near = true; noise("brakes", L.x, z) }; let there = L.x <= park + 0.02; if there { L.v = 0 }; r.lorry = L; return there
        }, Script.once { [unowned self, unowned T] in tell(.info, "\(Sim.recovery) are here", "Four people, one lorry and a very large dart gun.", x: p.gate, z: p.z1); T.note = "\(Sim.recovery) are here"
            for i in 0..<4 { let a = bring("recovery", "One of \(Sim.recovery)", park - 3.2 - (i > 1 ? 1 : 0), z + (i % 2 == 1 ? 1.65 : -1.65), pace: 2.3); a.variant = i; a.armed = i < 2; a.yaw = -.pi / 2; a.task = "Looking for a T. rex"; r.crew.append(a.id); send(a, r, p, i) } },
        { dt in t += dt; r.lorry?.ramp = smooth(t / 1.6); return t >= 1.6 }, { _ in r.stage == .asleep || r.t - r.called > 230 }, Script.pause(3.2), { [unowned self] dt in t += dt; return r.roped >= 4 || t > 20 || r.stage != .asleep && r.t - r.called < 100 && gone(T) },
        // ---------- ropes on, and out the way it came
        Script.once { [unowned self, unowned T] in
            T.note = "One, two, three, heave"; f = Clearance(self); let tip = r.body[0], inside = f.towed(f.exits, tip) ?? []; r.rear = park + 4.6; r.foot = r.rear + 2.3; r.down = 1; r.act = .sleep
            r.way = Track.round([(tip.x, tip.z)] + inside + [(e.x, e.z + 1), (e.x, e.z + 5.5), (p.gate, p.z1 - 3), (p.gate, p.z1 + Plot.pave - 1), (r.foot + 0.7, z - 1.1), (r.foot - 0.4, z), (r.rear, z), (park - 1.65, z)]); r.pull = 0; r.rope = .crew; r.stage = .haul; total = r.way.length; ramp = total - abs(r.foot - (park - 1.65)); t = 0
        }, { [unowned self, unowned T] dt in
            // heave … and heave: it comes along in pulls, until the winch takes over
            t += dt; let winch = r.pull > ramp - 0.3; if winch, r.rope == .crew { r.rope = .winch; r.stage = .load; T.note = "Nearly there"; noise("winch", park, z); v = 0 }
            let beat = (r.t * 0.8).truncatingRemainder(dividingBy: 1); v = damp(v, winch ? 1.05 : 0.95 + 0.75 * max(0, sin(beat * .pi * 2)), 6, dt); r.pull = min(total, r.pull + v * dt); var w = Tow(body: r.body, x: r.x, z: r.z, yaw: r.yaw, pull: r.pull, way: r.way); w.drag(f)
            for i in w.body.indices { let q = w.body[i]; w.body[i].y = abs(q.z - z) > 1.3 || q.x > r.foot ? 0 : q.x > r.rear ? 0.955 * (r.foot - q.x) / 2.3 : 0.955 }; r.body = w.body; r.x = w.x; r.z = w.z; r.yaw = w.yaw; T.x = r.x; T.z = r.z
            let q = (r.t * 0.8).rounded(.down); if q != k { k = q; if winch { if Int(q) % 2 == 1 { noise("winch", park, z) } } else { noise(Int(q) % 3 == 0 ? "heave" : "scrape", r.x, r.z) } }; return r.pull >= total || t > 220
        }, { [unowned self, unowned T] _ in !agents.contains { T.crew.contains($0.id) } || r.t - r.called > 480 }, Script.once { t = 0 },
        // (too long for the bed: the ramp comes up level and its chin rides on that)
        { dt in t += dt; r.lorry?.ramp = 1 - 0.23 * smooth(t / 1.3); return t > 1.3 }, Script.once { [unowned self, unowned T] in noise("horn", park, z); r.stage = .away; r.rope = .none; T.note = "On its way home"; T.done = true },
        // ---------- away, chin bouncing on the tailboard
        { [unowned self, unowned T] dt in guard var L = r.lorry else { T.over = true; return true }; L.v = min(9, L.v + 1.7 * dt); let d = L.v * dt; L.x -= d; r.lorry = L; for i in r.body.indices { r.body[i].x -= d }; r.x -= d; if !quiet, L.x < p.gate - 24 { quiet = true; farewell(r) }; if L.x > p.x0 - 60 { return false }; T.over = true; return true }])
    }
    /// One of the crew: two with dart guns, two with the ropes, and all four on the end of them afterwards.
    private func send(_ a: Agent, _ r: Lizard, _ p: Plot, _ i: Int) {
        let s: Double = i % 2 == 1 ? 1 : -1, z = p.kerbside, park = p.gate - 8.6, kerb = p.z1 + Plot.pave - 0.7, e = p.door, still = i < 2 ? "aim0" : "idle0"; var out: [(Double, Double)] = i % 2 == 1 ? [(park - 5.6, z + 1.65), (park - 5.6, z - 1.9)] : []
        out += [(park - 3, kerb), (p.gate + s * 0.6, kerb - 0.3), (p.gate + s * 0.7, p.z1 - 1.5), (e.x + s * 0.55, e.z + 4.4 + (i > 1 ? 0.9 : 0))]
        a.todo = [.pose("idle0", 0.4 + Double(i) * 0.35), .march(out, 3.1), .wait(still, 200, { _, a in a.face(e.x, e.z); return r.ready || r.down > 0 }, { _, _, _ in }), .march([(e.x + s * 0.5, e.z + 1), (e.x + s * 0.5, e.z - 1.3)], 2.6), .run { sim, a in
            // somewhere with a clear shot, not too close
            let q = sim.clearShot(a, r, i); a.todo = [.walk(q.0, q.1, 0.3), .run { sim, a in if i < 2 { a.task = "Aiming very carefully"; sim.shoot(a, r, i, 0) } else { a.task = "Holding the rope and hoping"; a.todo = [.wait("idle0", 200, { _, a in a.face(r.x, r.z); return r.stage == .asleep }, { s, a, _ in s.tie(a, r, i) })] } }]
        }]
    }
    private func clearShot(_ a: Agent, _ r: Lizard, _ i: Int) -> (Double, Double) {
        let s: Double = i % 2 == 1 ? 1 : -1; var best = (a.x, a.z), top = -1e9; for _ in 0..<80 { let q = dice.range(0, 2 * .pi), R = i < 2 ? dice.range(3.6, 5.6) : dice.range(4.4, 6.6), x = r.x + sin(q) * R, z = r.z + cos(q) * R; guard within(x, z), nav.open(x, z), !nav.parted(x, z, r.x, r.z), r.near(x, z) > 1.9 else { continue }
            var v: Double = -hypot(x - a.x, z - a.z) * 0.25; for b in agents where b !== a && r.crew.contains(b.id) { let g = b.todo.compactMap { q -> (Double, Double)? in if case let .walk(x, z, _) = q { return (x, z) }; return nil }.first ?? (b.x, b.z); if hypot(g.0 - x, g.1 - z) < 1.3 { v -= 3 } }; if sin(q - r.yaw) * s > 0 { v += 1.2 }; if v > top { top = v; best = (x, z) } }
        return best
    }
    private func shoot(_ a: Agent, _ r: Lizard, _ i: Int, _ k: Int) {
        let mine = i == 1 ? 2 : 3; if k >= mine { a.todo = [.wait("aim0", 200, { _, a in a.face(r.x, r.z); return r.stage == .asleep }, { s, a, _ in s.tie(a, r, i) })]; return }; var set = 0.0
        a.todo = [.wait("aim0", 1.15 + Double(i) * 0.35 + (k > 0 ? 0.35 : 0), { _, a in a.face(r.x, r.z); set += 1; return false }, { [unowned self] s, a, _ in
            // into whichever flank is facing
            let c = cos(r.yaw), q = sin(r.yaw), sd: Double = (a.x - r.x) * c - (a.z - r.z) * q > 0 ? 1 : -1, (bone, on) = Beast.flank[r.shots % Beast.flank.count], at = V3(on.x * sd, on.y, on.z), to = V3(r.x + at.x * c + at.z * q, at.y, r.z - at.x * q + at.z * c), d = max(0.1, hypot(to.x - a.x, to.z - a.z)), ux = (to.x - a.x) / d, uz = (to.z - a.z) / d, dur = max(0.12, d / 24); r.shots += 1; a.clipT = 0; noise("dart", a.x, a.z)
            r.flying.append(Lizard.Shot(from: V3(a.x + ux * 0.8, a.y + 1.42, a.z + uz * 0.8), to: to, dur: dur)); s.trouble?.puff(.land, a.x + ux * 0.9, a.y + 1.42, a.z + uz * 0.9, ux, uz)
            s.trouble?.run([Script.pause(dur), Script.once { if !r.flying.isEmpty { r.flying.removeFirst() }; r.darts.append(Lizard.Dart(bone: bone, at: at, dir: V3(ux * c - uz * q, 0.12, ux * q + uz * c))); s.trouble?.puff(.land, to.x, to.y, to.z, -ux, -uz); if r.down == 0, r.act == .walk { r.doing(.sting) } }]); a.todo = [.pose("aim0", dur), .run { s, a in s.shoot(a, r, i, k + 1) }]
        })]
    }
    /// Each takes a rope to the tail, and then it's in two files ahead of it, all the way to the lorry.
    private func tie(_ a: Agent, _ r: Lizard, _ i: Int) {
        let s: Double = i % 2 == 1 ? 1 : -1, tail = r.body[2], away = atan2(r.body[0].x - tail.x, r.body[0].z - tail.z), back = i > 1 ? 0.8 : 0.0; var to = (tail.x + cos(away) * s * 0.75 + sin(away) * back, tail.z - sin(away) * s * 0.75 + cos(away) * back); if !nav.open(to.0, to.1), let k = nav.nearest(to.0, to.1) { to = nav.mid(k) }
        a.todo = [.pose(i < 2 ? "gunidle0" : "idle0", 1.3)] + (i == 0 ? [.run { _, a in a.armed = false }, .pose("cheer0", 0.9)] : [.run { _, a in a.armed = false }]) + [.run { _, a in a.task = "Tying a rope to a T. rex"; a.pace = 1.7 }, .walk(to.0, to.1, 0.35), .run { _, a in a.face(tail.x, tail.z) }, .pose("inspect0", 1.6), .run { _, _ in r.roped += 1 }, .wait("idle0", 60, { _, a in a.face(tail.x, tail.z); return r.stage != .asleep }, { s, a, _ in s.heave(a, r, i) })]
    }
    private func heave(_ a: Agent, _ r: Lizard, _ i: Int) {
        let s: Double = i % 2 == 1 ? 1 : -1, ahead = 1.5 + (i > 1 ? 1.35 : 0), from = (a.x, a.z), total = r.way.length, p = Plot.here, z = p.kerbside, park = p.gate - 8.6; var k = 0.0, last = time; a.task = "Heaving"
        a.todo = [.lead({ sim, a in let dt = max(1e-3, sim.time - last); last = sim.time; let q = r.way.along(min(total, r.pull + ahead)); k = min(1, k + dt / 1.4); let w = smooth(k), ox = a.x, oz = a.z; a.x = mix(from.0, q.x + cos(q.yaw) * s * 0.42, w); a.z = mix(from.1, q.z - sin(q.yaw) * s * 0.42, w); let v = hypot(a.x - ox, a.z - oz) / dt; a.yaw = k < 0.7 && v > 0.05 ? a.yaw + turnBetween(a.yaw, atan2(a.x - ox, a.z - oz)) * min(1, dt * 9) : a.yaw + turnBetween(a.yaw, q.yaw) * min(1, dt * 6); a.speed = k < 0.8 ? v : 0; a.clip = k < 0.8 ? "walk" : "haul0"; return r.stage != .haul }), .run { sim, a in
            // ---------- out of the way while the winch does the rest, then back in the cab
            a.task = "Letting the winch do it"; let wide = i > 1 ? 0.5 : 0.0; a.todo = [.march([(a.x + 0.9, z + s * (1.9 + wide)), (park + 5.4 - Double(i) * 0.5, z + s * (1.95 + wide * 0.7))], 1.5), .wait(i == 2 ? "cheer0" : "idle0", 60, { _, a in a.face(r.x, r.z); return r.pull >= total - 0.05 || r.stage != .load }, { _, _, _ in }), .pose("idle0", 0.2 + Double(i) * 0.3), .march([(park - 1.8, z + s * 1.9), (park - 3.2, z + s * 1.7)], 1.9), .run { _, a in a.visible = false }]
        }]
    }
    private func farewell(_ r: Lizard) {
        let n = r.eaten.count, l = brokenWalls.filter { r.bitten.contains($0.id) }, routes = l.reduce(0) { $0 + $1.routes.filter { $0.broken != nil }.count }, names = n > 2 ? r.eaten.dropLast().joined(separator: ", ") + " and " + r.eaten[n - 1] : r.eaten.joined(separator: " and "), off = r.stage == .off
        fame(-0.12); boost("rex", "The T. rex incident", 4, 0.88); let who = n == 0 ? "Nobody was eaten." : "It ate \(n == 1 ? "one person" : "\(n) people"): \(names).", what = routes == 0 ? "The walls got away with it." : "\(routes) route\(routes == 1 ? " has" : "s have") lost holds and need\(routes == 1 ? "s" : "") setting again. Tap a bitten wall and choose new routes."
        tell(.warn, off ? "The T. rex has gone" : "The T. rex has been taken away", who + " " + what, x: l.first.map { Double($0.x) + 1 }, z: l.first.map { Double($0.z) + 1 })
        if off { post("Neighbourhood watch", dice.pick(["Has anybody else just seen that go past the bins.", "Large lizard heading west on foot. Very fit, whoever it is.", "It stopped at the crossing. Better than most of you."]), tone: 0, likes: 1200) }
        else { post(Sim.recovery, dice.pick(["Collected one (1) large lizard from a climbing gym this afternoon. It had chalk on its nose. It’s fine. It’s asleep.", "To answer your question, yes, it did get further up the wall than any of us could.", "Lovely to meet everyone today. Sorry about the holds."]), tone: 0, likes: 1900) }
        if n > 0 { post("Front desk", "We’re aware of the feedback about the T. rex. We’re looking into a sign.", tone: -1, likes: 640) }
    }
    /// Now it's lying down, some people come for a closer look.
    private func gather(_ r: Lizard) {
        for a in agents where a.person != nil && !a.flight.isEmpty && startled(a) && dice.chance(0.5) {
            var to: (Double, Double, V3)?; for _ in 0..<24 where to == nil { let m = dice.pick(r.body), q = dice.range(0, 2 * .pi), x = m.x + sin(q) * 2.5, z = m.z + cos(q) * 2.5; if within(x, z), nav.open(x, z), r.near(x, z) > 2, !nav.parted(x, z, m.x, m.z), !agents.contains(where: { $0 !== a && hypot($0.x - x, $0.z - z) < 0.7 }) { to = (x, z, m) } }
            guard let q = to else { continue }; let b = a.home; a.path = []; a.rush = false; a.flight = [.pose("idle0", dice.range(0.4, 2.2)), .walk(q.0, q.1, 0.3), .wait(dice.pick(["phone0", "phone0", "cheer0", "idle0"]), dice.range(3.5, 7), { _, a in a.face(q.2.x, q.2.z); return r.stage != .asleep }, { _, _, _ in })]; if let b { homeward(a, b) }
        }
    }
    /// The parts that go on whatever else is happening. Called before anything else moves.
    func stepRex(_ T: Trouble, _ dt: Double) {
        guard let r = T.rex else { return }; r.t += dt; r.actT += dt; r.shake = max(0, r.shake - dt * 2.4); for i in r.flying.indices { r.flying[i].t += dt }
        // head down for the doorway, from before its nose gets there until its shoulders are through
        let e = Plot.here.door, d = r.z - e.z, by = abs(r.x - e.x) < 2.5 && d < 5.4 && d > -1.9; r.duck = damp(r.duck, by && r.down == 0 ? 1 : 0, 3.4, dt); let f = r.z < e.z + 5 ? room() : nil; if r.down == 0 { trail(r, f, dt) }
        if let f, r.down == 0 { func open(_ a: Double) -> Double { let s = sin(r.yaw + a), c = cos(r.yaw + a); var k = 0.8; while k < 3.6, !f.cut((r.x + s * (k - 0.2), r.z + c * (k - 0.2)), (r.x + s * k, r.z + c * k)), !f.inWall(r.x + s * k, r.z + c * k) { k += 0.2 }; return k }
            r.ahead = open(0); if r.ahead < 2.8 { let a = open(0.6), b = open(-0.6); if a > b + 0.5 { r.veer = 1 } else if b > a + 0.5 { r.veer = -1 } else if r.veer == 0 { r.veer = 1 } } else if r.ahead >= 3.4 { r.veer = 0 } } else { r.ahead = 9; r.veer = 0 }
        if let m = r.mouth { m.x = r.x + sin(r.yaw) * 2.6; m.z = r.z + cos(r.yaw) * 2.6 }; if r.rope == .none, r.stage != .away { T.x = r.x; T.z = r.z }; T.menace?.x = r.x; T.menace?.z = r.z; T.menace?.prey = r.prey
        // nobody stands inside it: a gentle shove sideways, never into anything solid
        if r.stage == .away || r.stage == .off { return }; let R: Double = r.down > 0 ? 1 : 0.85; for a in agents where a.climb == nil && a.part == nil && a.visible && a.held == nil && a.id != r.prey && a !== r.mouth && a.lift == nil { for p in r.body { let dx = a.x - p.x, dz = a.z - p.z, d = hypot(dx, dz); if d >= R || d < 1e-3 { continue }; let k = min(1, 3 * dt / (R - d)) * (R - d) / d, x = a.x + dx * k, z = a.z + dz * k; if nav.open(x, z), !nav.parted(a.x, a.z, x, z) { a.x = x; a.z = z } } }
    }
}
/// A bite out of a wall: where, and which ragged shape it has.
public struct Bite: Codable, Equatable { public var u: Double, s: Double, seed: Int }
