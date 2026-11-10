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
