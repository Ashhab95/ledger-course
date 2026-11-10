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
figures: 2
---

## The one thing to remember

The browser cannot call your Java. It can only send HTTP, so `AccountsApi.list()` does not return accounts: it returns an **Observable**, a request that is sent when someone subscribes and answers later, or fails. In development the browser sends that request to the Angular dev server it loaded the page from, and a **proxy** rule forwards `/api` to Spring Boot on port 8080. You switch that rule on by editing a **target** in `project.json`, your first hand edit of Nx configuration.

:::keyidea
**An HTTP call is not a method call: it is millions of times slower, it can fail, and nothing happens until you subscribe.** Everything in this lesson (Observables, the error banner, the proxy, the fake backend in the specs) exists because of that sentence.
:::

## Questions this lesson answers

- Why does `list()` return an `Observable<Account[]>` instead of an `Account[]`?
- The app is on :4200 and the API on :8080. Why not call `http://localhost:8080/api/accounts` directly?
- What is a target in `project.json`, and where does `proxyConfig` go?
- How can a spec test HTTP code with no server running?

One `GET /api/accounts`, stage by stage:

| Stage | Layer | Section |
|---|---|---|
| `ngOnInit` subscribes to `api.list()` | `AccountsPage` | Observables |
| `http.get<Account[]>('/api/accounts')` builds the request | `AccountsApi` | HttpClient |
| `fetch` sends it to the page's own origin, :4200 | browser | HttpClient |
| the dev server forwards `/api/**` to :8080 | proxy | The dev proxy |
| `AccountController` answers JSON | Spring Boot (lesson 04) | — |
| `next(accounts)` → `store.setAccounts` → render | page + store | Observables |

## HttpClient behind one adapter service

*Question: where should the code that knows URLs live?*

:::intuition
**`AccountsApi` is the branch's correspondence desk.** Tellers never write to head office themselves; they hand the desk a request ("list the accounts") and get a typed reply. Only the desk knows the address format, so when head office changes it (phase 4's generated client), one desk changes and no teller notices.
:::

1. `provideHttpClient(withFetch())` in `app.config.ts` registers **`HttpClient`**, Angular's HTTP service, with the root injector.
2. `AccountsApi` gets it with `inject(HttpClient)`, exactly as the page got the store in lesson 16.
3. Each method returns `this.http.get<T>(url)` or `post<T>(url, body)`. The `<Account[]>` tells TypeScript what the JSON will look like.
4. URLs are **relative** (`/api/accounts`): the browser resolves them against the page's own origin.

