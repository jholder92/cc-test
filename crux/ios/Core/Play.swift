import Foundation

/// What today has up its sleeve.
public struct Surprise: Codable { public var id: String, day: Int, minute: Double, told = false }
/// The hands-on part of running a gym, and what has come of it so far.
public struct Fun: Codable {
    /// When the mirrorball goes back up, and when the room is ready for another go. Both are minutes since the gym opened its doors for the first time.
    public var until = -1.0, rest = -1.0, parties = 0, shouts = 0, tops = 0, pigeons = 0, gold = 0, lifts = 0
    public var surprise: Surprise? = nil, had: [String] = []
}
public struct Pigeon { public var at: V3, n = 1, shoos = 0, until: Double, going = false }
public struct Gold { public var at: V3, out: V3, until: Double }
/// A moment worth keeping a picture of.
public struct Moment { public var title: String, at: V3, far: Double }
public enum Theme: String { case neon, tash, hats
    public var title: String { switch self { case .neon: "It’s neon day"; case .tash: "It’s moustache day"; case .hats: "It’s bobble hat day" } }
    public var body: String { switch self { case .neon: "Nobody planned it. Everybody has turned up dressed like a highlighter."; case .tash: "Every grown-up through the door has one. Some of them are even real."; case .hats: "Woolly hats for all, whatever the weather. The sweat is considerable." } }
}

public extension Gym {
    /// Minutes since the first day began.
    var clock: Double { Double(day) * 1440 + minute }
    var buzzing: Bool { life.fun.until > clock }
    /// How full the meter is: the mood in the room, or how long the party has left.
    var mood: Double { buzzing ? clamp((life.fun.until - clock) / Sim.partyLasts, 0, 1) : life.buzz }
    var theme: Theme? { guard let s = life.fun.surprise, s.day == day else { return nil }; return Theme(rawValue: s.id) }
}

extension Sim {
    // ---------------------------------------------------------------- the mood in the room
    static let partyLasts = 75.0
    /// Something good happened. Fill it up and the whole place goes off. One person getting to the top means less in a room of fifty than in a room of five.
    func stoke(_ k: Double) {
        let now = gym.clock; if gym.life.fun.until > now || now < gym.life.fun.rest { return }; gym.life.buzz = min(1, gym.life.buzz + k / max(1, (Double(visitorsNow) / 8).squareRoot()))
        if gym.life.buzz >= 1, visitorsNow >= 4, gym.minute < Sim.shut - 60 { goOff() }
    }
    func goOff() {
        gym.life.fun.until = gym.clock + Sim.partyLasts; gym.life.fun.parties += 1; for a in agents where a.person != nil && a.climb == nil { a.happy += 0.02; a.cheer = max(a.cheer, 5) }
        let w = gym.walls.max { $0.routes.reduce(0) { $0 + $1.triesToday } < $1.routes.reduce(0) { $0 + $1.triesToday } }, d = Gym.door.inside, at: (x: Double, z: Double) = w.map { q in let p = q.frame.stand(Double(q.width) / 2, 1.4); return (x: p.x, z: p.z) } ?? (x: d.x, z: d.z); party(at.x, at.z); sounds.append(("disco", at.x, at.z))
        tell(.goal, "The gym is buzzing!", gym.life.fun.parties == 1 ? "The mirrorball is down. For a little while everybody climbs harder and falls in love with the place." : dice.pick(["Mirrorball down, grades up. Enjoy it while it lasts.", "Somebody whooped, then everybody whooped.", "Strangers are high-fiving. Make the most of it."]), x: at.x, z: at.z); snap("The gym was buzzing", V3(at.x, 1.6, at.z), 12)
    }
    func snap(_ title: String, _ at: V3, _ far: Double = 6) { if time - snapped < 20 { return }; snapped = time; moment = Moment(title: title, at: at, far: far) }

