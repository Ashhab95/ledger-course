---
id: "48"
slug: "48-presentation-service-over-microservices"
title: "A second microservice: its own contract, a generated server on its side and a generated client on the caller's"
phase: 8
minutes: 80
format: 3
concepts:
  - { name: "microservices.io — Microservice architecture", url: "https://microservices.io/patterns/microservices.html" }
  - { name: "OpenAPI Generator — spring generator", url: "https://openapi-generator.tech/docs/generators/spring" }
  - { name: "OpenAPI Generator — java generator (restclient library)", url: "https://openapi-generator.tech/docs/generators/java" }
  - { name: "Spring Framework — RestClient", url: "https://docs.spring.io/spring-framework/reference/integration/rest-clients.html" }
  - { name: "Spring Boot — Testing REST clients (@RestClientTest)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html#testing.spring-boot-applications.autoconfigured-rest-client" }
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
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/rates/RatesClientConfig.java"
  - "apps/ledger-api/project.json"
  - "eslint.config.mjs"
  - "README.md"
prereqs: ["47", "43", "41", "40", "38", "28", "27", "26"]
figures: 4
deferred:
  - { what: "the first call to the rates client: Ledger's server answering one browser request by asking the rates office and the notifications office and composing one reply (the presentation service)", where: "lesson 49" }
  - { what: "what the caller does when the rates office is slow or closed (timeouts in practice, partial answers)", where: "lesson 49" }
  - { what: "the rates service as a fourth process in the end-to-end run", where: "lesson 49" }
  - { what: "a guard at the rates office: today it answers anyone who reaches window 8081", where: "lesson 50" }
---

After lesson 47, Ledger is three running programs and two contracts. The Spring server answers the browser on 8080, the Express notifications office across the street answers on 3001, and the shared parent POM keeps the company's Java rules in one place. This lesson adds a fourth program: a small **rates service** on port 8081 that knows what one Canadian dollar is worth in US dollars, euros and pounds. It is a second Spring Boot application, with its own build and its own contract, and it shares no Java code with Ledger. Ledger's server gets a client printed from that contract, ready to ask for a rate table. Nothing asks yet: Alice's page looks exactly as it did, and lesson 49 makes the first call, to show her balance in other currencies.

```diagram
{
  "type": "map",
  "view": "services",
  "highlight": "rates-contract",
  "builtThrough": "48",
  "figure": "48.1",
  "caption": "This lesson adds the rates service and its contract, which generates code into two programs: the service that answers and the Spring server that will ask.",
  "look": "Look at the two dashed lines leaving the crimson contract: one goes to apps/rates-service, one to apps/ledger-api, and no line joins those two programs except the \"asks\" arrow. That arrow is wired in this lesson and first used in lesson 49."
}
```

Figure 48.1 is the services map of lessons 40 and 41: one box per running program, one violet box per contract, a solid arrow for each call and a dashed line for each piece of code generated from a contract. Lesson 40 put the notifications office and its contract on it; this lesson does the same for a second office.

## Why a second service at all

Start with the screen that lesson 49 will build. Alice wants her account page to show her balance in Canadian dollars and the same balance in three other currencies. Someone has to know the exchange rates. The obvious place is Ledger itself: one more table in the ledger book, one more repository, one more line on the account page.

That works, and for a bank of Ledger's size it might be the right call. A separate service costs something real: another process to start, another contract to keep, and calls that can fail where a method call cannot (lesson 41's table of what can go wrong over HTTP). Teams pay that cost when the job has a different owner and a different rhythm. A rates team that publishes a new table every hour should not wait for the bank's next release, and the bank should not stop working because the rates feed is down. The reason to split is organisational first; this course builds the rates service small, with a fixed table, so that you can see the mechanics without the organisation.

Lesson 40 gave the word for such a program. A **microservice** is a small program that does one job, owns that job's data, is built and run on its own, and is reached by other programs only over HTTP, through its contract. The notifications office has been one since lesson 40. The rates service is the second, and the first written in Java, which is where lesson 47's shared parent pays off.

In the bank-branch picture, the rates service is a second back office, with its own building and its own window, 8081. The browser never walks up to it. Only Ledger's server will send a runner across, and the reason for that arrangement (one door for the browser, many offices behind it) is the subject of lesson 49. Here the question is narrower: how two Java services agree on what a rate table looks like without sharing a line of code.

