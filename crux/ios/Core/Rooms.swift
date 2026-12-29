import Foundation

/// Inside walls, floors, whole rooms you can save and place again, land out the back, and taking back the last thing you built.
public enum Part: String, CaseIterable, Codable { case wall, door, window, rub
    public var cost: Double { switch self { case .wall: 90; case .door: 220; case .window: 160; case .rub: 0 } }
    public var title: String { switch self { case .wall: "Wall"; case .door: "Doorway"; case .window: "Window"; case .rub: "Rub out" } }
}
public struct Floor: Identifiable { public let id: String, name: String; public static let price = 12.0
    /// "bare" puts back whatever the building came with.
    public static let all = [Floor(id: "oak", name: "Oak boards"), Floor(id: "walnut", name: "Dark herringbone"), Floor(id: "rubber", name: "Gym rubber"), Floor(id: "carpet", name: "Carpet"), Floor(id: "tile", name: "White tiles"), Floor(id: "check", name: "Check tiles"), Floor(id: "slate", name: "Spa slate"), Floor(id: "terrazzo", name: "Terrazzo"), Floor(id: "bare", name: "Bare again")]
}
/// A room laid out on its own, back edge at z = 0.
public struct RoomPlan: Codable, Identifiable, Equatable {
    public struct Thing: Codable, Equatable { public var t: String, x: Int, z: Int, r: Int }
    public struct Climb: Codable, Equatable { public var t: String, x: Int, z: Int, r: Int, w: Int, c: String? }
    public struct Patch: Codable, Equatable { public var k: String, x0: Int, z0: Int, x1: Int, z1: Int }
    public var id: String, name: String, desc: String, w: Int, d: Int, objs: [Thing], walls: [Climb], floors: [Patch], parts: [Edge]
    /// What it would cost to put up from nothing.
    public func cost(_ g: Gym) -> Double { var c = 0.0; for o in objs { c += Content.object(o.t).cost }; for q in walls { c += g.cost(type: q.t, wall: true, width: q.w) }; for q in parts { c += q.kind.cost }; for f in floors { c += Double((f.x1 - f.x0) * (f.z1 - f.z0)) * Floor.price }; return c }
    public static func == (a: RoomPlan, b: RoomPlan) -> Bool { a.id == b.id && a.name == b.name }
}
/// Everything a room turns into once it's standing somewhere.
public struct Laid { public var objects: [PlacedObject] = [], walls: [PlacedWall] = [], parts: [Edge] = [], floors: [(at: Int, kind: String)] = [], cost = 0.0, x = 0, z = 0, w = 0, d = 0, trouble: String? }

public extension Edge {
    /// The two square metres either side.
    var sides: ((Int, Int), (Int, Int)) { ((x, z), dir == 0 ? (x, z - 1) : (x - 1, z)) }
    var solid: Bool { door != true }
    var clear: Bool { door == true || window == true }
    var kind: Part { door == true ? .door : window == true ? .window : .wall }
    static func made(_ x: Int, _ z: Int, _ dir: Int, _ k: Part) -> Edge { Edge(x: x, z: z, dir: dir, door: k == .door ? true : nil, window: k == .window ? true : nil) }
    func same(_ o: Edge) -> Bool { x == o.x && z == o.z && dir == o.dir }
    /// The edges in a straight line from one place to another, along whichever way it mostly goes.
    static func line(_ a: (x: Double, z: Double), _ b: (x: Double, z: Double), _ k: Part) -> [Edge] {
        if hypot(b.x - a.x, b.z - a.z) < 0.6 { return [near(a.x, a.z, k)] }
        if abs(b.x - a.x) >= abs(b.z - a.z) { let z = Int(a.z.rounded()), p = Int(a.x.rounded()), q = Int(b.x.rounded()); return (min(p, q)..<max(p, q)).map { made($0, z, 0, k) } }
        let x = Int(a.x.rounded()), p = Int(a.z.rounded()), q = Int(b.z.rounded()); return (min(p, q)..<max(p, q)).map { made(x, $0, 1, k) }
    }
    static func near(_ x: Double, _ z: Double, _ k: Part) -> Edge { let dx = abs(x - x.rounded()), dz = abs(z - z.rounded()); return dz <= dx ? made(Int(x.rounded(.down)), Int(z.rounded()), 0, k) : made(Int(x.rounded()), Int(z.rounded(.down)), 1, k) }
}

