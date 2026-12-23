---
id: "29"
slug: "29-generate-angular-client"
title: "Generating the Angular client as a cached Nx target"
phase: 4
minutes: 95
format: 3
concepts:
  - { name: "openapi-generator — typescript-angular options", url: "https://openapi-generator.tech/docs/generators/typescript-angular" }
  - { name: "Nx — project configuration (dependsOn, implicitDependencies)", url: "https://nx.dev/docs/reference/project-configuration" }
  - { name: "Nx — inputs", url: "https://nx.dev/docs/reference/inputs" }
  - { name: "Nx — cache task results", url: "https://nx.dev/docs/features/cache-task-results" }
files:
  - "libs/api-client/project.json"
  - "libs/api-client/src/index.ts"
  - "apps/ledger-web/project.json"
  - "tsconfig.base.json"
  - ".gitignore"
  - "apps/ledger-web/src/app/app.config.ts"
  - "apps/ledger-web/src/app/accounts/accounts-api.ts"
  - "apps/ledger-web/src/app/transfers/transfers-api.ts"
prereqs: ["26", "28", "20", "19"]
figures: 7
deferred:
  - { what: "the project graph, named inputs shared by many targets, and `nx affected`: which projects a contract change touches", where: "lesson 35" }
  - { what: "the path alias `@ledger/api-client` as the public door of a real Nx library", where: "lesson 36" }
  - { what: "the running server compared with the contract, and an operation that no controller implements", where: "lesson 30" }
---

