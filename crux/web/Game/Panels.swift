import SwiftUI
import Charts

struct Scroller<C: View>: View { @Environment(Game.self) private var game; @ViewBuilder var content: C; var body: some View { ScrollView { VStack(alignment: .leading, spacing: 10) { content }.padding(.horizontal, 16).padding(.top, 6).padding(.bottom, 24).frame(maxWidth: .infinity, alignment: .leading) }.scrollIndicators(.hidden) } }

// ---------------------------------------------------------------- growing
struct GrowPanel: View { @Environment(Game.self) private var game; var part: Int; @State private var sure = false
    var body: some View { let g = game.gym
        PanelHead(title: ["Headroom and moving on", "Courses", "Improvements"][part])
        Scroller { if part == 0 { building(g) } else if part == 1 { courses(g) } else { better(g) } }
            .confirmationDialog("Take the keys?", isPresented: $sure, titleVisibility: .visible) { Button("Let’s go") { game.moveOn() } } message: { Text("This gym is saved, so you can come back to it from the front page.") }
    }
    private func metres(_ h: Double) -> String { String(format: "%g m", h) }
    @ViewBuilder private func building(_ g: Gym) -> some View {
        VStack(alignment: .leading, spacing: 8) { HStack { Toy("roof", 46); Text("Headroom").font(.uiTitle3); Spacer(); Text(metres(Content.shared.arch.height)).font(.uiHeadline).monospacedDigit() }
            Text("Bouldering fits almost anywhere. Ropes need a tall building, and lead walls need a taller one still.").small()
            if let r = g.nextRoof { Button("Raise it to \(metres(r.to)), \(pounds(r.cost))") { game.raise() }.buttonStyle(Push(fill: Ink.go, ink: Ink.dark, wide: true)).disabled(!game.sim.can(r.cost)).accessibilityIdentifier("raise") } else { Text(Content.site(g.site).roof.isEmpty ? "This building can’t go any higher." : "That’s as high as this one goes.").font(.uiCaption).foregroundStyle(Ink.text3) } }.padding(12).card(Ink.panel2)
        if let n = g.nextSite { VStack(alignment: .leading, spacing: 8) { HStack(spacing: 10) { Toy("key", 46); VStack(alignment: .leading, spacing: 0) { Text("Your next place").font(.uiCaption).foregroundStyle(Ink.text2); Text(n.site.arch.name).font(.uiTitle3) } }; Text(n.site.arch.desc).small()
            Text(n.deposit > 0 ? "Your stars here add \(pounds(n.deposit)) to your starting cash there." : "Earn your first star here and the bank will back you for a bigger place.").font(.uiFootnote.bold()).foregroundStyle(n.deposit > 0 ? Ink.good : Ink.warn)
            Button { sure = true } label: { Label("Take the keys", systemImage: "key.fill") }.buttonStyle(Push(fill: Ink.accent, wide: true)).disabled(n.deposit <= 0).accessibilityIdentifier("moveon") }.padding(12).card(Ink.panel2) }
    }
    @ViewBuilder private func courses(_ g: Gym) -> some View {
        Text("Somebody goes away for a few days and comes back able to do more. You still pay their wages.").small()
        ForEach(Content.shared.courses) { c in let no = game.sim.objection(c), cost = game.sim.courseCost(c)
            VStack(alignment: .leading, spacing: 8) { HStack(spacing: 10) { Toy("cap", 40, dim: no == "Done"); Text(c.name).font(.uiHeadline); Spacer(); if no == "Done" { Toy("tick", 32) } else { Pill(pounds(cost)) } }
                Text(c.desc).small(); Text("Opens up: " + c.list.joined(separator: ", ")).font(.uiCaption).foregroundStyle(Ink.sky)
                if let no { Text(no).font(.uiFootnote.bold()).foregroundStyle(no == "Done" ? Ink.good : Ink.warn) } else { Text("\(game.sim.days(c)) day\(game.sim.days(c) == 1 ? "" : "s") away. Who’s going?").font(.uiFootnote.bold()); Wrap { ForEach(game.sim.candidates(c)) { w in Button(w.name) { if game.sim.send(w.id, on: c) { game.buzz(.success); game.sound.play("join") } else { game.buzz(.error) }; game.beat += 1 }.buttonStyle(.go).disabled(!game.sim.can(cost)) } } } }.padding(12).card(Ink.panel2) }
    }
    private static func toy(_ id: String) -> String { ["r_settools": "build", "r_padding": "wall", "r_holdwash": "clean", "r_safety": "harness", "r_analytics": "rules", "r_membership": "faces", "r_booking": "feed", "r_social": "events", "r_vip": "sofa", "r_marketing": "megaphone", "r_brand": "sponsors", "r_sponsor": "contracts", "r_hr": "team", "r_crm": "wants", "r_finance": "bank", "r_energy": "idea", "r_solar": "sun"][id] ?? "tools" }
    @ViewBuilder private func better(_ g: Gym) -> some View { let l = Content.shared.improvements.filter { Content.useful.contains($0.id) }
        ForEach(l) { m in let no = game.sim.objection(m)
            VStack(alignment: .leading, spacing: 8) { HStack(spacing: 10) { Toy(GrowPanel.toy(m.id), 40); Text(m.name).font(.uiHeadline); Spacer(); if no == "Done" { Toy("tick", 32) } else { Pill(pounds(m.cost)) } }; Text(m.desc).small()
                if let no { if no != "Done" { Text(no).font(.uiFootnote.bold()).foregroundStyle(Ink.warn) } } else { Button("Do it, \(pounds(m.cost))") { if game.sim.improve(m) { game.buzz(.success); game.sound.play("build") } else { game.buzz(.error) }; game.beat += 1 }.buttonStyle(.go).disabled(!game.sim.can(m.cost)) } }.padding(12).card(Ink.panel2) }
    }
}

