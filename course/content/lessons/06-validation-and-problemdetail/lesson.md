---
id: "06"
slug: "06-validation-and-problemdetail"
title: "Validation and error handling with ProblemDetail"
phase: 1
minutes: 75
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
figures: 6
---

:::questions
1. **Three requests, three shapes.** Against the lesson-05 code, a blank owner with a balance of `-5` gets `201 Created`, `GET /api/accounts/42` gets a 404 with an empty body, and truncated JSON gets a 400 with `{"timestamp":…,"error":"Bad Request"}`. Which of the three is the worst, and why is one class enough to fix all of them?
2. **The method that never ran.** After this lesson the blank-owner request returns 400 and lists two errors. Put a breakpoint on the first line of `AccountController.open()`. Does it stop?
3. **The switch with no effect.** Ledger sets `spring.mvc.problemdetails.enabled: true`. Delete the line and every response stays the same. Why keep it?

*The first answer is a letter template. The second happens before your method is called. The third is lesson 05's doorman again.*
:::

Lesson 05 made Ledger configurable: `GET /api/bank` answers from the `Environment`, and the demo seeder exists only when a condition allows it. But Ledger still believes every request. It opens an account for an owner called three spaces with a negative balance, and when it does refuse something, each refusal looks different: an empty 404 here, Boot's own error JSON there. A client (lesson 17's Angular app) cannot program against that. After this lesson every "no" has the same shape on the wire, malformed input is rejected before Ledger's code runs, and a missing account is a 404 that says which account.

## Every Refusal Looks Different

Here is the lesson-05 app answering three bad requests, as captured:

```text
POST /api/accounts {"ownerName":"   ","openingBalance":-5}
201  {"id":3,"ownerName":"   ","balance":-5,…}

GET /api/accounts/42
404  Content-Length: 0

POST /api/accounts {"ownerName":
400  {"timestamp":"…","status":400,"error":"Bad Request","path":"/api/accounts"}
```

The first is the worst: it is not a refusal at all, and the bank now holds an account it should never have opened. The other two are refusals in two private formats, one of them empty. A client has to special-case each.

```diagram
{
  "figure": "6.1",
  "caption": "Before this lesson, three bad requests get three unrelated answers, and the worst one is a success.",
  "look": "Look at the top row: the only request that should certainly have been refused is the only one that got a 2xx. The other two arrows end in two different error shapes.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "frontend", "label": "request" },
    { "role": "backend", "label": "accepted" },
    { "role": "failure", "label": "refused" }
  ],
  "nodes": [
    { "id": "r1", "label": "POST blank, -5", "x": 0, "y": 0, "w": 150, "h": 38, "role": "frontend", "mono": true },
    { "id": "r2", "label": "GET /42", "x": 0, "y": 64, "w": 150, "h": 38, "role": "frontend", "mono": true },
    { "id": "r3", "label": "POST broken JSON", "x": 0, "y": 128, "w": 150, "h": 38, "role": "frontend", "mono": true },
    { "id": "a1", "label": "201 Created", "sub": "account opened", "x": 300, "y": 0, "w": 160, "h": 38, "role": "backend", "accent": true },
    { "id": "a2", "label": "404", "sub": "empty body", "x": 300, "y": 64, "w": 160, "h": 38, "role": "failure" },
    { "id": "a3", "label": "400", "sub": "Boot's error JSON", "x": 300, "y": 128, "w": 160, "h": 38, "role": "failure" }
  ],
  "edges": [
    { "from": "r1", "to": "a1", "label": "believed" },
    { "from": "r2", "to": "a2", "label": "branch" },
    { "from": "r3", "to": "a3", "label": "fallback" }
  ]
}
```

Two different gaps hide here. The first request is *malformed input*: it breaks rules you could check from the JSON alone. The second is a *domain failure*: the input is fine, but the account does not exist, and only the service can find that out. The next two sections close the first gap; the rest of the lesson closes the second and gives both the same shape.

## Rules on the Record, Checked Before the Method

