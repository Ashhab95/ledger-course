---
id: "28"
slug: "28-implement-the-contract"
title: "Implementing the contract"
phase: 4
minutes: 95
format: 3
concepts:
  - { name: "Spring MVC — handler methods", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods.html" }
  - { name: "Spring MVC — @RequestBody", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html" }
  - { name: "openapi-generator — spring generator (interfaceOnly)", url: "https://openapi-generator.tech/docs/generators/spring" }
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
prereqs: ["27", "13", "07", "05"]
figures: 7
deferred:
  - { what: "the same master template printing the counter's slip pads: the generated Angular client, and the same renamed field breaking the browser's build", where: "lesson 29" }
  - { what: "an operation under a brand-new tag, which no controller is forced to implement, and the test that compares the running server with the contract", where: "lesson 30" }
  - { what: "the login operation and the controller that implements its printed checklist (`AuthController implements AuthApi`)", where: "lesson 32" }
---

After lesson 27, every build of the server turns Ledger's contract into Java: in the module `ledger-contract`, the print shop writes a checklist for every window clerk (`AccountsApi` and three siblings) and a Java shape for every slip (`DepositRequest`, `Account` and ten more). Nobody uses the printed Java yet. Alice's 25.00 deposit still reaches the server through the controller and the hand-made request record that lessons 05 and 13 wrote, so the contract and the server can say different things and nothing notices. This lesson connects them. Each controller signs up to its printed checklist, the hand-made records are thrown away in favour of the printed ones, and one small class translates between the bank's own objects and the printed shapes. After it, a change to the contract that the server does not follow stops the build with a compile error, in the one file that has to change.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "app",
  "builtThrough": "28",
  "figure": "28.1",
  "caption": "This lesson works in `ledger-app`, the module with the window clerks, and makes it use the Java that lesson 27 printed into `ledger-contract`.",
  "look": "Look at the right-hand column: the contract in the middle prints `ledger-contract`, and the crimson `ledger-app` is where the clerks live. Until this lesson those two boxes never touched; the browser side on the left (dashed) is lesson 29."
}
```

Figure 28.1 is the workspace map from lesson 08: where each part of Ledger lives on disk. The contract file sits in the middle of the workspace because both sides are printed from it. Lessons 26 and 27 built the middle and the right-hand box under it; this lesson is about the crimson `ledger-app` below that, and the `implements` line that joins it to the printed Java.

## The checklist nobody signs

Lesson 26 gave the bank a printed slip form: one master template, `libs/api-contract/openapi/ledger-api.yaml`, that says which slips exist, which fields each one has, and what the reply looks like. Lesson 27 opened a print shop beside the server. On every build it reads the template and prints Java into `ledger-contract`: for each group of slips, a checklist that names every slip a window must handle (an **interface** such as `AccountsApi`), and for each slip, a class with exactly the template's fields (`DepositRequest`, with one field, `amount`).

The window clerk who actually takes Alice's deposit is still `AccountController` in `ledger-app`, written in lesson 05 and extended in lesson 14. It reads the deposit slip into its own record, `dev.ledger.account.DepositRequest`, a hand-made copy of the same form. Two copies of one form, kept equal by nobody: that is the situation lesson 26 set out to end, and it has not ended yet.

You can watch it not end. In the start state of this lesson, rename the deposit's field in the contract from `amount` to `value` (in its `required` line too), then build the server:

```terminal
$ ./mvnw -pl ledger-app -am compile
[INFO] Ledger API (parent) ................................ SUCCESS [  0.113 s]
[INFO] Ledger Core ........................................ SUCCESS [  0.702 s]
[INFO] Ledger App ......................................... SUCCESS [  0.268 s]
[INFO] BUILD SUCCESS
```

Look at the module list. `ledger-contract` is not in it: `-am` builds the modules that `ledger-app` needs (lesson 08), and `ledger-app` does not need the printed Java at all, so Maven did not even print it. A full `./mvnw compile` does print it, and the print shop dutifully writes a new `getValue()` into the generated `DepositRequest.java`; the build is still green, because no class anywhere calls `getValue()` or `getAmount()` on that class. The contract now promises a field called `value`, the running server still reads `amount`, and the first person to find out would be a customer whose deposit is refused. Undo the rename before you go on (`git checkout -- libs/api-contract`).

```diagram
{
  "figure": "28.2",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "Before this lesson the printed checklist and the clerk's own copy live side by side with no line between them; after it, the clerk implements the printed checklist and the hand-made copy is gone.",
  "look": "Look at panel (a): nothing connects `AccountController` to anything printed from the contract, so no edit of the contract can ever reach it. Panel (b) adds one line, the crimson `implements`, and that line is the whole lesson.",
  "legend": [
    { "role": "build", "label": "the contract (template)" },
    { "role": "backend", "label": "server Java, printed or hand-written" },
    { "line": "dashed", "label": "printed from" },
    { "box": "dashed", "label": "deleted" }
  ],
  "panels": [
    { "title": "(a) the start of this lesson", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "i", "label": "AccountsApi", "sub": "DepositRequest (printed)", "role": "backend", "mono": true, "x": 220, "y": 0, "w": 170, "h": 44 },
        { "id": "c", "label": "AccountController", "sub": "own record DepositRequest", "role": "backend", "mono": true, "x": 220, "y": 104, "w": 170, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "i", "label": "lesson 27", "style": "dashed" } ] } },
    { "title": "(b) the end of this lesson", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "i", "label": "AccountsApi", "sub": "DepositRequest (printed)", "role": "backend", "mono": true, "x": 220, "y": 0, "w": 170, "h": 44 },
        { "id": "c", "label": "AccountController", "sub": "uses the printed classes", "role": "backend", "mono": true, "x": 220, "y": 104, "w": 170, "h": 44 },
        { "id": "r", "label": "old record", "sub": "deleted", "role": "backend", "dashed": true, "x": 420, "y": 104, "w": 100, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "i", "label": "lesson 27", "style": "dashed" }, { "from": "c", "to": "i", "label": "implements", "style": "accent" } ] } }
  ]
}
```

## Signing the checklist: `implements`

Picture the bank's head office handing each window clerk a printed checklist: "you handle these slips: a deposit, with an account number in the address and an amount on the slip; you answer each with a transaction record". The clerk signs it. From then on, every morning before the doors open, someone walks down the row of windows and checks each clerk against the checklist they signed. If head office reprinted the checklist overnight with a new line, a clerk who has not learned the new line fails the morning check, and the branch does not open. Nobody waits for a customer to discover the gap.

In Java the checklist is an interface, signing it is `implements`, and the morning check is the compiler. You know the rule from school Java: a class that says `implements AccountsApi` must provide a method for every abstract method the interface declares, with the same name and parameter types, or the class does not compile. Every method of the printed interfaces is abstract, with no default body to fall back on (lesson 27 configured the print shop that way; the option is called `skipDefaultInterface`, and you can look it up when you need it). So the compiler will insist that `AccountController` has a `deposit` method exactly as the contract describes it.

Here is the deposit line of the printed checklist, as the print shop wrote it into `AccountsApi.java`. You saw it in lesson 27:

```java
// ledger-contract/target/generated-sources/…/dev/ledger/api/AccountsApi.java (printed; excerpt)
@RequestMapping(                                            // the sorting-rack line from lesson 05
    method = RequestMethod.POST,
    value = AccountsApi.PATH_DEPOSIT,                       // "/api/accounts/{id}/deposits"
    produces = { "application/json", "application/problem+json" },
    consumes = { "application/json" }
)
ResponseEntity<Transaction> deposit(                        // operationId: deposit
     @PathVariable("id") Long id,
     @Valid @RequestBody DepositRequest depositRequest      // the printed DepositRequest
);
```

Everything you wrote by hand on lesson 14's deposit method is already on the printed line: the verb and the path (lesson 05's sorting rack), the account number taken from the address (`@PathVariable`), the body read into an object (`@RequestBody`), and "check the slip before you call me" (`@Valid`, lesson 07). Spring MVC reads those annotations from the interface method that a controller method overrides, so the clerk no longer repeats them. What is left in the clerk's own class is the part that was always Ledger's: ask the officer to do the work, choose the reply's status, and put the answer on the reply slip.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java
@RestController                                              // still a clerk Spring hires; no path on the class
public class AccountController implements AccountsApi {     // signs the printed checklist

  private final AccountService accountService;

  public AccountController(AccountService accountService) {
    this.accountService = accountService;
  }

  @Override
  public ResponseEntity<List<Account>> listAccounts() {      // Account = the printed dev.ledger.api.model.Account
    return ResponseEntity.ok(accountService.listAccounts().stream().map(ApiMapper::toApi).toList());
  }

  @Override
  public ResponseEntity<Account> getAccount(Long id) {       // no @PathVariable here: it is on the interface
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

(The package line, the imports and the class comment are left out; your task has the whole file.) Each method still returns a `ResponseEntity`, lesson 05's reply slip with its status, and `ApiMapper` is a small class you write in this lesson that copies the bank's own objects onto printed reply slips; it gets its own section below. Three things changed, and each is small.

- **The class signs the checklist.** `implements AccountsApi` is the signature, and `@Override` on each method says "this is my answer to a line of the checklist". If a method marked `@Override` matches no line, the compiler refuses it, which is how a renamed operation becomes an error instead of an orphaned method.
- **The mapping annotations are gone.** No `@RequestMapping("/api/accounts")` on the class, no `@PostMapping` or `@PathVariable` on the methods: they are inherited from the printed interface.
- **The slips are the printed classes.** `DepositRequest`, `Account` and `Transaction` here are the classes in the package `dev.ledger.api.model`, printed from the template. A printed class gives its fields the classic Java getter, so lesson 14's `request.amount()` (a record's accessor) is now `request.getAmount()`.

The method names come from the contract too. Lesson 05 called the clerk's methods `list`, `get`, `open`; the contract's `operationId`s, chosen in lesson 26, are `listAccounts`, `getAccount`, `openAccount`, and those are the names on the printed checklist. Lesson 05 parked "generated request and response classes replacing the hand-written records" for this lesson; here they are, and the eight records lessons 05 to 17 wrote are deleted in your task.

```diagram
{
  "figure": "28.3",
  "type": "compare",
  "width": 520,
  "caption": "Before, the deposit method declared its own path, verb and parameter rules; after, it inherits all of them from the printed checklist and keeps only the call to the officer.",
  "look": "Look at the bottom box of each side: the line that calls `accountService.deposit(…)` is the same on both. Everything above it moved out of your hands and into the printed interface.",
  "legend": [
    { "role": "backend", "label": "server Java, printed or hand-written" }
  ],
  "left": { "title": "lesson 14", "spec": { "type": "stack", "layers": [
    { "label": "@PostMapping(\"/{id}/deposits\")", "role": "backend", "mono": true },
    { "label": "@PathVariable · @RequestBody", "sub": "@Valid · own record", "role": "backend", "mono": true },
    { "label": "accountService.deposit(…)", "role": "backend", "mono": true }
  ] } },
  "right": { "title": "lesson 28", "spec": { "type": "stack", "layers": [
    { "label": "AccountsApi.deposit(…)", "sub": "printed: path, verb, @Valid @RequestBody", "role": "backend", "mono": true },
    { "label": "@Override deposit(…)", "sub": "implements AccountsApi", "role": "backend", "mono": true, "accent": true },
    { "label": "accountService.deposit(…)", "role": "backend", "mono": true }
  ], "arrows": [ { "from": 1, "to": 0, "label": "inherits" } ] } },
  "verdict": "The window is declared once, in printed code; the clerk only does the work."
}
```

:::trap A class-level path is not harmless any more
The old controller had `@RequestMapping("/api/accounts")` on the class and short paths on its methods. The printed methods carry the full path, `/api/accounts/{id}/deposits`, so a leftover class-level path is put in front of it and every address becomes `/api/accounts/api/accounts/…`, which answers 404. Delete the class-level `@RequestMapping` and every `@GetMapping` or `@PostMapping` on the overriding methods; the lesson's check refuses both. An assistant converting a controller for you will often keep them out of habit, so this is the first thing to look for in its answer.
:::

## A changed contract now stops the build

Now repeat the experiment from the start of the lesson on the finished code. Rename the deposit's `amount` to `value` in the contract and build:

```terminal
$ ./mvnw -pl ledger-app -am compile
[ERROR] …/AccountController.java:[49,109] cannot find symbol
[ERROR]   symbol:   method getAmount()
[ERROR]   location: variable request of type dev.ledger.api.model.DepositRequest
[INFO] BUILD FAILURE
```

This time `ledger-contract` is in the build, because `ledger-app` now needs it. The print shop printed a `DepositRequest` with `getValue()` and no `getAmount()`, and line 49 of the controller, the deposit method, still asks for the amount. The morning check failed: the build stops, and the message names the file, the line and the column where the clerk's work no longer matches the checklist.

Renaming a whole operation fails the same way, at the class. When we changed `operationId: getAccount` to `fetchAccount`, the compiler reported `AccountController.java:[22,8] … is not abstract and does not override abstract method fetchAccount(java.lang.Long) in dev.ledger.api.AccountsApi` (the checklist has a line the clerk does not handle) and `[35,3] method does not override or implement a method from a supertype` (the clerk's `@Override` on `getAccount` now answers a line that no longer exists).

```diagram
{
  "figure": "28.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "One renamed field travels from the contract through the print shop into the controller, and the compiler stops the build at the one line that disagrees.",
  "look": "Look at the only box that changes between the panels besides the contract: the printed getter. The controller's line is identical in (a) and (b); it is the checklist under it that moved, and the crimson arrow is the compiler noticing.",
  "legend": [
    { "role": "build", "label": "the contract" },
    { "role": "backend", "label": "server Java, printed or hand-written" },
    { "role": "failure", "label": "compile error" },
    { "line": "dashed", "label": "printed from" }
  ],
  "panels": [
    { "title": "(a) the contract says amount", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "amount", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "g", "label": "getAmount()", "sub": "printed DepositRequest", "role": "backend", "mono": true, "x": 220, "y": 0, "w": 180, "h": 44 },
        { "id": "c", "label": "request.getAmount()", "sub": "AccountController:49", "role": "backend", "mono": true, "x": 220, "y": 104, "w": 180, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "g", "label": "prints", "style": "dashed" }, { "from": "c", "to": "g", "label": "calls", "style": "muted" } ] } },
    { "title": "(b) the contract says value", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "value", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "g", "label": "getValue()", "sub": "printed DepositRequest", "role": "backend", "mono": true, "x": 220, "y": 0, "w": 180, "h": 44 },
        { "id": "c", "label": "cannot find symbol", "sub": "AccountController:49", "role": "failure", "mono": true, "x": 220, "y": 104, "w": 180, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "g", "label": "prints", "style": "dashed" }, { "from": "c", "to": "g", "label": "getAmount()?", "style": "accent" } ] } }
  ]
}
```

:::keyidea Drift becomes a compile error, where the printed code meets yours
Once a controller implements its printed interface and uses the printed slips, the contract and the server can no longer disagree quietly. A change to the contract reprints the Java, and any line of hand-written code that still follows the old form fails to compile, before a single request is served. The error lands exactly where printed code meets hand-written code, so the error's file name tells you which piece of your work must follow the contract.
:::

Undo the rename (`git checkout -- libs/api-contract`) before you continue. A note on what the compiler cannot see: an operation added under a brand-new group of slips gets a brand-new printed checklist that nobody has signed, and an unsigned interface is legal Java. Lesson 30 builds the test that catches that case.

## Alice's deposit through the new classes

Follow one request through the finished server to see which classes are printed and which are yours. The deposit form sends `POST /api/accounts/1/deposits` with the body `{"amount":"25.00"}`.

:::worked Alice deposits 25.00
At each hand-off, which class holds the money, and who wrote that class?

**Solution.** One row per hand-off; the right column says whether the class came from the print shop.

| Step | What happens | The money is held in | Written by |
|---|---|---|---|
| 1 | the request arrives | the JSON text `"25.00"` | Alice's browser |
| 2 | Spring MVC reads the body into the parameter marked `@RequestBody` (lesson 05) | `DepositRequest.getAmount()`, a `BigDecimal` | printed |
| 3 | `@Valid` checks the slip against its rules (lesson 07) | same, passes | printed rules |
| 4 | `AccountController.deposit(1L, request)` | `request.getAmount()` | you |
| 5 | `AccountService.deposit(1L, 25.00)`: the officer adds it to Alice's 100.00 (lesson 13) | the entity `Transaction`, `balanceAfter` 125.00 | you |
| 6 | `ApiMapper.toApi(entity)` copies it onto a reply slip | `Transaction` in `dev.ledger.api.model` | printed class, your copying |
| 7 | lesson 14's money writer turns the reply into JSON | `"balanceAfter":"125.00"` | you |

When we ran it against the answer key, the reply was `201` with `{"id":1,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"125.00",…}`: byte for byte what lesson 14 produced. Only the classes at steps 2 and 6 changed.
:::

```diagram
{
  "figure": "28.5",
  "type": "stack",
  "width": 520,
  "caption": "Alice's deposit enters as a printed `DepositRequest` and leaves as a printed `Transaction`; the clerk, the officer and the mapper in between are Ledger's own code.",
  "look": "Look at the two layers marked (printed): they are the only places the printed classes appear. The officer in the middle (`AccountService`, in `ledger-core`) never sees a printed class at all.",
  "legend": [
    { "role": "frontend", "label": "on the wire" },
    { "role": "backend", "label": "server Java, printed or hand-written" }
  ],
  "layers": [
    { "id": "in", "label": "POST /api/accounts/1/deposits", "sub": "{\"amount\":\"25.00\"}", "role": "frontend", "mono": true },
    { "id": "req", "label": "DepositRequest (printed)", "sub": "BigDecimal amount · @NotNull @DecimalMin(\"0.01\")", "role": "backend", "mono": true },
    { "id": "ctrl", "label": "AccountController.deposit(1L, request)", "sub": "implements AccountsApi", "role": "backend", "mono": true, "accent": true },
    { "id": "svc", "label": "AccountService.deposit(1L, 25.00)", "sub": "ledger-core · returns the entity", "role": "backend", "mono": true },
    { "id": "map", "label": "ApiMapper.toApi(…)", "sub": "entity → printed model", "role": "backend", "mono": true },
    { "id": "out", "label": "Transaction (printed) → 201", "sub": "\"balanceAfter\":\"125.00\"", "role": "backend", "mono": true }
  ],
  "arrows": [
    { "from": "in", "to": "req", "label": "Spring reads the body" },
    { "from": "req", "to": "ctrl", "label": "@Valid passes" },
    { "from": "ctrl", "to": "svc", "label": "getAmount()", "mono": true },
    { "from": "svc", "to": "map", "label": "entity" },
    { "from": "map", "to": "out", "label": "to JSON" }
  ]
}
```

## Two objects called Account, and the desk that copies between them

Step 6 needs a word. After this lesson there are two classes called `Account` in the server, and two called `Transaction`.

- **The entity** `dev.ledger.account.Account`, in `ledger-core`, is the archivist's index card for one line of the ledger book (lesson 11). It changes when the book's layout changes.
- **The model** `dev.ledger.api.model.Account`, in `ledger-contract`, is the printed reply slip. It changes when the contract changes.

Today their fields happen to match. They change for different reasons, though, so neither is allowed into the other's world: the officer keeps working with index cards and never sees a printed slip, and the clerks never hand an index card across the counter. Between them sits one desk that copies a card onto a slip, the class `ApiMapper` in `ledger-app`, which you create in your task.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiMapper.java (excerpt)
public final class ApiMapper {                                // static helpers only: no state, not a Spring bean
  private ApiMapper() {}

  public static Account toApi(dev.ledger.account.Account account) {   // index card in, printed slip out
    return new Account()                                      // printed classes have chainable setters
        .id(account.getId())
        .ownerName(account.getOwnerName())
        .balance(account.getBalance())
        .openedAt(account.getOpenedAt());
  }

  public static Transaction toApi(dev.ledger.transaction.Transaction tx) {
    return new Transaction()
        .id(tx.getId())
        .accountId(tx.getAccountId())
        .type(TransactionType.fromValue(tx.getType().name())) // the bank's enum → the printed enum, by name
        .amount(tx.getAmount())
        .balanceAfter(tx.getBalanceAfter())
        .occurredAt(tx.getOccurredAt())
        .reference(tx.getReference());
  }
  // three more of the same shape: transfers, a page of history, the bank's settings
}
```

