---
id: "51"
slug: "51-composing-one-reply-from-several-services"
title: "Composing one reply from several services: the overview, parallel calls, timeouts and partial answers"
phase: 8
minutes: 110
format: 3
concepts:
  - { name: "microservices.io — API Composition", url: "https://microservices.io/patterns/data/api-composition.html" }
  - { name: "microservices.io — API gateway / Backends for Frontends", url: "https://microservices.io/patterns/apigateway.html" }
  - { name: "Spring Boot — Task Execution and Scheduling", url: "https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html" }
  - { name: "Java — CompletableFuture", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html" }
  - { name: "Spring Framework — RestClient", url: "https://docs.spring.io/spring-framework/reference/integration/rest-clients.html" }
files:
  - "libs/api-contract/openapi/ledger-api.yaml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/OverviewMapper.java"
  - "apps/notifications/src/app.ts"
  - "libs/web/feature-accounts/src/lib/account-overview.ts"
  - "libs/web/feature-accounts/src/lib/account-overview.html"
  - "libs/web/feature-accounts/src/lib/account-detail-page.ts"
  - "libs/web/feature-accounts/src/lib/account-detail-page.html"
  - "libs/web/feature-accounts/package.json"
  - "apps/ledger-web-e2e/playwright.config.mts"
  - "apps/ledger-web-e2e/src/pages/account.page.ts"
  - "README.md"
prereqs: ["46", "44", "41", "40", "39", "38", "31", "27", "26", "25"]
figures: 7
deferred:
  - { what: "passing Alice's token along with each runner, and a guard at every office (the rates service and the notifications service) that checks the same stamp", where: "lesson 47" }
---

After lesson 46, Ledger is four running programs and three contracts, and Ledger's Spring server holds a client for the rates office on window 8081 that nothing has called yet. Alice's account page looks as it did in lesson 41. This lesson gives the Spring server a job it has never had: answer one request from the browser, `GET /api/accounts/1/overview`, by asking the rates office and the notifications office at the same time, combining their replies with its own data, and still answering when one of them is closed. Afterwards Alice's page shows her balance in four currencies and her recent activity, and the browser made one request for all of it.

```diagram
{
  "type": "map",
  "view": "services",
  "highlight": "api",
  "builtThrough": "51",
  "figure": "51.1",
  "caption": "This lesson is about apps/ledger-api, the one program that talks to the browser and, from now on, asks the other two programs on the browser's behalf.",
  "look": "Look at the arrows leaving the crimson box: \"tells\" to the notifications office (since lesson 38) and \"asks\" to the rates office. Lesson 46 wired the second one; this lesson sends the first request along it, and none of the browser's arrows changes."
}
```

Figure 51.1 is the services map of lesson 46 with Ledger's server in crimson. Every box on it already exists. What changes is the server's role: the next figure draws the request this lesson builds, from Alice's browser to the two offices and back.

```diagram
{
  "figure": "51.2",
  "type": "boxes",
  "width": 520,
  "caption": "After this lesson the browser makes one request to one backend, and that backend asks two smaller services and its own database for the pieces of the answer.",
  "look": "Look at the browser's single arrow: it never reaches port 8081 or 3001. Everything to the right of ledger-api is invisible to Alice's page.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "services" },
    { "role": "infra", "label": "data" }
  ],
  "nodes": [
    { "id": "web", "label": "Alice's browser", "sub": "Angular, :4200", "role": "frontend", "x": 0, "y": 100, "w": 110, "h": 48 },
    { "id": "api", "label": "ledger-api", "sub": ":8080, composes", "role": "backend", "mono": true, "accent": true, "x": 200, "y": 100, "w": 130, "h": 48 },
    { "id": "db", "label": "ledger book", "sub": "H2", "role": "infra", "x": 200, "y": 220, "w": 130, "h": 40 },
    { "id": "rates", "label": "rates-service", "sub": ":8081", "role": "backend", "mono": true, "x": 400, "y": 30, "w": 120, "h": 48 },
    { "id": "notif", "label": "notifications", "sub": ":3001", "role": "backend", "mono": true, "x": 400, "y": 170, "w": 120, "h": 48 }
  ],
  "edges": [
    { "from": "web", "to": "api", "label": "1 request" },
    { "from": "api", "to": "db", "label": "account", "style": "muted" },
    { "from": "api", "to": "rates", "label": "rates" },
    { "from": "api", "to": "notif", "label": "activity" }
  ]
}
```

## The front desk and its back offices

Start with the screen Alice wants. Her account page should show, in one panel, her balance in Canadian dollars, the same balance in three other currencies, and her latest activity. Three different programs own those three facts. Ledger's database owns the balance. The rates service of lesson 46 owns the exchange rates. The notifications office of lesson 37 owns the activity.

The obvious design is to let the browser ask each of them. Lesson 39 did exactly that for the notices panel, with a second door, `/notify`, that leads to the office across the street. Do it a third time and the counter knows three addresses, holds three sets of printed slip pads, and has to decide by itself what to show when one office is closed. Every new service adds another door, another pad and another failure to handle in the browser, and each of those is code running on Alice's machine, which lesson 19 reminded you the bank does not control.

Picture instead a **front desk**. Alice hands one slip to the desk: "my account, with everything". The desk sends runners to the back offices that hold the pieces, at the same time, collects their replies, staples the pieces together into one reply in the bank's own layout, and hands that back. If the rates office does not answer, the desk does not make Alice wait forever or tear up her request; it hands back what it has, with a note: "rates unavailable right now". Alice deals with one desk and one form. The back offices can move, split or change their own forms, and Alice never notices, because only the desk deals with them.

That front desk is what this lesson turns `ledger-api` into. Lesson 37 defined a microservice (a small program that does one job, owns its data and is reached only through its contract), and lesson 46 built a second one. The new term is its counterpart:

- The **presentation service** is the backend the browser talks to. It owns a contract shaped for the screens, and it answers some requests by calling microservices behind it and composing their answers.

The microservices.io catalogue calls the move **API composition**: an "API composer" asks each service that owns a piece of the data, then joins the results in memory. You will also hear **backend for frontend** (BFF) for a presentation service built for one particular frontend; for this course they are the same thing.

:::keyidea One door for the browser, many offices behind it
The browser talks to one backend, through one contract shaped for its screens. That backend, the presentation service, calls the services that own each piece of data, through their own contracts, and composes one answer. Everything behind the presentation service can change without the browser noticing, as long as the presentation contract stays the same.
:::

```diagram
{
  "figure": "51.3",
  "type": "compare",
  "width": 520,
  "caption": "Without a front desk the browser holds a door and a contract for every service; with one, it holds a single door and a single contract, and the desk deals with the offices.",
  "look": "Look at the number of arrows leaving the browser on each side: three on the left, one on the right. Each arrow on the left is a contract the browser must follow and a failure it must handle itself.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "services" }
  ],
  "left": { "title": "the browser asks everyone", "spec": { "type": "boxes",
    "nodes": [
      { "id": "b", "label": "browser", "role": "frontend", "x": 0, "y": 60, "w": 80, "h": 40 },
      { "id": "l", "label": "ledger", "role": "backend", "x": 150, "y": 0, "w": 80, "h": 34 },
      { "id": "r", "label": "rates", "role": "backend", "x": 150, "y": 63, "w": 80, "h": 34 },
      { "id": "n", "label": "notifications", "role": "backend", "x": 150, "y": 126, "w": 80, "h": 34 }
    ],
    "edges": [ { "from": "b", "to": "l" }, { "from": "b", "to": "r", "style": "accent" }, { "from": "b", "to": "n" } ] } },
  "right": { "title": "a front desk asks for it", "spec": { "type": "boxes",
    "nodes": [
      { "id": "b", "label": "browser", "role": "frontend", "x": 0, "y": 63, "w": 80, "h": 34 },
      { "id": "l", "label": "ledger-api", "role": "backend", "accent": true, "x": 110, "y": 63, "w": 70, "h": 34 },
      { "id": "r", "label": "rates", "role": "backend", "x": 200, "y": 20, "w": 70, "h": 34 },
      { "id": "n", "label": "notif.", "role": "backend", "x": 200, "y": 106, "w": 70, "h": 34 }
    ],
    "edges": [ { "from": "b", "to": "l" }, { "from": "l", "to": "r", "style": "muted" }, { "from": "l", "to": "n", "style": "muted" } ] } },
  "verdict": "The browser depends on one contract; the desk depends on the others."
}
```

Lessons 37 and 38 both parked this: "a front desk that calls several services and composes one answer", sending its messengers "at once, in parallel". This lesson builds it, and the parallel part has its own section below.

### Forwarding is not composing

Lesson 39 parked "the browser talking to ONE backend that forwards or composes the others", and lesson 41 already built the first half. In the packaged jar, `NotifyGatewayController` answers `/notify/**` by passing the request on to the notifications office unchanged and copying the reply back: a **gateway** that forwards. The browser has one door, but it still speaks the office's own contract through it, and the panel still uses the office's printed slip pad.

The overview is the second half: the presentation service **composes**. The browser asks a question in the presentation contract's words, and the reply is a new object, shaped for the screen, that no single office could have produced. Both live in `ledger-api` after this lesson, side by side, and that is honest about how real systems grow: the notices panel was built the forwarding way, and moving it to the composing way would mean serving its data through the presentation contract and deleting the browser's notifications client. This course leaves the panel as it is and builds the overview the composing way, so you can compare the two in one codebase. Lesson 46's Nx table already showed the price of the forwarding style: a change to the notifications contract reaches `ledger-web`; a change to the rates contract does not.

## The desk's own form: presentation models

The desk needs a form of its own before it can answer anything. The presentation contract, `ledger-api.yaml`, gets the new operation, `GET /api/accounts/{id}/overview`, and its reply, `AccountOverview`. The important decision is what that reply is made of. It would be easy to return the rates service's `RateTable` and the notifications office's `Notification` list inside it. The contract does the opposite: it defines models of its own, shaped for the screen.

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt: the overview's model)
    AccountOverview:
      type: object
      required: [account, unavailable]
      properties:
        account:
          $ref: '#/components/schemas/Account'
        convertedBalances:
          description: The balance in other currencies. Absent when the rates service is unavailable.
          type: array
          items:
            $ref: '#/components/schemas/ConvertedBalance'
        ratesAsOf:
          type: string
          format: date-time
        recentActivity:
          description: The latest notifications for this account, newest first (at most five). Absent when the notifications service is unavailable.
          type: array
          items:
            $ref: '#/components/schemas/ActivityItem'
        unavailable:
          description: The downstream services that did not answer. Empty when the overview is complete.
          type: array
          items:
            $ref: '#/components/schemas/DownstreamService'
```

Read it as a description of Alice's panel. `account` is lesson 25's `Account`, the one the account page already shows. `ConvertedBalance` has a currency, an amount (Ledger's `Money`, two decimals) and the rate used. `ActivityItem` has a message, a time and a reference: three of the nine fields a notification has, the three the screen shows. `DownstreamService` is an enum, `RATES` or `NOTIFICATIONS`, the offices a reply can name as missing. Only `account` and `unavailable` are required; why the others are optional is the subject of the section on failure.

The operation gets a new tag, `Overview`, so lesson 24's print shop gives it an interface of its own, `OverviewApi`, and lesson 26's target prints an Angular `OverviewService`. A controller of three lines implements the interface and hands the work to a service, `AccountOverviewService`, which the next sections build.

**But why must the contract and the controller arrive together?** Because of lesson 27. A new tag means a new printed interface that no class implements yet, and the compiler is silent about an interface nobody implements. Lesson 27's drift test is not: it starts the server and checks that every path in the contract is answered. With only the contract edited, `ContractDriftTest.everyContractPathIsImplemented` failed, ending `but could not find the following element(s): ["/api/accounts/{id}/overview"]`. A contract operation and the code that answers it go into the same commit.

One class translates the offices' models into the desk's, and it is the only class in Ledger that imports both kinds:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/OverviewMapper.java (excerpt)
  /** balance × rate, rounded to cents the way all Ledger money is. */
  static ConvertedBalance toConvertedBalance(BigDecimal balance, Rate rate) {
    BigDecimal amount = balance.multiply(rate.getRate()).setScale(Money.DISPLAY_SCALE, RoundingMode.HALF_EVEN);
    return new ConvertedBalance().currency(rate.getCurrency()).amount(amount).rate(rate.getRate().toPlainString());
  }
```

`Rate` here is the model lesson 46 printed from the rates contract, in `dev.ledger.rates.model`; `ConvertedBalance` is printed from the presentation contract, in `dev.ledger.api.model`. Alice's 100.00 times 0.7300 is 73.00 US dollars, rounded with lesson 50's rule. After lesson 40's 40.00 transfer to Bob her balance is 60.00, and 60.00 × 0.7300 = 43.80: the number lesson 40's mystery shopper checks on her page at the end of this lesson.

```diagram
{
  "figure": "51.4",
  "type": "boxes",
  "width": 520,
  "caption": "The offices' models enter ledger-api through their clients and stop at one mapper; only the desk's own models travel on to the controller and the browser.",
  "look": "Look at the mapper's right side: nothing from dev.ledger.rates.model or dev.ledger.notifications.model crosses it. A rename in an office's contract can break at most the boxes on the left of that line.",
  "legend": [
    { "role": "backend", "label": "Java in ledger-api" },
    { "role": "frontend", "label": "the browser" },
    { "line": "dashed", "label": "the seam" }
  ],
  "nodes": [
    { "id": "rt", "label": "RateTable, Rate", "sub": "dev.ledger.rates.model", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 170, "h": 44 },
    { "id": "nt", "label": "Notification", "sub": "dev.ledger.notifications.model", "role": "backend", "mono": true, "x": 0, "y": 90, "w": 170, "h": 44 },
    { "id": "map", "label": "OverviewMapper", "sub": "the only class that sees both", "role": "backend", "mono": true, "accent": true, "x": 200, "y": 40, "w": 150, "h": 54 },
    { "id": "pm", "label": "AccountOverview", "sub": "dev.ledger.api.model", "role": "backend", "mono": true, "x": 380, "y": 0, "w": 140, "h": 44 },
    { "id": "ctl", "label": "controller", "sub": "implements OverviewApi", "role": "backend", "x": 380, "y": 90, "w": 140, "h": 44 },
    { "id": "web", "label": "browser", "sub": "OverviewService", "role": "frontend", "x": 380, "y": 180, "w": 140, "h": 44 }
  ],
  "edges": [
    { "from": "rt", "to": "map", "label": "in" },
    { "from": "nt", "to": "map", "label": "in" },
    { "from": "map", "to": "pm", "label": "out" },
    { "from": "pm", "to": "ctl", "label": "returned by", "style": "muted" },
    { "from": "ctl", "to": "web", "label": "JSON", "style": "muted" }
  ]
}
```

:::keyidea Each service's models stop at the presentation service
The presentation service talks to each office in that office's words (a client printed from its contract) and to the browser in its own words (models printed from the presentation contract). One mapper translates between them. A downstream model never reaches a controller or the browser, so a change in an office's contract can break at most the mapper, and never the browser's contract.
:::

Lesson 46 tested what a contract change does when nothing in Ledger's main code read the rate model yet: renaming `Rate.rate` broke the rates service's controller and the course's client test, and Ledger's main code still compiled. Now one class does read it.

:::worked The same rename, with the mapper in place
The rates team renames `Rate.rate` to `Rate.value` in `rates-api.yaml`. With this lesson's code finished, `./mvnw -q -B -DskipTests compile` runs in `apps/ledger-api`. What stops compiling, and what does not?

**Solution.** The builder of the course ran it:

```text
[ERROR] …/ledger-app/src/main/java/dev/ledger/overview/OverviewMapper.java:[24,46] cannot find symbol
  symbol:   method getRate()
  location: variable rate of type dev.ledger.rates.model.Rate
[INFO] Ledger Contract .................................... SUCCESS
[INFO] Ledger App ......................................... FAILURE
```

| Part | Result |
|---|---|
| `ledger-contract` (prints the new client) | builds |
| `OverviewMapper` | stops: `getRate()` is gone |
| `AccountOverviewService`, the controller, every other class | not touched |
| `ledger-api.yaml` and everything printed from it, Angular included | not touched |

Look at the second and fourth rows together. The one class allowed to know the rates model is the one class that breaks, and the presentation contract, the one the browser's client is printed from, did not change. The fix is one line in the mapper, and the browser never hears about it.
:::

:::yourturn Which files change?
For each request, name the files that must change and say whether the browser's code changes. (a) "Show the rate's publication time next to the converted amounts." (b) "The notifications team adds an optional `category` field to `Notification`." (c) "Show at most three activity items instead of five."
---
(a) The presentation contract already carries `ratesAsOf`, filled from the rate table's `asOf`; only the Angular template changes, to display it. If each amount needed its own time, `ConvertedBalance` would gain a field, the mapper would fill it, and the template would show it. The rates contract already has `asOf`, so nothing changes on the rates side. (b) Nothing has to change: it is a non-breaking change, the printed client gains a getter, and the mapper copies only the three fields the screen needs. The browser does not change. (c) One constant in `AccountOverviewService` (`RECENT = 5`), and the contract's description of `recentActivity` ("at most five") for honesty. No Angular code changes: the component shows whatever list arrives.
:::

## Asking two offices at once

The composition itself lives in `AccountOverviewService`. Before reading it, look at the question it has to answer about time.

The desk needs two replies, one from rates and one from notifications, and neither question depends on the other's answer. Suppose each office takes 300 milliseconds to answer. If the desk sends one runner, waits for him to come back, then sends the second, Alice waits for the sum, 600 ms. If it sends two runners at the same moment and waits for both, Alice waits for the slower of the two, about 300 ms. With three offices, the difference is three times the wait against one.

That is the whole difference between **sequential** and **parallel** calls, and the builder measured it on the real code. The notifications office was started with a 300 ms delay (a `DELAY_MS` knob this lesson adds to its app, for experiments only) and the rates service with lesson 46's `rates.delay` setting at 300 ms; then `curl -w %{time_total}` timed the overview, three runs each:

| `ledger.overview.parallel` | time for `GET /api/accounts/1/overview` |
|---|---|
| `true` (both runners at once) | 0.311 s, 0.324 s, 0.320 s |
| `false` (one after the other) | 0.620 s, 0.618 s, 0.616 s |

```diagram
{
  "figure": "51.5",
  "type": "timeline",
  "width": 520,
  "caption": "Called one after the other, two 300 ms services cost the sum of their waits; called at the same time, they cost about the slower one.",
  "look": "Look at where the reply leaves in each pair of rows: at 600 ms when the calls queue up, at 300 ms when they overlap. Nothing got faster; the waits stopped being added.",
  "legend": [
    { "role": "backend", "label": "waiting for an office" }
  ],
  "rows": [
    { "label": "sequential: rates", "segments": [ { "from": 10, "to": 310, "label": "rates 300 ms", "role": "backend" } ] },
    { "label": "sequential: notif.", "segments": [ { "from": 310, "to": 610, "label": "notifications 300 ms", "role": "backend" } ] },
    { "label": "parallel: rates", "segments": [ { "from": 10, "to": 310, "label": "rates 300 ms", "role": "backend" } ] },
    { "label": "parallel: notif.", "segments": [ { "from": 10, "to": 310, "label": "notifications 300 ms", "role": "backend" } ] }
  ],
  "ticks": [0, 100, 200, 300, 400, 500, 600],
  "markers": [ { "t": 620, "label": "reply (seq.)" }, { "t": 320, "label": "reply (par.)", "accent": true } ]
}
```

The numbers are round by construction (300 ms each, on purpose); the ratio is the point. Without the delays every call takes a few milliseconds on one laptop and the difference disappears in the noise, which is why the knobs exist.

### Where the second runner comes from: threads

Lesson 38 said `RestClient` is synchronous: "the calling thread waits for the reply before its next line runs". Lesson 44 showed that one Tomcat thread, the worker, carries Alice's request through every desk. So with plain calls, the worker can only wait for one office at a time. To have two calls in flight, the desk needs a second pair of legs: another thread that makes one of the calls while the first makes the other.

Spring Boot already provides a pool of such threads, a bean named `applicationTaskExecutor`: in the picture, the desk's pool of runners. The Spring Boot documentation says it is auto-configured when the application defines no executor of its own, and that the pool "uses 8 core threads that can grow and shrink according to the load". Its type, `AsyncTaskExecutor`, is all the code needs to know.

Java's tool for "start this work on another thread and give me a ticket for the result" is **`CompletableFuture`**. `CompletableFuture.supplyAsync(work, executor)` hands the work to a runner from the pool and returns at once with a ticket; `join()` on the ticket waits until that runner is back and returns his result.

If you know Python, it is `concurrent.futures`: `executor.submit(fn)` returns a future, `future.result()` waits for it. Here is the core of the service:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (excerpt: steps 1 and 2)
  public AccountOverview overview(Long accountId, String username) {
    // 1. Our own data first — and the ownership rule with it: someone else's account is a 404 before any other
    //    service hears about the request.
    Account account = accounts.getAccount(accountId, username);

    // 2. Two independent questions for two services. Neither needs the other's answer, so they can be asked at once.
    Supplier<Optional<RateTable>> askRates = guarded("rates", () -> ratesApi.getRates(properties.currency()));
    Supplier<Optional<List<Notification>>> askNotifications = guarded("notifications", () -> notificationsApi.listNotifications(accountId));

    Optional<RateTable> rates;
    Optional<List<Notification>> notifications;
    if (properties.overview().parallel()) {
      CompletableFuture<Optional<RateTable>> ratesFuture = CompletableFuture.supplyAsync(askRates, executor);
      CompletableFuture<Optional<List<Notification>>> notificationsFuture = CompletableFuture.supplyAsync(askNotifications, executor);
      rates = ratesFuture.join();                 // total wait ≈ the SLOWER of the two
      notifications = notificationsFuture.join();
    } else {
      rates = askRates.get();                     // total wait ≈ the SUM of the two
      notifications = askNotifications.get();
    }
```

Read it in its numbered steps.

1. **Ledger's own data first.** `accounts.getAccount` is lesson 31's ownership rule: if Bob asks for Alice's account, the answer is 404 here, and no other office ever hears about the request. The course's test checks exactly that, with "expect no call at all" on both offices.
2. **Two questions, written down but not yet asked.** A `Supplier` is a piece of work to run later (Python: a zero-argument lambda). Each returns an `Optional`, Java's box that holds either a value or nothing (where Python would return a value or `None`). `ratesApi.getRates(…)` is lesson 46's printed client, called here for the first time, with Ledger's currency, `CAD`. `guarded(…)` wraps each call; what it adds is the next two sections.
3. **Ask, in parallel or in turn.** With the switch on, both tickets are handed out before either is waited for; that order is what makes them overlap. The `false` branch exists so you can measure the difference yourself. The switch is a new setting, `ledger.overview.parallel`, read through `LedgerProperties` like lesson 46's `ledger.rates.base-url`.

:::trap Two calls written next to each other are not two calls in parallel
`ratesFuture.join()` written straight after `supplyAsync(askRates, …)`, before the second `supplyAsync`, would wait for rates before sending the notifications runner: sequential again, with extra threads. So would calling `ratesApi.getRates(…)` directly on two lines. Parallel means every runner has left before anyone waits. An assistant asked to "make these calls parallel" sometimes produces exactly the first version; check that all the `supplyAsync` lines come before the first `join()`.
:::

### Timeouts: a slow office must not hold the desk

Parallel calls make the wait as long as the slowest office. An office that never answers would make it infinite, and Alice's browser with it. Lesson 38 set two limits for every client the bank builds, `connect-timeout: 1s` and `read-timeout: 2s`, and because both printed clients wrap the one shared `downstreamRestClient` of lesson 46, the rates client has them too, without a line of new code.

The builder tested the limit: the rates service was made to answer after 3 seconds, with the read limit at 2. The overview came back after 2.326 s with `"unavailable":["RATES"]`, and Ledger's log said `Overview without rates: … Request cancelled`. The timeout turned a hang into a failure, and a later section turns a failure into a useful answer.

## Keeping the docket number when the runner changes

Lesson 44 parked one more problem here: "keeping the id when work moves to other threads". Lesson 44's correlation id travels in the worker's pocket, the **MDC**, a per-thread map; the logging pattern prints it, and lesson 44's interceptor copies it from the pocket onto every outgoing request as `X-Request-Id`. Logback's manual warned that "a child thread does not automatically inherit a copy of the mapped diagnostic context of its parent". With `supplyAsync`, the call no longer runs on the worker: it runs on a runner from the pool, whose pocket is empty. The interceptor finds nothing, and the two offices log requests that nobody can match to Alice's click.

```diagram
{
  "figure": "51.6",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The correlation id lives in a per-thread pocket, so work handed to a pool thread loses it unless the desk copies it across on purpose.",
  "look": "Look at panel (b): the runner's pocket is empty, so the request to the rates office leaves without a docket number. Only the copy in (c) puts it back.",
  "legend": [
    { "role": "backend", "label": "a thread" },
    { "role": "failure", "label": "id lost" },
    { "box": "accent", "label": "what changed" }
  ],
  "panels": [
    { "title": "(a) on Tomcat's worker: the pocket holds the id", "spec": { "type": "boxes",
      "nodes": [
        { "id": "w", "label": "nio-8080-exec-2", "sub": "MDC: overview-demo-1", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44 },
        { "id": "r", "label": "GET /rates", "sub": "X-Request-Id: overview-demo-1", "role": "backend", "mono": true, "x": 300, "y": 0, "w": 220, "h": 44 }
      ],
      "edges": [ { "from": "w", "to": "r", "label": "sends" } ] } },
    { "title": "(b) on a pool runner, nothing copied", "spec": { "type": "boxes",
      "nodes": [
        { "id": "w", "label": "task-1", "sub": "MDC: empty", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44, "accent": true },
        { "id": "r", "label": "GET /rates", "sub": "no X-Request-Id", "role": "failure", "mono": true, "x": 300, "y": 0, "w": 220, "h": 44 }
      ],
      "edges": [ { "from": "w", "to": "r", "label": "sends" } ] } },
    { "title": "(c) guarded() copies the id onto the runner", "spec": { "type": "boxes",
      "nodes": [
        { "id": "w", "label": "task-1", "sub": "MDC: overview-demo-1", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44, "accent": true },
        { "id": "r", "label": "GET /rates", "sub": "X-Request-Id: overview-demo-1", "role": "backend", "mono": true, "x": 300, "y": 0, "w": 220, "h": 44 }
      ],
      "edges": [ { "from": "w", "to": "r", "label": "sends" } ] } }
  ]
}
```

The fix is to read the id on the worker, where it is, and put it in the runner's pocket for the duration of the call, then leave the runner's pocket as it was (runners are reused, exactly like Tomcat's workers in lesson 44). That is the first half of `guarded`:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (excerpt: guarded)
  private <T> Supplier<Optional<T>> guarded(String service, Supplier<T> call) {
    String requestId = MDC.get(CorrelationIdFilter.MDC_KEY); // read here, on the request thread
    return () -> {
      String previous = MDC.get(CorrelationIdFilter.MDC_KEY);
      if (requestId != null) {
        MDC.put(CorrelationIdFilter.MDC_KEY, requestId);
      }
      try {
        return Optional.of(call.get());
      } catch (RuntimeException e) {
        log.warn("Overview without {}: {}", service, e.getMessage());
        return Optional.empty();
      } finally {
        if (previous == null) {
          MDC.remove(CorrelationIdFilter.MDC_KEY);
        } else {
          MDC.put(CorrelationIdFilter.MDC_KEY, previous);
        }
      }
    };
  }
```

Notice where each line runs. The first line runs when `guarded` is called, on Tomcat's worker, so `requestId` captures the worker's id. Everything inside `return () -> { … }` runs later, on whichever thread executes the supplier: the runner in parallel mode, the worker itself in sequential mode. In both cases the pocket holds the right id during the call.

With one request carrying `X-Request-Id: overview-demo-1`, both offices' logs showed it: the rates service `[overview-demo-1] dev.rates.RequestIdFilter : GET /rates?base=CAD -> 200`, and Express `[overview-demo-1] GET /notifications?accountId=1 -> 200`. The course's test asserts that both downstream requests carry the incoming id. When we deleted the three lines of the `MDC.put` block from the lambda and ran it, `theOverviewIsComposedFromLedgerRatesAndNotifications` failed with `Expecting all elements of: … expected: "overview-trace-1"`: the runners' requests had left without the docket number.

## When one office is closed

Lesson 38 decided what the notifier does when the office is closed: log it and let the transfer succeed, because a notice is a side effect. The overview has the same question with a different answer, because here the office's reply is part of what Alice asked for. Lesson 46's `RatesClientTest` showed what the printed client does when an office answers with an error: it throws a `RestClientResponseException`. Left alone, that exception would end Alice's whole request.

There are three honest options, and the choice is a product decision before it is a technical one.

| Policy | What Alice sees when rates is down | Cost |
|---|---|---|
| fail the whole request (500 or 503) | an error instead of her account | one closed office takes down a page it is a small part of |
| pretend: empty lists, zeros | her balance and "no converted balances" | a lie: an empty list means "you have none", not "we could not ask" |
| **partial answer**: leave the part out and say why | her balance, her activity, and "balances in other currencies are unavailable right now" | the contract and the screen must handle a missing part |

Ledger takes the third. The `guarded` wrapper is its first half: any `RuntimeException` from a call (lesson 38's `RestClientException` family: refused, error status, timeout) becomes `Optional.empty()` and one warning line in the log, instead of an exception that would end Alice's request. The second half composes:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (excerpt: step 3)
    // 3. Compose: presentation models only (OverviewMapper), and say what is missing.
    AccountOverview overview = new AccountOverview().account(ApiMapper.toApi(account));
    rates.ifPresentOrElse(
        table -> overview
            .convertedBalances(table.getRates().stream().map(rate -> OverviewMapper.toConvertedBalance(account.getBalance(), rate)).toList())
            .ratesAsOf(table.getAsOf()),
        () -> overview.convertedBalances(null).addUnavailableItem(DownstreamService.RATES)); // null = absent on the wire (the generated model starts with an empty list)
    notifications.ifPresentOrElse(
        list -> overview.recentActivity(list.stream().limit(RECENT).map(OverviewMapper::toActivityItem).toList()),
        () -> overview.recentActivity(null).addUnavailableItem(DownstreamService.NOTIFICATIONS));
    return overview;
  }
```

`ifPresentOrElse` takes two pieces of work: the first runs when the box holds a value, the second when it is empty. `ApiMapper.toApi` is lesson 25's copier from the account entity to the printed `Account`.

The policy is also written into the presentation contract, in the operation's description: "If one of those services does not answer in time, this operation STILL answers 200: the part that depends on it is left out and the service is named in `unavailable`." A contract is where the browser's team reads what they may rely on, so the failure behaviour belongs there, not only in Java.

```diagram
{
  "figure": "51.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "When the rates office is closed, the overview still answers 200: the converted balances are left out and RATES is named in unavailable.",
  "look": "Look at what stays the same between the panels: the account and the activity. Only the part that depended on the closed office changes, and the reply says so instead of pretending.",
  "legend": [
    { "role": "backend", "label": "an office that answered" },
    { "role": "failure", "label": "an office that did not" },
    { "role": "frontend", "label": "what Alice's page gets" }
  ],
  "panels": [
    { "title": "(a) both offices answer", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "rates :8081", "sub": "200", "role": "backend", "x": 0, "y": 0, "w": 150, "h": 40 },
        { "id": "n", "label": "notifications :3001", "sub": "200", "role": "backend", "x": 0, "y": 60, "w": 150, "h": 40 },
        { "id": "o", "label": "200 overview", "sub": "account, balances, activity, unavailable []", "role": "frontend", "x": 220, "y": 25, "w": 300, "h": 50 }
      ],
      "edges": [ { "from": "r", "to": "o" }, { "from": "n", "to": "o" } ] } },
    { "title": "(b) the rates office is closed", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "rates :8081", "sub": "connection refused", "role": "failure", "x": 0, "y": 0, "w": 150, "h": 40 },
        { "id": "n", "label": "notifications :3001", "sub": "200", "role": "backend", "x": 0, "y": 60, "w": 150, "h": 40 },
        { "id": "o", "label": "200 overview", "sub": "account, activity, unavailable [RATES]", "role": "frontend", "accent": true, "x": 220, "y": 25, "w": 300, "h": 50 }
      ],
      "edges": [ { "from": "r", "to": "o", "style": "dashed", "label": "nothing" }, { "from": "n", "to": "o" } ] } }
  ]
}
```

Real replies from the builder's run, the rates service running, then stopped:

```text
{"account":{"id":1,"ownerName":"Alice","balance":"100.00","openedAt":"2026-01-05T09:00:00Z"},"unavailable":[],"convertedBalances":[{"currency":"EUR","amount":"67.00","rate":"0.6700"},{"currency":"GBP","amount":"57.00","rate":"0.5700"},{"currency":"USD","amount":"73.00","rate":"0.7300"}],"ratesAsOf":"2026-12-01T00:00:00Z","recentActivity":[]}

