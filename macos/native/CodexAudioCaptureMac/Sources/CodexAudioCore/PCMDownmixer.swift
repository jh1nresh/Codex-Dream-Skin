import Foundation

public enum PCMDownmixError: Error, Equatable {
    case invalidChannelCount
    case invalidInterleavedSampleCount
    case inconsistentPlanarFrameCount
}

public enum PCMDownmixer {
    public static func interleaved(_ samples: [Float], channels: Int) throws -> [Float] {
        guard channels > 0 else { throw PCMDownmixError.invalidChannelCount }
        guard samples.count.isMultiple(of: channels) else {
            throw PCMDownmixError.invalidInterleavedSampleCount
        }
        let frameCount = samples.count / channels
        var mono = [Float](repeating: 0, count: frameCount)
        for frame in 0..<frameCount {
            var sum: Float = 0
            for channel in 0..<channels {
                let value = samples[(frame * channels) + channel]
                sum += value.isFinite ? value : 0
            }
            mono[frame] = sum / Float(channels)
        }
        return mono
    }

    public static func planar(_ channels: [[Float]]) throws -> [Float] {
        guard let first = channels.first, !channels.isEmpty else {
            throw PCMDownmixError.invalidChannelCount
        }
        guard channels.allSatisfy({ $0.count == first.count }) else {
            throw PCMDownmixError.inconsistentPlanarFrameCount
        }
        var mono = [Float](repeating: 0, count: first.count)
        for channel in channels {
            for index in channel.indices {
                mono[index] += channel[index].isFinite ? channel[index] : 0
            }
        }
        let divisor = Float(channels.count)
        for index in mono.indices { mono[index] /= divisor }
        return mono
    }
}
