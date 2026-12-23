# Lesson 18 — writer notes (P4)

## Sources
- Diff: `git -C reference diff lesson-18-start lesson-18-solution` (account.ts, account-card.ts/.html/.css, account-list.ts/.html, app.ts/.html, styles.css; nx-welcome.ts deleted). Start delta: the two `*.lesson-18.spec.ts` specs; `app.spec.ts` removed (D-P2A-03).
- Checks: `checks.json` (3 checks) and `checks/component-shape.mjs`; `BUILD-NOTES.md` L18 section; D-P2A-01 (array lives in App).

## Real output (worktree of `lesson-18-solution`, `source scripts/env.sh`, `--skip-nx-cache`)
- `npx nx test ledger-web --include='**/*.lesson-18.spec.ts'` → `Test Files 2 passed (2)`, `Tests 5 passed (5)`.
- At `lesson-18-start` the same command fails: `Could not resolve "./account-card"`, `TS2307: Cannot find module './account'`.
- `npx nx build ledger-web` → `main-SFYNUVQZ.js 201.36 kB` raw / `55.30 kB` estimated transfer.
- `npx nx run-many -t test` → `Successfully ran target test for 2 projects` (ledger-web + ledger-api Maven).
- Error messages quoted in gotchas were produced by editing the solution in the worktree and building: NG5002 (no `track`), NG8008 (missing required input), NG8001/NG8002 (component not in `imports`), TS2339 (`account.ownerName` without `()`), TS2365 (`string < number`), NG2008 (missing `styleUrl` file, used in hint 3). Files restored afterwards.

## Docs fetched (2026-11-09/10)
- https://angular.dev/essentials/components · https://angular.dev/guide/components · https://angular.dev/guide/components/inputs (quoted) · https://angular.dev/guide/templates · https://angular.dev/guide/templates/binding · https://angular.dev/guide/templates/control-flow · https://angular.dev/style-guide · https://angular.dev/guide/zoneless (quoted) · https://angular.dev/guide/components/host-elements · https://angular.dev/guide/testing/components-basics (for the JARGON box).

## Verification notes / deviations
- **Style guide and suffixes:** the current angular.dev style guide no longer mentions type suffixes at all; it only says the file name should reflect the class name (`UserProfile` → `user-profile.ts`) and that template/styles share the name. The check's message calls this "the 2025+ style guide drops the Component suffix"; the lesson words it as "file `account-card.ts` holds `AccountCard`" and does not claim an explicit rule.
- **`track` is mandatory:** the control-flow guide never says "required"; verified with the compiler (NG5002). Described as a compiler rule, not a doc quote.
- **Standalone default since 19:** from the components guide ("In Angular versions before 19.0.0, the standalone option defaults to false").
- **`computed` appears in L18** (answer key's `lowBalance`) although signals are L19's topic; the lesson gives a one-sentence definition and defers to L19.
- `track $index` re-sort behaviour (DOM/focus stays with the position) is reasoned from how keyed reuse works, not quoted.
- The Jinja2 comparison and the TypeScript ↔ Python table are the writer's own.
- Figures: 3.1 (tree), 3.2 (boxes), 3.3 (Ledger map, boxes, phase 3 highlighted). Render-checked in dark and light at width 520: no text overflow or overlap.

## Prof-notes rewrite (2026-12-12)
- **What changed:** body rewritten to the prof-notes contract (`:::questions` → 6 claim-titled sections → recipe → `:::answers` → three takeaways → reading). Old "one thing to remember" became the first Key concept; intuition boxes folded into prose; gotchas became `:::trap` boxes; "Where this fits" became the opening refresher section (phase opener) with the Ledger map (Figure 18.1). Figures renumbered per lesson (15.1–15.7). New figures: 15.2 (one tag → card in four steps), 15.5 (imports panels, NG8001/NG8002), 15.6 (zone.js vs zoneless compare), 15.7 (track id vs identity snapshot panels). Boxes: 2 keyidea, 3 worked, 4 yourturn, 2 trap, 1 tryit, 1 jargon (TestBed, kept for the recipe). Validator word count 2482.
- **Re-verified (new measurements):** worktree of `lesson-18-solution`, a throwaway spec (`probe.lesson-18.spec.ts`, not committed) rendered the solution's `AccountList` and two inline variants, then re-bound a fresh array (Alice 125.00, Bob 50.00, Dave 20.00) and compared `<ledger-account-card>` host elements by identity. Output: `track account.id: cards kept 2, created 1, destroyed 1` · `track account: cards kept 0, created 3, destroyed 3` · `track $index: cards kept 3, created 0, destroyed 0` (texts identical in all three). These numbers back question 3, Worked example "Reloading with fresh objects", Figure 18.7 and the `$index` trap.
- **Docs re-fetched:** https://angular.dev/guide/templates/control-flow — quotes used: "Select a property that uniquely identifies each item in the `track` expression"; `$index` offered "for collections that never change". The page does not say `track` is mandatory; NG5002 (compiler) is the evidence.
- `main.ts` → `bootstrapApplication(App, appConfig)` and `<ledger-root>` in index.html: read from the solution tag.
- **Reasoned, not run:** Your turn "Sort by balance" (follows from the measured keyed-reuse behaviour); `Number("")` is 0 (JavaScript semantics); zoneless figure's "plain field in setTimeout sends no notification" (from the zoneless guide's notification list, not measured).
- **Checks text:** the workspace check now excludes `ledger-api` (`npx nx run-many -t test --exclude=ledger-api`); the old lesson said both projects ran. Text updated.
- **Kit:** figure 18.2 could use `step` badges now that the kit has them (labels "1 type-check" … carry the numbers by hand).
- **Validator:** 0 errors, 0 warnings (validator with the prof-notes contract); links 8/8 ok. Render-check pending (no course server on :4300).

