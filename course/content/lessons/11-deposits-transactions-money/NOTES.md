# Lesson 11 — writer notes (P4)

## Sources of truth
- Diffs: `lesson-10-solution..lesson-11-start` (DepositServiceTest, DepositControllerTest, MoneyWireFormatTest; BankControllerTest tolerates string money) and `lesson-11-start..lesson-11-solution`.
- The solution diff also edits two OLDER check files, `AccountServiceTest` (lesson 03) and `AccountServiceNormalisationTest` (lesson 08), because `AccountService` gains a constructor parameter and they call the constructor directly. The recipe tells the learner to make exactly that edit (step 6); without it ledger-core does not compile. They are listed in `files:`.
- Real output, throwaway worktree of `lesson-11-solution` (removed afterwards):
  - SQL order for one deposit (show-sql): `select … from accounts … where a1_0.id=?` → `insert into transactions (…) values (…,default)` → `update accounts set balance=?,opened_at=?,owner_name=? where id=?`.
  - Failure path with `JpaTransactionManager` DEBUG: `Creating new transaction with name [dev.ledger.account.AccountService.deposit]: PROPAGATION_REQUIRED,ISOLATION_DEFAULT`, `Participating in existing transaction` (the repository call), `Initiating transaction rollback`; no INSERT and no UPDATE sent.
  - Experiment: `MoneySerializer` without `@JacksonComponent` + a `@Configuration JacksonMoneyConfig` with a `JsonMapperBuilderCustomizer` adding a `SimpleModule` → `MoneyWireFormatTest` (2 tests) passed, `DepositControllerTest.depositReturns201WithTheLedgerRowAndStringMoney` failed: `expected: "25.00" but was: 25.0`.
  - jshell (JDK 25): `0.1 + 0.2` → `0.30000000000000004`; `new BigDecimal(0.1)` → `0.1000000000000000055511151231257827021181583404541015625`; HALF_EVEN 0.125→0.12, 0.135→0.14; HALF_UP 0.125→0.13; `100.00 equals 100.0000` false, compareTo 0.
  - Both lesson checks pass against the worktree (`8 test(s) in 3 class(es)`).

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html ("enabled via AOP proxies", TransactionInterceptor)
- https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html (self-invocation quote; visibility; defaults: REQUIRED, DEFAULT, read-write, RuntimeException/Error roll back)
- https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html (checked exceptions do not roll back; rollbackFor)
- https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html (REQUIRED joins; REQUIRES_NEW independent)
- https://docs.spring.io/spring-boot/reference/features/json.html (@JacksonComponent on ValueSerializer; "All @JacksonComponent beans … are automatically registered")
- https://docs.spring.io/spring-boot/how-to/spring-mvc.html (JsonMapperBuilderCustomizer FQN `org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer`)
- https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html (@WebMvcTest scanned-bean list incl. @JacksonComponent; "Test slices exclude @Configuration classes from scanning.")
- https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide (`@JsonComponent` is now `@JacksonComponent`; `tools.jackson` packages)
- https://github.com/FasterXML/jackson/blob/main/jackson3/MIGRATING_TO_JACKSON_3.md (JsonSerializer→ValueSerializer, SerializerProvider→SerializationContext, annotations stay `com.fasterxml.jackson.annotation`, exceptions unchecked)
- https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html (unscaled value + scale; BigDecimal(double) warning; equals vs natural order)

## Unverified / judgement calls
- "The proxy is a generated subclass": for a class without interfaces Spring Boot uses class-based (CGLIB) proxies by default; not re-fetched this session.
- The Python analogy (SQLAlchemy `with session.begin():`) is from general knowledge.
- The `DepositServiceTest` worked-example numbers (Dana 10.00 + 15.00) come from the test; the SQL sequence is from the real log of that test.

## Deviations noticed
- The answer-key commit message for lesson-11-solution still says "Jackson 3 customizer"; the code (and checks) use `@JacksonComponent MoneySerializer`, which the lesson follows.

## Prof-notes rewrite (2026-12-12)

