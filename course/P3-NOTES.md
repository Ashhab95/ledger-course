# P3 notes — course app (helper server, diagram kit, UI, launcher)

Running log of what exists, what was verified by actually running it, and open issues. Rewritten 2026-12-12 for the
redesign (docs-style layout, true-black dark + light, Settings, prof-notes lesson blocks, check-against-solution).
The glass-era history is in git (`git log -- course/P3-NOTES.md`).

## What exists

### Diagram kit — `course/diagrams/` (writer-facing reference: `course/diagrams/README.md`)
- TypeScript, zero deps. `renderDiagram(spec, opts)`, `validateDiagram(spec)`, `renderDiagramSafe`. Types: boxes, stack,
  timeline, panels, tree, compare, **sequence**.
- Added 2026-12-12 (all earlier specs render unchanged): numbered **step badges** (`step`) on boxes edges, stack arrows,
  sequence messages and panel links; **curved edges** (`curve`) and **self-loops** (`from` = `to`, `loop` side);
  **links between panels** (`panels.links`); the **sequence** type (lifelines, messages, self-calls, activation bars,
  notes); `sub` lines on boxes/stack/tree/sequence nodes; `size: "compact"` (default width 300); **one accent per panel**
  / per compare side; `` `backtick` `` spans as monospace in captions, look text, notes, panel titles and labels.
- Auto-corrections (reported as validator warnings): node widened to fit its label; pill lifted off an edge it would
  swallow; anything poking above/left of the origin (lifted pill, loop, arc, group border, panel link) shifts the whole
  drawing instead of being clipped; sequence labels are lifted above short arrows and clamped inside the figure; timeline
  tick and marker labels are clamped inside the drawing.
- Sizing: the SVG has a viewBox and its natural width as `--dk-w`; `palette.css` sets `width: 100%; max-width:
  calc(var(--dk-w) / 13.5 * var(--rs))`, so a figure grows with the BODY TEXT SIZE (≈1.26× at 17px, 1.33× at 18px, 1.63×
  at 22px: a 13px label is never larger than the prose) and shrinks to fit a narrower column. Nothing scrolls sideways.
  Minimum natural text 11px. Node `sub` lines use `--dk-sub` (≥ 4.5:1 on every role fill, tested).
- Tests: `course/diagrams/src/index.spec.ts`, `course/server/src/kit-features.spec.ts` (validates and renders every
  JSON example in the kit README).

### Helper server — `course/server/` (Express 5 via tsx, 127.0.0.1:4300, spawns code-server on :4310)
- `markdown.ts`: marked + directives. `:::questions` (three cards + teaser), `:::keyidea Title`, `:::worked Title` and
  `:::yourturn Title` (auto-numbered N.M per lesson; yourturn body split on the RAW text at the first line that is
  exactly `---` outside a fence → `<details class="solution">`), `:::trap Title` (`:::gotcha` alias), `:::tryit Title`
  (bold "Predict first." / "Where to look." get `class="lead"`), `:::answers` (dark panel), `## Takeaways` → `ol.takeaways`,
  `## Suggested reading` → `ul.reading`; older callouts unchanged. H2/H3 get section numbers (17.1, 17.1.1). Code blocks
  have a header bar (file name from the fence meta, else language) and every line is a block (soft wrap, hanging
  indent); `bash|sh|zsh|console|terminal|output` fences are dark terminal blocks, not syntax-highlighted.
- `settings.ts` + `/api/settings` (GET, PUT, POST reset): sanitised/clamped, stored in `.course-state/settings.json`;
  PUT also applies the IDE font size.
- `compare.ts` + `/api/lessons/:id/compare`, `/reveal`, `/solution/apply-file`, CLI `npm run compare -- NN`
  (`compare-cli.ts`): per-file verdicts between `practice/` and `reference@lesson-NN-solution` for the solution delta
  plus the lesson's `files` (check files, generated and git-ignored files excluded; whitespace-insensitive); reveal
  returns both versions and a `git diff --no-index` (yours → solution) per file and records `revealedAt` in progress;
  `applySolution` and apply-file also record it. Progress/curriculum responses carry `revealed`, `unaided`.
- `ide.ts`: OLED overrides scoped to `[Dark Modern]` are now pure `#000000` (incl. `statusBar.inactiveBackground`, the
  colour VS Code uses while the iframe is unfocused); `setIdeTheme`, `setIdeFontSize`.
