---
id: "23"
slug: "23-openapi-contract"
title: "Writing the OpenAPI contract"
phase: 4
minutes: 80
concepts:
  - { name: "OpenAPI Specification 3.0.3", url: "https://spec.openapis.org/oas/v3.0.3" }
  - { name: "OpenAPI — Learn (structure, references, reuse)", url: "https://learn.openapis.org/" }
  - { name: "openapi-generator — usage: validate", url: "https://openapi-generator.tech/docs/usage#validate" }
  - { name: "openapi-generator — installation (npm wrapper)", url: "https://openapi-generator.tech/docs/installation" }
  - { name: "Nx — project configuration", url: "https://nx.dev/docs/reference/project-configuration" }
files:
  - "libs/api-contract/openapi/ledger-api.yaml"
  - "libs/api-contract/project.json"
  - "openapitools.json"
prereqs: ["14", "17"]
figures: 6
---

:::questions
1. **Three copies, no alarm.** Alice's account is described three times: by the backend's `AccountResponse` record, by `account.ts` in `ledger-web`, and by the shapes sheet both were copied from. Rename `balance` in the Java record only. What fails, and when?
2. **A string that also takes a number.** The contract you write today says a deposit's `amount` is `type: string`. Against the finished phase-4 backend, `curl` with `{"amount":25.5}` still returned `201` and `"balanceAfter":"150.50"`. So what is the word `string` promising, and to whom?
3. **Valid and wrong.** Declare `Account.balance` as `type: integer` and run the contract's validator. It prints `No validation issues detected.` What did it check?

*Write a guess for each before you read on. The first answer is a test nobody wrote. The second is the difference between describing a wire and enforcing it. The third is grammar versus meaning.*
:::

Phases 1 and 2 built the backend: a Maven reactor that opens accounts, takes deposits, locks two rows for a transfer and pages through history, with money on the wire as strings such as `"100.00"` since lesson 11. Phase 3 built `ledger-web`, and every time it needed a response shape it copied one into a hand-written interface: `Account` in lesson 17, `Transaction` in lesson 19, `TransferResponse` in lesson 20. Nothing checks that those copies keep agreeing. This phase replaces copying with generation: one YAML file describes every message, a Maven plugin turns it into Java (lesson 24), the controllers implement it (lesson 25), and an Nx target turns it into TypeScript (lesson 26). This lesson writes that file. The example carried through the whole phase is a single deposit: **Alice (account 1, balance 100.00) deposits 25.00**, which is `POST /api/accounts/1/deposits` with the body `{"amount":"25.00"}` and the answer `201` with `"balanceAfter":"125.00"`. Figure 23.1 shows where the contract sits in Ledger.

```diagram
{
  "figure": "23.1",
  "caption": "Phase 4 adds the contract in the middle column and the two generated pieces it feeds, one on each side.",
  "look": "Look at the two dashed arrows leaving the contract: they are the only new connections in the whole map, and neither tier talks to the other through them.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "build", "label": "Build tooling" },
    { "role": "infra", "label": "Database" },
    { "state": "current", "label": "this lesson" },
    { "state": "active", "label": "phase 4" },
    { "state": "built", "label": "phases 1–3" },
    { "state": "muted", "label": "later" },
    { "line": "dashed", "label": "generates code" }
  ],
  "groups": [
    { "label": "apps/ledger-web", "nodes": ["web", "proxy", "client", "e2e"], "role": "frontend" },
    { "label": "apps/ledger-api", "nodes": ["app", "core", "flyway", "h2", "contract", "security", "pom"], "role": "backend" }
  ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "components · forms", "role": "frontend", "state": "built", "x": 20, "y": 40, "w": 150, "h": 46 },
    { "id": "proxy", "label": "Dev proxy", "sub": "/api → :8080", "role": "frontend", "state": "built", "x": 20, "y": 126, "w": 150, "h": 40 },
    { "id": "client", "label": "Generated client", "sub": "libs/api-client · L26", "role": "frontend", "state": "active", "x": 20, "y": 206, "w": 150, "h": 40 },
    { "id": "e2e", "label": "Playwright e2e", "role": "frontend", "state": "muted", "x": 20, "y": 286, "w": 150, "h": 32 },
    { "id": "notify", "label": "Express notifications", "sub": ":3001", "role": "backend", "state": "muted", "x": 195, "y": 40, "w": 145, "h": 46 },
    { "id": "spec", "label": "OpenAPI contract", "sub": "libs/api-contract", "role": "build", "state": "current", "x": 195, "y": 206, "w": 145, "h": 40 },
    { "id": "nx", "label": "Nx workspace", "role": "build", "state": "muted", "x": 195, "y": 286, "w": 145, "h": 32 },
    { "id": "app", "label": "ledger-app", "sub": "controllers · :8080", "role": "backend", "state": "built", "mono": true, "x": 372, "y": 40, "w": 132, "h": 46 },
    { "id": "core", "label": "ledger-core", "sub": "entities · services", "role": "backend", "state": "built", "mono": true, "x": 372, "y": 126, "w": 132, "h": 40 },
    { "id": "flyway", "label": "Flyway", "role": "infra", "state": "built", "x": 372, "y": 180, "w": 62, "h": 28 },
    { "id": "h2", "label": "H2", "role": "infra", "state": "built", "x": 442, "y": 180, "w": 62, "h": 28 },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "state": "active", "mono": true, "x": 372, "y": 222, "w": 132, "h": 28 },
    { "id": "security", "label": "JWT security", "role": "backend", "state": "muted", "x": 372, "y": 258, "w": 132, "h": 28 },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "state": "built", "x": 372, "y": 294, "w": 132, "h": 28 }
  ],
  "edges": [
    { "from": "web", "to": "proxy", "label": "fetch /api/**", "mono": true },
    { "from": "proxy", "to": "app", "label": "HTTP :8080", "via": [ { "x": 357, "y": 146 }, { "x": 357, "y": 63 } ], "labelPos": 0.3 },
    { "from": "app", "to": "core", "label": "calls" },
    { "from": "spec", "to": "client", "style": "dashed" },
    { "from": "spec", "to": "contract", "style": "dashed", "via": [ { "x": 357, "y": 226 }, { "x": 357, "y": 236 } ] }
  ]
}
```