**What changed.** lesson.md rewritten in the prof-notes style (questions → connecting paragraph → claim-titled sections → answers → takeaways → reading). One carried example: Alice's 25.00 deposit (100.00 → 125.00) via `POST /api/accounts/1/deposits`; the test's Dana/Frank numbers appear where the tests are discussed. Figures renumbered per lesson (11.1–11.7), all width 520 (was 640). New: 11.1 (before/after rows), 11.2 (sequence diagram of the logged request), 11.7 (why the start tag is red). Boxes: 3 keyidea, 2 worked, 4 yourturn, 2 trap, 1 tryit, 2 docs. `minutes` 75 → 85. hints.json levels 1–2 rewritten (they told the learner to edit the two old tests); quiz.json unchanged (still consistent).

**Answer-key change applied (brief §3, L11).** Verified with `git -C reference diff lesson-10-solution lesson-11-start`: the start tag already contains `AccountServiceTest` and `AccountServiceNormalisationTest` with `new AccountService(repository, mock(TransactionRepository.class), …)` and the `TransactionRepository` import; `lesson-11-start..lesson-11-solution` no longer touches them. The old recipe step 6 is gone, the two test files are dropped from `files:`, and a section + Worked example explain why the build is red. The NOTES bullet above about "step 6" is superseded.

**Re-verified (throwaway worktree of the reference, removed afterwards; ports 8131/8132/8134).**
- lesson-11-start, `./mvnw -q -B test -Dgroups=lesson-11 …`: `AccountServiceTest.java:[9,30] package dev.ledger.transaction does not exist` (+ the Normalisation test, + `cannot find symbol TransactionRepository`).
- Same, after copying only `Transaction`, `TransactionType`, `TransactionRepository` from the solution: `AccountServiceTest.java:[31,42] constructor AccountService in class dev.ledger.account.AccountService cannot be applied to given types;` `required: dev.ledger.account.AccountRepository,java.time.Clock` `found: dev.ledger.account.AccountRepository,dev.ledger.transaction.TransactionRepository,java.time.Clock`.
- lesson-11-solution running via `./mvnw -B -ntp -pl ledger-app -am spring-boot:run -Dspring-boot.run.arguments="--server.port=8131 --logging.level.org.hibernate.SQL=debug"` (so `spring-boot:run` works at this tag; the lesson-12 NOTES issue about it is resolved in the current answer key): `POST /api/accounts/1/deposits {"amount":"25.00"}` → `201`, `{"id":1,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"125.00","occurredAt":"…","reference":"DEP-A29B418C"}`; `{"amount":0.1}` → `"amount":"0.10","balanceAfter":"125.10"`; `{"amount":"0.00"}` → 400 `amount must be at least 0.01`; account 99 → 404. SQL per deposit: `select … from accounts a1_0 where a1_0.id=?`, `insert into transactions (…) values (…,default)`, `update accounts set balance=?,opened_at=?,owner_name=? where id=?`.
- Validator (with links): 0 errors, 0 warnings, 2593 prose words, 7 figures, 7/7 links ok.

