import Foundation
import UIKit

public final class SCNNode {
    public var name: String?, light: SCNLight?, camera: SCNCamera?, castsShadow = true, renderingOrder = 0, constraints: [SCNConstraint]?, skinner: SCNSkinner?
    /// Whose clothes these are: a number that gives everybody their own colours (js/shade.ts, `theirs`). Nought leaves them as they were made.
    public var dye: Int32 = 0
    public var geometry: SCNGeometry?, isHidden = false, opacity: CGFloat = 1
    public private(set) var childNodes: [SCNNode] = []; public private(set) unowned(unsafe) var parent: SCNNode?
    // where it is: turned one of three ways, whichever was said last
    private enum Turn { case euler, quaternion, matrix }
    private var how = Turn.euler, e = SCNVector3(), q = SIMD4<Float>(0, 0, 0, 1), whole = simd_float4x4.one; var stale = true, local = simd_float4x4.one, world = simd_float4x4.one, moved = true, seen = -1, calm = 0, need = 20, laid: Int32 = 0, stamp: UInt32 = 0
    public init() {}
    public init(geometry: SCNGeometry?) { self.geometry = geometry }
    deinit { for c in childNodes { c.parent = nil } }
    public var position = SCNVector3() { didSet { stale = true; if how == .matrix { settle() } } }
    public var scale = SCNVector3(1, 1, 1) { didSet { stale = true; if how == .matrix { settle() } } }
    private func settle() { how = .euler }
    public var eulerAngles: SCNVector3 { get { if how == .quaternion { return SCNNode.angles(q) }; return e } set { e = newValue; how = .euler; stale = true } }
    public var orientation: SCNQuaternion { get { let v = turn; return SCNQuaternion(v.x, v.y, v.z, v.w) } set { q = SIMD4(newValue.x, newValue.y, newValue.z, newValue.w); how = .quaternion; stale = true } }
    public var simdOrientation: simd_quatf { get { simd_quatf(vector: turn) } set { q = newValue.vector; how = .quaternion; stale = true } }
    public var simdTransform: simd_float4x4 { get { if stale { place() }; return local } set { whole = newValue; let p = newValue.columns.3; position = SCNVector3(p.x, p.y, p.z); how = .matrix; stale = true } }
    public var simdWorldTransform: simd_float4x4 { settleUp(); return world }
    public var worldPosition: SCNVector3 { let c = simdWorldTransform.columns.3; return SCNVector3(c.x, c.y, c.z) }
    private var turn: SIMD4<Float> { if how == .quaternion { return q }; let a = e.x / 2, b = e.y / 2, c = e.z / 2; return (simd_quatf(ix: sin(a), iy: 0, iz: 0, r: cos(a)) * simd_quatf(ix: 0, iy: sin(b), iz: 0, r: cos(b)) * simd_quatf(ix: 0, iy: 0, iz: sin(c), r: cos(c))).vector }
    private static func angles(_ q: SIMD4<Float>) -> SCNVector3 { let m = matrix(q), sy = max(-1, min(1, m.2.x)); return SCNVector3(atan2(-m.2.y, m.2.z), asin(sy), atan2(-m.1.x, m.0.x)) }
    @inline(__always) static func matrix(_ q: SIMD4<Float>) -> (SIMD3<Float>, SIMD3<Float>, SIMD3<Float>) {
        let x2: Float = q.x + q.x, y2: Float = q.y + q.y, z2: Float = q.z + q.z, xx: Float = q.x * x2, yy: Float = q.y * y2, zz: Float = q.z * z2, xy: Float = q.x * y2, xz: Float = q.x * z2, yz: Float = q.y * z2, wx: Float = q.w * x2, wy: Float = q.w * y2, wz: Float = q.w * z2
        return (SIMD3(1 - yy - zz, xy + wz, xz - wy), SIMD3(xy - wz, 1 - xx - zz, yz + wx), SIMD3(xz + wy, yz - wx, 1 - xx - yy))
    }
    func place() {
        stale = false; moved = true; if how == .matrix { local = whole; return }
        let straight = how == .euler && e.x == 0 && e.y == 0 && e.z == 0, m = straight ? (SIMD3<Float>(1, 0, 0), SIMD3<Float>(0, 1, 0), SIMD3<Float>(0, 0, 1)) : SCNNode.matrix(turn), a = m.0 * scale.x, b = m.1 * scale.y, c = m.2 * scale.z
        local = simd_float4x4(SIMD4(a, 0), SIMD4(b, 0), SIMD4(c, 0), SIMD4(position.x, position.y, position.z, 1))
    }
    /// Work out where it stands in the room, from the top down.
    private func settleUp() { if let p = parent { p.settleUp(); if stale { place() }; world = p.world * local } else { if stale { place() }; world = local } }
    private var box: (SCNVector3, SCNVector3)?
    public var boundingBox: (min: SCNVector3, max: SCNVector3) { get { box.map { ($0.0, $0.1) } ?? geometry?.boundingBox ?? (SCNVector3(), SCNVector3()) } set { box = (newValue.min, newValue.max) } }
    var ownBox: (SCNVector3, SCNVector3)? { box }

