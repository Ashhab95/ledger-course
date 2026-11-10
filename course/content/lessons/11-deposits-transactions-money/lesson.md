---
id: "11"
slug: "11-deposits-transactions-money"
title: "Deposits, @Transactional, and money on the wire"
phase: 2
minutes: 75
concepts:
  - { name: "Spring Framework — understanding declarative transactions (AOP proxies)", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html" }
  - { name: "Spring Framework — @Transactional settings, visibility, self-invocation", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html" }
  - { name: "Spring Framework — rolling back", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html" }
  - { name: "Spring Framework — transaction propagation", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html" }
  - { name: "Spring Boot — JSON (Jackson 3, @JacksonComponent)", url: "https://docs.spring.io/spring-boot/reference/features/json.html" }
  - { name: "Spring Boot — @WebMvcTest scanned components", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
  - { name: "Java 21 — BigDecimal", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V3__create_transactions.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionType.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/money/Money.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-core/src/test/java/dev/ledger/account/AccountServiceTest.java"
  - "apps/ledger-api/ledger-core/src/test/java/dev/ledger/account/AccountServiceNormalisationTest.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/DepositRequest.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java"
prereqs: ["04", "06", "10"]
figures: 4
---

## The one thing to remember

A deposit is **two writes**: the balance goes up, and a ledger row records it. If one can happen without the other, the books do not balance. `@Transactional` makes the pair one unit: Spring puts a **proxy** in front of `AccountService`, opens a database transaction when `deposit` is called from outside, commits when it returns, and **rolls back if a `RuntimeException` escapes**. The money itself is a `BigDecimal` (exact decimal, never `double`) and it leaves the server as a **JSON string** like `"125.00"`, so no JavaScript client can turn it into `125.00000000000001`.

:::keyidea
**Atomicity comes from the call path, not the annotation alone.** `@Transactional` works only when the call goes *through the Spring proxy*; the same method called on `this` runs with no transaction at all.
:::

## Questions this lesson answers

1. `deposit` updates the balance *before* it saves the ledger row. If the save throws, why is the balance still unchanged in the database?
2. Why does the rollback test replace `TransactionRepository` with a `@MockitoBean` instead of using the real one?
3. Why is the money serializer a `@JacksonComponent`, when a `@Configuration` class that customises the `JsonMapper` also works in the running app?

Answered at the end.

## One deposit, two writes, one transaction

*What must be true after a deposit, and what happens if the second write fails?*

:::intuition
**A transaction is the bank's two-signature slip.** The cashier counts the cash into the drawer *and* the clerk writes the ledger line; the supervisor signs the slip only when both are done. If the clerk's pen breaks halfway, the supervisor voids the slip and the cash goes back out of the drawer: afterwards it is as if the customer never came in. In Ledger the drawer is `accounts.balance`, the ledger line is a `transactions` row, and the supervisor is the transaction manager.
:::

:::jargon transaction · commit · rollback · ACID · dirty checking
- **Transaction**: a group of database statements that succeed or fail as one. **Commit** makes them permanent and visible to others; **rollback** discards all of them.
- **ACID**: Atomic (all or nothing), Consistent (rules such as `NOT NULL` hold), Isolated (concurrent transactions do not see each other's half-done work; lesson 13), Durable (committed data survives).
- **Dirty checking**: at flush time Hibernate compares every managed entity with the state it loaded and sends an `UPDATE` for the ones that changed. You never call `save` on a loaded `Account`; changing its field is enough.
:::

The ledger gets its own table (`V3`), entity, enum and repository. Rows are **append-only**: a mistake is corrected by a new row, never by editing an old one. `balance_after` is stored on purpose, so a statement can be printed without replaying history.

**`apps/ledger-api/ledger-core/src/main/resources/db/migration/V3__create_transactions.sql`**
```sql
-- V3: the ledger. Every balance change gets a row here; rows are never updated.
CREATE TABLE transactions (
    id            BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    account_id    BIGINT                      NOT NULL REFERENCES accounts (id), -- ← foreign key
    type          VARCHAR(20)                 NOT NULL,                          -- ← enum stored as text
    amount        NUMERIC(19, 4)              NOT NULL,
    balance_after NUMERIC(19, 4)              NOT NULL,
    occurred_at   TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    reference     VARCHAR(40)                 NOT NULL
);
```

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java`** (imports: `jakarta.persistence.*` as in `Account`, plus `EnumType`, `Enumerated`)
```java
/**
 * One line in the ledger. Rows are append-only: we never edit a transaction, we add a compensating one.
 * {@code balanceAfter} is denormalised on purpose — a statement can be rendered without replaying history.
 */
@Entity
@Table(name = "transactions")
public class Transaction {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "account_id", nullable = false)
  private Long accountId;                         // ← a plain id, not an @ManyToOne: no lazy loading to worry about

  @Enumerated(EnumType.STRING)                    // ← stores "DEPOSIT", not 0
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

**`TransactionType.java`** and **`TransactionRepository.java`** (same package)
```java
/** Stored as text (see {@code @Enumerated(EnumType.STRING)}): the database stays readable and reordering the enum is safe. */
public enum TransactionType {
  DEPOSIT,
  TRANSFER_IN,
  TRANSFER_OUT
}

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

  List<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId); // ← derived query, newest first
}
```

The service method. `Account` now owns its arithmetic (`deposit` validates and adds; the constructor normalises the opening balance with `Money.normalize`, shown in the next section):

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java`** (new parts)
```java
  private final AccountRepository repository;
  private final TransactionRepository transactions;   // ← new collaborator
  private final Clock clock;

  public AccountService(AccountRepository repository, TransactionRepository transactions, Clock clock) {
    this.repository = repository;
    this.transactions = transactions;
    this.clock = clock;
  }

  /**
   * One transaction, two writes. If the ledger INSERT fails, the balance UPDATE is rolled back too:
   * Spring wraps this call in a database transaction because of {@code @Transactional}, and any
   * RuntimeException escaping the method marks it rollback-only.
   */
  @Transactional                                       // ← org.springframework.transaction.annotation
  public Transaction deposit(Long accountId, BigDecimal amount) {
    Account account = getAccount(accountId);           // ← SELECT; 404 via AccountNotFoundException
    account.deposit(amount); // validates amount > 0, updates the managed entity (flushed on commit)
    Transaction entry = Transaction.deposit(accountId, Money.normalize(amount), account.getBalance(), Instant.now(clock), nextReference("DEP"));
    return transactions.save(entry);                   // ← INSERT now (IDENTITY needs the id)
  }

  private static String nextReference(String prefix) {
    return prefix + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
  }
```

:::worked
**Deposit 15.00 into Dana's account (balance 10.00).** Real SQL from the `DepositServiceTest` run, in order:

| Step | Java | SQL sent | `accounts.balance` (committed) | `transactions` rows |
|---|---|---|---|---|
| 1 | proxy begins the transaction | — | 10.0000 | 0 |
| 2 | `getAccount(id)` | `select … from accounts … where a1_0.id=?` | 10.0000 | 0 |
| 3 | `account.deposit(15.00)` | none: only the managed object is now 25.0000 | 10.0000 | 0 |
| 4 | `transactions.save(entry)` | `insert into transactions (…) values (…,default)` | 10.0000 | 1, uncommitted |
| 5 | method returns → commit → flush | `update accounts set balance=?,… where id=?` | **25.0000** | **1** |

**If step 4 throws** (the test's mock does): the exception passes through the proxy, which logs `Initiating transaction rollback`. The `UPDATE` of step 5 is **never sent**; the change existed only in the discarded persistence context. Balance stays 10.0000, no row.
:::

```diagram
{
  "figure": "2.8",
  "caption": "During a deposit the new balance lives only in Hibernate's persistence context until commit; a failure before commit means the database never hears about it.",
  "look": "Look at the accounts row in the two bottom panels: it changes only on the commit path, and on the rollback path nothing was ever written.",
  "type": "panels",
  "width": 640,
  "columns": 2,
  "legend": [
    { "role": "backend", "label": "in memory (persistence context)" },
    { "role": "infra", "label": "database rows" },
    { "role": "failure", "label": "rollback path" }
  ],
  "panels": [
    { "title": "t = 1 · load, then account.deposit(15.00)", "spec": { "type": "boxes", "nodes": [
      { "id": "pc", "label": "Account (managed)", "sub": "balance 25.0000 · dirty", "x": 6, "y": 10, "w": 290, "h": 44, "role": "backend" },
      { "id": "a", "label": "accounts row", "sub": "balance 10.0000", "x": 6, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true },
      { "id": "t", "label": "transactions", "sub": "no row", "x": 156, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true } ],
      "edges": [ { "from": "a", "to": "pc", "label": "SELECT" } ] } },
    { "title": "t = 2 · transactions.save(entry)", "spec": { "type": "boxes", "nodes": [
      { "id": "pc", "label": "Account (managed)", "sub": "balance 25.0000 · dirty", "x": 6, "y": 10, "w": 290, "h": 44, "role": "backend" },
      { "id": "a", "label": "accounts row", "sub": "balance 10.0000", "x": 6, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true },
      { "id": "t", "label": "transactions", "sub": "DEP row, uncommitted", "x": 156, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true } ],
      "edges": [ { "from": "pc", "to": "t", "label": "INSERT" } ] } },
    { "title": "t = 3 · returns → COMMIT", "spec": { "type": "boxes", "nodes": [
      { "id": "pc", "label": "Account (managed)", "sub": "flushed", "x": 6, "y": 10, "w": 290, "h": 44, "role": "backend" },
      { "id": "a", "label": "accounts row", "sub": "balance 25.0000", "x": 6, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true },
      { "id": "t", "label": "transactions", "sub": "DEP row, committed", "x": 156, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true } ],
      "edges": [ { "from": "pc", "to": "a", "label": "UPDATE" } ] } },
    { "title": "t = 3′ · save throws → ROLLBACK", "spec": { "type": "boxes", "nodes": [
      { "id": "pc", "label": "Account (managed)", "sub": "discarded with the context", "x": 6, "y": 10, "w": 290, "h": 44, "role": "failure", "accent": true },
      { "id": "a", "label": "accounts row", "sub": "balance 10.0000", "x": 6, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true },
      { "id": "t", "label": "transactions", "sub": "no row", "x": 156, "y": 108, "w": 140, "h": 44, "role": "infra", "mono": true } ] } }
  ]
}
```

:::gotcha
`@Enumerated(EnumType.STRING)` is not optional decoration. The JPA default, `ORDINAL`, stores the enum's *position* (0, 1, 2); insert a new constant in the middle and every existing row silently changes meaning. `STRING` stores `DEPOSIT`.
:::

## How `@Transactional` works: a proxy at the door

*Who actually opens and commits the transaction, and when does the annotation do nothing?*

:::intuition
**The proxy is the supervisor at the counter, not a property of the teller.** Every request from a customer passes the counter, where the supervisor opens a slip, waves the request through to the teller, and signs or voids the slip on the way back. A teller who hands work to *herself* never passes the counter, so no slip is opened, however the work is labelled.
:::

Step by step, for `POST /api/accounts/7/deposits`:

1. At startup Spring sees `@Transactional` on `AccountService` and registers a **proxy** (a generated subclass) as the bean. Everyone who injects `AccountService`, including `AccountController`, receives the proxy.
2. The controller calls `deposit(7, 15.00)` on the proxy. Its `TransactionInterceptor` asks `JpaTransactionManager` to begin (or join) a transaction.
3. The proxy calls your real method.
4. On return it commits. If a `RuntimeException` or `Error` escapes, it rolls back. A **checked** exception commits unless you list it with `rollbackFor`.

Checked: with `JpaTransactionManager` at DEBUG, the failing deposit logged `Creating new transaction with name [dev.ledger.account.AccountService.deposit]: PROPAGATION_REQUIRED,ISOLATION_DEFAULT`, then `Initiating transaction rollback`.

```diagram
{
  "figure": "2.9",
  "caption": "Callers hold the proxy, not your object; the transaction is opened and closed in the proxy, around the real method.",
  "look": "Look at the bottom-right box: a call that starts inside the object reaches deposit() without crossing the proxy, so no transaction is opened for it.",
  "type": "boxes",
  "width": 640,
  "legend": [
    {
      "role": "backend",
      "label": "Spring beans"
    },
    {
      "role": "failure",
      "label": "bypasses the proxy"
    }
  ],
  "nodes": [
    {
      "id": "c",
      "label": "AccountController",
      "x": 6,
      "y": 10,
      "w": 180,
      "h": 40,
      "role": "backend",
      "mono": true
    },
    {
      "id": "p",
      "label": "AccountService proxy",
      "sub": "TransactionInterceptor",
      "x": 6,
      "y": 110,
      "w": 180,
      "h": 48,
      "role": "backend",
      "accent": true
    },
    {
      "id": "t",
      "label": "AccountService",
      "sub": "your object",
      "x": 6,
      "y": 220,
      "w": 180,
      "h": 48,
      "role": "backend",
      "mono": true
    },
    {
      "id": "m",
      "label": "JpaTransactionManager",
      "x": 360,
      "y": 114,
      "w": 200,
      "h": 40,
      "role": "backend",
      "mono": true
    },
    {
      "id": "s",
      "label": "another method of the same object",
      "sub": "calls this.deposit(…)",
      "x": 360,
      "y": 214,
      "w": 270,
      "h": 56,
      "role": "failure"
    }
  ],
  "edges": [
    {
      "from": "c",
      "to": "p",
      "label": "deposit(7, 15.00)",
      "mono": true
    },
    {
      "from": "p",
      "to": "t",
      "label": "real call"
    },
    {
      "from": "p",
      "to": "m",
      "label": "begin · commit / rollback"
    },
    {
      "from": "s",
      "to": "t",
      "label": "no proxy, no tx",
      "style": "dashed"
    }
  ]
}
```

:::docs https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
"In proxy mode (which is the default), only external method calls coming in through the proxy are intercepted. This means that self-invocation (in effect, a method within the target object calling another method of the target object) does not lead to an actual transaction at runtime even if the invoked method is marked with `@Transactional`."
:::

The attributes you will meet:

| Attribute | Default | Meaning |
|---|---|---|
| `propagation` | `REQUIRED` | join the caller's transaction if there is one, else start one. `REQUIRES_NEW` always starts an independent one. |
| `readOnly` | `false` | a hint that nothing is written (lesson 14 uses it for queries) |
| `rollbackFor` | `RuntimeException`, `Error` | add checked exception types that should also roll back |
| `isolation` | `DEFAULT` | the database's level (lesson 13) |

Python comparison: SQLAlchemy's `with session.begin():` turned into a decorator that the container applies, so it wraps only calls made through the container's object.

**Why the rollback test uses `@MockitoBean`** (question 2): a real `TransactionRepository` never fails on demand. `@MockitoBean TransactionRepository` (lesson 04: replace a bean in the test's context with a Mockito mock) lets the nested `WhenTheLedgerWriteFails` class make `save` throw *inside the real transaction*, while `AccountRepository` stays real, so the test can read H2 afterwards and see that the balance did not move.

:::gotcha
Two imports are called `Transactional`. Use **`org.springframework.transaction.annotation.Transactional`**; `jakarta.transaction.Transactional` is the JTA one (the course check rejects it). And annotate the **public service method**, not a private helper: a private method cannot be intercepted, and calling it from the same class is self-invocation anyway.
:::

## BigDecimal and money on the wire

*Why `BigDecimal`, and why does the API send `"125.00"` as a string?*

`BigDecimal` is Python's `Decimal`: an exact decimal made of an **unscaled integer** and a **scale** (digits after the point). Real `jshell` output:

| Expression | Result |
|---|---|
| `0.1 + 0.2` (double) | `0.30000000000000004` |
| `new BigDecimal(0.1)` (from a double!) | `0.1000000000000000055511151231257827021181583404541015625` |
| `new BigDecimal("0.125").setScale(2, HALF_EVEN)` / `"0.135"` | `0.12` / `0.14` (to the even neighbour) |
| `new BigDecimal("0.125").setScale(2, HALF_UP)` | `0.13` |
| `new BigDecimal("100.00").equals(new BigDecimal("100.0000"))` | `false` (`compareTo` gives `0`) |

**HALF_EVEN** ("banker's rounding") sends exact halves to the even neighbour, so rounding errors cancel out over many operations instead of drifting upwards. `Money` puts all of this in one place:

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/money/Money.java`**
```java
package dev.ledger.money;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Money rules in one place. We store four decimals (room for interest and FX later) and ALWAYS round
 * half-even ("banker's rounding"), never with floating point.
 */
public final class Money {

  public static final int SCALE = 4;                 // ← matches NUMERIC(19,4)
  public static final int DISPLAY_SCALE = 2;         // ← what the API shows
  public static final BigDecimal ZERO = normalize(BigDecimal.ZERO);

  private Money() {}

  /** Same value, exactly four decimals. {@code 100} → {@code 100.0000}. */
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

  /** What the API shows: two decimals, plain notation (never {@code 1E+2}). */
  public static String format(BigDecimal value) {
    return value.setScale(DISPLAY_SCALE, RoundingMode.HALF_EVEN).toPlainString();
  }
}
```

**`Account.java`** (changes): import `dev.ledger.money.Money`; the constructor sets `this.balance = Money.normalize(openingBalance);` and a new method:
```java
  /** The entity owns its arithmetic: nobody outside can set an arbitrary balance. */
  public void deposit(BigDecimal amount) {
    if (!Money.isPositive(amount)) {
      throw new IllegalArgumentException("deposit amount must be positive: " + amount); // ← a RuntimeException
    }
    this.balance = Money.add(this.balance, amount);
  }
```

:::intuition
**A JSON number is a figure on a cheque; a JSON string is the amount written in words.** The figure is fed to whatever calculator the reader owns, and JavaScript's calculator is a `double`. The words are copied exactly. So Ledger writes money in words: `"balanceAfter":"125.00"`, and the Angular client keeps it as a `string` until it formats it.
:::

Jackson 3 writes a `BigDecimal` as a JSON number by default. `MoneySerializer` overrides that for every `BigDecimal` the app writes. Reading is untouched: Jackson binds both `"25.00"` and `25` into a `BigDecimal` (checked by `MoneyWireFormatTest`).

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java`**
```java
package dev.ledger.config;

import dev.ledger.money.Money;
import java.math.BigDecimal;
import org.springframework.boot.jackson.JacksonComponent;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;

/**
 * Money on the wire is a STRING ("100.00"). JSON numbers become IEEE-754 doubles in every JavaScript
 * client, and 0.1 + 0.2 is not 0.3 there.
 *
 * <p>{@code @JacksonComponent} (Boot 4's name for Boot 3's {@code @JsonComponent}) makes Boot wrap
 * this serializer in a Jackson 3 module and register it with the auto-configured {@code JsonMapper}
 * — and because it is a web-layer component, {@code @WebMvcTest} slices pick it up as well.
 */
@JacksonComponent                                         // ← a @Component Boot registers with Jackson
public class MoneySerializer extends ValueSerializer<BigDecimal> { // ← Jackson 3's JsonSerializer

  @Override
  public void serialize(BigDecimal value, JsonGenerator generator, SerializationContext context) {
    generator.writeString(Money.format(value));            // ← 125.0000 → "125.00"; no throws clause: Jackson 3 exceptions are unchecked
  }
}
```

```diagram
{
  "figure": "2.10",
  "caption": "The same BigDecimal leaves the server either as a number the browser will reinterpret, or as a string it will copy exactly.",
  "look": "Look at the bottom path: nothing fails, the number just arrives in JavaScript as a double, where 0.1 + 0.2 is 0.30000000000000004.",
  "type": "boxes",
  "width": 640,
  "legend": [
    {
      "role": "backend",
      "label": "Spring (Java)"
    },
    {
      "role": "frontend",
      "label": "browser (JavaScript)"
    },
    {
      "role": "failure",
      "label": "lossy path"
    }
  ],
  "nodes": [
    {
      "id": "b",
      "label": "BigDecimal 125.0000",
      "x": 6,
      "y": 58,
      "w": 130,
      "h": 44,
      "role": "backend",
      "mono": true
    },
    {
      "id": "s",
      "label": "MoneySerializer",
      "sub": "@JacksonComponent",
      "x": 220,
      "y": 10,
      "w": 160,
      "h": 44,
      "role": "backend",
      "mono": true,
      "accent": true
    },
    {
      "id": "j1",
      "label": "\"125.00\"",
      "sub": "JSON string",
      "x": 470,
      "y": 10,
      "w": 160,
      "h": 44,
      "role": "frontend",
      "mono": true
    },
    {
      "id": "d",
      "label": "Jackson default",
      "x": 220,
      "y": 110,
      "w": 160,
      "h": 40,
      "role": "backend"
    },
    {
      "id": "j2",
      "label": "125.0000",
      "sub": "JSON number → JS double",
      "x": 470,
      "y": 108,
      "w": 160,
      "h": 44,
      "role": "failure",
      "mono": true
    }
  ],
  "edges": [
    {
      "from": "b",
      "to": "s",
      "label": "Ledger"
    },
    {
      "from": "s",
      "to": "j1",
      "label": "writeString"
    },
    {
      "from": "b",
      "to": "d",
      "label": "without it",
      "style": "muted"
    },
    {
      "from": "d",
      "to": "j2",
      "label": "writeNumber",
      "style": "muted"
    }
  ]
}
```

**Why `@JacksonComponent` and not a `@Configuration`?** A `@Configuration` class with a `JsonMapperBuilderCustomizer` bean works in the running app. But `DepositControllerTest` is a `@WebMvcTest`: a **slice** that scans only web-layer types, and `@JacksonComponent` is on that list while `@Configuration` classes are not.

:::docs https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
"`@WebMvcTest` auto-configures the Spring MVC infrastructure and limits scanned beans to `@Controller`, `@ControllerAdvice`, `@JacksonComponent`, `@JsonComponent` (deprecated), `Converter`, …" and, elsewhere on the page: "Test slices exclude `@Configuration` classes from scanning."
:::

```diagram
{
  "figure": "2.11",
  "caption": "In a @WebMvcTest slice the @Configuration customizer is never loaded, so the controller test sees the default number format; the @JacksonComponent is loaded.",
  "look": "Look at the left result box: the running app would print \"25.00\", yet the slice test sees 25.0 because the class that fixes it was filtered out.",
  "type": "compare",
  "width": 640,
  "legend": [
    {
      "role": "backend",
      "label": "in the slice's context"
    },
    {
      "role": "failure",
      "label": "filtered out / wrong result"
    },
    {
      "line": "dashed",
      "label": "not loaded"
    }
  ],
  "left": {
    "title": "@Configuration + JsonMapperBuilderCustomizer",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "c",
          "label": "AccountController",
          "x": 70,
          "y": 10,
          "w": 170,
          "h": 36,
          "role": "backend",
          "mono": true
        },
        {
          "id": "k",
          "label": "JacksonMoneyConfig",
          "sub": "@Configuration: excluded",
          "x": 70,
          "y": 84,
          "w": 170,
          "h": 44,
          "role": "failure",
          "mono": true,
          "dashed": true
        },
        {
          "id": "r",
          "label": "\"amount\": 25.0",
          "sub": "test expected \"25.00\"",
          "x": 70,
          "y": 166,
          "w": 200,
          "h": 44,
          "role": "failure",
          "mono": true
        }
      ],
      "edges": [
        {
          "from": "c",
          "to": "r",
          "via": [
            {
              "x": 30,
              "y": 28
            },
            {
              "x": 30,
              "y": 188
            }
          ]
        }
      ]
    }
  },
  "right": {
    "title": "@JacksonComponent MoneySerializer",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "c",
          "label": "AccountController",
          "x": 70,
          "y": 10,
          "w": 170,
          "h": 36,
          "role": "backend",
          "mono": true
        },
        {
          "id": "k",
          "label": "MoneySerializer",
          "sub": "@JacksonComponent: included",
          "x": 70,
          "y": 84,
          "w": 170,
          "h": 44,
          "role": "backend",
          "mono": true,
          "accent": true
        },
        {
          "id": "r",
          "label": "\"amount\": \"25.00\"",
          "x": 70,
          "y": 166,
          "w": 170,
          "h": 44,
          "role": "backend",
          "mono": true
        }
      ],
      "edges": [
        {
          "from": "c",
          "to": "k",
          "label": "writes via"
        },
        {
          "from": "k",
          "to": "r"
        }
      ]
    }
  },
  "verdict": "Same JSON in production either way; only one of them is visible to the controller tests."
}
```

Checked: replacing `MoneySerializer`'s annotation with a `@Configuration` class registering it through a `JsonMapperBuilderCustomizer` kept `MoneyWireFormatTest` (a full `@SpringBootTest`) green, but `DepositControllerTest` failed with `expected: "25.00" but was: 25.0`.

:::gotcha
**Boot 3 / Jackson 2 → Boot 4 / Jackson 3.** Packages moved from `com.fasterxml.jackson` to `tools.jackson` (annotations such as `@JsonProperty` stay in `com.fasterxml.jackson.annotation`); `JsonSerializer` → `ValueSerializer`, `SerializerProvider` → `SerializationContext`; Boot's `@JsonComponent` → `@JacksonComponent`; Jackson 3 exceptions are unchecked, hence no `throws IOException`. Boot 3 snippets compile against none of these.
:::

## Your task

:::recipe
All paths under `apps/ledger-api/`. The start tag added `DepositServiceTest`, `DepositControllerTest`, `MoneyWireFormatTest` and relaxed `BankControllerTest` to accept string money.

**ledger-core**
1. Create `src/main/resources/db/migration/V3__create_transactions.sql` (listing above).
2. Create package `dev.ledger.transaction` with `TransactionType`, `Transaction` and `TransactionRepository` (listings above; `TransactionRepository` imports `java.util.List` and `org.springframework.data.jpa.repository.JpaRepository`).
3. Create `dev/ledger/money/Money.java` (listing above).
4. `Account.java`: `this.balance = Money.normalize(openingBalance);` in the public constructor, plus the `deposit(BigDecimal)` method.
5. `AccountService.java`: the new field, the three-argument constructor, `deposit` and `nextReference` (listing above). Imports: `dev.ledger.money.Money`, `dev.ledger.transaction.Transaction`, `dev.ledger.transaction.TransactionRepository`, `java.util.UUID`, `org.springframework.transaction.annotation.Transactional`.
6. The constructor change breaks two older tests that build the service by hand. In `src/test/java/dev/ledger/account/AccountServiceTest.java` and `AccountServiceNormalisationTest.java`, pass a mock as the new middle argument and add `import dev.ledger.transaction.TransactionRepository;`:
   ```java
   new AccountService(repository, mock(TransactionRepository.class), clock)  // AccountServiceTest
   new AccountService(repository, mock(TransactionRepository.class), Clock.fixed(Instant.parse("2026-01-15T10:00:00Z"), ZoneOffset.UTC)) // Normalisation test
   ```

**ledger-app** (package `dev.ledger.account` unless noted)

7. `DepositRequest.java`:
   ```java
   /** Body of POST /api/accounts/{id}/deposits. Arrives as a JSON string ("25.00") or number — Jackson binds both into BigDecimal. */
   public record DepositRequest(
       @NotNull(message = "amount is required")
       @DecimalMin(value = "0.01", message = "amount must be at least 0.01")
       BigDecimal amount) {}
   ```
   (imports `jakarta.validation.constraints.DecimalMin`, `jakarta.validation.constraints.NotNull`, `java.math.BigDecimal`).
8. `TransactionResponse.java`:
   ```java
   public record TransactionResponse(Long id, Long accountId, TransactionType type, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {

     static TransactionResponse from(Transaction tx) {
       return new TransactionResponse(tx.getId(), tx.getAccountId(), tx.getType(), tx.getAmount(), tx.getBalanceAfter(), tx.getOccurredAt(), tx.getReference());
     }
   }
   ```
9. `AccountController.java`: add (imports `dev.ledger.transaction.Transaction`, `org.springframework.http.HttpStatus`)
   ```java
   @PostMapping("/{id}/deposits")
   public ResponseEntity<TransactionResponse> deposit(@PathVariable Long id, @Valid @RequestBody DepositRequest request) {
     Transaction entry = accountService.deposit(id, request.amount());
     return ResponseEntity.status(HttpStatus.CREATED).body(TransactionResponse.from(entry));
   }
   ```
10. `dev/ledger/config/MoneySerializer.java` (listing above).
11. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-11 -Dsurefire.failIfNoSpecifiedTests=false`, then **Check my work**.
:::

Checked: against the answer key the lesson-11 group ran `8 test(s) in 3 class(es)` and the shape check printed `Checked: deposits are atomic and money is a string on the wire.`

What the checks verify:
- **DepositServiceTest (atomic deposit + rollback), DepositControllerTest, MoneyWireFormatTest pass**: 10.00 + 15.00 = 25.00 with one `DEPOSIT` row; with `save` forced to throw the balance stays put; `POST …/deposits` → 201 with string money; `0.00` → 400 on `amount`; unknown account → 404; `0.1` → `"0.10"`.
- **Transaction entity + V3 migration, @Transactional service, Money helper, BigDecimal-as-string @JacksonComponent serializer, validated DepositRequest**: reads the sources for everything in steps 1–10, including the Spring (not Jakarta) `@Transactional` import and `@Enumerated(EnumType.STRING)`.

## Where this fits

Lesson 12 reuses every piece here for a harder case: a transfer is two accounts, two ledger rows and one transaction, and it adds the first business rule that can say no (insufficient funds → 422). Phase 3's Angular client will receive every amount as the string this lesson produces.

## Answers to the opening questions

1. **Because the `UPDATE` is only sent at commit.** `account.deposit` changes the managed object; the failing `save` lets a `RuntimeException` escape, the proxy rolls back instead of committing, and the change is discarded unsent.
2. **To make the second write fail inside a real transaction** while `AccountRepository` and H2 stay real, so the test can see the first write undone. A real repository has no "fail now" switch.
3. **Because `@WebMvcTest` scans `@JacksonComponent` beans and excludes `@Configuration` classes.** With a customizer the app is right but the controller tests see `25.0`; with `@JacksonComponent` both agree.
