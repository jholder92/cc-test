import XCTest

final class PlayTests: XCTestCase {
    func shot(_ name: String) { let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) }
    func testOpens() { let app = XCUIApplication(); app.launch(); sleep(3); shot("open") }
}