After lesson 28, the server side of Ledger follows the contract: every window clerk signs the checklist printed from `ledger-api.yaml`, and a contract change the server does not follow stops the Maven build. The browser side does not follow it yet. Lesson 20's `AccountsApi` still types every address by hand (`/api/accounts/${id}/deposits`) and reads the replies into interfaces that lesson 18 wrote by hand, so the counter can drift from the contract exactly as the clerk could before lesson 28. This lesson prints the counter's slip pads from the same master template: a TypeScript client, generated into `libs/api-client` by a print run that Nx starts before every build, test and serve, and remembers so it does not repeat work. At the end, the same one-word change to the contract turns both builds red, the Java one and the TypeScript one, before anything runs.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "api-client",
  "builtThrough": "29",
  "figure": "29.1",
  "caption": "This lesson adds `libs/api-client`, the Angular side's printed copy of the contract, which the Angular app imports.",
  "look": "Look at the contract in the middle: after this lesson both of its dashed \"generates\" arrows lead to something real, the crimson client on the left and `ledger-contract` on the right. Nothing on the left is written by hand from the contract any more."
}
```

Figure 29.1 is the workspace map again. Lesson 28 worked in the right-hand column; this lesson works in the left-hand one, where the Angular app lives, and fills in the last box that was still dashed under the contract. This is the lesson where Spring, OpenAPI and Angular meet in one picture, so it is worth looking at that picture before any code.

## One template, two print runs

Lesson 26 described the bank's printed slip form as one master template that both sides read. So far only one side reads it. Here is the whole joining, as it will stand at the end of this lesson.

```diagram
{
  "figure": "29.2",
  "type": "boxes",
  "width": 520,
  "caption": "One contract file is printed twice: by Maven into Java for the server, and by Nx into TypeScript for the browser; hand-written code on each side uses only the printed pieces.",
  "look": "Look at the two columns: they are mirror images, and the only box they share is the contract at the top. The crimson arrow is this lesson's print run, run by Nx; the matching arrow on the right is lesson 27's, run by Maven.",
  "legend": [
    { "role": "build", "label": "the contract (template)" },
    { "role": "frontend", "label": "browser code, printed or hand-written" },
    { "role": "backend", "label": "server code, printed or hand-written" },
    { "line": "dashed", "label": "printed from" }
  ],
  "nodes": [
    { "id": "y", "label": "ledger-api.yaml", "sub": "libs/api-contract", "role": "build", "mono": true, "x": 175, "y": 0, "w": 170, "h": 44 },
    { "id": "ts", "label": "libs/api-client", "sub": "printed · AccountsService, account.ts", "role": "frontend", "mono": true, "x": 0, "y": 110, "w": 210, "h": 44 },
    { "id": "j", "label": "ledger-contract", "sub": "printed · AccountsApi, Account.java", "role": "backend", "mono": true, "x": 310, "y": 110, "w": 210, "h": 44 },
    { "id": "a", "label": "AccountsApi (adapter)", "sub": "apps/ledger-web", "role": "frontend", "mono": true, "x": 0, "y": 220, "w": 200, "h": 44 },
    { "id": "c", "label": "AccountController", "sub": "ledger-app", "role": "backend", "mono": true, "x": 320, "y": 220, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "y", "to": "ts", "label": "Nx", "style": "accent" },
    { "from": "y", "to": "j", "label": "Maven", "style": "dashed" },
    { "from": "a", "to": "ts", "label": "calls", "style": "muted" },
    { "from": "c", "to": "j", "label": "implements", "style": "muted" },
    { "from": "a", "to": "c", "label": "HTTP" }
  ]
}
```

Read it from the top. The contract is printed twice. On the right, Maven's print shop (lesson 27) writes Java into `ledger-contract`, and the clerk implements it (lesson 28). On the left, a second print run writes TypeScript into `libs/api-client`, and the counter's own small service calls it. The only thing that crosses between the columns is the bottom arrow, an HTTP request. Both ends of that arrow are printed from the same schema, so the slip the counter fills in and the slip the clerk reads cannot disagree without one of the two builds noticing.

The print run on the left uses the same generator program as lesson 26's `validate` target, `openapi-generator-cli`, with a different output language. Lesson 27's Java print used the generator called `spring`; this one uses the generator called `typescript-angular`. Same template, different pad.

## What the counter's slip pads look like

Start with what comes out. For every object schema in the contract, the TypeScript generator writes one TypeScript interface, the kind lesson 18 wrote by hand for `Account`: a description of an object's shape (field names and their types) that exists only while TypeScript checks your code and is erased when it compiles to JavaScript. Here is the printed `Account`, next to what Maven printed from the same schema:

```ts
// libs/api-client/src/generated/model/account.ts (printed; the header comment is left out)
export interface Account {
    readonly id: number;        // readOnly in the contract → readonly here
    ownerName: string;          // listed under required → no "?"
    /**
     * A decimal amount as a string with two decimals (\"100.00\"). Never a floating-point number. …
     */
    balance: string;            // Money → string; Java got BigDecimal
    openedAt: string;           // a date-time arrives as a string; Java got Instant
}
```

(The right-hand comments are ours; the comment block above `balance` is `Money`'s description, which the generator copies.)

```diagram
{
  "figure": "29.3",
  "type": "compare",
  "width": 520,
  "caption": "One `Account` schema, two printed types: Java gets runtime checks and rich types, TypeScript gets the shape only.",
  "look": "Look at the bottom row on each side. The Java class checks `required` on every request with `@NotNull`; the TypeScript interface says it only by leaving out a question mark, which the compiler checks and the running browser never sees.",
  "legend": [
    { "role": "backend", "label": "Account.java (spring generator)" },
    { "role": "frontend", "label": "account.ts (typescript-angular)" }
  ],
  "left": { "title": "Account.java", "spec": { "type": "stack", "layers": [
    { "label": "Long id", "role": "backend", "mono": true },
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
  "verdict": "The same wire value \"100.00\"; each side gets the type its language can use."
}
```

Each side gets the type its language can honour. Java has `BigDecimal`, so money becomes exact decimal arithmetic on the server. JavaScript has no decimal type, and lesson 14 decided money never travels as a floating-point number, so on the counter it stays the string `"100.00"`. Validation rules such as `minimum: 0.01` leave no trace in TypeScript at all: an interface describes shape, not values. The counter's courtesy checks remain lesson 22's form validators, and the binding check remains the clerk's.

The generator also writes one Angular service per group of slips: `AccountsService`, `BankService`, `TransactionsService` and `TransfersService`. Each is an injectable service (lesson 19) that wraps `HttpClient` (lesson 20) and knows every path, verb and body of its group, so no Ledger file needs to spell an address again. Its deposit method, in short:

```ts
// libs/api-client/src/generated/api/accounts.service.ts (printed; excerpt)
public deposit(requestParameters: DepositRequestParams, …): Observable<Transaction> {
    const id = requestParameters?.id;                       // checked: throws if missing
    const depositRequest = requestParameters?.depositRequest;
    let localVarPath = `/api/accounts/${…id…}/deposits`;     // the path, from the contract
    return this.httpClient.request<Transaction>('post', `${basePath}${localVarPath}`,
        { body: depositRequest, … });                       // the body is the printed DepositRequest
}
```

Every piece comes from the contract: the method name is the `operationId`, the return type is the `201` reply's schema, and the one argument is an object holding the path parameter and the body, `{ id, depositRequest }`. Called as `deposit({ id: 1, depositRequest: { amount: '25.00' } })`, it posts `{"amount":"25.00"}` to `/api/accounts/1/deposits`, exactly what lesson 22's form sent by hand.

The generator has a long option list. Ledger sets six of them (the Angular version to target, one argument object per call, file names in Angular's kebab-case style, and three more); they sit in one line of the target below, and you look them up on the generator's documentation page when you need to change one.

:::trap A printed file is not a source file
Everything under `libs/api-client/src/generated` is output, like a `.class` file or the Java under `target/` (lesson 27). Never edit it: the next print run overwrites it. Never commit it either: your task adds the folder to `.gitignore` before the first print run. If you ran the generator first and then committed with `git add -A`, the folder is now tracked, and every regeneration will show up as a change nobody wrote; `git rm -r -q --cached libs/api-client/src/generated` untracks it without deleting your copy.
:::

## The print run as an Nx target

Who runs the generator, and when? In lesson 26 you added a target to `libs/api-contract/project.json`: a named job, `validate`, that Nx runs with `npx nx run api-contract:validate`, using the executor `nx:run-commands`, which runs a shell command. The print run is the same kind of job. It belongs to a new Nx project, `api-client`, whose `project.json` your task creates:

```json libs/api-client/project.json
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

Read it in three bands, the way lesson 02 read a POM.

- **The two commands** at the bottom are the print run itself. The first says, as a whole: "run the generator `typescript-angular` on the contract and write the result into `libs/api-client/src/generated`, with Ledger's six options". The second deletes a few files the generator writes for publishing a stand-alone npm package, which would only confuse the workspace. `"parallel": false` makes the two run in that order. The flags of the first command are lookup; you will not memorise them.
- **The top** says what this project is: a library called `api-client` whose code lives in `libs/api-client/src`, and which depends on the project `api-contract` (more on that line below).
- **The middle three keys**, `cache`, `inputs` and `outputs`, are the new idea of this lesson. They let Nx skip the print run when nothing has changed.

## Nx remembers the last print run

Printing takes a second or two, and Nx will run this target before every build, every test run and every start of the dev server, dozens of times a day. Almost every time, the contract has not changed since the last run, so the printed files would come out identical.

Picture the print shop keeping the last print run in a drawer, with a label on the drawer: a fingerprint of everything that went into that run (the template, the printing instructions). When a new order arrives, the shop takes the fingerprint of the order first. If it matches the label, the shop hands over the copy from the drawer without starting the press. If anything in the template changed, even a comment, the fingerprint is different, the press runs, and the new prints go into the drawer with the new label.

That is the Nx **cache**. The three keys say what goes into it:

- `"cache": true` turns it on for this target.
- `inputs` lists the files whose contents make up the fingerprint (Nx calls it a **hash**): the contract folder, `openapitools.json` (which pins the generator's version, lesson 26) and the ignore file. `{workspaceRoot}` means "from the top of the repository" and `{projectRoot}` means "from `libs/api-client`". Nx adds the command itself to the hash.
- `outputs` names the folder Nx puts in the drawer and takes out again: `libs/api-client/src/generated`.

Here is what it looks like. After `npx nx reset`, which empties the cache, we ran the target twice:

```terminal
$ npx nx run api-client:generate --output-style=static
> nx run api-client:generate
 NX   Successfully ran target generate for project api-client
  Run duration:      1.2s
  Cache:             0/1 hit (0%)
$ npx nx run api-client:generate --output-style=static
> nx run api-client:generate  [local cache]
 NX   Successfully ran target generate for project api-client
Nx read the output from the cache instead of running the command for 1 out of 1 tasks.
  Run duration:      7ms
  Cache:             1/1 hit (100%)
```

(Trimmed to the lines that matter; `--output-style=static` asks Nx for plain, non-animated output.) The second run never started the generator, which is a Java program: Nx restored the folder from its cache and replayed the first run's terminal output. If one second of real time were one minute, the hit would take under half a second, and the miss over a minute: 1.2 s ÷ 7 ms ≈ 171 times longer.

```diagram
{
  "figure": "29.4",
  "type": "timeline",
  "width": 520,
  "caption": "The first run pays for the generator; every later run with the same inputs only restores the folder, and any change to an input, even a comment, is a full run again.",
  "look": "Look at the third row: one added comment line in the YAML changes nothing in the printed code and is still a miss. Nx fingerprints files, not meaning. Removing the comment restores the old fingerprint, and the fourth run is a hit again.",
  "legend": [
    { "role": "build", "label": "generator runs (miss)" },
    { "role": "infra", "label": "restored from the cache (hit)" }
  ],
  "rows": [
    { "label": "1st run", "segments": [ { "from": 0, "to": 1.2, "label": "miss · 1.2 s", "role": "build" } ] },
    { "label": "2nd run", "segments": [ { "from": 0, "to": 0.08, "role": "infra" } ] },
    { "label": "YAML comment", "segments": [ { "from": 0, "to": 1.3, "label": "miss · 1.3 s", "role": "build", "accent": true } ] },
    { "label": "comment removed", "segments": [ { "from": 0, "to": 0.08, "role": "infra" } ] }
  ],
  "ticks": [ 0, 0.5, 1, 1.5 ],
  "markers": [ { "t": 0.08, "label": "7–9 ms hits" } ],
  "axis": "seconds (Run duration)"
}
```

:::keyidea The cache key is a fingerprint of the inputs
Nx skips a target when the fingerprint of its inputs matches one it has stored, and hands back the stored outputs instead. That is only safe if every file that can change the result is in `inputs`, and if `outputs` names exactly the folder the target writes. Get either wrong and a cache hit is a confident lie.
:::

:::trap A cache hit is not proof the output is current
Suppose `openapitools.json` were missing from `inputs`. Moving the generator to a new version would leave the fingerprint unchanged, and Nx would restore the old version's output with a green tick. The opposite mistake, `outputs` naming the wrong folder, gives a hit that restores nothing, and the next build fails to find the client. When an assistant writes a cached target for you, these two lists are what you review: is every file that changes the result in `inputs`, and is the folder the command writes in `outputs`?
:::

Lesson 35 returns to the cache for every target in the workspace, with fingerprints shared between targets and the question of which projects a change touches. For now, one target and one drawer are enough.

## Print before every build: `dependsOn`

The printed folder is ignored by git, so a fresh copy of the repository has no client at all, and `nx build ledger-web` would fail on its first import of it. The app's targets must therefore run the print run first. In each of `ledger-web`'s `build`, `serve` and `test` targets, your task adds one entry:

```json apps/ledger-web/project.json (inside each of the build, serve and test targets)
"dependsOn": [
  { "projects": ["api-client"], "target": "generate" }
]
```

`dependsOn` means "before this target, run that target", here `generate` of the project `api-client`. With the cache, that costs nothing when the contract has not changed, so it is safe to put in front of everything.

The other new line, `"implicitDependencies": ["api-contract"]` at the top of the client's `project.json`, tells Nx something it cannot work out on its own. Nx draws a map of which project depends on which by reading `import` lines in the code, and no TypeScript file imports a YAML file. Without this line, Nx would not know that the client depends on the contract. The task runs fine without it (the `inputs` already cover the contract), but lesson 35's question "which projects does this change affect?" would get the wrong answer.

```diagram
{
  "figure": "29.5",
  "type": "boxes",
  "width": 520,
  "caption": "`ledger-web`'s build, serve and test each run `api-client:generate` first, and the client is tied to the contract by a dependency declared by hand.",
  "look": "Look at the dashed edge at the top: no file imports the YAML, so Nx could never discover it by reading code. It is declared by hand, and it is the link from a contract edit to the Angular app.",
  "legend": [
    { "role": "build", "label": "contract and print run (tooling)" },
    { "role": "frontend", "label": "Angular app targets" },
    { "line": "dashed", "label": "implicitDependencies" },
    { "line": "muted", "label": "dependsOn" }
  ],
  "nodes": [
    { "id": "contract", "label": "api-contract", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 0, "w": 170, "h": 46 },
    { "id": "gen", "label": "api-client:generate", "sub": "cache: true", "role": "build", "mono": true, "accent": true, "x": 0, "y": 146, "w": 170, "h": 46 },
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

When the task is done, running the app's tests shows the order: `nx run api-client:generate [local cache]` first, then the tests, and at the end `Successfully ran target test for project ledger-web and 1 task it depends on`.

## The counter uses the printed pads

The printed client is ready; now the app has to use it. Two small pieces of plumbing come first.

The app imports the client under a short name, `@ledger/api-client`, instead of a long relative path into `libs/`. That name is a **path alias**: one line in `tsconfig.base.json`, the TypeScript settings file shared by the whole workspace, maps it to `libs/api-client/src/index.ts`, and that file's only line is `export * from './generated';`. App code then writes `import { AccountsService } from '@ledger/api-client'`, the way Python code writes `import requests` without caring where the package sits on disk. Lesson 36 turns this into a proper Nx library with a public door; today it is one line.

The second piece is the address. The printed services put a **base path** in front of every path, and by default it is the `servers` address written in the contract, `http://localhost:8080`. A page served from port 4200 that sends requests straight to port 8080 is refused by the browser (lesson 20's CORS banner), so Ledger sets the base path to the empty string with `provideApi('')` in `app.config.ts`. Requests then stay relative (`/api/accounts`), and lesson 20's forwarding desk, the dev-server proxy, passes them on to port 8080 as before.

Now the hand-written service. Lesson 20 made `AccountsApi` the one place the counter knows about account addresses, and every component calls it. It stays, with the same method names, so no component changes; only its insides are replaced. Instead of typing addresses for `HttpClient`, it hands each call to the printed `AccountsService`:

```ts apps/ledger-web/src/app/accounts/accounts-api.ts
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AccountsService } from '@ledger/api-client';
import { Transaction } from '../transactions/transaction';
import { Account, OpenAccountRequest } from './account';

/** Still the one place the frontend reaches the accounts API; the printed AccountsService owns paths and bodies. */
@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly accounts = inject(AccountsService);       // printed, from '@ledger/api-client'

  list(): Observable<Account[]> {
    return this.accounts.listAccounts();
  }

  get(id: number): Observable<Account> {
    return this.accounts.getAccount({ id });                 // one argument object per call
  }

  open(request: OpenAccountRequest): Observable<Account> {
    return this.accounts.openAccount({ openAccountRequest: request });
  }

  /** `amount` is already a money string ("25.00"): the contract says string, never a float. */
  deposit(id: number, amount: string): Observable<Transaction> {
    return this.accounts.deposit({ id, depositRequest: { amount } });
  }
}
```

A class that keeps an old shape for its callers and passes each call on to a new one is called an **adapter**. It is the browser's version of lesson 28's `ApiMapper`: the one file where printed types meet the app's own. The return types are still the app's own `Account` and `Transaction` from lessons 18 and 22. TypeScript compares shapes, not names, so a printed `Account` is accepted wherever the app's `Account` is expected, for as long as the two shapes agree. That last clause is what makes the next section work.

:::yourturn Forget the base path
With the task done, comment out `provideApi('')` in `app.config.ts`, start the server and the app, and open the accounts page. (a) Which address does the browser's Network tab show for the account list? (b) What does the page show? (c) The start of this lesson added `provideApi('')` to the older HTTP specs too. Why did they need it? Restore the line afterwards.
---
(a) `http://localhost:8080/api/accounts`: without `provideApi('')` the printed services use the contract's `servers` address as their base path. (b) Lesson 20's red error banner. The request goes straight from a page on port 4200 to port 8080, the server sends no CORS permission, and the browser withholds the reply; the proxy is never asked. (c) Those specs check requests with relative addresses, such as `expectOne('/api/accounts')`. Without the empty base path, the printed services request absolute addresses and every `expectOne` fails to match. (We reasoned (a) and (b) from the printed `BaseService`, whose default base path is `http://localhost:8080`; (c) is what the specs do.)
:::

## Alice's deposit, from the form to the ledger book and back

Now the whole trip, with every class that holds the money, browser and server.

:::worked The deposit across both printed sides
Alice types 25 into the deposit form and submits. List each hop and the type that holds the money.

**Solution.** Figure 29.6 draws the same hops.

| Hop | Code | The money is | Written by |
|---|---|---|---|
| 1 | `DepositForm.submit()` (lesson 22) | number 25 → `toFixed(2)` → `"25.00"` | you |
| 2 | `AccountsApi.deposit(1, "25.00")` | `string` | you (the adapter) |
| 3 | `AccountsService.deposit({ id: 1, depositRequest: { amount: "25.00" } })` | `DepositRequest.amount: string` | printed, TypeScript |
| 4 | `HttpClient` → proxy → port 8080 | JSON `{"amount":"25.00"}` | on the wire |
| 5 | Spring reads the body into `DepositRequest.java` (lesson 28) | `BigDecimal` 25.00, `@DecimalMin` passes | printed, Java |
| 6 | `AccountService` → `ApiMapper` → `Transaction.java` | `BigDecimal` 125.00 | you, then printed |
| 7 | the money writer → `201` | JSON `"balanceAfter":"125.00"` | on the wire |
| 8 | `store.upsert({ …, balance: transaction.balanceAfter })` (lesson 22) | `string` `"125.00"` | you |

Both ends of the wire are printed from `DepositRequest` and `Transaction` in one file. Against the running answer key, the server's half (hops 4 to 7, sent with `curl`) answered `201` with `"balanceAfter":"125.00"`; hop 8 is lesson 22's code, unchanged by this lesson.
:::

```diagram
{
  "figure": "29.6",
  "type": "sequence",
  "width": 520,
  "caption": "Alice's deposit leaves Angular through a printed TypeScript service and arrives in Spring as a printed Java class; the reply makes the same trip back.",
  "look": "Look at messages 4 and 7, the only two that cross the network: the crimson request leaves a printed TypeScript service and lands in a printed Java class built from the same schema. The badges are the worked example's hops.",
  "legend": [
    { "role": "frontend", "label": "Angular, printed or hand-written" },
    { "role": "backend", "label": "Spring" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "form", "label": "DepositForm", "sub": "lesson 22", "role": "frontend", "mono": true },
    { "id": "adapter", "label": "AccountsApi", "sub": "adapter", "role": "frontend", "mono": true },
    { "id": "gen", "label": "AccountsService", "sub": "printed", "role": "frontend", "mono": true },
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

## One change, two red builds

This is what the whole phase was for. In lesson 28 you renamed the deposit's `amount` to `value` in the contract and watched the Java build stop. Do the same rename now, with both sides printed, and build both:

```terminal
$ ./mvnw -pl ledger-app -am compile                # in apps/ledger-api
[ERROR] …/AccountController.java:[49,109] cannot find symbol
[ERROR]   symbol:   method getAmount()
[INFO] BUILD FAILURE
$ npx nx build ledger-web                          # in the workspace root
> nx run api-client:generate
✘ [ERROR] TS2769: No overload matches this call.
    Object literal may only specify known properties, and 'amount' does not exist in type 'DepositRequest'.
    apps/ledger-web/src/app/accounts/accounts-api.ts:26:57
```

Nx noticed that an input of the print run had changed, so `api-client:generate` ran for real (no `[local cache]` this time), printed a TypeScript `DepositRequest` whose field is `value`, and the Angular build stopped at line 26 of the adapter, where `{ amount }` is written. Two compilers, two languages, one cause, and each error lands in the single file where printed code meets hand-written code: `AccountController` on the server, `AccountsApi` in the browser. `DepositForm`, which owns the amount the customer typed, did not break: it calls `AccountsApi.deposit(id, amount)`, and that signature did not change. The adapter absorbed the rename. Undo it with `git checkout -- libs/api-contract`.

```diagram
{
  "figure": "29.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same renamed field is printed into both languages, and each build stops in the one file that turns printed types into the app's own.",
  "look": "Look at the bottom row of panel (b): the service, the entity, the form and the store all still compile. Only the server's clerk and the browser's adapter break, because only they touch the printed `DepositRequest`.",
  "legend": [
    { "role": "build", "label": "the contract" },
    { "role": "frontend", "label": "printed TypeScript" },
    { "role": "backend", "label": "printed Java" },
    { "role": "failure", "label": "compile error" },
    { "role": "neutral", "label": "still compiles" },
    { "line": "dashed", "label": "printed from" }
  ],
  "panels": [
    { "title": "(a) the contract says amount: both builds green", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "amount", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 175, "y": 0, "w": 170, "h": 44 },
        { "id": "t", "label": "deposit-request.ts", "sub": "amount: string", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 220, "h": 44 },
        { "id": "j", "label": "DepositRequest.java", "sub": "getAmount()", "role": "backend", "mono": true, "x": 300, "y": 90, "w": 220, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "t", "label": "nx", "style": "dashed" }, { "from": "y", "to": "j", "label": "mvn", "style": "dashed" } ] } },
    { "title": "(b) the contract says value: both builds red", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "value", "sub": "ledger-api.yaml", "role": "build", "mono": true, "accent": true, "x": 175, "y": 0, "w": 170, "h": 44 },
        { "id": "t", "label": "deposit-request.ts", "sub": "value: string", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 220, "h": 44 },
        { "id": "j", "label": "DepositRequest.java", "sub": "getValue()", "role": "backend", "mono": true, "x": 300, "y": 90, "w": 220, "h": 44 },
        { "id": "te", "label": "accounts-api.ts:26", "sub": "TS2769", "role": "failure", "mono": true, "x": 0, "y": 180, "w": 220, "h": 44 },
        { "id": "je", "label": "AccountController:49", "sub": "cannot find symbol", "role": "failure", "mono": true, "x": 300, "y": 180, "w": 220, "h": 44 },
        { "id": "to", "label": "DepositForm, store", "sub": "unchanged, compile", "role": "neutral", "x": 0, "y": 260, "w": 220, "h": 40 },
        { "id": "jo", "label": "AccountService, entity", "sub": "unchanged, compile", "role": "neutral", "x": 300, "y": 260, "w": 220, "h": 40 }
      ],
      "edges": [ { "from": "y", "to": "t", "label": "nx", "style": "dashed" }, { "from": "y", "to": "j", "label": "mvn", "style": "dashed" }, { "from": "t", "to": "te", "label": "tsc", "style": "muted" }, { "from": "j", "to": "je", "label": "javac", "style": "muted" } ] } }
  ]
}
```

:::keyidea Adapters decide where a contract change lands
Printed types enter the hand-written app in exactly two places: `ApiMapper` and the controllers on the server, the `…Api` adapters in the browser. A contract change therefore fails at compile time in those files and nowhere else. That is both the diagnosis (look there first) and the design rule (keep printed types out of components, stores and services).
:::

:::yourturn Which side notices?
Lesson 28's Your turn added a required `memo` field to `DepositRequest` and found that the Java build stayed green. (a) Predict what `npx nx build ledger-web` does with the same change. (b) Explain why the two sides disagree about the same edit. (c) Rename the `Account` property `balance` to `currentBalance` instead: which files fail on each side? Revert after each with `git checkout -- libs/api-contract`.
---
(a) It fails, only in the adapter: `accounts-api.ts:26:39`, `Property 'memo' is missing in type '{ amount: string; }' but required in type 'DepositRequest'`. That is the output we got (line numbers are for the task's listing).

(b) Each side fails where it builds a value of the changed type. The browser builds the request: the adapter writes the object `{ amount }`, and TypeScript checks it against the reprinted `DepositRequest`, which now requires `memo`. The server only receives the request; no Java in Ledger builds a `DepositRequest`, so it compiles, and enforces the rule at runtime with `@NotNull` on `getMemo()`, which is why lesson 28's deposit tests answered 400.

(c) Java: `ApiMapper.java:[26,9] cannot find symbol`, the only class that fills in an `Account`. TypeScript: `TS2322` at `accounts-api.ts:13:4`, `:17:4` and `:21:4`, the three methods that return a printed `Account` as the app's own `Account`, which still requires `balance` (`Property 'balance' is missing in type … but required in type …`). The account card prints `account().balance` too, and does not break: it uses the app's own `Account`, which did not change. Those are the outputs we got.
:::

:::tryit Watch the cache notice the contract
After the task, run `npx nx run api-client:generate --output-style=static` twice, then add a comment line `# cache test` at the end of `ledger-api.yaml` and run it again, then delete the line and run it a fourth time.

