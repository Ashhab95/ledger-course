---
id: "25"
slug: "25-implement-the-contract"
title: "Implementing the contract"
phase: 4
minutes: 85
concepts:
  - { name: "openapi-generator — spring generator (interfaceOnly)", url: "https://openapi-generator.tech/docs/generators/spring" }
  - { name: "Spring MVC — handler methods", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods.html" }
  - { name: "Spring MVC — @RequestBody", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html" }
  - { name: "Spring MVC — validation (method validation, @Validated)", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html" }
  - { name: "OpenAPI Specification 3.0.3 — Schema Object", url: "https://spec.openapis.org/oas/v3.0.3" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/TransactionController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiMapper.java"
  - "libs/api-contract/openapi/ledger-api.yaml"
prereqs: ["24", "11", "06", "04"]
figures: 6
---

:::questions
1. **The tests outlived their classes.** This lesson deletes the eight request and response records that lessons 04 to 14 built the controllers on. The controller tests from those lessons that the check reruns still pass with their assertions unchanged: 18 tests in 5 classes. How can a test survive the deletion of the types it was written against?
2. **Valid, compiled, broken.** With the contract exactly as lesson 23 left it, every deposit request failed with `HV000030: No validator could be found for constraint 'jakarta.validation.constraints.Pattern' validating type 'java.math.BigDecimal'`. The YAML validated and the Java compiled. Which step was wrong?
3. **Same rule, different words.** Alice tries to deposit 0.00. In lesson 22 the `400` said `amount must be at least 0.01`; after this lesson it says `must be greater than or equal to 0.01`. Nobody edited a message. Where did each one come from?

*Write a guess for each before you read on. The first answer is what a test chooses to look at. The second is an annotation that compiles on any type. The third is a message that now has no author.*
:::

Lesson 24 made `ledger-contract` generate `AccountsApi` and twelve model classes on every build, and nothing uses them. Alice's 25.00 deposit still enters `ledger-app` through lesson 11's hand-written controller method and record. This lesson connects the two: `ledger-app` depends on `ledger-contract`, each controller `implements` its generated interface, the eight records are deleted in favour of the generated models, and one new class, `ApiMapper`, translates domain objects into those models. After it, the Java half of the phase's promise holds: change the contract and `javac` tells you which line of `ledger-app` disagrees.

## Alice's Deposit Now Arrives as a Generated Class

Start from the bytes. The deposit form sends `POST /api/accounts/1/deposits` with the body `{"amount":"25.00"}`. Spring MVC picks the handler, and for the parameter marked `@RequestBody` it reads the body with Jackson: "You can use the `@RequestBody` annotation to have the request body read and deserialized into an `Object` through an `HttpMessageConverter`." That object is now `dev.ledger.api.model.DepositRequest`, the class generated from lesson 23's schema. Because the parameter is also `@Valid`, Bean Validation runs on it before your method is called; "By default, validation errors cause a `MethodArgumentNotValidException`, which is turned into a 400 (BAD_REQUEST) response", which lesson 06's handler turns into a problem document.

:::worked Alice deposits 25.00
Follow the request through `ledger-app` at the solution tag. What type holds the money at each step, and what comes back?

**Solution.** One row per hand-off (Figure 25.1 draws the same path):

| Step | Code | The money is |
|---|---|---|
| 1 | request body | the JSON string `"25.00"` |
| 2 | Jackson → generated `DepositRequest` | `BigDecimal 25.00` in `getAmount()` |
| 3 | `@NotNull @Valid @DecimalMin("0.01")` on the getter | checked: passes |
| 4 | `AccountController.deposit(1L, request)` | passed as `request.getAmount()` |
| 5 | `AccountService.deposit(1L, 25.00)` (lesson 11) | added to Alice's 100.00; the entity's `@Version` (lesson 13) guards the update |
| 6 | `ApiMapper.toApi(entity)` → generated `Transaction` | `amount` 25.00, `balanceAfter` 125.00, both `BigDecimal` |
| 7 | lesson 11's `MoneySerializer` | written as the strings `"25.00"` and `"125.00"` |

When we ran it against the answer key on port 8087: `HTTP/1.1 201`, `{"id":1,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"125.00","occurredAt":"2026-12-12T17:39:30.849657Z","reference":"DEP-E304DFDF"}`. The bytes are exactly what lesson 11 produced; only the classes in steps 2 and 6 changed.
:::

```diagram
{
  "figure": "25.1",
  "caption": "Alice's deposit enters as JSON, becomes a generated `DepositRequest`, passes through hand-written domain code, and leaves as a generated `Transaction`.",
  "look": "Look at the two generated layers at the top and bottom: of the three hand-written layers between them, only the crimson controller changed in this lesson. The contract decides the shapes at the edges; the domain in between never imports `dev.ledger.api`.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "on the wire" },
    { "role": "build", "label": "generated from the contract" },
    { "role": "backend", "label": "hand-written Ledger code" }
  ],
  "layers": [
    { "id": "in", "label": "POST /api/accounts/1/deposits", "sub": "{\"amount\":\"25.00\"}", "role": "frontend", "mono": true },
    { "id": "req", "label": "DepositRequest (generated)", "sub": "BigDecimal amount · @NotNull @DecimalMin(\"0.01\")", "role": "build", "mono": true },
    { "id": "ctrl", "label": "AccountController.deposit(1L, request)", "sub": "implements AccountsApi", "role": "backend", "mono": true, "accent": true },
    { "id": "svc", "label": "AccountService.deposit(1L, 25.00)", "sub": "lesson 11, entity Transaction", "role": "backend", "mono": true },
    { "id": "map", "label": "ApiMapper.toApi(…)", "sub": "entity → generated model", "role": "backend", "mono": true },
    { "id": "out", "label": "Transaction (generated) → 201", "sub": "\"balanceAfter\":\"125.00\"", "role": "build", "mono": true }
  ],
  "arrows": [
    { "from": "in", "to": "req", "label": "Jackson", "mono": true },
    { "from": "req", "to": "ctrl", "label": "@Valid passes" },
    { "from": "ctrl", "to": "svc", "label": "getAmount()", "mono": true },
    { "from": "svc", "to": "map", "label": "entity" },
    { "from": "map", "to": "out", "label": "MoneySerializer" }
  ]
}
```

## The Controller Signs the Interface

`AccountsApi` already declares the path, the method, `@PathVariable`, `@RequestBody` and `@Valid` for every account operation (lesson 24). A controller that `implements` it inherits all of that: Spring MVC finds the mapping by reading the annotations on the interface method that the controller overrides. What is left in the class is the part that was always Ledger's own: calling the service, choosing the status, and mapping to API models.

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java`** (the class body, imports and Javadoc left out)
```java
@RestController                                              // still a bean Spring MVC scans; no class-level path
public class AccountController implements AccountsApi {

  private final AccountService accountService;

  public AccountController(AccountService accountService) {
    this.accountService = accountService;
  }

  @Override                                                  // compile error if the contract drops listAccounts
  public ResponseEntity<List<Account>> listAccounts() {      // Account = dev.ledger.api.model.Account
    return ResponseEntity.ok(accountService.listAccounts().stream().map(ApiMapper::toApi).toList());
  }

  @Override
  public ResponseEntity<Account> getAccount(Long id) {       // no @PathVariable: it is on the interface
    return ResponseEntity.ok(ApiMapper.toApi(accountService.getAccount(id)));
  }

  @Override
  public ResponseEntity<Account> openAccount(OpenAccountRequest request) {
    var account = accountService.openAccount(request.getOwnerName(), request.getOpeningBalance());
    URI location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(account.getId()).toUri();
    return ResponseEntity.created(location).body(ApiMapper.toApi(account));
  }

  @Override
  public ResponseEntity<Transaction> deposit(Long id, DepositRequest request) {
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiMapper.toApi(accountService.deposit(id, request.getAmount())));
  }
}
```

Records became JavaBeans, so lesson 11's `request.amount()` is now `request.getAmount()`. Figure 25.2 compares the deposit method before and after.

```diagram
{
  "figure": "25.2",
  "caption": "Before, the controller declared its own endpoint; after, it inherits the endpoint from a generated interface and keeps only Ledger's logic.",
  "look": "Look at what the right column lost: the path, the verb and both parameter annotations moved up into `AccountsApi`. The one line that calls the service is the same in both.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "hand-written" },
    { "role": "build", "label": "generated" }
  ],
  "left": { "title": "lesson 22", "spec": { "type": "stack", "layers": [
    { "label": "@PostMapping(\"/{id}/deposits\")", "role": "backend", "mono": true },
    { "label": "@Valid @RequestBody", "sub": "@PathVariable · record DepositRequest", "role": "backend", "mono": true },
    { "label": "accountService.deposit(…)", "role": "backend", "mono": true }
  ] } },
  "right": { "title": "lesson 25", "spec": { "type": "stack", "layers": [
    { "label": "AccountsApi.deposit(…)", "sub": "path, verb, @Valid @RequestBody", "role": "build", "mono": true },
    { "label": "@Override deposit(…)", "sub": "implements AccountsApi", "role": "backend", "mono": true, "accent": true },
    { "label": "accountService.deposit(…)", "role": "backend", "mono": true }
  ], "arrows": [ { "from": 1, "to": 0, "label": "inherits" } ] } },
  "verdict": "The endpoint is declared once, in generated code; the controller only fulfils it."
}
```

:::keyidea The interface is the teller's printed duty card
`AccountsApi` is the card head office prints from the contract: "POST `/api/accounts/{id}/deposits`, body `DepositRequest`, answer `Transaction`". `AccountController` signs it with `implements` and does the work. When head office reprints the card, a teller who has not learned the new duty fails the morning check, compilation, before any customer walks in.
:::

:::trap A class-level @RequestMapping is not harmless any more
The old controller had `@RequestMapping("/api/accounts")` on the class and short paths on the methods. The generated methods carry the full path, `/api/accounts/{id}/deposits`, so a leftover class-level prefix is put in front of it and every URL becomes `/api/accounts/api/accounts/…`. Delete it, and delete `@GetMapping`/`@PostMapping` on the overriding methods; the check rejects both.
:::

## A Changed Contract Stops the Build in One File

Now the payoff. Rename the operation `getAccount` to `fetchAccount` in the YAML and run `./mvnw -pl ledger-app -am compile`. When we did: `AccountController.java:[22,8] … is not abstract and does not override abstract method fetchAccount(java.lang.Long) in dev.ledger.api.AccountsApi`, plus `[35,3] method does not override or implement a method from a supertype`, which is the `@Override` on the old method doing its job. `skipDefaultInterface` from lesson 24 is what makes the first error possible: every generated method is abstract, so a missing implementation cannot hide behind a default (Figure 25.3).

```diagram
{
  "figure": "25.3",
  "caption": "A renamed operation travels from the YAML through the generated interface into a compile error in the controller, without ever reaching a running server.",
  "look": "Look at the red column: every box in it is produced by the build. The mismatch is caught by `javac`, two steps after the YAML edit.",
  "type": "boxes",
  "width": 520,
  "height": 226,
  "legend": [
    { "role": "build", "label": "contract" },
    { "role": "backend", "label": "Java" },
    { "role": "failure", "label": "after renaming getAccount" },
    { "line": "dashed", "label": "generates" }
  ],
  "nodes": [
    { "id": "spec", "label": "ledger-api.yaml", "sub": "operationId: getAccount", "role": "build", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
    { "id": "api", "label": "AccountsApi", "sub": "generated · abstract getAccount", "role": "backend", "mono": true, "x": 0, "y": 90, "w": 220, "h": 44 },
    { "id": "ctrl", "label": "AccountController", "sub": "@Override getAccount(Long id)", "role": "backend", "mono": true, "x": 0, "y": 180, "w": 220, "h": 44 },
    { "id": "edit", "label": "operationId: fetchAccount", "role": "failure", "mono": true, "x": 290, "y": 0, "w": 230, "h": 44 },
    { "id": "api2", "label": "abstract fetchAccount(Long)", "role": "failure", "mono": true, "x": 290, "y": 90, "w": 230, "h": 44 },
    { "id": "err", "label": "javac: does not override", "sub": "abstract method fetchAccount", "role": "failure", "x": 290, "y": 180, "w": 230, "h": 44 }
  ],
  "edges": [
    { "from": "spec", "to": "api", "style": "dashed" },
    { "from": "ctrl", "to": "api", "label": "implements", "style": "accent" },
    { "from": "spec", "to": "edit", "label": "edit", "style": "muted" },
    { "from": "edit", "to": "api2", "style": "dashed" },
    { "from": "api2", "to": "err", "label": "compile", "style": "muted" }
  ]
}
```

:::yourturn Which file fails first?
Make each change to `ledger-api.yaml` on its own, predict which file of `ledger-app` fails to compile (or whether anything does), then run `./mvnw -pl ledger-app -am compile`. Revert each with `git checkout -- libs/api-contract` before the next. (a) Rename the `DepositRequest` property `amount` to `value` (in `required` too). (b) Rename the `Account` property `balance` to `currentBalance`. (c) Add a required string property `memo` to `DepositRequest`.

---

(a) `AccountController.java:[49,109] cannot find symbol`, `symbol: method getAmount()`, `location: variable request of type dev.ledger.api.model.DepositRequest`. The controller is the only class that reads a `DepositRequest`. (b) `ApiMapper.java:[26,9] cannot find symbol`, `symbol: method balance(java.math.BigDecimal)`, `location: class dev.ledger.api.model.Account`. Not the controller: only the mapper builds an `Account`. (c) Nothing: `BUILD SUCCESS`. The controller never constructs a `DepositRequest`, so a new field breaks no Java. It breaks the *requests*: `./mvnw -pl ledger-app -am test -Dgroups=lesson-11` failed all three `DepositControllerTest` tests, for example `expected: 201 but was: 400` and, on the zero-amount test, `expected: "amount" but was: "memo"`, because every body without `memo` is now invalid. Those are the outputs we got. Lesson 26 shows that TypeScript catches (c) at compile time.
:::

## Every Rule Becomes an Annotation, So Every Rule Must Make Sense in Java

Deleting the records deleted their validation (`@NotBlank`, `@DecimalMin("0.01")`). From now on the only source of those rules is the contract, and each rule reaches Java as an annotation on a generated getter. That exposed three mistakes in lesson 23's YAML, which you fix in the YAML, not in Java:

| Contract before | Generated | What went wrong | Contract after |
|---|---|---|---|
| `Money` with `pattern: '^-?\d+\.\d{2}$'` | `@Pattern` on `BigDecimal` | `UnexpectedTypeException` on every body using Money | no `pattern` on `Money` |
| `DepositRequest.amount`, `TransferRequest.amount`: `$ref Money` | `@NotNull` only | zero and negative amounts accepted | inline `string`/`number` with `minimum: 0.01` → `@DecimalMin("0.01")` |
| `openingBalance`: `$ref Money` | `@NotNull` only | negative opening balance accepted | inline, `minimum: 0` → `@DecimalMin("0")` |
| `ownerName`: `minLength: 1` | `@Size(min = 1, max = 120)` | `"   "` passes (`@NotBlank` rejected it) | add `pattern: '^.*\S.*$'` → `@Pattern` on a `String` |
| `size`: `maximum: 100` | `@Max(100)` on the parameter | `size=5000` became a 400; lesson 14 caps it instead | no `maximum`; the controller caps |

:::worked Putting the pattern back
On the solution, restore `pattern: '^-?\d+\.\d{2}$'` on `Money` and point `DepositRequest.amount` at `Money` again. What happens at each stage of `./mvnw -pl ledger-app -am test -Dgroups=lesson-11`?

**Solution.** Follow the rule from the YAML to the request:

| Stage | Result |
|---|---|
| `generate-sources` | `DepositRequest.getAmount()` gets `@NotNull @Valid @Pattern(…)`; the `@DecimalMin` is gone |
| `compile` | succeeds: an annotation is not checked against the type it sits on |
| `test`, first deposit request | Bean Validation looks for a `@Pattern` validator for `BigDecimal` and finds none |

When we ran it, all three `DepositControllerTest` tests failed with `UnexpectedTypeException: HV000030: No validator could be found for constraint 'jakarta.validation.constraints.Pattern' validating type 'java.math.BigDecimal'. Check configuration for 'amount'` (Figure 25.4). Revert with `git checkout -- libs/api-contract`.
:::

```diagram
{
  "figure": "25.4",
  "caption": "The same deposit body meets two versions of the contract: a pattern on a decimal crashes validation, a minimum becomes a proper 400.",
  "look": "Look at the middle box of each row (contract keyword → generated annotation → what one deposit request gets): both annotations compile, and only the request in (a) discovers that Bean Validation has no `@Pattern` check for `BigDecimal`.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "contract" },
    { "role": "backend", "label": "generated annotation" },
    { "role": "failure", "label": "error" },
    { "role": "neutral", "label": "handled response" }
  ],
  "panels": [
    { "title": "(a) lesson 23's contract: `amount` → `$ref Money` with `pattern`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "pattern on Money", "role": "build", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "a", "label": "@Pattern", "sub": "on BigDecimal", "role": "backend", "mono": true, "x": 190, "y": 0, "w": 150, "h": 44 },
        { "id": "r", "label": "HV000030", "sub": "no validator found", "role": "failure", "mono": true, "accent": true, "x": 380, "y": 0, "w": 140, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "a" }, { "from": "a", "to": "r" } ]
    } },
    { "title": "(b) lesson 25's contract: `amount` inline, `minimum: 0.01`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "minimum: 0.01", "role": "build", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "a", "label": "@DecimalMin(\"0.01\")", "sub": "on BigDecimal", "role": "backend", "mono": true, "x": 190, "y": 0, "w": 150, "h": 44 },
        { "id": "r", "label": "400 problem", "sub": "only for 0.00", "role": "neutral", "x": 380, "y": 0, "w": 140, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "a" }, { "from": "a", "to": "r" } ]
    } }
  ]
}
```

:::trap @Pattern compiling is not @Pattern working
`@Pattern` compiles on any type, but Bean Validation only validates it on character sequences. `javac` is satisfied, the app starts, and the first request with a body fails. Only a test that sends a real request finds it, which is why the check reruns lessons 04, 06, 11, 12 and 14's controller tests. They survived the swap with their assertions unchanged (the start tag only deleted one stale `TransactionResponse` import from `DepositControllerTest`) because they assert JSON only: they never construct a request or response class, so deleting the records could not break them.
:::

:::yourturn The message nobody wrote
Explain the two messages in the third opening question. Look at lesson 22's `DepositRequest` record, at the generated `DepositRequest.getAmount()`, and at `ApiExceptionHandler`'s handling of `MethodArgumentNotValidException`.

---

`ApiExceptionHandler` copies each field error's `getDefaultMessage()` into the problem's `errors` array. In lesson 22 that message came from the record's annotation, `@DecimalMin(value = "0.01", message = "amount must be at least 0.01")`, written by a person. The generated getter carries `@DecimalMin(value = "0.01")` with no `message`, so Hibernate Validator supplies its default text, and the response we got was `{"field":"amount","message":"must be greater than or equal to 0.01"}`. The contract has no keyword for a custom message; if the wording matters, it belongs in the frontend (lesson 19's form already shows its own) or in a message bundle on the server.
:::

## The Mapper Is the Only Class That Knows Both Accounts

The entity `dev.ledger.account.Account` and the model `dev.ledger.api.model.Account` share a simple name and look alike today. They change for different reasons: the entity when the database changes, the model when the contract changes. So neither may reach the other's world. Services keep returning entities; controllers return models; `ApiMapper` is the one class that imports both (Figure 25.5).

```java
public final class ApiMapper {                                // static helpers, no state, not a bean
  private ApiMapper() {}

