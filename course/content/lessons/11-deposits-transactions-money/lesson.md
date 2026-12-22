---
id: "11"
slug: "11-deposits-transactions-money"
title: "Deposits, @Transactional, and money on the wire"
phase: 2
minutes: 100
format: 3
concepts:
  - { name: "Spring Framework — Understanding declarative transactions", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html" }
  - { name: "Spring Framework — Using @Transactional", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html" }
  - { name: "Spring Framework — Rolling back a declarative transaction", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html" }
  - { name: "Spring Boot — JSON (Jackson 3, @JacksonComponent)", url: "https://docs.spring.io/spring-boot/reference/features/json.html" }
  - { name: "Spring Boot — Testing Spring Boot applications (test slices)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
  - { name: "Java 21 — BigDecimal", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V3__create_transactions.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionType.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/money/Money.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/DepositRequest.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java"
prereqs: ["04", "06", "10"]
figures: 8
deferred:
  - { what: "propagation: what happens when a transactional method calls another transactional method (the `PROPAGATION_REQUIRED` in the log)", where: "lesson 12" }
  - { what: "isolation (the `ISOLATION_DEFAULT` in the log): what one transaction can see of another's pencil, and two deposits into the same account at the same moment", where: "lesson 13" }
  - { what: "`findByAccountIdOrderByOccurredAtDesc`: reading an account's history, newest first, a page at a time", where: "lesson 14" }
  - { what: "how the Angular app shows the money strings it receives, without doing arithmetic on them", where: "lesson 16" }
  - { what: "money in the contract file, `type: string, format: number`", where: "lesson 23" }
---

After lesson 10, Ledger keeps its accounts in a real database whose layout Flyway builds at start-up: Alice has 100.00 and Bob has 50.00. You can list accounts and open new ones, but no amount has ever changed. This lesson adds the first operation that moves money, a deposit: Alice pays 25.00 into her account, the request `POST /api/accounts/1/deposits` arrives, her balance becomes 125.00, and the bank writes a line in its records saying why. That one deposit is the example for the whole lesson. It looks like one line of arithmetic, and it turns out to need three ideas: two writes that must happen together, a number type that counts cents exactly, and a way of sending money to the browser that the browser cannot round.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "builtThrough": "11",
  "figure": "11.1",
  "caption": "A deposit travels the whole click path, and the work of this lesson sits in the service, where the bank's rules are applied.",
  "look": "Look at the crimson service box: it is the one place that can tie the two writes of a deposit together. The repository and the database below it do exactly what they are told, one request at a time."
}
```

Figure 11.1 is lesson 00's click path. In the bank branch, the service is the officer: the member of staff who applies the bank's rules and gives the archivist (the repository, lesson 09) his instructions. The three ideas of this lesson sit at three places on that path, and it helps to know which before starting.

| Idea | Where on the map | Section |
|---|---|---|
| two writes that succeed or fail together | the service, with the database's help | "A deposit is two writes" to "The door only works from outside" |
| counting money exactly | the entity and the database column | "A double cannot count cents" |
| money on its way to the browser | the edge of the server, where Java objects become JSON | "Money leaves the server as text" |

## A deposit is two writes

A bank never just changes a number. If Alice's balance goes from 100.00 to 125.00, somebody will one day ask why, and the bank must be able to answer line by line. So a bank keeps a **ledger**: a journal with one line per movement of money, in the order the movements happened. Every balance can then be explained by adding up its lines.

In the branch picture, the ledger book in the back room has two parts. One part holds a line per account with its current balance; that is the `accounts` table you already have. The other part is the journal, and Ledger does not have it yet. A deposit therefore changes the book in two places: Alice's balance line gets a new figure, and the journal gets a new line that says "deposit, 25.00, balance afterwards 125.00".

```diagram
{
  "figure": "11.2",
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

(The four digits after the point are not a typo. The database keeps money to four decimal places; a later section says why.)

### The journal: a new table and a new index card

The journal is a new table, `transactions`, and it arrives the way lesson 10 taught every change to the book's layout arrives: as the next numbered alteration order, number 3, in a new file, never as an edit to the first two.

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
| `type` | what kind of movement: `DEPOSIT` today, the two kinds of transfer in lesson 12 |
| `amount` | how much moved |
| `balance_after` | the account's balance once this line was applied, so a statement can print it without adding up all the earlier lines |
| `occurred_at` | when |
| `reference` | a short code such as `DEP-A29B418C` that a customer can quote on the phone |

Journal lines are **append-only**: once written, a line is never changed. A mistake is corrected by a new line that undoes it, the way an accountant never rubs out a line in a real ledger. That rule is a decision of the bank, not something SQL enforces, and Ledger's code simply never updates a row of this table.

Each row needs a Java object to stand for it: in lesson 09's words, an index card that the archivist holds for one line of the book, an entity. The new card, `Transaction`, is built exactly like lesson 09's account card, with different fields. Here they are (the whole file is in Your task):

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

One annotation is new. `TransactionType` is a Java enum with three values, one for a deposit and one for each side of a transfer (lesson 12).

The annotation `@Enumerated(EnumType.STRING)` tells Hibernate to store the value's name, the text `DEPOSIT`, in the `type` column. Without it Hibernate stores the value's position in the enum, 0 for `DEPOSIT`; then anyone who later inserts a new value at the top of the enum silently changes the meaning of every old row. The book should stay readable by a human with a SQL prompt, and names are.

The archivist for the new cards is a one-line repository interface, as in lesson 09: `TransactionRepository extends JpaRepository<Transaction, Long>`. It also declares one finder that lesson 14 uses for the account history; you copy it now and lesson 14 explains it.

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
  "figure": "11.3",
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

Where the picture stops fitting: the officer himself can read his own pencil, and so can a transaction; what other transactions see of it, and when, is a question with several possible answers, called isolation. It matters the moment two deposits touch Alice's line at the same instant, which is lesson 13's subject.

This also settles what lesson 09 parked about its slice test: `@DataJpaTest` "undoes each test's changes when the test ends". It runs each test method inside one transaction and, when the method finishes, rolls it back instead of committing. Every row the test wrote was pencil, so the next test starts from the same book.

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

Here is the deposit as it goes into `AccountService`. The service gains a second archivist, `TransactionRepository`, through its constructor, the way lesson 03 taught every collaborator to arrive:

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
    Account account = getAccount(accountId);              // fetch Alice's card (404 if there is none)
    account.deposit(amount);                              // change the card: 100.00 → 125.00
    Transaction entry = Transaction.deposit(accountId, Money.normalize(amount), account.getBalance(), Instant.now(clock), nextReference("DEP"));
    return transactions.save(entry);                      // write the journal line
  }

  private static String nextReference(String prefix) {
    return prefix + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
  }
```

Read `deposit` as three sentences: fetch Alice's card, change it, write a journal line. The third line builds the journal line with a small helper on the entity, `Transaction.deposit(...)`. The money helpers it uses come later in this lesson, and `nextReference` makes a code such as DEP-A29B418C from a random UUID.

The import for the annotation matters, and a trap in the section "The door only works from outside" says why: it must be Spring's own `@Transactional`.

The rule Spring applies is short. If the method returns, commit. If a **RuntimeException** (an unchecked exception, lesson 06: one that a method need not declare in its signature) escapes the method, roll back and let the exception carry on. In the deposit, if saving the journal line throws, the exception passes out of `deposit`, Spring rolls back, and the balance change is rubbed out with everything else.

### Who opens the transaction: the door assistant

Your `deposit` method contains no begin and no commit, so who runs them? Not your method. Recall lesson 03: the branch manager, Spring's container, hires every member of staff and hands each one the colleagues they need. When the manager hires an officer whose job description has `@Transactional` on it, he does one more thing: he posts an assistant at the officer's door. Every colleague who asks for "the officer" is handed the door assistant instead, and does not notice, because the assistant answers to exactly the same requests. When a request arrives, the assistant opens a pencil session, passes the request through the door to the real officer, waits, and on the way out either inks everything or rubs it out.

In Spring's words the assistant is a **proxy**, the same kind of generated object as the repository Spring Data made for you in lesson 09: the container generates it at start-up, with the same methods as your class, and it holds your real object and wraps each call to it. The controller's field holds the proxy, not your object.

You can see it: we asked the running application for the class of the `AccountService` it injects, and it printed `dev.ledger.account.AccountService$$SpringCGLIB$$0`, a class nobody wrote. (CGLIB is the library Spring uses to generate it; the name is lookup.)

```diagram
{
  "figure": "11.4",
  "type": "boxes",
  "width": 468,
  "caption": "The controller holds the proxy, not your service: the proxy opens the transaction, calls your method, and commits or rolls back when the method ends.",
  "look": "Look at which box talks to the database about the transaction: the proxy, not `AccountService`. Your method only does the work; the begin and the commit happen around it.",
  "legend": [
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" }
  ],
  "nodes": [
    { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 160, "h": 40 },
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

The archivist did, at inking time, from the desk of lesson 09. During one transaction every card he hands out stays on his desk, together with a copy of what the card said when he handed it over. Just before the commit he compares each card with its copy, and for every card that changed he writes the new values into the book. Hibernate calls a card on the desk a **managed** entity and the comparison **dirty checking**; writing the pending changes out is the flush, the same word as the flush call in lesson 09's test.

We ran Alice's deposit against the running server with Hibernate's SQL log switched on. The statements arrived in this order:

```terminal
select a1_0.id,a1_0.balance,a1_0.opened_at,a1_0.owner_name from accounts a1_0 where a1_0.id=?
insert into transactions (account_id,amount,balance_after,occurred_at,reference,type,id) values (?,?,?,?,?,?,default)
update accounts set balance=?,opened_at=?,owner_name=? where id=?
```

The update comes last, after the journal line, although the Java line that changed the balance came first. The insert goes out as soon as the journal line is saved, because the database itself picks the new row's id (the IDENTITY in the V3 file) and Hibernate must send the row to learn it.

```diagram
{
  "figure": "11.5",
  "type": "sequence",
  "width": 468,
  "caption": "One deposit request, as logged: the select and the insert happen inside your method, and the balance update is sent by the proxy's commit after your method has returned.",
  "look": "Look at message 6: the `update` comes from the proxy, at commit time, not from the line of Java that changed the balance. If anything had thrown before message 6, the database would never have heard about 125.00.",
  "legend": [
    { "role": "neutral", "label": "client" },
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "cli", "label": "curl", "role": "neutral", "mono": true },
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "px", "label": "proxy", "sub": "the door", "role": "backend" },
    { "id": "svc", "label": "Service", "sub": "deposit()", "role": "backend" },
    { "id": "db", "label": "H2", "role": "infra" }
  ],
  "messages": [
    { "from": "cli", "to": "ctl", "label": "POST 25.00", "step": 1 },
    { "from": "ctl", "to": "px", "label": "deposit(1, 25.00)", "mono": true, "step": 2 },
    { "from": "px", "to": "svc", "label": "begin, call", "step": 3 },
    { "from": "svc", "to": "db", "label": "select", "mono": true, "step": 4 },
    { "from": "svc", "to": "db", "label": "insert", "mono": true, "step": 5 },
    { "from": "px", "to": "db", "label": "update · commit", "mono": true, "style": "accent", "step": 6 },
    { "from": "ctl", "to": "cli", "label": "201 + JSON", "style": "dashed", "step": 7 }
  ],
  "activations": [{ "actor": "svc", "from": 2, "to": 4 }],
  "notes": [{ "over": ["svc", "db"], "after": 4, "text": "125.0000 only on the card" }]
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

If step 4 throws, the exception passes out through the proxy, which rolls back instead of committing; the pencilled insert is rubbed out and step 5 never happens. This lesson's own test does exactly that to a customer called Frank: it opens his account with 40.00, makes the journal write throw, attempts a deposit, and checks that Frank still has 40.00. With Spring's transaction log switched to debug, the run printed `Initiating transaction rollback`, and no update was ever sent.
:::

:::yourturn Where the 125.00 lives
Answer from the trace above. (a) Between steps 3 and 4, what does Alice's card say, and what does the `accounts` table say? (b) A colleague adds `repository.save(account);` right after `account.deposit(amount);` "to be safe". Does the final result change if nothing fails? If `transactions.save` throws?
---
(a) The card says 125.0000; the table still says 100.0000. The change exists only in memory until the flush. (b) Neither result changes. If nothing fails, the save of an already-managed card just marks it for the same flush, and the same single `update` is sent at commit. If the journal write throws, the rollback discards whatever was sent in the transaction, whether the `update` went out early or not. The extra line is harmless, and it hides how the code really works; Ledger leaves it out.
:::

## The door only works from outside

The proxy can only wrap calls that come through it. A call from the controller goes to the proxy, because that is what the controller holds. But a call from one method of `AccountService` to another of its own methods goes straight to the real object, the Java `this`, and never passes the door. In the picture: a colleague's request goes through the assistant at the door, but the officer talking to himself at his desk does not; no pencil session is opened for him, however his job description is labelled.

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

Here is why. With no transaction around it, each archivist call runs as a tiny job of its own: the archivist's own methods carry their own short transaction (Spring Data puts one on every repository method). So fetching Alice's card was one tiny job, which ended at once, and the archivist stopped tracking the card. The deposit then changed a card nobody would ever flush. Each journal line was saved in its own tiny job and inked straight away.

```diagram
{
  "figure": "11.6",
  "type": "compare",
  "width": 468,
  "caption": "A call from outside crosses the proxy and runs in a transaction; a call from inside the same object goes straight to `this` and runs with none.",
  "look": "Look at the right side: the arrow into `deposit()` never touches the proxy, so nothing begins, nothing flushes Alice's card, and nothing could roll back.",
  "legend": [
    { "role": "backend", "label": "Spring and your code" },
    { "role": "failure", "label": "no transaction" }
  ],
  "left": { "title": "controller calls deposit()", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 20, "y": 0, "w": 170, "h": 40 },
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
First, the annotation is on a `private` method, which the proxy cannot wrap. Second, even if `doDeposit` were public, `deposit` calls it on `this`, past the door. Third, the import is Jakarta's annotation, not Spring's, which this project's checks reject. Any one of the three is enough. The fix is the lesson's version: Spring's `@Transactional` on the public `deposit` that the controller calls.
:::

## A double cannot count cents

The transaction makes the two writes safe. The second idea is about the numbers written. Ledger stores Alice's balance as a `BigDecimal`, not as a `double`, and it is strict about it everywhere. Here is the reason, run in jshell, the interactive Java prompt that comes with the JDK:

| Expression | Result |
|---|---|
| `0.1 + 0.2` (two doubles) | `0.30000000000000004` |
| `new BigDecimal(0.1)` (a BigDecimal built from a double) | `0.1000000000000000055511151231257827021181583404541015625` |
| `new BigDecimal("0.1").add(new BigDecimal("0.2"))` | `0.3` |

A `double` stores a number in binary. Most decimal fractions have no exact binary form, for the same reason that 1/3 has no exact decimal form: written in binary, 0.1 goes on forever and is cut off. So a double holds a number very close to 0.1, and the error shows as soon as you add two of them. For a physics simulation that is fine. For money it is not: a bank whose totals are off by a fraction of a cent cannot reconcile its books.

The bank's rule, in the branch picture, is that money is written in the book as exact digits, never as an estimate that happens to be close. The Java type for that is **BigDecimal**: an exact decimal number, stored as a whole number of units plus a count of digits after the point, the scale you met in lesson 09. 125.0000 is the whole number 1250000 with scale 4.

If you know Python, this is `decimal.Decimal` under another name.

The second row of the table is a warning: a `BigDecimal` built from a double copies the double's error. Build money from text, `new BigDecimal("25.00")`, or let Jackson build it from the JSON text it reads, as the next section shows.

### The column: NUMERIC(19, 4)

The database needs the same exactness. Lessons 09 and 10 gave the balance column the type `NUMERIC(19, 4)`, and the V3 file uses it again for the amount and the balance-after columns. A NUMERIC column stores exact decimal digits: 19 digits in all, 4 of them after the point, so the largest amount is just under a thousand trillion. Four decimals rather than two leave room for interest and currency conversion later; what Ledger shows to people is rounded to two.

That is why the panels above say `125.0000`. On its way into the book every amount is brought to scale 4; on its way to a person, to scale 2.

### Rounding: half-even, in one place

Bringing a number to fewer decimals means rounding, and an exact half needs a rule. Ledger uses **HALF_EVEN**, often called banker's rounding: an exact half goes to the even neighbour. Over many roundings the ups and downs cancel out, instead of drifting upwards as "always round half up" does. From jshell again:

| Rounding to two decimals | HALF_EVEN | HALF_UP |
|---|---|---|
| `0.125` | `0.12` | `0.13` |
| `0.135` | `0.14` | `0.14` |

Ledger keeps all of these rules in one small class with static methods, so no other class ever picks its own scale or rounding:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/money/Money.java (the rules)
public final class Money {

  public static final int SCALE = 4;              // matches NUMERIC(19,4)
  public static final int DISPLAY_SCALE = 2;      // what the API shows

  public static BigDecimal normalize(BigDecimal value) {     // 25 → 25.0000
    return value.setScale(SCALE, RoundingMode.HALF_EVEN);
  }

  public static BigDecimal add(BigDecimal a, BigDecimal b) {
    return normalize(a.add(b));
  }

  public static boolean isPositive(BigDecimal value) {
    return value != null && value.signum() > 0;
  }

  public static String format(BigDecimal value) {            // 125.0000 → "125.00"
    return value.setScale(DISPLAY_SCALE, RoundingMode.HALF_EVEN).toPlainString();
  }
  // … plus subtract (for lesson 12) and a ZERO constant; the whole file is in Your task
}
```

The entity uses it. `Account` gains the only method that may raise a balance, so no other code can set the field to an arbitrary value:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java (new method)
  /** The entity owns its arithmetic: nobody outside can set an arbitrary balance. */
  public void deposit(BigDecimal amount) {
    if (!Money.isPositive(amount)) {
      throw new IllegalArgumentException("deposit amount must be positive: " + amount);
    }
    this.balance = Money.add(this.balance, amount);
  }
```

`IllegalArgumentException` is unchecked, so a refused deposit inside the transaction rolls back like any other failure. The web layer already refuses a zero amount before it gets this far (the next sections show how); this check is for any other caller of the service.

:::trap Two equal amounts are not equals
Lesson 09's Your turn "Same amount, equal?" already showed it: `equals` says 125.00 and 125.0000 differ, because it compares the value and the scale; `compareTo` compares the value only and returns 0.

For money, always compare with `compareTo`. The course's tests do the same through AssertJ's "is equal by comparing to" check, which is why they pass whether a balance comes back with scale 2 or scale 4.
:::

:::yourturn Round it, compare it
(a) What does `Money.format` return for 125.0050 and for 125.0150?

(b) In lesson 12, the account must refuse to give out more than its balance. Which test is right for "not enough money": `equals` between balance and amount, `compareTo` with a result below 0, or comparing the two as doubles? What is wrong with the other two?
---
(a) `125.00` and `125.02`. Both are exact halves at two decimals. For 125.0050 the neighbours are 125.00 and 125.01, and the even last digit is 0; for 125.0150 they are 125.01 and 125.02, and the even one is 2. (b) `balance.compareTo(amount) < 0` is right: it compares values exactly, whatever their scales. `equals` answers a different question (same value and same scale), and converting to `double` brings back the binary rounding error this section is about. Lesson 12 uses `compareTo`.
:::

## Money leaves the server as text

The server now holds 125.0000 exactly, from the JSON it read to the column it wrote. The last hop is the reply. Spring turns the returned Java object into JSON with Jackson (lesson 04), and by default Jackson writes a `BigDecimal` as a JSON number: `"balanceAfter": 125.0000`, no quotes. The program that reads that reply in Ledger's finished form is the Angular app, which is JavaScript, and JavaScript reads every JSON number into a double. The exact digits the server kept so carefully would become the kind of number that prints `0.30000000000000004`.

So Ledger writes money on the reply slip as text: `"balanceAfter": "125.00"`, in quotes, a JSON string. A string is copied character by character, so the browser receives exactly the digits the server meant. In the branch picture, the clerk writes the amount on the reply slip in plain digits for the counter to copy, rather than letting the counter re-key it into its own calculator. The rule for the browser follows: it displays money and sends money back, and it never does arithmetic on it. Arithmetic on money happens in one place, the server, in `BigDecimal`.

```diagram
{
  "figure": "11.7",
  "type": "boxes",
  "width": 468,
  "caption": "One amount changes form four times on its way through Ledger, and it stays exact at every step because it is text or decimal digits throughout.",
  "look": "Look at the two ends: the browser only ever sees strings. The only number types on the path are `BigDecimal` and `NUMERIC`, both exact.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" }
  ],
  "nodes": [
    { "id": "b1", "label": "\"25.00\"", "sub": "request", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 104, "h": 44 },
    { "id": "j", "label": "BigDecimal", "sub": "25.00", "role": "backend", "mono": true, "x": 182, "y": 0, "w": 104, "h": 44 },
    { "id": "db", "label": "NUMERIC(19,4)", "sub": "125.0000", "role": "infra", "mono": true, "x": 364, "y": 0, "w": 104, "h": 44 },
    { "id": "j2", "label": "BigDecimal", "sub": "125.0000", "role": "backend", "mono": true, "x": 364, "y": 140, "w": 104, "h": 44 },
    { "id": "s", "label": "MoneySerializer", "sub": "2 places", "role": "backend", "mono": true, "x": 176, "y": 140, "w": 116, "h": 44, "accent": true },
    { "id": "b2", "label": "\"125.00\"", "sub": "reply", "role": "frontend", "mono": true, "x": 0, "y": 140, "w": 104, "h": 44 }
  ],
  "edges": [
    { "from": "b1", "to": "j", "label": "read" },
    { "from": "j", "to": "db", "label": "stored" },
    { "from": "db", "to": "j2", "label": "balanceAfter", "mono": true },
    { "from": "j2", "to": "s" },
    { "from": "s", "to": "b2", "label": "writes" }
  ]
}
```

### MoneySerializer: one class changes every reply

To change how Jackson writes a type, you give it a **serializer** for that type: a class with one method that receives the value and writes it out. Ledger's writes every `BigDecimal` as a string with two decimals:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java
package dev.ledger.config;

import dev.ledger.money.Money;
import java.math.BigDecimal;
import org.springframework.boot.jackson.JacksonComponent;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;

/** Money on the wire is a STRING ("100.00"): JSON numbers become doubles in every JavaScript client. */
@JacksonComponent
public class MoneySerializer extends ValueSerializer<BigDecimal> {

  @Override
  public void serialize(BigDecimal value, JsonGenerator generator, SerializationContext context) {
    generator.writeString(Money.format(value));          // 125.0000 → "125.00"
  }
}
```

The one line that carries the idea is `generator.writeString(Money.format(value))`: write the formatted amount as a string. The class header (extend Jackson's value serializer for the type, override one method) is Jackson's standard shape for a serializer; you will not memorise it, and you can look it up or ask for it when you need another one. The answer key's copy has a longer comment; comments do not matter to the checks.

`@JacksonComponent` is what connects the class to Spring. It marks a class as a bean that Spring Boot registers with the JSON mapper it set up, so every reply the application writes uses it. It applies to every `BigDecimal` in every reply, not only to deposits: the bank's daily transfer limit from lesson 05 also arrives as the string "5000.00" from now on, which is why the start state changed one older test to accept a string there.

Reading is unchanged. Jackson builds a `BigDecimal` from `{"amount":"25.00"}` and from `{"amount":25}` alike, straight from the JSON text, so a client that sends a number still gets an exact value. Ledger's own clients send strings.

### Why this annotation, and not a configuration class

There is another way to register a serializer: a `@Configuration` class that adjusts the JSON mapper. In the running application it works just as well. It fails in one place, the controller tests.

The controller test for deposits is a `@WebMvcTest`, lesson 04's slice test that starts only the web layer of the application, not all of it. Spring Boot's documentation lists what such a slice loads, and the list includes `@JacksonComponent` classes but not `@Configuration` classes.

We tried the other way: with the serializer registered from a `@Configuration` class, the full-application wire-format test passed, and the deposit controller test failed with `expected: "25.00" but was: 25.0`. The running application would have been right and its controller test wrong, which is the most confusing kind of red. With `@JacksonComponent` both see the same JSON.

:::trap Jackson 2 code is not Jackson 3 code
Spring Boot 4 uses Jackson 3, and most examples on the web, and much of what an assistant has seen, are Jackson 2. The names moved, so a Jackson 2 serializer does not compile here. The renames, as lookup:

| Jackson 2 (Boot 3) | Jackson 3 (Boot 4, Ledger) |
|---|---|
| packages `com.fasterxml.jackson…` | `tools.jackson…` |
| `JsonSerializer` | `ValueSerializer` |
| `SerializerProvider` | `SerializationContext` |
| `@JsonComponent` | `@JacksonComponent` |

*With your assistant.* When you ask for a serializer or any JSON customisation, say "Spring Boot 4, Jackson 3" in the request, and check the answer's imports: every Jackson class should come from `tools.jackson`. (Jackson's annotations are the one exception; they kept their old package.)
:::

:::yourturn What the browser does with it
Two deposit replies arrive in the Angular app, one with the amount "0.10" and one with "0.20", both as JSON strings. (a) What does JavaScript give for the first amount `+` the second? (b) What would it have been if the server had sent JSON numbers? (c) So how should the browser add money?
---
(a) `"0.100.20"`: `+` on two strings joins them. (b) `0.30000000000000004`: both values would have become doubles. (c) It should not. The server is the only place that does arithmetic on money, in `BigDecimal`; the browser displays the strings it receives. When a later lesson shows a balance, it is a figure the server computed. (Both results are standard JavaScript behaviour; we did not run them in a browser.)
:::

## The deposit endpoint

The last piece connects the window to the officer, and it uses nothing new. Lesson 04 showed how a controller method answers a path; lesson 06 showed how a request record refuses bad input before the controller runs. The deposit gets one of each.

The request body is a record with one field. Its annotations are lesson 06's: the amount must be present and at least 0.01, so `{"amount":"0.00"}` is refused with a 400 before the service is ever called.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/DepositRequest.java (without its package and imports)
public record DepositRequest(
    @NotNull(message = "amount is required")
    @DecimalMin(value = "0.01", message = "amount must be at least 0.01")
    BigDecimal amount) {}
```

The reply is a record that copies the journal line's fields (`TransactionResponse`, in Your task), and the controller method joins the two:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java (new method)
  @PostMapping("/{id}/deposits")
  public ResponseEntity<TransactionResponse> deposit(@PathVariable Long id, @Valid @RequestBody DepositRequest request) {
    Transaction entry = accountService.deposit(id, request.amount());     // through the proxy: one transaction
    return ResponseEntity.status(HttpStatus.CREATED).body(TransactionResponse.from(entry));
  }
```

It answers 201 Created because a deposit creates something new, a journal line. An unknown account id is already handled: `getAccount` throws lesson 06's `AccountNotFoundException`, which becomes a 404.

```diagram
{
  "figure": "11.8",
  "type": "stack",
  "width": 468,
  "caption": "The deposit's pieces stacked in the order a request meets them, each in the layer of the click path it belongs to.",
  "look": "Look at the transaction box: it is the only piece that spans two others. The proxy's transaction wraps the service and everything the archivists do for it, and nothing outside it.",
  "legend": [
    { "role": "frontend", "label": "the request" },
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" }
  ],
  "layers": [
    { "label": "POST /api/accounts/1/deposits", "sub": "{\"amount\":\"25.00\"}", "role": "frontend", "mono": true },
    { "label": "AccountController.deposit", "sub": "DepositRequest checked (400), reply via MoneySerializer", "role": "backend", "mono": true },
    { "label": "proxy: one transaction", "sub": "begin … commit or rollback", "role": "backend", "accent": true },
    { "label": "AccountService.deposit", "sub": "card changed, journal line saved", "role": "backend", "mono": true },
    { "label": "the two repositories", "sub": "select, insert, update", "role": "backend" },
    { "label": "H2", "sub": "accounts · transactions", "role": "infra" }
  ]
}
```

:::tryit Deposit into Alice's account
When your task is done, start the server from the `apps/ledger-api` folder with lesson 07's run command, and wait for the line saying Ledger started:

```bash
./mvnw -pl ledger-app -am spring-boot:run
```

Then, in a second terminal, run these three commands. Copy them as given, like the transfer request in lesson 01's Your turn: two POSTs that carry a JSON body, then one GET.

```bash
curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"25.00"}'
curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":0.1}'
curl -s localhost:8080/api/accounts/1
```

**Predict first.** For each deposit, the `amount` and `balanceAfter` in the reply, and whether they have quotes. Then Alice's final balance. The second deposit sends a JSON number, not a string.

**Where to look.** The reply bodies. Ours were (the time shortened):

```terminal
{"id":1,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"125.00","occurredAt":"…","reference":"DEP-A29B418C"}
{"id":2,"accountId":1,"type":"DEPOSIT","amount":"0.10","balanceAfter":"125.10","occurredAt":"…","reference":"…"}
```

and the third command showed Alice's balance as "125.10". A number went in; a string came out. The database is in memory and rebuilt by Flyway at every start, so after a restart Alice is back at 100.00.
:::

## Your task

The start state contains this lesson's three test classes:

- **DepositServiceTest** checks that a deposit raises the balance and writes one journal line, and that Frank's failed deposit leaves his 40.00.
- **DepositControllerTest** checks the endpoint: 201 with string money, 400 for a zero amount, 404 for an unknown account.
- **MoneyWireFormatTest** checks that every `BigDecimal` is written as a two-decimal string.

It also contains updated copies of two older tests, from lessons 03 and 08, which build `AccountService` by hand with the new three-argument constructor. Like every test in the course, they are read-only for you.

So the build is red before you type anything, and it changes colour in a predictable order:

:::worked Red, redder, green
What does `./mvnw test` print at the start, after the journal package exists, and after the constructor changes?

**Solution.** The compiler reads every test before any test runs, so the first error is a compile error. These are our runs against the start state (paths shortened):

| Your code | First error |
|---|---|
| start state | `AccountServiceTest.java:[9,30] package dev.ledger.transaction does not exist` |
| `Transaction`, `TransactionType`, `TransactionRepository` added | `AccountServiceTest.java:[31,42] constructor AccountService in class dev.ledger.account.AccountService cannot be applied to given types;` with `required: …AccountRepository,java.time.Clock` and `found: …AccountRepository,dev.ledger.transaction.TransactionRepository,java.time.Clock` |
| three-argument constructor | it compiles; the tests now run and pass or fail on behaviour |

In the second row, `required` is what your class offers and `found` is what the test passes. The fix is always in `AccountService`, never in the test.
:::

:::recipe Add deposits: two writes in one transaction, exact money, money as text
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

5. Create the money rules. Create `ledger-core/src/main/java/dev/ledger/money/Money.java`:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/money/Money.java
   package dev.ledger.money;

   import java.math.BigDecimal;
   import java.math.RoundingMode;

   /** Money rules in one place: four decimals stored, two shown, always rounded half-even. */
   public final class Money {

     public static final int SCALE = 4;
     public static final int DISPLAY_SCALE = 2;
     public static final BigDecimal ZERO = normalize(BigDecimal.ZERO);

     private Money() {}

     public static BigDecimal normalize(BigDecimal value) {
       return value.setScale(SCALE, RoundingMode.HALF_EVEN);
     }

     public static BigDecimal add(BigDecimal a, BigDecimal b) {
       return normalize(a.add(b));
     }

     public static BigDecimal subtract(BigDecimal a, BigDecimal b) {
       return normalize(a.subtract(b));
     }

     public static boolean isPositive(BigDecimal value) {
       return value != null && value.signum() > 0;
     }

     public static String format(BigDecimal value) {
       return value.setScale(DISPLAY_SCALE, RoundingMode.HALF_EVEN).toPlainString();
     }
   }
   ```

6. Teach the account to take a deposit. Open `ledger-core/src/main/java/dev/ledger/account/Account.java` and make three edits:
   - add the import `dev.ledger.money.Money`;
   - in the public constructor, store the opening balance through the money rules, so the line reads `this.balance = Money.normalize(openingBalance);`;
   - right after that constructor, add the `deposit` method from "Rounding: half-even, in one place" (the listing titled "Account.java (new method)").

   Every balance is now stored at scale 4, and only `deposit` can raise it.

7. Give the service the journal and the deposit. In `ledger-core/src/main/java/dev/ledger/account/AccountService.java`:
   - add these imports:

     ```java AccountService.java (imports to add)
     import dev.ledger.money.Money;
     import dev.ledger.transaction.Transaction;
     import dev.ledger.transaction.TransactionRepository;
     import java.util.UUID;
     import org.springframework.transaction.annotation.Transactional;
     ```

   - replace the two fields and the constructor with the three fields and the three-argument constructor from the listing in "`@Transactional`: one annotation marks the job";
   - at the end of the class, after `openAccount`, add `deposit` (with its `@Transactional`) and `nextReference` from the same listing.

   This makes the deposit one transaction. If you run `./mvnw test` (step 11) now, you see the Worked example's third row: everything compiles, and the controller and wire-format tests still fail.

8. Add the request and reply records in `ledger-app/src/main/java/dev/ledger/account/`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/DepositRequest.java
   package dev.ledger.account;

   import jakarta.validation.constraints.DecimalMin;
   import jakarta.validation.constraints.NotNull;
   import java.math.BigDecimal;

   /** Body of POST /api/accounts/{id}/deposits. Arrives as a JSON string ("25.00") or number; Jackson binds both into BigDecimal. */
   public record DepositRequest(
       @NotNull(message = "amount is required")
       @DecimalMin(value = "0.01", message = "amount must be at least 0.01")
       BigDecimal amount) {}
   ```

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java
   package dev.ledger.account;

   import dev.ledger.transaction.Transaction;
   import dev.ledger.transaction.TransactionType;
   import java.math.BigDecimal;
   import java.time.Instant;

   public record TransactionResponse(Long id, Long accountId, TransactionType type, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {

     static TransactionResponse from(Transaction tx) {
       return new TransactionResponse(tx.getId(), tx.getAccountId(), tx.getType(), tx.getAmount(), tx.getBalanceAfter(), tx.getOccurredAt(), tx.getReference());
     }
   }
   ```

9. Add the endpoint. Open `ledger-app/src/main/java/dev/ledger/account/AccountController.java`. Add two imports:

   ```java AccountController.java (imports to add)
   import dev.ledger.transaction.Transaction;
   import org.springframework.http.HttpStatus;
   ```

   Then, at the end of the class, after the method that opens an account, add the `deposit` method from "The deposit endpoint". This answers deposit requests.

10. Write money as text. Create `ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java` with the listing in "MoneySerializer: one class changes every reply". Every `BigDecimal` in every reply becomes a two-decimal string.

11. Run the tests:

    ```bash
    ./mvnw test
    ```

    This compiles everything and runs every test of the server, this lesson's and all earlier ones. Expect `Tests run: …, Failures: 0, Errors: 0` for each module and `BUILD SUCCESS`. Then do the Try it above if you want to see a deposit by hand.

12. Press **Check my work** at the top of the lesson. The checks run the three test classes and read your sources for the pieces above. (From a terminal: `npm run check -- 11` in the course folder.)
:::

## Takeaways

1. A deposit is two writes, a balance and a journal line, and the book is only right if both happen or neither does; a database transaction gives exactly that, keeping changes in pencil until a commit inks all of them or a rollback rubs all of them out.
2. `@Transactional` makes Spring put a proxy in front of the service: calls that come in through it run in one transaction, committed when the method returns and rolled back when a RuntimeException escapes; a call from inside the same object, a private method or a checked exception slips past that rule.
3. Money is exact digits everywhere: `BigDecimal` built from text in Java, `NUMERIC(19,4)` in the database, rounding half-even in one `Money` class, compared with `compareTo`, and sent to the browser as a JSON string by a `@JacksonComponent` serializer.

## Suggested reading

- [Spring Framework — Understanding declarative transactions](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html): the proxy picture behind Figure 11.4, in Spring's own words; read the first half.
- [Spring Framework — Using @Transactional](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html): where the annotation may go and the self-invocation note quoted above; the settings table is lookup.
- [Spring Framework — Rolling back a declarative transaction](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html): the RuntimeException rule and what to do for checked exceptions, one page.
- [Spring Boot — JSON](https://docs.spring.io/spring-boot/reference/features/json.html): Jackson 3 in Spring Boot and the `@JacksonComponent` example this lesson's serializer follows.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): find the paragraph listing what `@WebMvcTest` loads; it is the reason for the annotation choice.
- [Java 21 — BigDecimal](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html): the class description explains unscaled value and scale; the warning about the `double` constructor is on `BigDecimal(double)`.
