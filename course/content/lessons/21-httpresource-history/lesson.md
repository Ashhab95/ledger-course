---
id: "21"
slug: "21-httpresource-history"
title: "httpResource and the transaction history view"
phase: 3
minutes: 75
concepts:
  - { name: "Angular — Reactive data fetching with httpResource", url: "https://angular.dev/guide/http/http-resource" }
  - { name: "Angular — Async reactivity with resources", url: "https://angular.dev/guide/signals/resource" }
  - { name: "Angular — Dependent state with linkedSignal", url: "https://angular.dev/guide/signals/linked-signal" }
  - { name: "Angular — Side effects for non-reactive APIs (effect)", url: "https://angular.dev/guide/signals/effect" }
  - { name: "Angular — Local template variables (@let)", url: "https://angular.dev/guide/templates/variables" }
files:
  - "apps/ledger-web/src/app/transactions/transaction.ts"
  - "apps/ledger-web/src/app/transactions/transactions-page.ts"
  - "apps/ledger-web/src/app/transactions/transactions-page.html"
  - "apps/ledger-web/src/app/transactions/transactions-page.css"
  - "apps/ledger-web/src/app/app.routes.ts"
  - "apps/ledger-web/src/app/accounts/account-detail-page.html"
prereqs: ["18", "17", "16", "14"]
figures: 5
---

:::questions
1. **Four operators gone.** Lesson 18's detail page needed `toObservable`, `switchMap`, `catchError` and `takeUntilDestroyed` to follow `:id`. The history page follows `:id` *and* a page number with none of them. What does the work?
2. **Page 2 of 1.** Alice has 13 transactions, two pages of 10. You are on her page 2 when the router reuses the page for Bob, who has one. With `page = signal(0)` the request is `GET /api/accounts/2/transactions?page=1&size=10`, and the screen says "No transactions yet." and "Page 2 of 1". Why, and what one declaration fixes it?
3. **The value that throws.** For an account that does not exist the server answers `404`, and `transactions.value()` throws `Resource is currently in an error state`. How does the template never trip over it?

*Guess first. The first answer is lesson 16's dependency tracking pointed at HTTP; the second, a signal that forgets on purpose; the third, a guard with "has" in its name.*
:::

After lesson 20 Ledger writes to the bank: lesson 19's deposit form credits one account, lesson 20's transfer form moves money between two. What it cannot do is show what happened. Since lesson 14 the backend has served each account's history, newest first and in pages, at `GET /api/accounts/{id}/transactions?page=0&size=10`. This lesson adds the page that reads it: `/accounts/1/transactions` shows Alice's deposits and transfers ten at a time, with Previous, Next and Refresh, a loading line, an empty state and an error state. Reading is a different job from writing, and Angular has a different tool for it, `httpResource`. The example throughout is Alice's history: 13 transactions on our backend, two pages (Figure 21.1).

```diagram
{
  "figure": "21.1",
  "caption": "Lesson 20's app could write to accounts but not show their history; lesson 21 adds a page that reads the history endpoint lesson 14 built.",
  "look": "Look at the crimson `TransactionsPage` in (b): no service sits between it and `HttpClient`. Its request is declared inside the component, which is the subject of the first section.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot" },
    { "box": "dashed", "label": "exists, no UI yet" },
    { "box": "accent", "label": "new in this lesson" }
  ],
  "panels": [
    { "title": "(a) after lesson 20", "spec": { "type": "boxes",
      "nodes": [
        { "id": "detail", "label": "AccountDetailPage", "sub": "+ DepositForm", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 160, "h": 44 },
        { "id": "tf", "label": "TransferForm", "role": "frontend", "mono": true, "x": 0, "y": 70, "w": 160, "h": 36 },
        { "id": "hist", "label": "GET …/transactions", "sub": "since lesson 14", "role": "backend", "mono": true, "dashed": true, "x": 340, "y": 30, "w": 180, "h": 44 }
      ] } },
    { "title": "(b) after lesson 21", "spec": { "type": "boxes",
      "nodes": [
        { "id": "detail", "label": "AccountDetailPage", "sub": "History link", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 160, "h": 44 },
        { "id": "tp", "label": "TransactionsPage", "sub": "httpResource", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 80, "w": 160, "h": 44 },
        { "id": "hist", "label": "GET …/transactions", "sub": "?page=0&size=10", "role": "backend", "mono": true, "x": 340, "y": 80, "w": 180, "h": 44 }
      ],
      "edges": [
        { "from": "detail", "to": "tp", "label": "routerLink" },
        { "from": "tp", "to": "hist", "label": "request object" }
      ] } }
  ]
}
```

