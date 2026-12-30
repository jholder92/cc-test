import Foundation

/// Somebody on the wall.
public final class Climb {
    public enum Phase { case chalkup, approach, mount, pause, move, chalk, top, fall, jump, land, clipin, clipout, tiein, check, untie, clip, hang, take, lower, touch
        /// Both feet on the floor.
        public var grounded: Bool { switch self { case .chalkup, .approach, .clipin, .clipout, .tiein, .check, .untie, .touch: true; default: false } }
        var hurried: Bool { switch self { case .move, .pause, .chalk, .clip, .chalkup, .approach, .mount: true; default: false } }
        /// All their weight on the rope.
        public var loaded: Bool { self == .hang || self == .take || self == .lower } }
    public enum Kind { case free, auto, top, lead }
    public let wall: Int, frame: WallFrame, route: Route, ability: Double
    public internal(set) var phase = Phase.approach, t = 0.0, dur = 1.0, step = 0, failAt = -1, attempt = 0, topped = false, effort = 0.0, falls = 0
    /// How the rope works, how far up the wall it's holding them, how many draws it runs through, who has the other end, and whether it's tied on.
    public let kind: Kind; public internal(set) var rope = 0.0, clips = 0, partner: Int?, climber = 0, tied = false
    var rungs: Bool { frame.def.style == "rungs" }
    /// About to come off, legs going like a sewing machine, and whether anybody has shouted for them yet.
    public internal(set) var shaky = false; var shouted = false, boost = 0.0
    /// Somebody shouted. Either they stick it, or they get a move or two further than they would have.
    func rally(_ saved: Bool) { shouted = true; shaky = false; failAt = saved ? -1 : min(max(step + 2, failAt + 1), max(0, route.moves.count - 1)); if phase == .pause { t = dur } }
    var ready = false, swaps = 0, late = 0.0
    /// Part of a show: can't fall off, in more or less of a hurry than usual, on a wall that's shut to everybody else, and waiting for the horn.
    var sure = false, haste = 1.0, onShow = false, waiting = false
    /// Come down now, by whichever way is quickest, and don't start again.
    func bail() { attempt = max(attempt, most); topped = false; switch phase { case .fall, .jump, .land, .take, .hang, .lower, .touch, .clipout, .untie: return; default: break }; if phase.grounded { if tied { go(kind == .auto ? .clipout : .untie, 4) } else { over = true } } else if kind == .free { leap(.jump, 2) } else { rope = max(1, hands - 0.5); go(.take, 0.6) } }
    /// Going all the way down, into whatever is waiting there, and when they'll hit it.
    public internal(set) var drops = false, splash = 9.0
    /// Off a wall with something soft under it. From low down it's only a hop on to the deck.
    private func leap(_ p: Phase, _ normally: Double) { guard let d = frame.def.drop, hands > 2.7 else { go(p, normally); return }; drops = true; go(p, d.seconds); splash = (2 * max(0.2, hands - 1.2 - d.surface) / 9.81).squareRoot() + 0.05 }
    public var draws: [Double] { route.draws ?? [] }
    var hands: Double { let c = route.contacts(step); return max(route.holds[max(0, c[0])].s, route.holds[max(0, c[1])].s) }
    var over = false, most = 2, tired = 0.0, condition = 1.0
    init(wall: PlacedWall, route: Route, ability: Double) { self.wall = wall.id; frame = wall.frame; self.route = route; self.ability = ability; condition = wall.condition; kind = ["autobelay": .auto, "toprope": .top, "lead": .lead][wall.def.discipline] ?? .free; effort = clamp((route.grade - ability + 3) / 5, 0.05, 1) }
    func go(_ p: Phase, _ d: Double) { phase = p; t = 0; dur = p.hurried ? d * haste : d }
    /// Where the hands will finally come off, if they do.
    func plan(_ dice: inout Dice) {
        step = 0; failAt = -1; clips = 0; shaky = false; shouted = false; let pulls = max(1, route.moves.filter { $0.limb < 2 }.count), share = rungs ? 1 : 0.84 * Double(route.moves.count) / Double(pulls)
        if sure { return }; for (i, m) in route.moves.enumerated() where m.limb < 2 { let p = route.odds(ability: ability + Double(attempt) * 0.25 + boost, crux: m.crux, tired: tired + Double(i) / Double(max(8, route.moves.count)) * 0.25, condition: condition); if dice.roll() > pow(p, share) { failAt = i; break } }
        // nobody pushes their luck until the rope is through a couple of draws
        if kind == .lead, failAt >= 0 { var seen = 0, i = 0; while i < route.moves.count && seen < 2 { if route.moves[i].clip != nil { seen += 1 }; i += 1 }; failAt = max(failAt, min(i + 1, route.moves.count - 1)); while failAt < route.moves.count - 1 && route.moves[failAt].limb > 1 { failAt += 1 } }
    }
    func think(_ dice: inout Dice) { guard step < route.moves.count else { topped = true; go(.top, kind == .lead ? 2.4 : 1.7); return }; if rungs { go(.pause, 0.12); return }; let m = route.moves[step], k = m.limb > 1 ? 0.5 : 1.0
        // they hang on for a moment first
        shaky = failAt == step && step > 1 && !shouted && !frame.def.fixed; go(.pause, (m.crux ? dice.range(0.6, 1.8) : dice.range(0.15, 0.7) * (ability - route.grade < 1 ? 1.6 : 1)) * k + (shaky ? 3.6 : 0)) }
    func tick(_ dt: Double, chalk: Bool, _ dice: inout Dice) {
        t += dt; if phase == .lower { down(dt, &dice); return }; if phase == .clip, t >= dur * 0.72, step > 0, let c = route.moves[step - 1].clip { clips = max(clips, c + 1) }; guard t >= dur || (phase == .move && failAt == step && t >= dur * 0.85) else { return }
        switch phase {
        case .chalkup: go(.approach, dice.range(1.4, 2.6))
        case .approach: if waiting { t = dur; return }; plan(&dice); go(.mount, 0.9)
        case .mount: think(&dice)
        case .pause: shaky = false; if rungs { go(.move, dice.range(0.66, 0.8)); return }; let m = route.moves[step]; go(.move, (m.dyno ? 0.85 : clamp(1.3 - (ability - route.grade) * 0.045, 0.85, 1.65)) * dice.range(0.9, 1.15) * (m.limb > 1 ? 0.5 : 1))
        case .move:
            if failAt == step { falls += 1; if kind == .free { leap(.fall, 2.2) } else { slip(&dice) } } else { step += 1; if kind == .lead, route.moves[step - 1].clip != nil { go(.clip, 2.1) } else if chalk, !rungs, step < route.moves.count, route.moves[step].limb < 2, dice.chance(route.moves[step].crux ? 0.65 : 0.08) { go(.chalk, 2.5) } else { think(&dice) } }
        case .chalk, .clip: think(&dice)
        case .top: if kind == .free { leap(.jump, 2) } else { rope = route.top - 0.05; go(.take, kind == .auto ? 0.6 : 1.4) }
        case .take, .hang, .lower: go(.lower, 99)
        case .touch: if topped || attempt >= most || route.grade - ability > 2.5 { go(kind == .auto ? .clipout : .untie, kind == .auto ? 5.6 : dice.range(4, 5.2)) } else { go(.approach, dice.range(3, 6)) }
        case .clipin: tied = true; go(.chalkup, 3)
        case .tiein: tied = true; go(.check, 2.6)
        case .check: go(.chalkup, 2.6)
        case .clipout, .untie: tied = false; over = true
        case .fall: attempt += 1; if drops || attempt >= most || route.grade - ability > 2.5 { over = true } else { go(.approach, dice.range(3, 6)) }
        case .jump, .land: over = true
        }
    }
    /// Off, and on to the rope. A leader drops past their last draw by about as far as they had climbed above it.
    private func slip(_ dice: inout Dice) {
        attempt += 1; let h = hands; switch kind { case .auto: rope = max(1.2, h - 0.7); go(.hang, 0.5); case .lead: let last = clips > 0 ? draws[min(clips, draws.count) - 1] : 0; rope = max(1.7, last - max(0, h - last) * 0.75 - 0.9); go(.hang, dice.range(3.5, 5)); default: rope = h - 0.55; go(.hang, dice.range(2.2, 3.6)) }
    }
    /// Lowered off: easing away from the top, and slowing for the floor.
    private func down(_ dt: Double, _ dice: inout Dice) { rope -= (kind == .auto ? 1.6 : 1.35) * clamp(t * 0.8 + 0.1, 0, 1) * clamp((rope - 0.7) * 0.55, 0.3, 1) * dt; if rope <= 0.95 { rope = 0.95; go(.touch, 0.8) } }
}

public final class Agent: Identifiable {
    public let id: Int, name: String; public internal(set) var look: String
    public internal(set) var x: Double, z: Double, y = 0.0, yaw = 0.0, speed = 0.0, clip = "idle0", clipT = 0.0, seat = 0.45, task = "", climbing = false, climb: Climb?, bubble: Want?, cheer = 0.0, thoughts: [String] = [], person: Int?, worker: Int?
    public internal(set) var happy = 0.62, visible = true
    var todo: [Act] = [], path: [(Double, Double)] = [], stuck = 0.0, bubbleT = 0.0, hold: String?, pace = 1.3
    // a visit
    var energy = 1.0, thirst = 0.0, bladder = 0.0, hunger = 0.0, left = 0.0, paid = false, waited = 0.0, sends = 0, leaving = false, first = false, lesson = false, night = false, missed = 0, turns = 0, resting = false, done = Set<Int>(), rented = false, iced = false, tried: [String: Int] = [:], lift: Double?, stretching = false, soaks: [String] = []
    /// In swimming things, and behind a curtain where nobody can see.
    public internal(set) var swim = false, hidden = false
    var dirt: Int?, place = -1, waitUntil = 0.0, nearly = 0.0
    /// Ropes: wearing a harness, whose rope they're holding, who they came with.
    public internal(set) var harness = false, belays: Climb?
    var party = 0, ropes = 0
    /// Here with a group you agreed to host, and whether they've been counted yet.
    public internal(set) var guest = false; var counted = false, coached = false, nudge: Int?
    /// Between somebody's finger and thumb: where they were picked up from.
    public internal(set) var held: (Double, Double)?
    /// Here with a school, in a yellow vest.
    public internal(set) var pupil = false
    /// Not a customer or one of the team: somebody a disaster brought in, what they're here as, and which one of them this is.
    public internal(set) var part: String?, variant = 0
    /// Carrying a dart gun.
    public internal(set) var armed = false
    /// What they're carrying to work: "axe" for a guitar, "film" or "boom". What they're wearing, if somebody chose it for them. How far through a movement they should be, when there's a beat to keep to.
    public internal(set) var kit: String?, outfit: Costume?, beat: Double?
    /// Something that can't wait. What they were doing carries on afterwards, from where they were.
    var flight: [Act] = [], home: (Double, Double, Double)?
    var doing: Act? { get { flight.first ?? todo.first } set { guard let n = newValue else { return }; if !flight.isEmpty { flight[0] = n } else if !todo.isEmpty { todo[0] = n } } }
    /// Running, rather than walking somewhere.
    public internal(set) var rush = false
    /// How they walk just now, if it isn't in the ordinary way: running for it, or with something in their hands.
    public var gait: String? { rush ? "run\(id % 3)" : part == "protest" ? "march" : part == "suit" ? "suitwalk" : armed ? "gunwalk" : kit.map { $0 + "walk" } }
    init(id: Int, name: String, look: String, x: Double, z: Double) { self.id = id; self.name = name; self.look = look; self.x = x; self.z = z }
    func face(_ px: Double, _ pz: Double) { if hypot(px - x, pz - z) > 0.05 { yaw = atan2(px - x, pz - z) } }
}

