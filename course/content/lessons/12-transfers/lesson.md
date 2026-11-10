---
id: "12"
slug: "12-transfers"
title: "Transfers"
phase: 2
minutes: 60
concepts:
  - { name: "Spring Framework — transaction propagation", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html" }
  - { name: "Spring Framework — singleton beans with prototype-bean dependencies", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html" }
  - { name: "RFC 9110 — 422 Unprocessable Content", url: "https://www.rfc-editor.org/rfc/rfc9110#status.422" }
  - { name: "Spring Framework — error responses (ProblemDetail)", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html" }
  - { name: "HttpStatus (Spring Framework 7.0 API)", url: "https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/http/HttpStatus.html" }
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
figures: 3
---

## The one thing to remember

A transfer is the deposit from lesson 11 done twice, in opposite directions, **inside one transaction**: take 30.00 from Gina, give 30.00 to Hugo, write a `TRANSFER_OUT` row and a `TRANSFER_IN` row that share **one reference**. Either all four writes commit or none do. It is also the first operation that can be *refused*: the balance must never go negative, so the account itself throws `InsufficientFundsException`, the transaction rolls back, and the API answers **422 Unprocessable Content**, a valid request the bank will not honour, which is different from a **400** for a malformed one.

:::keyidea
**Rules live in the domain; status codes live at the edge.** `Account.withdraw` decides *whether* money may move; `ApiExceptionHandler` decides *how* the refusal looks over HTTP. Neither knows about the other.
:::

## Questions this lesson answers

1. `TransferService` is a singleton but needs a *new* `ReferenceGenerator` (lesson 03's prototype bean) for every transfer. Why does injecting one not work?
2. The withdrawal throws after nothing has been written. Why does `@Transactional` still matter for the insufficient-funds case?
3. "You don't have 500.00" and "you forgot `toAccountId`" are both client problems. Why is one a 422 and the other a 400?

Answered at the end.

## Two accounts, two rows, one transaction

*What does one transfer write, and in what order?*

:::intuition
**Double-entry bookkeeping is a cheque and its stub.** When Gina pays Hugo, her page in the ledger book gets a debit line and Hugo's page gets a credit line, and both lines carry the same cheque number so an auditor can pair them. Write one line without the other and the book no longer balances. In Ledger the pages are the `accounts` rows, the lines are `transactions` rows, and the cheque number is the `reference`.
:::

What `transfer(from, to, amount)` does:

1. Reject a non-positive amount (`IllegalArgumentException`) and `from == to` (`SameAccountTransferException`).
2. Load both accounts, or throw `AccountNotFoundException` (404).
3. `from.withdraw(amount)`: the entity enforces **balance ≥ amount** or throws `InsufficientFundsException` with the shortfall.
4. `to.deposit(amount)`.
5. Take a reference from a **fresh** `ReferenceGenerator` and save two ledger rows with it.
6. Return a `TransferResult` (a record) with everything a receipt needs.

The repository calls inside `transfer` **join** its transaction: their default propagation is `REQUIRED`, which means "use the caller's transaction if there is one". That is what makes all four writes one unit.

```diagram
{
  "figure": "2.12",
  "caption": "One transfer changes two balances and appends two ledger rows, all in one database transaction, and the two rows are paired by one reference.",
  "look": "Look at the generator at the bottom left: both ledger rows get their reference from the same fresh instance, which is the only thing that links them.",
  "type": "boxes",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "Spring beans" },
    { "role": "infra", "label": "rows written" }
  ],
  "groups": [ { "label": "one database transaction", "nodes": ["a1", "a2", "t1", "t2"], "role": "infra" } ],
  "nodes": [
    { "id": "svc", "label": "TransferService", "sub": "transfer(Gina, Hugo, 30.00)", "x": 6, "y": 100, "w": 170, "h": 48, "role": "backend", "mono": true },
    { "id": "gen", "label": "ReferenceGenerator", "sub": "fresh prototype", "x": 6, "y": 212, "w": 170, "h": 44, "role": "backend", "mono": true, "accent": true },
    { "id": "a1", "label": "accounts · Gina", "sub": "100.0000 → 70.0000", "x": 260, "y": 30, "w": 175, "h": 44, "role": "infra" },
    { "id": "a2", "label": "accounts · Hugo", "sub": "20.0000 → 50.0000", "x": 455, "y": 30, "w": 175, "h": 44, "role": "infra" },
    { "id": "t1", "label": "TRANSFER_OUT", "sub": "30.0000 · after 70.0000 · LDG-1A2B-1", "x": 260, "y": 180, "w": 175, "h": 54, "role": "infra", "mono": true },
    { "id": "t2", "label": "TRANSFER_IN", "sub": "30.0000 · after 50.0000 · LDG-1A2B-1", "x": 455, "y": 180, "w": 175, "h": 54, "role": "infra", "mono": true }
  ],
  "edges": [
    { "from": "svc", "to": "a1", "label": "withdraw" },
    { "from": "svc", "to": "a2", "label": "deposit", "via": [ { "x": 542, "y": 140 } ], "labelPos": 0.3 },
    { "from": "gen", "to": "t1", "label": "next()", "mono": true },
    { "from": "gen", "to": "t2", "via": [ { "x": 542, "y": 262 } ] }
  ]
}
```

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
  private final ObjectProvider<ReferenceGenerator> referenceGenerators; // ← a factory, not a generator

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
    Preconditions.checkArgument(Money.isPositive(amount), "amount must be positive: %s", amount); // ← lesson 08's Guava
    if (fromAccountId.equals(toAccountId)) {
      throw new SameAccountTransferException(fromAccountId);                                      // ← → 400
    }
    Account from = accounts.findById(fromAccountId).orElseThrow(() -> new AccountNotFoundException(fromAccountId));
    Account to = accounts.findById(toAccountId).orElseThrow(() -> new AccountNotFoundException(toAccountId));

    from.withdraw(amount); // throws InsufficientFundsException → whole transaction rolls back
    to.deposit(amount);

    Instant now = Instant.now(clock);
    String reference = referenceGenerators.getObject().next();      // ← a NEW prototype per call
    BigDecimal normalised = Money.normalize(amount);
    transactions.save(Transaction.transferOut(from.getId(), normalised, from.getBalance(), now, reference));
    transactions.save(Transaction.transferIn(to.getId(), normalised, to.getBalance(), now, reference));

    return new TransferResult(reference, from.getId(), to.getId(), normalised, now, from.getBalance(), to.getBalance());
  }
}
```

The invariant, in the entity (`Account.java`, next to lesson 11's `deposit`; import `dev.ledger.transfer.InsufficientFundsException`):

```java
  /** The invariant lives here: a balance can never go below zero. */
  public void withdraw(BigDecimal amount) {
    if (!Money.isPositive(amount)) {
      throw new IllegalArgumentException("withdrawal amount must be positive: " + amount);
    }
    if (this.balance.compareTo(amount) < 0) {                       // ← compareTo, never equals, for money
      throw new InsufficientFundsException(this.id, Money.subtract(amount, this.balance)); // ← shortfall
    }
    this.balance = Money.subtract(this.balance, amount);
  }
```

Checked: with SQL logging, each successful transfer in `TransferServiceTest` sent exactly 2 `select … from accounts`, 2 `insert into transactions` and 2 `update accounts`; the insufficient-funds test sent the 2 selects and nothing else.

:::gotcha
**This version is correct for one user at a time only.** Two transfers that read Gina's balance at the same moment can both pass the `withdraw` check and both subtract, losing an update. Nothing in this lesson's tests runs transfers concurrently; lesson 13 does, and fixes it with row locks.
:::

## A fresh `ReferenceGenerator` per transfer

*The service is a singleton; how does it get a new prototype every time?*

:::intuition
**A prototype bean is a tear-off pad of cheque numbers.** Injecting it into a singleton glues *one* pad to the desk at opening time: every cheque all day takes the next number from that same pad. `ObjectProvider` is the stationery cupboard: open it per transfer and take a fresh pad.
:::

Recall lesson 03: `ReferenceGenerator` is `@Scope("prototype")` with a random prefix and a counter, so `LDG-9D42-1` is "pad 9D42, cheque 1". Constructor injection happens **once**, when the container builds the singleton `TransferService`.

:::jargon ObjectProvider
`ObjectProvider<T>` (`org.springframework.beans.factory`) is an injectable handle to the container's lookup for `T`, a lazy `getBean(T.class)`. `getObject()` asks the container for an instance *at that moment*: for a singleton you get the one shared object, for a prototype a brand-new one. Variants such as `getIfAvailable()` cover optional beans.
:::

:::docs https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html
"If you dependency-inject a prototype-scoped bean into a singleton-scoped bean, a new prototype bean is instantiated and then dependency-injected into the singleton bean. The prototype instance is the sole instance that is ever supplied to the singleton-scoped bean."
:::

```diagram
{
  "figure": "2.13",
  "caption": "Injected directly, a prototype is created once with its singleton; through ObjectProvider, each transfer gets its own instance.",
  "look": "Look at the second reference on the left: it ends in -2, because the same generator's counter simply continued.",
  "type": "compare",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "beans" },
    { "role": "failure", "label": "shared by accident" }
  ],
  "left": { "title": "ReferenceGenerator injected", "spec": { "type": "boxes", "nodes": [
    { "id": "s", "label": "TransferService", "sub": "singleton, built once", "x": 60, "y": 10, "w": 190, "h": 42, "role": "backend", "mono": true },
    { "id": "g", "label": "generator LDG-2103", "sub": "created at startup", "x": 60, "y": 96, "w": 190, "h": 42, "role": "failure", "mono": true },
    { "id": "r1", "label": "LDG-2103-1", "x": 10, "y": 184, "w": 130, "h": 34, "role": "backend", "mono": true },
    { "id": "r2", "label": "LDG-2103-2", "x": 170, "y": 184, "w": 130, "h": 34, "role": "failure", "mono": true } ],
    "edges": [ { "from": "s", "to": "g", "label": "holds" }, { "from": "g", "to": "r1", "label": "transfer 1" }, { "from": "g", "to": "r2", "label": "transfer 2" } ] } },
  "right": { "title": "ObjectProvider<ReferenceGenerator>", "spec": { "type": "boxes", "nodes": [
    { "id": "s", "label": "TransferService", "sub": "singleton, built once", "x": 60, "y": 10, "w": 190, "h": 42, "role": "backend", "mono": true },
    { "id": "p", "label": "ObjectProvider", "sub": "getObject() per transfer", "x": 60, "y": 96, "w": 190, "h": 42, "role": "backend", "mono": true, "accent": true },
    { "id": "r1", "label": "LDG-9D42-1", "x": 10, "y": 184, "w": 130, "h": 34, "role": "backend", "mono": true },
    { "id": "r2", "label": "LDG-5C17-1", "x": 170, "y": 184, "w": 130, "h": 34, "role": "backend", "mono": true } ],
    "edges": [ { "from": "s", "to": "p", "label": "holds" }, { "from": "p", "to": "r1", "label": "new #1" }, { "from": "p", "to": "r2", "label": "new #2" } ] } },
  "verdict": "The prefix identifies the pad; a fresh pad per transfer means every reference ends in -1."
}
```

Checked: changing the constructor to take a plain `ReferenceGenerator` made `eachTransferGetsItsOwnReferenceGenerator` fail with `Expecting actual: "LDG-2103-2" to end with: "-1"`. With `ObjectProvider`, the log shows `ReferenceGenerator ready (prefix …)` once **per transfer**. (The prefixes on the right of Figure 2.13 are illustrative; they are random.)

## When the bank says no: 422 versus 400

*Which status code means "valid request, refused", and who decides?*

:::intuition
**400 is a form filled in wrong; 422 is a correctly filled form the bank will not honour.** A cheque with no payee goes back to the customer as unreadable. A perfectly written cheque for more than the balance is readable, and bounces. In Ledger, missing fields and "pay yourself" are unreadable forms (400); insufficient funds bounces (422).
:::

| Situation | Who notices | Exception | HTTP |
|---|---|---|---|
| `toAccountId` missing, `amount` = 0 | Bean Validation on `TransferRequest` (`@Valid`) | `MethodArgumentNotValidException` | **400** `…/validation-failed`, `errors[]` |
| from = to | `TransferService` | `SameAccountTransferException` | **400** `…/same-account` |
| unknown account | `TransferService` | `AccountNotFoundException` | **404** `…/account-not-found` |
| balance < amount | `Account.withdraw` | `InsufficientFundsException` | **422** `…/insufficient-funds`, `accountId`, `shortfall` |

:::docs https://www.rfc-editor.org/rfc/rfc9110#status.422
"The 422 (Unprocessable Content) status code indicates that the server understands the content type of the request content … and the syntax of the request content is correct, but it was unable to process the contained instructions."
:::

```diagram
{
  "figure": "2.14",
  "caption": "A malformed transfer is rejected before the service runs; a well-formed one the rules refuse is rejected inside it, after the transaction began.",
  "look": "Look at where each path stops: the 400 never reaches TransferService, while the 422 path goes all the way into the entity and back out through the rollback.",
  "type": "compare",
  "width": 640,
  "legend": [
    { "role": "backend", "label": "Spring" },
    { "role": "failure", "label": "problem response" }
  ],
  "left": { "title": "400 · {\"fromAccountId\":1,\"amount\":\"0\"}", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "TransferController", "sub": "@Valid @RequestBody", "x": 60, "y": 10, "w": 190, "h": 42, "role": "backend", "mono": true },
    { "id": "v", "label": "Bean Validation", "sub": "2 field errors", "x": 60, "y": 100, "w": 190, "h": 42, "role": "backend" },
    { "id": "p", "label": "400 validation-failed", "sub": "errors: toAccountId, amount", "x": 60, "y": 190, "w": 190, "h": 42, "role": "failure", "mono": true } ],
    "edges": [ { "from": "c", "to": "v", "label": "before the method" }, { "from": "v", "to": "p", "label": "handler" } ] } },
  "right": { "title": "422 · Bob sends 500.00, has 50.00", "spec": { "type": "boxes", "nodes": [
    { "id": "s", "label": "TransferService", "sub": "@Transactional", "x": 60, "y": 10, "w": 190, "h": 42, "role": "backend", "mono": true },
    { "id": "a", "label": "Account.withdraw", "sub": "balance < amount", "x": 60, "y": 100, "w": 190, "h": 42, "role": "backend", "mono": true },
    { "id": "p", "label": "422 insufficient-funds", "sub": "rollback, then problem", "x": 60, "y": 190, "w": 190, "h": 42, "role": "failure", "mono": true, "accent": true } ],
    "edges": [ { "from": "s", "to": "a", "label": "inside the tx" }, { "from": "a", "to": "p", "label": "throws" } ] } }
}
```

The handler methods added to lesson 06's `ApiExceptionHandler` (plus two `URI` constants, `INSUFFICIENT_FUNDS` and `SAME_ACCOUNT`, under `https://ledger.dev/problems/`):

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java`** (additions)
```java
  /** 422: the request was well-formed and valid, the business rule said no. */
  @ExceptionHandler(InsufficientFundsException.class)
  ProblemDetail handleInsufficientFunds(InsufficientFundsException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, ex.getMessage());
    problem.setTitle("Insufficient funds");
    problem.setType(INSUFFICIENT_FUNDS);
    problem.setProperty("accountId", ex.getAccountId());   // ← extension members (RFC 9457)
    problem.setProperty("shortfall", ex.getShortfall());   // ← a BigDecimal: MoneySerializer writes "420.00"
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