**Figure pass (2026-12-12).** Figure 18.2 (render-check ✘, 8 label-outside-node failures at every layout): the mono tag "<ledger-account-card [account]>" wrapped out of its box; the box now says `<ledger-account-card>` with "[account] · account-list.html" as its sub-line, and the hand-numbered edge labels ("1 type-check" …) became `step` badges 1–4 (Look says "at badge 3"); left column narrowed so the badge + label fits its edge. Figure 18.6: the "notifies" pill sat on the middle box's right border; moved up its routed edge into the free gap. Figure 18.1: the muted `ledger-contract` label was auto-shrunk in mono (now sans like its neighbours), legend "phases 1–2" renamed "built in phases 1–2" (it sat next to the identical green Spring swatch). Panel titles of 15.5/15.7 in backticks. Render-check ✔ (7 figures); validator 0 errors, 0 warnings.

## Intuition-first rewrite, format 3 (2026-12-22)

**Idea list, in order.** Run it first (`npx nx serve ledger-web`, the welcome page, a live edit of `app.html` with the real rebuild log and NG8113) → what the browser downloads: a single-page application (curl of the dev server's `index.html`, the four files of a release build) → what Angular is (the hand-written-DOM problem, framework in lesson 00's sense, browser-side stack) → TypeScript (types checked then erased; `Account` interface; lesson 13's money string) → where the app lives (workspace map, folder tree, `main.ts` ≈ `SpringApplication.run`) → what a component is (template + class + selector; the account card; input, computed as "a value that keeps itself up to date", interpolation, `@if`) → panels inside panels (`imports`/standalone, `@for`/`@empty`, property binding, component tree, NG8008/NG8001/NG8002) → `track` (keyed reuse, measured trace, `$index` trap) → task.

**Pictures.** Lobby counter = frontend; the counter is built from reusable panels, each with a face (template) and wiring (class) = component (planned mapping, lesson 18). Added and used consistently: the counter's own door 4200 = the development server's port (lesson 20's forwarding desk sits at that door, as pictures.md plans); "an empty counter frame plus building instructions" = index.html + main.js (SPA); "panels numbered by account" = track by id. Proposed for pictures.md: "empty counter frame + building instructions" (SPA) and "the counter's own door, 4200" (dev server).

**Modelled on.** angular.dev essentials order (Overview → Components → Signals → Templates → DI): this lesson takes "Composition with components" plus the template parts needed for the task; signals and DI go to lesson 19, as the essentials order has it. The "Learn Angular" tutorial starts at "Components in Angular" (page fetched 2026-12-22; it lists no further step titles on the intro page). TypeScript part modelled on the TypeScript handbook's "TypeScript for the new programmer" (types checked, then erased).

**Docs fetched live 2026-12-22.** angular.dev/overview ("Angular is a web framework that empowers developers to build fast, reliable applications that users love."), angular.dev/essentials/components (the four parts, quoted), angular.dev/essentials/signals, angular.dev/guide/signals, angular.dev/essentials/dependency-injection, angular.dev/guide/di/creating-and-using-services, angular.dev/tutorials/learn-angular.

**Run (scratch worktree `.course-state/rewrite/wt-15` at `lesson-18-start`, node_modules symlinked from reference/).**
- `npx nx serve ledger-web --port 18152`: `Application bundle generation complete. [0.796 seconds]`, `Watch mode enabled. Watching for file changes...`, `Local: http://localhost:18152/` (the lesson shows the default port 4200). Dev `main.js` 1.64 MB.
- `curl localhost:18152/`: body is `<ledger-root></ledger-root>` plus `<script src="main.js" type="module">` (and a `/@vite/client` script in the head, elided in the lesson). `curl -I localhost:18152/accounts` → 200 text/html (SPA fallback; parked to lesson 21).
- Replacing `app.html` while serving: `Changes detected. Rebuilding...`, `▲ [WARNING] NG8113: NxWelcome is not used within the template of App`, `Component update sent to client(s).`
- At start, lesson-18 specs: `Could not resolve "./account-card"`, `Could not resolve "./account-list"`, TS2307 ×4.
- After writing the files exactly as listed: `npm run check -- 18 --repo .course-state/rewrite/wt-15` → 3/3.
- `npx nx build ledger-web --skip-nx-cache`: `main-GY5JOHL7.js 201.36 kB` (55.30 kB transfer), `styles-TVASTRCP.css 253 bytes`; `dist/apps/ledger-web/browser` holds favicon.ico, index.html (891 bytes), main-….js, styles-….css. `grep interface` in main-….js: no match; `ownerName:"Alice",balance:"100.00",openedAt:"2026-01-15T10:00:00Z"` present; the badge template compiled to a function containing "Low balance".
- Reused from the earlier notes (still valid for the unchanged answer key): NG8008, NG8001/NG8002, TS2339, TS2365, NG5002 messages; the track trace (kept 2/created 1/destroyed 1; kept 0/3/3; `$index` kept 3/0/0).

**Unverified / reasoned.** "Angular has worked this way by default since version 19" (standalone default) comes from the old notes (components guide). The `@Component` "treat it as a label the compiler reads" framing is a simplification (it is a real TS decorator; Angular's AOT compiler reads its metadata at build time).

**Deferral ledger.** Picked up: lesson 00's "Angular components" (this lesson). Parked: signals / computed / what makes the screen redraw → 16; `app.config.ts` and providers → 16; events (a card telling its parent it was clicked) → 16; `:host` and style scoping → 16; `project.json` → 17 (already parked by lesson 01); talking to the server → 17; `app.routes.ts`, `<router-outlet>`, same page on every address → 18; specs, TestBed, fixture, whenStable → 22; Nx itself → 32.

**No longer has a home.** The old phase-opener endpoint table (endpoint / lesson / used in) and the architecture boxes figure (replaced by the standing click-path and workspace maps). The zoneless / zone.js section and its compare figure: the "what makes the screen redraw" idea moves to lesson 19 with signals, without the zone.js history (lookup). The Python/TypeScript syntax table was replaced by explanations at the point of use. The "What changes in lesson 20?" and "Sort by balance" Your-turns were cut for length.

**Split?** 5,360 prose words, 10 figures. Three big ideas (SPA + Angular + TypeScript as the setting; components and templates; the tree with imports and track). No split needed; if one were wanted, cut before "What a component is" (setting vs building).