// ---------------------------------------------------------------- what people want
struct WantsPanel: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym, list = g.wants.filter { $0.value > 0 }.sorted { $0.value > $1.value }.compactMap { w in Want(rawValue: w.key).map { ($0, w.value) } }, top = Double(max(8, list.first?.1 ?? 8))
        PanelHead(title: "What people want", sub: list.isEmpty ? nil : "Heard most first, over the last few days")
        Scroller { if list.isEmpty { Text("Nobody has asked for anything yet. When they can’t find something, a bubble pops up over their head and it’s added here.").small() }
            ForEach(list, id: \.0) { w, n in HStack(spacing: 10) { Toy(Toy.of(w.symbol) ?? "wants", 48); VStack(alignment: .leading, spacing: 4) { HStack { Text(w.title).font(.uiSubheadline.bold()); Spacer(); Text("\(n)").font(.uiSubheadline.bold()).monospacedDigit().foregroundStyle(Ink.text2) }; Meter(value: Double(n) / top, tint: Ink.warn); Text(w.answer).font(.uiCaption).foregroundStyle(Ink.text2) }
                if let f = w.fix { Button("Build") { game.begin(f, wall: false) }.buttonStyle(.push) } else if w == .clean || w == .queue { NavigationLink("Hire", value: Page.hire(w == .clean ? "cleaner" : "reception")).buttonStyle(.push) } else if w == .space || w == .harder || w == .easier { Button("Walls") { BuildPanel.last = "Walls"; game.panel = .build }.buttonStyle(.push) } }.padding(12).card(Ink.panel2) } } }
}

