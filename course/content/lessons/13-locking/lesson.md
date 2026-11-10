---
id: "13"
slug: "13-locking"
title: "Locking: making transfers safe under concurrency"
phase: 2
minutes: 70
concepts:
  - { name: "Spring Data JPA — locking (@Lock)", url: "https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html" }
  - { name: "Jakarta Persistence 3.2 — locking and concurrency (§3.5)", url: "https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#a2052" }
  - { name: "H2 — SET LOCK_TIMEOUT", url: "https://www.h2database.com/html/commands.html#set_lock_timeout" }
  - { name: "Spring Data JPA — @Query and named parameters", url: "https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html" }
  - { name: "Spring Framework — @Transactional settings (isolation)", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V4__add_account_version.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-core/src/test/resources/application.yaml"
prereqs: ["10", "11", "12"]
figures: 3
---

## The one thing to remember

Lesson 12's transfer is a **read-modify-write**: read Gina's balance, check it, write the new one. Run two of those at the same instant and both can read 1000.00, both subtract, and one subtraction is **lost**. The cure is to make the second transfer **wait**: `SELECT … FOR UPDATE` (Spring Data: `@Lock(PESSIMISTIC_WRITE)`) locks the row until the first transaction commits. Waiting creates a new danger, the **deadlock**, where A→B and B→A each hold one lock and wait forever for the other; the cure for that is to **always lock in the same order** (ascending id). A `@Version` column adds a second line of defence that detects any stale write that slips through.

:::keyidea
**Correctness under concurrency is a property of the order in which locks are taken, not of the code inside the lock.** The `withdraw`/`deposit` lines did not change in this lesson; only how and in what order the two rows are fetched.
:::

## Questions this lesson answers

1. With no locks at all, how can two correct transfers make money appear out of nowhere?
2. Transfers A→B and B→A both lock "from, then to". What goes wrong, and why does locking by ascending id fix it?
3. With pessimistic locks in place, what is the `@Version` column still for?

Answered at the end.

## Lost updates: what concurrency does to read-modify-write

*How can two individually correct transfers corrupt the balances?*

:::intuition
**Two tellers, one passbook, no rule about who holds it.** Both tellers glance at Gina's passbook (1000.00). Teller 1 pays out 10.00 and writes 990.00. Teller 2, still working from her glance, takes in 7.00 and writes 1007.00 over it. The 10.00 withdrawal has vanished from the books although the cash left the drawer. The fix at a real counter: whoever is serving Gina **holds the passbook** until finished, and the other teller waits.
:::

:::jargon race condition · lost update · isolation level · lock
- **Race condition**: the outcome depends on the timing of concurrent operations.
- **Lost update**: two transactions read the same row, both write, the second write erases the first.
- **Isolation level**: how much of other transactions' work a transaction may see. H2 runs at `READ_COMMITTED` (the startup log prints `Isolation level: READ_COMMITTED`): you never see uncommitted data, but nothing stops two transactions reading the same committed value and overwriting each other.
- **Lock**: a database marker on a row that makes other transactions **wait** before reading it for update or writing it, until the holder commits or rolls back.
:::

Checked (experiment on the answer key with `@Version` disabled and plain `findById`): the 40-transfer race test failed with `[money is conserved] expected: 2000.00 but was: 1993.0000` on one run and `… but was: 2010.0000` on another, and passed on a third. Money was destroyed, then created, then nothing; that non-determinism is what makes races so expensive to debug.

## Two kinds of lock: optimistic and pessimistic

*Should a transfer detect a conflict after the fact, or prevent it up front?*

| | **Optimistic** (`@Version`) | **Pessimistic** (`@Lock(PESSIMISTIC_WRITE)`) |
|---|---|---|
| Idea | assume no conflict; detect one at write time | assume conflict; make others wait |
| SQL | `update accounts set …, version=? where id=? and version=?` | `select … from accounts … where a1_0.id=? for update` |
| Loser | 0 rows updated → `ObjectOptimisticLockingFailureException`, transaction rolls back; caller must retry | blocks until the holder commits, then reads the fresh row |
| Good for | rare conflicts, long user "think time" | hot rows, short transactions such as transfers |

:::jargon @Version · @Lock · LockModeType · JPQL · @Query · @Param
- **`@Version`** (`jakarta.persistence`): a numeric field Hibernate increments on every update and checks in the `WHERE` clause.
- **`@Lock(LockModeType.PESSIMISTIC_WRITE)`** (Spring Data + `jakarta.persistence.LockModeType`): run this query method with a write lock; on H2 that is `SELECT … FOR UPDATE` (checked in the SQL log).
- **`@Query`**: the query text for a repository method, in **JPQL** (Jakarta Persistence Query Language), which names *entities and fields* (`Account a`, `a.id`) rather than tables and columns. **`@Param("id")`** binds the method argument to `:id`.
:::

Checked (experiments on the answer key): with `@Version` but no pessimistic lock, the race test failed with `ObjectOptimisticLockingFailureException: Unexpected row count (expected row count 1 but was 0) [update accounts set balance=?,opened_at=?,owner_name=?,version=? where id=? and version=?]`: no money lost, but transfers refused. With the lesson's solution, all 40 succeed and the log shows 84 `… for update` selects (42 transfers × 2 accounts).

```diagram
{
  "figure": "2.15",
  "caption": "Optimistic locking lets both transactions run and refuses the late writer; pessimistic locking makes the late reader wait and then lets it succeed.",
  "look": "Look at the last box on each side: on the left a valid transfer is refused and must be retried by someone; on the right it simply ran later.",
  "type": "compare",
  "width": 640,
  "legend": [
    {
      "role": "backend",
      "label": "proceeds"
    },
    {
      "role": "infra",
      "label": "waits"
    },
    {
      "role": "failure",
      "label": "refused"
    }
  ],
  "left": {
    "title": "optimistic · @Version",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "n1",
          "label": "T1 and T2 read A",
          "sub": "both see version 5",
          "x": 30,
          "y": 10,
          "w": 250,
          "h": 42,
          "role": "backend"
        },
        {
          "id": "n2",
          "label": "T1: update … where version=5",
          "sub": "1 row → version 6, commit",
          "x": 30,
          "y": 96,
          "w": 250,
          "h": 42,
          "role": "backend",
          "mono": true
        },
        {
          "id": "n3",
          "label": "T2: update … where version=5",
          "sub": "0 rows → OptimisticLockingFailure",
          "x": 30,
          "y": 182,
          "w": 250,
          "h": 42,
          "role": "failure",
          "mono": true
        }
      ],
      "edges": [
        {
          "from": "n1",
          "to": "n2"
        },
        {
          "from": "n2",
          "to": "n3",
          "label": "then"
        }
      ]
    }
  },
  "right": {
    "title": "pessimistic · FOR UPDATE",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "m1",
          "label": "T1: select … for update",
          "sub": "gets the lock on A",
          "x": 30,
          "y": 10,
          "w": 250,
          "h": 42,
          "role": "backend",
          "mono": true
        },
        {
          "id": "m2",
          "label": "T2: select … for update",
          "sub": "blocks until T1 ends",
          "x": 30,
          "y": 96,
          "w": 250,
          "h": 42,
          "role": "infra",
          "mono": true
        },
        {
          "id": "m3",
          "label": "T1 commits → T2 continues",
          "sub": "reads the committed balance",
          "x": 30,
          "y": 182,
          "w": 250,
          "h": 42,
          "role": "backend",
          "accent": true
        }
      ],
      "edges": [
        {
          "from": "m1",
          "to": "m2",
          "label": "T2 arrives"
        },
        {
          "from": "m2",
          "to": "m3"
        }
      ]
    }
  },
  "verdict": "Transfers touch the same hot rows constantly, so Ledger waits (pessimistic) and keeps @Version as a tripwire."
}
```

:::docs https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#a2052
"Any such lock must be obtained immediately and retained until transaction T1 completes (commits or rolls back)." … "A lock with LockModeType.PESSIMISTIC_WRITE can be obtained on an entity instance to force serialization among transactions attempting to update the entity data."
:::

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java`**
```java
public interface AccountRepository extends JpaRepository<Account, Long> {

  Optional<Account> findByOwnerNameIgnoreCase(String ownerName);

  /**
   * SELECT … FOR UPDATE: the row stays locked until the surrounding transaction ends, so a second
   * transfer touching the same account waits instead of reading a stale balance.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)                 // ← org.springframework.data.jpa.repository.Lock
  @Query("select a from Account a where a.id = :id")    // ← JPQL: entity Account, field id
  Optional<Account> findByIdForUpdate(@Param("id") Long id); // ← the name tells readers a lock is taken
}
```

**`Account.java`** gains (import `jakarta.persistence.Version`), and **`V4__add_account_version.sql`** gives it a column:
```java
  /** Optimistic lock: UPDATE ... WHERE id = ? AND version = ?; a mismatch means someone else wrote first. */
  @Version
  private Long version;

  public Long getVersion() {
    return version;
  }
```
```sql
-- V4: optimistic-locking version column. Hibernate bumps it on every UPDATE and refuses to overwrite a row
-- whose version changed underneath it (OptimisticLockingFailureException).
ALTER TABLE accounts ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
```

`DEFAULT 0` matters: Alice and Bob already exist from V2, and a `NOT NULL` column needs a value for them. Because V4 adds a fifth column, this lesson's start tag relaxed lesson 10's `FlywayMigrationTest` from "exactly these four columns" to "these four, in order".

## Deadlocks, and the fix: lock in a fixed order

*If every transfer locks "from, then to", what happens when A→B meets B→A?*

:::intuition
**A deadlock is two customers at the safe-deposit room, each holding one of the two keys the other needs.** Neither will hand over a key before getting the other one, so both stand there until the manager throws one of them out. The bank's fix is a house rule, not a faster customer: **always pick up the lower-numbered key first.** Then whoever gets key 1 also gets key 2, and the other customer queues at key 1.
:::

```diagram
{
  "figure": "2.16",
  "caption": "Locking from-then-to lets A→B and B→A each grab one row and wait for the other's; locking the lower id first makes them queue on the same row instead.",
  "look": "Look at the crossed arrows on the left: each transaction waits for a lock the other holds, a cycle no amount of waiting resolves. On the right both arrows point at row A, so the second transfer queues instead of grabbing B.",
  "type": "compare",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "transaction" },
    { "role": "infra", "label": "account row" },
    { "line": "primary", "label": "holds the lock" },
    { "line": "dashed", "label": "waits for the lock" }
  ],
  "left": { "title": "from, then to → deadlock", "spec": { "type": "boxes", "nodes": [
    { "id": "t1", "label": "T1: A → B", "x": 6, "y": 10, "w": 120, "h": 36, "role": "backend", "mono": true },
    { "id": "t2", "label": "T2: B → A", "x": 180, "y": 10, "w": 120, "h": 36, "role": "backend", "mono": true },
    { "id": "a", "label": "row A (id 1)", "x": 6, "y": 150, "w": 120, "h": 36, "role": "infra", "mono": true },
    { "id": "b", "label": "row B (id 2)", "x": 180, "y": 150, "w": 120, "h": 36, "role": "infra", "mono": true } ],
    "edges": [
      { "from": "t1", "to": "a", "label": "holds" },
      { "from": "t2", "to": "b", "label": "holds" },
      { "from": "t1", "to": "b", "label": "waits", "style": "dashed", "labelPos": 0.3 },
      { "from": "t2", "to": "a", "label": "waits", "style": "dashed", "labelPos": 0.3 } ] } },
  "right": { "title": "lower id first → a queue", "spec": { "type": "boxes", "nodes": [
    { "id": "t1", "label": "T1: A → B", "x": 6, "y": 10, "w": 120, "h": 36, "role": "backend", "mono": true },
    { "id": "t2", "label": "T2: B → A", "x": 180, "y": 10, "w": 120, "h": 36, "role": "backend", "mono": true },
    { "id": "a", "label": "row A (id 1)", "x": 6, "y": 150, "w": 120, "h": 36, "role": "infra", "mono": true, "accent": true },
    { "id": "b", "label": "row B (id 2)", "x": 180, "y": 150, "w": 120, "h": 36, "role": "infra", "mono": true } ],
    "edges": [
      { "from": "t1", "to": "a", "label": "holds A (B next)" },
      { "from": "t2", "to": "a", "label": "waits for A first", "style": "dashed", "labelPos": 0.35 } ] } },
  "verdict": "A cycle needs two transactions taking the same two locks in opposite orders; a global order makes that impossible."
}
```

:::jargon deadlock
A **deadlock** is a cycle of transactions, each waiting for a lock held by the next. None can proceed; the database must pick a victim and roll it back. H2 detects the cycle and aborts one transaction (`Deadlock detected. The current transaction was rolled back.`), which Spring surfaces as `CannotAcquireLockException`.
:::

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`** (the only change: how the two accounts are loaded)
```java
    // Lock both rows, ALWAYS in ascending id order. A→B and B→A then queue on the same first row
    // instead of each holding one lock and waiting for the other (the classic deadlock).
    Long firstId = Math.min(fromAccountId, toAccountId);
    Long secondId = Math.max(fromAccountId, toAccountId);
    Account first = accounts.findByIdForUpdate(firstId).orElseThrow(() -> new AccountNotFoundException(firstId));
    Account second = accounts.findByIdForUpdate(secondId).orElseThrow(() -> new AccountNotFoundException(secondId));
    Account from = firstId.equals(fromAccountId) ? first : second;   // ← map back to roles
    Account to = from == first ? second : first;

    from.withdraw(amount); // throws InsufficientFundsException → whole transaction rolls back
    to.deposit(amount);
```