{"account":{…},"unavailable":["RATES"],"recentActivity":[]}
```

and in Ledger's log, on the pool thread that made the call: `WARN … [task-2] [354a5e40-…] d.l.overview.AccountOverviewService : Overview without rates: I/O error on GET request for "http://localhost:8081/rates": null`. A refused connection is quick: the rates call fails in a few milliseconds, so the partial answer takes as long as the notifications call does (0.005 s on our run with no delay set).

### Absent is not null, and not empty

Look at the partial answer again: there is no `convertedBalances` member at all. Not `[]`, not `null`. That took two deliberate changes, and both are worth knowing because the generated code works against you here.

Our first partial answer was `…"unavailable":["RATES"],"convertedBalances":[],"ratesAsOf":null,…`. Two things had happened. The printed model starts every optional list as an empty list, so "we could not ask" came out as "you have none", the lie of the middle row of the table. And Jackson, the JSON writer, writes a field with no value as `null` by default, while the contract says the field may be **absent**: in OpenAPI, "optional" (may be left out) and "nullable" (may be present with the value null) are different promises, and the contract makes only the first.

The fixes: the service sets the missing part to `null` explicitly (the `convertedBalances(null)` above, with a comment saying why), and one setting tells Jackson to leave out every property that has no value, for the whole API:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (excerpt)
spring:
  jackson:
    # An OPTIONAL property of the contract that has no value is left out of the JSON, not written as null:
    # "optional" (may be absent) and "nullable" (may be null) are different promises, and the contracts make the first.
    default-property-inclusion: non_null
```

