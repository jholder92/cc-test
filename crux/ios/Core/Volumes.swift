import Foundation

/// A big wooden shape bolted to a wall, with holds on it. It is part of the climbing surface: everyone's hands, arms and hips go round it.
public struct Volume: Codable, Equatable {
    public var u: Double, s: Double, size: Double, rot: Double, kind: Int, tint: Int
    /// Corners across, up and out from the panel at size 1, and the faces between them.
    struct Form { let v: [V3], faces: [[Int]]; let planes: [(a: Double, b: Double, c: Double)], reach: Double
        init(_ v: [V3], _ f: [[Int]]) { self.v = v; faces = f; reach = v.map { hypot($0.x, $0.y) }.max()!
            planes = f.map { q in let o = v[q[0]], n = (v[q[1]] - o).cross(v[q[2]] - o); return (-n.x / n.z, -n.y / n.z, (n.x * o.x + n.y * o.y) / n.z + o.z) } }
        /// A many-sided block with a smaller, shifted copy of its base for a top.
        static func block(_ n: Int, top: Double, high: Double, shift: V3, wide: Double = 1) -> Form { var v: [V3] = []; for k in [1.0, top] { for i in 0..<n { let a = Double(i) / Double(n) * 2 * .pi + .pi / 2; v.append(V3(cos(a) * k * wide, sin(a) * k, k == 1 ? 0 : high) + (k == 1 ? V3() : shift)) } }; return Form(v, (0..<n).map { [$0, ($0 + 1) % n, n + ($0 + 1) % n, n + $0] } + [Array(n..<2 * n)]) }
    }
    static let forms: [Form] = [
        .block(3, top: 0.3, high: 0.42, shift: V3(0, 0.02, 0)),
        .block(6, top: 0.46, high: 0.34, shift: V3(0, 0.12, 0)),
        Form([V3(-1, -0.66, 0), V3(1, -0.66, 0), V3(0.84, 0.6, 0), V3(-0.84, 0.6, 0), V3(-0.6, 0.3, 0.42), V3(0.6, 0.3, 0.42)], [[0, 1, 5, 4], [2, 3, 4, 5], [1, 2, 5], [3, 0, 4]]),
        Form([V3(-1.45, 0, 0), V3(0.1, -0.5, 0), V3(1.3, 0, 0), V3(0.1, 0.5, 0), V3(-0.45, 0.04, 0.32), V3(0.55, 0.04, 0.32)], [[0, 1, 4], [1, 5, 4], [1, 2, 5], [2, 3, 5], [3, 4, 5], [3, 0, 4]]),
        .block(4, top: 0.36, high: 0.4, shift: V3(0.08, 0.1, 0), wide: 0.8),
    ]
    var form: Form { Volume.forms[kind % Volume.forms.count] }
    var reach: Double { form.reach * size }
    /// Turns a place on the volume into a place on the panel.
    func panel(_ x: Double, _ y: Double) -> (u: Double, s: Double) { let c = cos(rot), n = sin(rot); return (u + (x * c - y * n) * size, s + (x * n + y * c) * size) }
    /// How far it stands off the panel at a place: 0 beside it.
    public func height(_ pu: Double, _ ps: Double) -> Double {
        let du = (pu - u) / size, ds = (ps - s) / size; if du * du + ds * ds > form.reach * form.reach { return 0 }
        let c = cos(rot), n = sin(rot), x = du * c + ds * n, y = ds * c - du * n; var h = 9.0; for p in form.planes { h = min(h, p.a * x + p.b * y + p.c) }; return max(0, h) * size
    }
    /// The middle of each face, best to stand on or hang from first.
    var perches: [(u: Double, s: Double)] { let f = form; return f.faces.map { q in let m = q.reduce(V3()) { $0 + f.v[$1] } / Double(q.count); return panel(m.x, m.y) }.sorted { $0.s > $1.s } }

    /// A few to a wall, kept off the edges, the bends and each other, and high enough to stand under.
    static func arrange(_ def: WallDef, width: Int, dice: inout Dice) -> [Volume] {
        guard def.game != true, def.discipline == "boulder" || def.group == "Kids" else { return [] }; let bare = WallShape(def, width: Double(width)), W = Double(width), kids = def.group == "Kids"; var out: [Volume] = []; let want = kids ? 1 : max(1, Int((W * 0.62).rounded())), house = dice.int(0, 2)
        for _ in 0..<160 where out.count < want {
            let v = Volume(u: dice.range(0, W), s: dice.range(kids ? 1 : 1.15, bare.length - 0.55), size: kids ? dice.range(0.3, 0.38) : dice.range(0.36, 0.58), rot: dice.range(-0.5, 0.5) + (dice.chance(0.25) ? .pi : 0), kind: dice.int(0, forms.count - 1), tint: dice.chance(0.7) ? house : dice.int(0, 3)), r = v.reach
            if v.u - r * 0.8 < 0.12 || v.u + r * 0.8 > W - 0.12 || v.s + r * 0.7 > bare.length - 0.12 || v.s - r * 0.8 < 0.75 { continue }
            let a = bare.outward(clamp(v.u - r, 0, W), v.s - r * 0.7), b = bare.outward(clamp(v.u + r, 0, W), min(bare.length, v.s + r * 0.7)), c = bare.outward(v.u, v.s); if a.dot(c) < 0.965 || b.dot(c) < 0.965 || a.dot(b) < 0.95 { continue }
            if out.contains(where: { hypot($0.u - v.u, $0.s - v.s) < $0.reach * 0.86 + r * 0.86 + 0.12 }) { continue }
            out.append(v)
        }
        return out
    }
    static let tints: [F3] = [F3(0.55, 0.37, 0.2), F3(0.09, 0.098, 0.112), F3(0.72, 0.7, 0.65), F3(0.1, 0.24, 0.27)]

