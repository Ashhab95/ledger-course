---
id: "17"
slug: "17-httpclient-and-proxy"
title: "HttpClient, the dev proxy, and your first project.json edit"
phase: 3
minutes: 70
concepts:
  - { name: "Angular — HTTP client overview", url: "https://angular.dev/guide/http" }
  - { name: "Angular — Setting up HttpClient", url: "https://angular.dev/guide/http/setup" }
  - { name: "Angular — Making HTTP requests", url: "https://angular.dev/guide/http/making-requests" }
  - { name: "Angular — Testing HTTP requests", url: "https://angular.dev/guide/http/testing" }
  - { name: "Angular — RxJS interop (toSignal)", url: "https://angular.dev/ecosystem/rxjs-interop" }
  - { name: "Angular — Component lifecycle (ngOnInit)", url: "https://angular.dev/guide/components/lifecycle" }
  - { name: "Angular CLI — Serving, proxying to a backend server", url: "https://angular.dev/tools/cli/serve" }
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
figures: 8
---

:::questions
1. **A million times slower.** Calling `store.total()` took 0.73 ns; asking Spring Boot for Alice's and Bob's accounts took a median of 3.6 ms. Why can `store.accounts()` return an array while `AccountsApi.list()` cannot?
2. **Same machine, refused.** `curl localhost:8080/api/accounts` prints Alice and Bob. The same URL fetched from the page at `localhost:4200` is "blocked by CORS policy", though Spring answered 200 both times. Who refused, and why does `/api/accounts` work?
3. **The backend is off, yet something answers.** Stop Spring Boot and reload: the request gets `502 text/plain`. Who sent it, and how does it become a red banner?

*Guess first. The first answer is a value that has not arrived yet; the second, a rule the browser applies to itself; the third, a server you did not know you were running.*
:::

At the end of lesson 16 the accounts page drew Alice, Bob and Carol from `DEMO_ACCOUNTS`, an array compiled into the page and handed to `AccountsStore`. The real accounts have existed since phase 1, behind lesson 04's `GET /api/accounts`. The two halves of Ledger have never spoken: the page runs in a browser on port 4200, the API in a JVM on port 8080. After this lesson the page loads the accounts from Spring Boot, shows "Loading accounts…" while it waits and a red banner if the API is down, and has specs that test both without a server (Figure 17.1). One example runs throughout: the page asking for Alice's and Bob's accounts and drawing two cards and $150.00.

```diagram
{
  "figure": "17.1",
  "caption": "Lesson 16's store was filled from an array inside the page; from this lesson it is filled from Spring Boot, through one new service.",
  "look": "Look at the crimson arrow in (b): it is the first arrow in the frontend that leaves the browser. Everything to its left is lesson 16's code with one changed line, and the store's readers do not change at all.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    {
      "role": "frontend",
      "label": "Angular, in the browser"
    },
    {
      "role": "infra",
      "label": "data compiled into the bundle"
    },
    {
      "role": "backend",
      "label": "Spring Boot"
    },
    {
      "box": "dashed",
      "label": "exists, never asked"
    }
  ],
  "panels": [
    {
      "title": "(a) lesson 16: the data ships with the page",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "page",
            "label": "AccountsPage",
            "role": "frontend",
            "mono": true,
            "x": 0,
            "y": 34,
            "w": 130,
            "h": 44
          },
          {
            "id": "store",
            "label": "AccountsStore",
            "role": "frontend",
            "mono": true,
            "x": 195,
            "y": 34,
            "w": 130,
            "h": 44
          },
          {
            "id": "demo",
            "label": "DEMO_ACCOUNTS",
            "sub": "Alice, Bob, Carol",
            "role": "infra",
            "mono": true,
            "x": 380,
            "y": 34,
            "w": 130,
            "h": 44
          },
          {
            "id": "boot",
            "label": "Spring Boot :8080",
            "sub": "Alice, Bob in H2",
            "role": "backend",
            "dashed": true,
            "x": 380,
            "y": 124,
            "w": 130,
            "h": 44
          }
        ],
        "edges": [
          {
            "from": "page",
            "to": "store",
            "label": "reads accounts()",
            "mono": true,
            "via": [
              {
                "x": 65,
                "y": 12
              },
              {
                "x": 260,
                "y": 12
              }
            ]
          },
          {
            "from": "demo",
            "to": "store",
            "label": "initial value",
            "via": [
              {
                "x": 445,
                "y": 100
              },
              {
                "x": 290,
                "y": 100
              }
            ]
          }
        ]
      }
    },
    {
      "title": "(b) lesson 17: the store is filled over HTTP",
      "spec": {
        "type": "boxes",
        "nodes": [
          {
            "id": "page",
            "label": "AccountsPage",
            "role": "frontend",
            "mono": true,
            "x": 0,
            "y": 34,
            "w": 130,
            "h": 44
          },
          {
            "id": "store",
            "label": "AccountsStore",
            "sub": "starts empty: []",
            "role": "frontend",
            "mono": true,
            "x": 195,
            "y": 34,
            "w": 130,
            "h": 44
          },
          {
            "id": "api",
            "label": "AccountsApi",
            "sub": "new",
            "role": "frontend",
            "mono": true,
            "x": 0,
            "y": 124,
            "w": 130,
            "h": 44
          },
          {
            "id": "boot",
            "label": "Spring Boot :8080",
            "sub": "Alice, Bob in H2",
            "role": "backend",
            "x": 380,
            "y": 124,
            "w": 130,
            "h": 44
          }
        ],
        "edges": [
          {
            "from": "page",
            "to": "store",
            "label": "setAccounts(…)",
            "mono": true,
            "via": [
              {
                "x": 65,
                "y": 12
              },
              {
                "x": 260,
                "y": 12
              }
            ]
          },
          {
            "from": "page",
            "to": "api",
            "label": "list().subscribe()",
            "mono": true
          },
          {
            "from": "api",
            "to": "boot",
            "label": "GET /api/accounts ⇄ JSON",
            "style": "accent",
            "dir": "both",
            "mono": true
          }
        ]
      }
    }
  ]
}
```