public extension Gym {
    /// Go into this gym's building, as it has been altered.
    func enter() { Content.enter(site, raised: raised); Content.fit(self) }
    var parts: [Edge] { ownParts ?? Content.site(site).partitions }
    typealias Plot = (i: Int, x: Int, z: Int, size: Int, cost: Double)
    /// Land next door that's for sale: where, and for how much.
    var forSale: [Plot] { onSale(with: []) }
    /// What could be bought if these plots were already yours. Land has to join on to something, and the street stays where it is, so a gym grows out of the back.
    func onSale(with picked: Set<Int>) -> [Plot] {
        let s = Content.site(site), l = Content.shared.lot, n = l.plot, W = l.w / n, first = s.lot.owned.firstIndex(of: true).map { $0 / W } ?? 0; var out: [Plot] = []
        for i in l.owned.indices where !l.owned[i] { let x = i % W, z = i / W; if z >= first || i + W >= l.owned.count { continue }; if !l.owned[i + W] && !picked.contains(i + W) { continue }; let dear: Double = 1 + 0.25 * Double(first - 1 - z); out.append((i, x * n, z * n, n, s.landCost * dear)) }
        return out
    }
    /// These plots without any that no longer join on to the rest.
    func joined(_ picked: Set<Int>) -> Set<Int> { var l = picked; while true { let ok = Set(onSale(with: l).map(\.i)), next = l.intersection(ok); if next == l { return l }; l = next } }
    /// Every plot that could be yours one day, whether or not it joins on yet.
    var everyPlot: [Plot] { onSale(with: joined(Set(Content.shared.lot.owned.indices))) }
    /// Why something can't stand among these, without asking whether people could still get about.
    internal func clash(x: Int, z: Int, x1: Int, z1: Int, except: Int? = nil) -> String? {
        for j in z..<z1 { for i in x..<x1 where !Gym.owns(i, j) { return "That’s outside the building" } }
        for r in rects(except: except) where Double(x) < r.x1 - 0.01 && Double(x1) > r.x0 + 0.01 && Double(z) < r.z1 - 0.01 && Double(z1) > r.z0 + 0.01 { return "Something is in the way" }
        for e in Content.shared.partitions { if e.dir == 0 ? (e.x >= x && e.x < x1 && e.z > z && e.z < z1) : (e.z >= z && e.z < z1 && e.x > x && e.x < x1) { return "There’s a wall in the way" } }
        for s in Gym.stage where hypot(max(Double(x) - s.x, 0, s.x - Double(x1)), max(Double(z) - s.z, 0, s.z - Double(z1))) < s.r { return "The stage is there tonight" }
        let door = Gym.door.inside; if Double(x) < door.x + 1 && Double(x1) > door.x - 1 && Double(z1) > door.z - 0.5 { return "Keep the front door clear" }
        for e in Content.shared.partitions where e.door == true { let cx = Double(e.x) + (e.dir == 0 ? 0.5 : 0), cz = Double(e.z) + (e.dir == 1 ? 0.5 : 0); if Double(x) < cx + 0.7 && Double(x1) > cx - 0.7 && Double(z) < cz + 0.7 && Double(z1) > cz - 0.7 { return "That would block a doorway" } }
        return nil
    }
    /// Anything nobody could walk to. New things have numbers below nought.
    internal func stranded() -> String? {
        let door = Gym.door.inside, nav = Nav(Content.shared.lot.w, Content.shared.lot.h); layOut(nav); let got = nav.reach(door.x, door.z)
        func ok(_ x: Double, _ z: Double) -> Bool { guard let i = nav.at(x, z) else { return false }; return [0, -1, 1, -nav.w, nav.w].contains { k in let q = i + k; return q >= 0 && q < got.count && got[q] } }
        /// Low, deep seats are flopped on to from a step away.
        func flop(_ x: Double, _ z: Double) -> Bool { [(-1.0, 0.0), (1, 0), (0, -1), (0, 1)].contains { nav.at(x + $0.0, z + $0.1).map { got[$0] } ?? false } }
        for o in objects { for i in o.def.spots.indices { let p = o.spot(i); if !ok(p.x, p.z) && !(o.type == "beanbags" && flop(p.x, p.z)) && !(o.def.spots[i].kind == "sit" && o.def.spots.count > 1 && o.def.spots.indices.contains { ok(o.spot($0).x, o.spot($0).z) }) { return o.id < 0 ? "Nobody could get to it" : "Nobody could get to the \(o.def.name.lowercased())" } } }
        for q in walls { let f = q.frame; for u in [0.6, Double(q.width) / 2, Double(q.width) - 0.6] { let p = f.stand(u, 1.1); if q.def.landing != nil { let e = f.exit(u); if !ok(e.x, e.z) { return q.id < 0 ? "People need floor in front to climb out on to" : "Nobody could climb out of the \(q.def.name.lowercased())" } }; if !ok(p.x, p.z) { return q.id < 0 ? "Nobody could get to it" : "Nobody could get to the \(q.def.name.lowercased())" } } }
        return nil
    }
    /// Why an inside wall can't go along these edges.
    func objection(_ l: [Edge]) -> String? {
        let e0 = Content.shared.lot.entrance
        for e in l { let (a, b) = e.sides; if !Gym.owns(a.0, a.1) || !Gym.owns(b.0, b.1) { return "Inside walls go inside the building" }
            if abs(Double(e.x) + (e.dir == 0 ? 0.5 : 0) - Double(e0.x + 1)) < 1.6, Double(e.z) + (e.dir == 1 ? 0.5 : 0) > Double(e0.z) - 1.8 { return "Keep the front door clear" }
            for r in rects(except: nil) { let x = Double(e.x), z = Double(e.z); if e.dir == 0 ? (x + 1 > r.x0 + 0.01 && x < r.x1 - 0.01 && z > r.z0 + 0.01 && z < r.z1 - 0.01) : (z + 1 > r.z0 + 0.01 && z < r.z1 - 0.01 && x > r.x0 + 0.01 && x < r.x1 - 0.01) { return "Something is in the way" } }
            for s in Gym.stage where hypot(Double(e.x) + 0.5 - s.x, Double(e.z) + 0.5 - s.z) < s.r + 0.5 { return "The stage is there tonight" } }
        let was = Content.shared.partitions; defer { Content.shared.partitions = was }; Content.shared.partitions = Gym.joined(was, l); return stranded()
    }
    internal static func joined(_ a: [Edge], _ b: [Edge]) -> [Edge] { a.filter { q in !b.contains { $0.same(q) } } + b }

