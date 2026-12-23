# BUILD NOTES — Angular answer key, lessons 18–25 (phase P2, agent "angular-phase")

Running log for the lesson writers and the orchestrator. Commits live on branch `angular-phase` of the reference repo
(worktree `reference-angular/`, based on `lesson-08-solution`); the orchestrator cherry-picks and tags them.
Checks: `node scripts/check.mjs NN --repo <repo>`; each lesson = focused Vitest run (`--include='**/*.lesson-NN.spec.ts'`,
300 s) + workspace-wide `npx nx run-many -t test` (600 s, includes Maven) + a Node structural script (30 s).

Timings on this machine (warm): focused Vitest run ≈ 3–4 s (bundling dominates), workspace-wide ≈ 5–7 s (Maven ≈ 4 s),
lint ≈ 1 s, build ≈ 1.5 s. A cold `~/.m2`/first Vite bundling can add a minute.

## L18 · Components & templates — verified fail-at-start (0/3) → pass-at-solution (3/3)
- Specs: `accounts/account-card.lesson-18.spec.ts` (owner + balance rendered; `.badge` with "Low balance" below 10; none at 10.00),
  `accounts/account-list.lesson-18.spec.ts` (one `<ledger-account-card>` per account via `setInput('accounts', …)`; `@empty` text "No accounts").
