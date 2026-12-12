---
id: "26"
slug: "26-generate-angular-client"
title: "Generating the Angular client as a cached Nx target"
phase: 4
minutes: 70
concepts:
  - { name: "openapi-generator — typescript-angular options", url: "https://openapi-generator.tech/docs/generators/typescript-angular" }
  - { name: "Nx — project configuration (dependsOn, implicitDependencies)", url: "https://nx.dev/docs/reference/project-configuration" }
  - { name: "Nx — inputs", url: "https://nx.dev/docs/reference/inputs" }
  - { name: "Nx — cache task results", url: "https://nx.dev/docs/features/cache-task-results" }
  - { name: "Nx — configuring tasks", url: "https://nx.dev/docs/getting-started/tutorials/configuring-tasks" }
files:
  - "libs/api-client/project.json"
  - "libs/api-client/src/index.ts"
  - "apps/ledger-web/project.json"
  - "tsconfig.base.json"
  - ".gitignore"
  - "apps/ledger-web/src/app/app.config.ts"
  - "apps/ledger-web/src/app/accounts/accounts-api.ts"
  - "apps/ledger-web/src/app/transfers/transfers-api.ts"
prereqs: ["23", "25", "17", "16"]
figures: 2
---

## The one thing to remember

The Angular side gets the same treatment as the Spring side, with Nx playing Maven's role. A target `api-client:generate` runs `openapi-generator-cli` with the `typescript-angular` generator and writes models (`account.ts`) and services (`AccountsService`) into `libs/api-client/src/generated`. Nx **hashes the target's declared inputs** (the contract and the generator pin); if the hash was seen before, it restores the folder from its cache instead of running Java at all. `ledger-web`'s `build`, `serve` and `test` depend on that target, so the client always exists and always matches the YAML.

:::keyidea
**Nx reruns a cached target only when the hash of its inputs changes.** Declare the inputs too narrowly and you get stale code; declare the outputs wrong and a cache hit restores nothing.
:::

## Questions this lesson answers

1. What does the generated TypeScript look like next to the Java from lesson 25?
2. How does Nx decide between running the generator and replaying the cache, and what does a hit restore?
3. How does `nx build ledger-web` guarantee the client is generated first?
4. Why keep `AccountsApi` as an adapter, and why `provideApi('')`?

## The generated client: models and services

*What exactly does `typescript-angular` write?*

:::intuition
**Lesson 25's furniture maker finally gets the blueprint.** Until now Angular measured the backend by hand (`account.ts` copied from the shapes sheet). The generator reads the same drawing the Spring side reads, and produces two things: the shapes (interfaces) and a courier per department (`AccountsService`, `TransfersService`, …) who already knows every address and form.
:::

One command, one folder, two kinds of files:

| Folder | Files | What they are |
|---|---|---|
| `model/` | `account.ts`, `transaction.ts`, `transaction-type.ts`, … (12) | one interface (or const object) per schema |
| `api/` | `accounts.service.ts`, `bank.service.ts`, `transactions.service.ts`, `transfers.service.ts` (+ `*.serviceInterface.ts`) | one `@Injectable` per tag, wrapping `HttpClient` |
| root | `provide-api.ts`, `configuration.ts`, `variables.ts`, `index.ts`, … | base path and configuration plumbing |

:::worked Tracing `Account` and `deposit` through the TypeScript generator
**Schema → interface.** `Account` with `required: [id, ownerName, balance, openedAt]`, `id` readOnly, `balance: $ref Money`:

```ts
// libs/api-client/src/generated/model/account.ts (generated)
export interface Account {
    readonly id: number;        // integer/int64 → number; readOnly → readonly
    ownerName: string;          // in required → no "?"
    /** A decimal amount as a string with two decimals ("100.00"). … */
    balance: string;            // Money: string/number → string (Java got BigDecimal)
    openedAt: string;           // date-time → string (Java got Instant via typeMappings)
}
```

**Enum → const object.** `TransactionType` becomes a value *and* a type with the same name (default `stringEnums=false`, `enumPropertyNaming=PascalCase`):

