---
id: "17"
slug: "17-transaction-history-paging"
title: "Transaction history with paging and queries"
phase: 2
minutes: 90
format: 3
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
prereqs: ["13", "16"]
figures: 7
deferred: []
---

After lesson 16, Ledger moves money correctly even when forty transfers collide, and every deposit and every transfer leaves a row in the `transactions` table. Nothing can read those rows back over HTTP yet. This lesson adds the statement page: `GET /api/accounts/{id}/transactions` returns an account's history, newest first, one page at a time, with the numbers a screen needs to say "page 2 of 3". The Angular screens of phase 3 will read exactly this reply. On the way you will meet the two ideas that every list in every real application rests on: you never load the whole list, and the server, not the caller, decides how it is sorted.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "repository",
  "builtThrough": "17",
  "figure": "17.1",
  "caption": "This lesson is mostly about the repository, the archivist: what it asks the database for when someone wants an account's history.",
  "look": "Look at the controller and service above the crimson box: both gain a small piece too, but the decision that matters, how many rows to fetch and in what order, is made at the repository and carried out by the database."
}
```

Figure 17.1 is the click path again. The request comes in through a new controller, passes a new, read-only service, and reaches the repository, which lesson 11 introduced and which this lesson teaches to fetch one slice of a list. Lesson 11 parked "queries a method name cannot express and reading a long history page by page", lesson 13 parked its history method `findByAccountIdOrderByOccurredAtDesc` for the same reason, and lesson 16 parked the hand-written query inside `findByIdForUpdate`. All three arrive here.

The example throughout is Alice's history at the end of phase 2. She deposited 25.00 (lesson 14) and sent Bob 40.00 (lesson 15); then she deposited 10.00, Bob sent her 15.00, and she deposited 5.00. Five rows, ending at a balance of 115.00:

| Row id | Type | Amount | Balance after |
|---|---|---|---|
| #7 | deposit | 5.00 | 115.00 |
| #6 | transfer in, from Bob | 15.00 | 110.00 |
| #4 | deposit | 10.00 | 95.00 |
| #2 | transfer out, to Bob | 40.00 | 85.00 |
| #1 | deposit | 25.00 | 125.00 |

The ids skip 3 and 5 because those are Bob's halves of the two transfers: every transfer writes one row for each side.

## Why you never load the whole history

Lesson 13 gave the repository a method that returns an account's history: `List<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId)`. Its name is a derived query, lesson 11's grammar: "find by account id, order by occurred-at, descending", newest first. It returns every row the account has.

For Alice's five rows that is fine. Now think about what an account's history does over time: it only grows. A customer who pays for coffee every day has more than three thousand rows after ten years, and nobody reads three thousand rows on one screen. Returning all of them anyway costs three times over: the database reads them all, the server turns every one into an object and then into JSON, and the browser receives a reply hundreds of kilobytes long to show the first twenty lines. Worse, the cost grows forever with no change to the code, so the screen that was instant on launch day is slow two years later, and nobody touched it.

Picture the archivist in the back room. Asked for Alice's history, it does not carry the whole book to the window. It brings **one page** of it, with "page 2 of 3" written at the bottom, and the customer asks for another page if they want one. That is **paging**: the reader asks for one window of a sorted list, and the reply holds the rows in that window plus enough numbers to say where the window sits in the whole.

Two things travel, and it is worth separating them now because the rest of the lesson is built on them:

- **The page request** says which window: a page number and a page size. "Page 1, size 2" means "skip the first two rows, give me the next two". Spring Data counts pages from 0, so page 1 is the second page.
- **The page reply** carries the rows in that window plus four numbers: which page this is, the page size, how many rows match in total, and how many pages that makes.

```diagram
{
  "figure": "17.2",
  "type": "boxes",
  "width": 520,
  "caption": "A page request carries only which window it wants; the page reply carries the rows in that window and the four numbers that place it in the whole list.",
  "look": "Look at what the request does not carry: no sort order and no filter on other accounts. The caller chooses where to look, never how the list is built.",
  "legend": [
    { "role": "frontend", "label": "the caller" },
    { "role": "backend", "label": "Ledger's server" },
    { "role": "infra", "label": "the database" }
  ],
  "nodes": [
    { "id": "c", "label": "the caller", "sub": "screen or curl", "role": "frontend", "x": 0, "y": 50, "w": 110, "h": 48 },
    { "id": "s", "label": "Ledger's server", "sub": "controller, service, repository", "role": "backend", "x": 190, "y": 50, "w": 170, "h": 48 },
    { "id": "d", "label": "transactions", "sub": "Alice: 5 rows", "role": "infra", "x": 420, "y": 50, "w": 100, "h": 48, "mono": true }
  ],
  "edges": [
    { "from": "c", "to": "s", "label": "page 1, size 2", "via": [ { "x": 55, "y": 10 }, { "x": 275, "y": 10 } ] },
    { "from": "s", "to": "c", "label": "rows #4, #2 · page 1 · size 2 · 5 rows · 3 pages", "style": "accent", "via": [ { "x": 275, "y": 150 }, { "x": 55, "y": 150 } ] },
    { "from": "s", "to": "d", "label": "2 rows", "dir": "both", "style": "muted" }
  ]
}
```

### How Spring Data fetches one page

The repository learns paging from one extra parameter. Here is the paged version of lesson 13's method, next to the original:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java (excerpt)
  List<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId);

  /** Same derived query, paged: Spring Data adds LIMIT/OFFSET and a COUNT query for the Page metadata. */
  Page<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId, Pageable pageable);
```