## The data now lives in another process

The demo array lived in the page's own heap; Alice's real balance sits in H2 inside a Java process, and the browser can only send it an HTTP request and wait. Angular's tool for that is **`HttpClient`**, a service that builds requests, sends them with the browser's `fetch()` API and parses the JSON. It is registered in `app.config.ts`, the app-wide **providers** that lesson 16's injector reads:

```ts
import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes),
    provideHttpClient(),                       // one HttpClient for the whole app (fetch backend)
  ],
};
```

Since Angular 21 "HttpClient is available for injection by default"; Ledger keeps the line because lesson 30 adds `withInterceptors(...)` to it. Older tutorials write `withFetch()` inside it; fetch is now the default and `withFetch` is deprecated.

Who calls `HttpClient`? Not the page: if every component built its own URLs, renaming an endpoint would mean hunting strings. Ledger puts all account URLs in one class, `accounts/accounts-api.ts`:

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { Account, OpenAccountRequest } from './account';

@Injectable({ providedIn: 'root' })
export class AccountsApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/accounts';            // relative: no host, no port

  list(): Observable<Account[]> {
    return this.http.get<Account[]>(this.base);       // GET /api/accounts
  }

  get(id: number): Observable<Account> {
    return this.http.get<Account>(`${this.base}/${id}`);   // GET /api/accounts/2
  }

  open(request: OpenAccountRequest): Observable<Account> {
    return this.http.post<Account>(this.base, request);   // object sent as a JSON body
  }
}
```

`open()` needs one new type in `accounts/account.ts`: `export interface OpenAccountRequest { ownerName: string; openingBalance: string; }`, money as a string both ways.

:::keyidea One door to the backend
`AccountsApi` is the branch's correspondence desk. Tellers never write to head office themselves; they hand the desk a request and receive a typed reply. Only the desk knows the address format, so when phase 4 replaces it with a generated client, one desk changes and no teller notices.
:::

The `<Account[]>` in `get<Account[]>` looks like a guarantee; it is a promise you make to the compiler.

:::docs https://angular.dev/guide/http/making-requests
"The generic type of request methods is a type assertion about the data returned by the server." … "HttpClient does not verify that the actual return data matches this type."
:::

:::yourturn A renamed field
`AccountController` starts sending `owner` instead of `ownerName`, and nobody touches `ledger-web`. (a) Does `npx nx build ledger-web` succeed? (b) What does Alice's `AccountCard` from lesson 15 show? (c) Do this lesson's specs catch it?

---

(a) Yes. TypeScript types are erased before the code runs, and the compiler only sees `Account`, which still declares `ownerName`. (b) The card's `{{ account.ownerName }}` reads a property that does not exist, gets `undefined`, and Angular's interpolation renders `undefined` as an empty string: a card with a balance and no name. (c) No. The specs build their own `alice` and `bob` objects with `ownerName`, so they test the frontend against the frontend's idea of the API. Catching this drift is the job of the shared OpenAPI contract in lessons 23 to 26, which generates the `Account` type from the same file the backend implements.
:::

## Nothing is sent until someone subscribes

`list()` returns an **`Observable<Account[]>`**, not an `Account[]`, and the reason is in the numbers. We measured both calls in Chromium against the running backend; scale them so one function call takes one second (rounding 0.73 ns up to 1 ns):

| Operation | Really | If a function call took 1 second |
|---|---|---|
| call a JS function such as `store.total()` | ~1 ns (measured 0.73 ns) | 1 second |
| `GET /api/accounts` → dev server → Spring Boot → H2 → back | 3.6 ms (median of 50) | about **6 weeks** |
| the same request to a server ~3,000 km away | ~70 ms (typical, not measured) | about 2.2 years |

Look at the middle row: a page that waited would freeze for six weeks on that scale (3.6 ms ÷ 1 ns = 3.6 million seconds, 41.7 days; 70 ms gives 810 days). The answer must arrive later, as an event; the method can only return a description of the work.

An **Observable** (from RxJS) is that description, lazy like a Python generator: `api.list()` sends nothing. Work starts when someone calls **`subscribe()`** with callbacks: `next(value)` for each value, `error(err)` for a failure. An `HttpClient` Observable delivers one value, then **completes**: it will never call `next` again. On failure `err` is an **`HttpErrorResponse`** with the status and body. Figure 17.2 shows the three moments.

:::keyidea A request is a value that has not arrived yet
`api.list()` hands you a filled-in order form, not the goods. Nothing leaves the branch until you post it with `subscribe()`; the courier may come back empty-handed (`error`); and each time you post the same form, a new courier goes out.
:::

```diagram
{
  "figure": "17.2",
  "caption": "An `HttpClient` Observable sends its request only when subscribed, and answers once, later, through `next()`.",
  "look": "Look at panel (a): `list()` has returned and the arrow to Spring is missing. The crimson request in (b) exists only because of `subscribe()`, and in (c) the crimson `next()` is the answer travelling back as a callback, not as a return value.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular, in the browser" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "muted", "label": "value handed back" }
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
      "notes": [ { "x": 0, "y": 100, "w": 520, "text": "No request yet: the Network tab is empty." } ]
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
      "notes": [ { "x": 0, "y": 100, "w": 520, "text": "`loading()` is true; the page keeps drawing and handling clicks." } ]
    } },
    { "title": "(c) about 3.6 ms later", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true, "x": 0, "y": 10, "w": 130, "h": 44 },
        { "id": "obs", "label": "Observable<Account[]>", "role": "frontend", "mono": true, "x": 185, "y": 10, "w": 170, "h": 44 },
        { "id": "boot", "label": "Spring Boot :8080", "role": "backend", "x": 390, "y": 10, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "boot", "to": "obs", "label": "200 JSON", "mono": true, "via": [ { "x": 455, "y": 80 }, { "x": 300, "y": 80 } ] },
        { "from": "obs", "to": "page", "label": "next([alice, bob])", "style": "accent", "mono": true, "via": [ { "x": 240, "y": 80 }, { "x": 65, "y": 80 } ] }
      ],
      "notes": [ { "x": 0, "y": 100, "w": 520, "text": "`next()` calls `store.setAccounts()`; the Observable completes and calls nothing again." } ]
    } }
  ]
}
```

The page posts the form when it starts. **`ngOnInit()`** is a **lifecycle hook**, a method Angular calls once, after setting the component's inputs and before first drawing the template; `implements OnInit` makes the compiler check its name. `accounts-page.ts` gains:

```ts
export class AccountsPage implements OnInit {
  protected readonly store = inject(AccountsStore);
  private readonly api = inject(AccountsApi);

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  // … selectedId and selected unchanged from lesson 16

