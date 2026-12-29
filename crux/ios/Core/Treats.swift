import Foundation

/// Which parts of the bigger things you can't walk through, in their own metres. Everything else inside their outline is floor.
extension ObjectDef {
    var blocks: [(x0: Double, z0: Double, x1: Double, z1: Double)]? {
        switch id {
        case "slide": [(0, 0, 5, 2)]
        case "taproom", "washer": [(0, 0, Double(w), Double(d))]
        case "recovery": [(0, 0, 2, 1.5)]
        case "cowork": [(0, 0.5, 3, 1.5)]
        case "sauna": [(0, 0, 3, 1), (0, 1, 1, 2), (2, 1, 3, 2)]
        case "spa_change": [(0, 0, 2, 1)]
        case "cold_plunge": [(0, 0, 2, 1.5)]
        case "spa_lounger": [(0.5, 0, 2.5, 2)]
        default: nil }
    }
}

/// The shape of the slide, so people go down it and not through it. The same numbers as blender/extras.py.
enum Chute {
    static let from = 1.15, to = 4.75, top = 2.02, end = 0.3, ladder = 0.575
    /// How high it is this far along, from the ladder end.
    static func height(_ g: Double) -> Double { end + (top - end) * (1 - smoother(clamp((g - from) / (to - from - 0.75), 0, 1))) }
    private static func smoother(_ t: Double) -> Double { t * t * (3 - 2 * t) }
}

/// Things golden carabiners buy. There's only ever one of each.
public struct Prize: Codable, Identifiable { public var id: String, cost: Int, object: String }
public extension Gym {
    func why(_ p: Prize) -> String? { unlocks.contains(p.id) ? "Yours" : biners < p.cost ? "\(p.cost - biners) more to go" : nil }
}

extension Sim {
    public func give(_ n: Int) { gym.biners += n; changed.insert("biner") }
    public func claim(_ p: Prize) -> Bool {
        guard gym.why(p) == nil else { return false }; gym.biners -= p.cost; gym.unlocks.append(p.id); let o = Content.object(p.object)
        tell(.goal, "\(o.name) is yours", "It’s in Build, under Decor, and it costs nothing to put out."); return true
    }

    /// Up steps or a ladder in a straight line, through places in an object's own metres.
    func way(_ o: PlacedObject, _ x: Double, _ y: Double, _ z: Double) -> (Double, Double, Double) { let q = o.place.world(x, z); return (q.x, y, q.z) }

    // ---------------------------------------------------------------- the stand
    /// Up over the benches to a seat in one of the back rows, and down again afterwards.
    func perch(_ a: Agent, _ o: PlacedObject, _ i: Int, clip: String, secs: Double, task: String, then: @escaping (Sim, Agent) -> Void) {
        let key = "\(o.id)/\(i)", d = o.def.spots[i], s = o.spot(i), rows = Int(((d.y ?? 0) / 0.45).rounded()), gap = d.x > 3 ? d.x - 0.5 : d.x + 0.5, facing = s.yaw, back = facing + .pi
        free(a); taken[key] = a.id; a.hold = key; a.task = task; var up = [way(o, gap, 0, 3.35)]
        for r in 0..<rows { up.append(way(o, gap, 0.5 + 0.45 * Double(r), 2.62 - 0.9 * Double(r))); up.append(way(o, gap, 0.45 * Double(r + 1), 2.16 - 0.9 * Double(r))) }
        a.todo = [.walk(up[0].0, up[0].2, 0.15), .slip(up[0].0, up[0].2, back, 0.3)]; for k in 1..<up.count { a.todo.append(.glide(up[k - 1], up[k], back, 0.62, "stroll", 0)) }
        let seat = way(o, d.x, d.y ?? 0, d.z), last = up[up.count - 1]
        a.todo += [.run { _, a in a.seat = d.h ?? 0.45 }, .glide(last, seat, facing, 0.7, "idle0", 0), .pose(clip, secs), .run { s, a in then(s, a) }, .glide(seat, last, facing, 0.6, "idle0", 0)]
        for k in stride(from: up.count - 1, to: 0, by: -1) { a.todo.append(.glide(up[k], up[k - 1], facing, 0.62, "stroll", 0)) }
        a.todo.append(.run { s, a in a.lift = nil; s.free(a) })
    }