    public func addChildNode(_ n: SCNNode) { if n.parent === self { return }; n.removeFromParentNode(); childNodes.append(n); n.parent = self; n.moved = true }
    public func removeFromParentNode() { guard let p = parent else { return }; if let i = p.childNodes.lastIndex(where: { $0 === self }) { p.childNodes.remove(at: i) }; parent = nil; moved = true }
    public func childNode(withName n: String, recursively: Bool) -> SCNNode? { for c in childNodes { if c.name == n { return c }; if recursively, let q = c.childNode(withName: n, recursively: true) { return q } }; return nil }
    public func enumerateChildNodes(_ f: (SCNNode, UnsafeMutablePointer<ObjCBool>) -> Void) { var s = ObjCBool(false); func go(_ n: SCNNode) { for c in n.childNodes { f(c, &s); if s.boolValue { return }; go(c) } }; go(self) }
    public func enumerateHierarchy(_ f: (SCNNode, UnsafeMutablePointer<ObjCBool>) -> Void) { var s = ObjCBool(false); f(self, &s); if !s.boolValue { enumerateChildNodes(f) } }
    public func look(at t: SCNVector3, up: SCNVector3, localFront: SCNVector3) {
        let from = worldPosition, d = simd_normalize(t.v - from.v), z = -d; var x = simd_cross(up.v, z); x = simd_length(x) < 1e-6 ? SIMD3(1, 0, 0) : simd_normalize(x); let y = simd_cross(z, x)
        let tr = x.x + y.y + z.z; var r = SIMD4<Float>(); if tr > 0 { let s = (tr + 1).squareRoot() * 2; r = SIMD4((y.z - z.y) / s, (z.x - x.z) / s, (x.y - y.x) / s, s / 4) } else if x.x > y.y && x.x > z.z { let s = (1 + x.x - y.y - z.z).squareRoot() * 2; r = SIMD4(s / 4, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s) } else if y.y > z.z { let s = (1 + y.y - x.x - z.z).squareRoot() * 2; r = SIMD4((y.x + x.y) / s, s / 4, (z.y + y.z) / s, (z.x - x.z) / s) } else { let s = (1 + z.z - x.x - y.y).squareRoot() * 2; r = SIMD4((z.x + x.z) / s, (z.y + y.z) / s, s / 4, (x.y - y.x) / s) }
        q = r; how = .quaternion; stale = true
    }
    // ---- things that happen by themselves
    var doing: [(run: SCNAction, at: Double, last: SIMD3<Float>)] = []
    public func runAction(_ a: SCNAction) { doing.append((a, 0, SIMD3())); SCNAction.busy[ObjectIdentifier(self)] = Weak(self) }
    public func runAction(_ a: SCNAction, forKey: String) { runAction(a) }
    public func removeAllActions() { doing = [] }
    public func removeAllParticleSystems() {}
    struct Weak { weak var n: SCNNode?; init(_ n: SCNNode) { self.n = n } }
}
public enum SCNActionTimingMode { case linear, easeIn, easeOut, easeInEaseOut }
public final class SCNAction {
    nonisolated(unsafe) static var busy: [ObjectIdentifier: SCNNode.Weak] = [:]
    enum Kind { case move(SIMD3<Float>), fade(Double), custom((SCNNode, CGFloat) -> Void), sequence([SCNAction]), forever(SCNAction), wait }
    let kind: Kind, long: Double; public var timingMode = SCNActionTimingMode.linear
    init(_ k: Kind, _ d: Double) { kind = k; long = d }
    public static func moveBy(x: CGFloat, y: CGFloat, z: CGFloat, duration: Double) -> SCNAction { SCNAction(.move(SIMD3(Float(x), Float(y), Float(z))), duration) }
    public static func fadeIn(duration: Double) -> SCNAction { SCNAction(.fade(1), duration) }
    public static func fadeOut(duration: Double) -> SCNAction { SCNAction(.fade(0), duration) }
    public static func wait(duration: Double) -> SCNAction { SCNAction(.wait, duration) }
    public static func customAction(duration: Double, action: @escaping (SCNNode, CGFloat) -> Void) -> SCNAction { SCNAction(.custom(action), duration) }
    public static func sequence(_ l: [SCNAction]) -> SCNAction { SCNAction(.sequence(l), l.reduce(0) { $0 + $1.long }) }
    public static func repeatForever(_ a: SCNAction) -> SCNAction { SCNAction(.forever(a), .infinity) }
    private func eased(_ t: Double) -> Double { switch timingMode { case .linear: t; case .easeIn: t * t; case .easeOut: 1 - (1 - t) * (1 - t); case .easeInEaseOut: t * t * (3 - 2 * t) } }
    private func offset(_ t: Double) -> SIMD3<Float> { switch kind { case let .move(d): return d * Float(eased(min(1, t / max(1e-6, long)))); case let .sequence(l): var o = SIMD3<Float>(), left = t; for a in l { o += a.offset(min(left, a.long)); left -= a.long; if left <= 0 { break } }; return o; case let .forever(a): let n = (t / a.long).rounded(.down); return a.offset(a.long) * Float(n) + a.offset(t - n * a.long); default: return SIMD3() } }
    private func act(_ n: SCNNode, _ t: Double) { switch kind { case let .fade(to): let k = min(1, t / max(1e-6, long)); n.opacity = CGFloat(to == 1 ? k : 1 - k); case let .custom(f): f(n, CGFloat(min(t, long))); case let .sequence(l): var left = t; for a in l { a.act(n, min(left, a.long)); left -= a.long; if left <= 0 { break } }; default: break } }
    static func step(_ dt: Double) {
        for (k, w) in busy { guard let n = w.n, !n.doing.isEmpty else { busy[k] = nil; continue }
            for i in n.doing.indices { n.doing[i].at += dt; let d = n.doing[i], o = d.run.offset(d.at); if o != d.last { let p = n.position; n.position = SCNVector3(p.x + o.x - d.last.x, p.y + o.y - d.last.y, p.z + o.z - d.last.z); n.doing[i].last = o }; d.run.act(n, d.at) }
            n.doing.removeAll { $0.at >= $0.run.long } }
    }
}

