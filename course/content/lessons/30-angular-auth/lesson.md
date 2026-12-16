---
id: "30"
slug: "30-angular-auth"
title: "Angular authentication: login, interceptor, guard"
phase: 5
minutes: 85
concepts:
  - { name: "Angular — Interceptors", url: "https://angular.dev/guide/http/interceptors" }
  - { name: "Angular — Control route access with guards", url: "https://angular.dev/guide/routing/route-guards" }
  - { name: "Angular — CanActivateFn", url: "https://angular.dev/api/router/CanActivateFn" }
  - { name: "Angular — Signal Forms: form submission", url: "https://angular.dev/guide/forms/signals/form-submission" }
  - { name: "Angular — Security", url: "https://angular.dev/best-practices/security" }
  - { name: "MDN — Window.sessionStorage", url: "https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage" }
files:
  - "apps/ledger-web/src/app/auth/auth-store.ts"
  - "apps/ledger-web/src/app/auth/login-page.ts"
  - "apps/ledger-web/src/app/auth/login-page.html"
  - "apps/ledger-web/src/app/auth/login-page.css"
  - "apps/ledger-web/src/app/auth/auth-interceptor.ts"
  - "apps/ledger-web/src/app/auth/auth-guard.ts"
  - "apps/ledger-web/src/app/app.config.ts"
  - "apps/ledger-web/src/app/app.routes.ts"
  - "apps/ledger-web/src/app/app.ts"
  - "apps/ledger-web/src/app/app.html"
  - "apps/ledger-web/src/app/app.css"
prereqs: ["29", "26", "20", "18", "16"]
figures: 6
---

:::questions
1. **The page that never asked.** Logged out, Alice types `/accounts` and lands on `/login?returnUrl=%2Faccounts`. The Network tab shows zero requests to `/api` in between. Who sent her there, and what did it know?
2. **A header nobody writes.** After she logs in, `GET /api/accounts` leaves the browser with `Authorization: Bearer eyJraWQiOiJQazRI…`, a 294-character token. `AccountsPage` and `TransferForm` never mention `Authorization`; the generated `AccountsService` does, in a line that adds nothing. Where does the header come from?
3. **Reload yes, new tab no.** Alice reloads and is still logged in. She opens `/accounts` in a second tab and must log in again. Where is the token kept, and why is that on purpose?

*Write down a guess for each. The answers are a function that returns a URL instead of a page, a function every request passes through, and a storage area that belongs to one tab.*
:::

Lesson 29 locked the API: without a token `GET /api/accounts` answers `401`, and `POST /api/auth/login` with Alice's password answers `{"accessToken":"eyJ…","expiresAt":"…"}`. The Angular app of lessons 15 to 26 sends no token, so since lesson 29 every request fails and the accounts page claims "Could not load accounts. Is the API running on port 8080?" while the API runs fine. One journey is followed throughout: **Alice opens `/accounts` while logged out**. By the end she is sent to a login form, returns to `/accounts` with her name in the top bar, and is sent back to the form whenever the server refuses her token. Figure 30.1 shows the whole journey; each section explains one arrow.

```diagram
{
  "figure": "30.1",
  "caption": "Logging in is six hand-offs between four small pieces of the frontend and two endpoints of the API, and only one piece ever touches the `Authorization` header.",
  "look": "Look at step 5, the only crimson arrow. The interceptor is the one place the token leaves the browser; the login page and the store never send it, and `AccountsPage` never sees it. Step 6 closes the loop: a 401 sends Alice back to the guard of step 1.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular (ledger-web)" },
    { "role": "backend", "label": "Spring Boot (ledger-api)" },
    { "line": "dashed", "label": "answer, or later" }
  ],
  "actors": [
    { "id": "guard", "label": "authGuard", "sub": "every route", "role": "frontend", "mono": true },
    { "id": "login", "label": "LoginPage", "sub": "Signal Form", "role": "frontend", "mono": true },
    { "id": "store", "label": "AuthStore", "sub": "signal + storage", "role": "frontend", "mono": true },
    { "id": "icp", "label": "interceptor", "sub": "authInterceptor", "role": "frontend" },
    { "id": "api", "label": "Spring Boot", "sub": ":8080", "role": "backend" }
  ],
  "messages": [
    { "from": "guard", "to": "login", "label": "no token: UrlTree", "step": 1 },
    { "from": "login", "to": "api", "label": "POST /api/auth/login", "mono": true, "step": 2 },
    { "from": "api", "to": "login", "label": "200 accessToken", "mono": true, "style": "dashed" },
    { "from": "login", "to": "store", "label": "setToken(…)", "mono": true, "step": 3 },
    { "from": "icp", "to": "store", "label": "token()", "mono": true, "step": 4 },
    { "from": "icp", "to": "api", "label": "Bearer eyJ…", "mono": true, "style": "accent", "step": 5 },
    { "from": "api", "to": "icp", "label": "200", "mono": true, "style": "dashed" },
    { "from": "api", "to": "icp", "label": "401", "mono": true, "style": "dashed", "step": 6 },
    { "from": "icp", "to": "store", "label": "logout()", "mono": true },
    { "from": "icp", "to": "guard", "label": "navigate to /login", "style": "dashed" }
  ],
  "notes": [ { "over": ["login", "api"], "after": 6, "text": "later: the token expires" } ]
}
```

