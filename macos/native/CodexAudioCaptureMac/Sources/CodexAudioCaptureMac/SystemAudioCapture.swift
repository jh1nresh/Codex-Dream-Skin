import AudioToolbox
import CodexAudioCore
import CoreMedia
import Foundation
import ScreenCaptureKit

enum SystemAudioCaptureError: Error {
    case noDisplay
    case unsupportedAudioFormat
    case invalidAudioBuffer
}

final class SystemAudioCapture: NSObject, SCStreamOutput, SCStreamDelegate {
    let sampleRate = 48_000
    let channels = 2

    private let writer: LatestFeatureWriter
    private let onFatal: (NSError) -> Void
    private let audioQueue = DispatchQueue(label: "codex-audio.capture", qos: .userInitiated)
    private let failureLock = NSLock()
    private var stream: SCStream?
    private var acceptingAudio = false
    private var stopping = false
    private var failureReported = false
    private var samples: [Float] = []
    private var cadence: EmissionCadence
    private let extractor: AudioFeatureExtractor

    init(fps: Int, writer: LatestFeatureWriter, onFatal: @escaping (NSError) -> Void) throws {
        self.writer = writer
        self.onFatal = onFatal
        self.cadence = EmissionCadence(fps: fps)
        self.extractor = try AudioFeatureExtractor(sampleRate: 48_000, windowSize: 2_048)
        super.init()
    }

    func start() async throws {
        let content = try await SCShareableContent.current
        guard let display = content.displays.first else { throw SystemAudioCaptureError.noDisplay }

        let filter = SCContentFilter(display: display, excludingWindows: [])
        let configuration = SCStreamConfiguration()
        configuration.width = 2
        configuration.height = 2
        configuration.minimumFrameInterval = CMTime(value: 1, timescale: 1)
        configuration.queueDepth = 3
        configuration.showsCursor = false
        configuration.capturesAudio = true
        configuration.sampleRate = sampleRate
        configuration.channelCount = channels
        configuration.excludesCurrentProcessAudio = true
        if #available(macOS 15, *) { configuration.captureMicrophone = false }

        let nextStream = SCStream(filter: filter, configuration: configuration, delegate: self)
        try nextStream.addStreamOutput(self, type: .audio, sampleHandlerQueue: audioQueue)
        stream = nextStream
        try await nextStream.startCapture()
    }

    func beginEmitting() {
        audioQueue.async { [weak self] in self?.acceptingAudio = true }
    }

    func stop() async {
        markStopping()
        audioQueue.sync { acceptingAudio = false }
        guard let stream else { return }
        try? await stream.stopCapture()
        try? stream.removeStreamOutput(self, type: .audio)
        self.stream = nil
        samples.removeAll(keepingCapacity: false)
    }

    private func markStopping() {
        failureLock.lock()
        stopping = true
        failureLock.unlock()
    }

    func stream(
        _ stream: SCStream,
        didOutputSampleBuffer sampleBuffer: CMSampleBuffer,
        of type: SCStreamOutputType
    ) {
        guard type == .audio, acceptingAudio, sampleBuffer.isValid, sampleBuffer.dataReadiness == .ready else {
            return
        }
        do {
            let mono = try decodeFloatPCM(sampleBuffer)
            guard !mono.isEmpty else { return }
            samples.append(contentsOf: mono)
            let maximumRetainedSamples = extractor.windowSize * 2
            if samples.count > maximumRetainedSamples {
                samples.removeFirst(samples.count - maximumRetainedSamples)
            }
            guard samples.count >= extractor.windowSize else { return }
            let nowMs = ProcessInfo.processInfo.systemUptime * 1_000
            guard cadence.shouldEmit(at: nowMs) else { return }
            writer.offer(extractor.analyze(samples, monotonicMs: nowMs))
        } catch {
            reportFatal(error as NSError)
        }
    }

    func stream(_ stream: SCStream, didStopWithError error: Error) {
        reportFatal(error as NSError)
    }

    private func reportFatal(_ error: NSError) {
        failureLock.lock()
        let shouldReport = !stopping && !failureReported
        if shouldReport { failureReported = true }
        failureLock.unlock()
        if shouldReport { onFatal(error) }
    }

