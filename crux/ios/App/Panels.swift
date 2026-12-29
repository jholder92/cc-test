import SwiftUI
import Charts

struct PanelView: View { var panel: Panel
    var body: some View { switch panel { case .build: BuildPanel(); case .team: TeamPanel(); case .grow: GrowPanel(); case .wants: WantsPanel(); case .goals: GoalsPanel(); case .money: MoneyPanel(); case .nights: NightsPanel(); case .news: NewsPanel(); case .town: TownPanel(); case .settings: MorePanel() } } }

struct Scroller<C: View>: View { @Environment(Game.self) private var game; @ViewBuilder var content: C; var body: some View { ScrollView { VStack(alignment: .leading, spacing: 10) { content }.padding(.horizontal, 14).padding(.top, 4).padding(.bottom, 18).frame(maxWidth: .infinity, alignment: .leading).onGeometryChange(for: Double.self) { Double($0.size.height) } action: { if game.panel == nil, abs($0 - game.tall) > 1 { game.tall = $0 } } }.scrollIndicators(.hidden) } }

// ---------------------------------------------------------------- building
struct BuildPanel: View { @Environment(Game.self) private var game; @State private var kind = BuildPanel.last; static var last = "Walls"
    static let kinds: [(String, String)] = [("Walls", "Walls"), ("Ropes", "Ropes"), ("Comforts", "Comforts"), ("Desk", "Desk"), ("Training", "Training"), ("Food", "Food"), ("Shop", "Shop"), ("Staff", "Staff"), ("Decor", "Decor")]
    static func shelf(_ cat: String) -> String { switch cat { case "Reception", "Changing": "Desk"; case "Hygiene", "Seating": "Comforts"; case "Café": "Food"; case "Retail": "Shop"; case "Safety": "Staff"; case "Extras", "Spa", "Kids": cat == "Extras" ? "Training" : "Comforts"; case "Events": "Comforts"; case "Rewards": "Decor"; default: cat } }
    private func on(_ o: ObjectDef) -> Bool { if o.id == "rope_store" { return kind == "Ropes" }; return BuildPanel.shelf(o.cat) == kind || (kind == "Food" && o.id == "vending") || (kind == "Comforts" && o.id == "bench") }
    private func high(_ w: WallDef) -> Bool { w.roped || w.discipline == "speed" }
    var body: some View { let g = game.gym
        PanelHead(title: "Build", sub: g.unlimited ? nil : "\(pounds(g.money)) to spend"); Chips(items: BuildPanel.kinds, pick: $kind).padding(.horizontal, 14).padding(.bottom, 8).onChange(of: kind) { BuildPanel.last = kind; game.tick() }
        Scroller { LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 10)], spacing: 10) {
            if kind == "Walls" || kind == "Ropes" { ForEach(Content.shared.walls.filter { $0.discipline != "training" && high($0) == (kind == "Ropes") }) { w in tile(w.id, w.name, w.costPerM, true, w.desc, g.steps(to: w.id, wall: true)) } }
            if kind == "Training" { ForEach(Content.shared.walls.filter { $0.discipline == "training" }) { w in tile(w.id, w.name, w.costPerM, true, w.desc, g.steps(to: w.id, wall: true)) } }
            if kind != "Walls" { ForEach(Content.shared.objects.filter(on)) { o in tile(o.id, o.name, o.cost, false, o.desc, g.steps(to: o.id, wall: false)) } } } }
    }
    private func tile(_ id: String, _ name: String, _ cost: Double, _ wall: Bool, _ desc: String, _ steps: [String]) -> some View {
        BuildTile(id: id, name: name, price: wall ? "\(pounds(cost)) a metre" : pounds(cost), wall: wall, desc: desc, lock: steps.first, rich: game.sim.can(wall ? cost * 4 : cost)) }
}
/// One thing on the shelf. It knows only what it shows, so it's drawn again only when that changes and not every time the clock moves.
struct BuildTile: View { @Environment(Game.self) private var game; var id: String, name: String, price: String, wall: Bool, desc: String, lock: String?, rich: Bool
    var body: some View { let open = lock == nil
        Button { game.begin(id, wall: wall) } label: {
            VStack(alignment: .leading, spacing: 4) {
                Photo(name: (wall ? "wall_" : "shop_") + id).frame(maxWidth: .infinity).frame(height: 84).saturation(open ? 1 : 0).opacity(open ? 1 : 0.45)
                Text(name).font(.subheadline.bold()).lineLimit(1).minimumScaleFactor(0.8)
                Text(desc).font(.caption).foregroundStyle(Ink.text2).lineLimit(3).multilineTextAlignment(.leading).frame(maxWidth: .infinity, minHeight: 46, alignment: .topLeading)
                if open { Text(price).font(.subheadline.bold()).monospacedDigit().foregroundStyle(rich ? Ink.good : Ink.warn) } else { Label(lock ?? "", systemImage: "lock.fill").font(.caption.bold()).foregroundStyle(Ink.text2).lineLimit(3).multilineTextAlignment(.leading) }
            }.padding(10).card(Ink.panel2)
        }.buttonStyle(.plain).disabled(!open).accessibilityIdentifier("build-\(id)")
    }
}