The printed classes have one convenience worth knowing when you read this: each field has a setter that returns the object itself, so `new Account().id(…).ownerName(…)` fills a slip in one chained expression. Where the entity's class name is the same as the printed one, the code spells the entity's full package name (`dev.ledger.account.Account`), because a Java file can import only one class per simple name.

```diagram
{
  "figure": "28.6",
  "type": "boxes",
  "width": 520,
  "caption": "`ApiMapper` is the only class that knows both the bank's index cards and the printed slips, so a change on either side lands in one known place.",
  "look": "Look at the missing line between the two top boxes: the entity never refers to the printed model, and `ledger-core` does not even depend on `ledger-contract`, so a contract change can never break the officer or the archivist.",
  "legend": [
    { "role": "backend", "label": "server Java, printed or hand-written" },
    { "line": "muted", "label": "imports" }
  ],
  "nodes": [
    { "id": "ent", "label": "dev.ledger.account.Account", "sub": "ledger-core · the index card", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44 },
    { "id": "mod", "label": "dev.ledger.api.model.Account", "sub": "ledger-contract · the printed slip", "role": "backend", "mono": true, "x": 290, "y": 0, "w": 230, "h": 44 },
    { "id": "map", "label": "ApiMapper", "sub": "ledger-app · dev.ledger.web", "role": "backend", "mono": true, "accent": true, "x": 175, "y": 116, "w": 170, "h": 44 }
  ],
  "edges": [
    { "from": "map", "to": "ent", "label": "reads", "style": "muted" },
    { "from": "map", "to": "mod", "label": "fills in", "style": "muted" }
  ]
}
```

