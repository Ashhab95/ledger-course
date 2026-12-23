---
id: "13"
slug: "13-deposits-transactions-money"
title: "A deposit is two writes: the journal, a transaction, @Transactional and the proxy"
phase: 2
minutes: 75
format: 3
concepts:
  - { name: "Spring Framework — Understanding declarative transactions", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html" }
  - { name: "Spring Framework — Using @Transactional", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html" }
  - { name: "Spring Framework — Rolling back a declarative transaction", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html" }
  - { name: "Spring Boot — Testing Spring Boot applications (test slices)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V3__create_transactions.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionType.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java"
prereqs: ["05", "07", "12"]
figures: 6
deferred:
  - { what: "why the money columns keep four decimals, one rounding rule for every amount (the `Money` class), and why a `double` could not do this job", where: "lesson 14" }
  - { what: "money in a reply as a JSON string (`\"125.00\"`) instead of a JSON number", where: "lesson 14" }
  - { what: "the deposit endpoint `POST /api/accounts/{id}/deposits`, the window that lets a customer call `deposit` over HTTP", where: "lesson 14" }
  - { what: "propagation: what happens when a transactional method calls another transactional method (the `PROPAGATION_REQUIRED` in the log)", where: "lesson 15" }
  - { what: "isolation (the `ISOLATION_DEFAULT` in the log): what one transaction can see of another's pencil, and two deposits into the same account at the same moment", where: "lesson 16" }
  - { what: "`findByAccountIdOrderByOccurredAtDesc`: reading an account's history, newest first, a page at a time", where: "lesson 17" }
---

After lesson 12, Ledger keeps its accounts in a real database whose layout Flyway builds at start-up: Alice has 100.00 and Bob has 50.00. You can list accounts and open new ones, but no amount has ever changed. This lesson adds the first operation that moves money, a deposit, as a method of the service: `deposit(1, 25.00)` raises Alice's balance to 125.00 and writes a line in the bank's records saying why. That one deposit is the example for the whole lesson. It looks like one line of arithmetic, and it turns out to need one big idea, the transaction: two writes that must happen together or not at all. A customer cannot call the method from outside yet; the window for it, an HTTP endpoint, is lesson 14's, together with the rules for writing money exactly.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "builtThrough": "13",
  "figure": "13.1",
  "caption": "The work of this lesson sits in the service, where the bank's rules are applied and where the two writes of a deposit can be tied together.",
  "look": "Look at the crimson service box: it is the one place that can tie the two writes of a deposit together. The repository and the database below it do exactly what they are told, one request at a time."
}
```

Figure 13.1 is lesson 00's click path. In the bank branch, the service is the officer: the member of staff who applies the bank's rules and gives the archivist (the repository, lesson 11) his instructions. Everything in this lesson happens at the officer's desk and below it. The controller above him gets nothing new today; in this lesson the one who asks the officer for a deposit is a test.

## A deposit is two writes

A bank never just changes a number. If Alice's balance goes from 100.00 to 125.00, somebody will one day ask why, and the bank must be able to answer line by line. So a bank keeps a **ledger**: a journal with one line per movement of money, in the order the movements happened. Every balance can then be explained by adding up its lines.

In the branch picture, the ledger book in the back room has two parts. One part holds a line per account with its current balance; that is the `accounts` table you already have. The other part is the journal, and Ledger does not have it yet. A deposit therefore changes the book in two places: Alice's balance line gets a new figure, and the journal gets a new line that says "deposit, 25.00, balance afterwards 125.00".

```diagram
{
  "figure": "13.2",
  "type": "panels",
  "width": 468,
  "caption": "One deposit of 25.00 changes Alice's balance and adds one journal line, and both describe the same event.",
  "look": "Look at the two boxes in (b). If only the top one changed, the book would show 125.00 with no line explaining it; if only the bottom one changed, a journal line would describe a balance that never moved.",
  "legend": [
    { "role": "infra", "label": "a table in the database" },
    { "box": "dashed", "label": "no row yet" },
    { "box": "accent", "label": "the new journal line" }
  ],
  "panels": [
    { "title": "(a) before the deposit", "spec": { "type": "boxes", "nodes": [
      { "id": "acc", "label": "accounts · id 1", "sub": "Alice · 100.0000", "role": "infra", "mono": true, "x": 4, "y": 6, "w": 210, "h": 44 },
      { "id": "tx", "label": "transactions", "sub": "no rows", "role": "infra", "mono": true, "dashed": true, "x": 4, "y": 76, "w": 210, "h": 44 } ] } },
    { "title": "(b) after the 25.00 deposit", "spec": { "type": "boxes", "nodes": [
      { "id": "acc", "label": "accounts · id 1", "sub": "Alice · 125.0000", "role": "infra", "mono": true, "x": 4, "y": 6, "w": 210, "h": 44 },
      { "id": "tx", "label": "transactions · id 1", "sub": "DEPOSIT 25.0000 → 125.0000", "role": "infra", "mono": true, "accent": true, "x": 4, "y": 76, "w": 210, "h": 44 } ] } }
  ]
}
```

(The four digits after the point are not a typo. The balance column that lessons 11 and 12 created, `NUMERIC(19, 4)`, keeps four decimal places, and the database pads every amount to four. Why four, and why money needs such care at all, is lesson 14's subject; here it is enough that the column holds exact decimal digits.)

### The journal: a new table and a new index card

The journal is a new table, `transactions`, and it arrives the way lesson 12 taught every change to the book's layout arrives: as the next numbered alteration order, number 3, in a new file, never as an edit to the first two.

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V3__create_transactions.sql
-- V3: the ledger. Every balance change gets a row here; rows are never updated.
CREATE TABLE transactions (
    id            BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    account_id    BIGINT                      NOT NULL REFERENCES accounts (id),
    type          VARCHAR(20)                 NOT NULL,
    amount        NUMERIC(19, 4)              NOT NULL,
    balance_after NUMERIC(19, 4)              NOT NULL,
    occurred_at   TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    reference     VARCHAR(40)                 NOT NULL
);
```

Read it as a list of columns, not as SQL to memorise; the type syntax is lookup.

| Column | Holds |
|---|---|
| `account_id` | which account the line belongs to; `REFERENCES accounts (id)` makes the database refuse a line for an account that does not exist |
| `type` | what kind of movement: `DEPOSIT` today, the two kinds of transfer in lesson 15 |
| `amount` | how much moved |
| `balance_after` | the account's balance once this line was applied, so a statement can print it without adding up all the earlier lines |
| `occurred_at` | when |
| `reference` | a short code such as `DEP-A29B418C` that a customer can quote on the phone |

Journal lines are **append-only**: once written, a line is never changed. A mistake is corrected by a new line that undoes it, the way an accountant never rubs out a line in a real ledger. That rule is a decision of the bank, not something SQL enforces, and Ledger's code simply never updates a row of this table.

Each row needs a Java object to stand for it: in lesson 11's words, an index card that the archivist holds for one line of the book, an entity. The new card, `Transaction`, is built exactly like lesson 11's account card, with different fields. Here they are (the whole file is in Your task):

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java (excerpt)
@Entity
@Table(name = "transactions")
public class Transaction {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "account_id", nullable = false)
  private Long accountId;

  @Enumerated(EnumType.STRING)                    // store "DEPOSIT", not 0
  @Column(nullable = false, length = 20)
  private TransactionType type;

  @Column(nullable = false, precision = 19, scale = 4)
  private BigDecimal amount;
  // … balanceAfter, occurredAt and reference, the same way
```

One annotation is new. `TransactionType` is a Java enum with three values, one for a deposit and one for each side of a transfer (lesson 15).

The annotation `@Enumerated(EnumType.STRING)` tells Hibernate to store the value's name, the text `DEPOSIT`, in the `type` column. Without it Hibernate stores the value's position in the enum, 0 for `DEPOSIT`; then anyone who later inserts a new value at the top of the enum silently changes the meaning of every old row. The book should stay readable by a human with a SQL prompt, and names are.

The archivist for the new cards is a one-line repository interface, as in lesson 11: `TransactionRepository extends JpaRepository<Transaction, Long>`. It also declares one finder that lesson 17 uses for the account history; you copy it now and lesson 17 explains it.

### The account card learns to take a deposit

The other half of a deposit happens on Alice's existing card. `Account` gains one method, and it is the only method that may raise a balance, so no other code can set the field to an arbitrary value:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java (new method)
  /** The entity owns its arithmetic: nobody outside can set an arbitrary balance. */
  public void deposit(BigDecimal amount) {
    if (amount == null || amount.signum() <= 0) {        // signum(): -1, 0 or 1, the sign of the number
      throw new IllegalArgumentException("deposit amount must be positive: " + amount);
    }
    this.balance = this.balance.add(amount);              // 100.0000 + 25.00 = 125.0000, exactly
  }
```

The balance is a `BigDecimal`, lesson 11's exact decimal number, and `add` returns a new one; nothing is rounded. A deposit of zero or less is refused with an exception, and this lesson's test checks that a refused deposit leaves the balance untouched.

Be honest about what this method does not yet decide. It adds whatever amount it is given, with however many decimals it has. A bank needs one agreed rule for how many decimals an amount keeps and how to round, and lesson 14 changes two lines of this method to go through such a rule. The arithmetic itself is already exact.

### Between the two writes, anything can fail

Now the problem. In Java, the deposit is two steps one after the other: change Alice's balance, then save a journal line. Between them, and during the second, anything can go wrong. The journal insert can be refused by the database (a value too long for its column), the disk can be full, the program can be stopped. Here is what the book would hold if the program stopped at each point, with nothing more than what you know so far:

| The program stops… | `accounts` says | `transactions` holds | Is the book right? |
|---|---|---|---|
| before anything | 100.00 | nothing | yes |
| after the balance write, before the journal write | 125.00 | nothing | **no**: 25.00 appeared from nowhere |
| after both writes | 125.00 | one DEPOSIT line | yes |

The middle row is the whole problem. A deposit that has half happened is worse than one that never happened, because nobody can tell from the book what went wrong. What the bank needs is a way to say: these two writes are one piece of work; either both reach the book, or neither does.

## Pencil first, then ink: what a transaction is

Picture the officer at work on Alice's deposit. He does not write in the ledger book with a pen. He works in pencil: every change the job needs is pencilled into the book, and while it is only pencil, nobody else in the branch treats it as real. When the job is finished he does one of two things. Either he inks every pencilled line at once, and from that moment everyone sees all of them; or something went wrong, and he rubs every pencilled line out, and the book is exactly as it was before he started. There is never a moment when some of the job's lines are in ink and others are not.

A database does exactly this, and it calls the job a **transaction**: a group of changes that the database applies as one unit.

Making all of them permanent and visible is called **commit** (inking); throwing all of them away, as if they had never been sent, is called **rollback** (rubbing out). The database keeps the uncommitted changes private to the connection that made them, and it guarantees that a commit applies all of them or none, even if the machine loses power halfway.

If you have used Python's sqlite3 module, you have met this already: the changes you make are not saved until you call the connection's `commit()`, and its `rollback()` throws them away. SQLAlchemy's session works the same way. The idea is old and belongs to the database, not to Spring.

```diagram
{
  "figure": "13.3",
  "type": "panels",
  "width": 468,
  "columns": 3,
  "caption": "During a transaction the deposit's two changes exist only in pencil; a commit inks both at once, and a rollback rubs both out.",
  "look": "Look at panel (c): after a rollback the book is identical to the book before the deposit began. There is no panel in which only one of the two lines is in ink.",
  "legend": [
    { "box": "dashed", "label": "pencil: not yet real" },
    { "role": "infra", "label": "ink: committed" },
    { "role": "failure", "label": "rubbed out" }
  ],
  "panels": [
    { "title": "(a) during the job", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "Alice", "sub": "125.00 in pencil", "role": "neutral", "dashed": true, "x": 4, "y": 6, "w": 136, "h": 44 },
      { "id": "t", "label": "journal", "sub": "DEPOSIT in pencil", "role": "neutral", "dashed": true, "x": 4, "y": 76, "w": 136, "h": 44 } ] } },
    { "title": "(b) commit", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "Alice", "sub": "125.00", "role": "infra", "x": 4, "y": 6, "w": 136, "h": 44, "accent": true },
      { "id": "t", "label": "journal", "sub": "one DEPOSIT line", "role": "infra", "x": 4, "y": 76, "w": 136, "h": 44 } ] } },
    { "title": "(c) rollback", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "Alice", "sub": "100.00", "role": "infra", "x": 4, "y": 6, "w": 136, "h": 44 },
      { "id": "t", "label": "journal", "sub": "no line", "role": "failure", "x": 4, "y": 76, "w": 136, "h": 44, "accent": true } ] } }
  ]
}
```

:::keyidea A transaction is all or nothing
A transaction groups changes to the database so that they are committed together or rolled back together. While it is open, its changes are pencil: private and undoable. A deposit is correct only if its balance change and its journal line are in the same transaction.
:::

Where the picture stops fitting: the officer himself can read his own pencil, and so can a transaction; what other transactions see of it, and when, is a question with several possible answers, called isolation. It matters the moment two deposits touch Alice's line at the same instant, which is lesson 16's subject.

This also settles what lesson 11 parked about its slice test: `@DataJpaTest` "undoes each test's changes when the test ends". It runs each test method inside one transaction and, when the method finishes, rolls it back instead of committing. Every row the test wrote was pencil, so the next test starts from the same book.

The database provides the pencil and the ink, but somebody must say where a job begins and where it ends. In Ledger the natural answer is "one service method is one job": a deposit begins when the officer starts `deposit` and ends when he returns. The next section shows how Spring lets you say exactly that.

## `@Transactional`: one annotation marks the job

You could open and close the transaction by hand in every service method. Written out, the shape is always the same:

```java the shape of a transaction by hand (not Ledger's code)
begin a transaction
try {
  … the method's work: change the balance, save the journal line …
  commit
} catch (RuntimeException e) {
  rollback
  throw e;
}
```

Every method that writes would repeat these lines around its own few lines of real work, and forgetting the rollback in one of them is exactly the half-written book of the previous section. So Spring offers to write the shape for you. You put one annotation on the method, `@Transactional`, and Spring wraps every call to it in begin, then commit if the method returns normally, or rollback if it throws.

Here is the deposit as it goes into `AccountService`. The service gains a second archivist, `TransactionRepository`, through its constructor, the way lesson 04 taught every collaborator to arrive:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java (new parts)
  private final AccountRepository repository;
  private final TransactionRepository transactions;      // the journal's archivist
  private final Clock clock;

  public AccountService(AccountRepository repository, TransactionRepository transactions, Clock clock) {
    this.repository = repository;
    this.transactions = transactions;
    this.clock = clock;
  }

  @Transactional
  public Transaction deposit(Long accountId, BigDecimal amount) {
    Account account = getAccount(accountId);              // fetch Alice's card (an exception if there is none)
    account.deposit(amount);                              // change the card: 100.00 → 125.00
    Transaction entry = Transaction.deposit(accountId, amount, account.getBalance(), Instant.now(clock), nextReference("DEP"));
    return transactions.save(entry);                      // write the journal line
  }

  private static String nextReference(String prefix) {
    return prefix + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
  }
```

Read `deposit` as three sentences: fetch Alice's card, change it, write a journal line. The fetch is lesson 07's `getAccount`, which throws for an unknown id.

The third sentence builds the journal line with a small helper on the entity, `Transaction.deposit(...)`, which fills in the type DEPOSIT. The reference comes from `nextReference`, which makes a code such as DEP-A29B418C from a random UUID.

The import for the annotation matters, and a trap in the section "The door only works from outside" says why: it must be Spring's own `@Transactional`.

The rule Spring applies is short. If the method returns, commit. If a **RuntimeException** (an unchecked exception, lesson 07: one that a method need not declare in its signature) escapes the method, roll back and let the exception carry on. In the deposit, if saving the journal line throws, the exception passes out of `deposit`, Spring rolls back, and the balance change is rubbed out with everything else.

The same holds for the exception that `Account.deposit` throws for an amount of zero or less, an `IllegalArgumentException`, which is unchecked too: a refused deposit rolls back like any other failure.

### Who opens the transaction: the door assistant

Your `deposit` method contains no begin and no commit, so who runs them? Not your method. Recall lesson 04: the branch manager, Spring's container, hires every member of staff and hands each one the colleagues they need. When the manager hires an officer whose job description has `@Transactional` on it, he does one more thing: he posts an assistant at the officer's door. Every colleague who asks for "the officer" is handed the door assistant instead, and does not notice, because the assistant answers to exactly the same requests. When a request arrives, the assistant opens a pencil session, passes the request through the door to the real officer, waits, and on the way out either inks everything or rubs it out.

In Spring's words the assistant is a **proxy**, the same kind of generated object as the repository Spring Data made for you in lesson 11: the container generates it at start-up, with the same methods as your class, and it holds your real object and wraps each call to it. Whoever has `AccountService` injected, a controller or this lesson's test, holds the proxy, not your object.

You can see it: we asked the application for the class of the `AccountService` it injects, and it printed `dev.ledger.account.AccountService$$SpringCGLIB$$0`, a class nobody wrote. (CGLIB is the library Spring uses to generate it; the name is lookup.)

```diagram
{
  "figure": "13.4",
  "type": "boxes",
  "width": 468,
  "caption": "The caller holds the proxy, not your service: the proxy opens the transaction, calls your method, and commits or rolls back when the method ends.",
  "look": "Look at which box talks to the database about the transaction: the proxy, not `AccountService`. Your method only does the work; the begin and the commit happen around it.",
  "legend": [
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" }
  ],
  "nodes": [
    { "id": "c", "label": "the caller", "sub": "today the test", "role": "backend", "x": 0, "y": 0, "w": 160, "h": 44 },
    { "id": "p", "label": "AccountService proxy", "sub": "the door assistant", "role": "backend", "x": 0, "y": 140, "w": 160, "h": 48, "accent": true },
    { "id": "s", "label": "AccountService", "sub": "your deposit()", "role": "backend", "mono": true, "x": 0, "y": 290, "w": 160, "h": 48 },
    { "id": "db", "label": "H2", "sub": "pencil and ink", "role": "infra", "x": 330, "y": 140, "w": 130, "h": 48 }
  ],
  "edges": [
    { "from": "c", "to": "p", "label": "deposit(1, 25.00)", "mono": true, "step": 1 },
    { "from": "p", "to": "db", "label": "begin", "step": 2 },
    { "from": "p", "to": "s", "label": "real call", "step": 3 },
    { "from": "p", "to": "db", "label": "commit or rollback", "step": 4, "curve": 40 }
  ]
}
```

In Python terms, `@Transactional` resembles a decorator that wraps the function in `with session.begin():`. The difference is the one lesson 01 pointed out for annotations: the annotation does nothing by itself. It is a label that the container reads when it builds the bean, and the wrapping lives in the proxy the container builds. That difference has a consequence, and a later section is about it.

:::keyidea The transaction is opened at the door, around your method
`@Transactional` asks Spring to put a proxy in front of your bean. Every call that comes in through the proxy runs inside a transaction: commit when the method returns, rollback when a RuntimeException escapes. Your method's body never begins or commits anything.
:::

## When the balance reaches the book

Look again at `deposit`. It changes Alice's card with `account.deposit(amount)` and never calls `repository.save(account)`. Yet afterwards the `accounts` table says 125.0000. Who wrote it?

The archivist did, at inking time, from the desk of lesson 11. During one transaction every card he hands out stays on his desk, together with a copy of what the card said when he handed it over. Hibernate calls a card on the desk a **managed** entity.

Just before the commit he compares each card with its copy, and for every card that changed he writes the new values into the book. That comparison is called **dirty checking**: a card that no longer matches its copy is "dirty", and the dirty ones are the ones written. Writing the pending changes out is the flush, the same word as the flush call in lesson 11's test.

We ran this lesson's test with Hibernate's SQL log switched on and Spring's transaction log at debug (the Try it below shows how). For one deposit, the lines arrived in this order (timestamps cut):

```terminal
Creating new transaction with name [dev.ledger.account.AccountService.deposit]: PROPAGATION_REQUIRED,ISOLATION_DEFAULT
Hibernate: select a1_0.id,a1_0.balance,a1_0.opened_at,a1_0.owner_name from accounts a1_0 where a1_0.id=?
Hibernate: insert into transactions (account_id,amount,balance_after,occurred_at,reference,type,id) values (?,?,?,?,?,?,default)
Initiating transaction commit
Hibernate: update accounts set balance=?,opened_at=?,owner_name=? where id=?
```

The first line is the door assistant at work: the proxy opening a transaction named after your method. Its two capitalised words are settings parked for lessons 15 and 16. The update comes last, after the commit has begun, although the Java line that changed the balance came first: that is the flush. The insert goes out as soon as the journal line is saved, because the database itself picks the new row's id (the IDENTITY in the V3 file) and Hibernate must send the row to learn it.

```diagram
{
  "figure": "13.5",
  "type": "sequence",
  "width": 468,
  "caption": "One deposit, as logged: the select and the insert happen inside your method, and the balance update is sent by the proxy's commit after your method has returned.",
  "look": "Look at message 5: the `update` comes from the proxy, at commit time, not from the line of Java that changed the balance. If anything had thrown before message 5, the database would never have heard about 125.00.",
  "legend": [
    { "role": "neutral", "label": "the caller" },
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "cli", "label": "test", "role": "neutral" },
    { "id": "px", "label": "proxy", "sub": "the door", "role": "backend" },
    { "id": "svc", "label": "Service", "sub": "deposit()", "role": "backend" },
    { "id": "db", "label": "H2", "role": "infra" }
  ],
  "messages": [
    { "from": "cli", "to": "px", "label": "deposit(1, 25.00)", "mono": true, "step": 1 },
    { "from": "px", "to": "svc", "label": "begin, call", "step": 2 },
    { "from": "svc", "to": "db", "label": "select", "mono": true, "step": 3 },
    { "from": "svc", "to": "db", "label": "insert", "mono": true, "step": 4 },
    { "from": "px", "to": "db", "label": "update · commit", "mono": true, "style": "accent", "step": 5 },
    { "from": "px", "to": "cli", "label": "the Transaction", "style": "dashed", "step": 6 }
  ],
  "activations": [{ "actor": "svc", "from": 1, "to": 3 }],
  "notes": [{ "over": ["svc", "db"], "after": 3, "text": "125.0000 only on the card" }]
}
```

:::worked Alice's 25.00, statement by statement
Alice has 100.00. Trace the SQL sent and what is committed in both tables during `deposit(1, 25.00)`. Then do it again for the case where `transactions.save` throws.

**Solution.** Follow the card; the book learns only what is flushed and committed.

| Step | Java | SQL sent | `accounts` committed | `transactions` committed |
|---|---|---|---|---|
| 1 | the proxy begins the transaction | none | 100.0000 | none |
| 2 | `getAccount(1)` | `select … where a1_0.id=?` | 100.0000 | none |
| 3 | `account.deposit(25.00)` | none: only the card says 125.0000 | 100.0000 | none |
| 4 | `transactions.save(entry)` | `insert into transactions …` | 100.0000 | none (the row is pencil) |
| 5 | method returns; the proxy flushes and commits | `update accounts set balance=? …`, then commit | **125.0000** | **one line** |

If step 4 throws, the exception passes out through the proxy, which rolls back instead of committing; the pencilled insert is rubbed out and step 5 never happens. This lesson's own test does exactly that to a customer called Frank: it opens his account with 40.00, makes the journal write throw, attempts a deposit of 5.00, and checks that Frank still has 40.00. In the log of that test the select is followed directly by `Initiating transaction rollback`, and no update is ever sent.
:::

:::yourturn Where the 125.00 lives
Answer from the trace above. (a) Between steps 3 and 4, what does Alice's card say, and what does the `accounts` table say? (b) A colleague adds `repository.save(account);` right after `account.deposit(amount);` "to be safe". Does the final result change if nothing fails? If `transactions.save` throws?
---
(a) The card says 125.0000; the table still says 100.0000. The change exists only in memory until the flush. (b) Neither result changes. If nothing fails, the save of an already-managed card just marks it for the same flush, and the same single `update` is sent at commit. If the journal write throws, the rollback discards whatever was sent in the transaction, whether the `update` went out early or not. The extra line is harmless, and it hides how the code really works; Ledger leaves it out.
:::

:::tryit Watch the door assistant in the log
When your task is done, run this lesson's test from the server folder with two logs switched on.

The two settings in front of the command are environment variables, spelled by lesson 06's rule: `spring.jpa.show-sql` from lesson 11 (print every SQL statement) and the log level of Spring's transaction code. The pipe into `grep` keeps only the lines that matter.

```bash
SPRING_JPA_SHOWSQL=true LOGGING_LEVEL_ORG_SPRINGFRAMEWORK_ORM_JPA=debug ./mvnw -q test -Dgroups=lesson-13 | grep -E "Hibernate:|AccountService.deposit|Initiating"
```

**Predict first.** The test makes three deposits: Dana's 15.00 that succeeds, Erin's 0.00 that `Account.deposit` refuses, and Frank's 5.00 whose journal write throws. For each, which of the three statements of the previous section (the select, the journal insert, the balance update) appear, and does the transaction end in commit or rollback?

**Where to look.** At each line that creates a transaction named after `AccountService.deposit`, and the lines up to the next one that starts with "Initiating".

Dana's block shows the select, the insert, the commit, then the update. Erin's and Frank's show only the select and a rollback: Erin's exception comes before any insert, and Frank's journal archivist is a stand-in the test made to throw, so it never sends one. Neither sends an update.

You will also see lines that insert into `accounts`, each followed at once by a commit: those are the test opening each account, and the next section explains them.
:::

## The door only works from outside

The proxy can only wrap calls that come through it. A call from a colleague, the test today or the controller from lesson 14 on, goes to the proxy, because that is what the colleague holds. But a call from one method of `AccountService` to another of its own methods goes straight to the real object, the Java `this`, and never passes the door. In the picture: a colleague's request goes through the assistant at the door, but the officer talking to himself at his desk does not; no pencil session is opened for him, however his job description is labelled.

Spring's documentation says it in one sentence:

:::docs https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
"In proxy mode (which is the default), only external method calls coming in through the proxy are intercepted. This means that self-invocation (in effect, a method within the target object calling another method of the target object) does not lead to an actual transaction at runtime even if the invoked method is marked with `@Transactional`."
:::

We tried it. In a throwaway copy of the solution we added a method with no annotation that calls `deposit` twice:

```java an experiment, not part of Ledger
public void depositTwice(Long id, BigDecimal amount) {
  deposit(id, amount);       // this.deposit(…): past the door, no transaction
  deposit(id, amount);
}
```

and called it, through the proxy, for an account opened with 100.00. Nothing threw. Afterwards the account still said `100.0000`, and the journal held two `DEPOSIT 25.0000` lines, each claiming `balanceAfter=125.0000`. The book is wrong although no error happened at all.

Here is why. With no transaction around it, each archivist call runs as a tiny job of its own: the archivist's own methods carry their own short transaction (Spring Data puts one on every repository method). You saw such tiny jobs in the Try it: `openAccount` has no `@Transactional`, so each `insert into accounts` was its own little transaction, committed at once. So fetching Alice's card was one tiny job, which ended at once, and the archivist stopped tracking the card. The deposit then changed a card nobody would ever flush. Each journal line was saved in its own tiny job and inked straight away.

```diagram
{
  "figure": "13.6",
  "type": "compare",
  "width": 468,
  "caption": "A call from outside crosses the proxy and runs in a transaction; a call from inside the same object goes straight to `this` and runs with none.",
  "look": "Look at the right side: the arrow into `deposit()` never touches the proxy, so nothing begins, nothing flushes Alice's card, and nothing could roll back.",
  "legend": [
    { "role": "backend", "label": "Spring and your code" },
    { "role": "failure", "label": "no transaction" }
  ],
  "left": { "title": "the test calls deposit()", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "DepositServiceTest", "role": "backend", "mono": true, "x": 20, "y": 0, "w": 170, "h": 40 },
    { "id": "p", "label": "proxy", "sub": "begin · commit", "role": "backend", "x": 20, "y": 100, "w": 170, "h": 44 },
    { "id": "d", "label": "deposit()", "role": "backend", "mono": true, "x": 20, "y": 204, "w": 170, "h": 40 } ],
    "edges": [ { "from": "c", "to": "p" }, { "from": "p", "to": "d" } ] } },
  "right": { "title": "depositTwice() calls deposit()", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "depositTwice()", "sub": "inside AccountService", "role": "backend", "mono": true, "x": 20, "y": 0, "w": 170, "h": 44 },
    { "id": "p", "label": "proxy", "sub": "never asked", "role": "neutral", "dashed": true, "x": 20, "y": 100, "w": 170, "h": 44 },
    { "id": "d", "label": "deposit()", "sub": "no transaction", "role": "failure", "mono": true, "x": 20, "y": 204, "w": 170, "h": 44, "accent": true } ],
    "edges": [ { "from": "c", "to": "d", "label": "this.deposit", "mono": true, "via": [ { "x": 210, "y": 22 }, { "x": 210, "y": 226 } ] } ] } },
  "verdict": "Same annotation, same method; only the route of the call differs."
}
```

:::trap A call to this.deposit is not a call through the proxy
`@Transactional` is a note for the door assistant, not code inside the method. A call from another method of the same object never meets the assistant, so the note is never read. Two cousins of the same mistake: `@Transactional` on a `private` method does nothing, because the proxy cannot wrap a private method; and the Jakarta libraries have a different annotation with the same short name. Ledger uses Spring's, `org.springframework.transaction.annotation.Transactional`, and this lesson's check accepts only that one.
:::

There is one more way to slip past the rollback, and this one goes through the door. Spring's default rule rolls back on unchecked exceptions only. A **checked exception**, one a method must declare in its signature, passes through the proxy and the transaction is committed anyway. The idea behind the rule is that a checked exception is an expected outcome the caller will handle. Ledger sidesteps the question: every exception its domain throws is unchecked. If you ever need a checked one to roll back, the annotation takes a list of them; that setting is lookup.

:::yourturn A checked exception
Suppose the journal's save could throw a checked exception, `LedgerUnavailableException extends Exception`, and `deposit` declared `throws LedgerUnavailableException`. Alice has 100.00 and the save throws it. (a) Does the proxy commit or roll back? (b) What do the two tables hold afterwards?
---
(a) It commits: by default only RuntimeException and Error roll back (the "Rolling back" page of Spring's documentation), and a checked exception escaping the method still ends in a commit. (b) At commit the archivist flushes Alice's changed card, so `accounts` says 125.0000; the journal insert failed, so `transactions` has no line. That is exactly the half-written book this lesson exists to prevent. (We reasoned this one from the documentation rather than running it.)
:::

:::yourturn Read an assistant's answer
You ask an assistant to "make deposits atomic", and it answers with this change to `AccountService`:

```java
import jakarta.transaction.Transactional;
…
public Transaction deposit(Long accountId, BigDecimal amount) {
  return doDeposit(accountId, amount);
}

