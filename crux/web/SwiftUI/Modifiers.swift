import Foundation
import Bridge

public struct Animation: Hashable { let css: String, long: Double; public static let `default` = Animation(css: ".35s cubic-bezier(.3,.8,.3,1)", long: 0.35), linear = Animation(css: ".3s linear", long: 0.3), snappy = snappy(), smooth = Animation(css: ".45s cubic-bezier(.3,.7,.2,1)", long: 0.45), bouncy = Animation(css: ".45s cubic-bezier(.3,1.5,.5,1)", long: 0.45), easeOut = easeOut(duration: 0.3), easeIn = easeInOut(duration: 0.3), easeInOut = easeInOut(duration: 0.3), spring = snappy()
    public static func easeInOut(duration d: Double) -> Animation { Animation(css: "\(d)s ease-in-out", long: d) }; public static func easeOut(duration d: Double) -> Animation { Animation(css: "\(d)s ease-out", long: d) }; public static func easeIn(duration d: Double) -> Animation { Animation(css: "\(d)s ease-in", long: d) }; public static func linear(duration d: Double) -> Animation { Animation(css: "\(d)s linear", long: d) }
    public static func snappy(duration d: Double = 0.35, extraBounce: Double = 0) -> Animation { Animation(css: "\(d)s cubic-bezier(.2,.9,.25,1.04)", long: d) }; public static func spring(response r: Double = 0.4, dampingFraction k: Double = 0.8) -> Animation { Animation(css: "\(r)s cubic-bezier(.2,\(k < 0.7 ? 1.6 : 1.1),.35,1)", long: r) }; public static func spring(duration d: Double = 0.4, bounce: Double = 0) -> Animation { Animation(css: "\(d)s cubic-bezier(.2,\(1 + bounce),.35,1)", long: d) }
    public func delay(_ d: Double) -> Animation { self }; public func repeatForever(autoreverses: Bool = true) -> Animation { self } }