## Three copies of one deposit, kept in step by hand

Follow Alice's 25.00 deposit as the code stands at the end of lesson 22. Lesson 19's `DepositForm` calls `AccountsApi.deposit(1, "25.00")`, which posts `{ amount }` to `/api/accounts/1/deposits`. In `ledger-app`, Jackson turns the body into the record `DepositRequest(BigDecimal amount)` that you wrote in lesson 11, and the controller answers with a `TransactionResponse` record, which `ledger-web` reads as its own `Transaction` interface. Three files hold the shape of each message, and the only thing connecting them is that a person copied one into the other (Figure 23.2a).

A mismatch between those copies is not an error anywhere: each compiler sees only its own side. Lesson 17's "A renamed field" exercise showed the result: the build succeeds, the specs pass against the frontend's own idea of the API, and Alice's card renders with no name.

```diagram
{
  "figure": "23.2",
  "caption": "In phase 3 each tier kept its own hand-made copy of every message; from phase 4 both copies are generated from one schema, so a disagreement is a compile error.",
  "look": "Look at the arrows in (a): they end at the tiers but start at a document no compiler reads. The arrow between the panels replaces that document with the crimson schema; in (b) the arrows start at a file the build reads every time, and nothing runs between the two generated files.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "contract / description" },
    { "role": "backend", "label": "Java" },
    { "role": "frontend", "label": "TypeScript" },
    { "line": "muted", "label": "copied by hand" },
    { "line": "dashed", "label": "generated by a tool" }
  ],
  "panels": [
    { "title": "(a) lessons 11–22: three descriptions of the deposit body", "spec": { "type": "boxes",
      "nodes": [
        { "id": "sheet", "label": "ledger-api-shapes.md", "sub": "read by people only", "role": "build", "mono": true, "x": 160, "y": 0, "w": 200, "h": 44 },
        { "id": "java", "label": "record DepositRequest", "sub": "hand-written, lesson 11", "role": "backend", "mono": true, "x": 0, "y": 96, "w": 200, "h": 44 },
        { "id": "ts", "label": "post(…, { amount })", "sub": "hand-written, lesson 19", "role": "frontend", "mono": true, "x": 320, "y": 96, "w": 200, "h": 44 }
      ],
      "edges": [
        { "from": "sheet", "to": "java", "label": "copied", "style": "muted" },
        { "from": "sheet", "to": "ts", "label": "copied", "style": "muted" }
      ]
    } },
    { "title": "(b) from lesson 23: one schema", "spec": { "type": "boxes",
      "nodes": [
        { "id": "yaml", "label": "ledger-api.yaml", "sub": "DepositRequest schema", "role": "build", "mono": true, "accent": true, "x": 160, "y": 0, "w": 200, "h": 44 },
        { "id": "java", "label": "DepositRequest.java", "sub": "spring generator, L24", "role": "backend", "mono": true, "x": 0, "y": 96, "w": 200, "h": 44 },
        { "id": "ts", "label": "deposit-request.ts", "sub": "typescript-angular, L26", "role": "frontend", "mono": true, "x": 320, "y": 96, "w": 200, "h": 44 }
      ],
      "edges": [
        { "from": "yaml", "to": "java", "style": "dashed" },
        { "from": "yaml", "to": "ts", "style": "dashed" }
      ]
    } }
  ],
  "links": [
    { "from": { "panel": 0, "node": "sheet" }, "to": { "panel": 1, "node": "yaml" }, "label": "replaced by", "style": "muted" }
  ]
}
```

