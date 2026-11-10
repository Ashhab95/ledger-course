---
id: "06"
slug: "06-validation-and-problemdetail"
title: "Validation and error handling with ProblemDetail"
phase: 1
minutes: 60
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
figures: 2
---

## The one thing to remember

Every "no" the API gives should look the same. **Bean Validation** rejects a malformed request *before* your controller method runs; anything deeper (an unknown account id) is a plain Java exception that nobody catches locally. One class, a **`@RestControllerAdvice`**, turns every one of those exceptions into an **RFC 9457 problem document**: `application/problem+json` with `type`, `title`, `status`, `detail`, `instance`, plus any extra fields you add. Controllers stay free of `try/catch`, and no stack trace ever reaches the client.

:::keyidea
**Code inside the app says "no" by throwing; exactly one class decides what "no" looks like on the wire.**
:::

## Questions this lesson answers

1. A client POSTs `{"ownerName":"   ","openingBalance":10.00}`. Which code rejects it, and does `AccountController.open()` ever run?
2. `AccountService` throws `AccountNotFoundException`. How does that become a 404 with a JSON body when no controller catches it?
3. Ledger sets `spring.mvc.problemdetails.enabled: true` *and* writes its own handler. What does the switch actually do?

## Validation: reading the slip at the counter

*How do you reject bad input without `if` statements in the controller?*

:::intuition
**Constraints are the rules printed on a deposit slip; `@Valid` is the teller actually reading them.** "Name: must not be blank. Amount: at least 0.00." A slip that breaks a rule is handed back at the counter; it never reaches the back office. Python comparison: a Pydantic model on a FastAPI endpoint. The difference: FastAPI validates every body automatically (and answers 422); Spring validates only parameters marked `@Valid` (and answers 400).
:::

What happens to `POST /api/accounts` with a blank owner:

1. Jackson 3 turns the JSON body into an `OpenAccountRequest` record.
2. Because the parameter is `@Valid @RequestBody`, Spring hands the record to the validator (Hibernate Validator), which checks every constraint annotation on it.
3. `@NotBlank` fails on `ownerName`. Spring throws **`MethodArgumentNotValidException`** while it is still *preparing the method's arguments*.
4. `open()` is never called. The exception goes to the advice (below), which answers 400.

:::jargon Bean Validation, Hibernate Validator
**Jakarta Validation** (formerly Bean Validation; version 3.1 here) is a *specification*: the annotations and interfaces in `jakarta.validation`. **Hibernate Validator** is the *implementation* that actually checks them (9.1.5.Final in Ledger's jar). `spring-boot-starter-validation` brings both. The three constraints used here, from the spec's javadoc: `@NotBlank`, "must not be null and must contain at least one non-whitespace character"; `@NotNull`, "must not be null"; `@DecimalMin("0.00")`, the value "must be higher or equal to the specified minimum" (inclusive by default).
:::

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java`**
```java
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
    @NotBlank(message = "ownerName must not be blank") String ownerName,              // ← "   " fails too
    @NotNull(message = "openingBalance is required") @DecimalMin(value = "0.00", message = "openingBalance must be at least 0.00") BigDecimal openingBalance) {}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java`** (changed methods)
```java
@GetMapping("/{id}")
public AccountResponse get(@PathVariable Long id) {                     // ← no ResponseEntity, no Optional, no 404 branch
  // AccountNotFoundException escapes here and is translated by ApiExceptionHandler.
  return AccountResponse.from(accountService.getAccount(id));
}

@PostMapping
public ResponseEntity<AccountResponse> open(@Valid @RequestBody OpenAccountRequest request) {   // ← @Valid: jakarta.validation.Valid
  Account account = accountService.openAccount(request.ownerName(), request.openingBalance());
  URI location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(account.getId()).toUri();
  return ResponseEntity.created(location).body(AccountResponse.from(account));
}
```

:::docs https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html
"You can use `@RequestBody` in combination with `jakarta.validation.Valid` or Spring's `@Validated` annotation, both of which cause Standard Bean Validation to be applied. By default, validation errors cause a `MethodArgumentNotValidException`, which is turned into a 400 (BAD_REQUEST) response."
:::

:::gotcha
**Two silent no-ops.** (1) Constraints on the record do nothing until the parameter says `@Valid`; without it, a blank owner sails into `open()`. (2) `@DecimalMin` alone accepts a missing amount: the javadoc says "null elements are considered valid". That is why `openingBalance` also carries `@NotNull`.
:::

## Problem documents: one shape for every "no"

*What should an error look like on the wire?*

:::intuition
**A problem document is the bank's standard rejection letter.** Every letter has the same printed fields: which rule was broken (`type`, a URI you can look up), a short title, the status, a sentence about *this* case, and which request it concerns. Room at the bottom for extras, such as the list of fields that failed. A client that can read one letter can read them all.
:::

| Member | Meaning (RFC 9457) | Ledger's 404 |
|---|---|---|
| `type` | URI identifying the problem type | `https://ledger.dev/problems/account-not-found` |
| `title` | short summary of the type | `Account not found` |
| `status` | the HTTP status code | `404` |
| `detail` | explanation of this occurrence | `No account with id 42` |
| `instance` | URI of this occurrence | `/api/accounts/42` |
| extension members | anything the type defines | `accountId: 42` |

