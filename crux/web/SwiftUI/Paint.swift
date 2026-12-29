import Foundation
import Bridge

// ---------------------------------------------------------------- colours and gradients
public protocol ShapeStyle { var css: String { get }; var flat: Color? { get } }
public struct Color: Hashable, ShapeStyle, Sendable { var r, g, b, a: Double
    public init(red: Double, green: Double, blue: Double, opacity: Double = 1) { r = red; g = green; b = blue; a = opacity }
    public init(white: Double, opacity: Double = 1) { r = white; g = white; b = white; a = opacity }
    public init(uiColor c: UIColor) { r = c.c.x; g = c.c.y; b = c.c.z; a = c.c.w }
    public func opacity(_ k: Double) -> Color { var c = self; c.a *= k; return c }
    public static let white = Color(white: 1), black = Color(white: 0), clear = Color(white: 0, opacity: 0), red = Color(red: 1, green: 0.27, blue: 0.23), orange = Color(red: 1, green: 0.62, blue: 0.04), yellow = Color(red: 1, green: 0.84, blue: 0.04), green = Color(red: 0.19, green: 0.82, blue: 0.35), blue = Color(red: 0.04, green: 0.52, blue: 1), purple = Color(red: 0.75, green: 0.35, blue: 0.95), pink = Color(red: 1, green: 0.22, blue: 0.37), teal = Color(red: 0.25, green: 0.78, blue: 0.88), indigo = Color(red: 0.37, green: 0.36, blue: 0.9), gray = Color(white: 0.56), brown = Color(red: 0.67, green: 0.56, blue: 0.41), mint = Color(red: 0.4, green: 0.83, blue: 0.81), cyan = Color(red: 0.39, green: 0.82, blue: 1), primary = Color.white, secondary = Color(white: 0.92, opacity: 0.6)
    public var css: String { func i(_ v: Double) -> Int { Int((max(0, min(1, v)) * 255).rounded()) }; return a >= 1 ? "rgb(\(i(r)),\(i(g)),\(i(b)))" : "rgba(\(i(r)),\(i(g)),\(i(b)),\((a * 1000).rounded() / 1000))" }
    public var flat: Color? { self } }
extension Color: Prim { public func nodes(_ c: Ctx) -> [Node] { [PaintNode(c.path, css)] } }
extension ShapeStyle where Self == Color { public static var white: Color { .init(white: 1) }; public static var black: Color { .init(white: 0) }; public static var clear: Color { .init(white: 0, opacity: 0) }; public static var primary: Color { .init(white: 1) }; public static var secondary: Color { .init(white: 0.92, opacity: 0.6) }; public static var red: Color { Color.red }; public static var yellow: Color { Color.yellow } }
public struct AnyShapeStyle: ShapeStyle { public let css: String, flat: Color?; public init<S: ShapeStyle>(_ s: S) { css = s.css; flat = s.flat } }
public struct Gradient { public struct Stop { public var color: Color, location: CGFloat; public init(color: Color, location: CGFloat) { self.color = color; self.location = location } }; public var stops: [Stop]; public init(colors: [Color]) { stops = colors.enumerated().map { Stop(color: $1, location: CGFloat($0) / CGFloat(max(1, colors.count - 1))) } }; public init(stops: [Stop]) { self.stops = stops }
    func css(_ a: CGFloat = 0, _ b: CGFloat = 1) -> String { stops.map { "\($0.color.css) \(Out0.n((a + (b - a) * $0.location) * 100))%" }.joined(separator: ",") } }
enum Out0 { static func n(_ v: CGFloat) -> String { String((Double(v) * 100).rounded() / 100) } }
public struct LinearGradient: ShapeStyle, Prim { let g: Gradient, a: UnitPoint, b: UnitPoint; nonisolated public init(colors: [Color], startPoint: UnitPoint, endPoint: UnitPoint) { g = Gradient(colors: colors); a = startPoint; b = endPoint }; nonisolated public init(stops: [Gradient.Stop], startPoint: UnitPoint, endPoint: UnitPoint) { g = Gradient(stops: stops); a = startPoint; b = endPoint }; nonisolated public init(gradient: Gradient, startPoint: UnitPoint, endPoint: UnitPoint) { g = gradient; a = startPoint; b = endPoint }
    nonisolated public var css: String { let dx = b.x - a.x, dy = b.y - a.y; let w: String, k: (CGFloat, CGFloat); if dx == 0 { w = dy > 0 ? "to bottom" : "to top"; k = dy > 0 ? (a.y, b.y) : (1 - a.y, 1 - b.y) } else if dy == 0 { w = dx > 0 ? "to right" : "to left"; k = dx > 0 ? (a.x, b.x) : (1 - a.x, 1 - b.x) } else { w = "to \(dy > 0 ? "bottom" : "top") \(dx > 0 ? "right" : "left")"; k = (0, 1) }; return "linear-gradient(\(w),\(g.css(k.0, k.1)))" }
    nonisolated public var flat: Color? { nil }; public func nodes(_ c: Ctx) -> [Node] { [PaintNode(c.path, css)] } }
