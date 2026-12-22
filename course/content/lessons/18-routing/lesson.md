---
id: "18"
slug: "18-routing"
title: "Routing"
phase: 3
minutes: 90
format: 3
concepts:
  - { name: "Angular — Routing overview", url: "https://angular.dev/guide/routing" }
  - { name: "Angular — Define routes", url: "https://angular.dev/guide/routing/define-routes" }
  - { name: "Angular — Show routes with outlets", url: "https://angular.dev/guide/routing/show-routes-with-outlets" }
  - { name: "Angular — Navigate to routes", url: "https://angular.dev/guide/routing/navigate-to-routes" }
  - { name: "Angular — Read route state", url: "https://angular.dev/guide/routing/read-route-state" }
  - { name: "Angular — Route loading strategies (lazy loading)", url: "https://angular.dev/guide/routing/loading-strategies" }
  - { name: "Angular — Redirecting routes", url: "https://angular.dev/guide/routing/redirecting-routes" }
  - { name: "Angular API — withComponentInputBinding", url: "https://angular.dev/api/router/withComponentInputBinding" }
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
figures: 7
deferred:
  - { what: "the detail page's request written as a signal (`httpResource`), replacing this lesson's pipeline", where: "lesson 21" }
  - { what: "how a component test is put together (TestBed, the harness used by this lesson's test)", where: "lesson 22" }
  - { what: "route guards: keeping a page from someone who is not logged in", where: "lesson 30" }
  - { what: "routes inside feature libraries, loaded as a group (`loadChildren`)", where: "lesson 34" }
  - { what: "who answers a reload of `/accounts/2` in production, when there is no dev server", where: "lesson 41" }
---

After lesson 17, the accounts page loads Alice and Bob from the server, but the whole app lives at one address. There is no address for Bob's account: you cannot send someone a link to it, bookmark it, or press Back to leave it, and lesson 17's method for fetching one account has no page to call it. After this lesson Ledger has four addresses. The bare address sends you on to the accounts list; `/accounts/2` is a page for Bob's account, whose code is downloaded the first time someone opens it; any other address shows "Page not found". Bob's selected card gains an "Open" link, and a header with a link back to the list stays on every page.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "angular",
  "builtThrough": "18",
  "figure": "18.1",
  "caption": "This lesson works entirely inside the Angular app: the server and everything below it stay exactly as they were.",
  "look": "Look at the crimson box and the boxes under it. Changing pages happens in the browser; the only arrows that go down the path are the data requests from lesson 17, never a request for a new page."
}
```

Figure 18.1 is the path of one click again, with the Angular app in crimson. The browser box above it is where the address bar lives, and that address bar is what this lesson is about.

## Two ways a website can change pages

Start with the old way, because it is the one the address bar was designed for. On a classic website, every page is a separate document on the server. Clicking a link makes the browser send `GET /accounts/2` to the server, the server builds a whole HTML page for Bob's account, and the browser throws away the page it was showing and draws the new one from nothing. If you have written a Flask app, this is `@app.route("/accounts/<int:id>")` returning a rendered template: the server holds a table from addresses to pages, and every click is a trip to it.

Ledger's frontend does not work like that, and you have already seen why in lesson 17. The dev server sends the browser one HTML page and the app's JavaScript, once. From then on the app draws everything itself, inside that one page, and goes back to the server only for data such as the account list. An app built this way is called a **single-page application**, or SPA: one page, fetched once, whose contents the app rewrites as the user moves around.

That raises a problem. Alice still wants addresses. She wants to bookmark Bob's account, paste a link to it, reload it, and press Back. The single page has one address, and a new address would normally mean asking the server for a new page.

The answer is the **router**, a part of Angular that keeps the address bar and the screen in step without asking the server for anything. When Alice clicks a link inside the app, the router changes the address shown in the browser (the browser lets a page do that without loading anything; it records the change in its history so Back still works) and swaps what is drawn. When the address changes the other way, because Alice pressed Back or typed an address, the router reads it and draws the matching page. Angular's docs put it in one sentence: the router "updates the page's content in place without triggering a full-page reload."

In the branch picture, the router is the lobby signage: a board that says which desk belongs to which address. The counter does not send Alice to another building when she asks for Bob's account; it reads the board and brings that desk forward, in the same lobby.

```diagram
{
  "figure": "18.2",
  "type": "compare",
  "width": 520,
  "caption": "On a classic site every new address is a new page from the server; in a single-page app the page is fetched once and the router swaps its contents in the browser.",
  "look": "Look at the right-hand arrow to the server: it carries only data. Moving from the list to Bob's account never asks the server for a page.",
  "legend": [
    { "role": "frontend", "label": "the browser" },
    { "role": "backend", "label": "a server" },
    { "box": "accent", "label": "where the page for an address is decided" }
  ],
  "left": { "title": "a classic site", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "browser", "sub": "draws what it is sent", "role": "frontend", "x": 10, "y": 10, "w": 180, "h": 44 },
    { "id": "s", "label": "server", "sub": "builds a page per address", "role": "backend", "x": 10, "y": 140, "w": 180, "h": 44, "accent": true } ],
    "edges": [ { "from": "b", "to": "s", "label": "GET /accounts/2", "mono": true, "curve": 20 },
      { "from": "s", "to": "b", "label": "whole HTML page", "curve": 20 } ] } },
  "right": { "title": "Ledger, a single-page app", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "browser + router", "sub": "swaps the page in place", "role": "frontend", "x": 10, "y": 10, "w": 180, "h": 44, "accent": true },
    { "id": "s", "label": "server", "sub": "sends data only", "role": "backend", "x": 10, "y": 140, "w": 180, "h": 44 } ],
    "edges": [ { "from": "b", "to": "s", "label": "GET /api/accounts/2", "mono": true, "curve": 20 },
      { "from": "s", "to": "b", "label": "JSON for Bob", "curve": 20 } ] } },
  "verdict": "Same address in the bar; on the right, the page never comes from the server."
}
```

You have met this idea once already, on the other side of the map. Lesson 04's controller methods each claim a path with `@GetMapping`, and Spring picks the method whose path matches the request: the window clerk's sorting rack. The router is the same idea at the counter: a table from paths to what should handle them. The difference is where it runs and what it produces. Spring's table chooses a Java method and answers with JSON; the router's table chooses a component and draws it.

:::keyidea The address is state the router keeps in step with the screen
In a single-page app the browser fetches the page once. The router reads the address to decide which component to draw, and changes the address when the user navigates inside the app, so links, bookmarks, reload and Back all work without the server ever sending another page.
:::

## The route table: addresses to pages

The router needs to be told which address shows which page. That list is called the **route table**, and in Ledger it lives in `app.routes.ts`. It has been there, empty, since the app was created, already handed to the router by one line of lesson 17's providers list. Here it is filled in:

```ts apps/ledger-web/src/app/app.routes.ts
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