    // ---------------------------------------------------------------- the slide
    /// Up the ladder, one breath at the top, and down with both arms in the air. Children go straight round again.
    func slide(_ a: Agent, _ p: Person, _ o: PlacedObject) {
        let key = "\(o.id)/0", kid = p.age < 14, s = o.spot(0), side = s.yaw + .pi / 2; free(a); taken[key] = a.id; a.hold = key; a.task = "On the slide"; a.todo = []
        let foot = way(o, Chute.ladder, 0.02, 1.98), head = way(o, Chute.ladder, Chute.top - 0.55, 1.98), deck = way(o, Chute.ladder, Chute.top, 1), lip = way(o, Chute.from, Chute.top, 1), off = way(o, Chute.to + 0.6, 0, 1)
        let along = way(o, 1, 0, 0), zero = way(o, 0, 0, 0), down = atan2(along.0 - zero.0, along.2 - zero.2); _ = side
        for _ in 0..<(kid ? 2 : 1) {
            a.todo += [.walk(s.x, s.z, 0.12), .slip(s.x, s.z, s.yaw, 0.35), .glide((s.x, 0.02, s.z), foot, s.yaw, 0.3, "ladder", 0), .glide(foot, head, s.yaw, kid ? 2.2 : 2.6, "ladder", 0), .glide(head, deck, s.yaw, 0.8, "stroll", 0), .glide(deck, lip, down, 0.75, "slide0", 0), .run { s, a in s.sound("whoosh", a) }]
            var was = lip; let n = 12; for k in 1...n { let g = mix(Chute.from, Chute.to, Double(k) / Double(n)), q = way(o, g, Chute.height(g), 1); a.todo.append(.glide(was, q, down, 1.7 / Double(n) * mix(1.5, 0.72, Double(min(k, 7)) / 7), "slide0", 0)); was = q }
            a.todo += [.glide(was, off, down, 0.5, "idle0", 0), .run { _, a in a.lift = nil }]
        }
        a.todo.append(.run { s, a in s.free(a); a.happy += kid ? 0.09 : 0.05; if s.dice.chance(0.6) { s.note(a, kid ? "There is a SLIDE." : s.dice.pick(["I am a grown adult and I have been down the slide.", "Every gym should have a slide.", "Going to tell them it was for the kids."])) }; if s.dice.chance(0.4) { a.todo.insert(.pose("cheer0", 1.8), at: 0) } })
    }