:::keyidea Two services share a contract, never code
The rates service and Ledger's server are built separately and depend on nothing of each other's. The only thing they share is one YAML file, the rates contract. Each side prints its own Java from it, so they agree on every field by construction, and either side can be rebuilt, released or moved without the other's code changing.
:::

## The rates office, a second Spring Boot service

The new back office is a complete Spring Boot application in `apps/rates-service`. It has its own coordinates (`dev.rates:rates-service:1.0.0-SNAPSHOT`), its own port and its own data: a table in its settings file.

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

Read the table as: one Canadian dollar buys 0.73 US dollars, 0.67 euros or 0.57 pounds. These are round teaching numbers, not today's market. The `rates.*` block is bound to a record, `RatesProperties`, by lesson 06's settings binder, so the controller reads it as ordinary Java.

Its POM is where lesson 47 pays off. Lesson 47 parked "a second Java service that inherits the same platform parent"; here it is:

```xml apps/rates-service/pom.xml (excerpt)
  <!-- The same platform parent as ledger-api (lesson 47): Java level, generator version, enforcer rules,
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

Java 21, the generator's version, the enforcer rules and "never install" all arrive from `ledger-parent:1.1.0`, and none of them is written here. That is the whole point of lesson 47: the second service did not copy the first one's build section, so the two cannot drift apart.

The service is not a module of Ledger's reactor either (lesson 08's word for a build made of several modules). It is built on its own, so, as lesson 47 found, it carries its own `.mvn` folder, whose settings file tells Maven where the platform warehouse is. It has no wrapper script of its own; its commands borrow Ledger's, `../ledger-api/mvnw`. That works because the wrapper reads its own folder to decide which Maven to run, and the folder it was started in for everything else.

The rest of the POM lists four starters (web, validation, and two for tests) and one execution of the OpenAPI generator, which the next section is about. Nothing in it names a `dev.ledger` artifact, and that absence is the rule of the key concept above, enforced by Maven: since no Ledger jar is on the rates service's classpath, an `import dev.ledger.…` there cannot compile. Even the twenty-line correlation-id filter of lesson 43 exists twice, once in each service, because a shared library would tie the two builds together again.

```diagram
{
  "figure": "48.2",
  "type": "boxes",
  "width": 520,
  "caption": "Both Java services build on the same published parent and print code from the same contract, and neither depends on the other.",
  "look": "Look at the space between the two green boxes: there is no arrow. Everything the services have in common arrives from above (the parent's rules) or from below (the contract), never from each other.",
  "legend": [
    { "role": "build", "label": "parent POM and contract" },
    { "role": "backend", "label": "a Spring service" },
    { "line": "dashed", "label": "code generated from the contract" },
    { "box": "accent", "label": "new in this lesson" }
  ],
  "nodes": [
    { "id": "parent", "label": "ledger-parent 1.1.0", "sub": "from platform/repo · the company's rules", "role": "build", "mono": true, "x": 140, "y": 0, "w": 240, "h": 46 },
    { "id": "api", "label": "apps/ledger-api", "sub": "a reactor of three modules · :8080", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 210, "h": 48 },
    { "id": "rates", "label": "apps/rates-service", "sub": "one project, built on its own · :8081", "role": "backend", "mono": true, "accent": true, "x": 310, "y": 120, "w": 210, "h": 48 },
    { "id": "yaml", "label": "rates-api.yaml", "sub": "libs/rates-contract", "role": "build", "mono": true, "x": 160, "y": 240, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "api", "to": "parent", "label": "inherits" },
    { "from": "rates", "to": "parent", "label": "inherits" },
    { "from": "yaml", "to": "api", "label": "a client", "style": "dashed" },
    { "from": "yaml", "to": "rates", "label": "a server", "style": "dashed" }
  ],
  "notes": [ { "x": 222, "y": 150, "text": "no dependency" } ]
}
```

:::tryit Ask the rates office directly
With the task done, start the service on its own (`npx nx serve rates-service`), then ask it for a table the way Ledger's server will.

**Predict first.** What does `curl -si "localhost:8081/rates?base=CAD" -H "X-Request-Id: r-1"` print as status, as one header, and as the rate for USD: a number or a string? And what do `base=JPY` and `base=cad` answer?

**Where to look.** The first line, the `X-Request-Id` header and the body. Ours: `HTTP/1.1 200`, `X-Request-Id: r-1` (the service's own copy of lesson 43's filter echoes it), and `{"base":"CAD","asOf":"2026-12-01T00:00:00Z","rates":[{"currency":"EUR","rate":"0.6700"},{"currency":"GBP","rate":"0.5700"},{"currency":"USD","rate":"0.7300"}]}`. Rates are strings with four decimals, for lesson 14's reason: decimals never travel as JSON numbers. `base=JPY` answers 404, `{"detail":"No rate table for base currency JPY",…}`; `base=cad` answers 400, `{"detail":"getRates.base: must match \"^[A-Z]{3}$\"",…}`, both on the bank's standard rejection slip (lesson 07). The service's terminal shows one line per request with the id in brackets: `[r-1] dev.rates.RequestIdFilter : GET /rates?base=CAD -> 200`.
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

Everything in it is lesson 26's vocabulary: an operation with an id, a required query parameter with a pattern, a schema per JSON shape, and `$ref` to point at a shape. The whole file is given in Your task.

Ledger now has three contracts, and the rule for who owns which is short: **a contract belongs to the service that implements it**. The rates team writes `rates-api.yaml`; Ledger's team writes `ledger-api.yaml`; the notifications team wrote `notifications-api.yaml` in lesson 40. A service that only calls another service never edits that service's contract. It prints a client from it.

| Contract | Owned and implemented by | Printed on the owner's side | Printed on the caller's side | Who calls it |
|---|---|---|---|---|
| `ledger-api.yaml` | `ledger-api` (Spring, 8080) | server interfaces, in `ledger-contract` (lesson 27) | Angular client `@ledger/api-client` (lesson 29) | the browser |
| `notifications-api.yaml` | `notifications` (Express, 3001) | TypeScript types (lesson 40) | Java client in `ledger-contract` (lesson 41); Angular client (lesson 42) | `ledger-api`; lesson 42's panel through `/notify` |
| `rates-api.yaml` (new) | `rates-service` (Spring, 8081) | server interface `dev.rates.api.RatesApi`, in `rates-service` | Java client `dev.ledger.rates.api.RatesApi`, in `ledger-contract` | `ledger-api` only, from lesson 49 |

The last column of the new row has no browser in it on purpose. There is no Angular client for the rates contract, and the lesson's check makes sure no web source mentions port 8081 or `/rates`.

```diagram
{
  "figure": "48.3",
  "type": "boxes",
  "width": 520,
  "caption": "One contract file is printed twice, as an interface in the service that implements it and as a client class in the service that calls it, so both sides agree by construction.",
  "look": "Look at the two boxes named RatesApi: same name, same operation, opposite jobs. Neither service holds a line the other wrote; the only thing they share is the YAML file at the top.",
  "legend": [
    { "role": "build", "label": "the contract" },
    { "role": "backend", "label": "Java in a Spring service" },
    { "line": "dashed", "label": "generated from the contract" }
  ],
  "nodes": [
    { "id": "yaml", "label": "rates-api.yaml", "sub": "libs/rates-contract", "role": "build", "mono": true, "accent": true, "x": 175, "y": 0, "w": 170, "h": 48 },
    { "id": "srv", "label": "interface RatesApi", "sub": "dev.rates.api · generated server", "role": "backend", "mono": true, "x": 0, "y": 130, "w": 200, "h": 48 },
    { "id": "cli", "label": "class RatesApi", "sub": "dev.ledger.rates.api · generated client", "role": "backend", "mono": true, "x": 300, "y": 130, "w": 220, "h": 48 },
    { "id": "impl", "label": "RatesController", "sub": "rates-service: implements", "role": "backend", "mono": true, "x": 0, "y": 250, "w": 200, "h": 44 },
    { "id": "use", "label": "RatesClientConfig", "sub": "ledger-api: makes it a bean", "role": "backend", "mono": true, "x": 300, "y": 250, "w": 220, "h": 44 }
  ],
  "edges": [
    { "from": "yaml", "to": "srv", "label": "generator spring", "style": "dashed" },
    { "from": "yaml", "to": "cli", "label": "generator java", "style": "dashed" },
    { "from": "impl", "to": "srv", "label": "implements", "style": "muted" },
    { "from": "use", "to": "cli", "label": "builds", "style": "muted" },
    { "from": "cli", "to": "impl", "label": "GET /rates over HTTP", "style": "muted" }
  ]
}
```

In the picture: each back office prints its own slip form from its own master template. The office keeps a checklist printed from that template, so it cannot forget a field; that is lesson 28's "the clerk signs up to the checklist". The front of the bank keeps a pad of that office's slips, printed from the same template, so it cannot ask for a field that does not exist. One template per office, one pad per office.

### The office's side: a checklist

On the rates service's side, the generator's `spring` mode prints the interface, exactly as lesson 27 printed Ledger's own. The POM's execution is lesson 27's, pointed at the other file and other packages:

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

The elided part is lesson 27's list of generator switches, copied unchanged; own the three lines shown and look the rest up. Notice what is missing: a `<version>` for the plugin. The platform parent's `<pluginManagement>` supplies it, one of the lines lesson 47 moved into the parent so that a second service would not have to repeat it.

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

Everything here is lesson 28's shape: no mapping annotations (they are on the interface), a method signature dictated by the contract, and the printed models built with their chaining setters. The `pause()` method is a knob for experiments: a `rates.delay` setting makes the service answer slowly on purpose. It is zero unless you set it, and lesson 49 uses it to watch what a slow office does to its caller.

:::trap A pattern in the contract is not a 400 by itself
Our first version of the rates service answered `base=cad` with a 500. The printed interface carries the contract's pattern as a validation annotation, and a violation surfaced as a `ConstraintViolationException`, which Spring MVC does not turn into any status of its own, so it fell through as "we broke". A caller's mistake must not look like the service's failure, because callers treat the two differently: a 500 tells them the office is in trouble. One small class, `RatesErrors`, a `@RestControllerAdvice` like lesson 07's, turns that exception into the 400 problem document the contract promises. When you write a service from a contract, test one invalid request per constraint; `RatesControllerTest` does exactly that for the pattern.
:::

### Ledger's side: a pad of slips

On Ledger's side, the same file is printed as a client, by a third execution of the generator in `ledger-contract`. Lesson 41 added the second one, for the notifications client; this is its twin:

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

Own two things here. The generator is `java` with the `restclient` library, the client mode of lesson 41, so the output is a class whose methods make HTTP calls with Spring's `RestClient`. And every package and the output folder are the rates service's own. Each printed client comes with its own `ApiClient` class, the small object that holds the base address and the HTTP client underneath; giving the rates client the package `dev.ledger.rates.client` puts its `ApiClient` beside lesson 41's `dev.ledger.notifications.client.ApiClient` instead of on top of it. The rest of the execution is lesson 41's switches, unchanged.

The printed class needs hiring, exactly as lesson 41's did, in the manager's notebook (a `@Configuration` class with `@Bean` methods, lesson 04):

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/rates/RatesClientConfig.java
package dev.ledger.rates;

import dev.ledger.config.LedgerProperties;
import dev.ledger.rates.api.RatesApi;
import dev.ledger.rates.client.ApiClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/**
 * The second generated client, wired exactly like the first (lesson 41): the generated {@code ApiClient} of the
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

Read the two methods from the bottom up. The `RatesApi` bean is the pad of slips: a class with one method, `getRates(String base)`, that sends `GET /rates?base=…` and returns a `RateTable`. It needs an `ApiClient`, and the first method makes one from two ingredients. The address comes from a new setting, `ledger.rates.base-url`, defaulting to `http://localhost:8081`, in the same `LedgerProperties` record that holds the notifications office's address since lesson 41. The HTTP client is a bean named `downstreamRestClient`, and that name is new.