    // ---------------------------------------------------------------- shouting
    static let words = ["Come on!", "Allez!", "You’ve got this!", "Dig in!", "Breathe!", "Stick it!", "Feet! Feet!", "Go on!", "So close!"]
    /// Everybody about to come off who a shout might save.
    public var shaky: [Agent] { agents.filter { $0.climb?.shaky == true } }
    @discardableResult public func shout(_ a: Agent) -> Bool {
        guard let c = a.climb, c.shaky else { return false }; gym.life.fun.shouts += 1; c.rally(dice.chance(gym.buzzing ? 0.95 : 0.8))
        let near = agents.filter { $0 !== a && !$0.hidden && $0.climb == nil && hypot($0.x - a.x, $0.z - a.z) < 7 }.sorted { hypot($0.x - a.x, $0.z - a.z) < hypot($1.x - a.x, $1.z - a.z) }.prefix(3), say = Sim.words.shuffled(using: &dice)
        for (i, b) in near.enumerated() { pops.append((b.x, b.y + 1.95 + dice.range(0, 0.35), b.z, say[i])); b.cheer = max(b.cheer, 2); if b.speed < 0.05, b.hold == nil { b.face(a.x, a.z) } }; if near.isEmpty { pops.append((a.x, 1.3, a.z, say[0])) }
        sound("shout", a); stoke(0.035); return true
    }
    /// They got to the top after a shout.
    func shoutPaid(_ a: Agent, _ name: String) {
        gym.life.fun.tops += 1; let n = gym.life.fun.tops; a.happy += 0.05; edit(a.person) { $0.happy = min(1, $0.happy + 0.04) }; stoke(0.11)
        if n == 1 { tell(.good, "You talked \(name) to the top", "When somebody’s about to fall, press Cheer. Do it often enough and the whole gym joins in.", x: a.x, z: a.z) } else if n % 10 == 0 { give(1); tell(.goal, "\(n) climbers cheered to the top", "You’ve lost your voice and gained a golden carabiner.") }
    }

    // ---------------------------------------------------------------- picking people up
    /// Why not this one, if there is a reason.
    public func cannotLift(_ a: Agent) -> String? {
        if a.part != nil { return "\(a.name) would rather not be picked up." }; if !a.flight.isEmpty { return "\(a.name) has other things to worry about." }
        if a.climb != nil { return "\(a.name) is on the wall. Wait until they’re down." }; if a.belays != nil || a.harness && a.hold != nil { return "\(a.name) is busy with a rope. Best not." }; if a.swim || a.hidden { return "\(a.name) would like some privacy." }
        if a.lesson || a.stretching { return "\(a.name) is in a class." }; if a.leaving || a.person != nil && !a.paid { return "\(a.name) is on their way \(a.leaving ? "out" : "in")." }; if a.worker != nil, setting.values.contains(a.id) { return "\(a.name) is in the middle of a job." }; if a.lift != nil { return "\(a.name) has their feet off the ground already." }; return nil
    }
    @discardableResult public func pickUp(_ a: Agent) -> Bool {
        guard a.held == nil, cannotLift(a) == nil else { return false }; a.held = (a.x, a.z); free(a); a.todo = []; a.path = []; a.speed = 0; a.dirt = nil; a.bubble = nil; a.clip = "dangle0"; a.clipT = 0; a.task = "Being carried"; sound("whee", a); return true
    }
    /// Wherever the finger goes, they go, but never through the walls of the building.
    public func carry(_ a: Agent, x: Double, z: Double) { guard a.held != nil else { return }; let b = Gym.bounds; a.x = clamp(x, b.x0 + 0.3, b.x1 - 0.3); a.z = clamp(z, b.z0 + 0.3, b.z1 - 0.3) }
    public func putDown(_ a: Agent) {
        guard let was = a.held else { return }; a.held = nil; if !nav.open(a.x, a.z) { if let k = nav.nearest(a.x, a.z) { (a.x, a.z) = nav.mid(k) } else { (a.x, a.z) = was } }
        // somewhere they could never have walked to is no use to them
        let d = Gym.door.inside; if nav.path(a.x, a.z, d.x, d.z) == nil { (a.x, a.z) = was }
        a.task = "Looking round"; a.clip = "idle0"; a.stuck = 0; a.todo = [.pose("idle1", 1.6)]; gym.life.fun.lifts += 1; pops.append((a.x, a.y + 1.9, a.z, dice.pick(["Oof!", "Whoa!", "Hello!", "Again!", "Oh!"]))); sound("flop", a); guard a.person != nil else { return }; a.happy += 0.005
        // whatever they land next to is what they do next
        let near = gym.walls.filter { !$0.def.roped && !$0.routes.isEmpty && $0.closed == nil && $0.def.landing == nil }.map { w -> (PlacedWall, Double) in let b = w.frame.stand(Double(w.width) / 2, 1); return (w, hypot(b.x - a.x, b.z - a.z) - Double(w.width) / 2) }.min { $0.1 < $1.1 }
        if let (w, far) = near, far < 1.6 { a.nudge = w.id; note(a, "Oh! I suppose I’m climbing this one.") } else { note(a, dice.pick(["I was over there. Now I’m over here.", "Somebody picked me up. Quite gently, to be fair.", "I don’t remember walking here.", "That was the best view I’ve had all day."])) }
    }

