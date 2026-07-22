#!/bin/bash

set -Eeuo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"

FPS=30
while [ "$#" -gt 0 ]; do
  case "$1" in
    --fps) FPS="${2:-}"; shift 2 ;;
    *) fail "Unknown local-audio argument: $1" ;;
  esac
done
case "$FPS" in 10|20|30) ;; *) fail "Audio FPS must be 10, 20, or 30." ;; esac

ensure_state_root
discover_codex_app
require_signed_node_runtime
verify_macos_app_signature quick
[ -f "$STATE_PATH" ] || fail "Apply the normal Dream Skin once before enabling local audio."
PORT="$(state_field port)" || fail "Could not read the existing Dream Skin port."
case "$PORT" in ''|*[!0-9]*) fail "The saved Dream Skin port is invalid." ;; esac
verified_cdp_endpoint "$PORT" \
  || fail "ChatGPT must already be running on its verified local Dream Skin endpoint. This launcher will not open or restart it."

PACKAGE_ROOT="$PROJECT_ROOT/native/CodexAudioCaptureMac"
[ -f "$PACKAGE_ROOT/Package.swift" ] || fail "The local Swift audio package is missing."
STABLE_START="$INSTALL_ROOT/scripts/start-dream-skin-macos.sh"
[ -x "$STABLE_START" ] \
  || fail "The installed non-audio Dream Skin launcher is required as the rollback path. Reinstall Dream Skin first."
AUDIO_ROOT="$STATE_ROOT/audio"
AUDIO_APP="$AUDIO_ROOT/CodexAudioCaptureMac.app"
STABLE_HELPER="$AUDIO_APP/Contents/MacOS/codex-audio-capture-mac"
FINGERPRINT_PATH="$AUDIO_ROOT/source.sha256"
/bin/mkdir -p "$AUDIO_ROOT"
/bin/chmod 700 "$AUDIO_ROOT"
SOURCE_FINGERPRINT="$("$NODE" -e '
  const crypto = require("node:crypto");
  const fs = require("node:fs");
  const path = require("node:path");
  const [root, bundlePolicy] = process.argv.slice(1);
  const files = [path.join(root, "Package.swift")];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const candidate = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(candidate);
      else if (entry.isFile() && entry.name.endsWith(".swift")) files.push(candidate);
    }
  };
  walk(path.join(root, "Sources"));
  const hash = crypto.createHash("sha256");
  for (const file of files.sort()) {
    hash.update(path.relative(root, file));
    hash.update(fs.readFileSync(file));
  }
  hash.update("bundle-policy");
  hash.update(fs.readFileSync(bundlePolicy));
  process.stdout.write(hash.digest("hex"));
' "$PACKAGE_ROOT" "$SCRIPT_DIR/start-local-audio-dream-skin-macos.sh")"
REUSE_AUDIO_APP="false"
if [ -x "$STABLE_HELPER" ] && [ -f "$FINGERPRINT_PATH" ] \
  && [ "$(/bin/cat "$FINGERPRINT_PATH")" = "$SOURCE_FINGERPRINT" ] \
  && /usr/bin/codesign --verify --deep --strict "$AUDIO_APP" >/dev/null 2>&1; then
  REUSE_AUDIO_APP="true"
else
  printf 'Building the local system-audio helper…\n'
  /usr/bin/xcrun swift build --package-path "$PACKAGE_ROOT" -c release
  BIN_PATH="$(/usr/bin/xcrun swift build --package-path "$PACKAGE_ROOT" -c release --show-bin-path)"
  BUILT_HELPER="$BIN_PATH/codex-audio-capture-mac"
  [ -x "$BUILT_HELPER" ] || fail "The release audio helper was not produced."
fi

if ! /usr/bin/osascript <<'APPLESCRIPT' >/dev/null
display dialog "這個本機功能會分析 Spotify、YouTube 與其他系統播放聲音，只輸出音量與 64 段頻譜特徵。它不使用麥克風、不錄音、不保存或上傳原始音訊。接下來 macOS 可能要求「螢幕與系統音訊錄製」權限。" buttons {"取消", "繼續"} default button "繼續" cancel button "取消" with title "啟用 Dream Skin 音訊連動"
APPLESCRIPT
then
  printf 'Local system audio was not enabled; the existing injector is unchanged.\n'
  exit 0
fi

STAGED_APP_ROOT=""
STAGED_APP=""
SWAP_BACKUP_ROOT=""
FINGERPRINT_TEMP=""
OLD_AUDIO_APP_MOVED="false"
OLD_FINGERPRINT_MOVED="false"
NEW_AUDIO_APP_INSTALLED="false"
NEW_FINGERPRINT_INSTALLED="false"
AUDIO_SWAP_COMMITTED="false"
AUDIO_SWAP_ROLLED_BACK="false"
REPLACEMENT_ATTEMPTED="false"

