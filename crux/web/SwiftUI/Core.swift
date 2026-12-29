@_exported import UIKit
@_exported import Observation
import Foundation
import Bridge

// Just enough of SwiftUI for the iPhone game's own menus to run in a browser. Views make a tree of nodes, the nodes work out how big they are the way SwiftUI does
// (offer a size, get an answer, put it somewhere), and what's left is a flat list of boxes for the page to show (js/ui.ts).

@MainActor @preconcurrency public protocol View { associatedtype Body: View; @ViewBuilder var body: Body { get }; func nodes(_ c: Ctx) -> [Node] }
extension Never: View { public var body: Never { fatalError() }; public func nodes(_ c: Ctx) -> [Node] { [] } }
public protocol Prim: View where Body == Never {}
extension Prim { public var body: Never { fatalError() } }
extension View { public func nodes(_ c: Ctx) -> [Node] { let d = c.down(UInt64(UInt(bitPattern: ObjectIdentifier(Self.self).hashValue))); Links.join(self, d); return body.nodes(d) } }

/// Where a view is and what it's been told by the views around it.
public struct Ctx { public var env: EnvironmentValues, path: UInt64
    @inline(__always) public func down(_ k: UInt64) -> Ctx { Ctx(env: env, path: Ctx.mix(path, k)) }
    @inline(__always) static func mix(_ a: UInt64, _ b: UInt64) -> UInt64 { var h = (a ^ (b &+ 0x9E3779B97F4A7C15 &+ (a << 6) &+ (a >> 2))); h = (h ^ (h >> 30)) &* 0xBF58476D1CE4E5B9; h = (h ^ (h >> 27)) &* 0x94D049BB133111EB; return h ^ (h >> 31) }
    public func with(_ f: (inout EnvironmentValues) -> Void) -> Ctx { var c = self; f(&c.env); return c } }

// ---------------------------------------------------------------- what views remember
protocol Linked { func link(_ c: Ctx, _ i: Int) }
@MainActor enum Links {
    static var plain = Set<ObjectIdentifier>()
    static func join(_ v: Any, _ c: Ctx) { let t = ObjectIdentifier(type(of: v)); if plain.contains(t) { return }; var any = false, i = 0; for k in Mirror(reflecting: v).children { if let l = k.value as? Linked { l.link(c, i); any = true }; i += 1 }; if !any { plain.insert(t) } }
}
final class Box { var v: Any, seen = 0; init(_ v: Any) { self.v = v } }
final class Slot<V> { let first: V; var box: Box?; init(_ v: V) { first = v }; var v: V { get { box.map { $0.v as! V } ?? first } set { if let b = box { b.v = newValue } else { box = Box(newValue) }; UI.stale = true } } }
@propertyWrapper public struct State<V>: Linked { let s: Slot<V>; public init(wrappedValue: V) { s = Slot(wrappedValue) }; public init(initialValue: V) { s = Slot(initialValue) }
    public var wrappedValue: V { get { s.v } nonmutating set { s.v = newValue } }; public var projectedValue: Binding<V> { let s = s; return Binding(get: { s.v }, set: { s.v = $0 }) }
    func link(_ c: Ctx, _ i: Int) { s.box = UI.keep(Ctx.mix(c.path, UInt64(i) &+ 77)) { s.first } } }
extension State where V: ExpressibleByNilLiteral { public init() { self.init(wrappedValue: nil) } }
@propertyWrapper public struct FocusState<V: Hashable>: Linked { let s: Slot<V>; public init() where V == Bool { s = Slot(false) }; public var wrappedValue: V { get { s.v } nonmutating set { s.v = newValue } }
    public struct Binding { let get: () -> V, set: (V) -> Void }; public var projectedValue: Binding { let s = s; return Binding(get: { s.v }, set: { s.v = $0 }) }
    func link(_ c: Ctx, _ i: Int) { s.box = UI.keep(Ctx.mix(c.path, UInt64(i) &+ 77)) { s.first } } }
