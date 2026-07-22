import XCTest
@testable import CodexAudioCore

final class CodexAudioCoreTests: XCTestCase {
    func testInterleavedAndPlanarStereoDownmix() throws {
        XCTAssertEqual(
            try PCMDownmixer.interleaved([1, -1, 0.5, 0.25], channels: 2),
            [0, 0.375]
        )
        XCTAssertEqual(
            try PCMDownmixer.planar([[1, 0.5], [-1, 0.25]]),
            [0, 0.375]
        )
        XCTAssertThrowsError(try PCMDownmixer.interleaved([1, 2, 3], channels: 2))
        XCTAssertThrowsError(try PCMDownmixer.planar([[1], [1, 2]]))
    }

    func testSilenceProducesBoundedZeroFeatures() throws {
        let extractor = try AudioFeatureExtractor()
        let frame = extractor.analyze([Float](repeating: 0, count: 2_048), monotonicMs: 10)
        XCTAssertEqual(frame.bands.count, 64)
        XCTAssertEqual(frame.rms, 0, accuracy: 0.000_001)
        XCTAssertEqual(frame.peak, 0, accuracy: 0.000_001)
        XCTAssertFalse(frame.beat)
        XCTAssertTrue(allValues(frame).allSatisfy { $0.isFinite && $0 >= 0 && $0 <= 1 })
    }

    func testLowMidAndHighTonesDominateExpectedRegions() throws {
        let low = try analyzedTone(frequency: 80)
        let mid = try analyzedTone(frequency: 1_000)
        let high = try analyzedTone(frequency: 8_000)
        XCTAssertGreaterThan(low.bass, max(low.mid, low.treble))
        XCTAssertGreaterThan(mid.mid, max(mid.bass, mid.treble))
        XCTAssertGreaterThan(high.treble, max(high.bass, high.mid))
    }

    func testAttackIsFasterThanReleaseAndBeatIsRefractory() throws {
        let extractor = try AudioFeatureExtractor()
        let tone = sine(frequency: 80, amplitude: 0.7)
        let first = extractor.analyze(tone, monotonicMs: 1_000)
        let second = extractor.analyze(tone, monotonicMs: 1_100)
        let released = extractor.analyze([Float](repeating: 0, count: 2_048), monotonicMs: 1_200)
        XCTAssertGreaterThan(second.rms - first.rms, second.rms - released.rms)
        XCTAssertTrue(first.beat)
        XCTAssertFalse(second.beat)
    }

    func testFeatureProtocolHasExactAggregateOnlyKeys() throws {
        let frame = try analyzedTone(frequency: 440)
        let line = try AudioProtocolEncoder.line(for: frame)
        XCTAssertLessThanOrEqual(line.count - 1, codexAudioMaximumLineBytes)
        XCTAssertEqual(line.last, 0x0A)
        let object = try XCTUnwrap(
            JSONSerialization.jsonObject(with: line.dropLast()) as? [String: Any]
        )
        XCTAssertEqual(Set(object.keys), Set([
            "type", "protocolVersion", "sequence", "monotonicMs", "rms", "peak",
            "bass", "mid", "treble", "beat", "bands",
        ]))
        XCTAssertNil(object["samples"])
        XCTAssertNil(object["pcm"])
        XCTAssertEqual((object["bands"] as? [Any])?.count, 64)
    }

    func testEmissionCadenceRetainsPhaseAcrossAudioCallbacks() {
        var cadence = EmissionCadence(fps: 30)
        let callbackIntervalMs = 1_000.0 * 1_024.0 / 48_000.0
        let emissions = (0..<100).reduce(into: 0) { count, callback in
            if cadence.shouldEmit(at: Double(callback) * callbackIntervalMs) { count += 1 }
        }
        XCTAssertEqual(emissions, 64)
    }

    private func analyzedTone(frequency: Double) throws -> AudioFeatureFrame {
        let extractor = try AudioFeatureExtractor()
        let samples = sine(frequency: frequency, amplitude: 0.7)
        _ = extractor.analyze(samples, monotonicMs: 0)
        _ = extractor.analyze(samples, monotonicMs: 34)
        return extractor.analyze(samples, monotonicMs: 68)
    }

    private func sine(frequency: Double, amplitude: Float) -> [Float] {
        (0..<2_048).map { index in
            amplitude * Float(sin(2 * Double.pi * frequency * Double(index) / 48_000))
        }
    }

    private func allValues(_ frame: AudioFeatureFrame) -> [Float] {
        [frame.rms, frame.peak, frame.bass, frame.mid, frame.treble] + frame.bands
    }
}