### One HTTP client for every office

Lesson 41 built one `RestClient` for everything Ledger says to the notifications office, from Spring Boot's own builder, and lesson 45's gateway reused it. It was called `notificationsRestClient`. This lesson renames it `downstreamRestClient`, in the two files that use it, because it now serves every office behind Ledger. Nothing about it changes except its name, and the name is the point: it says what the object is for.

Why share one client instead of building a second one for the rates office? Because of what the first one carries. It was built from Boot's builder, which hands it the application's own JSON mapper, the two timeouts lesson 41 set (`connect-timeout: 1s`, `read-timeout: 2s`), and lesson 43's interceptor, which copies the correlation id onto every outgoing request as `X-Request-Id`. A rates client built around the same object gets all three without a line of new code.

```diagram
{
  "figure": "48.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The one RestClient that lesson 41 built for the notifications office now also sits under the rates client, so every call Ledger makes downstream has the same mapper, timeouts and correlation id.",
  "look": "Look at what does not change between the panels: the RestClient box and everything it carries. Panel (b) adds one client on top of it and builds nothing new underneath.",
  "legend": [
    { "role": "backend", "label": "a bean in ledger-api" },
    { "box": "accent", "label": "what this lesson adds" }
  ],
  "panels": [
    { "title": "(a) after lesson 45: one office", "spec": { "type": "boxes",
      "nodes": [
        { "id": "rc", "label": "RestClient", "sub": "mapper · timeouts · X-Request-Id", "role": "backend", "mono": true, "x": 0, "y": 30, "w": 220, "h": 46 },
        { "id": "n", "label": "notifications ApiClient", "sub": "base: :3001", "role": "backend", "mono": true, "x": 300, "y": 0, "w": 220, "h": 40 },
        { "id": "g", "label": "NotifyGatewayController", "sub": "lesson 45", "role": "backend", "mono": true, "x": 300, "y": 60, "w": 220, "h": 40 }
      ],
      "edges": [ { "from": "n", "to": "rc", "label": "wraps" }, { "from": "g", "to": "rc", "label": "uses" } ] } },
    { "title": "(b) after this lesson: renamed downstreamRestClient, two offices", "spec": { "type": "boxes",
      "nodes": [
        { "id": "rc", "label": "RestClient", "sub": "mapper · timeouts · X-Request-Id", "role": "backend", "mono": true, "x": 0, "y": 60, "w": 220, "h": 46 },
        { "id": "n", "label": "notifications ApiClient", "sub": "base: :3001", "role": "backend", "mono": true, "x": 300, "y": 0, "w": 220, "h": 40 },
        { "id": "g", "label": "NotifyGatewayController", "sub": "lesson 45", "role": "backend", "mono": true, "x": 300, "y": 62, "w": 220, "h": 40 },
        { "id": "r", "label": "rates ApiClient", "sub": "base: ledger.rates.base-url", "role": "backend", "mono": true, "accent": true, "x": 300, "y": 124, "w": 220, "h": 40 }
      ],
      "edges": [ { "from": "n", "to": "rc", "label": "wraps" }, { "from": "g", "to": "rc", "label": "uses" }, { "from": "r", "to": "rc", "label": "wraps" } ] } }
  ]
}
```

