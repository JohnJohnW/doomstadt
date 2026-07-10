#!/bin/bash
# Removes the Doomstadt launchd agents. The record in data/ is untouched.
set -uo pipefail

AGENTS_DIR="$HOME/Library/LaunchAgents"
for label in com.doomstadt.daily com.doomstadt.weekly com.doomstadt.monthly; do
  plist="$AGENTS_DIR/$label.plist"
  if [ -f "$plist" ]; then
    launchctl unload "$plist" 2>/dev/null || true
    rm "$plist"
    echo "Removed $label."
  fi
done
echo "Standing orders withdrawn. Run briefings manually with: node bin/doomstadt daily"