    // ---------------------------------------------------------------- things to find
    private func perch() -> V3? { guard let w = gym.walls.filter({ $0.def.room != true }).randomElement(using: &dice) else { return nil }; let f = w.frame, u = dice.range(0.15, 0.85) * Double(w.width), p = f.point(u, f.shape.length), n = f.outward(u, f.shape.length * 0.9); return V3(p.x - n.x * 0.12, p.y + 0.01, p.z - n.z * 0.12) }
    public func sendPigeon() { guard let p = perch() else { return }; pigeon = Pigeon(at: p, until: gym.clock + 210); tell(.warn, "There’s a pigeon in the gym", "It’s looking at everybody’s snacks. Tap it a few times to chase it out.", x: p.x, z: p.z) }
    public func shooPigeon() {
        guard var p = pigeon, !p.going else { return }; p.shoos += 1; p.n += 1; sounds.append(("coo", p.at.x, p.at.z))
        if p.shoos >= 3 { let d = Gym.door.outside; p.going = true; p.at = V3(d.x, 3, d.z + 1); p.until = gym.clock + 6; pigeon = p; gym.life.fun.pigeons += 1; stoke(0.2); for a in agents where a.climb == nil { a.cheer = max(a.cheer, 3) }
            tell(.good, "The pigeon has left the building", dice.pick(["It got a round of applause, and half a flapjack.", "It has left a one-star review.", "It walked the last bit, out of the front door, like a customer."])) }
        else { p.at = perch() ?? p.at; pigeon = p; pops.append((p.at.x, p.at.y + 0.5, p.at.z, p.shoos == 1 ? "Coo?" : "COO!")) }
    }
    @discardableResult public func hideGold() -> Bool {
        let ws = gym.walls.filter { w in !w.routes.isEmpty && w.def.ice != true && w.def.room != true && !w.def.wild && !w.def.fixed }; guard !ws.isEmpty else { return false }
        for _ in 0..<40 { let w = dice.pick(ws, weights: ws.map { _ in 1 }), f = w.frame, u = dice.range(0.4, Double(w.width) - 0.4), s = dice.range(0.3, 0.86) * f.shape.length; if w.routes.contains(where: { $0.holds.contains { hypot($0.u - u, $0.s - s) < 0.34 } }) || (w.volumes ?? []).contains(where: { hypot($0.u - u, $0.s - s) < $0.size * 1.15 + 0.2 }) { continue }
            let n = f.outward(u, s); gold = Gold(at: f.point(u, s), out: n, until: gym.clock + 600); goldWall = w.id; tell(.info, "Somebody has hidden a golden hold", "It’s on one of your walls and it’s only here today. Tap it if you spot it."); return true }; return false
    }
    public func findGold() { guard let g = gold else { return }; gold = nil; gym.life.fun.gold += 1; give(1); stoke(0.12); pops.append((g.at.x, g.at.y + 0.4, g.at.z, "A golden carabiner!")); party(g.at.x + g.out.x, g.at.z + g.out.z); tell(.good, "You found the golden hold", "Worth one golden carabiner, and a lot of smugness.", x: g.at.x, z: g.at.z) }

