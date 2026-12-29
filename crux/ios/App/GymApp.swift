import SwiftUI
import SceneKit

@main struct GymApp: App {
    @State private var game = Game(); @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup {
            ZStack { Stage(game: game).ignoresSafeArea(); if !game.pixel { Lens().ignoresSafeArea().allowsHitTesting(false).accessibilityHidden(true) }; Group { if game.playing { Hud() } else { Front() } }.id(game.pixel); if let b = game.busy { Waiting(text: b).transition(.opacity) } }.animation(.easeInOut(duration: 0.25), value: game.busy)
                .environment(game).preferredColorScheme(.dark).statusBarHidden().persistentSystemOverlays(.hidden)
                .onOpenURL { game.bring($0) }
                #if DEBUG
                .task { if Tour.wanted { await Tour.run(game) } }
                #endif
        }.onChange(of: phase) { _, p in if p != .active { game.keep(wait: true) }; game.asleep = p == .background }
    }
}

/// The corners of the picture are a little darker, as they are through a real lens.
struct Lens: View {
    private let shade = Gradient(stops: [.init(color: .black.opacity(0), location: 0.55), .init(color: .black.opacity(0.16), location: 0.82), .init(color: .black.opacity(0.4), location: 1)])
    var body: some View { GeometryReader { g in EllipticalGradient(gradient: shade, center: .center, startRadiusFraction: 0, endRadiusFraction: 0.72).frame(width: g.size.width, height: g.size.height) } }
}

/// The 3D view and the fingers on it.
struct Stage: UIViewRepresentable {
    let game: Game
    func makeCoordinator() -> Hands { Hands(game) }
    func makeUIView(context: Context) -> SCNView {
        let v = SCNView(frame: .zero, options: nil); v.scene = game.world.scene; v.pointOfView = game.world.camera; v.antialiasingMode = .multisampling4X; v.preferredFramesPerSecond = 60; v.isPlaying = true; v.rendersContinuously = true; v.backgroundColor = .black; v.isMultipleTouchEnabled = true; v.accessibilityIdentifier = "gym"
        let o = UIView(); o.isUserInteractionEnabled = false; o.autoresizingMask = [.flexibleWidth, .flexibleHeight]; v.addSubview(o); game.overlay = o; let c = Calls(); c.autoresizingMask = [.flexibleWidth, .flexibleHeight]; v.addSubview(c); c.press = { [weak game] id in game?.cheer(id) }; game.calls = c; game.view = v; PixelArt.dress(v, game.pixel); context.coordinator.attach(v); NotificationCenter.default.addObserver(forName: UIApplication.didReceiveMemoryWarningNotification, object: nil, queue: .main) { [weak game] _ in game?.lighten() }; return v
    }
    func updateUIView(_ v: SCNView, context: Context) {}
}

/// Drag to look around, pinch to zoom, twist to turn, two fingers up and down to tilt.
final class Hands: NSObject, UIGestureRecognizerDelegate {
    let game: Game; private var link: CADisplayLink?, last = 0.0, dragging = false, drawing = false, home = false, two: (CGPoint, CGPoint)?
    init(_ g: Game) { game = g }
    func attach(_ v: SCNView) {
        let pan = UIPanGestureRecognizer(target: self, action: #selector(drag)), pinch = UIPinchGestureRecognizer(target: self, action: #selector(zoom)), twist = UIRotationGestureRecognizer(target: self, action: #selector(turn)), tilt = UIPanGestureRecognizer(target: self, action: #selector(lean)), tap = UITapGestureRecognizer(target: self, action: #selector(press)), long = UILongPressGestureRecognizer(target: self, action: #selector(lift)); long.minimumPressDuration = 0.32; tap.require(toFail: long)
        pan.maximumNumberOfTouches = 1; tilt.minimumNumberOfTouches = 2; tilt.maximumNumberOfTouches = 2; for g in [pan, pinch, twist, tilt, tap, long] as [UIGestureRecognizer] { g.delegate = self; v.addGestureRecognizer(g) }
        let l = CADisplayLink(target: self, selector: #selector(step)); l.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60); l.add(to: .main, forMode: .common); link = l
    }
    func gestureRecognizer(_ a: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith b: UIGestureRecognizer) -> Bool { !(a is UITapGestureRecognizer) && !(b is UITapGestureRecognizer) }
    func gestureRecognizer(_ g: UIGestureRecognizer, shouldReceive t: UITouch) -> Bool { !(t.view is UIButton) }
    @objc private func step(_ l: CADisplayLink) {
        guard let v = game.view, v.bounds.width > 0 else { return }; if !home { home = true; game.world.orbit.home(v.bounds.size); game.world.orbit.jump() }; let dt = last == 0 ? 1 / 60 : l.timestamp - last; last = l.timestamp; game.frame(dt, v.bounds.size)
    }
    @objc private func drag(_ g: UIPanGestureRecognizer) {
        guard game.playing, let v = g.view else { return }; let p = g.location(in: v); switch g.state {
        case _ where game.lifted != nil: g.setTranslation(.zero, in: v)
        case .began: drawing = game.sketching(p, first: true); if drawing { game.world.orbit.glide(0, 0); return }; dragging = game.onPlan(p); game.world.orbit.glide(0, 0); if !dragging { game.follow = false }
        case .changed: if drawing { _ = game.sketching(p, first: false) } else if dragging { game.dragPlan(p) } else { let t = g.translation(in: v); g.setTranslation(.zero, in: v); game.world.orbit.pan(Double(t.x), Double(t.y), Double(v.bounds.height)) }
        case .ended: if drawing { drawing = false; game.finish(); return }; if !dragging { let q = g.velocity(in: v); game.world.orbit.glide(Double(q.x), Double(q.y)) }; dragging = false
        default: dragging = false; if drawing { drawing = false; game.sketch?.a = nil; game.sketch?.b = nil } } }
    @objc private func zoom(_ g: UIPinchGestureRecognizer) { guard game.playing else { return }; game.world.orbit.zoom(Double(g.scale)); g.scale = 1 }
    @objc private func turn(_ g: UIRotationGestureRecognizer) { guard game.playing else { return }; game.world.orbit.alpha += Double(g.rotation); g.rotation = 0; if g.state == .ended || g.state == .cancelled { game.world.orbit.square() } }
    @objc private func lean(_ g: UIPanGestureRecognizer) { guard game.playing, let v = g.view else { return }; let t = g.translation(in: v); g.setTranslation(.zero, in: v); if abs(t.y) > abs(t.x) { game.world.orbit.tilt(Double(-t.y) * 0.004) } }
    /// Hold a finger on somebody to pick them up.
    @objc private func lift(_ g: UILongPressGestureRecognizer) { let p = g.location(in: g.view); switch g.state { case .began: game.lift(p); case .changed: game.finger = p; case .ended, .cancelled, .failed: game.drop(); default: break } }
    @objc private func press(_ g: UITapGestureRecognizer) { game.touch(g.location(in: g.view)) }
}
