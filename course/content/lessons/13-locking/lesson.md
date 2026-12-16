---
id: "13"
slug: "13-locking"
title: "Locking: making transfers safe under concurrency"
phase: 2
minutes: 85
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
figures: 5
---

:::questions
1. **Money from nowhere.** This lesson's test gives Race A and Race B 1000.00 each and runs 40 transfers on 8 threads: 20 × A→B 10.00 and 20 × B→A 7.00. Against lesson 12's code, one run committed 10 each way, so A should have ended at 970.00. It ended at 984.00. In eight other runs the two accounts' total ranged from 1980.00 to 2017.00. Where did the extra money come from?
2. **Opposite orders.** In those runs about half the transfers also failed with `Transaction 8 has been chosen as a deadlock victim`. Locking both rows "from, then to" still killed 21 of 40. What is the cycle, and why does locking the lower id first remove it?
3. **Detect or prevent.** With only a `@Version` column, every balance came out exactly right, but 33 of the 40 transfers were refused. With pessimistic locks taken in id order, all 40 succeed and A ends at 940.00. If the locks do the work, what is the `@Version` column still for?

*Guess first. The first answer is a write based on a value someone else had already changed. The second is two customers each holding the key the other needs. The third is a smoke detector in a house with a sprinkler.*
:::

Lesson 12 finished the transfer: two balances, two ledger rows, one transaction, and a 422 when the money is not there. Its trap box warned that it is correct for one request at a time. A bank never gets one request at a time: Boot serves each request on its own thread. This lesson makes transfers safe when they overlap, changing nothing in `withdraw` or `deposit` and everything about how the two rows are read. The example throughout is the test's Race A and Race B, and one A→B transfer of 10.00 meeting one B→A transfer of 7.00.

## Two correct transfers can lose an update

Look at what a transfer does to row A in lesson 11's SQL log. It **reads** the row, **computes** the new balance in Java, and at commit **writes** it: `update accounts set balance=? … where id=?`, where `?` is a number computed from the value read. This **read-modify-write** has a gap: between the read and the write, another transaction can write the same row.

Take two transfers that both touch A, which starts at 1000.00. T1 is A→B 10.00, so it lowers A. T2 is B→A 7.00, so it raises A. Either order, run one after the other, ends at 997.00.

:::worked One shuffle that loses 10.00
Give an interleaving of T1's and T2's work on row A that ends with A at 1007.00.

**Solution.** Let both read before either writes.

| Time | T1 (A→B 10.00) | T2 (B→A 7.00) | Row A, committed |
|---|---|---|---|
| 1 | reads A: 1000.00 | | 1000.00 |
| 2 | | reads A: 1000.00 | 1000.00 |
| 3 | computes 990.00 | computes 1007.00 | 1000.00 |
| 4 | writes 990.00, commits | | 990.00 |
| 5 | | writes 1007.00, commits | **1007.00**: T1's withdrawal is lost |

T2's 1007.00 was computed from the 1000.00 it read before T1 wrote, so T2 overwrites T1's change. T1 still credited B with 10.00, so that 10.00 now exists twice. This is a **lost update**: two transactions read the same row, both write it, and the second write erases the first.
:::

