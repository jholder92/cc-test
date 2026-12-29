import Foundation

/// Opening saved gyms, including ones made by an older version of the game.
public enum Keep {
    private static func merge(_ a: Any, over b: Any?) -> Any {
        if let x = a as? [String: Any], let y = b as? [String: Any] { var o = x; for (k, v) in y { if let was = o[k] { o[k] = merge(was, over: v) } else { o[k] = v } }; return o }
        if let x = a as? [Any], let y = b as? [Any], let t = y.first { return x.map { merge($0, over: t) } }
        return a
    }
    /// Lists that are looked up by name, where filling in gaps would invent things that never happened.
    private static let books: Set<String> = ["prices", "wants", "floors", "tally"]
    public static func open(_ d: Data) -> Gym? {
        if let g = try? JSONDecoder().decode(Gym.self, from: d) { return g }
        guard let was = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any], let plain = whole(Gym()) else { return nil }
        var o = was; for (k, v) in plain { if let x = o[k] { o[k] = books.contains(k) ? x : merge(x, over: x is [Any] ? full[k] : v) } else { o[k] = v } }
        return (try? JSONSerialization.data(withJSONObject: o)).flatMap { try? JSONDecoder().decode(Gym.self, from: $0) }
    }
    /// A whole gym to fill gaps from. Making one means visiting the arch for a moment, so it's made once, early on.
    private static let full: [String: Any] = { let was = (Content.here, Content.risen, Content.shared.lot, Content.shared.partitions); defer { Content.enter(was.0, raised: was.1); Content.fit(was.2, was.3) }; return whole(Gym.arch(seed: 1, name: "")) ?? [:] }()
    public static func warm() { _ = full }
    private static func whole(_ g: Gym) -> [String: Any]? { (try? JSONEncoder().encode(g)).flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] } }
}
