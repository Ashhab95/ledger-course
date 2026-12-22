---
id: "06"
slug: "06-validation-and-problemdetail"
title: "Validation and error handling with ProblemDetail"
phase: 1
minutes: 85
format: 3
concepts:
  - { name: "Spring Framework — Error responses (RFC 9457)", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html" }
  - { name: "Spring Framework — @RequestBody and validation", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html" }
  - { name: "Spring Boot — Servlet web applications: error handling", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Spring Boot — Validation", url: "https://docs.spring.io/spring-boot/reference/io/validation.html" }
  - { name: "Jakarta Validation 3.1", url: "https://jakarta.ee/specifications/bean-validation/3.1/" }
  - { name: "RFC 9457 — Problem Details for HTTP APIs", url: "https://www.rfc-editor.org/rfc/rfc9457" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountNotFoundException.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
prereqs: ["04", "05"]
figures: 7
deferred:
  - { what: "422, the status for a request the server understood and refuses on the bank's rules (insufficient funds)", where: "lesson 12" }
  - { what: "showing the server's rejection slip, field by field, in the Angular form", where: "lesson 19" }
  - { what: "the contract that declares every error answer as a problem document", where: "lesson 23" }
  - { what: "the 403 rejection slip for an account that is not yours", where: "lesson 31" }
---

After lesson 05, Ledger's server lists Alice's and Bob's accounts, opens new ones, describes the bank at `GET /api/bank`, and reads its settings from a file. It also believes every slip it is handed. It will open an account for an owner whose name is three spaces and whose opening balance is minus five, and when it does refuse something, each refusal looks different from the last. This lesson teaches the server to say no properly: an incomplete slip is refused at the window before the bank's officer ever sees it, an account that does not exist is reported by throwing an exception, and every refusal, whatever its cause, goes out on the same standard rejection slip.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "controller",
  "builtThrough": "06",
  "figure": "6.1",
  "caption": "This lesson works at the window: the clerk's layer learns to refuse bad slips and to answer every refusal in one standard shape.",
  "look": "Look at the boxes on either side of the crimson one. The service below it still holds the bank's rules; the HTTP request above it is where a bad slip arrives from. A refusal for a badly filled slip should never travel further down than the crimson box."
}
```

Figure 6.1 is lesson 00's path of one click. Lesson 04 built the controller, the window clerk who turns an HTTP request into a Java method call; this lesson stays at that window and teaches it what to do with a slip it should not accept.

## What Ledger does with a bad slip today

Start by watching the problem. The three requests below are what a careless or hostile client could send to lesson 05's server: an account with a blank owner and a negative balance, a request for account 42 (there are only accounts 1 and 2), and a body whose JSON stops in the middle.

:::tryit Three bad slips against lesson 05's server
If you have not pressed Start lesson yet, start the server the way you did in lesson 05, from the server folder, and send the three requests from a second terminal:

```bash
./mvnw -pl ledger-app spring-boot:run      # first terminal: start the server (lesson 07 explains -pl)
curl -i -X POST localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{"ownerName":"   ","openingBalance":-5}'
curl -i localhost:8080/api/accounts/42
curl -i -X POST localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{"ownerName":'
```

(If you already pressed Start lesson, the server will not start until the task is done, for a reason the task explains; read our output below instead.)

**Predict first.** For each request, write down the status code you expect and whether the answer has a body.

**Where to look.** The first line of each answer (the status) and the last line (the body). Ours are below.
:::

```terminal
POST {"ownerName":"   ","openingBalance":-5}
HTTP/1.1 201
{"id":3,"ownerName":"   ","balance":-5,"openedAt":"2026-12-22T05:57:16.465083Z"}

GET /api/accounts/42
HTTP/1.1 404
Content-Length: 0

POST {"ownerName":
HTTP/1.1 400
{"timestamp":"2026-12-22T05:57:16.492Z","status":400,"error":"Bad Request","path":"/api/accounts"}
```

The first answer is the worst, because it is not a refusal at all. `201` is "created": the bank now holds an account that should never have been opened, and `GET /api/accounts` lists it as account 3 with a balance of `-5`. The second is a refusal with nothing in it, a reply slip with only the printed code in its corner. The third is a refusal in a different layout again, written by Spring Boot rather than by Ledger.

```diagram
{
  "figure": "6.2",
  "type": "boxes",
  "width": 500,
  "caption": "Before this lesson, three bad requests get three unrelated answers, and the worst of them is a success.",
  "look": "Look at the top row: the one request that should certainly have been refused is the only one that got a 2xx. The other two end in two different shapes of refusal, one of them empty.",
  "legend": [
    { "role": "frontend", "label": "request" },
    { "role": "backend", "label": "accepted" },
    { "role": "failure", "label": "refused" }
  ],
  "nodes": [
    { "id": "r1", "label": "POST blank, -5", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 160, "h": 40 },
    { "id": "r2", "label": "GET /42", "role": "frontend", "mono": true, "x": 0, "y": 70, "w": 160, "h": 40 },
    { "id": "r3", "label": "POST broken JSON", "role": "frontend", "mono": true, "x": 0, "y": 140, "w": 160, "h": 40 },
    { "id": "a1", "label": "201 Created", "sub": "account opened", "role": "backend", "accent": true, "x": 330, "y": 0, "w": 170, "h": 40 },
    { "id": "a2", "label": "404", "sub": "empty body", "role": "failure", "x": 330, "y": 70, "w": 170, "h": 40 },
    { "id": "a3", "label": "400", "sub": "Spring Boot's own JSON", "role": "failure", "x": 330, "y": 140, "w": 170, "h": 40 }
  ],
  "edges": [
    { "from": "r1", "to": "a1", "label": "believed" },
    { "from": "r2", "to": "a2", "label": "branch in controller" },
    { "from": "r3", "to": "a3", "label": "fallback" }
  ]
}
```

Why does the shape of a refusal matter, as long as it is a refusal? Because something has to read it. From lesson 17 on, Ledger's Angular pages send these requests, and when Alice mistypes an amount the page must show her which field is wrong. If every kind of "no" arrives in its own private layout, the page needs special code for each, and the next new kind of refusal breaks it.

Look again at the first two requests, because they are wrong in different ways.

The first slip is **badly filled in**. You can tell that it is wrong from the slip alone: an owner's name cannot be blank, and an account cannot open with less than nothing. No knowledge of the bank's accounts is needed.

The second slip is filled in perfectly. Its trouble is that it refers to account 42, and only someone who can look in the ledger book knows that account 42 does not exist. In lesson 00's branch, that is the officer behind the clerk, the service layer.

| What is wrong | Who can tell | Where on Figure 6.1 |
|---|---|---|
| a blank owner, a negative balance | anyone reading the slip | at the window, before the service |
| account 42 does not exist | someone who can look in the book | the service |
| the JSON is cut off | anyone who tries to read it | at the window, before the controller's code |

The rest of the lesson takes the rows in that order: first the window learns to refuse a badly filled slip, then the service learns to say "no such account", and finally both refusals, and Spring's own, are written on one standard slip.

## Refusing an incomplete slip at the window

The obvious fix for the first row is a few `if` statements at the top of the controller's `open` method: if the name is blank, return 400; if the balance is negative, return 400. That works for one method. It does not survive the next ten. Every method that takes a slip repeats its own checks, each writes its own refusal, and the rules for what a valid slip looks like end up scattered across the code that is supposed to only translate HTTP into method calls.

Think of the bank's printed slip forms. The form for opening an account has the rules printed on it: "owner's name: required", "opening balance: required, at least 0.00". The clerk does not need a private list of rules for each form; the clerk checks the slip against what the form itself says and refuses an incomplete one at the window, before the officer ever sees it. The rules live with the form, in one place. (From lesson 23 on, these forms are printed from one master template, the contract; for now each form is a record you write by hand.)

Java has a standard for exactly this, called **Bean Validation** (its current official name is Jakarta Validation; you will see both). You write the rules as annotations on the fields of the class that holds the request, and a validator library reads those annotations and checks an object against them. If you have used FastAPI, this is what Pydantic does for you when you declare a field with constraints: the model states the rules once, and the framework checks every incoming body against it.

In Ledger the "form" is the record that lesson 04 created for the body of `POST /api/accounts`. Here it is with its rules added:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java
package dev.ledger.account;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

/**
 * The JSON body a client sends to open an account. The constraints are checked by Bean Validation
 * when the controller parameter is annotated {@code @Valid} — like a Pydantic model, declared once.
 */
public record OpenAccountRequest(
    @NotBlank(message = "ownerName must not be blank") String ownerName,
    @NotNull(message = "openingBalance is required") @DecimalMin(value = "0.00", message = "openingBalance must be at least 0.00") BigDecimal openingBalance) {}
```

Three annotations carry the rules. Each one states a single rule about the field it sits on:

| Annotation | The rule | What it refuses |
|---|---|---|
| `@NotBlank` | a text must contain at least one character that is not a space | missing, `""`, `"   "` |
| `@NotNull` | the value must be present | a missing or `null` balance |
| `@DecimalMin` | a number must be at least the given value | `-5`, `-0.01` |

The `message` part of each annotation is the sentence the refusal will carry for that field; you choose it. The bound of `@DecimalMin` is written as the text `"0.00"` rather than as a number so that it is exact, which matters for money (lesson 50 says why). Those three are enough for Ledger today; the standard has a dozen more of the same kind, such as a maximum, a pattern, a size, and you look them up when you need one.

Lesson 01 told you what an annotation is: a label that does nothing by itself and waits for some other code to read it. That is still true here, and it is the trap of this section. The three labels on the record check nothing until something asks for the record to be checked. The something is one more annotation, **`@Valid`**, placed on the controller's parameter:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java (the open method)
  @PostMapping
  public ResponseEntity<AccountResponse> open(@Valid @RequestBody OpenAccountRequest request) {
```

`@Valid` is the clerk's stamp "check this slip against its form". And the library that does the checking has to be present, like any library: Spring Boot has a starter for it, `spring-boot-starter-validation`, which brings the standard's annotations and Hibernate Validator, the library that implements them. (Hibernate is the name of a family of projects; lesson 09 meets its best-known member, the database library. The two are separate jars, and this one has nothing to do with databases.) It is one more dependency in `ledger-app/pom.xml`, without a version for the reason lesson 02 gave (the parent's list supplies it).

### What happens, step by step, when the blank-owner slip arrives

Lesson 04 followed a good `POST /api/accounts` from the network to the controller. Before Spring can call `open(...)`, it has to prepare the method's argument: it reads the JSON body and turns it into an `OpenAccountRequest`, using Jackson. `@Valid` adds one more step to that preparation.

| Step | Who | What happens to `{"ownerName":"   ","openingBalance":-5}` |
|---|---|---|
| 1 | Spring | matches `POST /api/accounts` to `AccountController.open` (lesson 04) |
| 2 | Jackson | builds `OpenAccountRequest("   ", -5)`: valid JSON, so this succeeds |
| 3 | the validator | because of `@Valid`, checks every rule on the record: two fail |
| 4 | Spring | stops preparing the call and throws an exception that lists both failures |
| 5 | `open(...)` | **never runs** |

The exception in step 4 has a long, descriptive name, `MethodArgumentNotValidException`: "an argument of the method was not valid". You will meet it again in the handler at the end of the lesson; for now, what matters is where it is thrown. It is thrown while Spring is still preparing the call, so not one line of the controller runs, and the service below it never hears of the request. That is what "refused at the window" means in this code.

```diagram
{
  "figure": "6.3",
  "type": "compare",
  "width": 500,
  "caption": "Validation runs while Spring prepares the call to `open()`, so a badly filled slip is refused before a single line of the controller runs.",
  "look": "Look at the bottom box on the right. `open(request)` is in the same place as on the left, but no arrow reaches it: the refusal happens one layer earlier.",
  "legend": [
    { "role": "frontend", "label": "the request" },
    { "role": "backend", "label": "Spring and Ledger" },
    { "role": "failure", "label": "refused" }
  ],
  "left": { "title": "Carol, 25.00", "spec": { "type": "stack", "layers": [
    { "label": "JSON body", "sub": "ownerName: Carol", "role": "frontend" },
    { "label": "Jackson", "sub": "builds the record", "role": "backend" },
    { "label": "@Valid", "sub": "every rule passes", "role": "backend", "mono": true },
    { "label": "open(request)", "sub": "runs: 201 Created", "role": "backend", "mono": true }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ] } },
  "right": { "title": "blank owner, -5", "spec": { "type": "stack", "layers": [
    { "label": "JSON body", "sub": "ownerName: \"   \"", "role": "frontend" },
    { "label": "Jackson", "sub": "builds the record", "role": "backend" },
    { "label": "@Valid", "sub": "throws: 2 failures", "role": "failure", "mono": true, "accent": true },
    { "label": "open(request)", "sub": "never called", "role": "backend", "mono": true }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 } ] } }
}
```

Here the bank picture stops fitting exactly. In the branch, the clerk reads the slip and refuses it. In the code, the check runs in Spring just before the clerk's method is called, so the clerk's own code never sees the bad slip at all. The effect is the same, and it is the better arrangement: the clerk's code can assume every slip it receives is complete.

Notice also what kind of rule belongs on the record. "The name is not blank" can be checked from the slip alone, so it goes on the form. "Alice has enough money for this transfer" cannot: it needs the ledger book, so it belongs to the officer, the service, and lesson 12 puts it there. A rule on the record is a courtesy check of the slip's shape; the bank's rules stay in the service.

:::worked Two rules broken at once
The body is `{"ownerName":"   ","openingBalance":-5}`. How many rules fail, and what does the refusal list?

**Solution.** The validator checks every rule on the record; it does not stop at the first failure.

| Field | Value | Rule | Result |
|---|---|---|---|
| `ownerName` | `"   "` | `@NotBlank` | fails: only spaces |
| `openingBalance` | `-5` | `@NotNull` | passes: a value is present |
| `openingBalance` | `-5` | `@DecimalMin("0.00")` | fails: below the minimum |

Two failures, collected into one exception, and the refusal lists both. On our machine, once this lesson's task was done, the list read `"errors":[{"field":"openingBalance","message":"openingBalance must be at least 0.00"},{"field":"ownerName","message":"ownerName must not be blank"}]`. Run it twice and the two entries may swap places: the validator does not promise an order, so nothing that reads the list should depend on one.
:::

:::trap A rule on the record is not a check
Two annotations look as if they protect you and do not. First, the rules on the record do nothing without `@Valid` on the parameter: remove it and the blank-owner slip sails into `open()` and gets its 201, exactly as in Figure 6.2. Second, `@DecimalMin` on its own accepts a missing balance; its documentation says that "null elements are considered valid", because "is it present?" is `@NotNull`'s job. That is why `openingBalance` carries both. An assistant that writes validation for you often forgets one of these two; they are the first things to check in what it gives back.
:::

:::yourturn Predict the list of failures
With this lesson's task done, predict for each body which fields the refusal lists, or say that the account is opened. 
- (a) `{"ownerName":"Carol","openingBalance":0.00}`
- (b) `{"ownerName":"Carol"}`
- (c) `{"openingBalance":10}`
- (d) `{"ownerName":"","openingBalance":null}`
---
(a) Opened, `201`. `@DecimalMin` includes its bound, so `0.00` is allowed. (b) `openingBalance` only, from `@NotNull`, with the message "openingBalance is required"; `@DecimalMin` lets the missing value through, as the trap says. (c) `ownerName` only: a field missing from the JSON becomes `null` in the record, and `@NotBlank` refuses `null` as well as spaces. (d) Both: `ownerName` because the empty text has no non-space character, `openingBalance` because of `@NotNull`. All four were checked against the running server; (d) came back as `[{"field":"openingBalance","message":"openingBalance is required"},{"field":"ownerName","message":"ownerName must not be blank"}]`.
:::

## Saying "no such account" by throwing

Now the second row of the table: the slip is fine, and the account does not exist. Lesson 04's controller handles that itself, by asking the service's `findAccount(id)` and branching on the answer.

That answer is the `Optional<Account>` of lesson 04, the box that holds an account or nothing. Here is the branch:

```java (lesson 04's version, before this lesson)
  @GetMapping("/{id}")
  public ResponseEntity<AccountResponse> get(@PathVariable Long id) {
    return accountService.findAccount(id)
        .map(account -> ResponseEntity.ok(AccountResponse.from(account)))
        .orElseGet(() -> ResponseEntity.notFound().build());
  }
```

That is the empty 404 of Figure 6.2. It has two problems. Every controller method that touches an account will repeat the same branch, and later, when a deposit or a transfer refers to a missing account, the "not found" will be discovered deep inside the service, three calls away from any controller that could build a response. The second problem is the decisive one: the code that discovers the problem is not the code that can answer the customer.

Java already has a way for code that discovers a problem to report it upward without every caller in between handling it: it **throws an exception**. In the branch picture, the officer who finds no page for account 42 does not walk to the window and write a reply. They hand back a note saying "no account 42", and nobody on the way back rewrites it. Something at the front will turn that note into a proper reply slip; the next two sections build that something.

The note is a small class of Ledger's own:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountNotFoundException.java
package dev.ledger.account;

/** Thrown when an account id does not exist. Unchecked on purpose: callers cannot recover, the API layer maps it to 404. */
public class AccountNotFoundException extends RuntimeException {

  private final Long accountId;

  public AccountNotFoundException(Long accountId) {
    super("No account with id " + accountId);   // the message: it becomes the refusal's sentence
    this.accountId = accountId;
  }

  public Long getAccountId() {
    return accountId;
  }
}
```

It extends `RuntimeException`, and that choice matters.

An exception that extends RuntimeException is **unchecked**: no method it passes through has to mention it. Any other exception must be declared, with the word throws, on every method it travels through. Python has only the unchecked kind, so this is the behaviour you already expect: the service can throw it, and the controller in between does not have to say a word about it.

The service gains one method that uses it. Its name says what it promises, `getAccount`: it returns an account, or it throws.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountService.java (the new method)
  /** Like {@link #findAccount} but fails loudly: use it when "not there" is an error, not a branch. */
  public Account getAccount(Long id) {
    return repository.findById(id).orElseThrow(() -> new AccountNotFoundException(id));
  }
```

`orElseThrow` is `Optional`'s "give me the account, or throw this if there is none". And the controller's method shrinks to one line with no branch at all:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java (the get method)
  @GetMapping("/{id}")
  public AccountResponse get(@PathVariable Long id) {
    // AccountNotFoundException escapes here and is translated by ApiExceptionHandler.
    return AccountResponse.from(accountService.getAccount(id));
  }
```

Read that method as a reviewer would. It handles the good case only. The bad case is not forgotten; it leaves the method as an exception, deliberately, and the comment says who catches it. `findAccount` stays in the service, for the places where "maybe nothing" is a normal answer rather than an error.

If you stopped here, account 42 would get a worse answer than before. An exception that nothing handles reaches Spring as "something broke", and Spring answers with status `500`, the server's own failure, which is wrong: the server did not break, the client asked for something that is not there. Before writing the code that turns the note into a proper 404, the lesson needs to say what a proper refusal looks like.

## One standard rejection slip

Lesson 01 parked a question: what are the fields of the JSON body that Spring sent with its 404? You have now seen that body twice, once for `/` in lesson 01 and once for the broken JSON above:

```terminal
{"timestamp":"2026-12-22T05:57:16.492Z","status":400,"error":"Bad Request","path":"/api/accounts"}
```

It is Spring Boot's fallback error answer, written when nothing in your application has written one. It has four fields:

| Field | Meaning |
|---|---|
| `timestamp` | when the error happened, in UTC |
| `status` | the status code again, as a number |
| `error` | the standard English name of that status code |
| `path` | the path the request asked for |

It says that something went wrong, when, and where. It cannot say what kind of problem this is beyond the status code, and it has no room for "these two fields were wrong, and here is why for each". And Ledger's own 404 used no body at all. So today a client has two layouts plus an empty one to deal with.

HTTP has a standard answer to this, a published layout for error bodies called **problem details**. It is written down in RFC 9457, one of the numbered documents in which internet standards are published (older tutorials cite its predecessor, RFC 7807). An error body in this layout is a JSON object with a few standard fields, sent with the content type `application/problem+json` so that a client can see from the header alone that it is reading a refusal in the standard layout. This is the bank's one standard rejection slip: the same printed layout for every kind of refusal, so a client that can read one can read them all.

| Field | What it says | In Ledger's 404 for account 42 |
|---|---|---|
| `type` | a web address (a URI) naming the kind of problem, the same for every occurrence of that kind | `https://ledger.dev/problems/account-not-found` |
| `title` | a short human summary of that kind | `Account not found` |
| `status` | the status code | `404` |
| `detail` | a sentence about this occurrence | `No account with id 42` |
| `instance` | which request this was (Spring puts the path here) | `/api/accounts/42` |

Two of those fields carry the idea. `type` is for programs: the Angular page can check "is this an account-not-found?" without parsing English. `detail` is for people: it is what the page can show. A refusal may also carry extra fields of its own, called extension members; Ledger adds `accountId` to this one and an `errors` list to the validation refusal. The standard allows any extra field, which is what makes one layout enough for every kind of refusal.

```diagram
{
  "figure": "6.4",
  "type": "tree",
  "direction": "right",
  "width": 500,
  "caption": "A problem document has five standard fields and room for extra ones, so a client reads every Ledger refusal with the same code.",
  "look": "Look at `accountId`, in crimson: it is not part of the standard, yet it sits beside the standard fields. Extra fields are allowed by design, and they are how each kind of refusal adds what is specific to it.",
  "legend": [
    { "role": "failure", "label": "the rejection slip" },
    { "role": "neutral", "label": "a field" }
  ],
  "root": { "label": "404 problem", "sub": "application/problem+json", "role": "failure", "children": [
    { "label": "type", "sub": "…/account-not-found", "mono": true },
    { "label": "title", "sub": "Account not found", "mono": true },
    { "label": "status", "sub": "404", "mono": true },
    { "label": "detail", "sub": "No account with id 42", "mono": true },
    { "label": "instance", "sub": "/api/accounts/42", "mono": true },
    { "label": "accountId", "sub": "42 (extra field)", "mono": true, "accent": true }
  ] }
}
```

Every field is optional in the standard. When `type` is missing, the standard says to read it as `about:blank`, meaning "nothing more specific than the status code". You will see Spring's own refusals without a `type`; they are still valid rejection slips.

In Spring, a problem document is an object of the class **`ProblemDetail`**. Code that wants to refuse with a problem document builds a `ProblemDetail`, sets its fields, and returns it; Spring writes it as JSON with the right content type. The remaining question is where that code lives.

## One desk writes every rejection slip

You now have two kinds of refusal, both arriving as exceptions: `MethodArgumentNotValidException` from the validator, and `AccountNotFoundException` from the service. Each needs to become a `ProblemDetail`. The tempting place is a try/catch block in every controller method, and it repeats the mistake of the if statements.

Go back to the branch. Whoever says no, the officer or the clerk, the note goes to one desk at the front whose only job is to write rejection slips. That desk knows which kind of note becomes which slip. Nobody else writes slips, so every slip looks the same, and a new kind of refusal means teaching the desk one new kind of note.

Spring has this desk. It is called a **controller advice**: a class marked `@RestControllerAdvice`, whose methods each say "when an exception of this type escapes any controller, I write the response".

Each such method is marked `@ExceptionHandler`, with the exception type it handles in brackets. Spring keeps the advice as one of its objects (a bean, lesson 03), and when an exception leaves a controller, Spring looks for an advice method for that exception's type and calls it.

Here is Ledger's, complete. You will paste it in the task rather than type it; read it here in three parts.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java
package dev.ledger.web;

import dev.ledger.account.AccountNotFoundException;
import java.net.URI;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * One place where exceptions become HTTP responses.
 *
 * <p>Extending {@link ResponseEntityExceptionHandler} gives us Spring MVC's own exceptions (bad
 * JSON, unsupported media type, validation failures…) as {@link ProblemDetail} bodies for free; the
 * {@code @ExceptionHandler} methods add our domain exceptions to the same scheme.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

  private static final URI VALIDATION_FAILED = URI.create("https://ledger.dev/problems/validation-failed");
  private static final URI ACCOUNT_NOT_FOUND = URI.create("https://ledger.dev/problems/account-not-found");

  @ExceptionHandler(AccountNotFoundException.class)
  ProblemDetail handleAccountNotFound(AccountNotFoundException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    problem.setTitle("Account not found");
    problem.setType(ACCOUNT_NOT_FOUND);
    problem.setProperty("accountId", ex.getAccountId());
    return problem;
  }

  @Override
  protected ResponseEntity<Object> handleMethodArgumentNotValid(
      MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    ProblemDetail problem = ex.getBody();
    problem.setTitle("Validation failed");
    problem.setType(VALIDATION_FAILED);
    problem.setDetail("One or more fields are invalid.");
    List<Map<String, String>> errors = ex.getBindingResult().getFieldErrors().stream()
        .map(fe -> Map.of("field", fe.getField(), "message", Objects.requireNonNullElse(fe.getDefaultMessage(), "invalid")))
        .toList();
    problem.setProperty("errors", errors);
    return handleExceptionInternal(ex, problem, headers, status, request);
  }
}
```

The class line comes first. `@RestControllerAdvice` makes this class the desk. It also `extends ResponseEntityExceptionHandler`, a ready-made desk that Spring provides: it already knows every exception that Spring itself throws (broken JSON, a method the path does not support, a body in a format the server does not read, a failed validation) and turns each into a `ProblemDetail`. By extending it, Ledger gets rejection slips for all of Spring's own refusals without writing them. The two constants below the class line are the `type` URIs of Ledger's two kinds of refusal.

The first method is Ledger's own refusal. `@ExceptionHandler(AccountNotFoundException.class)` says "this method writes the slip for that note". The body reads like filling in Figure 6.4 from top to bottom: start a slip with status 404 and the exception's message as `detail`, set the `title`, set the `type`, and add `accountId` as an extra field with `setProperty`. It returns the slip; Spring writes it with `application/problem+json`. Nothing here is boilerplate: this is the method you will copy and adapt each time Ledger gains a new kind of refusal.

The second method adjusts one of Spring's slips. The ready-made desk already writes a slip for `MethodArgumentNotValidException`, but a plain one: status 400 and a generic sentence, with no list of fields. Ledger wants the list, so it overrides the inherited method for that one exception. The exception arrives already carrying a basic 400 slip (`ex.getBody()`); the method sets a title, a type and a detail on it, builds the `errors` list from the exception's record of which fields failed and why, and attaches it as an extra field. The method's long signature and its last line, which hands the finished slip back to the base class to be sent, are the shape the base class requires; treat them as boilerplate, and look them up if you ever override a different one.

```diagram
{
  "figure": "6.5",
  "type": "sequence",
  "width": 520,
  "caption": "The service throws, nothing on the way back catches, and the advice turns the exception into a 404 rejection slip.",
  "look": "Look at the controller's lifeline: no refusal starts there and none is caught there. The exception passes through it (step 3), and Spring hands it to the advice (step 4). The step numbers are the rows of the worked example below.",
  "legend": [
    { "role": "frontend", "label": "client" },
    { "role": "backend", "label": "Spring and Ledger" },
    { "role": "failure", "label": "the rejection desk" },
    { "line": "dashed", "label": "exception or return" }
  ],
  "actors": [
    { "id": "client", "label": "Client", "sub": "curl", "role": "frontend" },
    { "id": "ds", "label": "Spring", "sub": "web layer", "role": "backend" },
    { "id": "ctl", "label": "Controller", "sub": "get(42)", "role": "backend" },
    { "id": "svc", "label": "Service", "sub": "no account", "role": "backend" },
    { "id": "adv", "label": "Advice", "sub": "the desk", "role": "failure", "accent": true }
  ],
  "messages": [
    { "from": "client", "to": "ds", "label": "GET …/42", "mono": true },
    { "from": "ds", "to": "ctl", "label": "get(42)", "mono": true, "step": 1 },
    { "from": "ctl", "to": "svc", "label": "getAccount(42)", "mono": true },
    { "from": "svc", "to": "ctl", "label": "throws", "style": "dashed", "step": 2 },
    { "from": "ctl", "to": "ds", "label": "passes through", "style": "dashed", "step": 3 },
    { "from": "ds", "to": "adv", "label": "handleAccountNotFound", "mono": true, "step": 4 },
    { "from": "adv", "to": "ds", "label": "ProblemDetail", "mono": true, "style": "dashed", "step": 5 },
    { "from": "ds", "to": "client", "label": "404 problem+json", "style": "dashed", "step": 6 }
  ],
  "activations": [ { "actor": "ds", "from": 0, "to": 7 } ],
  "notes": [ { "over": "ctl", "after": 3, "text": "no try/catch" } ]
}
```

:::worked GET /api/accounts/42, step by step
Follow the request of Figure 6.5 and say what each step contributes to the final answer.

**Solution.**

| Step | Who | Contributes |
|---|---|---|
| 1 | Spring | routes `GET /api/accounts/42` to `AccountController.get(42)` |
| 2 | `AccountService.getAccount(42)` | finds no account and throws, with the message `No account with id 42` |
| 3 | `AccountController.get` | nothing: the exception passes straight through |
| 4 | Spring | finds the advice method for `AccountNotFoundException` and calls it |
| 5 | `handleAccountNotFound` | `status` 404, `detail`, `title`, `type`, and the extra `accountId` |
| 6 | Spring and Jackson | `instance` from the request's path, the JSON, and `Content-Type: application/problem+json` |

What the running server returned:

```terminal
$ curl -i localhost:8080/api/accounts/42
HTTP/1.1 404
Content-Type: application/problem+json

{"detail":"No account with id 42","instance":"/api/accounts/42","status":404,"title":"Account not found","type":"https://ledger.dev/problems/account-not-found","accountId":42}
```

The fields arrive in a different order from Figure 6.4; JSON objects have no order, and nothing should depend on one.
:::

:::keyidea Code says no by throwing; one desk writes every rejection slip
The validator and the service refuse by throwing, and neither formats a response. Exactly one class, the controller advice, turns each kind of exception into a problem document. A new kind of refusal means one new exception class and one new handler method in the advice; no controller changes.
:::

Both kinds of refusal now leave through the same desk, by different doors: Spring's validation failure through the method Ledger overrode, Ledger's own exception through the method Ledger added.

```diagram
{
  "figure": "6.6",
  "type": "compare",
  "width": 500,
  "caption": "A refusal from the validator and a refusal from the service enter the desk by different doors and leave on the same slip.",
  "look": "Look at the fourth box on each side: an overridden method on the left, an added method on the right. Everything above them differs; what comes out below is the same layout.",
  "legend": [
    { "role": "frontend", "label": "the request" },
    { "role": "backend", "label": "normal code" },
    { "role": "failure", "label": "the refusal path" }
  ],
  "left": { "title": "blank owner", "spec": { "type": "stack", "layers": [
    { "label": "POST /api/accounts", "role": "frontend", "mono": true },
    { "label": "@Valid fails", "sub": "before open() runs", "role": "backend", "mono": true },
    { "label": "Spring throws", "sub": "MethodArgumentNotValid…", "role": "failure" },
    { "label": "overridden method", "sub": "handleMethodArgumentNotValid", "role": "failure", "accent": true },
    { "label": "400 problem", "sub": "with errors[]", "role": "failure" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 }, { "from": 3, "to": 4 } ] } },
  "right": { "title": "unknown account", "spec": { "type": "stack", "layers": [
    { "label": "GET /api/accounts/42", "role": "frontend", "mono": true },
    { "label": "getAccount(42)", "sub": "no such account", "role": "backend", "mono": true },
    { "label": "the service throws", "sub": "AccountNotFoundException", "role": "failure" },
    { "label": "added method", "sub": "handleAccountNotFound", "role": "failure" },
    { "label": "404 problem", "sub": "with accountId", "role": "failure" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 }, { "from": 3, "to": 4 } ] } }
}
```

And the third bad slip, the broken JSON, needs nothing of Ledger's: Jackson fails in step 2 of the earlier table, Spring throws its own exception for an unreadable body, and the ready-made desk Ledger extends writes the slip. After the task it comes back as `{"detail":"Failed to read request","instance":"/api/accounts","status":400,"title":"Bad Request"}` with `application/problem+json`. It has no `type`, which, as the standard says, means `about:blank`.

:::yourturn Which status, which slip?
With the task done and the server running, predict the status and the title for each request below, and say which part of the advice wrote the answer.

```bash
curl -i -X DELETE localhost:8080/api/accounts      # (a) a method this path does not offer
curl -i localhost:8080/api/accounts/abc            # (b) an id that is not a number
curl -i localhost:8080/                            # (c) lesson 01's very first request
```
---
All three come from the ready-made desk that Ledger's advice extends, because Spring throws each refusal itself and Ledger wrote nothing special for them. All three are problem documents without a type. What the server returned (headers cut to the ones that matter):

```terminal
(a) HTTP/1.1 405
    Allow: GET, POST
    {"detail":"Method 'DELETE' is not supported.","instance":"/api/accounts","status":405,"title":"Method Not Allowed"}
(b) HTTP/1.1 400
    {"detail":"Failed to convert 'id' with value: 'abc'","instance":"/api/accounts/abc","status":400,"title":"Bad Request"}
(c) HTTP/1.1 404
    {"detail":"No static resource .","instance":"/","status":404,"title":"Not Found"}
```

In (a) the extra header lists the methods this path does accept. In (b) the path promised a number, and Spring could not turn the text abc into one before calling the controller.

Answer (c) is the one to notice. Lesson 01's body with its timestamp and path is gone: even "nothing lives here" now goes out on the standard slip. (The detail's wording is Spring's: when no controller claims a path, Spring next looks for a file to serve there, finds none, and says so.)
:::

:::yourturn A second refusal of the bank's own
Lesson 12 adds transfers, and with them a new refusal: Alice tries to send more than she has. Without writing any code: (a) which files change, and which stay as they are? (b) The request is well formed and both accounts exist; the bank's rule says no. Is 400 the right status?
---
(a) One new exception class, thrown by the transfer service when the balance is too low, and one new `@ExceptionHandler` method in `ApiExceptionHandler` that writes its slip, with its own `type`. No controller changes, because controllers never write refusals. (b) No. 400 says the request itself is malformed, and this one is not: the server understood it perfectly and refuses it on its merits. HTTP has a status for exactly that, 422, and lesson 12 uses it. If you have used FastAPI, notice the difference in habits: FastAPI answers a validation failure with 422, while Spring answers 400; Ledger follows Spring and keeps 422 for "understood, and refused by the rules".
:::

:::tryit With your assistant: a new refusal, reviewed
**Predict first.** Ask your assistant: "In Ledger, make opening an account with an owner name longer than 100 characters return a proper error." Before reading the answer, write down the two places a good change touches, and the one place it should not touch.

**Where to look.** A good answer adds a rule to `OpenAccountRequest` (the standard has one for length, `@Size`, with a `message`) and relies on the `@Valid` that is already there; the refusal then arrives on the existing validation slip with no new handler. It should not add an `if` to `AccountController.open`, and it should not add a try/catch block anywhere. If it adds a handler method for this rule alone, ask why the existing validation handler does not cover it.
:::

## The switch that changes nothing today

One line of the task remains to explain. Ledger's `application.yaml` gets a setting under the `spring:` key it already has:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (the new lines)
  mvc:
    problemdetails:
      enabled: true   # framework errors (400, 404, 405, 415...) become RFC 9457 application/problem+json
```

Spring Boot's documentation says that problem-details support "can be enabled by setting `spring.mvc.problemdetails.enabled` to true". That sentence compresses what the setting does.

Lesson 05 showed you head office fitting a standard part only if you did not bring your own. This setting asks head office for one such part: Spring Boot's own ready-made rejection desk, the same kind of desk Ledger's advice extends, fitted only if the application does not already have one. Ledger does have one: `ApiExceptionHandler` is exactly that kind of desk. So Spring Boot's backs off, and with the advice present the setting changes nothing you can see.

Why keep it, then? Because it is the safety net under the advice.

:::worked Taking the desk away
Delete `ApiExceptionHandler.java`, keep the setting, restart, and send the blank-owner slip and `GET /api/accounts/42`. What comes back?

**Solution.** With Ledger's desk gone, Spring Boot fits its own. That desk knows Spring's exceptions, and nothing about Ledger's.

| Request | With Ledger's advice | Advice deleted, setting on |
|---|---|---|
| blank owner, `-5` | 400 problem, with `errors` | 400 problem, `"detail":"Invalid request content."`, no `errors` |
| `GET /api/accounts/42` | 404 problem, with `accountId` | 500, `{"timestamp":…,"error":"Internal Server Error",…}` |

Both rows were captured from a rebuilt server. Spring's own refusals still go out on the standard slip, thanks to the setting. Ledger's `AccountNotFoundException` has nobody to turn it into a 404, so it reaches Spring as an unexplained failure: a 500, in Spring Boot's fallback layout. If you try this, commit first, and put the file back afterwards with `git checkout -- ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java`.
:::

```diagram
{
  "figure": "6.7",
  "type": "boxes",
  "width": 500,
  "caption": "The setting asks for Spring Boot's ready-made rejection desk, and Spring Boot fits it only when the application has not brought its own.",
  "look": "Look at the dashed box: Spring Boot's desk is never created while `ApiExceptionHandler` exists. That is why the setting changes nothing today, and why it starts to matter the moment the advice is removed.",
  "legend": [
    { "role": "infra", "label": "a setting" },
    { "role": "backend", "label": "a desk that exists" },
    { "box": "dashed", "label": "never created" }
  ],
  "nodes": [
    { "id": "p", "label": "problemdetails.enabled", "sub": "true", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 210, "h": 44 },
    { "id": "c", "label": "already have a desk?", "sub": "checked at start-up", "x": 0, "y": 110, "w": 210, "h": 44 },
    { "id": "ours", "label": "ApiExceptionHandler", "sub": "Ledger's desk", "role": "backend", "mono": true, "x": 300, "y": 110, "w": 200, "h": 44 },
    { "id": "boot", "label": "Spring Boot's desk", "sub": "backs off", "dashed": true, "accent": true, "x": 0, "y": 220, "w": 210, "h": 44 }
  ],
  "edges": [
    { "from": "p", "to": "c", "label": "asks for one" },
    { "from": "ours", "to": "c", "label": "found" },
    { "from": "c", "to": "boot", "label": "yes: skip", "style": "dashed" }
  ]
}
```

## Your task

:::recipe Refuse bad slips and answer every refusal on one slip
Work in `practice/`, in the IDE's terminal. Every path below is relative to `apps/ledger-api`.

1. Press Start lesson in the Build tab. It adds a test file, `ApiErrorsTest.java`, and updates `AccountControllerTest.java` so that its 404 case expects the service to throw. Read them; never edit them.

2. Move into the server folder (skip if you are there) and run the tests:

   ```bash
   cd apps/ledger-api
   ./mvnw test
   ```

   This compiles and tests. Expect the build to fail while compiling the tests, with lines like these (paths cut):

   ```terminal
   [INFO] --- compiler:3.15.0:testCompile (default-testCompile) @ ledger-app ---
   [ERROR] …/ApiErrorsTest.java:[55,56] cannot find symbol
   [ERROR]   symbol:   class AccountNotFoundException
   [ERROR]   symbol:   method getAccount(long)
   [INFO] BUILD FAILURE
   ```

   The new tests mention two things that do not exist yet. (This is also why the server will not start at the moment: starting it compiles the tests too.)

3. Add the validation starter to `ledger-app/pom.xml`, inside `<dependencies>`, right after the web starter's closing `</dependency>`:

   ```xml apps/ledger-api/ledger-app/pom.xml (inside <dependencies>)
       <!-- Bean Validation (jakarta.validation) + Hibernate Validator, the implementation. -->
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-validation</artifactId>
       </dependency>
   ```

   This brings the rule annotations and the library that checks them.

4. Replace the record in `ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java` with the version listed in "Refusing an incomplete slip at the window" (the three imports and the three annotations). This writes the rules on the form.

5. In `AccountController.java`, in the same folder, put `@Valid` in front of `@RequestBody` in the open method, and add this line to the imports at the top of the file:

   ```java
   import jakarta.validation.Valid;
   ```

   This makes Spring check the slip before open runs.

6. Create `ledger-app/src/main/java/dev/ledger/account/AccountNotFoundException.java` with the listing in "Saying 'no such account' by throwing". This is the note the service hands back.

7. In `ledger-app/src/main/java/dev/ledger/account/AccountService.java`, add the `getAccount` method (with its comment) right after `findAccount`. This is the service's "an account, or an exception".

8. In `AccountController.java`, replace the `get` method with the one-line version from the same section. The controller now handles only the good case.

9. Create the folder `ledger-app/src/main/java/dev/ledger/web` and in it `ApiExceptionHandler.java`, pasting the full listing from "One desk writes every rejection slip". This is the desk.

10. In `ledger-app/src/main/resources/application.yaml`, add the three lines from "The switch that changes nothing today" inside the existing spring block, indented by two spaces, at the same depth as the application block already there. This asks for Spring Boot's fallback desk.

11. Run the tests again with the same command. Among the lines, expect:

   ```terminal
   [INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, … -- in dev.ledger.account.ApiErrorsTest
   [INFO] BUILD SUCCESS
   ```

12. Start the server with `./mvnw -pl ledger-app spring-boot:run`, and from a second terminal send the three bad slips from the Try-it at the start of the lesson. Expect a 400 validation slip listing both fields, a 404 slip with the account's id, and a 400 slip for the broken JSON, all three sent as problem documents. Stop the server with Ctrl+C.

13. Press Check my work. It runs the lesson's test file and reads your files for the starter, the rules, `@Valid`, the advice and the setting. (From a terminal: `npm run check -- 06` in the course folder.)
:::

## Takeaways

1. Rules about the shape of a slip are written once, as annotations on the request record, and `@Valid` on the controller's parameter makes Spring check them while it prepares the call, so a badly filled slip is refused before the controller's code runs; the bank's own rules stay in the service.
2. Code that discovers a problem says no by throwing an exception, and nothing on the way back catches it; one controller advice, Ledger's `ApiExceptionHandler`, turns each kind of exception into a response.
3. Every refusal goes out on one standard rejection slip, a problem document (`type`, `title`, `status`, `detail`, `instance`, plus extra fields) sent as `application/problem+json`, so a client reads every error with the same code.

## Suggested reading

- [Spring Framework — Error responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html): `ProblemDetail`, extra fields, and extending `ResponseEntityExceptionHandler`; read the first three sections.
- [Spring Framework — @RequestBody](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html): the short paragraph on validating a request body and the 400 it produces.
- [Spring Boot — Servlet web applications](https://docs.spring.io/spring-boot/reference/web/servlet.html): error handling, Spring Boot's fallback body, and the `spring.mvc.problemdetails.enabled` setting.
- [Spring Boot — Validation](https://docs.spring.io/spring-boot/reference/io/validation.html): what the validation starter sets up.
- [Jakarta Validation 3.1](https://jakarta.ee/specifications/bean-validation/3.1/): the standard and the list of built-in rules; the place to look up `@Size`, `@Pattern` and the others when you need them.
- [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457): sections 3.1 and 3.2, the standard fields and extra fields, in two pages.