Two new types carry the two halves of the conversation. **`Pageable`** is the page request: a page number and a size, usually built with `PageRequest.of(1, 2)` (page 1, size 2).

**`Page`** is the page reply: it holds the rows of the window and has one getter for each of the four numbers. Its exact method names are lookup; you will see them used once, in the reply shape at the end of the lesson.

Spring Data reads the name exactly as before and then sees the `Pageable`. It adds the window to the SQL, so the database itself skips and stops: Hibernate's log shows `offset ? rows fetch first ? rows only` at the end of the query, which is standard SQL for "skip this many, return at most that many". And because the method returns a `Page`, which promises a total, Spring Data sends a second statement, `select count(*)` over the same rows, to learn how many match in all.

:::docs https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html
"A `Page` knows about the total number of elements and pages available. It does so by the infrastructure triggering a count query to calculate the overall number. As this might be expensive (depending on the store used), you can instead return a `Slice`."
:::

A `Slice`, the alternative the quote mentions, carries the rows and only one extra fact, whether there is a next slice, so it never counts. It suits an endless-scrolling list that never shows "page 2 of 3". Ledger's statement page shows the total, so it uses `Page`.

Spring Data skips the count when the rows already prove the total. If a page comes back with fewer rows than the size, it must be the last page, so the total is the rows skipped plus the rows returned.

```diagram
{
  "figure": "17.3",
  "type": "boxes",
  "width": 468,
  "caption": "Alice's five rows, newest first, cut into pages of two: page 1 is the third and fourth rows of the sorted list.",
  "look": "Look at the notes on the right: pages 0 and 1 come back full, which proves nothing about the total, so each needs a count; the short last page already implies 5.",
  "legend": [
    { "role": "infra", "label": "a transactions row" }
  ],
  "nodes": [
    { "id": "r7", "label": "#7 DEPOSIT 5.00", "sub": "balance after 115.00", "x": 36, "y": 24, "w": 222, "h": 40, "role": "infra", "mono": true },
    { "id": "r6", "label": "#6 TRANSFER_IN 15.00", "sub": "110.00", "x": 36, "y": 70, "w": 222, "h": 40, "role": "infra", "mono": true },
    { "id": "r4", "label": "#4 DEPOSIT 10.00", "sub": "95.00", "x": 36, "y": 144, "w": 222, "h": 40, "role": "infra", "mono": true },
    { "id": "r2", "label": "#2 TRANSFER_OUT 40.00", "sub": "85.00", "x": 36, "y": 190, "w": 222, "h": 40, "role": "infra", "mono": true },
    { "id": "r1", "label": "#1 DEPOSIT 25.00", "sub": "125.00", "x": 36, "y": 264, "w": 222, "h": 40, "role": "infra", "mono": true }
  ],
  "groups": [
    { "label": "page 0", "nodes": ["r7", "r6"] },
    { "label": "page 1", "nodes": ["r4", "r2"] },
    { "label": "page 2", "nodes": ["r1"] }
  ],
  "notes": [
    { "x": 285, "y": 60, "text": "fetch first 2 · then count(*)", "w": 169 },
    { "x": 285, "y": 180, "text": "offset 2, fetch first 2 · then count(*)", "w": 169 },
    { "x": 285, "y": 280, "text": "offset 4 · 1 row: no count", "w": 169 }
  ]
}
```

