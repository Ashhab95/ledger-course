---
id: "16"
slug: "16-locking"
title: "Locking: making transfers safe under concurrency"
phase: 2
minutes: 95
format: 3
concepts:
  - { name: "Spring Data JPA — locking (@Lock)", url: "https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html" }
  - { name: "Jakarta Persistence 3.2 — locking and concurrency (§3.5)", url: "https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#a2052" }
  - { name: "H2 — SET LOCK_TIMEOUT", url: "https://www.h2database.com/html/commands.html#set_lock_timeout" }
  - { name: "Spring Framework — @Transactional settings (isolation)", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V4__add_account_version.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-core/src/test/resources/application.yaml"
prereqs: ["13", "15"]
figures: 7
deferred:
  - { what: "`@Query(\"select a from Account a where a.id = :id\")`: a query written out by hand (JPQL), and `@Param`", where: "lesson 17" }
---

After lesson 15, Alice can send Bob 40.00: two balances change, two ledger rows appear, and all of it happens inside one transaction or not at all. That is correct as long as the requests arrive one at a time. A bank never gets requests one at a time, and this lesson shows what goes wrong when two transfers touch the same account at the same moment: money appears from nowhere or disappears, and no single line of code is wrong. You will add about thirty lines that fix it: a version number on every account row, a way to read a row so that nobody else can change it until you are done, and a rule about the order in which two rows are taken. The lines are short; the ideas behind them are the lesson.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "builtThrough": "16",
  "figure": "16.1",
  "caption": "This lesson is about the service, the officer who applies the bank's rules, when two officers work on the same account at the same moment.",
  "look": "Look at the database under the service: the protection this lesson adds is asked for by the officer but kept by the database, on the account row itself."
}
```

Figure 16.1 is the path of a click from lesson 00. Lesson 11 parked "the version column and locking on the accounts row", and lesson 13 parked what one transaction can see of another's pencil; both arrive here. Lessons 13 and 15 built the officer's rules for deposits and transfers; this lesson keeps those rules exactly as they are and changes only how the officer reads the ledger book before applying them. In the bank branch, nothing changes at the counter or at the window. Everything happens in the back office.

## Many slips at once

Start with a fact lesson 01 did not need. When you started Ledger's server, Tomcat took window 8080. It does not serve one slip at a time: it keeps a team of workers, and each slip that arrives is handed to a free worker, who carries it through the controller, the service and the repository while other workers carry other slips. In Java terms each worker is a **thread** (lesson 05 glimpsed one in the log as `exec-1`), the same idea you met in your operating-systems course: an independent line of execution inside one program, sharing the program's memory and, here, its database. Tomcat keeps up to 200 such threads by default (a setting you will look up if you ever need to change it).

In the branch picture, the back office has several officers, and two of them can be applying the bank's rules at the same moment. Usually they work on different accounts and never meet. The trouble starts when two slips about the same account arrive together.

Here is the example the whole lesson follows. Before it, Alice has 125.00 and Bob has 50.00, the state lessons 13 and 14 left them in. Two requests arrive at the same moment:

- **T1** is Alice sending Bob 40.00, the transfer from lesson 15.
- **T2** is Bob sending Alice 15.00.

Run one after the other, in either order, they leave Alice with 125.00 − 40.00 + 15.00 = **100.00** and Bob with 50.00 + 40.00 − 15.00 = **75.00**. The two together still hold 175.00. Any other result is a bug.

```diagram
{
  "figure": "16.2",
  "type": "boxes",
  "width": 520,
  "caption": "Tomcat hands each request to its own thread, so two transfers that both touch Alice's account run through the service at the same time.",
  "look": "Look at the two arrows into Alice's row: both threads read it, and nothing in lessons 11 to 15 makes one of them wait for the other.",
  "legend": [
    { "role": "neutral", "label": "a request" },
    { "role": "backend", "label": "Ledger's server" },
    { "role": "infra", "label": "the database" }
  ],
  "nodes": [
    { "id": "r1", "label": "T1: Alice → Bob", "sub": "40.00", "role": "neutral", "x": 0, "y": 0, "w": 120, "h": 44 },
    { "id": "r2", "label": "T2: Bob → Alice", "sub": "15.00", "role": "neutral", "x": 0, "y": 120, "w": 120, "h": 44 },
    { "id": "tc", "label": "Tomcat", "sub": "port 8080", "role": "backend", "x": 150, "y": 55, "w": 80, "h": 54 },
    { "id": "w1", "label": "thread 1", "sub": "transfer()", "role": "backend", "x": 260, "y": 0, "w": 100, "h": 44, "mono": true },
    { "id": "w2", "label": "thread 2", "sub": "transfer()", "role": "backend", "x": 260, "y": 120, "w": 100, "h": 44, "mono": true },
    { "id": "row", "label": "Alice's row", "sub": "125.00", "role": "infra", "x": 420, "y": 55, "w": 100, "h": 54, "accent": true }
  ],
  "edges": [
    { "from": "r1", "to": "tc" },
    { "from": "r2", "to": "tc" },
    { "from": "tc", "to": "w1", "style": "muted" },
    { "from": "tc", "to": "w2", "style": "muted" },
    { "from": "w1", "to": "row", "label": "reads" },
    { "from": "w2", "to": "row", "label": "reads" }
  ]
}
```

## Two officers, one page: the lost update

Picture the two officers in the back office. Both need Alice's page of the ledger book at the same moment, so both read it: 125.00. Each works out a new balance in pencil, the way lesson 13 described a transaction: T1 writes 85.00 (she sent 40.00), T2 writes 140.00 (she received 15.00). Then each inks its own total onto the page. Whoever inks second writes over the first, and the first officer's change is gone. Neither officer made a mistake. They simply arrived at the same time.

That is a **lost update**: two transactions read the same row, each computes a new value from what it read, and the second write erases the first. Two deposits into Alice's account at the same moment would race in exactly the same way; a transfer is simply the case this lesson follows. If you took COMP 310, it is the race condition from the lecture on critical sections, with an account row in place of a shared counter; the professor's two people keeping a tally on a whiteboard are these two officers.

Now find the read and the write in Ledger's own code. Lesson 15's `TransferService.transfer` does three things to Alice's row:

1. **It reads.** `accounts.findById(...)` asks the database for Alice's row and gets back an account object holding 125.00.
2. **It computes.** `from.withdraw(amount)` changes the balance in Java, inside that object: 85.00. The database has not heard about it yet.
3. **It writes, at commit.** When the method returns, Hibernate compares the object with what it read and sends `update accounts set balance=? … where id=?` with the new number. This is lesson 13's dirty checking.

The gap is between step 1 and step 3. The `update` carries a number that Java computed from an old read, and the database has no way to know that the number was computed from 125.00 while the row now says something else.

:::worked One interleaving that creates money
Give an order of T1's and T2's steps on Alice's row that ends with Alice at 140.00.

**Solution.** Let both read before either writes. Each row is one step; time runs down the table, and the last column is what the database holds after that step.

| Step | T1 (Alice → Bob 40.00) | T2 (Bob → Alice 15.00) | Alice's row |
|---|---|---|---|
| 1 | reads 125.00 | | 125.00 |
| 2 | | reads 125.00 | 125.00 |
| 3 | computes 85.00 | computes 140.00 | 125.00 |
| 4 | writes 85.00, commits | | 85.00 |
| 5 | | writes 140.00, commits | **140.00** |

T2's 140.00 was computed from the 125.00 it read at step 2, before T1 wrote, so step 5 erases T1's withdrawal. T1 still credited Bob with 40.00, so those 40.00 now exist twice: once in Bob's account and once, again, in Alice's.
:::

```diagram
{
  "figure": "16.3",
  "type": "panels",
  "width": 468,
  "columns": 3,
  "caption": "A lost update: both transfers read 125.00, and the second commit overwrites the first with a balance computed from a stale value.",
  "look": "Look at the crimson arrow in (c): T2 writes 140.00 straight over T1's 85.00, and nothing in the database objects.",
  "legend": [
    { "role": "backend", "label": "a transfer's own copy" },
    { "role": "infra", "label": "Alice's row in the database" }
  ],
  "panels": [
    { "title": "(a) both read", "spec": { "type": "boxes", "nodes": [
      { "id": "t1", "label": "T1", "sub": "read 125", "role": "backend", "x": 0, "y": 6, "w": 62, "h": 44 },
      { "id": "t2", "label": "T2", "sub": "read 125", "role": "backend", "x": 75, "y": 6, "w": 62, "h": 44 },
      { "id": "a", "label": "Alice", "sub": "125.00", "role": "infra", "mono": true, "x": 28, "y": 110, "w": 80, "h": 44 } ],
      "edges": [ { "from": "a", "to": "t1", "style": "muted" }, { "from": "a", "to": "t2", "style": "muted" } ] } },
    { "title": "(b) T1 commits", "spec": { "type": "boxes", "nodes": [
      { "id": "t1", "label": "T1", "sub": "85", "role": "backend", "x": 0, "y": 6, "w": 62, "h": 44 },
      { "id": "t2", "label": "T2", "sub": "140", "role": "backend", "x": 75, "y": 6, "w": 62, "h": 44 },
      { "id": "a", "label": "Alice", "sub": "85.00", "role": "infra", "mono": true, "x": 28, "y": 110, "w": 80, "h": 44 } ],
      "edges": [ { "from": "t1", "to": "a", "label": "85" } ] } },
    { "title": "(c) T2 commits", "spec": { "type": "boxes", "nodes": [
      { "id": "t1", "label": "T1", "sub": "done", "role": "backend", "x": 0, "y": 6, "w": 62, "h": 44 },
      { "id": "t2", "label": "T2", "sub": "140", "role": "backend", "x": 75, "y": 6, "w": 62, "h": 44 },
      { "id": "a", "label": "Alice", "sub": "140.00", "role": "infra", "mono": true, "x": 28, "y": 110, "w": 80, "h": 44 } ],
      "edges": [ { "from": "t2", "to": "a", "label": "140", "style": "accent" } ] } }
  ]
}
```

But why did the transaction not prevent this? Lesson 13's pencil-then-ink promise is about one officer: all of that officer's lines are inked together or none are. It says nothing about a second officer reading the same page while the first is still in pencil. What a transaction can see of other transactions' work is a separate setting.

:::jargon Isolation level
Lesson 13 parked the `ISOLATION_DEFAULT` you saw in its log; here it is. A transaction's **isolation level** says how much of other, unfinished transactions it can see, and `ISOLATION_DEFAULT` means "whatever the database's default is". H2's default, which its start-up log prints as `Isolation level: READ_COMMITTED`, means you only ever see ink: another officer's pencil marks are invisible to you. It does not stop two officers from reading the same ink and each writing over it. Stricter levels exist; you will not memorise them, and Ledger does not change the default. Look them up when you need them.
:::

:::keyidea A race lives between the read and the write
A transaction that writes a value it computed from an earlier read is betting that nobody wrote the same row in between. Making each transaction all-or-nothing does not win that bet. The cures in this lesson all work on that gap: either notice at write time that someone else got there first, or make the second officer wait before reading.
:::

:::yourturn How many endings are possible?
Shrink each transfer's work on Alice's row to two steps: T1 = R1 (read), W1 (write its read minus 40.00); T2 = R2, W2 (write its read plus 15.00). Each transfer keeps its own two steps in order. (a) How many orders of the four steps are possible? (b) What does Alice end with in each? (c) What fraction is correct?
---
(a) Choose which 2 of the 4 time slots belong to T1; T2 gets the other two: C(4, 2) = 6.

(b)

| Order | Alice ends with | Why |
|---|---|---|
| R1 W1 R2 W2 | 100.00 | T2 read T1's 85.00 |
| R2 W2 R1 W1 | 100.00 | T1 read T2's 140.00 |
| R1 R2 W1 W2 | 140.00 | T2 wrote last; T1's withdrawal lost |
| R2 R1 W1 W2 | 140.00 | the same |
| R1 R2 W2 W1 | 85.00 | T1 wrote last; Bob's 15.00 lost |
| R2 R1 W2 W1 | 85.00 | the same |

(c) 2 of 6, and they are exactly the two in which one transfer finishes before the other starts. A thread switch rarely lands inside the gap, which is why this bug passes every test that sends one request at a time.
:::

## What the course's race test saw

The test this lesson adds, `ConcurrentTransferTest`, makes the collision happen on purpose. It opens two fresh accounts, Race A and Race B, with 1000.00 each, then hands forty transfers to eight threads at once: twenty of 10.00 from A to B and twenty of 7.00 from B to A. If all forty succeed, A ends at 1000.00 − 200.00 + 140.00 = 940.00 and B at 1060.00. The test checks those numbers, that every transfer succeeded, and that the total is still 2000.00. (How the test starts its eight threads is ordinary Java concurrency, worth looking up only if you write such a test yourself.)

As it ships, the test does not compile against lesson 15's code, because it also checks the version number this lesson adds. To see the race, we ran it against lesson 15's code with that one check removed. Six runs:

| Run | Committed A→B / B→A | Failed | A should be | A was | B was | A + B |
|---|---|---|---|---|---|---|
| 1 | 10 / 10 | 20 | 970.00 | 984.00 | 1016.00 | 2000.00 |
| 2 | 10 / 10 | 20 | 970.00 | 1008.00 | 999.00 | 2007.00 |
| 3 | 13 / 7 | 20 | 919.00 | 984.00 | 1016.00 | 2000.00 |
| 4 | 15 / 5 | 20 | 885.00 | 977.00 | 1016.00 | 1993.00 |
| 5 | 11 / 10 | 19 | 960.00 | 977.00 | 1016.00 | 1993.00 |
| 6 | 20 / 1 | 19 | 807.00 | 967.00 | 1023.00 | 1990.00 |

Read it in two passes. First, the balances never match the transfers that committed: that is the lost update, many times over, creating 7.00 in run 2 and destroying 10.00 in run 6. Second, half the transfers did not commit at all; each failed with `Transaction N has been chosen as a deadlock victim`. That second problem has its own section below. Look also at the last column: runs 1 and 3 add up to exactly 2000.00 with both balances wrong. A correct total is necessary, and it proves nothing on its own.

## Two cures: notice afterwards, or make the other wait

There are two ways to close the gap between the read and the write, and they correspond to two habits an office could adopt.

The first habit: let both officers work, but have the page itself record whether it changed. When you ink, you check the page is still the one you read; if it is not, your work is refused and you start again. This **detects** the collision after the fact.

The second habit: whoever takes a page puts a "page in use" marker on it, and anyone else who wants that page waits at the desk until the marker is removed. This **prevents** the collision before anyone reads a stale value.

Databases offer both. The first is called **optimistic locking**, because it bets that collisions are rare and pays only when one happens. The second is **pessimistic locking**, because it assumes they happen and makes everyone queue. Ledger uses both, for different reasons, and the next two subsections take them one at a time.

### The version stamp: optimistic locking

Give every account row a version stamp: a counter that goes up by one each time the row is written. An officer remembers the stamp it read, and its write says, in effect, "set the balance to 85.00, **but only if** the stamp is still 3, and make it 4". If another officer wrote in between, the stamp is now 4, the condition is false, and the write changes nothing. The second officer finds out that it lost, instead of silently winning.

If you remember compare-and-swap from the same OS lecture ("write the new value only if the location still holds the expected one"), this is compare-and-swap on a database row, with the version number as the expected value.

In Ledger, two small additions give every account a stamp. A migration adds the column; you know migrations from lesson 12, the numbered alteration orders for the book's layout:

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V4__add_account_version.sql
-- V4: optimistic-locking version column. Hibernate bumps it on every UPDATE and refuses to overwrite a row
-- whose version changed underneath it (OptimisticLockingFailureException).
ALTER TABLE accounts ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
```

