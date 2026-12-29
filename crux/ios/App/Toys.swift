import SceneKit
import UIKit

/// The hands-on things: a mirrorball that comes down when the gym is buzzing, a pigeon, and a golden hold hidden on a wall.
final class Toys {
    private let root: SCNNode, goods: Things
    private var bird: (walk: PigeonFlight, node: SCNNode, head: SCNNode, wings: [SCNNode])?, gold: (at: V3, node: SCNNode)?, ball: (node: SCNNode, mirror: SCNNode, cord: SCNNode, lights: SCNNode)?, down = 0.0, turn = 0.0
    init(_ root: SCNNode, _ goods: Things) { self.root = root; self.goods = goods }
    private func piece(_ name: String) -> SCNNode { let n = SCNNode(); for (from, i) in goods.parts(name) { n.addChildNode(SCNNode(geometry: from.shape(i))) }; return n }

    func update(_ sim: Sim, dt: Double, gone: Double) { pigeon(sim, gone); hidden(sim); party(sim, dt, gone) }

    private func pigeon(_ sim: Sim, _ dt: Double) {
        guard let p = sim.pigeon else { bird?.node.removeFromParentNode(); bird = nil; return }
        if bird == nil {
            let d = Gym.door.outside, n = SCNNode(), head = piece("pigeon~head"), wings = [piece("pigeon~wing0"), piece("pigeon~wing1")]; n.addChildNode(piece("pigeon~body")); n.addChildNode(head); for w in wings { n.addChildNode(w) }
            n.scale = SCNVector3(Float(PigeonFlight.size), Float(PigeonFlight.size), Float(PigeonFlight.size)); root.addChildNode(n); bird = (PigeonFlight(V3(d.x, 2.6, d.z)), n, head, wings)
        }
        let b = bird!; if dt > 0 { b.walk.step(min(dt, 0.1), p) }; let l = b.walk.look, k = PigeonFlight.neck, a = PigeonFlight.shoulder
        b.node.position = scene(l.at); b.node.eulerAngles = SCNVector3(Float(-l.tip), Float(-l.yaw), Float(-l.lean)); b.head.position = SCNVector3(Float(-k.x), Float(k.y), Float(-k.z - l.poke)); b.head.eulerAngles = SCNVector3(Float(-l.nod), Float(l.turn), 0)
        for i in 0..<2 { let s = i == 0 ? 1.0 : -1.0, w = b.wings[i]; w.position = SCNVector3(Float(-a.x * s), Float(a.y), Float(-a.z)); w.eulerAngles = SCNVector3(0, 0, Float(-s * l.wing)); w.scale = SCNVector3(1, Float(l.spread), 1) }
    }

    private func hidden(_ sim: Sim) {
        guard let g = sim.gold else { gold?.node.removeFromParentNode(); gold = nil; return }
        if gold?.at != g.at {
            gold?.node.removeFromParentNode(); let n = piece("gold~hold"), z = g.out.unit, x = V3.up.cross(z).unit, y = z.cross(x)
            // made facing the customer, so its right, up and out all turn round with the wall
            func col(_ v: V3, _ k: Double) -> simd_float4 { simd_float4(Float(v.x * k), Float(v.y * k), Float(-v.z * k), 0) }; let big = 1.3
            n.simdTransform = simd_float4x4(col(x, -big), col(y, big), col(z, -big), simd_float4(Float(g.at.x), Float(g.at.y), Float(-g.at.z), 1)); root.addChildNode(n); gold = (g.at, n)
        }
    }