Checked (experiment): locking `from` then `to` instead made the race test fail with 25 `Deadlock detected. The current transaction was rolled back.` messages and `CannotAcquireLockException`.

:::worked
**T1 = A→B 10.00 and T2 = B→A 7.00, both starting with A = B = 1000.00, ordered locking.** A has id 1, B has id 2, so *both* lock A first.

| Time | T1 (A→B 10.00) | T2 (B→A 7.00) | Row A | Row B |
|---|---|---|---|---|
| 1 | `for update` A → gets it | `for update` A → **waits** | locked by T1, 1000.00 | free, 1000.00 |
| 2 | `for update` B → gets it | waiting | T1 | T1 |
| 3 | A 990.00, B 1010.00, 2 ledger rows, **commit** | waiting | 990.00, released | 1010.00, released |
| 4 | done | gets A **reading 990.00**, then B (1010.00) | T2 | T2 |
| 5 | | B 1003.00, A 997.00, commit | 997.00 | 1003.00 |

Total 2000.00 throughout. The key line is time 4: T2 reads the balance T1 *committed*, never the stale 1000.00. With from-then-to locking, time 1 would instead be "T1 holds A, T2 holds B", and time 2 a deadlock.
:::

```diagram
{
  "figure": "2.17",
  "caption": "Under ordered locking the second transfer spends its time waiting for row A, then runs on the committed balances.",
  "look": "Look at T2's first bar: it is pure waiting, and it ends exactly at T1's commit.",
  "type": "timeline",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "holding locks, working" },
    { "role": "infra", "label": "waiting for a lock" }
  ],
  "rows": [
    { "label": "T1  A→B 10.00", "segments": [ { "from": 0, "to": 1, "label": "lock A", "role": "backend" }, { "from": 1, "to": 2, "label": "lock B", "role": "backend" }, { "from": 2, "to": 4, "label": "update, insert", "role": "backend" } ] },
    { "label": "T2  B→A 7.00", "segments": [ { "from": 0.3, "to": 4, "label": "waits for A", "role": "infra", "accent": true }, { "from": 4, "to": 5, "label": "lock A", "role": "backend" }, { "from": 5, "to": 6, "label": "lock B", "role": "backend" }, { "from": 6, "to": 8, "label": "update · commit", "role": "backend" } ] }
  ],
  "markers": [ { "t": 4, "label": "T1 COMMIT" } ],
  "axis": "time (one transfer ≈ 0.2 ms here) →"
}
```

