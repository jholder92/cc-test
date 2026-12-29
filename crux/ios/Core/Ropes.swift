import Foundation

/// Climbing on ropes: who holds whose, harnesses, and taking turns.
extension Sim {
    /// How much somebody fancies a kind of wall. Nothing at all means it isn't for them.
    func keen(_ p: Person, _ d: WallDef, paired: Bool) -> Double {
        let kid = p.age < 14
        switch d.discipline { case "autobelay": return kid ? 0.6 : 0.3 + p.ropes * 0.9; case "toprope": return kid || !paired ? 0 : 0.45 + p.ropes * 1.4; case "lead": return kid || !paired || !p.leads ? 0 : 0.9 + p.ropes * 2.4; case "training": return kid || p.ability < (d.minAbility ?? 0) ? 0 : d.appeal * (d.style == "rungs" ? 0.55 + clamp((p.ability - 2.5) * 0.14, 0, 0.6) : 0.95); default: return 1 }
    }
    private static let spare: Set<String> = ["Having a rest", "Watching", "Waiting for a belay partner", "Swapping over"]
    /// Somebody who could be asked over right now.
    private func isFree(_ b: Agent) -> Bool { guard b.climb == nil, b.belays == nil, !b.leaving, !b.lesson, b.speed < 0.05, Sim.spare.contains(b.task) else { return false }; switch b.todo.first { case .pose, .wait: return true; default: return false } }
    private func holds(_ b: Agent) -> Person? { guard let p = person(b.person), p.belays, b.paid, !b.leaving else { return nil }; return p }
    /// Is there anybody in the building to climb with?
    func canPair(_ a: Agent, _ p: Person) -> Bool {
        for b in agents where b !== a { if b.worker != nil { if b.task == "Looking out for people" { return true } } else if let q = holds(b), b.party == a.party || q.ropes > 0.35 && p.belays { return true } }; return false
    }
    /// The best person to hold the rope: who they came with, then another rope climber, then an instructor.
    func partner(for a: Agent) -> Agent? {
        var best: Agent?, score = 0.0
        for b in agents where b !== a && b.held == nil { var s = 0.0
            if b.worker != nil { guard b.belays == nil, b.task == "Looking out for people", b.speed < 0.05, case .pose = b.todo.first else { continue }; s = 1 } else { guard let q = holds(b), isFree(b) else { continue }; s = b.party == a.party ? 9 : q.ropes > 0.35 ? 3 : 0; if s == 0 { continue }; if b.task == "Waiting for a belay partner" { s += 4 } }
            s -= hypot(b.x - a.x, b.z - a.z) * 0.08; if best == nil || s > score { best = b; score = s } }
        return best
    }
    /// Get a harness on: their own out of the bag, or one from the store.
    private func fit(_ a: Agent, _ own: Bool) -> Bool {
        if a.harness { return true }
        if own { a.todo += [.pose("setting0", 3.5), .run { _, a in a.harness = true }]; return true }
        guard let (o, i) = spot("harness", near: a) else { return false }
        use(a, o, i, clip: "browse0", secs: 6, task: "Hiring a harness") { s, a in a.harness = true; s.earn("Harness hire", s.gym.price("harnessHire"), at: a) }; return true
    }

