---
id: "14"
slug: "14-transaction-history-paging"
title: "Transaction history with paging and queries"
phase: 2
minutes: 70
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
figures: 5
---

:::questions
1. **Two rows, five known.** Alice has five ledger rows. `GET /api/accounts/1/transactions?page=1&size=2` returns two of them and says `"totalElements":5,"totalPages":3`. How does it know about the three it did not send? And why did asking for the last page, `page=2`, cost one SQL statement fewer?
2. **Ask for 5000, get 100.** `?size=5000` comes back with `"size":100`, and `?page=-3&size=0` comes back as page 0 of size 1. Nothing failed. Who rewrote the request, and what else does the client not get to choose?
3. **A question with a known answer.** Every history request we logged began with `select count(*) from accounts a1_0 where a1_0.id=?`, although for Alice the answer is always 1. What is that statement for?

*Guess first. The first answer is a second query that is sometimes skipped. The second is a promise the server makes about every page. The third is the difference between "nobody" and "nothing yet".*
:::

Lessons 11 to 13 taught Ledger to write money: deposits, transfers, and transfers that stay correct when forty of them collide. Every one of those writes left a row in `transactions`, and nothing can read those rows back over HTTP. Phase 3's Angular client will need a statement page for each account, and an account's history only grows. This lesson adds `GET /api/accounts/{id}/transactions`, which never returns "all of it": it returns one sorted **page** of rows plus the numbers a client needs to draw "page 2 of 3". The example throughout is Alice's history after this phase. She deposited 25.00 (lesson 11) and sent Bob 40.00 (lesson 12); then she deposited 10.00, Bob sent her 15.00 back, and she deposited 5.00. Five rows, newest first, ending at a balance of 115.00.

## An account's history only grows, so the API returns one window

A **page** is a window of a sorted list: a page number, a page size, and the rows that fall inside. Spring Data models the request as a **`Pageable`** (package `org.springframework.data.domain`), usually built with `PageRequest.of(page, size)`. Page numbers are **0-based**: `PageRequest.of(1, 2)` is the second page of two rows. Figure 14.1 shows Alice's five rows cut into pages of two.

```diagram
{
  "figure": "14.1",
  "caption": "Alice's five ledger rows, newest first, cut into pages of two; page 1 is rows 3 and 4 of the sorted list.",
  "look": "Look at the notes on the right: page 0 and page 1 need a count to know there are 5 rows, while the partial last page already implies it.",
  "type": "boxes",
  "width": 468,
  "legend": [
    {
      "role": "infra",
      "label": "a transactions row"
    }
  ],
  "nodes": [
    {
      "id": "r7",
      "label": "#7 DEPOSIT 5.00",
      "sub": "balance after 115.00",
      "x": 36,
      "y": 24,
      "w": 222,
      "h": 40,
      "role": "infra",
      "mono": true
    },
    {
      "id": "r6",
      "label": "#6 TRANSFER_IN 15.00",
      "sub": "110.00 · LDG-D7F6-1",
      "x": 36,
      "y": 70,
      "w": 222,
      "h": 40,
      "role": "infra",
      "mono": true
    },
    {
      "id": "r4",
      "label": "#4 DEPOSIT 10.00",
      "sub": "95.00",
      "x": 36,
      "y": 144,
      "w": 222,
      "h": 40,
      "role": "infra",
      "mono": true
    },
    {
      "id": "r2",
      "label": "#2 TRANSFER_OUT 40.00",
      "sub": "85.00 · LDG-A941-1",
      "x": 36,
      "y": 190,
      "w": 222,
      "h": 40,
      "role": "infra",
      "mono": true
    },
    {
      "id": "r1",
      "label": "#1 DEPOSIT 25.00",
      "sub": "125.00",
      "x": 36,
      "y": 264,
      "w": 222,
      "h": 40,
      "role": "infra",
      "mono": true
    }
  ],
  "groups": [
    {
      "label": "page 0",
      "nodes": [
        "r7",
        "r6"
      ]
    },
    {
      "label": "page 1",
      "nodes": [
        "r4",
        "r2"
      ]
    },
    {
      "label": "page 2",
      "nodes": [
        "r1"
      ]
    }
  ],
  "notes": [
    {
      "x": 285,
      "y": 60,
      "text": "fetch first 2 · then count(*)",
      "w": 169
    },
    {
      "x": 285,
      "y": 180,
      "text": "offset 2, fetch first 2 · then count(*)",
      "w": 169
    },
    {
      "x": 285,
      "y": 280,
      "text": "offset 4 · 1 row: no count",
      "w": 169
    }
  ]
}
```