// ---------------------------------------------------------------- goals
struct GoalsPanel: View { @Environment(Game.self) var game
    private func amount(_ c: Check, _ g: Gym) -> String { let p = g.progress(c); return c.kind == "cleanliness" || c.kind == "satisfaction" ? "\(Int(p * 100))%" : c.kind == "stars" ? String(format: "%.1f★", (p * 10).rounded(.down) / 10) : c.kind == "grade" ? (g.met(c) ? "Passed" : "Not yet") : "\(Int(p)) of \(Int(c.target))" }
    private func check(_ c: Check, _ g: Gym, star: Bool) -> some View { let done = star ? g.stars.contains(c.star ?? 0) : g.met(c); return VStack(alignment: .leading, spacing: 5) { HStack { Toy(star ? "star" : "tick", 34, dim: !done); Text(c.label).font(.uiSubheadline.weight(.semibold)); Spacer(); Text(g.tooLow(c) ? "Needs a taller building" : amount(c, g)).font(.uiFootnote.bold()).monospacedDigit().foregroundStyle(done ? Ink.good : Ink.text2) }; if !done, !g.tooLow(c) { Meter(value: g.progress(c) / max(0.01, c.target)) } }.accessibilityElement(children: .combine) }
    var body: some View { let g = game.gym
        PanelHead(title: "Goals")
        Scroller {
            if !g.steps.isEmpty { Heading("First steps"); ForEach(game.sim.stepsNow) { s in HStack(spacing: 10) { Toy("goals", 42); VStack(alignment: .leading, spacing: 1) { Text(s.label).font(.uiSubheadline.bold()); Text(s.tip).font(.uiCaption).foregroundStyle(Ink.text2) }; Spacer(); Pill(pounds(s.pay)) }.padding(12).card(Ink.panel2) } }
            Heading("Five stars"); VStack(spacing: 10) { ForEach(Array(Content.shared.arch.objectives.enumerated()), id: \.offset) { check($0.element, g, star: true) } }.padding(12).card(Ink.panel2)
            if let n = g.nextGrade { Heading("Inspection: \(n.name)"); Text(n.blurb).small(); VStack(spacing: 10) { ForEach(Array(n.checks.enumerated()), id: \.offset) { check($0.element, g, star: false) } }.padding(12).card(Ink.panel2)
                if n.checks.contains(where: { g.tooLow($0) }) { Text("You can’t reach this grade here: the roof is too low for ropes, and it can’t go any higher. It’s one for your next gym. Once you have a star here, open Gym to move on. Each star adds £5,000 to your starting cash there.").font(.uiFootnote.bold()).foregroundStyle(Ink.warn).fixedSize(horizontal: false, vertical: true) } else {
                Button(n.checks.allSatisfy { g.met($0) } ? "Call the inspector, \(pounds(n.fee))" : "Inspection, \(pounds(n.fee))") { if !game.sim.inspect() { game.buzz(.error) }; game.beat += 1 }.buttonStyle(Push(fill: Ink.go, ink: Ink.dark, wide: true)).disabled(!n.checks.allSatisfy { g.met($0) } || !game.sim.can(n.fee)).accessibilityIdentifier("inspect") }
                if !n.opens.isEmpty { Text("Opens up").font(.uiFootnote.bold()); Text(n.opens.joined(separator: ", ")).small() } }
            Signpost(.prizes, "carabiner", "Golden carabiners", "\(g.biners) to spend").accessibilityIdentifier("prizes")
            if let m = g.nextSite, m.deposit > 0 { Button { game.panel = .grow } label: { Label("\(m.site.arch.name) is ready for you", systemImage: "key.fill") }.buttonStyle(Push(wide: true)) }
        } }
}

/// What golden carabiners are for.
extension PrizesPanel {
    @ViewBuilder func prizes(_ g: Gym) -> some View {
        HStack { Heading("Prizes"); Spacer(); ToyLabel("\(g.biners)", "carabiner").font(.uiTitle3).foregroundStyle(Ink.go).accessibilityLabel("You have \(g.biners)") }
        Text("You get one for every star, inspection and comp, and for every third first step. Swap them for something nobody else has.").small()
        ForEach(Content.shared.prizes) { p in let o = Content.object(p.object), no = g.why(p)
            HStack(spacing: 12) { Photo(name: "shop_" + o.id).frame(width: 76, height: 60); VStack(alignment: .leading, spacing: 3) { Text(o.name).font(.uiSubheadline.bold()); Text(o.desc).font(.uiCaption).foregroundStyle(Ink.text2) }; Spacer(minLength: 0)
                if no == "Yours" { Toy("tick", 34).accessibilityLabel("Yours") } else { VStack(spacing: 3) { Button("Swap \(p.cost)") { if game.sim.claim(p) { game.buzz(.success); game.sound.play("star") } else { game.buzz(.error) }; game.beat += 1 }.buttonStyle(.go).disabled(no != nil).accessibilityIdentifier("prize-\(p.id)"); if let no { Text(no).font(.uiCaption2).foregroundStyle(Ink.text3) } } } }.padding(12).card(Ink.panel2) }
    }
}

