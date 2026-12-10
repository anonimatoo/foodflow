#!/usr/bin/env bash
set -euo pipefail

raw_results="$(mktemp -d)"
trap 'rm -rf -- "$raw_results"' EXIT
mkdir -p homologation-results
failure=0
for round in 1 2; do
  status=0
  PLAYWRIGHT_JSON_OUTPUT_FILE="$raw_results/playwright.json" \
    npm run test:homologacao -- --reporter=json >"$raw_results/runner.log" 2>&1 || status=$?
  node scripts/sanitize-remote-homologation.mjs "$round" "$status" "$raw_results/playwright.json" || failure=1
  rm -f -- "$raw_results/playwright.json" "$raw_results/runner.log"
done
exit "$failure"