// ---------------------------------------------------------------- the team
struct TeamPanel: View { @Environment(Game.self) private var game; @State private var tab = 0; @State private var leaving: Worker?
    var body: some View { let g = game.gym
        PanelHead(title: "Team", sub: "\(pounds(g.team.reduce(0) { $0 + $1.wage })) a day in wages"); Chips(items: [(0, "Working (\(g.team.count))"), (1, "Hire"), (2, "Classes and setting")], pick: $tab).padding(.horizontal, 14).padding(.bottom, 8)
        Scroller {
            if tab == 0 { ForEach(g.team) { w in worker(w) }; if g.team.isEmpty { Text("Nobody works here yet. Hire tab, top of the screen.").small() } }
            else if tab == 1 { ForEach(g.roles) { r in let have = g.team.filter { $0.role == r.id }.count; HStack(alignment: .firstTextBaseline) { Heading(r.name); Spacer(); Text(have == 0 ? "None yet" : "You have \(have)").small() }; Text(r.desc).small(); ForEach(g.applicants.filter { $0.role == r.id }) { w in applicant(w) }; if !g.applicants.contains(where: { $0.role == r.id }) { Text("New people apply every couple of days.").font(.footnote).foregroundStyle(Ink.text3) } } }
            else { classes(g) } }
        .confirmationDialog("Let \(leaving?.name ?? "") go?", isPresented: Binding(get: { leaving != nil }, set: { if !$0 { leaving = nil } }), titleVisibility: .visible) { Button("Let them go", role: .destructive) { if let w = leaving { game.sim.fire(w.id); game.beat += 1 }; leaving = nil } }
    }
    static func skill(_ s: Double) -> String { s < 0.3 ? "Learning the ropes" : s < 0.5 ? "Capable" : s < 0.7 ? "Good at it" : s < 0.88 ? "Excellent" : "One of the best" }
    static func mood(_ s: Double) -> String { s < 0.3 ? "Thinking of leaving" : s < 0.5 ? "A bit fed up" : s < 0.75 ? "Settled" : "Loves it here" }
    private func worker(_ w: Worker) -> some View { VStack(alignment: .leading, spacing: 8) {
        Button { if let a = game.sim.agents.first(where: { $0.worker == w.id }) { game.panel = nil; game.pick = .person(a.id); game.world.orbit.x = a.x; game.world.orbit.z = a.z; game.world.orbit.radius = min(14, game.world.orbit.radius); game.tap() } } label: { HStack(spacing: 12) { Face(look: "\(w.role)/\(w.look)"); VStack(alignment: .leading, spacing: 1) { Text(w.name).font(.headline); Text("\(Content.role(w.role).name) · \(pounds(w.wage)) a day").small(); Text(game.sim.agents.first { $0.worker == w.id }?.task ?? "Off home").font(.caption).foregroundStyle(Ink.sky) }; Spacer(minLength: 0) }.contentShape(.rect) }.buttonStyle(.plain)
        bars(w); Wrap { Button("Raise 10%") { game.sim.raise(w.id); game.beat += 1; game.tap() }.buttonStyle(.push); Button("Train, £300") { _ = game.sim.train(w.id); game.beat += 1; game.tap() }.buttonStyle(.push).disabled(w.skill >= 0.95 || !game.sim.can(300)); Button("Let go") { leaving = w }.buttonStyle(.risky) } }.padding(12).card(Ink.panel2) }
    @ViewBuilder private func bars(_ w: Worker) -> some View { HStack(spacing: 14) { VStack(alignment: .leading, spacing: 3) { Text(TeamPanel.skill(w.skill)).font(.caption).foregroundStyle(Ink.text2); Meter(value: w.skill) }; VStack(alignment: .leading, spacing: 3) { Text(TeamPanel.mood(w.mood)).font(.caption).foregroundStyle(Ink.text2); Meter(value: w.mood, tint: Ink.mood(w.mood)) } } }
    private func applicant(_ w: Worker) -> some View { HStack(spacing: 12) { Face(look: "\(w.role)/\(w.look)", size: 48); VStack(alignment: .leading, spacing: 3) { Text(w.name).font(.subheadline.bold()); Text("\(TeamPanel.skill(w.skill)) · \(pounds(w.wage)) a day").font(.caption).foregroundStyle(Ink.text2); Meter(value: w.skill) }; Button("Hire") { game.sim.hire(w); game.beat += 1; game.sound.play("join"); game.buzz(.success) }.buttonStyle(.go).disabled(!game.sim.can(w.wage)).accessibilityIdentifier("hire-\(w.role)") }.padding(10).card(Ink.panel2) }
    @ViewBuilder private func classes(_ g: Gym) -> some View { let teacher = g.team.contains { $0.role == "instructor" }, setter = g.team.contains { $0.role == "setter" }
        VStack(alignment: .leading, spacing: 6) { Toggle("Beginners’ class, six o’clock", isOn: Binding(get: { game.gym.classes }, set: { game.sim.gym.classes = $0; game.beat += 1 })).font(.headline).tint(Ink.good).disabled(!teacher); Text(teacher ? "Every evening but Sunday. Newcomers pay \(pounds(g.price("classIntro"))) and often come back." : "Hire an instructor first.").small() }.padding(12).card(Ink.panel2)
        if g.has("r_wellness") { let studio = !g.providing("yoga").isEmpty; VStack(alignment: .leading, spacing: 6) { Toggle("Yoga for climbers, ten o’clock", isOn: Binding(get: { game.gym.yoga }, set: { game.sim.gym.yoga = $0; game.beat += 1 })).font(.headline).tint(Ink.good).disabled(!teacher || !studio); Text(!studio ? "Build a yoga studio first. It’s under Training." : teacher ? "Every morning. An hour on the mats for \(pounds(g.price("classIntro"))) each, and then they climb." : "Hire an instructor first.").small() }.padding(12).card(Ink.panel2) }
        VStack(alignment: .leading, spacing: 6) { Toggle("Keep the routes fresh", isOn: Binding(get: { game.gym.autoSet }, set: { game.sim.gym.autoSet = $0; game.beat += 1 })).font(.headline).tint(Ink.good).disabled(!setter); Text(setter ? "Each morning your setter picks the oldest wall, if it’s been up for more than twelve days." : "Hire a setter first.").small() }.padding(12).card(Ink.panel2) }
}