/// Puffs, splashes and confetti.
public final class SCNParticlePropertyController { let values: [Float], times: [Float]; public init(animation: CAKeyframeAnimation) { values = (animation.values ?? []).map { ($0 as? NSNumber)?.floatValue ?? Float(($0 as? Double) ?? Double(($0 as? Int) ?? 1)) }; times = (animation.keyTimes ?? []).map(\.floatValue) }
    func at(_ t: Float) -> Float { guard var i = times.lastIndex(where: { $0 <= t }) else { return values.first ?? 1 }; if i >= times.count - 1 { return values.last ?? 1 }; i = max(0, i); let k = (t - times[i]) / max(1e-6, times[i + 1] - times[i]); return values[i] + (values[i + 1] - values[i]) * k } }
public final class SCNParticleSystem {
    public enum ParticleProperty: Hashable { case opacity, size, color, position }
    public var birthRate: CGFloat = 1, emissionDuration: CGFloat = 1, loops = true, particleLifeSpan: CGFloat = 1, particleLifeSpanVariation: CGFloat = 0, particleSize: CGFloat = 1, particleSizeVariation: CGFloat = 0, particleColor = UIColor.white, particleColorVariation = SCNVector4(0, 0, 0, 0), particleVelocity: CGFloat = 0, particleVelocityVariation: CGFloat = 0, spreadingAngle: CGFloat = 0, acceleration = SCNVector3(), dampingFactor: CGFloat = 0, particleAngle: CGFloat = 0, particleAngleVariation: CGFloat = 0, particleAngularVelocity: CGFloat = 0, particleAngularVelocityVariation: CGFloat = 0, blendMode = SCNBlendMode.add, isLightingEnabled = false, emitterShape: SCNGeometry?, particleImage: Any?, propertyControllers: [ParticleProperty: SCNParticlePropertyController]?, emittingDirection = SCNVector3(0, 1, 0), stretchFactor: CGFloat = 0, isAffectedByGravity = false, particleIntensity: CGFloat = 1
    public init() {}
}
struct Mote { var p: SIMD3<Float>, v: SIMD3<Float>, c: SIMD4<Float>, size: Float, age: Float, life: Float, spin: Float, turn: Float, of: SCNParticleSystem }
public final class SCNScene {
    public let rootNode = SCNNode(), background = SCNMaterialProperty(); public var fogStartDistance: CGFloat = 0, fogEndDistance: CGFloat = 0, fogColor: Any = UIColor.black
    public init() {}
    var motes: [Mote] = [], sources: [(s: SCNParticleSystem, m: SCNMatrix4, at: Double, owed: Double)] = []
    public func addParticleSystem(_ s: SCNParticleSystem, transform: SCNMatrix4) { if sources.count < 40 { sources.append((s, transform, 0, 0)) } }
    public func removeAllParticleSystems() { motes = []; sources = [] }
    func step(_ dt: Double) {
        func odd() -> Float { Float.random(in: -1...1) }
        for i in sources.indices { var q = sources[i]; let s = q.s; q.at += dt; q.owed += dt * Double(s.birthRate); while q.owed >= 1 && motes.count < 3000 { q.owed -= 1
            let r: Float = (s.emitterShape as? SCNSphere)?.r ?? 0; var a = SIMD3<Float>(odd(), odd(), odd()); a = simd_normalize(a + SIMD3(1e-4, 0, 0)); let way = simd_normalize(s.emittingDirection.v), open = Float(s.spreadingAngle) / 180 * .pi * Float.random(in: 0...1), side = simd_normalize(simd_cross(way, a) + SIMD3(1e-5, 0, 0)), go: SIMD3<Float> = way * cos(open) + side * sin(open)
            let o = q.m * SIMD4(a * r, 1), d = q.m * SIMD4(go, 0), speed = Float(s.particleVelocity) + Float(s.particleVelocityVariation) * odd(), c = s.particleColor.linear, cv = s.particleColorVariation; var tint = c
            if cv.x > 0.5 { let h = Float.random(in: 0...6), f = { (n: Float) -> Float in let k = (n + h).truncatingRemainder(dividingBy: 6); return max(0, min(1, abs(k - 3) - 1)) }; tint = SIMD4(0.08 + 0.85 * f(0), 0.08 + 0.85 * f(4), 0.08 + 0.85 * f(2), c.w) }
            motes.append(Mote(p: SIMD3(o.x, o.y, o.z), v: SIMD3(d.x, d.y, d.z) * speed, c: tint, size: max(0.004, Float(s.particleSize) + Float(s.particleSizeVariation) * odd()), age: 0, life: max(0.1, Float(s.particleLifeSpan) + Float(s.particleLifeSpanVariation) * odd()), spin: (Float(s.particleAngularVelocity) + Float(s.particleAngularVelocityVariation) * odd()) / 180 * .pi, turn: odd() * 3, of: s)) }; sources[i] = q }
        sources.removeAll { !$0.s.loops && $0.at >= Double($0.s.emissionDuration) }; let h = Float(dt)
        for i in motes.indices { motes[i].age += h; let s = motes[i].of; motes[i].v += s.acceleration.v * h; motes[i].v *= max(0, 1 - Float(s.dampingFactor) * h); motes[i].p += motes[i].v * h; motes[i].turn += motes[i].spin * h }; motes.removeAll { $0.age >= $0.life }
    }
}
