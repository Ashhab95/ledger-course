---
id: "34"
slug: "34-nx-feature-libraries"
title: "Libraries and generators II: feature libraries and the thin shell"
phase: 6
minutes: 75
concepts:
  - { name: "Nx — Angular generators (library --routing --lazy --parent)", url: "https://nx.dev/docs/technologies/angular/generators" }
  - { name: "Angular — Route loading strategies (loadChildren)", url: "https://angular.dev/guide/routing/loading-strategies" }
  - { name: "Angular — Route guards", url: "https://angular.dev/guide/routing/route-guards" }
  - { name: "Nx — Project dependency rules (feature libraries)", url: "https://nx.dev/docs/kb/project-dependency-rules" }
files:
  - "libs/web/feature-accounts/src/lib/lib.routes.ts"
  - "libs/web/feature-accounts/src/index.ts"
  - "libs/web/feature-auth/src/lib/lib.routes.ts"
  - "libs/web/feature-auth/src/index.ts"
  - "apps/ledger-web/src/app/app.routes.ts"
  - "tsconfig.base.json"
prereqs: ["33", "18", "30"]
figures: 5
---

:::questions
1. **A hundred kilobytes lighter.** At lesson 33 the browser had to download 404.51 kB of JavaScript and CSS before drawing anything. After this lesson the same app needs 303.10 kB up front, and no code was deleted. Where did the other 101 kB go, and when does the browser fetch it?
2. **An arrow of a new kind.** `nx graph` now prints `ledger-web -> web-feature-accounts(dynamic)`, though no file in the app has an `import … from '@ledger/web/feature-accounts'` at the top. What makes that arrow, and what does "dynamic" mean?
3. **Eighty-one lines.** `apps/ledger-web/src/app` held 766 lines of non-test TypeScript at lesson 31; now it holds 81. Yet `/accounts/2` still shows account #2, and an anonymous visit to `/transfer` still lands on `/login?returnUrl=%2Ftransfer`. Which of those 81 lines still know those URLs?

*Guess first. The first answer is three files the router asks for later; the second, a function call that looks like an import; the third, one routing table.*
:::

Lesson 33 cut the reusable parts of the frontend into `web-ui` and `web-data-access`, but the pages stayed behind: `AccountsPage`, `AccountDetailPage`, `DepositForm`, `TransactionsPage`, `TransferForm` and `LoginPage` still live in `apps/ledger-web`, and the routing table from lesson 18 still names each of them. The app is still the biggest box in the graph. This lesson moves the pages into two **feature libraries**, `libs/web/feature-accounts` and `libs/web/feature-auth`, each owning its pages and its routes. What remains of the app is a **shell**: the top bar, the providers, and one table that says which feature owns which URL and who may enter. Every page works as before; the bundle and the graph change shape (Figure 34.1).

