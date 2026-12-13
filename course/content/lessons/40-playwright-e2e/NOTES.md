# Lesson 40 — answer-key notes (P2)

**What the app can do after this lesson:** nothing new for a user — but one command (`npx nx e2e ledger-web-e2e`) starts all three processes on dedicated ports, drives a real Chromium through login → transfer → notification, and stops everything. It is the first test in the course that crosses every tier.

## Start delta (`lesson-44-solution..lesson-40-start`, 1 file)
- NEW `apps/ledger-web-e2e/src/transfer.spec.ts` (course-owned, 5 serial tests): a stranger visiting `/accounts` lands on `/login?returnUrl=…`; a wrong password shows a `role=alert` and stays on `/login`; alice logs in (banner contains `alice`), sends 40 from 1 to 2 → response 201, the response's `x-request-id` equals the request's (a 36-character UUID), receipt contains `Sent $40.00 from #1 to #2` and the reference; `/accounts/1` shows balance `$60.00`, exactly one notification containing `You sent 40.00 to account 2` and the reference, statement link href `/notify/statements/1?month=YYYY-MM`; bob logs in, `/accounts/2` shows `$90.00` and `You received 40.00 from account 1`; bob's 5000 transfer shows an alert, no receipt, balance still `$90.00`, still one notification.
- **The spec fixes the page-object API** (it is printed in the spec's header comment): `new LoginPage(page)` `.goto()` `.login(username, password)` `.error`; `new TransferPage(page)` `.goto()` `.send(fromAccountId, toAccountId, amount)` `.receipt` `.error`; `new AccountPage(page)` `.goto(accountId)` `.balance` `.notifications` `.refresh` `.statementLink` — files `src/pages/{login,transfer,account}.page.ts`.
- At the start state there is no project: `npx nx e2e ledger-web-e2e` → "Cannot find project".

## Solution delta
- `apps/ledger-web-e2e/`: `project.json` (name, `tags: ["type:e2e", "scope:web"]`, `implicitDependencies: ["ledger-web", "ledger-api", "notifications"]`, NO targets), `playwright.config.mts`, `tsconfig.json`, `eslint.config.mjs`, `src/pages/*.page.ts`.
- `nx.json`: plugin `{ "plugin": "@nx/playwright/plugin", "options": { "targetName": "e2e" } }` → the `e2e` target is INFERRED from the config file (callback to lesson 36). `npx nx show project ledger-web-e2e --json`: `e2e` = `nx:run-commands`, `{ cwd: "apps/ledger-web-e2e", command: "playwright test" }`, `cache: true`, inputs `default, ^production, …, { externalDependencies: ["@playwright/test"] }, { env: "CI" }`, outputs `dist/.playwright/apps/ledger-web-e2e/{test-output,playwright-report,blob-report}`. `lint` is inferred too (`eslint .`).
- `apps/ledger-web/project.json`: serve configuration `"e2e": { "buildTarget": "ledger-web:build:development", "port": 14200, "proxyConfig": "apps/ledger-web/proxy.e2e.conf.json" }`; NEW `apps/ledger-web/proxy.e2e.conf.json` (`/api` → `http://localhost:18080`, `/notify` → `http://localhost:13001` + the same `pathRewrite`).
- `eslint.config.mjs`: depConstraint `{ sourceTag: 'type:e2e', onlyDependOnLibsWithTags: [] }`.

## playwright.config.mts (what the lesson explains line by line)
- `...nxE2EPreset(import.meta.dirname, { testDir: './src', openHtmlReport: 'never' })` — from `@nx/playwright/preset`; it only sets `testDir`, `outputDir` and the HTML reporter under `dist/.playwright/…` (where the inferred target's `outputs` expect them).
- `fullyParallel: false`, `workers: 1`, `retries: 0`; `use: { baseURL: 'http://localhost:14200', trace: 'retain-on-failure' }`; one project `chromium` (`devices['Desktop Chrome']`).
- `webServer` (array of three, all `reuseExistingServer: false`):
  1. `notifications`: `node apps/notifications/src/main.ts`, `env: { PORT: '13001' }`, `url: http://localhost:13001/health`, timeout 30 s.
  2. `ledger-api`: `./mvnw -q -B -ntp -pl ledger-app -am spring-boot:run -Dspring-boot.run.arguments="--server.port=18080 --ledger.notifications.base-url=http://localhost:13001"`, `cwd: apps/ledger-api`, `url: http://localhost:18080/api/bank`, timeout 180 s. Fresh in-memory H2 per run → Alice 100.00, Bob 50.00 every time.
  3. `ledger-web`: `npx nx serve ledger-web --configuration=e2e`, `url: http://localhost:14200`, timeout 180 s.
- `env` given to a webServer is MERGED with the inherited environment (the Express process found `node` and got `PORT`); verified by the run, and the docs say "Defaults to inheriting process.env with PLAYWRIGHT_TEST=1 added".

## Real output
```
> nx run ledger-web-e2e:e2e
> playwright test
[ledger-web] Prebundling has been configured but will not be used because caching has been disabled.
Running 5 tests using 1 worker
·····
  5 passed (12.8s)
 NX   Successfully ran target e2e for project ledger-web-e2e
```
Wall time 15.0 s with warm Maven/Angular caches (the first, cold run took 16.8 s here; on a cold `~/.m2`/`target` expect a minute or more — hence the 180 s timeouts). After the run: `lsof -ti tcp:13001,18080,14200` → nothing; no `spring-boot:run`, `nx serve` or `node …main.ts` process left (checked with `pgrep`). Playwright's default shutdown is "the process group is forcefully SIGKILLed" — that is what takes Maven's forked JVM down with it.

## Real errors hit while building (use them)
1. **`playwright.config.ts` does not load.** `NX Failed to process project graph. An error occurred while processing files for the @nx/playwright/plugin plugin (Defined at nx.json#plugins[2]). - apps/ledger-web-e2e/playwright.config.ts: … could not be loaded under Node's native TypeScript stripping (__dirname is not defined in ES module scope). Install @swc-node/register and @swc/core (or ts-node) to enable the swc/ts-node fallback, or Set NX_PREFER_NODE_STRIP_TYPES=false …`. Fix: name the file `playwright.config.mts` and use `import.meta.dirname` (what Nx's own generator emits, with a comment explaining it). Note the blast radius: a broken config file breaks EVERY nx command (the graph cannot be computed), not just `e2e`.
2. **Strict mode.** `await expect(page.getByText('alice')).toBeVisible()` failed: the locator matched more than one element (the user name in the top bar and other text). Replaced by `expect(page.getByRole('banner')).toContainText('alice')`. A locator must resolve to ONE element — good Common trap ("getByText is not 'find any'").
3. **The cached e2e target.** Because the inferred target is `cache: true`, a second `npx nx e2e ledger-web-e2e` with unchanged inputs prints the previous result from the cache without starting a browser. Fine for CI, surprising while learning; `--skip-nx-cache` forces a real run (the check uses it).

## Why not the generator (D-P2M-04)
`npx nx g @nx/playwright:configuration --project=ledger-web-e2e --directory=src --skipInstall --webServerCommand=… --webServerAddress=…` was run for real: it created `playwright.config.mts` (three browser projects, `reuseExistingServer: true`, `getReadyUrl` from `@nx/devkit`), `src/example.spec.ts`, `eslint.config.mjs` with `eslint-plugin-playwright`, added the plugin entry to nx.json and `ms-playwright.playwright` to `.vscode/extensions.json` — and ran `npm install`, adding `eslint-plugin-playwright ^1.6.2`, `@nx/devkit 24.0.5` and `@types/node ^22.0.0` (replacing the installed 26.6.6; "added 3 packages, removed 1 package, changed 2 packages"). Reverted (`git checkout package.json package-lock.json` + `npm install`); the answer key keeps the generated config's skeleton and the plugin entry, written by hand. Only Chromium is installed on this machine (`~/Library/Caches/ms-playwright/chromium-1254`), so firefox/webkit projects would fail.

## Checks (2)
- `e2e-shape` (+ `nx lint ledger-web-e2e`): project name/tags/implicit dependencies; config file present; `webServer` array with ≥3 entries, none reusing servers; ports 14200/18080/13001 present and none of 4200/8080/3001/4300/4310; `baseURL`; `spring-boot:run` with `--server.port` and `--ledger.notifications.base-url`; `workers: 1`; the three page objects exist, use `getByRole`/`getByLabel`, no `waitForTimeout`; the spec exists; ledger-web `serve.configurations.e2e` (port 14200, a proxy file with both rules); dev proxy untouched; plugin registered; `nx show project` has an `e2e` target running `playwright test`.
- `e2e` (`checks/e2e.mjs`): refuses to start if 14200/18080/13001 are in use; runs `npx nx e2e ledger-web-e2e --skip-nx-cache`; afterwards each port must have no listener (anything found is killed and the check fails). Timeout 600 s.
- Lesson 17's `http-shape` check was generalised: every `proxyConfig` referenced by the serve target must exist and one of them must be `proxy.conf.json` (it used to require ALL to be named `proxy.conf.json`).

## Deviations from CURRICULUM.md
`.mts` config; three web servers (two in the curriculum, written before the notifications service was in the e2e path); page helpers named `*.page.ts`; the `e2e` target is inferred, not declared.

## Docs fetched live (2026-12-13)
- https://playwright.dev/docs/test-webserver — "Use the webServer property in your Playwright config to launch a development web server during the tests."; `reuseExistingServer`: "If false, it will throw if an existing process is listening on the port or url."; `gracefulShutdown`: "If unspecified, the process group is forcefully SIGKILLed."; `url`: "expected to return a 2xx, 3xx, 400, 401, 402, or 403 status code when the server is ready"; `timeout` default 60000; "It is also recommended to specify the baseURL in the use: {} section of your config".
- `node_modules/@nx/playwright/dist/src/utils/preset.js` (doc comment: pass `import.meta.dirname` for the generated `.mts`, `__filename` for CJS configs).
- NOT fetched: playwright.dev intro/locators pages, nx.dev Playwright page — fetch before quoting (strict mode, auto-waiting, role locators are described here from behaviour).
