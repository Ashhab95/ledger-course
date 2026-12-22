#!/usr/bin/env bash
# Verify the answer key: for every lesson NN, checks must FAIL at lesson-NN-start and PASS at lesson-NN-solution,
# and all earlier lessons' checks must still pass at lesson-NN-solution.
#
#   scripts/verify-all.sh [--from NN] [--to NN] [--skip-earlier] [--keep]
#
# Uses git worktrees of reference/ under .course-state/verify/<tag> so the working copy is untouched.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
source "$ROOT/scripts/env.sh"
REF="$ROOT/reference"
WORK="$ROOT/.course-state/verify"
FROM=0; TO=99; SKIP_EARLIER=0; KEEP=0
while [ $# -gt 0 ]; do
  case "$1" in
    --from) FROM="$2"; shift 2;; --to) TO="$2"; shift 2;; --skip-earlier) SKIP_EARLIER=1; shift;; --keep) KEEP=1; shift;;
    *) echo "unknown arg $1"; exit 2;;
  esac
done
mkdir -p "$WORK"
LESSONS=$(node -e 'const c=require("'"$ROOT"'/course/content/curriculum.json");console.log(c.phases.flatMap(p=>p.lessons).join(" "))')
report="$WORK/report.md"; : > "$report"; : > "$WORK/earlier-failures.log"
echo "# verify-all report — $(date)" >> "$report"
fail_total=0

checkout_tag() { # $1 tag  -> prints worktree path
  local tag="$1" dir="$WORK/$1"
  if [ ! -d "$dir" ]; then
    git -C "$REF" worktree add --detach -f "$dir" "$tag" >/dev/null 2>&1 || { echo "cannot checkout $tag"; return 1; }
    # node_modules: symlink the reference's install (same lockfile across lessons; D-012 preinstalls all JS deps)
    [ -d "$REF/node_modules" ] && [ ! -e "$dir/node_modules" ] && ln -s "$REF/node_modules" "$dir/node_modules"
  fi
  echo "$dir"
}
cleanup_tag() { local dir="$WORK/$1"; [ "$KEEP" = 1 ] && return; git -C "$REF" worktree remove --force "$dir" >/dev/null 2>&1 || rm -rf "$dir"; }

run_lesson() { # $1 lesson $2 repoDir -> 0 pass / 1 fail
  node "$ROOT/scripts/check.mjs" "$1" --repo "$2" > "$WORK/last.log" 2>&1
}

for NN in $LESSONS; do
  n=$((10#$NN)); [ "$n" -lt "$FROM" ] && continue; [ "$n" -gt "$TO" ] && continue   # --from/--to filter by lesson NUMBER
  # A reading lesson ("code": false in curriculum.json, e.g. lesson 00) has no start/solution tags: its checks only look at
  # the environment and must simply PASS on the workspace as the learner first gets it (lesson-01-start).
  if [ "$(node -e 'const c=require("'"$ROOT"'/course/content/curriculum.json");process.stdout.write(String(c.lessons["'"$NN"'"]?.code===false))')" = "true" ]; then
    printf "lesson %s " "$NN"
    rdir=$(checkout_tag "lesson-01-start") || { fail_total=$((fail_total+1)); continue; }
    if run_lesson "$NN" "$rdir"; then echo "[reading lesson: its checks pass on lesson-01-start ✔]"; else echo "[reading lesson: checks FAIL]"; echo "- lesson $NN (reading lesson): checks FAIL on lesson-01-start" >> "$report"; cat "$WORK/last.log" >> "$report"; fail_total=$((fail_total+1)); fi
    cleanup_tag "lesson-01-start"
    continue
  fi
  if ! git -C "$REF" rev-parse -q --verify "refs/tags/lesson-$NN-solution" >/dev/null; then
    echo "lesson $NN: no solution tag yet — stopping here."; echo "- lesson $NN: NOT BUILT" >> "$report"; break
  fi
  printf "lesson %s " "$NN"
  # 1) must FAIL at start
  sdir=$(checkout_tag "lesson-$NN-start") || { fail_total=$((fail_total+1)); continue; }
  if run_lesson "$NN" "$sdir"; then printf "[start: UNEXPECTED PASS] "; echo "- lesson $NN: checks PASS at start (should fail)" >> "$report"; fail_total=$((fail_total+1)); else printf "[start: fails ✔] "; fi
  cleanup_tag "lesson-$NN-start"
  # 2) must PASS at solution
  ddir=$(checkout_tag "lesson-$NN-solution") || { fail_total=$((fail_total+1)); continue; }
  if run_lesson "$NN" "$ddir"; then printf "[solution: passes ✔] "; else printf "[solution: FAIL] "; echo "- lesson $NN: checks FAIL at solution" >> "$report"; cat "$WORK/last.log" >> "$report"; fail_total=$((fail_total+1)); fi
  # 3) earlier lessons still pass at this solution
  if [ "$SKIP_EARLIER" = 0 ]; then
    bad_earlier=""
    for PP in $LESSONS; do
      [ "$PP" = "$NN" ] && break   # LESSONS is in curriculum order: everything before NN is "earlier"
      # keep the failing earlier lesson's output: an intermittent failure cannot be diagnosed from its name alone
      run_lesson "$PP" "$ddir" || { bad_earlier="$bad_earlier $PP"; { echo "--- earlier lesson $PP at lesson-$NN-solution ($(date)) ---"; cat "$WORK/last.log"; } >> "$WORK/earlier-failures.log"; }
    done
    if [ -n "$bad_earlier" ]; then printf "[earlier broken:%s]" "$bad_earlier"; echo "- lesson $NN: earlier lessons broken at solution:$bad_earlier" >> "$report"; cat "$WORK/earlier-failures.log" >> "$report" 2>/dev/null; fail_total=$((fail_total+1)); else printf "[earlier ✔]"; fi
  fi
  cleanup_tag "lesson-$NN-solution"
  echo
done
git -C "$REF" worktree prune >/dev/null 2>&1 || true
echo; echo "verify-all: $fail_total problem(s). Report: $report"
[ "$fail_total" -eq 0 ]
