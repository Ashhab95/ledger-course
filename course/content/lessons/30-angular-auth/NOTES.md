# Lesson 30 — answer-key notes (P2)

## Start delta (`lesson-29-solution..lesson-30-start`)
- NEW `apps/ledger-web/src/app/auth/auth-interceptor.lesson-30.spec.ts` — Bearer header when a token is stored; no header when not; 401 → store cleared, sessionStorage empty, `router.url` matches `^/login\?returnUrl=`, error still rethrown; 404 untouched; 401 from `/api/auth/login` does not redirect.
- NEW `…/auth/auth-guard.lesson-30.spec.ts` — calls the guard directly via `TestBed.runInInjectionContext` (true with a token; `UrlTree` serialising to `/login?returnUrl=%2Faccounts%2F2` without) and through `RouterTestingHarness` on the REAL `appRoutes` (`/transfer` → `/login?returnUrl=%2Ftransfer`; `/login` stays).
- NEW `…/auth/login-page.lesson-30.spec.ts` — invalid form → no POST; `POST /api/auth/login` body `{username, password}` → `store.token()`, `store.username() === 'alice'`, `router.url === '/accounts'`; `returnUrl` input → `/transfer`; 401 problem → `.error` shows the detail, still logged out. Inputs found by id `login-username` / `login-password` (D-P2A-07: `[formField]` owns `name`).
- EDITED (policy) `app.routes.lesson-18.spec.ts`: imports `AuthStore` and sets a fake JWT before `RouterTestingHarness.create()`.
- Store API the specs pin down: `setToken(token)`, `token()`, `username()`, `isAuthenticated()`, `logout()`.

## Solution delta
- `auth/auth-store.ts`, `auth/auth-interceptor.ts`, `auth/auth-guard.ts`, `auth/login-page.{ts,html,css}` (see D-P2S-03); `app.routes.ts` (`login` route first after the redirect; `canActivate: [authGuard]` on the other five incl. `**`); `app.config.ts` (`provideHttpClient(withFetch(), withInterceptors([authInterceptor]))`); `app.ts`/`app.html`/`app.css` (nav shows `auth.username()` + Log out, or a Log in link).
- Naming per the Angular style guide: no `.component`/`.service`/`.guard` suffixes; `inject()` everywhere; signals, no RxJS state.