**Predict first.** Hit or miss for each of the four runs. Do runs three and four print different code?

**Where to look.** The `[local cache]` marker after the target name, and the `Cache:` and `Run duration:` lines at the end. When we ran it, starting after `nx reset`: miss, hit, miss (1.3 s), hit (9 ms). The comment changed no printed file, but it changed an input's fingerprint. The fourth run is a hit because the file is byte for byte what it was after the second run, so its fingerprint is one Nx has stored.
:::

## Your task

:::recipe Print the counter's slip pads and use them
Work in `practice/`, in the IDE tab's terminal, from the workspace root (the folder that holds `nx.json`). Paths below start there.

1. Start the lesson (Build tab → Start lesson). This adds the spec `apps/ledger-web/src/app/accounts/accounts-api.lesson-29.spec.ts`, the generator's ignore list `libs/api-client/.openapi-generator-ignore`, and `provideApi('')` in the older HTTP specs.

2. Run `npx nx run-many -t test --projects=ledger-web`. Expect it to fail with `TS2307: Cannot find module '@ledger/api-client'`: the specs import a client that does not exist yet.

3. Add these two lines at the end of `.gitignore`, before printing anything, so the printed folder is never committed:

   ```text .gitignore
   # Generated OpenAPI client (nx run api-client:generate)
   libs/api-client/src/generated/
   ```

