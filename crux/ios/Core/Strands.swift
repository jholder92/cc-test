import Foundation

/// How far out the wall stands at each height, along one line up it, so ropes can lie against it.
public final class WallLine {
    let o: V3, n: V3, floor: Double; private(set) var out: [Double]
    public init(_ f: WallFrame, _ u: Double) {
        let w = f.outward(u, 0.3); n = V3(w.x, 0, w.z).unit; o = f.point(u, 0); floor = f.mat; out = [Double](repeating: -9, count: 160); var s = 0.0
        while s <= f.shape.length { let q = f.point(u, s), i = Int(clamp((q.y * 10).rounded(), 0, 159)); out[i] = max(out[i], (q.x - o.x) * n.x + (q.z - o.z) * n.z); s += 0.05 }
        for i in 1..<160 where out[i] < -8 { out[i] = out[i - 1] }
    }
    @inline(__always) func face(_ y: Double) -> Double { out[Int(clamp((y * 10).rounded(), 0, 159))] + 0.022 }
}

/// A limb, for a rope to lie against: a rounded bar between two joints. The head and trunk are `core`: a climber's rope belongs between those and the wall.
struct Bar { var a: V3, b: V3, r: Double, core = false }
/// Somebody a rope might touch, with a rough ball round them to rule most of the rope out quickly.
public struct Solid {
    var mid: V3, r = 0.0, bars: [Bar] = [], climbing: Bool
    public init(_ p: Posed, climbing: Bool) {
        self.climbing = climbing; mid = p.p[2]; let s = p.scale; func bar(_ a: V3, _ b: V3, _ r: Double, _ core: Bool = false) { bars.append(Bar(a: a, b: b, r: r * s + 0.01, core: core)) }
        for b in [7, 11] { let e = p.p[b + 1], h = p.p[b + 2]; bar(p.p[b], e, 0.055); bar(e, mix(e, h, 0.86), 0.042) }
        for b in [14, 17] { let k = p.p[b + 1], f = p.p[b + 2]; bar(mix(p.p[b], k, 0.14), k, 0.08); bar(k, f, 0.056) }
        // last, so that when there's no room for everything it's the head and trunk that stay clear
        bar(p.p[7], p.p[11], 0.07, true); for x in [-0.055, 0.055] { bar(p.on(1, x, 0, -0.005), p.on(3, x * 0.9, 0.13, -0.01), 0.128, true) }; bar(p.on(5, 0, 0.05, 0.005), p.on(5, 0, 0.13, -0.005), 0.13, true)
        for q in bars { r = max(r, (q.a - mid).length + q.r, (q.b - mid).length + q.r) }
    }
}