## The token needs one home that the whole app can read

Four parts of the app care about the token: the login page writes it, the interceptor sends it, the guard asks whether there is one, and the top bar shows whose it is. Lesson 16's `AccountsStore` solved this shape of problem with a root-provided signal; `auth/auth-store.ts` does the same:

```ts
import { Injectable, computed, signal } from '@angular/core';

const STORAGE_KEY = 'ledger.token';

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);          // what this tab saved before a reload
  } catch {
    return null; // no Web Storage (SSR, locked-down browser): start logged out
  }
}

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly _token = signal<string | null>(readStoredToken());

  readonly token = this._token.asReadonly();                         // the interceptor reads this
  readonly isAuthenticated = computed(() => this._token() !== null); // the guard and the top bar read this

  /** The `sub` claim, for the nav bar. Null when logged out or when the token is not readable. */
  readonly username = computed(() => {
    const token = this._token();
    const sub = token ? decodePayload(token)?.['sub'] : null;
    return typeof sub === 'string' ? sub : null;
  });

  setToken(token: string): void {
    try {
      sessionStorage.setItem(STORAGE_KEY, token);        // survive a reload
    } catch {
      // storage unavailable: keep it in memory only
    }
    this._token.set(token);
  }

  logout(): void {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // nothing stored
    }
    this._token.set(null);
  }
}
```

(Excerpt: `decodePayload`, below, sits before the class.) **`sessionStorage`** is a small key-value store the browser keeps per tab and per origin. A reload throws away every JavaScript object, the signal included, so the store mirrors each write there and reads it back once, at construction.

:::keyidea One signal, one mirror
`AuthStore` is the teller's badge drawer. The signal is the badge on the counter that everyone in the branch can see; `sessionStorage` is the drawer it goes into when the lights flicker (a reload). Only `setToken` and `logout` put a badge in or take one out, and they always change both places together.
:::

```diagram
{
  "figure": "30.2",
  "caption": "The signal and its `sessionStorage` mirror change together, so the only moment they disagree is the instant a reload has wiped the signal and the constructor has not yet read the mirror back.",
  "look": "Look at panel (c): the reload changed nothing that matters. The crimson box in (b) is the only write the login makes; (c)'s crimson arrow is that same value read back, and (d) is `logout()` clearing both.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [
    { "role": "frontend", "label": "AuthStore signal (JavaScript heap)" },
    { "role": "infra", "label": "sessionStorage (this tab)" },
    { "box": "dashed", "label": "empty" }
  ],
  "panels": [
    { "title": "(a) new tab, before login", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: null", "role": "frontend", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: (absent)", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 62, "w": 230, "h": 36 } ] } },
    { "title": "(b) after `setToken(token)`", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: \"eyJraWQi…\"", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: \"eyJraWQi…\"", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 62, "w": 230, "h": 36 } ],
      "edges": [ { "from": "sig", "to": "ss", "label": "setItem", "mono": true } ] } },
    { "title": "(c) after a reload", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: \"eyJraWQi…\"", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: \"eyJraWQi…\"", "role": "infra", "mono": true, "x": 0, "y": 62, "w": 230, "h": 36 } ],
      "edges": [ { "from": "ss", "to": "sig", "label": "getItem, once", "style": "accent" } ] } },
    { "title": "(d) after `logout()` or a 401", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: null", "role": "frontend", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: (absent)", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 62, "w": 230, "h": 36 } ],
      "edges": [ { "from": "sig", "to": "ss", "label": "removeItem", "mono": true, "style": "accent" } ] } }
  ]
}
```

