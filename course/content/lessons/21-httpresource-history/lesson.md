---
id: "21"
slug: "21-httpresource-history"
title: "httpResource and the transaction history view"
phase: 3
minutes: 60
concepts:
  - { name: "Angular — Reactive data fetching with httpResource", url: "https://angular.dev/guide/http/http-resource" }
  - { name: "Angular — Async reactivity with resources", url: "https://angular.dev/guide/signals/resource" }
  - { name: "Angular — Local template variables (@let)", url: "https://angular.dev/guide/templates/variables" }
  - { name: "Angular — Deferred loading with @defer", url: "https://angular.dev/guide/templates/defer" }
files:
  - "apps/ledger-web/src/app/transactions/transaction.ts"
  - "apps/ledger-web/src/app/transactions/transactions-page.ts"
  - "apps/ledger-web/src/app/transactions/transactions-page.html"
  - "apps/ledger-web/src/app/transactions/transactions-page.css"
  - "apps/ledger-web/src/app/app.routes.ts"
  - "apps/ledger-web/src/app/accounts/account-detail-page.html"
prereqs: ["18", "17", "16", "14"]
figures: 2
---

## The one thing to remember

`httpResource` turns "fetch this URL" from an action into a **declaration**. You write a function that computes *which request the current signals imply*; Angular runs it like a `computed`, sends the request, **cancels the stale one** when a signal changes, and exposes the outcome as signals: `value()`, `isLoading()`, `error()`, `hasValue()`. Paging becomes one line, `page.update((p) => p + 1)`, and the template's job is to say what to show in each state.

:::keyidea
**With `httpResource` you never fetch; you describe the request, and Angular keeps the response in step with the signals it reads.** No `subscribe`, no `ngOnInit`, no `switchMap`.
:::

## Questions this lesson answers

- Lesson 18's detail page needed `toObservable`, `switchMap`, `catchError` and `takeUntilDestroyed` to follow `:id`. What replaces all of that?
- You click **Next**. What does the page show while page 2 is in flight, and why does `reload()` look different?
- `value()` throws in one state. Which one, and how does the template avoid it?

## A request as a function of signals

*Question: how does changing `page` cause a new HTTP request?*

:::intuition
**`httpResource` is a standing order at the bank, not a phone call.** You don't ring the branch for every statement page; you leave an instruction: "always have account X, page N ready for me". Change X or N on the order and the branch drops the page it was printing and starts the new one, while a status board says *printing*, *ready* or *failed*. A spreadsheet cell whose formula is a web query works the same way.
:::

:::jargon Resource, httpResource, request object
A **resource** is Angular's signal-shaped wrapper for asynchronous data: it has a value plus a status (`idle`, `loading`, `reloading`, `resolved`, `error`, `local`). **`httpResource`** (from `@angular/common/http`) is a resource whose loader is `HttpClient`, so interceptors still apply. Its argument is a function returning either a URL string or a **request object** (`{ url, method, params, headers, … }`) shaped like an `HttpClient` call; `params` become the query string.
:::

What happens, step by step:

1. The router creates `TransactionsPage` for `/accounts/1/transactions` and sets the `id` input to `'1'` (lesson 18's `withComponentInputBinding`).
2. `httpResource` runs your function in a reactive context. It reads `this.id()` and `this.page()`, so those two signals become its dependencies, exactly as in a `computed`.
3. The returned object becomes `GET /api/accounts/1/transactions?page=0&size=10`.
4. You click **Next**: `page.update((p) => p + 1)`. The function re-runs, produces a new request object, and the resource cancels any request still in flight before sending `?page=1&size=10`.
5. The router reuses the component when only `:id` changes (lesson 18), so a new `id` re-runs the function too.

| Concern | Lesson 18 (Observables) | `httpResource` |
|---|---|---|
| follow a changing input | `toObservable(this.id)` | read `this.id()` in the function |
| cancel the stale request | `switchMap` | built in |
| survive a failed request | `catchError` inside `switchMap` | `error()` signal |
| stop when the page is destroyed | `takeUntilDestroyed()` | built in |
| loading flag | your own `signal(false)` | `isLoading()` |

```diagram
{
  "figure": "3.15",
  "caption": "The request is a function of two signals; change either and the resource computes a new request and cancels the old one.",
  "look": "Look at what is missing: there is no subscribe, no ngOnInit and no switchMap anywhere in the picture. The arrows into the request function are reads, not calls; nobody tells it to fetch.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "box": "accent", "label": "the function you write" }
  ],
  "nodes": [
    { "id": "id", "label": "id()", "sub": "input from the :id segment", "mono": true, "role": "frontend", "x": 40, "y": 0, "w": 170, "h": 44 },
    { "id": "page", "label": "page()", "sub": "signal(0) · Next / Previous", "mono": true, "role": "frontend", "x": 260, "y": 0, "w": 170, "h": 44 },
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

The response type mirrors the backend's `PageResponse` from lesson 14. Add it under the existing `Transaction` interface:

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

**`apps/ledger-web/src/app/transactions/transactions-page.ts`**

```ts
import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, input, signal } from '@angular/core';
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

  /** Zero-based, like the API. Changing it is all it takes to fetch another page. */
  protected readonly page = signal(0);

  /**
   * httpResource re-runs this request function whenever a signal it read changes (id or page),
   * cancels the in-flight request, and exposes the outcome as signals: value(), isLoading(), error().
   * Query parameters go in `params`, never concatenated into the url.
   */
  protected readonly transactions = httpResource<Page<Transaction>>(() => ({   // ← <T> types value()
    url: `/api/accounts/${this.id()}/transactions`,                             // ← reads id(): dependency 1
    params: { page: this.page(), size: PAGE_SIZE },                              // ← reads page(): dependency 2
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
    this.page.update((page) => page + 1);   // ← the whole "fetch the next page" logic
  }
}
```

There is no `inject(HttpClient)`: `httpResource` uses the app's `HttpClient` (the one `provideHttpClient` configured) by itself.

:::gotcha
**Put the query in `params`, not in the URL.** Writing `` url: `/api/accounts/${this.id()}/transactions?page=${this.page()}&size=${PAGE_SIZE}` `` sends the same bytes, but every lesson-21 test fails: `Tests 6 failed (6)`, with `Expected one matching request for criteria "Match by function: ", found none. Requests received are: GET /api/accounts/1/transactions?page=0&size=10.` The spec, like any interceptor, reads `req.url` and `req.params` separately. `params` also URL-encodes values for you.
:::

:::docs https://angular.dev/guide/http/http-resource
"Avoid using httpResource for mutations like POST or PUT. Instead, prefer directly using the underlying HttpClient APIs."
:::

That is why lessons 19 and 20 kept `HttpClient` for deposits and transfers: a resource re-sends whenever its signals change, which is exactly wrong for moving money.

## Resource states: what to show while you wait

*Question: what does the page show between "Next" and the answer, and when is `value()` safe to read?*

:::intuition
**Scale it.** Measured on this machine, with one signal read stretched to one second:

| Operation | Really (measured) | Scaled: 1 signal read = 1 s |
|---|---|---|
| read `page()` | ≈ 1.9 ns | 1 second |
| bare HTTP round trip to a Node server on localhost | ≈ 0.075 ms | ≈ 11 hours |
| `GET /api/accounts/1/transactions` on Spring at `localhost:8080` | ≈ 1.45 ms | ≈ 9 days |
| a page from angular.dev's CDN over the internet | ≈ 9.4 ms | ≈ 2 months |

Next to everything else on the page, a resource spends its life **waiting**. The template must have something to show for those nine days, and a second click in the meantime must cancel the first request rather than race it.
:::

| `status()` | When | `value()` | `hasValue()` |
|---|---|---|---|
| `loading` | the function's signals changed (first load, Next, new id) | `undefined` | `false` |
| `reloading` | you called `reload()` | the previous value | `true` |
| `resolved` | the response arrived | the response body | `true` |
| `error` | the request failed | **throws** | `false` |

`isLoading()` is true in both `loading` and `reloading`. `hasValue()` is the guard: it is true exactly when reading `value()` is safe and returns data.

```diagram
{
  "figure": "3.16",
  "caption": "Changing a signal drops the old value; reload() keeps it; an error leaves no value at all.",
  "look": "Look at the hasValue() row after \"Next\": it has a gap, so the table disappears while page 2 loads. After \"reload\" there is no gap; reloading keeps the old page on screen. After the 404 there is nothing to show, and reading value() would throw.",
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

The figure is a real trace: a throwaway spec printed `status()` and `hasValue()` after each event, and the rendered table had 1, 0, 1, 1, 1, 0, 0 rows at the corresponding points.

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

- `@let name = expr;` declares a template variable for the current block and its children. It cannot be reassigned, but Angular re-evaluates it when `expr` changes.
- `[routerLink]="['/accounts', id()]"` is the array form of `routerLink`: each element is a path segment, which avoids building URLs with string concatenation.
- Don't confuse this with `@defer`, which postpones loading a chunk of the *template's code* and has its own `@loading`/`@error` blocks; `httpResource` is about *data*.

:::gotcha
**`value()` throws in the error state.** A 404 flips the resource to `error`, and `transactions.value()` throws `Resource is currently in an error state (see Error.cause for details): Http failure respon…`. That's why the template tests `error()` first, reads `value()` only under `hasValue()`, and why `hasNext` checks `hasValue()` before destructuring.
:::

:::gotcha
**In a spec, `TestBed.tick()` comes before the response; `await fixture.whenStable()` only after it.** A loading resource registers a *pending task*, and `whenStable()` waits for all pending tasks. Awaited before `req.flush(…)`, it never resolves: the trace printed `whenStable before flush: still pending after 2000 ms`. `TestBed.tick()` runs change detection and effects synchronously, which is what fires the request. The http-resource guide's own test does the same (`TestBed.tick(); // Triggers the effect`).
:::

> **You'll see this in older code:** `ngOnInit() { this.http.get(url).subscribe((page) => this.page = page); }` with hand-written `loading` and `error` fields, or an Observable in the template behind the `async` pipe. Both work; both make you write the cancellation and the states yourself.

## Your task

:::recipe
Work in `apps/ledger-web/src/app/`. Starting the lesson adds `transactions/transactions-page.lesson-21.spec.ts`.

1. **Type.** Append the `Page<T>` interface to `transactions/transaction.ts`.
2. **Component.** Create `transactions/transactions-page.ts` from the listing in *A request as a function of signals* (selector `ledger-transactions-page`, `id = input.required<string>()`, `page = signal(0)`, the `httpResource` request object, `hasPrevious`, `hasNext`, `previous()`, `next()`).
3. **Template.** Create `transactions/transactions-page.html` from the listing above. Keep `class="prev"`, `class="next"`, the `.error` paragraph, the `@empty` row and both pipes.
4. **Styles (optional, unchecked).** `transactions/transactions-page.css`, e.g. `.num { text-align: right; font-variant-numeric: tabular-nums; }`.
5. **Route.** In `app.routes.ts`, after the `accounts/:id` route:
   ```ts
   {
     path: 'accounts/:id/transactions',
     loadComponent: () => import('./transactions/transactions-page').then((m) => m.TransactionsPage),
     title: 'Transactions · Ledger',
   },
   ```
6. **Link.** In `accounts/account-detail-page.html`, after `<ledger-deposit-form … />`: `<p><a [routerLink]="['/accounts', id(), 'transactions']">Transaction history →</a></p>` (the page already imports `RouterLink`).
7. **Run the spec:** `npx nx test ledger-web --include='**/*.lesson-21.spec.ts'`. Read its `beforeEach`: `TestBed.tick()`, never `whenStable()`, before the first flush.
8. **Try it (optional).** With the backend and `npx nx serve ledger-web` running, deposit twice on `/accounts/1`, then follow **Transaction history →**.
9. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-21.spec.ts' --skip-nx-cache` → `Test Files 1 passed (1) · Tests 6 passed (6)`.
Checked: trace of one page's life → first request `GET /api/accounts/1/transactions?page=0&size=10`; statuses `loading → resolved → loading → resolved → reloading → resolved → loading → error`.
Checked: query concatenated into `url` → `Tests 6 failed (6)`.

What the checks verify:

- **Lesson 21 spec**: "loading" shows until the first page arrives (and the request carries `size`); one `tbody tr` per transaction with the date pipe applied (no raw ISO string); "No transactions" for an empty page; Previous disabled on page 0, Next requests `page=1` and is disabled on the last page, Previous goes back to `page=0`; a new `id` input requests that account; a 404 shows `.error` and no rows.
- **Every project's tests**: `npx nx run-many -t test` stays green.
- **httpResource shape**: `httpResource` from `@angular/common/http` called with a request **object**, a template-literal `url` reading the id, `params` with `page`, `id = input.required<string>()`, `page = signal(0)`, no `inject(HttpClient)`, no `subscribe(`, a `.reload()`; the template uses `isLoading()`, `.error()`, `hasValue()`, `@for … track`, `@empty`, `| date`, `| money` and the `prev`/`next` classes; `Page<T>` exists; the lazy `accounts/:id/transactions` route and the detail-page link exist.

## Where this fits

Lesson 14's paged history endpoint now has its screen, and the Ledger frontend has all three verbs: list (L17), write (L19–L20) and browse (here). Lesson 22 has you write specs of your own, using the same `TestBed`, `HttpTestingController` and waiting rules you have been reading in every course spec.

## Answers to the opening questions

- **What replaces the RxJS plumbing:** one request function that reads `id()` and `page()`. Dependency tracking replaces `toObservable`, built-in cancellation replaces `switchMap`, `error()` replaces `catchError`, and the resource dies with the component.
- **During Next vs reload:** after Next the signals changed, so the status is `loading`, `value()` is `undefined` and the table disappears (only "Loading transactions…" shows). `reload()` repeats the same request with status `reloading` and keeps the old page on screen.
- **When `value()` throws:** in the `error` state. The template checks `error()` first and reads `value()` only under `hasValue()`.
