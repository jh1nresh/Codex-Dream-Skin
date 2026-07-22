import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AudioRestartBudget,
  BoundedNdjsonDecoder,
  ManagedAudioHelper,
  createDeterministicAudioFrame,
  normalizeAudioHelperFrame,
  parseArgs,
  remapAudioTransportSequence,
  verifyAudioHelperExecutable,
} from "../scripts/injector.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const injectorSource = await fs.readFile(path.resolve(here, "../scripts/injector.mjs"), "utf8");
const commonSource = await fs.readFile(path.resolve(here, "../scripts/common-macos.sh"), "utf8");
const startSource = await fs.readFile(path.resolve(here, "../scripts/start-dream-skin-macos.sh"), "utf8");
const localLauncherSource = await fs.readFile(
  path.resolve(here, "../scripts/start-local-audio-dream-skin-macos.sh"),
  "utf8",
);
const swiftHelperSource = await fs.readFile(
  path.resolve(
    here,
    "../native/CodexAudioCaptureMac/Sources/CodexAudioCaptureMac/CodexAudioCaptureMac.swift",
  ),
  "utf8",
);
const helperPath = "/private/tmp/codex-audio-helper";
const helperHash = "a".repeat(64);

const parsed = parseArgs([
  "--watch", "--system-audio", "--audio-helper", helperPath,
  "--audio-helper-sha256", helperHash, "--audio-fps", "20",
]);
assert.equal(parsed.systemAudio, true);
assert.equal(parsed.audioFps, 20);
assert.throws(
  () => parseArgs(["--watch", "--synthetic-audio", "--system-audio"]),
  /mutually exclusive/,
);
assert.throws(() => parseArgs(["--system-audio", "--audio-helper", "relative"]), /absolute path/);
assert.throws(
  () => parseArgs(["--once", "--system-audio", "--audio-helper", helperPath,
    "--audio-helper-sha256", helperHash]),
  /watch mode/,
);
assert.throws(() => parseArgs(["--watch", "--audio-fps", "30"]), /requires an audio mode/);

const decoded = [];
const decoder = new BoundedNdjsonDecoder((line) => decoded.push(line));
decoder.push(Buffer.from('{"type":"one"}\r'));
decoder.push(Buffer.from('\n{"type":"two"}\n'));
decoder.finish();
assert.deepEqual(decoded, ['{"type":"one"}', '{"type":"two"}']);

const exact = [];
const exactDecoder = new BoundedNdjsonDecoder((line) => exact.push(line));
exactDecoder.push(Buffer.from(`${"x".repeat(8192)}\n`));
assert.equal(exact[0].length, 8192);
assert.throws(() => {
  const oversized = new BoundedNdjsonDecoder(() => {});
  oversized.push(Buffer.from("x".repeat(8193)));
}, /exceeds 8 KiB/);
assert.throws(() => {
  const unfinished = new BoundedNdjsonDecoder(() => {});
  unfinished.push(Buffer.from("{}"));
  unfinished.finish();
}, /unterminated/);

const ready = normalizeAudioHelperFrame({
  type: "ready", protocolVersion: 1, mode: "system",
  sampleRate: 48000, channels: 2, bandCount: 64,
});
assert.equal(ready.mode, "system");
assert.throws(() => normalizeAudioHelperFrame({ ...ready, samples: [] }), /Invalid/);
const status = normalizeAudioHelperFrame({
  type: "status", protocolVersion: 1, state: "permission_denied",
  recoverable: true, reason: "screen_audio_permission",
});
assert.equal(status.state, "permission_denied");

const localOne = createDeterministicAudioFrame(1);
const localTwo = createDeterministicAudioFrame(2);
assert.equal(remapAudioTransportSequence(localOne, 41).sequence, 41);
assert.equal(remapAudioTransportSequence(localTwo, 42).sequence, 42);
assert.equal(remapAudioTransportSequence(localOne, 43).sequence, 43);

const budget = new AudioRestartBudget({ maximumRestarts: 3, windowMs: 300000, baseDelayMs: 250 });
assert.equal(budget.nextDelay(0), 250);
assert.equal(budget.nextDelay(1), 500);
assert.equal(budget.nextDelay(2), 1000);
assert.equal(budget.nextDelay(3), null);
assert.equal(budget.nextDelay(300003), 250);

const pauseStart = injectorSource.indexOf('if (busy && operation.status === "pausing")');
const pauseStop = injectorSource.indexOf("await stopSystemAudioSource()", pauseStart);
const pauseAck = injectorSource.indexOf("await writeModeAck", pauseStart);
assert.ok(pauseStart >= 0 && pauseStop > pauseStart && pauseAck > pauseStop,
  "System audio must stop before the pause control ACK.");
assert.equal((commonSource.match(/"\$@"/g) || []).length, 2,
  "launchctl and nohup must receive the same variadic argument list.");
