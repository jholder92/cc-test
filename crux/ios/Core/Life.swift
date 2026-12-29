import Foundation

/// What it's like outside. People climb indoors for a reason, and most of the time the reason is falling out of the sky.
public enum Weather: String, Codable, CaseIterable {
    case sunny, fair, cloudy, rain, storm, heat, frost, snow
    public var name: String { switch self { case .sunny: "Sunny"; case .fair: "Fair"; case .cloudy: "Cloudy"; case .rain: "Rain"; case .storm: "Storm"; case .heat: "Heatwave"; case .frost: "Hard frost"; case .snow: "Snow" } }
    public var symbol: String { switch self { case .sunny: "sun.max.fill"; case .fair: "cloud.sun.fill"; case .cloudy: "cloud.fill"; case .rain: "cloud.rain.fill"; case .storm: "cloud.bolt.rain.fill"; case .heat: "thermometer.sun.fill"; case .frost: "thermometer.snowflake"; case .snow: "cloud.snow.fill" } }
    public var note: String { switch self { case .sunny: "Some of your climbers head for real rock."; case .fair: "An ordinary day."; case .cloudy: "A good day to be indoors."; case .rain: "The crags are wet, so everyone comes to you."; case .storm: "Busy for those who make it, and muddy shoes at the door."; case .heat: "Holds feel greasy and the beach is winning."; case .frost: "Great friction for anyone who makes it past the ice."; case .snow: "Fewer people get here, but they are in a lovely mood." } }
    /// How many people turn up, against an ordinary day.
    public var demand: Double { switch self { case .sunny: 0.9; case .fair: 1; case .cloudy: 1.03; case .rain: 1.16; case .storm: 1.06; case .heat: 0.88; case .frost: 1.06; case .snow: 0.82 } }
    public var temp: Double { switch self { case .sunny: 3; case .fair: 1; case .cloudy: -1; case .rain, .storm: -2; case .heat: 11; case .frost, .snow: -7 } }
    /// How much cloud there is, how wet it is underfoot, and how much snow is lying.
    public var grey: Double { switch self { case .sunny, .heat: 0; case .fair: 0.15; case .cloudy: 0.6; case .rain: 0.85; case .storm: 1; case .frost: 0.3; case .snow: 0.75 } }
    /// Up to 1 is clouds in a blue sky; from there to 2 they close over.
    public var cloud: Double { switch self { case .sunny, .heat: 0.35; case .fair: 0.8; case .frost: 0.6; case .cloudy: 1.6; case .rain: 1.85; case .storm: 2; case .snow: 1.9 } }
    public var wet: Double { switch self { case .rain, .storm: 1; case .snow: 0.4; default: 0 } }
    public var white: Double { switch self { case .snow: 1; case .frost: 0.3; default: 0 } }
    var winter: Double { switch self { case .sunny: 1.6; case .fair: 2.2; case .cloudy: 3; case .rain: 2.8; case .storm: 0.8; case .heat: 0; case .frost: 1.6; case .snow: 0.9 } }
    var summer: Double { switch self { case .sunny: 4; case .fair: 3; case .cloudy: 1.6; case .rain: 1.5; case .storm: 0.6; case .heat: 1.2; case .frost, .snow: 0 } }
    /// 0 in the middle of winter, 1 in the middle of summer. A year is sixteen weeks.
    public static func warmth(_ day: Int) -> Double { let turn = Double(day % 112) / 112 * 2 * Double.pi; return 0.5 - 0.5 * cos(turn) }
    static func roll(_ day: Int, after: Weather?, _ dice: inout Dice) -> Weather {
        // weather comes in spells: yesterday's is a little likelier again
        let k = warmth(day), odds: [Double] = allCases.map { w in let c: Double = w.winter * (1 - k) + w.summer * k; return w == after ? c * 1.5 : c }; return dice.pick(allCases, weights: odds)
    }
    public static func season(_ day: Int) -> String { ["Midwinter", "Late winter", "Spring", "Late spring", "Midsummer", "Late summer", "Autumn", "Early winter"][day % 112 / 14] }
}

public struct Boost: Codable, Identifiable { public var id: String, label: String, until: Int, demand = 1.0, power: Double? = nil }
public struct RuleOn: Codable, Identifiable { public var id: String, since: Int }
public struct Post: Codable, Identifiable { public var id: Int, day: Int, minute: Double, who: String, person: Int?, text: String, tone: Int, likes: Int, replied = false }
public struct Challenge: Codable, Identifiable { public var id: Int, kind: String, day: Int, minute: Double, n: Int, need: Int, done = 0, base = 0, money: Double, state = "offer" }
public struct Score: Codable, Identifiable { public var name: String, value: Double; public var id: String { name } }
public struct Review: Codable, Identifiable { public var day: Int, mag: String, scores: [Score], overall: Double, text: String; public var id: Int { day } }
public struct Rival: Codable, Identifiable { public var id: Int, name: String, style: String, rep: Double, aim: Double, price: Double, members: Int, friend = 0, met = -99, news = "Nothing new" }
public struct AwardEntry: Codable { public var name: String, score: Double, you: Bool }
public struct Award: Codable, Identifiable { public var id: String, list: [AwardEntry] }
public struct AwardNight: Codable, Identifiable { public var day: Int, season: String, results: [Award], biners: Int, money: Double; public var id: Int { day }; public var won: Int { results.filter { $0.list.first?.you == true }.count } }
/// A regular with something to aim for.
public struct Regular: Codable, Identifiable { public var id: Int, name: String, goal: String, target: Int, n = 0, since: Int, line: String, done: Int? = nil }
public struct Leak: Codable { public var x: Double, z: Double, since: Int, worse = 0, bucket = false }
public struct Cat: Codable { public var name: String, since: Int, x = 0.0, z = 0.0 }

