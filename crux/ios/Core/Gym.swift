import Foundation

public struct PlacedObject: Codable, Identifiable, Equatable { public var id: Int, type: String, x: Int, z: Int, rot: Int, bought: Int, condition = 1.0, broken = false, stock: Int? = nil
    public var def: ObjectDef { Content.object(type) }
    public var place: Placement { Placement(x: Double(x), z: Double(z), rot: rot, w: Double(def.w), d: Double(def.d)) }
    public func spot(_ i: Int) -> (x: Double, z: Double, yaw: Double, h: Double) { let s = def.spots[i], p = place.world(s.x, s.z); return (p.x, p.z, s.yaw + Placement.yaw(rot), s.h ?? 0) }
}
public struct PlacedWall: Codable, Identifiable { public var id: Int, type: String, x: Int, z: Int, rot: Int, width: Int, color: String, bought: Int, routes: [Route] = [], condition = 1.0, volumes: [Volume]? = nil
    /// Adjustable boards: how far over one is, where it's on its way to, and where you've said it should stay.
    public var lean: Double? = nil, toward: Double? = nil, locked: Double? = nil
    /// Every hold has left.
    public var bare: Bool? = nil
    /// Holes something with a lot of teeth has left.
    public var bites: [Bite]? = nil
    /// Shut until this day.
    public var closed: Int? = nil
    public var def: WallDef { Content.wall(type) }
    public var frame: WallFrame { WallFrame(def, x: x, z: z, rot: rot, width: width, volumes: volumes ?? [], lean: lean) }
    public var lanes: Int { max(1, Int(((Double(width) - (def.landing == nil ? 0 : Drop.walk)) / def.laneWidth).rounded(.down))) }
    public var age: Int { routes.first?.day ?? 0 }
}
public struct Worker: Codable, Identifiable { public var id: Int, name: String, role: String, female: Bool, skill: Double, mood: Double, wage: Double, look: Int, days = 0
    /// Away on a course until this day, and what they've passed.
    public var away = -1, course = "", certs: [String] = []
    /// What they're like, how tired they are, the hours they work ("all", "early" or "late"), and how their breaks have been going.
    public var traits: [String] = [], tired = 0.0, shift = "all", worn = 0.0, sat = 0, stood = 0
    var satToday = 0, stoodToday = 0, hours = 0.0, flagging = 0.0 }
public extension WallDef { /// Climbed on a rope or an auto belay.
    var roped: Bool { ["toprope", "lead", "autobelay"].contains(discipline) }; var tall: Double { profile.reduce(0) { $0 + cos($1.angle * .pi / 180) * $1.len } } }
public enum Pass: String, Codable { case none, member }
public struct Person: Codable, Identifiable { public var id: Int, name: String, female: Bool, age: Int, ability: Double, fitness: Double, patience: Double, spend: Double, look: String, pass: Pass = .none, happy = 0.6, visits = 0, last = -9, weekly = 2.0, since = 0, sends = 0, friend = false, shoes = false
    /// How much they like ropes, whether they can hold somebody else's and climb above their own, and whether the harness is theirs.
    public var ropes = 0.5, belays = false, leads = false, harness = false }
extension Person { func roped(_ dice: inout Dice) -> Person { var p = self; guard age >= 14 else { p.ropes = dice.range(0.3, 0.9); return p }; p.ropes = dice.range(0, 1); p.leads = dice.chance(clamp((ability - 1.6) / 4.5, 0, 0.75)); p.belays = p.leads || (ability > 1.2 && dice.chance(0.68)) || dice.chance(0.2); p.harness = p.leads || dice.chance(p.belays ? 0.55 : 0.12); return p } }
public struct DayBook: Codable, Identifiable { public var day = 0, visitors = 0, joined = 0, left = 0, sends = 0, income: [String: Double] = [:], spent: [String: Double] = [:], happy = 0.0, members = 0, rep = 0.0, money = 0.0
    public var id: Int { day }; public var takings: Double { income.values.reduce(0, +) }; public var costs: Double { spent.values.reduce(0, +) } }
public struct Note: Codable, Identifiable { public enum Kind: String, Codable { case good, info, warn, bad, goal }; public var id: Int, kind: Kind, title: String, body: String, day: Int, minute: Double, x: Double?, z: Double? }
public struct Booking: Codable, Identifiable { public var id: Int, night: String, day: Int, done = false
    /// Which wall to hold it at, and whether the tickets have been counted up yet.
    public var wall: Int? = nil, paid = false, filmed = false }
