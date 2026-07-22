import CodexAudioCore
import Foundation

final class LatestFeatureWriter {
    private let handle: FileHandle
    private let queue = DispatchQueue(label: "codex-audio.protocol-writer")
    private let lock = NSLock()
    private let group = DispatchGroup()
    private let onFailure: () -> Void
    private var writing = false
    private var pending: Data?
    private var closed = false

    init(handle: FileHandle = .standardOutput, onFailure: @escaping () -> Void) {
        self.handle = handle
        self.onFailure = onFailure
    }

    func offer(_ frame: AudioFeatureFrame) {
        guard let data = try? AudioProtocolEncoder.line(for: frame) else {
            onFailure()
            return
        }
        lock.lock()
        guard !closed else {
            lock.unlock()
            return
        }
        if writing {
            pending = data
            lock.unlock()
            return
        }
        writing = true
        group.enter()
        lock.unlock()
        queue.async { [weak self] in self?.writeLoop(startingWith: data) }
    }

    func closeAndDrain(timeout: TimeInterval = 2) {
        lock.lock()
        closed = true
        lock.unlock()
        _ = group.wait(timeout: .now() + timeout)
    }

    private func writeLoop(startingWith first: Data) {
        var current: Data? = first
        while let data = current {
            do {
                try handle.write(contentsOf: data)
            } catch {
                lock.lock()
                pending = nil
                writing = false
                lock.unlock()
                group.leave()
                onFailure()
                return
            }
            lock.lock()
            current = pending
            pending = nil
            if current == nil { writing = false }
            lock.unlock()
        }
        group.leave()
    }
}
