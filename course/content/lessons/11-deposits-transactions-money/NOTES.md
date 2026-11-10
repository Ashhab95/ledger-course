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
