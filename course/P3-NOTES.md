# P3 notes — course app (helper server, diagram kit, UI, launcher)

Running log of what exists, what was verified by actually running it, and open issues. Newest at the bottom of each section.

## What exists
- `course/diagrams/` — TypeScript diagram kit (zero deps). `renderDiagram(spec, opts)`, `validateDiagram(spec)`, `renderDiagramSafe`. Types: boxes, stack, timeline, panels, tree, compare. `palette.css` holds the light/dark palettes (dark default, `html[data-theme="light"]`).
- `course/server/` — Express 5 helper server (tsx). `src/main.ts` boots on 127.0.0.1:4300, spawns code-server on :4310, creates practice/ on first run. Routes in `src/app.ts` (ARCHITECTURE.md §2.2 + `/api/ide/status`, `/api/setup/status`, `/api/map`, `/dev/diagrams`).
- `course/content/_sample/` — dev-only lesson exercising all 8 callouts and all 6 diagram types, plus quiz/hints/checks and `sample.diff` for the diff view.
- `course/content/ledger-map.json` — the dashboard architecture map (`boxes` spec with `lessons` per node).

## Verified by running (2026-11-08)
- `tsc` clean for `course/diagrams` and `course/server`.
- `GET /api/lessons/sample` → 6 diagrams rendered, 0 diagram errors, TOC of 7 headings, 3 quiz questions, 3 checks, 3 hints. `GET /api/lessons/01` without content → friendly placeholder HTML (no crash).
- SSE `GET /api/lessons/sample/check` → `note`, `start`, `result` (with `durationMs`, output tail), `done` events; progress.json updated (`lastCheck`, status `started`; `passed` when all pass).
- Hints, quiz grading (per-option explanations returned), diff parsing + per-line shiki highlighting (`/api/lessons/sample/diff` and the real `/api/lessons/01/diff` against reference/).
- Repo ops against throwaway repos (`LEDGER_REFERENCE_DIR`/`LEDGER_PRACTICE_DIR`, port 4301): first-run practice creation (archive → init → tag → npm install), start lesson (new file copied, modified file 3-way → fallback overwrite + `.orig`, commit + tag), idempotent re-start, reset (`--hard` + `clean -fd`), apply solution (copies + commits), missing tag → 409 `tag-missing`, reset without `confirm` → 400.
- Real first run happened too: reference/ already had tags 01–05, so the server created the real `practice/` from `lesson-01-start` and ran `npm install` (6 s, cached).
- code-server spawned by the server: `/healthz` 200, settings.json written on first start, `/api/ide/status` ready. Open-file: CLI route opens a tab in the live iframe (Playwright-verified); payload URL route also verified.
- `/dev/diagrams` screenshots in both themes: no console errors.

## Open issues / to watch
- `practice/` was created from an early `lesson-01-start`; if P2 re-tags lesson 01, delete `practice/` and restart to recreate it.
- Text metrics are estimates (no DOM on the server); long labels in narrow nodes shrink to 11.5px — the P4 render-check should still flag overflow.
- code-server `/healthz` reports `"status":"expired"` when no browser is connected; the server treats HTTP 200 as healthy (correct — it is alive).
