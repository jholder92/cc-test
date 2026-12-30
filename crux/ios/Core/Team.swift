import Foundation

/// The people who work here. Skill is how good their work is, energy is how fresh they are, and mood is how they feel about the job: it drifts towards the sum of the reasons below, and happy people simply get more done.
public struct Trait: Identifiable {
    public let id: String, name: String, desc: String
    public static let all = [
        Trait(id: "hardworking", name: "Hard-working", desc: "Gets through work 15% quicker"),
        Trait(id: "friendly", name: "Friendly", desc: "People enjoy talking to them"),
        Trait(id: "creative", name: "Creative", desc: "Sets better routes"),
        Trait(id: "meticulous", name: "Meticulous", desc: "Cleaning and checks are more thorough"),
        Trait(id: "ambitious", name: "Ambitious", desc: "Learns faster, and expects a bit more pay"),
        Trait(id: "laidback", name: "Laid-back", desc: "Not much gets to them. Works a bit slower"),
        Trait(id: "crusher", name: "Crusher", desc: "Climbs hard, and sets more hard routes"),
    ]
    public static func of(_ id: String) -> Trait? { all.first { $0.id == id } }
    /// A couple of things about somebody new.
    static func some(_ role: String, _ dice: inout Dice) -> [String] {
        let fits = all.map(\.id).filter { role == "setter" || !["creative", "crusher"].contains($0) }; var o: [String] = []
        if dice.chance(0.75) { o.append(dice.pick(fits)) }; if dice.chance(0.25) { let t = dice.pick(fits); if !o.contains(t) { o.append(t) } }; return o
    }
}
public enum Ask: String { case pay, rest, tired, clash }
/// One of the reasons for somebody's mood.
public struct Feeling: Identifiable { public let id: String, v: Double, text: String, ask: Ask? }
/// How well two of the team get on, from -1 to 1.
public struct Bond: Codable { public var a: Int, b: Int, v: Double }

public extension Worker {
    func `is`(_ t: String) -> Bool { traits.contains(t) }
    var first: String { String(name.split(separator: " ").first ?? "") }
    /// What somebody this good would be paid elsewhere, and what this one hopes for.
    func rate(_ k: Double) -> Double { (Content.role(role).baseSalary * (0.72 + k * 0.6)).rounded() }
    var hopes: Double { (rate(skill) * (self.is("ambitious") ? 1.05 : 1)).rounded() }
    var training: Bool { away >= 0 }
    var courseCost: Double { 500 + (skill * 6).rounded() * 125 }
    /// Somebody on a part day comes in a little early.
    func due(_ minute: Double) -> Bool { shift == "late" ? minute >= Worker.lateIn - 10 : shift != "early" || minute < Worker.earlyOut }
    static let lateIn = 870.0, earlyOut = 900.0
    func with(_ o: Worker) -> Bool { shift == "all" || o.shift == "all" || shift == o.shift }
}

