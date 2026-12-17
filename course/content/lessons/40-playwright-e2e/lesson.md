---
id: "40"
slug: "40-playwright-e2e"
title: "End-to-end tests with Playwright"
phase: 8
minutes: 95
concepts:
  - { name: "Playwright — Installation and first test", url: "https://playwright.dev/docs/intro" }
  - { name: "Playwright — Web server (webServer)", url: "https://playwright.dev/docs/test-webserver" }
  - { name: "Playwright — Locators (role locators, strictness)", url: "https://playwright.dev/docs/locators" }
  - { name: "Playwright — Auto-waiting (actionability)", url: "https://playwright.dev/docs/actionability" }
  - { name: "Playwright — Assertions (auto-retrying)", url: "https://playwright.dev/docs/test-assertions" }
  - { name: "Playwright — Parallelism, workers and serial mode", url: "https://playwright.dev/docs/test-parallel" }
  - { name: "Playwright — Isolation (browser contexts)", url: "https://playwright.dev/docs/browser-contexts" }
  - { name: "Playwright — Trace viewer", url: "https://playwright.dev/docs/trace-viewer" }
  - { name: "Playwright — page.waitForResponse", url: "https://playwright.dev/docs/api/class-page#page-wait-for-response" }
  - { name: "Nx — Playwright (@nx/playwright)", url: "https://nx.dev/docs/technologies/test-tools/playwright/introduction" }
files:
  - "apps/ledger-web-e2e/project.json"
  - "apps/ledger-web-e2e/playwright.config.mts"
  - "apps/ledger-web-e2e/tsconfig.json"
  - "apps/ledger-web-e2e/eslint.config.mjs"
  - "apps/ledger-web-e2e/src/pages/login.page.ts"
  - "apps/ledger-web-e2e/src/pages/transfer.page.ts"
  - "apps/ledger-web-e2e/src/pages/account.page.ts"
  - "apps/ledger-web/project.json"
  - "apps/ledger-web/proxy.e2e.conf.json"
  - "nx.json"
  - "eslint.config.mjs"
prereqs: ["44", "39", "36", "35", "30", "22", "17"]
figures: 8
---

:::questions
1. **Four seconds of tests, eighteen of run.** The five tests in `transfer.spec.ts` take 3.85 seconds of browser time between them; the run reports `5 passed (17.7s)`. Where do the other 14 seconds go, and why is Spring 9.0 of them and Express 0.4?
2. **One name, two elements.** After Alice logs in, `expect(page.getByText('alice')).toBeVisible()` fails with `strict mode violation: getByText('alice') resolved to 2 elements`, though only one element says `alice`. What is the other, and why did the same line sometimes pass?
3. **A pass in 0.8 seconds.** Run `npx nx e2e ledger-web-e2e --output-style=static` twice: the second prints the same `5 passed (18.6s)` and returns after 0.8 s. With port 13001 taken, `playwright test` stops after 0.6 s. Which of these started a browser?

*Write a guess down. The first answer is a queue; the second, a match that ignores case; the third, a cache that replays a terminal.*
:::

## Where Ledger stands: every tier tested, never all at once

Seven phases built the bank: Maven and Spring Boot (01–08), persistence (09–14), the Angular app (15–22), one contract for both tiers (23–27), JWT login (28–31), Nx libraries (32–36) and the Express notifications service (37–39). Lesson 44 followed Alice's 40.00 transfer to Bob through all three processes by hand: three terminals, a browser, our eyes. Phase 8 ships the bank; before it is packaged (41) and released (42), this lesson turns that walkthrough into one command, `npx nx e2e ledger-web-e2e`, which starts the three processes, drives Chromium through login, transfer and notification, and stops everything (Figure 40.1).

```diagram
{
  "figure": "40.1",
  "type": "boxes",
  "width": 520,
  "caption": "Phase 8 adds one project that owns no application code: it starts the three processes Ledger is made of and drives them through the browser.",
  "look": "Look at the crimson box: its only outgoing arrow goes into the Angular app. It never calls Spring or Express directly; everything it learns, it learns from the page.",
  "legend": [
    { "role": "build", "label": "test tooling" },
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "infra", "label": "database" },
    { "state": "current", "label": "this lesson" }
  ],
  "nodes": [
    { "id": "e2e", "label": "ledger-web-e2e", "sub": "Playwright + Chromium", "role": "build", "state": "current", "mono": true, "x": 0, "y": 0, "w": 170, "h": 46 },
    { "id": "web", "label": "ledger-web", "sub": "ng serve :14200", "role": "frontend", "state": "built", "mono": true, "x": 0, "y": 120, "w": 170, "h": 46 },
    { "id": "api", "label": "ledger-api", "sub": "spring-boot:run :18080", "role": "backend", "state": "built", "mono": true, "x": 0, "y": 250, "w": 170, "h": 46 },
    { "id": "h2", "label": "H2, in memory", "sub": "fresh every run", "role": "infra", "state": "built", "x": 0, "y": 370, "w": 170, "h": 42 },
    { "id": "notif", "label": "notifications", "sub": "node main.ts :13001", "role": "backend", "state": "built", "mono": true, "x": 340, "y": 250, "w": 180, "h": 46 }
  ],
  "edges": [
    { "from": "e2e", "to": "web", "label": "drives" },
    { "from": "web", "to": "api", "label": "/api/**", "mono": true },
    { "from": "web", "to": "notif", "label": "/notify/**", "mono": true },
    { "from": "api", "to": "notif", "label": "after commit" },
    { "from": "api", "to": "h2", "label": "SQL" }
  ],
  "notes": [ { "x": 220, "y": 10, "w": 300, "text": "webServer starts all three, then kills them" } ]
}
```

