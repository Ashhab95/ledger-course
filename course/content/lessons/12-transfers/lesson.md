---
id: "12"
slug: "12-transfers"
title: "Transfers"
phase: 2
minutes: 90
format: 3
concepts:
  - { name: "Spring Framework — Transaction propagation", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html" }
  - { name: "Spring Framework — Bean scopes (singleton beans with prototype-bean dependencies)", url: "https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html" }
  - { name: "RFC 9110 — 422 Unprocessable Content", url: "https://www.rfc-editor.org/rfc/rfc9110#status.422" }
  - { name: "Spring Framework — Error responses (ProblemDetail)", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html" }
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
prereqs: ["03", "06", "11", "50"]
figures: 7
deferred:
  - { what: "two transfers from Alice's account at the same moment: the lost update, and locking the account line", where: "lesson 13" }
  - { what: "the Angular transfer form, and how it shows a 422 refusal to Alice", where: "lesson 20" }
  - { what: "the transfer request, the reply and the refusals written into the contract file", where: "lesson 23" }
  - { what: "checking that the person asking really owns the account the money leaves", where: "lesson 31" }
  - { what: "telling the notifications service about a transfer only once it has committed", where: "lesson 38" }
---

After lessons 11 and 50, money can come into Ledger: a deposit changes a balance and writes a journal line in one transaction, every amount is an exact `BigDecimal`, and every reply carries money as a string. Money cannot yet move between accounts. This lesson adds that, the request `POST /api/transfers`, and with it the first time the bank can say no. The example for the whole lesson is one request: Alice, who has 125.00 after lesson 50's deposit, sends Bob, who has 50.00, the sum of 40.00. Afterwards Alice has 85.00, Bob has 90.00, and two new journal lines carry the same reference. Then Bob tries to send Alice 500.00, and the bank refuses.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "builtThrough": "12",
  "figure": "12.1",
  "caption": "A transfer follows the same click path as a deposit, and again the work is in the service, which now coordinates two accounts in one transaction.",
  "look": "Look at the controller box above the crimson service: it gains a new window in this lesson, but the decision whether money may move is made below it, never in it."
}
```

Figure 12.1 is the same click path as lessons 11 and 50. A transfer reuses almost every piece those two lessons built: the journal, the `Money` rules, the string format on the wire and, above all, the transaction. What is new comes in four parts, each a section: the transfer as a pair of journal lines; one transaction around writes to two accounts; a rule that can refuse; and a fresh reference for each transfer. Two shorter sections then follow a refusal out to the HTTP reply and look at a reply that never arrives.

## A transfer is two journal lines with one cheque number

When Alice pays Bob by cheque, her bank writes a line on her page ("paid to Bob, 40.00") and a line on Bob's page ("received from Alice, 40.00"), and both lines carry the cheque's number. The number is what lets anyone reading the book later pair the two lines up: this money left here and arrived there. Write one line without the other and the book no longer adds up; write both with different numbers and nobody can tell they belong together.

Accountants call this **double-entry bookkeeping**: every movement of money is recorded twice, once where it leaves and once where it arrives.

Ledger already has the two kinds of line. Lesson 11's enum of line types has three values, and the two you have not used yet are `TRANSFER_OUT`, written on the sender's account, and `TRANSFER_IN`, written on the receiver's. The cheque number goes in the journal's reference column.

```diagram
{
  "figure": "12.2",
  "type": "panels",
  "width": 468,
  "caption": "One transfer of 40.00 changes two balances and adds two journal lines that carry the same reference.",
  "look": "Look at the reference in panel (b): both new lines say LDG-6FEA-1. That shared code is the only thing in the book that ties Alice's debit to Bob's credit.",
  "legend": [
    { "role": "infra", "label": "database row" },
    { "box": "accent", "label": "the pair this lesson adds" }
  ],
  "panels": [
    { "title": "(a) before: after lesson 11's deposit", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "Alice", "sub": "125.0000", "role": "infra", "mono": true, "x": 4, "y": 6, "w": 100, "h": 44 },
      { "id": "b", "label": "Bob", "sub": "50.0000", "role": "infra", "mono": true, "x": 114, "y": 6, "w": 100, "h": 44 },
      { "id": "t", "label": "transactions", "sub": "1 line: DEPOSIT 25.00", "role": "infra", "mono": true, "x": 4, "y": 84, "w": 210, "h": 44 } ] } },
    { "title": "(b) after Alice → Bob 40.00", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "Alice", "sub": "85.0000", "role": "infra", "mono": true, "x": 4, "y": 6, "w": 100, "h": 44 },
      { "id": "b", "label": "Bob", "sub": "90.0000", "role": "infra", "mono": true, "x": 114, "y": 6, "w": 100, "h": 44 },
      { "id": "t", "label": "+ OUT 40 · + IN 40", "sub": "both LDG-6FEA-1", "role": "infra", "mono": true, "accent": true, "x": 4, "y": 84, "w": 210, "h": 44 } ] } }
  ]
}
```

The entity gets two small builders next to lesson 11's `deposit` builder, one for each kind of line:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/Transaction.java (two new methods)
  public static Transaction transferOut(Long accountId, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
    return new Transaction(accountId, TransactionType.TRANSFER_OUT, amount, balanceAfter, occurredAt, reference);
  }

  public static Transaction transferIn(Long accountId, BigDecimal amount, BigDecimal balanceAfter, Instant occurredAt, String reference) {
    return new Transaction(accountId, TransactionType.TRANSFER_IN, amount, balanceAfter, occurredAt, reference);
  }
```

