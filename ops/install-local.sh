#!/bin/bash
# Install from a completed DINE_STANDALONE=1 npm run build.
set -euo pipefail
umask 077
source ops/launch-service.sh
root="$HOME/Library/Application Support/DineFlow"
label=local.dineflow.web
domain=gui/$(id -u)
plist="$HOME/Library/LaunchAgents/$label.plist"
test -f .next/standalone/server.js
test -f .env.local
release=$(mktemp -d "$root/web.XXXXXXXX")
cp -R .next/standalone/. "$release/"
cp -R public "$release/"
cp -R .next/static "$release/.next/"
sed 's|^APP_ORIGIN=.*|APP_ORIGIN=http://127.0.0.1:3100|' .env.local > "$release/.env.local"
chmod 600 "$release/.env.local"
touch "$root/mail.env"
chmod 600 "$root/mail.env"
nodebin=$(command -v node)
cat > "$plist.next" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>Label</key><string>$label</string>
<key>WorkingDirectory</key><string>$release</string>
<key>ProgramArguments</key><array><string>$nodebin</string><string>--env-file=$release/.env.local</string><string>--env-file=$root/mail.env</string><string>$release/server.js</string></array>
<key>EnvironmentVariables</key><dict><key>HOSTNAME</key><string>127.0.0.1</string><key>PORT</key><string>3100</string><key>NODE_ENV</key><string>production</string></dict>
<key>KeepAlive</key><true/><key>RunAtLoad</key><true/><key>ThrottleInterval</key><integer>4</integer>
<key>StandardErrorPath</key><string>$root/web-errors.log</string>
<key>StandardOutPath</key><string>$root/web.log</string>
</dict></plist>
PLIST
plutil -lint "$plist.next"
previous=""
if [[ -f "$plist" ]]; then
 previous="$release/previous.plist"
 cp "$plist" "$previous"
fi
mv "$plist.next" "$plist"
if replace_service "$domain" "$label" "$plist"; then
 for i in {1..30}; do
  if curl --max-time 4 -fs http://127.0.0.1:3100/api/health; then exit 0; fi
  sleep 1
 done
fi
if [[ -n "$previous" ]]; then
 echo "Restoring previous service definition" >&2
 cp "$previous" "$plist"
 replace_service "$domain" "$label" "$plist"
fi
echo "Installation failed. Check web-errors.log in the DineFlow directory" >&2
exit 1