    /// Set off up a route with a rope on it. `with`: a partner who's already here and swapping over.
    func rope(_ a: Agent, _ p: Person, _ w: PlacedWall, _ r: Route, with mate: Agent?, swaps: Int) {
        a.todo = []; guard fit(a, p.harness) else { a.task = "Waiting for a harness"; a.todo = [.pose("idle1", 6)]; return }
        let key = "\(w.id)/\(r.lane)", f = w.frame, c = Climb(wall: w, route: r, ability: p.ability), auto = c.kind == .auto, b = f.stand(r.at, auto ? 0.86 : 0.62); c.most = p.patience > 0.6 ? 3 : 2; c.tired = 1 - a.energy; c.boost = gym.buzzing ? 0.7 : 0; c.climber = a.id; c.swaps = swaps
        let start: [Act] = [.run { s, a in guard s.taken[key] == nil || s.taken[key] == a.id else { a.todo = []; a.belays = nil; c.over = true; return }; s.free(a); s.taken[key] = a.id; a.hold = key; a.task = "Climbing \(r.name)" }, .walk(b.x, b.z, 0.1), .slip(b.x, b.z, f.facing, 0.3)]
        a.turns += 1; a.ropes += 1; a.left += 40; a.task = "Going to climb \(r.name)"
        if w.def.ice, !a.iced { a.iced = true; a.todo.append(.run { s, a in if let h = w.def.hire { s.earn("Ice kit hire", h.price, at: a) }; if s.dice.chance(0.3) { s.note(a, s.dice.pick(["My eyelashes have frozen. Brilliant.", "I have two axes and no idea.", "I should have brought a coat."])) } }) }
        if auto { c.go(.clipin, 6); a.todo += start; a.todo.append(mount(c, w.id, r.id)); return }
        c.go(.tiein, dice.range(6.5, 8.5)); if let m = mate { a.todo += start; call(m, to: c, for: a); together(a, c, w.id, r.id); return }
        // stand by the wall until somebody's free
        let q = f.stand(clamp(r.middle + (a.id % 2 == 0 ? 1.1 : -1.1), 0.4, Double(w.width) - 0.4), f.depth - f.base - 0.3), ask: (Sim, Agent) -> Bool = { s, a in s.partner(for: a) != nil }
        a.todo += [.run { _, a in a.task = "Waiting for a belay partner" }, .walk(q.x, q.z, 0.4), .run { _, a in a.face(b.x, b.z) }, .wait("idle\(a.id % 4)", 45, ask, { s, a, ok in
            guard ok, let m = s.partner(for: a) else { s.note(a, "Nobody was free to hold my rope."); a.turns = max(1, a.turns); a.missed += 1; if let q = s.person(a.person) { _ = s.rest(a, q) }; return }
            a.todo += start; s.call(m, to: c, for: a); s.together(a, c, w.id, r.id) })]
    }
    /// Tie in once the person holding the rope is in place.
    private func together(_ a: Agent, _ c: Climb, _ wall: Int, _ route: Int) {
        a.todo.append(.wait("idle\(a.id % 4)", 40, { _, _ in c.ready || c.over }, { s, a, ok in guard ok, c.ready, !c.over else { c.over = true; s.free(a); return }; a.todo.insert(s.mount(c, wall, route), at: 0) }))
    }
    /// Ask somebody over to belay.
    private func call(_ b: Agent, to c: Climb, for a: Agent) {
        let f = c.frame, u = clamp(c.route.middle + 0.62, 0.35, f.shape.width - 0.3), q = f.stand(u, f.front(u) + (c.kind == .lead ? 1.5 : 1.15)), name = a.name.split(separator: " ").first.map(String.init) ?? a.name
        // whatever they were in the middle of stops, but they still get up out of their chair
        if b.task == "Swapping over" { } else if b.task == "Waiting for a belay partner" || b.worker != nil { b.todo = [] } else if !b.todo.isEmpty { b.todo.removeFirst() }; b.path = []; c.partner = b.id; b.belays = c
        b.todo.append(.run { s, b in b.task = "Belaying \(name)"; b.belays = c; if !b.harness { let rest = b.todo; b.todo = []; if !s.fit(b, b.worker != nil || s.person(b.person)?.harness == true) { b.harness = true }; b.todo += [.run { _, b in b.task = "Belaying \(name)" }]; b.todo += rest } })
        b.todo += [.walk(q.x, q.z, 0.15), .slip(q.x, q.z, f.facing, 0.3), .run { _, _ in c.ready = true }, .belay(c)]
    }
    /// Down, untied, a high five, and the other one's turn.
    func swap(_ a: Agent, _ c: Climb) -> Bool {
        guard let b = agents.first(where: { $0.id == c.partner }) else { return false }; b.belays = nil; b.todo = []; a.todo = a.todo.filter { if case .pose = $0 { return true }; return false }; let five = c.topped; if five { for q in [a, b] { let o = q === a ? b : a; q.todo.insert(contentsOf: [.run { _, q in q.face(o.x, o.z) }, .pose("highfive0", 1.9)], at: 0) } }
        guard b.worker == nil, let p = person(b.person), let me = person(a.person), me.belays, c.swaps < 3, b.energy > 0.28, b.left > 15, a.left > 5, let w = gym.walls.first(where: { $0.id == c.wall }), w.def.discipline != "lead" || p.leads else { b.todo.append(.run { _, b in b.task = "" }); return false }
        let fit = w.routes.filter { $0.broken == nil && !blocked(w) && abs($0.grade - p.ability + 0.6) < 2.4 && ($0.lane == c.route.lane || taken["\(w.id)/\($0.lane)"] == nil) }; guard !fit.isEmpty else { return false }
        let r = dice.pick(fit, weights: fit.map { exp(-abs($0.grade - p.ability + 0.6)) * (b.done.contains($0.id) ? 0.2 : 1) }); a.task = "Swapping over"; let first = b.todo; rope(b, p, w, r, with: a, swaps: c.swaps + 1); b.todo = first + b.todo; return true
    }
}