public struct AnyTransition { let k: String; public static let opacity = AnyTransition(k: "fade"), identity = AnyTransition(k: ""), scale = AnyTransition(k: "grow"), slide = AnyTransition(k: "from-leading"); public static func move(edge e: Edge) -> AnyTransition { AnyTransition(k: "from-\(["top", "leading", "bottom", "trailing"][Int(e.rawValue)])") }; public static func scale(scale: Double, anchor: UnitPoint = .center) -> AnyTransition { AnyTransition(k: "grow") }; public func combined(with o: AnyTransition) -> AnyTransition { AnyTransition(k: k + " " + o.k) }; public static func asymmetric(insertion: AnyTransition, removal: AnyTransition) -> AnyTransition { insertion } }
public enum ContentTransition { case identity, opacity, numeric; public static func numericText(value: Double = 0) -> ContentTransition { .numeric } }
public enum ContentMode { case fit, fill }
public struct AccessibilityTraits: OptionSet { public let rawValue: Int; public init(rawValue: Int) { self.rawValue = rawValue }; public static let isSelected = AccessibilityTraits(rawValue: 1), isHeader = AccessibilityTraits(rawValue: 2), isButton = AccessibilityTraits(rawValue: 4), updatesFrequently = AccessibilityTraits(rawValue: 8), isModal = AccessibilityTraits(rawValue: 16), isImage = AccessibilityTraits(rawValue: 32) }
public enum AccessibilityChildBehavior { case ignore, combine, contain }
public enum BlendMode: String { case normal, multiply, screen, overlay, plusLighter = "plus-lighter", softLight = "soft-light" }
public enum Visibility { case automatic, visible, hidden }
public enum SubmitLabel { case go, done, search, send, next, join, route, `return`, `continue` }
public struct Material: ShapeStyle { public var css: String { "rgba(24,33,66,.82)" }; public var flat: Color? { Color(red: 0.09, green: 0.13, blue: 0.26, opacity: 0.82) } }
extension ShapeStyle where Self == Material { public static var ultraThinMaterial: Material { Material() }; public static var thinMaterial: Material { Material() }; public static var regularMaterial: Material { Material() } }
/// A shine that slides across: only the plain meaning is kept.
extension View {
    // sizes
    public func frame(width: CGFloat? = nil, height: CGFloat? = nil, alignment: Alignment = .center) -> some View { around { n, _ in FrameNode(n, width, height, alignment) } }
    public func frame(minWidth: CGFloat? = nil, idealWidth: CGFloat? = nil, maxWidth: CGFloat? = nil, minHeight: CGFloat? = nil, idealHeight: CGFloat? = nil, maxHeight: CGFloat? = nil, alignment: Alignment = .center) -> some View { around { n, _ in FlexNode(n, (minWidth, maxWidth), (minHeight, maxHeight), alignment) } }
    public func padding(_ v: CGFloat) -> some View { around { n, _ in PadNode(n, EdgeInsets(top: v, leading: v, bottom: v, trailing: v)) } }
    public func padding(_ e: Edge.Set = .all, _ v: CGFloat? = nil) -> some View { let v = v ?? 16; return around { n, _ in PadNode(n, EdgeInsets(top: e.contains(.top) ? v : 0, leading: e.contains(.leading) ? v : 0, bottom: e.contains(.bottom) ? v : 0, trailing: e.contains(.trailing) ? v : 0)) } }
    public func padding(_ e: EdgeInsets) -> some View { around { n, _ in PadNode(n, e) } }
    public func fixedSize(horizontal: Bool = true, vertical: Bool = true) -> some View { around { n, _ in FixedNode(n, horizontal, vertical) } }
    public func aspectRatio(_ k: CGFloat? = nil, contentMode m: ContentMode) -> some View { around { n, _ in AspectNode(n, k, fill: m == .fill) } }
    public func scaledToFit() -> some View { aspectRatio(nil, contentMode: .fit) }
    public func scaledToFill() -> some View { aspectRatio(nil, contentMode: .fill) }
    public func layoutPriority(_ p: Double) -> some View { around { n, _ in n.priority = p; return n } }
    // round about
    public func background<V: View>(alignment: Alignment = .center, @ViewBuilder _ v: () -> V) -> some View { let v = v(); return around { n, c in BackNode(n, v.nodes(c.down(61)), alignment, front: false) } }
    @_disfavoredOverload public func background<V: View>(_ v: V, alignment: Alignment = .center) -> some View { background(content2: v) }
    public func background<S: ShapeStyle>(_ s: S, ignoresSafeAreaEdges: Edge.Set = .all) -> some View { around { n, c in BackNode(n, [PaintNode(c.down(62).path, s.css)], .center, front: false) } }
    public func background<S: ShapeStyle, P: Shape>(_ s: S, in p: P) -> some View { background { ShapeView(s: p, fill: AnyShapeStyle(s)) } }
    public func overlay<V: View>(alignment: Alignment = .center, @ViewBuilder _ v: () -> V) -> some View { let v = v(); return around { n, c in BackNode(n, v.nodes(c.down(63)), alignment, front: true) } }
    public func overlay<V: View>(_ v: V, alignment: Alignment = .center) -> some View { overlay(alignment: alignment) { v } }
    // looks
    public func opacity(_ v: Double) -> some View { around { n, _ in FxNode(n, 71) { _ in "opacity:\(Out0.n(v));" } } }
    public func saturation(_ v: Double) -> some View { around { n, _ in v == 1 ? n : FxNode(n, 72) { _ in "filter:saturate(\(Out0.n(v)));" } } }
    public func brightness(_ v: Double) -> some View { around { n, _ in v == 0 ? n : FxNode(n, 73) { _ in "filter:brightness(\(Out0.n(1 + v)));" } } }
    public func grayscale(_ v: Double) -> some View { around { n, _ in FxNode(n, 73) { _ in "filter:grayscale(\(Out0.n(v)));" } } }
    public func shadow(color: Color = Color(white: 0, opacity: 0.33), radius: CGFloat, x: CGFloat = 0, y: CGFloat = 0) -> some View { around { n, _ in FxNode(n, 74) { _ in "filter:drop-shadow(\(Out0.n(x))px \(Out0.n(y))px \(Out0.n(radius * 0.8))px \(color.css));" } } }
    public func blendMode(_ m: BlendMode) -> some View { around { n, _ in FxNode(n, 75) { _ in "mix-blend-mode:\(m.rawValue);" } } }
    public func offset(x: CGFloat = 0, y: CGFloat = 0) -> some View { around { n, _ in FxNode(n, 76) { _ in "transform:translate(\(Out0.n(x))px,\(Out0.n(y))px);" } } }
    public func offset(_ s: CGSize) -> some View { offset(x: s.width, y: s.height) }
    public func scaleEffect(_ v: CGFloat, anchor: UnitPoint = .center) -> some View { around { n, _ in FxNode(n, 77) { _ in "transform:scale(\(Out0.n(v)));transform-origin:\(Out0.n(anchor.x * 100))% \(Out0.n(anchor.y * 100))%;" } } }
    public func rotationEffect(_ a: Angle, anchor: UnitPoint = .center) -> some View { around { n, _ in FxNode(n, 78) { _ in "transform:rotate(\(Out0.n(a.radians * 180 / .pi))deg);" } } }
    public func clipShape<S: Shape>(_ s: S, style: FillStyle = FillStyle()) -> some View { around { n, _ in FxNode(n, 79, spill: false) { cut(s, $0) } } }
    public func clipped(antialiased: Bool = false) -> some View { around { n, _ in FxNode(n, 80, spill: false) { _ in "overflow:hidden;" } } }
    public func cornerRadius(_ r: CGFloat) -> some View { clipShape(.rect(cornerRadius: r)) }
    public func mask<V: View>(@ViewBuilder _ v: () -> V) -> some View { let v = v(); return around { n, c in let css = (v.nodes(c.down(64)).first as? PaintNode)?.css; return css == nil ? n : FxNode(n, 81) { _ in "-webkit-mask-image:\(css!);mask-image:\(css!);" } } }
    // words
    public func font(_ f: Font?) -> some View { told { if let f { $0.font = f; $0.weight = nil } } }
    public func fontWeight(_ w: Font.Weight?) -> some View { told { $0.weight = w } }
    public func bold(_ on: Bool = true) -> some View { told { if on { $0.weight = .bold } } }
    public func monospacedDigit() -> some View { told { $0.digits = true } }
    public func lineLimit(_ n: Int?) -> some View { told { $0.lines = n } }
    public func lineLimit(_ n: Int, reservesSpace: Bool) -> some View { told { $0.lines = n; if reservesSpace { $0.reserve = n } } }
    public func minimumScaleFactor(_ k: CGFloat) -> some View { told { $0.least = k } }
    public func multilineTextAlignment(_ a: TextAlignment) -> some View { told { $0.align = a } }
    public func foregroundStyle<S: ShapeStyle>(_ s: S) -> some View { let a = AnyShapeStyle(s); return told { $0.ink = a } }
    public func foregroundStyle<S: ShapeStyle, T: ShapeStyle>(_ s: S, _ t: T) -> some View { foregroundStyle(s) }
    public func foregroundColor(_ c: Color?) -> some View { told { if let c { $0.ink = AnyShapeStyle(c) } } }
    public func tint(_ c: Color?) -> some View { told { if let c { $0.tint = c } } }
    public func imageScale(_ s: Image.Scale) -> some View { told { $0.large = s == .large } }
    public func symbolRenderingMode(_ m: Int?) -> some View { self }
    // pressing
    public func disabled(_ d: Bool) -> some View { told { if d { $0.isEnabled = false } } }
    public func buttonStyle<S: ButtonStyle>(_ s: S) -> some View { told { $0.button = s } }
    public func allowsHitTesting(_ on: Bool) -> some View { around { n, _ in on ? n : FxNode(n, 82) { _ in "pointer-events:none;" } } }
    public func contentShape<S: Shape>(_ s: S) -> some View { self }
    public func onTapGesture(count: Int = 1, _ f: @escaping () -> Void) -> some View { around { n, c in let k = Ctx.mix(c.down(83).path, n.key); return DoNode(n, 83) { r, o, i in UI.taps[k & 0xF_FFFF_FFFF_FFFF] = f; i.set(r, o.box(k, r, "", kind: "p")) } } }
    public func gesture(_ g: DragGesture) -> some View { around { n, c in let k = Ctx.mix(c.down(84).path, n.key); return DoNode(n, 84) { r, o, i in UI.drags[k & 0xF_FFFF_FFFF_FFFF] = g; i.set(r, o.box(k, r, "touch-action:none;", kind: "h")) } } }
    public func contextMenu<M: View>(@ViewBuilder menuItems: () -> M) -> some View { let l = choosing(menuItems()); return around { n, c in if l.isEmpty { return n }; let k = Ctx.mix(c.down(85).path, n.key); return DoNode(n, 85) { r, o, i in UI.holds[k & 0xF_FFFF_FFFF_FFFF] = l; o.more += "\u{3}menu=" + l.map(\.title).joined(separator: "|"); i.set(r, o.box(k, r, "", kind: "d")) } } }
    public func focused(_ b: FocusState<Bool>.Binding) -> some View { told { $0.focus = (b.get, b.set) } }
    public func submitLabel(_ l: SubmitLabel) -> some View { self }
    public func onSubmit(_ f: @escaping () -> Void) -> some View { told { $0.submit = f } }
    public func autocorrectionDisabled(_ d: Bool = true) -> some View { self }
    // when things happen
    private func alive(_ salt: UInt64, _ f: @escaping (UInt64, inout UI.Life, Bool) -> Void) -> some View { Watched(v: AnyView(self), salt: salt, f: f) }
    public func onAppear(_ f: @escaping () -> Void) -> some View { alive(91) { _, _, new in if new { UI.later.append(f) } } }
    public func onDisappear(_ f: @escaping () -> Void) -> some View { alive(92) { _, l, _ in l.gone = [f] } }
    public func onChange<V: Equatable>(of v: V, initial: Bool = false, _ f: @escaping (V, V) -> Void) -> some View { alive(93) { _, l, new in if new { if initial { UI.later.append { f(v, v) } } } else if let w = l.was as? V, w != v { UI.later.append { f(w, v) } }; l.was = v } }
    public func onChange<V: Equatable>(of v: V, initial: Bool = false, _ f: @escaping () -> Void) -> some View { onChange(of: v, initial: initial) { _, _ in f() } }
    public func task(_ f: @escaping @MainActor () async -> Void) -> some View { alive(94) { _, l, new in if new { l.task = Task { @MainActor in await f(); UI.stale = true } } } }
    public func task<I: Equatable>(id: I, _ f: @escaping @MainActor () async -> Void) -> some View { alive(95) { _, l, new in if new || (l.was as? I) != id { l.task?.cancel(); l.was = id; l.task = Task { @MainActor in await f(); UI.stale = true } } } }
    // moving
    public func animation<V: Equatable>(_ a: Animation?, value v: V) -> some View { around { n, c in let b = UI.keep(Ctx.mix(c.down(96).path, n.key)) { (v, 0.0) }, w = b.v as? (V, Double); var until = w?.1 ?? 0; let now = CACurrentMediaTime(); if let w, w.0 != v, let a { until = now + a.long; b.v = (v, until) }; guard let a, now < until else { return n }; return DoNode(n, 96) { r, o, i in let was = o.smooth; o.smooth = a.css; i.set(r, o); o.smooth = was } } }
    public func animation(_ a: Animation?) -> some View { self }
    public func transition(_ t: AnyTransition) -> some View { around { n, _ in t.k.isEmpty ? n : DoNode(n, 97) { r, o, i in o.more += "\u{3}in=\(t.k)"; i.set(r, o.box(Ctx.mix(n.key, 97), r)) } } }
    public func contentTransition(_ t: ContentTransition) -> some View { self }
    public func id<I: Hashable>(_ i: I) -> some View { Named(v: AnyView(self), i: AnyHashable(i)) }
    // for people who can't see the screen, and for tests
    private func noted(_ salt: UInt64, _ s: String) -> some View { around { n, _ in MoreNode(n, salt, "\u{3}" + s) } }
    public func accessibilityIdentifier(_ s: String) -> some View { noted(101, "id=\(s)") }
    public func accessibilityLabel(_ s: String) -> some View { noted(102, "say=\(s)") }
    public func accessibilityLabel(_ t: Text) -> some View { noted(102, "say=\(t.s)") }
    public func accessibilityHint(_ s: String) -> some View { self }
    public func accessibilityValue(_ s: String) -> some View { noted(103, "val=\(s)") }
    public func accessibilityHidden(_ h: Bool) -> some View { self }
    public func accessibilityElement(children: AccessibilityChildBehavior = .ignore) -> some View { self }
    public func accessibilityAddTraits(_ t: AccessibilityTraits) -> some View { t.contains(.isSelected) ? AnyView(noted(104, "on=1")) : AnyView(self) }
    // things the page does its own way
    public func ignoresSafeArea(edges: Edge.Set = .all) -> some View { self }
    public func preferredColorScheme(_ s: ColorScheme?) -> some View { self }
    public func toolbar(_ v: Visibility, for: ToolbarPlacement...) -> some View { self }
    public func scrollIndicators(_ v: Visibility) -> some View { Barred(v: AnyView(self), bars: v != .hidden) }
    public func scrollBounceBehavior(_ b: BounceBehavior, axes: Axis.Set = .vertical) -> some View { self }
    public func scrollDismissesKeyboard(_ m: KeyboardMode) -> some View { self }
    public func scrollContentBackground(_ v: Visibility) -> some View { self }
    public func contentMargins(_ e: Edge.Set, _ v: CGFloat, for: MarginPlacement) -> some View { self }
    public func controlSize(_ s: ControlSize) -> some View { self }
    public func presentationDetents(_ d: Set<PresentationDetent>, selection: Binding<PresentationDetent>? = nil) -> some View { self }
    public func presentationBackgroundInteraction(_ i: BackgroundInteraction) -> some View { self }
    public func presentationDragIndicator(_ v: Visibility) -> some View { self }
    public func presentationContentInteraction(_ i: ContentInteraction) -> some View { self }
    public func presentationCornerRadius(_ r: CGFloat?) -> some View { self }
    public func presentationBackground<V: View>(@ViewBuilder _ v: () -> V) -> some View { frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top).background(content2: v()) }
    func background<V: View>(content2 v: V) -> some View { around { n, c in BackNode(n, v.nodes(c.down(61)), .center, front: false) } }
}
public struct FillStyle { nonisolated public init() {} }
public enum ToolbarPlacement { case navigationBar, tabBar }; public enum BounceBehavior { case basedOnSize, always, automatic }; public enum KeyboardMode { case immediately, interactively, never }; public enum MarginPlacement { case scrollContent, automatic }; public enum ControlSize { case mini, small, regular, large }
public enum ContentInteraction { case scrolls, resizes, automatic }; public struct BackgroundInteraction { public static func enabled(upThrough: PresentationDetent) -> BackgroundInteraction { BackgroundInteraction() }; public static let enabled = BackgroundInteraction() }
public struct PresentationDetent: Hashable { let k: Double; public static let large = PresentationDetent(k: 1), medium = PresentationDetent(k: 0.5); public static func fraction(_ v: CGFloat) -> PresentationDetent { PresentationDetent(k: Double(v)) }; public static func height(_ v: CGFloat) -> PresentationDetent { PresentationDetent(k: Double(v)) } }
struct Barred: Prim { let v: AnyView, bars: Bool; func nodes(_ c: Ctx) -> [Node] { v.nodes(c).map { n in if let s = n as? ScrollNode { return ScrollNode(s.inner!, down: s.down, bars: bars && s.down) }; return n } } }
struct Named: Prim { let v: AnyView, i: AnyHashable; func nodes(_ c: Ctx) -> [Node] { let d = c.down(UInt64(bitPattern: Int64(i.hashValue))); return v.nodes(d).map { n in let i = i; return DoNode(n, 98) { r, o, q in let k = Ctx.mix(n.key, 98); UI.ids[i] = k & 0xF_FFFF_FFFF_FFFF; q.set(r, o.box(k, r)) } } } }
struct Watched: Prim { let v: AnyView, salt: UInt64, f: (UInt64, inout UI.Life, Bool) -> Void
    func nodes(_ c: Ctx) -> [Node] { let k = c.down(salt).path; var l = UI.live[k] ?? UI.Life(); let new = l.seen == 0; f(k, &l, new); l.seen = UI.turn; UI.live[k] = l; return v.nodes(c.down(salt)) } }