    /// A room, turned `rot` quarter turns, with its middle as near as it can be to a place.
    func lay(_ b: RoomPlan, x px: Double, z pz: Double, rot: Int) -> Laid {
        var first: Laid?; var near: [(Int, Int)] = []; for j in -3...3 { for i in -3...3 { near.append((i, j)) } }; near.sort { $0.0 * $0.0 + $0.1 * $0.1 < $1.0 * $1.0 + $1.1 * $1.1 }
        for (i, j) in near { var l = put(b, px + Double(i), pz + Double(j), rot); if l.trouble == nil { l.trouble = sealed(l) }; if l.trouble == nil { return l }; if first == nil { first = l }; if l.trouble?.hasPrefix("Needs") == true { break } }
        return first!
    }
    private func put(_ b: RoomPlan, _ px: Double, _ pz: Double, _ rot: Int) -> Laid {
        let turned = rot & 1 == 1, W = turned ? b.d : b.w, D = turned ? b.w : b.d; var o = Laid(); o.x = Int((px - Double(W) / 2).rounded()); o.z = Int((pz - Double(D) / 2).rounded()); o.w = W; o.d = D
        // slide it inside if it's hanging over an edge
        func inside(_ x: Int, _ z: Int) -> Bool { Gym.owns(x, z) && Gym.owns(x + W - 1, z) && Gym.owns(x, z + D - 1) && Gym.owns(x + W - 1, z + D - 1) }
        if !inside(o.x, o.z) { var best = 99, at = (o.x, o.z); for j in -4...4 { for i in -4...4 where abs(i) + abs(j) < best && inside(o.x + i, o.z + j) { best = abs(i) + abs(j); at = (o.x + i, o.z + j) } }; (o.x, o.z) = at }
        let p = Placement(x: Double(o.x), z: Double(o.z), rot: rot, w: Double(b.w), d: Double(b.d))
        func spot(_ x: Int, _ z: Int, _ r: Int, _ w: Double, _ d: Double) -> (Int, Int, Int) { let own = Placement(x: 0, z: 0, rot: r, w: w, d: d).size, c = p.world(Double(x) + own.w / 2, Double(z) + own.d / 2), k = (rot + r) & 3, s = Placement(x: 0, z: 0, rot: k, w: w, d: d).size; return (Int((c.x - s.w / 2).rounded()), Int((c.z - s.d / 2).rounded()), k) }
        var g = self, n = -1; func bad(_ s: String) { if o.trouble == nil { o.trouble = s } }
        for q in b.parts { let a = p.world(Double(q.x), Double(q.z)), e = p.world(Double(q.x) + (q.dir == 0 ? 1 : 0), Double(q.z) + (q.dir == 1 ? 1 : 0)), dir = abs(a.z - e.z) < 0.01 ? 0 : 1, E = Edge.made(Int(min(a.x, e.x).rounded()), Int(min(a.z, e.z).rounded()), dir, q.kind), (s, t) = E.sides
            // no point in putting one where the outer wall already is
            if !Gym.owns(s.0, s.1) || !Gym.owns(t.0, t.1) || Content.shared.partitions.contains(where: { $0.same(E) }) { continue }; o.parts.append(E); o.cost += q.kind.cost }
        for w in b.walls { if let s = g.steps(to: w.t, wall: true).first { bad(s) }; let def = Content.wall(w.t), f = WallFrame(def, x: 0, z: 0, rot: 0, width: w.w), (x, z, r) = spot(w.x, w.z, w.r, Double(w.w), f.depth), s = Placement(x: 0, z: 0, rot: r, w: Double(w.w), d: f.depth).size; if f.shape.height > Content.shared.arch.height { bad("The roof is too low") }; if Annex.beamed(z, z + Int(s.d), f.shape.height) { bad("The steel over the opening is in the way") }; if let t = g.clash(x: x, z: z, x1: x + Int(s.w), z1: z + Int(s.d)) { bad(t) }
            let q = PlacedWall(id: n, type: w.t, x: x, z: z, rot: r, width: w.w, color: w.c ?? "#c8a57a", bought: day); n -= 1; g.walls.append(q); o.walls.append(q); o.cost += g.cost(type: w.t, wall: true, width: w.w) }
        for t in b.objs { if let s = g.steps(to: t.t, wall: false).first { bad(s) }; let def = Content.object(t.t), (x, z, r) = spot(t.x, t.z, t.r, Double(def.w), Double(def.d)), s = Placement(x: 0, z: 0, rot: r, w: Double(def.w), d: Double(def.d)).size; if let e = g.clash(x: x, z: z, x1: x + Int(s.w), z1: z + Int(s.d)) { bad(e) }
            let q = PlacedObject(id: n, type: t.t, x: x, z: z, rot: r, bought: day, stock: def.sells?.slots); n -= 1; g.objects.append(q); o.objects.append(q); o.cost += def.cost }
        for q in b.floors { for j in q.z0..<q.z1 { for i in q.x0..<q.x1 { let c = p.world(Double(i) + 0.5, Double(j) + 0.5), x = Int(c.x.rounded(.down)), z = Int(c.z.rounded(.down)), k = z * Content.shared.lot.w + x; if Gym.owns(x, z), floors[k] != q.k { o.floors.append((k, q.k)); o.cost += Floor.price } } } }
        return o
    }
    /// Whether everybody could still get everywhere with it there.
    private func sealed(_ l: Laid) -> String? {
        var g = self; g.walls += l.walls; g.objects += l.objects; let was = Content.shared.partitions; defer { Content.shared.partitions = was }; for r in l.parts { for q in rects(except: nil) where r.dir == 0 ? (Double(r.x) + 1 > q.x0 + 0.01 && Double(r.x) < q.x1 - 0.01 && Double(r.z) > q.z0 + 0.01 && Double(r.z) < q.z1 - 0.01) : (Double(r.z) + 1 > q.z0 + 0.01 && Double(r.z) < q.z1 - 0.01 && Double(r.x) > q.x0 + 0.01 && Double(r.x) < q.x1 - 0.01) { return "Something is in the way" } }
        Content.shared.partitions = Gym.joined(was, l.parts); return g.stranded()
    }
    /// Turn part of this gym into a room to use again. The back is whichever side is nearest an outside wall.
    func copy(x0: Int, z0: Int, x1: Int, z1: Int, name: String, id: String) -> RoomPlan? {
        let W = x1 - x0, D = z1 - z0; var b = RoomPlan(id: id, name: name, desc: "", w: W, d: D, objs: [], walls: [], floors: [], parts: []); func inside(_ x: Int, _ z: Int, _ s: (w: Double, d: Double)) -> Bool { x >= x0 && z >= z0 && x + Int(s.w) <= x1 && z + Int(s.d) <= z1 }
        for o in objects where inside(o.x, o.z, o.place.size) && !Content.shared.prizes.contains(where: { $0.object == o.type }) { b.objs.append(.init(t: o.type, x: o.x - x0, z: o.z - z0, r: o.rot)) }
        for w in walls { let s = Placement(x: 0, z: 0, rot: w.rot, w: Double(w.width), d: w.frame.depth).size; if inside(w.x, w.z, s) { b.walls.append(.init(t: w.type, x: w.x - x0, z: w.z - z0, r: w.rot, w: w.width, c: w.color)) } }
        let lot = Content.shared.lot.w; for z in z0..<z1 { var x = x0; while x < x1 { let k = floors[z * lot + x]; var e = x + 1; while e < x1, floors[z * lot + e] == k { e += 1 }; if let k { b.floors.append(.init(k: k, x0: x - x0, z0: z - z0, x1: e - x0, z1: z + 1 - z0)) }; x = e } }
        for p in Content.shared.partitions where p.x >= x0 && p.z >= z0 && p.x <= x1 && p.z <= z1 && (p.dir == 0 ? p.x < x1 : p.z < z1) { b.parts.append(Edge(x: p.x - x0, z: p.z - z0, dir: p.dir, door: p.door, window: p.window)) }
        let n = b.objs.count, m = b.walls.count; if n + m == 0 { return nil }
        b.desc = [m > 0 ? "\(m) wall\(m == 1 ? "" : "s")" : nil, n > 0 ? "\(n) thing\(n == 1 ? "" : "s")" : nil].compactMap { $0 }.joined(separator: ", "); return b
    }
}

