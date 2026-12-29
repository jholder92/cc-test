import SceneKit
import SwiftUI

/// Disasters in 3D: holds with legs, a tornado of chalk, a bad smell, puffs of all sorts, and cones by whatever is out of order.
final class Havoc {
    private let root: SCNNode, goods: Things, show: Calamity, paint: SCNMaterial
    private var herd: (node: SCNNode, of: ObjectIdentifier, colours: [SCNGeometrySource], faces: SCNGeometryElement)?, bits: (node: SCNNode, of: Int, colours: [SCNGeometrySource], faces: SCNGeometryElement)?, funnel: [SCNNode] = [], smell: [SCNNode] = [], cones: [SCNNode] = [], coneKey = "-"
    init(_ root: SCNNode, _ goods: Things, _ holds: HoldMaker) { self.root = root; self.goods = goods; paint = holds.paint; show = Calamity(holds.moulds) }

    func update(_ sim: Sim, _ stage: SCNScene, gone: Double) {
        for p in show.fresh(sim, gone) { puff(p, stage) }; let T = sim.trouble, m = sim.gym.minute, dim = Float(1 - 0.36 * smooth((m - 1090) / 130)), hour = F3(dim, dim, min(1, dim * 1.04))
        if let T, let s = show.run(T.runners), let h = show.herd {
            // colours and triangles stay as they are; only the points are new
            if herd?.of != ObjectIdentifier(h) { herd?.node.removeFromParentNode(); let n = SCNNode(); root.addChildNode(n); herd = (n, ObjectIdentifier(h), [Models.source(s.c, .color), Models.source2(s.t)], Models.element(s.i)) }
            let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal)] + herd!.colours, elements: [herd!.faces]); g.materials = [paint]; herd!.node.geometry = g
        } else if herd != nil { herd!.node.removeFromParentNode(); herd = nil }
        if let s = show.debris(T?.twister) {
            if bits?.of != s.p.count { bits?.node.removeFromParentNode(); let n = SCNNode(); root.addChildNode(n); bits = (n, s.p.count, [], Models.element(s.i)) }
            let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [bits!.faces]); g.materials = [paint]; bits!.node.geometry = g
        } else if bits != nil { bits!.node.removeFromParentNode(); bits = nil }
        if let w = T?.twister, w.power > 0.01 {
            if funnel.isEmpty { funnel = [0, 1].map { i in let n = SCNNode(); n.castsShadow = i == 1; n.renderingOrder = 20 + i; root.addChildNode(n); return n } }
            for i in 0..<2 { funnel[i].geometry = flat(show.funnel(w, inner: i == 0, hour: hour), streaks) }
        } else if !funnel.isEmpty { funnel.forEach { $0.removeFromParentNode() }; funnel = [] }
        if let l = T?.clouds, l.contains(where: { $0.k > 0.03 }) {
            if smell.isEmpty { smell = [0, 1].map { i in let n = SCNNode(); n.castsShadow = false; n.renderingOrder = i == 0 ? 0 : 15; root.addChildNode(n); return n } }
            let q = show.smell(l, hour: hour); smell[0].geometry = flat(q.lines, stink); smell[1].geometry = flat(q.haze, haze)
        } else if !smell.isEmpty { smell.forEach { $0.removeFromParentNode() }; smell = [] }
        let key = sim.gym.objects.filter(\.broken).map { "\($0.id)/\($0.x)/\($0.z)" }.joined(separator: ","); if key != coneKey { coneKey = key; cones.forEach { $0.removeFromParentNode() }; cones = Calamity.cones(sim).map { c in
            let n = SCNNode(), m = SCNNode(); for (from, i) in goods.parts("cone") { let g = SCNNode(geometry: from.shape(i)); g.castsShadow = from.pack.head.meshes[i].mat != "contact"; m.addChildNode(g) }; m.position = SCNVector3(-0.5, 0, 0.5); n.addChildNode(m); n.position = scene(c.x, c.y, c.z); n.eulerAngles = SCNVector3(0, Float(-c.yaw), 0); root.addChildNode(n); return n } }
    }
    private func flat(_ s: Calamity.Sheet, _ m: SCNMaterial) -> SCNGeometry? { if s.i.isEmpty { return nil }; let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.uv)], elements: [Models.element(s.i)]); g.materials = [m]; return g }
    private static func unlit(_ name: String, picture: Bool) -> SCNMaterial {
        let m = SCNMaterial(); m.name = name; m.lightingModel = .constant; m.isDoubleSided = true; m.shaderModifiers = [.fragment: Look.film]; if !picture { m.diffuse.contents = UIColor.white; return m }
        m.diffuse.contents = Picture.named(name); m.diffuse.wrapS = .repeat; m.diffuse.wrapT = .repeat; m.diffuse.mipFilter = .linear; m.blendMode = .alpha; m.transparency = 0.999; m.writesToDepthBuffer = false; return m
    }
    private lazy var streaks = Havoc.unlit("streaks", picture: true)
    private lazy var haze = Havoc.unlit("haze", picture: true)
    private lazy var stink = Havoc.unlit("stink", picture: false)

    // ---------------------------------------------------------------- puffs
    private static let ball = Picture.draw(64, 64) { c in let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [UIColor(white: 1, alpha: 0.9).cgColor, UIColor(white: 1, alpha: 0.45).cgColor, UIColor(white: 1, alpha: 0).cgColor] as CFArray, locations: [0, 0.45, 1])!; c.drawRadialGradient(g, startCenter: CGPoint(x: 32, y: 32), startRadius: 0, endCenter: CGPoint(x: 32, y: 32), endRadius: 31, options: []) }
    private static func dust(_ n: CGFloat, _ size: CGFloat, _ life: CGFloat, _ speed: CGFloat, _ spread: CGFloat, _ rise: Float, _ c: UIColor) -> SCNParticleSystem {
        let p = SCNParticleSystem(); p.birthRate = n / 0.12; p.emissionDuration = 0.12; p.loops = false; p.particleLifeSpan = life; p.particleLifeSpanVariation = life * 0.4; p.particleSize = size; p.particleSizeVariation = size * 0.6; p.particleColor = c; p.particleVelocity = speed; p.particleVelocityVariation = speed * 0.7; p.spreadingAngle = spread
        p.acceleration = SCNVector3(0, rise, 0); p.dampingFactor = 1.6; p.blendMode = .alpha; p.isLightingEnabled = false; p.emitterShape = SCNSphere(radius: size * 0.8); p.particleAngleVariation = 180; p.particleImage = Havoc.ball
        let f = CAKeyframeAnimation(); f.values = [0, 1, 0.7, 0]; f.keyTimes = [0, 0.12, 0.5, 1]; let g = CAKeyframeAnimation(); g.values = [size * 0.5, size * 1.2, size * 1.9]; g.keyTimes = [0, 0.4, 1]; p.propertyControllers = [.opacity: SCNParticlePropertyController(animation: f), .size: SCNParticlePropertyController(animation: g)]; return p
    }
    private let chalk = Havoc.dust(14, 0.3, 1.8, 0.6, 180, 0.1, UIColor(white: 1, alpha: 0.5)), orange = Havoc.dust(16, 0.26, 2.4, 0.5, 180, 0.12, UIColor(red: 1, green: 0.5, blue: 0.12, alpha: 0.6)), land = Havoc.dust(3, 0.07, 0.6, 0.25, 180, 0.05, UIColor(white: 0.92, alpha: 0.45)), smash = Havoc.dust(26, 0.34, 1.6, 1.1, 180, 0.05, UIColor(white: 0.95, alpha: 0.55))
    private let mist: SCNParticleSystem = { let p = Havoc.dust(9, 0.12, 0.8, 1.9, 13, -0.4, UIColor(red: 1, green: 0.94, blue: 0.42, alpha: 0.5)); p.emittingDirection = SCNVector3(0, -0.12, -1); return p }(), chips = Havoc.dust(12, 0.12, 1, 0.9, 180, -1, UIColor(red: 0.8, green: 0.62, blue: 0.4, alpha: 0.7))
    private func puff(_ p: Puff, _ stage: SCNScene) {
        let s: SCNParticleSystem; switch p.kind { case .chalk: s = chalk; case .orange: s = orange; case .land: s = land; case .smash: s = smash; case .mist: s = mist; case .chips: s = chips; case .step: s = land }
        let at = p.at + V3(p.dx * 0.25, 0, p.dz * 0.25); var m = SCNMatrix4Identity; if p.kind == .mist { m = SCNMatrix4MakeRotation(Float(-atan2(p.dx, p.dz)), 0, 1, 0) }; m.m41 = Float(at.x); m.m42 = Float(at.y); m.m43 = Float(-at.z); stage.addParticleSystem(s, transform: m)
    }
}