Each entry is one **route**: an object with a `path`, the address without its leading slash, and what to do when the address matches. Read the four in order, as the router does.

The second route is the plainest: the address `accounts` shows the accounts page from lessons 15 to 17. Its title is what the browser tab will say.

The third route's path has a part that starts with a colon, `:id`. That part is a **route parameter**: it matches any one piece of the address and remembers it under that name. So this route matches /accounts/2 and records the id 2, and matches /accounts/57 and records 57.

It shows a new component, the account detail page. Instead of saying which component directly, it says `loadComponent`, which means "download this page's code the first time someone needs it". The last section of the lesson is about that; for now read the whole entry as "show the detail page".

The last route's path, `**`, is the **wildcard**: it matches any address at all. It shows a small "Page not found" component.

The first route shows nothing. `redirectTo` sends the router round again with a different address, so the bare address becomes /accounts, and Alice lands on her accounts.

### The order is the rule

The router does not look for the best match. It tries the routes from the top and takes the first one that fits. Angular's docs: "the order is important because Angular uses a first-match wins strategy." Two lines of the table exist because of that rule.

The wildcard goes last, because it fits everything; anything below it would never be reached.

The redirect needs `pathMatch: 'full'`, and this one deserves a sentence of explanation, because it is the line most often got wrong. By default a route's path only has to match the start of the address. The empty path is the start of every address, so an empty-path redirect without it would catch /accounts/2 too.

The setting says "only when the whole address is this path", which for the empty path means only the bare address. Its other values and finer points are lookup.

:::worked Three addresses against four routes
Which route handles `/`, `/accounts/2` and `/this/does/not/exist`?

**Solution.** Try the routes in order and stop at the first that fits. A route like these, with nothing nested under it, fits only if it uses up the whole address.

| Address | `''` (full) | `accounts` | `accounts/:id` | `**` | Result |
|---|---|---|---|---|---|
| `/` | fits | | | | redirect; `/accounts` then fits `accounts` |
| `/accounts/2` | not the whole address | leaves `2` over | fits, `id` is `2` | | the detail page |
| `/this/does/not/exist` | no | no | no | fits | the not-found page |

