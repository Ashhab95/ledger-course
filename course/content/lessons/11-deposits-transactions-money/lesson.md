---
id: "11"
slug: "11-deposits-transactions-money"
title: "Deposits, @Transactional, and money on the wire"
phase: 2
minutes: 85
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
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/DepositRequest.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java"
prereqs: ["04", "06", "10"]
figures: 7
---

:::questions
1. **Two writes, one failure.** `AccountService.deposit` raises the balance first and saves the ledger row second. In this lesson's test, Frank has 40.00, the ledger save is made to throw, and afterwards the database still says 40.00. The first write ran. Where did it go?
2. **The annotation that does nothing.** The same `@Transactional` method, called from another method of the same class, runs with no transaction at all. Why does it matter who calls it?
3. **0.1 comes back as "0.10".** Deposit `{"amount":0.1}` and the answer says `"amount":"0.10"`, in quotes. Why does the server send money as text, and why must the class that does it be a `@JacksonComponent` for the controller tests to agree?

*Write a guess for each first. The first answer is a write that was never sent. The second is a door the call did not go through. The third is a calculator the browser owns and the server does not trust.*
:::

Lesson 10 handed the schema to Flyway: `V1` creates `accounts` and `V2` seeds Alice with 100.00 and Bob with 50.00. Ledger can list and open accounts, but no balance has ever moved. This lesson adds the first operation that changes money: `POST /api/accounts/1/deposits` with `{"amount":"25.00"}`, which takes Alice from 100.00 to 125.00. It looks like one line of arithmetic. It is two writes that must happen together, a number type that cannot be a `double`, and a wire format that cannot be a JSON number. That one deposit is the example for the whole lesson.

## A deposit is two writes, and either can fail

A bank keeps a **ledger**: one row per movement of money, so that every balance can be explained line by line. A deposit therefore changes two tables: the `accounts` row gets a new balance, and a new `transactions` row records why (Figure 11.1).

```diagram
{
  "figure": "11.1",
  "caption": "One deposit of 25.00 changes Alice's balance and adds one ledger row; both changes describe the same event.",
  "look": "Look at the two boxes in (b): if only the top one changed, the books would show 125.00 with no line explaining it, and if only the bottom one changed, a ledger line would point at a balance that never moved.",
  "type": "panels",
  "width": 468,
  "legend": [
    {
      "role": "infra",
      "label": "database row"
    },
    {
      "box": "dashed",
      "label": "no row yet"
    },
    {
      "box": "accent",
      "label": "the new ledger row"
    }
  ],
  "panels": [
    {
      "title": "(a) before the deposit",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "acc",
            "label": "accounts · id 1",
            "sub": "Alice · 100.0000",
            "role": "infra",
            "mono": true,
            "x": 4,
            "y": 6,
            "w": 210,
            "h": 44
          },
          {
            "id": "tx",
            "label": "transactions",
            "sub": "no rows",
            "role": "infra",
            "mono": true,
            "dashed": true,
            "x": 4,
            "y": 76,
            "w": 210,
            "h": 44
          }
        ]
      }
    },
    {
      "title": "(b) after `POST …/deposits` 25.00",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "acc",
            "label": "accounts · id 1",
            "sub": "Alice · 125.0000",
            "role": "infra",
            "mono": true,
            "x": 4,
            "y": 6,
            "w": 210,
            "h": 44
          },
          {
            "id": "tx",
            "label": "transactions · id 1",
            "sub": "DEPOSIT 25.0000 → 125.0000",
            "role": "infra",
            "mono": true,
            "accent": true,
            "x": 4,
            "y": 76,
            "w": 210,
            "h": 44
          }
        ]
      }
    }
  ]
}
```

The ledger gets its own migration, written the way lesson 10 taught: a new versioned file, never an edit to `V1`.

**`apps/ledger-api/ledger-core/src/main/resources/db/migration/V3__create_transactions.sql`**
```sql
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

Rows are **append-only**: a mistake is corrected by a new row, never by an edit. `balance_after` is stored so a statement can print 125.00 next to the deposit without replaying history. The entity mirrors the table:

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java`**
```java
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
  private Long accountId;                         // a plain id, not @ManyToOne: no lazy loading

  @Enumerated(EnumType.STRING)                    // stores "DEPOSIT", not 0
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

**`TransactionType.java`** and **`TransactionRepository.java`**, in the same folder
```java
package dev.ledger.transaction;

