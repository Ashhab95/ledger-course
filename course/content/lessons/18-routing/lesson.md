---
id: "18"
slug: "18-routing"
title: "Routing"
phase: 3
minutes: 75
concepts:
  - { name: "Angular — Routing overview", url: "https://angular.dev/guide/routing" }
  - { name: "Angular — Define routes", url: "https://angular.dev/guide/routing/define-routes" }
  - { name: "Angular — Show routes with outlets", url: "https://angular.dev/guide/routing/show-routes-with-outlets" }
  - { name: "Angular — Navigate to routes", url: "https://angular.dev/guide/routing/navigate-to-routes" }
  - { name: "Angular — Read route state", url: "https://angular.dev/guide/routing/read-route-state" }
  - { name: "Angular — Route loading strategies (lazy loading)", url: "https://angular.dev/guide/routing/loading-strategies" }
  - { name: "Angular — Redirecting routes (pathMatch)", url: "https://angular.dev/guide/routing/redirecting-routes" }
  - { name: "Angular API — withComponentInputBinding", url: "https://angular.dev/api/router/withComponentInputBinding" }
  - { name: "Angular API — RouterLinkActive", url: "https://angular.dev/api/router/RouterLinkActive" }
  - { name: "Angular API — RouterTestingHarness", url: "https://angular.dev/api/router/testing/RouterTestingHarness" }
  - { name: "Angular — Unsubscribing with takeUntilDestroyed", url: "https://angular.dev/ecosystem/rxjs-interop/take-until-destroyed" }
files:
  - "apps/ledger-web/src/app/app.routes.ts"
  - "apps/ledger-web/src/app/app.config.ts"
  - "apps/ledger-web/src/app/app.ts"
  - "apps/ledger-web/src/app/app.html"
  - "apps/ledger-web/src/app/app.css"
  - "apps/ledger-web/src/app/accounts/account-detail-page.ts"
  - "apps/ledger-web/src/app/accounts/account-detail-page.html"
  - "apps/ledger-web/src/app/accounts/accounts-page.ts"
  - "apps/ledger-web/src/app/accounts/accounts-page.html"
  - "apps/ledger-web/src/app/not-found-page.ts"
  - "apps/ledger-web/src/styles.css"
prereqs: ["17"]
figures: 5
---

:::questions
1. **First match wins.** Move `{ path: '**', component: NotFoundPage }` to the top of the route table. Nothing throws, yet `/` stays at `/` and `/accounts/2` shows "Page not found". Why does the order of four lines decide which page you get?
2. **Nobody bound it.** `AccountDetailPage` declares `id = input.required<string>()`, and no template anywhere writes `[id]`. On `/accounts/2` it holds `"2"`, a string. Who set it, and why not the number 2?
3. **Same page, new id.** Go from `/accounts/1` to `/accounts/2` before the first answer arrives. The router keeps the same page object, the request for account 1 is cancelled, and Bob appears. Why would a fetch in `ngOnInit` have shown the wrong account?

*The first answer is a table read top to bottom. The second is lesson 15's input, set by the router. The third is a stream that follows the input. Write a guess down first.*
:::

After lesson 17 the accounts page loads Alice and Bob from Spring Boot, but the whole app lives at one address. There is no URL for Bob's account, so you cannot link to it, bookmark it or press Back to leave it, and lesson 17's `AccountsApi.get(id)` has no page to call it. After this lesson Ledger has four routes: `/` sends you to `/accounts`, `/accounts/2` is a detail page for Bob that is downloaded the first time someone opens it, and any other address shows a "Page not found" page. Bob's selected card gains an "Open" link.

## The URL is state, and the router reads it

In a single-page app the address bar is one more piece of state. The **router** watches it, compares it with an ordered table of **routes**, and renders the component of the first route that matches. The table is a plain array:

**`apps/ledger-web/src/app/app.routes.ts`**