- Structural (`checks/component-shape.mjs`): `Account` interface with `balance: string`; `AccountCard` class/selector/templateUrl, `input.required<Account>()`,
  no `@Input()`, the literal `< 10` comparison (L25's sabotage flips it); `@if` + `class="badge"`; `AccountList` with `input.required<Account[]>()` and `@for … track`;
  no `*ngIf/*ngFor`; no `.component.ts/.service.ts` names.
- Start delta deletes the Nx starter `app.spec.ts` (it asserted the welcome component). Solution deletes `nx-welcome.ts`.
- Writers: the hard-coded array lives in `App` and flows into `AccountList` through the input (D-P2A-01). The threshold MUST be written `< 10`.

## L19 · Signals, services, DI, events — 0/3 → 3/3
- Specs: `accounts/accounts-store.lesson-19.spec.ts` (accounts()/total() after setAccounts; upsert replaces by id / appends), `shared/money-pipe.lesson-19.spec.ts`
  ("100.00" → "$100.00", numbers, null → ""), `accounts/accounts-page.lesson-19.spec.ts` (cards from the store, total "150.00", click a card → `.selected` contains "Bob",
  store upsert re-renders). The page spec already provides `provideHttpClient(), provideHttpClientTesting(), provideRouter([])` so it survives L20/L21 unchanged.
- Structural (`checks/signals-shape.mjs`): `@Injectable({providedIn:'root'})`, `signal(`/`computed(`, `setAccounts`/`upsert`, no Subjects; page uses `inject(AccountsStore)`
  and no constructor-parameter injection; `(selected)=` and `| money` in the page template; card has `output<number>()`, a `(click)` (template or host), `| money`; `@Pipe({name:'money'})`.
- Solution notes: the card's click/Enter listeners are `host:` metadata (role=button, tabindex=0) so the whole card is clickable and keyboard-usable; `AccountList` forwards the
  card's `selected`; store seeds the demo accounts until L20; `total` is summed in integer cents; `MoneyPipe` wraps `formatCurrency` with `LEDGER_CURRENCY = 'CAD'` (narrow symbol "$").

## L20 · HttpClient, proxy, project.json — 0/3 → 3/3
- Specs: `accounts/accounts-api.lesson-20.spec.ts` (GET /api/accounts, GET /api/accounts/2, POST body, nothing sent without subscribe; `verify()` in afterEach),
  `accounts/accounts-page.lesson-20.spec.ts` (loads on start, flush → 2 cards + total; 500 → `.error` "could not load", no cards).
- Structural (`checks/http-shape.mjs`): adapter shape (`inject(HttpClient)`, `list/get/open`, `Observable<Account[]>`, relative `/api/accounts`, no `http://localhost:8080` literal),
  `OpenAccountRequest`, `provideHttpClient(` + `withFetch()`, page injects the api and calls `.list()`, `proxy.conf.json` parsed (`/api` → `http://localhost:8080`, `secure:false`),
  `project.json` serve target references `proxyConfig` (options or any configuration) and the executor is `@angular/build:dev-server`.
- Verified live: `nx serve --port 4299` with the backend down → `/api/accounts` = 502 from the proxy, `/nope` = SPA (D-P2A-04).

## L21 · Routing — 0/3 → 3/3
- Spec: `app.routes.lesson-21.spec.ts` (RouterTestingHarness: `/` → `/accounts`; `/accounts/2` → `AccountDetailPage` with `id() === '2'`, "#2" rendered, flush → "Bob";
  404 → "No account"; unknown URL → `NotFoundPage`; App shell has `nav a[href="/accounts"]` + `router-outlet`).
- Structural (`checks/routing-shape.mjs`): `appRoutes: Routes`, `'' → accounts` with `pathMatch:'full'`, `accounts` eager, `accounts/:id` via `loadComponent: () => import(…account-detail-page…)`,
  no static import of `AccountDetailPage` in the routes file, `**` last, `withComponentInputBinding()` in app.config, `id = input.required<string>()`, no `ActivatedRoute`, `NotFoundPage`,
  `router-outlet`/`routerLink`/`routerLinkActive` in app.html, `RouterOutlet`+`RouterLink` imported in App.
- Build output confirms a separate lazy chunk `account-detail-page` (~2 kB).

## L22 · Reactive forms (deposit) — 0/3 → 3/3
- Spec: `accounts/deposit-form.lesson-22.spec.ts` (submit disabled until amount ≥ 0.01; invalid submit → no request + `.field-error`; valid submit → `POST /api/accounts/1/deposits` body `{ amount: '25.00' }`,
  flush 201 → store balance "125.00" and text contains it; 400 ProblemDetail → `.error` contains `detail`, store untouched). Types into `input[formControlName="amount"]` with `input` events; submits via the native `submit` event.
- Structural (`checks/forms-shape.mjs`): `DepositForm` + `ReactiveFormsModule`, `nonNullable.group(`, `Validators.required`, `Validators.min(0.01)`, `inject(AccountsApi/AccountsStore)`, `.upsert(`, no `HttpClient`, `input.required<Account>`;
  template: `[formGroup]`, `formControlName="amount"`, `(ngSubmit)`, no `ngModel`, `type="number"`, `.error` + `.field-error`; `AccountsApi.deposit(id: number, amount: string)` → `/deposits`; `shared/problem-detail.ts` (`ProblemDetail`), `transactions/transaction.ts` (`Transaction`); detail page renders `<ledger-deposit-form>`.
- Solution: `problemMessage(err, fallback)` reads `detail` (+ field errors) from an `HttpErrorResponse` whose body is a ProblemDetail; the form rebuilds the account from `balanceAfter` (D-P2A-06).

## L23 · Signal Forms (transfer) — 0/3 → 3/3 (start re-verified after amending the spec twice, see below)
- Spec: `transfers/transfer-form.lesson-23.spec.ts` (same-account → "accounts must differ", no POST; amount 0 → "at least 0.01", no POST; valid → `POST /api/transfers` body `{ fromAccountId: 1, toAccountId: 2, amount: '25.00' }`,
  then `GET /api/accounts` refresh, store balances updated, receipt reference rendered; 422 insufficient-funds → `.error` contains "Insufficient funds", store untouched). Tolerates an optional initial `GET /api/accounts` (`http.match`).
- Structural (`checks/signal-forms-shape.mjs`): `@angular/forms/signals` import, no FormBuilder/FormGroup, `form(this.model, …)`, `required(`, `min(…, 0.01`, `validate(` + `valueOf(`, `submitting()`, `[formRoot]` or `submit(`,
  `inject(TransfersApi/AccountsStore)`, `toFixed(2)`; template: ≥3 `[formField]`, no formControlName/ngModel, `errors()`, `touched()`, `.error`; `TransfersApi` (`/api/transfers`, `inject(HttpClient)`); `TransferRequest`/`TransferResponse`; `'transfer'` route; nav `routerLink="/transfer"`.
- Spec amendments (start commit amended before the solution commit, nothing tagged): inputs selected by id because `[formField]` forbids a hand-written `name` attribute (NG8022); `settle()` = one macrotask + `whenStable()` because the submission action is a promise chain (D-P2A-07).
- Writers: `min`/`max`/`name`/`required`/`disabled`/`readonly` attributes are compile errors on `[formField]` hosts — the schema owns them. Build output: `transfer-form` lazy chunk ≈ 45 kB raw (Signal Forms runtime is only loaded on /transfer).

## L24 · httpResource history — 0/3 → 3/3 (start re-verified after amending the spec once)
- Spec: `transactions/transactions-page.lesson-24.spec.ts` (loading text until flush; 2 `tbody tr` rows with the date pipe applied (no raw ISO string); `@empty` "No transactions"; prev disabled on page 0,
  next → `page=1` request, next disabled on the last page, prev → `page=0`; `setInput('id','2')` → request for account 2; 404 → `.error`, no rows). Requests matched with a predicate on url + `params.get('page')`, size free.
- Structural (`checks/resource-shape.mjs`): `httpResource` from `@angular/common/http`, request OBJECT form, url template literal from `id()`, `params` with `page`, `id = input.required<string>()`, `page = signal(0)`,
  no `inject(HttpClient)`, no `subscribe(`, `.reload()`; template `isLoading()`, `.error()`, `hasValue()`, `@for … track`, `@empty`, `| date`, `| money`, buttons `.prev`/`.next`; `Page<T>`; lazy route `accounts/:id/transactions`; detail page links to it.
- Spec amendment: `TestBed.tick()` instead of `whenStable()` before the response exists (a loading resource is a pending task → whenStable waits forever). See D-P2A-08. Lazy chunk `transactions-page` ≈ 3.6 kB.

## L25 · Testing — 1/3 at start (only the workspace run passes, by design) → 3/3 at solution
- Start commit is EMPTY (`--allow-empty`, D-P2A-09): the learner writes `accounts/account-card.spec.ts`, `accounts/accounts-store.spec.ts`, `accounts/deposit-form.spec.ts`.
- Checks: (1) `checks/required-specs.mjs` + `checks/required-specs.json` — files exist, each required `it('…')` title present (also accepts `test(`, rejects `xit`/`.skip`/`.todo`),
  ≥1 `expect(` per test, imports `@angular/core/testing`; (2) `npx nx run-many -t test`; (3) `checks/sabotage.mjs` — backs up `account-card.ts` to the OS temp dir (path printed), flips the first `< 10` → `> 10`,
  runs `npx nx test ledger-web --include=**/accounts/account-card.spec.ts --skip-nx-cache`, requires exit ≠ 0 AND a `N failed` summary (a compile error is reported as a check failure, not a pass), restores in `finally`,
  on SIGINT/SIGTERM/SIGHUP and on `exit`. Negative-tested: a spec whose "below 10" case does not look at the badge makes the sabotage check fail with a pointed message; the file was restored both times (git status clean).
- Required titles (writers: print them verbatim in the lesson's RECIPE): account-card — "renders the owner name and the formatted balance", "shows the low-balance badge when the balance is below 10",
  "emits selected with the account id when clicked"; accounts-store — "computes the total of all balances", "upsert replaces an existing account and appends a new one";
  deposit-form — "posts the amount as a money string and updates the store", "shows the ProblemDetail detail when the server answers 400".

## Cross-cutting notes for lesson writers
- Every solution state was re-verified against all earlier lessons' checks (15..NN-1), `npx nx lint ledger-web` and `npx nx build ledger-web` (all green at every step). Lazy chunks confirmed in the build output for L21/L23/L24.
- Class names the specs rely on (keep them in the prose): `.badge`, `.owner`, `.balance`, `.selected`, `.error`, `.field-error`, `.success`, `.status`, `button.prev`, `button.next`; ids `#deposit-amount`, `#transfer-from`, `#transfer-to`, `#transfer-amount`.
- Zoneless testing recipe used throughout: `TestBed.createComponent` → `componentRef.setInput` → `await fixture.whenStable()`; DOM events (`input`, `blur`, `submit`, `click`) instead of calling methods; `TestBed.tick()` for resource effects; a macrotask `settle()` when a promise chain (Signal Forms submission) sits between the event and the render.
- Unverified: nothing functional. Not exercised against the live Spring backend (the API lessons 09–17 are built by another agent); all HTTP shapes follow `course/content/_shared/ledger-api-shapes.md` exactly.
- Root-repo housekeeping for the orchestrator: `reference-angular/` shows as untracked in the root repo (not in `.gitignore`; I did not touch `.gitignore`). My `course/content/lessons/21-routing` check files were swept into the backend agent's "Lesson 15 checks" commit (ec09ee3) before my own commit — content is identical, nothing to fix.