## Verified live (docs)
- https://angular.dev/guide/http/interceptors — functional interceptor `(req, next) => next(req)`, `provideHttpClient(withInterceptors([...]))`, `req.clone({ headers: req.headers.set(...) })`, `inject(AuthService)` inside an interceptor.
- https://angular.dev/api/router/CanActivateFn — `(route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => MaybeAsync<GuardResult>`; returning a `UrlTree` starts a new navigation; `canActivate: [fn]` on the route.
- Signal Forms idioms reused from L20 (angular.dev/guide/forms/signals/*, see lesson 20 NOTES/D-P2A-07).

## Real output
- `npx nx test ledger-web --include='**/*.lesson-30.spec.ts'` → 3 files, 12 tests passed; `nx run-many -t test --exclude=ledger-api` green; structural check 27 ✔. Earlier lessons 15–22 and 26 re-verified at the solution.
- GOTCHA for the writer: `withFetch()` is deprecated in Angular 22.2 (fetch is the default) but kept because the L17 check requires it (see L17 NOTES). The interceptor's redirect uses `router.url` as the returnUrl — at the moment of the 401 that is still the page the user was on.
- The guard also protects `**`: an anonymous visitor at an unknown URL lands on /login first, then on the not-found page after logging in.

## Prof-notes rewrite (2026-12-12, lesson writer)
- Written from scratch in the prof-notes style: 3 questions, one journey (Alice opens /accounts logged out), 6 figures (30.1 journey flow, 30.2 AuthStore/sessionStorage snapshot panels, 30.3 request pipeline stack, 30.4 token lifetime with clock skew timeline, 30.5 route tree with guards, 30.6 writers/readers of the store), 2 Key concepts, 3 Worked examples, 5 Your turns, 2 traps, 1 Try-it. Prose 2,593 words (validator count). quiz.json (5 single-answer) and hints.json (3 levels) new.
- NOTE: this file's "Solution delta" line above says `provideHttpClient(withFetch(), withInterceptors([...]))`; the tag `lesson-30-solution` (checked with `git show`) has `provideHttpClient(withInterceptors([authInterceptor]))` and the check requires exactly that. The lesson follows the tag. (The comment above that line in app.config.ts still says "backed by the browser's fetch() instead of XMLHttpRequest" — harmless, but stale.)
- Re-verified by running `lesson-30-solution` in a throwaway worktree (backend on :8231, a second backend on :8233 with `--ledger.security.token-ttl=PT1S`, `nx serve ledger-web --port 4231` with the proxy pointed at :8231), and driving Chromium with Playwright:
  - logged out `/accounts` → `/login?returnUrl=%2Faccounts`, sessionStorage `{}`, zero /api requests;
  - wrong password: `POST /api/auth/login` (no Authorization) → 401 at +85 ms, form shows "Username or password is incorrect.";
  - right password: POST 200 at 1586→1668 ms, then `GET /api/accounts` with `Bearer eyJraWQiOiJQazRIbHFHWUZ…` → 200; URL `/accounts`; sessionStorage key `ledger.token` (294 chars); top bar "alice Log out"; Alice and Bob cards, $150.00;
  - reload keeps the session; a new tab in the same context lands on /login (sessionStorage length 0);
  - forged signature (4 chars) + reload → GET 401 → URL `/login?returnUrl=%2Faccounts`, storage empty, "Log in".
  - curl: token header `{"kid":"Pk4H…","typ":"JWT","alg":"HS256"}`, payload `{"iss":"ledger","sub":"alice","exp":1797100789,"iat":1797097189,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}`; anonymous 401 header is `WWW-Authenticate: Bearer resource_metadata="http://localhost:8231/.well-known/oauth-protected-resource"` (not bare `Bearer` as lesson 29's notes say — lesson 29's writer should know).
  - token TTL 1 s: 200 at t=0, 200 at t=30 s, 401 at t=62 s with `error="invalid_token", error_description="… Jwt expired at …"` (60 s clock skew).
  - `npx nx test ledger-web --include='**/*.lesson-30.spec.ts'` → 3 files, 12 tests passed (×4). The very first run in a fresh worktree failed once and Nx flagged the task as flaky; four reruns were green. Not investigated further.
- Generated client: with `bearerAuth` in the contract, every protected method of the generated services calls `this.configuration.addCredentialToHeaders('bearerAuth', 'Authorization', …, 'Bearer ')`; with `provideApi('')` there is no credential, so nothing is added (read in `libs/api-client/src/generated/configuration.ts` and `provide-api.ts`). The lesson uses this to motivate the interceptor.
- Docs fetched live 2026-12-12: angular.dev/guide/http/interceptors (quotes: "middleware that allows common patterns around retrying, caching, logging, and authentication", "cannot directly modify", "apply mutations by cloning these objects using the .clone() operation", "Interceptors are run in the injection context of the injector which registered them", "chained together in the order that you've listed them"); angular.dev/api/router/CanActivateFn (UrlTree quote); angular.dev/guide/routing/route-guards ("Never rely on client-side guards as the sole source of access control.", "If you need to redirect the user, return a URLTree or RedirectCommand."); angular.dev/best-practices/security ("Angular treats all values as untrusted by default."; the page says it does not cover authentication/authorization); MDN sessionStorage (two lifetime quotes).
- Unverified / reasoning only: the infinite redirect in Your turn "Guard the login page too" is argued, not run; the Back-button option in quiz q3 is reasoned (guards run on popstate navigations); `withComponentInputBinding` binding query params to inputs is per the app.config.ts comment and lesson 18, not re-run with a non-default returnUrl (the course spec sets the input directly).
- Figures that want kit features: 30.1 should become a `sequence` diagram (actors guard/LoginPage/AuthStore/interceptor/Spring, numbered messages) once the kit renders `sequence`; edge `step` badges would replace the "1 …6" label prefixes.
- Render-check pending: no course server on :4300. Figures were rendered locally with the kit (tsx + Playwright, dark palette, 530 px) and inspected: no overlaps or clipping after layout fixes; validator reports 0 warnings.

## Figure pass (2026-12-12)
- 30.1: redrawn as a `sequence` (authGuard / LoginPage / AuthStore / interceptor / Spring Boot) with step badges 1–6 replacing the "1 …6" label prefixes; the login and the Bearer request now show their answers as dashed returns, step 6 (the 401) is followed by `logout()` and the navigation back to the guard, and a note marks "later: the token expires". The Bearer request is the one accent; look updated ("back to the guard of step 1").
- 30.2: per-panel accent — (b) the stored value, (c) the `getItem` read-back, (d) the `removeItem` — and the look names (c)'s arrow. Titles in monospace.
- 30.6: "app.html top bar" wrapped in its box; now label `app.html` with sub "top bar".
- 30.3: backtick code spans in the look. 30.4, 30.5 unchanged.
- render-check ✔ (6 figures, 0 problems); validator 0 errors, 0 warnings.