## You describe the request; the resource keeps it current

Lesson 18 already solved "fetch something that depends on a changing input" for the detail page. It turned the `id` input into an Observable with `toObservable`, used `switchMap` to cancel the previous request when a new id arrived, `catchError` inside it so that one `404` did not end the stream, and `takeUntilDestroyed` so that the subscription died with the page. Four operators, each guarding against a real failure. The history page has the same problem twice over, because it depends on the account *and* on the page number.

**`httpResource`** (from `@angular/common/http`) removes the plumbing by changing what you write. Instead of an action ("fetch page 1 now"), you write a function that returns *the request the current signals imply*. Angular runs that function in a reactive context, exactly like a `computed` from lesson 16: every signal it reads becomes a dependency. When a dependency changes, it re-runs the function, cancels a request still in flight, and sends the new one. The outcome is exposed as signals: `value()`, `isLoading()`, `error()`, `hasValue()`, `status()`. The function may return a URL string or a **request object** shaped like an `HttpClient` call, `{ url, params, headers, … }`, whose `params` become the query string. Because the loader is `HttpClient`, interceptors (lesson 30) still apply.

A **resource** is Angular's signal-shaped wrapper for asynchronous data; `httpResource` is the one whose loader is HTTP. It is a standing order at the bank rather than a phone call: "always have account X, page N ready for me". Change X or N and the branch drops the page it was printing and starts the new one.

:::keyidea You describe the request; the resource keeps it current
With `httpResource` you never fetch. You write a function from signals to a request, and Angular keeps the response in step with those signals: no `subscribe`, no `ngOnInit`, no `switchMap`. Every row of lesson 18's operator list becomes something the resource does for you.
:::

| Concern | Lesson 18 (Observables) | `httpResource` |
|---|---|---|
| follow a changing input | `toObservable(this.id)` | read `this.id()` in the function |
| cancel the stale request | `switchMap` | built in |
| survive a failed request | `catchError` inside `switchMap` | `error()` signal |
| stop when the page is destroyed | `takeUntilDestroyed()` | built in |
| loading flag | your own `signal(false)` | `isLoading()` |

```diagram
{
  "figure": "21.2",
  "caption": "The request is a function of two signals; change either and the resource computes a new request and cancels the old one.",
  "look": "Look at what is missing: there is no `subscribe`, no `ngOnInit` and no `switchMap` anywhere in the picture. The arrows into the request function are reads, not calls; nobody tells it to fetch.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "box": "accent", "label": "the function you write" }
  ],
  "nodes": [
    { "id": "id", "label": "id()", "sub": "input from the :id segment", "mono": true, "role": "frontend", "x": 40, "y": 0, "w": 170, "h": 44 },
    { "id": "page", "label": "page()", "sub": "Next / Previous", "mono": true, "role": "frontend", "x": 260, "y": 0, "w": 170, "h": 44 },
    { "id": "fn", "label": "() => ({ url, params })", "sub": "re-runs when id() or page() changes", "mono": true, "role": "frontend", "accent": true, "x": 40, "y": 90, "w": 390, "h": 50 },
    { "id": "http", "label": "HttpClient", "sub": "GET /api/accounts/1/transactions?page=1&size=10\ncancels the stale request first", "mono": true, "role": "frontend", "x": 40, "y": 190, "w": 390, "h": 60 },
    { "id": "res", "label": "transactions", "sub": "value() · isLoading() · error() · hasValue()", "mono": true, "role": "frontend", "x": 40, "y": 300, "w": 390, "h": 50 }
  ],
  "edges": [
    { "from": "id", "to": "fn", "label": "read" },
    { "from": "page", "to": "fn", "label": "read" },
    { "from": "fn", "to": "http", "label": "request object" },
    { "from": "http", "to": "res", "label": "response or error" }
  ]
}
```

The response mirrors lesson 14's `PageResponse`, so the frontend gets a generic type for it, appended to `transaction.ts` from lesson 19. Asked for Bob's first page, our running backend answered `{"content":[{"id":4,"accountId":2,"type":"TRANSFER_IN","amount":"40.00","balanceAfter":"90.00",…,"reference":"LDG-A69C-1"}],"page":{"number":0,"size":10,"totalElements":1,"totalPages":1}}`.

