import Foundation

public enum HoldShape: String, Codable, CaseIterable { case jug, edge, crimp, pinch, pocket, foot, sloper, volume, rung
    /// half-width, half-height, how far it sticks out: metres at size 1
    var mould: (w: Double, h: Double, out: Double) {
        switch self { case .jug: (0.147, 0.083, 0.088); case .edge: (0.137, 0.042, 0.041); case .crimp: (0.091, 0.035, 0.038); case .pinch: (0.051, 0.115, 0.067); case .pocket: (0.106, 0.085, 0.07); case .foot: (0.048, 0.038, 0.035); case .sloper: (0.153, 0.108, 0.08); case .rung: (0.32, 0.0225, 0.038); case .volume: (0.24, 0.2, 0.12) }
    }
}

public struct Hold: Codable {
    public var u: Double, s: Double, shape: HoldShape, size: Double, rot: Double, foot: Bool, start = false, top = false
    public var isVolume: Bool { shape == .volume }
    var room: Double { isVolume ? 0 : (foot ? 0.055 : 0.125) * max(size, foot ? 0 : 1.05) }
    /// how far it rises above its middle and stands off the panel
    public var reach: (up: Double, out: Double) { let m = shape.mould; if isVolume { return (m.h * size, m.out * size) }; let c = abs(cos(rot)), q = abs(sin(rot)); return (size * hypot(m.h * c, m.w * q), size * m.out) }
}

/// One movement: which limb, and to which hold. Limbs are 0 left hand, 1 right hand, 2 left foot, 3 right foot.
public struct Move: Codable { public var limb: Int, hold: Int, dyno = false, crux = false; /// Which draw to clip once this hold is in hand.
    public var clip: Int? = nil }

public struct Route: Codable, Identifiable {
    public var id: Int, name: String, lane: Int, left: Double, right: Double, at: Double, grade: Double, color: Int, setter: String, day: Int, quality: Double
    public var holds: [Hold], moves: [Move], start: [Int], wear = 0.0
    public var tries = 0, sends = 0, triesToday = 0
    /// Roped routes know how high their draws are (none, on a top rope), and where the rope runs at the top.
    public var draws: [Double]? = nil, topAt: Double? = nil
    /// Holds that have come off, or gone off, since it was set. Nobody can climb it until it's set again.
    public var broken: [Int]? = nil
    public var top: Double { topAt ?? holds.map(\.s).max() ?? 1 }
    /// The middle of its strip, which every route on it shares a rope with.
    public var middle: Double { (left + right) / 2 }
    public var label: String { draws == nil ? Grade.label(grade) : Grade.sport(grade) }
    /// Which hold each limb is on after `n` moves.
    public func contacts(_ n: Int) -> [Int] { var c = start; for m in moves.prefix(n) { c[m.limb] = m.hold }; return c }
    public func freshness(_ today: Int) -> Double { clamp(1 - Double(today - day) / 42, 0, 1) }
    public func odds(ability: Double, crux: Bool, tired: Double, condition: Double) -> Double {
        let margin = ability - grade; var p = 0.997 - exp(-(margin + 1.7) * 1.1) * 0.22
        if crux { p -= 0.03 + max(0, -margin) * 0.05 }
        return clamp(p - tired * 0.08 - (1 - condition) * 0.03 - wear * 0.02, 0.15, 0.998)
    }
}

public enum Grade {
    static let v = ["VB", "V0", "V1", "V2", "V3", "V4", "V5", "V6", "V7", "V8", "V9", "V10", "V11", "V12", "V13", "V14", "V15", "V16"]
    static let french = ["4", "4+", "5a", "5b", "5c", "6a", "6a+", "6b", "6b+", "6c", "6c+", "7a", "7a+", "7b", "7b+", "7c", "7c+", "8a", "8a+", "8b", "8b+", "8c", "8c+", "9a"]
    public static func sport(_ d: Double) -> String { french[max(0, min(french.count - 1, Int((d * 1.4 + 0.6).rounded())))] }
    public static func label(_ d: Double) -> String { v[max(0, min(v.count - 1, Int(d.rounded())))] }
}

