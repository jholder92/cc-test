import Foundation

/// Plain lists of points, before a graphics library has them.
public struct Shape { public var p: [F3] = [], n: [F3] = [], c: [F3] = [], i: [UInt32] = []; public init() {} }

/// Holds of every colour on one wall, joined into a single shape so the phone draws them all at once.
public struct Moulds {
    private var moulds: [String: Shape] = [:]
    public init(_ m: Pack) { for (k, i) in m.head.holds ?? [:] { let q = m.head.meshes[i]; var s = Shape(); s.p = m.points(q); s.n = m.normals(q); s.c = m.colours(q)?.map { F3($0.x, $0.y, $0.z) } ?? Array(repeating: F3(1, 1, 1), count: q.n); s.i = m.triangles(q); moulds[k] = s } }
    /// In the wall's own space, before it is stood in the room.
    public func shape(_ w: PlacedWall, tints: [F3], only: Int? = nil) -> Shape? {
        let sh = w.frame.shape, W = Double(w.width), base = w.frame.base; var o = Shape(); let pale = F3(repeating: 0.6)
        for r in w.routes where only == nil || r.id == only { let col = tints[r.color % tints.count]
            for h in r.holds {
                let kind = h.isVolume ? (h.rot > 1 ? "volume_wedge" : h.rot > 0.3 ? "volume_dome" : "volume") : h.shape.rawValue; guard let m = moulds[kind] ?? moulds["jug"] else { continue }
                // the wall is drawn mirrored: u runs right to left across its own floor plan
                func flat(_ v: V3) -> F3 { F3(Float(-v.x), Float(v.y), Float(-v.z)) }
                func cross(_ a: F3, _ b: F3) -> F3 { F3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }
                func unit(_ a: F3) -> F3 { a / max(1e-9, (a * a).sum().squareRoot()) }
                let q = sh.point(h.u, h.s), at = F3(Float(W - q.x), Float(q.y), Float(-(base + q.z))), n = flat(sh.outward(h.u, h.s)), up0 = flat(sh.upward(h.u, h.s)), right0 = unit(cross(up0, n)), c = Float(cos(h.rot)), s = Float(sin(h.rot)), up: F3 = up0 * c - right0 * s, right = cross(up, n), k = Float(h.size), from = UInt32(o.p.count), tint: F3 = h.isVolume ? (col + pale) * 0.5 : col
                // moulds face away from the panel along their own -z
                for i in m.p.indices { let p = m.p[i] * k, d = m.n[i]; let px: F3 = right * (-p.x), py: F3 = up * p.y, pz: F3 = n * (-p.z), dx: F3 = right * (-d.x), dy: F3 = up * d.y, dz: F3 = n * (-d.z); o.p.append(at + px + py + pz); o.n.append(unit(dx + dy + dz)); o.c.append(m.c[i] * tint) }
                o.i += m.i.map { $0 + from }
            } }
        return o.i.isEmpty ? nil : o
    }
}
public extension Pack {
    private static let toLight: [Float] = (0...255).map { Float(pow(Double($0) / 255, 2.2)) }
    func normals(_ m: Mesh) -> [F3] { let q = numbers(m.m, m.n * 3, Int8.self); return (0..<m.n).map { (i: Int) -> F3 in let j = 3 * i, v = F3(Float(q[j]), Float(q[j + 1]) + 1e-5, Float(q[j + 2])); return v / (v * v).sum().squareRoot() } }
    /// Amounts of light, with how solid it is in w.
    func colours(_ m: Mesh) -> [F4]? { m.c.map { let q = numbers($0, m.n * 4, UInt8.self), l = Pack.toLight; return (0..<m.n).map { (i: Int) -> F4 in let j = 4 * i, a = Float(q[j + 3]) / 255; return F4(l[Int(q[j])], l[Int(q[j + 1])], l[Int(q[j + 2])], a) } } }
}