  ngOnInit(): void {
    this.loading.set(true);
    this.api.list().subscribe({                       // this line sends the request
      next: (accounts) => {
        this.store.setAccounts(accounts);             // the store owns the data, not the page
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

`accounts-page.html` shows the two new signals between the total and the list:

```html
@if (loading()) {
  <p class="status">Loading accounts…</p>
}
@if (error(); as message) {
  <p class="error" role="alert">{{ message }}</p>
}
```

`DEMO_ACCOUNTS` is deleted and the store starts empty, `signal<Account[]>([])`. Carol lived only in that array.

:::worked What the page holds, moment by moment
The page opens with the backend running. Trace `loading()`, `error()` and the store from creation to the response. What is on screen at each step?

**Solution.** Follow the signals; the template only ever draws what they hold.

| Time | Event | `loading()` | `error()` | `store.accounts()` | On screen |
|---|---|---|---|---|---|
| 0 | page constructed | `false` | `null` | `[]` | nothing drawn yet |
| 0 | `ngOnInit`: `loading.set(true)`, `subscribe()` | `true` | `null` | `[]` | "Loading accounts…", no cards |
| 0 → 3.6 ms | request in flight | `true` | `null` | `[]` | unchanged; the page still scrolls and clicks |
| 3.6 ms | `next([alice, bob])` | `false` | `null` | Alice, Bob | two cards, $150.00 |

When we ran it, the page showed two cards and "Total across all accounts: $150.00". Look at the third row: for the whole flight nothing in the page waits, which is the long empty stretch in Figure 17.3.
:::

```diagram
{
  "figure": "17.3",
  "caption": "Between `subscribe()` and the response, the page's thread is free: on this machine the gap is about 3.6 ms, six weeks on the one-second-per-call scale.",
  "look": "Look at the long empty stretch on the main-thread row: the page does not wait. It renders \"Loading accounts…\" and stays clickable, and the answer arrives as one `next()` call at the end.",
  "type": "timeline",
  "width": 520,
  "axis": "milliseconds (request time measured; the main-thread split is illustrative)",
  "legend": [ { "role": "frontend", "label": "page code" }, { "role": "neutral", "label": "thread free" }, { "role": "backend", "label": "proxy + Spring + H2" } ],
  "ticks": [0, 1, 2, 3, 4],
  "markers": [ { "t": 0.3, "label": "request sent" }, { "t": 3.6, "label": "response" } ],
  "rows": [
    { "label": "main thread", "segments": [
      { "from": 0, "to": 0.3, "role": "frontend" },
      { "from": 0.3, "to": 3.6, "label": "free: renders Loading…, handles clicks", "role": "neutral" },
      { "from": 3.6, "to": 4.2, "label": "next()", "role": "frontend", "mono": true }
    ] },
    { "label": "the request", "segments": [
      { "from": 0.3, "to": 3.6, "label": "GET /api/accounts in flight", "role": "backend", "accent": true }
    ] }
  ]
}
```

:::trap Calling list() is not sending a request
`this.api.list();` alone compiles and does nothing; a spec pins that down. Conversely, every `subscribe()` sends a **new** request. A one-shot GET ends itself by completing, so this page needs no cleanup; lesson 18's never-ending stream needs `takeUntilDestroyed()`.
:::

The docs also show `toSignal(this.api.list(), { initialValue: [] })`, which turns an Observable into a signal and "subscribes to the Observable immediately". Ledger keeps the accounts in the shared store instead, where lesson 19's deposit form updates them.

:::yourturn How many requests?
Commit your working page (`git add -A && git commit -m "lesson 17 wip"`), change `AccountsPage` as below (only the lines shown), and count the `GET /api/accounts` rows in the browser's Network tab. Predict first. Revert with `git checkout -- apps/ledger-web/src/app/accounts/accounts-page.ts` before you continue.

```ts
export class AccountsPage implements OnInit {
  protected readonly store = inject(AccountsStore);
  private readonly api = inject(AccountsApi);
  protected readonly preview = toSignal(this.api.list(), { initialValue: [] });  // import from @angular/core/rxjs-interop
  // … loading, error, selectedId and selected stay exactly as they are

  constructor() {
    this.api.list();
  }

  ngOnInit(): void {
    const accounts$ = this.api.list();
    accounts$.subscribe((accounts) => this.store.setAccounts(accounts));
    accounts$.subscribe((accounts) => console.log(accounts.length));
  }
}
```

---

Three. `toSignal` subscribes immediately: one. The bare `this.api.list()` in the constructor builds an Observable nobody subscribes to: zero. `accounts$` is one Observable subscribed twice, and each subscription sends its own request: two. Storing the Observable in a variable does not share its result; HttpClient does no de-duplication or caching. (In this version nothing sets `loading` or `error` any more, so the page never shows the banner; that is one more reason to revert.)
:::

## The browser refuses, and it is right to

A URL with no host resolves against the page's **origin**, the scheme, host and port it came from: the dev server, `http://localhost:4200`, not Spring. The tempting fix is the full address. We tried it from the running page (served on port 4298):

```text
> await fetch('http://localhost:8080/api/accounts')
Uncaught TypeError: Failed to fetch
Access to fetch at 'http://localhost:8080/api/accounts' from origin 'http://localhost:4298' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.
```

Spring did answer: curl with the browser's `Origin` header got `200`, Alice and Bob, and no `Access-Control-*` header. The browser refused afterwards (Figure 17.4). It enforces the **same-origin policy**: a page's JavaScript may read only responses from its own origin, and `:4200` is not `:8080`. Without the rule, any page you visit could read your bank's responses using your cookies. **CORS** (Cross-Origin Resource Sharing) is the server's opt-out: `Access-Control-Allow-Origin: http://localhost:4200` on a response says "that page may read me". Ledger's API sends none, and curl, not being a browser, enforces nothing.

```diagram
{
  "figure": "17.4",
  "caption": "Spring answers both callers identically; only the browser checks the answer against the page's origin, and it withholds the data from the page.",
  "look": "Look at the two 200 arrows: they carry the same bytes. The crimson box in (b) is the only thing curl does not have, and the dashed arrow after it is where the accounts are lost.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "the browser and the page" },
    { "role": "infra", "label": "command-line tool" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "withheld" }
  ],
  "panels": [
    { "title": "(a) `curl` with the header `Origin: http://localhost:4200`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "curl", "label": "curl", "sub": "not a browser", "role": "infra", "mono": true, "x": 0, "y": 34, "w": 120, "h": 44 },
        { "id": "boot", "label": "Spring Boot", "sub": ":8080", "role": "backend", "x": 400, "y": 34, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "curl", "to": "boot", "label": "GET /api/accounts + Origin", "mono": true, "via": [ { "x": 60, "y": 108 }, { "x": 460, "y": 108 } ] },
        { "from": "boot", "to": "curl", "label": "200, no CORS header", "via": [ { "x": 460, "y": 12 }, { "x": 60, "y": 12 } ] }
      ]
    } },
    { "title": "(b) the page at :4200 calls `fetch('http://localhost:8080/api/accounts')`", "spec": { "type": "boxes",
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
      "notes": [ { "x": 0, "y": 128, "w": 520, "text": "The page sees only `TypeError: Failed to fetch`; the Console names the missing `Access-Control-Allow-Origin` header." } ]
    } }
  ]
}
```

:::tryit Ask port 8080 directly
With both servers running, open http://localhost:4200 and, in the developer tools Console, run `await fetch('/api/accounts').then(r => r.status)`, then `await fetch('http://localhost:8080/api/accounts')`.

**Predict first.** Does each request reach Spring? What does the Console print?

**Where to look.** The Network tab: the first is a `200` from `localhost:4200`; the second also reached Spring, yet the Console shows the CORS error and `TypeError: Failed to fetch`.
:::

:::yourturn Same origin or not?
Your page comes from `http://localhost:4200`. Which URLs can `AccountsApi` read without CORS headers? (a) `http://localhost:4200/api/accounts/2` (b) `http://127.0.0.1:4200/api/accounts` (c) `https://localhost:4200/api/accounts` (d) `http://localhost:8080/api/accounts` (e) `/notify/statements`

