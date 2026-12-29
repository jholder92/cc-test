import Foundation

/// A night in progress: what's happening on stage, who's in it, and who's watching.
public final class Show {
    public let def: NightDef, booking: Int, venue: Venue?, sides: [StageSide]
    public internal(set) var act: PopAct?, stage: [StageSpot?] = [], phase = "doors", label = "Doors open", now = "", until = 0.0
    /// The song that's playing, how far into it they are, and which of the four it is.
    public internal(set) var playing = false, beat = 0.0, song = -1
    /// Whoever everybody should be looking at, and whoever it's all about.
    public internal(set) var star = -1, guest = -1
    public internal(set) var podium: [(id: Int, name: String)] = [], over = false, tickets = 0
    var seats: [(x: Double, z: Double)] = [], places: [Int: Int] = [:], crowd: [Int] = [], coming = 0, gap = 0.0, cheer = 0.0, laugh = 0.0, photos: [Int?] = [nil, nil], since = [0.0, 0.0], snapped = Set<Int>(), shut = Set<Int>(), players: [Int] = [], ready = Set<Int>()
    var entrants: [Int] = [], scores: [Int: Double] = [:], finalists: [Int] = [], racing = Set<Int>(), marks: [(id: Int, m: Double)] = [], script = Script([]), climb: Climb?, best = 0, shoot: Shoot?
    init(_ d: NightDef, booking: Int, venue: Venue?, sides: [StageSide]) { def = d; self.booking = booking; self.venue = venue; self.sides = sides }
    public var name: String { act?.name ?? def.name }
    /// Lights are up and somebody's on.
    public var live: Bool { ["welcome", "talk", "demo", "final", "race", "podium", "songs"].contains(phase) }
    var watched: Bool { ["doors", "welcome", "talk", "demo", "qualifying", "final", "race", "podium", "photos", "songs"].contains(phase) }
    var chatty: Bool { phase == "doors" || phase == "photos" || phase == "qualifying" }
    /// How fast everybody moves to it.
    public var tempo: Double { guard let a = act else { return 120 }; return song >= 0 && song < a.set.count ? a.set[song].dance : a.tempo }
    /// How far through a movement made to 120 beats a minute somebody should be.
    var bar: Double { beat * tempo / 120 }
}

extension Sim {
    // ---------------------------------------------------------------- starting and finishing
    /// Every minute: is it time?
    func nightTick() {
        guard show == nil, let i = gym.bookings.firstIndex(where: { $0.day == gym.day && !$0.done }) else { return }; let b = gym.bookings[i]
        guard let d = NightDef.find(b.night) else { gym.bookings[i].done = true; return }; if gym.minute < d.starts || trouble != nil { return }
        // there has to be enough of the day left for it
        if gym.minute > Sim.shut - 110 { gym.bookings[i].done = true; if !b.paid { let back = d.cost; gym.money += back; gym.today.income["Nights", default: 0] += back; tell(.warn, "\(d.name) is off", "There wasn’t enough of the day left for it. You’ve got your money back.") }; return }
        startShow(d, i)
    }
    /// Ordinary customers mostly keep away on the night, so there's room for everybody with a ticket.
    func quieten() {
        guard let b = gym.bookings.first(where: { $0.day == gym.day && !$0.done }), let d = NightDef.find(b.night) else { return }; let from = d.starts - 70, share = d.big ? 0.75 : 0.35; var kept = arrivals; kept.removeAll { $0.minute > from && !$0.lesson && !$0.yoga && dice.chance(share) }; arrivals = kept
        tell(.info, d.format == "pop" ? "Tonight: a surprise" : "\(d.id == "corporate" ? "Today" : "Tonight"): \(d.name)", d.format == "pop" ? "The agency won’t say who. Doors at \(d.doors)." : "Doors at \(d.doors).")
    }
    private func startShow(_ d: NightDef, _ i: Int) {
        let P = Planner(gym, nav), want = min(Sim.most - 4, turnout(d)), l = d.big ? P.pitches(d, want: want) : [], pick = l.first { $0.id == gym.bookings[i].wall && $0.fits } ?? l.first
        if d.big && (!(pick?.fits ?? false)) { gym.bookings[i].done = true; gym.money += d.cost; gym.today.income["Nights", default: 0] += d.cost; tell(.warn, "\(d.name) is off", "There’s nowhere to hold it: it needs a wall with clear floor in front. You’ve got your money back."); return }
        let v = pick?.venue, S = Show(d, booking: gym.bookings[i].id, venue: v, sides: v.map { P.sides($0) } ?? []); show = S; kept.append(S); changed.insert("show")
        S.tickets = max(6, Int((Double(turnout(d)) * dice.range(0.88, 1.1)).rounded())); if !gym.bookings[i].paid { gym.bookings[i].paid = true; earn("Nights", Double(S.tickets) * d.ticket + (d.id == "corporate" ? 2800 : 0)) }
        S.coming = min(Sim.most - 2, S.tickets); if d.id == "corporate" { S.coming = min(16, S.coming) }; var tight = ""
        if let v { S.seats = P.crowd(v, S.coming); if Double(S.seats.count) < Double(S.coming) * 0.65 { tight = " There’s only room for \(S.seats.count) to watch, so a bit more clear floor there would help next time." }; if d.format == "guest" || d.format == "pop", dice.chance(0.75) { S.shoot = cameras(S) }; S.coming = min(S.coming, max(8, S.seats.count)) }
        if d.format == "pop" { let a = whoTurnsUp(); S.act = a; if let v { S.stage = P.band(v, a.players.map(\.part)); S.shut = nearStage(S) } }
        tell(.good, S.act.map { "Tonight: \($0.name)" } ?? "\(d.name) is about to start", (S.act?.arrives ?? "\(S.tickets) people have tickets. Doors are open!") + tight, x: v?.x, z: v?.z); if let a = S.act { post(gym.name, "It’s \(a.name)! Four songs, one gym floor. Trainers are fine.", likes: 700) }
        keepClear(); S.script = Script(plan(S))
    }
    private func whoTurnsUp() -> PopAct { var left = Content.shared.acts.filter { !gym.nights.acts.contains($0.id) }; if left.isEmpty { let last = gym.nights.acts.last; gym.nights.acts = []; left = Content.shared.acts.filter { $0.id != last } }; let a = nextAct.flatMap { id in Content.shared.acts.first { $0.id == id } } ?? dice.pick(left); nextAct = nil; gym.nights.acts.append(a.id); return a }
    /// Every wall whose climbers would come down among the band or the people watching.
    private func nearStage(_ S: Show) -> Set<Int> {
        guard let v = S.venue else { return [] }; let on: [(Double, Double, Double)] = S.stage.compactMap { $0.map { ($0.x, $0.z, 1.7) } } + [(v.x, v.z, 2.2)] + S.seats.map { ($0.x, $0.z, 0.9) }
        return Set(gym.walls.filter { w in let f = w.frame, s = Placement(x: 0, z: 0, rot: w.rot, w: Double(w.width), d: f.depth).size; return w.id == v.wall || on.contains { p in hypot(max(f.x - p.0, 0, p.0 - f.x - s.w), max(f.z - p.1, 0, p.1 - f.z - s.d)) < p.2 } }.map(\.id))
    }
    /// People walk round the stage and its lights, not through them. Done again whenever the floor plan changes.
    func keepClear() {
        guard let S = show, let v = S.venue, !S.over else { Gym.stage = []; return }; let c = v.at(0, 0.3); var l: [(x: Double, z: Double, r: Double)] = [(c.x, c.z, 1.1)]; for q in S.stage { if let q { l.append((q.x, q.z, q.part == "drums" ? 1.15 : 0.7)) } }; for s in S.sides { for q in [s.light, s.speaker, s.flag] { if let q { l.append((q.x, q.z, 0.45)) } } }
        Gym.stage = l; let dear: Float = S.act == nil ? 4 : 30; for q in l { nav.rect(q.x - q.r, q.z - q.r, q.x + q.r, q.z + q.r) { k in let m = nav.mid(k); if hypot(m.0 - q.x, m.1 - q.z) < q.r + 0.1 { nav.cost[k] = max(nav.cost[k], dear) } } }
    }
    /// Is this part of tonight's show? Nothing can be built on the stage, and its wall can't be sold from under it.
    public func onShow(_ id: Int) -> Bool { show?.venue?.wall == id }