This lesson's test navigates to exactly these addresses and checks the results: the router ends at `/accounts`, the detail page is shown for `/accounts/2`, and the text "not found" for the third.
:::

```diagram
{
  "figure": "18.3",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "Ledger's route table is a flat list of four paths, read top to bottom; only the detail page's code lives in a separate file downloaded on first visit.",
  "look": "Look at the empty-path route: its leaf draws nothing at all. It only rewrites the address and sends the router round again.",
  "legend": [ { "role": "frontend", "label": "route and its page" }, { "box": "dashed", "label": "redirect: draws nothing" }, { "box": "accent", "label": "downloaded on first visit" } ],
  "root": { "label": "appRoutes", "role": "frontend", "mono": true, "children": [
    { "label": "''", "sub": "pathMatch 'full'", "role": "frontend", "mono": true, "children": [
      { "label": "→ 'accounts'", "role": "neutral", "mono": true, "dashed": true }
    ] },
    { "label": "'accounts'", "role": "frontend", "mono": true, "children": [
      { "label": "AccountsPage", "role": "frontend", "mono": true }
    ] },
    { "label": "'accounts/:id'", "role": "frontend", "mono": true, "children": [
      { "label": "AccountDetailPage", "sub": "own file", "role": "frontend", "mono": true, "accent": true }
    ] },
    { "label": "'**'", "sub": "must stay last", "role": "frontend", "mono": true, "children": [
      { "label": "NotFoundPage", "role": "frontend", "mono": true }
    ] }
  ] }
}
```

:::trap An empty path is not an empty match
Delete `pathMatch: 'full'` from the redirect and every navigation fails with an error that says what to do: `NG04014: Invalid configuration of route '{path: "", redirectTo: "accounts"}': please provide 'pathMatch'. The default value of 'pathMatch' is 'prefix', but often the intent is to use 'full'.` All five of this lesson's tests fail with it. The opposite mistake is silent: move the wildcard to the top and nothing complains, but `/` stays at `/` and `/accounts/2` shows "Page not found"; the test reports `Unexpected routed component type. Expected _AccountDetailPage but got _NotFoundPage`.
:::

:::yourturn Where do the next pages go?
Lesson 20 adds a transfer page at the address `/transfer`, and lesson 21 a history page at `/accounts/:id/transactions`. (a) Where in the table may each route go? (b) If the history route were missing, what would /accounts/2/transactions show?
---
(a) Anywhere above the wildcard. No earlier route fits the transfer address. For the history address, the route `accounts/:id` does not fit either, because it would leave the last piece over, so the two account routes may come in either order; the history route only has to come before the wildcard.

(b) The not-found page. Every other route leaves part of the address over, and the wildcard fits everything.
:::

## The shell and the outlet

The table says which component to show. It does not say where on the screen. Until now `App`, the root component from lesson 15, drew the accounts page directly with the page's tag in its template. From this lesson it becomes a **shell**: the frame that stays the same on every page (a header with the app's name and a link) plus one placeholder where the router puts the current page.

That placeholder is **`<router-outlet />`**. When the address changes, the router removes the page that was shown and inserts the new one; the docs say it goes "just after the outlet element as a sibling". In the branch picture, the shell is the counter's fixed frame and the outlet is the open space in it where the desk for the current address is brought forward.

```html apps/ledger-web/src/app/app.html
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

```ts apps/ledger-web/src/app/app.ts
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

The link in the header uses two attributes you have not seen. `routerLink` makes it a link that the router handles: a click changes the address and swaps the page, and nothing is downloaded. `routerLinkActive` adds a CSS class, here one called active, to the link while its address is the current one, so the header can highlight where you are.

Like a component, each of these comes from a class that must be listed in the component's imports, which is lesson 15's rule. Angular calls such tag-less helpers **directives**, and that is all you need to know about the word.

