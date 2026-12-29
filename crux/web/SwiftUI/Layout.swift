import Foundation
import Bridge

/// An offer of space: nil means "whatever you'd like".
public struct ProposedViewSize: Hashable { public var width: CGFloat?, height: CGFloat?; public init(width: CGFloat?, height: CGFloat?) { self.width = width; self.height = height }; public init(_ s: CGSize) { width = s.width; height = s.height }
    public static let unspecified = ProposedViewSize(width: nil, height: nil), zero = ProposedViewSize(width: 0, height: 0), infinity = ProposedViewSize(width: .infinity, height: .infinity) }
typealias Offer = ProposedViewSize
@MainActor public class Node { let key: UInt64; var priority = 0.0, isSpace = false, inner: Node?; private var known: [(Offer, CGSize)] = []
    init(_ k: UInt64) { key = k }
    init(_ n: Node, _ salt: UInt64) { key = Ctx.mix(n.key, salt); inner = n; priority = n.priority }
    final func size(_ p: Offer) -> CGSize { for (q, s) in known where q == p { return s }; let s = measure(p); known.append((p, s)); return s }
    func measure(_ p: Offer) -> CGSize { inner?.size(p) ?? CGSize(width: p.width ?? 10, height: p.height ?? 10) }
    func set(_ r: CGRect, _ o: Out) { inner?.set(r, o) }
    /// Give it an offer and stand it somewhere in a space.
    final func stand(in r: CGRect, _ a: Alignment, _ o: Out, _ p: Offer? = nil) { let s = size(p ?? Offer(r.size)); set(CGRect(x: r.minX + (r.width - s.width) * a.horizontal.k, y: r.minY + (r.height - s.height) * a.vertical.k, width: s.width, height: s.height), o) }
}
public struct HorizontalAlignment: Hashable { let k: CGFloat; public static let leading = HorizontalAlignment(k: 0), center = HorizontalAlignment(k: 0.5), trailing = HorizontalAlignment(k: 1) }
public struct VerticalAlignment: Hashable { let k: CGFloat; var words = false; public static let top = VerticalAlignment(k: 0), center = VerticalAlignment(k: 0.5), bottom = VerticalAlignment(k: 1), firstTextBaseline = VerticalAlignment(k: 0.5, words: true), lastTextBaseline = VerticalAlignment(k: 1, words: true) }
public struct Alignment: Hashable { public var horizontal: HorizontalAlignment, vertical: VerticalAlignment; public init(horizontal: HorizontalAlignment, vertical: VerticalAlignment) { self.horizontal = horizontal; self.vertical = vertical }
    public static let center = Alignment(horizontal: .center, vertical: .center), leading = Alignment(horizontal: .leading, vertical: .center), trailing = Alignment(horizontal: .trailing, vertical: .center), top = Alignment(horizontal: .center, vertical: .top), bottom = Alignment(horizontal: .center, vertical: .bottom), topLeading = Alignment(horizontal: .leading, vertical: .top), topTrailing = Alignment(horizontal: .trailing, vertical: .top), bottomLeading = Alignment(horizontal: .leading, vertical: .bottom), bottomTrailing = Alignment(horizontal: .trailing, vertical: .bottom) }
public enum TextAlignment { case leading, center, trailing }
public enum Axis: Int8 { case horizontal, vertical; public struct Set: OptionSet { public let rawValue: Int8; public init(rawValue: Int8) { self.rawValue = rawValue }; public static let horizontal = Set(rawValue: 1), vertical = Set(rawValue: 2) } }
public enum Edge: Int8 { case top, leading, bottom, trailing; public struct Set: OptionSet { public let rawValue: Int8; public init(rawValue: Int8) { self.rawValue = rawValue }; public static let top = Set(rawValue: 1), leading = Set(rawValue: 2), bottom = Set(rawValue: 4), trailing = Set(rawValue: 8), all = Set(rawValue: 15), horizontal = Set(rawValue: 10), vertical = Set(rawValue: 5) } }
public struct EdgeInsets { public var top, leading, bottom, trailing: CGFloat; public init(top: CGFloat = 0, leading: CGFloat = 0, bottom: CGFloat = 0, trailing: CGFloat = 0) { self.top = top; self.leading = leading; self.bottom = bottom; self.trailing = trailing } }
public struct UnitPoint: Hashable { public var x: CGFloat, y: CGFloat; public init(x: CGFloat, y: CGFloat) { self.x = x; self.y = y }; public static let top = UnitPoint(x: 0.5, y: 0), bottom = UnitPoint(x: 0.5, y: 1), center = UnitPoint(x: 0.5, y: 0.5), leading = UnitPoint(x: 0, y: 0.5), trailing = UnitPoint(x: 1, y: 0.5), topLeading = UnitPoint(x: 0, y: 0), topTrailing = UnitPoint(x: 1, y: 0), bottomLeading = UnitPoint(x: 0, y: 1), bottomTrailing = UnitPoint(x: 1, y: 1) }

