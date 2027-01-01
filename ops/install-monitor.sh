#!/bin/bash
set -euo pipefail
umask 077
source ops/launch-service.sh
root="$HOME/Library/Application Support/DineFlow"
label=local.dineflow.monitor
plist="$HOME/Library/LaunchAgents/$label.plist"
domain=gui/$(id -u)
install -m 600 ops/monitor.mjs "$root/monitor.mjs"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>$label</string>
<key>ProgramArguments</key><array><string>$(command -v node)</string><string>$root/monitor.mjs</string></array>
<key>RunAtLoad</key><true/><key>StartInterval</key><integer>60</integer>
<key>StandardErrorPath</key><string>$root/monitor-errors.log</string>
<key>StandardOutPath</key><string>$root/monitor.log</string>
</dict></plist>
PLIST
plutil -lint "$plist"
replace_service "$domain" "$label" "$plist"