/// What you've put on before: the last day each was held, and which acts have already been.
public struct NightBook: Codable { public var last: [String: Int] = [:], acts: [String] = [] }
public struct Dirt: Codable, Identifiable { public var id: Int, x: Double, z: Double, amount: Double }

/// Everything about a gym that has to be remembered.
public struct Gym: Codable {
    public var version = 1, seed = 1, name = "", next = 1, day = 0, minute = 410.0, money = 0.0, loan = 0.0, rep = 1.0, grade = 1
    public var walls: [PlacedWall] = [], objects: [PlacedObject] = [], team: [Worker] = [], people: [Person] = [], prices: [String: Double] = [:]
    public var today = DayBook(), books: [DayBook] = [], notes: [Note] = [], steps: [String] = [], stars: [Int] = [], bookings: [Booking] = [], dirt: [Dirt] = [], floor = 0.08
    public var jobs: [Int] = [], autoSet = false, classes = false, adverts = 0.0, wants: [String: Int] = [:], applicants: [Worker] = [], dice = Dice(1)
    public var totalSends = 0, totalVisitors = 0, routesSet = 0, bigNights = 0, classesRun = 0, startMembers = 0, startWalls = 0, opened = false, sat = 0.0, satN = 0, finished = false, unlimited = false
    /// Which building, how many times its roof has gone up, and what courses and improvements have opened.
    public var site = "arch", raised = 0, unlocks: [String] = [], goodWeeks = 0
    /// Golden carabiners in hand, and whether there's yoga in the mornings.
    public var biners = 0, yoga = false
    /// The weather, the neighbours and everything else going on around the gym.
    public var life = Life(), nights = NightBook()
    /// The stage, while there is one: nothing can be built on it.
    static var stage: [(x: Double, z: Double, r: Double)] = []
    public mutating func id() -> Int { next += 1; return next }
    public var members: Int { people.reduce(0) { $0 + ($1.pass == .member ? 1 : 0) } }
    public var clean: Double { clamp(1 - floor * 0.75 - min(0.35, dirt.reduce(0) { $0 + $1.amount } * 0.02), 0, 1) }
    public func has(_ unlock: String?) -> Bool { guard let u = unlock else { return true }; if unlocks.contains(u) { return true }; return Content.shared.grades.contains { $0.n <= grade && $0.gives.contains(u) } }
    public func providing(_ what: String) -> [PlacedObject] { objects.filter { !$0.broken && $0.def.provides.contains(what) } }
    public func price(_ k: String) -> Double { prices[k] ?? 0 }
    public func progress(_ c: Check) -> Double {
        switch c.kind { case "walls_disc": Double(walls.filter { $0.def.discipline == c.param }.count); case "members": Double(members); case "objects": Double(objects.filter { $0.type == c.param }.count); case "cleanliness": clean; case "grade": Double(grade); case "bigEvents": Double(bigNights)
        case "walls_roped": Double(walls.filter { $0.def.roped }.count); case "profitWeeks": Double(goodWeeks); case "staff": Double(team.count); case "stars": rep; case "disciplines": Double(Set(walls.map(\.def.discipline)).count)
        case "satisfaction": { let l = books.suffix(7).filter { $0.visitors > 0 }; return l.isEmpty ? 0 : l.reduce(0) { $0 + $1.happy } / Double(l.count) }()
        case "routes_band": Double(walls.flatMap(\.routes).filter { $0.grade >= 11.5 }.count); case "staff_role": Double(team.filter { $0.role == c.param }.count); default: 0 }
    }
    public func met(_ c: Check) -> Bool { progress(c) >= c.target }
    public var nextGrade: GymGrade? { Content.shared.grades.first { $0.n == grade + 1 } }