## Every test so far stopped at a seam

A grep at the solution counts 97 JUnit `@Test` methods and 94 Vitest `it`/`test` calls, and each fakes a neighbour: lesson 22's specs answer HTTP with `HttpTestingController`, the `@WebMvcTest` slices mock the service, lesson 38 replaced Express with `MockRestServiceServer`. That makes them fast and precise, and blind to bugs that live between two tiers. Lesson 39's proxy file without a `/notify` rule answered `200` with `index.html` while every unit test passed. An **end-to-end test** (e2e) fakes nothing: real browser, real dev server, real Spring with its database, real Express. It finds wiring bugs and pays in seconds, which is why Ledger has five and not five hundred (Figure 40.2).

```diagram
{
  "figure": "40.2",
  "type": "stack",
  "width": 520,
  "caption": "Ledger's tests form a pyramid: many fast tests that each fake a neighbour, and a handful at the top that fake nothing and take seconds each.",
  "look": "Look at the second line of each layer: only the top one says nothing faked. It is the only layer that can see a wrong proxy file.",
  "legend": [
    { "role": "build", "label": "Playwright" },
    { "role": "backend", "label": "JUnit" },
    { "role": "frontend", "label": "Vitest" }
  ],
  "layers": [
    { "id": "e2e", "label": "end-to-end: transfer.spec.ts", "sub": "5 tests, nothing faked", "role": "build", "accent": true },
    { "id": "junit", "label": "JUnit: slices and @SpringBootTest", "sub": "97 tests, Express mocked or absent", "role": "backend" },
    { "id": "vitest", "label": "Vitest specs", "sub": "94 tests, the other tier faked", "role": "frontend" }
  ],
  "side": [
    { "layer": "e2e", "text": "seconds each" },
    { "layer": "vitest", "text": "milliseconds each" }
  ]
}
```

:::keyidea An e2e test replaces nothing, so it finds what lies between
A unit test checks that a part works; an end-to-end test checks that the parts are plugged into each other. Keep that layer small and aim it at paths that cross every seam.
:::

**Playwright** (`@playwright/test` 1.65) is a test runner plus a library that drives Chromium, Firefox and WebKit. A spec reads like Vitest, `test('…', async ({ page }) => { … })`, where `page` is a browser tab handed to you the way pytest hands you a fixture you name as a parameter. Only Chromium is installed here, so the configuration declares one browser project.

## Playwright starts the bank before the first test

**`webServer`** is how Playwright launches the app "during the tests". Ledger needs three processes, so it is an array:

```typescript
import { defineConfig, devices } from '@playwright/test';
import { nxE2EPreset } from '@nx/playwright/preset';
import path from 'node:path';

// A .mts file is always an ES module: there is no __dirname, import.meta.dirname is its replacement.
const workspaceRoot = path.resolve(import.meta.dirname, '../..');

// Dedicated e2e ports: the suite never touches (or is confused by) a dev server you left running on 4200/8080/3001.
const WEB_PORT = 14200;
const API_PORT = 18080;
const NOTIFICATIONS_PORT = 13001;

export default defineConfig({
  // Nx's preset only decides WHERE results go (dist/.playwright/apps/ledger-web-e2e/…) and which reporter writes them.
  ...nxE2EPreset(import.meta.dirname, { testDir: './src', openHtmlReport: 'never' }),
  // One bank, one database, tests that build on each other's money: run them one at a time, in file order.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  use: {
    baseURL: `http://localhost:${WEB_PORT}`, // page.goto('/transfer') resolves against this
    trace: 'retain-on-failure', // a failed test leaves a trace.zip: npx playwright show-trace <file>
  },
  // Playwright starts all three processes before the first test, waits until each `url` answers, and kills
  // the process groups afterwards. reuseExistingServer: false = refuse to run against something already on the port.
  webServer: [
    {
      name: 'notifications',
      command: 'node apps/notifications/src/main.ts',
      cwd: workspaceRoot,
      env: { PORT: String(NOTIFICATIONS_PORT) },
      url: `http://localhost:${NOTIFICATIONS_PORT}/health`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      name: 'ledger-api',
      // A fresh in-memory database on every run: Alice has 100.00 and Bob 50.00 again (migrations V2, V6, V7).
      command: `./mvnw -q -B -ntp -pl ledger-app -am spring-boot:run -Dspring-boot.run.arguments="--server.port=${API_PORT} --ledger.notifications.base-url=http://localhost:${NOTIFICATIONS_PORT}"`,
      cwd: path.join(workspaceRoot, 'apps/ledger-api'),
      url: `http://localhost:${API_PORT}/api/bank`,
      reuseExistingServer: false,
      timeout: 180_000, // a cold Maven build + Spring start
    },
    {
      name: 'ledger-web',
      // The `e2e` serve configuration (apps/ledger-web/project.json): port 14200 and a proxy to the two ports above.
      command: 'npx nx serve ledger-web --configuration=e2e',
      cwd: workspaceRoot,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
```

Each entry is a process plus a readiness test. Playwright runs **`command`** in **`cwd`**, then requests **`url`** until it answers "a 2xx, 3xx, 400, 401, 402, or 403 status code"; Spring's entry uses `/api/bank`, the endpoint lesson 28 left public. **`timeout`** (default 60,000 ms) is raised to 180 s for a cold Maven build. **`env`** is merged into the inherited environment (Express found `node` on the `PATH` and read `PORT`). **`name`** prefixes the process's output, as in `[ledger-web] Prebundling has been configured…`.

The Spring command is lesson 7's `spring-boot:run` with quiet flags (`-q` quiet, `-B` batch, `-ntp` no download progress) and two application arguments: its port, and where lesson 38's client should post. H2 starts empty and Flyway seeds it, so every run begins with Alice at 100.00 and Bob at 50.00, and the tests can assert exact balances.

:::worked Where the fourteen seconds go
With `DEBUG=pw:webserver` and the list reporter, trace the run that reported `5 passed (17.7s)`. Times are relative to the first `Starting WebServer process`.

**Solution.** Each server is started, then polled after 100, 250 and 500 ms, then every second.

| t (s) | log line | process |
|---|---|---|
| 0.00 | `Starting WebServer process node apps/notifications/src/main.ts` | notifications |
| 0.37 | `WebServer available` | notifications |
| 0.37 | `Starting WebServer process ./mvnw -q -B -ntp …` | ledger-api |
| 9.35 | `WebServer available` | ledger-api |
| 9.35 | `Starting WebServer process npx nx serve ledger-web --configuration=e2e` | ledger-web |
| 13.23 | `WebServer available` | ledger-web |
| 13.2–17.7 | `✓ 1 … ✓ 5` | Chromium |

Look at the first column: each server starts when the previous one is available. Spring's 9.0 s is three things in a row: Maven walking the `-am` reactor (resources and compiler up-to-date checks) before it forks the JVM, Spring's own start, and the wait for the next one-second poll. A re-run with Spring's log visible split a 7.0 s start into 3.2 s of Maven, `Started LedgerApplication in 2.722 seconds` and 0.9 s of polling. Express is one Node process reading TypeScript directly (lesson 37).
:::

```diagram
{
  "figure": "40.3",
  "type": "timeline",
  "width": 520,
  "caption": "The three servers start one after another in array order, and the five tests get the last quarter of the run.",
  "look": "Look at where each row begins: exactly where the row above it ends. Nothing overlaps until the tests run against all three at once.",
  "legend": [
    { "role": "backend", "label": "backend process" },
    { "role": "frontend", "label": "Angular dev server" },
    { "role": "build", "label": "Playwright tests" }
  ],
  "rows": [
    { "label": "notifications", "segments": [ { "from": 0, "to": 0.4, "role": "backend" } ] },
    { "label": "ledger-api", "segments": [ { "from": 0.4, "to": 9.4, "label": "Maven + Spring start", "role": "backend", "accent": true } ] },
    { "label": "ledger-web", "segments": [ { "from": 9.4, "to": 13.2, "label": "ng serve", "role": "frontend" } ] },
    { "label": "tests", "segments": [ { "from": 13.2, "to": 17.7, "label": "5 tests", "role": "build" } ] }
  ],
  "ticks": [0, 4, 8, 12, 16],
  "markers": [ { "t": 13.2, "label": "all ready" } ]
}
```

:::trap Launched simultaneously is not started in parallel
The docs say several web servers "can be launched simultaneously by providing an array". They run together during the tests, but they are started one at a time, in array order: the runner sets each one up as a plugin, in sequence (`playwright/lib/runner/index.js`). Start-up times add up.
:::

:::yourturn Does the order matter?
(a) Swap the first two entries so Maven starts first. What happens to the total time? (b) Could any order make a test fail? (c) Which single change would cut the most time from a warm run?

---

(a) Nothing measurable: the start-up is a sum, 0.4 + 9.0 + 3.9 seconds in any order. (b) No. Spring calls Express only after a transfer commits, and the dev server forwards `/api` and `/notify` only when the browser asks; by then all three are ready. Order would matter only if a process contacted another while starting. We checked the extreme case, the array fully reversed (dev server, Spring, Express): `5 passed (14.9s)`. (c) Spring's 9.0 s, of which about half is Maven checking the reactor before `spring-boot:run` forks the JVM. Running a prebuilt jar (lesson 41 builds one) removes that, at the price of testing a jar this run did not build.
:::

## Dedicated ports keep your dev session out of the test

If the suite used 4200, 8080 and 3001, it would collide with the servers you develop against or, worse, test them: your H2, with the transfers you made by hand. So the run gets its own ports and **`reuseExistingServer: false`**: "it will throw if an existing process is listening on the port or url." The Angular side needs a serve **configuration** named `e2e` in `apps/ledger-web/project.json`:

```json
"e2e": {
  "buildTarget": "ledger-web:build:development",
  "port": 14200,
  "proxyConfig": "apps/ledger-web/proxy.e2e.conf.json"
}
```

`proxy.e2e.conf.json` is lesson 39's proxy file with `/api` → `http://localhost:18080` and `/notify` → `http://localhost:13001`, keeping `"pathRewrite": { "^/notify": "" }` (Figure 40.4).

```diagram
{
  "figure": "40.4",
  "type": "compare",
  "width": 520,
  "caption": "Your dev session and the e2e run use six different ports and two proxy files, so both can run at the same time without either seeing the other's data.",
  "look": "Look at the two dev-server boxes: the same command with a different configuration name, and therefore a different proxy file.",
  "legend": [
    { "role": "frontend", "label": "Angular dev server" },
    { "role": "backend", "label": "Spring Boot / Express" }
  ],
  "left": { "title": "(a) nx serve ledger-web", "spec": { "type": "boxes",
    "nodes": [
      { "id": "web", "label": ":4200", "sub": "proxy.conf.json", "role": "frontend", "mono": true, "x": 40, "y": 0, "w": 150, "h": 44 },
      { "id": "api", "label": ":8080", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 95, "h": 40 },
      { "id": "nt", "label": ":3001", "role": "backend", "mono": true, "x": 135, "y": 120, "w": 95, "h": 40 }
    ],
    "edges": [ { "from": "web", "to": "api", "label": "/api", "mono": true }, { "from": "web", "to": "nt", "label": "/notify", "mono": true } ]
  } },
  "right": { "title": "(b) --configuration=e2e", "spec": { "type": "boxes",
    "nodes": [
      { "id": "web", "label": ":14200", "sub": "proxy.e2e.conf.json", "role": "frontend", "mono": true, "x": 40, "y": 0, "w": 150, "h": 44, "accent": true },
      { "id": "api", "label": ":18080", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 95, "h": 40 },
      { "id": "nt", "label": ":13001", "role": "backend", "mono": true, "x": 135, "y": 120, "w": 95, "h": 40 }
    ],
    "edges": [ { "from": "web", "to": "api", "label": "/api", "mono": true }, { "from": "web", "to": "nt", "label": "/notify", "mono": true } ]
  } },
  "verdict": "No port is shared, so neither run can reach the other's servers."
}
```

:::tryit Take a port before the run
Hold port 13001 with a stand-in: `node -e "require('http').createServer((q,r)=>r.end('stale')).listen(13001)"`. In another terminal, run `npx playwright test` in `apps/ledger-web-e2e`.

**Predict first.** Does Playwright start Spring, test against the stand-in, or stop? How fast?

**Where to look.** The last line. When we ran it: `Error: http://localhost:13001/health is already used, make sure that nothing is running on the port/url or set reuseExistingServer:true in config.webServer.`, after 0.63 seconds, before any server started. Stop the stand-in with Ctrl+C.
:::

## A test finds things the way Alice does

A CSS selector such as `input.username` breaks when someone renames a class. Playwright recommends "prioritizing user-facing attributes and explicit contracts": **`page.getByRole()`** finds an element by accessibility role and name, as a screen reader announces it ("button, Log in"), and **`page.getByLabel()`** finds a form control by its `<label>` text. They fail only when Alice could no longer find the control either.

The spec talks to **page objects**: one class per screen that knows how it is built, so the spec says what Alice does. The spec's header fixes their API; here is the login one:

```typescript
export class LoginPage {
  readonly username: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;

  constructor(private readonly page: Page) {
    this.username = page.getByLabel('Username');              // ← <label for="login-username">Username</label>
    this.password = page.getByLabel('Password');
    this.submit = page.getByRole('button', { name: 'Log in' });
    this.error = page.getByRole('alert');                     // ← <p class="error" role="alert">
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');                           // ← resolved against baseURL: :14200/login
  }

  async login(username: string, password: string): Promise<void> {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();                                // ← does NOT wait for the result
  }
}
```

(Excerpt of `src/pages/login.page.ts` without doc comments; the `←` comments are ours.) A **`Locator`** is a recipe for finding an element, not the element: "Every time a locator is used for an action, an up-to-date DOM element is located in the page." That makes `click()` **auto-wait**: Playwright retries until the locator "resolves to exactly one element" that is visible, stable, enabled and receives events. Assertions such as `await expect(locator).toHaveText('$60.00')` re-check "until the condition is met or until the timeout is reached", 5 seconds by default. Hence no sleeps; the check rejects `waitForTimeout`.

"Exactly one" is **strictness**: a locator "will throw an exception if more than one element matches."

:::worked The second alice
After `login('alice', 'password')` and the Accounts heading, assert `await expect(page.getByText('alice')).toBeVisible()`.

**Solution.** `getByText` matches any element whose text contains the string, ignoring case. When we ran it:

```text
Error: strict mode violation: getByText('alice') resolved to 2 elements:
    1) <span class="user" _ngcontent-ng-c4046736741="">alice</span> aka getByText('alice', { exact: true })
    2) <h3 class="owner" _ngcontent-ng-c2140276466="">Alice</h3> aka locator('ledger-account-card')
```

| element | text | matches? |
|---|---|---|
| top bar `<span class="user">` | `alice` | yes |
| account card `<h3 class="owner">` | `Alice` | yes, case ignored |

Asserted straight after the click, before the cards render, it passes; that is why the builder's first version passed on some runs. The spec checks `getByRole('banner')`, the one `<header>`, with `toContainText('alice')`.
:::

```diagram
{
  "figure": "40.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A text locator matches every element that contains the text, in any case, so it can resolve to two elements; a role locator names the one region where the text belongs.",
  "look": "Look at the crimson arrow in panel (a): it leads to the account owner's name, an element nobody meant to find.",
  "legend": [
    { "role": "build", "label": "locator in the test" },
    { "role": "frontend", "label": "element in the page" },
    { "role": "failure", "label": "unintended match" }
  ],
  "panels": [
    { "title": "(a) getByText('alice'): 2 elements, strict mode violation", "spec": { "type": "boxes",
      "nodes": [
        { "id": "q", "label": "getByText('alice')", "role": "build", "mono": true, "x": 0, "y": 25, "w": 180, "h": 44 },
        { "id": "a", "label": "<span> alice", "sub": "top bar", "role": "frontend", "mono": true, "x": 330, "y": 0, "w": 190, "h": 42 },
        { "id": "b", "label": "<h3> Alice", "sub": "account card", "role": "failure", "mono": true, "x": 330, "y": 54, "w": 190, "h": 42 }
      ],
      "edges": [ { "from": "q", "to": "a" }, { "from": "q", "to": "b", "style": "accent" } ]
    } },
    { "title": "(b) getByRole('banner'): 1 element", "spec": { "type": "boxes",
      "nodes": [
        { "id": "q", "label": "getByRole('banner')", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "a", "label": "<header>", "sub": "Ledger … alice Log out", "role": "frontend", "mono": true, "x": 330, "y": 0, "w": 190, "h": 44 }
      ],
      "edges": [ { "from": "q", "to": "a", "label": "one match" } ]
    } }
  ]
}
```

`getByText('alice')` means "contains alice, in any case". Scope it by role to the place the text belongs, as the spec does, or pass `{ exact: true }`, which makes the match case-sensitive and whole-string.

:::yourturn Why is the balance a CSS locator?
`AccountPage.balance` is `page.locator('dl.facts dt', { hasText: 'Balance' }).locator('+ dd')`. (a) Why can `getByRole` not pick the balance out? (b) What does `locator('+ dd')` select? (c) Which markup change would allow `getByLabel`?

---

(a) The account page lists facts as a `<dl>`: each `<dt>` (Owner, Balance, Opened) is followed by a `<dd>` value. A `<dd>` has no accessible name of its own, so no role-and-name query can say "the one next to Balance". (b) `+` is CSS's adjacent-sibling combinator: the `<dd>` directly after the `<dt>` whose text contains "Balance". The locator is still anchored on visible text, not on a styling class. (c) Name the value: `<dt id="balance-term">` and `<dd aria-labelledby="balance-term">`. The page object could then use `getByLabel('Balance')`, which also follows `aria-labelledby`; on a page with that markup it found exactly one element, the `<dd>` with `$60.00`. That is a change to `account-detail-page.html`; page objects follow the markup.
:::

The balance is not the only exception. `TransferPage.receipt` is `page.locator('.success')`: the receipt is a plain `<p class="success">` with no `role` attribute and no accessible name, unlike the error beside it, which carries `role="alert"`. `AccountPage.notifications` is `page.locator('.notification')`, one `<article>` per entry, which the spec counts and reads by position (`.first()`), not by name. Where the markup gives a role and a name, the page objects use them; where it does not, a class the template owns is the honest fallback.

## Register the wait before the click

Test 3 also checks lesson 44's correlation id, so it needs the response to `POST /api/transfers`. **`page.waitForResponse(predicate)`** returns it:

```typescript
const transfer = new TransferPage(page);
await transfer.goto();
// The click and the response it causes: register the wait BEFORE clicking, or the response can be missed.
const responsePromise = page.waitForResponse((response) => response.url().endsWith('/api/transfers'));
await transfer.send(1, 2, '40');
const response = await responsePromise;

expect(response.status()).toBe(201);
// Lesson 44: the browser's correlation id comes back on the response.
const sentId = await response.request().headerValue('x-request-id');
expect(sentId).toMatch(/^[0-9a-f-]{36}$/);
expect(await response.headerValue('x-request-id')).toBe(sentId);
await expect(transfer.receipt).toContainText('Sent $40.00 from #1 to #2');
```

(Excerpt of the course-owned `transfer.spec.ts`.) `waitForResponse` listens from the moment it is called. Playwright's own example says "Start waiting for response before clicking. Note no await." Called after the click, it could miss a fast 201 and wait until the test times out. Two kinds of `expect` appear: `expect(response.status()).toBe(201)` checks a value once; `await expect(transfer.receipt)…` retries (Figure 40.6).

```diagram
{
  "figure": "40.6",
  "type": "sequence",
  "width": 520,
  "caption": "Test 3 arms its listener first, then clicks; the click crosses every process, and the listener resolves with the response that carries the browser's own request id back.",
  "look": "Look at message 1: it touches no other process, and the test is wrong without it.",
  "legend": [
    { "role": "build", "label": "test and dev server" },
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "Spring / Express" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "t", "label": "spec", "role": "build" },
    { "id": "c", "label": "Chromium", "role": "frontend" },
    { "id": "w", "label": "ng serve", "sub": ":14200", "role": "build", "mono": true },
    { "id": "a", "label": "Spring", "sub": ":18080", "role": "backend" },
    { "id": "n", "label": "Express", "sub": ":13001", "role": "backend" }
  ],
  "messages": [
    { "from": "t", "to": "t", "label": "waitForResponse", "mono": true, "style": "accent", "step": 1 },
    { "from": "t", "to": "c", "label": "send(1, 2, '40')", "mono": true, "step": 2 },
    { "from": "c", "to": "w", "label": "POST + X-Request-Id", "step": 3 },
    { "from": "w", "to": "a", "label": "POST /api/transfers", "mono": true },
    { "from": "a", "to": "n", "label": "2 notifications", "step": 4 },
    { "from": "a", "to": "w", "label": "201, same id", "style": "dashed" },
    { "from": "w", "to": "c", "label": "201", "style": "dashed" },
    { "from": "c", "to": "t", "label": "promise resolves", "style": "dashed", "step": 5 }
  ]
}
```

:::keyidea Hold the net out before the ball is thrown
An event wait catches only what happens after it starts. Create the promise, act, then await it; the same holds for `waitForRequest`.
:::

## Five tests share one bank, not one browser

"Playwright creates a context for each test": a **browser context** is an incognito-like profile with its own cookies and storage. Lesson 30 keeps the JWT in `sessionStorage`, so every test starts logged out and logs in itself.

The bank does not forget. All five tests use one Spring process and one H2, and build on each other: test 3 moves 40.00, test 4 expects Bob at 90.00, test 5 expects his refused 5000 to leave 90.00 and one notification. So `workers: 1` ("just a single worker at any time") and `test.describe.configure({ mode: 'serial' })`: file order, and "If one of the serial tests fails, all subsequent tests are skipped" (Figure 40.7).

```diagram
{
  "figure": "40.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The bank's state at three points of one run: the browser starts clean for every test, but the database carries test 3's transfer into tests 4 and 5.",
  "look": "Look at panel (c): the refused 5000 changes nothing. That unchanged balance is what test 5 asserts.",
  "legend": [
    { "role": "infra", "label": "row in H2" },
    { "role": "backend", "label": "Express store" },
    { "role": "failure", "label": "refused" }
  ],
  "panels": [
    { "title": "(a) after start-up: Flyway's seed data", "spec": { "type": "boxes",
      "nodes": [
        { "id": "al", "label": "account 1, alice", "sub": "100.00", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 160, "h": 42 },
        { "id": "bo", "label": "account 2, bob", "sub": "50.00", "role": "infra", "mono": true, "x": 180, "y": 0, "w": 160, "h": 42 },
        { "id": "nt", "label": "notifications", "sub": "0", "role": "backend", "mono": true, "x": 360, "y": 0, "w": 160, "h": 42 }
      ]
    } },
    { "title": "(b) after test 3: 40.00 from 1 to 2", "spec": { "type": "boxes",
      "nodes": [
        { "id": "al", "label": "account 1, alice", "sub": "60.00", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 160, "h": 42, "accent": true },
        { "id": "bo", "label": "account 2, bob", "sub": "90.00", "role": "infra", "mono": true, "x": 180, "y": 0, "w": 160, "h": 42 },
        { "id": "nt", "label": "notifications", "sub": "1 for each account", "role": "backend", "mono": true, "x": 360, "y": 0, "w": 160, "h": 42 }
      ]
    } },
    { "title": "(c) after test 5: 5000 from 2 to 1, refused", "spec": { "type": "boxes",
      "nodes": [
        { "id": "al", "label": "account 1, alice", "sub": "60.00", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 160, "h": 42 },
        { "id": "bo", "label": "account 2, bob", "sub": "90.00", "role": "failure", "mono": true, "x": 180, "y": 0, "w": 160, "h": 42, "accent": true },
        { "id": "nt", "label": "notifications", "sub": "unchanged", "role": "backend", "mono": true, "x": 360, "y": 0, "w": 160, "h": 42 }
      ]
    } }
  ]
}
```

:::worked Bob's test alone
Run only test 4: `npx playwright test -g "bob logs in" --reporter=list`. What happens?

**Solution.** A fresh run seeds Bob with 50.00 and nobody sends him 40.00. When we ran it:

```text
✘  1 [chromium] › src/transfer.spec.ts:66:1 › bob logs in and finds the money … (5.8s)
    Error: expect(locator).toHaveText(expected) failed
    Expected: "$90.00"
    Received: "$50.00"
    Timeout:  5000ms
        14 × locator resolved to <dd>$50.00</dd>
```

| report line | meaning |
|---|---|
| `14 × locator resolved` | the assertion re-read the element 14 times |
| `Timeout: 5000ms`, `(5.8s)` | it retried for the default 5 s before failing |

The test is correct but not independent: its fixture is test 3's transfer.
:::

:::yourturn A failure in the middle
Suppose test 3 fails on `toHaveCount(1)`. (a) What happens to tests 4 and 5? (b) Where do you see the page as it failed? (c) With `retries: 0`, why `trace: 'retain-on-failure'` and not `'on-first-retry'`?

---

(a) Both are skipped, because the file is in serial mode: one failed, two skipped, two passed. (b) In the trace: `retain-on-failure` records "a trace for each test, but remove[s] it from successful test runs". The failure prints its path under `dist/.playwright/apps/ledger-web-e2e/test-output/<test>/trace.zip`; `npx playwright show-trace <file>` shows DOM snapshots around every action, the network log and the console. (c) `on-first-retry` records only "when retrying a test for the first time"; with no retries, a failure would leave no trace.
:::

## Nx sees a config file and makes a target

`apps/ledger-web-e2e/project.json` has a name, tags and no targets:

```json
{
  "name": "ledger-web-e2e",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "application",
  "sourceRoot": "apps/ledger-web-e2e/src",
  "tags": ["type:e2e", "scope:web"],
  "implicitDependencies": ["ledger-web", "ledger-api", "notifications"]
}
```

The tests import nothing from the workspace, so **`implicitDependencies`** (lesson 32) tells Nx what they test. Lesson 35's rules gain `{ sourceTag: 'type:e2e', onlyDependOnLibsWithTags: [] }`.

The target comes from lesson 36's mechanism. `nx.json` registers `{ "plugin": "@nx/playwright/plugin", "options": { "targetName": "e2e" } }`, which "will create a task for any project that has a Playwright configuration file present", `.mts` included. `npx nx show project ledger-web-e2e --json` lists `lint`, `e2e`, `e2e-ci`, `e2e-ci--src/transfer.spec.ts` and `e2e-ci--merge-reports`. `e2e` runs `playwright test` in `apps/ledger-web-e2e`, with `"cache": true` and outputs under `dist/.playwright/…`, where `nxE2EPreset` writes. The `e2e-ci` targets are Nx's **Atomizer**, one task per spec file for spreading a suite over CI machines (Figure 40.8).

```diagram
{
  "figure": "40.8",
  "type": "boxes",
  "width": 520,
  "caption": "No target is written by hand: the plugin in nx.json reads the config file and contributes the e2e target, cacheable, with its outputs under dist.",
  "look": "Look at project.json: no arrow leaves it. It only names the project; the config file beside it produces the target.",
  "legend": [
    { "role": "build", "label": "Nx" },
    { "role": "infra", "label": "file" },
    { "line": "dashed", "label": "contributes" }
  ],
  "nodes": [
    { "id": "nxjson", "label": "nx.json", "sub": "@nx/playwright/plugin", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
    { "id": "cfg", "label": "playwright.config.mts", "role": "infra", "mono": true, "x": 0, "y": 100, "w": 180, "h": 40 },
    { "id": "pj", "label": "project.json", "sub": "name, tags, no targets", "role": "infra", "mono": true, "x": 0, "y": 180, "w": 180, "h": 44 },
    { "id": "plugin", "label": "plugin", "sub": "createNodes", "role": "build", "x": 270, "y": 90, "w": 100, "h": 44 },
    { "id": "e2e", "label": "e2e", "sub": "playwright test, cached", "role": "build", "mono": true, "x": 380, "y": 20, "w": 140, "h": 44, "accent": true },
    { "id": "ci", "label": "e2e-ci", "sub": "one task per file", "role": "build", "mono": true, "x": 380, "y": 160, "w": 140, "h": 44 }
  ],
  "edges": [
    { "from": "nxjson", "to": "plugin", "label": "loads", "style": "muted" },
    { "from": "cfg", "to": "plugin", "label": "matched" },
    { "from": "plugin", "to": "e2e", "style": "dashed" },
    { "from": "plugin", "to": "ci", "style": "dashed" }
  ]
}
```

Two surprises from building the answer key. The config is `.mts`, not `.ts`: Nx 24 loads `playwright.config.ts` as an ES module under Node's type stripping and fails with `__dirname is not defined in ES module scope`; a `.mts` file uses `import.meta.dirname`. And while it failed, every `nx` command in the workspace printed `Failed to process project graph`, because a plugin that cannot read its file breaks the whole graph. The second surprise is caching.

:::trap A cached pass is not a new run
`e2e` is cacheable. Run it twice unchanged: the second prints `[local cache]`, replays `5 passed (18.6s)` and says `Nx read the output from the cache instead of running the command for 1 out of 1 tasks.` after 0.8 s. No server, no browser. Right for CI, misleading while checking a fix outside the inputs. `--skip-nx-cache` forces a real run; the course check uses it.
:::

:::yourturn Read the inputs
The `e2e` inputs are `default`, `^production`, `^{projectRoot}/tsconfig*.json`, `{ "externalDependencies": ["@playwright/test"] }` and `{ "env": "CI" }`. Cache hit or miss after: (a) editing `transfer.page.ts`; (b) editing `notifications-panel.html` in `libs/web/feature-accounts`; (c) upgrading `@playwright/test`; (d) switching `CI=true` on?

---

(a) Miss: `default` is every file of the project itself. (b) Miss, which we checked by appending a comment to the template: the next run printed `Cache: 0/1 hit (0%)` and ran the browser. `^production` covers the production files of the projects it depends on; through `implicitDependencies` that is `ledger-web`, and through it `feature-accounts`. Without the implicit dependencies Nx would replay a pass for a page you had changed. (c) Miss: the installed version of `@playwright/test` is an input. (d) Miss: the value of `CI` is part of the hash, because runners behave differently on CI.
:::

## Your task

:::recipe
The start tag added the course-owned `apps/ledger-web-e2e/src/transfer.spec.ts`; `npx nx e2e ledger-web-e2e` answers "Cannot find project".
1. **Project:** `project.json` as listed; `tsconfig.json` (extends `../../tsconfig.base.json`, `types: ["node"]`, includes the config and `src/**/*.ts`); `eslint.config.mjs` spreading the root config. Root `eslint.config.mjs`: the `type:e2e` constraint.
2. **Config:** `playwright.config.mts` as listed.
3. **Angular:** the `e2e` serve configuration and `apps/ledger-web/proxy.e2e.conf.json`; leave `proxy.conf.json` alone.
4. **Nx:** the `@nx/playwright/plugin` entry in `nx.json`; `npx nx show project ledger-web-e2e` must list `e2e`.
5. **Page objects:** `src/pages/login.page.ts`, `transfer.page.ts`, `account.page.ts` with the API in the spec's header, using `getByLabel`/`getByRole` wherever the markup has a role and name (the balance, `.success` receipt and `.notification` entries are CSS locators), no `waitForTimeout`.
6. Free ports 14200, 18080 and 13001, run `npx nx e2e ledger-web-e2e --skip-nx-cache`, then **Check my work** (or `npm run check -- 40 --repo practice`).
:::

Checked on the answer key: `5 passed (17.7s)`, a cached second run in 0.8 s, and `lsof -ti tcp:13001,18080,14200` empty after every run.

:::answers
1. Start-up, one server after another. Express is ready in 0.4 s; Spring needs 9.0 s because Maven first checks the reactor, then forks a JVM that boots Spring, then Playwright's next poll notices; the dev server adds 3.9 s. Each `webServer` entry starts when the previous `url` answers.
2. The account card's `<h3 class="owner">Alice</h3>`: `getByText` matches contained text in any case. Before the cards rendered only the top bar matched, so the line sometimes passed. The spec checks `getByRole('banner')`.
3. Only the first. The second was Nx replaying cached output, and the taken port stopped Playwright before it started anything.

*Start everything, find things the way the user does, and trust only a pass you watched run.*
:::

## Takeaways

1. An end-to-end test fakes nothing, so it is the only test that sees how the processes are wired. Playwright's `webServer` array starts each process in order, waits for its `url`, and kills its process group afterwards.
2. Dedicated ports, `reuseExistingServer: false` and a fresh in-memory H2 make every run start from the same bank; tests that share it run on one worker, in serial mode.
3. Page objects locate by role and label; locators must match exactly one element and auto-wait, assertions retry for 5 seconds, and `waitForResponse` is registered before the click. The inferred `e2e` target is cached: `--skip-nx-cache` for a real run.

## Suggested reading

- [Playwright — Web server](https://playwright.dev/docs/test-webserver): every `webServer` option, including `gracefulShutdown` ("the process group is forcefully SIGKILLed").
- [Playwright — Locators](https://playwright.dev/docs/locators) and [Auto-waiting](https://playwright.dev/docs/actionability): locator priority, strictness, the checks per action.
- [Playwright — Assertions](https://playwright.dev/docs/test-assertions): retrying versus non-retrying.
- [Playwright — Parallelism](https://playwright.dev/docs/test-parallel) and [Isolation](https://playwright.dev/docs/browser-contexts): workers, serial mode, one context per test.
- [Playwright — Trace viewer](https://playwright.dev/docs/trace-viewer) and [page.waitForResponse](https://playwright.dev/docs/api/class-page#page-wait-for-response).
- [Nx — Playwright](https://nx.dev/docs/technologies/test-tools/playwright/introduction): recognised config files, `targetName`, the Atomizer.
- [Playwright — Installation](https://playwright.dev/docs/intro): the runner and its browsers.
