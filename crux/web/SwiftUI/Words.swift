import Foundation
import Bridge

public struct Font: Hashable, Sendable { public enum Weight: Int, Sendable { case ultraLight = 200, light = 300, regular = 400, medium = 500, semibold = 600, bold = 700, heavy = 800, black = 900 }; public enum Design: Sendable { case `default`, rounded, monospaced, serif }
    public enum TextStyle: Sendable { case largeTitle, title, title2, title3, headline, subheadline, body, callout, footnote, caption, caption2; var size: CGFloat { switch self { case .largeTitle: 34; case .title: 28; case .title2: 22; case .title3: 20; case .headline, .body: 17; case .callout: 16; case .subheadline: 15; case .footnote: 13; case .caption: 12; case .caption2: 11 } } }
    var size: CGFloat, w: Weight, face: String?
    public static func system(_ s: TextStyle, design: Design? = nil, weight: Weight? = nil) -> Font { Font(size: s.size, w: weight ?? (s == .headline ? .semibold : .regular), face: nil) }
    public static func system(size: CGFloat, weight: Weight? = nil, design: Design? = nil) -> Font { Font(size: size, w: weight ?? .regular, face: nil) }
    public static func custom(_ n: String, size: CGFloat, relativeTo: TextStyle? = nil) -> Font { Font(size: size, w: .regular, face: n) }
    public static func custom(_ n: String, fixedSize: CGFloat) -> Font { Font(size: fixedSize, w: .regular, face: n) }
    public static let largeTitle = system(.largeTitle), title = system(.title), title2 = system(.title2), title3 = system(.title3), headline = system(.headline), subheadline = system(.subheadline), body = system(.body), callout = system(.callout), footnote = system(.footnote), caption = system(.caption), caption2 = system(.caption2)
    public func bold() -> Font { weight(.bold) }; public func weight(_ w: Weight) -> Font { var f = self; f.w = w; return f }; public func monospacedDigit() -> Font { self }
    func css(_ k: CGFloat, _ x: Weight?) -> String { "\((x ?? w).rawValue) \(Out0.n(size * k))px \(face.map { "\"\($0)\"," } ?? "")var(--face)" } 
    func plain(_ k: CGFloat, _ x: Weight?) -> String { "\((x ?? w).rawValue) \(Out0.n(size * k))px \(face.map { "\"\($0)\"," } ?? "")Nunito, ui-rounded, system-ui, sans-serif" } }

public struct Text: Prim { let s: String; var f: Font?, w: Font.Weight?, c: Color?, more: [Text] = []
    nonisolated public static func + (a: Text, b: Text) -> Text { var t = a; t.more.append(b); return t }
    nonisolated public func font(_ v: Font?) -> Text { var t = self; t.f = v; return t }; nonisolated public func bold() -> Text { fontWeight(.bold) }; nonisolated public func fontWeight(_ v: Font.Weight?) -> Text { var t = self; t.w = v; return t }
    nonisolated public func foregroundStyle(_ v: Color) -> Text { foregroundColor(v) }
    nonisolated public init(_ s: String) { self.s = s }; nonisolated public init<S: StringProtocol>(_ s: S) { self.s = String(s) }; nonisolated public init(verbatim s: String) { self.s = s }
    nonisolated public func foregroundColor(_ c: Color?) -> Text { var t = self; t.c = c; return t }
    public func nodes(_ x: Ctx) -> [Node] { let e = x.env; let n = TextNode(x.down(51).path, s + more.map(\.s).joined(), f ?? e.font, w ?? (f == nil ? e.weight : nil), c.map { AnyShapeStyle($0) } ?? e.ink, e); if !more.isEmpty { n.parts = ([self] + more).map { ($0.s, $0.w, $0.c) } }; return [n] } }
