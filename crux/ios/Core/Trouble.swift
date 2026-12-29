import Foundation

/// The things that go wrong in a big way: one at a time, and not often. The T. rex has a file of its own; the rest are here.
/// Each is a script that moves the numbers along, and the 3D view draws whatever is in `sim.trouble`.
public enum Disaster: String, CaseIterable, Codable, Identifiable { case rex, oil, holds, nado, stink
    public var id: String { rawValue }
    /// The ones that can happen so far.
    public static let ready: [Disaster] = allCases
    public var name: String { switch self { case .rex: "T. rex attack"; case .oil: "\(Sim.campaign) protest"; case .holds: "Great Hold Migration"; case .nado: "Chalknado"; case .stink: "Shoe Stink Epidemic" } }
    public var icon: String { switch self { case .rex: "lizard.fill"; case .oil: "megaphone.fill"; case .holds: "figure.run"; case .nado: "tornado"; case .stink: "nose.fill" } }
}
/// What has gone wrong before, and what is still to come.
public struct Wreck: Codable {
    public var last = -99, had: [String] = [], next = "", minute = 0.0, stink = 0, mend = false, plant: Int? = nil, count = 0, eaten = 0
}
/// The choice in the middle of a disaster. Nothing stops while you think, and saying nothing is waiting.
public struct Crisis {
    public struct Pick { public var label: String, detail: String, cost = 0.0, no: String? = nil; var go: (Sim) -> Void }
    public let id: Disaster, title: String, body: String, picks: [Pick]
}
/// A puff of something, or bits flying off something.
public struct Puff { public enum Kind { case chalk, orange, land, smash, mist, chips, step }; public var n: Int, kind: Kind, at: V3, dx = 0.0, dz = 0.0, tints: [F3] = [] }
/// A hold with somewhere to be. The three directions are in the phone's own space: along it, up it and out from it.
public struct Runner {
    public enum At { case wall, drop, land, run, gone }
    public var x: Double, y: Double, z: Double, yaw: Double, vx = 0.0, vy = 0.0, vz = 0.0, pace: Double, at = At.wall, t = 0.0, wait: Double, gait: Double, hold: Hold, tint: F3, box: Int, r: F3, u: F3, n: F3, seed: Double, way = 0
}
public struct Twister {
    public struct Bit { public var hold: Hold, tint: F3, a: Double, y: Double, r: Double }
    public var x: Double, z: Double, yaw = 0.0, v = 0.0, h = 4.6, power = 0.0, spin = 0.0, bits: [Bit] = []
    /// How wide it is at a height, and how far it has bent.
    public func funnel(_ y: Double, _ t: Double) -> (r: Double, x: Double, z: Double) {
        let k = y / h, wide: Double = 0.22 + 1.25 * pow(k, 1.5) + 0.1 * sin(t * 5 + y * 3), bx: Double = sin(t * 1.7 + k * 3.4) * 0.42 * k - sin(yaw) * 0.35 * k, bz: Double = cos(t * 1.35 + k * 2.9) * 0.42 * k - cos(yaw) * 0.35 * k
        return (wide * power, x + bx * power, z + bz * power)
    }
}
public struct Cloud { public var x: Double, z: Double, y: Double, k = 0.0, to = 0.0, seed: Double, mine = false }

/// One thing after another. Each step is called until it says it has finished, and can put more steps in front of what's left.
final class Script {
    private var l: [(Double) -> Bool]; private(set) var t = 0.0
    init(_ l: [(Double) -> Bool]) { self.l = l }
    func now(_ s: [(Double) -> Bool]) { l.insert(contentsOf: s, at: min(1, l.count)) }
    func add(_ s: [(Double) -> Bool]) { l += s }
    /// True once there is nothing left to do.
    func step(_ dt: Double) -> Bool { var d = dt; for _ in 0..<8 { guard let f = l.first else { return true }; t += d; if !f(d) { return false }; if !l.isEmpty { l.removeFirst() }; t = 0; d = 0 }; return l.isEmpty }
    func stop() { l = [] }
    static func pause(_ s: Double) -> (Double) -> Bool { var gone = 0.0; return { gone += $0; return gone >= s } }
    static func once(_ f: @escaping () -> Void) -> (Double) -> Bool { { _ in f(); return true } }
}
/// Something people run away from.
struct Menace { var x: Double, z: Double, alarm = false, near = 6.0, what: String, prey = -1, all = false }

/// Everything about the one that's on. Nothing here is saved: load a game and it has gone.
public final class Trouble {
    public let kind: Disaster; public internal(set) var t = 0.0, note: String, x: Double, z: Double, shut = Set<Int>(), runners: [Runner] = [], twister: Twister?, clouds: [Cloud] = [], crew: [Int] = [], puffs: [Puff] = [], done = false
    var scripts: [Script] = [], over = false, menace: Menace?, verdict: String?, came = 0, count = 0
    public internal(set) var rex: Lizard?; var rexScript: Script?, clearance: Clearance?, laid = -1
    init(_ k: Disaster, _ note: String, _ x: Double, _ z: Double) { kind = k; self.note = note; self.x = x; self.z = z }
    func puff(_ k: Puff.Kind, _ x: Double, _ y: Double, _ z: Double, _ dx: Double = 0, _ dz: Double = 0, _ tints: [F3] = []) { count += 1; puffs.append(Puff(n: count, kind: k, at: V3(x, y, z), dx: dx, dz: dz, tints: tints)); if puffs.count > 40 { puffs.removeFirst() } }
    func run(_ l: [(Double) -> Bool]) { scripts.append(Script(l)) }
}

/// Pay up or wait and see. Each round that goes by without it leaving, the price goes up.
final class Standoff {
    enum State { case waiting, paid, gone }
    struct Round { var title: String, body: String, price: Double, chance: Double, pay: String, payDetail: String, wait: String, waitDetail: String, more: [Crisis.Pick] = [] }
    private(set) var round = -1, state = State.waiting; private var goAt = 1e9, until = 0.0; private let id: Disaster, bill: String, last: Int, long: Double, rounds: (Int) -> Round
    init(_ s: Sim, _ id: Disaster, bill: String, last: Int = 3, long: Double = 120, rounds: @escaping (Int) -> Round) { self.id = id; self.bill = bill; self.last = last; self.long = long; self.rounds = rounds; next(s) }
    private func next(_ s: Sim) {
        round += 1; let r = rounds(round), sure = r.chance >= 1 || round >= last - 1; until = s.time + long; goAt = sure || s.dice.chance(r.chance) ? s.time + s.dice.range(0.4, 0.95) * long : 1e9; let bill = bill
        let pay = Crisis.Pick(label: r.pay, detail: r.payDetail, cost: r.price) { [weak self] s in s.spend(bill, r.price); self?.state = .paid }, hold = Crisis.Pick(label: r.wait, detail: r.waitDetail) { _ in }
        s.ask(Crisis(id: id, title: r.title, body: r.body, picks: [pay] + r.more + [hold]))
    }
    func step(_ s: Sim) -> State { if state == .waiting { if s.time >= goAt { state = .gone } else if s.time >= until { next(s) } }; if state != .waiting { s.settle(id) }; return state }
    func end(_ how: State, _ s: Sim) { state = how; s.settle(id) }
}