:::keyidea A page is a window plus a count
The rows come from one query that skips and stops inside the database; "of 3" comes from a second query that counts everything the same filter matches. The caller only ever names the window. Spring Data skips the count when the rows it got already prove the total: a page that comes back non-empty and shorter than the size is the last one.
:::

:::yourturn Forty-seven rows
Bob has 47 ledger rows and the screen asks for pages of 20. (a) What is the total number of pages, and how many rows are on each? (b) Which of pages 0, 1 and 2 need a count query? (c) What does page 3 return?
---
(a) 47 ÷ 20 rounded up is 3 pages, holding 20, 20 and 7 rows.

(b) Pages 0 and 1 come back full, which does not prove the total, so both count. Page 2 comes back with 7 rows, fewer than 20, so the total must be 40 + 7 = 47 without counting.

(c) An empty list of rows. With no rows, Spring Data cannot infer anything and runs the count, so the reply still says 47 rows and 3 pages, with page number 3.
:::

## Where the sorting happens, and when a name runs out

A statement page needs one more thing: a date range. "Alice's rows from 1 March", or "before 1 April", or both, or neither. Try to say that with a derived name and you get `findByAccountIdAndOccurredAtGreaterThanEqualAndOccurredAtLessThanOrderByOccurredAtDescIdDesc`, which is hard to read and still cannot treat a missing date as "no limit on this side". This is the point where you stop deriving the query from a name and write it out.

### A query written by hand: JPQL

A method annotated **`@Query`** carries its query as text instead of having Spring Data derive it from the name. The text is written in **JPQL**, the query language of Jakarta Persistence.

JPQL looks like SQL with one difference that matters: it talks about entities and their fields, not tables and columns. `select t from Transaction t where t.accountId = :accountId` means "the ledger-row objects whose account-id field equals this argument"; Hibernate turns it into SQL against the `transactions` table, using the same mapping lesson 11 set up.

A word with a colon in front, such as `:accountId`, is a named slot. The `@Param` annotation on a method parameter says which argument fills which slot.

That is also how to read the line lesson 16 asked you to take on trust. The query on `findByIdForUpdate` says "the account whose id field is the argument", and its `@Param` fills the one slot. It had to be written out only because the natural derived name was already taken by the standard method that takes no lock.

Here is the whole repository after this lesson:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java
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

You will not memorise JPQL's grammar; you will ask for it or look it up. What you need to own is how to read this query, and it reads in three parts.

**Each date bound is a switch.** When the caller gives no start date, the parameter is `null`, the null test is true, the whole bracket is true, and the bound disappears. When the start date has a value, the null test is false and the comparison does the filtering. The cast inside the null test is there for the real database; the trap below says why.

**The range is half-open.** `>= from` includes the start, `< to` excludes the end. So March (`from` 1 March, `to` 1 April) and April (`from` 1 April, `to` 1 May) share the instant 1 April 00:00 without ever both containing it: a deposit at that instant is on April's statement only. Adjacent statements never count a row twice and never miss one.

**The order is in the query.** `order by t.occurredAt desc, t.id desc` sorts newest first and, for two rows with the same timestamp, by id. That second key is a tie-breaker: without it, two rows with identical times could swap places between two requests and one could appear on two pages. A `@Query` method still takes a `Pageable`, and Spring Data still adds the window and derives the count query from the JPQL.

Checked in Hibernate's log, the JPQL became: `… where t1_0.account_id=? and (cast(? as timestamp(6)) is null or t1_0.occurred_at>=?) and (cast(? as timestamp(6)) is null or t1_0.occurred_at<?) order by t1_0.occurred_at desc,t1_0.id desc fetch first ? rows only`.

