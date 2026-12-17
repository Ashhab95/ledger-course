---
id: "33"
slug: "33-nx-libraries-ui-data-access"
title: "Libraries and generators I: ui and data-access"
phase: 6
minutes: 85
concepts:
  - { name: "Nx — Generate code", url: "https://nx.dev/docs/features/generate-code" }
  - { name: "Nx — Angular generators (library)", url: "https://nx.dev/docs/technologies/angular/generators" }
  - { name: "Nx — Project dependency rules (library types)", url: "https://nx.dev/docs/kb/project-dependency-rules" }
  - { name: "Nx — Monorepo folder structure", url: "https://nx.dev/docs/kb/folder-structure" }
  - { name: "Nx — Crafting your workspace", url: "https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace" }
  - { name: "Nx — Project configuration (dependsOn)", url: "https://nx.dev/docs/reference/project-configuration" }
files:
  - "libs/web/ui/src/index.ts"
  - "libs/web/ui/project.json"
  - "libs/web/data-access/src/index.ts"
  - "libs/web/data-access/project.json"
  - "libs/api-client/project.json"
  - "tsconfig.base.json"
  - "nx.json"
  - "apps/ledger-web/src/app/accounts/deposit-form.ts"
prereqs: ["32"]
figures: 6
---

:::questions
1. **Same edit, fewer tests.** In lesson 32, adding a `title` to the Low-balance badge in `account-card.html` re-ran `ledger-web:test`: 18 files, 63 tests. After this lesson the same edit runs `web-ui:test` (11 tests) and `ledger-web:test` (35) and skips the 17 tests of `web-data-access`. Nothing about the tests changed. Why does moving files change which of them run?
2. **An import with no path.** `deposit-form.ts` replaces six relative imports such as `'../shared/money-pipe'` with two lines: `from '@ledger/web/ui'` and `from '@ledger/web/data-access'`. There is no folder called `@ledger` anywhere, not even in `node_modules`. How does TypeScript find the code?
3. **Green tests, red build.** Halfway through, `nx test web-data-access` passed all 17 tests while `nx build web-data-access` failed with `TS6059: File '…/libs/api-client/src/generated/encoder.ts' is not under 'rootDir'`. What does the build check that the tests never do?

*Guess first. The first answer is a project graph with more boxes; the second, one line in a config file; the third, a library that has to be a package before anyone can package it.*
:::

Lesson 32 taught Nx to skip work, but it can only skip whole projects, and Ledger's frontend is one project. Every page, form, store, API adapter and the card from lesson 15 live in `apps/ledger-web`, so any edit to any of them invalidates every web test. This lesson cuts the app's reusable parts out into two **libraries**, projects with no `main.ts` of their own that other projects import: `libs/web/ui` for Alice's card, the account list and the money pipe, and `libs/web/data-access` for the stores, the API adapters, the auth plumbing and the types they speak. The app still behaves exactly as at lesson 31; what changes is the graph Nx reasons with.

## One big box cannot be partly affected

Nx decides per project, so the useful unit of skipping is the project. Figure 33.1 shows the graph before and after.

```diagram
{
  "figure": "33.1",
  "caption": "Two libraries turn the frontend from one node into three, and every arrow between them is an import Nx can follow.",
  "look": "Look at the crimson box in (b): web-data-access sits between the app and the generated client, so a change to a store reaches the app and the ui library, while a change to the card never reaches the store.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "role": "build", "label": "contract" },
    { "line": "dashed", "label": "implicit" }
  ],
  "panels": [
    { "title": "(a) lesson 32: the frontend is one project", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "pages, card, stores, APIs", "role": "frontend", "mono": true, "x": 0, "y": 20, "w": 170, "h": 44 },
        { "id": "client", "label": "api-client", "role": "frontend", "mono": true, "x": 230, "y": 20, "w": 120, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "build", "mono": true, "x": 400, "y": 20, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "client" },
        { "from": "client", "to": "contract", "style": "dashed" }
      ]
    } },
    { "title": "(b) lesson 33: two libraries cut out of it", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "pages, forms, shell", "role": "frontend", "mono": true, "x": 0, "y": 20, "w": 170, "h": 44 },
        { "id": "ui", "label": "web-ui", "sub": "card, list, pipe", "role": "frontend", "mono": true, "x": 0, "y": 120, "w": 170, "h": 44 },
        { "id": "da", "label": "web-data-access", "sub": "stores, APIs, auth", "role": "frontend", "mono": true, "accent": true, "x": 230, "y": 120, "w": 140, "h": 44 },
        { "id": "client", "label": "api-client", "role": "frontend", "mono": true, "x": 230, "y": 20, "w": 120, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "build", "mono": true, "x": 400, "y": 20, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "client" },
        { "from": "web", "to": "ui" },
        { "from": "web", "to": "da" },
        { "from": "ui", "to": "da" },
        { "from": "da", "to": "client" },
        { "from": "client", "to": "contract", "style": "dashed" }
      ]
    } }
  ]
}
```