// ---------------------------------------------------------------- pages, sheets and questions
final class NavBox { var path: [AnyHashable] = [], to: [ObjectIdentifier: (Any) -> AnyView] = [:] }
public struct NavigationStack<C: View>: Prim { let c: C; public init(@ViewBuilder root: () -> C) { c = root() }
    public func nodes(_ x: Ctx) -> [Node] { let d = x.down(111), b = UI.keep(d.path) { NavBox() }.v as! NavBox, first = c.nodes(d.with { $0.nav = b; $0.button = nil }); guard let last = b.path.last, let f = b.to[ObjectIdentifier(type(of: last.base))] else { return first }
        let depth = b.path.count, e = d.down(UInt64(200 + depth)).with { $0.nav = b; $0.dismiss = DismissAction { if b.path.count == depth { b.path.removeLast() }; UI.stale = true } }; return [DoNode(f(last.base).nodes(e).one(e.path), 112) { r, o, i in o.more += "\u{3}in=page"; i.set(r, o.box(e.path, r)) }] } }
public struct NavigationLink<L: View, V: Hashable>: Prim { let v: V, l: L; public init(value: V, @ViewBuilder label: () -> L) { v = value; l = label() }
    public func nodes(_ c: Ctx) -> [Node] { let b = c.env.nav, v = v, list = c.env.list; let look = list && c.env.button == nil ? AnyView(HStack { l.foregroundStyle(Color.white); Spacer(); Image(systemName: "chevron.right").font(.footnote.bold()).foregroundStyle(Color.secondary) }) : AnyView(l); return Pressable(label: look, role: nil) { b?.path.append(AnyHashable(v)); UI.stale = true }.nodes(c) } }