---

(a) Yes: same scheme, host and port; the path never matters. (b) No: the browser compares host names as strings, and `127.0.0.1` is not `localhost`, even though both reach the same machine. (c) No: the scheme differs (`https` versus `http`). (d) No: the port differs, which is the case this section is about. (e) Yes: a relative URL resolves to the page's own origin, `http://localhost:4200/notify/statements`. Lesson 39 uses that path for Ledger's notifications service.
:::

## A server you were already running: the dev proxy

The browser reads only from `:4200`, where a server has run since lesson 15: the dev server behind `npx nx serve ledger-web`. Give it one rule, "`/api` goes to port 8080", and it becomes a **proxy**: it calls Spring itself and passes the answer back as its own. The same-origin policy is a browser rule; server-to-server calls are not subject to it.

:::keyidea Same origin by construction
The proxy is the branch's internal mail room. Customers only ever deal with the front desk on 4200; anything marked `/api` goes out the back door to head office on 8080 and returns through the same desk. The customer never learns head office exists, so there is nothing for the browser to refuse.
:::

The rule lives in a new file, `apps/ledger-web/proxy.conf.json`:

```json
{
  "/api": {
    "target": "http://localhost:8080",
    "secure": false
  }
}
```

`"/api"` matches every path starting with `/api`; `target` is where to forward; `secure: false` skips TLS certificate checks, irrelevant for plain `http`. Through the proxy, `curl -i localhost:4298/api/accounts` returned `HTTP/1.1 200 OK`, `content-type: application/json`, `[{"id":1,"ownerName":"Alice","balance":"100.00",…`. Figure 17.5 shows the whole path.

