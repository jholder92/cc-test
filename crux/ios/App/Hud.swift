import SwiftUI

struct Hud: View {
    @Environment(Game.self) private var game
    var body: some View {
        GeometryReader { g in let wide = g.size.width > g.size.height
            ZStack {
                VStack(spacing: 8) { TopBar(wide: wide); if game.panel == nil && !game.making && game.pick == nil { HStack(alignment: .top, spacing: 8) { Nudge().frame(maxWidth: 340); Spacer(minLength: 0); VStack(alignment: .trailing, spacing: 8) { TownChip(); BuzzChip() } }; TroubleChip(); ShowChip(); Speaker() }; Spacer(minLength: 0)
                    if game.panel == nil && !game.making && game.pick == nil { if let h = game.hint { Text(h).font(.uiFootnote.weight(.semibold)).multilineTextAlignment(.center).padding(.horizontal, 14).padding(.vertical, 10).card(Ink.panel.opacity(0.95), r: 14).allowsHitTesting(false).transition(.opacity) }; Feed(); Asking() }
                    if game.sketch != nil { Sketcher().frame(maxWidth: 480) } else if game.plan != nil { Placer().frame(maxWidth: 480) } else if game.panel == nil && game.pick == nil { Dock() }
                }.padding(.horizontal, 10).padding(.vertical, 6)
                if !game.making, game.panel != nil || game.pick != nil {
                    Sheet { if let p = game.panel { PanelView(panel: p) } else if let k = game.pick { Inspector(pick: k) } }
                        .frame(width: wide ? 380 : nil, height: wide ? nil : game.sheet(g.size.height)).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: wide ? .trailing : .bottom).padding(wide ? .vertical : .bottom, 6).padding(.horizontal, 6).transition(.move(edge: wide ? .trailing : .bottom).combined(with: .opacity))
                }
                if let d = game.day { DaySheet(day: d) } else if let t = game.celebrate { Cheer(cheers: t) } else if let n = game.gym.life.awards.last, game.gym.life.show { AwardsSheet(night: n) } else if game.facing, game.panel == nil, !game.making, game.pick == nil, let c = game.crisis { CrisisCard(crisis: c) } else if game.asking, let c = game.gym.life.choice { ChoiceCard(choice: c) }
            }.animation(.snappy(duration: 0.28), value: game.panel).animation(.snappy(duration: 0.28), value: game.pick).animation(.snappy(duration: 0.28), value: game.making).animation(.snappy(duration: 0.28), value: game.said).animation(.snappy(duration: 0.28), value: game.hint).animation(.snappy(duration: 0.28), value: game.asking).animation(.snappy(duration: 0.28), value: game.facing)
        }.foregroundStyle(.white)
    }
}

struct TopBar: View { @Environment(Game.self) private var game; var wide: Bool
    var body: some View { let g = game.gym
        HStack(alignment: .top, spacing: 8) {
            Button { game.panel = game.panel == .money ? nil : .money; game.pick = nil; game.tap() } label: { VStack(alignment: .leading, spacing: 1) { Text(g.unlimited ? "No limit" : pounds(g.money)).font(.uiHeadline).monospacedDigit().contentTransition(.numericText()).foregroundStyle(g.money < 0 ? Ink.bad : .white); HStack(spacing: 5) { Stars(value: g.rep); Text("\(g.members) members").font(.uiCaption).foregroundStyle(Ink.text2) } }.padding(.horizontal, 12).frame(minHeight: 48).card(Ink.panel.opacity(0.94)) }.buttonStyle(.plain).accessibilityHint("Opens money").accessibilityIdentifier("money")
            Spacer(minLength: 0)
            HStack(spacing: 0) {
                VStack(alignment: .trailing, spacing: 1) { Text(clock(g.minute)).font(.uiHeadline).monospacedDigit(); Text("\(weekdays[g.day % 7]), day \(g.day + 1)").font(.uiCaption).foregroundStyle(Ink.text2) }.padding(.leading, 12).padding(.trailing, 2)
                Button { game.paused.toggle(); game.tap() } label: { Sign(game.paused ? "play.fill" : "pause.fill").font(.uiBody.bold()).foregroundStyle(game.paused ? Ink.good : .white).frame(width: 44, height: 48).contentShape(.rect) }.accessibilityLabel(game.paused ? "Carry on" : "Pause").accessibilityIdentifier("pause")
                Button { game.speed = game.speed % 3 + 1; game.paused = false; game.tap() } label: { Text(["1×", "2×", "4×"][game.speed - 1]).font(.uiSubheadline.bold()).monospacedDigit().foregroundStyle(game.speed > 1 ? Ink.sky : .white).frame(width: 44, height: 48).contentShape(.rect) }.accessibilityLabel("Speed \(["1", "2", "4"][game.speed - 1]) times").accessibilityIdentifier("speed")
            }.buttonStyle(.plain).card(Ink.panel.opacity(0.94))
        }
    }
}