public extension Sim {
    static let campaign = "Just Halt Oil", cleaners = "Sole Survivors"
    /// Somebody has picked one. False if there isn't the money for it.
    @discardableResult func pick(_ i: Int) -> Bool { guard let c = crisis, c.picks.indices.contains(i), c.picks[i].no == nil, c.picks[i].cost <= 0 || can(c.picks[i].cost) else { return false }; crisis = nil; changed.insert("crisis"); c.picks[i].go(self); return true }
    /// Why this one can't happen now, if it can't.
    func notNow(_ d: Disaster) -> String? {
        if let t = trouble { return t.kind == d ? "It’s happening now" : "One disaster at a time" }; if let n = never(d) { return n }; if gym.minute < Sim.open + 10 || gym.minute > Sim.shut - 200 { return "Wait until the gym is open, with a few hours left" }
        return d != .stink && gym.bookings.contains { $0.day == gym.day && !$0.done } && gym.minute > 1000 ? "Not on the night of an event" : nil
    }
    /// Start one now. Says why not, if it can't.
    @discardableResult func setOff(_ d: Disaster) -> String? {
        if let n = notNow(d) { return n }; crisis = nil; let ok: Bool; switch d { case .rex: ok = startRex(); case .oil: ok = startOil(); case .holds: ok = startHolds(); case .nado: ok = startNado(); case .stink: ok = startStink() }
        guard ok else { return "There isn’t room for it here" }; gym.life.wreck.had.append(d.rawValue); if gym.life.wreck.had.count > 2 { gym.life.wreck.had.removeFirst() }; gym.life.wreck.last = gym.day; gym.life.wreck.count += 1; changed.insert("trouble"); return nil
    }
    /// What a call-out costs a gym this size.
    func callOut(_ k: Double = 1) -> Double { round50(k * (500 + Double(gym.walls.count) * 90 + Double(gym.objects.count) * 12 + gym.rep * 260)) }
    /// Nobody can climb this one for now.
    func blocked(_ w: PlacedWall) -> Bool { trouble?.shut.contains(w.id) == true || show?.shut.contains(w.id) == true }
}
func round50(_ n: Double) -> Double { (n / 50).rounded() * 50 }

extension Sim {
    func ask(_ c: Crisis) { crisis = c; changed.insert("crisis") }
    func settle(_ d: Disaster? = nil) { if crisis != nil, d == nil || crisis?.id == d { crisis = nil; changed.insert("crisis") } }
    /// Why this one can't happen here, however long you wait.
    func never(_ d: Disaster) -> String? {
        switch d {
        case .rex: gym.walls.contains(where: tasty) ? nil : "There’s nothing here to bite"
        case .oil: gym.walls.isEmpty ? "There are no holds to protest about" : gym.life.wreck.plant != nil ? "Your holds are already plant-based" : nil
        case .holds: movers.isEmpty ? "There are no holds to run away" : nil
        case .nado: gym.walls.isEmpty || gym.objects.count < 3 ? "There’s not enough here to blow about" : nil
        case .stink: gym.objects.isEmpty ? "There’s nothing here to smell" : nil
        }
    }
    private static let plain: Set<String> = ["boulder", "autobelay", "toprope", "lead", "kids"]
    /// Ordinary walls: not the freezer, the pools and pits, or anything with a motor in it.
    func tasty(_ w: PlacedWall) -> Bool { let d = w.def; return Sim.plain.contains(d.discipline) && d.room != true && d.landing == nil && d.tilts == nil && d.game != true && !w.routes.isEmpty }
    /// Is today the day? Not in the first couple of weeks, never twice in three weeks, and not one of the last two.
    func planDisaster() {
        mend(); gym.life.wreck.minute = 0; let w = gym.life.wreck; if w.stink > 0 || gym.day < 12 || gym.day - w.last < 20 { return }
        if gym.bookings.contains(where: { $0.day == gym.day && !$0.done }) || gym.life.challenge?.day == gym.day || !dice.chance(0.06) { return }
        let l = Disaster.allCases.filter { !w.had.contains($0.rawValue) && never($0) == nil && ($0 != .oil || gym.walls.count > 2 && !gym.sponsored("pantagonia")) }; guard !l.isEmpty else { return }
        gym.life.wreck.next = dice.pick(l).rawValue; gym.life.wreck.minute = dice.range(630, 990).rounded()
    }
    func disasterTick() {
        let w = gym.life.wreck; if w.stink > 0, trouble == nil, gym.minute > Sim.open + 20, gym.minute < Sim.shut - 90 { _ = startStink(again: w.stink); return }
        guard w.minute > 0, gym.minute >= w.minute, trouble == nil else { return }; if gym.minute > 1080 { gym.life.wreck.minute = 0; return }
        guard let d = Disaster(rawValue: w.next), visitorsNow >= 5, gym.life.choice == nil, notNow(d) == nil else { return }; gym.life.wreck.minute = 0; setOff(d)
    }
    func stepTrouble(_ dt: Double) {
        guard let T = trouble else { return }; T.t += dt; stepRex(T, dt); for s in T.scripts where s.step(dt) { T.scripts.removeAll { $0 === s } }
        if let m = T.menace, m.alarm { for a in agents where a.flight.isEmpty && startled(a) && (m.all || hypot(a.x - m.x, a.z - m.z) < m.near) { flee(a) } }
        if T.over { T.scripts.forEach { $0.stop() }; T.scripts = []; trouble = nil; changed.insert("trouble"); if crisis?.id == T.kind, !T.done { settle(T.kind) } }
    }

    // ---------------------------------------------------------------- putting it right afterwards
    var brokenWalls: [PlacedWall] { gym.walls.filter { $0.bare == true || $0.routes.contains { $0.broken != nil } } }
    func newHolds(_ l: [PlacedWall]) -> Double { l.reduce(0) { $0 + setCost($1) } }
    /// Somebody has been paid to have it all done by the morning.
    private func mend() {
        guard gym.life.wreck.mend else { return }; gym.life.wreck.mend = false; let l = brokenWalls, w = gym.team.first { $0.role == "setter" }; var n = 0; for q in l { newRoutes(q.id, by: w, quiet: true); gym.jobs.removeAll { $0 == q.id } }
        for i in gym.objects.indices where gym.objects[i].broken { gym.objects[i].broken = false; gym.objects[i].condition = max(gym.objects[i].condition, 0.85); n += 1 }
        let what = [l.isEmpty ? "" : l.count == 1 ? "One wall has brand new routes" : "\(l.count) walls have brand new routes", n == 0 ? "" : n == 1 ? "one thing has been mended" : "\(n) things have been mended"].filter { !$0.isEmpty }; if !what.isEmpty { let s = what.joined(separator: " and "); tell(.good, "Everything is back where it should be", s.prefix(1).uppercased() + s.dropFirst() + ".") }
    }
    /// Queue the lot with your own setters.
    func queueAll(_ l: [Int]) { for id in l { guard let w = gym.walls.first(where: { $0.id == id }), !gym.jobs.contains(id) else { continue }; spend("Holds", setCost(w)); gym.jobs.append(id) } }
    func hurt(_ id: Int, _ f: (inout PlacedWall) -> Void) { if let i = gym.walls.firstIndex(where: { $0.id == id }) { var w = gym.walls[i]; f(&w); gym.walls[i] = w; changed.insert("walls") } }