/// What golden carabiners buy.
struct PrizesPanel: View { @Environment(Game.self) var game; var body: some View { PanelHead(title: "Golden carabiners"); Scroller { prizes(game.gym); perks(game.gym) } } }

// ---------------------------------------------------------------- money
struct MoneyPanel: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym
        PanelHead(title: "Money", sub: g.loan > 0 ? "You owe the bank \(pounds(g.loan))" : nil)
        Scroller {
            VStack(spacing: 0) { Line(label: "Taken today", value: pounds(g.today.takings), tint: Ink.good, toy: "money"); ForEach(g.today.income.sorted { $0.value > $1.value }, id: \.key) { Line(label: "   " + $0.key, value: pounds($0.value)) }; Divider().overlay(Ink.line).padding(.vertical, 6); Line(label: "To pay tonight", value: pounds(game.sim.costs().reduce(0) { $0 + $1.1 }), tint: Ink.warn, toy: "tag"); ForEach(game.sim.costs().filter { $0.1 >= 0.5 }, id: \.0) { Line(label: "   " + $0.0, value: pounds($0.1)) }; Line(label: "   Memberships coming in", value: pounds(Double(g.members) * g.price("member") / 30), tint: Ink.good) }.padding(12).card(Ink.panel2)
            if g.books.count > 1 { Heading("Made each day"); Chart(g.books.suffix(14)) { b in BarMark(x: .value("Day", b.day + 1), y: .value("Made", b.takings - b.costs), width: .fixed(12)).foregroundStyle(b.takings >= b.costs ? Ink.sky : Ink.bad).cornerRadius(3) }.chartYAxis { AxisMarks(values: .automatic(desiredCount: 3)) { v in AxisGridLine().foregroundStyle(Ink.line); AxisValueLabel { if let n = v.as(Double.self) { Text(pounds(n)).foregroundStyle(Ink.text2) } } } }.chartXAxis { AxisMarks(values: .automatic(desiredCount: 5)) { v in AxisValueLabel { if let n = v.as(Int.self) { Text("Day \(n)").foregroundStyle(Ink.text2) } } } }.frame(height: 130).padding(12).card(Ink.panel2) }
            Signpost(.prices, "tag", "Prices")
            Heading("Adverts"); VStack(alignment: .leading) { HStack { Toy("megaphone", 40); Text(g.adverts == 0 ? "None" : "\(pounds(g.adverts)) a day").font(.uiSubheadline.bold()); Spacer(); Text("Brings in new faces").small() }; Slider(value: Binding(get: { game.gym.adverts }, set: { game.sim.gym.adverts = $0; game.beat += 1 }), in: 0...200, step: 10).tint(Ink.accent) }.padding(12).card(Ink.panel2)
            Heading("The bank"); HStack(spacing: 10) { Toy("bank", 48); Text("Borrowing costs a little interest every night.").small() }; HStack { Button("Borrow £5,000") { game.sim.borrow(5000); game.beat += 1; game.tap() }.buttonStyle(.push).disabled(g.loan >= 20000); Button("Repay £5,000") { game.sim.repay(5000); game.beat += 1; game.tap() }.buttonStyle(.push).disabled(g.loan <= 0 || g.money < 500) }
        } }
}