```diagram
{
  "figure": "34.1",
  "caption": "The pages leave the app for two feature libraries, and the app reaches them only through arrows of a new kind.",
  "look": "Look at the two dashed arrows in (b): the shell no longer imports any page. It names the feature libraries inside import() calls, and Nx records those arrows as dynamic.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "line": "primary", "label": "static import" },
    { "line": "dashed", "label": "dynamic import()" }
  ],
  "panels": [
    { "title": "(a) lesson 33: the pages are in the app", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "6 pages + routes + shell", "role": "frontend", "mono": true, "x": 150, "y": 10, "w": 200, "h": 44 },
        { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 60, "y": 110, "w": 150, "h": 40 },
        { "id": "da", "label": "web-data-access", "role": "frontend", "mono": true, "x": 290, "y": 110, "w": 150, "h": 40 }
      ],
      "edges": [
        { "from": "web", "to": "ui" },
        { "from": "web", "to": "da" },
        { "from": "ui", "to": "da" }
      ]
    } },
    { "title": "(b) lesson 34: two feature libraries, a thin shell", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "shell: 81 lines", "role": "frontend", "mono": true, "x": 175, "y": 10, "w": 170, "h": 44 },
        { "id": "fa", "label": "web-feature-accounts", "sub": "5 pages", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 100, "w": 180, "h": 44 },
        { "id": "fl", "label": "web-feature-auth", "sub": "LoginPage", "role": "frontend", "mono": true, "x": 340, "y": 100, "w": 180, "h": 44 },
        { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 0, "y": 200, "w": 150, "h": 40 },
        { "id": "da", "label": "web-data-access", "role": "frontend", "mono": true, "x": 260, "y": 200, "w": 150, "h": 40 }
      ],
      "edges": [
        { "from": "web", "to": "fa", "label": "dynamic", "style": "dashed" },
        { "from": "web", "to": "fl", "label": "dynamic", "style": "dashed" },
        { "from": "fa", "to": "ui" },
        { "from": "fa", "to": "da" },
        { "from": "fl", "to": "da" },
        { "from": "ui", "to": "da" },
        { "from": "web", "to": "da", "via": [ { "x": 260, "y": 80 }, { "x": 260, "y": 180 }, { "x": 335, "y": 180 } ] }
      ]
    } }
  ]
}
```

## A page that only one URL needs should not ship with the app