Which code goes where is not arbitrary. The Nx docs name four **library types**. A **ui** library is "a collection of related presentational components": it draws what it is given and holds no application state. A **data-access** library contains "code that function as client-side delegate layers to server tier APIs", plus state management. A **feature** library holds the "container components" for one use case (lesson 34). A **util** library "contains low level code used by many libraries"; Ledger has none yet. The folder-structure page adds who may use whom: ui may depend on "ui, util", data-access on "data-access, util", feature on "Any type".

:::keyidea A library is a room with one door
A library is a room in the branch office with its own lock and one public door, `src/index.ts`. Visitors from other rooms come in through that door and see only what is put out for them; the filing cabinets behind it are private. Because every visitor uses the door, Nx can see every visit, and the graph is exactly the list of doors each room uses.
:::

:::yourturn Which room?
Assign each lesson-31 file to `ui`, `data-access`, or "stays in the app" using the definitions above: (a) `accounts/account-card.ts`, (b) `accounts/accounts-store.ts`, (c) `accounts/accounts-page.ts`, (d) `auth/auth-guard.ts`, (e) `shared/money-pipe.ts`, (f) `transactions/transaction.ts`.

---

(a) ui: it draws one account from an `input()` and emits `selected`; it calls no service. (b) data-access: it is state. (c) Stays (until lesson 34): it injects the store and the API, fetches on `ngOnInit` and decides what to draw, which makes it a container, the feature kind. (d) data-access: it reads `AuthStore` and decides access; it draws nothing. (e) ui: a pure presentation helper used by templates. (f) data-access: it is a type the API speaks; the answer key keeps all three API types (`account.ts`, `transaction.ts`, `transfer.ts`) with the adapters that return them.
:::

## A generator writes the boilerplate, and --dry-run shows it first

A library needs a `project.json`, an `index.ts`, three or four `tsconfig` files, an ESLint config, a test target, a build target and an alias. Nobody writes those by hand. A **generator** writes them; the docs: "generators are just functions with a specific signature and input options that get invoked by Nx". Python's closest relative is `cookiecutter`, except that a generator also edits existing workspace files. **`--dry-run`** prints what it would do and touches nothing. From the lesson-33 start state:

```text
$ npx nx g @nx/angular:library libs/web/ui --name=web-ui --importPath=@ledger/web/ui \
    --buildable --unitTestRunner=vitest-angular --prefix=ledger --dry-run
UPDATE nx.json
CREATE libs/web/ui/project.json
CREATE libs/web/ui/README.md
CREATE libs/web/ui/ng-package.json
CREATE libs/web/ui/package.json
CREATE libs/web/ui/tsconfig.json
CREATE libs/web/ui/tsconfig.lib.json
CREATE libs/web/ui/tsconfig.lib.prod.json
CREATE libs/web/ui/src/index.ts
CREATE libs/web/ui/tsconfig.spec.json
UPDATE tsconfig.base.json
CREATE libs/web/ui/src/lib/web-ui/web-ui.css
CREATE libs/web/ui/src/lib/web-ui/web-ui.spec.ts
CREATE libs/web/ui/src/lib/web-ui/web-ui.ts
CREATE libs/web/ui/src/lib/web-ui/web-ui.html
CREATE libs/web/ui/eslint.config.mjs
UPDATE package.json

NOTE: The "dryRun" flag means no changes were made.
```