```diagram
{
  "figure": "17.4",
  "type": "timeline",
  "width": 468,
  "caption": "One boundary instant splits Alice's rows into two half-open ranges that share no row and miss no row.",
  "look": "Look at the marker at 17:44:05: row #4, written 0.6 s after it, falls in the from-range only, and nothing falls in both.",
  "legend": [
    { "role": "infra", "label": "a ledger row" },
    { "role": "backend", "label": "rows the query keeps" }
  ],
  "rows": [
    { "label": "Alice's rows", "segments": [
      { "from": 3.3, "to": 3.7, "label": "#1", "role": "infra" },
      { "from": 4.5, "to": 4.9, "label": "#2", "role": "infra" },
      { "from": 5.6, "to": 6.0, "label": "#4", "role": "infra" },
      { "from": 6.8, "to": 7.2, "label": "#6", "role": "infra" },
      { "from": 7.9, "to": 8.3, "label": "#7", "role": "infra" } ] },
    { "label": "from=…:05Z", "segments": [
      { "from": 5, "to": 8.5, "label": "#7, #6, #4", "role": "backend", "accent": true } ] },
    { "label": "to=…:05Z", "segments": [
      { "from": 3, "to": 5, "label": "#2, #1", "role": "backend" } ] }
  ],
  "ticks": [ { "t": 3, "label": ":03" }, { "t": 4, "label": ":04" }, { "t": 5, "label": ":05" }, { "t": 6, "label": ":06" }, { "t": 7, "label": ":07" }, { "t": 8, "label": ":08" } ],
  "markers": [ { "t": 5, "label": "17:44:05Z" } ],
  "axis": "seconds past 17:44 UTC"
}
```

:::trap `:from is null` is not portable SQL
A `null` parameter carries no type. PostgreSQL, the database H2 imitates in Ledger's settings, cannot plan `? is null` for a parameter whose type it does not know and fails with "could not determine data type of parameter"; `cast(:from as timestamp)` gives it one. On H2 2.4 the form without the cast also passes the tests (we tried), so the cast is for the real database, not for H2. Cast the null test only, not the comparison, whose type comes from the field. An assistant writing this query from scratch will often leave the cast out; the tests will not catch it here.
:::

:::yourturn March and April
A statement for March asks with `from=2026-03-01T00:00:00Z&to=2026-04-01T00:00:00Z`; April asks with `from=2026-04-01T00:00:00Z&to=2026-05-01T00:00:00Z`. A deposit is recorded at exactly `2026-04-01T00:00:00Z`. (a) Which statement shows it? (b) What would happen if both bounds were inclusive (`<=` at the end)? (c) The course's repository test gives a customer, Nia, five deposits one day apart from 1 March, with references DEP-0 to DEP-4, and asks `findHistory` for the range [day 1, day 3). Which references come back, in what order?
---
(a) April only: `>= from` puts it in April, and `< to` keeps it out of March.

(b) It would appear on both statements, and a customer adding up March and April would count it twice.

(c) `DEP-2`, then `DEP-1`: day 1 is included, day 3 is excluded, and the order is newest first.
:::

### The database sorts, and an index lets it

"The server decides the order" means more precisely: the order is written in the query, and the **database** carries it out. That is where sorting should happen. The database can stop after the first twenty rows of a sorted list only if it can produce them in order without looking at everything, and Java would have to receive every row to sort them itself.

What lets the database do that cheaply is an index. Without one, the question "rows for account 1, newest first" means reading every row of the `transactions` table, Alice's, Bob's and everyone's, keeping account 1's and sorting them. An **index** is a separate, sorted copy of a few columns with a pointer back to each row, like the index at the back of a book. With an index on `(account_id, occurred_at)`, the database jumps to account 1's entries, which are already in time order, and walks them, stopping when the page is full. In the branch picture, it is the archivist's card index: one drawer per customer, cards in date order.