**`apps/ledger-web/src/app/transactions/transaction.ts`** (added at the end)

```ts
/** One page of results (`PageResponse<T>`): the rows plus where they sit in the whole list. */
export interface Page<T> {       // ← generic: Page<Transaction>, and later pages of other things
  content: T[];
  page: {
    number: number;              // ← zero-based, like Spring's Pageable
    size: number;
    totalElements: number;
    totalPages: number;
  };
}
```

Our first version of the component declared the page number the obvious way. This excerpt differs from the answer key in one line, the `page` declaration, which the third section replaces:

```ts
export class TransactionsPage {
  readonly id = input.required<string>();                 // ← bound from the :id segment (lesson 18)
  protected readonly page = signal(0);                    // ← first version: zero-based, like the API

  protected readonly transactions = httpResource<Page<Transaction>>(() => ({   // ← <T> types value()
    url: `/api/accounts/${this.id()}/transactions`,                             // ← reads id(): dependency 1
    params: { page: this.page(), size: PAGE_SIZE },                              // ← reads page(): dependency 2
  }));

  protected next(): void {
    this.page.update((page) => page + 1);                 // ← the whole "fetch the next page" logic
  }
}
```

There is no `inject(HttpClient)`: `httpResource` uses the app's `HttpClient`, the one `provideHttpClient()` configured in lesson 17.

:::trap The query string is not part of the url
Writing `` url: `/api/accounts/${this.id()}/transactions?page=${this.page()}&size=${PAGE_SIZE}` `` sends the same bytes, and the course spec rejects it: it reads `req.url` and `req.params` separately, as any interceptor would. When we ran it: `Tests 7 failed (7)`, starting with `Expected one matching request for criteria "Match by function: ", found none. Requests received are: GET /api/accounts/1/transactions?page=0&size=10.` `params` also URL-encodes values for you.
:::

:::docs https://angular.dev/guide/http/http-resource
"Avoid using httpResource for mutations like POST or PUT. Instead, prefer directly using the underlying HttpClient APIs."
:::

That is why lessons 19 and 20 kept `HttpClient` for deposits and transfers: a resource re-sends whenever its signals change, which is exactly wrong for moving money.

:::yourturn Seven failures, one mistake
In the query-string run above every test failed, although six of them never look at the query string's position. Look at the three distinct errors the run printed: `Expected one matching request …`, then `Expected no open requests, found 1: GET /api/accounts/1/transactions?page=0&size=10`, then `Cannot configure the test module when the test module has already been instantiated.` Explain the chain. Which error should you read first?

---

The first test's `expectOne(matcher)` found no request whose `url` and `params` matched, so it failed. Its `afterEach(() => http.verify())` then found that request still open and threw too. Because the `afterEach` threw, the TestBed of that test was not torn down, so the next test's `beforeEach` could not call `configureTestingModule` again; every following test failed in its `beforeEach` with the third error, before reaching any assertion of its own. One mistake, one real message, six collateral ones. Read the **first** failure; the others are its echo.
:::

## Waiting is the normal state

The function says *which* request. The template must say what to show while it is answered, and that is most of the page's life. We measured on this machine and scaled one signal read to one second:

| Operation | Really (measured) | If one signal read took 1 second |
|---|---|---|
| read `page()` | ≈ 1.9 ns | 1 second |
| HTTP round trip to a Node server on localhost | ≈ 0.075 ms | ≈ 11 hours |
| `GET /api/accounts/1/transactions` on Spring at localhost | ≈ 1.45 ms | ≈ 9 days |
| a page from angular.dev's CDN over the internet | ≈ 9.4 ms | ≈ 2 months |

Look at the third row: nine days of waiting for every page, on one's own machine. The template needs something to show for those nine days, and a second click in the meantime must cancel the first request rather than race it.

The resource reports where it is through `status()`. After its signals change it is `loading` and has no value. When the response arrives it is `resolved`. A call to `reload()` repeats the same request with status `reloading`, keeping the old value on screen meanwhile. A failed request leaves it in `error`, where reading `value()` **throws**. `isLoading()` is true in both `loading` and `reloading`; `hasValue()` is true exactly when reading `value()` is safe and returns data.

