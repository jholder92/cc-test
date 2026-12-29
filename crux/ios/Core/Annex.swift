import Foundation

/// The extension that goes up on any land bought behind the gym, and the holes knocked through the old back wall to reach it.
/// Everything comes in stretches four metres long from blender/rooms.py.
public struct Annex {
    /// `turn`: how far round it stands in the phone's scene. `mask`: which of the sixteen directions it's seen from, as in the building's own files.
    public struct Piece { public let item: String, x: Double, z: Double, turn: Double, mask: Int }
    static let bay = 4
    public private(set) var pieces: [Piece] = [], panes: [LightField.Box] = [], lamps: [V3] = [], holes: [LightField.Box] = [], roofs: [LightField.Box] = [], over: [LightField.Box] = [], floor = Shape(), rim = Shape()
    public var empty: Bool { pieces.isEmpty }
    /// How high the old wall is opened up to.
    public static func head(_ height: Double) -> Double { height - 1.4 }
    /// Would something this tall, from here to there, run into the steel where the old back wall was opened up?
    static func beamed(_ z0: Int, _ z1: Int, _ high: Double) -> Bool { let l = Content.shared.lot; if l.owned == Content.site(Content.here).lot.owned { return false }; let z = Annex.hall.z0; return Double(z0) < z && Double(z1) > z && high > head(Content.shared.arch.height) }
    /// Directions something facing this way isn't in the way of the camera.
    static func seen(_ ox: Double, _ oz: Double) -> Int { var m = 0; for k in 0..<16 { let a: Double = Double(k) / 16 * 2 * .pi, d: Double = cos(a) * ox + sin(a) * oz; if d < 0.05 { m |= 1 << k } }; return m }
    /// The parts of the building that were there to begin with.
    public static var hall: (x0: Double, z0: Double, x1: Double, z1: Double) { let l = Content.site(Content.here).lot, n = l.w / l.plot; var a = 1e9, b = 1e9, c = 0.0, d = 0.0; for (i, o) in l.owned.enumerated() where o { let x = Double(i % n * l.plot), z = Double(i / n * l.plot), s = Double(l.plot); a = min(a, x); b = min(b, z); c = max(c, x + s); d = max(d, z + s) }; return (a, b, c, d) }
    public init() {
        let l = Content.shared.lot, was = Content.site(Content.here).lot, N = Annex.bay, H = Content.shared.arch.height, tag = "~\(Int((H * 10).rounded()))", home = Annex.hall; if l.owned == was.owned { return }
        func mine(_ x: Int, _ z: Int) -> Bool { Gym.owns(x, z) }; func old(_ x: Int, _ z: Int) -> Bool { x >= 0 && z >= 0 && x < l.w && z < l.h && was.owned[(z / l.plot) * (l.w / l.plot) + x / l.plot] }
        func put(_ n: String, _ x: Double, _ z: Double, _ turn: Double = 0, _ mask: Int = 0xffff) { pieces.append(Piece(item: "annex~" + n + tag, x: x, z: z, turn: turn, mask: mask)) }
        let top: Double = min(H - 1.75, 4.5), rows: [(Double, Double)] = H < 8 ? [(1.05, top)] : [(1.05, top), (5.9, H - 1.3)]
        for z in stride(from: 0, to: l.h, by: N) { for x in stride(from: 0, to: l.w, by: N) where mine(x, z) && !old(x, z) {
            let X = Double(x), Z = Double(z), n = Double(N), mx = X + n / 2, mz = Z + n / 2; put("beam", mx, mz); put("roof", mx, mz, 0, 0); lamps.append(V3(mx, H - 1.25, mz))
            roofs.append(LightField.Box(V3(X, H, Z), V3(X + n, H + 0.25, Z + 1.1))); roofs.append(LightField.Box(V3(X, H, Z + n - 1.1), V3(X + n, H + 0.25, Z + n))); roofs.append(LightField.Box(V3(X, H, Z), V3(X + 1.1, H + 0.25, Z + n))); roofs.append(LightField.Box(V3(X + n - 1.1, H, Z), V3(X + n, H + 0.25, Z + n)))
            slab(X, Z, X + n, Z + n, -0.3, 0.012)
            for (ox, oz) in [(-1, 0), (1, 0), (0, -1), (0, 1)] { let a = x + ox * N, b = z + oz * N, cx: Double = mx + Double(ox) * n / 2, cz: Double = mz + Double(oz) * n / 2
                if !mine(a, b) { // inwards is the other way
                    let inX = Double(-ox), inZ = Double(-oz), t: Double = atan2(-inX, inZ); put("bay", cx, cz, t, Annex.seen(Double(ox), Double(oz)))
                    for (y0, y1) in rows { let along = ox == 0; panes.append(LightField.Box(V3(cx - (along ? 1.5 : 0) + Double(ox) * 0.14, y0 + 0.05, cz - (along ? 0 : 1.5) + Double(oz) * 0.14), V3(cx + (along ? 1.5 : 0) + Double(ox) * 0.14, y1 - 0.05, cz + (along ? 0 : 1.5) + Double(oz) * 0.14))) }
                } else if old(a, b), oz == 1 { put("lintel", mx, home.z0, 0, Annex.seen(0, -1) | Annex.seen(0, 1)); holes.append(LightField.Box(V3(X, -0.05, home.z0 - 0.95), V3(X + n, Annex.head(H) + 0.02, home.z0 + 0.36))); over.append(LightField.Box(V3(X, Annex.head(H), home.z0 - 0.75), V3(X + n, H, home.z0)))
                    // a post at each end of the run
                    if !(mine(x - N, z) && !old(x - N, z)) { put("side", X + 0.075, home.z0) }; if !(mine(x + N, z) && !old(x + N, z)) { put("side", X + n - 0.075, home.z0) } }
            }
            for (ox, oz) in [(-1, -1), (1, -1)] where !mine(x + ox * N, z) && !mine(x, z + oz * N) { put("corner", mx + Double(ox) * (n / 2 + 0.145), mz + Double(oz) * (n / 2 + 0.145), 0, Annex.seen(Double(ox), 0) & Annex.seen(0, Double(oz))) }
            // whatever stood in the yard has to go
            holes.append(LightField.Box(V3(X - 0.32, -1, max(-2, Z - 0.6)), V3(X + n + 0.32, H + 1, min(Z + n, home.z0 - 0.75))))
        } }
    }
    private mutating func slab(_ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double, _ y0: Double, _ y1: Double) {
        let k = UInt32(floor.p.count); for (x, z) in [(x0, z0), (x1, z0), (x1, z1), (x0, z1)] { floor.p.append(F3(Float(x), Float(y1), Float(-z))); floor.n.append(F3(0, 1, 0)); floor.c.append(F3(1, 1, 1)); floor.t += [Float(x / 8), Float(1 - z / 8)] }; floor.i += [k, k + 1, k + 2, k, k + 2, k + 3]
        let g: Double = 0.31, j = UInt32(floor.p.count); for (x, z) in [(x0 - g, z0 - g), (x1 + g, z0 - g), (x1 + g, z1), (x0 - g, z1)] { floor.p.append(F3(Float(x), 0.004, Float(-z))); floor.n.append(F3(0, 1, 0)); floor.c.append(F3(1, 1, 1)); floor.t += [Float(x / 8), Float(1 - z / 8)] }; floor.i += [j, j + 1, j + 2, j, j + 2, j + 3]
        let e = 0.31; for (a, b, c, d, n) in [(x0 - e, z0 - e, x1 + e, z0 - e, F3(0, 0, 1)), (x0 - e, z0 - e, x0 - e, z1, F3(-1, 0, 0)), (x1 + e, z0 - e, x1 + e, z1, F3(1, 0, 0))] { let q = UInt32(rim.p.count); for (x, z, y) in [(a, b, y0), (c, d, y0), (c, d, 0.0), (a, b, 0.0)] { rim.p.append(F3(Float(x), Float(y), Float(-z))); rim.n.append(n); rim.c.append(F3(1, 1, 1)); rim.t += [Float(0), Float(0)] }; rim.i += [q, q + 1, q + 2, q, q + 2, q + 3, q, q + 2, q + 1, q, q + 3, q + 2] }
    }
    /// Is this place inside what's been cleared? Given in the game's own floor plan.
    public func clears(_ x: Double, _ z: Double) -> Bool { holes.contains { $0.lo.y < -0.5 && x > $0.lo.x && x < $0.hi.x && z > $0.lo.z && z < $0.hi.z } }
    static let ground: Set<String> = ["ground", "asphalt", "flags", "kerb", "lawn", "roadPaint", "floor_concrete", "floor_tile", "slabEdge", "sunbeams", "wash", "hull"]
    /// The holes that go through this piece of the building.
    public func through(_ m: Pack.Mesh) -> [LightField.Box] {
        if Annex.ground.contains(m.mat) { return [] }
        return holes.filter { b in Double(m.lo[0]) < b.hi.x && Double(m.hi[0]) > b.lo.x && Double(m.lo[1]) < b.hi.y && Double(m.hi[1]) > b.lo.y && Double(-m.hi[2]) < b.hi.z && Double(-m.lo[2]) > b.lo.z }
    }
}