Adding an index changes the database's layout, so it is a migration, lesson 12's numbered alteration order:

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V5__index_transactions.sql
-- V5: the history page always asks "rows for THIS account, newest first" — give the database a path for exactly that.
CREATE INDEX idx_transactions_account_occurred ON transactions (account_id, occurred_at);
```

```diagram
{
  "figure": "17.5",
  "type": "compare",
  "width": 468,
  "caption": "Without an index the history query reads every row of every account; with the `(account_id, occurred_at)` index it reads only Alice's entries, already in time order.",
  "look": "Look at the left side's arrow: it touches Bob's rows too, so its cost grows with the whole bank, not with Alice's history.",
  "legend": [
    { "role": "infra", "label": "stored data" },
    { "role": "failure", "label": "work wasted on other accounts" }
  ],
  "left": { "title": "no index: read everything", "spec": { "type": "boxes", "nodes": [
    { "id": "q", "label": "account_id = 1", "x": 21, "y": 6, "w": 178, "h": 36, "role": "infra", "mono": true },
    { "id": "t", "label": "every row", "sub": "Alice's, Bob's, everyone's", "x": 21, "y": 96, "w": 178, "h": 44, "role": "failure" } ],
    "edges": [ { "from": "q", "to": "t", "label": "read and filter" } ] } },
  "right": { "title": "V5 index: jump and walk", "spec": { "type": "boxes", "nodes": [
    { "id": "q", "label": "account_id = 1", "x": 21, "y": 6, "w": 178, "h": 36, "role": "infra", "mono": true },
    { "id": "t", "label": "(1, :03) … (1, :07)", "sub": "Alice's entries, sorted", "x": 21, "y": 96, "w": 178, "h": 44, "role": "infra", "mono": true, "accent": true } ],
    "edges": [ { "from": "q", "to": "t", "label": "jump, walk" } ] } },
  "verdict": "The index costs a little on every insert and saves a full read on every history page."
}
```

Checked with H2's `EXPLAIN`, which prints the plan the database chose: the query with a date range used the new index (`idx_transactions_account_occurred`). The query with no range chose an index H2 had already made by itself for the account-id column, because that column points at the accounts table: it is a **foreign key**, a column whose value must name an existing row of another table, declared with `REFERENCES` in lesson 13's migration V3.

:::trap A foreign key is not an index
H2 indexes a foreign-key column by itself, so on H2 `V5` seems to change little. PostgreSQL does not: "the declaration of a foreign key constraint does not automatically create an index on the referencing columns". On a real database, `V5` is the only index the history query has. "It was fast in development" is not evidence about production when the two databases make different choices.
:::

:::keyidea The caller chooses the window; the server chooses everything else
A page request names a page and a size, nothing more. The order lives in the query and is carried out by the database, with an index to make it cheap; the filter on the account comes from the URL's path and is checked by the server. Nothing the caller sends can make the server sort differently, return another account's rows, or fetch a million rows at once.
:::

## The endpoint: what the server promises the caller

The repository can now fetch one sorted page. Three thin pieces above it turn that into an HTTP endpoint, one per layer of Figure 17.1: a controller that reads the request, a service that checks the account exists, and a reply shape of Ledger's own.

### The controller clamps the request

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/TransactionController.java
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
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(defaultValue = "20") int size,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
    // Sorting lives in the repository query; the client only chooses the window.
    PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
    return PageResponse.of(queryService.history(id, from, to, pageable), TransactionResponse::from);
  }
}
```

Most of this is lesson 05's controller shape. The new part is the query string, the `?page=1&size=2` after the path. **`@RequestParam`** binds one query-string value to a method argument; its attributes say whether the value is optional and what it defaults to (page 0, size 20, and no dates).

The annotation on the two dates tells Spring to read text such as `2026-12-12T17:44:05Z` as a point in time; its exact spelling is lookup.

The one line that carries this section's idea builds the page request. `Math.max(page, 0)` turns a negative page into 0. `Math.min(Math.max(size, 1), MAX_PAGE_SIZE)` keeps the size between 1 and 100. So a caller who asks for `size=5000` gets 100 rows at most, and no request can make the database return a million rows. That clamp is how the server keeps the promise in the Key concept above.

:::worked What the controller does to odd requests
Alice has five rows. Predict the four page numbers in the reply for `?page=-3&size=0`, for `?size=5000`, and for `?to=2026-12-12T17:44:05Z&size=1`.

**Solution.** Apply the clamp, then the window.

| Query string | Page request built | Rows returned | `page` in the reply |
|---|---|---|---|
| `page=-3&size=0` | page 0, size 1 | #7 | `number` 0, `size` 1, `totalElements` 5, `totalPages` 5 |
| `size=5000` | page 0, size 100 | all five | `number` 0, `size` 100, `totalElements` 5, `totalPages` 1 |
| `to=…:05Z&size=1` | page 0, size 1, `to` read as an `Instant` | #2 | `number` 0, `size` 1, `totalElements` 2, `totalPages` 2 |

These are the replies we got from the running server. Nothing failed: the server rewrote the odd requests into ones it was willing to serve. The second request sent no count query, because a first page of 5 rows with room for 100 proves the total.
:::

