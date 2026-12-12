---
id: "18"
slug: "18-routing"
title: "Routing"
phase: 3
minutes: 65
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
figures: 2
---

## The one thing to remember

In a single-page app the URL is just more state. The **router** reads it, walks an ordered table of **routes** (`appRoutes`), takes the **first** match, and renders that route's component into a placeholder, `<router-outlet />`. Links (`routerLink`) change the URL without reloading the page, a parameter such as `:id` arrives in the page as an ordinary **input**, and a page few people visit can be **lazy-loaded**: its code is downloaded the first time someone goes there.

:::keyidea
**The route table is read top to bottom and the first match wins.** Redirects, the `**` fallback and every routing bug in this lesson follow from that one rule.
:::

## Questions this lesson answers

- What decides which page appears at `/accounts/2`, and why does the order of the routes matter?
- How does the `2` get from the address bar into `AccountDetailPage`?
- What does lazy loading buy, and how can a single import line silently undo it?
- Why does the detail page refetch when only the id changes, instead of loading once?

One click on Bob's "Open" link, stage by stage:

| Stage | Where | Section |
|---|---|---|
| `<a [routerLink]="['/accounts', 2]">` changes the URL, no reload | `AccountsPage` | Outlet and links |
| the router matches `/accounts/2` against `appRoutes` | `app.routes.ts` | The route table |
| `loadComponent` downloads the page's chunk (first visit only) | lazy chunk | Params and lazy loading |
| the outlet renders `AccountDetailPage` with `id = '2'` | `App`, detail page | Params and lazy loading |
| `toObservable(id)` → `api.get(2)` → `store.upsert` | detail page | Params and lazy loading |

## The route table

*Question: how does the router turn a URL into a component?*

:::intuition
**`appRoutes` is the directory board in Ledger's lobby.** You read it from the top and walk to the first line that fits your errand: "Accounts → counter 1", "Account details (any number) → counter 2". The last line says "anything else → information desk". Put that line first and every customer ends up at the information desk.
:::

A **route** is an object: a `path` (URL segments, without the leading `/`) and what to do. `component` renders a page, `loadComponent` renders a lazily loaded one, `redirectTo` sends the router to another URL, and `title` sets the browser tab title. A segment starting with `:` is a **route parameter**: `accounts/:id` matches `/accounts/2` with `id = '2'`. The **wildcard** `**` matches anything.

`pathMatch` says how much of the URL must match: `'prefix'` (the default) means "the URL starts with this path", `'full'` means "the whole URL is this path". The empty path `''` is a prefix of *every* URL, so the root redirect must say `'full'`.

:::worked
**Input:** three URLs against Ledger's four routes, in order.

| URL | `''` (full) | `accounts` | `accounts/:id` | `**` | Result |
|---|---|---|---|---|---|
| `/` | ✔ | | | | redirect, then `/accounts` matches `accounts` |
| `/accounts/2` | ✘ not the whole URL | ✘ leaves `2` unmatched | ✔ `id = '2'` | | `AccountDetailPage` |
| `/this/does/not/exist` | ✘ | ✘ | ✘ | ✔ | `NotFoundPage` |

`accounts` fails on `/accounts/2` because a route without children must consume every segment.
:::

**`apps/ledger-web/src/app/app.routes.ts`**