    func stepShow(_ dt: Double) {
        guard let S = show else { return }; if S.playing { S.beat += dt }
        if S.coming > 0 { S.gap -= dt; if S.gap <= 0, visitorsNow < Sim.most { S.gap = 0.55; S.coming -= 1; let p = Gym.person(&gym, &dice, age: dice.int(17, 62)); gym.people.append(p); let a = enter(p, night: true, lesson: false, yoga: false, party: nextID); a.left = 900; S.crowd.append(a.id) } }
        if let c = S.climb { S.best = max(S.best, c.step) }
        if S.script.step(dt) || gym.minute > Sim.shut - 22 { finishShow(S) }
    }
    private func closing(_ S: Show, _ p: String, _ label: String, _ mins: Double) { S.phase = p; S.label = label; S.until = gym.minute + mins; S.now = ""; changed.insert("show") }
    private func done(_ S: Show) -> (Double) -> Bool { { [unowned self, unowned S] _ in gym.minute >= S.until } }
    /// Until something is true, or for so long at most.
    private func wait(_ most: Double, _ f: @escaping () -> Bool) -> (Double) -> Bool { var t = 0.0; return { dt in t += dt; return f() || t >= most } }
    private func clap(_ S: Show, _ secs: Double, loud: Bool = false) { S.cheer = max(S.cheer, time + secs); if loud, let v = S.venue { sounds.append(("crowd", v.x, v.z)) } }
    private func confetti(_ S: Show) { if let v = S.venue { let p = v.at(0, 0.6); parties.append((p.x, p.z)); sounds.append(("crowd", v.x, v.z)) } }

    private func plan(_ S: Show) -> [(Double) -> Bool] {
        let left = Sim.shut - 32 - gym.minute, hurry = clamp(left / (Sim.shut - 32 - S.def.starts), 0.3, 1)
        switch S.def.format { case "guest": return evening(S, hurry); case "pop": return concert(S, hurry); case "comp": return comp(S, hurry); case "speed": return speed(S, hurry)
        default: return [Script.once { [unowned self, unowned S] in closing(S, "open", "In full swing", min(S.def.id == "corporate" ? 150 : 185, Sim.shut - 40 - gym.minute)); if S.def.id != "corporate" { confettiAnywhere() } }, done(S)] }
    }
    private func confettiAnywhere() { if let a = agents.first(where: { $0.night && $0.climb == nil }) { party(a.x, a.z) } else { sounds.append(("disco", Gym.door.inside.x, Gym.door.inside.z)) } }

