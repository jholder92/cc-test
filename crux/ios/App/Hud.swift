import SwiftUI

struct Hud: View {
    @Environment(Game.self) private var game
    private var idle: Bool { game.panel == nil && !game.making && game.pick == nil }
    var body: some View {
        GeometryReader { g in let wide = g.size.width > g.size.height
            ZStack {
                VStack(spacing: 8) { TopBar()
                    if idle { HStack(spacing: 7) { PeopleChip(); StarChip(); BuzzChip(); TownChip(); GearButton(); if wide { Spacer(minLength: 0) } }; Nudge(); TroubleChip(); ShowChip(); Speaker() }; Spacer(minLength: 0)
                    if idle { if let h = game.hint { Text(h).font(.uiFootnote.weight(.semibold)).multilineTextAlignment(.center).padding(.horizontal, 16).padding(.vertical, 11).pane(20).allowsHitTesting(false).transition(.opacity) }; Feed(); Asking() }
                    if game.sketch != nil { Sketcher().frame(maxWidth: 480) } else if game.plan != nil { Placer().frame(maxWidth: 480) } else if game.panel == nil && game.pick == nil { Dock() }
                }.padding(.horizontal, 12).padding(.vertical, 6)
                if wide, !game.making, game.panel != nil || game.pick != nil { SidePanel().frame(width: 390).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing).padding(6).transition(.move(edge: .trailing).combined(with: .opacity)) }
                if let d = game.day { DaySheet(day: d) } else if let t = game.celebrate { Cheer(cheers: t) } else if let n = game.gym.life.awards.last, game.gym.life.show { AwardsSheet(night: n) } else if game.facing, idle, let c = game.crisis { CrisisCard(crisis: c) } else if game.asking, let c = game.gym.life.choice { ChoiceCard(choice: c) }
            }.animation(.snappy(duration: 0.28), value: game.panel).animation(.snappy(duration: 0.28), value: game.pick).animation(.snappy(duration: 0.28), value: game.making).animation(.snappy(duration: 0.28), value: game.said).animation(.snappy(duration: 0.28), value: game.hint).animation(.snappy(duration: 0.28), value: game.hushShow).animation(.snappy(duration: 0.28), value: game.hushStep).animation(.snappy(duration: 0.28), value: game.asking).animation(.snappy(duration: 0.28), value: game.facing)
                .menus(wide: wide)
        }.foregroundStyle(.white)
    }
}
/// The menu down the side of a phone held sideways.
struct SidePanel: View { var body: some View { let shape = RoundedRectangle(cornerRadius: 28, style: .continuous)
    Shell().background { Paper() }.clipShape(shape).overlay(shape.strokeBorder(Color.white.opacity(0.16))).shadow(color: .black.opacity(0.3), radius: 16, y: 6) } }

struct TopBar: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym
        HStack(spacing: 7) {
            Button { game.panel = game.panel == .money ? nil : .money; game.pick = nil; game.tap() } label: { HStack(spacing: 5) { Toy("money", 46).padding(.vertical, -4); Text(g.unlimited ? "No limit" : pounds(g.money)).font(.uiTitle3).monospacedDigit().contentTransition(.numericText()).foregroundStyle(g.money < 0 && !g.unlimited ? Ink.bad : .white).lineLimit(1).minimumScaleFactor(0.6) }.padding(.leading, 5).padding(.trailing, 14).padding(.bottom, 3).frame(minHeight: 54).pane(19) }.buttonStyle(.squash).accessibilityLabel("\(pounds(g.money)). \(String(format: "%.1f", g.rep)) stars, \(g.members) members").accessibilityHint("Opens money").accessibilityIdentifier("money")
            Spacer(minLength: 0)
            VStack(spacing: 0) { Text(clock(g.minute)).font(.uiTitle3).monospacedDigit(); Text("\(weekdays[g.day % 7]), day \(g.day + 1)").font(.uiCaption2.weight(.medium)).foregroundStyle(Ink.text2).lineLimit(1) }.padding(.horizontal, 12).padding(.bottom, 3).frame(minHeight: 54).pane(19).accessibilityElement(children: .combine)
            Button { game.paused.toggle(); game.tap() } label: { Sign(game.paused ? "play.fill" : "pause.fill").font(.system(size: 19, weight: .heavy)).foregroundStyle(game.paused ? Ink.dark : .white).padding(.bottom, 3).frame(width: 48, height: 54).pane(17, tint: game.paused ? Ink.go : nil) }.buttonStyle(.squash).accessibilityLabel(game.paused ? "Carry on" : "Pause").accessibilityIdentifier("pause")
            Button { game.speed = game.speed % 3 + 1; game.paused = false; game.tap() } label: { Text(["1×", "2×", "4×"][game.speed - 1]).font(.uiTitle3).monospacedDigit().padding(.bottom, 3).frame(width: 48, height: 54).pane(17, tint: game.speed > 1 ? Ink.ocean : nil) }.buttonStyle(.squash).accessibilityLabel("Speed \(["1", "2", "4"][game.speed - 1]) times").accessibilityIdentifier("speed")
        }
    }
}
/// A small fact with its toy, which opens the page that explains it.
struct Chip<C: View>: View { var toy: String, go: () -> Void; @ViewBuilder var content: C
    var body: some View { Button(action: go) { HStack(spacing: 5) { Toy(toy, 30).padding(.vertical, -2); content }.font(.uiSubheadline.bold()).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7).padding(.leading, 6).padding(.trailing, 10).padding(.bottom, 3).frame(minHeight: 44).pane(16) }.buttonStyle(.squash) } }