final class TextNode: Node { let s: String, f: Font, w: Font.Weight?, ink: AnyShapeStyle, e: EnvironmentValues; var parts: [(String, Font.Weight?, Color?)] = []
    init(_ k: UInt64, _ s: String, _ f: Font, _ w: Font.Weight?, _ i: AnyShapeStyle, _ e: EnvironmentValues) { self.s = s; self.f = f; self.w = w; ink = i; self.e = e; super.init(k) }
    static var widths: [String: [Substring: CGFloat]] = [:]
    static func long(_ s: Substring, _ font: String) -> CGFloat { if let v = widths[font]?[s] { return v }; let v = CGFloat(said(String(s)) { a, n in said(font) { js_ui_width(a, n, $0, $1) } }); if widths[font, default: [:]].count > 4000 { widths[font] = [:] }; widths[font, default: [:]][s] = v; return v }
    private struct Laid { var lines: [String], wide: CGFloat, cut: Bool }
    /// Break it into lines the way the page would, so that the page has nothing left to decide.
    private func lay(_ room: CGFloat?, _ most: Int?, _ k: CGFloat) -> Laid {
        let font = f.plain(k, w), space = TextNode.long(" ", font); var out: [(String, CGFloat)] = [], cut = false
        for para in s.split(separator: "\n", omittingEmptySubsequences: false) { var line = "", x: CGFloat = 0
            for word in para.split(separator: " ", omittingEmptySubsequences: false) { let v = TextNode.long(word, font); if line.isEmpty { line = String(word); x = v } else if let room, x + space + v > room + 0.5 { out.append((line, x)); line = String(word); x = v } else { line += " " + word; x += space + v } }; out.append((line, x)) }
        if let most, out.count > most { out = Array(out.prefix(most)); cut = true }
        if let room, out.contains(where: { $0.1 > room + 0.5 }) { cut = true }
        if cut, let room { let i = out.count - 1; var t = Substring(out[i].0); while t.count > 1, TextNode.long(t + "…", font) > room { t = t.dropLast() }; let q = String(t).trimmingCharacters(in: .whitespaces) + "…"; if out[i].1 > room + 0.5 || out.count == most { out[i] = (q, min(room, TextNode.long(q[...], font))) } }
        return Laid(lines: out.map(\.0), wide: min(out.map(\.1).max() ?? 0, room ?? .infinity), cut: cut) }
    private func high(_ k: CGFloat) -> CGFloat { (f.size * k * 1.21).rounded(.up) }
    /// The same words in the same room always break the same way, and most words on the page don't change from one moment to the next.
    private struct Asked: Hashable { let s: String, f: Font, w: Font.Weight?, x: CGFloat, y: CGFloat, lines: Int, least: CGFloat }
    private static var known: [Asked: (Laid, CGFloat)] = [:]
    private func best(_ p: Offer) -> (Laid, CGFloat) { let q = Asked(s: s, f: f, w: w, x: p.width ?? -1, y: p.height ?? -1, lines: e.lines ?? -1, least: e.least); if let b = TextNode.known[q] { return b }; let b = find(p); if TextNode.known.count > 3000 { TextNode.known = [:] }; TextNode.known[q] = b; return b }
    private func find(_ p: Offer) -> (Laid, CGFloat) {
        var k: CGFloat = 1; let room = p.width == .infinity ? nil : p.width; while true { var most = e.lines; if let h = p.height, h != .infinity { let n = max(1, Int((h + 2) / high(k))); most = min(most ?? n, n) }; let l = lay(room, most, k); if !l.cut || k <= e.least + 0.001 { return (l, k) }; k = max(e.least, k - 0.05) } }
    override func measure(_ p: Offer) -> CGSize { let (l, k) = best(p); return CGSize(width: l.wide.rounded(.up), height: high(k) * CGFloat(max(l.lines.count, e.reserve))) }
    override func set(_ r: CGRect, _ o: Out) { let (l, k) = best(Offer(width: r.width + 0.6, height: r.height + 0.6)), a = e.align
        var c = "font:\(f.css(k, w));line-height:\(Out0.n(high(k)))px;text-align:\(a == .leading ? "left" : a == .center ? "center" : "right");" + (e.digits ? "font-variant-numeric:tabular-nums;" : ""); if let q = ink.flat { c += "color:\(q.css);" } else { c += "background:\(ink.css);-webkit-background-clip:text;color:transparent;" }; if e.dark > 0 { c += "opacity:.5;" }
        if !parts.isEmpty { o.more += "\u{3}parts=" + parts.map { "\($0.0.count)~\($0.1.map { String($0.rawValue) } ?? "")~\($0.2?.css ?? "")" }.joined(separator: "|") }
        o.box(key, r.insetBy(dx: a == .center ? -3 : 0, dy: 0), c, kind: "t", text: l.lines.joined(separator: "\n")) } }