4. Create `libs/api-client/project.json` exactly as listed in "The print run as an Nx target".

5. Create `libs/api-client/src/index.ts`, the client's front door:

   ```ts libs/api-client/src/index.ts
   // Everything the app needs from the printed client: services, models and provideApi().
   // src/generated is produced by `nx run api-client:generate` and git-ignored: never edit it.
   export * from './generated';
   ```

6. Run `npx nx run api-client:generate --output-style=static` twice. The first run prints the client; the second must say `[local cache]`. Look at `libs/api-client/src/generated/model/account.ts` and `api/accounts.service.ts`.

7. In `tsconfig.base.json`, replace `"paths": {}` with the alias:

   ```json tsconfig.base.json (inside compilerOptions)
   "paths": {
     "@ledger/api-client": ["./libs/api-client/src/index.ts"]
   }
   ```

8. In `apps/ledger-web/project.json`, add the `dependsOn` block from "Print before every build" to each of the three targets `build`, `serve` and `test`, as a new key next to their `options` (mind the comma after the key before it).

9. In `apps/ledger-web/src/app/app.config.ts`, add `import { provideApi } from '@ledger/api-client';` with the other imports, and add `provideApi('')` to the `providers` list directly after `provideHttpClient()`. This keeps every request relative, for the proxy.