- Env: `LEDGER_PORT`, `LEDGER_IDE_PORT`, `LEDGER_NO_IDE=1`, `LEDGER_REFERENCE_DIR`, `LEDGER_PRACTICE_DIR`,
  `LEDGER_STATE_DIR` (tests), `LEDGER_IDE_HOME`.

### UI — `course/ui/` (Angular 22 standalone, zoneless)
- Layout modelled on a docs site: slim primary **rail** (brand, Course, Lessons, Settings; shortcuts + theme toggle at
  the bottom: dark → light → match system), collapsible **secondary sidebar** (phases → lessons), main column.
- **Lesson page**, three right-pane modes (pill tabs; `?pane=toc|build|ide`): *On this page* (wide reading column +
  scroll-tracking contents), *Build* (task/hints/checks/solution docked), *IDE* (resizable split, build tools as a sheet
  over the editor; the lesson list folds away below 1800px so the lesson keeps ≥ ~700px at 1512). Split width is
  remembered (`localStorage ledger-course.split`, default 50%). Header card: breadcrumb, big lesson number, title, accent
  rule, status chips, prominent **Check my work**.
- **Check my work** → streamed checks, then the file-by-file comparison (no solution code); **Reveal solution…** (confirm
  once per lesson) → per-file diffs with *Apply solution to this file*, *Apply whole solution*, *Reset to lesson start*.
  Dashboard shows "Solved unaided n/passed" and marks revealed lessons with a dashed chip.
- **Settings** (`/settings`): theme, reduce motion, reading font (sans/serif/dyslexia-friendly, detected locally),
  reading size, code size, line height, column width, solutions expanded, IDE open by default, IDE follows theme, IDE
  font size, reset; live preview. `core/settings.service.ts` applies CSS variables / data attributes on `<html>`, caches
  in `localStorage` (`ledger-course.settings`, read by the inline script in `index.html` before first paint) and saves
  through the server. `?theme=light|dark` overrides the theme for one page load (tools).
- Tokens in `src/styles.css`: both palettes; dark is `#000` on every large surface with hairline borders `#262626`;
  the only translucent colour is `--scrim` (dimmer behind modal dialogs). System font stacks only.
- Type is viewport-aware until the reader sets a value (a size left at its default is "Auto" and is not written inline):
  text 17px (≤ 1700px wide) / 18px / 22px (≥ 2200px); code 15px / 16px; text measure 1100px / 1200px; captions 0.84em /
  16px. Components read `--rs`, `--cs`, `--rc`. At ≥ 2200px code blocks, tables, question cards and the answers panel
  may use a 1440px "wide track" (`--track`); prose, boxes and figures keep the text measure; buttons, chips, sidebar
  and drawer text scale up too.

### Tools — `course/tools/`
- `validate-content.mjs` (+ README): accepts both lesson styles; see the README for the full rule list.
- `render-check.mjs`: real lesson page at 2560×1440 and 1512×982, IDE closed/open, both themes, + min/max column width.
- `screenshots.mjs`: both themes × both viewports + 1280×800 sanity pair; OLED assertions; seeds and restores progress.

## Verified by running (2026-12-12)
- `tsc` clean for `course/diagrams` and `course/server`; `ng build` clean; `npm test` → 84 tests in 5 files (kit,
  kit features/README examples, markdown directives, compare + endpoints + settings on temp git fixtures, curriculum).
- `render-check`: sample (11 figures), lessons 02, 17, 25 pass. Lesson 01 fails on a real overlap in the writer's
  figure 1.6 (two pills, "<parent>: inherit" × "<modules>: build too") — a spec fix for the lesson owner.
- `screenshots.mjs`: 48 OLED/theme assertions pass, no console errors from the course app.
- Token contrast (text/background pairs in both palettes): minimum 5.9:1 dark, 4.5:1 light.

## Design review round 4 → fixes (2026-12-12, report in `.course-state/review4/REPORT.md`)
- **M1 27-inch layout:** viewport-aware type and measure (above); in "On this page" mode the column and the contents
  list are centred as one group (`--free` in `lesson-page.css`, container query units); dashboard `max-width: 1900px`.
  Measured at 2560×1440, lesson 17: text 22px in a 1200px measure, code 16px in a 1440px track, TOC 358px directly
  beside the track; empty width 618px (24%) beside prose and 378px (15%) beside wide blocks (was 768px, 30%);
  dashboard 276px empty of 2176px (was 688px). 1512×982 unchanged (17px, 804px text).