// ---------------------------------------------------------------- growing
struct GrowPanel: View { @Environment(Game.self) private var game; @State private var tab = 0; @State private var sure = false
    var body: some View { let g = game.gym
        PanelHead(title: "Grow", sub: Content.shared.arch.name); Chips(items: [(0, "Building"), (1, "Courses"), (2, "Improvements")], pick: $tab).padding(.horizontal, 14).padding(.bottom, 8)
        Scroller { if tab == 0 { building(g) } else if tab == 1 { courses(g) } else { better(g) } }
            .confirmationDialog("Take the keys?", isPresented: $sure, titleVisibility: .visible) { Button("Let’s go") { game.moveOn() } } message: { Text("This gym is saved, so you can come back to it from the front page.") }
    }
    private func metres(_ h: Double) -> String { String(format: "%g m", h) }
    @ViewBuilder private func building(_ g: Gym) -> some View {
        VStack(alignment: .leading, spacing: 8) { HStack { Text("Headroom").font(.headline); Spacer(); Text(metres(Content.shared.arch.height)).font(.headline).monospacedDigit() }
            Text("Bouldering fits almost anywhere. Ropes need a tall building, and lead walls need a taller one still.").small()
            if let r = g.nextRoof { Button("Raise it to \(metres(r.to)), \(pounds(r.cost))") { game.raise() }.buttonStyle(Push(fill: Ink.good, ink: Ink.deep, wide: true)).disabled(!game.sim.can(r.cost)).accessibilityIdentifier("raise") } else { Text(Content.site(g.site).roof.isEmpty ? "This building can’t go any higher." : "That’s as high as this one goes.").font(.caption).foregroundStyle(Ink.text3) } }.padding(12).card(Ink.panel2)
        if let n = g.nextSite { VStack(alignment: .leading, spacing: 8) { Text("Your next place").font(.caption).foregroundStyle(Ink.text2); Text(n.site.arch.name).font(.headline); Text(n.site.arch.desc).small()
            Text(n.deposit > 0 ? "Your stars here add \(pounds(n.deposit)) to your starting cash there." : "Earn your first star here and the bank will back you for a bigger place.").font(.footnote.bold()).foregroundStyle(n.deposit > 0 ? Ink.good : Ink.warn)
            Button { sure = true } label: { Label("Take the keys", systemImage: "key.fill") }.buttonStyle(Push(fill: Ink.accent, wide: true)).disabled(n.deposit <= 0).accessibilityIdentifier("moveon") }.padding(12).card(Ink.panel2) }
    }
    @ViewBuilder private func courses(_ g: Gym) -> some View {
        Text("Somebody goes away for a few days and comes back able to do more. You still pay their wages.").small()
        ForEach(Content.shared.courses) { c in let no = game.sim.objection(c), cost = game.sim.courseCost(c)
            VStack(alignment: .leading, spacing: 8) { HStack(alignment: .firstTextBaseline) { Text(c.name).font(.headline); Spacer(); if no == "Done" { Image(systemName: "checkmark.seal.fill").foregroundStyle(Ink.good) } else { Text(pounds(cost)).font(.headline).monospacedDigit() } }
                Text(c.desc).small(); Text("Opens up: " + c.list.joined(separator: ", ")).font(.caption).foregroundStyle(Ink.sky)
                if let no { Text(no).font(.footnote.bold()).foregroundStyle(no == "Done" ? Ink.good : Ink.warn) } else { Text("\(game.sim.days(c)) day\(game.sim.days(c) == 1 ? "" : "s") away. Who’s going?").font(.footnote.bold()); Wrap { ForEach(game.sim.candidates(c)) { w in Button(w.name) { if game.sim.send(w.id, on: c) { game.buzz(.success); game.sound.play("join") } else { game.buzz(.error) }; game.beat += 1 }.buttonStyle(.go).disabled(!game.sim.can(cost)) } } } }.padding(12).card(Ink.panel2) }
    }
    @ViewBuilder private func better(_ g: Gym) -> some View { let l = Content.shared.improvements.filter { Content.useful.contains($0.id) }
        ForEach(l) { m in let no = game.sim.objection(m)
            VStack(alignment: .leading, spacing: 8) { HStack(alignment: .firstTextBaseline) { Text(m.name).font(.headline); Spacer(); if no == "Done" { Image(systemName: "checkmark.seal.fill").foregroundStyle(Ink.good) } else { Text(pounds(m.cost)).font(.headline).monospacedDigit() } }; Text(m.desc).small()
                if let no { if no != "Done" { Text(no).font(.footnote.bold()).foregroundStyle(Ink.warn) } } else { Button("Do it, \(pounds(m.cost))") { if game.sim.improve(m) { game.buzz(.success); game.sound.play("build") } else { game.buzz(.error) }; game.beat += 1 }.buttonStyle(.go).disabled(!game.sim.can(m.cost)) } }.padding(12).card(Ink.panel2) }
    }
}

