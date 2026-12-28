import Foundation

/// A climbing harness cut to fit one body: a padded belt, two leg loops, the straps between them, a belay loop and loops for gear. It follows the same bones as the clothes under it.
public struct Harness {
    public private(set) var shape = Shape(), bones: [SIMD4<UInt16>] = [], weights: [F4] = [], front = 0.185
    private struct Skin { var p: [V3], bone: [SIMD4<UInt16>], w: [F4] }
    private var skin: Skin
    static let kits: [(F3, F3)] = [("#c9502f", "#efe6d3"), ("#1f6f6b", "#e2a63a"), ("#2b2f36", "#c9502f"), ("#2b3a55", "#7fb2d6"), ("#d99a2b", "#23262b"), ("#7f9a78", "#efe6d3"), ("#5b3a66", "#e2a63a"), ("#23262b", "#7fb2d6")].map { (light($0.0), light($0.1)) }
    private static func light(_ h: String) -> F3 { let v = UInt32(h.dropFirst(), radix: 16)!; func l(_ b: UInt32) -> Float { Float(pow(Double(b & 255) / 255, 2.2)) }; return F3(l(v >> 16), l(v >> 8), l(v)) }

    /// Everything here is in the phone's own axes, where people face along -z.
    public init(_ k: Pack, _ h: Pack.Human, kit: Int) {
        let m = k.head.meshes[h.mesh], pts = k.points(m), bi = k.numbers(m.bi!, m.n * 4, UInt8.self), bw = k.numbers(m.bw!, m.n * 4, UInt8.self), J = h.joints.map { V3($0[0], $0[1], $0[2]) }, s = h.scale, hip = J[1]; skin = Skin(p: [], bone: [], w: [])
        for i in stride(from: 0, to: m.n, by: 1) { let y = Double(pts[i].y); guard y > hip.y - 0.3 * s, y < hip.y + 0.26 * s else { continue }; var top = 0; for j in 1..<4 where bw[4 * i + j] > bw[4 * i + top] { top = j }; guard [1, 2, 3, 14, 17].contains(Int(bi[4 * i + top])) else { continue }
            let q = SIMD4<UInt16>(UInt16(bi[4 * i]), UInt16(bi[4 * i + 1]), UInt16(bi[4 * i + 2]), UInt16(bi[4 * i + 3])), w = F4(Float(bw[4 * i]), Float(bw[4 * i + 1]), Float(bw[4 * i + 2]), Float(bw[4 * i + 3])); skin.p.append(V3(Double(pts[i].x), y, Double(pts[i].z))); skin.bone.append(q); skin.w.append(w / max(1, w.sum())) }
        let (c1, c2) = Harness.kits[kit % Harness.kits.count], dark = c2 * 0.35 + F3(0.012, 0.012, 0.014), n = 56, beltY = hip.y + 0.085 * s
        // ---- the belt: tall and padded at the back, a plain strap at the front
        let ring = Harness.outline(skin.p, V3(0, beltY, 0), V3(1, 0, 0), V3(0, 0, -1), .up, 0.045 * s, n)
        func belt(_ a: Double) -> (at: V3, out: V3, back: Double) { let i = a / (2 * .pi) * Double(n), j = Int(i.rounded(.down)), t = i - Double(j), r = mix(ring[(j % n + n) % n], ring[((j + 1) % n + n) % n], t), d = V3(sin(a), 0, -cos(a)), front = 0.5 + 0.5 * cos(a); return (V3(0, beltY - 0.018 * s * front, 0) + d * (r + 0.004), d, 1 - smooth((front - 0.62) / 0.3)) }
        var grid: [[V3]] = [], paint: [[F3]] = []; let cut: [(h: Double, o: Double, c: Int)] = [(-0.5, 0, 1), (-0.5, 0.6, 1), (-0.41, 0.85, 1), (-0.4, 1, 0), (-0.13, 1.1, 0), (-0.12, 1.32, 2), (0.12, 1.32, 2), (0.13, 1.1, 0), (0.4, 1, 0), (0.41, 0.85, 1), (0.5, 0.6, 1), (0.5, 0, 1)]
        for i in 0..<n * 2 { let b = belt(Double(i) / Double(n * 2) * 2 * .pi), tall = mix(0.045, 0.092, b.back) * s, fat = mix(0.006, 0.013, b.back) * s; grid.append(cut.map { b.at + V3(0, $0.h * tall, 0) + b.out * ($0.o * fat) }); paint.append(cut.map { [c1, dark, c2][$0.c] }) }
        sheet(grid, paint, round: true)
        // ---- leg loops
        var fore: [V3] = [], rear: [V3] = []
        for (sd, j) in [(-1.0, 14), (1.0, 17)] { let axis = (J[j + 1] - J[j]).unit, mid = J[j] + axis * (0.115 * s), x = V3(1, 0, 0).without(axis).unit * sd, z = V3(0, 0, -1).without(axis).unit, side = skin.p.filter { $0.x * sd > -0.004 }, r = Harness.outline(side, mid, x, z, axis, 0.035 * s, 36), hug = 0.012 * s
            var g: [[V3]] = [], c: [[F3]] = []; for i in 0..<36 { let a = Double(i) / 36 * 2 * .pi, d: V3 = x * sin(a) + z * cos(a), inner = max(0, -sin(a)), at: V3 = mid + d * (min(r[i], inner > 0.4 ? abs(mid.x) / max(0.3, inner) - 0.004 : 9) + 0.003) + axis * (-0.02 * s * sin(a) - 0.012 * s * cos(a)), tall = mix(0.056, 0.04, inner) * s, fat = mix(hug, hug * 0.5, inner); g.append(cut.map { at - axis * ($0.h * tall) + d * ($0.o * fat) }); c.append(cut.map { [c1, dark, c2][$0.c] }) }
            sheet(g, c, round: true); fore.append(g[0][6]); rear.append(g[18][6]) }
        // ---- the straps that hold it together
        let face = skin.p.filter { abs($0.x) < 0.05 && abs($0.y - hip.y + 0.03 * s) < 0.07 * s }.map { hip.z - $0.z }.max() ?? 0.14; self.front = min(0.19, face / s + 0.026)
        let loop = V3(0, hip.y - 0.045 * s, hip.z - self.front * s), tie = belt(0).at + V3(0, 0, -0.012 * s), low = V3(0, loop.y - 0.05 * s, loop.z + 0.03 * s)
        strap([fore[0], mix(fore[0], low, 0.6) + V3(0, -0.004, -0.012 * s), low, mix(fore[1], low, 0.6) + V3(0, -0.004, -0.012 * s), fore[1]], { _ in V3(0, 0.25, -1) }, 0.026 * s, 0.005 * s, dark)
        for sd in [-1.0, 1] { strap([belt(sd * 0.09).at + V3(0, 0, -0.004), tie + V3(sd * 0.007 * s, -0.012 * s, -0.012 * s), V3(sd * 0.007 * s, loop.y + 0.045 * s, loop.z + 0.012 * s), V3(sd * 0.007 * s, loop.y + 0.02 * s, loop.z + 0.034 * s), tie + V3(sd * 0.007 * s, -0.02 * s, 0.006 * s)], { _ in V3(sd, 0, -0.2) }, 0.013 * s, 0.004 * s, c2)
            let hang = belt(.pi - sd * 0.5), q = rear[sd < 0 ? 0 : 1]; strap([hang.at + hang.out * 0.004 - V3(0, 0.03 * s, 0), mix(hang.at, q, 0.35) + V3(sd * 0.004, 0, 0.03 * s), mix(hang.at, q, 0.7) + V3(0, 0, 0.034 * s), q + V3(0, 0, 0.004)], { _ in V3(0, 0.1, 1) }, 0.012 * s, 0.002, dark) }
        // the belay loop: stitched, and in a colour of its own
        var l: [V3] = []; for i in 0...20 { let a = Double(i) / 20 * 2 * .pi; l.append(loop + V3(0, cos(a) * 0.048 * s, sin(a) * 0.017 * s)) }; strap(l, { i in let a = Double(i) / 20 * 2 * .pi; return V3(0, cos(a) * 0.35, sin(a)) }, 0.017 * s, 0.005 * s, Harness.light("#d8472b"))
        // ---- gear loops, and the buckles
        for sd in [-1.0, 1] { for (a0, a1, drop) in [(0.75, 1.35, 0.052), (1.5, 2.15, 0.05)] { var q: [V3] = []; for i in 0...12 { let t = Double(i) / 12, b = belt(sd * mix(a0, a1, t)), e = sin(t * .pi); q.append(b.at + b.out * ((0.012 + 0.014 * e) * s) - V3(0, (0.012 + drop * pow(e, 0.6)) * s, 0)) }; cord(q, 0.0036 * s, dark) }
            let b = belt(sd * 0.42); block(b.at + b.out * (0.012 * s), b.out, 0.034 * s, 0.03 * s, 0.006 * s, F3(0.42, 0.43, 0.45)) }
    }
    /// How far out a body comes, all the way round. `x` and `z` are the directions of a quarter turn and of no turn at all.
    private static func outline(_ p: [V3], _ mid: V3, _ x: V3, _ z: V3, _ axis: V3, _ reach: Double, _ n: Int) -> [Double] {
        var r = [Double](repeating: 0, count: n); for q in p { let d = q - mid; guard abs(d.dot(axis)) < reach else { continue }; let u = d.dot(x), v = d.dot(z), l = hypot(u, v); if l > 0.3 { continue }; let a = atan2(u, v), i = ((Int((a / (2 * .pi) * Double(n)).rounded()) % n) + n) % n; r[i] = max(r[i], l) }
        let some = r.filter { $0 > 0 }, usual = some.reduce(0, +) / Double(max(1, some.count)); for i in 0..<n where r[i] == 0 { var a = 0.0, b = 0.0; for k in 1..<n { if a == 0 { a = r[(i + k) % n] }; if b == 0 { b = r[(i - k + n) % n] } }; r[i] = a > 0 && b > 0 ? (a + b) / 2 : usual }
        // webbing spans hollows instead of following them
        let wide = r.indices.map { i in max(r[i], (r[(i + 1) % n] + r[(i + n - 1) % n]) / 2) }; return wide.indices.map { i in let a = wide[(i + n - 2) % n], b = wide[(i + n - 1) % n], c = wide[i], d = wide[(i + 1) % n], e = wide[(i + 2) % n]; return max(c - 0.002, (a + b * 2 + c * 3 + d * 2 + e) / 9) }
    }
    private mutating func bind(_ p: V3) { var best = 0, d = 1e9; for (i, q) in skin.p.enumerated() { let e = q - p, l = e.dot(e); if l < d { d = l; best = i } }; bones.append(skin.bone[best]); weights.append(skin.w[best]) }
    /// Rows of points joined into a surface. `round`: the last row joins the first.
    private mutating func sheet(_ g: [[V3]], _ c: [[F3]], round: Bool) {
        let a = g.count, b = g[0].count, from = UInt32(shape.p.count), rows = round ? a + 1 : a; var up = 0.0
        for i in 0..<rows { let r = g[i % a], next = g[round ? (i + 1) % a : min(a - 1, i + 1)], last = g[round ? (i + a - 1) % a : max(0, i - 1)]; if i > 0 { up += (r[b / 2] - g[i - 1][b / 2]).length }; var side = 0.0
            for j in 0..<b { let q = r[min(b - 1, j + 1)] - r[max(0, j - 1)], n = q.cross(next[j] - last[j]).unit; if j > 0 { side += (r[j] - r[j - 1]).length }; shape.p.append(F3(Float(r[j].x), Float(r[j].y), Float(r[j].z))); shape.n.append(F3(Float(n.x), Float(n.y), Float(n.z))); shape.c.append(c[i % a][j]); shape.t.append(Float(side / 0.28)); shape.t.append(Float(up / 0.28)) }
            if i < a || !round { bind(r[b / 2]); let w = weights.count - 1; for _ in 1..<b { bones.append(bones[w]); weights.append(weights[w]) } } else { for j in 0..<b { bones.append(bones[Int(from) + j]); weights.append(weights[Int(from) + j]) } } }
        // outwards is away from the middle of everything
        let mid = g.flatMap { $0 }.reduce(V3(), +) / Double(a * b); var out = 0.0; for i in Int(from)..<shape.p.count { let p = shape.p[i], n = shape.n[i]; out += V3(Double(n.x), Double(n.y), Double(n.z)).dot(V3(Double(p.x), Double(p.y), Double(p.z)) - mid) }; let flip = round && out < 0; if flip { for i in Int(from)..<shape.p.count { shape.n[i] = -shape.n[i] } }
        for i in 0..<UInt32(rows - 1) { for j in 0..<UInt32(b - 1) { let q = from + i * UInt32(b) + j, r = q + 1, s = q + UInt32(b), t = s + 1; shape.i += flip ? [q, s, r, r, s, t] : [q, r, s, r, t, s] } }
    }
    /// A length of flat webbing through a few places. `out` says which way its face looks at each.
    private mutating func strap(_ p: [V3], _ out: (Int) -> V3, _ w: Double, _ fat: Double, _ c: F3) {
        var g: [[V3]] = []; let q = Harness.curve(p, 5); for (i, v) in q.enumerated() { let t = (q[min(q.count - 1, i + 1)] - q[max(0, i - 1)]).unit, o = out(min(p.count - 1, i / 5)).without(t).unit, x = t.cross(o); g.append([v - x * (w / 2) - o * (fat / 2), v - x * (w / 2) + o * (fat / 2), v - x * (w * 0.46) + o * (fat * 0.6), v + x * (w * 0.46) + o * (fat * 0.6), v + x * (w / 2) + o * (fat / 2), v + x * (w / 2) - o * (fat / 2), v - x * (w / 2) - o * (fat / 2)]) }; sheet(g, g.map { $0.map { _ in c } }, round: false)
    }
    private mutating func cord(_ p: [V3], _ r: Double, _ c: F3) {
        var g: [[V3]] = [], x = V3(); for (i, v) in p.enumerated() { let t = (p[min(p.count - 1, i + 1)] - p[max(0, i - 1)]).unit; x = (i == 0 ? t.cross(abs(t.y) < 0.9 ? .up : V3(1, 0, 0)) : x.without(t)).unit; let y = t.cross(x); g.append((0...7).map { let a = Double($0) / 7 * 2 * .pi; return v + x * (cos(a) * r) - y * (sin(a) * r) }) }; sheet(g, g.map { $0.map { _ in c } }, round: false)
    }
    private mutating func block(_ at: V3, _ out: V3, _ w: Double, _ h: Double, _ d: Double, _ c: F3) { let x = V3.up.cross(out).unit, y = V3.up; let o: [(Double, Double)] = [(0.5, 0), (0.5, 0.7), (0.42, 1), (0, 1.05)]; var g: [[V3]] = []; for i in 0...16 { let a = -Double(i) / 16 * 2 * .pi, e = pow(pow(abs(cos(a)), 6) + pow(abs(sin(a)), 6), -1.0 / 6); g.append(o.map { q in at + x * (cos(a) * e * w * q.0) + y * (sin(a) * e * h * q.0) + out * (d * q.1) }) }; sheet(g, g.map { $0.map { _ in c } }, round: false) }
    private static func curve(_ p: [V3], _ k: Int) -> [V3] { var o: [V3] = []; for i in 0..<p.count - 1 { let a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(p.count - 1, i + 2)]; for j in 0..<k { let t = Double(j) / Double(k), t2 = t * t, t3 = t2 * t, p1: V3 = (c - a) * t, p2: V3 = (a * 2 - b * 5 + c * 4 - d) * t2, p3: V3 = (b * 3 - a - c * 3 + d) * t3; o.append((b * 2 + p1 + p2 + p3) * 0.5) } }; o.append(p[p.count - 1]); return o }
}