:::worked One page's life
The page opens on account 1, the user presses Next, then Refresh, then the router switches the page to account 9, which does not exist. What are `status()` and `hasValue()` after each event, and how many table rows are drawn?

**Solution.** A throwaway spec printed the state after each event (one row per flushed page):

| Event | `status()` | `hasValue()` | rows | request |
|---|---|---|---|---|
| created | `loading` | false | 0 | `…/1/transactions?page=0&size=10` |
| 200 | `resolved` | true | 1 | |
| Next | `loading` | false | 0 | `?page=1&size=10` |
| 200 | `resolved` | true | 1 | |
| Refresh (`reload()`) | `reloading` | true | 1 | same request again |
| 200 | `resolved` | true | 1 | |
| id `9` | `loading` | false | 0 | `…/9/transactions?page=1&size=10` |
| 404 | `error` | false | 0 | |

In the error row `transactions.value()` threw `Resource is currently in an error state (see Error.cause for details): Http failure respon…`. Look at the request in the id-9 row, `page=1`: the page number from account 1 came along. That is question 2, and the next section.
:::

```diagram
{
  "figure": "21.3",
  "caption": "Changing a signal drops the old value; `reload()` keeps it; an error leaves no value at all.",
  "look": "Look at the `hasValue()` row after \"Next\": it has a gap, so the table disappears while page 2 loads. After \"reload\" there is no gap; reloading keeps the old page on screen. After the 404 there is nothing to show, and reading `value()` would throw.",
  "type": "timeline",
  "width": 520,
  "legend": [
    { "role": "neutral", "label": "loading (no value)" },
    { "role": "frontend", "label": "has a value" },
    { "role": "failure", "label": "error" }
  ],
  "rows": [
    { "label": "loading", "mono": true, "segments": [
      { "from": 0, "to": 1, "role": "neutral" },
      { "from": 2, "to": 3, "role": "neutral", "accent": true, "label": "value gone" },
      { "from": 6, "to": 7, "role": "neutral" } ] },
    { "label": "reloading", "mono": true, "segments": [
      { "from": 4, "to": 5, "role": "frontend" } ] },
    { "label": "resolved", "mono": true, "segments": [
      { "from": 1, "to": 2, "role": "frontend" },
      { "from": 3, "to": 4, "role": "frontend" },
      { "from": 5, "to": 6, "role": "frontend" } ] },
    { "label": "error", "mono": true, "segments": [
      { "from": 7, "to": 8, "role": "failure" } ] },
    { "label": "hasValue()", "mono": true, "segments": [
      { "from": 1, "to": 2, "role": "frontend" },
      { "from": 3, "to": 6, "role": "frontend" } ] }
  ],
  "ticks": [ { "t": 0, "label": "start" }, { "t": 1, "label": "200" }, { "t": 2, "label": "Next" }, { "t": 3, "label": "200" }, { "t": 4, "label": "reload" }, { "t": 5, "label": "200" }, { "t": 6, "label": "id 9" }, { "t": 7, "label": "404" } ],
  "axis": "events →"
}
```

The template is a decision about each of those states, in an order that never reads `value()` unguarded:

**`apps/ledger-web/src/app/transactions/transactions-page.html`**

```html
<p><a [routerLink]="['/accounts', id()]">← Account #{{ id() }}</a></p>   <!-- ← link params array: segments joined with / -->
<h1>Transactions — account #{{ id() }}</h1>

@if (transactions.isLoading()) {                                          <!-- ← loading AND reloading -->
  <p class="status">Loading transactions…</p>
}

@if (transactions.error()) {
  <p class="error" role="alert">Could not load the transactions for account #{{ id() }}.</p>
} @else if (transactions.hasValue()) {                                    <!-- ← the guard: value() is safe below -->
  @let result = transactions.value();                                     <!-- ← @let: a read-only template variable -->
  <table class="transactions">
    <thead>
      <tr>
        <th>When</th>
        <th>Type</th>
        <th class="num">Amount</th>
        <th class="num">Balance after</th>
        <th>Reference</th>
      </tr>
    </thead>
    <tbody>
      @for (transaction of result.content; track transaction.id) {
        <tr>
          <td>{{ transaction.occurredAt | date: 'medium' }}</td>           <!-- ← ISO string → "Feb 1, 2026, …" -->
          <td>{{ transaction.type }}</td>
          <td class="num">{{ transaction.amount | money }}</td>
          <td class="num">{{ transaction.balanceAfter | money }}</td>
          <td><code>{{ transaction.reference }}</code></td>
        </tr>
      } @empty {
        <tr>
          <td colspan="5" class="empty">No transactions yet.</td>
        </tr>
      }
    </tbody>
  </table>

  <nav class="pager" aria-label="Pages">
    <button type="button" class="prev" (click)="previous()" [disabled]="!hasPrevious()">← Previous</button>
    <span>Page {{ result.page.number + 1 }} of {{ result.page.totalPages || 1 }}</span>
    <button type="button" class="next" (click)="next()" [disabled]="!hasNext()">Next →</button>
    <button type="button" class="refresh" (click)="transactions.reload()">Refresh</button>   <!-- ← same request again -->
  </nav>
}
```

