---
id: "23"
slug: "23-openapi-contract"
title: "Writing the OpenAPI contract"
phase: 4
minutes: 70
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
figures: 3
---

## The one thing to remember

Until now the Ledger API was described **three times**: by the Spring controllers and records, by the Angular interfaces in `account.ts` and `transaction.ts`, and by the shapes sheet you copied them from. Nothing kept the three in step except you. From this lesson on, **one YAML file, `libs/api-contract/openapi/ledger-api.yaml`, is the only description**. Lesson 24 generates Java interfaces and models from it, lesson 26 generates a TypeScript client from it, and a change to it shows up as a compile error on both tiers. This lesson writes that file.

:::keyidea
**The contract says *what* crosses the wire, never *how* the server does it.** Every path, parameter, body, status code and field type the two tiers agree on belongs in `ledger-api.yaml`, and nowhere else may define them.
:::

## Questions this lesson answers

1. Why write the YAML first instead of generating it from the Spring code, the way FastAPI does?
2. How does one operation in the YAML become a Java method and a TypeScript method, and who chooses their names?
3. Why is money declared `type: string, format: number`, and not `type: number`?
4. How do you know the contract is well-formed before any generator reads it?

## Contract-first: one blueprint, two builders

*Why describe the API in a separate file at all?*

:::intuition
**The contract is the architect's blueprint, and both tiers are built from it.** The builder (Spring) and the furniture maker (Angular) never measure each other's work; they both read the same drawing. If the architect moves a wall, both of them find out from the drawing, not from a cabinet that no longer fits. At Ledger, "moving a wall" is renaming `balance` or adding a required field to a transfer.
:::

| | Code-first | Contract-first (Ledger from now on) |
|---|---|---|
| Source of truth | the server code | the YAML document |
| The spec is | an output (FastAPI's `/openapi.json`, springdoc's `/v3/api-docs`) | an input to two generators |
| A field rename | breaks clients at runtime | breaks the build on both tiers |

Python comparison: FastAPI is code-first: it *derives* the OpenAPI document from your Pydantic models. Contract-first runs the other way: write the document, then generate the models from it.

```diagram
{
  "figure": "4.1",
  "caption": "One YAML file feeds two generators, and each tier compiles against what its generator wrote.",
  "look": "Look at what is missing: no arrow runs between the Java box and the TypeScript box. The tiers never read each other; they agree because both are derived from the crimson file.",
  "type": "boxes",
  "width": 520,
  "height": 250,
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
    { "id": "java", "label": "AccountsApi.java · Account.java", "sub": "ledger-contract/target/…", "role": "backend", "mono": true, "x": 0, "y": 196, "w": 245, "h": 46 },
    { "id": "ts", "label": "accounts.service.ts · account.ts", "sub": "libs/api-client/src/generated", "role": "frontend", "mono": true, "x": 275, "y": 196, "w": 245, "h": 46 }
  ],
  "edges": [
    { "from": "spec", "to": "mvn", "label": "inputSpec", "mono": true },
    { "from": "spec", "to": "cli", "label": "-i", "mono": true },
    { "from": "mvn", "to": "java", "style": "dashed" },
    { "from": "cli", "to": "ts", "style": "dashed" }
  ]
}
```


:::docs https://learn.openapis.org/
"OpenAPI is the most broadly adopted industry standard for describing new APIs." … "Having your API formally described in a machine-readable format allows automated tools to process it".
:::

## Anatomy of an OpenAPI 3.0 document

*Where does each piece of the API go in the file?*

:::intuition
**`paths` is the menu, `components` is the pantry.** Each path lists the dishes you can order there (`get`, `post`); `components` holds the ingredients several dishes share (the `Account` schema, the 404 response, the `id` parameter), and a dish points at an ingredient with `$ref` instead of copying it.
:::

```diagram
{
  "figure": "4.2",
  "caption": "An OpenAPI document is a tree: paths hold operations, components hold everything reused, and $ref links the two.",
  "look": "Look at the crimson leaf: one operation carries its own operationId and tag, but its request body and its error responses are only pointers into components.",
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


:::jargon Path item, operation, schema, $ref
A **path item** is one URL template (`/api/accounts/{id}`); its keys `get`, `post`, … are **operations**, one per HTTP method. A **schema** describes a JSON value (type, properties, which properties are `required`). **`components`** "Holds a set of reusable objects for different aspects of the OAS" (the spec). **`$ref: '#/components/schemas/Account'`** is a JSON pointer into the same file: `#` is the document root, then each segment is a key. Responses are keyed by status code as a quoted string (`'201'`).
:::

