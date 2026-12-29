import Foundation

/// Plain lists of points, before a graphics library has them. `t` is how glossy each point is, and whether it is steel.
public struct Shape { public var p: [F3] = [], n: [F3] = [], c: [F3] = [], t: [Float] = [], i: [UInt32] = []; public init() {} }

/// Holds of every colour on one wall, joined into a single shape so the phone draws them all at once.
/// blender/moulds.py makes a few designs of each kind, every one of them twice: for close up, and with a tenth of the triangles.
public struct Moulds {
    struct Mould { var p: [F3] = [], n: [F3] = [], pale: [Float] = [], gloss: [Float] = [], chalk: [Float] = [], steel: [Float] = [], i: [UInt32] = [] }
    private var near: [HoldShape: [Mould]] = [:]; private(set) var far: [HoldShape: [Mould]] = [:]
    public init(_ m: Pack) {
        let all = m.head.holds ?? [:]
        for k in HoldShape.allCases { for n in 0..<16 { guard let a = all["\(k.rawValue)\(n)"], let b = all["\(k.rawValue)\(n)~"] else { break }; near[k, default: []].append(Moulds.open(m, a)); far[k, default: []].append(Moulds.open(m, b)) } }
    }
    private static func open(_ m: Pack, _ i: Int) -> Mould {
        let q = m.head.meshes[i], c = m.colours(q) ?? []; var o = Mould(); o.p = m.points(q); o.n = m.normals(q); o.i = m.triangles(q)
        o.pale = c.map(\.x); o.gloss = c.map(\.y); o.chalk = c.map(\.z); o.steel = c.map { $0.w < 0.5 ? 1 : 0 }; return o
    }
    /// A number between 0 and 1 that always comes out the same for the same hold.
    static func chance(_ h: Hold, _ k: Double) -> Double { let v = sin(h.u * 127.1 + h.s * 311.7 + k * 74.7) * 43758.5453; return v - v.rounded(.down) }

    /// In the wall's own space, before it is stood in the room. `today` is for how much chalk has built up.
    public func shape(_ w: PlacedWall, tints: [F3], only: Int? = nil, small: Bool = false, today: Int = 0) -> Shape? {
        if Rock.special(w.def) { return nil }; let sh = w.upright, W = Double(w.width), base = w.frame.base; var o = Shape()
        if only == nil { let bare = WallShape(w.def, width: W); for v in w.volumes ?? [] { v.build(into: &o) { q in let p = bare.point(q.x, q.y), n = bare.outward(q.x, q.y), a = p + n * q.z; return F3(Float(W - a.x), Float(a.y), Float(-(base + a.z))) } } }
        o.t = [Float](repeating: 0, count: o.p.count * 2)
        // the wall is drawn mirrored: u runs right to left across its own floor plan
        func flat(_ v: V3) -> F3 { F3(Float(-v.x), Float(v.y), Float(-v.z)) }
        func cross(_ a: F3, _ b: F3) -> F3 { F3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }
        func unit(_ a: F3) -> F3 { a / max(1e-9, (a * a).sum().squareRoot()) }
        let kinds = small ? far : near, white = F3(0.86, 0.85, 0.83), metal = F3(0.78, 0.77, 0.75)
        // a setter mostly reaches into one box of holds for a route
        var all: [(h: Hold, tint: F3, used: Float, box: Int)] = []
        if w.def.style == "board", w.bare != true { for (i, q) in Boards.layout(w.def, width: Double(w.width)).enumerated() { all.append((q.hold, Boards.tones[q.tone], 0.8, i / 9 % 7)) } }
        for r in w.routes where !w.def.fixed && (only == nil || r.id == only) { let tint = tints[r.color % tints.count], used = Float(0.5 + 0.5 * (1 - r.freshness(today))); for (j, h) in r.holds.enumerated() where !h.isVolume && r.broken?.contains(j) != true { all.append((h, tint, used, r.id % 7)) } }
        if only == nil && w.def.style == "spray" && w.bare != true { for (h, c, b) in RouteSetter.spray(w, colors: tints.count) { all.append((h, tints[c], 1, b)) } }
        for (h, tint, used, box) in all {
                guard let l = kinds[h.shape], !l.isEmpty else { continue }
                let pick = Moulds.chance(h, 1) < 0.55 ? box % l.count : Int(Moulds.chance(h, 2) * Double(l.count)) % l.count, m = l[pick], flip: Float = Moulds.chance(h, 3) < 0.5 ? -1 : 1
                let q = sh.point(h.u, h.s), at = F3(Float(W - q.x), Float(q.y), Float(-(base + q.z))), n = flat(sh.outward(h.u, h.s)), up0 = flat(sh.upward(h.u, h.s)), right0 = unit(cross(up0, n))
                let c = Float(cos(h.rot)), s = Float(sin(h.rot)), up: F3 = up0 * c - right0 * s, right = cross(up, n), k = Float(h.size), from = UInt32(o.p.count)
                let chalky: Float = used * Float(0.35 + 0.65 * Moulds.chance(h, 4)) * (h.foot ? 0.25 : 1), dual = Moulds.chance(h, 5) < (h.foot ? 0 : 0.6), X = right * -flip, Z = n * -1
                // moulds face away from the panel along their own -z; half of them are cast the other way round
                for i in m.p.indices {
                    let p = m.p[i] * k, d = m.n[i]
                    let px: F3 = X * p.x, py: F3 = up * p.y, pz: F3 = Z * p.z; o.p.append(at + px + py + pz)
                    let dx: F3 = X * d.x, dy: F3 = up * d.y, dz: F3 = Z * d.z; o.n.append(unit(dx + dy + dz))
                    if m.steel[i] > 0 { o.c.append(metal * m.pale[i]); o.t.append(0); o.t.append(1); continue }
                    let dust: Float = min(0.8, m.chalk[i] * chalky), a: F3 = tint * (1 - dust), b: F3 = white * dust; o.c.append((a + b) * m.pale[i]); o.t.append(dual ? m.gloss[i] : 0); o.t.append(0)
                }
                if flip > 0 { for j in m.i { o.i.append(j + from) } } else { for f in stride(from: 0, to: m.i.count, by: 3) { o.i.append(m.i[f] + from); o.i.append(m.i[f + 2] + from); o.i.append(m.i[f + 1] + from) } }
        }
        return o.i.isEmpty ? nil : o
    }
}
public extension Pack {
    private static let toLight: [Float] = (0...255).map { Float(pow(Double($0) / 255, 2.2)) }
    func normals(_ m: Mesh) -> [F3] { let q = numbers(m.m, m.n * 3, Int8.self); return (0..<m.n).map { (i: Int) -> F3 in let j = 3 * i, v = F3(Float(q[j]), Float(q[j + 1]) + 1e-5, Float(q[j + 2])); return v / (v * v).sum().squareRoot() } }
    /// Amounts of light. Soft shadows on the floor are how much light they let past, because graphics chips are told to ignore see-through corners.
    func colours(_ m: Mesh) -> [F4]? { m.c.map { let q = numbers($0, m.n * 4, UInt8.self), l = Pack.toLight; if m.mat == "contact" { return (0..<m.n).map { let k = 1 - 0.985 * Float(q[4 * $0 + 3]) / 255; return F4(k, k, k, 1) } }; return (0..<m.n).map { (i: Int) -> F4 in let j = 4 * i, a = Float(q[j + 3]) / 255; return F4(l[Int(q[j])], l[Int(q[j + 1])], l[Int(q[j + 2])], a) } } }
}
