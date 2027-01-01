# Shared by the three Mac user service installers.
replace_service() {
  local domain=$1 label=$2 plist=$3 attempt
  if launchctl print "$domain/$label" >/dev/null 2>&1; then
    launchctl bootout "$domain/$label" || return 1
  fi
  for attempt in {1..12}; do
    if ! launchctl print "$domain/$label" >/dev/null 2>&1; then
      if launchctl bootstrap "$domain" "$plist" 2>/dev/null; then return 0; fi
    fi
    sleep 1
  done
  echo "Failed to start $label" >&2
  return 1
}