/// Something that can be taken back: what it was, whether it still can be, and how.
struct Undone { let label: String, clear: () -> String?, back: () -> Void }

public extension Sim {
    var canUndo: String? { past.last?.label }
    internal func remember(_ label: String, _ cost: Double, clear: @escaping () -> String? = { nil }, back: @escaping () -> Void) {
        past.append(Undone(label: label, clear: clear) { [unowned self] in back(); if !gym.unlimited || cost < 0 { gym.money += cost }; if cost > 0 { gym.today.spent["Building", default: 0] = max(0, (gym.today.spent["Building"] ?? 0) - cost) } else if cost < 0 { gym.today.income["Sold", default: 0] = max(0, (gym.today.income["Sold"] ?? 0) + cost) }; relay() }); if past.count > 40 { past.removeFirst() }
    }
    /// Take back the last thing built, moved or sold. Says why not if it can't.
    func undo() -> String? {
        guard let s = past.popLast() else { return "Nothing to undo" }; if let no = s.clear() { return "Can’t undo that now. \(no)." }; s.back(); return nil
    }
    internal func forget(_ ids: [Int]) { for i in ids { shoo(i) }; let l = Set(ids); gym.objects.removeAll { l.contains($0.id) }; gym.walls.removeAll { l.contains($0.id) }; gym.jobs.removeAll { l.contains($0) } }
    private func refit(_ p: [Edge]) { gym.ownParts = p; Content.fit(gym); changed.insert("parts") }