/// Everything going on around the gym: the sky, the neighbours, the papers and whatever has walked in today.
public struct Life: Codable {
    public var begun = false, weather: [Weather] = [], boosts: [Boost] = [], rules: [RuleOn] = [], coffee = 0, pizza = 0
    public var feed: [Post] = [], replies = 0, orders = 0
    public var challenge: Challenge? = nil, nextChallenge = 2, past: [Challenge] = []
    public var mag = "", visit = 6, critic: Int? = nil, warned = false, draft: Review? = nil, reviews: [Review] = []
    public var rivals: [Rival] = [], awards: [AwardNight] = [], show = false, regulars: [Regular] = []
    public var deals: [Deal] = [], offers: [Offer] = [], rested: [String: Int] = [:], nextOffer = 2, dealsDone = 0
    public var leak: Leak? = nil, patched = false, sound = 0
    public var choice: Choice? = nil, asked: [String: Int] = [:], choiceAt = 0.0, twice = false
    /// Who has moved in, and the day the lamb and the penguin go home.
    public var cat: Cat? = nil, lamb: Int? = nil, penguin: Int? = nil
    /// How good the mood in the room is, from 0 to 1.
    public var buzz = 0.1, fun = Fun()
    /// Who on the team gets on with whom.
    public var bonds: [Bond] = []
    /// Big disasters: when the last one was, and what it left behind.
    public var wreck = Wreck()
    /// A nature programme that has asked to film here.
    public var tv: Programme? = nil
    public var now: Weather { weather.first ?? .fair }
    /// The weather on the day you open: dry, so that there's sun through the windows.
    public static var opening = Weather.fair
    public func rule(_ id: String) -> Bool { rules.contains { $0.id == id } }
}

public struct HouseRule: Identifiable {
    public let id: String, name: String, good: String, bad: String
    public static let all = [
        HouseRule(id: "liquid", name: "Liquid chalk only", good: "A cleaner gym, with far less chalk on the floor", bad: "Strong climbers miss their loose chalk"),
        HouseRule(id: "quiet", name: "Quiet mornings", good: "Music off before noon: calmer regulars and more morning visits", bad: "Sociable people find it a bit flat"),
        HouseRule(id: "playlist", name: "Loud playlist after six", good: "Evenings feel like an event for sociable climbers", bad: "People who came to concentrate don’t love it"),
        HouseRule(id: "student", name: "Student rate", good: "More students come in", bad: "Ages 18 to 24 pay 30% less for a day pass"),
        HouseRule(id: "firstfree", name: "First visit free", good: "More new faces, and more of them join", bad: "First-timers don’t pay for a day pass"),
        HouseRule(id: "packed", name: "Bring your own food", good: "Everybody feels looked after", bad: "A third less food sold, and more mess"),
        HouseRule(id: "shoes", name: "No climbing shoes in the toilets", good: "Floors get dirty 35% slower", bad: "Some people grumble about changing shoes"),
        HouseRule(id: "brush", name: "Brush your holds", good: "Routes wear out 35% slower", bad: "Newcomers feel slightly told off"),
        HouseRule(id: "phones", name: "Phones away on the mats", good: "People talk to each other more", bad: "Fewer posts about you, so slightly fewer visitors"),
        HouseRule(id: "community", name: "Pay-what-you-can Mondays", good: "Busy Mondays and a better community score", bad: "Monday day passes bring in half as much"),
    ]
    public static func slots(_ grade: Int) -> Int { 1 + max(1, grade) }
}
/// What goes into the coffee and the pizza: its name, what it costs you each time, and how much people like it.
public enum Larder {
    public static let coffee: [(String, Double, Double)] = [("House blend", 0, 0), ("Local roastery", 0.45, 0.018), ("Single origin", 1.1, 0.034)]
    public static let pizza: [(String, Double, Double)] = [("Classic", 0, 0), ("Good flour, good cheese", 1.1, 0.02), ("48-hour sourdough", 2.4, 0.04)]
}
public struct ChallengeDef {
    public let id: String, title: String, who: String, minutes: Double, body: (Int, String) -> String, goal: (Int) -> String, thanks: String
    public static func of(_ id: String) -> ChallengeDef { all.first { $0.id == id }! }
    static let all = [
        ChallengeDef(id: "coach", title: "Coach party", who: "A walking group", minutes: 75, body: { "A walking group’s hill day is off and their coach needs somewhere to stop. \($0) people, all at once, at \($1)." }, goal: { "Get \($0) of them checked in" }, thanks: "Rained off the hill, had a better time at the climbing gym."),
        ChallengeDef(id: "school", title: "School trip", who: "A local primary school", minutes: 180, body: { "A class of \($0) children is coming at \($1). Their teacher would like everybody to have a go." }, goal: { "Get \($0) of them climbing" }, thanks: "Every single one of them wants to go back."),
        ChallengeDef(id: "club", title: "University club", who: "The university climbing club", minutes: 180, body: { "The club is choosing its training gym for the year and is sending \($0) people at \($1). They’ll like it if nobody is left standing around." }, goal: { "Get \($0) of them climbing" }, thanks: "We have found our home for the year."),
        ChallengeDef(id: "crew", title: "Film crew", who: "A regional TV programme", minutes: 1, body: { _, t in "A small crew wants to film here at \(t). It has to look its best on camera." }, goal: { _ in "Be at least 80% clean when they arrive" }, thanks: "Lovely place, lovely people, one very keen cat? No? Our mistake."),
        ChallengeDef(id: "feast", title: "Birthday tables", who: "A birthday party", minutes: 120, body: { "Somebody is turning thirty and has invited \($0) people for food at \($1)." }, goal: { "Serve \($0) orders in time" }, thanks: "Thirty is not so bad with this much food."),
    ]
}
public struct Perk: Identifiable {
    public let id: String, name: String, cost: Int, desc: String
    public static let all = [Perk(id: "dayout", name: "Staff day out", cost: 1, desc: "A trip to the crag for the whole team. Everybody comes back happier."), Perk(id: "openday", name: "Open day", cost: 1, desc: "Word goes round. Far more visitors for the next two days."), Perk(id: "setterguest", name: "Guest setter", cost: 2, desc: "A visiting setter reworks every route: better quality and fresh again.")]
}
public enum Papers {
    static let mags = ["Rest Day", "Sidepull Quarterly", "The Weekend Rack", "Chalk & Cheese", "Good Skin"]
    static let rivals = [("Slab Happy", "setting"), ("Volume One", "setting"), ("The Heel Hook", "welcome"), ("Big Jug & Co", "welcome"), ("Matchstick Boulders", "clean"), ("Undercling House", "community"), ("The Barn Door", "community")]
    public static let every = 14, name = "The Golden Crimps"
    public static let awards = [(id: "setting", name: "Best Setting", why: "Route quality and how fresh they are"), (id: "welcome", name: "Warmest Welcome", why: "How happy your visitors were"), (id: "clean", name: "Cleanest Gym", why: "Clean floors and tidy mats"), (id: "community", name: "Heart of the Community", why: "Classes, regulars you helped and local jobs"), (id: "gym", name: "Gym of the Season", why: "Overall reputation")]
    static let posts: [String: [String]] = [
        "food": ["Great walls. Would trade a kidney for a flat white though.", "Day 40 of asking this gym for coffee.", "Climbed for two hours, now eating a cereal bar in the car park.", "Someone put an oven in this place, I beg."],
        "water": ["Is there a secret fountain nobody has told me about?", "Thirsty work, that. Literally."],
        "toilet": ["Longest rest between attempts today was the toilet queue.", "Two toilets, forty climbers. You do the maths."],
        "seat": ["Lovely gym. I have been standing up in it for three hours.", "My review of the seating: what seating?", "Hopping about on one leg to get my shoes on. Core session done."],
        "shoes": ["No rental shoes left in my size. Climbed in trainers. Would not recommend."],
        "harness": ["Came for the ropes. Nobody had a harness for me. I have now looked at the ropes."],
        "easier": ["Took my sister for her first go and there was hardly anything for her to try."],
        "harder": ["Ran out of things to fail on. Set something horrible, please."],
        "fresh": ["I could climb that corner blindfolded by now.", "That purple one has been up so long it should pay rent."],
        "space": ["Spent more time queuing than climbing tonight."],
        "queue": ["Finally got past reception. I have grown a beard."],
        "clean": ["Good routes, tired gym.", "I left with more chalk on me than I arrived with, and I hadn’t started."],
        "send": ["Got it! Got it! Got it!", "Three sessions, one route, very happy.", "My forearms are finished and I regret nothing."],
        "happy": ["That was a really good session.", "Best couple of hours of my week, that.", "Came for an hour, stayed for three.", "Everyone in there is so nice?", "The person on the desk remembered my name."],
        "cat": ["I came to climb. I spent an hour with the cat."],
        "meh": ["It was fine. A bit of a scruffy day for them.", "Not my best session. The snacks were good."],
    ]
    static let speaker = ["If you own the blue water bottle: which one of you owns the blue water bottle?", "A reminder that the floor is not a hold. Thank you.", "Would whoever left a single sock on the top of the boulder please explain how.", "Lost property now contains eleven hoodies. We are considering opening a shop.", "Please brush your holds. They have feelings too.", "The person doing pull-ups by the door: we have all seen them. They are very good.", "Beta is free. Unasked-for beta is a pound.", "Would the owner of a very small dog in a very large rucksack please come to reception."]
}

