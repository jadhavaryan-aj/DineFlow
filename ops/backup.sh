#!/bin/bash
set -euo pipefail
umask 077
export PATH="$HOME/Applications/Postgres.app/Contents/Versions/19/bin:/usr/local/bin:/usr/bin:/bin"
export PGHOST="$HOME/Library/Application Support/DineFlow" PGPORT=55432
dir="$PGHOST/backups"
mkdir -p "$dir"
archive="$dir/dineflow-$(date +%Y%m%d-%H%M%S)-$$.dump.age"
tool="$PGHOST/archive.mjs"
trap 'echo "$(date) backup failed" >&2' ERR
pg_dump -Fc -d dineflow | node "$tool" encrypt > "$archive.partial"
node "$tool" decrypt < "$archive.partial" | pg_restore --file=/dev/null
mv "$archive.partial" "$archive"
touch "$PGHOST/backup-ok"
echo "$(date) encrypted database backup verified"
# Optional destination must already exist. Only encrypted archives are copied.
if [[ -f "$PGHOST/backup-destination.txt" ]]; then
 dest=$(cat "$PGHOST/backup-destination.txt")
 test -d "$dest"
 target="$dest/${archive##*/}"
 cp "$archive" "$target.partial"
 cmp "$archive" "$target.partial"
 mv "$target.partial" "$target"
 touch "$PGHOST/copy-ok"
fi
