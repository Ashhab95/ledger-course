---
id: "26"
slug: "26-generate-angular-client"
title: "Generating the Angular client as a cached Nx target"
phase: 4
minutes: 85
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
figures: 6
---

:::questions
1. **The second run never started.** After `nx reset`, `npx nx run api-client:generate --output-style=static` took 1.2 s. The same command again took 7 ms, printed `[local cache]`, and `libs/api-client/src/generated` was complete even though the generator, a Java program, never started. Where did the files come from?
2. **One rename, two red builds, four lines.** Rename `Account.balance` to `currentBalance` in the contract. `./mvnw compile` fails at `ApiMapper.java:[26,9]`; `nx build ledger-web` fails at `accounts-api.ts` lines 18, 23 and 27. The account card's template prints `account().balance` too. Why is it not on the list?
3. **Fine in Java, an error in TypeScript.** Add a required `memo` to `DepositRequest`. `ledger-app` compiles; `ledger-web` does not: `Property 'memo' is missing in type '{ amount: string; }'`. Why does the same contract change compile on one tier and not on the other?

*Write a guess for each before you read on. The first answer is a fingerprint. The second is one file that stands between the generated code and the rest of the app. The third is who builds the request object on each side.*
:::

Lesson 25 finished the Java half: Alice's 25.00 deposit is read into a generated `DepositRequest` and answered with a generated `Transaction`. The Angular half still sends it by hand. Lesson 19's `DepositForm` calls `AccountsApi.deposit(1, "25.00")`, which posts `{ amount }` with `HttpClient` to a URL it spells out itself, and reads the answer as the hand-written `Transaction` interface from lesson 19. This lesson generates the TypeScript side from the same YAML: models such as `account.ts` and `deposit-request.ts`, and one Angular service per tag such as `AccountsService`. Nx runs the generator as a cached target before every build, serve and test, and `AccountsApi` becomes a thin adapter over the generated service. At the end, one contract edit turns red in both compilers, and the deposit travels from a generated TypeScript type to a generated Java class and back.

## The Same Schema, Now in TypeScript

The `typescript-angular` generator reads the schemas lesson 24's `spring` generator read and writes one TypeScript **interface** per object schema. Figure 26.1 puts the two results for `Account` side by side; both are real output at the solution tag.

```ts
// libs/api-client/src/generated/model/account.ts (generated; the header comment is left out)
export interface Account {
    readonly id: number;        // integer/int64 → number; readOnly → readonly
    ownerName: string;          // in required → no "?"
    /**
     * A decimal amount as a string with two decimals (\"100.00\"). Never a floating-point number. …
     */
    balance: string;            // Money (string/number) → string; Java got BigDecimal
    openedAt: string;           // date-time → string; Java got Instant (typeMappings)
}
```