Changing how every reply of the API is written is not a small step, so the builder ran the whole reactor's 114 tests after it; they still passed.

:::trap A missing part is not an empty list
`"convertedBalances": []` tells the page "this account has no balances in other currencies", and the page will happily show nothing. Only a missing member, together with `unavailable: ["RATES"]`, lets the page say "unavailable right now". When you review a composed endpoint, ask for its partial answer and check each missing part is absent and named, never defaulted.
:::

:::yourturn Both offices closed
(a) Predict the status and the body of the overview when both the rates service and the notifications office are down. (b) Bob, logged in, asks for `/api/accounts/1/overview`. What does he get, and how many requests reach the two offices? (c) Why must step 1 of the service, `accounts.getAccount`, come before the two questions rather than in parallel with them?
---
(a) `200`, with the account and `"unavailable":["RATES","NOTIFICATIONS"]` and neither a `convertedBalances` nor a `recentActivity` member: the account is Ledger's own data and does not depend on either office (the course's test checks exactly this). (b) `404`, lesson 31's "an account you do not own looks like one that does not exist", and zero requests to the offices: the test declares "expect never" for both. (c) Two reasons. Ownership must be decided before anything is revealed or asked on Alice's behalf, and an overview of an account that does not exist would be wasted calls; and the rates conversion needs the balance anyway. Making it a third parallel call would save a few milliseconds of a local database read and give up both.
:::