// ---------------------------------------------------------------- side by side, and one above another
final class StackNode: Node { let l: [Node], down: Bool, gap: CGFloat, across: CGFloat; private var plans: [(Offer, [CGSize])] = []
    init(_ k: UInt64, _ l: [Node], down: Bool, gap: CGFloat, across: CGFloat) { self.l = l; self.down = down; self.gap = gap; self.across = across; super.init(k) }
    @inline(__always) private func offer(_ main: CGFloat?, _ other: CGFloat?) -> Offer { down ? Offer(width: other, height: main) : Offer(width: main, height: other) }
    @inline(__always) private func long(_ s: CGSize) -> CGFloat { down ? s.height : s.width }
    @inline(__always) private func wide(_ s: CGSize) -> CGFloat { down ? s.width : s.height }
    /// The least flexible things choose first, and what's left is shared out among the rest.
    private func plan(_ p: Offer) -> [CGSize] {
        for (q, s) in plans where q == p { return s }; let other = down ? p.width : p.height, main = down ? p.height : p.width; var o = [CGSize](repeating: .zero, count: l.count)
        if let main {
            var left = main - gap * CGFloat(max(0, l.count - 1)); let least = l.map { long($0.size(offer(0, other))) }, most = l.map { long($0.size(offer(.infinity, other))) }
            for level in Set(l.map(\.priority)).sorted(by: >) {
                let mine = l.indices.filter { l[$0].priority == level }.sorted { let a = most[$0] - least[$0], b = most[$1] - least[$1]; return a == b || (a.isNaN && b.isNaN) ? $0 < $1 : a < b }, rest = l.indices.filter { l[$0].priority < level }.reduce(0) { $0 + least[$1] }
                var room = left - rest; for (n, i) in mine.enumerated() { let s = l[i].size(offer(max(0, room / CGFloat(mine.count - n)), other)); o[i] = s; room -= long(s); left -= long(s) }
            }
        } else { for i in l.indices { o[i] = l[i].size(offer(nil, other)) } }
        // everyone's told how tall the tallest one is only if they asked for as much as there is
        plans.append((p, o)); return o }
    override func measure(_ p: Offer) -> CGSize { let s = plan(p), m = s.reduce(0) { $0 + long($1) } + gap * CGFloat(max(0, l.count - 1)), w = s.map(wide).max() ?? 0; return down ? CGSize(width: w, height: m) : CGSize(width: m, height: w) }
    override func set(_ r: CGRect, _ o: Out) {
        // whichever offer led to this size
        var s = plan(Offer(r.size)); let m = s.reduce(0) { $0 + long($1) } + gap * CGFloat(max(0, l.count - 1)); if m > long(r.size) + 0.5, let q = plans.first(where: { let t = $0.1.reduce(0) { $0 + long($1) } + gap * CGFloat(max(0, l.count - 1)); return abs(t - long(r.size)) < 0.5 }) { s = q.1 }
        var at = down ? r.minY : r.minX; for (i, n) in l.enumerated() { let z = s[i], free = wide(r.size) - wide(z); n.set(down ? CGRect(x: r.minX + free * across, y: at, width: z.width, height: z.height) : CGRect(x: at, y: r.minY + free * across, width: z.width, height: z.height), o); at += long(z) + gap } } }
final class SpaceNode: Node { let least: CGFloat, down: Bool; init(_ k: UInt64, _ l: CGFloat, down: Bool) { least = l; self.down = down; super.init(k); isSpace = true; priority = -1e9 }
    override func measure(_ p: Offer) -> CGSize { down ? CGSize(width: 0, height: max(least, p.height ?? least)) : CGSize(width: max(least, p.width ?? least), height: 0) } }
final class ZNode: Node { let l: [Node], a: Alignment; init(_ k: UInt64, _ l: [Node], _ a: Alignment) { self.l = l; self.a = a; super.init(k) }
    override func measure(_ p: Offer) -> CGSize { l.reduce(CGSize.zero) { let s = $1.size(p); return CGSize(width: max($0.width, s.width), height: max($0.height, s.height)) } }
    override func set(_ r: CGRect, _ o: Out) { for n in l { n.stand(in: r, a, o) } } }
