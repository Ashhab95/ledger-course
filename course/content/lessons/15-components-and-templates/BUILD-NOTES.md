# BUILD NOTES — Angular answer key, lessons 15–22 (phase P2, agent "angular-phase")

Running log for the lesson writers and the orchestrator. Commits live on branch `angular-phase` of the reference repo
(worktree `reference-angular/`, based on `lesson-07-solution`); the orchestrator cherry-picks and tags them.
Checks: `node scripts/check.mjs NN --repo <repo>`; each lesson = focused Vitest run (`--include='**/*.lesson-NN.spec.ts'`,
300 s) + workspace-wide `npx nx run-many -t test` (600 s, includes Maven) + a Node structural script (30 s).

Timings on this machine (warm): focused Vitest run ≈ 3–4 s (bundling dominates), workspace-wide ≈ 5–7 s (Maven ≈ 4 s),
lint ≈ 1 s, build ≈ 1.5 s. A cold `~/.m2`/first Vite bundling can add a minute.

## L15 · Components & templates — verified fail-at-start (0/3) → pass-at-solution (3/3)
- Specs: `accounts/account-card.lesson-15.spec.ts` (owner + balance rendered; `.badge` with "Low balance" below 10; none at 10.00),
  `accounts/account-list.lesson-15.spec.ts` (one `<ledger-account-card>` per account via `setInput('accounts', …)`; `@empty` text "No accounts").
- Structural (`checks/component-shape.mjs`): `Account` interface with `balance: string`; `AccountCard` class/selector/templateUrl, `input.required<Account>()`,
  no `@Input()`, the literal `< 10` comparison (L22's sabotage flips it); `@if` + `class="badge"`; `AccountList` with `input.required<Account[]>()` and `@for … track`;
  no `*ngIf/*ngFor`; no `.component.ts/.service.ts` names.
- Start delta deletes the Nx starter `app.spec.ts` (it asserted the welcome component). Solution deletes `nx-welcome.ts`.
- Writers: the hard-coded array lives in `App` and flows into `AccountList` through the input (D-P2A-01). The threshold MUST be written `< 10`.

## L16 · Signals, services, DI, events — 0/3 → 3/3
- Specs: `accounts/accounts-store.lesson-16.spec.ts` (accounts()/total() after setAccounts; upsert replaces by id / appends), `shared/money-pipe.lesson-16.spec.ts`
  ("100.00" → "$100.00", numbers, null → ""), `accounts/accounts-page.lesson-16.spec.ts` (cards from the store, total "150.00", click a card → `.selected` contains "Bob",
  store upsert re-renders). The page spec already provides `provideHttpClient(), provideHttpClientTesting(), provideRouter([])` so it survives L17/L18 unchanged.
- Structural (`checks/signals-shape.mjs`): `@Injectable({providedIn:'root'})`, `signal(`/`computed(`, `setAccounts`/`upsert`, no Subjects; page uses `inject(AccountsStore)`
  and no constructor-parameter injection; `(selected)=` and `| money` in the page template; card has `output<number>()`, a `(click)` (template or host), `| money`; `@Pipe({name:'money'})`.
- Solution notes: the card's click/Enter listeners are `host:` metadata (role=button, tabindex=0) so the whole card is clickable and keyboard-usable; `AccountList` forwards the
  card's `selected`; store seeds the demo accounts until L17; `total` is summed in integer cents; `MoneyPipe` wraps `formatCurrency` with `LEDGER_CURRENCY = 'CAD'` (narrow symbol "$").

## L17 · HttpClient, proxy, project.json — 0/3 → 3/3
- Specs: `accounts/accounts-api.lesson-17.spec.ts` (GET /api/accounts, GET /api/accounts/2, POST body, nothing sent without subscribe; `verify()` in afterEach),
  `accounts/accounts-page.lesson-17.spec.ts` (loads on start, flush → 2 cards + total; 500 → `.error` "could not load", no cards).
- Structural (`checks/http-shape.mjs`): adapter shape (`inject(HttpClient)`, `list/get/open`, `Observable<Account[]>`, relative `/api/accounts`, no `http://localhost:8080` literal),
  `OpenAccountRequest`, `provideHttpClient(` + `withFetch()`, page injects the api and calls `.list()`, `proxy.conf.json` parsed (`/api` → `http://localhost:8080`, `secure:false`),
  `project.json` serve target references `proxyConfig` (options or any configuration) and the executor is `@angular/build:dev-server`.
- Verified live: `nx serve --port 4299` with the backend down → `/api/accounts` = 502 from the proxy, `/nope` = SPA (D-P2A-04).

## L18 · Routing — 0/3 → 3/3
- Spec: `app.routes.lesson-18.spec.ts` (RouterTestingHarness: `/` → `/accounts`; `/accounts/2` → `AccountDetailPage` with `id() === '2'`, "#2" rendered, flush → "Bob";
  404 → "No account"; unknown URL → `NotFoundPage`; App shell has `nav a[href="/accounts"]` + `router-outlet`).
- Structural (`checks/routing-shape.mjs`): `appRoutes: Routes`, `'' → accounts` with `pathMatch:'full'`, `accounts` eager, `accounts/:id` via `loadComponent: () => import(…account-detail-page…)`,
  no static import of `AccountDetailPage` in the routes file, `**` last, `withComponentInputBinding()` in app.config, `id = input.required<string>()`, no `ActivatedRoute`, `NotFoundPage`,
  `router-outlet`/`routerLink`/`routerLinkActive` in app.html, `RouterOutlet`+`RouterLink` imported in App.
- Build output confirms a separate lazy chunk `account-detail-page` (~2 kB).