A **JWT** (lesson 29) is a bearer token: whoever holds the string can use it. Where it lives is a real decision:

| Where the token lives | Survives a reload | Shared with other tabs | Usable by a script injected into the page |
|---|---|---|---|
| a field in memory only | no | no | yes |
| `sessionStorage` (Ledger) | yes | no | yes |
| `localStorage` | yes | yes | yes |
| an `HttpOnly` cookie | yes | yes | cannot be read, but the browser sends it by itself, so CSRF protection must return |

MDN is precise about the middle row: "A page session lasts as long as the tab or the browser is open, and survives over page reloads and restores", and "Opening a page in a new tab or window creates a new session". That is question 3. The last column is the same for three rows because a script smuggled in through a **cross-site scripting (XSS)** hole runs with all of the page's powers; keeping such scripts out is what Angular's sanitising is for ("Angular treats all values as untrusted by default"). The cookie row would undo lesson 28, which switched CSRF protection off because Ledger has no such cookie.

The top bar's name comes from the token's middle segment, base64url-encoded JSON:

```ts
/** The JWT payload is base64url JSON. Anyone can READ it; only the server can VERIFY it — so we only use it for display. */
function decodePayload(token: string): Record<string, unknown> | null {
  try {
    const payload = token.split('.')[1] ?? '';
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
    return JSON.parse(atob(base64)) as Record<string, unknown>;   // atob: the browser's base64 decoder
  } catch {
    return null;
  }
}
```

Checked: the token Alice received while this lesson was written decodes to `{"iss":"ledger","sub":"alice","exp":1797100789,"iat":1797097189,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}`, so `username()` is `"alice"`.

:::trap Reading a token is not verifying it
`decodePayload` would decode a token Alice typed herself with `"sub":"bob"`. The browser holds no key, so it cannot check the signature, and it does not need to: the top bar is a label, not a permission. Spring's `JwtDecoder` verifies the signature and the expiry on every request, before any controller runs.
:::

:::yourturn What the top bar would show
(a) `setToken('abc')` is called. What do `isAuthenticated()` and `username()` return? (b) What does the top bar show? (c) What happens on the next request?

---

(a) `isAuthenticated()` is `true`: it only asks whether the signal is non-null. `'abc'.split('.')[1]` is `undefined`, so the payload is `''`, `atob('')` is `''`, and `JSON.parse('')` throws; `decodePayload` returns `null` and `username()` is `null`. (b) The `@if (auth.isAuthenticated())` branch: an empty name and a Log out button. (c) The interceptor sends `Authorization: Bearer abc`, Spring answers 401, and the interceptor logs the user out. A malformed token survives exactly one request.
:::

## Logging in is a form whose action is a POST

Lesson 26's generator already turned the contract's `Auth` tag into `AuthService`, whose `login({ loginRequest })` posts to `/api/auth/login`. Lesson 20 built the transfer form as a **Signal Form**: a model signal, a schema of rules, and a `submission.action` that runs only when every rule passes and returns server errors instead of throwing. The login page is that recipe with two fields, `auth/login-page.ts`:

```ts
@Component({
  selector: 'ledger-login-page',
  imports: [FormField, FormRoot],
  templateUrl: './login-page.html',
  styleUrl: './login-page.css',
})
export class LoginPage {
  /** `?returnUrl=…` written by authGuard; bound to this input by withComponentInputBinding. */
  readonly returnUrl = input<string>();

  private readonly auth = inject(AuthService); // GENERATED from the contract: POST /api/auth/login
  private readonly store = inject(AuthStore);
  private readonly router = inject(Router);

  protected readonly model = signal<LoginModel>({ ...EMPTY_LOGIN });

  protected readonly loginForm = form(
    this.model,
    (schemaPath) => {
      required(schemaPath.username, { message: 'Enter your username' });
      required(schemaPath.password, { message: 'Enter your password' });
    },
    {
      submission: {
        action: async (field) => {
          const { username, password } = field().value();
          try {
            const token = await firstValueFrom(this.auth.login({ loginRequest: { username, password } }));
            this.store.setToken(token.accessToken);
          } catch (error: unknown) {
            // 401 → the server's ProblemDetail ("Username or password is incorrect.") lands on the form root.
            return { kind: 'server', message: problemMessage(error, 'Login failed. Please try again.') };
          }
          // Only in-app paths: a returnUrl like "https://evil.example" must never win.
          const target = this.returnUrl();
          await this.router.navigateByUrl(target && target.startsWith('/') ? target : '/accounts');
          return;
        },
      },
    },
  );
}
```