  public static Account toApi(dev.ledger.account.Account account) {   // entity in, generated model out
    return new Account()                                      // fluent setters from the generator
        .id(account.getId())
        .ownerName(account.getOwnerName())
        .balance(account.getBalance())                        // BigDecimal → BigDecimal
        .openedAt(account.getOpenedAt());                     // Instant → Instant, thanks to typeMappings
  }

  public static Transaction toApi(dev.ledger.transaction.Transaction tx) {
    return new Transaction()
        .id(tx.getId())
        .accountId(tx.getAccountId())
        .type(TransactionType.fromValue(tx.getType().name())) // domain enum → generated enum, by name
        .amount(tx.getAmount())
        .balanceAfter(tx.getBalanceAfter())
        .occurredAt(tx.getOccurredAt())
        .reference(tx.getReference());
  }
  // toApi(TransferResult) → Transfer · toApiPage(Page<Transaction>) → TransactionPage · toApi(LedgerProperties) → BankInfo
}
```

(Excerpt of `ledger-app/src/main/java/dev/ledger/web/ApiMapper.java`; the class Javadoc and three methods are summarised in the last comment.)

```diagram
{
  "figure": "25.5",
  "caption": "`ApiMapper` is the seam: the domain on one side never sees a generated class, and the controllers on the other never return an entity.",
  "look": "Look at the missing arrow between `ledger-core` and `dev.ledger.api.model`: `ledger-core` does not depend on `ledger-contract` at all, so a contract change can never break a service or an entity.",
  "type": "boxes",
  "width": 520,
  "height": 170,
  "legend": [
    { "role": "backend", "label": "hand-written" },
    { "role": "build", "label": "generated" },
    { "line": "muted", "label": "imports" }
  ],
  "nodes": [
    { "id": "ent", "label": "dev.ledger.account.Account", "sub": "ledger-core · JPA entity", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44 },
    { "id": "mod", "label": "dev.ledger.api.model.Account", "sub": "ledger-contract · generated", "role": "build", "mono": true, "x": 290, "y": 0, "w": 230, "h": 44 },
    { "id": "map", "label": "ApiMapper", "sub": "ledger-app · dev.ledger.web", "role": "backend", "mono": true, "accent": true, "x": 175, "y": 116, "w": 170, "h": 44 }
  ],
  "edges": [
    { "from": "map", "to": "ent", "label": "reads", "style": "muted" },
    { "from": "map", "to": "mod", "label": "builds", "style": "muted" }
  ]
}
```

:::keyidea Generated models live only at the edge
A generated class describes the wire, so it may appear only where the wire is: controller signatures and `ApiMapper`. A contract change then lands in at most those two places, which is exactly what the "Which file fails first?" runs showed: the controller for a request field, the mapper for a response field.
:::

## The Proxy You Did Not Ask For

The start tag's `ContractConformanceTest` asks the application context, for each of the four interfaces, for exactly one bean, and checks that the class is a `@RestController`. It cannot simply call `bean.getClass().isAnnotationPresent(RestController.class)`. Every generated interface is annotated `@Validated` (it needs method validation for `@Min` on query parameters), and the Spring docs say: "If a controller has a class level `@Validated`, then method validation is applied through an AOP proxy."

An **AOP proxy** is an object Spring places in front of a bean to run extra logic around each call, here validation, as lesson 11's `@Transactional` did for transactions. **CGLIB** is the library that builds it as a generated *subclass* of your class at runtime. Checked: `context.getBean(AccountsApi.class).getClass()` is `dev.ledger.account.AccountController$$SpringCGLIB$$0`, and `isAnnotationPresent(RestController.class)` on it is `false`, because `@RestController` is not inherited by subclasses. So the test unwraps the bean with `AopUtils.getTargetClass(controller)`, which returns the class you wrote, before checking the annotation (Figure 25.6).

```diagram
{
  "figure": "25.6",
  "caption": "The bean registered for `AccountsApi` is a runtime subclass of your controller, so annotations that are not inherited are visible only on the class underneath.",
  "look": "Look at the arrow labelled `getTargetClass`: it is the only path from the bean back to the class that carries `@RestController`.",
  "type": "boxes",
  "width": 520,
  "height": 236,
  "legend": [
    { "role": "infra", "label": "Spring runtime" },
    { "role": "backend", "label": "your class" },
    { "line": "muted", "label": "class relationship" }
  ],
  "nodes": [
    { "id": "ctx", "label": "getBean(AccountsApi.class)", "role": "infra", "mono": true, "x": 125, "y": 0, "w": 270, "h": 44 },
    { "id": "proxy", "label": "AccountController$$SpringCGLIB$$0", "sub": "no @RestController", "role": "infra", "mono": true, "accent": true, "x": 125, "y": 94, "w": 270, "h": 44 },
    { "id": "ctrl", "label": "AccountController", "sub": "@RestController", "role": "backend", "mono": true, "x": 125, "y": 188, "w": 270, "h": 44 }
  ],
  "edges": [
    { "from": "ctx", "to": "proxy", "label": "returns" },
    { "from": "proxy", "to": "ctrl", "label": "extends · getTargetClass", "style": "muted" }
  ]
}
```

:::yourturn Three questions to the bean
Let `bean = context.getBean(AccountsApi.class)`. Predict, without running: (a) `bean instanceof AccountController` (b) `bean.getClass() == AccountController.class` (c) `AopUtils.getTargetClass(bean).isAnnotationPresent(RestController.class)`. Which of them would make a correct conformance test?

---

(a) `true`: the proxy is a subclass of `AccountController`, and `instanceof` accepts subclasses. (b) `false`: the runtime class is `AccountController$$SpringCGLIB$$0`, as we printed. (c) `true`: `getTargetClass` returns `AccountController`, which carries the annotation. (c) is the test the start tag uses. (a) would also work for this one controller, but it names the class, so it cannot be written once as a loop over the four interfaces the way `ContractConformanceTest` is.
:::

:::tryit Send Alice's deposit three ways
After the recipe passes, start the backend (`npx nx serve ledger-api`) and send three bodies to Alice's account: `curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"25.00"}'`, then the same with `'{"amount":"0.00"}'`, then with `'{"amount":25.5}'`.