/// Sets a line of holds the way a person would climb it: every hand move is within reach, and there is always somewhere for the feet.
public struct RouteSetter {
    static let adjectives = ["Crimson", "Silent", "Golden", "Feral", "Lazy", "Electric", "Velvet", "Rusty", "Cosmic", "Hidden", "Gentle", "Savage", "Midnight", "Wobbly", "Lucky", "Sticky", "Brutal", "Tiny", "Grand", "Polar", "Spicy", "Sunny", "Wild", "Hollow", "Neon"]
    static let nouns = ["Arête", "Dyno", "Crimp", "Monkey", "Pinch", "Gecko", "Teapot", "Lizard", "Riddle", "Waltz", "Lobster", "Orbit", "Badger", "Harbour", "Pebble", "Fortress", "Comet", "Pigeon", "Saga", "Mantle", "Thrutch", "Highball", "Sloper", "Kraken", "Biscuit"]
    let def: WallDef, shape: WallShape, left: Double, right: Double, grade: Double, taken: [Hold], shift: Double
    var holds: [Hold] = []
    /// On a training board, what's already up there to choose from.
    var layout: [Hold]?
    public static func name(_ dice: inout Dice) -> String { dice.pick(adjectives) + " " + dice.pick(nouns) }

    init(def: WallDef, shape: WallShape, left: Double, right: Double, grade: Double, taken: [Hold], shift: Double) { self.def = def; self.shape = shape; self.left = left; self.right = right; self.grade = grade; self.taken = taken; self.shift = shift }

    private func size(foot: Bool, _ dice: inout Dice) -> Double {
        let g = clamp(grade / 16, 0, 1)
        return foot ? clamp(mix(1, 0.45, g) * dice.range(0.85, 1.15), 0.35, 1.2) : clamp(mix(1.45, 0.55, pow(g, 0.8)) * dice.range(0.85, 1.15), 0.4, 1.7)
    }
    private func kind(foot: Bool, _ lean: Double, _ dice: inout Dice) -> HoldShape {
        if foot { return dice.chance(0.75) ? .foot : .edge }
        let g = grade / 16
        return dice.pick([.jug, .crimp, .edge, .sloper, .pinch, .pocket], weights: [mix(5, 0.4, g) + (lean > 30 ? 1.5 : 0), mix(0.6, 3.5, g) * (lean < 5 ? 1.5 : 1), mix(1.5, 2, g), mix(0.4, 2.2, g) * (lean < 0 ? 1.6 : 1), mix(0.4, 2, g), mix(0.6, 1.2, g)])
    }
    /// How badly the panel bulges between a hold and whoever is hanging off it.
    private func snag(_ u: Double, _ s: Double) -> Double {
        let p = shape.point(u, s), n = shape.outward(u, s); var m = 0.0
        for (du, ds) in [(0, -0.18), (0, -0.36), (-0.14, -0.26), (0.14, -0.26), (0, -0.55)] where s + ds >= 0.1 { m = max(m, (shape.point(clamp(u + du, 0, shape.width), s + ds) - p).dot(n) - 0.02) }
        return m
    }
    /// Moves a hold the least it can so it doesn't sit on somebody else's, nor in a hollow no arm could reach round to.
    private func clear(_ h: Hold) -> Hold {
        let faceted = shape.relief != nil || shape.fold != 0 || !shape.volumes.isEmpty; if taken.isEmpty && !faceted { return h }
        let near = taken.filter { !$0.isVolume && abs($0.u - h.u) < 0.8 && abs($0.s - h.s) < 0.8 }, room = h.room, L = shape.length
        func gap(_ u: Double, _ s: Double) -> Double { near.reduce(9) { min($0, hypot($1.u - u, $1.s - s) - room - $1.room) } }
        func dip(_ u: Double, _ s: Double) -> Double { faceted ? snag(u, s) * (h.foot ? 0.5 : 0.7) : 0 }
        var best = h, score = min(0.015, gap(h.u, h.s)) - dip(h.u, h.s); if score >= 0.015 { return h }
        let squash = h.s > L - 0.5 ? 0.35 : 0.8
        for i in 1..<64 {
            let d = 0.05 * Double(i).squareRoot(), a = Double(i) * 2.4, u = clamp(h.u + d * cos(a), left + 0.12, right - 0.12), s = clamp(h.s + d * sin(a) * squash, 0.18, L - 0.12), v = min(0.015, gap(u, s)) - d * 0.06 - dip(u, s)
            if v > score { score = v; best.u = u; best.s = s }
        }
        return best
    }
    private func make(_ u: Double, _ s: Double, foot: Bool, _ dice: inout Dice) -> Hold {
        if let l = layout { return Boards.nearest(l, clamp(u, left + 0.1, right - 0.1), s, foot: foot, left, right) }; let k = kind(foot: foot, shape.lean(s), &dice)
        return clear(Hold(u: clamp(u, left + 0.12, right - 0.12), s: clamp(s, 0.18, shape.length - 0.12), shape: k, size: size(foot: foot, &dice), rot: dice.range(-0.6, 0.6), foot: foot))
    }
    private mutating func add(_ h: Hold) -> Int {
        if let i = holds.firstIndex(where: { abs($0.u - h.u) < 0.13 && abs($0.s - h.s) < 0.13 }) { if !h.foot { holds[i].foot = false }; return i }
        holds.append(h); return holds.count - 1
    }