(The right-hand comments are added for reading; the Javadoc-style comment is `Money`'s description, copied by the generator.)

```diagram
{
  "figure": "26.1",
  "caption": "One Account schema, two generated types: Java gets runtime validation and rich types, TypeScript keeps only the shape.",
  "look": "Look at the bottom row of each side: the Java class enforces required at runtime with `@NotNull`, while the TypeScript interface expresses it only as a missing question mark that disappears once the code is compiled.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Account.java (spring)" },
    { "role": "frontend", "label": "account.ts (typescript-angular)" }
  ],
  "left": { "title": "Account.java", "spec": { "type": "stack", "layers": [
    { "label": "Long id", "sub": "readOnly: no @NotNull", "role": "backend", "mono": true },
    { "label": "BigDecimal balance", "sub": "exact decimal arithmetic", "role": "backend", "mono": true, "accent": true },
    { "label": "Instant openedAt", "role": "backend", "mono": true },
    { "label": "@NotNull getters", "sub": "checked on every request", "role": "backend", "mono": true }
  ] } },
  "right": { "title": "account.ts", "spec": { "type": "stack", "layers": [
    { "label": "readonly id: number", "role": "frontend", "mono": true },
    { "label": "balance: string", "sub": "digits only, no arithmetic", "role": "frontend", "mono": true },
    { "label": "openedAt: string", "role": "frontend", "mono": true },
    { "label": "no ? on required", "sub": "compile time only", "role": "frontend", "mono": true }
  ] } },
  "verdict": "Same wire value \"100.00\"; each tier gets the type its language can use."
}
```

The generator also writes one `@Injectable` service per tag: `AccountsService`, `BankService`, `TransactionsService` and `TransfersService`. Each one wraps `HttpClient` and knows every path, verb and body of its tag, so no Ledger file spells an account URL any more.

:::worked One operation, one TypeScript method
What does `operationId: deposit` on tag `Accounts` become in `api/accounts.service.ts`, and what does that method send for Alice's 25.00?

**Solution.** Read the generated code from the top (excerpt, real lines):

```ts
export interface DepositRequestParams {                      // accounts.serviceInterface.ts
    id: number;
    depositRequest: DepositRequest;
}

public deposit(requestParameters: DepositRequestParams, …): Observable<Transaction> {
    const id = requestParameters?.id;
    if (id === null || id === undefined) {
        throw new Error('Required parameter id was null or undefined when calling deposit.');
    }
    const depositRequest = requestParameters?.depositRequest;
    // … the same check for depositRequest, then Accept and Content-Type headers
    let localVarPath = `/api/accounts/${this.configuration.encodeParam({name: "id", value: id, …})}/deposits`;
    const { basePath, withCredentials } = this.configuration;
    return this.httpClient.request<Transaction>('post', `${basePath}${localVarPath}`,
        { body: depositRequest, … });
}
```

| Piece | From the contract |
|---|---|
| method name `deposit` | `operationId` |
| one argument `{ id, depositRequest }` | `useSingleRequestParameter=true`: path parameter plus body, named after their schemas |
| `/api/accounts/${…}/deposits` | the path template and the `AccountId` parameter |
| `Observable<Transaction>` | the `201` response schema |

Called as `deposit({ id: 1, depositRequest: { amount: '25.00' } })`, it posts `{"amount":"25.00"}` to `${basePath}/api/accounts/1/deposits`. Lesson 26's spec checks exactly that against the adapter: `expect(req.request.body).toEqual({ amount: '25.00' })`, and the spec passed when we ran it.
:::

The generator options are passed as `--additional-properties`. Defaults and descriptions are from the generator's documentation page:

| Option | Default | Ledger | Why |
|---|---|---|---|
| `ngVersion` | `22.0.0` | `22.2.5` | the generated code targets the installed Angular |
| `providedIn` | `root` | `root` | services are app-wide singletons, as `AccountsStore` is (lesson 16) |
| `withInterfaces` | `false` | `true` | also writes `AccountsServiceInterface` and the `…RequestParams` types |
| `fileNaming` | `camelCase` | `kebab-case` | `deposit-request.ts`, Angular's file style |
| `useSingleRequestParameter` | `false` | `true` | `deposit({ id, depositRequest })` instead of positional arguments |
| `supportsES6` | `false` | `true` | "Generate code that conforms to ES6." |

## What Exists on Disk After Each Generator

Both generators write only outputs, and git ignores both folders: `target/` since phase 1, and `libs/api-client/src/generated/` from this lesson's `.gitignore` line. Figure 26.2 is the phase so far as three snapshots of the workspace.

```diagram
{
  "figure": "26.2",
  "caption": "After lesson 23 only the contract exists; lesson 24 adds Java under Maven's target folder; lesson 26 adds TypeScript under the Nx library, both rebuilt from the same file.",
  "look": "Look at the left box: it is the same in all three panels and the only one committed to git. Each panel adds one generated folder, and each panel's crimson arrow is the one that lesson added; (c)'s is this lesson's.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "contract (committed)" },
    { "role": "backend", "label": "generated Java (ignored)" },
    { "role": "frontend", "label": "generated TypeScript (ignored)" },
    { "box": "dashed", "label": "absent" }
  ],
  "panels": [
    { "title": "(a) after lesson 23", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 26, "w": 150, "h": 44 },
        { "id": "j", "label": "ledger-contract/target", "sub": "absent", "role": "backend", "mono": true, "dashed": true, "x": 230, "y": 0, "w": 290, "h": 40 },
        { "id": "t", "label": "libs/api-client/src/generated", "sub": "absent", "role": "frontend", "mono": true, "dashed": true, "x": 230, "y": 56, "w": 290, "h": 40 }
      ]
    } },
    { "title": "(b) after lesson 24: `./mvnw compile`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 26, "w": 150, "h": 44 },
        { "id": "j", "label": "ledger-contract/target", "sub": "4 *Api + 12 models, 16 .class", "role": "backend", "mono": true, "x": 230, "y": 0, "w": 290, "h": 40 },
        { "id": "t", "label": "libs/api-client/src/generated", "sub": "absent", "role": "frontend", "mono": true, "dashed": true, "x": 230, "y": 56, "w": 290, "h": 40 }
      ],
      "edges": [ { "from": "y", "to": "j", "style": "accent", "via": [ { "x": 190, "y": 20 } ] } ]
    } },
    { "title": "(c) after lesson 26: `nx run api-client:generate`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 26, "w": 150, "h": 44 },
        { "id": "j", "label": "ledger-contract/target", "sub": "4 *Api + 12 models, 16 .class", "role": "backend", "mono": true, "x": 230, "y": 0, "w": 290, "h": 40 },
        { "id": "t", "label": "libs/api-client/src/generated", "sub": "34 files: api/ 9 · model/ 13 · root 12", "role": "frontend", "mono": true, "x": 230, "y": 56, "w": 290, "h": 40 }
      ],
      "edges": [ { "from": "y", "to": "j", "via": [ { "x": 190, "y": 20 } ] }, { "from": "y", "to": "t", "style": "accent", "via": [ { "x": 190, "y": 76 } ] } ]
    } }
  ]
}
```

The 34 files, counted at the solution tag: `api/` holds the four services, their four `…serviceInterface.ts` files and `api.ts`; `model/` holds the twelve models and `models.ts`; the root holds plumbing such as `provide-api.ts`, `configuration.ts` and `index.ts`, plus the generator's bookkeeping under `.openapi-generator/`.

:::trap A generated file in git is not a source file
Run the generator before you add the `.gitignore` line and `git status` shows the new folder as untracked; one `git add -A` later, it is committed, and from then on every regeneration shows up as a diff nobody wrote. The answer key never commits it at any tag. If you committed it by mistake, untrack it without deleting your copy: `git rm -r -q --cached --ignore-unmatch libs/api-client/src/generated`, then commit. `--cached` touches only the index, and `--ignore-unmatch` makes the command succeed when nothing was tracked.
:::

## Nx Runs the Generator Only When Its Inputs Change

The generate step becomes a target of a new Nx project, `libs/api-client/project.json`:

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

Reading the first command: **`generate`** is the CLI subcommand, **`-g`** the generator, **`-i`** the input spec, **`-o`** the output folder, **`--ignore-file-override`** the start tag's list of files not to write, and **`--additional-properties`** the options table above as `key=value` pairs. **`"parallel": false`** runs the two `commands` in order; the second deletes npm-package scaffolding that would confuse the workspace.

Three new keys make the target cacheable. **`inputs`** lists what the cache key covers; in the Nx docs' words, "If any of the inputs change, the cache is invalidated and the target is re-run." **`outputs`** names the folders Nx stores and restores. **`"cache": true`** turns caching on for this target. **`{workspaceRoot}`** anchors a pattern at the repository root, **`{projectRoot}`** at `libs/api-client`. Before running the target, Nx computes a **hash** from the input files and the command; if it has stored that hash before, it restores the outputs and replays the terminal output instead of running anything.

:::keyidea The cache key is a fingerprint of the inputs
Nx is the bank's photocopy drawer. Before re-typing a statement, the clerk fingerprints the request; same fingerprint as last time, hand over the stored copy. Every file that can change the result must be part of the fingerprint, or customers get yesterday's statement with today's date.
:::

Checked, after `nx reset`: the first run printed `Cache: 0/1 hit (0%)` and `Run duration: 1.2s`; the second `nx run api-client:generate [local cache]`, `Nx read the output from the cache instead of running the command for 1 out of 1 tasks.`, `Cache: 1/1 hit (100%)`, `Run duration: 7ms`. Scaled so that the hit takes one minute:

| Operation | Really | Scaled |
|---|---|---|
| hit: restore `src/generated`, replay the log | 7 ms | 1 minute |
| miss: start Java, generate the client | 1.2 s | about 2 h 51 min |

1.2 s ÷ 7 ms ≈ 171, so 171 minutes. (These are Nx's "Run duration" figures; the whole command, with Nx's own start-up, took 2.54 s and 0.66 s.)

```diagram
{
  "figure": "26.3",
  "caption": "The first run pays for the generator; every later run with the same inputs only restores the folder.",
  "look": "Look at the third row: one added YAML comment, which changes nothing in the generated code, is still a full miss. Nx hashes files, not meaning. Reverting the comment brings back the old hash, and a hit.",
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

:::trap A cache hit is not proof the output is current
If `openapitools.json` were missing from `inputs`, bumping the generator version would still hash to the old key, and Nx would restore the old generator's output with a green tick. Every file that can change the result belongs in `inputs`. The opposite mistake, `outputs` naming the wrong folder, gives a hit that restores nothing.
:::

## dependsOn Puts Generation Before Every Build

The generated folder is git-ignored, so a fresh clone has no client, and `nx build ledger-web` would fail on its first import. Each of `ledger-web`'s `build`, `serve` and `test` targets therefore gets a **`dependsOn`** entry, the Nx docs' "Targets can depend on other targets": before this target, run `generate` on the project `api-client`.

```json
"dependsOn": [
  { "projects": ["api-client"], "target": "generate" }
]
```

`implicitDependencies: ["api-contract"]` in `libs/api-client/project.json` adds the edge Nx cannot infer: "Some dependencies cannot be deduced statically", and no TypeScript file imports a YAML file. Without it, `nx affected` (lesson 32) would not know that a contract change touches the Angular app (Figure 26.4).

```diagram
{
  "figure": "26.4",
  "caption": "`ledger-web`'s targets depend on `api-client:generate`, which depends, through an implicit edge, on the contract.",
  "look": "Look at the implicit edge: no TypeScript file imports the YAML, so Nx could never infer it. It is declared by hand, and it is what links a YAML edit to the Angular app.",
  "type": "boxes",
  "width": 520,
  "height": 210,
  "legend": [
    { "role": "build", "label": "contract / codegen" },
    { "role": "frontend", "label": "Angular targets" },
    { "line": "dashed", "label": "implicitDependencies" },
    { "line": "muted", "label": "dependsOn" }
  ],
  "nodes": [
    { "id": "contract", "label": "api-contract", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 0, "w": 160, "h": 46 },
    { "id": "gen", "label": "api-client:generate", "sub": "cache: true", "role": "build", "mono": true, "accent": true, "x": 0, "y": 146, "w": 160, "h": 46 },
    { "id": "build", "label": "ledger-web:build", "role": "frontend", "mono": true, "x": 330, "y": 40, "w": 190, "h": 34 },
    { "id": "serve", "label": "ledger-web:serve", "role": "frontend", "mono": true, "x": 330, "y": 96, "w": 190, "h": 34 },
    { "id": "test", "label": "ledger-web:test", "role": "frontend", "mono": true, "x": 330, "y": 152, "w": 190, "h": 34 }
  ],
  "edges": [
    { "from": "gen", "to": "contract", "label": "implicit", "style": "dashed" },
    { "from": "build", "to": "gen", "style": "muted", "via": [ { "x": 280, "y": 57 }, { "x": 280, "y": 169 } ] },
    { "from": "serve", "to": "gen", "style": "muted", "via": [ { "x": 280, "y": 113 }, { "x": 280, "y": 169 } ] },
    { "from": "test", "to": "gen", "label": "dependsOn", "style": "muted" }
  ]
}
```

Checked: `nx run-many -t test --projects=ledger-web` printed `nx run api-client:generate [local cache]` first, then `Test Files 15 passed (15)`, `Tests 51 passed (51)` and `Successfully ran target test for project ledger-web and 1 task it depends on`.

## Alice's Deposit, End to End

The app imports the client through a TypeScript **path alias**: `tsconfig.base.json` maps `"@ledger/api-client"` to `./libs/api-client/src/index.ts`, whose one line is `export * from './generated';`. App code writes `import { AccountsService } from '@ledger/api-client'`, never a relative path into `libs/` (lesson 33 turns this into a real Nx library). `AccountsApi` keeps the small method names lesson 17 gave it and delegates:

```ts
@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly accounts = inject(AccountsService);       // generated, from '@ledger/api-client'

  list(): Observable<Account[]> {
    return this.accounts.listAccounts();                     // line 18
  }

  get(id: number): Observable<Account> {
    // useSingleRequestParameter: every operation takes ONE object named after its parameters.
    return this.accounts.getAccount({ id });                 // line 23
  }

  open(request: OpenAccountRequest): Observable<Account> {
    return this.accounts.openAccount({ openAccountRequest: request });   // line 27
  }

  /** `amount` is already a money string ("25.00"): the contract says string/number, never a float. */
  deposit(id: number, amount: string): Observable<Transaction> {
    return this.accounts.deposit({ id, depositRequest: { amount } });    // line 32
  }
}
```

(Excerpt of `accounts/accounts-api.ts` with imports and the class comment left out; the line-number comments are added.) The return types are still the app's own `Account` and `Transaction` from phase 3. TypeScript compares shapes, not names, so a generated `Account` is assignable to the app's `Account` while the shapes agree. One more line makes the URLs work: the generated `BaseService` defaults to the contract's `servers` URL, `http://localhost:8080`, and `provideApi('')` in `app.config.ts`, after `provideHttpClient()`, sets that base path to `''` so requests stay relative and lesson 17's proxy forwards them.