The start tag ships accounts and the bank as the worked example. Read one operation from it:

**`libs/api-contract/openapi/ledger-api.yaml`** (from the start tag)
```yaml
  /api/accounts/{id}:
    parameters:
      - $ref: '#/components/parameters/AccountId'   # ← shared by every operation on this path: id, int64, in: path
    get:
      tags: [Accounts]                               # ← exactly one tag: the generated class is AccountsApi / AccountsService
      summary: Get one account
      operationId: getAccount                        # ← becomes the method name on BOTH tiers
      responses:
        '200':
          description: The account
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Account'
        '404':
          $ref: '#/components/responses/NotFound'    # ← application/problem+json with the ProblemDetail schema
```

## operationId and tags become names

*Who decides what the generated methods and classes are called?*

You do, here. An `operationId` is, in the spec's words, a "Unique string used to identify the operation. The id MUST be unique among all operations described in the API." The generators turn it into a method name, and with the options lessons 24 and 26 set, the **tag** becomes the class name.

| In the YAML | Java, lesson 24 (`spring`) | TypeScript, lesson 26 (`typescript-angular`) |
|---|---|---|
| tag `Accounts` | `interface AccountsApi` | `class AccountsService` |
| `operationId: deposit` | `ResponseEntity<Transaction> deposit(Long id, DepositRequest depositRequest)` | `deposit({ id, depositRequest }): Observable<Transaction>` |
| `operationId: listTransactions` | method on `TransactionsApi` | method on `TransactionsService` |
| schema `TransactionPage` | `class TransactionPage` | `interface TransactionPage` |

:::gotcha
**Renaming an `operationId` is a breaking change, even though no URL moved.** The HTTP traffic is identical, but every controller implementing the old name and every caller stops compiling (lesson 25 shows the error).
:::

## Schemas: money, required fields, errors and pages

*How precisely should a schema describe a value?*

Precisely enough that both generators produce the type you would have written by hand.

- **Money.** `type: string, format: number`. JSON has one number type, and JavaScript parses it as a 64-bit float, so `100.10` arriving as a number is already approximate. A string carries the exact digits. `format` is, per the spec, "an open string-valued property, and can have any value": `number` is not a standard format of `string`, but openapi-generator reads `string`+`number` as a decimal and emits `BigDecimal` in Java and `string` in TypeScript. That is lesson 11's wire decision written down.
- **`required`** lists the properties that must be present. It becomes `@NotNull` in Java and a non-optional property (no `?`) in TypeScript.
- **`readOnly: true`** ("Declares the property as read only") marks `Account.id`: the server sends it, a client never does.
- **`enum`** (`TransactionType: [DEPOSIT, TRANSFER_IN, TRANSFER_OUT]`) becomes a Java `enum` and a TypeScript const object.
- **Errors.** Every 4xx points at `ProblemDetail` with media type `application/problem+json`, lesson 06's RFC 9457 document. `additionalProperties: true` allows the extension members (`errors`, `accountId`, `shortfall`).
- **Pages.** `TransactionPage { content, page }` mirrors lesson 14's `PageResponse`.

:::gotcha
**The contract must describe what the backend already does, byte for byte.** Lesson 25 swaps the hand-written records for generated ones and reruns every earlier controller test; a `pageNumber` where lesson 14 returns `number` fails there. Write the schemas *from* the existing records, not from memory. And leave the start tag's `pattern` on `Money` alone for now: lesson 25 shows why the Java generator forces you to remove it.
:::

## Validating the file: a run-commands target and a pinned generator

*How do you know the YAML is valid OpenAPI before a generator chokes on it?*

`openapi-generator-cli validate` checks the document against the OpenAPI rules: a missing required field, a `$ref` that points nowhere. The npm package `@openapitools/openapi-generator-cli` (already in the root `package.json`) is a "cross-platform wrapper around the .jar artifact": it downloads the Java generator and runs it, so it needs Java, which `scripts/env.sh` already provides.