@propertyWrapper @dynamicMemberLookup public struct Binding<V> { let get: () -> V, set: (V) -> Void
    public init(get: @escaping () -> V, set: @escaping (V) -> Void) { self.get = get; self.set = set }
    public static func constant(_ v: V) -> Binding<V> { Binding(get: { v }, set: { _ in }) }
    public var wrappedValue: V { get { get() } nonmutating set { set(newValue); UI.stale = true } }; public var projectedValue: Binding<V> { self }
    public subscript<T>(dynamicMember k: WritableKeyPath<V, T>) -> Binding<T> { Binding<T>(get: { get()[keyPath: k] }, set: { var v = get(); v[keyPath: k] = $0; set(v) }) } }
@propertyWrapper @dynamicMemberLookup public struct Bindable<V: AnyObject> { public var wrappedValue: V; public init(wrappedValue: V) { self.wrappedValue = wrappedValue }; public init(_ v: V) { wrappedValue = v }; public var projectedValue: Bindable<V> { self }
    public subscript<T>(dynamicMember k: ReferenceWritableKeyPath<V, T>) -> Binding<T> { let o = wrappedValue; return Binding<T>(get: { o[keyPath: k] }, set: { o[keyPath: k] = $0 }) } }
final class EnvSlot { var env = EnvironmentValues() }
@propertyWrapper public struct Environment<V>: Linked { let s = EnvSlot(), read: (EnvironmentValues) -> V
    public init(_ k: KeyPath<EnvironmentValues, V>) { read = { $0[keyPath: k] } }
    public init(_ t: V.Type) where V: AnyObject { read = { $0.things[ObjectIdentifier(t)] as! V } }
    public var wrappedValue: V { read(s.env) }; func link(_ c: Ctx, _ i: Int) { s.env = c.env } }
public protocol EnvironmentKey { associatedtype Value; static var defaultValue: Value { get } }
public enum ScenePhase { case active, inactive, background }
public enum ColorScheme { case light, dark }
public struct EnvironmentValues { var keyed: [ObjectIdentifier: Any] = [:], things: [ObjectIdentifier: AnyObject] = [:]
    public init() {}
    public subscript<K: EnvironmentKey>(_ k: K.Type) -> K.Value { get { (keyed[ObjectIdentifier(k)] as? K.Value) ?? K.defaultValue } set { keyed[ObjectIdentifier(k)] = newValue } }
    public var isEnabled = true, scenePhase = ScenePhase.active, dismiss = DismissAction {}, defaultMinListRowHeight: CGFloat = 44, colorScheme = ColorScheme.dark
    var ink: AnyShapeStyle = AnyShapeStyle(Color.white), tint: Color = Color(red: 0.2, green: 0.5, blue: 1), font = Font.body, weight: Font.Weight?, digits = false, lines: Int?, align = TextAlignment.leading, least: CGFloat = 1, button: (any ButtonStyle)?, nav: NavBox?, list = false, rowBack: AnyView?, submit: (() -> Void)?, focus: (get: () -> Bool, set: (Bool) -> Void)?, large = false, smooth: String?, dark = 0, reserve = 0 }
@MainActor public struct DismissAction { let go: () -> Void; nonisolated init(_ g: @escaping () -> Void) { go = g }; public func callAsFunction() { go() } }