    /// The nearest free face of a volume.
    private func perch(_ u: Double, _ s: Double, near: Double, _ ok: ((u: Double, s: Double)) -> Bool) -> (u: Double, s: Double)? {
        var best: (u: Double, s: Double)?, d = near; for v in shape.volumes { for p in v.perches where p.u > left + 0.12 && p.u < right - 0.12 && ok(p) { let q = hypot(p.u - u, p.s - s); if q < d && !(taken + holds).contains(where: { hypot($0.u - p.u, $0.s - p.s) < 0.2 }) { d = q; best = p } } }; return best
    }

    struct Goal { var hold: Int, dyno: Bool, crux: Bool }
    var low = 0.0, person = 0.93

    mutating func set(_ dice: inout Dice) -> (moves: [Move], start: [Int]) {
        let kids = def.group == "Kids", g = clamp(grade / 16, 0, 1), centre = (left + right) / 2 + shift, half = (right - left) / 2 - 0.15 - abs(shift) * 0.5, top = shape.length - (def.roped ? 0.35 : 0.3), mat = def.discipline == "autobelay" ? 0.03 : 0.34
        low = mat + (kids ? 0.15 : 0.2); person = kids ? 0.66 : 0.93
        let gapUp = mix(0.42, 0.78, g) * (layout == nil ? 1 : 1.1), lateral = mix(0.34, 0.6, g) * min(1, half / 0.6), from = mat + (kids ? 0.92 : mix(1.36, 1.24, g) + dice.range(-0.08, 0.1))
        var lh: Int, rh: Int
        if g < 0.25 || dice.chance(0.35) { var h = make(centre + dice.range(-0.1, 0.1), from, foot: false, &dice); h.start = true; if layout == nil { h.size = max(1.1, h.size) }; lh = add(h); rh = lh }
        else { var a = make(centre - 0.22, from - dice.range(0, 0.15), foot: false, &dice), b = make(centre + 0.22, from - dice.range(0, 0.15), foot: false, &dice); a.start = true; b.start = true; lh = add(a); rh = add(b) }
        let hands = [lh, rh]; var line: [Goal] = [], lead = dice.chance(0.5) ? 0 : 1, zig = dice.chance(0.5) ? 1.0 : -1.0
        for _ in 0..<80 {
            let l = holds[lh], r = holds[rh], high = max(l.s, r.s); if high >= top - 0.05 { break }
            let other = lead == 0 ? r : l, gap = gapUp * dice.range(0.8, 1.25); var ts = high + gap * (dice.chance(0.15) ? 0.6 : 1); if ts > top - 0.25 { ts = top }
            zig = -zig; var tu = centre + (lead == 0 ? -1 : 1) * dice.range(0.08, 0.2) + zig * lateral * dice.range(0.2, 1)
            tu = lead == 0 ? min(tu, other.u - 0.08, right - 0.5) : max(tu, other.u + 0.08, left + 0.5)
            let span = hypot(tu - other.u, ts - other.s), most = mix(0.92, 1.08, g) * (kids ? 0.75 : 1)
            if span > most { let k = most / span; tu = other.u + (tu - other.u) * k; ts = other.s + (ts - other.s) * k; if ts <= high + 0.15 { ts = high + 0.25 } }
            // a hold bolted to a volume is better than one beside it
            if ts < top, dice.chance(0.8), let p = perch(tu, ts, near: 0.45, { $0.s > high + 0.14 && hypot($0.u - other.u, $0.s - other.s) < most && (lead == 0 ? $0.u < other.u - 0.06 : $0.u > other.u + 0.06) }) { tu = p.u; ts = p.s }
            let last = ts >= top - 0.01; var h = make(tu, ts, foot: false, &dice); h.top = last; let i = add(h)
            let goal = Goal(hold: i, dyno: gap > 0.62 && g > 0.35 && dice.chance(0.35 + g * 0.4), crux: dice.chance(0.12)); if line.last?.hold != i { line.append(goal) }
            if lead == 0 { lh = i } else { rh = i }
            if !(g > 0.4 && dice.chance(0.18)) { lead = 1 - lead }
            if last { holds[i].top = true; if layout == nil { holds[i].size = max(holds[i].size, 1.1) }; break }
        }
        let plan = beta(line, hands, &dice)
        if shift == 0 && layout == nil { for _ in 0..<dice.int(1, 3) { holds.append(make(centre + dice.range(-half, half), dice.range(low, top - 0.5), foot: true, &dice)) } }
        return plan
    }

