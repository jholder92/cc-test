import SceneKit
import UIKit

/// The T. rex, and the people who come for it: a skin on its bones, a lorry with a ramp, ropes, and darts.
final class Rampage {
    private let root: SCNNode, goods: Things; private var kit: Models?, asked = false, show = LizardShow(), beast: SCNNode?, bones: [SCNNode] = [], lorry: SCNNode?, ramp: SCNNode?, wheels: [SCNNode] = [], darts: [SCNNode] = [], flying: [SCNNode] = [], cords: SCNNode?, lamps: [SCNNode] = [], beacon: SCNNode?, was: ObjectIdentifier?
    /// How hard the ground is shaking, and where.
    private(set) var shake = 0.0, at = V3()
    /// The big soft shapes that darken the floor under it.
    private(set) var bulk: [(a: V3, b: V3, r: Double)] = []
    init(_ root: SCNNode, _ goods: Things) { self.root = root; self.goods = goods }

    func update(_ sim: Sim, _ dt: Double, _ people: [Int: Figure]) {
        guard let r = sim.trouble?.rex else { if was != nil { clear() }; return }
        if !asked { asked = true; Models.fetch("lizard") { [weak self] in self?.kit = Models("lizard") } }
        if was != ObjectIdentifier(r) { clear(); was = ObjectIdentifier(r); show = LizardShow(); asked = true }
        show.update(sim, r, dt) { id in people[id].map { f in let p = f.palms(); return (p[0] + p[1]) * 0.5 } }; shake = r.shake; at = V3(r.x, 1, r.z)
        let B = show.rig.pos; bulk = [(B[0], B[1], 0.5), (B[7], B[8], 0.38), (B[10], B[11], 0.24)].map { (V3($0.0.x, max(0.3, $0.0.y - 0.5), $0.0.z), $0.1, $0.2) }; guard let kit else { return }
        if beast == nil { build(kit) }
        // ---------- the animal
        let home = show.rig.bones[0].at; beast!.position = vec(home)
        for (n, b) in zip(bones, show.rig.bones) { n.position = vec(b.at - home); n.orientation = SCNQuaternion(Float(b.turn.x), Float(b.turn.y), Float(b.turn.z), Float(b.turn.w)); let k = Float(b.size); n.scale = SCNVector3(k, k, k) }
        if let m = r.mouth, let f = people[m.id] { f.swallowed(show.mouthful(r, hip: f.human.joints[1][1])) }
        // ---------- the lorry
        if let l = show.lorry { if lorry == nil { park(kit) }; put(lorry!, l); if let q = show.ramp { put(ramp!, q) }; for (n, s) in zip(wheels, show.wheels) { put(n, s) }; for (i, n) in lamps.enumerated() { n.opacity = CGFloat(i == 0 ? show.beacon : 1 - show.beacon) }; beacon?.light?.intensity = CGFloat(250 + 500 * show.beacon) }
        match(&darts, show.darts, kit); match(&flying, show.flying, kit); let c = show.cords()
        if c.i.isEmpty { cords?.geometry = nil } else { let n = cords ?? { let n = SCNNode(); root.addChildNode(n); cords = n; return n }(), g = SCNGeometry(sources: [Models.source(c.p, .vertex), Models.source(c.n, .normal), Models.source2(c.uv)], elements: [Models.element(c.i)]); g.materials = [Rampage.hemp]; n.geometry = g }
    }
    private func clear() { for n in [beast, lorry, ramp, cords].compactMap({ $0 }) + wheels + darts + flying { n.removeFromParentNode() }; beast = nil; bones = []; lorry = nil; ramp = nil; cords = nil; wheels = []; darts = []; flying = []; lamps = []; beacon = nil; was = nil; shake = 0; bulk = []; asked = false }
    private func put(_ n: SCNNode, _ s: LizardShow.Spot) { let p = s.phone, k = Float(s.size); n.position = vec(p.at); n.orientation = SCNQuaternion(Float(p.turn.x), Float(p.turn.y), Float(p.turn.z), Float(p.turn.w)); n.scale = SCNVector3(k, k, k) }
    private func thing(_ kit: Models, _ name: String) -> SCNNode { let n = SCNNode(); for i in kit.pack.head.items?[name] ?? [] { n.addChildNode(SCNNode(geometry: kit.shape(i))) }; root.addChildNode(n); return n }
    private func match(_ l: inout [SCNNode], _ s: [LizardShow.Spot], _ kit: Models) { while l.count < s.count { l.append(thing(kit, "dart")) }; while l.count > s.count { l.removeLast().removeFromParentNode() }; for (n, q) in zip(l, s) { put(n, q) } }