`DEFAULT 0` gives the rows that already exist, Alice's and Bob's from `V2`, a starting stamp. The entity gets the matching field, and one annotation tells Hibernate what the field is for:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java (excerpt)
import jakarta.persistence.Version;
// …
  @Column(name = "opened_at", nullable = false)
  private Instant openedAt;

  /** Optimistic lock: UPDATE ... WHERE id = ? AND version = ?; a mismatch means someone else wrote first. */
  @Version
  private Long version;
// …
  public Long getVersion() {
    return version;
  }
```

**`@Version`** is the whole mechanism. From now on, every update Hibernate sends for an account raises the stamp by one and carries the condition "only if the stamp is still the one I read". You never write that check yourself. The getter exists only because the race test reads the stamp.

What happens when the condition is false? After a write, the database reports how many rows it changed, and Hibernate checks that number. If it is 0, someone else wrote first: Hibernate throws, Spring reports it as `ObjectOptimisticLockingFailureException`, and because the exception is thrown inside the transaction, the whole transfer is rubbed out, both balances and both ledger rows.

:::worked The same collision, with stamps
Alice's row holds 125.00 with version 3. T1 and T2 both read it before either writes. Trace what the database does.

**Solution.**

| Step | T1 (Alice → Bob 40.00) | T2 (Bob → Alice 15.00) | Alice's row |
|---|---|---|---|
| 1 | reads 125.00, version 3 | | 125.00, v3 |
| 2 | | reads 125.00, version 3 | 125.00, v3 |
| 3 | `update … balance=85.00, version=4 where id=1 and version=3`: 1 row; commits | | 85.00, v4 |
| 4 | | `update … balance=140.00, version=4 where id=1 and version=3`: **0 rows** | 85.00, v4 |
| 5 | | exception; the whole of T2 rolls back | 85.00, v4 |

Alice ends at 85.00 and Bob at 90.00, exactly what the one transfer that committed should leave. No money was created. But T2, a perfectly good transfer, was refused, and Bob sees an error for something he did nothing wrong in.
:::

This is the state your copy of Ledger will be in halfway through the task, and it is worth seeing for real. With only the stamp added, the race test fails, and not on the balances:

```terminal
$ ./mvnw -q test -Dgroups=lesson-16 -Dsurefire.failIfNoSpecifiedTests=false
… (the tests' own log, then:)
[ERROR] Tests run: 2, Failures: 0, Errors: 1, Skipped: 0, Time elapsed: 2.043 s <<< FAILURE! -- in dev.ledger.transfer.ConcurrentTransferTest
[ERROR] dev.ledger.transfer.ConcurrentTransferTest.fortyRacingTransfersPreserveTheTotalAndAllSucceed -- Time elapsed: 0.022 s <<< ERROR!
java.util.concurrent.ExecutionException: org.springframework.orm.ObjectOptimisticLockingFailureException: Unexpected row count (expected row count 1 but was 0) [update accounts set balance=?,opened_at=?,owner_name=?,version=? where id=? and version=?] for entity [dev.ledger.account.Account with id '6']
```

Read the long line from the right. The `update` in square brackets is the guarded write, `and version=?` included. "Expected row count 1 but was 0" is step 4 of the trace. The test stops at the first refused transfer, so it never gets as far as comparing balances. When we made the test count refusals instead of stopping, four runs gave 7, 7, 8 and 6 successes out of 40; the other 33, 33, 32 and 34 were refused, and every balance matched the transfers that did commit. Optimistic locking made Ledger correct and, under this much contention, nearly useless.

:::trap A field without its column is not a version stamp
Add the `@Version` field and forget `V4`, and the server does not start at all. Lesson 12 set Hibernate to inspect the schema at start-up (`ddl-auto: validate`) rather than change it, so it finds a field with no `version` column and refuses, before any transfer runs. The field and the migration always come as a pair. When an assistant adds a field to an entity for you, check that it also wrote a new migration, a new `V` file rather than an edit of an old one.
:::

### The "page in use" marker: pessimistic locking

Now the other habit. An officer who intends to change a page takes it with a marker on it. A second officer who asks for the same page is made to wait at the desk, not refused, until the first has inked or rubbed out its work and left. Then the second officer reads the page, and what it reads is the first officer's finished result.

In the database, the marker is a **row lock**, and the way to take one is to read the row with `select … for update`. The lock is kept until the transaction that took it ends, by commit or by rollback; any other transaction that asks for the same row `for update` waits until then. The Jakarta Persistence specification, the standard that Hibernate implements, says it plainly:

:::docs https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#a2052
"Any such lock must be obtained immediately and retained until transaction T1 completes (commits or rolls back)." … "A lock with LockModeType.PESSIMISTIC_WRITE can be obtained on an entity instance to force serialization among transactions attempting to update the entity data."
:::

In Ledger, the repository from lesson 11 gets a second way to read an account, one that takes the marker:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java
package dev.ledger.account;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Spring Data writes the implementation at startup: CRUD from {@link JpaRepository}, plus any
 * method whose NAME follows the query grammar ({@code findBy} + property + keyword).
 */
public interface AccountRepository extends JpaRepository<Account, Long> {

  Optional<Account> findByOwnerNameIgnoreCase(String ownerName);

  /**
   * SELECT … FOR UPDATE: the row stays locked until the surrounding transaction ends, so a second
   * transfer touching the same account waits instead of reading a stale balance.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select a from Account a where a.id = :id")
  Optional<Account> findByIdForUpdate(@Param("id") Long id);
}
```

Read the new method in two parts. **`@Lock(LockModeType.PESSIMISTIC_WRITE)`** is the idea of this subsection: it makes this read a `select … for update`. The `@Query` line spells out which row to fetch; a query written out by hand is lesson 17's subject, so for now read it as "find the account with this id". The method's name is not special to Spring: the words "for update" in it are there to warn the next reader that calling it takes a lock.

```diagram
{
  "figure": "16.4",
  "type": "compare",
  "width": 468,
  "caption": "Optimistic locking lets the second transfer do all its work and then refuses its write; pessimistic locking stops it before it reads anything.",
  "look": "Look at where T2 stops on each side: on the left at its update, after the work is done; on the right at its select, before it could see a stale 125.00.",
  "legend": [
    { "role": "backend", "label": "T2's steps" },
    { "role": "failure", "label": "refused" },
    { "box": "accent", "label": "where T2 stops" }
  ],
  "left": { "title": "optimistic: a version stamp", "spec": { "type": "boxes", "nodes": [
    { "id": "r", "label": "select Alice", "sub": "125.00, version 3", "role": "backend", "mono": true, "x": 18, "y": 6, "w": 178, "h": 44 },
    { "id": "w", "label": "… where version=3", "sub": "T1 made it 4: 0 rows", "role": "failure", "mono": true, "x": 18, "y": 96, "w": 178, "h": 44, "accent": true } ],
    "edges": [ { "from": "r", "to": "w", "label": "compute 140" } ] } },
  "right": { "title": "pessimistic: a row lock", "spec": { "type": "boxes", "nodes": [
    { "id": "r", "label": "select Alice for update", "sub": "waits for T1", "role": "backend", "mono": true, "x": 18, "y": 6, "w": 178, "h": 44, "accent": true },
    { "id": "w", "label": "update Alice", "sub": "from 85.00 to 100.00", "role": "backend", "mono": true, "x": 18, "y": 96, "w": 178, "h": 44 } ],
    "edges": [ { "from": "r", "to": "w", "label": "reads 85" } ] } },
  "verdict": "Optimistic: never wrong, but the loser must retry. Pessimistic: nobody loses, but someone waits."
}
```

So why keep the version stamp, if the lock prevents the race? Because the lock protects only code that asks for it. The transfer path will read both accounts with `findByIdForUpdate`; a future feature that loads an account with plain `findById` and changes it would take no lock. The stamp is on every write to every account, whoever makes it. Under the locks it never fires, which is exactly what a second line of defence should do.

:::keyidea Prevent where you can, detect everywhere
Ledger's transfer prevents collisions with a row lock (`select … for update`): the second officer waits and then reads the finished result. Every account write also carries a version stamp (`@Version`), so any path that forgot to lock fails loudly instead of overwriting. A lock is a promise only the callers who ask for it keep; the stamp checks everyone.
:::

:::yourturn Let the database do the arithmetic
A colleague proposes skipping locks altogether and writing the withdrawal as one statement: `update accounts set balance = balance - :amount where id = :id`. (a) Can two such statements lose an update? (b) What happens to the rule in `Account.withdraw`, "a balance can never go below zero"?
---
(a) No. The database computes the new value from the row as it is at the moment of writing, and its own row lock makes the two updates take turns, so 125.00 − 40.00 + 15.00 always gives 100.00. There is no gap between a read in Java and a write, because there is no read in Java.

(b) It breaks. `withdraw` checks `balance.compareTo(amount)` against a value read earlier, which may be stale: two withdrawals of 60.00 from Alice's 100.00 could both pass the check and leave her at −20.00. To keep the rule you would have to move it into the statement (`… where id = :id and balance >= :amount`, then check how many rows changed), which takes the rule out of the `Account` class where lesson 15 put it. Locking keeps the rule in Java and makes the value it checks fresh.
:::

## Waiting creates a new danger: deadlock

The obvious way to use the lock in a transfer is to lock the sender's row, then the receiver's. We tried exactly that in the race test. Twenty-one of the forty transfers failed with `Transaction 6 has been chosen as a deadlock victim`, and in that run not one of the twenty A→B transfers committed.

Go back to the back office. T1 is Alice sending to Bob, so it puts its marker on Alice's page first and then asks for Bob's. T2 is Bob sending to Alice, so it puts its marker on Bob's page first and then asks for Alice's. Each officer now holds one page and waits for the page the other holds. Neither will ever let go, because each lets go only when it finishes, and neither can finish. That is a **deadlock**: a cycle of transactions, each waiting for a lock that the next one holds. The OS lecture's two people at a doorway, each politely waiting for the other, are the same shape.

The database watches for such cycles. When it finds one, it picks one transaction as the victim and rolls it back, so the other can go on; Spring reports the victim's failure as `CannotAcquireLockException`. That is also what killed half the transfers in lesson 15's runs above: even without `for update`, the database locks each row as it writes it and keeps that lock until commit, so two transfers in opposite directions could each hold one row and wait for the other. (That last explanation is our reading of the result; we did not trace the order in which Hibernate sent the two updates.)

The cure is a house rule, not a faster officer: **always take the pages in one fixed order**. Ledger takes the account with the smaller id first, whichever way the money flows. Alice's account has id 1 and Bob's id 2, so both T1 and T2 ask for Alice's page first. Whoever gets it also gets Bob's; the other waits at Alice's page while holding nothing, so there is nothing to wait on in a circle.

```diagram
{
  "figure": "16.5",
  "type": "panels",
  "width": 468,
  "caption": "Locking sender-then-receiver lets two opposite transfers each hold one row and wait for the other; locking the smaller id first makes them queue on the same first row.",
  "look": "Look at panel (b): T2 has no arrow to Bob's row, because it is still waiting for Alice's and so holds nothing anyone needs. In (a) the four arrows close a loop; in (b) the loop is open.",
  "legend": [
    { "role": "backend", "label": "a transfer" },
    { "role": "infra", "label": "an account row" },
    { "line": "primary", "label": "holds the lock" },
    { "line": "dashed", "label": "waits for the lock" }
  ],
  "panels": [
    { "title": "(a) sender first: a cycle", "spec": { "type": "boxes", "nodes": [
      { "id": "t1", "label": "T1", "sub": "Alice → Bob", "role": "backend", "x": 0, "y": 6, "w": 85, "h": 44 },
      { "id": "t2", "label": "T2", "sub": "Bob → Alice", "role": "backend", "x": 150, "y": 140, "w": 85, "h": 44 },
      { "id": "a", "label": "Alice", "sub": "id 1", "role": "infra", "x": 0, "y": 140, "w": 85, "h": 44 },
      { "id": "b", "label": "Bob", "sub": "id 2", "role": "infra", "x": 150, "y": 6, "w": 85, "h": 44 } ],
      "edges": [
        { "from": "t1", "to": "a", "label": "holds" },
        { "from": "t2", "to": "b", "label": "holds" },
        { "from": "t1", "to": "b", "style": "dashed", "label": "waits" },
        { "from": "t2", "to": "a", "style": "accent", "label": "waits" } ] } },
    { "title": "(b) smaller id first: a queue", "spec": { "type": "boxes", "nodes": [
      { "id": "t1", "label": "T1", "sub": "Alice → Bob", "role": "backend", "x": 0, "y": 6, "w": 85, "h": 44 },
      { "id": "t2", "label": "T2", "sub": "Bob → Alice", "role": "backend", "x": 150, "y": 140, "w": 85, "h": 44 },
      { "id": "a", "label": "Alice", "sub": "id 1", "role": "infra", "x": 0, "y": 140, "w": 85, "h": 44 },
      { "id": "b", "label": "Bob", "sub": "id 2", "role": "infra", "x": 150, "y": 6, "w": 85, "h": 44 } ],
      "edges": [
        { "from": "t1", "to": "a", "label": "holds" },
        { "from": "t1", "to": "b", "label": "holds" },
        { "from": "t2", "to": "a", "style": "dashed", "label": "waits" } ] } }
  ]
}
```

In code, the rule replaces the two `findById` lines of lesson 15's `TransferService.transfer`. Nothing else in the method changes:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java (excerpt: replaces lesson 15's two findById lines)
    // Lock both rows, ALWAYS in ascending id order. A→B and B→A then queue on the same first row
    // instead of each holding one lock and waiting for the other (the classic deadlock).
    Long firstId = Math.min(fromAccountId, toAccountId);
    Long secondId = Math.max(fromAccountId, toAccountId);
    Account first = accounts.findByIdForUpdate(firstId).orElseThrow(() -> new AccountNotFoundException(firstId));
    Account second = accounts.findByIdForUpdate(secondId).orElseThrow(() -> new AccountNotFoundException(secondId));
    Account from = firstId.equals(fromAccountId) ? first : second;
    Account to = from == first ? second : first;

    from.withdraw(amount); // throws InsufficientFundsException → whole transaction rolls back
    to.deposit(amount);