```diagram
{
  "figure": "17.5",
  "caption": "The request crosses five layers, and the browser only ever talks to the server it loaded the page from.",
  "look": "Look at the crimson layer: the dev server is the only box that knows port 8080. Neither the component nor the service contains the backend's address, which is why the same code works when lesson 41 serves the app from Spring itself.",
  "type": "stack",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular (in the browser)" }, { "role": "build", "label": "Angular CLI dev server" }, { "role": "backend", "label": "Spring Boot" } ],
  "layers": [
    { "id": "page", "label": "AccountsPage", "sub": "ngOnInit: api.list().subscribe(…)", "role": "frontend", "mono": true },
    { "id": "api", "label": "AccountsApi", "sub": "http.get<Account[]>('/api/accounts')", "role": "frontend", "mono": true },
    { "id": "http", "label": "HttpClient (fetch backend)", "sub": "request to the page's origin, :4200", "role": "frontend" },
    { "id": "proxy", "label": "dev server :4200", "sub": "proxy.conf.json: /api → :8080", "role": "build", "accent": true },
    { "id": "boot", "label": "Spring Boot :8080", "sub": "AccountController, lesson 04", "role": "backend" }
  ],
  "arrows": [
    { "from": "page", "to": "api", "label": "list()", "mono": true },
    { "from": "api", "to": "http", "label": "only on subscribe()", "mono": true },
    { "from": "http", "to": "proxy", "label": "GET /api/accounts", "mono": true },
    { "from": "proxy", "to": "boot", "label": "forwarded" },
    { "from": "boot", "to": "page", "label": "JSON", "style": "muted" }
  ],
  "side": [
    { "layer": "http", "text": "the browser never sees :8080" },
    { "layer": "boot", "text": "unchanged since phase 2" }
  ]
}
```

The dev server learns about the file from Nx's `project.json`, whose **targets** are named tasks such as `build`, `serve` and `test`. A target names an **executor**, the plugin that runs it, here `@angular/build:dev-server`. Its **`options`** apply to every run; its **`configurations`** (`development`, `production`) are named overrides merged over the options, and `defaultConfiguration` picks one when you name none (Figure 17.6). Your first hand edit of Nx configuration:

```jsonc
"serve": {
  "continuous": true,                                  // long-running: Nx does not wait for it to exit
  "readyWhen": { "signal": true },
  "executor": "@angular/build:dev-server",
  "defaultConfiguration": "development",               // plain `nx serve` means serve:development
  "options": {                                         // NEW: applies to every configuration
    "proxyConfig": "apps/ledger-web/proxy.conf.json"   // path from the WORKSPACE root
  },
  "configurations": {
    "production": { "buildTarget": "ledger-web:build:production" },
    "development": { "buildTarget": "ledger-web:build:development" }
  }
},
```

(The comments are for reading only.) After the edit, `npx nx show project ledger-web --json` lists `targets.serve.options` as `{"proxyConfig": "apps/ledger-web/proxy.conf.json"}`.

