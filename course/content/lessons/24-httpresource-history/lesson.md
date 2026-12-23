---
id: "24"
slug: "24-httpresource-history"
title: "httpResource and the transaction history view"
phase: 3
minutes: 90
format: 3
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
prereqs: ["21", "20", "19", "17"]
figures: 6
deferred:
  - { what: "how a spec waits for a resource (`TestBed.tick()` before the answer, `whenStable()` after it), and reading a spec's setup line by line", where: "lesson 25" }
  - { what: "the interceptor that attaches Alice's ID card to every request, including the resource's", where: "lesson 33" }
  - { what: "`rxResource`: the same idea when the request comes from a method that returns an Observable", where: "lesson 42" }
---

After lesson 23, Ledger writes to the bank from the browser: lesson 22's form deposits into one account and lesson 23's form moves money between two. What the browser still cannot do is show what happened. Since lesson 17 the server has answered `GET /api/accounts/{id}/transactions` with one page of an account's history, newest first, and nothing in the Angular app asks for it. This lesson adds the history page: `/accounts/1/transactions` shows Alice's deposits and transfers ten at a time, with Previous, Next and Refresh buttons, a line that says it is loading, an empty state and an error state. Reading is a different job from writing, and Angular has a tool made for reading, `httpResource`. Most of the lesson is about what that tool is and why it replaces the hand-written fetching code of lessons 20 and 21 for pages like this one.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "angular",
  "builtThrough": "24",
  "figure": "24.1",
  "caption": "This lesson works in the Angular app only: the server side of the history, from controller to database, has existed since lesson 17.",
  "look": "Look at everything below the crimson box, from the HTTP hop down to the database: it is solid already, and so is the dev server beside it, which forwards the request as it has since lesson 20. The new page only has to ask the right question over HTTP and show the answer, whatever state the answer is in."
}
```

Figure 24.1 is the click path from lesson 00. Lesson 17 built the lower half of it for the history: a controller that reads `?page=` and `?size=`, a read-only service, and a repository that fetches one sorted page. Everything in this lesson happens in the crimson box, and the one thing that crosses the network is a `GET` request carrying an account id and a page number.

## What the history page has to keep doing

Start with what the page must do, in Ledger's terms, before any Angular.

Alice opens `/accounts/1/transactions`. The page asks the server for her page 0 and shows the rows. She presses Next; the page must ask for page 1 and show those rows instead. She presses Refresh; it must ask for page 1 again, because a transfer may have arrived meanwhile. While each answer is on its way the screen must say something, and if the server answers with an error the screen must say that instead. Finally, the page can be reused for another account without being rebuilt: lesson 21 showed that the router keeps the same component object when only `:id` in the URL changes, and hands it the new id.

So the request the page sends is not fixed. It is a sentence with two blanks, "account ___, page ___", and the page must send it again every time either blank changes. Lesson 17's reply always looks like this, here asked by hand for Bob's first page on a running server:

```terminal
$ curl -s 'localhost:8080/api/accounts/2/transactions?page=0&size=10'
{"content":[{"id":4,"accountId":2,"type":"TRANSFER_IN","amount":"40.00","balanceAfter":"90.00",…,"reference":"LDG-A69C-1"}],"page":{"number":0,"size":10,"totalElements":1,"totalPages":1}}
```

That is lesson 17's reply envelope: a list of rows under `content`, and four numbers under `page` that say where this window sits in the whole history.

The frontend needs a TypeScript description of that shape, the same way lesson 18 described an account with an interface. It goes at the end of `transaction.ts`, beside the description of one transaction that lesson 22 added:

```ts apps/ledger-web/src/app/transactions/transaction.ts (added at the end)
/** One page of results (`PageResponse<T>`): the rows plus where they sit in the whole list. */
export interface Page<T> {
  content: T[];
  page: {
    number: number;
    size: number;
    totalElements: number;
    totalPages: number;
  };
}
```

The `<T>` is the same idea as in lesson 17's Java record: "a page of some kind of row". The history page reads a `Page<Transaction>`, a page whose rows are transactions. Page numbers start at 0, as on the server, so the screen adds 1 when it prints "Page 1 of 2".

### What you already know how to do, and what it costs

You could build this page with the tools of lessons 20 and 21. Lesson 20 sent a request with `HttpClient` and received the answer by subscribing. Lesson 21's detail page had to follow a changing id, and its constructor does it with a short pipeline of RxJS steps. In plain words, those steps are:

1. turn the `id` signal into a stream of ids;
2. for each new id, start a fetch, and cancel the previous fetch if it has not answered yet;
3. catch a failed fetch inside that step, so that one 404 does not end the stream for good;
4. stop listening when the page is closed;
5. subscribe, and copy each answer into a signal the template reads.

Each step guards against a real failure, and lesson 21 showed each failure. The history page needs all five, twice over, because it follows two changing values, and it also needs a loading flag and an error flag that the pipeline sets by hand. That is a lot of plumbing for a page whose whole job is "show what the server says about account X, page N".

Notice what kind of page this is. It never changes anything on the server; it only reads. And what it reads is completely decided by two values the page already holds as signals. When a value is completely decided by signals, lesson 19 had a tool that needed no plumbing at all: `computed`. You wrote down the rule once, and Angular recalculated the value whenever a signal it read changed. The tool of this lesson is that idea applied to a request.

## A request written as a rule: httpResource

Picture a display board at the lobby counter with a question chalked on it: "account 1, page 0". The board does not wait to be told to fetch. As soon as a question is on it, it sends a runner to the window, and when the runner comes back it shows the answer under the question. If anyone rubs out the page number and writes 1, the board sends a runner again by itself. If the question changes while a runner is still out, that errand is called off, so a late answer to the old question never lands on the board. While a runner is out, the board says "waiting"; if the runner comes back with a refusal, the board shows that.

That board is **`httpResource`**. Angular's documentation describes it in one line:

:::docs https://angular.dev/guide/http/http-resource
"httpResource is a reactive wrapper around HttpClient that gives you the request status and response as signals."
:::

**Reactive** here means the same as in lesson 19: it re-runs by itself when signals it read change. You give it a function that returns the request, the question on the board. Angular runs that function the way it runs a `computed`: every signal the function reads becomes a dependency. When one of them changes, Angular runs the function again, cancels a request that is still in flight, and sends the new one. The outcome comes back as signals the template can read, so the template redraws when the answer arrives, exactly as it redraws when any other signal changes.

Here is the smallest real version for Ledger, the heart of the history page:

```ts apps/ledger-web/src/app/transactions/transactions-page.ts (excerpt: the first version)
const PAGE_SIZE = 10;