:::worked The whole trip, with every type
Alice types 25 into the deposit form and submits. List each hop and the type that holds the money.

**Solution.** Figure 26.5 draws the same eight hops.

| Hop | Code | The money is |
|---|---|---|
| 1 | `DepositForm.submit()` (lesson 19) | `number` 25 → `amount.toFixed(2)` = `"25.00"` |
| 2 | `AccountsApi.deposit(1, "25.00")` | `string` |
| 3 | generated `AccountsService.deposit({ id: 1, depositRequest: { amount: "25.00" } })` | `DepositRequest.amount: string` |
| 4 | `HttpClient` → proxy → `:8080` | JSON `{"amount":"25.00"}` |
| 5 | Jackson → generated `DepositRequest.java` (lesson 25) | `BigDecimal 25.00`, `@DecimalMin` passes |
| 6 | `AccountService` → `ApiMapper` → generated `Transaction.java` | `BigDecimal 125.00` |
| 7 | `MoneySerializer` → `201` | JSON `"balanceAfter":"125.00"` |
| 8 | `next(transaction)` → `store.upsert({ …, balance: transaction.balanceAfter })` | `string` `"125.00"` |

Both ends of the wire are generated from `DepositRequest` and `Transaction` in one file; only hops 1, 2, 6 and 8 are Ledger's own code. Against the running answer key, the backend's half (hops 4 to 7, sent with `curl`) answered `201` with `"balanceAfter":"125.00"`; hop 8 is lesson 19's code, unchanged.
:::