## How long is a wait, and when to give up: `LOCK_TIMEOUT`

*How long may T2 wait before H2 gives up on it?*

H2 gives up after `LOCK_TIMEOUT` milliseconds; the default is 1000. Scaled so that **one method call takes one second** (measured: about 1.8 ns per loop iteration and about 207 µs per whole transfer on this machine):

| What | Really | Scaled (1 call = 1 s) |
|---|---|---|
| a method call | ~1 ns | 1 second |
| one whole transfer transaction (measured) | ~0.2 ms | ~2.4 days |
| waiting behind 7 queued transfers | ~1.4 ms | ~17 days |
| H2's default lock timeout | 1 s | ~32 years |
| our `LOCK_TIMEOUT=10000` | 10 s | ~317 years |

The punchline is the second row: from a method's point of view, **a single lock wait is a long holiday**, and the timeout is a career. We raise it to 10 s anyway, as headroom for a slow CI machine or a paused debugger, not because normal waits approach it. Checked: on this machine the race test also passed with H2's 1 s default; the timeout is insurance, and it must be set on **both** datasource URLs (app and `ledger-core` tests).

:::docs https://www.h2database.com/html/commands.html#set_lock_timeout
"Sets the lock timeout (in milliseconds) for the current session. The default value for this setting is 1000 (one second)." … "This setting can be appended to the database URL: jdbc:h2:./test;LOCK_TIMEOUT=10000"
:::

