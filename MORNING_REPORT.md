# Morning report — Ledger full-stack course

Written 2026-12-22. It replaces the report of 2026-12-16, which described the 44-lesson course in the earlier style.

The course is rewritten: 52 lessons (00–51), all in the intuition-first style you approved on lessons 00, 01 and 02, building one bank app, with a verified answer key and PDFs of every lesson in light and true-black dark.

## Where to start

```bash
cd "sb-angular"
npm start
```

This opens the course at http://localhost:4300, with the IDE (port 4310) on `practice/`. **If `npm start` is already running from before, stop it and start it again**: the running copy predates the rewrite and draws the map figures and the lesson list wrongly. `README.md` has the tour, the CLI commands and troubleshooting. Demo logins for the finished app: `alice` / `password` (account 1, admin) and `bob` / `password` (account 2).

Three things need you:

1. **Force-push the answer key.** Its history was rewritten locally (lessons 11 and 46 were each split in two, lessons 45–48 added); the GitHub mirror is stale until you run
   `git -C reference push --force origin main maven-lab 'refs/tags/lesson-*'`. The permission system blocks me from force pushing. The course repo itself is pushed.
2. **A stray private artifact.** A lesson writer published lesson 13's Markdown as a private claude.ai artifact by mistake: https://claude.ai/artifact/YXN8mLGY3uZMTaUJEEQyB8. It is visible only to you. Tell me to delete it, or delete it yourself.
3. **Optional cleanup.** `~/.m2/repository/dev/ledger` holds small bookkeeping files left by Maven runs during the build. `rm -rf ~/.m2/repository/dev/ledger` gives a clean slate; nothing depends on it. From lesson 45 on, the lessons themselves cache the shared parent under `~/.m2/repository/dev/ledger-platform/`; that is intended and explained in lesson 45.

## What changed since the last report

- **Every lesson is rewritten** to the INTUITION FIRST rules in `CLAUDE.md`: say what the thing is before showing it, place it on the standing map, one idea per section, park detail explicitly (with a ledger of what is parked and which lesson picks it up), run something first, keep understanding separate from "Your task". No three opening questions, no answers panel.
- **Eight new lessons.** 00 (the map, reading only), 49 (the POM properly), 50 (exact money and the deposit endpoint, split out of 11), 45 (a shared parent POM in its own repository: where it lives, how a service finds it, bumping and overriding versions), 46 (a second microservice with its own contract), 51 (a presentation service composing one reply from several services, split out of 46), 47 (security across services) and 48 (one feature through the whole workspace, the capstone on how Spring, OpenAPI, Angular and Nx fit together).
- **The standing map** recurs in every lesson with that lesson's piece highlighted, in five views: the stack, the path of a click, the workspace on disk, the services, and the dashboard's architecture. Contracts are violet; generated code takes the colour of the tier it runs in and is marked by a dashed "generated" arrow.
- **PDFs** of every lesson and one combined book are in `pdf/light/` and `pdf/dark/` (true black). `npm run pdf` regenerates the ones whose content changed.

## Lessons per phase, in reading order

| Phase | Lessons |
|---|---|
| 1. Backend foundations: Maven and Spring Boot core | 00, 01, 02, 49, 03–08, 43 |
| 2. Persistence: JPA, Flyway, transactions, locking and money | 09, 10, 11, 50, 12, 13, 14 |
| 3. The Angular frontend | 15–22 |
| 4. OpenAPI contract-first | 23–27 |
| 5. Security: Spring Security, JWT and Angular auth | 28–31 |
| 6. Nx deep-dive: tasks, caching, libraries and boundaries | 32–36 |
| 7. Node.js, Express and microservices | 37, 38, 39, 44 |
| 8. Ship it: end-to-end tests, profiles, packaging and release (then the shared parent and more services) | 40, 41, 42, 45, 46, 51, 47, 48 |

Reading order follows `course/content/curriculum.json`, not the number.

## Gate results

| Gate | Result |
|---|---|
| Answer key | Full `scripts/verify-all.sh` over all 52 entries on 2026-12-22: every lesson fails its checks at the start tag and passes at the solution tag, and earlier lessons' checks still pass, with one exception below. 102 tags. |
| Content validator | 52 of 52 lessons, 0 errors. Remaining warnings are "many new terms in one paragraph" on task steps and quoted terminal output. |
| Figures | Render-check passes for all 52 lessons on 2026-12-22: every figure fits its column, unclipped, with no label collisions, in both themes, at 2560×1440 and 1512×982, IDE open and closed. |
| Cold reader | Every lesson was read by a reviewer told to know only Python and basic Java; terms used before they were explained, wrong back-references and unpicked-up parked items were fixed. |
| Task proof | Each rewritten lesson's task was followed in a scratch copy and its checks run. Lessons 50, 45, 46, 51, 47 and 48 were additionally completed by a test learner from the lesson text alone, with no hints: all checks passed. |
| Fact-check | Open items checked against live docs and by running them; six lessons corrected. |
| PDFs | 52 lessons and one combined book (1,561 pages) per theme; the check confirms every PDF is current, nothing is wider than the page, and dark pages are black to the edge. |

**The one verification flag.** In the full run, lesson 12's tests failed once when re-run at lesson 16's solution. Ten direct re-runs and three repeat runs of that step were clean and the cause was not found. The script now keeps the output of such a failure in `.course-state/verify/earlier-failures.log`. One known source of rare flakiness exists in that test class (two random 4-hex references colliding, about 1 in 61,000), too rare to be the likely cause.

## Open items

- **Not re-measured:** lesson 51's timing table, timeout figure and sample JSON replies come from the answer-key builder's notes for the same code; the learner run confirmed the parallel and sequential timings (about 0.32 s and 0.64 s) and the composed JSON. Lesson 44's sentence that Micrometer Tracing produces the `traceparent` header was not checked against Micrometer's docs.
- **Lesson length.** Lesson 45 (about 6,300 words) and 47 (about 5,700) are the longest. Reviewers judged both long but not padded and advised against splitting; each report names the section to cut first if you want them shorter.
- **A gap the lessons state openly:** from lesson 36 until lesson 48, `nx affected` does not select the backend tests for a Java change. Lesson 36 says so and lesson 48 fixes it with two lines.
- **`ARCHITECTURE.md` part 1** describes the application as of lesson 42 and says so; lessons 45–48 and 51 add the shared parent, the rates service, the overview and the memo.
- **By-hand learner coverage.** Only the six lessons above were retyped by a separate test learner after the rewrite; the others were proven by their writers following their own task text.
- **Setup on a second machine** (`npm run setup`, progress export/import) was offered and is not built.
- **Leftover local branches** in `reference/` (`backup/*`, `wip33`–`35`, `angular-phase`) can be deleted once you are happy with the rewritten history.
- Earlier limits still stand: `npm run check` does not record its result for a later `npm run compare`; a selection across two paragraphs becomes two highlights; Safari, Firefox and screen readers are untested.
