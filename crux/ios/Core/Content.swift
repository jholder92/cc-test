import Foundation

public struct Spot: Codable { public var x: Double, z: Double, yaw: Double, kind: String, h: Double?, y: Double? }

public struct ObjectDef: Codable, Identifiable {
    public struct Sells: Codable { public var slots: Int }
    public var id: String, name: String, cat: String, w: Int, d: Int, cost: Double, upkeep: Double, spots: [Spot], provides: [String]
    public var capacity: Double?, staffRole: String?, appeal: Double?, desc: String, energy: Double?, water: Double?, comfort: Double?, walkable: Bool?, unlock: String?, sells: Sells?, stars: Double?
}

public struct WallDef: Codable, Identifiable {
    public struct Seg: Codable { public var len: Double, angle: Double }
    public struct Relief: Codable { public var tile: Double, rows: [Double], h: [[Double]] }
    public struct Hire: Codable { public var price: Double }
    public var id: String, name: String, discipline: String, group: String, profile: [Seg], fold: Double?, relief: Relief?, defW: Double, fallZone: Double, costPerM: Double, upkeepPerM: Double, laneWidth: Double, appeal: Double, gradeRange: [Double], unlock: String?, desc: String, widths: [Int], foot: [Int], style: String?
    /// The weakest climber who'd bother with it, and how far over it leans, if that can be changed.
    public var minAbility: Double?, tilts: [Double]?
    /// What you fall into, on the walls you drop off: "pit", "bag" or "pool".
    public var landing: String?
    /// Has a projector pointed at it.
    public var game: Bool?, room: Bool?, hire: Hire?, energyPerM: Double?
}

public struct RoleDef: Codable, Identifiable { public var id: String, name: String, baseSalary: Double, desc: String }
public struct Check: Codable { public var label: String, kind: String, param: String?, target: Double, star: Int? }
public struct GymGrade: Codable { public var n: Int, name: String, fee: Double, blurb: String, checks: [Check], gives: [String], list: [String] }
public struct Tint: Codable, Identifiable { public var id: String, name: String, color: String?, hex: String?; public var value: String { color ?? hex ?? "#888888" } }
public struct Edge: Codable, Hashable { public var x: Int, z: Int, dir: Int, door: Bool?, window: Bool? = nil }

public extension GymGrade {
    /// What reaching this grade puts within reach, by name.
    var opens: [String] {
        let c = Content.shared!; var l: [String] = []; for w in c.walls { if let u = w.unlock, gives.contains(u), !l.contains(w.name) { l.append(w.name) } }; for o in c.objects { if let u = o.unlock, gives.contains(u), !l.contains(o.name) { l.append(o.name) } }
        if gives.contains("r_events") { l.append("Comps and socials") }; for q in c.courses where q.grade == n { l.append(q.name + " course") }; return l
    }
}

/// Something somebody on the team can go away and learn. It opens things up for the whole gym.
public struct Course: Codable, Identifiable { public var id: String, name: String, role: [String], days: Int, cost: Double, grade: Int, after: String?, gives: [String], desc: String, list: [String] }
public struct Improvement: Codable, Identifiable { public var id: String, name: String, group: String, cost: Double, grade: Int, after: String?, desc: String }
/// A building you can run a gym in.
public struct Site: Codable, Identifiable {
    public struct Roof: Codable { public var to: Double, cost: Double }
    public struct Start: Codable { public var role: String, skill: Double }
    public var id: String, sub: String, side = false, free = false, grade: Int, unlocks: [String], roof: [Roof], arch: Content.Arch, lot: Content.Lot, partitions: [Edge], team: [Start], startWalls: [Content.StartWall], startObjects: [Content.StartObject], landCost: Double
}