```ts
export const TransactionType = { Deposit: 'DEPOSIT', TransferIn: 'TRANSFER_IN', TransferOut: 'TRANSFER_OUT' } as const;
export type TransactionType = typeof TransactionType[keyof typeof TransactionType];  // 'DEPOSIT' | 'TRANSFER_IN' | 'TRANSFER_OUT'
```

**Operation → method.** `operationId: deposit` on tag `Accounts`, with `useSingleRequestParameter=true`:

```ts
// api/accounts.serviceInterface.ts
export interface DepositRequestParams { id: number; depositRequest: DepositRequest; }  // ← one object, named after the params
// api/accounts.service.ts (trimmed)
public deposit(requestParameters: DepositRequestParams, …): Observable<Transaction> {
    const id = requestParameters?.id;                       // ← throws if missing: 'Required parameter id was null or undefined…'
    let localVarPath = `/api/accounts/${this.configuration.encodeParam({ name: "id", value: id, … })}/deposits`;
    const { basePath, withCredentials } = this.configuration;
    return this.httpClient.request<Transaction>('post', `${basePath}${localVarPath}`, { body: depositRequest, … });
}
```
Same schema, same operation as `AccountsApi.deposit(Long id, @Valid @RequestBody DepositRequest depositRequest)` in Java: the names agree because both came from `operationId` and the tag.
:::

The options, from the generator's docs:

| `--additional-properties` | Default | Ledger | Why |
|---|---|---|---|
| `ngVersion` | 22.0.0 | `22.2.5` | the generated imports match the installed Angular |
| `providedIn` | `root` | `root` | services are app-wide singletons, injectable anywhere |
| `withInterfaces` | `false` | `true` | also writes `AccountsServiceInterface` (handy for test fakes) |
| `fileNaming` | `camelCase` | `kebab-case` | `deposit-request.ts`, Angular's file style |
| `useSingleRequestParameter` | `false` | `true` | `deposit({ id, depositRequest })` instead of positional args |
| `supportsES6` | `false` | `true` | ES6 output |

:::docs https://openapi-generator.tech/docs/generators/typescript-angular
`useSingleRequestParameter`: "Setting this property to true will generate functions with a single argument containing all API endpoint parameters instead of one argument per parameter."
:::

## The generate target: inputs, outputs, cache

*When does the generator actually run?*

:::intuition
**A cache hit is the bank's photocopy drawer.** Before re-typing a statement, the clerk fingerprints the request (which account, which month). Same fingerprint as last time? Hand over the copy from the drawer. The fingerprint must cover everything that can change the statement, or customers get yesterday's copy.
:::

Step by step, for `npx nx run api-client:generate`:

1. Nx computes a **hash** from the target's `inputs`: the files matching each pattern, plus the command itself.
2. It looks the hash up in its local cache.
3. **Miss**: it runs the commands, then stores the terminal output and the `outputs` folder under that hash.
4. **Hit**: it restores the `outputs` folder and replays the stored terminal output. The generator never starts.

:::jargon inputs, outputs, cache, {workspaceRoot}, {projectRoot}
**`inputs`** is the list of things the hash covers; per the Nx docs, "If any of the inputs change, the cache is invalidated and the target is re-run." **`outputs`** is where the target writes files that Nx "should cache" and restore on a hit. **`"cache": true`** makes the target cacheable at all. **`{workspaceRoot}`** anchors a pattern at the repo root; **`{projectRoot}`** at this project's folder (`libs/api-client`).
:::

**`libs/api-client/project.json`** (new)
```json
{
  "name": "api-client",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "library",
  "sourceRoot": "libs/api-client/src",
  "tags": [],
  "implicitDependencies": ["api-contract"],
  "targets": {
    "generate": {
      "executor": "nx:run-commands",
      "cache": true,
      "inputs": [
        "{workspaceRoot}/libs/api-contract/openapi/**/*",
        "{workspaceRoot}/openapitools.json",
        "{projectRoot}/.openapi-generator-ignore"
      ],
      "outputs": ["{projectRoot}/src/generated"],
      "options": {
        "parallel": false,
        "commands": [
          "npx openapi-generator-cli generate -g typescript-angular -i libs/api-contract/openapi/ledger-api.yaml -o libs/api-client/src/generated --ignore-file-override=libs/api-client/.openapi-generator-ignore --additional-properties=ngVersion=22.2.5,providedIn=root,withInterfaces=true,fileNaming=kebab-case,useSingleRequestParameter=true,supportsES6=true",
          "rm -f libs/api-client/src/generated/package.json libs/api-client/src/generated/README.md libs/api-client/src/generated/git_push.sh libs/api-client/src/generated/.gitignore libs/api-client/src/generated/.npmignore"
        ]
      }
    }
  }
}
```