```diagram
{
  "figure": "18.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "Navigating swaps only what sits after the outlet; the shell, its header and the store's data stay where they were.",
  "look": "Look at the shell in both panels: the same box, never re-created. Only the crimson page changed.",
  "legend": [ { "role": "frontend", "label": "Angular component" }, { "role": "neutral", "label": "router placeholder" } ],
  "panels": [
    { "title": "(a) at `/accounts`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "app", "label": "App shell", "sub": "header · nav", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 110, "h": 44 },
        { "id": "outlet", "label": "<router-outlet />", "role": "neutral", "mono": true, "x": 170, "y": 0, "w": 160, "h": 44 },
        { "id": "page", "label": "AccountsPage", "sub": "cards · Open link", "role": "frontend", "mono": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ],
      "edges": [ { "from": "app", "to": "outlet", "label": "holds" }, { "from": "outlet", "to": "page", "label": "then" } ] } },
    { "title": "(b) after clicking Open on Bob: `/accounts/2`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "app", "label": "App shell", "sub": "header · nav", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 110, "h": 44 },
        { "id": "outlet", "label": "<router-outlet />", "role": "neutral", "mono": true, "x": 170, "y": 0, "w": 160, "h": 44 },
        { "id": "page", "label": "AccountDetailPage", "sub": "id() is '2'", "role": "frontend", "mono": true, "accent": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ],
      "edges": [ { "from": "app", "to": "outlet", "label": "holds" }, { "from": "outlet", "to": "page", "label": "then" } ] } }
  ]
}
```

The accounts page gets an "Open" link on the selected account. The address is built from parts, the fixed `/accounts` and the account's id, so the link uses the bracketed form of lesson 15's property binding:

```html apps/ledger-web/src/app/accounts/accounts-page.html (the selected-account block)
@if (selected(); as account) {
  <p class="selected">
    Selected: #{{ account.id }} {{ account.ownerName }} ({{ account.balance | money }})
    <a [routerLink]="['/accounts', account.id]">Open</a>
  </p>
} @else {
  <p class="hint">Click an account to select it.</p>
}
```

For Bob, the bracketed list becomes /accounts/2. The page's component adds `RouterLink` to its imports for this, and the wildcard's page is small enough to keep its template inside the class:

```ts apps/ledger-web/src/app/not-found-page.ts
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

:::trap `href` is not `routerLink`
An ordinary link, `<a href="/accounts">`, also gets you to the accounts page, and that is what makes it dangerous. It works by leaving the app: the browser asks the dev server for a new page, gets the same single page back, and starts the whole app from nothing. Lesson 16's store is empty again, the selected card is forgotten, and lesson 17's request for the accounts goes out again. `routerLink` moves inside the running app. (The router writes an `href` onto a `routerLink` link for you, so "open in new tab" still works; this lesson's test looks for that `href` in the header.)
:::

**But why does reloading `/accounts/2` work at all?** A reload is a real request to the server for that address. The dev server answers every address it does not know with the same single page, the router starts, reads `/accounts/2` from the address bar, and draws Bob's page. In production there is no dev server; who answers that reload then is lesson 41's question.

## The id arrives as an input

The detail page has to know which account to show. Lesson 15 gave components one way to receive a value from outside: an **input**. The router uses the same one. One option, added where the app's providers set up the router, tells the router to copy route parameters into component inputs with the same name:

```ts apps/ledger-web/src/app/app.config.ts (the changed lines)
import { provideRouter, withComponentInputBinding } from '@angular/router';
…
    // withComponentInputBinding: route params (:id), query params and data become plain component inputs.
    provideRouter(appRoutes, withComponentInputBinding()),
```

The detail page then declares an input named after the parameter:

```ts
readonly id = input.required<string>();
```

Notice the type: a string, not a number. An address is text, and the router copies the piece `2` as the text `'2'` without converting it; it knows nothing about what an id is. The page converts with `Number(this.id())` where it needs a number.

```diagram
{
  "figure": "18.5",
  "type": "stack",
  "width": 520,
  "caption": "From the address bar to the page: the router matches, downloads the page's code if needed, puts the page in the outlet and hands over the parameter as an input.",
  "look": "Look at the bottom layer: the page receives `id` as a plain input, the mechanism of lesson 15's account card. It never asks the router anything.",
  "legend": [ { "role": "frontend", "label": "Angular" }, { "role": "infra", "label": "a downloaded file" } ],
  "layers": [
    { "id": "url", "label": "address /accounts/2", "sub": "typed, or a routerLink click", "role": "frontend", "mono": true },
    { "id": "router", "label": "Router", "sub": "appRoutes top to bottom, first match wins", "role": "frontend" },
    { "id": "chunk", "label": "loadComponent()", "sub": "downloads the page's file on first visit", "role": "infra", "mono": true },
    { "id": "outlet", "label": "<router-outlet /> in App", "sub": "inserts the page after the outlet", "role": "frontend", "mono": true },
    { "id": "page", "label": "AccountDetailPage", "sub": "id() is '2'", "role": "frontend", "mono": true, "accent": true }
  ],
  "arrows": [
    { "from": "url", "to": "router", "label": "navigate", "step": 1 },
    { "from": "router", "to": "chunk", "label": "'accounts/:id' matched", "mono": true, "step": 2 },
    { "from": "chunk", "to": "outlet", "label": "the component class", "step": 3 },
    { "from": "outlet", "to": "page", "label": "creates it, sets id", "step": 4 }
  ],
  "side": [ { "layer": "chunk", "text": "skipped on later visits" } ]
}
```

The detail page's template shows the id at once and the account when it is known, with a message for an account that does not exist:

```html apps/ledger-web/src/app/accounts/account-detail-page.html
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