    /// Draw inside walls, or rub them out. Says why not if they can't go there.
    func draw(_ l: [Edge], _ k: Part) -> String? {
        let was = Content.shared.partitions, lot = Content.shared.lot
        if k == .rub { let gone = was.filter { q in l.contains { $0.same(q) } }; if gone.isEmpty { return "There’s no inside wall there" }; refit(was.filter { q in !gone.contains { $0.same(q) } }); relay(); remember("Rubbed out \(gone.count) m of wall", 0, clear: { [unowned self] in gym.objection(gone) ?? shut(in: gone) }) { [unowned self] in refit(Gym.joined(Content.shared.partitions, gone)) }; return nil }
        let new = l.filter { e in !was.contains { $0.same(e) && $0.kind == k } }, cost = Double(new.count) * k.cost; if new.isEmpty { return "There’s already one there" }; if !can(cost) { return "You can’t afford that yet" }
        if let no = gym.objection(new) ?? shut(in: new) { return no }; _ = lot; spend("Building", cost); refit(Gym.joined(was, new)); relay()
        remember(k == .wall ? "\(new.count) m of inside wall" : k.title, cost, back: { [unowned self] in let old = was.filter { q in new.contains { $0.same(q) } }; refit(Content.shared.partitions.filter { q in !new.contains { $0.same(q) } } + old) }); return nil
    }
    /// Whether walls along here would shut somebody in.
    private func shut(in l: [Edge]) -> String? {
        let was = Content.shared.partitions; defer { Content.shared.partitions = was }; Content.shared.partitions = Gym.joined(was, l); let n = Nav(Content.shared.lot.w, Content.shared.lot.h), d = Gym.door.inside; gym.layOut(n); let got = n.reach(d.x, d.z)
        return agents.contains { a in a.climb == nil && !a.hidden && within(a.x, a.z) && a.hold == nil && nav.open(a.x, a.z) && !(n.nearest(a.x, a.z).map { got[$0] } ?? true) } ? "Somebody would be shut in" : nil
    }
    /// Lay a floor over some square metres.
    func lay(_ kind: String, x0: Int, z0: Int, x1: Int, z1: Int) -> String? {
        let w = Content.shared.lot.w; var new: [Int] = []; for z in min(z0, z1)...max(z0, z1) { for x in min(x0, x1)...max(x0, x1) where Gym.owns(x, z) { let i = z * w + x; if (gym.floors[i] ?? "bare") != kind { new.append(i) } } }
        if new.isEmpty { return "It’s like that already" }; let cost = kind == "bare" ? 0 : Double(new.count) * Floor.price; if !can(cost) { return "You can’t afford that yet" }; let was = gym.floors; spend("Building", cost); for i in new { gym.floors[i] = kind == "bare" ? nil : kind }; changed.insert("parts")
        remember("\(new.count) square metres of floor", cost) { [unowned self] in for i in new { gym.floors[i] = was[i] }; changed.insert("parts") }; return nil
    }
    /// Put up a whole room.
    func place(_ l: Laid, name: String) -> String? {
        if let t = l.trouble { return t }; if !can(l.cost) { return "You can’t afford it yet" }; spend("Building", l.cost); var ids: [Int] = []; let parts = l.parts, was = gym.floors
        for var w in l.walls { w.id = gym.id(); ids.append(w.id); gym.walls.append(w); gym.jobs.append(w.id) }; for var o in l.objects { o.id = gym.id(); ids.append(o.id); gym.objects.append(o) }; if !parts.isEmpty { refit(Gym.joined(Content.shared.partitions, parts)) }; for f in l.floors { gym.floors[f.at] = f.kind }; changed.insert("parts"); relay()
        remember(name, l.cost, clear: { [unowned self] in ids.contains(where: onShow) ? "There’s a show on in front of it" : nil }) { [unowned self] in forget(ids); refit(Content.shared.partitions.filter { q in !parts.contains { $0.same(q) } }); for f in l.floors { gym.floors[f.at] = was[f.at] }; changed.insert("parts") }; return nil
    }
    /// Build out on to some land behind the gym, as many plots at once as you like. The view has to be put together again afterwards.
    @discardableResult func extend(_ i: Int) -> Bool { extend([i]) }
    @discardableResult func extend(_ l: Set<Int>) -> Bool {
        if l.isEmpty || gym.joined(l) != l { return false }; let p = gym.onSale(with: l).filter { l.contains($0.i) }, cost: Double = p.reduce(0) { $0 + $1.cost }; guard can(cost) else { return false }
        spend("Building", cost); gym.land += p.map(\.i).sorted(by: >); Content.fit(gym); past = []; relay(); changed.insert("roof"); let more = p.reduce(0) { $0 + $1.size * $1.size }
        tell(.good, "Room to grow", "Another \(more) square metres out the back. The rent goes up a little to match."); return true
    }
}