Reading the command: **`generate`** (the CLI subcommand), **`-g`** the generator, **`-i`** the input spec, **`-o`** the output folder, **`--ignore-file-override`** an `.openapi-generator-ignore` file (provided by the start tag) listing files not to write, **`--additional-properties`** the generator options as `key=value` pairs. **`commands`** with **`"parallel": false`** runs the two commands one after the other; the second deletes npm-package scaffolding that would confuse the workspace.

Checked, after `nx reset`: first run `Cache: 0/1 hit (0%)`, `Run duration: 1.2s`; second run `nx run api-client:generate [local cache]`, `Nx read the output from the cache instead of running the command for 1 out of 1 tasks.`, `Cache: 1/1 hit (100%)`, `Run duration: 7ms`.

Scaled to human time, with the cache hit as one minute:

| Operation | Really | Scaled |
|---|---|---|
| cache hit: restore `src/generated`, replay output | 7 ms | 1 minute |
| cache miss: start Java, generate the client | 1.2 s | ~2 h 51 min |

The miss costs about 171 times the hit: 1.2 s ÷ 7 ms ≈ 171, so 171 minutes. On a workspace with many generated clients, that is the difference between a coffee and an afternoon.

```diagram
{
  "figure": "4.8",
  "caption": "The first run pays for the generator; every later run with the same inputs only restores the folder.",
  "look": "Look at the third row: adding one YAML comment, which changes nothing in the generated code, is still a full miss. Nx hashes files, not meaning. Reverting the comment brings back the old hash, and a hit.",
  "type": "timeline",
  "width": 520,
  "legend": [
    { "role": "build", "label": "generator runs (miss)" },
    { "role": "infra", "label": "restored from cache (hit)" }
  ],
  "rows": [
    { "label": "1st run", "segments": [ { "from": 0, "to": 1.2, "label": "miss · 1.2 s", "role": "build" } ] },
    { "label": "2nd run", "segments": [ { "from": 0, "to": 0.08, "role": "infra" } ] },
    { "label": "YAML comment", "segments": [ { "from": 0, "to": 1.3, "label": "miss · 1.3 s", "role": "build", "accent": true } ] },
    { "label": "comment reverted", "segments": [ { "from": 0, "to": 0.08, "role": "infra" } ] }
  ],
  "ticks": [ 0, 0.5, 1, 1.5 ],
  "markers": [ { "t": 0.08, "label": "7–9 ms hits" } ],
  "axis": "seconds (Run duration)"
}
```

:::gotcha
**Inputs too narrow = stale code with a green tick.** If `openapitools.json` were not an input, bumping the generator to a new version would still produce a cache hit with the *old* generator's output. Every file that can change the result belongs in `inputs`. The opposite mistake, `outputs` pointing at the wrong folder, gives a "hit" that restores nothing.
:::

## Wiring it into the graph: dependsOn and implicitDependencies

*How does `nx build ledger-web` know to generate first, and how does Nx know the client depends on a YAML file?*

