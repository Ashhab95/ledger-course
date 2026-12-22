---
id: "17"
slug: "17-httpclient-and-proxy"
title: "HttpClient, the dev proxy, and your first project.json edit"
phase: 3
minutes: 90
format: 3
concepts:
  - { name: "Angular — HTTP client overview", url: "https://angular.dev/guide/http" }
  - { name: "Angular — Setting up HttpClient", url: "https://angular.dev/guide/http/setup" }
  - { name: "Angular — Making HTTP requests", url: "https://angular.dev/guide/http/making-requests" }
  - { name: "Angular — Testing HTTP requests", url: "https://angular.dev/guide/http/testing" }
  - { name: "Angular CLI — Serving, proxying to a backend server", url: "https://angular.dev/tools/cli/serve" }
  - { name: "MDN — Same-origin policy", url: "https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy" }
  - { name: "Nx — Project configuration (project.json)", url: "https://nx.dev/docs/reference/project-configuration" }
files:
  - "apps/ledger-web/src/app/accounts/accounts-api.ts"
  - "apps/ledger-web/src/app/accounts/account.ts"
  - "apps/ledger-web/src/app/accounts/accounts-page.ts"
  - "apps/ledger-web/src/app/accounts/accounts-page.html"
  - "apps/ledger-web/src/app/accounts/accounts-store.ts"
  - "apps/ledger-web/src/app/app.config.ts"
  - "apps/ledger-web/proxy.conf.json"
  - "apps/ledger-web/project.json"
  - "apps/ledger-web/src/styles.css"
prereqs: ["16", "04"]
figures: 9
deferred:
  - { what: "a page whose request must follow a changing value (the account id in the URL), and ending a stream that never completes by itself", where: "lesson 18" }
  - { what: "a request that is itself a signal (`httpResource`)", where: "lesson 21" }
  - { what: "component tests in general: TestBed, fixtures, stand-ins for services", where: "lesson 22" }
  - { what: "replacing the inside of `AccountsApi` with a client generated from the contract", where: "lesson 26" }
  - { what: "attaching Alice's token to every request (`withInterceptors`)", where: "lesson 30" }
  - { what: "what else Nx does with `project.json`: the project graph, the task cache, `affected`, named configurations in depth", where: "lesson 32" }
  - { what: "a second proxy rule, `/notify`, for the notifications service", where: "lesson 39" }
  - { what: "production: no dev server and no proxy; Spring Boot serves the built pages itself", where: "lesson 41" }
---

After lesson 16, the accounts page shows Alice, Bob and Carol, their balances and a total, and clicking a card selects it. Every one of those accounts is fake: they come from an array called `DEMO_ACCOUNTS` written into the page's own code. The real accounts have existed since phase 1, in the database behind lesson 04's `GET /api/accounts`, and the page has never asked for them. The two halves of Ledger have never spoken. This lesson makes them speak: after it, the page asks Spring Boot for the accounts when it opens, says "Loading accounts…" while it waits, shows a red message if the server cannot be reached, and has tests that check both without any server running.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "dev-server",
  "builtThrough": "17",
  "figure": "17.1",
  "caption": "This lesson builds the hop between the two halves of the click path: the request that leaves the Angular app, passes the dev server, and arrives at the server.",
  "look": "Look at the crimson box beside the path. In development the Angular app's request does not go straight down to the server: it goes to the dev server on port 4200, which forwards everything under `/api` (the section on the proxy explains why). Everything above the HTTP box runs in Alice's browser and was built in lessons 15 and 16; everything below it runs on the server and was built in phases 1 and 2. Until this lesson no request crossed between them."
}
```

Figure 17.1 is lesson 00's second standing picture, the path of one click, with one box lesson 00 did not draw: the dev server, which this lesson turns into a forwarding desk. In lesson 00 the HTTP hop was "the slip travelling to the window". Lessons 01 and 04 sent such slips by hand with `curl`. Here the lobby counter sends them itself.

## Two programs on two ports

Start from what is running when you work on the frontend. Since lesson 15 you have started the Angular app with one Nx command and opened it in the browser at port 4200. Since lesson 01 you have started the server with one Maven command, and it answers at port 8080. Those are two separate programs, each holding its own port, which lesson 01 pictured as two numbered windows in the same building.

The program on port 4200 is lesson 15's development server (dev server for short). It is not your app: it hands the browser the app's files, the nearly empty page and the JavaScript program, and from then on the app runs inside the browser tab, on Alice's computer.

The program on port 8080 is Ledger's server, with Alice's and Bob's accounts in its database (lesson 09). `curl localhost:8080/api/accounts` prints them:

```terminal
$ curl -i localhost:8080/api/accounts
HTTP/1.1 200
Content-Type: application/json

