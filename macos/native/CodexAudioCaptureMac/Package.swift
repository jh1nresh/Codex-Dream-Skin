// swift-tools-version: 5.9

import PackageDescription

let package = Package(
    name: "CodexAudioCaptureMac",
    platforms: [.macOS(.v13)],
    products: [
        .executable(
            name: "codex-audio-capture-mac",
            targets: ["CodexAudioCaptureMac"]
        ),
    ],
    targets: [
        .target(
            name: "CodexAudioCore",
            linkerSettings: [.linkedFramework("Accelerate")]
        ),
        .executableTarget(
            name: "CodexAudioCaptureMac",
            dependencies: ["CodexAudioCore"],
            linkerSettings: [
                .linkedFramework("AudioToolbox"),
                .linkedFramework("CoreGraphics"),
                .linkedFramework("CoreMedia"),
                .linkedFramework("ScreenCaptureKit"),
            ]
        ),
        .testTarget(
            name: "CodexAudioCoreTests",
            dependencies: ["CodexAudioCore"]
        ),
    ]
)