```diagram
{
  "figure": "4.9",
  "caption": "ledger-web's targets depend on api-client:generate, which depends, through an implicit edge, on the contract.",
  "look": "Look at the implicit edge: no TypeScript file imports the YAML, so Nx could never infer it. Without it, nx affected (lesson 32) would not know a contract change touches the Angular app.",
  "type": "boxes",
  "width": 520,
  "height": 210,
  "legend": [
    { "role": "build", "label": "contract / codegen" },
    { "role": "frontend", "label": "Angular targets" },
    { "line": "dashed", "label": "implicitDependencies" }
  ],
  "nodes": [
    { "id": "contract", "label": "api-contract", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 0, "w": 160, "h": 46 },
    { "id": "gen", "label": "api-client:generate", "sub": "cache: true", "role": "build", "mono": true, "accent": true, "x": 0, "y": 140, "w": 160, "h": 46 },
    { "id": "build", "label": "ledger-web:build", "role": "frontend", "mono": true, "x": 330, "y": 40, "w": 190, "h": 34 },
    { "id": "serve", "label": "ledger-web:serve", "role": "frontend", "mono": true, "x": 330, "y": 96, "w": 190, "h": 34 },
    { "id": "test", "label": "ledger-web:test", "role": "frontend", "mono": true, "x": 330, "y": 152, "w": 190, "h": 34 }
  ],
  "edges": [
    { "from": "gen", "to": "contract", "label": "implicit", "style": "dashed" },
    { "from": "build", "to": "gen", "label": "dependsOn", "style": "muted" },
    { "from": "serve", "to": "gen", "style": "muted" },
    { "from": "test", "to": "gen", "style": "muted" }
  ]
}
```

- **`dependsOn`** ("Targets can depend on other targets") in its object form `{ "projects": ["api-client"], "target": "generate" }` means "before this target, run `generate` on the project `api-client`". Added to `build`, `serve` and `test` in `apps/ledger-web/project.json`.
- **`implicitDependencies: ["api-contract"]`** adds a project-graph edge Nx cannot infer from imports ("Some dependencies cannot be deduced statically").

**`apps/ledger-web/project.json`** (added to each of `build`, `serve`, `test`)
```json
"dependsOn": [
  { "projects": ["api-client"], "target": "generate" }
]
```

Checked: `nx run-many -t test --projects=ledger-web` prints `nx run api-client:generate [local cache]` first, then `Test Files 15 passed (15)`, `Tests 50 passed (50)`, `Successfully ran target test for project ledger-web and 1 task it depends on`.

**What a contract change does now.** Checked: renaming `Account.balance` to `currentBalance` in the YAML and running `nx build ledger-web` runs `api-client:generate` (a miss), then fails with `TS2322` in `accounts-api.ts:18`, `:23` and `:27`: `Property 'balance' is missing in type '…/generated/model/account").Account'`. The Spring side fails the same way at `./mvnw compile` (lesson 25). One edit, two red builds, zero runtime surprises.

## Consuming the client: alias, adapter, base path

*How does app code import the client, and why not call `AccountsService` from components directly?*

- **Path alias.** `tsconfig.base.json` maps `"@ledger/api-client": ["./libs/api-client/src/index.ts"]`, and `libs/api-client/src/index.ts` is `export * from './generated';`. App code writes `import { AccountsService } from '@ledger/api-client'`, never a relative path into `libs/` (lesson 33 turns this into a real Nx library).
- **Adapter.** `AccountsApi` keeps the small method names components already use (`list()`, `get(id)`, `deposit(id, amount)`) and delegates. Components and stores do not change at all.
- **Base path.** The generated `BaseService` defaults to the contract's `servers` URL, `http://localhost:8080`. `provideApi('')` sets the `BASE_PATH` token to `''`, so requests stay relative (`/api/accounts`) and the dev proxy from lesson 17 forwards them.

**`apps/ledger-web/src/app/accounts/accounts-api.ts`** (after)
```ts
@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly accounts = inject(AccountsService);        // ← generated, from '@ledger/api-client'

  list(): Observable<Account[]> {
    return this.accounts.listAccounts();                      // ← generated Account is assignable to the app's Account
  }
  get(id: number): Observable<Account> {
    return this.accounts.getAccount({ id });                  // ← useSingleRequestParameter: one object
  }
  open(request: OpenAccountRequest): Observable<Account> {
    return this.accounts.openAccount({ openAccountRequest: request });
  }
  deposit(id: number, amount: string): Observable<Transaction> {
    return this.accounts.deposit({ id, depositRequest: { amount } });
  }
}
```

The return types are still the hand-written `Account` from phase 3. TypeScript compares shapes, not names, so the generated `Account` fits as long as the shapes agree, and stops fitting the moment the contract changes. That is the `TS2322` above.

:::gotcha
**Forget `provideApi('')` and every call goes to `http://localhost:8080` directly**, bypassing the proxy: the browser blocks it as a cross-origin request (CORS), and specs using `HttpTestingController` see absolute URLs instead of `/api/…`. That is why the start tag added `provideApi('')` to every HTTP spec.
:::