:::tryit Close an office and watch the page
With all four programs running (Your task, step 10), open Alice's account page, then stop the rates service with Ctrl+C in its terminal and reload.

**Predict first.** Which parts of the page change, which stay, and what does Ledger's terminal print?

**Where to look.** The Overview panel: the converted balances disappear and "Balances in other currencies are unavailable right now." appears; the balance, the deposit form, the activity and lesson 39's notices panel are untouched. In the browser's Network tab, still exactly one request for the overview, answered 200. In Ledger's terminal, one `WARN … Overview without rates: I/O error on GET request for "http://localhost:8081/rates"` line with the request's id in brackets. Start the service again and reload: the balances come back, no restart of Ledger needed.
:::

## The counter reads the desk's reply

On the browser's side, the overview is a small component in the accounts feature library (lesson 34), and it uses only the presentation contract's printed client:

```ts libs/web/feature-accounts/src/lib/account-overview.ts
import { Component, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { OverviewService } from '@ledger/api-client';
import { MoneyPipe } from '@ledger/web/ui';

@Component({
  selector: 'ledger-account-overview',
  imports: [MoneyPipe],
  templateUrl: './account-overview.html',
})
export class AccountOverview {
  readonly accountId = input.required<number>();

  /**
   * Generated from ledger-api.yaml — the PRESENTATION contract, the only contract this component knows.
   * The balances come from a rates service and the activity from a notifications service, but that is the
   * Ledger API's business: the browser makes one request and gets one composed answer.
   */
  private readonly overviewApi = inject(OverviewService);

  protected readonly overview = rxResource({
    params: () => this.accountId(),
    stream: ({ params: id }) => this.overviewApi.getAccountOverview({ id }),
  });
}
```

