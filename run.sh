#!/bin/bash
set -eu
: "${CAMPUS_CHROMIUM:?Set CAMPUS_CHROMIUM to your local Chromium executable}"
node studio.cjs "$@"