public extension Gym {
    var staffSeats: Int { objects.reduce(0) { $0 + ($1.def.provides.contains("staffrest") ? $1.def.spots.count : 0) } }
    /// Whoever is in charge.
    var boss: Worker? { team.filter { $0.role == "manager" && !$0.training }.max { $0.skill < $1.skill } }
    func bond(_ a: Int, _ b: Int) -> Double { life.bonds.first { $0.a == min(a, b) && $0.b == max(a, b) }?.v ?? 0 }
    /// Friends first, then the people they can't stand.
    func bonds(_ w: Worker) -> [(Worker, Double)] { team.filter { $0.id != w.id }.map { ($0, bond(w.id, $0.id)) }.filter { abs($0.1) >= 0.45 }.sorted { $0.1 > $1.1 } }
    /// Everything behind somebody's mood, biggest first. What's left over is an ordinary day at work.
    func feelings(_ w: Worker) -> [Feeling] {
        var o: [Feeling] = []; func add(_ id: String, _ v: Double, _ text: String, _ ask: Ask? = nil) { o.append(Feeling(id: id, v: v < 0 && w.is("laidback") ? v * 0.6 : v, text: text, ask: ask)) }
        let hopes = w.hopes, k = w.wage / hopes - 1, gap = "£\(Int(abs(hopes - w.wage).rounded()))"
        if k < -0.03 { add("pay", max(-0.34, k * 1.3 - 0.04), "Paid \(gap) a day under the going rate", .pay) } else if k > 0.03 { add("pay", min(0.12, k * 1.2), "Paid \(gap) a day over the going rate") } else { add("pay", 0, "Paid fairly") }
        if staffSeats == 0 { add("rest", -0.16, "Nowhere to sit down for a break", .rest) } else if w.stood > w.sat { add("rest", -0.11, "The staff table was full at break time", .rest) } else { add("rest", 0.1, "Proper breaks at the staff table") }
        if w.worn > 0.25 { let much = clamp((w.worn - 0.25) * 1.8, 0, 1); add("tired", -0.08 - 0.16 * much, w.worn > 0.55 ? "Worn out for most of the day" : "Tired for a good part of the day", .tired) }
        let near = bonds(w).filter { w.with($0.0) }, pals = near.filter { $0.1 > 0 }, foes = near.filter { $0.1 < 0 }
        if let p = pals.first { add("pals", min(0.1, Double(pals.count) * 0.06), "Works with a friend, \(p.0.name)") }; if let f = foes.last { add("clash", max(-0.2, Double(foes.count) * -0.12), "Doesn’t get on with \(f.0.name)", .clash) }
        if w.role != "manager", let b = boss { add("boss", 0.03 + b.skill * 0.07, "\(b.name) is a good manager") }; if has("r_hr") { add("career", 0.06, "Can see a career here") }
        let pride = clamp((rep - 2) * 0.03, -0.04, 0.09); if pride > 0.015 { add("gym", pride, "Proud to work here") } else if pride < -0.015 { add("gym", pride, "Hoping the gym makes a name for itself") }
        return o.sorted { abs($0.v) > abs($1.v) }
    }
    /// Where somebody's mood is heading if nothing changes.
    func moodAhead(_ w: Worker) -> Double { clamp(0.64 + feelings(w).reduce(0) { $0 + $1.v }, 0, 1) }
    /// The one thing they'd ask for, if there is one.
    func asks(_ w: Worker) -> Feeling? { w.training ? nil : feelings(w).first { $0.ask != nil && $0.v <= -0.07 } }
    /// The two who get on worst and still share a shift.
    var worstPair: (Worker, Worker)? { life.bonds.filter { $0.v <= -0.45 }.sorted { $0.v < $1.v }.lazy.compactMap { q in if let a = team.first(where: { $0.id == q.a }), let b = team.first(where: { $0.id == q.b }), a.with(b) { return (a, b) }; return nil }.first }
    /// What a course adds, in words that fit the job.
    static func gain(_ role: String, _ from: Double, _ to: Double) -> String {
        let n = max(1, Int(((1.45 - from * 0.7 - 0.14) / (1.45 - to * 0.7 - 0.14) * 100 - 100).rounded())); switch role { case "reception": return "\(n)% quicker at checking people in"; case "cafe": return "\(n)% quicker at making drinks"; case "chef": return "\(n)% quicker at making pizza"; case "retail": return "\(n)% quicker at the till"; case "cleaner": return "\(n)% more cleaning done"; case "maintenance": return "\(n)% more mended and checked"; case "setter": return "\(n)% quicker at setting, and better routes"; case "manager": return "Everybody gets a little more done"; default: return "\(n)% more out of every class" }
    }
}

