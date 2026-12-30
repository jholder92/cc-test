import SwiftUI
import SceneKit
import Bridge

/// Everything on the page: the corners darken in the shaders, so only the menus are left.
struct Whole: View { let game: Game
    var body: some View { ZStack { Color.clear; Group { if game.playing { Hud() } else { Front() } }.id(game.pixel); if let b = game.busy { Waiting(text: b).transition(.opacity) } }.animation(.easeInOut(duration: 0.25), value: game.busy).environment(game) } }

/// Where the page comes in.
@MainActor enum Host {
    static var game: Game!, view = SCNView(), home = false, last = 0.0, drawing = false, dragging = false, down = false, took = [0.0, 0, 0, 0], stage = -1
    static func start(_ w: Double, _ h: Double) {
        LightField.apart = true; UI.resize(w, h); view.frame = CGRect(x: 0, y: 0, width: w, height: h); let g = Game(); game = g; view.scene = g.world.scene; view.pointOfView = g.world.camera; g.overlay = UIView(); let c = Calls(); c.press = { [weak g] id in g?.cheer(id) }; g.calls = c; g.view = view
        UI.start(Whole(game: g))
    }
    static func frame(_ now: Double) {
        let dt = last == 0 ? 1.0 / 60 : min(0.25, now - last); last = now; let a = js_now(); DispatchQueue.pump(0.004); let size = view.bounds.size; if !home { home = true; game.world.orbit.home(size); game.world.orbit.jump() }
        let b = js_now(); game.frame(dt, size); let v = game.playing && game.sim.show?.playing == true ? game.sim.show?.venue : nil, at = v?.wall ?? -1; if at != stage { stage = at; Look.show(v) }; let c = js_now(); if view.scene !== game.world.scene { view.scene = game.world.scene }; view.pointOfView = game.world.camera; view.draw(dt); let d = js_now(); UI.draw(); let e = js_now()
        for (i, v) in [b - a, c - b, d - c, e - d].enumerated() { took[i] += (v * 1000 - took[i]) * 0.1 }
    }
    /// Fingers and mice. 0 down, 1 dragged by, 2 let go at a speed, 3 zoom, 4 turn, 5 tilt, 6 press, 7 held, 8 held and moved, 9 put down.
    static func point(_ k: Int, _ x: Double, _ y: Double, _ u: Double, _ v: Double) {
        guard let g = game else { return }; let p = CGPoint(x: x, y: y); if k == 6 { g.touch(p); return }; guard g.playing else { return }; let o = g.world.orbit
        switch k {
        case 0: down = true; o.glide(0, 0); drawing = g.sketching(p, first: true); if drawing { return }; dragging = g.onPlan(p); if !dragging { g.follow = false }
        case 1: if g.lifted != nil { return }; if drawing { _ = g.sketching(p, first: false) } else if dragging { g.dragPlan(p) } else { o.pan(u, v, Double(view.bounds.height)) }
        case 2: down = false; if drawing { drawing = false; g.finish(); return }; if !dragging { o.glide(u, v) }; dragging = false
        case 3: o.zoom(u)
        case 4: o.alpha += u; if v != 0 { o.square() }
        case 5: o.tilt(u)
        case 7: g.lift(p)
        case 8: g.finger = p
        case 9: g.drop()
        case 10: dragging = false; if drawing { drawing = false; g.sketch?.a = nil; g.sketch?.b = nil }
        default: break }
    }
}
@_expose(wasm, "gym_start") @_cdecl("gym_start") public func gymStart(_ w: Double, _ h: Double) { MainActor.assumeIsolated { Host.start(w, h) } }
@_expose(wasm, "gym_frame") @_cdecl("gym_frame") public func gymFrame(_ now: Double) { MainActor.assumeIsolated { Host.frame(now) } }
@_expose(wasm, "gym_size") @_cdecl("gym_size") public func gymSize(_ w: Double, _ h: Double) { MainActor.assumeIsolated { Host.view.frame = CGRect(x: 0, y: 0, width: w, height: h); UI.resize(w, h) } }
@_expose(wasm, "gym_point") @_cdecl("gym_point") public func gymPoint(_ k: Int32, _ x: Double, _ y: Double, _ u: Double, _ v: Double) { MainActor.assumeIsolated { Host.point(Int(k), x, y, u, v) } }
@_expose(wasm, "gym_ui") @_cdecl("gym_ui") public func gymUI(_ k: Int32, _ key: Double, _ x: Double, _ y: Double, _ s: UnsafeMutablePointer<UInt8>?, _ n: Int32) { let t = s.map { String(decoding: UnsafeBufferPointer(start: $0, count: Int(n)), as: UTF8.self) } ?? ""; MainActor.assumeIsolated { UI.event(Int(k), UInt64(key), x, y, t) } }
@_expose(wasm, "gym_scroll") @_cdecl("gym_scroll") public func gymScroll(_ key: Double, _ y: Double) { MainActor.assumeIsolated { UI.scrolled(UInt64(key), y) } }
@_expose(wasm, "gym_cheer") @_cdecl("gym_cheer") public func gymCheer(_ id: Int32) { MainActor.assumeIsolated { Host.game.calls?.press?(Int(id)) } }
@_expose(wasm, "gym_away") @_cdecl("gym_away") public func gymAway(_ on: Int32) { MainActor.assumeIsolated { guard let g = Host.game else { return }; g.asleep = on != 0; if on != 0 { g.keep(wait: true) } } }
@_expose(wasm, "gym_room") @_cdecl("gym_room") public func gymRoom(_ n: Int32) -> UnsafeMutableRawPointer? { malloc(Int(n)) }
@_expose(wasm, "gym_done") @_cdecl("gym_done") public func gymDone(_ p: UnsafeMutableRawPointer?) { free(p) }
@_expose(wasm, "gym_took") @_cdecl("gym_took") public func gymTook(_ i: Int32) -> Double { MainActor.assumeIsolated { i < 4 ? Host.took[Int(i)] : i == 4 ? Double(Host.view.counts.draws) : i == 5 ? Double(Host.view.counts.things) : i == 6 ? UI.took.0 : UI.took.1 } }
@_expose(wasm, "gym_again") @_cdecl("gym_again") public func gymAgain() { SCNView.casts = 0 }
/// Doors for testing, opened only from the page's console: go straight to a gym, an hour, some weather, a disaster or a show. Answers 1 when it worked.
@_expose(wasm, "gym_try") @_cdecl("gym_try") public func gymTry(_ k: Int32, _ a: Double, _ b: Double) -> Double { MainActor.assumeIsolated { guard let g = Host.game else { return 0 }; let s = g.sim, o = g.world.orbit, n = Int(a)
    switch k {
    case 0: let l = Content.shared.gyms; guard n < l.count else { return 0 }; g.start(name: "", site: l[n].id)
    case 1: s.gym.minute = a
    case 2: if n < Weather.allCases.count { s.gym.life.weather[0] = Weather.allCases[n] }
    case 3: s.gym.unlimited = true; if let e = s.setOff(Disaster.allCases[n]) { print("TRY", e); return 0 }
    case 4: let q = ["pop_act", "open_mic", "comp_night", "film_night"]; guard let d = NightDef.find(q[min(n, 3)]) else { return 0 }; if let e = s.book(d, day: s.gym.day) { print("TRY", e); return 0 }
    case 5: g.watchShow()
    case 6: for _ in 0..<n { s.tick(0.034) }; return s.gym.minute
    case 7: o.x = a; o.z = b; o.follow = nil
    case 8: o.radius = a; o.beta = b
    case 9: o.alpha = a
    case 10: if let t = s.trouble { o.x = t.x; o.z = t.z; return 1 }; return 0
    case 11: s.gym.unlimited = a != 0
    case 12: return Double(s.agents.count)
    case 13: g.facing = false; g.asking = false; g.day = nil; s.finishedDay = nil; g.celebrate = nil; g.paused = false; g.panel = nil
    case 14: return s.show?.playing == true ? 1 : 0
    case 16: let l = s.agents.filter { $0.speed < 0.05 && $0.climb == nil }; guard !l.isEmpty else { return -1 }; let p = l[Int(a) % l.count]; o.x = p.x; o.z = p.z; return p.yaw + 10
    case 17: let l = s.agents.filter { $0.climb.map { !$0.phase.grounded } ?? false }; guard !l.isEmpty else { return -1 }; let p = l[Int(a) % l.count]; o.x = p.x; o.z = p.z; return p.yaw + 10
    case 15: let who = s.agents.first { $0.clip == "pizza0" }; if let a = who { o.x = a.x + sin(a.yaw) * 0.4; o.z = a.z + cos(a.yaw) * 0.4; return a.yaw + 10 }; return -1
    default: return 0 }
    return 1 } }
