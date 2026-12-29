import Foundation

/// Training walls whose holds never move. Problems are picked out of what's there, and on an adjustable board you choose how steep it is too.
public enum Boards {
    public static let rungs = 10
    public static func rung(_ i: Int) -> Double { 2 + 0.22 * Double(i) }
    /// Board resins: yellow, black, white, bare wood, and the pale grey and slate of the adjustable board.
    static let tones: [F3] = [F3(0.76, 0.462, 0.025), F3(0.018, 0.02, 0.023), F3(0.812, 0.79, 0.716), F3(0.558, 0.323, 0.125), F3(0.686, 0.672, 0.622), F3(0.074, 0.105, 0.147)]
    public struct Fixed { public var hold: Hold, tone: Int }

    /// Every hold on a board. All boards of one width are the same, which is the whole point of them.
    public static func layout(_ def: WallDef, width W: Double) -> [Fixed] {
        var d = Dice(4242), out: [Fixed] = []; let gap = 0.2, kick = def.profile[0].len, L = def.profile.reduce(0) { $0 + $1.len }, nx = Int((W - 0.24) / gap), ny = Int((L - kick - 0.34) / gap), from = (W - Double(nx) * gap) / 2
        func put(_ u: Double, _ s: Double, _ shape: HoldShape, _ size: Double, _ rot: Double, _ tone: Int) {
            // nothing may touch the hold next to it
            let m = shape.mould, c = abs(cos(rot)), q = abs(sin(rot)), wide = hypot(m.w * c, m.h * q), high = hypot(m.h * c, m.w * q); out.append(Fixed(hold: Hold(u: u, s: s, shape: shape, size: min(size, 0.094 / max(wide, high)), rot: rot, foot: shape == .foot), tone: tone))
        }
        for j in 0...ny { for i in 0...nx {
            let u = from + Double(i) * gap, s = kick + 0.16 + Double(j) * gap
            if def.tilts != nil {
                // big moulded grips on the grid, small ones staggered between
                let main = (i + j) & 1 == 0; if main { put(u, s, d.pick([.jug, .pinch, .sloper, .jug, .edge]), d.range(0.66, 0.8), d.range(-0.5, 0.5), (i * 7 + j * 5) % 3 != 0 ? 4 : 5) } else { put(u, s, d.pick([.edge, .crimp, .foot]), d.range(0.5, 0.7), d.range(-0.5, 0.5), 5) }
            } else { if d.chance(0.14) { continue }; let tone = d.pick([0, 1, 2, 3], weights: [4, 3, 2.4, 1.4]); put(u, s, d.pick([.crimp, .edge, .pinch, .pocket, .sloper, .jug, .crimp]), d.range(0.55, 0.78), d.range(-0.9, 0.9), tone) }
        } }
        return out
    }
    static func nearest(_ all: [Hold], _ u: Double, _ s: Double, foot: Bool, _ left: Double, _ right: Double) -> Hold {
        var best = all[0], near = 1e9; for h in all where h.u > left + 0.05 && h.u < right - 0.05 && (foot || !h.foot) { let du = h.u - u, ds = (h.s - s) * 1.25, d = du * du + ds * ds + (foot ? 0 : 0.012 * (0.9 - h.size)); if d < near { near = d; best = h } }
        best.foot = foot; return best
    }

    /// Hand over hand up the rungs with no feet: one at a time, or missing some out if you're strong.
    static func ladder(_ r: inout Route) {
        let c = r.middle, g = r.grade, skip = g < 7 ? 1 : g < 11 ? 2 : 3, far = min(rungs - 1, g < 6 ? 5 : g < 9 ? 7 : 9); r.holds = []; r.moves = []; r.start = [0, 1, -1, -1]
        // each rung has a place for the left hand (even) and one for the right (odd)
        for i in 0..<rungs { for side in [-1.0, 1.0] { var h = Hold(u: c + side * 0.155, s: rung(i), shape: .rung, size: 1, rot: 0, foot: false); h.start = i == 0; h.top = i == far; r.holds.append(h) } }
        var hand = r.id & 1, at = 0; while at < far { at = min(far, at + skip); r.moves.append(Move(limb: hand, hold: at * 2 + hand, dyno: skip > 1)); hand = 1 - hand }
        r.moves.append(Move(limb: hand, hold: at * 2 + hand))
    }
    /// Somebody's next problem on a board, at about their level.
    public static func choose(_ r: inout Route, _ w: PlacedWall, ability: Double, day: Int, _ dice: inout Dice) {
        let def = w.def, lo = def.gradeRange[0], hi = def.gradeRange[1]; r.grade = clamp(ability + dice.range(-1.6, 0.7), lo, hi); r.day = day
        if def.style == "rungs" { ladder(&r); return }
        var s = RouteSetter(def: def, shape: w.frame.shape, left: r.left, right: r.right, grade: r.grade, taken: [], shift: 0); s.layout = layout(def, width: Double(w.width)).map(\.hold)
        let plan = s.set(&dice); r.holds = s.holds; r.moves = plan.moves; r.start = plan.start; r.name = RouteSetter.name(&dice)
    }