struct PricesPanel: View { @Environment(Game.self) private var game
    private let rows: [(String, String, Double, ClosedRange<Double>)] = [("dayPass", "Day pass", 1, 5...30), ("member", "Membership, a month", 2, 25...110), ("shoeHire", "Shoe hire", 0.5, 0...10), ("harnessHire", "Harness hire", 0.5, 0...10), ("classIntro", "Beginners’ class", 2, 10...60), ("coffee", "Coffee", 0.5, 1...6), ("food", "Food", 0.5, 2...14), ("pizza", "Pizza", 0.5, 4...18)]
    var body: some View { let g = game.gym
        PanelHead(title: "Prices", sub: verdict(g))
        Scroller {
            VStack(spacing: 2) { ForEach(rows.filter { sold($0.0, g) }, id: \.0) { r in HStack(spacing: 4) { Toy(PricesPanel.toy(r.0), 34).padding(.trailing, 5); Text(r.1).font(.uiSubheadline); Spacer(); step("minus", r, -1); Text(g.price(r.0).formatted(.currency(code: "GBP").precision(.fractionLength(r.2 < 1 ? 2 : 0)))).font(.uiSubheadline.bold()).monospacedDigit().frame(minWidth: 54); step("plus", r, 1) } } }.padding(.vertical, 4).padding(.leading, 12).padding(.trailing, 4).card(Ink.panel2)
        } }
    private static func toy(_ k: String) -> String { ["dayPass": "tag", "member": "faces", "shoeHire": "shoe", "harnessHire": "harness", "classIntro": "cap", "coffee": "coffee", "food": "food", "pizza": "pizza"][k] ?? "tag" }
    private func sold(_ k: String, _ g: Gym) -> Bool { switch k { case "harnessHire": g.has("r_ropes") || g.has("r_autobelay"); case "coffee", "food", "pizza": g.grade > 1; default: true } }
    private func step(_ i: String, _ r: (String, String, Double, ClosedRange<Double>), _ s: Double) -> some View { Button { game.sim.gym.prices[r.0] = clamp(game.sim.gym.price(r.0) + s * r.2, r.3.lowerBound, r.3.upperBound); game.beat += 1; game.tick() } label: { Sign(i).font(.uiFootnote.bold()).frame(width: 32, height: 32).background { Chunk(fill: Ink.panel3, r: 11, lip: 2) }.frame(width: 44, height: 44).contentShape(.rect) }.buttonStyle(.plain).accessibilityLabel("\(r.1), \(s < 0 ? "less" : "more")") }
    private func verdict(_ g: Gym) -> String { let d = g.price("dayPass") / (14 * (0.85 + g.rep * 0.08)); return d > 1.25 ? "Your day pass is dear for a gym like this, and it’s keeping people away." : d < 0.8 ? "Your day pass is a bargain. You could ask for more." : "Your day pass is about right for a gym like this." }
}

struct NewsPanel: View { @Environment(Game.self) private var game
    var body: some View { PanelHead(title: "News"); Scroller { ForEach(game.gym.notes.reversed()) { n in HStack(alignment: .top, spacing: 10) { Toy(Feed.toy(n.kind), 36); VStack(alignment: .leading, spacing: 2) { Text(n.title).font(.uiSubheadline.bold()); Text(n.body).small(); Text("Day \(n.day + 1), \(clock(n.minute))").font(.uiCaption2).foregroundStyle(Ink.text3) }; Spacer(minLength: 0) }.padding(12).card(Ink.panel2) } } } }

