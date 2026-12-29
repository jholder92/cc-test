import Foundation

/// Everything about the visit that has to be drawn, worked out once: the animal's pose, the darts and ropes, the parts of the lorry, and somebody on the way down.
public final class LizardShow {
    /// Where to stand something, in the gym's own floor plan.
    public struct Spot { public var at: V3, turn: Quat, size = 1.0
        /// The same in the phone's own space.
        public var phone: (at: V3, turn: Quat) { (V3(at.x, at.y, -at.z), Quat(-turn.x, -turn.y, turn.z, turn.w)) }
    }
    public let rig = LizardRig(); public private(set) var lorry: Spot?, ramp: Spot?, wheels: [Spot] = [], darts: [Spot] = [], flying: [Spot] = [], ropes: [[V3]] = [], beacon = 0.0; private var rolled = 0.0, lx: Double?, time = 0.0
    /// The wheels: how far across, how high and how far along.
    static let axles: [V3] = [3.35, -1.9, -2.95].flatMap { z in [-1.0, 1].map { V3($0 * 0.96, 0.42, z) } }
    public init() {}
    /// What traffic has to keep out of the way of, and which bit of road is shut.
    public static func road(_ s: Sim) -> (shut: (line: ClosedRange<Double>, x: ClosedRange<Double>), dangers: [(x: Double, z: Double)])? { guard let r = s.trouble?.rex else { return nil }; let p = Plot.here; var d: [(x: Double, z: Double)] = []; if r.stage != .away, r.z > p.z1 - 3 { d.append((r.x, r.z)) }; if let l = r.lorry { d.append((l.x, l.z)) }; return (p.shut, d) }
    /// Somebody on the way down: head first in its mouth, and getting smaller as they go. `hip`: how high their hips are when they stand up.
    public func mouthful(_ r: Lizard, hip: Double) -> Spot { let m = rig.morsel(r), y = m.out * -1, z = m.up.without(y).unit * -1, x = y.cross(z), k = max(0.55, 1 - m.into * 0.3); return Spot(at: m.at - y * (hip * k), turn: Quat(basis: x, y, z), size: k) }
    /// `hand`: where one of the crew is holding on, in the floor plan.
    public func update(_ s: Sim, _ r: Lizard, _ dt: Double, hand: (Int) -> V3?) {
        time += dt; let ground: (Double, Double) -> Double = { s.ground($0, $1) }; rig.update(dt, r, ground: ground) { !s.within($0, $1) || s.nav.open($0, $1) }; let z = V3(0, 0, 1)
        darts = r.darts.map { Spot(at: rig.point($0.bone, $0.at), turn: Quat(from: z, to: rig.rot[$0.bone] * $0.dir.unit)) }
        flying = r.flying.map { f in let k = min(1, f.t / f.dur), up = ground(f.to.x, f.to.z), d = V3(f.to.x - f.from.x, f.to.y + up - f.from.y + cos(k * .pi) * 0.35, f.to.z - f.from.z); var p = mix(f.from, V3(f.to.x, f.to.y + up, f.to.z), k); p.y += sin(k * .pi) * 0.12; return Spot(at: p, turn: Quat(from: z, to: d.unit), size: 1.15) }
        ropes = []; wheels = []; lorry = nil; ramp = nil; guard let L = r.lorry else { return }
        let y = ground(L.x, L.z), q = Quat(tip: 0, yaw: L.yaw, roll: 0), here = V3(L.x, y, L.z); if let l = lx { rolled += abs(L.x - l) }; lx = L.x; beacon = 0.5 + 0.5 * sin(time * 9)
        lorry = Spot(at: here + V3(0, L.v > 0.5 ? 0.008 * sin(time * 21) : 0, 0), turn: q); wheels = LizardShow.axles.map { Spot(at: here + q * $0, turn: q * Quat(axis: V3(1, 0, 0), angle: rolled / 0.42), size: 0.42 / 0.48) }
        ramp = Spot(at: here + q * V3(0, 0.95, -4.62), turn: q * Quat(axis: V3(1, 0, 0), angle: mix(1.5, -0.41, L.ramp))); if r.rope == .none { return }
        // ---------- ropes from the root of the tail to whoever, or whatever, has the other end
        let tie = Beast.tail + 4; func sag(_ a: V3, _ b: V3, _ k: Double) -> [V3] { (0...12).map { i in let t = Double(i) / 12; var p = mix(a, b, t); p.y = max(ground(p.x, p.z) + 0.02, p.y - sin(t * .pi) * k); return p } }
        if r.rope == .crew { for (i, id) in r.crew.enumerated() { guard let h = hand(id), hypot(h.x - rig.pos[tie].x, h.z - rig.pos[tie].z) < 6 else { continue }; ropes.append(sag(rig.point(tie, V3(i % 2 == 1 ? 0.09 : -0.09, 1.98, -2.5)), h, r.stage == .haul ? 0.05 : 0.3)) } }
        else {
            // over the lip of the ramp, along the boards and on to the drum
            let drum = here + q * V3(0, 1.2, 1.86), slope = mix(1.5, -0.41, L.ramp); ropes.append(sag(rig.point(tie, V3(0, 2.04, -2.5)), drum, 0.02).map { p in let v = q.back * (p - here); var p = p; if v.z > -4.62 { p.y = max(p.y, y + 0.985) } else if v.z > -6.8 { p.y = max(p.y, y + 0.985 - sin(-slope) * (-4.62 - v.z) / max(0.1, cos(slope))) }; return p })
        }
        ropes.append((0...18).map { i in let a = Double(i) / 18 * 2 * .pi; return rig.point(tie, V3(cos(a) * 0.182, 1.975 + sin(a) * 0.214, -2.52)) })
    }
    /// The ropes as round lengths of cord, in the phone's own space.
    public func cords() -> Calamity.Sheet {
        var o = Calamity.Sheet(); let n = 8, w = 0.02; for q in ropes where q.count > 1 { let p = q.map { V3($0.x, $0.y, -$0.z) }, base = UInt32(o.p.count); var far = 0.0
            for i in p.indices { let t = (p[min(p.count - 1, i + 1)] - p[max(0, i - 1)]).unit, a = (abs(t.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0)).without(t).unit, b = t.cross(a); if i > 0 { far += (p[i] - p[i - 1]).length }
                for k in 0...n { let g = Double(k) / Double(n) * 2 * .pi, d = a * cos(g) + b * sin(g), v = p[i] + d * w; o.p.append(F3(Float(v.x), Float(v.y), Float(v.z))); o.n.append(F3(Float(d.x), Float(d.y), Float(d.z))); o.c.append(F3(1, 1, 1)); o.uv += [Float(Double(k) / Double(n) * 2), Float(far / 0.0346)] } }
            for i in 0..<UInt32(p.count - 1) { for k in 0..<UInt32(n) { let a = base + i * UInt32(n + 1) + k, b = a + UInt32(n + 1); o.i += [a, a + 1, b + 1, a, b + 1, b] } } }
        return o
    }
}