enum Act {
    case walk(Double, Double, Double)                 // to a place; how close is near enough
    case slip(Double, Double, Double, Double)         // straight in to a seat or behind a counter: x, z, facing, seconds
    case pose(String, Double)
    case wait(String, Double, (Sim, Agent) -> Bool, (Sim, Agent, Bool) -> Void)
    case run((Sim, Agent) -> Void)
    case glide((Double, Double, Double), (Double, Double, Double), Double, Double, String, Double)   // in a straight line whatever is underfoot: from and to as x, height, z; facing, clip, seconds in all and gone
    case climb(Climb)
    case belay(Climb)
    case march([(Double, Double)], Double)            // straight from point to point out of doors, where there's no floor plan to go by: metres a second
    case lead((Sim, Agent) -> Bool)                   // whatever this says, moving them itself, until it's true
}

/// The gym while it's running.
public final class Sim {
    public var gym: Gym
    /// Goes up by one whenever anything on the floor moves.
    var plans = 0
    public internal(set) var agents: [Agent] = []; public private(set) var nav: Nav, time = 0.0, visitorsNow = 0
    public var changed: Set<String> = ["walls", "objects"], sounds: [(String, Double, Double)] = [], finishedDay: DayBook?, pops: [(Double, Double, Double, String)] = []
    /// Which cubicle curtains are across, as "object/cubicle".
    public internal(set) var drawn: Set<String> = []
    /// What was last said over the speakers, and places that deserve confetti.
    public var speaker: String?, parties: [(Double, Double)] = []
    /// A pigeon that got in, a golden hold somebody hid, and something worth photographing.
    public internal(set) var pigeon: Pigeon?, gold: Gold?; public var moment: Moment?; var goldWall = 0, snapped = -99.0, pupils = Set<Int>()
    /// The disaster that's happening, and the choice it has put to you.
    public internal(set) var trouble: Trouble?, crisis: Crisis?
    /// Whatever is on tonight, and anybody filming.
    /// People can still be finishing something they were asked to do when an event ends, so it stays until the gym is closed.
    var kept: [AnyObject] = []
    public internal(set) var show: Show?; var shoot: Shoot?
    /// Ask for a certain act next time.
    public var nextAct: String?
    var invited = Set<Int>(), nextWords = 0.0, petted = -99.0
    var arrivals: [(minute: Double, people: [Person], night: Bool, lesson: Bool, yoga: Bool)] = [], taken: [String: Int] = [:], lines: [Int: [Int]] = [:], lastMinute = -1, nextID = 1, wantCool: [String: Double] = [:], dice: Dice, setting: [Int: Int] = [:]
    static let open = 420.0, shut = 1350.0, shopProfit: [String: Double] = ["shop_shelf": 32, "shop_harness": 21, "shop_chalk": 6, "shop_clothes": 14]
    /// As many people as there's floor for, up to what a phone can draw.
    static var most: Int { min(58, Int(Gym.area / 7.3)) }
    static let weekday: [Double] = [0, 0, 0, 0, 0, 0, 0, 0.5, 0.7, 0.6, 0.7, 0.8, 1.2, 1.1, 0.8, 0.8, 1.2, 2.2, 2.8, 2.6, 2.0, 1.1, 0.4, 0], weekend: [Double] = [0, 0, 0, 0, 0, 0, 0, 0.2, 0.8, 1.5, 1.9, 2.0, 1.9, 1.9, 2.0, 1.9, 1.7, 1.4, 1.1, 0.9, 0.6, 0.4, 0.2, 0]

    /// What can be taken back, newest last.
    var past: [Undone] = []
    public init(_ g: Gym) { g.enter(); gym = g; dice = g.dice; nav = Nav(Content.shared.lot.w, Content.shared.lot.h); gym.layOut(nav); let new = !g.opened; beginLife(); if gym.life.challenge?.state == "running" { gym.life.challenge!.state = "booked"; gym.life.challenge!.done = 0 }; if new { planChoice() }; if gym.minute < Sim.shut - 200 { planSurprise() }; startDay(fresh: new); gym.opened = true }
    /// The gym as it should be saved.
    public var saved: Gym { var g = gym; g.dice = dice; return g }
    public var isOpen: Bool { gym.minute >= Sim.open && gym.minute < Sim.shut - 50 }
    public func agent(_ id: Int) -> Agent? { agents.first { $0.id == id } }
    public func person(_ id: Int?) -> Person? { id.flatMap { i in gym.people.first { $0.id == i } } }
    func edit(_ id: Int?, _ f: (inout Person) -> Void) { if let i = id, let k = gym.people.firstIndex(where: { $0.id == i }) { var p = gym.people[k]; f(&p); gym.people[k] = p } }

    // ---------------------------------------------------------------- money and news
    public func earn(_ what: String, _ n: Double, at a: Agent? = nil) { guard n > 0 else { return }; gym.money += n; gym.today.income[what, default: 0] += n; if let a { pops.append((a.x, a.y + 1.9, a.z, "+£\(Int(n))")) } }
    public func spend(_ what: String, _ n: Double) { guard n > 0 else { return }; if !gym.unlimited { gym.money -= n }; gym.today.spent[what, default: 0] += n }
    public func can(_ n: Double) -> Bool { gym.unlimited || gym.money >= n }
    public func tell(_ k: Note.Kind, _ title: String, _ body: String, x: Double? = nil, z: Double? = nil) { gym.notes.append(Note(id: gym.id(), kind: k, title: title, body: body, day: gym.day, minute: gym.minute, x: x, z: z)); if gym.notes.count > 40 { gym.notes.removeFirst(gym.notes.count - 40) }; changed.insert("notes") }
    func sound(_ s: String, _ a: Agent) { if sounds.count < 24 { sounds.append((s, a.x, a.z)) } }

    // ---------------------------------------------------------------- the player's hands
    public func build(type: String, wall: Bool, width: Int, color: String, x: Int, z: Int, rot: Int) -> Int? {
        let cost = gym.cost(type: type, wall: wall, width: width); guard can(cost), gym.objection(type: type, wall: wall, width: width, x: x, z: z, rot: rot) == nil else { return nil }
        spend("Building", cost); let id = gym.id()
        if wall { gym.walls.append(PlacedWall(id: id, type: type, x: x, z: z, rot: rot, width: width, color: color, bought: gym.day)); gym.jobs.append(id); if !gym.team.contains(where: { $0.role == "setter" }) { tell(.warn, "Nobody to set it", "The wall needs holds. Hire a setter to put some routes up.") } }
        else { let d = Content.object(type); gym.objects.append(PlacedObject(id: id, type: type, x: x, z: z, rot: rot, bought: gym.day, stock: d.sells?.slots)) }
        relay(); remember(wall ? Content.wall(type).name : Content.object(type).name, cost, clear: { [unowned self] in onShow(id) ? "There’s a show on in front of it" : nil }) { [unowned self] in forget([id]) }; return id
    }
    private func restore(_ id: Int, x: Int, z: Int, rot: Int, name: String, fee: Double) {
        let wall = gym.walls.contains { $0.id == id }
        remember("Moved the \(name.lowercased())", fee, clear: { [unowned self] in if onShow(id) { return "There’s a show on in front of it" }; if wall { guard let w = gym.walls.first(where: { $0.id == id }) else { return "It’s gone" }; return gym.objection(type: w.type, wall: true, width: w.width, x: x, z: z, rot: rot, except: id) }; guard let o = gym.objects.first(where: { $0.id == id }) else { return "It’s gone" }; return gym.objection(type: o.type, wall: false, width: 0, x: x, z: z, rot: rot, except: id) }) { [unowned self] in
            shoo(id); if let i = gym.objects.firstIndex(where: { $0.id == id }) { gym.objects[i].x = x; gym.objects[i].z = z; gym.objects[i].rot = rot }; if let i = gym.walls.firstIndex(where: { $0.id == id }) { gym.walls[i].x = x; gym.walls[i].z = z; gym.walls[i].rot = rot } }
    }
    public func move(_ id: Int, x: Int, z: Int, rot: Int) -> Bool {
        if let i = gym.objects.firstIndex(where: { $0.id == id }) { let o = gym.objects[i]; guard gym.objection(type: o.type, wall: false, width: 0, x: x, z: z, rot: rot, except: id) == nil else { return false }; shoo(id); gym.objects[i].x = x; gym.objects[i].z = z; gym.objects[i].rot = rot; relay(); restore(id, x: o.x, z: o.z, rot: o.rot, name: o.def.name, fee: 0); return true }
        if onShow(id) { return false }; if let i = gym.walls.firstIndex(where: { $0.id == id }) { let w = gym.walls[i], fee = moveFee(id); guard can(fee), gym.objection(type: w.type, wall: true, width: w.width, x: x, z: z, rot: rot, except: id) == nil else { return false }; spend("Building", fee); shoo(id); gym.walls[i].x = x; gym.walls[i].z = z; gym.walls[i].rot = rot; relay(); restore(id, x: w.x, z: w.z, rot: w.rot, name: w.def.name, fee: fee); return true }
        return false
    }
    /// Furniture moves for nothing. A wall is free on its first day, then a small charge.
    public func moveFee(_ id: Int) -> Double { guard let w = gym.walls.first(where: { $0.id == id }), w.bought != gym.day else { return 0 }; return (gym.cost(type: w.type, wall: true, width: w.width) * 0.15).rounded() }
    public func sell(_ id: Int) { if onShow(id) { tell(.warn, "Not tonight", "There’s a show on in front of it."); return }; let r = gym.refund(id), o = gym.objects.first { $0.id == id }, w = gym.walls.first { $0.id == id }; shoo(id); gym.objects.removeAll { $0.id == id }; gym.walls.removeAll { $0.id == id }; gym.jobs.removeAll { $0 == id }; gym.money += r; gym.today.income["Sold", default: 0] += r; relay()
        if let o { remember("Sold the \(o.def.name.lowercased())", -r, clear: { [unowned self] in !can(r) ? "You’ve spent the money" : gym.objection(type: o.type, wall: false, width: 0, x: o.x, z: o.z, rot: o.rot) }) { [unowned self] in gym.objects.append(o) } }
        if let w { remember("Sold the \(w.def.name.lowercased())", -r, clear: { [unowned self] in !can(r) ? "You’ve spent the money" : gym.objection(type: w.type, wall: true, width: w.width, x: w.x, z: w.z, rot: w.rot) }) { [unowned self] in gym.walls.append(w); if w.routes.isEmpty { gym.jobs.append(w.id) } } } }
    public func paint(_ id: Int, _ c: String) { if let i = gym.walls.firstIndex(where: { $0.id == id }) { gym.walls[i].color = c; changed.insert("walls") } }
    public func setCost(_ w: PlacedWall) -> Double { Double(w.lanes * 2) * 20 }
    public func reset(_ id: Int) -> String? {
        guard let w = gym.walls.first(where: { $0.id == id }) else { return nil }; if gym.jobs.contains(id) { return "It’s already on the list" }; guard gym.team.contains(where: { $0.role == "setter" }) else { return "You need a setter first" }
        let c = w.routes.isEmpty ? 0 : setCost(w); guard can(c) else { return "Not enough money" }; spend("Holds", c); gym.jobs.append(id); return nil
    }
    public func hire(_ w: Worker) { guard gym.applicants.contains(where: { $0.id == w.id }), can(w.wage) else { return }; gym.applicants.removeAll { $0.id == w.id }; spend("Hiring", w.wage); gym.team.append(w); arrive(w); changed.insert("team") }
    public func fire(_ id: Int) { gym.team.removeAll { $0.id == id }; if let a = agents.first(where: { $0.worker == id }) { goHome(a) }; if gym.team.allSatisfy({ $0.role != "instructor" }) { gym.classes = false } }
    public func borrow(_ n: Double) { gym.loan += n; gym.money += n }
    public func repay(_ n: Double) { let k = min(n, gym.loan, max(0, gym.money)); gym.loan -= k; gym.money -= k }
    public func inspect() -> Bool { guard let g = gym.nextGrade, g.checks.allSatisfy({ gym.met($0) }), can(g.fee) else { return false }; spend("Inspection", g.fee); gym.grade = g.n; gym.rep = min(5, gym.rep + 0.25); give(1); tell(.goal, "You’re a \(g.name) now", "There’s a golden carabiner for you, and new things to build."); gym.refreshApplicants(); changed.insert("grade"); return true }