    // ---------------------------------------------------------------- people, coming and going
    func within(_ x: Double, _ z: Double) -> Bool { x >= 0 && z >= 0 && Gym.owns(Int(x), Int(z)) }
    /// Could this person be frightened out of what they're doing?
    func startled(_ a: Agent) -> Bool { a.visible && a.climb == nil && a.held == nil && a.belays == nil && a.lift == nil && !a.hidden && !a.swim && a.part == nil && within(a.x, a.z) }
    /// Drop everything, run somewhere better, keep an eye on it, and come back when it has gone.
    func flee(_ a: Agent) {
        guard let m = trouble?.menace else { return }; var best: (Double, Double)?, top = -1e9; for _ in 0..<14 { let q = dice.range(0, 2 * .pi), r = dice.range(3.5, 9), x = a.x + sin(q) * r, z = a.z + cos(q) * r; guard within(x, z), nav.open(x, z), let k = nav.at(x, z), nav.cost[k] < 2 else { continue }; let s = min(9, hypot(x - m.x, z - m.z)) - r * 0.25 + (nav.parted(a.x, a.z, x, z) ? -2 : 0); if s > top { top = s; best = (x, z) } }
        guard let to = best else { return }; let x = a.x, z = a.z, yaw = a.yaw, mid: Bool = { if case .walk = a.todo.first { return false }; return a.todo.first != nil }(), brave = dice.chance(0.3); a.path = []; a.happy -= 0.012; if dice.chance(0.45) { pops.append((a.x, a.y + 1.95, a.z, dice.pick(["Eek!", "Nope!", "Run!", "Argh!", "Not today!"]))) }; if dice.chance(0.2) { sound("shout", a) }
        a.rush = true; a.flight = [.walk(to.0, to.1, 0.5), .run { s, a in a.rush = false; if let m = s.trouble?.menace { a.face(m.x, m.z) } }, .wait(brave ? "phone0" : "cower0", 70, { s, a in guard let q = s.trouble?.menace, q.alarm else { return true }; if hypot(a.x - q.x, a.z - q.z) < q.near * 0.75 { return true }; a.face(q.x, q.z); return false }, { s, a, _ in if let q = s.trouble?.menace, q.alarm, hypot(a.x - q.x, a.z - q.z) < q.near { a.flight = []; let back = a.home; s.flee(a); if let b = back { a.home = b; s.homeward(a, b) } } })]
        if mid, a.home == nil { a.home = (x, z, yaw) }; if let b = a.home { homeward(a, b) }
    }
    /// Back to where they were, and exactly how they were facing.
    func homeward(_ a: Agent, _ b: (Double, Double, Double)) { if a.flight.count > 3 { a.flight.removeLast(a.flight.count - 3) }; a.flight += [.walk(b.0, b.1, 0.3), .slip(b.0, b.1, b.2, 0.4), .run { _, a in a.home = nil }] }
    /// People whose hair fits under a hood.
    static let short = ["man0", "man2", "man5", "man6", "man7", "reception/0", "setter/0", "cleaner/0"]
    func bring(_ part: String, _ name: String, _ x: Double, _ z: Double, pace: Double) -> Agent {
        let p = Gym.person(&gym, &dice, age: dice.int(24, 62)), a = Agent(id: nextID, name: name, look: part == "suit" ? dice.pick(Sim.short) : p.look, x: x, z: z); nextID += 1; a.part = part; a.pace = pace; a.yaw = .pi; agents.append(a); trouble?.crew.append(a.id); return a
    }
    func off(_ a: Agent) -> [Act] { let d = Gym.door, s = dice.range(-0.5, 0.5), side = dice.chance(0.5) ? 1.0 : -1.0; return [.run { _, a in a.task = "Leaving"; a.part = a.part.map { $0 == "protest" ? "packed" : $0 } }, .walk(d.inside.x + s, d.inside.z, 0.5), .walk(d.outside.x + s, d.outside.z - 0.6, 0.5), .walk(d.outside.x + side * dice.range(8, 11), d.outside.z + dice.range(0, 0.8), 0.5), .run { _, a in a.visible = false }] }
    func gone(_ T: Trouble) -> Bool { !agents.contains { T.crew.contains($0.id) } }
    /// In a line down the pavement.
    func queueUp(_ i: Int) -> (Double, Double) { let d = Gym.door.outside; return (d.x + 4 + Double(i) * 0.75, d.z + (i % 2 == 0 ? 0.55 : -0.25)) }
    func begin(_ k: Disaster, _ note: String, _ x: Double, _ z: Double) -> Trouble { let T = Trouble(k, note, x, z); trouble = T; kept.append(T); return T }

