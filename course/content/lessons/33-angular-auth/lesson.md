---
id: "33"
slug: "33-angular-auth"
title: "Angular authentication: login, interceptor, guard"
phase: 5
minutes: 100
format: 3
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
prereqs: ["32", "29", "23", "21", "19"]
figures: 8
deferred:
  - { what: "403: the server knows who you are and still says no, and why the interceptor leaves a 403 alone", where: "lesson 34" }
  - { what: "Bob seeing Alice's account on his accounts page", where: "lesson 34" }
  - { what: "moving the login page, the store, the interceptor and the guard into a library of their own", where: "lesson 36" }
  - { what: "guards on routes that load a whole feature lazily, and the guard that acts while routes are matched (`canMatch`)", where: "lesson 37" }
  - { what: "a second interceptor in the chain, which stamps every request with a tracking id", where: "lesson 43" }
---

After lesson 32 the server has a guard at the door. A request without a valid ID card gets `401`, and `POST /api/auth/login` with Alice's password hands her a card: a signed token that says "this is alice until 18:42". The Angular app of phases 3 and 4 knows nothing about any of this. It sends every slip without a card, so since lesson 32 every page fails, and the accounts page claims "Could not load accounts. Is the API running on port 8080?" while the server runs perfectly well. This lesson teaches the counter its side of security. Alice gets a login page; the card she receives is kept somewhere the app can find it again; a clip attaches it to every slip that leaves the counter; the counter reacts sensibly when the server refuses a card; and the lobby signage stops showing desks to someone who has no card at all. After this lesson Ledger works again in the browser, with Alice's name in the top bar.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "http",
  "builtThrough": "33",
  "figure": "33.1",
  "caption": "This lesson works on the hop between the counter and the server: what every request carries, and what the counter does when the answer is a refusal.",
  "look": "Look at the security box just below the crimson one. It was built in lessons 31 and 32 and it does not change here. Everything this lesson adds sits above it, in Alice's browser, and exists to feed it a card it will accept."
}
```

Figure 33.1 is the path of one click again. Lesson 20 built the crimson hop, the slip travelling from the Angular app to the server, and lesson 29 replaced the hand-written slips with ones printed from the contract. The security check below it is the guard at the door from lesson 31. This lesson stays entirely in the browser. Nothing on the server changes, and that is itself a lesson: the frontend cannot make Ledger more secure, it can only cooperate with the security that lives behind the glass.

## The counter's side of security

Go back to the branch for a moment. Since lesson 32 the guard at the door will not let a slip through unless it carries Alice's ID card, and the card is stamped by the bank so the guard can check it without phoning anyone. Lesson 32 also built the place where Alice gets the card: she shows her password once at a special window, and the bank hands her a stamped card with an expiry time on it.

Now look at the same scene from the lobby. Alice stands at the counter, which in Ledger is the Angular app in her browser. For the guard's rule to work, the counter has four jobs:

- **Get the card.** Alice needs a form where she types her name and password, and the counter sends them to the login window.
- **Keep the card.** The card arrives once. The counter must put it somewhere it can find it again for every later slip, and somewhere that survives Alice pressing reload.
- **Attach the card to every slip.** Every request to `/api/...` needs it. If even one page forgets, that page fails with a 401 that looks like a server bug.
- **React when the card is refused.** Cards expire. When the guard sends back "I do not know who you are", the counter should throw the card away and send Alice back to the login form.

There is a fifth, smaller job that is pure courtesy: **do not show desks to someone without a card.** If Alice is not logged in, there is no point drawing the accounts page, sending a request that is certain to be refused, and then sending her to the login form. The counter can check first and go straight to the form.

Each job is one piece of code in this lesson, and Figure 33.2 shows them in the order they act when Alice, logged out, opens the accounts page.

```diagram
{
  "figure": "33.2",
  "caption": "Logging in is six hand-offs between four small pieces of the Angular app and the server, and only one piece ever puts the card on a request.",
  "look": "Look at step 5, the only crimson arrow. The interceptor is the one place the token leaves the browser; the login page and the store never send it, and the accounts page never sees it. Step 6 closes the loop: a 401 sends Alice back to the guard of step 1.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular, in Alice's browser" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "answer, or later" }
  ],
  "actors": [
    { "id": "guard", "label": "route guard", "sub": "the signage", "role": "frontend" },
    { "id": "login", "label": "login page", "sub": "gets the card", "role": "frontend" },
    { "id": "store", "label": "AuthStore", "sub": "keeps the card", "role": "frontend", "mono": true },
    { "id": "icp", "label": "interceptor", "sub": "the clip", "role": "frontend" },
    { "id": "api", "label": "Spring Boot", "sub": ":8080", "role": "backend" }
  ],
  "messages": [
    { "from": "guard", "to": "login", "label": "no card: go to /login", "step": 1 },
    { "from": "login", "to": "api", "label": "POST /api/auth/login", "mono": true, "step": 2 },
    { "from": "api", "to": "login", "label": "200 + token", "style": "dashed" },
    { "from": "login", "to": "store", "label": "keep it", "step": 3 },
    { "from": "icp", "to": "store", "label": "which card?", "step": 4 },
    { "from": "icp", "to": "api", "label": "Bearer eyJ…", "mono": true, "style": "accent", "step": 5 },
    { "from": "api", "to": "icp", "label": "200", "style": "dashed" },
    { "from": "api", "to": "icp", "label": "401", "style": "dashed", "step": 6 },
    { "from": "icp", "to": "store", "label": "throw it away" },
    { "from": "icp", "to": "guard", "label": "back to /login", "style": "dashed" }
  ],
  "notes": [ { "over": ["login", "api"], "after": 6, "text": "later: the card expires" } ]
}
```

Before going through the pieces, one fact sets the tone for all of them. The browser runs on Alice's computer, and lesson 00 said what follows from that: anything the counter does, Alice can change. She can open the browser's developer tools and rewrite the page, or skip the page entirely and send her own requests with `curl`. So none of the code in this lesson protects Ledger. It is the counter cooperating with the guard. The protection is the guard's check of the stamp on every request, on the server, where Alice cannot reach. Keep that in mind and the design choices below stop looking arbitrary: the counter is allowed to be simple because it is not the last line of defence.

## Getting the card: a login page

The login window already exists on the server. Lesson 32 put `POST /api/auth/login` into the contract, and the print shop of lesson 29 printed the slip pad for it automatically: the generated client now contains an **`AuthService`** with a `login` method, next to the services for accounts and transfers you already use. The counter only needs a page with a form.

You built a form of exactly this kind in lesson 23: the transfer form, a Signal Form with a model signal, a few rules, and a submission action that runs only when every rule passes. The login page is the same recipe with two fields, username and password, each with one rule, "required". Here is the part that matters, the submission action:

```ts apps/ledger-web/src/app/auth/login-page.ts (the submission action, excerpt)
action: async (field) => {
  const { username, password } = field().value();
  try {
    const token = await firstValueFrom(this.auth.login({ loginRequest: { username, password } }));  // the login window
    this.store.setToken(token.accessToken);                       // keep the card
  } catch (error: unknown) {
    return { kind: 'server', message: problemMessage(error, 'Login failed. Please try again.') };  // show the refusal
  }
  const target = this.returnUrl();                                // where Alice was heading
  await this.router.navigateByUrl(target && target.startsWith('/') ? target : '/accounts');
  return;
},
```

Read it as four steps.

1. The action takes the two values from the form and sends them through the generated `AuthService`. The `firstValueFrom(...)` around the call is lesson 23's way of waiting for a one-reply Observable with `await`.
2. If the server answers 200, the token goes into the store, which is the next section's subject.
3. If the server refuses, the action returns the server's rejection slip as a form error, so "Username or password is incorrect." appears under the form. The helper that pulls the sentence out of the problem document is lesson 22's.
4. Last, the page sends Alice on to wherever she was heading when she was stopped. The guard records that in the address as a query parameter, `returnUrl`; a later section shows how.

Two details in that last step are deliberate. The page checks that the return address starts with `/`, so a doctored link whose return address names another website cannot send Alice off there after she logs in. And the order of the two writes matters: the card is stored first, the navigation happens second. A Your turn below asks you to swap them.

:::worked Alice mistypes her password
Alice is on `/login?returnUrl=%2Faccounts` and submits `alice` with the password `wrong`. Trace the form, the request and the store.

**Solution.** Follow the submission action.

| Step | What happens | Form error shown | Card in the store | Address |
|---|---|---|---|---|
| 1 | both "required" rules pass, the action starts | none | none | `/login?returnUrl=%2Faccounts` |
| 2 | `POST /api/auth/login` leaves, with no card on it | none | none | unchanged |
| 3 | the server answers `401` with a problem document | none | none | unchanged |
| 4 | the `catch` block returns the server's message as a form error | "Username or password is incorrect." | none | unchanged |

When we ran it, the request log read `-> POST /api/auth/login Authorization=(none)`, then `<- 401` 85 ms later, and the message appeared under the form. Look at the last column: a failed login moves Alice nowhere. (The `%2F` in the address is `/` written in the way addresses require inside a query value; the browser decodes it back.)
:::

The rest of the login page is the template of lesson 23's kind: two inputs, a button that is disabled while the request is in flight, and the errors underneath. The password input has `type="password"` so the browser hides what is typed. The full files are in Your task.

## Keeping the card: one store, and a copy that survives a reload

The card arrives once, at login. Four parts of the app need it afterwards: the clip that attaches it to every request, the signage that asks "is there a card at all?", the top bar that shows whose card it is, and the logout button that throws it away. You met this shape of problem in lesson 19: several panels of the counter need the same piece of state, so it lives in one service provided for the whole app, and the panels read its signals. Ledger's is called **`AuthStore`**:

```ts apps/ledger-web/src/app/auth/auth-store.ts (the class, excerpt)
@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly _token = signal<string | null>(readStoredToken());  // the card, or null

  readonly token = this._token.asReadonly();                            // the clip reads this
  readonly isAuthenticated = computed(() => this._token() !== null);   // the signage and the top bar read this
  readonly username = computed(() => /* the name written on the card, for the top bar */);

  setToken(token: string): void { /* save a copy in sessionStorage, then set the signal */ }
  logout(): void { /* remove the copy, then set the signal to null */ }
}
```

The signal is the display board of lesson 19: one value, and everything that reads it updates when it changes. `isAuthenticated` is a `computed` signal that only asks "is there a card?".

That alone would lose the card on every reload. A reload throws away every JavaScript object in the page, the store and its signal included, and Angular starts again from scratch. So the store keeps a copy of the card outside the page, in a small storage area the browser provides, and reads it back once when it is created after a reload. Picture Alice putting her card into her coat pocket whenever she steps away from the counter: when she comes back (the reload), she takes it out again. `setToken` and `logout` always change both places together, so the signal and the pocket never disagree for longer than it takes the store to start.

```diagram
{
  "figure": "33.3",
  "caption": "The signal and its copy in sessionStorage change together, so a reload, which wipes the signal, loses nothing.",
  "look": "Look at panel (c): after the reload the signal is filled again from the stored copy, read once when the store is created. Panel (d) is logout, or a refused card, clearing both places.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [
    { "role": "frontend", "label": "AuthStore signal (in the page)" },
    { "role": "infra", "label": "sessionStorage (this tab)" },
    { "box": "dashed", "label": "empty" }
  ],
  "panels": [
    { "title": "(a) new tab, before login", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: null", "role": "frontend", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: (absent)", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 62, "w": 230, "h": 36 } ] } },
    { "title": "(b) after setToken(token)", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: \"eyJraWQi…\"", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: \"eyJraWQi…\"", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 62, "w": 230, "h": 36 } ],
      "edges": [ { "from": "sig", "to": "ss", "label": "copy saved", "mono": true } ] } },
    { "title": "(c) after a reload", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: \"eyJraWQi…\"", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: \"eyJraWQi…\"", "role": "infra", "mono": true, "x": 0, "y": 62, "w": 230, "h": 36 } ],
      "edges": [ { "from": "ss", "to": "sig", "label": "read back, once", "style": "accent" } ] } },
    { "title": "(d) after logout() or a 401", "spec": { "type": "boxes", "nodes": [
      { "id": "sig", "label": "_token: null", "role": "frontend", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 230, "h": 36 },
      { "id": "ss", "label": "ledger.token: (absent)", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 62, "w": 230, "h": 36 } ],
      "edges": [ { "from": "sig", "to": "ss", "label": "copy removed", "mono": true, "style": "accent" } ] } }
  ]
}
```

### Where to keep a card: the honest trade-offs

The pocket Ledger uses is **`sessionStorage`**: a small key-value store that the browser keeps per tab and per site. MDN gives its lifetime in two sentences: "A page session lasts as long as the tab or the browser is open, and survives over page reloads and restores", and "Opening a page in a new tab or window creates a new session". So a reload keeps Alice logged in, closing the tab logs her out, and a second tab starts logged out and asks her to log in again.

That is one choice among four, and none of them is free. The reason is what kind of thing the card is. A JWT is a bearer token (lesson 32): whoever holds the string can use it, exactly like a cinema ticket. So the question "where do I keep it?" is really "who else could pick it up?".

The danger for any card kept in a browser has a name: **cross-site scripting**, usually shortened to **XSS**. It means a script that an attacker manages to smuggle into Ledger's own page, for example through a comment field that is displayed without care. Such a script runs with all of the page's powers, so it can read anything the page can read. Angular's main defence is that it treats every value it puts on the page as text, not as code ("Angular treats all values as untrusted by default", from its security guide), which keeps smuggled scripts out in the first place.

| Where the card is kept | Survives a reload | Shared with other tabs | Can a smuggled script read it? |
|---|---|---|---|
| a variable in memory only | no | no | yes |
| `sessionStorage` (Ledger) | yes | no | yes |
| `localStorage` | yes | yes, and survives closing the browser | yes |
| a cookie the page cannot read (`HttpOnly`) | yes | yes | no, but the browser sends it by itself, which brings back the forgery problem lesson 31 switched CSRF protection off for |

Read the last column first. For the first three rows a smuggled script can read the card, so the only real defence there is keeping such scripts out. The last row hides the card from scripts, but a cookie travels with every request the browser makes to the server, even ones another website triggers, and defending against that forgery is the CSRF protection lesson 31 turned off because Ledger has no cookies. Real banks often choose that last row and turn the protection back on. Ledger chooses `sessionStorage` because it is the simplest option that survives a reload and forgets the card when the tab closes. It is a reasonable choice for a course, not the only reasonable one, and you should expect to see all four in real code.

:::keyidea A card in the browser is a ticket, not a key
The token is a bearer token: whoever holds the string can use it until it expires. Wherever the browser keeps it, the protection that matters is on the server: the stamp is checked on every request, and the card expires. The counter's choice of pocket only decides how long the card lasts on this machine and who else in the browser could pick it up.
:::

### The name on the card is for display only

The top bar shows "alice". It gets the name from the card itself. A JWT is three pieces of text joined by dots, and lesson 32 showed that the middle piece is the **payload**, the claims written in JSON and encoded so they travel safely in a header. Anyone can decode it; only the server can check the stamp.

When this lesson was written, Alice's token decoded to `{"iss":"ledger","sub":"alice","exp":1797100789,"iat":1797097189,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}`. The claim `sub`, the subject, is the name.

The store has a small function, `decodePayload`, that takes the middle piece and turns it back into an object; `username` is the `sub` from that object. Treat the function as lookup: it undoes an encoding called base64url, and you will not need to write one yourself.

:::trap Reading a card is not checking it
`decodePayload` would happily decode a card Alice typed herself with `"sub":"bob"` in it, and the top bar would say "bob". That is harmless, because the browser does not decide anything with the name: the top bar is a label, not a permission. The browser holds no key, so it cannot check the stamp, and it does not try. The server checks the stamp on every request, before any of its code runs. If you see code (yours or an assistant's) that decides what a user may do from a decoded token in the browser, it has confused reading with checking.
:::

:::yourturn A card that is not a card
Somewhere a bug calls `store.setToken('abc')`. (a) What do `isAuthenticated()` and `username()` return? (b) What does the top bar show? (c) What happens on the next request to `/api/accounts`?
---
(a) `isAuthenticated()` is `true`: it only asks whether there is a card at all. `username()` is `null`: `'abc'` has no middle piece, decoding fails, and `decodePayload` returns `null`. (b) The logged-in branch of the top bar, with an empty name and a Log out button. (c) The interceptor sends `Authorization: Bearer abc`, the server cannot verify it and answers 401, and the interceptor's 401 handling (two sections on) throws the card away and sends Alice to the login page. A malformed card survives exactly one request.
:::

:::yourturn The order of two lines
Swap the login action's last two steps, so that `this.router.navigateByUrl(...)` runs before `this.store.setToken(...)`. Alice logs in from `/login?returnUrl=%2Faccounts` with the right password. What happens?
---
The navigation to `/accounts` happens first, and the route guard (a later section) runs as part of it. The store is still empty at that moment, so the guard sends Alice straight back to `/login?returnUrl=%2Faccounts`. The card is stored a moment later, so a second click works. The guard decides with the state at the moment it runs, which is why the card is stored first.
:::

## The clip: attaching the card to every slip

Every request to the server now needs one extra line in its header: `Authorization: Bearer <token>`. The first word is the header's name; "Bearer" says the value is a bearer token, the kind you met above; the token itself follows. Lesson 32 sent exactly this header with `curl`.

The obvious way is to add the header wherever a request is made: in the accounts page, the transfer form, the history page, each of the generated services. That repeats one line in every place, and forgetting it once gives a 401 that looks exactly like a server bug. The rule "every slip carries the card" belongs at the one point every slip passes through.

Picture the counter's outgoing tray. Every slip the counter sends goes through it on its way to the runner from lesson 20. If a clerk at the tray clips Alice's card to every slip that passes, no panel of the counter ever has to think about the card. In Angular that clerk is an **interceptor**: a function that `HttpClient` calls for every request before sending it, and which also sees every reply on its way back. Angular's own definition: "Interceptors are middleware that allows common patterns around retrying, caching, logging, and authentication". If you have written middleware for a Python web framework, it is the same idea on the client side.

Here is the outgoing half of Ledger's interceptor:

```ts apps/ledger-web/src/app/auth/auth-interceptor.ts (the outgoing half, excerpt)
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const store = inject(AuthStore);                // the store from the previous section
  const token = store.token();
  const authenticated = token
    ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) })  // a copy, with the card clipped on
    : req;                                        // no card: send the slip as it is
  return next(authenticated);                     // hand it on towards the server
};
```

An interceptor receives two things: `req`, the request as the caller built it, and `next`, which means "the rest of the way to the server". It must hand some request to `next` and return what comes back; whatever it hands on is what leaves.

The one surprising line is `req.clone(...)`. A request in Angular is sealed: "interceptors cannot directly modify" it. The interceptor makes a copy with the header added and sends the copy. The reason is that the same request object may be sent again (a retry, for example), and a slip that each interceptor scribbled on would end up with a second card clipped to it. The docs put it as: interceptors "apply mutations by cloning these objects using the `.clone()` operation".

The other line worth reading is `inject(AuthStore)`. The interceptor is a plain function, not a class with a constructor, yet it can ask Angular's injector for the store, because "Interceptors are run in the injection context of the injector which registered them". In the counter's terms: the clerk at the tray was put there by the counter's manager, so she can ask the manager for things like any other member of staff.

An interceptor does nothing until it is registered. Registration is one line in `app.config.ts`, where lesson 20 set up `HttpClient`:

```ts apps/ledger-web/src/app/app.config.ts (excerpt)
    provideHttpClient(withInterceptors([authInterceptor])),   // every request passes through authInterceptor
