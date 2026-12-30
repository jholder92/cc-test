import SwiftUI

/// What the three dials mean.
struct TeamKey: View { var body: some View { Wrap(gap: 14) { bit("star.fill", Ink.violet, "Skill"); bit("bolt.fill", Ink.sky, "Energy"); bit("heart.fill", Ink.good, "Mood") } }
    private func bit(_ i: String, _ c: Color, _ t: String) -> some View { Label { Text(t).foregroundStyle(Ink.text2) } icon: { Sign(i).foregroundStyle(c) }.font(.uiCaption) } }
struct TraitList: View { var traits: [String], long: Bool
    var body: some View { let l = traits.compactMap { Trait.of($0) }; if !l.isEmpty { VStack(alignment: .leading, spacing: 3) { ForEach(l) { t in (Text(t.name + "  ").bold().foregroundColor(.white) + Text(t.desc).foregroundColor(Ink.text2)).font(.uiCaption).fixedSize(horizontal: false, vertical: true) } }.frame(maxWidth: .infinity, alignment: .leading) } } }
/// A small dial with a picture in the middle.
struct Dial: View { var value: Double, icon: String, tint: Color, name: String
    var body: some View { ZStack { Circle().stroke(Ink.text2.opacity(0.18), lineWidth: 3.5); Circle().trim(from: 0, to: max(0.03, clamp(value, 0, 1))).stroke(tint, style: StrokeStyle(lineWidth: 3.5, lineCap: .round)).rotationEffect(.degrees(-90)); Sign(icon).font(.system(size: 11, weight: .bold)).foregroundStyle(tint) }.frame(width: 32, height: 32).accessibilityElement().accessibilityLabel(name).accessibilityValue("\(Int(value * 100))%") } }

