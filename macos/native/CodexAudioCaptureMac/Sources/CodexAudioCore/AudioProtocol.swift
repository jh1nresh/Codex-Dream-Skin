import Foundation

public let codexAudioProtocolVersion = 1
public let codexAudioBandCount = 64
public let codexAudioMaximumLineBytes = 8 * 1024

public struct AudioReadyFrame: Encodable, Equatable {
    public let type = "ready"
    public let protocolVersion = codexAudioProtocolVersion
    public let mode = "system"
    public let sampleRate: Int
    public let channels: Int
    public let bandCount = codexAudioBandCount

    public init(sampleRate: Int, channels: Int) {
        self.sampleRate = sampleRate
        self.channels = channels
    }
}

public struct AudioFeatureFrame: Encodable, Equatable {
    public let type = "features"
    public let protocolVersion = codexAudioProtocolVersion
    public let sequence: UInt64
    public let monotonicMs: Double
    public let rms: Float
    public let peak: Float
    public let bass: Float
    public let mid: Float
    public let treble: Float
    public let beat: Bool
    public let bands: [Float]

    public init(
        sequence: UInt64,
        monotonicMs: Double,
        rms: Float,
        peak: Float,
        bass: Float,
        mid: Float,
        treble: Float,
        beat: Bool,
        bands: [Float]
    ) {
        self.sequence = sequence
        self.monotonicMs = monotonicMs
        self.rms = rms
        self.peak = peak
        self.bass = bass
        self.mid = mid
        self.treble = treble
        self.beat = beat
        self.bands = bands
    }
}

public struct AudioStatusFrame: Encodable, Equatable {
    public let type = "status"
    public let protocolVersion = codexAudioProtocolVersion
    public let state: String
    public let recoverable: Bool
    public let reason: String

    public init(state: String, recoverable: Bool, reason: String) {
        self.state = state
        self.recoverable = recoverable
        self.reason = reason
    }
}

public enum AudioProtocolEncodingError: Error, Equatable {
    case lineTooLarge(Int)
}

public enum AudioProtocolEncoder {
    public static func line<T: Encodable>(for value: T) throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        var data = try encoder.encode(value)
        guard data.count <= codexAudioMaximumLineBytes else {
            throw AudioProtocolEncodingError.lineTooLarge(data.count)
        }
        data.append(0x0A)
        return data
    }
}
