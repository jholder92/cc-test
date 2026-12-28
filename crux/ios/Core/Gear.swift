import Foundation

/// A piece of metalwork somewhere in the room. The axes are the ones it was made with: right and up as you face it, and out towards you. All in the phone's own space.
public struct Hung { public let item: String; public var at: F3, x: F3, y: F3, z: F3
    /// From places and directions on the game's floor plan.
    public init(_ item: String, _ at: V3, right: V3, up: V3, out: V3, k: Double = 1) {
        func f(_ v: V3) -> F3 { F3(Float(v.x), Float(v.y), Float(-v.z)) }; func cross(_ a: F3, _ b: F3) -> F3 { F3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }; func unit(_ a: F3) -> F3 { a / max(1e-9, (a * a).sum().squareRoot()) }
        let s = Float(k), u = unit(f(up)); var o = f(out); o = unit(o - u * (o * u).sum()); let r = cross(u, o)
        // models are kept facing away along their own -z
        self.item = item; self.at = f(at); x = r * -s; y = u * s; z = o * -s
    }
    @inline(__always) func turn(_ v: F3) -> F3 { let a: F3 = x * v.x, b: F3 = y * v.y, c: F3 = z * v.z; return a + b + c }

    /// Both halves of the gate at the foot of an auto belay.
    public static func gate(_ f: WallFrame, _ u: Double, _ g: (low: Double, high: Double), odd: Bool) -> [Hung] {
        let q = Rig.profile(g), side = f.turned(V3(1, 0, 0)), n = f.turned(V3(0, 0, 1)), foot = Rig.out(f, u, q.foot.z, q.foot.y), fold = Rig.out(f, u, q.crease.z, q.crease.y)
        func half(_ i: String, _ at: V3, _ a: Double) -> Hung { Hung(i, at, right: side, up: n * cos(a) + V3(0, sin(a), 0), out: n * sin(a) - V3(0, cos(a), 0)) }; return [half("gear_low", foot, g.low), half("gear_high", fold, g.high)]
    }
    /// What's bolted to a wall for good: hangers and quickdraws, top anchors, auto belays.
    public static func fixed(_ w: PlacedWall) -> [Hung] {
        guard w.def.roped else { return [] }; let f = w.frame, side = f.turned(V3(1, 0, 0)), n = f.turned(V3(0, 0, 1)); var out: [Hung] = [], seen = Set<Int>()
        for r in w.routes where !seen.contains(r.lane) { seen.insert(r.lane); let u = r.middle
            if w.def.discipline == "autobelay" { let d = Rig.drum(f, u); out.append(Hung("gear_auto", d - n * 0.32 + V3(0, 0.262, 0), right: side, up: .up, out: n)); continue }
            out.append(Hung("gear_anchor", Rig.anchor(f, u) - V3(0, 0.006, 0), right: side, up: .up, out: n))
            for (i, s) in (r.draws ?? []).enumerated() { let b = Rig.bolt(f, min(u + Rig.drawAside, f.shape.width - 0.1), s); out.append(Hung("gear_bolt", b.at, right: side, up: f.upward(u + Rig.drawAside, min(s + 0.14, f.shape.length - 0.2)), out: b.out)); let flat = V3(b.out.x, 0, b.out.z).unit, t = Double((i * 7 + r.lane * 3) % 5) * 0.12 - 0.24; out.append(Hung("gear_draw", b.eye, right: side * cos(t) + flat * sin(t), up: .up, out: flat * cos(t) - side * sin(t))) } }
        return out
    }
    /// The ropes that wait on a lane nobody is using.
    public static func idle(_ w: PlacedWall, _ r: Route) -> [Cord] {
        let f = w.frame, u = r.middle, line = WallLine(f, u); if w.def.discipline == "autobelay" { let l = Rig.profile((Rig.Gate.up, Rig.Gate.up)).loop; return [Cord(pts: [Rig.out(f, u, l.z, l.y + 0.09), Rig.drum(f, u)], kind: .tape, r: 0.0125, flat: 0.11, across: f.turned(V3(1, 0, 0)))] }
        guard w.def.discipline == "toprope" else { return [] }; let top = Rig.anchor(f, u), n = f.turned(V3(0, 0, 1)), side = f.turned(V3(1, 0, 0)); var l: [Cord] = []
        for (k, o) in [(0.034, -0.12), (-0.034, 0.16)].enumerated() { let a = top + n * o.0, foot = V3(f.stand(clamp(u + o.1, 0.1, f.shape.width - 0.1), 0.35 + 0.12 * Double(k)).x, f.mat + 0.02, f.stand(clamp(u + o.1, 0.1, f.shape.width - 0.1), 0.35 + 0.12 * Double(k)).z), s = Strand(24, a, foot, sag: 0.05); for _ in 0..<150 { s.step(1.0 / 60, a, foot, rest: (a - foot).length * 1.012, wall: line, bodies: []) }; l.append(Cord(pts: s.p, kind: RopeWork.tint(r.lane))) }
        var over: [V3] = []; for i in 0...8 { let a = Double(i) / 8 * .pi; over.append(top + n * (cos(a) * 0.034) + V3(0, sin(a) * 0.034, 0) + side * 0) }; l.append(Cord(pts: over, kind: RopeWork.tint(r.lane))); return l
    }
}

public extension Pack {
    /// Many pieces joined into one shape for each material, so a wall's metalwork is drawn in a few goes. `t` holds where the pictures go.
    func gather(_ all: [Hung], few: Bool) -> [String: Shape] {
        var out: [String: Shape] = [:]; struct Part { let mat: String, p: [F3], n: [F3], c: [F3], t: [Float], i: [UInt32] }; var had: [String: [Part]] = [:]
        for h in all {
            let l = had[h.item] ?? (head.items?[h.item] ?? []).map { k in let m = head.meshes[k]; return Part(mat: m.mat, p: points(m), n: normals(m), c: colours(m)?.map { F3($0.x, $0.y, $0.z) } ?? [F3](repeating: F3(1, 1, 1), count: m.n), t: m.uv.map { numbers($0, m.n * 2, Float.self) } ?? [Float](repeating: 0, count: m.n * 2), i: triangles(m, full: !few)) }; had[h.item] = l
            let size = (h.y * h.y).sum().squareRoot()
            for q in l { var s = out[q.mat] ?? Shape(); out[q.mat] = nil; let from = UInt32(s.p.count); s.p.reserveCapacity(s.p.count + q.p.count); for v in q.p { s.p.append(h.turn(v) + h.at) }; for v in q.n { s.n.append(h.turn(v) / size) }; s.c += q.c; s.t += q.t; for i in q.i { s.i.append(i + from) }; out[q.mat] = s }
        }
        return out
    }
}