[{"id":1,"ownerName":"Alice","balance":"100.00","openedAt":"…"},{"id":2,"ownerName":"Bob","balance":"50.00","openedAt":"…"}]
```

(Headers and timestamps shortened.) Notice there is no Carol. Carol lived only in `DEMO_ACCOUNTS`, so she disappears from the page when the demo array goes, which is the first visible sign that the page tells the truth.

The job of this lesson is the arrow in Figure 17.2: the page, running in the browser, asks port 8080 for that JSON, and puts what comes back into lesson 16's `AccountsStore`. Everything that reads the store, the cards, the total, the selection, stays exactly as it is.

```diagram
{
  "figure": "17.2",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "Lesson 16's store was filled from an array inside the page; from this lesson it is filled from Spring Boot, through one new class.",
  "look": "Look at the crimson arrow in (b): it is the first arrow in the frontend that leaves the browser. The page and the store are the same boxes in both panels.",
  "legend": [
    { "role": "frontend", "label": "Angular, in the browser" },
    { "role": "infra", "label": "data written into the page's code" },
    { "role": "backend", "label": "Spring Boot" },
    { "box": "dashed", "label": "running, never asked" }
  ],
  "panels": [
    { "title": "(a) lesson 16: the data ships with the page", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true, "x": 0, "y": 34, "w": 130, "h": 44 },
        { "id": "store", "label": "AccountsStore", "role": "frontend", "mono": true, "x": 195, "y": 34, "w": 130, "h": 44 },
        { "id": "demo", "label": "DEMO_ACCOUNTS", "sub": "Alice, Bob, Carol", "role": "infra", "mono": true, "x": 380, "y": 34, "w": 130, "h": 44 },
        { "id": "boot", "label": "Spring Boot :8080", "sub": "Alice, Bob in H2", "role": "backend", "dashed": true, "x": 380, "y": 124, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "page", "to": "store", "label": "reads accounts()", "mono": true, "via": [ { "x": 65, "y": 12 }, { "x": 260, "y": 12 } ] },
        { "from": "demo", "to": "store", "label": "starting value", "via": [ { "x": 445, "y": 100 }, { "x": 290, "y": 100 } ] }
      ] } },
    { "title": "(b) lesson 17: the store is filled over HTTP", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true, "x": 0, "y": 34, "w": 130, "h": 44 },
        { "id": "store", "label": "AccountsStore", "sub": "starts empty: []", "role": "frontend", "mono": true, "x": 195, "y": 34, "w": 130, "h": 44 },
        { "id": "api", "label": "AccountsApi", "sub": "new", "role": "frontend", "mono": true, "x": 0, "y": 124, "w": 130, "h": 44 },
        { "id": "boot", "label": "Spring Boot :8080", "sub": "Alice, Bob in H2", "role": "backend", "x": 380, "y": 124, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "page", "to": "store", "label": "setAccounts(…)", "mono": true, "via": [ { "x": 65, "y": 12 }, { "x": 260, "y": 12 } ] },
        { "from": "page", "to": "api", "label": "list()", "mono": true },
        { "from": "api", "to": "boot", "label": "GET /api/accounts ⇄ JSON", "style": "accent", "dir": "both", "mono": true }
      ] } }
  ]
}
```

Two problems stand between panel (a) and panel (b), and they are the two halves of this lesson. The first is time: the answer from port 8080 does not come back the way a function's return value does. The second is a rule in the browser that refuses to let a page on port 4200 read an answer from port 8080 at all. A third, smaller part shows how to test all of it without either server.

## Why the answer cannot come back at once

When the page calls `store.accounts()`, the answer is in memory, and the call returns it before the next line runs. A request to the server is a different kind of thing. The browser must open a connection, send the request, wait while the server reads the database and writes JSON, and receive the reply. We timed both in the browser against the running server, and the gap is the whole story. Scale it so that one function call takes one second:

| Operation | Really | If a function call took 1 second |
|---|---|---|
| call a function such as `store.total()` | about 1 ns (measured 0.73 ns) | 1 second |
| `GET /api/accounts` to the server on the same machine and back | 3.6 ms (median of 50) | about **6 weeks** |
| the same request to a server about 3,000 km away | about 70 ms (a typical figure, not measured) | about 2.2 years |

(3.6 ms divided by 1 ns is 3.6 million, and 3.6 million seconds is 41.7 days. The ratio is the point, not the decimals.)

Now ask what the page should do during those six weeks. In Python, `requests.get(url)` simply waits: the line does not finish until the answer is there, and the program does nothing else meanwhile. A script can afford that. A page cannot, because the browser runs a page's code on **one thread**, the same one that draws the screen and reacts to clicks and scrolling. If that thread waited for the server, the page would freeze: no "Loading…" message, no scrolling, no response to any click, until the answer came.

So the browser never waits. A request is **asynchronous**: the code that starts it gets control back at once, the request travels while the page carries on, and when the reply arrives the browser calls a piece of your code that you handed over in advance. If you have used asyncio in Python, it is the same idea; its await keyword is one way of writing "carry on with something else until this is ready".

In the branch picture, this is a second runner. Lesson 16's store is the runner who stays behind the counter and keeps the board; this one leaves the building. The person at the counter does not walk to window 8080 and stand there. They write the slip, give it to the runner, and get on with serving the customer; the runner comes back later with the reply slip and hands it to whoever asked to be told. Angular's runner is a service called **`HttpClient`**, and it is the subject of the next section.

```diagram
{
  "figure": "17.3",
  "type": "timeline",
  "width": 520,
  "caption": "Between sending the request and receiving the answer, the page's one thread is free: about 3.6 ms here, six weeks on the one-second-per-call scale.",
  "look": "Look at the long empty stretch on the page's row: nothing waits. The page draws \"Loading accounts…\" and stays clickable, and the answer arrives as one call to your code at the end.",
  "axis": "milliseconds (request time measured; the split of the page's row is illustrative)",
  "legend": [ { "role": "frontend", "label": "your page's code" }, { "role": "neutral", "label": "thread free" }, { "role": "backend", "label": "the trip to the server" } ],
  "ticks": [0, 1, 2, 3, 4],
  "markers": [ { "t": 0.3, "label": "sent" }, { "t": 3.6, "label": "answer" } ],
  "rows": [
    { "label": "page thread", "segments": [
      { "from": 0, "to": 0.3, "role": "frontend" },
      { "from": 0.3, "to": 3.6, "label": "free: draws Loading…, handles clicks", "role": "neutral" },
      { "from": 3.6, "to": 4.2, "label": "reply", "role": "frontend" }
    ] },
    { "label": "the request", "segments": [
      { "from": 0.3, "to": 3.6, "label": "GET /api/accounts travelling", "role": "backend", "accent": true }
    ] }
  ]
}
```

:::keyidea A request is a reply that has not arrived yet
A function call returns a value; a request to the server cannot, because the answer is millions of times further away and the page must not stop while it travels. You start the request, hand over the code to run when the reply comes, and carry on.
:::

## The runner and the accounts desk: `HttpClient` and `AccountsApi`

**`HttpClient`** is Angular's service for sending HTTP requests. You give it a method and a path, it builds the request, sends it with the browser's own network functions, turns the JSON reply into JavaScript objects, and hands them back later. Like lesson 16's `AccountsStore`, it is a service the app obtains with `inject()`. Ledger registers it with the app's injector in `app.config.ts`, the app-wide list of providers you met in lesson 16:

```ts apps/ledger-web/src/app/app.config.ts
import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes),
    // One HttpClient for the whole app, backed by the browser's fetch() instead of XMLHttpRequest.
    provideHttpClient(),
  ],
};
```

The new line is `provideHttpClient()`: one `HttpClient` for the whole app. (Since Angular 21 the docs say `HttpClient` is available without this line; Ledger keeps it because lesson 30 adds an option inside it. Older tutorials write `provideHttpClient(withFetch())`; fetch is now the default, so that option is deprecated, and this lesson's check rejects it.)

Who should call `HttpClient`? Not the page. If every component wrote its own URLs, a renamed endpoint would mean hunting strings through every file. Ledger gives all account requests one home, a service called `AccountsApi`. In the branch picture it is the counter's accounts desk: the only desk that knows how account slips are addressed. Components ask the desk for "the list" or "account 2"; the desk fills in the slip and gives it to the runner.

```ts apps/ledger-web/src/app/accounts/accounts-api.ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Account, OpenAccountRequest } from './account';

/**
 * The ONE place the frontend knows about account URLs. Components never touch HttpClient directly;
 * they call these methods and get typed Observables back. (Nothing is sent until someone subscribes.)
 * URLs are relative: in development the dev-server proxy forwards /api → http://localhost:8080.
 */
