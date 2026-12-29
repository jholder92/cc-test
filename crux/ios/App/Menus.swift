import SwiftUI

// How the menus are put together. There are five places to go, along the bottom: Build, Team, Gym, Events and Goals. Each has its own colour. Everything about running the place is one page of big pictures, under Gym.

/// Somewhere a menu can take you.
enum Page: Hashable { case money, prices, wants, headroom, courses, better, prizes, news, timetable, hire(String), worker(Int), town(TownTab), settings, land }

// ---------------------------------------------------------------- things that float over the gym
private struct Pane<C: View>: View { var r: CGFloat, tint: Color?, content: C
    var body: some View { content.background { Chunk(fill: tint ?? Ink.panel, r: r, lip: 4).opacity(0.96).shadow(color: .black.opacity(0.28), radius: 7, y: 4) } } }
extension View {
    /// For things that float over the gym.
    func pane(_ r: CGFloat = 20, tint: Color? = nil) -> some View { Pane(r: r, tint: tint, content: self) }
    /// The menus slide up over this, unless the phone is on its side.
    func menus(wide: Bool) -> some View { Slide(wide: wide, content: self) }
    /// Every page has its own top, in place of the system's.
    func paged(_ b: Marquee) -> some View { frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top).toolbar(.hidden, for: .navigationBar).background { Paper().ignoresSafeArea() }.environment(\.banner, b) }
}

// ---------------------------------------------------------------- the sheet
/// A menu, or a card about whatever you tapped. The same thing slides up on a phone held upright and sits at the side of one held sideways.
struct Shell: View { @Environment(Game.self) private var game
    private var root: String { if let p = game.panel { return p.rawValue }; return "pick" }
    var body: some View {
        NavigationStack { VStack(alignment: .leading, spacing: 0) { if let p = game.panel { PanelView(panel: p) } else if let k = game.pick { Inspector(pick: k) } }.paged(game.panel.map { $0 == .town ? game.townTab.banner : $0.banner } ?? game.pick?.banner ?? Marquee())
            .navigationDestination(for: Page.self) { p in VStack(alignment: .leading, spacing: 0) { PageView(page: p) }.paged(p.banner) } }
            .id(root).foregroundStyle(.white).tint(Ink.accent)
    }
}
/// Puts the system's own sheet round it.
struct Slide<C: View>: View { @Environment(Game.self) private var game; var wide: Bool, content: C; @State private var tall = PresentationDetent.fraction(0.6)
    private var open: Bool { !wide && !game.making && (game.panel != nil || game.pick != nil) && game.day == nil && game.celebrate == nil && game.busy == nil }
    private var low: PresentationDetent { game.panel == nil ? .fraction(0.42) : .fraction(0.6) }
    var body: some View {
        content.sheet(isPresented: Binding(get: { open }, set: { if !$0 && open { game.shut() } })) {
            back(Shell()).environment(game).preferredColorScheme(.dark).presentationDetents([low, .large], selection: Binding(get: { tall == .large ? .large : low }, set: { tall = $0 })).presentationBackgroundInteraction(.enabled(upThrough: low)).presentationDragIndicator(.visible).presentationContentInteraction(.scrolls)
        }.onChange(of: game.panel) { tall = low }.onChange(of: game.pick) { tall = low }
    }
    private func back(_ s: Shell) -> some View { s.presentationBackground { Paper() }.presentationCornerRadius(28) }
}

struct PanelView: View { var panel: Panel
    var body: some View { switch panel { case .build: BuildPanel(); case .team: TeamPanel(); case .gym: GymPanel(); case .grow: GrowPanel(part: 0); case .wants: WantsPanel(); case .goals: GoalsPanel(); case .money: MoneyPanel(); case .nights: NightsPanel(); case .news: NewsPanel(); case .town: TownRoot(); case .settings: MorePanel() } } }
