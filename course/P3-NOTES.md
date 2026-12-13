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
  calc(var(--dk-w) * 1.8px)` (compact: 1.4×), so a figure grows with the reading column up to 1.8× and shrinks to fit a
  narrower one. Nothing scrolls sideways. Minimum natural text 11px.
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
- Type: body `--reading-size` 18px (17px at viewport ≤ 1700px), code 15px, captions 0.84em.

### Tools — `course/tools/`
- `validate-content.mjs` (+ README): accepts both lesson styles; see the README for the full rule list.
- `render-check.mjs`: real lesson page at 2560×1440 and 1512×982, IDE closed/open, both themes, + min/max column width.
- `screenshots.mjs`: both themes × both viewports + 1280×800 sanity pair; OLED assertions; seeds and restores progress.

## Verified by running (2026-12-12)
- `tsc` clean for `course/diagrams` and `course/server`; `ng build` clean; `npm test` → 66 tests in 5 files (kit,
  kit features/README examples, markdown directives, compare + endpoints + settings on temp git fixtures, curriculum).
- `render-check`: sample (11 figures), lessons 02, 17, 25 pass. Lesson 01 fails on a real overlap in the writer's
  figure 1.6 (two pills, "<parent>: inherit" × "<modules>: build too") — a spec fix for the lesson owner.
- `screenshots.mjs`: 48 OLED/theme assertions pass, no console errors from the course app.
- Token contrast (text/background pairs in both palettes): minimum 5.9:1 dark, 4.5:1 light.

## Known limitations / to watch
- Shiki's `one-light` comment colour on the light code background is below 4.5:1 (third-party theme; not overridden).
- Cross-panel links are straight or single-arc; there is no orthogonal routing between panels.
- The "answer key note" on the reveal screen is the solution tag's commit subject (one line per lesson, not per file);
  the reference repo has no per-file reasons.
- `npm run compare` uses the LAST recorded check result; it does not run the checks itself.
- Keyboard shortcuts cannot be intercepted inside the code-server iframe (cross-origin); the side bar shows a hint.
- Lesson HTML is trusted (`bypassSecurityTrustHtml`) because it comes from our own server.
- `@fontsource-variable/*` are still listed in `course/ui/package.json` but no longer imported (system fonts only).