    // ---------------------------------------------------------------- a famous climber
    private func evening(_ S: Show, _ hurry: Double) -> [(Double) -> Bool] {
        guard let g = Content.shared.guests.first(where: { $0.id == S.def.guest }), let v = S.venue else { return [] }
        return [
            Script.once { [unowned self, unowned S] in closing(S, "doors", "Doors open", 30 * hurry) }, done(S),
            Script.once { [unowned self, unowned S] in
                closing(S, "welcome", "\(g.name) arrives", 40); clap(S, 12, loud: true); let a = perform(g.look == "topbo" ? g.look : g.look + "_out", g.name, "star"); S.guest = a.id; S.star = a.id; S.players = [a.id]; filmGuest(S)
                a.todo = entrance(v.x, v.z, v.facing) + [.run { s, a in a.task = "Making an entrance"; S.ready.insert(a.id); s.clap(S, 5) }, .pose("wave0", 5), .lead { s, a in a.task = "Telling stories"; a.speed = 0; s.strike(a, "present0"); a.yaw += turnBetween(a.yaw, v.facing + sin(s.time * 0.5) * 0.35) * 0.05; return S.phase != "welcome" && S.phase != "talk" }]
                if let b = g.sponsor { post(Brand.of(b).name, b == "southface" ? "\(g.name) is at \(gym.name) tonight. One of us goes up mountains. The other lies on the sunny side of them." : "\(g.name) is at \(gym.name) tonight. Please come. Please don’t buy anything.", likes: 900) }
            },
            wait(45) { [unowned S] in S.ready.contains(S.guest) },
            Script.once { [unowned self, unowned S] in closing(S, "talk", "Stories from the wall", 26 * hurry) },
            { [unowned self, unowned S] _ in if dice.chance(0.005) { S.laugh = time + 2.6 }; if dice.chance(0.003) { clap(S, 2.5) }; if gym.minute > S.until - 12 { S.shut.insert(v.wall) }; return gym.minute >= S.until },
            Script.once { [unowned self, unowned S] in closing(S, "demo", "Climbing demo", 90 * hurry); clearWall(v.wall) }, wait(18) { [unowned self] in wallFree(v.wall) },
            Script.once { [unowned self, unowned S] in demo(S, g) },
            Script.once { [unowned self, unowned S] in confetti(S); clap(S, 8) }, Script.pause(4),
        ] + photos(S, 48 * hurry) + [Script.once { [unowned self, unowned S] in S.shut = []; closing(S, "open", "Climb with the crowd", max(4, Sim.shut - 34 - gym.minute)); if let a = agent(S.guest) { a.todo = [] } }, done(S)]
    }
    /// Three problems, or one long climb with somebody from the crowd holding the rope.
    private func demo(_ S: Show, _ g: Star) {
        guard let v = S.venue, let a = agent(S.guest), let w = gym.walls.first(where: { $0.id == v.wall }) else { return }; let l = w.routes.filter { $0.broken == nil }.sorted { $0.grade > $1.grade }, laps = w.def.roped ? 1 : 3, end = S.until; var steps: [(Double) -> Bool] = []
        a.todo = [.pose("setting0", 2.4), .run { s, a in a.look = g.look; a.climbing = true; s.changed.insert("look") }]; steps.append(Script.pause(3))
        for (k, r) in l.prefix(laps).enumerated() {
            steps += [Script.once { [unowned self, unowned S] in
                guard gym.minute < end - 12 else { S.climb = nil; return }; let held = w.def.discipline == "lead" || w.def.discipline == "toprope", fan = held ? belayer(S, near: a) : nil; if held && fan == nil { S.climb = nil; return }
                S.now = fan.map { "\($0.name) is on belay" } ?? "On \(r.name)"; a.task = "Demo: \(r.name)"; S.climb = put(a, on: w, r, able: g.ability, by: fan) { c in c.sure = true; c.haste = held ? 0.55 : g.style == "power" ? 0.95 : 0.8 }
            }, { [unowned self, unowned S] _ in guard let c = S.climb else { return true }; if gym.minute > end { c.bail() }; return c.over && a.climb == nil || gym.minute > end + 25 },
                Script.once { [unowned self, unowned S] in guard let c = S.climb else { return }; S.climb = nil; clap(S, 5, loud: true); if c.topped, k < laps - 1 { confetti(S) }; snap("\(g.name) at \(gym.name)", V3(a.x, 1.6, a.z), 5) }, Script.pause(1.5)]
        }
        steps += [Script.once { [unowned S] in S.now = ""; a.todo = [.walk(v.x, v.z, 0.15), .slip(v.x, v.z, v.facing, 0.3), .run { _, a in a.harness = false; S.ready.insert(-2) }, .pose("wave0", 4)] }, wait(25) { [unowned S] in S.ready.contains(-2) }, Script.pause(3)]
        S.script.now(steps)
    }
    /// Somebody from the crowd who'd love to.
    private func belayer(_ S: Show, near a: Agent) -> Agent? {
        let l = agents.filter { b in b.night && b.climb == nil && b.belays == nil && !b.leaving && b.held == nil && !S.finalists.contains(b.id) && S.star != b.id && (S.entrants.isEmpty || S.entrants.contains(b.id)) }
        return l.min { hypot($0.x - a.x, $0.z - a.z) - (person($0.person)?.belays == true ? 5 : 0) < hypot($1.x - a.x, $1.z - a.z) - (person($1.person)?.belays == true ? 5 : 0) }
    }
    /// A queue for the famous one, one at a time.
    private func photos(_ S: Show, _ mins: Double) -> [(Double) -> Bool] {
        var n = 0
        return [Script.once { [unowned self, unowned S] in closing(S, "photos", "Photos and signing", mins); if let a = agent(S.guest), let v = S.venue { a.todo = [.walk(v.x, v.z, 0.15), .slip(v.x, v.z, v.facing, 0.3), .lead { s, a in s.sign(S, a) }] } },
            { [unowned self, unowned S] _ in
                if gym.minute >= S.until || agent(S.guest) == nil || n > 16 { S.photos = [nil, nil]; return true }
                for k in 0..<2 { if let id = S.photos[k], agent(id) != nil, time - S.since[k] < 26 { continue }; S.photos[k] = nil; let l = S.crowd.compactMap { agent($0) }.filter { !S.snapped.contains($0.id) && $0.climb == nil && $0.belays == nil && !$0.leaving && $0.held == nil }; guard let v = S.venue, let b = l.min(by: { hypot($0.x - v.x, $0.z - v.z) < hypot($1.x - v.x, $1.z - v.z) }) else { return S.photos == [nil, nil] }; S.photos[k] = b.id; S.snapped.insert(b.id); S.since[k] = time; n += 1; if case .lead = b.todo.first { photo(S, b) } }; return false
            }]
    }
    private func sign(_ S: Show, _ a: Agent) -> Bool {
        guard S.phase == "photos", let v = S.venue else { return true }; a.task = "Meeting everyone"; a.speed = 0; if a.id != S.guest { strike(a, (time + Double(a.id * 3)).truncatingRemainder(dividingBy: 9) < 5 ? "idle\(a.id % 4)" : "wave0"); return false }
        var way = v.facing; let near = S.photos.compactMap { $0.flatMap { agent($0) } }; if near.contains(where: { $0.speed < 0.1 && $0.clip == "selfie0" }) { strike(a, "selfie1") } else if let f = near.first(where: { $0.clip == "highfive0" }) { way = atan2(f.x - a.x, f.z - a.z); strike(a, "highfive0") } else { strike(a, "sign0") }; a.yaw += turnBetween(a.yaw, way) * 0.12; return false
    }