extension View { public func navigationDestination<V: Hashable, D: View>(for t: V.Type, @ViewBuilder destination f: @escaping (V) -> D) -> some View { around { n, c in c.env.nav?.to[ObjectIdentifier(t)] = { AnyView(f($0 as! V)) }; return n } }

    /// On a narrow page, a sheet that comes up from the bottom; on a wide one, a panel down the right-hand side, so the gym's always in view.
    public func sheet<V: View>(isPresented b: Binding<Bool>, onDismiss: (() -> Void)? = nil, @ViewBuilder content: @escaping () -> V) -> some View { around { n, c in guard b.wrappedValue else { return n }; let d = c.down(121).with { $0.dismiss = DismissAction { b.wrappedValue = false }; $0.button = nil }, l = content().nodes(d).one(d.path)
        UI.covers.append(UI.Cover(key: d.path) { o, r in
            if UI.wide { let w: CGFloat = min(500, max(430, r.width * 0.42)), q = CGRect(x: r.maxX - w - 14, y: r.minY + 14, width: w, height: r.height - 28); o.more = "\u{3}in=from-trailing"; let s = o.box(d.path, q, "border-radius:26px;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.12);pointer-events:auto;"); l.set(q, s) }
            else { let h = UI.tall ? r.height - 44 : min(r.height * 0.58, 560), q = CGRect(x: r.minX, y: r.maxY - h, width: r.width, height: h); o.more = "\u{3}in=from-bottom\u{3}sheet=1"; let s = o.box(d.path, q, "border-radius:28px 28px 0 0;overflow:hidden;box-shadow:0 -8px 40px rgba(0,0,0,.4);pointer-events:auto;transition:top .35s cubic-bezier(.2,.9,.3,1),height .35s cubic-bezier(.2,.9,.3,1);"); l.set(q, s); s.more = "\u{3}grab=1"; s.box(Ctx.mix(d.path, 5), CGRect(x: q.midX - 60, y: q.minY, width: 120, height: 20), "", kind: "d"); s.box(Ctx.mix(d.path, 6), CGRect(x: q.midX - 18, y: q.minY + 6, width: 36, height: 5), "background:rgba(255,255,255,.45);border-radius:9px;pointer-events:none;") }
        }); return n } }
    private func ask<A: View, M: View>(_ t: String, _ b: Binding<Bool>, _ a: A, _ m: M) -> some View { around { n, c in guard b.wrappedValue else { return n }; let d = c.down(122).with { $0.button = Asked(done: { b.wrappedValue = false }); $0.font = .headline; $0.ink = AnyShapeStyle(Color.white); $0.lines = nil; $0.isEnabled = true }
        let none = Pressable(label: AnyView(Text("Cancel")), role: .cancel) {}, l = choosing(a), own = l.contains { $0.role?.k == 2 }
        let v = VStack(spacing: 12) { Text(t).font(.title3.bold()).multilineTextAlignment(.center); m.font(.subheadline).foregroundStyle(Color.secondary).multilineTextAlignment(.center); VStack(spacing: 8) { a; if !own { none } }.padding(.top, 6) }.padding(20).frame(width: 320).background { RoundedRectangle(cornerRadius: 26).fill(Color(red: 0.17, green: 0.22, blue: 0.42)); RoundedRectangle(cornerRadius: 26).strokeBorder(Color.white.opacity(0.16), lineWidth: 1) }.nodes(d).one(d.path)
        UI.covers.append(UI.Cover(key: d.path) { o, r in o.more = "\u{3}in=fade"; let s = o.box(d.path, r, "background:rgba(6,10,26,.62);pointer-events:auto;"); s.more = "\u{3}in=grow"; let z = v.size(Offer(r.size)); let q = CGRect(x: r.midX - z.width / 2, y: r.midY - z.height / 2, width: z.width, height: z.height); v.set(q, s.box(Ctx.mix(d.path, 7), q)) }); return n } }
    public func confirmationDialog<A: View, M: View>(_ t: String, isPresented b: Binding<Bool>, titleVisibility: Visibility = .automatic, @ViewBuilder actions: () -> A, @ViewBuilder message: () -> M) -> some View { ask(t, b, actions(), message()) }
    public func confirmationDialog<A: View>(_ t: String, isPresented b: Binding<Bool>, titleVisibility: Visibility = .automatic, @ViewBuilder actions: () -> A) -> some View { ask(t, b, actions(), EmptyView()) }
    public func alert<A: View>(_ t: String, isPresented b: Binding<Bool>, @ViewBuilder actions: () -> A) -> some View { ask(t, b, actions(), EmptyView()) }
    public func alert<A: View, M: View>(_ t: String, isPresented b: Binding<Bool>, @ViewBuilder actions: () -> A, @ViewBuilder message: () -> M) -> some View { ask(t, b, actions(), message()) }
    public func fileImporter(isPresented b: Binding<Bool>, allowedContentTypes: [UTType], onCompletion f: @escaping (Result<URL, Error>) -> Void) -> some View { onChange(of: b.wrappedValue) { _, on in if on { b.wrappedValue = false; UI.opened = { f(.success($0)) }; said("") { js_tell(3, $0, $1, 0, 0) } } } }
}
public struct UTType { public static let data = UTType(), json = UTType() }
/// Answers to a question: press one and the question goes away.
struct Asked: ButtonStyle { let done: () -> Void; func makeBody(configuration c: Configuration) -> some View { c.label.font(.headline).foregroundStyle(Color.white).frame(maxWidth: .infinity, minHeight: 48).background { RoundedRectangle(cornerRadius: 15).fill(c.role?.k == 1 ? Color(red: 0.69, green: 0.2, blue: 0.31) : c.role?.k == 2 ? Color.white.opacity(0.14) : Color(red: 0.18, green: 0.52, blue: 0.94)) }.opacity(c.isPressed ? 0.7 : 1).around { n, _ in let done = done; return DoNode(n, 123) { r, o, i in o.more += ""; i.set(r, o); UI.later.append { let k = o.el.key; if let was = UI.taps[k] { UI.taps[k] = { was(); done() } } } } } } }