/** Stored as text (see {@code @Enumerated(EnumType.STRING)}): the database stays readable and reordering the enum is safe. */
public enum TransactionType {
  DEPOSIT,
  TRANSFER_IN,
  TRANSFER_OUT
}
```

```java
package dev.ledger.transaction;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

  List<Transaction> findByAccountIdOrderByOccurredAtDesc(Long accountId);   // derived query, newest first
}
```

**`@Enumerated(EnumType.STRING)`** stores the constant's name. The JPA default, `ORDINAL`, stores its position (`DEPOSIT` = 0), so inserting a new constant before it silently changes the meaning of every old row.

Between the two writes anything can fail. If the balance update reaches the database and the ledger insert does not, Alice has 125.00 and no record of why.

## One unit of work: `@Transactional`

A **transaction** is a group of database statements that succeed or fail as one. **Commit** makes all of them permanent and visible to other connections; **rollback** discards all of them, as if none had been sent. Spring lets you declare where a transaction begins and ends with one annotation on the service method:

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java`** (new parts)
```java
  private final AccountRepository repository;
  private final TransactionRepository transactions;   // new collaborator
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
  @Transactional                                       // org.springframework.transaction.annotation
  public Transaction deposit(Long accountId, BigDecimal amount) {
    Account account = getAccount(accountId);           // SELECT; 404 via AccountNotFoundException
    account.deposit(amount); // validates amount > 0, updates the managed entity (flushed on commit)
    Transaction entry = Transaction.deposit(accountId, Money.normalize(amount), account.getBalance(), Instant.now(clock), nextReference("DEP"));
    return transactions.save(entry);                   // INSERT now: IDENTITY needs the generated id
  }

  private static String nextReference(String prefix) {
    return prefix + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
  }
```

The method never calls `repository.save(account)`. `getAccount` returned a **managed** entity: Hibernate keeps a snapshot of what it loaded and, just before commit, **flushes**, sending an `UPDATE` for every managed entity that differs from its snapshot. This **dirty checking** decides *when* the balance reaches the database.

:::keyidea A transaction is a two-signature slip
The cashier fills the drawer, the clerk writes the ledger line, and the supervisor signs only when both are done; if the clerk's pen breaks, she voids the slip and the cash goes back out. In Ledger the drawer is `accounts.balance`, the line is a `transactions` row, and the supervisor is Spring's transaction manager.
:::

We ran Alice's deposit against the running backend with Hibernate's SQL log switched on. Figure 11.2 is that conversation, in order.

```diagram
{
  "figure": "11.2",
  "caption": "One deposit request, as logged: the SELECT and the INSERT happen inside the method, and the balance `UPDATE` is sent only at commit.",
  "look": "Look at message 6: the `UPDATE` comes from the proxy after `deposit()` has returned, not from the line that changed the balance.",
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
      "role": "backend"
    },
    {
      "id": "px",
      "label": "proxy",
      "sub": "@Transactional",
      "role": "backend"
    },
    {
      "id": "svc",
      "label": "Service",
      "sub": "deposit()",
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
      "label": "POST 25.00",
      "step": 1
    },
    {
      "from": "ctl",
      "to": "px",
      "label": "deposit(1, 25.00)",
      "mono": true,
      "step": 2
    },
    {
      "from": "px",
      "to": "svc",
      "label": "begin, call",
      "step": 3
    },
    {
      "from": "svc",
      "to": "db",
      "label": "select",
      "mono": true,
      "step": 4
    },
    {
      "from": "svc",
      "to": "db",
      "label": "insert",
      "mono": true,
      "step": 5
    },
    {
      "from": "px",
      "to": "db",
      "label": "update · commit",
      "mono": true,
      "style": "accent",
      "step": 6
    },
    {
      "from": "ctl",
      "to": "cli",
      "label": "201 + JSON",
      "style": "dashed",
      "step": 7
    }
  ],
  "activations": [
    {
      "actor": "svc",
      "from": 2,
      "to": 4
    }
  ],
  "notes": [
    {
      "over": [
        "svc",
        "db"
      ],
      "after": 4,
      "text": "balance is 125.0000 only in memory"
    }
  ]
}
```

:::worked Alice's 25.00, statement by statement
Alice has 100.00. Trace the SQL and the committed state of both tables for `deposit(1, 25.00)`, then for the same call when `transactions.save` throws.

**Solution.** Follow the managed entity; the database only learns what is flushed.

| Step | Java | SQL sent (from the log) | `accounts.balance` committed | `transactions` rows |
|---|---|---|---|---|
| 1 | proxy begins the transaction | none | 100.0000 | 0 |
| 2 | `getAccount(1)` | `select … from accounts a1_0 where a1_0.id=?` | 100.0000 | 0 |
| 3 | `account.deposit(25.00)` | none: the managed object now says 125.0000 | 100.0000 | 0 |
| 4 | `transactions.save(entry)` | `insert into transactions (…) values (…,default)` | 100.0000 | 1, uncommitted |
| 5 | method returns, proxy flushes and commits | `update accounts set balance=?,opened_at=?,owner_name=? where id=?` | **125.0000** | **1** |

