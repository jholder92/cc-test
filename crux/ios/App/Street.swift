import SceneKit
import UIKit

/// Everything out of doors: the houses and shops, what stands on the pavements, and the cars. Things are drawn in full only when you're close to them.
final class Street {
    let root = SCNNode(); private let models = Models("town"); private var spots: [Spot] = [], traffic: Traffic, cars: [Spot] = [], tick = 0, down: Float = 0, lit: [SCNNode] = [], glow = -1.0
    private var painted: [String: SCNGeometry] = [:], paints: [String: SCNMaterial] = [:]
    private let pool = SCNMaterial()
    private final class Spot { let s: Standing, node = SCNNode(), far = SCNNode(); var near: SCNNode?, close = false; init(_ s: Standing) { self.s = s } }

    /// `hide`: told about anything that gets out of the way when you look from behind it.
    init(_ head: Pack.Head, _ more: Annex, hide: (SCNNode, Int) -> Void) {
        let all = (head.town ?? []).filter { !more.clears($0.at[0], $0.at[2]) }; traffic = Traffic(head.traffic ?? []); down = Float(head.down ?? 0)
        for j in Town.joined(all.filter { $0.still == true }, models.pack) {
            let g = SCNGeometry(sources: [Models.source(j.p, .vertex), Models.source(j.n, .normal), Models.source4(j.c, .color), Models.source2(j.uv)], elements: [Models.element(j.i)]); g.materials = [models.paint(j.mat)]
            let n = SCNNode(); if j.mat == "t_lit" { let q = SCNNode(geometry: g); q.castsShadow = false; n.addChildNode(q); lit.append(q) } else { n.geometry = g }; n.castsShadow = false; root.addChildNode(n); if j.mask & 0xffff != 0xffff { hide(n, j.mask) }
        }
        let l = Town.pools(all), g = SCNGeometry(sources: [Models.source(l.p, .vertex), Models.source(l.n, .normal), Models.source4(l.c.map { SIMD4<Float>($0.x * $0.w, $0.y * $0.w, $0.z * $0.w, 1) }, .color)], elements: [Models.element(l.i)])
        pool.lightingModel = .constant; pool.diffuse.contents = UIColor.white; pool.blendMode = .add; pool.writesToDepthBuffer = false; pool.isDoubleSided = true; g.materials = [pool]; let p = SCNNode(geometry: g); p.castsShadow = false; p.renderingOrder = 5; root.addChildNode(p); lit.append(p)
        for s in all where s.still != true { let p = stand(s); spots.append(p); if let m = s.mask, m & 0xffff != 0xffff { hide(p.node, m) } }
        for l in traffic.lanes { cars.append(stand(Standing(i: l.i, at: [0, 0, 0], yaw: l.yaw, sx: nil, mask: nil, tint: l.tint, still: nil))) }; move(0)
    }
    private func stand(_ s: Standing) -> Spot {
        let p = Spot(s); p.node.position = SCNVector3(Float(s.at[0]), Float(s.at[1]), Float(-s.at[2])); p.node.eulerAngles = SCNVector3(0, Float(s.yaw), 0); p.node.scale = SCNVector3(Float(s.sx ?? 1), 1, 1)
        fill(p.far, s, s.i + "~"); p.node.addChildNode(p.far); root.addChildNode(p.node); return p
    }
    private func fill(_ n: SCNNode, _ s: Standing, _ name: String) {
        let home = s.i.hasPrefix("house") || s.i.hasPrefix("shop")
        for i in models.pack.head.items?[name] ?? [] { let mat = models.pack.head.meshes[i].mat, q = SCNNode(geometry: shape(i, mat, s.tint)); q.castsShadow = !home && !["t_pane", "t_stick", "t_sign", "t_lamp"].contains(mat); if mat == "t_lit" { q.isHidden = glow < 0.02; lit.append(q) }; n.addChildNode(q) }
    }
    private func shape(_ i: Int, _ mat: String, _ tint: String?) -> SCNGeometry {
        guard let t = tint, mat.hasPrefix("t_carbody") else { return models.shape(i) }; let key = "\(i)/\(t)"; if let g = painted[key] { return g }
        let whole = models.shape(i), g = whole.copy() as! SCNGeometry; g.boundingBox = whole.boundingBox; let pk = mat + t; let p = paints[pk] ?? { let p = models.paint(mat).copy() as! SCNMaterial, l = Town.light(t); p.multiply.contents = UIColor(light: Double(l.x), Double(l.y), Double(l.z)); Look.dress(p, Finish.all[mat] ?? Finish(), tint: true); paints[pk] = p; return p }(); g.materials = [p]; painted[key] = g; return g
    }
    /// A bit of road that's shut, and what's in the way on it.
    func road(_ q: (shut: (line: ClosedRange<Double>, x: ClosedRange<Double>), dangers: [(x: Double, z: Double)])?) { traffic.shut = q?.shut; traffic.dangers = q?.dangers ?? [] }
    private func move(_ dt: Double) { traffic.step(dt); for (i, c) in cars.enumerated() { let p = traffic.spot(i); c.node.position = SCNVector3(Float(p.x), down, Float(-p.z)) } }
    /// Lights come on indoors and along the pavements as it gets dark.
    func dark(_ night: Double) {
        let g = clamp(night, 0, 1); if abs(g - glow) < 0.01 { return }; glow = g; models.paint("t_lit").transparency = CGFloat(0.66 * g); pool.diffuse.intensity = CGFloat(g); for n in lit { n.isHidden = g < 0.02 }
    }
    /// `eye`: where you're looking from, in the game's own floor plan.
    func update(_ dt: Double, _ eye: V3) {
        move(min(dt, 0.1)); tick += 1; if tick % 6 != 1 { return }; var made = 0
        for p in spots + cars { let x = Double(p.node.position.x) - eye.x, z = Double(-p.node.position.z) - eye.z, d: Double = (x * x + z * z + eye.y * eye.y * 0.6).squareRoot(), reach = Town.close(p.s.i) * (p.close ? 1.12 : 1), near = d < reach && !p.node.isHidden
            if near == p.close { continue }
            // a few at a time, so that nothing stutters
            if near && p.near == nil { if made > 1 { continue }; made += 1; let n = SCNNode(); fill(n, p.s, p.s.i); p.node.addChildNode(n); p.near = n }
            p.close = near; p.near?.isHidden = !near; p.far.isHidden = near }
    }
}