@MainActor protocol Stacking { static var down: Bool? { get } }
@MainActor func gathered<C: View>(_ c: C, _ x: Ctx, down: Bool?) -> [Node] { let was = Spacer.down; Spacer.down = down ?? true; defer { Spacer.down = was }; return c.nodes(x) }
public struct Spacer: Prim { static var down = true; let l: CGFloat?; public init(minLength: CGFloat? = nil) { l = minLength }; public func nodes(_ c: Ctx) -> [Node] { [SpaceNode(c.path, l ?? 8, down: Spacer.down)] } }
public struct HStack<C: View>: Prim { let c: C, a: VerticalAlignment, g: CGFloat?; public init(alignment: VerticalAlignment = .center, spacing: CGFloat? = nil, @ViewBuilder content: () -> C) { c = content(); a = alignment; g = spacing }
    public func nodes(_ x: Ctx) -> [Node] { let d = x.down(11); return [StackNode(d.path, gathered(c, d, down: false), down: false, gap: g ?? 8, across: a.words ? 0.5 : a.k)] } }
public struct VStack<C: View>: Prim { let c: C, a: HorizontalAlignment, g: CGFloat?; public init(alignment: HorizontalAlignment = .center, spacing: CGFloat? = nil, @ViewBuilder content: () -> C) { c = content(); a = alignment; g = spacing }
    public func nodes(_ x: Ctx) -> [Node] { let d = x.down(12); return [StackNode(d.path, gathered(c, d, down: true), down: true, gap: g ?? 8, across: a.k)] } }
public typealias LazyVStack = VStack
public struct ZStack<C: View>: Prim { let c: C, a: Alignment; public init(alignment: Alignment = .center, @ViewBuilder content: () -> C) { c = content(); a = alignment }; public func nodes(_ x: Ctx) -> [Node] { let d = x.down(13); return [ZNode(d.path, c.nodes(d), a)] } }
extension Array where Element == Node { @MainActor func one(_ k: UInt64, _ a: Alignment = .center) -> Node { count == 1 ? self[0] : ZNode(Ctx.mix(k, 14), self, a) } }

// ---------------------------------------------------------------- frames, padding and the rest
final class FrameNode: Node { let w: CGFloat?, h: CGFloat?, a: Alignment; init(_ n: Node, _ w: CGFloat?, _ h: CGFloat?, _ a: Alignment) { self.w = w; self.h = h; self.a = a; super.init(n, 21) }
    override func measure(_ p: Offer) -> CGSize { if let w, let h { return CGSize(width: w, height: h) }; let s = inner!.size(Offer(width: w ?? p.width, height: h ?? p.height)); return CGSize(width: w ?? s.width, height: h ?? s.height) }
    override func set(_ r: CGRect, _ o: Out) { inner!.stand(in: r, a, o) } }
final class FlexNode: Node { let w: (CGFloat?, CGFloat?), h: (CGFloat?, CGFloat?), a: Alignment; init(_ n: Node, _ w: (CGFloat?, CGFloat?), _ h: (CGFloat?, CGFloat?), _ a: Alignment) { self.w = w; self.h = h; self.a = a; super.init(n, 22) }
    private func hold(_ v: CGFloat?, _ l: (CGFloat?, CGFloat?)) -> CGFloat? { v.map { max(l.0 ?? 0, min(l.1 ?? .infinity, $0)) } }
    private func end(_ v: CGFloat?, _ s: CGFloat, _ l: (CGFloat?, CGFloat?)) -> CGFloat { guard let v else { return max(l.0 ?? 0, min(l.1 ?? .infinity, s)) }; let lo = l.0 ?? s, hi = l.1 ?? s; return max(lo, min(max(lo, hi), v)) }
    override func measure(_ p: Offer) -> CGSize { let s = inner!.size(Offer(width: hold(p.width, w), height: hold(p.height, h))); func one(_ v: CGFloat?, _ s: CGFloat, _ l: (CGFloat?, CGFloat?)) -> CGFloat { l.0 == nil && l.1 == nil ? s : end(v, s, l) }; return CGSize(width: one(p.width, s.width, w), height: one(p.height, s.height, h)) }
    override func set(_ r: CGRect, _ o: Out) { inner!.stand(in: r, a, o) } }