@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/accounts';

  list(): Observable<Account[]> {
    return this.http.get<Account[]>(this.base);
  }

  get(id: number): Observable<Account> {
    return this.http.get<Account>(`${this.base}/${id}`);
  }

  open(request: OpenAccountRequest): Observable<Account> {
    return this.http.post<Account>(this.base, request);
  }
}
```

Read it against what you know. The decorator above the class and the `inject(HttpClient)` line are lesson 16's way of making a service and asking for another one.

The backquoted text in the second method is a **template string**: `${…}` puts a value into the text, as an f-string does in Python, so asking for account 2 builds the path /api/accounts/2.

The three methods mirror three endpoints from phase 1, the ones you called with curl: the list of accounts, one account by its id, and opening a new account, which sends the request object as the JSON body.

| Method | Request it sends |
|---|---|
| `list()` | `GET /api/accounts` |
| `get(2)` | `GET /api/accounts/2` |
| `open(request)` | `POST /api/accounts`, body: the request as JSON |

The last one needs one new type, the body's shape, which goes into the same file as `Account`:

```ts apps/ledger-web/src/app/accounts/account.ts (added at the end)
/** Body of `POST /api/accounts`. Money is a string here too. */
export interface OpenAccountRequest {
  ownerName: string;
  openingBalance: string;
}
```

Two details carry ideas, and the rest of the file is the standard shape of such a service.

The path in `base` has no host and no port. A path like this is **relative**: the browser sends it to whatever server the page itself came from. Why not write the full address with port 8080, where the server actually is? Because the browser would refuse to hand over the answer. That refusal is the subject of the section after next, and the relative path is half of its solution.

The `<Account[]>` in `get<Account[]>` looks like a guarantee, and it is not one. It is a promise you make to the TypeScript compiler about what the server will send, so that the compiler can check the code that uses the answer.

:::docs https://angular.dev/guide/http/making-requests
"The generic type of request methods is a type assertion about the data returned by the server." … "HttpClient does not verify that the actual return data matches this type."
:::

:::yourturn A renamed field
Someone changes the server so that accounts are sent with a field `owner` instead of `ownerName`, and nobody touches the frontend. (a) Does the Angular app still compile? (b) What does Alice's card from lesson 15 show? (c) Do this lesson's tests notice?
---
(a) Yes. The compiler checks your code against the `Account` interface, which still says `ownerName`; it never sees the server. TypeScript's types are gone by the time the code runs in the browser.

(b) A card with a balance and no name. The card's template reads `account.ownerName`, the object has no such property, the value is `undefined`, and Angular draws `undefined` in a template as an empty string.

(c) No. The tests build their own Alice and Bob objects with `ownerName`, so they check the frontend against the frontend's idea of the server. Catching this kind of drift is the job of the contract, lesson 23's printed slip form, from which lesson 26 generates the `Account` type so that both sides read the same field names.
:::

## What `list()` returns: an Observable

Look at the return type of `list()`. It is not an array of accounts but `Observable<Account[]>`. After the previous two sections you can say why it cannot be an array: the array is six weeks away. An **Observable** is what you get instead, and for this lesson you need four facts about it, no more.

**It is an arrangement, not a value.** Calling `api.list()` returns an Observable at once, and at that moment nothing has been sent. The runner is booked, but has not left. The Network tab of the browser's developer tools is empty. If you know Python generators, this is the same laziness: calling a generator function runs none of its body until someone iterates.

**Subscribing sends it.** The request leaves when some code calls the Observable's `subscribe` method and hands over what to do with the result. That is the moment the runner goes. Every subscription sends a new request; the docs say so plainly: "Subscribing to the same Observable multiple times will trigger multiple backend requests."

**The reply comes back to a function you handed over.** You give `subscribe` an object with up to two functions. The one called next receives the value when it arrives. The one called error runs instead if the request fails: the server could not be reached, or it answered with a 4xx or 5xx status code, lesson 01's "refused" and "broke".

**An `HttpClient` Observable delivers once and then finishes.** One request, one reply, one call to next (or one to error), and then it is over; RxJS calls this "completing". That is why the page below needs no clean-up. Lesson 18 meets an Observable that does not finish by itself, and what to do about it.

Observables come from a library called **RxJS**, which Angular uses for anything that arrives over time. RxJS is large: it has a hundred-odd functions for combining, filtering and timing such streams. You will not learn them here and do not need to; lesson 18 uses a few of them and says what each one is for, and anything else is lookup.

```diagram
{
  "figure": "17.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "An `HttpClient` Observable sends its request only when subscribed, and answers once, later, through `next`.",
  "look": "Look at panel (a): `list()` has returned and there is no arrow to the server. The request in (b) exists only because of `subscribe()`, and in (c) the answer travels back as a call to `next`, not as a return value.",
  "legend": [
    { "role": "frontend", "label": "Angular, in the browser" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "muted", "label": "handed back" }
  ],
  "panels": [
    { "title": "(a) after `const accounts$ = api.list()`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true, "x": 0, "y": 10, "w": 130, "h": 44 },
        { "id": "obs", "label": "Observable<Account[]>", "role": "frontend", "mono": true, "x": 185, "y": 10, "w": 170, "h": 44 },
        { "id": "boot", "label": "Spring Boot :8080", "role": "backend", "x": 390, "y": 10, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "obs", "to": "page", "label": "returned", "style": "muted", "via": [ { "x": 240, "y": 80 }, { "x": 65, "y": 80 } ] }
      ],
      "notes": [ { "x": 0, "y": 100, "w": 520, "text": "Nothing sent: the Network tab is empty." } ]
    } },
    { "title": "(b) after `accounts$.subscribe({ next, error })`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true, "x": 0, "y": 10, "w": 130, "h": 44 },
        { "id": "obs", "label": "Observable<Account[]>", "role": "frontend", "mono": true, "x": 185, "y": 10, "w": 170, "h": 44 },
        { "id": "boot", "label": "Spring Boot :8080", "role": "backend", "x": 390, "y": 10, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "page", "to": "obs", "label": "subscribe()", "mono": true, "via": [ { "x": 65, "y": 80 }, { "x": 240, "y": 80 } ] },
        { "from": "obs", "to": "boot", "label": "GET /api/accounts", "style": "accent", "mono": true, "via": [ { "x": 300, "y": 80 }, { "x": 455, "y": 80 } ] }
      ],
      "notes": [ { "x": 0, "y": 100, "w": 520, "text": "The page keeps drawing and handling clicks." } ]
    } },
    { "title": "(c) about 3.6 ms later", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true, "x": 0, "y": 10, "w": 130, "h": 44 },
        { "id": "obs", "label": "Observable<Account[]>", "role": "frontend", "mono": true, "x": 185, "y": 10, "w": 170, "h": 44 },
        { "id": "boot", "label": "Spring Boot :8080", "role": "backend", "x": 390, "y": 10, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "boot", "to": "obs", "label": "200 + JSON", "mono": true, "via": [ { "x": 455, "y": 80 }, { "x": 300, "y": 80 } ] },
        { "from": "obs", "to": "page", "label": "next([alice, bob])", "style": "accent", "mono": true, "via": [ { "x": 240, "y": 80 }, { "x": 65, "y": 80 } ] }
      ],
      "notes": [ { "x": 0, "y": 100, "w": 520, "text": "The Observable completes; nothing is called again." } ]
    } }
  ]
}
```

(The `$` at the end of `accounts$` is a naming habit for variables that hold an Observable, nothing more.)

:::trap Calling `list()` is not sending a request
A line that reads `this.api.list();` compiles, runs, and does nothing: no request, no error, no warning. It is the most common reason for "my request never shows up in the Network tab". One of this lesson's tests checks exactly that nothing is sent without `subscribe()`. The opposite surprise is just as real: two `subscribe()` calls on the same Observable send two requests; `HttpClient` shares nothing between them and caches nothing.
:::

### The page subscribes when it opens

Now the page. It should ask for the accounts once, as soon as it appears. Angular offers a place for that: if a component has a method called **`ngOnInit`**, Angular calls it once, right after creating the component and setting its inputs, before drawing it for the first time.

Writing `implements OnInit` on the class asks the compiler to check that the method's name is spelled right. Angular has a few such methods that it calls at fixed moments in a component's life; this is the only one Ledger needs for now.

```ts apps/ledger-web/src/app/accounts/accounts-page.ts
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { MoneyPipe } from '../shared/money-pipe';
import { AccountList } from './account-list';
import { AccountsApi } from './accounts-api';
import { AccountsStore } from './accounts-store';