**`nx g`** is short for `nx generate`; **`@nx/angular:library`** names the plugin and the generator; **`libs/web/ui`** is the folder. **`--name=web-ui`** is the project name Nx commands use, **`--importPath`** the alias other projects import, **`--prefix=ledger`** the selector prefix for generated components (`ledger-account-card`, as since lesson 15). **`--buildable`** adds a `build` target that packages the library on its own. The flag is there for the tests: `--help` says `vitest-angular` "uses the `@nx/angular:unit-test` executor (requires Angular v21+ and a buildable/publishable library)", and without it Nx would pick a second, different test setup.

The three `UPDATE` lines are the part to read. **`tsconfig.base.json`** gains the alias. **`nx.json`** gains `targetDefaults` for the two new executors, `@nx/angular:ng-packagr-lite` (cached, `dependsOn: ["^build"]`) and `@nx/angular:unit-test` (cached). **`package.json`** gains four devDependencies, including **ng-packagr**, the tool that packages Angular libraries, and the real run follows with an `npm install` (`added 37 packages`). npm also prints that ng-packagr 22.2.6 is deprecated in favour of the Angular CLI's own library builder; Nx 24.0.5 still generates it, and it works. The `web-ui/` placeholder component is deleted afterwards (Figure 33.2).

```diagram
{
  "figure": "33.2",
  "caption": "The ui library after the generator and the move: everything in src/lib is private, and index.ts is the only file other projects may import.",
  "look": "Look at the crimson file: three export lines, and the whole library's public surface is what they list. The lesson-15 and lesson-16 specs already sat in src/lib before the generator ran; the start state put them there.",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "legend": [
    { "role": "build", "label": "generated config" },
    { "role": "frontend", "label": "moved Angular code" },
    { "role": "neutral", "label": "folder" }
  ],
  "root": { "label": "libs/web/ui", "role": "neutral", "mono": true, "children": [
    { "label": "project.json", "sub": "build · test", "role": "build", "mono": true },
    { "label": "package.json", "role": "build", "mono": true },
    { "label": "src/index.ts", "sub": "3 exports", "role": "frontend", "mono": true, "accent": true },
    { "label": "src/lib", "role": "neutral", "mono": true, "children": [
      { "label": "account-card.*", "sub": "4 files", "role": "frontend", "mono": true },
      { "label": "account-list.*", "sub": "2 files", "role": "frontend", "mono": true },
      { "label": "money-pipe.ts", "role": "frontend", "mono": true }
    ] }
  ] }
}
```

## The alias is a line in tsconfig.base.json, not a folder

After both generators, `tsconfig.base.json`, the compiler settings every project extends, has three **path aliases**:

```json
"paths": {
  "@ledger/api-client": ["./libs/api-client/src/index.ts"],
  "@ledger/web/ui": ["./libs/web/ui/src/index.ts"],
  "@ledger/web/data-access": ["./libs/web/data-access/src/index.ts"]
}
```

`paths` tells the TypeScript compiler, and the Angular build and Vitest that read the same config, "when you see this module name, read that file instead". Lesson 26 already used the first line for the generated client. The file it points at is the library's **public API**:

```ts
// The PUBLIC API of the ui library. Other projects import from '@ledger/web/ui' and see only what is exported
// here; everything else under src/lib is private to the library.
export * from './lib/account-card';
export * from './lib/account-list';
export * from './lib/money-pipe';
```

In Python terms, `index.ts` is the package's `__init__.py` re-exporting names, and `paths` does the job of putting the package on `sys.path` under a chosen name. The data-access `index.ts` has ten such lines (`account`, `accounts-api`, `accounts-store`, `auth-guard`, `auth-interceptor`, `auth-store`, `problem-detail`, `transaction`, `transfer`, `transfers-api`).

:::worked One import, resolved
`deposit-form.ts` (still in the app) now starts:

```ts
import { MoneyPipe } from '@ledger/web/ui';
import { Account, AccountsApi, AccountsStore, problemMessage, Transaction } from '@ledger/web/data-access';
```

Trace how the compiler finds `AccountsStore`, and how Nx learns that `ledger-web` depends on `web-data-access`.

**Solution.**