// ---------------------------------------------------------------- whatever you tapped
struct Inspector: View { @Environment(Game.self) private var game; var pick: Pick
    var body: some View { let g = game.gym; switch pick {
        case let .person(i): if let a = game.sim.agent(i) { person(a) }
        case let .object(i): if let o = g.objects.first(where: { $0.id == i }) { object(o) }
        case let .wall(i): if let w = g.walls.first(where: { $0.id == i }) { WallCard(wall: w) } } }
    private func who(_ a: Agent, _ p: Person?, _ w: Worker?) -> String? { if let w { return Content.role(w.role).name }; guard let p else { return a.part == "suit" ? "Shoe specialist" : a.part == "recovery" ? Sim.recovery : a.part == "star" ? "Tonight’s guest" : a.part == "band" ? game.sim.show?.act?.name ?? "With the band" : a.part == "film" ? "With the film crew" : a.part != nil ? "\(Sim.campaign)" : nil }; if p.friend { return "A regular, and a friend" }; if p.pass == .member { return "Member, \(p.visits) visits" }; if a.night, p.pass != .member { return "Here for the event" }; if a.lesson { return "Here for the beginners’ class" }; return p.visits > 0 ? "Been here \(p.visits) time\(p.visits == 1 ? "" : "s") before" : "First visit" }
    @ViewBuilder private func person(_ a: Agent) -> some View { let p = game.sim.person(a.person), w = game.sim.gym.team.first { $0.id == a.worker }
        PanelHead(title: a.name, sub: who(a, p, w))
        Scroller { HStack(spacing: 14) { Face(look: a.look, size: 64); VStack(alignment: .leading, spacing: 5) { Text(a.task).font(.uiSubheadline.bold()); if let p { Text("Climbs around \(Grade.label(p.ability)) · \(a.sends) finished today").small(); Meter(value: a.happy, tint: Ink.mood(a.happy)) } else if let w { Text("\(TeamPanel.skill(w.skill)) · \(TeamPanel.mood(w.mood))").small(); Meter(value: 1 - w.tired, tint: Ink.sky).accessibilityLabel("Energy") } } }
            if let w { TraitList(traits: w.traits, long: true); if let f = game.gym.asks(w) { Text(f.text + ".").font(.uiFootnote.bold()).foregroundStyle(Ink.warn) } }
            HStack { Button { game.follow.toggle(); let id = a.id, world = game.world; if game.follow { world.orbit.follow = { world.place(of: id) }; world.orbit.radius = min(world.orbit.radius, 9) } else { world.orbit.follow = nil }; game.tap() } label: { Label(game.follow ? "Stop following" : "Follow", systemImage: "eye.fill") }.buttonStyle(Push(fill: game.follow ? Ink.accent : Ink.panel3)); if w != nil { NavigationLink("Pay, hours and training", value: Page.worker(a.worker ?? 0)).buttonStyle(.push) } }
            if let c = a.climb { Text("On \(c.route.name), \(c.route.label)").font(.uiSubheadline.bold()); Meter(value: Double(c.step) / Double(max(1, c.route.moves.count)), tint: Ink.sky) }
            if let p, let r = game.sim.regular(p.id) { VStack(alignment: .leading, spacing: 5) { Text(r.line).small(); RegularMeter(r: r) }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2) }
            if let b = a.bubble { Label("\(b.title). \(b.answer)", systemImage: b.symbol).font(.uiFootnote).foregroundStyle(Ink.warn) }; ForEach(Array(a.thoughts.suffix(3).reversed().enumerated()), id: \.offset) { Text("“\($0.element)”").small() } } }
    @ViewBuilder private func object(_ o: PlacedObject) -> some View { let g = game.sim.gym, day = o.bought == g.day
        PanelHead(title: o.def.name, sub: o.broken ? "Out of order" : o.condition < 0.6 ? "Getting worn" : "In good shape")
        Scroller { HStack(spacing: 12) { Photo(name: "shop_\(o.type)").frame(width: 110, height: 80); Text(o.def.desc).small() }; if !o.def.spots.isEmpty { Meter(value: o.condition, tint: Ink.mood(o.condition)) }
            Wrap { if o.broken || o.condition < 0.8 { Button("Fix, \(pounds(o.def.cost * 0.12))") { _ = game.sim.repair(o.id); game.beat += 1; game.sound.play("build") }.buttonStyle(.go) }; Button("Move, free") { game.shift(o.id) }.buttonStyle(.push).accessibilityIdentifier("move"); Button("Sell, \(pounds(g.refund(o.id)))") { game.sim.sell(o.id); game.pick = nil; game.sound.play("till") }.buttonStyle(.risky) }
            if day { Text("Sell it today and you’ll get all of your money back.").font(.uiCaption).foregroundStyle(Ink.text3) } } }
}
/// How steep an adjustable board is, if you'd rather decide than leave it to them.
struct AnglePicker: View { @Environment(Game.self) private var game; var wall: PlacedWall, lo: Int, hi: Int
    private func choose(_ d: Double?) { game.sim.hold(wall.id, at: d); game.beat += 1; game.tick() }
    @ViewBuilder private func pick(_ name: String, _ d: Double?) -> some View { if wall.locked == d { Button(name) { choose(d) }.buttonStyle(.go) } else { Button(name) { choose(d) }.buttonStyle(.push) } }
    var body: some View { VStack(alignment: .leading, spacing: 8) { Heading("How steep"); Wrap { pick("They choose", nil); ForEach(Array(stride(from: lo, through: hi, by: 5)), id: \.self) { n in pick("\(n)°", Double(n)) } } } }
}
struct WallCard: View { @Environment(Game.self) private var game; var wall: PlacedWall; @State private var trouble: String?
    private func state(_ g: Gym, _ waiting: Bool, _ age: Int) -> String { if let d = wall.closed { return "Shut until \(weekdays[max(0, d) % 7])" }; if waiting { return g.team.contains { $0.role == "setter" } ? "On the setter’s list" : "Waiting for a setter" }; if wall.bare == true { return "Every hold has gone" }; if wall.damaged { return "Some holds are missing" }; if wall.routes.isEmpty { return "No holds yet" }; if wall.def.tilts != nil { return "Leaning \(Int(wall.angle.rounded()))°" }; if wall.def.wild { return wall.def.ice ? "Froze over last night" : "Solid rock, more or less" }; if wall.def.fixed { return "Ready to climb" }; return age < 1 ? "Set today" : "Set \(age) day\(age == 1 ? "" : "s") ago" }
    var body: some View { let g = game.sim.gym, waiting = g.jobs.contains(wall.id), fee = game.sim.moveFee(wall.id), age = g.day - wall.age
        PanelHead(title: wall.def.name, sub: "\(wall.width) m wide · \(state(g, waiting, age))")
        Scroller { if let t = trouble { Text(t).font(.uiFootnote.bold()).foregroundStyle(Ink.warn) }
            Wrap { if wall.routes.isEmpty || wall.damaged || !wall.def.fixed && !wall.def.wild { Button(wall.routes.isEmpty ? "Set routes" : "Reset, \(pounds(game.sim.setCost(wall)))") { trouble = game.sim.reset(wall.id); game.beat += 1; if trouble == nil { game.buzz(.success) } }.buttonStyle(.go).disabled(waiting).accessibilityIdentifier("reset") }; Button(fee > 0 ? "Move, \(pounds(fee))" : "Move, free") { game.shift(wall.id) }.buttonStyle(.push); Button("Sell, \(pounds(g.refund(wall.id)))") { game.sim.sell(wall.id); game.pick = nil; game.sound.play("till") }.buttonStyle(.risky) }
            Swatches(now: wall.color) { game.sim.paint(wall.id, $0); game.beat += 1; game.tick() }
            if let t = wall.def.tilts { AnglePicker(wall: wall, lo: Int(t[0]), hi: Int(t[1])) }
            if wall.damaged { Text("Nobody can climb a route with holds missing. Reset the wall to put that right.").font(.uiFootnote).foregroundStyle(Ink.warn) }
            if wall.def.fixed { if let r = wall.routes.first { Heading("Now showing"); Text("\(r.name), \(r.label)").font(.uiSubheadline.bold()); Text("\(r.sends) of \(r.tries) tries have reached the top. The holds never change here, so it needs no setting: climbers make up problems of their own.").small() } }
            else if !wall.routes.isEmpty { Heading("Routes"); ForEach(wall.routes.sorted { $0.grade < $1.grade }) { r in HStack(spacing: 10) { Circle().fill(Color(hex: Content.shared.holdColors[r.color % Content.shared.holdColors.count].value)).frame(width: 18, height: 18); Text(r.label).font(.uiSubheadline.bold()).frame(width: 38, alignment: .leading); Text(r.name).font(.uiSubheadline).lineLimit(1); Spacer(); Text(r.tries == 0 ? "New" : "\(r.sends) of \(r.tries)").font(.uiCaption).monospacedDigit().foregroundStyle(Ink.text2) }.frame(minHeight: 28).accessibilityElement(children: .combine) }; Text(wall.def.ice ? "The ice melts back and freezes over again every night, so it needs no setting. It does like its electricity." : wall.def.wild ? "The cracks never change, so it needs no setting." : "Colour, grade, name, and how many tries reached the top.").font(.uiCaption).foregroundStyle(Ink.text3) } } }
}