    /// The shape itself: flat faces with softened edges, and rows of bolt holes. `place` turns across, up and out into a point, and `turn` a direction.
    func build(into o: inout Shape, place: (V3) -> F3) {
        let f = form, soft = 0.011 / size, colour = Volume.tints[tint % Volume.tints.count]
        func at(_ p: V3) -> F3 { let q = panel(p.x, p.y); return place(V3(q.u, q.s, p.z * size)) }
        func cross(_ a: F3, _ b: F3) -> F3 { F3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }
        func unit(_ a: F3) -> F3 { a / max(1e-9, (a * a).sum().squareRoot()) }
        func add(_ p: F3, _ n: F3, _ c: F3) -> UInt32 { o.p.append(p); o.n.append(n); o.c.append(c); return UInt32(o.p.count - 1) }
        func tri(_ a: UInt32, _ b: UInt32, _ c: UInt32) { let A = o.p[Int(a)], n = cross(o.p[Int(b)] - A, o.p[Int(c)] - A), m = o.n[Int(a)] + o.n[Int(b)] + o.n[Int(c)]; o.i += (n * m).sum() >= 0 ? [a, b, c] : [a, c, b] }
        var inner: [[UInt32]] = []
        for q in f.faces {
            let P = q.map { f.v[$0] }, n = (P[1] - P[0]).cross(P[2] - P[0]).unit, k = P.count
            // each corner moves in from both of its edges by the same amount
            let I = (0..<k).map { i -> V3 in let a = (P[(i + k - 1) % k] - P[i]).unit, b = (P[(i + 1) % k] - P[i]).unit, half = (1 - a.dot(b)) / 2, m = (a + b).unit; return P[i] + m * min(0.2, soft / max(0.15, half.squareRoot())) }
            let A = at(I[0]), N = unit(cross(at(I[1]) - A, at(I[2]) - A)), face = I.map { add(at($0), N, colour) }; inner.append(face); for i in 1..<k - 1 { tri(face[0], face[i], face[i + 1]) }
            // bolt holes on a grid, well inside the face
            let X = (P[1] - P[0]).unit, Y = n.cross(X), gap = 0.125 / size, xs = P.map { ($0 - P[0]).dot(X) }, ys = P.map { ($0 - P[0]).dot(Y) }
            func inside(_ p: V3, _ by: Double) -> Bool { for i in 0..<k { let e = (P[(i + 1) % k] - P[i]).unit; if n.cross(e).dot(p - P[i]) < by { return false } }; return true }
            for (row, y) in stride(from: ys.min()! + gap * 0.5, to: ys.max()!, by: gap).enumerated() { for x in stride(from: xs.min()! + gap * (row % 2 == 0 ? 0.5 : 1), to: xs.max()!, by: gap) { let c = P[0] + X * x + Y * y; if !inside(c, 0.045 / size) { continue }
                for (r, up, shade) in [(0.0092, 0.0011, F3(0.2, 0.19, 0.18)), (0.0058, 0.0022, F3(0.006, 0.006, 0.006))] { let mid = c + n * (up / size), hub = add(at(mid), N, shade); let rim = (0..<8).map { j -> UInt32 in let a = Double(j) * .pi / 4; return add(at(mid + X * (cos(a) * r / size) + Y * (sin(a) * r / size)), N, shade) }; for j in 0..<8 { tri(hub, rim[j], rim[(j + 1) % 8]) } } } }
        }
        // the softened edges, a little worn, and the skirt that meets the panel
        for (a, q) in f.faces.enumerated() { for i in 0..<q.count { let v = q[i], w = q[(i + 1) % q.count], x = inner[a][i], y = inner[a][(i + 1) % q.count]
            if let b = f.faces.firstIndex(where: { r in r.indices.contains { r[$0] == w && r[($0 + 1) % r.count] == v } }) { if b > a { let r = f.faces[b], z = inner[b][r.firstIndex(of: v)!], t = inner[b][r.firstIndex(of: w)!]; tri(x, y, t); tri(x, t, z) } }
            else { let n = o.n[Int(x)], c = add(at(f.v[v] - V3(0, 0, 0.02)), n, colour), d = add(at(f.v[w] - V3(0, 0, 0.02)), n, colour); tri(x, y, d); tri(x, d, c) } } }
        for v in f.v.indices { let round = f.faces.indices.compactMap { a in f.faces[a].firstIndex(of: v).map { inner[a][$0] } }; if round.count > 2 { for i in 1..<round.count - 1 { tri(round[0], round[i], round[i + 1]) } } }
    }
}