restore_audio_bundle() {
  local restore_code=0
  if [ "$NEW_FINGERPRINT_INSTALLED" = "true" ]; then
    /bin/rm -f "$FINGERPRINT_PATH" || restore_code=1
    NEW_FINGERPRINT_INSTALLED="false"
  fi
  if [ "$OLD_FINGERPRINT_MOVED" = "true" ]; then
    /bin/mv "$SWAP_BACKUP_ROOT/source.sha256" "$FINGERPRINT_PATH" || restore_code=1
    OLD_FINGERPRINT_MOVED="false"
  fi
  if [ "$NEW_AUDIO_APP_INSTALLED" = "true" ]; then
    /bin/rm -rf "$AUDIO_APP" || restore_code=1
    NEW_AUDIO_APP_INSTALLED="false"
  fi
  if [ "$OLD_AUDIO_APP_MOVED" = "true" ]; then
    /bin/mv "$SWAP_BACKUP_ROOT/CodexAudioCaptureMac.app" "$AUDIO_APP" || restore_code=1
    OLD_AUDIO_APP_MOVED="false"
  fi
  if [ "$restore_code" -eq 0 ]; then AUDIO_SWAP_ROLLED_BACK="true"; fi
  return "$restore_code"
}

cleanup_local_audio_artifacts() {
  [ -z "${FINGERPRINT_TEMP:-}" ] || /bin/rm -f "$FINGERPRINT_TEMP"
  [ -z "${PERMISSION_RESULT:-}" ] || /bin/rm -f "$PERMISSION_RESULT"
  if [ "$AUDIO_SWAP_COMMITTED" != "true" ] \
    && [ "$AUDIO_SWAP_ROLLED_BACK" != "true" ] \
    && [ "$REPLACEMENT_ATTEMPTED" != "true" ]; then
    restore_audio_bundle >/dev/null 2>&1 || true
  fi
  [ -z "${STAGED_APP_ROOT:-}" ] || /bin/rm -rf "$STAGED_APP_ROOT"
  if [ "$AUDIO_SWAP_COMMITTED" = "true" ] || [ "$AUDIO_SWAP_ROLLED_BACK" = "true" ]; then
    [ -z "${SWAP_BACKUP_ROOT:-}" ] || /bin/rm -rf "$SWAP_BACKUP_ROOT"
  fi
}
trap cleanup_local_audio_artifacts EXIT

PERMISSION_HELPER="$STABLE_HELPER"
if [ "$REUSE_AUDIO_APP" != "true" ]; then
  STAGED_APP_ROOT="$(/usr/bin/mktemp -d "$AUDIO_ROOT/.codex-audio-app.XXXXXX")"
  STAGED_APP="$STAGED_APP_ROOT/CodexAudioCaptureMac.app"
  STAGED_CONTENTS="$STAGED_APP/Contents"
  STAGED_MACOS="$STAGED_CONTENTS/MacOS"
  STAGED_INFO="$STAGED_CONTENTS/Info.plist"
  /bin/mkdir -p "$STAGED_MACOS"
  /bin/cp "$BUILT_HELPER" "$STAGED_MACOS/codex-audio-capture-mac"
  /bin/chmod 700 "$STAGED_APP_ROOT" "$STAGED_APP" "$STAGED_CONTENTS" "$STAGED_MACOS" \
    "$STAGED_MACOS/codex-audio-capture-mac"
  /usr/bin/plutil -create xml1 "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleDevelopmentRegion -string en "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleDisplayName -string "Dream Skin Local Audio" "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleExecutable -string codex-audio-capture-mac "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleIdentifier -string io.codexdreamskin.audio-capture.local "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleInfoDictionaryVersion -string "6.0" "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleName -string CodexAudioCaptureMac "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundlePackageType -string APPL "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleShortVersionString -string "1.0" "$STAGED_INFO"
  /usr/bin/plutil -insert CFBundleVersion -string "1" "$STAGED_INFO"
  /usr/bin/plutil -insert LSMinimumSystemVersion -string "13.0" "$STAGED_INFO"
  /usr/bin/plutil -insert LSUIElement -bool true "$STAGED_INFO"
  /usr/bin/plutil -insert NSScreenCaptureUsageDescription -string \
    "Analyze system audio locally to animate Dream Skin. Raw audio is never saved or uploaded." \
    "$STAGED_INFO"
  /bin/chmod 600 "$STAGED_INFO"
  /usr/bin/codesign --force --sign - \
    --identifier io.codexdreamskin.audio-capture.local "$STAGED_APP" >/dev/null
  /usr/bin/codesign --verify --deep --strict "$STAGED_APP"
  PERMISSION_HELPER="$STAGED_MACOS/codex-audio-capture-mac"