```diagram
{
  "figure": "13.1",
  "caption": "A lost update: both transfers read 1000.00, and the second commit overwrites the first with a balance computed from a stale value.",
  "look": "Look at the crimson arrow in (c): T2 writes 1007.00 straight over T1's 990.00, and nothing in the database notices.",
  "type": "panels",
  "width": 468,
  "columns": 3,
  "legend": [
    {
      "role": "backend",
      "label": "a transaction's memory"
    },
    {
      "role": "infra",
      "label": "row A in the database"
    }
  ],
  "panels": [
    {
      "title": "(a) both read",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "t1",
            "label": "T1",
            "sub": "read 1000",
            "role": "backend",
            "x": 0,
            "y": 6,
            "w": 62,
            "h": 44
          },
          {
            "id": "t2",
            "label": "T2",
            "sub": "read 1000",
            "role": "backend",
            "x": 75,
            "y": 6,
            "w": 62,
            "h": 44
          },
          {
            "id": "a",
            "label": "row A",
            "sub": "1000.00",
            "role": "infra",
            "mono": true,
            "x": 28,
            "y": 110,
            "w": 80,
            "h": 44
          }
        ],
        "edges": [
          {
            "from": "a",
            "to": "t1",
            "style": "muted"
          },
          {
            "from": "a",
            "to": "t2",
            "style": "muted"
          }
        ]
      }
    },
    {
      "title": "(b) T1 commits",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "t1",
            "label": "T1",
            "sub": "990",
            "role": "backend",
            "x": 0,
            "y": 6,
            "w": 62,
            "h": 44
          },
          {
            "id": "t2",
            "label": "T2",
            "sub": "1007",
            "role": "backend",
            "x": 75,
            "y": 6,
            "w": 62,
            "h": 44
          },
          {
            "id": "a",
            "label": "row A",
            "sub": "990.00",
            "role": "infra",
            "mono": true,
            "x": 28,
            "y": 110,
            "w": 80,
            "h": 44
          }
        ],
        "edges": [
          {
            "from": "t1",
            "to": "a",
            "label": "990"
          }
        ]
      }
    },
    {
      "title": "(c) T2 commits",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "t1",
            "label": "T1",
            "sub": "done",
            "role": "backend",
            "x": 0,
            "y": 6,
            "w": 62,
            "h": 44
          },
          {
            "id": "t2",
            "label": "T2",
            "sub": "1007",
            "role": "backend",
            "x": 75,
            "y": 6,
            "w": 62,
            "h": 44
          },
          {
            "id": "a",
            "label": "row A",
            "sub": "1007.00",
            "role": "infra",
            "mono": true,
            "x": 28,
            "y": 110,
            "w": 80,
            "h": 44
          }
        ],
        "edges": [
          {
            "from": "t2",
            "to": "a",
            "label": "1007",
            "style": "accent"
          }
        ]
      }
    }
  ]
}
```

:::keyidea A race lives between the read and the write
A transaction that writes a value it computed from an earlier read is betting that nobody wrote in between. Under H2's default **isolation level**, `READ_COMMITTED` (its startup log says `Isolation level: READ_COMMITTED`), you never see another transaction's uncommitted work, but nothing stops two transactions from reading the same committed value and overwriting each other.
:::

:::yourturn How many final balances are possible?
Reduce each transfer's work on row A to two steps: T1 = R1 (read), W1 (write 990.00-style: its read minus 10); T2 = R2, W2 (its read plus 7). Each transaction keeps its own order. (a) How many interleavings of the four steps are there? (b) List the final value of A for each. (c) What fraction is correct?

---

(a) Choose which 2 of the 4 time slots belong to T1: C(4, 2) = 6. (b) R1 W1 R2 W2 → 997.00. R2 W2 R1 W1 → 997.00. R1 R2 W1 W2 → 1007.00 (T2 writes last, T1 lost). R2 R1 W1 W2 → 1007.00. R1 R2 W2 W1 → 990.00 (T1 writes last, T2 lost). R2 R1 W2 W1 → 990.00. (c) 2 of 6. Three final balances are possible, and only the two interleavings in which one transfer finishes before the other starts are right. A scheduler rarely lands a switch inside the gap, which is why such bugs pass every single-user test.
:::

## What lesson 12's code actually did

The start tag adds `ConcurrentTransferTest`, which does not compile against lesson 12's code (it calls `Account.getVersion()`). To see the race we ran a copy of its first test that prints both balances and counts failures. It hands the 40 transfers to an 8-thread `ExecutorService` (Java's thread pool) with `invokeAll`, which waits up to 60 seconds. Six of our runs:

| Run | Committed A→B / B→A | Failed (all deadlock victims) | A should be | A was | B was | A + B |
|---|---|---|---|---|---|---|
| 1 | 10 / 10 | 20 | 970.00 | 984.00 | 1016.00 | 2000.00 |
| 2 | 10 / 10 | 20 | 970.00 | 1008.00 | 999.00 | 2007.00 |
| 3 | 13 / 7 | 20 | 919.00 | 984.00 | 1016.00 | 2000.00 |
| 4 | 15 / 5 | 20 | 885.00 | 977.00 | 1016.00 | 1993.00 |
| 5 | 11 / 10 | 19 | 960.00 | 977.00 | 1016.00 | 1993.00 |
| 6 | 20 / 1 | 19 | 807.00 | 967.00 | 1023.00 | 1990.00 |

Two things went wrong at once. The balances never matched the transfers that committed: the lost update, many times over. And half the transfers did not commit at all. H2 locks each row as it updates it until commit, so transfers in opposite directions could each hold one row and wait for the other; H2 broke each cycle by aborting one transaction, which Spring surfaced as `CannotAcquireLockException`. Look at the last column: runs 1 and 3 total exactly 2000.00 with wrong balances. A conserved total is necessary, not sufficient.

## Detect or prevent: optimistic and pessimistic locking

There are two ways to close the gap: **detect** a conflict at write time, or **prevent** it by making the second transaction wait before it reads.

**Optimistic locking** adds a version number to the row. Hibernate increments it on every update and checks the version it read: `update accounts set …, version=? where id=? and version=?`. If someone else wrote in between, the `UPDATE` changes 0 rows and Hibernate throws `ObjectOptimisticLockingFailureException`; the transaction rolls back and the caller must retry. JPA's **`@Version`** (package `jakarta.persistence`) marks the field.

**Pessimistic locking** locks the row when it is read: `select … for update`. A second `for update` on the same row waits until the first transaction ends, then reads the fresh value. Spring Data's **`@Lock(LockModeType.PESSIMISTIC_WRITE)`** on a repository method asks for this.

:::docs https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#a2052
"Any such lock must be obtained immediately and retained until transaction T1 completes (commits or rolls back)." … "A lock with LockModeType.PESSIMISTIC_WRITE can be obtained on an entity instance to force serialization among transactions attempting to update the entity data."
:::

```diagram
{
  "figure": "13.2",
  "caption": "Optimistic locking lets the second writer run and rejects its write; pessimistic locking stops the second reader until the first transaction is done.",
  "look": "Look at where T2 stops: on the left at its UPDATE, after all its work; on the right at its SELECT, before it has read anything stale.",
  "type": "compare",
  "width": 468,
  "legend": [
    {
      "role": "backend",
      "label": "T2's steps"
    },
    {
      "role": "failure",
      "label": "refused"
    },
    {
      "box": "accent",
      "label": "where T2 stops"
    }
  ],
  "left": {
    "title": "optimistic: `@Version`",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "r",
          "label": "select A",
          "sub": "1000.00, version 7",
          "x": 18,
          "y": 6,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true
        },
        {
          "id": "w",
          "label": "… where version=7",
          "sub": "T1 made it 8: 0 rows",
          "x": 18,
          "y": 96,
          "w": 178,
          "h": 44,
          "role": "failure",
          "mono": true,
          "accent": true
        }
      ],
      "edges": [
        {
          "from": "r",
          "to": "w",
          "label": "compute 1007"
        }
      ]
    }
  },
  "right": {
    "title": "pessimistic: `FOR UPDATE`",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "r",
          "label": "select A for update",
          "sub": "waits for T1",
          "x": 18,
          "y": 6,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true,
          "accent": true
        },
        {
          "id": "w",
          "label": "update A",
          "sub": "from 990.00 → 997.00",
          "x": 18,
          "y": 96,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true
        }
      ],
      "edges": [
        {
          "from": "r",
          "to": "w",
          "label": "reads 990"
        }
      ]
    }
  },
  "verdict": "Optimistic: no wrong balances, but losers must retry. Pessimistic: no losers, but waiting."
}
```

Ledger uses both: the pessimistic lock prevents, the version column detects. The repository gains a locking finder:

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java`** (imports `jakarta.persistence.LockModeType`, `org.springframework.data.jpa.repository.Lock`, `org.springframework.data.jpa.repository.Query`, `org.springframework.data.repository.query.Param`, and the existing `Optional`, `JpaRepository`)
```java
public interface AccountRepository extends JpaRepository<Account, Long> {