Everything here is lesson 15 and 17 material except one pipe: `date: 'mediumDate'` is Angular's built-in date pipe with a format name after the colon; it turned Bob's opening date, 2026-01-16T10:00:00Z, into Jan 16, 2026. The formats it accepts are lookup.

:::yourturn An address that is not a number
Visit `/accounts/abc`. (a) Which route matches? (b) What is `id()`? (c) What does the page ask the server for, and what does the screen end up showing?
---
(a) `accounts/:id`. A parameter matches any one piece of the address; the router knows nothing about numbers.

(b) `'abc'`.

(c) Converting 'abc' to a number gives `NaN` (JavaScript's "not a number"), so the page asks the desk for account NaN; in our run the request went to /api/accounts/NaN. The server cannot turn NaN into the number its controller expects and answers with an error status, the page's error handling (next section) takes note, and the screen shows "No account with id abc." The frontend never checked the parameter; the server's conversion of the path into a number, from lesson 04, is what rejected it. That is the map's rule from lesson 00 in small: checks that matter live behind the glass.
:::

## Same page, new id: the request must follow

Now the data. The detail page needs Bob's account, and lesson 17 showed how to fetch once when a page opens: `ngOnInit`, subscribe, done. Here that breaks, on one ordinary click.

Picture Alice on account 1's page who follows a link to account 2's. The address changed, but the route did not: both addresses match `accounts/:id`. In that case the router does not throw the page away and build a new one. It **reuses** the page that is on screen and only gives it the new `id`. `ngOnInit` runs once per page object, so it has already run, for account 1. The heading would say "Account #2", because it reads `id()`, and the details below would still be Alice's. (We checked the reuse with a throwaway test that navigated from one account's address to the other's: the second navigation reported the same page object.)

So the request must follow the id: every time `id` changes, ask for that account. And there is a second, quieter problem. If Alice clicks from account 1 to account 2 before account 1's answer has arrived, two requests are travelling. If account 1's answer happens to arrive last, it is the one that ends up on the screen under "Account #2". The page must not only send a new request for the new id; it must drop the old one.

This is the item lesson 17 parked: a request that follows a changing value, held open for as long as the page lives. Here is the page that does it.

```ts apps/ledger-web/src/app/accounts/account-detail-page.ts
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

Start with the part above the constructor, which is all lessons 15 and 16. The page has the `id` input, the desk and the store, a signal called missing for "the server said there is no such account", and `account`, which is **computed from the store**, not from the answer. The page shows whatever the store holds for this id.

The answer from the server goes into the store with lesson 16's upsert method (replace the account with the same id, or add it), and the page redraws from there. That choice pays off twice: lesson 19's deposit updates the store, and this page with it, without a new request; and returning to an account you saw before shows it at once, from the store, while the fresh copy travels.

Now the constructor. It is a pipeline in RxJS, the library lesson 17 introduced, and you will not need to write such pipelines from memory. What you need is to read it, one whole line at a time:

| Line | What it is for |
|---|---|
| `toObservable(this.id)` | turn the `id` input into a stream: a fresh value every time the router sets a new id |
| `tap(() => this.missing.set(false))` | on each new id, clear any "no such account" message left from the last one |
| `switchMap((id) => this.api.get(...))` | for each id, send lesson 17's request for that account; **if a new id arrives first, cancel the request still travelling** |
| `catchError(...)` inside it | if that one request fails, set `missing` and give up on that request only, so the page keeps following later ids |
| `takeUntilDestroyed()` | stop following when the page is destroyed, because this stream, unlike lesson 17's single request, never finishes by itself |
| `.subscribe(account => this.store.upsert(account))` | start it all, and put each account that arrives into the store |

The line that carries the idea is `switchMap`. Its name says what it does: for each new value, switch to a new request and abandon the previous one. Lesson 17 quoted the docs' line that unsubscribing "will abort the in-progress request"; `switchMap` unsubscribes from the old request for you, so account 1's answer can never land after account 2's. The other operators are lookup, and lesson 21 replaces this whole pipeline with a request that is itself a signal, a shorter way to write the same idea.

```diagram
{
  "figure": "18.6",
  "type": "sequence",
  "width": 520,
  "caption": "When the id changes before the first answer arrives, `switchMap` cancels the old request, so the only account that can reach the store is the one the address now names.",
  "look": "Look at message 4: the request for account 1 is cancelled, never answered, so Alice can never overwrite Bob on the screen.",
  "legend": [ { "role": "frontend", "label": "Angular" }, { "role": "backend", "label": "the server (through the proxy)" }, { "line": "dashed", "label": "response" } ],
  "actors": [
    { "id": "router", "label": "Router", "role": "frontend" },
    { "id": "page", "label": "AccountDetailPage", "sub": "one object", "role": "frontend", "mono": true },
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
Navigate to `/accounts/1`, then to `/accounts/2` before account 1's answer arrives; let the server answer with Bob; then go to `/accounts/999`, for which the server answers 404; then go back to `/accounts/2`. What does the page show at each step, and which accounts are in the store?

**Solution.** We drove exactly this sequence in a throwaway test against the answer key, with the router and the test's stand-in server from lesson 17:

| Step | `id()` | Requests | Page shows | Store holds |
|---|---|---|---|---|
| go to `/accounts/1` | `'1'` | `…/1` travelling | Account #1, Loading account… | nothing |
| go to `/accounts/2` | `'2'` | `…/1` cancelled; `…/2` travelling | Account #2, Loading account… | nothing |
| `…/2` answers Bob | `'2'` | none | Owner Bob, Balance $50.00, Opened Jan 16, 2026 | Bob |
| go to `/accounts/999`, 404 | `'999'` | none | No account with id 999. | Bob |
| back to `/accounts/2` | `'2'` | `…/2` travelling | Bob at once, from the store | Bob |

Look at the last row: Bob is on the screen before the new request answers, because `account` reads the store and the store already has him. Look also at the fourth row: the 404 did not stop the page from following the id; the next navigation sent a new request. That is the job of `catchError` sitting inside `switchMap`.
:::

:::yourturn Spot the mistake in an assistant's version
You ask an assistant for "an Angular page that loads the account for the route's id", and it gives you a component with the same `id` input and this method:

```ts
ngOnInit(): void {
  this.api.get(Number(this.id())).subscribe((account) => this.store.upsert(account));
}
```

(a) It works when you open `/accounts/2` from the list. Describe a click sequence on which it shows the wrong account. (b) Which line of this lesson's pipeline fixes it, and what does that line do that `ngOnInit` cannot? (c) It has a second, smaller gap: what does the page show for `/accounts/999`?
---
(a) Open `/accounts/1`, then follow a link from that page straight to `/accounts/2`, without passing through the list (Ledger has no such link yet; any page that links one account to another creates one, and the worked example's test navigates this way directly). The router reuses the page, `ngOnInit` does not run again, no request is sent for account 2, and the page shows "Account #2" above whatever the store holds for 2, which may be nothing ("Loading account…" forever) or a stale copy.

(b) `toObservable(this.id)` followed by `switchMap`: the first turns every new id into a value in a stream, so the page reacts to each change, not only the first; the second sends a request per id and cancels the one still travelling. `ngOnInit` runs once per page object and knows nothing about later ids.

(c) "Loading account…" forever. The subscription has no error function, so a 404 is dropped without a word and `missing` is never set. Every request the page sends needs an answer for failure, which is what `catchError` provides in the lesson's version.
:::

## Pages downloaded on first visit

One line of the route table is still unexplained: the detail page's `loadComponent`. Every page imported at the top of `app.routes.ts` is part of the code the browser downloads before the app can show anything, the **initial bundle**. Every visitor pays for every such page, whether they open it or not.

The detail page's `loadComponent` line asks for something different. Its `import(...)`, written as a function call, is JavaScript's way of saying "load this file later, when this line runs". The build sees it and puts the detail page into a separate file, a **lazy chunk**, which the router downloads the first time someone visits an account's address.

The rest of the line picks the page's class out of that file; read the whole line as "the detail page, fetched when first needed". The Angular docs name the benefit: lazy routes help by "removing large portions of JavaScript from the initial bundle."

The build output lists the chunk separately:

```terminal
Initial chunk files | Names               |  Raw size | Estimated transfer size
chunk-V5Q2HIQC.js   | -                   | 271.44 kB |                74.90 kB
main-DZFJ7GBQ.js    | main                |   6.09 kB |                 2.09 kB
                    | Initial total       | 278.04 kB |                77.50 kB
Lazy chunk files    | Names               |  Raw size | Estimated transfer size
chunk-VTWHCSOB.js   | account-detail-page |   1.96 kB |               962 bytes
```

1.96 kB is small, because Angular itself is already in the initial files. The saving is not the point today; the shape is. Every page lessons 20 and 21 add is lazy in the same way, and a visitor who never opens a history page never downloads it.

There is one way to undo it without noticing, and it is worth knowing because the build will not complain.

```diagram
{
  "figure": "18.7",
  "type": "compare",
  "width": 520,
  "caption": "One ordinary import of `AccountDetailPage` in the route file moves its code into the initial bundle and leaves a 72-byte lazy file behind, and the build reports no error.",
  "look": "Look at the right-hand lazy file: it still exists and still carries the page's name, which is why this mistake survives a glance at the build output.",
  "legend": [ { "role": "build", "label": "build output" }, { "role": "failure", "label": "laziness lost" } ],
  "left": { "title": "`loadComponent` only", "spec": { "type": "boxes", "nodes": [
    { "id": "init", "label": "initial chunk", "sub": "271.44 kB", "role": "build", "x": 8, "y": 0, "w": 220, "h": 44 },
    { "id": "lazy", "label": "account-detail-page", "sub": "1.96 kB, on first visit", "role": "build", "mono": true, "x": 8, "y": 96, "w": 220, "h": 44 }
  ], "edges": [ { "from": "init", "to": "lazy", "label": "`import()` later" } ] } },
  "right": { "title": "plus an ordinary import", "spec": { "type": "boxes", "nodes": [
    { "id": "init", "label": "initial chunk", "sub": "273.09 kB (+1.65 kB)", "role": "failure", "accent": true, "x": 8, "y": 0, "w": 220, "h": 44 },
    { "id": "lazy", "label": "account-detail-page", "sub": "72 bytes, an empty shell", "role": "build", "mono": true, "x": 8, "y": 96, "w": 220, "h": 44 }
  ], "edges": [ { "from": "init", "to": "lazy", "label": "`import()` later" } ] } },
  "verdict": "Same routes, same behaviour; only the sizes show the difference."
}
```

:::trap A lazy chunk in the output is not proof of laziness
We added an ordinary import of the detail page at the top of the route file, the kind every other page there has, and used the class once. The build still printed a lazy file named after the page, at 72 bytes, and the initial chunk grew from 271.44 kB to 273.09 kB: the page had moved into the initial bundle. A file belongs to the initial bundle if anything in the initial bundle imports it in the ordinary way. The function-call import inside `loadComponent` must be the only mention of the detail page in the route file, and this lesson's shape check rejects the ordinary import. An assistant tidying the file's imports is exactly the kind of change that adds it.
:::

:::tryit Watch the address, the chunk and the requests
**Predict first.** With both servers running (lesson 17's task, step 9), open the app with the developer tools on the Network tab. Select Bob, click Open, go back with the header's Accounts link, and click Open again. How many times is a file named after the detail page downloaded? How many requests for account 2 go to the server? Then type the address `/accounts/999` into the address bar, and then `/nope`: which shows "No account with id 999." and which "Page not found"?

**Where to look.** In the Network tab, filter by JS for the page's file (the dev server's file names differ from the build's) and by Fetch/XHR for the requests to the server. Watch the browser tab's title change with each route's `title`, and press Back a few times: the screens come back in order without the page reloading.
:::

## Your task

:::recipe Give Ledger addresses
Work in `practice/`. Press **Start lesson** in the Build tab first: it adds this lesson's test file next to the route table. Run Nx commands from `practice/`.

1. See the test fail. This runs only this lesson's test file:

   ```bash
   npx nx test ledger-web --include='**/*.lesson-18.spec.ts' --output-style=static
   ```

   Expect a build error saying the test cannot find `./accounts/account-detail-page` and `./not-found-page`: the two pages it is about do not exist yet.

2. Fill in the route table. Replace the contents of `apps/ledger-web/src/app/app.routes.ts` with the listing in "The route table". Note the type is now `Routes` (the old file said an array of single routes; the shape check wants this name), and the detail page is mentioned only inside its loadComponent line. This tells the router which address shows which page.

3. Let the parameter become an input. Change the two lines of `apps/ledger-web/src/app/app.config.ts` shown in "The id arrives as an input": the router import and the `provideRouter` call. This makes the id in the address arrive as the page's input.

4. Create the two pages, three files, each with its listing in this lesson: the not-found page next to `app.ts`, and the detail page's TypeScript and HTML files in the accounts folder. These are what the wildcard and the account route show.

5. Turn `App` into the shell. Replace `apps/ledger-web/src/app/app.ts` and `apps/ledger-web/src/app/app.html` with the listings in "The shell and the outlet". This adds the header and puts the outlet where the accounts page used to be.

   Optionally, style the header by putting this in `apps/ledger-web/src/app/app.css` (empty until now):

   ```css apps/ledger-web/src/app/app.css
   .topbar {
     display: flex;
     align-items: center;
     gap: 1.5rem;
     padding: 0.75rem 1rem;
     background: #15181d;
     color: #e8e8e8;
   }

   .brand {
     font-weight: 700;
     letter-spacing: 0.02em;
   }

   nav {
     display: flex;
     gap: 1rem;
   }

   nav a {
     color: #e8e8e8;
     text-decoration: none;
     padding: 0.25rem 0.5rem;
     border-radius: 4px;
   }

   nav a.active {
     background: #c8102e;
   }
   ```

   and the account facts by adding this to the end of `apps/ledger-web/src/styles.css`:

   ```css apps/ledger-web/src/styles.css (added at the end)
   .facts {
     display: grid;
     grid-template-columns: max-content 1fr;
     gap: 0.25rem 1rem;
     margin: 0;
   }

   .facts dt {
     color: #5a6472;
   }

   .facts dd {
     margin: 0;
   }
   ```

6. Link from the list. In `apps/ledger-web/src/app/accounts/accounts-page.ts`, import `RouterLink` from the router package and add it at the end of the component's imports list. In the page's HTML file, replace the selected-account block with the listing in "The shell and the outlet". This gives the selected card its Open link.

7. Run the test again with the command from step 1. Expect `Test Files 1 passed (1)` and `Tests 5 passed (5)`.

8. Look at the lazy file. Build the app:

   ```bash
   npx nx build ledger-web --output-style=static
   ```

   Under `Lazy chunk files`, find a line named `account-detail-page`, about 1.96 kB.

9. See it live. Start the server and the dev server as in lesson 17 (`npx nx serve ledger-api`, then `npx nx serve ledger-web` in a second terminal), open the app, and do the Try-it above. Stop both with Ctrl+C when you are done.

10. Check your work. Press **Check my work** at the top of the lesson, or run `npm run check -- 18` in the course folder. The checks run this lesson's test, every web test of the workspace, and a shape check of the files: the redirect with its full match, the detail page loaded only through loadComponent, the wildcard last, the input binding option, the id input as a string, and the outlet and router links in the shell.
:::

## Takeaways

1. In a single-page application the browser fetches one page once; the router keeps the address and the screen in step, changing what is drawn without asking the server for a page, so links, bookmarks, reload and Back still work.
2. The route table is read from the top and the first match wins: the wildcard goes last, and an empty-path redirect needs `pathMatch: 'full'`; the matched page is drawn at the shell's `<router-outlet />`, and route parameters arrive as string inputs.
3. When only the parameter changes the router reuses the page, so a request made once in `ngOnInit` goes stale; the request must follow the input and cancel the old one (`toObservable` with `switchMap`), and pages loaded with `loadComponent` stay out of the initial bundle as long as nothing imports them the ordinary way.

## Suggested reading

- [Angular — Routing overview](https://angular.dev/guide/routing): the single-page-app idea in Angular's own words, with routes, outlets and links as the three parts.
- [Angular — Define routes](https://angular.dev/guide/routing/define-routes): paths, parameters, the wildcard and the "first-match wins" rule.
- [Angular — Redirecting routes](https://angular.dev/guide/routing/redirecting-routes): `redirectTo` and when `pathMatch` matters.
- [Angular — Show routes with outlets](https://angular.dev/guide/routing/show-routes-with-outlets) and [Navigate to routes](https://angular.dev/guide/routing/navigate-to-routes): the outlet and `routerLink`.
- [Angular — Read route state](https://angular.dev/guide/routing/read-route-state) and [withComponentInputBinding](https://angular.dev/api/router/withComponentInputBinding): parameters as inputs; also the older way, which you will meet in other people's code.
- [Angular — Route loading strategies](https://angular.dev/guide/routing/loading-strategies): `loadComponent`, eager versus lazy, and what lazy loading saves.
