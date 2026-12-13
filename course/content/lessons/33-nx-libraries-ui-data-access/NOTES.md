# Lesson 33 — answer-key notes (P2)

## Start delta (`lesson-32-solution..lesson-33-start`, 15 files, check files only)
- MOVED (content unchanged except imports) into the folders the libraries will occupy — the generator happily writes into a folder that already holds these files (verified: `nx g @nx/angular:library libs/web/ui …` on the start state CREATEs everything next to them):
  - `libs/web/ui/src/lib/`: `account-card.lesson-15.spec.ts`, `account-list.lesson-15.spec.ts`, `money-pipe.lesson-16.spec.ts`
  - `libs/web/data-access/src/lib/`: `accounts-store.lesson-16.spec.ts`, `accounts-api.lesson-17.spec.ts`, `accounts-api.lesson-26.spec.ts`, `auth-interceptor.lesson-30.spec.ts`
- EDITED (imports only) and staying in the app until L34: `accounts-page.lesson-16/17`, `deposit-form.lesson-19`, `app.routes.lesson-18`, `auth/auth-guard.lesson-30` (it drives the REAL `appRoutes`, so it cannot live in a library), `auth/login-page.lesson-30`, `transactions-page.lesson-21`, `transfer-form.lesson-20` — they now import `@ledger/web/ui` / `@ledger/web/data-access`.
- At the start state the moved specs belong to no project and the app specs do not compile (aliases missing) — that is the red the learner turns green.
- The learner's OWN lesson-22 specs (`account-card.spec.ts`, `accounts-store.spec.ts`, `deposit-form.spec.ts`) are NOT in the start delta: the learner moves the first two with the code (ui / data-access) and fixes the imports of the third. The lesson must say so.

## Solution — exact commands (run in the workspace root)
```
npx nx g @nx/angular:library libs/web/ui --name=web-ui --importPath=@ledger/web/ui --buildable --unitTestRunner=vitest-angular --prefix=ledger
npx nx g @nx/angular:library libs/web/data-access --name=web-data-access --importPath=@ledger/web/data-access --buildable --unitTestRunner=vitest-angular --prefix=ledger
```
(`--dry-run` first prints the same CREATE/UPDATE list without touching disk. `--unitTestRunner` could be omitted: nx.json `generators["@nx/angular:library"]` already defaults it; `--buildable` cannot.)
Real output of the first: `UPDATE nx.json`, `CREATE libs/web/ui/{project.json,README.md,ng-package.json,package.json,tsconfig.json,tsconfig.lib.json,tsconfig.lib.prod.json,tsconfig.spec.json,eslint.config.mjs}`, `CREATE libs/web/ui/src/index.ts`, `UPDATE tsconfig.base.json`, `CREATE libs/web/ui/src/lib/web-ui/web-ui.{ts,html,css,spec.ts}`, `UPDATE package.json`, then an `npm install` (`added 37 packages`), then `NX 👀 View Details of web-ui`.
What the generator changed outside the library folder:
- `tsconfig.base.json` paths: `"@ledger/web/ui": ["./libs/web/ui/src/index.ts"]` (and reformatted the file with Prettier — arrays collapse onto one line; same for nx.json).
- `nx.json` targetDefaults: `"@nx/angular:ng-packagr-lite": { cache: true, dependsOn: ["^build"], inputs: ["production","^production"] }`, `"@nx/angular:unit-test": { cache: true, inputs: ["default","^production"] }`; generators: `"@nx/angular:component": { "style": "css" }`.
- `package.json` devDependencies: **`ng-packagr ~22.2.0`** (22.2.6 installed; npm prints `deprecated ng-packagr@22.2.6: … Use the Angular CLI library builder (@angular/build:library) instead` — a warning, Nx 24.0.5 still generates it), `autoprefixer ^10.4.0`, `postcss ^8.4.5`, `jsonc-eslint-parser ^2.1.0`. NEW DEPENDENCIES → DECISIONS D-P2N-02 (earlier tags' lockfiles lack them; the learner's machine installs them when the generator runs — network needed once).
- Generated `project.json`: `build` = `@nx/angular:ng-packagr-lite` (outputs `{workspaceRoot}/dist/{projectRoot}`, configurations production/development), `test` = `@nx/angular:unit-test` (`watch: false`), `prefix: "ledger"`, `tags: []`; `lint` is NOT in project.json — it is inferred by `@nx/eslint/plugin` from the new `eslint.config.mjs` (hook for L36).