@Transactional
private Transaction doDeposit(Long accountId, BigDecimal amount) { … the same body as Ledger's deposit … }
```

Name the three reasons the deposit is not atomic after this change.
---
First, the annotation is on a `private` method, which the proxy cannot wrap. Second, even if `doDeposit` were public, `deposit` calls it on `this`, past the door. Third, the import is Jakarta's annotation, not Spring's, which this project's checks reject. Any one of the three is enough. The fix is the lesson's version: Spring's `@Transactional` on the public `deposit` that callers reach through the proxy.
:::

## Your task

The start state contains this lesson's test class, **DepositServiceTest**. It checks three things through the real application: that Dana's deposit of 15.00 raises her 10.00 to 25.00 and writes one journal line; that Erin's deposit of 0.00 is refused and leaves her balance alone; and that Frank's failed deposit leaves his 40.00. It also contains updated copies of two older tests, from lessons 04 and 09, which build `AccountService` by hand with the new three-argument constructor. Like every test in the course, they are read-only for you.

So the build is red before you type anything, and it changes colour in a predictable order:

:::worked Red, redder, green
What does `./mvnw test` print at the start, after the journal package exists, and after the constructor changes?

**Solution.** The compiler reads every test before any test runs, so the first error is a compile error. These are our runs against the start state (paths shortened):

| Your code | First error |
|---|---|
| start state | `AccountServiceTest.java:[9,30] package dev.ledger.transaction does not exist` |
| `Transaction`, `TransactionType`, `TransactionRepository` added | `AccountServiceTest.java:[31,42] constructor AccountService in class dev.ledger.account.AccountService cannot be applied to given types;` with `required: …AccountRepository,java.time.Clock` and `found: …AccountRepository,dev.ledger.transaction.TransactionRepository,java.time.Clock` |
| three-argument constructor, no `deposit` method yet | ledger-core compiles and its tests pass; then `DepositServiceTest.java:[40,38] cannot find symbol` in the ledger-app module, because the test calls `deposit` |
| `deposit` added | everything compiles; the tests now run and pass or fail on behaviour |

In the second row, `required` is what your class offers and `found` is what the test passes. The fix is always in `AccountService`, never in the test.
:::

:::recipe Add deposits: two writes in one transaction
Work in `practice/` with the IDE's terminal. Paths below are relative to `practice/apps/ledger-api`.

1. Start the lesson: in the Build tab, press **Start lesson**. This adds the tests described above.

2. Move into the server folder, where every command below runs:

   ```bash
   cd apps/ledger-api
   ```

3. Create the journal's alteration order. Create `ledger-core/src/main/resources/db/migration/V3__create_transactions.sql` with the content of the `V3` listing in "The journal: a new table and a new index card". This adds the `transactions` table.

4. Create the journal's enum, card and archivist in a new package. Create the folder `ledger-core/src/main/java/dev/ledger/transaction` and in it three files:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionType.java
   package dev.ledger.transaction;

   /** Stored as text (see {@code @Enumerated(EnumType.STRING)}): the database stays readable and reordering the enum is safe. */
   public enum TransactionType {
     DEPOSIT,
     TRANSFER_IN,
     TRANSFER_OUT
   }
   ```

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java
   package dev.ledger.transaction;

   import jakarta.persistence.Column;
   import jakarta.persistence.Entity;
   import jakarta.persistence.EnumType;
   import jakarta.persistence.Enumerated;
   import jakarta.persistence.GeneratedValue;
   import jakarta.persistence.GenerationType;
   import jakarta.persistence.Id;
   import jakarta.persistence.Table;
   import java.math.BigDecimal;
   import java.time.Instant;

   /** One line in the ledger. Rows are append-only: we never edit a transaction, we add a compensating one. */
   @Entity
   @Table(name = "transactions")
   public class Transaction {

     @Id
     @GeneratedValue(strategy = GenerationType.IDENTITY)
     private Long id;

     @Column(name = "account_id", nullable = false)
     private Long accountId;

     @Enumerated(EnumType.STRING)
     @Column(nullable = false, length = 20)
     private TransactionType type;

     @Column(nullable = false, precision = 19, scale = 4)
     private BigDecimal amount;

     @Column(name = "balance_after", nullable = false, precision = 19, scale = 4)
     private BigDecimal balanceAfter;

     @Column(name = "occurred_at", nullable = false)
     private Instant occurredAt;

     @Column(nullable = false, length = 40)
     private String reference;

     protected Transaction() {}

     public Transaction(Long accountId, TransactionType type, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
       this.accountId = accountId;
       this.type = type;
       this.amount = amount;
       this.balanceAfter = balanceAfter;
       this.occurredAt = occurredAt;
       this.reference = reference;
     }

     public static Transaction deposit(Long accountId, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
       return new Transaction(accountId, TransactionType.DEPOSIT, amount, balanceAfter, occurredAt, reference);
     }

     public Long getId() { return id; }
     public Long getAccountId() { return accountId; }
     public TransactionType getType() { return type; }
     public BigDecimal getAmount() { return amount; }
     public BigDecimal getBalanceAfter() { return balanceAfter; }
     public Instant getOccurredAt() { return occurredAt; }
     public String getReference() { return reference; }
   }
   ```

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java
   package dev.ledger.transaction;

   import java.util.List;
   import org.springframework.data.jpa.repository.JpaRepository;

   public interface TransactionRepository extends JpaRepository<Transaction, Long> {

     List<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId);
   }
   ```

5. Teach the account to take a deposit. Open `ledger-core/src/main/java/dev/ledger/account/Account.java` and, right after the public constructor, add the `deposit` method from "The account card learns to take a deposit" (the listing titled "Account.java (new method)"). It needs no new import: `BigDecimal` is already imported.

6. Give the service the journal and the deposit. In `ledger-core/src/main/java/dev/ledger/account/AccountService.java`:
   - add these imports:

     ```java AccountService.java (imports to add)
     import dev.ledger.transaction.Transaction;
     import dev.ledger.transaction.TransactionRepository;
     import java.util.UUID;
     import org.springframework.transaction.annotation.Transactional;
     ```

   - replace the two fields and the constructor with the three fields and the three-argument constructor from the listing in "`@Transactional`: one annotation marks the job";
   - at the end of the class, after `openAccount`, add `deposit` (with its `@Transactional`) and `nextReference` from the same listing.

   This makes the deposit one transaction.

7. Run the tests:

   ```bash
   ./mvnw test
   ```

   This compiles everything and runs every test of the server, this lesson's and all earlier ones. Expect `Tests run: …, Failures: 0, Errors: 0` for each module and `BUILD SUCCESS`. Then do the Try it "Watch the door assistant in the log" to see the transaction at work.

8. Press **Check my work** at the top of the lesson. The checks run this lesson's test class and read your sources for the pieces above. (From a terminal: `npm run check -- 13` in the course folder.)
:::

## Takeaways

1. A deposit is two writes, a balance and a journal line, and the book is only right if both happen or neither does; a database transaction gives exactly that, keeping changes in pencil until a commit inks all of them or a rollback rubs all of them out.
2. `@Transactional` makes Spring put a proxy in front of the service: calls that come in through it run in one transaction, committed when the method returns and rolled back when a RuntimeException escapes; a call from inside the same object, a private method or a checked exception slips past that rule.
3. Inside a transaction you change entities, not rows: the archivist keeps every card he handed out, and at commit dirty checking finds the changed ones and flushes them as `update` statements, which is why the deposit never calls `save` on the account.

## Suggested reading

- [Spring Framework — Understanding declarative transactions](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html): the proxy picture behind Figure 13.4, in Spring's own words; read the first half.
- [Spring Framework — Using @Transactional](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html): where the annotation may go and the self-invocation note quoted above; the settings table is lookup.
- [Spring Framework — Rolling back a declarative transaction](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html): the RuntimeException rule and what to do for checked exceptions, one page.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): the `@DataJpaTest` paragraph says each test is transactional and rolled back at the end, the fact this lesson used to settle lesson 11's question.
