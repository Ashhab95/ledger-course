# Rewrite rollout (2026-12-22): the pilot was approved, every lesson moves to format 3

The user read the pilot (lessons 00, 01, 02) and said: "this is perfect, apply the change for all of them".
Those three lessons are now the model. Match their level, tone and structure.

## Read, in this order, before writing a word
1. `CLAUDE.md`, especially the last section INTUITION FIRST and its addendum (they win over every earlier style section).
2. `course/content/_shared/WRITER-BRIEF-V3.md` (the method and the format).
3. `course/content/_shared/pictures.md` (the bank-branch picture family, including the "Planned mappings for lessons 03-48" table: use the mapping given for your lessons).
4. The approved pilot in full: `course/content/lessons/00-the-map/lesson.md`, `01-first-running-server/lesson.md`, `02-what-maven-did/lesson.md`. Also `.course-state/pilot/COLD-READER.md`, to see what a cold reader objected to in the first draft.
5. `course/content/_shared/DEFERRALS-PILOT.md`: items the pilot parked. Every item whose `where` names one of YOUR lessons must be picked up there, explicitly ("lesson 01 parked X; here it is").
6. For each of your lessons: the old `lesson.md`, `NOTES.md`, `quiz.json`, `hints.json`, `checks.json`, and the answer key (`git -C reference show lesson-NN-solution:<path>`, `git -C reference diff lesson-NN-start lesson-NN-solution --stat`).
7. Professor's notes as the brief says (at least Lecture 09 pages 4-20).

## What you produce, per lesson
- A full rewrite of `lesson.md` in format 3 (`format: 3` in the frontmatter, `deferred` ledger, lead paragraph, standing `map` figure with this lesson's piece highlighted, ideas one per section, `## Your task`, `## Takeaways`, `## Suggested reading`). No `:::questions`, no `:::answers`.
- `quiz.json` and `hints.json` rewritten to match the new text (never test something the lesson parked).
- `NOTES.md`: append a dated section as the brief describes. Keep the old lesson text as `NOTES.before-intuition-first.md` is NOT needed; git has it.
- Do NOT touch `checks.json`, the `checks/` folder, the answer key, `curriculum.json`, `pictures.md`, `map.json`, the kit, or any other lesson's folder. If the map needs a part or view it does not have, use what exists and write the need in NOTES.md and in your report.
- The answer key is fixed: the task of each lesson must still take the learner from `lesson-NN-start` to a state that passes that lesson's checks. Reuse the old lesson's verified facts, numbers, listings and outputs wherever they still serve; the facts were fact-checked, the teaching was the problem.
- Old cross-references say "lesson 01" for what is now split across 01, 02 and 49 (01 = first running server; 02 = what Maven is, POM as a plan, coordinates, Central and `~/.m2`, lifecycle phases, the runnable jar; 49 = the POM properly: parent, wrapper, plugins bound to phases, enforcer, SNAPSHOT). Likewise old "lesson 11" is now split across 11 and 50 (11 = the journal, the transaction, `@Transactional`, the proxy, dirty checking, self-invocation; 50 = why not `double`, `BigDecimal`, `NUMERIC(19,4)`, rounding, `Money`, money as a JSON string and `MoneySerializer`, `DepositRequest`, `TransactionResponse`, the deposit endpoint and `DepositControllerTest`). Reading order is 00, 01, 02, 49, 03 … 08, 43, 09, 10, 11, 50, 12 … 39, 44, 40, 41, 42, 45, 46, 47, 48. Point back at the right one.
- Deferring forward: you may park a detail for a later lesson only if that lesson's subject really covers it (check CURRICULUM.md); list it in `deferred`. Lessons you were also assigned must pick up what you parked for them.

## Proving the task is sufficient
After writing, do the task yourself from the text alone in a scratch worktree and run the checks there:
`git -C reference worktree add --detach "$PWD/.course-state/rewrite/wt-NN" lesson-NN-start`, follow your own recipe, then `npm run check -- NN --repo .course-state/rewrite/wt-NN` (see `scripts/check.mjs` for the exact option; `source scripts/env.sh` first). Remove the worktree when done (`git -C reference worktree remove --force …`).
Several writers work at the same time on this machine, so:
- never use ports 8080, 8081, 3001, 4200, 4300, 4310 for your own runs. Use 18000 + 10 x (lesson number) for a Spring server (`--server.port=` / `-Dspring-boot.run.arguments`), +1 for Express, +2 for an Angular dev server. If a check needs the default port and it is busy, wait and retry rather than killing anything. Kill only processes you started.
- never `mvnw install`, never delete anything under `~/.m2`, never check out a tag inside `reference/` itself, never touch `practice/`.
- an app is already running on port 4300 (the user's). Use it for render-check; never stop or restart it.
- builds are slow when eight agents build at once: run what you need, not more. Reuse outputs recorded in the old NOTES.md when they are still valid for the unchanged answer key.

## Validate (all must be clean before you report)
`source scripts/env.sh && node course/tools/validate-content.mjs --lesson NN` (0 errors; act on density warnings), `node course/tools/terms-first-use.mjs --lesson NN`, render-check for the lesson per `course/tools/README.md`.
Then read your own lesson once more as the cold reader of CLAUDE.md (Python and basic Java only): every term, flag or line used before it was explained or parked is a defect; so is a paragraph with more than two new terms; so is a place where you cannot say what the thing is or where it sits on the map. Fix them.

## Commit
Commit only your lesson folders, one commit per lesson: `git add course/content/lessons/NN-slug && git commit -m "Lesson NN: intuition-first rewrite" -- course/content/lessons/NN-slug`. Other agents commit to the same repo: if git reports `index.lock`, wait a few seconds and retry. Do not push. Never `git add -A`.

## Report (short)
Per lesson: word count, figure count, validator result, check result from the scratch worktree, what you parked and where, what from the old lesson lost its home, any map/kit need, and whether you recommend a split (do not perform a split yourself; keep the lesson whole, up to about 7,000 words, and say where you would cut).
