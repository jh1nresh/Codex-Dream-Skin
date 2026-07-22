# Codex Audio Capture for macOS

This local Swift helper uses ScreenCaptureKit to analyze the Mac's system mix,
including Spotify and YouTube playback. Raw PCM stays inside the helper's
memory. Stdout contains only protocol-v1 aggregate energy values and 64
normalized frequency bands; it does not contain microphone audio, recordings,
track metadata, URLs, or listening history.

Run the repository-only launcher:

```bash
./macos/Start\ Local\ Audio\ Dream\ Skin.command
```

The launcher requires an already-running, verified Dream Skin CDP session. It
packages the helper in a fixed local app bundle with
`NSScreenCaptureUsageDescription`, asks before requesting Screen & System Audio
Recording permission, and only then replaces the recorded injector. The signed
bundle is reused while its Swift sources and launcher bundle policy are
unchanged, so an ad-hoc development build does not needlessly change its
permission identity. Normal Pause, Start, or theme-switch actions stop
local-audio mode and return to the installed non-audio injector.

Logic tests do not request permission:

```bash
swift test --package-path macos/native/CodexAudioCaptureMac
```
