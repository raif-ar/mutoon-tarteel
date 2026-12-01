#!/bin/zsh
# Copy the opt-in recitation recordings (and recite logs) off an iPhone over USB or Wi-Fi pairing.
#
#   scripts/pull-recordings.sh <device-udid> [destination]   (default destination: samples/recordings)
#
# `xcrun devicectl list devices` shows the UDID. Works for TestFlight builds of com.mutoon.app.
# Files already copied are skipped. The recordings are personal audio: keep them out of git
# (samples/recordings is gitignored).
set -euo pipefail
UDID=${1:?usage: pull-recordings.sh <device-udid> [destination]}
DEST=${2:-$(dirname "$0")/../samples/recordings}
mkdir -p "$DEST"
for sub in recordings recite-logs; do
  names=$(xcrun devicectl device info files --device "$UDID" --domain-type appDataContainer \
    --domain-identifier com.mutoon.app --subdirectory "Documents/$sub" 2>/dev/null \
    | awk 'NR>3 && $1 ~ /\.(wav|json|log)$/ {print $1}')
  for name in ${(f)names}; do
    [[ -f "$DEST/$name" ]] && continue
    xcrun devicectl device copy from --device "$UDID" --domain-type appDataContainer \
      --domain-identifier com.mutoon.app --source "Documents/$sub/$name" --destination "$DEST/$name" >/dev/null
    echo "copied $name"
  done
done