| Step | Who | What happens |
|---|---|---|
| 1 | TypeScript | `'@ledger/web/data-access'` is not relative, so it checks `paths` before `node_modules` |
| 2 | `tsconfig.base.json` | the alias maps to `./libs/web/data-access/src/index.ts` |
| 3 | `index.ts` | `export * from './lib/accounts-store'` re-exports the class |
| 4 | compiler | `AccountsStore` is the same class lesson 16 wrote; one injector, one instance |
| 5 | Nx | reads the same import and the same `paths`, and records `ledger-web → web-data-access (static)` |

`npx nx graph --file` printed, at the solution: `ledger-web -> web-ui(static), web-data-access(static), api-client(static)`, `web-ui -> web-data-access(static)`, `web-data-access -> api-client(static)`. Six relative imports in this one file became two lines, and the answers to question 2 and to Figure 33.1(b) are the same table.
:::

```diagram
{
  "figure": "33.3",
  "caption": "An alias import travels through tsconfig.base.json to the library's index.ts, and only names exported there come back.",
  "look": "Look at the crimson layer: the mapping is one line of configuration, and the import never names a folder inside the library, which is what keeps src/lib private.",
  "type": "stack",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular code" }, { "role": "build", "label": "configuration" } ],
  "layers": [
    { "id": "form", "label": "deposit-form.ts", "sub": "import { AccountsStore } from '@ledger/web/data-access'", "role": "frontend", "mono": true },
    { "id": "paths", "label": "tsconfig.base.json", "sub": "paths: alias → ./libs/web/data-access/src/index.ts", "role": "build", "mono": true, "accent": true },
    { "id": "index", "label": "src/index.ts", "sub": "export * from './lib/accounts-store'", "role": "frontend", "mono": true },
    { "id": "store", "label": "src/lib/accounts-store.ts", "sub": "class AccountsStore (lesson 16)", "role": "frontend", "mono": true }
  ],
  "arrows": [
    { "from": "form", "to": "paths", "label": "module name", "step": 1 },
    { "from": "paths", "to": "index", "label": "file path", "step": 2 },
    { "from": "index", "to": "store", "label": "re-export", "step": 3 }
  ]
}
```

:::trap @ledger/web/ui is not an npm package name
The generator's help says `importPath` "Must be a valid npm name", and npm names have at most one slash (`@scope/name`). `@ledger/web/ui` has two. The generator, the compiler and ng-packagr all accept it (`Built @ledger/web/ui`), and these packages are `"private": true` and never published, so the course keeps the curriculum's names. A library you meant to publish would need `@ledger/web-ui`. Also worth knowing: the Nx workspace tutorial no longer recommends `paths` for linking projects in new TypeScript workspaces (it prefers TypeScript project references); `@nx/angular` workspaces such as this one still generate `paths`.
:::

## Moving code: relative inside a library, the alias across projects

The generators make empty rooms; you move the furniture with `git mv` so Git records moves, not deletions. Into `libs/web/ui/src/lib/`: `account-card.{ts,html,css}`, `account-list.{ts,html}`, `money-pipe.ts`, and your own lesson-22 `account-card.spec.ts`. Into `libs/web/data-access/src/lib/`: `account.ts`, `accounts-store.ts`, `accounts-api.ts`, `transaction.ts`, `transfer.ts`, `transfers-api.ts`, `problem-detail.ts`, `auth-store.ts`, `auth-interceptor.ts`, `auth-guard.ts`, and your `accounts-store.spec.ts`. The pages, forms, `login-page` and `not-found-page` stay in the app until lesson 34; `apps/ledger-web/src/app/shared/` ends up empty and disappears. Your third lesson-22 spec, `deposit-form.spec.ts`, stays with the form and only needs its imports changed.

:::keyidea Relative inside, alias across
Inside a library, imports stay relative (`account-card.ts` imports `'./money-pipe'`). Across projects, only the alias: never `'../../../../libs/web/ui/src/lib/money-pipe'`, which reaches behind the door, hides the arrow from the public API and fails this lesson's check.
:::

In the answer key 18 app files and 6 library files changed their imports and nothing else.