(Excerpt: the imports, `LoginModel { username; password }` and the empty `EMPTY_LOGIN` sit above the class.) `returnUrl` is an **input** filled from the query string by `withComponentInputBinding()`, the same switch that binds `:id` since lesson 18. In `login-page.html` the password input is `type="password"` with `autocomplete="current-password"`, and the inputs carry the ids `login-username` and `login-password`, which the course specs use to find them.

:::worked Alice mistypes her password
Alice submits `alice` / `wrong` from `/login?returnUrl=%2Faccounts`. Trace the form, the request and the store.

**Solution.** Follow the submission action.

| Step | What happens | `loginForm().errors()` | `store.token()` | URL |
|---|---|---|---|---|
| 1 | both `required` rules pass, the action starts | `[]` | `null` | `/login?returnUrl=%2Faccounts` |
| 2 | `POST /api/auth/login`, no `Authorization` header | `[]` | `null` | unchanged |
| 3 | `401 application/problem+json` | `[]` | `null` | unchanged |
| 4 | `firstValueFrom` rejects; `catch` returns `{ kind: 'server', message }` | one error | `null` | unchanged |

When we ran it, the log read `-> POST /api/auth/login Authorization=(none)`, then `<- 401` 85 ms later, and "Username or password is incorrect." appeared. Look at the last column: a failed login moves Alice nowhere.
:::

:::yourturn The order of two lines
Swap the action so that `this.router.navigateByUrl(...)` runs before `this.store.setToken(...)`. Alice logs in from `/login?returnUrl=%2Faccounts`. What happens?

---

The navigation to `/accounts` runs `authGuard` first. The store is still empty, so the guard redirects to `/login?returnUrl=%2Faccounts` and Alice stays on the form; the token is stored a moment later, so a second click works. The guard decides with the state at the moment it runs, which is why the token is stored first.
:::

## Every request needs the header, and no component should write it

Every protected request must now carry `Authorization: Bearer <token>`. Adding it in each caller would repeat one line everywhere, and forgetting it once gives a 401 that looks like a server bug. The rule belongs where every request passes.

That place is an **interceptor**, which Angular's docs call "middleware that allows common patterns around retrying, caching, logging, and authentication". It is a function of the request and `next`, the rest of the chain: it returns `next(request)`, possibly with a different request, possibly with operators piped onto the response. In Python terms: a WSGI middleware. `auth/auth-interceptor.ts`:

```ts
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthStore } from './auth-store';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const store = inject(AuthStore);                // interceptors run in an injection context
  const router = inject(Router);

  const token = store.token();
  const authenticated = token ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) }) : req;

  return next(authenticated).pipe(
    catchError((error: unknown) => {
      // A 401 from the login endpoint is a wrong password, not an expired session: let the form show it.
      if (error instanceof HttpErrorResponse && error.status === 401 && !req.url.endsWith('/api/auth/login')) {
        store.logout();
        router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
      }
      return throwError(() => error); // the caller still sees the failure
    }),
  );
};
```