export class TransactionsPage {
  readonly id = input.required<string>();           // bound from the :id segment (lesson 21)
  protected readonly page = signal(0);              // which page; Next and Previous change it

  protected readonly transactions = httpResource<Page<Transaction>>(() => ({
    url: `/api/accounts/${this.id()}/transactions`, // reads id(): dependency 1
    params: { page: this.page(), size: PAGE_SIZE }, // reads page(): dependency 2
  }));

  protected next(): void {
    this.page.update((page) => page + 1);           // the whole "fetch the next page" logic
  }
}
```

Read it the way you read the board. The arrow function returns an object that describes one request: the path, and the query parameters as `params`. While building it, the function reads the `id` and `page` signals, so those two are its dependencies.

The type in angle brackets after `httpResource` tells TypeScript what the answer will look like. Nothing in the class says "fetch". The `next` method only changes the page number; the resource notices and sends the new request.

There is also no `inject(HttpClient)`. The resource uses the app's own `HttpClient`, the one lesson 20 set up, and its requests go through lesson 20's dev-server proxy like any other request that starts with `/api`.

Because it is `HttpClient` underneath, anything that later wraps every request, such as the ID card lesson 33 clips to each slip, applies here too.

```diagram
{
  "figure": "24.2",
  "caption": "The request is a function of two signals: change either and the resource works out the new request, cancels the old one and sends it.",
  "look": "Look at the arrows into the crimson function: they are labelled \"read\", not \"call\". Nobody tells the function to fetch; it runs again because something it read has changed.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "the server" }
  ],
  "nodes": [
    { "id": "id", "label": "id()", "sub": "from the :id segment", "mono": true, "role": "frontend", "x": 40, "y": 0, "w": 170, "h": 44 },
    { "id": "page", "label": "page()", "sub": "Next / Previous", "mono": true, "role": "frontend", "x": 260, "y": 0, "w": 170, "h": 44 },
    { "id": "fn", "label": "() => ({ url, params })", "sub": "runs again when id() or page() changes", "mono": true, "role": "frontend", "accent": true, "x": 40, "y": 90, "w": 390, "h": 50 },
    { "id": "http", "label": "HttpClient", "sub": "cancels a request still in flight", "mono": true, "role": "frontend", "x": 40, "y": 190, "w": 390, "h": 50 },
    { "id": "srv", "label": "GET /api/accounts/1/transactions", "sub": "lesson 17's endpoint", "mono": true, "role": "backend", "x": 40, "y": 290, "w": 390, "h": 44 },
    { "id": "res", "label": "transactions", "sub": "value() · isLoading() · error() · hasValue()", "mono": true, "role": "frontend", "x": 40, "y": 384, "w": 390, "h": 50 }
  ],
  "edges": [
    { "from": "id", "to": "fn", "label": "read" },
    { "from": "page", "to": "fn", "label": "read" },
    { "from": "fn", "to": "http", "label": "request object" },
    { "from": "http", "to": "srv", "label": "?page=0&size=10", "mono": true },
    { "from": "srv", "to": "res", "label": "answer", "style": "dashed", "via": [ { "x": 460, "y": 312 }, { "x": 460, "y": 409 } ] }
  ]
}
```

:::keyidea For reading, describe the request; do not perform it
With `httpResource` you write a rule from signals to a request, the question on the board, and Angular keeps the answer in step with those signals. There is no `subscribe`, no call that says "fetch now", and no code that cancels the previous request: every step of lesson 21's pipeline becomes something the resource does.
:::

The comparison with lesson 21 is worth one table, because it shows where each piece of plumbing went:

| What the page needs | Lesson 21's detail page | `httpResource` |
|---|---|---|
| follow a changing value | turn the signal into a stream | read the signal inside the function |
| cancel a request whose answer is no longer wanted | a cancelling step in the pipeline | built in |
| survive a failed request | catch the error inside the pipeline | the `error()` signal |
| stop when the page is closed | a "stop with the page" step | built in |
| say "loading" | your own `signal(false)`, set and cleared by hand | `isLoading()` |

Lesson 21's page is not wrong, and it stays as it is. It also writes the account it fetched into lesson 19's `AccountsStore`, so that lesson 22's deposit form can update the balance everywhere at once; that is work a resource's answer does not do for you. The history page has no such job: nobody else needs Alice's page 1, so the answer can live in the page.

### One click, step by step

Here is what happens when Alice, looking at page 1 of her history, presses Next.

```diagram
{
  "figure": "24.3",
  "type": "sequence",
  "width": 520,
  "caption": "Pressing Next changes one number; the resource sees the change, sends the new request, and the template redraws when the answer arrives.",
  "look": "Look at message 2: the click handler's only job is to write a number. Messages 3 to 6 are the resource's work, and no line of your code asks for them.",
  "legend": [
    { "role": "neutral", "label": "Alice" },
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring" }
  ],
  "actors": [
    { "id": "alice", "label": "Alice", "role": "neutral" },
    { "id": "page", "label": "page signal", "role": "frontend" },
    { "id": "res", "label": "resource", "role": "frontend" },
    { "id": "srv", "label": "server", "role": "backend" },
    { "id": "tpl", "label": "template", "role": "frontend" }
  ],
  "messages": [
    { "from": "alice", "to": "page", "label": "click Next", "step": 1 },
    { "from": "page", "to": "page", "label": "0 → 1", "step": 2, "style": "accent" },
    { "from": "page", "to": "res", "label": "changed", "step": 3 },
    { "from": "res", "to": "srv", "label": "?page=1&size=10", "mono": true, "step": 4 },
    { "from": "srv", "to": "res", "label": "Page JSON", "style": "dashed", "step": 5 },
    { "from": "res", "to": "tpl", "label": "value() changed", "mono": true, "step": 6 }
  ]
}
```

Step by step:

| Step | What happens | Who does it |
|---|---|---|
| 1–2 | the button calls `next()`, which updates `page` from 0 to 1 | your code |
| 3 | Angular sees that the resource's function read `page()`, and marks the request stale | Angular |
| 4 | the function runs again and returns `{ url: '/api/accounts/1/transactions', params: { page: 1, size: 10 } }`; `HttpClient` sends `GET …?page=1&size=10` | Angular |
| 5 | the server answers with page 1 | lesson 17's endpoint |
| 6 | the resource's `value()` now holds page 1; the template, which reads it, redraws | Angular |

:::yourturn Which requests leave?
Alice's history page is open on account 1, page 0, and the first answer has arrived. Then, in this order: (a) she presses Next; (b) she presses Next again before the answer to (a) has come back; (c) the answer to (b) arrives and she presses Previous. Write down every request that leaves the browser, and say which, if any, is cancelled.
---
(a) `GET /api/accounts/1/transactions?page=1&size=10`. (b) `GET …?page=2&size=10`; the request for page 1 is still in flight, so the resource cancels it before sending this one. Its answer, if the server sends one, is never shown. (c) `GET …?page=1&size=10` again, a fresh request: the resource keeps no memory of earlier pages. Three requests leave for pages 1, 2, 1; the first is cancelled. (Whether page 2 exists does not matter for the requests: the Next button is disabled once the page knows there is no next page, but in (b) it does not know yet.)
:::

### The query string goes in `params`

The request object keeps the path in `url` and the query string in `params`. You could build the same bytes by hand instead, gluing `?page=…&size=…` onto the end of the url text. The server would not notice.

Anything that inspects requests inside the app does notice: it reads the path and the parameters as two separate things. The course's spec for this lesson is such an inspector. It plays the server, as lesson 20's spec did, and looks for a request whose path is `/api/accounts/1/transactions` and whose `page` parameter is `0`.

:::trap A query string glued into the url is not the same request
With the query string written into `url`, the lesson-24 spec failed all seven tests when we ran it. The first failure says what happened: `Expected one matching request for criteria "Match by function: ", found none. Requests received are: GET /api/accounts/1/transactions?page=0&size=10.` The request went out, but as a path with a question mark in it, and nothing matched "path plus a `page` parameter". The other six failures are echoes of the first; lesson 25 shows why one broken test can make the ones after it fail too. `params` also escapes special characters for you. Keep the query string in `params`.
:::

## Waiting, failing, and having a value

The function says which request. The template has to say what to show while that request is answered, and that is a large part of the page's life. How large? Lesson 20 scaled the same gap against a function call; here we timed it again on the course machine and scaled the numbers so that reading a signal takes one second:

| Operation | Really (measured) | If one signal read took 1 second |
|---|---|---|
| read `page()` | ≈ 1.9 ns | 1 second |
| HTTP round trip to a small Node server on the same machine | ≈ 0.075 ms | ≈ 11 hours |
| `GET /api/accounts/1/transactions` on Ledger's server, same machine | ≈ 1.45 ms | ≈ 9 days |
| a page from angular.dev over the internet | ≈ 9.4 ms | ≈ 2 months |

Look at the third row. Even with the server on your own laptop, the page waits nine "days" for every answer, and from a real server on the internet it waits months. Whatever the template shows during that wait, the user sees. So a resource is never simply "the answer": at any moment it is in one of a few states, and the template must handle each.

The resource reports its state through a few signals. These are the ones the history page uses:

- **`isLoading()`** is true while a request is out.
- **`error()`** holds the error if the last request failed, and is empty otherwise.
- **`hasValue()`** is true when there is an answer to show.
- **`value()`** is the answer itself, the `Page<Transaction>`.

Behind them sits one status, `status()`, with a handful of named values. The four you will see on this page:

| Status | When | `value()` |
|---|---|---|
| `loading` | the request changed (first load, Next, a new id) and the answer has not arrived | nothing (`undefined`) |
| `resolved` | the answer arrived | the page |
| `reloading` | `reload()` was called: the same request again | the previous page, kept on screen |
| `error` | the request failed, for example a 404 | **throws** |

The last cell is the one to remember. In the `error` state, reading `value()` does not return nothing; it throws an exception. The documentation says it plainly:

:::docs https://angular.dev/guide/signals/resource
"Reading `value()` throws when the status is `'error'`."
:::

The reason is honesty: a value of `undefined` could mean "not here yet" or "failed", and a template that treated both the same would show an empty table for an account that does not exist. A throw forces you to decide. The guard is `hasValue()`: it is true exactly when reading `value()` is safe and returns data.

:::worked One page's life
The history page opens on account 1. Alice presses Next, then Refresh; then the page is handed account 9, which does not exist. After each event, what are `status()` and `hasValue()`, and how many table rows are drawn?

**Solution.** A throwaway spec printed the state after each event (the fake server answered each page with one row):

| Event | `status()` | `hasValue()` | rows | request |
|---|---|---|---|---|
| page created | `loading` | false | 0 | `…/1/transactions?page=0&size=10` |
| answer 200 | `resolved` | true | 1 | |
| Next | `loading` | false | 0 | `?page=1&size=10` |
| answer 200 | `resolved` | true | 1 | |
| Refresh (`reload()`) | `reloading` | true | 1 | the same request again |
| answer 200 | `resolved` | true | 1 | |
| id becomes `9` | `loading` | false | 0 | `…/9/transactions?page=1&size=10` |
| answer 404 | `error` | false | 0 | |

In the last row, reading `transactions.value()` threw `Resource is currently in an error state (see Error.cause for details): Http failure respon…`. Two rows deserve a second look. After Next the table disappears until the answer arrives, while after Refresh it stays: a new question drops the old answer, the same question asked again keeps it. And look at the request for account 9: `page=1`. The page number from account 1 came along to account 9. Keep that in mind; it is the bug of the last section.
:::

```diagram
{
  "figure": "24.4",
  "caption": "A changed request drops the old value; `reload()` keeps it; an error leaves no value at all.",
  "look": "Look at the `hasValue()` row: it has a gap after Next, none after reload, and nothing after the 404. The template is written around exactly those gaps.",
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

### The template is a decision about each state

With the states in hand, the template is a short list of decisions, in an order that never reads `value()` unguarded. Here it is complete:

```html apps/ledger-web/src/app/transactions/transactions-page.html
<p><a [routerLink]="['/accounts', id()]">← Account #{{ id() }}</a></p>
<h1>Transactions — account #{{ id() }}</h1>

@if (transactions.isLoading()) {
  <p class="status">Loading transactions…</p>
}

@if (transactions.error()) {
  <p class="error" role="alert">Could not load the transactions for account #{{ id() }}.</p>
} @else if (transactions.hasValue()) {
  @let result = transactions.value();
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
          <td>{{ transaction.occurredAt | date: 'medium' }}</td>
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
    <button type="button" class="refresh" (click)="transactions.reload()">Refresh</button>
  </nav>
}
```

Read it as three decisions, top to bottom:

1. **Waiting?** If a request is out, say so. This block stands on its own, so during a Refresh the "Loading" line and the old table show together.
2. **Failed?** If the last request failed, show the error and nothing else.
3. **Have a value?** Only then read `value()` and draw the table and the pager.

Most of the rest is material from lessons 18, 19 and 21: the for block draws one row per transaction and its empty block covers an account with no rows yet; lesson 21's date pipe turns the server's time stamp into something readable, and lesson 19's money pipe formats the amounts; the back link at the top is lesson 21's bracketed link, built from the pieces of the path.

One piece is new. **`@let result = transactions.value();`** gives the value a short name for the rest of the block. It is a read-only template variable, recomputed when the value changes; it saves writing `transactions.value()` six times.

The Refresh button calls `transactions.reload()`, which asks the same question again. That is the one place your code tells the resource to fetch, and it is the case the board cannot work out alone: nothing on it changed, but the world behind the window may have.

:::yourturn Read this template as a reviewer
An assistant wrote this shorter template for the page. Name the state in which it breaks, and say what the user sees.

```html
@if (transactions.isLoading()) {
  <p>Loading…</p>
} @else {
  @for (transaction of transactions.value()?.content ?? []; track transaction.id) { … }
}
```
---
The error state. After a 404 (or a server that is down), `isLoading()` is false, so the `@else` branch runs and calls `transactions.value()`, which throws in the `error` state. The `?.` and `?? []` do not help: they guard against a value that is `undefined`, and the throw happens inside `value()` before they get a say. When we put this template into the page, the error test of the lesson-24 spec failed with `Error: Resource is currently in an error state (see Error.cause for details): Http failure response for /api/accounts/1/transactions?page=0&size=10: 404 Not Found`. In the browser the user sees no message at all, only whatever rendered before the error. The page needs an `error()` branch before any read of `value()`, and the read itself under `hasValue()`.

Two smaller defects, for a careful reviewer: the table vanishes during a Refresh, because `isLoading()` is also true while reloading; and the `?.` exists only because the compiler refused the plain `value().content` (`TS2532: Object is possibly 'undefined'`), which is the compiler pointing at the missing guard. An assistant that silences a type error with `?.` has often hidden the real question.
:::

The class needs two more small pieces for the pager. Both are lesson 19 `computed` signals:

```ts apps/ledger-web/src/app/transactions/transactions-page.ts (excerpt)
protected readonly hasPrevious = computed(() => this.page() > 0);
protected readonly hasNext = computed(() => {
  if (!this.transactions.hasValue()) return false; // value() would throw in the error state
  const { number, totalPages } = this.transactions.value().page;
  return number + 1 < totalPages;
});
```

`hasNext` makes the same check as the template, for the same reason: it reads the value, so it must first ask whether there is one.

## Why reads get a resource and writes do not

Lessons 22 and 23 sent deposits and transfers with `HttpClient` and a subscription, and they keep doing so. The documentation is direct about it:

:::docs https://angular.dev/guide/http/http-resource
"Avoid using httpResource for mutations like POST or PUT. Instead, prefer directly using the underlying HttpClient APIs."
:::

The board picture shows why. The board sends a runner whenever the question on it changes, and it may call off an errand halfway. That is exactly right for "show me page 1" and exactly wrong for "move 40.00 from Alice to Bob". A transfer must be sent once, when Alice presses Send, and never again because some signal it read happened to change. A cancelled read costs nothing; a cancelled or repeated transfer is a bank error.

The rule to carry: a page that **shows** what the server knows uses a resource; an action that **changes** what the server knows uses a plain request, sent on purpose.

:::trap A resource is not a way to send a form
It is tempting, once resources feel easy, to make a transfer "reactive": put the form's values in signals and let a resource post them. Every edit of the amount field would then be a candidate request, and a slow answer could be cancelled after the server had already moved the money. Keep writes in lesson 22's and lesson 23's shape: a method called by the submit handler.
:::

:::tryit With your assistant: a list page with a resource
**Predict first.** Ask your assistant for "an Angular page that lists an account's transactions with httpResource and Next/Previous buttons". Before reading the answer, write down three things it must get right.

**Where to look.** The request function: the query string belongs in `params`, not glued into `url`. The template: an `error()` branch, and every read of `value()` under `hasValue()` (in the template and in any `computed`). And what is absent: no `subscribe`, no `inject(HttpClient)` in the page, no POST through a resource. If the answer keeps the page number in a plain `signal(0)`, keep reading: the next section is about exactly that line.
:::

## The page number belongs to the account

The first version of the class declared the page number the obvious way, `page = signal(0)`. The worked example above already showed its flaw: after Alice paged to page 1, account 9 was requested at `page=1`. Here is why that happens, and why it matters.

The router reuses a component when only a route parameter changes. Lesson 21 showed it for the detail page: going from account 1's page to account 2's keeps the same component object and only hands it the new id. The history page is reused the same way. Ledger has no link today that goes straight from one history to another, but a component must not rely on which links happen to exist; a "next account" button, a bookmark or the browser's back button can all do it. The lesson-24 spec simulates the reuse by setting the `id` input to `'2'` on the existing page, which is what the router does.

A plain signal holds whatever was last written into it. Nothing connects `page` to `id`.

:::worked Bob's history on page 2
Alice's history is on page 2 (`page()` is 1). The router reuses the page for Bob, account 2, who has one transaction. What does the first version request, and what does the screen show?

**Solution.**

| Event | `id()` | `page()` | request | screen |
|---|---|---|---|---|
| open account 1 | `'1'` | 0 | `…/1/transactions?page=0&size=10` | Alice, Page 1 of 2 |
| Next | `'1'` | 1 | `…/1/transactions?page=1&size=10` | Alice, Page 2 of 2 |
| router: id → `'2'` | `'2'` | **1** | `…/2/transactions?page=1&size=10` | No transactions yet. Page 2 of 1 |

Asked for Bob's page 1, the real server answered `{"content":[],"page":{"number":1,"size":10,"totalElements":1,"totalPages":1}}`, an honest empty page. A throwaway spec that rendered it printed `No transactions yet. | Page 2 of 1`. Bob's one transaction exists, and the page hides it. The lesson-24 spec catches this:

```text
× goes back to the first page when the account id changes
Error: Expected one matching request for criteria "Match by function: ", found none. Requests received are: GET /api/accounts/2/transactions?page=1&size=10.
Tests  2 failed | 5 passed (7)
```

The second failure is an echo of the first, as in the trap about `params`.
:::

What the page number needs is a value that is **writable**, because Next and Previous set it, and also **derived**, because it must start over when the account changes. Neither tool from lesson 19 is both. A `computed` follows its sources, but you cannot set it. A `signal` can be set, but follows nothing.

Angular has a third kind for exactly this. Picture the page number as a bookmark that belongs to one customer's statement: Alice can move it forward and back, but when the clerk hands over a different customer's statement, the bookmark goes back to the first page. That is **`linkedSignal`**:

:::docs https://angular.dev/guide/signals/linked-signal
"The `linkedSignal` function lets you create a signal to hold some state that is intrinsically *linked* to some other state."
:::

A `linkedSignal` is a writable signal with a source. Between changes of the source you `set()` and `update()` it like any signal. When the source changes, Angular throws your writes away and computes a fresh value. For Ledger the source is `this.id` and the fresh value is always 0, page one:

```ts
protected readonly page = linkedSignal({ source: this.id, computation: () => 0 });
```

Read it as the sentence it encodes: "the page, which starts at 0 whenever the account changes". The computation is also handed the new source value and the previous state, so a smarter rule could, for instance, keep the page number when the new account has that many pages; that is lookup for the day you need it.

```diagram
{
  "figure": "24.5",
  "caption": "Of the three ways to hold the page number, only `linkedSignal` both follows the account id and accepts Next and Previous.",
  "look": "Look at `signal(0)`: it is the only box with no arrow from `id()`. That missing arrow is the bug. `computed` has the arrow but refuses the writes; `linkedSignal` has both.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "failure", "label": "cannot do the job" },
    { "line": "dashed", "label": "not possible" }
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

With the `linkedSignal`, the same three events give a different third row:

```diagram
{
  "figure": "24.6",
  "caption": "When the router hands the reused page a new account id, a plain signal keeps the old page number, while `linkedSignal` starts over at page 0.",
  "look": "Look at the two lower panels: same component, same id change, and only the page value differs. The crimson arrow is the request the spec expects.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "component state" },
    { "role": "backend", "label": "request sent" },
    { "role": "failure", "label": "wrong page" }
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

When we ran it, the throwaway trace printed `page()=1` after Next, then `after id 2 page()=0`, and the request `GET /api/accounts/2/transactions?page=0&size=10`; the lesson-24 spec reported `Tests 7 passed (7)`.

:::keyidea State that belongs to other state should say so
A page number is not a free variable; it is "the page of this account". `linkedSignal({ source: this.id, computation: () => 0 })` writes that sentence into the declaration, so anyone reading the class sees both that the page can be changed and when it starts over.
:::

:::yourturn An assistant's fix
You show the failing test to an assistant. It keeps `page = signal(0)` and adds, in the class's constructor, an **effect**: a function Angular re-runs whenever a signal it reads changes, used for side effects such as writing to another signal. The effect reads `this.id()` and sets the page back to 0:

```ts
constructor() {
  effect(() => {
    this.id();                              // read only to depend on it
    untracked(() => this.page.set(0));      // set without depending on page
  });
}
```

(a) Predict the spec result. (b) The same `effect(...)` placed as a field directly under `page` (before `transactions`) passed all seven tests when we tried it. Why does the position matter? (c) Why does the answer key use `linkedSignal`?
---
(a) It fails: when we ran it, `Tests 2 failed | 5 passed (7)`, with "goes back to the first page when the account id changes" reporting `Expected no open requests, found 1: GET /api/accounts/2/transactions?page=1&size=10`. (b) The resource is a field, and fields are set up before the constructor body runs, so the resource's own internal effect exists first. When `id` becomes `'2'`, the effects run in creation order: the resource runs first, still sees page 1 and sends that request; only then does the reset set page 0. Declared above the resource, the reset effect runs first and the bug disappears. (c) Because a fix that depends on the order of two statements is a fix the next person can break by tidying the class. The Angular documentation says it directly: "Avoid using effects for propagation of state changes", and "Always prefer computed() for derived values and linkedSignal() for values that can be both derived and manually set." The `linkedSignal` declaration has no order to reason about, and the relation is visible where `page` is declared. (`untracked` reads or writes a signal without making it a dependency; it is lookup.)
:::

### The complete class, the route and the link

Here is the answer key's component with the fix in place:

```ts apps/ledger-web/src/app/transactions/transactions-page.ts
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
  protected readonly page = linkedSignal({ source: this.id, computation: () => 0 });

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

Everything in it has now been explained except the frame, which is lesson 18's: the block above the class names the component's tag, its template and style files, and what the template uses (the link directive and the two pipes).

The two new functions come from where their neighbours live: `httpResource` from Angular's HTTP package, beside `HttpClient`, and `linkedSignal` from Angular's core, beside `signal`.

The page needs a route and a way in, both in lesson 21's style. The route goes after the `accounts/:id` route in `app.routes.ts` and is lazy, so the history page's code is downloaded on first visit. The detail page gets a link under the deposit form. Both are in the task.

:::tryit Page through Alice's history
Do this after the task passes. Start the server and the Angular dev server the way lesson 20 did, each in its own terminal:

```bash
npx nx serve ledger-api
```

```bash
npx nx serve ledger-web
```

On Alice's account page, deposit 1.00 a dozen times so that she has more than ten transactions. Open the browser's developer tools on the Network tab, follow the history link, press Next, then Refresh.

**Predict first.** Which query string does each click send? Does the table vanish during Next, during Refresh, both, or neither?

**Where to look.** The Network tab: `?page=0&size=10` on arrival, `?page=1&size=10` for Next, and `?page=1&size=10` again for Refresh; the pager reads "Page 2 of 2". On your own machine the table's disappearance during Next is a flicker at most, because the wait is about a millisecond; Figure 24.4 is what happens underneath. To see it slowed down, choose a slow network preset in the Network tab and press Next again.
:::

## Your task

:::recipe Build the history page
Work in `practice/`, in `apps/ledger-web/src/app/`. Pressing Start lesson adds the course's spec `transactions/transactions-page.lesson-24.spec.ts`; you do not edit it.

1. **The page type.** Append the `Page<T>` interface from "What the history page has to keep doing" to `transactions/transaction.ts`. This describes lesson 17's reply.

2. **The first version of the class.** Create `transactions/transactions-page.ts` with the complete class from "The complete class, the route and the link", with one line changed: declare the page number the obvious way, `protected readonly page = signal(0);`. In the import line, import `signal` in place of `linkedSignal`.

3. **The template.** Create `transactions/transactions-page.html` with the template from "The template is a decision about each state". Keep the two button classes, the error paragraph and the empty row: the spec looks for them.

4. **Styles.** Create `transactions/transactions-page.css`. It styles the class names the template uses; the content is up to you. This is the answer key's, if you want it:

   ```css apps/ledger-web/src/app/transactions/transactions-page.css
   .transactions { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #d0d4da; border-radius: 8px; }
   th, td { text-align: left; padding: 0.5rem 0.75rem; border-bottom: 1px solid #d0d4da; }
   .num { text-align: right; font-variant-numeric: tabular-nums; }
   .empty { color: #5a6472; text-align: center; }
   .pager { display: flex; gap: 0.75rem; align-items: center; margin-top: 0.75rem; }
   .refresh { margin-left: auto; }
   ```

5. **Run the spec and read the first failure.** From `practice/`:

   ```bash
   npx nx test ledger-web --include='**/*.lesson-24.spec.ts' --output-style=static
   ```

   This runs only this lesson's spec. Expect `Tests 2 failed | 5 passed (7)`, and the first failure to be "goes back to the first page when the account id changes", exactly as in the worked example "Bob's history on page 2".

6. **The fix.** Replace the page declaration with `protected readonly page = linkedSignal({ source: this.id, computation: () => 0 });` and import `linkedSignal` instead of `signal`. Run the same command: `Tests 7 passed (7)`.

7. **The route.** In `app.routes.ts`, directly after the `accounts/:id` route, add the lazy history route:

   ```ts apps/ledger-web/src/app/app.routes.ts (the new entry)
   {
     path: 'accounts/:id/transactions',
     loadComponent: () => import('./transactions/transactions-page').then((m) => m.TransactionsPage),
     title: 'Transactions · Ledger',
   },
   ```

   This makes `/accounts/1/transactions` open the new page.

8. **The link.** In `accounts/account-detail-page.html`, on the line after `<ledger-deposit-form [account]="account" />`, add:

   ```html
   <p><a [routerLink]="['/accounts', id(), 'transactions']">Transaction history →</a></p>
   ```

   This puts a way in on each account's page.

9. **Check your work.** Press **Check my work**, or run `npm run check -- 24` in the course folder. The checks run this lesson's spec, every web project's tests, and a shape check: a request object with `params`, `page` as a `linkedSignal` with `this.id` as its source, no `subscribe(`, the three state signals in the template, the `Page<T>` type, the lazy route and the link.

10. **Optionally**, page through the history in the browser as in the last Try it.
:::

## Takeaways

1. `httpResource` turns a read into a rule: you write a function from signals to a request, and Angular sends it again when those signals change, cancels an answer that is no longer wanted, and reports the outcome as signals. Use it for pages that show what the server knows; send writes with `HttpClient`, on purpose.
2. A resource is always in some state, and the template must handle each: show a line while `isLoading()`, check `error()` first, and read `value()` only under `hasValue()`, because in the error state `value()` throws.
3. A value that the user can change but that must start over when something else changes is a `linkedSignal`, not a plain signal and not a signal plus an effect; a page the router reuses for another account is where the difference shows.

## Suggested reading

- [Angular — httpResource](https://angular.dev/guide/http/http-resource): the URL and request-object forms, the state signals, and the warning about mutations; its testing section is lesson 25's starting point.
- [Angular — Resources](https://angular.dev/guide/signals/resource): the full list of statuses, including the two this page never reaches, and why `value()` throws in `error`.
- [Angular — linkedSignal](https://angular.dev/guide/signals/linked-signal): the shipping-options example, the `source` and `computation` form, and how the previous value is passed in.
- [Angular — Effects](https://angular.dev/guide/signals/effect): read "When not to use effects"; it is the source of the quotes in "An assistant's fix".
- [Angular — Template variables](https://angular.dev/guide/templates/variables): `@let` and where the variable is visible.
