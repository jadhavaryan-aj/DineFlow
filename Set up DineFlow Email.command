#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")"
/usr/local/bin/node ops/setup-gmail.mjs