:::keyidea Printed slips live only at the window
A printed class describes what travels over the wire, so it appears only where the wire is: in the controllers' method signatures and in `ApiMapper`. The officer, the archivist and the entities never import `dev.ledger.api`. A contract change therefore fails in at most two kinds of place: the controller, if a field the clerk reads from a request changed, and the mapper, if a field of a reply changed.
:::

:::yourturn Which file fails first?
On the finished code, make each change to `ledger-api.yaml` on its own, predict which file of `ledger-app` fails to compile (or whether any does), then run `./mvnw -pl ledger-app -am compile`. Revert each with `git checkout -- libs/api-contract` before the next. (a) Rename the `Account` property `balance` to `currentBalance`. (b) Rename the `TransferRequest` property `amount` to `value` (in its `required` list too). (c) Add a new required string property `memo` to `DepositRequest`.
---
(a) `ApiMapper.java:[26,9] cannot find symbol`, `symbol: method balance(java.math.BigDecimal)`, `location: class dev.ledger.api.model.Account`. Not the controller: only the mapper fills in an `Account` slip, and its `.balance(…)` setter no longer exists. That is the output we got.

(b) `TransferController.java`, at the line that calls `request.getAmount()`: `cannot find symbol`, `symbol: method getAmount()`, `location: variable request of type dev.ledger.api.model.TransferRequest`. It is the only class that reads a `TransferRequest`; a request field fails in the clerk that reads it. That is the output we got with the task's listing.