**Predict first.** Status and `balanceAfter` for each. Does the third, a JSON number where the contract says string, get rejected?

**Where to look.** The response bodies (add `-i` for the status line). When we ran them: `201` with `"balanceAfter":"125.00"`; `400` `application/problem+json` with `"errors":[{"field":"amount","message":"must be greater than or equal to 0.01"}]`; and `201` with `"amount":"25.50"`, `"balanceAfter":"150.50"`. Jackson binds a number into `BigDecimal` too: the contract's `type: string` shapes the generated code, it is not a wire check. Restart the backend to get Alice back to 100.00.
:::

## Your task

:::recipe
Work in `apps/ledger-api`. The start tag added `ledger-app/src/test/java/dev/ledger/ContractConformanceTest.java` (tag `lesson-25`); it fails to compile until `ledger-app` depends on `ledger-contract`.

1. **Parent `pom.xml`**: in `<dependencyManagement>`, after `ledger-core`, add `dev.ledger:ledger-contract` with `<version>${project.version}</version>`.
2. **`ledger-app/pom.xml`**: add `dev.ledger:ledger-contract` (no version) right after the `ledger-core` dependency.
3. **`libs/api-contract/openapi/ledger-api.yaml`** (from the workspace root):
   - `Money`: delete the `pattern` line.
   - `OpenAccountRequest.ownerName`: add `pattern: '^.*\S.*$'` after `maxLength: 120`.
   - `OpenAccountRequest.openingBalance`, `DepositRequest.amount`, `TransferRequest.amount`: replace `$ref: '#/components/schemas/Money'` with an inline schema (shown in block style, indented under the property; if you wrote the property in flow style, `amount: { $ref: … }`, expand it to block style first):
