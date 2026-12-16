---
id: "12"
slug: "12-transfers"
title: "Transfers"
phase: 2
minutes: 75
concepts:
  - { name: "Spring Framework — transaction propagation", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html" }
  - { name: "Spring Framework — singleton beans with prototype-bean dependencies", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html" }
  - { name: "RFC 9110 — 422 Unprocessable Content", url: "https://www.rfc-editor.org/rfc/rfc9110#status.422" }
  - { name: "Spring Framework — error responses (ProblemDetail)", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html" }
  - { name: "HttpStatus (Spring Framework 7.0 API)", url: "https://docs.spring.io/spring-framework/docs/7.0.x/javadoc-api/org/springframework/http/HttpStatus.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferResult.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/InsufficientFundsException.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/SameAccountTransferException.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferRequest.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java"
prereqs: ["03", "06", "11"]
figures: 6
---

:::questions
1. **Nothing written, still a transaction.** A 40.00 transfer from Alice to Bob sends six statements: 2 `select`, 2 `insert`, 2 `update`. Bob's attempt to send Alice 500.00 sends the 2 `select`s and nothing else, and answers 422. If the refused transfer writes nothing, what is `@Transactional` doing there?
2. **A new object every time, once.** `ReferenceGenerator` is a prototype bean: every request for it builds a fresh one. Inject it into `TransferService` and the second transfer's reference is `LDG-2103-2`, from the same generator as the first. Why?
3. **Both are your fault, but not equally.** A body without `toAccountId` gets a 400. A perfectly formed request to move 500.00 out of Bob's 90.00 gets a 422 with `"shortfall":"410.00"`. Who decides which code, and on what grounds?

*Guess first. The first answer is about a write that might come later. The second is about when injection happens. The third is about the difference between a form you cannot read and a cheque that bounces.*
:::

Lesson 11 gave Ledger its first movement of money: a deposit, one balance change plus one ledger row, made atomic by `@Transactional`, with every amount on the wire as a string. After it, Alice has 125.00 and Bob still has the 50.00 that `V2` gave him. Money can enter Ledger but cannot move between accounts. This lesson adds `POST /api/transfers`. It is the deposit done twice in opposite directions inside one transaction, and it is the first operation the bank can refuse. The example for the whole lesson is one request: Alice sends Bob 40.00. After it, Alice has 85.00, Bob has 90.00, and two ledger rows share one reference.

## A transfer is a deposit done twice, in opposite directions

A transfer touches two accounts, so it writes two balances and two ledger rows. Accountants call this **double-entry bookkeeping**: every movement is recorded twice, once as money leaving (a debit) and once as money arriving (a credit), and the two entries carry the same reference so an auditor can pair them. Ledger's `TransactionType` has had the two values since lesson 11: `TRANSFER_OUT` on the sender's side, `TRANSFER_IN` on the receiver's (Figure 12.1).

```diagram
{
  "figure": "12.1",
  "caption": "One transfer of 40.00 changes two balances and adds two ledger rows that carry the same reference.",
  "look": "Look at the reference in the two new rows of (b): it is the same LDG-6FEA-1, which is the only thing that ties the debit to the credit.",
  "type": "panels",
  "width": 468,
  "legend": [
    {
      "role": "infra",
      "label": "database row"
    },
    {
      "box": "accent",
      "label": "the pair this lesson adds"
    }
  ],
  "panels": [
    {
      "title": "(a) before: after lesson 11's deposit",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "a",
            "label": "Alice",
            "sub": "125.0000",
            "role": "infra",
            "mono": true,
            "x": 4,
            "y": 6,
            "w": 100,
            "h": 44
          },
          {
            "id": "b",
            "label": "Bob",
            "sub": "50.0000",
            "role": "infra",
            "mono": true,
            "x": 114,
            "y": 6,
            "w": 100,
            "h": 44
          },
          {
            "id": "t",
            "label": "transactions",
            "sub": "1 row: DEPOSIT 25.00",
            "role": "infra",
            "mono": true,
            "x": 4,
            "y": 84,
            "w": 210,
            "h": 44
          }
        ]
      }
    },
    {
      "title": "(b) after Alice → Bob 40.00",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "a",
            "label": "Alice",
            "sub": "85.0000",
            "role": "infra",
            "mono": true,
            "x": 4,
            "y": 6,
            "w": 100,
            "h": 44
          },
          {
            "id": "b",
            "label": "Bob",
            "sub": "90.0000",
            "role": "infra",
            "mono": true,
            "x": 114,
            "y": 6,
            "w": 100,
            "h": 44
          },
          {
            "id": "t",
            "label": "+ OUT 40 · + IN 40",
            "sub": "both LDG-6FEA-1",
            "role": "infra",
            "mono": true,
            "accent": true,
            "x": 4,
            "y": 84,
            "w": 210,
            "h": 44
          }
        ]
      }
    }
  ]
}
```

:::keyidea A cheque and its stub
When Alice pays Bob, her page in the ledger gets a debit line and Bob's page gets a credit line, both with the same cheque number. Write one line without the other and the book no longer balances. In Ledger the pages are `accounts` rows, the lines are `transactions` rows, and the cheque number is the `reference`.
:::

The entity gets the two factories next to lesson 11's `deposit` in `Transaction.java`:

```java
  public static Transaction transferOut(Long accountId, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
    return new Transaction(accountId, TransactionType.TRANSFER_OUT, amount, balanceAfter, occurredAt, reference);
  }

  public static Transaction transferIn(Long accountId, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
    return new Transaction(accountId, TransactionType.TRANSFER_IN, amount, balanceAfter, occurredAt, reference);
  }
```

## One transaction around four writes

The deposit lived in `AccountService` because it touched one account. A transfer touches two, so it gets its own service in a new feature package, `dev.ledger.transfer`, in `ledger-core`:

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`**
```java
package dev.ledger.transfer;

import com.google.common.base.Preconditions;
import dev.ledger.account.Account;
import dev.ledger.account.AccountNotFoundException;
import dev.ledger.account.AccountRepository;
import dev.ledger.money.Money;
import dev.ledger.support.ReferenceGenerator;
import dev.ledger.transaction.Transaction;
import dev.ledger.transaction.TransactionRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Moves money between two accounts as ONE unit of work: two balance updates and two ledger rows
 * commit together or not at all. (Lesson 13 adds locking so two transfers cannot race.)
 */
@Service
public class TransferService {

  private final AccountRepository accounts;
  private final TransactionRepository transactions;
  private final Clock clock;
  private final ObjectProvider<ReferenceGenerator> referenceGenerators;   // a factory, not a generator

  public TransferService(AccountRepository accounts, TransactionRepository transactions, Clock clock,
      ObjectProvider<ReferenceGenerator> referenceGenerators) {
    this.accounts = accounts;
    this.transactions = transactions;
    this.clock = clock;
    // ReferenceGenerator is prototype-scoped. Injecting it directly would create ONE instance for this
    // singleton; the ObjectProvider lets us ask the container for a fresh one on every transfer.
    this.referenceGenerators = referenceGenerators;
  }

  @Transactional
  public TransferResult transfer(Long fromAccountId, Long toAccountId, BigDecimal amount) {
    Preconditions.checkArgument(Money.isPositive(amount), "amount must be positive: %s", amount);
    if (fromAccountId.equals(toAccountId)) {
      throw new SameAccountTransferException(fromAccountId);                         // → 400
    }
    Account from = accounts.findById(fromAccountId).orElseThrow(() -> new AccountNotFoundException(fromAccountId));
    Account to = accounts.findById(toAccountId).orElseThrow(() -> new AccountNotFoundException(toAccountId));

    from.withdraw(amount); // throws InsufficientFundsException → whole transaction rolls back
    to.deposit(amount);

    Instant now = Instant.now(clock);
    String reference = referenceGenerators.getObject().next();                          // a NEW prototype per call
    BigDecimal normalised = Money.normalize(amount);
    transactions.save(Transaction.transferOut(from.getId(), normalised, from.getBalance(), now, reference));
    transactions.save(Transaction.transferIn(to.getId(), normalised, to.getBalance(), now, reference));

    return new TransferResult(reference, from.getId(), to.getId(), normalised, now, from.getBalance(), to.getBalance());
  }
}
```

`Preconditions.checkArgument` is the Guava method from lesson 08; it throws `IllegalArgumentException` with the formatted message. `TransferResult` is a record (lesson 04's immutable data carrier) holding everything a receipt needs.

The four writes go through two repositories, and each repository method is itself transactional: Spring Data puts `@Transactional` on its implementation. So why are they not four separate transactions? Because of **propagation**, the rule for a transactional method called while a transaction is already open. The default, `REQUIRED`, means "join the caller's transaction if there is one, otherwise start one". `transfer` is called through the proxy and opens the transaction; every repository call inside it joins. Lesson 11's debug log showed the same thing for one write: `Participating in existing transaction`.

```diagram
{
  "figure": "12.2",
  "caption": "The transfer opens one transaction and every repository call joins it; the two `UPDATE`s are sent at commit, after both `INSERT`s.",
  "look": "Look at message 7: one commit carries all four writes. There is no commit between the two accounts.",
  "type": "sequence",
  "width": 468,
  "legend": [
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
      "id": "ctl",
      "label": "Controller",
      "role": "backend"
    },
    {
      "id": "px",
      "label": "proxy",
      "sub": "REQUIRED",
      "role": "backend"
    },
    {
      "id": "svc",
      "label": "TransferService",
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
      "from": "ctl",
      "to": "px",
      "label": "transfer(1, 2, 40.00)",
      "mono": true,
      "step": 1
    },
    {
      "from": "px",
      "to": "svc",
      "label": "begin, call",
      "step": 2
    },
    {
      "from": "svc",
      "to": "db",
      "label": "select ×2",
      "mono": true,
      "step": 3
    },
    {
      "from": "svc",
      "to": "svc",
      "label": "withdraw · deposit",
      "mono": true,
      "step": 4
    },
    {
      "from": "svc",
      "to": "db",
      "label": "insert ×2 (joined)",
      "mono": true,
      "step": 5
    },
    {
      "from": "svc",
      "to": "px",
      "label": "TransferResult",
      "style": "dashed",
      "step": 6
    },
    {
      "from": "px",
      "to": "db",
      "label": "update ×2 · commit",
      "mono": true,
      "style": "accent",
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

:::worked Alice sends Bob 40.00
Alice has 125.00 and Bob 50.00. Trace the statements and the committed balances for `transfer(1, 2, 40.00)`, then for Bob's `transfer(2, 1, 500.00)` right after it.

**Solution.** The service's lines run in order; the flush happens at the end.

| Step | Java | SQL sent (from the log) | Alice committed | Bob committed |
|---|---|---|---|---|
| 1 | load `from`, load `to` | `select … where a1_0.id=?` ×2 | 125.0000 | 50.0000 |
| 2 | `from.withdraw(40)`, `to.deposit(40)` | none (managed objects only) | 125.0000 | 50.0000 |
| 3 | `getObject().next()` | none; log: `ReferenceGenerator ready (prefix LDG-6FEA)` | 125.0000 | 50.0000 |
| 4 | save OUT, save IN | `insert into transactions …` ×2 | 125.0000 | 50.0000 |
| 5 | return, commit | `update accounts set balance=? … where id=?` ×2 | **85.0000** | **90.0000** |

For 500.00 from Bob: step 1 runs (two `select`s), then `withdraw` finds 90.0000 < 500.00 and throws `InsufficientFundsException` with a shortfall of 410.0000. Nothing else is sent; the proxy rolls back a transaction that wrote nothing. Those are the statements our log showed for both requests.
:::

:::yourturn Move the check
A colleague reorders `transfer` so the two `transactions.save(...)` calls come first and `from.withdraw(amount); to.deposit(amount);` come last (the ledger rows' `balanceAfter` would then need computing by hand, but ignore that). Bob tries to send 500.00 again. (a) Which statements reach the database before the exception? (b) What do the tables hold afterwards? (c) So what is the answer to opening question 1?

---

(a) The two `select`s and the two `insert`s: `save` on an `IDENTITY` entity inserts immediately, to learn the generated id. (b) Exactly what they held before. `withdraw` throws, the `RuntimeException` passes through the proxy, and the rollback discards both inserted rows. No `UPDATE` was ever sent. (c) The transaction is what turns "nothing was written" from a fact about today's line order into a guarantee. Any later write that fails, in any order, undoes everything since `transfer` began.
:::

## The rule belongs to the account

Who decides that Bob cannot send 500.00? Not the controller, and not even the service. The rule "a balance never goes below zero" is a fact about accounts, so it lives on `Account`, next to lesson 11's `deposit`:

```java
  /** The invariant lives here: a balance can never go below zero. */
  public void withdraw(BigDecimal amount) {
    if (!Money.isPositive(amount)) {
      throw new IllegalArgumentException("withdrawal amount must be positive: " + amount);
    }
    if (this.balance.compareTo(amount) < 0) {                       // compareTo, never equals, for money
      throw new InsufficientFundsException(this.id, Money.subtract(amount, this.balance));   // the shortfall
    }
    this.balance = Money.subtract(this.balance, amount);
  }
```

An **invariant** is a condition that must hold after every operation, whoever calls it. Putting it in the entity means there is no path that changes a balance without passing the check: the field is private, and `deposit` and `withdraw` are its only writers. The exception it throws is a `RuntimeException`, so it rolls the transaction back (lesson 11's rule), and it carries the data the API will need:

**`apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/InsufficientFundsException.java`**
```java
package dev.ledger.transfer;

import java.math.BigDecimal;

/** A business rule, not a bug: the account simply does not hold enough. The API maps it to 422. */
public class InsufficientFundsException extends RuntimeException {

  private final Long accountId;
  private final BigDecimal shortfall;

  public InsufficientFundsException(Long accountId, BigDecimal shortfall) {
    super("Account " + accountId + " is short by " + shortfall.toPlainString());
    this.accountId = accountId;
    this.shortfall = shortfall;
  }

  public Long getAccountId() { return accountId; }
  public BigDecimal getShortfall() { return shortfall; }
}
```

:::trap A correct transfer is not a safe transfer
This version is right for one request at a time. Two transfers that load Alice's row at the same moment both see 85.00, both pass `withdraw`, and the second `UPDATE` overwrites the first. Nothing in this lesson's tests runs transfers concurrently. Lesson 13 runs 40 at once against exactly this code and watches it lose money.
:::

:::yourturn A checked shortfall
Suppose `InsufficientFundsException` extended `Exception` instead, and `transfer` declared `throws InsufficientFundsException`. (a) Bob sends 500.00: does the proxy commit or roll back, and does it matter today? (b) Give an order of the lines in `transfer` where it would matter.

---

(a) It commits: checked exceptions do not trigger rollback by default (lesson 11, Your turn 11.1). Today it does not matter, because `withdraw` throws before anything is written and before any managed entity has changed, so the commit has nothing to flush. (b) Any order where a write or an entity change happens before `withdraw` throws: for example `to.deposit(amount)` first. Then the commit would flush the receiver's raised balance while the sender keeps hers, creating money out of nothing. Keep domain exceptions unchecked, or list them in `rollbackFor`.
:::

## A fresh `ReferenceGenerator` per transfer

Every transfer needs a new reference. Lesson 03 built the generator: a `@Scope("prototype")` bean with a random prefix and a counter, so `LDG-6FEA-1` means "generator 6FEA, first reference". A **prototype** bean is the opposite of the default **singleton**: the container builds a new instance each time one is requested, instead of sharing one.

`TransferService` is a singleton. The container builds it once, at startup, and injects its constructor arguments then. If one of those arguments is a prototype, the container builds one prototype instance for that injection point and that is the end of it.

:::docs https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html
"If you dependency-inject a prototype-scoped bean into a singleton-scoped bean, a new prototype bean is instantiated and then dependency-injected into the singleton bean. The prototype instance is the sole instance that is ever supplied to the singleton-scoped bean."
:::

**`ObjectProvider<T>`** (package `org.springframework.beans.factory`) solves it. It is an injectable handle on the container's lookup for `T`. Injecting it builds nothing; each call to `getObject()` asks the container at that moment, and for a prototype that means a new instance. In Python terms, it is the difference between passing a function a `Generator()` and passing it the class `Generator` to call when needed.

```diagram
{
  "figure": "12.3",
  "caption": "A prototype injected into a singleton is created once, at startup; an `ObjectProvider` asks the container again on every transfer.",
  "look": "Look at the right-hand side: one `getObject()` arrow per transfer (badges 1 and 2), each to a different generator, so every reference ends in -1.",
  "type": "compare",
  "width": 468,
  "legend": [
    {
      "role": "backend",
      "label": "Spring beans"
    },
    {
      "role": "failure",
      "label": "shared by mistake"
    }
  ],
  "left": {
    "title": "inject ReferenceGenerator",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "s",
          "label": "TransferService",
          "sub": "built once",
          "x": 21,
          "y": 6,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true
        },
        {
          "id": "g",
          "label": "LDG-2103",
          "sub": "…-1, then …-2",
          "x": 21,
          "y": 110,
          "w": 178,
          "h": 44,
          "role": "failure",
          "mono": true
        }
      ],
      "edges": [
        {
          "from": "s",
          "to": "g",
          "label": "field, set at startup"
        }
      ]
    }
  },
  "right": {
    "title": "inject ObjectProvider",
    "spec": {
      "type": "boxes",
      "nodes": [
        {
          "id": "s",
          "label": "TransferService",
          "sub": "built once",
          "x": 21,
          "y": 6,
          "w": 178,
          "h": 44,
          "role": "backend",
          "mono": true
        },
        {
          "id": "g1",
          "label": "LDG-6FEA",
          "sub": "…-1",
          "x": 0,
          "y": 110,
          "w": 98,
          "h": 44,
          "role": "backend",
          "mono": true
        },
        {
          "id": "g2",
          "label": "LDG-D7F6",
          "sub": "…-1",
          "x": 123,
          "y": 110,
          "w": 98,
          "h": 44,
          "role": "backend",
          "mono": true,
          "accent": true
        }
      ],
      "edges": [
        {
          "from": "s",
          "to": "g1",
          "label": "getObject()",
          "mono": true,
          "step": 1
        },
        {
          "from": "s",
          "to": "g2",
          "label": "getObject()",
          "mono": true,
          "step": 2
        }
      ]
    }
  },
  "verdict": "Same bean definition; the difference is when the container is asked."
}
```

:::worked The test that catches a shared generator
`eachTransferGetsItsOwnReferenceGenerator` makes two 1.00 transfers from Ida to Jon and asserts that the second reference ends in `-1`. Trace both versions of the constructor.

**Solution.** Count the generators, then the counter of each.

| Moment | Plain `ReferenceGenerator` | `ObjectProvider<ReferenceGenerator>` |
|---|---|---|
| startup | one generator built for the field, prefix `LDG-2103` | nothing built; the provider is a handle |
| transfer 1 | `next()` → `LDG-2103-1` | `getObject()` builds one (log: `ReferenceGenerator ready`), `next()` → `…-1` |
| transfer 2 | same object, `next()` → `LDG-2103-2` | another `getObject()`, a new prefix, `next()` → `…-1` |

We ran the plain version: the test failed with `Expecting actual: "LDG-2103-2" to end with: "-1"`. With the provider it passes and the log prints `ReferenceGenerator ready (prefix …)` once per transfer. Prefixes are random; `LDG-6FEA` and `LDG-D7F6` are two we got.
:::

:::yourturn Three transfers
Ledger restarts and handles three transfers. Write the three references in each version, using `X`, `Y`, `Z` for random prefixes. Then say what `getObject()` would return if `ReferenceGenerator` were an ordinary singleton.

---

Plain injection: `LDG-X-1`, `LDG-X-2`, `LDG-X-3`, one generator created at startup and shared by every transfer. `ObjectProvider`: `LDG-X-1`, `LDG-Y-1`, `LDG-Z-1`, one generator per transfer. If the bean were a singleton, `getObject()` would return the one shared instance every time, so the provider version would also print `-1`, `-2`, `-3`: the provider does not create anything itself, it only asks the container, and the bean's scope decides what the container hands back.
:::

## When the bank says no: 422 versus 400

The API now has four ways to refuse a transfer, found at four different depths. Jackson and Bean Validation (lesson 06) check the shape of the body before the controller runs. The service checks the two ids. The entity checks the balance. Each failure surfaces as an exception, and lesson 06's `ApiExceptionHandler` turns exceptions into **problem details**, the RFC 9457 JSON error body with `type`, `title`, `status` and `detail`.

| Request | Who notices | Exception | HTTP |
|---|---|---|---|
| no `toAccountId`, amount `0` | Bean Validation on `TransferRequest` | `MethodArgumentNotValidException` | **400** `validation-failed`, `errors[]` |
| from = to | `TransferService` | `SameAccountTransferException` | **400** `same-account` |
| unknown account | `TransferService` | `AccountNotFoundException` | **404** `account-not-found` |
| balance < amount | `Account.withdraw` | `InsufficientFundsException` | **422** `insufficient-funds` |

The first two are requests the bank cannot act on as written. The last one is perfectly readable, and the bank declines it. HTTP has a code for exactly that.

:::docs https://www.rfc-editor.org/rfc/rfc9110#status.422
"The 422 (Unprocessable Content) status code indicates that the server understands the content type of the request content … and the syntax of the request content is correct, but it was unable to process the contained instructions."
:::

:::keyidea Rules live in the domain, status codes at the edge
A 400 is a form filled in wrong; a 422 is a correctly filled cheque that bounces. `Account.withdraw` decides *whether* money may move and knows nothing of HTTP; `ApiExceptionHandler` decides *how* the refusal looks and knows nothing of balances.
:::

```diagram
{
  "figure": "12.4",
  "caption": "A transfer request passes three gates, and the deeper the gate that refuses it, the more of the request was valid.",
  "look": "Look at the bottom layer: the 422 can only be raised after the body was valid and both accounts were found.",
  "type": "stack",
  "width": 468,
  "legend": [
    {
      "role": "frontend",
      "label": "the client's request"
    },
    {
      "role": "backend",
      "label": "Spring"
    },
    {
      "box": "accent",
      "label": "the gate that raises the 422"
    }
  ],
  "layers": [
    {
      "id": "req",
      "label": "POST /api/transfers",
      "sub": "JSON body",
      "role": "frontend",
      "mono": true
    },
    {
      "id": "val",
      "label": "@Valid TransferRequest",
      "sub": "shape: required fields, amount ≥ 0.01",
      "role": "backend",
      "mono": true
    },
    {
      "id": "svc",
      "label": "TransferService",
      "sub": "two different, existing accounts",
      "role": "backend",
      "mono": true
    },
    {
      "id": "acc",
      "label": "Account.withdraw",
      "sub": "balance ≥ amount",
      "role": "backend",
      "mono": true,
      "accent": true
    }
  ],
  "arrows": [
    {
      "from": "req",
      "to": "val",
      "label": "parsed"
    },
    {
      "from": "val",
      "to": "svc",
      "label": "valid"
    },
    {
      "from": "svc",
      "to": "acc",
      "label": "both loaded"
    }
  ],
  "side": [
    {
      "layer": "val",
      "text": "400 validation-failed"
    },
    {
      "layer": "svc",
      "text": "400 same-account · 404"
    },
    {
      "layer": "acc",
      "text": "422 insufficient-funds"
    }
  ]
}
```

The two new handlers in `ApiExceptionHandler` (plus two constants, `INSUFFICIENT_FUNDS` and `SAME_ACCOUNT`, under `https://ledger.dev/problems/`):

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java`** (additions)
```java
  /** 422: the request was well-formed and valid, the business rule said no. */
  @ExceptionHandler(InsufficientFundsException.class)
  ProblemDetail handleInsufficientFunds(InsufficientFundsException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, ex.getMessage());
    problem.setTitle("Insufficient funds");
    problem.setType(INSUFFICIENT_FUNDS);
    problem.setProperty("accountId", ex.getAccountId());     // extension members (RFC 9457)
    problem.setProperty("shortfall", ex.getShortfall());     // a BigDecimal: MoneySerializer writes "410.00"
    return problem;
  }

  @ExceptionHandler(SameAccountTransferException.class)
  ProblemDetail handleSameAccount(SameAccountTransferException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, ex.getMessage());
    problem.setTitle("Same account");
    problem.setType(SAME_ACCOUNT);
    problem.setProperty("accountId", ex.getAccountId());
    return problem;
  }
```

`HttpStatus.UNPROCESSABLE_CONTENT` is the RFC 9110 name for 422. Older code says `UNPROCESSABLE_ENTITY`, the WebDAV name, which Spring Framework 7.0 deprecates; same number. `setProperty` adds **extension members**, fields beyond the standard five, so the client can show "short by 410.00" without parsing the `detail` sentence. Figure 12.5 follows the refused request from the domain to the wire.

```diagram
{
  "figure": "12.5",
  "caption": "The refusal starts as an exception in the entity, rolls the transaction back on its way through the proxy, and becomes a 422 only at the web edge.",
  "look": "Look at message 5: the rollback happens before the handler runs, so by the time the 422 is written there is nothing left to undo.",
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
      "line": "dashed",
      "label": "exception or response"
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
      "role": "backend"
    },
    {
      "id": "svc",
      "label": "Service",
      "sub": "Bob.withdraw",
      "role": "backend"
    },
    {
      "id": "h",
      "label": "Handler",
      "sub": "advice",
      "role": "backend"
    }
  ],
  "messages": [
    {
      "from": "cli",
      "to": "ctl",
      "label": "POST 500.00",
      "step": 1
    },
    {
      "from": "ctl",
      "to": "px",
      "label": "transfer(2, 1, …)",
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
      "to": "px",
      "label": "InsufficientFunds",
      "style": "dashed",
      "step": 4
    },
    {
      "from": "px",
      "to": "px",
      "label": "rollback",
      "style": "accent",
      "step": 5
    },
    {
      "from": "px",
      "to": "ctl",
      "label": "rethrows",
      "style": "dashed",
      "step": 6
    },
    {
      "from": "ctl",
      "to": "h",
      "label": "maps it",
      "style": "dashed",
      "step": 7
    },
    {
      "from": "h",
      "to": "cli",
      "label": "422 problem+json",
      "style": "dashed",
      "step": 8
    }
  ]
}
```

:::tryit Send money, then too much
Start the backend (`npx nx serve ledger-api`, or `./mvnw -pl ledger-app -am spring-boot:run` in `apps/ledger-api`). Deposit 25.00 into Alice's account as in lesson 11, then:

```bash
curl -s -i -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}'
curl -s -i -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":2,"toAccountId":1,"amount":"500.00"}'
curl -s -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":1,"amount":"0"}'
```

**Predict first.** Each status code and `Content-Type`; both balances after the first call; the `shortfall` in the second; how many entries the third one's `errors` array has.

**Where to look.** The status line and the body. Ours: `201`, `{"reference":"LDG-6FEA-1",…,"amount":"40.00",…,"fromBalanceAfter":"85.00","toBalanceAfter":"90.00"}`; then `422` with `Content-Type: application/problem+json` and `{"detail":"Account 2 is short by 410.0000",…,"accountId":2,"shortfall":"410.00"}`; then `400` with two errors, `amount must be at least 0.01` and `toAccountId is required`. The `detail` sentence uses the stored scale (410.0000) while the `shortfall` member went through `MoneySerializer`.
:::

:::yourturn Classify them
For each request, give the status code and which line of code produces it. Alice has 85.00, Bob 90.00. (a) `{"fromAccountId":1,"toAccountId":2,"amount":"85.00"}` (b) `{"fromAccountId":1,"toAccountId":99,"amount":"1.00"}` (c) `{"fromAccountId":1,"toAccountId":2,"amount":"85.01"}` (d) `{"fromAccountId":2,"toAccountId":2,"amount":"1.00"}` (e) `{"fromAccountId":1,"toAccountId":2,"amount":"-5"}`

---

(a) 201: `withdraw` compares with `compareTo(amount) < 0`, and 85.00 is not less than 85.00, so Alice may go to exactly zero. (b) 404: the second `findById(...).orElseThrow(...)` in `TransferService`, mapped by lesson 06's handler. (c) 422 with `"shortfall":"0.01"`: `Account.withdraw`. (d) 400 `same-account`: the `fromAccountId.equals(toAccountId)` check, before any account is loaded. (e) 400 `validation-failed`: `@DecimalMin("0.01")` on `TransferRequest.amount`; the controller method never runs, and neither does `Preconditions.checkArgument`, which is there for callers that bypass the web layer.
:::

There is one failure no status code can fix. The client sends the 40.00 transfer, the network drops the response, and the client cannot tell whether the transfer happened (Figure 12.6).

```diagram
{
  "figure": "12.6",
  "caption": "A lost response leaves the client unable to tell a transfer that failed from one that committed, and a blind retry moves the money twice.",
  "look": "Look at the server row: there are two commits, and nothing on the server connects the second to the first.",
  "type": "timeline",
  "width": 468,
  "legend": [
    {
      "role": "frontend",
      "label": "client"
    },
    {
      "role": "backend",
      "label": "Spring"
    },
    {
      "role": "failure",
      "label": "lost"
    }
  ],
  "rows": [
    {
      "label": "client",
      "segments": [
        {
          "from": 0,
          "to": 1,
          "label": "POST",
          "role": "frontend"
        },
        {
          "from": 1,
          "to": 5,
          "label": "waiting",
          "role": "neutral"
        },
        {
          "from": 5,
          "to": 6,
          "label": "retry",
          "role": "frontend"
        }
      ]
    },
    {
      "label": "network",
      "segments": [
        {
          "from": 3,
          "to": 5,
          "label": "201 lost",
          "role": "failure"
        }
      ]
    },
    {
      "label": "server",
      "segments": [
        {
          "from": 1,
          "to": 3,
          "label": "transfer 1",
          "role": "backend"
        },
        {
          "from": 6,
          "to": 8,
          "label": "transfer 2",
          "role": "backend",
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
    4,
    5,
    6,
    7,
    8
  ],
  "markers": [
    {
      "t": 5,
      "label": "timeout"
    }
  ],
  "axis": "time →"
}
```

:::definition Idempotency key
A client-generated ID (typically a UUID in a header) sent with a request that must not run twice, such as `POST /api/transfers`. The server stores the key with the result, and a retry with the same key gets the stored result instead of a second transfer. Ledger does not implement one; any real payment API must.
:::

:::yourturn The retry
Without an idempotency key, the client above retries the identical request once after a timeout, and the first attempt had in fact committed. (a) What are Alice's and Bob's balances, and how many `TRANSFER_OUT` rows does Alice have? (b) Would `@Transactional` have prevented it?

---

(a) Alice 45.00, Bob 130.00, and two `TRANSFER_OUT` rows of 40.00 with different references, because each request asked the provider for a new generator. (b) No. Each request was its own complete, correct transaction. Atomicity protects one request from half-finishing; it says nothing about the same request arriving twice. That is the idempotency key's job.
:::

## Your task

:::recipe
All paths are under `apps/ledger-api/`. The start tag added `TransferServiceTest` and `TransferControllerTest` (both in `ledger-app`, package `dev.ledger.transfer`).

**ledger-core**, package `dev.ledger.transfer`:
1. `TransferResult.java`:
   ```java
   package dev.ledger.transfer;

   import java.math.BigDecimal;
   import java.time.Instant;

   /** What the service hands back: enough for a receipt, nothing the web layer has to recompute. */
   public record TransferResult(String reference, Long fromAccountId, Long toAccountId, BigDecimal amount, Instant occurredAt, BigDecimal fromBalanceAfter, BigDecimal toBalanceAfter) {}
   ```
2. `InsufficientFundsException.java` (listing above).
3. `SameAccountTransferException.java`:
   ```java
   package dev.ledger.transfer;

   public class SameAccountTransferException extends RuntimeException {

     private final Long accountId;

     public SameAccountTransferException(Long accountId) {
       super("Cannot transfer from account " + accountId + " to itself");
       this.accountId = accountId;
     }

     public Long getAccountId() { return accountId; }
   }
   ```
4. `TransferService.java` (listing above).
5. `dev/ledger/account/Account.java`: add `withdraw` (listing above) right after `deposit`, and `import dev.ledger.transfer.InsufficientFundsException;`.
6. `dev/ledger/transaction/Transaction.java`: add `transferOut` and `transferIn` (listing above) right after the `deposit` factory.

**ledger-app**, package `dev.ledger.transfer`:

7. `TransferRequest.java`:
   ```java
   package dev.ledger.transfer;

   import jakarta.validation.constraints.DecimalMin;
   import jakarta.validation.constraints.NotNull;
   import java.math.BigDecimal;

   public record TransferRequest(
       @NotNull(message = "fromAccountId is required") Long fromAccountId,
       @NotNull(message = "toAccountId is required") Long toAccountId,
       @NotNull(message = "amount is required") @DecimalMin(value = "0.01", message = "amount must be at least 0.01") BigDecimal amount) {}
   ```
8. `TransferResponse.java`:
   ```java
   package dev.ledger.transfer;

   import java.math.BigDecimal;
   import java.time.Instant;

   public record TransferResponse(String reference, Long fromAccountId, Long toAccountId, BigDecimal amount, Instant occurredAt, BigDecimal fromBalanceAfter, BigDecimal toBalanceAfter) {

     static TransferResponse from(TransferResult r) {
       return new TransferResponse(r.reference(), r.fromAccountId(), r.toAccountId(), r.amount(), r.occurredAt(), r.fromBalanceAfter(), r.toBalanceAfter());
     }
   }
   ```
9. `TransferController.java`:
   ```java
   package dev.ledger.transfer;

   import jakarta.validation.Valid;
   import org.springframework.http.HttpStatus;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.PostMapping;
   import org.springframework.web.bind.annotation.RequestBody;
   import org.springframework.web.bind.annotation.RequestMapping;
   import org.springframework.web.bind.annotation.RestController;

   /** POST /api/transfers — a transfer is a resource you CREATE (hence 201), not a verb on an account. */
   @RestController
   @RequestMapping("/api/transfers")
   public class TransferController {

     private final TransferService transferService;

     public TransferController(TransferService transferService) {
       this.transferService = transferService;
     }

     @PostMapping
     public ResponseEntity<TransferResponse> transfer(@Valid @RequestBody TransferRequest request) {
       TransferResult result = transferService.transfer(request.fromAccountId(), request.toAccountId(), request.amount());
       return ResponseEntity.status(HttpStatus.CREATED).body(TransferResponse.from(result));
     }
   }
   ```
10. `dev/ledger/web/ApiExceptionHandler.java`: the two constants, under the existing two
    ```java
    private static final URI INSUFFICIENT_FUNDS = URI.create("https://ledger.dev/problems/insufficient-funds");
    private static final URI SAME_ACCOUNT = URI.create("https://ledger.dev/problems/same-account");
    ```
    and the two handler methods above, after `handleAccountNotFound` (imports `dev.ledger.transfer.InsufficientFundsException`, `dev.ledger.transfer.SameAccountTransferException`).
11. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-12 -Dsurefire.failIfNoSpecifiedTests=false`. Then press **Check my work**, or run `npm run check -- 12 --repo practice` from the course root.
:::

Checked: against the answer key, the lesson-12 group ran `8 test(s) in 2 class(es)` and the shape check printed `Checked: transfers are atomic, referenced, and their failures are problems.`

The tests use their own customers: Gina sends Hugo 30.00 (100.00 → 70.00, 20.00 → 50.00, one `TRANSFER_OUT` and one `TRANSFER_IN` sharing a reference that matches `LDG-[0-9A-F]{4}-\d+`); a second transfer's reference must still end in `-1`; Kim's 500.00 from 20.00 fails with shortfall 480.00 and leaves everything untouched; and over HTTP they expect 201, the 422 problem with `accountId` and `shortfall`, 400 `same-account`, and two validation errors. A source check confirms the service lives in `ledger-core`, uses `ObjectProvider<ReferenceGenerator>`, and that the handlers map the exceptions. Lesson 13 then runs 40 of these transfers at once.

:::answers
1. It makes "nothing written" a guarantee rather than an accident of line order. Today `withdraw` throws before any write; if a write came first, or a later write failed, the rollback would still undo everything since the transfer began.
2. Injection happens once, when the container builds the singleton `TransferService`; the prototype instance it receives is the only one it ever gets, so references continue `-1`, `-2`. `ObjectProvider.getObject()` asks the container again on every transfer.
3. The layer that notices. A missing field fails Bean Validation before the controller runs (400: the request is malformed); 500.00 from 90.00 is well-formed and valid, and `Account.withdraw` refuses it (422). `ApiExceptionHandler` maps each exception to its code at the web edge.

*The bank decides whether; the web layer decides how to say no.*
:::

## Takeaways

1. A transfer is four writes in one `@Transactional` method; the repositories' own transactions join it (`REQUIRED`), so one commit or one rollback covers both accounts and both ledger rows.
2. Invariants such as "never below zero" belong in the entity, thrown as unchecked domain exceptions; `ApiExceptionHandler` maps them to problem details: 422 for a valid request the rules refuse, 400 for a malformed one.
3. A prototype injected into a singleton is created once; inject an `ObjectProvider` and call `getObject()` when you need a fresh instance.

## Suggested reading

- [Spring Framework — Transaction propagation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html): the `PROPAGATION_REQUIRED` diagram, which is Figure 12.2 seen from the framework's side.
- [Spring Framework — Bean scopes](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html): the section "Singleton Beans with Prototype-bean Dependencies", quoted above.
- [RFC 9110, §15.5.21](https://www.rfc-editor.org/rfc/rfc9110#status.422): the definition of 422, two paragraphs.
- [Spring Framework — Error responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html): `ProblemDetail` and extension members, from lesson 06.
- [HttpStatus (Spring Framework 7.0 API)](https://docs.spring.io/spring-framework/docs/7.0.x/javadoc-api/org/springframework/http/HttpStatus.html): `UNPROCESSABLE_CONTENT` and the deprecation note on `UNPROCESSABLE_ENTITY`.
