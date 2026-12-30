import Foundation

public typealias F4 = SIMD4<Float>
public typealias F3 = SIMD3<Float>

/// How light bounces round the room.
///
/// The gym is copied into small blocks. From a lattice of points in the air, rays go out in every direction to find
/// what each point can see; the light is then passed from surface to surface four times. The result is what reaches
/// every point in the room and from which way, kept apart for sky, sun and lamps so that the time of day only has to
/// mix the three. Everything here is in the game's own floor plan: x and z along the floor, y up.
public final class LightField {
    public struct Lamp { public var at: V3, power: Double, tight: Double, tint: F3 }
    public struct Box { public var lo: V3, hi: V3; public init(_ a: V3, _ b: V3) { lo = V3(min(a.x, b.x), min(a.y, b.y), min(a.z, b.z)); hi = V3(max(a.x, b.x), max(a.y, b.y), max(a.z, b.z)) } }
    /// Blocks are a quarter of a metre, points half a metre apart.
    static let cell = 0.25, rays = 128, margin = 3.0
    /// Leave out what comes straight from the lamps, where the picture works that out for itself, with shadows.
    public static var apart = false
    public let x0: Double, y0 = -1.0, z0: Double, nx: Int, ny: Int, nz: Int, px: Int, py: Int, pz: Int
    public private(set) var lamps: [Lamp] = []
    private var block: [UInt8], paints: [F3] = [F3()]
    /// For each point: red, green and blue for sky, then sun, then lamps. x, y, z lean towards the light; w is how much there is.
    private var got: [[F4]] = []
    static let ways: [V3] = (0..<rays).map { i in let y = 1 - (2 * Double(i) + 1) / Double(rays), r = (1 - y * y).squareRoot(), a = Double(i) * 2.399963; return V3(cos(a) * r, y, sin(a) * r) }

    /// How far apart things are never changes for one building.
    public static var grid: (x: Double, y: Double, z: Double, px: Int, py: Int, pz: Int) { let b = Gym.bounds, w = b.x1 - b.x0 + 2 * margin, d = b.z1 - b.z0 + 2 * margin, h = Content.shared.arch.height + 4; return (b.x0 - margin, -1, b.z0 - margin, Int(w / cell) / 2 + 1, Int(h / cell / 2) + 1, Int(d / cell) / 2 + 1) }

    /// `openings`: where the glass is. `sun`: which way sunlight travels.
    public init(_ g: Gym, openings: [Box], sun: V3) {
        let b = Gym.bounds, M = LightField.margin, H = Content.shared.arch.height, C = LightField.cell
        x0 = b.x0 - M; z0 = b.z0 - M; nx = Int((b.x1 - b.x0 + 2 * M) / C); nz = Int((b.z1 - b.z0 + 2 * M) / C); ny = Int((H + 4) / C / 2) * 2; px = nx / 2 + 1; py = ny / 2 + 1; pz = nz / 2 + 1
        block = [UInt8](repeating: 0, count: nx * ny * nz); fill(g, openings, b, H); lamps = LightField.lamps(g, H); solve(sun)
    }