    // ---------------------------------------------------------------- a pop act
    private func concert(_ S: Show, _ hurry: Double) -> [(Double) -> Bool] {
        guard let who = S.act, let v = S.venue else { return [] }; let songs = max(1, min(4, Int((Sim.shut - 60 - gym.minute - 60 * hurry) / 30)))
        var l: [(Double) -> Bool] = [Script.once { [unowned self, unowned S] in closing(S, "doors", "Doors open", 38 * hurry) }, done(S),
            // last climbers down before anybody plugs in
            Script.once { [unowned self, unowned S] in for id in S.shut { clearWall(id) }; S.label = "Last climbers down" }, wait(28) { [unowned self, unowned S] in S.shut.allSatisfy { wallFree($0) } },
            Script.once { [unowned self, unowned S] in
                closing(S, "welcome", "\(who.name) arrive\(who.id == "squirrels" ? "" : "s")", 45); clap(S, 14, loud: true); let shade = who.color, d = Gym.door
                for (i, p) in who.players.enumerated() { guard i < S.stage.count, let q = S.stage[i] else { continue }; let drums = p.part == "drums", man = ["man0", "man2", "man5", "man6", "man7"], look = p.look ?? (p.part == "dancer" ? "woman\([0, 5, 3][i % 3])" : man[(i * 2 + who.id.count) % 5])
                    let a = perform(look, p.name, "band"); a.x = d.outside.x + 5 + Double(i) * 0.9; a.variant = p.axe ?? 0; a.kit = p.axe == nil ? nil : "axe"; if p.look == nil { var c = Costume(); c.top = p.part == "dancer" ? shade : "#1f2024"; c.bottom = p.part == "dancer" ? "#26262c" : "#2b2c33"; a.outfit = c }
                    if i == 0 { S.guest = a.id; S.star = a.id }; S.players.append(a.id); let spot = drums ? (q.x - v.nx * 0.62, q.z - v.nz * 0.62) : (q.x, q.z), part = p.part
                    a.todo = [.pose("idle0", Double(i) * 1.2)] + entrance(spot.0, spot.1, v.facing) + [.run { s, a in if drums { a.seat = 0.52 + q.y }; S.ready.insert(a.id); if i == 0 { s.clap(S, 6) } }] + (i == 0 && a.kit == nil ? [.pose("wave0", 4)] : []) + [.lead { s, a in s.play(S, a, part) }, .run { _, a in a.kit = nil }, .lead { s, a in s.sign(S, a) }]
                }
                filmGuest(S)
            }, wait(50) { [unowned self, unowned S] in S.players.allSatisfy { S.ready.contains($0) || agent($0) == nil } }, Script.pause(2)]
        for k in 0..<songs {
            l += [Script.once { [unowned self, unowned S] in S.song = k; S.beat = 0; closing(S, "songs", "“\(who.songs[k])”", 24); S.now = "\(who.songs[k]) (\(k + 1) of \(songs))"; S.playing = true; changed.insert("song"); if k == 0 || k == songs - 1 { confetti(S) }; if k == 1, let a = agent(S.guest) { snap("\(who.name) at \(gym.name)", V3(a.x, 1.6, a.z), 7) } }, done(S),
                Script.once { [unowned self, unowned S] in S.playing = false; changed.insert("song"); S.now = k < songs - 1 ? "Getting their breath back" : "That’s all, thank you!"; clap(S, k < songs - 1 ? 4.5 : 9, loud: true) }, Script.pause(k < songs - 1 ? 5 : 8)]
        }
        return l + [Script.once { [unowned self, unowned S] in S.song = -1; confetti(S) }] + photos(S, 45 * hurry) + [Script.once { [unowned self, unowned S] in S.shut = []; closing(S, "open", "Hanging about after the show", clamp(Sim.shut - 34 - gym.minute, 4, 26)); for id in S.players where id != S.guest { if let a = agent(id) { a.todo = [.pose("wave0", 2.5)] + off(a) } }; if let a = agent(S.guest) { a.todo = [] } }, done(S)]
    }
    /// One of the band, for as long as they're on.
    private func play(_ S: Show, _ a: Agent, _ part: String) -> Bool {
        guard S.phase == "welcome" || S.phase == "songs", let v = S.venue else { a.beat = nil; if S.phase != "photos" { a.kit = nil }; return true }; a.speed = 0; a.yaw += turnBetween(a.yaw, v.facing) * 0.15; a.task = S.song >= 0 ? "Playing “\(S.act!.songs[S.song])”" : "On stage"; let axe = a.kit == "axe"
        if S.playing { a.beat = S.bar; strike(a, part == "sing" ? "sing0" : part == "bigsuit" ? "bigsuit0" : part == "dancer" ? "routine0" : part == "drums" ? "drums0" : part == "bass" ? "guitar1" : part == "stand" ? "guitar2" : "guitar0") }
        else { a.beat = nil; strike(a, part == "drums" ? "sit0" : S.phase == "songs" ? axe ? "bowaxe0" : part == "sing" ? "bowmic0" : "bow0" : axe ? "axeidle0" : "idle0") }; return false
    }

