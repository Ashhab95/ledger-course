# Lesson 14 — writer notes (P4)

## Sources of truth
- Diffs: `lesson-13-solution..lesson-14-start` (TransactionRepositoryTest, TransactionControllerTest) and `lesson-14-start..lesson-14-solution` (V5, repository methods, TransactionQueryService, PageResponse, TransactionController, TransactionResponse moved from `dev.ledger.account` to `dev.ledger.transaction` with a public `from`, AccountController import).
- The solution diff also adds an `import dev.ledger.transaction.TransactionResponse;` to the course-owned `DepositControllerTest` (lesson 11). That test never references `TransactionResponse`, so the import is unused and the learner does not need it; the recipe does not mention it.
- Real output, throwaway worktree of `lesson-14-solution` (removed afterwards):
  - SQL for paged derived query (page 0 / page 1) and the count query; JPQL SQL with `cast(? as timestamp(6)) is null`; no count query when the first page is not full.
  - Probe test (temporary, deleted): `PageRequest.of(2, 2)` on five rows ran no count and returned totalElements 5, totalPages 3, 1 row.
  - Experiment: `:from is null` without cast → all three `TransactionRepositoryTest` tests still pass on H2 2.4.
  - Probe test (temporary, deleted) with H2 `EXPLAIN`: un-ranged query used `public.CONSTRAINT_INDEX_7` (H2's automatic FK index); ranged query used `public.idx_transactions_account_occurred`.
  - Running jar on port 18089: curl outputs quoted in the lesson (PageResponse JSON, size capped to 100, 404 problem).
  - Both lesson checks pass against the worktree (`6 test(s) in 2 class(es)`).

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html (Pageable/Page/Slice, count-query quote, OrderBy)
- https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html (@Query, @Param, countQuery note)
- https://docs.spring.io/spring-data/commons/reference/repositories/core-concepts.html (PageRequest.of(1, 20) example)
- https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html ("strongly recommend against" rendering PageImpl; page is 0-indexed)
- https://www.postgresql.org/docs/current/ddl-constraints.html (FK does not create an index on referencing columns)

## Unverified / judgement calls
- The PostgreSQL failure for an uncast null parameter ("could not determine data type of parameter $1") is not reproducible here (no PostgreSQL, no Docker). Sources: pgJDBC mailing-list threads and the Hibernate forum thread "After upgrading hibernate from v5 to v6, query with LocalDateTime parameter throws an error" (discourse.hibernate.org/t/…/9652), where a Hibernate maintainer suggests `cast(:x as timestamp) is null`. The lesson states that H2 accepts both forms.
- "readOnly lets Hibernate skip dirty checking" paraphrases the answer key's comment; the Spring docs only say "Read-write versus read-only transaction" / a hint.
- N+1 is explained on a hypothetical mapping (Ledger's entity has no association), as the curriculum asks for "N+1 awareness".