    func shoo(_ id: Int) { for a in agents { if a.belays?.wall == id { a.belays = nil; a.todo = []; a.path = [] }; if a.climb?.wall == id || a.hold?.hasPrefix("\(id)/") == true { a.hidden = false; a.lift = nil; drawn = drawn.filter { !$0.hasPrefix("\(id)/") }; let c = a.climb; a.climb = nil; free(a); a.todo = []; a.path = []; if let c { let p = c.frame.stand(c.route.at, 1.4); a.x = p.x; a.z = p.z } } }; setting[id] = nil; lines[id] = nil }
    func relay() { gym.layOut(nav); keepClear(); plans += 1; changed.insert("walls"); changed.insert("objects"); for a in agents where a.climb == nil { a.path = []; if !nav.open(a.x, a.z) && a.hold == nil { let d = Gym.door.inside; if let k = nav.nearest(a.x, a.z) { let m = nav.mid(k); if hypot(m.0 - a.x, m.1 - a.z) < 1.5 { a.x = m.0; a.z = m.1; continue } }; if let p = nav.path(a.x, a.z, d.x, d.z)?.first { a.x = p.0; a.z = p.1 } } } }

    // ---------------------------------------------------------------- the day
    /// How many people drop in on a day like today, and why.
    public func demand() -> (n: Double, rep: Double, price: Double) {
        let c = Content.shared!.arch, rep = 0.4 + clamp(gym.rep, 0, 5) * 0.34, ref = 14 * (0.85 + gym.rep * 0.08), price = clamp(exp(-(gym.price("dayPass") / ref - 1) * 1.7), 0.15, 1.6)
        let town = gym.townPull, week = gym.day % 7 >= 5 ? 1.55 : gym.day % 7 == 4 ? 1.1 : 0.9, lanes = gym.walls.reduce(0) { $0 + $1.lanes }, room = clamp(Double(lanes) / 11, 0.35, 1.7)
        return (34 * c.demand / c.difficulty * 0.62 * rep * price * week * room * town * (1 + (gym.adverts / 50).squareRoot() * (gym.unlocks.contains("r_marketing") ? 0.24 : 0.16) + (gym.unlocks.contains("r_marketing") ? 0.04 : 0)), rep, price)
    }
    private func minute(from: Double) -> Double? { let p = gym.day % 7 >= 5 ? Sim.weekend : Sim.weekday; var h: [Int] = [], w: [Double] = []; for i in 7..<22 { let lo = max(from, Double(i) * 60), hi = min(Double(i + 1) * 60, Sim.shut - 75); if hi > lo { h.append(i); w.append(p[i] * (hi - lo) / 60) } }; if h.isEmpty { return nil }; let i = dice.pick(h, weights: w); return clamp(Double(i) * 60 + dice.range(0, 60), from, Sim.shut - 75) }
    func startDay(fresh: Bool) {
        back(); agents = []; trouble = nil; show?.script.stop(); show = nil; shoot = nil; Gym.stage = []; gym.layOut(nav); crisis = nil; drawn = []; taken = [:]; lines = [:]; arrivals = []; setting = [:]; lastMinute = Int(gym.minute); let from = max(Sim.open, gym.minute)
        if fresh { gym.today = DayBook(day: gym.day); gym.sat = 0; gym.satN = 0; for i in gym.walls.indices { for j in gym.walls[i].routes.indices { gym.walls[i].routes[j].triesToday = 0 } }
            if gym.autoSet, let w = gym.walls.filter({ !gym.jobs.contains($0.id) && !$0.routes.isEmpty && !$0.def.fixed && !$0.def.wild && gym.day - $0.age > 12 }).min(by: { $0.age < $1.age }) { _ = reset(w.id) } }
        for w in gym.team where w.away < 0 && w.due(max(gym.minute, Sim.open)) { arrive(w, inside: gym.minute > Sim.open - 9) }
        guard from < Sim.shut - 80 else { return }; let share = clamp((Sim.shut - 75 - from) / (Sim.shut - 75 - Sim.open), 0, 1)
        for p in gym.people where p.pass == .member || p.friend { let near = gym.day - p.last; var c = p.weekly / 7 * (gym.day % 7 >= 5 ? 1.2 : 0.95) * clamp(0.55 + p.happy * 0.6, 0.4, 1.2) * share; if near < 1 { c *= 0.35 }; if dice.chance(c), let m = minute(from: from) { arrivals.append((m, [p], false, false, false)) } }
        var n = Int((demand().n * share * dice.range(0.85, 1.15) * (gym.day == 0 ? 1.25 : 1)).rounded()); let early = gym.day == 0 && from < 540
        var back = gym.people.filter { $0.pass == .none && !$0.friend && gym.day - $0.last > 2 && $0.happy > 0.45 }
        while n > 0 { guard let m = early && dice.chance(0.4) ? from + dice.range(4, 150) : minute(from: from) else { break }
            let kind = dice.pick([0, 1, 2], weights: [3, 3.4, gym.day % 7 >= 5 ? 2.2 : 0.8]), size = kind == 0 ? 1 : dice.int(2, 3); var party: [Person] = []
            for i in 0..<size { if kind != 2, !back.isEmpty, dice.chance(clamp(Double(back.count) / 200, 0, 0.55)) { party.append(back.remove(at: dice.int(0, back.count - 1))) } else { let p = Gym.person(&gym, &dice, age: kind == 2 && i > 0 ? dice.int(6, 13) : nil, able: kind == 2 && i == 0 ? dice.range(0.5, 3) : nil); gym.people.append(p); party.append(p) }; n -= 1 }
            arrivals.append((m, party, false, false, false)) }
        if gym.classes, gym.team.contains(where: { $0.role == "instructor" }), gym.day % 7 != 6, from < 1080 { let k = Int((clamp(0.3 + gym.rep * 0.14, 0.2, 1) * 6 * dice.range(0.8, 1.1)).rounded()); for i in 0..<max(2, k) + (gym.unlocks.contains("r_youth") ? 3 : 0) + (gym.unlocks.contains("r_access") ? 1 : 0) { let young = gym.unlocks.contains("r_youth") && i < 3, p = Gym.person(&gym, &dice, age: young ? dice.int(9, 13) : nil, able: dice.range(0, 1.6)); gym.people.append(p); arrivals.append((1080 - dice.range(4, 18), [p], false, true, false)) }; if gym.unlocks.contains("r_access") { fame(0.004) } }
        if teachesYoga, from < Sim.yogaStarts - 30 { let k = Int((clamp(0.3 + gym.rep * 0.14, 0.2, 1) * 5 * dice.range(0.8, 1.1)).rounded()); for _ in 0..<max(2, min(5, k)) { let p = Gym.person(&gym, &dice, able: dice.range(1, 5)); gym.people.append(p); arrivals.append((Sim.yogaStarts - dice.range(6, 24), [p], false, false, true)) } }
        quieten()
        arrivals.sort { $0.minute < $1.minute }
        if gym.people.count > 700 { let due = Set(arrivals.flatMap { $0.people.map(\.id) }), today = gym.day; gym.people = gym.people.filter { p in p.pass == .member || p.friend || today - p.last < 30 || due.contains(p.id) } }
    }
    func arrive(_ w: Worker, inside: Bool = false) {
        let d = Gym.door, a = Agent(id: nextID, name: w.name, look: "\(w.role)/\(w.look)", x: (inside ? d.inside.x : d.outside.x) + dice.range(-0.8, 0.8), z: inside ? d.inside.z - dice.range(0, 1) : d.outside.z + dice.range(0, 0.6)); nextID += 1; a.worker = w.id; a.yaw = .pi; a.pace = dice.range(1.15, 1.4); a.task = "Starting work"; agents.append(a)
    }
    public func costs() -> [(String, Double)] {
        var up = 0.0, power = Gym.area * 0.055, water = 0.0; for o in gym.objects { up += o.def.upkeep; power += (o.def.energy ?? 0) * 0.9; water += (o.def.water ?? 0) * 0.45 }; for w in gym.walls { up += w.def.upkeepPerM * Double(w.width); power += Double(w.width) * (0.25 + (w.def.energyPerM ?? 0)) }; for b in gym.life.boosts where b.until > gym.day { power *= b.power ?? 1 }
        return [("Rent", Gym.area * Content.shared.arch.rent), ("Wages", gym.team.reduce(0) { $0 + $1.wage }), ("Upkeep", up), ("Power and water", power + water), ("Insurance", (8 + Double(gym.walls.count) * 2) * (gym.objects.contains { $0.type == "first_aid" } ? 0.85 : 1)), ("Adverts", gym.adverts), ("Loan interest", gym.loan * 0.0004)]
    }
    /// Holds that go through the machine stay grippy for longer.
    private var scrubbed: Double { (gym.providing("holdwash").isEmpty ? 1 : 0.65) * (gym.life.rule("brush") ? 0.65 : 1) }
    func endDay() {
        if gym.unlocks.contains("r_brand") { earn("Merchandise", (Double(gym.today.visitors) * 0.4).rounded()) }
        for a in agents where a.person != nil { finish(a) }
        earn("Memberships", Double(gym.members) * gym.price("member") / 30); for (k, v) in costs() { spend(k, v) }
        for i in gym.people.indices where gym.people[i].pass == .member && !gym.people[i].friend { let p = gym.people[i], dear = exp(max(0, gym.price("member") / 58 - 1) * 1.7), cross = 1 + 4 * max(0, 0.66 - p.happy) - max(0, p.happy - 0.75); if dice.chance((gym.unlocks.contains("r_membership") ? 0.0018 : 0.0026) * dear * cross * (gym.day - p.last > 21 ? 2.2 : 1)) { gym.people[i].pass = .none; gym.today.left += 1 } }
        let happy: Double = gym.satN > 0 ? gym.sat / Double(gym.satN) : gym.books.last?.happy ?? 0.6
        let routes = gym.walls.flatMap(\.routes), bands = Set(routes.map { Int($0.grade / 3) }).count
        var fresh = 0.0, lanes = 0, charm = 0.0, wallCharm = 0.0, sound = 0.0
        for r in routes { fresh += r.quality * 0.5; fresh += r.freshness(gym.day) * 0.5; fresh -= r.wear * 0.2 }
        if !routes.isEmpty { fresh /= Double(routes.count) }
        for w in gym.walls { lanes += w.lanes; wallCharm += w.def.appeal; sound += w.condition }
        for o in gym.objects { charm += o.def.appeal ?? 0 }
        sound = gym.walls.isEmpty ? 0.7 : sound / Double(gym.walls.count)
        let spread: Double = Double(bands) / 5 * 0.6, room: Double = min(0.4, Double(lanes) / 40), variety: Double = min(1, spread + room)
        let kinds = ["toilet", "change", "locker", "water", "coffee", "shower", "browse", "warmup", "hang", "seat", "firstaid", "snack", "play"].filter { !gym.providing($0).isEmpty }.count
        let looks: Double = min(1, (charm + wallCharm * 0.3) / 12)
        var score: Double = happy * 0.38 + fresh * 0.15 + variety * 0.11
        score += min(1, Double(kinds) / 11) * 0.14; score += looks * 0.09; score += sound * 0.07; score += gym.clean * 0.06
        let target: Double = clamp((score - 0.3) / 0.6 * 5, 0, 5), pace: Double = target > gym.rep ? 0.05 : gym.unlocks.contains("r_brand") ? 0.024 : 0.04
        gym.rep = clamp(gym.rep + (target - gym.rep) * pace, 0, 5)
        gym.today.members = gym.members; gym.today.rep = gym.rep; gym.today.happy = happy; gym.today.money = gym.money; gym.books.append(gym.today); if gym.books.count > 120 { gym.books.removeFirst() }; finishedDay = gym.today
        for i in gym.objects.indices { gym.objects[i].condition = max(0, gym.objects[i].condition - 0.004); if !gym.objects[i].broken, !gym.objects[i].def.spots.isEmpty, gym.objects[i].condition < 0.5, dice.chance(0.06) { gym.objects[i].broken = true; let o = gym.objects[i]; tell(.warn, "\(o.def.name) is out of order", "Tap it to pay for a repair, or hire a maintenance person.", x: Double(o.x), z: Double(o.z)) }; if let s = gym.objects[i].def.sells { gym.objects[i].stock = s.slots } }
        for i in gym.walls.indices { gym.walls[i].condition = max(0.3, gym.walls[i].condition - 0.002); for j in gym.walls[i].routes.indices { gym.walls[i].routes[j].wear = min(1, gym.walls[i].routes[j].wear + 0.004 * scrubbed) } }
        teamDaily()
        if gym.money < 0 && gym.loan < 20000 { borrow(max(3000, -gym.money + 1500)); tell(.warn, "The bank has stepped in", "You ran out of money, so there’s a new loan to pay back. It’s in Money.") }
        if gym.day % 7 == 6, gym.books.count >= 7 { if Sim.run(gym.books.suffix(7)) > 0 { gym.goodWeeks += 1 } }
        gym.floor = min(1, gym.floor + 0.015); gym.day += 1; gym.minute = 412; if gym.day % 2 == 0 { gym.refreshApplicants() }; gym.wants = gym.wants.mapValues { $0 * 2 / 3 }.filter { $0.value > 0 }; for i in gym.walls.indices { if let c = gym.walls[i].closed, c <= gym.day { gym.walls[i].closed = nil; tell(.good, "The \(gym.walls[i].def.name.lowercased()) is open again", "Everybody has been asking.") } }; lifeDaily(); planChoice(); startDay(fresh: true); planDisaster(); changed.insert("day")
        // ice melts back and freezes over again every night, and rock never goes stale
        for i in gym.walls.indices where gym.walls[i].def.wild { for j in gym.walls[i].routes.indices { gym.walls[i].routes[j].day = gym.day; gym.walls[i].routes[j].wear = 0 } }
    }