:::yourturn The card needs an Account
After the move, `account-card.ts` in `web-ui` still needs the `Account` type, which now lives in `web-data-access`. (a) Write its import. (b) Which arrow does that add to the graph? (c) Is it allowed by the folder-structure table quoted above?

---

(a) `import { Account } from '@ledger/web/data-access';` — across projects, so the alias. (b) `web-ui → web-data-access`, visible in Figure 33.1(b). (c) No: ui may depend on "ui, util", and data-access is neither. The answer key does exactly this on purpose, because it works and it is what most people write first. Lesson 35 tags the projects, turns the table into a lint rule, watches this import fail, and fixes it.
:::

## A buildable library can only import buildable libraries

With the files moved and the specs updated, all web tests pass. The builder then tried the new `build` target:

```text
$ npx nx build web-data-access --output-style=static
error TS6059: File '…/libs/api-client/src/generated/encoder.ts' is not under 'rootDir'
'…/libs/web/data-access/src'. 'rootDir' is expected to contain all source files.
```

(one line per generated file). The tests compile everything from source through the aliases, so `api-client`'s TypeScript is simply part of their program. **ng-packagr** builds one library into a package from that library's own folder; anything outside it must arrive as an already built package, and `api-client` had no `build` target to produce one. ESLint says the same in its own words: `Buildable libraries cannot import or export from non-buildable libraries  @nx/enforce-module-boundaries`. That answers question 3. The fix is to make the client buildable too: five small files copied from `libs/web/data-access` with one `../` fewer in every relative path (`api-client` sits one folder higher). `ng-package.json` gets `"dest": "../../dist/libs/api-client"`; `package.json` is named `@ledger/api-client` and keeps only the `@angular/common`, `@angular/core` and `rxjs` peer dependencies; `tsconfig.lib.json` and `tsconfig.lib.prod.json` are otherwise identical. `tsconfig.json` is the one to edit by hand:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "isolatedModules": true,
    "target": "es2022",
    "strict": true,
    "emitDecoratorMetadata": false,
    "module": "preserve"
  },
  "angularCompilerOptions": {
    "enableI18nLegacyMessageIdFormat": false,
    "strictInjectionParameters": true,
    "strictInputAccessModifiers": true,
    "strictTemplates": true
  },
  "files": [],
  "include": [],
  "references": [
    {
      "path": "./tsconfig.lib.json"
    }
  ]
}
```

Compared with data-access's copy it lacks the `./tsconfig.spec.json` reference (the client has no specs and no such file; a copied reference to it is the mistake to avoid) and the four extra strictness flags (`noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`). With those four added, `nx build api-client` still succeeded when we tried, so they are optional. Then one target in `libs/api-client/project.json`:

```json
"build": {
  "executor": "@nx/angular:ng-packagr-lite",
  "outputs": ["{workspaceRoot}/dist/{projectRoot}"],
  "dependsOn": ["generate"],
  "defaultConfiguration": "production",
  "options": {
    "project": "libs/api-client/ng-package.json",
    "tsConfig": "libs/api-client/tsconfig.lib.json"
  },
  "configurations": {
    "production": { "tsConfig": "libs/api-client/tsconfig.lib.prod.json" },
    "development": {}
  }
}
```

`"dependsOn": ["generate"]` without `^` means "this project's own `generate` first": the generated sources must exist before they can be packaged. Now lesson 32's `^build` has something to do (Figure 33.4).

```text
$ rm -rf dist && npx nx build web-ui --output-style=static
 NX   Running target build for project web-ui and 3 tasks it depends on:
> nx run api-client:generate  [local cache]
> nx run api-client:build:production
✔ Built @ledger/api-client
> nx run web-data-access:build:production
✔ Built @ledger/web/data-access
> nx run web-ui:build:production
✔ Built @ledger/web/ui
  Run duration:      2.8s