The rules for opening an account are properties of the request, so they belong on the request. **Jakarta Validation** (formerly Bean Validation, version 3.1 here) is a specification of constraint annotations in `jakarta.validation`; **Hibernate Validator** is the implementation that checks them; `spring-boot-starter-validation` brings both. If you know FastAPI, this is the Pydantic model on your endpoint, declared once.

```java
public record OpenAccountRequest(
    @NotBlank(message = "ownerName must not be blank") String ownerName,              // ← "   " fails too
    @NotNull(message = "openingBalance is required") @DecimalMin(value = "0.00", message = "openingBalance must be at least 0.00") BigDecimal openingBalance) {}
```

From the javadoc: `@NotBlank` "must not be null and must contain at least one non-whitespace character"; `@NotNull` "must not be null"; `@DecimalMin("0.00")` requires a value "higher or equal to the specified minimum" (inclusive by default). Annotations on a record do nothing by themselves, though. Something has to ask for them to be checked, and that is **`@Valid`** (`jakarta.validation.Valid`) on the controller parameter:

```java
@PostMapping
public ResponseEntity<AccountResponse> open(@Valid @RequestBody OpenAccountRequest request) {
```

Now follow the blank owner through Spring MVC. Before it can call `open(...)`, the `DispatcherServlet` (lesson 04) must *resolve the method's arguments*. For a `@RequestBody` parameter that means: Jackson 3 turns the JSON into an `OpenAccountRequest`; then, because of `@Valid`, the validator checks every constraint on it. A failure throws **`MethodArgumentNotValidException`** right there, while the arguments are still being prepared. The method is never called.

:::docs https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html
"You can use `@RequestBody` in combination with `jakarta.validation.Valid` or Spring's `@Validated` annotation, both of which cause Standard Bean Validation to be applied. By default, validation errors cause a `MethodArgumentNotValidException`, which is turned into a 400 (BAD_REQUEST) response."
:::

```diagram
{
  "figure": "6.2",
  "caption": "Validation runs while Spring prepares `open()`'s argument, so an invalid body is refused before a single line of the controller executes.",
  "look": "Look at the bottom layer on the right: `open()` is in the same place as on the left, but no arrow reaches it. The exception is thrown one layer earlier.",
  "type": "compare",
  "width": 468,
  "legend": [
    { "role": "frontend", "label": "request" },
    { "role": "backend", "label": "Spring MVC + Ledger" },
    { "role": "failure", "label": "error path" }
  ],
  "left": { "title": "Carol, 25.00", "spec": { "type": "stack", "layers": [
    { "label": "JSON body", "sub": "ownerName: Carol", "role": "frontend" },
    { "label": "Jackson 3", "sub": "builds the record", "role": "backend" },
    { "label": "@Valid", "sub": "all constraints pass", "role": "backend", "mono": true },
    { "label": "open(request)", "sub": "runs: 201 Created", "role": "backend", "mono": true }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ] } },
  "right": { "title": "blank owner, -5", "spec": { "type": "stack", "layers": [
    { "label": "JSON body", "sub": "ownerName: \"   \"", "role": "frontend" },
    { "label": "Jackson 3", "sub": "builds the record", "role": "backend" },
    { "label": "@Valid", "sub": "throws: 2 field errors", "role": "failure", "mono": true, "accent": true },
    { "label": "open(request)", "sub": "never called", "role": "backend", "mono": true }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 } ] } }
}
```

:::worked Two rules broken at once
The body is `{"ownerName":"   ","openingBalance":-5}`. How many constraints fail, and what reaches the client?

**Solution.** The validator checks every constraint on the record; it does not stop at the first failure.

| component | value | constraint | result |
|---|---|---|---|
| `ownerName` | `"   "` | `@NotBlank` | fails: whitespace only |
| `openingBalance` | `-5` | `@NotNull` | passes |
| `openingBalance` | `-5` | `@DecimalMin("0.00")` | fails: below the minimum |