    static func person(_ g: inout Gym, _ dice: inout Dice, age: Int? = nil, able: Double? = nil) -> Person {
        let c = Content.shared!, woman = dice.chance(0.5), a = age ?? Int(clamp(dice.bell(29, 9), 16, 68)), ab = able ?? clamp(dice.bell(3.1, 2.1), 0, 11)
        let look = a < 14 ? (woman ? "girl" : "boy") : a > 52 ? (woman ? "olderwoman" : "olderman") : (woman ? "woman" : "man") + String(dice.int(0, 7))
        return Person(id: g.id(), name: dice.pick(woman ? c.women : c.men) + " " + dice.pick(c.surnames), female: woman, age: a, ability: a < 14 ? dice.range(0, 1.6) : ab, fitness: dice.range(0.35, 0.95), patience: dice.range(0.3, 1), spend: dice.range(0.2, 1), look: look, shoes: ab > 3.4 || dice.chance(0.25)).roped(&dice)
    }
    /// What stands between you and building something, in the order to do it.
    public func steps(to type: String, wall: Bool) -> [String] {
        let need: String?, out = wall ? Content.wall(type) : nil; var l: [String] = []; need = wall ? out!.unlock : Content.object(type).unlock
        if let w = out, w.tall > Content.shared.arch.height + 1e-6 {
            let left = Content.site(site).roof.dropFirst(raised); guard let to = left.first(where: { $0.to >= w.tall - 1e-6 }) else { return ["Needs \(String(format: "%g", (w.tall * 10).rounded(.up) / 10)) m of height. One for a taller building."] }
            l.append("Raise the roof to \(String(format: "%g", to.to)) m")
        }
        if let u = need, !has(u) {
            if let c = Content.shared.courses.first(where: { $0.gives.contains(u) }) { if let w = team.first(where: { $0.course == c.id }) { l.append("\(w.name) is on the course for this, back in \(max(1, w.away - day)) day\(w.away - day > 1 ? "s" : "")") } else { l.append("Send \(c.role[0] == "instructor" ? "an instructor" : "a \(c.role[0])") on the \(c.name) course") } }
            else if let g = Content.shared.grades.first(where: { $0.gives.contains(u) }) { l.append("Become a \(g.name)") } else if let p = Content.shared.prizes.first(where: { $0.id == u }) { l.append("Swap \(p.cost) golden carabiners for it, in Goals") } else if let m = Content.shared.improvements.first(where: { $0.id == u }) { l.append("\(m.name), in Grow") } else { l.append("Not open yet") }
        }
        if !wall, let n = Content.object(type).stars, rep < n { l.append("Reach \(Int(n)) stars for reputation") }
        return l
    }
    public var nextRoof: Site.Roof? { let r = Content.site(site).roof; return raised < r.count ? r[raised] : nil }
    /// Where to go next, and the deposit your stars here are worth.
    public var nextSite: (site: Site, deposit: Double)? { let l = Content.shared.gyms; guard let i = l.firstIndex(where: { $0.id == site }), i + 1 < l.count else { return nil }; return (l[i + 1], Double(stars.count) * 5000) }

    static func worker(_ g: inout Gym, _ dice: inout Dice, role: String, skill: Double? = nil) -> Worker {
        let c = Content.shared!, woman = dice.chance(0.5), s = skill ?? clamp(dice.bell(0.48, 0.16), 0.15, 0.95)
        return Worker(id: g.id(), name: dice.pick(woman ? c.women : c.men) + " " + dice.pick(c.surnames), role: role, female: woman, skill: s, mood: 0.7, wage: (Content.role(role).baseSalary * (0.72 + s * 0.6)).rounded(), look: dice.int(0, 1), traits: Trait.some(role, &dice))
    }