/// Opened from a button over the gym, so it goes to whichever part that button was about.
private struct TownRoot: View { @Environment(Game.self) private var game; var body: some View { TownPanel(tab: game.townTab) } }
struct PageView: View { var page: Page
    var body: some View { switch page { case .money: MoneyPanel(); case .prices: PricesPanel(); case .wants: WantsPanel(); case .headroom: GrowPanel(part: 0); case .courses: GrowPanel(part: 1); case .better: GrowPanel(part: 2); case .prizes: PrizesPanel(); case .news: NewsPanel(); case .timetable: TimetablePanel(); case let .hire(r): HirePanel(role: r); case let .worker(i): WorkerPanel(id: i); case let .town(t): TownPanel(tab: t); case .settings: MorePanel(); case .land: LandPanel() } } }

// ---------------------------------------------------------------- lists
/// A list in our own colours.
struct Plain<C: View>: View { @ViewBuilder var content: C
    var body: some View { List { content.listRowBackground(Ink.panel2).listRowSeparatorTint(Ink.line) }.listStyle(.insetGrouped).scrollContentBackground(.hidden).contentMargins(.top, 6, for: .scrollContent).environment(\.defaultMinListRowHeight, 50) } }
/// A toy, or a sign on a coloured square if there's no toy for it.
struct Badge: View { var icon: String, tint: Color; var body: some View { if let t = Toy.of(icon) { Toy(t, 36) } else { Sign(icon).font(.system(size: 16, weight: .bold)).foregroundStyle(.white).frame(width: 34, height: 34).background { Chunk(fill: tint, r: 10, lip: 2) }.accessibilityHidden(true) } } }
struct Count: View { var n: Int; var body: some View { if n > 0 { Text("\(n)").font(.uiFootnote.bold()).monospacedDigit().foregroundStyle(.white).padding(.horizontal, 7).frame(minWidth: 22, minHeight: 22).background(Ink.badge, in: .capsule).accessibilityLabel("\(n) waiting") } } }
/// One line of a menu that leads somewhere.
struct Lead: View { var to: Page, icon: String, tint: Color, title: String, value: String = "", wants = 0
    init(_ to: Page, _ icon: String, _ tint: Color, _ title: String, _ value: String = "", wants: Int = 0) { self.to = to; self.icon = icon; self.tint = tint; self.title = title; self.value = value; self.wants = wants }
    var body: some View { NavigationLink(value: to) { HStack(spacing: 12) { Badge(icon: icon, tint: tint); Text(title).font(.uiBody); Spacer(minLength: 6); if !value.isEmpty { Text(value).font(.uiSubheadline).foregroundStyle(Ink.text2).lineLimit(1).minimumScaleFactor(0.8).monospacedDigit() }; Count(n: wants) } }.accessibilityIdentifier("go-\(title)") }
}

