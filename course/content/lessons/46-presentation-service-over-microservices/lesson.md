---
id: "46"
slug: "46-presentation-service-over-microservices"
title: "A presentation service over several microservices: three contracts, generated clients, one composed answer"
phase: 8
minutes: 120
format: 3
concepts:
  - { name: "microservices.io — API Composition", url: "https://microservices.io/patterns/data/api-composition.html" }
  - { name: "microservices.io — Backends for Frontends (API gateway variant)", url: "https://microservices.io/patterns/apigateway.html" }
  - { name: "Spring Framework — RestClient", url: "https://docs.spring.io/spring-framework/reference/integration/rest-clients.html" }
  - { name: "Spring Boot — Task Execution and Scheduling", url: "https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html" }
  - { name: "Java — CompletableFuture", url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html" }
  - { name: "OpenAPI Generator — java generator (restclient library)", url: "https://openapi-generator.tech/docs/generators/java" }
  - { name: "OpenAPI Generator — spring generator", url: "https://openapi-generator.tech/docs/generators/spring" }
files:
  - "libs/rates-contract/openapi/rates-api.yaml"
  - "libs/rates-contract/project.json"
  - "apps/rates-service/pom.xml"
  - "apps/rates-service/.mvn/maven.config"
  - "apps/rates-service/.mvn/settings.xml"
  - "apps/rates-service/project.json"
  - "apps/rates-service/src/main/java/dev/rates/RatesApplication.java"
  - "apps/rates-service/src/main/java/dev/rates/RatesProperties.java"
  - "apps/rates-service/src/main/java/dev/rates/RatesController.java"
  - "apps/rates-service/src/main/java/dev/rates/RateSerializer.java"
  - "apps/rates-service/src/main/java/dev/rates/RatesErrors.java"
  - "apps/rates-service/src/main/java/dev/rates/RequestIdFilter.java"
  - "apps/rates-service/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-contract/pom.xml"
  - "libs/api-contract/openapi/ledger-api.yaml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/rates/RatesClientConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/OverviewMapper.java"
  - "apps/ledger-api/project.json"
  - "libs/web/feature-accounts/src/lib/account-overview.ts"
  - "libs/web/feature-accounts/src/lib/account-overview.html"
  - "libs/web/feature-accounts/src/lib/account-detail-page.ts"
  - "libs/web/feature-accounts/src/lib/account-detail-page.html"
  - "libs/web/feature-accounts/package.json"
  - "apps/ledger-web-e2e/playwright.config.mts"
  - "apps/ledger-web-e2e/src/pages/account.page.ts"
  - "apps/notifications/src/app.ts"
  - "eslint.config.mjs"
  - "README.md"
prereqs: ["45", "44", "41", "40", "39", "38", "37", "35", "31", "26", "25", "24", "23"]
figures: 7
deferred:
  - { what: "passing Alice's token along with each runner, and a guard at every office (the rates service and the notifications service) that checks the same stamp", where: "lesson 47" }
---

After lesson 45, Ledger is three running programs and two contracts. The Spring server answers the browser on 8080, the Express notifications office across the street answers on 3001, and the shared parent POM keeps the Java rules in one place. Alice's account page shows her balance in Canadian dollars and, in lesson 39's panel, her notices. This lesson adds a fourth program, a small **rates service** on port 8081 that knows what a Canadian dollar is worth in US dollars, euros and pounds, with a contract of its own. Then it makes the Spring server do something it has never done: answer one request from the browser, `GET /api/accounts/1/overview`, by asking the rates service and the notifications service at the same time, combining their replies with its own data, and still answering when one of them is closed. Afterwards Alice's page shows her balance in four currencies and her recent activity, and the browser made one request for all of it.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "api",
  "builtThrough": "46",
  "figure": "46.1",
  "caption": "This lesson is about apps/ledger-api, which becomes the one backend the browser talks to and starts calling other services on the browser's behalf.",
  "look": "Look at what the map does not show yet: there is no box for the rates service or its contract. The standing map predates them; Figure 46.2 draws them in."
}
```

Figure 46.1 is the workspace map from lessons 23 and 37, with the Spring server highlighted. Its job changes in this lesson, and the map has no part yet for the new service, so the next figure draws the arrangement this lesson builds.

```diagram
{
  "figure": "46.2",
  "type": "boxes",
  "width": 520,
  "caption": "After this lesson the browser talks to one backend, and that backend calls two smaller services, each through a client printed from that service's own contract.",
  "look": "Look at the browser's single arrow: it never reaches port 8081 or 3001. Everything to the right of ledger-api is invisible to Alice's page.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "services" },
    { "role": "infra", "label": "data" },
    { "box": "accent", "label": "new in this lesson" }
  ],
  "nodes": [
    { "id": "web", "label": "Alice's browser", "sub": "Angular, :4200", "role": "frontend", "x": 0, "y": 100, "w": 110, "h": 48 },
    { "id": "api", "label": "ledger-api", "sub": ":8080, presentation", "role": "backend", "mono": true, "x": 200, "y": 100, "w": 130, "h": 48 },
    { "id": "db", "label": "ledger book", "sub": "H2", "role": "infra", "x": 200, "y": 220, "w": 130, "h": 40 },
    { "id": "rates", "label": "rates-service", "sub": ":8081", "role": "backend", "mono": true, "accent": true, "x": 400, "y": 30, "w": 120, "h": 48 },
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

Start with the screen Alice wants. Her account page should show, in one panel, her balance in Canadian dollars, the same balance in three other currencies, and her latest activity. Three different programs own those three facts. Ledger's database owns the balance. The rates service, new in this lesson, owns the exchange rates. The notifications office of lesson 37 owns the activity.

The obvious design is to let the browser ask each of them. Lesson 39 did exactly that for the notices panel, with a second door, `/notify`, that leads to the office across the street. Do it a third time and the counter knows three addresses, holds three sets of printed slip pads, and has to decide by itself what to show when one office is closed. Every new service adds another door, another pad, another failure to handle in the browser, and each of those is code running on Alice's machine, which lesson 19 reminded you the bank does not control.

Picture instead a **front desk**. Alice hands one slip to the desk: "my account, with everything". The desk sends runners to the back offices that hold the pieces, at the same time, collects their replies, staples the pieces together into one reply in the bank's own layout, and hands that back. If the rates office does not answer, the desk does not make Alice wait forever or tear up her request; it hands back what it has, with a note: "rates unavailable right now". Alice deals with one desk and one form. The back offices can move, split or change their own forms, and Alice never notices, because only the desk deals with them.

That front desk is what this lesson turns `ledger-api` into. Two terms first, each with its plain meaning:

- A **microservice** is a small program that does one job, owns that job's data, is built and run on its own, and is reached by other programs only over HTTP, through its contract. The notifications office has been one since lesson 37; the rates service is the second.
- The **presentation service** is the backend the browser talks to. It owns a contract shaped for the screens, and it answers some requests by calling microservices behind it and composing their answers.

The microservices.io catalogue calls the move **API composition**: an "API composer" asks each service that owns a piece of the data, then joins the results in memory.

You will also hear **backend for frontend** (BFF) for a presentation service built for one particular frontend; for this course they are the same thing.

:::keyidea One door for the browser, many offices behind it
The browser talks to one backend, through one contract shaped for its screens. That backend, the presentation service, calls the services that own each piece of data, through their own contracts, and composes one answer. Everything behind the presentation service can change without the browser noticing, as long as the presentation contract stays the same.
:::

```diagram
{
  "figure": "46.3",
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

**But why not one big program?** Ledger could simply grow a rates table of its own. Splitting a job into its own service costs something real: another process to run, another contract, calls that can fail where a method call cannot (lesson 38's table). Teams pay that cost when the job has a different owner, a different release rhythm or different scaling needs: a rates team that publishes new tables every hour should not have to wait for the bank's release, and the bank should not stop working because the rates feed is down. This course builds the rates service small, with a fixed table, so that you can see the mechanics; the reason to split in real life is always organisational first.

### Forwarding is not composing

Lesson 39 parked "the browser talking to ONE backend that forwards or composes the others", and lesson 41 already built the first half. In the packaged jar, `NotifyGatewayController` answers `/notify/**` by passing the request on to the notifications office unchanged and copying the reply back: a **gateway** that forwards. The browser has one door, but it still speaks the office's own contract through it, and the panel still uses the office's printed slip pad.

The overview is the second half: the presentation service **composes**. The browser asks a question in the presentation contract's words, and the reply is a new object, shaped for the screen, that no single office could have produced. Both live in `ledger-api` after this lesson, side by side, and that is honest about how real systems grow: the notices panel was built the forwarding way, and moving it to the composing way would mean serving its data through the presentation contract and deleting the browser's notifications client. This lesson leaves the panel as it is and builds the overview the composing way, so you can compare the two in one codebase.

## The rates office, a second Spring Boot service

The new back office is a complete Spring Boot application of its own, in `apps/rates-service`. It shares no Java code with Ledger, has its own coordinates (`dev.rates:rates-service:1.0.0-SNAPSHOT`), its own port, 8081, and its own data: a table in its settings file.

```yaml apps/rates-service/src/main/resources/application.yaml (excerpt)
server:
  port: 8081          # ledger-api has 8080, notifications 3001

# This service's data. No database, no external calls.
rates:
  base: CAD
  as-of: 2026-12-01T00:00:00Z
  table:
    USD: 0.7300
    EUR: 0.6700
    GBP: 0.5700
```

Read the table as: one Canadian dollar buys 0.73 US dollars, 0.67 euros, 0.57 pounds. These are round teaching numbers, not today's market.

Its POM is where lesson 45 pays off. Lesson 45 parked "a second Java service that inherits the same platform parent"; here it is:

```xml apps/rates-service/pom.xml (excerpt)
  <!-- The same platform parent as ledger-api (lesson 45): Java level, generator version, enforcer rules,
       "never install" — none of it is repeated here. Resolved from the repository, not from disk. -->
  <parent>
    <groupId>dev.ledger-platform</groupId>
    <artifactId>ledger-parent</artifactId>
    <version>1.1.0</version>
    <relativePath/>
  </parent>

  <!-- A separate service: its own coordinates, its own version, its own build. It depends on NO Ledger module —
       the only thing it shares with ledger-api is a contract file. -->
  <groupId>dev.rates</groupId>
  <artifactId>rates-service</artifactId>
  <version>1.0.0-SNAPSHOT</version>
```

Java 21, the generator version, the enforcer rules, "never install": all arrive from `ledger-parent:1.1.0`, and none is written here. The service is not a module of Ledger's reactor either. It is built on its own, so, as lesson 45 found, it carries its own `.mvn` folder, with a settings file that tells Maven where the platform warehouse is. It has no wrapper script of its own; its commands borrow Ledger's, `../ledger-api/mvnw`, which works because the wrapper reads its own folder for which Maven to use and the folder it was started in for the rest.

The rest of the POM lists four starters (web, validation, and two for tests) and one execution of the OpenAPI generator, which the next section is about. Nothing in it names a `dev.ledger` artifact, and that absence is a rule: two services share contracts, never code. Even the twenty-line correlation-id filter of lesson 44 exists twice, once in each service, because a shared library would tie the two builds together again.

:::tryit Ask the rates office directly
With the task done, start the service on its own (`npx nx serve rates-service`), then ask it for a table the way the presentation service will.

**Predict first.** What does `curl -si "localhost:8081/rates?base=CAD" -H "X-Request-Id: r-1"` print as status, as one header, and as the rate for USD: a number or a string? And what do `base=JPY` and `base=cad` answer?

**Where to look.** The first line, the `X-Request-Id` header and the body. Ours: `HTTP/1.1 200`, `X-Request-Id: r-1` (the service's own copy of lesson 44's filter echoes it), and `{"base":"CAD","asOf":"2026-12-01T00:00:00Z","rates":[{"currency":"EUR","rate":"0.6700"},{"currency":"GBP","rate":"0.5700"},{"currency":"USD","rate":"0.7300"}]}`: rates are strings with four decimals, for lesson 50's reason (decimals never travel as JSON numbers). `base=JPY` answers 404, `{"detail":"No rate table for base currency JPY",…}`; `base=cad` answers 400, `{"detail":"getRates.base: must match \"^[A-Z]{3}$\"",…}`, both on the bank's standard rejection slip (lesson 06).
:::

## One contract per service, one pad of slips per contract

The rates office publishes its own printed slip form, `libs/rates-contract/openapi/rates-api.yaml`. It describes one operation, `GET /rates?base=…`, and its reply, a `RateTable` with a `base`, an `asOf` time and a list of `Rate`s:

```yaml libs/rates-contract/openapi/rates-api.yaml (excerpt)
paths:
  /rates:
    get:
      operationId: getRates
      parameters:
        - name: base
          in: query
          required: true
          schema:
            type: string
            pattern: '^[A-Z]{3}$'
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/RateTable'
…
    Rate:
      description: 1 unit of the base currency = `rate` units of `currency`.
      type: object
      required: [currency, rate]
      properties:
        currency:
          type: string
        rate:
          type: string
          format: number
          example: "0.7300"
```

Everything in it is lesson 23's vocabulary: an operation with an id, a required query parameter with a pattern, a schema per JSON shape, `$ref` to point at a shape. The whole file is given in Your task.

Ledger now has three contracts, and the rule for who owns which is simple: **a contract belongs to the service that implements it**. The rates team writes `rates-api.yaml`; Ledger's team writes `ledger-api.yaml`; the notifications team wrote `notifications-api.yaml` in lesson 37. A service that only calls another service never edits that service's contract; it prints a client from it.

| Contract | Owned and implemented by | Printed on the owner's side | Printed on the caller's side | Who calls it |
|---|---|---|---|---|
| `ledger-api.yaml` (the presentation contract) | `ledger-api` (Spring, 8080) | server interfaces, in `ledger-contract` (lesson 24) | Angular client `@ledger/api-client` (lesson 26) | the browser |
| `notifications-api.yaml` | `notifications` (Express, 3001) | TypeScript types (lesson 37) | Java client in `ledger-contract` (lesson 38); Angular client (lesson 39) | `ledger-api`; lesson 39's panel through `/notify` |
| `rates-api.yaml` (new) | `rates-service` (Spring, 8081) | server interface `dev.rates.api.RatesApi`, in `rates-service` | Java client `dev.ledger.rates.api.RatesApi`, in `ledger-contract` | `ledger-api` only |

```diagram
{
  "figure": "46.4",
  "type": "boxes",
  "width": 520,
  "caption": "One contract file is printed twice: as an interface in the service that implements it and as a client class in the service that calls it, so both sides agree by construction.",
  "look": "Look at the two boxes named RatesApi: same name, same operations, opposite jobs. Neither service has a line of code the other wrote; they share only the YAML file in the middle.",
  "legend": [
    { "role": "build", "label": "the contract and the print shop" },
    { "role": "backend", "label": "printed Java" },
    { "box": "accent", "label": "the shared file" }
  ],
  "nodes": [
    { "id": "yaml", "label": "rates-api.yaml", "sub": "libs/rates-contract", "role": "build", "mono": true, "accent": true, "x": 175, "y": 0, "w": 170, "h": 48 },
    { "id": "srv", "label": "interface RatesApi", "sub": "dev.rates.api · server", "role": "backend", "mono": true, "x": 0, "y": 130, "w": 200, "h": 48 },
    { "id": "cli", "label": "class RatesApi", "sub": "dev.ledger.rates.api · client", "role": "backend", "mono": true, "x": 320, "y": 130, "w": 200, "h": 48 },
    { "id": "impl", "label": "RatesController", "sub": "rates-service: implements", "role": "backend", "mono": true, "x": 0, "y": 240, "w": 200, "h": 44 },
    { "id": "use", "label": "AccountOverviewService", "sub": "ledger-api: calls", "role": "backend", "mono": true, "x": 320, "y": 240, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "yaml", "to": "srv", "label": "generator spring" },
    { "from": "yaml", "to": "cli", "label": "generator java" },
    { "from": "impl", "to": "srv", "label": "implements", "style": "muted" },
    { "from": "use", "to": "cli", "label": "calls", "style": "muted" },
    { "from": "cli", "to": "impl", "label": "GET /rates over HTTP", "style": "dashed" }
  ]
}
```

In the picture: each back office prints its own slip form, from its own master template. The office keeps a checklist printed from that template, so it cannot forget a field (lesson 25's "the clerk signs up to the checklist"). The front desk keeps a pad of that office's slips, printed from the same template, so it cannot ask for a field that does not exist. One template per office, one pad per office at the desk.

### The office's side: a checklist

On the rates service's side, the generator's `spring` mode prints the interface, exactly as lesson 24 printed Ledger's own. The POM's execution is lesson 24's, pointed at the other file and other packages:

```xml apps/rates-service/pom.xml (excerpt: the execution)
          <execution>
            <id>generate-rates-server</id>
            <phase>generate-sources</phase>
            <goals>
              <goal>generate</goal>
            </goals>
            <configuration>
              <inputSpec>${project.basedir}/../../libs/rates-contract/openapi/rates-api.yaml</inputSpec>
              <generatorName>spring</generatorName>
              <apiPackage>dev.rates.api</apiPackage>
              <modelPackage>dev.rates.api.model</modelPackage>
              …
```

The elided part is lesson 24's list of generator switches, copied unchanged; own the three lines shown, look the rest up. Notice what is missing: a `<version>` for the plugin. The platform parent's `<pluginManagement>` supplies it, which is one of the lines lesson 45 moved into the parent so that a second service would not have to repeat it.

The controller implements the printed interface:

```java apps/rates-service/src/main/java/dev/rates/RatesController.java
package dev.rates;

import dev.rates.api.RatesApi;
import dev.rates.api.model.Rate;
import dev.rates.api.model.RateTable;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Implements the GENERATED {@link RatesApi} — the server half of rates-api.yaml. */
@RestController
public class RatesController implements RatesApi {

  private final RatesProperties properties;

  public RatesController(RatesProperties properties) {
    this.properties = properties;
  }

  @Override
  public ResponseEntity<RateTable> getRates(String base) {
    pause();
    if (!properties.base().equals(base)) {
      // Spring turns this into an application/problem+json answer (spring.mvc.problemdetails.enabled).
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No rate table for base currency " + base);
    }
    List<Rate> rates = properties.table().entrySet().stream()
        .sorted(java.util.Map.Entry.comparingByKey())
        .map(entry -> new Rate().currency(entry.getKey()).rate(entry.getValue()))
        .toList();
    return ResponseEntity.ok(new RateTable().base(base).asOf(properties.asOf()).rates(rates));
  }

  private void pause() {
    if (properties.delay().isZero()) {
      return;
    }
    try {
      Thread.sleep(properties.delay());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }
}
```

Everything here is lesson 25's shape: no mapping annotations (they are on the interface), the method's signature dictated by the contract, the printed models built with their chaining setters. `RatesProperties` is a record bound to the `rates.*` settings (lesson 05's binder). The `pause()` method is a knob for experiments: a `rates.delay` setting makes the service answer slowly on purpose, so you can watch what a slow office does to the front desk. It is zero unless you set it.

:::trap A pattern in the contract is not a 400 by itself
Our first version of the rates service answered `base=cad` with a 500. The printed interface carries the contract's pattern as a validation annotation, and a violation surfaced as a `ConstraintViolationException`, which Spring MVC does not turn into any status of its own, so it fell through as "we broke". A caller's mistake must not look like the service's failure: a 500 is what makes a front desk log a warning and give up on the office. One small class, `RatesErrors`, a `@RestControllerAdvice` like lesson 06's, turns that exception into the 400 problem document the contract promises. When you write a service from a contract, test one invalid request per constraint.
:::

### The desk's side: a pad of slips

On Ledger's side, the same file is printed as a client, by a third execution in `ledger-contract`. Lesson 38 added the second one, for the notifications client; this is its twin:

```xml apps/ledger-api/ledger-contract/pom.xml (excerpt: the third execution)
          <execution>
            <id>generate-rates-client</id>
            <phase>generate-sources</phase>
            <goals>
              <goal>generate</goal>
            </goals>
            <configuration>
              <inputSpec>${project.basedir}/../../../libs/rates-contract/openapi/rates-api.yaml</inputSpec>
              <generatorName>java</generatorName>
              <library>restclient</library>
              <output>${project.build.directory}/generated-sources/rates-client</output>
              <apiPackage>dev.ledger.rates.api</apiPackage>
              <modelPackage>dev.ledger.rates.model</modelPackage>
              <invokerPackage>dev.ledger.rates.client</invokerPackage>
              …
```

Own two things here. The generator is `java` with the `restclient` library, the client mode of lesson 38, so the output is a class whose methods make HTTP calls with Spring's `RestClient`. And every package and the output folder are the rates service's own: each printed client gets its own `ApiClient` class, `dev.ledger.rates.client.ApiClient` beside lesson 38's `dev.ledger.notifications.client.ApiClient`, so the two pads cannot be mixed up. The rest is lesson 38's switches, unchanged.

The printed class needs hiring, exactly as lesson 38's did, in the manager's notebook:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/rates/RatesClientConfig.java
package dev.ledger.rates;

import dev.ledger.config.LedgerProperties;
import dev.ledger.rates.api.RatesApi;
import dev.ledger.rates.client.ApiClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/**
 * The second generated client, wired exactly like the first (lesson 38): the generated {@code ApiClient} of the
 * rates contract around the ONE shared downstream {@link RestClient} (same JSON mapper, same timeouts, same
 * correlation-id interceptor), with its own base URL from {@code ledger.rates.base-url}.
 */
@Configuration(proxyBeanMethods = false)
public class RatesClientConfig {

  @Bean
  ApiClient ratesApiClient(RestClient downstreamRestClient, LedgerProperties properties) {
    return new ApiClient(downstreamRestClient).setBasePath(properties.rates().baseUrl());
  }

  @Bean
  RatesApi ratesApi(ApiClient ratesApiClient) {
    return new RatesApi(ratesApiClient);
  }
}
```

The address comes from a new `ledger.rates.base-url` setting, defaulting to `http://localhost:8081`, in the same `LedgerProperties` record as the notifications address. The `RestClient` it wraps is the one lesson 41 made a bean for the gateway, renamed from `notificationsRestClient` to `downstreamRestClient`, because it now serves every office: one HTTP client, with one JSON mapper, one set of timeouts (lesson 38) and one correlation-id interceptor (lesson 44), for all calls the desk makes.

### The desk's own form: presentation models

Now the presentation contract, `ledger-api.yaml`, gets the new operation, `GET /api/accounts/{id}/overview`, and its reply, `AccountOverview`. The important decision is what that reply is made of. It would be easy to return the rates service's `RateTable` and the notifications office's `Notification` list inside it. The contract does the opposite: it defines models of its own, shaped for the screen.

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt: the overview's models)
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

`ConvertedBalance` has a currency, an amount (Ledger's `Money`, two decimals) and the rate used; `ActivityItem` has a message, a time and a reference, three of the nine fields a notification has.

`DownstreamService` is an enum, `RATES` or `NOTIFICATIONS`. Only `account` and `unavailable` are required; why the others are optional is the subject of the section on failure.

One class translates the offices' models into the desk's, and it is the only class in Ledger that imports both kinds:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/OverviewMapper.java (excerpt)
  /** balance × rate, rounded to cents the way all Ledger money is. */
  static ConvertedBalance toConvertedBalance(BigDecimal balance, Rate rate) {
    BigDecimal amount = balance.multiply(rate.getRate()).setScale(Money.DISPLAY_SCALE, RoundingMode.HALF_EVEN);
    return new ConvertedBalance().currency(rate.getCurrency()).amount(amount).rate(rate.getRate().toPlainString());
  }
```

Alice's 100.00 times 0.7300 is 73.00 US dollars, rounded with lesson 50's rule. After lesson 40's 40.00 transfer to Bob her balance is 60.00, and 60.00 × 0.7300 = 43.80: the number lesson 40's mystery shopper now checks on her page.

:::keyidea Each service's models stop at the presentation service
The presentation service talks to each office in that office's words (a client printed from its contract) and to the browser in its own words (models printed from the presentation contract). One mapper translates between them. A downstream model never reaches a controller or the browser, so a change in an office's contract can break at most the mapper, and never the browser's contract.
:::

### What the contracts buy you when something changes

That last claim can be tested, and the builder of this lesson did, twice, on the finished code.

:::worked A change in the rates contract, followed to the end
The rates team changes `rates-api.yaml`. (a) It adds an optional `source` field to `RateTable`. (b) It renames `Rate.rate` to `Rate.value`. After each change, `./mvnw -q -B -DskipTests compile` runs in `apps/ledger-api` and in `apps/rates-service`. What breaks, where?

**Solution.**

| Change | `apps/rates-service` | `apps/ledger-api` | the browser |
|---|---|---|---|
| (a) add optional `source` | compiles | compiles (exit 0): the printed client model gains a getter nobody calls | unchanged |
| (b) rename `rate` → `value` | `RatesController.java:[31,58] cannot find symbol … method rate(java.math.BigDecimal)` | `OverviewMapper.java:[24,46] cannot find symbol … method getRate()`; `Ledger Contract … SUCCESS`, `Ledger App … FAILURE` | unchanged |

Look at the breaking row. In the whole workspace exactly two files stop compiling: the office's controller, which implements the contract, and the desk's mapper, the one class allowed to know the office's model. `ledger-contract` still builds (it only prints), no controller and no test fails to compile, and the presentation contract, the one the browser's client is printed from, is untouched. The break is found by the compiler on the build machine, before anything runs, which is lesson 25's promise extended across services.
:::

Nx sees the same boundary from the outside. Asked which projects a change to each contract affects, it printed (Maven's own module projects left out):

| Changed file | Affected projects |
|---|---|
| `libs/rates-contract/openapi/rates-api.yaml` | `ledger-api`, `ledger-web-e2e`, `rates-contract`, `rates-service` |
| `libs/api-contract/openapi/ledger-api.yaml` | `api-client`, `api-contract`, `ledger-api`, `ledger-web`, `ledger-web-e2e`, `web-data-access`, `web-feature-accounts`, `web-feature-auth` |
| `libs/notifications-contract/openapi/notifications-api.yaml` | `ledger-api`, `ledger-web`, `ledger-web-e2e`, `notifications`, `notifications-client`, `notifications-contract`, `web-feature-accounts` |

The first row does not contain `ledger-web` or `api-client`: the presentation contract absorbs the rates contract, and the Angular app is not even re-tested. The third row does reach the web, because lesson 39's panel prints its own client from the notifications contract: that is the price of the forwarding style, in numbers. (These arrows exist because each project lists the contracts it uses in `implicitDependencies`, lesson 32's hand-drawn arrows; the rates service lists `rates-contract` and `ledger-parent`.)

:::yourturn Which file changes?
For each request from a teammate, name the file or files that must change, and say whether the browser's code changes. (a) "Show the rate's publication time next to each converted amount." (b) "The rates team moved the service to port 9090." (c) "The rates team wants to add JPY to its table."
---
(a) The presentation contract (`ConvertedBalance` gains a field, or the existing `ratesAsOf` is used), the mapper, and the Angular template; the rates contract already has `asOf`, so nothing changes on the rates side. The browser's code changes because the screen changes, which is legitimate. (b) Only configuration: `ledger.rates.base-url` for each environment (lesson 05's binder; `LEDGER_RATES_BASE_URL` in production). No code anywhere, and the browser never knew the port. (c) Only the rates service's settings (`rates.table`): the contract already allows any number of rates, and the overview shows whatever comes back. Nothing in Ledger changes, not even its build.
:::

## Asking two offices at once

The composition itself lives in `AccountOverviewService`. Before reading it, look at the question it has to answer about time.

The desk needs two replies, one from rates and one from notifications, and neither question depends on the other's answer. Suppose each office takes 300 milliseconds to answer. If the desk sends one runner, waits for him to come back, then sends the second, Alice waits for the sum, 600 ms. If it sends two runners at the same moment and waits for both, Alice waits for the slower of the two, about 300 ms. With three offices, the difference is three times the wait against one.

That is the whole difference between **sequential** and **parallel** calls, and the builder measured it on the real code. The notifications office was started with a 300 ms delay (a `DELAY_MS` knob added to its app for this experiment) and the rates service with `--rates.delay=300ms`; then `curl -w %{time_total}` timed the overview, three runs each:

| `ledger.overview.parallel` | time for `GET /api/accounts/1/overview` |
|---|---|
| `true` (both runners at once) | 0.311 s, 0.324 s, 0.320 s |
| `false` (one after the other) | 0.620 s, 0.618 s, 0.616 s |

```diagram
{
  "figure": "46.5",
  "type": "timeline",
  "width": 520,
  "caption": "Called one after the other, two 300 ms services cost the sum of their waits; called at the same time, they cost about the slower one.",
  "look": "Look at where the response leaves in each pair of rows: at 600 ms when the calls queue up, at 300 ms when they overlap. Nothing got faster; the waits stopped being added.",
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

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (excerpt)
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

Read it in its three numbered steps.

1. **Ledger's own data first.** `accounts.getAccount` is lesson 31's ownership rule: if Bob asks for Alice's account, the answer is 404 here, and no other office ever hears about the request. The test checks exactly that, with "expect no call at all" on both offices.
2. **Two questions, written down but not yet asked.** A `Supplier` is a piece of work to run later (Python: a zero-argument lambda). Each returns an `Optional`, Java's box that holds either a value or nothing (where Python would return a value or `None`). `guarded(…)` wraps each call; what it adds is the next two sections.
3. **Ask, in parallel or in turn.** With the switch on, both tickets are handed out before either is waited for; that order is what makes them overlap. The `false` branch exists so you can measure the difference yourself.

:::trap Two calls written next to each other are not two calls in parallel
`ratesFuture.join()` written straight after `supplyAsync(askRates, …)`, before the second `supplyAsync`, would wait for rates before sending the notifications runner: sequential again, with extra threads. So would calling `ratesApi.getRates(…)` directly on two lines. Parallel means every runner has left before anyone waits. An assistant asked to "make these calls parallel" sometimes produces exactly the first version; check that all the `supplyAsync` lines come before the first `join()`.
:::

### Timeouts: a slow office must not hold the desk

Parallel calls make the wait as long as the slowest office. An office that never answers would make it infinite, and Alice's browser with it. Lesson 38 set two limits for every client the bank builds, `connect-timeout: 1s` and `read-timeout: 2s`, and because both printed clients wrap the one shared `RestClient`, the rates client has them too, without a line of new code.

The builder tested the limit: the rates service was made to answer after 3 seconds, with the read limit at 2. The overview came back after 2.326 s with `"unavailable":["RATES"]`, and Ledger's log said `Overview without rates: … Request cancelled`. The timeout turned a hang into a failure, and the next section turns a failure into a useful answer.

## Keeping the docket number when the runner changes

Lesson 44 parked one more problem here: "keeping the id when work moves to other threads". Lesson 44's correlation id travels in the worker's pocket, the **MDC**, a per-thread map; the logging pattern prints it, and lesson 44's interceptor copies it from the pocket onto every outgoing request as `X-Request-Id`. Logback's manual warned that "a child thread does not automatically inherit a copy of the mapped diagnostic context of its parent". With `supplyAsync`, the call no longer runs on the worker: it runs on a runner from the pool, whose pocket is empty. The interceptor finds nothing, and the two offices log requests that nobody can match to Alice's click.

```diagram
{
  "figure": "46.6",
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

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (excerpt)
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

Lesson 38 decided what the notifier does when the office is closed: log it and let the transfer succeed, because a notice is a side effect. The overview has the same question with a different answer, because here the office's reply is part of what Alice asked for.

There are three honest options, and the choice is a product decision before it is a technical one.

| Policy | What Alice sees when rates is down | Cost |
|---|---|---|
| fail the whole request (500 or 503) | an error instead of her account | one closed office takes down a page it is a small part of |
| pretend: empty lists, zeros | her balance and "no converted balances" | a lie: an empty list means "you have none", not "we could not ask" |
| **partial answer**: leave the part out and say why | her balance, her activity, and "balances in other currencies are unavailable right now" | the contract and the screen must handle a missing part |

Ledger takes the third. The `guarded` wrapper is its first half: any `RuntimeException` from a call (lesson 38's `RestClientException` family: refused, error status, timeout) becomes `Optional.empty()` and one warning line in the log, instead of an exception that would end Alice's request. The second half composes:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (excerpt)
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
```

The policy is also written into the presentation contract, in the operation's description: "If one of those services does not answer in time, this operation STILL answers 200: the part that depends on it is left out and the service is named in `unavailable`." A contract is where the browser's team reads what they may rely on, so the failure behaviour belongs there, not only in Java.

```diagram
{
  "figure": "46.7",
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

Real replies from the builder's run, the account first (the rates service running, then stopped):

```text
{"account":{"id":1,"ownerName":"Alice","balance":"100.00","openedAt":"2026-01-05T09:00:00Z"},"unavailable":[],"convertedBalances":[{"currency":"EUR","amount":"67.00","rate":"0.6700"},{"currency":"GBP","amount":"57.00","rate":"0.5700"},{"currency":"USD","amount":"73.00","rate":"0.7300"}],"ratesAsOf":"2026-12-01T00:00:00Z","recentActivity":[]}

{"account":{…},"unavailable":["RATES"],"recentActivity":[]}
```

and in Ledger's log, on the worker that handled the request: `WARN … [nio-8080-exec-2] [354a5e40-…] d.l.overview.AccountOverviewService : Overview without rates: I/O error on GET request for "http://localhost:8081/rates": null`. A refused connection is quick: that partial answer took 0.313 s.

### Absent is not null, and not empty

Look at the partial answer again: there is no `convertedBalances` member at all. Not `[]`, not `null`. That took two deliberate changes, and both are worth knowing because the generated code works against you here.

Our first partial answer was `…"unavailable":["RATES"],"convertedBalances":[],"ratesAsOf":null,…`. Two things had happened. The printed model starts every optional list as an empty list, so "we could not ask" came out as "you have none", the lie of the middle row of the table. And Jackson writes a field with no value as `null` by default, while the contract says the field may be **absent**: in OpenAPI, "optional" (may be left out) and "nullable" (may be present with the value null) are different promises, and the contract makes only the first.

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
(a) `200`, with the account and `"unavailable":["RATES","NOTIFICATIONS"]` and neither `convertedBalances` nor `recentActivity` member: the account is Ledger's own data and does not depend on either office (the course's test checks exactly this). (b) `404`, lesson 31's "an account you do not own looks like one that does not exist", and zero requests to the offices: the test declares "expect never" for both. (c) Two reasons. Ownership must be decided before anything is revealed or asked on Alice's behalf, and an overview of an account that does not exist would be wasted calls; and the rates conversion needs the balance anyway. Making it a third parallel call would save a few milliseconds of a local database read and give up both.
:::

:::tryit Close an office and watch the page
With all four processes running (Your task, step 14), open Alice's account page, then stop the rates service with Ctrl+C in its terminal and reload.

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

**Where to look.** Check four things in what comes back. A new contract in its own `libs/limits-contract`, owned by the new service. A client printed from that contract in `ledger-contract` (a fourth execution with its own packages), not a hand-written `RestClient` call with URL strings. A new field in the *presentation* contract's `AccountOverview` and `LIMITS` in `DownstreamService`, with the mapper as the only class that imports the limits model. And a third `guarded` supplier started before the first `join()`. If the browser gains a `limits` client or a call to a new port, the answer has broken this lesson's boundary.
:::

## Your task

:::recipe Build the rates service, then compose the overview in the presentation service
Work in `practice/`. Start lesson adds three course-owned tests (`RatesControllerTest` in the new service, `AccountOverviewTest` in `ledger-app`, `account-overview.lesson-46.spec.ts` in the accounts feature), adjusts lesson 18's routing spec to answer the overview request, and makes the e2e transfer test expect `43.80` USD. Until the steps below are done, the backend test module and the rates service do not compile. Paths are from the workspace root unless a step says otherwise.

**Part A: the rates service and its contract**

1. Start the lesson (Build tab, Start lesson).

2. Create the contract `libs/rates-contract/openapi/rates-api.yaml` with exactly this content:

   ```yaml libs/rates-contract/openapi/rates-api.yaml
   openapi: 3.0.3
   info:
     title: Ledger Rates API
     version: 0.1.0
     description: |
       The rates microservice: a small Spring Boot process that knows what one unit of a currency is worth in others.
       It owns this contract and its data (a fixed table; no external calls). Its only consumer is the Ledger
       presentation service (ledger-api), which generates a Java client from this file. The browser never calls it.
       Rates are decimal strings with four decimals ("0.7300"), never floating-point numbers.
   servers:
     - url: http://localhost:8081
       description: Local development
   tags:
     - name: Rates
       description: Exchange rates for one base currency

   paths:
     /rates:
       get:
         tags: [Rates]
         summary: The rate table for one base currency
         operationId: getRates
         parameters:
           - name: base
             in: query
             required: true
             description: ISO 4217 code of the currency the rates are expressed in
             schema:
               type: string
               pattern: '^[A-Z]{3}$'
             example: CAD
         responses:
           '200':
             description: One unit of the base currency in every other currency this service knows
             content:
               application/json:
                 schema:
                   $ref: '#/components/schemas/RateTable'
           '400':
             $ref: '#/components/responses/Problem'
           '404':
             $ref: '#/components/responses/Problem'

   components:
     responses:
       Problem:
         description: The request could not be answered (malformed base, or a base this service has no table for)
         content:
           application/problem+json:
             schema:
               $ref: '#/components/schemas/ProblemDetail'
     schemas:
       RateTable:
         type: object
         required: [base, asOf, rates]
         properties:
           base:
             type: string
             example: CAD
           asOf:
             type: string
             format: date-time
             description: When this table was published
           rates:
             type: array
             items:
               $ref: '#/components/schemas/Rate'
       Rate:
         description: 1 unit of the base currency = `rate` units of `currency`.
         type: object
         required: [currency, rate]
         properties:
           currency:
             type: string
             example: USD
           rate:
             type: string
             format: number
             example: "0.7300"
       ProblemDetail:
         description: RFC 9457 problem document.
         type: object
         required: [type, title, status]
         properties:
           type:
             type: string
             format: uri
           title:
             type: string
           status:
             type: integer
           detail:
             type: string
           instance:
             type: string
             format: uri
         additionalProperties: true
   ```

   and its Nx project, `libs/rates-contract/project.json`:

   ```json libs/rates-contract/project.json
   {
     "name": "rates-contract",
     "$schema": "../../node_modules/nx/schemas/project-schema.json",
     "projectType": "library",
     "sourceRoot": "libs/rates-contract/openapi",
     "tags": ["type:contract", "scope:shared"],
     "targets": {
       "validate": {
         "executor": "nx:run-commands",
         "options": {
           "command": "npx openapi-generator-cli validate -i libs/rates-contract/openapi/rates-api.yaml"
         }
       }
     }
   }
   ```

3. Create the service's build files. `apps/rates-service/pom.xml`:

   ```xml apps/rates-service/pom.xml
   <?xml version="1.0" encoding="UTF-8"?>
   <project xmlns="http://maven.apache.org/POM/4.0.0"
            xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
            xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
     <modelVersion>4.0.0</modelVersion>

     <!-- The same platform parent as ledger-api (lesson 45): Java level, generator version, enforcer rules,
          "never install" — none of it is repeated here. Resolved from the repository, not from disk. -->
     <parent>
       <groupId>dev.ledger-platform</groupId>
       <artifactId>ledger-parent</artifactId>
       <version>1.1.0</version>
       <relativePath/>
     </parent>

     <!-- A separate service: its own coordinates, its own version, its own build. It depends on NO Ledger module —
          the only thing it shares with ledger-api is a contract file. -->
     <groupId>dev.rates</groupId>
     <artifactId>rates-service</artifactId>
     <version>1.0.0-SNAPSHOT</version>
     <name>Rates service</name>
     <description>Exchange rates. Implements libs/rates-contract/openapi/rates-api.yaml.</description>

     <dependencies>
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-webmvc</artifactId>
       </dependency>
       <!-- The generated interface carries Bean Validation annotations (@Pattern on `base`). -->
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-validation</artifactId>
       </dependency>
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-test</artifactId>
         <scope>test</scope>
       </dependency>
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-webmvc-test</artifactId>
         <scope>test</scope>
       </dependency>
     </dependencies>

     <build>
       <plugins>
         <!-- This side of the contract generates a SERVER: the interface RatesApi and its models (generator `spring`,
              as ledger-contract does for ledger-api.yaml). The other side, ledger-api, generates a CLIENT from the same file. -->
         <plugin>
           <groupId>org.openapitools</groupId>
           <artifactId>openapi-generator-maven-plugin</artifactId>
           <executions>
             <execution>
               <id>generate-rates-server</id>
               <phase>generate-sources</phase>
               <goals>
                 <goal>generate</goal>
               </goals>
               <configuration>
                 <inputSpec>${project.basedir}/../../libs/rates-contract/openapi/rates-api.yaml</inputSpec>
                 <generatorName>spring</generatorName>
                 <apiPackage>dev.rates.api</apiPackage>
                 <modelPackage>dev.rates.api.model</modelPackage>
                 <generateSupportingFiles>false</generateSupportingFiles>
                 <generateApiTests>false</generateApiTests>
                 <generateModelTests>false</generateModelTests>
                 <generateApiDocumentation>false</generateApiDocumentation>
                 <generateModelDocumentation>false</generateModelDocumentation>
                 <typeMappings>
                   <typeMapping>DateTime=Instant</typeMapping>
                 </typeMappings>
                 <importMappings>
                   <importMapping>Instant=java.time.Instant</importMapping>
                 </importMappings>
                 <configOptions>
                   <interfaceOnly>true</interfaceOnly>
                   <useSpringBoot4>true</useSpringBoot4>
                   <useTags>true</useTags>
                   <skipDefaultInterface>true</skipDefaultInterface>
                   <openApiNullable>false</openApiNullable>
                   <documentationProvider>none</documentationProvider>
                   <annotationLibrary>none</annotationLibrary>
                   <useBeanValidation>true</useBeanValidation>
                   <useResponseEntity>true</useResponseEntity>
                   <dateLibrary>java8</dateLibrary>
                 </configOptions>
               </configuration>
             </execution>
           </executions>
         </plugin>
         <!-- The platform parent skips the Boot plugin by default; this project IS an application. -->
         <plugin>
           <groupId>org.springframework.boot</groupId>
           <artifactId>spring-boot-maven-plugin</artifactId>
           <configuration>
             <skip>false</skip>
           </configuration>
         </plugin>
       </plugins>
     </build>
   </project>
   ```

   `apps/rates-service/.mvn/maven.config`, three lines:

   ```text apps/rates-service/.mvn/maven.config
   --no-transfer-progress
   -s
   .mvn/settings.xml
   ```

   `apps/rates-service/.mvn/settings.xml`: copy the workspace root's `.mvn/settings.xml` from lesson 45 and change two things, the comment and the address, which is seen from `apps/rates-service`: `<url>file:../../platform/repo</url>`.

4. Create the service's code, in `apps/rates-service/src/main/java/dev/rates/`. `RatesController.java` is the listing in "The office's side: a checklist". The other five:

   ```java apps/rates-service/src/main/java/dev/rates/RatesApplication.java
   package dev.rates;

   import org.springframework.boot.SpringApplication;
   import org.springframework.boot.autoconfigure.SpringBootApplication;
   import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

   /** A second backend process: its own main class, its own port (8081), its own contract. */
   @SpringBootApplication
   @ConfigurationPropertiesScan
   public class RatesApplication {

     public static void main(String[] args) {
       SpringApplication.run(RatesApplication.class, args);
     }
   }
   ```

   ```java apps/rates-service/src/main/java/dev/rates/RatesProperties.java
   package dev.rates;

   import java.math.BigDecimal;
   import java.time.Duration;
   import java.time.Instant;
   import java.util.Map;
   import org.springframework.boot.context.properties.ConfigurationProperties;
   import org.springframework.boot.context.properties.bind.DefaultValue;

   /**
    * {@code rates.*}: this service's whole "database" is a table in application.yaml.
    *
    * @param base the one currency the table is expressed in
    * @param asOf when the table was published
    * @param table currency code → how many units of it one unit of {@code base} buys
    * @param delay artificial wait before answering — a knob for experiments (slow service, timeouts); zero in normal runs
    */
   @ConfigurationProperties("rates")
   public record RatesProperties(String base, Instant asOf, Map<String, BigDecimal> table, @DefaultValue("0s") Duration delay) {}
   ```

   ```java apps/rates-service/src/main/java/dev/rates/RateSerializer.java
   package dev.rates;

   import java.math.BigDecimal;
   import org.springframework.boot.jackson.JacksonComponent;
   import tools.jackson.core.JsonGenerator;
   import tools.jackson.databind.SerializationContext;
   import tools.jackson.databind.ValueSerializer;

   /** The contract says a rate is a STRING ("0.7300"): decimals never travel as JSON numbers (same rule as Ledger's money). */
   @JacksonComponent
   public class RateSerializer extends ValueSerializer<BigDecimal> {

     @Override
     public void serialize(BigDecimal value, JsonGenerator generator, SerializationContext context) {
       generator.writeString(value.setScale(4, java.math.RoundingMode.HALF_EVEN).toPlainString());
     }
   }
   ```

   ```java apps/rates-service/src/main/java/dev/rates/RatesErrors.java
   package dev.rates;

   import jakarta.validation.ConstraintViolationException;
   import org.springframework.http.HttpStatus;
   import org.springframework.http.ProblemDetail;
   import org.springframework.web.bind.annotation.ExceptionHandler;
   import org.springframework.web.bind.annotation.RestControllerAdvice;

   /**
    * The generated interface is {@code @Validated} and its {@code base} parameter carries the contract's
    * {@code @Pattern}. A violation surfaces as a {@link ConstraintViolationException}, which Spring MVC does not map to
    * a status by itself (the caller would get a 500 for a mistake that is theirs). One handler makes it the 400 the
    * contract promises.
    */
   @RestControllerAdvice
   public class RatesErrors {

     @ExceptionHandler(ConstraintViolationException.class)
     ProblemDetail invalidParameter(ConstraintViolationException e) {
       return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
     }
   }
   ```

   ```java apps/rates-service/src/main/java/dev/rates/RequestIdFilter.java
   package dev.rates;

   import jakarta.servlet.FilterChain;
   import jakarta.servlet.ServletException;
   import jakarta.servlet.http.HttpServletRequest;
   import jakarta.servlet.http.HttpServletResponse;
   import java.io.IOException;
   import java.util.UUID;
   import java.util.regex.Pattern;
   import org.slf4j.Logger;
   import org.slf4j.LoggerFactory;
   import org.slf4j.MDC;
   import org.springframework.core.Ordered;
   import org.springframework.core.annotation.Order;
   import org.springframework.stereotype.Component;
   import org.springframework.web.filter.OncePerRequestFilter;

   /**
    * This service's own copy of the correlation-id filter (lesson 44). Services share contracts, not code: the same
    * twenty lines exist in ledger-api — a shared library would couple the two builds, which is exactly what a
    * microservice boundary is meant to avoid.
    */
   @Component
   @Order(Ordered.HIGHEST_PRECEDENCE)
   public class RequestIdFilter extends OncePerRequestFilter {

     private static final Logger log = LoggerFactory.getLogger(RequestIdFilter.class);
     private static final String HEADER = "X-Request-Id";
     private static final Pattern SAFE_ID = Pattern.compile("[A-Za-z0-9._-]{1,64}");

     @Override
     protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
         throws ServletException, IOException {
       String incoming = request.getHeader(HEADER);
       String requestId = incoming != null && SAFE_ID.matcher(incoming).matches() ? incoming : UUID.randomUUID().toString();
       MDC.put("requestId", requestId);
       response.setHeader(HEADER, requestId);
       try {
         chain.doFilter(request, response);
         log.info("{} {} -> {}", request.getMethod(), request.getRequestURI() + (request.getQueryString() == null ? "" : "?" + request.getQueryString()), response.getStatus());
       } finally {
         MDC.remove("requestId");
       }
     }
   }
   ```

   And `apps/rates-service/src/main/resources/application.yaml`:

   ```yaml apps/rates-service/src/main/resources/application.yaml
   spring:
     application:
       name: rates
     mvc:
       problemdetails:
         enabled: true   # errors leave as RFC 9457 application/problem+json, like Ledger's

   server:
     port: 8081          # ledger-api has 8080, notifications 3001

   # This service's data. No database, no external calls.
   rates:
     base: CAD
     as-of: 2026-12-01T00:00:00Z
     table:
       USD: 0.7300
       EUR: 0.6700
       GBP: 0.5700

   logging:
     pattern:
       correlation: "[%X{requestId:-}] "
   ```

5. Run the service's own tests. This generates the interface from the contract, compiles the service and runs `RatesControllerTest`:

   ```bash
   cd apps/rates-service
   ../ledger-api/mvnw -B test
   ```

   Expect `Tests run: 4, Failures: 0` and `BUILD SUCCESS`.

6. Register the service with Nx: `apps/rates-service/project.json`:

   ```json apps/rates-service/project.json
   {
     "name": "rates-service",
     "$schema": "../../node_modules/nx/schemas/project-schema.json",
     "projectType": "application",
     "sourceRoot": "apps/rates-service/src",
     "tags": ["type:service", "scope:rates"],
     "implicitDependencies": ["rates-contract", "ledger-parent"],
     "targets": {
       "build": {
         "executor": "nx:run-commands",
         "cache": true,
         "inputs": ["maven", "^production"],
         "outputs": ["{projectRoot}/target"],
         "options": {
           "cwd": "apps/rates-service",
           "command": "../ledger-api/mvnw -B -ntp -DskipTests package"
         }
       },
       "test": {
         "executor": "nx:run-commands",
         "cache": true,
         "inputs": ["maven", "^production"],
         "outputs": ["{projectRoot}/target/surefire-reports"],
         "options": {
           "cwd": "apps/rates-service",
           "command": "../ledger-api/mvnw -B -ntp test"
         }
       },
       "serve": {
         "executor": "nx:run-commands",
         "continuous": true,
         "options": {
           "cwd": "apps/rates-service",
           "command": "../ledger-api/mvnw -B -ntp spring-boot:run"
         }
       }
     }
   }
   ```

   In `eslint.config.mjs`, change the `type:service` rule to `onlyDependOnLibsWithTags: ['type:contract', 'type:platform']`, and after the `scope:notifications` rule add `{ sourceTag: 'scope:rates', onlyDependOnLibsWithTags: ['scope:rates', 'scope:shared'] },`.

**Part B: the presentation service**

7. Print the rates client. In `apps/ledger-api/ledger-contract/pom.xml`, after the closing `</execution>` of `generate-notifications-client`, add a third execution: copy that whole execution and change its `<id>` to `generate-rates-client`, its `<inputSpec>` to `${project.basedir}/../../../libs/rates-contract/openapi/rates-api.yaml`, its `<output>` to `${project.build.directory}/generated-sources/rates-client`, and its three packages to `dev.ledger.rates.api`, `dev.ledger.rates.model` and `dev.ledger.rates.client` (the listing in "The desk's side: a pad of slips" shows the result; the rest of the execution stays as copied).

8. Add the overview to the presentation contract. In `libs/api-contract/openapi/ledger-api.yaml`:
   - under `tags:`, after `Admin`, add:

     ```yaml libs/api-contract/openapi/ledger-api.yaml (under tags:)
       - name: Overview
         description: One screen's worth of data, composed by this service from its own data and from other services
     ```

   - under `paths:`, after the `/api/accounts/{id}` path and before `/api/accounts/{id}/transactions`, add:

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

   - under `components: schemas:`, before `TransactionType`, add the `AccountOverview` schema from "The desk's own form", with these lines between `AccountOverview:` and `type: object`:

     ```yaml libs/api-contract/openapi/ledger-api.yaml (inside AccountOverview, first)
           description: |
             A presentation model: shaped for one screen, owned by THIS contract. None of its parts is a model of the
             rates or notifications contracts — those services can change their models without changing this one.
     ```

     and, under `ratesAsOf:`, before its `type:`, the line `description: When the rates used for convertedBalances were published. Absent with convertedBalances.`; then add these three schemas:

     ```yaml libs/api-contract/openapi/ledger-api.yaml (under components: schemas:)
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

   The `rate` description explains a real trap: declared as `format: number`, the rate became a `BigDecimal`, and Ledger's money serializer (lesson 50) wrote it as `"0.50"`, with two decimals, because a global serializer applies to every `BigDecimal`.

9. Settings for the two new switches. In `apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java`, extend the record header so that it ends `@DefaultValue Notifications notifications, @DefaultValue Rates rates, @DefaultValue Overview overview) {` (the comma after `notifications` is new; one component per line, as the others are), and add two nested records after `Notifications`:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java (inside the record)
     /** {@code ledger.rates.*}: where the rates microservice lives. */
     public record Rates(@DefaultValue("http://localhost:8081") String baseUrl) {}

     /**
      * {@code ledger.overview.*}. {@code parallel}: call the downstream services at the same time (true) or one after
      * the other (false) — a switch that exists so the difference can be measured.
      */
     public record Overview(@DefaultValue("true") boolean parallel) {}
   ```

   In `apps/ledger-api/ledger-app/src/main/resources/application.yaml`, add the `spring.jackson.default-property-inclusion: non_null` block from "Absent is not null" under `spring:` (after `mvc:`), and under `ledger:`, after `notifications:`:

   ```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (under ledger:)
     rates:
       # The Spring Boot rates service (apps/rates-service). Override: LEDGER_RATES_BASE_URL=…
       base-url: http://localhost:8081
     overview:
       parallel: true   # false = call rates, then notifications, one after the other (compare the response times)
   ```

10. One HTTP client for every office. In `ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java`, rename the bean method `notificationsRestClient` to `downstreamRestClient`, and the parameter `notificationsRestClient` of `notificationsApiClient` to `downstreamRestClient` (also where it is used). In `NotifyGatewayController.java`, rename the field and constructor parameter `notificationsRestClient` to `downstreamRestClient` (three places). Then create `ledger-app/src/main/java/dev/ledger/rates/RatesClientConfig.java` with the listing in "The desk's side: a pad of slips".

11. The overview itself, in `ledger-app/src/main/java/dev/ledger/overview/`. The controller:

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

    And the service, `AccountOverviewService.java`: assemble it from the three excerpts above (the `overview` method's steps 1 and 2, its step 3, and `guarded`) inside this frame:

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

    In `apps/ledger-api/project.json`, add `"rates-contract"` to `implicitDependencies`. Then, in `apps/ledger-api`, run `./mvnw -q -B test -Dgroups=lesson-46,lesson-38,lesson-41,lesson-44 -Dsurefire.failIfNoSpecifiedTests=false`: it prints nothing when `AccountOverviewTest` and the earlier lessons' client tests pass.

**Part C: the page and the end-to-end run**

12. The component. Create `libs/web/feature-accounts/src/lib/account-overview.ts` with the listing in "The counter reads the desk's reply", and its template `account-overview.html`:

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

    Show it on the account page: in `account-detail-page.ts` add `import { AccountOverview } from './account-overview';` and put `AccountOverview` in the `imports` array after `MoneyPipe`; in `account-detail-page.html`, add `<ledger-account-overview [accountId]="account.id" />` after the closing `</dl>`. In `libs/web/feature-accounts/package.json`, add `"@ledger/api-client": "0.0.1",` to `peerDependencies` (lesson 36's lint rule demands it, because the library now imports that client).

13. The fourth process for the mystery shopper. In `apps/ledger-web-e2e/playwright.config.mts`, add `const RATES_PORT = 18081;` after `NOTIFICATIONS_PORT`, insert the `rates` entry shown in "The mystery shopper now starts four programs" between the notifications entry and the `ledger-api` entry, and append ` --ledger.rates.base-url=http://localhost:${RATES_PORT}` inside the quoted arguments of the `ledger-api` command. In `apps/ledger-web-e2e/src/pages/account.page.ts`, add the field `readonly converted: Locator;` (with the comment `/** One entry per currency in the composed overview (lesson 46): "USD 43.80 (rate 0.7300)". */`) after `statementLink`, and in the constructor `this.converted = page.locator('.converted');`.

14. See it work. In four terminals: `npx nx serve notifications`, `npx nx serve rates-service`, `npx nx serve ledger-api`, `npx nx serve ledger-web`; log in as alice and open account 1. Then try the "Close an office" experiment above. (Optional, for the timing experiment: the answer key also gives the notifications app a `DELAY_MS` knob in `apps/notifications/src/app.ts`, and the README gains the rates service in its tables and commands.)

15. Commit, then press **Check my work** (or `npm run check -- 46`). The checks inspect the three contracts and who prints what from each, run the rates service's tests, run `AccountOverviewTest` with lessons 38, 41 and 44, run every web spec, run the end-to-end suite with four processes, and lint the workspace.
:::

## Takeaways

1. A presentation service gives the browser one door and one contract shaped for its screens, and composes each answer from its own data and from microservices that own the rest; everything behind it can change without the browser noticing.
2. Each service owns one contract; the owner prints an interface from it and every caller prints a client, and one mapper turns downstream models into presentation models, so a breaking change in an office's contract stops at that mapper, found by the compiler.
3. Independent calls go out in parallel (every runner leaves before anyone waits), each behind a timeout and a guard that carries the correlation id onto the runner's thread; when an office fails, the answer leaves its part out and names it in `unavailable` rather than failing or pretending.

## Suggested reading

- [microservices.io — API Composition](https://microservices.io/patterns/data/api-composition.html): the pattern this lesson builds, in one page, with its main drawback (large in-memory joins).
- [microservices.io — API gateway / Backends for Frontends](https://microservices.io/patterns/apigateway.html): forwarding and composing behind one door, and the BFF variant.
- [Spring Framework — REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html): `RestClient`, the synchronous client both printed clients use; skim the error-handling part.
- [Spring Boot — Task Execution and Scheduling](https://docs.spring.io/spring-boot/reference/features/task-execution-and-scheduling.html): the auto-configured `applicationTaskExecutor`, its pool and its settings.
- [Java — CompletableFuture](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html): `supplyAsync` and `join`; the rest of the class (combinators, timeouts on the future itself) is lookup.
- [OpenAPI Generator — java](https://openapi-generator.tech/docs/generators/java) and [spring](https://openapi-generator.tech/docs/generators/spring): the two generators that print the client and the server from one file; option tables are lookup.