10. Replace `apps/ledger-web/src/app/accounts/accounts-api.ts` with the adapter listed in "The counter uses the printed pads", and `apps/ledger-web/src/app/transfers/transfers-api.ts` with:

    ```ts apps/ledger-web/src/app/transfers/transfers-api.ts
    import { Injectable, inject } from '@angular/core';
    import { Observable } from 'rxjs';
    import { TransfersService } from '@ledger/api-client';
    import { TransferRequest, TransferResponse } from './transfer';

    /** Adapter over the printed TransfersService, the same shape as AccountsApi. */
    @Injectable({ providedIn: 'root' })
    export class TransfersApi {
      private readonly transfers = inject(TransfersService);

      transfer(request: TransferRequest): Observable<TransferResponse> {
        return this.transfers.transfer({ transferRequest: request });
      }
    }
    ```

11. Run `npx nx run-many -t test --projects=ledger-web` (expect `api-client:generate [local cache]` first, then every test file passing) and `npx nx build ledger-web` (expect a successful build).

12. Press **Check my work** (or, from the course folder, `npm run check -- 29`). The checks delete the printed folder, empty the cache, print twice and look for the cache hit; read both `project.json` files, `tsconfig.base.json`, `.gitignore` and `index.ts`; check that the adapters use the printed services and that `app.config.ts` calls `provideApi(`; then run the app's tests and build.
:::