/// A rope: a chain of points with their own momentum. It sags when there's slack, snaps straight when it's loaded, slides round people instead of through them, and lies against the wall.
public final class Strand {
    public private(set) var p: [V3]; private var q: [V3]; let fine: Double; var seen = 0
    private var left = 0.0, give = 0.0, met = false
    /// `fine`: this many metres at the first end are modelled closely, to drape round whoever is tied in there.
    public init(_ n: Int, _ a: V3, _ b: V3, sag: Double, fine: Double = 0) { p = [V3](repeating: a, count: n); q = p; self.fine = fine; lay(a, b, sag) }
    private func lay(_ a: V3, _ b: V3, _ sag: Double) { let n = p.count; for i in 0..<n { let u = Double(i) / Double(n - 1); p[i] = mix(a, b, u); p[i].y -= sag * 4 * u * (1 - u) }; q = p }
    /// `b` is nil for a rope whose far end is loose. `rest` is how much rope there is.
    public func step(_ dt: Double, _ a: V3, _ b: V3?, rest: Double, wall: WallLine?, bodies: [Solid]) {
        let n = p.count, H = 1.0 / 90; if (p[0] - a).length > 1.8 { lay(a, b ?? a - V3(0, 0.3, 0), 0.05) }
        left = min(left + dt, H * 5); give = clamp(give + (met ? 0.35 : -0.06) * dt, 0, 0.11); met = false; let rest = rest + give
        let close = fine > 0 ? Int(Double(n - 1) * 0.6) : 0, sa = close > 0 ? min(fine, rest * 0.6) / Double(close) : 0, sb = (rest - sa * Double(close)) / Double(n - 1 - close), end = b == nil ? n : n - 1
        while left >= H { left -= H
            for i in 0..<n { let v = (p[i] - q[i]) * 0.985; q[i] = p[i]; p[i] += v; p[i].y -= 9.81 * H * H }
            for it in 0..<12 { p[0] = a; if let b { p[n - 1] = b }
                // sweep alternately from each end so long ropes settle quickly
                for j in 0..<n - 1 { let i = it & 1 == 1 ? n - 2 - j : j, d = p[i + 1] - p[i], l = max(1e-6, d.length), seg = i < close ? sa : sb
                    if l <= seg { continue }; // ropes pull but never push
                    let wa: Double = i == 0 ? 0 : 1, wb: Double = i == n - 2 && b != nil ? 0 : 1, w = max(1e-9, wa + wb) == 1e-9 ? 1 : wa + wb, e = d * ((l - seg) / l / w); p[i] += e * wa; p[i + 1] -= e * wb }
                if it % 3 == 2 { if it > 5 { for o in bodies { touch(wall, o, end) } }; if let wall { collide(wall, end) } } } }
        p[0] = a; if let b { p[n - 1] = b }
    }
    /// Keep every stretch of rope, not only its points, outside somebody's head, trunk, arms and legs.
    private func touch(_ wall: WallLine?, _ o: Solid, _ end: Int) {
        let R2 = o.r * o.r
        for i in 0..<p.count - 1 {
            do { let a = p[i], u = p[i + 1] - a, t = clamp((o.mid - a).dot(u) / max(1e-9, u.dot(u)), 0, 1), d = a + u * t - o.mid; if d.dot(d) > R2 { continue } }
            for s in o.bars {
                // the nearest points of this stretch of rope and this limb
                let a = p[i], d = p[i + 1] - a, v = s.b - s.a, r = a - s.a, A = max(1e-9, d.dot(d)), E = max(1e-9, v.dot(v)), F = v.dot(r), C = d.dot(r), B = d.dot(v), den = A * E - B * B
                var x = den > 1e-9 ? clamp((B * F - C * E) / den, 0, 1) : 0.5, y = (B * x + F) / E; if y < 0 { y = 0; x = clamp(-C / A, 0, 1) } else if y > 1 { y = 1; x = clamp((B - C) / A, 0, 1) }
                var g = r + d * x - v * y, l = g.length; if l >= s.r { continue }; if l < s.r - 0.004 { met = true }; if l < 1e-4 { g = V3(0.7, 0, 0.7); l = 1 }
                var m = g * (s.r / l) - g
                if let w = wall {
                    let across = V3(-w.n.z, 0, w.n.x)
                    // on somebody's back: slide it round to the front, where it's tied in
                    if s.core && o.climbing && g.dot(w.n) > 0 { let sd: Double = g.dot(across) >= 0 ? 1 : -1; m = across * (sd * s.r); m = V3(m.x - g.x, 0, m.z - g.z) }
                    else {
                        // squeezed against the wall: go round the side instead
                        let c = s.a + v * y, face = w.face(c.y) - (c - w.o).dot(w.n), at = (g + m).dot(w.n)
                        if at < face && face > -s.r { let sd: Double = g.dot(across) >= 0 ? 1 : -1, wide = sd * max(0, s.r * s.r - face * face).squareRoot(); m = w.n * face + across * wide; m = V3(m.x - g.x, 0, m.z - g.z) }
                    }
                }
                let wa = i == 0 ? 0 : 1 - x, wb = i + 1 >= end ? 0 : x, w = wa * wa + wb * wb; if w < 0.06 { continue } // it's held right here
                p[i] += m * (wa / w); p[i + 1] += m * (wb / w); if wa > 0.2 { q[i] = mix(q[i], p[i], 0.3) }; if wb > 0.2 { q[i + 1] = mix(q[i + 1], p[i + 1], 0.3) }
            }
        }
    }
    private func collide(_ w: WallLine, _ end: Int) {
        for i in 1..<end {
            if p[i].y < w.floor + 0.012 { p[i].y = w.floor + 0.012; q[i].x = mix(q[i].x, p[i].x, 0.4); q[i].z = mix(q[i].z, p[i].z, 0.4) }
            let off = (p[i] - w.o).dot(w.n) - w.n.y * p[i].y, face = w.face(p[i].y); if off < face { p[i] += w.n * (face - off); q[i] = mix(q[i], p[i], 0.25) }
        }
    }
}