public struct RadialGradient: ShapeStyle, Prim { let g: Gradient, c: UnitPoint, r0: CGFloat, r1: CGFloat; nonisolated public init(colors: [Color], center: UnitPoint, startRadius: CGFloat, endRadius: CGFloat) { g = Gradient(colors: colors); c = center; r0 = startRadius; r1 = endRadius }
    nonisolated public var css: String { "radial-gradient(circle \(Out0.n(r1))px at \(Out0.n(c.x * 100))% \(Out0.n(c.y * 100))%,\(g.css(r0 / max(r1, 1), 1)))" }; nonisolated public var flat: Color? { nil }; public func nodes(_ x: Ctx) -> [Node] { [PaintNode(x.path, css)] } }
public struct EllipticalGradient: ShapeStyle, Prim { let g: Gradient, r: CGFloat; nonisolated public init(gradient: Gradient, center: UnitPoint = .center, startRadiusFraction: CGFloat = 0, endRadiusFraction: CGFloat = 0.5) { g = gradient; r = endRadiusFraction }
    nonisolated public var css: String { "radial-gradient(ellipse \(Out0.n(r * 100))% \(Out0.n(r * 100))% at 50% 50%,\(g.css()))" }; nonisolated public var flat: Color? { nil }; public func nodes(_ x: Ctx) -> [Node] { [PaintNode(x.path, css)] } }
final class PaintNode: Node { let css: String; init(_ k: UInt64, _ c: String) { css = c; super.init(k) }; override func set(_ r: CGRect, _ o: Out) { o.box(key, r, css == "rgba(0,0,0,0)" ? "" : "background:\(css);") } }

// ---------------------------------------------------------------- outlines
public struct Path: Hashable { var d = "", now = CGPoint.zero; public init() {}; public init(_ f: (inout Path) -> Void) { f(&self) }
    public init(roundedRect r: CGRect, cornerRadius: CGFloat) { addRoundedRect(r, cornerRadius) }; public init(ellipseIn r: CGRect) { addEllipse(in: r) }; public init(_ r: CGRect) { addRect(r) }
    private func n(_ v: CGFloat) -> String { Out0.n(v) }
    public mutating func move(to p: CGPoint) { d += "M\(n(p.x)) \(n(p.y))"; now = p }
    public mutating func addLine(to p: CGPoint) { d += "L\(n(p.x)) \(n(p.y))"; now = p }
    public mutating func addLines(_ l: [CGPoint]) { for (i, p) in l.enumerated() { i == 0 ? move(to: p) : addLine(to: p) } }
    public mutating func addQuadCurve(to p: CGPoint, control c: CGPoint) { d += "Q\(n(c.x)) \(n(c.y)) \(n(p.x)) \(n(p.y))"; now = p }
    public mutating func addCurve(to p: CGPoint, control1 a: CGPoint, control2 b: CGPoint) { d += "C\(n(a.x)) \(n(a.y)) \(n(b.x)) \(n(b.y)) \(n(p.x)) \(n(p.y))"; now = p }
    public mutating func closeSubpath() { d += "Z" }
    public mutating func addRect(_ r: CGRect) { d += "M\(n(r.minX)) \(n(r.minY))H\(n(r.maxX))V\(n(r.maxY))H\(n(r.minX))Z" }
    mutating func addRoundedRect(_ r: CGRect, _ c: CGFloat) { let c = min(c, min(r.width, r.height) / 2); d += "M\(n(r.minX + c)) \(n(r.minY))H\(n(r.maxX - c))A\(n(c)) \(n(c)) 0 0 1 \(n(r.maxX)) \(n(r.minY + c))V\(n(r.maxY - c))A\(n(c)) \(n(c)) 0 0 1 \(n(r.maxX - c)) \(n(r.maxY))H\(n(r.minX + c))A\(n(c)) \(n(c)) 0 0 1 \(n(r.minX)) \(n(r.maxY - c))V\(n(r.minY + c))A\(n(c)) \(n(c)) 0 0 1 \(n(r.minX + c)) \(n(r.minY))Z" }
    public mutating func addEllipse(in r: CGRect) { let a = n(r.width / 2), b = n(r.height / 2); d += "M\(n(r.minX)) \(n(r.midY))A\(a) \(b) 0 1 1 \(n(r.maxX)) \(n(r.midY))A\(a) \(b) 0 1 1 \(n(r.minX)) \(n(r.midY))Z" }
    public mutating func addArc(center c: CGPoint, radius: CGFloat, startAngle: Angle, endAngle: Angle, clockwise: Bool) { let a = startAngle.radians, b = endAngle.radians, p = CGPoint(x: c.x + radius * cos(a), y: c.y + radius * sin(a)), q = CGPoint(x: c.x + radius * cos(b), y: c.y + radius * sin(b)); var s = clockwise ? a - b : b - a; while s < 0 { s += 2 * .pi }; d += (d.isEmpty || d.hasSuffix("Z") ? "M" : "L") + "\(n(p.x)) \(n(p.y))A\(n(radius)) \(n(radius)) 0 \(s > .pi ? 1 : 0) \(clockwise ? 0 : 1) \(n(q.x)) \(n(q.y))"; now = q }
    public mutating func addPath(_ p: Path) { d += p.d } }