    // ---------------------------------------------------------------- Just Halt Oil
    var plantCost: Double { round50(900 + Double(gym.walls.reduce(0) { $0 + $1.lanes }) * 42) }
    private func roomy(_ x: Double, _ z: Double, flat: Bool = true) -> Bool { within(x, z) && [(0.0, 0.0), (0.35, 0), (-0.35, 0), (0, 0.35), (0, -0.35)].allSatisfy { nav.open(x + $0.0, z + $0.1) } && (!flat || nav.floor(x, z) < 0.1) }
    /// Loose rows just inside the door, to one side so people can still get in.
    private func pitch(_ n: Int) -> [(Double, Double)] {
        let d = Gym.door.inside; var best: [(Double, Double)] = []
        for out in [1.6, 3, 4.5] { for deep in [1.5, 3, 4.5, 6.5] { for side in [1.0, -1.0] { var got: [(Double, Double)] = []; for row in 0..<3 { for i in 0..<4 where got.count < n { let u = side * (out + Double(i) * 1.05 + Double(row % 2) * 0.45), x = d.x + u, z = d.z - deep - Double(row) * 0.95; if roomy(x, z), let c = nav.at(x, z), nav.cost[c] < 2, !gym.objects.contains(where: { o in o.def.provides.contains("checkin") && hypot(Double(o.x) + o.place.size.w / 2 - x, Double(o.z) + o.place.size.d / 2 - z) < 2.3 }), !nav.parted(d.x, d.z, x, z) { got.append((x, z)) } } }; if got.count > best.count { best = got }; if best.count >= n { return best } } } }
        return best
    }
    private func startOil() -> Bool {
        let d = Gym.door, stand = pitch(5), W = gym.walls.filter { $0.def.room != true && $0.def.landing == nil }.sorted { $0.width * $0.routes.count > $1.width * $1.routes.count }.prefix(5); var sit: [(x: Double, z: Double, w: PlacedWall)] = []
        for w in W { let f = w.frame, n = w.width > 4 ? 2 : 1; var got = 0; for far in [0.9, 1.3, 1.8, 2.4] { for i in 0..<n where got < n && sit.count < 9 { let p = f.stand(Double(w.width) * (Double(i) + 0.5) / Double(n), far); if roomy(p.x, p.z, flat: false), !sit.contains(where: { hypot($0.x - p.x, $0.z - p.z) < 0.9 }) { sit.append((p.x, p.z, w)); got += 1 } } } }
        guard stand.count + sit.count > 2 else { return false }; let T = begin(.oil, "A protest is on its way in", d.outside.x, d.outside.z + 2), total = stand.count + sit.count; tell(.warn, "\(Sim.campaign) are coming up the path", "They’ve brought placards. They’ve brought a flask.", x: T.x, z: T.z); sounds.append(("chant", T.x, T.z))
        for i in 0..<total {
            let q = queueUp(i), a = bring("protest", "Protester", q.0, q.1, pace: dice.range(1.35, 1.6)), seat = i >= stand.count ? sit[i - stand.count] : nil, to = seat.map { ($0.x, $0.z) } ?? stand[i]; a.task = "Protesting"; a.variant = i
            a.todo = [.pose("chant0", 0.3 + Double(i) * 0.3), .walk(d.outside.x + (i % 2 == 0 ? 0.4 : -0.4), d.outside.z - 0.6, 0.5), .walk(d.inside.x, d.inside.z, 0.6), .walk(to.0, to.1, 0.2)]
            let until: (Sim, Agent) -> Bool = { [weak T] _, _ in T?.verdict != nil || T == nil }, after: (Sim, Agent, Bool) -> Void = { [weak T] s, a, _ in let v = T?.verdict ?? "bored"; a.todo = v == "bored" ? [.pose("stretch\(i % 4)", 0.6 + Double(i % 5) * 0.7)] : [.run { _, a in if v == "climb" { a.part = "packed"; a.cheer = 5 } }, .pose("cheer0", 4 + Double(i % 4) * 0.5)]; a.todo += s.off(a) }
            if let s = seat { let c = s.w.frame.stand(Double(s.w.width) / 2, 0.3); a.todo += [.slip(s.x, s.z, atan2(s.x - c.x, s.z - c.z), 0.5), .run { [weak T] sim, a in guard let T else { return }; T.came += 1; if sim.gym.walls.contains(where: { $0.id == s.w.id }) { T.shut.insert(s.w.id) }; a.task = "Sitting very firmly in front of a wall"; for k in 0..<3 { T.puff(.orange, a.x + sim.dice.range(-0.7, 0.7), a.y + 1 + Double(k) * 0.4, a.z + sim.dice.range(-0.7, 0.7)) }; sim.sound("puff", a); sim.gym.floor = min(1, sim.gym.floor + 0.015) }, .wait("floorsit0", 9999, until, after)] }
            else { a.todo += [.slip(to.0, to.1, atan2(d.inside.x - to.0, d.inside.z - to.1), 0.4), .run { [weak T] _, _ in T?.came += 1 }, .wait("chant0", 9999, until, after)] }
        }
        var deal: Standoff!, kind = false; let base = plantCost
        T.run([{ [unowned T] _ in T.came >= min(3, total) || T.t > 60 }, { [unowned self, unowned T] _ in
            T.note = "A sit-in, with a flask"; if let s = stand.first { T.x = s.0; T.z = s.1 }; announce("Could whoever has glued their placard to the vending machine please make themselves known.")
            deal = Standoff(self, .oil, bill: "Holds") { [weak T] n in let odds = [0.35, 0.45, 1][n]
                return Standoff.Round(title: ["\(Sim.campaign) have occupied the gym", "They’ve opened the flask", "They’ve started a second flask"][n], body: ["Climbing holds are made from oil-based plastic, and they’re sitting in front of your walls until something is done about it. Nobody can climb behind them.", "They’ve settled in, and they’ve got sandwiches. The plant-based hold people have noticed you’re in a hurry.", "One of them has put up a tent. Plant-based holds have gone up again."][n], price: round50(base * [1, 1.35, 1.7][n]), chance: odds, pay: "Switch to plant-based holds", payDetail: "Swaps every hold in the gym. They leave delighted, and never come back.", wait: "Wait for them to get bored", waitDetail: n < 2 ? "Free. About a \(Int(odds * 100))% chance they pack up in the next couple of hours." : "Free. The flask is nearly empty, so they’ll be off before long.", more: kind ? [] : [Crisis.Pick(label: "Offer them all a free climb", detail: "Free. About half the time they get hooked and it all ends happily. Otherwise they stay, nicely warmed up.") { s in kind = true; if s.dice.chance(0.5) { T?.verdict = "climb"; deal?.end(.gone, s) } else { s.tell(.warn, "They had a lovely time", "They’re also still protesting, just with chalk on their hands.") } }])
            }; return true
        }, { [unowned self, unowned T] dt in if deal.step(self) == .waiting { if gym.minute > Sim.shut - 50 { deal.end(.gone, self) } else { if dice.chance(dt * 0.07) { sounds.append(("chant", T.x, T.z)) }; return false } }; return true }, { [unowned self, unowned T] _ in
            let end = T.verdict ?? (deal.state == .paid ? "plant" : "bored"); T.verdict = end; T.shut = []; T.note = "They’re packing up"; T.done = true; let p = (Gym.door.inside.x, Gym.door.inside.z - 3)
            switch end {
            case "plant": gym.life.wreck.plant = gym.day; give(1); fame(0.08); boost("plant", "Plant-based holds in the news", 14, 1.08); party(p.0, p.1); tell(.good, "Every hold is now plant-based", "The protest has turned into a round of applause. You earned a golden carabiner."); announce("Our holds are now made from plants. Please do not eat the green route."); post(Sim.campaign, "We asked nicely, we brought a flask, and they actually did it. Plant-based holds! Placards away.", likes: 340)
            case "climb": var n = 0; for i in gym.people.indices where gym.people[i].pass == .none && !gym.people[i].friend && n < 3 { gym.people[i].happy = min(1, gym.people[i].happy + 0.2); n += 1 }; boost("hooked", "Protesters telling their friends", 10, 1.06); tell(.good, "They got hooked", "One of them has asked what a kneebar is. The placards have been left by the door."); post(Sim.campaign, "Today’s action is paused while we work out the purple one in the corner. It’s about the principle.", likes: 210)
            default: fame(-0.05); boost("protest", "Protest in the news", 4, 0.9); tell(.info, "The protest has packed up", "The flask ran out. They may be back one day."); post(Sim.campaign, "A good day’s sitting. The mats are extremely comfortable, which we will be raising separately.", tone: 0, likes: 260)
            }; return true
        }, { [unowned self, unowned T] _ in guard gone(T) || T.t > 700 else { return false }; T.over = true; return true }]); return true
    }