If step 4 throws, the exception passes through the proxy, which rolls back instead of committing, and step 5 never happens. When `DepositServiceTest` forces this on Frank's 40.00 account, the log shows `Initiating transaction rollback`, no `UPDATE` is sent, and Frank keeps 40.00.
:::

```diagram
{
  "figure": "11.3",
  "caption": "During a deposit the new balance lives only in Hibernate's persistence context until commit; a failure before commit means the database never hears about it.",
  "look": "Look at the accounts box in (c) and (d): it changes only on the commit path, and on the rollback path nothing was ever written to it.",
  "type": "panels",
  "width": 468,
  "columns": 2,
  "legend": [
    {
      "role": "backend",
      "label": "in memory (persistence context)"
    },
    {
      "role": "infra",
      "label": "database rows"
    },
    {
      "role": "failure",
      "label": "rollback path"
    }
  ],
  "panels": [
    {
      "title": "(a) load, then `deposit(25.00)`",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "pc",
            "label": "Account (managed)",
            "sub": "125.0000 · dirty",
            "x": 4,
            "y": 6,
            "w": 210,
            "h": 44,
            "role": "backend"
          },
          {
            "id": "a",
            "label": "accounts",
            "sub": "Alice 100.0000",
            "x": 4,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          },
          {
            "id": "t",
            "label": "transactions",
            "sub": "no row",
            "x": 112,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          }
        ],
        "edges": [
          {
            "from": "a",
            "to": "pc",
            "label": "SELECT"
          }
        ]
      }
    },
    {
      "title": "(b) `transactions.save(entry)`",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "pc",
            "label": "Account (managed)",
            "sub": "125.0000 · dirty",
            "x": 4,
            "y": 6,
            "w": 210,
            "h": 44,
            "role": "backend"
          },
          {
            "id": "a",
            "label": "accounts",
            "sub": "Alice 100.0000",
            "x": 4,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          },
          {
            "id": "t",
            "label": "transactions",
            "sub": "row, pending",
            "x": 112,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          }
        ],
        "edges": [
          {
            "from": "pc",
            "to": "t",
            "label": "INSERT"
          }
        ]
      }
    },
    {
      "title": "(c) returns, COMMIT",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "pc",
            "label": "Account (managed)",
            "sub": "flushed",
            "x": 4,
            "y": 6,
            "w": 210,
            "h": 44,
            "role": "backend"
          },
          {
            "id": "a",
            "label": "accounts",
            "sub": "Alice 125.0000",
            "x": 4,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          },
          {
            "id": "t",
            "label": "transactions",
            "sub": "row, committed",
            "x": 112,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          }
        ],
        "edges": [
          {
            "from": "pc",
            "to": "a",
            "label": "UPDATE",
            "style": "accent"
          }
        ]
      }
    },
    {
      "title": "(d) save throws, ROLLBACK",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "pc",
            "label": "Account (managed)",
            "sub": "discarded",
            "x": 4,
            "y": 6,
            "w": 210,
            "h": 44,
            "role": "failure",
            "accent": true
          },
          {
            "id": "a",
            "label": "accounts",
            "sub": "Alice 100.0000",
            "x": 4,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          },
          {
            "id": "t",
            "label": "transactions",
            "sub": "no row",
            "x": 112,
            "y": 104,
            "w": 101,
            "h": 44,
            "role": "infra",
            "mono": true
          }
        ]
      }
    }
  ]
}
```

The rollback test replaces `TransactionRepository` with a `@MockitoBean` (lesson 04) because a real repository has no "fail now" switch. The mock makes the *second* write fail inside a real transaction while `AccountRepository` and H2 stay real, so the test can read Frank's row afterwards.

:::yourturn A checked exception
Suppose `transactions.save` declared a **checked** exception, `LedgerUnavailableException extends Exception`, and `deposit` declared `throws LedgerUnavailableException`. Alice has 100.00 and the save throws it. (a) Does the proxy commit or roll back? (b) What do the two tables hold afterwards? (c) Which one attribute of `@Transactional` fixes it?

---

(a) It commits. Spring's default rule, from the "Rolling back" page of the docs, is to roll back on `RuntimeException` and `Error` only; a checked exception escaping the method still ends in a commit. (b) The flush at commit sends the `UPDATE`, so `accounts` says 125.0000; the `INSERT` never happened, so `transactions` has no row. That is exactly the broken books this lesson exists to prevent. (c) `@Transactional(rollbackFor = LedgerUnavailableException.class)`. Ledger avoids the question by throwing only unchecked exceptions from the domain.
:::

## The annotation works only through the front door

Who actually begins and commits? Not your method. At startup Spring sees `@Transactional` on `AccountService` and registers a **proxy** as the bean: a generated object with the same methods that holds your real `AccountService` and wraps every call. Everyone who injects `AccountService`, `AccountController` included, receives the proxy. Its `TransactionInterceptor` asks the `JpaTransactionManager` to begin (or join) a transaction, calls your method, and commits or rolls back on the way out (Figure 11.4).