```

```diagram
{
  "figure": "33.4",
  "caption": "Building the ui library now builds its whole chain first, because ^build follows the graph down to the generated client.",
  "look": "Look at the crimson arrow: it is the only plain dependsOn in the chain. Every other arrow is ^build, the default from lesson 32 that had nothing to do until today.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "role": "build", "label": "task" }, { "role": "infra", "label": "dist/libs output" } ],
  "nodes": [
    { "id": "ui", "label": "web-ui:build", "role": "build", "mono": true, "x": 0, "y": 0, "w": 175, "h": 40 },
    { "id": "da", "label": "web-data-access:build", "role": "build", "mono": true, "x": 0, "y": 90, "w": 175, "h": 40 },
    { "id": "cb", "label": "api-client:build", "role": "build", "mono": true, "x": 0, "y": 180, "w": 175, "h": 40 },
    { "id": "gen", "label": "api-client:generate", "role": "build", "mono": true, "x": 300, "y": 180, "w": 175, "h": 40 },
    { "id": "dist", "label": "dist/libs/web/ui", "sub": "package.json · esm2022 · .d.ts", "role": "infra", "mono": true, "x": 300, "y": 0, "w": 210, "h": 44 }
  ],
  "edges": [
    { "from": "ui", "to": "da", "label": "^build", "mono": true },
    { "from": "da", "to": "cb", "label": "^build", "mono": true },
    { "from": "cb", "to": "gen", "label": "generate", "style": "accent", "mono": true },
    { "from": "ui", "to": "dist", "label": "writes", "style": "muted" }
  ]
}
```

:::trap A buildable library is not how the app uses it
`npx nx build ledger-web` runs only `api-client:generate` and `ledger-web:build:production`. The app's own `dependsOn` from lesson 26 replaces the `^build` default, and `@angular/build:application` compiles the libraries from source through `paths`; it never reads `dist/libs`. The lazy chunks are the same three as at lesson 31 (`transfer-form`, `account-detail-page`, `transactions-page`). Here "buildable" buys the test executor and a check that each library compiles on its own, not a faster app build (Figure 33.5).
:::

```diagram
{
  "figure": "33.5",
  "caption": "The same ui library reaches two different consumers by two different routes: as a built package for nx build web-ui, and as source files for the app.",
  "look": "Look at what the right-hand side never touches: no dist/libs folder and no library build task. The crimson box is the source the paths alias points at, the route every app build takes.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "build", "label": "task" }, { "role": "frontend", "label": "source" }, { "role": "infra", "label": "dist output" } ],
  "left": { "title": "nx build web-ui", "spec": { "type": "stack",
    "layers": [
      { "id": "t", "label": "web-ui:build", "sub": "ng-packagr", "role": "build", "mono": true },
      { "id": "d", "label": "dist/libs/web/data-access", "sub": "built first by ^build", "role": "infra", "mono": true },
      { "id": "o", "label": "dist/libs/web/ui", "role": "infra", "mono": true }
    ],
    "arrows": [ { "from": "t", "to": "d", "label": "reads package" }, { "from": "t", "to": "o", "label": "writes", "style": "muted" } ]
  } },
  "right": { "title": "nx build ledger-web", "spec": { "type": "stack",
    "layers": [
      { "id": "t", "label": "ledger-web:build", "sub": "@angular/build", "role": "build", "mono": true },
      { "id": "s", "label": "libs/web/*/src", "sub": "via tsconfig paths", "role": "frontend", "mono": true, "accent": true },
      { "id": "o", "label": "dist/apps/ledger-web", "role": "infra", "mono": true }
    ],
    "arrows": [ { "from": "t", "to": "s", "label": "compiles source" }, { "from": "t", "to": "o", "label": "writes", "style": "muted" } ]
  } },
  "verdict": "Buildable libraries are checked alone; the app still compiles them as its own source."
}
```

One more gap appears on a fresh clone. With `src/generated` deleted, `nx test web-data-access` fails with `TS2307: Cannot find module './generated'`: the app's targets run `generate` first (lesson 26), but the new libraries' test targets do not. The fix is one entry in `nx.json`, on the executor's default the generator wrote: `"@nx/angular:unit-test": { "cache": true, "inputs": ["default", "^production"], "dependsOn": ["^generate"] }`. **`^generate`** means "run `generate` on my dependencies"; the builder observed that Nx looks through dependencies without the target, so `nx test web-ui` runs `api-client:generate` although `web-ui` only depends on `web-data-access`.

Last, the generated `eslint.config.mjs` runs the rule **`@nx/dependency-checks`**, which wants each library's `package.json` `peerDependencies` to list what it imports. `npx nx run-many -t lint -p web-ui web-data-access --fix` writes them (`@ledger/web/data-access` for ui; `rxjs`, `@ledger/api-client`, `@angular/router` for data-access).

## The renovation pays, partly

Now repeat lesson 32's experiment: the same `title` on the badge, now in `libs/web/ui/src/lib/account-card.html`.

```text
$ npx nx show projects --affected -t test --files=libs/web/ui/src/lib/account-card.html --json
["ledger-web","web-ui"]
$ npx nx affected -t test --uncommitted --output-style=static
> nx run web-ui:test            Tests  11 passed (11)
> nx run ledger-web:test        Tests  35 passed (35)
  Cache:             1/3 hit (33%)