    public static func arch(seed: Int, name: String) -> Gym { start("arch", seed: seed, name: name) }
    /// A building on its first morning. `extra` is what you brought from the last one.
    public static func start(_ site: String, seed: Int, name: String, extra: Double = 0) -> Gym {
        Content.enter(site); let c = Content.shared!, here = Content.site(site); var d = Dice(seed), g = Gym(); g.seed = seed; g.name = name; g.site = site; g.grade = here.grade; g.unlocks = here.unlocks; g.money = c.arch.money + extra; g.rep = c.arch.rep; g.prices = c.prices; g.steps = FirstStep.all.filter { site == "arch" ? !["course", "roof", "rope"].contains($0.id) : $0.late }.map(\.id)
        for w in c.startWalls { g.walls.append(PlacedWall(id: g.id(), type: w.type, x: w.x, z: w.z, rot: w.rot, width: w.width, color: w.color, bought: -1)) }
        for o in c.startObjects { g.objects.append(PlacedObject(id: g.id(), type: o.type, x: o.x, z: o.z, rot: o.rot, bought: -1)) }
        g.team = site == "arch" ? [worker(&g, &d, role: "reception", skill: 0.5), worker(&g, &d, role: "setter", skill: 0.45)] : here.team.map { worker(&g, &d, role: $0.role, skill: $0.skill) }; let setter = g.team.first { $0.role == "setter" }?.name ?? "Nobody"
        for _ in 0..<c.arch.members { var p = person(&g, &d); p.pass = .member; p.weekly = clamp(d.bell(2.3, 0.7), 1, 4.5); p.happy = d.range(0.55, 0.75); p.visits = d.int(3, 30); g.people.append(p) }
        // the two regulars everybody knows
        for (n, l, a) in [("Ash", "puffer", 4.2), ("Sam", "flight", 5.1)] { var p = person(&g, &d, age: 30, able: a); p.name = n; p.look = l; p.female = false; p.friend = true; p.shoes = true; p.weekly = 1.2; p.belays = true; p.leads = true; p.harness = true; p.ropes = 0.8; g.people.append(p) }
        for i in g.walls.indices { let w = g.walls[i], v = Volume.arrange(w.def, width: w.width, dice: &d); var n = g.next; g.walls[i].volumes = v; g.walls[i].routes = RouteSetter.setWall(w.def, width: w.width, volumes: v, setter: setter, skill: 0.45, day: -d.int(4, 16), palette: c.holdColors.count, mix: [3, 3, 2, 0.8, 0.1], dice: &d) { n += 1; return n }; g.next = n }
        g.startMembers = g.members; g.startWalls = g.walls.count; g.dice = d; g.refreshApplicants(); return g
    }
    public var roles: [RoleDef] { Content.shared.roles.filter { r in switch r.id { case "reception", "setter", "cleaner", "instructor", "maintenance": true; case "cafe": objects.contains { $0.type == "cafe_counter" }; case "chef": objects.contains { $0.type == "pizza_counter" }; case "retail": objects.contains { $0.type == "shop_counter" }; case "manager": team.count >= 3; default: false } } }
    public mutating func refreshApplicants() { var d = dice; applicants = roles.flatMap { r in (0..<2).map { _ in Gym.worker(&self, &d, role: r.id) } }; dice = d }

    // ---------------------------------------------------------------- the building
    public static func owns(_ x: Int, _ z: Int) -> Bool { let l = Content.shared.lot; if x < 0 || z < 0 || x >= l.w || z >= l.h { return false }; return l.owned[(z / l.plot) * (l.w / l.plot) + x / l.plot] }
    public static var bounds: (x0: Double, z0: Double, x1: Double, z1: Double) { let l = Content.shared.lot; var a = 1e9, b = 1e9, c = 0.0, d = 0.0; for z in 0..<l.h { for x in 0..<l.w where owns(x, z) { a = min(a, Double(x)); b = min(b, Double(z)); c = max(c, Double(x + 1)); d = max(d, Double(z + 1)) } }; return (a, b, c, d) }
    public static var area: Double { let l = Content.shared.lot; return Double(l.owned.filter { $0 }.count * l.plot * l.plot) }
    public static var door: (inside: (x: Double, z: Double), outside: (x: Double, z: Double)) { let e = Content.shared.lot.entrance, x = Double(e.x) + 1, z = Double(e.z) + 0.5; return ((x, z - 1.1), (x, z + 3.4)) }