public struct Angle: Hashable { public let radians: Double; public init(degrees: Double) { radians = degrees * .pi / 180 }; public init(radians: Double) { self.radians = radians }; public static func degrees(_ v: Double) -> Angle { Angle(degrees: v) }; public static func radians(_ v: Double) -> Angle { Angle(radians: v) }; public static let zero = Angle(radians: 0) }
/// What the page can round off by itself: how much, for a given size.
enum Round { case corner(CGFloat), capsule, circle, square, drawn }
@MainActor @preconcurrency public protocol Shape: View { nonisolated func path(in r: CGRect) -> Path; var round: RoundBox { get } }
public struct RoundBox { let r: Round }
extension Shape { public var round: RoundBox { RoundBox(r: .drawn) }; public var body: ShapeView<Self> { ShapeView(s: self, fill: nil) }
    public func fill<S: ShapeStyle>(_ s: S) -> ShapeView<Self> { ShapeView(s: self, fill: AnyShapeStyle(s)) }
    public func stroke<S: ShapeStyle>(_ s: S, lineWidth: CGFloat = 1) -> ShapeView<Self> { ShapeView(s: self, fill: AnyShapeStyle(s), line: StrokeStyle(lineWidth: lineWidth)) }
    public func stroke<S: ShapeStyle>(_ s: S, style: StrokeStyle) -> ShapeView<Self> { ShapeView(s: self, fill: AnyShapeStyle(s), line: style) }
    public func trim(from: CGFloat = 0, to: CGFloat = 1) -> Trimmed<Self> { Trimmed(s: self, a: from, b: to) } }
public protocol InsettableShape: Shape {}
extension InsettableShape { public func strokeBorder<S: ShapeStyle>(_ s: S, lineWidth: CGFloat = 1) -> ShapeView<Self> { ShapeView(s: self, fill: AnyShapeStyle(s), line: StrokeStyle(lineWidth: lineWidth), inside: true) }; public func strokeBorder<S: ShapeStyle>(_ s: S, style: StrokeStyle) -> ShapeView<Self> { ShapeView(s: self, fill: AnyShapeStyle(s), line: style, inside: true) } }
public struct StrokeStyle { public var lineWidth: CGFloat, lineCap: CGLineCap, lineJoin: CGLineJoin, dash: [CGFloat]; public init(lineWidth: CGFloat = 1, lineCap: CGLineCap = .butt, lineJoin: CGLineJoin = .miter, dash: [CGFloat] = [], dashPhase: CGFloat = 0) { self.lineWidth = lineWidth; self.lineCap = lineCap; self.lineJoin = lineJoin; self.dash = dash }
    var svg: String { "stroke-width=\"\(Out0.n(lineWidth))\" stroke-linecap=\"\(["butt", "round", "square"][lineCap.rawValue])\" stroke-linejoin=\"\(["miter", "round", "bevel"][lineJoin.rawValue])\"" + (dash.isEmpty ? "" : " stroke-dasharray=\"\(dash.map { Out0.n($0) }.joined(separator: " "))\"") } }
