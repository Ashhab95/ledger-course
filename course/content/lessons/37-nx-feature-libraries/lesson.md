---
id: "37"
slug: "37-nx-feature-libraries"
title: "Libraries and generators II: feature libraries and the thin shell"
phase: 6
minutes: 90
format: 3
concepts:
  - { name: "Nx — Project dependency rules (feature libraries)", url: "https://nx.dev/docs/kb/project-dependency-rules" }
  - { name: "Angular — Route loading strategies (loadChildren)", url: "https://angular.dev/guide/routing/loading-strategies" }
  - { name: "Angular — Route guards (CanActivate, CanMatch)", url: "https://angular.dev/guide/routing/route-guards" }
  - { name: "Nx — Angular generators (library --routing --lazy --parent)", url: "https://nx.dev/docs/technologies/angular/generators" }
files:
  - "libs/web/feature-accounts/src/lib/lib.routes.ts"
  - "libs/web/feature-accounts/src/index.ts"
  - "libs/web/feature-auth/src/lib/lib.routes.ts"
  - "libs/web/feature-auth/src/index.ts"
  - "apps/ledger-web/src/app/app.routes.ts"
  - "tsconfig.base.json"
prereqs: ["36", "21", "33"]
figures: 6
deferred:
  - { what: "house rules about which library may import which (tags and the lint rule), including the rule that refuses a static import of a lazy library", where: "lesson 38" }
  - { what: "where the `lint` target that fills in each library's package.json comes from, although no project.json declares it", where: "lesson 39" }
  - { what: "who serves the built chunks in production, when there is no dev server", where: "lesson 45" }
---