:::jargon nx:run-commands, target, openapitools.json
A **target** is a named task in a project's `project.json` (`build`, `test`, `serve` from phase 3). An **executor** is the code that runs it; **`nx:run-commands`** is the simplest one: it runs the shell `command` you give it from the workspace root. **`openapitools.json`** is the npm wrapper's own config file at the workspace root: its `generator-cli.version` is the generator jar it downloads and runs, so every machine generates identical code. Python analogy: pinning a tool in `requirements.txt` instead of trusting whatever `pip` finds.
:::

**`libs/api-contract/project.json`** (new: this folder becomes the Nx project `api-contract`)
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

**`openapitools.json`** (new, workspace root)
```json
{
  "$schema": "./node_modules/@openapitools/openapi-generator-cli/config.schema.json",
  "spaces": 2,
  "generator-cli": {
    "version": "7.27.0"
  }
}
```

`-i` names the input spec, relative to the workspace root, where `nx:run-commands` runs.

:::docs https://openapi-generator.tech/docs/usage#validate
"The `validate` command allows you to validate an input specification, optionally providing recommendations for error fixes or other improvements (if available)."
:::

Checked, with a typo in one `$ref` (`TransferRequst`): `Errors: - attribute paths.'/api/transfers'(post).requestBody.content.'application/json'.schema.#/components/schemas/TransferRequst is missing` · `Warnings: - Unused model: TransferRequest` · `[error] Spec has 1 errors.`

:::gotcha
**`validate` checks the grammar, not the meaning.** A contract that says `Account.balance` is an `integer` validates perfectly. That is why this lesson has a second check that reads the YAML and compares it with what the backend really returns.
:::

## Your task

:::recipe
Everything goes into `libs/api-contract/openapi/ledger-api.yaml` below the existing `/api/accounts/{id}` path, replacing the comment line `# ---- Everything below this line is written in lesson 23 ----`, plus two new JSON files.

1. **Path `/api/accounts/{id}/deposits`**, operation `post`: `tags: [Accounts]`, `operationId: deposit`, path-level `parameters: [ $ref AccountId ]`, required JSON body `DepositRequest`, responses `'201'` → `Transaction`, `'400'` → `$ref: '#/components/responses/BadRequest'`, `'404'` → `NotFound`:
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
2. **Path `/api/accounts/{id}/transactions`**, operation `get`: `tags: [Transactions]`, `operationId: listTransactions`, the same path-level `AccountId`, and four `in: query` parameters: `page` (integer, int32, `minimum: 0`, `default: 0`), `size` (integer, int32, `minimum: 1`, `maximum: 100`, `default: 20`), `from` and `to` (string, `format: date-time`, not required). Responses `'200'` → `TransactionPage`, `'404'` → `NotFound`.
3. **Path `/api/transfers`**, operation `post`: `tags: [Transfers]`, `operationId: transfer`, required JSON body `TransferRequest`, responses `'201'` → `Transfer`, `'400'` → `BadRequest`, `'404'` → `NotFound`, `'422'` → `$ref: '#/components/responses/UnprocessableEntity'`.
4. **Schemas** under `components.schemas` (after `OpenAccountRequest`). Every money field is `$ref: '#/components/schemas/Money'`, ids are `integer`/`int64`, instants are `string`/`date-time`, and every property listed is also in `required`:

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
6. Run `npx nx run api-contract:validate`, then press **Check my work**.
:::

Checked: `npx nx run api-contract:validate` on the answer key → `Validating spec (libs/api-contract/openapi/ledger-api.yaml)` · `No validation issues detected.` · `Successfully ran target validate for project api-contract`.

What **Check my work** runs:

- **nx run api-contract:validate passes**: the target above, with `--skip-nx-cache` so it really runs.
- **All seven operations exist with operationIds, money is string/number, every 4xx is a ProblemDetail, generator version pinned**: a script loads the YAML and asserts `openapi` is 3.0.x; the seven `operationId`s sit on the right method and path; every operation has exactly one tag; `Account.balance`, `Transaction.amount`/`balanceAfter`, `DepositRequest.amount`, `TransferRequest.amount` and `Transfer.amount` resolve to `string`/`number`; every 4xx response is `application/problem+json` with a `$ref` ending in `ProblemDetail`; `ProblemDetail` declares `type`, `title`, `status`, `detail`, `instance`; `TransactionPage` has `content` and `page`; `openapitools.json` pins 7.27.0; and `validate` is an `nx:run-commands` target running `openapi-generator-cli validate`.

## Where this fits

Phases 1–2 built the backend: a Maven reactor serving accounts, deposits, locked transfers and paged history from H2, money as `"100.00"` strings since lesson 11. Phase 3 built `apps/ledger-web`, copying each response shape into a hand-written interface. Phase 4 replaces copying with generation: the contract (23), the Spring side (24), controllers implementing it (25), the Angular client (26), Swagger UI (27).

```diagram
{
  "figure": "4.3",
  "caption": "Phase 4 adds the contract in the middle column and the two generated pieces it feeds, one on each side.",
  "look": "Look at the two dashed arrows leaving the crimson contract: they are the only new connections in the whole map, and neither tier talks to the other through them.",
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
    { "id": "web", "label": "Angular app", "sub": "components · signals · forms", "role": "frontend", "state": "built", "x": 20, "y": 40, "w": 150, "h": 46 },
    { "id": "proxy", "label": "Dev proxy", "sub": "/api → :8080", "role": "frontend", "state": "built", "x": 20, "y": 126, "w": 150, "h": 40 },
    { "id": "client", "label": "Generated client", "sub": "libs/api-client · L26", "role": "frontend", "state": "active", "x": 20, "y": 206, "w": 150, "h": 40 },
    { "id": "e2e", "label": "Playwright e2e", "role": "frontend", "state": "muted", "x": 20, "y": 286, "w": 150, "h": 32 },
    { "id": "notify", "label": "Express notifications", "sub": ":3001", "role": "backend", "state": "muted", "x": 195, "y": 40, "w": 145, "h": 46 },
    { "id": "spec", "label": "OpenAPI contract", "sub": "libs/api-contract", "role": "build", "state": "current", "x": 195, "y": 206, "w": 145, "h": 40 },
    { "id": "nx", "label": "Nx workspace", "role": "build", "state": "muted", "x": 195, "y": 286, "w": 145, "h": 32 },
    { "id": "app", "label": "ledger-app", "sub": "controllers · :8080", "role": "backend", "state": "built", "mono": true, "x": 375, "y": 40, "w": 135, "h": 46 },
    { "id": "core", "label": "ledger-core", "sub": "entities · services", "role": "backend", "state": "built", "mono": true, "x": 375, "y": 126, "w": 135, "h": 40 },
    { "id": "flyway", "label": "Flyway", "role": "infra", "state": "built", "x": 375, "y": 180, "w": 64, "h": 28 },
    { "id": "h2", "label": "H2", "role": "infra", "state": "built", "x": 446, "y": 180, "w": 64, "h": 28 },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "state": "active", "mono": true, "x": 375, "y": 222, "w": 135, "h": 28 },
    { "id": "security", "label": "JWT security", "role": "backend", "state": "muted", "x": 375, "y": 258, "w": 135, "h": 28 },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "state": "built", "x": 375, "y": 294, "w": 135, "h": 28 }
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


## Answers to the opening questions

1. **Because the contract then becomes an input to both tiers instead of an output of one.** Code-first describes the server after it exists, and client types are still copied. Contract-first generates both sides, so a mismatch is a compile error, not a runtime surprise.
2. **The `operationId` becomes the method name and the single tag becomes the class name**: `deposit` on `AccountsApi` (Java) and on `AccountsService` (TypeScript). You choose them in the YAML.
3. **A JSON number is parsed as a binary float in JavaScript**, so `"100.10"` must travel as a string. `format: number` is an open format that openapi-generator maps to `BigDecimal` in Java and `string` in TypeScript.
4. **`npx nx run api-contract:validate`** runs `openapi-generator-cli validate`, pinned to 7.27.0 by `openapitools.json`. It catches broken structure and dangling `$ref`s, but not a wrong field type, which is why the shape check exists.
