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
