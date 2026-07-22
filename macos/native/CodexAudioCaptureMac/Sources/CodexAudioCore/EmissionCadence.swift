import Foundation

public struct EmissionCadence {
    private let intervalMs: Double
    private var nextDeadlineMs: Double?

    public init(fps: Int) {
        precondition(fps > 0)
        intervalMs = 1_000 / Double(fps)
    }

    public mutating func shouldEmit(at nowMs: Double) -> Bool {
        guard nowMs.isFinite else { return false }
        guard let deadline = nextDeadlineMs else {
            nextDeadlineMs = nowMs + intervalMs
            return true
        }
        guard nowMs >= deadline else { return false }

        let elapsedIntervals = floor((nowMs - deadline) / intervalMs) + 1
        nextDeadlineMs = deadline + elapsedIntervals * intervalMs
        return true
    }
}