    // ---------------------------------------------------------------- comps
    /// The door fills up with climbers, two at a time.
    private func signUp(_ S: Show, _ n: Int, _ level: Double, roped: Bool) {
        var party = 0; for i in 0..<n { var p = Gym.person(&gym, &dice, age: dice.int(18, 39), able: clamp(dice.bell(level, 1.6), 2.5, 15)); p.belays = true; p.leads = true; p.harness = true; p.shoes = true; p.ropes = roped ? 0.9 : 0.4; gym.people.append(p); if i % 2 == 0 { party = nextID }; let a = enter(p, night: true, lesson: false, yoga: false, party: party); a.left = 900; a.climbing = true; a.harness = S.def.format == "speed"; a.todo.insert(.pose("idle0", Double(i) * 0.8), at: 0); S.entrants.append(a.id); S.scores[a.id] = 0 }
    }
    private func comp(_ S: Show, _ hurry: Double) -> [(Double) -> Bool] {
        guard let v = S.venue else { return [] }; let lead = S.def.id.hasPrefix("lead"), level = S.def.id == "lead_national" ? 13.0 : S.def.id == "bloc_regional" ? 9 : lead ? 7 : 6, n = max(6, min(lead ? 10 : 14, Int((Double(S.coming) * 0.32).rounded())))
        return [Script.once { [unowned self, unowned S] in closing(S, "doors", "Registration and warm-up", 26 * hurry); S.coming = max(4, S.coming - n); signUp(S, n, level, roped: lead) }, done(S),
            Script.once { [unowned self, unowned S] in closing(S, "qualifying", "Qualifying", (lead ? 88 : 62) * hurry); clap(S, 3) }, done(S),
            Script.once { [unowned self, unowned S] in
                let l = S.entrants.filter { agent($0) != nil }.sorted { S.scores[$0]! > S.scores[$1]! }; S.finalists = Array(l.prefix(lead ? 3 : 4)).reversed(); S.shut.insert(v.wall); closing(S, "final", "The final", 400); S.now = "Clearing the wall"; clap(S, 4); clearWall(v.wall)
                let last = Sim.shut - 32 - 34; var steps: [(Double) -> Bool] = [wait(30) { [unowned self] in wallFree(v.wall) }]
                for id in S.finalists { steps += go(S, id, last: last, lead: lead, level: level) }; S.script.now(steps)
            },
            Script.once { [unowned self, unowned S] in S.marks.sort { $0.m > $1.m }; let l = S.marks.map(\.id); S.script.now(podium(S, l + S.finalists.reversed().filter { !l.contains($0) })) }]
    }
    /// One finalist's turn: worst qualifier first.
    private func go(_ S: Show, _ id: Int, last: Double, lead: Bool, level: Double) -> [(Double) -> Bool] {
        guard let v = S.venue else { return [] }
        return [wait(24) { [unowned self] in guard let a = agent(id) else { return true }; return a.climb == nil && a.belays == nil },
            Script.once { [unowned self, unowned S] in
                S.climb = nil; S.best = 0; guard gym.minute < last - (lead ? 45 : 22), let a = agent(id), a.climb == nil, let p = person(a.person), let w = gym.walls.first(where: { $0.id == v.wall }), let r = w.routes.filter({ $0.broken == nil }).min(by: { abs($0.grade - level - 1.5) < abs($1.grade - level - 1.5) }) else { return }
                let held = w.def.discipline == "lead" || w.def.discipline == "toprope", mate = held ? belayer(S, near: a) : nil; if held && mate == nil { return }; S.star = id; S.now = "\(p.name) on \(r.name)"; a.task = "In the final"; a.energy = 1; a.kit = nil
                S.climb = put(a, on: w, r, able: p.ability, by: mate) { c in c.most = lead ? 1 : 2; c.haste = lead ? 0.75 : 0.85 }
            },
            { [unowned self, unowned S] _ in guard let c = S.climb else { return true }; if gym.minute > last { c.bail() }; return c.over && agent(id)?.climb == nil || agent(id) == nil || gym.minute > last + 20 },
            Script.once { [unowned self, unowned S] in guard let c = S.climb else { return }; S.climb = nil; let how = c.topped ? 1000 : Double(S.best) / Double(max(1, c.route.moves.count)) * 900; S.marks.append((id, how + (S.scores[id] ?? 0) * 0.01)); clap(S, c.topped ? 6 : 3, loud: true); if c.topped { confetti(S) } }, Script.pause(2)]
    }
    private func speed(_ S: Show, _ hurry: Double) -> [(Double) -> Bool] {
        guard let v = S.venue else { return [] }
        return [Script.once { [unowned self, unowned S] in closing(S, "doors", "Warm-up laps", 26 * hurry); let n = 4; S.coming = max(4, S.coming - n); signUp(S, n, 8, roped: true) }, done(S), Script.once { [unowned self, unowned S] in S.shut.insert(v.wall); clearWall(v.wall) }, wait(30) { [unowned self] in wallFree(v.wall) }, Script.once { [unowned self, unowned S] in heats(S, S.entrants.filter { agent($0) != nil }, [], dice) }]
    }
    /// Head to head, and the winner goes through.
    private func heats(_ S: Show, _ field: [Int], _ out: [Int], _ d: Dice) {
        guard field.count > 1, gym.minute < Sim.shut - 32 - 70, let v = S.venue, let w = gym.walls.first(where: { $0.id == v.wall }) else { S.script.now(podium(S, field + out)); return }
        var lanes: [Route] = []; for r in w.routes.sorted(by: { $0.lane < $1.lane }) where r.broken == nil && !lanes.contains(where: { $0.lane == r.lane }) { lanes.append(r) }; guard lanes.count > 1 else { S.script.now(podium(S, field + out)); return }; let mid = max(0, lanes.count / 2 - 1), two = [lanes[mid], lanes[mid + 1]]
        let title = field.count > 4 ? "Quarter-final" : field.count > 2 ? "Semi-final" : "Grand final"; var through: [Int] = [], lost: [Int] = [], steps: [(Double) -> Bool] = []
        for k in stride(from: 0, to: field.count - 1, by: 2) { let pair = [field[k], field[k + 1]], after = k + 3 < field.count ? [field[k + 2], field[k + 3]] : field.count % 2 == 1 && k + 2 < field.count ? [field[k + 2]] : []; var both: [Climb] = [], won = -1, went = 0.0
            steps += [Script.once { [unowned self, unowned S] in
                S.finalists = pair; closing(S, "race", title, 60); if gym.minute > Sim.shut - 88 { return }; ready(after, w) ; S.now = pair.compactMap { agent($0)?.name.split(separator: " ").first.map(String.init) }.joined(separator: " v "); S.star = pair[0]; both = []
                for (j, id) in pair.enumerated() { guard let a = agent(id), let p = person(a.person) else { continue }; a.energy = 1; a.task = "Racing"; S.racing.insert(id); let quick = clamp(0.44 - p.ability * 0.012 + dice.range(-0.03, 0.03), 0.24, 0.44), ok = dice.chance(0.93); both.append(put(a, on: w, two[j], able: p.ability + 4, by: nil) { c in c.most = 1; c.haste = quick; c.sure = ok; c.waiting = true; c.go(.clipin, 3.2) }) }
            }, wait(40) { both.count < 2 || both.allSatisfy { $0.phase == .approach && $0.t >= $0.dur || $0.over } }, Script.pause(1.6),
                Script.once { [unowned self, unowned S] in both.forEach { $0.waiting = false }; went = time; sounds.append(("horn", v.x, v.z)); clap(S, 9) },
                { [unowned self] _ in if won < 0, let c = both.first(where: { $0.topped }) { won = c.climber }; return won >= 0 || both.count < 2 || both.allSatisfy { $0.falls > 0 || $0.over } || time - went > 45 },
                Script.once { [unowned self, unowned S] in if won < 0 { won = both.max { $0.step < $1.step }?.climber ?? pair[0] }; through.append(won); lost.append(pair[0] == won ? pair[1] : pair[0]); S.star = won; clap(S, 4, loud: true); S.now = "\(agent(won)?.name ?? "Nobody") goes through" },
                wait(26) { both.allSatisfy { $0.over } }, Script.once { [unowned S] in for id in pair { S.racing.remove(id) } }]
        }
        steps.append(Script.once { [unowned self, unowned S] in heats(S, through + (field.count % 2 == 1 ? [field.last!] : []), lost + out, d) }); S.script.now(steps)
    }
    /// The next two, ready by the wall.
    private func ready(_ l: [Int], _ w: PlacedWall) { let f = w.frame; for (j, id) in l.enumerated() { guard let a = agent(id), a.climb == nil else { continue }; let q = f.stand(Double(w.width) / 2 + (j == 0 ? -0.7 : 0.7), f.depth - f.base + 0.35); show?.racing.insert(id); a.task = "Up next"; a.path = []; a.todo = [.walk(q.x, q.z, 0.2), .slip(q.x, q.z, f.facing, 0.3), .pose("stretch\(id % 4)", 60)] } }
    private func podium(_ S: Show, _ order: [Int]) -> [(Double) -> Bool] {
        guard let v = S.venue else { return [] }
        return [Script.once { [unowned self, unowned S] in
            closing(S, "podium", "Podium", 32); let top = order.compactMap { agent($0) }.filter { $0.climb == nil && !$0.leaving }.prefix(3); S.podium = top.map { ($0.id, $0.name) }; S.star = top.first?.id ?? -1; S.now = top.first.map { "\($0.name) wins!" } ?? ""
            for (k, a) in top.enumerated() { let q = v.at([0, -0.85, 0.85][k], 0), front = v.at([0, -0.85, 0.85][k], 0.62), high = [0.52, 0.36, 0.24][k]; a.belays = nil; a.harness = false; a.task = ["Winner!", "Second place", "Third place"][k]; free(a)
                a.todo = [.walk(front.x, front.z, 0.2), .run { s, a in let y = s.nav.floor(q.x, q.z); a.todo.insert(.glide((a.x, y, a.z), (q.x, y + high, q.z), v.facing, max(0.7, hypot(a.x - q.x, a.z - q.z) / 1.25), "walk", 0), at: 0) }, .lead { s, a in S.ready.insert(1000 + k); a.speed = 0; a.yaw += turnBetween(a.yaw, v.facing) * 0.15; s.strike(a, "podium\(k)"); return S.phase != "podium" || S.over }, .run { s, a in let y = s.nav.floor(a.x, a.z); a.todo.insert(.glide((a.x, y + high, a.z), (front.x, y, front.z), v.facing, 0.6, "walk", 0), at: 0) }, .run { _, a in a.lift = nil }] }
        }, wait(24) { [unowned S] in S.podium.indices.allSatisfy { S.ready.contains(1000 + $0) } }] + (0..<4).flatMap { k in [Script.once { [unowned self, unowned S] in confetti(S); clap(S, 5); if k == 1, let n = S.podium.first?.name { snap("\(n) wins the \(S.def.name)", V3(v.x, 1.6, v.z), 6) } }, Script.pause(3.6)] } + [done(S), Script.once { [unowned self, unowned S] in S.shut = []; closing(S, "open", "Well climbed, everybody", clamp(Sim.shut - 34 - gym.minute, 3, 15)) }, done(S)]
    }