Checked, against the running app:

```http
POST /api/accounts   {"ownerName":"  ","openingBalance":10.00}
400  Content-Type: application/problem+json
{"detail":"One or more fields are invalid.","instance":"/api/accounts","status":400,"title":"Validation failed","type":"https://ledger.dev/problems/validation-failed","errors":[{"field":"ownerName","message":"ownerName must not be blank"}]}

GET /api/accounts/42
404  Content-Type: application/problem+json
{"detail":"No account with id 42","instance":"/api/accounts/42","status":404,"title":"Account not found","type":"https://ledger.dev/problems/account-not-found","accountId":42}

POST /api/accounts   {"ownerName":
400  Content-Type: application/problem+json
{"detail":"Failed to read request","instance":"/api/accounts","status":400,"title":"Bad Request"}
```

Notice the third body has no `type`. That is allowed:

:::docs https://www.rfc-editor.org/rfc/rfc9457
"When this member is not present, its value is assumed to be "about:blank"". (RFC 9457 obsoletes RFC 7807, the version older tutorials cite.)
:::

## The advice: where exceptions become responses

*How does a thrown exception become a 404 without a `try/catch`?*

:::intuition
**`@RestControllerAdvice` is the complaints desk shared by every counter.** Tellers (controllers) do not write rejection letters; they say "can't do that" and point the customer to the desk. The desk knows one letter template per kind of problem. Add a new kind of problem and you change the desk, never the tellers.
:::

Step by step, `GET /api/accounts/42`:

| Stage | Who | What happens |
|---|---|---|
| 1 | `DispatcherServlet` | routes the request to `AccountController.get(42)` |
| 2 | `AccountService.getAccount(42)` | repository returns empty; throws `AccountNotFoundException(42)` |
| 3 | `AccountController` | nothing: the exception passes straight through `get` |
| 4 | `DispatcherServlet` | catches it and looks for an `@ExceptionHandler` that matches its type |
| 5 | `ApiExceptionHandler` | builds a `ProblemDetail` with status 404, title, type, `accountId` |
| 6 | Spring MVC + Jackson 3 | sets `instance` from the path; writes `application/problem+json` |

```diagram
{
  "figure": "1.14",
  "caption": "The service throws, nobody in the request path catches, and the advice turns the exception into a 404 problem document.",
  "look": "Look at AccountController: no failure arrow starts there. It has no try/catch; the exception passes through it, and the DispatcherServlet hands it to ApiExceptionHandler.",
  "type": "boxes",
  "height": 300,
  "legend": [
    { "role": "frontend", "label": "client" },
    { "role": "backend", "label": "Spring MVC + Ledger" },
    { "role": "failure", "label": "error path" },
    { "line": "dashed", "label": "exception propagates" }
  ],
  "nodes": [
    { "id": "client", "label": "Client", "sub": "curl or Angular", "x": 0, "y": 0, "w": 160, "h": 44, "role": "frontend" },
    { "id": "ds", "label": "DispatcherServlet", "x": 340, "y": 0, "w": 170, "h": 44, "role": "backend", "mono": true },
    { "id": "ctrl", "label": "AccountController", "sub": "get(42)", "x": 340, "y": 100, "w": 170, "h": 48, "role": "backend", "mono": true },
    { "id": "svc", "label": "AccountService", "sub": "repository: empty", "x": 340, "y": 204, "w": 170, "h": 48, "role": "backend", "mono": true },
    { "id": "handler", "label": "ApiExceptionHandler", "sub": "@RestControllerAdvice", "x": 0, "y": 204, "w": 160, "h": 48, "role": "failure", "mono": true, "accent": true },
    { "id": "problem", "label": "ProblemDetail", "sub": "404 · type · title · accountId", "x": 0, "y": 100, "w": 160, "h": 48, "role": "failure", "mono": true }
  ],
  "edges": [
    { "from": "client", "to": "ds", "label": "GET /api/accounts/42", "mono": true },
    { "from": "ds", "to": "ctrl", "label": "get(42)", "mono": true },
    { "from": "ctrl", "to": "svc", "label": "getAccount(42)", "mono": true },
    { "from": "svc", "to": "handler", "label": "throws AccountNotFoundException", "mono": true, "style": "dashed", "via": [ { "x": 425, "y": 286 }, { "x": 80, "y": 286 } ] },
    { "from": "handler", "to": "problem", "label": "returns" },
    { "from": "problem", "to": "client", "label": "404 problem+json" }
  ]
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountNotFoundException.java`**
```java
package dev.ledger.account;

/** Thrown when an account id does not exist. Unchecked on purpose: callers cannot recover, the API layer maps it to 404. */
public class AccountNotFoundException extends RuntimeException {   // ← unchecked: no "throws" clauses anywhere

  private final Long accountId;                                      // ← carried to the problem's accountId field

  public AccountNotFoundException(Long accountId) {
    super("No account with id " + accountId);                        // ← becomes the problem's "detail"
    this.accountId = accountId;
  }

  public Long getAccountId() {
    return accountId;
  }
}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountService.java`** (new method)
```java
/** Like {@link #findAccount} but fails loudly: use it when "not there" is an error, not a branch. */
public Account getAccount(Long id) {
  return repository.findById(id).orElseThrow(() -> new AccountNotFoundException(id));
}
```