    // ---------------------------------------------------------------- the Great Hold Migration
    /// Walls with something on them that could leave. The ice stays, and so do cracks and the rungs of a campus board.
    var movers: [PlacedWall] { gym.walls.filter { !Rock.special($0.def) && $0.def.style != "rungs" && $0.bare != true && $0.routes.contains { $0.broken == nil } } }
    static let herd = 900.0
    private func startHolds() -> Bool {
        let walls = movers; guard let first = walls.first else { return false }; let q = first.frame.stand(Double(first.width) / 2, 2), T = begin(.holds, "The holds are up to something", q.x, q.z); for w in walls { T.shut.insert(w.id) }
        tell(.warn, "Something is moving on the walls", "One of the jugs just blinked.", x: q.x, z: q.z); sounds.append(("patter", q.x, q.z)); let ids = walls.map(\.id); var to: [Int32] = [], beat = 0.0, told = false
        T.run([{ [unowned self, unowned T] _ in if T.t > 4 { for a in agents { if let c = a.climb, T.shut.contains(c.wall) { c.bail() } } }; return T.t > 2.5 && (T.t > 60 || !agents.contains { a in a.climb.map { T.shut.contains($0.wall) } ?? false }) }, { [unowned self, unowned T] _ in
            // every one of them, just where it was
            let here = gym.walls.filter { ids.contains($0.id) }, tints = Content.shared.holdColors.map { Town.light($0.value) }; var l: [Runner] = []
            for (k, w) in here.enumerated() { let f = w.frame, base = 1.4 + Double(k % 4) * 2.2; for (h, tint, box) in w.loose(tints) {
                let p = f.point(h.u, h.s), o = f.outward(h.u, h.s), v = f.upward(h.u, h.s), n = F3(Float(o.x), Float(o.y), Float(-o.z)), up = F3(Float(v.x), Float(v.y), Float(-v.z)), side = turn(up, n), c = Float(cos(h.rot)), s = Float(sin(h.rot)), u = up * c - side * s
                let wait: Double = base + dice.roll() * 3 + h.s / f.shape.length * 3.4 + h.u / Double(w.width) * 1.8; l.append(Runner(x: p.x, y: p.y, z: p.z, yaw: atan2(o.x, o.z), pace: dice.range(1.9, 3.1) * (h.foot ? 1.12 : 1), wait: wait, gait: dice.roll() * 6, hold: h, tint: tint, box: box, r: turn(u, n), u: u, n: n, seed: dice.roll())) } }
            if Double(l.count) > Sim.herd { let keep = Sim.herd / Double(l.count); l = l.filter { _ in dice.chance(keep) } }; T.runners = l; for w in here { strip(w.id) }
            T.note = "The holds are leaving"; tell(.bad, "The holds have grown legs", "All of them. They’re making for the door.", x: T.x, z: T.z); announce(dice.pick(["Please do not climb on the holds. They are not on the wall.", "Would the purple route kindly come back.", "Mind your feet, everyone. Mind their feet."]))
            for a in agents where startled(a) && a.flight.isEmpty && dice.chance(0.75) { gawp(a) }; to = nav.wayOut(Gym.door.inside.x, Gym.door.inside.z + 0.4); return true
        }, { [unowned self, unowned T] dt in
            if T.t > 130 { return true }; let d = Gym.door, doorZ = d.inside.z + 1.1, street = d.outside.z + 0.3; var left = 0, lead: Runner?, down = false
            for i in T.runners.indices { var q = T.runners[i]; if q.at == .gone { continue }; left += 1; if hop(&q, dt, to, d.inside.x, doorZ, street) { down = true }; if q.at == .land, q.t == 0, q.seed < 0.12 { T.puff(.land, q.x, q.y, q.z) }; if lead == nil, q.at == .run, q.way == 0 { lead = q }; T.runners[i] = q }
            if let q = lead { T.x = q.x; T.z = q.z }; if down, dice.chance(0.4) { sounds.append(("pop", T.x, T.z)) }; if T.t > beat { beat = T.t + 0.55; if lead != nil { sounds.append(("patter", T.x, T.z)) } }
            if !told, T.t > 24 { told = true; post("Somebody outside", "I have just held the door open for about four hundred climbing holds. One of them said thank you.", tone: 0, likes: 2300) }; return left == 0
        }, { [unowned self, unowned T] _ in
            T.runners = []; T.shut = []; T.done = true; fame(-0.03); boost("holds", "The holds left", 3, 0.92); post("Front desk", "To answer everyone at once: yes, all of them. No, we don’t know where. The volumes stayed. We’re very proud of the volumes.", tone: 0, likes: 880)
            let bare = gym.walls.filter { ids.contains($0.id) }, own = newHolds(bare), crew = round50(own * 1.7 + callOut(0.25)), setter = gym.team.contains { $0.role == "setter" }, n = bare.count; T.over = true; if n == 0 { return true }; let list = bare.map(\.id)
            ask(Crisis(id: .holds, title: "Every hold has gone", body: "\(n == 1 ? "Your wall is" : n == 2 ? "Both of your walls are" : "All \(n) of your walls are") bare, so nobody can climb until \(n == 1 ? "it’s" : "they’re") set again. You’ll need new holds, too. The old ones aren’t coming back.", picks: [
                Crisis.Pick(label: "Bring in a setting crew", detail: "New holds and new routes on every wall by the time you open tomorrow.", cost: crew) { s in s.spend("Holds", crew); s.gym.life.wreck.mend = true; s.tell(.info, "A setting crew is coming", "They’ll have every wall ready for the morning.") },
                Crisis.Pick(label: "Your own setters do it", detail: "New holds for everything, and they work through the walls one at a time.", cost: own, no: setter ? nil : "You’d need a route setter for this.") { s in s.queueAll(list); s.tell(.info, "Every wall is in the queue", "Your setters will take them one at a time.") },
                Crisis.Pick(label: "I’ll sort it out myself", detail: "Free for now. Tap a wall and choose new routes when you’re ready.") { _ in }])); return true
        }]); return true
    }
    /// All the holds off one wall.
    private func strip(_ id: Int) { hurt(id) { w in w.bare = true; for j in w.routes.indices { w.routes[j].broken = w.routes[j].holds.indices.filter { !w.routes[j].holds[$0].isVolume } } } }
    /// One hold's next moment: off the wall, over the floor to the door, and away down the pavement. True when it lets go.
    private func hop(_ q: inout Runner, _ dt: Double, _ to: [Int32], _ dx: Double, _ dz: Double, _ street: Double) -> Bool {
        q.t += dt
        switch q.at {
        case .wall: guard q.t > q.wait else { return false }; q.at = .drop; q.t = 0; let k = 0.7 + q.seed * 0.9; q.vx = Double(q.n.x) * k; q.vz = Double(-q.n.z) * k; q.vy = 0.9 + q.seed * 0.8; q.yaw = atan2(Double(q.n.x), Double(-q.n.z)); return true
        case .drop: q.vy -= 9.8 * dt; q.x += q.vx * dt; q.z += q.vz * dt; q.y += q.vy * dt; let g = nav.floor(q.x, q.z); if q.y <= g { q.y = g; if q.vy < -2.5, q.way < 1 { q.vy *= -0.28; q.way = 1 } else { q.at = .land; q.t = 0; q.way = 0 } }
        case .land: if q.t > 0.25 + q.seed * 0.5 { q.at = .run; q.t = 0 }
        case .run:
            let o = (q.seed - 0.5) * 1.5, k = (q.seed * 7).truncatingRemainder(dividingBy: 1) - 0.5; var tx = dx + o * 0.6, tz = dz + 0.9
            if q.way == 0 { if q.z > dz + 0.3 { q.way = 1 } else if let i = nav.at(q.x, q.z), to[i] >= 0, q.z < dz { let j = Int(to[Int(to[i])]); if j != Int(to[j]) { tx = (Double(j % nav.w) + 0.5 + (q.seed - 0.5) * 0.8) * 0.5; tz = (Double(j / nav.w) + 0.5 + k * 0.8) * 0.5 } } }
            else if q.way == 1 { tx = dx + o; tz = street; if q.z > street - 0.5 { q.way = 2 } } else { let s = (q.seed * 13).truncatingRemainder(dividingBy: 1) < 0.6 ? 1.0 : -1.0; tx = q.x + s * 3; tz = street + 0.3 + o * 0.5; if abs(q.x - dx) > 15 + q.seed * 6 { q.at = .gone; return false } }
            let want = atan2(tx - q.x, tz - q.z) + sin(q.t * 2.3 + q.seed * 40) * 0.22; q.yaw += clamp(turnBetween(q.yaw, want), -7 * dt, 7 * dt); let v = q.pace * smooth(q.t / 0.5) * (q.way > 0 ? 1.15 : 1); q.x += sin(q.yaw) * v * dt; q.z += cos(q.yaw) * v * dt; q.gait += v * dt * 13; q.y += (nav.floor(q.x, q.z) - q.y) * min(1, dt * 14)
        case .gone: break
        }
        return false
    }
    /// Everyone who's free stops to look.
    private func gawp(_ a: Agent) {
        let clip = dice.pick(["phone0", "phone0", "cheer0", "spectate0", "cower0"]), long = dice.range(8, 20), yaw = a.yaw, task = a.task; a.path = []; var next = 0.0
        a.flight = [.pose("idle0", dice.range(0.1, 1.6)), .run { s, a in a.task = "Watching the holds leave"; if s.dice.chance(0.5) { s.pops.append((a.x, a.y + 1.95, a.z, s.dice.pick(["What?", "Oh!", "Aww!", "Come back!"]))) } }, .wait(clip, long, { s, a in guard let T = s.trouble, !T.done, !T.runners.isEmpty else { return true }; if s.time > next { next = s.time + 0.4; var d = 1e9; for _ in 0..<24 { let q = T.runners[s.dice.int(0, T.runners.count - 1)]; if q.at == .gone || q.at == .wall { continue }; let e = hypot(q.x - a.x, q.z - a.z); if e < d { d = e; a.yaw = atan2(q.x - a.x, q.z - a.z) } } }; return false }, { _, _, _ in }), .run { _, a in a.yaw = yaw; a.task = task }]
    }

