#!/usr/bin/env bash
# Publishes the read-only edition to GitHub Pages: builds dist-site/ (scripts/export-static.mjs), smoke-tests it in a
# browser, and replaces the single commit on the gh-pages branch with it.
#   scripts/deploy-pages.sh            → https://ashhab95.github.io/ledger-course/
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
source scripts/env.sh
node scripts/export-static.mjs
node course/tools/static-check.mjs
REMOTE="$(git remote get-url origin)"
SOURCE="$(git rev-parse --short HEAD)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cp -R dist-site/. "$TMP/"
cd "$TMP"
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C "$ROOT" config user.name)" -c user.email="$(git -C "$ROOT" config user.email)" \
  commit -q -m "Read-only edition built from $SOURCE"
git -c 'credential.https://github.com.helper=!gh auth git-credential' push -q --force "$REMOTE" gh-pages
echo "✔ pushed gh-pages (from $SOURCE)"