    // ---------------------------------------------------------------- everything else that's just nice to have
    /// How much somebody fancies one of the newer things right now.
    func fancy(_ a: Agent, _ p: Person, _ o: PlacedObject) -> Double {
        let kid = p.age < 14; switch o.type {
        case "slide": return kid ? 2.4 : p.age < 45 ? 0.3 : 0.12
        case "softplay": return p.age < 11 ? 2.2 : 0
        case "taproom": return p.age >= 18 && gym.minute > 720 && a.turns > 1 && p.spend > 0.3 ? 0.55 + p.spend * 0.3 : 0
        case "cowork": return p.age > 19 && p.age < 60 ? (gym.minute < 1020 ? 0.5 : 0.12) : 0
        case "recovery": return p.age > 17 && a.turns > 1 ? (p.pass == .member ? 0.9 : 0.5) : 0
        case "trophy": return 0.16
        case "spa_change": return p.age > 17 && p.age < 75 && !p.friend && a.turns > 1 && p.spend > 0.25 && !Sim.bathing.allSatisfy({ gym.providing($0).isEmpty }) ? 0.5 : 0
        default: return 0 }
    }
    func treat(_ a: Agent, _ p: Person, _ o: PlacedObject) -> Bool {
        let i = o.def.spots.indices.first { taken["\(o.id)/\($0)"] == nil } ?? 0
        switch o.type {
        case "slide": slide(a, p, o)
        case "softplay": use(a, o, i, clip: dice.chance(0.5) ? "cheer0" : "mime0", secs: dice.range(10, 18), task: "Playing in the ball pit") { s, a in a.happy += 0.05; if s.dice.chance(0.4) { s.note(a, "I am never getting out of the ball pit.") } }
        case "taproom": use(a, o, i, clip: "fill0", secs: dice.range(4, 6), task: "Pouring a pint") { s, a in
            s.earn("Taproom", 6, at: a); a.thirst = max(0, a.thirst - 0.4); a.happy += 0.03; if s.dice.chance(0.5) { s.note(a, s.dice.pick(["Climb first, pint second. Those are the rules.", "I poured that myself. It’s mostly foam.", "My forearms can only just lift the glass."])) }
            if let (t, j) = s.spot("seat", near: a, kind: "sit") { s.use(a, t, j, clip: "drink0", secs: 14, task: "Having a pint") { _, a in a.energy = min(1, a.energy + 0.05) } } }
        case "cowork": use(a, o, i, clip: "sit10", secs: dice.range(30, 60), task: "Getting some work done") { s, a in a.happy += 0.025; a.energy = min(1, a.energy + 0.12); if s.dice.chance(0.5) { s.note(a, s.dice.pick(["In a meeting. Allegedly.", "Best office I’ve ever had.", "The wifi password is very good."])) } }
        case "recovery": use(a, o, i, clip: "recover0", secs: dice.range(16, 26), task: "In the recovery chair") { s, a in a.happy += 0.035; a.energy = min(1, a.energy + 0.25); if s.dice.chance(0.5) { s.note(a, s.dice.pick(["My legs have been hugged by a machine.", "I can feel my forearms again."])) } }
        case "spa_change": spa(a, p)
        case "trophy": use(a, o, i, clip: "browse0", secs: 6, task: "Admiring the trophies") { _, a in a.happy += 0.008 }
        default: return false }
        return true
    }
    // ---------------------------------------------------------------- the spa
    static let bathing = ["sauna", "plunge", "lounge"]
    /// Into a cubicle, out again in swimming things, hot, then cold, then flat out. Whatever happens, dressed again before anything else.
    private func spa(_ a: Agent, _ p: Person) {
        var l: [String] = []; for _ in 0..<(dice.chance(0.3) ? 2 : 1) { l.append("sauna"); if dice.chance(0.7) { l.append("plunge") } }; if dice.chance(0.65) || gym.providing("sauna").isEmpty { l.append("lounge") }
        kitChange(a, swim: true, tries: 6, then: l)
    }
    /// The next part of a spa visit, or back to the cubicle when it's over. Says whether there was anything to do.
    func soak(_ a: Agent) -> Bool {
        guard a.swim else { return false }
        while a.left > -110, gym.minute < Sim.shut - 25, let what = a.soaks.first { a.soaks.removeFirst(); guard let (o, i) = spot(what, near: a) else { continue }; if what == "plunge" { plunge(a, o, i); return true }
            let hot = what == "sauna"; use(a, o, i, clip: hot ? "sit0" : "recover0", secs: dice.range(12, 20), task: hot ? "In the sauna" : "Lying down, being warm") { s, a in
                a.happy += hot ? 0.035 : 0.03; a.energy = min(1, a.energy + 0.08); if s.dice.chance(0.45) { s.note(a, hot ? s.dice.pick(["The sauna is the best bit.", "I am a loaf of bread."]) : s.dice.pick(["I may live here now.", "I came to climb. I have mostly laid down.", "Cucumber water. Look at me."])) } }
            return true }
        a.soaks = []; kitChange(a, swim: false, tries: 12, then: []); return true
    }
    /// Swap clothes behind a drawn curtain. Nobody is ever shown part-way.
    private func kitChange(_ a: Agent, swim: Bool, tries: Int, then soaks: [String]) {
        guard let (o, i) = spot("spachange", near: a) else {
            if gym.providing("spachange").isEmpty || tries == 0 { a.swim = false; a.soaks = []; a.todo = [.pose("idle1", 1)]; return }
            a.task = "Waiting for a cubicle"; a.todo = [.pose("idle\(a.id % 4)", 3), .run { s, a in s.kitChange(a, swim: swim, tries: tries - 1, then: soaks) }]; return
        }
        let key = "\(o.id)/\(i)", s = o.spot(i), d = o.def.spots[i], out = way(o, d.x, 0, 2.3); free(a); taken[key] = a.id; a.hold = key; a.task = swim ? "Getting changed for the spa" : "Getting dressed"
        a.todo = [.walk(out.0, out.2, 0.15), .slip(s.x, s.z, s.yaw + .pi, 0.7), .slip(s.x, s.z, s.yaw, 0.3), .run { s, _ in s.drawn.insert(key) }, .pose("idle0", 1), .run { _, a in a.hidden = true }, .pose("idle0", dice.range(4, 7)),
                  .run { _, a in a.swim = swim; a.soaks = soaks; a.hidden = false }, .pose("idle0", 0.4), .run { s, a in s.drawn.remove(key); if swim, let p = s.person(a.person) { if p.pass != .member || s.dice.chance(0.5) { s.earn("Spa", 9, at: a) } } }, .pose("idle0", 0.7), .slip(out.0, out.2, s.yaw, 0.7), .run { s, a in s.free(a) }]
    }
    /// Up the steps, over the rim, and in to the neck.
    private func plunge(_ a: Agent, _ o: PlacedObject, _ i: Int) {
        let key = "\(o.id)/\(i)", s = o.spot(i), h = o.def.spots[i].h ?? 0.2, back = s.yaw + .pi; free(a); taken[key] = a.id; a.hold = key; a.task = "In the cold plunge"
        let foot = way(o, 1, 0, 2.35), one = way(o, 1, 0.2, 1.96), two = way(o, 1, 0.4, 1.72), rim = way(o, 1, 0.62, 1.4), seat = way(o, 1, 0, 1)
        a.todo = [.walk(foot.0, foot.2, 0.12), .slip(foot.0, foot.2, back, 0.3), .glide(foot, one, back, 0.6, "stroll", 0), .glide(one, two, back, 0.5, "stroll", 0), .glide(two, rim, back, 0.7, "idle0", 0), .run { s, a in a.seat = h; s.sound("splash", a) }, .glide(rim, seat, s.yaw, 0.8, "plunge0", 0), .pose("plunge0", dice.range(9, 14)),
                  .run { s, a in a.happy += 0.045; if s.dice.chance(0.6) { s.note(a, s.dice.pick(["I can see through time.", "Two minutes in the plunge. I have become a new, colder person.", "Why do I pay to do this?"])) } }, .glide(seat, rim, s.yaw, 0.9, "idle0", 0), .glide(rim, two, s.yaw, 0.6, "stroll", 0), .glide(two, one, s.yaw, 0.5, "stroll", 0), .glide(one, foot, s.yaw, 0.6, "stroll", 0), .run { s, a in a.lift = nil; s.free(a) }]
    }
    /// Something to finish on, or to put tired legs right.
    func unwind(_ a: Agent, _ p: Person, _ l: [String: Double]) -> Bool {
        guard gym.minute < Sim.shut - 50, !a.leaving, !a.lesson else { return false }
        for (t, c) in l.sorted(by: { $0.key < $1.key }) where a.tried[t] == nil { for o in gym.objects where o.type == t && !o.broken && o.def.spots.indices.contains(where: { taken["\(o.id)/\($0)"] == nil }) { a.tried[t] = 1; if fancy(a, p, o) > 0, dice.chance(c) { return treat(a, p, o) } } }; return false
    }
    /// A mat of their own, and a slow run through the poses.
    func yoga(_ a: Agent) -> Bool {
        guard let (o, i) = spot("yoga", near: a) else { return false }; use(a, o, i, clip: "yoga0", secs: dice.range(20, 28), task: "Yoga before climbing") { s, a in a.happy += 0.02; a.energy = min(1, a.energy + 0.05); if s.dice.chance(0.3) { s.note(a, "Found a hip I didn’t know I had.") } }; return true
    }
    /// Morning yoga: everybody on a mat, and an instructor at the front of the room.
    func stretch(_ a: Agent) {
        if gym.minute < Sim.yogaEnds - 6, let (o, i) = spot("yoga", near: a) { use(a, o, i, clip: "yoga0", secs: max(4, Sim.yogaEnds - gym.minute), task: "Yoga for climbers") { _, a in a.happy += 0.08 }; a.todo.append(.run { _, a in a.stretching = false }) }
        else { a.stretching = false }
    }
    static let yogaStarts = 600.0, yogaEnds = 655.0
    var teachesYoga: Bool { gym.yoga && gym.team.contains { $0.role == "instructor" && $0.away < 0 } && !gym.providing("yoga").isEmpty }
}