// ---------------------------------------------------------------- what people want
struct WantsPanel: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym, list = g.wants.filter { $0.value > 0 }.sorted { $0.value > $1.value }.compactMap { w in Want(rawValue: w.key).map { ($0, w.value) } }, top = Double(max(8, list.first?.1 ?? 8))
        PanelHead(title: "What people want", sub: list.isEmpty ? nil : "Heard most first, over the last few days")
        Scroller { if list.isEmpty { Text("Nobody has asked for anything yet. When they can’t find something, a bubble pops up over their head and it’s added here.").small() }
            ForEach(list, id: \.0) { w, n in HStack(spacing: 12) { Image(systemName: w.symbol).font(.title3).foregroundStyle(Ink.warn).frame(width: 34); VStack(alignment: .leading, spacing: 4) { HStack { Text(w.title).font(.subheadline.bold()); Spacer(); Text("\(n)").font(.subheadline.bold()).monospacedDigit().foregroundStyle(Ink.text2) }; Meter(value: Double(n) / top, tint: Ink.warn); Text(w.answer).font(.caption).foregroundStyle(Ink.text2) }
                if let f = w.fix { Button("Build") { game.begin(f, wall: false) }.buttonStyle(.push) } else if w == .clean || w == .queue { Button("Hire") { game.panel = .team }.buttonStyle(.push) } else if w == .space || w == .harder || w == .easier { Button("Walls") { BuildPanel.last = "Walls"; game.panel = .build }.buttonStyle(.push) } }.padding(12).card(Ink.panel2) } } }
}

// ---------------------------------------------------------------- goals
struct GoalsPanel: View { @Environment(Game.self) private var game
    private func amount(_ c: Check, _ g: Gym) -> String { let p = g.progress(c); return c.kind == "cleanliness" ? "\(Int(p * 100))%" : c.kind == "grade" ? (g.met(c) ? "Passed" : "Not yet") : "\(Int(p)) of \(Int(c.target))" }
    private func check(_ c: Check, _ g: Gym, star: Bool) -> some View { let done = star ? g.stars.contains(c.star ?? 0) : g.met(c); return VStack(alignment: .leading, spacing: 5) { HStack { Image(systemName: star ? (done ? "star.fill" : "star") : done ? "checkmark.circle.fill" : "circle").foregroundStyle(done ? (star ? Ink.warn : Ink.good) : Ink.text3); Text(c.label).font(.subheadline.weight(.semibold)); Spacer(); Text(amount(c, g)).font(.footnote.bold()).monospacedDigit().foregroundStyle(done ? Ink.good : Ink.text2) }; if !done { Meter(value: g.progress(c) / max(0.01, c.target)) } }.accessibilityElement(children: .combine) }
    var body: some View { let g = game.gym
        PanelHead(title: "Goals", sub: Content.shared.arch.name)
        Scroller {
            if !g.steps.isEmpty { Heading("First steps"); ForEach(game.sim.stepsNow) { s in HStack(spacing: 10) { Image(systemName: "flag.fill").foregroundStyle(Ink.warn); VStack(alignment: .leading, spacing: 1) { Text(s.label).font(.subheadline.bold()); Text(s.tip).font(.caption).foregroundStyle(Ink.text2) }; Spacer(); Text(pounds(s.pay)).font(.subheadline.bold()).foregroundStyle(Ink.good) }.padding(12).card(Ink.panel2) } }
            Heading("Five stars"); VStack(spacing: 10) { ForEach(Array(Content.shared.arch.objectives.enumerated()), id: \.offset) { check($0.element, g, star: true) } }.padding(12).card(Ink.panel2)
            if let n = g.nextGrade { Heading("Inspection: \(n.name)"); Text(n.blurb).small(); VStack(spacing: 10) { ForEach(Array(n.checks.enumerated()), id: \.offset) { check($0.element, g, star: false) } }.padding(12).card(Ink.panel2)
                Button(n.checks.allSatisfy { g.met($0) } ? "Call the inspector, \(pounds(n.fee))" : "Inspection, \(pounds(n.fee))") { if !game.sim.inspect() { game.buzz(.error) }; game.beat += 1 }.buttonStyle(Push(fill: Ink.good, ink: Ink.deep, wide: true)).disabled(!n.checks.allSatisfy { g.met($0) } || !game.sim.can(n.fee)).accessibilityIdentifier("inspect")
                if !n.opens.isEmpty { Text("Opens up").font(.footnote.bold()); Text(n.opens.joined(separator: ", ")).small() } }
            prizes(g); perks(g)
            if let m = g.nextSite, m.deposit > 0 { Button { game.panel = .grow } label: { Label("\(m.site.arch.name) is ready for you", systemImage: "key.fill") }.buttonStyle(Push(wide: true)) }
        } }
}