```ts
import { Routes } from '@angular/router';
import { AccountsPage } from './accounts/accounts-page';
import { NotFoundPage } from './not-found-page';

export const appRoutes: Routes = [
  // pathMatch: 'full' — without it the empty path is a prefix of EVERY url and would redirect everything.
  { path: '', pathMatch: 'full', redirectTo: 'accounts' },
  { path: 'accounts', component: AccountsPage, title: 'Accounts · Ledger' },
  {
    path: 'accounts/:id',
    // Lazy: this file (and whatever only it imports) becomes its own chunk, downloaded on first visit.
    loadComponent: () => import('./accounts/account-detail-page').then((m) => m.AccountDetailPage),
    title: 'Account · Ledger',
  },
  // The router takes the FIRST match, so the wildcard must stay last.
  { path: '**', component: NotFoundPage, title: 'Not found · Ledger' },
];
```

Each **route** has a `path`, the URL's segments without the leading `/`, and says what to do: `component` renders a page, `loadComponent` renders one that is downloaded on demand (the last section), `redirectTo` sends the router round again with another URL, and `title` sets the browser tab's title. A segment that starts with a colon is a **route parameter**: `accounts/:id` matches `/accounts/2` and records `id = '2'`. The **wildcard** `**` matches anything. `pathMatch` says how much must match: `'prefix'`, the default, means "the URL starts with this path"; `'full'` means "the URL is exactly this path".

:::keyidea The table is read top to bottom, and the first match wins
The router does not look for the best route, only the first one that fits. Every rule in this section follows: the wildcard goes last because it fits everything, and the empty-path redirect needs `'full'` because the empty path is a prefix of every URL.
:::

```diagram
{
  "figure": "18.1",
  "caption": "Ledger's route table is a flat list of four paths, read in this order; only the detail page lives in its own lazily loaded chunk.",
  "look": "Look at the empty-path route: its leaf renders nothing at all, it only rewrites the URL and sends the router round again.",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "route / page" }, { "box": "dashed", "label": "redirect: renders nothing" }, { "box": "accent", "label": "lazy chunk, 1.96 kB" } ],
  "root": { "label": "appRoutes", "role": "frontend", "mono": true, "children": [
    { "label": "''", "sub": "pathMatch: 'full'", "role": "frontend", "mono": true, "children": [
      { "label": "redirectTo 'accounts'", "role": "neutral", "mono": true, "dashed": true }
    ] },
    { "label": "'accounts'", "role": "frontend", "mono": true, "children": [
      { "label": "AccountsPage", "sub": "initial bundle", "role": "frontend", "mono": true }
    ] },
    { "label": "'accounts/:id'", "role": "frontend", "mono": true, "children": [
      { "label": "AccountDetailPage", "sub": "loadComponent → own chunk", "role": "frontend", "mono": true, "accent": true }
    ] },
    { "label": "'**'", "sub": "must stay last", "role": "frontend", "mono": true, "children": [
      { "label": "NotFoundPage", "sub": "initial bundle", "role": "frontend", "mono": true }
    ] }
  ] }
}
```

:::worked Three URLs against four routes
**Question.** Which route handles `/`, `/accounts/2` and `/this/does/not/exist`?

**Solution.** Try the routes in order and stop at the first fit. A route without children must consume every segment.

| URL | `''` (full) | `accounts` | `accounts/:id` | `**` | Result |
|---|---|---|---|---|---|
| `/` | fits | | | | redirect; `/accounts` then fits `accounts` |
| `/accounts/2` | not the whole URL | leaves `2` over | fits, `id = '2'` | | `AccountDetailPage` |
| `/this/does/not/exist` | no | no | no | fits | `NotFoundPage` |

The lesson's spec navigates to exactly these three URLs and checks the router's final `url` is `/accounts`, the routed component is `AccountDetailPage`, and the page text matches "not found".
:::

:::trap An empty path is not an empty match
Drop `pathMatch: 'full'` from the redirect and every navigation fails: `NG04014: Invalid configuration of route '{path: "", redirectTo: "accounts"}': please provide 'pathMatch'. The default value of 'pathMatch' is 'prefix', but often the intent is to use 'full'.` All five specs fail with it. The opposite mistake is silent: with `**` moved to the top nothing throws, `/` stays at `/`, and the spec reports `Unexpected routed component type. Expected _AccountDetailPage but got _NotFoundPage` for `/accounts/2`.
:::