    // ---------------------------------------------------------------- the party
    private lazy var glint: SCNMaterial = { let m = SCNMaterial(); m.name = "glint"; m.lightingModel = .constant; m.diffuse.contents = Picture.named("glint"); m.diffuse.mipFilter = .linear; m.blendMode = .add; m.transparency = 0.999; m.writesToDepthBuffer = false; m.isDoubleSided = true; m.shaderModifiers = [.fragment: Look.film]; return m }()
    private func party(_ sim: Sim, _ dt: Double, _ gone: Double) {
        let on = sim.gym.buzzing; down = clamp(down + (on ? dt : -dt) / 1.7, 0, 1); if down <= 0 { ball?.node.removeFromParentNode(); ball = nil; return }
        if ball == nil {
            let n = SCNNode(), mirror = piece("mirrorball~ball"), rod = SCNCylinder(radius: 0.008, height: 1), black = SCNMaterial(), cord = SCNNode(geometry: rod), lights = SCNNode(); black.lightingModel = .constant; black.diffuse.contents = UIColor(white: 0.05, alpha: 1); rod.materials = [black]; rod.radialSegmentCount = 8
            mirror.scale = SCNVector3(1.5, 1.5, 1.5); cord.castsShadow = false; lights.castsShadow = false; lights.renderingOrder = 12; n.addChildNode(mirror); n.addChildNode(cord); n.addChildNode(lights); root.addChildNode(n); ball = (n, mirror, cord, lights)
        }
        let q = ball!, b = Gym.bounds, at = V3((b.x0 + b.x1) / 2, Sparkle.drop(down), (b.z0 + b.z1) / 2), top = Content.shared.arch.height; turn += gone * (UIAccessibility.isReduceMotionEnabled ? 0.05 : 0.32)
        q.mirror.position = scene(at); q.mirror.eulerAngles = SCNVector3(0, Float(turn), 0); let long = max(0.01, top - at.y - 0.4); q.cord.scale = SCNVector3(1, Float(long), 1); q.cord.position = scene(at.x, at.y + 0.4 + long / 2, at.z)
        // sharing out the lights again each time is cheaper than it sounds: about a tenth of a thousandth of a second
        let s = Sparkle.spots(sim.gym, at, turn: -turn, glow: smooth(down * 1.6 - 0.6)); if s.i.isEmpty { q.lights.geometry = nil; return }
        let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [glint]; q.lights.geometry = g
    }
    /// Where the pigeon and the golden hold are just now, for a finger to find.
    var birdAt: V3? { bird.flatMap { $0.walk.look.at + V3(0, 0.17, 0) } }
    var goldAt: V3? { gold?.at }
}

/// Buttons that hang over anybody who is about to fall. They sit in the 3D view, under the menus.
final class Calls: UIView {
    private var buttons: [Int: UIButton] = [:]; var press: ((Int) -> Void)?
    override func hitTest(_ p: CGPoint, with e: UIEvent?) -> UIView? { let v = super.hitTest(p, with: e); return v === self ? nil : v }
    private func make(_ a: Agent) -> UIButton {
        var c = UIButton.Configuration.filled(); c.image = UIImage(systemName: "megaphone.fill", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .bold)); c.imagePadding = 6; c.cornerStyle = .capsule; c.baseBackgroundColor = UIColor(hex: "#ffbe3b"); c.baseForegroundColor = UIColor(hex: "#131a31"); c.contentInsets = NSDirectionalEdgeInsets(top: 10, leading: 14, bottom: 10, trailing: 16)
        c.attributedTitle = AttributedString("Cheer", attributes: AttributeContainer([.font: UIFont.systemFont(ofSize: 16, weight: .heavy).rounded])); let id = a.id, b = UIButton(configuration: c, primaryAction: UIAction { [weak self] _ in self?.press?(id) })
        b.accessibilityLabel = "Cheer for \(a.name), who is about to fall"; b.accessibilityIdentifier = "cheer"; b.sizeToFit(); b.frame.size.height = max(44, b.frame.height); addSubview(b); return b
    }
    /// `at`: where somebody's chest is.
    func update(_ sim: Sim, _ v: SCNView, show: Bool, at: (Int) -> V3?) {
        var here = Set<Int>(); let pad = v.safeAreaInsets, w = v.bounds.width, h = v.bounds.height, calm = UIAccessibility.isReduceMotionEnabled
        if show { for a in sim.shaky.prefix(3) { guard let c = at(a.id) else { continue }; let q = v.projectPoint(scene(c.x, c.y + 0.75, c.z)); guard q.z < 1, q.x > -30, CGFloat(q.x) < w + 30, q.y > 0, CGFloat(q.y) < h else { continue }
            here.insert(a.id); let b = buttons[a.id] ?? make(a), bw = b.bounds.width / 2 + 8; buttons[a.id] = b; b.center = CGPoint(x: min(w - bw, max(bw, CGFloat(q.x))), y: min(h - pad.bottom - 110, max(pad.top + 130, CGFloat(q.y) - 22))); let k = calm ? 1 : 1 + 0.05 * sin(CACurrentMediaTime() * 9); b.transform = CGAffineTransform(scaleX: k, y: k) } }
        for (id, b) in buttons where !here.contains(id) { b.removeFromSuperview(); buttons[id] = nil }
    }
}