:::keyidea The proxy is the supervisor at the counter
The supervisor is not a property of the teller; she stands at the counter. A customer's request passes her, so a slip is opened and signed. A teller who hands work to herself never passes the counter, and no slip is opened, however the work is labelled.
:::

```diagram
{
  "figure": "11.4",
  "caption": "Callers hold the proxy, not your object; the transaction is opened and closed in the proxy, around the real method.",
  "look": "Look at the red box: a call that starts inside the object reaches `deposit()` without crossing the proxy, so no transaction is opened for it.",
  "type": "boxes",
  "width": 468,
  "legend": [
    {
      "role": "backend",
      "label": "Spring beans"
    },
    {
      "role": "failure",
      "label": "bypasses the proxy"
    },
    {
      "line": "dashed",
      "label": "call without a transaction"
    }
  ],
  "nodes": [
    {
      "id": "c",
      "label": "AccountController",
      "x": 0,
      "y": 6,
      "w": 150,
      "h": 40,
      "role": "backend",
      "mono": true
    },
    {
      "id": "p",
      "label": "AccountService proxy",
      "sub": "TransactionInterceptor",
      "x": 0,
      "y": 100,
      "w": 150,
      "h": 48,
      "role": "backend",
      "accent": true
    },
    {
      "id": "t",
      "label": "AccountService",
      "sub": "your object",
      "x": 0,
      "y": 206,
      "w": 150,
      "h": 48,
      "role": "backend",
      "mono": true
    },
    {
      "id": "m",
      "label": "JpaTransactionManager",
      "x": 281,
      "y": 104,
      "w": 187,
      "h": 40,
      "role": "backend",
      "mono": true
    },
    {
      "id": "s",
      "label": "another method of it",
      "sub": "calls this.deposit(…)",
      "x": 281,
      "y": 206,
      "w": 187,
      "h": 48,
      "role": "failure"
    }
  ],
  "edges": [
    {
      "from": "c",
      "to": "p",
      "label": "deposit(1, 25.00)",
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
      "label": "begin · commit"
    },
    {
      "from": "s",
      "to": "t",
      "label": "no proxy",
      "style": "dashed"
    }
  ]
}
```

Checked: with `JpaTransactionManager` at DEBUG, the failing deposit logged `Creating new transaction with name [dev.ledger.account.AccountService.deposit]: PROPAGATION_REQUIRED,ISOLATION_DEFAULT`, then `Participating in existing transaction` for the repository call, then `Initiating transaction rollback`.

:::docs https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html
"In proxy mode (which is the default), only external method calls coming in through the proxy are intercepted. This means that self-invocation (in effect, a method within the target object calling another method of the target object) does not lead to an actual transaction at runtime even if the invoked method is marked with `@Transactional`."
:::

That log line names two settings you did not write. **Propagation** says what to do when a transaction already exists; the default, `REQUIRED`, joins it, which is why the repository call "participates". **Isolation** says how much of other transactions' work this one can see; `DEFAULT` means "whatever the database does", and lesson 13 shows what that costs. In Python terms, `@Transactional` is SQLAlchemy's `with session.begin():` as a decorator that the container applies, so it wraps only calls that go through the container's object.

:::trap A call to this.deposit is not a call through the proxy
`@Transactional` on a method is a note to the proxy, not code inside the method. A call from another method of the same object goes straight to `this` and never meets the proxy, so the note is never read. The same applies to `private` methods, which a proxy cannot intercept at all. And check the import: `jakarta.transaction.Transactional` is a different annotation from `org.springframework.transaction.annotation.Transactional`; the course check accepts only Spring's.
:::

:::yourturn Deposit twice
A colleague adds an unannotated method to `AccountService` and calls it from a new controller endpoint:

```java
public void depositTwice(Long id, BigDecimal amount) {
  deposit(id, amount);
  deposit(id, amount);
}
```

(a) How many transactions are started? (b) If the second ledger save fails, what does Alice's row hold? (c) Give two fixes.

---

(a) None of Ledger's own. The controller calls `depositTwice` on the proxy, but `depositTwice` has no annotation, so the proxy calls straight through, and the two inner calls go to `this`. (b) Without a surrounding transaction, each repository call runs in its own short transaction, the one Spring Data puts on its own methods. `findById` returns an `Account` that is no longer managed once that short transaction ends, so `account.deposit` changes an object nobody will flush, and Alice's row keeps 100.00. Each `save` commits its `INSERT` on its own, so the first ledger row exists, claiming a balance of 125.00 that the `accounts` table never had, and the second failure undoes nothing. The books are wrong even when nothing fails. (c) Annotate `depositTwice` with `@Transactional`, so both inner calls run inside one transaction that the proxy opened; or move the loop into another bean that calls `accountService.deposit(...)` twice, so each call crosses the proxy.
:::

