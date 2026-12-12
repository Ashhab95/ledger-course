---
id: "25"
slug: "25-implement-the-contract"
title: "Implementing the contract"
phase: 4
minutes: 75
concepts:
  - { name: "openapi-generator — spring generator (interfaceOnly)", url: "https://openapi-generator.tech/docs/generators/spring" }
  - { name: "Spring MVC — handler methods", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods.html" }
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
figures: 2
---

## The one thing to remember

`AccountController implements AccountsApi`. That one clause moves every path, HTTP method, `@PathVariable`, `@RequestBody` and `@Valid` out of your controller and into generated code, and it hands enforcement to `javac`: rename an operation in the YAML and the controller stops compiling. The hand-written request and response records disappear; the generated models in `dev.ledger.api.model` replace them, and one small class, `ApiMapper`, translates domain objects into those models. The surprise of this lesson is that **the generated code also exposed three mistakes in the contract**, and you fix them in the YAML, not in Java.

:::keyidea
**Every rule in the contract becomes an annotation in Java, so the contract must only say things Java can enforce.** A `pattern` on a decimal, a `maximum` the server meant to cap silently: each one turned into real, failing behaviour the moment the generated models went live.
:::

## Questions this lesson answers

1. What is left in a controller once the generated interface owns the mappings?
2. How does the same `Money` schema become `BigDecimal` in `Account.java` and `string` in `account.ts`?
3. Why did the contract need `minimum`, a `pattern` on `ownerName`, *no* `pattern` on `Money`, and no `maximum` on `size`?
4. Why does `ContractConformanceTest` look "through" the controller bean before checking `@RestController`?

## Controllers implement the generated interfaces

*Who declares the endpoint now, and who handles it?*

:::intuition
**Head office prints each teller's duty card; the teller only performs the duties.** `AccountsApi` is the card: "POST `/api/accounts/{id}/deposits`, body `DepositRequest`, answer `Transaction`". `AccountController` signs it (`implements`) and does the work. When head office reprints the card with a new duty, a teller who has not learned it fails the morning check (compilation), long before a customer walks in.
:::

What happens, step by step, when `./mvnw -pl ledger-app -am test` runs after a contract change:

1. `ledger-contract` regenerates `AccountsApi` at `generate-sources` (lesson 24).
2. `ledger-app` now depends on `ledger-contract`, so it compiles against the fresh interface.
3. Spring MVC finds the mappings by reading the annotations **on the interface method** that `getAccount` overrides. The controller has none of its own.
4. If the interface gained or renamed a method, step 2 already failed.

```diagram
{
  "figure": "4.6",
  "caption": "The controller implements the generated interface, so a renamed operation breaks the build instead of the API.",
  "look": "Look at the red column: nothing in it ever reaches a running server. The mismatch is caught by javac, two steps after the YAML edit.",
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

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java`** (after)
```java
@RestController                                      // ← still a bean Spring MVC scans; no @RequestMapping on the class
public class AccountController implements AccountsApi {

  private final AccountService accountService;

  public AccountController(AccountService accountService) {
    this.accountService = accountService;
  }

  @Override                                          // ← compile error if the contract drops or renames listAccounts
  public ResponseEntity<List<Account>> listAccounts() {   // ← Account is dev.ledger.api.model.Account (generated)
    return ResponseEntity.ok(accountService.listAccounts().stream().map(ApiMapper::toApi).toList());
  }

  @Override
  public ResponseEntity<Account> getAccount(Long id) {    // ← no @PathVariable here: it is on the interface
    return ResponseEntity.ok(ApiMapper.toApi(accountService.getAccount(id)));
  }

  @Override
  public ResponseEntity<Account> openAccount(OpenAccountRequest request) {   // ← @Valid @RequestBody inherited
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

What stays in the controller: calling the service, choosing the status (`201`, `Location`), mapping to API models. What left: paths, verbs, parameter binding, `@Valid`. Records become JavaBeans, so `request.amount()` becomes `request.getAmount()`.

Checked: renaming `getAccount` to `fetchAccount` in the YAML and running `./mvnw -pl ledger-app -am compile` gives `AccountController.java:[22,8] … is not abstract and does not override abstract method fetchAccount(java.lang.Long) in dev.ledger.api.AccountsApi` and `[35,3] method does not override or implement a method from a supertype` (the `@Override` on the old method).

:::gotcha
**Delete the old `@RequestMapping("/api/accounts")` on the class.** The generated methods already carry the full path (`/api/accounts/{id}/deposits`); a class-level prefix would be added in front of it and every URL would become `/api/accounts/api/accounts/…`. Likewise remove `@GetMapping`/`@PostMapping` from the overriding methods: Spring inherits the interface's mapping, and the check rejects them.
:::

## Reading the generated models: one schema, two languages

*How exactly does `Money` turn into a Java type and a TypeScript type?*

:::intuition
**One blueprint, two workshops with different tools.** The Java workshop can enforce rules at the door (Bean Validation), so the blueprint's rules become annotations. The TypeScript workshop only checks shapes at compile time, so the same rules simply vanish and only the shape survives.
:::

Each generator reads the schema, picks a type from its own mapping table, and turns keywords into whatever its language can express. Python comparison: the Java side is a Pydantic model with `Field(ge=0.01)` constraints; the TypeScript side is a `TypedDict`.

| Schema keyword | Java (`spring`) | TypeScript (`typescript-angular`, lesson 26) |
|---|---|---|
| `type: string, format: number` | `BigDecimal` | `string` |
| `type: string, format: date-time` | `Instant` (Ledger's `typeMappings`) | `string` |
| `type: integer, format: int64` | `Long` | `number` |
| in `required` | `@NotNull` on the getter | property without `?` |
| `readOnly: true` | no `@NotNull` | `readonly` |
| `minimum: 0.01` on string/number | `@DecimalMin(value = "0.01")` | nothing |
| `pattern`, `minLength`/`maxLength` | `@Pattern(regexp = …)`, `@Size(min, max)` | nothing |
| `enum` | Java `enum` with `@JsonValue`/`@JsonCreator` | `const` object + union type |
| `$ref` to an object schema | field of the generated class, with `@Valid` | `import` of the generated interface |
| `$ref` to `Money` (not an object) | inlined: no `Money` class exists | inlined: no `Money` type exists |

```diagram
{
  "figure": "4.7",
  "caption": "The same Money property becomes a BigDecimal with validation in Java and a plain string in TypeScript.",
  "look": "Look at the bottom of each column: Java enforces rules at runtime, TypeScript keeps only the shape. The minimum: 0.01 on a deposit becomes @DecimalMin in DepositRequest.java and nothing at all in deposit-request.ts.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "build", "label": "contract" },
    { "role": "backend", "label": "generated Java" },
    { "role": "frontend", "label": "generated TypeScript" }
  ],
  "left": { "title": "Account.java (spring)", "spec": { "type": "stack", "layers": [
    { "label": "balance: $ref Money", "sub": "string · format number", "role": "build", "mono": true },
    { "label": "private BigDecimal balance", "role": "backend", "mono": true },
    { "label": "@NotNull @Valid", "sub": "from required", "role": "backend", "mono": true },
    { "label": "MoneySerializer", "sub": "writes \"100.00\" (lesson 11)", "role": "backend", "mono": true }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ] } },
  "right": { "title": "account.ts (typescript-angular)", "spec": { "type": "stack", "layers": [
    { "label": "balance: $ref Money", "sub": "string · format number", "role": "build", "mono": true },
    { "label": "balance: string", "role": "frontend", "mono": true },
    { "label": "no ? on the property", "sub": "from required", "role": "frontend", "mono": true },
    { "label": "no runtime checks", "sub": "shape only, at compile time", "role": "frontend" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ] } },
  "verdict": "Same wire value \"100.00\"; each tier gets its own idiomatic type."
}
```

**`ledger-contract/target/…/dev/ledger/api/model/Account.java`** (generated, getters only)
```java
public class Account {
  private Long id;
  private String ownerName;
  private BigDecimal balance;                          // ← Money (string/number) → BigDecimal
  @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
  private Instant openedAt;                            // ← date-time → Instant (typeMappings)

  @JsonProperty("id")      public Long getId() { … }                         // ← readOnly: no @NotNull
  @NotNull @JsonProperty("ownerName") public String getOwnerName() { … }     // ← required
  @NotNull @Valid @JsonProperty("balance") public BigDecimal getBalance() { … }
  @NotNull @Valid @JsonProperty("openedAt") public Instant getOpenedAt() { … }
  // + constructors, fluent setters (balance(…)), equals, hashCode, toString
}
```

**`libs/api-client/src/generated/model/account.ts`** (generated in lesson 26, same contract)
```ts
export interface Account {
    readonly id: number;        // ← readOnly → readonly; int64 → number
    ownerName: string;          // ← required → no "?"
    /** A decimal amount as a string with two decimals ("100.00"). … */
    balance: string;            // ← Money → string; the schema's description becomes a doc comment
    openedAt: string;           // ← date-time stays a string (no Date conversion)
}
```

## The contract fixes the generated code forced

*Why did the YAML change in a lesson about Java?*

Before this lesson the hand-written records carried the validation (`@NotBlank`, `@DecimalMin("0.01")`). Deleting them means the **contract** must now carry the same rules, and every rule must make sense as a Java annotation:

| Contract before | Generated | What went wrong | Contract after |
|---|---|---|---|
| `Money` with `pattern: '^-?\d+\.\d{2}$'` | `@Pattern` on `BigDecimal` | runtime `UnexpectedTypeException` on every request body using Money | no `pattern` on `Money` |
| `DepositRequest.amount`, `TransferRequest.amount`: `$ref Money` | `@NotNull` only | zero and negative amounts accepted | inline `string`/`number` with `minimum: 0.01` → `@DecimalMin("0.01")` |
| `openingBalance`: `$ref Money` | `@NotNull` only | negative opening balance accepted | inline, `minimum: 0` → `@DecimalMin("0")` |
| `ownerName`: `minLength: 1` | `@Size(min = 1, max = 120)` | `"   "` passes (the old `@NotBlank` rejected it) | add `pattern: '^.*\S.*$'` → `@Pattern` on a `String` |
| `size`: `maximum: 100` | `@Max(100)` on the parameter | `size=5000` became a 400; lesson 14 caps it at 100 instead | no `maximum`; the controller caps |

Checked, with Money's `pattern` put back and `DepositRequest.amount` pointing at `Money` again: all three `DepositControllerTest` tests fail with `UnexpectedTypeException: HV000030: No validator could be found for constraint 'jakarta.validation.constraints.Pattern' validating type 'java.math.BigDecimal'. Check configuration for 'amount'`.

:::gotcha
**`@Pattern` compiles on any type but only validates `CharSequence`.** javac is happy, the app starts, and the first request with a body fails with a 500. The OpenAPI document was valid, the Java compiled: only a test that sends a real request finds it. This is why the check reruns lessons 04, 06, 11, 12 and 14's controller tests, and why they assert JSON only: they never construct a DTO, so they survived the swap unchanged.
:::

## Domain → API: the mapper

*Why not return the JPA entity, or put the generated model in the service?*

The entity `dev.ledger.account.Account` and the model `dev.ledger.api.model.Account` share a simple name and look alike today. They change for different reasons: the entity when the database changes, the model when the contract changes. `ApiMapper` is the only class that imports both, so each side can move without dragging the other.

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiMapper.java`** (excerpt)
```java
public final class ApiMapper {                          // ← static helpers, no state, no bean
  private ApiMapper() {}

  public static Account toApi(dev.ledger.account.Account account) {  // ← entity in, generated model out
    return new Account()                                // ← fluent setters from the generator
        .id(account.getId())
        .ownerName(account.getOwnerName())
        .balance(account.getBalance())                  // ← BigDecimal → BigDecimal: no conversion
        .openedAt(account.getOpenedAt());               // ← Instant → Instant, thanks to typeMappings
  }

  public static Transaction toApi(dev.ledger.transaction.Transaction tx) {
    return new Transaction()
        .id(tx.getId())
        .accountId(tx.getAccountId())
        .type(TransactionType.fromValue(tx.getType().name()))   // ← domain enum → generated enum, by name
        .amount(tx.getAmount())
        .balanceAfter(tx.getBalanceAfter())
        .occurredAt(tx.getOccurredAt())
        .reference(tx.getReference());
  }
  // toApi(TransferResult) → Transfer · toApiPage(Page<Transaction>) → TransactionPage + PageMeta · toApi(LedgerProperties) → BankInfo
}
```

## The proxy you did not ask for

*Why can't the test just check `bean.getClass().isAnnotationPresent(RestController.class)`?*

Every generated interface is annotated `@Validated` (it needs method validation for `@Min` on query parameters). A `@Validated` bean gets Spring's method-validation advice, applied through an **AOP proxy**: Spring creates a runtime subclass of your controller (CGLIB) and registers that subclass as the bean.

:::jargon AOP proxy, CGLIB
An **AOP proxy** is an object Spring puts in front of your bean to run extra logic (validation, transactions in lesson 11) around each call. **CGLIB** is the library that builds it as a generated *subclass* of your class at runtime. `@RestController` is not `@Inherited`, so the subclass does not carry it.
:::

Checked: `context.getBean(AccountsApi.class).getClass()` is `dev.ledger.account.AccountController$$SpringCGLIB$$0`, and `isAnnotationPresent(RestController.class)` on it is `false`. So the start tag's `ContractConformanceTest` asks, for each of the four interfaces, for exactly one bean and unwraps it with `AopUtils.getTargetClass(controller)` before checking the annotation.

:::docs https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html
"If a controller has a class level `@Validated`, then method validation is applied through an AOP proxy."
:::

## Your task

:::recipe
Work in `apps/ledger-api`. The start tag added `ledger-app/src/test/java/dev/ledger/ContractConformanceTest.java` (tag `lesson-25`).

1. **Parent `pom.xml`**: in `<dependencyManagement>`, after `ledger-core`, add `dev.ledger:ledger-contract` with `<version>${project.version}</version>`.
2. **`ledger-app/pom.xml`**: add `dev.ledger:ledger-contract` (no version) right after the `ledger-core` dependency.
3. **`libs/api-contract/openapi/ledger-api.yaml`** (from the workspace root):
   - `Money`: delete the `pattern` line.
   - `OpenAccountRequest.ownerName`: add `pattern: '^.*\S.*$'` after `maxLength: 120`.
   - `OpenAccountRequest.openingBalance`, `DepositRequest.amount`, `TransferRequest.amount`: replace `$ref: '#/components/schemas/Money'` with an inline schema:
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
7. Run `./mvnw -q -B test -Dgroups=lesson-25,lesson-04,lesson-06,lesson-11,lesson-12,lesson-14 -Dsurefire.failIfNoSpecifiedTests=false`, then press **Check my work**.
:::

Checked: step 7 on the answer key → `Tests run: 28, Failures: 0, Errors: 0, Skipped: 0` in `ledger-app` (including `ContractConformanceTest`, `ApiErrorsTest`, `AccountControllerTest`, `DepositControllerTest`, `TransferControllerTest`, `TransactionControllerTest`) and `BUILD SUCCESS`; `surefire-ran.mjs` → `31 test(s) in 10 class(es) ran`.

What **Check my work** runs:

- **ContractConformanceTest passes and every earlier controller test still passes**: the command in step 7, then `surefire-ran.mjs` requires at least 5 test classes to have run.
- **Controllers implement the generated interfaces, hand-written DTOs are gone, the contract carries the validation rules the DTOs used to**: `ledger-app` depends on `ledger-contract`; each of the four controllers `implements` its interface, has no class-level `@RequestMapping`, no `@GetMapping`/`@PostMapping`, and uses `@Override`; none of the eight records exists; `ApiMapper` exists; and the YAML has no `pattern` on `Money`, a `pattern` on `ownerName`, `minimum: 0` on `openingBalance`, `minimum: 0.01` on both `amount`s (inline string/number), and no `maximum` on `size`.

## Where this fits

The backend now has no hand-written API types. Lesson 26 does the same for Angular: generate `account.ts` and `AccountsService` from this exact YAML, as a cached Nx target. Lesson 27 then serves the contract in Swagger UI and adds a test that catches drift between it and what Spring really exposes.

## Answers to the opening questions

1. **Calling the service, choosing the status and headers, and mapping domain objects to API models.** Paths, verbs, parameter binding and `@Valid` live on the generated interface and are inherited.
2. **Each generator maps `string`/`number` with its own table**: `BigDecimal` with `@NotNull @Valid` in Java (serialised as `"100.00"` by lesson 11's `MoneySerializer`), plain `string` without `?` in TypeScript. `Money` itself produces no class in either language: it is inlined.
3. **Because each rule became an annotation.** `pattern` on `Money` became `@Pattern` on a `BigDecimal` (HV000030 at runtime); `minimum` replaces the deleted `@DecimalMin`; the `ownerName` pattern replaces `@NotBlank`; and `maximum` on `size` would have rejected what the server is meant to cap.
4. **The generated interfaces are `@Validated`, so each controller bean is a CGLIB subclass** (`AccountController$$SpringCGLIB$$0`) that does not carry `@RestController`. `AopUtils.getTargetClass` returns the class you wrote.