final class PadNode: Node { let e: EdgeInsets; init(_ n: Node, _ e: EdgeInsets) { self.e = e; super.init(n, 23) }
    override func measure(_ p: Offer) -> CGSize { let s = inner!.size(Offer(width: p.width.map { max(0, $0 - e.leading - e.trailing) }, height: p.height.map { max(0, $0 - e.top - e.bottom) })); return CGSize(width: max(0, s.width + e.leading + e.trailing), height: max(0, s.height + e.top + e.bottom)) }
    override func set(_ r: CGRect, _ o: Out) { inner!.set(CGRect(x: r.minX + e.leading, y: r.minY + e.top, width: max(0, r.width - e.leading - e.trailing), height: max(0, r.height - e.top - e.bottom)), o) } }
/// Something behind or in front, which has no say in how big things are.
final class BackNode: Node { let l: [Node], a: Alignment, front: Bool; init(_ n: Node, _ l: [Node], _ a: Alignment, front: Bool) { self.l = l; self.a = a; self.front = front; super.init(n, front ? 25 : 24) }
    override func set(_ r: CGRect, _ o: Out) { if front { inner!.set(r, o) }; for n in l { n.stand(in: r, a, o) }; if !front { inner!.set(r, o) } } }
final class AspectNode: Node { let k: CGFloat?, fill: Bool; init(_ n: Node, _ k: CGFloat?, fill: Bool) { self.k = k; self.fill = fill; super.init(n, 26) }
    override func measure(_ p: Offer) -> CGSize { let i = inner!.size(.unspecified), k = self.k ?? (i.height > 0 ? i.width / i.height : 1); switch (p.width, p.height) { case let (w?, h?): if w == .infinity && h == .infinity { return i }; let byW = fill ? w / k >= h : w / k <= h; return byW ? CGSize(width: w, height: w / k) : CGSize(width: h * k, height: h); case let (w?, nil): return CGSize(width: w, height: w / k); case let (nil, h?): return CGSize(width: h * k, height: h); default: return i } }
    override func set(_ r: CGRect, _ o: Out) { inner!.set(r, o) } }
final class FixedNode: Node { let w: Bool, h: Bool; init(_ n: Node, _ w: Bool, _ h: Bool) { self.w = w; self.h = h; super.init(n, 27) }
    override func measure(_ p: Offer) -> CGSize { inner!.size(Offer(width: w ? nil : p.width, height: h ? nil : p.height)) }; override func set(_ r: CGRect, _ o: Out) { inner!.set(r, o) } }
/// Moves, fades, turns, cuts or colours what's inside.
final class FxNode: Node { let css: (CGSize) -> String; let spill: Bool; init(_ n: Node, _ salt: UInt64, spill: Bool = true, _ css: @escaping (CGSize) -> String) { self.css = css; self.spill = spill; super.init(n, salt) }
    override func set(_ r: CGRect, _ o: Out) { inner!.set(r, o.box(key, r, css(r.size))) } }
final class MoreNode: Node { let more: String; init(_ n: Node, _ salt: UInt64, _ m: String) { more = m; super.init(n, salt) }; override func set(_ r: CGRect, _ o: Out) { o.more += more; inner!.set(r, o); o.more = "" } }
final class DoNode: Node { let f: (CGRect, Out, Node) -> Void; init(_ n: Node, _ salt: UInt64, _ f: @escaping (CGRect, Out, Node) -> Void) { self.f = f; super.init(n, salt) }; override func set(_ r: CGRect, _ o: Out) { f(r, o, inner!) } }
final class FitNode: Node { let l: [Node]; let up: Bool; init(_ k: UInt64, _ l: [Node], up: Bool) { self.l = l; self.up = up; super.init(k) }
    private func pick(_ p: Offer) -> Node { for n in l.dropLast() { let s = n.size(up ? Offer(width: p.width, height: nil) : Offer(width: nil, height: p.height)); if (up ? s.height <= (p.height ?? .infinity) : s.width <= (p.width ?? .infinity)) { return n } }; return l.last! }
    override func measure(_ p: Offer) -> CGSize { l.isEmpty ? .zero : pick(p).size(p) }; override func set(_ r: CGRect, _ o: Out) { if !l.isEmpty { pick(Offer(r.size)).set(r, o) } } }
final class GeoNode: Node { let make: (GeometryProxy) -> [Node]; init(_ k: UInt64, _ m: @escaping (GeometryProxy) -> [Node]) { make = m; super.init(k) }
    override func set(_ r: CGRect, _ o: Out) { for n in make(GeometryProxy(size: r.size)) { n.stand(in: r, .topLeading, o) } } }
