import SwiftUI

// How the menus are put together. Anything that floats over the gym is glass; what's inside a menu is plain, so that it's easy to read.
// There are five places to go, along the bottom: Build, Team, Gym, Events and Goals. Everything about running the place is one list, under Gym.

/// Somewhere a menu can take you.
enum Page: Hashable { case money, prices, wants, headroom, courses, better, prizes, news, timetable, hire(String), worker(Int), town(TownTab), settings, land }

// ---------------------------------------------------------------- glass
private struct Pane<C: View>: View { var r: CGFloat, touch: Bool, tint: Color?, content: C
    var body: some View {
        if Skin.pixel { content.background { Tile(fill: tint ?? Ink.panel, r: r) } } else { glass }
    }
    @ViewBuilder private var glass: some View { let shape = RoundedRectangle(cornerRadius: r, style: .continuous)
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { content.glassEffect(Glass.regular.tint(tint ?? Color.black.opacity(0.28)).interactive(touch), in: shape) } else { old(shape) }
        #else
        old(shape)
        #endif
    }
    private func old(_ shape: RoundedRectangle) -> some View {
        content.background { ZStack { shape.fill(.ultraThinMaterial); shape.fill(tint ?? Color.black.opacity(0.22)); shape.strokeBorder(LinearGradient(colors: [Color.white.opacity(0.38), Color.white.opacity(0.06), Color.white.opacity(0.16)], startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: 1) }.shadow(color: .black.opacity(0.22), radius: 10, y: 4) }
    }
}
/// Several pieces of glass near each other are drawn together, which is quicker and lets them run into one another.
struct Panes<C: View>: View { @ViewBuilder var content: C
    var body: some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { GlassEffectContainer(spacing: 6) { content } } else { content }
        #else
        content
        #endif
    }
}
extension View {
    /// Glass, for things that float over the gym. `touch`: it gives a little when you press it.
    func pane(_ r: CGFloat = 20, touch: Bool = false, tint: Color? = nil) -> some View { Pane(r: r, touch: touch, tint: tint, content: self) }
    /// The menus slide up over this, unless the phone is on its side.
    func menus(wide: Bool) -> some View { Slide(wide: wide, content: self) }
    /// A cross in the corner of every page of a menu.
    func closer() -> some View { Closer(content: self) }
}
private struct Closer<C: View>: View { @Environment(Game.self) private var game; let content: C
    var body: some View { clear.toolbar { ToolbarItem(placement: .topBarTrailing) { Button { game.shut() } label: { Image(systemName: "xmark").font(.body.weight(.semibold)).frame(minWidth: 30, minHeight: 30) }.tint(.white).accessibilityLabel("Close").accessibilityIdentifier("close") } } }
    /// Lets the glass behind the menu show through.
    @ViewBuilder private var clear: some View { if #available(iOS 18.0, *) { content.containerBackground(Color.clear, for: .navigation) } else { content } }
}

// ---------------------------------------------------------------- the sheet
/// A menu, or a card about whatever you tapped. The same thing slides up on a phone held upright and sits at the side of one held sideways.
struct Shell: View { @Environment(Game.self) private var game
    private var root: String { if let p = game.panel { return p.rawValue }; return "pick" }
    var body: some View {
        NavigationStack { VStack(alignment: .leading, spacing: 0) { if let p = game.panel { PanelView(panel: p) } else if let k = game.pick { Inspector(pick: k) } }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top).navigationBarTitleDisplayMode(.inline).closer()
            .navigationDestination(for: Page.self) { p in VStack(alignment: .leading, spacing: 0) { PageView(page: p) }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top).navigationBarTitleDisplayMode(.inline).closer() } }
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
    @ViewBuilder private func back(_ s: Shell) -> some View { if Skin.pixel { s.presentationBackground(Ink.deep) } else if #available(iOS 26.0, *) { s } else { s.presentationBackground(.regularMaterial) } }
}

struct PanelView: View { var panel: Panel
    var body: some View { switch panel { case .build: BuildPanel(); case .team: TeamPanel(); case .gym: GymPanel(); case .grow: GrowPanel(part: 0); case .wants: WantsPanel(); case .goals: GoalsPanel(); case .money: MoneyPanel(); case .nights: NightsPanel(); case .news: NewsPanel(); case .town: TownRoot(); case .settings: MorePanel() } } }
/// Opened from a button over the gym, so it goes to whichever part that button was about.
private struct TownRoot: View { @Environment(Game.self) private var game; var body: some View { TownPanel(tab: game.townTab) } }
struct PageView: View { var page: Page
    var body: some View { switch page { case .money: MoneyPanel(); case .prices: PricesPanel(); case .wants: WantsPanel(); case .headroom: GrowPanel(part: 0); case .courses: GrowPanel(part: 1); case .better: GrowPanel(part: 2); case .prizes: PrizesPanel(); case .news: NewsPanel(); case .timetable: TimetablePanel(); case let .hire(r): HirePanel(role: r); case let .worker(i): WorkerPanel(id: i); case let .town(t): TownPanel(tab: t); case .settings: MorePanel(); case .land: LandPanel() } } }

/// The name of a page, and a line under it if there's something to say.
struct PanelHead: View { var title: String; var sub: String?
    var body: some View { VStack(alignment: .leading, spacing: 0) { if let sub { Text(sub).small().padding(.horizontal, 20).padding(.top, 2).padding(.bottom, 8).frame(maxWidth: .infinity, alignment: .leading) } else { Color.clear.frame(height: 1) } }.navigationTitle(title) } }

// ---------------------------------------------------------------- lists
/// A plain iPhone list with our colours behind it.
struct Plain<C: View>: View { @ViewBuilder var content: C
    var body: some View { List { content.listRowBackground(Ink.panel2).listRowSeparatorTint(Ink.line) }.listStyle(.insetGrouped).scrollContentBackground(.hidden).contentMargins(.top, 6, for: .scrollContent).environment(\.defaultMinListRowHeight, 50) } }
/// A picture on a coloured square, like the ones in Settings.
struct Badge: View { var icon: String, tint: Color; var body: some View { if Skin.pixel { Sign(icon).frame(width: 30, height: 30) } else { Image(systemName: icon).font(.system(size: 15, weight: .semibold)).foregroundStyle(.white).frame(width: 30, height: 30).background(tint.gradient, in: .rect(cornerRadius: 7.5)).accessibilityHidden(true) } } }
struct Count: View { var n: Int; var body: some View { if n > 0 { Text("\(n)").font(.uiFootnote.bold()).monospacedDigit().foregroundStyle(.white).padding(.horizontal, 7).frame(minWidth: 22, minHeight: 22).background(Ink.badge, in: .capsule).accessibilityLabel("\(n) waiting") } } }
/// One line of a menu that leads somewhere.
struct Lead: View { var to: Page, icon: String, tint: Color, title: String, value: String = "", wants = 0
    init(_ to: Page, _ icon: String, _ tint: Color, _ title: String, _ value: String = "", wants: Int = 0) { self.to = to; self.icon = icon; self.tint = tint; self.title = title; self.value = value; self.wants = wants }
    var body: some View { NavigationLink(value: to) { HStack(spacing: 12) { Badge(icon: icon, tint: tint); Text(title).font(.uiBody); Spacer(minLength: 6); if !value.isEmpty { Text(value).font(.uiSubheadline).foregroundStyle(Ink.text2).lineLimit(1).minimumScaleFactor(0.8).monospacedDigit() }; Count(n: wants) } }.accessibilityIdentifier("go-\(title)") }
}

// ---------------------------------------------------------------- the gym
/// Everything about running the place, in one list.
struct GymPanel: View { @Environment(Game.self) private var game
    private func asked(_ g: Gym) -> String { let l = g.wants.filter { $0.value > 3 }.max { $0.value < $1.value }; return l.flatMap { Want(rawValue: $0.key)?.title } ?? "" }
    var body: some View { let g = game.gym, l = g.life
        PanelHead(title: g.name)
        Plain {
            Section { face(g) }
            Section("Money") { Lead(.money, "sterlingsign.circle.fill", .green, "Money", g.unlimited ? "No limit" : pounds(g.money)); Lead(.prices, "tag.fill", .teal, "Prices", "\(pounds(g.price("dayPass"))) day pass") }
            Section("Visitors") { Lead(.wants, "bubble.left.fill", .orange, "What people want", asked(g)); Lead(.town(.talk), "quote.bubble.fill", .pink, "What they’re saying"); Lead(.town(.regulars), "heart.fill", .red, "Regulars", l.regulars.isEmpty ? "" : "\(l.regulars.filter { $0.done == nil }.count)"); Lead(.town(.rules), "list.bullet.clipboard.fill", .indigo, "House rules and recipes", "\(l.rules.count) of \(HouseRule.slots(g.grade))") }
            Section("The building") { Lead(.headroom, "arrow.up.to.line", .blue, "Headroom", String(format: "%g m", Content.shared.arch.height)); Lead(.land, "square.dashed", .brown, "Land and extensions", g.forSale.isEmpty ? "" : "\(g.forSale.count) for sale"); Lead(.courses, "graduationcap.fill", .purple, "Courses"); Lead(.better, "wrench.and.screwdriver.fill", .gray, "Improvements"); if let n = g.nextSite { Lead(.headroom, "key.fill", .yellow, n.site.arch.name, n.deposit > 0 ? "Ready" : "Earn a star first") } }
            Section("Around town") { Lead(.town(.today), l.now.symbol, .cyan, "Weather and today", "\(Int(g.outside.rounded()))°", wants: (l.leak != nil ? 1 : 0) + (l.challenge?.state == "offer" ? 1 : 0)); Lead(.town(.sponsors), "signature", .mint, "Sponsors", l.deals.isEmpty ? "" : "\(l.deals.count) signed", wants: l.offers.count); Lead(.town(.rivals), "building.2.fill", .orange, "Other gyms and awards") }
            Section("Looking back") { Lead(.town(.photos), "photo.on.rectangle.angled", .pink, "Photos", game.photos.isEmpty ? "" : "\(game.photos.count)"); Lead(.news, "newspaper.fill", .gray, "News") }
            Section { Lead(.settings, "gearshape.fill", .gray, "Settings") }
        }
    }
    private func face(_ g: Gym) -> some View {
        HStack(spacing: 0) { fact(String(format: "%.1f", g.rep), "Rating", "star.fill", Ink.warn); Divider(); fact("\(g.members)", "Members", "person.2.fill", Ink.sky); Divider(); fact("\(Int(g.mood * 100))%", g.buzzing ? "Buzzing" : "Buzz", "waveform", Ink.c(0xff8fd0)); Divider(); fact("\(game.sim.agents.filter { $0.worker == nil && !$0.hidden }.count)", "Here now", "figure.walk", Ink.good) }.frame(minHeight: 58).padding(.vertical, 4)
    }
    private func fact(_ n: String, _ t: String, _ i: String, _ c: Color) -> some View { VStack(spacing: 3) { Text(n).font(.uiTitle3.bold()).monospacedDigit(); HStack(spacing: 3) { Sign(i).foregroundStyle(c); Text(t).foregroundStyle(Ink.text2) }.font(.uiCaption2) }.frame(maxWidth: .infinity).accessibilityElement(children: .combine) }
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
        return NavigationLink(value: Page.hire(r.id)) { HStack(spacing: 12) { if let a = asking.first { Face(look: "\(a.role)/\(a.look)", size: 40) } else { Badge(icon: "person.fill", tint: .gray) }; VStack(alignment: .leading, spacing: 2) { Text(r.name).font(.uiBody); Text(have == 0 ? "None yet" : "You have \(have)").font(.uiCaption).foregroundStyle(have == 0 ? Ink.warn : Ink.text2) }; Spacer(minLength: 6); Text(asking.isEmpty ? "Nobody today" : "\(asking.count) applying").font(.uiSubheadline).foregroundStyle(Ink.text2) } }.accessibilityIdentifier("role-\(r.id)") }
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
    static let kinds: [(name: String, icon: String)] = [("Suggested", "sparkles"), ("Walls", "square.grid.3x3.fill"), ("Ropes", "arrow.up.and.down"), ("Training", "dumbbell.fill"), ("Comforts", "sofa.fill"), ("Desk", "person.text.rectangle.fill"), ("Food", "cup.and.saucer.fill"), ("Shop", "bag.fill"), ("Staff", "person.2.fill"), ("Decor", "leaf.fill"), ("Rooms", "square.split.bottomrightquarter.fill")]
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
        if !seeking { ScrollViewReader { r in ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(BuildPanel.kinds, id: \.name) { k in shelfButton(k.name, k.icon).id(k.name) } }.padding(.horizontal, 16) }.scrollIndicators(.hidden).padding(.bottom, 8).onAppear { r.scrollTo(kind, anchor: .center) } } }
        Scroller { if !seeking { UndoRow() }
            if seeking { let l = found(all); if l.isEmpty { Text("Nothing called that. Try a shorter word.").small() }; grid(l) }
            else if kind == "Suggested" { suggested(g, all) }
            else if kind == "Rooms" { RoomsShelf() }
            else { let l = all.filter { $0.shelves.contains(kind) }; grid(l.filter { $0.lock == nil }); let shut = l.filter { $0.lock != nil }; if !shut.isEmpty { Heading("Still to come"); grid(shut) } } }
            .searchable(text: $look, placement: .navigationBarDrawer(displayMode: .always), prompt: "Walls, benches, coffee…").autocorrectionDisabled().onChange(of: stamp(g), initial: true) { all = wares(game.gym) }
    }
    private func shelfButton(_ n: String, _ i: String) -> some View { let on = kind == n
        return Button { kind = n; BuildPanel.last = n; game.tick() } label: { HStack(spacing: 6) { Sign(i).font(.uiFootnote.weight(.semibold)); Text(n).font(.uiSubheadline.weight(.semibold)) }.foregroundStyle(on ? Ink.deep : Color.white).padding(.horizontal, 14).frame(minHeight: 44).background { if Skin.pixel { Tile(fill: on ? .white : Ink.panel3, r: 10) } else { Capsule().fill(on ? Color.white : Ink.panel3) } }.contentShape(.rect) }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("shelf-\(n)") }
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
    private func tile(_ w: Ware, why: String?) -> some View { BuildTile(id: w.id, name: w.name, price: w.wall ? "\(pounds(w.cost)) a metre" : pounds(w.cost), wall: w.wall, desc: why ?? w.desc, lock: w.lock, rich: game.sim.can(w.wall ? w.cost * 4 : w.cost)) }
}
/// One thing on the shelf. It knows only what it shows, so it's drawn again only when that changes and not every time the clock moves.
struct BuildTile: View { @Environment(Game.self) private var game; var id: String, name: String, price: String, wall: Bool, desc: String, lock: String?, rich: Bool
    var body: some View { let open = lock == nil
        Button { game.begin(id, wall: wall) } label: {
            VStack(alignment: .leading, spacing: 3) {
                Photo(name: (wall ? "wall_" : "shop_") + id).frame(maxWidth: .infinity).frame(height: 96).saturation(open ? 1 : 0).opacity(open ? 1 : 0.45).padding(.bottom, 4)
                Text(name).font(.uiSubheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                if open { Text(price).font(.uiSubheadline).monospacedDigit().foregroundStyle(rich ? Ink.good : Ink.warn) }
                Text(lock ?? desc).font(.uiCaption).foregroundStyle(Ink.text2).lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .topLeading)
            }.padding(12).card(Ink.panel2, r: 18).overlay(alignment: .topTrailing) { if !open { Sign("lock.fill").font(.uiFootnote).foregroundStyle(Ink.text2).padding(12) } }.contentShape(.rect)
        }.buttonStyle(.plain).disabled(!open).accessibilityIdentifier("build-\(id)")
    }
}
