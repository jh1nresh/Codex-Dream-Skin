import Accelerate
import Foundation

public enum AudioFeatureExtractorError: Error, Equatable {
    case invalidSampleRate
    case invalidWindowSize
}

public final class AudioFeatureExtractor {
    public let sampleRate: Double
    public let windowSize: Int

    private let dft: vDSP.DiscreteFourierTransform<Float>
    private let hannWindow: [Float]
    private let zeros: [Float]
    private let bandRanges: [Range<Int>]
    private let bandCenters: [Double]
    private var smoothedBands = [Float](repeating: 0, count: codexAudioBandCount)
    private var smoothedRMS: Float = 0
    private var smoothedPeak: Float = 0
    private var adaptiveReference: Float = 0.05
    private var energyAverage: Float = 0
    private var lastBeatMs = -Double.infinity
    private var sequence: UInt64 = 0

    public init(sampleRate: Double = 48_000, windowSize: Int = 2_048) throws {
        guard sampleRate.isFinite, sampleRate >= 8_000, sampleRate <= 192_000 else {
            throw AudioFeatureExtractorError.invalidSampleRate
        }
        guard windowSize >= 256, windowSize.isMultiple(of: 2) else {
            throw AudioFeatureExtractorError.invalidWindowSize
        }
        self.sampleRate = sampleRate
        self.windowSize = windowSize
        self.dft = try vDSP.DiscreteFourierTransform(
            previous: nil,
            count: windowSize,
            direction: .forward,
            transformType: .complexComplex,
            ofType: Float.self
        )
        self.hannWindow = (0..<windowSize).map { index in
            let phase = (2 * Double.pi * Double(index)) / Double(windowSize - 1)
            return Float(0.5 - (0.5 * cos(phase)))
        }
        self.zeros = [Float](repeating: 0, count: windowSize)

        let maximumFrequency = min(20_000, sampleRate / 2)
        let minimumFrequency = 20.0
        var ranges: [Range<Int>] = []
        var centers: [Double] = []
        for band in 0..<codexAudioBandCount {
            let lowerFraction = Double(band) / Double(codexAudioBandCount)
            let upperFraction = Double(band + 1) / Double(codexAudioBandCount)
            let lowerFrequency = minimumFrequency * pow(maximumFrequency / minimumFrequency, lowerFraction)
            let upperFrequency = minimumFrequency * pow(maximumFrequency / minimumFrequency, upperFraction)
            let lowerBin = max(1, Int(floor(lowerFrequency * Double(windowSize) / sampleRate)))
            let upperBin = min(
                (windowSize / 2) + 1,
                max(lowerBin + 1, Int(ceil(upperFrequency * Double(windowSize) / sampleRate)))
            )
            ranges.append(lowerBin..<upperBin)
            centers.append(sqrt(lowerFrequency * upperFrequency))
        }
        self.bandRanges = ranges
        self.bandCenters = centers
    }

    public func analyze(_ input: [Float], monotonicMs: Double) -> AudioFeatureFrame {
        var samples: [Float]
        if input.count >= windowSize {
            samples = Array(input.suffix(windowSize))
        } else {
            samples = [Float](repeating: 0, count: windowSize - input.count) + input
        }
        for index in samples.indices where !samples[index].isFinite { samples[index] = 0 }

        let mean = samples.reduce(0, +) / Float(windowSize)
        var peak: Float = 0
        var squareSum: Float = 0
        var windowed = [Float](repeating: 0, count: windowSize)
        for index in samples.indices {
            let value = samples[index]
            peak = max(peak, abs(value))
            squareSum += value * value
            windowed[index] = (value - mean) * hannWindow[index]
        }
        let rawRMS = sqrt(max(0, squareSum / Float(windowSize)))

        var real = [Float](repeating: 0, count: windowSize)
        var imaginary = [Float](repeating: 0, count: windowSize)
        dft.transform(
            inputReal: windowed,
            inputImaginary: zeros,
            outputReal: &real,
            outputImaginary: &imaginary
        )
        var magnitudes = [Float](repeating: 0, count: (windowSize / 2) + 1)
        let spectrumScale = 2 / Float(windowSize)
        for index in magnitudes.indices {
            magnitudes[index] = hypot(real[index], imaginary[index]) * spectrumScale
        }

        adaptiveReference = max(0.05, max(peak, adaptiveReference * 0.985))
        let gain = min(12, max(0.75, 0.88 / adaptiveReference))
        let normalize: (Float) -> Float = { value in
            min(1, max(0, value * gain))
        }
        let smooth: (Float, Float) -> Float = { previous, target in
            let coefficient: Float = target > previous ? 0.55 : 0.12
            return previous + ((target - previous) * coefficient)
        }

        for band in 0..<codexAudioBandCount {
            let range = bandRanges[band]
            var power: Float = 0
            for index in range {
                let magnitude = magnitudes[index]
                power += magnitude * magnitude
            }
            let energy = sqrt(power / Float(max(1, range.count)))
            smoothedBands[band] = smooth(smoothedBands[band], normalize(energy))
        }
        smoothedRMS = smooth(smoothedRMS, normalize(rawRMS))
        smoothedPeak = smooth(smoothedPeak, normalize(peak))

        func region(_ lower: Double, _ upper: Double) -> Float {
            var maximum: Float = 0
            for (index, center) in bandCenters.enumerated() where center >= lower && center < upper {
                maximum = max(maximum, smoothedBands[index])
            }
            return maximum
        }

        let bass = region(20, 250)
        let mid = region(250, 4_000)
        let treble = region(4_000, min(20_001, sampleRate / 2 + 1))
        let beatThreshold = max(0.08, energyAverage * 1.45)
        let beat = smoothedRMS > beatThreshold && monotonicMs - lastBeatMs >= 250
        if beat { lastBeatMs = monotonicMs }
        energyAverage = energyAverage == 0
            ? smoothedRMS
            : (energyAverage * 0.92) + (smoothedRMS * 0.08)
        sequence &+= 1

        return AudioFeatureFrame(
            sequence: sequence,
            monotonicMs: max(0, monotonicMs.isFinite ? monotonicMs : 0),
            rms: smoothedRMS,
            peak: smoothedPeak,
            bass: bass,
            mid: mid,
            treble: treble,
            beat: beat,
            bands: smoothedBands
        )
    }
}