    // ---------------------------------------------------------------- people
    func strike(_ a: Agent, _ clip: String) { if a.clip != clip { a.clip = clip; a.clipT = 0 } }
    /// Somebody who isn't a customer, on their way in from the street.
    func perform(_ look: String, _ name: String, _ part: String) -> Agent { let d = Gym.door.outside, a = Agent(id: nextID, name: name, look: look, x: d.x + 6, z: d.z + 0.3); nextID += 1; a.part = part; a.pace = 1.3; a.yaw = -.pi / 2; agents.append(a); return a }
    private func entrance(_ x: Double, _ z: Double, _ way: Double) -> [Act] { let d = Gym.door; return [.walk(d.outside.x, d.outside.z - 0.6, 0.5), .walk(d.inside.x, d.inside.z, 0.5), .walk(x, z, 0.15), .slip(x, z, way, 0.4)] }
    /// Everybody off this wall, please.
    func clearWall(_ id: Int) { for a in agents { if let c = a.climb, c.wall == id { c.bail() } else if a.climb == nil, a.belays == nil, a.hold?.hasPrefix("\(id)/") == true, !a.todo.isEmpty { free(a); a.todo = []; a.path = [] } } }
    func wallFree(_ id: Int) -> Bool { !agents.contains { $0.climb?.wall == id } }
    /// Straight on to a route, whoever else is waiting.
    private func put(_ a: Agent, on w: PlacedWall, _ r: Route, able: Double, by mate: Agent?, _ tune: (Climb) -> Void) -> Climb {
        let f = w.frame, c = Climb(wall: w, route: r, ability: able), auto = c.kind == .auto, b = f.stand(r.at, auto ? 0.86 : 0.62), key = "\(w.id)/\(r.lane)"; c.climber = a.id; c.most = 1; c.onShow = true; c.boost = 0.6; tune(c); a.belays = nil; a.path = []; free(a); a.harness = c.kind != .free
        let start: [Act] = [.run { s, a in s.taken[key] = a.id; a.hold = key }, .walk(b.x, b.z, 0.1), .slip(b.x, b.z, f.facing, 0.3)]; a.todo = start
        switch c.kind { case .free: c.go(.chalkup, 2.6); a.todo.append(mount(c, w.id, r.id)); case .auto: if !c.waiting { c.go(.clipin, 6) }; a.todo.append(mount(c, w.id, r.id)); default: c.go(.tiein, 6.5); if let m = mate { m.harness = true; m.todo = []; m.path = []; free(m); call(m, to: c, for: a); together(a, c, w.id, r.id) } }
        return c
    }
    /// How a climb by one of the competitors went.
    func scored(_ a: Agent, _ c: Climb) { guard let S = show, S.phase == "qualifying", S.scores[a.id] != nil else { return }; S.scores[a.id]! += c.topped ? 100 + c.route.grade * 40 : 10 + Double(c.step); if c.topped, dice.chance(0.4) { clap(S, 2.5) } }

