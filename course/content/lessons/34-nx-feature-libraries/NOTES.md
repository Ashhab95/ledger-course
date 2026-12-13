# Lesson 34 — answer-key notes (P2)

## Start delta (`lesson-33-solution..lesson-34-start`, 8 files, check files only)
- MOVED (imports rewritten, otherwise unchanged): `accounts-page.lesson-16/17`, `deposit-form.lesson-19`, `transfer-form.lesson-20`, `transactions-page.lesson-21` → `libs/web/feature-accounts/src/lib/`; `login-page.lesson-30` → `libs/web/feature-auth/src/lib/`; `auth/auth-guard.lesson-30.spec.ts` → `apps/ledger-web/src/app/auth-guard.lesson-30.spec.ts` (it drives the real `appRoutes`, so it stays with the shell).
- EDITED `app.routes.lesson-18.spec.ts`: no longer imports `AccountDetailPage` (a static import of a lazy library from the app). It navigates with `harness.navigateByUrl('/accounts/2')`, asserts `harness.routeNativeElement.tagName` is `ledger-account-detail-page`, and reads `id()` through a structural type.
- The learner's own `deposit-form.spec.ts` (L22) is moved by the learner with `deposit-form.ts` (solution delta).

## Solution — exact commands
```
npx nx g @nx/angular:library libs/web/feature-accounts --name=web-feature-accounts --importPath=@ledger/web/feature-accounts --buildable --prefix=ledger --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts
npx nx g @nx/angular:library libs/web/feature-auth     --name=web-feature-auth     --importPath=@ledger/web/feature-auth     --buildable --prefix=ledger --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts
```
Real output (first): the L33 list plus `CREATE libs/web/feature-accounts/src/lib/lib.routes.ts` and `UPDATE apps/ledger-web/src/app/app.routes.ts`. No `npm install` this time (ng-packagr is already there), nx.json unchanged.
What `--routing --lazy --parent` generated (verbatim):
- `lib.routes.ts`: `export const webFeatureAccountsRoutes: Route[] = [{ path: '', component: WebFeatureAccounts }];`
- `src/index.ts`: `export * from './lib/lib.routes';` + the placeholder component export.
- in `app.routes.ts`, as the FIRST entry: `{ path: 'web-feature-accounts', loadChildren: () => import('@ledger/web/feature-accounts').then((m) => m.webFeatureAccountsRoutes) }` — and the generator reformats the whole file with Prettier's default 80 columns (every long route object is re-wrapped). The answer key keeps the idea and rewrites the entry by hand (path, export name, guard).
- Help text of the options (Nx 24.0.5): `--routing` "Add router configuration. See `lazy` for more information."; `--lazy` "Add `RouterModule.forChild` when set to true, and a simple array of routes when set to false." (for the default standalone library it produced a plain `Route[]` + a `loadChildren` parent entry, no NgModule); `--parent` "Path to the parent route configuration using `loadChildren` or `children`, depending on what `lazy` is set to."