/// What golden carabiners are for.
extension GoalsPanel {
    @ViewBuilder func prizes(_ g: Gym) -> some View {
        HStack(alignment: .firstTextBaseline) { Heading("Golden carabiners"); Spacer(); Label("\(g.biners)", systemImage: "link").font(.headline).monospacedDigit().foregroundStyle(Ink.warn).accessibilityLabel("You have \(g.biners)") }
        Text("You get one for every star, inspection and comp, and for every third first step. Swap them for something nobody else has.").small()
        ForEach(Content.shared.prizes) { p in let o = Content.object(p.object), no = g.why(p)
            HStack(spacing: 12) { Photo(name: "shop_" + o.id).frame(width: 76, height: 60); VStack(alignment: .leading, spacing: 3) { Text(o.name).font(.subheadline.bold()); Text(o.desc).font(.caption).foregroundStyle(Ink.text2) }; Spacer(minLength: 0)
                if no == "Yours" { Image(systemName: "checkmark.seal.fill").foregroundStyle(Ink.good).accessibilityLabel("Yours") } else { VStack(spacing: 3) { Button("Swap \(p.cost)") { if game.sim.claim(p) { game.buzz(.success); game.sound.play("star") } else { game.buzz(.error) }; game.beat += 1 }.buttonStyle(.go).disabled(no != nil).accessibilityIdentifier("prize-\(p.id)"); if let no { Text(no).font(.caption2).foregroundStyle(Ink.text3) } } } }.padding(12).card(Ink.panel2) }
    }
}

// ---------------------------------------------------------------- money
struct MoneyPanel: View { @Environment(Game.self) private var game
    private let rows: [(String, String, Double, ClosedRange<Double>)] = [("dayPass", "Day pass", 1, 5...30), ("member", "Membership, a month", 2, 25...110), ("shoeHire", "Shoe hire", 0.5, 0...10), ("harnessHire", "Harness hire", 0.5, 0...10), ("classIntro", "Beginners’ class", 2, 10...60), ("coffee", "Coffee", 0.5, 1...6), ("food", "Food", 0.5, 2...14), ("pizza", "Pizza", 0.5, 4...18)]
    var body: some View { let g = game.gym
        PanelHead(title: "Money", sub: g.loan > 0 ? "You owe the bank \(pounds(g.loan))" : nil)
        Scroller {
            VStack(spacing: 0) { Line(label: "Taken today", value: pounds(g.today.takings), tint: Ink.good); ForEach(g.today.income.sorted { $0.value > $1.value }, id: \.key) { Line(label: "   " + $0.key, value: pounds($0.value)) }; Divider().overlay(Ink.line).padding(.vertical, 6); Line(label: "To pay tonight", value: pounds(game.sim.costs().reduce(0) { $0 + $1.1 }), tint: Ink.warn); ForEach(game.sim.costs().filter { $0.1 >= 0.5 }, id: \.0) { Line(label: "   " + $0.0, value: pounds($0.1)) }; Line(label: "   Memberships coming in", value: pounds(Double(g.members) * g.price("member") / 30), tint: Ink.good) }.padding(12).card(Ink.panel2)
            if g.books.count > 1 { Heading("Made each day"); Chart(g.books.suffix(14)) { b in BarMark(x: .value("Day", b.day + 1), y: .value("Made", b.takings - b.costs), width: .fixed(12)).foregroundStyle(b.takings >= b.costs ? Ink.accent : Ink.bad).cornerRadius(3) }.chartYAxis { AxisMarks(values: .automatic(desiredCount: 3)) { v in AxisGridLine().foregroundStyle(Ink.line); AxisValueLabel { if let n = v.as(Double.self) { Text(pounds(n)).foregroundStyle(Ink.text2) } } } }.chartXAxis { AxisMarks(values: .automatic(desiredCount: 5)) { v in AxisValueLabel { if let n = v.as(Int.self) { Text("Day \(n)").foregroundStyle(Ink.text2) } } } }.frame(height: 130).padding(12).card(Ink.panel2) }
            Heading("Prices"); Text(verdict(g)).small()
            VStack(spacing: 2) { ForEach(rows.filter { sold($0.0, g) }, id: \.0) { r in HStack(spacing: 4) { Text(r.1).font(.subheadline); Spacer(); step("minus", r, -1); Text(g.price(r.0).formatted(.currency(code: "GBP").precision(.fractionLength(r.2 < 1 ? 2 : 0)))).font(.subheadline.bold()).monospacedDigit().frame(minWidth: 54); step("plus", r, 1) } } }.padding(.vertical, 4).padding(.leading, 12).padding(.trailing, 4).card(Ink.panel2)
            Heading("Adverts"); VStack(alignment: .leading) { HStack { Text(g.adverts == 0 ? "None" : "\(pounds(g.adverts)) a day").font(.subheadline.bold()); Spacer(); Text("Brings in new faces").small() }; Slider(value: Binding(get: { game.gym.adverts }, set: { game.sim.gym.adverts = $0; game.beat += 1 }), in: 0...200, step: 10).tint(Ink.accent) }.padding(12).card(Ink.panel2)
            Heading("The bank"); Text("Borrowing costs a little interest every night.").small(); HStack { Button("Borrow £5,000") { game.sim.borrow(5000); game.beat += 1; game.tap() }.buttonStyle(.push).disabled(g.loan >= 20000); Button("Repay £5,000") { game.sim.repay(5000); game.beat += 1; game.tap() }.buttonStyle(.push).disabled(g.loan <= 0 || g.money < 500) }
        } }
    private func sold(_ k: String, _ g: Gym) -> Bool { switch k { case "harnessHire": g.has("r_ropes") || g.has("r_autobelay"); case "coffee", "food", "pizza": g.grade > 1; default: true } }
    private func step(_ i: String, _ r: (String, String, Double, ClosedRange<Double>), _ s: Double) -> some View { Button { game.sim.gym.prices[r.0] = clamp(game.sim.gym.price(r.0) + s * r.2, r.3.lowerBound, r.3.upperBound); game.beat += 1; game.tick() } label: { Image(systemName: i).font(.footnote.bold()).frame(width: 32, height: 32).background(Ink.panel3, in: .circle).frame(width: 44, height: 44).contentShape(.rect) }.buttonStyle(.plain).accessibilityLabel("\(r.1), \(s < 0 ? "less" : "more")") }
    private func verdict(_ g: Gym) -> String { let d = g.price("dayPass") / (14 * (0.85 + g.rep * 0.08)); return d > 1.25 ? "Your day pass is dear for a gym like this, and it’s keeping people away." : d < 0.8 ? "Your day pass is a bargain. You could ask for more." : "Your day pass is about right for a gym like this." }
}