@Component({
  selector: 'ledger-accounts-page',
  imports: [AccountList, MoneyPipe],
  templateUrl: './accounts-page.html',
})
export class AccountsPage implements OnInit {
  /** inject() asks the injector for the one AccountsStore — the same instance every component sees. */
  protected readonly store = inject(AccountsStore);
  private readonly api = inject(AccountsApi);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly selectedId = signal<number | null>(null);

  /** Derived from two signals; re-evaluates if the selection OR the store changes (e.g. a new balance). */
  protected readonly selected = computed(
    () => this.store.accounts().find((account) => account.id === this.selectedId()) ?? null,
  );

  ngOnInit(): void {
    this.loading.set(true);
    // subscribe() is what actually sends the request. HttpClient completes after one response, so there is nothing to unsubscribe.
    this.api.list().subscribe({
      next: (accounts) => {
        this.store.setAccounts(accounts);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load accounts. Is the API running on port 8080?');
        this.loading.set(false);
      },
    });
  }
}
```

Compared with lesson 16 the class gains four things: the desk, obtained with inject as in lesson 16; two signals that describe the waiting, `loading` and `error` (a message, or nothing); and `ngOnInit`. Read `ngOnInit` as the runner story: say we are loading; send the runner; when the accounts come back, hand them to the store and stop loading; if the trip fails, put up a message and stop loading. The page does not keep the accounts itself. They go into the store, lesson 16's display board, and every panel looking at the board redraws.

The template shows the two new signals between the total and the list:

```html apps/ledger-web/src/app/accounts/accounts-page.html (the new lines, after the total)
@if (loading()) {
  <p class="status">Loading accounts…</p>
}
@if (error(); as message) {
  <p class="error" role="alert">{{ message }}</p>
}
```

The second block is lesson 15's `@if` with a name, `message`, for the value it tested, so the message can be printed inside.

And the store loses its demo data: the demo array is deleted, and the store's signal starts as an empty list.

:::worked What the page holds, moment by moment
The page opens with the server running. Trace `loading()`, `error()` and the store from the moment the page is created until the answer arrives. What is on the screen at each step?

**Solution.** Follow the signals; the template only ever draws what they hold.

| Time | What happens | `loading()` | `error()` | `store.accounts()` | On screen |
|---|---|---|---|---|---|
| 0 | the page object is created | `false` | `null` | `[]` | nothing drawn yet |
| 0 | `ngOnInit`: `loading.set(true)`, then `subscribe()` | `true` | `null` | `[]` | "Loading accounts…", no cards |
| 0 to 3.6 ms | the request travels | `true` | `null` | `[]` | unchanged; the page still scrolls and reacts |
| 3.6 ms | `next([alice, bob])` runs | `false` | `null` | Alice, Bob | two cards, total $150.00 |

When we ran it, the page showed two cards and "Total across all accounts: $150.00". Look at the third row: for the whole trip the page waits for nothing, which is the long free stretch in Figure 17.3. In practice the "Loading…" line flashes by too fast to read on your own machine; stop the server and it stays long enough to see, as the last section shows.
:::

:::yourturn How many requests?
Predict how many `GET /api/accounts` requests each version of `ngOnInit` sends. Reason it out; there is no need to run them.

(a) `this.api.list();`

(b) `const accounts$ = this.api.list(); accounts$.subscribe(a => this.store.setAccounts(a)); accounts$.subscribe(a => console.log(a.length));`

(c) `this.api.list().subscribe(a => this.store.setAccounts(a));` written once in `ngOnInit`, with the user opening the accounts page, going to another page, and coming back (lesson 18 makes that possible).
---
(a) Zero. The Observable is built and nobody subscribes, so the runner never leaves.

(b) Two. Storing the Observable in a variable does not store a result; it stores the arrangement. Each `subscribe()` starts its own trip.

(c) Two in total: one each time the page is opened. Leaving the page destroys the component; coming back creates a new one, and Angular calls the new one's `ngOnInit`. This is why lesson 18's account page reads from the store first: what the store already holds shows at once, and the new request only refreshes it.
:::

## The browser refuses to read port 8080's answer

Back to the relative path. Here is what happens with the obvious alternative, the full address of the server, tried from the running page in the browser's developer console (the page was served on port 4298 for this run; on your machine it is 4200):

```terminal
> await fetch('http://localhost:8080/api/accounts')
Uncaught TypeError: Failed to fetch
Access to fetch at 'http://localhost:8080/api/accounts' from origin 'http://localhost:4298' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

