import Foundation
import Bridge

/// A browser page does one thing at a time. Work that the phone does off to one side waits here, and gets done a little in each picture.
final class DispatchQueue {
    static let main = DispatchQueue(label: "main"); private static let shared = DispatchQueue(label: "shared")
    static func global(qos: DispatchQoS = .default) -> DispatchQueue { shared }
    nonisolated(unsafe) private static var now: [() -> Void] = [], aside: [(DispatchQueue, () -> Void)] = [], timed: [(at: Double, on: DispatchQueue, f: () -> Void)] = []
    init(label: String, qos: DispatchQoS = .default) {}
    func async(execute f: @escaping () -> Void) { if self === DispatchQueue.main { DispatchQueue.now.append(f) } else { DispatchQueue.aside.append((self, f)) } }
    func asyncAfter(deadline: DispatchTime, execute f: @escaping () -> Void) { DispatchQueue.timed.append((deadline.t, self, f)) }
    /// Whatever this one still had to do, and then this.
    func sync<T>(execute f: () throws -> T) rethrows -> T { while let i = DispatchQueue.aside.firstIndex(where: { $0.0 === self }) { DispatchQueue.aside.remove(at: i).1() }; return try f() }
    static func concurrentPerform(iterations: Int, execute f: (Int) -> Void) { for i in 0..<iterations { f(i) } }
    /// Do what's waiting: everything that belongs in this picture, and other things until `spare` seconds are gone.
    static func pump(_ spare: Double) {
        let t = js_now(); for q in timed where q.at <= t { q.on.async(execute: q.f) }; timed.removeAll { $0.at <= t }
        let l = now; now = []; for f in l { f() }; Later.run()
        while !aside.isEmpty { aside.removeFirst().1(); Later.run(); if js_now() - t > spare { break } }
    }
    static var idle: Bool { aside.isEmpty && now.isEmpty }
}
enum DispatchQoS { case background, utility, `default`, userInitiated, userInteractive }
struct DispatchTime { let t: Double; static func now() -> DispatchTime { DispatchTime(t: js_now()) }
    static func + (a: DispatchTime, b: Double) -> DispatchTime { DispatchTime(t: a.t + b) } }

/// The same for Swift's own tasks.
enum Later {
    nonisolated(unsafe) private static var jobs: [UnownedJob] = [], timed: [(Double, UnownedJob)] = []
    typealias Given = @convention(thin) (UnownedJob) -> Void
    typealias GivenLate = @convention(thin) (UInt64, UnownedJob) -> Void
    static func listen() {
        let a: @convention(thin) (UnownedJob, Given) -> Void = { j, _ in Later.jobs.append(j) }, b: @convention(thin) (UInt64, UnownedJob, GivenLate) -> Void = { d, j, _ in Later.timed.append((js_now() + Double(d) / 1e9, j)) }
        swift_task_enqueueGlobal_hook = unsafeBitCast(a, to: UnsafeMutableRawPointer?.self); swift_task_enqueueMainExecutor_hook = unsafeBitCast(a, to: UnsafeMutableRawPointer?.self); swift_task_enqueueGlobalWithDelay_hook = unsafeBitCast(b, to: UnsafeMutableRawPointer?.self)
    }
    static func run() {
        if !timed.isEmpty { let t = js_now(); for q in timed where q.0 <= t { jobs.append(q.1) }; timed.removeAll { $0.0 <= t } }
        var n = 0; while !jobs.isEmpty, n < 200 { let l = jobs; jobs = []; for j in l { MainActor.shared.enqueueNow(j); n += 1 } }
    }
}
extension MainActor { nonisolated func enqueueNow(_ j: UnownedJob) { j.runSynchronously(on: MainActor.sharedUnownedExecutor) } }