`@let name = expr;` declares a read-only template variable for the current block, re-evaluated when `expr` changes. `[routerLink]="['/accounts', id()]"` is the array form of `routerLink`, one element per path segment.

:::trap whenStable() is not a way to wait for a request
A loading resource registers a pending task, and `fixture.whenStable()` waits for all pending tasks, so a spec that awaits it before `req.flush(…)` waits for a response only the spec can provide: our trace printed `whenStable before flush: still pending after 2000 ms`. The course spec calls `TestBed.tick()` instead, which runs change detection and effects synchronously and so fires the request, and awaits `whenStable()` only after the flush. The http-resource guide's own test does the same (`TestBed.tick(); // Triggers the effect`).
:::

:::tryit Page through Alice's history
Make sure Alice has more than ten transactions (deposit `1.00` a few times on `/accounts/1`), follow **Transaction history →**, press Next, then Refresh.

**Predict first.** Which query string does each click send? Does the table vanish during Next, during Refresh, both, or neither?

**Where to look.** The Network tab: `?page=0&size=10`, then `?page=1&size=10`, then `page=1` again for Refresh; the pager reads "Page 2 of 2". On localhost the table's disappearance during Next is a flicker at most; Figure 21.3 shows the states underneath.
:::

## The page number belongs to the account

Now question 2. The router reuses a component when only a route parameter changes (lesson 18 showed this for the detail page, `/accounts/1` → `/accounts/2`): it keeps the same `TransactionsPage` instance and sets its `id` input to the new value. Ledger has no link today that goes straight from one history to another, but the component must not depend on which links happen to exist, and the course spec simulates the reuse with `setInput('id', '2')`, which is what the router does. The spec's newest test pages Alice forward, switches to Bob, and expects Bob's request to ask for page 0. With the first version's `signal(0)` it fails:

:::worked Bob's history on page 2
Alice's history is on page 2 (`page()` is 1). The router reuses the component for account 2. What does the first version request, and what does the screen show?

**Solution.** A plain signal holds whatever was last written to it; nothing connects it to `id`.

| Event | `id()` | `page()` | request | screen |
|---|---|---|---|---|
| open account 1 | `'1'` | 0 | `…/1/transactions?page=0&size=10` | Alice, Page 1 of 2 |
| Next | `'1'` | 1 | `…/1/transactions?page=1&size=10` | Alice, Page 2 of 2 |
| router: id → `'2'` | `'2'` | **1** | `…/2/transactions?page=1&size=10` | No transactions yet. Page 2 of 1 |

The backend, asked for Bob's page 1, answered `{"content":[],"page":{"number":1,"size":10,"totalElements":1,"totalPages":1}}`: an honest empty page. A throwaway spec rendering it printed `No transactions yet. | Page 2 of 1`. Bob's one transaction exists; the page hides it. The lesson-21 spec reports:

```text
× goes back to the first page when the account id changes
Error: Expected one matching request for criteria "Match by function: ", found none. Requests received are: GET /api/accounts/2/transactions?page=1&size=10.
Tests  2 failed | 5 passed (7)
```

The second failure is `shows an error state when the API fails`, the collateral echo you met in Your turn 21.1: the leftover `page=1` request fails the `afterEach`, and the next test cannot configure its TestBed.
:::

What the page needs is a value that is **writable** (Next and Previous set it) and yet **derived** (it starts over when the account changes). Neither tool from lesson 16 is both. A `computed` follows its sources but has no `set()`. A `signal` has `set()` but follows nothing. Angular has a third primitive for exactly this, **`linkedSignal`**: a writable signal whose value is recomputed from a source whenever the source changes. Between changes of the source you can `set()` and `update()` it like any signal; when the source changes, your writes are replaced by the computation's result.