    // ---------------------------------------------------------------- the gym in blocks
    private func paint(_ r: Float, _ g: Float, _ b: Float) -> UInt8 { paints.append(F3(r, g, b)); return UInt8(paints.count - 1) }
    private func set(_ p: V3, _ m: UInt8) { let C = LightField.cell, i = Int(((p.x - x0) / C).rounded(.down)), j = Int(((p.y - y0) / C).rounded(.down)), k = Int(((p.z - z0) / C).rounded(.down)); if i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz { block[(k * ny + j) * nx + i] = m } }
    private func box(_ a: V3, _ b: V3, _ m: UInt8) { let c = LightField.cell, e = c / 2; for z in stride(from: a.z + e, to: b.z, by: c) { for y in stride(from: a.y + e, to: b.y, by: c) { for x in stride(from: a.x + e, to: b.x, by: c) { set(V3(x, y, z), m) } } } }
    /// Roughly what colour the walls are, for the light that comes off them.
    private func wallPaint() -> UInt8 { switch Content.here { case "arch": return paint(0.5, 0.42, 0.36); case "hackney": return paint(0.5, 0.33, 0.27); case "urban": return paint(0.62, 0.53, 0.4); case "mega", "comp": return paint(0.68, 0.69, 0.7); case "community": return paint(0.68, 0.52, 0.34); default: return paint(0.62, 0.62, 0.58) } }
    private func fill(_ g: Gym, _ openings: [Box], _ b: (x0: Double, z0: Double, x1: Double, z1: Double), _ H: Double) {
        let ply = paint(0.74, 0.56, 0.34), brick: UInt8 = wallPaint(), floor = paint(0.4, 0.37, 0.33), road = paint(0.11, 0.13, 0.15), wood = paint(0.46, 0.28, 0.15), mat = paint(0.055, 0.073, 0.12), white = paint(0.8, 0.77, 0.7), plaster = paint(0.6, 0.58, 0.54), dark = paint(0.1, 0.11, 0.13), M = LightField.margin
        box(V3(x0, -1, z0), V3(b.x1 + M, 0, b.z1 + M), road); box(V3(b.x0, -1, b.z0), V3(b.x1, 0, b.z1), floor)
        let t = 0.75; for z in Int(b.z0)..<Int(b.z1) { for x in Int(b.x0)..<Int(b.x1) { let X = Double(x), Z = Double(z); if !Gym.owns(x, z) { box(V3(X, -1, Z), V3(X + 1, 0, Z + 1), road); continue }
            let w = !Gym.owns(x - 1, z), e = !Gym.owns(x + 1, z), n = !Gym.owns(x, z - 1), s = !Gym.owns(x, z + 1), i = w ? X - t : X, j = e ? X + 1 + t : X + 1; if w { box(V3(X - t, 0, Z), V3(X, H, Z + 1), brick) }; if e { box(V3(X + 1, 0, Z), V3(X + 1 + t, H, Z + 1), brick) }; if n { box(V3(i, 0, Z - t), V3(j, H, Z), brick) }; if s { box(V3(i, 0, Z + 1), V3(j, H, Z + 1 + t), brick) } } }
        // land bought since has a roof of its own, with an opening in the middle, and holes through the old back wall to get to it
        let more = Annex(); for r in more.roofs { box(r.lo, r.hi, white) }; for r in more.over { box(r.lo, r.hi, brick) }; let b = Annex.hall
        for o in openings + more.panes { let e = V3(o.hi.x - o.lo.x < 0.6 ? 1 : 0, 0, o.hi.z - o.lo.z < 0.6 ? 1 : 0); box(o.lo - e, o.hi + e, 0) }
        // the strip of roof round the edge, rising towards the middle, with a skylight every few metres
        if Content.here != "arch" { // sheets for the first stretch, then bare steel with the sky above it
            for d in stride(from: 0.0, to: 1.35, by: 0.25) { let y = H + 0.25; for (a, c) in [(V3(b.x0 + d, y, b.z0 + d), V3(b.x0 + d + 0.25, y + 0.25, b.z1 - d)), (V3(b.x1 - d - 0.25, y, b.z0 + d), V3(b.x1 - d, y + 0.25, b.z1 - d)), (V3(b.x0 + d, y, b.z0 + d), V3(b.x1 - d, y + 0.25, b.z0 + d + 0.25)), (V3(b.x0 + d, y, b.z1 - d - 0.25), V3(b.x1 - d, y + 0.25, b.z1 - d))] { box(a, c, white) } }
        } else { for d in stride(from: 0.0, to: 4.4, by: 0.25) { let y = H + 0.5 * d; for (a, c, along) in [(V3(b.x0 + d, y, b.z0 + d), V3(b.x0 + d + 0.25, y + 0.25, b.z1 - d), true), (V3(b.x1 - d - 0.25, y, b.z0 + d), V3(b.x1 - d, y + 0.25, b.z1 - d), true), (V3(b.x0 + d, y, b.z0 + d), V3(b.x1 - d, y + 0.25, b.z0 + d + 0.25), false), (V3(b.x0 + d, y, b.z1 - d - 0.25), V3(b.x1 - d, y + 0.25, b.z1 - d), false)] {
            box(a, c, white); if d > 1 && d < 3.8 { let from = along ? a.z : a.x, to = along ? c.z : c.x; var q = from + 2; while q + 2 < to { if along { box(V3(a.x, a.y, q), V3(c.x, c.y, q + 2), 0) } else { box(V3(q, a.y, a.z), V3(q + 2, c.y, c.z), 0) }; q += 4.5 } } } } }
        // overhead, only the rooflights let the day in
        for q in Lid.parts.solid { box(q.lo, q.hi, plaster) }
        // the washroom is lit from inside, so its walls would only confuse things: leave them low
        for e in g.parts where !e.clear { let x = Double(e.x), z = Double(e.z); box(V3(x, 0, z), V3(x + (e.dir == 0 ? 1 : 0.25), 2.5, z + (e.dir == 0 ? 0.25 : 1)), plaster) }
        for w in g.walls { let f = w.frame, W = Double(w.width), a = f.floor(0, 0), c = f.floor(W, f.depth); if f.mat > 0.1 { box(V3(min(a.x, c.x), 0, min(a.z, c.z)), V3(max(a.x, c.x), 0.25, max(a.z, c.z)), mat) }
            if let d = w.def.drop { let p = f.floor(0, f.base + Drop.deck), q = f.floor(W - Drop.walk, f.depth); box(V3(min(p.x, q.x), 0, min(p.z, q.z)), V3(max(p.x, q.x), d.surface, max(p.z, q.z)), mat) }
            // solid from the climbing face to the back
            for u in stride(from: 0.1, to: W, by: 0.2) { for s in stride(from: 0.1, to: f.shape.length, by: 0.15) { let q = f.shape.point(u, s), deep = f.base + q.z; for d in stride(from: 0.14, to: max(0.4, deep), by: 0.2) { let p = f.floor(W - u, max(0, deep - d)); set(V3(p.x, q.y, p.z), ply) } } } }
        let low: Set<String> = ["rug", "stretch_mat", "crash_pads", "weights", "pullup", "fingerboard", "bike_rack", "stools", "pots", "lamp", "slackline", "send_bell", "toilet", "sink", "shower", "fountain", "plant", "noticeboard", "table", "treadwall", "slide", "bleacher", "cowork", "yoga", "softplay", "kiosk", "recovery", "cold_plunge", "spa_lounger", "sauna", "spa_change", "mirrorball", "gym_cat", "gold_biner"], high = ["lockers": 1.8, "shoe_rack": 1.6, "vending": 1.8, "bookshelf": 1.8, "shop_shelf": 1.5, "shop_harness": 1.4, "arcade": 1.7, "bench": 0.45, "sofa": 0.6, "beanbags": 0.4, "foosball": 0.8, "tree": 0.5, "planter": 0.6, "taproom": 1.1, "trophy": 1.9, "mural": 2.2, "neon": 2, "reef": 1.5, "washer": 1.6, "old_boulder": 1.5]
        for o in g.objects where !low.contains(o.type) && o.def.walkable != true { let s = o.place.size, h = high[o.type] ?? 1; box(V3(Double(o.x) + 0.15, 0, Double(o.z) + 0.15), V3(Double(o.x) + s.w - 0.15, h, Double(o.z) + s.d - 0.15), ["lockers", "vending", "arcade"].contains(o.type) ? dark : wood) }
    }
    /// Pendants over the open floor, floods washing down each climbing wall, and something warm over the desk and the seats.
    static func lamps(_ g: Gym, _ H: Double) -> [Lamp] {
        let b = Annex.hall, y = H - 1.0, nx = max(1, Int(((b.x1 - b.x0) / 5).rounded())), nz = max(1, Int(((b.z1 - b.z0) / 5).rounded())), tall: Double = pow(max(1, y / 5.6), 1.2), soft = F3(1, 0.87, 0.7), warm = F3(1, 0.74, 0.46); var out: [Lamp] = []
        for j in 0..<nz { for i in 0..<nx { let x: Double = b.x0 + (Double(i) + 0.5) * (b.x1 - b.x0) / Double(nx), z: Double = b.z0 + (Double(j) + 0.5) * (b.z1 - b.z0) / Double(nz); if Gym.owns(Int(x), Int(z)) { out.append(Lamp(at: V3(x, y, z), power: 17 * tall, tight: 0.7, tint: soft)) } } }; for q in Annex().lamps { out.append(Lamp(at: q, power: 14, tight: 0.68, tint: soft)) }
        for w in g.walls { let f = w.frame, W = Double(w.width), n = max(1, Int((W / 2.5).rounded())); for i in 0..<n { let along: Double = (Double(i) + 0.5) * W / Double(n), out0: Double = f.base + max(0.6, f.shape.furthest) + 1.7, p = f.floor(along, out0); out.append(Lamp(at: V3(p.x, min(H - 0.3, f.shape.height + 0.9), p.z), power: 11 + f.shape.height * 1.1, tight: 0.55, tint: F3(1, 0.93, 0.82))) } }
        let cosy: [String: Double] = ["desk": 3.6, "cafe_counter": 4, "pizza_counter": 4, "shop_counter": 3.2, "table": 2.6, "sofa": 2.8, "beanbags": 2.6, "bookshelf": 2.2, "lamp": 4.5, "bench": 1.6, "shoe_rack": 2.2, "staff_table": 2.4, "taproom": 3.8, "cowork": 3, "recovery": 2.2, "trophy": 2.6, "sauna": 3.2, "spa_lounger": 2.4, "neon": 3, "yoga": 2.4]
        for o in g.objects { if let p = cosy[o.type] { let s = o.place.size; out.append(Lamp(at: V3(Double(o.x) + s.w / 2, 2.5, Double(o.z) + s.d / 2), power: p, tight: 0.25, tint: warm)) } }
        for e in Set(g.parts.map { [$0.x, $0.z] }).prefix(1) { _ = e; out.append(Lamp(at: V3(b.x0 + 1.5, 2.6, b.z1 - 2), power: 3.4, tight: 0.1, tint: F3(1, 0.95, 0.88))) }
        return out
    }