## A double cannot count cents

The balance is a `BigDecimal`, not a `double`, and Ledger is strict about it. A **`BigDecimal`** is an exact decimal stored as an unscaled integer and a **scale**, the number of digits after the point: 125.0000 is 1250000 with scale 4. It is Python's `decimal.Decimal`. A `double` is a binary fraction, and most decimal fractions have no exact binary form. We asked `jshell`, the JDK's interactive shell:

| Expression | Result |
|---|---|
| `0.1 + 0.2` (double) | `0.30000000000000004` |
| `new BigDecimal(0.1)` (built from a double) | `0.1000000000000000055511151231257827021181583404541015625` |
| `new BigDecimal("0.125").setScale(2, HALF_EVEN)` / `"0.135"` | `0.12` / `0.14` |
| `new BigDecimal("0.125").setScale(2, HALF_UP)` | `0.13` |
| `new BigDecimal("100.00").equals(new BigDecimal("100.0000"))` | `false` (`compareTo` gives `0`) |

The second row is the warning: a `BigDecimal` built from a `double` copies the double's error, so build money from strings. **HALF_EVEN**, "banker's rounding", sends an exact half to the even neighbour, so roundings cancel over many operations instead of drifting upwards as with `HALF_UP`. `Money` keeps these rules in one class:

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

  public static final int SCALE = 4;                 // matches NUMERIC(19,4)
  public static final int DISPLAY_SCALE = 2;         // what the API shows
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

`Account.java` imports `dev.ledger.money.Money`, its public constructor stores `this.balance = Money.normalize(openingBalance);`, and it gains the only method that may raise a balance:

```java
  /** The entity owns its arithmetic: nobody outside can set an arbitrary balance. */
  public void deposit(BigDecimal amount) {
    if (!Money.isPositive(amount)) {
      throw new IllegalArgumentException("deposit amount must be positive: " + amount); // a RuntimeException
    }
    this.balance = Money.add(this.balance, amount);
  }
```

:::yourturn Round it, compare it
(a) What does `Money.format` return for `125.0050` and for `125.0150`? (b) Alice's reloaded balance is `125.0000`. Does `new BigDecimal("125.00").equals(balance)` hold? What does `DepositServiceTest` use instead, and why?

---

(a) `125.00` and `125.02`. Both are exact halves at two decimals. For `125.0050` the neighbours are 125.00 and 125.01, and the even last digit is 0. For `125.0150` they are 125.01 and 125.02, and the even one is 2. (b) No. `equals` compares value *and* scale, and scale 2 is not scale 4. The test uses AssertJ's `isEqualByComparingTo("25.00")`, which uses `compareTo`, where 125.00 and 125.0000 are equal. Use `compareTo` for money everywhere, including `withdraw` in lesson 12.
:::

## Money leaves the server as words, not figures

The server now holds 125.0000 exactly. The next hop is JSON, which hands numbers to the reader's own number type. In every JavaScript client, Angular included, that is a `double`, the type that printed `0.30000000000000004` above. Jackson 3, Spring Boot 4's JSON library, writes a `BigDecimal` as a JSON number by default.

:::keyidea Money is written in words
A JSON number is the figure on a cheque, fed to the reader's own calculator. A JSON string is the amount in words, copied exactly. Ledger writes every amount in words, `"balanceAfter":"125.00"`, and the Angular client keeps it a `string`.
:::

`MoneySerializer` changes the default for every `BigDecimal` the app writes. Reading is unchanged: Jackson binds both `"25.00"` and `25` into a `BigDecimal` (`MoneyWireFormatTest` checks both directions).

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
@JacksonComponent
public class MoneySerializer extends ValueSerializer<BigDecimal> {