public struct GeometryProxy { public let size: CGSize, safeAreaInsets = EdgeInsets() }
public struct GeometryReader<C: View>: Prim { let f: (GeometryProxy) -> C; public init(@ViewBuilder content: @escaping (GeometryProxy) -> C) { f = content }; public func nodes(_ c: Ctx) -> [Node] { let d = c.down(15); return [GeoNode(d.path) { f($0).nodes(d) }] } }
public struct ViewThatFits<C: View>: Prim { let c: C, up: Bool; public init(in a: Axis.Set = [.horizontal, .vertical], @ViewBuilder content: () -> C) { c = content(); up = a.contains(.vertical) }; public func nodes(_ x: Ctx) -> [Node] { let d = x.down(16); return [FitNode(d.path, c.nodes(d), up: up)] } }

/// A way of laying things out that the game wrote itself.
@MainActor @preconcurrency public protocol Layout { associatedtype Cache = Void; typealias Subviews = [LayoutSubview]; func makeCache(subviews: Subviews) -> Cache
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Cache) -> CGSize; func placeSubviews(in: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Cache) }
extension Layout where Cache == Void { public func makeCache(subviews: Subviews) {} }
extension Layout { public func callAsFunction<C: View>(@ViewBuilder _ c: () -> C) -> some View { Laid(l: self, c: c()) } }
@MainActor public struct LayoutSubview { let n: Node, at: Spot; public func sizeThatFits(_ p: ProposedViewSize) -> CGSize { n.size(p) }; public func place(at p: CGPoint, anchor: UnitPoint = .topLeading, proposal: ProposedViewSize) { let s = n.size(proposal); at.r = CGRect(x: p.x - s.width * anchor.x, y: p.y - s.height * anchor.y, width: s.width, height: s.height) } }
final class Spot { var r = CGRect.zero }
struct Laid<L: Layout, C: View>: Prim { let l: L, c: C; func nodes(_ x: Ctx) -> [Node] { let d = x.down(17); return [LaidNode(d.path, l, c.nodes(d))] } }
final class LaidNode<L: Layout>: Node { let l: L, subs: [LayoutSubview]; init(_ k: UInt64, _ l: L, _ n: [Node]) { self.l = l; subs = n.map { LayoutSubview(n: $0, at: Spot()) }; super.init(k) }
    override func measure(_ p: Offer) -> CGSize { var c = l.makeCache(subviews: subs); return l.sizeThatFits(proposal: p, subviews: subs, cache: &c) }
    override func set(_ r: CGRect, _ o: Out) { var c = l.makeCache(subviews: subs); l.placeSubviews(in: r, proposal: Offer(r.size), subviews: subs, cache: &c); for s in subs { s.n.set(s.at.r, o) } } }

public struct GridItem { public enum Size { case fixed(CGFloat), flexible(minimum: CGFloat = 10, maximum: CGFloat = .infinity), adaptive(minimum: CGFloat, maximum: CGFloat = .infinity) }; let s: Size, g: CGFloat?; public init(_ s: Size = .flexible(), spacing: CGFloat? = nil, alignment: Alignment? = nil) { self.s = s; g = spacing } }
final class GridNode: Node { let l: [Node], cols: [GridItem], gap: CGFloat; init(_ k: UInt64, _ l: [Node], _ c: [GridItem], _ g: CGFloat) { self.l = l; cols = c; gap = g; super.init(k) }
    private func widths(_ w: CGFloat) -> ([CGFloat], CGFloat) { let g = cols.first?.g ?? 8; if cols.count == 1, case let .adaptive(m, x) = cols[0].s { let n = max(1, Int((w + g) / (m + g))); return (Array(repeating: min(x, (w - g * CGFloat(n - 1)) / CGFloat(n)), count: n), g) }; var left = w - g * CGFloat(cols.count - 1), n = 0; for c in cols { if case let .fixed(v) = c.s { left -= v } else { n += 1 } }; return (cols.map { if case let .fixed(v) = $0.s { v } else { max(0, left / CGFloat(max(1, n))) } }, g) }
    private func rows(_ w: CGFloat) -> [(CGFloat, [CGSize])] { let c = widths(w).0; return stride(from: 0, to: l.count, by: c.count).map { i in let s = (i..<min(l.count, i + c.count)).map { l[$0].size(Offer(width: c[$0 - i], height: nil)) }; return (s.map(\.height).max() ?? 0, s) } }
    override func measure(_ p: Offer) -> CGSize { let w = p.width.map { $0 == .infinity ? 340 : $0 } ?? 340, r = rows(w); return CGSize(width: w, height: r.reduce(0) { $0 + $1.0 } + gap * CGFloat(max(0, r.count - 1))) }
    override func set(_ r: CGRect, _ o: Out) { let (c, g) = widths(r.width); var y = r.minY, i = 0; for (h, s) in rows(r.width) { var x = r.minX; for (k, z) in s.enumerated() { if ScrollNode.inSight(y, h) { l[i].set(CGRect(x: x + (c[k] - z.width) / 2, y: y + (h - z.height) / 2, width: z.width, height: z.height), o) }; x += c[k] + g; i += 1 }; y += h + gap } } }