    /// What somebody with a ticket does next. False if they'd just like to be an ordinary customer for a bit.
    func nightOut(_ S: Show, _ a: Agent, _ p: Person) -> Bool {
        if a.leaving { return false }; if S.photos.contains(a.id) { photo(S, a); return true }
        if S.entrants.contains(a.id) { return compete(S, a, p) }
        guard S.watched, S.venue != nil else { return drift(a, p) }
        if S.chatty, a.bladder > 0.85 || a.thirst > 0.85 && !gym.providing("water").isEmpty || S.phase == "doors" && a.hunger > 0.75 { return false }
        if S.phase == "photos", S.snapped.contains(a.id) || (S.places[a.id] ?? 99) > 16 { return drift(a, p) }
        return watch(S, a) ? true : drift(a, p)
    }
    private func drift(_ a: Agent, _ p: Person) -> Bool { if !a.climbing, a.tried["shoes"] == nil { a.tried["shoes"] = 1; if p.shoes || p.ability > 2 { change(a, climbing: true); return true } }; if !a.climbing { return rest(a, p) }; return false }
    /// A place to stand, and something to look at.
    private func watch(_ S: Show, _ a: Agent) -> Bool {
        guard let v = S.venue else { return false }; let taken = Set(S.places.filter { agent($0.key) != nil }.values); guard let i = S.places[a.id] ?? S.seats.indices.first(where: { !taken.contains($0) }) else { return false }; S.places[a.id] = i; let q = S.seats[i], late = dice.range(0, 0.7), keen = a.id % 9 > 0
        if hypot(q.x - a.x, q.z - a.z) > 0.6 { a.missed += 1; if a.missed > 12 { S.places[a.id] = nil; return false } } else { a.missed = 0 }; a.task = S.phase == "photos" ? "Queuing for a photo" : "Here for \(S.name)"
        a.todo = [.walk(q.x, q.z, 0.25), .lead { [weak S] s, a in
            guard let S, s.show === S, S.watched, !S.photos.contains(a.id), a.belays == nil, !(S.phase == "photos" && (S.snapped.contains(a.id) || i > 16)), !(S.chatty && (a.bladder > 0.95 || S.phase == "doors" && a.thirst > 0.95)), !(S.entrants.contains(a.id) && s.due(S, a)) else { a.beat = nil; return true }
            a.speed = 0; var look = (v.x - v.nx, v.z - v.nz); if let st = s.agent(S.star), S.live { look = (st.x, st.z) }; a.task = S.phase == "photos" ? "Queuing for a photo" : "Here for \(S.name)"
            if S.cheer > s.time + late { a.beat = nil; s.strike(a, "cheer0") } else if S.playing { if keen { a.beat = S.bar + Double(a.id % 4) * 2; s.strike(a, "dance\(a.id % 5)") } else { a.beat = nil; s.strike(a, "spectate\(a.id % 4)") } } else if S.laugh > s.time + late * 0.4 { a.beat = nil; s.strike(a, a.id % 2 == 0 ? "cheer0" : "talk2") }
            else if S.chatty { a.beat = nil; s.strike(a, "talk\((Int(s.time / 5) + a.id) % 3)"); if let b = s.agents.first(where: { $0 !== a && $0.climb == nil && $0.speed < 0.1 && hypot($0.x - a.x, $0.z - a.z) < 1.4 }) { look = (b.x, b.z) } } else { a.beat = nil; s.strike(a, "spectate\(a.id % 4)") }
            a.yaw += turnBetween(a.yaw, atan2(look.0 - a.x, look.1 - a.z)) * 0.08; return false
        }]; return true
    }
    private func photo(_ S: Show, _ a: Agent) {
        guard let v = S.venue, let g = agent(S.guest) else { S.photos = [nil, nil]; return }; let side = S.photos[0] == a.id ? 0.62 : -0.62, x = g.x + v.nz * side, z = g.z - v.nx * side; a.task = "Getting a photo"; let home = (S.places[a.id].map { S.seats[$0] }) ?? S.seats.last
        a.todo = [.walk(x, z, 0.15), .slip(x, z, v.facing, 0.3), .pose("selfie0", 4.2)] + (dice.chance(0.4) ? [.run { _, a in a.face(g.x, g.z) }, .pose("highfive0", 1.9)] : []) + [.run { s, a in a.happy += 0.05; for k in 0..<2 where S.photos[k] == a.id { S.photos[k] = nil } }] + (home.map { [.walk($0.x, $0.z, 0.3)] } ?? [])
    }
    /// Somewhere they ought to be, other than watching.
    private func due(_ S: Show, _ a: Agent) -> Bool { S.racing.contains(a.id) || S.phase == "qualifying" && S.def.format == "comp" && S.until - gym.minute > (S.def.id.hasPrefix("lead") ? 55 : 14) }
    private func compete(_ S: Show, _ a: Agent, _ p: Person) -> Bool {
        a.energy = max(a.energy, 0.6); a.climbing = true; a.left = max(a.left, 300); if S.racing.contains(a.id) { a.todo = [.pose("idle1", 1)]; return true }; guard S.def.format == "comp", due(S, a) else { if S.phase == "open" { return false }; if S.phase == "doors" { a.task = "Warming up"; a.todo = [.pose("stretch\(a.id % 4)", 6)]; if S.places[a.id] != nil || a.turns > 0 { return watch(S, a) || rest(a, p) }; a.turns += 1; if let (o, i) = spot("warmup", near: a) { use(a, o, i, clip: "stretch\(a.id % 4)", secs: 9, task: "Warming up") }; return true }; return watch(S, a) || rest(a, p) }
        // a rest between goes, which is also when they'll hold somebody else's rope
        if a.turns % 2 == 1 { a.turns += 1; a.task = "Watching"; a.todo = [.pose("spectate\(a.id % 4)", dice.range(5, 10))]; return true }
        let want = S.def.id.hasPrefix("lead") ? "lead" : "boulder", drop = S.def.id.hasPrefix("drop"); var l: [(PlacedWall, Route)] = [], w: [Double] = []
        for q in gym.walls where q.def.discipline == want && q.closed == nil && !blocked(q) && q.def.room != true && (!drop || q.def.landing != nil) { for r in q.routes where r.broken == nil && taken["\(q.id)/\(r.lane)"] == nil { let gap = r.grade - p.ability; l.append((q, r)); w.append(exp(-pow((gap + 0.4) / 1.6, 2)) * (a.done.contains(r.id) ? 0.1 : 1) + 0.01) } }
        guard !l.isEmpty else { a.task = "Watching"; a.todo = [.pose("spectate\(a.id % 4)", 6)]; return true }; let (q, r) = dice.pick(l, weights: w); a.turns += 1; if want == "lead" { rope(a, p, q, r, with: nil, swaps: 0); a.turns -= a.turns % 2 == 1 ? 0 : 1; return true }
        let f = q.frame, b = f.stand(r.at), c = Climb(wall: q, route: r, ability: p.ability), key = "\(q.id)/\(r.lane)"; free(a); taken[key] = a.id; a.hold = key; a.task = "Qualifying on \(r.name)"; c.most = 2; c.haste = 0.9; c.go(.chalkup, 2.6); a.todo = [.walk(b.x, b.z, 0.1), .slip(b.x, b.z, f.facing, 0.3), mount(c, q.id, r.id)]; return true
    }

