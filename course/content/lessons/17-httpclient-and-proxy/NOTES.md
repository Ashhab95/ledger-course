# Lesson 17 — writer notes (P4)

## Sources
- Diff: `git -C reference diff lesson-17-start lesson-17-solution` (accounts-api.ts, proxy.conf.json new; account.ts, accounts-page.ts/.html, accounts-store.ts, app.config.ts, project.json, styles.css changed). Start delta: `accounts-api.lesson-17.spec.ts`, `accounts-page.lesson-17.spec.ts`.
- Checks: `checks.json` (3), `checks/http-shape.mjs`, BUILD-NOTES L17, D-P2A-04.

## Real output (worktree at `lesson-17-solution`)
- `npx nx test ledger-web --include='**/*.lesson-17.spec.ts' --skip-nx-cache` → `Test Files 2 passed (2)`, `Tests 6 passed (6)`.
- `npx nx show project ledger-web --json` → `targets.serve.options = {"proxyConfig": "apps/ledger-web/proxy.conf.json"}`, `defaultConfiguration: development`. `npx nx serve ledger-web --port 4298` printed `nx run ledger-web:serve:development --port 4298`.
- Live run: backend started from the worktree, dev server on port **4298** (to avoid clashing with anything on 4200). `curl -i localhost:4298/api/accounts` → `HTTP/1.1 200 OK`, `content-type: application/json`, Alice/Bob JSON. Direct `curl -H "Origin: …" localhost:8080/api/accounts` → 200 with **no** `Access-Control-*` headers.
- Playwright (Chromium) on the running page: 2 cards, "Total across all accounts: $150.00"; `fetch('http://localhost:8080/api/accounts')` → `TypeError: Failed to fetch` + console `Access to fetch at 'http://localhost:8080/api/accounts' from origin 'http://localhost:4298' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.`
- Timings for the scaled analogy (Chromium, same page): a trivial JS function call 0.73 ns (2e7 calls); `fetch('/api/accounts')` through the proxy, median 3.6 ms (min 3.0, p90 4.4; 50 requests after 5 warm-ups). Arithmetic: 3.6 ms / 1 ns = 3.6e6 → 3.6e6 s = 41.7 days ≈ 6 weeks; 70 ms / 1 ns = 7e7 s = 810 days ≈ 2.2 years. The 70 ms long-distance RTT is a typical figure, **not measured** (marked so in the table).
- Backend stopped: proxy answers `502 text/plain` (Vite logs `http proxy error: /api/accounts … ECONNREFUSED`); the page shows "Could not load accounts. Is the API running on port 8080?" and no cards.

## Docs fetched
- https://angular.dev/guide/http · https://angular.dev/guide/http/setup (quoted in a GOTCHA) · https://angular.dev/guide/http/making-requests (quoted) · https://angular.dev/guide/http/testing · https://angular.dev/ecosystem/rxjs-interop (toSignal quote) · https://angular.dev/guide/components/lifecycle · https://angular.dev/tools/cli/serve (restart quote) · https://nx.dev/docs/reference/project-configuration (quoted) · https://nx.dev/docs/features/run-tasks. (https://nx.dev/docs/concepts/executors-and-configurations returned 404.)

## Deviations / findings for the orchestrator
- **`withFetch()` is deprecated in Angular 22.2.5** (`@deprecated withFetch is not required anymore. FetchBackend is the default HttpBackend.` in `@angular/common/types/http.d.ts`), and the setup guide no longer mentions it; it says fetch is the default and HttpClient is injectable by default since v21. The check (`http-shape.mjs`) and the curriculum require `provideHttpClient(withFetch())`; the lesson keeps it and explains this in a GOTCHA. Consider relaxing the check to `provideHttpClient(` only and dropping `withFetch()` from the answer key.
- **`nx serve ledger-api` is broken at this tag** (and at least through lesson 24): `./mvnw -pl ledger-app -am spring-boot:run` fails on the parent with `Unable to find a suitable main class` because only `ledger-core` sets `spring-boot.run.skip`. Lesson 07's text already documents this and tells learners to run `./mvnw -pl ledger-core,ledger-app spring-boot:run`; L17's recipe uses that command (verified: app starts, `/api/accounts` answers). Fixing the parent POM (`<spring-boot.run.skip>true</spring-boot.run.skip>` in the parent with `false` in ledger-app) would make the Nx target work.
- The backend seeds only Alice (100.00) and Bob (50.00), so after this lesson Carol and the low-balance badge disappear from the live app; the recipe says so.
- The CLI serve docs put `proxy.conf.json` in `src/` and use the key `/api/**`; the answer key keeps it at the project root with key `/api`. Both work with the Vite-based dev server (prefix match); the lesson follows the answer key.
- `toSignal` (curriculum concept) is not used by the answer key; one paragraph explains it and why Ledger keeps the store.
- The docs "strongly recommend" cleaning up subscriptions; the answer key relies on the GET completing. The GOTCHA states both.
- Figures 3.7 (stack) and 3.8 (timeline). Render-checked dark + light at 520: no overflow/overlap.
