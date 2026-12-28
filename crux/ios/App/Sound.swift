import AVFoundation
import UIKit

/// Every sound in the game is worked out from scratch when it opens; there are no recordings.
final class Sound {
    var on = true; private let engine = AVAudioEngine(), format = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 1)!; private var players: [AVAudioPlayerNode] = [], next = 0, kept: [String: AVAudioPCMBuffer] = [:], last: [String: Double] = [:], ready = false
    init() {
        for _ in 0..<8 { let p = AVAudioPlayerNode(); engine.attach(p); engine.connect(p, to: engine.mainMixerNode, format: format); players.append(p) }
        func note(_ f: Double, _ at: Double, _ long: Double, _ loud: Double, soft: Double = 0.012, ring: [(Double, Double)] = [(1, 1), (2, 0.3), (3, 0.1)]) -> (Double) -> Double { return { t in let q = t - at; if q < 0 || q > long * 5 { return 0 }; var v = 0.0; for (k, much) in ring { let w: Double = 2 * Double.pi * f * k * q; v += sin(w) * much }; let shape: Double = exp(-q / long) * min(1, q / soft); return v * shape * loud } }
        func hiss(_ at: Double, _ long: Double, _ loud: Double, _ dull: Double) -> (Double) -> Double { var d = Dice(Int(at * 1000) + 9), low = 0.0; return { t in let q = t - at; if q < 0 { return 0 }; low += (d.range(-1, 1) - low) * dull; let shape: Double = exp(-q / long) * min(1, q / 0.003); return low * shape * loud } }
        make("tap", 0.09, [note(620, 0, 0.018, 0.16, soft: 0.002)])
        make("till", 0.8, [note(1318, 0, 0.12, 0.12), note(1760, 0.07, 0.2, 0.12)])
        make("join", 1.4, [note(659, 0, 0.2, 0.13), note(784, 0.1, 0.2, 0.13), note(1047, 0.2, 0.32, 0.15)])
        make("goal", 1.6, [note(523, 0, 0.22, 0.13), note(784, 0.12, 0.25, 0.13), note(988, 0.24, 0.35, 0.12)])
        make("star", 2.6, [note(523, 0, 0.4, 0.12), note(659, 0.13, 0.4, 0.12), note(784, 0.26, 0.4, 0.12), note(1047, 0.39, 0.7, 0.15), note(1319, 0.52, 0.7, 0.08)])
        make("day", 2.2, [note(392, 0, 0.5, 0.12), note(494, 0.16, 0.5, 0.1), note(587, 0.32, 0.7, 0.11)])
        make("build", 0.5, [note(150, 0, 0.05, 0.4, soft: 0.002), hiss(0, 0.03, 0.5, 0.3), note(190, 0.12, 0.05, 0.3, soft: 0.002), hiss(0.12, 0.025, 0.4, 0.3)])
        make("thud", 0.5, [note(72, 0, 0.09, 0.5, soft: 0.004, ring: [(1, 1), (1.6, 0.3)]), hiss(0, 0.05, 0.6, 0.06)])
        make("grip", 0.12, [hiss(0, 0.02, 0.16, 0.25)])
        // a few friendly claps rather than a crowd
        var d = Dice(3); make("cheer", 1.3, (0..<13).map { i in let at: Double = 0.05 + Double(i) * 0.075 + d.range(0, 0.04); return hiss(at, 0.011, 0.42, 0.45) })
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: .mixWithOthers); start()
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in self?.start() }
        NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { [weak self] _ in self?.start() }
    }
    private func start() { try? AVAudioSession.sharedInstance().setActive(true); engine.mainMixerNode.outputVolume = 0.9; do { try engine.start(); ready = true; players.forEach { $0.play() } } catch { ready = false } }
    private func make(_ n: String, _ secs: Double, _ parts: [(Double) -> Double]) { let c = AVAudioFrameCount(secs * 44100); guard let b = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: c), let o = b.floatChannelData?[0] else { return }; b.frameLength = c; for i in 0..<Int(c) { let t = Double(i) / 44100, fade = min(1, (secs - t) / 0.02); o[i] = Float(clamp(parts.reduce(0) { $0 + $1(t) } * fade, -0.95, 0.95)) }; kept[n] = b }
    func play(_ n: String, away: Double = 0) {
        guard on, ready, engine.isRunning, let b = kept[n] else { return }; let now = CACurrentMediaTime(), quiet = Float(clamp(1 / (1 + away * 0.07), 0, 1)); if now - (last[n] ?? 0) < (away > 0 ? 0.12 : 0.03) { return }; last[n] = now
        let p = players[next]; next = (next + 1) % players.count; p.stop(); p.volume = quiet; p.scheduleBuffer(b, at: nil); p.play()
    }
}