By lesson 33 three routes were lazy with `loadComponent` (lesson 18's technique), which "lazily load[s] the JavaScript for a component at the point at which that route would become active". The other pages, `AccountsPage` and `LoginPage`, were plain `component:` entries, so their code and everything only they import sat in `main.js`. Lazy loading by component works, but it is decided page by page in the app's routing table, and the app still has to import, by path, every page it lazy-loads.

Angular's second lazy tool works one level up. **`loadChildren`** "lazily loads child routes during route matching": instead of one component, the router fetches a whole array of routes, and with it every page those routes name. The loader returns "a Promise that resolves to an Angular component or a set of routes". The bundler turns each dynamic `import()` target into "separate JavaScript \"chunks\" that the router requests only when the user visits the corresponding route". Point `loadChildren` at a library's `index.ts` and the library becomes one chunk.

:::keyidea A feature library brings its own map
Before, the head office kept a floor plan of every room in every branch. Now each branch department hands over its own floor plan, and head office keeps only the address book: "accounts is on the second floor, ask them for the rest". A feature library exports its routes; the shell mounts them under a prefix and never names a page.
:::

:::docs https://angular.dev/guide/routing/loading-strategies
"Lazily loading routes can significantly improve the load speed of your Angular application by removing large portions of JavaScript from the initial bundle." … "In general, eager loading is recommended for primary landing page(s) while other pages would be lazy-loaded."
:::

That second sentence matters below: Ledger's landing page is `/accounts`, and this lesson makes it lazy.

## The generator mounts the library for you, almost

The feature libraries come from lesson 33's generator with three more flags. From the lesson-34 start state:

```text
$ npx nx g @nx/angular:library libs/web/feature-accounts --name=web-feature-accounts \
    --importPath=@ledger/web/feature-accounts --buildable --prefix=ledger \
    --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts --dry-run
CREATE libs/web/feature-accounts/project.json
…                                                    (the same files as in lesson 33)
CREATE libs/web/feature-accounts/src/index.ts
CREATE libs/web/feature-accounts/src/lib/lib.routes.ts
UPDATE tsconfig.base.json
CREATE libs/web/feature-accounts/src/lib/web-feature-accounts/web-feature-accounts.ts
…
UPDATE apps/ledger-web/src/app/app.routes.ts
CREATE libs/web/feature-accounts/eslint.config.mjs

NOTE: The "dryRun" flag means no changes were made.
```

**`--routing`** adds a route file, `lib.routes.ts`. **`--lazy`** makes the parent load it lazily; for a standalone library it produces a plain `Route[]`, no NgModule. **`--parent`** names the routing file that should mount it. There is no `UPDATE package.json` this time (ng-packagr is installed since lesson 33) and no `--unitTestRunner`: `nx.json`'s generator defaults already say `vitest-angular`. The generator writes, verbatim:

```ts
// libs/web/feature-accounts/src/lib/lib.routes.ts (generated)
export const webFeatureAccountsRoutes: Route[] = [{ path: '', component: WebFeatureAccounts }];
```

and inserts as the first entry of `app.routes.ts`:

```ts
{ path: 'web-feature-accounts', loadChildren: () => import('@ledger/web/feature-accounts').then((m) => m.webFeatureAccountsRoutes) },
```

It also reformats the whole file with Prettier. The shape is right; the path, the export name and the guard are not Ledger's. Keep the idea, delete the placeholder component, and rewrite both files by hand (Figure 34.4 shows the result).

:::trap The generated mount is not the finished route
After the generator, `/web-feature-accounts` shows a placeholder and `/accounts` still uses the old pages. The generated entry has no `canActivate`, so leaving it in would add an unguarded URL to an app where every page but `/login` requires a login. Delete it when you write the real mounts.
:::

## Each feature owns its pages and its routes

Move the pages with `git mv`. Into `libs/web/feature-accounts/src/lib/`: `accounts-page.{ts,html}`, `account-detail-page.{ts,html}`, `deposit-form.{ts,html,css}` with your own lesson-22 `deposit-form.spec.ts`, `transactions-page.{ts,html,css}` and `transfer-form.{ts,html,css}`. Into `libs/web/feature-auth/src/lib/`: `login-page.{ts,html,css}`. Inside a library, imports become relative again (`'./deposit-form'`); `@ledger/web/ui` and `@ledger/web/data-access` stay. The transfer form joins the accounts feature because it is one more thing you do with your accounts, and one chunk for both is simpler than two tiny ones. Figure 34.2 shows what moved.

```diagram
{
  "figure": "34.2",
  "caption": "Every page folder leaves the app; what stays is the code all pages share and the one table that maps URLs to features.",
  "look": "Look at the crimson file on the right: app.routes.ts is the only file that still mentions accounts or transfer, and it names libraries, not pages.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "shell code" }, { "role": "neutral", "label": "moves to a feature library" } ],
  "left": { "title": "app/ at lesson 33", "spec": { "type": "stack",
    "layers": [
      { "label": "accounts/", "sub": "page, detail, deposit form", "role": "neutral", "mono": true },
      { "label": "transactions/ · transfers/", "sub": "history page, transfer form", "role": "neutral", "mono": true },
      { "label": "auth/login-page.*", "role": "neutral", "mono": true },
      { "label": "app.* · app.config.ts", "role": "frontend", "mono": true },
      { "label": "app.routes.ts", "sub": "names 6 pages", "role": "frontend", "mono": true },
      { "label": "not-found-page.ts", "role": "frontend", "mono": true }
    ]
  } },
  "right": { "title": "app/ at lesson 34", "spec": { "type": "stack",
    "layers": [
      { "label": "app.* · app.config.ts", "sub": "top bar, providers", "role": "frontend", "mono": true },
      { "label": "app.routes.ts", "sub": "mounts 2 features", "role": "frontend", "mono": true, "accent": true },
      { "label": "not-found-page.ts", "role": "frontend", "mono": true }
    ]
  } },
  "verdict": "766 lines of non-test TypeScript at lesson 31, 81 now."
}
```
 The route file of `feature-accounts`:

```ts
import { Route } from '@angular/router';
import { AccountDetailPage } from './account-detail-page';
import { AccountsPage } from './accounts-page';
import { TransactionsPage } from './transactions-page';
import { TransferForm } from './transfer-form';

/**
 * Everything under /accounts. Paths are RELATIVE to wherever the shell mounts this array
 * (`{ path: 'accounts', loadChildren: … }`), so '' is /accounts and ':id' is /accounts/:id.
 * Plain `component:` is enough here: the whole library is already one lazy chunk.
 */
export const accountsRoutes: Route[] = [
  { path: '', component: AccountsPage, title: 'Accounts · Ledger' },
  { path: ':id', component: AccountDetailPage, title: 'Account · Ledger' },
  { path: ':id/transactions', component: TransactionsPage, title: 'Transactions · Ledger' },
];

/** Mounted by the shell at /transfer. Same library, same chunk, a second entry point. */
export const transferRoutes: Route[] = [{ path: '', component: TransferForm, title: 'Transfer · Ledger' }];
```

`feature-auth`'s file is one line of routes: `export const authRoutes: Route[] = [{ path: '', component: LoginPage, title: 'Log in · Ledger' }];`. Each feature's `src/index.ts` exports only its routes:

```ts
// The public API of a feature library is its ROUTES. The shell lazy-loads them; nobody imports the pages directly.
export * from './lib/lib.routes';
```

:::keyidea A feature's door lets out URLs, not components
A ui library's door lets out components to be placed in templates; a feature library's door lets out only routes. No project can import `AccountsPage` any more, because nothing exports it, so the only way in is a URL the shell mounts.
:::

:::yourturn Where does each URL go?
With `accountsRoutes` mounted at `accounts` and `transferRoutes` at `transfer`, which component draws (a) `/accounts`, (b) `/accounts/2/transactions`, (c) `/transfer`, (d) `/accounts/2/edit`?

---

(a) `AccountsPage`: the mount consumes `accounts`, and `''` matches the empty rest. (b) `TransactionsPage`: `:id/transactions` matches `2/transactions` with `id = '2'`, bound to the page's `id` input by lesson 18's `withComponentInputBinding()`. (c) `TransferForm`, through the second export. (d) `NotFoundPage`: no child of `accounts` matches `2/edit`, so the router backs out of the mount and the shell's `**` wildcard takes the URL. We checked it with a throwaway spec on the real routes: the routed element was `ledger-not-found-page`.
:::

## The shell keeps one table: which feature owns which URL

The whole of `apps/ledger-web/src/app/app.routes.ts` at the solution:

```ts
import { Routes } from '@angular/router';
import { authGuard } from '@ledger/web/data-access';
import { NotFoundPage } from './not-found-page';

/**
 * The shell's whole routing table: which FEATURE owns which URL prefix, and who may enter.
 * The pages themselves live in feature libraries. `loadChildren` + a dynamic import() means each library
 * becomes its own chunk, downloaded the first time someone visits one of its URLs.
 */
export const appRoutes: Routes = [
  // pathMatch: 'full' — without it the empty path is a prefix of EVERY url and would redirect everything.
  { path: '', pathMatch: 'full', redirectTo: 'accounts' },
  // The only unguarded feature: you cannot be logged in before you log in.
  { path: 'login', loadChildren: () => import('@ledger/web/feature-auth').then((m) => m.authRoutes) },
  {
    path: 'accounts',
    // One guard on the mount covers every route of the feature: a child cannot activate unless its parent may.
    canActivate: [authGuard],
    loadChildren: () => import('@ledger/web/feature-accounts').then((m) => m.accountsRoutes),
  },
  {
    path: 'transfer',
    canActivate: [authGuard],
    loadChildren: () => import('@ledger/web/feature-accounts').then((m) => m.transferRoutes),
  },
  // The router takes the FIRST match, so the wildcard must stay last. Guarded too: strangers see nothing of the app.
  { path: '**', component: NotFoundPage, title: 'Not found · Ledger', canActivate: [authGuard] },
];
```

**`import('@ledger/web/feature-accounts')`** is a **dynamic import**: a function call that returns a Promise of the module, evaluated only when the arrow function runs, which the router does when a URL under `accounts` is first matched. The bundler sees the call, resolves the alias through `tsconfig.base.json` as in lesson 33, and makes that module and everything only it needs a separate chunk. Nx sees the same call and records the arrow as **dynamic**, which answers question 2. `.then((m) => m.accountsRoutes)` picks the named export; Angular's docs also show a default-export form, `loadChildren: () => import('./admin/admin.routes')`, and the Nx generator writes the named form used here. `authGuard` now comes from `@ledger/web/data-access`, where lesson 33 put it. Figure 34.3 follows one navigation through it, and Figure 34.4 is the resulting route tree.

```diagram
{
  "figure": "34.3",
  "caption": "The first visit to /accounts/2 after login: matching the accounts prefix makes the router fetch the feature's routes, and only then can it match :id.",
  "look": "Look at message 2, the only download in the figure: it fetches the whole feature at once, so a later click to /accounts/2/transactions downloads nothing.",
  "type": "sequence",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular in the browser" }, { "role": "infra", "label": "server of static files" }, { "line": "dashed", "label": "return" } ],
  "actors": [
    { "id": "router", "label": "Router", "role": "frontend" },
    { "id": "host", "label": "file server", "sub": "dev server or dist", "role": "infra" },
    { "id": "page", "label": "AccountDetailPage", "role": "frontend", "mono": true }
  ],
  "messages": [
    { "from": "router", "to": "router", "label": "match 'accounts'", "mono": true, "step": 1 },
    { "from": "router", "to": "host", "label": "GET feature chunk", "step": 2, "style": "accent" },
    { "from": "host", "to": "router", "label": "accountsRoutes", "style": "dashed", "mono": true },
    { "from": "router", "to": "router", "label": "match ':id'", "mono": true, "step": 3 },
    { "from": "router", "to": "page", "label": "create, id = '2'", "mono": true, "step": 4 }
  ],
  "notes": [ { "over": "router", "after": 4, "text": "authGuard on the mount also runs; its order relative to step 2 was not measured" } ]
}
```


```diagram
{
  "figure": "34.4",
  "caption": "The shell's table has five entries; every page-level route lives one level down, inside the library that owns it.",
  "look": "Look at the crimson mount: one canActivate on accounts guards all three of its children, which is why the feature's own route file contains no guard at all.",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "shell (apps/ledger-web)" },
    { "role": "neutral", "label": "feature library routes" }
  ],
  "root": { "label": "appRoutes", "role": "frontend", "mono": true, "children": [
    { "label": "''", "sub": "→ accounts", "role": "frontend", "mono": true },
    { "label": "login", "sub": "authRoutes", "role": "frontend", "mono": true, "children": [
      { "label": "''", "sub": "LoginPage", "role": "neutral", "mono": true }
    ] },
    { "label": "accounts", "sub": "authGuard", "role": "frontend", "mono": true, "accent": true, "children": [
      { "label": "''", "sub": "AccountsPage", "role": "neutral", "mono": true },
      { "label": ":id", "sub": "AccountDetailPage", "role": "neutral", "mono": true },
      { "label": ":id/transactions", "sub": "TransactionsPage", "role": "neutral", "mono": true }
    ] },
    { "label": "transfer", "sub": "authGuard", "role": "frontend", "mono": true, "children": [
      { "label": "''", "sub": "TransferForm", "role": "neutral", "mono": true }
    ] },
    { "label": "**", "sub": "NotFoundPage", "role": "frontend", "mono": true }
  ] }
}
```

:::trap A guard on the mount is not proof that the chunk was never downloaded
It is tempting to say `canActivate` keeps strangers from downloading the accounts code. The docs do not say that. `loadChildren` "lazily loads child routes during route matching", and `canActivate` decides whether a matched route may activate; the guard that acts during matching is `canMatch`. What is verified is behaviour: lesson 30's guard spec, run against these real routes, sends anonymous `/transfer` to `/login?returnUrl=%2Ftransfer`. Whether the chunk was fetched first, we did not measure. The code is not a secret either way; the server's checks from lessons 28–31 protect the money.
:::

:::worked What is left in the app
List the files in `apps/ledger-web/src/app` after the move, and count the non-test TypeScript.

**Solution.** `git ls-tree` at the solution:

| File | Role | Still there because |
|---|---|---|
| `app.ts`, `app.html`, `app.css` | top bar, `<router-outlet>`, logout | every page shares them |
| `app.config.ts` | `provideRouter`, `provideHttpClient(withInterceptors([authInterceptor]))`, `provideApi('')` | providers are app-wide |
| `app.routes.ts` | the table above | the shell decides who owns which URL |
| `not-found-page.ts` | the `**` page | it belongs to no feature |
| `app.routes.lesson-18.spec.ts`, `auth-guard.lesson-30.spec.ts` | course specs | they drive the real `appRoutes` |

`find apps/ledger-web/src/app -name '*.ts' ! -name '*.spec.ts' | xargs wc -l` printed `81 total`; the same files at lesson 31 add up to 766 lines. The two lines in `app.routes.ts` that mention `accounts` and `transfer` are what answers question 3: the URLs live in the table, the pages in the library.
:::

## The bundle and the graph follow the new shape

Build the app and compare the chunk lists (Figure 34.5).

```text
$ npx nx build ledger-web --output-style=static   (lesson 33)
Initial total     404.51 kB | 108.46 kB transfer
Lazy chunk files  transfer-form 6.44 kB · account-detail-page 5.15 kB · transactions-page 3.69 kB

$ npx nx build ledger-web --output-style=static   (lesson 34)
main-RJLQLFHJ.js    | main          | 302.59 kB |  83.73 kB
styles-OKSQ5VK5.css | styles        | 511 bytes | 511 bytes
                    | Initial total | 303.10 kB |  84.24 kB
chunk-DQbay5eu.js   | -             |  84.08 kB |  19.82 kB
chunk-D33HdFHe.js   | index         |  24.17 kB |   6.24 kB
chunk-0Bi9wMqY.js   | index         |   4.48 kB |   1.81 kB
```

The two chunks named `index` are the two libraries' `index.ts` files: 24.17 kB for `feature-accounts` and 4.48 kB for `feature-auth`. The unnamed 84.08 kB chunk is code both features share and the shell does not need, so the bundler split it out once instead of copying it into each. The hashes in the file names change with every build.

```diagram
{
  "figure": "34.5",
  "caption": "Moving AccountsPage, LoginPage and the forms out of the app takes 101 kB out of the download the browser needs before the first page.",
  "look": "Look at the crimson box on the right: the shared 84 kB chunk did not exist at lesson 33, when that code sat inside the initial bundle on the left.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "initial (downloaded first)" }, { "role": "neutral", "label": "lazy (on first visit)" } ],
  "left": { "title": "lesson 33", "spec": { "type": "stack",
    "layers": [
      { "label": "initial: 404.51 kB", "sub": "AccountsPage, LoginPage inside", "role": "frontend" },
      { "label": "transfer-form", "sub": "6.44 kB", "role": "neutral", "mono": true },
      { "label": "account-detail-page", "sub": "5.15 kB", "role": "neutral", "mono": true },
      { "label": "transactions-page", "sub": "3.69 kB", "role": "neutral", "mono": true }
    ]
  } },
  "right": { "title": "lesson 34", "spec": { "type": "stack",
    "layers": [
      { "label": "initial: 303.10 kB", "sub": "shell only", "role": "frontend" },
      { "label": "shared chunk", "sub": "84.08 kB", "role": "neutral", "accent": true },
      { "label": "index (feature-accounts)", "sub": "24.17 kB", "role": "neutral", "mono": true },
      { "label": "index (feature-auth)", "sub": "4.48 kB", "role": "neutral", "mono": true }
    ]
  } },
  "verdict": "Same code; the lazy files arrive when a URL needs them."
}
```

The honest cost is the landing page. `/accounts` is where a logged-in user arrives, and Angular recommends eager loading for "primary landing page(s)". Ledger now needs the shell, the shared chunk and the accounts chunk before Alice sees her cards: one extra round trip on first load, traded for a smaller first download and a feature that owns its own URLs. For a bank app behind a login page, where the first page anyone sees is `/login` (4.48 kB), that trade is reasonable; for a public landing page it might not be.

The project graph changed the same way. `nx graph --file` at the solution prints `ledger-web -> api-client(static), web-data-access(static), web-feature-auth(dynamic), web-feature-accounts(dynamic)`, `web-feature-accounts -> web-ui, web-data-access, api-client (static)` and `web-feature-auth -> api-client, web-data-access (static)`. The app still imports data-access statically, for the interceptor, the guard and the `AuthStore` in the top bar, and the client for `provideApi('')`.

:::worked The card edit, one more time
Lesson 32 and 33's experiment again: the `title` on the Low-balance badge in `libs/web/ui/src/lib/account-card.html`. Which test tasks are selected now, and how many of the 63 tests do they hold?

**Solution.** `npx nx show projects --affected -t test --files=libs/web/ui/src/lib/account-card.html` printed `["web-feature-accounts","ledger-web","web-ui"]`.

| Project | Tests | Selected? | Why |
|---|---|---|---|
| `web-ui` | 11 | yes | owns the file |
| `web-feature-accounts` | 23 | yes | imports `@ledger/web/ui` |
| `ledger-web` | 8 | yes | depends on the feature (dynamic arrows count) |
| `web-data-access` | 17 | no | no arrow to `web-ui` |
| `web-feature-auth` | 4 | no | the login page never shows a card |

42 tests selected, against 63 at lesson 32 and 46 at lesson 33. In a workspace this small the saving is a few seconds; the run took 3.2 s. The structure is what scales: an edit to `login-page.ts` selects only `web-feature-auth` and `ledger-web`.
:::

:::yourturn Predict the selection
At the solution, predict `nx show projects --affected -t test --files=<file> --json` for (a) `libs/web/feature-accounts/src/lib/deposit-form.ts`, (b) `libs/web/feature-auth/src/lib/login-page.ts`, (c) `apps/ledger-web/src/app/app.routes.ts`.

---

(a) `["web-feature-accounts","ledger-web"]`: the feature owns the file and the shell depends on the feature. (b) `["web-feature-auth","ledger-web"]`. (c) `["ledger-web"]`: nothing depends on the app. These are the outputs we got.
:::

:::yourturn The forbidden shortcut
A teammate wants the top bar to show the account count and writes, in `apps/ledger-web/src/app/app.ts`, `import { AccountsPage } from '@ledger/web/feature-accounts';`. (a) Does it compile? (b) If the feature exported `AccountsPage` and it did compile, what would happen to the 24.17 kB chunk? (c) Where should the count come from instead?

---

(a) No: the feature's `index.ts` exports only `accountsRoutes` and `transferRoutes`, so `AccountsPage` is not a member of the module. (b) A static import of the library from the shell would pull its code into `main.js`, and the lazy chunk would shrink to nothing or disappear; Nx would also record a static arrow next to the dynamic one. This is why the lesson-18 course spec stopped importing `AccountDetailPage` in this lesson and recognises the page by its selector instead. (c) From `AccountsStore` in `@ledger/web/data-access`, which the shell may import: state belongs to data-access, pages to features.
:::

:::tryit Watch the chunks arrive
Run the backend (`npx nx serve ledger-api`) and the app (`npx nx serve ledger-web`), open the browser's developer tools on the Network tab filtered to JS, and log in as Alice.

**Predict first.** Which requests appear when the login page loads, and which ones when you land on `/accounts` after logging in?

**Where to look.** The JS rows of the Network tab. The dev server names chunks differently from the production build, but you should see the login feature's chunk arrive with the login page and the accounts feature's code arrive only when `/accounts` is first matched. Click to an account and back: nothing new is downloaded, because the whole feature is one chunk.
:::

## Your task

:::recipe
1. **See the failure:** `npm run check -- 34 --repo practice`: the feature libraries are missing and the moved course specs in `libs/web/feature-*` belong to no project.
2. **Generate** (commit first):
   `npx nx g @nx/angular:library libs/web/feature-accounts --name=web-feature-accounts --importPath=@ledger/web/feature-accounts --buildable --prefix=ledger --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts`
   `npx nx g @nx/angular:library libs/web/feature-auth --name=web-feature-auth --importPath=@ledger/web/feature-auth --buildable --prefix=ledger --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts`
   Delete the placeholder folders `src/lib/web-feature-accounts/` and `src/lib/web-feature-auth/`.
3. **Move** the pages with `git mv` as listed, including your `deposit-form.spec.ts`; make imports inside each library relative.
4. **Routes:** write both `lib.routes.ts` files as listed; each `index.ts` exports only `./lib/lib.routes`.
5. **Shell:** replace `apps/ledger-web/src/app/app.routes.ts` with the table above (delete the generated `web-feature-*` entries).
6. **Lint:** `npx nx run-many -t lint -p web-feature-accounts web-feature-auth --fix` (fills `peerDependencies`).
7. **Run:** `npx nx run-many -t test --exclude=ledger-api` (63 tests in five projects), then `npx nx build ledger-web --output-style=static` and look for the two `index` chunks.
8. Press **Check my work**.
:::

Checked at `lesson-34-solution`: web-data-access 17, web-ui 11, web-feature-auth 4, web-feature-accounts 23, ledger-web 8 tests pass (63); `nx build ledger-web` prints the chunk list above.

:::answers
1. Into three lazy chunks: 24.17 kB for `feature-accounts`, 4.48 kB for `feature-auth`, and an 84.08 kB chunk both share. The router asks for them when a URL under `/login`, `/accounts` or `/transfer` is first matched.
2. The `import('@ledger/web/feature-accounts')` call inside `loadChildren`. It is a dynamic import, evaluated when the router needs the routes; the bundler makes it a chunk, and Nx records it as a dynamic dependency.
3. `app.routes.ts`: two entries mount `accountsRoutes` at `accounts` and `transferRoutes` at `transfer`, each with `canActivate: [authGuard]`. The feature library knows `:id`; the shell knows `accounts` and who may enter.

*The shell owns the addresses, the features own the rooms behind them.*
:::

## Takeaways

1. A feature library holds the container pages for one use case and exports only its routes; `--routing --lazy --parent` generates the route file and a first mount that you then rewrite.
2. `loadChildren: () => import('@ledger/web/feature-…').then((m) => m.…Routes)` makes each feature one lazy chunk and a dynamic arrow in the Nx graph; a guard on the mount covers every child.
3. The app becomes a shell of providers, top bar and one route table; the price is a lazy landing page, which Angular's docs advise against for public front pages.

## Suggested reading

- [Angular — Route loading strategies](https://angular.dev/guide/routing/loading-strategies): `loadComponent` and `loadChildren`, chunks, and the eager-landing-page advice.
- [Angular — Route guards](https://angular.dev/guide/routing/route-guards): `canActivate`, `canActivateChild` and `canMatch`, and which one runs during matching.
- [Nx — Angular generators](https://nx.dev/docs/technologies/angular/generators): `--routing`, `--lazy`, `--parent` on the `library` generator.
- [Nx — Project dependency rules](https://nx.dev/docs/kb/project-dependency-rules): feature libraries as container components, "often lazy-loaded" in the docs' own description of the type, and the `feature-*` naming.
