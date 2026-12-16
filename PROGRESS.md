# PROGRESS — Ledger full-stack course (autonomous build)

Source of truth for the autonomous run. Read this, CLAUDE.md, and DECISIONS.md first on every start/resume,
then continue from the first unchecked item. Full mission: prompts/PROMPT.md.

Run started: 2026-11-08 19:35 (local). Model: Claude Fable 5.1.

## P0 — Setup & research
- [x] Inventory machine (Node 23.11 via Homebrew, nvm present, Java 23 default + Homebrew JDK 25.0.2, Maven 3.9.15, git 2.39, brew 7, Python 3.14, 18 GB RAM, 92 GB free, arm64 macOS 27.2)
- [x] Verify / install Node LTS via nvm; record versions (Node 24.22.2 installed, nvm default=24; Homebrew Node 23 still first on PATH in fresh shells → scripts/env.sh guard)
- [x] Verify live current versions (Angular 22.2.5, Nx 24.0.5, Spring Boot 4.1.2, JDK 25.0.2/target 21, openapi-generator 7.27.0, springdoc 3.2.0, Flyway 12.4.0, H2 2.4.240) — recorded in CLAUDE.md
- [x] Fetch doc-site navigation: angular.dev (llms.txt), docs.spring.io/spring-boot 4.1.2, spring-framework 7.0.10 core, maven.apache.org guides, nx.dev (llms.txt + maven/angular/express pages), openapi-generator.tech (plugins, spring, typescript-angular), springdoc.org, spring-security 7.1.2, expressjs 5
- [x] Check Nx support for Maven: official `@nx/maven` 24.0.5 exists but is EXPERIMENTAL (needs root pom.xml) → run-commands primary, plugin as add-on lesson (D-007)
- [x] Evaluate code-server vs openvscode-server → code-server 4.145.2 (openvscode has no macOS build); installed to ~/.local/share/ledger-course/ide with 7 extensions; no X-Frame-Options → iframe OK (D-004)
- [x] Write CLAUDE.md (learner profile, 8 operating rules incl. rule 7 subagent models, architecture summary, versions, pointer to prompts/PROMPT.md)
- [x] Write DECISIONS.md (D-001…D-009), BLOCKERS.md (initial); root git repo initialised
- [x] GATE P0 PASSED (2026-11-08 19:55): node24/npm/java25/mvn 3.9.15 resolve Boot 4.1.2; wrapper plugin OK; code-server runs; versions in CLAUDE.md

## P1 — Plan
- [x] Write CURRICULUM.md (37 lessons / 8 phases, with lesson template + per-lesson diagram plan)
- [x] Write ARCHITECTURE.md (app + course platform + diagram kit)
- [x] Critic subagent (opus) reviewed curriculum (16 must-fix, 14 should-fix); feedback applied → CURRICULUM.md v2 with 42 lessons (D-013)
- [x] GATE P1 PASSED (20:50): coverage map in CURRICULUM.md maps every WHAT-TO-TEACH sub-topic to ≥1 lesson with a step and a check

## P2 — Answer key (reference/)
- [x] Scaffold reference/ Nx workspace (Nx 24.0.5, Angular 22.2, vitest-angular) + ledger-api project.json → lesson-01-start
- [x] Lessons 01–05 rebuilt for v2 (wrapper step, enforcer, prototype bean, conditional bean) — history rewritten, tags verified
- [x] Phase 1 complete: lessons 01–08 tagged and verified (start fails / solution passes / earlier pass)
- [x] Phase 2 complete: lessons 09–14 tagged and verified
- [x] Angular phase (15–22) built by a Fable subagent, cherry-picked onto main after lesson 14, tagged and verified
- [x] L23 (contract) and L24 (Maven plugin → Spring interfaces) built, rebased onto lesson-22-solution, tagged
- [ ] Lesson 43 (Maven troubleshooting lab) DELEGATED to a Fable subagent on worktree reference-lab43 (side branch from lesson-08-solution)
- [x] L25 (implement the contract) and L26 (generated Angular client, cached target) tagged; history rewritten from L07 so `-pl ledger-app -am spring-boot:run` works (D-018); lesson 43 built on side branch (maven-lab) and re-based
- [x] L27–L31 built, verified and tagged (springdoc + drift test, security basics, JWT, Angular auth, authorization) — main = lesson-31-solution; D-P2S-01…04
- [ ] NEXT: Fable builders for L32–36 (Nx deep-dive), then L37–39 + 44 (contract-first Express microservice, generated Java client, end-to-end walkthrough), then L40–42; writers (opus) for phases 5+ as tags finalise; round-3 design review (opus)
- [ ] Build each lesson in order, tagging lesson-NN-start / lesson-NN-solution, with per-lesson checks
- [ ] `npm run check -- NN` runs one lesson's checks; scripts/verify-all.sh
- [ ] GATE P2: every lesson's checks FAIL at start, PASS at solution; earlier lessons still pass