So a transfer is four writes: two balance changes and two journal lines. Lesson 11's whole argument applies twice over. If Alice's balance went down and the program stopped before Bob's went up, 40.00 would vanish from the bank. The four writes must be one transaction.

## One pencil session for four writes

The deposit lived in the account service because it touched one account. A transfer touches two, and it is an operation of its own with its own rules, so it gets its own officer: `TransferService`, in a new transfer package of the module that holds the bank's rules, `ledger-core`. Here is its one method. The constructor and the fields come in the section after next, because one of them is the subject of that section.

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java (the method)
  @Transactional
  public TransferResult transfer(Long fromAccountId, Long toAccountId, BigDecimal amount) {
    Preconditions.checkArgument(Money.isPositive(amount), "amount must be positive: %s", amount);
    if (fromAccountId.equals(toAccountId)) {
      throw new SameAccountTransferException(fromAccountId);                  // a transfer to yourself
    }
    Account from = accounts.findById(fromAccountId).orElseThrow(() -> new AccountNotFoundException(fromAccountId));
    Account to = accounts.findById(toAccountId).orElseThrow(() -> new AccountNotFoundException(toAccountId));

    from.withdraw(amount);                     // may refuse: not enough money
    to.deposit(amount);

    Instant now = Instant.now(clock);
    String reference = referenceGenerators.getObject().next();                   // the cheque number
    BigDecimal normalised = Money.normalize(amount);
    transactions.save(Transaction.transferOut(from.getId(), normalised, from.getBalance(), now, reference));
    transactions.save(Transaction.transferIn(to.getId(), normalised, to.getBalance(), now, reference));

    return new TransferResult(reference, from.getId(), to.getId(), normalised, now, from.getBalance(), to.getBalance());
  }
```

Read it in four blocks. First, two cheap checks that need no database: the amount must be positive (the Guava check from lesson 08, which throws an unchecked exception), and an account cannot pay itself. Second, fetch both cards, or fail with lesson 06's 404 exception. Third, change both cards. Fourth, write the two journal lines with one shared reference, and return a record (lesson 04's immutable data carrier) with everything a receipt needs.

The `@Transactional` on `transfer` does for four writes what it did for two in lesson 11: the proxy at the officer's door opens one pencil session, and everything inside is inked together or rubbed out together. Both changed cards are flushed as updates at the commit, after the two journal inserts, exactly as the deposit's single card was.

### The archivists join the officer's session

There is a question hiding in that sentence. Lesson 11 noted in passing that each archivist call carries its own short transaction: Spring Data puts `@Transactional` on every repository method. That is why the self-invocation experiment in lesson 11 saved each journal line as its own tiny job. So inside `transfer`, why do the two `findById` calls and the two `save` calls not each open and commit a tiny transaction of their own?

Because of **propagation**: the rule for what a transactional method does when it is called while a transaction is already open. Lesson 11 parked it; here it is. The default rule, which Spring names `REQUIRED`, is "join the caller's transaction if there is one; start a new one only if there is none". In the picture: an archivist asked for something while the officer's pencil session is open writes in the officer's pencil, and an archivist asked by nobody in particular starts a small session of his own.

That is why one rule gave such different results in lesson 11. Called from inside the deposit's transaction, `save` joined it, and Spring's debug log said so: `Participating in existing transaction`. Called from `depositTwice`, with no transaction around it, `save` started and committed its own.

```diagram
{
  "figure": "12.3",
  "type": "sequence",
  "width": 468,
  "caption": "The transfer opens one transaction and every archivist call inside it joins it; both balance updates go out at the single commit.",
  "look": "Look at message 7: one commit carries all four writes. There is no commit between Alice's account and Bob's, so there is no moment at which the money has left one and not reached the other.",
  "legend": [
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "px", "label": "proxy", "sub": "the door", "role": "backend" },
    { "id": "svc", "label": "TransferService", "role": "backend" },
    { "id": "db", "label": "H2", "role": "infra" }
  ],
  "messages": [
    { "from": "ctl", "to": "px", "label": "transfer(1, 2, 40.00)", "mono": true, "step": 1 },
    { "from": "px", "to": "svc", "label": "begin, call", "step": 2 },
    { "from": "svc", "to": "db", "label": "select ×2 (joined)", "mono": true, "step": 3 },
    { "from": "svc", "to": "svc", "label": "withdraw · deposit", "mono": true, "step": 4 },
    { "from": "svc", "to": "db", "label": "insert ×2 (joined)", "mono": true, "step": 5 },
    { "from": "svc", "to": "px", "label": "TransferResult", "style": "dashed", "step": 6 },
    { "from": "px", "to": "db", "label": "update ×2 · commit", "mono": true, "style": "accent", "step": 7 }
  ],
  "activations": [{ "actor": "svc", "from": 1, "to": 5 }]
}
```

:::keyidea One transaction per business operation
Put `@Transactional` on the service method that is the whole operation, here `transfer`. Everything it calls that is itself transactional, including every repository method, joins that one transaction by default, so the operation commits or rolls back as a unit however many writes it makes.
:::

`REQUIRED` is one of several propagation rules; the others (for example "always start a separate transaction") are for rare cases and are lookup. Ledger uses only the default.

:::worked Alice sends Bob 40.00
Alice has 125.00 and Bob 50.00. Trace the statements sent and the committed balances for `transfer(1, 2, 40.00)`.

**Solution.** The lines of `transfer` run in order; the flush happens at the end. These are the statements our SQL log showed:

| Step | Java | SQL sent | Alice committed | Bob committed |
|---|---|---|---|---|
| 1 | fetch `from`, fetch `to` | `select … where a1_0.id=?` twice | 125.0000 | 50.0000 |
| 2 | `from.withdraw(40)`, `to.deposit(40)` | none: only the cards change | 125.0000 | 50.0000 |
| 3 | get a reference | none; the log says `ReferenceGenerator ready (prefix LDG-6FEA)` | 125.0000 | 50.0000 |
| 4 | save the OUT line, save the IN line | `insert into transactions …` twice | 125.0000 | 50.0000 |
| 5 | return; the proxy flushes and commits | `update accounts set balance=? … where id=?` twice, then commit | **85.0000** | **90.0000** |

Six statements, one commit. The reply carried the reference LDG-6FEA-1 and the two balances afterwards, "85.00" and "90.00".
:::

## The rule belongs to the account

Now Bob, with 90.00, tries to send Alice 500.00. Somebody must say no. Who?

Not the window clerk: the controller sees only the request, and a request cannot know a balance. Not even the officer, in the end. The rule "a balance never goes below zero" is a fact about accounts, true whoever moves the money: a transfer today, a card payment or a fee next year. So it lives on the account card itself, next to lesson 11's `deposit`, in the only other method that may change a balance:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java (new method)
  /** The invariant lives here: a balance can never go below zero. */
  public void withdraw(BigDecimal amount) {
    if (!Money.isPositive(amount)) {
      throw new IllegalArgumentException("withdrawal amount must be positive: " + amount);
    }
    if (this.balance.compareTo(amount) < 0) {                                        // compareTo, never equals
      throw new InsufficientFundsException(this.id, Money.subtract(amount, this.balance));   // the shortfall
    }
    this.balance = Money.subtract(this.balance, amount);
  }
```