public struct LazyVGrid<C: View>: Prim { let c: C, cols: [GridItem], g: CGFloat?; public init(columns: [GridItem], alignment: HorizontalAlignment = .center, spacing: CGFloat? = nil, @ViewBuilder content: () -> C) { c = content(); cols = columns; g = spacing }; public func nodes(_ x: Ctx) -> [Node] { let d = x.down(18); return [GridNode(d.path, c.nodes(d), cols, g ?? 8)] } }

final class ScrollNode: Node { let down: Bool, bars: Bool; init(_ n: Node, down: Bool, bars: Bool) { self.down = down; self.bars = bars; super.init(n, 31) }
    /// How far each has been moved, told by the page, and the part that's in sight while its insides are being placed.
    static var at: [UInt64: CGFloat] = [:], sight: (CGFloat, CGFloat)?
    static func inSight(_ y: CGFloat, _ h: CGFloat) -> Bool { guard let s = sight else { return true }; return y + h > s.0 && y < s.1 }
    override func measure(_ p: Offer) -> CGSize { let s = inner!.size(down ? Offer(width: p.width, height: nil) : Offer(width: nil, height: p.height)); return down ? CGSize(width: p.width == nil ? s.width : max(s.width, 0), height: p.height ?? s.height) : CGSize(width: p.width ?? s.width, height: s.height) }
    override func set(_ r: CGRect, _ o: Out) {
        let s = inner!.size(down ? Offer(width: r.width, height: nil) : Offer(width: nil, height: r.height)), b = o.box(key, r, "overflow:\(down ? "hidden auto" : "auto hidden");", kind: "s", text: bars ? "" : "bare"), k = key & 0xF_FFFF_FFFF_FFFF, was = ScrollNode.sight, y = r.minY + (ScrollNode.at[k] ?? 0)
        if down { ScrollNode.sight = (y - r.height * 0.8, y + r.height * 1.8) }; inner!.set(CGRect(x: r.minX, y: r.minY, width: down ? r.width : max(s.width, 0), height: down ? s.height : r.height), b); ScrollNode.sight = was
        b.box(Ctx.mix(key, 1), CGRect(x: r.minX, y: r.minY, width: down ? 1 : s.width, height: down ? s.height : 1), "visibility:hidden;") } }
public struct ScrollView<C: View>: Prim { let c: C, down: Bool; var bars: Bool; public init(_ a: Axis.Set = .vertical, showsIndicators: Bool = true, @ViewBuilder content: () -> C) { c = content(); down = a.contains(.vertical); bars = showsIndicators }
    public func nodes(_ x: Ctx) -> [Node] { let d = x.down(19), l = gathered(c, d, down: down); return [ScrollNode(l.count == 1 ? l[0] : StackNode(d.path, l, down: down, gap: 8, across: 0.5), down: down, bars: bars && down)] } }
@MainActor public struct ScrollViewProxy { public func scrollTo<I: Hashable>(_ i: I, anchor: UnitPoint? = nil) { let k = AnyHashable(i); UI.later.append { if let e = UI.ids[k] { DispatchLater.next { Page.say("v\u{1}\(e)\u{1}\(anchor?.x ?? 0.5)\u{2}") } } } } }
@MainActor enum DispatchLater { static var l: [() -> Void] = []; static func next(_ f: @escaping () -> Void) { l.append(f); UI.stale = true } }
public struct ScrollViewReader<C: View>: Prim { let f: (ScrollViewProxy) -> C; public init(@ViewBuilder content: @escaping (ScrollViewProxy) -> C) { f = content }; public func nodes(_ c: Ctx) -> [Node] { f(ScrollViewProxy()).nodes(c.down(20)) } }