    // ---------------------------------------------------------------- an adjustable board and the rams that push it
    /// How far in from the sides the rams are, where their feet are bolted, and where their heads meet the panel.
    public static let inset = 0.34, foot = (y: 1.2, z: -0.34), head = (y: 1.55, z: -0.16)
    /// For a lean in degrees: which way the rams point, and where their heads have got to.
    public static func ram(_ lean: Double, hinge: Double) -> (turn: Double, y: Double, z: Double) {
        let a = lean * .pi / 180, y = hinge + head.y * cos(a) - head.z * sin(a), z = head.y * sin(a) + head.z * cos(a); return (atan2(z - foot.z, y - foot.y), y, z)
    }
    /// The pieces of a wall as the phone has them, each with how to move it into place: what stands still, what tips over, and the rams.
    public static func pieces(_ w: PlacedWall) -> [(name: String, at: V3, turn: Double, slide: V3)] {
        let name = "\(w.type)_\(w.width)"; guard w.def.tilts != nil else { return [(name, V3(), 0, V3())] }; let hinge = w.def.profile[0].len, base = w.frame.base, r = ram(w.angle, hinge: hinge), W = Double(w.width); var l = [(name: name, at: V3(), turn: 0.0, slide: V3())]
        l.append((name + "~", V3(0, hinge, -base), -w.angle * .pi / 180, V3(0, -hinge, base)))
        for x in [inset, W - inset] { l.append((name + "~ram", V3(x, foot.y, -(base + foot.z)), -r.turn, V3())); l.append((name + "~rod", V3(x, r.y, -(base + r.z)), -(r.turn + .pi), V3())) }
        return l
    }
    /// The little lights under the holds of the problem somebody's on: green to start, blue for hands, orange for feet, red to finish. In the wall's own space.
    public static func lights(_ w: PlacedWall, _ r: Route) -> Shape {
        let sh = w.upright, W = Double(w.width), base = w.frame.base; var o = Shape(); let used = Set(r.start.filter { $0 >= 0 } + r.moves.map(\.hold)).sorted()
        for i in used { let h = r.holds[i], c = h.top ? F3(1, 0.05, 0.04) : h.start ? F3(0.05, 1, 0.16) : h.foot ? F3(1, 0.36, 0.02) : F3(0.05, 0.3, 1), s = h.s - 0.098, p = sh.point(h.u, s), n = sh.outward(h.u, s), up = sh.upward(h.u, s), side = up.cross(n)
            let at = V3(W - p.x, p.y, -(base + p.z)), N = V3(-n.x, n.y, -n.z), U = V3(-up.x, up.y, -up.z), S = V3(-side.x, side.y, -side.z), first = UInt32(o.p.count), round = 12
            func put(_ q: V3, _ d: V3, _ k: Float) { let a = at + q; o.p.append(F3(Float(a.x), Float(a.y), Float(a.z))); o.n.append(F3(Float(d.x), Float(d.y), Float(d.z))); let tint: F3 = c * k; o.c.append(tint); o.t.append(0); o.t.append(0) }
            put(N * 0.021, N, 1.6)
            for (r, out, k) in [(0.021, 0.017, 1.25), (0.032, 0.002, 0.9)] { for j in 0..<round { let a = Double(j) / Double(round) * 2 * .pi, d = S * cos(a) + U * sin(a); put(d * r + N * out, d, Float(k)) } }
            for j in 0..<UInt32(round) { let k = (j + 1) % UInt32(round), a = first + 1 + j, b = first + 1 + k, n = UInt32(round); o.i += [first, a, b, a, a + n, b + n, a, b + n, b] }
        }
        // facing out, whichever way the wall was drawn
        if o.i.count > 2 { let a = o.p[Int(o.i[0])], b = o.p[Int(o.i[1])], c = o.p[Int(o.i[2])], e = b - a, f = c - a, x = F3(e.y * f.z - e.z * f.y, e.z * f.x - e.x * f.z, e.x * f.y - e.y * f.x); if (x * o.n[0]).sum() < 0 { for k in stride(from: 0, to: o.i.count, by: 3) { o.i.swapAt(k + 1, k + 2) } } }
        return o
    }
}