(The file's doc comment is omitted.) `req.clone(...)` is required: "interceptors cannot directly modify" requests, so they "apply mutations by cloning these objects using the `.clone()` operation". `inject()` works because "Interceptors are run in the injection context of the injector which registered them". Registration is one line of `app.config.ts`:

```ts
    provideHttpClient(withInterceptors([authInterceptor])),   // every request passes through authInterceptor
```

(Excerpt: the other providers are unchanged.) The array is ordered; interceptors "are chained together in the order that you've listed them". `withFetch()` stays out, as in lesson 17: fetch is the default and the option is deprecated in Angular 22.

The generated client could have done half of this. Because lesson 29 declared `bearerAuth` in the contract, every protected method of `AccountsService` contains:

```ts
// authentication (bearerAuth) required
localVarHeaders = this.configuration.addCredentialToHeaders('bearerAuth', 'Authorization', localVarHeaders, 'Bearer ');
```

That sets the header only when the client's `Configuration` holds a credential, and `provideApi('')` gives it none. A credential function could supply the token, but it runs inside each service call, where `inject()` cannot reach `AuthStore`, and it only touches requests, while the next section needs responses.

```diagram
{
  "figure": "30.3",
  "caption": "The generated client builds the request, the interceptor is the last Angular code it passes through, and from there on the token is just a header that the proxy forwards and Spring verifies.",
  "look": "Look at what sits above the crimson layer: `AccountsPage` and `AccountsService` are lesson 17 and lesson 26 code, unchanged in this lesson. The header is added below them, so none of them can forget it.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular, in the browser" },
    { "role": "infra", "label": "dev server (Node)" },
    { "role": "backend", "label": "Spring Boot" }
  ],
  "layers": [
    { "id": "page", "label": "AccountsPage", "sub": "calls api.list()", "role": "frontend", "mono": true },
    { "id": "gen", "label": "AccountsService (generated)", "sub": "GET /api/accounts", "role": "frontend", "mono": true },
    { "id": "http", "label": "HttpClient", "sub": "runs the interceptor chain", "role": "frontend", "mono": true },
    { "id": "icp", "label": "authInterceptor", "sub": "clone + Authorization: Bearer …", "role": "frontend", "mono": true, "accent": true },
    { "id": "proxy", "label": "dev-server proxy :4200", "sub": "/api → :8080, headers untouched", "role": "infra" },
    { "id": "rs", "label": "resource server :8080", "sub": "JwtDecoder: signature, expiry", "role": "backend" }
  ],
  "side": [
    { "layer": "page", "text": "never sees the token" },
    { "layer": "icp", "text": "the only writer of the header" },
    { "layer": "rs", "text": "the only judge of it" }
  ]
}
```

:::worked The header on the wire
Alice logs in successfully from `/login?returnUrl=%2Faccounts`. List every `/api` request with its `Authorization` header and status.

**Solution.** We ran the solution in Chromium through Playwright and logged every request (milliseconds since the page opened):

| Time | Request | `Authorization` | Status | Why |
|---|---|---|---|---|
| 1586 | `POST /api/auth/login` | none | 200 | the store was empty when the interceptor ran |
| 1672 | `GET /api/accounts` | `Bearer eyJraWQiOiJQazRIbHFHWUZ…` | 200 | `AccountsPage` loaded after the redirect |

The page then showed Alice's and Bob's cards and $150.00, and the top bar read "alice Log out". (Bob's card on Alice's screen is lesson 31's problem.) Look at the first row: the interceptor runs for the login request too and finds nothing to add.
:::

:::yourturn A second interceptor
You add a `loggingInterceptor` that prints each request's headers and register `withInterceptors([loggingInterceptor, authInterceptor])`. (a) Does the log show `Authorization`? (b) And with the order reversed?

---

(a) No. On the way out interceptors run in the listed order, so `loggingInterceptor` sees the request before `authInterceptor` clones it. (b) Yes: `authInterceptor` passes its clone to `next`, which is now `loggingInterceptor`.
:::

## A 401 means the token is no good, wherever it arrives

Tokens stop working: lesson 29's live for `PT1H`, and any request might be the first to hit the wall. The interceptor sees every response, so its `catchError` branch handles a 401 once: `store.logout()` clears the signal and `sessionStorage` (panel (d) of Figure 30.2), the router goes to `/login` with `router.url`, still the page Alice was on, as `returnUrl`, and the error is rethrown so the caller's own `error` callback runs. Swallowing it would let a caller believe the request succeeded.

When does a token stop working? The decoder allows 60 seconds of **clock skew**, so that a server whose clock lags the issuer's does not reject fresh tokens. We started the backend with `--ledger.security.token-ttl=PT1S`, logged in, and replayed the token:

```text
t=0  200
t=30 200
t=62 401
WWW-Authenticate: Bearer error="invalid_token", error_description="An error occurred while attempting to decode the Jwt: Jwt expired at 2026-12-12T17:41:18Z", ...
```

```diagram
{
  "figure": "30.4",
  "caption": "A token that dies after one second is still accepted for another sixty, because the decoder forgives clock skew, and the first request after that window is the one the interceptor turns into a logout.",
  "look": "Look at the request at t = 30 s: the token had been expired for 29 seconds and Spring still answered 200. The client never decides expiry; it only reacts to the 401 at t = 62 s.",
  "type": "timeline",
  "width": 520,
  "axis": "seconds after login",
  "legend": [
    { "role": "backend", "label": "token accepted" },
    { "role": "failure", "label": "token rejected (401)" }
  ],
  "ticks": [0, 10, 20, 30, 40, 50, 60, 70],
  "rows": [
    { "label": "exp claim", "segments": [ { "from": 0, "to": 1, "label": "", "role": "backend" } ] },
    { "label": "with 60 s skew", "segments": [ { "from": 0, "to": 61, "label": "accepted", "role": "backend" }, { "from": 61, "to": 70, "label": "401", "role": "failure" } ] }
  ],
  "markers": [
    { "t": 0, "label": "200" },
    { "t": 30, "label": "200" },
    { "t": 62, "label": "401 → logout", "accent": true }
  ]
}
```

In the browser we changed four characters of the stored token's signature and reloaded `/accounts`: one `GET /api/accounts` with the forged header, a `401`, and 500 ms later the URL `/login?returnUrl=%2Faccounts` with `sessionStorage` empty. Forged and expired tokens arrive as the same status; the client need not know which.

:::trap A 401 from the login endpoint is not an expired session
A first interceptor usually logs out on every 401. Then a wrong password, also a 401, triggers a navigation to `/login?returnUrl=%2Flogin%3FreturnUrl%3D…` and the "Username or password is incorrect." message is lost. The `!req.url.endsWith('/api/auth/login')` test exists for that endpoint, and a course spec pins it down.
:::

:::tryit Forge a token in your own browser
With both servers running, log in as `alice`, open the developer tools and run `t = sessionStorage.getItem('ledger.token'); sessionStorage.setItem('ledger.token', t.slice(0, -4) + 'AAAA')` in the Console. Reload.

**Predict first.** Does the guard let you onto `/accounts`? What is the final URL?

**Where to look.** The Network tab shows one `GET /api/accounts` with the forged header and a `401`. The guard let you through, because it only checks that a token exists; the server refused it; the interceptor emptied Application → Session Storage and the address bar ends at `/login?returnUrl=%2Faccounts`. Change four characters, not one: the last base64url character of an HS256 signature carries spare bits.
:::

## The guard decides before anything is fetched

The interceptor alone would get a logged-out Alice to the login page, but only after `AccountsPage` had flashed "Loading accounts…" and spent a request on a certain 401. The router can refuse earlier.

A **route guard** is a function the router calls while deciding whether a navigation may finish. A `CanActivateFn` receives the target route and the router state, whose `url` is where the user was heading, and returns `true` or a `UrlTree`, the router's parsed form of a URL. "If any guard returns a UrlTree, the current navigation is cancelled and a new navigation begins to the UrlTree returned from the guard." `auth/auth-guard.ts`:

```ts
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from './auth-store';

export const authGuard: CanActivateFn = (route, state) => {
  if (inject(AuthStore).isAuthenticated()) return true;
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
```

(The doc comment is omitted.) Returning the redirect instead of calling `router.navigate` is what the guide asks: "If you need to redirect the user, return a URLTree or RedirectCommand." For `/accounts/2` the tree serialises to `/login?returnUrl=%2Faccounts%2F2`, slashes percent-encoded because they sit inside a query value. In `app.routes.ts` every route but one gets the guard:

```ts
  // The only unguarded page: you cannot be logged in before you log in.
  { path: 'login', component: LoginPage, title: 'Log in · Ledger' },
  { path: 'accounts', component: AccountsPage, title: 'Accounts · Ledger', canActivate: [authGuard] },
```

(Excerpt: `accounts/:id`, `accounts/:id/transactions`, `transfer` and `**` gain the same `canActivate: [authGuard]`.)

```diagram
{
  "figure": "30.5",
  "caption": "Every route in the table carries the guard except login, the one page a logged-out user must be able to reach.",
  "look": "Look at the wildcard: it is guarded too, so a stranger probing unknown URLs learns nothing, not even that the page does not exist. The redirect route needs no guard because it only forwards to accounts, which has one.",
  "type": "tree",
  "width": 520,
  "direction": "right",
  "legend": [
    { "role": "frontend", "label": "route with canActivate: [authGuard]" },
    { "role": "neutral", "label": "no guard" }
  ],
  "root": { "label": "appRoutes", "role": "neutral", "mono": true, "children": [
    { "label": "'' → accounts", "role": "neutral", "mono": true },
    { "label": "login", "role": "neutral", "mono": true, "accent": true, "sub": "LoginPage" },
    { "label": "accounts", "role": "frontend", "mono": true },
    { "label": "accounts/:id", "role": "frontend", "mono": true },
    { "label": "accounts/:id/transactions", "role": "frontend", "mono": true },
    { "label": "transfer", "role": "frontend", "mono": true },
    { "label": "**", "role": "frontend", "mono": true, "sub": "NotFoundPage" }
  ] }
}
```

:::worked Alice opens /accounts while logged out
Trace the navigation from the address bar to the login form.

**Solution.** Follow the router.

| Step | Router | `authGuard` returns | `/api` requests |
|---|---|---|---|
| 1 | navigation to `/accounts` starts; route `accounts` matches | (runs) | 0 |
| 2 | the store is empty | `UrlTree /login?returnUrl=%2Faccounts` | 0 |
| 3 | navigation cancelled; a new one to `/login` starts; `login` has no guard | (not called) | 0 |
| 4 | `LoginPage` is created with `returnUrl` = `'/accounts'` | | 0 |

When we ran it, the URL was `/login?returnUrl=%2Faccounts`, `sessionStorage` was `{}`, the top bar read "Log in", and the request log was empty. Look at the last column: that is question 1.
:::

:::keyidea The guard is the doorman, the server is the vault
The guard keeps the experience clean. It is not security, because anyone can edit the JavaScript in their own browser. The guide puts it first: "Never rely on client-side guards as the sole source of access control." Ledger's protection is Spring's 401.
:::

:::yourturn Guard the login page too
Someone adds `canActivate: [authGuard]` to the `login` route "for consistency". (a) What happens when logged-out Alice opens `/accounts`? (b) What does the lesson's `auth-shape` check report?

---

(a) The guard redirects to `/login?returnUrl=%2Faccounts`. That navigation matches `login`, whose guard finds no token and redirects to `/login` again, with `returnUrl` now pointing at the login page itself, and so on. No navigation to the form can ever complete, so nobody can log in. (b) It fails with "remove canActivate from the login route".
:::

## The shell shows who is logged in

`App` injects the store as `auth`, and `app.html` swaps the end of the top bar:

```html
@if (auth.isAuthenticated()) {
  <span class="user">{{ auth.username() }}</span>
  <button type="button" class="logout" (click)="logout()">Log out</button>
} @else {
  <a class="user" routerLink="/login">Log in</a>
}
```

`logout()` in `app.ts` calls `this.auth.logout()`, then `this.router.navigateByUrl('/login')`. Both signals are `computed` from the one token, so the bar follows every change (Figure 30.6).

```diagram
{
  "figure": "30.6",
  "caption": "Three pieces write the token and three read it, and every one of them goes through the store's methods and signals, never through sessionStorage directly.",
  "look": "Look at the arrows into `AuthStore`: only LoginPage, the Log out button and the interceptor's 401 branch write. The guard and the top bar only read, which is why they can never get out of step.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "line": "primary", "label": "writes" },
    { "line": "muted", "label": "reads" }
  ],
  "nodes": [
    { "id": "login", "label": "LoginPage", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 130, "h": 40 },
    { "id": "btn", "label": "App: Log out", "role": "frontend", "mono": true, "x": 0, "y": 80, "w": 130, "h": 40 },
    { "id": "icp401", "label": "authInterceptor", "sub": "401 branch", "role": "frontend", "mono": true, "x": 0, "y": 160, "w": 130, "h": 44 },
    { "id": "store", "label": "AuthStore", "sub": "one token signal", "role": "frontend", "mono": true, "accent": true, "x": 195, "y": 70, "w": 130, "h": 60 },
    { "id": "guard", "label": "authGuard", "role": "frontend", "mono": true, "x": 390, "y": 0, "w": 130, "h": 40 },
    { "id": "bar", "label": "app.html", "sub": "top bar", "role": "frontend", "mono": true, "x": 390, "y": 78, "w": 130, "h": 44 },
    { "id": "icpout", "label": "authInterceptor", "sub": "outgoing", "role": "frontend", "mono": true, "x": 390, "y": 160, "w": 130, "h": 44 }
  ],
  "edges": [
    { "from": "login", "to": "store", "label": "setToken" },
    { "from": "btn", "to": "store", "label": "logout" },
    { "from": "icp401", "to": "store", "label": "logout" },
    { "from": "store", "to": "guard", "label": "boolean", "style": "muted" },
    { "from": "store", "to": "bar", "label": "name", "style": "muted" },
    { "from": "store", "to": "icpout", "label": "token", "style": "muted" }
  ]
}
```

:::yourturn Two tabs, one logout
Alice is logged in in tab A, opens tab B, logs in there too, and clicks Log out in tab B. (a) Is tab A logged out? (b) Would it be with `localStorage`?

---

(a) No. Each tab has its own `sessionStorage` and its own `AuthStore` in its own JavaScript heap. Tab A works until its token expires and a request gets a 401. (b) Not immediately either. Tab A's stored copy would disappear, but its signal was read at start-up and keeps the token until a reload or a 401. Keeping tabs in step needs a listener for the browser's `storage` event, which Ledger does not add.
:::

## Your task

:::recipe
1. **See the failure:** `npx nx test ledger-web --include='**/*.lesson-30.spec.ts' --output-style=static` cannot resolve `./auth-store`, `./auth-interceptor`, `./auth-guard` and `./login-page`. The course-owned `app.routes.lesson-18.spec.ts` now logs in first, since every route will be guarded.
2. **Store:** create `apps/ledger-web/src/app/auth/auth-store.ts` with `readStoredToken`, `decodePayload` and `AuthStore` as listed.
3. **Login page:** create `auth/login-page.ts` as listed and `login-page.html`: a `[formRoot]` form, inputs `#login-username` and `#login-password` (`type="password"`) with `[formField]`, a submit button disabled while submitting, and each `loginForm().errors()` entry in a `<p class="error">`.
4. **Interceptor:** create `auth/auth-interceptor.ts`; in `app.config.ts` use `provideHttpClient(withInterceptors([authInterceptor]))`, without `withFetch()`.
5. **Guard:** create `auth/auth-guard.ts`; in `app.routes.ts` add the `login` route after the empty-path redirect and `canActivate: [authGuard]` on `accounts`, `accounts/:id`, `accounts/:id/transactions`, `transfer` and `**`.
6. **Shell:** in `app.ts` add `protected readonly auth = inject(AuthStore)` and `logout()`; add the `@if` block to `app.html` after `<nav>`.
7. Run the step-1 command again, then `npx nx run-many -t test --exclude=ledger-api`.
8. **Try it live:** run `npx nx serve ledger-api` and `npx nx serve ledger-web`, open http://localhost:4200/accounts, log in as `alice` / `password`, reload, open a second tab, then do the Try-it.
9. Press **Check my work**, or run `npm run check -- 30 --repo practice`.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-30.spec.ts' --output-style=static` → `Test Files 3 passed (3)` · `Tests 12 passed (12)`. The checks also run every web project's tests and a shape check of the four files and their wiring.

:::answers
1. The router, through `authGuard`. The guard read one signal, `isAuthenticated()`, found no token, and returned a `UrlTree` for `/login` with `state.url` as `returnUrl`; the router cancelled the navigation and started another. Nothing needed the server, so nothing was sent.
2. From `authInterceptor`, registered once with `provideHttpClient(withInterceptors([authInterceptor]))`. Every `HttpClient` request, the generated services' included, passes through it, and it sends a clone carrying the header. The generated line adds nothing without a configured credential.
3. In `sessionStorage`, mirrored from the `AuthStore` signal. It survives reloads, dies with the tab, and starts empty in every new tab: a token that leaves with the tab, at the price of one login per tab.

*The browser carries the token and reacts to refusals; it never decides whether the token is good.*
:::

## Takeaways

1. Keep the token in one root store: a signal for the running app, mirrored to `sessionStorage` for reloads, with `isAuthenticated` and `username` as `computed` signals. Decoding the payload is for display; only the server verifies.
2. A functional interceptor registered with `withInterceptors` is the one writer of `Authorization: Bearer` and the one place that turns a 401 into logout plus a redirect with `returnUrl`, rethrowing so callers still see the failure.
3. A `CanActivateFn` that returns a `UrlTree` stops a navigation before any component or request exists. It improves the experience and protects nothing; the server's 401 is the protection.

## Suggested reading

- [Angular — Interceptors](https://angular.dev/guide/http/interceptors): order of the chain, and why `clone`.
- [Angular — Control route access with guards](https://angular.dev/guide/routing/route-guards): the critical notice at the top.
- [Angular — CanActivateFn](https://angular.dev/api/router/CanActivateFn): the three outcomes of a guard.
- [Angular — Signal Forms: form submission](https://angular.dev/guide/forms/signals/form-submission): the action contract from lesson 20.
- [Angular — Security](https://angular.dev/best-practices/security): the XSS section behind the storage table.
- [MDN — Window.sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage): the lifetime rules quoted above.