Checked, against the running answer key (`java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`, demo data Alice 100.00, Bob 50.00):
- `POST /api/transfers {"fromAccountId":1,"toAccountId":2,"amount":"30.00"}` → `{"reference":"LDG-9D42-1",…,"amount":"30.00",…,"fromBalanceAfter":"70.00","toBalanceAfter":"80.00"}`
- then Bob → Alice `"500.00"` → `HTTP/1.1 422`, `Content-Type: application/problem+json`, `{"detail":"Account 2 is short by 420.0000",…,"type":"https://ledger.dev/problems/insufficient-funds","accountId":2,"shortfall":"420.00"}`

:::gotcha
`HttpStatus.UNPROCESSABLE_ENTITY` (the WebDAV name you will find in older code) is **deprecated since Spring Framework 7.0** in favour of `UNPROCESSABLE_CONTENT`, the RFC 9110 name. Same number, 422.
:::

:::definition
An **idempotency key** is a client-generated ID (typically a UUID header) sent with a non-repeatable request such as `POST /api/transfers`. The server stores it with the result; a retry with the same key returns the stored result instead of moving money twice. Ledger does not implement one, but any real payment API must, because a timeout does not tell the client whether the transfer happened.
:::

## Your task

:::recipe
All paths under `apps/ledger-api/`. The start tag added `TransferServiceTest` and `TransferControllerTest` (both in `ledger-app`, package `dev.ledger.transfer`).