Then by hand:
1. Delete the placeholders `libs/web/ui/src/lib/web-ui/` and `libs/web/data-access/src/lib/web-data-access/`.
2. `git mv` (flat, into `src/lib/`):
   - ui ← `accounts/account-card.{ts,html,css}`, `accounts/account-list.{ts,html}`, `shared/money-pipe.ts`, the learner's `accounts/account-card.spec.ts`
   - data-access ← `accounts/account.ts`, `accounts/accounts-store.ts`, `accounts/accounts-api.ts`, `transactions/transaction.ts`, `transfers/transfer.ts`, `transfers/transfers-api.ts`, `shared/problem-detail.ts`, `auth/auth-store.ts`, `auth/auth-interceptor.ts`, `auth/auth-guard.ts`, the learner's `accounts/accounts-store.spec.ts`
   - `apps/ledger-web/src/app/shared/` is now empty and disappears. Staying in the app until L34: `accounts/{accounts-page,account-detail-page,deposit-form}`, `transactions/transactions-page`, `transfers/transfer-form`, `auth/login-page`, `not-found-page`, `app.*`.
3. `src/index.ts` of each library = its public API (`export * from './lib/account-card';` …, 3 lines for ui, 10 for data-access).
4. Imports: inside a library → relative (`./money-pipe`); across projects → alias only, merged into one line per library, e.g. `deposit-form.ts`: `import { MoneyPipe } from '@ledger/web/ui';` + `import { Account, AccountsApi, AccountsStore, problemMessage, Transaction } from '@ledger/web/data-access';`. 18 app files and 6 library files change imports only.
5. `account-card.ts` / `account-list.ts` (ui) import the `Account` type from `@ledger/web/data-access`. **Deliberate**: it is what a learner naturally writes, it works, and it is the violation lesson 35's `type:ui` rule catches (fixed there). Do not "fix" it in this lesson's text; a forward pointer is fine.
6. `libs/api-client` becomes buildable (5 small hand-written files modelled on the generated library + one target): `ng-package.json` (dest `../../dist/libs/api-client`), `package.json` (`@ledger/api-client`, peers `@angular/common`, `@angular/core`, `rxjs`), `tsconfig.json`, `tsconfig.lib.json`, `tsconfig.lib.prod.json`, and `targets.build` = `@nx/angular:ng-packagr-lite` with `"dependsOn": ["generate"]`.
7. `nx.json`: `targetDefaults["@nx/angular:unit-test"].dependsOn = ["^generate"]`.
8. `npx nx run-many -t lint -p web-ui web-data-access --fix` — fills the libraries' `package.json` `peerDependencies` (rule `@nx/dependency-checks`): ui gains `@ledger/web/data-access`; data-access gains `rxjs`, `@ledger/api-client`, `@angular/router`.

## Errors actually hit (all reproducible — good GOTCHA material)
- **Buildable → non-buildable.** With api-client still without a `build` target: `nx build web-data-access` → `error TS6059: File '…/libs/api-client/src/generated/encoder.ts' is not under 'rootDir' '…/libs/web/data-access/src'. 'rootDir' is expected to contain all source files.` (one per generated file), and `nx lint web-data-access` → `Buildable libraries cannot import or export from non-buildable libraries  @nx/enforce-module-boundaries` (root eslint config has `enforceBuildableLibDependency: true` since the workspace was created). Fix = step 6. Tests were green the whole time (they compile from source through the path aliases).
- **Missing generated client.** After `rm -rf libs/api-client/src/generated && nx reset`: `nx test web-data-access` → `Could not resolve "./generated"`, `TS2307: Cannot find module './generated'…`, `TS2305: Module '"@ledger/api-client"' has no exported member 'AccountsService'`; `nx test web-ui` fails the same way (it type-checks data-access because of step 5). Fix = step 7. `"^generate"` means "run `generate` on my dependencies"; observed: Nx looks THROUGH projects that have no such target — `nx test web-ui` runs `api-client:generate` although web-ui only depends on web-data-access.
- **`@nx/dependency-checks`.** Fresh library: `The "@angular/common" package is not used by "web-ui" project`; after the move: `The "web-ui" project uses the following packages, but they are missing from "peerDependencies":` — both auto-fixable (step 8).
- Why `--buildable` at all: `nx g @nx/angular:library --help` says `vitest-angular` "uses the `@nx/angular:unit-test` executor (requires Angular v21+ and a buildable/publishable library)"; a non-buildable library would default to `vitest-analog` (AnalogJS + `@nx/vitest`, a second test setup and more new packages). The unit-test executor reads its compiler options from the project's `build` target.