// ---------------------------------------------------------------- the gym
/// Everything about running the place, on one page.
struct GymPanel: View { @Environment(Game.self) private var game
    private func asked(_ g: Gym) -> String { let l = g.wants.filter { $0.value > 3 }.max { $0.value < $1.value }; return l.flatMap { Want(rawValue: $0.key)?.title } ?? "" }
    private func money(_ g: Gym) -> [Tablet] { [Tablet(.money, "money", "Money", g.unlimited ? "No limit" : pounds(g.money)), Tablet(.prices, "tag", "Prices", "\(pounds(g.price("dayPass"))) day pass"), Tablet(.town(.sponsors), "sponsors", "Sponsors", g.life.deals.isEmpty ? "" : "\(g.life.deals.count) signed", wants: g.life.offers.count)] }
    private func people(_ g: Gym) -> [Tablet] { let l = g.life; return [Tablet(.wants, "wants", "What people want", asked(g)), Tablet(.town(.talk), "feed", "What they’re saying"), Tablet(.town(.regulars), "heart", "Regulars", l.regulars.isEmpty ? "" : "\(l.regulars.filter { $0.done == nil }.count)")] }
    private func place(_ g: Gym) -> [Tablet] { [Tablet(.land, "land", "Land and extensions", g.forSale.isEmpty ? "" : "For sale"), Tablet(.headroom, "roof", "Headroom", String(format: "%g m", Content.shared.arch.height)), Tablet(.better, "tools", "Improvements"), Tablet(.courses, "cap", "Courses"), Tablet(.town(.rules), "rules", "House rules and recipes", "\(g.life.rules.count) of \(HouseRule.slots(g.grade))")] + (g.nextSite.map { [Tablet(.headroom, "key", $0.site.arch.name, $0.deposit > 0 ? "Ready" : "Earn a star first")] } ?? []) }
    private func town(_ g: Gym) -> [Tablet] { let l = g.life, n = (l.leak != nil ? 1 : 0) + (l.challenge?.state == "offer" ? 1 : 0); return [Tablet(.town(.today), Toy.of(l.now.symbol) ?? "fair", "Weather and today", "\(Int(g.outside.rounded()))°", wants: n), Tablet(.town(.rivals), "rivals", "Other gyms and awards"), Tablet(.news, "news", "News"), Tablet(.town(.photos), "album", "Photos", game.photos.isEmpty ? "" : "\(game.photos.count)"), Tablet(.prizes, "carabiner", "Golden carabiners", "\(g.biners)"), Tablet(.settings, "settings", "Settings")] }
    var body: some View { let g = game.gym
        PanelHead(title: g.name)
        Scroller { face(g); Tablets("Money", money(g)); Tablets("People", people(g)); Tablets("The building", place(g)); Tablets("Around town", town(g)) }
    }
    private func face(_ g: Gym) -> some View { let here = game.sim.agents.filter { $0.worker == nil && !$0.hidden }.count
        return HStack(spacing: 0) { fact(String(format: "%.1f", g.rep), "Rating", "star"); fact("\(g.members)", "Members", "team"); fact("\(Int(g.mood * 100))%", g.buzzing ? "Buzzing" : "Buzz", g.buzzing ? "ball" : "buzz"); fact("\(here)", "Here now", "here") }.padding(.vertical, 10).padding(.horizontal, 4).card(Ink.panel2, r: 20)
    }
    private func fact(_ n: String, _ t: String, _ i: String) -> some View { VStack(spacing: 1) { Toy(i, 34); Text(n).font(.uiTitle3).monospacedDigit(); Text(t).font(.uiCaption2.weight(.medium)).foregroundStyle(Ink.text2) }.frame(maxWidth: .infinity).accessibilityElement(children: .combine) }
}
struct LandPanel: View { @Environment(Game.self) private var game
    var body: some View { PanelHead(title: "Land and extensions", sub: "Buy land behind the gym and the builders will put up an extension on it."); Scroller { if game.gym.forSale.isEmpty { Text("You own everything out the back.").small() } else { Land() } } } }

// ---------------------------------------------------------------- settings
struct MorePanel: View { @Environment(Game.self) private var game; @State private var parcel: URL?
    var body: some View { @Bindable var game = game; let g = game.gym
        PanelHead(title: "Settings")
        Plain {
            Section { Toggle(isOn: $game.soundOn) { row("speaker.wave.2.fill", .pink, "Sound") }; Toggle(isOn: $game.hapticsOn) { row("hand.tap.fill", .orange, "Taps and buzzes") } }
            Section { Toggle(isOn: Binding(get: { game.gym.unlimited }, set: { game.sim.gym.unlimited = $0; game.beat += 1 })) { row("infinity", .green, "Unlimited money") } } footer: { Text("Build whatever you like. You can turn it off again.") }
            Section { Button { game.world.orbit.home(game.view?.bounds.size ?? .zero); game.shut() } label: { row("arrow.up.left.and.arrow.down.right", .blue, "See the whole gym") } } header: { Text("Getting around") } footer: { Text("Drag to move. Pinch to zoom. Twist two fingers to turn, or slide them up and down to tilt. Tap anybody or anything to see more, and hold a finger on somebody to pick them up.") }
            Section { if let u = parcel { ShareLink(item: u) { row("square.and.arrow.up", .teal, "Send \(g.name) to a friend") } }; Button { game.quit() } label: { row("door.left.hand.open", .red, "Save and go to the front page") }.accessibilityIdentifier("quit") } footer: { Text("Your gym is saved on this phone as you play.") }
        }.tint(Ink.good).task { parcel = game.copyToSend() }
    }
    private func row(_ i: String, _ c: Color, _ t: String) -> some View { HStack(spacing: 12) { Badge(icon: i, tint: c); Text(t).font(.uiBody).foregroundStyle(.white) } }
}

