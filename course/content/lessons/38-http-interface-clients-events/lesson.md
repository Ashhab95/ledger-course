---
id: "38"
slug: "38-http-interface-clients-events"
title: "Calling the microservice from Spring with a generated Java client, after the commit"
phase: 7
minutes: 95
concepts:
  - { name: "OpenAPI Generator — the java generator (library restclient)", url: "https://openapi-generator.tech/docs/generators/java/" }
  - { name: "Spring Boot — Calling REST services (RestClient.Builder, HTTP service clients)", url: "https://docs.spring.io/spring-boot/reference/io/rest-client.html" }
  - { name: "Spring Framework — REST clients (RestClient, HTTP Service Client)", url: "https://docs.spring.io/spring-framework/reference/integration/rest-clients.html" }
  - { name: "Spring Framework — Transaction-bound events", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html" }
  - { name: "Spring Boot — Testing (@RestClientTest, MockRestServiceServer)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
files:
  - "apps/ledger-api/ledger-contract/pom.xml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferCompletedEvent.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java"
  - "apps/ledger-api/project.json"
prereqs: ["37", "24", "13", "11", "03"]
figures: 6
---

:::questions
1. **Two POSTs, 49 and 63 milliseconds late.** Alice sends 40.00 from account 1 to account 2 and gets `201` with reference `LDG-A373-1`. The Express service from lesson 37 now holds two notifications, received 49 ms and 63 ms after the transfer's `occurredAt`. Who sent them, at what moment of the transfer, and did Alice's browser wait for them?
2. **The service is down; the transfer is not.** Stop the Express process and send another transfer: `201` in 0.008 s and one WARN line per account in Spring's log. Delete the `try/catch` that writes those WARN lines and the transfer *still* answers `201`. So what is the `catch` for?
3. **"40.00", not 40.0000.** The generated Java model holds `amount` as a `BigDecimal`. The course test hands it `new BigDecimal("40.0000")` and demands the wire say exactly `"amount": "40.00"`, a string. Which object writes that string, and why would `new ApiClient()` break it?

*Write a guess down. The first answer is one annotation attribute; the second, a failure that Spring already catches for you; the third, a class you wrote in lesson 11.*
:::

Lesson 37 gave Ledger a second process: an Express service on port 3001, with its own contract `notifications-api.yaml`, that stores notifications. Nobody calls it; the Spring backend that moves money (lessons 12 and 13) knows nothing about it. After this lesson a transfer that **commits** makes Spring send two notifications, one per account, through a Java client generated from that same contract; a transfer that rolls back notifies nobody; and a dead or broken notifications service never fails a transfer. Three problems stand in the way: Spring has no client, does not know *when* to call, and must survive the call failing.

## The contract can write the client too

In lesson 24 one `<execution>` of `openapi-generator-maven-plugin` in `ledger-contract/pom.xml` turned `ledger-api.yaml` into server interfaces (`TransfersApi`, generator `spring`). The notifications contract can be turned into the opposite thing, a **client**: Java code that *makes* the HTTP calls the contract describes. Same plugin, same phase, a second execution with its own `<id>`:

```xml
<execution>
  <id>generate-notifications-client</id>                 <!-- must differ from generate-ledger-api -->
  <phase>generate-sources</phase>
  <goals><goal>generate</goal></goals>
  <configuration>
    <inputSpec>${project.basedir}/../../../libs/notifications-contract/openapi/notifications-api.yaml</inputSpec>
    <generatorName>java</generatorName>                   <!-- a client, not server interfaces -->
    <library>restclient</library>                         <!-- built on Spring's RestClient -->
    <output>${project.build.directory}/generated-sources/notifications-client</output>
    <apiPackage>dev.ledger.notifications.api</apiPackage>
    <modelPackage>dev.ledger.notifications.model</modelPackage>
    <invokerPackage>dev.ledger.notifications.client</invokerPackage>
    …                                                     <!-- tests/docs off, DateTime=Instant as in execution 1 -->
    <configOptions>
      <useSpringBoot4>true</useSpringBoot4>               <!-- Spring Framework 7 APIs -->
      <useJackson3>true</useJackson3>                     <!-- tools.jackson.*, what Boot 4 ships -->
      <useJakartaEe>true</useJakartaEe>
      <openApiNullable>false</openApiNullable>
      <dateLibrary>java8</dateLibrary>
      <hideGenerationTimestamp>true</hideGenerationTimestamp>
    </configOptions>
  </configuration>
</execution>
```

`<library>` picks the HTTP stack inside the `java` generator. **`RestClient`** is Spring's "synchronous HTTP client that provides a fluent API to perform requests", the Java counterpart of lesson 17's `HttpClient`, except that the calling thread blocks until the answer arrives. `<invokerPackage>` holds the generator's plumbing, which imports Jackson 3 directly, so ledger-contract also declares `tools.jackson.core:jackson-databind` (lesson 08: declare what you import).

```diagram
{
  "figure": "38.1",
  "caption": "One plugin in ledger-contract now runs twice in generate-sources: once to write the server interfaces Ledger implements, once to write a client for the service Ledger calls.",
  "look": "Look at the two output folders: each execution writes to its own, so neither can overwrite the other's files, and the first execution's packages are untouched.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "infra", "label": "contract file" },
    { "role": "build", "label": "plugin execution" },
    { "role": "backend", "label": "generated Java" }
  ],
  "nodes": [
    { "id": "y1", "label": "ledger-api.yaml", "sub": "libs/api-contract (L23)", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 240, "h": 44 },
    { "id": "y2", "label": "notifications-api.yaml", "sub": "libs/notifications-contract (L37)", "role": "infra", "mono": true, "x": 280, "y": 0, "w": 240, "h": 44 },
    { "id": "e1", "label": "generate-ledger-api", "sub": "spring, interfaceOnly", "role": "build", "mono": true, "x": 0, "y": 140, "w": 240, "h": 44 },
    { "id": "e2", "label": "generate-notifications-client", "sub": "java, library restclient", "role": "build", "mono": true, "x": 280, "y": 140, "w": 240, "h": 44, "accent": true },
    { "id": "o1", "label": "dev.ledger.api", "sub": "generated-sources/openapi", "role": "backend", "mono": true, "x": 0, "y": 280, "w": 240, "h": 44 },
    { "id": "o2", "label": "dev.ledger.notifications", "sub": "generated-sources/notifications-client", "role": "backend", "mono": true, "x": 280, "y": 280, "w": 240, "h": 44 }
  ],
  "edges": [
    { "from": "y1", "to": "e1", "label": "inputSpec", "mono": true },
    { "from": "y2", "to": "e2", "label": "inputSpec", "mono": true },
    { "from": "e1", "to": "o1", "label": "writes" },
    { "from": "e2", "to": "o2", "label": "writes" }
  ]
}
```

`./mvnw -pl ledger-contract compile` writes 20 Java files under `src/main/java/dev/ledger/notifications/`, next to a throwaway project skeleton (`pom.xml`, `build.gradle`, …) because the `java` generator thinks it is writing a standalone library. The three that matter:

| Generated class | What it is | One line from it |
|---|---|---|
| `api.NotificationsApi` | one method per operation under the `Notifications` tag | `public Notification createNotification(@jakarta.annotation.Nonnull NewNotification newNotification) throws RestClientResponseException` |
| `model.NewNotification` | the request body, a mutable class with fluent setters | `new NewNotification().accountId(1L).type(NotificationType.TRANSFER_SENT)…` |
| `client.ApiClient` | how to talk: a base path plus a `RestClient` | `protected String basePath = "http://localhost:3001";` |

The default base path is the contract's `servers` URL, and every API method ends in `apiClient.invokeAPI(…)`. Finally, `apps/ledger-api/project.json` gains `notifications-contract` in `implicitDependencies`, so lesson 32's cache and `affected` follow the second contract.

:::yourturn Why its own output folder?
Suppose you delete the second execution's `<output>` line. (a) Where would it write? (b) What could go wrong, given that both executions also generate supporting files? (c) Why must the two `<id>`s differ?

---

(a) In the plugin's default output, `target/generated-sources/openapi`, the folder the first execution already uses. (b) The `java` generator's whole project skeleton (`pom.xml`, `build.gradle`, `README.md`, its generator metadata) would land in the first execution's folder, where any file both executions write at the same path is overwritten by whichever ran second, and you could no longer delete or regenerate one output without touching the other. Separate folders keep each execution's files its own. (This is reasoned from what each generator writes, not run.) (c) An execution is identified by its `<id>` within its plugin; Maven's model validation requires the ids to be unique, so a second `generate-ledger-api` would make the POM invalid instead of adding a run.
:::

## A generated client is a bean only if you say how to build it

The generated classes carry no Spring annotations (the generator's `generateClientAsBean` option is off by default and stays off), so the container will not create them. This is the `Clock` situation from lesson 03: a class you did not write becomes a bean through an `@Bean` method that says how to build it.

```java
@Configuration(proxyBeanMethods = false)
public class NotificationsClientConfig {

  @Bean
  ApiClient notificationsApiClient(RestClient.Builder builder, LedgerProperties properties) {
    return new ApiClient(builder.build()).setBasePath(properties.notifications().baseUrl());
  }

  @Bean
  NotificationsApi notificationsApi(ApiClient notificationsApiClient) {
    return new NotificationsApi(notificationsApiClient);
  }
}
```

`RestClient.Builder` comes from the new dependency `spring-boot-starter-restclient` in `ledger-app/pom.xml`. The base URL is configuration, bound through `LedgerProperties` (lesson 05) by one new nested record:

```java
public record Notifications(@DefaultValue("http://localhost:3001") String baseUrl) {}   // ledger.notifications.*
```

```yaml
spring:
  http:
    clients:
      connect-timeout: 1s     # every auto-configured HTTP client
      read-timeout: 2s
ledger:
  notifications:
    base-url: http://localhost:3001   # LEDGER_NOTIFICATIONS_BASE_URL overrides it per environment
```

`ApiClient` also has a no-argument constructor that builds its own `RestClient` and `JsonMapper`. We avoid it, for the reason in the third opening question.

```diagram
{
  "figure": "38.2",
  "caption": "The generated client is assembled from beans Ledger already has, so it inherits the application's JSON rules, its timeouts and, in tests, a fake server.",
  "look": "Look at the crimson arrow: the RestClient comes out of Boot's builder. Everything above the builder reaches the wire only because of that one call; new ApiClient() would cut all of it off.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Spring bean" },
    { "role": "infra", "label": "configuration" }
  ],
  "nodes": [
    { "id": "mapper", "label": "JsonMapper", "sub": "+ MoneySerializer (L11)", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 165, "h": 44 },
    { "id": "time", "label": "spring.http.clients", "sub": "connect 1s, read 2s", "role": "infra", "mono": true, "x": 177, "y": 0, "w": 165, "h": 44 },
    { "id": "props", "label": "LedgerProperties", "sub": "notifications.base-url", "role": "infra", "mono": true, "x": 355, "y": 0, "w": 165, "h": 44 },
    { "id": "builder", "label": "RestClient.Builder", "sub": "auto-configured, prototype", "role": "backend", "mono": true, "x": 0, "y": 140, "w": 200, "h": 44 },
    { "id": "client", "label": "ApiClient", "sub": "new ApiClient(builder.build())", "role": "backend", "mono": true, "x": 0, "y": 280, "w": 200, "h": 44 },
    { "id": "api", "label": "NotificationsApi", "role": "backend", "mono": true, "x": 0, "y": 410, "w": 160, "h": 40 },
    { "id": "notifier", "label": "TransferNotifier", "role": "backend", "mono": true, "x": 340, "y": 410, "w": 180, "h": 40 }
  ],
  "edges": [
    { "from": "mapper", "to": "builder", "label": "JSON" },
    { "from": "time", "to": "builder", "label": "timeouts", "style": "muted" },
    { "from": "builder", "to": "client", "label": "build()", "mono": true, "style": "accent" },
    { "from": "props", "to": "client", "label": "setBasePath", "mono": true, "style": "muted", "via": [ { "x": 437, "y": 302 } ] },
    { "from": "client", "to": "api", "label": "wrapped by" },
    { "from": "notifier", "to": "api", "label": "createNotification()", "mono": true }
  ],
  "notes": [ { "x": 215, "y": 150, "w": 300, "text": "Tests bind MockRestServiceServer to this builder." } ]
}
```

:::keyidea Build the client from Boot's builder
`NewNotification.amount` is a `BigDecimal`; the contract says money travels as a string. Only lesson 11's `MoneySerializer`, registered on the application's `JsonMapper`, writes `"40.00"`, and the auto-configured `RestClient.Builder` uses that mapper. A client built from the builder speaks Ledger's dialect; one with its own mapper speaks the generator's.
:::

:::docs https://docs.spring.io/spring-boot/reference/io/rest-client.html
"Spring Boot creates and pre-configures a prototype RestClient.Builder bean for you. It is strongly advised to inject it in your components and use it to create RestClient instances."
:::

:::trap new ApiClient() is not the same client with fewer lines
It compiles and sends a `BigDecimal` the way the generated default mapper writes it, a JSON number, which lesson 37's route rejects with `400` and `amount must be a money string like "40.00"`. It also ignores `spring.http.clients.*` and is invisible to `MockRestServiceServer`. Through `new ApiClient().getJsonMapper()`, Alice's notification came out as `"amount":40.0000`. The course check refuses the no-argument constructor.
:::

:::yourturn Why does "prototype" matter here?
The docs add: "RestClient.Builder instances are stateful: Any change on the builder is reflected in all clients subsequently created with it." (a) Suppose the builder were a singleton and another configuration class called `builder.baseUrl(…)` on it with an audit service's address. What could happen to the notifications client? (b) Which lesson 03 scope makes this safe, and what does each injection point receive?

---

(a) Every client built from that builder after the change would inherit the audit service's base URL and whatever else was customised; the notifications client might be built before or after depending on bean creation order, so the bug would appear and disappear with unrelated refactoring. (Our `ApiClient` sets its own base path, but converters, interceptors and default headers would still leak.) (b) Prototype scope, the scope of lesson 03's `ReferenceGenerator`: every injection point gets a fresh, pre-configured builder, so `NotificationsClientConfig` customises its own copy and nobody else's.
:::

## Telling anyone from inside the transaction is too early

Spring can now call the service. The obvious place is the end of `TransferService.transfer`, after the two ledger rows are saved. That method is `@Transactional` (lesson 11), and three things go wrong. First, the call happens **before the commit**: if the commit fails, Bob has been told about money that never arrived, and an HTTP request cannot be rolled back. Second, lesson 13's row locks stay held while Spring waits on the network, so every transfer touching account 1 or 2 waits too. Third, `ledger-core` would depend on the generated client. Figure 38.3 puts the first two on a clock.

```diagram
{
  "figure": "38.3",
  "caption": "Calling the service inside the transaction keeps both account rows locked for the whole network wait; calling it after the commit releases them before the first byte is sent.",
  "look": "Look at the crimson bar in row (a): the transaction stays open, with lesson 13's locks held, until the second POST returns. In row (b) the transaction is a sliver at the start.",
  "type": "timeline",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "database transaction" },
    { "role": "neutral", "label": "HTTP call to :3001" }
  ],
  "ticks": [0, 20, 40, 60],
  "rows": [
    { "label": "(a) transaction", "segments": [ { "from": 0, "to": 66, "label": "open, rows locked", "role": "backend", "accent": true } ] },
    { "label": "(a) HTTP calls", "segments": [ { "from": 3, "to": 49, "label": "POST 1", "role": "neutral" }, { "from": 49, "to": 63, "label": "POST 2", "role": "neutral" } ] },
    { "label": "(b) transaction", "segments": [ { "from": 0, "to": 3, "role": "backend" } ] },
    { "label": "(b) HTTP calls", "segments": [ { "from": 3, "to": 49, "label": "POST 1", "role": "neutral" }, { "from": 49, "to": 63, "label": "POST 2", "role": "neutral" } ] }
  ],
  "markers": [ { "t": 3, "label": "commit (b)" } ]
}
```

The POST times are the real run's `receivedAt` minus `occurredAt`; the transaction length is a round assumption, and row (a) is the same calls moved inside. What we want is for `TransferService` to *announce* a transfer, and for someone else to act once the money has really moved. An **application event** is any object handed to `ApplicationEventPublisher.publishEvent(…)`; the container delivers it to every bean method that listens for its type. The `ApplicationContext` itself is the publisher, injected like any dependency. The event is a plain record in `ledger-core`:

```java
public record TransferCompletedEvent(String reference, Long fromAccountId, Long toAccountId,
                                     BigDecimal amount, Instant occurredAt) {}
```

`TransferService` gains one constructor parameter, `ApplicationEventPublisher events`, and one line before its `return`:

```java
    transactions.save(Transaction.transferOut(from.getId(), normalised, from.getBalance(), now, reference));
    transactions.save(Transaction.transferIn(to.getId(), normalised, to.getBalance(), now, reference));

    events.publishEvent(new TransferCompletedEvent(reference, from.getId(), to.getId(), normalised, now));   // inside the tx

    return new TransferResult(reference, from.getId(), to.getId(), normalised, now, from.getBalance(), to.getBalance());
```

Published inside the transaction, before anything is committed. A plain `@EventListener` would run immediately, inside `publishEvent`, reproducing row (a). A **`@TransactionalEventListener`** is bound to the publishing transaction:

:::docs https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html
"If you need to bind it to the transaction, use @TransactionalEventListener. When you do so, the listener is bound to the commit phase of the transaction by default. … The valid phases are BEFORE_COMMIT, AFTER_COMMIT (default), AFTER_ROLLBACK, as well as AFTER_COMPLETION … If no transaction is running, the listener is not invoked at all, since we cannot honor the required semantics. You can, however, override that behavior by setting the fallbackExecution attribute of the annotation to true."
:::

```diagram
{
  "figure": "38.4",
  "caption": "A transaction-bound event waits inside the transaction and is delivered only if the transaction commits.",
  "look": "Look at the arrow in (b): it is the only call to the notifier in the three panels, and it exists only after COMMIT. In (c) the event is thrown away with the rolled-back rows.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "Spring" },
    { "role": "failure", "label": "rolled back" },
    { "box": "dashed", "label": "not called" }
  ],
  "panels": [
    { "title": "(a) after publishEvent(): the event is queued on the open transaction", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tx", "label": "transaction: open", "sub": "TransferCompletedEvent queued", "role": "backend", "x": 0, "y": 10, "w": 220, "h": 44, "accent": true },
        { "id": "n", "label": "TransferNotifier", "sub": "not called yet", "role": "backend", "mono": true, "dashed": true, "x": 340, "y": 10, "w": 180, "h": 44 }
      ] } },
    { "title": "(b) after COMMIT: the listener runs", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tx", "label": "transaction: committed", "sub": "rows written, locks released", "role": "backend", "x": 0, "y": 10, "w": 220, "h": 44 },
        { "id": "n", "label": "TransferNotifier", "sub": "onTransferCompleted", "role": "backend", "mono": true, "x": 340, "y": 10, "w": 180, "h": 44 }
      ],
      "edges": [ { "from": "tx", "to": "n", "label": "AFTER_COMMIT", "mono": true, "style": "accent" } ] } },
    { "title": "(c) if it rolls back instead: the event is discarded", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tx", "label": "transaction: rolled back", "sub": "event discarded", "role": "failure", "x": 0, "y": 10, "w": 220, "h": 44, "accent": true },
        { "id": "n", "label": "TransferNotifier", "sub": "never called", "role": "backend", "mono": true, "dashed": true, "x": 340, "y": 10, "w": 180, "h": 44 }
      ] } }
  ]
}
```

:::keyidea Publish inside, act after the commit
`TransferService` states a fact while it holds the transaction; `@TransactionalEventListener(phase = AFTER_COMMIT)` holds the fact back until the database has made it true, and drops it if the database says no. A teller pins a slip, "40.00 to account 2", to the till; the slips go to the post room only when the till closes cleanly, and into the bin if it is voided.
:::

The listener lives in `ledger-app`, next to the client config, so the dependency arrows keep their direction (Figure 38.5): the course check verifies that `TransferService` imports nothing from `dev.ledger.notifications` and that `ledger-core` does not depend on `ledger-contract`.

```diagram
{
  "figure": "38.5",
  "caption": "The event lets the domain announce a transfer without knowing that a notifications service exists; only ledger-app connects the two.",
  "look": "Look at what is missing: no arrow leaves TransferService towards anything HTTP. Adding an audit log tomorrow means a second listener, and no edit to ledger-core.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "role": "backend", "label": "Spring module code" }, { "line": "accent", "label": "the new dependency" } ],
  "nodes": [
    { "id": "svc", "label": "TransferService", "sub": "ledger-core", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "evt", "label": "TransferCompletedEvent", "sub": "ledger-core", "role": "backend", "mono": true, "x": 0, "y": 130, "w": 200, "h": 44 },
    { "id": "n", "label": "TransferNotifier", "sub": "ledger-app", "role": "backend", "mono": true, "x": 320, "y": 130, "w": 200, "h": 44 },
    { "id": "api", "label": "NotificationsApi", "sub": "ledger-contract, generated", "role": "backend", "mono": true, "x": 320, "y": 270, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "svc", "to": "evt", "label": "publishes" },
    { "from": "n", "to": "evt", "label": "listens to", "style": "accent" },
    { "from": "n", "to": "api", "label": "calls" }
  ],
  "notes": [ { "x": 0, "y": 230, "w": 280, "text": "ledger-core depends on neither box on the right." } ]
}
```

:::trap The 422 test is not proof of AFTER_COMMIT
`aRolledBackTransferNotifiesNobody` sends 500.00 from an account holding 10.00 and expects zero calls. In Ledger's code `from.withdraw(amount)` throws `InsufficientFundsException` *before* the `publishEvent` line, so no event exists and even a plain `@EventListener` would pass. The phase earns its keep when something fails *after* the publish, the commit itself included. The check therefore also reads the source: the listener must be a `@TransactionalEventListener` and no plain `@EventListener`.
:::

:::yourturn Move the publish above the withdrawal
Commit first. In `TransferService.transfer`, move the `events.publishEvent(…)` line to just before `from.withdraw(amount)` (the reference and `now` must be computed earlier too). Predict the number of notifications for the 500.00 transfer that fails with 422 (a) with `@TransactionalEventListener(phase = AFTER_COMMIT)`, (b) with a plain `@EventListener`. (c) Would the four lesson-38 tests tell (a) apart from the original code? Revert with `git checkout -- ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`.

---

(a) Zero. The event is now published, but the withdrawal throws, the transaction rolls back, and an `AFTER_COMMIT` listener for a rolled-back transaction is never invoked (Figure 38.4c). (b) Two: a plain `@EventListener` runs inside `publishEvent`, before the withdrawal has even been attempted, so Alice and the recipient would both be told about a transfer that is about to fail. (c) No. The committed transfers still produce two notifications and the 422 still produces none, so all four pass on both versions; only the source check tells the listener types apart. Part (b) follows from the docs: "by default, event listeners receive events synchronously. This means that the publishEvent() method blocks until all listeners have finished processing the event." When we ran both variants: with `AFTER_COMMIT` all seven lesson-38 tests passed; with a plain `@EventListener`, `aRolledBackTransferNotifiesNobody` failed with `No more calls expected.`
:::

## A broken neighbour must not break the bank

The listener itself, with each call in its own `try`:

```java
@Component
public class TransferNotifier {

  private static final Logger log = LoggerFactory.getLogger(TransferNotifier.class);
  private final NotificationsApi notifications;
  …                                                    // constructor injection

  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void onTransferCompleted(TransferCompletedEvent event) {
    String amount = Money.format(event.amount());
    send(new NewNotification()
        .accountId(event.fromAccountId())
        .type(NotificationType.TRANSFER_SENT)
        .amount(event.amount())
        .reference(event.reference())
        .message("You sent " + amount + " to account " + event.toAccountId())
        .occurredAt(event.occurredAt()));
    send(new NewNotification()                         // same shape: toAccountId, TRANSFER_RECEIVED,
        …);                                            // "You received 40.00 from account 1"
  }

  private void send(NewNotification notification) {
    try {
      notifications.createNotification(notification);
    } catch (RestClientException e) {                  // refused, timed out, or a 4xx/5xx answer
      log.warn("Transfer {} is committed, but account {} could not be notified: {}",
          notification.getReference(), notification.getAccountId(), e.getMessage());
    }
  }
}
```

`RestClientException` is the root of what `RestClient` throws: `RestClientResponseException` for a 4xx or 5xx answer, `ResourceAccessException` for I/O failures. With both processes running, the opening question's transfer looked like this on the wire:

```text
POST :8080/api/transfers {"fromAccountId":1,"toAccountId":2,"amount":"40.00"}
→ 201 {"reference":"LDG-A373-1",…,"occurredAt":"2026-12-13T02:51:08.505401Z","fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}
GET :3001/notifications?accountId=1
→ [{"id":1,"accountId":1,"type":"TRANSFER_SENT","amount":"40.00","reference":"LDG-A373-1",
    "message":"You sent 40.00 to account 2","occurredAt":"2026-12-13T02:51:08.505401Z","receivedAt":"2026-12-13T02:51:08.554Z"}]
```

```diagram
{
  "figure": "38.6",
  "caption": "The listener runs on the request thread after the commit, so both notifications are sent before Alice's 201 is written.",
  "look": "Look at where the crimson 201 sits: below both POSTs. After commit means after the money moved, not after the user got an answer.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring and Express" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "ui", "label": "Browser", "role": "frontend" },
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "svc", "label": "Service", "role": "backend" },
    { "id": "nt", "label": "Notifier", "role": "backend" },
    { "id": "ex", "label": "Express", "sub": ":3001", "role": "backend" }
  ],
  "messages": [
    { "from": "ui", "to": "ctl", "label": "POST /transfers", "mono": true, "step": 1 },
    { "from": "ctl", "to": "svc", "label": "transfer()", "mono": true, "step": 2 },
    { "from": "svc", "to": "svc", "label": "publishEvent", "mono": true },
    { "from": "svc", "to": "svc", "label": "COMMIT", "step": 3 },
    { "from": "svc", "to": "nt", "label": "AFTER_COMMIT", "mono": true, "step": 4 },
    { "from": "nt", "to": "ex", "label": "POST account 1", "mono": true },
    { "from": "ex", "to": "nt", "label": "201", "style": "dashed" },
    { "from": "nt", "to": "ex", "label": "POST account 2", "mono": true },
    { "from": "ex", "to": "nt", "label": "201", "style": "dashed" },
    { "from": "svc", "to": "ctl", "label": "TransferResult", "style": "dashed" },
    { "from": "ctl", "to": "ui", "label": "201 + JSON", "style": "accent", "step": 5 }
  ],
  "activations": [ { "actor": "svc", "from": 1, "to": 9 } ],
  "notes": [ { "over": ["nt", "ex"], "after": 8, "text": "received +49 ms and +63 ms" } ]
}
```

So the user waits for both calls. A refused connection fails at once; a service that accepts and hangs costs up to the read timeout per call. That is the price of a synchronous call after the commit; the alternative, a queue or an "outbox" table drained by another thread or process, Ledger does not build.

:::worked What the try/catch actually protects
The builder replaced `catch (RestClientException e)` with a type that never matches and ran `./mvnw test -Dgroups=lesson-38`. Which tests fail, and why?

**Solution.** Follow `a500FromTheNotificationsServiceDoesNotFailTheTransfer`, where the fake service answers 500 twice.

| Step | What happens | Thread state |
|---|---|---|
| 1 | transfer commits, balances 75.00 / 25.00 | rows written |
| 2 | listener: first `createNotification` gets 500 | `HttpServerErrorException` thrown |
| 3 | nothing catches it in `send`, so `onTransferCompleted` ends | second call never made |
| 4 | Spring's transaction machinery catches it, logs `ERROR … TransactionSynchronizationUtils : TransactionSynchronization.afterCompletion threw exception` | request continues |
| 5 | controller writes `201` | test's status assertion passes |
| 6 | `notificationsService.verify()` | fails |

When it ran, the failure read `Further request(s) expected leaving 1 unsatisfied expectation(s).` The 201 survived; the second account's notification did not. The `catch` buys isolation between the two calls and one readable WARN line instead of a stack trace.
:::

:::tryit Stop the service and send money
Run `npx nx serve notifications`, `npx nx serve ledger-api` and `npx nx serve ledger-web`, log in as Alice (or use Swagger UI with her token), and send 40.00 from account 1 to account 2. Then stop the notifications process and send 10.00.

**Predict first.** What does `GET http://localhost:3001/notifications?accountId=2` return before you stop the service, what status does the second transfer get, and how many WARN lines appear?

**Where to look.** The Express answer (one `TRANSFER_RECEIVED`, `"amount":"40.00"`), the Network tab (`201` twice), Spring's console. When we ran it: two lines like `WARN … d.ledger.notifications.TransferNotifier : Transfer LDG-74FB-1 is committed, but account 7 could not be notified: I/O error on POST request for "http://localhost:13001/notifications": null` (the JDK client's `ConnectException` has no message, hence `null`), and the transfer answered in 0.008 s.
:::

:::yourturn The price of a hanging neighbour
With `connect-timeout: 1s` and `read-timeout: 2s`, how long can the notifications step add to one transfer's response in the worst case (a) when the service accepts connections and never answers, (b) when its host silently drops packets? (c) What does the user see in each case?

---

(a) Each call connects at once and then waits the full read timeout: 2 × 2 s = 4 s. (b) Each call waits the full connect timeout: 2 × 1 s = 2 s. (c) A `201` with moved balances in both cases, only late: the failures are caught and logged. Without the timeouts, case (a) would hold a Tomcat thread, and the user's response, indefinitely; that is why `application.yaml` sets them. (Computed from the configured values; not measured.)
:::

## Testing a client without starting Express

Both course tests replace the network with **`MockRestServiceServer`**, a fake server plugged into the `RestClient.Builder` itself (`spring-boot-starter-restclient-test`, test scope); no request reaches a socket. `NotificationsClientTest` is a slice: `@RestClientTest` "configures a RestClient.Builder, and adds support for MockRestServiceServer" but scans no components, so the test `@Import`s `NotificationsClientConfig` and `MoneySerializer` and points `ledger.notifications.base-url` at a fake host, `notifications.test`. Its first test is the third opening question, executable:

```java
server.expect(requestTo("http://notifications.test/notifications"))
    .andExpect(method(HttpMethod.POST))
    .andExpect(content().json("""
        { "accountId": 1, "type": "TRANSFER_SENT", "amount": "40.00", "reference": "LDG-3F2A-1",
          "message": "You sent 40.00 to account 2", "occurredAt": "2026-12-12T14:00:00Z" }
        """, JsonCompareMode.STRICT))
    .andRespond(withStatus(HttpStatus.CREATED)…);
```

`TransferNotificationTest` is a full `@SpringBootTest` with `@AutoConfigureMockRestServiceServer`: it transfers through MockMvc and counts what reaches `http://localhost:3001/notifications` (two after a commit, none after a 422, two attempted after a 500, `201` when the connection is refused). With a builder-made client "the full URI must be used in the MockRestServiceServer expectations" (Boot docs), hence the host in both tests.

:::yourturn Why localhost:3001 in the second test?
`TransferNotificationTest` expects `http://localhost:3001/notifications`, yet it never sets `ledger.notifications.base-url`. (a) Where does that URL come from? (b) The other `@SpringBootTest` classes from lessons 12 and 13 now also fire the notifier on every transfer, with no fake server. Why do they still pass, and what happens if your Express service happens to be running during `./mvnw test`?

---

(a) From `application.yaml` (`ledger.notifications.base-url: http://localhost:3001`), which a `@SpringBootTest` loads, with the record's `@DefaultValue` as a fallback. (b) With nothing listening on 3001 each call is refused, caught and logged at WARN: failure isolation at work, so the transfer tests pass. If Express is running it receives real notifications for the test accounts; harmless, since its store is in memory, but you will see them in its list until you restart it.
:::

## The client you could have written by hand

Spring Framework has a no-codegen alternative: "You can define an HTTP Service as a Java interface with @HttpExchange methods, and use HttpServiceProxyFactory to create a client proxy from it." Boot 4 imports such interfaces with `@ImportHttpServices` and configures them under `spring.http.serviceclient.<group>.base-url`. For Ledger it would look like this (an illustration only: not compiled, not part of the build):

```java
public interface NotificationsClient {                       // hand-written, no generator
  @PostExchange("/notifications")
  Notification createNotification(@RequestBody NewNotification body);

  @GetExchange("/notifications")
  List<Notification> listNotifications(@RequestParam Long accountId);
}
```

| | Generated `NotificationsApi` (built) | Hand-written `@HttpExchange` (not built) |
|---|---|---|
| Who writes paths, parameters, models | the generator, from `notifications-api.yaml` | you, and you keep them in step with the YAML |
| Contract drift | regenerated on the next compile | found by a failing call or test |

Ledger made the contract its single source of truth in lesson 23, so it generates; the interface style wins when there is no contract. Lesson 39 gives the browser the same service through a second generated Angular client.

## Your task

:::recipe
1. **See it fail:** `./mvnw test -Dgroups=lesson-38` in `apps/ledger-api` stops at test compilation (`package dev.ledger.notifications.api does not exist`).
2. **Generate the client:** in `ledger-contract/pom.xml` add the second execution `generate-notifications-client` exactly as listed (own `<output>`, the three packages, `useSpringBoot4`, `useJackson3`), plus the `tools.jackson.core:jackson-databind` dependency. `./mvnw -pl ledger-contract compile` must produce `NotificationsApi.java` and `NewNotification.java`.
3. **Starters and config:** in `ledger-app/pom.xml` add `spring-boot-starter-restclient` and `spring-boot-starter-restclient-test` (test scope). In `application.yaml` add `spring.http.clients.connect-timeout: 1s`, `read-timeout: 2s` and `ledger.notifications.base-url: http://localhost:3001`; in `LedgerProperties` add `@DefaultValue Notifications notifications` and the `Notifications` record.
4. **Beans:** create `dev.ledger.notifications.NotificationsClientConfig` in `ledger-app` with the two `@Bean` methods, building `ApiClient` from the injected `RestClient.Builder`.
5. **Event:** create the `TransferCompletedEvent` record in `ledger-core`'s `dev.ledger.transfer`; inject `ApplicationEventPublisher` into `TransferService` and publish the event just before `return`.
6. **Listener:** create `dev.ledger.notifications.TransferNotifier` (`@Component`, `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)`), two `NewNotification`s, each sent in its own `try/catch (RestClientException)`.
7. **Nx:** add `"notifications-contract"` to `implicitDependencies` in `apps/ledger-api/project.json`.
8. Press **Check my work** (or `npm run check -- 38 --repo practice`).
:::

:::answers
1. `TransferNotifier`, through the generated `NotificationsApi`, after the commit: the event published inside `TransferService.transfer` was held by `@TransactionalEventListener` (`AFTER_COMMIT` by default). The listener runs on the request thread, so both POSTs finished before Alice's `201` was written; she waited for them.
2. Not the 201: Spring itself catches and logs an exception from an after-commit listener. The `catch` keeps the two notifications independent, so a failure for the first account does not skip the second, and turns a stack trace into one WARN line.
3. Lesson 11's `MoneySerializer`, reached only because `ApiClient` was built from Boot's `RestClient.Builder`; `new ApiClient()` builds its own mapper, which writes a JSON number that Express rejects with 400.

*Announce inside the transaction; act after it; and never let the neighbour's failure become yours.*
:::

## Takeaways

1. A second plugin execution (`java`, `library restclient`) turns `notifications-api.yaml` into `NotificationsApi`, models and an `ApiClient`; built from Boot's `RestClient.Builder`, the client inherits Ledger's JSON rules, timeouts and test hooks.
2. `publishEvent` inside the transaction plus `@TransactionalEventListener(AFTER_COMMIT)` means the outside world hears only about money that moved, and the domain module never learns who is listening.
3. An after-commit call is still synchronous: the user waits for it, so it needs timeouts, and each call needs its own `catch` so one failing notification does not stop the next and leaves one WARN line instead of a stack trace.

## Suggested reading

- [OpenAPI Generator — java](https://openapi-generator.tech/docs/generators/java/): the `library` values and the `useSpringBoot4`, `useJackson3` and `generateClientAsBean` options used above.
- [Spring Boot — Calling REST services](https://docs.spring.io/spring-boot/reference/io/rest-client.html): the prototype `RestClient.Builder`, `spring.http.clients.*`, and Boot's support for `@HttpExchange` interfaces (`@ImportHttpServices`, `spring.http.serviceclient`).
- [Spring Framework — REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html): `RestClient`, its error handling, and the HTTP Service Client section for the hand-written alternative.
- [Spring Framework — Transaction-bound events](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html): the four phases and `fallbackExecution`, quoted above.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): `@RestClientTest` and `MockRestServiceServer`, the slice behind `NotificationsClientTest`.