public struct Trimmed<S: Shape>: Shape { let s: S, a: CGFloat, b: CGFloat; nonisolated public func path(in r: CGRect) -> Path { s.path(in: r) } }
public enum RoundedCornerStyle { case circular, continuous }
public struct RoundedRectangle: InsettableShape { let r: CGFloat; nonisolated public init(cornerRadius: CGFloat, style: RoundedCornerStyle = .continuous) { r = cornerRadius }; nonisolated public func path(in q: CGRect) -> Path { Path(roundedRect: q, cornerRadius: r) }; public var round: RoundBox { RoundBox(r: .corner(r)) } }
public struct Rectangle: InsettableShape { nonisolated public init() {}; nonisolated public func path(in q: CGRect) -> Path { Path(q) }; public var round: RoundBox { RoundBox(r: .square) } }
public struct Capsule: InsettableShape { nonisolated public init(style: RoundedCornerStyle = .continuous) {}; nonisolated public func path(in q: CGRect) -> Path { Path(roundedRect: q, cornerRadius: min(q.width, q.height) / 2) }; public var round: RoundBox { RoundBox(r: .capsule) } }
public struct Circle: InsettableShape { nonisolated public init() {}; nonisolated public func path(in q: CGRect) -> Path { let d = min(q.width, q.height); return Path(ellipseIn: CGRect(x: q.midX - d / 2, y: q.midY - d / 2, width: d, height: d)) }; public var round: RoundBox { RoundBox(r: .circle) } }
public struct Ellipse: InsettableShape { nonisolated public init() {}; nonisolated public func path(in q: CGRect) -> Path { Path(ellipseIn: q) } }
public struct UnevenRoundedRectangle: InsettableShape { let a: CGFloat; nonisolated public init(topLeadingRadius: CGFloat = 0, bottomLeadingRadius: CGFloat = 0, bottomTrailingRadius: CGFloat = 0, topTrailingRadius: CGFloat = 0, style: RoundedCornerStyle = .continuous) { a = topLeadingRadius }; nonisolated public func path(in q: CGRect) -> Path { Path(roundedRect: q, cornerRadius: a) } }
public struct AnyShape: Shape { let s: any Shape; nonisolated public init<S: Shape>(_ s: S) { self.s = s }; nonisolated public func path(in r: CGRect) -> Path { s.path(in: r) }; public var round: RoundBox { s.round } }
extension Shape where Self == RoundedRectangle { public static func rect(cornerRadius: CGFloat, style: RoundedCornerStyle = .continuous) -> RoundedRectangle { RoundedRectangle(cornerRadius: cornerRadius) } }
extension Shape where Self == Rectangle { public static var rect: Rectangle { Rectangle() } }
extension Shape where Self == Circle { public static var circle: Circle { Circle() } }
extension Shape where Self == Capsule { public static var capsule: Capsule { Capsule() } }
public struct ShapeView<S: Shape>: Prim { let s: S, fill: AnyShapeStyle?; var line: StrokeStyle?, inside = false, under: AnyView?
    public func nodes(_ c: Ctx) -> [Node] { let d = c.down(41), n = ShapeNode(d.path, s, fill ?? c.env.ink, line, inside); return under.map { [ZNode(d.down(1).path, $0.nodes(d.down(2)) + [n], .center)] } ?? [n] }
    public func fill<T: ShapeStyle>(_ t: T) -> ShapeView<S> { var n = ShapeView(s: s, fill: AnyShapeStyle(t)); n.under = AnyView(self); return n }
    public func stroke<T: ShapeStyle>(_ t: T, lineWidth: CGFloat = 1) -> ShapeView<S> { var n = ShapeView(s: s, fill: AnyShapeStyle(t), line: StrokeStyle(lineWidth: lineWidth)); n.under = AnyView(self); return n }
    public func strokeBorder<T: ShapeStyle>(_ t: T, lineWidth: CGFloat = 1) -> ShapeView<S> { var n = ShapeView(s: s, fill: AnyShapeStyle(t), line: StrokeStyle(lineWidth: lineWidth), inside: true); n.under = AnyView(self); return n } }