func hhmm(_ m: Double) -> String { "\(Int(m) / 60):" + String(format: "%02d", Int(m) % 60) }
func money(_ n: Double) -> String { let f = NumberFormatter(); f.numberStyle = .decimal; f.maximumFractionDigits = 0; f.locale = Locale(identifier: "en_GB"); return "£" + (f.string(from: NSNumber(value: n)) ?? "\(Int(n))") }

public extension Gym {
    /// How warm it is outside.
    var outside: Double { let day: Double = 5 + 14 * Weather.warmth(day), sun: Double = 2 * sin((minute - 540) / 720 * Double.pi); return day + life.now.temp + sun }
    var freshness: Double { let l = walls.flatMap(\.routes); return l.isEmpty ? 0 : l.reduce(0) { $0 + $1.freshness(day) } / Double(l.count) }
    var routeQuality: Double { let l = walls.flatMap(\.routes); return l.isEmpty ? 0 : l.reduce(0) { $0 + $1.quality } / Double(l.count) }
    /// How much better gyms nearby take from you.
    var threat: Double { life.rivals.reduce(0) { sum, r in let ahead: Double = max(0, r.rep - rep), warm: Double = 1 - Double(r.friend) / 3; return sum + ahead * 0.035 * warm } }
    /// Everything in town that changes how many people turn up.
    var townPull: Double {
        var k: Double = life.now.demand * (1 - min(0.12, threat)); for b in life.boosts where b.until > day { k *= b.demand }
        if life.rule("quiet") { k *= 1.03 }; if life.rule("student") { k *= 1.07 }; if life.rule("firstfree") { k *= 1.12 }; if life.rule("phones") { k *= 0.97 }; if life.rule("community") && day % 7 == 0 { k *= 1.3 }; return k
    }
    /// The share of the day pass this person pays.
    func passShare(_ p: Person, first: Bool) -> Double { var k = p.age < 14 ? 0.6 : 1.0; if life.rule("firstfree") && first { return 0 }; if life.rule("student") && p.age >= 18 && p.age <= 24 { k *= 0.7 }; if life.rule("community") && day % 7 == 0 { k *= 0.5 }; return k }
    /// Bigger roofs cost more to mend, and so do holes that have been left.
    var roofCosts: (repair: Double, patch: Double) { let k: Double = 1 + 0.3 * Double(life.leak?.worse ?? 0); func r(_ v: Double) -> Double { (v * k / 50).rounded() * 50 }; return (r(1200 + Gym.area * 2.2), r(300 + Gym.area * 0.45)) }
}