```

Lesson 20 left `provideHttpClient()` with nothing inside and promised that this lesson would add an option there; `withInterceptors` is it. The list is ordered: interceptors "are chained together in the order that you've listed them". Lesson 24's history page asks through `httpResource`, which sends its requests through the same `HttpClient`, so the clip reaches those requests too; no page needs its own copy of the card.

```diagram
{
  "figure": "33.4",
  "caption": "The page and the generated service build the request, the interceptor is the last Angular code it passes through, and from there on the card is just a header that the proxy forwards and Spring checks.",
  "look": "Look at what sits above the crimson layer: the accounts page and the generated service are lesson 20 and lesson 29 code, unchanged in this lesson. The header is added below them, so none of them can forget it.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular, in the browser" },
    { "role": "build", "label": "dev server (Node)" },
    { "role": "backend", "label": "Spring Boot" }
  ],
  "layers": [
    { "id": "page", "label": "AccountsPage", "sub": "asks for the list", "role": "frontend", "mono": true },
    { "id": "gen", "label": "AccountsService (generated)", "sub": "builds GET /api/accounts", "role": "frontend", "mono": true },
    { "id": "http", "label": "HttpClient", "sub": "the runner: calls each interceptor", "role": "frontend", "mono": true },
    { "id": "icp", "label": "authInterceptor", "sub": "copy + Authorization: Bearer …", "role": "frontend", "mono": true, "accent": true },
    { "id": "proxy", "label": "dev-server proxy :4200", "sub": "/api → :8080, headers untouched", "role": "build" },
    { "id": "rs", "label": "the guard at :8080", "sub": "checks the stamp and the expiry", "role": "backend" }
  ],
  "side": [
    { "layer": "page", "text": "never sees the card" },
    { "layer": "icp", "text": "the only writer of the header" },
    { "layer": "rs", "text": "the only judge of it" }
  ]
}
```

You may wonder whether the generated client could do this itself. Lesson 32 marked the protected operations in the contract as needing a bearer token, and the generated services do contain a line that would add the header, but only if the client has been given a credential, and Ledger's `provideApi('')` gives it none. Even with a credential, that hook would only touch outgoing requests, while the next section needs the replies. The interceptor is the one place that sees both.

:::worked The header on the wire
Alice logs in successfully from `/login?returnUrl=%2Faccounts`. List every request to `/api` with its `Authorization` header and its status.

**Solution.** We ran the finished lesson in a browser driven by Playwright and logged every request, in milliseconds since the page opened:

| Time | Request | `Authorization` | Status | Why |
|---|---|---|---|---|
| 1586 | `POST /api/auth/login` | none | 200 | the store was empty when the interceptor ran |
| 1672 | `GET /api/accounts` | `Bearer eyJraWQiOiJQazRIbHFHWUZ…` | 200 | the accounts page loaded after the redirect |

The page then showed the account cards and the top bar read "alice Log out". Look at the first row: the interceptor runs for the login request too, finds no card, and sends the slip as it is. Notice also what the page showed: Bob's card as well as Alice's, because the server still returns every account to anyone logged in. That is lesson 34's problem.
:::

:::yourturn A second clerk at the tray
You add a `loggingInterceptor` that prints each outgoing request's headers to the console, and register `withInterceptors([loggingInterceptor, authInterceptor])`. (a) Does the console show `Authorization`? (b) And with the order reversed?
---
(a) No. Outgoing requests pass the interceptors in the listed order, so `loggingInterceptor` sees the request before `authInterceptor` has made its copy with the card. (b) Yes: `authInterceptor` passes its copy to `next`, and `next` is now `loggingInterceptor`. Lesson 43 adds a real second interceptor and has to choose this order.
:::

## When the window says 401

Cards stop working. Lesson 32's cards are valid for an hour, and Alice may leave a tab open over lunch. Any request may be the first one to come back with `401`, which in Ledger always means the same thing: "I do not know who you are". No card, an expired card and a forged card all get the same answer, and the counter does not need to know which. In each case the right reaction is the same: throw the card away and send Alice to the login form, remembering where she was.

The interceptor sees every reply, so it is the place to react once instead of in every page. Here is the whole function, with the reply half added:

```ts apps/ledger-web/src/app/auth/auth-interceptor.ts (the function body)
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const store = inject(AuthStore);
  const router = inject(Router);

  const token = store.token();
  const authenticated = token ? req.clone({ headers: req.headers.set('Authorization', `Bearer ${token}`) }) : req;

  return next(authenticated).pipe(
    catchError((error: unknown) => {
      // A 401 from the login endpoint is a wrong password, not an expired session: let the form show it.
      if (error instanceof HttpErrorResponse && error.status === 401 && !req.url.endsWith('/api/auth/login')) {
        store.logout();                                                          // throw the card away
        router.navigate(['/login'], { queryParams: { returnUrl: router.url } });  // and go to the form
      }
      return throwError(() => error); // the caller still sees the failure
    }),
  );
};
```

`next(...)` returns an Observable, the arrangement from lesson 20 that delivers the reply later. `.pipe(catchError(...))` attaches a step to that reply on its way back: if the reply is an error, the function inside runs. This is RxJS syntax, and the exact spelling is lookup; what you should be able to read is the shape: "send the request; if the reply is an error, look at it here first".

Inside, three things happen, and each is a decision worth owning.

**Only a 401 triggers the logout.** A 404 or a 422 is the calling page's business: the account does not exist, or the bank refused the transfer, and the page shows a message. A 401 is about the card, and the card is the interceptor's business. A 403 is different again (the server knows who you are and still says no); Ledger has none yet, lesson 34 adds them, and the interceptor deliberately leaves them alone.

**The error is passed on, not swallowed.** `throwError(() => error)` hands the same failure back to whoever made the request, so the page's own error handling still runs. An interceptor that caught the 401 and returned nothing would let the page believe its request had succeeded with no data.

**The login window is the exception.** A wrong password at login also comes back as 401. Without the `endsWith('/api/auth/login')` test, the interceptor would treat a typo as an expired session: it would navigate to `/login` with the login page itself as the `returnUrl`, and the message "Username or password is incorrect." would never be seen.

:::trap A 401 from the login window is not an expired session
The first version of almost every auth interceptor logs out on every 401. Then the login form, whose wrong-password answer is also a 401, sends Alice to `/login?returnUrl=%2Flogin%3FreturnUrl%3D…` and loses the error message. The URL test exists for that one endpoint, and one of the course specs checks it.
:::

### How late is "expired"?

The server forgives a little lateness. Two machines' clocks never agree exactly, so lesson 32's decoder accepts a card up to 60 seconds after the expiry time written on it, called **clock skew** tolerance. To see it, we started the server with a card lifetime of one second, logged in, and sent the same card again at intervals:

```text
t=0  200
t=30 200
t=62 401
WWW-Authenticate: Bearer error="invalid_token", error_description="An error occurred while attempting to decode the Jwt: Jwt expired at 2026-12-12T17:41:18Z", ...
```

```diagram
{
  "figure": "33.5",
  "caption": "A card that expires after one second is still accepted for another sixty, because the server forgives clock skew, and the first request after that window is the one the interceptor turns into a logout.",
  "look": "Look at the request at t = 30 s: the card had been expired for 29 seconds and the server still answered 200. The browser never decides that a card has expired; it only reacts to the 401 at t = 62 s.",
  "type": "timeline",
  "width": 520,
  "axis": "seconds after login",
  "legend": [
    { "role": "backend", "label": "card accepted" },
    { "role": "failure", "label": "card refused (401)" }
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

The browser could read `exp` from the payload and log Alice out on a timer. Ledger does not, and Figure 33.5 shows why that would be the wrong place for the decision: only the server knows its own clock and its own tolerance. The counter waits for the guard's answer and reacts to it.

:::tryit Forge a card in your own browser
With both servers running (Your task step 9), log in as `alice`. Open the browser's developer tools, go to the Console tab and run `t = sessionStorage.getItem('ledger.token'); sessionStorage.setItem('ledger.token', t.slice(0, -4) + 'AAAA')`. That replaces the last four characters of the stamp. Reload the page.

**Predict first.** Does the signage let you onto `/accounts`? Is a request sent? What is the final address?

**Where to look.** The Network tab shows one `GET /api/accounts` carrying the forged card, answered `401`. The signage let you through, because it only asks whether there is a card, not whether the card is good; the guard behind the glass refused it; the interceptor emptied the store (Application tab → Session Storage is empty) and the address bar ends at `/login?returnUrl=%2Faccounts`. Change four characters, not one: the very last character of the stamp carries a few spare bits, and changing only it may leave the stamp valid.
:::

## Lobby signage: the route guard

With the clip and the 401 handling, a logged-out Alice who opens `/accounts` would already end up on the login form. But the route there is clumsy: the accounts page is drawn, says "Loading accounts…", spends a request that is certain to be refused, and only then is she sent away. The router can decide earlier.

Lesson 21 described the router as the lobby signage: this address shows this desk. A **route guard** is a condition attached to a sign: before the router shows the desk, it asks the guard whether it may. Ledger's guard says: show the desk only to someone who has a card; anyone else is directed to the login desk, with a note of where they were heading. In Angular, a guard of this kind is a function of type **`CanActivateFn`**, and the router calls it while it is deciding whether a navigation may finish:

```ts apps/ledger-web/src/app/auth/auth-guard.ts
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from './auth-store';

export const authGuard: CanActivateFn = (route, state) => {
  if (inject(AuthStore).isAuthenticated()) return true;                                    // card present: show the desk
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }); // no card: to the login desk
};
```

A guard can answer in three ways. `true` lets the navigation finish. `false` stops it, and Alice stays where she was. The third answer is a new address, which the router calls a **`UrlTree`**: the current navigation is cancelled and a new one starts to that address. Angular's guide says to redirect this way rather than by calling the router yourself: "If you need to redirect the user, return a URLTree or RedirectCommand."

In Ledger's guard, `state.url` is the address Alice was trying to reach, so it becomes the `returnUrl` that the login page reads after a successful login. The switch from lesson 21 that turns query parameters into component inputs does the rest; nothing new was needed for that.

A guard does nothing until a route names it. In `app.routes.ts` every route gets `canActivate: [authGuard]`, except one:

```ts apps/ledger-web/src/app/app.routes.ts (excerpt)
  // The only unguarded page: you cannot be logged in before you log in.
  { path: 'login', component: LoginPage, title: 'Log in · Ledger' },
  { path: 'accounts', component: AccountsPage, title: 'Accounts · Ledger', canActivate: [authGuard] },
```

```diagram
{
  "figure": "33.6",
  "caption": "Every route in the table carries the guard except login, the one page a logged-out visitor must be able to reach.",
  "look": "Look at the wildcard at the bottom: it is guarded too, so a stranger typing unknown addresses learns nothing, not even that a page does not exist. The empty path needs no guard because it only forwards to accounts, which has one.",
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
Alice, with no card, types `/accounts` into the address bar. Trace the navigation from the address bar to the login form.

**Solution.** Follow the router.

| Step | The router | The guard answers | Requests to `/api` |
|---|---|---|---|
| 1 | a navigation to `/accounts` starts; the route `accounts` matches | (runs) | 0 |
| 2 | the store has no card | a `UrlTree` for `/login?returnUrl=%2Faccounts` | 0 |
| 3 | the navigation is cancelled; a new one to `/login` starts; `login` has no guard | (not asked) | 0 |
| 4 | the login page is created with `returnUrl` = `'/accounts'` | | 0 |

When we ran it, the address was `/login?returnUrl=%2Faccounts`, `sessionStorage` was empty, the top bar read "Log in", and the request log was empty. Look at the last column: the accounts page was never created, so nothing was sent.
:::

### Signage is a courtesy; the guard behind the glass is the check

This is the most important idea of the lesson, and Angular's guide puts it at the top of its page on guards: "Never rely on client-side guards as the sole source of access control." The route guard runs in Alice's browser, which she controls. She can edit the JavaScript, or ignore the page and call the server with `curl`. The guard only decides which desk the counter shows; it keeps no data from anyone. What protects the data is the server's check on every request, the guard at the door from lessons 31 and 32, and from lesson 34 the officer's check of whose account it is.

```diagram
{
  "figure": "33.7",
  "caption": "The route guard can be walked around, the server's check cannot: a request that never touches the Angular app still meets the guard at the door.",
  "look": "Look at the right-hand path: curl skips the counter, the signage and the clip entirely, and the answer is still 401. The left-hand path is what the signage is for: sparing an honest visitor a pointless trip.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "in Alice's browser" },
    { "role": "backend", "label": "on the server" },
    { "role": "failure", "label": "refused" }
  ],
  "left": { "title": "Through the counter", "spec": { "type": "boxes", "nodes": [
    { "id": "u", "label": "open /accounts", "role": "frontend", "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "g", "label": "route guard", "sub": "no card: to /login", "role": "frontend", "x": 0, "y": 76, "w": 200, "h": 44 },
    { "id": "l", "label": "login form", "sub": "no request sent", "role": "frontend", "x": 0, "y": 160, "w": 200, "h": 44 } ],
    "edges": [ { "from": "u", "to": "g", "label": "navigate" }, { "from": "g", "to": "l", "label": "redirect" } ] } },
  "right": { "title": "Around the counter", "spec": { "type": "boxes", "nodes": [
    { "id": "c", "label": "curl, no card", "role": "neutral", "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "s", "label": "the guard at the door", "sub": "Spring Security", "role": "backend", "accent": true, "x": 0, "y": 76, "w": 200, "h": 44 },
    { "id": "r", "label": "401", "role": "failure", "x": 0, "y": 160, "w": 200, "h": 36 } ],
    "edges": [ { "from": "c", "to": "s", "label": "GET /api/accounts" }, { "from": "s", "to": "r", "label": "no card" } ] } },
  "verdict": "The signage improves the visit; the server's check protects the money."
}
```

The forged-card experiment above showed the same thing from the other side: the signage let a forged card through, because it only checks that a card exists, and the server refused it. Both are working as designed.

:::yourturn Guard the login page too
Someone adds `canActivate: [authGuard]` to the `login` route "for consistency". (a) What happens when logged-out Alice opens `/accounts`? (b) What does the lesson's shape check report?
---
(a) The guard on `accounts` redirects to `/login?returnUrl=%2Faccounts`. That navigation matches `login`, whose guard finds no card and redirects to `/login` again, with `returnUrl` now pointing at the login page itself, and so on. No navigation to the form can ever finish, so nobody can log in. (We reasoned this rather than ran it.) (b) It fails with "remove canActivate from the login route".
:::

:::yourturn Spot the mistake
An assistant, asked to "make sure only logged-in users can see their balance", produces only this change: `canActivate: [authGuard]` on the accounts route, plus a check in the accounts page that hides the list when `auth.isAuthenticated()` is false. Nothing on the server changes. Is the balance protected? What would you check before accepting the change?
---
In this lesson's Ledger the balance is protected, but not by this change: since lesson 31 the server answers 401 to any request without a valid card, whatever the browser does. The assistant's change is a courtesy only. If the server had no such check, the balance would be wide open: `curl http://localhost:8080/api/accounts` would return it, and the guard and the hidden list would never run. What to check: that the rule exists behind the glass (a server test that an anonymous request gets 401, which lesson 31's `SecurityBaselineTest` is), and that the frontend change is described as what it is. The same review question comes back in lesson 34, for a rule about whose account it is.
:::

:::tryit With your assistant: is the server really checking?
**Predict first.** Ask your assistant, in `practice/`: "If I removed `authGuard` from every route in ledger-web, could a logged-out user read account balances?" Before reading the answer, write down yours, and which file on the server decides it.

**Where to look.** A good answer says no and points at the server: the security configuration from lessons 31 and 32 (`SecurityConfig`), which answers 401 to any `/api/accounts` request without a valid token, and which no change in `apps/ledger-web` can switch off. It may add that without the guard the logged-out user would briefly see the accounts page say "Loading accounts…" before the interceptor's 401 handling sends them to the login form. If the answer says the guard is what protects the balances, it has confused signage with security; ask it to show you the server-side rule.
:::

## The top bar shows who is in

The last piece is small. The app's shell, the `App` component whose template holds the top bar since lesson 21, asks the store whether there is a card and shows either the name and a Log out button or a Log in link:

```html apps/ledger-web/src/app/app.html (excerpt)
@if (auth.isAuthenticated()) {
  <span class="user">{{ auth.username() }}</span>
  <button type="button" class="logout" (click)="logout()">Log out</button>
} @else {
  <a class="user" routerLink="/login">Log in</a>
}
```

`logout()` in `app.ts` calls the store's `logout()` and navigates to `/login`. Because `isAuthenticated` and `username` are both computed from the one card signal, the top bar changes the moment the card arrives or goes, wherever that happened.

```diagram
{
  "figure": "33.8",
  "caption": "Three pieces write the card and three read it, and every one goes through the store's methods and signals, never through sessionStorage directly.",
  "look": "Look at the arrows into the store: only the login page, the Log out button and the interceptor's 401 branch write. The signage and the top bar only read, which is why they can never get out of step with each other.",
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
    { "id": "store", "label": "AuthStore", "sub": "one card signal", "role": "frontend", "mono": true, "accent": true, "x": 195, "y": 70, "w": 130, "h": 60 },
    { "id": "guard", "label": "authGuard", "role": "frontend", "mono": true, "x": 390, "y": 0, "w": 130, "h": 40 },
    { "id": "bar", "label": "app.html", "sub": "top bar", "role": "frontend", "mono": true, "x": 390, "y": 78, "w": 130, "h": 44 },
    { "id": "icpout", "label": "authInterceptor", "sub": "outgoing", "role": "frontend", "mono": true, "x": 390, "y": 160, "w": 130, "h": 44 }
  ],
  "edges": [
    { "from": "login", "to": "store", "label": "setToken" },
    { "from": "btn", "to": "store", "label": "logout" },
    { "from": "icp401", "to": "store", "label": "logout" },
    { "from": "store", "to": "guard", "label": "card?", "style": "muted" },
    { "from": "store", "to": "bar", "label": "name", "style": "muted" },
    { "from": "store", "to": "icpout", "label": "card", "style": "muted" }
  ]
}
```

:::yourturn Two tabs, one logout
Alice is logged in in tab A, opens tab B, logs in there too, and clicks Log out in tab B. (a) Is tab A logged out? (b) Would it be if the store used `localStorage`?
---
(a) No. Each tab has its own `sessionStorage` and its own `AuthStore` in its own page. Tab A keeps working until its card expires and a request gets a 401. (b) Not immediately either. Tab A's stored copy would disappear, but its signal was filled when the store was created and keeps the card until a reload or a 401. Keeping tabs in step needs a listener for the browser's `storage` event, which Ledger does not add; look it up if you ever need it.
:::

## Your task

The start state adds three spec files in `apps/ledger-web/src/app/auth/`, one per piece: the interceptor (card on the request, no card when logged out, a 401 clears the store and redirects but is still passed on, a 404 is left alone, a 401 from the login window is not a logout), the guard (true with a card, a `UrlTree` to `/login?returnUrl=…` without, tried on the real route table), and the login page (no request while the form is invalid, the token stored and the navigation to `/accounts` or `returnUrl`, the server's message shown on a 401). It also changes the course-owned routing spec of lesson 21 so that it logs in first, since every route will be guarded. At the start the three new specs fail, because the files they import do not exist.

:::recipe Give the counter its side of security
Work in `practice/` with the IDE's terminal. Paths below are relative to `practice/`.

1. Start the lesson: in the Build tab, press **Start lesson**. This adds the three spec files.

2. Create the store, `apps/ledger-web/src/app/auth/auth-store.ts`. This is the card's one home, with its copy in `sessionStorage`:

   ```ts apps/ledger-web/src/app/auth/auth-store.ts
   import { Injectable, computed, signal } from '@angular/core';

   /** Where the token lives between page reloads. sessionStorage dies with the tab — a deliberate trade-off (see the lesson). */
   const STORAGE_KEY = 'ledger.token';

   function readStoredToken(): string | null {
     try {
       return sessionStorage.getItem(STORAGE_KEY);
     } catch {
       return null; // no Web Storage (SSR, locked-down browser): start logged out
     }
   }

   /** The JWT payload is base64url JSON. Anyone can READ it; only the server can VERIFY it — so we only use it for display. */
   function decodePayload(token: string): Record<string, unknown> | null {
     try {
       const payload = token.split('.')[1] ?? '';
       const base64 = payload.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(payload.length / 4) * 4, '=');
       return JSON.parse(atob(base64)) as Record<string, unknown>;
     } catch {
       return null;
     }
   }

   /**
    * Authentication state for the whole app: ONE signal holding the access token, mirrored to sessionStorage.
    * Components read `isAuthenticated` / `username`; the interceptor reads `token`; only LoginPage and logout write.
    */
   @Injectable({ providedIn: 'root' })
   export class AuthStore {
     private readonly _token = signal<string | null>(readStoredToken());

     readonly token = this._token.asReadonly();

     readonly isAuthenticated = computed(() => this._token() !== null);

     /** The `sub` claim, for the nav bar. Null when logged out or when the token is not readable. */
     readonly username = computed(() => {
       const token = this._token();
       const sub = token ? decodePayload(token)?.['sub'] : null;
       return typeof sub === 'string' ? sub : null;
     });

     setToken(token: string): void {
       try {
         sessionStorage.setItem(STORAGE_KEY, token);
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

3. Create the login page: three files in the same folder. The class holds the form and its submission action:

   ```ts apps/ledger-web/src/app/auth/login-page.ts
   import { Component, inject, input, signal } from '@angular/core';
   import { FormField, FormRoot, form, required } from '@angular/forms/signals';
   import { Router } from '@angular/router';
   import { AuthService } from '@ledger/api-client';
   import { firstValueFrom } from 'rxjs';
   import { problemMessage } from '../shared/problem-detail';
   import { AuthStore } from './auth-store';

   interface LoginModel {
     username: string;
     password: string;
   }

   const EMPTY_LOGIN: LoginModel = { username: '', password: '' };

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

   The template, with the input ids the specs look for:

   ```html apps/ledger-web/src/app/auth/login-page.html
   <h1>Log in</h1>

   <form class="login" [formRoot]="loginForm">
     <div class="field">
       <label for="login-username">Username</label>
       <input id="login-username" type="text" autocomplete="username" [formField]="loginForm.username" />
       @if (loginForm.username().touched() && loginForm.username().invalid()) {
         @for (error of loginForm.username().errors(); track error.kind) {
           <p class="field-error">{{ error.message }}</p>
         }
       }
     </div>

     <div class="field">
       <label for="login-password">Password</label>
       <input id="login-password" type="password" autocomplete="current-password" [formField]="loginForm.password" />
       @if (loginForm.password().touched() && loginForm.password().invalid()) {
         @for (error of loginForm.password().errors(); track error.kind) {
           <p class="field-error">{{ error.message }}</p>
         }
       }
     </div>

     <button type="submit" [disabled]="loginForm().submitting()">
       @if (loginForm().submitting()) {
         Signing in…
       } @else {
         Log in
       }
     </button>

     @for (error of loginForm().errors(); track error.kind) {
       <p class="error" role="alert">{{ error.message }}</p>
     }
   </form>

   <p class="hint">Demo users: <code>alice</code> / <code>bob</code>, password <code>password</code>.</p>
   ```

   And its styles:

   ```css apps/ledger-web/src/app/auth/login-page.css
   .login {
     display: grid;
     gap: 0.75rem;
     padding: 1rem;
     border: 1px solid #d0d4da;
     border-radius: 8px;
     background: #fff;
     max-width: 22rem;
   }

   .field {
     display: grid;
     gap: 0.25rem;
   }

   input {
     padding: 0.35rem 0.5rem;
   }

   button {
     justify-self: start;
   }

   .field-error {
     margin: 0;
     color: #c8102e;
   }
   ```

4. Create the clip, `apps/ledger-web/src/app/auth/auth-interceptor.ts`. It is the function from "When the window says 401" with its imports:

   ```ts apps/ledger-web/src/app/auth/auth-interceptor.ts
   import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
   import { inject } from '@angular/core';
   import { Router } from '@angular/router';
   import { catchError, throwError } from 'rxjs';
   import { AuthStore } from './auth-store';

   export const authInterceptor: HttpInterceptorFn = (req, next) => {
     const store = inject(AuthStore);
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

5. Register it. In `apps/ledger-web/src/app/app.config.ts`, change the first import line to `import { provideHttpClient, withInterceptors } from '@angular/common/http';`, add `import { authInterceptor } from './auth/auth-interceptor';` below the other imports, and replace `provideHttpClient(),` with:

   ```ts apps/ledger-web/src/app/app.config.ts (the changed provider)
       provideHttpClient(withInterceptors([authInterceptor])),
   ```

   Every request now passes through the interceptor. Do not add `withFetch()`: it is the default and deprecated, and lesson 20's check rejects it.

6. Create the signage, `apps/ledger-web/src/app/auth/auth-guard.ts`, exactly as listed in "Lobby signage: the route guard".

7. Put the guard on the routes. Replace `apps/ledger-web/src/app/app.routes.ts` with:

   ```ts apps/ledger-web/src/app/app.routes.ts
   import { Routes } from '@angular/router';
   import { AccountsPage } from './accounts/accounts-page';
   import { authGuard } from './auth/auth-guard';
   import { LoginPage } from './auth/login-page';
   import { NotFoundPage } from './not-found-page';

   export const appRoutes: Routes = [
     // pathMatch: 'full' — without it the empty path is a prefix of EVERY url and would redirect everything.
     { path: '', pathMatch: 'full', redirectTo: 'accounts' },
     // The only unguarded page: you cannot be logged in before you log in.
     { path: 'login', component: LoginPage, title: 'Log in · Ledger' },
     { path: 'accounts', component: AccountsPage, title: 'Accounts · Ledger', canActivate: [authGuard] },
     {
       path: 'accounts/:id',
       // Lazy: this file (and whatever only it imports) becomes its own chunk, downloaded on first visit.
       loadComponent: () => import('./accounts/account-detail-page').then((m) => m.AccountDetailPage),
       title: 'Account · Ledger',
       canActivate: [authGuard],
     },
     {
       path: 'accounts/:id/transactions',
       loadComponent: () => import('./transactions/transactions-page').then((m) => m.TransactionsPage),
       title: 'Transactions · Ledger',
       canActivate: [authGuard],
     },
     {
       path: 'transfer',
       loadComponent: () => import('./transfers/transfer-form').then((m) => m.TransferForm),
       title: 'Transfer · Ledger',
       canActivate: [authGuard],
     },
     // The router takes the FIRST match, so the wildcard must stay last. Guarded too: strangers see nothing of the app.
     { path: '**', component: NotFoundPage, title: 'Not found · Ledger', canActivate: [authGuard] },
   ];
   ```

8. Show who is logged in. Replace `apps/ledger-web/src/app/app.ts` with:

   ```ts apps/ledger-web/src/app/app.ts
   import { Component, inject } from '@angular/core';
   import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
   import { AuthStore } from './auth/auth-store';

   @Component({
     imports: [RouterOutlet, RouterLink, RouterLinkActive],
     selector: 'ledger-root',
     templateUrl: './app.html',
     styleUrl: './app.css',
   })
   export class App {
     protected readonly auth = inject(AuthStore);
     private readonly router = inject(Router);

     protected logout(): void {
       this.auth.logout();
       this.router.navigateByUrl('/login');
     }
   }
   ```

   In `app.html`, insert the `@if` block from "The top bar shows who is in" right after the closing `</nav>`. At the end of `app.css`, add:

   ```css apps/ledger-web/src/app/app.css (append)
   .user {
     margin-left: auto;
     color: #e8e8e8;
     text-decoration: none;
   }

   .logout {
     background: transparent;
     color: #e8e8e8;
     border: 1px solid #5a6472;
     border-radius: 4px;
     padding: 0.25rem 0.6rem;
     cursor: pointer;
   }
   ```

9. Run the web tests:

   ```bash
   npx nx run-many -t test --exclude=ledger-api --output-style=static
   ```

   This runs every web project's tests, this lesson's three specs included. Expect every project to pass.

10. Try it live. In one terminal run `npx nx serve ledger-api` (starts the server on 8080), in a second `npx nx serve ledger-web` (starts the counter on 4200). Open http://localhost:4200/accounts: you land on the login form. Log in as `alice` / `password`, reload (still logged in), open the same address in a second tab (asked to log in again), then do the Try it "Forge a card in your own browser". Stop both servers with Control-C when you are done.

11. Press **Check my work** at the top of the lesson. The checks run the three specs, every web project's tests, and a shape check of the four pieces and their wiring. (From a terminal: `npm run check -- 33` in the course folder.)
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-33.spec.ts' --output-style=static` → `Test Files 3 passed (3)` · `Tests 12 passed (12)` at the solution.

## Takeaways

1. The counter's side of security is four jobs, each in one place: the login page gets the card, `AuthStore` keeps it (a signal, with a copy in `sessionStorage` so a reload keeps it and a closed tab forgets it), the interceptor clips it to every request, and the interceptor also turns a 401 into "throw the card away and log in again", passing the error on.
2. Where the browser keeps a bearer token is a trade-off, not a security guarantee: memory, `sessionStorage`, `localStorage` and cookies differ in lifetime and in who can pick the card up, and the protection that counts is the server checking the stamp and the expiry on every request.
3. A route guard is lobby signage: it spares an honest visitor a pointless page and request, and protects nothing, because the browser is Alice's to change. Any rule about who may see what must also exist behind the glass.

## Suggested reading

- [Angular — Interceptors](https://angular.dev/guide/http/interceptors): the definition, the order of the chain, and why requests are copied with `clone`; the examples include an authentication interceptor much like Ledger's.
- [Angular — Control route access with guards](https://angular.dev/guide/routing/route-guards): read the warning at the top first, then the table of what a guard may return.
- [Angular — CanActivateFn](https://angular.dev/api/router/CanActivateFn): the guard type used here, in one page.
- [Angular — Signal Forms: form submission](https://angular.dev/guide/forms/signals/form-submission): the submission action from lesson 23, used again by the login page.
- [Angular — Security](https://angular.dev/best-practices/security): the section on cross-site scripting behind the storage table.
- [MDN — Window.sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage): the lifetime rules quoted above.