fi

CANDIDATE_HELPER_SHA256="$("$NODE" -e '
  const crypto = require("node:crypto");
  const fs = require("node:fs");
  process.stdout.write(crypto.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex"));
' "$PERMISSION_HELPER")"
printf '%s' "$CANDIDATE_HELPER_SHA256" | /usr/bin/grep -Eq '^[a-f0-9]{64}$' \
  || fail "Could not calculate the local audio helper hash."

PERMISSION_RESULT="$(/usr/bin/mktemp "${TMPDIR:-/tmp}/dream-skin-audio-permission.XXXXXX")"
/bin/chmod 600 "$PERMISSION_RESULT"
cleanup_permission_result() {
  /bin/rm -f "$PERMISSION_RESULT"
}
PERMISSION_CODE=0
"$PERMISSION_HELPER" --permission-check >"$PERMISSION_RESULT" 2>>"$INJECTOR_ERROR_LOG" \
  || PERMISSION_CODE=$?
if [ "$PERMISSION_CODE" -ne 0 ]; then
  alert_user "未取得「螢幕與系統音訊錄製」權限；原本的 Dream Skin 仍保持運行。"
  fail "System-audio permission was not granted; the existing injector was not changed."
fi
"$NODE" -e '
  const fs = require("node:fs");
  const frame = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  if (frame.type !== "status" || frame.protocolVersion !== 1
    || frame.state !== "permission_granted" || frame.reason !== "screen_audio_permission") process.exit(1);
' "$PERMISSION_RESULT" || fail "The audio permission receipt was invalid."
cleanup_permission_result
PERMISSION_RESULT=""

if [ "$REUSE_AUDIO_APP" != "true" ]; then
  SWAP_BACKUP_ROOT="$(/usr/bin/mktemp -d "$AUDIO_ROOT/.codex-audio-backup.XXXXXX")"
  /bin/chmod 700 "$SWAP_BACKUP_ROOT"
  if [ -e "$AUDIO_APP" ] || [ -L "$AUDIO_APP" ]; then
    [ -d "$AUDIO_APP" ] && [ ! -L "$AUDIO_APP" ] \
      || fail "The existing local audio app path is unsafe."
    /bin/mv "$AUDIO_APP" "$SWAP_BACKUP_ROOT/CodexAudioCaptureMac.app"
    OLD_AUDIO_APP_MOVED="true"
  fi
  if [ -e "$FINGERPRINT_PATH" ] || [ -L "$FINGERPRINT_PATH" ]; then
    [ -f "$FINGERPRINT_PATH" ] && [ ! -L "$FINGERPRINT_PATH" ] \
      || fail "The existing local audio fingerprint path is unsafe."
    /bin/mv "$FINGERPRINT_PATH" "$SWAP_BACKUP_ROOT/source.sha256"
    OLD_FINGERPRINT_MOVED="true"
  fi
  /bin/mv "$STAGED_APP" "$AUDIO_APP"
  STAGED_APP=""
  NEW_AUDIO_APP_INSTALLED="true"
  FINGERPRINT_TEMP="$FINGERPRINT_PATH.$$.tmp"
  /usr/bin/printf '%s\n' "$SOURCE_FINGERPRINT" >"$FINGERPRINT_TEMP"
  /bin/chmod 600 "$FINGERPRINT_TEMP"
  /bin/mv -f "$FINGERPRINT_TEMP" "$FINGERPRINT_PATH"
  FINGERPRINT_TEMP=""
  NEW_FINGERPRINT_INSTALLED="true"
fi
/usr/bin/codesign --verify --deep --strict "$AUDIO_APP"
HELPER_SHA256="$CANDIDATE_HELPER_SHA256"

SAVED_INJECTOR_PID="$(state_field injectorPid 2>/dev/null || true)"
SAVED_INJECTOR_STARTED_AT="$(state_field injectorStartedAt 2>/dev/null || true)"
SAVED_NODE_PATH="$(state_field nodePath 2>/dev/null || true)"
SAVED_INJECTOR_PATH="$(state_field injectorPath 2>/dev/null || true)"
START_CODE=0
REPLACEMENT_ATTEMPTED="true"
"$SCRIPT_DIR/start-dream-skin-macos.sh" \
  --port "$PORT" --require-ready-cdp \
  --system-audio --audio-helper "$STABLE_HELPER" \
  --audio-helper-sha256 "$HELPER_SHA256" --audio-fps "$FPS" \
  || START_CODE=$?
if [ "$START_CODE" -eq 0 ]; then
  AUDIO_READY="false"
  READY_STABLE_POLLS=0
  CURRENT_INJECTOR_PID="$(state_field injectorPid 2>/dev/null || true)"
  CURRENT_INJECTOR_STARTED_AT="$(state_field injectorStartedAt 2>/dev/null || true)"
  CURRENT_NODE_PATH="$(state_field nodePath 2>/dev/null || true)"
  CURRENT_INJECTOR_PATH="$(state_field injectorPath 2>/dev/null || true)"
  case "$CURRENT_INJECTOR_PID" in ''|*[!0-9]*) START_CODE=1 ;; esac
  READY_DEADLINE=$((SECONDS + 10))
  while [ "$START_CODE" -eq 0 ] && [ "$SECONDS" -lt "$READY_DEADLINE" ]; do
    RECORDED_INJECTOR_PID="$(state_field injectorPid 2>/dev/null || true)"
    [ "$RECORDED_INJECTOR_PID" = "$CURRENT_INJECTOR_PID" ] || break
    if ! recorded_injector_process_matches \
      "$CURRENT_INJECTOR_PID" "$CURRENT_INJECTOR_STARTED_AT" \
      "$CURRENT_NODE_PATH" "$CURRENT_INJECTOR_PATH" "$PORT"; then
      break
    fi
    LATEST_AUDIO_EVENT="$(/usr/bin/grep -F "watcher=$CURRENT_INJECTOR_PID " "$INJECTOR_LOG" \
      | /usr/bin/tail -n 1 || true)"
    case "$LATEST_AUDIO_EVENT" in
      "[dream-skin] system audio ready watcher=$CURRENT_INJECTOR_PID generation="*)
        READY_STABLE_POLLS=$((READY_STABLE_POLLS + 1))
        ;;
      *) READY_STABLE_POLLS=0 ;;
    esac
    if [ "$READY_STABLE_POLLS" -ge 2 ]; then
      AUDIO_READY="true"
      break
    fi
    /bin/sleep 0.2
  done
  if [ "$AUDIO_READY" != "true" ]; then
    printf 'The local helper did not reach system-audio ready state.\n' >&2
    START_CODE=1
  fi