// ---------------------------------------------------------------- putting views together
@resultBuilder public enum ViewBuilder {
    public static func buildExpression<V: View>(_ v: V) -> V { v }
    public static func buildBlock() -> EmptyView { EmptyView() }
    public static func buildBlock<V: View>(_ v: V) -> V { v }
    @_disfavoredOverload public static func buildBlock<each V: View>(_ v: repeat each V) -> TupleView<(repeat each V)> { var l: [any View] = []; repeat l.append(each v); return TupleView(l) }
    public static func buildIf<V: View>(_ v: V?) -> V? { v }
    public static func buildEither<A: View, B: View>(first: A) -> Either<A, B> { .a(first) }
    public static func buildEither<A: View, B: View>(second: B) -> Either<A, B> { .b(second) }
    public static func buildLimitedAvailability<V: View>(_ v: V) -> AnyView { AnyView(v) }
}
public struct TupleView<T>: Prim { let l: [any View]; nonisolated init(_ l: [any View]) { self.l = l }; public func nodes(_ c: Ctx) -> [Node] { var o: [Node] = []; for (i, v) in l.enumerated() { o += v.nodes(c.down(UInt64(i + 1))) }; return o } }
public enum Either<A: View, B: View>: Prim { case a(A), b(B); public func nodes(_ c: Ctx) -> [Node] { switch self { case let .a(v): v.nodes(c.down(901)); case let .b(v): v.nodes(c.down(902)) } } }
extension Optional: View where Wrapped: View { public var body: Never { fatalError() }; public func nodes(_ c: Ctx) -> [Node] { self?.nodes(c.down(903)) ?? [] } }
public struct EmptyView: Prim { nonisolated public init() {}; public func nodes(_ c: Ctx) -> [Node] { [] } }
public struct AnyView: Prim { let v: any View; nonisolated public init<V: View>(_ v: V) { self.v = v }; public func nodes(_ c: Ctx) -> [Node] { v.nodes(c) } }
public struct Group<C: View>: Prim { let c: C; public init(@ViewBuilder content: () -> C) { c = content() }; public func nodes(_ x: Ctx) -> [Node] { c.nodes(x) } }
public struct ForEach<D: RandomAccessCollection, I: Hashable, C: View>: Prim { let d: D, id: (D.Element) -> I, c: (D.Element) -> C
    public init(_ d: D, id: KeyPath<D.Element, I>, @ViewBuilder content: @escaping (D.Element) -> C) { self.d = d; self.id = { $0[keyPath: id] }; c = content }
    public init(_ d: D, @ViewBuilder content: @escaping (D.Element) -> C) where D.Element: Identifiable, I == D.Element.ID { self.d = d; id = { $0.id }; c = content }
    public init(_ d: Range<Int>, @ViewBuilder content: @escaping (Int) -> C) where D == Range<Int>, I == Int { self.d = d; id = { $0 }; c = content }
    public func nodes(_ x: Ctx) -> [Node] { var o: [Node] = []; for e in d { o += c(e).nodes(x.down(UInt64(bitPattern: Int64(id(e).hashValue)))) }; return o } }
public protocol ViewModifier { associatedtype Result: View; typealias Content = AnyView; @MainActor @ViewBuilder func body(content: AnyView) -> Result }
public struct Modded<M: ViewModifier>: Prim { let v: AnyView, m: M; public func nodes(_ c: Ctx) -> [Node] { let d = c.down(904); Links.join(m, d); return m.body(content: v).nodes(d) } }
extension View { public func modifier<M: ViewModifier>(_ m: M) -> some View { Modded(v: AnyView(self), m: m) } }
/// Changes what the views inside are told.
struct Told<V: View>: Prim { let v: V, f: (inout EnvironmentValues) -> Void; func nodes(_ c: Ctx) -> [Node] { v.nodes(c.with(f)) } }
/// Puts something round each view inside.
struct Around<V: View>: Prim { let v: V, f: (Node, Ctx) -> Node; func nodes(_ c: Ctx) -> [Node] { v.nodes(c).map { f($0, c) } } }
extension View {
    func told(_ f: @escaping (inout EnvironmentValues) -> Void) -> Told<Self> { Told(v: self, f: f) }
    func around(_ f: @escaping (Node, Ctx) -> Node) -> Around<Self> { Around(v: self, f: f) }
    public func environment<V>(_ k: WritableKeyPath<EnvironmentValues, V>, _ v: V) -> some View { told { $0[keyPath: k] = v } }
    public func environment<T: AnyObject>(_ t: T) -> some View { told { $0.things[ObjectIdentifier(T.self)] = t } }
}

