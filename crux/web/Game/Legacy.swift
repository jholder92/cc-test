import Foundation

/// Opening a gym from the original browser game, from the code its "Send" button gives.
public enum Legacy {
    public static let mark = "GYM1-"
    /// Whether this looks like one of those codes, before doing any work.
    public static func likely(_ s: String) -> Bool { s.drop { $0.isWhitespace }.hasPrefix(mark) }
    public static func gym(code: String) -> Gym? {
        let bytes = code.utf8.filter { $0 > 32 }; guard bytes.count > 60, bytes.count < 8_000_000, bytes.starts(with: Array(mark.utf8)), let z = Data(base64Encoded: Data(bytes.dropFirst(mark.utf8.count))), let d = Flate.gunzip([UInt8](z)), let o = (try? JSONSerialization.jsonObject(with: Data(d))) as? [String: Any] else { return nil }
        return gym(o)
    }

    // ---- reading numbers and words out of somebody else's file
    private typealias Box = [String: Any]
    private static func num(_ v: Any?) -> Double? { guard let d = (v as? NSNumber)?.doubleValue ?? (v as? Double) ?? (v as? Int).map(Double.init), d.isFinite else { return nil }; return d }
    private static func int(_ v: Any?) -> Int? { num(v).flatMap { abs($0) < 1e9 ? Int($0) : nil } }
    private static func flag(_ v: Any?) -> Bool { (v as? Bool) ?? ((v as? NSNumber)?.boolValue ?? false) }
    private static func word(_ v: Any?, _ n: Int = 60) -> String? { (v as? String).map { String($0.prefix(n)) } }
    private static func list(_ v: Any?) -> [Box] { (v as? [Any])?.compactMap { $0 as? Box } ?? [] }
    private static func share(_ v: Any?, _ d: Double) -> Double { clamp(num(v) ?? d, 0, 1) }

    private static let finishes = ["changing": "tile", "toilets": "tile", "staff": "tile", "spa": "slate", "social": "oak", "retail": "oak", "training": "oak", "physio": "oak", "kids": "rubber", "office": "carpet"]
    private static let accounts = ["Construction": "Building", "Holds & setting": "Holds", "Events": "Nights", "Retail": "Shop", "Sponsorship": "Sponsors", "Marketing": "Adverts"]
    private static func sums(_ v: Any?) -> [String: Double] { var o: [String: Double] = [:]; for (k, n) in v as? Box ?? [:] { if let n = num(n), n != 0 { o[accounts[k] ?? k, default: 0] += n } }; return o }
    private static func book(_ b: Box) -> DayBook { DayBook(day: int(b["day"]) ?? 0, visitors: int(b["visitors"]) ?? 0, joined: int(b["newMembers"]) ?? 0, left: int(b["cancellations"]) ?? 0, income: sums(b["income"]), spent: sums(b["expense"]), happy: share(b["satisfaction"], 0.6), members: int(b["members"]) ?? 0, rep: num(b["reputation"]) ?? 0) }

