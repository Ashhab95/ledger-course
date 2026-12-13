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
