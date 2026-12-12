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