(c) Nothing fails: `BUILD SUCCESS`. The server only receives a `DepositRequest`; no Java code in Ledger builds one, so a new field breaks no line. It breaks the requests instead. When we ran lesson 14's tests (`./mvnw -pl ledger-app -am test -Dgroups=lesson-14`), two of the three deposit tests failed with a 400 where they expected a 201 or a 404 (`expected: 201 but was: 400`), because every deposit without a `memo` is now an invalid slip. The third already expects a 400 for a zero amount, and the eight money tests in the same group send no deposit, so they passed: eleven tests ran and two failed. The compiler protects you where your code builds or reads a printed class; lesson 29 shows that the browser's compiler catches (c), because the browser is the side that builds the request.
:::

## The contract now writes the rules too

Deleting the eight records deletes something easy to miss: their validation. Lesson 07 put the rules on the records by hand (`@NotBlank` on the owner's name, `@DecimalMin("0.01")` on the deposit amount). From now on the only place those rules come from is the contract. The print shop turns each rule in the template into a validation annotation on the printed getter, the same kind of annotation lesson 07 wrote by hand:

| In the contract | On the printed getter | Meaning |
|---|---|---|
| the field is listed under `required` | `@NotNull` | the slip must have it |
| `minimum: 0.01` | `@DecimalMin(value = "0.01")` | at least 0.01 |
| `minLength: 1`, `maxLength: 120` | `@Size(min = 1, max = 120)` | length between 1 and 120 |
| `pattern: '…'` | `@Pattern(regexp = "…")` | the text must match this pattern |

That is convenient, and it has a catch: the template now writes Java for you, so every rule in it must be one Java can actually check. Lesson 26's template had one that Java cannot. Its `Money` schema, which the deposit amount pointed at, carried a pattern meant to insist on two decimals, and lesson 27 printed it as `@Pattern` on the getter. But the printed getter returns a `BigDecimal`, a number, and the validation library checks `@Pattern` only on text.

:::worked The rule that compiles and then fails
On the finished code, put the pattern back on `Money` and point `DepositRequest.amount` at `Money` again (lesson 26's version). Run the deposit tests. What happens at each stage?

**Solution.** Follow the rule from the template to a request:

| Stage | What happens |
|---|---|
| print (`generate-sources`, lesson 27) | `getAmount()` is printed with `@NotNull @Valid @Pattern(…)`; the `@DecimalMin` is gone |
| compile | succeeds: Java does not check which types an annotation's rule can apply to |
| the first deposit request | validation looks for a way to check `@Pattern` on a `BigDecimal`, finds none, and throws |

When we ran it, all three deposit tests failed with `UnexpectedTypeException: HV000030: No validator could be found for constraint 'jakarta.validation.constraints.Pattern' validating type 'java.math.BigDecimal'. Check configuration for 'amount'`. The build was green; the first real deposit was a 500. Revert with `git checkout -- libs/api-contract`.
:::

```diagram
{
  "figure": "28.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same deposit slip meets two versions of the template: a text pattern on a number crashes validation, while a minimum becomes a proper 400 refusal.",
  "look": "Look at the middle box of each row: both annotations compile. Only the request in (a) finds out that nothing can check a text pattern on a `BigDecimal`.",
  "legend": [
    { "role": "build", "label": "the contract's rule" },
    { "role": "backend", "label": "printed annotation" },
    { "line": "dashed", "label": "printed from" },
    { "role": "failure", "label": "error" },
    { "role": "neutral", "label": "a normal refusal" }
  ],
  "panels": [
    { "title": "(a) lesson 26's template: `amount` → `Money` with a pattern", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "pattern on Money", "role": "build", "mono": true, "x": 0, "y": 0, "w": 140, "h": 44 },
        { "id": "a", "label": "@Pattern", "sub": "on BigDecimal", "role": "backend", "mono": true, "x": 200, "y": 0, "w": 150, "h": 44 },
        { "id": "r", "label": "HV000030", "sub": "deposits fail", "role": "failure", "mono": true, "accent": true, "x": 415, "y": 0, "w": 105, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "a", "label": "prints", "style": "dashed" }, { "from": "a", "to": "r", "label": "use" } ] } },
    { "title": "(b) this lesson's template: `amount` with `minimum: 0.01`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "minimum: 0.01", "role": "build", "mono": true, "x": 0, "y": 0, "w": 140, "h": 44 },
        { "id": "a", "label": "@DecimalMin(\"0.01\")", "sub": "on BigDecimal", "role": "backend", "mono": true, "x": 200, "y": 0, "w": 150, "h": 44 },
        { "id": "r", "label": "400 problem", "sub": "only for 0.00", "role": "neutral", "x": 415, "y": 0, "w": 105, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "a", "label": "prints", "style": "dashed" }, { "from": "a", "to": "r", "label": "use" } ] } }
  ]
}
```

So the template changes in your task, in five small places, each one a rule the hand-made records used to carry or a rule Java could not apply:

| Where in the contract | Change | Why |
|---|---|---|
| `Money` | remove the `pattern` line | a text pattern on a number crashes every request that uses it |
| `DepositRequest.amount`, `TransferRequest.amount` | write the money type out in place, with `minimum: 0.01` | `@DecimalMin("0.01")`: zero and negative amounts are refused, as lesson 14's record did |
| `OpenAccountRequest.openingBalance` | the same, with `minimum: 0` | no negative opening balance (lesson 07's rule) |
| `OpenAccountRequest.ownerName` | add `pattern: '^.*\S.*$'` | at least one non-blank character; `minLength: 1` alone accepts three spaces, which `@NotBlank` refused. This pattern is on text, so it works |
| the history's `size` parameter | remove `maximum: 100` | lesson 17 caps a large page size at 100 instead of refusing it; a printed `@Max(100)` would turn `size=5000` into a 400 |

Why "write the money type out in place" instead of pointing at `Money`? Because in this version of OpenAPI anything written next to a `$ref` pointer is ignored (the specification says so in one line), and `Money` itself cannot hold `minimum: 0.01`, since a balance may be zero. Writing the money type's lines next to the rule keeps both in one place. This is the kind of detail you look up; what you own is the principle in the next box.

:::trap A rule that compiles is not a rule that works
`@Pattern` compiles on any type; validation checks it only on text. The build is green, the server starts, and the first request with that field fails with a 500. Only a test that sends a real request finds it, which is why this lesson's check reruns the controller tests of lessons 05, 07, 14, 15 and 17. When you or an assistant add a rule to the contract, ask which Java type the field becomes (lesson 27's table: money becomes `BigDecimal`, dates become `Instant`), and use only rules that apply to that type: `minimum` and `maximum` for numbers, `pattern` and lengths for text.
:::

One visible change comes with this. Since lesson 14, Alice depositing 0.00 got the refusal message `amount must be at least 0.01` (lesson 22 showed it with curl), which a person wrote on the record's annotation. The printed `@DecimalMin(value = "0.01")` has no message of its own, so the validation library's standard text appears instead, and lesson 07's rejection desk copies it into the problem document: `{"field":"amount","message":"must be greater than or equal to 0.01"}`. The contract has no place for a custom message. If the wording matters to customers, it belongs in the counter: lesson 22's form already shows its own message before the slip is ever sent.

:::tryit With your assistant: a new rule in the contract
**Predict first.** Suppose the bank wants to refuse deposits above 10,000.00. Ask your assistant to add that rule to Ledger's contract, then predict: which keyword should it use, on which field, and which annotation will the print shop put on which getter?

**Where to look.** In the answer's YAML: `maximum: 10000` under `DepositRequest.amount`, next to `minimum: 0.01`, not on `Money` (that would limit every balance too) and never as a `pattern`. After `./mvnw -pl ledger-app -am compile`, open the printed `DepositRequest.java` under `ledger-contract/target/generated-sources` and find `@DecimalMax(value = "10000")` on `getAmount()`. Then revert, because the rule is not part of Ledger.
:::

## The test the course gives you

Start lesson adds one test, `ledger-app/src/test/java/dev/ledger/ContractConformanceTest.java`. Read it before you begin; you do not edit it. For each of the four printed interfaces, it asks Spring's container (lesson 04's roster of hired staff) for every bean that implements the interface, and checks that there is exactly one and that it is a `@RestController`. The compiler already guarantees that a class which signs a checklist handles every line; this test adds that the signed clerk is actually on the roster, and that no checklist was signed twice.

One line in it deserves a sentence. Before checking the annotation, the test unwraps the bean with `AopUtils.getTargetClass(controller)`. The printed interfaces carry `@Validated`, which asks Spring to check method parameters such as `size` before the call, and Spring does that by placing a wrapper object in front of the controller, the same kind of wrapper lesson 13 met for `@Transactional`. The bean the roster hands out is that wrapper, a class named like `AccountController$$SpringCGLIB$$0`, and the wrapper does not carry `@RestController`; the unwrap reaches the class you wrote. You will see names like that one in stack traces and in the debugger, and now you know what they are.

At the start of the lesson the test does not even compile: it names `dev.ledger.api.AccountsApi`, and `ledger-app` cannot see `ledger-contract` yet, so the first thing `./mvnw test` reports is `package dev.ledger.api does not exist`. Adding the dependency is your task's first step.

The older controller tests, from lessons 05, 07, 14, 15 and 17, run again in this lesson's check, unchanged. They survive the deletion of the records because they were written to assert JSON only: they send a request body as text and read fields out of the reply, and never name a request or response class. A test that does not depend on a class cannot be broken by replacing it, which is why the course wrote them that way.

## Your task

:::recipe Make the clerks sign the printed checklists
Work in `practice/`, in the IDE tab's terminal. Every command runs in the server folder `apps/ledger-api`; file paths below start there unless they start with `libs/`.

1. Start the lesson (Build tab → Start lesson). This adds `ledger-app/src/test/java/dev/ledger/ContractConformanceTest.java`.

2. Run `./mvnw -q test -Dgroups=lesson-28` (runs only the tests tagged for this lesson). Expect `BUILD FAILURE` with `package dev.ledger.api does not exist`: `ledger-app` cannot see the printed Java yet.

3. In the parent `pom.xml`, inside `<dependencyManagement>`, directly after the `ledger-core` entry, add the version entry for the printed module (the same shape lesson 08 used for `ledger-core`):

   ```xml apps/ledger-api/pom.xml (inside <dependencyManagement><dependencies>)
         <dependency>
           <groupId>dev.ledger</groupId>
           <artifactId>ledger-contract</artifactId>
           <version>${project.version}</version>
         </dependency>
   ```

4. In `ledger-app/pom.xml`, directly after the `ledger-core` dependency, add (no version; the parent supplies it):

   ```xml apps/ledger-api/ledger-app/pom.xml (inside <dependencies>)
       <!-- The printed API: interfaces our controllers implement, models that go on the wire. -->
       <dependency>
         <groupId>dev.ledger</groupId>
         <artifactId>ledger-contract</artifactId>
       </dependency>
   ```

5. Fix the five rules in `libs/api-contract/openapi/ledger-api.yaml` (the path is from the workspace root):
   - Under `Money`, delete the line `pattern: '^-?\d+\.\d{2}$'`.
   - Under `OpenAccountRequest`, `ownerName`, add after `maxLength: 120`: `pattern: '^.*\S.*$'` (same indentation).
   - Under `OpenAccountRequest`, replace `openingBalance:`'s line `$ref: '#/components/schemas/Money'` with the four lines below, using `minimum: 0`. Under `DepositRequest` and under `TransferRequest`, replace `amount:`'s `$ref` line the same way, using `minimum: 0.01`. Indent the four lines exactly where the `$ref` line was. (If your file writes the property on one line, `amount: { $ref: … }`, change it to the two-level layout first.)

     ```yaml libs/api-contract/openapi/ledger-api.yaml (in place of a $ref to Money)
               type: string
               format: number
               minimum: 0.01         # use minimum: 0 for openingBalance
               example: "25.00"
     ```
   - In the `listTransactions` operation's `size` parameter, delete the line `maximum: 100`.

6. Create `ledger-app/src/main/java/dev/ledger/web/ApiMapper.java`, the desk that copies index cards onto printed slips:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiMapper.java
   package dev.ledger.web;

   import dev.ledger.api.model.Account;
   import dev.ledger.api.model.BankInfo;
   import dev.ledger.api.model.PageMeta;
   import dev.ledger.api.model.Transaction;
   import dev.ledger.api.model.TransactionPage;
   import dev.ledger.api.model.TransactionType;
   import dev.ledger.api.model.Transfer;
   import dev.ledger.config.LedgerProperties;
   import dev.ledger.transfer.TransferResult;
   import org.springframework.data.domain.Page;

   /** Domain → API. The only class that knows both the entities and the printed models. */
   public final class ApiMapper {

     private ApiMapper() {}

     public static Account toApi(dev.ledger.account.Account account) {
       return new Account()
           .id(account.getId())
           .ownerName(account.getOwnerName())
           .balance(account.getBalance())
           .openedAt(account.getOpenedAt());
     }

     public static Transaction toApi(dev.ledger.transaction.Transaction tx) {
       return new Transaction()
           .id(tx.getId())
           .accountId(tx.getAccountId())
           .type(TransactionType.fromValue(tx.getType().name()))
           .amount(tx.getAmount())
           .balanceAfter(tx.getBalanceAfter())
           .occurredAt(tx.getOccurredAt())
           .reference(tx.getReference());
     }

     public static Transfer toApi(TransferResult r) {
       return new Transfer()
           .reference(r.reference())
           .fromAccountId(r.fromAccountId())
           .toAccountId(r.toAccountId())
           .amount(r.amount())
           .occurredAt(r.occurredAt())
           .fromBalanceAfter(r.fromBalanceAfter())
           .toBalanceAfter(r.toBalanceAfter());
     }

     public static TransactionPage toApiPage(Page<dev.ledger.transaction.Transaction> page) {
       return new TransactionPage()
           .content(page.getContent().stream().map(ApiMapper::toApi).toList())
           .page(new PageMeta()
               .number(page.getNumber())
               .size(page.getSize())
               .totalElements(page.getTotalElements())
               .totalPages(page.getTotalPages()));
     }

     public static BankInfo toApi(LedgerProperties properties) {
       return new BankInfo()
           .bankName(properties.bankName())
           .currency(properties.currency())
           .dailyTransferLimit(properties.limits().dailyTransfer());
     }
   }
   ```

7. Replace `ledger-app/src/main/java/dev/ledger/account/AccountController.java` with the class shown in "Signing the checklist", and these imports under its `package dev.ledger.account;` line:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java (imports)
   import dev.ledger.api.AccountsApi;
   import dev.ledger.api.model.Account;
   import dev.ledger.api.model.DepositRequest;
   import dev.ledger.api.model.OpenAccountRequest;
   import dev.ledger.api.model.Transaction;
   import dev.ledger.web.ApiMapper;
   import java.net.URI;
   import java.util.List;
   import org.springframework.http.HttpStatus;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.RestController;
   import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
   ```

8. Replace the other three controllers' contents with these. Each signs its own printed checklist and keeps only its call to the officer:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/bank/BankController.java
   package dev.ledger.bank;

   import dev.ledger.api.BankApi;
   import dev.ledger.api.model.BankInfo;
   import dev.ledger.config.LedgerProperties;
   import dev.ledger.web.ApiMapper;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.RestController;

   @RestController
   public class BankController implements BankApi {

     private final LedgerProperties properties;

     public BankController(LedgerProperties properties) {
       this.properties = properties;
     }

     @Override
     public ResponseEntity<BankInfo> getBankInfo() {
       return ResponseEntity.ok(ApiMapper.toApi(properties));
     }
   }
   ```

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferController.java
   package dev.ledger.transfer;

   import dev.ledger.api.TransfersApi;
   import dev.ledger.api.model.Transfer;
   import dev.ledger.api.model.TransferRequest;
   import dev.ledger.web.ApiMapper;
   import org.springframework.http.HttpStatus;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.RestController;

   @RestController
   public class TransferController implements TransfersApi {

     private final TransferService transferService;

     public TransferController(TransferService transferService) {
       this.transferService = transferService;
     }

     @Override
     public ResponseEntity<Transfer> transfer(TransferRequest request) {
       TransferResult result = transferService.transfer(request.getFromAccountId(), request.getToAccountId(), request.getAmount());
       return ResponseEntity.status(HttpStatus.CREATED).body(ApiMapper.toApi(result));
     }
   }
   ```

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/TransactionController.java
   package dev.ledger.transaction;

   import dev.ledger.api.TransactionsApi;
   import dev.ledger.api.model.TransactionPage;
   import dev.ledger.web.ApiMapper;
   import java.time.Instant;
   import org.springframework.data.domain.PageRequest;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.RestController;

   @RestController
   public class TransactionController implements TransactionsApi {

     static final int MAX_PAGE_SIZE = 100;

     private final TransactionQueryService queryService;

     public TransactionController(TransactionQueryService queryService) {
       this.queryService = queryService;
     }

     @Override
     public ResponseEntity<TransactionPage> listTransactions(Long id, Integer page, Integer size, Instant from, Instant to) {
       // lesson 17's cap: a page size above 100 is reduced, not refused
       PageRequest pageable = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE));
       return ResponseEntity.ok(ApiMapper.toApiPage(queryService.history(id, from, to, pageable)));
     }
   }
   ```

9. Delete the eight hand-made records, which the printed models replace:

   ```bash
   cd ledger-app/src/main/java/dev/ledger
   git rm account/AccountResponse.java account/OpenAccountRequest.java account/DepositRequest.java \
          bank/BankInfoResponse.java transaction/TransactionResponse.java transaction/PageResponse.java \
          transfer/TransferRequest.java transfer/TransferResponse.java
   cd -
   ```

   If the compiler later reports an import of one of these names somewhere else, delete that import line.

10. Run this lesson's test together with the earlier controller tests:

    ```bash
    ./mvnw -B test -Dgroups=lesson-28,lesson-05,lesson-07,lesson-13,lesson-14,lesson-15,lesson-17 -Dsurefire.failIfNoSpecifiedTests=false
    ```

    It runs the tests tagged for those seven lessons. (The last part matters only when tests are picked by name with `-Dtest`; a module with none of these tags already passes with zero tests run. It is there because the course's check runs the same command.) Expect `Tests run: 28, Failures: 0, Errors: 0` for Ledger App and `BUILD SUCCESS`.

11. Press **Check my work** (or, from the course folder, `npm run check -- 28`). The checks run the same tests, then read your code: the dependency, `implements` and `@Override` in all four controllers, no class-level path and no `@GetMapping`/`@PostMapping` left, none of the eight records, `ApiMapper` present, and the five contract fixes.
:::

:::tryit Send Alice's deposit three ways
After the checks pass, start the server in one terminal and send Alice's account three deposit slips from a second one:

```bash
./mvnw -pl ledger-app spring-boot:run                       # first terminal: start the server
curl -i -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"25.00"}'
curl -i -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"0.00"}'
curl -i -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":25.5}'
```

**Predict first.** The status and the `balanceAfter` of each. The third sends a JSON number where the contract says the amount is a string: is it refused?

**Where to look.** The status line and the body. When we ran them: `201` with `"balanceAfter":"125.00"`; `400` with `"errors":[{"field":"amount","message":"must be greater than or equal to 0.01"}]`; and `201` with `"amount":"25.50"`, `"balanceAfter":"150.50"`. The reader that turns JSON into a `BigDecimal` accepts a number too: the contract's `type: string` decides what Java type the print shop prints, and is not itself a check on the wire. Stop the server with Ctrl+C; the next start gives Alice her 100.00 back.
:::

## Takeaways

1. A controller that `implements` its printed interface inherits the path, the verb and the parameter rules from the contract, and keeps only Ledger's own work: calling the service, choosing the status, filling in the reply.
2. Once the printed classes are used, a contract change that the server does not follow is a compile error in the one file where printed code meets yours: the controller for a request field, `ApiMapper` for a reply field; the services and entities never see the printed classes.
3. The contract now writes the validation annotations, so every rule in it must be one Java can apply to the printed type (`minimum` on money, `pattern` only on text), and only a test that sends a real request proves it.

## Suggested reading

- [Spring MVC — @RequestBody](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html): how the body becomes an object and how `@Valid` turns a bad slip into a 400; two short paragraphs.
- [Spring MVC — handler methods](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods.html): the parameter and return types a controller method may use, including `ResponseEntity`; skim the tables to see what exists.
- [openapi-generator — spring generator](https://openapi-generator.tech/docs/generators/spring): the print shop's option list, for lookup; `interfaceOnly`, `skipDefaultInterface` and `useBeanValidation` are the three this lesson relies on.
- [OpenAPI Specification 3.0.3 — Schema Object](https://spec.openapis.org/oas/v3.0.3): the keywords (`minimum`, `pattern`, `minLength`) that the print shop turns into annotations; reference, not reading.