The repository gets a paged overload of lesson 11's derived query. Adding a `Pageable` parameter is all it takes:

```java
  /** Same derived query, paged: Spring Data adds LIMIT/OFFSET and a COUNT query for the Page metadata. */
  Page<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId, Pageable pageable);
```

Spring Data parses the name exactly as before (`AccountId` becomes `where account_id=?`, `OrderByOccurredAtDesc` becomes `order by occurred_at desc`), sees the `Pageable`, and adds the window to the SQL: `offset ? rows fetch first ? rows only`. The return type decides what else happens. A **`Page<T>`** carries the rows (`getContent()`) and the totals (`getTotalElements()`, `getTotalPages()`), and the totals cost a second statement, a `select count(*)` with the same `where`. A **`Slice<T>`** carries only the rows and whether a next slice exists, so it needs no count; it suits an infinite-scroll list that never shows "page 2 of 3".

:::docs https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html
"A `Page` knows about the total number of elements and pages available. It does so by the infrastructure triggering a count query to calculate the overall number. As this might be expensive (depending on the store used), you can instead return a `Slice`."
:::

:::keyidea A page is a window plus a count
The rows come from one query with an offset and a limit; "of 3" comes from a second query that counts everything the `where` matches. Spring Data skips the second query only when the rows it got already prove the total: any page that comes back non-empty and short (fewer rows than the size), since that page must be the last.
:::

:::worked Three pages, how many statements?
Alice has five rows. Request `?page=0&size=2`, `?page=1&size=2` and `?page=2&size=2` in turn. List the SQL each one sends.

**Solution.** Count the rows each window returns, then ask whether that proves the total.

| Request | Statements, from the log | Rows | Count needed? |
|---|---|---|---|
| `page=0&size=2` | `select count(*) from accounts …`, `select … fetch first ? rows only`, `select count(*) from transactions …` | #7, #6 | yes: a full page proves nothing |
| `page=1&size=2` | the same three, with `offset ? rows fetch first ? rows only` | #4, #2 | yes |
| `page=2&size=2` | `select count(*) from accounts …`, `select … offset ? rows fetch first ? rows only` | #1 | no: 4 skipped + 1 returned, fewer than 2, so the total is 5 |

All three responses reported `"totalElements":5,"totalPages":3`, which is what we got from the running backend. The first statement of each request is the subject of opening question 3, and of the third section.
:::

:::yourturn Forty-seven rows
Bob has 47 ledger rows and the client asks with `size=20`. (a) What are `totalPages` and the number of rows on each page? (b) Which of `page=0`, `page=1`, `page=2` send a count query? (c) What does `page=3` return?

---

(a) `totalPages` = ⌈47 / 20⌉ = 3; pages hold 20, 20 and 7 rows. (b) Pages 0 and 1 return full pages, which do not prove the total, so both count. Page 2 returns 7 rows, fewer than 20, so the total is 40 + 7 = 47 without counting. (c) An empty `content` list. With no rows, Spring Data cannot infer anything and runs the count, so the response still says `totalElements` 47 and `totalPages` 3, with `number` 3.
:::

## When a method name runs out: JPQL with optional bounds