struct PeopleChip: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym; Chip(toy: "team") { game.pick = nil; game.panel = .gym; game.tap() } content: { Text("\(g.members)") }.accessibilityLabel("\(g.members) members").accessibilityIdentifier("members") } }
struct StarChip: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym; Chip(toy: "star") { game.pick = nil; game.panel = .goals; game.tap() } content: { Text(String(format: "%.1f", g.rep)).fixedSize() }.accessibilityLabel("\(String(format: "%.1f", g.rep)) stars").accessibilityIdentifier("rating") } }
struct GearButton: View { @Environment(Game.self) private var game
    var body: some View { Button { game.pick = nil; game.panel = .settings; game.tap() } label: { Toy("settings", 32).padding(.bottom, 3).frame(width: 46, height: 44).pane(16) }.buttonStyle(.squash).accessibilityLabel("Settings").accessibilityIdentifier("settings") } }

/// The one thing worth doing next. Put away, it stays away until there's something new to do.
struct Nudge: View { @Environment(Game.self) private var game
    var body: some View { _ = game.beat; let s = game.sim.stepsNow.first
        return Group { if let s { if game.hushStep != s.id { row("goals", s.label, s.tip, pounds(s.pay), s.id) } } else if let n = game.gym.nextGrade, game.hushStep != n.name, n.checks.allSatisfy({ game.gym.met($0) }) { row("tick", "Ready for your inspection", "Pass it to become a \(n.name).", nil, n.name) } } }
    private func row(_ toy: String, _ t: String, _ d: String, _ pay: String?, _ id: String) -> some View {
        Strip(toy: toy, title: t, sub: d, hush: { game.hushStep = id }) { game.panel = .goals; game.tap() } end: { if let pay { Pill(pay) } }.accessibilityIdentifier("nudge") }
}
/// Something going on, in a line under the clock: tap it to see more, or put it away.
struct Strip<E: View>: View { @Environment(Game.self) private var game; var toy: String, title: String, sub: String, tint: Color? = nil, hush: () -> Void, go: () -> Void; @ViewBuilder var end: E
    var body: some View {
        HStack(spacing: 0) {
            Button(action: go) { HStack(spacing: 8) { Toy(toy, 44).padding(.vertical, -4); VStack(alignment: .leading, spacing: 0) { Text(title).font(.uiSubheadline.bold()).lineLimit(2).minimumScaleFactor(0.85); if !sub.isEmpty { Text(sub).font(.uiCaption).foregroundStyle(tint == nil ? Ink.text2 : .white).lineLimit(2) } }.multilineTextAlignment(.leading); Spacer(minLength: 4); end } }.buttonStyle(.squash)
            Button { hush(); game.tap() } label: { Sign("xmark").font(.system(size: 13, weight: .heavy)).foregroundStyle(Ink.text2).frame(width: 40, height: 48) }.buttonStyle(.squash).accessibilityLabel("Put away").accessibilityIdentifier("hush")
        }.padding(.leading, 8).padding(.top, 5).padding(.bottom, 8).frame(minHeight: 54).frame(maxWidth: 460).pane(19, tint: tint).frame(maxWidth: .infinity, alignment: .leading).transition(.move(edge: .top).combined(with: .opacity)) }
}