/// One length of rope or webbing to draw. `flat` is how thick it is for its width, and `across` which way the width goes.
public struct Cord { public enum Kind: Int, CaseIterable { case red, blue, tape }
    public var pts: [V3], kind: Kind, r = 0.0056, flat = 1.0, across = V3() }

public extension Cord {
    /// Adds a round or flat tube, in the phone's own axes. `eye`: where it's seen from, so that it never gets too thin to see. `cut`: how finely to bend it.
    func tube(into o: inout Shape, eye: V3, close: Double = 9) {
        guard pts.count > 1 else { return }; var l: [V3] = [], n = pts.count; let away = pts.reduce(1e9) { min($0, ($1 - eye).length) }, near = away < close, sides = near ? 8 : 4
        // a smooth curve through the points
        for i in 0..<n - 1 { let a = pts[max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[min(n - 1, i + 2)], long = (c - b).length; if long < 1e-5 { continue }; let bend = 1 - min((b - a).unit.dot((c - b).unit), (c - b).unit.dot((d - c).unit)), k = i == 0 && n == 2 || bend < 0.0004 ? 1 : max(1, min(near ? 6 : 2, Int(long / 0.02)))
            for j in 0..<k { let t = Double(j) / Double(k), t2 = t * t, t3 = t2 * t; if k == 1 { l.append(b); continue }; let p0: V3 = b * 2, p1: V3 = (c - a) * t, p2: V3 = (a * 2 - b * 5 + c * 4 - d) * t2, p3: V3 = (b * 3 - a - c * 3 + d) * t3; l.append((p0 + p1 + p2 + p3) * 0.5) } }
        l.append(pts[n - 1]); n = l.count; guard n > 1 else { return }; for i in 0..<n { l[i].z = -l[i].z }; let from = UInt32(o.p.count), round = 2 * Double.pi * r; var x = V3(), run = 0.0; let wide = V3(across.x, across.y, -across.z), e = V3(eye.x, eye.y, -eye.z)
        for i in 0..<n { let t = (l[min(n - 1, i + 1)] - l[max(0, i - 1)]).unit; if flat < 1 { x = wide } else if i == 0 { x = abs(t.y) < 0.9 ? t.cross(V3.up) : t.cross(V3(1, 0, 0)) }; x = x.without(t).unit; let y = t.cross(x), big = max(r, (l[i] - e).length * 0.0004); if i > 0 { run += (l[i] - l[i - 1]).length }
            for j in 0...sides { let a = Double(j) / Double(sides) * 2 * .pi, c = cos(a), s = sin(a), v: V3 = x * (c * big) + y * (s * big * flat), g: V3 = (x * (c * flat) + y * s).unit, at = l[i] + v; o.p.append(F3(Float(at.x), Float(at.y), Float(at.z))); o.n.append(F3(Float(g.x), Float(g.y), Float(g.z))); o.c.append(F3(1, 1, 1)); o.t.append(Float(j) / Float(sides)); o.t.append(Float(run / round)) } }
        let w = UInt32(sides + 1); for i in 0..<UInt32(n - 1) { for j in 0..<UInt32(sides) { let a = from + i * w + j, b = a + 1, c = a + w, d = c + 1; o.i += [a, b, c, b, d, c] } }
    }
}

/// Everything hanging off people and walls that has to move: ropes, webbing, gates, belay devices.
public final class RopeWork {
    public struct Body { let at: Posed, solid: Solid, hand: Int, axes: [Double]?, lid: Double?; public init(_ p: Posed, climbing: Bool, hand: Int, axes: [Double]? = nil, lid: Double? = nil) { self.axes = axes; self.lid = lid; at = p; solid = Solid(p, climbing: climbing); self.hand = hand } }
    public private(set) var cords: [Cord] = [], gear: [String: Hung] = [:], busy: Set<String> = []
    private var strands: [String: Strand] = [:], tick = 0, lines: [String: WallLine] = [:], live: [Int: (c: Climb, end: V3, hold: V3)] = [:], pulled: [Pulled] = []
    private final class Pulled { var t = 0.0, s: Strand?; let c: Climb, from: V3, hold: V3, id: Int; init(_ c: Climb, _ a: V3, _ b: V3, _ i: Int) { self.c = c; from = a; hold = b; id = i } }
    public init() {}
    public static func lane(_ c: Climb) -> String { "\(c.wall)/\(c.route.lane)" }
    static func tint(_ lane: Int) -> Cord.Kind { lane & 1 == 0 ? .red : .blue }
    private func line(_ c: Climb) -> WallLine { let k = "\(RopeWork.lane(c)) \(c.frame.x) \(c.frame.z) \(c.frame.rot) \(c.frame.shape.width)"; if let l = lines[k] { return l }; if lines.count > 60 { lines = [:] }; let l = WallLine(c.frame, c.route.middle); lines[k] = l; return l }
    private func run(_ key: String, _ dt: Double, _ a: V3, _ b: V3, _ rest: Double, _ n: Int, _ kind: Cord.Kind, _ wall: WallLine?, _ bodies: [Solid], fine: Double = 0) {
        let s: Strand; if let q = strands[key], q.p.count == n { s = q } else { let d = (a - b).length; s = Strand(n, a, b, sag: max(0, rest * rest - d * d).squareRoot() * 0.4, fine: fine); strands[key] = s }
        s.seen = tick; s.step(dt, a, b, rest: rest, wall: wall, bodies: bodies); draw(s, kind)
    }
    private func draw(_ s: Strand, _ kind: Cord.Kind, across: V3 = V3()) { cords.append(Cord(pts: s.p, kind: kind)) }