:::trap A second RestClient is not a harmless copy
"Give the rates client its own `RestClient`" sounds tidy, and an assistant may well write `new ApiClient(builder.build())` in `RatesClientConfig`. We tried it. The new client has none of the interceptors the first one was given, so its requests would leave without the correlation id. And the course's test fails before you get that far: all three tests of `RatesClientTest` stopped with `IllegalStateException: Unable to use auto-configured MockRestServiceServer since MockServerRestClientCustomizer has been bound to more than one RestClient`. The check also counts the places that build a `RestClient` from the builder, and wants exactly one.
:::

### What the course's test proves

Until lesson 49 nothing in Ledger calls the rates client, so this lesson proves it with a test the course gives you, `RatesClientTest`. It uses lesson 41's slice, `@RestClientTest`: Spring starts only the HTTP-client machinery and a mock server that answers in place of the network. In the bank-branch picture, it is a rehearsal at a closed window with a stand-in office (lesson 05's picture for slice tests). Nothing listens on port 8081 while it runs.

Its three tests say what must hold, one sentence each:

- **The client asks the configured address and reads the contract's models.** With `ledger.rates.base-url` set to a made-up host, `rates.test`, the call `getRates("CAD")` must send `GET /rates?base=CAD` to that host, and the reply's rate `"0.7300"` must arrive as an exact decimal that still prints as `0.7300`.
- **A problem answer becomes an exception for the caller.** When the office answers 404, `getRates` throws a `RestClientResponseException` carrying the status, instead of returning an empty table.
- **Both printed clients share one HTTP client and keep their own addresses.** One mock server sees the rates call and the notifications call, each at its own base address.

