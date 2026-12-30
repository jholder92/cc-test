import Foundation
import Bridge

@inline(__always) public func said<T>(_ s: String, _ f: (UnsafePointer<CChar>, Int32) -> T) -> T { var s = s; return s.withUTF8 { b in b.withMemoryRebound(to: CChar.self) { c in c.baseAddress.map { f($0, Int32(c.count)) } ?? withUnsafePointer(to: CChar(0)) { f($0, 0) } } } }

open class CGColor { public let c: SIMD4<Double>; public init(_ c: SIMD4<Double>) { self.c = c } }
open class UIColor: Hashable {
    /// As it looks on a screen, from 0 to 1.
    public let c: SIMD4<Double>
    public init(red: CGFloat, green: CGFloat, blue: CGFloat, alpha: CGFloat) { c = SIMD4(Double(red), Double(green), Double(blue), Double(alpha)) }
    public init(white: CGFloat, alpha: CGFloat) { c = SIMD4(Double(white), Double(white), Double(white), Double(alpha)) }
    public static func == (a: UIColor, b: UIColor) -> Bool { a.c == b.c }
    public func hash(into h: inout Hasher) { h.combine(c) }
    public func getRed(_ r: inout CGFloat, green g: inout CGFloat, blue b: inout CGFloat, alpha a: inout CGFloat) { r = CGFloat(c.x); g = CGFloat(c.y); b = CGFloat(c.z); a = CGFloat(c.w) }
    public var cgColor: CGColor { CGColor(c) }
    public func withAlphaComponent(_ a: CGFloat) -> UIColor { UIColor(red: CGFloat(c.x), green: CGFloat(c.y), blue: CGFloat(c.z), alpha: a) }
    public func setFill() { CGContext.now?.setFillColor(cgColor) }
    public static let white = UIColor(white: 1, alpha: 1), black = UIColor(white: 0, alpha: 1), clear = UIColor(white: 0, alpha: 0)
    /// Amounts of light rather than how it looks.
    public var linear: SIMD4<Float> { func l(_ v: Double) -> Float { Float(v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)) }; return SIMD4(l(c.x), l(c.y), l(c.z), Float(c.w)) }
}
/// Any picture the browser has: one of the game's own, by name, or one drawn here.
open class CGImage { public let width: Int, height: Int, name: String?, canvas: Int32; public var address: String { name ?? "~\(canvas)" }; public init(name: String) { self.name = name; width = 0; height = 0; canvas = -1 }; public init(canvas: Int32, _ w: Int, _ h: Int) { name = nil; self.canvas = canvas; width = w; height = h }
    public func cropping(to r: CGRect) -> CGImage? { self } }
