# Lesson 39 — answer-key notes (P2)

**What the app can do after this lesson:** the browser shows the notifications. Alice's account page has a Notifications panel (list + Refresh + "Download this month's statement"), fed by the Express service through a SECOND generated Angular client; the dev server now fronts two backends (`/api` → :8080, `/notify` → :3001). Verified in a real browser (Chromium via Playwright, all three processes on their default ports) — see lesson 44's notes for the captured run.

## Start delta (`lesson-38-solution..lesson-39-start`, 3 files)
- NEW `apps/notifications/src/statements.lesson-39.spec.ts` (supertest, 6 tests): `GET /statements/1?month=2026-12` → 200 `text/plain`, `Content-Disposition` matching `/^attachment; filename="?statement-1-2026-12\.txt"?$/`, only that account and month, oldest first; totals exact (`Sent: 40.20` from 40.00 + 0.20, `Received: 0.10`, `Entries: 3`); empty month → 200 containing "No entries"; missing/malformed month and non-numeric id → 400 problem with `errors[].field`.
- NEW `libs/web/feature-accounts/src/lib/notifications-panel.lesson-39.spec.ts` (7 tests): provides `provideNotificationsApi('/notify')`, expects `GET /notify/notifications?accountId=1`; `.notification` entries in the order returned; empty state `/no notifications/i`; `button.refresh` triggers a second request; changing the `accountId` input reloads; a 502 shows `.error`; `a.statement` href matches `/notify/statements/1?month=YYYY-MM` and has `download`. **Fixed for the learner:** file `notifications-panel.ts` exporting `NotificationsPanel`, required input `accountId: number`, CSS hooks `.notification`, `button.refresh`, `.error`, `a.statement`.
- EDITED (policy) `apps/ledger-web/src/app/app.routes.lesson-18.spec.ts`: provides the notifications client and flushes the panel's request after the account loads (the detail page now makes a second HTTP call; `http.verify()` would fail otherwise). Until the learner creates `libs/notifications-client`, this spec does not compile — same situation as lesson 26's edit.

## Solution delta
1. Express: `src/routes/statements.ts` (`statementsRouter(store)`, `renderStatement`, money summed in integer cents with `BigInt` — `toCents("40.00") = 4000n`), mounted in `app.ts` with `app.use('/statements', statementsRouter(store))`. `res.attachment('statement-1-2026-12.txt')` then `res.type('text/plain').send(text)`.
2. `libs/notifications-client/` — copied from `libs/api-client` and renamed (the honest way a second client is made): `project.json` (`generate`: same `typescript-angular` options as lesson 26 with `-i libs/notifications-contract/openapi/notifications-api.yaml`, cached, inputs = the notifications contract; `build`: `@nx/angular:ng-packagr-lite`, `dependsOn: ["generate"]`; tags `type:client`, `scope:web`; `implicitDependencies: ["notifications-contract"]`), `ng-package.json`, `package.json` (`@ledger/notifications-client`), three tsconfigs, `.openapi-generator-ignore`, `src/index.ts` (`export * from './generated'`). `.gitignore` += `libs/notifications-client/src/generated/`; `tsconfig.base.json` path `@ledger/notifications-client`.
   Generated (real): `api/{notifications,statements,health}.service.ts` (+ `…serviceInterface.ts`), `model/{notification,new-notification,notification-type,health,field-error,problem-detail}.ts`, `provide-api.ts`, `variables.ts`, `configuration.ts`.
3. `libs/web/feature-accounts`: `notifications-panel.ts|.html|.css`; `account-detail-page.ts|.html` renders `<ledger-notifications-panel [accountId]="account.id" />` inside the `@if (account(); as account)` block; `package.json` peerDependencies += `"@ledger/notifications-client": "0.0.1"` (the `@nx/dependency-checks` lint rule demands it).
4. `apps/ledger-web`: `proxy.conf.json` += `"/notify": { "target": "http://localhost:3001", "secure": false, "pathRewrite": { "^/notify": "" } }`; `app.config.ts` += `provideNotificationsApi('/notify')` (`import { provideApi as provideNotificationsApi } from '@ledger/notifications-client'`); `project.json`: the three `dependsOn` generate entries now list `["api-client", "notifications-client"]`.