/// Somebody on the team: how they are, what's bothering them, and what you can do about it.
struct WorkerCard: View { @Environment(Game.self) private var game; var w: Worker, letGo: () -> Void
    private func said(_ f: Feeling) -> String { switch f.ask { case .pay: "“I could earn more somewhere else.”"; case .rest: game.gym.staffSeats > 0 ? "“There’s never a seat free on my break.”" : "“There’s nowhere to sit down on my break.”"; case .tired: "“I’m worn out by the end of the day.”"; case .clash: "“\(game.gym.bonds(w).last?.0.first ?? "Somebody") and I don’t get on.”"; case nil: f.text } }
    static func now(_ w: Worker, _ game: Game) -> String { let g = game.gym; if w.training { let n = max(1, w.away - g.day); return "On a course, back \(n == 1 ? "tomorrow" : "in \(n) days")" }; if let a = game.sim.agents.first(where: { $0.worker == w.id }) { return a.task }; return w.shift == "late" && g.minute < Worker.lateIn ? "In from half past two" : "Off home" }
    var body: some View { let g = game.gym
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) { Face(look: "\(w.role)/\(w.look)", size: 60); VStack(alignment: .leading, spacing: 1) { Text(w.name).font(.uiHeadline).multilineTextAlignment(.leading); Text(Content.role(w.role).name).small(); Text(WorkerCard.now(w, game)).font(.uiCaption).foregroundStyle(Ink.sky).multilineTextAlignment(.leading) }; Spacer(minLength: 0)
                Dial(value: w.skill, icon: "star.fill", tint: Ink.violet, name: "Skill"); Dial(value: 1 - w.tired, icon: "bolt.fill", tint: Ink.sky, name: "Energy"); Dial(value: w.mood, icon: "heart.fill", tint: Ink.mood(w.mood), name: "Mood") }
            if let f = g.asks(w) { HStack(spacing: 10) { Text(said(f)).font(.uiFootnote).foregroundStyle(Ink.warn).fixedSize(horizontal: false, vertical: true); Spacer(minLength: 0); fix(f) } }
            Divider().overlay(Ink.line); more(g) }.padding(14).card(Ink.panel2, r: 20) }
    @ViewBuilder private func fix(_ f: Feeling) -> some View {
        if f.ask == .rest { Button("Add a table") { game.begin("staff_table", wall: false) }.buttonStyle(.go) }
        else if let r = game.sim.remedy(w) { Button(r.label) { r.go(); game.beat += 1; game.sound.play("join"); game.sim.tell(.good, r.done, "Mood takes a few days to catch up.") }.buttonStyle(.go) } }
    @ViewBuilder private func more(_ g: Gym) -> some View { let gap = g.moodAhead(w) - w.mood
        VStack(alignment: .leading, spacing: 5) {
            HStack { Text("How \(w.first) feels").font(.uiSubheadline.bold()); Spacer(); Label(gap > 0.03 ? "Getting better" : gap < -0.03 ? "Getting worse" : "Steady", systemImage: gap > 0.03 ? "arrow.up.right" : gap < -0.03 ? "arrow.down.right" : "arrow.right").font(.uiCaption.bold()).foregroundStyle(gap > 0.03 ? Ink.good : gap < -0.03 ? Ink.warn : Ink.text2) }
            ForEach(g.feelings(w)) { f in HStack(alignment: .firstTextBaseline, spacing: 8) { Sign(f.v > 0.005 ? "plus.circle.fill" : f.v < -0.005 ? "minus.circle.fill" : "equal.circle.fill").foregroundStyle(f.v > 0.005 ? Ink.good : f.v < -0.005 ? Ink.warn : Ink.text3); Text(f.text).foregroundStyle(Ink.text2) }.font(.uiFootnote) } }
        pay(); hours(); course(g); TraitList(traits: w.traits, long: true)
        Wrap { if let a = game.sim.agents.first(where: { $0.worker == w.id }) { Button { game.panel = nil; game.pick = .person(a.id); game.world.orbit.x = a.x; game.world.orbit.z = a.z; game.world.orbit.radius = min(14, game.world.orbit.radius); game.tap() } label: { Label("Find \(w.first)", systemImage: "eye.fill") }.buttonStyle(.push) }; Button("Let go") { letGo() }.buttonStyle(.risky) } }
    private func pay() -> some View { HStack(spacing: 4) { VStack(alignment: .leading, spacing: 1) { Text("Pay").font(.uiSubheadline.bold()); Text("The going rate is \(pounds(w.hopes))").font(.uiCaption).foregroundStyle(Ink.text2) }; Spacer(minLength: 0); step("minus", -5); Text(pounds(w.wage)).font(.uiSubheadline.bold()).monospacedDigit().frame(minWidth: 48); step("plus", 5) } }
    private func step(_ i: String, _ by: Double) -> some View { Button { game.sim.pay(w.id, w.wage + by); game.beat += 1; game.tick() } label: { Sign(i).font(.uiFootnote.bold()).frame(width: 32, height: 32).background { Chunk(fill: Ink.panel3, r: 11, lip: 2) }.frame(width: 44, height: 44).contentShape(.rect) }.buttonStyle(.plain).accessibilityLabel(by > 0 ? "Pay more" : "Pay less") }
    private func hours() -> some View { VStack(alignment: .leading, spacing: 6) { Text("Hours").font(.uiSubheadline.bold()); HStack(spacing: 6) { ForEach([("all", "All day"), ("early", "Until 3"), ("late", "From 2:30")], id: \.0) { h in Button(h.1) { game.sim.shift(w.id, h.0); game.beat += 1; game.tap() }.buttonStyle(Push(fill: w.shift == h.0 ? Ink.accent : Ink.panel3)).accessibilityAddTraits(w.shift == h.0 ? .isSelected : []) } } } }
    @ViewBuilder private func course(_ g: Gym) -> some View { let to = min(1, w.skill + 0.1), cost = game.sim.trainCost(w)
        VStack(alignment: .leading, spacing: 6) { Text("Training").font(.uiSubheadline.bold())
            if w.skill >= 0.95 { Text("\(w.first) is as good as anybody gets. There’s nothing left to teach.").small() }
            else { Text("\(Gym.gain(w.role, w.skill, to)). Two days away, so somebody else has to cover. The going rate rises to about \(pounds(w.rate(to))).").small(); Button(w.training ? "On a course now" : "Send on a course, \(pounds(cost))") { if game.sim.train(w.id) { game.sound.play("join"); game.sim.tell(.good, "\(w.name) is off on a course", "Back in two days.") }; game.beat += 1 }.buttonStyle(.push).disabled(w.training || !game.sim.can(cost)).accessibilityIdentifier("train-\(w.role)") } } }
}
/// The same person, in one line of a list.
struct WorkerRow: View { @Environment(Game.self) private var game; var w: Worker
    var body: some View { HStack(spacing: 12) { Face(look: "\(w.role)/\(w.look)", size: 44); VStack(alignment: .leading, spacing: 2) { Text(w.name).font(.uiBody).lineLimit(2); Text(Content.role(w.role).name).font(.uiCaption).foregroundStyle(Ink.text2); if let f = game.gym.asks(w) { Text(f.text).font(.uiCaption).foregroundStyle(Ink.warn).lineLimit(3).fixedSize(horizontal: false, vertical: true) } else { Text(WorkerCard.now(w, game)).font(.uiCaption).foregroundStyle(Ink.sky).lineLimit(2) } }; Spacer(minLength: 4)
        Dial(value: w.skill, icon: "star.fill", tint: Ink.violet, name: "Skill"); Dial(value: 1 - w.tired, icon: "bolt.fill", tint: Ink.sky, name: "Energy"); Dial(value: w.mood, icon: "heart.fill", tint: Ink.mood(w.mood), name: "Mood") } }
}