```diagram
{
  "figure": "26.5",
  "caption": "Alice's deposit leaves Angular as a generated TypeScript `DepositRequest` and arrives in Spring as a generated Java `DepositRequest`; the answer makes the same trip back as `Transaction`.",
  "look": "Look at messages 4 and 7, the only two that cross the network: the crimson request leaves the generated TypeScript service and lands in a generated Java class built from the same schema, and the answer leaves a generated Java class and ends, at 8, in a store that reads it as the app's own type. The badges are the worked example's hops.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular, hand-written" },
    { "role": "build", "label": "generated from the contract" },
    { "role": "backend", "label": "Spring" },
    { "line": "dashed", "label": "answer" }
  ],
  "actors": [
    { "id": "form", "label": "DepositForm", "sub": "lesson 19", "role": "frontend", "mono": true },
    { "id": "adapter", "label": "AccountsApi", "sub": "adapter", "role": "frontend", "mono": true },
    { "id": "gen", "label": "AccountsService", "sub": "generated", "role": "build", "mono": true },
    { "id": "ctl", "label": "Spring", "sub": ":8080", "role": "backend" }
  ],
  "messages": [
    { "from": "form", "to": "form", "label": "toFixed(2)", "mono": true, "step": 1 },
    { "from": "form", "to": "adapter", "label": "deposit(1, \"25.00\")", "mono": true, "step": 2 },
    { "from": "adapter", "to": "gen", "label": "{ amount: \"25.00\" }", "mono": true, "step": 3 },
    { "from": "gen", "to": "ctl", "label": "POST {\"amount\":\"25.00\"}", "mono": true, "style": "accent", "step": 4 },
    { "from": "ctl", "to": "ctl", "label": "DepositRequest.java", "mono": true, "step": 5 },
    { "from": "ctl", "to": "ctl", "label": "Transaction.java", "mono": true, "step": 6 },
    { "from": "ctl", "to": "gen", "label": "201 \"125.00\"", "mono": true, "style": "dashed", "step": 7 },
    { "from": "gen", "to": "adapter", "label": "Transaction", "mono": true, "style": "dashed" },
    { "from": "adapter", "to": "form", "label": "next(transaction)", "mono": true, "style": "dashed" },
    { "from": "form", "to": "form", "label": "store.upsert(…)", "mono": true, "step": 8 }
  ],
  "notes": [ { "over": "ctl", "after": 4, "text": "BigDecimal 25.00" } ]
}
```