It is lesson 39's panel pattern: an `rxResource` that asks again whenever the account id changes, over a printed client method. The `OverviewService` was printed by lesson 26's target the moment the contract gained the `Overview` tag. The template (given in Your task) shows each converted balance as an element with the class `converted`, each activity item, and one sentence per entry in `unavailable`, and it shows the error paragraph only when the request itself fails. A partial answer is not an error; the page treats it as data.

There is no Angular client for the rates contract, and the check makes sure no web source mentions port 8081 or `/rates`. The counter never learns that a rates office exists.

### The mystery shopper now starts four programs

Lesson 40 parked "a fourth process in the end-to-end run (the rates service) and a test of the composed answer". The Playwright configuration gains a fourth entry in its list of servers to start, the rates service on its own test port, 18081, and the Ledger server is told where it is:

```ts apps/ledger-web-e2e/playwright.config.mts (excerpt: the new entry)
    {
      name: 'rates',
      // The second microservice (lesson 46): its own Maven project, started with the shared wrapper script.
      command: `../ledger-api/mvnw -q -B -ntp spring-boot:run -Dspring-boot.run.arguments=--server.port=${RATES_PORT}`,
      cwd: path.join(workspaceRoot, 'apps/rates-service'),
      url: `http://localhost:${RATES_PORT}/rates?base=CAD`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