extension Sim {
    // ---------------------------------------------------------------- setting out
    func beginLife() {
        guard !gym.life.begun else { return }; var l = Life(); l.begun = true; for i in 0..<4 { l.weather.append(Weather.roll(gym.day + i, after: l.weather.last, &dice)) }; if gym.day == 0 { l.weather[0] = Life.opening; if l.weather[1] == .snow { l.weather[1] = .fair } }
        l.nextChallenge = gym.day + 2; l.nextOffer = max(2, gym.day + 1); l.visit = gym.day + 5 + dice.int(0, 3); l.mag = dice.pick(Papers.mags)
        for (i, (name, style)) in Array(Papers.rivals.shuffled(using: &dice).prefix(4)).enumerated() { let step: Double = [-0.5, 0.25, 0.8, 1.4][i], rep = clamp(gym.rep + step + dice.range(-0.2, 0.2), 0.7, 4.5), crowd: Double = 40 + rep * rep * 42 + dice.range(-15, 15), price: Double = 10 + (rep * 1.6 + dice.range(-1, 1)).rounded(); l.rivals.append(Rival(id: i + 1, name: name, style: style, rep: rep, aim: clamp(rep + dice.range(-0.1, 0.5), 0.8, 4.6), price: price, members: Int(crowd))) }
        gym.life = l
    }
    func boost(_ id: String, _ label: String, _ days: Int, _ demand: Double, power: Double? = nil) { gym.life.boosts.removeAll { $0.id == id }; gym.life.boosts.append(Boost(id: id, label: label, until: gym.day + days, demand: demand, power: power)) }
    func fame(_ v: Double) { gym.rep = clamp(gym.rep + v, 0, 5) }
    func lift(_ v: Double) { if !gym.buzzing { gym.life.buzz = min(0.95, gym.life.buzz + v) } }
    func cheerTeam(_ v: Double) { for i in gym.team.indices { gym.team[i].mood = clamp(gym.team[i].mood + v, 0.05, 1) } }
    func post(_ who: String, _ text: String, person: Int? = nil, tone: Int = 1, likes: Int? = nil) { let n = likes ?? Int(2 + gym.rep * dice.range(1, 9)); gym.life.feed.append(Post(id: gym.id(), day: gym.day, minute: gym.minute, who: who, person: person, text: text, tone: tone, likes: n)); if gym.life.feed.count > 40 { gym.life.feed.removeFirst(gym.life.feed.count - 40) } }
    /// Over the loudspeakers.
    func announce(_ s: String) { speaker = s; sounds.append(("chime", Gym.door.inside.x, Gym.door.inside.z)) }
    func party(_ x: Double, _ z: Double) { parties.append((x, z)); sounds.append(("crowd", x, z)); for a in agents where a.person != nil && a.climb == nil && a.speed < 0.1 && hypot(a.x - x, a.z - z) < 7 { a.cheer = max(a.cheer, 3) } }

    // ---------------------------------------------------------------- things you decide
    public func toggleRule(_ id: String) -> String? {
        if let r = gym.life.rules.first(where: { $0.id == id }) { let left = r.since + 3 - gym.day; if left > 0 && r.since < gym.day { return "Give it a chance: \(left) more day\(left > 1 ? "s" : "")" }; gym.life.rules.removeAll { $0.id == id }; return nil }
        if gym.life.rules.count >= HouseRule.slots(gym.grade) { return "No room for another rule at this grade" }; gym.life.rules.append(RuleOn(id: id, since: gym.day)); return nil
    }
    public func reply(_ id: Int) -> String? {
        guard let i = gym.life.feed.firstIndex(where: { $0.id == id }), !gym.life.feed[i].replied else { return "Already answered" }; let who = gym.life.feed[i].person; guard person(who) != nil else { return "They’ve moved away" }; guard can(15) else { return "Not enough money" }
        spend("Goodwill", 15); gym.life.feed[i].replied = true; gym.life.replies += 1; edit(who) { $0.happy = min(1, $0.happy + 0.2) }; return nil
    }
    public func why(_ p: Perk) -> String? { if gym.biners < p.cost { return "Needs \(p.cost)" }; if p.id == "dayout" && gym.team.count < 2 { return "Needs a team" }; if p.id == "setterguest" && gym.walls.isEmpty { return "Needs a wall" }; return nil }
    public func treat(_ p: Perk) -> Bool {
        guard why(p) == nil else { return false }; gym.biners -= p.cost
        switch p.id {
        case "dayout": cheerTeam(0.22); post(gym.name, "Staff day out at the crag! Nobody fell in the stream. Almost nobody.")
        case "openday": boost("openday", "Open day", 3, 1.55); post(gym.name, "Open day tomorrow! Bring somebody who has never tried it.")
        default: for i in gym.walls.indices { for j in gym.walls[i].routes.indices { var r = gym.walls[i].routes[j]; r.quality = clamp(r.quality + 0.12, 0, 1); r.day = max(r.day, gym.day - 1); r.wear *= 0.3; gym.walls[i].routes[j] = r } }; changed.insert("walls"); post(gym.name, "We had a guest setter in. Everything feels new. Go easy on your skin.")
        }; return true
    }
    public func answer(challenge yes: Bool) { guard gym.life.challenge?.state == "offer" else { return }; if yes { gym.life.challenge!.state = "booked" } else { gym.life.challenge = nil } }
    /// A friendly evening with another gym, and one fewer place to worry about.
    public func meet(_ id: Int) -> String? {
        guard let i = gym.life.rivals.firstIndex(where: { $0.id == id }) else { return "Not found" }; let r = gym.life.rivals[i], ago = gym.day - r.met; if ago < 10 { return "Try again in \(10 - ago) days" }; guard can(400) else { return "Not enough money" }
        spend("Socials", 400); gym.life.rivals[i].met = gym.day; gym.life.rivals[i].friend = min(3, r.friend + 1); fame(0.02); boost("meet", "Friendly with \(r.name)", 4, 1.07); post(r.name, "Great evening with \(gym.name). They won the pull-up contest. We won the snacks.", likes: 30); return nil
    }