    func rects(except: Int? = nil) -> [(x0: Double, z0: Double, x1: Double, z1: Double)] {
        objects.filter { $0.id != except }.map { let s = $0.place.size; return (Double($0.x), Double($0.z), Double($0.x) + s.w, Double($0.z) + s.d) } + walls.filter { $0.id != except }.map { let f = $0.frame, s = Placement(x: 0, z: 0, rot: $0.rot, w: Double($0.width), d: f.depth).size; return (f.x, f.z, f.x + s.w, f.z + s.d) }
    }
    /// Why something can't go here, or nil if it can.
    public func objection(type: String, wall: Bool, width: Int, x: Int, z: Int, rot: Int, except: Int? = nil) -> String? {
        let w: Double, d: Double; if !wall, except == nil, Content.shared.prizes.contains(where: { $0.object == type }), objects.contains(where: { $0.type == type }) { return "There’s only one of these, and it’s already out" }
        if wall { let def = Content.wall(type), f = WallFrame(def, x: x, z: z, rot: rot, width: width); w = Double(width); d = f.depth; if f.shape.height > Content.shared.arch.height { return "The roof is too low" } } else { let o = Content.object(type); w = Double(o.w); d = Double(o.d) }
        let s = Placement(x: 0, z: 0, rot: rot, w: w, d: d).size, x1 = x + Int(s.w), z1 = z + Int(s.d)
        for j in z..<z1 { for i in x..<x1 where !Gym.owns(i, j) { return "That’s outside the building" } }
        for r in rects(except: except) where Double(x) < r.x1 - 0.01 && Double(x1) > r.x0 + 0.01 && Double(z) < r.z1 - 0.01 && Double(z1) > r.z0 + 0.01 { return "Something is in the way" }
        for e in Content.shared.partitions { if e.dir == 0 ? (e.x >= x && e.x < x1 && e.z > z && e.z < z1) : (e.z >= z && e.z < z1 && e.x > x && e.x < x1) { return "There’s a wall in the way" } }
        for s in Gym.stage where hypot(max(Double(x) - s.x, 0, s.x - Double(x1)), max(Double(z) - s.z, 0, s.z - Double(z1))) < s.r { return "The stage is there tonight" }
        let door = Gym.door.inside; if Double(x) < door.x + 1 && Double(x1) > door.x - 1 && Double(z1) > door.z - 0.5 { return "Keep the front door clear" }
        for e in Content.shared.partitions where e.door == true { let cx = Double(e.x) + (e.dir == 0 ? 0.5 : 0), cz = Double(e.z) + (e.dir == 1 ? 0.5 : 0); if Double(x) < cx + 0.7 && Double(x1) > cx - 0.7 && Double(z) < cz + 0.7 && Double(z1) > cz - 0.7 { return "That would block a doorway" } }
        var g = self; if let e = except { g.objects.removeAll { $0.id == e }; g.walls.removeAll { $0.id == e } }
        if wall { g.walls.append(PlacedWall(id: -1, type: type, x: x, z: z, rot: rot, width: width, color: "", bought: 0)) } else { g.objects.append(PlacedObject(id: -1, type: type, x: x, z: z, rot: rot, bought: 0)) }
        let nav = Nav(Content.shared.lot.w, Content.shared.lot.h); g.layOut(nav); let got = nav.reach(door.x, door.z)
        func ok(_ x: Double, _ z: Double) -> Bool { guard let i = nav.at(x, z) else { return false }; return [0, -1, 1, -nav.w, nav.w].contains { k in let q = i + k; return q >= 0 && q < got.count && got[q] } }
        for o in g.objects { for i in o.def.spots.indices { let p = o.spot(i); if !ok(p.x, p.z) && !(o.def.spots[i].kind == "sit" && o.def.spots.count > 1 && o.def.spots.indices.contains { ok(o.spot($0).x, o.spot($0).z) }) { return o.id == -1 ? "Nobody could get to it" : "Nobody could get to the \(o.def.name.lowercased())" } } }
        for q in g.walls { let f = q.frame; for u in [0.6, Double(q.width) / 2, Double(q.width) - 0.6] { let p = f.stand(u, 1.1); if q.def.landing != nil { let e = f.exit(u); if !ok(e.x, e.z) { return q.id == -1 ? "People need floor in front to climb out on to" : "Nobody could climb out of the \(q.def.name.lowercased())" } }; if !ok(p.x, p.z) { return q.id == -1 ? "Nobody could get to it" : "Nobody could get to the \(q.def.name.lowercased())" } } }
        return nil
    }
    public func cost(type: String, wall: Bool, width: Int) -> Double { wall ? Content.wall(type).costPerM * Double(width) : Content.object(type).cost }
    /// What you'd get back: all of it on the day it was bought.
    public func refund(_ id: Int) -> Double { if let o = objects.first(where: { $0.id == id }) { return (o.def.cost * (o.bought == day ? 1 : 0.5 * o.condition + 0.1)).rounded() }; if let w = walls.first(where: { $0.id == id }) { return (cost(type: w.type, wall: true, width: w.width) * (w.bought == day ? 1 : 0.55)).rounded() }; return 0 }