// ---------------------------------------------------------------- nights
struct NightsPanel: View { @Environment(Game.self) private var game; @State private var trouble: String?
    var body: some View { let g = game.gym, open = g.has("r_events")
        PanelHead(title: "Events")
        Scroller { if !open { Label("Pass your inspection to put on events.", systemImage: "lock.fill").font(.subheadline).foregroundStyle(Ink.text2) }
            ForEach(g.bookings.filter { !$0.done }) { b in if let n = NightDef.all.first(where: { $0.id == b.night }) { Label(b.day == g.day ? "\(n.name) is tonight" : "\(n.name) on \(weekdays[b.day % 7]), day \(b.day + 1)", systemImage: "calendar.badge.checkmark").font(.subheadline.bold()).foregroundStyle(Ink.good) } }
            if let t = trouble { Text(t).font(.footnote.bold()).foregroundStyle(Ink.warn) }
            ForEach(NightDef.all) { n in VStack(alignment: .leading, spacing: 8) { HStack { Text(n.name).font(.headline); Spacer(); Text(pounds(n.cost)).font(.headline).monospacedDigit() }; Text(n.desc).small(); Text("About \(n.crowd) people at \(pounds(n.ticket)) each.").font(.caption).foregroundStyle(Ink.text3); Wrap { ForEach(1..<5) { d in Button("\(weekdays[(g.day + d) % 7]), day \(g.day + d + 1)") { trouble = game.sim.book(n, day: game.sim.gym.day + d); if trouble == nil { game.buzz(.success); game.sound.play("goal") }; game.beat += 1 }.buttonStyle(.push).disabled(!open || !game.sim.can(n.cost)) } } }.padding(12).card(Ink.panel2) } } }
}

struct NewsPanel: View { @Environment(Game.self) private var game
    var body: some View { PanelHead(title: "News"); Scroller { ForEach(game.gym.notes.reversed()) { n in let i = Feed.icon(n.kind); HStack(alignment: .top, spacing: 10) { Image(systemName: i.0).foregroundStyle(i.1); VStack(alignment: .leading, spacing: 2) { Text(n.title).font(.subheadline.bold()); Text(n.body).small(); Text("Day \(n.day + 1), \(clock(n.minute))").font(.caption2).foregroundStyle(Ink.text3) }; Spacer(minLength: 0) }.padding(12).card(Ink.panel2) } } } }