/// The one thing worth doing next.
struct Nudge: View { @Environment(Game.self) private var game
    var body: some View { _ = game.beat; let s = game.sim.stepsNow.first
        return Group { if let s { row("flag.fill", s.label, s.tip, pounds(s.pay)) } else if let n = game.gym.nextGrade, n.checks.allSatisfy({ game.gym.met($0) }) { row("checkmark.seal.fill", "Ready for your inspection", "Pass it to become a \(n.name).", nil) } } }
    private func row(_ i: String, _ t: String, _ d: String, _ pay: String?) -> some View { Button { game.panel = .goals; game.tap() } label: { HStack(spacing: 10) { Sign(i).foregroundStyle(Ink.warn); VStack(alignment: .leading, spacing: 1) { Text(t).font(.uiSubheadline.bold()); Text(d).font(.uiCaption).foregroundStyle(Ink.text2).multilineTextAlignment(.leading) }; Spacer(minLength: 0); if let pay { Text(pay).font(.uiSubheadline.bold()).foregroundStyle(Ink.good) } }.padding(.horizontal, 12).padding(.vertical, 8).frame(minHeight: 48).card(Ink.panel.opacity(0.9)) }.buttonStyle(.plain).accessibilityIdentifier("nudge") }
}

struct Feed: View { @Environment(Game.self) private var game
    static func icon(_ k: Note.Kind) -> (String, Color) { switch k { case .good: ("hand.thumbsup.fill", Ink.good); case .info: ("info.circle.fill", Ink.sky); case .warn: ("exclamationmark.triangle.fill", Ink.warn); case .bad: ("exclamationmark.octagon.fill", Ink.bad); case .goal: ("star.fill", Ink.warn) } }
    var body: some View { VStack(alignment: .leading, spacing: 6) { ForEach(game.news) { n in let i = Feed.icon(n.kind); Button { game.news.removeAll { $0.id == n.id }; if let x = n.x, let z = n.z { game.world.orbit.follow = nil; game.world.orbit.x = x; game.world.orbit.z = z; game.world.orbit.radius = min(16, game.world.orbit.radius) } } label: { HStack(alignment: .top, spacing: 8) { Sign(i.0).foregroundStyle(i.1).font(.uiFootnote); VStack(alignment: .leading, spacing: 1) { Text(n.title).font(.uiFootnote.bold()); Text(n.body).font(.uiCaption).foregroundStyle(Ink.text2).lineLimit(2).multilineTextAlignment(.leading) } }.padding(.horizontal, 10).padding(.vertical, 7).frame(minHeight: 44).card(Ink.panel.opacity(0.88), r: 12) }.buttonStyle(.plain).transition(.move(edge: .leading).combined(with: .opacity)) } }.frame(maxWidth: 300, alignment: .leading).frame(maxWidth: .infinity, alignment: .leading).animation(.snappy, value: game.news.map(\.id)) }
}