  @Override
  public void serialize(BigDecimal value, JsonGenerator generator, SerializationContext context) {
    generator.writeString(Money.format(value));     // 125.0000 → "125.00"; Jackson 3 exceptions are unchecked
  }
}
```

```diagram
{
  "figure": "11.5",
  "caption": "The same `BigDecimal` leaves the server either as a number the browser will reinterpret, or as a string it will copy exactly.",
  "look": "Look at the lower path: nothing fails on the server; the number simply arrives in JavaScript as a double, where 0.1 + 0.2 is 0.30000000000000004.",
  "type": "boxes",
  "width": 468,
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
    },
    {
      "line": "muted",
      "label": "without MoneySerializer"
    }
  ],
  "nodes": [
    {
      "id": "b",
      "label": "BigDecimal",
      "sub": "125.0000",
      "x": 0,
      "y": 56,
      "w": 89,
      "h": 44,
      "role": "backend",
      "mono": true
    },
    {
      "id": "s",
      "label": "MoneySerializer",
      "sub": "@JacksonComponent",
      "x": 116,
      "y": 6,
      "w": 134,
      "h": 44,
      "role": "backend",
      "mono": true,
      "accent": true
    },
    {
      "id": "j1",
      "label": "\"125.00\"",
      "sub": "JSON string",
      "x": 356,
      "y": 6,
      "w": 107,
      "h": 44,
      "role": "frontend",
      "mono": true
    },
    {
      "id": "d",
      "label": "Jackson default",
      "x": 116,
      "y": 108,
      "w": 134,
      "h": 44,
      "role": "backend"
    },
    {
      "id": "j2",
      "label": "125.0000",
      "sub": "→ JS double",
      "x": 356,
      "y": 108,
      "w": 107,
      "h": 44,
      "role": "failure",
      "mono": true
    }
  ],
  "edges": [
    {
      "from": "b",
      "to": "s"
    },
    {
      "from": "s",
      "to": "j1",
      "label": "writeString",
      "mono": true
    },
    {
      "from": "b",
      "to": "d",
      "style": "muted"
    },
    {
      "from": "d",
      "to": "j2",
      "label": "number",
      "style": "muted"
    }
  ]
}
```

Why a `@JacksonComponent`, when a `@Configuration` class customising the `JsonMapper` works in the running app too? Because `DepositControllerTest` is a `@WebMvcTest`, a **test slice**: a Spring context that loads only the web layer. `@JacksonComponent` classes are on its list; `@Configuration` classes are not.

:::docs https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
"`@WebMvcTest` auto-configures the Spring MVC infrastructure and limits scanned beans to `@Controller`, `@ControllerAdvice`, `@JacksonComponent`, `@JsonComponent` (deprecated), `Converter`, …" and, elsewhere on the page: "Test slices exclude `@Configuration` classes from scanning."
:::

```diagram
{
  "figure": "11.6",
  "caption": "In a `@WebMvcTest` slice the `@Configuration` customizer is never loaded, so the controller test sees the default number format; the `@JacksonComponent` is loaded.",
  "look": "Look at the left result box: the running app would print \"25.00\", yet the slice test sees 25.0, because the class that fixes it was filtered out of the slice.",
  "type": "compare",
  "width": 468,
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
      "box": "dashed",
      "label": "not loaded"
    }
  ],
  "left": {
    "title": "`@Configuration` customizer",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "c",
          "label": "AccountController",
          "x": 27,
          "y": 6,
          "w": 178,
          "h": 36,
          "role": "backend",
          "mono": true
        },
        {
          "id": "k",
          "label": "JacksonMoneyConfig",
          "sub": "excluded from slice",
          "x": 27,
          "y": 80,
          "w": 178,
          "h": 44,
          "role": "failure",
          "mono": true,
          "dashed": true
        },
        {
          "id": "r",
          "label": "\"amount\": 25.0",
          "sub": "test expected \"25.00\"",
          "x": 27,
          "y": 162,
          "w": 178,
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
              "x": 11,
              "y": 24
            },
            {
              "x": 11,
              "y": 184
            }
          ]
        }
      ]
    }
  },
  "right": {
    "title": "`@JacksonComponent`",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "c",
          "label": "AccountController",
          "x": 27,
          "y": 6,
          "w": 178,
          "h": 36,
          "role": "backend",
          "mono": true
        },
        {
          "id": "k",
          "label": "MoneySerializer",
          "sub": "included in slice",
          "x": 27,
          "y": 80,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true,
          "accent": true
        },
        {
          "id": "r",
          "label": "\"amount\": \"25.00\"",
          "x": 27,
          "y": 162,
          "w": 178,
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
  "verdict": "Same JSON in production either way; only one is visible to the controller tests."
}
```

Checked: we replaced the annotation with a `@Configuration` class that registered the same serializer through a `JsonMapperBuilderCustomizer`. `MoneyWireFormatTest`, a full `@SpringBootTest`, stayed green; `DepositControllerTest` failed with `expected: "25.00" but was: 25.0`.

:::trap Jackson 2 code is not Jackson 3 code
Boot 4 ships Jackson 3; most snippets online are Jackson 2. Packages moved from `com.fasterxml.jackson` to `tools.jackson` (annotations stay in `com.fasterxml.jackson.annotation`), `JsonSerializer` became `ValueSerializer`, `SerializerProvider` became `SerializationContext`, `@JsonComponent` became `@JacksonComponent`, and exceptions are unchecked. A Boot 3 serializer does not compile here.
:::

:::yourturn What the browser does with it
Two deposit responses arrive in the Angular app, one with `"amount":"0.10"` and one with `"amount":"0.20"`. (a) What is `r1.amount + r2.amount` in JavaScript? (b) What would it have been if the server had sent JSON numbers? (c) So how should the client add money?

---

(a) `"0.100.20"`: `+` on two strings concatenates. (b) `0.30000000000000004`: both values become doubles. (c) It should not. The server is the only place that does money arithmetic, in `BigDecimal`; the client displays the strings it receives. When lesson 16 shows a total across accounts, it formats each value for display, and lesson 21 shows each row's `balanceAfter`, which the server computed.
:::

:::tryit Deposit into Alice's account
Start the backend: from the repository root run `npx nx serve ledger-api` (it runs `./mvnw -B -ntp -pl ledger-app -am spring-boot:run` in `apps/ledger-api`) and wait for `Started LedgerApplication`. In a second terminal:

```bash
curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"25.00"}'
curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":0.1}'
curl -s localhost:8080/api/accounts/1
```

**Predict first.** The HTTP status of each deposit; the `amount` and `balanceAfter` in each response, with or without quotes; Alice's final balance.

**Where to look.** The response bodies. Ours were `{"id":1,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"125.00",…,"reference":"DEP-A29B418C"}`, then `"amount":"0.10","balanceAfter":"125.10"` (both `201`), and `GET` returned `"balance":"125.10"`. A number went in; a string came out. The in-memory database restarts from `V2`, so Alice is back at 100.00 after a restart.
:::

## The start tag is red before you type a line

The new constructor parameter has one more consequence. `AccountServiceTest` (lesson 03) and `AccountServiceNormalisationTest` (lesson 08) build `AccountService` by hand. The start tag already contains their updated versions, which pass `mock(TransactionRepository.class)` as the new middle argument. You do not edit them; like every test in this course they are course-owned. Until your code matches them, `ledger-core` does not compile and Maven runs no test at all.

```diagram
{
  "figure": "11.7",
  "caption": "The updated tests call a three-argument constructor that your `AccountService` does not have yet, so the whole module fails to compile.",
  "look": "Look at the red arrow: the tests are already right, and the only fix is on the `AccountService` side.",
  "type": "boxes",
  "width": 468,
  "legend": [
    {
      "role": "infra",
      "label": "course-owned test (start tag)"
    },
    {
      "role": "backend",
      "label": "your code"
    },
    {
      "line": "accent",
      "label": "does not compile yet"
    }
  ],
  "nodes": [
    {
      "id": "t1",
      "label": "AccountServiceTest",
      "sub": "lesson 03",
      "x": 0,
      "y": 0,
      "w": 178,
      "h": 44,
      "role": "infra",
      "mono": true
    },
    {
      "id": "t2",
      "label": "…NormalisationTest",
      "sub": "lesson 08",
      "x": 0,
      "y": 90,
      "w": 178,
      "h": 44,
      "role": "infra",
      "mono": true
    },
    {
      "id": "s",
      "label": "AccountService",
      "sub": "(repo, clock): 2 params",
      "x": 290,
      "y": 45,
      "w": 178,
      "h": 44,
      "role": "backend",
      "mono": true
    }
  ],
  "edges": [
    {
      "from": "t1",
      "to": "s",
      "label": "3 arguments",
      "style": "accent"
    },
    {
      "from": "t2",
      "to": "s",
      "label": "3 arguments",
      "style": "muted"
    }
  ]
}
```

:::worked Red, redder, green
Run the lesson-11 tests (step 10 of the task) three times: at the start tag, after creating the `dev.ledger.transaction` package, and after changing the constructor. What does each run print?

**Solution.** The compiler reads the tests before it runs any of them.

| Run | Your code | First error (paths shortened) |
|---|---|---|
| 1 | start tag | `AccountServiceTest.java:[9,30] package dev.ledger.transaction does not exist` |
| 2 | `Transaction`, `TransactionType`, `TransactionRepository` added | `AccountServiceTest.java:[31,42] constructor AccountService in class dev.ledger.account.AccountService cannot be applied to given types;` with `required: dev.ledger.account.AccountRepository,java.time.Clock` and `found: …AccountRepository,dev.ledger.transaction.TransactionRepository,java.time.Clock` |
| 3 | three-argument constructor | compiles; the lesson-11 tests now run and fail or pass on behaviour |

Those are our runs against the start tag. In run 2, `required` is what your class offers and `found` is what the test passes; the fix is in `AccountService`, never in the test.
:::

## Your task

:::recipe
All paths are under `apps/ledger-api/`. The start tag added `DepositServiceTest`, `DepositControllerTest` and `MoneyWireFormatTest`, relaxed `BankControllerTest` to accept string money, and updated `AccountServiceTest` and `AccountServiceNormalisationTest` to the three-argument constructor. The build is red until step 5 is done.

**ledger-core**
1. Create `src/main/resources/db/migration/V3__create_transactions.sql` (listing above).
2. Create the package `dev.ledger.transaction` with `TransactionType`, `Transaction` and `TransactionRepository` (listings above).
3. Create `dev/ledger/money/Money.java` (listing above).
4. `Account.java`: import `dev.ledger.money.Money`, `this.balance = Money.normalize(openingBalance);` in the public constructor, and the `deposit(BigDecimal)` method right after that constructor.
5. `AccountService.java`: the `transactions` field, the three-argument constructor, `deposit` and `nextReference` at the end of the class, after `openAccount` (listing above). Imports: `dev.ledger.money.Money`, `dev.ledger.transaction.Transaction`, `dev.ledger.transaction.TransactionRepository`, `java.util.UUID`, `org.springframework.transaction.annotation.Transactional`.

**ledger-app** (package `dev.ledger.account` unless noted)

6. `DepositRequest.java`:
   ```java
   package dev.ledger.account;

   import jakarta.validation.constraints.DecimalMin;
   import jakarta.validation.constraints.NotNull;
   import java.math.BigDecimal;

   /** Body of POST /api/accounts/{id}/deposits. Arrives as a JSON string ("25.00") or number — Jackson binds both into BigDecimal. */
   public record DepositRequest(
       @NotNull(message = "amount is required")
       @DecimalMin(value = "0.01", message = "amount must be at least 0.01")
       BigDecimal amount) {}
   ```
7. `TransactionResponse.java`:
   ```java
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
8. `AccountController.java`: import `dev.ledger.transaction.Transaction` and `org.springframework.http.HttpStatus`, and add at the end of the class, after `open`:
   ```java
   @PostMapping("/{id}/deposits")
   public ResponseEntity<TransactionResponse> deposit(@PathVariable Long id, @Valid @RequestBody DepositRequest request) {
     Transaction entry = accountService.deposit(id, request.amount());
     return ResponseEntity.status(HttpStatus.CREATED).body(TransactionResponse.from(entry));
   }
   ```