public extension PlacedWall {
    /// The marks a T. rex leaves: a scalloped hole through the ply, layers of torn wood round it, and long splinters standing off the panel. In the wall's own space, like its holds.
    func holes() -> Shape? {
        guard let l = bites, !l.isEmpty else { return nil }; var o = Shape(); let sh = frame.shape, W = Double(width), L = sh.length, base = frame.base, N = 66, teeth = 11.0
        let dark = F3(0.004, 0.003, 0.003), deep = F3(0.03, 0.018, 0.01), plies = [F3(0.36, 0.2, 0.08), F3(0.62, 0.42, 0.2), F3(0.4, 0.24, 0.1), F3(0.74, 0.54, 0.29)], pale = F3(0.8, 0.6, 0.34)
        func point(_ u: Double, _ s: Double, _ out: Double) -> F3 { let a = sh.point(u, s) + sh.outward(u, s) * out; return F3(Float(W - a.x), Float(a.y), Float(-(base + a.z))) }
        func way(_ u: Double, _ s: Double) -> F3 { let n = sh.outward(u, s); return F3(Float(-n.x), Float(n.y), Float(-n.z)) }
        for b in l {
            var d = Dice(b.seed &* 7919 &+ 13); let turn = d.range(-0.25, 0.25), wide = d.range(0.36, 0.42), tall = d.range(0.27, 0.32), jag = (0..<N).map { _ in d.roll() }
            func on(_ i: Int, _ q: Double) -> (Double, Double) { let a = Double(i) / Double(N) * 2 * .pi, x = cos(a) * wide * q, y = sin(a) * tall * q; return (clamp(b.u + x * cos(turn) - y * sin(turn), 0.03, W - 0.03), clamp(b.s + x * sin(turn) + y * cos(turn), 0.05, L - 0.03)) }
            func edge(_ i: Int) -> Double { 0.8 + 0.2 * abs(sin(Double(i) / Double(N) * .pi * teeth)) }
            func add(_ p: (Double, Double), _ out: Double, _ c: F3) -> UInt32 { o.p.append(point(p.0, p.1, out)); o.n.append(way(p.0, p.1)); o.c.append(c); o.t += [0, 0]; return UInt32(o.p.count - 1) }
            // darkness, then the edge of the ply going back into it one layer at a time, then the face torn away in strips
            var rings: [[UInt32]] = [(0..<N).map { add(on($0, edge($0) * 0.5), 0.004, dark) }, (0..<N).map { add(on($0, edge($0) * 0.9), 0.004, deep) }]; for (k, c) in plies.enumerated() { for q in [0, 1] { let r = 0.9 + 0.035 * Double(k + q); rings.append((0..<N).map { add(on($0, edge($0) * r + (jag[($0 * 3 + k) % N] - 0.5) * 0.02 * Double(k + q)), 0.004 + 0.0016 * Double(k), c) }) } }
            rings.append((0..<N).map { i in add(on(i, edge(i) + 0.05), 0.011, pale) }); rings.append((0..<N).map { i in add(on(i, edge(i) + 0.08 + jag[i] * (i % 2 == 0 ? 0.24 : 0.08)), 0.003, i % 3 == 0 ? plies[1] : pale) })
            let mid = add((b.u, b.s), 0.004, dark); for i in 0..<N { let j = (i + 1) % N; o.i += [mid, rings[0][j], rings[0][i]]; for (r, q) in zip(rings, rings.dropFirst()) { o.i += [r[i], r[j], q[j], r[i], q[j], q[i]] } }
            // splinters: long thin wedges, bent off the panel, some still pointing into the hole
            for _ in 0..<34 { let i = d.int(0, N - 1), into = d.chance(0.4), a = on(i, edge(i) + (into ? 0.06 : -0.01)), far = edge(i) + (into ? -d.range(0.15, 0.42) : d.range(0.1, 0.34)), e = on((i + d.int(N - 2, N + 2)) % N, far), rise = d.range(0.01, into ? 0.05 : 0.075), half = d.range(0.005, 0.014), ax = e.0 - a.0, ay = e.1 - a.1, m = max(1e-6, hypot(ax, ay)), sx = -ay / m * half, sy = ax / m * half, c = d.pick([pale, pale, plies[1], plies[3], plies[0]])
                let s0 = UInt32(o.p.count), n: F3 = way(a.0, a.1), P: [F3] = [point(a.0 + sx, a.1 + sy, 0.004), point(a.0 - sx, a.1 - sy, 0.004), point(a.0, a.1, 0.004 + half * 1.1), point(e.0, e.1, rise)]
                let X: F3 = P[0] - P[1], X2: F3 = X * X, len: Float = X2.sum().squareRoot(), S: F3 = X / max(Float(1e-6), len), low: F3 = n * Float(0.6)
                // one side, then the other: which corner, how far round to the side it faces, and what it leans on
                let faces: [(Int, Float, F3)] = [(0, 0.8, low), (2, 0.5, n), (3, 0, n), (1, -0.8, low), (2, -0.5, n), (3, 0, n)]
                for (q, k, lean) in faces { o.p.append(P[q]); let side: F3 = S * k, t: F3 = side + lean, t2: F3 = t * t, l: Float = t2.sum().squareRoot(); o.n.append(t / l); o.c.append(c); o.t += [0, 0] }
                o.i += [s0, s0 + 1, s0 + 2, s0 + 3, s0 + 5, s0 + 4] }
        }
        // whichever way round each triangle has to be to face out
        for k in stride(from: 0, to: o.i.count, by: 3) { let a = Int(o.i[k]), b = Int(o.i[k + 1]), c = Int(o.i[k + 2]), u: F3 = o.p[b] - o.p[a], v: F3 = o.p[c] - o.p[a]
            let x = F3(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x), n: F3 = o.n[a] + o.n[b] + o.n[c], way: F3 = x * n; if way.sum() < 0 { o.i.swapAt(k + 1, k + 2) } }
        return o
    }
}
