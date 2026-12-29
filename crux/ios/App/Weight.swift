import Foundation
import os
import Metal

/// How much memory the game is using. iOS closes anything that uses too much, without a word.
enum Weight {
    /// In megabytes, counted the way iOS counts it.
    static var now: Int {
        var i = task_vm_info_data_t(), n = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        let ok = withUnsafeMutablePointer(to: &i) { p in p.withMemoryRebound(to: integer_t.self, capacity: Int(n)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &n) } }
        return ok == KERN_SUCCESS ? Int(i.phys_footprint / 1_048_576) : 0
    }
    /// What's left before iOS steps in, or nothing in the simulator, which has no limit.
    static var left: Int { Int(os_proc_available_memory() / 1_048_576) }
    /// How much of it belongs to the graphics chip: pictures, shapes and whatever is being drawn into.
    static var chip: Int { Int((Look.device?.currentAllocatedSize ?? 0) / 1_048_576) }
    static func line(_ g: Game) -> String { "\(now) MB used (\(chip) for graphics), \(left) MB left, \(g.world.address), day \(g.sim.gym.day + 1), \(g.world.crowd) people, \(g.world.nearby) in detail" }
}
