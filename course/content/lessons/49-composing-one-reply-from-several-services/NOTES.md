# Lesson 49 — builder notes (answer-key builder, 2026-12-22): lesson 48 split in two

Reading order: … 45 → **46** → **51** → 47 → 48 (`curriculum.json`, phase 8). Tags: `lesson-49-start`, `lesson-49-solution`. Decision record: DECISIONS.md **D-P2M-14**.
Raw material for the text: the current `48-presentation-service-over-microservices/lesson.md` from "## Asking two offices at once" to "### The mystery shopper now starts four programs", plus the section "### The desk's own form: presentation models" (see below), plus Part B onward of its task. The measured numbers and outputs for these sections are in lesson 48's NOTES.md (unchanged, still valid: `lesson-49-solution` has the tree of the old `lesson-48-solution`, plus one new test file and comment/tag edits).

## Where the app stands
Before (lesson-48-solution): the rates office runs on :8081 with its own contract; ledger-api holds a client generated from that contract (`RatesApi` bean, `ledger.rates.base-url`) next to the notifications one, both around one `downstreamRestClient`. **Nothing calls the rates client yet** and the browser shows nothing new.
After (lesson-49-solution): `GET /api/accounts/{id}/overview` composes Ledger's account with both services' answers; the account page shows converted balances and recent activity; the e2e suite starts four processes.

## The delta (lesson-49-start → lesson-49-solution): 15 files, +366/−6
| File | Change |
|---|---|
| `libs/api-contract/openapi/ledger-api.yaml` | tag `Overview`, operation `getAccountOverview`, schemas `AccountOverview`, `ConvertedBalance`, `ActivityItem`, `DownstreamService` (+84 lines) |
| NEW `ledger-app/…/overview/{AccountOverviewController,AccountOverviewService,OverviewMapper}.java` | the composition, the parallel calls, the thread hand-over of the request id, the seam between downstream and presentation models |
| `ledger-core/…/config/LedgerProperties.java` | `Overview(parallel)` record (the `Rates` record arrived in lesson 48) |
| `ledger-app/src/main/resources/application.yaml` | `spring.jackson.default-property-inclusion: non_null`; `ledger.overview.parallel: true` |
| `apps/notifications/src/app.ts` | the `DELAY_MS` experiment knob |
| NEW `libs/web/feature-accounts/src/lib/account-overview.ts|.html`; `account-detail-page.ts|.html`; `libs/web/feature-accounts/package.json` | the Angular component on the generated `OverviewService`; the page renders it; the library declares `@ledger/api-client` (lint) |
| `apps/ledger-web-e2e/playwright.config.mts`, `src/pages/account.page.ts` | fourth `webServer` (rates on 18081), `--ledger.rates.base-url`; `converted` locator |
| `README.md` | "ledger-api is the only service the browser needs for the account overview…" |

`lesson-49-start` gives (course-owned): `AccountOverviewTest` (`@Tag("lesson-49")`), `account-overview.lesson-49.spec.ts` (renamed from `…lesson-48…`), the e2e spec's converted-balance assertion, the routing spec's answer to the overview request.

## The one judgement call in the cut: "The desk's own form: presentation models"
The orchestrator's cut ends lesson 48 at the end of "What the contracts buy you when something changes", which includes "### The desk's own form: presentation models". In the answer key the presentation models (`AccountOverview` etc. in `ledger-api.yaml`) are part of **lesson 49**, not 46: an operation in the presentation contract with no controller behind it fails lesson 30's drift test (contract vs running code), so the contract text and its implementation must arrive together. Either move that subsection to the top of lesson 49 (recommended: "the desk now needs a form of its own"), or keep it in 46 as a preview that writes nothing. "What the contracts buy you when something changes" stays in 46 as long as its examples are about `rates-api.yaml` (rename a field there → `RatesClientTest`/the build says so); any example that needs `OverviewMapper` not compiling belongs to 51.