:::yourturn Forget the base path
Comment out `provideApi('')` in `app.config.ts`, run `npx nx serve ledger-web` with the backend up, and open the accounts page. (a) Which URL does the Network tab show for the account list? (b) What does the page show? (c) Why did the start tag add `provideApi('')` to the older HTTP specs as well? Restore the line afterwards.

---

(a) `http://localhost:8080/api/accounts`: without the token, the generated `BaseService` uses the contract's `servers` URL as its base path. (b) The red banner from lesson 17: the request goes straight to port 8080 from a page on port 4200, and the browser withholds the response because Spring sends no CORS header. The proxy is never asked. (c) Those specs use `HttpTestingController.expectOne('/api/…')` with relative URLs; without `provideApi('')` the generated services request absolute URLs and every `expectOne` fails to match.
:::

## A Contract Change Now Fails on Both Tiers

This is what the phase was for. Rename `Account.balance` to `currentBalance` in the YAML and build both tiers (Figure 26.6). When we did, Maven regenerated `Account.java` and stopped at `ApiMapper.java:[26,9] cannot find symbol`, `symbol: method balance(java.math.BigDecimal)`; Nx ran `api-client:generate` (a cache miss, since the YAML changed) and the Angular build stopped with `TS2322` at `accounts-api.ts:18:4`, `:23:4` and `:27:4`: `Property 'balance' is missing in type '…/generated/model/account").Account' but required in type '…/app/accounts/account").Account'`.

