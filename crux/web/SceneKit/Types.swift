@_exported import UIKit
import Foundation

public struct SCNVector3: Equatable { public var x: Float, y: Float, z: Float; public init() { x = 0; y = 0; z = 0 }; public init(_ a: Float, _ b: Float, _ c: Float) { x = a; y = b; z = c }; public init(x: Float, y: Float, z: Float) { self.x = x; self.y = y; self.z = z }; @inline(__always) var v: SIMD3<Float> { SIMD3(x, y, z) } }
public struct SCNVector4 { public var x: Float, y: Float, z: Float, w: Float; public init(_ a: Float, _ b: Float, _ c: Float, _ d: Float) { x = a; y = b; z = c; w = d } }
public typealias SCNQuaternion = SCNVector4
public typealias SCNMatrix4 = simd_float4x4
public func SCNMatrix4MakeTranslation(_ x: Float, _ y: Float, _ z: Float) -> SCNMatrix4 { var m = simd_float4x4.one; m.columns.3 = SIMD4(x, y, z, 1); return m }
/// Apple keeps these in a box of its own.
public final class NSValue { public let m: SCNMatrix4; public let v: SCNVector3; public init(scnMatrix4: SCNMatrix4) { m = scnMatrix4; v = SCNVector3() }; public init(scnVector3: SCNVector3) { v = scnVector3; m = .one } }

