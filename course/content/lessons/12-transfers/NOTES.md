# Lesson 12 — writer notes (P4)

## Sources of truth
- Diffs: `lesson-11-solution..lesson-12-start` (TransferServiceTest, TransferControllerTest) and `lesson-12-start..lesson-12-solution`.
- Real output, throwaway worktree of `lesson-12-solution` (removed afterwards):
  - SQL per successful transfer: 2 × `select … from accounts`, 2 × `insert into transactions`, 2 × `update accounts`; insufficient funds: the 2 selects only. `ReferenceGenerator ready (prefix …)` logged once per transfer.
  - Experiment: plain `ReferenceGenerator` constructor parameter → `Expecting actual: "LDG-2103-2" to end with: "-1"`.
  - Running jar (`./mvnw -DskipTests package` + `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar --server.port=18089`): curl outputs quoted in the lesson (201 body; 422 with `Content-Type: application/problem+json`, `"shortfall":"420.00"`; 400 same-account; 400 validation with two errors).
  - Both lesson checks pass against the worktree (`8 test(s) in 2 class(es)`).

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html (REQUIRED joins the outer transaction)
- https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html (singleton-with-prototype quote; ObjectFactory/ObjectProvider as injection points)
- https://www.rfc-editor.org/rfc/rfc9110.txt §15.5.21 (422 quote)
- https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/http/HttpStatus.html (7.0.10: `UNPROCESSABLE_ENTITY` deprecated since 7.0 in favour of `UNPROCESSABLE_CONTENT`)

## Unverified / judgement calls
- The `ObjectProvider` JARGON text ("a lazy getBean") paraphrases the scopes page plus general Spring knowledge; `getIfAvailable` is named on that page.
- Idempotency keys: concept only (the curriculum lists it as "concept"); no official doc quoted.
- Figure 2.13's right-hand prefixes (`LDG-9D42`, `LDG-5C17`) are illustrative (prefixes are random); the lesson says so. `LDG-9D42-1` did appear in the curl run.

## Deviations / issues noticed (for the coordinator)
- **`./mvnw -pl ledger-app -am spring-boot:run` fails in the answer key** (checked at lesson-12-solution): the reactor includes the parent `ledger-api` (packaging `pom`), which does not set `spring-boot.run.skip`, so the run goal fails there with "Unable to find a suitable main class". `git grep` shows no `spring-boot.run.skip` in the parent POM at lesson-07, -14 or -41 solution; `apps/ledger-api/project.json`'s `serve` target uses this command. This lesson therefore demonstrates the API with `java -jar` and does not ask the learner to run `spring-boot:run`.
- The insufficient-funds `detail` text uses `toPlainString()` of a scale-4 value ("short by 420.0000") while the `shortfall` member is serialised as "420.00"; harmless, quoted as-is.
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html is listed in `concepts` as the ProblemDetail reference from lesson 06; it was link-checked (200) but not re-read or quoted in this lesson.

## Prof-notes rewrite (2026-12-12)

**What changed.** lesson.md rewritten in the prof-notes style. Carried example changed from the test's/old 30.00 to the course-wide one: Alice (125.00 after lesson 11's deposit) sends Bob (50.00) 40.00 → 85.00 / 90.00, then Bob tries 500.00 → 422, shortfall 410.00. The tests' own customers (Gina/Hugo 30.00, Kim 480.00 shortfall, Ida/Jon) appear where the checks are described. Figures 12.1–12.6, all width 520 (was 640): before/after rows (panels), transfer sequence with REQUIRED propagation, prototype-vs-ObjectProvider compare, validation gates (stack with side notes), 422 sequence through proxy rollback, lost-response timeline. Boxes: 2 keyidea, 2 worked, 5 yourturn, 1 trap, 1 tryit, 2 docs, 1 definition. `minutes` 60 → 75. quiz.json and hints.json unchanged (consistent with the text).

**Re-verified (throwaway worktree at lesson-12-solution, port 8132, removed afterwards).** `./mvnw -B -ntp -pl ledger-app -am spring-boot:run -Dspring-boot.run.arguments="--server.port=8132 --logging.level.org.hibernate.SQL=debug"` starts fine (the earlier "spring-boot:run fails" deviation in these notes no longer reproduces with the current answer key). After `POST /api/accounts/1/deposits {"amount":"25.00"}`:
- `POST /api/transfers {"fromAccountId":1,"toAccountId":2,"amount":"40.00"}` → `201`, `{"reference":"LDG-6FEA-1","fromAccountId":1,"toAccountId":2,"amount":"40.00","occurredAt":"…","fromBalanceAfter":"85.00","toBalanceAfter":"90.00"}`; SQL: 2 × select accounts, log `ReferenceGenerator ready (prefix LDG-6FEA)`, 2 × insert transactions, 2 × update accounts.
- `{"fromAccountId":2,"toAccountId":1,"amount":"500.00"}` → `422`, `Content-Type: application/problem+json`, `{"detail":"Account 2 is short by 410.0000","instance":"/api/transfers","status":422,"title":"Insufficient funds","type":"https://ledger.dev/problems/insufficient-funds","accountId":2,"shortfall":"410.00"}`; SQL: the 2 selects only.
- same account → 400 `Cannot transfer from account 1 to itself`; `{"fromAccountId":1,"amount":"0"}` → 400 with `amount must be at least 0.01` and `toAccountId is required`; `GET /api/accounts` → Alice 85.00, Bob 90.00.
- `LDG-D7F6` (Figure 12.3) is a real prefix from the lesson-14 run of the same flow.