## Real output (lesson-33-solution)
- `npx nx run-many -t test --exclude=ledger-api`: web-data-access `Test Files 5 passed (5) / Tests 17 passed (17)`, web-ui `4 passed / 11 passed`, ledger-web `9 passed / 35 passed` (63 tests, same total as before the move: 15 files/50 tests at L26 + L30's 13).
- `rm -rf dist && npx nx build web-ui` → `Running target build for project web-ui and 3 tasks it depends on:` `api-client:generate` → `api-client:build:production` → `web-data-access:build:production` → `web-ui:build:production`; `dist/libs/{api-client,web/data-access,web/ui}` (Angular Package Format: `package.json`, `fesm2022/`, `.d.ts`). This is `^build` from L32 finally doing something.
- `npx nx build ledger-web` runs only `api-client:generate` + `ledger-web:build:production`: the app's own `dependsOn` (lesson 26) replaces the `^build` default, and `@angular/build:application` compiles the libraries from SOURCE through the tsconfig paths — it never reads `dist/libs`. Lazy chunks unchanged (`account-detail-page`, `transfer-form`, `transactions-page`).
- Affected (`npx nx show projects --affected -t test --files=…`): `libs/web/ui/src/lib/money-pipe.ts` → `["ledger-web","web-ui"]`; `libs/web/data-access/src/lib/accounts-store.ts` → `["web-data-access","ledger-web","web-ui"]`; `apps/ledger-web/src/app/app.ts` → `["ledger-web"]`.
- Second `nx test web-ui`: `nx run api-client:generate [local cache]`, `nx run web-ui:test [existing outputs match the cache, left as is]`.

## Changes to EARLIER lessons' checks (course repo) — writers of 15–22, 26, 30 please note
- NEW `scripts/lib/web-layout.mjs`: finds a frontend file at its original app path or, by basename, under `libs/web/*/src`. All structural scripts of L15–21, L22 (`required-specs`, `sabotage`), L26 (`client-shape`) and L30 (`auth-shape`) use it; assertions are unchanged.
- NEW `scripts/nx-lesson-specs.mjs NN`: runs `*.lesson-NN.spec.ts` in whichever project owns them (`npx nx run-many -t test --projects=… --include='**/*.lesson-NN.spec.ts'`); fails if none exists or a spec is outside every project. `checks.json` of L15–21 and L30 call it instead of `npx nx test ledger-web --include=…`. At lessons 15–31 it resolves to exactly `--projects=ledger-web`, so "Checked:" lines that quote the old command remain true for the learner.
- L22 sabotage now runs `nx test <owning project> --include=**/account-card.spec.ts`.

## Docs fetched live (2026-12-12)
- https://nx.dev/docs/technologies/angular/generators — `library`: usage `nx g @nx/angular:library <directory> [options]`; examples (`libs/my-ui-lib --tags=ui`, `--buildable`, `libs/nested/my-lib --importPath=@myorg/nested/my-lib`); option table (buildable/publishable default false, importPath "Must be a valid npm name", routing/lazy/parent, standalone default true, unitTestRunner choices and defaults). Cross-checked against `npx nx g @nx/angular:library --help` (Nx 24.0.5) — identical wording.
- https://nx.dev/docs/reference/nx-json, https://nx.dev/docs/reference/project-configuration (see L32 notes) for `targetDefaults` keyed by executor and `dependsOn`.
- 404: https://nx.dev/docs/concepts/decisions/project-dependency-rules (the URL in CURRICULUM.md) — the library-types page moved; NOT re-located. The four library categories (feature / ui / data-access / util) are therefore UNVERIFIED against a live page in these notes; the writer must find the current URL (try nx.dev llms.txt) before quoting.

## Deviations from CURRICULUM.md
- AccountList also moves to `ui` (pure inputs/outputs). Types (`account.ts`, `transaction.ts`, `transfer.ts`) and `problem-detail.ts` go to data-access.
- `@ledger/web/ui` is not a valid npm name (two slashes) although the docs say importPath "Must be a valid npm name"; the generator and ng-packagr accept it (`Built @ledger/web/ui`). Kept because CURRICULUM fixes the aliases. Worth one honest GOTCHA; these packages are `private` and never published.
- api-client had to become buildable (not in CURRICULUM's file list).
- Lint is not part of this lesson's checks: `nx run-many -t lint` is still red for `api-client` (ESLint walks the generated code: `134 problems (44 errors, 90 warnings)`); L35 fixes that with an ignore. `nx lint web-ui web-data-access ledger-web` are green here.

## Prof-notes lesson write-up (2026-12-12, lesson writer)
Written from scratch (lesson.md 6 figures, quiz.json 4 questions, hints.json 3 levels). Carried example: lesson 32's Low-balance `title` edit, now in `libs/web/ui/src/lib/account-card.html`.

Re-verified in a throwaway worktree (reference @ lesson-33-start / lesson-33-solution, Nx 24.0.5, NX_DAEMON=false):
- `--dry-run` of the web-ui generator at lesson-33-start: the CREATE/UPDATE list quoted in the lesson (verbatim, 17 lines + NOTE).
- Start state: `nx show projects` = the 4 old projects; `nx test ledger-web` fails with `TS2307: Cannot find module '@ledger/web/data-access'`.
- Solution graph (`nx graph --file`): `ledger-web -> web-ui, web-data-access, api-client (static)`, `web-ui -> web-data-access`, `web-data-access -> api-client`, `api-client -> api-contract(implicit)`, `ledger-api -> api-contract(implicit)`.
- affected `-t test`: ui account-card.html/.ts → `["ledger-web","web-ui"]`; data-access accounts-store.ts → all three web projects; app.ts → `["ledger-web"]`; tsconfig.base.json → `["web-data-access","ledger-api","ledger-web","web-ui"]` (`-t build` adds api-client).
- `nx run-many -t test --exclude=ledger-api` cold: web-ui 4/11, web-data-access 5/17, ledger-web 9/35, 6.3 s, `0/4 hit`. `nx affected -t test --uncommitted` after the card edit: web-ui + ledger-web ran, `1/3 hit`, 3.5 s; after a store edit: all three, `1/4 hit`, 4.1 s.
- `rm -rf dist && nx build web-ui`: `Running target build for project web-ui and 3 tasks it depends on`, generate [local cache] → api-client:build → web-data-access:build → web-ui:build, `Built @ledger/…`, 2.8 s; `dist/libs/web/ui` holds `esm2022/`, `index.d.ts`, `package.json` (not `fesm2022` as the builder's note said — ng-packagr-lite output).
- `nx build ledger-web --skip-nx-cache`: only generate + ledger-web:build; lazy chunks `transfer-form`, `account-detail-page`, `transactions-page`.

Quoted from the builder's notes (not re-run): TS6059 and the `Buildable libraries cannot import or export from non-buildable libraries` lint message; `TS2307: Cannot find module './generated'` after deleting src/generated; `^generate` looking through web-data-access; `added 37 packages`; the ng-packagr deprecation warning; `@nx/dependency-checks` messages; the vitest-angular --help sentence; "18 app files and 6 library files".

Docs fetched live today: library types now at https://nx.dev/docs/kb/project-dependency-rules (the CURRICULUM URL /docs/concepts/decisions/project-dependency-rules 301-redirects there); quotes for ui/data-access/feature/util definitions. https://nx.dev/docs/kb/folder-structure table: ui → "ui, util", data-access → "data-access, util", feature → "Any type". generate-code ("generators are just functions with a specific signature…"; the page does not mention --dry-run — the flag's behaviour is the observed NOTE line). crafting-your-workspace: discourages tsconfig `paths` for new workspaces in favour of TS project references (paraphrased in the trap; no long verbatim quote).

Validator: 0 errors, 0 warnings (2,397 words). render-check ✔.