:::jargon @RestControllerAdvice, ResponseEntityExceptionHandler
**`@RestControllerAdvice`** = `@ControllerAdvice` + `@ResponseBody`: a bean whose `@ExceptionHandler` methods apply to exceptions from *every* controller, with return values written as the response body. **`ResponseEntityExceptionHandler`** is a Spring MVC base class with one `protected` method per built-in MVC exception (unreadable JSON, unsupported media type, failed validation…), each producing a `ProblemDetail`. Extend it and you get all of those for free; override one (here `handleMethodArgumentNotValid`) to customise it. `handleExceptionInternal` is the base class's funnel that wraps the body into a `ResponseEntity`.
:::

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java`**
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

  @ExceptionHandler(AccountNotFoundException.class)                  // ← our domain exception → 404
  ProblemDetail handleAccountNotFound(AccountNotFoundException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, ex.getMessage());
    problem.setTitle("Account not found");
    problem.setType(ACCOUNT_NOT_FOUND);
    problem.setProperty("accountId", ex.getAccountId());               // ← extension member, top-level in JSON
    return problem;                                                     // ← status 404 comes from the ProblemDetail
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
    problem.setProperty("errors", errors);                              // ← [{field, message}, …]
    return handleExceptionInternal(ex, problem, headers, status, request);
  }
}
```

```diagram
{
  "figure": "1.15",
  "caption": "Two different failures, one output shape: a framework exception enters through an overridden method, a domain exception through @ExceptionHandler.",
  "look": "Look at the second box on the left: validation fails while Spring is still preparing open()'s arguments, so the controller method body never runs at all.",
  "type": "compare",
  "legend": [
    { "role": "frontend", "label": "request" },
    { "role": "backend", "label": "normal code" },
    { "role": "failure", "label": "error path" }
  ],
  "left": { "title": "Blank owner (validation)", "spec": { "type": "stack", "layers": [
    { "label": "POST /api/accounts", "sub": "ownerName: \"   \"", "role": "frontend", "mono": true },
    { "label": "@Valid fails", "sub": "open() body never runs", "role": "backend", "accent": true },
    { "label": "MethodArgumentNotValidException", "sub": "thrown by Spring MVC", "role": "failure", "mono": true },
    { "label": "handleMethodArgumentNotValid", "sub": "overridden base-class method", "role": "failure", "mono": true },
    { "label": "400 problem", "sub": "…/validation-failed · errors[]", "role": "failure" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 }, { "from": 3, "to": 4 } ] } },
  "right": { "title": "Unknown id (domain)", "spec": { "type": "stack", "layers": [
    { "label": "GET /api/accounts/42", "sub": "a well-formed request", "role": "frontend", "mono": true },
    { "label": "getAccount(42)", "sub": "repository returns empty", "role": "backend", "mono": true },
    { "label": "AccountNotFoundException", "sub": "thrown by AccountService", "role": "failure", "mono": true },
    { "label": "handleAccountNotFound", "sub": "@ExceptionHandler method", "role": "failure", "mono": true },
    { "label": "404 problem", "sub": "…/account-not-found · accountId", "role": "failure" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 }, { "from": 3, "to": 4 } ] } },
  "verdict": "Same document shape either way; only the entry door differs."
}
```

:::docs https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html
"To enable RFC 9457 responses for Spring MVC exceptions and for any `ErrorResponseException`, extend `ResponseEntityExceptionHandler` and declare it as an `@ControllerAdvice` in Spring configuration."
:::