/// A shape from a file with boxes cut out of it.
public struct Cut {
    public private(set) var p: [F3], n: [F3], c: [F4]?, uv: [Float]?, i: [UInt32] = []
    public init(_ k: Pack, _ m: Pack.Mesh, _ holes: [LightField.Box]) {
        p = k.points(m); n = k.normals(m); c = k.colours(m); uv = m.uv.map { k.numbers($0, m.n * 2, Float.self) }; let t = k.triangles(m, full: true); i.reserveCapacity(t.count)
        // the same boxes the way the phone's scene has them, as six planes each
        let boxes: [(lo: F3, hi: F3)] = holes.map { b in (F3(Float(b.lo.x), Float(b.lo.y), Float(-b.hi.z)), F3(Float(b.hi.x), Float(b.hi.y), Float(-b.lo.z))) }
        for f in stride(from: 0, to: t.count, by: 3) {
            var l: [[UInt32]] = [[t[f], t[f + 1], t[f + 2]]]
            for b in boxes { var next: [[UInt32]] = []; for q in l { carve(q, b, &next) }; l = next }
            for q in l where q.count > 2 { for k in 1..<q.count - 1 { i.append(q[0]); i.append(q[k]); i.append(q[k + 1]) } }
        }
    }
    /// Everything of one flat piece that's outside a box.
    private mutating func carve(_ q: [UInt32], _ b: (lo: F3, hi: F3), _ out: inout [[UInt32]]) {
        for a in 0..<3 { if q.allSatisfy({ p[Int($0)][a] <= b.lo[a] + 1e-5 }) || q.allSatisfy({ p[Int($0)][a] >= b.hi[a] - 1e-5 }) { out.append(q); return } }
        var left = q
        for a in 0..<3 { for up in [false, true] { let at: Float = up ? b.hi[a] : b.lo[a]; let (outside, inside) = split(left, a, at, up); if outside.count > 2 { out.append(outside) }; left = inside; if left.count < 3 { return } } }
    }
    private mutating func split(_ q: [UInt32], _ a: Int, _ at: Float, _ up: Bool) -> ([UInt32], [UInt32]) {
        var o: [UInt32] = [], s: [UInt32] = []; func d(_ k: UInt32) -> Float { let v: Float = p[Int(k)][a] - at; return up ? v : -v }
        for j in q.indices { let u = q[j], w = q[(j + 1) % q.count], du = d(u), dw = d(w); if du > 0 { o.append(u) } else { s.append(u) }; if (du > 0) != (dw > 0), abs(du - dw) > 1e-9 { let m = between(u, w, du / (du - dw)); o.append(m); s.append(m) } }
        return (o, s)
    }
    private mutating func between(_ a: UInt32, _ b: UInt32, _ k: Float) -> UInt32 {
        let i = Int(a), j = Int(b), h: Float = 1 - k; let q: F3 = p[i] * h + p[j] * k, m: F3 = n[i] * h + n[j] * k; p.append(q); let l: Float = (m.x * m.x + m.y * m.y + m.z * m.z).squareRoot(); n.append(l > 1e-6 ? m / l : n[i])
        if let e = c { let v: F4 = e[i] * h + e[j] * k; c!.append(v) }; if let e = uv { let s: Float = e[2 * i] * h + e[2 * j] * k, t: Float = e[2 * i + 1] * h + e[2 * j + 1] * k; uv!.append(s); uv!.append(t) }; return UInt32(p.count - 1)
    }
}