```diagram
{
  "figure": "26.6",
  "caption": "One renamed property in the contract becomes one compile error in Java and three in TypeScript, each in the single file that converts generated types into the app's own.",
  "look": "Look at the bottom row: the services, the entity, the card and the store all still compile. The mapper and the adapter are the only places generated types meet hand-written ones, so they are the only places that break.",
  "type": "boxes",
  "width": 520,
  "height": 300,
  "legend": [
    { "role": "build", "label": "contract / generated" },
    { "role": "failure", "label": "compile error" },
    { "role": "neutral", "label": "still compiles" },
    { "line": "dashed", "label": "regenerated" }
  ],
  "nodes": [
    { "id": "y", "label": "balance → currentBalance", "sub": "ledger-api.yaml", "role": "build", "mono": true, "accent": true, "x": 150, "y": 0, "w": 220, "h": 44 },
    { "id": "j", "label": "Account.java", "sub": "no balance(…) setter", "role": "build", "mono": true, "x": 0, "y": 86, "w": 220, "h": 44 },
    { "id": "t", "label": "account.ts", "sub": "no balance property", "role": "build", "mono": true, "x": 300, "y": 86, "w": 220, "h": 44 },
    { "id": "je", "label": "ApiMapper.java:[26,9]", "sub": "cannot find symbol", "role": "failure", "mono": true, "x": 0, "y": 172, "w": 220, "h": 44 },
    { "id": "te", "label": "accounts-api.ts:18, 23, 27", "sub": "TS2322", "role": "failure", "mono": true, "x": 300, "y": 172, "w": 220, "h": 44 },
    { "id": "jo", "label": "AccountService, entity", "sub": "ledger-core: unaffected", "role": "neutral", "x": 0, "y": 256, "w": 220, "h": 44 },
    { "id": "to", "label": "account-card, store", "sub": "use the app's Account", "role": "neutral", "x": 300, "y": 256, "w": 220, "h": 44 }
  ],
  "edges": [
    { "from": "y", "to": "j", "label": "mvn", "style": "dashed" },
    { "from": "y", "to": "t", "label": "nx", "style": "dashed" },
    { "from": "j", "to": "je", "label": "javac", "style": "muted" },
    { "from": "t", "to": "te", "label": "tsc", "style": "muted" }
  ]
}
```