- **M2:** seven `one-light` token colours are darkened on the server (`LIGHT_TOKEN_FIXES`); comments 2.42:1 → 5.44:1;
  a test checks every light token on the code background, white and both diff tints.
- **M3:** `--dk-sub` (light `#2F3642`, dark `#C3CAD4`); worst case 2.64:1 → 5.36:1 light, 4.46:1 → 6.2:1 dark; test over
  every role fill in both palettes.
- **M4:** quiz questions, options, explanations and hints are rendered with inline Markdown on the server.
- **M5:** code lines carry their indentation as `--ind`; continuation lines hang 4ch inside it; `<wbr>` after `.` `(`
  `,`; `overflow-wrap: break-word`; a right-edge comment is its own flex item that keeps its column (`--k`) or drops to
  its own indented line. Copy uses the original source kept in `data-code`. Diff lines use the same `--ind`.
- Minors: no sideways scroll at 1280×800 (pane tabs shrink, TOC ≥ 270px, file rows ellipsise); TOC clamp moved to the
  link with padding on the `<li>`; question cards go single-column below 720px; figure growth tied to text size; diff
  parser drops git's "No newline" marker and the phantom trailing row; one primary run button (lesson header) — the
  drawer's is secondary and the Checks tab keeps only "Compare files only"; build sheet opens at 36% (max 340px);
  every `transition` is transform/opacity only; verdict paths ellipsise from the left.
- Tools opened with `?theme=` no longer flip the shared IDE theme or move the learner's current lesson (`track=0`);
  `screenshots.mjs` sets the IDE theme per pass explicitly.

## Navigation motion and highlighting (2026-12-13, CLAUDE.md "NAVIGATION MOTION AND HIGHLIGHTING")
- **Routes:** `withViewTransitions()`; `styles.css` names three groups (`rail`, `side`, `main`): the rail and the lesson
  list stay put, the outgoing main column fades out (170 ms) and the incoming one fades in and rises 10px (300 ms,
  `cubic-bezier(0.32,0.72,0,1)`). No scale on `main`: it is a very large snapshot on a 27-inch screen. Browsers without
  the API get a CSS `pop-in` on the page root (`html:not(.vt)`).
- **Right pane:** `LessonPage.setMode` runs leave (170 ms, opacity + scale 0.985) → swap → enter (`pop-in` 300 ms) on
  `.side-body`; the IDE iframe stays mounted inside it (`[hidden]`), only the container animates. The pill thumb
  (`shared/segmented-thumb.ts`, used by every `.segmented`) and the rail indicator slide with `transform`.
- **Also animated:** sidebar close (170 ms ease-out before the column closes), dialogs / toasts / highlight popover
  (`animate.enter` / `animate.leave`), reveal file list (staggerless `reveal`), Your-turn solutions (open: `pop-down`;
  close: eased out, then the `<details>` closes).
- **Scroll:** `core/scroll-memory.service.ts` remembers the lesson pane's scrollTop per lesson and restores it only on a
  history move (popstate).
- **Off switches:** `prefers-reduced-motion`, Settings → Reduce motion (`html[data-motion=reduce]`), and tool pages
  (`?theme=…` sets `html[data-tool]`: no entrance animation, no transition delay, view transitions skipped;
  `&motion=1` keeps motion).
- **Highlighting:** `highlights/anchoring.ts` (pure: quote + 32-char prefix/suffix + block index/offset; `locate`,
  `resolveAll`, `reanchor`, `exportMarkdown`), `highlights/dom.ts` (text blocks = `p, li, td, th, h2–h4, dt, dd,
  summary, caption, look`, never inside `pre`/code blocks/SVG; a selection becomes one highlight per block; `<mark
  class="hl hl--colour">` wraps text nodes), `highlights/highlights.service.ts` (server + localStorage cache,
  highlighter mode, last colour). UI: popover in `lesson-article.ts` (four colours, Add note, Copy; on an existing
  highlight: change colour, edit note, Remove), ⌥H = highlight the selection with the last colour, "Highlighter"
  toggle in the lesson header, "Highlights & notes" under On this page (jump, orphans with Remove, Export as
  Markdown), Settings → Highlights (default colour, show/hide, clear a lesson with confirmation).
  Server: `highlights.ts`, `GET/PUT/DELETE /api/lessons/:id/highlights`, `GET /api/highlights`, files in
  `.course-state/highlights/<lesson>.json`.