:::keyidea The contract says what crosses the wire, never how the server does it
Every path, parameter, body, status code and field type that the two tiers must agree on belongs in `libs/api-contract/openapi/ledger-api.yaml`, and nowhere else may define them. The contract is the paying-in slip the bank prints once: the teller's till and the customer's app are both built to read that slip, so neither has to guess what the other wrote.
:::

:::yourturn Who notices first?
Today, before any generator exists, a teammate renames the record component `amount` to `value` in `DepositRequest.java` and changes nothing else. (a) Does `./mvnw test` stay green? (b) What happens when Alice submits the deposit form? (c) Which of your existing specs or tests would have caught it?

---

(a) Mostly. The controller calls `request.amount()`, so it stops compiling and the teammate fixes it to `request.value()`; after that everything compiles. Lesson 11's `DepositControllerTest` posts `{"amount":"25.00"}`, so it would fail with a 400, but only if it is run. (b) The form still sends `{"amount":"25.00"}`. Jackson finds no `value` in the body, so the component is `null`, and `@NotNull` turns the request into a `400` problem: Alice sees a validation message under the form instead of a new balance. (c) None on the frontend: the lesson-19 spec flushes a fake response and never sees the backend. The only test that looks at both sides is one that sends a real request, which is exactly the gap the contract closes: with generated code on both tiers, the rename happens in the YAML and both compilers see it.
:::

## One file, two generators, and no arrow between the tiers

There are two ways to get a single description. **Code-first** writes the server and derives the description from it: FastAPI builds `/openapi.json` from your Pydantic models, and springdoc (lesson 27) does the same for Spring as `/v3/api-docs`. The description is accurate, but it is an *output* of one tier, and the other tier still copies from it. **Contract-first**, which Ledger uses from now on, writes the description first and makes it an *input* to both tiers (Figure 23.3).

| | Code-first | Contract-first |
|---|---|---|
| Source of truth | the server code | the YAML document |
| The description is | produced by the server | read by two generators |
| A renamed field | breaks clients at runtime | breaks the build on both tiers |