```

The third task, and the one hit, is `api-client:generate`, pulled in by `^generate` and cut from the excerpt. `web-data-access` was not even selected: its inputs do not include the ui library, because no arrow points from data-access to ui. 46 of 63 tests ran instead of 63. An edit to `accounts-store.ts` selects all three projects, since everything points at data-access (Figure 33.6).

```diagram
{
  "figure": "33.6",
  "caption": "The same template edit selects one test task at lesson 32 and two of three at lesson 33; the store's 17 tests no longer run for a change to the card.",
  "look": "Look at the dashed box in (b): web-data-access is skipped because no arrow leads from it to the edited library. The crimson box is where the edit landed.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "frontend", "label": "test task runs" }, { "box": "dashed", "label": "not selected" } ],
  "panels": [
    { "title": "(a) lesson 32: edit `account-card.html`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web:test", "sub": "18 files · 63 tests", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 10, "w": 200, "h": 44 }
      ],
      "edges": []
    } },
    { "title": "(b) lesson 33: edit `libs/web/ui/…/account-card.html`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web:test", "sub": "9 files · 35 tests", "role": "frontend", "mono": true, "x": 0, "y": 10, "w": 160, "h": 44 },
        { "id": "ui", "label": "web-ui:test", "sub": "4 files · 11 tests", "role": "frontend", "mono": true, "accent": true, "x": 180, "y": 10, "w": 160, "h": 44 },
        { "id": "da", "label": "web-data-access:test", "sub": "5 files · 17 tests", "role": "frontend", "mono": true, "dashed": true, "x": 360, "y": 10, "w": 160, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "ui", "style": "muted" },
        { "from": "ui", "to": "da", "style": "muted" }
      ]
    } }
  ]
}
```

:::yourturn Predict the selection
At the lesson-33 solution, predict `npx nx show projects --affected -t test --files=<file> --json` for (a) `libs/web/data-access/src/lib/accounts-store.ts`, (b) `apps/ledger-web/src/app/app.ts`, (c) `tsconfig.base.json`.

---

(a) `["web-data-access","ledger-web","web-ui"]`: the file is data-access's own input, and both other web projects point at it. (b) `["ledger-web"]`: nothing points at the app. (c) `["web-data-access","ledger-api","ledger-web","web-ui"]`: Nx treats the root `tsconfig.base.json` as an input of every task (lesson 32's `nx show target inputs` listed it even for the Maven test). Adding a library edits that file, so the generator commit itself retests everything once. These are the outputs we got.
:::

:::worked Where the 63 tests went
Before and after the move, add up the web test runs. Did any test get lost?

**Solution.** `npx nx run-many -t test --exclude=ledger-api --output-style=static` at the solution:

| Project | Test files | Tests |
|---|---|---|
| `web-ui` | 4 | 11 |
| `web-data-access` | 5 | 17 |
| `ledger-web` | 9 | 35 |
| total | 18 | 63 |

At lesson 32 `ledger-web` alone ran `Test Files 18 passed (18)`, `Tests 63 passed (63)`. The same 18 files now run in three projects, in 6.3 s cold. Most of the tests still sit in the app, because the pages and forms are still there. Lesson 34 moves them out, which is when a card edit stops touching the page specs.
:::

:::tryit Ask the graph after the move
After your task passes, run `npx nx graph` (it opens the graph in a browser) or `npx nx graph --file=graph.json`.

**Predict first.** How many arrows leave `ledger-web`, and is there an arrow between the two libraries? Which way does it point?

**Where to look.** The `dependencies` of `ledger-web` and `web-ui` in the file, or the arrows in the browser. You should find three arrows from the app and one from `web-ui` to `web-data-access`, the one lesson 35 will forbid.
:::

## Your task

:::recipe
1. **See the failure:** `npx nx test ledger-web --output-style=static` cannot resolve `@ledger/web/data-access`; the moved course specs in `libs/web/*/src/lib` belong to no project yet.
2. **Generate** (commit first; `--dry-run` once to read the list):
   `npx nx g @nx/angular:library libs/web/ui --name=web-ui --importPath=@ledger/web/ui --buildable --unitTestRunner=vitest-angular --prefix=ledger`
   `npx nx g @nx/angular:library libs/web/data-access --name=web-data-access --importPath=@ledger/web/data-access --buildable --unitTestRunner=vitest-angular --prefix=ledger`
   (the first one runs `npm install`, so you need the network once). Delete the two placeholder folders `src/lib/web-ui/` and `src/lib/web-data-access/`.
3. **Move** with `git mv` the files listed in "Moving code", including your `account-card.spec.ts` and `accounts-store.spec.ts`.
4. **Public APIs:** write the two `index.ts` files (3 and 10 `export *` lines).
5. **Imports:** relative inside a library, alias across projects; one line per library (as in `deposit-form.ts`). Fix `deposit-form.spec.ts` the same way.
6. **Client:** make `libs/api-client` buildable (the five files and the `build` target above).
7. **`nx.json`:** add `"dependsOn": ["^generate"]` to `targetDefaults["@nx/angular:unit-test"]`.
8. **Lint:** `npx nx run-many -t lint -p web-ui web-data-access --fix`.
9. **Run:** `npx nx run-many -t test --exclude=ledger-api`, then `npx nx build web-ui` and `npx nx build ledger-web`.
10. Press **Check my work**, or `npm run check -- 33 --repo practice`.
:::

Checked at `lesson-33-solution`: the three test projects pass (11 + 17 + 35 = 63 tests); `rm -rf dist && npx nx build web-ui --output-style=static` builds the chain of Figure 33.4 into `dist/libs/{api-client,web/data-access,web/ui}`.

:::answers
1. Nx selects tasks per project. The card now lives in `web-ui`, and only projects with an arrow to `web-ui` (the app) have it among their inputs; `web-data-access` has no such arrow, so its 17 tests are not selected.
2. Through `paths` in `tsconfig.base.json`, which maps `@ledger/web/ui` to `./libs/web/ui/src/index.ts`; that file re-exports the library's public names. Nx reads the same mapping to draw the arrow.
3. That each library compiles alone. The tests compile all sources together through the aliases; ng-packagr packages only the library's own folder and needs its dependencies as built packages, so `api-client` had to get a `build` target first.

*A library is a door you can count: once every import goes through one, Nx can tell which rooms a change can reach.*
:::

## Takeaways

1. Libraries are projects without an entry point. Splitting `ledger-web` into `web-ui` and `web-data-access` gives Nx smaller units to skip, cache and build.
2. The `@nx/angular:library` generator writes the project files, the `paths` alias and the executor defaults; `--dry-run` shows the list first. The alias points at `src/index.ts`, the library's only public door.
3. Buildable libraries may import only buildable libraries; the app itself still compiles every library from source.

## Suggested reading

- [Nx — Angular generators](https://nx.dev/docs/technologies/angular/generators): the `library` options used here (`--buildable`, `--importPath`, `--unitTestRunner`, `--prefix`) and the `--routing --lazy --parent` trio of lesson 34.
- [Nx — Generate code](https://nx.dev/docs/features/generate-code): what a generator is and how to run one.
- [Nx — Project dependency rules](https://nx.dev/docs/kb/project-dependency-rules): the four library types and their naming.
- [Nx — Monorepo folder structure](https://nx.dev/docs/kb/folder-structure): the table of which type may depend on which (lesson 35 enforces it).
- [Nx — Crafting your workspace](https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace): `libs/` and `packages/`, and why new TypeScript workspaces prefer project references to `paths`.
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): `dependsOn` with and without `^`.