    // ---------------------------------------------------------------- challenges
    private func needed(_ kind: String, _ n: Int) -> Int { let k: Double = kind == "coach" ? 0.85 : kind == "school" ? 0.7 : kind == "club" ? 0.75 : 0.8; return kind == "crew" ? 1 : max(4, Int((Double(n) * k).rounded())) }
    private func offerChallenge() {
        if let c = gym.life.challenge, c.state == "offer", c.day <= gym.day { gym.life.challenge = nil }; guard gym.life.challenge == nil, gym.day >= gym.life.nextChallenge, !gym.walls.isEmpty else { return }; let day = gym.day + 1; if gym.bookings.contains(where: { $0.day == day }) { return }
        var kinds = ["coach", "crew", "club"]; if gym.walls.contains(where: { w in !w.def.roped && w.routes.filter { $0.grade < 2.5 }.count > 1 }) { kinds.append("school") }; if !gym.providing("food").isEmpty || !gym.providing("pizza").isEmpty { kinds += ["feast", "feast"] }
        let kind = dice.pick(kinds.filter { $0 != gym.life.past.last?.kind }), d = ChallengeDef.of(kind), size: Double = Double(Sim.most) * (kind == "coach" ? 0.17 : 0.2) * dice.range(0.85, 1.15), n = Int(clamp(size.rounded(), 5, 12)), at: Double = kind == "club" ? 1050 : kind == "feast" ? 780 : kind == "school" ? 600 : dice.pick([660, 780, 870])
        let raw: Double = 350 + Double(n) * 45 + Double(gym.grade) * 150; gym.life.challenge = Challenge(id: gym.id(), kind: kind, day: day, minute: at, n: n, need: needed(kind, n), money: (raw / 50).rounded() * 50); gym.life.nextChallenge = day + dice.int(3, 5)
        tell(.info, "Challenge: \(d.title)", "\(d.who) would like to come tomorrow. Tap the weather to have a look, and decide today.")
    }
    private func challengeTick() {
        guard var c = gym.life.challenge, c.day == gym.day, c.state == "booked" || c.state == "running" else { return }; let d = ChallengeDef.of(c.kind)
        if c.state == "booked", gym.minute >= c.minute {
            c.state = "running"; c.base = gym.life.orders; announce(c.kind == "crew" ? "The film crew has arrived. Act natural." : "Would the team please get ready: \(d.who.lowercased()) has just arrived.")
            if c.kind != "crew" { for i in stride(from: 0, to: c.n, by: 2) { var l: [Person] = []; for _ in i..<min(c.n, i + 2) { var p = Gym.person(&gym, &dice, age: c.kind == "school" ? dice.int(8, 11) : c.kind == "club" ? dice.int(18, 23) : nil, able: c.kind == "school" ? dice.range(0.6, 2) : c.kind == "club" ? dice.range(1.5, 6) : c.kind == "coach" ? dice.range(0, 1.8) : nil); if c.kind == "school" || c.kind == "club" { p.shoes = true }; if c.kind == "feast" { p.spend = 1 }; gym.people.append(p); l.append(p); invited.insert(p.id) }; arrivals.append((gym.minute + Double(i) * 0.35, l, false, false, false)) }; arrivals.sort { $0.minute < $1.minute } }
        }
        if c.state == "running" { if c.kind == "feast" { c.done = gym.life.orders - c.base }; if c.kind == "crew", gym.minute >= c.minute + 1 { c.done = gym.clean >= 0.8 ? 1 : 0 } }
        gym.life.challenge = c; if c.state == "running" { if c.done >= c.need { finish(c, d, true) } else if gym.minute >= c.minute + d.minutes + (c.kind == "crew" ? 0.5 : 0) { finish(c, d, false) } }
    }
    private func finish(_ was: Challenge, _ d: ChallengeDef, _ won: Bool) {
        var c = was; c.state = won ? "won" : "lost"; gym.life.past.append(c); if gym.life.past.count > 12 { gym.life.past.removeFirst() }; gym.life.challenge = nil
        if won { if ["coach", "school", "club"].contains(c.kind) { gym.tally["groups", default: 0] += 1 }; earn("Challenges", c.money); give(1); fame(0.03); if c.kind == "crew" { boost("tv", "Seen on television", 8, 1.15) }; tell(.goal, "\(d.title): you did it!", "\(money(c.money)) and a golden carabiner.\(c.kind == "crew" ? " The piece goes out tonight." : "")"); post(d.who, d.thanks, likes: 40 + Int(gym.rep * 20)) }
        else { fame(-0.01); tell(.warn, "\(d.title): not this time", c.kind == "crew" ? "It was too untidy to film. A cleaner or two on shift would help next time." : "\(min(c.done, c.need)) of \(c.need). They still had a good day out.") }
    }
    /// One of the group has done what their challenge asked for.
    func guestDid(_ a: Agent, _ what: String) { guard a.guest, !a.counted, let c = gym.life.challenge, c.state == "running", what == "in" && c.kind == "coach" || what == "climb" && (c.kind == "school" || c.kind == "club") else { return }; a.counted = true; gym.life.challenge!.done += 1 }

    /// Somebody has bought a coffee or a pizza: pay for what went into it, and charge a little more for the good stuff.
    func served(_ a: Agent, _ item: String, _ price: String) {
        let pizza = price == "pizza", k = pizza ? gym.life.pizza : gym.life.coffee, (_, cost, nice) = (pizza ? Larder.pizza : Larder.coffee)[min(2, max(0, k))]; spend("Ingredients", cost); earn(item, gym.price(price) * (1 + 0.13 * Double(k)), at: a); a.hunger = 0; a.happy += 0.02 + nice; gym.life.orders += 1
    }

    // ---------------------------------------------------------------- the visit is over
    /// What the house rules, the cat and the weather did for somebody's day.
    func touches(_ a: Agent, _ p: Person) -> Double {
        let l = gym.life, late = gym.minute > 1080, early = gym.minute < 780, social = Double((p.id * 37) % 100) / 100; var s = 0.0; func has(_ t: String) -> Bool { gym.objects.contains { $0.type == t } }
        if l.rule("liquid") { s += p.ability > 6 ? -0.008 : 0.012 }; if l.rule("quiet") && early { s += social > 0.65 ? -0.02 : 0.025 }; if l.rule("playlist") && late { s += social > 0.5 ? 0.03 : -0.02 }; if l.rule("packed") { s += 0.02 }; if l.rule("shoes") { s -= 0.006 }; if l.rule("phones") { s += 0.02 }; if l.rule("brush") && p.ability < 1.5 { s -= 0.012 }
        if has("gym_cat") || l.cat != nil { s += 0.015 }; if has("mirrorball") && late && social > 0.5 { s += 0.02 }; if has("reef") { s += 0.006 }; if let k = l.leak { s -= 0.02 + 0.01 * Double(min(3, k.worse)) }; if l.now == .snow { s += 0.03 }; return s
    }
    func wroteHome(_ a: Agent, _ p: Person, _ s: Double) {
        if gym.life.critic == p.id { reviewed(a, s) }; if s > 0.6 { did(p.id, "steady", 1) }; if p.age < 16 || a.guest { return }
        if let last = gym.life.feed.last(where: { $0.person != nil }), last.day == gym.day, gym.minute - last.minute < 35 { return }; guard dice.chance(0.4) else { return }
        let want = Want.allCases.filter { w in gym.wants[w.rawValue, default: 0] > 3 && a.thoughts.contains(w.title) }.first, cat = (gym.life.cat != nil || gym.objects.contains { $0.type == "gym_cat" }) && dice.chance(0.15)
        let key: String? = cat ? "cat" : want != nil && dice.chance(0.7) ? want!.rawValue : a.sends > 0 && a.thoughts.contains { $0.hasPrefix("Finally") } && dice.chance(0.6) ? "send" : s > 0.66 ? "happy" : s < 0.5 ? "meh" : nil
        guard let key, let l = Papers.posts[key] else { return }; let recent = gym.life.feed.suffix(14).map(\.text), fresh = l.filter { !recent.contains($0) }; if fresh.isEmpty { return }; post(p.name, dice.pick(fresh), person: p.id, tone: key == want?.rawValue || key == "meh" ? -1 : 1)
    }

