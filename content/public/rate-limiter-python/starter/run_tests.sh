#!/bin/sh
set -eu
if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != 01 ]; }; then
  echo 'Usage: sh run_tests.sh [01]' >&2
  exit 2
fi
cd "$(dirname "$0")"
exec python3 -m unittest discover -s integration_tests -v