/// How a surface looks, for the browser's own shaders (js/shade.wgsl).
public enum SCNBlendMode: Int { case alpha, add, subtract, multiply, screen, replace }
public enum SCNTransparencyMode { case aOne, rgbZero, singleLayer, dualLayer }
public enum SCNWrapMode: Int { case clamp = 1, `repeat` = 2, clampToBorder = 3, mirror = 4 }
public enum SCNFilterMode { case none, nearest, linear }
public struct SCNColorMask: OptionSet { public let rawValue: Int; public init(rawValue: Int) { self.rawValue = rawValue }; public static let red = SCNColorMask(rawValue: 8), green = SCNColorMask(rawValue: 4), blue = SCNColorMask(rawValue: 2), all = SCNColorMask(rawValue: 15) }
public enum SCNShaderModifierEntryPoint: Hashable { case geometry, surface, lightingModel, fragment }
public final class SCNMaterialProperty {
    weak var owner: SCNMaterial?
    public var contents: Any? { didSet { owner?.dirty = true } }
    public var intensity: CGFloat = 1 { didSet { if intensity != oldValue { owner?.dirty = true } } }
    public var wrapS = SCNWrapMode.clamp, wrapT = SCNWrapMode.clamp, minificationFilter = SCNFilterMode.linear, magnificationFilter = SCNFilterMode.linear, mipFilter = SCNFilterMode.none, maxAnisotropy: CGFloat = 1, mappingChannel = 0, textureComponents = SCNColorMask.all
    public init() {}; public init(contents: Any) { self.contents = contents }
    func copy(_ o: SCNMaterial) -> SCNMaterialProperty { let p = SCNMaterialProperty(); p.contents = contents; p.intensity = intensity; p.wrapS = wrapS; p.wrapT = wrapT; p.mipFilter = mipFilter; p.owner = o; return p }
    var light: SIMD4<Float> { let k = Float(intensity); if let c = contents as? UIColor { let l = c.linear; return SIMD4(l.x * k, l.y * k, l.z * k, l.w) }; if let n = contents as? NSNumber { let v = n.floatValue * k; return SIMD4(v, v, v, 1) }; return SIMD4(k, k, k, 1) }
    var picture: CGImage? { (contents as? CGImage) ?? (contents as? UIImage)?.cgImage }
}
public final class SCNMaterial {
    public enum LightingModel { case physicallyBased, constant, lambert, blinn, phong }
    nonisolated(unsafe) static var last: Int32 = 0
    let id: Int32; var dirty = true
    public var name: String?
    public var lightingModel = LightingModel.blinn { didSet { dirty = true } }
    public let diffuse, multiply, normal, roughness, metalness, emission, selfIllumination, transparent: SCNMaterialProperty
    public var isDoubleSided = false { didSet { dirty = true } }
    public var blendMode = SCNBlendMode.replace { didSet { dirty = true } }
    public var transparencyMode = SCNTransparencyMode.aOne
    public var writesToDepthBuffer = true { didSet { dirty = true } }
    public var readsFromDepthBuffer = true { didSet { dirty = true } }
    public var colorBufferWriteMask = SCNColorMask.all { didSet { dirty = true } }
    public var transparency: CGFloat = 1 { didSet { if transparency != oldValue { dirty = true } } }
    public var shaderModifiers: [SCNShaderModifierEntryPoint: String]? { didSet { dirty = true } }
    /// Set by the game's own Look: slow changes of tone, polish, a clear coat, grain, light soaking through; and what sort of thing it is.
    public var finish = SIMD8<Float>() { didSet { dirty = true } }
    public struct Sort: OptionSet { public let rawValue: Int32; public init(rawValue: Int32) { self.rawValue = rawValue }; public static let folk = Sort(rawValue: 1), pad = Sort(rawValue: 2), mould = Sort(rawValue: 4), leaf = Sort(rawValue: 8), dressed = Sort(rawValue: 16), sky = Sort(rawValue: 32), rain = Sort(rawValue: 64), snow = Sort(rawValue: 128), beam = Sort(rawValue: 256), glows = Sort(rawValue: 512) }
    public var sort: Sort = [] { didSet { dirty = true } }
    var clock: Float = 0, shaft = SIMD3<Float>()
    public init() { SCNMaterial.last += 1; id = SCNMaterial.last; func p() -> SCNMaterialProperty { SCNMaterialProperty() }; diffuse = p(); multiply = p(); normal = p(); roughness = p(); metalness = p(); emission = p(); selfIllumination = p(); transparent = p(); all.forEach { $0.owner = self } }
    private init(_ m: SCNMaterial) {
        SCNMaterial.last += 1; id = SCNMaterial.last; let o = m; let hold = SCNMaterialProperty(); _ = hold
        func p(_ q: SCNMaterialProperty) -> SCNMaterialProperty { let n = SCNMaterialProperty(); n.contents = q.contents; n.intensity = q.intensity; n.wrapS = q.wrapS; n.wrapT = q.wrapT; return n }
        diffuse = p(o.diffuse); multiply = p(o.multiply); normal = p(o.normal); roughness = p(o.roughness); metalness = p(o.metalness); emission = p(o.emission); selfIllumination = p(o.selfIllumination); transparent = p(o.transparent)
        name = o.name; lightingModel = o.lightingModel; isDoubleSided = o.isDoubleSided; blendMode = o.blendMode; writesToDepthBuffer = o.writesToDepthBuffer; readsFromDepthBuffer = o.readsFromDepthBuffer; transparency = o.transparency; finish = o.finish; sort = o.sort; colorBufferWriteMask = o.colorBufferWriteMask; all.forEach { $0.owner = self }
    }
    private var all: [SCNMaterialProperty] { [diffuse, multiply, normal, roughness, metalness, emission, selfIllumination, transparent] }
    public func copy() -> Any { SCNMaterial(self) }
    public func setValue(_ v: Any?, forKey k: String) { if let n = v as? NSNumber, k == "gymClock" { clock = n.floatValue; dirty = true }; if let n = v as? NSValue { shaft = n.v.v; dirty = true } }

    var hidden: Bool { colorBufferWriteMask.isEmpty }
    var overlay: Bool { !readsFromDepthBuffer }
    /// Drawn after everything solid.
    var blends: Bool { sort.contains(.leaf) ? false : blendMode == .alpha || blendMode == .add || blendMode == .multiply || !writesToDepthBuffer }
}