public struct Image: Prim { let what: String, z: CGSize; var bends = false, tile = false, sign = false, soft = true
    nonisolated public init(uiImage i: UIImage) { what = i.cgImage?.address ?? ""; z = i.size }; nonisolated public init(systemName n: String) { what = n; z = .zero; sign = true }; nonisolated public init(_ n: String) { what = n; z = UIImage(named: n)?.size ?? .zero }
    public enum ResizingMode { case tile, stretch }; public enum Interpolation { case none, low, medium, high }; public enum Scale { case small, medium, large }; public enum TemplateRenderingMode { case template, original }
    nonisolated public func resizable(resizingMode: ResizingMode = .stretch) -> Image { var i = self; i.bends = true; i.tile = resizingMode == .tile; return i }; nonisolated public func interpolation(_ q: Interpolation) -> Image { var i = self; i.soft = q != .none; return i }; nonisolated public func renderingMode(_ m: TemplateRenderingMode?) -> Image { self }
    public func nodes(_ c: Ctx) -> [Node] { [ImageNode(c.down(52).path, self, c.env)] } }
final class ImageNode: Node { let i: Image, e: EnvironmentValues; init(_ k: UInt64, _ i: Image, _ e: EnvironmentValues) { self.i = i; self.e = e; super.init(k) }
    override func measure(_ p: Offer) -> CGSize { if i.sign { let s = e.font.size * 1.18 * (e.large ? 1.2 : 1); return CGSize(width: s.rounded(.up), height: s.rounded(.up)) }; if i.bends { return CGSize(width: p.width ?? i.z.width, height: p.height ?? i.z.height) }; return i.z }
    override func set(_ r: CGRect, _ o: Out) { if i.sign { o.box(key, r, "color:\(e.ink.flat?.css ?? "#fff");--w:\((e.weight ?? e.font.w).rawValue);", kind: "g", text: i.what) } else { o.box(key, r, i.tile ? "" : i.soft ? "" : "image-rendering:pixelated;", kind: i.tile ? "r" : "i", text: i.what) } } }

public struct Label<A: View, B: View>: Prim { let t: A, i: B; public init(@ViewBuilder title: () -> A, @ViewBuilder icon: () -> B) { t = title(); i = icon() }; public func nodes(_ c: Ctx) -> [Node] { HStack(spacing: 7) { i; t }.nodes(c) } }
extension Label where A == Text, B == Image { public init(_ s: String, systemImage: String) { t = Text(s); i = Image(systemName: systemImage) } }
public struct Divider: Prim { public init() {}; public func nodes(_ c: Ctx) -> [Node] { let d = Spacer.down; return Color.white.opacity(0.16).frame(width: d ? nil : 1, height: d ? 1 : nil).nodes(c.down(53)) } }

// ---------------------------------------------------------------- buttons and other things to press
public struct ButtonRole { let k: Int; public static let destructive = ButtonRole(k: 1), cancel = ButtonRole(k: 2) }
public struct ButtonStyleConfiguration { public struct Label: Prim { let v: AnyView; public func nodes(_ c: Ctx) -> [Node] { v.nodes(c) } }; public let label: Label, isPressed: Bool, role: ButtonRole? }
@MainActor @preconcurrency public protocol ButtonStyle { associatedtype Body: View; typealias Configuration = ButtonStyleConfiguration; @ViewBuilder func makeBody(configuration: Configuration) -> Body }
public struct PlainButtonStyle: ButtonStyle { public func makeBody(configuration c: Configuration) -> some View { c.label.opacity(c.isPressed ? 0.7 : 1) } }
struct InkButton: ButtonStyle { @Environment(\.tint) var tint; @Environment(\.isEnabled) var on; func makeBody(configuration c: Configuration) -> some View { c.label.foregroundStyle(c.role?.k == 1 ? Color.red : tint).opacity(on ? c.isPressed ? 0.5 : 1 : 0.4) } }
extension ButtonStyle where Self == PlainButtonStyle { public static var plain: PlainButtonStyle { PlainButtonStyle() }; public static var borderless: PlainButtonStyle { PlainButtonStyle() } }
struct Pressable: Prim { let label: AnyView, role: ButtonRole?, go: () -> Void
    func nodes(_ x: Ctx) -> [Node] { let c = x.down(54), k = Ctx.mix(c.path, 1), low = k & 0xF_FFFF_FFFF_FFFF, s: any ButtonStyle = c.env.button ?? InkButton(); Links.join(s, c)
        let l = AnyView(label.told { $0.button = nil }), n = AnyView(s.makeBody(configuration: ButtonStyleConfiguration(label: .init(v: l), isPressed: UI.pressed == low, role: role))).nodes(c).one(c.path), on = c.env.isEnabled, go = go
        return [DoNode(n, 1) { r, o, i in UI.taps[low] = on ? go : nil; i.set(r, o.box(k, r, "", kind: on ? "b" : "o")) }] } }
public struct Button<L: View>: Prim { let l: L, r: ButtonRole?, go: () -> Void; public init(role: ButtonRole? = nil, action: @escaping () -> Void, @ViewBuilder label: () -> L) { l = label(); r = role; go = action }; public init(action: @escaping () -> Void, @ViewBuilder label: () -> L) { l = label(); r = nil; go = action }
    public func nodes(_ c: Ctx) -> [Node] { Pressable(label: AnyView(l), role: r, go: go).nodes(c) } }
extension Button where L == Text { public init(_ s: String, role: ButtonRole? = nil, action: @escaping () -> Void) { l = Text(s); r = role; go = action } }
extension Button where L == Label<Text, Image> { public init(_ s: String, systemImage: String, role: ButtonRole? = nil, action: @escaping () -> Void) { l = Label(s, systemImage: systemImage); r = role; go = action } }
extension Button: Choosable { func choices() -> [UI.Choice] { [UI.Choice(title: words(l), icon: nil, go: go, role: r)] } }
/// What a button in a small menu says.
@MainActor func words(_ v: Any) -> String { if let t = v as? Text { return t.s }; for k in Mirror(reflecting: v).children { let s = words(k.value); if !s.isEmpty { return s } }; return "" }
@MainActor protocol Choosable { func choices() -> [UI.Choice] }
@MainActor func choosing(_ v: Any) -> [UI.Choice] { if let c = v as? Choosable { return c.choices() }; if let t = v as? AnyView { return choosing(t.v) }; if v is Text { return [] }; return Mirror(reflecting: v).children.flatMap { choosing($0.value) } }

struct Typed: Prim { let hint: String, ink: String, get: () -> String, set: (String) -> Void
    func nodes(_ x: Ctx) -> [Node] { let c = x.down(55), n = TextNode(c.path, "Wg", c.env.font, c.env.weight, c.env.ink, c.env), k = Ctx.mix(c.path, 2), low = k & 0xF_FFFF_FFFF_FFFF, f = c.env.focus, go = c.env.submit, h = hint, set = set, now = get(), font = c.env.font, col = c.env.ink.flat?.css ?? "#fff", ink = ink
        let b = FlexNode(FrameNode(n, nil, nil, .leading), (0, .infinity), (nil, nil), .leading)
        return [DoNode(b, 2) { r, o, _ in UI.texts[low] = set; UI.focus[low] = f?.set; UI.submits[low] = go; o.more += "\u{3}hint=\(h)\u{3}ink=\(ink)" + (f.map { "\u{3}focus=\($0.get() ? 1 : 0)" } ?? ""); o.box(k, r, "font:\(font.css(1, nil));color:\(col);", kind: "e", text: now) }] } }
public struct TextField: Prim { let h: String, p: Text?, b: Binding<String>; public init(_ s: String, text: Binding<String>) { h = s; p = nil; b = text }; public init(_ s: String, text: Binding<String>, prompt: Text?) { h = s; p = prompt; b = text }
    public func nodes(_ c: Ctx) -> [Node] { let b = b; return Typed(hint: p?.s ?? h, ink: p?.c?.css ?? "rgba(255,255,255,.5)", get: { b.wrappedValue }, set: { b.wrappedValue = $0 }).nodes(c) } }
public struct Toggle<L: View>: View { let l: L, on: Binding<Bool>; public init(isOn: Binding<Bool>, @ViewBuilder label: () -> L) { on = isOn; l = label() }; @Environment(\.tint) var tint
    public var body: some View { Button { on.wrappedValue.toggle() } label: { HStack { l; Spacer(); ZStack(alignment: on.wrappedValue ? .trailing : .leading) { Capsule().fill(on.wrappedValue ? tint : Color(white: 1, opacity: 0.2)); Circle().fill(Color.white).frame(width: 27, height: 27).padding(2) }.frame(width: 51, height: 31) } }.buttonStyle(.plain) } }
extension Toggle where L == Text { public init(_ s: String, isOn: Binding<Bool>) { on = isOn; l = Text(s) } }
public struct Slider: Prim { let get: () -> Double, set: (Double) -> Void, lo: Double, hi: Double, step: Double
    public init<V: BinaryFloatingPoint>(value: Binding<V>, in r: ClosedRange<V>, step: V) { get = { Double(value.wrappedValue) }; set = { value.wrappedValue = V($0) }; lo = Double(r.lowerBound); hi = Double(r.upperBound); self.step = Double(step) }
    public init<V: BinaryFloatingPoint>(value: Binding<V>, in r: ClosedRange<V>) { get = { Double(value.wrappedValue) }; set = { value.wrappedValue = V($0) }; lo = Double(r.lowerBound); hi = Double(r.upperBound); step = 0 }
    public func nodes(_ x: Ctx) -> [Node] { let c = x.down(56), t = c.env.tint.css, k = Ctx.mix(c.path, 3); let n = FlexNode(FrameNode(PaintNode(c.path, ""), nil, 44, .center), (0, .infinity), (nil, nil), .center), m = self; return [DoNode(n, 3) { r, o, _ in UI.slides[k & 0xF_FFFF_FFFF_FFFF] = m.set; o.more += "\u{3}lo=\(m.lo)\u{3}hi=\(m.hi)\u{3}step=\(m.step)"; o.box(k, r, "--tint:\(t);", kind: "a", text: String(m.get())) }] } }
public struct ProgressView: Prim { public init() {}; public func nodes(_ c: Ctx) -> [Node] { [FrameNode(DoNode(PaintNode(c.path, ""), 4) { r, o, n in o.box(n.key, r, "", kind: "w") }, 40, 40, .center)] } }
public struct ShareLink<L: View>: Prim { let u: URL, l: L; public init(item: URL, @ViewBuilder label: () -> L) { u = item; l = label() }; public func nodes(_ c: Ctx) -> [Node] { let u = u; return Pressable(label: AnyView(l), role: nil) { said(u.path) { js_tell(2, $0, $1, 0, 0) } }.nodes(c) } }

public struct DragGesture { public struct Value { public let startLocation: CGPoint, location: CGPoint; public var translation: CGSize { CGSize(width: location.x - startLocation.x, height: location.y - startLocation.y) } }; let least: CGFloat; var change: ((Value) -> Void)?, end: ((Value) -> Void)?
    public init(minimumDistance: CGFloat = 10) { least = minimumDistance }; public func onChanged(_ f: @escaping (Value) -> Void) -> DragGesture { var g = self; g.change = f; return g }; public func onEnded(_ f: @escaping (Value) -> Void) -> DragGesture { var g = self; g.end = f; return g } }