**ledger-core**, package `dev.ledger.transfer`:
1. `TransferResult.java`:
   ```java
   /** What the service hands back: enough for a receipt, nothing the web layer has to recompute. */
   public record TransferResult(String reference, Long fromAccountId, Long toAccountId, BigDecimal amount, Instant occurredAt, BigDecimal fromBalanceAfter, BigDecimal toBalanceAfter) {}
   ```
2. `InsufficientFundsException.java` (a `RuntimeException`, so it rolls back):
   ```java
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
3. `SameAccountTransferException.java`: the same shape with only `accountId` and the message `"Cannot transfer from account " + accountId + " to itself"`.
4. `TransferService.java`: the listing above.
5. `dev/ledger/account/Account.java`: add `withdraw` (listing above).
6. `dev/ledger/transaction/Transaction.java`: next to `deposit(...)`, add the two factories:
   ```java
   public static Transaction transferOut(Long accountId, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
     return new Transaction(accountId, TransactionType.TRANSFER_OUT, amount, balanceAfter, occurredAt, reference);
   }

   public static Transaction transferIn(Long accountId, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
     return new Transaction(accountId, TransactionType.TRANSFER_IN, amount, balanceAfter, occurredAt, reference);
   }
   ```

**ledger-app**, package `dev.ledger.transfer`:

7. `TransferRequest.java`:
   ```java
   public record TransferRequest(
       @NotNull(message = "fromAccountId is required") Long fromAccountId,
       @NotNull(message = "toAccountId is required") Long toAccountId,
       @NotNull(message = "amount is required") @DecimalMin(value = "0.01", message = "amount must be at least 0.01") BigDecimal amount) {}
   ```
8. `TransferResponse.java`:
   ```java
   public record TransferResponse(String reference, Long fromAccountId, Long toAccountId, BigDecimal amount, Instant occurredAt, BigDecimal fromBalanceAfter, BigDecimal toBalanceAfter) {

     static TransferResponse from(TransferResult r) {
       return new TransferResponse(r.reference(), r.fromAccountId(), r.toAccountId(), r.amount(), r.occurredAt(), r.fromBalanceAfter(), r.toBalanceAfter());
     }
   }
   ```
9. `TransferController.java`:
   ```java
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
10. `dev/ledger/web/ApiExceptionHandler.java`: the two constants
    ```java
    private static final URI INSUFFICIENT_FUNDS = URI.create("https://ledger.dev/problems/insufficient-funds");
    private static final URI SAME_ACCOUNT = URI.create("https://ledger.dev/problems/same-account");
    ```
    and the two handler methods above (imports `dev.ledger.transfer.InsufficientFundsException`, `dev.ledger.transfer.SameAccountTransferException`).
