---
id: "40"
slug: "40-playwright-e2e"
title: "End-to-end tests with Playwright"
phase: 8
minutes: 110
format: 3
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
figures: 9
deferred:
  - { what: "a fourth process in the end-to-end run (the rates service) and a test of the composed answer", where: "lesson 46" }
  - { what: "a backend change that Nx's affected list does not connect to the end-to-end suite, and how to repair the graph", where: "lesson 48" }
---

Ledger is complete as a program. Alice can log in, send 40.00 to Bob, see her balance drop to 60.00 and find a notification about it, and lesson 44 followed that transfer through all three processes by hand: three terminals, a browser and your own eyes. Every automated test so far checked one piece with its neighbours replaced. This lesson adds the one test that replaces nothing. By the end, a single command, `npx nx e2e ledger-web-e2e`, starts the whole bank on its own ports, opens a real browser, logs in as Alice, sends the 40.00, checks what Alice and Bob see, and shuts everything down again. It also gives you a way to decide, for any bug, which kind of test should have caught it.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "browser",
  "builtThrough": "40",
  "figure": "40.1",
  "caption": "An end-to-end test stands where Alice stands, at the browser, and everything below it is the real thing.",
  "look": "Look at the crimson box: it is the only place the test touches. Every arrow below it, through Angular, the dev server, the security check, the controller, the service, the database and the notifications service, is exercised for real, which no earlier test of the course did."
}
```

Figure 40.1 is the click path from lesson 00. In lesson 22 the crimson box was Angular, and the test cut it off from everything else on the path. This lesson's test does the opposite: it takes Alice's place at the browser and lets every box behind it do its real work. Phase 8 is about shipping Ledger; before it is packed into one file (lesson 41) and given a release number (lesson 42), this lesson makes sure the assembled bank works as a whole.

## Every test so far used a stand-in

Count what the course has tested. At this lesson's solution, a search of the code finds 97 JUnit `@Test` methods on the Java side and 94 Vitest tests on the Angular side. Each one replaces some neighbour. Lesson 22's specs answered HTTP themselves with a stand-in window. Lesson 04's controller tests ran at a closed window with a stand-in officer. Lesson 38 replaced the notifications service with a fake that only recorded what it was sent. That is what makes them fast, and it is also why they share one blind spot: none of them can see a mistake in how the real pieces are connected to each other.

Lesson 39 had exactly such a mistake. A dev-server proxy file without a `/notify` rule does not fail loudly: the dev server answers `/notify/notifications` itself, with `200` and the HTML of the Angular page, and the notifications panel shows an error. Every unit test passed while that was true, because every unit test replaced either the proxy or the thing behind it.

Picture a bank that hires a **mystery shopper**. She is not an inspector with a clipboard in the back room. She walks in through the front door like any customer, takes a slip at the counter, fills it in, pushes it through the window, waits for the reply, and checks that her account shows the right number afterwards. She knows nothing about how the staff are organised. If the window clerk, the officer, the archivist and the office across the street are each fine on their own but one of them is not connected to the next, she is the one who notices, because her transfer never arrives.

An **end-to-end test** is Ledger's mystery shopper: a test that drives the whole running application from the outside, through a real browser, with nothing replaced. Its "front door" is the Angular page on its port; behind it run the real Spring server with its real database, and the real Express notifications service. Lesson 22 parked "a test that drives the whole running app, browser to database, with nothing faked" for this lesson, and the transfer you walked by hand through three programs in lesson 44 is exactly the walk she automates; here she is.

```diagram
{
  "figure": "40.2",
  "type": "compare",
  "width": 520,
  "caption": "A rehearsal checks one piece with a stand-in behind it; the mystery shopper goes through every piece, so it is the only test that can see how they are connected.",
  "look": "Look at the bottom of each column. The rehearsal stops at a stand-in the test controls; the mystery shopper's path ends at the database and the office across the street, both real.",
  "legend": [
    { "role": "frontend", "label": "browser and Angular" },
    { "role": "backend", "label": "the real servers" },
    { "role": "build", "label": "test or stand-in" }
  ],
  "left": { "title": "rehearsal (lesson 22)", "spec": { "type": "stack",
    "layers": [
      { "label": "the spec", "sub": "drives one component", "role": "build" },
      { "label": "DepositForm", "role": "frontend", "mono": true },
      { "label": "stand-in window", "sub": "the test answers", "role": "build" }
    ],
    "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2, "label": "POST" } ] } },
  "right": { "title": "mystery shopper (this lesson)", "spec": { "type": "stack",
    "layers": [
      { "label": "the spec", "sub": "drives Chromium", "role": "build", "accent": true },
      { "label": "Angular app", "sub": "dev server :14200", "role": "frontend" },
      { "label": "Spring Boot", "sub": ":18080, real database", "role": "backend" },
      { "label": "Express", "sub": ":13001", "role": "backend" }
    ],
    "arrows": [ { "from": 0, "to": 1, "label": "clicks" }, { "from": 1, "to": 2, "label": "/api" }, { "from": 2, "to": 3, "label": "after commit" } ] } },
  "verdict": "Nothing to the right of the spec is replaced."
}
```

:::keyidea An end-to-end test finds what lies between the pieces
A unit test checks that a piece works; an end-to-end test checks that the pieces are plugged into each other. It replaces nothing, so it can see a wrong proxy file, a missing permission, a port nobody listens on: the mistakes that live in the connections.
:::

## What the mystery shopper costs, and how to choose a test

If the mystery shopper sees everything, why not test everything that way? Because she is expensive, in three ways that you will meet in this lesson.

**She is slow.** Before she can walk in, the whole branch must be open: a Spring server started by Maven, an Angular dev server, an Express process. In this lesson's run, the five end-to-end tests took 3.85 seconds of browser time between them, and the run as a whole took 17.7 seconds, almost all of it spent starting servers. A Vitest test of one component takes a few milliseconds. If one component test took one second, one end-to-end run would take over an hour.

**She shares the bank.** All her visits happen in the same branch with the same ledger book. If one test sends Bob 40.00, the next test starts with Bob richer. Tests stop being independent, and the order they run in starts to matter (a later section deals with it).

**Her report is vague.** When she says "my transfer never arrived", the fault could be in any box of Figure 40.1. A failing component test names the component; a failing end-to-end test names a symptom, and you still have to find the layer.

So a project keeps many cheap tests and few expensive ones. Drawn by count, the tests form the shape usually called the **test pyramid**: a wide base of small fast tests, a narrower middle of tests that start a part of the application (Spring's slice tests, `@SpringBootTest`), and a thin top of end-to-end tests. Ledger's own numbers fit that shape.

```diagram
{
  "figure": "40.3",
  "type": "stack",
  "width": 520,
  "caption": "Ledger's tests form a pyramid: many fast tests that each replace a neighbour, and a handful at the top that replace nothing and take seconds each.",
  "look": "Look at the second line of each layer: only the top one says nothing replaced. It is the only layer that could have seen lesson 39's missing proxy rule.",
  "legend": [
    { "role": "build", "label": "Playwright" },
    { "role": "backend", "label": "JUnit" },
    { "role": "frontend", "label": "Vitest" }
  ],
  "layers": [
    { "id": "e2e", "label": "end-to-end: transfer.spec.ts", "sub": "5 tests, nothing replaced", "role": "build", "accent": true },
    { "id": "junit", "label": "JUnit: slices and @SpringBootTest", "sub": "97 tests, Express replaced or absent", "role": "backend" },
    { "id": "vitest", "label": "Vitest specs", "sub": "94 tests, the server replaced", "role": "frontend" }
  ],
  "side": [
    { "layer": "e2e", "text": "seconds each" },
    { "layer": "vitest", "text": "milliseconds each" }
  ]
}
```

The pyramid is not a rule about percentages. It is a question to ask whenever a bug escapes, or whenever you (or an assistant) are about to write a test: **which test would have caught this bug most cheaply?** Cheap means fast to run, and precise about where the fault is. The answer is the lowest layer of the pyramid that can see the bug at all.

:::worked Four bugs, four layers
For each bug, name the cheapest kind of test that can see it.

**Solution.** Ask which pieces must be real for the bug to show, then pick the test that starts only those.

| Bug | Pieces that must be real | Cheapest test that sees it |
|---|---|---|
| The account card's "Low balance" badge appears above 10.00 instead of below | the card component | a component test (lesson 22's card spec; you watched it fail on exactly this) |
| A transfer goes through when Alice has too little money | `TransferService` and its accounts | a JUnit test of the service (lesson 12) |
| The server sends the amount as the number `40.0` instead of the string `"40.00"` | the controller and the JSON conversion | a controller test that reads the JSON (lessons 04 and 50) |
| The dev-server proxy file has no `/notify` rule | the dev server, the proxy file, Express, the panel | only an end-to-end test: the panel's notification never appears |

Look at the last column. Only one row needs the mystery shopper, because only one bug lives in a connection rather than in a piece.
:::

:::yourturn Where should this test live?
For each bug, name the cheapest test that can see it, and say whether the end-to-end suite would also catch it. (a) `SecurityConfig` forgets to let unauthenticated requests reach `/api/auth/login`, so every login is refused. (b) The Angular transfer form sends `amount` as a number instead of a money string. (c) Someone edits the end-to-end proxy file of this lesson and points `/api` at port 8080 instead of 18080.
---
(a) A Spring test that sends a login request through the security filters (the kind lessons 28 and 29 wrote with MockMvc) sees the 401 in a few seconds and names the cause. The end-to-end suite would fail too, at its third test, with the far vaguer symptom "the Accounts heading never appeared". (b) A component test of the transfer form with a stand-in window, the pattern of lesson 22's deposit-form spec: it reads the request body the form sent and checks for `"40.00"`. The end-to-end suite would probably still pass, because Spring may accept a number in that field; that is a reason to keep the lower test. (c) Only the end-to-end run can see it: no other test reads that file. What it sees depends on your machine. With your development server running on 8080, the test logs in against your development database, with whatever balances your manual experiments left, and fails on a wrong number; with nothing on 8080, the login request fails and the Accounts heading never appears. Either way the fix is the file, not the code.
:::

## Playwright: a browser your test can drive

The mystery shopper needs a body. **Playwright** is a test runner plus a library that starts a real browser and drives it: it opens pages, types into fields, clicks buttons, and reads what is on the screen. The browser here is **Chromium**, the open-source browser that Google Chrome is built on; Playwright downloads its own copy, and on this machine only Chromium is installed. In Python terms, Playwright is pytest and a browser-automation library in one package (Playwright also exists for Python, with the same ideas).

The course already wrote the shopper's script. Since this lesson's start, `apps/ledger-web-e2e/src/transfer.spec.ts` holds five tests; you read it and never edit it. Here is the first one, the smallest:

```typescript apps/ledger-web-e2e/src/transfer.spec.ts (excerpt)
test('a stranger is sent to the login page', async ({ page }) => {
  await page.goto('/accounts');

  await expect(page).toHaveURL(/\/login\?returnUrl=/);
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});
```

It reads like the Vitest specs of lesson 22: `test` names a test and gives it a function. The function receives `page`, a browser tab that Playwright opened for this test, handed in by naming it as a parameter, the way pytest hands you a fixture. `await` waits for each browser action to finish before the next line runs, as in Python's `async` code.

Traced step by step, with the process that answers each step:

| Step | What happens | Who answers |
|---|---|---|
| 1 | `page.goto('/accounts')`: Chromium requests the address on the Angular dev server | the dev server: the Angular page |
| 2 | Angular starts in the browser; lesson 30's guard sees no token and redirects | Angular, in the browser |
| 3 | `toHaveURL(…)` checks the address bar now reads `/login?returnUrl=…` | Playwright, reading the browser |
| 4 | `getByRole('heading', …)` looks for a heading named "Log in" | Playwright, reading the page |

Nothing in that test knows that Angular has a guard, or that a token exists. It knows what a stranger sees. That is the point of an end-to-end test, and also the reason the spec needs helpers to find things on the page, which a later section builds. First, though, step 1 cannot happen: nothing is listening on the dev server's port. The bank has to be opened before the shopper arrives.

## Opening the branch before the shopper arrives

In lesson 44 you opened the branch by hand: three terminals, three commands, and a wait until each one had started. A test that needs a person to do that first is not a test you can run with one command, or that the Check button can run. Playwright can do the opening itself.

Picture the morning routine before the mystery shopper's visit. Someone unlocks the office across the street and waits until its lights are on; then opens the branch and waits until the windows are staffed; then opens the lobby door. Only then is the shopper let in. When she leaves, the same person locks everything up again.

In Playwright's configuration file, that routine is called **`webServer`**: a list of processes to start before the first test. Each entry is two things: a **command** that starts a process, and an **address** that Playwright requests over and over until it gets an answer, which is how it knows the process is ready. When the tests are over, Playwright stops every process it started. Ledger needs three entries.

```typescript apps/ledger-web-e2e/playwright.config.mts (excerpt: the three processes)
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
```

Read each entry as one sentence. The first: "in the workspace folder, start the notifications service on port 13001, and wait until `/health` answers". The second: "in the server folder, start Spring with Maven on port 18080, tell it where the notifications service is, and wait until `/api/bank` answers"; `/api/bank` is the one endpoint lesson 28 left open to everyone, so it answers without a token. The third: "start the Angular dev server in its `e2e` configuration and wait until the page answers".

The Maven command is lesson 07's `spring-boot:run` with output made quiet, and the two `--…` values after it are Spring settings passed on the command line, which lesson 05 showed outrank the settings file.

The other fields (`cwd` is the folder to start in, `env` adds an environment variable, `name` labels the process's output, `timeout` is how long to wait) are lookup; the whole file is given in your task.

The Spring entry also explains why the tests can check exact balances. Spring starts with lesson 09's in-memory database, the ledger book on a whiteboard, and lesson 10's migrations write Alice's 100.00 and Bob's 50.00 onto it at every start. Every run of the suite therefore begins in the same bank, and when the run ends the whiteboard is wiped.

:::worked Where the seventeen seconds go
The run reported `5 passed (17.7s)`, and the tests themselves took 3.85 seconds. With Playwright's debug output for web servers switched on (the environment variable `DEBUG=pw:webserver`), each process's start and readiness is logged with a time. Where did the rest go?

**Solution.** Times are seconds after the first process was started.

| t (s) | Log line | Process |
|---|---|---|
| 0.00 | `Starting WebServer process node apps/notifications/src/main.ts` | notifications |
| 0.37 | `WebServer available` | notifications |
| 0.37 | `Starting WebServer process ./mvnw -q -B -ntp …` | ledger-api |
| 9.35 | `WebServer available` | ledger-api |
| 9.35 | `Starting WebServer process npx nx serve ledger-web --configuration=e2e` | ledger-web |
| 13.23 | `WebServer available` | ledger-web |
| 13.2–17.7 | the five tests | Chromium |

Look at the first column: each process starts only when the one before it is ready, so the start-up times add up. Spring's nine seconds are three things in a row: Maven checking the modules before it starts Java, Spring's own start, and the wait for Playwright's next request to `/api/bank` (it asks after 0.1, 0.25 and 0.5 seconds, then once a second). A re-run with Spring's log visible split a 7.0-second start into 3.2 seconds of Maven, `Started LedgerApplication in 2.722 seconds`, and 0.9 seconds of waiting for the next request. Express is one Node process and is ready in under half a second.
:::

```diagram
{
  "figure": "40.4",
  "type": "timeline",
  "width": 520,
  "caption": "The three processes start one after another, in the order of the list, and the five tests get only the last quarter of the run.",
  "look": "Look at where each row begins: exactly where the row above it ends. Nothing overlaps until the tests run against all three at once.",
  "legend": [
    { "role": "backend", "label": "server process" },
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

:::trap Launched together is not started in parallel
Playwright's documentation says several web servers "can be launched simultaneously by providing an array". They do run side by side during the tests, but they are started one at a time, in the order of the list, each after the previous one answered (the timestamps above, and Playwright's runner code, which sets up one server after another). If you were counting on the slowest process deciding the wait, count again: the waits add up.
:::

### Its own windows, so it never meets your development bank

Notice the ports: 13001, 18080 and 14200, not the 3001, 8080 and 4200 you develop on. That is deliberate. If the suite used your usual ports, it would either collide with the servers you left running, or worse, quietly test them, with your development database and the transfers you made by hand, and the balance checks would fail for reasons that have nothing to do with the code.

So the e2e run opens its own windows, and **`reuseExistingServer: false`** makes Playwright refuse to start if anything already holds one of them. In the docs' words: "it will throw if an existing process is listening on the port or url." A stale process from yesterday's run cannot sneak into today's.

The Angular dev server needs one more thing. Its proxy file, lesson 17's forwarding desk at the counter's door, forwards `/api` to 8080 and `/notify` to 3001. During the e2e run it must forward to 18080 and 13001 instead. Angular's serve target already has named configurations (lesson 17 met `development`); your task adds one more, named `e2e`, with its own port and its own proxy file:

```json apps/ledger-web/project.json (inside "serve" → "configurations")
"e2e": {
  "buildTarget": "ledger-web:build:development",
  "port": 14200,
  "proxyConfig": "apps/ledger-web/proxy.e2e.conf.json"
}
```

`proxy.e2e.conf.json` is lesson 39's proxy file with the two target ports changed and the `/notify` rewrite kept. The command in the third `webServer` entry, `npx nx serve ledger-web --configuration=e2e`, selects it.

```diagram
{
  "figure": "40.5",
  "type": "compare",
  "width": 520,
  "caption": "Your development session and the end-to-end run use six different ports and two proxy files, so both can run at the same time without either seeing the other's data.",
  "look": "Look at the two dev-server boxes: the same command with a different configuration name, and therefore a different proxy file pointing at different windows.",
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

:::tryit Take a window before the run
Once your task is done, hold port 13001 with a stand-in server: `node -e "require('http').createServer((q,r)=>r.end('stale')).listen(13001)"`. In a second terminal, in `apps/ledger-web-e2e`, run `npx playwright test`.

**Predict first.** Does Playwright start Spring anyway, run the tests against the stand-in, or stop? After how long?

**Where to look.** The last line of the second terminal. When we ran it: `Error: http://localhost:13001/health is already used, make sure that nothing is running on the port/url or set reuseExistingServer:true in config.webServer.`, after 0.63 seconds, before any process was started. Stop the stand-in with Ctrl+C.
:::

## Finding things on the page the way Alice does

The shopper is in. Now she must find the username field, the Log in button, the balance. A test could find them the way a stylesheet does, by CSS class (`input.username`, as in lesson 15's templates), but classes are there for styling and get renamed whenever someone tidies the CSS. Alice never sees a class. She sees a field labelled "Username" and a button that says "Log in".

Playwright finds elements the same way. **`page.getByLabel('Username')`** finds the form field whose `<label>` says "Username". **`page.getByRole('button', { name: 'Log in' })`** finds an element by its **role**, the kind of thing it is as a screen reader announces it ("button", "heading", "link", "alert"), plus its visible name. Playwright's own advice is to prefer exactly these "user-facing attributes". A test written this way breaks only when Alice herself could no longer find the control.

What `getByRole` returns is a **locator**: not the element, but a recipe for finding it. The docs: "Every time a locator is used for an action, an up-to-date DOM element is located in the page." That has a consequence worth owning.

Angular draws the page a little after the address changes, and a recipe can be retried until it works. So when a test clicks a locator, Playwright waits until it finds exactly one matching element that is visible, enabled and still, then clicks. This is called **auto-waiting**.

The checks wait too. A check written with `await expect(…)` on a locator retries the same way, for up to 5 seconds by default. Together they are why an end-to-end test needs no "sleep two seconds" lines, and why this lesson's check rejects Playwright's sleep command, `waitForTimeout`.

"Exactly one" is the strict part. A locator that matches two elements does not pick one; it fails.

:::worked The second alice
After Alice logs in and the Accounts page appears, a test checks that her name is on screen with `await expect(page.getByText('alice')).toBeVisible()`. It fails. Why?

**Solution.** `getByText` matches every element whose text *contains* the string, ignoring upper and lower case. When we ran it:

```text
Error: strict mode violation: getByText('alice') resolved to 2 elements:
    1) <span class="user" _ngcontent-ng-c4046736741="">alice</span> aka getByText('alice', { exact: true })
    2) <h3 class="owner" _ngcontent-ng-c2140276466="">Alice</h3> aka locator('ledger-account-card')
```

| Element | Text | Matches? |
|---|---|---|
| the top bar's `<span class="user">` | `alice` | yes |
| the account card's `<h3 class="owner">` | `Alice` | yes, case ignored |

Asserted straight after the click, before the account cards had appeared, the same line passed, because only the top bar matched; that is why the first version of this spec passed on some runs and not others. The spec checks the top bar by its role instead: `getByRole('banner')` is the page's one `<header>`, and `toContainText('alice')` looks only inside it.
:::

```diagram
{
  "figure": "40.6",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A text locator matches every element that contains the text, in any case, so it can find two; a role locator names the one region where the text belongs.",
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

### One class per screen: page objects

The spec never writes `getByLabel('Username')` itself. It says `login.login('alice', 'password')`. The knowledge of how each screen is built lives in a **page object**: one small class per screen that holds that screen's locators and offers what a user does there as methods. If the login form's markup changes, one file changes and the five tests do not. The spec's header comment fixes which page objects it expects and what they offer; writing them is your part of this lesson. Here is the login page in full:

```typescript apps/ledger-web-e2e/src/pages/login.page.ts
import type { Locator, Page } from '@playwright/test';

/**
 * A page object: the ONE place that knows how the login screen is built. Specs say what the user does
 * (`login('alice', 'password')`); if the markup changes, only this file changes.
 * Locators find elements the way a user does — by label and by role — not by CSS classes.
 */
export class LoginPage {
  readonly username: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  readonly error: Locator;

  constructor(private readonly page: Page) {
    this.username = page.getByLabel('Username');
    this.password = page.getByLabel('Password');
    this.submit = page.getByRole('button', { name: 'Log in' });
    this.error = page.getByRole('alert');
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  /** Fills the form and submits. It does NOT wait for the result: the spec asserts what should happen next. */
  async login(username: string, password: string): Promise<void> {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }
}
```

Each locator is matched to something in lesson 30's login template: the field's label "Username", the button's text "Log in", and the error paragraph, which carries the role "alert" so that screen readers announce it.

Two details of the TypeScript are boilerplate. The constructor's parameter `private readonly page: Page` declares a field and sets it in one go, and the types it uses come from Playwright. The `goto` method gives only a path, `/login`: the configuration's base address (port 14200) supplies the rest.

Not everything on Ledger's screens has a role and a name. The transfer receipt is a plain `<p class="success">`, and each notification in lesson 39's panel is an `<article class="notification">`; for those, a CSS class owned by the template is the honest fallback, `page.locator('.success')`. Where the markup gives a role and a name, use them; where it does not, say so in the page object.

:::yourturn Read a locator an assistant wrote
The account page object finds the balance with `page.locator('dl.facts dt', { hasText: 'Balance' }).locator('+ dd')`. The account page's template lists its facts as a `<dl>`, a list of terms (`<dt>`: Owner, Balance, Opened) each followed by its value (`<dd>`). (a) In words, what does this locator find? (b) Why can `getByRole` not find the balance here? (c) An assistant suggests `page.locator('dd').nth(1)` instead, "the second value". What would break it?
---
(a) The `<dt>` inside the `<dl class="facts">` whose text contains "Balance", then the `<dd>` directly after it (`+` is CSS's "the next sibling"). It is still anchored on text Alice can see. (b) A `<dd>` has no accessible name of its own, so no role-and-name query can say "the value next to Balance". Giving the template an explicit link between the two (an `id` on the `<dt>` and `aria-labelledby` on the `<dd>`) would make `getByLabel('Balance')` possible; that would be a change to the template, which page objects follow rather than lead. (c) Position. Add one fact above the balance (say, the account's currency) and "the second value" becomes the owner's name or the new fact; the test would then compare `$60.00` with the wrong text and fail with a misleading message, or, worse, pass against the wrong element. That is the kind of plausible-looking line worth rejecting in review.
:::

## Waiting for the reply: hold the net out first

The third test needs more than what is on the screen. Lesson 44 made the browser send an `X-Request-Id` header with each request and made Spring send the same id back; the test checks that the transfer's response really carries it. So the test needs the HTTP response to `POST /api/transfers` itself, and Playwright offers **`page.waitForResponse(…)`**, which waits until a response matching a condition arrives:

```typescript apps/ledger-web-e2e/src/transfer.spec.ts (excerpt of test 3)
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

The order of the first three lines is the idea. `waitForResponse` only listens from the moment it is called; it does not look back. Called after the click, it could start listening after a fast `201` had already arrived, and then wait for a second response that never comes, until the test times out. So the listener is started first, without `await` (the line stores a promise, a value that will hold the response later, much like a Python `Task`), then the click, then the `await` that collects the response. Playwright's own example says it in one comment: "Start waiting for response before clicking. Note no await."

```diagram
{
  "figure": "40.7",
  "type": "sequence",
  "width": 520,
  "caption": "Test 3 starts listening first, then clicks; the click crosses every process, and the listener resolves with the response that carries the browser's own request id back.",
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
A wait for an event catches only what happens after the wait starts. Create the wait, act, then collect the result. Two kinds of `expect` appear in the excerpt for the same reason: `expect(response.status()).toBe(201)` checks a value you already hold, once; `await expect(transfer.receipt)…` checks the page, and retries until the page agrees or 5 seconds pass.
:::

## Five visits, one bank

Each test gets a fresh **browser context**: Playwright's term for something like a new private-browsing window, with no cookies and no stored data ("Playwright creates a context for each test"). Lesson 30 keeps Alice's token in the browser's session storage, so every test starts logged out and logs in itself. The browser forgets between tests.

The bank does not. All five tests talk to the same Spring process and the same in-memory database, and they build on each other on purpose: test 3 moves 40.00 from Alice to Bob; test 4 logs in as Bob and expects 90.00; test 5 has Bob try to send 5000.00, expects a refusal, and checks that his balance is still 90.00 and that he still has exactly one notification. Two settings make that safe. `workers: 1` in the configuration runs one test at a time, and `test.describe.configure({ mode: 'serial' })` at the top of the spec runs them in file order and, if one fails, skips the rest ("If one of the serial tests fails, all subsequent tests are skipped").

```diagram
{
  "figure": "40.8",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The bank's state at three points of one run: the browser starts clean for every test, but the database carries test 3's transfer into tests 4 and 5.",
  "look": "Look at panel (c): the refused 5000.00 changes nothing. That unchanged balance is what test 5 asserts.",
  "legend": [
    { "role": "infra", "label": "row in the database" },
    { "role": "backend", "label": "Express store" },
    { "role": "failure", "label": "refused" }
  ],
  "panels": [
    { "title": "(a) after start-up: the migrations' seed data", "spec": { "type": "boxes",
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

:::worked Bob's test on its own
Run only test 4, by its title: `npx playwright test -g "bob logs in" --reporter=list` in `apps/ledger-web-e2e` (`-g` selects tests whose title matches; `--reporter=list` prints one line per test). What happens?

**Solution.** A fresh run seeds Bob with 50.00, and this time nobody sends him 40.00. When we ran it:

```text
✘  1 [chromium] › src/transfer.spec.ts:66:1 › bob logs in and finds the money … (5.8s)
    Error: expect(locator).toHaveText(expected) failed
    Expected: "$90.00"
    Received: "$50.00"
    Timeout:  5000ms
        14 × locator resolved to <dd>$50.00</dd>
```

| Report line | What it means |
|---|---|
| `14 × locator resolved` | the check re-read the balance 14 times, hoping it would change |
| `Timeout: 5000ms`, `(5.8s)` | it retried for the default 5 seconds before giving up |

The test is correct, but it is not independent: its starting state is test 3's transfer. That is a price of sharing one bank, paid knowingly here because the alternative (resetting the database before every test) would add a Spring restart or a cleanup endpoint to a five-test suite.
:::

:::yourturn A failure in the middle
Suppose test 3 fails at `toHaveCount(1)`, its check, after the balance, that the account page's notifications panel (lesson 39) lists exactly one entry: the notification never appears. (a) What happens to tests 4 and 5? (b) Where do you see the page as it was when the test failed? (c) Using Figure 40.1, list the boxes the fault could be in, and the first two things you would check.
---
(a) Both are skipped, because the file runs in serial mode: the report shows one failed, two skipped, two passed. (b) In the trace. The configuration's `trace: 'retain-on-failure'` records every test and keeps the record only for the ones that failed; the failure prints the path of a `trace.zip` under `dist/.playwright/apps/ledger-web-e2e/test-output/`, and `npx playwright show-trace <file>` opens it with a snapshot of the page around every action, the network requests and the browser console. (c) The balance assertion before it passed, so Angular, security, the controller, the service and the database worked. What is left is the notifications path: Spring's after-commit call to Express (lesson 38), Express itself, the dev server's `/notify` rule in `proxy.e2e.conf.json`, and the panel (lesson 39). First look at the trace's network tab for the panel's `GET /notify/notifications`: an HTML answer points at the proxy file (lesson 39's row (a)), an error status at Express. Then read the `[notifications]` lines in the run's output to see whether Spring's two `POST /notifications` arrived at all.
:::

## How Nx runs the suite, and a pass that never ran

The end-to-end tests are a project of their own in the workspace, `apps/ledger-web-e2e`, with no application code: only the configuration, the spec and the page objects. Its `project.json` names it, tags it and lists what it tests, and declares no targets at all:

```json apps/ledger-web-e2e/project.json
{
  "name": "ledger-web-e2e",
  "$schema": "../../node_modules/nx/schemas/project-schema.json",
  "projectType": "application",
  "sourceRoot": "apps/ledger-web-e2e/src",
  "tags": ["type:e2e", "scope:web"],
  "implicitDependencies": ["ledger-web", "ledger-api", "notifications"]
}
```

`implicitDependencies` is lesson 32's hand-drawn arrow: the tests import nothing from the other projects, so Nx could not find out on its own that they test the web app, the API and the notifications service. The tag `type:e2e` gets one line in lesson 35's house rules: an end-to-end project may depend on no library at all, because it drives the app from outside.

Where does the `e2e` target come from, then? From lesson 36's surveyor. One entry in `nx.json` registers Playwright's Nx plugin, which "will create a task for any project that has a Playwright configuration file present". It reads `playwright.config.mts`, finds it, and contributes a target named `e2e` that runs `playwright test` in the project's folder, plus `lint`. (It also contributes `e2e-ci` targets that split the suite one task per spec file, for spreading a large suite over several CI machines; lookup.)

```diagram
{
  "figure": "40.9",
  "type": "boxes",
  "width": 520,
  "caption": "No target is written by hand: the plugin registered in nx.json reads the configuration file and contributes the e2e target, cacheable, with its results under dist.",
  "look": "Look at project.json: no arrow leaves it. It only names the project; the configuration file beside it is what produces the target.",
  "legend": [
    { "role": "build", "label": "Nx" },
    { "role": "infra", "label": "file" },
    { "line": "dashed", "label": "contributes" }
  ],
  "nodes": [
    { "id": "nxjson", "label": "nx.json", "sub": "@nx/playwright/plugin", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
    { "id": "cfg", "label": "playwright.config.mts", "role": "infra", "mono": true, "x": 0, "y": 100, "w": 180, "h": 40 },
    { "id": "pj", "label": "project.json", "sub": "name, tags, no targets", "role": "infra", "mono": true, "x": 0, "y": 180, "w": 180, "h": 44 },
    { "id": "plugin", "label": "plugin", "sub": "reads the config", "role": "build", "x": 260, "y": 90, "w": 110, "h": 44 },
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

Two surprises from building the answer key are worth knowing, because both look like something else.

The configuration file ends in `.mts`, not `.ts`. The file needs to know its own folder, and the old way to ask Node for that does not exist in the kind of file Nx loads; with a `.ts` file, Nx failed with "`__dirname` is not defined in ES module scope". The `.mts` ending and the line `import.meta.dirname` at the top of the file are the working form; treat both as boilerplate you copy.

While the file was broken, **every** `nx` command in the workspace printed `Failed to process project graph`, not only `e2e`: a plugin that cannot read its file breaks the whole graph. If every Nx command fails at once after you added a project, suspect the newest configuration file first.

The second surprise is the cache.

:::trap A cached pass is not a run
The inferred `e2e` target is cacheable, like lesson 32's tests. Run `npx nx e2e ledger-web-e2e` twice without changing anything: the second run prints `[local cache]`, replays `5 passed (18.6s)` and says `Nx read the output from the cache instead of running the command for 1 out of 1 tasks.` after 0.8 seconds. No server started and no browser opened. That is correct when nothing the tests depend on has changed, and misleading when you are checking a fix in something outside the inputs, a running database for example. `--skip-nx-cache` forces a real run; the course's check uses it.
:::

What counts as "nothing changed" is the target's list of inputs: every file of the e2e project, the production files of the projects it depends on, and the installed Playwright version. Because of `implicitDependencies`, the projects it depends on include `ledger-web` and, through it, the feature libraries. We checked: after appending a comment to `notifications-panel.html` in `libs/web/feature-accounts`, the next run printed `Cache: 0/1 hit (0%)` and opened the browser. Without the implicit dependencies, Nx would have replayed an old pass for a page you had changed. (A change on the Java side is a different story, because of how lesson 36's Maven plugin maps Java files to projects; lesson 48 meets it and repairs it.)

:::tryit With your assistant: write the transfer page object
Ask an assistant: "Write a Playwright page object `TransferPage` for this Angular template, with `goto()`, `send(fromAccountId, toAccountId, amount)`, `receipt` and `error`", and paste lesson 20's `transfer-form.html` from `libs/web/feature-accounts/src/lib/`.

**Predict first.** Which locators will it reach for: labels and roles, or CSS classes and positions? Will `send` wait for the transfer to finish?

**Where to look.** Check three things in its answer. Every field it fills is found by its label (the template's labels are "From account #", "To account #" and "Amount"); the button by role and its name "Send money"; and `send` contains no sleep (`waitForTimeout`), because the spec does its own waiting. A receipt found by `.success` is fine (that paragraph has no role); a field found by `input:nth-of-type(2)` is the position trap from the Your turn above. Compare with the listing in your task.
:::

## Your task

:::recipe Give the mystery shopper a body, an opening routine and three page objects
Work in `practice/`, from the workspace folder (the one with `nx.json`), in the IDE's terminal.

1. **Start the lesson.** Press Start lesson in the Build tab. It adds the course-owned spec `apps/ledger-web-e2e/src/transfer.spec.ts`; read its header comment, which lists what the page objects must offer. Right now `npx nx e2e ledger-web-e2e` answers "Cannot find project".

2. **Make the folder a project.** Create `apps/ledger-web-e2e/project.json` with the listing from "How Nx runs the suite". Create `apps/ledger-web-e2e/tsconfig.json` (TypeScript settings for the folder):

   ```json apps/ledger-web-e2e/tsconfig.json
   {
     "extends": "../../tsconfig.base.json",
     "compilerOptions": {
       "outDir": "../../dist/out-tsc",
       "sourceMap": false,
       "strict": true,
       "module": "esnext",
       "moduleResolution": "bundler",
       "types": ["node"]
     },
     "include": ["playwright.config.mts", "src/**/*.ts"]
   }
   ```

   and `apps/ledger-web-e2e/eslint.config.mjs` (the workspace's lint rules, unchanged):

   ```javascript apps/ledger-web-e2e/eslint.config.mjs
   import baseConfig from '../../eslint.config.mjs';

   export default [...baseConfig];
   ```

3. **Add the house rule.** In the root `eslint.config.mjs`, in the list of `depConstraints`, after the `type:contract` line, add:

   ```javascript eslint.config.mjs (inside depConstraints)
               // End-to-end tests drive the app from OUTSIDE, through the browser: they import no workspace code at all.
               { sourceTag: 'type:e2e', onlyDependOnLibsWithTags: [] },
   ```

4. **Register the plugin.** In `nx.json`, add one more entry at the end of the `plugins` list (after the Maven plugin's entry; mind the comma):

   ```json nx.json (last entry of "plugins")
       {
         "plugin": "@nx/playwright/plugin",
         "options": {
           "targetName": "e2e"
         }
       }
   ```

5. **Write the opening routine.** Create `apps/ledger-web-e2e/playwright.config.mts` with exactly:

   ```typescript apps/ledger-web-e2e/playwright.config.mts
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

   Then run `npx nx show project ledger-web-e2e`. It should now list the targets `e2e` and `lint` (if every Nx command fails instead, re-read the surprise about `.mts`).

6. **Give the dev server its e2e windows.** In `apps/ledger-web/project.json`, inside the `serve` target's `configurations`, after the `development` entry, add the `e2e` configuration from "Its own windows" (mind the comma after `development`'s closing brace). Create `apps/ledger-web/proxy.e2e.conf.json`, and leave `proxy.conf.json` as it is:

   ```json apps/ledger-web/proxy.e2e.conf.json
   {
     "/api": {
       "target": "http://localhost:18080",
       "secure": false
     },
     "/notify": {
       "target": "http://localhost:13001",
       "secure": false,
       "pathRewrite": {
         "^/notify": ""
       }
     }
   }
   ```

7. **Write the page objects** in `apps/ledger-web-e2e/src/pages/`. Create `login.page.ts` with the listing from "One class per screen". Then write `transfer.page.ts` yourself first, following the login page's pattern: fields found by their labels "From account #", "To account #" and "Amount", the button by role and the name "Send money", `receipt` by the class `.success`, `error` by the role `alert`, `goto()` opening `/transfer`, and `send(from, to, amount)` filling the three fields (numbers with `String(…)`) and clicking. Compare with:

   ```typescript apps/ledger-web-e2e/src/pages/transfer.page.ts
   import type { Locator, Page } from '@playwright/test';

   export class TransferPage {
     readonly from: Locator;
     readonly to: Locator;
     readonly amount: Locator;
     readonly submit: Locator;
     /** "Sent $40.00 from #1 to #2 — reference LDG-…" */
     readonly receipt: Locator;
     /** The server said no (422 insufficient funds, 403 not your account, …). */
     readonly error: Locator;

     constructor(private readonly page: Page) {
       this.from = page.getByLabel('From account #');
       this.to = page.getByLabel('To account #');
       this.amount = page.getByLabel('Amount');
       this.submit = page.getByRole('button', { name: 'Send money' });
       this.receipt = page.locator('.success');
       this.error = page.getByRole('alert');
     }

     async goto(): Promise<void> {
       await this.page.goto('/transfer');
     }

     async send(fromAccountId: number, toAccountId: number, amount: string): Promise<void> {
       await this.from.fill(String(fromAccountId));
       await this.to.fill(String(toAccountId));
       await this.amount.fill(amount);
       await this.submit.click();
     }
   }
   ```

   And the account page, whose balance locator you read in the Your turn:

   ```typescript apps/ledger-web-e2e/src/pages/account.page.ts
   import type { Locator, Page } from '@playwright/test';

   export class AccountPage {
     /** The <dd> next to "Balance" in the facts list. */
     readonly balance: Locator;
     /** One entry per notification in the panel (lesson 39). */
     readonly notifications: Locator;
     readonly refresh: Locator;
     readonly statementLink: Locator;

     constructor(private readonly page: Page) {
       this.balance = page.locator('dl.facts dt', { hasText: 'Balance' }).locator('+ dd');
       this.notifications = page.locator('.notification');
       this.refresh = page.getByRole('button', { name: 'Refresh' });
       this.statementLink = page.getByRole('link', { name: /statement/i });
     }

     async goto(accountId: number): Promise<void> {
       await this.page.goto(`/accounts/${accountId}`);
     }
   }
   ```

8. **Free the e2e windows.** Run `lsof -nP -iTCP:14200 -iTCP:18080 -iTCP:13001 -sTCP:LISTEN`, which lists whatever is listening on the three e2e ports (the options are lookup). It should print nothing; if it lists a process you started (an earlier run), stop it.

9. **Run the shopper.** `npx nx e2e ledger-web-e2e --skip-nx-cache`. This starts the three processes, runs the five tests and stops everything; the first run can take a minute or more while Maven and Angular build. Expect `5 passed`. Run `lsof` from step 8 again: nothing should be left listening.

10. **Check your work.** Press **Check my work** at the top of the lesson (from a terminal: `npm run check -- 40` in the course folder). The checks read the project's shape, lint it, run the suite with the cache skipped, and fail if any e2e port is still taken afterwards.
:::

## Takeaways

1. An end-to-end test is the mystery shopper: it drives the whole running application through a real browser and replaces nothing, so it is the only test that sees how the pieces are connected; it pays for that in seconds, in a shared bank, and in vague failure reports.
2. The test pyramid is a question, not a quota: for any bug, the right test is the cheapest one that can see it, which is the lowest layer where every piece the bug needs is real; only bugs that live between pieces need the top layer.
3. Playwright's `webServer` list opens the bank before the tests (one process after another, each until its address answers) on dedicated ports with a fresh database; page objects find things by label and role, locators and `await expect` wait by themselves, a response wait is started before the click, and a cached Nx pass is not a run.

## Suggested reading

- [Playwright — Installation and first test](https://playwright.dev/docs/intro): what a spec looks like and how the runner starts; read the first test only.
- [Playwright — Web server](https://playwright.dev/docs/test-webserver): the `webServer` options used here; the table of options is lookup.
- [Playwright — Locators](https://playwright.dev/docs/locators) and [Auto-waiting](https://playwright.dev/docs/actionability): why role and label come first, and what "exactly one element" means.
- [Playwright — Assertions](https://playwright.dev/docs/test-assertions): which `expect` checks retry and which check once.
- [Playwright — Isolation](https://playwright.dev/docs/browser-contexts) and [Parallelism](https://playwright.dev/docs/test-parallel): one fresh context per test; workers and serial mode.
- [Playwright — Trace viewer](https://playwright.dev/docs/trace-viewer): reading a failed run afterwards.
- [Playwright — page.waitForResponse](https://playwright.dev/docs/api/class-page#page-wait-for-response): the "start waiting before clicking" example.
- [Nx — Playwright](https://nx.dev/docs/technologies/test-tools/playwright/introduction): which configuration files the plugin recognises and what targets it infers.