/// A lot of small pieces from a file joined up, one shape for each material, so there's little for the phone to draw.
public struct Joint { public var mat: String, p: [F3] = [], n: [F3] = [], c: [F4] = [], uv: [Float] = [], i: [UInt32] = []
    /// Each stands with its middle at x and z, lying along x or else along z.
    public static func up(_ l: [RoomWork.Piece], _ k: Pack) -> [Joint] {
        var out: [String: Joint] = [:]
        for q in l { let to = F3(Float(q.x), 0, Float(-q.z)), along = q.along; func r(_ v: F3) -> F3 { along ? v : F3(v.z, v.y, -v.x) }
            for i in k.head.items?[q.item] ?? [] { let m = k.head.meshes[i]; var j = out[m.mat] ?? Joint(mat: m.mat); out[m.mat] = nil; let o = UInt32(j.p.count)
                j.p.append(contentsOf: k.points(m).map { r($0) + to }); j.n.append(contentsOf: k.normals(m).map(r)); j.c.append(contentsOf: k.colours(m) ?? [F4](repeating: F4(1, 1, 1, 1), count: m.n)); j.uv.append(contentsOf: m.uv.map { k.numbers($0, m.n * 2, Float.self) } ?? [Float](repeating: 0, count: m.n * 2))
                j.i.append(contentsOf: k.triangles(m, full: true).map { $0 + o }); out[m.mat] = j } }
        return out.values.sorted { $0.mat < $1.mat }
    }
}