// ---------------------------------------------------------------- the team
struct TeamPanel: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym, l: [Worker] = g.team.sorted { a, b in let x = g.asks(a) != nil, y = g.asks(b) != nil; return x != y ? x : a.mood < b.mood }
        PanelHead(title: "Team", sub: g.team.isEmpty ? nil : "\(pounds(g.team.reduce(0) { $0 + $1.wage })) a day in wages")
        Plain {
            Section { if l.isEmpty { Text("Nobody works here yet. Hire somebody below.").font(.uiSubheadline).foregroundStyle(Ink.text2) }; ForEach(l) { w in NavigationLink(value: Page.worker(w.id)) { WorkerRow(w: w) }.accessibilityIdentifier("worker-\(w.role)") } } header: { Text("Working here") } footer: { if !l.isEmpty { TeamKey() } }
            Section { ForEach(g.roles) { r in role(r, g) } } header: { Text("Hire") } footer: { Text("New people apply every couple of days.") }
            Section { Lead(.timetable, "calendar.badge.clock", .indigo, "Classes and route setting"); Lead(.courses, "graduationcap.fill", .purple, "Courses") }
        } }
    private func role(_ r: RoleDef, _ g: Gym) -> some View { let have = g.team.filter { $0.role == r.id }.count, asking = g.applicants.filter { $0.role == r.id }
        return NavigationLink(value: Page.hire(r.id)) { HStack(spacing: 12) { if let a = asking.first { Face(look: "\(a.role)/\(a.look)", size: 40) } else { Toy("faces", 40, dim: true) }; VStack(alignment: .leading, spacing: 2) { Text(r.name).font(.uiBody); Text(have == 0 ? "None yet" : "You have \(have)").font(.uiCaption).foregroundStyle(have == 0 ? Ink.warn : Ink.text2) }; Spacer(minLength: 6); Text(asking.isEmpty ? "Nobody today" : "\(asking.count) applying").font(.uiSubheadline).foregroundStyle(Ink.text2) } }.accessibilityIdentifier("role-\(r.id)") }
    static func skill(_ s: Double) -> String { s < 0.3 ? "Learning the ropes" : s < 0.5 ? "Capable" : s < 0.7 ? "Good at it" : s < 0.88 ? "Excellent" : "One of the best" }
    static func mood(_ s: Double) -> String { s < 0.3 ? "Thinking of leaving" : s < 0.5 ? "A bit fed up" : s < 0.75 ? "Settled" : "Loves it here" }
}
struct HirePanel: View { @Environment(Game.self) private var game; var role: String
    var body: some View { let g = game.gym, r = Content.role(role), l = g.applicants.filter { $0.role == role }
        PanelHead(title: r.name, sub: r.desc)
        Scroller { ForEach(l) { w in applicant(w) }; if l.isEmpty { Text("Nobody has applied today. New people do every couple of days.").small() } } }
    private func applicant(_ w: Worker) -> some View { VStack(alignment: .leading, spacing: 10) { HStack(spacing: 12) { Face(look: "\(w.role)/\(w.look)", size: 56); VStack(alignment: .leading, spacing: 4) { Text(w.name).font(.uiHeadline); Text("\(TeamPanel.skill(w.skill)) · \(pounds(w.wage)) a day").font(.uiFootnote).foregroundStyle(Ink.text2); Meter(value: w.skill, tint: Ink.violet) }; Button("Hire") { game.sim.hire(w); game.beat += 1; game.sound.play("join"); game.buzz(.success) }.buttonStyle(.go).disabled(!game.sim.can(w.wage)).accessibilityIdentifier("hire-\(w.role)") }; TraitList(traits: w.traits, long: false) }.padding(14).card(Ink.panel2) }
}
struct WorkerPanel: View { @Environment(Game.self) private var game; @Environment(\.dismiss) private var dismiss; var id: Int; @State private var leaving = false
    var body: some View { if let w = game.gym.team.first(where: { $0.id == id }) {
        PanelHead(title: w.name)
        Scroller { WorkerCard(w: w) { leaving = true } }
            .confirmationDialog("Let \(w.name) go?", isPresented: $leaving, titleVisibility: .visible) { Button("Let them go", role: .destructive) { game.sim.fire(id); game.beat += 1; dismiss() } } } else { PanelHead(title: "Team"); Text("They don’t work here any more.").small().padding(20) } }
}
struct TimetablePanel: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym, teacher = g.team.contains { $0.role == "instructor" }, setter = g.team.contains { $0.role == "setter" }, studio = !g.providing("yoga").isEmpty
        PanelHead(title: "Classes and route setting")
        Plain {
            Section { Toggle("Beginners’ class, six o’clock", isOn: Binding(get: { game.gym.classes }, set: { game.sim.gym.classes = $0; game.beat += 1 })).disabled(!teacher) } footer: { Text(teacher ? "Every evening but Sunday. Newcomers pay \(pounds(g.price("classIntro"))) and often come back." : "Hire an instructor first.") }
            if g.has("r_wellness") { Section { Toggle("Yoga for climbers, ten o’clock", isOn: Binding(get: { game.gym.yoga }, set: { game.sim.gym.yoga = $0; game.beat += 1 })).disabled(!teacher || !studio) } footer: { Text(!studio ? "Build a yoga studio first. It’s under Training." : teacher ? "Every morning. An hour on the mats for \(pounds(g.price("classIntro"))) each, and then they climb." : "Hire an instructor first.") } }
            Section { Toggle("Keep the routes fresh", isOn: Binding(get: { game.gym.autoSet }, set: { game.sim.gym.autoSet = $0; game.beat += 1 })).disabled(!setter) } footer: { Text(setter ? "Each morning your setter picks the oldest wall, if it’s been up for more than twelve days." : "Hire a setter first.") }
        }.font(.uiBody).tint(Ink.good) }
}

