import Foundation

/// The fall mats under a wall: one thick slab of foam in a stretched vinyl cover, joined by wide stuck-down strips.
/// Soft corners, a front that bellies out a little, and shallow dips where people have been landing.
public enum Flooring {
    /// What each point is like, for the shading. `t`: metres across, metres out from the wall; how much it gets landed on, whether it is a strip; how creased it is, metres to the nearest line of stitching.
    public struct Sheet { public var p: [F3] = [], n: [F3] = [], c: [F3] = [], t: [[Float]] = [[], [], []], i: [UInt32] = [] }
    public static let vinyl = F3(0.042, 0.066, 0.112), strip = F3(0.021, 0.026, 0.037)

    private static func noise(_ x: Double, _ y: Double) -> Double {
        func hash(_ a: Double, _ b: Double) -> Double { let v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - v.rounded(.down) }
        let i = x.rounded(.down), j = y.rounded(.down), f = smooth(x - i), g = smooth(y - j)
        return mix(mix(hash(i, j), hash(i + 1, j), f), mix(hash(i, j + 1), hash(i + 1, j + 1), f), g)
    }

    /// `from`: where the wall's face meets the mat. In the wall's own space, like the holds.
    public static func sheet(width W: Double, from: Double, to: Double, height H: Double, seed: Int) -> Sheet {
        let gap = 0.004, x0 = gap, x1 = W - gap, z0 = from, z1 = to - 0.01, R = 0.085, arc = 0.042, off = Double(seed) * 3.7
        // from the flat top, round the shoulder and down the side: how far out and how high
        var rim: [(out: Double, y: Double)] = [(R - arc - 0.014, H), (R - arc, H)]
        for k in 1...5 { let a = Double(k) / 5 * .pi / 2; rim.append((R - arc + arc * sin(a), H - arc + arc * cos(a))) }
        for (y, belly) in [(0.8, 0.004), (0.55, 0.009), (0.3, 0.008), (0.08, 0.002), (0.0, -0.004)] { rim.append((R + belly, H * y * 0.86)) }
        // strips cover the joins between sheets, two metres apart or so
        let sheets = max(1, Int((W / 2.1).rounded())), rows = max(1, Int(((z1 - z0) / 3.6).rounded())), half = 0.052
        let joinsX = (1..<max(2, sheets)).prefix(sheets - 1).map { x0 + (x1 - x0) * Double($0) / Double(sheets) }, joinsZ = (1..<max(2, rows)).prefix(rows - 1).map { z0 + (z1 - z0) * Double($0) / Double(rows) }
        func lines(_ a: Double, _ b: Double, _ joins: [Double]) -> [Double] {
            var l = [a, b]; let n = max(2, Int(((b - a) / 0.085).rounded())); for k in 1..<n { let v = a + (b - a) * Double(k) / Double(n); if !joins.contains(where: { abs($0 - v) < half + 0.03 }) { l.append(v) } }
            for j in joins { for d in [half + 0.02, half + 0.003, half, half - 0.011, half - 0.022, 0.0] { l.append(j - d); if d > 0 { l.append(j + d) } } }
            return l.sorted()
        }
        let X = lines(x0 + R, x1 - R, joinsX), Z = lines(z0 + R, z1 - R, joinsZ), K = rim.count, nx = X.count + 2 * K, nz = Z.count + 2 * K
        func place(_ i: Int, _ l: [Double]) -> (at: Double, level: Int, side: Double) { i < K ? (l[0], K - i, -1) : i >= K + l.count ? (l[l.count - 1], i - K - l.count + 1, 1) : (l[i - K], 0, 0) }
        var o = Sheet(); o.p.reserveCapacity(nx * nz)
        for j in 0..<nz { let b = place(j, Z); for i in 0..<nx { let a = place(i, X)
            let m = max(a.level, b.level); var x = a.at, z = b.at, y = H, dx = 0.0, dz = 0.0, dy = 1.0, out = 0.0
            if m > 0 {
                let e = rim[m - 1]; out = e.out; y = e.y
                let turn = a.level >= b.level ? Double.pi / 4 * Double(b.level) / Double(a.level) : Double.pi / 2 - Double.pi / 4 * Double(a.level) / Double(b.level)
                dx = cos(turn) * a.side; dz = sin(turn) * b.side; if b.level == 0 { dx = a.side; dz = 0 }; if a.level == 0 { dx = 0; dz = b.side }
                let lean = clamp((out - (R - arc)) / arc, 0, 1); dy = (1 - lean * lean).squareRoot(); x += dx * out; z += dz * out; dx *= lean; dz *= lean
            }
            // the strips lie on top; everything else gives a little
            let jx = joinsX.map { abs($0 - x) }.min() ?? 9, jz = joinsZ.map { abs($0 - z) }.min() ?? 9, near = min(jx, jz), flap = near <= half + 0.0005, u = x - x0, v = z - z0
            var lift = flap ? 0.0035 : 0
            let edge = min(min(x - x0, x1 - x), min(z - z0, z1 - z)), inner = smooth(clamp(edge / 0.3, 0, 1)), busy = smooth(clamp(v / 0.5, 0, 1)) * (1 - smooth(clamp((v - 1.3) / 1.7, 0, 1)))
            let swell = (noise(u * 1.3 + off, v * 1.3) - 0.5) * 0.013 + (noise(u * 3.1 + 40, v * 3.1 + off) - 0.5) * 0.005, dip = busy * 0.011 * noise(u * 0.9 + 7, off)
            if dy > 0.5 { lift += inner * (swell + 0.004 - dip) } else { lift += (noise(u * 5 + v * 5 + off, y * 6) - 0.5) * 0.007 }
            // the cover is pulled in along each join
            lift -= flap ? 0.0015 : 0.004 * exp(-pow((near - half) / 0.03, 2))
            x += dx * lift; z += dz * lift; y += dy * lift
            let stitch = min(abs(near - (half - 0.011)), abs(out - (R - arc - 0.014)) + (m > 0 ? 0 : max(0, edge - (arc + 0.014)))), crease = max(exp(-max(0, near - half) / 0.12), exp(-max(0, edge - 0.03) / 0.16)) * (flap ? 0.2 : 1)
            o.p.append(F3(Float(x), Float(y), Float(-z))); o.c.append((flap ? strip : vinyl) * Float((m > 7 ? 0.72 : 1) * (0.94 + 0.12 * noise(u * 0.8 + off, v * 0.8 + 3))))
            o.t[0] += [Float(u + off), Float(v)]; o.t[1] += [Float(busy * (dy > 0.5 ? 1 : 0.15)), flap ? 1 : 0]; o.t[2] += [Float(crease), Float(stitch)]
        } }
        for j in 0..<nz - 1 { for i in 0..<nx - 1 {
            // corners fold along their own diagonal
            let a = UInt32(j * nx + i), b = a + 1, c = a + UInt32(nx), d = c + 1, first = (i < K) == (j < K)
            o.i += first ? [a, b, d, a, d, c] : [a, b, c, b, d, c]
        } }
        var n = [F3](repeating: F3(0, 0, 0), count: o.p.count)
        for f in stride(from: 0, to: o.i.count, by: 3) { let a = Int(o.i[f]), b = Int(o.i[f + 1]), c = Int(o.i[f + 2]), u = o.p[b] - o.p[a], v = o.p[c] - o.p[a], w = F3(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x); n[a] += w; n[b] += w; n[c] += w }
        o.n = n.map { (v: F3) -> F3 in v / max(1e-12, (v * v).sum().squareRoot()) }; return o
    }
    /// For one wall. Its face can start further out than its back, so the mat is tucked under it.
    public static func under(_ type: String, _ width: Int, seed: Int = 0) -> Sheet {
        let f = WallFrame(Content.wall(type), x: 0, z: 0, rot: 0, width: width)
        // only a deck along the foot of the wall and a walkway to it, where there's a landing
        if f.def.landing != nil { var a = sheet(width: Double(width), from: f.base - 0.02, to: f.base + Drop.deck + 0.02, height: f.mat, seed: seed % 17); let b = sheet(width: Drop.walk, from: f.base + Drop.deck + 0.01, to: f.depth, height: f.mat, seed: seed % 13 + 2), k = UInt32(a.p.count), dx = Float(Double(width) - Drop.walk); a.p += b.p.map { F3($0.x + dx, $0.y, $0.z) }; a.n += b.n; a.c += b.c; for i in 0..<3 { a.t[i] += b.t[i] }; a.i += b.i.map { $0 + k }; return a }
        return sheet(width: Double(width), from: f.base - 0.02, to: f.depth, height: f.mat, seed: seed % 17) }
}