/// How inside walls and floors are put together, from pieces a metre long.
public enum RoomWork {
    /// Where its middle goes. `along`: lying along x, or else along z.
    public struct Piece { public let item: String, x: Double, z: Double, along: Bool }
    public static func pieces(_ l: [Edge]) -> [Piece] {
        var out = l.map { Piece(item: "part~" + $0.kind.rawValue, x: Double($0.x) + ($0.dir == 0 ? 0.5 : 0), z: Double($0.z) + ($0.dir == 1 ? 0.5 : 0), along: $0.dir == 0) }, ends: [Int: [Edge]] = [:]; for e in l { ends[e.z * 1000 + e.x, default: []].append(e); ends[(e.z + e.dir) * 1000 + e.x + 1 - e.dir, default: []].append(e) }
        // a post wherever walls end, meet or turn
        for (k, v) in ends.sorted(by: { $0.key < $1.key }) where v.count != 2 || v[0].dir != v[1].dir { let x = k % 1000, z = k / 1000; out.append(Piece(item: "part~post", x: Double(x), z: Double(z), along: true)) }
        // and a frame at each end of a doorway, however wide
        for (k, v) in ends.sorted(by: { $0.key < $1.key }) { let d = v.filter { $0.kind == .door }; for e in d where !d.contains(where: { $0 != e && $0.dir == e.dir }) { let x = Double(k % 1000), z = Double(k / 1000), m = Double(e.dir == 0 ? e.x : e.z) + 0.5, off = (m > (e.dir == 0 ? x : z) ? 1 : -1) * (v.count != 2 || v[0].dir != v[1].dir ? 0.1 : 0.03); out.append(Piece(item: "part~jamb", x: x + (e.dir == 0 ? off : 0), z: z + (e.dir == 1 ? off : 0), along: e.dir == 0)) } }
        return out
    }
    /// Each kind of floor as one sheet, a hair above the building's own, with a metal strip where it stops. In the phone's space.
    public static func floors(_ g: Gym) -> (sheets: [String: Shape], trim: Shape) {
        var out: [String: Shape] = [:], trim = Shape(); let w = Content.shared.lot.w
        func quad(_ s: inout Shape, _ x0: Double, _ z0: Double, _ x1: Double, _ z1: Double, _ y: Double) { let k = UInt32(s.p.count); for (x, z) in [(x0, z0), (x1, z0), (x1, z1), (x0, z1)] { s.p.append(F3(Float(x), Float(y), Float(-z))); s.n.append(F3(0, 1, 0)); s.c.append(F3(1, 1, 1)); s.t += [Float(x / 2), Float(z / 2)] }; s.i += [k, k + 1, k + 2, k, k + 2, k + 3] }
        for (i, k) in g.floors.sorted(by: { $0.key < $1.key }) { let x = i % w, z = i / w; guard Gym.owns(x, z) else { continue }; let X = Double(x), Z = Double(z); quad(&out[k, default: Shape()], X, Z, X + 1, Z + 1, 0.016)
            func other(_ a: Int, _ b: Int) -> Bool { Gym.owns(a, b) && g.floors[b * w + a] != k }; let t = 0.016
            if other(x - 1, z) { quad(&trim, X - t, Z, X + t, Z + 1, 0.019) }; if other(x + 1, z), g.floors[i + 1] == nil { quad(&trim, X + 1 - t, Z, X + 1 + t, Z + 1, 0.019) }; if other(x, z - 1) { quad(&trim, X, Z - t, X + 1, Z + t, 0.019) }; if other(x, z + 1), g.floors[i + w] == nil { quad(&trim, X, Z + 1 - t, X + 1, Z + 1 + t, 0.019) } }
        return (out, trim)
    }
}