open class CFArrayBox {}
public struct CGColorSpace { public init() {}; public static let sRGB = "sRGB"; public init?(name: String) {} }
public func CGColorSpaceCreateDeviceRGB() -> CGColorSpace { CGColorSpace() }
public typealias CFArray = [CGColor]
public struct CGGradient { let colours: [SIMD4<Double>], at: [Double]; public init?(colorsSpace: CGColorSpace?, colors: CFArray, locations: [CGFloat]?) { colours = colors.map(\.c); at = (locations ?? colors.indices.map { CGFloat($0) / CGFloat(max(1, colors.count - 1)) }).map(Double.init) } }
public struct CGGradientDrawingOptions: OptionSet { public let rawValue: Int; public init(rawValue: Int) { self.rawValue = rawValue }; public static let drawsAfterEndLocation = CGGradientDrawingOptions(rawValue: 2), drawsBeforeStartLocation = CGGradientDrawingOptions(rawValue: 1) }
public enum CGLineCap: Int { case butt, round, square }
public enum CGLineJoin: Int { case miter, round, bevel }
public final class CGContext {
    public let id: Int32, width: Int, height: Int; public static var now: CGContext?
    public init(_ w: Int, _ h: Int) { width = w; height = h; id = js_canvas_new(Int32(w), Int32(h)) }
    private func op(_ k: Int32, _ a: [Double] = []) { a.withUnsafeBufferPointer { js_canvas_op(id, k, $0.baseAddress, Int32(a.count)) } }
    public func setFillColor(_ c: CGColor) { op(0, [c.c.x, c.c.y, c.c.z, c.c.w]) }
    public func setStrokeColor(_ c: CGColor) { op(1, [c.c.x, c.c.y, c.c.z, c.c.w]) }
    public func fill(_ r: CGRect) { op(2, [Double(r.minX), Double(r.minY), Double(r.width), Double(r.height)]) }
    public func fillEllipse(in r: CGRect) { op(3, [Double(r.midX), Double(r.midY), Double(r.width / 2), Double(r.height / 2)]) }
    public func move(to p: CGPoint) { op(4, [Double(p.x), Double(p.y)]) }
    public func addLine(to p: CGPoint) { op(5, [Double(p.x), Double(p.y)]) }
    public func addLines(between l: [CGPoint]) { for (i, p) in l.enumerated() { i == 0 ? move(to: p) : addLine(to: p) } }
    public func closePath() { op(6) }
    public func fillPath() { op(7) }
    public func strokePath() { op(8) }
    public func setLineWidth(_ w: CGFloat) { op(9, [Double(w)]) }
    public func setLineCap(_ c: CGLineCap) { op(10, [Double(c.rawValue)]) }
    public func setLineJoin(_ c: CGLineJoin) { op(11, [Double(c.rawValue)]) }
    public func scaleBy(x: CGFloat, y: CGFloat) { op(12, [Double(x), Double(y)]) }
    public func translateBy(x: CGFloat, y: CGFloat) { op(13, [Double(x), Double(y)]) }
    public func rotate(by a: CGFloat) { op(14, [Double(a)]) }
    public func saveGState() { op(15) }
    public func restoreGState() { op(16) }
    public func clip(to r: CGRect) { op(17, [Double(r.minX), Double(r.minY), Double(r.width), Double(r.height)]) }
    public func setShadow(offset: CGSize, blur: CGFloat, color: CGColor? = nil) { let c = color?.c ?? SIMD4(0, 0, 0, 0); op(18, [Double(offset.width), Double(offset.height), Double(blur), c.x, c.y, c.z, c.w]) }
    private func stops(_ g: CGGradient) -> [Double] { zip(g.colours, g.at).flatMap { [$1, $0.x, $0.y, $0.z, $0.w] } }
    public func drawRadialGradient(_ g: CGGradient, startCenter a: CGPoint, startRadius: CGFloat, endCenter b: CGPoint, endRadius: CGFloat, options: CGGradientDrawingOptions) { op(19, [Double(a.x), Double(a.y), Double(startRadius), Double(b.x), Double(b.y), Double(endRadius), Double(options.rawValue)] + stops(g)) }
    public func drawLinearGradient(_ g: CGGradient, start a: CGPoint, end b: CGPoint, options: CGGradientDrawingOptions) { op(20, [Double(a.x), Double(a.y), Double(b.x), Double(b.y)] + stops(g)) }
    public func addEllipse(in r: CGRect) { op(21, [Double(r.midX), Double(r.midY), Double(r.width / 2), Double(r.height / 2)]) }
    public func setAlpha(_ a: CGFloat) { op(22, [Double(a)]) }
    public func draw(_ name: String, in r: CGRect) { said(name) { js_canvas_draw(id, $0, $1, Double(r.minX), Double(r.minY), Double(r.width), Double(r.height)) } }
}
public final class UIBezierPath {
    private var steps: [(Int, [CGFloat])] = []
    public init() {}
    public init(ovalIn r: CGRect) { steps = [(21, [r.midX, r.midY, r.width / 2, r.height / 2])] }
    public func append(_ p: UIBezierPath) { steps += p.steps }
    public func move(to p: CGPoint) { steps.append((4, [p.x, p.y])) }
    public func addLine(to p: CGPoint) { steps.append((5, [p.x, p.y])) }
    public func close() { steps.append((6, [])) }
    public func fill() { guard let c = CGContext.now else { return }; for (k, a) in steps { let v = a.map(Double.init); v.withUnsafeBufferPointer { js_canvas_op(c.id, Int32(k), $0.baseAddress, Int32(v.count)) } }; c.fillPath() }
}
public final class UIImage {
    /// One of the game's own pictures, or nothing if there's no such thing.
    public convenience init?(named n: String) { var s = (0.0, 0.0); let ok = withUnsafeMutableBytes(of: &s) { b in said(n) { js_pic_size($0, $1, b.baseAddress!.assumingMemoryBound(to: Double.self)) } }; if ok == 0 { return nil }; self.init(named: n, size: CGSize(width: s.0, height: s.1)) }
    public struct SymbolConfiguration { public enum Weight { case regular, medium, semibold, bold, heavy, black }; public init(pointSize: CGFloat, weight: Weight) {} }
    public enum RenderingMode { case automatic, alwaysOriginal, alwaysTemplate }
    public let cgImage: CGImage?, size: CGSize
    public init(cgImage i: CGImage) { cgImage = i; size = CGSize(width: i.width, height: i.height) }
    public init(named n: String, size s: CGSize) { cgImage = CGImage(name: n); size = s }
    public init?(systemName: String, withConfiguration: SymbolConfiguration? = nil) { return nil }
    public convenience init?(contentsOfFile f: String) { self.init(cgImage: CGImage(name: "file:" + f)) }
    public func withTintColor(_ c: UIColor, renderingMode: RenderingMode = .automatic) -> UIImage { self }
    public func withRenderingMode(_ r: RenderingMode) -> UIImage { self }
    public func draw(in r: CGRect) { if let n = cgImage?.name { CGContext.now?.draw(n, in: r) } }
    public func preparingForDisplay() -> UIImage? { self }
    public func jpegData(compressionQuality: CGFloat) -> Data? { nil }
}
public final class UIGraphicsImageRendererFormat { public var scale: CGFloat = 1, opaque = false; public enum Range { case standard, automatic, extended }; public var preferredRange = Range.standard; public init() {} }
public struct UIGraphicsImageRendererContext { public let cgContext: CGContext }
public final class UIGraphicsImageRenderer { let size: CGSize; public init(size: CGSize, format: UIGraphicsImageRendererFormat = UIGraphicsImageRendererFormat()) { self.size = size }
    public func image(_ f: (UIGraphicsImageRendererContext) -> Void) -> UIImage { let c = CGContext(Int(size.width), Int(size.height)), was = CGContext.now; CGContext.now = c; f(UIGraphicsImageRendererContext(cgContext: c)); CGContext.now = was; return UIImage(cgImage: CGImage(canvas: c.id, c.width, c.height)) } }