    // ---------------------------------------------------------------- how somebody climbs it
    private func awkward(_ l: Int, _ r: Int) -> Double {
        if l == r { return 0 }; let a = holds[l], b = holds[r], over = 0.05 - (b.u - a.u), span = hypot(b.u - a.u, b.s - a.s) - 1.05 * person, apart = abs(b.s - a.s) - 0.75 * person
        return (over > 0 ? over * 14 + (over > 0.1 ? 8 : 0) : 0) + max(0, span) * 16 + max(0, apart) * 3
    }
    /// The easiest way to share the hand holds out between two hands: come through, go again, or match first.
    private mutating func shareHands(_ line: [Goal], _ start: [Int]) -> [Move] {
        struct Way { var cost: Double, hand: Int, other: Int, from: Int, match: Bool }
        func cost(_ m: Int, _ on: Int, _ o: Int) -> Double { m == 1 ? awkward(o, on) : awkward(on, o) }
        var layers: [[Way]] = [[Way(cost: 0, hand: 0, other: start[1], from: -1, match: false)]], at = start[0]
        for goal in line {
            var best: [Int: Way] = [:]; func offer(_ w: Way) { let key = w.other * 2 + w.hand; if best[key].map({ w.cost < $0.cost }) ?? true { best[key] = w } }
            for (i, q) in layers[layers.count - 1].enumerated() {
                offer(Way(cost: q.cost + cost(1 - q.hand, goal.hold, at), hand: 1 - q.hand, other: at, from: i, match: false))
                offer(Way(cost: q.cost + 0.7 + cost(q.hand, goal.hold, q.other), hand: q.hand, other: q.other, from: i, match: false))
                if q.other != at { offer(Way(cost: q.cost + 0.55 + (holds[at].size < 0.7 ? 0.3 : 0) + cost(q.hand, goal.hold, at), hand: q.hand, other: at, from: i, match: true)) }
            }
            layers.append(Array(best.values.sorted { ($0.cost, $0.other, $0.hand) < ($1.cost, $1.other, $1.hand) }.prefix(24))); at = goal.hold
        }
        var chain: [Way] = [], i = 0; for k in stride(from: layers.count - 1, to: 0, by: -1) { let w = layers[k][i]; chain.insert(w, at: 0); i = w.from }
        var out: [Move] = []; at = start[0]
        for (w, goal) in zip(chain, line) {
            if w.match { out.append(Move(limb: 1 - w.hand, hold: at)); if layout == nil { holds[at].size = max(holds[at].size, holds[at].shape == .pinch ? 1.25 : 1.05) } }
            out.append(Move(limb: w.hand, hold: goal.hold, dyno: goal.dyno, crux: goal.crux)); at = goal.hold
        }
        if let w = chain.last, w.other != at { out.append(Move(limb: 1 - w.hand, hold: at)) }
        return out
    }
    private struct Middle { var u: Double, s: Double, top: Double }
    private func middle(_ l: Int, _ r: Int) -> Middle { Middle(u: (holds[l].u + holds[r].u) / 2, s: (holds[l].s + holds[r].s) / 2, top: max(holds[l].s, holds[r].s)) }
    private func steep(_ m: Middle) -> Double { var a = 0.0, lo = 90.0, hi = -90.0; for d in [0, 0.3, 0.6, 0.9, 1.2] { let q = shape.lean(max(0.1, m.s - d * person)); a = max(a, abs(q)); lo = min(lo, q); hi = max(hi, q) }; return smooth((max(a, (hi - lo) * 1.3) - 20) / 28) }
    private func lowest(_ m: Middle) -> Double { let t = steep(m); return max(m.top - mix(1.62, 1.44, t) * person, m.s - mix(1.44, 1.26, t) * person) }
    private func highest(_ m: Middle) -> Double { m.s - mix(0.86, 0.74, steep(m)) * person }
    private func fine(_ side: Double, _ h: Hold, _ m: Middle, _ slack: Double = 0) -> Bool { h.s > lowest(m) - slack && h.s < highest(m) + slack && (h.u - m.u) * side > -0.14 * person - slack && (h.u - m.u) * side < 0.52 * person + slack }