A rule that must hold after every operation, whoever calls it, is called an **invariant**. Putting it inside the entity means there is no way round it: the balance field is private, and `deposit` and `withdraw` are the only methods that write it. Any future code that takes money out of an account has to go through `withdraw`, and so through the check.

The refusal is an exception, `InsufficientFundsException`, and two things about it matter. It extends `RuntimeException`, so when it escapes `transfer` the proxy rolls back (lesson 11's rule; a checked exception here would have been committed). And it carries data: which account, and by how much it fell short, so that the reply can say "short by 410.00" without anyone parsing a sentence.

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/InsufficientFundsException.java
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

The other refusal from the transfer method, `SameAccountTransferException`, has the same shape with only the account id; its file is in Your task.

When Bob's 500.00 request ran, our SQL log showed the two `select` statements and nothing else. `withdraw` found 90.0000 below 500.00 and threw with a shortfall of 410.0000 before any line was written or any other card was changed; the proxy rolled back a transaction that had written nothing.

:::yourturn Move the check
A colleague reorders `transfer` so that the two journal saves come first and `from.withdraw(amount); to.deposit(amount);` come last. (Each line's balance-after would then have to be computed by hand; ignore that.) Bob tries to send 500.00 again. (a) Which statements reach the database before the exception? (b) What do the two tables hold afterwards? (c) Since today's order writes nothing before the check, what is `@Transactional` contributing to the refused transfer?
---
(a) The two `select`s and the two `insert`s: a journal save sends its insert straight away, because the database picks the new row's id (lesson 11). (b) Exactly what they held before. `withdraw` throws, the RuntimeException passes out through the proxy, and the rollback rubs out both pencilled inserts. No update was ever sent. (c) It turns "nothing was written" from a lucky fact about today's line order into a guarantee: in any order, a failure anywhere in `transfer` undoes everything since it began. (We reasoned this one from the code and lesson 11's SQL order rather than running it.)
:::

:::trap A correct transfer is not a safe transfer
This version is right for one request at a time. Two transfers out of Alice's account that fetch her card at the same moment both see 85.00, both pass `withdraw`, and the second update overwrites the first. Nothing in this lesson's tests sends transfers at the same time. Lesson 13 sends 40 at once against exactly this code and watches the bank lose money, then fixes it.
:::

## A fresh reference generator for every transfer

Every transfer needs a new cheque number. Lesson 03 built the machine that makes them, `ReferenceGenerator`: when it is created it picks a random four-character prefix, and each number it hands out adds a counter, so LDG-6FEA-1 means "generator 6FEA, its first number".

Lesson 03 also made it a prototype bean: in the picture, a temp hired fresh for each job instead of a permanent member of staff. The container builds a new generator every time one is asked for, where an ordinary (singleton) bean is built once and shared by everyone.

Ledger wants one generator per transfer, so every transfer's reference ends in `-1` and the prefix alone tells transfers apart. That is what this lesson's test checks: two transfers in a row, and the second reference must still end in `-1`.

The obvious code does not do it. `TransferService` is an ordinary singleton: the manager hires it once, at start-up, and hands over everything its constructor asks for at that moment. If the constructor asks for a `ReferenceGenerator`, the manager hires one temp for that day-one request, and the officer keeps that same temp for as long as the branch is open. Prototype means "new each time the manager is asked", and the manager was asked once.

:::docs https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html
"If you dependency-inject a prototype-scoped bean into a singleton-scoped bean, a new prototype bean is instantiated and then dependency-injected into the singleton bean. The prototype instance is the sole instance that is ever supplied to the singleton-scoped bean."
:::

We tried the obvious code. The test failed with `Expecting actual: "LDG-2103-2" to end with: "-1"`: one generator, prefix 2103, had served both transfers.

What the officer needs is not a temp but a phone line to the manager: "send me a new temp", once per job. Spring's name for that phone line is **ObjectProvider**. You inject an object provider for the generator instead of the generator itself; injecting it builds nothing.

Each call to its `getObject()` asks the container at that moment, and for a prototype the container builds a new one. In Python terms, it is the difference between passing a function an instance and passing it the class to call when it needs one.

Here are the fields and the constructor of `TransferService`:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java (fields and constructor)
  private final AccountRepository accounts;
  private final TransactionRepository transactions;
  private final Clock clock;
  private final ObjectProvider<ReferenceGenerator> referenceGenerators;   // a phone line, not a generator

  public TransferService(AccountRepository accounts, TransactionRepository transactions, Clock clock,
      ObjectProvider<ReferenceGenerator> referenceGenerators) {
    this.accounts = accounts;
    this.transactions = transactions;
    this.clock = clock;
    this.referenceGenerators = referenceGenerators;
  }
```

and the line in `transfer` that uses it is `referenceGenerators.getObject().next()`: ask for a new generator, take its first number.

```diagram
{
  "figure": "12.4",
  "type": "compare",
  "width": 468,
  "caption": "A prototype injected into a singleton is built once, at start-up; an `ObjectProvider` asks the container again for every transfer.",
  "look": "Look at the right side: one `getObject()` arrow per transfer, each to a different generator, so every reference ends in -1. On the left one generator serves every transfer and its counter keeps climbing.",
  "legend": [
    { "role": "backend", "label": "beans" },
    { "role": "failure", "label": "shared by mistake" }
  ],
  "left": { "title": "inject ReferenceGenerator", "spec": { "type": "boxes", "nodes": [
    { "id": "s", "label": "TransferService", "sub": "built once", "role": "backend", "mono": true, "x": 21, "y": 6, "w": 178, "h": 44 },
    { "id": "g", "label": "LDG-2103", "sub": "…-1, then …-2", "role": "failure", "mono": true, "x": 21, "y": 120, "w": 178, "h": 44 } ],
    "edges": [ { "from": "s", "to": "g", "label": "field, set at start-up" } ] } },
  "right": { "title": "inject ObjectProvider", "spec": { "type": "boxes", "nodes": [
    { "id": "s", "label": "TransferService", "sub": "built once", "role": "backend", "mono": true, "x": 21, "y": 6, "w": 178, "h": 44 },
    { "id": "g1", "label": "LDG-6FEA", "sub": "…-1", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 98, "h": 44 },
    { "id": "g2", "label": "LDG-D7F6", "sub": "…-1", "role": "backend", "mono": true, "x": 123, "y": 120, "w": 98, "h": 44, "accent": true } ],
    "edges": [
      { "from": "s", "to": "g1", "label": "getObject()", "mono": true, "step": 1 },
      { "from": "s", "to": "g2", "label": "getObject()", "mono": true, "step": 2 } ] } },
  "verdict": "Same bean, same scope; the difference is when the container is asked."
}
```

:::yourturn Three transfers
Ledger restarts and handles three transfers. (a) Write the three references with a plain `ReferenceGenerator` in the constructor, and with the `ObjectProvider`, using X, Y and Z for random prefixes. (b) What would `getObject()` return each time if `ReferenceGenerator` were an ordinary singleton?
---
(a) Plain injection: LDG-X-1, LDG-X-2, LDG-X-3, one generator built at start-up and shared. With the provider: LDG-X-1, LDG-Y-1, LDG-Z-1, one generator per transfer. (b) The one shared instance every time, so the provider version would also print `-1`, `-2`, `-3`. The provider builds nothing itself; it only asks the container, and the bean's scope decides what the container hands back.
:::

## When the bank says no: 400, 404 or 422

A transfer can now be refused in four ways, and they are noticed at four different depths of the click path. Lesson 06 gave Ledger one place that turns exceptions into replies, `ApiExceptionHandler`, and one standard rejection slip for all of them, the problem detail: a JSON body with a type, a title, a status and a human-readable detail. Each refusal reaches that place as an exception, and the question is only which status code each one deserves.

| The request | Who notices | Exception | Reply |
|---|---|---|---|
| no `toAccountId`, or amount `0` | the clerk at the window: validation of `TransferRequest` (lesson 06) | Spring's validation exception | **400**, type `validation-failed`, one entry per bad field |
| from and to are the same account | `TransferService` | `SameAccountTransferException` | **400**, type `same-account` |
| an account that does not exist | `TransferService` | `AccountNotFoundException` | **404**, type `account-not-found` |
| the balance is less than the amount | `Account.withdraw` | `InsufficientFundsException` | **422**, type `insufficient-funds` |

The first three are requests the bank cannot act on as written: a form filled in wrong, or one that names nothing. The last is different. Bob's request is perfectly formed, both accounts exist, and the bank understands exactly what he wants; it declines. HTTP has a status code for precisely that case, 422.

:::docs https://www.rfc-editor.org/rfc/rfc9110#status.422
"The 422 (Unprocessable Content) status code indicates that the server understands the content type of the request content … and the syntax of the request content is correct, but it was unable to process the contained instructions."
:::

In the branch picture: a slip with a box left empty is handed back at the window (400) before the officer ever sees it; a correctly filled cheque that bounces comes back from the officer (422). Both come back on the bank's standard rejection slip, with a different reason printed on it.

```diagram
{
  "figure": "12.5",
  "type": "stack",
  "width": 468,
  "caption": "A transfer request passes three gates, and the deeper the gate that refuses it, the more of the request was valid.",
  "look": "Look at the bottom gate: a 422 can only be raised after the body was valid and both accounts were found. A client that receives a 422 knows its request was well formed.",
  "legend": [
    { "role": "frontend", "label": "the client's request" },
    { "role": "backend", "label": "Spring and your code" },
    { "box": "accent", "label": "the gate that raises the 422" }
  ],
  "layers": [
    { "id": "req", "label": "POST /api/transfers", "sub": "JSON body", "role": "frontend", "mono": true },
    { "id": "val", "label": "@Valid TransferRequest", "sub": "every field present, amount ≥ 0.01", "role": "backend", "mono": true },
    { "id": "svc", "label": "TransferService", "sub": "two different accounts that exist", "role": "backend", "mono": true },
    { "id": "acc", "label": "Account.withdraw", "sub": "balance ≥ amount", "role": "backend", "mono": true, "accent": true }
  ],
  "arrows": [
    { "from": "req", "to": "val", "label": "parsed" },
    { "from": "val", "to": "svc", "label": "valid" },
    { "from": "svc", "to": "acc", "label": "both found" }
  ],
  "side": [
    { "layer": "val", "text": "400 validation-failed" },
    { "layer": "svc", "text": "400 same-account · 404" },
    { "layer": "acc", "text": "422 insufficient-funds" }
  ]
}
```

### The two new handlers

`ApiExceptionHandler` already turns `AccountNotFoundException` into a 404 problem (lesson 06), and validation failures into a 400. The two new exceptions get one method each, written the same way:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java (two new methods)
  /** 422: the request was well-formed and valid, the business rule said no. */
  @ExceptionHandler(InsufficientFundsException.class)
  ProblemDetail handleInsufficientFunds(InsufficientFundsException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, ex.getMessage());
    problem.setTitle("Insufficient funds");
    problem.setType(INSUFFICIENT_FUNDS);
    problem.setProperty("accountId", ex.getAccountId());
    problem.setProperty("shortfall", ex.getShortfall());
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

Each method reads as: "when this exception escapes a controller, reply with this status, this title and this type, plus these extra fields". The extra fields added with `setProperty` are what lets Ledger's Angular app show "short by 410.00" without parsing the detail sentence.

Two details are lookup. `UNPROCESSABLE_CONTENT` is Spring's current name for 422; older code and many assistants say UNPROCESSABLE_ENTITY, which Spring Framework 7 deprecates, for the same number. And the two type constants are made-up web addresses under ledger.dev, defined next to lesson 06's two.

Notice what is in which file. `Account.withdraw` decides whether money may move and has never heard of HTTP. `ApiExceptionHandler` decides how a refusal looks on the wire and has never seen a balance. Each can change without the other.

:::keyidea Rules live in the domain; status codes live at the edge
The bank's rules are enforced by the entity and the service in `ledger-core`, which throw exceptions that carry the facts. The web edge in `ledger-app` maps each exception to a status code and a problem body: 400 for a request that is wrong as written, 404 for one that names nothing, 422 for a valid request that the rules refuse.
:::

```diagram
{
  "figure": "12.6",
  "type": "sequence",
  "width": 468,
  "caption": "A refusal starts as an exception in the account, rolls the transaction back on its way out through the proxy, and becomes a 422 only at the web edge.",
  "look": "Look at message 5: the rollback happens before the handler runs. By the time the 422 is written there is nothing left to undo, so the reply can never describe a half-done transfer.",
  "legend": [
    { "role": "neutral", "label": "client" },
    { "role": "backend", "label": "Spring and your code" },
    { "line": "dashed", "label": "exception or reply" }
  ],
  "actors": [
    { "id": "cli", "label": "curl", "role": "neutral", "mono": true },
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "px", "label": "proxy", "role": "backend" },
    { "id": "svc", "label": "Service", "sub": "Bob.withdraw", "role": "backend" },
    { "id": "h", "label": "Handler", "sub": "lesson 06", "role": "backend" }
  ],
  "messages": [
    { "from": "cli", "to": "ctl", "label": "POST 500.00", "step": 1 },
    { "from": "ctl", "to": "px", "label": "transfer(2, 1, …)", "mono": true, "step": 2 },
    { "from": "px", "to": "svc", "label": "begin, call", "step": 3 },
    { "from": "svc", "to": "px", "label": "InsufficientFunds", "style": "dashed", "step": 4 },
    { "from": "px", "to": "px", "label": "rollback", "style": "accent", "step": 5 },
    { "from": "px", "to": "ctl", "label": "rethrows", "style": "dashed", "step": 6 },
    { "from": "ctl", "to": "h", "label": "maps it", "style": "dashed", "step": 7 },
    { "from": "h", "to": "cli", "label": "422 problem", "style": "dashed", "step": 8 }
  ]
}
```

### The window for transfers

The controller is lesson 04's pattern again, in its own small class in `ledger-app`. It reads a validated `TransferRequest`, calls the service, and answers 201 Created with a `TransferResponse` (both records are in Your task):

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferController.java (the method)
  @PostMapping
  public ResponseEntity<TransferResponse> transfer(@Valid @RequestBody TransferRequest request) {
    TransferResult result = transferService.transfer(request.fromAccountId(), request.toAccountId(), request.amount());
    return ResponseEntity.status(HttpStatus.CREATED).body(TransferResponse.from(result));
  }
```

A transfer gets its own path, `/api/transfers`, instead of being a verb on an account, because it is a new thing the bank creates, with its own reference, which is also why the answer is 201.

:::tryit Send money, then too much
When your task is done, start the server with lesson 07's run command, as in lesson 50's Try it, and deposit 25.00 into Alice's account the same way. Then send these three requests, copied as given; the first two print the status line, as lesson 01's requests did:

```bash
curl -s -i -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}'
curl -s -i -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":2,"toAccountId":1,"amount":"500.00"}'
curl -s -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' -d '{"fromAccountId":1,"amount":"0"}'
```

**Predict first.** The status code of each; both balances after the first; the `shortfall` in the second; how many entries the third one's `errors` list has.

**Where to look.** The status line and the body. Ours, with the time shortened:

```terminal
HTTP/1.1 201
{"reference":"LDG-6FEA-1","fromAccountId":1,"toAccountId":2,"amount":"40.00","occurredAt":"…","fromBalanceAfter":"85.00","toBalanceAfter":"90.00"}

HTTP/1.1 422
Content-Type: application/problem+json
{"detail":"Account 2 is short by 410.0000","instance":"/api/transfers","status":422,"title":"Insufficient funds","type":"https://ledger.dev/problems/insufficient-funds","accountId":2,"shortfall":"410.00"}
```

and the third came back 400 with two errors, one for the amount and one for the missing receiver. Notice the 422's two amounts: the `detail` sentence was built from the stored four-decimal value, while the `shortfall` field went through lesson 50's `MoneySerializer`.
:::

:::yourturn Classify them
Alice has 85.00 and Bob 90.00. For each request body, give the status code and the line of code that produces the refusal (or say it succeeds).

| | from | to | amount |
|---|---|---|---|
| (a) | 1 | 2 | "85.00" |
| (b) | 1 | 99 | "1.00" |
| (c) | 1 | 2 | "85.01" |
| (d) | 2 | 2 | "1.00" |
| (e) | 1 | 2 | "-5" |
---
(a) 201. `withdraw` refuses only when `balance.compareTo(amount) < 0`, and 85.00 is not less than 85.00, so Alice may go to exactly zero. (b) 404: the second fetch in `TransferService`, which throws `AccountNotFoundException`, mapped by lesson 06's handler. (c) 422 with a shortfall of "0.01", from `Account.withdraw`. (d) 400 same-account, from the equality check at the top of `transfer`, before any account is fetched. (e) 400 validation-failed, from the minimum of 0.01 on `TransferRequest.amount`; the controller method never runs, and neither does the Guava check in the service, which is there for callers that do not come through the web. (Reasoned from the code.)
:::

:::yourturn Where does the change go?
The bank decides that no single transfer may exceed 1,000.00, and the client should get a 422 with the type `…/transfer-limit`. An assistant proposes adding `@DecimalMax("1000.00")` to `TransferRequest.amount`. Is that the right place? Say what status the client would get, and where you would put the rule instead.
---
The annotation would work mechanically, but it gives the wrong answer and puts the rule in the wrong place. A failed validation annotation is a 400 validation-failed, not a 422: it says the form was filled in wrong, while the bank's intent is "valid request, refused by a rule". And it lives in `ledger-app`, so any other caller of `TransferService` (a scheduled payment, a future endpoint) would skip it. The rule belongs in `ledger-core`: a check in `TransferService.transfer` that throws a new unchecked exception (say `TransferLimitExceededException`), plus one handler method in `ApiExceptionHandler` that maps it to 422 with its own type, exactly like insufficient funds.
:::

## When the reply slip is lost

One failure no status code can fix. Alice's app sends the 40.00 transfer; the server commits it and sends 201; the network drops the reply. Alice's app waits, gives up and cannot tell whether the transfer happened. If it simply sends the same request again, the server sees a new request and moves the money a second time.

```diagram
{
  "figure": "12.7",
  "type": "timeline",
  "width": 468,
  "caption": "A lost reply leaves the client unable to tell a transfer that failed from one that committed, and a blind retry moves the money twice.",
  "look": "Look at the server row: two commits, and nothing on the server connects the second to the first.",
  "legend": [
    { "role": "frontend", "label": "client" },
    { "role": "backend", "label": "server" },
    { "role": "failure", "label": "lost" }
  ],
  "rows": [
    { "label": "client", "segments": [
      { "from": 0, "to": 1, "label": "POST", "role": "frontend" },
      { "from": 1, "to": 5, "label": "waiting", "role": "neutral" },
      { "from": 5, "to": 6, "label": "retry", "role": "frontend" } ] },
    { "label": "network", "segments": [ { "from": 3, "to": 5, "label": "201 lost", "role": "failure" } ] },
    { "label": "server", "segments": [
      { "from": 1, "to": 3, "label": "transfer 1", "role": "backend" },
      { "from": 6, "to": 8, "label": "transfer 2", "role": "backend", "accent": true } ] }
  ],
  "ticks": [0, 1, 2, 3, 4, 5, 6, 7, 8],
  "markers": [{ "t": 5, "label": "timeout" }],
  "axis": "time →"
}
```

`@Transactional` cannot help here, and it is worth being precise about why. A transaction makes one request all or nothing. Each of the two requests was its own complete, correct transaction. Nothing was half done; something was done twice.

The standard fix is an **idempotency key**: the client invents a unique id for each intended transfer (a random UUID, say) and sends it with the request; the server stores the key with the result, and when a second request arrives with the same key it returns the stored result instead of moving money again. Ledger does not implement one, to keep the course's transfer short; any real payment API must, and it is a good feature to build with an assistant once the course is done.

:::yourturn The retry
With no idempotency key, Alice's app retries the identical 40.00 request once after a timeout, and the first attempt had in fact committed. Alice started with 125.00 and Bob with 50.00. (a) What are their balances, and how many `TRANSFER_OUT` lines does Alice have? (b) Would putting `@Transactional` on the controller method have prevented it?
---
(a) Alice 45.00 and Bob 130.00, and two `TRANSFER_OUT` lines of 40.00 with different references, because each request asked the container for a new generator. (b) No. The controller would simply open the transaction one step earlier; there would still be two requests and two committed transactions. Atomicity protects one request from half-finishing; it says nothing about the same intention arriving twice.
:::

## Your task

The start state adds this lesson's two test classes in `ledger-app`:

- **TransferServiceTest** runs real transfers between customers of its own: Gina sends Hugo 30.00; two transfers in a row whose second reference must end in -1; Kim tries 500.00 out of 20.00 and must keep everything.
- **TransferControllerTest** checks the replies: 201 with string money, the 422 problem with the account and the shortfall, 400 same-account, two validation errors.

Nothing older changes. At the start, the test run stops while compiling these two tests, because the package they use does not exist yet.

:::recipe Add transfers: one transaction, a rule that can refuse, a fresh reference
Work in `practice/` with the IDE's terminal. Paths below are relative to `practice/apps/ledger-api`.

1. Start the lesson: in the Build tab, press **Start lesson**. This adds the two test classes.

2. Move into the server folder:

   ```bash
   cd apps/ledger-api
   ```

3. Add the transfer builders to the journal card. In `ledger-core/src/main/java/dev/ledger/transaction/Transaction.java`, right after the `deposit` builder, add the two methods from "A transfer is two journal lines with one cheque number".

4. Create the transfer package in `ledger-core`: the folder `ledger-core/src/main/java/dev/ledger/transfer`, and in it the receipt record and the two refusals. `InsufficientFundsException.java` is the listing in "The rule belongs to the account". The other two:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferResult.java
   package dev.ledger.transfer;

   import java.math.BigDecimal;
   import java.time.Instant;

   /** What the service hands back: enough for a receipt, nothing the web layer has to recompute. */
   public record TransferResult(String reference, Long fromAccountId, Long toAccountId, BigDecimal amount, Instant occurredAt, BigDecimal fromBalanceAfter, BigDecimal toBalanceAfter) {}
   ```

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/SameAccountTransferException.java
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

5. Give the account its rule. In `ledger-core/src/main/java/dev/ledger/account/Account.java`, add the import `dev.ledger.transfer.InsufficientFundsException` and, right after `deposit`, the `withdraw` method from "The rule belongs to the account". Only `withdraw` may lower a balance, and it refuses to go below zero.

6. Create the transfer officer, `ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`. It is the two parts shown above, fields and constructor first, then the method, inside this frame:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java (the frame)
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

   /** Moves money between two accounts as ONE unit of work: two balance updates and two journal lines. */
   @Service
   public class TransferService {

     // the four fields and the constructor from "A fresh reference generator for every transfer"

     // the transfer method from "One pencil session for four writes"
   }
   ```

   This is the whole transfer: one transaction, both cards, both journal lines, one reference.

7. Add the request and reply records in a new folder, `ledger-app/src/main/java/dev/ledger/transfer`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferRequest.java
   package dev.ledger.transfer;

   import jakarta.validation.constraints.DecimalMin;
   import jakarta.validation.constraints.NotNull;
   import java.math.BigDecimal;

   public record TransferRequest(
       @NotNull(message = "fromAccountId is required") Long fromAccountId,
       @NotNull(message = "toAccountId is required") Long toAccountId,
       @NotNull(message = "amount is required") @DecimalMin(value = "0.01", message = "amount must be at least 0.01") BigDecimal amount) {}
   ```

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferResponse.java
   package dev.ledger.transfer;

   import java.math.BigDecimal;
   import java.time.Instant;

   public record TransferResponse(String reference, Long fromAccountId, Long toAccountId, BigDecimal amount, Instant occurredAt, BigDecimal fromBalanceAfter, BigDecimal toBalanceAfter) {

     static TransferResponse from(TransferResult r) {
       return new TransferResponse(r.reference(), r.fromAccountId(), r.toAccountId(), r.amount(), r.occurredAt(), r.fromBalanceAfter(), r.toBalanceAfter());
     }
   }
   ```

8. Add the window, `ledger-app/src/main/java/dev/ledger/transfer/TransferController.java`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferController.java
   package dev.ledger.transfer;

   import jakarta.validation.Valid;
   import org.springframework.http.HttpStatus;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.PostMapping;
   import org.springframework.web.bind.annotation.RequestBody;
   import org.springframework.web.bind.annotation.RequestMapping;
   import org.springframework.web.bind.annotation.RestController;

   /** POST /api/transfers: a transfer is a resource you CREATE (hence 201), not a verb on an account. */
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

9. Map the two refusals. In `ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java`:
   - add two imports:

     ```java ApiExceptionHandler.java (imports to add)
     import dev.ledger.transfer.InsufficientFundsException;
     import dev.ledger.transfer.SameAccountTransferException;
     ```

   - under the two existing type constants, add two more:

     ```java ApiExceptionHandler.java (constants to add)
     private static final URI INSUFFICIENT_FUNDS = URI.create("https://ledger.dev/problems/insufficient-funds");
     private static final URI SAME_ACCOUNT = URI.create("https://ledger.dev/problems/same-account");
     ```

   - after the method that handles `AccountNotFoundException`, add the two methods from "The two new handlers".

   Insufficient funds now answers 422 and a transfer to yourself 400.

10. Run the tests:

    ```bash
    ./mvnw test
    ```

    This compiles everything and runs every test of the server, this lesson's and all earlier ones. Expect `Failures: 0, Errors: 0` and `BUILD SUCCESS`. Then do the Try it above if you want to see a transfer, and a refusal, by hand.

11. Press **Check my work** at the top of the lesson. The checks run the two test classes and read your sources: the service in `ledger-core`, the annotation on `transfer`, the object provider, the rule in the account, and the two handlers. (From a terminal: `npm run check -- 12` in the course folder.)
:::

## Takeaways

1. A transfer is four writes, two balances and two journal lines sharing one reference, in one `@Transactional` service method; the repositories' own transactions join it by default (propagation `REQUIRED`), so a single commit or rollback covers both accounts.
2. A rule that must always hold, such as "never below zero", belongs in the entity and is broken by throwing an unchecked exception that carries the facts; the web edge maps each exception to a status: 400 for a request wrong as written, 404 for one that names nothing, 422 for a valid request the rules refuse.
3. A prototype bean injected into a singleton is built once, at start-up; to get a new one per use, inject an `ObjectProvider` and call `getObject()` each time.

## Suggested reading

- [Spring Framework — Transaction propagation](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/tx-propagation.html): the picture of `PROPAGATION_REQUIRED` is Figure 12.3 seen from Spring's side; the other rules on the page are lookup.
- [Spring Framework — Bean scopes](https://docs.spring.io/spring-framework/reference/core/beans/factory-scopes.html): the section "Singleton Beans with Prototype-bean Dependencies", quoted above, and the neighbouring paragraph on looking up a fresh instance.
- [RFC 9110, section 15.5.21](https://www.rfc-editor.org/rfc/rfc9110#status.422): the definition of 422, two short paragraphs.
- [Spring Framework — Error responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html): `ProblemDetail` and its extra fields, from lesson 06, for reference.
- [HttpStatus (Spring Framework 7.0 API)](https://docs.spring.io/spring-framework/docs/7.0.x/javadoc-api/org/springframework/http/HttpStatus.html): find `UNPROCESSABLE_CONTENT` and the deprecation note on `UNPROCESSABLE_ENTITY`.
