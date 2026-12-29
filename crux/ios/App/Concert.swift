import SceneKit
import SwiftUI

/// Big nights, as you see them: the stage and its lights, the band's gear, and flags over the door for opening day.
final class Gig {
    private let root: SCNNode; private var kit: Models?, asked = false, rig: GigRig?, whose: ObjectIdentifier?, nodes: [SCNNode] = [], cloth: SCNNode?, haze: SCNNode?, pools: SCNNode?, welcome: SCNNode?
    init(_ root: SCNNode) { self.root = root }
    /// `chest`: where somebody is, in the gym's own space.
    func update(_ sim: Sim, _ goods: Things, _ dt: Double, _ gone: Double, chest: (Int) -> V3?) {
        opening(sim); guard let s = sim.show else { if whose != nil { clear() }; ready(sim, goods); return }
        ready(sim, goods, now: true); if whose != ObjectIdentifier(s) { clear(); whose = ObjectIdentifier(s); rig = GigRig(s, sim) }; guard let rig, let kit else { return }
        if nodes.count != rig.pieces.count { nodes.forEach { $0.removeFromParentNode() }; nodes = rig.pieces.map { p in let n = SCNNode(); for i in kit.pack.head.items?["gig~" + p.item] ?? [] { n.addChildNode(SCNNode(geometry: kit.shape(i))) }; root.addChildNode(n); return n }; let n = SCNNode(geometry: Gig.shape(rig.bunting, Gig.flags)); root.addChildNode(n); cloth = n
            haze = SCNNode(); haze!.castsShadow = false; haze!.renderingOrder = 14; root.addChildNode(haze!); pools = SCNNode(); pools!.castsShadow = false; pools!.renderingOrder = 12; root.addChildNode(pools!) }
        rig.step(s, sim, dt == 0 ? 0 : gone, calm: UIAccessibility.isReduceMotionEnabled, chest: chest)
        for (n, p) in zip(nodes, rig.pieces) { let hide = p.size < 0.01; if n.isHidden != hide { n.isHidden = hide }; if hide { continue }; n.position = vec(p.at); n.orientation = SCNQuaternion(Float(p.turn.x), Float(p.turn.y), Float(p.turn.z), Float(p.turn.w)); let k = Float(p.size); n.scale = SCNVector3(k, k * Float(p.tall), k) }
        haze!.geometry = rig.haze.i.isEmpty ? nil : Gig.shape(rig.haze, Gig.beam); pools!.geometry = rig.pools.i.isEmpty ? nil : Gig.shape(rig.pools, Gig.pool)
    }
    /// The gear is only read when there's something on today, and the camera and boom for a day's filming.
    private func ready(_ sim: Sim, _ goods: Things, now: Bool = false) { if asked { return }; let g = sim.gym; guard now || g.bookings.contains(where: { !$0.done && $0.day == g.day }) || g.life.tv.map({ !$0.done && $0.day == g.day }) ?? false else { return }; asked = true; Models.fetch("gig") { [weak self] in let m = Models("gig"); self?.kit = m; goods.add(m) } }
    private func clear() { for n in nodes + [cloth, haze, pools].compactMap({ $0 }) { n.removeFromParentNode() }; nodes = []; cloth = nil; haze = nil; pools = nil; rig = nil; whose = nil }
    private func opening(_ sim: Sim) {
        if sim.gym.day > 1 { welcome?.removeFromParentNode(); welcome = nil; return }; if welcome != nil { return }
        let o = GigRig.opening(), n = SCNNode(); n.addChildNode(SCNNode(geometry: Gig.shape(o.flags, Gig.flags))); n.addChildNode(SCNNode(geometry: Gig.shape(o.balloons, Gig.rubber))); root.addChildNode(n); welcome = n
    }
    private static func shape(_ s: Shape, _ m: SCNMaterial) -> SCNGeometry { let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [m]; return g }
    private static func glowing(_ name: String, _ look: Any) -> SCNMaterial { let m = SCNMaterial(); m.name = name; m.lightingModel = .constant; m.diffuse.contents = look; m.diffuse.mipFilter = .linear; m.blendMode = .add; m.transparency = 0.999; m.writesToDepthBuffer = false; m.isDoubleSided = true; m.shaderModifiers = [.fragment: Look.film]; return m }
    private static let beam = glowing("beam", UIColor.white), pool: SCNMaterial = glowing("pool", Picture.named("glint") as Any)
    private static func plain(_ name: String, _ rough: Double, _ f: Finish) -> SCNMaterial { let m = SCNMaterial(); m.name = name; m.lightingModel = .physicallyBased; m.isDoubleSided = true; m.diffuse.contents = UIColor.white; m.metalness.contents = NSNumber(value: 0); m.roughness.contents = NSNumber(value: rough); Look.dress(m, f); return m }
    private static let flags = plain("bunting", 0.9, Finish()), rubber = plain("balloon", 0.28, Finish(coat: 0.7))
}