    private mutating func place(_ f: Int, _ now: Middle, _ next: Middle, _ at: [Int], _ dice: inout Dice) -> Int {
        let side = f == 2 ? -1.0 : 1.0, other = at[5 - f], su = (now.u + next.u) / 2 + side * dice.range(0.15, 0.27) * person, ss = max(low + 0.04, min(highest(now) - 0.04, next.s - (dice.range(1.06, 1.18) - 0.14 * steep(next)) * person))
        func clear(_ u: Double) -> Bool { other < 0 || (u - holds[other].u) * side > 0.1 }
        var best = -1, near = 1e9
        for (i, h) in holds.enumerated() where !h.isVolume && h.s >= low && i != at[0] && i != at[1] && i != other && clear(h.u) && fine(side, h, next, 0.02) && fine(side, h, now, 0.12) { let d = hypot(h.u - su, h.s - ss) + (h.foot ? 0 : 0.03); if d < near { near = d; best = i } }
        if near < 0.21 { return best }
        for (du, ds) in [(0, 0), (side * 0.14, 0), (side * 0.05, -0.15), (side * 0.05, 0.14), (side * 0.26, -0.05), (-side * 0.08, -0.12)] {
            let h = make(su + du, max(low, ss + ds), foot: true, &dice); if !clear(h.u) || holds.contains(where: { !$0.isVolume && abs($0.u - h.u) < 0.12 && abs($0.s - h.s) < 0.12 }) { continue }
            holds.append(h); return holds.count - 1
        }
        return best
    }
    private mutating func beta(_ line: [Goal], _ hands: [Int], _ dice: inout Dice) -> (moves: [Move], start: [Int]) {
        let plan = shareHands(line, hands); var at = [hands[0], hands[1], -1, -1], out: [Move] = []
        let m = middle(at[0], at[1]); at[2] = place(2, m, m, at, &dice); at[3] = place(3, m, m, at, &dice); let start = at
        for step in plan {
            let now = middle(at[0], at[1]); var to = at; to[step.limb] = step.hold; let next = middle(to[0], to[1])
            for f in (at[2] < 0 ? -1 : holds[at[2]].s) <= (at[3] < 0 ? -1 : holds[at[3]].s) ? [2, 3] : [3, 2] {
                if at[f] >= 0 && fine(f == 2 ? -1 : 1, holds[at[f]], next) { continue }
                let p = place(f, now, next, at, &dice); if p < 0 || p == at[f] { continue }
                out.append(Move(limb: f, hold: p)); at[f] = p
            }
            out.append(step); at[step.limb] = step.hold
        }
        return (out, start)
    }