- **Kit fixes (figure fixers' list):** text widths come from measured per-character advances (SF Pro Text in Chromium);
  a node's `sub` line widens / heightens the box instead of spilling; an explicit `height` never clips notes; sequence
  actor boxes share a height that fits wrapped labels and subs and never exceed their column; timeline marker lines
  break around segment labels; italic notes wrap 5% narrower; unused legend roles warn. Tests in `kit-features.spec.ts`.

## Verified 2026-12-16
- `npm test`: 105 tests in 6 files. `tsc` clean (kit, server). `ng build` clean.
- render-check: all 41 written lessons (01–39, 43, 44) pass at 2560×1440 and 1512×982, IDE closed and open, both themes,
  and at the 640/1600px column settings. Lessons 15, 23, 28, 32 (map node "Parent POM + mvnw") and 13 (timeline label
  on a neighbouring segment) failed after the text-metrics change and pass again after two kit fixes; no lesson spec
  was edited.
- screenshots: 52 OLED/theme assertions pass; highlight popover, note editor, list and the Settings group are in the set.
- motion-check (headless Chromium, software compositing): pane switches have no frame over 32 ms apart from single
  33 ms frames; the IDE iframe is the same element and document after four switches; route changes at 1512×982 have 0–2
  long frames at the DOM swap; at 2560×1440 the two routes that enter or leave the lesson page have 4 and 10 frames of
  33–83 ms, so the tool exits 1 there. Not measured on a real display with GPU compositing.

## Design review round 5 → fixes (2026-12-16, report in `.course-state/review5/REPORT.md`)
- **S1** the dashboard button reads "Start lesson NN" / "Continue lesson NN" for the lesson it opens.
- **S2** `files.hotExit: off` is enforced in the IDE settings on every start (`FORCED_SETTINGS`) and code-server's
  `User/Backups` folder is deleted before it launches (`clearIdeBackups`): no restored unsaved editors.
- **S3** the right-pane switch is ONE view transition (`html.pane-vt`, groups `lesson` and `pane`): the lesson column's
  group resizes over 300 ms while old and new text cross-fade unscaled; the side pane eases out / pops in. The
  class-based leave/enter choreography remains as the fallback for browsers without the API.
- **S4** not-started map labels keep full opacity (`.dk-node--muted text`).
- **S5** `scripts/check.mjs` `cleanOutput()` reduces a Node uncaught-exception dump (internal frames, source excerpt,
  error-object fields, `file://…%20` paths) to the tool's own lines plus `Command failed: …`; grading is unchanged.
- **S6** focus that moves into the IDE iframe while the pointer is not over the IDE is handed back to the lesson pane,
  so shortcuts work on load; the reminder shows only after the learner really enters the editor.
- NITs: sample lesson listed only with `?dev=1`; "content coming soon" legends only while a lesson is unwritten;
  highlights list in reading order; inline code ≤ 40 characters never breaks (longer code gets `class="wrap"`);
  Settings text scales at ≥ 2200px; "Starting the editor…" placeholder until the IDE iframe has loaded.
- **CLI:** `npm run lesson -- start|hint|diff|apply|reset NN` (`course/server/src/lesson-cli.ts`, each with `--help`;
  `apply`/`reset` need `--yes`); `npm run check` defaults to `practice/` when it exists (`verify-all.sh` and
  `ref-tag.sh` pass `--repo reference` explicitly); `npm run compare -- NN --run-checks`.

## Learner test → fixes (2026-12-16, report in `.course-state/learner-test/REPORT.md`)
- **Quiz options are shuffled** (`lesson/shuffle.ts`): one permutation per question, fixed for an attempt, redrawn on
  retry; answers travel by original index, so explanations stay attached. A draw that leaves the first option first
  in every question is redrawn.
- **"Solution applied"** is a state of its own (`progress.appliedAt`, set by Apply whole solution in the UI and by
  `npm run lesson -- apply NN --yes`): counted separately from passed and from in progress, shown as an amber dashed
  chip/dot, and Continue goes to the first lesson that is neither passed nor applied. Passing the checks later turns
  it into "passed · solution revealed".
- **Compare:** a file that differs only in comments (Java/TS/JS/CSS, XML/HTML, YAML/properties/shell, SQL) is "matches
  the solution apart from comments"; a file the solution deletes and the learner no longer has is "deleted, as in the
  solution"; when practice/ has already started a later lesson the result carries a note saying the comparison is
  against today's files. Course-owned test files are still not listed (by design).
- **Start lesson** (UI toast and CLI) lists files it replaced (`.orig` kept) and files it removed.
- **Check output:** `spawnSync … ENOENT` dumps become "… was not found: it does not exist yet …"; lesson 03's
  `di-style` check no longer says "replaced by Spring Data / Flyway" when the files are simply not written yet
  (wording only; what it grades is unchanged).
- **`npm start -- --no-open`** no longer claims to be opening a lesson.
- **motion-check** states what it gates: headless runs gate the IDE iframe and completion only and print frame times
  as information (software compositing); `--headed` gates frame times on the real display. Headed results, 2026-12-16:
  design review 5: pane switches 0 long frames or one of 28–42 ms, routes one frame of 28–89 ms at the DOM swap;
  learner test (before the pane view transition): median 4.2 ms, one frame of 21–38 ms per switch;
  `motion-check --headed` after the pane switch became a view transition: avg 4.2–5.7 ms, p95 ≤ 5.1 ms, 9 of 16
  transitions with no frame over 32 ms, 7 with one or two (33–63 ms; one 155 ms on the first IDE reveal), exit 0.
- Not changed here (lesson text / answer key, owned elsewhere): report items 7, 10, 11 and BLOCKER B1.

## By-hand learner pass → tooling fixes (2026-12-16, reports in `.course-state/learner-test/by-hand/`)
- `scripts/lib/repos.mjs` is the ONE definition of the practice and reference folders (`LEDGER_PRACTICE_DIR`,
  `LEDGER_REFERENCE_DIR`); `scripts/check.mjs` and `course/server/src/config.ts` both use it, so `check`, `lesson` and
  `compare` always grade the same repository.
- `npm run lesson -- init` creates the practice repository through `ensurePractice()`; every other lesson command says to
  run it when the repository is missing.
- `scripts/env.sh` finds its own path under bash and zsh (`LEDGER_ROOT` was the parent of the cwd under zsh).
- `compare --run-checks` reports the run as fresh.
- Compare leaves out a test/spec file only when the course delivers it with the lesson's START delta and the lesson's
  `files` does not list it (`courseOwned()` in `compare.ts`, base = `startBaseRef`); tests the learner writes are
  compared and can be applied one by one. With nothing comparable the summary says the lesson is judged by its checks.
- Lesson 43's `lab-shape` check names the symptom of each break, not the edit. Other lessons' check messages state
  requirements their recipes already give; none was changed.
- Not done: `npm run check` still does not record its result (so `compare` without `--run-checks` may say "no recorded
  run"); compare does not ignore member order.

## Known limitations / to watch
- Highlights live inside one text block each (a selection across blocks becomes several); not inside figures or code
  blocks; a list item that holds both text and a nested list is not a block. Pane switches reflow the lesson column at
  the swap instant (layout, not animated).
- Cross-panel links are straight or single-arc; there is no orthogonal routing between panels.
- The "answer key note" on the reveal screen is the solution tag's commit subject (one line per lesson, not per file);
  the reference repo has no per-file reasons.
- `npm run compare` uses the LAST recorded check result; it does not run the checks itself.
- Keyboard shortcuts cannot be intercepted inside the code-server iframe (cross-origin); the side bar shows a hint.
- Lesson HTML is trusted (`bypassSecurityTrustHtml`) because it comes from our own server.
- `@fontsource-variable/*` are still listed in `course/ui/package.json` but no longer imported (system fonts only).

## Final fix round (learner re-test, round 2)

- **N5, tags swallowed.** `renderInline` now runs `quoteTags` first: outside existing code spans, a tag, a whole simple element or a run of adjacent tags (`<modules><module>ledger-app</module></modules>`) becomes one code span. Both marked instances also render any remaining HTML token as escaped inline code, so no element other than the renderer's own reaches the page from quiz, hint, title or body text. A scan of all 44 lesson bodies found no raw HTML tokens outside code, so lesson pages do not change. The kit already escaped its labels and captions. A unit test renders every `quiz.json` and `hints.json` string in the course and fails on any surviving element or stray backtick; the screenshot pass asserts lesson 01's question 1 and hint 2 in the browser.
- **Hints overflowed the Build pane** once long tags became unbreakable code (seen in the first screenshot of this round): the hint list is now a `minmax(0, 1fr)` grid and hint text wraps anywhere.
- **Silent checks.** A failing check with no output is explained from its command (`explainSilentFailure`): the first `test -e|-f|-d|-x` or `grep -q` clause that does not hold. Shell "No such file or directory" lines and the `<ref *1> Error: spawnSync … ENOENT` form are reworded the same way as the plain ENOENT form.
- **Compare scope.** "Extra file" verdicts are produced only while practice/ is at the lesson being compared, and never for a file the solution tree contains. After moving on, only the lesson's own files are compared and the note says so.
- **npm install.** Start, apply and apply-file return `needsInstall` when `package.json` or `package-lock.json` changed. Chosen behaviour: say so (CLI message with the exact command, a 12 s toast in the app) rather than run a network install unasked; `--install` on the CLI runs it.
- **IDE.** `extensions.autoUpdate: false`, `extensions.autoCheckUpdates: false`, `update.mode: none` are now forced on every start (an older install held the invalid value `"off"`).
- **Dashboard.** The ring and phase bars show done = passed + applied, with the applied share in amber and "N% passed" under the figure. A map part counts as built when each of its lessons is passed or applied.
- **Tools.** `screenshots.mjs` and `motion-check.mjs` honour `LEDGER_PRACTICE_DIR`, `LEDGER_STATE_DIR` and `LEDGER_IDE_PORT`, so the P6 pass ran against a scratch instance on ports 4320/4330.

## Build sheet and divider round (user bug report: "doesn't drag and resize properly")

Found:
- The sheet drag used window listeners with no pointer capture, and the rule meant to disable the IDE iframe during drags (`:host(.is-dragging) iframe`) never matched: the iframe belongs to the `app-ide-pane` child component, outside the lesson page's style scope. The iframe swallowed moves and the release, so the drag froze and never ended.
- The released height was discarded (snap to default or full only).
- code-server takes keyboard focus while it boots, which blurs the window; a first version that ended drags on window blur lost the first drag after page load.
- The tab bar wrapped onto a second row in a narrow sheet as soon as a badge appeared (checks 0/4, hints 3/3), moving the content; at 2560 px with a narrow IDE pane the first tab was cut off.
- Stopping the app left code-server's children (extension hosts, ESLint and JSON servers) alive: the server exited 2 s after a SIGTERM to the parent only.

Fixed:
- `lesson/pane-sizing.ts`: pure sizing rules plus `trackDrag` (pointer capture on the handle; pointermove / pointerup / pointercancel / lostpointercapture on that element; one update per animation frame; a mouse move with no button down ends a missed release). A transparent shield covers the IDE during any drag and the iframe rule now pierces the child scope.
- Sheet: follows the pointer 1:1 from any height including full; release keeps the height (min 160 px, max pane height - 8 px); released under 96 px closes; released at the top = full. Height is stored as `sheetHeight` in the reader settings (helper server + localStorage cache) and re-clamped by a ResizeObserver when the window changes. Expand, double-click and Enter toggle remembered/full (eased); ArrowUp/Down step 24 px (Shift 96), Home smallest, End full; the handle carries aria-valuenow/min/max.
- Divider: same drag tracker, clamped to 480 px lesson / 380 px IDE, stored as `splitPct` in settings (the old localStorage value is carried over once), keyboard Home/End go to the real limits.
- Tab bar: one row at every width; the Check button becomes icon-only under 560 px, badges hide under 420 px.
- Stop path: code-server runs in its own process group; `stopIde()` lists the tree, sends SIGTERM to the group and every descendant, SIGKILL after 3 s, and the server exits only when it is gone. The launcher waits for the server (8 s) and kills the recorded group (`<state>/ide.pid`) as a last resort.
- `npm run pane-check` (`course/tools/pane-drag-check.mjs`, `--headed` optional): 57 checks with real mouse moves across the IDE iframe; `screenshots.mjs` runs them as part of the gate.

## Lesson PDFs (`npm run pdf`)

- **Print layout:** `course/server/src/print.ts` serves `/print/lesson/NN` and `/print/book` (`?theme=light|dark&solutions=end|inline|none`): a standalone document with the app's stylesheet and the diagram palette inlined, no app shell. A4, 20 mm top/bottom and 15 mm side margins, body 15 px (11.25 pt), code 11.5 px.
- **Black to the edge:** Chromium leaves page margins unpainted, so all sixteen `@page` margin boxes get the page colour; the running header ("Lesson NN — title") and footer (course title, "Page X of Y") live in those boxes, one named page per lesson.
- **Fonts:** the text uses Helvetica Neue and Menlo, both system fonts. The app's default `-apple-system` is a variable font that Chromium embeds as Type 3 outlines once per page, which made each PDF about 1.7 MB instead of 1.1 MB. Figures keep the system UI font because their label widths were measured with it.
- **Solutions:** an inline script moves every Your-turn solution to a "Solutions" section; the exercise says "Solution on page N" and the solution links back. Page numbers come from a first PDF pass (pdf.js reads where each link target landed) and are written in before the final pass; the tool fails if filling them in moves anything.
- **Quiz:** all questions and options, then the answer key with every option's explanation on a new page. Hints are not printed.
- **Page breaks:** figures stay with caption and "Look at"; blocks up to 60% of a page are kept whole; code bars stay with their code; table headers repeat; a paragraph ending in a colon stays with what follows.
- **Tool:** `course/tools/pdf.mjs` starts its own helper server (spare port, scratch state, `LEDGER_NO_IDE=1`, `LEDGER_NO_PRACTICE=1`), writes `pdf/<theme>/OO-lesson-NN-slug.pdf` (OO = reading order), `pdf/manifest.json` and `pdf/README.md`. It regenerates a lesson only when the print HTML of that lesson changed (hash in the manifest) unless `--all`. `--combined` adds `ledger-course.pdf` per theme (cover, contents with page numbers, bookmarks).
- **Gate:** `npm run pdf -- --check` fails on a missing PDF, zero pages, anything wider than the text block in the print layout, a dark page edge that is not rgb(0,0,0) (rasterised with pdf.js in Chromium), or a PDF whose content hash is stale. Run it after `npm run pdf` whenever lessons change.
- New dev dependency: `pdfjs-dist` (page count, link targets, rasterising for the edge check).

## Format 3 ("INTUITION FIRST") round

- **Selection:** frontmatter `format: 3`. Without it a lesson is validated and rendered by the earlier rules.
- **Standing map:** `course/content/_shared/map.json` (views `stack`, `click-path`, `workspace`, `architecture`); kit type `map` (`course/diagrams/src/map.ts`, documented in `course/diagrams/README.md`). `course/content/ledger-map.json` is gone: the dashboard draws the `architecture` view of the same file. The server registers the map and the reading order with the kit before every render (`course/server/src/map.ts`).
- **Reading-only lessons:** a lesson has no task when its frontmatter says `task: none` or its `curriculum.json` entry has `"code": false` (the flag the answer-key builder uses) or `"task": "none"`. Such a lesson has no `lesson-NN-start/solution` tags; `startBaseRef` skips it, so the first lesson with a task starts from the empty tree and every later lesson's base is the nearest earlier lesson with a task. `scripts/verify-all.sh` and `scripts/ref-tag.sh` are the answer-key builder's and compute their own order: they need the same skip.
- **Progress:** `POST /api/lessons/:id/read` sets `status: passed` plus `readAt`. Read lessons count as passed (percent, map) but not as "solved unaided". A new learner's current lesson is the first lesson in reading order. Start, diff, apply, compare, reveal and reset answer 409 `no-task`; the CLIs print one sentence and exit 0.
- **Lesson page:** no Build pane, no Build sheet and no Check button for a reading-only lesson; "Mark as read" in the header and at the end. Format 3 opens with a larger lead paragraph; "Parked for later" is appended from the `deferred` frontmatter.
- **Tools:** `LEDGER_CONTENT_DIR` points the server at another content root; `course/tools/make-format3-fixture.mjs` writes one in the new format; `course/tools/terms-first-use.mjs` (`npm run terms`) and the validator's density lint share `course/tools/lib/terms.mjs`.