public struct Section<H: View, C: View, F: View>: Prim { let h: H, c: C, f: F; public init(@ViewBuilder content: () -> C, @ViewBuilder header: () -> H, @ViewBuilder footer: () -> F) { h = header(); c = content(); f = footer() }
    public func nodes(_ x: Ctx) -> [Node] { let d = x.down(131), rows = gathered(c, d, down: true), e = d.env; if rows.isEmpty { return [] }; let back = e.rowBack ?? AnyView(Color(white: 1, opacity: 0.08)); var l: [Node] = []
        let top = AnyView(h.font(.footnote.bold()).foregroundStyle(Color.secondary)).nodes(d.down(1)), foot = AnyView(f.font(.footnote).foregroundStyle(Color.secondary)).nodes(d.down(2))
        if !top.isEmpty { l.append(PadNode(FlexNode(top.one(d.down(3).path, .leading), (nil, .infinity), (nil, nil), .leading), EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))) }
        var r: [Node] = []; for (i, n) in rows.enumerated() { if i > 0 { r.append(PadNode(FrameNode(PaintNode(d.down(UInt64(300 + i)).path, "rgba(255,255,255,.12)"), nil, 1, .center), EdgeInsets(leading: 16))) }; r.append(FlexNode(PadNode(FlexNode(n, (nil, .infinity), (nil, nil), .leading), EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16)), (nil, .infinity), (e.defaultMinListRowHeight, nil), .leading)) }
        let s = StackNode(d.down(4).path, r, down: true, gap: 0, across: 0); l.append(FxNode(BackNode(s, back.nodes(d.down(5)), .center, front: false), 132) { _ in "border-radius:18px;overflow:hidden;" })
        if !foot.isEmpty { l.append(PadNode(FlexNode(foot.one(d.down(6).path, .leading), (nil, .infinity), (nil, nil), .leading), EdgeInsets(top: 7, leading: 16, bottom: 0, trailing: 16))) }
        return [StackNode(d.path, l, down: true, gap: 0, across: 0)] } }
