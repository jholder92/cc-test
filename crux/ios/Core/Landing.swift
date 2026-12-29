import Foundation

/// Tall walls you drop off instead of climbing down: into foam, on to an airbag, or into deep water. A padded deck runs along the foot of the wall with a
/// walkway to it down one side, and everything else in front is landing. Distances here are the wall's own: u along it, z out from its face.
public enum Drop: String {
    case pit, bag, pool
    /// How far the deck comes out, how wide the walkway is, how thick the sides are.
    public static let deck = 1.5, walk = 1.0, rim = 0.3
    /// The height of the foam, bag or water, and of the edge you climb out over.
    public var surface: Double { self == .pit ? 0.5 : self == .bag ? 1.05 : 0.46 }
    public var edge: Double { self == .pit ? 0.66 : self == .bag ? 1.05 : 0.62 }
    /// Seconds spent going in and coming back up, getting to the side, and climbing out.
    public var stages: (Double, Double, Double) { self == .pit ? (1.7, 2.8, 1.7) : self == .bag ? (2.5, 1.6, 1.2) : (2.1, 3.2, 1.8) }
    public var seconds: Double { let s = stages; return 1.35 + s.0 + s.1 + s.2 }
}
extension WallDef { public var drop: Drop? { landing.flatMap(Drop.init) } }
extension WallFrame {
    /// From the face of the wall to the far side of the landing.
    public var reach: Double { depth - base }
    public func place(_ u: Double, _ y: Double, _ z: Double) -> V3 { let q = floor(shape.width - u, base + z); return V3(q.x, y, q.z) }
    /// The other way about: where somewhere in the gym is along the wall and out from it.
    public func inside(_ p: V3) -> V3 {
        let w = shape.width; var fx: Double, fz: Double
        switch rot { case 0: (fx, fz) = (p.x - x, p.z - z); case 1: (fx, fz) = (p.z - z, x + depth - p.x); case 2: (fx, fz) = (x + w - p.x, z + depth - p.z); default: (fx, fz) = (z + w - p.z, p.x - x) }
        return V3(w - fx, p.y, fz - base)
    }
    var pit: (u0: Double, u1: Double, z0: Double, z1: Double) { (Drop.walk + Drop.rim * 0.5, shape.width - Drop.rim * 0.5, Drop.deck + 0.1, reach - Drop.rim) }
    /// Where somebody letting go this far out ends up.
    public func dropTo(_ u: Double, _ z: Double) -> (u: Double, z: Double) { let b = pit; return (clamp(u, b.u0 + 0.7, b.u1 - 0.7), clamp(z + 0.95, b.z0 + 0.85, max(b.z0 + 0.9, b.z1 - 1.1))) }
    /// Where they step out again.
    public func exit(_ u: Double) -> V3 { place(dropTo(u, 0).u, 0, reach + 0.45) }
}

/// Whatever moves in a landing: foam that scatters and slumps back, a skin that folds round people and springs up again, water with waves on it, and a duck.
/// Shapes are in the wall's own space the way the phone draws it, like the holds.
public final class LandingWork {
    public struct Sheet { public var p: [F3] = [], n: [F3] = [], c: [F3] = [], uv: [Float] = [], i: [UInt32] = [] }
    public let kind: Drop, W: Double, D: Double, base: Double
    /// The part that moves; the foam underneath it, which never does; and where the duck has got to.
    public private(set) var sheet = Sheet(), under: Sheet?, duck: (at: V3, turn: Double, tip: Double, roll: Double)?
    /// Goes up whenever `sheet` changes.
    public private(set) var version = 0
    /// Something big just went in.
    public private(set) var hits = 0
    private var bodies: [(u: Double, y: Double, z: Double, v: Double, id: Int)] = [], last: [Int: (y: Double, inside: Bool)] = [:], awake = 0.0, time = 0.0
    private let x0: Double, x1: Double, z0: Double, z1: Double; private var dice = Dice(17)