```yaml
          type: string
          format: number
          minimum: 0.01         # use minimum: 0 for openingBalance
          example: "25.00"
```
   - `listTransactions` parameter `size`: delete `maximum: 100`.
4. Create **`ledger-app/src/main/java/dev/ledger/web/ApiMapper.java`** as above, plus the three methods named in its last comment: `toApi(TransferResult r)` copies the seven fields into `new Transfer()`; `toApiPage(Page<…Transaction> page)` builds `new TransactionPage().content(…map(ApiMapper::toApi)…).page(new PageMeta().number(…).size(…).totalElements(…).totalPages(…))`; `toApi(LedgerProperties p)` builds `new BankInfo().bankName(p.bankName()).currency(p.currency()).dailyTransferLimit(p.limits().dailyTransfer())`.
5. Rewrite the controllers: remove class-level `@RequestMapping` and every `@…Mapping`, `@PathVariable`, `@RequestParam`, `@RequestBody`, `@Valid`; add `implements` and `@Override`; return `ResponseEntity`:
   - `AccountController implements AccountsApi`: exactly as shown above.
   - `BankController implements BankApi`: `getBankInfo()` → `ResponseEntity.ok(ApiMapper.toApi(properties))`.
   - `TransferController implements TransfersApi`: `transfer(TransferRequest request)` → `201` with `ApiMapper.toApi(result)`, using `request.getFromAccountId()`, `getToAccountId()`, `getAmount()`.
   - `TransactionController implements TransactionsApi`: `listTransactions(Long id, Integer page, Integer size, Instant from, Instant to)` keeps the `PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE))` cap and returns `ResponseEntity.ok(ApiMapper.toApiPage(…))`.