extension Sim {
    /// How long things take next to an ordinary worker, leaving out skill and mood: tiredness, what they're like, and whether anybody is in charge.
    func toil(_ w: Worker) -> Double { let b = w.role == "manager" ? nil : gym.boss; var k = 1 + 0.22 * w.tired; if w.is("hardworking") { k *= 0.87 }; if w.is("laidback") { k *= 1.05 }; if let b { k /= 1.03 + b.skill * 0.05 }; return k }
    /// Work is tiring.
    func tire(_ a: Agent, _ dt: Double) {
        guard isOpen, !a.resting, let i = gym.team.firstIndex(where: { $0.id == a.worker }) else { return }; let w = gym.team[i]
        gym.team[i].tired = min(1, w.tired + dt * 0.0011 * (w.is("laidback") ? 0.8 : 1)); gym.team[i].hours += dt; if w.tired > 0.62 { gym.team[i].flagging += dt }
    }
    /// Nobody puts the kettle on while there's a line at their desk.
    private func needed(_ a: Agent) -> Bool { guard let h = a.hold, ["At the counter", "Making pizza"].contains(a.task), let id = Int(h.split(separator: "/").first ?? ""), let o = gym.objects.first(where: { $0.id == id }) else { return false }; return (lines[id]?.count ?? 0) > 1 && staffed(o).count < 2 }
    /// Off for a sit down, if it's time for one.
    func takeBreak(_ a: Agent, _ w: Worker) -> Bool {
        guard gym.minute > Sim.open + 45, gym.minute < Sim.shut - 60, w.tired > 0.85 || w.tired > 0.55 && dice.chance(0.05), !needed(a) else { return false }; a.resting = true
        let over: (Double, Bool) -> (Sim, Agent) -> Void = { k, sat in { s, a in a.resting = false; if let i = s.gym.team.firstIndex(where: { $0.id == w.id }) { s.gym.team[i].tired = k; if sat { s.gym.team[i].satToday += 1 } else { s.gym.team[i].stoodToday += 1 } } } }
        if let (o, i) = spot("staffrest", near: a) { use(a, o, i, clip: dice.chance(0.5) ? "sit0" : "sit1", secs: 22, task: "On a break", then: over(0.1, true)); return true }
        free(a); stroll(a, "On a break, standing up", "phone0"); a.todo.append(.pose("phone0", 6)); a.todo.append(.run(over(0.35, false)))
        if gym.day - (gym.life.asked["breaks"] ?? -9) >= 4 { gym.life.asked["breaks"] = gym.day; tell(.warn, "\(w.name) had nowhere to sit", gym.staffSeats > 0 ? "The staff table was full at break time. Another one would sort it." : "People get tired and slow down. A staff table gives them a proper break. It’s under Staff in Build.", x: a.x, z: a.z) }
        return true
    }
    /// Anybody whose hours have come round, and who isn't here or on a course.
    func clockIn() { guard gym.minute < Sim.shut - 60 else { return }; for w in gym.team where w.shift == "late" && !w.training && w.due(gym.minute) && !agents.contains(where: { $0.worker == w.id }) { arrive(w) } }
    /// Some people simply click. It never changes and it can't be seen, only noticed.
    static func chemistry(_ a: Worker, _ b: Worker) -> Double {
        let p = Double(min(a.id, b.id)), q = Double(max(a.id, b.id)), h = sin(p * 127.1 + q * 311.7) * 43758.5453, r = (h - h.rounded(.down)) * 2 - 0.85; func both(_ t: String) -> Double { (a.is(t) ? 1 : 0) + (b.is(t) ? 1 : 0) }
        var c = r * 0.75 + both("friendly") * 0.3; if both("ambitious") == 2 { c -= 0.5 }; if both("meticulous") > 0 && both("laidback") > 0 { c -= 0.45 }; if both("hardworking") > 0 && both("laidback") > 0 { c -= 0.2 }; if both("laidback") == 2 { c += 0.4 }; return clamp(c, -1, 1)
    }
    /// Close of play: how today went becomes how they feel about it.
    func teamDaily() {
        for i in gym.team.indices { gym.team[i].days += 1; if gym.team[i].training { continue }
            if gym.team[i].satToday + gym.team[i].stoodToday > 0 { gym.team[i].sat = gym.team[i].satToday; gym.team[i].stood = gym.team[i].stoodToday }; if gym.team[i].hours > 60 { gym.team[i].worn = clamp(gym.team[i].flagging / gym.team[i].hours, 0, 1) }
            gym.team[i].satToday = 0; gym.team[i].stoodToday = 0; gym.team[i].hours = 0; gym.team[i].flagging = 0; gym.team[i].tired *= 0.3
            let w = gym.team[i]; gym.team[i].mood = clamp(w.mood + (gym.moodAhead(w) - w.mood) * 0.22, 0.05, 1); gym.team[i].skill = min(1, w.skill + (w.is("ambitious") ? 0.005 : 0.003)) }
        for (i, a) in gym.team.enumerated() { for b in gym.team[(i + 1)...] where !a.training && !b.training { let was = gym.bond(a.id, b.id), v = clamp(a.with(b) ? was + (Sim.chemistry(a, b) - was) * 0.09 : was * 0.985, -1, 1); setBond(a.id, b.id, v)
            if was < 0.45 && v >= 0.45 { post(gym.name, "\(a.name) and \(b.name) have started a very competitive lunchtime chess league.") }
            if was > -0.45 && v <= -0.45 { tell(.warn, "\(a.name) and \(b.name) aren’t getting on", "Different hours would keep the peace. It’s in Team.") } } }
        let here = Set(gym.team.map(\.id)); gym.life.bonds = gym.life.bonds.filter { here.contains($0.a) && here.contains($0.b) }
        if gym.day > 3, let w = gym.team.first(where: { $0.mood < 0.25 }), dice.chance(0.2) { let why = gym.feelings(w).first { $0.v < 0 }?.text; gym.team.removeAll { $0.id == w.id }; tell(.bad, "\(w.name) has quit", (why.map { $0 + ". " } ?? "") + "You can see what’s bothering people in Team.") }
    }
    func setBond(_ a: Int, _ b: Int, _ v: Double) { let p = min(a, b), q = max(a, b); if let i = gym.life.bonds.firstIndex(where: { $0.a == p && $0.b == q }) { gym.life.bonds[i].v = v } else { gym.life.bonds.append(Bond(a: p, b: q, v: v)) } }