    public init(_ f: WallFrame, _ kind: Drop) {
        self.kind = kind; W = f.shape.width; D = f.reach; base = f.base; x0 = Drop.walk; x1 = W; z0 = Drop.deck; z1 = D
        switch kind { case .pit: foam(); case .bag: skin(); case .pool: water() }
    }
    private func at(_ u: Double, _ y: Double, _ z: Double) -> F3 { F3(Float(W - u), Float(y), Float(-(base + z))) }

    // ---------------------------------------------------------------- foam
    private struct Cube { var p: V3, v = V3(), q: Quat, spin = V3(), rest: V3, wake = false, tint: F3 }
    private var cubes: [Cube] = []
    public static let side = 0.24
    private static let block: (p: [V3], n: [V3], i: [UInt32]) = {
        // a cube with its corners taken off
        var p: [V3] = [], n: [V3] = [], t: [UInt32] = []; let h = LandingWork.side / 2, b = 0.017
        func id(_ s: [Double], _ ax: Int) -> UInt32 { UInt32(((s[0] > 0 ? 4 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 1 : 0)) * 3 + ax) }
        for sx in [-1.0, 1.0] { for sy in [-1.0, 1.0] { for sz in [-1.0, 1.0] { let s = [sx, sy, sz]; for ax in 0..<3 { func v(_ on: Double, _ off: Double) -> V3 { V3(s[0] * (ax == 0 ? on : off), s[1] * (ax == 1 ? on : off), s[2] * (ax == 2 ? on : off)) }; p.append(v(h, h - b)); n.append(v(0.93, 0.26).unit) } } } }
        func tri(_ a: UInt32, _ b: UInt32, _ c: UInt32) { let A = p[Int(a)], out = (p[Int(b)] - A).cross(p[Int(c)] - A).dot(A + p[Int(b)] + p[Int(c)]) > 0; t += out ? [a, b, c] : [a, c, b] }
        func quad(_ q: [UInt32]) { tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]) }
        for ax in 0..<3 { let b1 = (ax + 1) % 3, c1 = (ax + 2) % 3
            for s in [-1.0, 1.0] { func v(_ p: Double, _ q: Double) -> UInt32 { var c = [0.0, 0, 0]; c[ax] = s; c[b1] = p; c[c1] = q; return id(c, ax) }; quad([v(-1, -1), v(1, -1), v(1, 1), v(-1, 1)]) }
            for a in [-1.0, 1.0] { for d in [-1.0, 1.0] { func v(_ e: Double, _ f: Int) -> UInt32 { var c = [0.0, 0, 0]; c[ax] = e; c[b1] = a; c[c1] = d; return id(c, f) }; quad([v(-1, b1), v(1, b1), v(1, c1), v(-1, c1)]) } } }
        for sx in [-1.0, 1.0] { for sy in [-1.0, 1.0] { for sz in [-1.0, 1.0] { let s = [sx, sy, sz]; tri(id(s, 0), id(s, 1), id(s, 2)) } } }
        return (p, n, t)
    }()
    private func write(_ c: Cube, _ s: inout Sheet, _ k: Int) {
        let b = LandingWork.block, m = b.p.count * k; for i in b.p.indices { let p = c.p + c.q * b.p[i], n = c.q * b.n[i]; s.p[m + i] = at(p.x, p.y, p.z); s.n[m + i] = F3(Float(-n.x), Float(n.y), Float(-n.z)) }
    }
    private func pile(_ l: [Cube]) -> Sheet {
        let b = LandingWork.block, n = b.p.count * l.count; var s = Sheet(); s.p = [F3](repeating: F3(), count: n); s.n = s.p; s.c = l.flatMap { [F3](repeating: $0.tint, count: b.p.count) }
        for (k, c) in l.enumerated() { write(c, &s, k); s.i += b.i.map { $0 + UInt32(k * b.p.count) } }; return s
    }
    private func foam() {
        let S = LandingWork.side, a = x0 + Drop.rim + S / 2, b = x1 - Drop.rim - S / 2, c = z0 + Drop.rim * 0.72 + S / 2, d = z1 - Drop.rim - S / 2, nx = Int((b - a) / (S * 1.06)) + 1, nz = Int((d - c) / (S * 1.06)) + 1
        let tints: [F3] = [F3(0.028, 0.275, 0.305), F3(0.75, 0.162, 0.04), F3(0.86, 0.76, 0.57), F3(0.85, 0.46, 0.029), F3(0.021, 0.08, 0.147), F3(0.58, 0.054, 0.028)]; var low: [Cube] = []
        for layer in 0..<3 { for j in 0..<nz { for i in 0..<nx {
            let u = a + (b - a) * Double(i) / Double(max(1, nx - 1)) + dice.range(-0.05, 0.05), z = c + (d - c) * Double(j) / Double(max(1, nz - 1)) + dice.range(-0.05, 0.05), y = [0.12, 0.27, 0.41][layer] + dice.range(-0.02, 0.05) * (layer == 2 ? 1 : 0.4)
            let p = V3(clamp(u, a, b), y, clamp(z, c, d)), q = Quat(axis: V3(dice.range(-1, 1), dice.range(-1, 1), dice.range(-1, 1)).unit, angle: dice.range(0, layer == 2 ? 1.1 : 0.7)), deep = Float([0.34, 0.6, 1][layer] * dice.range(0.86, 1.05)), t = dice.pick(tints)
            let e = Cube(p: p, q: q, rest: p, tint: t * deep); if layer == 0 { low.append(e) } else { cubes.append(e) }
        } } }
        under = pile(low); sheet = pile(cubes); version += 1
    }
    private func stepFoam(_ dt: Double) {
        if bodies.isEmpty && awake <= 0 { return }; awake = bodies.isEmpty ? awake - dt : 4
        let S = LandingWork.side, a = x0 + Drop.rim + S / 2, b = x1 - Drop.rim - S / 2, c = z0 + Drop.rim * 0.72 + S / 2, d = z1 - Drop.rim - S / 2
        for i in cubes.indices { var q = cubes[i]; var near = false
            for o in bodies { let dx = q.p.x - o.u, dz = q.p.z - o.z, r = hypot(dx, dz) + 1e-3, far = o.v < -2 ? 0.95 : 0.4; if r > far { continue }; near = true; let p = 1 - r / far, hard = clamp(-o.v / 7, 0, 1)
                if hard > 0.25 { q.v.x += dx / r * p * (3 + 9 * hard) * dt * 9; q.v.z += dz / r * p * (3 + 9 * hard) * dt * 9; q.v.y += p * hard * 34 * dt * dice.range(0.4, 1.4); q.spin = V3(dice.range(-0.5, 0.5), dice.range(-0.5, 0.5), dice.range(-0.5, 0.5)) * (14 * hard) }
                else { q.p.x += dx / r * p * dt * 2.6; q.p.z += dz / r * p * dt * 2.6; q.p.y += (q.rest.y + 0.13 * p - q.p.y) * dt * 5 } }
            if near { q.wake = true }; if !q.wake { continue }
            if q.v.length > 0 || q.p.y > q.rest.y + 0.002 {
                q.v.y -= 9.8 * dt; q.p += q.v * dt; let w = q.spin.length; if w > 0.1 { q.q = (Quat(axis: q.spin / w, angle: w * dt) * q.q).unit }
                if q.p.y <= q.rest.y { q.p.y = q.rest.y; q.v.x *= 0.3; q.v.z *= 0.3; q.v.y = q.v.y < -1.2 ? -q.v.y * 0.22 : 0; q.spin = q.spin * 0.2; if abs(q.v.x) + abs(q.v.z) < 0.05 { q.v = V3(0, q.v.y, 0) } } }
            // it slumps back into the hole
            q.p.x += (q.rest.x - q.p.x) * dt * 0.42; q.p.z += (q.rest.z - q.p.z) * dt * 0.42; q.p.x = clamp(q.p.x, a, b); q.p.z = clamp(q.p.z, c, d); if !near && q.v.length < 0.01 && hypot(q.p.x - q.rest.x, q.p.z - q.rest.z) < 0.01 && q.p.y - q.rest.y < 0.003 { q.wake = false }
            cubes[i] = q; write(q, &sheet, i) }
        version += 1
    }

    // ---------------------------------------------------------------- airbag
    private struct Dent { var u: Double, z: Double, a = 0.0, v = 0.0, id: Int, held = true }
    private var flat: [V3] = [], dents: [Dent] = [], across = 0
    private func skin() {
        let H = Drop.bag.surface, w = x1 - x0 - 0.06, d = z1 - z0 - 0.1, cu = (x0 + x1) / 2 + 0.02, cz = (z0 + z1) / 2 + 0.02, sd = 6, A = Int((w * 6).rounded()) + sd * 2, B = Int((d * 6).rounded()) + sd * 2, cells = (w / 1.0).rounded()
        // the cover carries on over the edge and down the sides, bulging as it goes
        func edge(_ i: Int, _ n: Int, _ len: Double) -> (p: Double, y: Double) { let k = i < sd ? Double(sd - i) / Double(sd) : i > n - sd ? Double(i - n + sd) / Double(sd) : 0, s = i < n / 2 ? -1.0 : 1.0
            return k > 0 ? (s * (len / 2 - 0.12 + sin(min(1, k * 1.12) * .pi) * 0.15), pow(max(0, cos(k * .pi / 2)), 1.1)) : ((Double(i - sd) / Double(n - 2 * sd) * 2 - 1) * (len / 2 - 0.12), 1) }
        across = A + 1
        for j in 0...B { for i in 0...A { let a = edge(i, A, w), b = edge(j, B, d), top = a.y >= 1 && b.y >= 1, u = Double(i - sd) / Double(A - 2 * sd), v = Double(j - sd) / Double(B - 2 * sd)
            let seam = top ? 0.05 * pow(abs(cos(u * .pi * cells)), 14) - 0.049 * sin(u * .pi) * sin(v * .pi) : 0, y = max(0.02, H * min(a.y, b.y) - seam), x = cu + a.p, z = cz + b.p
            flat.append(V3(x, y, z)); let ao = Float(0.5 + 0.5 * min(1, y / (H * 0.55)) - max(0, seam) * 3); sheet.c.append(F3(ao, ao, ao)); sheet.uv += [Float(clamp(0.5 - (x - cu) / 9, 0.004, 0.996)), Float(clamp(0.5 + (z - cz) / 5, 0.004, 0.996))]
            if i < A && j < B { let q = UInt32(j * (A + 1) + i), r = q + UInt32(A + 1); sheet.i += [q, r + 1, q + 1, q, r, r + 1] } } }
        sheet.p = flat.map { at($0.x, $0.y, $0.z) }; shade(); version += 1
    }
    /// Smooth normals for a grid.
    private func shade() {
        let n = across, m = sheet.p.count / n; if sheet.n.count != sheet.p.count { sheet.n = sheet.p }
        for j in 0..<m { for i in 0..<n { let o = j * n + i, a = sheet.p[i > 0 ? o - 1 : o], b = sheet.p[i < n - 1 ? o + 1 : o], c = sheet.p[j > 0 ? o - n : o], d = sheet.p[j < m - 1 ? o + n : o], e = d - c, f = b - a
            let v = F3(e.y * f.z - e.z * f.y, e.z * f.x - e.x * f.z, e.x * f.y - e.y * f.x), l = (v.x * v.x + v.y * v.y + v.z * v.z).squareRoot(); sheet.n[o] = l > 1e-9 ? v * (1 / l) : F3(0, 1, 0) } }
    }
    private func stepBag(_ dt: Double) {
        for i in dents.indices { dents[i].held = false }
        for b in bodies { let want = clamp(Drop.bag.surface + 0.1 - b.y, 0.03, 0.82), i = dents.firstIndex { $0.id == b.id } ?? { dents.append(Dent(u: b.u, z: b.z, id: b.id)); return dents.count - 1 }(); var d = dents[i]; d.held = true; d.u = b.u; d.z = b.z; d.v = (want - d.a) / max(dt, 0.016) * 0.4; d.a += (want - d.a) * min(1, dt * 26); dents[i] = d }
        guard !dents.isEmpty else { return }; let q = min(dt, 0.03)
        for i in dents.indices where !dents[i].held { dents[i].v += (-dents[i].a * 170 - dents[i].v * 6.5) * q; dents[i].a += dents[i].v * q }; dents.removeAll { !$0.held && abs($0.a) < 0.004 && abs($0.v) < 0.03 }
        let S = Drop.bag.surface
        for (i, f) in flat.enumerated() { var y = 0.0; for d in dents { let r2 = (f.x - d.u) * (f.x - d.u) + (f.z - d.z) * (f.z - d.z); if r2 < 9 { let r = r2.squareRoot() - 1.25; y += d.a * (exp(-r2 / 0.42) - 0.16 * exp(-r * r / 0.22)) } }; sheet.p[i].y = Float(max(0.03, f.y - y * f.y / S)) }
        shade(); version += 1
    }

    // ---------------------------------------------------------------- pool
    private var A = 0, B = 0, h: [Double] = [], v: [Double] = [], calm = 0.0, drift = V3(0.03, 0.02, 0.3), owed = 0.0
    private func water() {
        let r = Drop.rim, w = x1 - x0 - r * 2, d = z1 - z0 - r * 1.5; A = Int((w * 6).rounded()); B = Int((d * 6).rounded()); across = A + 1; h = [Double](repeating: 0, count: (A + 1) * (B + 1)); v = h
        for j in 0...B { for i in 0...A { let u = x0 + r + Double(i) / Double(A) * w, z = z0 + r * 0.5 + Double(j) / Double(B) * d; flat.append(V3(u, Drop.pool.surface, z)); sheet.p.append(at(u, Drop.pool.surface, z)); sheet.n.append(F3(0, 1, 0)); sheet.uv += [Float(u / 2.4), Float(z / 2.4)]
            // darker towards the sides, where the light doesn't reach
            let e = min(Double(min(i, A - i)) / 6, Double(min(j, B - j)) / 6), k = Float(0.62 + 0.38 * smooth(e / 0.7)); sheet.c.append(F3(k, k, k))
            if i < A && j < B { let q = UInt32(j * (A + 1) + i), t = q + UInt32(A + 1); sheet.i += [q, t + 1, q + 1, q, t, t + 1] } } }
        duck = (V3(x0 + r + w * 0.7, Drop.pool.surface, z0 + d * 0.62), 0.6, 0, 0); version += 1
    }
    private func stir(_ u: Double, _ z: Double, _ r: Double, _ k: Double) {
        let ci = (u - x0 - Drop.rim) * 6, cj = (z - z0 - Drop.rim * 0.5) * 6, R = r * 6, i0 = max(1, Int(ci - R * 2)), i1 = min(A - 1, Int(ci + R * 2)), j0 = max(1, Int(cj - R * 2)), j1 = min(B - 1, Int(cj + R * 2)); guard i0 <= i1, j0 <= j1 else { return }
        for j in j0...j1 { for i in i0...i1 { let a = Double(i) - ci, b = Double(j) - cj; v[j * (A + 1) + i] += k * exp(-(a * a + b * b) / (R * R)) } }; calm = 7
    }
    private func stepPool(_ dt: Double) {
        time += dt; for b in bodies where b.y < Drop.pool.surface + 0.5 { stir(b.u, b.z, 0.26, -1.5 * dt * (1 + 3 * sin(time * 7))) }
        if dice.chance(dt * 0.6) { stir(dice.range(x0 + 0.5, x1 - 0.5), dice.range(z0 + 0.5, z1 - 0.5), 0.4, 0.05) }
        let s = A + 1, steps = max(1, min(3, Int((dt / 0.017).rounded(.up)))), q = min(dt, 0.05) / Double(steps)
        for _ in 0..<steps {
            h.withUnsafeMutableBufferPointer { h in v.withUnsafeMutableBufferPointer { v in
                for j in 0...B { for i in 0...A { let o = j * s + i, near: Double = h[i > 0 ? o - 1 : o] + h[i < A ? o + 1 : o] + h[j > 0 ? o - s : o] + h[j < B ? o + s : o]; v[o] += (near - 4 * h[o]) * 150 * q } }
                var mean = 0.0; for x in h { mean += x }; mean /= Double(h.count); let damp = exp(-0.75 * q)
                for o in h.indices { v[o] *= damp; h[o] = clamp((h[o] - mean + v[o] * q) * (1 - 0.12 * q), -0.3, 0.14) } } } }
        for j in 0...B { for i in 0...A { let o = j * s + i, gx = (h[i > 0 ? o - 1 : o] - h[i < A ? o + 1 : o]) * 3, gz = (h[j > 0 ? o - s : o] - h[j < B ? o + s : o]) * 3, l = 1 / (gx * gx + gz * gz + 1).squareRoot()
            // the floor of the pool swims about under a sloping surface
            sheet.p[o].y = Float(Drop.pool.surface + h[o]); sheet.n[o] = F3(Float(-gx * l), Float(l), Float(-gz * l)); sheet.uv[o * 2] = Float((flat[o].x + gx * 0.16) / 2.4); sheet.uv[o * 2 + 1] = Float((flat[o].z + gz * 0.16) / 2.4) } }
        version += 1; guard var k = duck else { return }
        let i = max(1, min(A - 1, Int(((k.at.x - x0 - Drop.rim) * 6).rounded()))), j = max(1, min(B - 1, Int(((k.at.z - z0 - Drop.rim * 0.5) * 6).rounded()))), o = j * s + i, nx = -Double(sheet.n[o].x), nz = -Double(sheet.n[o].z)
        drift.x += (nx * 2.2 - drift.x * 0.35 + sin(time * 0.21) * 0.012) * dt; drift.y += (nz * 2.2 - drift.y * 0.35 + cos(time * 0.17) * 0.012) * dt; drift.z += (drift.x * 1.5 - drift.z * 0.4 + 0.02) * dt
        let lx = x0 + Drop.rim + 0.24, hx = x1 - Drop.rim - 0.24, lz = z0 + Drop.rim * 0.5 + 0.24, hz = z1 - Drop.rim - 0.24
        k.at.x += drift.x * dt; k.at.z += drift.y * dt; if k.at.x < lx || k.at.x > hx { drift.x *= -0.7; k.at.x = clamp(k.at.x, lx, hx) }; if k.at.z < lz || k.at.z > hz { drift.y *= -0.7; k.at.z = clamp(k.at.z, lz, hz) }
        k.at.y += (Drop.pool.surface + h[o] - 0.03 - k.at.y) * min(1, dt * 12); k.turn += drift.z * dt; k.tip = nz * 0.8; k.roll = -nx * 0.8 + sin(time * 1.9) * 0.03; duck = k
    }
    /// The duck, in the same space as everything else here.
    public var duckAt: F3? { duck.map { at($0.at.x, $0.at.y, $0.at.z) } }

    /// Everyone coming down on this landing right now: where their hips are, along the wall and out from it.
    public func step(_ dt: Double, _ who: [(id: Int, at: V3)]) {
        guard dt > 0 else { return }; bodies = []; let S = kind.surface; var seen = Set<Int>()
        for b in who { let was = last[b.id], v = was.map { (b.at.y - $0.y) / dt } ?? 0, inside = b.at.y < S + 0.75 && b.at.x > x0 - 0.1 && b.at.x < x1 + 0.1 && b.at.z > z0 && b.at.z < z1 - 0.1; seen.insert(b.id)
            if inside, !(was?.inside ?? false), v < -1.5 { hits += 1; if kind == .pool { stir(b.at.x, b.at.z, 0.42, -7 * clamp(-v / 9, 0.2, 1)) } }
            last[b.id] = (b.at.y, inside); if inside { bodies.append((b.at.x, b.at.y, b.at.z, v, b.id)) } }
        last = last.filter { seen.contains($0.key) }
        switch kind { case .pit: stepFoam(min(dt, 0.05)); case .bag: stepBag(dt); case .pool: stepPool(dt) }
    }
}