### The service tells "nobody" from "nothing yet"

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionQueryService.java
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
    if (!accounts.existsById(accountId)) {
      throw new AccountNotFoundException(accountId);
    }
    return transactions.findHistory(accountId, from, to, pageable);
  }
}
```

Two things are new. **`@Transactional(readOnly = true)`** is lesson 13's annotation with a hint that nothing here writes: Hibernate need not keep a snapshot of each row it loads for lesson 13's dirty checking, because no update will follow.

The other is the existence check, which answers a question the history query cannot. A brand-new account with no rows and an account that does not exist both give an empty page; the first is a correct answer, "nothing yet", while the second is a mistake by the caller, "nobody by that id". So the service asks first and throws the account-not-found exception that lesson 07 maps to a 404. This is why every history request we logged began with `select count(*) from accounts a1_0 where a1_0.id=?`, even though for Alice the answer is always 1.

```diagram
{
  "figure": "17.6",
  "type": "sequence",
  "width": 468,
  "caption": "One history request is up to three statements: does the account exist, which rows are in the window, and how many match in total.",
  "look": "Look at message 6: the count over transactions is the only statement that exists purely to fill in the page numbers.",
  "legend": [
    { "role": "neutral", "label": "client" },
    { "role": "backend", "label": "Spring" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "cli", "label": "curl", "role": "neutral", "mono": true },
    { "id": "ctl", "label": "Controller", "sub": "clamps", "role": "backend" },
    { "id": "svc", "label": "QueryService", "sub": "readOnly", "role": "backend" },
    { "id": "db", "label": "H2", "role": "infra" }
  ],
  "messages": [
    { "from": "cli", "to": "ctl", "label": "?page=1&size=2", "mono": true, "step": 1 },
    { "from": "ctl", "to": "svc", "label": "history(1, …, (1,2))", "mono": true, "step": 2 },
    { "from": "svc", "to": "db", "label": "count accounts", "mono": true, "step": 3 },
    { "from": "svc", "to": "db", "label": "offset 2 fetch 2", "mono": true, "step": 4 },
    { "from": "db", "to": "svc", "label": "#4, #2", "style": "dashed", "step": 5 },
    { "from": "svc", "to": "db", "label": "count transactions", "mono": true, "style": "accent", "step": 6 },
    { "from": "ctl", "to": "cli", "label": "PageResponse JSON", "style": "dashed", "step": 7 }
  ],
  "activations": [ { "actor": "svc", "from": 1, "to": 5 } ]
}
```

### The reply is Ledger's own shape

The last piece is the reply's shape. Spring could turn the `Page` object into JSON by itself, but its fields would be those of Spring Data's internal class, and they can change when Spring Data changes. The Spring Data documentation advises against it in strong words:

:::docs https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html
"While one could simply return `Page` instances from handler methods to let Jackson render them as is, we strongly recommend against this as the underlying implementation class `PageImpl` is a domain type."
:::

A reply shape is a promise to every caller: the Angular screens will be written against it. So Ledger promises its own small envelope, the rows plus exactly the four numbers:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/PageResponse.java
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

  public static <E, T> PageResponse<T> of(Page<E> page, Function<E, T> mapper) {
    return new PageResponse<>(page.getContent().stream().map(mapper).toList(),
        new PageMeta(page.getNumber(), page.getSize(), page.getTotalElements(), page.getTotalPages()));
  }
}
```

Read it as "a list of rows, and a small record of four numbers". Its one method copies the four numbers out of Spring Data's `Page` and converts each row with the function it is given. The controller passes `TransactionResponse::from`, lesson 14's conversion from a ledger row to the JSON a caller sees, with amounts as strings. The angle-bracket type letters only say "rows of one type in, rows of another type out"; you will read such notation more often than write it.

There is one consequence for the code you already have. Lesson 14 put that response record in the account package, beside the deposit endpoint, and its conversion method is visible only inside that package. The new controller lives in the transaction package, so the record moves there and the method becomes public. Your task does this move with `git mv`, which renames the file and tells git it is the same file.

```diagram
{
  "figure": "17.7",
  "type": "compare",
  "width": 468,
  "caption": "Returning `Page` hands the caller whatever Spring Data's internal class looks like; `PageResponse` hands it a shape Ledger chose and can keep.",
  "look": "Look at the right-hand box: a list and four named numbers, which is all the Angular history screen will read.",
  "legend": [
    { "role": "backend", "label": "Spring and Ledger" },
    { "role": "failure", "label": "not under Ledger's control" }
  ],
  "left": { "title": "return `Page<Transaction>`", "spec": { "type": "boxes", "nodes": [
    { "id": "p", "label": "PageImpl", "sub": "Spring Data's own class", "x": 21, "y": 6, "w": 178, "h": 44, "role": "backend", "mono": true },
    { "id": "j", "label": "its fields as JSON", "sub": "may change between versions", "x": 21, "y": 100, "w": 178, "h": 44, "role": "failure" } ],
    "edges": [ { "from": "p", "to": "j", "label": "Jackson" } ] } },
  "right": { "title": "return `PageResponse`", "spec": { "type": "boxes", "nodes": [
    { "id": "p", "label": "PageResponse.of(…)", "x": 21, "y": 6, "w": 178, "h": 44, "role": "backend", "mono": true },
    { "id": "j", "label": "content[] + page", "sub": "number, size, totalElements, totalPages", "x": 0, "y": 100, "w": 221, "h": 44, "role": "backend", "mono": true, "accent": true } ],
    "edges": [ { "from": "p", "to": "j", "label": "Jackson" } ] } },
  "verdict": "Same data; only the right-hand shape is a contract."
}
```