    func layOut(_ nav: Nav) {
        nav.clear(); let l = Content.shared.lot, door = Gym.door
        for z in 0..<l.h { for x in 0..<l.w where !Gym.owns(x, z) { let dx = Double(x) + 0.5 - door.outside.x, dz = Double(z) + 0.5 - door.outside.z; if !(abs(dx) < 3 && abs(dz) < 3 && z > l.entrance.z) && !(dz > -1.6 && dz < 1.6 && abs(dx) < 14) { nav.rect(Double(x), Double(z), Double(x + 1), Double(z + 1)) { nav.solid[$0] = true } } } }
        for z in 0...l.h { for x in 0...l.w {
            if Gym.owns(x, z) != Gym.owns(x, z - 1) && !(z == l.entrance.z + 1 && (x == l.entrance.x || x == l.entrance.x + 1)) { nav.fence(Edge(x: x, z: z, dir: 0, door: nil)) }
            if Gym.owns(x, z) != Gym.owns(x - 1, z) { nav.fence(Edge(x: x, z: z, dir: 1, door: nil)) }
        } }
        for e in Content.shared.partitions where e.door != true { nav.fence(e) }
        for o in objects { let s = o.place.size, x = Double(o.x), z = Double(o.z); if o.def.walkable == true { nav.rect(x, z, x + s.w, z + s.d) { nav.cost[$0] = 0.4 } } else {
            // people stand inside the outline of some things, so only the part behind them is solid
            let front = o.def.spots.filter { $0.kind == "stand" && $0.z < Double(o.def.d) }.map(\.z).min(), open = o.def.cat == "Training" || o.def.cat == "Extras" || o.type == "foosball"
            if let l = o.def.blocks { nav.rect(x, z, x + s.w, z + s.d) { nav.cost[$0] = 3 }; for r in l { let a = o.place.world(r.x0, r.z0), b = o.place.world(r.x1, r.z1); nav.rect(a.x, a.z, b.x, b.z) { nav.solid[$0] = true } } }
            else if open { nav.rect(x, z, x + s.w, z + s.d) { nav.cost[$0] = 1.2 }; if o.type == "fingerboard" || o.type == "treadwall" { let a = o.place.world(0, 0), b = o.place.world(Double(o.def.w), 0.45); nav.rect(a.x, a.z, b.x, b.z) { nav.solid[$0] = true } }; if o.type == "foosball" { let a = o.place.world(0.1, 0.6), b = o.place.world(1.9, 2.4); nav.rect(a.x, a.z, b.x, b.z) { nav.solid[$0] = true } } }
            else if let st = o.def.spots.first(where: { $0.kind == "staff" }) { let W = Double(o.def.w), a = o.place.world(0, st.z + 0.25), b = o.place.world(W, Double(o.def.d)), c = o.place.world(0, 0); let e = o.place.world(W, st.z + 0.25); nav.rect(c.x, c.z, e.x, e.z) { nav.cost[$0] = 4 }; nav.rect(a.x, a.z, b.x, b.z) { nav.solid[$0] = true } }
            else if let f = front { let a = o.place.world(0, 0), b = o.place.world(Double(o.def.w), max(0.5, f - 0.3)); nav.rect(a.x, a.z, b.x, b.z) { nav.solid[$0] = true } }
            else { nav.rect(x, z, x + s.w, z + s.d) { nav.solid[$0] = true } } } }
        for w in walls { let f = w.def.tilts == nil ? w.frame : WallFrame(w.def, x: w.x, z: w.z, rot: w.rot, width: w.width), W = Double(w.width); var low = 0.0, y = 0.0; while y < 1.9 { low = max(low, f.shape.point(W / 2, min(f.shape.length, y)).z); y += 0.15 }
            let back = f.base + max(0.05, low), a = f.floor(0, 0), b = f.floor(W, back), c = f.floor(0, back), d = f.floor(W, f.depth)
            nav.rect(c.x, c.z, d.x, d.z) { nav.cost[$0] = 0.9; nav.raise($0, f.mat) }; nav.rect(a.x, a.z, b.x, b.z) { nav.solid[$0] = true }
            // only the deck and the walkway beside it are for standing on
            if w.def.landing != nil { let p = f.floor(0, f.base + Drop.deck), q = f.floor(W - Drop.walk, f.depth); nav.rect(p.x, p.z, q.x, q.z) { nav.solid[$0] = true } }
            // in through the doorway only: the rest of a cold room is glass
            if w.def.room == true { for (p, q) in f.panes { nav.fence(abs(p.x - q.x) > 0.5 ? Edge(x: Int(min(p.x, q.x).rounded()), z: Int(p.z.rounded()), dir: 0, door: nil) : Edge(x: Int(p.x.rounded()), z: Int(min(p.z, q.z).rounded()), dir: 1, door: nil)) } } }
        nav.settle()
    }
}