:::docs https://angular.dev/guide/signals/linked-signal
"The `linkedSignal` function lets you create a signal to hold some state that is intrinsically *linked* to some other state."
:::

The docs' example is a shipping-method picker whose selection falls back to the first option when the list of options changes. Ledger's case is simpler: the source is `this.id`, and the computation ignores its argument and returns `0`, page one. The object form, `linkedSignal({ source, computation })`, names the source explicitly; the computation also receives the new source value and a `previous` object, which a smarter rule could use (for instance, to keep the page when the new account has that many pages).

```diagram
{
  "figure": "21.4",
  "caption": "Of the three ways to hold the page number, only `linkedSignal` both follows the account id and accepts Next and Previous.",
  "look": "Look at `signal(0)`: it is the only box with no arrow from `id()`. That missing arrow is the bug. `computed` has the arrow but refuses the writes; `linkedSignal` has both.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "failure", "label": "cannot do the job" },
    { "line": "dashed", "label": "not possible" },
    { "box": "accent", "label": "the answer key" }
  ],
  "nodes": [
    { "id": "id", "label": "id()", "sub": "router input", "role": "frontend", "mono": true, "x": 185, "y": 0, "w": 150, "h": 44 },
    { "id": "comp", "label": "computed(() => 0)", "sub": "follows id · no set()", "role": "failure", "mono": true, "x": 0, "y": 100, "w": 160, "h": 44 },
    { "id": "linked", "label": "linkedSignal", "sub": "follows id · set() works", "role": "frontend", "mono": true, "accent": true, "x": 180, "y": 100, "w": 160, "h": 44 },
    { "id": "sig", "label": "signal(0)", "sub": "set() works · ignores id", "role": "failure", "mono": true, "x": 360, "y": 100, "w": 160, "h": 44 },
    { "id": "btn", "label": "Next / Previous", "sub": "page.update(…)", "role": "frontend", "mono": true, "x": 185, "y": 200, "w": 150, "h": 44 }
  ],
  "edges": [
    { "from": "id", "to": "comp", "label": "source", "style": "muted", "via": [ { "x": 80, "y": 22 } ] },
    { "from": "id", "to": "linked", "label": "source" },
    { "from": "btn", "to": "linked", "label": "update" },
    { "from": "btn", "to": "sig", "label": "update", "style": "muted", "via": [ { "x": 440, "y": 222 } ] },
    { "from": "btn", "to": "comp", "label": "no set()", "style": "dashed", "via": [ { "x": 80, "y": 222 } ] }
  ]
}
```

:::keyidea State that belongs to other state should say so
A page number is not a free variable; it is "the page *of this account*". `linkedSignal({ source: this.id, computation: () => 0 })` writes that sentence in the declaration: anyone reading the class sees both that the page can be changed and when it starts over.
:::

Here is the answer key's component, with the one changed declaration:

**`apps/ledger-web/src/app/transactions/transactions-page.ts`**

```ts
import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../shared/money-pipe';
import { Page, Transaction } from './transaction';

const PAGE_SIZE = 10;

@Component({
  selector: 'ledger-transactions-page',
  imports: [RouterLink, DatePipe, MoneyPipe],
  templateUrl: './transactions-page.html',
  styleUrl: './transactions-page.css',
})
export class TransactionsPage {
  /** Bound from the `:id` route segment. */
  readonly id = input.required<string>();

  /**
   * Zero-based, like the API. Changing it is all it takes to fetch another page.
   * A linkedSignal is a writable signal that resets itself when its source changes: the router reuses
   * this component when only `:id` changes, so a new account must start again at page 0.
   */
  protected readonly page = linkedSignal({ source: this.id, computation: () => 0 });   // ← the fix

  /**
   * httpResource re-runs this request function whenever a signal it read changes (id or page),
   * cancels the in-flight request, and exposes the outcome as signals: value(), isLoading(), error().
   * Query parameters go in `params`, never concatenated into the url.
   */
  protected readonly transactions = httpResource<Page<Transaction>>(() => ({
    url: `/api/accounts/${this.id()}/transactions`,
    params: { page: this.page(), size: PAGE_SIZE },
  }));

  protected readonly hasPrevious = computed(() => this.page() > 0);
  protected readonly hasNext = computed(() => {
    if (!this.transactions.hasValue()) return false; // value() would throw in the error state
    const { number, totalPages } = this.transactions.value().page;
    return number + 1 < totalPages;
  });

  protected previous(): void {
    this.page.update((page) => Math.max(0, page - 1));
  }

  protected next(): void {
    this.page.update((page) => page + 1);
  }
}
```

