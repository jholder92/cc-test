import Foundation

/// Something you can put on: a comp, a race, a famous climber, a pop act or a quiet get-together.
public struct NightDef: Codable, Identifiable {
    public var id: String, name: String, cost: Double, ticket: Double, needs: [String], unlock: String?, stars: Double?, rep: Double, attendance: Int, desc: String, format: String, guest: String?
    public static var all: [NightDef] { Content.shared.nights }
    /// By name, including what the first version of the game called them.
    public static func find(_ id: String) -> NightDef? { all.first { $0.id == (id == "comp" ? "bloc_local" : id) } }
    public var big: Bool { format != "party" }
    /// When the doors open. Comps take all afternoon.
    public var starts: Double { switch format { case "guest": 1080; case "pop": 1065; case "speed": 990; case "comp": id.hasPrefix("lead") ? 930 : 975; default: id == "corporate" ? 840 : 1110 } }
    public var doors: String { let h = Int(starts) / 60, m = Int(starts) % 60; return "\((h + 11) % 12 + 1)\(m == 0 ? "" : String(format: ".%02d", m))\(h < 12 ? "am" : "pm")" }
}

/// Is there anything between two people? Not a climbing wall, a room wall or a bank of lockers.
struct Sight {
    private var solid: [(x0: Double, z0: Double, x1: Double, z1: Double)] = [], fences: [(x: Double, z: Double, across: Bool)] = []
    static let tall: Set<String> = ["lockers", "shower", "toilet", "vending", "bookshelf", "tree", "shop_shelf", "shop_harness", "shop_clothes", "pizza_counter", "fingerboard", "recovery", "sauna", "softplay", "old_boulder", "slide", "rope_store", "reef", "arcade", "spa_change", "taproom"]
    init(_ g: Gym) {
        for w in g.walls { let f = w.frame, W = Double(w.width); var low = 0.05, y = 0.3; while y < 1.9 { low = max(low, f.shape.point(W / 2, min(f.shape.length, y)).z); y += 0.2 }; let a = f.floor(0, 0), b = f.floor(W, f.base + low); solid.append((min(a.x, b.x), min(a.z, b.z), max(a.x, b.x), max(a.z, b.z))) }
        for o in g.objects where Sight.tall.contains(o.type) { let s = o.place.size; solid.append((Double(o.x), Double(o.z), Double(o.x) + s.w, Double(o.z) + s.d)) }
        for e in Content.shared.partitions where e.door != true { fences.append((Double(e.x), Double(e.z), e.dir == 0)) }
    }
    func clear(_ ax: Double, _ az: Double, _ bx: Double, _ bz: Double) -> Bool {
        let dx = bx - ax, dz = bz - az
        for r in solid {
            var t0 = 0.0, t1 = 1.0; var hit = true
            for (p, d, lo, hi) in [(ax, dx, r.x0, r.x1), (az, dz, r.z0, r.z1)] { if abs(d) < 1e-9 { if p <= lo || p >= hi { hit = false } } else { let a = (lo - p) / d, b = (hi - p) / d; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)) } }
            if hit && t0 < t1 - 1e-6 { return false }
        }
        for f in fences { if f.across { if (az - f.z) * (bz - f.z) < 0 { let x = ax + dx * (f.z - az) / dz; if x >= f.x && x <= f.x + 1 { return false } } } else if (ax - f.x) * (bx - f.x) < 0 { let z = az + dz * (f.x - ax) / dx; if z >= f.z && z <= f.z + 1 { return false } } }
        let n = Int(hypot(dx, dz) / 0.5); if n > 1 { for i in 1..<n { let t = Double(i) / Double(n), x = ax + dx * t, z = az + dz * t; if x < 0 || z < 0 || !Gym.owns(Int(x), Int(z)) { return false } } }
        return true
    }
}

/// Where a show happens: a place on the floor in front of a wall, and which way it faces.
public struct Venue {
    public let wall: Int, x: Double, z: Double, nx: Double, nz: Double, wide: Double
    /// Further out from the wall, with a band behind.
    public let deep: Bool
    public var facing: Double { atan2(nx, nz) }
    /// So far along the stage, and so far out in front of it.
    public func at(_ along: Double, _ out: Double) -> (x: Double, z: Double) { (x + nz * along + nx * out, z - nx * along + nz * out) }
}
/// Somebody's place on the stage.
public struct StageSpot { public let part: String, x: Double, z: Double, y: Double }
/// Lights, a speaker and a flag on one side of the stage, wherever there was room for them.
public struct StageSide { public let side: Double, light: (x: Double, z: Double)?, speaker: (x: Double, z: Double)?, flag: (x: Double, z: Double)? }
/// A wall you could hold something at, and how many people could see.
public struct Pitch: Identifiable { public let wall: PlacedWall, venue: Venue, room: Int, fits: Bool; let score: Double; public var id: Int { wall.id } }

