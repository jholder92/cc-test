import Foundation
import SwiftUI
import Bridge

/// The game's own files, which the page has fetched and keeps under /app (js/files.ts).
final class Bundle { static let main = Bundle()
    func url(forResource n: String, withExtension e: String) -> URL? { let p = "/app/\(n).\(e)"; return FileManager.default.fileExists(atPath: p) ? URL(fileURLWithPath: p) : nil }
    /// Whether these packs of models have come down yet. Asking starts the ones that haven't.
    static func arrived(_ l: [String]) -> Bool { var ok = true; for n in l where said(n + ".gym", js_need) == 0 { ok = false }; return ok }
    func urls(forResourcesWithExtension e: String, subdirectory: String?) -> [URL]? { [] } }
/// Small things worth remembering between visits.
final class UserDefaults { nonisolated(unsafe) static let standard = UserDefaults(); private var all: [String: Any] = [:]; private let file = URL(fileURLWithPath: "/keep/settings.json")
    private init() { if let d = try? Data(contentsOf: file), let j = try? JSONSerialization.jsonObject(with: d) as? [String: Any] { all = j } }
    private func write() { if let d = try? JSONSerialization.data(withJSONObject: all) { try? d.write(to: file) } }
    func integer(forKey k: String) -> Int { (all[k] as? NSNumber)?.intValue ?? (all[k] as? Int) ?? 0 }; func object(forKey k: String) -> Any? { if let b = all[k] as? Bool { return b }; return all[k] }; func bool(forKey k: String) -> Bool { all[k] as? Bool ?? false }; func string(forKey k: String) -> String? { all[k] as? String }
    func data(forKey k: String) -> Data? { (all[k] as? String).flatMap { Data(base64Encoded: $0) } }
    func set(_ v: Any?, forKey k: String) { if let d = v as? Data { all[k] = d.base64EncodedString() } else { all[k] = v }; write() } }
/// A sound, played by the page.
final class AVAudioPlayer { private let id: Int32; let duration: Double
    init(data: Data) throws { id = data.withUnsafeBytes { js_sound_new($0.baseAddress, Int32($0.count)) }; duration = js_sound_op(id, 0, 0, 0) }
    deinit { _ = js_sound_op(id, 9, 0, 0) }
    var volume: Float = 1 { didSet { _ = js_sound_op(id, 1, Double(volume), 0) } }; var isPlaying: Bool { js_sound_op(id, 2, 0, 0) != 0 }; var currentTime: Double { get { js_sound_op(id, 3, 0, 0) } set { _ = js_sound_op(id, 4, newValue, 0) } }
    @discardableResult func play() -> Bool { _ = js_sound_op(id, 5, 0, 0); return true }; func pause() { _ = js_sound_op(id, 6, 0, 0) }; func stop() { _ = js_sound_op(id, 6, 0, 0) }; @discardableResult func prepareToPlay() -> Bool { true }
    func setVolume(_ v: Float, fadeDuration: Double) { _ = js_sound_op(id, 7, Double(v), fadeDuration) } }
final class AVAudioSession { enum Category { case ambient, playback }; struct Options { static let mixWithOthers = Options() }; static func sharedInstance() -> AVAudioSession { AVAudioSession() }; func setCategory(_ c: Category, options: Options) throws {} }
/// Words for the page's console.
func print(_ l: Any...) { let s = l.map { "\($0)" }.joined(separator: " "); said(s) { js_log($0, $1) } }
extension Data { enum Care { case atomic }; func write(to u: URL, options: Care) throws { try write(to: u) } }