With it, the lesson-21 spec reports `Tests 7 passed (7)`, and the throwaway trace of the same three events printed `page()=1` after Next, `after id 2 page()=0`, then the request `GET /api/accounts/2/transactions?page=0&size=10` (Figure 21.5).

```diagram
{
  "figure": "21.5",
  "caption": "When the router hands the reused page a new account id, a plain signal keeps the old page number, while `linkedSignal` starts over at page 0.",
  "look": "Look at the two lower panels: same component, same id change, and only the page value differs. The crimson request is the one the spec expects.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "component state" },
    { "role": "backend", "label": "request sent" },
    { "role": "failure", "label": "wrong page" },
    { "line": "accent", "label": "correct request" }
  ],
  "panels": [
    { "title": "(a) Alice, after Next", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "id '1' · page 1", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 170, "h": 36 },
        { "id": "r", "label": "GET …/1/transactions?page=1", "role": "backend", "mono": true, "x": 260, "y": 0, "w": 260, "h": 36 }
      ],
      "edges": [ { "from": "c", "to": "r", "label": "Page 2 of 2" } ] } },
    { "title": "(b) id → '2', `page = signal(0)`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "id '2' · page 1", "role": "failure", "mono": true, "x": 0, "y": 0, "w": 170, "h": 36 },
        { "id": "r", "label": "GET …/2/transactions?page=1", "role": "failure", "mono": true, "x": 260, "y": 0, "w": 260, "h": 36 }
      ],
      "edges": [ { "from": "c", "to": "r", "label": "Page 2 of 1" } ] } },
    { "title": "(c) id → '2', `page = linkedSignal`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "id '2' · page 0", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 170, "h": 36 },
        { "id": "r", "label": "GET …/2/transactions?page=0", "role": "backend", "mono": true, "x": 260, "y": 0, "w": 260, "h": 36 }
      ],
      "edges": [ { "from": "c", "to": "r", "label": "Page 1 of 1", "style": "accent" } ] } }
  ]
}
```

:::yourturn The reset as an effect
Another fix: keep `page = signal(0)` and declare, right after `page`, `private readonly resetPage = effect(() => { this.id(); untracked(() => this.page.set(0)); });`. (a) Predict the spec result. (b) Move the same `effect(...)` call into a `constructor() { }` and predict again. (c) Why does the answer key use `linkedSignal`? Revert with `git checkout -- apps/ledger-web/src/app/transactions/transactions-page.ts`.

---

(a) It passes: when we ran it, `Tests 7 passed (7)`.

(b) It fails: `Tests 2 failed | 5 passed (7)`, with "goes back to the first page when the account id changes" reporting `Expected no open requests, found 1: GET /api/accounts/2/transactions?page=1&size=10`, and "shows an error state when the API fails" tripping over the same stray request. Field initializers run before the constructor body, so the `transactions` resource now creates its own effect before the reset effect exists. The two effects ran in creation order: when `id` becomes `'2'`, the resource's effect runs first, still sees page 1 and sends that request; only then does the reset set page 0.

(c) The effect version works only because of when it runs, as (b) showed: the relation "page starts over when id changes" lives in a separate statement whose position in the class decides the outcome, reached through `untracked` so that the effect does not also depend on `page`. The Angular docs are direct about it: "Avoid using effects for propagation of state changes", and "Always prefer computed() for derived values and linkedSignal() for values that can be both derived and manually set." The `linkedSignal` declaration has no ordering to reason about, and the relation is visible where `page` is declared.
:::

:::yourturn The shorthand
`linkedSignal` also has a shorthand that takes only a computation: `linkedSignal(() => { this.id(); return 0; })`. (a) Does it pass the spec? (b) What does the object form say that the shorthand hides?

---

(a) Yes: `Tests 7 passed (7)` when we ran it. The shorthand's computation runs in a reactive context, so reading `this.id()` makes `id` its source, as in a `computed`.