The description is written in **OpenAPI**, a standard format for HTTP APIs. In [its own words](https://learn.openapis.org/): "OpenAPI is the most broadly adopted industry standard for describing new APIs." … "Having your API formally described in a machine-readable format allows automated tools to process it". The tool that processes it here is **openapi-generator**, which has one generator per target language: `spring` writes Java interfaces and model classes, `typescript-angular` writes TypeScript interfaces and Angular services.

```diagram
{
  "figure": "23.3",
  "caption": "One YAML file feeds two generators, and each tier compiles against what its generator wrote.",
  "look": "Look at what is missing: no arrow runs between the Java box and the TypeScript box. The tiers never read each other; they agree because both are derived from the crimson file.",
  "type": "boxes",
  "width": 520,
  "height": 260,
  "legend": [
    { "role": "build", "label": "contract and generators" },
    { "role": "backend", "label": "generated Java (Spring)" },
    { "role": "frontend", "label": "generated TypeScript (Angular)" },
    { "line": "dashed", "label": "generates code" }
  ],
  "nodes": [
    { "id": "spec", "label": "ledger-api.yaml", "sub": "libs/api-contract/openapi", "role": "build", "mono": true, "accent": true, "x": 160, "y": 0, "w": 200, "h": 46 },
    { "id": "mvn", "label": "openapi-generator-maven-plugin", "sub": "generator spring · lesson 24", "role": "build", "mono": true, "x": 0, "y": 96, "w": 245, "h": 46 },
    { "id": "cli", "label": "openapi-generator-cli", "sub": "typescript-angular · lesson 26", "role": "build", "mono": true, "x": 275, "y": 96, "w": 245, "h": 46 },
    { "id": "java", "label": "AccountsApi.java · Account.java", "sub": "ledger-contract/target/…", "role": "backend", "mono": true, "x": 0, "y": 196, "w": 245, "h": 58 },
    { "id": "ts", "label": "accounts.service.ts · account.ts", "sub": "libs/api-client/src/generated", "role": "frontend", "mono": true, "x": 275, "y": 196, "w": 245, "h": 58 }
  ],
  "edges": [
    { "from": "spec", "to": "mvn", "label": "inputSpec", "mono": true, "via": [ { "x": 230, "y": 70 }, { "x": 122, "y": 70 } ] },
    { "from": "spec", "to": "cli", "label": "-i", "mono": true, "via": [ { "x": 290, "y": 70 }, { "x": 397, "y": 70 } ] },
    { "from": "mvn", "to": "java", "style": "dashed" },
    { "from": "cli", "to": "ts", "style": "dashed" }
  ]
}
```

Contract-first has a cost: the YAML must describe what the backend *already does*, byte for byte. Lesson 25 swaps the records for generated ones and reruns every earlier controller test, so a schema saying `pageNumber` where lesson 14 returns `number` fails there. Write the schemas from the existing records, not from memory.

## A path, an operation, and pointers into components

An OpenAPI document is a tree (Figure 23.4). Under **`paths`**, each key is a URL template such as `/api/accounts/{id}`; that entry is a **path item**, and its keys `get`, `post`, … are **operations**, one per HTTP method. Under **`components`** live the reusable pieces: "Holds a set of reusable objects for different aspects of the OAS", in the spec's words. A **schema** describes a JSON value: its type, its properties, and which properties are `required`.

An operation does not copy a schema it shares with others. It points at it with **`$ref`**, a JSON pointer into the same file: in `$ref: '#/components/schemas/Account'`, `#` is the document root and each segment after it is a key. Responses are keyed by status code written as a quoted string (`'201'`), because YAML would otherwise read `201` as a number.

```diagram
{
  "figure": "23.4",
  "caption": "An OpenAPI document is a tree: `paths` hold operations, `components` hold everything reused, and `$ref` links the two.",
  "look": "Look at the crimson leaf: the deposit operation carries its own `operationId` and tag, but its request body and its error responses are only pointers into components.",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "legend": [
    { "role": "build", "label": "document section" },
    { "role": "neutral", "label": "entry you write" }
  ],
  "root": { "label": "ledger-api.yaml", "sub": "openapi · info · servers · tags", "role": "build", "mono": true, "children": [
    { "label": "paths", "role": "build", "mono": true, "children": [
      { "label": "post …/deposits", "sub": "operationId: deposit", "role": "neutral", "mono": true, "accent": true }
    ] },
    { "label": "components", "role": "build", "mono": true, "children": [
      { "label": "parameters", "sub": "AccountId", "role": "neutral", "mono": true },
      { "label": "responses", "sub": "NotFound …", "role": "neutral", "mono": true },
      { "label": "schemas", "sub": "Money · Account …", "role": "neutral", "mono": true }
    ] }
  ] }
}
```

The start tag ships the bank and the account paths as a worked example, plus every shared component they need. Read one operation from it before you write your own:

```yaml
  /api/accounts/{id}:
    parameters:
      - $ref: '#/components/parameters/AccountId'   # shared by every operation on this path: id, int64, in: path
    get:
      tags: [Accounts]                               # exactly one tag: becomes the class name on both tiers
      summary: Get one account
      operationId: getAccount                        # becomes the method name on both tiers
      responses:
        '200':
          description: The account
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Account'
        '404':
          $ref: '#/components/responses/NotFound'    # application/problem+json, ProblemDetail schema
```

The deposit is the first operation you write, below the comment line `# ---- Everything below this line is written in lesson 23 ----`. It reuses the same path-level parameter and two shared responses:

```yaml
  /api/accounts/{id}/deposits:
    parameters:
      - $ref: '#/components/parameters/AccountId'
    post:
      tags: [Accounts]
      summary: Deposit money into an account
      operationId: deposit
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/DepositRequest'
      responses:
        '201':
          description: The ledger entry that records the deposit
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Transaction'
        '400':
          $ref: '#/components/responses/BadRequest'
        '404':
          $ref: '#/components/responses/NotFound'
```

## The operationId is a method name you are choosing now

An **`operationId`** is, in the spec's words, a "Unique string used to identify the operation. The id MUST be unique among all operations described in the API." Both generators turn it into a method name, and with the options lessons 24 and 26 set, the operation's single **tag** becomes the class name.

:::worked From one operation to two signatures
What will the deposit operation you just wrote be called in Java and in TypeScript?

**Solution.** Read tag, operationId and body schema, one row each:

| In the YAML | Java, lesson 24 (`spring`) | TypeScript, lesson 26 (`typescript-angular`) |
|---|---|---|
| tag `Accounts` | `interface AccountsApi` | `class AccountsService` |
| `operationId: deposit` | `ResponseEntity<Transaction> deposit(Long id, DepositRequest depositRequest)` | `deposit({ id, depositRequest }): Observable<Transaction>` |
| schema `DepositRequest` | `class DepositRequest` | `interface DepositRequest` |

These are the real signatures from the generator output at the lesson-24 and lesson-26 tags: the names agree because both came from the same two YAML lines.
:::

Figure 23.5 does the same for the start tag's `Account` schema.

```diagram
{
  "figure": "23.5",
  "caption": "Each property of the `Account` schema becomes one Java field and one TypeScript property; the same keyword is read differently by each generator.",
  "look": "Look at the balance row: one `$ref` to `Money` becomes a `BigDecimal` on the left and a plain `string` on the right, and no `Money` class or type exists on either side.",
  "type": "boxes",
  "width": 520,
  "height": 276,
  "legend": [
    { "role": "build", "label": "ledger-api.yaml" },
    { "role": "backend", "label": "Account.java (lesson 24)" },
    { "role": "frontend", "label": "account.ts (lesson 26)" }
  ],
  "notes": [
    { "x": 0, "y": 0, "text": "Account.java" },
    { "x": 180, "y": 0, "text": "Account schema" },
    { "x": 355, "y": 0, "text": "account.ts" }
  ],
  "nodes": [
    { "id": "yid", "label": "id: int64, readOnly", "role": "build", "mono": true, "x": 180, "y": 24, "w": 160, "h": 54 },
    { "id": "jid", "label": "Long id", "sub": "no @NotNull", "role": "backend", "mono": true, "x": 0, "y": 24, "w": 150, "h": 54 },
    { "id": "tid", "label": "readonly id: number", "role": "frontend", "mono": true, "x": 370, "y": 24, "w": 150, "h": 54 },
    { "id": "yown", "label": "ownerName: string", "role": "build", "mono": true, "x": 180, "y": 88, "w": 160, "h": 54 },
    { "id": "jown", "label": "String ownerName", "sub": "@NotNull", "role": "backend", "mono": true, "x": 0, "y": 88, "w": 150, "h": 54 },
    { "id": "town", "label": "ownerName: string", "role": "frontend", "mono": true, "x": 370, "y": 88, "w": 150, "h": 54 },
    { "id": "ybal", "label": "balance: $ref Money", "sub": "string · format number", "role": "build", "mono": true, "accent": true, "x": 180, "y": 152, "w": 160, "h": 54 },
    { "id": "jbal", "label": "BigDecimal balance", "sub": "@NotNull @Valid", "role": "backend", "mono": true, "x": 0, "y": 152, "w": 150, "h": 54 },
    { "id": "tbal", "label": "balance: string", "role": "frontend", "mono": true, "x": 370, "y": 152, "w": 150, "h": 54 },
    { "id": "yat", "label": "openedAt: date-time", "role": "build", "mono": true, "x": 180, "y": 216, "w": 160, "h": 54 },
    { "id": "jat", "label": "Instant openedAt", "sub": "via typeMappings", "role": "backend", "mono": true, "x": 0, "y": 216, "w": 150, "h": 54 },
    { "id": "tat", "label": "openedAt: string", "role": "frontend", "mono": true, "x": 370, "y": 216, "w": 150, "h": 54 }
  ],
  "edges": [
    { "from": "yid", "to": "jid", "style": "muted" }, { "from": "yid", "to": "tid", "style": "muted" },
    { "from": "yown", "to": "jown", "style": "muted" }, { "from": "yown", "to": "town", "style": "muted" },
    { "from": "ybal", "to": "jbal", "style": "muted" }, { "from": "ybal", "to": "tbal", "style": "muted" },
    { "from": "yat", "to": "jat", "style": "muted" }, { "from": "yat", "to": "tat", "style": "muted" }
  ]
}
```

:::trap Renaming an operationId is not a harmless edit
No URL moves and the HTTP traffic is byte-for-byte identical, yet every controller that implements the old name and every caller that uses it stops compiling. Lesson 25 shows the exact error. Treat `operationId` and tags as public API, like the path.
:::

## Money is a string because JSON cannot be trusted with cents

The hard schema is money. JavaScript parses every JSON number into a 64-bit binary float, which cannot hold most decimal fractions exactly; lesson 11 therefore made money a string on the wire, and the contract must say so.

:::worked Cents through a float
Alice's balance is 150.50. She deposits 0.10, then 0.20. If `ledger-web` kept money as JSON numbers and added them, what would it show?

**Solution.** Each step is a float addition in Node:

| Step | Expression | Result |
|---|---|---|
| start | `150.50` | `150.5` |
| + 0.10 | `150.5 + 0.1` | `150.6` |
| + 0.20 | `150.6 + 0.2` | `150.79999999999998` |

When we ran `node -e 'console.log(150.50+0.1+0.2)'` it printed `150.79999999999998`, and `(100.1).toFixed(20)` printed `100.09999999999999431566`. A string such as `"150.80"` carries the exact digits, and only the backend's `BigDecimal` does arithmetic on them.
:::

The **`format`** keyword is, per the spec, "an open string-valued property, and can have any value"; openapi-generator reads `string` + `number` as a decimal.

:::keyidea Money is a string with a decimal format
The start tag's `Money` schema is `type: string, format: number`: exact digits on the wire, `BigDecimal` in Java, `string` in TypeScript (Figure 23.5's balance row). Only the backend ever does arithmetic on money.
:::