// ---------------------------------------------------------------- the whole thing
@MainActor public protocol Scene {}
@MainActor public enum UI {
    nonisolated(unsafe) public static var stale = true
    nonisolated(unsafe) static var boxes: [UInt64: Box] = [:], turn = 0
    static var root: AnyView?, size = CGSize(width: 390, height: 844), later: [() -> Void] = [], live: [UInt64: Life] = [:], covers: [Cover] = [], ids: [AnyHashable: UInt64] = [:]
    static var taps: [UInt64: () -> Void] = [:], drags: [UInt64: DragGesture] = [:], texts: [UInt64: (String) -> Void] = [:], slides: [UInt64: (Double) -> Void] = [:], holds: [UInt64: [Choice]] = [:], pressed: UInt64 = 0, tall = false
    nonisolated(unsafe) static var smooth: (css: String, until: Double)?
    public static var wide: Bool { size.width > 760 }
    struct Life { var gone: [() -> Void] = [], was: Any?, task: Task<Void, Never>?, seen = 0 }
    struct Cover { let key: UInt64, make: (Out, CGRect) -> Void }
    struct Choice { let title: String, icon: String?, go: () -> Void, role: ButtonRole? }
    nonisolated static func keep(_ k: UInt64, _ f: () -> Any) -> Box { if let b = boxes[k] { b.seen = turn; return b }; let b = Box(f()); b.seen = turn; boxes[k] = b; return b }
    public static func start<V: View>(_ v: V) { root = AnyView(v) }
    public static func resize(_ w: Double, _ h: Double) { size = CGSize(width: w, height: h); stale = true }
    /// How long the last one took, in thousandths of a second: working it out, and telling the page.
    public private(set) static var took = (0.0, 0.0)
    public static func draw() {
        guard stale, let r = root else { return }; stale = false; turn += 1; later = []; covers = []; ids = [:]; taps = [:]; drags = [:]; texts = [:]; slides = [:]; holds = [:]; let t = js_now()
        if let s = smooth, js_now() > s.until { smooth = nil }
        let page = Out(El(1)), whole = CGRect(origin: .zero, size: size), c = Ctx(env: EnvironmentValues(), path: 7)
        withObservationTracking {
            let n = r.nodes(c); for q in n { q.set(whole, page) }
            for q in covers { q.make(page, whole) }
        } onChange: { UI.stale = true }
        let l = later + DispatchLater.l; later = []; DispatchLater.l = []; for f in l { f() }
        for (k, v) in live where v.seen != turn { v.gone.forEach { $0() }; v.task?.cancel(); live[k] = nil }
        if turn % 40 == 0 { boxes = boxes.filter { $0.value.seen == turn } }
        let u = js_now(); Page.show(page.el); took = ((u - t) * 1000, (js_now() - u) * 1000)
    }
    // from the page
    public static func event(_ kind: Int, _ key: UInt64, _ x: Double, _ y: Double, _ s: String) {
        switch kind {
        case 0: pressed = key; stale = true
        case 1: pressed = 0; stale = true
        case 2: if let f = taps[key] { f(); stale = true }
        case 3: texts[key]?(s); stale = true
        case 4: slides[key]?(x); stale = true
        case 5, 6: if let d = drags[key] { let v = DragGesture.Value(startLocation: begun, location: CGPoint(x: x, y: y)); kind == 5 ? d.change?(v) : d.end?(v); stale = true }
        case 7: begun = CGPoint(x: x, y: y)
        case 8: focus[key]?(x > 0); stale = true
        case 9: submits[key]?(); stale = true
        case 10: tall = x > 0; stale = true
        case 11: if let l = holds[key], l.indices.contains(Int(x)) { l[Int(x)].go(); stale = true }
        case 12: opened?(URL(fileURLWithPath: s)); opened = nil; stale = true
        default: break } }
    /// Lists only make what's in sight, so moving a long way means making some more.
    public static func scrolled(_ k: UInt64, _ y: Double) { let was = ScrollNode.at[k] ?? 0; if abs(y - was) > Double(size.height) * 0.25 || (y < 2) != (was < 2) { ScrollNode.at[k] = y; stale = true } }
    static var begun = CGPoint.zero, focus: [UInt64: (Bool) -> Void] = [:], submits: [UInt64: () -> Void] = [:], opened: ((URL) -> Void)?
}
@discardableResult @MainActor public func withAnimation<R>(_ a: Animation? = .default, _ f: () throws -> R) rethrows -> R { if let a { UI.smooth = (a.css, js_now() + a.long) }; UI.stale = true; return try f() }