    // ---------------------------------------------------------------- what you can do about it
    public func pay(_ id: Int, _ wage: Double) { if let i = gym.team.firstIndex(where: { $0.id == id }) { gym.team[i].wage = clamp(wage.rounded(), 40, 600) } }
    public func shift(_ id: Int, _ to: String) { guard let i = gym.team.firstIndex(where: { $0.id == id }) else { return }; gym.team[i].shift = to; let w = gym.team[i]; if !w.training, isOpen, w.due(gym.minute), gym.minute < Sim.shut - 60, !agents.contains(where: { $0.worker == id }) { arrive(w) } }
    public func trainCost(_ w: Worker) -> Double { (w.courseCost * (gym.has("r_hr") ? 0.75 : 1)).rounded() }
    /// Two days away, and better at the job afterwards.
    @discardableResult public func train(_ id: Int) -> Bool {
        guard let i = gym.team.firstIndex(where: { $0.id == id }), !gym.team[i].training, gym.team[i].skill < 0.95, can(trainCost(gym.team[i])) else { return false }
        spend("Training", trainCost(gym.team[i])); gym.team[i].course = "skills"; gym.team[i].away = gym.day + 2; gym.team[i].mood = min(1, gym.team[i].mood + 0.08); if let a = agents.first(where: { $0.worker == id }) { goHome(a) }; changed.insert("team"); return true
    }
    /// The button beside a problem.
    public func remedy(_ w: Worker) -> (label: String, done: String, go: () -> Void)? {
        guard let f = gym.asks(w), let ask = f.ask else { return nil }
        switch ask {
        case .pay: let n = w.hopes; return ("Pay £\(Int(n)) a day", "\(w.name) is on £\(Int(n)) a day now", { [self] in pay(w.id, n) })
        case .rest: return nil
        case .tired: guard w.shift == "all" else { return nil }; let mates = gym.team.filter { $0.role == w.role && $0.id != w.id }, to = mates.contains { $0.shift == "early" } && !mates.contains { $0.shift == "late" } ? "late" : "early"; return ("Shorter day", "\(w.first) works \(to == "early" ? "until three" : "from half past two") now, on the same pay", { [self] in shift(w.id, to) })
        case .clash: guard let o = gym.bonds(w).last?.0 else { return nil }; return ("Different hours", "\(w.first) has mornings and \(o.first) has evenings", { [self] in shift(w.id, "early"); shift(o.id, "late") })
        }
    }
}