11. From `apps/ledger-api`: `./mvnw -q test -Dgroups=lesson-12 -Dsurefire.failIfNoSpecifiedTests=false`, then **Check my work**.
:::

Checked: against the answer key, the lesson-12 group ran `8 test(s) in 2 class(es)`, and the shape check printed `Checked: transfers are atomic, referenced, and their failures are problems.`

What the checks verify:
- **TransferServiceTest and TransferControllerTest pass**: 100.00 → 70.00 and 20.00 → 50.00 with one `TRANSFER_OUT` and one `TRANSFER_IN` row sharing a reference matching `LDG-[0-9A-F]{4}-\d+`; two transfers get different references and the second still ends in `-1`; 500.00 from 20.00 throws with shortfall 480.00 and leaves both balances and the ledger untouched; same account and unknown account are rejected; over HTTP: 201 with string money, 422 problem with `accountId` and `shortfall: "480.00"`, 400 `same-account`, and 2 validation errors for a body missing `toAccountId` with amount 0.
- **@Transactional TransferService with a fresh ReferenceGenerator per transfer, domain exceptions mapped to 422/400 problems, validated request**: reads your sources (service in `ledger-core`, `ObjectProvider<ReferenceGenerator>`, `Account.withdraw`, the factories, `@Valid`, the handler mappings).

## Where this fits

Transfers are now atomic and rule-checked, but only one at a time: lesson 13 runs 40 of them concurrently and makes them safe with row locks taken in a fixed order. Lesson 20's Angular transfer form will display exactly these 201/422/400 bodies.

## Answers to the opening questions

1. **Because injection happens once.** The container injects dependencies when it builds the singleton, so a directly injected prototype is created once and shared forever (the second reference ends in `-2`). `ObjectProvider.getObject()` asks the container again on every transfer.
2. **Because the transaction is what makes "nothing written" a guarantee rather than luck.** Today `withdraw` happens to throw before any write; if the order changed, or a later write failed, the rollback still undoes everything since the transaction began.
3. **Because 400 means the request is malformed and 422 means it is valid but refused.** Missing `toAccountId` never reaches the service; 500.00 from 50.00 is perfectly readable, and the business rule says no.