The second sentence matters most in lesson 49: a caller that composes several offices' answers has to decide what to do with that exception. Here it is enough to know it exists. Run from `apps/ledger-api` with the lesson's tag, the test printed `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.989 s -- in dev.ledger.rates.RatesClientTest`.

## What the contract buys you when it changes

The key concept claimed that two services sharing only a contract can change independently. That claim can be tested. We changed `rates-api.yaml` twice on the finished code of this lesson, compiled both services after each change, and reverted.

:::worked A change in the rates contract, followed to the end
The rates team changes `rates-api.yaml`. (a) It adds an optional `source` field to `RateTable`. (b) It renames `Rate.rate` to `Rate.value`. After each change, both services are compiled, main code and test code. What breaks, where?

**Solution.**

| Change | `apps/rates-service` | `apps/ledger-api`, main code | `apps/ledger-api`, test code | the browser |
|---|---|---|---|---|
| (a) add optional `source` | compiles; its tests pass | compiles | compiles | not involved |
| (b) rename `rate` → `value` | `RatesController.java:[31,58] cannot find symbol … method rate(java.math.BigDecimal)` | compiles (exit 0) | `RatesClientTest.java:[65,39] cannot find symbol … method getRate()`; `Ledger App … FAILURE` | not involved |

Look at the breaking row, column by column. The office's own controller stops compiling, because it implements the contract and the setter it calls is gone. Ledger's main code still compiles, and that is not good news: it compiles only because nothing in Ledger reads a rate yet. The break is caught by the course's test, which reads `getRate()`. From lesson 49 on, one class in Ledger's main code reads the rate model, and the same rename stops that class and nothing else; lesson 49 repeats the experiment there. In both cases the compiler finds the break on the build machine, before anything runs, which is lesson 28's promise extended across services.
:::