6. Delete the eight records, then fix any import the compiler reports:
```bash
cd ledger-app/src/main/java/dev/ledger
git rm account/AccountResponse.java account/OpenAccountRequest.java account/DepositRequest.java \
       bank/BankInfoResponse.java transaction/TransactionResponse.java transaction/PageResponse.java \
       transfer/TransferRequest.java transfer/TransferResponse.java
cd -
```
7. Run `./mvnw -B test -Dgroups=lesson-25,lesson-04,lesson-06,lesson-11,lesson-12,lesson-14 -Dsurefire.failIfNoSpecifiedTests=false`, then press **Check my work** (or `npm run check -- 25 --repo practice`).
:::

Checked: step 7 on the answer key → `Tests run: 3, Failures: 0` in `ledger-core`, `Tests run: 28, Failures: 0, Errors: 0, Skipped: 0` in `ledger-app`, `BUILD SUCCESS`; `surefire-ran.mjs` → `31 test(s) in 10 class(es) ran`. **Check my work** runs that command, then a script that requires the dependency, `implements` and `@Override` on all four controllers, no class-level `@RequestMapping` and no `@GetMapping`/`@PostMapping`, none of the eight records, `ApiMapper`, and the five YAML fixes from the table.

:::answers
1. The controller tests assert JSON only: they send a request body as a string and read fields out of the response. They never name a request or response class, so swapping the records for generated models with the same JSON shape changed nothing they look at.
2. The contract. `Money`'s `pattern` became `@Pattern` on a `BigDecimal` getter; it compiles because annotations are not type-checked against their validator, and Bean Validation has no `@Pattern` validator for `BigDecimal`, so the first request with that body throws HV000030. Every rule in the contract must be one Java can enforce; the fix is `minimum: 0.01` inline, which becomes `@DecimalMin`.
3. The old message was written by a person on the record's `@DecimalMin(…, message = …)`. The generated `@DecimalMin(value = "0.01")` has no message, so Hibernate Validator's default appears, and lesson 06's handler copies whichever message it receives.

