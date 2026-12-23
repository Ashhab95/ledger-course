---
id: "14"
slug: "14-exact-money-and-the-deposit-endpoint"
title: "Exact money: BigDecimal, NUMERIC(19,4), money as a JSON string, and the deposit endpoint"
phase: 2
minutes: 75
format: 3
concepts:
  - { name: "Java 21 — BigDecimal", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html" }
  - { name: "Java 21 — RoundingMode", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/RoundingMode.html" }
  - { name: "Spring Boot — JSON (Jackson 3, @JacksonComponent)", url: "https://docs.spring.io/spring-boot/reference/features/json.html" }
  - { name: "Spring Boot — Testing Spring Boot applications (test slices)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/money/Money.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/DepositRequest.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/TransactionResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
prereqs: ["05", "07", "13"]
figures: 5
deferred:
  - { what: "`Money.subtract` and refusing a withdrawal larger than the balance", where: "lesson 15" }
  - { what: "how the Angular app shows the money strings it receives, without doing arithmetic on them", where: "lesson 19" }
  - { what: "money in the contract file, `type: string, format: number`", where: "lesson 26" }
---

After lesson 13, Ledger can take a deposit, but only from the inside. The service's deposit method raises a balance and writes a journal line in one transaction, and a test proves it; no customer can reach it, because there is no HTTP endpoint for it. Two more things were left open. The arithmetic is a bare addition, with no agreed rule for how many decimals an amount keeps or how it is rounded. And if a balance were sent to a browser today, it would leave the server as a JSON number, which a browser cannot hold exactly. This lesson closes all three: one money rule in one class, money on the wire as text, and the endpoint `POST /api/accounts/1/deposits` through which Alice pays in her 25.00.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "controller",
  "builtThrough": "14",
  "figure": "14.1",
  "caption": "The deposit gets its window in the controller, and the amount must stay exact on every hop of the click path, from the browser down to the database and back.",
  "look": "Look at the crimson controller: it is new for deposits in this lesson, and it is also where Java objects turn into JSON on the way out, which is where money most easily loses its exactness."
}
```

Figure 14.1 is lesson 00's click path. Lesson 13 worked at the officer's desk (the service) and below it; this lesson works on both sides of that desk. The three ideas sit at three places on the path:

| Idea | Where on the map | Section |
|---|---|---|
| counting money exactly, with one rounding rule | the entity and the database column | "A double cannot count cents" to "One rule, in one place" |
| money on its way to the browser | the edge of the server, where Java objects become JSON | "Money leaves the server as text" |
| a window for the deposit | the controller | "The deposit endpoint" |

## A double cannot count cents

Lesson 11 gave Alice's balance the Java type `BigDecimal`, not `double`, and lesson 13's deposit added to it. Neither lesson said why a `double`, the number type every Java and Python program reaches for first, is not allowed near money; lesson 11 parked the question, and lesson 04 before it. Here is the answer, run in jshell, the interactive Java prompt that comes with the JDK:

| Expression | Result |
|---|---|
| `0.1 + 0.2` (two doubles) | `0.30000000000000004` |
| `new BigDecimal(0.1)` (a BigDecimal built from a double) | `0.1000000000000000055511151231257827021181583404541015625` |
| `new BigDecimal("0.1").add(new BigDecimal("0.2"))` | `0.3` |

A `double` stores a number in binary. Most decimal fractions have no exact binary form, for the same reason that 1/3 has no exact decimal form: written in binary, 0.1 goes on forever and is cut off. So a double holds a number very close to 0.1, and the error shows as soon as you add two of them. For a physics simulation that is fine. For money it is not: a bank whose totals are off by a fraction of a cent cannot reconcile its books.

The bank's rule, in the branch picture, is that money is written in the book as exact digits, never as an estimate that happens to be close. The Java type for that is **BigDecimal**: an exact decimal number, stored as a whole number of units plus a count of digits after the point, the scale you met in lesson 11. 125.0000 is the whole number 1250000 with scale 4.

If you know Python, this is `decimal.Decimal` under another name, and Python's floats print the same `0.30000000000000004`.

```diagram
{
  "figure": "14.2",
  "type": "compare",
  "width": 468,
  "caption": "A double keeps the nearest binary fraction to 0.1, which is not 0.1; a BigDecimal keeps the digits themselves, so 0.1 is exactly 0.1.",
  "look": "Look at the bottom box on each side: only the left one has digits that nobody typed. That tail is the error that surfaces as `0.30000000000000004`.",
  "legend": [
    { "role": "backend", "label": "a Java value" },
    { "role": "failure", "label": "not what was typed" }
  ],
  "left": { "title": "double 0.1", "spec": { "type": "boxes", "nodes": [
    { "id": "in", "label": "you write 0.1", "role": "backend", "x": 10, "y": 0, "w": 190, "h": 40 },
    { "id": "bin", "label": "binary 0.000110011…", "sub": "cut off after 52 bits", "role": "backend", "mono": true, "x": 10, "y": 90, "w": 190, "h": 46 },
    { "id": "out", "label": "0.1000000000000000055…", "role": "failure", "mono": true, "accent": true, "x": 10, "y": 186, "w": 190, "h": 40 } ],
    "edges": [ { "from": "in", "to": "bin", "label": "stored as" }, { "from": "bin", "to": "out", "label": "really is" } ] } },
  "right": { "title": "BigDecimal \"0.1\"", "spec": { "type": "boxes", "nodes": [
    { "id": "in", "label": "you write \"0.1\"", "role": "backend", "x": 10, "y": 0, "w": 190, "h": 40 },
    { "id": "dig", "label": "unscaled 1, scale 1", "sub": "a whole number and a count", "role": "backend", "mono": true, "x": 10, "y": 90, "w": 190, "h": 46 },
    { "id": "out", "label": "0.1", "role": "backend", "mono": true, "x": 10, "y": 186, "w": 190, "h": 40 } ],
    "edges": [ { "from": "in", "to": "dig", "label": "stored as" }, { "from": "dig", "to": "out", "label": "really is" } ] } },
  "verdict": "Same number typed; only the decimal type keeps it."
}
```

The second row of the jshell table is a warning: a `BigDecimal` built from a double copies the double's error. Build money from text, `new BigDecimal("25.00")`, or let Jackson build it from the JSON text it reads, as a later section shows.

### The column: NUMERIC(19, 4)

The database needs the same exactness. Lessons 11 and 12 gave the balance column the type `NUMERIC(19, 4)`, and lesson 13's V3 file used it again for the amount and the balance-after columns. A NUMERIC column stores exact decimal digits: 19 digits in all, 4 of them after the point, so the largest amount is just under a thousand trillion.

Four decimals rather than two leave room for interest and currency conversion later, where fractions of a cent appear in the middle of a calculation. What Ledger shows to people is rounded to two. That is why lesson 13's figures said `125.0000`: on its way into the book every amount ends up with four decimals.

## One rule, in one place

Lesson 13's deposit already computes exactly. These are the lines you wrote there:

```java Account.java and AccountService.java as lesson 13 left them (excerpt)
// Account.deposit
if (amount == null || amount.signum() <= 0) { … refuse … }
this.balance = this.balance.add(amount);

// AccountService.deposit
Transaction entry = Transaction.deposit(accountId, amount, account.getBalance(), Instant.now(clock), nextReference("DEP"));
```

`BigDecimal.add` never loses a cent. What these lines lack is a decision. The amount keeps whatever decimals the caller sent: 25, 25.00 and 25.005 all go into the journal as they arrived, and the database then pads or rounds them to four places by its own rules, out of sight of the Java code. Each future piece of code that touches money (transfers in lesson 15, statements later) would be free to pick its own number of decimals and its own rounding. A bank wants one rule, written once: the "exact number of decimals everywhere" that lesson 06 parked when the daily limit first appeared.

### Rounding: half-even

Bringing a number to fewer decimals means rounding, and an exact half needs a rule. Ledger uses **HALF_EVEN**, often called banker's rounding: an exact half goes to the even neighbour. Over many roundings the ups and downs cancel out, instead of drifting upwards as "always round half up", the rule from school, does. From jshell again:

| Rounding to two decimals | HALF_EVEN | HALF_UP |
|---|---|---|
| `0.125` | `0.12` | `0.13` |
| `0.135` | `0.14` | `0.14` |

Python's built-in `round` uses the same half-even rule, which is why `round(0.5)` is 0 there.

### The `Money` class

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
  // … plus subtract (for lesson 15) and a ZERO constant; the whole file is in Your task
}
```

Read it as four rules, one per method:

| Method | The rule |
|---|---|
| `normalize` | any amount is brought to four decimals, rounding half-even (`setScale` is the `BigDecimal` method that does it) |
| `add` | add, then normalize, so a sum always has four decimals |
| `isPositive` | lesson 13's "more than zero" test, with a name |
| `format` | what a person sees: two decimals, written out in full (`toPlainString` never writes `1E+2` for a hundred) |

:::worked What normalize does to five amounts
This lesson's tests assert each of these. Predict what `normalize` gives for `100`, `0.00005`, `0.00015` and `0.00025`, and what `add` gives for 10 plus 15.5.

**Solution.** Bring each to four decimals; only exact halves need the even rule.

| Input | Four decimals would cut at | Neighbours | Result |
|---|---|---|---|
| `100` | nothing to cut | | `100.0000` (padded) |
| `0.00005` | the 5 is an exact half | `0.0000` and `0.0001` | `0.0000`: 0 is even |
| `0.00015` | an exact half | `0.0001` and `0.0002` | `0.0002`: 2 is even |
| `0.00025` | an exact half | `0.0002` and `0.0003` | `0.0002`: 2 is even |
| `10 + 15.5` | nothing to cut | | `25.5000` |

Look at the last two half rows: one rounds up and the other down. That is the cancelling-out the rule exists for.
:::

### Lines you wrote in lesson 13 change

Now the honest part. The money rules are only worth having if the account and the service use them, so three lines you wrote in lesson 13 change, and one older line from lesson 11 joins them:

| Where | Lesson 13 | Now |
|---|---|---|
| `Account.deposit`, the check | the `null` and `signum()` test | `!Money.isPositive(amount)` |
| `Account.deposit`, the sum | `this.balance.add(amount)` | `Money.add(this.balance, amount)` |
| `Account`'s constructor | `this.balance = openingBalance;` | `this.balance = Money.normalize(openingBalance);` |
| `AccountService.deposit`, the journal line | `amount` | `Money.normalize(amount)` |

The `deposit` method of the card now reads:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java (deposit, now)
  /** The entity owns its arithmetic: nobody outside can set an arbitrary balance. */
  public void deposit(BigDecimal amount) {
    if (!Money.isPositive(amount)) {
      throw new IllegalArgumentException("deposit amount must be positive: " + amount);
    }
    this.balance = Money.add(this.balance, amount);
  }
```

The behaviour lesson 13 tested does not change: a deposit of zero is still refused, Dana's 10.00 plus 15.00 is still 25.00. What changes is that every balance and every journal amount now has exactly four decimals in Java too, decided in one place, before the database sees it.

:::trap Two equal amounts are not equals
Lesson 11's Your turn "Same amount, equal?" already showed it: `equals` says 125.00 and 125.0000 differ, because it compares the value and the scale; `compareTo` compares the value only and returns 0.

For money, always compare with `compareTo`. The course's tests do the same through AssertJ's "is equal by comparing to" check. That is why lesson 13's `DepositServiceTest` passed while your amounts had mixed scales, and why it still passes now that they all have four decimals.
:::

:::yourturn Round it, compare it
(a) What does `Money.format` return for 125.0050 and for 125.0150?

(b) In lesson 15, the account must refuse to give out more than its balance. Which test is right for "not enough money": `equals` between balance and amount, `compareTo` with a result below 0, or comparing the two as doubles? What is wrong with the other two?
---
(a) `125.00` and `125.02`. Both are exact halves at two decimals. For 125.0050 the neighbours are 125.00 and 125.01, and the even last digit is 0; for 125.0150 they are 125.01 and 125.02, and the even one is 2. (b) `balance.compareTo(amount) < 0` is right: it compares values exactly, whatever their scales. `equals` answers a different question (same value and same scale), and converting to `double` brings back the binary rounding error this lesson started with. Lesson 15 uses `compareTo`.
:::

## Money leaves the server as text

The server now holds 125.0000 exactly, in Java and in the column. The last hop is the reply. Spring turns a returned Java object into JSON with Jackson (lesson 05), and by default Jackson writes a `BigDecimal` as a JSON number: `"balanceAfter": 125.0000`, no quotes. The program that reads that reply in Ledger's finished form is the Angular app, which is JavaScript, and JavaScript reads every JSON number into a double. The exact digits the server kept so carefully would become the kind of number that prints `0.30000000000000004`.

Lesson 05 parked this when its first replies carried money. Ledger writes money on the reply slip as text: `"balanceAfter": "125.00"`, in quotes, a JSON string. A string is copied character by character, so the browser receives exactly the digits the server meant.

In the branch picture, the clerk writes the amount on the reply slip in plain digits for the counter to copy, rather than letting the counter re-key it into its own calculator. The rule for the browser follows: it displays money and sends money back, and it never does arithmetic on it. Arithmetic on money happens in one place, the server, in `BigDecimal` through `Money`.

```diagram
{
  "figure": "14.3",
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

`@JacksonComponent` is what connects the class to Spring. It marks a class as a bean that Spring Boot registers with the JSON mapper it set up, so every reply the application writes uses it.

It applies to every `BigDecimal` in every reply, not only to deposits: the bank's daily transfer limit from lesson 06 also leaves as the string "5000.00" from now on. That is why the start state changed one older test to accept a string there.

Reading is unchanged. Jackson builds a `BigDecimal` from `{"amount":"25.00"}` and from `{"amount":25}` alike, straight from the JSON text, so a client that sends a number still gets an exact value. Ledger's own clients send strings.

### Why this annotation, and not a configuration class

There is another way to register a serializer: a `@Configuration` class that adjusts the JSON mapper. In the running application it works just as well. It fails in one place, the controller tests.

The controller test for deposits is a `@WebMvcTest`, lesson 05's slice test that starts only the web layer of the application, not all of it. Spring Boot's documentation lists what such a slice loads, and the list includes `@JacksonComponent` classes but not `@Configuration` classes.

```diagram
{
  "figure": "14.4",
  "type": "compare",
  "width": 468,
  "caption": "The full application and the web slice build different sets of beans, and only a `@JacksonComponent` serializer is in both.",
  "look": "Look at the dashed box on the right: a serializer registered from a `@Configuration` class is simply not there in the slice, so the controller test's replies are written by Jackson's default.",
  "legend": [
    { "role": "backend", "label": "a bean that is built" },
    { "box": "dashed", "label": "not built in this test" }
  ],
  "left": { "title": "@SpringBootTest: the whole app", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 10, "y": 0, "w": 190, "h": 40 },
    { "id": "j", "label": "@JacksonComponent", "sub": "serializer", "role": "backend", "mono": true, "x": 10, "y": 60, "w": 190, "h": 44 },
    { "id": "k", "label": "@Configuration", "sub": "classes", "role": "backend", "mono": true, "x": 10, "y": 124, "w": 190, "h": 44 },
    { "id": "s", "label": "services, repositories", "role": "backend", "x": 10, "y": 188, "w": 190, "h": 40 } ] } },
  "right": { "title": "@WebMvcTest: the web slice", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 10, "y": 0, "w": 190, "h": 40 },
    { "id": "j", "label": "@JacksonComponent", "sub": "serializer", "role": "backend", "mono": true, "x": 10, "y": 60, "w": 190, "h": 44 },
    { "id": "k", "label": "@Configuration", "sub": "skipped", "role": "neutral", "mono": true, "dashed": true, "accent": true, "x": 10, "y": 124, "w": 190, "h": 44 },
    { "id": "s", "label": "service: a stand-in", "role": "neutral", "dashed": true, "x": 10, "y": 188, "w": 190, "h": 40 } ] } },
  "verdict": "Register the serializer the way both of them see it."
}
```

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
(a) `"0.100.20"`: `+` on two strings joins them. (b) `0.30000000000000004`: both values would have become doubles. (c) It should not. The server is the only place that does arithmetic on money, in `BigDecimal`; the browser displays the strings it receives. When a later lesson shows a balance, it is a figure the server computed. (Lesson 19 adds one total that exists only on screen, and shows how to add it in whole cents so it stays exact; it is never sent back or used for a decision.) (Both results are standard JavaScript behaviour; we did not run them in a browser.)
:::

## The deposit endpoint

The last piece connects the window to the officer, and it uses nothing new. Lesson 05 showed how a controller method answers a path; lesson 07 showed how a request record refuses bad input before the controller runs. The deposit gets one of each.

The request body is a record with one field. Its annotations are lesson 07's: the amount must be present and at least 0.01, so `{"amount":"0.00"}` is refused with a 400 before the service is ever called.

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

It answers 201 Created because a deposit creates something new, a journal line.

An unknown account id is already handled: the service throws lesson 07's `AccountNotFoundException`, which becomes a 404.

The controller is also the colleague lesson 13 promised. Its `accountService` field holds the door assistant, so every deposit that arrives over HTTP runs in lesson 13's transaction.

```diagram
{
  "figure": "14.5",
  "type": "stack",
  "width": 468,
  "caption": "The deposit's pieces stacked in the order a request meets them, lesson 13's in the middle and this lesson's at the top and on the way out.",
  "look": "Look at the transaction box: it is the only piece that spans two others. The proxy's transaction wraps the service and everything the archivists do for it; the request record's check and the serializer happen outside it.",
  "legend": [
    { "role": "frontend", "label": "the request" },
    { "role": "backend", "label": "Spring and your code" },
    { "role": "infra", "label": "database" }
  ],
  "layers": [
    { "label": "POST /api/accounts/1/deposits", "sub": "{\"amount\":\"25.00\"}", "role": "frontend", "mono": true },
    { "label": "AccountController.deposit", "sub": "DepositRequest checked (400), reply via MoneySerializer", "role": "backend", "mono": true, "accent": true },
    { "label": "proxy: one transaction", "sub": "begin … commit or rollback (lesson 13)", "role": "backend" },
    { "label": "AccountService.deposit", "sub": "card changed through Money, journal line saved", "role": "backend", "mono": true },
    { "label": "the two repositories", "sub": "select, insert, update", "role": "backend" },
    { "label": "H2", "sub": "accounts · transactions", "role": "infra" }
  ]
}
```

:::tryit Deposit into Alice's account
When your task is done, start the server from the `apps/ledger-api` folder with lesson 08's run command, and wait for the line saying Ledger started:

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
{"id":1,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"125.00","occurredAt":"…","reference":"DEP-BC799FE6"}
{"id":2,"accountId":1,"type":"DEPOSIT","amount":"0.10","balanceAfter":"125.10","occurredAt":"…","reference":"…"}
```

and the third command showed Alice's balance as "125.10". A number went in; a string came out. The database is in memory and rebuilt by Flyway at every start, so after a restart Alice is back at 100.00. Stop the server with Ctrl+C when you are done.
:::

## Your task

The start state contains this lesson's three test classes:

- **MoneyTest** checks the money rules on their own: four decimals, half-even rounding, two-decimal plain format.
- **DepositControllerTest** checks the endpoint: 201 with string money, 400 for a zero amount, 404 for an unknown account.
- **MoneyWireFormatTest** checks that every `BigDecimal` is written as a two-decimal string, and that both a string and a number are read back exactly.

It also contains an updated copy of lesson 06's `BankControllerTest`, which now accepts the daily limit as a string. Like every test in the course, they are read-only for you. Lesson 13's `DepositServiceTest` is still there and must stay green.

:::worked Red, then red for a different reason
What does `./mvnw test` print at the start, and after the `Money` class exists?

**Solution.** The compiler reads every test before any test runs, so the first error is a compile error. These are our runs (paths shortened):

| Your code | First error |
|---|---|
| start state | `MoneyTest.java:[19,16] cannot find symbol` with `symbol: variable Money` |
| `Money` added, `Account` and `AccountService` switched to it | everything compiles and ledger-core's tests pass, `MoneyTest` included; in ledger-app, `DepositControllerTest` fails with `expected: 201 but was: 404` (no endpoint yet) and `MoneyWireFormatTest` with `expected: "{"amount":"100.00"}" but was: "{"amount":100.0000}"` (no serializer yet) |
| records, endpoint and serializer added | `BUILD SUCCESS` |

The second row is the useful one: a test that compiles and then fails tells you exactly which behaviour is missing.
:::

:::recipe Exact money, money as text, and the deposit endpoint
Work in `practice/` with the IDE's terminal. Paths below are relative to `practice/apps/ledger-api`.

1. Start the lesson: in the Build tab, press **Start lesson**. This adds the tests described above.

2. Move into the server folder, where every command below runs:

   ```bash
   cd apps/ledger-api
   ```

3. Create the money rules. Create `ledger-core/src/main/java/dev/ledger/money/Money.java`:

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

4. Switch the account to the money rules. Open `ledger-core/src/main/java/dev/ledger/account/Account.java` and make three edits:
   - add the import `dev.ledger.money.Money`;
   - in the public constructor, change the balance line so it reads `this.balance = Money.normalize(openingBalance);`;
   - replace the body of `deposit` with the one in "Lines you wrote in lesson 13 change" (the listing titled "Account.java (deposit, now)").

   Every balance is now stored with four decimals, decided by `Money`.

5. Switch the journal line to the money rules. In `ledger-core/src/main/java/dev/ledger/account/AccountService.java`, add the import `dev.ledger.money.Money`, and in `deposit` change the `Transaction.deposit(...)` line so its second argument is `Money.normalize(amount)` instead of `amount`:

   ```java AccountService.java (the changed line)
   Transaction entry = Transaction.deposit(accountId, Money.normalize(amount), account.getBalance(), Instant.now(clock), nextReference("DEP"));
   ```

   If you run `./mvnw test` (step 9) now, you see the Worked example's second row.

6. Add the request and reply records in `ledger-app/src/main/java/dev/ledger/account/`:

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

7. Add the endpoint. Open `ledger-app/src/main/java/dev/ledger/account/AccountController.java`. Add two imports:

   ```java AccountController.java (imports to add)
   import dev.ledger.transaction.Transaction;
   import org.springframework.http.HttpStatus;
   ```

   Then, at the end of the class, after the method that opens an account, add the `deposit` method from "The deposit endpoint". This answers deposit requests.

8. Write money as text. Create `ledger-app/src/main/java/dev/ledger/config/MoneySerializer.java` with the listing in "MoneySerializer: one class changes every reply". Every `BigDecimal` in every reply becomes a two-decimal string.

9. Run the tests:

   ```bash
   ./mvnw test
   ```

   This compiles everything and runs every test of the server, this lesson's and all earlier ones. Expect `Tests run: …, Failures: 0, Errors: 0` for each module and `BUILD SUCCESS`. Then do the Try it above to see a deposit by hand.

10. Press **Check my work** at the top of the lesson. The checks run this lesson's three test classes together with lesson 13's, and read your sources for the pieces above. (From a terminal: `npm run check -- 14` in the course folder.)
:::

## Takeaways

1. A `double` stores most decimal fractions inexactly, so money is exact digits everywhere in Ledger: `BigDecimal` built from text in Java, `NUMERIC(19,4)` in the database, compared with `compareTo`, never `equals`.
2. One class, `Money`, owns the rules: four decimals stored, two shown, half-even rounding; the entity and the service do their arithmetic through it, so no other code picks its own scale.
3. Money leaves the server as a JSON string written by a `@JacksonComponent` serializer, because a browser turns JSON numbers into doubles; the browser shows money and sends it back, and only the server computes with it.

## Suggested reading

- [Java 21 — BigDecimal](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html): the class description explains unscaled value and scale; the warning about the `double` constructor is on `BigDecimal(double)`.
- [Java 21 — RoundingMode](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/RoundingMode.html): the table of every rounding mode against the same inputs; find the HALF_EVEN column.
- [Spring Boot — JSON](https://docs.spring.io/spring-boot/reference/features/json.html): Jackson 3 in Spring Boot and the `@JacksonComponent` example this lesson's serializer follows.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): find the paragraph listing what `@WebMvcTest` loads; it is the reason for the annotation choice.