    public func update(_ agents: [Agent], _ of: (Agent) -> Body?, dt: Double) {
        tick += 1; cords = []; gear = [:]; busy = []; var on = Set<Int>()
        for a in agents { guard let c = a.climb, c.kind != .free, let me = of(a) else { continue }; let f = c.frame, wall = line(c), k = clamp(c.t / max(0.05, c.dur), 0, 1), ph = c.phase, id = "\(a.id):", loop = me.at.loop, lane = RopeWork.lane(c); on.insert(a.id)
            if f.def.style == "ice" { tools(me, f, id) }; if c.kind == .auto { busy.insert(lane); auto(c, me, id, wall, dt); continue }
            if ph == .approach && !c.tied { continue }; busy.insert(lane)
            let kind = RopeWork.tint(c.route.lane), loaded = c.phase.loaded || ph == .touch, lead = c.kind == .lead, held = ph == .tiein && k < 0.5 || ph == .untie && k > 0.52, end = held ? me.at.palm(1) : loop
            var pins: [V3] = []; if lead { if c.topped { pins.append(Rig.anchor(f, c.route.middle)) }; for i in stride(from: min(c.clips, c.draws.count) - 1, through: 0, by: -1) { pins.append(Rig.draw(c, i)) } } else { pins.append(Rig.anchor(f, c.route.middle)) }
            let b = agents.first { $0.belays === c }, him = b.flatMap { q in q.speed < 0.05 ? of(q) : nil }, spare = f.stand(clamp(c.route.middle + 0.45, 0.1, f.shape.width - 0.1), 0.5) + V3(0, 0.05, 0), guide = him?.at.palm(-1) ?? spare, first = pins.first ?? guide, both = him.map { [me.solid, $0.solid] } ?? [me.solid]
            if lead && me.hand != 0 && !ph.grounded { let h = me.at.palm(me.hand); run(id + "up", dt, end, h, (end - h).length + 0.32, 12, kind, wall, [me.solid]); run(id + "live", dt, h, first, (h - first).length * 1.04 + 0.1, 14, kind, wall, [me.solid]) }
            else { let d = (end - first).length, slack: Double = loaded ? 0 : lead ? 0.03 : ph.grounded ? 0.05 : 0.028; run(id + "live", dt, end, first, d * (1 + slack) + (lead && !loaded ? 0.14 : 0), 24, kind, wall, both, fine: 1.7) }
            if pins.count > 1 { for i in 0..<pins.count - 1 { run(id + "d\(pins.count - i)", dt, pins[i], pins[i + 1], (pins[i] - pins[i + 1]).length * (loaded ? 1.001 : 1.012), 6, kind, wall, [me.solid]) } }
            for p in pins { turn(p, f, kind, c.topped || !lead ? 0.036 : 0.008) }
            if let l = pins.last { run(id + "belay", dt, guide, l, (l - guide).length * (loaded ? 1.002 : 1.025), 26, kind, wall, both, fine: 1.3) }
            if let b, let h = him { let up = h.at.q[1] * V3.up, fw = h.at.q[1] * V3(0, 0, 1), side = h.at.q[1] * V3(1, 0, 0), l = h.at.loop, dev = l + fw * 0.118 + up * 0.004, brake = h.at.palm(1), cs = cos(b.yaw), sn = sin(b.yaw), pile = V3(b.x + cs * 0.42 + sn * 0.1, b.y + 0.02, b.z - sn * 0.42 + cs * 0.1), high = dev + fw * 0.016 + up * 0.017 + side * 0.0082, low = dev + fw * 0.016 - up * 0.016 + side * 0.0082, eight = V3(cs, 0, -sn), pay = clamp((loop.y - 1) / 9, 0, 1) * 0.5
                run(id + "g", dt, guide, high, (guide - high).length * 1.01, 6, kind, nil, []); run(id + "k", dt, low, brake, (low - brake).length * 1.05 + 0.02, 8, kind, nil, [h.solid]); run(id + "t", dt, brake, pile, (brake - pile).length * 1.12, 14, kind, wall, [h.solid])
                // in through the slot, round the karabiner behind it, and out again
                var bight: [V3] = []; for i in 0...8 { let a = Double(i) / 8 * .pi; bight.append(dev + side * 0.0082 - fw * (sin(a) * 0.024 - 0.002) + up * (cos(a) * 0.0135)) }; cords.append(Cord(pts: [high] + bight + [low], kind: kind))
                gear[id + "device"] = Hung("gear_device", dev, right: side, up: up, out: fw); gear[id + "bk"] = Hung("gear_krab", l + fw * 0.002, right: side, up: -fw, out: up, k: 0.93)
                gear[id + "coil"] = Hung(kind == .red ? "gear_coil" : "gear_coilb", V3(pile.x, b.y + 0.005, pile.z), right: eight, up: .up, out: V3(sn, 0, cs), k: lead ? 1.12 - pay : 0.72 + pay) }
            // the figure of eight, once it's tied
            if !held && (ph != .tiein || k > 0.5) { knot(me.at, kind, end, first, tight: ph == .tiein ? clamp((k - 0.5) / 0.4, 0, 1) : 1) }
            live[a.id] = (c, end, guide)
        }
        for (id, l) in live where !on.contains(id) { live[id] = nil; if pulled.count < 12 && l.c.kind != .auto && l.c.over { pulled.append(Pulled(l.c, l.end, l.hold, id)) } }
        for u in pulled { u.t += dt; let c = u.c, top = Rig.anchor(c.frame, c.route.middle), wall = line(c), kind = RopeWork.tint(c.route.lane), who = agents.first { $0.id == u.id }.flatMap(of).map { [$0.solid] } ?? []; busy.insert(RopeWork.lane(c))
            if c.kind == .top { // the free end just drops and swings by the wall
                let s = u.s ?? Strand(18, top, u.from, sag: 0.15); u.s = s; s.step(dt, top, nil, rest: top.y - wall.floor + 0.35, wall: wall, bodies: who); draw(s, kind); let foot = mix(u.hold, c.frame.stand(c.route.middle, 0.3), smooth(u.t / 0.9)); run("p\(u.id)", dt, top, foot, (top - foot).length * 1.03, 20, kind, wall, who); turn(top, c.frame, kind, 0.036) }
            else if u.t < 1.9 { let e = mix(u.from, top, smooth(u.t / 1.9)); run("p\(u.id)", dt, top, e, (top - e).length * 1.02 + 0.1, 16, kind, wall, who); run("q\(u.id)", dt, top, u.hold, (top - u.hold).length * 1.04, 20, kind, wall, who) }
            else { let s = u.s ?? Strand(22, u.hold, top, sag: 0.1); u.s = s; s.step(dt, u.hold, nil, rest: (top - u.hold).length, wall: wall, bodies: who); draw(s, kind) } }
        pulled.removeAll { $0.t > ($0.c.kind == .top ? 1.6 : 3.7) }
        for (k, s) in strands where tick - s.seen > 2 { strands[k] = nil }
    }
    /// Axes in both hands, spikes on both feet, and a helmet if there's room for one on top of their hair.
    private func tools(_ me: Body, _ f: WallFrame, _ id: String) {
        let p = me.at, s = p.scale
        for i in 0..<2 {
            let foot = i == 0 ? 16 : 19, sole = p.q[foot], toe = sole * V3(0, 0, 1), up = sole * V3.up; gear[id + "spikes\(i)"] = Hung("gear_crampon", p.p[foot] - up * (0.071 * s) + toe * (0.045 * s), right: sole * V3(-1, 0, 0), up: up, out: -toe, k: s)
            guard let cock = me.axes?[i] else { continue }; let wrist = i == 0 ? 9 : 13, along = p.fingers(i), thumb = p.q[wrist] * V3(0, 0, 1), grip = p.p[wrist] + along * (0.072 * s)
            // the head stands up out of the fist on the thumb's side, and tips back over the shoulder for a swing
            let into = along.without(thumb).unit, shaft = (thumb * cos(cock) - into * sin(cock)).unit, pick = (into * cos(cock) + thumb * sin(cock)).unit; gear[id + "axe\(i)"] = Hung("gear_axe", grip, right: pick.cross(shaft), up: shaft, out: -pick)
        }
        if let k = me.lid { let q = p.q[5]; gear[id + "lid"] = Hung("gear_lid", p.on(5, 0, Pack.brow.up, -Pack.brow.back), right: q * V3(-1, 0, 0), up: q * V3.up, out: q * V3(0, 0, 1), k: k * s) }
    }
    private func auto(_ c: Climb, _ me: Body, _ id: String, _ wall: WallLine, _ dt: Double) {
        let f = c.frame, u = c.route.middle, top = Rig.drum(f, u); for h in Hung.gate(f, u, Rig.gate(c), odd: c.route.lane & 1 == 1) { gear[id + h.item] = h }
        let l = Rig.gateLoop(c), held = Rig.inHand(c), end: V3 = Rig.onGate(c) ? l + V3(0, 0.09, 0) : held ? me.at.palm(1) : me.at.loop + V3(0, 0.1, 0), d = (top - end).length, across = f.turned(V3(1, 0, 0)), key = id + "tape"
        let s = strands[key] ?? Strand(20, end, top, sag: 0); strands[key] = s; s.seen = tick; s.step(dt, end, top, rest: d * 1.0005, wall: wall, bodies: Rig.onGate(c) || held ? [] : [me.solid]); cords.append(Cord(pts: s.p, kind: .tape, r: 0.0125, flat: 0.11, across: across))
        let pull = (s.p[2] - end).unit; gear[id + "krab"] = Hung("gear_krab", end + pull * 0.004, right: across, up: pull, out: across.cross(pull) * -1)
    }
    /// Rope bending over the metal it runs through.
    private func turn(_ p: V3, _ f: WallFrame, _ kind: Cord.Kind, _ r: Double) { let s = f.turned(V3(1, 0, 0)), n = f.turned(V3(0, 0, 1)); var l: [V3] = []; for i in 0...8 { let a = Double(i) / 8 * .pi; l.append(p + n * (cos(a) * r) + V3(0, sin(a) * r, 0) + s * 0) }; cords.append(Cord(pts: l, kind: kind)) }
    /// A follow-through figure of eight on the front of the harness.
    private func knot(_ p: Posed, _ kind: Cord.Kind, _ end: V3, _ to: V3, tight: Double) {
        let o = p.loop, s = p.scale, side = p.q[1] * V3(1, 0, 0), up = p.q[1] * V3.up, out = p.q[1] * V3(0, 0, 1), big = 1 + (1 - tight) * 0.5; var l: [V3] = []
        for i in 0...30 { let t = Double(i) / 30 * 2 * .pi, w = sin(t) * 0.019 * big, h = sin(2 * t) * 0.021 * big, e = 0.012 * cos(t * 2); let a: V3 = side * (w * s), b: V3 = up * ((0.045 + h * 1.1) * s), c: V3 = out * ((0.03 + e) * s); l.append(o + a + b + c) }
        cords.append(Cord(pts: l, kind: kind)); cords.append(Cord(pts: l.map { $0 + side * (0.007 * s) + out * (0.006 * s) }, kind: kind)); cords.append(Cord(pts: [o + up * (0.02 * s) + out * (0.03 * s), o - up * (0.012 * s) + out * (0.018 * s), o - up * (0.03 * s), o - up * (0.012 * s) - out * (0.012 * s) + side * 0.004, o + up * (0.02 * s) + out * (0.02 * s) + side * 0.006], kind: kind)); cords.append(Cord(pts: [l[8], l[8] + side * (0.03 * s) - up * (0.02 * s), l[8] + side * (0.045 * s) - up * (0.09 * s) + out * 0.01], kind: kind))
    }
}