```ts
import { Routes } from '@angular/router';
import { AccountsPage } from './accounts/accounts-page';
import { NotFoundPage } from './not-found-page';           // ← no import of AccountDetailPage here, on purpose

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

`import('./…')` is JavaScript's **dynamic import**: it returns a Promise of the module, and the bundler turns its target into a separate file. `.then((m) => m.AccountDetailPage)` picks the class out of the module.

```diagram
{
  "figure": "3.9",
  "caption": "Ledger's route table is a flat list of four paths; only the detail page lives in its own lazily loaded chunk.",
  "look": "Look at the empty-path route: its leaf renders nothing at all, it only rewrites the URL and sends the router round again. Only the outlined leaf is downloaded on demand; everything else ships in the initial bundle.",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "legend": [ { "box": "dashed", "label": "redirect: renders nothing" }, { "box": "accent", "label": "lazy chunk, 1.96 kB" } ],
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

:::gotcha
**Both rules are enforced, one loudly, one quietly.** Drop `pathMatch` from the redirect and every navigation throws `NG04014: Invalid configuration of route '{path: "", redirectTo: "accounts"}': please provide 'pathMatch'. The default value of 'pathMatch' is 'prefix', but often the intent is to use 'full'.` Move `**` to the top and nothing throws: `/` stays at `/` and `/accounts/2` renders the not-found page (`Expected _AccountDetailPage but got _NotFoundPage` in the spec).
:::

## The outlet and links

*Question: where does the matched page appear, and how do you get there without reloading?*

`App` becomes a **shell**: a header that never changes and one `<router-outlet />`. `RouterOutlet` is a directive (a class that adds behaviour to an element, as a component does, but without a template of its own). The router inserts the matched page next to it.

1. `provideRouter(appRoutes, …)` in `app.config.ts` registers the router (the Nx starter already had it).
2. `routerLink="/accounts"` makes an `<a>` navigate inside the app: the router updates the address bar with the History API and swaps the page; nothing is downloaded again.
3. `[routerLink]="['/accounts', account.id]"` builds the URL from parts, `/accounts/2`.
4. `routerLinkActive="active"` adds the class `active` while the link's URL is active. By default `/accounts` also counts as active on `/accounts/2`; `[routerLinkActiveOptions]="{ exact: true }"` would switch that off.

:::docs https://angular.dev/guide/routing/show-routes-with-outlets
"Angular inserts routed content just after the outlet element as a sibling."
:::

**`apps/ledger-web/src/app/app.html`**

```html
<header class="topbar">
  <span class="brand">Ledger</span>
  <nav>
    <a routerLink="/accounts" routerLinkActive="active">Accounts</a>   <!-- ← not href -->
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
  imports: [RouterOutlet, RouterLink, RouterLinkActive],   // ← standalone pieces, not RouterModule
  selector: 'ledger-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {}
```

On the accounts page, add `RouterLink` to `imports` and an "Open" link to the selected-account line:

```html
<p class="selected">
  Selected: #{{ account.id }} {{ account.ownerName }} ({{ account.balance | money }})
  <a [routerLink]="['/accounts', account.id]">Open</a>
</p>
```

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

:::gotcha
**`<a href="/accounts">` works, slowly and destructively.** The browser asks the server for `/accounts`, the dev server answers with `index.html` (it falls back to the app for unknown paths), and Angular boots from scratch: the store is empty again and every request repeats. `routerLink` navigates inside the running app. You'll see this in older code: `imports: [RouterModule]` in an NgModule instead of importing `RouterOutlet` and `RouterLink` one by one.
:::

## Params as inputs, and lazy loading

*Question: how does `AccountDetailPage` learn its id, and when is its code downloaded?*

:::intuition
**A lazy route is a file kept in the archive room.** Counter 2 is set up only when the first customer asks for account details: a clerk fetches the binder (the chunk), and it stays at the counter after that. The lobby (the initial bundle) opens faster because it does not carry binders few customers need.
:::

1. `provideRouter(appRoutes, withComponentInputBinding())` turns on **component input binding**: route parameters, query parameters and route `data` are written into inputs with the same name.
2. `AccountDetailPage` declares `id = input.required<string>()`. URL parameters are always **strings**, so it uses `Number(this.id())`.
3. On first visit, `loadComponent` runs its `import()`; the browser downloads `chunk-….js` (1.96 kB) and the router renders the page.
4. Going from `/accounts/1` to `/accounts/2` **reuses** the same component instance (same route, new parameter) and only updates `id`. Checked with a throwaway spec: same instance, `id()` became `'2'`, a second request went out. A fetch in `ngOnInit` would have run only once.

```diagram
{
  "figure": "3.10",
  "caption": "From the address bar to the page: the router matches, lazily loads, renders into the outlet, and hands the parameter over as an input.",
  "look": "Look at the bottom layer: the page receives id as a plain input, the same mechanism as lesson 15's [account]. It never asks the router anything, so a test can set it with setInput and no router at all.",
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
    { "from": "url", "to": "router", "label": "navigate" },
    { "from": "router", "to": "chunk", "label": "'accounts/:id' matched", "mono": true },
    { "from": "chunk", "to": "outlet", "label": "the component class" },
    { "from": "outlet", "to": "page", "label": "creates it, sets input id", "mono": true }
  ],
  "side": [ { "layer": "chunk", "text": "skipped on later visits: already loaded" } ]
}
```

:::jargon The RxJS pieces in the detail page
- `toObservable(signal)` turns a signal into an Observable that emits each new value; here, every new `id`.
- `pipe(a, b, c)` chains **operators**, functions that turn one Observable into another, like a Unix pipeline.
- `tap(fn)` runs a side effect and passes values through unchanged.
- `switchMap(fn)` maps each id to an inner Observable (`api.get(id)`) and **cancels** the previous one if a new id arrives first.
- `catchError(fn)` replaces an error with another Observable; `EMPTY` emits nothing and completes.
- `takeUntilDestroyed()` ends the subscription when the component is destroyed. This stream never completes on its own (unlike lesson 17's GET), so it needs this.
:::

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
        takeUntilDestroyed(),                   // ← in the constructor = an injection context, so no argument needed
      )
      .subscribe((account) => this.store.upsert(account));
  }
}
```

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
    <dd>{{ account.openedAt | date: 'mediumDate' }}</dd>   <!-- ← DatePipe: ISO string → "Jan 5, 2026" -->
  </dl>
} @else if (missing()) {
  <p class="error" role="alert">No account with id {{ id() }}.</p>
} @else {
  <p class="status">Loading account…</p>
}
```

**`apps/ledger-web/src/app/app.config.ts`** (one line changes)

```ts
import { provideRouter, withComponentInputBinding } from '@angular/router';
// …
    // withComponentInputBinding: route params (:id), query params and data become plain component inputs.
    provideRouter(appRoutes, withComponentInputBinding()),
```