extension Site {
    /// What you're told on the first morning.
    public var hello: String { switch id {
        case "arch": "Two walls, a desk and a few regulars. Doors open at seven."
        case "local": "It’s tired and it’s low, but the frame will take a taller roof. Open Gym, then Headroom, for how to get your first ropes."
        case "hackney": "Ropes, a lead wall, a pizza oven and a full diary. The rent matches the postcode, so watch the money."
        case "urban": "Fourteen metres of nave and not much floor. Build upwards."
        case "mega": "It’s enormous and there’s nothing in it. Hire a route setter, then build a first wall, somewhere to hire shoes and a toilet."
        case "comp": "The federation is watching. Hard routes, a coach and a big crowd are what they’re after."
        case "community": "The town has never had a climbing wall. Easy routes and classes will go a long way."
        case "sandbox": "One of everything, and nothing to prove. Move it all about."
        default: "An empty hall and plenty of money. A desk, somebody to run it and a route setter will get people climbing. After that, build whatever you like." } }
    /// Can you start here yet? `reached` counts how many of the main gyms you've earned.
    public func open(_ reached: Int) -> Bool { free || (side ? reached > 0 : (Content.shared.gyms.filter { !$0.side }.firstIndex { $0.id == id } ?? 0) <= reached) }
}

public struct Content: Codable {
    public struct Arch: Codable { public var money: Double, rep: Double, members: Int, difficulty: Double, objectives: [Check], catchment: Double, demand: Double, abilityMix: Double, name: String, desc: String, height: Double, rent: Double }
    public struct Lot: Codable { public var w: Int, h: Int, plot: Int, owned: [Bool], entrance: Door }
    public struct Door: Codable { public var x: Int, z: Int, side: Int }
    public struct StartWall: Codable { public var type: String, x: Int, z: Int, rot: Int, width: Int, color: String }
    public struct StartObject: Codable { public var type: String, x: Int, z: Int, rot: Int }
    public var objects: [ObjectDef], walls: [WallDef], roles: [RoleDef], grades: [GymGrade], women: [String], men: [String], surnames: [String], arch: Arch, lot: Lot, partitions: [Edge], prices: [String: Double], startWalls: [StartWall], startObjects: [StartObject], gyms: [Site], courses: [Course], improvements: [Improvement], prizes: [Prize], palettes: [Tint], holdColors: [Tint], nights: [NightDef], guests: [Star], acts: [PopAct], rooms: [RoomPlan]

    public internal(set) static var shared: Content! = nil
    private static var object: [String: ObjectDef] = [:], wall: [String: WallDef] = [:], role: [String: RoleDef] = [:]
    public static func load(_ data: Data) throws {
        let c = try JSONDecoder().decode(Content.self, from: data); shared = c
        object = Dictionary(uniqueKeysWithValues: c.objects.map { ($0.id, $0) }); wall = Dictionary(uniqueKeysWithValues: c.walls.map { ($0.id, $0) }); role = Dictionary(uniqueKeysWithValues: c.roles.map { ($0.id, $0) })
    }
    public static func site(_ id: String) -> Site { shared.gyms.first { $0.id == id } ?? shared.gyms[0] }
    /// Which building everything else is asking about: one at a time, with its roof as high as it has been raised.
    /// The building we're in, and how often its roof has gone up.
    public private(set) static var here = "arch", risen = 0
    public static func enter(_ id: String, raised: Int = 0) {
        let s = site(id); here = s.id; risen = raised; shared.arch = s.arch; shared.lot = s.lot; shared.partitions = s.partitions; shared.startWalls = s.startWalls; shared.startObjects = s.startObjects
        if raised > 0, !s.roof.isEmpty { shared.arch.height = s.roof[min(raised, s.roof.count) - 1].to }
    }
    /// The inside walls and extra land of one particular gym.
    static func fit(_ g: Gym) { shared.partitions = g.parts; let l = site(g.site).lot; shared.lot.owned = l.owned; for i in g.land where shared.lot.owned.indices.contains(i) { shared.lot.owned[i] = true } }
    static func fit(_ l: Lot, _ p: [Edge]) { shared.lot = l; shared.partitions = p }
    /// The file with this building's walls in it. The arch is all one piece.
    public static func shell(_ id: String) -> String? { id == "arch" ? nil : id == "local" ? "shed" : "shell_" + id }
    /// Improvements that do something here so far.
    public static let useful: Set<String> = ["r_settools", "r_padding", "r_membership", "r_booking", "r_marketing", "r_hr", "r_safety", "r_brand", "r_holdwash"]
    public static func object(_ id: String) -> ObjectDef { object[id]! }
    public static func wall(_ id: String) -> WallDef { wall[id]! }
    public static func role(_ id: String) -> RoleDef { role[id]! }
}

