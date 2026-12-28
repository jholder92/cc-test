// swift-tools-version:5.9
// Only for testing the game's rules away from a phone: `swift test`. The app itself is ClimbingGym.xcodeproj.
import PackageDescription
let package = Package(name: "GymCore", targets: [.target(name: "GymCore", path: "Core"), .testTarget(name: "GymCoreTests", dependencies: ["GymCore"], path: "Tests")])