// ---------------------------------------------------------------- building
struct BuildPanel: View { @Environment(Game.self) private var game; @State private var kind = BuildPanel.last; @State private var look = ""; @State private var all: [Ware] = []; static var last = "Suggested"
    static let kinds: [(name: String, icon: String, hue: Color)] = [("Suggested", "idea", Ink.navy), ("Walls", "wall", Ink.tangerine), ("Ropes", "ropes", Ink.ocean), ("Training", "dumbbell", Ink.sea), ("Comforts", "sofa", Ink.grape), ("Desk", "bell", Ink.ocean), ("Food", "coffee", Ink.rose), ("Shop", "bag", Ink.sea), ("Staff", "team", Ink.navy), ("Decor", "plant", Ink.grape), ("Rooms", "copy", Ink.leaf)]
    static func hue(_ w: Ware) -> Color { kinds.first { w.shelves.contains($0.name) }?.hue ?? Ink.navy }
    static func shelf(_ cat: String) -> String { switch cat { case "Reception", "Changing": "Desk"; case "Hygiene", "Seating", "Spa", "Kids", "Events": "Comforts"; case "Café": "Food"; case "Retail": "Shop"; case "Safety": "Staff"; case "Extras": "Training"; case "Rewards": "Decor"; default: cat } }
    /// One thing on the shelves, wall or furniture.
    struct Ware: Identifiable { var id: String, name: String, desc: String, cost: Double, wall: Bool, shelves: Set<String>, lock: String? }
    private func wares(_ g: Gym) -> [Ware] {
        var l: [Ware] = []; for w in Content.shared.walls { let s = w.discipline == "training" ? "Training" : w.roped || w.discipline == "speed" ? "Ropes" : "Walls"; l.append(Ware(id: w.id, name: w.name, desc: w.desc, cost: w.costPerM, wall: true, shelves: [s], lock: g.steps(to: w.id, wall: true).first)) }
        for o in Content.shared.objects { var s: Set<String> = [o.id == "rope_store" ? "Ropes" : BuildPanel.shelf(o.cat)]; if o.id == "vending" { s.insert("Food") }; if o.id == "bench" { s.insert("Comforts") }; l.append(Ware(id: o.id, name: o.name, desc: o.desc, cost: o.cost, wall: false, shelves: s, lock: g.steps(to: o.id, wall: false).first)) }
        return l
    }
    /// What people have been asking for, most asked for first.
    private func asked(_ g: Gym) -> [(Want, String)] { g.wants.filter { $0.value > 0 }.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }.compactMap { w in guard let t = Want(rawValue: w.key), let f = t.fix else { return nil }; return (t, f) } }
    private func found(_ all: [Ware]) -> [Ware] { let q = look.trimmingCharacters(in: .whitespaces); return all.filter { w in w.name.localizedCaseInsensitiveContains(q) || w.desc.localizedCaseInsensitiveContains(q) || w.shelves.contains { $0.localizedCaseInsensitiveContains(q) } }.sorted { a, b in let x = a.name.localizedCaseInsensitiveContains(q), y = b.name.localizedCaseInsensitiveContains(q); return x != y ? x : (a.lock == nil) && (b.lock != nil) } }
    /// Changes only when something new could be on the shelves, so they aren't all looked through again every time the clock moves.
    private func stamp(_ g: Gym) -> String { "\(g.grade) \(g.raised) \(g.unlocks.count) \(g.walls.count) \(g.objects.count)" }
    var body: some View { let g = game.gym, seeking = !look.trimmingCharacters(in: .whitespaces).isEmpty
        PanelHead(title: "Build", sub: g.unlimited ? nil : "\(pounds(g.money)) to spend")
        Finder(text: $look, hint: "Walls, benches, coffee…").padding(.horizontal, 14).padding(.bottom, 8)
        if !seeking { ScrollViewReader { r in ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(BuildPanel.kinds, id: \.name) { k in shelfButton(k.name, k.icon, k.hue).id(k.name) } }.padding(.horizontal, 14).padding(.vertical, 4) }.scrollIndicators(.hidden).padding(.bottom, 4).onAppear { r.scrollTo(kind, anchor: .center) } } }
        Scroller { if !seeking { UndoRow() }
            if seeking { let l = found(all); if l.isEmpty { Text("Nothing called that. Try a shorter word.").small() }; grid(l) }
            else if kind == "Suggested" { suggested(g, all) }
            else if kind == "Rooms" { RoomsShelf() }
            else { let l = all.filter { $0.shelves.contains(kind) }; grid(l.filter { $0.lock == nil }); let shut = l.filter { $0.lock != nil }; if !shut.isEmpty { Heading("Still to come"); grid(shut) } } }
            .scrollDismissesKeyboard(.immediately).onChange(of: stamp(g), initial: true) { all = wares(game.gym) }
    }
    private func shelfButton(_ n: String, _ i: String, _ hue: Color) -> some View { let on = kind == n
        return Button { kind = n; BuildPanel.last = n; game.tick() } label: { VStack(spacing: 1) { Toy(i, 42); Text(n).font(.uiCaption2.bold()).lineLimit(1).minimumScaleFactor(0.8) }.foregroundStyle(.white).padding(.horizontal, 4).padding(.top, 5).padding(.bottom, 7).frame(width: 76).background { Chunk(fill: on ? hue : Ink.panel2, r: 17, lip: 3) }.overlay { if on { RoundedRectangle(cornerRadius: 17, style: .continuous).strokeBorder(Ink.go, lineWidth: 2.5) } } }.buttonStyle(.squash).accessibilityLabel(n).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("shelf-\(n)") }
    @ViewBuilder private func suggested(_ g: Gym, _ all: [Ware]) -> some View { let l = answers(g, all), said = Set(l.map(\.ware.id))
        if !l.isEmpty { Heading("People are asking for"); pairs(l) }
        let owned = Set(g.walls.map(\.type) + g.objects.map(\.type)), open = all.filter { $0.lock == nil && !said.contains($0.id) }, fresh = open.filter { !owned.contains($0.id) }, more = open.filter { owned.contains($0.id) }
        if !fresh.isEmpty { Heading("You haven’t tried these yet"); pairs(fresh.prefix(8).map { Tip(ware: $0) }) }
        if !more.isEmpty { Heading("Another of these"); pairs(more.prefix(8).map { Tip(ware: $0) }) }
    }
    struct Tip { var ware: Ware, why: String? = nil }
    /// Each thing once, however many people's problems it solves.
    private func answers(_ g: Gym, _ all: [Ware]) -> [Tip] { var seen = Set<String>(), l: [Tip] = []; for (w, f) in asked(g) where l.count < 4 && !seen.contains(f) { if let q = all.first(where: { $0.id == f }) { seen.insert(f); l.append(Tip(ware: q, why: w.title)) } }; return l }
    /// Two by two. There are never many, so they're simply all laid out: grids that fill themselves in as you scroll went on for ever here.
    private func pairs(_ l: [Tip]) -> some View {
        VStack(spacing: 12) { ForEach(Array(stride(from: 0, to: l.count, by: 2)), id: \.self) { i in HStack(alignment: .top, spacing: 12) { tile(l[i].ware, why: l[i].why); if i + 1 < l.count { tile(l[i + 1].ware, why: l[i + 1].why) } else { Color.clear.frame(maxWidth: .infinity).frame(height: 1) } } } }
    }
    static let columns = [GridItem(.adaptive(minimum: 150), spacing: 12)]
    private func grid(_ l: [Ware]) -> some View { LazyVGrid(columns: BuildPanel.columns, spacing: 12) { ForEach(l) { tile($0, why: nil) } } }
    private func tile(_ w: Ware, why: String?) -> some View { BuildTile(id: w.id, name: w.name, price: w.wall ? "\(pounds(w.cost)) a metre" : pounds(w.cost), wall: w.wall, desc: why ?? w.desc, lock: w.lock, hue: BuildPanel.hue(w), rich: game.sim.can(w.wall ? w.cost * 4 : w.cost)) }
}
/// One thing on the shelf. It knows only what it shows, so it's drawn again only when that changes and not every time the clock moves.
struct BuildTile: View { @Environment(Game.self) private var game; var id: String, name: String, price: String, wall: Bool, desc: String, lock: String?, hue: Color, rich: Bool
    var body: some View { let open = lock == nil
        Button { game.begin(id, wall: wall) } label: {
            VStack(alignment: .leading, spacing: 2) {
                art(open).padding(.bottom, 5)
                Text(name).font(.uiSubheadline.bold()).lineLimit(1).minimumScaleFactor(0.75).padding(.horizontal, 7)
                Text(lock ?? desc).font(.uiCaption).foregroundStyle(Ink.text2).lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .topLeading).padding(.horizontal, 7)
            }.padding(5).padding(.bottom, 6).card(Ink.panel2, r: 21)
        }.buttonStyle(.squash).disabled(!open).accessibilityElement(children: .combine).accessibilityIdentifier("build-\(id)")
    }
    private func art(_ open: Bool) -> some View {
        Photo(name: (wall ? "wall_" : "shop_") + id).saturation(open ? 1 : 0).opacity(open ? 1 : 0.4).padding(8).frame(maxWidth: .infinity).frame(height: 112)
            .background { RoundedRectangle(cornerRadius: 17, style: .continuous).fill(hue).overlay { RoundedRectangle(cornerRadius: 17, style: .continuous).fill(RadialGradient(colors: [Color.white.opacity(0.5), Color.white.opacity(0.08), Color.black.opacity(0.16)], center: UnitPoint(x: 0.5, y: 0.4), startRadius: 4, endRadius: 110)) }.saturation(open ? 1 : 0.35) }
            .overlay(alignment: .bottomLeading) { if open { Pill(price, rich ? Ink.go : Ink.c(0xc9d2ee)).padding(6) } }.overlay(alignment: .topTrailing) { if !open { Toy("lock", 32).padding(6) } }
    }
}
