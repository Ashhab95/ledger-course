# Lesson 18 — writer notes (P4)

## Sources
- Diff: `git -C reference diff lesson-18-start lesson-18-solution`; start delta `app.routes.lesson-18.spec.ts`. Checks: `checks.json`, `checks/routing-shape.mjs`, BUILD-NOTES L18, D-P2A-05.

## Real output (worktree at `lesson-18-solution`, `--skip-nx-cache`)
- Spec: `Test Files 1 passed (1)`, `Tests 5 passed (5)`.
- Build: initial `chunk-….js 272.10 kB` + `main 6.10 kB` (initial total 278.71 kB); `Lazy chunk files | account-detail-page | 1.96 kB`.
- Experiments (files restored afterwards): redirect without `pathMatch` → `NG04014: Invalid configuration of route '{path: "", redirectTo: "accounts"}': please provide 'pathMatch'. …` (all 5 specs fail); `**` first → 3 failures incl. `expected '/' to be '/accounts'` and `Unexpected routed component type. Expected _AccountDetailPage but got _NotFoundPage`; extra static import of AccountDetailPage → lazy chunk 72 bytes, initial chunk 273.75 kB.
- Component reuse: a throwaway harness spec navigating `/accounts/1` → `/accounts/2` got the same instance, `id()` = `'2'`, and a second request. Deleted afterwards.

## Docs fetched
- angular.dev: guide/routing, routing/define-routes, routing/show-routes-with-outlets (quoted), routing/navigate-to-routes, routing/read-route-state, routing/loading-strategies, routing/redirecting-routes, routing/common-router-tasks, api/router/withComponentInputBinding (quoted), api/router/RouterLinkActive, api/router/testing/RouterTestingHarness, ecosystem/rxjs-interop/take-until-destroyed.
- RxJS 7.8.2 `switchMap`/`catchError` descriptions read from `node_modules/rxjs/src` (rxjs.dev is a JS-rendered SPA WebFetch could not read).

## Unverified / notes
- `href` full-reload behaviour and `routerLinkActive` default (non-exact) matching are described from Angular semantics; the fetched pages do not state them verbatim.
- The docs do not mention that a static import defeats lazy loading; shown with real build numbers instead.
- `| date: 'mediumDate'` output example ("Jan 5, 2026") matches the backend seed date 2026-01-05; not rendered in a test.
- Figures 3.9 (tree, right) and 3.10 (stack); render-checked dark + light at 520, validator clean.

## Prof-notes rewrite (2026-12-12)
- **What changed:** body rewritten to the prof-notes contract (questions → 5 claim-titled sections → recipe → answers → 3 takeaways → reading). Listings now match the solution tag exactly (the old lesson had added `// ←` comments to app.routes.ts, app.ts, app.html, the detail page and its template). The RxJS jargon list became prose at the point of use. Figures (5): 18.1 route tree (kept), 18.2 NEW shell/outlet snapshot panels, 18.3 stack (kept, now with step badges), 18.4 NEW `sequence` (id 1 → id 2, switchMap cancels), 18.5 NEW compare (static import vs loadComponent with measured sizes). Boxes: 2 keyidea, 2 worked, 3 yourturn, 3 trap, 1 tryit. Validator words 2383.
- **Re-measured at the current `lesson-18-solution`** (worktree in scratch, `--skip-nx-cache`): spec `Tests 5 passed (5)`; build initial chunk `271.44 kB`, main `6.09 kB`, initial total `278.04 kB` (77.50 kB transfer), lazy `account-detail-page` `1.96 kB` (964 bytes transfer). The old numbers (272.10 / 278.71) changed with later answer-key edits. Static-import experiment redone: lazy chunk `72 bytes`, initial chunk `273.09 kB`, initial total `279.69 kB`. quiz.json's measured numbers updated to match (272.10→271.44, 273.75→273.09). NG04014 text re-produced by removing `pathMatch` (all 5 specs fail). Wildcard-first result reused from the earlier run (unchanged code path).
- **New probe (throwaway harness spec):** `/accounts/1` → `id "1"`, "Loading account…"; `/accounts/2` before answering → `same instance true`, `r1.cancelled true`; flush Bob → "Owner Bob Balance $50.00 Opened Jan 16, 2026"; store ids `[2]` (store starts empty since lesson 17); `/accounts/999` 404 → "No account with id 999."; back to `/accounts/2` → Bob shown immediately from the store with a new request pending; `/accounts/abc` → request `/api/accounts/NaN`.
- **Reasoned, not run:** Your turn "catchError in the wrong place" (RxJS semantics: an outer catchError replaces the stream with EMPTY, which completes); Spring's response to `/api/accounts/NaN` is described only as "an error status" (`@PathVariable Long id`, type conversion fails; not run against the backend); `href` full reload and dev-server `index.html` fallback (from Angular/dev-server semantics, as in the earlier notes); Try-it chunk downloaded once in the dev server.
- **Docs:** reused the earlier fetches (quote from show-routes-with-outlets kept, used inline). No new doc claims.
- **Validator:** 0 errors, 0 warnings; links 11/11 ok. Render-check pending (no course server on :4300).

## Figure pass (2026-12-12)
- 18.2: `<router-outlet />` wrapped onto two lines (the `/>` alone on line 2); boxes re-spaced so it fits on one line and both edge pills stay on their lines.
- 18.4: two messages both carried badge 3; renumbered 1–6 (the accented cancel is now message 4) and the look updated to "message 4".
- 18.3, 18.5: backtick code spans in caption/look/titles/edge labels. 18.1 unchanged.
- render-check ✔ (5 figures, 0 problems); validator 0 errors, 0 warnings.