    public func repair(_ id: Int) -> Bool { guard let i = gym.objects.firstIndex(where: { $0.id == id }) else { return false }; let c = (gym.objects[i].def.cost * 0.12).rounded(); guard can(c) else { return false }; spend("Repairs", c); gym.objects[i].broken = false; gym.objects[i].condition = 1; changed.insert("objects"); return true }

    // ---------------------------------------------------------------- moment to moment
    public func tick(_ dt: Double) {
        time += dt; gym.minute += dt
        if Int(gym.minute) != lastMinute { lastMinute = Int(gym.minute); everyMinute() }
        var i = 0; while i < agents.count { step(agents[i], dt); i += 1 }
        stepTrouble(dt); stepShow(dt); stepShoot(); tilt(dt); apart(dt); agents.removeAll { !$0.visible }; visitorsNow = agents.reduce(0) { $0 + ($1.person != nil ? 1 : 0) }
        if gym.minute >= Sim.shut + 25 || (gym.minute >= Sim.shut - 10 && visitorsNow == 0 && trouble == nil) { endDay() }
    }
    private func everyMinute() {
        while let a = arrivals.first, a.minute <= gym.minute { arrivals.removeFirst(); if visitorsNow + a.people.count > Sim.most { if a.people.contains(where: { invited.contains($0.id) }), isOpen { arrivals.append((gym.minute + 4, a.people, a.night, a.lesson, a.yoga)); arrivals.sort { $0.minute < $1.minute }; continue }; gym.wants[Want.space.rawValue, default: 0] += 1; continue }; let party = nextID; for p in a.people { enter(p, night: a.night, lesson: a.lesson, yoga: a.yoga, party: party) } }
        if Int(gym.minute) == Int(Sim.shut) - 45 { for a in agents where a.person != nil && !(a.night && show != nil) { a.left = 0 } }
        for (k, l) in lines { let here = l.filter { id in agent(id)?.task == "Checking in" }; lines[k] = here
            // the line moved while they were on their way to the end of it
            for (n, id) in here.enumerated() { if let a = agent(id), a.place != n, case .walk = a.todo.first { line(a, k, patience: max(6, a.waitUntil - time)) } } }
        goals(); lifeTick(); clockIn(); disasterTick(); nightTick(); filmTick()
    }
    public var stepsNow: [FirstStep] { gym.steps.prefix(3).compactMap { id in FirstStep.all.first { $0.id == id } } }
    /// What a week of ordinary trading made, leaving out money put into the gym or got back from selling bits of it.
    private static func run(_ week: ArraySlice<DayBook>) -> Double {
        var made: Double = 0
        for d in week { made += d.takings; made -= d.costs; made -= d.income["Sold"] ?? 0; for k in ["Building", "Improvements", "Training", "Inspection"] { made += d.spent[k] ?? 0 } }
        return made
    }
    func stepDone(_ id: String) -> Bool { switch id { case "top": gym.totalSends > 0; case "drink": !gym.providing("water").isEmpty || !gym.providing("snack").isEmpty; case "routes": gym.routesSet > 0; case "clean": gym.team.contains { $0.role == "cleaner" }; case "v25": gym.totalVisitors >= 25; case "wall": gym.walls.count > gym.startWalls; case "s100": gym.totalSends >= 100; case "class": gym.classes; case "course": gym.team.contains { $0.course == "c_rope" || $0.certs.contains("c_rope") }; case "roof": gym.raised > 0; case "rope": gym.walls.contains { $0.def.roped }; case "join": gym.members >= gym.startMembers + 5; default: false } }
    private func goals() {
        if let s = stepsNow.first(where: { stepDone($0.id) }) { gym.steps.removeAll { $0 == s.id }; earn("Rewards", s.pay); let clip = gym.steps.count % 3 == 0; if clip { give(1) }; tell(.goal, "Done: \(s.label.prefix(1).lowercased())\(s.label.dropFirst())", "£\(Int(s.pay)) for you\(clip ? ", and a golden carabiner" : "").") }
        for o in Content.shared.arch.objectives { if let n = o.star, !gym.stars.contains(n), gym.met(o) { gym.stars.append(n); gym.rep = min(5, gym.rep + 0.1); give(1); tell(.goal, "Star earned", o.label + ". \(gym.stars.count) of 5, and a golden carabiner."); changed.insert("star") } }
        if gym.stars.count == 5 && !gym.finished { gym.finished = true; tell(.goal, "\(Content.shared.arch.name) is finished", "Five stars. You can carry on here for as long as you like."); changed.insert("won") }
    }

    func want(_ a: Agent, _ w: Want, _ cost: Double) { a.bubble = w; a.bubbleT = 6; a.happy -= cost; let k = "\(a.id)/\(w.rawValue)"; if wantCool[k].map({ time - $0 > 90 }) ?? true { wantCool[k] = time; gym.wants[w.rawValue, default: 0] += 1; a.thoughts.insert(w.title, at: 0); if a.thoughts.count > 4 { a.thoughts.removeLast() } } }
    func note(_ a: Agent, _ s: String) { if a.thoughts.first != s { a.thoughts.insert(s, at: 0); if a.thoughts.count > 4 { a.thoughts.removeLast() } } }
    func free(_ a: Agent) { if let h = a.hold { if taken[h] == a.id { taken[h] = nil }; a.hold = nil } }
    @discardableResult func enter(_ p: Person, night: Bool, lesson: Bool, yoga: Bool, party: Int) -> Agent {
        let d = Gym.door, side = dice.chance(0.5) ? 1.0 : -1.0, a = Agent(id: nextID, name: p.name, look: p.look, x: d.outside.x + side * dice.range(4, 9), z: d.outside.z + dice.range(-0.2, 0.9)); nextID += 1; a.person = p.id; a.party = party; a.yaw = -side * .pi / 2; a.pace = dice.range(1.1, 1.45); a.night = night; a.lesson = lesson; a.stretching = yoga; a.first = p.visits == 0; a.task = "Arriving"; a.guest = invited.contains(p.id); a.pupil = pupils.contains(p.id)
        if gym.life.visit == gym.day, gym.life.critic == nil, gym.life.draft == nil, gym.minute > 600, p.age >= 22, !night, !lesson, !yoga, !a.guest, !p.friend { gym.life.critic = p.id }
        a.energy = 0.6 + p.fitness * 0.4; a.thirst = dice.range(0, 0.3); a.bladder = dice.range(0, 0.4); a.hunger = dice.range(0, 0.4); a.left = night ? 150 : lesson ? 100 : p.pass == .member ? dice.range(120, 210) : dice.range(95, 165)
        a.todo = [.walk(d.outside.x + dice.range(-0.4, 0.4), d.outside.z - 0.6, 0.5), .walk(d.inside.x + dice.range(-0.4, 0.4), d.inside.z, 0.5), .run { $0.checkIn($1) }]; agents.append(a); gym.today.visitors += 1; gym.totalVisitors += 1; return a
    }