:::gotcha
**What `spring.mvc.problemdetails.enabled: true` really does here: nothing visible.** Boot's docs say the switch enables problem details, which compresses the story. It registers Boot's own `ResponseEntityExceptionHandler`, guarded by `@ConditionalOnMissingBean` (the lesson-05 mechanism). Ledger already has one, so Boot's backs off. Checked with `--debug`: `ProblemDetailsErrorHandlingConfiguration#problemDetailsExceptionHandler: Did not match: @ConditionalOnMissingBean (types: …ResponseEntityExceptionHandler…) found beans of type '…ResponseEntityExceptionHandler' apiExceptionHandler`. Keep the switch as a safety net: delete the advice and framework errors are still problem documents. Boot 3 → 4: same name, still `false` by default; the auto-configuration moved into the new `spring-boot-webmvc` module.
:::

:::gotcha
**Why `errors` and `accountId` are top-level (Boot 4, Jackson 3).** `setProperty` stores extras in a `properties` map. Spring registers `ProblemDetailJacksonMixin`, which unwraps that map into top-level JSON fields; the `ProblemDetail` javadoc warns that without Jackson they render "as a `"properties"` sub-map". In Boot 4 the JSON is written by Jackson 3 (`tools.jackson`) through Spring Framework 7's `JacksonJsonHttpMessageConverter`, which registers the same mixin, so the wire format is unchanged from Boot 3. Customise JSON with Jackson 3 types (`JsonMapper`), not Jackson 2's `ObjectMapper` from `com.fasterxml.jackson.databind`.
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
2. **`OpenAccountRequest.java`**: replace the record with the annotated version above.
3. Create **`src/main/java/dev/ledger/account/AccountNotFoundException.java`** as shown.
4. **`AccountService.java`**: add the `getAccount(Long id)` method.
5. **`AccountController.java`**: make `get` return `AccountResponse` via `getAccount`, and add `@Valid` before `@RequestBody` in `open` (import `jakarta.validation.Valid`).
6. Create **`src/main/java/dev/ledger/web/ApiExceptionHandler.java`** exactly as shown.
7. **`src/main/resources/application.yaml`**: under the existing `spring:` key add
```yaml
  mvc:
    problemdetails:
      enabled: true   # framework errors (400, 404, 405, 415...) become RFC 9457 application/problem+json
```
8. From `apps/ledger-api`: `./mvnw -q -B test -Dgroups=lesson-06 -Dsurefire.failIfNoSpecifiedTests=false`, then `./mvnw -q -B test` to confirm the updated `AccountControllerTest` and every earlier lesson still pass.
9. Optional: `./mvnw -pl ledger-app spring-boot:run` and `curl -i localhost:8080/api/accounts/42`.
:::

Checked: step 8's first command ends with `Checked: 4 test(s) in 1 class(es) ran in this invocation.`
Checked: step 9 returns `HTTP/1.1 404` with `Content-Type: application/problem+json` and the body shown in the problem-documents section.

What **Check my work** runs:

- **ApiErrorsTest passes (400 validation problem, 404 problem, malformed JSON)**: a `@WebMvcTest` with a mocked `AccountService`. A blank owner gives 400 `application/problem+json` with `type` ending `/validation-failed` and `errors[0].field == "ownerName"`; `-5` gives `errors[0].field == "openingBalance"`; id 42 gives a 404 problem titled "Account not found" with `accountId` 42 and `instance` `/api/accounts/42`; truncated JSON gives a 400 problem, not a 500.
- **Validation starter, @Valid, ProblemDetail switch and a @RestControllerAdvice extending ResponseEntityExceptionHandler**: reads your files for the starter, `@NotBlank` and `@DecimalMin(`, `@Valid` next to `@RequestBody`, the advice class in `dev.ledger.web` with `@ExceptionHandler(AccountNotFoundException.class)` and `ProblemDetail`, and `problemdetails: enabled: true`.

## Where this fits

The domain now says "no" by throwing, which lesson 08 reinforces inside `AccountService` itself (defence in depth). Lesson 12 adds `InsufficientFundsException` → 422 to the same advice, and the Angular forms in phase 3 show these problem documents to the user.

## Answers to the opening questions

1. **The validator, and no: `open()` never runs.** `@Valid` makes Spring validate the record while resolving arguments; `@NotBlank` fails, `MethodArgumentNotValidException` is thrown, and `ApiExceptionHandler.handleMethodArgumentNotValid` answers 400 with `errors[{field, message}]`.
2. **It propagates to the advice.** The unchecked exception passes through the controller; the `DispatcherServlet` finds `@ExceptionHandler(AccountNotFoundException.class)`, whose `ProblemDetail` carries status 404, and Jackson writes it as `application/problem+json` with `instance` filled in.
3. **It registers Boot's fallback handler, which then backs off** because `ApiExceptionHandler` already is a `ResponseEntityExceptionHandler`. Today the switch changes nothing on the wire; it protects you if the advice ever disappears.