public func CACurrentMediaTime() -> Double { js_now() }
public final class CAKeyframeAnimation { public var values: [Any]?, keyTimes: [NSNumber]?, duration = 0.0; public init() {} }
public enum UIAccessibility { public static var isReduceMotionEnabled: Bool { js_calm() != 0 }; public struct Notification { public static let announcement = Notification() }; public static func post(notification: Notification, argument: Any?) { if let s = argument as? String { said(s) { js_tell(1, $0, $1, 0, 0) } } } }
/// Phones buzz; computers don't.
public final class UIImpactFeedbackGenerator { public enum FeedbackStyle { case light, medium, heavy, rigid, soft }; public init(style: FeedbackStyle = .medium) {}; public func impactOccurred() {} }
public final class UISelectionFeedbackGenerator { public init() {}; public func selectionChanged() {} }
public final class UINotificationFeedbackGenerator { public enum FeedbackType { case success, warning, error }; public init() {}; public func notificationOccurred(_ t: FeedbackType) {} }
public struct UIEdgeInsets { public var top: CGFloat = 0, left: CGFloat = 0, bottom: CGFloat = 0, right: CGFloat = 0; public init() {} }
open class UIView { public var frame = CGRect.zero; public var bounds: CGRect { get { CGRect(origin: .zero, size: frame.size) } set { frame.size = newValue.size } }; public var safeAreaInsets = UIEdgeInsets(); public init(frame: CGRect = .zero) { self.frame = frame }
    /// Words that float up from somewhere in the gym.
    public func floats(_ s: String, _ x: Double, _ y: Double) { said(s) { js_tell(4, $0, $1, x, y) } }; public var subviews: [UIView] { [] } }
extension UIImage {
    /// Write a photo the page has taken into a file.
    public func keep(_ path: String) { said((cgImage?.name ?? "") + "|" + path) { js_tell(7, $0, $1, 0, 0) } } }