struct MorePanel: View { @Environment(Game.self) private var game; @State private var parcel: URL?
    var body: some View { @Bindable var game = game; let g = game.gym
        PanelHead(title: g.name, sub: "Saved on this phone as you play")
        Scroller { Button { game.panel = .news } label: { Label("Everything that’s happened", systemImage: "newspaper.fill") }.buttonStyle(Push(wide: true))
            VStack(spacing: 8) { Toggle("Sound", isOn: $game.soundOn); Toggle("Taps and buzzes", isOn: $game.hapticsOn) }.tint(Ink.good).font(.subheadline.weight(.semibold)).padding(12).card(Ink.panel2)
            VStack(alignment: .leading, spacing: 6) { Toggle("Unlimited money", isOn: Binding(get: { game.gym.unlimited }, set: { game.sim.gym.unlimited = $0; game.beat += 1 })).tint(Ink.warn).font(.subheadline.weight(.semibold)); Text("Build whatever you like. You can turn it off again.").small() }.padding(12).card(Ink.panel2)
            Heading("Getting around"); Text("Drag to move. Pinch to zoom. Twist two fingers to turn, or slide them up and down to tilt. Tap anybody or anything to see more.").small(); Button { game.world.orbit.home(game.view?.bounds.size ?? .zero); game.panel = nil } label: { Label("See the whole gym", systemImage: "arrow.up.left.and.arrow.down.right") }.buttonStyle(Push(wide: true))
            Heading("Keep a copy"); Text("Send this gym to a friend, or keep it in Files.").small(); if let u = parcel { ShareLink(item: u) { Label("Send \(g.name)", systemImage: "square.and.arrow.up") }.buttonStyle(Push(wide: true)) }
            Button { game.quit() } label: { Label("Save and go to the front page", systemImage: "door.left.hand.open") }.buttonStyle(Push(fill: Ink.accent, wide: true)).accessibilityIdentifier("quit")
        }.task { parcel = game.copyToSend() } }
}