:::keyidea Adapters decide where a contract change lands
Generated types enter the hand-written app in exactly two files, `ApiMapper` on the server and the `…Api` adapters in the browser. A contract change therefore fails in those files and nowhere else, which is both the diagnosis (look there first) and the design rule (keep it that way).
:::

:::yourturn Which file fails first, in TypeScript?
Repeat lesson 25's experiment on the Angular side. Change the YAML, run `npx nx build ledger-web`, and revert with `git checkout -- libs/api-contract` each time. (a) Rename `DepositRequest.amount` to `value`. Does `deposit-form.ts`, which owns the amount, fail? (b) Add a required string `memo` to `DepositRequest`.

---

(a) Only `accounts-api.ts:32:57`: `TS2769: No overload matches this call` with `Object literal may only specify known properties, and 'amount' does not exist in type 'DepositRequest'`. `deposit-form.ts` calls `AccountsApi.deposit(id, amount)`, whose signature did not change, so the adapter absorbs the rename. (b) Again only `accounts-api.ts:32:39`: `Property 'memo' is missing in type '{ amount: string; }' but required in type 'DepositRequest'`. Both are the outputs we got. Lesson 25 showed the same change compiling in Java and failing only in the tests.
:::

:::yourturn Why the tiers disagree about memo
Explain the third opening question: why does a new required request field break the TypeScript build but not the Java build?

---

Each tier only fails where it *constructs* a value of the changed type. The browser builds the request: `accounts-api.ts` writes the object literal `{ amount }`, and TypeScript checks it against the regenerated `DepositRequest`, which now requires `memo`. The server only *receives* the request: no Java code calls `new DepositRequest(…)`, and reading `getAmount()` still compiles. Java enforces `required` at runtime instead, as `@NotNull` on `getMemo()`, which is why lesson 25's deposit tests answered `400`.
:::

:::tryit Watch the cache notice the contract
Run `npx nx run api-client:generate --output-style=static` twice, then add a comment line `# cache test` at the end of `ledger-api.yaml` and run it again, then delete the line and run it a fourth time.

**Predict first.** Hit or miss for each of the four runs, and does the generated code differ between runs three and four?

**Where to look.** The summary lines `Cache: …` and `Run duration: …`. When we ran it, starting after `nx reset`: miss, hit, miss (1.3 s), hit (9 ms). The comment changed no generated file, but it changed an input's hash. The fourth run is a hit because the file's contents, and so its hash, are back to what Nx stored after the second run.
:::

## Your task

:::recipe
All paths from the workspace root. The start tag added `libs/api-client/.openapi-generator-ignore`, the spec `accounts-api.lesson-26.spec.ts`, and `provideApi('')` in the older HTTP specs.

