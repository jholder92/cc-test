import SceneKit
import Bridge

/// A button above anyone who's about to fall. The page draws it; this says where.
final class Calls: UIView { var press: ((Int) -> Void)?, was = ""
    func update(_ sim: Sim, _ v: SCNView, show: Bool, at: (Int) -> V3?) {
        var s = ""; if show { for a in sim.shaky.prefix(3) { guard let c = at(a.id) else { continue }; let q = v.projectPoint(scene(c.x, c.y + 0.75, c.z)); guard q.z < 1, q.x > -30, CGFloat(q.x) < v.bounds.width + 30, q.y > 0, CGFloat(q.y) < v.bounds.height else { continue }; s += "\(a.id)|\(a.name)|\(Int(q.x))|\(Int(q.y) - 22);" } }
        if s != was { was = s; said(s) { js_tell(5, $0, $1, 0, 0) } } } }
/// Shared files need permission on a phone.
extension URL { func startAccessingSecurityScopedResource() -> Bool { false }; func stopAccessingSecurityScopedResource() {} }
func CTFontManagerRegisterFontsForURL(_ u: URL, _ s: FontScope, _ e: Int?) {}
enum FontScope { case process }
typealias CFURL = URL
