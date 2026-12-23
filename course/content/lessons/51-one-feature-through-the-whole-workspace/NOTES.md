# Lesson 51 — builder notes for the writer (answer-key builder, 2026-12-22)

Tags: `lesson-51-start` (00e0da0), `lesson-51-solution` (reference `main`). Checks: `checks.json` (6). Decision record: DECISIONS.md **D-P2M-12**.
Everything below was run on this machine at those tags unless it is marked NOT RUN.

## What the lesson is
No new tool. One small feature — an **optional memo (max 140 characters) on a transfer**, "rent" — is carried through every tier the course built, and the learner's work is deciding **where each change belongs and in what order**. The solution delta is 24 files, +157/−32 lines; no file gains more than about twenty lines. This is the INTUITION-FIRST addendum's lesson: the lines are small enough for an assistant to write; the judgement is the content.

Carried example for the whole lesson: **Alice (account 1) sends Bob (account 2) 12.50 with the memo "rent"** — after lesson 44's 40.00 transfer, so Alice goes 60.00 → 47.50 and Bob 90.00 → 102.50 (those are the e2e amounts).

Picture family (pictures.md row 48): "one new service request carried through every room, in the order a team would do it".

## The path of the word "rent" (for the map figure and the stage table)
| # | Tier | File | What happens to the memo |
|---|---|---|---|
| 1 | Browser | `transfer-form.ts/.html` | typed into `#transfer-memo`; `maxLength(…, 140)`; trimmed; property left out when blank |
| 2 | Wire | `POST /api/transfers` | `{"fromAccountId":1,"toAccountId":2,"amount":"12.50","memo":"rent"}` |
| 3 | Generated server model | `TransferRequest` (from `ledger-api.yaml`) | `@Size(max = 140) … getMemo()` → 400 with `errors[0].field = "memo"` before the controller runs |
| 4 | Controller | `TransferController` | `request.getMemo()` passed to the service |
| 5 | Service | `TransferService.transfer(from, to, amount, memo, username)` | `normaliseMemo`: blank → `null`, else `strip()` — decided ONCE |
| 6 | Entity + DB | `Transaction.memo`, `V8__add_transaction_memo.sql` | both ledger rows (`TRANSFER_OUT`, `TRANSFER_IN`) store it; `VARCHAR(140)`, nullable |
| 7 | Event | `TransferCompletedEvent(…, memo)` | published inside the transaction, delivered after commit (lesson 41) |
| 8 | Receipt | `TransferResult(…, memo)` → `ApiMapper.toApi` → `Transfer.memo` | the 201 body; absent when null (`non_null`, lesson 49) |
| 9 | Notifier | `TransferNotifier` | `.memo(event.memo())` on both `NewNotification`s — own field, message text unchanged |
| 10 | Second contract | `notifications-api.yaml` → generated Java client | `NewNotification.memo` |
| 11 | Express | `routes/notifications.ts` | `parseNewNotification` validates (optional; if present a 1–140 string) and NAMES it — otherwise dropped |
| 12 | Express | `store.ts` (unchanged), `routes/statements.ts` | stored by the existing spread; statement line ends `  (memo: rent)` |
| 13 | Browser, direct | `notifications-panel.html` (generated notifications client) | `<p class="memo">` under the message |
| 14 | Presentation service | `OverviewMapper.toActivityItem` | downstream `Notification.memo` → presentation `ActivityItem.memo` |
| 15 | Browser | `account-overview.html`, `transactions-page.html` | overview item; history column "Memo" (from `Transaction.memo`, step 6 → `ApiMapper`) |
| 16 | e2e | `transfer.spec.ts` (given) + `pages/transfer.page.ts` | Alice types it, sees it in four places; Bob reads it |

Three different routes bring the word back to the screen: the POST's own answer (receipt), Ledger's database (history), and Express (panel directly; overview via the presentation service). The rates service is deliberately NOT on the path — the lesson needs one room the request does not enter.