```diagram
{
  "figure": "17.6",
  "caption": "A target is a small tree: the executor that runs it, options every run gets, and named configurations merged over those options.",
  "look": "Look at where the crimson box hangs: under options, not under either configuration, so both `serve:development` and `serve:production` inherit the proxy.",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "legend": [ { "role": "build", "label": "Nx configuration" }, { "box": "accent", "label": "your edit" } ],
  "root": { "label": "targets.serve", "role": "build", "mono": true, "children": [
    { "label": "executor", "sub": "@angular/build:dev-server", "role": "build", "mono": true },
    { "label": "defaultConfiguration", "sub": "development", "role": "build", "mono": true },
    { "label": "options", "role": "build", "mono": true, "children": [
      { "label": "proxyConfig", "sub": "workspace path", "role": "build", "mono": true, "accent": true }
    ] },
    { "label": "configurations", "role": "build", "mono": true, "children": [
      { "label": "development", "sub": "buildTarget", "role": "build", "mono": true },
      { "label": "production", "sub": "buildTarget", "role": "build", "mono": true }
    ] }
  ] }
}
```

:::yourturn Where the option lives
Commit your work, then move `proxyConfig` from `options` into `configurations.development` only. (a) Does `npx nx serve ledger-web` use the proxy? (b) Does `npx nx run ledger-web:serve:production`? (c) With the dev server running, you fix a typo in `proxy.conf.json` and reload. Does the fix take effect? Revert with `git checkout -- apps/ledger-web/project.json` before you continue.

---

(a) Yes. With no configuration named, `defaultConfiguration` selects `development`, and its options are merged over the target's options, so `proxyConfig` is set. (b) No. The `production` configuration does not set `proxyConfig`, and the target's own `options` no longer do either, so the dev server starts without a proxy and every `/api` request is answered by the dev server itself, which has no such route. That is why the answer key puts it in `options`: Figure 17.6's crimson box applies to every configuration. (c) No. The dev server reads the proxy file when it starts; stop `nx serve` and start it again.
:::

## The proxy can answer when Spring cannot

When Spring is down, the request still reaches the proxy, which is up and must answer something. Figure 17.7 sets this lesson's three situations side by side.

```diagram
{
  "figure": "17.7",
  "caption": "The same three servers in three situations: the browser reads a response only when it comes back through the page's own origin, and the proxy can answer even when Spring cannot.",
  "look": "Look at panel (a): the request reaches Spring and Spring answers 200, yet the data never reaches the page. The only difference in (b) is the crimson hop, made by a server rather than the browser; in (c) the crimson 502 comes from the dev server itself. The badges in (c) are the steps of the worked example below.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "page (browser)" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "refused or withheld" },
    { "box": "dashed", "label": "not on this path / not running" }
  ],
  "panels": [
    { "title": "(a) direct: `fetch('http://localhost:8080/api/accounts')`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "sub": "origin :4200", "role": "frontend", "mono": true, "x": 0, "y": 34, "w": 120, "h": 44 },
        { "id": "dev", "label": "dev server", "sub": ":4200", "role": "build", "dashed": true, "x": 200, "y": 34, "w": 120, "h": 44 },
        { "id": "boot", "label": "Spring Boot", "sub": ":8080", "role": "backend", "x": 400, "y": 34, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "page", "to": "boot", "label": "GET :8080/api/accounts", "mono": true, "via": [ { "x": 60, "y": 108 }, { "x": 460, "y": 108 } ] },
        { "from": "boot", "to": "page", "label": "200, withheld", "style": "dashed", "via": [ { "x": 460, "y": 12 }, { "x": 60, "y": 12 } ] }
      ]
    } },
    { "title": "(b) proxied: `fetch('/api/accounts')`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "sub": "origin :4200", "role": "frontend", "mono": true, "x": 0, "y": 34, "w": 120, "h": 44 },
        { "id": "dev", "label": "dev server", "sub": ":4200 + proxy", "role": "build", "x": 200, "y": 34, "w": 120, "h": 44 },
        { "id": "boot", "label": "Spring Boot", "sub": ":8080", "role": "backend", "x": 400, "y": 34, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "page", "to": "dev", "label": "GET /api/accounts", "mono": true, "via": [ { "x": 60, "y": 108 }, { "x": 230, "y": 108 } ] },
        { "from": "dev", "to": "boot", "label": "forwarded", "style": "accent", "via": [ { "x": 290, "y": 108 }, { "x": 460, "y": 108 } ] },
        { "from": "boot", "to": "page", "label": "200 via :4200", "style": "muted", "via": [ { "x": 460, "y": 12 }, { "x": 60, "y": 12 } ] }
      ]
    } },
    { "title": "(c) backend stopped: `fetch('/api/accounts')`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountsPage", "sub": "origin :4200", "role": "frontend", "mono": true, "x": 0, "y": 34, "w": 120, "h": 44 },
        { "id": "dev", "label": "dev server", "sub": ":4200 + proxy", "role": "build", "x": 200, "y": 34, "w": 120, "h": 44 },
        { "id": "boot", "label": "Spring Boot", "sub": "not running", "role": "backend", "dashed": true, "x": 400, "y": 34, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "page", "to": "dev", "label": "GET /api/accounts", "mono": true, "step": 1, "via": [ { "x": 60, "y": 108 }, { "x": 230, "y": 108 } ] },
        { "from": "dev", "to": "boot", "label": "connect", "style": "dashed", "step": 2, "via": [ { "x": 290, "y": 108 }, { "x": 460, "y": 108 } ] },
        { "from": "boot", "to": "dev", "label": "ECONNREFUSED", "style": "dashed", "mono": true, "step": 3, "via": [ { "x": 460, "y": 12 }, { "x": 290, "y": 12 } ] },
        { "from": "dev", "to": "page", "label": "502 text/plain", "style": "accent", "mono": true, "step": 4, "via": [ { "x": 230, "y": 12 }, { "x": 60, "y": 12 } ] }
      ],
      "notes": [ { "x": 0, "y": 128, "w": 520, "text": "Steps 5–6: `HttpClient` calls `error()`; the page shows the red banner and no cards." } ]
    } }
  ]
}
```