    /// The skin follows bones that each stand on their own, so nothing about the pose has to be worked out twice.
    private func build(_ kit: Models) {
        let b = SCNNode(), spots = LizardRig.spots; bones = spots.map { _ in let n = SCNNode(); b.addChildNode(n); return n }; let inv = spots.map { NSValue(scnMatrix4: SCNMatrix4MakeTranslation(Float(-$0.x), Float(-$0.y), Float($0.z))) }, p = kit.pack
        for i in p.head.items?["lizard"] ?? [] {
            let m = p.head.meshes[i], bi = p.numbers(m.bi!, m.n * 4, UInt8.self), bw = p.numbers(m.bw!, m.n * 4, UInt8.self); var w: [SIMD4<Float>] = []; w.reserveCapacity(m.n)
            for v in 0..<m.n { let q = SIMD4(Float(bw[4 * v]), Float(bw[4 * v + 1]), Float(bw[4 * v + 2]), Float(bw[4 * v + 3])); w.append(q / max(1, q.sum())) }
            let wide = bi.map(UInt16.init), which = wide.withUnsafeBufferPointer { SCNGeometrySource(data: Data(buffer: $0), semantic: .boneIndices, vectorCount: m.n, usesFloatComponents: false, componentsPerVector: 4, bytesPerComponent: 2, dataOffset: 0, dataStride: 8) }
            let g = SCNGeometry(sources: kit.sources(m), elements: [Models.element(p.triangles(m))]); g.materials = [kit.paint(m.mat)]; let n = SCNNode(geometry: g), k = SCNSkinner(baseGeometry: g, bones: bones, boneInverseBindTransforms: inv, boneWeights: Models.source4(w, .boneWeights), boneIndices: which)
            k.skeleton = bones[0]; n.skinner = k; n.boundingBox = (SCNVector3(-6, -4, -6), SCNVector3(6, 6, 6)); b.addChildNode(n)
        }
        root.addChildNode(b); beast = b
    }
    private func park(_ kit: Models) {
        let l = thing(kit, "lorry"); lorry = l; ramp = thing(kit, "lorry_ramp"); wheels = (0..<6).map { _ in thing(kit, "lorry_wheel") }
        // two amber lamps on the roof, taking turns
        for x in [-0.48, 0.48] { let q = SCNPlane(width: 1.5, height: 1.5); q.materials = [Rampage.amber]; let n = SCNNode(geometry: q); n.position = vec(V3(x, 2.88, -3.35)); n.castsShadow = false; n.renderingOrder = 30; n.constraints = [SCNBillboardConstraint()]; l.addChildNode(n); lamps.append(n) }
        let o = SCNLight(); o.type = .omni; o.color = UIColor(red: 1, green: 0.55, blue: 0.12, alpha: 1); o.attenuationStartDistance = 0.5; o.attenuationEndDistance = 9; let n = SCNNode(); n.light = o; n.position = vec(V3(0, 3.6, -3.35)); l.addChildNode(n); beacon = n
    }
    private static let hemp: SCNMaterial = { let m = SCNMaterial(); m.name = "cord"; m.lightingModel = .physicallyBased; m.metalness.contents = NSNumber(value: 0); m.roughness.contents = NSNumber(value: 0.8); m.diffuse.contents = Picture.draw(64, 64) { c in
        // two turns of a three-strand twist
        c.setFillColor(UIColor(red: 0.72, green: 0.57, blue: 0.36, alpha: 1).cgColor); c.fill(CGRect(x: 0, y: 0, width: 64, height: 64)); c.setStrokeColor(UIColor(red: 0.42, green: 0.3, blue: 0.16, alpha: 1).cgColor); c.setLineWidth(7); for k in -1...2 { c.move(to: CGPoint(x: -8, y: Double(k) * 32 - 4)); c.addLine(to: CGPoint(x: 72, y: Double(k) * 32 + 36)) }; c.strokePath()
        c.setStrokeColor(UIColor(red: 0.86, green: 0.73, blue: 0.52, alpha: 1).cgColor); c.setLineWidth(3); for k in -1...2 { c.move(to: CGPoint(x: -8, y: Double(k) * 32 + 12)); c.addLine(to: CGPoint(x: 72, y: Double(k) * 32 + 52)) }; c.strokePath() }; m.diffuse.wrapS = .repeat; m.diffuse.wrapT = .repeat; m.diffuse.mipFilter = .linear; Look.dress(m, Finish()); return m }()
    private static let amber: SCNMaterial = { let m = SCNMaterial(); m.name = "amber"; m.lightingModel = .constant; m.diffuse.contents = Picture.draw(64, 64) { c in let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [UIColor(red: 1, green: 0.8, blue: 0.4, alpha: 1).cgColor, UIColor(red: 0.5, green: 0.22, blue: 0.03, alpha: 1).cgColor, UIColor.black.cgColor] as CFArray, locations: [0, 0.22, 1])!; c.setFillColor(UIColor.black.cgColor); c.fill(CGRect(x: 0, y: 0, width: 64, height: 64)); c.drawRadialGradient(g, startCenter: CGPoint(x: 32, y: 32), startRadius: 0, endCenter: CGPoint(x: 32, y: 32), endRadius: 32, options: []) }; m.blendMode = .add; m.writesToDepthBuffer = false; m.isDoubleSided = true; return m }()
    /// Torn plywood, for what it does to walls.
    static let ply: SCNMaterial = { let m = SCNMaterial(); m.name = "ply"; m.lightingModel = .physicallyBased; m.isDoubleSided = true; m.diffuse.contents = UIColor.white; m.metalness.contents = NSNumber(value: 0); m.roughness.contents = NSNumber(value: 0.85); Look.dress(m, Finish()); return m }()
    static func bitten(_ w: PlacedWall) -> SCNGeometry? { w.holes().map { s in let g = SCNGeometry(sources: [Models.source(s.p, .vertex), Models.source(s.n, .normal), Models.source(s.c, .color), Models.source2(s.t)], elements: [Models.element(s.i)]); g.materials = [ply]; return g } }
}