The remaining keywords are shorter to state:

- **`required`** lists the properties that must be present. It becomes `@NotNull` in Java and a property without `?` in TypeScript.
- **`readOnly: true`** ("Declares the property as read only") marks `Account.id`: the server sends it, a client never does.
- **`enum`** (`TransactionType: [DEPOSIT, TRANSFER_IN, TRANSFER_OUT]`) becomes a Java `enum` and a TypeScript const object.
- **`additionalProperties: true`** on `ProblemDetail` allows lesson 06's extension members (`errors`, `accountId`, `shortfall`) next to `type`, `title` and `status`. Every 4xx response points at it with media type `application/problem+json`.

:::trap The contract describes the wire; it does not police it
`type: string` tells both generators what to produce and tells every client what to send. It does not make the server reject a number. Jackson binds both `"25.00"` and `25.5` into a `BigDecimal`, which is why `curl` with `{"amount":25.5}` was accepted with `"balanceAfter":"150.50"`. Lesson 11's record even said so in its comment. The contract is a promise both sides build to; only the rules that become Java annotations, such as `required`, are enforced, and lesson 25 shows which ones can be.
:::

:::yourturn The schemas you write
Write the `DepositRequest` and `Transaction` schemas from lesson 11's records, before you look at the recipe. `DepositRequest` has one required field. `Transaction` (lesson 11's `TransactionResponse`) has seven: two ids, a type, two money amounts, a timestamp and a reference. Which of them use `$ref`?