    /// A spray wall is covered in every hold anybody had spare. These are the ones no route happens to use; they always come out the same for the same wall.
    static func spray(_ w: PlacedWall, colors: Int) -> [(hold: Hold, color: Int, box: Int)] {
        var d = Dice(w.id &* 31 &+ 7), out: [(hold: Hold, color: Int, box: Int)] = []; let sh = w.frame.shape, W = Double(w.width), used = w.routes.flatMap(\.holds), kinds: [HoldShape] = [.jug, .edge, .crimp, .pinch, .pocket, .sloper, .edge, .foot, .crimp]
        var s = 0.62; var row = 0
        while s < sh.length - 0.18 { var u = 0.2 + (row & 1 == 0 ? 0 : 0.15)
            while u < W - 0.16 {
                let h = Hold(u: clamp(u + d.range(-0.05, 0.05), 0.16, W - 0.16), s: s + d.range(-0.05, 0.05), shape: d.pick(kinds), size: d.range(0.72, 1), rot: d.range(-0.7, 0.7), foot: false); u += 0.3
                if used.contains(where: { hypot($0.u - h.u, $0.s - h.s) < 0.12 + $0.room + h.room * 0.5 }) { continue }; out.append((h, d.int(0, colors - 1), d.int(0, 6)))
            }
            s += 0.27; row += 1 }
        return out
    }
    /// All the routes for one wall: two lines to a strip, each in its own colour.
    public static func setWall(_ def: WallDef, width: Int, volumes: [Volume] = [], setter: String, skill: Double, day: Int, palette: Int, mix want: [Double], like: [[Double]]? = nil, dice: inout Dice, id: () -> Int) -> [Route] {
        let shape = WallShape(def, width: Double(width), volumes: volumes), from = def.landing == nil ? 0 : Drop.walk, room = Double(width) - from, strips = max(1, Int((room / def.laneWidth).rounded(.down))), lane = room / Double(strips); var out: [Route] = [], color = dice.int(0, palette - 1)
        let bands: [(Double, Double)] = [(0, 2.5), (2.5, 5), (5, 8), (8, 11.5), (11.5, 16)]
        for i in 0..<strips {
            var taken: [Hold] = []; let lines = def.group == "Kids" || def.fixed || Rock.special(def) || lane < 1.4 ? 1 : 2
            for n in 0..<lines {
                let band = dice.pick(bands, weights: want), lo = def.gradeRange[0], hi = def.gradeRange[1]; var grade = clamp(dice.range(band.0, band.1), lo, hi)
                // a wall never goes up without something most people can try
                if i == strips - 1, n == lines - 1, grade > 5, lo < 4, out.allSatisfy({ $0.grade > 5 }) { grade = dice.range(max(lo, 1.5), 4.5) }
                // or the same grades as somebody had up before
                if let like, like.indices.contains(i), like[i].indices.contains(n) { grade = clamp(like[i][n], lo, hi) }
                let shift = lines == 1 ? 0 : (n == 0 ? -1 : 1) * lane * 0.17
                var s = RouteSetter(def: def, shape: shape, left: from + Double(i) * lane, right: from + Double(i + 1) * lane, grade: grade, taken: taken, shift: shift); if def.style == "board" { s.layout = Boards.layout(def, width: Double(width)).map(\.hold) }; var plan: (moves: [Move], start: [Int]) = ([], []); if Rock.special(def) { let l = Rock.line(def, shape, s.left, s.right, grade, &dice); s.holds = l.holds; plan = (l.moves, l.start) } else if def.style != "rungs" { plan = s.set(&dice) }
                color = (color + dice.int(1, 3)) % palette; if out.last?.color == color { color = (color + 1) % palette }
                out.append(Route(id: id(), name: name(&dice), lane: i, left: s.left, right: s.right, at: (s.left + s.right) / 2 + shift, grade: grade, color: color, setter: setter, day: day, quality: clamp(0.35 + skill * 0.45 + dice.range(-0.08, 0.18), 0.05, 1), holds: s.holds, moves: plan.moves, start: plan.start)); if def.style == "rungs" { Boards.ladder(&out[out.count - 1]) }; if def.roped { out[out.count - 1].rig(shape, lead: def.discipline == "lead") }; taken += s.holds
            }
        }
        // nothing is bolted up bare: what the climbing didn't use gets a foothold or two
        for v in volumes { let all = out.flatMap(\.holds); var on = all.filter { !$0.isVolume && v.height($0.u, $0.s) > 0.01 }.count
            for p in v.perches where on < 2 && !all.contains(where: { !$0.isVolume && hypot($0.u - p.u, $0.s - p.s) < 0.17 }) { guard let i = out.indices.min(by: { abs(out[$0].at - p.u) < abs(out[$1].at - p.u) }) else { break }; out[i].holds.append(Hold(u: p.u, s: p.s, shape: dice.chance(0.5) ? .edge : .foot, size: dice.range(0.9, 1.2), rot: dice.range(-0.4, 0.4), foot: true)); on += 1 } }
        return out
    }
}

public extension WallShape {
    /// How high the bolts are on a lead wall: closer together near the ground, where a fall matters most.
    var draws: [Double] { var out: [Double] = [], s = 2.1; while s < length - 0.85 { out.append(s); s += out.count < 3 ? 1.05 : mix(1.2, 1.4, s / length) }; return out }
}
extension Route {
    /// Give it a rope: which hand movement each draw gets clipped after.
    mutating func rig(_ shape: WallShape, lead: Bool) {
        topAt = shape.length - 0.3; draws = []; guard lead else { return }; let all = shape.draws; draws = all; var next = 0
        for i in moves.indices where moves[i].limb < 2 && !holds[moves[i].hold].top { if next < all.count, holds[moves[i].hold].s >= all[next] + 0.12 { moves[i].clip = next; next += 1 } }
    }
}