/// Works out where things and people can go.
struct Planner {
    let gym: Gym, nav: Nav, sight: Sight, reach: [Bool], seats: [(x: Double, z: Double)]
    static let band = ["sing", "guitar", "bass", "drums"]
    init(_ g: Gym, _ n: Nav) { gym = g; nav = n; sight = Sight(g); let d = Gym.door.inside; reach = n.reach(d.x, d.z); seats = g.objects.flatMap { o in o.def.spots.indices.map { let s = o.spot($0); return (s.x, s.z) } } }
    /// Clear floor all round, that isn't a mat or a rug with something on it.
    func room(_ x: Double, _ z: Double, _ r: Double, flat: Bool = true) -> Bool {
        guard x > 0, z > 0, Gym.owns(Int(x), Int(z)), let k = nav.at(x, z), reach[k], !nav.solid[k], !flat || nav.cost[k] < 0.8 && nav.floor(x, z) < 0.05 else { return false }
        for i in 0..<8 { let a = Double(i) * .pi / 4, px = x + sin(a) * r, pz = z + cos(a) * r; if px < 0 || pz < 0 || !Gym.owns(Int(px), Int(pz)) || !nav.open(px, pz) || nav.parted(x, z, px, pz) { return false } }; return true
    }
    /// Everybody in the band: the singer at the front, players either side, drums behind if there's floor for them.
    func band(_ v: Venue, _ parts: [String]) -> [StageSpot?] {
        let side: [(Double, Double)] = [(-1.55, -0.45), (1.55, -0.45), (-1.5, 0.05), (1.5, 0.05), (-1.2, -1), (1.2, -1), (-2.3, -0.2), (2.3, -0.2), (-1.15, 0.2), (1.15, 0.2), (0, -1.2)], kit: [(Double, Double)] = [(0, -2.1), (0, -1.8), (0.5, -1.9), (-0.5, -1.9), (2.6, -0.9), (-2.6, -0.9), (2.6, -0.2), (-2.6, -0.2), (3, 0.3), (-3, 0.3)]
        var out = [StageSpot?](repeating: nil, count: parts.count)
        // on the mats only if there's nowhere else
        for flat in [true, false] { for (i, part) in parts.enumerated() where out[i] == nil {
            let drums = part == "drums", need = drums ? 0.8 : 0.42, list = i == 0 ? [(0.0, 0.0)] : drums ? kit : side
            for (a, o) in list {
                let q = v.at(a, o), h = nav.floor(q.x, q.z); if flat && h > 0.05 { continue }; if i > 0, seats.contains(where: { hypot($0.x - q.x, $0.z - q.z) < need + 0.45 }) || !room(q.x, q.z, need, flat: false) { continue }
                if out.contains(where: { b in b.map { hypot($0.x - q.x, $0.z - q.z) < ($0.part == "drums" || drums ? 1.25 : 1.05) } ?? false }) { continue }; out[i] = StageSpot(part: part, x: q.x, z: q.z, y: h); break
            }
        } }
        return out
    }
    func sides(_ v: Venue) -> [StageSide] {
        let on = v.deep ? band(v, Planner.band).compactMap { $0 } : [], half = v.wide / 2 + 0.7; var used: [(x: Double, z: Double)] = []
        func fit(_ a: Double, _ out: Double) -> (x: Double, z: Double)? { for k in 0..<14 { let b = a * pow(0.93, Double(k)); if abs(b) <= 1.2 { break }; let q = v.at(b, out); if room(q.x, q.z, 0.4), !on.contains(where: { hypot($0.x - q.x, $0.z - q.z) < ($0.part == "drums" ? 1.5 : 1) }), !used.contains(where: { hypot($0.x - q.x, $0.z - q.z) < 0.62 }) { used.append(q); return q } }; return nil }
        return [-1.0, 1.0].map { s in StageSide(side: s, light: fit(s * half, 0.1), speaker: fit(s * (half - 0.75), 0.25), flag: fit(s * (half + 0.9), 1.1)) }
    }
    /// Standing room with a clear view: arcs of the floor round the stage, nearest first.
    func crowd(_ v: Venue, _ n: Int) -> [(x: Double, z: Double)] {
        let kit = sides(v).flatMap { [$0.light, $0.speaker, $0.flag] }.compactMap { $0 }, on = v.deep ? band(v, Planner.band).compactMap { $0 } : [], door = Gym.door.inside, way = v.facing; var l: [(x: Double, z: Double)] = []
        for row in 0..<11 where l.count < n { let r = 2.5 + Double(row) * 0.85, m = Int(r * 2.5 / 0.78)
            for i in 0..<m where l.count < n {
                let k = Double((i % 2 == 1 ? 1 : -1) * ((i + 1) / 2)), a = way + (k * 0.78 + Double(row % 2) * 0.39) / r, x = v.x + sin(a) * r, z = v.z + cos(a) * r
                if !room(x, z, 0.4) || seats.contains(where: { hypot($0.x - x, $0.z - z) < 0.55 }) || hypot(x - door.x, z - door.z) < 1.4 || on.contains(where: { hypot($0.x - x, $0.z - z) < 1.35 }) || kit.contains(where: { hypot($0.x - x, $0.z - z) < 0.6 }) { continue }
                // people shuffle about, so half a pace either way has to be fine too
                let c = cos(a) * 0.4, d = sin(a) * 0.4; if sight.clear(x, z, v.x, v.z) && sight.clear(x + c, z - d, v.x, v.z) && sight.clear(x - c, z + d, v.x, v.z) { l.append((x, z)) }
            } }
        return l
    }
    static func suits(_ d: NightDef, _ w: WallDef) -> Bool {
        let k = w.discipline; if d.format == "speed" { return k == "autobelay" && !w.ice && w.style != "crack" }; if d.id.hasPrefix("drop") { return w.landing != nil }; if w.landing != nil || w.room == true || k == "kids" { return false }
        if d.id.hasPrefix("lead") { return k == "lead" }; if d.id.hasPrefix("bloc") { return k == "boulder" }; if d.guest == "topbo" { return k == "boulder" || k == "training" }; return true
    }
    /// Every wall it could be held at, best first: the right kind of climbing, and floor in front for people to watch from.
    func pitches(_ d: NightDef, want: Int) -> [Pitch] {
        let pop = d.format == "pop", rope = d.id.hasPrefix("lead"); var l: [Pitch] = []
        for w in gym.walls where w.closed == nil && Planner.suits(d, w.def) && w.routes.contains(where: { $0.broken == nil }) {
            let def = w.def, k = def.discipline, f = w.frame, W = Double(w.width), tall = f.shape.height; var s = W * 0.2 + def.appeal
            if d.format == "speed" { s += (w.lanes > 1 ? 100 : 0) + (w.type == "a_speed" ? 40 : 0) } else if rope { s += k == "lead" ? 100 : 0 } else if d.id.hasPrefix("bloc") { s += k == "boulder" ? 100 : 0 } else if pop { s += (k == "boulder" ? 12 : 0) + tall * 0.3 }
            else if d.guest == "topbo" { s += k == "boulder" ? 50 : k == "training" ? 5 : 0 } else if d.guest != nil { s += (k == "lead" ? 40 : k == "toprope" ? 25 : k == "autobelay" ? 18 : 0) + tall * 0.6 }
            if d.id.hasPrefix("drop") { s += def.landing != nil ? 200 : 0 } else if def.landing != nil { s -= 40 }; if def.room == true || k == "kids" { s -= 60 }
            var best: Pitch?
            // usually the middle of the wall, or towards one end if that's where the floor is
            for q in W > 5 ? [0.5, 0.35, 0.65, 0.22, 0.78] : [0.5] { for out in pop ? [3.1, 2.2, 0.9] : [0.9] {
                let u = W * q, p = f.place(u, 0, f.depth - f.base + out), a = f.facing + .pi, v = Venue(wall: w.id, x: p.x, z: p.z, nx: sin(a), nz: cos(a), wide: max(pop ? 5 : 1.5, 2 * min(u, W - u)), deep: pop)
                let ok = room(p.x, p.z, 0.5), n = ok ? crowd(v, want).count : 0; var score = s + 70 * min(1, Double(n) / Double(max(1, want))) - (n < 12 ? 60 : 0) - abs(q - 0.5) * 12; if pop && ok { score += Double(band(v, Planner.band).compactMap { $0 }.filter { $0.y < 0.05 }.count) * 14 }; if !ok { score -= 200 }
                if best == nil || score > best!.score { best = Pitch(wall: w, venue: v, room: n, fits: ok && n > 5, score: score) }
            }; if q == 0.5, !pop, (best?.room ?? 0) >= want { break } }
            if let b = best { l.append(b) }
        }
        return l.sorted { $0.score > $1.score }
    }
}

