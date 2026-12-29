import Foundation

/// The companies of this world. They're affectionate jokes about outdoor marketing, with names, logos and slogans made up for this game.
public struct Brand: Identifiable {
    public let id: String, name: String, slogan: String, makes: String, pay: Double, signing: Double, stars: Double, days: Int
    /// The one thing they ask of you.
    public let wants: String, kind: String, target: Double, perk: String
    public var demand = 1.0, rep = 0.0, skill = 0.0, rival: String? = nil
    public let quirk: String, posts: [String]
    public static func of(_ id: String) -> Brand { all.first { $0.id == id }! }
    public static let all: [Brand] = [
        Brand(id: "southface", name: "The South Face", slogan: "Never Stop Napping", makes: "Enormous jackets for the sunny side of the mountain", pay: 120, signing: 1500, stars: 2.2, days: 28, wants: "Host one event during the deal", kind: "events", target: 1, perk: "More visitors", demand: 1.08, rival: "pantagonia", quirk: "They have sent forty puffer jackets for the staff. It is 24 degrees in here.", posts: ["Proud to support the sunny side of indoor climbing.", "Our jackets were tested at this gym. It was much too warm. They passed."]),
        Brand(id: "pantagonia", name: "Pantagonia", slogan: "Please Don’t Buy These Trousers", makes: "Trousers with a conscience", pay: 95, signing: 800, stars: 1.8, days: 28, wants: "Keep the gym 70% clean", kind: "clean", target: 0.7, perk: "Reputation climbs", rep: 0.012, rival: "southface", quirk: "They’d like you to sell fewer of their fleeces. This has doubled sales.", posts: ["We asked this gym to sell less of our stuff. They sold out. We are furious and delighted.", "Mend your trousers. Then come and climb in them."]),
        Brand(id: "arcterrific", name: "Arc’terrific", slogan: "You Can’t Afford Not To. You Also Can’t Afford To.", makes: "Waterproofs for walking to the bakery", pay: 210, signing: 3000, stars: 3.4, days: 28, wants: "Keep the gym 80% clean", kind: "clean", target: 0.8, perk: "The shop takes 15% more", demand: 1.04, rival: "goammo", quirk: "Their lead designer asked for the brick to be “a quieter brick”.", posts: ["Seen indoors: a jacket built for storms, protecting its owner from a light air conditioner."]),
        Brand(id: "scarper", name: "Scarper", slogan: "Shoes For Leaving Quickly", makes: "Climbing shoes, one size too small as standard", pay: 80, signing: 600, stars: 1.2, days: 21, wants: "Have the gear shop open", kind: "shop", target: 1, perk: "The shop earns more on shoes", quirk: "Their rep demonstrated how fast the shoes come off. One is still on the roof.", posts: ["Try our new model. If they feel comfortable, they’re on the wrong feet."]),
        Brand(id: "beige", name: "Beige Diamond", slogan: "Extremely Reliable. Not Exciting.", makes: "Harnesses, axes and hardware in several shades of oatmeal", pay: 100, signing: 900, stars: 2, days: 28, wants: "Have a roped wall", kind: "roped", target: 1, perk: "Rope walls wear more slowly", quirk: "Everything they sent is beige. The boxes are beige. The invoice was beige.", posts: ["A good session was had. No further comment."]),
        Brand(id: "pretzl", name: "Pretzl", slogan: "Tested. Trusted. Lightly Salted.", makes: "Belay devices, and now also snacks", pay: 115, signing: 1000, stars: 2.4, days: 28, wants: "Have two roped walls", kind: "roped", target: 2, perk: "Your team learns faster", skill: 0.002, quirk: "Their safety posters show nine ways to do it wrong and leave you to work out the tenth.", posts: ["Remember: always check your partner. Then check your pretzel."]),
        Brand(id: "lasportivo", name: "La Sportyvo", slogan: "Built By Hand, Broken In By Tears", makes: "Italian shoes with feelings", pay: 140, signing: 1600, stars: 2.6, days: 28, wants: "Reach 60% on route freshness", kind: "fresh", target: 0.6, perk: "Strong climbers follow the shoes", demand: 1.05, rival: "scarper", quirk: "Their rep watched one person put the shoes on and had to go outside for a moment.", posts: ["We do not make it comfortable. We make it beautiful.", "If you are crying, they fit."]),
        Brand(id: "tamebull", name: "Tame Bull", slogan: "Gives You A Bit Of A Sit Down", makes: "A drink with slightly too much in it", pay: 190, signing: 2500, stars: 2.4, days: 21, wants: "Have a big drop: foam pit, airbag or pool", kind: "drop", target: 1, perk: "Brings the crowd", demand: 1.12, quirk: "They wanted to land a plane in the car park. You have talked them down to a banner.", posts: ["Someone just did a backflip into the foam. We did not ask them to. We are thrilled."]),
        Brand(id: "mike", name: "Mike", slogan: "Just Do It Later", makes: "Sportswear, eventually", pay: 160, signing: 2000, stars: 2.8, days: 28, wants: "Reach 60% on route freshness", kind: "fresh", target: 0.6, perk: "A steady stream of beginners", demand: 1.07, quirk: "Mike is a real person. He’s lovely. He’s running late.", posts: ["We were going to post something inspiring here. Tomorrow."]),
        Brand(id: "decathlong", name: "Decathlong", slogan: "You Came In For Socks", makes: "Everything, in one very long shop", pay: 70, signing: 500, stars: 0.8, days: 21, wants: "Nothing. They’re just happy to be here", kind: "none", target: 0, perk: "Families turn up", demand: 1.05, quirk: "Their rep came in for one signature and left with a kayak.", posts: ["Our local gym! Follow the arrows on the floor. There are many arrows."]),
        Brand(id: "cliffedge", name: "Cliff Edge Bar", slogan: "Technically Food", makes: "Energy bars that double as holds", pay: 60, signing: 400, stars: 0.6, days: 21, wants: "Sell food: café, pizza or a vending machine", kind: "food", target: 1, perk: "People get hungry less often", quirk: "A box was left on the setting trolley and four of the bars are now on the wall as holds. Nobody has noticed.", posts: ["Our new flavour is Beige. Not to be confused with the diamond people."]),
        Brand(id: "offkilter", name: "Off-Kilter", slogan: "It’s Not You, It’s The Angle", makes: "Training boards that light up and judge you", pay: 105, signing: 800, stars: 2, days: 28, wants: "Have two hard routes (V8 or 7c and up)", kind: "hard", target: 2, perk: "Strong climbers come from further away", demand: 1.05, quirk: "The app needs an update. The update needs an app.", posts: ["The board gave someone’s warm-up V11 today. The board stands by it."]),
        Brand(id: "goammo", name: "GoAmmo", slogan: "Nobody Asked To See It, Here’s The Footage", makes: "Tiny cameras for foreheads", pay: 130, signing: 1200, stars: 2.6, days: 21, wants: "Host one event during the deal", kind: "events", target: 1, perk: "Videos of your gym bring people in", demand: 1.09, rival: "arcterrific", quirk: "Eleven of the staff now have cameras on their heads. The footage is mostly mops.", posts: ["Four hours of raw footage from today’s session. Three hours of it is a thumb."]),
    ]
}
public struct Deal: Codable, Identifiable { public var brand: String, since: Int, until: Int, pay: Double, bad = 0, good = 0; public var id: String { brand } }
public struct Offer: Codable, Identifiable { public var brand: String, until: Int; public var id: String { brand } }

