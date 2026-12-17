# Morning report — Ledger full-stack course

Written 2026-12-16. The course is built: 44 lessons, one bank app, a course app with an embedded IDE, and a verified answer key.

## Where to start

```bash
cd "sb-angular"
npm start
```

This opens the course at http://localhost:4300 on lesson 01, with the IDE (port 4310) on `practice/`. `README.md` has the tour, the CLI commands and troubleshooting. Demo logins for the finished app: `alice` / `password` (account 1, admin) and `bob` / `password` (account 2).

Two things need you:

1. **Force-push the answer key.** Its history was rewritten locally; the GitHub mirror is stale until you run
   `git -C reference push --force origin main maven-lab 'refs/tags/lesson-*'`. The permission system blocks me from force pushing. The course repo itself is pushed.
2. **Optional cleanup.** `~/.m2/repository/dev/ledger` holds a few dozen small bookkeeping files (no jars, no POMs) left by Maven runs during the build. Deleting it was declined when an agent tried, so it is still there. `rm -rf ~/.m2/repository/dev/ledger` gives a clean slate; nothing depends on it.

## What was built

- **Ledger, the app the course builds** (`reference/`, the answer key, tags `lesson-NN-start` / `lesson-NN-solution`): Angular 22 frontend, Spring Boot 4.1 multi-module Maven backend (parent POM, contract, core, app), two OpenAPI contracts generating Spring interfaces, an Angular client, a Java client and TypeScript models, JPA + Flyway on H2, Spring Security with JWT, an Express 5 notifications service, Nx 24 libraries with enforced boundaries, Playwright end-to-end tests, and a single production jar that serves the Angular bundle.
- **The course app** (`course/`): dashboard, lesson pages in the professor-notes style, right pane (On this page / Build / IDE), Check my work with comparison against the answer key, Reveal solution, hints, shuffled quizzes, manual highlighting with notes, a Settings page, light theme and true-black dark theme, page and pane animations.
- **44 lessons** (`course/content/lessons/`), each with lesson text, 5–9 figures, a quiz, three hint levels and automated checks.
- **CLI**: `npm run lesson -- init | start | hint | diff | apply | reset NN`, `npm run check -- NN`, `npm run compare -- NN`.

## Lessons per phase

| Phase | Lessons |
|---|---|
| 1. Backend foundations: Maven and Spring Boot core | 9 (01–08, 43) |
| 2. Persistence: JPA, Flyway, transactions, locking and money | 6 (09–14) |
| 3. The Angular frontend | 8 (15–22) |
| 4. OpenAPI contract-first | 5 (23–27) |
| 5. Security: Spring Security, JWT and Angular auth | 4 (28–31) |
| 6. Nx deep-dive: tasks, caching, libraries and boundaries | 5 (32–36) |
| 7. Node.js, Express and microservices | 4 (37–39, 44) |
| 8. Ship it: e2e tests, profiles, packaging and release | 3 (40–42) |

Reading order follows `course/content/curriculum.json`, not the number: lesson 43 (Maven troubleshooting lab) comes after 08, and lesson 44 (one transfer end to end) after 39. About 60 hours of material.

## Gate results

| Gate | Result |
|---|---|
| P2 answer key | Every lesson fails its checks at the start tag and passes at the solution tag; all 44 lessons' checks pass at the final state. Lessons 18 and 40 each timed out once under load and passed when re-run alone. |
| End-to-end run from a clean clone | Passed in dev mode (three processes) and packaged (jar + notifications service): Alice sends 40.00 to Bob, the notification appears, the statement downloads, one correlation id is visible in all three tiers. |
| P3 course app | 127 unit tests, build clean, no glass effects, true black asserted on every surface. Design review round 5: pass. |
| P4 content | Validator: 44 of 44 lessons pass. Render-check: all figures fit, unclipped, both themes, at 2560×1440 and 1512×982 with the IDE open and closed. |
| P5 fact-check | All 44 lessons checked against live official docs and the answer key; every finding fixed or rejected with a reason. |
| P5 learner test | Every lesson was completed by hand from the lesson text alone by a test learner (8 in round 1, 36 in a second pass), with no hints and no blockers in the second pass. Round 1 found one blocker (below), since fixed. |
| Fresh `npm start` | Confirmed after the last fix: from a plain terminal with Homebrew Node 23 and system Java 23 first on PATH, the launcher switches to Node 24 / JDK 25, answers in about 2 s and creates `practice/` at lesson 01. |

**What the learner tests found and what was done.** Round 1 found a blocker (checks failing on correct code while the IDE was open) and predictable quiz answers; both were fixed and confirmed in a second round run with the IDE open. The by-hand pass found about fifteen places where a lesson's stated output or command was wrong (for example a `git mv` into a folder that did not exist, a command that broke on the space in this folder's path, and lesson 28's claim about which logins are slow); each was reproduced and corrected. Round 2 found that words in angle brackets (`<parent>`) were being stripped from quiz and hint text; the renderer now shows them as code.

## Notable decisions (full list in DECISIONS.md)

- **Maven Wrapper, Java release 21 on JDK 25**, Spring Boot 4.1.2, Angular 22.2 (zoneless, signals, Vitest), Nx 24.0.5. All versions were checked live.
- **`@nx/maven` is experimental**, so Nx drives Maven through plain run-commands targets; the plugin gets its own lesson (36) with warnings.
- **Contract-first for both services.** The notifications service's Java client is generated, not a hand-written `@HttpExchange` interface; lesson 39 uses `rxResource` because the generated Angular service returns an Observable.
- **`ledger-contract` declares that it has no tests** (lesson 24). Without this, the IDE's Java support creates an empty test folder and every later lesson-filtered check failed on correct code. This was the learner test's blocker; fixing it meant rewriting answer-key history from lesson 24.
- **Checks are course-owned.** Tests arrive with each lesson's start step; the learner never edits them.
- **UI**: flat, angular.dev-like layout; dark theme is pure `#000000`; body text 17–22 px depending on screen; figures scale with the text.
- **Lesson style** follows the COMP 310 professor notes: three opening questions, claim-style section titles, one Ledger action carried through the lesson, Your-turn exercises with solutions, a common trap, an answers panel and three takeaways.

## Open items

- **Answer-key mirror** needs your force push (above).
- **Motion check in a headless browser** still reports dropped frames on some transitions. On the real 2560×1440 display every transition averages 4–6 ms per frame with at most one or two longer frames, so the check gates only in headed mode.
- **Compare limits**: `npm run check` does not record its result for a later `npm run compare` (use `compare --run-checks`); the same methods in a different order read as "differs, but the checks pass".
- **Highlighting limits**: a selection across two paragraphs becomes two highlights; figures and code blocks cannot be highlighted.
- **Two answer-key suggestions not applied** because they change behaviour the lessons describe: dropping `FACTOR_PASSWORD` from the token's roles, and a deliberate startup check on the production JWT secret (today the jar fails on a missing secret only because the unresolved placeholder is too short; lesson 41 teaches this as a trap).
- **The notifications service has no authentication** by design; lessons 37 and 39 say so.
- **Blockers logged in BLOCKERS.md** (both worked around): `@nx/maven` targets can install into `~/.m2`; the Nx Express generator could not be used with the installed dependency set, so the service's targets are hand-written.
- **Leftover local branches** in `reference/` (`backup/pre-b1-*`, `wip33`–`35`, `angular-phase`) can be deleted once you are happy with the rewritten history.
- **Not tested**: Safari and Firefox, screen readers, and a machine without a system `mvn`.