public extension Sim {
    /// What's still missing before you could put this on.
    func lacking(_ d: NightDef) -> String? {
        if !gym.has(d.unlock) { return d.unlock == "r_events" ? "Needs you to be a \(Content.shared.grades.first { $0.gives.contains("r_events") }?.name ?? "bigger gym")" : "Needs a proper competition wall" }
        if let k = d.stars, gym.rep < k, !gym.unlimited { return "Needs a reputation of \(k == k.rounded() ? String(Int(k)) : String(k)) stars" }
        for n in d.needs {
            let q = n.split(separator: ":"), k = String(q[0]), many = q.count > 1 ? Int(q[1]) ?? 1 : 1, walls = gym.walls.filter { !$0.routes.isEmpty }
            switch k {
            case "roped": if walls.filter({ $0.def.roped }).count < many { return "Needs a wall with ropes or auto belays" }
            case "boulder": if walls.filter({ $0.def.discipline == "boulder" && $0.def.landing == nil }).count < many { return "Needs a bouldering wall" }
            case "lead": if walls.filter({ $0.def.discipline == "lead" }).count < many { return "Needs a lead wall" }
            case "autobelay": if (walls.filter({ $0.def.discipline == "autobelay" && !$0.def.ice }).map(\.lanes).max() ?? 0) < many { return "Needs \(many) auto belays next to each other" }
            case "drop": if walls.filter({ $0.def.landing != nil }).count < many { return "Needs a foam pit, an airbag or a pool" }
            case "setter", "instructor": if gym.team.filter({ $0.role == k && $0.away < 0 }).count < many { return many == 1 ? "Needs \(k == "setter" ? "a setter" : "an instructor")" : "Needs \(many) \(k)s" }
            case "spectator": if gym.providing("spectate").reduce(0, { $0 + Int($1.def.capacity ?? 0) }) < many { return "Needs seating for \(many) people" }
            default: if !walls.contains(where: { $0.type == (k == "comp_lead" ? "l_comp" : "b_comp") }) { return k == "comp_lead" ? "Needs a championship lead wall" : "Needs a competition boulder" }
            }
        }
        return nil
    }
    /// How many people would come to it.
    func turnout(_ d: NightDef) -> Int { Int((Double(d.attendance) * clamp(0.45 + gym.rep * 0.15, 0.3, 1.2)).rounded()) }
    /// Places to hold it, best first.
    func pitches(_ d: NightDef) -> [Pitch] { let p = Planner(gym, nav); return p.pitches(d, want: min(Sim.most - 4, turnout(d))) }
    func book(_ n: NightDef, day: Int, wall: Int? = nil) -> String? {
        if gym.bookings.contains(where: { $0.day == day && !$0.done }) { return "There’s already something on that night" }; if let w = lacking(n) { return w }; if day == gym.day, gym.minute > n.starts - 60 { return "It’s too late to do it today" }
        if n.big, !pitches(n).contains(where: \.fits) { return n.format == "pop" ? "Needs a bit of clear floor in front of a wall" : "Needs more clear floor in front of the wall for people to watch from" }
        guard can(n.cost) else { return "Not enough money" }; spend("Nights", n.cost); var b = Booking(id: gym.id(), night: n.id, day: day); b.wall = wall; gym.bookings.append(b); return nil
    }
    /// Call it off. You get half back if there's at least a day to go.
    func cancel(_ id: Int) { guard let i = gym.bookings.firstIndex(where: { $0.id == id && !$0.done }), show?.booking != id else { return }; let b = gym.bookings.remove(at: i); if b.day > gym.day, let d = NightDef.find(b.night) { gym.money += (d.cost / 2).rounded(); gym.today.income["Nights", default: 0] += (d.cost / 2).rounded() } }
}