## P3 — Course app
- [ ] Course app build DELEGATED to a Fable subagent (owns course/**, scripts/start.mjs, root package.json) — started 20:20
- [ ] Helper server (Node/Express): progress JSON, checks (streamed), hints, diffs, IDE process mgmt, reset
- [ ] Course UI (Angular): dashboard, lesson view, split pane, build drawer, sidebar, top bar, quiz, themes, shortcuts
- [ ] Embedded IDE (code-server or openvscode-server) on practice/ with Java + Angular extensions
- [ ] Playwright screenshots (dashboard, passing checks, failing checks, diff, quiz) × dark/light × 1440/1024
- [x] Design review round 1 (opus): NOT YET — fixed by the P3 builder
- [x] Design review round 2 (opus): NOT YET — both majors fixed by the P3 builder (commit aa6865d: OLED IDE via [Dark Modern] scope + migration, pixel-asserted; kit collision auto-fix + render-check v2; minors done; 18 screenshots)
- [ ] Design review round 3 (opus) — NOT YET LAUNCHED (user's 50% rule; launch next session)
- [ ] GATE P3: `npm start` launches everything; design reviewer approves

## P4 — Lessons
- [x] Lesson content written + validated for 01–26 and 43 (writers W1–W7); phases 5–8 (27–42, 44) as their tags finalise
- [ ] Writer fix pass (opus): render-check width/overflow items (01–05, 08–14), L17 serve recipe → `nx serve ledger-api`, L11 check-file edits, deprecated `withFetch()`; CURRICULUM says ledger-contract's webmvc dep is `provided` but the key uses compile scope (fix CURRICULUM)
- [x] Content validator built: course/tools/validate-content.mjs (+ render-check.mjs by P3); first run: 11 lessons pass, L10 (label length) and L15 (legends) need writer fixes, width warnings
- [ ] GATE P4: validator passes for all lessons

## P5 — Learner test + fact-check
- [ ] Fresh learner subagent completes every lesson from lesson-01-start using only lesson text + hints
- [ ] Fact-checker subagents verify each phase against official docs
- [ ] Fix all findings; re-run scripts/verify-all.sh
- [ ] GATE P5: learner completes every lesson; no unresolved fact-check errors

## P6 — Polish
- [ ] README.md (prerequisites, `npm start`, how the course works, troubleshooting)
- [ ] Final full screenshot pass → screenshots/
- [ ] MORNING_REPORT.md
- [ ] DEFINITION OF DONE: all gates pass; `npm start` from a fresh terminal opens lesson 1 with the IDE on practice/

## STATUS 2026-12-16 10:00 (latest)
- All 44 lessons written, fact-checked, validator 44/44, render-check all pass. Design review round 5: PASS; its six SHOULD-FIX fixed (ed7756e). README + ARCHITECTURE written. CLI `npm run lesson -- start|hint|diff|apply|reset`.
- P5 learner test: NOT YET — `.course-state/learner-test/REPORT.md`. BLOCKER B1 (IDE creates ledger-contract/target/test-classes → reactor `-Dgroups` checks fail in 25,27,28,29,31,38,41,44) → answer-key builder af16a1ae8ebe52e80 RUNNING (fix + queued nits + full verify-all; will list lesson text updates). MAJOR M1 (quiz options never shuffled) + app minors → app builder a96cc0b36ab5785bf RUNNING.
- AFTER THEM: opus pass applying lesson-text updates (builder's list + learner-test minors: L09 step 7 `-q` hides "Tests run: 3"; L17 step 1 and L01 step 8 need `--output-style=static`; L03 di-style check messages are the app builder's); re-run learner test on B1 lessons with the IDE open; recreate practice/ fresh; MORNING_REPORT.md; push (answer-key remote needs the user's force push).

## STATUS 2026-12-16 04:45 (latest)
- Answer key COMPLETE: all 44 lessons tagged; verify-all for 37–44 start-fails/solution-passes; every lesson passes at lesson-42-solution (`.course-state/final-42.log`); end-to-end run from a clean clone done (dev 3 processes + packaged jar). Tags pushed (remote `main` still needs the user's force push).
- Course app builder DONE (114dc41): highlighting, motion, kit fixes; gate passes except motion-check (frame drops on lesson<->Settings at 2560 in headless). Design review round 5 RUNNING (opus) → `.course-state/review5/REPORT.md`.
- Lessons written: 01–41, 43, 44. Lesson 42 writer RUNNING. Fact-check done and fixes applied for 01–36 + 43; 37–44 not yet fact-checked.
- README + ARCHITECTURE writer RUNNING (opus).
- `~/.m2/repository/dev/ledger` holds 24 metadata files (no jars) from lesson 42's deploy; the user's permission system declined deleting it — leave it, documented in README/lesson 42.
- TODO: fix round-5 findings (Fable builder a96cc0b36ab5785bf); fact-check 37–44; P5 learner test (fresh practice/); MORNING_REPORT.md; fresh `npm start` test; reset `.course-state/settings.json`; answer-key nits needing a tag rewrite are listed in the builder's report (L22 title, L44 yaml comment, L40 header comment, L41 secret validation, L37 Content-Disposition, plus the older list) — NOT applied, record in MORNING_REPORT.

## ▶ RESUMED 2026-12-16 04:20 — running: answer-key builder (L42 tag + verify-all), app builder (gate), opus writers L44/L40/L41, fact-check fixer (01–05, 09–24, 27–35), fact-check+fix (06–08, 25, 26, 36, 43). State when last paused (2026-12-13 13:07):
State at the pause (supersedes the older pause notes below where they differ):
- **Answer key (builder af16a1ae8ebe52e80, Fable, stopped mid-task):** lessons 44, 40, 41 tagged start+solution; lesson 42: `lesson-42-start` tagged, solution COMMITTED on main (a225c20) but NOT yet tagged/verified. Uncommitted root files are the builder's: DECISIONS.md, checks for L01/L02/L08 (tolerant version handling after the 1.0.0 release), L36 plugins-shape, L41 jar-smoke, untracked `42-repositories-settings-release/`. Next for it: finish L42 checks, tag lesson-42-solution, full `scripts/verify-all.sh`, end-to-end run, report. See BLOCKERS.md B-P2M-01.
- **Course app (builder a96cc0b36ab5785bf, Fable, stopped mid-task):** highlighting + navigation motion committed (91ff00c), tools committed (ba250c6). Uncommitted: `course/diagrams/src/svg.ts`. Next: finish kit fixes, run the full gate (tests, build, validator, all-lessons render-check, screenshots), report.
- **Lessons:** 37, 38, 39 written, validated, render-checked, committed. Still to write (opus, WRITER-BRIEF.md): 44, 40, 41, 42 (42 after its solution tag).
- **Fact-check (opus) reports in `.course-state/factcheck/` (git-ignored):** 01–05, 09–16, 17–24, 27–35 fully reviewed. TO APPLY: MUST-FIX L05 `LEDGER_BANK_NAME` → `LEDGER_BANKNAME` (verify relaxed-binding behaviour by running it first); MUST-FIX L13 trap "lock outside a transaction" (declared query methods get no transaction; run it, quote the real exception); SHOULD-FIX L01 line 581 (three POMs above yours), L04 Mallory's id, L11 `:::docs` quote not verbatim, L16 effect quote attribution; NITs per report. L29 250-characters fix already applied. STILL TO CHECK: content of 06, 07, 08, 43, end of 25, 26, 36, then 37–44.
- **Then:** design review round 5 (opus), answer-key cleanup rewrite (list in the older notes), P5 learner test, P6 README + MORNING_REPORT.md, fresh `npm start` test. Answer-key GitHub `main` still needs the user's force push. Stray worktrees `reference-angular`, `reference-lab43` remain (lab43 is needed for lesson 43's side branch).
No agents, no servers running. Three agents were stopped MID-TASK with uncommitted work left in the working trees (do not discard it; resume the same agents with SendMessage so they pick it up):
1. **Answer-key builder `af16a1ae8ebe52e80` (Fable)** — lessons 37, 38, 39 are tagged (reference main = lesson-39-solution); it was in the middle of **lesson 44** (correlation id): reference/ has uncommitted edits (CorrelationIdFilter.java, NotificationsClientConfig, both contracts, apps/notifications/src/app.ts, web data-access, a test) and the root repo has uncommitted course/content/lessons/37-*/checks.json + untracked 39-*/ (its checks/notes — verify + commit). Resume: "Resume: you were stopped mid lesson 44; check git status in reference/ and the root repo, commit the lesson 37/39 root files, finish 44, then 40, 41, 42 and the final verification + end-to-end run as briefed."
2. **App builder `a96cc0b36ab5785bf` (Fable)** — review-4 fixes are committed (05474fb). Stopped while implementing: page/pane transitions + manual highlighting (CLAUDE.md "NAVIGATION MOTION AND HIGHLIGHTING") and eight diagram-kit/validator fixes from the figure passes. Uncommitted WIP in course/diagrams/src (boxes, sequence, stack, timeline, svg, text, validate + spec), course/server/src (app.ts, settings.ts, highlights.ts, anchoring.spec.ts, kit-features.spec.ts), course/ui/src/app (core/*, highlights/). The tree may not build until it finishes. Resume: "Resume: you were stopped mid-work; check git status, finish transitions + highlighting + the 8 kit items, run the gate and the all-lessons render-check, leave the server running, report."
3. **Design reviewer round 5 `ae9a5efb60cbb1d7b` (opus)** — stopped before a verdict (partial material in .course-state/review5/). Do NOT resume: launch a fresh round-5 review AFTER the app builder finishes, covering review-4 fixes + transitions + highlighting (brief as in the transcript; add the two new features).
**Done and committed/pushed:** lessons 01–36 + 43 written in the prof-notes style (validator: 37 passed, 0 failed); figures for all 37 pass render-check at 2560×1440 and 1512×982 in both themes; answer key 01–36 verified (15–36 at tags: 0 problems; all 37 lessons pass at lesson-36-solution).
**Then:** opus writers for 37, 38, 39, 44 (as soon as 44 is tagged) and 40–42; answer-key cleanup rewrite (L03 Javadoc, L14 unused import in a course-owned test, TokenService FACTOR_* filter, L27 check message) when main is quiet; full verify-all; P5 learner test + fact-checkers (enforce PROF-NOTES STYLE, DIAGRAM DENSITY, ONE APP CONNECTED); P6 README (incl. @nx/maven/~/.m2 warning) + MORNING_REPORT; `rm -rf practice` + fresh-terminal `npm start` test. Check .course-state/settings.json is back to defaults (auto sizes) before the user's first run. GitHub: course repo pushed; answer-key `main` + stale tags need the user's force push.

## (was) ▶ RESUMED (user: "continue. dispatch all agents") — running now
Course app running on :4300 (shared; agents must not stop it). Background job: verify 15–36 at their tags + earlier lessons at lesson-36-solution → .course-state/verify-32-36.log.
Agents (resume with SendMessage if interrupted): answer-key builder L37–39, 44, 40–42 `af16a1ae8ebe52e80` (Fable; waits for the "L36" line in the verify log before touching reference/); writers L32–34 `a31b039b6ce737a71`, L35–36 `a54b37c44d832fabd` (opus); figure fixers 01–16+43 `a3f9976602f20cfdf`, 17–31 `a75d548f112618b64` (opus); design reviewer round 4 `ac9060a320405c913` (opus → .course-state/review4/REPORT.md).
After they report: builder fixes from the review (resume `a96cc0b36ab5785bf` or a fresh Fable agent); writers for 37–42, 44; answer-key cleanup rewrite; full verify-all; P5; P6.

## (was) ⏸ PAUSED BY USER (2026-12-12 evening)
**State (all committed; course repo pushed):**
- Answer key: lessons 01–36 + 43 tagged (reference main = lesson-36-solution, clean). The L32–36 builder `a3f05d60b2f50aa30` was stopped during its FINAL verification ("full earlier-lessons pass at lesson-36-solution + regression of patched Angular checks at their old tags") — resume it with SendMessage to finish that and report, or just run `bash scripts/verify-all.sh` (full) and read its lesson NOTES.md.
- Lessons: all 32 with an answer key at the time (01–31, 43) are written in the prof-notes style, validator 0 errors. Not yet written: 32–36 (answer key ready), 37–42, 44 (no answer key yet).
- Course app: redesign landed (commit 740a6dc): angular.dev-style layout, light + true-black dark, /settings, new lesson blocks, kit additions (doc: course/diagrams/README.md), "Check my work" vs solution + reveal, `npm run compare -- NN`, target screens 2560×1440 and 1512×982.
- Render sweep (new render-check, partial — stopped): 20 lessons pass; FAIL: lesson 01 (figure 1.6 label collision), 15 (8 problems), 20 (17 problems), 21 (1); lessons after the stop point not checked (see .course-state/render-sweep.log; rerun the loop over all lessons with the app running).
- Design review round 4 (opus, new brief) was stopped mid-run — relaunch fresh (brief in the transcript: both themes, 2560/1512, measure gutters on the 27-inch: the 1100px text cap leaves ~300px empty each side; user complained about margins → likely raise the default cap/size at ≥2200px).
- GitHub: course → github.com/Ashhab95/ledger-course (pushed). Answer key → github.com/Ashhab95/ledger-course-answer-key: tags pushed; `main` needs a force push after local history rewrites (denied by the permission system; user must run `git -C reference push --force-with-lease origin main` or allow it).
**Next actions, in order:** (1) finish verification of 32–36 (full verify-all); (2) rerun the render sweep, then one opus "figure fix" agent per failing lesson group (01, 15, 20, 21 + whatever else fails) — also convert the figures writers flagged to `sequence`/panel links; (3) fresh design review → builder fixes (27-inch gutters, light code-comment contrast, leftovers) until APPROVED; (4) opus writers for lessons 32–36 (brief: course/content/_shared/WRITER-BRIEF.md); (5) answer-key cleanup rewrite (list in the log below: L03 Javadoc, L14 unused import in a course-owned test, TokenService FACTOR_* filter, L27 check message) then Fable builders for L37–39+44 and L40–42, then their writers; (6) full verify-all, P5 learner test + fact-checkers (must enforce PROF-NOTES STYLE, DIAGRAM DENSITY, ONE APP CONNECTED), P6 README + MORNING_REPORT; `rm -rf practice` and a fresh-terminal `npm start` test.

## (was) ▶ RESUMED 2026-12-12 (model Fable 5.2, effort high)
**Done so far this session:** answer-key history rewritten by script (generated client files scrubbed from 07–26 + 43; L11's two test edits moved into lesson-11-start; `withFetch()` dropped from 17+; MoneyPipe uses a literal symbol from 16+; TransactionsPage resets `page` via linkedSignal from 21+ with a new spec test) — all 64 tags re-pointed, backups on branches `backup/pre-clean-main` / `backup/pre-clean-lab` (delete after verify-all passes); L17/L30 structural checks updated. NEW USER INSTRUCTION: teach in the style of ../COMP 310/Lecture Notes/Prof-Notes-*.pdf → CLAUDE.md "PROF-NOTES STYLE" + D-019.
**Verified:** `verify-all --from 11 --skip-earlier` after the rewrite → 0 problems (L21 structural check updated for linkedSignal); backup branches deleted.
**User instructions received 2026-12-12 (all in CLAUDE.md):** PROF-NOTES STYLE (D-019); UI DESIGN = flat, no glass, light + dark with toggle, /settings page (D-020; the old-brief round-3 review was stopped); DIAGRAM DENSITY (≥4, typically 5–8 figures per lesson, arrows); ONE APP, CONNECTED (every example/exercise is Ledger).
**Running agents (launched 2026-12-12; resume each with SendMessage "Resume: you were interrupted; check git status/log for your folders and continue" if interrupted):**
- course-app builder `a96cc0b36ab5785bf` (Fable): angular.dev-style flat redesign, light + true-black dark, /settings, new lesson blocks, validator update (per-lesson figure numbers), kit additions.
- answer-key builder `a3f05d60b2f50aa30` (Fable): L32–36.
- writers (opus, brief = course/content/_shared/WRITER-BRIEF.md): pilot L17 `a323e180b19a2a934`; rewrites 01–04 `a0c114949059a84e7`, 05–08 `a1bf80ab05875bf29`, 43+09+10 `a7f5586b82866b32b`, 11–14 `a5060256168e5aeef`, 15/16/18 `a58b157b7645b91e4`, 19–22 `a4cd8ab6969d5c275`, 23–26 `a7e02a5e657943df2`; new 27–29 `a999889bd71e16458`, 30–31 `a7ff2f757deb8b65f`.
**Next:** when the app builder reports → fresh opus design review (both themes, settings, angular.dev feel, #000 assertions) and a render-check + validator sweep over all lessons (writers could not render-check new blocks); after L32–36 → builders L37–39+44, L40–42 and their writers; full verify-all; P5; P6. Git: no remote configured yet (user said to push when possible — needs a repo URL or permission to create one).

## (was) ⏸ PAUSED BY USER (2026-12-11, after the L27–31 builder finished)
**State:** answer key 32/44 lessons tagged (01–31 + 43), all verified start-fails/solution-passes at build time (full verify-all last run at 26: 0 problems). Content written + validated: 01–26 and 43. Course app: round-3 fixes landed (commit aa6865d), round-3 design review NOT yet run. No agents running.
**Next actions, in order:** (1) history cleanup on reference main while quiet: scrub `libs/api-client/src/generated/**` from lesson-07-solution…lesson-26-start, move L11's AccountService constructor test edits into lesson-11-start, fix L21 TransactionsPage page-reset bug (+spec), then re-tag and spot-check; (2) launch the round-3 design reviewer (opus); (3) Fable builder for L32–36 (brief like the L27–31 one; CURRICULUM.md + check conventions; EARLIER_ONLY sets); (4) opus writers for L27–31; (5) writer fix pass (items 5–7 below); then L37–39+44, L40–42, full verify-all, P5 learner test + fact-checkers, P6 README + MORNING_REPORT. User rule: stop with ~50% session usage left.
**Notes from the L27–31 builder:** `ContractDriftTest` is the one check file the learner edits by design (lesson text must say so); `ContractConformanceTest` could be extended to AuthApi/AdminApi; BCrypt hashes, 401/403 bodies in the L28/29/31 NOTES.md.

## ▶ RESUMED 2026-12-11 — all seven agents resumed via SendMessage; stale worktrees pruned; generated client files untracked in reference (L26 amended)
## (was) ⏸ PAUSED BY USER (2026-11-10 ~00:05)
**State:** answer key = 27 lessons tagged on `reference` main (01–26 linear, 43 on branch `maven-lab`); `scripts/verify-all.sh --to 43 --skip-earlier` → **0 problems** (every built lesson fails at start, passes at solution; log: .course-state/verify-skip-earlier.log). Lesson content written: 01–14 (W1–W3 done); validator live (course/tools/validate-content.mjs); course app built, design review round 2 = NOT YET (2 majors: IDE theme scope "Dark Modern", diagram-kit label collisions + render-check) with fixes in progress.
**Agents to RESUME via SendMessage (their transcripts persist; say "Resume: you were interrupted by a rate limit; continue exactly where you stopped (check git status for uncommitted work in your folders first)"):**
- course-app builder `aa29710c4bfa1cf24` — round-3 design fixes (had uncommitted edits in course/diagrams, course/content/ledger-map.json, course/content/_sample); after it reports, spawn a fresh opus design reviewer for round 3.
- S1 answer-key builder `a7f03f709f034bef7` — L27–L31 (had only read docs; nothing committed; reference main is clean at lesson-26-solution except a tracked `libs/api-client/src/generated/.openapi-generator/FILES` to `git rm --cached` + amend).
- writers: W2 `a683151185a15cd60` (updating L07 for the pluginManagement fix; uncommitted edits in lessons 06/07), W4 `a5dc1a177ffe7d276` (L15–18, was writing L18), W5 `a64a8a952d97a5cf6` (L19–22), W6 `aac3162306c40228b` (L23–26, just started), W7 `a341635cbbb60a0a3` (L43, just started).
**Open items found by writers (fix on resume):**
1. L11's solution changes the AccountService constructor, which edits the L03/L08 check tests (AccountServiceTest, AccountServiceNormalisationTest) — against the policy ("learner never edits check files"). Proper fix: move those test edits into the L11 START delta (rewrite from lesson-11-start with `ref-tag untag`-style replay, re-tag 11–26) and tell W3's L11 text to drop that recipe step. Alternative if time-boxed: keep W3's wording (learner edits the two tests) and log a BLOCKERS.md note.
2. CURRICULUM.md links that 404: Flyway "migration-command-naming-patterns" page; Jakarta Persistence spec URL needs `.html` (writers substituted working URLs).
3. (RESOLVED 2026-12-11) CURRICULUM 404 links replaced.
4. Generated `libs/api-client/src/generated/**` files leaked into commits lesson-07-solution … lesson-26-start during the run-skip history rewrite (`git add -A` while the worktree held generated output). Clean them out of history (filter the paths from those commits, re-tag 07–26 + 43) AFTER the L27–31 builder finishes and BEFORE the full verify-all; also ensure `.gitignore` ignores them from L07 on.
5. From writers W4/W5 (2026-12-11): (a) `withFetch()` is deprecated in Angular 22.2 — relax L17's http-shape check and drop it from the answer key; (b) `getCurrencySymbol` deprecated — MoneyPipe could use a literal; (c) Angular 22 docs teach `@Service()` shorthand — L16 check requires `@Injectable`, lesson explains both; (d) L17's recipe currently tells learners to use `-pl ledger-core,ledger-app spring-boot:run` because the writer saw the pre-rewrite tags — now that the fix is in history, L17 can point back to `nx serve ledger-api` (verify at lesson-17-solution, then ask W4 to edit); (e) answer-key bug L21: TransactionsPage does not reset `page` to 0 when `id` changes (fix in history when main is quiet; add to the L21 spec); (f) old render-check column widths (530/487) should be 540/497.
6. Render-check v2 findings (writer fix pass): lessons 01–04 and 09–14 declare width 640 (656px > 560 max) → set ≤ 544; lesson 05 figure 3 text scales to 10.3px; lesson 08 figure 2 note overflows. Run `node course/tools/render-check.mjs --lesson NN` with the server running.
6b. Figure width: writers now use 520 but the kit renders 520 → 536px vs render-check columns 530/487 (should be 540/497 per the round-2 review). Decide once in the fix pass: kit default 468 or corrected columns; then re-run render-check on all lessons.
7. Validator warnings: many figures use width 640 (target 520); W4/W5/W6/W7 briefed. A final "validator fix pass" (opus) is planned after all writers finish.
**Then continue:** S1 → L27–31; then builders for L32–36, L37–39+44, L40–42; writers per phase as tags finalise; verify-all (full, no --skip-earlier) at the P2 gate; P5 learner test + fact-checkers; P6 README + MORNING_REPORT.

## ▶ RESUMED 2026-11-09 (pending items below applied: UI addendum, D-014, script sort fix; agents resumed)
## (was) ⏸ PAUSED BY USER (2026-11-08 ~21:45)
- User asked to stop gracefully (usage limit). Both background agents (course-app builder, Angular-phase builder) were stopped; their partial work is in course/** (uncommitted files may exist — run `git status`) and the worktree reference-angular/ (branch angular-phase; inspect `git -C reference-angular log --oneline`).
- Reference answer key: lessons 01–11 tagged and verified on `reference` main (lesson-11-solution is HEAD). Next lesson to build: **L12 Transfers** (see CURRICULUM.md v2), then L13, L14; then cherry-pick the Angular branch (L15–L22) onto lesson-14-solution and tag.
- Pending from the last turn (not applied because the run was stopped): (1) CLAUDE.md "UI DESIGN addendum" + DECISIONS D-014 for the user's new instruction — the course UI must have an Apple "liquid glass" feel (Apple system fonts, glass surfaces with backdrop blur, Apple-style easing/animations); (2) fix `Object.keys(...)` ordering in scripts/verify-all.sh and scripts/ref-tag.sh by adding `.sort()` (integer-like keys like "10" sort before "01"); (3) tell the course-app builder about the liquid-glass direction when it is relaunched.
- To resume: launch with prompts/RESUME.md; read PROGRESS.md, CLAUDE.md, DECISIONS.md; re-spawn the course-app builder (Fable, owns course/**) and the Angular-phase builder (Fable, worktree reference-angular) with the briefs in the transcript's spirit; continue L12.

## Log (newest first)
- 2026-12-16 Answer key COMPLETE: lessons 37, 38, 39, 44, 40, 41, 42 built and tagged (reference main = lesson-42-solution). verify-all --from 37: start fails / solution passes for all seven (+43); all 44 lessons' checks pass at the final state; the finished app was run from a clean checkout following its README (dev: three processes; packaged: jar + Express bundle) — browser login, transfer, notification, statement, one X-Request-Id in all three logs. Notes per lesson in course/content/lessons/NN-*/NOTES.md; decisions D-P2M-01…06, blocker B-P2M-01. Open: `~/.m2/repository/dev/ledger` holds deploy bookkeeping (no artifacts) and should be deleted by the user; four answer-key nits need a tag rewrite (see the builder's report).
- 2026-12-12 late night — PAUSED by user. L37–39 tagged; L44 in progress (uncommitted in reference/); app builder mid transitions/highlighting/kit fixes (uncommitted WIP); review 5 stopped without verdict.
- 2026-12-12 night — Figure pass done for lessons 01–16 + 43 (render-check + validator clean; 6.4 and 7.9 now sequence diagrams). Figures for all 37 written lessons now pass render-check at 2560×1440 and 1512×982 in both themes (32–36 checked by their writers). Kit items 6–8 forwarded to the app builder.
- 2026-12-12 night — Figure pass done for lessons 17–31 (render-check + validator clean; sequence diagrams for 19.4, 20.6, 26.5, 30.1, 31.3). Five kit bugs forwarded to the app builder, which is also building page transitions + manual highlighting (CLAUDE.md "NAVIGATION MOTION AND HIGHLIGHTING").
- 2026-12-12 night — App builder fixed review-4 majors + minors (commit 05474fb; 27-inch: 22px body, 1200px measure, 1440px wide track, 24%/15% empty; contrast fixed; quiz markdown; code wrapping). Design review round 5 launched (opus `ae9a5efb60cbb1d7b` → .course-state/review5/REPORT.md). App left running on :4300.
- 2026-12-12 night — L32–34 written (0 validator errors, render-check clean). ALL 37 lessons with an answer key (01–36, 43) are written in the new style. Remaining content: 37–42, 44 (answer key in progress).
- 2026-12-12 night — L35, L36 written (0 validator errors, render-check clean). Notes: validator link check follows XML namespace URLs in hints.json (404) → have the app builder skip maven.apache.org/POM namespace URLs; L36 leaves @nx/maven registered (targets prefixed `mvn-`, analyzer uses system mvn; its mvn-install tasks write ~/.m2/repository/dev/ledger if run) — accepted, taught in L36; final README must tell the learner.
- 2026-12-12 night — VERIFIED: lessons 15–36 fail at start / pass at solution (0 problems); all 37 built lessons' checks pass at lesson-36-solution. Design review round 4 = NOT YET (5 majors: 27-inch margins/type, light code-comment contrast, figure sub-label contrast, quiz backticks, code wrapping; report .course-state/review4/REPORT.md) → forwarded to the app builder a96cc0b36ab5785bf; round 5 review after it reports.
- 2026-12-12 evening — PAUSED by user. App redesign landed; L32–36 tagged (final verification unfinished); render sweep partial (01, 15, 20, 21 fail); design review round 4 stopped mid-run. No agents or servers running.
- 2026-12-12 — L11–14 rewritten (0 validator errors; figures at width 468 pass the old render-check). ALL 32 lessons with an answer key (01–31, 43) are now in the prof-notes style. The stale ~/.m2 ledger jars came from this writer's L13 experiments (`install` in a scratch worktree) — gone now. Answer-key cleanup list (next quiet moment, one scripted rewrite): (1) L03 Account.java Javadoc says lesson 08 → 09; (2) lesson-14-solution adds an unused import to course-owned DepositControllerTest (move/remove); (3) TokenService: keep only real roles (drop FACTOR_*) from L29; (4) L27 springdoc-shape.mjs message `${…}` → `@…@`.
- 2026-12-12 — L43, L09, L10 rewritten (0 validator errors). Old render-check fails every 520-wide figure on "small-text" in the old narrow columns — expected to disappear with the wide fluid column (figures scale up); confirm in the post-rebuild sweep. Only L14 still being written.
- 2026-12-12 — L27–29 written (0 validator errors). Answer-key candidates for the next cleanup (decide, then fix in history or teach as-is): TokenService should keep only real roles (drop FACTOR_*); JWT decoder has no issuer validator (taught honestly in L29); L27 springdoc-shape.mjs message says `${…}` where Boot's parent filters `@…@`; builder NOTES for L28/L29 have small inaccuracies (lessons use measured values). Answer-key GitHub mirror: main is one amended commit behind — force push was denied by the permission system; waiting for the user.
- 2026-12-12 — L01–04 rewritten (0 validator errors). Answer-key nit for the next history touch-up: Account.java Javadoc at lesson-03-solution says "JPA entity in lesson 08" (should be 09).
- 2026-12-12 16:30 — 5-hour limit hit ~13:10; six agents interrupted and RESUMED after reset: app builder a96cc0b36ab5785bf, answer-key builder a3f05d60b2f50aa30 (L32–34 tagged, L35–36 left), writers 01–04 a0c114949059a84e7 (L04 left), 43/09/10 a7f5586b82866b32b (L10 left), 11–14 a5060256168e5aeef (L14 left), 27–29 a999889bd71e16458 (L29 left). Finished writers: 05–08, 15/16/18, 17 pilot, 19–22, 23–26, 30–31. Removed stale ~/.m2/repository/dev/ledger (someone ran install; rule added to the writer brief). Open notes: TokenService copies Spring Security 7's FACTOR_PASSWORD authority into the roles claim (harmless; consider filtering); anonymous 401 header is `Bearer resource_metadata=...` (L29 writer told); InsufficientFunds detail prints 4 decimals.
- 2026-12-12 — L23–26 rewritten in the new style (0 validator errors; render-check pending). Follow-ups for the sweep: figures 25.1 and 26.5 → `sequence` type; 23.2/24.3/26.2 want arrows between panels. Observation (taught as a trap, not a bug fix): the API accepts a JSON number for Money although the contract says string (Jackson coercion).
- 2026-12-12 — Prof-notes style: pilot L17 done (794403e); L15, L16, L18 rewritten (0 validator errors; render-check pending until the app rebuild lands). Validator update + kit `sequence`/`step` landed. Private remotes created; scripts/push.sh.
- 2026-12-11 — S1 done: L27–31 tagged (main = lesson-31-solution). All agents finished. PAUSED by user; resume notes above.
- 2026-12-11 — W6 done: lessons 23–26 content. Content = 27/44 lessons. Only S1 (answer key 27–31) still running.
- 2026-12-11 — P3 round-3 fixes done (aa6865d). Round-3 design review deferred to next session. Running: S1 (27–31), W6 (23–26).
- 2026-12-11 — W7 done: lesson 43 content written (content = 01–22 + 43). Running: P3 round 3, S1 (27–31), W6 (23–26).
- 2026-12-11 — Writers W2 (06/07 fixes), W4 (15–18), W5 (19–22) done; content now 01–22. Still running: P3 builder round 3, S1 (L27–31), W6 (L23–26), W7 (L43). User rule: stop at ~50% session usage → checkpoint here.
- 2026-12-11 — Resumed. Agents resumed: P3 builder (round-3 fixes), S1 (L27–31), writers W2/W4/W5/W6/W7.
- 2026-11-10 00:05 — PAUSED by user. 27 lessons built+verified (verify-all skip-earlier: 0 problems); content 01–14 written; all agents stopped by the rate limit (ids recorded above).
- 2026-11-09 — L25/L26 done; run-skip history rewrite (07–26 + 43 re-tagged); writers W1/W2 done (L01–08), W3–W5 running; validator live; design review round 2 NOT YET (2 majors) → P3 fixing; L27–31 delegated.
- 2026-11-09 — Angular L15–22 merged + tagged; L23–24 rebased on top (main = lesson-24-solution). Curriculum v3 (44 lessons: +43 Maven lab, +44 end-to-end walkthrough; contract-first microservice). Design review round 1 = NOT YET, fixes in progress. Writers W4/W5 launched.
- 2026-11-09 — Phase 2 done (L09–L14). Launched three opus lesson writers for L01–L14. Starting OpenAPI backend lessons on branch openapi-phase.
- 2026-11-09 — Resumed. Applied UI addendum + D-014 + script sort fix. Resumed course-app and Angular-phase builders. Continuing with L12.
- 2026-11-08 21:45 — PAUSED by user before usage limit. L01–L11 done and tagged; agents stopped.
- 2026-11-08 21:20 — Phase 1 done (L01–L08). Angular-phase builder (Fable) launched on worktree branch `angular-phase`; course-app builder notified of policy changes. Working on L09–L14.
- 2026-11-08 20:50 — Critic review applied; CURRICULUM v2 (42 lessons), curriculum.json, CLAUDE/ARCHITECTURE updated; surefire-ran guard added. Next: rebuild L01–L05 history, then L06+.
- 2026-11-08 20:20 — User added TEACHING/LESSON/DIAGRAM STYLE sections mid-run; copied verbatim into CLAUDE.md with observed note conventions + palette; diagram kit planned (D-010, D-011). Critic (opus) and course-app builder (Fable) launched; reference scaffold running. Wrote scripts/check.mjs, scripts/verify-all.sh, L01 checks.
- 2026-11-08 19:55 — P0 gate passed. User added operating rule 7 (subagent models) mid-run; copied into CLAUDE.md. Starting P1 (CURRICULUM.md, ARCHITECTURE.md, then opus critic).
- 2026-11-08 19:35 — Run started; machine inventoried.