assert.match(startSource, /launch_configured_injector_daemon/);
assert.ok(startSource.indexOf("The local audio helper failed") < startSource.indexOf("stop_recorded_injector"),
  "Helper identity must be verified before the existing injector is stopped.");
assert.match(localLauncherSource, /--require-ready-cdp/);
assert.doesNotMatch(localLauncherSource, /--restart-existing|--prompt-restart|install-dream-skin/);
assert.match(localLauncherSource, /CodexAudioCaptureMac\.app/);
assert.match(localLauncherSource, /NSScreenCaptureUsageDescription/);
assert.match(localLauncherSource, /source\.sha256/);
assert.match(localLauncherSource, /hash\.update\("bundle-policy"\)/);
assert.match(localLauncherSource, /start-local-audio-dream-skin-macos\.sh"\)"/);
assert.ok(
  localLauncherSource.indexOf("--permission-check")
    < localLauncherSource.indexOf('"$SCRIPT_DIR/start-dream-skin-macos.sh"'),
  "Permission must be granted before the injector replacement starts.",
);
assert.ok(
  localLauncherSource.indexOf('"$PERMISSION_HELPER" --permission-check')
    < localLauncherSource.indexOf('/bin/mv "$STAGED_APP" "$AUDIO_APP"'),
  "A staged helper must pass permission validation before replacing the stable bundle.",
);
assert.ok(
  localLauncherSource.indexOf('[ -x "$STABLE_START" ]')
    < localLauncherSource.indexOf('REPLACEMENT_ATTEMPTED="true"'),
  "The non-audio rollback launcher must be preflighted before replacement.",
);
assert.match(localLauncherSource, /system audio ready watcher=\$CURRENT_INJECTOR_PID generation=/);
assert.ok(
  swiftHelperSource.indexOf("let parentTimer = installParentMonitor(options.parentPID)")
    < swiftHelperSource.indexOf("try await capture.start()"),
  "Parent loss must be monitored before ScreenCaptureKit startup can stall.",
);

const temporaryRoot = await fs.realpath(
  await fs.mkdtemp(path.join(os.tmpdir(), "dream-skin-audio-helper-test.")),
);
const fakeHelper = path.join(temporaryRoot, "fake-helper");
const deniedHelper = path.join(temporaryRoot, "denied-helper");
const crashHelper = path.join(temporaryRoot, "crash-helper");
const hangingHelper = path.join(temporaryRoot, "hanging-helper");
const malformedHelper = path.join(temporaryRoot, "malformed-helper");
const fakeSource = `#!${process.execPath}\n`
  + `const ready={type:"ready",protocolVersion:1,mode:"system",sampleRate:48000,channels:2,bandCount:64};\n`
  + `const feature=${JSON.stringify(localOne)};\n`
  + `process.stdout.write(JSON.stringify(ready)+"\\n"+JSON.stringify(feature)+"\\n");\n`
  + `process.stdin.resume();process.stdin.on("end",()=>process.exit(0));\n`;
await fs.writeFile(fakeHelper, fakeSource, { mode: 0o700 });
const realHash = createHash("sha256").update(await fs.readFile(fakeHelper)).digest("hex");
const deniedSource = `#!${process.execPath}\n`
  + `const status={type:"status",protocolVersion:1,state:"permission_denied",recoverable:true,reason:"screen_audio_permission"};\n`
  + `process.stdout.write(JSON.stringify(status)+"\\n",()=>process.exit(77));\n`;
await fs.writeFile(deniedHelper, deniedSource, { mode: 0o700 });
const deniedHash = createHash("sha256").update(await fs.readFile(deniedHelper)).digest("hex");
await fs.writeFile(crashHelper, `#!${process.execPath}\nprocess.exit(1);\n`, { mode: 0o700 });
const crashHash = createHash("sha256").update(await fs.readFile(crashHelper)).digest("hex");
await fs.writeFile(
  hangingHelper,
  `#!${process.execPath}\n`
    + `const ready={type:"ready",protocolVersion:1,mode:"system",sampleRate:48000,channels:2,bandCount:64};\n`
    + `process.on("SIGTERM",()=>{process.stdout.write(JSON.stringify(ready)+"\\n");setTimeout(()=>process.exit(0),50);});\n`
    + `process.stdin.resume();setInterval(()=>{},1000);\n`,
  { mode: 0o700 },
);
const hangingHash = createHash("sha256").update(await fs.readFile(hangingHelper)).digest("hex");
await fs.writeFile(
  malformedHelper,
  `#!${process.execPath}\n`
    + `const ready={type:"ready",protocolVersion:1,mode:"system",sampleRate:48000,channels:2,bandCount:64};\n`
    + `process.stdout.write("{}\\n"+JSON.stringify(ready)+"\\n");process.stdin.resume();\n`,
  { mode: 0o700 },
);
const malformedHash = createHash("sha256").update(await fs.readFile(malformedHelper)).digest("hex");