:::worked Pulling the plug
Spring Boot is stopped; the dev server is still running. Trace the page's request from `subscribe()` to the screen. Where does the `502` come from?

**Solution.** Follow the request through each server it touches, as in Figure 17.7(c).

| Step | Who | What happens |
|---|---|---|
| 1 | `AccountsPage` | `subscribe()` sends `GET /api/accounts` to its own origin, `localhost:4200` |
| 2 | dev server | the path starts with `/api`, so it connects to `localhost:8080` |
| 3 | operating system | nothing listens on 8080: the connection is refused (`ECONNREFUSED`) |
| 4 | dev server | it still owes the browser an answer, and sends `502 Bad Gateway`, `text/plain` |
| 5 | `HttpClient` | a non-2xx status is a failure: `error(HttpErrorResponse)` runs, `next` never does |
| 6 | `AccountsPage` | `error` is set, `loading` is cleared; the store stays `[]` |

When we ran it, the dev server logged `http proxy error: /api/accounts … ECONNREFUSED` and the page showed "Could not load accounts. Is the API running on port 8080?" and no cards. Look at step 4: **502** means "I am a gateway, and the server behind me failed".
:::

:::trap proxy.conf.json is not part of the app
The proxy exists only inside `nx serve`. A production build is static files; lesson 41 has Spring Boot serve them, keeping `/api` same-origin. And proxy edits need a restart: "you must restart the `ng serve` process" (here, `nx serve`).
:::

## A fake backend for the specs

A spec that fails because port 8080 is closed tests your laptop, not your code, so Angular replaces the network (Figure 17.8). `provideHttpClientTesting()` swaps `HttpClient`'s backend for a recorder; **`HttpTestingController`** inspects and answers it: `expectOne({ method, url })` asserts exactly one matching request and returns it, `req.flush(body, { status })` answers it, and `verify()` after each test fails on any unexpected or unanswered request. From `accounts-page.lesson-17.spec.ts`:

```ts
it('shows an error message when the API cannot be reached', async () => {
  const req = http.expectOne({ method: 'GET', url: '/api/accounts' });
  req.flush({ title: 'Internal Server Error', status: 500 },
            { status: 500, statusText: 'Internal Server Error' });
  await fixture.whenStable();                         // let Angular redraw

  expect(el.querySelector('.error')?.textContent).toMatch(/could not load/i);
  expect(el.querySelectorAll('ledger-account-card')).toHaveLength(0);
});
```

```diagram
{
  "figure": "17.8",
  "caption": "In a spec, everything above the backend of `HttpClient` is the real Ledger code; only the bottom layer is swapped for a recorder the test answers by hand.",
  "look": "Look at what the right-hand column is missing: there is no dev server and no Spring Boot. The request stops at the crimson layer and waits for `flush()`.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular code" }, { "role": "build", "label": "dev server" }, { "role": "backend", "label": "Spring Boot" }, { "line": "muted", "label": "answer written by the test" } ],
  "left": { "title": "running app", "spec": { "type": "stack",
    "layers": [
      { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true },
      { "id": "api", "label": "AccountsApi", "role": "frontend", "mono": true },
      { "id": "http", "label": "HttpClient", "sub": "fetch backend", "role": "frontend", "mono": true },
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
  "right": { "title": "lesson-17 spec", "spec": { "type": "stack",
    "layers": [
      { "id": "page", "label": "AccountsPage", "role": "frontend", "mono": true },
      { "id": "api", "label": "AccountsApi", "role": "frontend", "mono": true },
      { "id": "http", "label": "HttpClient", "sub": "testing backend", "role": "frontend", "mono": true },
      { "id": "fake", "label": "HttpTestingController", "sub": "expectOne, flush", "role": "frontend", "mono": true, "accent": true }
    ],
    "arrows": [
      { "from": "page", "to": "api", "label": "list()", "mono": true },
      { "from": "api", "to": "http", "label": "get()", "mono": true },
      { "from": "http", "to": "fake", "label": "recorded", "mono": true },
      { "from": "fake", "to": "http", "label": "flush(…)", "style": "muted", "mono": true }
    ]
  } },
  "verdict": "Same component, same service, same HttpClient; no byte leaves the test."
}
```