```

The first two lines pick the order: smaller id, then larger. The next two take the locks in that order, each with the same "or throw not found" that lesson 15 used. The last two lines only put the names back: whichever account has the sender's id becomes the sender again, and the other the receiver. The two lines that move the money are lesson 15's, untouched. All of the correctness came from how, and in what order, the two rows were read. Also change the class comment at the top of the file, which still says "(Lesson 16 adds locking so two transfers cannot race.)", to: "Both rows are locked (SELECT … FOR UPDATE) so transfers cannot race."

:::worked T1 and T2, with ordered locks
Alice has 125.00 (id 1), Bob 50.00 (id 2). T1 (Alice → Bob 40.00) and T2 (Bob → Alice 15.00) start together. Both lock id 1 first. Trace the locks and the balances.

**Solution.** Whoever reaches Alice's row first goes first; say T1. The other waits before it has read anything.

| Step | T1 (Alice → Bob 40.00) | T2 (Bob → Alice 15.00) | Alice | Bob |
|---|---|---|---|---|
| 1 | locks Alice: granted | asks for Alice: **waits** | 125.00, T1 holds | 50.00 |
| 2 | locks Bob: granted | waiting | T1 holds | T1 holds |
| 3 | Alice 85.00, Bob 90.00, two ledger rows, commits | waiting | 85.00, free | 90.00, free |
| 4 | done | Alice granted, **reads 85.00**; then Bob, reads 90.00 | T2 holds | T2 holds |
| 5 | | Bob 75.00, Alice 100.00, two ledger rows, commits | **100.00** | **75.00** |

Step 4 is the line that matters: T2 reads the balance T1 committed, never the stale 125.00 of Figure 16.3. The pair holds 175.00 after every step, and both transfers succeed.
:::

```diagram
{
  "figure": "16.6",
  "type": "timeline",
  "width": 468,
  "caption": "With ordered locks, the second transfer spends its waiting time before its first read, so it can only ever see the first transfer's committed result.",
  "look": "Look at the crimson segment: T2's wait ends exactly where T1's commit does, and T2's read of Alice's row comes after it.",
  "legend": [
    { "role": "backend", "label": "working, holding locks" },
    { "role": "neutral", "label": "waiting for Alice's row" }
  ],
  "rows": [
    { "label": "T1 Alice → Bob", "segments": [
      { "from": 0, "to": 1, "label": "lock Alice", "role": "backend" },
      { "from": 1, "to": 2, "label": "lock Bob", "role": "backend" },
      { "from": 2, "to": 3, "label": "commit", "role": "backend" } ] },
    { "label": "T2 Bob → Alice", "segments": [
      { "from": 0, "to": 3, "label": "waits for Alice", "role": "neutral", "accent": true },
      { "from": 3, "to": 4, "label": "lock both", "role": "backend" },
      { "from": 4, "to": 5, "label": "commit", "role": "backend" } ] }
  ],
  "ticks": [0, 1, 2, 3, 4, 5],
  "axis": "steps (one transfer ≈ 0.2 ms measured)"
}
```

:::yourturn Three accounts in a ring
Three transfers start together: T1 = Alice → Bob, T2 = Bob → Carol, T3 = Carol → Alice, with ids Alice 1, Bob 2, Carol 3. (a) With sender-first locking, show that all three can deadlock. (b) With smaller-id-first locking, which row does each transfer lock first? Can a cycle form?
---
(a) T1 holds Alice and waits for Bob; T2 holds Bob and waits for Carol; T3 holds Carol and waits for Alice. Each waits for the next: a cycle of length three.

(b) T1 locks Alice (1) then Bob (2); T2 locks Bob (2) then Carol (3); T3 locks Alice (1) then Carol (3). A cycle needs some transfer to hold a higher id while waiting for a lower one, and with ascending order nobody ever does that: every wait is for an id higher than anything the waiter holds. Waits can only point "upwards", so they can never close a loop. The argument works for any number of accounts.
:::

We ran the race test against all four versions of `TransferService` discussed so far. One representative run of each:

| Version | Committed / failed | Failure | A | A expected from what committed |
|---|---|---|---|---|
| lesson 15 (no locks) | 20 / 20 | deadlock victim | 984.00 | 970.00 |
| `@Version` only | 7 / 33 | `ObjectOptimisticLockingFailureException` | 1015.00 | 1015.00 |
| `for update`, sender first | 19 / 21 | deadlock victim | 1133.00 | 1133.00 |
| `for update`, smaller id first | **40 / 0** | none | **940.00** | 940.00 |

Only the last row is both correct and complete. The middle two are correct but refuse work; the first is neither.

:::tryit Lock in the wrong order on purpose
Do this after the task passes, so you have a green state to return to. Commit your work first (`git add -A && git commit -m "lesson 16"`). Then, in `TransferService`, replace the six ordered-locking lines with two that lock sender first:

```java
    Account from = accounts.findByIdForUpdate(fromAccountId).orElseThrow(() -> new AccountNotFoundException(fromAccountId));
    Account to = accounts.findByIdForUpdate(toAccountId).orElseThrow(() -> new AccountNotFoundException(toAccountId));