*Once the contract writes your annotations, every rule in it must be one the generated Java can actually enforce.*
:::

## Takeaways

1. `implements AccountsApi` moves paths, verbs and parameter binding into generated code; `skipDefaultInterface` turns a renamed or missing operation into a compile error in exactly one controller.
2. Each contract keyword becomes an annotation on a generated getter (`required` → `@NotNull`, `minimum` → `@DecimalMin`, `pattern` → `@Pattern`), so the contract may only contain rules Java can enforce, and only a test that sends a real request proves it.
3. Keep generated models at the edge: controllers and `ApiMapper` import them, services and entities never do, so a contract change lands in the controller (request fields) or the mapper (response fields).

## Suggested reading

- [Spring MVC — @RequestBody](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html): how the body is deserialised and how `@Valid` turns failures into a 400.
- [Spring MVC — validation](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html): method validation and the AOP proxy that `@Validated` creates.
- [Spring MVC — handler methods](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods.html): the argument and return types a controller method may use, including `ResponseEntity`.
- [openapi-generator — spring generator](https://openapi-generator.tech/docs/generators/spring): `interfaceOnly`, `skipDefaultInterface` and `useBeanValidation`, the three options this lesson relies on.
- [OpenAPI Specification 3.0.3 — Schema Object](https://spec.openapis.org/oas/v3.0.3): `minimum`, `pattern`, `minLength`, the keywords that became annotations.