:::tryit Page through Alice's history
Do this after the task passes. Start the server from `apps/ledger-api` with `./mvnw -pl ledger-app -am spring-boot:run` and wait for the line saying Tomcat started on port 8080. In a second terminal, rebuild Alice's history: a deposit, a transfer to Bob, a deposit, a transfer back, a deposit.

```bash
curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"25.00"}'
curl -s -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}'
curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"10.00"}'
curl -s -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":2,"toAccountId":1,"amount":"15.00"}'
curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"5.00"}'
```

Then ask for history three ways:

```bash
curl -s 'localhost:8080/api/accounts/1/transactions?page=1&size=2'
curl -s 'localhost:8080/api/accounts/1/transactions?size=5000'
curl -s 'localhost:8080/api/accounts/99/transactions'
```

**Predict first.** Which two rows the first call returns and the four numbers under `page`; what `size` the second reports; the status and title of the third.

**Where to look.** The JSON. Ours, for the first call: `{"content":[{"id":4,…,"type":"DEPOSIT","amount":"10.00","balanceAfter":"95.00",…},{"id":2,…,"type":"TRANSFER_OUT","amount":"40.00","balanceAfter":"85.00",…}],"page":{"number":1,"size":2,"totalElements":5,"totalPages":3}}`. The second says `"size":100` and holds all five rows. The third is a 404 problem with `"title":"Account not found"`. Your times and references will differ. Stop the server with Ctrl+C when you are done.
:::

:::yourturn A row arrives between two pages
The screen fetches page 0 with size 2 (rows #7 and #6). Before it fetches page 1, Alice deposits 1.00, which becomes row #8, the newest. (a) What does page 1 with size 2 return now? (b) What has Alice seen twice, and what has she not seen? (c) Would sorting oldest first avoid it?
---
(a) The sorted list is now #8, #7, #6, #4, #2, #1. Page 1 skips two rows and returns #6 and #4.

(b) Row #6 appears on both pages. Nothing is skipped this time, but #8 is not shown until she goes back to page 0. A deleted row would do the opposite and make one row vanish between pages.

(c) For new rows, yes: adding at the end does not shift earlier offsets. But a statement wants newest first. The usual cure is a cursor ("rows older than #6") instead of a page number, which needs no offset at all. Ledger accepts the simplicity of page numbers for now; ledger rows are never deleted, so only the "seen twice" case can happen.
:::

:::trap One page of rows is not one query
Suppose the ledger row held the whole `Account` object instead of a plain `accountId`, loaded only when first touched (Hibernate calls this a lazy association), and the reply added the owner's name. Converting a page of 20 rows would then send up to 20 extra queries, one per row's account: the page query plus N more, which is why this is called the **N+1** problem. Nothing in the code looks like a loop over the database; the queries hide inside an innocent getter. Ledger avoids it by storing `accountId`, the plain number lesson 13 chose. When you review code an assistant wrote that returns a list, turn on the SQL log (`show-sql`, which lesson 11 used) and count the statements for one page.
:::

:::tryit With your assistant: add a filter to the history
**Predict first.** Ask your assistant to add an optional `type` filter to the history endpoint (only deposits, say). Before reading its answer, write down the three places you expect it to touch, and one thing it must not do.

**Where to look.** A good answer adds a request parameter in `TransactionController`, passes it through `TransactionQueryService`, and adds one more switch to `findHistory`'s JPQL in the same shape as the date bounds (`:type is null or t.type = :type`). It must not load the whole history into Java and filter there (that throws away the page and the database's sorting), must not accept a sort order from the caller, and must leave the page-size clamp in place. Revert the change afterwards with `git checkout -- .` (after committing your task), unless you want to keep it: the checks do not mind either way.
:::