## Real outputs
- At `lesson-49-start`: `Lesson 49 — 1/5 checks passed` (only `lint`).
- At `lesson-49-solution`: 5/5; `composition-shape` 18 ✔ lines; e2e four processes.
- Everything measured in lesson 48's NOTES.md for the overview (parallel vs sequential times, partial answers, the request id on worker threads) was measured on this same tree.

## For the writer
- Frontmatter `files`: the table above. `prereqs`: 46, 44, 39.
- The check ids changed: lesson 49 has `composition-shape`, `junit-lesson-49`, `vitest-angular`, `e2e`, `lint`; do not quote lesson 48's old ids.
- Quiz/hint items of old lesson 48 about composition, threads, timeouts, partial failure and "absent is not null" belong here.

## Moved from lesson 48's NOTES.md at the split (builder's measurements, still valid for lesson-49-solution)

## How the composition works (AccountOverviewService — walk through it)
1. `accounts.getAccount(accountId, username)` FIRST: Ledger's own data and the ownership rule (lesson 34). Someone else's account is a 404 before any other service hears of the request (test: `ExpectedCount.never()`).
2. Two suppliers, `ratesApi.getRates(properties.currency())` and `notificationsApi.listNotifications(accountId)`, each wrapped by `guarded(…)`: a `RuntimeException` becomes `Optional.empty()` + one WARN line, and the correlation id is carried onto the worker thread.
3. `ledger.overview.parallel=true`: `CompletableFuture.supplyAsync(supplier, applicationTaskExecutor)` twice, then `join()` both. `false`: call one after the other. (`applicationTaskExecutor` is Boot's auto-configured `AsyncTaskExecutor` bean.)
4. Compose with `OverviewMapper`; a missing part is set to `null` (absent on the wire) and its service added to `unavailable`.

## Real numbers (all three backends running; Express started with `DELAY_MS=300`, rates with `--rates.delay=300ms`)
| Situation | `curl -w %{time_total}` for `GET /api/accounts/1/overview` (three runs) |
|---|---|
| `ledger.overview.parallel=true` | 0.311 s, 0.324 s, 0.320 s |
| `ledger.overview.parallel=false` | 0.620 s, 0.618 s, 0.616 s |
| rates service stopped (sequential mode) | 0.313 s — `"unavailable":["RATES"]`, no `convertedBalances` |
| rates answering after 3 s, client read-timeout 2 s (sequential mode) | 2.326 s — `"unavailable":["RATES"]` |
The numbers are round by construction (300 ms each); the ratio is the point: parallel ≈ the slower call, sequential ≈ the sum. Without the delays every call takes a few milliseconds and the difference disappears in noise — say so.
Complete answer (real): `{"account":{"id":1,"ownerName":"Alice","balance":"100.00","openedAt":"2026-01-05T09:00:00Z"},"unavailable":[],"convertedBalances":[{"currency":"EUR","amount":"67.00","rate":"0.6700"},{"currency":"GBP","amount":"57.00","rate":"0.5700"},{"currency":"USD","amount":"73.00","rate":"0.7300"}],"ratesAsOf":"2026-12-01T00:00:00Z","recentActivity":[]}`.
Partial answer (real): `{"account":{…},"unavailable":["RATES"],"recentActivity":[]}`.
Log lines (real): `WARN … [nio-8080-exec-2] [354a5e40-…] d.l.overview.AccountOverviewService : Overview without rates: I/O error on GET request for "http://localhost:8081/rates": null` (stopped) and `… : Request cancelled` (timeout).
Correlation id through both services, one request with `X-Request-Id: overview-demo-1`: rates log `INFO … --- [rates] [nio-8081-exec-6] [overview-demo-1] dev.rates.RequestIdFilter : GET /rates?base=CAD -> 200`; Express log `[overview-demo-1] GET /notifications?accountId=1 -> 200`.
The rates service by itself: `curl -si "localhost:8081/rates?base=CAD" -H "X-Request-Id: r-1"` → `HTTP/1.1 200`, `X-Request-Id: r-1`, `{"base":"CAD","asOf":"2026-12-01T00:00:00Z","rates":[{"currency":"EUR","rate":"0.6700"},{"currency":"GBP","rate":"0.5700"},{"currency":"USD","rate":"0.7300"}]}`; `base=JPY` → `{"detail":"No rate table for base currency JPY","instance":"/rates","status":404,"title":"Not Found"}`; `base=cad` → `{"detail":"getRates.base: must match \"^[A-Z]{3}$\"","instance":"/rates","status":400,"title":"Bad Request"}`.

## Tension the lesson must name (and not hide)
The account page now shows notification-derived data twice, by two different routes: lesson 42's panel calls the notifications service's OWN contract (through the `/notify` proxy / gateway, with `@ledger/notifications-client`); this lesson's overview gets "recent activity" through the presentation contract. The second is the presentation-service style: the browser depends on one contract and `nx affected` proves a downstream change does not reach it. The panel was left as built (lessons 42–45 and their checks depend on it); the lesson should present it as the earlier, more coupled style and say what migrating it would mean (delete `libs/notifications-client`, serve statements through the presentation API).

## Lesson writer, split cut (2026-12-22)
- **Wrote** `lesson.md` from old lesson 48's composition sections plus "The desk's own form" (moved here, as the builder recommended): 4,133 prose words + 659 task words, 7 figures (51.1 services map, highlight `api`, builtThrough 51; 51.2 the one request and its three sources; 51.3 compare: the browser asks everyone vs a front desk; 51.4 NEW: downstream models stop at OverviewMapper; 51.5 timeline sequential vs parallel; 51.6 panels MDC across threads; 51.7 panels partial answer). `quiz.json` 5 (old 46 q1, q3 adapted to the mapper, q4, q5, plus a new MDC question), `hints.json` 3.
- **Proved by hand** in scratch worktree `wt-51` at `lesson-49-start`: contract blocks inserted where step 2 says (result byte-identical to `lesson-49-solution`), the other steps applied as written; the service assembled from the frame and the three excerpts compiles and equals the answer key except two Javadoc comments. `Lesson 49 — 5/5 checks passed` (composition-shape, junit-lesson-49, vitest-angular, e2e with four processes, lint).
- **New measurement:** with only the contract edited (step 2 before step 4), `-Dgroups=lesson-30` fails: `ContractDriftTest.everyContractPathIsImplemented` … `but could not find the following element(s): ["/api/accounts/{id}/overview"]`. Used in "But why must the contract and the controller arrive together?".
- **Reused, not re-run:** timing table, partial/complete JSON, WARN lines, timeout 2.326 s, the mapper's compile error at [24,46], e2e `5 passed (19.7s)`, the 114-test reactor run after non_null, the correlation-id log lines, the MDC-removal experiment (run by the format-3 writer of old 46).
- **Deferral ledger (51):** picked up — 37 and 38 (a front desk calling several services in parallel, one composed answer) → "The front desk…" and "Asking two offices at once"; 39 (one backend that forwards or composes) → "Forwarding is not composing"; 40 (fourth e2e process, test of the composed answer) → "The mystery shopper now starts four programs"; 44 (keeping the id across threads) → "Keeping the docket number…"; 46 (first call to the rates client; slow or closed office; fourth e2e process) → throughout. Parked — token relay and a guard in every office → 47 (lesson 50 picks it up).
- **Pictures:** front desk sending runners to back offices; the desk's own form; the desk's pool of runners (applicationTaskExecutor); the worker's pocket (MDC) and the docket number from lesson 43. Modelled on Richardson, *Microservices Patterns*, ch. 7-8, for sequencing only.
- **Not built anywhere:** moving lesson 42's panel to the composing style (said in the text as a choice, not deferred).