A statement page also needs a date range: "Alice's rows from 1 March", or "before 1 April", or both, or neither. A derived name for that would be `findByAccountIdAndOccurredAtGreaterThanEqualAndOccurredAtLessThanOrderByOccurredAtDescIdDesc`, and it still could not treat a missing bound as "no bound". So the query is written out, in the **JPQL** that lesson 13 used for `findByIdForUpdate`:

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

  List<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId);

  /** Same derived query, paged: Spring Data adds LIMIT/OFFSET and a COUNT query for the Page metadata. */
  Page<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId, Pageable pageable);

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
      """)
  Page<Transaction> findHistory(@Param("accountId") Long accountId, @Param("from") Instant from, @Param("to") Instant to, Pageable pageable);
}
```

Read each bound as a switch. When `from` is `null`, `cast(:from as timestamp) is null` is true and the whole parenthesis is true, so the bound disappears; otherwise the comparison filters. The range is **half-open**, `>= from` and `< to`, so adjacent ranges such as March and April never share a row. `t.id desc` breaks ties between rows with the same timestamp, so a row cannot drift from one page to the next between two requests. A `@Query` method still takes a `Pageable`: Spring Data adds the window and derives the count query from the JPQL.

Checked: Hibernate turned it into `… where t1_0.account_id=? and (cast(? as timestamp(6)) is null or t1_0.occurred_at>=?) and (cast(? as timestamp(6)) is null or t1_0.occurred_at<?) order by t1_0.occurred_at desc,t1_0.id desc fetch first ? rows only`.

```diagram
{
  "figure": "14.2",
  "caption": "One boundary instant splits Alice's rows into two half-open ranges that share no row and miss no row.",
  "look": "Look at the marker at 17:44:05: row #4, written 0.6 s after it, falls in the from-range only, and nothing falls in both.",
  "type": "timeline",
  "width": 468,
  "legend": [
    {
      "role": "infra",
      "label": "a ledger row"
    },
    {
      "role": "backend",
      "label": "rows the query keeps"
    }
  ],
  "rows": [
    {
      "label": "Alice's rows",
      "segments": [
        {
          "from": 3.3,
          "to": 3.7,
          "label": "#1",
          "role": "infra"
        },
        {
          "from": 4.5,
          "to": 4.9,
          "label": "#2",
          "role": "infra"
        },
        {
          "from": 5.6,
          "to": 6.0,
          "label": "#4",
          "role": "infra"
        },
        {
          "from": 6.8,
          "to": 7.2,
          "label": "#6",
          "role": "infra"
        },
        {
          "from": 7.9,
          "to": 8.3,
          "label": "#7",
          "role": "infra"
        }
      ]
    },
    {
      "label": "from=…:05Z",
      "segments": [
        {
          "from": 5,
          "to": 8.5,
          "label": "#7, #6, #4",
          "role": "backend",
          "accent": true
        }
      ]
    },
    {
      "label": "to=…:05Z",
      "segments": [
        {
          "from": 3,
          "to": 5,
          "label": "#2, #1",
          "role": "backend"
        }
      ]
    }
  ],
  "ticks": [
    {
      "t": 3,
      "label": ":03"
    },
    {
      "t": 4,
      "label": ":04"
    },
    {
      "t": 5,
      "label": ":05"
    },
    {
      "t": 6,
      "label": ":06"
    },
    {
      "t": 7,
      "label": ":07"
    },
    {
      "t": 8,
      "label": ":08"
    }
  ],
  "markers": [
    {
      "t": 5,
      "label": "17:44:05Z"
    }
  ],
  "axis": "seconds past 17:44 UTC"
}
```

:::trap `:from is null` is not portable SQL
A `null` parameter carries no type. PostgreSQL, the database H2 imitates here, cannot plan `? is null` for an untyped parameter and fails with "could not determine data type of parameter"; `cast(:from as timestamp)` gives it one. On H2 2.4 the uncast form also passes the tests (we tried), so the cast is for the real database, not for H2. Cast the null test only, not the comparison.
:::

:::yourturn March and April
A statement for March uses `from=2026-03-01T00:00:00Z&to=2026-04-01T00:00:00Z`; April uses `from=2026-04-01T00:00:00Z&to=2026-05-01T00:00:00Z`. A deposit is recorded at exactly `2026-04-01T00:00:00Z`. (a) Which statement shows it? (b) What would happen if both bounds were inclusive (`<=`)? (c) The test `historyQueryFiltersByRangeAndTreatsNullsAsOpenEnded` makes Nia's five deposits one day apart from 1 March (DEP-0 … DEP-4) and asks for [day 1, day 3). Which references come back, in what order?

---

(a) April only: `>= from` includes it in April, and `< to` excludes it from March. (b) It would appear on both statements, and a customer adding up March and April would count it twice. (c) `DEP-2`, `DEP-1`: day 1 is included, day 3 is excluded, and the order is newest first.
:::

## The server chooses the order, the size and the shape

The controller turns query parameters into a `PageRequest` and does not trust them:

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
      @RequestParam(defaultValue = "0") int page,                    // ?page= (0-based), optional
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
    // Sorting lives in the repository query; the client only chooses the window.
    PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
    return PageResponse.of(queryService.history(id, from, to, pageable), TransactionResponse::from);
  }
}
```

**`@RequestParam`** binds a query-string parameter to an argument; `defaultValue` makes it optional, and `required = false` lets it be `null`. **`@DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)`** tells Spring to parse `2026-12-12T17:44:05Z` into an `Instant`. The clamp keeps `page ≥ 0` and `1 ≤ size ≤ 100`, so one request can never ask the database for a million rows. And there is no sort parameter: the order is fixed in the JPQL.

:::worked What the controller does to odd requests
Alice has five rows. Predict `page` in the response for `?page=-3&size=0`, `?size=5000`, and `?to=2026-12-12T17:44:05Z&size=1`.

**Solution.** Apply the clamp, then the window.

| Query string | `PageRequest` built | `content` | `page` in the response |
|---|---|---|---|
| `page=-3&size=0` | `of(0, 1)` | #7 | `number` 0, `size` 1, `totalElements` 5, `totalPages` 5 |
| `size=5000` | `of(0, 100)` | all five | `number` 0, `size` 100, `totalElements` 5, `totalPages` 1 |
| `to=…:05Z&size=1` | `of(0, 1)`, `to` parsed to an `Instant` | #2 | `number` 0, `size` 1, `totalElements` 2, `totalPages` 2 |

These are the responses we got from the running backend. The second request sent no count query: a first page of 5 rows with room for 100 proves the total.
:::

:::keyidea The client chooses the window; the server chooses everything else
A clerk prints statements one page at a time. You may ask for page 2, and for 20 lines per page up to a limit. You may not ask for the lines in another order, and the page always has the same header. `page` and `size` come from the URL; "newest first", the 100-row cap and the `{content, page}` envelope are promises the server keeps.
:::

The service sits in `ledger-core` and is read-only:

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
    if (!accounts.existsById(accountId)) {                 // unknown account is a 404, not an empty page
      throw new AccountNotFoundException(accountId);
    }
    return transactions.findHistory(accountId, from, to, pageable);
  }
}
```

`@Transactional(readOnly = true)` is lesson 11's annotation with a hint: nothing here writes, so the persistence context need not keep snapshots for dirty checking. `existsById` is opening question 3's statement: it is how a brand-new account with no rows (an empty page) is told apart from an account that does not exist (a 404).

```diagram
{
  "figure": "14.3",
  "caption": "One history request is up to three statements: does the account exist, which rows are in the window, and how many match in total.",
  "look": "Look at message 6: the count over transactions is the only statement that exists purely to fill in the page numbers.",
  "type": "sequence",
  "width": 468,
  "legend": [
    {
      "role": "neutral",
      "label": "client"
    },
    {
      "role": "backend",
      "label": "Spring"
    },
    {
      "role": "infra",
      "label": "database"
    },
    {
      "line": "dashed",
      "label": "return"
    }
  ],
  "actors": [
    {
      "id": "cli",
      "label": "curl",
      "role": "neutral",
      "mono": true
    },
    {
      "id": "ctl",
      "label": "Controller",
      "sub": "clamps",
      "role": "backend"
    },
    {
      "id": "svc",
      "label": "QueryService",
      "sub": "readOnly",
      "role": "backend"
    },
    {
      "id": "db",
      "label": "H2",
      "role": "infra"
    }
  ],
  "messages": [
    {
      "from": "cli",
      "to": "ctl",
      "label": "?page=1&size=2",
      "mono": true,
      "step": 1
    },
    {
      "from": "ctl",
      "to": "svc",
      "label": "history(1, …, (1,2))",
      "mono": true,
      "step": 2
    },
    {
      "from": "svc",
      "to": "db",
      "label": "count accounts",
      "mono": true,
      "step": 3
    },
    {
      "from": "svc",
      "to": "db",
      "label": "offset 2 fetch 2",
      "mono": true,
      "step": 4
    },
    {
      "from": "db",
      "to": "svc",
      "label": "#4, #2",
      "style": "dashed",
      "step": 5
    },
    {
      "from": "svc",
      "to": "db",
      "label": "count transactions",
      "mono": true,
      "style": "accent",
      "step": 6
    },
    {
      "from": "ctl",
      "to": "cli",
      "label": "PageResponse JSON",
      "style": "dashed",
      "step": 7
    }
  ],
  "activations": [
    {
      "actor": "svc",
      "from": 1,
      "to": 5
    }
  ]
}
```

Last, the shape. A `Page` object would serialise to JSON on its own, but its fields are those of Spring Data's implementation class, and the Spring Data docs advise against exposing them.

:::docs https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html
"While one could simply return `Page` instances from handler methods to let Jackson render them as is, we strongly recommend against this as the underlying implementation class `PageImpl` is a domain type."
:::

So Ledger promises its own envelope: a list and exactly four numbers.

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

  public record PageMeta(int number, int size, long totalElements, int totalPages) {}

  public static <E, T> PageResponse<T> of(Page<E> page, Function<E, T> mapper) {   // E = entity, T = DTO
    return new PageResponse<>(page.getContent().stream().map(mapper).toList(),
        new PageMeta(page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages()));
  }
}
```

`PageResponse<T>` is a generic record; `of` takes any `Page<E>` and a mapping function, here `TransactionResponse::from`, a method reference that turns each entity into lesson 11's DTO. (`TransactionResponse` moves into `dev.ledger.transaction` for this, and its `from` becomes `public`.)

```diagram
{
  "figure": "14.4",
  "caption": "Returning `Page` hands the client whatever Spring Data's implementation class looks like; `PageResponse` hands it a shape Ledger chose and can keep.",
  "look": "Look at the right-hand box: four named numbers, which is all lesson 21's history view reads.",
  "type": "compare",
  "width": 468,
  "legend": [
    {
      "role": "backend",
      "label": "Spring"
    },
    {
      "role": "failure",
      "label": "not under Ledger's control"
    }
  ],
  "left": {
    "title": "return `Page<Transaction>`",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "p",
          "label": "PageImpl",
          "sub": "Spring Data's domain type",
          "x": 21,
          "y": 6,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true
        },
        {
          "id": "j",
          "label": "its fields as JSON",
          "sub": "may change between versions",
          "x": 21,
          "y": 100,
          "w": 178,
          "h": 44,
          "role": "failure"
        }
      ],
      "edges": [
        {
          "from": "p",
          "to": "j",
          "label": "Jackson"
        }
      ]
    }
  },
  "right": {
    "title": "return `PageResponse`",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "p",
          "label": "PageResponse.of(…)",
          "x": 21,
          "y": 6,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true
        },
        {
          "id": "j",
          "label": "content[] + page",
          "sub": "number, size, totalElements, totalPages",
          "x": 0,
          "y": 100,
          "w": 221,
          "h": 44,
          "role": "backend",
          "mono": true,
          "accent": true
        }
      ],
      "edges": [
        {
          "from": "p",
          "to": "j",
          "label": "Jackson"
        }
      ]
    }
  },
  "verdict": "Same data; only the right-hand shape is a contract."
}
```

:::tryit Page through Alice's history
Start the backend (`npx nx serve ledger-api`). Recreate Alice's history: deposit 25.00 into account 1, transfer 40.00 from 1 to 2, deposit 10.00, transfer 15.00 from 2 to 1, deposit 5.00 (the `curl` commands of lessons 11 and 12). Then:

```bash
curl -s 'localhost:8080/api/accounts/1/transactions?page=1&size=2'
curl -s 'localhost:8080/api/accounts/1/transactions?size=5000'
curl -s 'localhost:8080/api/accounts/99/transactions'
```

**Predict first.** Which two rows the first call returns and the four numbers under `page`; what `size` the second reports; the status of the third.

**Where to look.** The JSON. Ours: `{"content":[{"id":4,…,"type":"DEPOSIT","amount":"10.00","balanceAfter":"95.00",…},{"id":2,…,"type":"TRANSFER_OUT","amount":"40.00","balanceAfter":"85.00",…,"reference":"LDG-A941-1"}],"page":{"number":1,"size":2,"totalElements":5,"totalPages":3}}`; then `"size":100` with all five rows; then a 404 problem, `"title":"Account not found"`. The ids skip 3 and 5: those are Bob's halves of the two transfers.
:::

:::yourturn A row arrives between two pages
The client fetches `page=0&size=2` (#7, #6). Before it fetches `page=1`, Alice deposits 1.00 (row #8, newest). (a) What does `page=1&size=2` return now? (b) What has the user seen twice, and what has the user never seen? (c) Would sorting oldest first avoid it?

---

(a) The list is now #8, #7, #6, #4, #2, #1, so offset 2 returns #6 and #4. (b) #6 appears on both pages; nothing is skipped this time, but #8 is not shown until the user goes back to page 0. A deleted row would do the opposite and skip one. (c) For new rows, yes: appending at the end does not shift earlier offsets. But a statement wants newest first, and rows are append-only, so the usual cure is a cursor ("rows older than #6") instead of an offset. Ledger accepts the offset's simplicity for now.
:::

## An index for the path the query walks

Every history request asks the same question: "rows for this account, in `occurred_at` order". Without help the database answers it by reading every row of `transactions`. An **index** is a separate, sorted copy of some columns with pointers back to the rows. With an index on `(account_id, occurred_at)`, the database jumps to account 1's entries, already in time order, and walks them.

**`apps/ledger-api/ledger-core/src/main/resources/db/migration/V5__index_transactions.sql`**
```sql
-- V5: the history page always asks "rows for THIS account, newest first" — give the database a path for exactly that.
CREATE INDEX idx_transactions_account_occurred ON transactions (account_id, occurred_at);
```

```diagram
{
  "figure": "14.5",
  "caption": "Without an index the history query reads every row of every account; with the `(account_id, occurred_at)` index it reads only Alice's entries, already in time order.",
  "look": "Look at the left side's arrow: it touches Bob's rows too, and the cost grows with the whole bank, not with Alice's history.",
  "type": "compare",
  "width": 468,
  "legend": [
    {
      "role": "infra",
      "label": "stored data"
    },
    {
      "role": "failure",
      "label": "work wasted on other accounts"
    }
  ],
  "left": {
    "title": "no index: scan",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "q",
          "label": "account_id = 1",
          "x": 21,
          "y": 6,
          "w": 178,
          "h": 36,
          "role": "infra",
          "mono": true
        },
        {
          "id": "t",
          "label": "every row",
          "sub": "Alice's, Bob's, everyone's",
          "x": 21,
          "y": 96,
          "w": 178,
          "h": 44,
          "role": "failure"
        }
      ],
      "edges": [
        {
          "from": "q",
          "to": "t",
          "label": "read and filter"
        }
      ]
    }
  },
  "right": {
    "title": "V5 index: seek",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "q",
          "label": "account_id = 1",
          "x": 21,
          "y": 6,
          "w": 178,
          "h": 36,
          "role": "infra",
          "mono": true
        },
        {
          "id": "t",
          "label": "(1, :03) … (1, :07)",
          "sub": "Alice's entries, sorted",
          "x": 21,
          "y": 96,
          "w": 178,
          "h": 44,
          "role": "infra",
          "mono": true,
          "accent": true
        }
      ],
      "edges": [
        {
          "from": "q",
          "to": "t",
          "label": "jump, walk"
        }
      ]
    }
  },
  "verdict": "The index costs a little on every INSERT and saves a scan on every history page."
}
```

Checked with H2's `EXPLAIN`: the ranged query used the new index (`/* public.idx_transactions_account_occurred: account_id = CAST(1 AS BIGINT) AND occurred_at >= … */`). The unranged query chose `CONSTRAINT_INDEX_7`, an index H2 creates by itself for the `account_id` foreign key.

:::trap A foreign key is not an index
H2 indexes a foreign key's column automatically, so on H2 V5 seems to change little. PostgreSQL does not: "the declaration of a foreign key constraint does not automatically create an index on the referencing columns". On the real database, V5 is the only index the history query has.
:::

:::yourturn N+1, counted
Suppose `Transaction` held `@ManyToOne(fetch = FetchType.LAZY) Account account` instead of `accountId`, and `TransactionResponse` added `account.getOwnerName()`. (a) For one full page of 20 rows, how many statements would a history request send, counting the existence check and the count? (b) What happens instead in Ledger, given `open-in-view: false` from lesson 09?

---

(a) 1 existence check + 1 page query + 1 count + up to 20 lazy loads, one per row's account: up to 23. The "1 + N" lazy loads are the **N+1** problem. Here all rows belong to Alice, and Hibernate loads an entity only once per persistence context, so it would be 1 lazy load, but a page mixing many accounts pays one per distinct account. (b) The mapping happens in the controller, after the read-only transaction has closed, so the lazy load would throw `LazyInitializationException` instead of quietly running queries. Ledger avoids both by storing a plain `accountId` (lesson 11).
:::

## Your task

:::recipe
All paths are under `apps/ledger-api/`. The start tag added `TransactionRepositoryTest` (ledger-core, `@DataJpaTest`) and `TransactionControllerTest` (ledger-app, `@WebMvcTest`).

1. Create `ledger-core/src/main/resources/db/migration/V5__index_transactions.sql` (listing above).
2. `ledger-core/…/transaction/TransactionRepository.java`: add the paged overload and `findHistory` (full listing above).
3. Create `ledger-core/…/transaction/TransactionQueryService.java` (listing above).
4. Move `TransactionResponse` into the `transaction` package, because `TransactionController` needs `TransactionResponse::from`:
   ```bash
   mkdir -p ledger-app/src/main/java/dev/ledger/transaction   # git mv does not create the target folder
   git mv ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java ledger-app/src/main/java/dev/ledger/transaction/TransactionResponse.java
   ```
   In the moved file write `package dev.ledger.transaction;`, delete the imports of `dev.ledger.transaction.Transaction` and `…TransactionType` (same package now), and make the factory `public static TransactionResponse from(Transaction tx)`.
5. `ledger-app/…/account/AccountController.java`: add `import dev.ledger.transaction.TransactionResponse;`.
6. Create `ledger-app/…/transaction/PageResponse.java` and `ledger-app/…/transaction/TransactionController.java` (listings above).
7. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-14 -Dsurefire.failIfNoSpecifiedTests=false`. Then press **Check my work**, or run `npm run check -- 14 --repo practice` from the course root.
:::

Checked: against the answer key the lesson-14 group ran `6 test(s) in 2 class(es)` and the shape check printed `Checked: paging, filtering and indexing are in place.`

The repository test pages Nia's five deposits (page 0 is `DEP-4, DEP-3` of 5 elements and 3 pages; page 1 is `DEP-2, DEP-1`) and checks the range query with and without bounds. The controller test, a `@WebMvcTest` with a mocked service, captures the `Pageable` the controller passes down (Mockito's `ArgumentCaptor` records an argument for later assertions) and checks that `size=5000` arrives as at most 100, that ISO timestamps become `Instant`s, and that an unknown account is a 404. A source check confirms the `@Query`, the read-only service, `V5`, and that no endpoint returns a raw `Page`. This closes phase 2; phase 3's Angular client will read exactly this envelope and these string amounts.

:::answers
1. From a second statement. The page query fetches only the window (`offset 2 rows fetch first 2 rows only`); because the method returns `Page`, Spring Data also runs `select count(*)` over the same `where`. The last page returned one row, fewer than the size, so 4 + 1 = 5 was already known and the count was skipped.
2. The controller: it clamps `page` to at least 0 and `size` to 1–100 before building the `PageRequest`. The client also does not choose the order, which is fixed in the JPQL, or the response shape, which is Ledger's own `PageResponse`.
3. To tell "no such account" from "no transactions yet". `TransactionQueryService` checks `existsById` first and throws `AccountNotFoundException` (404) for account 99; a new account with no rows gets an empty page instead.

*Let the client choose where to look, never what it is looking at.*
:::

## Takeaways

1. A `Pageable` parameter makes Spring Data add `offset/fetch first` to the query; a `Page` return type adds a `count(*)` query unless the rows already prove the total, and a `Slice` never counts.
2. When a derived name cannot say it, write JPQL with `@Query`: optional bounds as `cast(:x as timestamp) is null or …`, half-open ranges, and a unique tie-breaker in the `order by`.
3. The server fixes the order, caps the size and returns its own `PageResponse`, never Spring's `Page`; an index on `(account_id, occurred_at)` keeps the query a seek rather than a scan.

## Suggested reading

- [Spring Data — Paging, iterating large results, sorting and limiting](https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html): `Page` versus `Slice`, and the count query quoted above.
- [Spring Data JPA — Using @Query](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html#jpa.query-methods.at-query): JPQL with named parameters and paging.
- [Spring Data — Core concepts](https://docs.spring.io/spring-data/commons/reference/repositories/core-concepts.html): `PageRequest.of(1, 20)` and the 0-based page number.
- [Spring Data — Web support](https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html): why not to render `PageImpl` directly.
- [PostgreSQL — Constraints, foreign keys](https://www.postgresql.org/docs/current/ddl-constraints.html): the note on indexing referencing columns.
