---
id: "14"
slug: "14-transaction-history-paging"
title: "Transaction history with paging and queries"
phase: 2
minutes: 60
concepts:
  - { name: "Spring Data — paging, sorting and limiting query results", url: "https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html" }
  - { name: "Spring Data JPA — using @Query", url: "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html#jpa.query-methods.at-query" }
  - { name: "Spring Data — core concepts (PageRequest)", url: "https://docs.spring.io/spring-data/commons/reference/repositories/core-concepts.html" }
  - { name: "Spring Data — web support (do not serialise Page directly)", url: "https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html" }
  - { name: "PostgreSQL — foreign keys are not indexed automatically", url: "https://www.postgresql.org/docs/current/ddl-constraints.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V5__index_transactions.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionQueryService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/TransactionResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/PageResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/TransactionController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
prereqs: ["06", "11", "13"]
figures: 3
---

## The one thing to remember

An account's history grows forever, so the API never returns "all of it": it returns **one page**, a window of a sorted list, plus enough metadata (`number`, `size`, `totalElements`, `totalPages`) for a client to draw "page 2 of 3". Spring Data does the mechanics: pass a `Pageable` to a repository method and it adds `OFFSET`/`FETCH FIRST` to the SQL and runs a `COUNT` for the totals. When a method name can no longer express the query (optional date bounds), you write it in **JPQL** with `@Query`. Two things stay in your hands: the **sort order** is fixed by the query, not chosen by the client, and the JSON shape is a **`PageResponse` you own**, never Spring's `Page`.

:::keyidea
**The client chooses the window; the server chooses the order and the shape.** `page` and `size` come from the URL (size capped at 100); "newest first" and the `{content, page}` envelope are promises the server makes and keeps.
:::

## Questions this lesson answers

1. `?page=1&size=2`: which rows come back, and how does the response know there are 3 pages?
2. Why does the JPQL say `cast(:from as timestamp) is null` instead of just `:from is null`?
3. Spring's `Page<T>` already serialises to JSON. Why wrap it in our own `PageResponse`?

Answered at the end.

## Paging: one window of a sorted list

*How do you ask the database for "rows 3 and 4, newest first" and still know the total?*

:::intuition
**A bank statement is printed one page at a time.** The clerk needs three things: the order (newest first), the page size (20 lines), and which page you want. The header then says "page 2 of 3, 47 transactions", which the clerk can only print after counting all of them once. In Ledger, the order is in the query, `page`/`size` arrive as a `Pageable`, and the count is a second, cheaper query.
:::

:::jargon Pageable · PageRequest · Page · Slice
- **`Pageable`** (`org.springframework.data.domain`): "which window": page number (**0-based**), page size, optional sort. `PageRequest.of(1, 2)` is the second page of two rows.
- **`Page<T>`**: the window's rows (`getContent()`) **plus** `getTotalElements()` and `getTotalPages()`, which cost a `COUNT` query.
- **`Slice<T>`**: rows plus only "is there a next slice?"; no count, cheaper for infinite scrolling.
:::

Step by step for `findByAccountIdOrderByOccurredAtDesc(1L, PageRequest.of(1, 2))`:

1. Spring Data parses the name as before (`AccountId` = `?`, `OrderByOccurredAtDesc` = `order by occurred_at desc`) and sees the extra `Pageable` parameter.
2. It runs the page query with the window: `offset 2 rows fetch first 2 rows only`.
3. Because the return type is `Page`, it runs `select count(*) …` with the same `where` and builds the metadata from it, unless the rows it got already determine the total (a partial first or last page).

```diagram
{
  "figure": "2.18",
  "caption": "A page is a fixed-size window slid over one sorted list; its totals describe the whole list, not the window.",
  "look": "Look at the last panel: page 2 holds a single row, yet its metadata still says 5 elements and 3 pages. The full pages needed a count query; for this partial last page Spring Data works it out as offset 4 + 1 row.",
  "type": "panels",
  "width": 640,
  "legend": [
    { "role": "infra", "label": "row in this page" },
    { "line": "dashed", "label": "row outside the window" },
    { "role": "backend", "label": "page metadata" }
  ],
  "panels": [
    { "title": "PageRequest.of(0, 2)", "spec": { "type": "boxes", "nodes": [
      { "id": "r4", "label": "DEP-4 · day 4", "x": 6, "y": 6, "w": 180, "h": 28, "role": "infra", "mono": true },
      { "id": "r3", "label": "DEP-3 · day 3", "x": 6, "y": 40, "w": 180, "h": 28, "role": "infra", "mono": true },
      { "id": "r2", "label": "DEP-2 · day 2", "x": 6, "y": 74, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r1", "label": "DEP-1 · day 1", "x": 6, "y": 108, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r0", "label": "DEP-0 · day 0", "x": 6, "y": 142, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "m", "label": "number 0", "sub": "totalElements 5 · totalPages 3", "x": 6, "y": 184, "w": 180, "h": 40, "role": "backend" } ] } },
    { "title": "PageRequest.of(1, 2)", "spec": { "type": "boxes", "nodes": [
      { "id": "r4", "label": "DEP-4 · day 4", "x": 6, "y": 6, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r3", "label": "DEP-3 · day 3", "x": 6, "y": 40, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r2", "label": "DEP-2 · day 2", "x": 6, "y": 74, "w": 180, "h": 28, "role": "infra", "mono": true },
      { "id": "r1", "label": "DEP-1 · day 1", "x": 6, "y": 108, "w": 180, "h": 28, "role": "infra", "mono": true },
      { "id": "r0", "label": "DEP-0 · day 0", "x": 6, "y": 142, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "m", "label": "number 1", "sub": "totalElements 5 · totalPages 3", "x": 6, "y": 184, "w": 180, "h": 40, "role": "backend" } ] } },
    { "title": "PageRequest.of(2, 2)", "spec": { "type": "boxes", "nodes": [
      { "id": "r4", "label": "DEP-4 · day 4", "x": 6, "y": 6, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r3", "label": "DEP-3 · day 3", "x": 6, "y": 40, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r2", "label": "DEP-2 · day 2", "x": 6, "y": 74, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r1", "label": "DEP-1 · day 1", "x": 6, "y": 108, "w": 180, "h": 28, "dashed": true, "mono": true },
      { "id": "r0", "label": "DEP-0 · day 0", "x": 6, "y": 142, "w": 180, "h": 28, "role": "infra", "mono": true },
      { "id": "m", "label": "number 2", "sub": "totalElements 5 · totalPages 3", "x": 6, "y": 184, "w": 180, "h": 40, "role": "backend", "accent": true } ] } }
  ]
}
```

Checked, from the `TransactionRepositoryTest` SQL log (five deposits one day apart, exactly the data in Figure 2.18): page 0 ran `… where t1_0.account_id=? order by t1_0.occurred_at desc fetch first ? rows only`, page 1 ran `… offset ? rows fetch first ? rows only`, and each was followed by `select count(*) from transactions t1_0 where t1_0.account_id=?`. A probe for page 2 (one row) ran no count and still reported 5 elements, 3 pages.

:::docs https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html
"A `Page` knows about the total number of elements and pages available. It does so by the infrastructure triggering a count query to calculate the overall number. As this might be expensive (depending on the store used), you can instead return a `Slice`."
:::

## Optional filters with a JPQL `@Query`

*How do you express "between `from` and `to`, where either bound may be missing" without four methods?*

A derived name for this would be `findByAccountIdAndOccurredAtGreaterThanEqualAndOccurredAtLessThanOrderByOccurredAtDescIdDesc`, and it still could not treat a `null` bound as "no bound". So write the query. **JPQL** talks about entities and fields (`Transaction t`, `t.occurredAt`), and Hibernate translates it to SQL for the configured database.

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java`**
```java
package dev.ledger.transaction;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

  List<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId);   // ← lesson 11, unchanged

  /** Same derived query, paged: Spring Data adds LIMIT/OFFSET and a COUNT query for the Page metadata. */
  Page<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId, Pageable pageable); // ← overload

  /**
   * When the method name would get silly, write JPQL. Entity names and fields, not tables and columns;
   * null parameters mean "no bound on this side". Ordering comes from the query, not the Pageable.
   */
  @Query("""
      select t from Transaction t
      where t.accountId = :accountId
        and (cast(:from as timestamp) is null or t.occurredAt >= :from)
        and (cast(:to as timestamp) is null or t.occurredAt < :to)
      order by t.occurredAt desc, t.id desc
      """)                                                        // ← half-open range [from, to); id breaks ties
  Page<Transaction> findHistory(@Param("accountId") Long accountId, @Param("from") Instant from, @Param("to") Instant to, Pageable pageable);
}
```

Read the `where` clause as two switches: when `from` is `null` the first parenthesis is true and the bound disappears; otherwise it filters. The range is **half-open** (`>= from`, `< to`), so adjacent ranges such as "March" and "April" never share a row. `t.id desc` breaks ties between rows with the same timestamp, which keeps page boundaries stable from one request to the next.

Checked: Hibernate turned it into `… where t1_0.account_id=? and (cast(? as timestamp(6)) is null or t1_0.occurred_at>=?) and (cast(? as timestamp(6)) is null or t1_0.occurred_at<?) order by t1_0.occurred_at desc,t1_0.id desc fetch first ? rows only`. With five rows and `size=10` no `count(*)` query ran at all: when the first page is not full, Spring Data already knows the total.

:::gotcha
**Why the `cast`.** A `null` parameter carries no type. PostgreSQL, the database H2 is imitating, then cannot plan `? is null` and fails with "could not determine data type of parameter"; `cast(:from as timestamp)` gives the parameter a type. Checked: on H2 2.4 the uncast `:from is null` also passes the tests, so this is about portability to the real database, not about H2. Cast only the null test, not the comparison.
:::

## The read side: a read-only service and a page shape you own

*What does `GET /api/accounts/{id}/transactions` return, and why not Spring's `Page`?*

Step by step for `GET /api/accounts/1/transactions?page=1&size=2&from=2026-03-01T00:00:00Z`:

1. **Controller.** `@RequestParam(defaultValue = "0") int page` and `defaultValue = "20"` for `size`; `from`/`to` are optional `Instant`s parsed by `@DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)`. It clamps `page ≥ 0` and `1 ≤ size ≤ 100` and builds `PageRequest.of(page, size)`. No `Sort` from the client.
2. **Service.** `TransactionQueryService.history` (in `ledger-core`) runs in `@Transactional(readOnly = true)`: a read-only transaction, so Hibernate can skip dirty checking. It returns 404 (`AccountNotFoundException`) for an unknown account rather than an empty page.
3. **Repository.** `findHistory(…)` returns `Page<Transaction>`.
4. **Mapping.** `PageResponse.of(page, TransactionResponse::from)` copies the rows into DTOs and the four numbers into `page`. `MoneySerializer` turns every amount into a string.

```diagram
{
  "figure": "2.19",
  "caption": "Query parameters become a capped PageRequest on the way in, and Spring Data's Page becomes our own PageResponse on the way out.",
  "look": "Look at the last arrow: Page<Transaction> never reaches Jackson. Only the record we defined does, so the JSON shape cannot change when Spring Data changes.",
  "type": "stack",
  "width": 640,
  "legend": [
    { "role": "frontend", "label": "client" },
    { "role": "backend", "label": "ledger-app / ledger-core" },
    { "role": "infra", "label": "database" }
  ],
  "layers": [
    { "id": "c", "label": "GET …/transactions?page=1&size=2", "role": "frontend", "mono": true },
    { "id": "ctl", "label": "TransactionController", "sub": "PageRequest.of(1, min(size, 100))", "role": "backend", "mono": true },
    { "id": "svc", "label": "TransactionQueryService", "sub": "@Transactional(readOnly = true) · 404 if no account", "role": "backend", "mono": true },
    { "id": "repo", "label": "TransactionRepository.findHistory", "sub": "JPQL → SQL + optional count", "role": "backend", "mono": true },
    { "id": "db", "label": "transactions", "sub": "index (account_id, occurred_at)", "role": "infra", "mono": true }
  ],
  "arrows": [
    { "from": "c", "to": "ctl", "label": "query params" },
    { "from": "ctl", "to": "svc", "label": "id, from, to, Pageable" },
    { "from": "svc", "to": "repo", "label": "same" },
    { "from": "repo", "to": "db", "label": "offset … fetch first …", "mono": true },
    { "from": "ctl", "to": "c", "label": "PageResponse<TransactionResponse>", "style": "accent", "mono": true }
  ]
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/PageResponse.java`**
```java
package dev.ledger.transaction;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

/**
 * Our paging envelope. Spring Data's {@code Page} serialises to a large, version-dependent shape;
 * an API should promise a small one it controls.
 */
public record PageResponse<T>(List<T> content, PageMeta page) {

  public record PageMeta(int number, int size, long totalElements, int totalPages) {} // ← exactly the 4 numbers the UI needs

  public static <E, T> PageResponse<T> of(Page<E> page, Function<E, T> mapper) {     // ← E = entity, T = DTO
    return new PageResponse<>(page.getContent().stream().map(mapper).toList(),
        new PageMeta(page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages()));
  }
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/TransactionController.java`**
```java
package dev.ledger.transaction;

import java.time.Instant;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** GET /api/accounts/{id}/transactions?page=0&size=20&from=…&to=… */
@RestController
public class TransactionController {

  static final int MAX_PAGE_SIZE = 100;

  private final TransactionQueryService queryService;

  public TransactionController(TransactionQueryService queryService) {
    this.queryService = queryService;
  }

  @GetMapping("/api/accounts/{id}/transactions")
  public PageResponse<TransactionResponse> history(
      @PathVariable Long id,
      @RequestParam(defaultValue = "0") int page,                    // ← ?page= (0-based), optional
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from, // ← 2026-03-01T00:00:00Z
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
    // Sorting lives in the repository query; the client only chooses the window.
    PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE)); // ← clamp
    return PageResponse.of(queryService.history(id, from, to, pageable), TransactionResponse::from);
  }
}
```

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionQueryService.java`**
```java
package dev.ledger.transaction;

import dev.ledger.account.AccountNotFoundException;
import dev.ledger.account.AccountRepository;
import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read side of the ledger. readOnly = true: no dirty checking, and the driver may optimise. */
@Service
public class TransactionQueryService {

  private final AccountRepository accounts;
  private final TransactionRepository transactions;

  public TransactionQueryService(AccountRepository accounts, TransactionRepository transactions) {
    this.accounts = accounts;
    this.transactions = transactions;
  }

  @Transactional(readOnly = true)
  public Page<Transaction> history(Long accountId, Instant from, Instant to, Pageable pageable) {
    if (!accounts.existsById(accountId)) {                 // ← unknown account is a 404, not an empty page
      throw new AccountNotFoundException(accountId);
    }
    return transactions.findHistory(accountId, from, to, pageable);
  }
}
```