public final class SCNGeometrySource {
    public enum Semantic { case vertex, normal, color, texcoord, tangent, boneWeights, boneIndices }
    public let data: Data, semantic: Semantic, vectorCount: Int, usesFloatComponents: Bool, componentsPerVector: Int, bytesPerComponent: Int, dataOffset: Int, dataStride: Int
    public init(data: Data, semantic: Semantic, vectorCount: Int, usesFloatComponents: Bool, componentsPerVector: Int, bytesPerComponent: Int, dataOffset: Int, dataStride: Int) { self.data = data; self.semantic = semantic; self.vectorCount = vectorCount; self.usesFloatComponents = usesFloatComponents; self.componentsPerVector = componentsPerVector; self.bytesPerComponent = bytesPerComponent; self.dataOffset = dataOffset; self.dataStride = dataStride }
}
public enum SCNGeometryPrimitiveType { case triangles, triangleStrip, line, point }
public final class SCNGeometryElement {
    public let data: Data, primitiveType: SCNGeometryPrimitiveType, primitiveCount: Int, bytesPerIndex: Int; public var pointSize: CGFloat = 1, minimumPointScreenSpaceRadius: CGFloat = 1, maximumPointScreenSpaceRadius: CGFloat = 1
    public init(data: Data, primitiveType: SCNGeometryPrimitiveType, primitiveCount: Int, bytesPerIndex: Int) { self.data = data; self.primitiveType = primitiveType; self.primitiveCount = primitiveCount; self.bytesPerIndex = bytesPerIndex }
    public convenience init(indices: [UInt32], primitiveType: SCNGeometryPrimitiveType) { self.init(data: indices.withUnsafeBufferPointer { Data(buffer: $0) }, primitiveType: primitiveType, primitiveCount: indices.count / (primitiveType == .triangles ? 3 : 1), bytesPerIndex: 4) }
}
public final class SCNLevelOfDetail { public let geometry: SCNGeometry?, worldSpaceDistance: CGFloat; public init(geometry: SCNGeometry?, worldSpaceDistance: CGFloat) { self.geometry = geometry; self.worldSpaceDistance = worldSpaceDistance } }

public final class SCNLight { public enum LightType { case directional, omni, spot, ambient }; public enum ShadowMode { case forward, deferred }
    public var type = LightType.omni, color: Any = UIColor.white, intensity: CGFloat = 1000, castsShadow = false, shadowMode = ShadowMode.forward, shadowMapSize = CGSize.zero, shadowSampleCount = 0, shadowRadius: CGFloat = 0, shadowBias: CGFloat = 0, automaticallyAdjustsShadowProjection = true, orthographicScale: CGFloat = 1, zNear: CGFloat = 1, zFar: CGFloat = 100, shadowColor: Any = UIColor.black, attenuationStartDistance: CGFloat = 0, attenuationEndDistance: CGFloat = 0, spotInnerAngle: CGFloat = 0, spotOuterAngle: CGFloat = 45; public init() {} }
public final class SCNCamera { public enum Direction { case vertical, horizontal }; public var zNear = 1.0, zFar = 100.0, wantsHDR = false, projectionDirection = Direction.vertical, fieldOfView: CGFloat = 60, usesOrthographicProjection = false, orthographicScale = 1.0; public init() {} }
public final class SCNSkinner { public let bones: [SCNNode]; let inverse: [SIMD3<Float>]; public weak var skeleton: SCNNode?
    public init(baseGeometry g: SCNGeometry?, bones: [SCNNode], boneInverseBindTransforms: [NSValue]?, boneWeights: SCNGeometrySource, boneIndices: SCNGeometrySource) { self.bones = bones; inverse = (boneInverseBindTransforms ?? []).map { let c = $0.m.columns.3; return SIMD3(c.x, c.y, c.z) }; g?.body.bind(boneWeights, boneIndices) } }
open class SCNConstraint {}
public final class SCNBillboardConstraint: SCNConstraint { public override init() {} }
public enum SCNTransaction { nonisolated(unsafe) public static var animationDuration = 0.0; public static func flush() {}; public static func begin() {}; public static func commit() {} }

public final class SCNRenderer { public var scene: SCNScene?, pointOfView: SCNNode?; public enum Smooth { case none, multisampling4X }; public init(device: MTLDevice?, options: [String: Any]?) {}; public func snapshot(atTime: Double, with s: CGSize, antialiasingMode: Smooth) -> UIImage { UIImage(cgImage: CGImage(name: "")) } }
public let SCNMatrix4Identity = simd_float4x4.one
public func SCNMatrix4MakeRotation(_ a: Float, _ x: Float, _ y: Float, _ z: Float) -> SCNMatrix4 { let n = SCNNode(), l = max(1e-6, (x * x + y * y + z * z).squareRoot()), s = sin(a / 2) / l; n.simdOrientation = simd_quatf(ix: x * s, iy: y * s, iz: z * s, r: cos(a / 2)); return n.simdTransform }
extension simd_float4x4 { public var m41: Float { get { columns.3.x } set { columns.3.x = newValue } }; public var m42: Float { get { columns.3.y } set { columns.3.y = newValue } }; public var m43: Float { get { columns.3.z } set { columns.3.z = newValue } } }