public extension Gym {
    var sponsorSlots: Int { Int(clamp(Double(grade), 1, 4)) }
    func sponsored(_ id: String) -> Bool { life.deals.contains { $0.brand == id } }
    func dailyPay(_ b: Brand) -> Double { let k: Double = 0.8 + rep * 0.12; return (b.pay * k / 5).rounded() * 5 }
    /// Are you doing what they asked?
    func keeping(_ b: Brand, since: Int? = nil) -> (ok: Bool, now: String) {
        func count(_ n: Int) -> (Bool, String) { (Double(n) >= b.target, "\(n) so far") }; func share(_ v: Double) -> (Bool, String) { (v >= b.target, "\(Int((v * 100).rounded()))% now") }
        switch b.kind {
        case "fresh": return share(freshness)
        case "clean": return share(clean)
        case "drop": return count(walls.filter { $0.def.landing != nil }.count)
        case "roped": return count(walls.filter { $0.def.roped }.count)
        case "hard": return count(walls.flatMap(\.routes).filter { $0.grade >= 8.5 }.count)
        case "shop": let open = !providing("buy").isEmpty && objects.contains { $0.def.sells != nil }; return (open, open ? "Open" : "No shop yet")
        case "food": let ok = !providing("food").isEmpty || !providing("pizza").isEmpty || !providing("snack").isEmpty; return (ok, ok ? "On sale" : "Nothing yet")
        case "events": let held = bookings.contains { $0.done && $0.day >= since ?? day }; return (held, held ? "Done" : "Not yet")
        default: return (true, "")
        }
    }
    /// Leaving in the first half of a deal means giving back half of the signing fee.
    func payBack(_ d: Deal) -> Double { let b = Brand.of(d.brand); return day - d.since < b.days / 2 ? (b.signing / 2).rounded() : 0 }
    /// Which wall carries whose name: big ones first, and a drop for whoever paid for a drop.
    var banners: [Int: Brand] {
        var out: [Int: Brand] = [:]; if life.deals.isEmpty { return out }; func size(_ w: PlacedWall) -> Double { Double(w.width) * (w.def.profile.first?.len ?? 1) }
        let l = walls.filter { $0.def.room != true && $0.def.game != true && $0.def.discipline != "training" && $0.def.discipline != "kids" }.sorted { size($0) == size($1) ? $0.id < $1.id : size($0) > size($1) }
        for _ in 0..<(l.count >= life.deals.count * 3 ? 2 : 1) { for d in life.deals { let b = Brand.of(d.brand), free = l.filter { out[$0.id] == nil }; if let w = (b.kind == "drop" ? free.first { $0.def.landing != nil } : b.kind == "roped" ? free.first { $0.def.roped } : nil) ?? free.first { out[w.id] = b } } }
        return out
    }
}
extension Sim {
    public func sign(_ id: String) -> String? {
        let b = Brand.of(id); guard gym.life.offers.contains(where: { $0.brand == id }) else { return "That offer has gone" }; let foe = gym.life.deals.first { $0.brand == b.rival || Brand.of($0.brand).rival == id }; if foe == nil && gym.life.deals.count >= gym.sponsorSlots { return "You have as many sponsors as your grade allows" }
        if let foe { end(foe); post(Brand.of(foe.brand).name, "We hear \(gym.name) has found somebody new. We’re fine. We’re absolutely fine. \(b.name), though? Really?", tone: -1, likes: 90) }
        gym.life.offers.removeAll { $0.brand == id }; gym.life.deals.append(Deal(brand: id, since: gym.day, until: gym.day + b.days, pay: gym.dailyPay(b))); earn("Sponsors", b.signing); if b.demand != 1 { boost("sp_" + id, "Sponsored by \(b.name)", b.days, b.demand) }
        changed.insert("life"); tell(.good, "\(b.name) is sponsoring you", "\(money(b.signing)) to sign. \(b.quirk)"); post(b.name, "Delighted to be teaming up with \(gym.name). \(b.slogan).", likes: 60 + Int(gym.rep * 70)); return nil
    }
    private func end(_ d: Deal) { gym.life.deals.removeAll { $0.brand == d.brand }; gym.life.rested[d.brand] = gym.day + 12; gym.life.boosts.removeAll { $0.id == "sp_" + d.brand }; changed.insert("life") }
    public func drop(_ id: String) { guard let d = gym.life.deals.first(where: { $0.brand == id }) else { return }; let back = gym.payBack(d); end(d); spend("Sponsors", back); tell(.info, "You’ve parted ways with \(Brand.of(id).name)", "\(back > 0 ? "You’ve given back \(money(back)) of the signing fee. " : "")The banner has been folded up very carefully by somebody who has clearly never folded a banner.") }
    public func turnDown(_ id: String) { gym.life.offers.removeAll { $0.brand == id }; gym.life.rested[id] = gym.day + 8 }
    func sponsorsDaily() {
        for d in gym.life.deals {
            let b = Brand.of(d.brand), k = gym.keeping(b, since: d.since), fine = k.ok || b.kind == "events"; var q = d; earn("Sponsors", (d.pay * (fine ? 1 : 0.4)).rounded())
            if fine { q.good += 1; q.bad = max(0, q.bad - 1); fame(b.rep); if b.skill > 0 { for i in gym.team.indices { gym.team[i].skill = min(1, gym.team[i].skill + b.skill) } } } else { q.bad += 1; if q.bad == 2 { tell(.warn, "\(b.name) would like a word", "They asked for one thing: \(b.wants.lowercased()). They’re paying less until it’s sorted, and they’ll leave in four days.") } }
            if let i = gym.life.deals.firstIndex(where: { $0.brand == d.brand }) { gym.life.deals[i] = q }
            if q.bad >= 6 { let back = gym.payBack(q); end(q); spend("Sponsors", back); fame(-0.03); tell(.bad, "\(b.name) has pulled out", "They took the banner, the free samples and one of the good pens.\(back > 0 ? " They’d also like \(money(back)) of the signing fee back." : "")"); continue }
            if gym.day >= q.until { end(q); gym.life.dealsDone += 1; if k.ok { let bonus = (b.signing * 0.8 / 50).rounded() * 50; earn("Sponsors", bonus); give(1); gym.life.offers.append(Offer(brand: b.id, until: gym.day + 6)); tell(.good, "\(b.name) got what they came for", "A \(money(bonus)) bonus and a golden carabiner. They’d like to sign again.") } else { tell(.info, "The \(b.name) deal is over", "You didn’t quite manage it: \(b.wants.lowercased()). No hard feelings, no bonus.") } }
            else if dice.chance(0.13) { post(b.name, dice.pick(b.posts), likes: 80 + Int(gym.rep * dice.range(30, 120))) }
        }
        let today = gym.day; gym.life.offers.removeAll { $0.until <= today }; guard gym.day >= gym.life.nextOffer, gym.life.offers.count < 2 else { return }
        let pool = Brand.all.filter { b in b.stars <= gym.rep + 0.15 && !gym.sponsored(b.id) && !gym.life.offers.contains { $0.brand == b.id } && (gym.life.rested[b.id] ?? 0) <= gym.day }
        // brands mostly get in touch when they can see you've already got what they want
        if !pool.isEmpty { let odds: [Double] = pool.map { b in let k: Double = gym.keeping(b).ok ? 1 : 0.35; return k * (0.6 + b.stars * 0.35) }, b = dice.pick(pool, weights: odds); gym.life.offers.append(Offer(brand: b.id, until: gym.day + 6)); tell(.info, "\(b.name) would like to sponsor you", "“\(b.slogan)” \(money(gym.dailyPay(b))) a day. See Town, Sponsors.") }
        gym.life.nextOffer = gym.day + dice.int(3, 5)
    }
}