## Your task

:::recipe
All paths from the workspace root. The start tag added `libs/api-client/.openapi-generator-ignore`, the spec `accounts-api.lesson-26.spec.ts`, and `provideApi('')` in older HTTP specs.

1. Create **`libs/api-client/project.json`** exactly as shown above.
2. Create **`libs/api-client/src/index.ts`** containing `export * from './generated';`.
3. **`.gitignore`**: append `libs/api-client/src/generated/`. Then untrack any generated files an earlier step may have committed: `git rm -r -q --cached --ignore-unmatch libs/api-client/src/generated`.
4. Run `npx nx run api-client:generate` twice; the second run must say `[local cache]`.
5. **`tsconfig.base.json`**: set `"paths": { "@ledger/api-client": ["./libs/api-client/src/index.ts"] }`.
6. **`apps/ledger-web/project.json`**: add the `dependsOn` block above to the `build`, `serve` and `test` targets.
7. **`app.config.ts`**: `import { provideApi } from '@ledger/api-client';` and add `provideApi('')` after `provideHttpClient(withFetch())`.
8. **`accounts-api.ts`**: replace `HttpClient` with the generated `AccountsService`, exactly as above. **`transfers-api.ts`**: inject `TransfersService` and return `this.transfers.transfer({ transferRequest: request })`. Remove the now-unused `HttpClient` imports.
9. Run `npx nx run-many -t test --projects=ledger-web` and `npx nx build ledger-web`, then press **Check my work**.
:::

Checked: `npx nx show project api-client --json` on the answer key → `implicitDependencies: ['api-contract']`, `targets.generate.cache: true`, the three inputs and `outputs: ['{projectRoot}/src/generated']`.

What **Check my work** runs:

- **nx run api-client:generate produces the typescript-angular client; the second run is a cache hit**: deletes `src/generated`, runs `nx reset`, generates, asserts `api/accounts.service.ts` exists, generates again and looks for the cache-hit message.
- **Cached target with inputs/outputs, implicit dependency on the contract, dependsOn from ledger-web, path alias, adapters delegate to generated services, no stray generated files**: reads both `project.json` files (executor, `cache`, inputs containing the contract, outputs containing `src/generated`, `implicitDependencies`, `typescript-angular` with `ngVersion=22`, `providedIn=root`, `useSingleRequestParameter=true`, `dependsOn` on `build`/`serve`/`test`), `tsconfig.base.json`, `.gitignore`, `src/index.ts`; checks `package.json`, `README.md`, `git_push.sh` are absent from `src/generated`; checks `AccountsApi` imports `AccountsService` from `@ledger/api-client` and no longer calls `HttpClient`, `TransfersApi` uses `TransfersService`, `app.config.ts` calls `provideApi(`; and confirms the cache flag and implicit dependency through `nx show project`.
- **nx run-many -t test and nx build ledger-web pass through the generated client**: including `accounts-api.lesson-26.spec.ts`, which spies on the generated `listAccounts`/`deposit` and expects relative URLs.

## Where this fits

Both tiers now compile against code generated from one file. Lesson 27 serves that file in Swagger UI and adds a drift test against what Spring actually exposes. Lesson 32 returns to these `inputs`, `outputs` and the implicit edge to explain `nx affected` and the cache in depth.

## Answers to the opening questions

1. **An interface per schema and an `@Injectable` service per tag.** `Account.balance` is `string` where Java has `BigDecimal`; `readOnly` becomes `readonly`; enums become const objects; validation rules disappear; `AccountsService.deposit({ id, depositRequest })` mirrors `AccountsApi.deposit(id, depositRequest)`.
2. **By hashing the declared `inputs`.** Same hash: restore `outputs` and replay the log (7 ms). New hash: run the generator (1.2 s) and store the result.
3. **`dependsOn: [{ "projects": ["api-client"], "target": "generate" }]`** on `build`, `serve` and `test` runs `generate` first, usually as a cache hit.
4. **The adapter keeps components unaware of generated names**, and makes a contract change fail in one file. `provideApi('')` makes the generated services use relative URLs, so the dev proxy applies instead of a cross-origin call to `:8080`.
