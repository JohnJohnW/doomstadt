#!/bin/bash
# Installs three launchd agents (daily, weekly, monthly) that run Doomstadt on
# schedule. Times are read from doomstadt.config.json. macOS only.
#
# launchd, unlike cron, runs a missed StartCalendarInterval job when the
# machine next wakes. If the laptop is closed at 06:00, the briefing is
# produced when the lid opens. The record is late, never absent.
#
# Usage:  bash ops/install-launchd.sh
# Remove: bash ops/uninstall-launchd.sh
# Logs:   data/logs/

set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
NODE_BIN="$(command -v node)"
AGENTS_DIR="$HOME/Library/LaunchAgents"
LOGS_DIR="$REPO/data/logs"
mkdir -p "$AGENTS_DIR" "$LOGS_DIR"

if [ -z "$NODE_BIN" ]; then
  echo "node was not found on PATH. Install Node 20 or newer first." >&2
  exit 1
fi

cfg() {
  "$NODE_BIN" -e "const c=require('$REPO/doomstadt.config.json');process.stdout.write(String(c.schedule.$1))"
}

DAILY_TIME="$(cfg daily)"       # HH:MM
WEEKLY_TIME="$(cfg weekly)"
WEEKLY_DAY="$(cfg weeklyDay)"   # Monday etc.
MONTHLY_TIME="$(cfg monthly)"
MONTHLY_DAY="$(cfg monthlyDay)" # day of month

hour() { echo "${1%%:*}" | sed 's/^0//'; }
minute() { echo "${1##*:}" | sed 's/^0//'; }

weekday_num() {
  case "$1" in
    Sunday) echo 0 ;; Monday) echo 1 ;; Tuesday) echo 2 ;; Wednesday) echo 3 ;;
    Thursday) echo 4 ;; Friday) echo 5 ;; Saturday) echo 6 ;;
    *) echo 1 ;;
  esac
}

write_plist() {
  local label="$1" cadence="$2" extra_keys="$3" hh="$4" mm="$5"
  local plist="$AGENTS_DIR/$label.plist"
  cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE_BIN</string>
    <string>$REPO/bin/doomstadt</string>
    <string>$cadence</string>
  </array>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Hour</key><integer>$hh</integer>
    <key>Minute</key><integer>$mm</integer>
$extra_keys
  </dict>
  <key>StandardOutPath</key><string>$LOGS_DIR/$cadence.log</string>
  <key>StandardErrorPath</key><string>$LOGS_DIR/$cadence.err.log</string>
</dict>
</plist>
PLIST
  launchctl unload "$plist" 2>/dev/null || true
  launchctl load "$plist"
  echo "Installed $label ($cadence at $hh:$(printf '%02d' "$mm")${extra_keys:+, constrained})."
}

write_plist "com.doomstadt.daily" "daily" "" \
  "$(hour "$DAILY_TIME")" "$(minute "$DAILY_TIME")"

write_plist "com.doomstadt.weekly" "weekly" \
  "    <key>Weekday</key><integer>$(weekday_num "$WEEKLY_DAY")</integer>" \
  "$(hour "$WEEKLY_TIME")" "$(minute "$WEEKLY_TIME")"

write_plist "com.doomstadt.monthly" "monthly" \
  "    <key>Day</key><integer>$MONTHLY_DAY</integer>" \
  "$(hour "$MONTHLY_TIME")" "$(minute "$MONTHLY_TIME")"

echo ""
echo "Standing orders issued. Doomstadt reports on schedule."
echo "Logs land in data/logs/. Check spend anytime with: node bin/doomstadt status"