struct Feed: View { @Environment(Game.self) private var game
    static func icon(_ k: Note.Kind) -> (String, Color) { switch k { case .good: ("hand.thumbsup.fill", Ink.good); case .info: ("info.circle.fill", Ink.sky); case .warn: ("exclamationmark.triangle.fill", Ink.warn); case .bad: ("exclamationmark.octagon.fill", Ink.bad); case .goal: ("star.fill", Ink.warn) } }
    static func toy(_ k: Note.Kind) -> String { switch k { case .good: "tick"; case .info: "megaphone"; case .warn, .bad: "warn"; case .goal: "star" } }
    var body: some View { VStack(alignment: .leading, spacing: 6) { ForEach(game.news) { n in let i = Feed.icon(n.kind); Button { game.news.removeAll { $0.id == n.id }; if let x = n.x, let z = n.z { game.world.orbit.follow = nil; game.world.orbit.x = x; game.world.orbit.z = z; game.world.orbit.radius = min(16, game.world.orbit.radius) } } label: { HStack(spacing: 8) { Toy(Feed.toy(n.kind), 30); VStack(alignment: .leading, spacing: 1) { Text(n.title).font(.uiFootnote.bold()); Text(n.body).font(.uiCaption).foregroundStyle(Ink.text2).lineLimit(2).multilineTextAlignment(.leading) } }.padding(.horizontal, 9).padding(.top, 6).padding(.bottom, 9).frame(minHeight: 46).pane(16) }.buttonStyle(.squash).transition(.move(edge: .leading).combined(with: .opacity)) } }.frame(maxWidth: 300, alignment: .leading).frame(maxWidth: .infinity, alignment: .leading).animation(.snappy, value: game.news.map(\.id)) }
}

/// The five places to go. When something's on, Events says so, and takes you to it.
struct Dock: View { @Environment(Game.self) private var game
    var body: some View { _ = game.beat; let g = game.gym, l = g.life, upset = g.team.filter { g.asks($0) != nil }.count, town = l.offers.count + (l.challenge?.state == "offer" ? 1 : 0) + (l.leak != nil ? 1 : 0), ready = g.nextGrade.map { n in n.checks.allSatisfy { g.met($0) } } ?? false, on = game.sim.show
        return HStack(spacing: 6) { item(.build, "Build"); item(.team, "Team", upset); item(.gym, "Gym", town); item(.nights, "Events", toy: on?.toy, live: on != nil); item(.goals, "Goals", ready ? 1 : 0) }.padding(.horizontal, 7).padding(.top, 7).padding(.bottom, 11).frame(maxWidth: 460).background { ZStack { Chunk(fill: Ink.c(0x222e58), r: 26, lip: 4); Dots().clipShape(.rect(cornerRadius: 26)) }.shadow(color: .black.opacity(0.3), radius: 8, y: 4) } }
    private func item(_ p: Panel, _ t: String, _ n: Int = 0, toy: String? = nil, live: Bool = false) -> some View {
        Button { game.pick = nil; game.panel = p; game.tap() } label: { VStack(spacing: 0) { Toy(toy ?? p.banner.toy, 48).padding(.top, -9); Text(t).font(Skin.pixel ? .uiCaption : Skin.round(12.5, .caption)).lineLimit(1).minimumScaleFactor(0.8) }.padding(.bottom, 7).frame(maxWidth: .infinity, minHeight: 62, alignment: .bottom).background { Chunk(fill: p.banner.hue, r: 18, lip: 3.5) }.overlay(alignment: .topTrailing) { if live { Text("ON NOW").font(.system(size: 9.5, weight: .heavy, design: .rounded)).padding(.horizontal, 6).padding(.vertical, 3).background(Ink.badge, in: .capsule).offset(x: 3, y: -8) } else { Count(n: n).offset(x: 4, y: -8) } } }
            .buttonStyle(.squash).accessibilityLabel(t).accessibilityValue(live ? "Something is on now" : n > 0 ? "\(n) waiting" : "").accessibilityIdentifier("dock-\(p.rawValue)") }
}