```

The transfer test, updated by the course at the start of this lesson, now also checks that after Alice's 40.00 transfer her page shows `43.80` next to USD: 60.00 × 0.7300, composed by the desk from Ledger's balance and the rates office's table, through the real browser. The page object gains one locator for it, `converted`. On the builder's machine the suite ran `5 passed (19.7s)`, and the four test ports were free afterwards.

:::tryit With your assistant: add a third office
Ask an assistant: "Add a `limits` service that tells the Ledger API each account's daily transfer limit, and show the limit in the account overview."

**Predict first.** List the files you expect it to create or change, by service, before you read its answer.

**Where to look.** Check four things in what comes back. A new contract in its own `libs/limits-contract`, owned by the new service. A client printed from that contract in `ledger-contract` (a fourth execution with its own packages, lesson 46's recipe), not a hand-written `RestClient` call with URL strings. A new field in the *presentation* contract's `AccountOverview` and `LIMITS` in `DownstreamService`, with the mapper as the only class that imports the limits model. And a third `guarded` supplier started before the first `join()`. If the browser gains a `limits` client or a call to a new port, the answer has broken this lesson's boundary.
:::

## Your task

:::recipe Compose the overview in the presentation service and show it on Alice's page
Work in `practice/`. Start lesson adds the course-owned tests: `AccountOverviewTest` in `ledger-app`, `account-overview.lesson-51.spec.ts` in the accounts feature, an answer to the overview request in lesson 18's routing spec, and the e2e transfer test's check for `43.80` USD. Until the steps below are done, the backend test module does not compile. Paths are from the workspace root unless a step says otherwise.

**Part A: the presentation service**

1. Start the lesson (Build tab, Start lesson).

2. Add the overview to the presentation contract, `libs/api-contract/openapi/ledger-api.yaml`, in three places.
   - Under `tags:`, after `Admin`:

     ```yaml libs/api-contract/openapi/ledger-api.yaml (under tags:)
       - name: Overview
         description: One screen's worth of data, composed by this service from its own data and from other services
     ```

   - Under `paths:`, after the `/api/accounts/{id}/deposits` path and before `/api/accounts/{id}/transactions`:

     ```yaml libs/api-contract/openapi/ledger-api.yaml (under paths:)
       /api/accounts/{id}/overview:
         parameters:
           - $ref: '#/components/parameters/AccountId'
         get:
           tags: [Overview]
           summary: An account with its balance in other currencies and its recent activity
           description: |
             Composed by the Ledger API. The account comes from Ledger's own database; the converted balances come from
             the rates service and the recent activity from the notifications service. If one of those services does
             not answer in time, this operation STILL answers 200: the part that depends on it is left out and the
             service is named in `unavailable`. Clients must treat `convertedBalances` and `recentActivity` as optional.
           operationId: getAccountOverview
           responses:
             '200':
               description: The overview — complete, or partial with `unavailable` saying what is missing
               content:
                 application/json:
                   schema:
                     $ref: '#/components/schemas/AccountOverview'
             '404':
               $ref: '#/components/responses/NotFound'
     ```

   - Under `components:` → `schemas:`, just before `TransactionType:`, these four schemas:

     ```yaml libs/api-contract/openapi/ledger-api.yaml (under components: schemas:)
         AccountOverview:
           description: |
             A presentation model: shaped for one screen, owned by THIS contract. None of its parts is a model of the
             rates or notifications contracts — those services can change their models without changing this one.
           type: object
           required: [account, unavailable]
           properties:
             account:
               $ref: '#/components/schemas/Account'
             convertedBalances:
               description: The balance in other currencies. Absent when the rates service is unavailable.
               type: array
               items:
                 $ref: '#/components/schemas/ConvertedBalance'
             ratesAsOf:
               description: When the rates used for convertedBalances were published. Absent with convertedBalances.
               type: string
               format: date-time
             recentActivity:
               description: The latest notifications for this account, newest first (at most five). Absent when the notifications service is unavailable.
               type: array
               items:
                 $ref: '#/components/schemas/ActivityItem'
             unavailable:
               description: The downstream services that did not answer. Empty when the overview is complete.
               type: array
               items:
                 $ref: '#/components/schemas/DownstreamService'
         ConvertedBalance:
           type: object
           required: [currency, amount, rate]
           properties:
             currency:
               type: string
               example: USD
             amount:
               $ref: '#/components/schemas/Money'
             rate:
               description: |
                 Units of `currency` per unit of the account's currency, as the rates service published it ("0.7300").
                 A plain string on purpose (no `format: number`): in this API a decimal-formatted string is MONEY and is
                 written with two decimals; a rate has four.
               type: string
               example: "0.7300"
         ActivityItem:
           type: object
           required: [message, occurredAt]
           properties:
             message:
               type: string
               example: You sent 40.00 to account 2
             occurredAt:
               type: string
               format: date-time
             reference:
               type: string
               example: LDG-3F2A-1
         DownstreamService:
           type: string
           enum: [RATES, NOTIFICATIONS]
     ```

   The `rate` description records a real trap: declared as `format: number`, the rate became a `BigDecimal`, and Ledger's money serializer (lesson 50) wrote it as `"0.50"`, with two decimals, because a global serializer applies to every `BigDecimal`.

3. Settings for the parallel switch and for absent parts. In `apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java`, change the end of the record header from `@DefaultValue Rates rates) {` to `@DefaultValue Rates rates,` followed by a new line `@DefaultValue Overview overview) {`, and add this nested record after `Rates`:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java (inside the record)
     /**
      * {@code ledger.overview.*}. {@code parallel}: call the downstream services at the same time (true) or one after
      * the other (false) — a switch that exists so the difference can be measured.
      */
     public record Overview(@DefaultValue("true") boolean parallel) {}
   ```

   In `apps/ledger-api/ledger-app/src/main/resources/application.yaml`, add the `jackson:` block from "Absent is not null" under `spring:`, right after the `mvc:` block, and under `ledger:`, after the `rates:` block:

   ```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (under ledger:)
     overview:
       parallel: true   # false = call rates, then notifications, one after the other (compare the response times)
   ```

4. The overview itself, in `apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/`. The controller:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewController.java
   package dev.ledger.overview;

   import dev.ledger.api.OverviewApi;
   import dev.ledger.api.model.AccountOverview;
   import dev.ledger.security.CurrentUser;
   import org.springframework.http.ResponseEntity;
   import org.springframework.web.bind.annotation.RestController;

   /** GET /api/accounts/{id}/overview — implements the generated OverviewApi of the presentation contract. */
   @RestController
   public class AccountOverviewController implements OverviewApi {

     private final AccountOverviewService overviewService;
     private final CurrentUser currentUser;

     public AccountOverviewController(AccountOverviewService overviewService, CurrentUser currentUser) {
       this.overviewService = overviewService;
       this.currentUser = currentUser;
     }

     @Override
     public ResponseEntity<AccountOverview> getAccountOverview(Long id) {
       return ResponseEntity.ok(overviewService.overview(id, currentUser.username()));
     }
   }
   ```

   The mapper, whose method `toConvertedBalance` is shown in "The desk's own form":

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/OverviewMapper.java
   package dev.ledger.overview;

   import dev.ledger.api.model.ActivityItem;
   import dev.ledger.api.model.ConvertedBalance;
   import dev.ledger.money.Money;
   import dev.ledger.notifications.model.Notification;
   import dev.ledger.rates.model.Rate;
   import java.math.BigDecimal;
   import java.math.RoundingMode;

   /**
    * Downstream models in, presentation models out. This is the ONLY class that imports both
    * {@code dev.ledger.rates.model} / {@code dev.ledger.notifications.model} (generated from the other services'
    * contracts) and {@code dev.ledger.api.model} (generated from OUR contract). A downstream model never reaches a
    * controller: if the rates service renames a field, this file stops compiling and nothing else does —
    * and the browser's contract does not change at all.
    */
   final class OverviewMapper {

     private OverviewMapper() {}

     /** balance × rate, rounded to cents the way all Ledger money is. */
     static ConvertedBalance toConvertedBalance(BigDecimal balance, Rate rate) {
       BigDecimal amount = balance.multiply(rate.getRate()).setScale(Money.DISPLAY_SCALE, RoundingMode.HALF_EVEN);
       return new ConvertedBalance().currency(rate.getCurrency()).amount(amount).rate(rate.getRate().toPlainString());
     }

     /** A notification has nine fields; the overview screen needs three. */
     static ActivityItem toActivityItem(Notification notification) {
       return new ActivityItem()
           .message(notification.getMessage())
           .occurredAt(notification.getOccurredAt())
           .reference(notification.getReference());
     }
   }
   ```

   And the service, `AccountOverviewService.java`: inside this frame, replace the first comment with the `overview` method (the excerpt "steps 1 and 2" followed by the excerpt "step 3", which ends the method) and the second comment with the `guarded` excerpt.

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (frame)
   package dev.ledger.overview;

   import dev.ledger.account.Account;
   import dev.ledger.account.AccountService;
   import dev.ledger.api.model.AccountOverview;
   import dev.ledger.api.model.DownstreamService;
   import dev.ledger.config.LedgerProperties;
   import dev.ledger.notifications.api.NotificationsApi;
   import dev.ledger.notifications.model.Notification;
   import dev.ledger.rates.api.RatesApi;
   import dev.ledger.rates.model.RateTable;
   import dev.ledger.web.ApiMapper;
   import dev.ledger.web.CorrelationIdFilter;
   import java.util.List;
   import java.util.Optional;
   import java.util.concurrent.CompletableFuture;
   import java.util.function.Supplier;
   import org.slf4j.Logger;
   import org.slf4j.LoggerFactory;
   import org.slf4j.MDC;
   import org.springframework.core.task.AsyncTaskExecutor;
   import org.springframework.stereotype.Service;

   @Service
   public class AccountOverviewService {

     private static final Logger log = LoggerFactory.getLogger(AccountOverviewService.class);
     private static final int RECENT = 5;

     private final AccountService accounts;
     private final RatesApi ratesApi;
     private final NotificationsApi notificationsApi;
     private final AsyncTaskExecutor executor;
     private final LedgerProperties properties;

     public AccountOverviewService(AccountService accounts, RatesApi ratesApi, NotificationsApi notificationsApi,
         AsyncTaskExecutor applicationTaskExecutor, LedgerProperties properties) {
       this.accounts = accounts;
       this.ratesApi = ratesApi;
       this.notificationsApi = notificationsApi;
       this.executor = applicationTaskExecutor; // Boot's auto-configured executor for work that leaves the request thread
       this.properties = properties;
     }

     // public AccountOverview overview(Long accountId, String username) { … steps 1, 2 and 3 … }

     // private <T> Supplier<Optional<T>> guarded(String service, Supplier<T> call) { … }
   }
   ```

5. Run the overview's test with the client tests of lessons 46, 38, 41 and 44. From `apps/ledger-api`:

   ```bash
   cd apps/ledger-api
   ./mvnw -q -B test -Dgroups=lesson-51,lesson-46,lesson-38,lesson-41,lesson-44 -Dsurefire.failIfNoSpecifiedTests=false
   cd ../..
   ```

   It prints a few hundred lines of Spring log, some of them `WARN` lines the tests provoke on purpose; `AccountOverviewTest` and the earlier tests passed if it exits 0 with no `[ERROR]` line.

**Part B: the page, the knob and the end-to-end run**

6. The component. Create `libs/web/feature-accounts/src/lib/account-overview.ts` with the listing in "The counter reads the desk's reply", and its template `account-overview.html`:

   ```html libs/web/feature-accounts/src/lib/account-overview.html
   <section class="overview" aria-labelledby="overview-title">
     <h2 id="overview-title">Overview</h2>

     @if (overview.error()) {
       <p class="error" role="alert">Could not load the overview.</p>
     } @else if (overview.hasValue()) {
       @let data = overview.value();

       <!-- Optional in the contract: absent when the rates service did not answer. -->
       @if (data.convertedBalances; as balances) {
         <ul class="converted-list">
           @for (converted of balances; track converted.currency) {
             <li class="converted">{{ converted.currency }} {{ converted.amount }} <span class="rate">(rate {{ converted.rate }})</span></li>
           }
         </ul>
       }

       @if (data.recentActivity; as activity) {
         <ul class="activity-list">
           @for (item of activity; track $index) {
             <li class="activity">{{ item.message }}</li>
           } @empty {
             <li class="hint">No activity yet.</li>
           }
         </ul>
       }

       <!-- The contract's partial-failure policy, made visible: the page still works, and says what it could not get. -->
       @for (service of data.unavailable; track service) {
         <p class="unavailable">
           @if (service === 'RATES') {
             Balances in other currencies are unavailable right now.
           } @else {
             Recent activity is unavailable right now.
           }
         </p>
       }
     } @else {
       <p class="status">Loading overview…</p>
     }
   </section>
   ```

   Show it on the account page: in `libs/web/feature-accounts/src/lib/account-detail-page.ts` add `import { AccountOverview } from './account-overview';` and put `AccountOverview` in the `imports` array after `MoneyPipe`; in `account-detail-page.html`, add `<ledger-account-overview [accountId]="account.id" />` after the closing `</dl>`. In `libs/web/feature-accounts/package.json`, add `"@ledger/api-client": "0.0.1",` to `peerDependencies` (lesson 35's dependency check demands it, because the library now imports that client).

7. The fourth program for the mystery shopper. In `apps/ledger-web-e2e/playwright.config.mts`, add `const RATES_PORT = 18081;` after `NOTIFICATIONS_PORT`, insert the `rates` entry shown in "The mystery shopper now starts four programs" between the notifications entry and the `ledger-api` entry, and append ` --ledger.rates.base-url=http://localhost:${RATES_PORT}` inside the quoted arguments of the `ledger-api` command. In `apps/ledger-web-e2e/src/pages/account.page.ts`, add the field `readonly converted: Locator;` (with the comment `/** One entry per currency in the composed overview (lesson 51): "USD 43.80 (rate 0.7300)". */`) after `statementLink`, and in the constructor `this.converted = page.locator('.converted');`.

8. The experiment knob for the notifications office. In `apps/notifications/src/app.ts`, inside `createApp`, right after `app.disable('x-powered-by');`, add:

   ```ts apps/notifications/src/app.ts (inside createApp)
     // A knob for experiments: DELAY_MS=300 makes every answer wait 300 ms (a slow service, without touching its code).
     const delayMs = Number(process.env['DELAY_MS'] ?? 0);
     if (delayMs > 0) {
       app.use((_req, _res, next) => {
         setTimeout(() => next(), delayMs);
       });
     }
   ```

9. (Optional) In `README.md`, replace the sentence "The browser never calls the rates service: ledger-api holds the only client generated from that contract." with "ledger-api is the only service the browser needs for the account overview: it composes its own data with answers from the other two." Not checked; the answer key has it.

10. See it work. In four terminals: `npx nx serve notifications`, `npx nx serve rates-service`, `npx nx serve ledger-api`, `npx nx serve ledger-web`; log in as alice and open account 1. Then try "Close an office and watch the page". For the timing table, restart the notifications office with `DELAY_MS=300 npx nx serve notifications` and the rates service with `RATES_DELAY=300ms npx nx serve rates-service` (lesson 05's rule: an environment variable overrides the setting `rates.delay`). Time `GET /api/accounts/1/overview` with `curl -s -o /dev/null -w '%{time_total}\n' localhost:8080/api/accounts/1/overview -H "Authorization: Bearer $TOKEN"`, with Alice's card in `$TOKEN` (lesson 29's login command, with `alice` as the user). Then restart Ledger's server as `LEDGER_OVERVIEW_PARALLEL=false npx nx serve ledger-api` and time it again.

11. Commit, then press **Check my work** (or `npm run check -- 51`). The checks inspect the presentation contract, the composition and its boundaries, run `AccountOverviewTest` with lessons 46, 38, 41 and 44, run every web spec, run the end-to-end suite with four programs, and lint the workspace.
:::

## Takeaways

1. A presentation service gives the browser one door and one contract shaped for its screens, and composes each answer from its own data and from microservices that own the rest; everything behind it can change without the browser noticing.
2. The presentation contract has models of its own, and one mapper turns the offices' models into them, so a breaking change in an office's contract stops at that mapper, found by the compiler.
3. Independent calls go out in parallel (every runner leaves before anyone waits), each behind a timeout and a guard that carries the correlation id onto the runner's thread; when an office fails, the answer leaves its part out and names it in `unavailable` rather than failing or pretending.

## Suggested reading

- [microservices.io — API Composition](https://microservices.io/patterns/data/api-composition.html): the pattern this lesson builds, in one page, with its main drawback (large in-memory joins).
- [microservices.io — API gateway / Backends for Frontends](https://microservices.io/patterns/apigateway.html): forwarding and composing behind one door, and the BFF variant.
- [Spring Boot — Task Execution and Scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html): the auto-configured `applicationTaskExecutor`, its pool and its settings.
- [Java — CompletableFuture](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html): `supplyAsync` and `join`; the rest of the class (combinators, timeouts on the future itself) is lookup.
- [Spring Framework — REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html): `RestClient` and its exceptions, the failures that `guarded` turns into missing parts.