Checked, against the running answer key after three deposits and one transfer on account 1: `GET /api/accounts/1/transactions?page=0&size=2` → `{"content":[{"id":4,…,"type":"TRANSFER_OUT","amount":"5.00","balanceAfter":"155.00",…},{"id":3,…,"type":"DEPOSIT",…}],"page":{"number":0,"size":2,"totalElements":4,"totalPages":2}}`; `?size=5000` came back with `"size":100`; account 99 → 404 `…/account-not-found`.

:::docs https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html
"While one could simply return `Page` instances from handler methods to let Jackson render them as is, we strongly recommend against this as the underlying implementation class `PageImpl` is a domain type."
:::

The `@WebMvcTest` check feeds query strings and captures what the controller passed down: `verify(queryService).history(eq(1L), isNull(), isNull(), pageable.capture())` proves missing `from`/`to` arrive as `null` and `?page=1&size=2` arrives as page 1 of size 2 (Mockito's `ArgumentCaptor` records the argument for later assertions).

## An index for the query path, and N+1

*What keeps "this account's rows, newest first" fast as the table grows, and what would quietly make it slow?*

:::intuition
**An index is the phone book's alphabetical order.** Finding "Smith, J." in a book sorted by surname then first name takes a few page turns; in an unsorted pile of 10 million cards it means reading every card. `V5` sorts a copy of the `(account_id, occurred_at)` pairs so "account 1, from March onwards" is a short walk, not a full scan.
:::

**`apps/ledger-api/ledger-core/src/main/resources/db/migration/V5__index_transactions.sql`**
```sql
-- V5: the history page always asks "rows for THIS account, newest first" — give the database a path for exactly that.
CREATE INDEX idx_transactions_account_occurred ON transactions (account_id, occurred_at);
```

Checked with H2's `EXPLAIN`: the ranged query used the new index (`/* public.idx_transactions_account_occurred: account_id = CAST(1 AS BIGINT) AND occurred_at >= … */`). The unranged one chose `CONSTRAINT_INDEX_7`, an index **H2 creates by itself** for the `account_id` foreign key. PostgreSQL does not do that ("the declaration of a foreign key constraint does not automatically create an index on the referencing columns"), so on the real database V5 is the only index this query has.

```diagram
{
  "figure": "2.20",
  "caption": "Mapping one page of 20 rows costs 21 queries if each row lazily loads its account, and one query (plus at most a count) when the row already holds what the response needs.",
  "look": "Look at the second box on each side: on the left it runs once per row, on the right once per page, because TransactionResponse only copies fields that are already in the row.",
  "type": "compare",
  "width": 640,
  "legend": [
    {
      "role": "infra",
      "label": "SQL sent"
    },
    {
      "role": "failure",
      "label": "one query per row (N+1)"
    }
  ],
  "left": {
    "title": "@ManyToOne(fetch = LAZY) Account",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "q",
          "label": "select … from transactions",
          "sub": "1 query: the page of 20",
          "x": 30,
          "y": 10,
          "w": 250,
          "h": 44,
          "role": "infra",
          "mono": true
        },
        {
          "id": "n",
          "label": "select … from accounts",
          "sub": "where id=? · × 20, one per row",
          "x": 30,
          "y": 110,
          "w": 250,
          "h": 44,
          "role": "failure",
          "mono": true,
          "accent": true
        }
      ],
      "edges": [
        {
          "from": "q",
          "to": "n",
          "label": "mapping each row"
        }
      ]
    }
  },
  "right": {
    "title": "Ledger: Long accountId",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "q",
          "label": "select … from transactions",
          "sub": "1 query: the page of 20",
          "x": 30,
          "y": 10,
          "w": 250,
          "h": 44,
          "role": "infra",
          "mono": true
        },
        {
          "id": "c",
          "label": "select count(*) …",
          "sub": "only when the page is full",
          "x": 30,
          "y": 110,
          "w": 250,
          "h": 44,
          "role": "infra",
          "mono": true
        }
      ],
      "edges": [
        {
          "from": "q",
          "to": "c",
          "label": "for the totals"
        }
      ]
    }
  }
}
```

:::gotcha
**N+1 queries.** Had `Transaction` held `@ManyToOne(fetch = LAZY) Account account` and `TransactionResponse` included `account.getOwnerName()`, one page of 20 rows would cost 1 query for the page plus up to 20 more, one per row's account: **N+1**. Ledger's entity stores a plain `accountId` (lesson 11), so the history costs exactly the page query and at most one count. With `open-in-view: false` (lesson 09) such lazy loading in the controller would not even work; it would throw instead of silently running 20 queries.
:::

## Your task

:::recipe
All paths under `apps/ledger-api/`. The start tag added `TransactionRepositoryTest` (ledger-core, `@DataJpaTest`) and `TransactionControllerTest` (ledger-app, `@WebMvcTest`).

1. Create `ledger-core/src/main/resources/db/migration/V5__index_transactions.sql` (listing above).
2. `ledger-core/…/transaction/TransactionRepository.java`: add the paged overload and `findHistory` (full listing above).
3. Create `ledger-core/…/transaction/TransactionQueryService.java` (listing above).
4. Move `TransactionResponse` into the `transaction` package, because `TransactionController` (package `dev.ledger.transaction`) needs `TransactionResponse::from`:
   ```bash
   git mv ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java ledger-app/src/main/java/dev/ledger/transaction/TransactionResponse.java
   ```
   In the moved file: `package dev.ledger.transaction;`, delete the two imports of `dev.ledger.transaction.Transaction` and `…TransactionType` (same package now), and make the factory `public static TransactionResponse from(Transaction tx)`.
5. `ledger-app/…/account/AccountController.java`: add `import dev.ledger.transaction.TransactionResponse;`.
6. Create `ledger-app/…/transaction/PageResponse.java` and `ledger-app/…/transaction/TransactionController.java` (listings above).
7. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-14 -Dsurefire.failIfNoSpecifiedTests=false`, then **Check my work**.
:::

Checked: against the answer key the lesson-14 group ran `6 test(s) in 2 class(es)`, and the shape check printed `Checked: paging, filtering and indexing are in place.`

What the checks verify:
- **TransactionRepositoryTest (@DataJpaTest paging + range query) and TransactionControllerTest pass**: five deposits one day apart → page 0 of size 2 is `DEP-4, DEP-3` with 5 elements and 3 pages, page 1 is `DEP-2, DEP-1`; `findHistory` with [day 1, day 3) returns `DEP-2, DEP-1` and with two `null`s all 5; over HTTP `?page=1&size=2` yields `page.number == 1`, `totalPages == 3` and string money, ISO timestamps reach the service as `Instant`s, `size=5000` is capped at ≤ 100, and an unknown account is a 404.
- **Pageable repository method + JPQL @Query, read-only query service, V5 index, PageResponse DTO (never a raw Page), size capped**: reads your sources for each of those.

## Where this fits

This closes phase 2: Ledger now stores accounts and an append-only ledger, moves money atomically and race-free, and pages through history. Phase 3 builds the Angular client that calls these endpoints: lesson 21's history view consumes exactly this `{content, page}` envelope and the string amounts from lesson 11.

## Answers to the opening questions

1. **Rows 3 and 4 of the newest-first list** (`offset 2 rows fetch first 2 rows only`). The totals come from a separate `select count(*)` over the same `where` clause, which Spring Data runs because the method returns `Page`.
2. **Because a `null` parameter has no type.** PostgreSQL cannot plan `? is null` for an untyped parameter; the cast supplies one. H2 happens to accept both forms, so the cast is for the database we are imitating.
3. **Because `Page`'s JSON is not a contract.** `PageImpl` is a domain type whose serialised shape may change between Spring Data versions; `PageResponse` is four numbers and a list that the Angular client (and lesson 23's OpenAPI contract) can rely on.
