#!/bin/bash
set -euo pipefail
umask 077
source ops/launch-service.sh
root="$HOME/Library/Application Support/DineFlow"
label=local.dineflow.backup
plist="$HOME/Library/LaunchAgents/$label.plist"
domain=gui/$(id -u)
node_modules/.bin/esbuild ops/archive.mjs --bundle --platform=node --format=esm --outfile="$root/archive.mjs"
PGHOST="$root" node "$root/archive.mjs" init
bash ops/backup.sh
install -m 700 ops/backup.sh "$root/backup.sh"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>$label</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>$root/backup.sh</string></array>
<key>StartCalendarInterval</key><dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>15</integer></dict>
<key>StandardErrorPath</key><string>$root/backup-errors.log</string>
<key>StandardOutPath</key><string>$root/backup.log</string>
</dict></plist>
PLIST
plutil -lint "$plist"
replace_service "$domain" "$label" "$plist"