---

```yaml
    DepositRequest:
      type: object
      required: [amount]
      properties:
        amount:
          $ref: '#/components/schemas/Money'

    Transaction:
      description: One ledger line. balanceAfter is the account balance right after this entry.
      type: object
      required: [id, accountId, type, amount, balanceAfter, occurredAt, reference]
      properties:
        id:            { type: integer, format: int64 }
        accountId:     { type: integer, format: int64 }
        type:          { $ref: '#/components/schemas/TransactionType' }
        amount:        { $ref: '#/components/schemas/Money' }
        balanceAfter:  { $ref: '#/components/schemas/Money' }
        occurredAt:    { type: string, format: date-time }
        reference:     { type: string }
```

Three properties use `$ref`: `type` (the enum) and the two money fields. The answer key writes the same schemas in block style with `example` values; flow style `{ … }` is equivalent YAML. Leave `Money` itself as the start tag ships it, `pattern` included: lesson 25 shows why the Java generator forces you to remove that `pattern`.
:::

## The validator checks grammar, not meaning

Before any generator reads the file, you want to know it is well-formed OpenAPI. `openapi-generator-cli validate` does that: "The `validate` command allows you to validate an input specification, optionally providing recommendations for error fixes or other improvements (if available)." The npm package `@openapitools/openapi-generator-cli`, already in the root `package.json`, is a "cross-platform wrapper around the .jar artifact": it downloads the Java generator and runs it, using the JDK that `scripts/env.sh` selects.

The command becomes an Nx **target**, like the `serve` target you edited in lesson 17. Its **executor** is **`nx:run-commands`**, which runs the shell `command` you give it from the workspace root, so `-i` (the input spec) is a path from the root. **`openapitools.json`** is the npm wrapper's own configuration; its `generator-cli.version` pins the generator jar, as `requirements.txt` pins a Python tool, so every machine generates identical code.

```json
{
  "name": "api-contract",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "library",
  "sourceRoot": "libs/api-contract/openapi",
  "tags": [],
  "targets": {
    "validate": {
      "executor": "nx:run-commands",
      "options": {
        "command": "npx openapi-generator-cli validate -i libs/api-contract/openapi/ledger-api.yaml"
      }
    }
  }
}
```