/// Growing: courses, a taller roof, and things that make the place run better.
extension Sim {
    public func courseCost(_ c: Course) -> Double { (c.cost * (gym.unlocks.contains("r_hr") ? 0.75 : 1)).rounded() }
    /// Why a course can't start yet, or nil if it can.
    public func objection(_ c: Course) -> String? {
        if gym.team.contains(where: { $0.certs.contains(c.id) }) || c.gives.allSatisfy({ gym.unlocks.contains($0) }) { return "Done" }
        if let w = gym.team.first(where: { $0.course == c.id }) { let n = max(1, w.away - gym.day); return "\(w.name) is away on it, back \(n == 1 ? "tomorrow" : "in \(n) days")" }
        if gym.grade < c.grade { return "Needs you to be a \(Content.shared.grades[c.grade - 1].name)" }
        if let a = c.after, let b = Content.shared.courses.first(where: { $0.id == a }), !b.gives.allSatisfy({ gym.unlocks.contains($0) }) { return "After \(b.name)" }
        return candidates(c).isEmpty ? "Hire \(c.role[0] == "instructor" ? "an instructor" : "a \(c.role[0])") first" : nil
    }
    public func candidates(_ c: Course) -> [Worker] { gym.team.filter { c.role.contains($0.role) && $0.away < 0 } }
    /// Somewhere quiet to do the reading takes a day off.
    public func days(_ c: Course) -> Int { max(1, c.days - (gym.providing("admin").isEmpty ? 0 : 1)) }
    @discardableResult public func send(_ id: Int, on c: Course) -> Bool {
        guard objection(c) == nil, let i = gym.team.firstIndex(where: { $0.id == id }), candidates(c).contains(where: { $0.id == id }), can(courseCost(c)) else { return false }
        spend("Training", courseCost(c)); gym.team[i].course = c.id; gym.team[i].away = gym.day + days(c); if let a = agents.first(where: { $0.worker == id }) { goHome(a) }; changed.insert("team"); return true
    }
    /// Anybody due back this morning has passed.
    func back() {
        for i in gym.team.indices where gym.team[i].away >= 0 && gym.team[i].away <= gym.day { let w = gym.team[i]; gym.team[i].away = -1; gym.team[i].course = ""; guard let c = Content.shared.courses.first(where: { $0.id == w.course }) else { if w.course == "skills" { gym.team[i].skill = min(1, w.skill + 0.1); tell(.good, "\(w.name) is back from their course", "\(Gym.gain(w.role, w.skill, min(1, w.skill + 0.1))). They’ll expect about £\(Int(gym.team[i].hopes)) a day now.") }; continue }
            gym.team[i].certs.append(c.id); gym.team[i].skill = min(1, w.skill + 0.08); for u in c.gives where !gym.unlocks.contains(u) { gym.unlocks.append(u) }; tell(.goal, "\(w.name) passed", "\(c.name). Now open to you: \(c.list.map { $0.prefix(1).lowercased() + $0.dropFirst() }.joined(separator: ", ")).") }
    }
    @discardableResult public func raiseRoof() -> Bool { guard let r = gym.nextRoof, can(r.cost) else { return false }; spend("Building", r.cost); gym.raised += 1; Content.enter(gym.site, raised: gym.raised); changed.insert("roof"); tell(.goal, "The roof is up", "You have \(String(format: "%g", r.to)) m of headroom now. Time for some ropes."); return true }
    public func objection(_ m: Improvement) -> String? { if gym.unlocks.contains(m.id) { return "Done" }; if gym.grade < m.grade { return "Needs you to be a \(Content.shared.grades[m.grade - 1].name)" }; if let a = m.after, !gym.unlocks.contains(a), let b = Content.shared.improvements.first(where: { $0.id == a }) { return "After \(b.name)" }; return nil }
    @discardableResult public func improve(_ m: Improvement) -> Bool { guard objection(m) == nil, can(m.cost) else { return false }; spend("Improvements", m.cost); gym.unlocks.append(m.id); changed.insert("team"); return true }
}