public extension WallDef {
    /// Its holds stay where they are, and everybody makes up their own problem.
    /// A frozen face climbed with axes.
    public var ice: Bool { style == "ice" }
    /// Rock and ice, which nobody sets.
    public var wild: Bool { style == "ice" || style == "crack" }
    var fixed: Bool { style == "board" || style == "rungs" }
    /// The same wall, leaning by this much.
    func leaning(_ deg: Double) -> WallDef { var d = self; d.profile[1].angle = deg; return d }
}
public extension PlacedWall {
    var angle: Double { lean ?? def.profile[def.profile.count - 1].angle }
    /// The panel as it's drawn: an adjustable board is modelled standing up straight and tipped over afterwards.
    var upright: WallShape { def.tilts == nil ? frame.shape : WallShape(def.leaning(0), width: Double(width)) }
}

extension Sim {
    /// Boards that have been asked to move, which they only do with nobody on them.
    func tilt(_ dt: Double) {
        for i in gym.walls.indices { guard let to = gym.walls[i].toward, let r = gym.walls[i].def.tilts else { continue }; let id = gym.walls[i].id; if agents.contains(where: { $0.climb?.wall == id }) { continue }
            let now = gym.walls[i].angle, d = clamp(to, r[0], r[1]) - now; if abs(d) <= 5.5 * dt { gym.walls[i].lean = now + d; gym.walls[i].toward = nil } else { gym.walls[i].lean = now + (d < 0 ? -5.5 : 5.5) * dt } }
    }
    /// Keep a board at one angle, or let people choose for themselves.
    public func hold(_ id: Int, at deg: Double?) { guard let i = gym.walls.firstIndex(where: { $0.id == id }) else { return }; gym.walls[i].locked = deg; if let deg { gym.walls[i].toward = deg } }
    /// Choose something on a training board, tipping it first if it isn't steep enough, or is too steep.
    func board(_ a: Agent, _ p: Person, _ w: PlacedWall, _ r: Route) {
        let id = w.id, u = r.middle, rungs = w.def.style == "rungs"; var todo: [Act] = []
        if let t = w.def.tilts {
            let want = w.locked ?? clamp(((t[0] + 4 + p.ability * 2.9 + dice.bell(0, 5)) / 5).rounded() * 5, t[0], t[1])
            if abs(want - w.angle) >= 4 || w.toward != nil {
                let q = w.frame.stand(clamp(u + (a.id & 1 == 1 ? 0.5 : -0.5), 0.3, Double(w.width) - 0.3), 3.3), f = w.frame.stand(u)
                todo += [.walk(q.x, q.z, 0.3), .run { _, a in a.face(f.x, f.z); a.task = "Setting the board to \(Int(want))°" }, .pose("phone0", 2.6), .run { s, a in if let i = s.gym.walls.firstIndex(where: { $0.id == id }) { s.gym.walls[i].toward = want; s.sound("motor", a) }; a.task = "Watching the board tilt" },
                    .wait("idle1", 12, { s, _ in s.gym.walls.first { $0.id == id }?.toward == nil }, { _, _, _ in })]
            }
        }
        todo.append(.run { s, a in
            guard let i = s.gym.walls.firstIndex(where: { $0.id == id }), let j = s.gym.walls[i].routes.firstIndex(where: { $0.id == r.id }) else { s.free(a); return }
            Boards.choose(&s.gym.walls[i].routes[j], s.gym.walls[i], ability: p.ability, day: s.gym.day, &s.dice); let now = s.gym.walls[i], mine = now.routes[j], f = now.frame, b = f.stand(mine.middle), c = Climb(wall: now, route: mine, ability: p.ability); c.most = rungs ? 3 : p.patience > 0.6 ? 3 : 2; c.tired = 1 - a.energy; c.go(.chalkup, 2.6); a.task = rungs ? "Campusing" : "Board problem: \(mine.name)"
            a.todo = [.walk(b.x, b.z, 0.1), .slip(b.x, b.z, f.facing, 0.3), s.mount(c, id, mine.id)] + a.todo })
        a.todo = todo
    }
}