```json
{
  "$schema": "./node_modules/@openapitools/openapi-generator-cli/config.schema.json",
  "spaces": 2,
  "generator-cli": {
    "version": "7.27.0"
  }
}
```

The first is `libs/api-contract/project.json`, which makes the folder the Nx project `api-contract`; the second is `openapitools.json` at the workspace root. Figure 23.6 shows what the validator does and does not see.

```diagram
{
  "figure": "23.6",
  "caption": "The validator rejects a broken pointer but accepts a wrong type, so the lesson's second check compares the contract with what the backend really sends.",
  "look": "Look at panel (b): the validator passes and still the contract is wrong. Only the shape check, which knows that `balance` travels as \"100.00\", turns it red.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "contract and tools" },
    { "role": "failure", "label": "reported error" },
    { "role": "neutral", "label": "passes" }
  ],
  "panels": [
    { "title": "(a) `$ref: '#/components/schemas/TransferRequst'`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "sub": "typo in one $ref", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "v", "label": "validate", "role": "build", "mono": true, "x": 195, "y": 0, "w": 130, "h": 44 },
        { "id": "r", "label": "Spec has 1 errors.", "role": "failure", "mono": true, "x": 375, "y": 0, "w": 145, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "v", "label": "-i" , "mono": true }, { "from": "v", "to": "r" } ]
    } },
    { "title": "(b) `balance: { type: integer }`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "sub": "wrong type", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "v", "label": "validate", "sub": "No validation issues", "role": "neutral", "mono": true, "x": 195, "y": 0, "w": 130, "h": 44 },
        { "id": "c", "label": "shape check", "sub": "wants string/number", "role": "failure", "accent": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "v", "label": "-i", "mono": true }, { "from": "v", "to": "c", "label": "then" } ]
    } }
  ]
}
```

Checked, with a typo in one `$ref`: `Errors: - attribute paths.'/api/transfers'(post).requestBody.content.'application/json'.schema.#/components/schemas/TransferRequst is missing` · `Warnings: - Unused model: TransferRequest` · `[error] Spec has 1 errors.` On the answer key: `Validating spec (libs/api-contract/openapi/ledger-api.yaml)` · `No validation issues detected.` · `Successfully ran target validate for project api-contract`.

:::tryit Break one pointer
After the recipe below passes, change one `$ref: '#/components/schemas/Transaction'` in your deposit operation to `'#/components/schemas/Transactio'` and run `npx nx run api-contract:validate --output-style=static`.

**Predict first.** Does the command fail? Does it name the deposit operation, and does it say anything about the `Transaction` schema itself?

**Where to look.** The `Errors:` block names the full path to the broken pointer, `paths.'/api/accounts/{id}/deposits'(post)…`, and ends `is missing`. `Transaction` is still used by the transactions page schema, so no "Unused model" warning appears this time, unlike the `TransferRequst` run above. Put the `n` back before you continue.
:::

:::yourturn Valid but wrong
For each edit, say whether `validate` passes, and whether lesson 23's shape check passes. (a) `Account.balance` changed to `type: integer`. (b) `operationId: deposit` also given to the transfer operation. (c) `'404'` written without quotes.

---

(a) `validate` passes: an integer property is perfectly legal OpenAPI. The shape check fails, because it requires every money field to resolve to `string`/`number`. (b) `validate` rejects it, because the spec says the id "MUST be unique among all operations". When we ran it: `- attribute paths.'/api/transfers'(post).operationId is repeated` and `[error] Spec has 1 errors.` (c) Both pass. YAML reads `404` as an integer key and the parser accepts it; when we ran it, `validate` printed `No validation issues detected.` and the shape check ended `Checked: the contract is complete and precise.` Quote the keys anyway, as the spec's own examples do. When we ran (a), the shape check printed `✘ Account.balance must be { type: string, format: number }`.
:::

## Your task

:::recipe
Everything goes into `libs/api-contract/openapi/ledger-api.yaml` below the existing `/api/accounts/{id}` path, replacing the comment line `# ---- Everything below this line is written in lesson 23 ----`, plus two new JSON files.