    private static func gym(_ o: [String: Any]) -> Gym? {
        let c = Content.shared!, place = word(o["scenarioId"]) ?? "", was = (Content.here, Content.risen, c.lot, c.partitions); guard let site = c.gyms.first(where: { $0.id == place }), let money = num(o["money"]), let day = int(o["day"]), day >= 0, let w = o["walls"] as? [Any], let b = o["objects"] as? [Any], o["people"] is [Any], o["staff"] is [Any] else { return nil }
        defer { Content.enter(was.0, raised: was.1); Content.fit(was.2, was.3) }
        var g = Gym(); g.site = site.id; g.name = word(o["gymName"], 24) ?? site.arch.name; g.seed = int(o["seed"]) ?? 1; var dice = Dice(g.seed); g.opened = true
        g.day = day; g.minute = clamp(num(o["minute"]) ?? 410, 0, 1439); g.money = money; g.loan = max(0, num(o["loan"]) ?? 0); g.rep = clamp(num(o["reputation"]) ?? 1, 0, 5); g.grade = Int(clamp(num(o["grade"]) ?? 1, 1, Double(c.grades.count))); g.floor = share(o["floorDirt"], 0.08)
        g.unlimited = flag(o["cheatMoney"]) || flag((o["sandbox"] as? Box)?["infiniteMoney"]); g.finished = flag(o["scenarioDone"])
        g.unlocks = Array(Set((o["unlocks"] as? [Any] ?? []).compactMap { word($0) } + site.unlocks)).sorted(); if site.free { g.unlocks = c.grades.flatMap(\.gives) + c.courses.flatMap(\.gives) + c.improvements.map(\.id); g.grade = c.grades.count }
        g.prices = c.prices; for (k, v) in o["prices"] as? Box ?? [:] where g.prices[k] != nil { if let v = num(v), v >= 0 { g.prices[k] = v } }
        g.stars = Array(Set(list(o["objectives"]).filter { flag($0["done"]) }.compactMap { int($0["star"]) })).sorted()

        // the building: how high the roof is, the land, the walls inside it and the floors
        let lot = o["lot"] as? Box ?? [:]; if let h = num(lot["height"]) { g.raised = site.roof.filter { $0.to <= h + 0.01 }.count }
        if let own = lot["owned"] as? [Any], own.count == site.lot.owned.count { g.land = own.indices.filter { flag(own[$0]) && !site.lot.owned[$0] }.sorted(by: >) }; g.enter()
        let parts = list(o["partitions"]).compactMap { p -> Edge? in guard let x = int(p["x"]), let z = int(p["z"]), let d = int(p["dir"]), (0...1).contains(d), x >= 0, z >= 0, x <= site.lot.w, z <= site.lot.h else { return nil }; return Edge(x: x, z: z, dir: d, door: flag(p["door"]) ? true : nil, window: flag(p["window"]) ? true : nil) }
        if Set(parts) != Set(site.partitions) { g.ownParts = parts }; g.enter()
        if let zones = o["zones"] as? [Any], zones.count == site.lot.w * site.lot.h { for (i, z) in zones.enumerated() { if let f = finishes[word(z) ?? ""], Gym.owns(i % site.lot.w, i / site.lot.w) { g.floors[i] = f } } }

        // ids stay as they were, so everything that points at something else still does
        func top(_ k: String) -> Int { list(o[k]).compactMap { int($0["id"]) }.max() ?? 0 }; g.next = max(int(o["nextId"]) ?? 0, top("walls"), top("objects"), top("staff"), top("people")) + 1
        let inside = { (x: Int, z: Int) in x >= 0 && z >= 0 && x < site.lot.w && z < site.lot.h }, kinds = Set(c.objects.map(\.id)), climbs = Set(c.walls.map(\.id)); var used: Set<Int> = []
        for q in b.compactMap({ $0 as? Box }) {
            guard let id = int(q["id"]), let t = word(q["type"]), kinds.contains(t), let x = int(q["x"]), let z = int(q["z"]), inside(x, z), used.insert(id).inserted else { continue }
            g.objects.append(PlacedObject(id: id, type: t, x: x, z: z, rot: (int(q["rot"]) ?? 0) & 3, bought: int(q["bought"]) ?? -1, condition: share(q["condition"], 1), broken: flag(q["broken"]), stock: int(q["stock"]).map { max(0, $0) }))
        }
        let names = Dictionary(list(o["staff"]).compactMap { s in int(s["id"]).flatMap { i in word(s["name"]).map { (i, $0) } } }) { a, _ in a }
        for q in w.compactMap({ $0 as? Box }) {
            guard let id = int(q["id"]), let t = word(q["type"]), climbs.contains(t), let x = int(q["x"]), let z = int(q["z"]), inside(x, z), let wide = int(q["width"]), (1...40).contains(wide), used.insert(id).inserted else { continue }
            let def = Content.wall(t); var p = PlacedWall(id: id, type: t, x: x, z: z, rot: (int(q["rot"]) ?? 0) & 3, width: wide, color: word(q["color"], 9) ?? "#c8a57a", bought: int(q["bought"]) ?? -1); p.condition = share(q["condition"], 1); p.volumes = Volume.arrange(def, width: wide, dice: &dice)
            if def.tilts != nil { p.lean = num(q["angle"]); p.locked = num(q["lockAngle"]) }
            // every route keeps its name, grade, colour and story. The holds are put up again, so they suit the new walls
            let old = list(q["routes"]).filter { ($0["lane"] as? [Any])?.count == 2 }, edge = { (r: Box) in num((r["lane"] as? [Any])?[0]) ?? 0 }; var strips: [[Box]] = []
            for r in old.sorted(by: { (edge($0), num($0["slot"]) ?? 0) < (edge($1), num($1["slot"]) ?? 0) }) { if let l = strips.last?.first, abs(edge(l) - edge(r)) < 0.05 { strips[strips.count - 1].append(r) } else { strips.append([r]) } }
            if !old.isEmpty {
                var n = g.next; p.routes = RouteSetter.setWall(def, width: wide, volumes: p.volumes ?? [], setter: names.values.sorted().first ?? "Somebody", skill: 0.5, day: day, palette: c.holdColors.count, mix: [3, 3, 2, 0.8, 0.1], like: strips.map { $0.map { num($0["grade"]) ?? 3 } }, dice: &dice) { n += 1; return n }; g.next = n; var seen: [Int: Int] = [:]
                for i in p.routes.indices {
                    let lane = p.routes[i].lane, k = seen[lane, default: 0]; seen[lane] = k + 1; guard strips.indices.contains(lane), strips[lane].indices.contains(k) else { continue }; let r = strips[lane][k], s = r["stats"] as? Box ?? [:]
                    if let v = word(r["name"]) { p.routes[i].name = v }; if let v = int(r["color"]), v >= 0 { p.routes[i].color = v % c.holdColors.count }; if let v = word(r["setterName"]) { p.routes[i].setter = v }; p.routes[i].day = min(day, int(r["setDay"]) ?? day); p.routes[i].quality = share(r["quality"], 0.5); p.routes[i].wear = share(r["wear"], 0); p.routes[i].tries = max(0, int(s["attempts"]) ?? 0); p.routes[i].sends = max(0, int(s["sends"]) ?? 0)
                }
            }
            g.walls.append(p); if old.isEmpty { g.jobs.append(id) }
        }
        for i in (o["setterQueue"] as? [Any] ?? []).compactMap({ int($0) }) where g.walls.contains(where: { $0.id == i }) && !g.jobs.contains(i) { g.jobs.append(i) }
        g.autoSet = flag((o["settingPolicy"] as? Box)?["auto"]); g.adverts = clamp(num((o["marketing"] as? Box)?["budget"]) ?? 0, 0, 2000); g.classes = list(o["classes"]).contains { flag($0["enabled"]) && word($0["type"]) != "yoga" }; g.yoga = list(o["classes"]).contains { flag($0["enabled"]) && word($0["type"]) == "yoga" }

        // the team and everybody who climbs here
        let courses = Set(c.courses.map(\.id))
        for s in list(o["staff"]) {
            guard let id = int(s["id"]), let role = word(s["role"]), c.roles.contains(where: { $0.id == role }), used.insert(id).inserted else { continue }; let body = (s["appearance"] as? Box)?["body"] as? Box
            var p = Worker(id: id, name: word(s["name"]) ?? "Somebody", role: role, female: flag(body?["female"]), skill: share(s["skill"], 0.5), mood: share(s["morale"], 0.7), wage: max(0, num(s["salary"]) ?? Content.role(role).baseSalary), look: id & 1, days: max(0, day - (int(s["hiredDay"]) ?? day)))
            p.tired = share(s["fatigue"], 0); p.certs = (s["certs"] as? [Any] ?? []).compactMap { word($0) }.filter(courses.contains); p.traits = (s["traits"] as? [Any] ?? []).compactMap { word($0) }.filter { Trait.of($0) != nil }; if let v = word(s["shift"]), ["all", "early", "late"].contains(v) { p.shift = v }
            if let t = int(s["trainingUntil"]), t > day { p.away = min(t, day + 14); if let v = word(s["course"]), courses.contains(v) { p.course = v } }; g.team.append(p)
        }
        var crowd: [Person] = []
        for s in list(o["people"]) where !flag(s["lapsed"]) {
            guard let id = int(s["id"]), used.insert(id).inserted else { continue }; let age = Int(clamp(num(s["age"]) ?? 29, 5, 90)), woman = flag(s["female"]), able = clamp(num(s["ability"]) ?? 3, 0, 16), pal = word(s["friend"]).flatMap { ["puffer", "flight"].contains($0) ? $0 : nil }
            let look = pal ?? (age < 14 ? (woman ? "girl" : "boy") : age > 52 ? (woman ? "olderwoman" : "olderman") : (woman ? "woman" : "man") + String(abs(id) % 8))
            var p = Person(id: id, name: word(s["name"]) ?? "Somebody", female: woman, age: age, ability: able, fitness: share(s["fitness"], 0.6), patience: share(s["patience"], 0.6), spend: share(s["spend"], 0.5), look: look, pass: (word(s["membership"]) ?? "none") == "none" ? .none : .member, happy: share(s["satisfaction"], 0.6), visits: max(0, int(s["visits"]) ?? 0), last: int(s["lastVisit"]) ?? -9, weekly: clamp(num(s["visitsPerWeek"]) ?? 2, 0.2, 7), since: int(s["memberSince"]) ?? 0, sends: max(0, int(s["sends"]) ?? 0), friend: pal != nil, shoes: able > 3.4)
            p.ropes = share(s["prefRope"], 0.5); p.leads = flag(s["canLead"]); p.belays = flag(s["belayCert"]) || p.leads; p.harness = p.leads; crowd.append(p)
        }
        // members all come along, and as many of the others as have been in lately
        g.people = crowd.filter { $0.pass == .member || $0.friend } + crowd.filter { $0.pass == .none && !$0.friend }.sorted { ($0.last, $0.id) > ($1.last, $1.id) }.prefix(160)

        // the story so far
        g.books = list(o["ledger"]).suffix(120).map(book); g.today = (o["today"] as? Box).map(book) ?? DayBook(); g.today.day = day
        let n = o["stats"] as? Box ?? [:]; func sum(_ k: String) -> Int { max(0, int(n[k]) ?? 0) }; g.totalVisitors = sum("totalVisitors"); g.totalSends = sum("totalSends"); g.routesSet = sum("routesSet"); g.bigNights = sum("compsHosted"); g.classesRun = sum("classesRun"); g.goodWeeks = sum("profitableMonths"); if sum("proVisits") > 0 { g.tally["pro"] = sum("proVisits") }; g.startMembers = g.members; g.startWalls = g.walls.count
        for e in list(o["events"]) { if let t = word(e["type"]), NightDef.find(t) != nil, let d = int(e["day"]), d >= day, word(e["status"]) == "booked", !g.bookings.contains(where: { $0.day == d }) { g.bookings.append(Booking(id: g.id(), night: t, day: d, wall: int(e["wallId"]).flatMap { i in g.walls.contains { $0.id == i } ? i : nil })) } }
        g.dice = dice; g.refreshApplicants(); g = Sim(g).saved
        let t = o["town"] as? Box ?? [:]; g.biners = max(0, int(t["clips"]) ?? 0); if let k = t["cat"] as? Box, let v = word(k["name"]) { g.life.cat = Cat(name: v, since: int(k["since"]) ?? day) }
        g.life.rules = Array(list(t["rules"]).compactMap { r in word(r["id"]).flatMap { i in HouseRule.all.contains { $0.id == i } ? RuleOn(id: i, since: int(r["since"]) ?? day) : nil } }.prefix(HouseRule.slots(g.grade)))
        g.life.reviews = list(t["reviews"]).compactMap { r in guard let d = int(r["day"]), let m = word(r["mag"]), let x = word(r["text"], 900) else { return nil }; return Review(day: d, mag: m, scores: (r["scores"] as? [[Any]] ?? []).compactMap { s in s.count == 2 ? word(s[0]).flatMap { k in num(s[1]).map { Score(name: k, value: $0) } } : nil }, overall: num(r["overall"]) ?? 3, text: x) }
        return (try? JSONEncoder().encode(g)).flatMap { try? JSONDecoder().decode(Gym.self, from: $0) }
    }
}