Then by hand:
1. Delete the placeholders (`src/lib/web-feature-accounts/`, `src/lib/web-feature-auth/`).
2. `git mv` into `libs/web/feature-accounts/src/lib/`: `accounts-page.{ts,html}`, `account-detail-page.{ts,html}`, `deposit-form.{ts,html,css}` (+ the learner's `deposit-form.spec.ts`), `transactions-page.{ts,html,css}`, `transfer-form.{ts,html,css}`; into `libs/web/feature-auth/src/lib/`: `login-page.{ts,html,css}`. Inside a library imports are relative again (`./deposit-form`); `@ledger/web/ui` / `@ledger/web/data-access` stay.
3. `feature-accounts/src/lib/lib.routes.ts`: `accountsRoutes` = `''` → AccountsPage, `':id'` → AccountDetailPage, `':id/transactions'` → TransactionsPage; `transferRoutes` = `''` → TransferForm. Titles move here. Plain `component:` — the library is already one lazy chunk. `feature-auth`: `authRoutes` = `''` → LoginPage.
4. Each feature's `index.ts` exports ONLY `./lib/lib.routes`.
5. `apps/ledger-web/src/app/app.routes.ts` (whole table): `''` redirect; `login` → `loadChildren: () => import('@ledger/web/feature-auth').then((m) => m.authRoutes)`; `accounts` and `transfer` → `canActivate: [authGuard]` + `loadChildren` of `accountsRoutes` / `transferRoutes`; `**` → NotFoundPage (guarded). `authGuard` is imported from `@ledger/web/data-access`.
6. `npx nx run-many -t lint -p web-feature-accounts web-feature-auth --fix` (peerDependencies: `@angular/router`, `rxjs`, `@ledger/web/ui`, `@ledger/web/data-access`, `@angular/forms`, …).
- What is left in `apps/ledger-web/src/app`: `app.{ts,html,css}`, `app.config.ts`, `app.routes.ts`, `not-found-page.ts` + two course specs. 771 lines of app TypeScript at L31 → the shell.

## Real output (lesson-34-solution)
- Tests: web-data-access 5 files/17, web-ui 4/11, web-feature-auth 1/4, web-feature-accounts 6/23, ledger-web 2/8 — still 63.
- `npx nx build ledger-web`: `Initial chunk files  main-….js 302.59 kB (83.74 kB transfer), styles 511 bytes`; `Lazy chunk files  chunk-….js "-" 84.08 kB (shared), chunk-….js "index" 24.17 kB (feature-accounts), chunk-….js "index" 4.48 kB (feature-auth)`. Before (L33): three lazy chunks named `account-detail-page`, `transfer-form`, `transactions-page`, and AccountsPage + LoginPage inside main. Hashes change per build; the names "index" come from the libraries' `index.ts`.
- `nx graph --file` dependencies: `ledger-web → api-client(static), web-data-access(static), web-feature-auth(dynamic), web-feature-accounts(dynamic)`; `web-feature-accounts → web-ui, web-data-access, api-client (static)`; `web-feature-auth → api-client, web-data-access`; `web-ui → web-data-access` (still — fixed in L35); `web-data-access → api-client`; `api-client → api-contract(implicit)`; `ledger-api → api-contract(implicit)`. The `dynamic` type is how Nx records an `import()`.
- `apps/ledger-web` still depends statically on api-client (`provideApi('')` in app.config.ts) and data-access (interceptor, guard, AuthStore for the nav).

## Changes to earlier lessons' checks (course repo)
- `scripts/lib/web-layout.mjs` gained `routeTable(webDir)`: flattens `app.routes.ts` + the `*.routes.ts` of every library mounted with `loadChildren` into leaf routes (`fullPath`, `component`, `lazy`, `guarded`).
- L18 `routing-shape`, L21 `resource-shape`, L30 `auth-shape` have a "feature mode" branch (when app.routes.ts uses `loadChildren`) that asserts the SAME facts on the flattened table: `/accounts` → AccountsPage, `/accounts/:id` exists and is lazy, `/accounts/:id/transactions` exists and is lazy, `login` exists and is unguarded, every other leaf (≥5) is behind `canActivate: [authGuard]` (own or on its mount). The pre-L34 branches are untouched.

## Docs fetched live (2026-12-12)
- https://angular.dev/guide/routing/loading-strategies — `loadComponent` ("lazily load the JavaScript for a component at the point at which that route would become active"), `loadChildren` ("lazily loads child routes during route matching"; the loader returns "a Promise that resolves to an Angular component or a set of routes"), bundles ("separate JavaScript \"chunks\" that the router requests only when the user visits the corresponding route"), trade-off ("eager loading is recommended for primary landing page(s) while other pages would be lazy-loaded"), loaders run "within the injection context of the current route". The page's own example is `loadChildren: () => import('./admin/admin.routes')` (default export); ours uses `.then((m) => m.accountsRoutes)` — the form the Nx generator writes.
- https://angular.dev/guide/routing/route-guards — canActivate / canActivateChild / canMatch definitions.
- https://nx.dev/docs/technologies/angular/generators — `routing`, `lazy`, `parent` (see L33 notes).

## GOTCHAs / unverified — please read
- **Deviation from the "landing page is eager" advice:** `/accounts` (the landing page) is now lazy because the whole feature is one chunk. The docs recommend eager loading for the primary landing page. Mention the trade-off honestly; do not claim lazy is strictly better.
- **Do NOT claim the guard prevents the chunk download.** "loadChildren lazily loads child routes during route matching" — matching happens before `canActivate` runs, and neither Angular page says `canActivate` stops the fetch (`canMatch` is the guard that acts during matching). An early draft comment in the answer key said so and was removed. What IS verified (L30 guard spec on the real routes): anonymous `/transfer` → `/login?returnUrl=%2Ftransfer`. Whether the chunk is fetched first: UNVERIFIED.
- A parent's `canActivate` covering its children is asserted by behaviour (spec above), not by a quoted doc sentence.
- "buildable vs non-buildable" (CURRICULUM concept): all four libraries are buildable only because `vitest-angular` requires it (L33 notes). The app never consumes `dist/libs/*`; `nx run-many -t build -p web-feature-accounts,web-feature-auth` works and builds the chain (`api-client:generate → api-client:build → web-data-access:build → web-ui:build → features`).
- The feature libraries were generated WITHOUT `--unitTestRunner` (nx.json's generator default supplies `vitest-angular`).
- `LoginPage` (feature-auth) still injects the generated `AuthService` from `@ledger/api-client` directly — allowed by L35's rules (feature → client).

## Prof-notes lesson write-up (2026-12-12, lesson writer)
Written from scratch (lesson.md 5 figures incl. one `sequence`, quiz.json 4 questions, hints.json 3 levels). Carried example: the Low-balance `title` edit again (L32 → L33 → L34 selection), plus account #2 / anonymous /transfer.

Re-verified in a throwaway worktree (reference @ lesson-34-start / lesson-34-solution, Nx 24.0.5):
- `--dry-run` of the feature-accounts generator at lesson-34-start: CREATE list incl. `src/lib/lib.routes.ts`, `UPDATE tsconfig.base.json`, `UPDATE apps/ledger-web/src/app/app.routes.ts`, no package.json update (quoted with `…` elisions, marked).
- `nx graph --file`: `ledger-web -> api-client(static), web-data-access(static), web-feature-auth(dynamic), web-feature-accounts(dynamic)`; features as in the builder notes; `web-ui -> web-data-access` still present.
- affected `-t test`: ui account-card.html → `["web-feature-accounts","ledger-web","web-ui"]`; deposit-form.ts → `["web-feature-accounts","ledger-web"]`; login-page.ts → `["web-feature-auth","ledger-web"]`; app.routes.ts → `["ledger-web"]`. Card edit run: 3.2 s (web-ui:test came from the cache — same file contents had been tested in the L33 run; the lesson reports the selection, not that hit).
- tests: data-access 5/17, ui 4/11, feature-auth 1/4, feature-accounts 6/23, ledger-web 2/8 = 63.
- `nx build ledger-web --skip-nx-cache`: initial main 302.59 kB (83.73 kB transfer) + styles 511 B = 303.10 kB (84.24 kB); lazy `-` 84.08 kB, `index` 24.17 kB, `index` 4.48 kB. L33 (measured in the L33 run): initial total 404.51 kB (108.46 kB), lazy transfer-form 6.44, account-detail-page 5.15, transactions-page 3.69 kB. Which `index` is which library is from the builder's notes (sizes match: feature-auth is the small one).
- Non-test TypeScript in apps/ledger-web/src/app: 766 lines at lesson-31-solution (`git show` of every non-spec .ts), 81 at lesson-34-solution (`wc -l`). Builder's note said 771; the lesson uses my 766.
- Router backtracking for `/accounts/2/edit`: verified with a throwaway spec (deleted) on the real `appRoutes`: routed element `ledger-not-found-page`.

Docs fetched live today: angular.dev/guide/routing/loading-strategies (quotes: "Lazily loading routes can significantly improve …", "In general, eager loading is recommended for primary landing page(s) …", "The loadChildren property lazily loads child routes during route matching.", chunks sentence); nx.dev/docs/kb/project-dependency-rules ("Feature libraries are almost always app-specific and are often lazy-loaded.").

Unverified (stated as such in the lesson): whether `canActivate` on the mount prevents the chunk download (trap box + Figure 34.3 note); the order of guard vs download in Figure 34.3. The Try-it's dev-server chunk behaviour was not observed in a browser.
Validator: 0 errors, 0 warnings (2,225 words). render-check ✔.
