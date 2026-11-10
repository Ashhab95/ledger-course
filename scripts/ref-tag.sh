#!/usr/bin/env bash
# Answer-key helper (used while building reference/):
#   scripts/ref-tag.sh start    NN "message"            commit everything, tag lesson-NN-start, assert checks FAIL
#   scripts/ref-tag.sh solution NN "message" [--no-earlier]  commit, assert checks PASS (+ earlier lessons), tag lesson-NN-solution
#   scripts/ref-tag.sh untag    NN                      delete both tags and soft-reset to the previous solution (keeps files)
#   env: EARLIER_ONLY="02 04 25" run only those earlier lessons; EARLIER_SKIP, EARLIER_MAX as before (verify-all.sh runs everything at the end)
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; source "$ROOT/scripts/env.sh"
REF="$ROOT/reference"; MODE="$1"; NN="$2"; MSG="${3:-}"; EARLIER=1; [ "${4:-}" = "--no-earlier" ] && EARLIER=0
cd "$REF"
check() { node "$ROOT/scripts/check.mjs" "$1" --repo reference >"$ROOT/.course-state/last-check-$1.log" 2>&1; }
mkdir -p "$ROOT/.course-state"
case "$MODE" in
  start)
    git add -A && git commit -q -m "Lesson $NN start: $MSG" && git tag "lesson-$NN-start" && echo "tagged lesson-$NN-start"
    if check "$NN"; then echo "!! lesson $NN checks PASS at start — they must fail. Fix the checks."; exit 1; else echo "start: checks fail ✔"; fi ;;
  solution)
    git add -A && git commit -q -m "Lesson $NN solution: $MSG" || true
    if ! check "$NN"; then echo "!! lesson $NN checks FAIL at solution:"; tail -40 "$ROOT/.course-state/last-check-$NN.log"; exit 1; fi
    echo "solution: checks pass ✔"
    if [ "$EARLIER" = 1 ]; then
      # EARLIER_MAX / EARLIER_SKIP let a phase built on a side branch ignore lessons that are not merged yet.
      bad=""; for PP in $(node -e 'const c=require("'"$ROOT"'/course/content/curriculum.json");const order=c.phases.flatMap(p=>p.lessons);const idx=order.indexOf("'"$NN"'");const max=+(process.env.EARLIER_MAX||99);const skip=(process.env.EARLIER_SKIP||"").split(/[ ,]+/).filter(Boolean);const only=(process.env.EARLIER_ONLY||"").split(/[ ,]+/).filter(Boolean);console.log(order.slice(0,idx).filter(k=>+k<=max && !skip.includes(k) && (only.length===0||only.includes(k))).join(" "))'); do
        check "$PP" && printf "L%s ✔ " "$PP" || { printf "L%s ✘ " "$PP"; bad="$bad $PP"; }
      done; echo
      if [ -n "$bad" ]; then echo "!! earlier lessons broken:$bad"; exit 1; fi
    fi
    git tag "lesson-$NN-solution" && echo "tagged lesson-$NN-solution" ;;
  untag)
    prev=$(printf "%02d" $((10#$NN-1)))
    git tag -d "lesson-$NN-start" "lesson-$NN-solution" 2>/dev/null; git reset -q --soft "lesson-$prev-solution" && git reset -q && echo "reset to lesson-$prev-solution (files kept)" ;;
  *) echo "usage: ref-tag.sh start|solution|untag NN [message] [--no-earlier]"; exit 2 ;;
esac