/// What people can want and not get. Each has one obvious answer.
public enum Want: String, Codable, CaseIterable {
    case water, toilet, shoes, seat, food, space, fresh, clean, queue, harder, easier, harness
    public var title: String { switch self { case .water: "Nothing to drink"; case .toilet: "No toilet free"; case .shoes: "No hire shoes"; case .seat: "Nowhere to sit"; case .food: "Hungry"; case .space: "Not enough wall"; case .fresh: "Stale routes"; case .clean: "Dirty floor"; case .queue: "Waiting at the desk"; case .harder: "Too easy"; case .easier: "Too hard"; case .harness: "No harness to hire" } }
    public var answer: String { switch self { case .water: "Build a water fountain."; case .toilet: "Build another toilet."; case .shoes: "Build a hire shoe rack."; case .seat: "Build a bench or a sofa."; case .food: "A vending machine will do to begin with."; case .space: "Build another wall, or a wider one."; case .fresh: "Reset your oldest wall."; case .clean: "Hire a cleaner."; case .queue: "Hire another receptionist, or build a second desk."; case .harder: "Build a steeper wall."; case .easier: "Build a slab, or reset with easier routes."; case .harness: "Build a rope and harness store." } }
    public var fix: String? { switch self { case .water: "fountain"; case .toilet: "toilet"; case .shoes: "shoe_rack"; case .seat: "bench"; case .food: "vending"; case .harness: "rope_store"; default: nil } }
    public var symbol: String { switch self { case .water: "drop.fill"; case .toilet: "toilet.fill"; case .shoes: "shoe.fill"; case .seat: "chair.fill"; case .food: "takeoutbag.and.cup.and.straw.fill"; case .space: "person.3.fill"; case .fresh: "arrow.triangle.2.circlepath"; case .clean: "sparkles"; case .queue: "hourglass"; case .harder: "flame.fill"; case .easier: "tortoise.fill"; case .harness: "figure.climbing" } }
}

/// The first things to do, with a small reward for each.
public struct FirstStep: Identifiable { public let id: String, label: String, tip: String, pay: Double; public var late = false
    public static let all = [
        FirstStep(id: "top", label: "Watch a climber top out", tip: "Tap somebody on a wall to follow them up.", pay: 100),
        FirstStep(id: "drink", label: "Give people a drink", tip: "Build, then Comforts: a water fountain is the quickest answer.", pay: 250),
        FirstStep(id: "routes", label: "Set some fresh routes", tip: "Tap a wall and choose Reset. Your setter does the rest.", pay: 300),
        FirstStep(id: "clean", label: "Hire a cleaner", tip: "Team, then Hire. Chalk gets everywhere.", pay: 250),
        FirstStep(id: "v25", label: "Welcome 25 visitors", tip: "They’ll come. Keep the doors open.", pay: 300),
        FirstStep(id: "wall", label: "Build another wall", tip: "Build, then Walls. More climbing, happier people.", pay: 600),
        FirstStep(id: "s100", label: "See 100 routes finished", tip: "More walls means more climbing.", pay: 400),
        FirstStep(id: "class", label: "Start a beginners’ class", tip: "Hire an instructor, then turn classes on in Team.", pay: 400, late: true),
        FirstStep(id: "course", label: "Send an instructor on the rope course", tip: "Hire an instructor, then look for Courses in Team.", pay: 500, late: true),
        FirstStep(id: "roof", label: "Raise the roof", tip: "Open Gym, then Headroom. The frame will take it.", pay: 800, late: true),
        FirstStep(id: "rope", label: "Open your first roped wall", tip: "Build, then Ropes. People will need a harness store too.", pay: 1000, late: true),
        FirstStep(id: "join", label: "Sign up 5 new members", tip: "Happy visitors join on their way out.", pay: 500, late: true),
    ]
}