    // ---------------------------------------------------------------- how it went
    private func finishShow(_ S: Show) {
        S.over = true; S.script.stop(); show = nil; Gym.stage = []; relay(); changed.insert("show"); changed.insert("song"); parts(S); if let i = gym.bookings.firstIndex(where: { $0.id == S.booking }) { gym.bookings[i].done = true }
        let d = S.def, routes = gym.walls.flatMap(\.routes), q = routes.isEmpty ? 0.3 : routes.reduce(0) { $0 + $1.quality * (0.5 + $1.freshness(gym.day) * 0.5) } / Double(routes.count), seats = gym.providing("spectate").reduce(0) { $0 + ($1.def.capacity ?? 0) }, fed = !gym.providing("pizza").isEmpty || !gym.providing("food").isEmpty
        let easy: Double = 0.8 + min(0.2, seats * 0.012) + (gym.providing("toilet").isEmpty ? -0.1 : 0.08) + (fed ? 0.08 : 0), comfort = clamp(easy - gym.floor * 0.2, 0.3, 1.1), rating = clamp((0.5 + q * 0.5) * comfort * dice.range(0.92, 1.1), 0.1, 1)
        let novel = gym.nights.last[d.id].map { clamp(Double(gym.day - $0) / 28, 0.15, 1) } ?? 1; gym.nights.last[d.id] = gym.day; let base = d.rep * (rating - 0.32) * 1.6, rep = base > 0 ? base * novel : base; fame(rep); gym.tally["night:" + d.id, default: 0] += 1; if d.id.hasPrefix("guest") { gym.tally["pro", default: 0] += 1 }; if d.big { gym.bigNights += 1; give(1) }
        var joined = 0; if d.big {
            boost("night", "Buzz from \(S.name)", 6, 1 + 0.28 * rating * novel); let room = clamp(1 - Double(gym.members) / (Content.shared.arch.catchment * (0.45 + gym.rep * 0.14)), 0, 1)
            for id in S.crowd { if let a = agent(id), let p = person(a.person), p.pass == .none, dice.chance(0.2 * rating * room * novel) { edit(a.person) { $0.pass = .member; $0.since = gym.day; $0.weekly = clamp(dice.bell(2, 0.7), 0.7, 4.5) }; gym.today.joined += 1; joined += 1; pops.append((a.x, a.y + 2.1, a.z, "New member!")) } }
        }
        for a in agents where a.night { a.left = min(a.left, dice.range(2, 24)); a.beat = nil; if a.climb == nil, a.belays == nil, case .lead = a.todo.first { a.cheer = 0 } }
        let won = S.podium.first.map { " Winner: \($0.name)." } ?? "", fell = d.id == "drop_night" ? agents.filter { $0.night }.randomElement(using: &dice).map { " Best fall: \($0.name), for \(dice.pick(["a full turn, a scream and a wave to their mum", "apologising on the way down", "keeping hold of the hold", "landing exactly like a dropped lasagne", "finishing their sentence in mid-air"]))." } ?? "" : ""
        tell(rating > 0.5 ? .good : .warn, "\(S.name): \(Int((rating * 100).rounded()))% rating", "\(S.tickets) people came. Reputation \(rep >= 0 ? "+" : "")\(String(format: "%.2f", rep)).\(won)\(fell)\(joined > 0 ? " \(joined) of the crowd joined up." : "")\(S.act.map { " " + $0.after } ?? "")")
    }
    /// The famous ones say goodbye.
    private func parts(_ S: Show) { for id in S.players { if let a = agent(id), a.climb == nil { a.lift = nil; a.beat = nil; a.kit = nil; a.belays = nil; if a.task != "Leaving" { a.todo = [.pose("wave0", 3)] + off(a) } } } }
}