1. Create **`libs/api-client/project.json`** exactly as shown above.
2. Create **`libs/api-client/src/index.ts`** containing `export * from './generated';`.
3. **`.gitignore`**: append `libs/api-client/src/generated/` before you generate anything (see the trap above if you already committed the folder).
4. Run `npx nx run api-client:generate --output-style=static` twice; the second run must say `[local cache]`.
5. **`tsconfig.base.json`**: set `"paths": { "@ledger/api-client": ["./libs/api-client/src/index.ts"] }`.
6. **`apps/ledger-web/project.json`**: add the `dependsOn` block above to the `build`, `serve` and `test` targets.
7. **`app.config.ts`**: `import { provideApi } from '@ledger/api-client';` and add `provideApi('')` after `provideHttpClient()`.
8. **`accounts-api.ts`**: replace `HttpClient` with the generated `AccountsService`, exactly as above. **`transfers-api.ts`**: inject `TransfersService` and return `this.transfers.transfer({ transferRequest: request })`. Remove the now-unused `HttpClient` imports.
9. Run `npx nx run-many -t test --projects=ledger-web` and `npx nx build ledger-web`, then press **Check my work** (or `npm run check -- 26 --repo practice`).
:::

Checked on the answer key: `npx nx show project api-client --json` → `implicitDependencies: ['api-contract']`, `targets.generate.cache: true`, the three inputs and `outputs: ['{projectRoot}/src/generated']`. **Check my work** deletes `src/generated`, runs `nx reset`, generates, asserts `api/accounts.service.ts` exists, and generates again looking for the cache-hit message; then reads both `project.json` files, `tsconfig.base.json`, `.gitignore` and `src/index.ts`, checks that `package.json`, `README.md` and `git_push.sh` are absent from `src/generated`, that the adapters use the generated services and `app.config.ts` calls `provideApi(`; and finally runs the `ledger-web` tests and build.

:::answers
1. From Nx's local cache. The target's `inputs` (the contract folder, `openapitools.json`, the ignore file) and its command hashed to a key Nx had stored after the first run, together with the `outputs` folder and the log. A hit restores `src/generated` and replays the log; the generator never starts.
2. The account card, the store and the pages use the app's own `Account` interface, which did not change. Generated types meet the app's types in exactly one place, the adapter `AccountsApi`, where each method returns a generated `Account` as an app `Account`. Lines 18, 23 and 27 are those three returns; on the server, the mapper is the single equivalent.
3. Each tier fails where it constructs the changed type. The browser builds the request object (`{ amount }` in `accounts-api.ts`), so TypeScript sees the missing `memo` at compile time. The server only reads the request; no Java code constructs a `DepositRequest`, so it compiles, and enforces `required` at runtime with `@NotNull`, which is why the old request bodies now get `400`.

*One contract, two generators, and two adapters where the generated types meet the app: a change is caught at compile time, in a place you can predict.*
:::

## Takeaways

1. `typescript-angular` turns the same schemas into interfaces (money as `string`, no runtime validation) and one `@Injectable` service per tag; `AccountsApi` becomes an adapter over `AccountsService`, and `provideApi('')` keeps its URLs relative for the proxy.
2. `api-client:generate` is a cached `nx:run-commands` target: Nx hashes its `inputs` and restores its `outputs` on a hit (7 ms instead of 1.2 s). `dependsOn` runs it before `ledger-web`'s build, serve and test; `implicitDependencies` links it to the contract. Its output is never committed.
3. With both tiers generated, a contract change fails at compile time in the mapper or the adapter, wherever generated types are constructed or converted; what is only received is checked at runtime by `@NotNull` instead.

## Suggested reading

- [openapi-generator — typescript-angular](https://openapi-generator.tech/docs/generators/typescript-angular): the options table; `useSingleRequestParameter` and `withInterfaces` are the two that change the generated API most.
- [Nx — inputs](https://nx.dev/docs/reference/inputs): how a target's cache key is built, and `{workspaceRoot}` / `{projectRoot}`.
- [Nx — cache task results](https://nx.dev/docs/features/cache-task-results): what a hit restores, and how to see it.
- [Nx — project configuration](https://nx.dev/docs/reference/project-configuration): `outputs`, `cache`, `dependsOn` (object form) and `implicitDependencies`.
- [Nx — configuring tasks](https://nx.dev/docs/getting-started/tutorials/configuring-tasks): the tutorial view of `dependsOn` as task ordering, which lesson 32 builds on.