extension Section where F == EmptyView { public init(@ViewBuilder content: () -> C, @ViewBuilder header: () -> H) { h = header(); c = content(); f = EmptyView() } }
extension Section where H == EmptyView { public init(@ViewBuilder content: () -> C, @ViewBuilder footer: () -> F) { h = EmptyView(); c = content(); f = footer() } }
extension Section where H == EmptyView, F == EmptyView { public init(@ViewBuilder content: () -> C) { h = EmptyView(); c = content(); f = EmptyView() } }
extension Section where H == Text, F == EmptyView { public init(_ s: String, @ViewBuilder content: () -> C) { h = Text(s); c = content(); f = EmptyView() } }
public struct List<C: View>: Prim { let c: C; public init(@ViewBuilder content: () -> C) { c = content() }
    public func nodes(_ x: Ctx) -> [Node] { let d = x.down(133), l = gathered(c, d.with { $0.list = true; $0.button = nil }, down: true), s = StackNode(d.path, l, down: true, gap: 22, across: 0); return [ScrollNode(PadNode(s, EdgeInsets(top: 8, leading: 16, bottom: 30, trailing: 16)), down: true, bars: true)] } }
public enum ListStyle { case insetGrouped, plain, sidebar }
extension View { public func listStyle(_ s: ListStyle) -> some View { self }; public func listRowBackground<V: View>(_ v: V?) -> some View { told { $0.rowBack = v.map { AnyView($0) } } }; public func listRowSeparatorTint(_ c: Color?) -> some View { self }; public func listRowInsets(_ e: EdgeInsets?) -> some View { self }; public func listRowSeparator(_ v: Visibility) -> some View { self } }