After lesson 36, Ledger's frontend is no longer one block. The reusable panels (Alice's account card, the account list, the money pipe) live in a library called `web-ui`, and the runners and stores that talk to the server live in `web-data-access`. The pages themselves did not move. The accounts list, the account detail page, the deposit form, the history page, the transfer form and the login page all still sit inside the app, and the app's route table still names every one of them. This lesson gives the pages rooms of their own: two **feature libraries**, one for everything Alice does with her accounts and one for logging in. What stays behind in the app is a thin frame and a single table that says which room answers which address. Ledger looks and behaves exactly as before. What changes is how much the browser downloads before the first page appears, and how many tests a change to one page sets off.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "web-libs",
  "builtThrough": "37",
  "figure": "37.1",
  "caption": "This lesson moves the Angular app's pages into feature libraries, which join lesson 36's libraries in `libs/web/*`; the app keeps only its frame.",
  "look": "Look at the crimson box, `libs/web/*`, and the app above it. Nothing outside these two boxes changes in this lesson: the server, the contract and the generated client are exactly as lesson 36 left them."
}
```

Figure 37.1 is the workspace map of lessons 35 and 36: where things live on disk. The crimson box is the frontend's libraries, under the Angular app. Lesson 36 already lifted two libraries out of the app; this lesson lifts out the rest, until the app's box holds only what every page shares.

## Where the pages still are

Start with what lesson 36 built, in its own picture. A library is a room with a door. The room holds code; the door, the library's `src/index.ts`, lets out only what is put there for others, and every other project must come in through it. Nx can see every door that is used, and from those visits it draws the project graph that `affected` walks (lesson 35).

Now look at what is still in the app's folder, `apps/ledger-web/src/app`, at the start of this lesson:

| Folder | What is in it | Which address shows it |
|---|---|---|
| `accounts/` | `AccountsPage`, `AccountDetailPage`, `DepositForm` | `/accounts`, `/accounts/2` |
| `transactions/` | `TransactionsPage` | `/accounts/2/transactions` |
| `transfers/` | `TransferForm` | `/transfer` |
| `auth/` | `LoginPage` | `/login` |
| (top level) | `App`, `app.config.ts`, `app.routes.ts`, `NotFoundPage` | every page |

Six pages, and one route table (lesson 21) that imports or lazily loads each of them by file path. The app is still the biggest box in the graph, and it has two problems that the libraries of lesson 36 could not touch.

The first is the tests. Nx decides per project. An edit to `deposit-form.ts` changes the project `ledger-web`, so every test of `ledger-web` is affected: the deposit form's tests, but also the login page's and the transfer form's, which have nothing to do with deposits.

The second is the download. Lesson 21 made three pages lazy, one at a time, with `loadComponent`. The accounts list and the login page are not, so their code sits in the initial bundle, the files the browser must fetch before it can draw anything. A visitor who only ever logs in still downloads the accounts list.

Both problems have the same cause: the pages are not in rooms of their own. Figure 37.2 shows the graph before and after this lesson.

```diagram
{
  "figure": "37.2",
  "caption": "The pages leave the app for two feature libraries, and the app reaches them only through arrows of a new kind.",
  "look": "Look at the two dashed arrows in (b): the app no longer imports any page. It names the two feature libraries only inside load-it-later calls, and Nx records those arrows as dynamic.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "line": "primary", "label": "ordinary import" },
    { "line": "dashed", "label": "load-later import()" }
  ],
  "panels": [
    { "title": "(a) lesson 36: the pages are in the app", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "6 pages + routes + frame", "role": "frontend", "mono": true, "x": 150, "y": 10, "w": 200, "h": 44 },
        { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 60, "y": 110, "w": 150, "h": 40 },
        { "id": "da", "label": "web-data-access", "role": "frontend", "mono": true, "x": 290, "y": 110, "w": 150, "h": 40 }
      ],
      "edges": [
        { "from": "web", "to": "ui" },
        { "from": "web", "to": "da" },
        { "from": "ui", "to": "da" }
      ]
    } },
    { "title": "(b) lesson 37: two feature libraries, a thin shell", "spec": { "type": "boxes",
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

## What a feature library is

Lesson 36 named the kinds of library the Nx docs describe and built two of them. A ui library holds panels that draw what they are given and know nothing about the server. A data-access library holds the code that fetches and keeps state. The third kind is the one this lesson builds. The Nx docs describe it like this:

:::docs https://nx.dev/docs/kb/project-dependency-rules
"A feature library contains a set of files that configure a business use case or a page in an application." … "Feature libraries are almost always app-specific and are often lazy-loaded."
:::

In the counter's terms: a ui library is a box of reusable panels, a data-access library is the back-office runners, and a **feature library** is a whole desk, the page Alice actually stands at, built from those panels and served by those runners. The deposit form is a desk. It uses the money pipe from `web-ui` and `AccountsStore` from `web-data-access`, and it belongs to exactly one app.

Ledger gets two feature libraries:

- **`web-feature-accounts`** holds every desk that is about Alice's accounts: the list, the detail page, the deposit form, the history page and the transfer form. The transfer form joins them because sending money is one more thing you do with an account, and one room for all five is simpler than two tiny rooms.
- **`web-feature-auth`** holds the login page, the one desk anyone may visit without a card.

Moving a desk into a room is the easy half. The interesting half is the door. A ui library's door lets out panels, because other projects put those panels in their templates. What should a feature library's door let out? Nobody puts the deposit form inside another page. The only thing the rest of the app needs from the accounts room is to know **which addresses it answers**. That is the next idea.

## Lesson 21 parked `loadChildren`; here it is

Recall lesson 21's lazy detail page. Its route used `loadComponent` with an `import(...)` written as a function call, JavaScript's way of saying "load this file later, when this line runs". The build saw that call and put the detail page into a separate file, a lazy chunk, which the router downloaded the first time someone visited `/accounts/2`. Lesson 21 parked the bigger version of the same idea for today.

That bigger version is **`loadChildren`**. Where `loadComponent` fetches one page, `loadChildren` fetches a whole list of routes, and with it every page those routes name. Angular's docs put it in one sentence:

:::docs https://angular.dev/guide/routing/loading-strategies
"The loadChildren property lazily loads child routes during route matching."
:::

In the lobby-signage picture from lesson 21, the app's route table was one big directory listing every desk in the building. With `loadChildren`, the lobby directory says only "Accounts: second floor"; the accounts room keeps its own small directory of its desks, and the router fetches that directory the first time someone heads for the second floor. Point `loadChildren` at a feature library, and the whole library becomes one lazy chunk.

So the answer to the question about the door is: a feature library lets out its **routes**, a list of addresses and the pages behind them, and nothing else.

:::keyidea A feature library's door lets out routes, not pages
A ui library exports components, because other projects place them in templates. A feature library exports only its routes. The app's shell mounts those routes under an address with `loadChildren` and never names a page, so no project can import `AccountsPage` at all, and the whole library arrives in the browser as one chunk the first time one of its addresses is visited.
:::

## The room's own directory: `lib.routes.ts`

Each feature library has one route file. Here is the accounts room's, as the answer key has it:

```ts libs/web/feature-accounts/src/lib/lib.routes.ts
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

Three things in it are worth owning.

The paths are **relative**. The room does not know where it will be mounted. `''` means "the address the shell mounted me at, with nothing after it", and `':id'` means "one more segment, which is the account id". Mounted at `accounts`, those become `/accounts` and `/accounts/2`. This is the same `:id` you met in lesson 21; only the `accounts/` in front has moved out.

The pages are plain `component:` entries, not `loadComponent`. Inside the room there is no point in splitting further: the whole library is already one chunk, fetched once.

There are **two** exported lists. `accountsRoutes` answers everything under `/accounts`; `transferRoutes` answers `/transfer`. One room can serve two addresses in the lobby directory, and both lead into the same chunk.

The login room's file is one line of routes: `export const authRoutes: Route[] = [{ path: '', component: LoginPage, title: 'Log in · Ledger' }];`.

The door itself, each library's `src/index.ts`, is a single export:

```ts libs/web/feature-accounts/src/index.ts
// The public API of a feature library is its ROUTES. The shell lazy-loads them; nobody imports the pages directly.
export * from './lib/lib.routes';
```

`feature-auth`'s `index.ts` is the same line. The pages are inside the room and nothing lets them out.

:::yourturn Where does each address go?
With `accountsRoutes` mounted at `accounts` and `transferRoutes` at `transfer`, which page draws (a) `/accounts`, (b) `/accounts/2/transactions`, (c) `/transfer`, (d) `/accounts/2/edit`?
---
(a) `AccountsPage`. The mount uses up `accounts`, and `''` matches the empty rest.

(b) `TransactionsPage`. `:id/transactions` matches `2/transactions` with `id = '2'`, and lesson 21's input binding hands `'2'` to the page's `id` input, as before.

(c) `TransferForm`, through the second exported list.

(d) `NotFoundPage`. No route in the accounts room matches `2/edit`, so the router gives up on the `accounts` mount and goes on down the shell's table to the `**` wildcard (lesson 21's "the order is the rule"). We checked it with a throwaway test on the real routes: the page drawn was `ledger-not-found-page`.
:::

## The shell keeps only the lobby directory

What remains of the app is called the **shell**: the frame every page shares (the top bar with Alice's name and the logout button, the `<router-outlet />` that lesson 21 called the open space where the current desk is brought forward), the app-wide providers in `app.config.ts`, the not-found page, and one route table. Here is that table, whole:

```ts apps/ledger-web/src/app/app.routes.ts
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

Read the `loadChildren` line as one unit, the way lesson 21 read its `loadComponent` line: "the accounts room's directory, fetched when first needed".

Inside it, the `import(...)` call is the load-later call. Its argument is the library's alias from lesson 36, which leads to the library's door, its `index.ts`. The `.then(...)` that follows picks one named export, `accountsRoutes`, out of what arrived. Nothing more is needed to read it.

Two facts about this table matter beyond today.

The first is about the build and the graph. The build sees each load-later call and makes the library, with everything only it uses, into a separate chunk. Nx sees the same call while it draws the project graph and records the arrow from `ledger-web` to the library as **dynamic** rather than static: real, so `affected` follows it, but "loaded later". Those are the dashed arrows of Figure 37.2. It also explains why no page is imported at the top of this file: an ordinary import of anything from a feature library would pull the whole library into the initial bundle, the same mistake lesson 21's trap showed for one page.

The second is about the guard. Lesson 33 hung `authGuard` on every route except `/login`: the lobby signage that will not show a desk to someone without a card. Now there is one `canActivate: [authGuard]` per mount, and it covers every address in that room. A child route cannot be shown unless its parent may be shown, so `/accounts`, `/accounts/2` and `/accounts/2/transactions` are all guarded by the one line on `accounts`. The course's lesson-33 test, run against this table, still sends an anonymous visit to `/transfer` to `/login?returnUrl=%2Ftransfer`.

Figure 37.3 draws the table as a tree.

```diagram
{
  "figure": "37.3",
  "caption": "The shell's table has five entries; every page-level route lives one level down, inside the library that owns it.",
  "look": "Look at the crimson mount: one guard on accounts covers all three of its children, which is why the feature's own route file contains no guard at all.",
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

Now follow one navigation through it, step by step. Alice is logged in and opens `/accounts/2` for the first time since the page loaded.

| Step | What the router does | What travels |
|---|---|---|
| 1 | reads the shell's table top to bottom; `accounts` matches the first segment | nothing yet |
| 2 | the accounts mount has `loadChildren`, so it runs the load-later call | the browser fetches the accounts chunk |
| 3 | the chunk arrives; the router now holds `accountsRoutes` and matches `2` against `:id` | nothing |
| 4 | asks `authGuard` whether the mount may be shown; Alice has a card, so yes | nothing |
| 5 | creates `AccountDetailPage` with `id = '2'` in the outlet | the page's own request for account 2, as in lesson 21 |

```diagram
{
  "figure": "37.4",
  "caption": "The first visit to /accounts/2: matching the accounts prefix makes the router fetch the feature's routes, and only then can it match :id.",
  "look": "Look at message 2, the only download in the figure: it fetches the whole room at once, so a later click to /accounts/2/transactions downloads nothing.",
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
    { "from": "router", "to": "router", "label": "match ':id', ask authGuard", "mono": true, "step": 3 },
    { "from": "router", "to": "page", "label": "create, id = '2'", "mono": true, "step": 4 }
  ]
}
```

Look at the order of steps 2 and 4 in the table: the chunk is fetched **before** the guard is asked. The router cannot know what `2` means inside the accounts room until it has the room's directory, so it fetches the directory while matching, and asks `canActivate` only once it knows which route it would show. That is the next section.

## Which guard runs when: `canActivate` and `canMatch`

Lesson 33 parked one question for this lesson: with a whole room loaded lazily, does the guard on its mount keep a stranger from downloading the room?

With `canActivate`, it does not. We tested it on a two-route table in a throwaway router test: an `act` route with `canActivate` and a `match` route with Angular's other guard kind, `canMatch`, both guarded by a function that always says "go to `/login`" and both pointing `loadChildren` at a loader that records when it runs.

```terminal
loads:    [ "act" ]
urlAct:   "/login"
urlMatch: "/login"
```

Both visits ended at `/login`, so both guards refused. But the `act` loader ran and the `match` loader never did. A `canActivate` guard decides whether a route that has already been matched may be **shown**; the room's directory had to be fetched to do the matching. A **`canMatch`** guard is asked earlier, while the router is still deciding whether this route matches at all; Angular's guide says it "determines whether a route can be matched during path matching". When it says no, the router treats the route as if it were not there, and the loader is never called.

| Guard | Asked when | Refusal means | Lazy room fetched for a stranger? |
|---|---|---|---|
| `canActivate` | after matching, before showing | "you may not see this desk" | yes (observed) |
| `canMatch` | during matching | "this route does not exist for you" | no (observed) |

```diagram
{
  "figure": "37.5",
  "caption": "Both guards turn a stranger away, but only canMatch does it before the room's directory is fetched.",
  "look": "Look at the crimson step on the left: the room is downloaded and then the stranger is turned away. The right-hand column has no such step at all; the loader never runs.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "router step" }, { "role": "infra", "label": "download" } ],
  "left": { "title": "canActivate on the mount", "spec": { "type": "stack",
    "layers": [
      { "label": "match 'accounts'", "role": "frontend", "mono": true },
      { "label": "fetch the room", "sub": "loader runs", "role": "infra", "accent": true },
      { "label": "canActivate: no", "role": "frontend", "mono": true },
      { "label": "go to /login", "role": "frontend", "mono": true }
    ]
  } },
  "right": { "title": "canMatch on the mount", "spec": { "type": "stack",
    "layers": [
      { "label": "canMatch: no", "role": "frontend", "mono": true },
      { "label": "route treated as absent", "role": "frontend" },
      { "label": "go to /login", "role": "frontend", "mono": true }
    ]
  } },
  "verdict": "Same redirect; only the left side downloads the room."
}
```

Ledger keeps `canActivate`, deliberately. The code in the accounts chunk is not a secret: it is the same JavaScript every logged-in customer downloads, and the money is protected behind the glass, by the server's guard and the officer's ownership check (lessons 31 to 34). The signage is a courtesy. If a stranger's download ever mattered (a large admin area, say), `canMatch` on the mount is the tool, and its exact signature is lookup.

:::trap A guard on the mount is not proof that the room was never downloaded
It is tempting to read `canActivate: [authGuard]` as "strangers never get the accounts code". The router fetches a lazy room while matching, and `canActivate` is asked after matching, so the chunk arrives first and the redirect to `/login` follows. If an assistant tells you a `canActivate` guard "prevents lazy loading", it has confused it with `canMatch`. Either way, the guard that protects money is on the server.
:::

## The generator writes a first draft

You do not create a feature library by hand. Lesson 36's generator creates it. This time the task adds three options at the end of the command, and together they say one thing: give the library a route file meant for `loadChildren`, and mount it in the shell's table. Treat the whole command as lesson 36's boilerplate plus that one request; you copy it from the task, and the options' exact meanings are lookup.

Run against the lesson's start state, the generator prints the same list of files as in lesson 36 plus two lines that matter today:

```terminal
CREATE libs/web/feature-accounts/src/lib/lib.routes.ts
UPDATE apps/ledger-web/src/app/app.routes.ts
```

Read what it wrote before trusting it. The route file holds a placeholder:

```ts libs/web/feature-accounts/src/lib/lib.routes.ts (generated)
export const webFeatureAccountsRoutes: Route[] = [
  { path: '', component: WebFeatureAccounts },
];
```

and the shell's table gains, as its first entry:

```ts apps/ledger-web/src/app/app.routes.ts (generated entry)
{
  path: 'web-feature-accounts',
  loadChildren: () =>
    import('@ledger/web/feature-accounts').then(
      (m) => m.webFeatureAccountsRoutes,
    ),
},
```

The shape is exactly the one you just read. Everything Ledger-specific is wrong: the address is the library's name, the export name is generic, the page is a placeholder component (`WebFeatureAccounts`), and there is no guard. The generator also re-wraps the whole of `app.routes.ts` to its own line width, which is why the file looks different after it ran. The task therefore keeps the generated library and overwrites both route files with the versions above.

The command also keeps lesson 36's buildable option, and lesson 36 left a question for here: when should a library have a build of its own at all? Only when something uses the built package rather than the source: publishing the library to npm, or a setup in which the app is assembled from libraries that were already built (Nx calls that incremental builds; Ledger does not use it). Lesson 36's last trap showed that Ledger's app compiles every library from source and never reads `dist/libs`. So the feature libraries are not buildable for the app's sake. They are buildable for the same reason as lesson 36's libraries, the course's test setup, and the cost is one extra target per library that builds the chain of libraries below it when asked. Without such a reason, a library is generated without its own build; that is the generator's default.

:::trap The generated mount is not the finished route
After the generator, `/web-feature-accounts` shows a placeholder page, and that entry has no `canActivate`. Left in place, it adds an unguarded address to an app in which every page except `/login` needs a card. Replace the whole table; do not add your mounts next to the generated ones.
:::

:::tryit With your assistant: moving a page into a room
**Predict first.** "Move this page into the accounts feature library" is a reasonable job to hand an assistant. Before you read its change, write down the three places where a plausible answer could quietly undo this lesson.

**Where to look.** Three things in what comes back. The feature's `index.ts` still exports only its routes. Nothing in `apps/ledger-web` imports from `@ledger/web/feature-accounts` except inside a `loadChildren` call. And the mount in `app.routes.ts` still carries its guard. An answer that "fixes" a compile error by exporting the page from `index.ts` has opened the door this lesson closed.
:::

## What the move changed: the download, the graph and the tests

Here is the build of the app before and after, as printed by `npx nx build ledger-web`. File names carry a hash that changes with every build.

```terminal
$ npx nx build ledger-web            (lesson 36)
Initial total     404.51 kB | 108.46 kB transfer
Lazy chunk files  transfer-form 6.44 kB · account-detail-page 5.15 kB · transactions-page 3.69 kB

$ npx nx build ledger-web            (lesson 37)
main-RJLQLFHJ.js    | main          | 302.59 kB |  83.73 kB
styles-OKSQ5VK5.css | styles        | 511 bytes | 511 bytes
                    | Initial total | 303.10 kB |  84.24 kB
chunk-DQbay5eu.js   | -             |  84.08 kB |  19.82 kB
chunk-D33HdFHe.js   | index         |  24.17 kB |   6.24 kB
chunk-0Bi9wMqY.js   | index         |   4.48 kB |   1.81 kB
```

The two chunks named `index` are the two libraries, named after their `index.ts` door: 24.17 kB for the accounts room and 4.48 kB for the login room. The unnamed 84.08 kB chunk is code both rooms use and the shell does not, so the build split it out once instead of copying it into each. The initial download shrank by 101.41 kB, and no code was deleted.

```diagram
{
  "figure": "37.6",
  "caption": "Moving AccountsPage, LoginPage and the forms out of the app takes 101 kB out of the download the browser needs before the first page.",
  "look": "Look at the crimson box on the right: the shared 84 kB chunk did not exist at lesson 36, when that code sat inside the initial bundle on the left.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "initial (downloaded first)" }, { "role": "neutral", "label": "lazy (on first visit)" } ],
  "left": { "title": "lesson 36", "spec": { "type": "stack",
    "layers": [
      { "label": "initial: 404.51 kB", "sub": "AccountsPage, LoginPage inside", "role": "frontend" },
      { "label": "transfer-form", "sub": "6.44 kB", "role": "neutral", "mono": true },
      { "label": "account-detail-page", "sub": "5.15 kB", "role": "neutral", "mono": true },
      { "label": "transactions-page", "sub": "3.69 kB", "role": "neutral", "mono": true }
    ]
  } },
  "right": { "title": "lesson 37", "spec": { "type": "stack",
    "layers": [
      { "label": "initial: 303.10 kB", "sub": "shell only", "role": "frontend" },
      { "label": "shared chunk", "sub": "84.08 kB", "role": "neutral", "accent": true },
      { "label": "index (feature-accounts)", "sub": "24.17 kB", "role": "neutral", "mono": true },
      { "label": "index (feature-auth)", "sub": "4.48 kB", "role": "neutral", "mono": true }
    ]
  } },
  "verdict": "Same code; the lazy files arrive when an address needs them."
}
```

There is an honest cost. Angular's guide says: "In general, eager loading is recommended for primary landing page(s) while other pages would be lazy-loaded." Ledger's landing page for a logged-in user is `/accounts`, and it is now lazy: before Alice sees her cards, the browser fetches the shell, then the shared chunk and the accounts chunk. That is one extra round trip on the first visit, traded for a smaller first download and a page that owns its addresses. For a bank behind a login page, where the first page anyone sees is `/login` (the 4.48 kB room), the trade is reasonable. For a public landing page it might not be.

The project graph changed the same way. `npx nx graph --file=graph.json` at the solution records these arrows out of the app:

```terminal
ledger-web -> api-client (static), web-data-access (static), web-feature-auth (dynamic), web-feature-accounts (dynamic)
web-feature-accounts -> web-ui, web-data-access, api-client (static)
web-feature-auth -> api-client, web-data-access (static)
```

The shell still imports `web-data-access` the ordinary way, for the guard, the clip that attaches Alice's card (lesson 33) and the `AuthStore` that puts her name in the top bar. And the app's folder went from 766 lines of non-test TypeScript at lesson 34 to 81.

:::worked Which tests does one edit set off now?
Lessons 35 and 36 ran the same experiment: add a `title` to the Low-balance badge in `libs/web/ui/src/lib/account-card.html`. Which projects' tests are affected now, and how many of the 63 tests do they hold?

**Solution.** Nx walks the arrows backwards from the changed project (lesson 35): who imports `web-ui`, and who imports those? `npx nx show projects --affected -t test --files=libs/web/ui/src/lib/account-card.html` printed `["web-feature-accounts","ledger-web","web-ui"]`.

| Project | Tests | Affected? | Why |
|---|---|---|---|
| `web-ui` | 11 | yes | owns the file |
| `web-feature-accounts` | 23 | yes | imports `@ledger/web/ui` |
| `ledger-web` | 8 | yes | depends on the feature (dynamic arrows count) |
| `web-data-access` | 17 | no | has no arrow to `web-ui` |
| `web-feature-auth` | 4 | no | the login page never shows a card |

42 tests, against 63 at lesson 35 and 46 at lesson 36. In a workspace this small the saving is a few seconds. The shape is what scales: an edit to the login page now sets off only `web-feature-auth` and `ledger-web`.
:::

:::yourturn Predict the affected projects
At the solution, predict what `npx nx show projects --affected -t test --files=<file>` prints for (a) `libs/web/feature-accounts/src/lib/deposit-form.ts`, (b) `libs/web/feature-auth/src/lib/login-page.ts`, (c) `apps/ledger-web/src/app/app.routes.ts`.
---
(a) `["web-feature-accounts","ledger-web"]`: the feature owns the file, and the shell has a (dynamic) arrow to the feature.

(b) `["web-feature-auth","ledger-web"]`, for the same reason.

(c) `["ledger-web"]`: nothing imports the app.

These are the outputs we got.
:::

:::yourturn The forbidden shortcut
A teammate wants the top bar to show how many accounts Alice has, and writes in `apps/ledger-web/src/app/app.ts`: `import { AccountsPage } from '@ledger/web/feature-accounts';`. (a) Does it compile? (b) If the feature did export `AccountsPage` and it compiled, what would happen to the 24.17 kB chunk? (c) Where should the count come from?
---
(a) No. The feature's door exports only `accountsRoutes` and `transferRoutes`; `AccountsPage` is not something that module offers, and TypeScript says so.

(b) An ordinary import from the shell would pull the library into the initial bundle, and its lazy chunk would shrink to almost nothing, the same quiet failure as lesson 21's trap. Nx would also add a static arrow next to the dynamic one. This is why the course's lesson-21 test stopped importing the detail page in this lesson and recognises it by its selector instead.

(c) From `AccountsStore` in `@ledger/web/data-access`, which the shell may import. Counts are state, and state lives in data-access; pages live in features. Lesson 38 turns "the shell may not import a lazy feature the ordinary way" into a rule the tools enforce.
:::

:::tryit Watch the rooms arrive
Run the backend and the app (lesson 20's task, step 9: `npx nx serve ledger-api` and `npx nx serve ledger-web`), open the browser's developer tools on the Network tab filtered to JS, and open the app logged out.

**Predict first.** Which room's code arrives with the login page? Then log in as Alice and land on `/accounts`: what arrives now? Click to an account and back: does anything new arrive? Finally, log out and type `/accounts` into the address bar: does the accounts room's code arrive before you are sent to `/login`?

**Where to look.** The JS rows of the Network tab. The dev server names its files differently from the production build, so look for new rows rather than names. The login room's code arrives with the login page; the accounts room's code arrives the first time `/accounts` is matched; moving between accounts pages fetches nothing new, because the whole room is one chunk. For the last question, the router test above says yes: `canActivate` is asked after the room's directory has been fetched. We did not watch this one in a browser, so this is your measurement to make.
:::

## Your task

:::recipe Move the pages into two feature libraries and mount them lazily
Work in `practice/` from the course folder's IDE terminal (lesson 00). Every command runs in `practice/` itself.

1. Start the lesson: Build tab → Task → **Start lesson**. It moves the course's page tests into the two new library folders. Then commit, so that the generators' changes are easy to see afterwards:

   ```bash
   git add -A && git commit -m "before lesson 37"
   ```

2. Generate the two feature libraries (two commands; each creates a library, its alias and a placeholder mount):

   ```bash
   npx nx g @nx/angular:library libs/web/feature-accounts --name=web-feature-accounts --importPath=@ledger/web/feature-accounts --buildable --prefix=ledger --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts
   npx nx g @nx/angular:library libs/web/feature-auth --name=web-feature-auth --importPath=@ledger/web/feature-auth --buildable --prefix=ledger --routing --lazy --parent=apps/ledger-web/src/app/app.routes.ts
   ```

3. Delete the two placeholder components (removes the generated page each library starts with):

   ```bash
   rm -r libs/web/feature-accounts/src/lib/web-feature-accounts libs/web/feature-auth/src/lib/web-feature-auth
   ```

4. Move the pages into their rooms, with git so their history follows them. The files need no edits: pages that import each other were already in the same folder, and everything else they import comes through the `@ledger/web/ui` and `@ledger/web/data-access` aliases.

   ```bash
   git mv apps/ledger-web/src/app/accounts/* libs/web/feature-accounts/src/lib/
   git mv apps/ledger-web/src/app/transactions/* libs/web/feature-accounts/src/lib/
   git mv apps/ledger-web/src/app/transfers/* libs/web/feature-accounts/src/lib/
   git mv apps/ledger-web/src/app/auth/login-page.* libs/web/feature-auth/src/lib/
   rmdir apps/ledger-web/src/app/accounts apps/ledger-web/src/app/transactions apps/ledger-web/src/app/transfers apps/ledger-web/src/app/auth
   ```

   Your own `deposit-form.spec.ts` from lesson 25 moves with the deposit form, as it should.

5. Replace `libs/web/feature-accounts/src/lib/lib.routes.ts` with the listing under "The room's own directory". Replace `libs/web/feature-auth/src/lib/lib.routes.ts` with:

   ```ts libs/web/feature-auth/src/lib/lib.routes.ts
   import { Route } from '@angular/router';
   import { LoginPage } from './login-page';

   /** Mounted by the shell at /login (unguarded). */
   export const authRoutes: Route[] = [{ path: '', component: LoginPage, title: 'Log in · Ledger' }];
   ```

6. Make each library's door let out only its routes: in both libraries, replace the whole of `src/index.ts` with the two-line listing shown after the route file.

7. Replace the whole of `apps/ledger-web/src/app/app.routes.ts` with the shell's table under "The shell keeps only the lobby directory". This removes the generated `web-feature-*` entries.

8. Let the lint step fill in the new libraries' `package.json` files (it lists what each library imports, as in lesson 36):

   ```bash
   npx nx run-many -t lint -p web-feature-accounts web-feature-auth --fix
   ```

9. Run the web tests: `npx nx run-many -t test --exclude=ledger-api`. Expect 63 tests in five projects, all passing: 17 in `web-data-access`, 11 in `web-ui`, 4 in `web-feature-auth`, 23 in `web-feature-accounts`, 8 in `ledger-web`.

10. Build the app: `npx nx build ledger-web`. Expect two lazy chunks named `index` in the output. If you see chunks named `account-detail-page` or `transfer-form` instead, an old `loadComponent` entry survived in `app.routes.ts`.

11. Press **Check my work** at the top of the lesson (from a terminal in the course folder: `npm run check -- 37`). The checks read the library layout, the route files and the shell's table, look for the dynamic arrows in the project graph, run every web test, and build the app and both libraries.
:::

## Takeaways

1. A feature library is a room for whole pages of one use case; its door, `index.ts`, lets out only its routes, so nothing can import a page and the shell names rooms, never pages.
2. `loadChildren` with a load-later `import()` of the library's alias makes each room one lazy chunk and a dynamic arrow in the Nx graph; the room's own route paths are relative to where the shell mounts them, and one guard on the mount covers them all.
3. `canActivate` is asked after the room has been fetched and `canMatch` before; Ledger keeps `canActivate` because the server, not the signage, protects the money, and accepts a lazy landing page as the price of a smaller first download.

## Suggested reading

- [Nx — Project dependency rules](https://nx.dev/docs/kb/project-dependency-rules): the four kinds of library, with the feature library described as "almost always app-specific and … often lazy-loaded"; lesson 38 turns its table of who may use whom into rules.
- [Angular — Route loading strategies](https://angular.dev/guide/routing/loading-strategies): `loadComponent` and `loadChildren` side by side, the chunks they produce, and the advice about eager landing pages.
- [Angular — Route guards](https://angular.dev/guide/routing/route-guards): the four guard kinds; read the `CanActivate` and `CanMatch` sections and compare them with the table in this lesson.
- [Nx — Angular generators](https://nx.dev/docs/technologies/angular/generators): the `library` generator's options, including the three routing ones this lesson used; lookup, for the day you need a different shape.