    // ---------------------------------------------------------------- the reviewer
    private func reviewed(_ a: Agent, _ s: Double) {
        func ten(_ x: Double) -> Double { (clamp(x, 1, 10) * 2).rounded() / 2 }; gym.life.critic = nil
        let climbed = gym.walls.flatMap(\.routes).filter { a.done.contains($0.id) }, q: Double = climbed.isEmpty ? 0.25 : climbed.reduce(0) { $0 + $1.quality * 0.65 + $1.freshness(gym.day) * 0.35 } / Double(climbed.count), more = Double(["food", "pizza", "shower", "browse", "recover", "play"].filter { !gym.providing($0).isEmpty }.count), charm: Double = gym.objects.reduce(0) { $0 + ($1.def.appeal ?? 0) }, moans = Double(a.thoughts.filter { t in Want.allCases.contains { $0.title == t } }.count), waited = a.thoughts.contains(Want.queue.title) ? 2.4 : 0.0
        let l = [Score(name: "Welcome", value: ten(7.9 - waited + (s - 0.6) * 5)), Score(name: "Routes", value: ten(1.8 + q * 9.2)), Score(name: "Comfort", value: ten(8 + (s - 0.62) * 9 - moans * 0.4)), Score(name: "Cleanliness", value: ten(gym.clean * 10.4 - 0.4)), Score(name: "Extras", value: ten(3.2 + more * 0.9 + min(2, charm / 5) - moans * 0.5))]
        let good = ["Welcome": "I was looked after from the moment I came through the door", "Routes": "The setting is a joy", "Comfort": "It’s simply a nice room to be in", "Cleanliness": "You could eat off the mats, though please don’t", "Extras": "There is plenty to do between climbs"], bad = ["Welcome": "getting past reception took patience", "Routes": "the routes could do with a refresh", "Comfort": "I kept wanting things that weren’t there", "Cleanliness": "somebody should introduce it to a mop", "Extras": "there isn’t much besides the climbing"]
        let order = l.sorted { $0.value > $1.value }, best = order[0], worst = order[4], total: Double = l.reduce(0) { $0 + $1.value }; gym.life.draft = Review(day: gym.day, mag: gym.life.mag, scores: l, overall: ten(total / 5), text: good[best.name]! + ". " + (worst.value >= 7.5 ? "I looked hard for something to complain about and came up short." : "My one gripe: \(bad[worst.name]!)."))
    }
    private func papers() {
        if let r = gym.life.draft {
            gym.life.draft = nil; gym.life.reviews.append(r); if gym.life.reviews.count > 8 { gym.life.reviews.removeFirst() }; let n = r.overall >= 8 ? 2 : r.overall >= 6.5 ? 1 : 0, pull: Double = r.overall >= 8 ? 1.18 : r.overall >= 6.5 ? 1.08 : r.overall < 5 ? 0.93 : 1; if n > 0 { give(n) }; if pull != 1 { boost("review", "\(r.mag) review", 9, pull) }; fame((r.overall - 6) * 0.02)
            tell(r.overall >= 6.5 ? .goal : r.overall < 5 ? .warn : .info, "\(r.mag) came to see you: \(String(format: "%g", r.overall))/10", "“\(r.text)”\(n > 0 ? " You earned \(n == 1 ? "a golden carabiner" : "two golden carabiners")." : "")"); gym.life.visit = gym.day + dice.int(8, 12); gym.life.mag = dice.pick(Papers.mags.filter { $0 != r.mag }); gym.life.critic = nil; gym.life.warned = false
        } else if gym.life.visit < gym.day { gym.life.visit = gym.day; gym.life.critic = nil } else if !gym.life.warned, gym.life.visit - gym.day <= 2 { gym.life.warned = true; tell(.info, "A reviewer is about", "Word is that \(gym.life.mag) is sending somebody in the next few days. They won’t say who they are.") }
    }