    // ---------------------------------------------------------------- a surprise for the day
    /// What today has up its sleeve, if anything. Never the same thing twice running.
    func planSurprise() {
        gold = nil; pigeon = nil; if gym.life.fun.surprise?.day == gym.day { return }; guard !gym.walls.isEmpty, dice.chance(gym.day == 0 ? 1 : gym.day < 8 ? 0.7 : 0.5) else { gym.life.fun.surprise = Surprise(id: "none", day: gym.day, minute: 0, told: true); return }
        let trip: Double = gym.day > 0 && gym.day % 7 < 5 && gym.life.challenge == nil ? 1 : 0, all: [(String, Double)] = [("pigeon", 1.2), ("gold", 1.4), ("trip", trip), ("form", 0.6), ("neon", 0.6), ("tash", 0.6), ("hats", 0.5)], pool = all.filter { $0.1 > 0 && !gym.life.fun.had.contains($0.0) }
        let id = dice.pick(pool.map(\.0), weights: pool.map(\.1)), from = max(gym.minute, Sim.open), dressed = Theme(rawValue: id) != nil || id == "form"; gym.life.fun.had = Array((gym.life.fun.had + [id]).suffix(4))
        gym.life.fun.surprise = Surprise(id: id, day: gym.day, minute: dressed ? from + 6 : min(Sim.shut - 200, from + (gym.day == 0 ? dice.range(35, 190) : dice.range(90, 560))).rounded())
    }
    /// Once a minute.
    func playTick() {
        let now = gym.clock
        if gym.life.fun.until > 0 { if now >= gym.life.fun.until { gym.life.fun.until = -1; gym.life.buzz = 0.12; gym.life.fun.rest = now + 90; tell(.info, "The mirrorball is back up", "Everybody’s having a sit down.") } } else { gym.life.buzz = max(0, gym.life.buzz - (gym.life.buzz > 0.6 ? 0.001 : 0.0004)) }
        if let g = gold, now > g.until || !gym.walls.contains(where: { $0.id == goldWall }) { gold = nil }
        if let p = pigeon, now > p.until { if !p.going { gym.floor = min(1, gym.floor + 0.04); tell(.info, "The pigeon let itself out", "It left a small thank-you on the mats.") }; pigeon = nil }
        guard let s = gym.life.fun.surprise, !s.told, s.day == gym.day, gym.minute >= s.minute, gym.minute <= Sim.shut - 120 else { return }; gym.life.fun.surprise!.told = true; surprise(s.id)
    }
    public func surprise(_ id: String) {
        if let t = Theme(rawValue: id) { gym.life.fun.surprise = Surprise(id: id, day: gym.day, minute: gym.minute, told: true); tell(.good, t.title, t.body); return }
        switch id { case "pigeon": sendPigeon(); case "gold": hideGold(); case "form": gym.life.buzz = max(gym.life.buzz, 0.55); tell(.good, "Everybody’s in a good mood today", "You can hear it. The buzz is already half way up."); default: schoolTrip() }
    }
    private func schoolTrip() {
        let n = min(9, Sim.most - visitorsNow - 2); guard n >= 4 else { return }; var l: [Person] = []; for i in 0...n { var p = Gym.person(&gym, &dice, age: i == 0 ? 38 : dice.int(8, 11), able: i == 0 ? 2 : dice.range(0.2, 1.8)); p.shoes = true; gym.people.append(p); l.append(p); pupils.insert(p.id) }
        for i in stride(from: 0, to: l.count, by: 2) { arrivals.append((gym.minute + Double(i) * 0.35, Array(l[i..<min(l.count, i + 2)]), false, false, false)) }; arrivals.sort { $0.minute < $1.minute }; let d = Gym.door.inside
        tell(.good, "A school trip: \(n) children and one teacher", "They’re all in hi-vis, and they’re all asking where the toilet is.", x: d.x, z: d.z)
    }
}