(b) The source. In the shorthand, `this.id();` is a call whose result is thrown away, kept only for its side effect of being tracked; a later reader may delete it as dead code and silently bring back the bug. `{ source: this.id, computation: () => 0 }` names the dependency as data, and the computation's parameters (`source`, `previous`) are there when the rule needs them.
:::

Finally, the page needs a route and a way in. The route goes after `accounts/:id` in `app.routes.ts` and is lazy, like lesson 18's detail page; the detail page gets a link under the deposit form.

## Your task

:::recipe
Work in `apps/ledger-web/src/app/`. Starting the lesson adds `transactions/transactions-page.lesson-21.spec.ts`.

1. **Type.** Append the `Page<T>` interface to `transactions/transaction.ts`.
2. **First version.** Create `transactions/transactions-page.ts` from the full listing but with `page = signal(0)` (import `signal` instead of `linkedSignal`), and `transactions/transactions-page.html` from its listing. Keep `class="prev"`, `class="next"`, the `.error` paragraph, the `@empty` row and both pipes.
3. **Run the spec:** `npx nx test ledger-web --include='**/*.lesson-21.spec.ts' --output-style=static`. Expect `Tests 2 failed | 5 passed (7)`; read the first failure.
4. **Fix.** Replace the declaration with `linkedSignal({ source: this.id, computation: () => 0 })` and run the spec again: `Tests 7 passed (7)`.
5. **Styles (optional).** `transactions/transactions-page.css`, e.g. `.num { text-align: right; font-variant-numeric: tabular-nums; }`.
6. **Route.** In `app.routes.ts`, after the `accounts/:id` route:
   ```ts
   {
     path: 'accounts/:id/transactions',
     loadComponent: () => import('./transactions/transactions-page').then((m) => m.TransactionsPage),
     title: 'Transactions · Ledger',
   },
   ```
7. **Link.** In `accounts/account-detail-page.html`, after `<ledger-deposit-form … />`: `<p><a [routerLink]="['/accounts', id(), 'transactions']">Transaction history →</a></p>`.
8. **Try it live** as in the Try-it box.
9. Press **Check my work**, or run `npm run check -- 21 --repo practice`.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-21.spec.ts' --skip-nx-cache --output-style=static` → `Test Files 1 passed (1) · Tests 7 passed (7)`; with `page = signal(0)` → `Tests 2 failed | 5 passed (7)`.

The checks run the lesson-21 spec, every project's tests, and a shape check: a request object with `params`, `page = linkedSignal({ source: this.id, … })`, no `subscribe(`, the three state signals in the template, `Page<T>`, and the lazy route.

:::answers
1. Dependency tracking. The request function reads `id()` and `page()`, so `httpResource` re-runs it when either changes, cancels the stale request itself, reports failure through `error()`, and dies with the component.
2. `signal(0)` remembers Alice's page 1 when the router reuses the component for Bob, so it asks for Bob's page 1, which is empty. `page = linkedSignal({ source: this.id, computation: () => 0 })` is writable for Next and Previous and starts over at 0 when `id` changes.
3. The template tests `error()` first and reads `value()` only inside `@else if (transactions.hasValue())`; `hasNext` makes the same check before destructuring.

*Declare what a value depends on, and the framework can keep it right; leave it implicit, and it stays right only until the router reuses your page.*
:::

## Takeaways

1. `httpResource(() => ({ url, params }))` turns a request into a function of signals: it refetches when they change, cancels stale requests, and exposes `value()`, `isLoading()`, `error()` and `hasValue()`. Use it for reading; keep `HttpClient` for writes.
2. Design the template around the states: show loading while `isLoading()`, check `error()` first, and read `value()` only under `hasValue()`, because it throws in the error state.
3. A value that users can change but that must start over when something else changes is a `linkedSignal`, not a `signal` plus an effect; the router reusing a component is the case where the difference shows.

## Suggested reading

- [Angular — httpResource](https://angular.dev/guide/http/http-resource): request objects, the status signals, and the testing section with `TestBed.tick()`.
- [Angular — Resources](https://angular.dev/guide/signals/resource): the full status list and why `value()` throws on `error`.
- [Angular — linkedSignal](https://angular.dev/guide/signals/linked-signal): the shipping-options example, the `source`/`computation` form and `previous`.
- [Angular — Effects](https://angular.dev/guide/signals/effect): "When not to use effects", the source of Your turn 21.2's quotes.
- [Angular — Template variables](https://angular.dev/guide/templates/variables): `@let` and its scope.