Both failures are collected into one exception. The response we captured listed both, `ownerName` first, then `openingBalance`: `"errors":[{"field":"ownerName",…},{"field":"openingBalance","message":"openingBalance must be at least 0.00"}]`. (The validator does not promise an order; that was the order in our run.)
:::

:::trap A constraint is not a check
Two annotations look like they protect you and do not. First, constraints on the record are inert until the parameter says `@Valid`; without it, the blank owner sails into `open()` exactly as in Figure 6.1. Second, `@DecimalMin` alone accepts a missing amount: its javadoc says "null elements are considered valid". That is why `openingBalance` carries `@NotNull` as well, and why `{"ownerName":"Carol"}` returns `openingBalance is required`.
:::

:::yourturn Predict the errors list
For each body, list the `field` values in the `errors` array, or say that the request succeeds. (a) `{"ownerName":"Carol","openingBalance":0.00}` (b) `{"ownerName":"Carol"}` (c) `{"openingBalance":10}` (d) `{"ownerName":"","openingBalance":null}`
---
(a) Succeeds: `@DecimalMin` is inclusive, so `0.00` is allowed; 201. (b) `openingBalance` only, from `@NotNull` (`@DecimalMin` treats `null` as valid). Checked: `"errors":[{"field":"openingBalance","message":"openingBalance is required"}]`. (c) `ownerName` only: a missing string is `null`, and `@NotBlank` rejects `null`. (d) Both `ownerName` (empty string) and `openingBalance` (`@NotNull`).
:::

## One Letter Template for Every No

Rejecting is half the job; the refusal also needs a shape. HTTP has a standard one: **RFC 9457, Problem Details for HTTP APIs**, which replaces RFC 7807 (the version older tutorials cite). A **problem document** is a JSON object served as `application/problem+json` with a fixed set of members, plus any extra members the API defines. Think of the bank's standard rejection letter: every letter has the same printed fields, and a client that can read one can read them all.

```diagram
{
  "figure": "6.3",
  "caption": "A problem document has five standard members and room for extensions, so a client can read every Ledger error with the same code.",
  "look": "Look at `accountId`: it is not part of the RFC, yet it sits at the top level next to the standard members. Extensions are allowed by design.",
  "type": "tree",
  "direction": "right",
  "width": 468,
  "legend": [
    { "role": "failure", "label": "problem document" },
    { "role": "neutral", "label": "RFC 9457 member" }
  ],
  "root": { "label": "404 problem", "sub": "application/problem+json", "role": "failure", "children": [
    { "label": "type", "sub": "…/account-not-found", "mono": true },
    { "label": "title", "sub": "Account not found", "mono": true },
    { "label": "status", "sub": "404", "mono": true },
    { "label": "detail", "sub": "No account with id 42", "mono": true },
    { "label": "instance", "sub": "/api/accounts/42", "mono": true },
    { "label": "accountId", "sub": "42 (extension)", "mono": true, "accent": true }
  ] }
}
```

`type` is a URI naming the kind of problem; `title` is a short summary of that kind; `status` repeats the HTTP status; `detail` explains this occurrence; `instance` identifies this occurrence (Spring fills in the request path). Spring represents the document as the class **`ProblemDetail`**.

:::docs https://www.rfc-editor.org/rfc/rfc9457
"When this member is not present, its value is assumed to be "about:blank"". That is why Spring's own problems, which set no `type`, are still valid documents.
:::

## The Service Throws, One Class Answers

Now the domain failure. The controller could look the account up and branch on an `Optional`, as it did in lesson 04, but then every controller method that touches an account repeats the branch and builds its own 404. Instead the service says "no" the way Java says no, by throwing, and nobody on the way catches:

```java
/** Thrown when an account id does not exist. Unchecked on purpose: callers cannot recover, the API layer maps it to 404. */
public class AccountNotFoundException extends RuntimeException {   // ← unchecked: no "throws" clauses anywhere

  private final Long accountId;

  public AccountNotFoundException(Long accountId) {
    super("No account with id " + accountId);                        // ← becomes the problem's "detail"
    this.accountId = accountId;
  }

  public Long getAccountId() {
    return accountId;
  }
}
```