## Your task

:::recipe Add the paged history endpoint
Work in `practice/` with the IDE tab's terminal.

1. Start the lesson: press **Start lesson** in the Build tab's Task tab. It adds two tests that you read but never edit: `TransactionRepositoryTest` (in `ledger-core`, it pages Nia's five deposits and checks the date range against the real database) and `TransactionControllerTest` (in `ledger-app`, it checks how the controller turns query strings into a page request, the size cap, the reply's shape and the 404). Until step 7, the build does not compile, because the tests name classes that do not exist yet.

2. Move into the server folder, where every command below runs:

   ```bash
   cd apps/ledger-api
   ```

3. Create `ledger-core/src/main/resources/db/migration/V5__index_transactions.sql` with the two lines of the `V5` listing above. This adds the index the history query walks.

4. Replace `ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java` with the full listing above. This adds the paged derived query and `findHistory`.

5. Create `ledger-core/src/main/java/dev/ledger/transaction/TransactionQueryService.java` with the listing above. This is the read-only service that turns an unknown account into a 404.

6. Move `TransactionResponse` into the `transaction` package so the new controller can use it:

   ```bash
   mkdir -p ledger-app/src/main/java/dev/ledger/transaction
   git mv ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java ledger-app/src/main/java/dev/ledger/transaction/TransactionResponse.java
   ```

   The first line creates the target folder (`git mv` does not); the second moves the file. Then, in the moved file: change the first line to `package dev.ledger.transaction;`, delete the two imports `dev.ledger.transaction.Transaction` and `dev.ledger.transaction.TransactionType` (they are in the same package now), and make the factory `public static TransactionResponse from(Transaction tx)`.

7. In `ledger-app/src/main/java/dev/ledger/account/AccountController.java`, add `import dev.ledger.transaction.TransactionResponse;` next to the existing `import dev.ledger.transaction.Transaction;`. The deposit endpoint still uses the record from its new home.

8. Create `ledger-app/src/main/java/dev/ledger/transaction/PageResponse.java` and `ledger-app/src/main/java/dev/ledger/transaction/TransactionController.java` with the listings above. These are the reply's shape and the endpoint.

9. Run the lesson's tests (`-Dgroups=lesson-17` picks only this lesson's tests):

   ```bash
   ./mvnw -q test -Dgroups=lesson-17 -Dsurefire.failIfNoSpecifiedTests=false
   ```

   Expect the tests' own log and no `[ERROR]` line at the end: six tests in two classes pass. If the compiler says `from(...)` is not public or `TransactionResponse` cannot be found, step 6 or 7 is incomplete.

10. Press **Check my work** at the top of the lesson. The checks run the six tests and confirm the paged method, the JPQL query, the read-only service, `V5`, the size cap and that no endpoint returns a raw `Page`. (From a terminal in the course folder: `npm run check -- 17`.)
:::

## Takeaways

1. A history only grows, so it is served one page at a time: the page request names a page number (from 0) and a size, and the page reply carries the rows plus four numbers, which cost a second, counting query unless a short last page already proves the total.
2. When a method name can no longer say what you want, write the query in JPQL with `@Query`, in terms of entities and fields; optional bounds become `is null or …` switches, ranges are half-open, and the order, with a tie-breaker, is written in the query and carried out by the database, which an index on the columns it filters and sorts by makes cheap.
3. The caller chooses only the window; the server clamps the size, fixes the order, tells "no such account" (404) from "no rows yet" (an empty page), and replies in a small shape of its own, never Spring Data's `Page`.

## Suggested reading

- [Spring Data — Paging, iterating large results, sorting and limiting](https://docs.spring.io/spring-data/jpa/reference/repositories/query-methods-details.html): `Page` versus `Slice`, and the count query quoted above; read the paging part.
- [Spring Data JPA — Using @Query](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html#jpa.query-methods.at-query): JPQL with named parameters and paging; the place to look up query syntax.
- [Spring Data — Core concepts](https://docs.spring.io/spring-data/commons/reference/repositories/core-concepts.html): `PageRequest.of(1, 20)` and the 0-based page number.
- [Spring Data — Web support](https://docs.spring.io/spring-data/commons/reference/repositories/core-extensions.html): why not to send `PageImpl` to callers as it is.
- [PostgreSQL — Constraints, foreign keys](https://www.postgresql.org/docs/current/ddl-constraints.html): the note that a foreign key does not index the referencing columns.