## The order a team would do it in (and why)
1. **Downstream contract first**: `notifications-api.yaml` gains `Memo` + `memo` on `NewNotification`/`Notification`. Optional → non-breaking (lesson 48's vocabulary).
2. **The consumer**: Express accepts, stores, prints. Deployable on its own: nobody sends a memo yet and nothing breaks.
3. **Presentation contract**: `ledger-api.yaml` gains `Memo` + four `memo` properties.
4. **Database**: `V8`. Nullable, so the running old code is unaffected by the new column.
5. **Core**: entity → service signature → event → result. The compiler then lists every caller (step 6 is that list).
6. **App**: controller, `ApiMapper` (×2), notifier (×2), overview mapper.
7. **Web**: hand-written types in data-access, form, receipt, history, panel, overview.
8. **e2e page object**, then the graph (`project.json` ×2), README.
Rule to state: **whoever reads a new optional field is deployed before whoever writes it; contracts before code on both sides; the UI last.** The reverse order does not crash here — it loses data silently (below), which is worse.
For a single learner on one machine the order matters less for safety than for feedback: after each step one check turns green (`vitest-express` after 2; `junit-lesson-51` after 6; `vitest-angular` after 7; `e2e` after 8).

## What `lesson-51-start` gives (10 files, +579/−16) and what it leaves
Given (course-owned or boilerplate): `ledger-app/src/test/java/dev/ledger/memo/TransferMemoTest.java` (9 tests, tag `lesson-51`); `TransferServiceTest`, `TransferControllerTest`, `ConcurrentTransferTest` moved to the new signature (they pass `null` / `isNull()` for the memo and an eighth `TransferResult` argument); `apps/notifications/src/memo.lesson-51.spec.ts` (8 tests incl. 4 `it.each` rows); `libs/web/feature-accounts/src/lib/memo.lesson-51.spec.ts` (9 tests over four components); two tests appended to `apps/ledger-web-e2e/src/transfer.spec.ts`; memo CSS appended to `transfer-form.css`, `transactions-page.css`, `notifications-panel.css`.
Left to the learner: every line of the 24-file solution delta.
**State at the start tag, say it plainly in the task:** the application still builds and runs, but the backend's TEST sources do not compile until step 5 is done —
`[ERROR] …/TransferServiceTest.java:[80,45] method transfer in class dev.ledger.transfer.TransferService cannot be applied to given types;` (also `ConcurrentTransferTest` [42,38] [43,38] [76,20]). The tests therefore PIN the shapes: `transfer(from, to, amount, memo, username)` and `new TransferResult(reference, from, to, amount, occurredAt, fromBalanceAfter, toBalanceAfter, memo)`. `TransferCompletedEvent`'s shape is free (no test constructs it); the answer key puts `memo` last.
At the start tag: `Lesson 51 — 0/6 checks passed`; Express `Tests 7 failed | 30 passed (37)`.

## Per file: what changed and why (solution)
- `libs/api-contract/openapi/ledger-api.yaml` — new schema `Memo` (`type: string`, `maxLength: 140`, description says optional = absent, trimmed, blank = none); `memo: $ref Memo` on `TransferRequest`, `Transfer`, `Transaction`, `ActivityItem`. Never in a `required` list, never `nullable`. Generated: `@Size(max = 140) @JsonProperty("memo") public @Nullable String getMemo()` on all four Java models (the `$ref` to a string schema is inlined); TypeScript `memo?: string`.
- `libs/notifications-contract/openapi/notifications-api.yaml` — its OWN `Memo` (`minLength: 1`, `maxLength: 140`); `memo` on `NewNotification` and `Notification`. The number 140 is written in two files with two owners; nothing keeps them in step but people. Good honest sentence for the lesson.
- `V8__add_transaction_memo.sql` — `ALTER TABLE transactions ADD COLUMN memo VARCHAR(140);` Nullable, no default.
- `Transaction.java` — `@Column(length = 140) private String memo;` + getter; a 7-argument constructor (the 6-argument one delegates with `null`, so `Transaction.deposit(...)` and lesson 11–17 tests are untouched); `transferOut/transferIn` take the memo.
- `TransferService.java` — new parameter, `normaliseMemo`, passes the normalised value to both rows, the event and the result.
- `TransferCompletedEvent.java`, `TransferResult.java` — one more record component each (last).
- `TransferController.java` — one argument. `ApiMapper.java` — `.memo(...)` on `Transaction` and `Transfer`. `TransferNotifier.java` — `.memo(event.memo())` twice. `OverviewMapper.java` — `.memo(notification.getMemo())` (and its comment now says nine fields in, four out).
- `apps/notifications/src/routes/notifications.ts` — destructures `memo`; rejects a PRESENT memo that is not a 1–140 string (`''`, `42`, `null`, `['rent']` → 400, `errors: [{ field: 'memo', … }]`); returns the object without a `memo` key when absent. `statements.ts` — appends `  (memo: rent)`.
- `libs/web/data-access/src/lib/transfer.ts`, `transaction.ts` — `memo?: string` on the three hand-written interfaces (they exist since lessons 20–24 and were never replaced by generated types; the generator does not touch them).
- `transfer-form.ts` — `memo: string` in the model (`''`), `maxLength(schemaPath.memo, 140, { message: 'A memo can be at most 140 characters' })`, request built with `...(memo.trim() ? { memo: memo.trim() } : {})`. `transfer-form.html` — field `Memo (optional)` / `#transfer-memo`; receipt `<span class="memo">Memo: {{ memo }}</span>` inside `@if (receipt.memo; as memo)`.
- `transactions-page.html` — `<th>Memo</th>`, `<td class="memo">{{ transaction.memo }}</td>`, `colspan` 5 → 6. `notifications-panel.html`, `account-overview.html` — an `@if` block each.
- `apps/ledger-web-e2e/src/pages/transfer.page.ts` — `memo` locator (`getByLabel('Memo')`, a substring match, so it finds "Memo (optional)") and an optional fourth argument of `send`.
- `apps/ledger-api/project.json` — `implicitDependencies += "dev.ledger:ledger-app"`. `apps/ledger-web-e2e/project.json` — `+= "rates-service"`. See "The graph" below.
- `README.md` — section "One feature through every tier: the transfer memo" (the eight-step table).

## Real outputs
- Backend: `./mvnw -q -B test -Dgroups=lesson-51,lesson-15,lesson-16,lesson-41,lesson-43,lesson-48,lesson-50` (before the split; the check now adds lesson-49) → `Checked: 44 test(s) in 9 class(es) ran in this invocation.` With only 48+12+13: `19 test(s) in 4 class(es)`. Flyway log line: `Successfully validated 8 migrations` / `Current version of schema "public": 8`.
- Express: `Test Files 5 passed (5)` / `Tests 37 passed (37)`.
- Web feature library: `Test Files 10 passed (10)` / `Tests 47 passed (47)`.
- e2e: `7 passed (21.6s)` (five from lesson 44 + two new), warm; the first cold run after regenerating both contracts hit `Error: Timed out waiting 180000ms from config.webServer` on a loaded machine and passed on the second run — worth one line in the task ("a cold first run can time out; run it again").
- Lint: `Successfully ran target lint for 9 projects`.
- At the solution tag: `Lesson 51 — 6/6 checks passed`; lessons 15, 24, 39, 48 re-run there: all pass (full earlier run: see PROGRESS.md).

## Four traps, each reproduced
1. **A generated type is not a runtime check (Express).** With the contract changed and nothing else, a POST carrying `"memo":"rent"` is answered 201 and the memo is gone: `parseNewNotification` builds its result "from the checked fields only" (its own comment, lesson 40). That is the producer-before-consumer failure: no error anywhere, the data just does not arrive. At the start tag the given spec shows it (`7 failed | 30 passed`).
2. **`vitest` passes on stale generated types; `tsc` does not.** After editing Express but before regenerating the TypeScript models, `nx test notifications` was green (types are erased) while `npx tsc -p apps/notifications/tsconfig.app.json` said: `routes/notifications.ts(48,55): error TS2353: Object literal may only specify known properties, and 'memo' does not exist in type 'NewNotification'.` and `routes/statements.ts(32,24): error TS2339: Property 'memo' does not exist on type 'Notification'.` `nx build notifications` regenerates first (`dependsOn: ^generate-ts`), so the Nx target is right and the bare command is not. Same family as lesson 29.
3. **Editing an applied migration.** Experiment (scratch worktree, file database, port 18095): start once (`Successfully applied 8 migrations to schema "public", now at version v8`), stop, append the `ALTER TABLE` to `V3__create_transactions.sql`, start again → the application does not start: `Validate failed: Migrations have failed validation` / `Migration checksum mismatch for migration version 3` / `-> Applied to database : 1489941824` / `-> Resolved locally    : -1294817669` / `Either revert the changes to the migration, or run repair to update the schema history.` On the in-memory dev database the same edit goes unnoticed (every start is a fresh database) — which is exactly why it is a trap, and why lesson 45's file database matters. `memo-shape` refuses a `memo` in V1–V7. (NOT RUN: the exact variant "V3 edited, no V8, database at V7"; the checksum rule is the same.)
4. **Hand-written copies do not regenerate.** After `nx run api-client:generate` the generated `Transfer` has `memo?: string`, but the form's receipt is typed with data-access's hand-written `TransferResponse`; `receipt.memo` in the template is a compile error until `transfer.ts` is edited. Lesson 29 moved the calls to the generated client and kept these interfaces; lesson 51 is where that costs a second edit. (Stated from the code; the compile error text itself was NOT captured.)

## The graph: a real hole, found by asking the capstone's question
Question for the learner (predict first): "you changed `TransferService.java`; what does `nx affected -t test,e2e` run?" At `lesson-50-solution` (and at the start tag):
```
npx nx show projects --affected --files=apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java --json
["dev.ledger:ledger-core","dev.ledger:ledger-app"]
… --withTarget=test   → []
… --withTarget=e2e    → []
npx nx show projects --affected --files=apps/rates-service/src/main/resources/application.yaml --json
["rates-service"]
```
Why: since lesson 39 (`@nx/maven`) each `.java`/`.sql` file belongs to the INFERRED project of its Maven module, whose targets are named `mvn-*`; the project whose `test`/`build` we actually run, `ledger-api`, owns only the files directly in `apps/ledger-api`, and nothing said it depends on its modules (the inferred edges point the other way: module → parent POM). And the e2e project (lesson 44) lists three of the four processes Playwright starts since lesson 48.
After the two `implicitDependencies` lines:
```
TransferService.java            → dev.ledger:ledger-core, dev.ledger:ledger-app, ledger-api, dev.ledger:ledger-contract, ledger-web-e2e   (--withTarget=test → ["ledger-api"])
V8__add_transaction_memo.sql    → the same five
notifications-api.yaml          → notifications-contract, notifications-client, web-feature-accounts, ledger-web, ledger-web-e2e, notifications, ledger-api, dev.ledger:*
ledger-api.yaml                 → api-contract, api-client, web-feature-accounts, ledger-web, ledger-web-e2e, web-feature-auth, web-data-access, ledger-api, dev.ledger:*
routes/statements.ts            → notifications, ledger-web-e2e
transfer-form.html              → web-feature-accounts, ledger-web, ledger-web-e2e
rates-service/application.yaml  → rates-service, ledger-web-e2e
```
Honest notes: (a) `ledger-api → dev.ledger:ledger-app` closes a cycle with the inferred `dev.ledger:ledger-app → ledger-api` (parent POM) edge. Nx accepted it: `nx run ledger-api:build --graph` is still 1 task, `package-prod` still 4 tasks, lint passes. Say it is a cycle and why it is tolerable here (no target chains through it), do not hide it. (b) `dev.ledger:ledger-contract` shows up as affected by a core change because it depends on `ledger-api` (its parent) — over-reporting, the safe direction. (c) The hash was never wrong: `ledger-api:test` has the `maven` named input (`{projectRoot}/**/src/**/*`), so its cache missed on a Java change all along; only the *affected* selection was blind. Lessons 35 and 39 are not rewritten — the capstone is where the learner finds this. If lesson 39's or 40's text claims that a Java change re-runs the backend tests or the e2e suite through `nx affected`, that sentence is wrong before lesson 51 and should get a forward pointer.
`blast-radius` uses `--files`, so it is deterministic: no dependence on commits, branches or uncommitted edits.

## Design choices the text should explain (each is a judgement the learner makes)
- **Optional, and what optional means**: not in `required`; absent, not `null`, not `""`. Tests: a request without `memo` is exactly lesson 15's request and still returns 201; the receipt, history rows and notification bodies then have no `memo` key; the column is `NULL`, never `''`.
- **Where "blank is none" lives**: the service, once. Not the controller (other callers), not the mapper (the row would disagree with the receipt), not only the browser (other clients). The browser ALSO trims and omits — courtesy, not the rule.
- **Where 140 lives**: the contract (`@Size` generated → 400 before any money moves; test: 140 accepted, 141 → 400 `errors[0].field == "memo"`, balance unchanged, zero notifications), the column (`VARCHAR(140)`), Express (hand-written, because its types vanish at run time), the form (`maxLength`, for the user's sake). Four places, one source of truth; the others are copies someone must keep.
- **A field of its own, not text in the message**: `message` stays "You sent 12.50 to account 2"; consumers can show, hide or search the memo.
- **Both ledger rows carry it**; a deposit has none.
- **User text**: rendered with `{{ }}` (escaped) everywhere, never `[innerHTML]`; `text/plain` in the statement; not logged (the notifier's log line still names only reference and account ids).
- **Signature change, not an overload** (D-P2M-12): the compiler's error list is the to-do list.
- **Not done, say so**: no memo on deposits; no search by memo; no index; `memo` is not editable after the transfer (ledger rows are append-only); the two contracts' limits are not tied together by a tool.

## Exercise material (judgement, not typing)
- Predict the affected set for three files before running the command (table above).
- "An assistant produced this" snippets with one flaw each, all taken from mistakes the checks catch: `memo` added to `required`; `nullable: true`; the `ALTER TABLE` appended to V3; `.message("You sent … — " + event.memo())`; `log.info("… memo {}", memo)`; Express returning `{ …, memo }` unconditionally (→ `memo: undefined`, and no validation); the form sending `memo: ''`; `[innerHTML]="notification.memo"`.
- Which layer? "The receipt shows `rent` but the history shows nothing" (→ `ApiMapper.toApi(Transaction)` or the entity/column); "the panel shows it, the overview does not" (→ `OverviewMapper`); "Bob's notification has it, the statement does not" (→ `statements.ts`); "141 characters: the browser stops me, curl gets 400, and what if I POST straight to :3001?" (→ Express's own check: 400).
- Break it and read the error: revert step 5 only and read the compiler list; delete the Express line that names `memo` and watch the e2e test fail at the panel while the receipt and history pass.

## Try-it material on the running app (four processes, as in lesson 49/50)
- curl with a token: `POST /api/transfers` with `"memo":"rent"` → 201 body ends `…,"toBalanceAfter":"…","memo":"rent"}`; without → no `memo` key. NOT RUN by hand with curl against dev ports in this build (other agents were using the machine); the same requests are what `TransferMemoTest` and the e2e suite send. The writer should run them before quoting bodies.
- Statement: `GET /notify/statements/1?month=<this month>` → the line ends `You sent 12.50 to account 2  (memo: rent)` (format asserted by the Express spec).

## Deferral ledger pickups / forward pointers
- Lesson 48 promised "breaking vs non-breaking downstream changes and what the build says": lesson 51 is the worked non-breaking case end to end.
- Lesson 39/35/44: the affected-selection hole above.
- Lesson 29: the hand-written data-access interfaces.
- Lesson 12: "never edit an applied migration" now has its error message.

## For the frontmatter
`files` (learner-edited): the 24 paths of the solution delta minus `README.md`. `prereqs`: 47, 46, 44, 40, 36, 32, 25, 10. Suggested minutes: 90–120.
Official pages behind the facts used: Flyway migrations/checksums and `validate`/`repair`; OpenAPI 3.0.3 "required" and `nullable`; openapi-generator `spring` and `typescript-angular`; Angular Signal Forms `maxLength`; Nx `implicitDependencies` and `nx show projects --affected --files`; Playwright `webServer` and file ordering. NOT fetched live in this build — the writer/fact-checker must fetch and quote them.

## 2026-12-22 — lesson text written (format 3), lesson writer

**Idea list, in order:** (1) the feature as precise rules (optional = absent, 140, trimmed / blank = none, sender's text). (2) the path of one word: stage table and three return routes. (3) readers before writers (worked example: the writer-first data loss at the office), the team order with the check that turns green after each step. Then one section per step, each opening with "Before reading on: where does this belong, what breaks if you skip it?": (4) the office's contract (non-breaking optional field; 140 written twice); (5) the office's hand-written check and statement; trap "a passing test run is not a compiled program" (vitest vs tsc); (6) Ledger's contract: four shapes, `@Size` → 400 before money moves, why not required / nullable; (7) V8, worked example of the edited-V3 checksum mismatch (lesson 12's promise), With-your-assistant on the migration; (8) the core: where "blank is none" lives (service, once; figure), the signature change as the compiler's to-do list, the start-state compile errors stated plainly; (9) the app: compiler finds arguments, not fields (table of five places), With-your-assistant on step 6; (10) the screens: hand-written data-access copies, form courtesy check, absent via spread, `{{ }}` vs `[innerHTML]`; (11) the e2e page object and the blast radius: the under-reporting graph, two implicitDependencies lines, the cycle stated honestly, cold e2e timeout. Closing: review exercises (spot the flaw ×8, which room dropped it), a Try-it by hand, the complete map (workspace, stack, click-path with the service in crimson as in lesson 00), "What you can now do" (concrete abilities, no congratulations).

**Pictures:** pictures.md row 48 ("one new service request carried through every room, in the order a team would do it"), the bank-branch rooms throughout, lesson 12's numbered alteration orders, lesson 35's renovated house for affected.

**Books modelled on (sequencing only):** Walls, *Spring in Action*, the "putting it all together" chapters (a feature traced through layers); Sonatype, *Maven by Example*, ch. on multi-module projects for "the compiler's list"; angular.dev tutorial "first app" end-to-end feature step for the screens order.

**Run on this machine (scratch worktree at lesson-51-solution; ports 18480 API, 18481 Express, 18483 rates):** 40.00 without memo → 201, no `memo` key; 12.50 with `"  rent "` → 201 `…"toBalanceAfter":"102.50","memo":"rent"}`; `"   "` → 201, no key; 141 × "x" → 400 `"errors":[{"message":"size must be between 0 and 140","field":"memo"}]`; history: memo on the 12.50 row only; overview activity: memo on the 12.50 item only; statement line `2026-12-22        -12.50  LDG-97D3-1  You sent 12.50 to account 2  (memo: rent)`; empty memo POSTed straight to the office → 400 naming `memo`; the notifier's log line has no memo. `nx show projects --affected --files=…TransferService.java` at the solution → the five projects; `--withTarget=test` → `["ledger-api"]`; `--withTarget=e2e` → `["ledger-web-e2e"]` (matches the builder). All other outputs (start-tag compile error, 7 failed | 30 passed, tsc errors, Flyway checksum mismatch, pre-repair affected sets, cold e2e timeout, `7 passed (21.6s)`) are the builder's, quoted from the notes above.

**Docs:** links validated (OpenAPI 3.0.3 schema object, Flyway migrations, Nx show projects, Nx implicitDependencies, Angular Signal Forms validation). No quotes from them in the text; facts used are behaviour observed in runs.

**Deferral ledger:** picked up — lesson 44 ("a backend change that Nx's affected list does not connect to the e2e suite, and how to repair the graph"), lesson 12's "never edit an applied migration" (now with its error), lesson 29's hand-written data-access interfaces, lesson 48's non-breaking downstream change (if lesson 48's writer parks "breaking vs non-breaking" for 48, this lesson's Step 1 covers the non-breaking case and names the breaking kinds). Parked by this lesson: nothing.

**Not used / lost its home:** README's "One feature through every tier" section is not part of the task (not checked). Builder's "break it" exercise (revert step 5 and read the compiler list) is folded into Step 5's text rather than its own box.

**Map:** opening click-path with no highlight (every box); closing workspace, stack and click-path (service). No map change needed; the click-path view still lacks a rates part (see lesson 50's notes).

**Length:** about 5,700 prose words by the validator. No split recommended; if needed, cut before "Reviewing what comes back" (48a: the eight steps; 48b: review, debugging and the closing map).