:::yourturn Where does /transfer go?
Lesson 20 adds a transfer page at `/transfer`, and lesson 21 a history page at `/accounts/:id/transactions`. (a) Where in the table may each go? (b) If `accounts/:id/transactions` were missing, what would `/accounts/2/transactions` render?

---

(a) Anywhere before `**`. No earlier route can fit `/transfer`. For `/accounts/2/transactions`, `accounts/:id` does not fit either, because it would leave `transactions` over, so the order of the two `accounts/…` routes does not matter here; it only has to come before the wildcard. (b) `NotFoundPage`: every other route leaves segments over, and `**` fits everything.
:::

## One shell, one outlet, and links that do not reload

The matched page must appear somewhere. `App` stops rendering the accounts page itself and becomes a **shell**: a header that never changes and one **`<router-outlet />`**, the placeholder after which the router inserts the matched page. "Angular inserts routed content just after the outlet element as a sibling."

**`apps/ledger-web/src/app/app.html`**

```html
<header class="topbar">
  <span class="brand">Ledger</span>
  <nav>
    <a routerLink="/accounts" routerLinkActive="active">Accounts</a>
  </nav>
</header>
<main class="shell">
  <!-- The router swaps the matched page in here; App itself never changes. -->
  <router-outlet />
</main>
```

**`apps/ledger-web/src/app/app.ts`**

```ts
import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'ledger-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
```