```

Run the lesson's test as in step 9 of the task. Afterwards, put your version back with `git checkout -- .` (it restores every file to your last commit).

**Predict first.** Does the race test fail on the balances or on an exception? Which exception? Does the second test, the one about the version stamp, still pass?

**Where to look.** While it runs, the log fills with warnings that say "Deadlock detected. The current transaction was rolled back." (25 of them in our run). At the end, the summary says one error out of two tests, and the first cause listed under the race test is `CannotAcquireLockException`; a few causes further down, H2 names the victim: "Transaction 2 has been chosen as a deadlock victim". It is an error, not a failed comparison: the test stops at the first transfer that threw. The version test runs its two transfers one after the other, so nothing races and it still passes.
:::

## How long the second officer waits

A waiting transaction cannot wait forever. H2 gives up after a **lock timeout**, 1000 milliseconds by default, and fails the waiting transaction. How long is that, seen from the code's side? We measured about 1.8 nanoseconds per pass of a trivial loop and about 207 microseconds per whole transfer, after the JVM had warmed up. Scale time so that one method call takes one second:

| What | Really | If a method call took 1 second |
|---|---|---|
| a method call | ~1 ns | 1 second |
| one whole transfer (measured) | ~0.2 ms | ~2.4 days |
| waiting behind 7 queued transfers | ~1.4 ms | ~17 days |
| H2's default lock timeout | 1 s | ~32 years |
| Ledger's `LOCK_TIMEOUT=10000` | 10 s | ~317 years |

The second row is the point. A single lock wait already lasts days on the code's own scale, so a transfer that queues behind a slow one is normal, not an emergency, and the default timeout is far from being reached on a laptop. Ledger raises it to ten seconds anyway, as headroom for a slow, busy build machine or a server paused in a debugger. The race test also passed with H2's default when we tried it; the setting is insurance.

The setting goes on the end of the database address, the long `url` in the settings file that lesson 11 introduced, where H2 reads its options:

:::docs https://www.h2database.com/html/commands.html#set_lock_timeout
"Sets the lock timeout (in milliseconds) for the current session. The default value for this setting is 1000 (one second)." … "This setting can be appended to the database URL: jdbc:h2:./test;LOCK_TIMEOUT=10000"
:::

Ledger has two such addresses: the server's, in `ledger-app`, and the one `ledger-core`'s own tests use. Both get `;LOCK_TIMEOUT=10000`, so the server and the tests behave the same.

:::yourturn Check the scale
(a) Verify the "~2.4 days" and "~32 years" rows. (b) If the 40 racing transfers were served strictly one at a time at 207 µs each, how long would the last one wait, really and on the scale?
---
(a) 0.207 ms ÷ 1 ns = 207,000, and 207,000 s ÷ 86,400 s per day ≈ 2.4 days. 1 s ÷ 1 ns = 10⁹, and 10⁹ s ÷ (365.25 × 86,400 ≈ 3.16 × 10⁷ s per year) ≈ 31.7 years.

(b) Behind 39 others: 39 × 207 µs ≈ 8.1 ms really, about 0.8% of the default timeout; on the scale, 8.07 × 10⁶ s ≈ 93 days. Real waits are shorter still: only transfers touching the same two accounts queue, and only eight threads run at once.
:::

### A lock lasts as long as its transaction

One more fact decides whether the lock protects anything: the database releases a row lock when the transaction that took it ends. In `TransferService.transfer`, that transaction is the one `@Transactional` opens, the annotation lesson 13 introduced and lesson 15 put on the transfer method, so both locks are held from the two `findByIdForUpdate` calls, through `withdraw`, `deposit` and the two ledger rows, until commit. That is exactly the stretch that must not be interleaved: the officer's whole pencil-and-ink job.

```diagram
{
  "figure": "16.7",
  "type": "timeline",
  "width": 468,
  "caption": "A row lock lasts exactly as long as the transaction that took it, so the same read protects a whole transfer inside one, and nothing outside one.",
  "look": "Look at the second row: with no transaction around the call, there is nothing for the lock to last until, and everything done with the account afterwards is unprotected.",
  "legend": [
    { "role": "backend", "label": "row lock held" },
    { "role": "neutral", "label": "working without a lock" }
  ],
  "rows": [
    { "label": "inside transfer()", "segments": [
      { "from": 0, "to": 1, "label": "lock both", "role": "backend" },
      { "from": 1, "to": 3, "label": "withdraw, deposit, rows", "role": "backend" },
      { "from": 3, "to": 4, "label": "commit", "role": "backend" } ] },
    { "label": "no transaction", "segments": [
      { "from": 0, "to": 1, "label": "for update", "role": "backend" },
      { "from": 1, "to": 4, "label": "nothing held", "role": "neutral", "accent": true } ] }
  ],
  "ticks": [0, 1, 2, 3, 4],
  "axis": "time →"
}
```

:::trap A lock outside a transaction is not a lock
`findByIdForUpdate` locks until the transaction around it ends, so it needs one. The methods a repository inherits, such as `findById`, bring a short transaction of their own; a method with a written-out query like this one does not ("Declared query methods (including default methods) do not get any transaction configuration applied by default", say the Spring Data docs). Called with no `@Transactional` around it, Spring refuses to run it: in a throwaway test at the solution, `findById(1L)` worked and `findByIdForUpdate(1L)` threw `InvalidDataAccessApiUsageException: No active transaction`. Ledger calls it only inside `TransferService.transfer`. If you ever see that exception, the fix is the transaction around the caller, never a call without the lock.
:::

:::trap `synchronized` is not a database lock
Ask an assistant to "make transfers thread-safe" and a common first answer marks the service method `synchronized`, Java's own lock that lets one thread at a time into a method. In Ledger that looks right and is not, for two reasons. The transaction commits after the method returns (lesson 13's door assistant commits on the way out), so the Java lock is released before the ink is dry, and the next thread can read the old balance in that gap. And a Java lock lives in one running program: a second copy of the server, which any real bank runs, shares the database but not the lock. The lock belongs where the data is. When you review such an answer, look for `findByIdForUpdate` (or another `for update` read), both rows, a fixed order, and no `synchronized`.
:::

## Your task

:::recipe Make transfers safe when they collide
Work in `practice/` with the IDE tab's terminal.

1. Start the lesson: press **Start lesson** in the Build tab's Task tab. It adds the race test, `ledger-app/src/test/java/dev/ledger/transfer/ConcurrentTransferTest.java`, and loosens lesson 12's migration test so that a fifth column on `accounts` is allowed. Read the race test; never edit it. Until step 4, the build does not compile, because the test calls `Account.getVersion()`.

2. Move into the server folder, where every command below runs:

   ```bash
   cd apps/ledger-api
   ```

3. Create `ledger-core/src/main/resources/db/migration/V4__add_account_version.sql` with the three lines of the `V4` listing above. This adds the version stamp's column.

4. In `ledger-core/src/main/java/dev/ledger/account/Account.java`, add the `@Version private Long version;` field after `openedAt`, the `getVersion()` getter at the end of the class, and `import jakarta.persistence.Version;` with the other imports (the `Account` excerpt above). This tells Hibernate to stamp and check every account write.

5. Run the lesson's test (`-Dgroups=lesson-16` picks only this lesson's tests. The last flag matters only when tests are picked by name with `-Dtest`; a module with no test in the group already passes with zero tests run. It is there because the course's check runs the same command):

   ```bash
   ./mvnw -q test -Dgroups=lesson-16 -Dsurefire.failIfNoSpecifiedTests=false
   ```

   The tests print Spring's start-up log first (`-q` silences Maven, not the tests). At the end, expect `Tests run: 2, Failures: 0, Errors: 1` and an `ObjectOptimisticLockingFailureException`, as in the section on the version stamp: the stamp catches the collisions, and the refused transfers fail the test.

6. Replace `ledger-core/src/main/java/dev/ledger/account/AccountRepository.java` with the full listing above. This adds `findByIdForUpdate`, the read that takes a row lock.

7. In `ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`, replace the two lines that begin `Account from = accounts.findById(` and `Account to = accounts.findById(` with the ordered-locking block above (from the comment down to `Account to = from == first ? second : first;`), and update the class comment as the text says. This locks both rows, smaller id first.

8. Add `;LOCK_TIMEOUT=10000` to the end of the datasource `url` in both settings files. Each line should then end like this:

   ```yaml
   # ledger-app/src/main/resources/application.yaml
       url: jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000
   # ledger-core/src/test/resources/application.yaml
       url: jdbc:h2:mem:ledger-core-${random.uuid};MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;LOCK_TIMEOUT=10000
   ```

   This lets a waiting transfer wait up to ten seconds instead of one.

9. Run the test from step 5 again, two or three times. Expect the tests' log (a Spring banner, then one `ReferenceGenerator ready` line per transfer, from threads named `pool-3-thread-1` to `pool-3-thread-8`) and no `[ERROR]` line at the end: forty transfers, all committed, A at 940.00 and B at 1060.00, the version up by exactly 2 after two transfers. A race-free version passes every run.

10. Press **Check my work** at the top of the lesson. The checks look for the migration, `@Version`, the `@Lock` on `findByIdForUpdate`, an ordering in `TransferService` and both `LOCK_TIMEOUT` settings, then run the race test. (From a terminal in the course folder: `npm run check -- 16`.)
:::

## Takeaways

1. Two transactions that each read a row, compute a new value in Java and write it back can lose an update, even though each is all-or-nothing: the race lives in the gap between the read and the write, and it hides from every test that sends one request at a time.
2. Optimistic locking (`@Version`) detects a stale write and refuses it, so nothing is wrong but the loser must retry; pessimistic locking (`select … for update`, `@Lock(PESSIMISTIC_WRITE)`) makes the second transaction wait before it reads, and the lock lasts exactly as long as the transaction that took it. Ledger prevents with the lock and detects with the stamp.
3. Locks taken in different orders by different transactions can deadlock; taking them in one global order, smaller account id first, makes a cycle impossible, and a generous lock timeout lets the queue drain.

## Suggested reading

- [Spring Data JPA — Locking](https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html): one short page on `@Lock` on repository methods; read it now, it will make sense.
- [Jakarta Persistence 3.2, §3.5 Locking and concurrency](https://jakarta.ee/specifications/persistence/3.2/jakarta-persistence-spec-3.2.html#a2052): the standard's own words on version attributes and the pessimistic lock modes; skim for the two quotes above.
- [H2 — SET LOCK_TIMEOUT](https://www.h2database.com/html/commands.html#set_lock_timeout): the default and how to put it on the database address.
- [Spring Framework — Using @Transactional](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html): the table of `@Transactional` settings, including `isolation`; lookup material, not reading for today.