struct Dock: View { @Environment(Game.self) private var game
    var body: some View { let g = game.gym, wants = g.wants.values.filter { $0 > 3 }.count
        HStack(spacing: 0) { item(.build, "hammer.fill", "Build"); item(.team, "person.2.fill", "Team"); item(.grow, "arrow.up.circle.fill", "Grow"); item(.wants, "bubble.left.fill", "Wants", wants); item(.goals, "flag.checkered", "Goals"); item(.nights, "calendar", "Events"); item(.settings, "gearshape.fill", "More") }.padding(.horizontal, 4).card(Ink.panel.opacity(0.96), r: 20).frame(maxWidth: 520) }
    private func item(_ p: Panel, _ i: String, _ t: String, _ n: Int = 0) -> some View { Button { game.panel = p; game.pick = nil; game.tap() } label: { VStack(spacing: 3) { Sign(i).font(.uiTitle3).frame(height: 24).overlay(alignment: .topTrailing) { if n > 0 { Text("\(n)").font(.uiCaption2.bold()).foregroundStyle(Ink.deep).frame(minWidth: 17, minHeight: 17).background(Ink.warn, in: .circle).offset(x: 11, y: -6) } }; Text(t).font(.uiCaption2.weight(.semibold)).foregroundStyle(Ink.text2) }.frame(maxWidth: .infinity, minHeight: 56).contentShape(.rect) }.buttonStyle(.plain).accessibilityLabel(t).accessibilityIdentifier("dock-\(p.rawValue)") }
}

/// A menu or a card. The way out is always in the same corner, on top of whatever is inside; pulling the top down does the same.
struct Sheet<C: View>: View { @Environment(Game.self) private var game; @ViewBuilder var content: C
    var body: some View {
        VStack(spacing: 0) { content }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top).card(Ink.panel.opacity(0.98), r: 22).clipShape(Skin.shape(22))
            .overlay(alignment: .top) { Capsule().fill(Ink.text3.opacity(0.7)).frame(width: 38, height: 5).padding(.top, 6).accessibilityHidden(true) }
            .overlay(alignment: .topTrailing) { CloseButton().padding(10) }
            .shadow(color: .black.opacity(0.35), radius: 14, y: 4)
    }
}
struct CloseButton: View { @Environment(Game.self) private var game
    var body: some View {
        Button { game.shut() } label: { Label("Close", systemImage: "xmark").font(.uiSubheadline.bold()).foregroundStyle(Ink.deep).padding(.horizontal, 14).frame(minHeight: 44).background { if Skin.pixel { Tile(fill: .white, r: 10) } else { Capsule().fill(.white) } }.contentShape(.rect) }
            .buttonStyle(.plain).accessibilityIdentifier("close")
    }
}
struct PanelHead: View { @Environment(Game.self) private var game; var title: String; var sub: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 0) { Text(title).font(.uiTitle3.bold()).accessibilityAddTraits(.isHeader); if let sub { Text(sub).small() } }
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading).padding(.leading, 16).padding(.trailing, 118).padding(.top, 12).padding(.bottom, 6).contentShape(.rect)
            .gesture(DragGesture(minimumDistance: 12).onEnded { d in if d.translation.height > 50 { game.shut() } })
    }
}

/// Controls while something is being put down.
struct Placer: View { @Environment(Game.self) private var game
    var body: some View { if let p = game.plan { let w = p.wall ? Content.wall(p.type) : nil, name = w?.name ?? Content.object(p.type).name, cost = p.moving.map { game.sim.moveFee($0) } ?? game.gym.cost(type: p.type, wall: p.wall, width: p.width)
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) { Text(p.moving != nil ? "Move the \(name.lowercased())" : name).font(.uiHeadline); Spacer(); Text(cost > 0 ? pounds(cost) : "Free").font(.uiHeadline).monospacedDigit().foregroundStyle(p.moving != nil && cost == 0 ? Ink.good : .white) }
            Label(p.trouble ?? "Drag it, or tap where you’d like it", systemImage: p.trouble == nil ? "hand.draw.fill" : "exclamationmark.triangle.fill").font(.uiFootnote).foregroundStyle(p.trouble == nil ? Ink.text2 : Ink.bad)
            if let w, p.moving == nil { HStack(spacing: 8) { if w.widths.count > 1 { Button { game.widen(-1) } label: { Sign("minus") }.buttonStyle(.push).disabled(p.width == w.widths.first).accessibilityLabel("Narrower"); Text("\(p.width) m").font(.uiSubheadline.bold()).monospacedDigit().frame(minWidth: 36); Button { game.widen(1) } label: { Sign("plus") }.buttonStyle(.push).disabled(p.width == w.widths.last).accessibilityLabel("Wider") }; Swatches(now: p.color) { game.plan?.color = $0; game.tick() } } }
            HStack(spacing: 8) { Button("Cancel") { game.plan = nil; game.tap() }.buttonStyle(.push).accessibilityIdentifier("cancel"); Button { game.turn() } label: { Label("Turn", systemImage: "rotate.right.fill") }.buttonStyle(.push); Button(p.moving != nil ? "Put it here" : "Build") { game.place() }.buttonStyle(Push(fill: Ink.good, ink: Ink.deep, wide: true)).disabled(p.trouble != nil).accessibilityIdentifier("place") }
        }.padding(14).card(Ink.panel.opacity(0.97), r: 22) } }
}
struct Swatches: View { var now: String, choose: (String) -> Void
    var body: some View { ScrollView(.horizontal) { HStack(spacing: 2) { ForEach(Content.shared.palettes) { c in Button { choose(c.value) } label: { Circle().fill(Color(hex: c.value)).frame(width: 30, height: 30).overlay(Circle().strokeBorder(now == c.value ? .white : .white.opacity(0.2), lineWidth: now == c.value ? 3 : 1)).frame(width: 40, height: 44).contentShape(.rect) }.buttonStyle(.plain).accessibilityLabel(c.name).accessibilityAddTraits(now == c.value ? .isSelected : []) } } }.scrollIndicators(.hidden) } }