## Facts the lesson needs (all observed)
- **Two `provideApi`, two `BASE_PATH` tokens.** Each generated client has its own `variables.ts` with `export const BASE_PATH = new InjectionToken<string>('basePath')`. Same description string, different objects → different DI keys; providing `''` for one and `'/notify'` for the other cannot collide. The name clash is only at import time, hence the alias.
- Without a provided base path the generated service falls back to the contract's `servers[0].url` (`http://localhost:3001`) → a cross-origin request from :4200 → CORS failure (Express sends no CORS headers). That is why `/notify` exists. NOT run in a browser here; the fallback is visible in the generated `configuration.ts`/`BaseService`.
- **`pathRewrite` is honoured by the Angular dev server**: `node_modules/@angular/build/src/utils/load-proxy-config.js` converts a `pathRewrite` object into Vite's `rewrite` function ("Replace `pathRewrite` field with a `rewrite` function"). Real check with all processes up: `curl -si localhost:4200/notify/health` → `HTTP/1.1 200 OK … {"status":"UP","notifications":0}`; without the rewrite Express would get `/notify/health` and answer its own 404 problem document (not run).
- **`rxResource`, not `httpResource`.** CURRICULUM names `httpResource + reload()`, but `httpResource` takes a request description (URL), and this lesson's point is to call the GENERATED service, which returns an `Observable`. `rxResource({ params: () => this.accountId(), stream: ({ params: accountId }) => this.notificationsApi.listNotifications({ accountId }) })` from `@angular/core/rxjs-interop` gives the same signal surface (`value()`, `hasValue()`, `isLoading()`, `error()`, `reload()`). Contrast it with lesson 21's `httpResource` in one sentence. API confirmed in `node_modules/@angular/core/types/rxjs-interop.d.ts` (`interface RxResourceOptions … stream: (params: ResourceLoaderParams<R>) => Observable<T>`; its doc comment warns about `NG0991` when the stream completes without emitting).
- The statement link is a plain `<a [href] download>` built from the injected `BASE_PATH` (`/notify/statements/1?month=2026-12`), not an HttpClient call: the browser does the download; `Content-Disposition: attachment` names the file. Consequence: interceptors do not run for it (no bearer token, no `X-Request-Id` from lesson 44's interceptor — Express generates one).
- **Real response** (bundle on :13903, two notifications posted first):
  ```
  GET /statements/1?month=2026-12
  HTTP/1.1 200 OK
  Content-Type: text/plain; charset=utf-8
  Content-Disposition: attachment; filename=statement-1-2026-12.txt

  Ledger statement
  Account: 1
  Month:   2026-12

  2026-12-12        -40.00  LDG-3F2A-40.00  You sent 40.00 to account 2
  2026-12-12         -0.20  LDG-3F2A-0.20  You sent 0.20 to account 2

  Entries:  2
  Sent:     40.20
  Received: 0.00
  ```
  **Express 5 writes the filename UNQUOTED** when it is a plain token (`filename=statement-1-2026-12.txt`). My first spec asserted the quoted form and failed: `Expected: "attachment; filename="statement-1-2026-12.txt""  Received: "attachment; filename=statement-1-2026-12.txt"`. The contract's description of that header (written in lesson 37) shows quotes; both forms are valid — mention it, do not "fix" the learner's output.
- `0.1 + 0.2` trap, Ledger-flavoured: the spec posts 40.00 and 0.20 and demands `40.20`; summing with `Number` would also print 40.20 here after `toFixed(2)`, so the test does not by itself force BigInt — the lesson should argue from the money rule (lesson 11), not claim the test catches floats.
- Polling vs push is prose only (the Refresh button is manual pull); nothing built.
- The notifications service is unauthenticated: bob can open `/notify/notifications?accountId=1`. Say so (GOTCHA); fixing it (verify the JWT in Express) is out of scope.

## Checks (5)
`vitest-statements` (`nx test notifications` + the lesson spec alone) · `generate-client` (delete output, generate, files exist, second run is a cache hit) · `panel-shape` (proxy rule + rewrite; client project shape, ignore, alias, no stray files; app.config provides both clients; ledger-web dependsOn; panel uses `NotificationsService.listNotifications`, no hand-written URL, `reload()`, selector; detail page renders it; peerDependency; Express mounts `/statements`; graph edges `web-feature-accounts → notifications-client → notifications-contract`, none from `web-ui`) · `vitest-panel` (`nx run-many -t test --exclude=ledger-api` + the lesson spec alone) · `lint-and-build` (`nx run-many -t lint` + `nx build ledger-web`).
Note on check design: "second run is a cache hit" must NOT use `--skip-nx-cache` on the first run (that flag also skips WRITING the cache; my first version was flaky for that reason — fixed in lessons 37 and 39).

## Deviations from CURRICULUM.md
- `rxResource` instead of `httpResource` (above). `app.config.ts` is edited (as listed); `apps/notifications/src/app.ts` too.
- The second client is a buildable library like `api-client` (needed because `web-feature-accounts` is buildable: `enforceBuildableLibDependency`).

## Docs
- Fetched live 2026-12-12: https://angular.dev/tools/cli/serve returned only the app shell to curl (client-rendered) — **the proxy/pathRewrite documentation was NOT read**; behaviour is verified against the installed `@angular/build` 22.2.6 source and a real request. The writer must open the page in a browser before quoting it.
- NOT fetched: expressjs.com `res.attachment` reference, angular.dev rxResource guide (`ecosystem/rxjs-interop#using-rxresource-for-async-data` is the link named in the d.ts).

## Writer notes (2026-12-13, lesson.md / quiz.json / hints.json)
- Measured on a scratch worktree of lesson-39-solution (Express on :13901, `nx serve ledger-web --port=14239 --proxy-config=<scratch>`): `/notify/notifications?accountId=1` with (a) no `/notify` rule → `200 text/html` index.html; (b) rule without `pathRewrite` → Express `404 application/problem+json` "No route for GET /notify/notifications"; (c) full rule → 200 JSON. Express stopped → dev server `502 Bad Gateway`, `text/plain`. Statement for account 1 with 40.00 + 0.20 sent and 0.10 received: `content-length: 292`, `Sent: 40.20`, `Received: 0.10`. `Number` sum of the three = `40.300000000000004`. Specs: statements 6 passed, panel 7 passed; second generate = cache hit.
- Docs fetched live: angular.dev/tools/cli/serve (restart quote), vite.dev server.proxy (`rewrite`, http-proxy-3), angular.dev InjectionToken (description "used only for debugging purposes"; same instance), angular.dev rxResource ("Like resource but uses an RxJS based loader…", stable since v22.0), expressjs.com/en/5x/api/response (res.attachment quote), MDN `<a download>` (same-origin only).
- Not run, stated from code or general behaviour: the HttpClient JSON-parse error when the dev server answers index.html (case a) in a real browser; removing `provideNotificationsApi('/notify')` → absolute `http://localhost:3001/…` request blocked by CORS (from the generated `BaseService` default); the Montreal year-end month example is arithmetic (20:00 EST = 01:00 UTC).
- Figures 39.1–39.7: boxes, panels (3 snapshots), tree, boxes (two tokens), timeline (rxResource states), compare (pull vs push), sequence (statement download). Render-check passed on the running course server. No kit limitation hit; the timeline needed ≤ 6 one-unit segments at width 520 to avoid label collisions.