`RouterOutlet`, `RouterLink` and `RouterLinkActive` are **directives**: classes that add behaviour to an element the way a component does, but without a template of their own. Like components they go in `imports` (lesson 15's rule). **`routerLink`** turns an `<a>` into an in-app navigation: the router changes the address bar through the browser's History API and swaps the page, and nothing is downloaded again. `[routerLink]="['/accounts', account.id]"` builds `/accounts/2` from parts. **`routerLinkActive="active"`** adds the class `active` while the link's URL is the current one; by default `/accounts` also counts as active on `/accounts/2`.

The accounts page adds `RouterLink` to its `imports` and an "Open" link to the selected-account line:

```html
<p class="selected">
  Selected: #{{ account.id }} {{ account.ownerName }} ({{ account.balance | money }})
  <a [routerLink]="['/accounts', account.id]">Open</a>
</p>
```

The wildcard's page is small enough for an inline `template`:

**`apps/ledger-web/src/app/not-found-page.ts`**

```ts
import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Rendered by the '**' wildcard route. Tiny enough for an inline template. */
@Component({
  selector: 'ledger-not-found-page',
  imports: [RouterLink],
  template: `
    <h1>Page not found</h1>
    <p>Nothing lives at this address.</p>
    <p><a routerLink="/accounts">Back to accounts</a></p>
  `,
})
export class NotFoundPage {}
```

```diagram
{
  "figure": "18.2",
  "caption": "Navigating swaps only what sits after the outlet; the shell, its header and the store's data stay exactly where they were.",
  "look": "Look at the header row in both panels: it is the same element, never re-created. Only the crimson box changed.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "frontend", "label": "Angular component" }, { "role": "neutral", "label": "router directive" } ],
  "panels": [
    { "title": "(a) at `/accounts`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "app", "label": "App shell", "sub": "header · nav", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 100, "h": 44 },
        { "id": "outlet", "label": "<router-outlet />", "role": "neutral", "mono": true, "x": 165, "y": 0, "w": 150, "h": 44 },
        { "id": "page", "label": "AccountsPage", "sub": "cards · Open link", "role": "frontend", "mono": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ],
      "edges": [ { "from": "app", "to": "outlet", "label": "holds" }, { "from": "outlet", "to": "page", "label": "sibling" } ] } },
    { "title": "(b) after clicking Open on Bob: `/accounts/2`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "app", "label": "App shell", "sub": "header · nav", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 100, "h": 44 },
        { "id": "outlet", "label": "<router-outlet />", "role": "neutral", "mono": true, "x": 165, "y": 0, "w": 150, "h": 44 },
        { "id": "page", "label": "AccountDetailPage", "sub": "id() = '2'", "role": "frontend", "mono": true, "accent": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ],
      "edges": [ { "from": "app", "to": "outlet", "label": "holds" }, { "from": "outlet", "to": "page", "label": "sibling" } ] } }
  ]
}
```

:::trap href is not routerLink
`<a href="/accounts">` also gets you to the accounts page, by reloading the whole app. The browser asks the dev server for `/accounts`, which answers with `index.html`, and Angular starts from nothing: lesson 16's store is empty again, the selection is gone, and lesson 17's request goes out again. `routerLink` navigates inside the running app. The spec's shell test looks for `nav a[href="/accounts"]` because `routerLink` writes that `href` onto the link for you, so that "open in new tab" still works.
:::

## The parameter arrives as an input

The detail page needs to know which account it shows. Lesson 15 gave components exactly one way to receive data, the input, and the router uses the same one. **`withComponentInputBinding()`**, passed to `provideRouter` in `app.config.ts`, tells the router to write route parameters, query parameters and route data into component inputs of the same name:

```ts
    // withComponentInputBinding: route params (:id), query params and data become plain component inputs.
    provideRouter(appRoutes, withComponentInputBinding()),
```

(an excerpt; the import line gains `withComponentInputBinding` from `@angular/router`). The page declares `readonly id = input.required<string>()`. It is a string because a URL is text: the router copies the segment `2` as the string `'2'` and converts nothing. The page converts with `Number(this.id())` where it needs a number.

```diagram
{
  "figure": "18.3",
  "caption": "From the address bar to the page: the router matches, loads the code if needed, renders into the outlet, and hands the parameter over as an input.",
  "look": "Look at the bottom layer: the page receives `id` as a plain input, the same mechanism as lesson 15's `[account]`. It never asks the router anything.",
  "type": "stack",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular" }, { "role": "infra", "label": "network / files" } ],
  "layers": [
    { "id": "url", "label": "URL /accounts/2", "sub": "address bar or a routerLink click", "role": "frontend", "mono": true },
    { "id": "router", "label": "Router", "sub": "appRoutes top-down, first match wins", "role": "frontend" },
    { "id": "chunk", "label": "loadComponent()", "sub": "downloads chunk-….js on first visit", "role": "infra", "mono": true },
    { "id": "outlet", "label": "<router-outlet /> in App", "sub": "inserts the page after the outlet", "role": "frontend", "mono": true },
    { "id": "page", "label": "AccountDetailPage", "sub": "id() === '2' (withComponentInputBinding)", "role": "frontend", "mono": true, "accent": true }
  ],
  "arrows": [
    { "from": "url", "to": "router", "label": "navigate", "step": 1 },
    { "from": "router", "to": "chunk", "label": "'accounts/:id' matched", "mono": true, "step": 2 },
    { "from": "chunk", "to": "outlet", "label": "the component class", "step": 3 },
    { "from": "outlet", "to": "page", "label": "creates it, sets input id", "mono": true, "step": 4 }
  ],
  "side": [ { "layer": "chunk", "text": "skipped on later visits" } ]
}
```

The template shows the id at once and the account when it is known:

**`apps/ledger-web/src/app/accounts/account-detail-page.html`**

```html
<p><a routerLink="/accounts">← All accounts</a></p>
<h1>Account #{{ id() }}</h1>

@if (account(); as account) {
  <dl class="facts">
    <dt>Owner</dt>
    <dd>{{ account.ownerName }}</dd>
    <dt>Balance</dt>
    <dd>{{ account.balance | money }}</dd>
    <dt>Opened</dt>
    <dd>{{ account.openedAt | date: 'mediumDate' }}</dd>
  </dl>
} @else if (missing()) {
  <p class="error" role="alert">No account with id {{ id() }}.</p>
} @else {
  <p class="status">Loading account…</p>
}
```

`date: 'mediumDate'` is Angular's built-in `DatePipe` with an argument after the colon; it turned the spec's `'2026-01-16T10:00:00Z'` into `Jan 16, 2026`.

:::yourturn A URL that is not a number
Visit `/accounts/abc`. (a) Which route matches? (b) What is `id()`? (c) What request does the page send, and what does the screen show?

---

(a) `accounts/:id`: a parameter matches any one segment; the router knows nothing about numbers. (b) `'abc'`. (c) `Number('abc')` is `NaN`, so the page asks `AccountsApi.get(NaN)`; in our run the request went to `/api/accounts/NaN`. Spring cannot convert `NaN` to the `Long` its `@PathVariable` expects and answers with an error status, `catchError` sets `missing`, and the page shows "No account with id abc." The frontend never checks the parameter; the backend's type conversion from lesson 04 is what rejects it.
:::

## The router reuses the page, so the fetch must follow the id

The obvious way to load the account is lesson 17's pattern: `ngOnInit`, subscribe, done. It breaks on one ordinary navigation. Going from `/accounts/1` to `/accounts/2` stays on the same route with a new parameter, and the router **reuses** the component instance: same object, new value in `id`. `ngOnInit` runs once per instance, so the page would go on showing account 1 under the heading "Account #2". The fetch has to follow the input, every time it changes:

**`apps/ledger-web/src/app/accounts/account-detail-page.ts`**

```ts
import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, switchMap, tap } from 'rxjs';
import { MoneyPipe } from '../shared/money-pipe';
import { AccountsApi } from './accounts-api';
import { AccountsStore } from './accounts-store';

@Component({
  selector: 'ledger-account-detail-page',
  imports: [RouterLink, DatePipe, MoneyPipe],
  templateUrl: './account-detail-page.html',
})
export class AccountDetailPage {
  /** Set by the router from the `:id` segment (withComponentInputBinding). URL params are always strings. */
  readonly id = input.required<string>();

  private readonly api = inject(AccountsApi);
  private readonly store = inject(AccountsStore);

  protected readonly missing = signal(false);

  /** Read from the store, not from the response: a deposit (lesson 19) updates this page with no refetch. */
  protected readonly account = computed(
    () => this.store.accounts().find((account) => account.id === Number(this.id())) ?? null,
  );

  constructor() {
    // The router REUSES this instance when only :id changes (/accounts/1 → /accounts/2), so a one-off fetch in
    // ngOnInit would go stale. toObservable() turns the input signal into a stream; switchMap cancels the previous
    // request when a new id arrives.
    toObservable(this.id)
      .pipe(
        tap(() => this.missing.set(false)),
        switchMap((id) =>
          this.api.get(Number(id)).pipe(
            catchError(() => {
              this.missing.set(true);
              return EMPTY; // handled here, inside switchMap, so one 404 does not kill the outer stream
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((account) => this.store.upsert(account));
  }
}
```

Read the pipeline from the top. **`toObservable(this.id)`** turns the input signal into an Observable that emits each new id. `.pipe(...)` chains **operators**, functions from one Observable to another, like a shell pipeline. **`tap`** runs a side effect and passes the value on: clear the "missing" flag. **`switchMap`** maps each id to an inner Observable, lesson 17's `api.get(...)`, and **unsubscribes from the previous inner one** when a new id arrives; for an HTTP request that means cancelling it. **`catchError`** turns a failed request into `EMPTY`, an Observable that completes without a value, after setting `missing`. **`takeUntilDestroyed()`** ends the whole subscription when the page is destroyed; unlike lesson 17's one-shot GET this stream never completes by itself, since there may always be another id. Called in the constructor, an injection context (lesson 16), it needs no argument.

The response is not kept in the page. `subscribe` hands it to lesson 16's `store.upsert`, and `account` is a computed over the store. The page shows whatever the store holds for this id, which is why lesson 19's deposit will update it with no refetch.

```diagram
{
  "figure": "18.4",
  "caption": "When the id changes before the first answer arrives, `switchMap` cancels the old request, so the only account that can reach the store is the one the URL now names.",
  "look": "Look at message 4: the request for account 1 is cancelled, never answered, so it can never overwrite the screen with Alice after Bob.",
  "type": "sequence",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular" }, { "role": "backend", "label": "API (through the proxy)" }, { "line": "dashed", "label": "response" } ],
  "actors": [
    { "id": "router", "label": "Router", "role": "frontend" },
    { "id": "page", "label": "AccountDetailPage", "sub": "one instance", "role": "frontend", "mono": true },
    { "id": "api", "label": "Spring Boot", "sub": "/api/accounts", "role": "backend" }
  ],
  "messages": [
    { "from": "router", "to": "page", "label": "id = '1'", "mono": true, "step": 1 },
    { "from": "page", "to": "api", "label": "GET /api/accounts/1", "mono": true, "step": 2 },
    { "from": "router", "to": "page", "label": "id = '2' (same page)", "mono": true, "step": 3 },
    { "from": "page", "to": "api", "label": "cancel 1 · GET …/2", "mono": true, "style": "accent", "step": 4 },
    { "from": "api", "to": "page", "label": "200 Bob", "mono": true, "style": "dashed", "step": 5 },
    { "from": "page", "to": "page", "label": "store.upsert(Bob)", "mono": true, "step": 6 }
  ]
}
```

:::worked Two ids, one page
**Question.** Navigate to `/accounts/1`, then to `/accounts/2` before account 1's response arrives; answer 2 with Bob; then try `/accounts/999` (the API answers 404) and go back to `/accounts/2`. What does the page show at each step, and what is in the store?

**Solution.** We drove this with `RouterTestingHarness` and `HttpTestingController` against the solution tag:

| Step | `id()` | Requests | Page shows | Store ids |
|---|---|---|---|---|
| go to `/accounts/1` | `"1"` | GET …/1 pending | Account #1, Loading account… | `[]` |
| go to `/accounts/2` | `"2"` | …/1 `cancelled: true`; …/2 pending | Account #2, Loading account… | `[]` |
| …/2 answers Bob | `"2"` | none | Owner Bob, Balance $50.00, Opened Jan 16, 2026 | `[2]` |
| go to `/accounts/999`, 404 | `"999"` | none | No account with id 999. | `[2]` |
| back to `/accounts/2` | `"2"` | GET …/2 pending | Bob at once, from the store | `[2]` |

The second navigation reported `same instance true`. Look at the last row: Bob is on screen before the new request answers, because `account` reads the store and the store already has him.
:::

:::yourturn catchError in the wrong place
Suppose `catchError(() => { this.missing.set(true); return EMPTY; })` were moved out of `switchMap`, to sit directly after it in the outer `pipe`. Replay the worked example's last two steps. What changes?

---

The 404 for 999 now reaches the outer stream. `catchError` replaces the *whole* stream with `EMPTY`, which completes, so the subscription to `toObservable(this.id)` is over. "No account with id 999." still appears. But going back to `/accounts/2` sends no request at all: nobody is listening to `id` any more. Bob only appears because the store still has him from earlier; a never-visited id would sit on "Loading account…" forever. Inside `switchMap`, the error ends only the inner request, and the outer stream keeps following the id. That is what the comment in the listing means by "so one 404 does not kill the outer stream".
:::

## Pages few people visit are downloaded on first visit

Every page in the route table so far is imported at the top of `app.routes.ts`, so its code ships in the initial bundle that every visitor downloads. The detail page is written differently: `loadComponent: () => import('./accounts/account-detail-page').then((m) => m.AccountDetailPage)`. `import('…')` used as a function is JavaScript's **dynamic import**: it returns a Promise of the module, and the bundler makes its target a separate file, a **lazy chunk**, fetched the first time the route is visited. `.then((m) => m.AccountDetailPage)` picks the class out of the module. The build lists it:

```text
Initial chunk files | Names               |  Raw size | Estimated transfer size
chunk-GZF6APS5.js   | -                   | 271.44 kB |                74.90 kB
main-5CUUP6TA.js    | main                |   6.09 kB |                 2.09 kB
                    | Initial total       | 278.04 kB |                77.50 kB
Lazy chunk files    | Names               |  Raw size | Estimated transfer size
chunk-PUCH2QHP.js   | account-detail-page |   1.96 kB |               964 bytes
```

1.96 kB is small, because Angular itself is already in the initial chunk. The saving is not the point today; the shape is. Every page lessons 20 and 21 add is lazy in the same way, and a visitor who never opens a history page never downloads it.

:::keyidea A static import pulls the page back in
A module is in the initial bundle if anything in the initial bundle imports it statically. The dynamic `import()` in `loadComponent` is the only reference to `account-detail-page` that `app.routes.ts` may have.
:::

```diagram
{
  "figure": "18.5",
  "caption": "One ordinary import of `AccountDetailPage` moves its code into the initial chunk and leaves a 72-byte lazy chunk behind, and the build reports no error.",
  "look": "Look at the right-hand lazy chunk: it still exists and still carries the page's name, which is why this mistake survives a glance at the build output.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "build", "label": "build output" }, { "role": "failure", "label": "laziness lost" } ],
  "left": { "title": "`loadComponent` only", "spec": { "type": "boxes", "nodes": [
    { "id": "init", "label": "initial chunk", "sub": "271.44 kB", "role": "build", "x": 8, "y": 0, "w": 220, "h": 44 },
    { "id": "lazy", "label": "account-detail-page", "sub": "1.96 kB, on first visit", "role": "build", "mono": true, "x": 8, "y": 96, "w": 220, "h": 44 }
  ], "edges": [ { "from": "init", "to": "lazy", "label": "`import()` later" } ] } },
  "right": { "title": "plus a static import", "spec": { "type": "boxes", "nodes": [
    { "id": "init", "label": "initial chunk", "sub": "273.09 kB (+1.65 kB)", "role": "failure", "accent": true, "x": 8, "y": 0, "w": 220, "h": 44 },
    { "id": "lazy", "label": "account-detail-page", "sub": "72 bytes, an empty shell", "role": "build", "mono": true, "x": 8, "y": 96, "w": 220, "h": 44 }
  ], "edges": [ { "from": "init", "to": "lazy", "label": "`import()` later" } ] } },
  "verdict": "Same routes, same behaviour; only the chunk sizes show the difference."
}
```

:::trap A lazy chunk in the output is not proof of laziness
We added `import { AccountDetailPage } from './accounts/account-detail-page'` to `app.routes.ts` and used it once. The build still printed a lazy `account-detail-page` chunk, at 72 bytes, and the initial chunk grew from 271.44 kB to 273.09 kB. The lesson's shape check rejects that import. Older code reads the parameter with `ActivatedRoute` and `route.paramMap.subscribe(…)` instead of an input; the check rejects that too.
:::

:::tryit Watch the chunk arrive
With the backend running (lesson 17, step 10) and `npx nx serve ledger-web`, open http://localhost:4200 and the developer tools' Network tab. Select Bob and click Open, go back with the header's Accounts link, and click Open again. Then visit http://localhost:4200/accounts/999 and http://localhost:4200/nope.

**Predict first.** How many times is a chunk named after the detail page downloaded, and how many `GET /api/accounts/2` requests do you see? Which address shows "No account with id 999." and which "Page not found"?

**Where to look.** In the Network tab, filter by JS for the chunk (the dev server's file names differ from the production build's) and by Fetch/XHR for the API calls; the tab title changes with each route's `title`.
:::

## Your task

The spec drives a real router with **`RouterTestingHarness`**: `RouterTestingHarness.create()` builds a root component with an outlet, `await harness.navigateByUrl('/accounts/2', AccountDetailPage)` navigates and returns the routed component (failing if it has a different type), and `harness.routeNativeElement` is that page's DOM.

:::recipe
1. **See the failure:** `npx nx test ledger-web --include='**/*.lesson-18.spec.ts' --output-style=static` cannot resolve `./accounts/account-detail-page` and `./not-found-page`.
2. **Routes:** replace `app.routes.ts` with the listing (`Routes`, not `Route[]`).
3. **Config:** in `app.config.ts`, import `withComponentInputBinding` and pass it to `provideRouter`.
4. **Pages:** create `not-found-page.ts`, `accounts/account-detail-page.ts` and `.html` as listed.
5. **Shell:** replace `app.ts` and `app.html` with the listings. Optional `app.css`:
   ```css
   .topbar { display: flex; align-items: center; gap: 1.5rem; padding: 0.75rem 1rem; background: #15181d; color: #e8e8e8; }
   .brand { font-weight: 700; letter-spacing: 0.02em; }
   nav { display: flex; gap: 1rem; }
   nav a { color: #e8e8e8; text-decoration: none; padding: 0.25rem 0.5rem; border-radius: 4px; }
   nav a.active { background: #c8102e; }
   ```
   and in `src/styles.css`: `.facts { display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1rem; margin: 0; } .facts dt { color: #5a6472; } .facts dd { margin: 0; }`
6. **Link from the list:** import `RouterLink` in `accounts-page.ts`, add it to `imports`, and add the "Open" link to `accounts-page.html`.
7. Run the step-1 command, then `npx nx build ledger-web --output-style=static` and find the `account-detail-page` lazy chunk.
8. Do the Try-it above.
9. **Check:** **Check my work**, or `npm run check -- 18 --repo practice`.
:::

Checked: the lesson-18 spec → `Test Files 1 passed (1)` · `Tests 5 passed (5)`; `npx nx build ledger-web --output-style=static` → lazy `account-detail-page` 1.96 kB, initial total 278.04 kB. The checks also run every web project's tests and a shape check: `appRoutes: Routes`, the redirect with `pathMatch: 'full'`, the detail page through `loadComponent` with no static import, `**` last, `withComponentInputBinding()`, `id = input.required<string>()` and no `ActivatedRoute`, and `router-outlet`, `routerLink`, `routerLinkActive` in the shell.

Every later screen is a line in this table: lessons 20 and 21 add lazy routes, lesson 21's `httpResource` replaces the `toObservable` and `switchMap` pipeline with a request that is itself a signal, and lesson 30 puts a guard in front of every route except `/login`.

:::answers
1. The router tries the routes in order and takes the first that fits. A wildcard at the top fits every URL, so nothing below it is ever reached, including the redirect.
2. The router, because `withComponentInputBinding()` writes route parameters into inputs of the same name. A URL is text, so `:id` arrives as `'2'`, and the page converts it with `Number()`.
3. The router reuses the instance when only the parameter changes, so `ngOnInit` would run once and keep showing account 1. `toObservable(id)` with `switchMap` fetches on every new id and cancels the request still in flight.

*The URL is input like any other: read it as a signal, and let everything that depends on it follow.*
:::

## Takeaways

1. The route table is read top to bottom and the first match wins: the wildcard goes last, and an empty-path redirect needs `pathMatch: 'full'`.
2. With `withComponentInputBinding()`, route parameters arrive as ordinary string inputs; because the router reuses a page when only a parameter changes, data loading must follow the input (`toObservable` plus `switchMap`), not run once.
3. `loadComponent` with a dynamic `import()` keeps a page out of the initial bundle, and a single static import silently undoes it.

## Suggested reading

- [Routing overview](https://angular.dev/guide/routing) and [Define routes](https://angular.dev/guide/routing/define-routes): paths, parameters, wildcards, titles.
- [Redirecting routes](https://angular.dev/guide/routing/redirecting-routes): `redirectTo` and `pathMatch`.
- [Show routes with outlets](https://angular.dev/guide/routing/show-routes-with-outlets) and [Navigate to routes](https://angular.dev/guide/routing/navigate-to-routes): the outlet, `routerLink`.
- [Read route state](https://angular.dev/guide/routing/read-route-state) and [withComponentInputBinding](https://angular.dev/api/router/withComponentInputBinding): parameters as inputs.
- [Route loading strategies](https://angular.dev/guide/routing/loading-strategies): `loadComponent` and lazy chunks.
- [RouterLinkActive](https://angular.dev/api/router/RouterLinkActive): the active class and its matching options.
- [RouterTestingHarness](https://angular.dev/api/router/testing/RouterTestingHarness): navigating in specs.
- [takeUntilDestroyed](https://angular.dev/ecosystem/rxjs-interop/take-until-destroyed): ending a stream with the component.