    // ---------------------------------------------------------------- following rays
    /// The first block a ray meets and the side it meets it on, as one number, or -1 if it gets away.
    @inline(__always) private func march(_ v: UnsafePointer<UInt8>, _ x: Double, _ y: Double, _ z: Double, _ d: V3) -> Int32 {
        var i = Int(x.rounded(.down)), j = Int(y.rounded(.down)), k = Int(z.rounded(.down)); let si = d.x > 0 ? 1 : -1, sj = d.y > 0 ? 1 : -1, sk = d.z > 0 ? 1 : -1, ax = abs(1 / (abs(d.x) < 1e-9 ? 1e-9 : d.x)), ay = abs(1 / (abs(d.y) < 1e-9 ? 1e-9 : d.y)), az = abs(1 / (abs(d.z) < 1e-9 ? 1e-9 : d.z))
        var tx = (d.x > 0 ? Double(i + 1) - x : x - Double(i)) * ax, ty = (d.y > 0 ? Double(j + 1) - y : y - Double(j)) * ay, tz = (d.z > 0 ? Double(k + 1) - z : z - Double(k)) * az, side = 0
        while true {
            if tx < ty && tx < tz { i += si; tx += ax; side = d.x > 0 ? 0 : 1 } else if ty < tz { j += sj; ty += ay; side = d.y > 0 ? 2 : 3 } else { k += sk; tz += az; side = d.z > 0 ? 4 : 5 }
            if i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz { return -1 }; let o = (k * ny + j) * nx + i; if v[o] != 0 { return Int32(o * 6 + side) }
        }
    }
    /// Nothing in the way between two points, measured in blocks.
    @inline(__always) private func clear(_ v: UnsafePointer<UInt8>, _ a: V3, _ b: V3) -> Bool { let d = b - a, n = Int((d.length * 1.6).rounded(.up)); if n < 2 { return true }; for q in 1..<n { let p = a + d * (Double(q) / Double(n)), i = Int(p.x), j = Int(p.y), k = Int(p.z); if p.x >= 0 && p.y >= 0 && p.z >= 0 && i < nx && j < ny && k < nz && v[(k * ny + j) * nx + i] != 0 { return false } }; return true }
    static let faces: [V3] = [V3(-1, 0, 0), V3(1, 0, 0), V3(0, -1, 0), V3(0, 1, 0), V3(0, 0, -1), V3(0, 0, 1)]
    private var toSun = V3(0, 1, 0), faceAt: [Int32: Int32] = [:], hits: [Int32] = [], seen: [Int32] = [], direct: [F3] = [], shine: [Float] = [], sent: [[F3]] = []
    private func middle(_ f: Int32) -> (V3, V3) { let o = Int(f) / 6, n = LightField.faces[Int(f) % 6]; return (V3(Double(o % nx) + 0.5, Double(o / nx % ny) + 0.5, Double(o / nx / ny) + 0.5) + n * 0.53, n) }
    /// What one lamp gives a point, before anything gets in the way.
    private func reach(_ l: Lamp, _ p: V3) -> (Double, V3) { let C = LightField.cell, d = l.at - V3(x0, y0, z0) - p * C, r2 = d.dot(d); if r2 > 480 { return (0, d) }; let r = r2.squareRoot() + 1e-4, c = clamp((d.y / r - l.tight) / (0.94 - l.tight), 0, 1); return (l.power * c * c * (3 - 2 * c) / (r2 + 2.5), d / r) }
    /// What comes back from everything a point can see, in one direction's colour.
    static func openSky(_ d: V3) -> F3 { let h = Float(clamp(d.y * 1.6 + 0.25, 0, 1)); return F3(0.9, 0.89, 0.86) + (F3(0.8, 0.92, 1.12) - F3(0.9, 0.89, 0.86)) * h }