9. `dev/ledger/config/MoneySerializer.java` (listing above).
10. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-11 -Dsurefire.failIfNoSpecifiedTests=false`. Then press **Check my work** in the course UI, or run `npm run check -- 11 --repo practice` from the course root.
:::

Checked: against the answer key the lesson-11 group ran `8 test(s) in 3 class(es)` and the shape check printed `Checked: deposits are atomic and money is a string on the wire.`

The checks run `DepositServiceTest` (Dana's 10.00 + 15.00 = 25.00 with one row; Frank's 40.00 survives a failed save), `DepositControllerTest` (201 with string money, 400, 404) and `MoneyWireFormatTest`, then read your sources for steps 1 to 9. Lesson 12 reuses every piece for two accounts and the first rule that can say no.

:::answers
1. It was never sent. `account.deposit` changed only the managed object, and Hibernate sends the `UPDATE` at commit. The `RuntimeException` from `save` passed through the proxy, which rolled back instead, so Frank still has 40.00.
2. The transaction is opened by the proxy Spring injects in place of your object. A call from the controller crosses it; a call from inside the object goes to `this` and never does.
3. JavaScript reads JSON numbers into doubles, where `0.1 + 0.2` is `0.30000000000000004`; a string is copied exactly. `@WebMvcTest` loads `@JacksonComponent` beans and excludes `@Configuration` classes, so only the component is present in the app and in the controller tests alike.

*All or nothing is something the proxy does around your method, not something your method does.*
:::

## Takeaways

1. A deposit is two writes. `@Transactional` makes them one unit: the proxy commits when the method returns and rolls back when a `RuntimeException` escapes; a managed entity's change reaches the database only at the flush.
2. `@Transactional` works only for calls that pass through the Spring proxy; self-invocation and private methods get no transaction, and checked exceptions commit unless listed in `rollbackFor`.
3. Money is a `BigDecimal` built from strings, scaled to 4 and rounded `HALF_EVEN` in one `Money` class, and it travels as a JSON string written by a `@JacksonComponent` serializer.

## Suggested reading

- [Spring Framework — Understanding declarative transactions](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-decl-explained.html): the proxy picture behind Figure 11.4.
- [Spring Framework — Using @Transactional](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html): the settings table and the self-invocation note.
- [Spring Framework — Rolling back](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/rolling-back.html): checked exceptions and `rollbackFor`.
- [Spring Framework — Transaction propagation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html): `REQUIRED`, which lesson 12's transfer relies on.
- [Spring Boot — JSON](https://docs.spring.io/spring-boot/reference/features/json.html): Jackson 3 and `@JacksonComponent`.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): what each test slice loads.
- [Java 21 — BigDecimal](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html): unscaled value and scale, and the `BigDecimal(double)` warning.
