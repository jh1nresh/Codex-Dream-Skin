import CodexAudioCore
import CoreGraphics
import Darwin
import Foundation

private enum TerminationReason {
    case requested
    case outputClosed
    case captureFailed(NSError)
}

private final class ShutdownCoordinator {
    private let lock = NSLock()
    private let semaphore = DispatchSemaphore(value: 0)
    private var reason: TerminationReason?

    func request(_ next: TerminationReason) {
        lock.lock()
        let shouldSignal = reason == nil
        if shouldSignal { reason = next }
        lock.unlock()
        if shouldSignal { semaphore.signal() }
    }

    func wait() -> TerminationReason {
        semaphore.wait()
        lock.lock()
        defer { lock.unlock() }
        return reason ?? .requested
    }
}

private struct Options {
    var fps = 30
    var parentPID: pid_t?
    var permissionCheckOnly = false

    static func parse(_ arguments: [String]) throws -> Options {
        var options = Options()
        var index = 0
        while index < arguments.count {
            switch arguments[index] {
            case "--fps":
                index += 1
                guard index < arguments.count, let fps = Int(arguments[index]), [10, 20, 30].contains(fps) else {
                    throw NSError(domain: "CodexAudioOptions", code: 1)
                }
                options.fps = fps
            case "--parent-pid":
                index += 1
                guard index < arguments.count, let parentPID = Int32(arguments[index]), parentPID > 1 else {
                    throw NSError(domain: "CodexAudioOptions", code: 2)
                }
                options.parentPID = parentPID
            case "--permission-check":
                options.permissionCheckOnly = true
            default:
                throw NSError(domain: "CodexAudioOptions", code: 3)
            }
            index += 1
        }
        return options
    }
}

@main
private struct CodexAudioCaptureMac {
    static func main() async {
        signal(SIGPIPE, SIG_IGN)
        let options: Options
        do {
            options = try Options.parse(Array(CommandLine.arguments.dropFirst()))
        } catch {
            diagnostic("invalid_options")
            exit(64)
        }

        if !options.permissionCheckOnly,
           let expectedParent = options.parentPID,
           getppid() != expectedParent {
            writeStatus(state: "capture_failed", recoverable: false, reason: "parent_identity")
            diagnostic("parent_identity")
            exit(78)
        }
        let parentTimer = installParentMonitor(options.parentPID)

        guard requestCapturePermission() else {
            writeStatus(state: "permission_denied", recoverable: true, reason: "screen_audio_permission")
            diagnostic("permission_denied")
            exit(77)
        }
        if options.permissionCheckOnly {
            writeStatus(state: "permission_granted", recoverable: true, reason: "screen_audio_permission")
            exit(0)
        }

        let shutdown = ShutdownCoordinator()
        let writer = LatestFeatureWriter { shutdown.request(.outputClosed) }
        let capture: SystemAudioCapture
        do {
            capture = try SystemAudioCapture(
                fps: options.fps,
                writer: writer,
                onFatal: { shutdown.request(.captureFailed($0)) }
            )
            try await capture.start()
            try writeControl(AudioReadyFrame(sampleRate: capture.sampleRate, channels: capture.channels))
            capture.beginEmitting()
        } catch {
            let nsError = error as NSError
            if isPermissionDenied(nsError) {
                writeStatus(state: "permission_denied", recoverable: true, reason: "screen_audio_permission")
                diagnostic("permission_denied")
                exit(77)
            }
            writeStatus(state: "capture_failed", recoverable: true, reason: "system_audio_capture")
            diagnostic("capture_failed:\(nsError.code)")
            exit(70)
        }

        let signalSources = installSignalSources(shutdown)
        FileHandle.standardInput.readabilityHandler = { handle in
            if handle.availableData.isEmpty { shutdown.request(.requested) }
        }

        let reason = shutdown.wait()
        FileHandle.standardInput.readabilityHandler = nil
        signalSources.forEach { $0.cancel() }
        parentTimer?.cancel()
        await capture.stop()
        writer.closeAndDrain()

        switch reason {
        case .captureFailed(let error):
            writeStatus(state: "capture_stopped", recoverable: true, reason: "system_audio_capture")
            diagnostic("capture_stopped:\(error.code)")
            exit(70)
        case .outputClosed, .requested:
            exit(0)
        }
    }

    private static func requestCapturePermission() -> Bool {
        CGPreflightScreenCaptureAccess() || CGRequestScreenCaptureAccess()
    }

    private static func isPermissionDenied(_ error: NSError) -> Bool {
        error.code == -3801
    }

    private static func writeControl<T: Encodable>(_ value: T) throws {
        try FileHandle.standardOutput.write(contentsOf: AudioProtocolEncoder.line(for: value))
    }

    private static func writeStatus(state: String, recoverable: Bool, reason: String) {
        try? writeControl(AudioStatusFrame(state: state, recoverable: recoverable, reason: reason))
    }

    private static func diagnostic(_ value: String) {
        guard let data = "\(value)\n".data(using: .utf8) else { return }
        try? FileHandle.standardError.write(contentsOf: data)
    }

    private static func installSignalSources(_ shutdown: ShutdownCoordinator) -> [DispatchSourceSignal] {
        [SIGINT, SIGTERM].map { signalNumber in
            signal(signalNumber, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: signalNumber, queue: .global())
            source.setEventHandler { shutdown.request(.requested) }
            source.resume()
            return source
        }
    }

    private static func installParentMonitor(_ parentPID: pid_t?) -> DispatchSourceTimer? {
        guard let parentPID else { return nil }
        let timer = DispatchSource.makeTimerSource(queue: .global())
        timer.schedule(deadline: .now() + 1, repeating: 1)
        timer.setEventHandler {
            if getppid() != parentPID || kill(parentPID, 0) != 0 {
                diagnostic("parent_lost")
                exit(0)
            }
        }
        timer.resume()
        return timer
    }
}
