# Lesson 21 — writer notes

## Sources of truth used
- `git -C reference diff lesson-21-start lesson-21-solution` (transactions-page.ts/.html/.css, transaction.ts `Page<T>`, app.routes.ts, account-detail-page.html) and `lesson-21-start:…/transactions-page.lesson-21.spec.ts`.
- `checks.json` + `checks/resource-shape.mjs`; BUILD-NOTES.md (L21) and DECISIONS.md D-P2A-08.

## Real output captured (throwaway worktree of reference @ lesson-21-solution)
- `npx nx test ledger-web --include='**/*.lesson-21.spec.ts' --skip-nx-cache` → `Test Files 1 passed (1)`, `Tests 6 passed (6)`; `checks/resource-shape.mjs` all ✔.
- Throwaway trace spec (deleted) — Figure 3.16 and the states table are drawn from it: after create `status=loading`; after `TestBed.tick()` the loading text renders; `whenStable before flush: still pending after 2000 ms`; first request `/api/accounts/1/transactions?page=0&size=10`; flush → `resolved`, hasValue true, 1 row; `next()` + tick → `loading`, hasValue false, 0 rows; flush → `resolved`; `reload()` + tick → `reloading`, isLoading true, hasValue true, 1 row; flush → `resolved`; `setInput('id','9')` + tick → `loading`, 0 rows; 404 → `error`, `value()` throws `Resource is currently in an error state (see Error.cause for details): Http failure respon…`.
- Experiment: query concatenated into `url` instead of `params` → `Tests 6 failed (6)`, `Error: Expected one matching request for criteria "Match by function: ", found none. Requests received are: GET /api/accounts/1/transactions?page=0&size=10.` (file restored).
- Scaled-analogy measurements (this machine, Node 24.22.2, `@angular/core` 22.2.5): signal read ≈ 1.88 ns (20 M reads of a signal that is occasionally set, three runs 1.87–1.88 ns); bare localhost HTTP round trip to a Node `http` server returning a small JSON body ≈ 0.071–0.077 ms median (n = 2000); `GET http://localhost:8080/api/accounts/1/transactions?page=0&size=10` against the Ledger backend that was already running on 8080 ≈ 1.45 ms median (n = 300, after 50 warm-up requests, read-only); `https://angular.dev/guide/http/http-resource` ≈ 9.36 ms median (n = 15, warm connection to the CDN).
  Arithmetic at 1.9 ns = 1 s: 0.075 ms → 39,474 s ≈ 11.0 h; 1.45 ms → 763,158 s ≈ 8.8 days ("≈ 9 days"); 9.36 ms → 4,926,316 s ≈ 57 days ("≈ 2 months").

## Deviations / noticed in the answer key
- **The page signal is not reset when `id` changes.** The trace above requested `page=1` for account 9 after paging account 1 to page 1. The router reuses the component when only `:id` changes, so going from one account's history (page 2) straight to another's starts on page 2 (or an empty page). The course spec only tests an id change from page 0, so it passes. Not mentioned in the lesson text (it would contradict the answer key without a checked fix); a fix would derive the page from the id (e.g. a `linkedSignal`), which I did not verify. Flag for the orchestrator.
- Diagram `width` is 520, per the coordinator's later instruction (the column is 540 px; 1:1 render). An earlier draft used 470 because the old render-check compared against a 530 px column; `node course/tools/validate-content.mjs --lesson NN --skip-links` passes with 520.
- `@defer` (listed in CURRICULUM's docs for L21) gets one contrasting bullet, because the answer key does not use it; `@let` (used by the answer key's template, not in CURRICULUM) is explained where it appears, with its docs page added to `concepts`.

## Unverified / approximations
- The internet row of the scaled table is one CDN-backed site from one network; real users' latency varies widely.
- The statement that `params` URL-encodes values comes from general HttpParams behaviour; not re-tested here.

## Docs fetched (live, 2026-11-09)
- https://angular.dev/guide/http/http-resource (definition; built on HttpClient, interceptors; URL vs request-object forms; cancels the outstanding request; value/hasValue/error/isLoading/progress; testing with `TestBed.tick(); // Triggers the effect`; FROM THE DOCS quote on mutations)
- https://angular.dev/guide/signals/resource (status values and value() per status, "Reading value() throws when the status is 'error'", isLoading definition, abort on params change, idle when params undefined)
- https://angular.dev/guide/templates/variables (`@let`: scoped to the view and descendants, cannot be reassigned)
- https://angular.dev/guide/templates/defer (@defer, @placeholder/@loading/@error, triggers)