    // ---------------------------------------------------------------- Chalknado
    /// Things it would be unkind to break: without them nobody can get in.
    private static let vital: Set<String> = ["checkin", "checkin_self", "shoehire"]
    private func startNado() -> Bool {
        let ordinary = gym.walls.filter(tasty); guard let from = (ordinary.isEmpty ? gym.walls : ordinary).randomElement(using: &dice) else { return false }; let f = from.frame, a0 = f.stand(Double(from.width) / 2, f.depth - f.base + 1), T0 = nav.nearest(a0.x, a0.z).map(nav.mid) ?? (Gym.door.inside.x, Gym.door.inside.z - 2)
        let T = begin(.nado, "Somebody has dropped a big bag of chalk", T0.0, T0.1); var w = Twister(x: T0.0, z: T0.1), goals: [(x: Double, z: Double, go: () -> Void)] = [], smashed = 0, lost = 0, hit = Set<Int>(), roar = 0.0; let tints = Content.shared.holdColors.map { Town.light($0.value) }
        func reach(_ x: Double, _ z: Double) -> (Double, Double)? { nav.nearest(x, z).map(nav.mid) }
        let things = gym.objects.filter { o in !o.broken && !o.def.spots.isEmpty && !o.def.provides.contains { Sim.vital.contains($0) } }.shuffled(using: &dice), nT = min(things.count, Int(clamp((Double(things.count) * 0.2).rounded(), 2, 9))), nW = min(ordinary.count, max(1, Int((Double(ordinary.count) * 0.4).rounded())), 4)
        for o in things.prefix(nT) { let s = o.place.size, x = Double(o.x) + s.w / 2, z = Double(o.z) + s.d / 2; if let p = reach(x, z) { goals.append((p.0, p.1, { [unowned self, unowned T] in guard let i = gym.objects.firstIndex(where: { $0.id == o.id }) else { return }; gym.objects[i].broken = true; gym.objects[i].condition = min(gym.objects[i].condition, 0.25); smashed += 1; changed.insert("objects"); sounds.append(("crash", x, z)); T.puff(.smash, x, 0.9, z, 0, 0, [tints[0], tints[3 % tints.count], tints[6 % tints.count]]) })) } }
        for q in ([from] + ordinary.filter { $0.id != from.id }.shuffled(using: &dice)).prefix(max(1, nW)) where tasty(q) { for k in q.width > 3 ? [0.28, 0.72] : [0.5] { let f = q.frame, u = Double(q.width) * k, b = f.stand(u, f.depth - f.base + 0.7); if let p = reach(b.x, b.z) { goals.append((p.0, p.1, { [unowned self, unowned T] in
            var out: [F3] = [], fling: [Twister.Bit] = []; hurt(q.id) { w in w.condition = max(0.3, w.condition - 0.08); for j in w.routes.indices { var b = w.routes[j].broken ?? []; for (i, h) in w.routes[j].holds.enumerated() where !h.isVolume && !b.contains(i) && abs(h.u - u) < 1.35 && h.s < 4.6 && dice.chance(0.62) { b.append(i); let t = tints[w.routes[j].color % tints.count]; out.append(t); if dice.chance(0.35) { fling.append(Twister.Bit(hold: h, tint: t, a: dice.range(0, 6.28), y: dice.range(0.4, 4.1), r: dice.range(0.85, 1.25))) } }; w.routes[j].broken = b.isEmpty ? nil : b } }
            lost += out.count; hit.insert(q.id); w.bits += fling.prefix(max(0, 46 - w.bits.count)); let p = f.point(u, 1.7), n = f.outward(u, 1.7); sounds.append(("crash", p.x, p.z)); T.puff(.smash, p.x, p.y, p.z, n.x, n.z, Array(out.prefix(16))) })) } } }
        func blow(_ dt: Double) { w.spin += dt * 9 * w.power; T.x = w.x; T.z = w.z; T.menace?.x = w.x; T.menace?.z = w.z; roar += dt; if roar > 1.5 { roar = 0; sounds.append(("wind", w.x, w.z)) }; if dice.chance(dt * 5) { T.puff(.chalk, w.x + dice.range(-0.5, 0.5), 0.15, w.z + dice.range(-0.5, 0.5)) }; gym.floor = min(max(gym.floor, 0.9), gym.floor + dt * 0.006); T.twister = w }
        /// Towards somewhere, wandering about on the way.
        func drift(_ x: Double, _ z: Double, near: Double, most: Double) -> (Double) -> Bool { var path: [(Double, Double)] = [], i = 0, gone = 0.0, ready = false
            return { [unowned self, unowned T] dt in if !ready { ready = true; path = nav.path(w.x, w.z, x, z) ?? [(x, z)] }; gone += dt; if gone > most || hypot(x - w.x, z - w.z) < near { return true }; while i < path.count - 1, hypot(path[i].0 - w.x, path[i].1 - w.z) < 0.7 { i += 1 }
                let dx = path[i].0 - w.x, dz = path[i].1 - w.z, want = atan2(dx, dz) + sin(T.t * 2.1) * 0.35; w.yaw += clamp(turnBetween(w.yaw, want), -3.4 * dt, 3.4 * dt); w.v = damp(w.v, hypot(dx, dz) < 0.4 ? 1 : 2.7, 3, dt); w.x += sin(w.yaw) * w.v * dt; w.z += cos(w.yaw) * w.v * dt; blow(dt); return false } }
        tell(.warn, "Somebody has dropped a big bag of chalk", "And somebody else has left the door open.", x: w.x, z: w.z); sounds.append(("puff", w.x, w.z)); var s: [(Double) -> Bool] = []; for k in 0..<4 { s += [Script.once { [unowned T] in T.puff(.chalk, w.x, 0.3 + Double(k) * 0.2, w.z) }, Script.pause(0.35)] }; let d = Gym.door; var t = 0.0; let main = Script([])
        s += [Script.once { [unowned self, unowned T] in T.menace = Menace(x: w.x, z: w.z, alarm: true, near: 5, what: "a chalknado"); T.note = "Hold on to something"; sounds.append(("wind", w.x, w.z)) }, { [unowned self, unowned T] dt in t += dt; w.power = smooth(t / 2.4); w.spin += dt * 9 * w.power; T.twister = w; if dice.chance(dt * 7) { T.puff(.chalk, w.x, 0.3, w.z) }; return t >= 2.4 }, Script.once { [unowned self] in
            tell(.bad, "Chalknado!", "It’s going round the gym, and it’s taking things with it.", x: w.x, z: w.z); announce(dice.pick(["Would everyone please stop chalking up. Please. Everyone.", "If you can still see this announcement, you’re fine.", "Loose items should be kept in the lockers. Lockers should be kept on the floor."])) }]
        // once round the gym, nearest thing first
        var visit: ((Double) -> Bool)!; visit = { [unowned T, unowned main] _ in guard T.t < 85, let i = goals.indices.min(by: { hypot(goals[$0].x - w.x, goals[$0].z - w.z) < hypot(goals[$1].x - w.x, goals[$1].z - w.z) }) else { return true }; let g = goals.remove(at: i); var c = 0.0
                main.now([drift(g.x, g.z, near: 0.85, most: 14), Script.once(g.go), { dt in c += dt; w.v = damp(w.v, 0.5, 4, dt); w.x += sin(w.yaw + c * 4) * w.v * dt; w.z += cos(w.yaw + c * 4) * w.v * dt; blow(dt); return c > 1 }, visit]); return true }
        main.add(s + [visit]); var u = 0.0, v = 0.0
        main.add([Script.once { [unowned T] in T.note = "It’s on its way out" }, drift(d.inside.x, d.inside.z, near: 0.9, most: 25), { dt in u += dt; w.yaw += clamp(turnBetween(w.yaw, atan2(d.outside.x + (w.z > d.inside.z + 1 ? 1.5 : 0) - w.x, 3)), -4 * dt, 4 * dt); w.v = damp(w.v, 2.6, 3, dt); w.x += sin(w.yaw) * w.v * dt; w.z += cos(w.yaw) * w.v * dt; blow(dt); return u > 7 || w.z > d.inside.z + 8 }, { [unowned T] dt in T.menace?.alarm = false; v += dt; w.power = 1 - smooth(v / 2); w.bits.removeLast(w.bits.count - Int(Double(w.bits.count) * w.power + 0.5)); blow(dt); return v >= 2 }, { [unowned self, unowned T] _ in
            T.puff(.chalk, w.x, 0.5, w.z); T.twister = nil; T.done = true; fame(-0.04); boost("nado", "The chalknado", 3, 0.94); post("Somebody very white", dice.pick(["I only came for a coffee.", "Best friction I have ever had. Couldn’t see the wall, though.", "It took my chalk bag. It didn’t need my chalk bag."]), tone: 0, likes: 1100)
            let l = gym.walls.filter { hit.contains($0.id) && $0.routes.contains { $0.broken != nil } }, own = newHolds(l), all = round50(own * 1.6 + Double(smashed) * 70 + callOut(0.25)), setter = gym.team.contains { $0.role == "setter" }, tech = gym.team.contains { $0.role == "maintenance" }, ids = l.map(\.id), n = l.count; T.over = true; if smashed == 0 && n == 0 { return true }
            let what = [smashed == 0 ? "" : "\(smashed) \(smashed == 1 ? "thing is" : "things are") broken", n == 0 ? "" : "\(n) \(n == 1 ? "wall has" : "walls have") lost holds and \(n == 1 ? "needs" : "need") setting again"].filter { !$0.isEmpty }.joined(separator: ", and ")
            let team = tech ? "Your maintenance person mends what’s broken\(n > 0 ? ", and your setters see to the walls. The price is for new holds." : ".")" : smashed > 0 ? "Your setters see to the walls, but you’ll need a maintenance person for the rest." : "Your setters see to it."
            ask(Crisis(id: .nado, title: "It has blown itself out", body: "\(what). \(lost > 0 ? "\(lost) holds are in a hedge somewhere. " : "")There’s chalk on everything.", picks: [
                Crisis.Pick(label: "Emergency repairs", detail: "Everything mended and every wall set again by the time you open tomorrow.", cost: all) { s in s.spend("Repairs", all); s.gym.life.wreck.mend = true; s.tell(.info, "A repair crew is booked", "They’ll have it all done for the morning.") },
                Crisis.Pick(label: "Leave it to your team", detail: team, cost: own, no: n > 0 && !setter ? "You’d need a route setter for this." : nil) { s in s.queueAll(ids) },
                Crisis.Pick(label: "I’ll sort it out myself", detail: "Free for now. Broken things have a cone next to them.") { _ in }])); return true
        }]); T.scripts.append(main); return true
    }