// ---------------------------------------------------------------- whatever you tapped
struct Inspector: View { @Environment(Game.self) private var game; var pick: Pick
    var body: some View { let g = game.gym; switch pick {
        case let .person(i): if let a = game.sim.agent(i) { person(a) }
        case let .object(i): if let o = g.objects.first(where: { $0.id == i }) { object(o) }
        case let .wall(i): if let w = g.walls.first(where: { $0.id == i }) { WallCard(wall: w) } } }
    private func who(_ a: Agent, _ p: Person?, _ w: Worker?) -> String? { if let w { return Content.role(w.role).name }; guard let p else { return nil }; if p.friend { return "A regular, and a friend" }; if p.pass == .member { return "Member, \(p.visits) visits" }; if a.lesson { return "Here for the beginners’ class" }; return p.visits > 0 ? "Been here \(p.visits) time\(p.visits == 1 ? "" : "s") before" : "First visit" }
    @ViewBuilder private func person(_ a: Agent) -> some View { let p = game.sim.person(a.person), w = game.sim.gym.team.first { $0.id == a.worker }
        PanelHead(title: a.name, sub: who(a, p, w))
        Scroller { HStack(spacing: 14) { Face(look: a.look, size: 64); VStack(alignment: .leading, spacing: 5) { Text(a.task).font(.subheadline.bold()); if let p { Text("Climbs around \(Grade.label(p.ability)) · \(a.sends) finished today").small(); Meter(value: a.happy, tint: Ink.mood(a.happy)) } else if let w { Text("\(TeamPanel.skill(w.skill)) · \(TeamPanel.mood(w.mood))").small() } } }
            HStack { Button { game.follow.toggle(); let id = a.id, world = game.world; if game.follow { world.orbit.follow = { world.place(of: id) }; world.orbit.radius = min(world.orbit.radius, 9) } else { world.orbit.follow = nil }; game.tap() } label: { Label(game.follow ? "Stop following" : "Follow", systemImage: "eye.fill") }.buttonStyle(Push(fill: game.follow ? Ink.accent : Ink.panel3)); if w != nil { Button("Pay and training") { game.pick = nil; game.panel = .team }.buttonStyle(.push) } }
            if let c = a.climb { Text("On \(c.route.name), \(c.route.label)").font(.subheadline.bold()); Meter(value: Double(c.step) / Double(max(1, c.route.moves.count)), tint: Ink.sky) }
            if let p, let r = game.sim.regular(p.id) { VStack(alignment: .leading, spacing: 5) { Text(r.line).small(); RegularMeter(r: r) }.padding(12).frame(maxWidth: .infinity, alignment: .leading).card(Ink.panel2) }
            if let b = a.bubble { Label("\(b.title). \(b.answer)", systemImage: b.symbol).font(.footnote).foregroundStyle(Ink.warn) }; ForEach(Array(a.thoughts.suffix(3).reversed().enumerated()), id: \.offset) { Text("“\($0.element)”").small() } } }
    @ViewBuilder private func object(_ o: PlacedObject) -> some View { let g = game.sim.gym, day = o.bought == g.day
        PanelHead(title: o.def.name, sub: o.broken ? "Out of order" : o.condition < 0.6 ? "Getting worn" : "In good shape")
        Scroller { HStack(spacing: 12) { Photo(name: "shop_\(o.type)").frame(width: 110, height: 80); Text(o.def.desc).small() }; if !o.def.spots.isEmpty { Meter(value: o.condition, tint: Ink.mood(o.condition)) }
            Wrap { if o.broken || o.condition < 0.8 { Button("Fix, \(pounds(o.def.cost * 0.12))") { _ = game.sim.repair(o.id); game.beat += 1; game.sound.play("build") }.buttonStyle(.go) }; Button("Move, free") { game.shift(o.id) }.buttonStyle(.push).accessibilityIdentifier("move"); Button("Sell, \(pounds(g.refund(o.id)))") { game.sim.sell(o.id); game.pick = nil; game.sound.play("till") }.buttonStyle(.risky) }
            if day { Text("Sell it today and you’ll get all of your money back.").font(.caption).foregroundStyle(Ink.text3) } } }
}
/// How steep an adjustable board is, if you'd rather decide than leave it to them.
struct AnglePicker: View { @Environment(Game.self) private var game; var wall: PlacedWall, lo: Int, hi: Int
    private func choose(_ d: Double?) { game.sim.hold(wall.id, at: d); game.beat += 1; game.tick() }
    @ViewBuilder private func pick(_ name: String, _ d: Double?) -> some View { if wall.locked == d { Button(name) { choose(d) }.buttonStyle(.go) } else { Button(name) { choose(d) }.buttonStyle(.push) } }
    var body: some View { VStack(alignment: .leading, spacing: 8) { Heading("How steep"); Wrap { pick("They choose", nil); ForEach(Array(stride(from: lo, through: hi, by: 5)), id: \.self) { n in pick("\(n)°", Double(n)) } } } }
}
struct WallCard: View { @Environment(Game.self) private var game; var wall: PlacedWall; @State private var trouble: String?
    private func state(_ g: Gym, _ waiting: Bool, _ age: Int) -> String { if let d = wall.closed { return "Shut until \(weekdays[max(0, d) % 7])" }; if waiting { return g.team.contains { $0.role == "setter" } ? "On the setter’s list" : "Waiting for a setter" }; if wall.routes.isEmpty { return "No holds yet" }; if wall.def.tilts != nil { return "Leaning \(Int(wall.angle.rounded()))°" }; if wall.def.wild { return wall.def.ice ? "Froze over last night" : "Solid rock, more or less" }; if wall.def.fixed { return "Ready to climb" }; return age < 1 ? "Set today" : "Set \(age) day\(age == 1 ? "" : "s") ago" }
    var body: some View { let g = game.sim.gym, waiting = g.jobs.contains(wall.id), fee = game.sim.moveFee(wall.id), age = g.day - wall.age
        PanelHead(title: wall.def.name, sub: "\(wall.width) m wide · \(state(g, waiting, age))")
        Scroller { if let t = trouble { Text(t).font(.footnote.bold()).foregroundStyle(Ink.warn) }
            Wrap { if wall.routes.isEmpty || !wall.def.fixed && !wall.def.wild { Button(wall.routes.isEmpty ? "Set routes" : "Reset, \(pounds(game.sim.setCost(wall)))") { trouble = game.sim.reset(wall.id); game.beat += 1; if trouble == nil { game.buzz(.success) } }.buttonStyle(.go).disabled(waiting).accessibilityIdentifier("reset") }; Button(fee > 0 ? "Move, \(pounds(fee))" : "Move, free") { game.shift(wall.id) }.buttonStyle(.push); Button("Sell, \(pounds(g.refund(wall.id)))") { game.sim.sell(wall.id); game.pick = nil; game.sound.play("till") }.buttonStyle(.risky) }
            Swatches(now: wall.color) { game.sim.paint(wall.id, $0); game.beat += 1; game.tick() }
            if let t = wall.def.tilts { AnglePicker(wall: wall, lo: Int(t[0]), hi: Int(t[1])) }
            if wall.def.fixed { if let r = wall.routes.first { Heading("Now showing"); Text("\(r.name), \(r.label)").font(.subheadline.bold()); Text("\(r.sends) of \(r.tries) tries have reached the top. The holds never change here, so it needs no setting: climbers make up problems of their own.").small() } }
            else if !wall.routes.isEmpty { Heading("Routes"); ForEach(wall.routes.sorted { $0.grade < $1.grade }) { r in HStack(spacing: 10) { Circle().fill(Color(hex: Content.shared.holdColors[r.color % Content.shared.holdColors.count].value)).frame(width: 18, height: 18); Text(r.label).font(.subheadline.bold()).frame(width: 38, alignment: .leading); Text(r.name).font(.subheadline).lineLimit(1); Spacer(); Text(r.tries == 0 ? "New" : "\(r.sends) of \(r.tries)").font(.caption).monospacedDigit().foregroundStyle(Ink.text2) }.frame(minHeight: 28).accessibilityElement(children: .combine) }; Text(wall.def.ice ? "The ice melts back and freezes over again every night, so it needs no setting. It does like its electricity." : wall.def.wild ? "The cracks never change, so it needs no setting." : "Colour, grade, name, and how many tries reached the top.").font(.caption).foregroundStyle(Ink.text3) } } }
}