:::worked A test that is its own backend
Trace that spec. When is the request sent, who answers it, and what would make `verify()` fail?

**Solution.** The `beforeEach` creates the page with `TestBed.createComponent(AccountsPage)` and waits with `fixture.whenStable()`, which runs `ngOnInit`.

| Moment | Test code | Recorder holds | Page state |
|---|---|---|---|
| `beforeEach` | component created, `ngOnInit` runs | one pending `GET /api/accounts` | `loading` true |
| line 2 | `expectOne(...)` | the request is taken out | unchanged |
| line 3 | `flush(..., { status: 500 })` | nothing pending | `error()` runs: banner set, `loading` false |
| line 5 | `whenStable()` | nothing pending | template redrawn |
| `afterEach` | `verify()` | nothing pending: passes | |

No byte left the process. `verify()` would fail on a second request (an extra `subscribe()`) or an unflushed one. When we ran both lesson-17 spec files: `Test Files 2 passed (2)`, `Tests 6 passed (6)`.
:::

`AccountsApi` stays the only door to the account endpoints: lesson 18 calls `get(id)`, lesson 19 adds `deposit()`, lesson 26 swaps its insides for a generated client. The proxy gains a `/notify` rule in lesson 39.

## Your task

:::recipe
1. **See the failure:** `npx nx test ledger-web --include='**/*.lesson-17.spec.ts' --output-style=static` cannot resolve `./accounts-api`.
2. **Type:** append `OpenAccountRequest` to `accounts/account.ts`.
3. **Adapter:** create `accounts/accounts-api.ts` as listed.
4. **Provider:** add `provideHttpClient()` to `app.config.ts`, without `withFetch()` (the check rejects it).
5. **Store:** delete `DEMO_ACCOUNTS`; start with `signal<Account[]>([])`.
6. **Page:** update `accounts-page.ts` and `.html` as listed. Optional styles for `src/styles.css`:
   ```css
   .error { padding: 0.5rem 0.75rem; border: 1px solid #c8102e; border-radius: 6px; background: #ff8a8a; color: #15181d; }
   .status, .hint { color: #5a6472; }
   ```
7. **Proxy:** create `apps/ledger-web/proxy.conf.json` as listed.
8. **Target:** add the `options` block to `targets.serve` in `apps/ledger-web/project.json`; confirm with `npx nx show project ledger-web --json`.
9. Run the step-1 command again.
10. **Try it live.** Terminal 1: `npx nx serve ledger-api`, which runs `./mvnw -B -ntp -pl ledger-app -am spring-boot:run` in `apps/ledger-api` (`-pl` selects the module; `-am`, "also make", builds `ledger-core` first). Wait for `Started LedgerApplication`. Terminal 2: `npx nx serve ledger-web`; open http://localhost:4200 and see Alice, Bob and $150.00. Stop the backend and reload: the red banner.
11. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-17.spec.ts' --output-style=static` → `Test Files 2 passed (2)` · `Tests 6 passed (6)`.
Checked: `./mvnw -B -ntp -pl ledger-app -am spring-boot:run` builds parent, Ledger Core, Ledger App (`[1/3]`…`[3/3]`), runs only the app, and prints `Started LedgerApplication in 1.928 seconds`.

:::answers
1. An HTTP request costs millions of function calls and can fail, so `list()` returns an `Observable`, a description that `subscribe()` sends; the outcome arrives later through `next` or `error`.
2. The browser. Spring answered 200 without `Access-Control-Allow-Origin`, and the same-origin policy forbids the page to read another origin's response. The relative URL goes to the dev server on the page's own origin, whose proxy forwards `/api` to Spring server-to-server.
3. The dev server, whose proxy could not reach 8080. `HttpClient` calls `error` for the `502`, and the page's `error` signal draws the banner.

*The browser only trusts the server it came from, so in development that server has to do the talking.*
:::

## Takeaways

1. `HttpClient` returns a lazy, one-shot `Observable`: nothing is sent until `subscribe()`, every subscription sends again, and the answer arrives later as `next` or `error`.
2. A page may read responses only from its own origin. In development the dev-server proxy, switched on by `proxyConfig` in the `serve` target's `options`, makes `/api` same-origin.
3. Keep URLs in one adapter service with relative paths, and test it with `HttpTestingController` instead of a server.

## Suggested reading

- [Angular — Setting up HttpClient](https://angular.dev/guide/http/setup): fetch as the default backend (`withXhr()` switches back to XMLHttpRequest, so `withFetch()` adds nothing); the features `provideHttpClient()` takes (lesson 30).
- [Angular — Making HTTP requests](https://angular.dev/guide/http/making-requests): fetching JSON and handling failure.
- [Angular — Testing HTTP requests](https://angular.dev/guide/http/testing): `expectOne`, `flush`, `verify`.
- [Angular — RxJS interop](https://angular.dev/ecosystem/rxjs-interop): `toSignal` and `takeUntilDestroyed` (lesson 18).
- [Angular CLI — Serving](https://angular.dev/tools/cli/serve): the proxy file; the docs keep it in `src/` with key `/api/**`, Ledger at the project root with `/api`; both work.
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): targets, executors, options, and how configurations merge over them.