@MainActor func cut(_ s: any Shape, _ z: CGSize) -> String { switch s.round.r { case .square: return "overflow:hidden;"; case let .corner(r): return "overflow:hidden;border-radius:\(Out.n(r))px;"; case .capsule: return "overflow:hidden;border-radius:999px;"; case .circle: return "overflow:hidden;border-radius:50%;"; case .drawn: return "clip-path:path('\(s.path(in: CGRect(origin: .zero, size: z)).d)');" } }
final class ShapeNode: Node { let s: any Shape, ink: AnyShapeStyle, line: StrokeStyle?, inside: Bool; init(_ k: UInt64, _ s: any Shape, _ i: AnyShapeStyle, _ l: StrokeStyle?, _ inside: Bool) { self.s = s; ink = i; line = l; self.inside = inside; super.init(k) }
    override func measure(_ p: Offer) -> CGSize { let w = p.width ?? 10, h = p.height ?? 10; if case .circle = s.round.r { let d = min(w, h); return CGSize(width: d, height: d) }; return CGSize(width: w, height: h) }
    override func set(_ r: CGRect, _ o: Out) {
        var q = r, c = ""; let trim = s as? any Trims; let kind = s.round.r
        if trim == nil, line == nil || (line!.dash.isEmpty && ink.flat != nil) || (line!.dash.isEmpty && inside) { var ok = true; switch kind { case .square: break; case let .corner(v): c = "border-radius:\(Out.n(v + (line == nil || inside ? 0 : line!.lineWidth / 2)))px;"; case .capsule: c = "border-radius:999px;"; case .circle: c = "border-radius:50%;"; case .drawn: ok = false }
            if ok { if let l = line { if !inside { q = q.insetBy(dx: -l.lineWidth / 2, dy: -l.lineWidth / 2) }; if let f = ink.flat { c += "box-sizing:border-box;border:\(Out0.n(l.lineWidth))px solid \(f.css);" } else { c += "padding:\(Out0.n(l.lineWidth))px;box-sizing:border-box;background:\(ink.css);-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;" } } else { c += "background:\(ink.css);" }; o.box(key, q, c); return } }
        let d = s.path(in: CGRect(origin: .zero, size: r.size)).d, colour = ink.flat?.css ?? "#fff"; var a = line.map { "fill=\"none\" stroke=\"\(colour)\" \($0.svg)" } ?? "fill=\"\(colour)\""; if let t = trim { a += " pathLength=\"1\" stroke-dasharray=\"\(Out0.n(t.span.1 - t.span.0)) 2\" stroke-dashoffset=\"\(Out0.n(-t.span.0))\"" }
        o.box(key, r, ink.flat == nil && line == nil ? "background:\(ink.css);clip-path:path('\(d)');" : "", kind: "v", text: ink.flat == nil && line == nil ? "" : "<path d=\"\(d)\" \(a)/>") } }
@MainActor protocol Trims { var span: (CGFloat, CGFloat) { get } }
extension Trimmed: Trims { var span: (CGFloat, CGFloat) { (a, b) } }

/// Drawing by hand.
public struct GraphicsContext { final class Sheet { var s = "" }; let o = Sheet(); public enum Shading { case color(Color), style(AnyShapeStyle); var css: String { switch self { case let .color(c): c.css; case let .style(s): s.css } } }; public var opacity = 1.0
    public func fill(_ p: Path, with s: Shading) { o.s += "<path d=\"\(p.d)\" fill=\"\(s.css)\"/>" }
    public func stroke(_ p: Path, with s: Shading, lineWidth: CGFloat = 1) { stroke(p, with: s, style: StrokeStyle(lineWidth: lineWidth)) }
    public func stroke(_ p: Path, with s: Shading, style: StrokeStyle) { o.s += "<path d=\"\(p.d)\" fill=\"none\" stroke=\"\(s.css)\" \(style.svg)/>" } }
public struct Canvas: Prim { let f: (inout GraphicsContext, CGSize) -> Void; public init(_ f: @escaping (inout GraphicsContext, CGSize) -> Void) { self.f = f }; public func nodes(_ c: Ctx) -> [Node] { [DrawnNode(c.down(42).path, f)] } }
final class DrawnNode: Node { let f: (inout GraphicsContext, CGSize) -> Void; init(_ k: UInt64, _ f: @escaping (inout GraphicsContext, CGSize) -> Void) { self.f = f; super.init(k) }; override func set(_ r: CGRect, _ o: Out) { var g = GraphicsContext(); f(&g, r.size); o.box(key, r, "", kind: "v", text: g.o.s) } }