  Optional<Account> findByOwnerNameIgnoreCase(String ownerName);

  /**
   * SELECT … FOR UPDATE: the row stays locked until the surrounding transaction ends, so a second
   * transfer touching the same account waits instead of reading a stale balance.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select a from Account a where a.id = :id")       // JPQL: entity Account, field id
  Optional<Account> findByIdForUpdate(@Param("id") Long id);
}
```

`@Query` supplies the query text instead of deriving it from the name. The text is **JPQL**, the Jakarta Persistence Query Language, which names entities and fields (`Account a`, `a.id`) rather than tables and columns. `@Param("id")` binds the argument to `:id`. The name `findByIdForUpdate` is not magic; it warns the reader that a lock is taken.

`Account` gains the version field (import `jakarta.persistence.Version`), and a migration gives it a column:

```java
  /** Optimistic lock: UPDATE ... WHERE id = ? AND version = ?; a mismatch means someone else wrote first. */
  @Version
  private Long version;

  public Long getVersion() {
    return version;
  }
```

**`apps/ledger-api/ledger-core/src/main/resources/db/migration/V4__add_account_version.sql`**
```sql
-- V4: optimistic-locking version column. Hibernate bumps it on every UPDATE and refuses to overwrite a row
-- whose version changed underneath it (OptimisticLockingFailureException).
ALTER TABLE accounts ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
```

`DEFAULT 0` gives Alice's and Bob's existing rows a value. Because `V4` adds a fifth column, the start tag relaxed lesson 10's `FlywayMigrationTest` to "these four columns, in order".

:::yourturn Let the database do the arithmetic
Someone proposes skipping locks and writing `update accounts set balance = balance - :amount where id = :id` instead. (a) Does this lose updates? (b) What happens to the rule in `Account.withdraw`?

---

(a) No. The database computes the new value from the row as it is at write time, and its own row lock serialises the two `UPDATE`s, so 1000.00 − 10.00 + 7.00 always gives 997.00. (b) It breaks. `withdraw` checks `balance.compareTo(amount)` against the value read earlier, which may be stale; two withdrawals of 60.00 from 100.00 could both pass the check and leave −20.00. You would have to move the rule into the statement (`… where id = :id and balance >= :amount`, then check the row count), which takes the invariant out of the entity that lesson 12 put it in. Locking keeps the rule in Java and the read fresh.
:::

## Waiting creates a new danger: deadlock

The obvious change to `TransferService` is to lock `from`, then `to`. We tried it: 21 of 40 transfers died with `Transaction 6 has been chosen as a deadlock victim`, and in that run **none** of the twenty A→B transfers committed.

A **deadlock** is a cycle of transactions, each waiting for a lock the next one holds. T1 (A→B) locks A and asks for B; T2 (B→A) locks B and asks for A. Neither can proceed, so the database picks a victim and rolls it back (Figure 13.3a).

:::keyidea Take locks in one global order
Two customers at the safe-deposit room each hold the key the other needs, and both wait forever. The cure is a house rule, not a faster customer: always pick up the lower-numbered key first, so whoever gets key 1 also gets key 2 and the other queues at key 1. For Ledger: lock the smaller account id first, whichever way the money flows.
:::

```diagram
{
  "figure": "13.3",
  "caption": "Locking from-then-to lets two opposite transfers each hold one row and wait for the other; locking in id order makes them queue on the same first row.",
  "look": "Look at panel (b): T2 has no arrow to row B, because it is still waiting for row A and so holds nothing anyone else needs. In (a) the four arrows close a loop; in (b) the loop is open.",
  "type": "panels",
  "width": 468,
  "legend": [
    {
      "role": "backend",
      "label": "transaction"
    },
    {
      "role": "infra",
      "label": "account row"
    },
    {
      "line": "primary",
      "label": "holds the lock"
    },
    {
      "line": "dashed",
      "label": "waits for the lock"
    }
  ],
  "panels": [
    {
      "title": "(a) from, then to: a cycle",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "t1",
            "label": "T1",
            "sub": "A→B 10.00",
            "role": "backend",
            "x": 0,
            "y": 6,
            "w": 85,
            "h": 44
          },
          {
            "id": "t2",
            "label": "T2",
            "sub": "B→A 7.00",
            "role": "backend",
            "x": 150,
            "y": 140,
            "w": 85,
            "h": 44
          },
          {
            "id": "a",
            "label": "row A",
            "sub": "id 1",
            "role": "infra",
            "x": 0,
            "y": 140,
            "w": 85,
            "h": 44
          },
          {
            "id": "b",
            "label": "row B",
            "sub": "id 2",
            "role": "infra",
            "x": 150,
            "y": 6,
            "w": 85,
            "h": 44
          }
        ],
        "edges": [
          {
            "from": "t1",
            "to": "a",
            "label": "holds"
          },
          {
            "from": "t2",
            "to": "b",
            "label": "holds"
          },
          {
            "from": "t1",
            "to": "b",
            "style": "dashed",
            "label": "waits"
          },
          {
            "from": "t2",
            "to": "a",
            "style": "accent",
            "label": "waits"
          }
        ]
      }
    },
    {
      "title": "(b) lower id first: a queue",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "t1",
            "label": "T1",
            "sub": "A→B 10.00",
            "role": "backend",
            "x": 0,
            "y": 6,
            "w": 85,
            "h": 44
          },
          {
            "id": "t2",
            "label": "T2",
            "sub": "B→A 7.00",
            "role": "backend",
            "x": 150,
            "y": 140,
            "w": 85,
            "h": 44
          },
          {
            "id": "a",
            "label": "row A",
            "sub": "id 1",
            "role": "infra",
            "x": 0,
            "y": 140,
            "w": 85,
            "h": 44
          },
          {
            "id": "b",
            "label": "row B",
            "sub": "id 2",
            "role": "infra",
            "x": 150,
            "y": 6,
            "w": 85,
            "h": 44
          }
        ],
        "edges": [
          {
            "from": "t1",
            "to": "a",
            "label": "holds"
          },
          {
            "from": "t1",
            "to": "b",
            "label": "holds"
          },
          {
            "from": "t2",
            "to": "a",
            "style": "dashed",
            "label": "waits"
          }
        ]
      }
    }
  ]
}
```

The fix changes only how the two accounts are loaded:

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`** (excerpt: replaces lesson 12's two `findById` lines; the class comment now ends "Both rows are locked (SELECT … FOR UPDATE) so transfers cannot race.")
```java
    // Lock both rows, ALWAYS in ascending id order. A→B and B→A then queue on the same first row
    // instead of each holding one lock and waiting for the other (the classic deadlock).
    Long firstId = Math.min(fromAccountId, toAccountId);
    Long secondId = Math.max(fromAccountId, toAccountId);
    Account first = accounts.findByIdForUpdate(firstId).orElseThrow(() -> new AccountNotFoundException(firstId));
    Account second = accounts.findByIdForUpdate(secondId).orElseThrow(() -> new AccountNotFoundException(secondId));
    Account from = firstId.equals(fromAccountId) ? first : second;   // map back to roles
    Account to = from == first ? second : first;

    from.withdraw(amount); // throws InsufficientFundsException → whole transaction rolls back
    to.deposit(amount);
```

The `withdraw` and `deposit` lines are lesson 12's, unchanged; correctness came entirely from how, and in what order, the rows were read.

:::worked T1 and T2, with ordered locks
A = B = 1000.00. T1 is A→B 10.00 and T2 is B→A 7.00, and they start together. A has id 1, so both lock A first. Trace the locks and the committed balances.

**Solution.** Whoever reaches row A first goes first; the other waits before reading anything.

| Time | T1 (A→B 10.00) | T2 (B→A 7.00) | Row A | Row B |
|---|---|---|---|---|
| 1 | `for update` A: granted | `for update` A: **waits** | T1 holds, 1000.00 | free, 1000.00 |
| 2 | `for update` B: granted | waiting | T1 | T1 |
| 3 | A 990.00, B 1010.00, two ledger rows, commit | waiting | 990.00, released | 1010.00, released |
| 4 | done | A granted, **reads 990.00**; then B (1010.00) | T2 | T2 |
| 5 | | A 997.00, B 1003.00, commit | 997.00 | 1003.00 |

The total is 2000.00 at every step. Time 4 is the line that matters: T2 reads the balance T1 committed, never the stale 1000.00 of Figure 13.1.
:::

```diagram
{
  "figure": "13.4",
  "caption": "With ordered locks, the second transfer spends its waiting time before its first read, so it can only ever see the first transfer's committed result.",
  "look": "Look at the crimson segment: T2's wait ends exactly where T1's commit does, and T2's read comes after it.",
  "type": "timeline",
  "width": 468,
  "legend": [
    {
      "role": "backend",
      "label": "working, holding locks"
    },
    {
      "role": "neutral",
      "label": "waiting for row A"
    }
  ],
  "rows": [
    {
      "label": "T1 A→B",
      "segments": [
        {
          "from": 0,
          "to": 1,
          "label": "lock A",
          "role": "backend"
        },
        {
          "from": 1,
          "to": 2,
          "label": "lock B",
          "role": "backend"
        },
        {
          "from": 2,
          "to": 3,
          "label": "commit",
          "role": "backend"
        }
      ]
    },
    {
      "label": "T2 B→A",
      "segments": [
        {
          "from": 0,
          "to": 3,
          "label": "waits for A",
          "role": "neutral",
          "accent": true
        },
        {
          "from": 3,
          "to": 4,
          "label": "lock A, B",
          "role": "backend"
        },
        {
          "from": 4,
          "to": 5,
          "label": "commit",
          "role": "backend"
        }
      ]
    }
  ],
  "ticks": [
    0,
    1,
    2,
    3,
    4,
    5
  ],
  "axis": "steps (one transfer ≈ 0.2 ms measured)"
}
```

:::yourturn Three accounts in a ring
Three transfers start together: T1 = A→B, T2 = B→C, T3 = C→A, with ids A = 1, B = 2, C = 3. (a) With from-then-to locking, show that all three can deadlock. (b) With ascending-id locking, which row does each transfer lock first? Can there be a cycle?

---

(a) T1 holds A and waits for B; T2 holds B and waits for C; T3 holds C and waits for A. Each waits for the next: a cycle of length three. (b) T1 locks A (1) then B (2); T2 locks B (2) then C (3); T3 locks A (1) then C (3). A cycle needs some transaction to hold a higher id while waiting for a lower one, and with ascending order nobody ever does that: every wait is for a higher id than anything the waiter holds, so the waits can only go "upwards" and can never close a loop. That argument works for any number of accounts.
:::

We ran the race test against all four versions of `TransferService`. One representative run each:

| Version | Committed / failed | Failure | A | A expected from what committed |
|---|---|---|---|---|
| lesson 12 (no locks) | 20 / 20 | deadlock victim | 984.00 | 970.00 |
| `@Version` only | 7 / 33 | `ObjectOptimisticLockingFailureException` | 1015.00 | 1015.00 |
| `FOR UPDATE`, from then to | 19 / 21 | deadlock victim | 1133.00 | 1133.00 |
| `FOR UPDATE`, ascending id | **40 / 0** | none | **940.00** | 940.00 |

Only the last row is correct and complete; the middle two are correct but refuse work. The optimistic failure names the query it guarded: `Unexpected row count (expected row count 1 but was 0) [update accounts set balance=?,opened_at=?,owner_name=?,version=? where id=? and version=?]`.

:::tryit Break it, watch the test catch it
Finish the task first so the test passes. Commit (`git add -A && git commit -m "lesson 13"`). Then, in `TransferService`, replace both `accounts.findByIdForUpdate(` with `accounts.findById(` and run `./mvnw -q test -Dgroups=lesson-13 -Dsurefire.failIfNoSpecifiedTests=false` from `apps/ledger-api`. Revert afterwards with `git checkout -- .`.

**Predict first.** Does `fortyRacingTransfersPreserveTheTotalAndAllSucceed` fail on the balances or on an exception? Which exception? Does `versionIncrementsOnEveryCommittedChange` still pass?

**Where to look.** The test output. With `@Version` still in place and no pessimistic lock, `f.get()` rethrows the first failed transfer's exception, an `ObjectOptimisticLockingFailureException` with the `… where id=? and version=?` message above; the balances are never compared. The version test runs its two transfers one after the other, so it still passes.
:::

## How long a wait is, and when to give up

A waiting transaction cannot wait forever: H2 gives up after `LOCK_TIMEOUT` milliseconds, 1000 by default. How long is that for the code? We measured about 1.8 ns per iteration of a trivial loop and about 207 µs per whole transfer after warm-up. Scale it so that one method call takes one second:

| What | Really | If a method call took 1 second |
|---|---|---|
| a method call | ~1 ns | 1 second |
| one whole transfer (measured) | ~0.2 ms | ~2.4 days |
| waiting behind 7 queued transfers | ~1.4 ms | ~17 days |
| H2's default lock timeout | 1 s | ~32 years |
| Ledger's `LOCK_TIMEOUT=10000` | 10 s | ~317 years |

The second row is the point: one lock wait already lasts days on the code's own scale, and the timeout is a career. Ledger raises it to 10 s as headroom for a slow CI machine or a paused debugger; the race test also passed here with H2's 1 s default.

:::docs https://www.h2database.com/html/commands.html#set_lock_timeout
"Sets the lock timeout (in milliseconds) for the current session. The default value for this setting is 1000 (one second)." … "This setting can be appended to the database URL: jdbc:h2:./test;LOCK_TIMEOUT=10000"
:::

:::yourturn Check the scale
(a) Verify the "~2.4 days" and "~32 years" rows. (b) If the 40 racing transfers were perfectly serialised at the measured 207 µs each, how long would the last one wait, really and on the scale?

---

(a) 0.207 ms ÷ 1 ns = 207,000, so 207,000 s ÷ 86,400 s per day ≈ 2.4 days. 1 s ÷ 1 ns = 10⁹, so 10⁹ s ÷ (365.25 × 86,400 s per year ≈ 3.16 × 10⁷) ≈ 31.7 years. (b) Behind 39 others: 39 × 207 µs ≈ 8.1 ms really; on the scale 8.07 × 10⁶ s ≈ 93 days. Still under 1 % of the default 1 s timeout. The 8 threads mean at most 8 run at once, so real waits are shorter still.
:::

```diagram
{
  "figure": "13.5",
  "caption": "A row lock lasts exactly as long as the transaction that took it, so the same query protects a transfer and protects nothing when called on its own.",
  "look": "Look at the second row: the lock is gone after the first step, and everything the caller does with the Account afterwards is unprotected.",
  "type": "timeline",
  "width": 468,
  "legend": [
    {
      "role": "backend",
      "label": "row lock held"
    },
    {
      "role": "neutral",
      "label": "working without a lock"
    }
  ],
  "rows": [
    {
      "label": "inside transfer()",
      "segments": [
        {
          "from": 0,
          "to": 1,
          "label": "for update ×2",
          "role": "backend"
        },
        {
          "from": 1,
          "to": 3,
          "label": "withdraw, deposit, insert",
          "role": "backend"
        },
        {
          "from": 3,
          "to": 4,
          "label": "commit",
          "role": "backend"
        }
      ]
    },
    {
      "label": "from a controller",
      "segments": [
        {
          "from": 0,
          "to": 1,
          "label": "for update",
          "role": "backend"
        },
        {
          "from": 1,
          "to": 4,
          "label": "lock already released",
          "role": "neutral",
          "accent": true
        }
      ]
    }
  ],
  "ticks": [
    0,
    1,
    2,
    3,
    4
  ],
  "axis": "time →"
}
```

:::trap A lock outside a transaction is not a lock
`@Lock` holds the lock until the transaction that ran the query ends. Inherited `JpaRepository` methods bring a short transaction of their own; a declared `@Query` method gets none ("Declared query methods (including default methods) do not get any transaction configuration applied by default", say the Spring Data docs). So with no `@Transactional` around it, `findByIdForUpdate` refuses to run: from a throwaway test at the solution tag, `findById(1L)` worked and `findByIdForUpdate(1L)` threw `InvalidDataAccessApiUsageException: No active transaction`. Ledger calls it only inside the `@Transactional` `TransferService.transfer`, so the locks last until commit.
:::

## Your task

:::recipe
All paths are under `apps/ledger-api/`. The start tag added `ledger-app/src/test/java/dev/ledger/transfer/ConcurrentTransferTest.java` and relaxed `FlywayMigrationTest`. The build does not compile until step 2 adds `Account.getVersion()`.

1. Create `ledger-core/src/main/resources/db/migration/V4__add_account_version.sql` (listing above).
2. `Account.java`: add the `@Version private Long version;` field after `openedAt`, and `getVersion()` (listing above), importing `jakarta.persistence.Version`.
3. `AccountRepository.java`: add `findByIdForUpdate` (listing above) with its four imports.
4. `TransferService.java`: replace the two `accounts.findById(...)` lines with the ordered-locking block above.
5. Append `;LOCK_TIMEOUT=10000` to the datasource URL in **both** YAML files:
   ```yaml
   # ledger-app/src/main/resources/application.yaml
   url: jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000
   # ledger-core/src/test/resources/application.yaml
   url: jdbc:h2:mem:ledger-core-${random.uuid};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000
   ```
6. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-13 -Dsurefire.failIfNoSpecifiedTests=false`. Run it two or three times; a race-free version passes every time.
7. Press **Check my work**, or run `npm run check -- 13 --repo practice` from the course root.
:::

Checked: against the answer key, the lesson-13 group ran `2 test(s) in 1 class(es)` (three runs, all green, about 2.5 s each) and the shape check printed `Checked: transfers lock both rows, in order, with a sane timeout.`

The checks read your migration, `@Version`, the `@Lock` on `findByIdForUpdate`, an ordering construct in `TransferService` and both `LOCK_TIMEOUT=` settings, then run `ConcurrentTransferTest`: 40 successes with unique references, A 940.00 and B 1060.00 (1000 − 200 + 140), and `version` up by exactly 2 after two transfers. Lesson 14 turns to reading the ledger rows these transfers produce.

:::answers
1. From lost updates. Two transfers read the same committed balance, each computed a new one, and the later `UPDATE` overwrote the earlier. Whichever write landed last decided whether money vanished or appeared; even runs that totalled 2000.00 had wrong balances.
2. T1 held row A and waited for B while T2 held B and waited for A; H2 broke each cycle by rolling one back (`CannotAcquireLockException`). Locking the lower id first makes both directions start at row A, so one simply waits for the other and no cycle can form.
3. Detecting any stale write that bypasses the locking path: every account update carries `and version=?`, so a write from an outdated copy fails loudly instead of overwriting. Under the locks it never fires, which is what a second line of defence should do.

*Prevent the conflict where you can; detect it everywhere else.*
:::

## Takeaways

1. A read-modify-write in two concurrent transactions can lose an update even under `READ_COMMITTED`; the race lives in the gap between the read and the write.
2. `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`select … for update`) makes the second transaction wait before it reads; `@Version` makes a stale write fail instead of overwrite. Ledger prevents with the first and detects with the second.
3. Locks must be taken in one global order (ascending id) or opposite transfers deadlock, and they last only as long as the surrounding `@Transactional` method.

## Suggested reading

- [Spring Data JPA — Locking](https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html): one short page on `@Lock`.
- [Jakarta Persistence 3.2, §3.5](https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#a2052): versioning and the pessimistic lock modes.
- [H2 — SET LOCK_TIMEOUT](https://www.h2database.com/html/commands.html#set_lock_timeout): the default and the URL form.
- [Spring Data JPA — Query methods](https://docs.spring.io/spring-data/jpa/reference/jpa/query-methods.html): `@Query` and named parameters, used again in lesson 14.
- [Spring Framework — Using @Transactional](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html): the `isolation` attribute.