    // ---------------------------------------------------------------- regulars
    public func regular(_ id: Int) -> Regular? { gym.life.regulars.first { $0.id == id && $0.done == nil } }
    private func newRegular() {
        let gone = Set(gym.life.regulars.filter { r in r.done == nil && person(r.id)?.pass != .member }.map(\.id)); gym.life.regulars.removeAll { gone.contains($0.id) }; let open = gym.life.regulars.filter { $0.done == nil }; if open.count >= 3 || !open.isEmpty && !dice.chance(0.22) { return }; if gym.life.regulars.count > 14, let i = gym.life.regulars.firstIndex(where: { $0.done != nil }) { gym.life.regulars.remove(at: i) }
        let pool = gym.people.filter { p in p.pass == .member && p.age >= 16 && p.visits > 1 && !p.friend && !gym.life.regulars.contains { $0.id == p.id } }; guard !pool.isEmpty else { return }; let p = dice.pick(pool), leads = !p.leads && gym.walls.contains { $0.def.discipline == "lead" }
        let goals = (["grade", "grade", "people", "steady"] + (leads ? ["lead", "lead"] : [])).filter { g in !open.contains { $0.goal == g } }; guard !goals.isEmpty else { return }; let goal = dice.pick(goals), up = max(2, Int((p.ability + 0.8).rounded())), target = goal == "grade" ? up : goal == "people" ? 6 : goal == "steady" ? 10 : 1
        let line = goal == "grade" ? "Has been stuck for months. Wants to finish a \(Grade.label(Double(target))), just once." : goal == "people" ? "New in town and doesn’t know a soul. Would like to make some friends here." : goal == "lead" ? "Watches the lead wall every week. Would love to learn." : "Coming back after a long injury. Wants ten good, steady sessions."
        edit(p.id) { $0.weekly = max($0.weekly, 2.6) }; gym.life.regulars.append(Regular(id: p.id, name: p.name, goal: goal, target: target, since: gym.day, line: line))
    }
    func did(_ id: Int?, _ what: String, _ x: Double) {
        guard let id, let i = gym.life.regulars.firstIndex(where: { $0.id == id && $0.done == nil && $0.goal == what }) else { return }; var r = gym.life.regulars[i]; if what == "grade" { if x < Double(r.target) - 0.25 { return }; r.n = r.target } else { r.n += Int(x) }; if r.n >= r.target { r.done = gym.day }; gym.life.regulars[i] = r; guard r.done != nil else { return }
        edit(id) { $0.happy = min(1, $0.happy + 0.25) }; give(1); fame(0.03); let a = agents.first { $0.person == id }; if let a { party(a.x, a.z) }
        let how = what == "grade" ? "finished their \(Grade.label(Double(r.target)))" : what == "people" ? "has found their people" : what == "lead" ? "has learned to lead" : "is properly back", words = what == "grade" ? "IT WENT. I have told everyone I know and several people I don’t." : what == "people" ? "Six months ago I knew nobody here. Tonight we needed a bigger table." : what == "lead" ? "First lead! My knees are still going." : "Ten sessions, no pain. Thank you, all of you."
        if what == "lead" { edit(id) { $0.leads = true; $0.belays = true } }; tell(.goal, "\(r.name) \(how)!", "You helped a regular get there, and earned a golden carabiner.", x: a?.x, z: a?.z); post(r.name, words, person: id, likes: 60)
    }

    // ---------------------------------------------------------------- the other gyms
    private func rivalsDaily() {
        for i in gym.life.rivals.indices { var r = gym.life.rivals[i]; r.rep = clamp(r.rep + (r.aim - r.rep) * 0.04 + dice.bell(0, 0.008), 0.5, 4.8); let due: Double = 40 + r.rep * r.rep * 42; r.members += Int(((due - Double(r.members)) * 0.05).rounded()); gym.life.rivals[i] = r }
        guard !gym.life.rivals.isEmpty, dice.chance(0.13) else { return }; let i = dice.int(0, gym.life.rivals.count - 1); var r = gym.life.rivals[i], say = ""
        switch dice.int(0, 4) { case 0: r.aim += 0.3; say = "Our new wall is open. It leans quite a lot."; case 1: if r.price > 9 { r.price -= 2; if r.friend < 2 { boost("undercut", "\(r.name) cut their prices", 5, 0.96) }; say = "Day passes now £\(Int(r.price)). Yes, really." }; case 2: r.aim += 0.12; say = "Full reset this weekend. Bring your good shoes."; case 3: r.aim -= 0.35; say = "Closed today: there is a puddle where the warm-up area was."; boost("rivalshut", "\(r.name) is closed for repairs", 3, 1.08); default: r.price += 1; say = "We’ve hired three new setters and a man who only does volumes." }
        r.aim = clamp(r.aim, 0.8, 4.7); if !say.isEmpty { r.news = say; post(r.name, say, tone: 0) }; gym.life.rivals[i] = r
    }
    private func awardsNight() {
        guard gym.day % Papers.every == 0, gym.day > 0 else { return }; let helped = Double(gym.life.regulars.filter { ($0.done ?? -99) > gym.day - 28 }.count), l = gym.books.suffix(7).filter { $0.visitors > 0 }, happy: Double = l.isEmpty ? 0.5 : l.reduce(0) { $0 + $1.happy } / Double(l.count)
        let setting: Double = gym.routeQuality * 0.55 + gym.freshness * 0.45, near: Double = 0.3 + min(0.3, Double(gym.classesRun) * 0.02) + helped * 0.09 + (gym.life.rule("community") ? 0.06 : 0), mine: [String: Double] = ["setting": setting, "welcome": happy, "clean": gym.clean * 0.82, "community": near, "gym": 0.14 + gym.rep / 5 * 0.78]; var night = AwardNight(day: gym.day, season: Weather.season(gym.day - 1), results: [], biners: 0, money: 0)
        for a in Papers.awards { var list = [AwardEntry(name: gym.name, score: clamp(mine[a.id]!, 0, 1), you: true)]; for r in gym.life.rivals { let own: Double = r.style == a.id ? 0.09 : 0, luck: Double = a.id == "gym" ? 0.03 : dice.range(-0.05, 0.05), v: Double = 0.14 + r.rep / 5 * 0.72 + own + luck; list.append(AwardEntry(name: r.name, score: clamp(v, 0, 0.97), you: false)) }; list.sort { $0.score > $1.score }; night.results.append(Award(id: a.id, list: list)); if list[0].you { let big = a.id == "gym"; night.biners += big ? 2 : 1; night.money += (big ? 800 : 400) * Double(gym.grade); if big { boost("gymofseason", "Gym of the Season", Papers.every, 1.1) } } }
        if night.money > 0 { earn("Awards", night.money) }; if night.biners > 0 { give(night.biners) }; gym.life.awards.append(night); if gym.life.awards.count > 6 { gym.life.awards.removeFirst() }; gym.life.show = true; let n = night.won; tell(n > 0 ? .goal : .info, Papers.name, n > 0 ? "You won \(n) award\(n > 1 ? "s" : "")!" : "No wins this time. The results show how close you came.")
    }