    private func decodeFloatPCM(_ sampleBuffer: CMSampleBuffer) throws -> [Float] {
        guard let formatDescription = sampleBuffer.formatDescription,
              let descriptionPointer = CMAudioFormatDescriptionGetStreamBasicDescription(formatDescription)
        else { throw SystemAudioCaptureError.unsupportedAudioFormat }
        let description = descriptionPointer.pointee
        let flags = description.mFormatFlags
        guard description.mFormatID == kAudioFormatLinearPCM,
              description.mBitsPerChannel == 32,
              flags & kAudioFormatFlagIsFloat != 0,
              flags & kAudioFormatFlagIsPacked != 0,
              flags & kAudioFormatFlagIsBigEndian == 0
        else { throw SystemAudioCaptureError.unsupportedAudioFormat }

        var requiredSize = 0
        _ = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
            sampleBuffer,
            bufferListSizeNeededOut: &requiredSize,
            bufferListOut: nil,
            bufferListSize: 0,
            blockBufferAllocator: kCFAllocatorDefault,
            blockBufferMemoryAllocator: kCFAllocatorDefault,
            flags: UInt32(kCMSampleBufferFlag_AudioBufferList_Assure16ByteAlignment),
            blockBufferOut: nil
        )
        guard requiredSize >= MemoryLayout<AudioBufferList>.size,
              requiredSize <= 64 * 1024
        else { throw SystemAudioCaptureError.invalidAudioBuffer }

        let rawList = UnsafeMutableRawPointer.allocate(byteCount: requiredSize, alignment: 16)
        defer { rawList.deallocate() }
        let audioBufferList = rawList.bindMemory(to: AudioBufferList.self, capacity: 1)
        var retainedBlockBuffer: CMBlockBuffer?
        let status = CMSampleBufferGetAudioBufferListWithRetainedBlockBuffer(
            sampleBuffer,
            bufferListSizeNeededOut: nil,
            bufferListOut: audioBufferList,
            bufferListSize: requiredSize,
            blockBufferAllocator: kCFAllocatorDefault,
            blockBufferMemoryAllocator: kCFAllocatorDefault,
            flags: UInt32(kCMSampleBufferFlag_AudioBufferList_Assure16ByteAlignment),
            blockBufferOut: &retainedBlockBuffer
        )
        guard status == noErr else { throw SystemAudioCaptureError.invalidAudioBuffer }
        defer { withExtendedLifetime(retainedBlockBuffer) {} }

        let frameCount = sampleBuffer.numSamples
        guard frameCount > 0, frameCount <= sampleRate else {
            throw SystemAudioCaptureError.invalidAudioBuffer
        }
        let buffers = UnsafeMutableAudioBufferListPointer(audioBufferList)
        let channelCount = Int(description.mChannelsPerFrame)
        guard channelCount > 0, channelCount <= 8 else {
            throw SystemAudioCaptureError.unsupportedAudioFormat
        }

        let nonInterleaved = flags & kAudioFormatFlagIsNonInterleaved != 0
        if nonInterleaved {
            guard Int(description.mBytesPerFrame) == MemoryLayout<Float>.size else {
                throw SystemAudioCaptureError.unsupportedAudioFormat
            }
            guard buffers.count >= channelCount else { throw SystemAudioCaptureError.invalidAudioBuffer }
            var planes: [[Float]] = []
            planes.reserveCapacity(channelCount)
            for index in 0..<channelCount {
                let buffer = buffers[index]
                guard let data = buffer.mData,
                      Int(buffer.mDataByteSize) >= frameCount * MemoryLayout<Float>.size
                else { throw SystemAudioCaptureError.invalidAudioBuffer }
                let pointer = data.assumingMemoryBound(to: Float.self)
                planes.append(Array(UnsafeBufferPointer(start: pointer, count: frameCount)))
            }
            return try PCMDownmixer.planar(planes)
        }

        guard Int(description.mBytesPerFrame) == MemoryLayout<Float>.size * channelCount else {
            throw SystemAudioCaptureError.unsupportedAudioFormat
        }
        guard buffers.count == 1, let data = buffers[0].mData else {
            throw SystemAudioCaptureError.invalidAudioBuffer
        }
        let sampleCount = frameCount * channelCount
        guard Int(buffers[0].mDataByteSize) >= sampleCount * MemoryLayout<Float>.size else {
            throw SystemAudioCaptureError.invalidAudioBuffer
        }
        let pointer = data.assumingMemoryBound(to: Float.self)
        return try PCMDownmixer.interleaved(
            Array(UnsafeBufferPointer(start: pointer, count: sampleCount)),
            channels: channelCount
        )
    }
}