`AccountService` gains `getAccount(Long id)`, which is `repository.findById(id).orElseThrow(() -> new AccountNotFoundException(id))`, and the controller's `get` shrinks to `return AccountResponse.from(accountService.getAccount(id));` with no `ResponseEntity`, no `Optional`, no branch.

The exception travels up and out of the controller to the `DispatcherServlet`, which looks for a handler for its type. Handlers live in a **`@RestControllerAdvice`**: a bean whose `@ExceptionHandler` methods apply to exceptions from every controller, with return values written as the response body. Ledger has one, in `dev.ledger.web`:

```java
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

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

  private static final URI VALIDATION_FAILED = URI.create("https://ledger.dev/problems/validation-failed");
  private static final URI ACCOUNT_NOT_FOUND = URI.create("https://ledger.dev/problems/account-not-found");

  @ExceptionHandler(AccountNotFoundException.class)                  // ← our domain exception → 404
  ProblemDetail handleAccountNotFound(AccountNotFoundException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    problem.setTitle("Account not found");
    problem.setType(ACCOUNT_NOT_FOUND);
    problem.setProperty("accountId", ex.getAccountId());               // ← extension member, top-level in JSON
    return problem;
  }

  @Override                                                            // ← framework exception → our 400 shape
  protected ResponseEntity<Object> handleMethodArgumentNotValid(
      MethodArgumentNotValidException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    ProblemDetail problem = ex.getBody();                              // ← the exception already carries a 400 ProblemDetail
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

The base class, **`ResponseEntityExceptionHandler`**, is Spring MVC's ready-made advice: one `protected` method per built-in MVC exception (unreadable JSON, unsupported media type, failed validation, …), each producing a `ProblemDetail`. Extending it gives Ledger all of those; overriding `handleMethodArgumentNotValid` customises one. `handleExceptionInternal` is the base class's funnel that wraps the body into a `ResponseEntity`.

```diagram
{
  "figure": "6.4",
  "caption": "The service throws, nothing in the request path catches, and the advice turns the exception into a 404 problem document.",
  "look": "Look at `AccountController`: no failure starts there and none is caught there. It has no try/catch; the exception passes through it (step 3), and the `DispatcherServlet` hands it to the advice, `ApiExceptionHandler` (step 4). The step numbers are the stages of the worked example below.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "client" },
    { "role": "backend", "label": "Spring MVC + Ledger" },
    { "role": "failure", "label": "error path" },
    { "line": "dashed", "label": "exception or return" }
  ],
  "actors": [
    { "id": "client", "label": "Client", "sub": "curl", "role": "frontend" },
    { "id": "ds", "label": "Dispatcher", "sub": "Servlet", "role": "backend" },
    { "id": "ctl", "label": "Controller", "sub": "get(42)", "role": "backend" },
    { "id": "svc", "label": "Service", "sub": "repo: empty", "role": "backend" },
    { "id": "adv", "label": "Advice", "sub": "error handler", "role": "failure", "accent": true }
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

:::keyidea Code says no by throwing; one class decides what no looks like
Controllers and services refuse by throwing, and never format errors. Exactly one class, the advice, maps each exception type to a problem document. A new kind of refusal means one new exception and one new handler method; no controller changes. Tellers point the customer to the complaints desk; only the desk writes letters.
:::

:::worked GET /api/accounts/42, stage by stage
Trace the request from Figure 6.4 and say what each stage contributes to the final JSON.

**Solution.**

| stage | who | contributes |
|---|---|---|
| 1 | `DispatcherServlet` | routes to `AccountController.get(42)` |
| 2 | `AccountService.getAccount(42)` | throws; message `No account with id 42` |
| 3 | `AccountController` | nothing: the exception passes through |
| 4 | `DispatcherServlet` | finds `@ExceptionHandler(AccountNotFoundException.class)` |
| 5 | `handleAccountNotFound` | `status` 404, `detail`, `title`, `type`, `accountId` |
| 6 | Spring MVC + Jackson 3 | `instance` from the path; `application/problem+json` |

What the running app returned: `404`, `Content-Type: application/problem+json`, `{"detail":"No account with id 42","instance":"/api/accounts/42","status":404,"title":"Account not found","type":"https://ledger.dev/problems/account-not-found","accountId":42}`.
:::

`setProperty` stores extras in a `properties` map, yet `accountId` appears at the top level. Spring registers a Jackson mixin that unwraps the map; the `ProblemDetail` javadoc warns that without Jackson the extras render "as a `"properties"` sub-map". In Boot 4 the JSON is written by Jackson 3 (`tools.jackson`) through Spring Framework 7's `JacksonJsonHttpMessageConverter`, which registers the same mixin, so the wire format matches Boot 3.

```diagram
{
  "figure": "6.5",
  "caption": "A framework exception and a domain exception enter the advice through different doors and leave with the same shape.",
  "look": "Look at the fourth layer on each side: one is an overridden base-class method, the other an @ExceptionHandler. Everything above them differs; everything below is the same kind of document.",
  "type": "compare",
  "width": 468,
  "legend": [
    { "role": "frontend", "label": "request" },
    { "role": "backend", "label": "normal code" },
    { "role": "failure", "label": "error path" }
  ],
  "left": { "title": "blank owner", "spec": { "type": "stack", "layers": [
    { "label": "POST /api/accounts", "role": "frontend", "mono": true },
    { "label": "@Valid fails", "sub": "before open() runs", "role": "backend" },
    { "label": "Spring MVC throws", "sub": "MethodArgumentNotValid…", "role": "failure" },
    { "label": "overridden method", "sub": "handleMethodArgumentNotValid", "role": "failure", "accent": true },
    { "label": "400 problem", "sub": "errors[]", "role": "failure" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 }, { "from": 3, "to": 4 } ] } },
  "right": { "title": "unknown id", "spec": { "type": "stack", "layers": [
    { "label": "GET /api/accounts/42", "role": "frontend", "mono": true },
    { "label": "getAccount(42)", "sub": "repository empty", "role": "backend", "mono": true },
    { "label": "AccountService throws", "sub": "AccountNotFoundException", "role": "failure" },
    { "label": "@ExceptionHandler", "sub": "handleAccountNotFound", "role": "failure" },
    { "label": "404 problem", "sub": "accountId", "role": "failure" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 }, { "from": 3, "to": 4 } ] } }
}
```

:::yourturn A second domain refusal
Lesson 12 will add `InsufficientFundsException` for a transfer that overdraws Alice. Without writing it yet: (a) which files change, and which do not? (b) Which status should the handler choose, given that the request is well-formed but the business rule says no?
---
(a) One new exception class (in `dev.ledger.account` or a transfer package) and one new `@ExceptionHandler` method in `ApiExceptionHandler`; the service throws it. No controller changes, because controllers never format errors. (b) 422 Unprocessable Content: 400 says the request itself is malformed, 404 that the resource is missing; 422 says the server understood a valid request and refuses it on its merits. Lesson 12 uses 422.
:::

## The Switch That Changes Nothing, Today

Ledger's `application.yaml` gains one setting:

```yaml
spring:
  mvc:
    problemdetails:
      enabled: true   # framework errors (400, 404, 405, 415...) become RFC 9457 application/problem+json
```

Boot's docs say this "can be enabled by setting `spring.mvc.problemdetails.enabled` to `true`", which compresses the story. The property registers Boot's own `ResponseEntityExceptionHandler`, guarded by `@ConditionalOnMissingBean`: the lesson-05 doorman. Ledger already has a bean of that type, so Boot's backs off. The `--debug` report says so: `ProblemDetailsErrorHandlingConfiguration#problemDetailsExceptionHandler: Did not match: @ConditionalOnMissingBean (types: …ResponseEntityExceptionHandler…) found beans of type '…ResponseEntityExceptionHandler' apiExceptionHandler`.

:::worked Taking the advice away
Delete `ApiExceptionHandler.java`, keep the switch, rebuild, and send the blank owner and `GET /42`. What comes back?

**Solution.** With our advice gone, the doorman lets Boot's handler in; it knows Spring MVC's exceptions and nothing else.

| request | with our advice | advice deleted, switch on |
|---|---|---|
| blank owner, `-5` | 400 problem, `errors[]` | 400 problem, `"detail":"Invalid request content."`, no `errors` |
| `GET /42` | 404 problem, `accountId` | 500, `{"timestamp":…,"error":"Internal Server Error"}` |

Both rows were captured from the rebuilt jar. Framework errors are still problem documents: the switch is a safety net. Domain errors fall through to Boot's generic error page as a 500 because nothing maps `AccountNotFoundException`. If you try this yourself, commit first, and restore the file afterwards with `git checkout -- ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java` (a bare `git checkout -- ledger-app/src` would also throw away any uncommitted work).
:::

```diagram
{
  "figure": "6.6",
  "caption": "The switch registers Boot's fallback handler, and the fallback steps aside whenever Ledger's own advice exists.",
  "look": "Look at the dashed box: Boot's handler is never created while ApiExceptionHandler exists, which is why the switch changes nothing on the wire today.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "infra", "label": "configuration" },
    { "role": "backend", "label": "bean" },
    { "box": "dashed", "label": "never created" }
  ],
  "nodes": [
    { "id": "p", "label": "problemdetails.enabled", "sub": "true", "x": 0, "y": 0, "w": 200, "h": 42, "role": "infra", "mono": true },
    { "id": "c", "label": "@ConditionalOnMissingBean", "sub": "ResponseEntityExceptionHandler", "x": 0, "y": 100, "w": 200, "h": 46, "mono": true },
    { "id": "ours", "label": "ApiExceptionHandler", "sub": "already a bean", "x": 290, "y": 100, "w": 170, "h": 46, "role": "backend", "mono": true },
    { "id": "boot", "label": "Boot's handler", "sub": "backs off", "x": 0, "y": 204, "w": 200, "h": 42, "dashed": true, "accent": true }
  ],
  "edges": [
    { "from": "p", "to": "c", "label": "registers candidate" },
    { "from": "ours", "to": "c", "label": "found" },
    { "from": "c", "to": "boot", "label": "no match", "style": "dashed" }
  ]
}
```

:::yourturn Which status, which shape?
After this lesson, predict status and `title` for (a) `DELETE /api/accounts`, (b) `GET /api/accounts/abc`, (c) `POST /api/accounts` with `Content-Type: text/plain`. Which handler produced each?
---
All three come from methods Ledger inherits from `ResponseEntityExceptionHandler`, so all are problem documents without a `type`. Captured: (a) 405, `"title":"Method Not Allowed"`, plus an `Allow: GET, POST` header. (b) 400, `"title":"Bad Request"`, `"detail":"Failed to convert 'id' with value: 'abc'"`. (c) 415, `"title":"Unsupported Media Type"`, with an `Accept` header listing the JSON types.
:::

:::tryit Read the whole letter
Start the API with `./mvnw -pl ledger-app spring-boot:run` and send `curl -i -X POST -H 'Content-Type: application/json' -d '{"ownerName":"   ","openingBalance":-5}' localhost:8080/api/accounts`.

**Predict first.** The status line, the `Content-Type`, which members are present, and how many entries `errors` has.

**Where to look.** The response headers printed by `-i`, then the JSON. Compare it with the 201 in Figure 6.1: same request, same app, one lesson later.
:::

## Your task

:::recipe
Paths are relative to `apps/ledger-api/ledger-app/`. The start tag added `ApiErrorsTest` and changed `AccountControllerTest` to mock `getAccount(...)`, so **the tests do not compile** until steps 3–4 exist.

1. **`pom.xml`**: add, after `spring-boot-starter-webmvc`:
```xml
<!-- Bean Validation (jakarta.validation) + Hibernate Validator, the implementation. -->
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-validation</artifactId>
</dependency>
```
2. **`OpenAccountRequest.java`**: replace the record with the annotated version (imports `jakarta.validation.constraints.DecimalMin`, `NotBlank`, `NotNull`).
3. Create **`src/main/java/dev/ledger/account/AccountNotFoundException.java`** as shown.
4. **`AccountService.java`**: add `getAccount(Long id)` with the javadoc line `/** Like {@link #findAccount} but fails loudly: use it when "not there" is an error, not a branch. */`.
5. **`AccountController.java`**: make `get` return `AccountResponse` via `getAccount`, and add `@Valid` before `@RequestBody` in `open` (import `jakarta.validation.Valid`).
6. Create **`src/main/java/dev/ledger/web/ApiExceptionHandler.java`** exactly as listed in "The Service Throws, One Class Answers".
7. **`src/main/resources/application.yaml`**: add the `mvc.problemdetails.enabled: true` block under the existing `spring:` key.
8. From `apps/ledger-api`: `./mvnw -q -B test -Dgroups=lesson-06 -Dsurefire.failIfNoSpecifiedTests=false`, then `./mvnw -q -B test` so the updated `AccountControllerTest` and every earlier lesson still pass. Or press **Check**, or run `npm run check -- 06 --repo practice` from the course root.
9. Optional: `./mvnw -pl ledger-app spring-boot:run` and `curl -i localhost:8080/api/accounts/42`.
:::

Checked: step 8's first command is quiet (`-q`) and passes; the **Check** button runs it and then reports `Checked: 4 test(s) in 1 class(es) ran in this invocation.`
Checked: step 9 returns `HTTP/1.1 404` with `Content-Type: application/problem+json` and the body from worked example 6.2.

**Check** runs `ApiErrorsTest` (blank owner and `-5` give 400 problems naming the field, id 42 gives a 404 problem with `accountId` and `instance`, truncated JSON gives a 400 problem rather than a 500) and a script that reads your files for the starter, the constraints, `@Valid`, the advice and the switch.

:::answers
1. The 201 is the worst: it accepts an account that should not exist, while the other two at least refuse. One class fixes the shapes because every refusal now ends as an exception that reaches the same `@RestControllerAdvice`, and `@Valid` turns the silent 201 into one of those exceptions.
2. No. `@Valid` makes Spring validate the record while it resolves `open()`'s arguments; `MethodArgumentNotValidException` is thrown before the method is invoked, and the advice answers 400 with two entries in `errors`.
3. It registers Boot's fallback handler, which backs off because `ApiExceptionHandler` already is a `ResponseEntityExceptionHandler`. Delete the advice and the switch is what keeps framework errors as problem documents.

*Refuse early, refuse by throwing, and let exactly one class write the letter.*
:::

## Takeaways

1. Constraints on a request record plus `@Valid` on the parameter reject malformed input while Spring resolves arguments, before the controller method runs.
2. Code below the web layer refuses by throwing unchecked domain exceptions; a single `@RestControllerAdvice` extending `ResponseEntityExceptionHandler` maps every exception to an RFC 9457 problem document.
3. `spring.mvc.problemdetails.enabled` registers a conditional fallback handler; with your own advice present it backs off, which is lesson 05's mechanism at work in Boot itself.

## Suggested reading

- [Spring Framework — Error responses](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html): `ProblemDetail`, `ErrorResponse`, non-standard fields and how to extend `ResponseEntityExceptionHandler`.
- [Spring Framework — @RequestBody](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html): validation of request bodies and the 400 it produces.
- [Spring Boot — Servlet web applications](https://docs.spring.io/spring-boot/reference/web/servlet.html): error handling and the `spring.mvc.problemdetails.enabled` property.
- [Spring Boot — Validation](https://docs.spring.io/spring-boot/reference/io/validation.html): what the validation starter configures.
- [Jakarta Validation 3.1](https://jakarta.ee/specifications/bean-validation/3.1/): the specification and the javadoc for each built-in constraint.
- [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457): sections 3.1 (the members) and 3.2 (extension members).
