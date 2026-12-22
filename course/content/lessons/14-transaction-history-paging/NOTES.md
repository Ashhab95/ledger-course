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

## Prof-notes rewrite (2026-12-12)

**What changed.** lesson.md rewritten in the prof-notes style. Carried example: Alice's history at the end of phase 2, built from lessons 11–12's flow: DEP 25.00 (#1, 125.00), TRANSFER_OUT 40.00 to Bob (#2, 85.00, LDG-A941-1), DEP 10.00 (#4, 95.00), TRANSFER_IN 15.00 from Bob (#6, 110.00, LDG-D7F6-1), DEP 5.00 (#7, 115.00); five rows → pages of two, matching the shape of the test's five deposits. Figures 14.1–14.5 at width 468 (were 640): rows cut into pages (boxes + groups + notes), half-open ranges (timeline), request sequence with the three statements, Page vs PageResponse (compare), scan vs index (compare). Boxes: 2 keyidea, 2 worked, 4 yourturn, 2 trap, 1 tryit, 2 docs. `minutes` 60 → 70. quiz.json and hints.json unchanged.

**Re-verified (throwaway worktree at lesson-14-solution, port 8134, removed afterwards; `spring-boot:run` with `--logging.level.org.hibernate.SQL=debug`).**
- `?page=0&size=2` → #7, #6, `{"number":0,"size":2,"totalElements":5,"totalPages":3}`; `?page=1&size=2` → #4 (DEPOSIT 10.00, 95.00), #2 (TRANSFER_OUT 40.00, 85.00, LDG-A941-1); `?page=2&size=2` → #1 only, same totals.
- Statements per request: page 0 and page 1: `select count(*) from accounts a1_0 where a1_0.id=?` (existsById), the page select, `select count(*) from transactions …`; page 2: no count; `size=5000` → `"size":100`, 5 rows, no count; account 99 → only the existsById statement, 404 problem `Account not found`.
- `from=2026-12-12T17:44:05Z` → #7, #6, #4 (3 elements, 1 page, no count); `to=…:05Z&size=1` → #2, totalElements 2, totalPages 2; `page=-3&size=0` → number 0, size 1, totalElements 5, totalPages 5.
- Older facts reused from the notes above: derived-query SQL, H2 EXPLAIN index choice, uncast `:from is null` passing on H2, PostgreSQL FK quote.

**Unverified / reasoned.** Your turn 14.1 (47 rows; empty page 3 still counts), 14.3 (offset shift when a row arrives between pages), 14.4 (N+1 count, LazyInitializationException with open-in-view false) are reasoned from Spring Data/Hibernate behaviour, not run. PostgreSQL uncast-null failure still not reproducible here (as before).

**Answer-key note (unchanged from before).** The lesson-14 solution diff adds an unused `import dev.ledger.transaction.TransactionResponse;` to the course-owned `DepositControllerTest`; the recipe ignores it.

**Validator:** 0 errors, 0 warnings, 2385 prose words, 5 figures, 5/5 links ok. **Render-check:** passes (both themes, all column settings).

**Figure pass (2026-12-12).** Figure 14.4: "PageResponse.of(page, …)" wrapped onto two lines and the four-field sub-line touched its box edges; now `PageResponse.of(…)` and a comma-separated sub-line with margin. Captions/side titles of 14.4–14.5 put code in backticks. 14.1–14.3 and 14.5 inspected in both themes and kept. Render-check ✔ (5 figures); validator 0 errors, 0 warnings.

## Intuition-first rewrite, format 3 (2026-12-22)

**Ideas, in order.** (1) Why you never load the whole history: lesson 11's `List` method returns everything and a history only grows; the archivist brings one page with "page 2 of 3"; the page request (page from 0, size) versus the page reply (rows + four numbers); `Pageable`/`Page`, the window in SQL, the count query and when it is skipped; `Slice` named once. (2) Where sorting happens and when a name runs out: `@Query` + JPQL (entities and fields, named slots, `@Param`) as reading skill, syntax as lookup; the three parts of `findHistory` (null switch, half-open range, order with tie-breaker in the query); the cast trap; the database sorts, an index makes it cheap (V5, card-index picture), FK-is-not-an-index trap. (3) The endpoint: the controller clamps (`@RequestParam`, the one `PageRequest.of` line), the read-only service tells "nobody" (404) from "nothing yet" (empty page), the reply is Ledger's own `PageResponse`, `TransactionResponse` moves packages. N+1 kept as a short trap (review skill), not a section.

**Deferrals picked up.** Lesson 09: "queries a method name cannot express (`@Query`) and reading a long history page by page". Lesson 11: "`findByAccountIdOrderByOccurredAtDesc`: reading an account's history, newest first, a page at a time". Lesson 13: "`@Query(\"select a from Account a where a.id = :id\")` … JPQL, and `@Param`" (explicit paragraph re-reading `findByIdForUpdate`). All three named in the paragraph under Figure 14.1. Nothing parked forward (`deferred: []`); marked lookup instead: JPQL grammar, `Page`'s getter names, `@DateTimeFormat`'s attribute, generic type notation, cursor paging.

**Pictures.** pictures.md mapping for 14: the archivist brings one page of the history with "page N of M". Added inside the explanation: the index as the archivist's card index (one drawer per customer, cards in date order); the back-of-a-book index. No new picture-family element; proposed to the orchestrator only if a later lesson needs the card index again.

**Modelled on.** Spilcă, *Spring Start Here*, the Spring Data chapter's order (repository methods by name first, then a written query when the name runs out); the "window plus count" framing is ours. No text used.

**Run for this rewrite (scratch worktree `.course-state/rewrite/wt-14` from lesson-14-start, removed afterwards).**
- Task followed from the text (listings extracted from lesson.md, `git mv` and the three edits applied as written): all 7 files byte-identical to lesson-14-solution.
- `npm run check -- 14 --repo <worktree>`: 2/2 passed.
- Server on port 18140 (`spring-boot:run -Dspring-boot.run.arguments=--server.port=18140`), the Try-it's five curl commands as printed: deposit #1 125.00, transfer LDG-A099-1 (85.00 / 90.00), deposit #4 95.00, transfer back LDG-5714-1 (Bob 75.00, Alice 110.00), deposit #7 115.00. `?page=1&size=2` → #4, #2 with `{"number":1,"size":2,"totalElements":5,"totalPages":3}`; `size=5000` → 5 rows, size 100, 1 page; account 99 → `404`, `"title":"Account not found"`; `page=-3&size=0` → [#7], size 1, 5 pages. The lesson's JSON excerpt elides times and references and says they differ.
- Reused from the 2026-12-12 notes (unchanged answer key): SQL per request and when the count is skipped, the `to=…:05Z` result and the 17:44:05 timeline, the JPQL→SQL line, H2 EXPLAIN index choice, uncast null passing on H2.
- validate-content 0 errors (remaining density warnings: Your-turn questions with query strings, the recipe's paths, the Try-it commands); terms-first-use reviewed (flags `-pl`/`-am` from lesson 07, curl flags from lessons 11–12); render-check ✔ 7 figures in both themes, both viewports, IDE open/closed, 640/1600 columns.

**Unverified / reasoned.** PostgreSQL's failure on an uncast null parameter (as before, no PostgreSQL here). Your turns (47 rows; a row arriving between pages) and the N+1 trap are reasoned. The "three thousand rows after ten years" is round arithmetic (one row a day × 3,650), not measured. The "With your assistant" Try-it describes what a good answer looks like; no assistant output was captured.

**No longer has a home.** The opening three questions and answers panel. The worked "three pages, how many statements?" table is folded into Figure 14.3 and the Key concept. The `LazyInitializationException` half of the old N+1 Your turn is dropped (open-in-view is not taught in the rewritten lesson 09 in a form the cold reader could use here).

**Split?** No: three ideas, ~3,950 prose words.
