# Lesson 15 — writer notes (P4)

## Sources
- Diff: `git -C reference diff lesson-15-start lesson-15-solution` (account.ts, account-card.ts/.html/.css, account-list.ts/.html, app.ts/.html, styles.css; nx-welcome.ts deleted). Start delta: the two `*.lesson-15.spec.ts` specs; `app.spec.ts` removed (D-P2A-03).
- Checks: `checks.json` (3 checks) and `checks/component-shape.mjs`; `BUILD-NOTES.md` L15 section; D-P2A-01 (array lives in App).

## Real output (worktree of `lesson-15-solution`, `source scripts/env.sh`, `--skip-nx-cache`)
- `npx nx test ledger-web --include='**/*.lesson-15.spec.ts'` → `Test Files 2 passed (2)`, `Tests 5 passed (5)`.
- At `lesson-15-start` the same command fails: `Could not resolve "./account-card"`, `TS2307: Cannot find module './account'`.
- `npx nx build ledger-web` → `main-SFYNUVQZ.js 201.36 kB` raw / `55.30 kB` estimated transfer.
- `npx nx run-many -t test` → `Successfully ran target test for 2 projects` (ledger-web + ledger-api Maven).
- Error messages quoted in gotchas were produced by editing the solution in the worktree and building: NG5002 (no `track`), NG8008 (missing required input), NG8001/NG8002 (component not in `imports`), TS2339 (`account.ownerName` without `()`), TS2365 (`string < number`), NG2008 (missing `styleUrl` file, used in hint 3). Files restored afterwards.

## Docs fetched (2026-11-09/10)
- https://angular.dev/essentials/components · https://angular.dev/guide/components · https://angular.dev/guide/components/inputs (quoted) · https://angular.dev/guide/templates · https://angular.dev/guide/templates/binding · https://angular.dev/guide/templates/control-flow · https://angular.dev/style-guide · https://angular.dev/guide/zoneless (quoted) · https://angular.dev/guide/components/host-elements · https://angular.dev/guide/testing/components-basics (for the JARGON box).

## Verification notes / deviations
- **Style guide and suffixes:** the current angular.dev style guide no longer mentions type suffixes at all; it only says the file name should reflect the class name (`UserProfile` → `user-profile.ts`) and that template/styles share the name. The check's message calls this "the 2025+ style guide drops the Component suffix"; the lesson words it as "file `account-card.ts` holds `AccountCard`" and does not claim an explicit rule.
- **`track` is mandatory:** the control-flow guide never says "required"; verified with the compiler (NG5002). Described as a compiler rule, not a doc quote.
- **Standalone default since 19:** from the components guide ("In Angular versions before 19.0.0, the standalone option defaults to false").
- **`computed` appears in L15** (answer key's `lowBalance`) although signals are L16's topic; the lesson gives a one-sentence definition and defers to L16.
- `track $index` re-sort behaviour (DOM/focus stays with the position) is reasoned from how keyed reuse works, not quoted.
- The Jinja2 comparison and the TypeScript ↔ Python table are the writer's own.
- Figures: 3.1 (tree), 3.2 (boxes), 3.3 (Ledger map, boxes, phase 3 highlighted). Render-checked in dark and light at width 520: no text overflow or overlap.