    private func step(_ a: Agent, _ dt: Double) {
        if a.held != nil { a.clipT += dt; a.clip = "dangle0"; a.speed = 0; a.y = damp(a.y, nav.floor(a.x, a.z) + 0.75, 9, dt); return }
        a.clipT += dt; if a.bubbleT > 0 { a.bubbleT -= dt; if a.bubbleT <= 0 { a.bubble = nil } }; if a.cheer > 0 { a.cheer -= dt }
        if a.worker != nil { tire(a, dt) }
        if a.person != nil { a.left -= dt; a.thirst += dt * 0.0045; a.bladder += dt * 0.003; a.hunger += dt * (gym.sponsored("cliffedge") ? 0.0017 : 0.0022) }
        guard let act = a.doing else { if a.part != nil { a.todo = [.pose("idle0", 1)]; return }; a.worker != nil ? work(a) : decide(a); if a.todo.isEmpty { a.todo = [.pose("idle0", 1)] }; return }
        switch act {
        case let .walk(x, z, near):
            if a.path.isEmpty { if hypot(x - a.x, z - a.z) <= max(0.06, near * 0.5) { a.speed = 0; next(a); return }; guard let p = nav.path(a.x, a.z, x, z) else { a.speed = 0; a.stuck += dt; a.clip = "idle1"; if a.stuck > 3 { a.stuck = 0; if !a.flight.isEmpty { a.flight = []; a.home = nil; a.rush = false; return }; a.todo = []; free(a); if a.leaving || !isOpen { a.visible = false; finish(a) } }; return }; a.path = p; a.stuck = 0 }
            let g = a.path[0], dx = g.0 - a.x, dz = g.1 - a.z, d = hypot(dx, dz), last = a.path.count == 1, want = atan2(dx, dz), off = turnBetween(a.yaw, want); a.yaw += clamp(off, -7 * dt, 7 * dt)
            let v = (a.rush ? 2.9 : a.pace) * (last ? clamp(d * 2.2, 0.35, 1) : 1) * clamp(1.25 - abs(off), 0.15, 1); a.speed = damp(a.speed, v, 9, dt); a.clip = "walk"; let m = min(d, a.speed * dt); if d > 1e-6 { 
                // nudged off the line by a crowd, and now there's glass in the way: find another way round
                let nx = a.x + dx / d * m, nz = a.z + dz / d * m; if nav.parted(a.x, a.z, nx, nz), !nav.clear(a.x, a.z, g.0, g.1, wide: 0), a.stuck < 40 { a.path = []; a.stuck += dt; return }; a.x = nx; a.z = nz }; a.stuck += dt; a.nearly = last && d < 0.75 ? a.nearly + dt : 0
            if d - m < (last ? 0.05 : 0.12) || (last && d < near) || a.nearly > 2.5 { a.path.removeFirst(); if a.path.isEmpty { a.speed = 0; a.stuck = 0; a.nearly = 0; next(a) } } else if a.stuck > 45 { a.path = []; a.stuck = 0 }
        case let .slip(x, z, yaw, sec):
            if a.clipT >= 1000 { a.clipT = 0 }; let gap = hypot(a.x - x, a.z - z), k = min(1, dt / max(0.05, sec) * 2.2, 1.7 * dt / max(gap, 1e-6)); a.x = mix(a.x, x, k); a.z = mix(a.z, z, k); a.yaw += turnBetween(a.yaw, yaw) * min(1, dt * 8); a.speed = 0; if hypot(a.x - x, a.z - z) < 0.02 && abs(turnBetween(a.yaw, yaw)) < 0.05 { a.x = x; a.z = z; a.yaw = yaw; next(a) } else if a.clip == "walk" { a.clip = "idle0" }
        case let .pose(c, s): if a.clip != c { a.clip = c; a.clipT = 0 }; a.speed = 0; if s <= dt { next(a) } else { a.doing = .pose(c, s - dt) }
        case let .wait(c, s, ok, then): a.clip = c; a.speed = 0; a.waited += dt; if ok(self, a) { next(a); then(self, a, true) } else if s <= dt { next(a); then(self, a, false) } else { a.doing = .wait(c, s - dt, ok, then) }
        case let .glide(from, to, yaw, sec, c, gone): if a.clip != c { a.clip = c; a.clipT = 0 }; let k = min(1, (gone + dt) / sec); a.x = mix(from.0, to.0, k); a.z = mix(from.2, to.2, k); a.lift = mix(from.1, to.1, k); a.yaw += turnBetween(a.yaw, yaw) * min(1, dt * 9); a.speed = c == "walk" ? hypot(to.0 - from.0, to.2 - from.2) / sec : 0; if k >= 1 { a.speed = 0; next(a) } else { a.doing = .glide(from, to, yaw, sec, c, gone + dt) }
        case let .run(f): next(a); f(self, a)
        case let .march(l, v): guard let g = l.first else { a.speed = 0; next(a); return }; let dx = g.0 - a.x, dz = g.1 - a.z, d = hypot(dx, dz), m = v * dt; a.clip = "walk"; if d <= m { a.x = g.0; a.z = g.1; a.doing = .march(Array(l.dropFirst()), v) } else { a.speed = v; a.yaw += turnBetween(a.yaw, atan2(dx, dz)) * min(1, dt * 8); a.x += dx / d * m; a.z += dz / d * m }
        case let .lead(f): if f(self, a) { a.speed = 0; next(a) }
        case let .climb(c): c.tick(dt, chalk: true, &dice); if c.over { a.climb = nil; next(a); climbed(a, c) } else if c.drops { if c.t > c.splash && c.t - dt <= c.splash { sound(c.frame.def.drop == .pool ? "splash" : "flop", a) } } else if c.phase == .fall && c.t < dt * 1.5 || c.phase == .jump && c.t > 0.55 && c.t - dt <= 0.55 { sound("thud", a) } else if c.phase == .hang && c.t < dt * 1.5 || c.phase == .clip && c.t > c.dur * 0.72 && c.t - dt <= c.dur * 0.72 || c.phase == .clipin && c.t > c.dur * 0.66 && c.t - dt <= c.dur * 0.66 { sound("grip", a) } else if c.phase == .move && c.t < dt * 1.5 && c.step % 3 == 0 { sound("grip", a) }
        case let .belay(c): a.speed = 0; if c.over || a.belays !== c { a.belays = nil; next(a) } else { a.clip = "idle0"; let s = c.frame.facing; a.yaw += turnBetween(a.yaw, s) * min(1, dt * 6) }
        }
        a.y = a.held != nil ? a.y : a.climb != nil ? a.climb!.frame.mat : a.lift != nil && a.clip == "slide0" ? a.lift! : a.lift != nil ? damp(a.y, a.lift!, 16, dt) : damp(a.y, ground(a.x, a.z), 14, dt)
    }
    private func next(_ a: Agent) { if !a.flight.isEmpty { a.flight.removeFirst() } else if !a.todo.isEmpty { a.todo.removeFirst() }; a.path = [] }
    /// People walking don't go through each other.
    private func apart(_ dt: Double) {
        for i in agents.indices { let a = agents[i]; guard a.speed > 0.1 else { continue }; if case .glide = a.doing { continue }; for b in agents where b !== a && b.climb == nil && b.held == nil { let dx = a.x - b.x, dz = a.z - b.z, d = hypot(dx, dz); if d < 0.5 && d > 1e-4 { let k = (0.5 - d) * min(1, dt * 5), side = b.speed > 0.1 ? 1.0 : 0.9, nx = a.x + (dx / d * side - dz / d * 0.7) * k, nz = a.z + (dz / d * side + dx / d * 0.7) * k; if nav.clear(a.x, a.z, nx, nz, wide: 0) && nav.open(nx, nz) { a.x = nx; a.z = nz } } } }
    }

    // ---------------------------------------------------------------- visitors
    /// Go to one of the places at an object, use it, and carry on.
    func use(_ a: Agent, _ o: PlacedObject, _ i: Int, clip: String, secs: Double, task: String, then: @escaping (Sim, Agent) -> Void = { _, _ in }) {
        let key = "\(o.id)/\(i)", s = o.spot(i), sit = s.h > 0; free(a); taken[key] = a.id; a.hold = key; a.task = task
        if (o.def.spots[i].y ?? 0) > 0 { perch(a, o, i, clip: clip, secs: secs, task: task, then: then); return }
        var fx = s.x, fz = s.z; if sit { for (turn, far) in [(0.0, 0.75), (.pi / 2, 0.8), (-.pi / 2, 0.8), (0.0, 1.1), (.pi, 0.9)] { fx = s.x + sin(s.yaw + turn) * far; fz = s.z + cos(s.yaw + turn) * far; if nav.open(fx, fz) && !nav.parted(fx, fz, s.x, s.z) && nav.path(a.x, a.z, fx, fz) != nil { break } }
            if !nav.open(fx, fz), let k = nav.nearest(s.x, s.z) { (fx, fz) = nav.mid(k) } }
        a.todo += [.walk(fx, fz, sit ? 0.3 : 0.12), .run { _, a in a.seat = sit ? s.h : 0.45 }, .slip(s.x, s.z, s.yaw, 0.5), .pose(clip, secs), .run { sim, a in if let k = sim.gym.objects.firstIndex(where: { $0.id == o.id }) { sim.gym.objects[k].condition = max(0, sim.gym.objects[k].condition - 0.0009) }; then(sim, a) }]
        if sit { a.todo += [.slip(fx, fz, s.yaw, 0.4)] }; a.todo += [.run { sim, a in sim.free(a) }]
    }
    func spot(_ what: String, near a: Agent, kind: String? = nil) -> (PlacedObject, Int)? {
        var best: (PlacedObject, Int)?, d = 1e9; for o in gym.providing(what) { for i in o.def.spots.indices where o.def.spots[i].kind != "staff" && !(o.type == "yoga" && i == 0) && (kind == nil || o.def.spots[i].kind == kind) && taken["\(o.id)/\(i)"] == nil { let s = o.spot(i), q = hypot(s.x - a.x, s.z - a.z); if q < d { d = q; best = (o, i) } } }; return best
    }
    func staffed(_ o: PlacedObject) -> [Agent] { agents.filter { $0.worker != nil && $0.hold?.hasPrefix("\(o.id)/") == true && $0.speed == 0 && ["At the counter", "Making pizza"].contains($0.task) } }