try {
  const identity = await verifyAudioHelperExecutable(fakeHelper, realHash);
  assert.equal(identity.sha256, realHash);
  await assert.rejects(verifyAudioHelperExecutable(fakeHelper, "0".repeat(64)), /hash mismatch/);

  let spawnedPID = null;
  const received = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("fake helper timed out")), 3000);
    const controller = new ManagedAudioHelper({
      helperPath: fakeHelper,
      helperSha256: realHash,
      fps: 30,
      spawnProcess(...args) {
        const child = spawn(...args);
        spawnedPID = child.pid;
        return child;
      },
      onFeature(frame) {
        clearTimeout(timer);
        resolve({ controller, frame });
      },
    });
    controller.start().catch(reject);
  });
  const { controller, frame } = await received;
  assert.equal(frame.sequence, 1);
  assert.equal(controller.readyTimer, null, "The ready deadline must clear after ready.");
  await controller.stop();
  assert.equal(controller.child, null);
  assert.throws(() => process.kill(spawnedPID, 0), /ESRCH/);

  let unavailableCount = 0;
  let releaseUnavailable;
  const deniedUnavailable = new Promise((resolve) => { releaseUnavailable = resolve; });
  const deniedController = new ManagedAudioHelper({
    helperPath: deniedHelper,
    helperSha256: deniedHash,
    fps: 30,
    onUnavailable() {
      unavailableCount += 1;
      releaseUnavailable();
    },
  });
  await deniedController.start();
  await deniedUnavailable;
  await new Promise((resolve) => setTimeout(resolve, 350));
  assert.equal(unavailableCount, 1, "Permission denial must not relaunch the helper.");
  assert.equal(deniedController.terminal, true);
  assert.equal(deniedController.restartTimer, null);
  await deniedController.stop();

  let crashSpawns = 0;
  let releaseExhausted;
  const exhausted = new Promise((resolve, reject) => {
    releaseExhausted = resolve;
    setTimeout(() => reject(new Error("crash budget timed out")), 3000);
  });
  const crashController = new ManagedAudioHelper({
    helperPath: crashHelper,
    helperSha256: crashHash,
    fps: 30,
    restartBudget: new AudioRestartBudget({ baseDelayMs: 1 }),
    spawnProcess(...args) {
      crashSpawns += 1;
      return spawn(...args);
    },
    onExhausted: releaseExhausted,
  });
  await crashController.start();
  await exhausted;
  assert.equal(crashSpawns, 4, "Initial launch plus exactly three automatic restarts are allowed.");
  assert.equal(crashController.terminal, true);
  await crashController.stop();

  let hangingPID = null;
  let hangingReason = null;
  let lateReadyCount = 0;
  let releaseHangingExhausted;
  const hangingExhausted = new Promise((resolve, reject) => {
    releaseHangingExhausted = resolve;
    setTimeout(() => reject(new Error("ready timeout budget timed out")), 3000);
  });
  const hangingController = new ManagedAudioHelper({
    helperPath: hangingHelper,
    helperSha256: hangingHash,
    fps: 30,
    readyTimeoutMs: 20,
    restartBudget: new AudioRestartBudget({ maximumRestarts: 0 }),
    spawnProcess(...args) {
      const child = spawn(...args);
      hangingPID = child.pid;
      return child;
    },
    onReady() { lateReadyCount += 1; },
    onUnavailable(reason) { hangingReason = reason; },
    onExhausted: releaseHangingExhausted,
  });
  await hangingController.start();
  await hangingExhausted;
  assert.equal(hangingReason, "ready_timeout");
  assert.equal(lateReadyCount, 0, "A late ready after timeout must never become active.");
  assert.equal(hangingController.readyTimer, null);
  assert.equal(hangingController.terminal, true);
  assert.throws(() => process.kill(hangingPID, 0), /ESRCH/);
  await hangingController.stop();

  let malformedReadyCount = 0;
  let malformedReason = null;
  let releaseMalformedExhausted;
  const malformedExhausted = new Promise((resolve, reject) => {
    releaseMalformedExhausted = resolve;
    setTimeout(() => reject(new Error("protocol failure budget timed out")), 3000);
  });
  const malformedController = new ManagedAudioHelper({
    helperPath: malformedHelper,
    helperSha256: malformedHash,
    fps: 30,
    restartBudget: new AudioRestartBudget({ maximumRestarts: 0 }),
    onReady() { malformedReadyCount += 1; },
    onUnavailable(reason) { malformedReason = reason; },
    onExhausted: releaseMalformedExhausted,
  });
  await malformedController.start();
  await malformedExhausted;
  assert.equal(malformedReason, "protocol_error");
  assert.equal(malformedReadyCount, 0, "Output after protocol failure must never become active.");
  await malformedController.stop();
} finally {
  await fs.rm(temporaryRoot, { recursive: true, force: true });
}

console.log("PASS: system-audio helper protocol and lifecycle stay bounded and local.");