**Unverified / reasoned.**
- Your turn 11.1 (checked exception commits the balance UPDATE without the ledger row) is reasoned from the "Rolling back" docs page, not run.
- Your turn 11.2(b) (self-invocation: `findById` returns an entity that is detached after Spring Data's own short transaction, so the balance change is never flushed while each `save` commits its INSERT) is reasoned from SimpleJpaRepository's transactional defaults and `open-in-view: false`; not run.
- Your turn 11.4 JavaScript results (`"0.10" + "0.20"` → `"0.100.20"`) are standard JS semantics, not run in a browser.
- "Proxy is a generated object" (CGLIB subclass for classes without interfaces) not re-fetched.

**Render-check pending** (no course server on :4300 during the rewrite). Figure 11.2 uses the new `sequence` type; 11.3 is four snapshot panels (2 columns); no kit features are missing.

**Follow-up (2026-12-12, same day).** All figures re-laid out at width 468 (x/w scaled by 0.89): at 520 they rendered 536px wide and failed render-check against the 530/487px columns. Render-check (course server on :4300) now passes in both themes; the "render-check pending" note above is superseded. Validator re-run after its update for the new directives: 0 errors.

**Figure pass (2026-12-12).** Validator warnings fixed: Figure 11.4's "begin · commit" pill was lifted off its 98px edge (left column narrowed to 150 so the edge is 131px long); Figure 11.7's two "3 arguments" pills were lifted (AccountService moved right and centred between the two tests so both diagonals are long enough). Captions, Look paragraphs and panel titles of 11.1–11.7 put code in backticks. Other figures (11.2 sequence, 11.3 four snapshot panels) inspected in both themes and kept. Render-check ✔ (7 figures); validator 0 errors, 0 warnings.

## Intuition-first rewrite, format 3 (2026-12-22)

**Ideas, in order.** (1) A deposit is two writes (journal table V3, the `Transaction` card, what a half-done deposit does to the book). (2) What a transaction is: pencil, ink (commit), rub out (rollback); a database feature (sqlite3/SQLAlchemy comparison). (3) `@Transactional` and the proxy ("the door assistant" the manager posts at the officer's door). (4) When the balance reaches the book: managed card, flush, the real SQL order. (5) The door only works from outside: self-invocation (run), private methods, the Jakarta annotation, checked exceptions. (6) Exact money: double vs BigDecimal, scale, NUMERIC(19,4), HALF_EVEN, `Money`, `Account.deposit`, equals vs compareTo. (7) Money leaves as text: MoneySerializer, `@JacksonComponent` vs `@Configuration` (test slice), Jackson 2→3 renames as lookup. (8) The endpoint (records + controller method, nothing new). Your task with a "red, redder, green" worked example.

**Pictures.** From pictures.md: officer = service, archivist = repository, index card = entity, manager = container, pencil/ink/rub-out = transaction (planned mapping 11–12), exact digits = BigDecimal/NUMERIC/string. New, within the branch family (proposed for pictures.md, not edited): **the door assistant the manager posts at the officer's door = the `@Transactional` proxy**; the officer talking to himself at his desk never passes the door = self-invocation; the archivist remembering every card he handed out and copying changed ones into the book before inking = managed entity + flush. Where the transaction picture stops: what others see of pencil is isolation (lesson 13).

**Modelled on.** Spilcă, *Spring Start Here*, ch. 13 (transactions): the order "the problem of a half-done operation → what a transaction is → @Transactional → how Spring does it with an aspect/proxy → rollback only on runtime exceptions". Own words throughout; no book text quoted.

**Run / verified this session.**
- Scratch worktree of lesson-11-solution with a throwaway `depositTwice` + test: the injected bean's class is `dev.ledger.account.AccountService$$SpringCGLIB$$0`; a normal deposit gives 125.0000; `depositTwice(…, 25.00)` on a 100.00 account leaves the balance at `100.0000` and writes two `DEPOSIT 25.0000 balanceAfter=125.0000` rows (no exception). This replaces the "reasoned, not run" status of the old Your turn 11.2.
- The task was done from the text alone in `.course-state/rewrite/wt-11` (from lesson-11-start; files written from the lesson's own listings, edits applied as the recipe words them): `./mvnw test` → 33 tests, 0 failures, BUILD SUCCESS; `npm run check -- 11 --repo …` → 2/2. Worktree removed.
- Reused from the earlier notes (answer key unchanged): SQL order select → insert → update; the rollback debug lines; the jshell results; the curl outputs; the `@Configuration` experiment (`expected: "25.00" but was: 25.0`); the red/redder compile errors.
- Validator 0 errors, 0 warnings (5,580 prose words, 8 figures); terms-first-use reviewed; render-check ✔ (8 figures, both viewports, IDE open/closed, both themes, 640/1600 columns).

**Unverified / reasoned.** Your turn "A checked exception" (from the Rolling back docs page); Your turn "Where the 125.00 lives" (b) (an extra `save` of a managed card changes nothing); the JavaScript results in "What the browser does with it"; `0.135` HALF_UP → 0.14 and `new BigDecimal("0.1").add(…"0.2")` → 0.3 (arithmetic, not re-run).

**Deferral ledger.** propagation → 12 (picked up there, section "The archivists join the officer's session"); isolation / two deposits at once → 13; `findByAccountIdOrderByOccurredAtDesc` → 14; how Angular shows money strings → 16; money in the contract → 23.

**No longer has a home.** The `@MockitoBean` explanation of why the rollback test mocks `TransactionRepository` (now one sentence of the worked example); the stand-alone "start tag is red" figure (kept as a worked example table only); the Propagation/Isolation paragraph (parked); the dedicated test-slice compare figure (replaced by prose + real output).

**Split recommendation.** The lesson carries three big ideas (transaction + proxy, exact money, money as a JSON string) at ~5,600 words. It holds together because one deposit carries all three, but if the user finds it long, cut after "The door only works from outside": 11a = journal + transaction + @Transactional + proxy pitfalls; 11b = BigDecimal/NUMERIC/HALF_EVEN + MoneySerializer + the endpoint. That would need an answer-key split (Money/MoneySerializer/DepositRequest in 11b) by the builder.

## Answer-key builder (2026-12-22): the split recommended above is DONE in the answer key
- Lesson 11 = journal + transaction + `@Transactional` + proxy. New `lesson-11-solution` delta: `V3__create_transactions.sql`, `Transaction`, `TransactionType`, `TransactionRepository`, `Account.deposit` (plain `balance.add(amount)` with a positive check, NO `Money`), `AccountService.deposit` `@Transactional` (writes the raw `amount` on the row). There is **no HTTP endpoint for deposits at lesson-11-solution**, no `Money`, no `MoneySerializer`, no `DepositRequest`: all of that is lesson 50 (`50-exact-money-and-the-deposit-endpoint`, read right after this one; see its NOTES.md).
- `lesson-11-start` gives `DepositServiceTest` only (+ the constructor edit in the two `AccountService` unit tests). Checks: `junit-lesson-11` (3 tests) and `journal-shape` (was `money-shape`, minus the money parts).
- Consequences for this lesson's text: cut everything from "A double cannot count cents" on; remove curl/`POST …/deposits` steps from the task and Try-its (prove the transaction with the test and its SQL log, or by calling the service from the test); the listing of `Account.deposit` and of the service line must be re-copied from the new tag (they no longer mention `Money`); the folder slug still says "…-money" (not renamed, the writers own the files in it).


## Split rewrite: transactions only (writer, 2026-12-22)
- Cut the format-3 text to its transaction half (journal, pencil/ink, `@Transactional` and the door assistant, dirty checking and flush, self-invocation, checked exceptions). Removed: "A double cannot count cents", "Money leaves the server as text", "The deposit endpoint", the curl Try it, the money/serializer/endpoint steps of the recipe. They live in lesson 50 now.
- New: subsection "The account card learns to take a deposit" (the `Account.deposit` listing re-copied from the new `lesson-11-solution`: plain `signum()` check and `balance.add`), honest note that lesson 50 changes two of its lines. Service listing re-copied (raw `amount` on the journal line, no `Money`). Figures 11.4/11.5/11.6 now show the test as the caller (no controller); the old 11.7 and 11.8 moved to lesson 50. Title = curriculum.json. Kept the cold reader's fixes (dirty checking defined as its own paragraph; lesson 09's "each test is rolled back" picked up).
- New Try it "Watch the door assistant in the log": `SPRING_JPA_SHOWSQL=true LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_ORM_JPA=debug ./mvnw -q test -Dgroups=lesson-11 | grep -E "Hibernate:|AccountService.deposit|Initiating"`. Run against lesson-11-solution: Dana's block = `Creating new transaction with name [dev.ledger.account.AccountService.deposit]` → select → `insert into transactions` → `Initiating transaction commit` → `update accounts`; Erin's and Frank's = select → `Initiating transaction rollback`, no insert, no update; each `insert into accounts` (openAccount, no @Transactional) is followed by its own commit. Note: `LOGGING_LEVEL_ORG_HIBERNATE_SQL` does NOT work as an env var (relaxed binding lower-cases it to `org.hibernate.sql`), hence `SPRING_JPA_SHOWSQL`.
- Red/redder/green re-run on the new start tag: with the three-argument constructor but no `deposit`, `DepositServiceTest.java:[40,38] cannot find symbol` (ledger-app).
- Task done from the text alone in `.course-state/rewrite/wt-11` (from `lesson-11-start`): `./mvnw test` BUILD SUCCESS; `npm run check -- 11 --repo …` → 2/2. Worktree removed.
- Validator 0 errors 0 warnings (4,345 prose words, 6 figures); terms-first-use reviewed; render-check ✔ (6 figures).
- Deferral ledger: money exactness / `Money` / why not double → 50; money as a JSON string → 50; the endpoint → 50; propagation → 12; isolation → 13; the history finder → 14. Removed from this lesson's ledger (moved to 50's): Angular showing money strings → 16; money in the contract → 23.
- Other lessons that still say "lesson 11" for money, the serializer or the endpoint are listed in the report to the orchestrator (03, 04, 05, 06, 09, 12, 14, 15, 16, 19, 22, 23, 25, 26, 37, 38, 39, 44).
