# P3 notes — course app (helper server, diagram kit, UI, launcher)

Running log of what exists, what was verified by actually running it, and open issues.

## What exists
- `course/diagrams/` — TypeScript diagram kit (zero deps). `renderDiagram(spec, opts)`, `validateDiagram(spec)`, `renderDiagramSafe`. Types: boxes, stack, timeline, panels, tree, compare. `palette.css` holds the light/dark palettes (dark default, `html[data-theme="light"]`). Unit tests: `course/diagrams/src/index.spec.ts` (`npm test`).
- `course/server/` — Express 5 helper server (tsx). `src/main.ts` boots on 127.0.0.1:4300, spawns code-server on :4310, creates practice/ on first run. Routes in `src/app.ts` (ARCHITECTURE.md §2.2 + `/api/ide/status`, `/api/ide/theme`, `/api/ide/open-desktop`, `/api/setup/status|prepare`, `/api/map`, `/dev/diagrams`). Env: `LEDGER_PORT`, `LEDGER_IDE_PORT`, `LEDGER_NO_IDE=1`, `LEDGER_REFERENCE_DIR`, `LEDGER_PRACTICE_DIR`.
- `course/ui/` — Angular 22 standalone zoneless app (dashboard, lesson split view, build drawer sheet, quiz, diff view, shortcuts overlay). Built to `course/ui/dist/ui/browser` and served by the helper server.
- `course/content/_sample/` — dev-only lesson exercising all 8 callouts and all 6 diagram types, plus quiz/hints/checks and `sample.diff`.
- `course/content/ledger-map.json` — dashboard architecture map (`boxes` spec; `lessons` per node use the 42-lesson numbering).
- `course/tools/screenshots.mjs` — Playwright screenshot pass (`npm run screenshots`, `--light` for the hidden light palette).
- `scripts/start.mjs` — `npm start`: Node guard (re-exec under nvm Node 24), JAVA_HOME selection, installs/builds on first run, starts server + IDE, opens the browser (lesson 01 on first run, dashboard afterwards), prints a summary; Ctrl+C stops server and code-server.

## Verified by running (2026-11-08/09)
- `tsc` clean for `course/diagrams` and `course/server`; `ng build` clean (329 kB initial); `npm test` → 13 kit tests pass.
- API: `GET /api/lessons/sample` → 6 diagrams, 0 diagram errors, 7 TOC headings, 3 quiz questions, 3 checks, 3 hints. `GET /api/lessons/01` without content → friendly placeholder, no crash. `/api/curriculum` re-reads `curriculum.json` when it changes (42 lessons).
- SSE `GET /api/lessons/sample/check` → `note`, `start`, `result` (durationMs + output tail), `done`; progress.json updated (`passed` when all pass). Hints, quiz grading, diff parsing + per-line shiki highlighting (sample and real `lesson-01` diff from reference/).
- Repo ops against throwaway repos (`LEDGER_REFERENCE_DIR`/`LEDGER_PRACTICE_DIR`, port 4301): first-run practice creation (archive → init → tag → npm install), start lesson (new file copied; modified file 3-way → fallback overwrite + `.orig`; check files always overwritten), idempotent re-start, reset (`--hard` + `clean -fd`), apply solution (copies + commits), missing tag → 409, reset without `confirm` → 400.
- Real first run: reference/ had tags, so the server created `practice/` from `lesson-01-start` and ran `npm install` (6 s cached).
- code-server: spawned by the server, `/healthz` 200, settings.json written then merged (missing keys only), AI chat panel and extension-recommendation popups disabled. Open-file: CLI (`code-server -r`) opens a tab in the live iframe (Playwright-verified); payload URL fallback also verified.
- `npm start` from a fresh login shell (`zsh -l -c`): Node 23 guard re-execs under nvm Node 24; server on 4300 and IDE on 4310 within ~3 s; SIGINT stops both (0 listeners, 0 code-server processes afterwards). Verified three times across the restyles.
- Screenshot pass (`course/tools/screenshots.mjs`): 14 PNGs in `screenshots/`, "No console errors or page errors" (code-server's own `vsda` 404s on :4310 are filtered; they are a known harmless code-server quirk).
- Text-metric calibration: the kit's width estimator vs Inter in Chromium — mean ratio 0.995 over 53 samples, mono exact.

## Design state
- Pure-black OLED is the only exposed theme (D-P3-08); liquid-glass surfaces, Apple system fonts, composited-only motion (D-P3-07/08). Light palette reachable via `?theme=light` (session-scoped) for the diagram render-check.
- The screenshots were taken with a seeded `.course-state/progress.json` (lessons 01–10 passed, 11 started) so the dashboard shows built/active/muted map states; the real progress file was restored afterwards.

## Open issues / to watch
- `practice/` was created from an early `lesson-01-start`; if P2 re-tags lesson 01, delete `practice/` and restart to recreate it.
- Glass panels use `backdrop-filter`; Safari/Chromium render it, Firefox ≥103 too. Reduced-motion users get no aurora drift.
- The embedded IDE keeps its own VS Code theme (`Default Dark Modern`), synced to the course theme through `/api/ide/theme`.
- The lesson article is sanitised with `bypassSecurityTrustHtml` because it comes from our own server (shiki inline styles + inline SVG would otherwise be stripped).
