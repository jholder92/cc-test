import XCTest

final class PlayTests: XCTestCase {
    var app: XCUIApplication!
    override func setUp() { continueAfterFailure = true; app = XCUIApplication() }
    func shot(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    func press(_ id: String, _ wait: Double = 1.2) { let b = app.buttons[id].firstMatch; if b.waitForExistence(timeout: 12) { b.tap() } else { XCTFail("no button: \(id)"); shot("missing-\(id)") }; Thread.sleep(forTimeInterval: wait) }
    func start() { app.launch(); XCTAssertTrue(app.buttons["new"].waitForExistence(timeout: 90)); Thread.sleep(forTimeInterval: 4); shot("01-front"); press("new"); press("open", 3) }

    func testPlay() {
        start(); shot("02-gym"); press("speed"); press("speed"); Thread.sleep(forTimeInterval: 45); shot("03-busy")
        let g = app.otherElements["gym"].firstMatch.exists ? app.otherElements["gym"].firstMatch : app.windows.firstMatch
        g.pinch(withScale: 2.6, velocity: 2); Thread.sleep(forTimeInterval: 2); shot("04-close"); g.swipeDown(); Thread.sleep(forTimeInterval: 8); shot("05-closer"); g.pinch(withScale: 2.4, velocity: 2); Thread.sleep(forTimeInterval: 3); shot("06-people"); Thread.sleep(forTimeInterval: 6); shot("07-people")
        press("dock-build", 5); shot("08-build"); press("build-b_slab", 2); shot("09-place"); press("place", 3); shot("10-built")
        for p in ["team", "grow", "wants", "goals", "nights", "settings"] { press("dock-\(p)", 2); shot("11-\(p)"); press("close", 0.6) }
        press("money", 2); shot("12-money"); press("close", 0.6)
        g.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); Thread.sleep(forTimeInterval: 1.5); shot("13-tapped"); if app.buttons["close"].firstMatch.exists { press("close", 0.6) }
        press("dock-settings", 1); app.swipeUp(); press("quit", 3); shot("14-front-again"); XCTAssertTrue(app.buttons["resume"].waitForExistence(timeout: 5)); press("resume", 3); shot("15-resumed")
    }
    func testSideways() { start(); XCUIDevice.shared.orientation = .landscapeLeft; Thread.sleep(forTimeInterval: 3); press("speed"); press("speed"); Thread.sleep(forTimeInterval: 20); shot("20-wide"); press("dock-goals", 2); shot("21-wide-goals"); press("close", 0.6); press("dock-build", 4); shot("22-wide-build"); XCUIDevice.shared.orientation = .portrait }
}