fi
if [ "$START_CODE" -ne 0 ]; then
  OLD_INJECTOR_PRESERVED="false"
  case "$SAVED_INJECTOR_PID" in
    ''|*[!0-9]*) ;;
    *) if recorded_injector_process_matches \
      "$SAVED_INJECTOR_PID" "$SAVED_INJECTOR_STARTED_AT" \
      "$SAVED_NODE_PATH" "$SAVED_INJECTOR_PATH" "$PORT"; then
        OLD_INJECTOR_PRESERVED="true"
      fi ;;
  esac
  if [ "$OLD_INJECTOR_PRESERVED" != "true" ] && ! stop_recorded_injector; then
    alert_user "本機音訊啟動失敗，而且目前 injector 身分無法安全確認；已保留 helper 與備份，不做猜測式還原。"
    printf 'Could not stop the replacement injector safely; helper backup retained at %s.\n' \
      "$SWAP_BACKUP_ROOT" >&2
    exit "$START_CODE"
  fi
  if ! restore_audio_bundle; then
    alert_user "本機音訊啟動失敗，舊 helper 自動還原也失敗；備份已保留，請勿重試並檢查錯誤紀錄。"
    printf 'Could not restore the previous helper bundle; backup retained at %s.\n' \
      "$SWAP_BACKUP_ROOT" >&2
    exit "$START_CODE"
  fi
  if [ "$OLD_INJECTOR_PRESERVED" = "true" ]; then
    printf 'The existing injector and its previous helper bundle remained active.\n' >&2
  elif verified_cdp_endpoint "$PORT"; then
    printf 'Local audio startup failed; restoring the installed non-audio injector…\n' >&2
    "$STABLE_START" --port "$PORT" \
      || alert_user "本機音訊啟動失敗，且自動恢復 injector 也失敗；請執行一般 Start Dream Skin。"
  else
    alert_user "本機音訊啟動失敗，而且 ChatGPT 的本機 CDP 已中斷；舊 helper 已還原，請重新開啟 ChatGPT 後執行一般 Start Dream Skin。"
  fi
  exit "$START_CODE"
fi

AUDIO_SWAP_COMMITTED="true"
printf 'Local system audio is active at %s FPS. Spotify and YouTube now drive the Dream Skin visualizer.\n' "$FPS"
printf 'Use the normal Pause, Start, or theme switch action to stop this local-audio mode.\n'