:::gotcha
`@Lock` is only as good as the **transaction around it**: the lock is released when that transaction ends, so a locking query that is not inside the caller's `@Transactional` method protects nothing that happens after it returns. `findByIdForUpdate` is called from `TransferService.transfer`, which is `@Transactional`; never call it from a controller.
:::

## Your task

:::recipe
All paths under `apps/ledger-api/`. The start tag added `ledger-app/src/test/java/dev/ledger/transfer/ConcurrentTransferTest.java` and relaxed `FlywayMigrationTest`.

1. Create `ledger-core/src/main/resources/db/migration/V4__add_account_version.sql` (listing above).
2. `Account.java`: add the `@Version private Long version;` field (after `openedAt`) and `getVersion()`, importing `jakarta.persistence.Version`.
3. `AccountRepository.java`: add `findByIdForUpdate` (listing above) with imports `jakarta.persistence.LockModeType`, `org.springframework.data.jpa.repository.Lock`, `org.springframework.data.jpa.repository.Query`, `org.springframework.data.repository.query.Param`.
4. `TransferService.java`: replace the two `accounts.findById(...)` lines with the ordered-locking block above.
5. Append `;LOCK_TIMEOUT=10000` to the end of the datasource URL in **both** `ledger-app/src/main/resources/application.yaml` and `ledger-core/src/test/resources/application.yaml`, e.g.
   ```yaml
   url: jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000
   ```
6. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-13 -Dsurefire.failIfNoSpecifiedTests=false`. Run it two or three times: a race-free implementation passes every time.
7. Press **Check my work**.
:::

Checked: against the answer key, the lesson-13 group ran `2 test(s) in 1 class(es)` and the shape check printed `Checked: transfers lock both rows, in order, with a sane timeout.`

What the checks verify:
- **V4 adds a version column, Account has @Version, repository locks with PESSIMISTIC_WRITE, transfers lock in id order, LOCK_TIMEOUT set**: reads the migration, `@Version`, `@Lock(LockModeType.PESSIMISTIC_WRITE)` on a method named `findByIdForUpdate`, its use plus an ordering construct (`Math.min`/`Math.max`, `compareTo`, …) in `TransferService`, and `LOCK_TIMEOUT=` in both YAML files.
- **ConcurrentTransferTest: 40 concurrent transfers keep the total intact and never go negative**: 20 × A→B 10.00 and 20 × B→A 7.00 on an 8-thread `ExecutorService` (`invokeAll` with a 60 s limit); every transfer must succeed with a unique reference, A ends at 940.00 and B at 1060.00 (1000 − 200 + 140), and two sequential transfers bump `version` by exactly 2.

## Where this fits

Money movement is now atomic (lesson 11), rule-checked (12) and race-free (13). The last persistence lesson reads instead of writes: paging through an account's ledger rows. Lesson 38 will hook a notification onto the transfer's commit, which is only safe because the commit now means what it says.

## Answers to the opening questions

1. **By losing an update.** Both transactions read the same committed balance, both compute a new one, and the second `UPDATE` overwrites the first. Depending on which write lands last, money disappears (1993.00) or appears (2010.00).
2. **A deadlock.** T1 holds A and waits for B while T2 holds B and waits for A; H2 breaks the cycle by rolling one back (`CannotAcquireLockException`). Locking the lower id first makes both transfers start with row A, so one simply waits for the other.
3. **Detection of stale writes that do not go through the locking path.** Hibernate bumps `version` on every update and adds `and version=?` to the `WHERE` clause, so any code that updates an account from an outdated copy fails loudly instead of silently overwriting. Under the pessimistic locks it never fires, which is the point of a second line of defence.
