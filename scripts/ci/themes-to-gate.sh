#!/usr/bin/env bash
# Prints, comma-separated, the starting themes apps/sandbox/src/themes.test.ts gates for BASE..HEAD (WORKFLOW.md §2.2).
set -euo pipefail

base="${1:-}"
head="${2:-HEAD}"
dir=templates/storefront/themes

# No commit known to have passed: nothing tells which themes are untested, so every one is.
if [ -z "$base" ] || [ "$base" = "0000000000000000000000000000000000000000" ] \
   || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  find "$dir" -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort | paste -sd, -
  exit 0
fi

files="$(git diff --name-only "$base" "$head")"

themes="$(echo "$files" | sed -n "s#^$dir/\([^/]*\)/.*#\1#p" | sort -u | while read -r key; do
  if [ -d "$dir/$key" ]; then echo "$key"; fi
done)"

# What every theme is built and checked with: the baseline stands for them all; the nightly run checks the rest.
if echo "$files" | grep -v "^$dir/" | grep -Eq '^(packages/storefront-core/|apps/sandbox/|templates/storefront/|pnpm-lock\.yaml|package\.json|turbo\.json|\.github/|scripts/ci/)'; then
  themes="$(printf '%s\nbaseline\n' "$themes")"
fi

list="$(echo "$themes" | awk NF | sort -u | paste -sd, -)"
echo "${list:-none}"