Change (a) is the **non-breaking** kind: an optional field added, every existing reader still valid, a getter nobody calls. Change (b) is **breaking**: a field that readers rely on is gone. A team that owns a contract can make the first kind whenever it likes and must coordinate the second with every caller, which is why the contract's owner, and not each caller, decides.

Nx sees the same boundary from the outside. Asked which projects a change to each contract affects (lesson 35's `nx show projects --affected --files=…`), it printed, with Maven's own module projects left out:

| Changed file | Affected projects |
|---|---|
| `libs/rates-contract/openapi/rates-api.yaml` | `ledger-api`, `ledger-web-e2e`, `rates-contract`, `rates-service` |
| `libs/api-contract/openapi/ledger-api.yaml` | `api-client`, `api-contract`, `ledger-api`, `ledger-web`, `ledger-web-e2e`, `web-data-access`, `web-feature-accounts`, `web-feature-auth` |
| `libs/notifications-contract/openapi/notifications-api.yaml` | `ledger-api`, `ledger-web`, `ledger-web-e2e`, `notifications`, `notifications-client`, `notifications-contract`, `web-feature-accounts` |

The first row contains both sides of the rates contract and neither `ledger-web` nor `api-client`: a change to the rates office's form does not even re-test the Angular app. The third row does reach the web, because lesson 42's panel prints its own client from the notifications contract. (These arrows exist because each project lists the contracts it uses in `implicitDependencies`, lesson 35's hand-drawn arrows; the rates service lists `rates-contract` and `ledger-parent`, and Your task adds `rates-contract` to `ledger-api`'s list.)

:::yourturn Which files change?
For each request, name the file or files that must change, and say whether Ledger's code or the browser's code changes. (a) "The rates team moved the service to port 9090." (b) "The rates team wants to add JPY to its table." (c) "The rates team renames `asOf` to `publishedAt` in its contract."
---
(a) Only configuration: `ledger.rates.base-url` for each environment where it moved (lesson 06's binder; `LEDGER_RATES_BASE_URL` as an environment variable in production). No code anywhere, and the browser never knew the port. (b) Only the rates service's settings (`rates.table` in its `application.yaml`): the contract already allows any number of rates, so neither the contract nor Ledger changes, not even Ledger's build. (c) A breaking change, like (b) of the worked example. The rates team edits its contract and its controller (the `.asOf(...)` call in `RatesController`). On Ledger's side, the printed client regenerates by itself; today only `RatesClientTest` reads `getAsOf()` and stops compiling, and from lesson 49 on the code that reads the rate table would too. The browser is not involved. Because it breaks callers, the rates team has to agree it with Ledger's team before releasing it.
:::

## Wired, and not yet called

Take stock of what exists at the end of this lesson. A fourth program runs on 8081 and answers `GET /rates`. Ledger's server holds a `RatesApi` bean that knows the address and speaks the contract. Between them, nothing has travelled yet, except in the test's rehearsal.

That is a deliberate stopping point. Building the client opens no connection, so Ledger's server starts whether or not the rates office is running: started on a spare port with nothing on 8081, it printed `Started LedgerApplication in 2.234 seconds` and no line about rates. The browser shows nothing new, and the end-to-end suite of lesson 44 still starts three programs, not four.

Lesson 49 makes the first call. It gives Ledger's server a new job, answering one request from the browser by asking the rates office and the notifications office and combining their answers with its own, and it has to face what this lesson could ignore: what the caller does when an office is slow or closed.

:::tryit With your assistant: a client for another office
Ask an assistant: "Ledger's server needs to call a new `limits` service that has its own OpenAPI contract in `libs/limits-contract`. Generate a Java client for it and make it a bean."

**Predict first.** List the files you expect it to create or change before you read its answer.

**Where to look.** Check four things. A fourth execution in `ledger-contract/pom.xml`, generator `java` with library `restclient`, with its own output folder and its own three packages, including a new `invokerPackage`. A configuration class like `RatesClientConfig` that builds the generated `ApiClient` around `downstreamRestClient`, not around `builder.build()` or a hand-made `RestClient`. A new `ledger.limits.base-url` setting rather than an address written in Java. And no edit to `limits-api.yaml` itself: the limits team owns it. An answer with a hand-written `RestClient` call and URL strings has thrown away the contract.
:::

## Your task

:::recipe Build the rates service and give Ledger's server a client for it
Work in `practice/`. Start lesson adds two course-owned tests: `RatesControllerTest` in the new service and `RatesClientTest` in `ledger-app`. Until the steps below are done, neither compiles. Paths are from the workspace root unless a step says otherwise.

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

     <!-- The same platform parent as ledger-api (lesson 47): Java level, generator version, enforcer rules,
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

   `apps/rates-service/.mvn/settings.xml`: copy the workspace root's `.mvn/settings.xml` from lesson 47 and change two things: the comment at the top (say it is the rates service's), and the address, which is seen from `apps/rates-service`: `<url>file:../../platform/repo</url>`.

4. Create the service's code, in `apps/rates-service/src/main/java/dev/rates/`. `RatesController.java` is the listing in "The office's side: a checklist". The other five are given whole; each is something you have met. `RatesApplication` is lesson 01's starting class, plus lesson 06's line that finds settings records. `RatesProperties` is the record that holds the `rates.*` table. `RateSerializer` is lesson 14's `MoneySerializer` with four decimals instead of two. `RatesErrors` is the one handler of the trap above, and `RequestIdFilter` is lesson 43's `CorrelationIdFilter`, copied:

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
    * This service's own copy of the correlation-id filter (lesson 43). Services share contracts, not code: the same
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
   cd ../..
   ```

   Expect `Tests run: 4, Failures: 0` and `BUILD SUCCESS`.

6. Register the service with Nx, in `apps/rates-service/project.json`:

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

   In `eslint.config.mjs` (lesson 38's house rules), change the `type:service` rule to `onlyDependOnLibsWithTags: ['type:contract', 'type:platform']`, and after the `scope:notifications` rule add `{ sourceTag: 'scope:rates', onlyDependOnLibsWithTags: ['scope:rates', 'scope:shared'] },`.

**Part B: Ledger's client for the rates service**

7. Print the rates client. In `apps/ledger-api/ledger-contract/pom.xml`, after the closing `</execution>` of `generate-notifications-client`, add a third execution: copy that whole execution and change its `<id>` to `generate-rates-client`, its `<inputSpec>` to `${project.basedir}/../../../libs/rates-contract/openapi/rates-api.yaml`, its `<output>` to `${project.build.directory}/generated-sources/rates-client`, and its three packages to `dev.ledger.rates.api`, `dev.ledger.rates.model` and `dev.ledger.rates.client`. The listing in "Ledger's side: a pad of slips" shows the result; the rest of the execution stays as copied.

8. The setting for the address. In `apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java`, change the end of the record header from `@DefaultValue Notifications notifications) {` to `@DefaultValue Notifications notifications,` followed by a new line `@DefaultValue Rates rates) {`, and add this nested record after `Notifications`:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java (inside the record)
     /** {@code ledger.rates.*}: where the rates microservice lives. */
     public record Rates(@DefaultValue("http://localhost:8081") String baseUrl) {}
   ```

   In `apps/ledger-api/ledger-app/src/main/resources/application.yaml`, under `ledger:`, after the `notifications:` block:

   ```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (under ledger:)
     rates:
       # The Spring Boot rates service (apps/rates-service). Override: LEDGER_RATES_BASE_URL=…
       base-url: http://localhost:8081
   ```

9. One HTTP client for every office. In `apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java` and in `NotifyGatewayController.java` beside it, replace every `notificationsRestClient` with `downstreamRestClient` (the bean method, the parameters, the field and its uses). Then create `apps/ledger-api/ledger-app/src/main/java/dev/ledger/rates/RatesClientConfig.java` with the listing in "Ledger's side: a pad of slips". In `apps/ledger-api/project.json`, add `"rates-contract"` to `implicitDependencies`, after `"notifications-contract"`.

10. Run the client's test with the earlier lessons' client tests. From `apps/ledger-api`:

    ```bash
    cd apps/ledger-api
    ./mvnw -q -B test -Dgroups=lesson-48,lesson-41,lesson-45,lesson-43 -Dsurefire.failIfNoSpecifiedTests=false
    cd ../..
    ```

    It prints a few hundred lines of Spring log, some of them `WARN` lines the tests provoke on purpose; `RatesClientTest` and the tests of lessons 41, 45 and 43 passed if it exits 0 with no `[ERROR]` line.

11. (Optional) Add the rates service to `README.md`: a row in the table of programs (`apps/rates-service`, port 8081), `npx nx serve rates-service` in the development commands, and `libs/rates-contract` in the folder list. Not checked; the answer key has it.

12. Commit, then press **Check my work** (or `npm run check -- 48`). The checks inspect the three contracts and what is printed from each, run the rates service's tests, run `RatesClientTest` with lessons 41, 45 and 43, and lint the workspace.
:::

## Takeaways

1. A microservice does one job, owns its data, and is built and run on its own; Ledger's rates service is a second Spring Boot application that inherits the same published parent as Ledger and depends on no Ledger code.
2. A contract belongs to the service that implements it: the owner prints a server interface from it and every caller prints a client, so the two sides agree by construction and share nothing but the YAML file.
3. Ledger's generated clients all sit on one shared `RestClient`, so every downstream call has the same mapper, timeouts and correlation id; the rates client is wired and tested, and lesson 49 makes the first real call.

## Suggested reading

- [microservices.io — Microservice architecture](https://microservices.io/patterns/microservices.html): what a microservice is and the forces that make teams split one off; read the "Context" and "Forces" parts.
- [OpenAPI Generator — spring](https://openapi-generator.tech/docs/generators/spring) and [java](https://openapi-generator.tech/docs/generators/java): the two generators that print the server and the client from one file; the option tables are lookup.
- [Spring Framework — REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html): `RestClient`, the synchronous client under both printed clients; skim the parts on interceptors and error handling.
- [Spring Boot — Testing REST clients](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html#testing.spring-boot-applications.autoconfigured-rest-client): `@RestClientTest` and `MockRestServiceServer`, the slice `RatesClientTest` uses.