    private func solve(_ way: V3) {
        let n = px * py * pz, R = LightField.rays, C = LightField.cell, sun = -way.unit; toSun = sun; hits = [Int32](repeating: -1, count: n * R); var open = [Bool](repeating: false, count: n); let v = block
        // 1. what each point can see
        v.withUnsafeBufferPointer { V in hits.withUnsafeMutableBufferPointer { H in open.withUnsafeMutableBufferPointer { O in let V = V.baseAddress!, H = H.baseAddress!, O = O.baseAddress!
            DispatchQueue.concurrentPerform(iterations: pz) { c in for b in 0..<py { for a in 0..<px { let o = (c * py + b) * px + a; var from: V3?
                for q in 0..<8 where from == nil { let i = 2 * a - (q & 1), j = 2 * b - (q >> 1 & 1), k = 2 * c - (q >> 2 & 1); if i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && V[(k * ny + j) * nx + i] == 0 { from = V3(Double(i) + 0.5, Double(j) + 0.5, Double(k) + 0.5) } }
                guard let f = from else { continue }; O[o] = true; for r in 0..<R { H[o * R + r] = self.march(V, f.x, f.y, f.z, LightField.ways[r]) } } } } } } }
        // 2. every surface that was seen, and the light that falls straight on it
        var which = [Int32](repeating: -1, count: v.count * 6); seen = []; for i in hits.indices where hits[i] >= 0 { let f = Int(hits[i]); if which[f] < 0 { which[f] = Int32(seen.count); seen.append(hits[i]) }; hits[i] = which[f] }
        let m = seen.count; direct = [F3](repeating: F3(), count: m); shine = [Float](repeating: 0, count: m)
        v.withUnsafeBufferPointer { V in direct.withUnsafeMutableBufferPointer { D in shine.withUnsafeMutableBufferPointer { S in let V = V.baseAddress!, D = D.baseAddress!, S = S.baseAddress!, lamps = self.lamps, seen = self.seen, org = V3(self.x0, self.y0, self.z0)
            DispatchQueue.concurrentPerform(iterations: 32) { t in for q in m * t / 32..<m * (t + 1) / 32 { let (p, nn) = self.middle(seen[q]), s = nn.dot(sun); if s > 0 && self.march(V, p.x, p.y, p.z, sun) < 0 { S[q] = Float(s) }
                for l in lamps { let (e, d) = self.reach(l, p), c = d.dot(nn); if e * c > 1e-4 && self.clear(V, p, (l.at - org) / C) { D[q] += l.tint * Float(e * c) } } } } } } }
        // 3. straight from the lamps to each point
        got = [[F4]](repeating: [F4](repeating: F4(), count: n), count: 9); var straight = [[F4]](repeating: [F4](repeating: F4(), count: n), count: 3); let origin = V3(x0, y0, z0)
        for l in lamps { let at = (l.at - origin) / C; var mine = [F4](repeating: F4(), count: n); v.withUnsafeBufferPointer { V in mine.withUnsafeMutableBufferPointer { Q in let V = V.baseAddress!, Q = Q.baseAddress!; DispatchQueue.concurrentPerform(iterations: pz) { c in for b in 0..<py { for a in 0..<px { let p = V3(Double(2 * a), Double(2 * b) + 0.3, Double(2 * c)), (e, d) = self.reach(l, p); if e > 1e-4 && self.clear(V, p, at) { Q[(c * py + b) * px + a] = F4(Float(d.x * 0.75 * e), Float(d.y * 0.75 * e), Float(d.z * 0.75 * e), Float(0.25 * e)) } } } } } }
            for ch in 0..<3 { let k = l.tint[ch]; for o in 0..<n where mine[o].w > 0 { straight[ch][o] += mine[o] * k } } }
        // 4. pass it round
        sent = [[F3]](repeating: [F3](repeating: F3(), count: m), count: 3); let albedo = seen.map { paints[Int(v[Int($0) / 6])] }, near = seen.map { f -> Int in let p = middle(f).0; func snap(_ v: Double, _ n: Int) -> Int { min(n - 1, max(0, Int((v / 2).rounded()))) }; let i = snap(p.x, px), j = snap(p.y, py), k = snap(p.z, pz); return (k * py + j) * px + i }, ways = LightField.ways.map { F3(Float($0.x), Float($0.y), Float($0.z)) }, air = LightField.ways.map(LightField.openSky)
        for pass in 0..<4 {
            for L in 0..<3 { for q in 0..<m { let nn = LightField.faces[Int(seen[q]) % 6], N = F4(Float(nn.x) * 0.667, Float(nn.y) * 0.667, Float(nn.z) * 0.667, 1), o = near[q]; var e = F3((got[L * 3][o] * N).sum(), (got[L * 3 + 1][o] * N).sum(), (got[L * 3 + 2][o] * N).sum()); e = pointwiseMax(e, F3()); if L == 1 { e += F3(repeating: shine[q]) } else if L == 2 { e = (pass == 0 ? F3() : e) ; if pass == 0 { e = direct[q] } else { e = pointwiseMax(e, direct[q] * 0.5 + e * 0.5) } }; sent[L][q] = albedo[q] * e } }
            var next = got; let hits = self.hits, sent = self.sent
            for L in 0..<3 { var red = [F4](repeating: F4(), count: n), green = red, blue = red
                red.withUnsafeMutableBufferPointer { A in green.withUnsafeMutableBufferPointer { B in blue.withUnsafeMutableBufferPointer { D in hits.withUnsafeBufferPointer { H in sent[L].withUnsafeBufferPointer { S in let A = A.baseAddress!, B = B.baseAddress!, D = D.baseAddress!, H = H.baseAddress!, S = S.baseAddress
                    DispatchQueue.concurrentPerform(iterations: pz) { c in for o in c * py * px..<(c + 1) * py * px where open[o] { var r = F4(), g = F4(), b = F4()
                        for q in 0..<R { let h = H[o * R + q], l: F3 = h >= 0 ? S![Int(h)] : L == 0 ? air[q] : F3(); let w = F4(ways[q], 1); r += w * l.x; g += w * l.y; b += w * l.z }
                        let k = F4(3, 3, 3, 1) / Float(R); A[o] = r * k; B[o] = g * k; D[o] = b * k } } } } } } }
                next[L * 3] = red; next[L * 3 + 1] = green; next[L * 3 + 2] = blue }
            if pass < 3 || !LightField.apart { for ch in 0..<3 { for o in 0..<n { next[6 + ch][o] += straight[ch][o] } } }
            // points buried in something borrow from their neighbours, so nothing goes dark at the edges
            var ok = open; for _ in 0..<3 { let was = ok; for c in 0..<pz { for b in 0..<py { for a in 0..<px { let o = (c * py + b) * px + a; if was[o] { continue }; var k: Float = 0, sum = [F4](repeating: F4(), count: 9)
                for (dx, dy, dz) in [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)] { let A = a + dx, B = b + dy, E = c + dz; if A < 0 || B < 0 || E < 0 || A >= px || B >= py || E >= pz { continue }; let q = (E * py + B) * px + A; if !was[q] { continue }; k += 1; for t in 0..<9 { sum[t] += next[t][q] } }
                if k > 0 { ok[o] = true; for t in 0..<9 { next[t][o] = sum[t] / k } } } } } }
            got = next
        }
        hits = []
    }

    // ---------------------------------------------------------------- pictures for the graphics chip
    /// How strong each kind of light is just now.
    public struct Mood { public var sky: F3, sun: F3, lamps: F3, up: F3, down: F3; public init(sky: F3, sun: F3, lamps: F3, up: F3, down: F3) { self.sky = sky; self.sun = sun; self.lamps = lamps; self.up = up; self.down = down } }
    /// The lattice laid out flat: levels side by side, then red, green and blue one above the other, and last what the room itself looks like, for reflections to be traced through.
    public var sheet: (w: Int, h: Int) { (px * py, pz * 4) }
    public func sheet(_ m: Mood) -> [F4] { var out = [F4](repeating: F4(), count: px * py * pz * 4); scan(m, &out); for ch in 0..<3 { let a = m.sky[ch], b = m.sun[ch], c = m.lamps[ch]; for z in 0..<pz { for y in 0..<py { for x in 0..<px { let o = (z * py + y) * px + x; out[(ch * pz + z) * px * py + y * px + x] = got[ch][o] * a + got[3 + ch][o] * b + got[6 + ch][o] * c } } } }; return out }
    /// The colour and solidity of every half metre of the room, laid out like the light.
    private func scan(_ m: Mood, _ out: inout [F4]) {
        if solid.isEmpty { solid = [Float](repeating: 0, count: px * py * pz); block.withUnsafeBufferPointer { V in for k in 0..<nz { for j in 0..<ny { let row = (k * ny + j) * nx; for i in 0..<nx where V[row + i] != 0 { let c = ((k / 2) * py + j / 2) * px + i / 2; solid[c] += 0.25 } } } } }
        var sum = [F4](repeating: F4(), count: px * py * pz)
        if sent.count == 3 { for q in seen.indices { let o = Int(seen[q]) / 6, i = o % nx, j = o / nx % ny, k = o / nx / ny, a: F3 = sent[0][q] * m.sky, b: F3 = sent[1][q] * m.sun, c: F3 = sent[2][q] * m.lamps, all: F3 = a + b + c; sum[((k / 2) * py + j / 2) * px + i / 2] += F4(all, 1) } }
        for z in 0..<pz { for y in 0..<py { for x in 0..<px { let o = (z * py + y) * px + x, s = sum[o], w = min(1, solid[o]); if w <= 0 { continue }; let k: Float = s.w > 0 ? w / s.w : 0; out[(3 * pz + z) * px * py + y * px + x] = F4(s.x * k, s.y * k, s.z * k, w) } } }
    }
    private var solid: [Float] = []
    /// The light at one spot on a surface facing `n`.
    public func light(_ p: V3, _ n: V3, _ m: Mood) -> F3 {
        let q: V3 = (p + n * 0.3 - V3(x0, y0, z0)) / 0.5, i = min(px - 1, max(0, Int(q.x.rounded()))), j = min(py - 1, max(0, Int(q.y.rounded()))), k = min(pz - 1, max(0, Int(q.z.rounded()))), o = (k * py + j) * px + i
        let N = F4(Float(n.x) * 0.667, Float(n.y) * 0.667, Float(n.z) * 0.667, 1); var out = F3()
        for ch in 0..<3 { let a: F4 = got[ch][o] * m.sky[ch], b: F4 = got[3 + ch][o] * m.sun[ch], c: F4 = got[6 + ch][o] * m.lamps[ch], all: F4 = (a + b + c) * N; out[ch] = max(0, all.sum()) }
        return out
    }

    /// Everything seen from the middle of the room, all the way round, for shiny things to reflect. Rows go from straight up to straight down.
    public static let around = (w: 256, h: 128); public var eye: V3 { LightField.eye }; public static var eye: V3 { let b = Gym.bounds; return V3((b.x0 + b.x1) / 2, 1.9, (b.z0 + b.z1) / 2) }
    private var view: [Int32] = []
    public func surroundings(_ m: Mood, _ rows: Range<Int> = 0..<LightField.around.h) -> [F4] {
        let W = LightField.around.w, H = LightField.around.h, me = eye, e = (me - V3(x0, y0, z0)) / LightField.cell; var out = [F4](repeating: F4(), count: W * rows.count)
        func way(_ x: Int, _ y: Int) -> V3 { let t = (Double(y) + 0.5) / Double(H) * .pi, a = (Double(x) + 0.5) / Double(W) * 2 * .pi; return V3(cos(a) * sin(t), cos(t), sin(a) * sin(t)) }
        if view.isEmpty { var at = e; block.withUnsafeBufferPointer { V in for up in 0..<20 { let p = e + V3(0, Double(up), 0); if V[(Int(p.z) * ny + Int(p.y)) * nx + Int(p.x)] == 0 { at = p; break } }; view = (0..<W * H).map { march(V.baseAddress!, at.x, at.y, at.z, way($0 % W, $0 / W)) } } }
        for i in rows.lowerBound * W..<rows.upperBound * W { let d = way(i % W, i / W); var c: F3
            if view[i] < 0 { c = LightField.openSky(d) * m.sky * 1.1 } else { let (p, n) = middle(view[i]), at = p * LightField.cell + V3(x0, y0, z0), a = paints[Int(block[Int(view[i]) / 6])], s = max(0, n.dot(toSun)), lit = block.withUnsafeBufferPointer { V in s > 0 && march(V.baseAddress!, p.x, p.y, p.z, toSun) < 0 }; c = a * (light(at, n, m) + m.sun * Float(lit ? s : 0)) }
            for l in lamps { let q = l.at - me, r = q.length, k = d.dot(q / r); if k > 0.99 { let edge: Double = cos(0.16 / r), w = Float(smooth((k - edge) / (1 - edge) + 0.5)), bright: F3 = l.tint * m.lamps; c += bright * (w * 22) } }
            out[i - rows.lowerBound * W] = F4(c, 1) }
        return out
    }
    /// The next picture down: half the size and twice as soft.
    public static func softer(_ p: [F4], _ w: Int, _ h: Int) -> [F4] { let W = max(1, w / 2), H = max(1, h / 2); var out = [F4](repeating: F4(), count: W * H); for y in 0..<H { let down: Double = (Double(y) + 0.5) / Double(H) * .pi, wide: Double = 1.5 / max(0.12, sin(down)), spread = min(w / 2, Int(wide.rounded(.up))); for x in 0..<W { var s = F4(), k: Float = 0; for dy in -1...2 { let v = min(h - 1, max(0, 2 * y + dy)), b: Float = dy == 0 || dy == 1 ? 1 : 0.45; for dx in -spread...spread + 1 { let u = ((2 * x + dx) % w + w) % w, off: Double = abs(Double(dx) - 0.5), a = Float(1 - off / (Double(spread) + 1)), ab: Float = a * b; s += p[v * w + u] * ab; k += ab } }; out[y * W + x] = s / k } }; return out }

    // ---------------------------------------------------------------- the time of day
    public struct Hour { public var mood: Mood, beam: F3, strong: Double, top: F3, haze: F3, glow: F3, night: Double, golden: Double }
    /// How much stronger the sun is than a white wall in the shade.
    public static let sunny = 2.5
    public static func hour(_ minute: Double, _ weather: Weather = .fair) -> Hour {
        let dawn: Double = 1 - smooth((minute - 400) / 160), dusk: Double = smooth((minute - 960) / 130), golden: Double = max(dawn, dusk), late: Double = smooth((minute - 1100) / 100), early: Double = 1 - smooth((minute - 330) / 70), night: Double = max(late, early)
        func L(_ a: F3, _ b: F3, _ c: F3) -> F3 { let d = a + (b - a) * Float(golden); return d + (c - d) * Float(night) }
        let warm = L(F3(1, 0.93, 0.8), F3(1, 0.68, 0.4), F3(0.55, 0.7, 1)), strong: Double = (1 - 0.1 * golden) * (1 - 0.92 * night), lampUp: Double = 0.2 * golden * (1 - night) + 0.42 * night, lamp = Float(0.2 + lampUp)
        let sky = L(F3(0.6, 0.62, 0.66), F3(0.5, 0.47, 0.5), F3(0.06, 0.085, 0.15)), sun: F3 = warm * Float(strong * LightField.sunny)
        let up = L(F3(0.72, 0.8, 0.95), F3(0.6, 0.58, 0.66), F3(0.12, 0.16, 0.28)), down = L(F3(0.36, 0.35, 0.34), F3(0.36, 0.3, 0.26), F3(0.07, 0.07, 0.09))
        let top = L(F3(0.11, 0.28, 0.66), F3(0.19, 0.3, 0.56), F3(0.006, 0.012, 0.04)), haze = L(F3(0.58, 0.71, 0.85), F3(0.88, 0.68, 0.52), F3(0.03, 0.05, 0.105)), glow = L(F3(1, 0.9, 0.7), F3(1, 0.5, 0.2), F3(0.02, 0.03, 0.05))
        // cloud takes the sun away, and the light that's left is cooler, flatter and comes from everywhere
        let grey = max(0, weather.grey - 0.15) / 0.85, g = Float(grey), dull: Double = strong * (1 - 0.97 * smooth(grey)), hot: Float = weather == .heat ? 0.35 : 0, dim: Float = 1 - 0.38 * g * g; func flat(_ c: F3, _ k: Float) -> F3 { let l: Float = c.x * 0.3 + c.y * 0.55 + c.z * 0.15, tone = F3(0.95, 1, 1.07) * l; return c + (tone - c) * (g * k) }
        let cloudSky: F3 = flat(sky, 0.9) * dim, sunny: F3 = sun * Float(dull / max(0.0001, strong)), cloudUp: F3 = flat(up, 0.85) * dim, cloudDown: F3 = flat(down, 0.6) * dim, lid: F3 = flat(top + (haze * 0.62 - top) * (g * 0.85), 0.8) * dim, far: F3 = (flat(haze, 0.75) + F3(0.1, 0.05, -0.05) * hot) * (1 - 0.14 * g), halo: F3 = glow * (1 - 0.94 * g), bulbs: Float = lamp + 0.05 * g * Float(1 - night), dusky = max(night, 0.32 * max(0, grey - 0.6) / 0.4)
        return Hour(mood: Mood(sky: cloudSky, sun: sunny, lamps: F3(repeating: bulbs), up: cloudUp, down: cloudDown), beam: warm, strong: dull, top: lid, haze: far, glow: halo, night: dusky, golden: golden * (1 - 0.7 * grey))
    }
}
public extension Pack {
    /// The separate panes of a mesh, as boxes in the game's own floor plan.
    func panes(_ m: Mesh) -> [LightField.Box] {
        let p = points(m), t = triangles(m); var up = Array(0..<p.count), at: [SIMD3<Float>: Int] = [:]; for i in p.indices { if let j = at[p[i]] { up[i] = j } else { at[p[i]] = i } }
        func root(_ i: Int) -> Int { var i = i; while up[i] != i { i = up[i] }; return i }
        for f in stride(from: 0, to: t.count, by: 3) { let a = root(Int(t[f])); for k in 1..<3 { let b = root(Int(t[f + k])); if a != b { up[b] = a } } }
        var out: [Int: (V3, V3)] = [:]; for i in p.indices { let r = root(i), q = V3(Double(p[i].x), Double(p[i].y), -Double(p[i].z)); if let (a, b) = out[r] { out[r] = (V3(min(a.x, q.x), min(a.y, q.y), min(a.z, q.z)), V3(max(b.x, q.x), max(b.y, q.y), max(b.z, q.z))) } else { out[r] = (q, q) } }
        return out.values.map { LightField.Box($0.0, $0.1) }
    }
}