    /// How many people a desk can see to at once. A kiosk looks after itself.
    private func serving(_ o: PlacedObject) -> Int { o.def.provides.contains("checkin_self") ? 1 : staffed(o).count }
    private func place(_ o: PlacedObject, _ n: Int) -> (Double, Double) {
        // the first two stand at the desk; the rest make a line that bends when it meets something
        let stands = o.def.spots.indices.filter { o.def.spots[$0].kind == "stand" }; if n < stands.count { let s = o.spot(stands[n]); return (s.x, s.z) }
        let s = o.spot(stands[0]); var x = s.x, z = s.z, dx = -sin(s.yaw), dz = -cos(s.yaw); for _ in stands.count...n { var tries = 0; while tries < 4 && !nav.clear(x, z, x + dx * 0.8, z + dz * 0.8, wide: 0.15) { (dx, dz) = (dz, -dx); tries += 1 }; if tries < 4 { x += dx * 0.8; z += dz * 0.8 } }; return (x, z)
    }
    func checkIn(_ a: Agent) {
        if a.night { a.paid = true; return }
        let known = (person(a.person).map { $0.pass == .member || $0.visits > 0 } ?? false) && !a.night && !a.lesson && !a.stretching, all = gym.providing("checkin"), desks = all + (known || all.isEmpty ? gym.providing("checkin_self") : []); guard let o = desks.min(by: { (lines[$0.id]?.count ?? 0) < (lines[$1.id]?.count ?? 0) }) else { want(a, .queue, 0.2); a.happy -= 0.2; leave(a); return }
        lines[o.id, default: []].append(a.id); a.task = "Checking in"; line(a, o.id, patience: 45 + (person(a.person)?.patience ?? 0.5) * 60)
    }
    private func line(_ a: Agent, _ desk: Int, patience: Double) {
        guard let o = gym.objects.first(where: { $0.id == desk }) else { lines[desk] = nil; checkIn(a); return }
        lines[desk]?.removeAll { agent($0) == nil }; guard let n = lines[desk]?.firstIndex(of: a.id) else { checkIn(a); return }; let p = place(o, n), yaw = o.spot(0).yaw, started = time; a.place = n; a.waitUntil = time + patience; a.path = []
        a.todo = [.walk(p.0, p.1, 0.15), .slip(p.0, p.1, yaw, 0.3), .wait("idle\(a.id % 4)", patience, { s, a in
            guard let i = s.lines[desk]?.firstIndex(of: a.id) else { return true }; return i != n || i < s.serving(o) }, { s, a, ok in
            guard ok else { s.want(a, .queue, 0.12); s.lines[desk]?.removeAll { $0 == a.id }; s.note(a, "I gave up waiting."); s.leave(a); return }
            let left = patience - (s.time - started); if let i = s.lines[desk]?.firstIndex(of: a.id), i < s.serving(o) {
                let behind = s.staffed(o).compactMap { b in s.gym.team.first { $0.id == b.worker } }.max { $0.skill < $1.skill }, k = behind?.skill ?? 0.4, toil = behind.map { s.toil($0) } ?? 1; if behind?.is("friendly") == true { a.happy += 0.012 }; let alone = o.def.provides.contains("checkin_self"); a.todo = [alone ? .pose("browse0", 3.2) : .pose("talk\(a.id % 3)", s.person(a.person)?.pass == .member ? 2.4 : (6.2 - k * 3) * toil * (s.gym.unlocks.contains("r_booking") ? 0.67 : 1)), .run { s, a in s.lines[desk]?.removeAll { $0 == a.id }; s.paid(a) }]
            } else { if s.time - started > 25 { s.want(a, .queue, 0.03) }; s.line(a, desk, patience: max(6, left)) } })]
    }
    private func paid(_ a: Agent) {
        guard let p = person(a.person) else { leave(a); return }; a.paid = true; guestDid(a, "in"); if let c = gym.life.challenge, c.kind == "feast", a.guest { a.hunger = 0.95 }
        if a.lesson || a.stretching { earn("Classes", gym.price("classIntro"), at: a) } else if p.pass != .member { earn("Day passes", gym.passShare(p, first: a.first) * gym.price("dayPass"), at: a) }; sound("till", a)
        if !p.shoes { if let (o, i) = spot("shoehire", near: a) { use(a, o, i, clip: "browse0", secs: 7, task: "Hiring shoes") { s, a in a.rented = true; s.earn("Shoe hire", s.gym.price("shoeHire"), at: a) } } else if gym.providing("shoehire").isEmpty { want(a, .shoes, 0.1) } else if let o = gym.providing("shoehire").first { let q = o.spot(0); a.todo = [.walk(q.x - sin(q.yaw) * 1.1, q.z - cos(q.yaw) * 1.1, 0.4), .wait("idle1", 25, { s, a in s.spot("shoehire", near: a) != nil }, { s, a, ok in if ok, let (o, i) = s.spot("shoehire", near: a) { s.use(a, o, i, clip: "browse0", secs: 6, task: "Hiring shoes") { s, a in a.rented = true; s.earn("Shoe hire", s.gym.price("shoeHire"), at: a) } } else { s.want(a, .shoes, 0.04) }; s.change(a, climbing: true) })]; a.task = "Waiting for hire shoes"; return } }
        change(a, climbing: true)
    }
    func change(_ a: Agent, climbing: Bool) {
        if let (o, i) = spot("change", near: a) ?? spot("seat", near: a, kind: "sit") { use(a, o, i, clip: "shoes0", secs: 6, task: climbing ? "Putting climbing shoes on" : "Changing shoes") { _, a in a.climbing = climbing } }
        else { if climbing { want(a, .seat, 0.03) }; a.todo += [.pose("idle2", 3), .run { _, a in a.climbing = climbing }] }
    }
    private func decide(_ a: Agent) {
        guard let p = person(a.person) else { a.visible = false; return }; if a.leaving { return }; if soak(a) { return }; if a.night, let S = show, nightOut(S, a, p) { return }; if a.cheer > 0 { a.todo = [.pose("cheer0", 3)]; return }
        if a.left <= 0 || a.energy < 0.12 { if unwind(a, p, ["taproom": 0.5, "recovery": 0.5, "spa_change": 0.45]) { return }; leave(a); return }
        if a.stretching { stretch(a); if !a.todo.isEmpty { return } }
        if a.lesson && gym.minute < 1115 { lesson(a); return }
        if a.bladder > 0.85 { if let (o, i) = spot("toilet", near: a) { use(a, o, i, clip: "idle0", secs: 9, task: "In the toilet") { s, a in a.bladder = 0; if let (k, j) = s.spot("wash", near: a) { s.use(a, k, j, clip: "wash0", secs: 4, task: "Washing hands") } }; return } else { want(a, .toilet, 0.03); a.bladder -= 0.25 } }
        if a.thirst > 0.7 { if let (o, i) = spot("water", near: a) { use(a, o, i, clip: "fill0", secs: 4, task: "Getting a drink") { _, a in a.thirst = 0; a.happy += 0.012 }; return } else if gym.providing("water").isEmpty { if let (o, i) = spot("snack", near: a), p.spend > 0.3 { use(a, o, i, clip: "browse0", secs: 5, task: "Buying a drink") { s, a in a.thirst = 0; s.earn("Snacks", 2, at: a) }; return }; want(a, .water, 0.035); a.thirst -= 0.3 } }
        if a.hunger > 0.75, gym.life.rule("packed"), !a.guest, dice.chance(0.33) { a.hunger = 0; a.happy += 0.01; a.task = "Eating their own lunch"; a.todo = [.pose("eat0", 10)]; return }
        if a.hunger > 0.75 && p.spend > 0.25 {
            for (what, item, k) in [("pizza", "Pizza", "pizza"), ("food", "Café", "food")] { if let (o, i) = spot(what, near: a), !staffed(o).isEmpty { use(a, o, i, clip: "browse0", secs: 7, task: "Ordering") { s, a in s.served(a, item, k); if let (t, j) = s.spot("eat", near: a) ?? s.spot("seat", near: a, kind: "sit") { s.use(a, t, j, clip: "eat0", secs: 14, task: "Having something to eat") } }; return } }
            if let (o, i) = spot("snack", near: a) { use(a, o, i, clip: "browse0", secs: 6, task: "Choosing a snack") { s, a in s.earn("Snacks", 2.5, at: a); a.hunger = 0; a.happy += 0.01 }; return } else if gym.providing("snack").isEmpty && gym.providing("food").isEmpty { want(a, .food, 0.015); a.hunger -= 0.4 }
        }
        if a.turns > 0 && a.turns % 2 == 0 && dice.chance(0.75) || a.energy < 0.3 { a.turns += 1; if unwind(a, p, ["recovery": 0.5, "spa_change": 0.35]) || rest(a, p) { return } }
        if a.done.isEmpty && p.age > 15 && a.tried["yoga"] == nil && dice.chance(0.3) { a.tried["yoga"] = 1; if yoga(a) { return } }
        if a.done.isEmpty && dice.chance(0.35), let (o, i) = spot("warmup", near: a) { a.done.insert(-1); use(a, o, i, clip: "stretch\(dice.int(0, 3))", secs: 11, task: "Warming up") { _, a in a.happy += 0.012 }; return }
        if train(a, p) || extras(a, p) { return }
        if dice.chance(0.08), let (o, i) = spot("browse", near: a), p.spend > 0.35 { use(a, o, i, clip: "browse0", secs: 9, task: "Looking round the shop") { s, a in guard let c = o.def.sells, s.dice.chance(0.4), let k = s.gym.objects.firstIndex(where: { $0.id == o.id }), (s.gym.objects[k].stock ?? 0) > 0 else { return }; s.gym.objects[k].stock! -= 1; _ = c; s.earn("Shop", (Sim.shopProfit[o.type] ?? 8) * (s.gym.sponsored("arcterrific") ? 1.15 : 1) * (o.type == "shop_shelf" && s.gym.sponsored("scarper") ? 1.12 : 1), at: a) }; return }
        climb(a, p)
    }
    /// Fingerboard, bar and rings, weights. Regulars come with a plan; newcomers have one go because it looks fun.
    private func train(_ a: Agent, _ p: Person) -> Bool {
        let strong = p.ability > 2, kit = ["fingerboard", "pullup", "weights"], sets = kit.reduce(0) { $0 + (a.tried[$1] ?? 0) }
        guard p.age > 12, sets < (strong ? 3 : 1), dice.chance(strong ? 0.2 : 0.14) else { return false }; var l: [(PlacedObject, Int)] = [], w: [Double] = []
        for o in gym.objects where !o.broken && kit.contains(o.type) { for i in o.def.spots.indices where taken["\(o.id)/\(i)"] == nil { l.append((o, i)); let much: Double = o.type == "weights" ? 0.9 : strong ? 1.3 : 0.45; w.append(much / (1 + 2.5 * Double(a.tried[o.type] ?? 0))) } }
        guard !l.isEmpty else { return false }; let (o, i) = dice.pick(l, weights: w); a.tried[o.type, default: 0] += 1
        let (clip, task) = o.type == "weights" ? (i == 0 ? ("strength2", "Dumbbell presses") : dice.chance(0.5) ? ("strength0", "Kettlebell swings") : ("strength1", "Goblet squats")) : o.type == "pullup" ? ("pullup\(i)", i == 0 ? "Pull-ups" : "Pull-ups on the rings") : ("hang0", strong ? "Hangboard sets" : "Having a go on the hangboard")
        use(a, o, i, clip: clip, secs: strong ? dice.range(16, 26) : 10, task: task) { _, a in a.energy -= 0.05; a.happy += 0.016 }; return true
    }
    /// One go each per visit on the things that are just for fun, or it would be all anybody did.
    private func extras(_ a: Agent, _ p: Person) -> Bool {
        guard dice.chance(0.16) else { return false }; let kid = p.age < 13; var l: [PlacedObject] = [], w: [Double] = []
        for o in gym.objects where !o.broken && a.tried[o.type] == nil && o.def.spots.indices.contains(where: { taken["\(o.id)/\($0)"] == nil }) { let much: Double; switch o.type { case "slackline": much = p.age > 8 ? 0.6 : 0.2; case "treadwall": much = !kid && p.ability > 1.5 ? 0.6 : 0; case "resole": much = p.pass == .member && p.age > 15 ? 0.13 : 0; default: much = fancy(a, p, o) }; if much > 0 { l.append(o); w.append(much) } }
        guard !l.isEmpty, dice.chance(min(1, w.reduce(0, +) * 1.5)) else { return false }; let o = dice.pick(l, weights: w); a.tried[o.type] = 1; if treat(a, p, o) { return true }
        switch o.type {
        case "slackline": slackline(a, p, o)
        case "treadwall":
            // up off the mat first, and down again after
            use(a, o, 0, clip: "tread0", secs: dice.range(14, 24), task: "On the treadwall") { s, a in a.lift = nil; a.energy -= 0.08; a.happy += 0.025; s.note(a, "Climbed forty metres and went nowhere.") }; if let k = a.todo.firstIndex(where: { if case .pose = $0 { return true }; return false }) { a.todo.insert(.run { _, a in a.lift = 0.42 }, at: k) }
        default: use(a, o, 0, clip: "browse0", secs: 5, task: "Dropping shoes off to be resoled") { s, a in s.earn("Shoe repairs", 38, at: a); a.happy += 0.012; s.note(a, "New rubber for the old shoes. They can stay.") }
        }
        return true
    }
    /// Along the webbing at knee height. Most people come off the first time, walk back and have another go.
    private func slackline(_ a: Agent, _ p: Person, _ o: PlacedObject) {
        let key = "\(o.id)/0", s = o.spot(0), back = s.yaw + .pi, high = 0.47, low = 0.06, good = clamp(0.3 + p.ability * 0.06, 0.25, 0.92); free(a); taken[key] = a.id; a.hold = key; a.task = "Having a go on the slackline"
        func at(_ x: Double, _ y: Double, _ z: Double) -> (Double, Double, Double) { let q = o.place.world(x, z); return (q.x, y, q.z) }
        a.todo = [.walk(s.x, s.z, 0.12), .slip(s.x, s.z, s.yaw, 0.5), .glide(at(0.85, low, 1.5), at(0.85, high, 1), s.yaw, 0.7, "idle0", 0)]; var made = false
        for go in 0..<2 where !made {
            let end = dice.chance(good + Double(go) * 0.15) ? 5.15 : dice.range(1.7, 4.4); made = end > 5; a.todo.append(.glide(at(0.85, high, 1), at(end, high, 1), s.yaw, (end - 0.85) / 0.42, "slack0", 0)); if made { break }
            a.todo += [.run { s, a in s.sound("flop", a) }, .glide(at(end, high, 1), at(end, low, 1.55), s.yaw, 0.45, "idle0", 0), .pose("idle1", 1.3)]; if go == 0 { a.todo += [.glide(at(end, low, 1.55), at(0.85, low, 1.55), back, (end - 0.85) / 1.1, "walk", 0), .glide(at(0.85, low, 1.55), at(0.85, high, 1), s.yaw, 0.7, "idle0", 0)] }
        }
        let won = made, off = o.place.world(made ? 5.15 : 3, 1.5); if made { a.todo.append(.glide(at(5.15, high, 1), at(5.15, low, 1.5), s.yaw, 0.6, "idle0", 0)) }
        a.todo += [.run { s, a in a.lift = nil; s.free(a); a.happy += won ? 0.045 : 0.028; if won { s.sound("cheer", a); s.note(a, "Walked the whole slackline!"); a.todo.insert(.pose("cheer0", 2), at: 0) } else { s.note(a, "The slackline is much wobblier than it looks.") } }, .walk(off.x, off.z, 0.4)]
    }
    func rest(_ a: Agent, _ p: Person) -> Bool {
        if dice.chance(0.3), let (o, i) = spot("play", near: a) { use(a, o, i, clip: "mime0", secs: 16, task: "Playing") { _, a in a.happy += 0.02; a.energy = min(1, a.energy + 0.05) }; return true }
        if let (o, i) = spot("seat", near: a, kind: "sit") { let c = ["sit0", "sit1", "sit2"][a.id % 3]; use(a, o, i, clip: c, secs: dice.range(12, 24), task: "Having a rest") { s, a in if s.agents.contains(where: { $0 !== a && $0.person != nil && $0.speed < 0.1 && hypot($0.x - a.x, $0.z - a.z) < 1.8 }) { s.did(a.person, "people", 1) }; a.energy = min(1, a.energy + 0.1); a.happy += 0.012 }; return true }
        if gym.providing("seat").isEmpty { want(a, .seat, 0.02) }; guard let w = gym.walls.randomElement(using: &dice) else { return false }; let f = w.frame, q = f.stand(dice.range(0.5, Double(w.width) - 0.5), f.depth - f.base + dice.range(0.3, 0.8)); guard nav.open(q.x, q.z), !Gym.stage.contains(where: { hypot($0.x - q.x, $0.z - q.z) < $0.r + 0.3 }), !agents.contains(where: { b in b !== a && b.climb == nil && (hypot(b.x - q.x, b.z - q.z) < 0.6 || b.path.last.map { hypot($0.0 - q.x, $0.1 - q.z) < 0.6 } ?? false) }) else { return false }
        let b = f.stand(Double(w.width) / 2); a.task = "Watching"; a.todo = [.walk(q.x, q.z, 0.4), .run { _, a in a.face(b.x, b.z) }, .pose("spectate0", dice.range(8, 14)), .run { _, a in a.energy = min(1, a.energy + 0.06) }]; return true
    }
    private func climb(_ a: Agent, _ p: Person) {
        var list: [(PlacedWall, Route)] = [], ws: [Double] = [], suits = 0, all = 0
        let kit = a.harness || p.harness || !gym.providing("harness").isEmpty, held = canPair(a, p); var bare = false
        for w in gym.walls where w.closed == nil && !blocked(w) && (!gym.jobs.contains(w.id) || setting[w.id] == nil) { var how = keen(p, w.def, paired: held); if w.def.game == true { how *= p.age < 14 ? 2 : p.ability < 3 ? 1.7 : 0.8 }; if w.def.style == "crack" && p.ability < 1.5 { how *= 0.3 }; if w.def.ice { how = p.age < 11 || a.iced ? 0 : 0.75 + p.ropes * 0.9 }; if w.def.landing != nil { how *= p.age < 11 ? 0 : w.routes.contains { a.done.contains($0.id) } ? 1.1 : 1.7 }; if how <= 0 { continue }; if w.def.roped && !kit { bare = true; continue }; for r in w.routes where r.broken == nil { all += 1; let gap = w.def.fixed ? -0.7 : r.grade - p.ability; if gap > 2.2 || gap < -4.5 || (p.age < 14 && r.grade > 1.5 && w.type != "k_kids" && w.def.game != true && !w.def.roped) { continue }; suits += 1; if taken["\(w.id)/\(r.lane)"] != nil { continue }; let k = exp(-pow((gap + 0.7) / 1.7, 2)) * (0.4 + (w.def.fixed ? 0.7 : r.freshness(gym.day))) * (0.5 + r.quality) * (a.done.contains(r.id) ? (w.def.fixed ? 0.35 : 0.12) : 1) * how + 0.02; list.append((w, r)); ws.append(k * (gap < -2.5 ? 0.35 : 1)) } }
        if bare && dice.chance(0.4) { want(a, .harness, 0.02) }
        guard !list.isEmpty else { a.missed += 1; if all > 0 && suits == 0 { want(a, (gym.walls.flatMap(\.routes).map(\.grade).min() ?? 0) > p.ability ? .easier : .harder, 0.05) } else { want(a, .space, a.missed > 1 ? 0.03 : 0.01) }; if !rest(a, p) { a.todo = [.pose("idle1", 6)] }; if a.missed > 5 { a.left = 0 }; return }
        if let id = a.nudge { a.nudge = nil; let k = list.indices.filter { list[$0].0.id == id }; if !k.isEmpty { list = k.map { list[$0] }; ws = k.map { ws[$0] } } }; let (w, r) = dice.pick(list, weights: ws); if w.def.roped { rope(a, p, w, r, with: nil, swaps: 0); return }; let key = "\(w.id)/\(r.lane)"; free(a); taken[key] = a.id; a.hold = key; a.task = "Climbing \(r.name)"; a.turns += 1; if w.def.fixed { board(a, p, w, r); return }; if r.freshness(gym.day) < 0.2 && dice.chance(0.3) { want(a, .fresh, 0.02) }
        let f = w.frame, b = f.stand(r.at), c = Climb(wall: w, route: r, ability: p.ability); c.most = p.patience > 0.6 ? 3 : 2; c.tired = 1 - a.energy; c.boost = gym.buzzing ? 0.7 : 0; c.go(.chalkup, 2.6)
        a.todo = [.walk(b.x, b.z, 0.1), .slip(b.x, b.z, f.facing, 0.3)]; a.todo.append(mount(c, w.id, r.id))
    }
    /// Step up and go, unless the wall has been sold or reset in the meantime.
    func mount(_ c: Climb, _ wall: Int, _ route: Int) -> Act { let w = (id: wall, 0), r = (id: route, 0); return .run { s, a in guard s.gym.walls.contains(where: { $0.id == w.id && (c.onShow || !s.blocked($0)) && $0.routes.contains { $0.id == r.id && $0.broken == nil } }) else { c.over = true; s.free(a); return }; a.climb = c; a.todo.insert(.climb(c), at: 0); if let i = s.gym.walls.firstIndex(where: { $0.id == w.id }), let j = s.gym.walls[i].routes.firstIndex(where: { $0.id == r.id }) { s.gym.walls[i].routes[j].tries += 1; s.gym.walls[i].routes[j].triesToday += 1 } }
    }
    private func climbed(_ a: Agent, _ c: Climb) {
        scored(a, c); free(a); a.done.insert(c.route.id); let b = c.frame.stand(c.route.at, c.kind == .auto ? Rig.Gate.near : c.kind == .free ? 1.1 : 0.62), hard = c.route.grade - c.ability; a.x = b.x; a.z = b.z; if c.drops { landed(a, c) }; a.energy -= (0.035 + c.effort * 0.07) * (c.kind == .free ? 1 : 1.5); a.missed = 0; guestDid(a, "climb"); if c.topped { did(a.person, "grade", c.route.grade) }
        if c.kind == .top, a.guest == false, gym.team.contains(where: { $0.role == "instructor" }), dice.chance(0.3) { did(a.person, "lead", 1) }; if c.kind == .top || c.kind == .lead, dice.chance(0.5) { did(a.person, "people", 1) }
        guard let i = gym.walls.firstIndex(where: { $0.id == c.wall }) else { return }; gym.walls[i].condition = max(0.3, gym.walls[i].condition - 0.0002)
        if let j = gym.walls[i].routes.firstIndex(where: { $0.id == c.route.id }) { gym.walls[i].routes[j].wear = min(1, gym.walls[i].routes[j].wear + 0.0025 * scrubbed); if c.topped { gym.walls[i].routes[j].sends += 1 } }
        a.happy += ((2.2 + c.route.quality * 2 + c.route.freshness(gym.day) * 0.8 - c.route.wear + (c.topped ? 0.3 : -0.2)) - 3) * 0.012 + (c.topped ? (hard > 0.5 ? 0.05 : 0.02) : -0.008)
        if c.topped { a.sends += 1; gym.totalSends += 1; gym.today.sends += 1; edit(a.person) { $0.sends += 1; if hard > 0.5 { $0.ability = min(13, $0.ability + 0.05) } }; stoke(hard > 0.5 ? 0.09 : 0.028); if c.shouted { shoutPaid(a, a.name) }; if hard > 1 { snap("\(a.name) topped \(c.route.label)", V3(a.x, 1.5, a.z), 6) }; if hard > 0.4 { note(a, "Finally got up \(c.route.name)!"); sound("cheer", a); a.todo.insert(.pose("cheer0", 2.6), at: 0); pops.append((a.x, a.y + 2, a.z, "Topped \(c.route.label)!")) } }
        if dice.chance(0.5) { spill(a.x, a.z, 0.35) }; if gym.clean < 0.5 && dice.chance(0.25) { want(a, .clean, 0.025) }
        if c.drops { return }; let back = c.frame.stand(c.route.at + dice.range(-0.4, 0.4), c.frame.def.drop == nil ? 1.5 : 1.1); if c.partner != nil, swap(a, c) { return }; a.todo.append(.walk(back.x, back.z, 0.3))
        // a hard one deserves the bell, and everybody nearby looks up
        if c.topped && hard > 0.4 && !gym.providing("bell").isEmpty && dice.chance(0.55) { a.todo.append(.run { s, a in guard let (o, i) = s.spot("bell", near: a) else { return }; s.use(a, o, i, clip: "ring0", secs: 2.6, task: "Ringing the bell for \(c.route.name)") { s, a in a.happy += 0.03; for b in s.agents where b !== a && b.person != nil && hypot(b.x - a.x, b.z - a.z) < 10 { b.happy += 0.004 } }; if let k = a.todo.lastIndex(where: { if case .pose = $0 { return true }; return false }) { a.todo.insert(.run { s, a in s.sound("bell", a) }, at: k) } }) }
    }
    /// Out over the side, on to the floor in front, and rather pleased about it.
    private func landed(_ a: Agent, _ c: Climb) {
        guard let d = c.frame.def.drop else { return }; let e = c.frame.exit(c.route.at); a.x = e.x; a.z = e.z; a.y = 0; a.yaw = c.frame.facing + .pi; if !nav.open(a.x, a.z), let k = nav.nearest(a.x, a.z) { (a.x, a.z) = nav.mid(k) }; a.happy += c.topped ? 0.03 : 0.018; a.cheer = 0
        if dice.chance(0.2) { note(a, dice.pick(d == .pit ? ["I live in the foam now.", "I have lost a sock in there. I am at peace with it.", "Falling off is the best bit!"] : d == .bag ? ["Again! Again!", "Best nap of the week.", "I would like one of those at home."] : ["It is warm! It is actually warm!", "There is a duck.", "Up my nose. Worth it."])) }
        let q = c.frame.place(c.frame.dropTo(c.route.at, 0).u + dice.range(-0.6, 0.6), 0, c.frame.reach + dice.range(0.9, 1.5)); a.todo.append(.walk(q.x, q.z, 0.4))
    }
    private func spill(_ x: Double, _ z: Double, _ amount: Double) { let less: Double = (gym.life.rule("shoes") ? 0.65 : 1) * (gym.life.rule("liquid") ? 0.6 : 1), n = amount * less; gym.floor = min(1, gym.floor + 0.0011 * less); if let i = gym.dirt.firstIndex(where: { hypot($0.x - x, $0.z - z) < 0.9 }) { gym.dirt[i].amount = min(1, gym.dirt[i].amount + n * 0.5) } else if gym.dirt.count < 36 { gym.dirt.append(Dirt(id: gym.id(), x: x + dice.range(-0.3, 0.3), z: z + dice.range(-0.3, 0.3), amount: n)) }; changed.insert("dirt") }
    private func lesson(_ a: Agent) {
        guard let w = gym.walls.filter({ $0.def.landing == nil && $0.routes.contains { $0.grade < 3 } }).min(by: { ($0.routes.map(\.grade).min() ?? 9) < ($1.routes.map(\.grade).min() ?? 9) }) else { a.lesson = false; return }
        let f = w.frame, group = agents.filter { $0.lesson }, i = Double(group.firstIndex { $0 === a } ?? 0), W = Double(w.width), q = f.stand(clamp(W / 2 + (i - 2.5) * 0.8, 0.3, W - 0.3), 2.3 + (Int(i) % 2 == 0 ? 0 : 0.55)), t = f.stand(W / 2, 1); a.task = "Beginners’ class"
        a.todo = [.walk(q.x, q.z, 0.2), .run { _, a in a.face(t.x, t.z) }, .wait("spectate0", 60, { s, _ in s.gym.minute >= 1115 }, { s, a, _ in a.happy += 0.09; a.lesson = false; s.edit(a.person) { $0.ability += 0.4 } })]
    }
    func leave(_ a: Agent) {
        a.leaving = true; a.lift = nil; free(a); let d = Gym.door; if a.climbing { change(a, climbing: false) }; a.todo.append(.run { _, a in a.harness = false }); if a.rented, let (o, i) = spot("shoehire", near: a) { use(a, o, i, clip: "browse0", secs: 3, task: "Handing shoes back") }
        a.todo += [.run { _, a in a.task = "Heading home" }, .walk(d.inside.x + dice.range(-0.4, 0.4), d.inside.z, 0.5), .walk(d.outside.x + dice.range(-0.6, 0.6), d.outside.z - 0.6, 0.5), .run { s, a in s.finish(a) }, .walk(d.outside.x + (dice.chance(0.5) ? 1 : -1) * dice.range(6, 9), d.outside.z + dice.range(0, 0.8), 0.5), .run { _, a in a.visible = false }]
    }
    func goHome(_ a: Agent) { free(a); a.resting = false; a.lift = nil; a.worker = nil; a.leaving = true; let d = Gym.door; a.todo = [.walk(d.inside.x, d.inside.z, 0.5), .walk(d.outside.x, d.outside.z, 0.6), .run { _, a in a.visible = false }] }
    /// The visit is over: how was it, and will they join?
    private func finish(_ a: Agent) {
        guard let p = person(a.person) else { return }; let id = a.person; a.person = nil; defer { a.person = nil }; edit(id) { $0.last = gym.day }; guard a.paid else { gym.sat += 0.25; gym.satN += 1; edit(id) { $0.happy = min($0.happy, 0.42) }; return }
        let looks = gym.objects.reduce(0) { $0 + ($1.def.appeal ?? 0) } + gym.walls.reduce(0) { $0 + $1.def.appeal * 0.1 }, s = clamp(a.happy - gym.floor * 0.12 + min(0.08, looks * 0.012) + touches(a, p), 0, 1); wroteHome(a, p, s); gym.sat += s; gym.satN += 1
        edit(id) { $0.happy = $0.visits > 0 ? $0.happy * 0.7 + s * 0.3 : s; $0.visits += 1 }; guard p.pass == .none, !p.friend, p.age >= 14 else { return }
        let room = clamp(1 - Double(gym.members) / (Content.shared.arch.catchment * (0.45 + gym.rep * 0.14)), 0, 1), price = exp(-max(0, gym.price("member") / 58 - 1) * 1.6)
        var c = clamp((s - 0.58) * 0.5, 0, 0.2) * (p.visits > 0 ? 1.5 : 0.7); if gym.day < 14 { c = max(c, clamp((s - 0.535) * 0.92, 0, 0.22)) }; if a.first && a.lesson == false && a.look == p.look && a.done.isEmpty { c *= 0.6 }
        if dice.chance(c * price * room) { edit(id) { $0.pass = .member; $0.since = gym.day; $0.weekly = clamp(dice.bell(2, 0.7), 0.7, 4.5); $0.shoes = $0.shoes || dice.chance(0.6) }; gym.today.joined += 1; pops.append((a.x, a.y + 2.1, a.z, "New member!")); sound("join", a) }
    }