**Unverified / reasoned.** Your turn 12.1 (reordered writes roll back the inserts), 12.2 (checked exception commits; harmful only if an entity changed first), 12.4(a) (85.00 from 85.00 succeeds: `compareTo < 0` is false) and 12.5 (retry gives Alice 45.00, Bob 130.00) are reasoned from the code, not run. Idempotency keys: concept only, no doc quoted (as before).

**Validator:** 0 errors, 0 warnings, 2447 prose words, 6 figures, 5/5 links ok. **Render-check pending** (no course server on :4300).

**Follow-up (2026-12-12, same day).** All figures re-laid out at width 468 (x/w scaled by 0.89): at 520 they rendered 536px wide and failed render-check against the 530/487px columns. Render-check (course server on :4300) now passes in both themes; the "render-check pending" note above is superseded. Validator re-run after its update for the new directives: 0 errors.

**Figure pass (2026-12-12).** Figure 12.3: the Look paragraph speaks of "one getObject() arrow per transfer" but the arrows said "transfer 1/2"; they are now `getObject()` with step badges 1 and 2. Figure 12.4: the legend listed a red "error response" swatch that no element used (the error codes are side notes); replaced by an accent entry for the gate that raises the 422. Captions of 12.2/12.3 put code in backticks. 12.2 and 12.5 (sequence diagrams) and 12.1/12.6 inspected in both themes and kept. Render-check ✔ (6 figures); validator 0 errors, 0 warnings.

## Intuition-first rewrite, format 3 (2026-12-22)

**Ideas, in order.** (1) A transfer is two journal lines with one cheque number (double entry; TRANSFER_OUT/IN; the reference). (2) One pencil session for four writes: `TransferService.transfer`, and propagation `REQUIRED` (picks up lesson 11's deferral; ties back to lesson 11's `depositTwice` experiment). (3) The rule belongs to the account: invariant, `Account.withdraw`, unchecked `InsufficientFundsException`, refused transfer sends only the two selects; trap → lesson 13. (4) A fresh reference generator per transfer: prototype-in-singleton, `ObjectProvider`. (5) 400 vs 404 vs 422, the two handlers, rules in the domain / status codes at the edge, the controller. (6) The lost reply and idempotency keys (concept only).

**Pictures.** Pencil/ink session (11–12 planned mapping); the cheque and its stub for double entry (fits inside the bank picture); lesson 03's temp (prototype) and, new, **a phone line to the manager, "send me a new temp" = `ObjectProvider`** (proposed for pictures.md); lesson 06's standard rejection slip = ProblemDetail; slip refused at the window (400) vs cheque bounced by the officer (422).

**Modelled on.** Spilcă, *Spring Start Here*, ch. 13 (the transfer example: one service method, both accounts, rollback on a runtime exception) and ch. 5 (bean scopes, prototype into singleton). Own words.

**Run / verified this session.** Task done from the text alone in `.course-state/rewrite/wt-12` (from lesson-12-start; full files written from the lesson's listings; `TransferService` assembled from the frame + the two excerpts exactly as step 6 says; the result differs from the answer key in comments only): `./mvnw test` → 41 tests, 0 failures, BUILD SUCCESS; `npm run check -- 12 --repo …` → 2/2; worktree removed. All other outputs (SQL counts, curl replies, `LDG-2103-2` failure, `LDG-6FEA`/`LDG-D7F6` prefixes) reused from the 2026-12-12 notes; the answer key has not changed. Validator 0 errors, 0 warnings (3,670 prose words, 7 figures); render-check ✔.

**Unverified / reasoned.** Your turns "Move the check", "Classify them", "Where does the change go?", "The retry" are reasoned from the code. Idempotency keys: concept only.

**Deferral ledger.** concurrency/locking → 13; Angular transfer form and showing a 422 → 20; the contract → 23; ownership → 31; after-commit notification → 38.

**No longer has a home.** The definition box for idempotency key (now inline bold term); the separate Guava/record explanation paragraph (one clause each now). quiz.json and hints.json unchanged: re-read against the new text, all five questions test ideas the lesson teaches (propagation is now taught here, not parked).

**Split.** Not recommended (~3,700 words, four ideas that all hang on one transfer).