    // ---------------------------------------------------------------- the roof
    private func springLeak() {
        let b = Gym.bounds; var at: (Double, Double)?; for _ in 0..<160 { let x = Double(dice.int(Int(b.x0) + 1, Int(b.x1) - 2)) + 0.5, z = Double(dice.int(Int(b.z0) + 1, Int(b.z1) - 2)) + 0.5; var ok = true; for i in -2...2 where ok { for j in -2...2 { let px = x + Double(i) * 0.5, pz = z + Double(j) * 0.5; if !nav.open(px, pz) || nav.floor(px, pz) > 0.01 { ok = false; break } } }; if ok { at = (x, z); break } }; guard let at else { return }
        let again = gym.life.patched; gym.life.leak = Leak(x: at.0, z: at.1, since: gym.day); gym.life.patched = false; gym.life.sound = 0; let c = gym.roofCosts
        gym.life.choice = Choice(id: gym.id(), kind: "leak", title: again ? "The patch has given way" : "The roof is leaking", body: again ? "Last time’s repair has met a proper downpour and lost. Water is coming through again." : "The rain has found its way in, and there’s a puddle spreading across the floor.", options: [Option(key: "repair", label: "Get the roofers in", detail: "\(money(c.repair)). Done properly, and good for a long while."), Option(key: "patch", label: "Patch it", detail: "\(money(c.patch)). Stops the drip, but it may not survive the next heavy rain."), Option(key: "bucket", label: "Put a bucket under it", detail: "Free. Floors get dirty, people notice, and the hole gets bigger every wet day.")], until: gym.day + 2, x: at.0, z: at.1)
        tell(.warn, "The roof is leaking", "Water is coming in. Have a look and decide what to do about it.", x: at.0, z: at.1); changed.insert("life")
    }
    public func fixRoof(_ how: String) -> String? {
        guard gym.life.leak != nil else { return "The roof is fine" }; if gym.life.choice?.kind == "leak" { gym.life.choice = nil }; changed.insert("life"); guard how != "bucket" else { gym.life.leak!.bucket = true; return nil }; let c = how == "repair" ? gym.roofCosts.repair : gym.roofCosts.patch
        guard can(c) else { gym.life.leak!.bucket = true; return "You can’t afford that yet, so there’s a bucket under it for now" }; spend("Repairs", c); gym.life.leak = nil; gym.life.patched = how == "patch"; gym.life.sound = gym.day + (how == "repair" ? 60 : 2); tell(.good, how == "repair" ? "The roof is sound again" : "Patched, for now", how == "repair" ? "The roofers have gone and the floor is drying out." : "It’s holding. Keep an eye on the forecast."); return nil
    }

    // ---------------------------------------------------------------- all day, and last thing
    func lifeTick() {
        challengeTick(); let m = Int(gym.minute), w = gym.life.now, wet = w == .rain || w == .storm
        if m % 30 == 0 { gym.floor = min(1, gym.floor + 0.0045 * w.wet) }; if let l = gym.life.leak, wet, m % 15 == 0 { gym.floor = min(1, gym.floor + (l.bucket ? 0.0015 : 0.004)) }
        if wet, gym.life.leak == nil, gym.day >= 5, gym.day >= gym.life.sound, m >= 600, m <= 1080, visitorsNow > 1, gym.life.choice == nil { let odds: Double = (w == .storm ? 0.26 : 0.09) * (gym.life.patched ? 1.8 : 1); if dice.chance(odds / 480) { springLeak() } }
        if gym.life.choiceAt > 0, gym.minute >= gym.life.choiceAt, gym.minute < Sim.shut - 60 { let again = gym.day == 0 && !gym.life.twice; gym.life.twice = true; gym.life.choiceAt = again ? dice.range(870, 1020).rounded() : 0; raiseChoice() }
        playTick()
        if m == Int(Sim.shut) - 80, visitorsNow > 0 { announce("We close in half an hour. One more go means one more go.") } else if gym.minute > nextWords, m < Int(Sim.shut) - 120, visitorsNow > 2, agents.contains(where: { $0.task == "At the counter" }) {
            if nextWords > 0 { let extra: [String] = wet ? ["It is raining outside. You have made an excellent decision."] : w == .heat ? ["It is thirty degrees outside. The chalk is doing its best."] : w == .snow ? ["It is snowing. Please finish your climb before you look out of the window."] : [], full = Double(visitorsNow) > Double(Sim.most) * 0.8 ? ["We are pleasantly full. Please share the mats, and nicely."] : []; let odd = extra + full; announce(!odd.isEmpty && dice.chance(0.4) ? dice.pick(odd) : dice.pick(Papers.speaker.filter { $0 != speaker })) }; nextWords = gym.minute + dice.range(150, 260) }
    }
    /// The first thing that happens on a new day, before anybody arrives.
    func lifeDaily() {
        beginLife(); let was = gym.life.now; if was == .rain || was == .storm, gym.life.leak != nil { gym.life.leak!.worse = min(4, gym.life.leak!.worse + 1); if gym.life.choice?.kind != "leak" { gym.life.leak!.bucket = true } }; if gym.life.rule("packed") { gym.floor = min(1, gym.floor + 0.012) }
        gym.life.weather.removeFirst(); while gym.life.weather.count < 4 { gym.life.weather.append(Weather.roll(gym.day + gym.life.weather.count, after: gym.life.weather.last, &dice)) }; let today = gym.day; gym.life.boosts.removeAll { $0.until <= today }; if let c = gym.life.choice, c.until <= gym.day { if c.kind == "leak" { gym.life.leak?.bucket = true }; gym.life.choice = nil }
        papers(); rivalsDaily(); newRegular(); awardsNight(); offerChallenge(); sponsorsDaily(); planSurprise(); nextWords = 0
        if let d = gym.life.lamb, d <= gym.day { gym.life.lamb = nil; tell(.info, "The lamb has gone back to the farm", "Ash walked it home. There is a small woolly gap in everyone’s day.") }; if let d = gym.life.penguin, d <= gym.day { gym.life.penguin = nil; tell(.info, "The penguin has gone home", "It left the lanyard folded neatly on the desk, and a fish.") }; changed.insert("life")
    }
    /// Which decision turns up today, and when.
    func planChoice() {
        let from = max(gym.minute, Sim.open); gym.life.choiceAt = 0; if gym.day == 0 { gym.life.choiceAt = dice.range(540, 670).rounded() } else if gym.day == 1 { gym.life.choiceAt = dice.range(660, 1080).rounded() } else if dice.chance(gym.day < 4 ? 0.8 : gym.day < 14 ? 0.42 : 0.26) { let a = max(from + 60, 600); if a < 1140 { gym.life.choiceAt = dice.range(a, 1140).rounded() } }
    }
}
