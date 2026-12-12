#!/usr/bin/env bash
# Push the course repo and the answer key (with all lesson tags) to their private GitHub remotes.
# Uses the GitHub CLI's stored credentials over HTTPS (this machine has no SSH key registered for git).
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
H="credential.https://github.com.helper=!gh auth git-credential"
git -C "$ROOT" -c "$H" push -q origin main && echo "course pushed"
if [ -d "$ROOT/reference/.git" ]; then
  git -C "$ROOT/reference" -c "$H" push -q origin main && \
  git -C "$ROOT/reference" -c "$H" push -q --force origin maven-lab 'refs/tags/lesson-*' && echo "answer key pushed (branches + lesson tags)"
fi