    // ---------------------------------------------------------------- the Shoe Stink Epidemic
    private func startStink(again: Int = 0) -> Bool {
        guard let o = gym.providing("shoehire").first ?? gym.providing("locker").first ?? gym.objects.first else { return false }; let s = o.place.size, ox = Double(o.x) + s.w / 2, oz = Double(o.z) + s.d / 2; guard let c = nav.nearest(ox, oz) else { return false }
        gym.life.wreck.stink = max(1, again); let T = begin(.stink, "What is that smell?", ox, oz); T.clouds = [Cloud(x: ox, z: oz, y: 0.7, seed: dice.roll())]
        // it spreads out from the shoes, round corners and through doors
        for k in nav.spread(c) { if T.clouds.count >= 48 { break }; let p = nav.mid(k); if within(p.0, p.1), !T.clouds.contains(where: { hypot($0.x - p.0, $0.z - p.1) < 1.9 }) { T.clouds.append(Cloud(x: p.0, z: p.1, y: nav.floor(p.0, p.1) + 0.25, seed: dice.roll())) } }
        if again == 0 { tell(.warn, "What is that smell?", "It seems to be coming from the shoes.", x: ox, z: oz); sounds.append(("squelch", ox, oz)) } else { tell(.bad, "It still smells of feet", "It had all night to go away, and it hasn’t.", x: ox, z: oz) }
        var cleaning = false, over = false, t = 0.0, beat = 0.0; let n = T.clouds.count
        // what it does to people
        T.run([{ [unowned self, unowned T] dt in
            if over { return true }; t += dt; if !cleaning { let on = min(n, 1 + Int((again > 0 ? 8 : 1.5) * t)); for i in 0..<on { T.clouds[i].to = 1 } }; for i in T.clouds.indices { T.clouds[i].k += clamp(T.clouds[i].to - T.clouds[i].k, -0.9 * dt, 0.5 * dt) }; if t < beat { return false }; beat = t + 1; let bad = T.clouds.filter { $0.k > 0.5 }
            for a in agents where a.person != nil && a.climb == nil && !a.hidden && !a.leaving && bad.contains(where: { hypot($0.x - a.x, $0.z - a.z) < 1.6 }) {
                if a.tried["stink"] == nil, dice.chance(0.09) { a.tried["stink"] = 1; a.happy -= 0.09; pops.append((a.x, a.y + 1.95, a.z, dice.pick(["Pooh!", "Eww!", "Is that feet?", "Oh no."]))); note(a, dice.pick(["It smells of other people’s feet in here.", "I could taste the hire shoes from the door.", "My own shoes asked to leave."])) }; if dice.chance(0.006) { a.left = 0 } }; return false
        }])
        var deal: Standoff!, start = 0.0; let base = callOut(0.9)
        T.run([Script.pause(again > 0 ? 3 : 9), { [unowned self, unowned T] _ in
            T.note = "Breathe through your mouth"; if again == 0 { announce(dice.pick(["Would the owner of the shoes please come and speak to them.", "We are aware of the smell. We think it is aware of us.", "Please keep your socks on. All of them."])) }; boost("stink", "The smell", 2, 0.8)
            deal = Standoff(self, .stink, bill: "Cleaning", last: 99, long: 130) { k in let g = min(2, k + again), odds = [0.3, 0.4, 0.5][g]
                return Standoff.Round(title: ["A Shoe Stink Epidemic", "It’s getting worse", "It has a texture now"][g], body: ["The hire shoes have turned, and it’s spreading. People are leaving. \(Sim.cleaners) can come and decontaminate the place, or you can see if it clears.", "The plants have started leaning away from it. \(Sim.cleaners) say it’s a bigger job now, so it costs more.", "Next door have rung to ask if everything’s all right. \(Sim.cleaners) have put their price up again."][g], price: round50(base * [1, 1.5, 2.1][g]), chance: odds, pay: "Call \(Sim.cleaners)", payDetail: "Four people in yellow suits with very strong lemon spray. They come straight away.", wait: "Open the doors and hope", waitDetail: "Free. About a \(Int(odds * 100))% chance it clears in the next couple of hours. If it’s still here at closing time it’ll be here tomorrow.") }; return true
        }, { [unowned self, unowned T] dt in
            if deal.step(self) != .waiting { return true }; gym.life.wreck.stink = min(3, 1 + again + deal.round); if gym.minute > Sim.shut - 60 { settle(.stink); T.note = "Still smells"; over = true; T.over = true; return true }; if dice.chance(dt * 0.04) { sounds.append(("squelch", ox, oz)) }; return false
        }, { [unowned self, unowned T] _ in
            if deal.state != .paid { cleaning = true; for i in T.clouds.indices { T.clouds[i].to = 0 }; T.note = "It’s clearing"; return true }
            T.note = "\(Sim.cleaners) are on the job"; let d = Gym.door; tell(.info, "\(Sim.cleaners) are here", "Please don’t touch the shoes. Please don’t touch the people who touched the shoes.", x: d.outside.x, z: d.outside.z)
            for i in 0..<4 { let q = queueUp(i), a = bring("suit", "One of the \(Sim.cleaners)", q.0 - 2, q.1, pace: 2.1); a.variant = i; a.task = "Decontaminating"; a.todo = [.pose("suitidle0", 0.2 + Double(i) * 0.35), .walk(d.outside.x + (i % 2 == 0 ? 0.4 : -0.4), d.outside.z - 0.6, 0.5), .walk(d.inside.x, d.inside.z, 0.6), .run { [weak T] s, a in cleaning = true; if let T { s.spray(a, T) } }] }; return true
        }, { [unowned self, unowned T] dt in start += dt; if deal.state != .paid { return start > 3 }; let busy = agents.contains { $0.part == "suit" && $0.task == "Decontaminating" }; if busy && start < 260 { return false }; for i in T.clouds.indices { T.clouds[i].to = 0 }; for a in agents where a.part == "suit" { a.task = "All done"; a.todo = [.pose("cheer0", 2 + dice.range(0, 1.2))] + off(a) }; return true }, Script.pause(1.5), { [unowned self, unowned T] _ in
            over = true; gym.life.wreck.stink = 0; T.done = true; gym.life.boosts.removeAll { $0.id == "stink" }
            if deal.state == .paid { gym.floor = 0; gym.dirt = []; changed.insert("dirt"); tell(.good, "It smells of lemons", "Quite strongly. The shoes have been spoken to, and the floor hasn’t been this clean since you opened."); post(Sim.cleaners, "Job done. Forty pairs treated, two buried with full honours.", likes: 540) }
            else { fame(-0.03); tell(.good, "The smell has gone", "Nobody knows where. Nobody has asked."); post("Next door", "It was in our garden for a bit and then it moved on.", tone: 0, likes: 410) }; T.clouds = []; return true
        }, { [unowned self, unowned T] _ in guard gone(T) || T.t > 900 else { return false }; T.over = true; return true }]); return true
    }
    /// Find the nearest patch nobody else has gone for, and give it a good going over.
    private func spray(_ a: Agent, _ T: Trouble) {
        guard let i = T.clouds.indices.filter({ T.clouds[$0].to > 0 && !T.clouds[$0].mine }).min(by: { hypot(T.clouds[$0].x - a.x, T.clouds[$0].z - a.z) < hypot(T.clouds[$1].x - a.x, T.clouds[$1].z - a.z) }) else { a.task = "Waiting for the others"; a.todo = [.pose("suitidle0", 90)]; return }
        T.clouds[i].mine = true; let q = T.clouds[i]; var to: (Double, Double)?, best = 1e9; for k in 0..<10 { let g = Double(k) / 10 * 2 * .pi, x = q.x + sin(g) * 1.3, z = q.z + cos(g) * 1.3; if nav.open(x, z), !nav.parted(x, z, q.x, q.z) { let d = hypot(x - a.x, z - a.z) + (agents.contains { $0 !== a && hypot($0.x - x, $0.z - z) < 0.6 } ? 3 : 0); if d < best { best = d; to = (x, z) } } }
        a.todo = to.map { [.walk($0.0, $0.1, 0.3)] } ?? []; var t = 0.0, beat = 0.0, was = time
        a.todo += [.run { s, a in a.face(q.x, q.z); was = s.time }, .wait("spray0", 1.5, { [weak T] s, a in guard let T, T.clouds.indices.contains(i) else { return true }; let dt = s.time - was; was = s.time; t += dt; if s.dice.chance(dt * 14) { T.puff(.mist, a.x + sin(a.yaw) * 0.95, a.y + 1.35, a.z + cos(a.yaw) * 0.95, sin(a.yaw), cos(a.yaw)) }; if t > beat { beat = t + 0.5; s.sound("spray", a) }; if t > 0.6 { T.clouds[i].to = 0 }; return false }, { [weak T] s, a, _ in if let T, !T.done { s.spray(a, T) } })]
    }
}
func turn(_ a: F3, _ b: F3) -> F3 { F3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x) }

public extension PlacedWall { /// It has lost some holds, or all of them.
    var damaged: Bool { bare == true || routes.contains { $0.broken != nil } } }
extension PlacedWall {
    /// Everything on it that comes off: each hold, what colour it is, and which box it came out of.
    func loose(_ tints: [F3]) -> [(Hold, F3, Int)] {
        var l: [(Hold, F3, Int)] = []; if def.style == "board" { for (i, q) in Boards.layout(def, width: Double(width)).enumerated() { l.append((q.hold, Boards.tones[q.tone], i / 9 % 7)) } }
        if !def.fixed { for r in routes { for (i, h) in r.holds.enumerated() where !h.isVolume && r.broken?.contains(i) != true { l.append((h, tints[r.color % tints.count], r.id % 7)) } } }; if def.style == "spray" { for (h, c, b) in RouteSetter.spray(self, colors: tints.count) { l.append((h, tints[c], b)) } }; return l
    }
}