/// Controls while something is being put down.
struct Placer: View { @Environment(Game.self) private var game
    var body: some View { if let p = game.plan { let w = p.wall ? Content.wall(p.type) : nil, name = w?.name ?? Content.object(p.type).name, cost = p.moving.map { game.sim.moveFee($0) } ?? game.gym.cost(type: p.type, wall: p.wall, width: p.width)
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) { Photo(name: (p.wall ? "wall_" : "shop_") + p.type).frame(width: 56, height: 44); Text(p.moving != nil ? "Move the \(name.lowercased())" : name).font(.uiHeadline); Spacer(); Text(cost > 0 ? pounds(cost) : "Free").font(.uiHeadline).monospacedDigit().foregroundStyle(p.moving != nil && cost == 0 ? Ink.good : Ink.go) }
            Label(p.trouble ?? "Drag it, or tap where you’d like it", systemImage: p.trouble == nil ? "hand.draw.fill" : "exclamationmark.triangle.fill").font(.uiFootnote).foregroundStyle(p.trouble == nil ? Ink.text2 : Ink.bad)
            if let w, p.moving == nil { HStack(spacing: 8) { if w.widths.count > 1 { Button { game.widen(-1) } label: { Sign("minus") }.buttonStyle(.push).disabled(p.width == w.widths.first).accessibilityLabel("Narrower"); Text("\(p.width) m").font(.uiSubheadline.bold()).monospacedDigit().frame(minWidth: 36); Button { game.widen(1) } label: { Sign("plus") }.buttonStyle(.push).disabled(p.width == w.widths.last).accessibilityLabel("Wider") }; Swatches(now: p.color) { game.plan?.color = $0; game.tick() } } }
            HStack(spacing: 8) { Button("Cancel") { game.plan = nil; game.tap() }.buttonStyle(.push).accessibilityIdentifier("cancel"); Button { game.turn() } label: { Label("Turn", systemImage: "rotate.right.fill") }.buttonStyle(.push); Button(p.moving != nil ? "Put it here" : "Build") { game.place() }.buttonStyle(Push(fill: Ink.go, ink: Ink.dark, wide: true)).disabled(p.trouble != nil).accessibilityIdentifier("place") }
        }.padding(14).padding(.bottom, 3).pane(24) } }
}
struct Swatches: View { var now: String, choose: (String) -> Void
    var body: some View { ScrollView(.horizontal) { HStack(spacing: 2) { ForEach(Content.shared.palettes) { c in Button { choose(c.value) } label: { Circle().fill(Color(hex: c.value)).frame(width: 30, height: 30).overlay(Circle().strokeBorder(now == c.value ? .white : .white.opacity(0.2), lineWidth: now == c.value ? 3 : 1)).frame(width: 40, height: 44).contentShape(.rect) }.buttonStyle(.plain).accessibilityLabel(c.name).accessibilityAddTraits(now == c.value ? .isSelected : []) } } }.scrollIndicators(.hidden) } }

struct DaySheet: View { @Environment(Game.self) private var game; var day: DayBook
    var body: some View { let net = day.takings - day.costs
        VStack(spacing: 12) { Toy(net >= 0 ? "moon" : "rain", 84).padding(.top, -34).padding(.bottom, -8); Text("Day \(day.day + 1) is done").font(.uiTitle2.bold()); Text("\(day.visitors) people came and finished \(day.sends) routes between them.").small().multilineTextAlignment(.center)
            VStack(spacing: 0) { Line(label: "Took", value: pounds(day.takings), tint: Ink.good, toy: "money"); Line(label: "Spent", value: pounds(day.costs), toy: "tag"); Line(label: net >= 0 ? "Made" : "Lost", value: pounds(abs(net)), tint: net >= 0 ? Ink.good : Ink.bad, toy: "chart"); Divider().overlay(Ink.line).padding(.vertical, 6); Line(label: "New members", value: "\(day.joined)", toy: "team"); if day.left > 0 { Line(label: "Members who left", value: "\(day.left)", tint: Ink.warn, toy: "door") }; Line(label: "Mood on the way out", value: "\(Int(day.happy * 100))%", tint: Ink.mood(day.happy), toy: "heart") }
            if let w = game.sim.gym.wants.max(by: { $0.value < $1.value }), w.value > 3, let t = Want(rawValue: w.key) { Label { VStack(alignment: .leading) { Text("Heard most: \(t.title.lowercased())").font(.uiSubheadline.bold()); Text(t.answer).small() } } icon: { Toy(Toy.of(t.symbol) ?? "wants", 36) }.frame(maxWidth: .infinity, alignment: .leading).padding(12).card(Ink.panel2, r: 14) }
            Button("On to \(weekdays[(day.day + 1) % 7])") { game.day = nil; game.tap() }.buttonStyle(Push(fill: Ink.go, ink: Ink.dark, wide: true)).accessibilityIdentifier("nextday")
        }.padding(20).frame(maxWidth: 360).pane(30).shadow(radius: 24).padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.black.opacity(0.35)) }
}
struct Cheer: View { @Environment(Game.self) private var game; var cheers: Cheers
    var body: some View { VStack(spacing: 12) { Toy("prizes", 110).padding(.top, -44); Text(cheers.title).font(.uiTitle2.bold()).multilineTextAlignment(.center); Text(cheers.text).small().multilineTextAlignment(.center); Button("Lovely") { game.celebrate = nil; game.tap() }.buttonStyle(Push(fill: Ink.go, ink: Ink.dark, wide: true)) }.padding(22).frame(maxWidth: 340).pane(30).padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.black.opacity(0.35)) } }
/// Shown while the next building is put together.
struct Waiting: View { var text: String
    var body: some View { VStack(spacing: 14) { Toy("build", 110); ProgressView().controlSize(.large).tint(.white); Text(text).font(.uiTitle3.bold()).multilineTextAlignment(.center) }.foregroundStyle(.white).padding(24).frame(maxWidth: .infinity, maxHeight: .infinity).background { Paper() }.contentShape(.rect).ignoresSafeArea().accessibilityElement(children: .combine) }
}