```diagram
{
  "figure": "3.7",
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

**`apps/ledger-web/src/app/app.config.ts`**

```ts
import { provideHttpClient, withFetch } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes),
    // One HttpClient for the whole app, backed by the browser's fetch() instead of XMLHttpRequest.
    provideHttpClient(withFetch()),
  ],
};
```

Add the request body type to `accounts/account.ts`, below `Account`:

```ts
/** Body of `POST /api/accounts`. Money is a string here too. */
export interface OpenAccountRequest {
  ownerName: string;
  openingBalance: string;
}
```

**`apps/ledger-web/src/app/accounts/accounts-api.ts`**

```ts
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
    return this.http.get<Account[]>(this.base);          // ← GET /api/accounts
  }

  get(id: number): Observable<Account> {
    return this.http.get<Account>(`${this.base}/${id}`); // ← template literal: GET /api/accounts/2
  }

  open(request: OpenAccountRequest): Observable<Account> {
    return this.http.post<Account>(this.base, request);  // ← the object is sent as a JSON body
  }
}
```

:::docs https://angular.dev/guide/http/making-requests
"The generic type of request methods is a type assertion about the data returned by the server." … "HttpClient does not verify that the actual return data matches this type."
:::

:::gotcha
**`withFetch()` is already the default, and Angular 22 marks it deprecated.** The setup guide says "By default, HttpClient uses the fetch API to make requests" and that HttpClient "is available for injection by default in Angular v21 and later"; the 22.2 typings say `@deprecated withFetch is not required anymore. FetchBackend is the default HttpBackend.` This lesson's check still asks for `provideHttpClient(withFetch())`, so write it; your editor may strike it through. You still need `provideHttpClient(…)` the day you add features such as interceptors (lesson 30).
:::

## Observables: a request that waits for `subscribe()`

*Question: why can't `list()` just return the accounts?*

:::intuition
**`api.list()` hands you a filled-in order form, not the goods.** Nothing leaves the branch until you post it (`subscribe`), the courier may come back empty-handed (`error`), and each time you post the same form, a new courier goes out.
:::

Scale it. Measured in Chromium on this machine against the running backend:

| Operation | Really | If a method call took 1 second |
|---|---|---|
| call a JS function such as `store.total()` | ~1 ns (measured 0.73 ns) | 1 second |
| `GET /api/accounts` → dev proxy → Spring Boot → H2 → back | 3.6 ms (median of 50) | about **6 weeks** |
| the same request to a server ~3,000 km away | ~70 ms (typical, not measured) | about 2.2 years |

The middle row is the whole argument: no page can block for six weeks, so the answer has to arrive *later*, as an event.

:::jargon Observable, subscribe, lifecycle hook
- An **Observable** (from the RxJS library) is a lazy source of values over time. Like calling a Python generator function, calling `api.list()` runs nothing; work starts when someone **subscribes**.
- `subscribe({ next, error })` registers callbacks: `next(value)` for each value, `error(err)` on failure. An HttpClient Observable emits once, then **completes**.
- On failure `err` is an **`HttpErrorResponse`** (status, body, …): HTTP errors like 500 and network errors alike.
- **`ngOnInit()`** is a **lifecycle hook**: Angular calls it once, after setting the component's inputs. `implements OnInit` lets the compiler catch a misspelled name.
:::

```diagram
{
  "figure": "3.8",
  "caption": "Between subscribe() and the response, the page's thread is free: on this machine the gap is about 3.6 ms, six weeks on the one-second-per-call scale.",
  "look": "Look at the long empty stretch on the main-thread row: the page does not wait. It renders \"Loading accounts…\" and stays clickable, and the answer arrives as one next() call at the end.",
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

**`apps/ledger-web/src/app/accounts/accounts-page.ts`**

```ts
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
        this.store.setAccounts(accounts);       // ← the store, not the page, owns the data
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

In `accounts-page.html`, insert between the total and `<ledger-account-list>`:

```html
@if (loading()) {
  <p class="status">Loading accounts…</p>
}
@if (error(); as message) {
  <p class="error" role="alert">{{ message }}</p>
}
```

In `accounts-store.ts`, delete `DEMO_ACCOUNTS`; the store now starts empty, `signal<Account[]>([])`, and the API fills it.

You could skip the store with `toSignal(this.api.list(), { initialValue: [] })`, which "subscribes to the Observable immediately" and unsubscribes when the component is destroyed. Ledger does not: the accounts belong in the shared store, where lesson 19's deposit form updates them.

:::gotcha
**No `subscribe()`, no request.** `this.api.list();` on its own line compiles and does nothing; the spec "sends nothing until someone subscribes" pins that down. The opposite trap: every `subscribe()` sends a **new** request. On cleanup, the docs "strongly recommend" ending subscriptions when the component is destroyed; a one-shot GET ends on its own when it completes, which is what this page relies on. Lesson 18 meets a stream that never completes and uses `takeUntilDestroyed()`.
:::

## The dev proxy, and your first `project.json` edit

*Question: why not call `http://localhost:8080` from the browser directly?*

:::intuition
**The proxy is the branch's internal mail room.** Customers only ever deal with the front desk (:4200). Requests marked `/api` go out the back door to head office (:8080) and come back through the same desk, so the customer never learns head office exists and no security guard asks why a stranger is calling.
:::

:::jargon Origin, same-origin policy, CORS
- An **origin** is scheme + host + port: `http://localhost:4200` and `http://localhost:8080` are different origins.
- The browser's **same-origin policy** lets a page's JavaScript read responses only from its own origin.
- **CORS** (Cross-Origin Resource Sharing) is the opt-out: the *server* sends `Access-Control-Allow-Origin` to say "that page may read me". Ledger's API sends no such header.
:::

What happens, checked live with both servers running:

1. The page (origin :4200) fetches `/api/accounts`, i.e. `http://localhost:4200/api/accounts`: same origin, so no CORS rules apply.
2. The dev server (built on Vite) sees the `/api` prefix in `proxy.conf.json` and opens its own connection to `http://localhost:8080/api/accounts`. Server-to-server traffic has no same-origin policy.
3. Spring answers `200 application/json`; the dev server passes it back unchanged.
4. A direct `fetch('http://localhost:8080/api/accounts')` from the same page fails with `TypeError: Failed to fetch`, and the console says: `Access to fetch at 'http://localhost:8080/api/accounts' from origin 'http://localhost:4298' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header is present on the requested resource.` (port 4298 was this check's dev server).

**`apps/ledger-web/proxy.conf.json`**

```json
{
  "/api": {
    "target": "http://localhost:8080",
    "secure": false
  }
}
```

`"/api"` matches every path starting with `/api`; `target` is where to forward; `secure: false` means "do not insist on a valid TLS certificate", harmless for a plain-`http` target.

Now tell the dev server to use the file. Nx describes each project in a `project.json`:

:::definition Target, executor, options, configurations
- A **target** is a named task of a project (`build`, `serve`, `test`); `npx nx serve ledger-web` runs the `serve` target.
- The **executor** is the plugin that performs it: `@angular/build:dev-server` for `serve`.
- **`options`** are the executor's settings for every run. **`configurations`** are named override sets; `defaultConfiguration` picks one when you name none.
- `npx nx run ledger-web:serve:production` names the configuration explicitly.
:::

**`apps/ledger-web/project.json`** (the `serve` target after your edit)

```jsonc
"serve": {
  "continuous": true,                                        // ← a long-running task: Nx does not wait for it to exit
  "readyWhen": { "signal": true },
  "executor": "@angular/build:dev-server",                   // ← who runs it
  "defaultConfiguration": "development",                     // ← plain `nx serve` means serve:development
  "options": {                                               // ← NEW: applies to every configuration
    "proxyConfig": "apps/ledger-web/proxy.conf.json"         // ← path from the WORKSPACE root
  },
  "configurations": {
    "production": { "buildTarget": "ledger-web:build:production" },
    "development": { "buildTarget": "ledger-web:build:development" }
  }
},
```

(JSON has no comments; the `←` notes are for reading only.)

:::docs https://nx.dev/docs/reference/project-configuration
"When the target runs with a configuration, the options of that configuration are merged over the target options"
:::

:::gotcha
**The proxy exists only inside `nx serve`.** A production build is static files with no server and no proxy; lesson 41 lets Spring serve them, so `/api` is same-origin there too. Two smaller traps: the path is workspace-relative (`apps/ledger-web/proxy.conf.json`, not `proxy.conf.json`), and per the CLI docs "To apply changes made to your proxy configuration file, you must restart the `ng serve` process", which here means stopping and re-running `nx serve`.
:::

## Your task

The specs replace the network with **`HttpTestingController`**: `provideHttpClientTesting()` swaps HttpClient's backend for a fake, `expectOne({ method, url })` asserts exactly one matching request was made, `req.flush(body, { status })` answers it, and `verify()` in `afterEach` fails on any request nobody expected or answered.

:::recipe
1. **See the failure:** `npx nx test ledger-web --include='**/*.lesson-17.spec.ts'` cannot resolve `./accounts-api`.
2. **Types:** append `OpenAccountRequest` to `accounts/account.ts`.
3. **Adapter:** create `accounts/accounts-api.ts` as listed.
4. **Provider:** replace `app.config.ts` with the listing (adds `provideHttpClient(withFetch())`).
5. **Store:** in `accounts-store.ts`, delete the `DEMO_ACCOUNTS` constant and change the field to `private readonly _accounts = signal<Account[]>([]);`.
6. **Page:** replace `accounts-page.ts` with the listing; add the two `@if` blocks to `accounts-page.html` after the total line. Optionally append to `src/styles.css`:
   ```css
   .error { padding: 0.5rem 0.75rem; border: 1px solid #c8102e; border-radius: 6px; background: #ff8a8a; color: #15181d; }
   .status, .hint { color: #5a6472; }
   ```
7. **Proxy:** create `apps/ledger-web/proxy.conf.json` as listed.
8. **Target:** in `apps/ledger-web/project.json`, add `"options": { "proxyConfig": "apps/ledger-web/proxy.conf.json" }` inside `targets.serve`, next to `defaultConfiguration`. Confirm with `npx nx show project ledger-web --json`.
9. Run the step-1 command again.
10. **Try it live.** Terminal 1: `cd apps/ledger-api && ./mvnw -pl ledger-core,ledger-app spring-boot:run` (lesson 07's command). Terminal 2, at the repo root: `npx nx serve ledger-web`, open http://localhost:4200. You see the backend's two seeded accounts, Alice and Bob (Carol lived only in the demo array), and `$150.00`. Stop the backend and reload: the red banner appears.
11. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-17.spec.ts'` → `Test Files 2 passed (2)` · `Tests 6 passed (6)`.
Checked: `npx nx show project ledger-web --json` → `serve.options` is `{"proxyConfig": "apps/ledger-web/proxy.conf.json"}`, `defaultConfiguration` `development`; `npx nx serve` prints `nx run ledger-web:serve:development`.
Checked: through the proxy, `curl -i localhost:4298/api/accounts` → `HTTP/1.1 200 OK`, `content-type: application/json`, `[{"id":1,"ownerName":"Alice","balance":"100.00",…`. Backend stopped → `502 text/plain` from the proxy, and the page shows "Could not load accounts. Is the API running on port 8080?".

What the automated checks verify:

- **Lesson 17 specs pass (accounts-api, accounts-page .lesson-17.spec.ts):** `list()`, `get(2)` and `open()` hit `GET /api/accounts`, `GET /api/accounts/2` and `POST /api/accounts` with the request as body; nothing is sent without `subscribe`; the page requests the list on start, renders two cards and 150.00 after the flush, and shows `.error` "could not load" with no cards after a 500.
- **Every project's tests still pass (npx nx run-many -t test).**
- **HTTP shape: provideHttpClient(withFetch()), AccountsApi with inject(HttpClient), proxy.conf.json wired into the serve target:** the adapter's shape (`providedIn: 'root'`, `inject(HttpClient)`, the three methods, `Observable<Account[]>`, relative `/api/accounts`, no `http://localhost:8080`), `OpenAccountRequest`, the provider, the page calling `.list()`, the proxy rule (`/api` → `http://localhost:8080`, `secure: false`) and `proxyConfig` in the `serve` target with executor `@angular/build:dev-server`.

## Where this fits

`AccountsApi` stays the app's only door to the accounts endpoints: lesson 18 calls `get(id)`, lesson 19 adds `deposit()`, and lesson 26 swaps its insides for the generated client without changing a caller or a spec. The proxy file gains a `/notify` rule for the Express service in lesson 39.

## Answers to the opening questions

- **An HTTP call takes milliseconds and can fail**, so `list()` returns a lazy `Observable`; `subscribe` sends it and `next`/`error` deliver the outcome later.
- **A direct call is cross-origin** and the API sends no `Access-Control-Allow-Origin`, so the browser blocks it. The proxy makes every request same-origin.
- **A target is a named task** with an executor, `options` and `configurations`; `proxyConfig` goes in `targets.serve.options`.
- **`HttpTestingController`** replaces the backend in specs: `expectOne`, `flush`, `verify`.