(`fetch` is the browser's own function for sending a request; `HttpClient` uses it underneath, and it fails the same way.) The surprising part is on the server's side: the request arrived, and Spring answered 200 with Alice and Bob, exactly as it answers curl. Then the browser looked at the answer and refused to give it to the page.

The rule the browser applied is the **same-origin policy**. A page's **origin** is three things taken together: the scheme (http or https), the host name (localhost) and the port (4200). MDN's definition: "Two URLs have the same origin if the protocol, port (if specified), and host are the same for both."

The policy says a page's code may freely read answers from its own origin, and "cross-origin reads are typically disallowed". The page came from localhost port 4200; the server is localhost port 8080; one number differs, so they are different origins, and the answer is withheld.

**But why would a browser do that to you?** Because of what a browser carries for you. Picture Alice logged in to her bank in one tab. In another tab she opens some unrelated site, and that site's code sends a request to the bank's address. The browser attaches Alice's bank cookies to that request automatically, the bank sees a logged-in Alice and answers with her balances. Without the same-origin policy, the unrelated site's code could read that answer. With it, the request may go out, but the answer stays sealed. The rule protects Alice, and it cannot tell the difference between a malicious site and your own app on a different port.

In the branch picture: the browser only hands Alice reply slips that come back through the door her counter stands at. A reply that arrives from another door is not handed over, even if it is a perfectly good reply.

```diagram
{
  "figure": "17.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "Spring answers both callers the same way; only the browser checks the answer against the page's origin, and it withholds the data from the page.",
  "look": "Look at the two 200 arrows: they carry the same bytes. The crimson box in (b) is the only thing curl does not have, and the dashed arrow after it is where the accounts are lost.",
  "legend": [
    { "role": "frontend", "label": "the browser and the page" },
    { "role": "infra", "label": "command-line tool" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "withheld" }
  ],
  "panels": [
    { "title": "(a) `curl` asks port 8080", "spec": { "type": "boxes",
      "nodes": [
        { "id": "curl", "label": "curl", "sub": "not a browser", "role": "infra", "mono": true, "x": 0, "y": 34, "w": 120, "h": 44 },
        { "id": "boot", "label": "Spring Boot", "sub": ":8080", "role": "backend", "x": 400, "y": 34, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "curl", "to": "boot", "label": "GET /api/accounts", "mono": true, "via": [ { "x": 60, "y": 108 }, { "x": 460, "y": 108 } ] },
        { "from": "boot", "to": "curl", "label": "200, Alice and Bob", "via": [ { "x": 460, "y": 12 }, { "x": 60, "y": 12 } ] }
      ]
    } },
    { "title": "(b) the page from :4200 asks port 8080 directly", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "sub": "origin :4200", "role": "frontend", "mono": true, "x": 0, "y": 34, "w": 120, "h": 44 },
        { "id": "check", "label": "browser", "sub": "same-origin check", "role": "frontend", "accent": true, "x": 200, "y": 34, "w": 120, "h": 44 },
        { "id": "boot", "label": "Spring Boot", "sub": ":8080", "role": "backend", "x": 400, "y": 34, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "page", "to": "boot", "label": "GET :8080/api/accounts", "mono": true, "via": [ { "x": 60, "y": 108 }, { "x": 460, "y": 108 } ] },
        { "from": "boot", "to": "check", "label": "200, same bytes", "via": [ { "x": 460, "y": 12 }, { "x": 260, "y": 12 } ] },
        { "from": "check", "to": "page", "label": "withheld", "style": "dashed" }
      ],
      "notes": [ { "x": 0, "y": 128, "w": 520, "text": "The page sees only `TypeError: Failed to fetch`; the console names the missing header." } ]
    } }
  ]
}
```

The error message names a way out, **CORS** (Cross-Origin Resource Sharing): a server may add a header such as `Access-Control-Allow-Origin: http://localhost:4200` to its answers, which tells the browser "pages from that origin may read me". Ledger's server sends no such header, and this course does not add one. The details of CORS are lookup; what you need to own is the shape of the problem: the server answered, the browser withheld.

:::keyidea The same-origin policy is the browser's rule, not the server's
A page may read answers only from its own origin: same scheme, same host, same port. The server is not asked and does not refuse; it answers, and the browser decides whether the page may see the answer. curl, a test, or another server is not a browser, so the rule does not exist for them.
:::

:::yourturn Same origin or not?
Ledger's page comes from http://localhost:4200. Which of these addresses can `AccountsApi` read without the server sending CORS headers?

| | Address |
|---|---|
| (a) | `http://localhost:4200/api/accounts/2` |
| (b) | `http://127.0.0.1:4200/api/accounts` |
| (c) | `https://localhost:4200/api/accounts` |
| (d) | `http://localhost:8080/api/accounts` |
| (e) | `/notify/statements` |
---
(a) Yes: same scheme, host and port; the path never matters. (b) No: the browser compares host names as text, and 127.0.0.1 is not localhost, even though both reach the same machine. (c) No: the scheme differs, https against http. (d) No: the port differs, which is this section's case. (e) Yes: a relative path goes to the page's own origin, so it means `http://localhost:4200/notify/statements`. Lesson 39 uses that path for Ledger's notifications service.
:::

:::tryit With your assistant: "just enable CORS"
**Predict first.** Ask your assistant: "My Angular app on localhost:4200 gets 'blocked by CORS policy' calling my Spring Boot API on localhost:8080. How do I fix it?" Before reading, predict which of the two fixes it offers first: a CORS setting on the Spring side, or a proxy on the Angular side.

**Where to look.** Most answers lead with a Spring setting (a `@CrossOrigin` annotation or a CORS configuration bean). It works, and it is a reasonable choice for some projects. Judge it against Ledger: in production (lesson 41) Spring Boot serves the pages itself, so page and server share one origin and need no CORS at all. A CORS setting added for development would be a server-side rule that only development needs. The proxy, next section, keeps the difference inside the development tools. A good answer names both options; an answer that names only one has made a choice for you.
:::

## The forwarding desk: the dev-server proxy

So the page may only read answers from port 4200, and the accounts are on port 8080. The way out is to make port 4200 fetch them. The dev server already runs on 4200, and it can be given one rule: "any request whose path starts with `/api`, send on to port 8080, and pass the answer back as your own." A server that forwards requests to another server like this is a **proxy**.

The same-origin policy does not get in the way, because it is a browser rule. When the dev server talks to Spring, that is one server program talking to another; no browser is involved, nothing is withheld. And from the browser's side, the page sent `GET /api/accounts` to its own origin and got an answer from its own origin. There is nothing to refuse.

In the branch picture, the dev server becomes a forwarding desk at the counter's own door. Alice hands her slip in at the door she came in by; the desk sends it to window 8080 and brings back the reply through the same door.

The rule is a small JSON file next to the app, `apps/ledger-web/proxy.conf.json`:

```json apps/ledger-web/proxy.conf.json
{
  "/api": {
    "target": "http://localhost:8080",
    "secure": false
  }
}
```

Read the whole file as "paths starting with `/api` go to port 8080". The last line belongs to https targets (it switches off a certificate check) and changes nothing for a plain http one; treat it as part of the standard shape.

Angular's own docs keep this file in the app's source folder and write the key as `/api/**`; Ledger keeps it at the top of the app's folder with the key `/api`, and both work.

Through the proxy, the same request that the browser refused now succeeds. We asked the dev server (on port 4298 for this run) for the accounts with curl:

```terminal
$ curl -i localhost:4298/api/accounts
HTTP/1.1 200 OK
content-type: application/json

[{"id":1,"ownerName":"Alice","balance":"100.00",…
```

The answer came from the dev server's port, and Spring produced it.

```diagram
{
  "figure": "17.6",
  "type": "boxes",
  "width": 520,
  "caption": "With the proxy, the browser only ever talks to the server it loaded the page from, and that server talks to Spring on the page's behalf.",
  "look": "Look at the crimson arrow, step 2: the only hop that mentions port 8080 is made by the dev server, a program, not by the browser. Neither the page nor `AccountsApi` contains the server's address.",
  "legend": [
    { "role": "frontend", "label": "Angular, in the browser" },
    { "role": "build", "label": "Angular's dev server" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "the answer" }
  ],
  "nodes": [
    { "id": "page", "label": "AccountsApi", "sub": "GET /api/accounts", "role": "frontend", "mono": true, "x": 0, "y": 40, "w": 140, "h": 46 },
    { "id": "dev", "label": "dev server :4200", "sub": "proxy.conf.json", "role": "build", "x": 190, "y": 40, "w": 140, "h": 46 },
    { "id": "boot", "label": "Spring Boot :8080", "sub": "AccountController", "role": "backend", "x": 380, "y": 40, "w": 140, "h": 46 }
  ],
  "edges": [
    { "from": "page", "to": "dev", "label": "same origin", "step": 1, "curve": 22 },
    { "from": "dev", "to": "boot", "label": "forwarded", "step": 2, "style": "accent", "curve": 22 },
    { "from": "boot", "to": "dev", "label": "200 JSON", "step": 3, "style": "dashed", "curve": 22 },
    { "from": "dev", "to": "page", "label": "200 JSON", "step": 4, "style": "dashed", "curve": 22 }
  ]
}
```

:::trap The proxy is not part of the app
The proxy exists only inside the development server. When Ledger is built for real (lesson 41) there is no dev server: the build is a folder of static files, and Spring Boot serves them itself from port 8080, so the page and the API share an origin again and `/api` keeps working with no proxy at all. That is the reward for the relative path: the same `AccountsApi` works in both worlds. Also: the dev server reads the proxy file only when it starts. The Angular docs: "To apply changes made to your proxy configuration file, you must restart the ng serve process", which in Ledger means stopping and starting the Nx serve command.
:::

## What `nx serve` did all along: `project.json`

The proxy file alone does nothing; the dev server has to be told to read it. And that brings up a question lesson 01 parked when it showed you the server's folder: what is the `project.json` in it, and what has `npx nx serve ledger-web` been doing since lesson 15?

Lesson 00 placed **Nx** on the map as the tool that looks after the course's folder as a whole, the folder that holds several programs: the Angular app, the Java server, and later the notifications service. Nx calls each of them a **project**, and every project has a file called `project.json` in its folder.

The file is a list of the jobs that can be done to that project, each with a name; Nx calls such a job a **target**. The Angular app's file has targets named build, serve, test and a few more.

So `npx nx serve ledger-web` reads as: find the project called ledger-web, and run its target called serve. Nx is not the thing that serves.

Each target names the tool that does the job, which Nx calls an **executor**, plus the options to give it. For the app's serve target the executor is Angular's dev server from the first section, written `@angular/build:dev-server`. Nx starts it with the options written in the target, and the dev server does the rest.

The Java side shows this most plainly. Open `apps/ledger-api/project.json` and its `serve` target holds a plain command:

```json apps/ledger-api/project.json (the serve target)
"serve": {
  "executor": "nx:run-commands",
  "continuous": true,
  "options": {
    "cwd": "apps/ledger-api",
    "command": "./mvnw -B -ntp -pl ledger-app -am spring-boot:run"
  }
},
```

That is lesson 07's command, run in the server's folder (that is what the line before it says). The two extra flags at the front only make Maven's output quieter and non-interactive; they are lookup.

So `npx nx serve ledger-api`, typed in the course's top folder, starts the server exactly as lesson 07 did by hand. Nx did not replace Maven; it runs Maven. In the branch picture, if Maven is the contractor who fits out the branch, Nx is the site office that keeps the job sheets for every building on the estate and sends the right contractor when you name a building and a job.

That is everything Nx is doing in this lesson: reading a job sheet and starting the named tool. What makes Nx worth having, knowing which projects depend on which and not repeating work whose inputs have not changed, is lesson 32, together with the rest of `project.json`.

```diagram
{
  "figure": "17.7",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "caption": "A `project.json` is a list of named jobs; `nx serve ledger-web` runs the job called `serve`, which starts Angular's dev server with the options written under it.",
  "look": "Look at where the crimson box hangs: under the serve target, beside the executor it configures. Every run of that target receives it. That one line is this lesson's edit.",
  "legend": [ { "role": "build", "label": "Nx configuration" }, { "box": "accent", "label": "your edit" } ],
  "root": { "label": "ledger-web targets", "role": "build", "children": [
    { "label": "build", "sub": "compile", "role": "build", "mono": true },
    { "label": "serve", "sub": "dev server", "role": "build", "mono": true, "children": [
      { "label": "executor", "sub": "dev-server", "role": "build", "mono": true },
      { "label": "options", "sub": "proxyConfig", "role": "build", "mono": true, "accent": true }
    ] },
    { "label": "test", "sub": "specs", "role": "build", "mono": true }
  ] }
}
```

Here is the `serve` target of `apps/ledger-web/project.json` after the edit, your first change to an Nx file. The three new lines are the `options` block:

```json apps/ledger-web/project.json (the serve target)
"serve": {
  "continuous": true,
  "readyWhen": {
    "signal": true
  },
  "executor": "@angular/build:dev-server",
  "defaultConfiguration": "development",
  "options": {
    "proxyConfig": "apps/ledger-web/proxy.conf.json"
  },
  "configurations": {
    "production": {
      "buildTarget": "ledger-web:build:production"
    },
    "development": {
      "buildTarget": "ledger-web:build:development"
    }
  }
},
```

Three things in it are worth owning. `proxyConfig` is the dev server's option for "read this proxy file". Its path starts from the course's top folder, not from the app's folder, because Nx and the tools it starts read these paths from there; this is the mistake you would make by guessing. And it sits under `options`, which every run of the target receives.

The other lines were already there. Two of them tell Nx that this job keeps running rather than finishing. The `configurations` block holds named variants of the options, a development and a production flavour, merged over them when one is chosen. All of that is lookup, and lesson 32 returns to it.

After the edit, Nx can show you what it read. The command `npx nx show project ledger-web --json` prints the whole project as Nx understands it, and under the serve target you find the new option, Nx's own confirmation that it read the line.

:::trap A path in `project.json` is not relative to `project.json`
Writing only the file's name as the `proxyConfig` value looks right, because the two files sit side by side. Nx resolves paths from the workspace's top folder, so the dev server looks for the proxy file there, does not find it, and stops. When we tried it, `nx serve` built the app and then ended with:

```terminal
NX  Proxy configuration file …/proxy.conf.json does not exist.
Task "ledger-web:serve:development" is continuous but exited with code 1
```

The path in the message is the workspace's top folder plus the name you wrote, which is the clue. Every path in this file is written the same way, starting with the app's folder; copy the pattern of the lines around yours.
:::

## When the server is down, the desk answers

There is a consequence of the proxy worth seeing once, because you will meet it the first time you forget to start the backend. Stop Spring Boot, keep the dev server running, and reload the page.

:::worked Pulling the plug
Spring Boot is stopped; the dev server is still running. Trace the page's request from `subscribe()` to the screen. Who sends the answer the page receives?

**Solution.** Follow the request through each program it touches.

| Step | Who | What happens |
|---|---|---|
| 1 | `AccountsPage` | `subscribe()` sends `GET /api/accounts` to its own origin, port 4200 |
| 2 | dev server | the path starts with `/api`, so it tries to connect to port 8080 |
| 3 | operating system | nobody holds port 8080: the connection is refused (`ECONNREFUSED`), lesson 01's "Couldn't connect" |
| 4 | dev server | it still owes the browser an answer, and sends `502 Bad Gateway` as plain text |
| 5 | `HttpClient` | a 5xx status is a failure, so `error` runs and `next` never does |
| 6 | `AccountsPage` | `error` gets the message, `loading` goes back to `false`, the store stays `[]` |

When we ran it, the dev server's terminal printed `http proxy error: /api/accounts … ECONNREFUSED`, and the page showed "Could not load accounts. Is the API running on port 8080?" with no cards. Look at step 4. In lesson 01, with curl talking straight to the server, a stopped server meant no answer at all. Here the page gets an answer, a 502, because the desk in between is up. **502** means "I am a go-between, and the server behind me failed", which tells you to look one step further along.
:::

```diagram
{
  "figure": "17.8",
  "type": "boxes",
  "width": 520,
  "caption": "With Spring Boot stopped, the request still reaches the dev server, and the 502 the page receives comes from the dev server itself.",
  "look": "Look at the crimson answer, step 4: it starts at the dev server, not at Spring. The dashed box on the right never answers anything.",
  "legend": [
    { "role": "frontend", "label": "page (browser)" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "refused" },
    { "box": "dashed", "label": "not running" }
  ],
  "nodes": [
    { "id": "page", "label": "AccountsPage", "sub": "origin :4200", "role": "frontend", "mono": true, "x": 0, "y": 40, "w": 130, "h": 46 },
    { "id": "dev", "label": "dev server :4200", "sub": "proxy", "role": "build", "x": 195, "y": 40, "w": 130, "h": 46 },
    { "id": "boot", "label": "Spring Boot", "sub": "not running", "role": "backend", "dashed": true, "x": 390, "y": 40, "w": 130, "h": 46 }
  ],
  "edges": [
    { "from": "page", "to": "dev", "label": "GET /api/…", "mono": true, "step": 1, "curve": 22 },
    { "from": "dev", "to": "boot", "label": "connect", "style": "dashed", "step": 2, "curve": 22 },
    { "from": "boot", "to": "dev", "label": "refused", "style": "dashed", "step": 3, "curve": 22 },
    { "from": "dev", "to": "page", "label": "502", "style": "accent", "mono": true, "step": 4, "curve": 22 }
  ]
}
```

:::yourturn Which layer is it?
Three learners report "the accounts page is broken". For each, name the program that produced what they see and the first thing to check.

(a) The browser console shows `blocked by CORS policy` for `http://localhost:8080/api/accounts`.

(b) The Network tab shows `GET /api/accounts` answered `502`, and the dev server's terminal prints `ECONNREFUSED`.

(c) The Network tab shows `GET /api/acounts` answered `404` with a JSON body ending `"path":"/api/acounts"`.
---
(a) The browser withheld an answer from another origin. Something in the frontend uses the full address with port 8080 instead of the relative path; look in `AccountsApi` (an assistant's code often does this).

(b) The dev server answered, because it could not reach Spring. Start the backend (`npx nx serve ledger-api`) and check it says `Started LedgerApplication`.

(c) Spring itself answered: the request went through the proxy and reached the server, and the JSON body is Spring's standard "nothing here" from lesson 01. The path is misspelled (`acounts`); the error is in the frontend's URL, and the server is fine. The two 4xx and 5xx readings from lesson 01 still work, as long as you first ask which program wrote the answer.
:::

## Testing without a server

This lesson's checks include two test files that the course added when you started the lesson. They test `AccountsApi` and the page, and they run with no dev server and no Spring Boot. A test that needs port 8080 to be open would test your laptop as much as your code, and it would fail for reasons that have nothing to do with the code.

The trick is a stand-in at the very bottom of the frontend's stack. `HttpClient` hands each request to a part of itself that does the actual network work. In a test, one extra provider replaces that part with a recorder: requests are written down instead of sent.

A second service, **`HttpTestingController`**, lets the test look at what was recorded and answer it by hand. In the branch picture this is a rehearsal with a stand-in at the window: the runner hands the slip to someone who writes it down, and the test writes the reply. Here is one test from the page's test file:

```ts apps/ledger-web/src/app/accounts/accounts-page.lesson-17.spec.ts (one test)
it('shows an error message when the API cannot be reached', async () => {
  const req = http.expectOne({ method: 'GET', url: '/api/accounts' });
  req.flush({ title: 'Internal Server Error', status: 500 }, { status: 500, statusText: 'Internal Server Error' });
  await fixture.whenStable();

  expect(el.querySelector('.error')?.textContent).toMatch(/could not load/i);
  expect(el.querySelectorAll('ledger-account-card')).toHaveLength(0);
});
```

Read it as a story. Before this test runs, the page was created, so its `ngOnInit` subscribed and one request is waiting in the recorder. The first line says "there must be exactly one such request; give it to me". The second answers it, here with a 500.

The third lets Angular redraw, and the last two lines check what Alice would see: the red message, and no cards. After every test the file also checks that no request was unexpected or left unanswered. Lesson 22 explains how such test files are built; the method names are lookup.

```diagram
{
  "figure": "17.9",
  "type": "compare",
  "width": 520,
  "caption": "In a test, everything above the network is the real Ledger code; only the bottom layer is replaced by a recorder that the test answers by hand.",
  "look": "Look at what the right-hand side is missing: no dev server and no Spring Boot. The request stops at the crimson layer and waits for `flush()`.",
  "legend": [ { "role": "frontend", "label": "Angular code" }, { "role": "build", "label": "dev server" }, { "role": "backend", "label": "Spring Boot" }, { "line": "muted", "label": "answer written by the test" } ],
  "left": { "title": "the running app", "spec": { "type": "stack",
    "layers": [
      { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true },
      { "id": "api", "label": "AccountsApi", "role": "frontend", "mono": true },
      { "id": "http", "label": "HttpClient", "sub": "sends with fetch", "role": "frontend", "mono": true },
      { "id": "dev", "label": "dev server", "sub": "proxy", "role": "build" },
      { "id": "boot", "label": "Spring Boot", "sub": ":8080", "role": "backend" }
    ],
    "arrows": [
      { "from": "page", "to": "api", "label": "list()", "mono": true },
      { "from": "api", "to": "http", "label": "get()", "mono": true },
      { "from": "http", "to": "dev", "label": "GET", "mono": true },
      { "from": "dev", "to": "boot", "label": "forwarded" }
    ]
  } },
  "right": { "title": "a lesson-17 test", "spec": { "type": "stack",
    "layers": [
      { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true },
      { "id": "api", "label": "AccountsApi", "role": "frontend", "mono": true },
      { "id": "http", "label": "HttpClient", "sub": "records instead", "role": "frontend", "mono": true },
      { "id": "fake", "label": "HttpTestingController", "sub": "expectOne, flush", "role": "frontend", "mono": true, "accent": true }
    ],
    "arrows": [
      { "from": "page", "to": "api", "label": "list()", "mono": true },
      { "from": "api", "to": "http", "label": "get()", "mono": true },
      { "from": "http", "to": "fake", "label": "recorded", "mono": true },
      { "from": "fake", "to": "http", "label": "flush(…)", "style": "muted", "mono": true }
    ]
  } },
  "verdict": "Same page, same service, same HttpClient; no byte leaves the test."
}
```

The other test file checks `AccountsApi` on its own: that `list()`, `get(2)` and `open(...)` send the right method to the right relative path with the right body, and, in its last test, that calling `list()` without subscribing sends nothing at all, the trap of the Observable section written as a test.

:::tryit Watch the request travel
**Predict first.** Start both servers (step 9 of the task), open the app at port 4200 with the browser's developer tools on the Network tab, and reload. Before looking: how many accounts rows will appear, which port does the row say it went to, and what status? Then stop Spring Boot with Ctrl+C and reload again: what status now, and what does the page show?

**Where to look.** Filter the Network tab by "Fetch/XHR". With both running you should see one accounts request to port 4200 with status 200; port 8080 appears nowhere in the browser, only in the dev server's configuration. With Spring stopped, the same row says 502 and the page shows the red message.

Then start Spring again and try the refused version in the Console tab, by pasting the `fetch` line from the section on the same-origin policy. The console prints the CORS error, and the Network tab shows that the request did go out.
:::

## Your task

:::recipe Connect the accounts page to the server
Work in your copy of Ledger, `practice/`. Press **Start lesson** in the Build tab first: it adds this lesson's two test files next to the accounts code. Run every Nx command from `practice/`, the top folder of the workspace, where file paths below start.

1. See the tests fail. This runs only this lesson's two test files:

   ```bash
   npx nx test ledger-web --include='**/*.lesson-17.spec.ts' --output-style=static
   ```

   (The last option only keeps Nx's output plain, without redrawing lines; it is lookup.) Expect a red build error: `Cannot find module './accounts-api'`. The file the tests are about does not exist yet.

2. Add the body type. At the end of `apps/ledger-web/src/app/accounts/account.ts`, add the interface listed in "The runner and the accounts desk". This describes what opening an account sends.

3. Create the desk. Create `apps/ledger-web/src/app/accounts/accounts-api.ts` with the `AccountsApi` listing from the same section. This is the one place that knows the account URLs.

4. Register the runner. Make `apps/ledger-web/src/app/app.config.ts` match its listing: one new import line at the top and `provideHttpClient()` at the end of the providers list. Do not add the deprecated option inside it; the check rejects it. This gives the whole app one `HttpClient`.

5. Empty the store. In `apps/ledger-web/src/app/accounts/accounts-store.ts`, delete the `DEMO_ACCOUNTS` array and its comment, and change the signal's starting value to an empty list:

   ```ts apps/ledger-web/src/app/accounts/accounts-store.ts (the changed line)
   private readonly _accounts = signal<Account[]>([]);
   ```

   From now on, the store holds whatever the server sent.

6. Load on open. Replace `apps/ledger-web/src/app/accounts/accounts-page.ts` with the listing in "The page subscribes when it opens", and in `accounts-page.html` add the two `@if` blocks right after the line with the total. This sends the request when the page appears and shows the waiting and the failure.

   Optionally, to make the message look like an error, add this to the end of `apps/ledger-web/src/styles.css`:

   ```css apps/ledger-web/src/styles.css (added at the end)
   .error {
     padding: 0.5rem 0.75rem;
     border: 1px solid #c8102e;
     border-radius: 6px;
     background: #ff8a8a;
     color: #15181d;
   }

   .status,
   .hint {
     color: #5a6472;
   }
   ```

7. Run the tests again with the command from step 1. Expect `Test Files 2 passed (2)` and `Tests 6 passed (6)`.

8. Add the proxy. Create `apps/ledger-web/proxy.conf.json` as listed in "The forwarding desk", then add the `options` block with `proxyConfig` to the `serve` target of `apps/ledger-web/project.json`, as in the listing in "What `nx serve` did all along" (mind the comma after the `options` block). Confirm Nx read it:

   ```bash
   npx nx show project ledger-web --json
   ```

   In the long output, find `"serve"` and, under it, `"options":{"proxyConfig":"apps/ledger-web/proxy.conf.json"}`.

9. See it live. In one terminal start the server, and wait for `Started LedgerApplication`:

   ```bash
   npx nx serve ledger-api
   ```

   In a second terminal start the dev server (if one from an earlier lesson is still running, stop it with Ctrl+C first, because it read its settings before your edit):

   ```bash
   npx nx serve ledger-web
   ```

   Open `http://localhost:4200`: two cards, Alice and Bob, and a total of $150.00. Carol is gone, because the server never had her. Then do the Try-it "Watch the request travel" above, and stop both servers with Ctrl+C when you are done.

10. Check your work. Press **Check my work** at the top of the lesson, or run `npm run check -- 17` in the course folder. The checks run this lesson's tests, every web test of the workspace, and a shape check that looks for `provideHttpClient()`, `AccountsApi` with `inject(HttpClient)` and relative paths, and the proxy file wired into the `serve` target.
:::

## Takeaways

1. A request to the server is asynchronous: the answer is millions of times further away than a function's, so `HttpClient` returns an Observable, an arrangement that sends nothing until `subscribe()` and delivers its one reply later to `next`, or a failure to `error`.
2. The browser lets a page read answers only from its own origin (scheme, host and port); the server answers either way and the browser withholds. In development the dev server's proxy forwards `/api` to port 8080, so the page talks only to its own origin and keeps relative paths that will also work in production.
3. `nx serve ledger-web` runs the `serve` target written in `apps/ledger-web/project.json`, which starts Angular's dev server with that target's options; Nx runs the named tool, and paths in its files start from the workspace's top folder.

## Suggested reading

- [Angular — Making HTTP requests](https://angular.dev/guide/http/making-requests): fetching JSON, the type parameter, handling failure; read the part on Observables being "cold", which is this lesson's runner who has not left yet.
- [Angular — Setting up HttpClient](https://angular.dev/guide/http/setup): `provideHttpClient()` and its options; lesson 30 adds one of them.
- [MDN — Same-origin policy](https://developer.mozilla.org/en-US/docs/Web/Security/Same-origin_policy): the definition of an origin with a table of example URLs, the same exercise as "Same origin or not?".
- [Angular CLI — Serving](https://angular.dev/tools/cli/serve): the official proxy section, with the file in `src/` and the key `/api/**`.
- [Angular — Testing HTTP requests](https://angular.dev/guide/http/testing): the methods used in this lesson's tests, to look up when you write such a test yourself.
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): what a target, an executor and its options are; skim it now, read it properly with lesson 32.
