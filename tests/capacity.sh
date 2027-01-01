#!/bin/bash
set -euo pipefail
export PATH="$HOME/Applications/Postgres.app/Contents/Versions/19/bin:$PATH"
export PGHOST="$HOME/Library/Application Support/DineFlow" PGPORT=55432
export DF_SCRATCH="df_capacity_$$"
createdb -O dine_owner "$DF_SCRATCH"
trap 'dropdb "$DF_SCRATCH"' EXIT
{ echo 'set role dine_owner;'; cat database/migrations/*.sql database/seed.sql; } | psql -X -q -v ON_ERROR_STOP=1 -d "$DF_SCRATCH"
node --env-file=.env.local tests/capacity.mjs