## Takeaways

1. The same contract is printed twice: by Maven into Java for the server and by the `typescript-angular` generator into `libs/api-client` for the browser, as TypeScript interfaces (shape only, money as a string) and one Angular service per group of operations.
2. The print run is an Nx target with `cache: true`: Nx fingerprints its `inputs` and, on a match, restores its `outputs` instead of running it (7 ms instead of 1.2 s), and `dependsOn` puts it before every build, serve and test of the app; its output is never edited or committed.
3. With both sides printed and each side's printed types confined to one adapter (`AccountsApi` in the browser, the controllers and `ApiMapper` on the server), a contract change fails both builds at compile time, in files you can predict.

## Suggested reading

- [openapi-generator — typescript-angular](https://openapi-generator.tech/docs/generators/typescript-angular): the generator's option list, for lookup; `useSingleRequestParameter` and `withInterfaces` change the printed services the most.
- [Nx — inputs](https://nx.dev/docs/reference/inputs): how a target's fingerprint is built, and what `{workspaceRoot}` and `{projectRoot}` mean; read the first two sections.
- [Nx — cache task results](https://nx.dev/docs/features/cache-task-results): what a hit restores and how to see it; lesson 35 builds on this page.
- [Nx — project configuration](https://nx.dev/docs/reference/project-configuration): the reference for `outputs`, `cache`, `dependsOn` and `implicitDependencies`; look things up here rather than reading it through.