    // ---------------------------------------------------------------- the team
    private func work(_ a: Agent) {
        guard let w = gym.team.first(where: { $0.id == a.worker }) else { goHome(a); return }; let late = gym.minute > Sim.shut - 8, slow = (1.45 - w.skill * 0.7 - w.mood * 0.2) * toil(w); if !w.due(gym.minute) { goHome(a); return }; a.resting = false; if takeBreak(a, w) { return }; if late { a.task = "Locking up"; a.todo = [.pose("idle0", 4)]; return }
        switch w.role {
        case "reception": counter(a, "checkin")
        case "cafe": counter(a, "coffee"); case "chef": counter(a, "pizza"); case "retail": counter(a, "buy")
        case "setter":
            guard let id = gym.jobs.first(where: { setting[$0] == nil || setting[$0] == a.id }), let wall = gym.walls.first(where: { $0.id == id }) else { if dice.chance(0.4), let (o, i) = spot("holdwash", near: a) { use(a, o, i, clip: "browse0", secs: 12, task: "Washing holds") } else if dice.chance(0.5), let (o, i) = spot("holds", near: a) { use(a, o, i, clip: "browse0", secs: 10, task: "Sorting holds") } else { stroll(a, "Checking the holds", "inspect0") }; return }
            if (0..<wall.lanes).contains(where: { taken["\(id)/\($0)"] != nil && taken["\(id)/\($0)"] != a.id }) { setting[id] = a.id; a.task = "Waiting for the wall to clear"; a.todo = [.pose("inspect0", 3)]; return }
            setting[id] = a.id; for i in 0..<wall.lanes { taken["\(id)/\(i)"] = a.id }; let f = wall.frame, W = Double(wall.width); a.task = "Setting the \(wall.def.name.lowercased())"; a.todo = []
            for i in 0..<wall.lanes { let q = f.stand((Double(i) + 0.5) * W / Double(wall.lanes), 0.75); a.todo += [.walk(q.x, q.z, 0.12), .slip(q.x, q.z, f.facing, 0.3), .pose("setting0", 9 * slow * (gym.unlocks.contains("r_settools") ? 0.65 : 1) * (gym.providing("holds").isEmpty ? 1 : 0.85) * (wall.def.roped ? 1.3 : 1))] }
            a.todo.append(.run { s, a in s.setting[id] = nil; for i in 0..<wall.lanes { s.taken["\(id)/\(i)"] = nil }; s.gym.jobs.removeAll { $0 == id }; s.newRoutes(id, by: w) })
        case "cleaner":
            guard let d = gym.dirt.filter({ q in !agents.contains { $0 !== a && $0.dirt == q.id } && nav.open(q.x, q.z) }).max(by: { $0.amount - hypot($0.x - a.x, $0.z - a.z) * 0.04 < $1.amount - hypot($1.x - a.x, $1.z - a.z) * 0.04 }) else { gym.floor = max(0, gym.floor - 0.01); stroll(a, "Tidying up", "clean0"); return }
            a.dirt = d.id; a.task = "Mopping"; a.todo = [.walk(d.x, d.z - 0.7, 0.35), .run { _, a in a.face(d.x, d.z) }, .pose("clean0", 6 * slow), .run { s, a in s.gym.dirt.removeAll { $0.id == d.id }; s.gym.floor = max(0, s.gym.floor - 0.035 * (0.6 + w.skill) * (w.is("meticulous") ? 1.25 : 1)); a.dirt = nil; s.changed.insert("dirt") }]
        case "maintenance":
            if let o = gym.objects.filter({ $0.broken || $0.condition < 0.75 && !$0.def.spots.isEmpty }).min(by: { ($0.broken ? 0 : $0.condition) < ($1.broken ? 0 : $1.condition) }), taken["\(o.id)/0"] == nil { use(a, o, 0, clip: "setting0", secs: 10 * slow, task: "Mending the \(o.def.name.lowercased())") { s, _ in if let i = s.gym.objects.firstIndex(where: { $0.id == o.id }) { s.gym.objects[i].condition = 1; s.gym.objects[i].broken = false } } } else { if let i = gym.walls.indices.min(by: { gym.walls[$0].condition < gym.walls[$1].condition }) { gym.walls[i].condition = min(1, gym.walls[i].condition + (w.is("meticulous") ? 0.002 : 0.001)) }; stroll(a, "Checking everything’s safe", "inspect0") }
        case "instructor":
            if teachesYoga, gym.minute > Sim.yogaStarts - 12, gym.minute < Sim.yogaEnds - 6, let o = gym.providing("yoga").first, taken["\(o.id)/0"] == nil { use(a, o, 0, clip: "yoga0", secs: Sim.yogaEnds - gym.minute, task: "Teaching yoga") { s, _ in s.gym.classesRun += 1 }; return }
            if gym.classes, gym.minute > 1060, gym.minute < 1115, gym.day % 7 != 6, let wall = gym.walls.filter({ $0.def.landing == nil && $0.routes.contains { $0.grade < 3 } }).min(by: { ($0.routes.map(\.grade).min() ?? 9) < ($1.routes.map(\.grade).min() ?? 9) }) { let f = wall.frame, q = f.stand(Double(wall.width) / 2, 1.05); a.task = "Teaching the beginners’ class"; a.todo = [.walk(q.x, q.z, 0.15), .slip(q.x, q.z, f.facing + .pi, 0.3), .pose("instruct0", max(4, 1115 - gym.minute)), .run { s, _ in s.gym.classesRun += 1 }] }
            else if let b = agents.filter({ $0.person != nil && $0.climb == nil && $0.speed == 0 && $0.hold == nil }).randomElement(using: &dice), nav.open(b.x + 0.8, b.z) { a.task = "Giving tips"; a.todo = [.walk(b.x + 0.8, b.z, 0.3), .run { _, a in a.face(b.x, b.z); b.happy += 0.01 }, .pose("talk1", 6)] } else { stroll(a, "Looking out for people", "spectate0") }
        case "coach": // an hour with one climber: they pay, they enjoy it, and they get a little stronger
            if let b = agents.filter({ $0.person != nil && !$0.coached && $0.climb == nil && $0.speed == 0 && $0.hold == nil && $0.left > 25 }).randomElement(using: &dice), nav.open(b.x + 0.8, b.z) { b.coached = true; a.task = "Coaching"; a.todo = [.walk(b.x + 0.8, b.z, 0.3), .run { s, a in a.face(b.x, b.z); b.happy += 0.05 * (0.6 + w.skill); if let q = b.person { s.edit(q) { $0.ability = min(12, $0.ability + 0.04 * (0.6 + w.skill)) } }; if s.dice.chance(0.5) { s.earn("Coaching", 18, at: b) } }, .pose("instruct0", 9), .pose("talk1", 5)] } else { stroll(a, "Watching how people move", "spectate0") }
        case "manager": if dice.chance(0.45), let (o, i) = spot("admin", near: a) { use(a, o, i, clip: "sit10", secs: 25, task: "Doing the paperwork") } else { stroll(a, "Walking the floor", "inspect0") }
        default: stroll(a, "Working", "idle0")
        }
    }
    private func counter(_ a: Agent, _ what: String) {
        // the pizza chef stands right up at the worktop
        let chef = what == "pizza", up = chef ? 0.28 : 0
        for o in gym.providing(what) { for i in o.def.spots.indices where o.def.spots[i].kind == "staff" { let k = "\(o.id)/\(i)", s = o.spot(i); if taken[k] == a.id { a.task = chef ? "Making pizza" : "At the counter"; a.todo = [.pose(chef ? "pizza0" : "deskStaff\(a.id % 2)", 12)]; return }; if taken[k] == nil { free(a); taken[k] = a.id; a.hold = k; a.task = "Going to the counter"; a.todo = [.walk(s.x, s.z, 0.1), .slip(s.x + sin(s.yaw) * up, s.z + cos(s.yaw) * up, s.yaw, 0.4), .run { _, a in a.task = "At the counter" }]; return } } }
        stroll(a, "Waiting for a counter to work at", "idle2")
    }
    func stroll(_ a: Agent, _ task: String, _ clip: String) {
        a.task = task; let b = Gym.bounds; for _ in 0..<8 { let x = dice.range(b.x0 + 1, b.x1 - 1), z = dice.range(b.z0 + 1, b.z1 - 1); if nav.open(x, z), let k = nav.at(x, z), nav.cost[k] < 0.5 { a.todo = [.walk(x, z, 0.4), .pose(clip, dice.range(7, 13))]; return } }; a.todo = [.pose(clip, 6)]
    }
    func newRoutes(_ id: Int, by who: Worker?, quiet: Bool = false) {
        let w = who ?? Worker(id: 0, name: "The setting crew", role: "setter", female: false, skill: 0.7, mood: 0.8, wage: 0, look: 0)
        guard let i = gym.walls.firstIndex(where: { $0.id == id }) else { return }; let q = gym.walls[i]; var n = gym.next, d = dice; let v = Volume.arrange(q.def, width: q.width, dice: &d); gym.walls[i].volumes = v; gym.walls[i].bare = nil; gym.walls[i].bites = nil; gym.walls[i].routes = RouteSetter.setWall(q.def, width: q.width, volumes: v, setter: w.name, skill: min(1, w.skill + (w.is("creative") ? 0.12 : 0)), day: gym.day, palette: Content.shared.holdColors.count, mix: w.is("crusher") ? [2.4, 2.7, 2.5, 1.6, 0.8] : [3, 3, 2.2, 1, 0.3], dice: &d) { n += 1; return n }; gym.next = n; dice = d; gym.routesSet += gym.walls[i].routes.count; gym.walls[i].condition = min(1, q.condition + 0.05); changed.insert("walls"); let p = q.frame.stand(Double(q.width) / 2); if quiet { return }
        tell(.good, "Fresh routes are up", "\(w.name) has set \(gym.walls[i].routes.count) new ones on the \(q.def.name.lowercased()).", x: p.x, z: p.z)
    }
}