1. **Path `/api/accounts/{id}/deposits`**: exactly the `post` operation shown above.
2. **Path `/api/accounts/{id}/transactions`**, operation `get`: `tags: [Transactions]`, `operationId: listTransactions`, the same path-level `AccountId`, and four `in: query` parameters: `page` (integer, int32, `minimum: 0`, `default: 0`), `size` (integer, int32, `minimum: 1`, `maximum: 100`, `default: 20`), `from` and `to` (string, `format: date-time`, not required). Responses `'200'` → `TransactionPage`, `'404'` → `NotFound`.
3. **Path `/api/transfers`**, operation `post`: `tags: [Transfers]`, `operationId: transfer`, required JSON body `TransferRequest`, responses `'201'` → `Transfer`, `'400'` → `BadRequest`, `'404'` → `NotFound`, `'422'` → `$ref: '#/components/responses/UnprocessableEntity'`.
4. **Schemas** under `components.schemas`, after `OpenAccountRequest`. Every money field is `$ref: '#/components/schemas/Money'`, ids are `integer`/`int64`, instants are `string`/`date-time`, and every property listed is also in `required`:

| Schema | Properties (all required) |
|---|---|
| `DepositRequest` | `amount` (Money) |
| `TransactionType` | not an object: `type: string`, `enum: [DEPOSIT, TRANSFER_IN, TRANSFER_OUT]` |
| `Transaction` | `id`, `accountId` (int64) · `type` ($ref TransactionType) · `amount`, `balanceAfter` (Money) · `occurredAt` (date-time) · `reference` (string) |
| `PageMeta` | `number`, `size`, `totalPages` (int32) · `totalElements` (int64) |
| `TransactionPage` | `content` (`type: array`, `items: $ref Transaction`) · `page` ($ref PageMeta) |
| `TransferRequest` | `fromAccountId`, `toAccountId` (int64) · `amount` (Money) |
| `Transfer` | `reference` (string) · `fromAccountId`, `toAccountId` (int64) · `amount`, `fromBalanceAfter`, `toBalanceAfter` (Money) · `occurredAt` (date-time) |

5. Create **`libs/api-contract/project.json`** and **`openapitools.json`** exactly as shown above.
6. Run `npx nx run api-contract:validate`, then press **Check my work** (or `npm run check -- 23 --repo practice`).
:::

What **Check my work** runs: the `validate` target with `--skip-nx-cache`, then a script that asserts OpenAPI 3.0.x, the seven `operationId`s on the right method and path with one tag each, money as `string`/`number` everywhere, every 4xx a `ProblemDetail`, the `TransactionPage` shape, the 7.27.0 pin and the `nx:run-commands` target. On the answer key it ends `Checked: the contract is complete and precise.`

:::answers
1. Nothing fails at compile time, because no compiler sees both sides. The frontend specs still pass against their own fake responses, and the mismatch appears at runtime as a blank field or a `400`. From lesson 26 on, the same rename made in the contract produced two compile errors when we tried it: `ApiMapper.java:[26,9] cannot find symbol` in Maven and `TS2322 … Property 'balance' is missing` in `accounts-api.ts`.
2. It is a promise to the generators and to every client: produce and send a decimal string. The server does not enforce the JSON type; Jackson binds a string or a number into `BigDecimal`. What the contract fixes is the shape both sides are built to, and that the browser never does arithmetic on a float.
3. Structure only: that the document follows the OpenAPI rules, that every `$ref` resolves, that operationIds are unique. A wrong but legal type passes, which is why the lesson's second check compares the contract with what the backend really returns.

*A contract is only as good as the code generated from it and the tests that send real requests through it.*
:::

## Takeaways

1. Contract-first makes one YAML file the input to both tiers. Names you choose there (`operationId`, tags, schema names) become Java and TypeScript identifiers, so they are public API.
2. Money is `type: string, format: number`: exact digits on the wire, `BigDecimal` in Java, `string` in TypeScript. The contract describes the wire; only rules that become annotations are enforced.
3. `validate` checks grammar, not meaning. Write the schemas from what the backend already returns, and back them with a check that knows the real shapes.

## Suggested reading

- [OpenAPI Specification 3.0.3](https://spec.openapis.org/oas/v3.0.3): the Operation Object (`operationId`, `tags`), the Components Object, and the Schema Object's `required`, `readOnly` and `format` entries used above.
- [OpenAPI — Learn](https://learn.openapis.org/): the short guided tour of document structure and `$ref` reuse; read "Structure of an OpenAPI Description" first.
- [openapi-generator — usage: validate](https://openapi-generator.tech/docs/usage#validate): the `validate` command and its `-i` flag.
- [openapi-generator — installation](https://openapi-generator.tech/docs/installation): the npm wrapper and why it needs Java.
- [Nx — project configuration](https://nx.dev/docs/reference/project-configuration): targets and executors; you will return to it in lesson 26 for `inputs`, `outputs` and `dependsOn`.