/// Unpacking gzip, so that the same code works on a phone and in a browser.
public enum Flate {
    public static func gunzip(_ d: [UInt8]) -> [UInt8]? {
        guard d.count > 18, d[0] == 31, d[1] == 139, d[2] == 8 else { return nil }; let f = d[3]; var i = 10
        if f & 4 != 0 { guard i + 2 <= d.count else { return nil }; i += 2 + Int(d[i]) + Int(d[i + 1]) << 8 }; for bit: UInt8 in [8, 16] where f & bit != 0 { while i < d.count, d[i] != 0 { i += 1 }; i += 1 }; if f & 2 != 0 { i += 2 }
        guard i < d.count else { return nil }; return inflate(d, from: i, most: 120_000_000)
    }
    private struct Tree { var count = [Int](repeating: 0, count: 16), sym: [Int]
        init(_ len: ArraySlice<Int>) { let l = Array(len); sym = [Int](repeating: 0, count: l.count); for n in l { count[n] += 1 }; count[0] = 0; var at = [Int](repeating: 0, count: 16); for i in 1..<15 { at[i + 1] = at[i] + count[i] }; for (s, n) in l.enumerated() where n > 0 { sym[at[n]] = s; at[n] += 1 } } }
    private static let base = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], more = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
    private static let far = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], farMore = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]
    static func inflate(_ d: [UInt8], from: Int, most: Int) -> [UInt8]? {
        var i = from, hold = 0, have = 0, bad = false, out: [UInt8] = []; out.reserveCapacity(d.count * 6)
        func bits(_ n: Int) -> Int { while have < n { if i >= d.count { bad = true; return 0 }; hold |= Int(d[i]) << have; i += 1; have += 8 }; let v = hold & ((1 << n) - 1); hold >>= n; have -= n; return v }
        func next(_ t: Tree) -> Int { var code = 0, first = 0, index = 0; for n in 1..<16 { code |= bits(1); if bad { return -1 }; let c = t.count[n]; if code - c < first { return t.sym[index + code - first] }; index += c; first = (first + c) << 1; code <<= 1 }; bad = true; return -1 }
        let plain = Tree(([Int](repeating: 8, count: 144) + [Int](repeating: 9, count: 112) + [Int](repeating: 7, count: 24) + [Int](repeating: 8, count: 8))[...]), plainFar = Tree([Int](repeating: 5, count: 30)[...])
        while !bad {
            let last = bits(1) == 1, kind = bits(2); if bad { return nil }; var a = plain, b = plainFar
            if kind == 0 { hold = 0; have = 0; guard i + 4 <= d.count else { return nil }; let n = Int(d[i]) | Int(d[i + 1]) << 8; i += 4; guard i + n <= d.count else { return nil }; out += d[i..<i + n]; i += n; if last { return out }; continue }
            if kind == 3 { return nil }
            if kind == 2 {
                let nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4; var len = [Int](repeating: 0, count: 19); for k in 0..<nc { len[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][k]] = bits(3) }; let t = Tree(len[...]); var l: [Int] = []
                while l.count < nl + nd { let s = next(t); if bad { return nil }; if s < 16 { l.append(s) } else { if s == 16, l.isEmpty { return nil }; let v = s == 16 ? l[l.count - 1] : 0, n = s == 16 ? 3 + bits(2) : s == 17 ? 3 + bits(3) : 11 + bits(7); l += [Int](repeating: v, count: n) } }
                guard l.count == nl + nd else { return nil }; a = Tree(l[0..<nl]); b = Tree(l[nl...])
            }
            while true {
                let s = next(a); if bad { return nil }; if s < 256 { out.append(UInt8(s)); continue }; if s == 256 { break }; guard s - 257 < base.count else { return nil }
                let n = base[s - 257] + bits(more[s - 257]), q = next(b); guard !bad, q < far.count else { return nil }; let back = far[q] + bits(farMore[q]); guard !bad, back <= out.count, out.count + n < most else { return nil }; let p = out.count - back; for k in 0..<n { out.append(out[p + k]) }
            }
            if last { return out }
        }
        return nil
    }
}