struct DaySheet: View { @Environment(Game.self) private var game; var day: DayBook
    var body: some View { let net = day.takings - day.costs
        VStack(spacing: 14) { Text("Day \(day.day + 1) is done").font(.uiTitle2.bold()); Text("\(day.visitors) people came and finished \(day.sends) routes between them.").small().multilineTextAlignment(.center)
            VStack(spacing: 0) { Line(label: "Took", value: pounds(day.takings), tint: Ink.good); Line(label: "Spent", value: pounds(day.costs)); Line(label: net >= 0 ? "Made" : "Lost", value: pounds(abs(net)), tint: net >= 0 ? Ink.good : Ink.bad); Divider().overlay(Ink.line).padding(.vertical, 6); Line(label: "New members", value: "\(day.joined)"); if day.left > 0 { Line(label: "Members who left", value: "\(day.left)", tint: Ink.warn) }; Line(label: "Mood on the way out", value: "\(Int(day.happy * 100))%", tint: Ink.mood(day.happy)) }
            if let w = game.sim.gym.wants.max(by: { $0.value < $1.value }), w.value > 3, let t = Want(rawValue: w.key) { Label { VStack(alignment: .leading) { Text("Heard most: \(t.title.lowercased())").font(.uiSubheadline.bold()); Text(t.answer).small() } } icon: { Sign(t.symbol).foregroundStyle(Ink.warn) }.frame(maxWidth: .infinity, alignment: .leading).padding(12).card(Ink.panel2, r: 14) }
            Button("On to \(weekdays[(day.day + 1) % 7])") { game.day = nil; game.tap() }.buttonStyle(Push(fill: Ink.accent, wide: true)).accessibilityIdentifier("nextday")
        }.padding(20).frame(maxWidth: 360).card(Ink.panel, r: 24).shadow(radius: 24).padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.black.opacity(0.35)) }
}
struct Cheer: View { @Environment(Game.self) private var game; var cheers: Cheers
    var body: some View { VStack(spacing: 14) { Sign("trophy.fill").font(.system(size: 52)).foregroundStyle(Ink.warn); Text(cheers.title).font(.uiTitle2.bold()).multilineTextAlignment(.center); Text(cheers.text).small().multilineTextAlignment(.center); Button("Lovely") { game.celebrate = nil; game.tap() }.buttonStyle(Push(fill: Ink.accent, wide: true)) }.padding(22).frame(maxWidth: 340).card(Ink.panel, r: 24).padding(16).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.black.opacity(0.35)) } }
/// Shown while the next building is put together.
struct Waiting: View { var text: String
    var body: some View { VStack(spacing: 14) { ProgressView().controlSize(.large).tint(.white); Text(text).font(.uiTitle3.bold()).multilineTextAlignment(.center) }.foregroundStyle(.white).padding(24).frame(maxWidth: .infinity, maxHeight: .infinity).background(Ink.deep).contentShape(.rect).ignoresSafeArea().accessibilityElement(children: .combine) }
}
