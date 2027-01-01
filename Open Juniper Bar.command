#!/bin/bash
set -eu
cd "$(dirname "$0")"
/usr/local/bin/node ops/juniper.mjs --bar