extension Disaster {
    var tint: Color { switch self { case .rex: Ink.good; case .oil: Ink.warn; case .holds: Ink.c(0xc9a2ff); case .nado: Ink.sky; case .stink: Ink.c(0xb6e04a) } }
}
/// Stays at the top of the screen for as long as something is going on. Tap it to go and look.
struct TroubleChip: View { @Environment(Game.self) private var game
    var body: some View { if let t = game.trouble { let waiting = game.crisis != nil && !game.facing
        Button { if waiting { game.face() } else { game.visit(t.x, t.z) } } label: { HStack(spacing: 10) { Image(systemName: t.kind.icon).font(.title3).foregroundStyle(Ink.deep).frame(width: 34, height: 34).background(t.kind.tint, in: .circle); VStack(alignment: .leading, spacing: 0) { Text(t.kind.name).font(.subheadline.bold()); Text(waiting ? "What would you like to do?" : t.note).font(.caption).foregroundStyle(Ink.text2).multilineTextAlignment(.leading) }; Spacer(minLength: 0); Image(systemName: waiting ? "hand.raised.fill" : "eye.fill").foregroundStyle(waiting ? Ink.warn : Ink.text2) }.padding(.horizontal, 10).padding(.vertical, 6).frame(maxWidth: 340, minHeight: 48).card(Ink.panel.opacity(0.95), r: 24) }
            .buttonStyle(.plain).frame(maxWidth: .infinity, alignment: .leading).accessibilityLabel("\(t.kind.name). \(t.note). \(waiting ? "Choose what to do" : "Go and look")").accessibilityIdentifier("trouble") } }
}
/// What to do about it. The gym carries on behind this, so it leaves the top of the screen clear.
struct CrisisCard: View { @Environment(Game.self) private var game; var crisis: Crisis
    var body: some View {
        ViewThatFits(in: .vertical) { inside; ScrollView { inside }.scrollBounceBehavior(.basedOnSize) }.frame(maxWidth: 440, maxHeight: 460).fixedSize(horizontal: false, vertical: true).card(Ink.panel, r: 24).shadow(radius: 24).padding(10).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom).transition(.move(edge: .bottom).combined(with: .opacity)) }
    private var inside: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top, spacing: 10) { Image(systemName: crisis.id.icon).font(.title3).foregroundStyle(Ink.deep).frame(width: 40, height: 40).background(crisis.id.tint, in: .circle).accessibilityHidden(true); Text(crisis.title).font(.title3.bold()).fixedSize(horizontal: false, vertical: true).padding(.top, 6).accessibilityAddTraits(.isHeader); Spacer(minLength: 4); Button { game.facing = false; game.tap() } label: { Image(systemName: "xmark").font(.body.bold()).foregroundStyle(Ink.deep).frame(width: 44, height: 44).background(.white, in: .circle) }.buttonStyle(.plain).accessibilityLabel("Close and keep watching").accessibilityIdentifier("crisis-close") }
            Text(crisis.body).font(.subheadline).foregroundStyle(Ink.text2).fixedSize(horizontal: false, vertical: true)
            VStack(spacing: 8) { ForEach(0..<crisis.picks.count, id: \.self) { i in row(i, crisis.picks[i]) } }
        }.padding(16) }
    private func row(_ i: Int, _ p: Crisis.Pick) -> some View { let no: String? = p.no ?? (p.cost > 0 && !game.sim.can(p.cost) ? "You can’t afford this yet." : nil)
        return Button { game.settle(i) } label: { HStack(spacing: 10) { VStack(alignment: .leading, spacing: 2) { Text(p.label).font(.subheadline.bold()); Text(no ?? p.detail).font(.caption).foregroundStyle(no == nil ? Ink.text2 : Ink.warn) }; Spacer(minLength: 0); if p.cost > 0 { Text(pounds(p.cost)).font(.subheadline.bold()).monospacedDigit().foregroundStyle(Ink.deep).padding(.horizontal, 10).padding(.vertical, 5).background(crisis.id.tint, in: .capsule) } }.multilineTextAlignment(.leading).frame(maxWidth: .infinity, minHeight: 52, alignment: .leading).padding(.horizontal, 14).padding(.vertical, 5).card(Ink.panel3, r: 14).contentShape(.rect).opacity(no == nil ? 1 : 0.6) }.buttonStyle(.plain).disabled(no != nil).accessibilityIdentifier("crisis-\(i)") }
}
/// Set one off yourself.
struct DisasterCard: View { @Environment(Game.self) private var game; @State private var why = ""
    var body: some View {
        Heading("Disasters"); Text("These turn up by themselves now and then. Or you could start one.").small()
        VStack(spacing: 8) { ForEach(Disaster.ready) { d in row(d) } }
        if !why.isEmpty { Text(why).font(.caption).foregroundStyle(Ink.warn) }
    }
    private func row(_ d: Disaster) -> some View { let no: String? = game.sim.notNow(d)
        return Button { if let w = game.sim.setOff(d) { why = w; game.buzz(.error) } else { why = ""; game.panel = nil; game.paused = false; game.buzz(.warning); if let t = game.sim.trouble { game.visit(t.x, t.z) } }; game.beat += 1 } label: { HStack(spacing: 12) { Image(systemName: d.icon).foregroundStyle(Ink.deep).frame(width: 34, height: 34).background(d.tint, in: .circle); VStack(alignment: .leading, spacing: 1) { Text(d.name).font(.subheadline.bold()); if let no { Text(no).font(.caption).foregroundStyle(Ink.text2) } }; Spacer(minLength: 0) }.multilineTextAlignment(.leading).padding(.horizontal, 12).frame(maxWidth: .infinity, minHeight: 52).card(Ink.panel2).contentShape(.rect).opacity(no == nil ? 1 : 0.55) }.buttonStyle(.plain).disabled(no != nil).accessibilityIdentifier("disaster-\(d.rawValue)") }
}
