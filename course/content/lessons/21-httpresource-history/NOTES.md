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

## Prof-notes rewrite (2026-12-12)
**Answer-key change applied.** `page` is now `linkedSignal({ source: this.id, computation: () => 0 })` and the course spec has a 7th test, "goes back to the first page when the account id changes". This resolves the "page signal is not reset" deviation flagged above. The lesson teaches it as the notes would: the first version with `signal(0)` is shown as a marked excerpt ("our first version"), the failing run is quoted, then linkedSignal is introduced from the docs and the full answer-key listing follows. The recipe has the learner write `signal(0)` first, see the failure, then fix it; the end state equals `lesson-21-solution`.
**What changed.** questions / connecting paragraph / three claim-titled sections (you describe the request → waiting is the normal state → the page number belongs to the account) / answers / takeaways / reading. Boxes: 2 keyidea, 2 worked, 3 yourturn, 2 trap, 1 tryit, 2 docs. Figures 2 → 5 (21.1 map; 21.2 request as a function of signals; 21.3 state timeline; 21.4 computed vs linkedSignal vs signal; 21.5 snapshot panels of the id change). Prose 2,578 words. hints.json levels 1 and 3 updated from `signal(0)` to `linkedSignal` (they contradicted the answer key); quiz.json unchanged (no question depends on the page declaration; a linkedSignal question could be added later — the quiz is already at the 5-question maximum).
**Verified (throwaway worktree @ lesson-21-solution, 2026-12-12):**
- With linkedSignal: `Tests 7 passed (7)`.
- With `page = signal(0)`: `Tests 2 failed | 5 passed (7)`; first error `Error: Expected one matching request for criteria "Match by function: ", found none. Requests received are: GET /api/accounts/2/transactions?page=1&size=10.`; then `Expected no open requests, found 1: GET /api/accounts/2/transactions?page=1&size=10` from `afterEach(verify)` and, for the next test ("shows an error state when the API fails"), `Cannot configure the test module when the test module has already been instantiated…` (collateral).
- Query concatenated into `url`: now `Tests 7 failed (7)` (was 6/6 with the old spec), same first error with `page=0`; tests 2–7 fail in `beforeEach` with the collateral TestBed error.
- `signal(0)` + `effect(() => { this.id(); untracked(() => this.page.set(0)); })`: `Tests 7 passed (7)`.
- Shorthand `linkedSignal(() => { this.id(); return 0; })`: `Tests 7 passed (7)`.
- Throwaway trace spec: linkedSignal → `page()=1` after Next, `after id 2 page()=0`, request `GET /api/accounts/2/transactions?page=0&size=10`, `Page 1 of 1`; signal(0) → `after id 2 page()=1`, request `…/2/transactions?page=1&size=10`, rendered `No transactions yet. | Page 2 of 1`.
- Live backend (port 8091, stopped afterwards): Bob page 0 → `{"content":[{"id":4,…,"type":"TRANSFER_IN",…,"reference":"LDG-A69C-1"}],"page":{"number":0,"size":10,"totalElements":1,"totalPages":1}}`; Bob page 1 → `{"content":[],"page":{"number":1,"size":10,"totalElements":1,"totalPages":1}}`; Alice after 10 extra `1.00` deposits had 13 transactions (page 1 holds the three oldest); account 99 → 404 `No account with id 99`.
**Docs fetched live (2026-12-12).** https://angular.dev/guide/signals/linked-signal (quote: "The `linkedSignal` function lets you create a signal to hold some state that is intrinsically *linked* to some other state."; source/computation object form; `previous.source`/`previous.value`; shipping-options example). https://angular.dev/guide/signals/effect ("Avoid using effects for propagation of state changes." and "Always prefer computed() for derived values and linkedSignal() for values that can be both derived and manually set.").
**Honesty note in the text.** Ledger has no link today that goes straight from one account's history to another's; the lesson says so and explains that the spec simulates router reuse with `setInput`.
**Unverified.** Try-it not run in a browser. Old unverified items above still stand (CDN latency row; params encoding).
**Validator.** 0 errors, 0 warnings (link check run once). Render-check pending (no course server on 4300).
**Kit.** Figure 21.5 could use arrows between panels (`links`) to show the same instance across (a)→(b)/(c) once that feature is documented.

## Figure pass (2026-12-12)
- 21.4 (render-check: pill "source" × pill "no set()"): redrawn. `id()` now sits above the three candidates and `Next / Previous` below them, with orthogonal routes, so no arrow crosses another and every pill has its own segment. The missing `id() → signal(0)` arrow (the point of the look) is still the only absence.
- 21.1–21.5: backtick code spans in captions, looks and panel titles.
- 21.5 kept as three stacked panels without `panels.links`: in the one-column layout an inter-panel arrow between the stacked `c` boxes would have to cross the next panel's title; the per-row comparison already reads.
- render-check ✔ (5 figures, 0 problems); validator 0 errors, 0 warnings.
