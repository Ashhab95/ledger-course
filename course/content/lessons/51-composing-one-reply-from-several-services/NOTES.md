# Lesson 51 — builder notes (answer-key builder, 2026-12-22): lesson 46 split in two

Reading order: … 45 → **46** → **51** → 47 → 48 (`curriculum.json`, phase 8). Tags: `lesson-51-start`, `lesson-51-solution`. Decision record: DECISIONS.md **D-P2M-14**.
Raw material for the text: the current `46-presentation-service-over-microservices/lesson.md` from "## Asking two offices at once" to "### The mystery shopper now starts four programs", plus the section "### The desk's own form: presentation models" (see below), plus Part B onward of its task. The measured numbers and outputs for these sections are in lesson 46's NOTES.md (unchanged, still valid: `lesson-51-solution` has the tree of the old `lesson-46-solution`, plus one new test file and comment/tag edits).

## Where the app stands
Before (lesson-46-solution): the rates office runs on :8081 with its own contract; ledger-api holds a client generated from that contract (`RatesApi` bean, `ledger.rates.base-url`) next to the notifications one, both around one `downstreamRestClient`. **Nothing calls the rates client yet** and the browser shows nothing new.
After (lesson-51-solution): `GET /api/accounts/{id}/overview` composes Ledger's account with both services' answers; the account page shows converted balances and recent activity; the e2e suite starts four processes.

## The delta (lesson-51-start → lesson-51-solution): 15 files, +366/−6
| File | Change |
|---|---|
| `libs/api-contract/openapi/ledger-api.yaml` | tag `Overview`, operation `getAccountOverview`, schemas `AccountOverview`, `ConvertedBalance`, `ActivityItem`, `DownstreamService` (+84 lines) |
| NEW `ledger-app/…/overview/{AccountOverviewController,AccountOverviewService,OverviewMapper}.java` | the composition, the parallel calls, the thread hand-over of the request id, the seam between downstream and presentation models |
| `ledger-core/…/config/LedgerProperties.java` | `Overview(parallel)` record (the `Rates` record arrived in lesson 46) |
| `ledger-app/src/main/resources/application.yaml` | `spring.jackson.default-property-inclusion: non_null`; `ledger.overview.parallel: true` |
| `apps/notifications/src/app.ts` | the `DELAY_MS` experiment knob |
| NEW `libs/web/feature-accounts/src/lib/account-overview.ts|.html`; `account-detail-page.ts|.html`; `libs/web/feature-accounts/package.json` | the Angular component on the generated `OverviewService`; the page renders it; the library declares `@ledger/api-client` (lint) |
| `apps/ledger-web-e2e/playwright.config.mts`, `src/pages/account.page.ts` | fourth `webServer` (rates on 18081), `--ledger.rates.base-url`; `converted` locator |
| `README.md` | "ledger-api is the only service the browser needs for the account overview…" |

`lesson-51-start` gives (course-owned): `AccountOverviewTest` (`@Tag("lesson-51")`), `account-overview.lesson-51.spec.ts` (renamed from `…lesson-46…`), the e2e spec's converted-balance assertion, the routing spec's answer to the overview request.

## The one judgement call in the cut: "The desk's own form: presentation models"
The orchestrator's cut ends lesson 46 at the end of "What the contracts buy you when something changes", which includes "### The desk's own form: presentation models". In the answer key the presentation models (`AccountOverview` etc. in `ledger-api.yaml`) are part of **lesson 51**, not 46: an operation in the presentation contract with no controller behind it fails lesson 27's drift test (contract vs running code), so the contract text and its implementation must arrive together. Either move that subsection to the top of lesson 51 (recommended: "the desk now needs a form of its own"), or keep it in 46 as a preview that writes nothing. "What the contracts buy you when something changes" stays in 46 as long as its examples are about `rates-api.yaml` (rename a field there → `RatesClientTest`/the build says so); any example that needs `OverviewMapper` not compiling belongs to 51.

## Real outputs
- At `lesson-51-start`: `Lesson 51 — 1/5 checks passed` (only `lint`).
- At `lesson-51-solution`: 5/5; `composition-shape` 18 ✔ lines; e2e four processes.
- Everything measured in lesson 46's NOTES.md for the overview (parallel vs sequential times, partial answers, the request id on worker threads) was measured on this same tree.

## For the writer
- Frontmatter `files`: the table above. `prereqs`: 46, 44, 39.
- The check ids changed: lesson 51 has `composition-shape`, `junit-lesson-51`, `vitest-angular`, `e2e`, `lint`; do not quote lesson 46's old ids.
- Quiz/hint items of old lesson 46 about composition, threads, timeouts, partial failure and "absent is not null" belong here.