/// One box on the page.
public final class El { let key: UInt64; var css = "", text: String?, kind: Character = "d", more = "", kids: [El] = []; init(_ k: UInt64) { key = k & 0xF_FFFF_FFFF_FFFF } }
@MainActor public final class Out { let el: El, ox: CGFloat, oy: CGFloat; var more = "", smooth: String?, soft = ""
    init(_ e: El, _ x: CGFloat = 0, _ y: CGFloat = 0) { el = e; ox = x; oy = y }
    static func n(_ v: CGFloat) -> String { let r = (Double(v) * 10).rounded() / 10; return r == r.rounded() && abs(r) < 1e9 ? String(Int(r)) : String(r) }
    /// Add a box, and come back with it so that things can go inside.
    @discardableResult func box(_ key: UInt64, _ r: CGRect, _ css: String = "", kind: Character = "d", text: String? = nil) -> Out {
        let e = El(key); e.kind = kind; e.text = text; e.more = more; more = ""; let s = smooth ?? UI.smooth?.css
        e.css = "left:\(Out.n(r.minX - ox))px;top:\(Out.n(r.minY - oy))px;width:\(Out.n(r.width))px;height:\(Out.n(r.height))px;" + (s.map { "transition:all \($0);" } ?? "") + css
        el.kids.append(e); let o = Out(e, r.minX, r.minY); o.smooth = smooth; return o }
}
@MainActor enum Page {
    struct Was { var css: String, text: String?, more: String, kids: [UInt64], seen: Int }
    static var was: [UInt64: Was] = [:], turn = 0
    static func show(_ top: El) {
        turn += 1; var o = ""; let S = "\u{1}", R = "\u{2}"
        func go(_ e: El) {
            var kids: [UInt64] = []; kids.reserveCapacity(e.kids.count); var here = Set<UInt64>()
            for k in e.kids { if !here.insert(k.key).inserted { continue }; kids.append(k.key)
                if let w = was[k.key], w.seen != turn { if w.css != k.css { o += "s\(S)\(k.key)\(S)\(k.css)\(R)" }; if w.text != k.text { o += "t\(S)\(k.key)\(S)\(k.text ?? "")\(R)" }; if w.more != k.more { o += "m\(S)\(k.key)\(S)\(k.more)\(R)" } }
                else { o += "n\(S)\(k.key)\(S)\(k.kind)\(S)\(k.css)\(S)\(k.text ?? "")\(S)\(k.more)\(R)" }
                was[k.key] = Was(css: k.css, text: k.text, more: k.more, kids: was[k.key]?.kids ?? [], seen: turn); go(k) }
            let old = was[e.key]?.kids ?? []; if old != kids { o += "k\(S)\(e.key)\(S)\(kids.map(String.init).joined(separator: ","))\(R)"; if was[e.key] == nil { was[e.key] = Was(css: "", text: nil, more: "", kids: kids, seen: turn) } else { was[e.key]!.kids = kids } }
        }
        go(top); was[top.key]?.seen = turn; for (k, w) in was where w.seen != turn { o += "x\(S)\(k)\(R)"; was[k] = nil }
        if !o.isEmpty { said(o) { js_ui_ops($0, $1) } }
    }
    static func say(_ s: String) { said(s) { js_ui_ops($0, $1) } }
}