// ---------------------------------------------------------------- bar charts
public protocol Plottable {}
extension Int: Plottable {}; extension Double: Plottable {}; extension String: Plottable {}
public struct PlottableValue { let v: Any; public static func value<P: Plottable>(_ n: String, _ v: P) -> PlottableValue { PlottableValue(v: v) }; var n: Double { (v as? Double) ?? Double((v as? Int) ?? 0) } }
public struct MarkDimension { let w: CGFloat; public static func fixed(_ w: CGFloat) -> MarkDimension { MarkDimension(w: w) }; public static let automatic = MarkDimension(w: 14) }
public struct BarMark { let x: PlottableValue, y: PlottableValue; var w: CGFloat, c = Color.blue, r: CGFloat = 2; public init(x: PlottableValue, y: PlottableValue, width: MarkDimension = .automatic) { self.x = x; self.y = y; w = width.w }; public func foregroundStyle(_ c: Color) -> BarMark { var b = self; b.c = c; return b }; public func cornerRadius(_ r: CGFloat) -> BarMark { var b = self; b.r = r; return b } }
public struct AxisValue { let v: Double; public func `as`<T>(_ t: T.Type) -> T? { (v as? T) ?? (Int(v.rounded()) as? T) } }
@MainActor public protocol AxisMark { func label(_ v: Double) -> AnyView? ; var line: Color? { get } }
public struct AxisGridLine: AxisMark { var c = Color(white: 1, opacity: 0.15); public init() {}; public func foregroundStyle(_ c: Color) -> AxisGridLine { var a = self; a.c = c; return a }; public func label(_ v: Double) -> AnyView? { nil }; public var line: Color? { c } }
public struct AxisValueLabel: AxisMark { let v: AnyView?; var c: Color?; nonisolated public init() { v = nil }; public init<V: View>(@ViewBuilder content: () -> V) { v = AnyView(content()) }; public init(_ s: String) { v = AnyView(Text(s)) }; public func foregroundStyle(_ c: Color) -> AxisValueLabel { var a = self; a.c = c; return a }; public func label(_ n: Double) -> AnyView? { AnyView((v ?? AnyView(Text(String(Int(n))))).font(.caption2).foregroundStyle(c ?? .secondary)) }; public var line: Color? { nil } }
@resultBuilder public enum AxisBuilder { public static func buildExpression(_ a: any AxisMark) -> [any AxisMark] { [a] }; public static func buildBlock(_ a: [any AxisMark]...) -> [any AxisMark] { a.flatMap { $0 } }; public static func buildIf(_ a: [any AxisMark]?) -> [any AxisMark] { a ?? [] }; public static func buildEither(first a: [any AxisMark]) -> [any AxisMark] { a }; public static func buildEither(second a: [any AxisMark]) -> [any AxisMark] { a } }
public struct AxisMarkValues { let n: Int, l: [Double]?; public static var automatic: AxisMarkValues { AxisMarkValues(n: 4, l: nil) }; public static func automatic(desiredCount: Int) -> AxisMarkValues { AxisMarkValues(n: desiredCount, l: nil) }; public static func stride(by v: Double) -> AxisMarkValues { AxisMarkValues(n: Int(v), l: nil) } }
public struct AxisMarks { let n: AxisMarkValues, f: (AxisValue) -> [any AxisMark]; public init(values: AxisMarkValues = .automatic, @AxisBuilder content: @escaping (AxisValue) -> [any AxisMark]) { n = values; f = content }; public init(values: AxisMarkValues = .automatic) { n = values; f = { _ in [AxisValueLabel()] } } }
public struct Chart: View { let l: [BarMark]; var ax: AxisMarks?, ay: AxisMarks?; public init<D: RandomAccessCollection>(_ d: D, content: (D.Element) -> BarMark) { l = d.map(content) }; public init<D: RandomAccessCollection, I>(_ d: D, id: KeyPath<D.Element, I>, content: (D.Element) -> BarMark) { l = d.map(content) }
    public func chartYAxis(@OneAxis _ f: () -> AxisMarks) -> Chart { var c = self; c.ay = f(); return c }; public func chartXAxis(@OneAxis _ f: () -> AxisMarks) -> Chart { var c = self; c.ax = f(); return c }
    @resultBuilder public enum OneAxis { public static func buildBlock(_ a: AxisMarks) -> AxisMarks { a } }
    public var body: some View { let hi = max(1, l.map(\.y.n).max() ?? 1), lo = min(0, l.map(\.y.n).min() ?? 0), raw = (hi - lo) / Double(max(1, (ay?.n.n ?? 3))), p = pow(10, floor(log10(raw))), st = [1, 2, 5, 10].map { $0 * p }.first { $0 >= raw } ?? raw, top = (hi / st).rounded(.up) * st, bot = (lo / st).rounded(.down) * st, side: CGFloat = 52, foot: CGFloat = 18, ticks = Array(stride(from: bot, through: top + st * 0.01, by: st)), l = l, ax = ax, ay = ay
        GeometryReader { g in let w = g.size.width - side, h = g.size.height - foot, k = h / CGFloat(top - bot), step = w / CGFloat(max(1, l.count)), bar = min(l.first?.w ?? 12, step * 0.8)
            ZStack(alignment: .topLeading) {
                ForEach(ticks, id: \.self) { v in let y = h - CGFloat(v - bot) * k, m: [any AxisMark] = ay?.f(AxisValue(v: v)) ?? []; ZStack(alignment: .topLeading) { ForEach(0..<m.count, id: \.self) { i in if let c = m[i].line { Rectangle().fill(c).frame(width: w, height: 1).padding(.top, y) }; if let t = m[i].label(v) { t.frame(width: side - 6, height: 14, alignment: .trailing).padding(.leading, w + 2).padding(.top, max(0, y - 7)) } } } }
                ForEach(0..<l.count, id: \.self) { i in let b = l[i], v = CGFloat(abs(b.y.n)) * k, y = h - CGFloat(max(0, b.y.n) - bot) * k; RoundedRectangle(cornerRadius: b.r).fill(b.c).frame(width: bar, height: max(2, v)).padding(.leading, (CGFloat(i) + 0.5) * step - bar / 2).padding(.top, y); if l.count < 9 || i % 2 == 0 { (ax?.f(AxisValue(v: b.x.n)).compactMap { $0.label(b.x.n) }.first ?? AnyView(Text(String(Int(b.x.n))).font(.caption2).foregroundStyle(Color.secondary))).frame(width: 30, height: 14).padding(.leading, (CGFloat(i) + 0.5) * step - 15).padding(.top, h + 4) } } } } } }
extension View { public func chartLegend(_ v: Visibility) -> some View { self } }
extension NavigationLink where L == Text { public init(_ s: String, value: V) { v = value; l = Text(s) } }