:::docs https://angular.dev/api/router/withComponentInputBinding
"when an input does not have an item in the route data with a matching key, this input is set to `undefined`."
:::

:::gotcha
**One static import undoes lazy loading, without an error.** Add `import { AccountDetailPage } from './accounts/account-detail-page'` to `app.routes.ts` and use it anywhere: the build still prints a "lazy" `account-detail-page` chunk, but it shrinks from 1.96 kB to 72 bytes and the initial chunk grows from 272.10 kB to 273.75 kB. The page moved into the initial bundle; the lazy file is an empty shell. The check rejects that import. You'll see this in older code: `ActivatedRoute` and `route.paramMap.subscribe(…)` instead of an input; the check rejects it here too.
:::

## Your task

The spec drives a real router with **`RouterTestingHarness`**: `RouterTestingHarness.create()` builds a root component with an outlet, `await harness.navigateByUrl('/accounts/2', AccountDetailPage)` navigates and returns the routed component (failing if it is a different type), and `harness.routeNativeElement` is that page's DOM.

:::recipe
1. **See the failure:** `npx nx test ledger-web --include='**/*.lesson-18.spec.ts'` cannot resolve `./accounts/account-detail-page` and `./not-found-page`.
2. **Routes:** replace `app.routes.ts` with the listing (note `Routes`, not `Route[]`).
3. **Config:** in `app.config.ts`, import `withComponentInputBinding` and pass it to `provideRouter`.
4. **Pages:** create `not-found-page.ts`, `accounts/account-detail-page.ts` and `accounts/account-detail-page.html` as listed.
5. **Shell:** replace `app.ts` and `app.html` with the listings. Optional `app.css`:
   ```css
   .topbar { display: flex; align-items: center; gap: 1.5rem; padding: 0.75rem 1rem; background: #15181d; color: #e8e8e8; }
   .brand { font-weight: 700; letter-spacing: 0.02em; }
   nav { display: flex; gap: 1rem; }
   nav a { color: #e8e8e8; text-decoration: none; padding: 0.25rem 0.5rem; border-radius: 4px; }
   nav a.active { background: #c8102e; }
   ```
   and in `src/styles.css`: `.facts { display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1rem; margin: 0; } .facts dt { color: #5a6472; } .facts dd { margin: 0; }`
6. **Link from the list:** in `accounts-page.ts` import `RouterLink` from `@angular/router` and add it to `imports`; in `accounts-page.html` add the "Open" link shown above.
7. Run the step-1 command, then `npx nx build ledger-web` and find the `Lazy chunk files` line naming `account-detail-page`.
8. **Try it** with the backend running (lesson 17, step 10): `npx nx serve ledger-web`, open http://localhost:4200 (it redirects to `/accounts`), select Bob, click Open, then visit http://localhost:4200/accounts/999 and http://localhost:4200/nope.
9. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-18.spec.ts'` → `Test Files 1 passed (1)` · `Tests 5 passed (5)`.
Checked: `npx nx build ledger-web` → `Lazy chunk files | account-detail-page | 1.96 kB`; initial total `278.71 kB`.

What the automated checks verify:

- **Lesson 18 spec passes (app.routes.lesson-18.spec.ts: redirect, :id → input, 404, wildcard, nav shell):** `/` ends at `/accounts`; `/accounts/2` renders `AccountDetailPage` with `id() === '2'`, "#2", then "Bob" after the response; a 404 shows "No account"; an unknown URL renders `NotFoundPage`; `App` has `nav a[href="/accounts"]` and a `router-outlet`.
- **Every project's tests still pass (npx nx run-many -t test).**
- **Routing shape: redirect with pathMatch full, lazy loadComponent for the detail page, wildcard last, withComponentInputBinding, routerLink/routerLinkActive nav:** `appRoutes: Routes`; the redirect with `pathMatch: 'full'`; `accounts` eager; `accounts/:id` via `loadComponent: () => import(…account-detail-page…)` and no static import; `**` last; `withComponentInputBinding()`; `id = input.required<string>()` and no `ActivatedRoute`; `NotFoundPage`; `router-outlet`, `routerLink`, `routerLinkActive` in `app.html`; `RouterOutlet` and `RouterLink` imported in `App`.

## Where this fits

Every later screen is a route in this table: `/transfer` (lesson 20) and `/accounts/:id/transactions` (lesson 21) are lazy like the detail page, and lesson 30 puts a guard in front of all of them except `/login`. Lesson 21's `httpResource` replaces the `toObservable` → `switchMap` dance with a signal-driven request.

## Answers to the opening questions

- **The router walks `appRoutes` top-down and the first match wins**; that is why the wildcard must be last and the empty-path redirect needs `pathMatch: 'full'`.
- **`withComponentInputBinding()`** copies `:id` into the page's `id` input, as a string.
- **Lazy loading keeps the page out of the initial bundle** (1.96 kB downloaded on first visit). A static import of the same class pulls it back in, and only the chunk sizes tell you.
- **The router reuses the page when only `:id` changes**, so a fetch in `ngOnInit` would go stale; `toObservable(id)` + `switchMap` refetches on every new id and cancels the old request.