// ---------------------------------------------------------------- the menu
struct NightsPanel: View { @Environment(Game.self) private var game; @State private var trouble: String?; @State private var open: String?
    var body: some View { let g = game.gym
        PanelHead(title: "Events", sub: g.has("r_events") ? "Ticket money, new faces and a name for yourself" : nil)
        Scroller {
            if !g.has("r_events") { Label("Pass your inspection to put on events.", systemImage: "lock.fill").font(.uiSubheadline).foregroundStyle(Ink.text2) }
            if let s = game.sim.show { OnNow(show: s) }
            ForEach(g.bookings.filter { !$0.done && $0.id != game.sim.show?.booking }.sorted { $0.day < $1.day }) { b in if let n = NightDef.find(b.night) { booked(b, n, g) } }
            if let p = g.life.tv, !p.done { Label("\(Sim.channel) are filming here \(p.day == g.day ? "today" : "tomorrow") from midday", systemImage: "video.fill").font(.uiSubheadline.bold()).foregroundStyle(Ink.sky) }
            if let t = trouble { Text(t).font(.uiFootnote.bold()).foregroundStyle(Ink.warn) }
            Heading("Put something on"); ForEach(NightDef.all) { n in card(n, g) }
            DisasterCard()
        } }
    private func booked(_ b: Booking, _ n: NightDef, _ g: Gym) -> some View { HStack { Label { VStack(alignment: .leading, spacing: 1) { Text(b.day == g.day ? "\(n.name) is today" : "\(n.name) on \(weekdays[b.day % 7]), day \(b.day + 1)").font(.uiSubheadline.bold()); Text("Doors at \(n.doors)").font(.uiCaption).foregroundStyle(Ink.text2) } } icon: { Sign("calendar.badge.checkmark").foregroundStyle(Ink.good) }; Spacer(); Button("Cancel") { game.sim.cancel(b.id); game.beat += 1; game.tap() }.buttonStyle(.risky).accessibilityLabel("Cancel \(n.name)") }.padding(12).card(Ink.panel2) }
    private func icon(_ n: NightDef) -> String { switch n.format { case "pop": "music.mic"; case "guest": "star.fill"; case "speed": "stopwatch.fill"; case "comp": "trophy.fill"; default: "party.popper.fill" } }
    private func card(_ n: NightDef, _ g: Gym) -> some View { let no = game.sim.lacking(n), here = open == n.id
        return VStack(alignment: .leading, spacing: 8) {
            Button { withAnimation(.snappy) { open = here ? nil : n.id }; trouble = nil; game.tap() } label: { HStack(alignment: .top, spacing: 10) { Sign(icon(n)).foregroundStyle(no == nil ? Ink.warn : Ink.text3).frame(width: 24); VStack(alignment: .leading, spacing: 3) { Text(n.name).font(.uiHeadline); if let no { Label(no, systemImage: "lock.fill").font(.uiCaption).foregroundStyle(Ink.text3) } else { Text("About \(game.sim.turnout(n)) people at \(pounds(n.ticket)) each").font(.uiCaption).foregroundStyle(Ink.text2) } }; Spacer(minLength: 0); Text(pounds(n.cost)).font(.uiHeadline).monospacedDigit(); Sign("chevron.down").font(.uiCaption.bold()).foregroundStyle(Ink.text3).rotationEffect(.degrees(here ? 180 : 0)).padding(.top, 4) }.multilineTextAlignment(.leading).frame(minHeight: 44).contentShape(.rect) }.buttonStyle(.plain).accessibilityIdentifier("night-\(n.id)")
            if here { Text(n.desc).small(); if no == nil { NightPlan(night: n, trouble: $trouble) } }
        }.padding(12).card(Ink.panel2) }
}
/// Which day, and which wall to hold it at.
private struct NightPlan: View { @Environment(Game.self) private var game; let night: NightDef; @Binding var trouble: String?; @State private var walls: [Pitch] = []; @State private var wall: Int?; @State private var looked = false
    var body: some View { let g = game.gym
        VStack(alignment: .leading, spacing: 8) {
            if night.big { if looked && !walls.contains(where: \.fits) { Label("There isn’t enough clear floor in front of a wall for people to watch from. Move something, and look again.", systemImage: "exclamationmark.triangle.fill").font(.uiFootnote).foregroundStyle(Ink.warn) } else if !walls.isEmpty { Text("Where").font(.uiSubheadline.bold()); Wrap { ForEach(walls.filter(\.fits).prefix(4)) { p in Button { wall = p.id; game.visit(p); game.tick() } label: { HStack(spacing: 6) { if (wall ?? walls.first?.id) == p.id { Sign("checkmark") }; Text("\(p.wall.def.name), room for \(p.room)") } }.buttonStyle(Push(fill: (wall ?? walls.first?.id) == p.id ? Ink.accent : Ink.panel3)) } } } }
            Text("When").font(.uiSubheadline.bold())
            Wrap { ForEach(0..<6) { d in let day = g.day + d; if d > 0 || g.minute < night.starts - 60 { Button(d == 0 ? "Today" : d == 1 ? "Tomorrow" : "\(weekdays[day % 7]), day \(day + 1)") { trouble = game.sim.book(night, day: day, wall: wall); if trouble == nil { game.buzz(.success); game.sound.play("goal"); game.keep() } else { game.buzz(.warning) }; game.beat += 1 }.buttonStyle(.push).disabled(!game.sim.can(night.cost) || g.bookings.contains { $0.day == day && !$0.done }) } } }
        }.onAppear { walls = night.big ? game.sim.pitches(night) : []; looked = true } }
}
/// What's happening on stage.
struct OnNow: View { @Environment(Game.self) private var game; let show: Show
    var body: some View { let left = max(0, Int(show.until - game.gym.minute))
        VStack(alignment: .leading, spacing: 8) { HStack { Label(show.name, systemImage: "music.mic").font(.uiHeadline); Spacer(); if show.phase != "final", show.phase != "race", left < 200 { Text("\(left) min").font(.uiSubheadline.bold()).monospacedDigit().foregroundStyle(Ink.text2) } }; Text(show.now.isEmpty ? show.label : "\(show.label): \(show.now)").small(); if !show.podium.isEmpty { ForEach(Array(show.podium.enumerated()), id: \.offset) { i, p in Label(p.name, systemImage: "\(i + 1).circle.fill").font(.uiSubheadline).foregroundStyle([Ink.warn, Ink.text2, Ink.accent][min(i, 2)]) } }; HStack { Text("\(show.tickets) tickets sold").small(); Spacer(); Button("Watch") { game.watchShow() }.buttonStyle(.go).accessibilityIdentifier("watch") } }.padding(12).card(Ink.panel2) }
}
/// The same, in a line under the clock.
struct ShowChip: View { @Environment(Game.self) private var game
    var body: some View { _ = game.beat; return Group { if let s = game.sim.show { Button { game.watchShow() } label: { HStack(spacing: 10) { Sign(s.act != nil ? "music.mic" : s.def.format == "party" ? "party.popper.fill" : "trophy.fill").foregroundStyle(Ink.warn); VStack(alignment: .leading, spacing: 1) { Text(s.name).font(.uiSubheadline.bold()); Text(s.now.isEmpty ? s.label : s.now).font(.uiCaption).foregroundStyle(Ink.text2).lineLimit(1) }; Spacer(minLength: 0); Text("Watch").font(.uiFootnote.bold()).foregroundStyle(Ink.sky) }.padding(.horizontal, 12).padding(.vertical, 6).frame(minHeight: 44).frame(maxWidth: 340).pane(20) }.buttonStyle(.plain).frame(maxWidth: .infinity, alignment: .leading).accessibilityIdentifier("show-chip") } } }
}
extension Game {
    /// Stand where the crowd is and look at the stage.
    func watchShow() { guard let s = sim.show else { return }; panel = nil; pick = nil; tap(); if let v = s.venue { face(v) } else { visit(Gym.door.inside.x, Gym.door.inside.z - 3) } }
    func visit(_ p: Pitch) { face(p.venue) }
    private func face(_ v: Venue) { let o = world.orbit, c = v.at(0, 0.6); o.follow = nil; follow = false; o.x = c.x; o.z = c.z; o.radius = min(max(o.radius, 9), 12); o.beta = 1.12; let want = atan2(v.nz, v.nx) + 0.3; o.alpha += turnBetween(o.alpha, want) }
}
