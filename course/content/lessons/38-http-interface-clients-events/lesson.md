---
id: "38"
slug: "38-http-interface-clients-events"
title: "Calling the microservice from Spring with a generated Java client, after the commit"
phase: 7
minutes: 120
format: 3
concepts:
  - { name: "Spring Framework — REST clients (RestClient, HTTP Service Clients)", url: "https://docs.spring.io/spring-framework/reference/integration/rest-clients.html" }
  - { name: "Spring Boot — Calling REST services (RestClient.Builder, HTTP service clients)", url: "https://docs.spring.io/spring-boot/reference/io/rest-client.html" }
  - { name: "Spring Framework — Transaction-bound events", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html" }
  - { name: "Spring Framework — Standard and custom events", url: "https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html" }
  - { name: "OpenAPI Generator — the java generator (library restclient)", url: "https://openapi-generator.tech/docs/generators/java/" }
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
figures: 8
deferred:
  - { what: "the Angular app reading the notifications through a second generated client", where: "lesson 39" }
  - { what: "passing one request id along with the messenger, so one click can be traced through both offices' logs", where: "lesson 44" }
  - { what: "a front desk that sends several messengers at once, in parallel, and composes one reply", where: "lesson 46" }
  - { what: "passing Alice's token along with each call, and a guard at the office's door who checks it", where: "lesson 47" }
---

After lesson 37, Ledger is two programs. The bank on port 8080 moves money; the notifications office across the street, on port 3001, stores notifications when somebody posts one. Nobody does: you posted Alice's notification by hand with curl. This lesson gives the bank a messenger. After it, every transfer that commits makes Spring send two notifications, "You sent 40.00 to account 2" for Alice and "You received 40.00 from account 1" for Bob; a transfer that is refused sends none; and when the office is closed, the transfer still succeeds and the bank writes one warning line in its log.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "notifications",
  "builtThrough": "38",
  "figure": "38.1",
  "caption": "This lesson builds the arrow from the Service box to the notifications office: a call from one program to another, made after the transfer is done.",
  "look": "Look at the label on the muted arrow: 'afterwards'. The whole lesson is about that one word: when the call is made, and why the transfer above it must not depend on its answer."
}
```

Figure 38.1 is the click path again, with the office from lesson 37 in crimson. Two lessons parked work for this one. Lesson 12 parked "telling the notifications service about a transfer only once it has committed"; that is the second half of this lesson. Lesson 24 parked "a second execution of the same plugin, generating a client from another contract"; that is how the messenger gets his form. The lesson has three ideas, in this order: how one program calls another, how the call's code is printed from the office's contract, and when the call may happen.

## One program calling another

Inside the bank, when the officer needs the archivist, he makes a method call: the archivist is in the same building, the call cannot get lost, and it takes well under a microsecond. The notifications office is in another building. To reach it, the bank must do what curl did in lesson 37: open a connection to port 3001, send an HTTP request with a JSON body, and wait for the reply.

So, for this one job, **the bank becomes a client**. Until now Spring has only ever answered HTTP; here it sends it, exactly as the Angular app does when it calls the bank (lesson 17), and as curl does. Picture the branch's **messenger**: a member of staff who carries a filled-in form across the street, pushes it through the office's window, and comes back with the office's reply slip.

What happens on one trip, step by step:

| Step | Where | What happens to Alice's notification |
|---|---|---|
| 1 | the bank, in Java | a `NewNotification` object is filled in: account 1, `TRANSFER_SENT`, 40.00, reference, message, time |
| 2 | the bank's client code | the object is written as JSON, the way the bank's replies are (lesson 04) |
| 3 | the network | `POST http://localhost:3001/notifications` with that JSON body |
| 4 | the office, in TypeScript | lesson 37's router checks every field and stores it |
| 5 | the network | `201 Created` with the stored notification as JSON |
| 6 | the bank's client code | the JSON is read back into a Java `Notification` object |

Steps 2 to 6 are what an **HTTP client library** does for you: turn an object into a request, send it, and turn the reply back into an object. Spring's is called **`RestClient`**.

The Spring documentation: "RestClient is a synchronous HTTP client that provides a fluent API to perform requests." Synchronous means the calling thread waits for the reply before its next line runs. It is the Java counterpart of the Angular client of lesson 17, except that Angular's call returns at once and delivers the answer later, while this call simply does not return until the office has answered.

```diagram
{
  "figure": "38.2",
  "type": "sequence",
  "width": 520,
  "caption": "One notification is a round trip between two processes: an object becomes JSON, crosses the network, is checked and stored, and comes back as an object.",
  "look": "Look at the dashed line between the client and Express: it is the only place on the figure where two programs meet, and every failure mode in the next table happens on it.",
  "legend": [
    { "role": "backend", "label": "Spring (port 8080) and Express (port 3001)" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "n", "label": "Notifier", "role": "backend" },
    { "id": "c", "label": "RestClient", "role": "backend" },
    { "id": "x", "label": "Express", "sub": ":3001", "role": "backend" },
    { "id": "s", "label": "store", "role": "backend" }
  ],
  "messages": [
    { "from": "n", "to": "c", "label": "NewNotification", "mono": true, "step": 1 },
    { "from": "c", "to": "x", "label": "POST + JSON", "step": 2, "style": "accent" },
    { "from": "x", "to": "s", "label": "check, add", "step": 3 },
    { "from": "x", "to": "c", "label": "201 + JSON", "style": "dashed", "step": 4 },
    { "from": "c", "to": "n", "label": "Notification", "mono": true, "style": "dashed", "step": 5 }
  ]
}
```

### What can go wrong on the way

A method call either returns or throws an exception from code you can read. A trip across the street has more ways to end, and you must be able to name them, because each one looks different in a log and each one must be handled.

| What happened | In the branch | What `RestClient` does |
|---|---|---|
| the office answered 201 | reply slip "filed" | returns the `Notification` |
| the office answered 400 | "your form is filled in wrong" | throws a `RestClientResponseException` (a 4xx) |
| the office answered 500 | "we broke" | throws a `RestClientResponseException` (a 5xx) |
| nobody holds port 3001 | the office is closed | throws a `ResourceAccessException`, at once |
| the office accepted the connection but never answers | the clerk took the slip and wandered off | waits, until a timeout throws a `ResourceAccessException` |

All three exceptions share one parent, **`RestClientException`**, so code that must survive any failed trip catches that one type. The Spring documentation says the 4xx and 5xx part in one sentence: "By default, `RestClient` throws a subclass of `RestClientException` when retrieving a response with a 4xx or 5xx status code." The exact subclasses are lookup; the habit to own is reading which row of this table a log line belongs to.

The last row deserves a second look. Without a time limit, a hung office keeps the bank's thread waiting forever, and since that thread is the one answering Alice's request (Figure 38.8 below), Alice's browser waits forever too. So every client the bank builds gets two limits, set once in `application.yaml` with properties Spring Boot documents for "all auto-configured clients":

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (excerpt)
spring:
  http:
    clients:
      connect-timeout: 1s     # give up if the office does not even pick up within 1 s
      read-timeout: 2s        # give up if it picked up but has not answered within 2 s
```

:::keyidea A call to another service can always fail
A method call inside one program cannot be lost; a call to another process can be refused, answered with an error, or never answered. Code that calls a service decides in advance what each of those means, sets time limits, and catches `RestClientException`, the parent of every failed trip.
:::

## The messenger's printed form

Now the code that makes the trip. You could write it by hand with `RestClient`: build the URL string, a map with each field's name spelled out, and read the reply's fields back. Every one of those strings repeats something the contract already says, and lesson 23 showed what happens to repeated strings: someone renames a field on one side, and nothing complains until a real request fails.

The contract-first answer is the one the bank already uses for its own window: print the code from the form. Lesson 24 booked the OpenAPI generator's Maven plugin into the generate-sources phase of the contract module, with one execution that prints the bank's server interfaces from the bank's contract.

Lesson 24 also parked a second booking of the same plugin; here it is. A second execution, with its own id, reads the office's contract from lesson 37 and prints a **client**: Java code that makes the calls the contract describes.

```xml apps/ledger-api/ledger-contract/pom.xml (the new execution, inside the plugin's <executions>)
          <execution>
            <id>generate-notifications-client</id>
            <phase>generate-sources</phase>
            <goals>
              <goal>generate</goal>
            </goals>
            <configuration>
              <inputSpec>${project.basedir}/../../../libs/notifications-contract/openapi/notifications-api.yaml</inputSpec>
              <generatorName>java</generatorName>
              <library>restclient</library>
              <!-- Its own output folder, so the two executions never overwrite each other's files. -->
              <output>${project.build.directory}/generated-sources/notifications-client</output>
              <apiPackage>dev.ledger.notifications.api</apiPackage>
              <modelPackage>dev.ledger.notifications.model</modelPackage>
              <invokerPackage>dev.ledger.notifications.client</invokerPackage>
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
                <!-- Spring Framework 7 APIs and Jackson 3 (tools.jackson.*) — what Boot 4 ships. -->
                <useSpringBoot4>true</useSpringBoot4>
                <useJackson3>true</useJackson3>
                <useJakartaEe>true</useJakartaEe>
                <openApiNullable>false</openApiNullable>
                <dateLibrary>java8</dateLibrary>
                <hideGenerationTimestamp>true</hideGenerationTimestamp>
              </configOptions>
            </configuration>
          </execution>
```

Four lines carry the idea, and the rest is lookup. The `inputSpec` line names the office's contract.

The generator name and the library together ask for a Java client built on Spring's `RestClient`, where lesson 24's execution asked for server interfaces.

The output line gives this booking its own folder, so the two never write over each other, and the three package lines say where the printed classes go. The options below them (tests off, dates as in lesson 24, Boot 4 and Jackson 3 names) are what an assistant would fill in from the generator's documentation, and you would check them against the first execution.

```diagram
{
  "figure": "38.3",
  "type": "boxes",
  "width": 520,
  "caption": "One plugin in ledger-contract now runs twice in generate-sources: once to print the server interfaces the bank implements, once to print a client for the office the bank calls.",
  "look": "Look at the two output folders: each booking writes to its own, so neither can overwrite the other's files, and the first booking is untouched.",
  "legend": [
    { "role": "infra", "label": "contract file" },
    { "role": "build", "label": "plugin execution" },
    { "role": "backend", "label": "printed Java" }
  ],
  "nodes": [
    { "id": "y1", "label": "ledger-api.yaml", "sub": "the bank's form (L23)", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 240, "h": 44 },
    { "id": "y2", "label": "notifications-api.yaml", "sub": "the office's form (L37)", "role": "infra", "mono": true, "x": 280, "y": 0, "w": 240, "h": 44 },
    { "id": "e1", "label": "generate-ledger-api", "sub": "spring: server interfaces", "role": "build", "mono": true, "x": 0, "y": 140, "w": 240, "h": 44 },
    { "id": "e2", "label": "generate-notifications-client", "sub": "java + restclient: a client", "role": "build", "mono": true, "x": 280, "y": 140, "w": 240, "h": 44, "accent": true },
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

Compiling the contract module (`./mvnw -pl ledger-contract compile`) prints 20 Java files into the new output folder, next to a throw-away project skeleton of its own, because this generator assumes it is writing a stand-alone library; Maven compiles only the Java sources and ignores the rest. Three of the printed classes matter:

| Printed class | What it is | In the messenger picture |
|---|---|---|
| `model.NewNotification` | the request body: one field per property of the contract's schema | the form, as a Java object |
| `api.NotificationsApi` | one method per operation: `createNotification(NewNotification)`, `listNotifications(Long accountId)` | the messenger's list of errands |
| `client.ApiClient` | how to talk: a base address plus a `RestClient` | the messenger's legs and the office's street address |

The method you will call, exactly as printed: `public Notification createNotification(@jakarta.annotation.Nonnull NewNotification newNotification) throws RestClientResponseException`.

The models are filled in with chained setters, one per field, and `amount` is a `BigDecimal`, lesson 11's exact type for money.

The printed classes need one library the module did not have: the client imports Jackson 3's JSON mapper directly, so `ledger-contract` declares `tools.jackson.core:jackson-databind`, following lesson 08's rule: declare what your own code imports instead of relying on a jar that happens to arrive transitively (its version comes from the parent's list).

:::yourturn Why its own output folder?
Suppose you delete the second execution's `<output>` line. (a) Where would it write? (b) What could go wrong? (c) Why must the two `<id>`s differ?
---
(a) Into the plugin's default folder, `target/generated-sources/openapi`, the one the first execution already writes to.

(b) The Java generator's whole skeleton (its own POM, a README, its metadata files) would land in the first execution's folder, and any file both executions write at the same path would be overwritten by whichever ran second. You could also no longer delete or reprint one output without touching the other. (Reasoned from what each generator writes; not run.)

(c) Maven identifies an execution by its id within its plugin and requires the ids to be unique. A second `generate-ledger-api` would make the POM invalid instead of adding a run.
:::

### The other way: declare the client yourself

Spring also offers a client you write by hand as a Java interface, with no generator. The Framework documentation: "You can define an HTTP Service as a Java interface with `@HttpExchange` methods, and use `HttpServiceProxyFactory` to create a client proxy from it for remote access over HTTP via `RestClient`". You write the method signatures with annotations that name the path, and Spring creates an object that implements the interface by making the HTTP calls: the same trick as lesson 09's repository interface, where you described the archivist's job and the manager supplied an archivist. For the office it would look like this (an illustration only: not compiled, not part of Ledger):

```java
public interface NotificationsClient {                       // hand-written, no generator
  @PostExchange("/notifications")
  Notification createNotification(@RequestBody NewNotification body);

  @GetExchange("/notifications")
  List<Notification> listNotifications(@RequestParam Long accountId);
}
```

| | Printed `NotificationsApi` (Ledger's choice) | Declared `@HttpExchange` interface |
|---|---|---|
| Who writes paths, parameters and models | the generator, from `notifications-api.yaml` | you, keeping them in step with the YAML by hand |
| A field renamed in the contract | reprinted on the next compile, and the compiler flags every use | found by a failing call or test |
| When it wins | there is a contract to print from | there is no contract, or you call someone else's service that publishes none |

Ledger made the contract its single source of truth in lesson 23, so it prints. If a colleague's code shows `@PostExchange`, you now know what it is: a messenger's errand list written by hand. Spring Boot can register such interfaces for you (`@ImportHttpServices`); that is lookup.

## Hiring the messenger

The printed classes are plain Java: they carry no job description, so the manager will not hire them on his own. Lesson 03 had the same situation with the clock, a class Ledger did not write, and solved it with the manager's notebook: a `@Configuration` class whose `@Bean` methods say how to build the object.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java
package dev.ledger.notifications;

import dev.ledger.config.LedgerProperties;
import dev.ledger.notifications.api.NotificationsApi;
import dev.ledger.notifications.client.ApiClient;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.client.RestClient;

/**
 * Turns the GENERATED notifications client into beans. The generated classes carry no Spring annotations
 * (they are plain Java, usable anywhere), so — as with {@code Clock} in lesson 3 — we describe how to build them.
 *
 * <p>{@code ApiClient} = "how to talk": base URL + a Spring {@link RestClient}. {@code NotificationsApi} = "what to
 * say": one method per operation of notifications-api.yaml.
 */
@Configuration(proxyBeanMethods = false)
public class NotificationsClientConfig {

  /**
   * Built from Boot's auto-configured {@code RestClient.Builder}, not from {@code new ApiClient()}: the builder
   * carries the application's own JSON mapper (so money is written as "40.00" by our MoneySerializer), the
   * timeouts from {@code spring.http.clients.*}, and whatever tests plug in (MockRestServiceServer).
   */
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

Two `@Bean` methods, one per printed object: first the legs and the street address (`ApiClient`), then the errand list that uses them (`NotificationsApi`). The `proxyBeanMethods = false` in the annotation is lookup. Two arguments of the first method carry the lesson.

The office's address is configuration. It comes from `LedgerProperties`, lesson 05's settings binder, which gains one small record with one field, the base URL, defaulting to the office on port 3001.

`application.yaml` sets the same value under `ledger.notifications.base-url`, and any environment can override it (lesson 05's binder pages). The same branch in a test or on another machine sends its messenger to another street.

The `RestClient` comes from `RestClient.Builder`, a bean that Spring Boot creates when the new starter `spring-boot-starter-restclient` is on the server's dependency list.

The Boot documentation: "Spring Boot creates and pre-configures a prototype RestClient.Builder bean for you. It is strongly advised to inject it in your components and use it to create RestClient instances." Prototype is lesson 03's temp: every injection gets a fresh builder, so what this configuration does to its copy cannot leak into anybody else's.

Why insist on the builder? Because of money. The printed model holds the amount as a `BigDecimal`, and lesson 37's office accepts only a string with two decimals. The class that writes a `BigDecimal` that way is lesson 11's `MoneySerializer`, registered on the application's own JSON mapper. The pre-configured builder uses that mapper, and the two timeouts from the previous section, and the test fake described at the end of this lesson. A client built from it speaks the bank's dialect.

```diagram
{
  "figure": "38.4",
  "type": "boxes",
  "width": 520,
  "caption": "The printed client is assembled from beans the bank already has, so it inherits the bank's JSON rules, its timeouts and its address book.",
  "look": "Look at the crimson arrow: the RestClient comes out of Boot's builder. The money format and the timeouts reach the wire only because of that one call.",
  "legend": [
    { "role": "backend", "label": "Spring bean" },
    { "role": "infra", "label": "configuration" }
  ],
  "nodes": [
    { "id": "mapper", "label": "JSON mapper", "sub": "+ MoneySerializer (L11)", "role": "backend", "x": 0, "y": 0, "w": 165, "h": 44 },
    { "id": "time", "label": "spring.http.clients", "sub": "connect 1s, read 2s", "role": "infra", "mono": true, "x": 177, "y": 0, "w": 165, "h": 44 },
    { "id": "props", "label": "LedgerProperties", "sub": "notifications.base-url", "role": "infra", "mono": true, "x": 355, "y": 0, "w": 165, "h": 44 },
    { "id": "builder", "label": "RestClient.Builder", "sub": "made by Boot, prototype", "role": "backend", "mono": true, "x": 0, "y": 130, "w": 200, "h": 44 },
    { "id": "client", "label": "ApiClient", "sub": "legs + street address", "role": "backend", "mono": true, "x": 0, "y": 260, "w": 200, "h": 44 },
    { "id": "api", "label": "NotificationsApi", "sub": "the errand list", "role": "backend", "mono": true, "x": 320, "y": 260, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "mapper", "to": "builder", "label": "JSON" },
    { "from": "time", "to": "builder", "label": "timeouts", "style": "muted" },
    { "from": "builder", "to": "client", "label": "build()", "mono": true, "style": "accent" },
    { "from": "props", "to": "client", "label": "setBasePath", "mono": true, "style": "muted", "via": [ { "x": 437, "y": 200 }, { "x": 260, "y": 200 } ] },
    { "from": "client", "to": "api", "label": "wrapped by" }
  ]
}
```

:::trap new ApiClient() is not the same client with fewer lines
The printed `ApiClient` also has a constructor with no arguments, and an assistant asked to "create the notifications client bean" will often use it. It compiles. It builds its own `RestClient` with the generator's own JSON mapper, which knows nothing of the money serializer: through that mapper, Alice's amount came out as the number 40.0000, which lesson 37's office refuses with 400 ("amount must be a money string"). It also ignores the timeouts, so a hung office hangs Alice's transfer, and the test fake cannot see it. The course check refuses the no-argument constructor.
:::

## When to send: not while the pencil is still out

The messenger is hired. The obvious moment to send him is at the end of `TransferService.transfer`, right after the two journal lines are saved, where Alice's transfer is known to have worked. That method is `@Transactional` (lesson 11): everything inside it is pencil until the method returns and the door assistant inks it. Put the call there and four things go wrong.

1. **Bob may hear about money that never arrived.** The call happens before the ink. If the commit then fails, everything is rubbed out, but the office already holds "You received 40.00". An HTTP request cannot be rubbed out.
2. **A closed office would cancel the transfer.** If the call throws, the exception passes out through the door assistant, and lesson 11's rule applies: an unchecked exception rubs out the whole job. Alice's money does not move because a message could not be delivered. That is exactly the coupling lesson 37 split the office off to avoid.
3. **The account lines stay locked while the messenger walks.** Lesson 13's `SELECT … FOR UPDATE` holds both accounts' lines until the commit. Every other transfer touching account 1 or 2 waits for the round trip, or for the full timeout when the office hangs.
4. **The officer would know about HTTP.** `ledger-core`, where the rules live, would depend on the printed client, and the module that should know nothing about the outside world would import a web client.

```diagram
{
  "figure": "38.5",
  "type": "timeline",
  "width": 520,
  "caption": "Calling the office inside the transaction keeps both account lines locked for the whole round trip; calling it after the commit releases them before the first byte is sent.",
  "look": "Look at the crimson bar in row (a): the transaction stays open, with lesson 13's locks held, until the second POST returns. In row (b) the transaction is a sliver at the start.",
  "legend": [
    { "role": "backend", "label": "database transaction" },
    { "role": "neutral", "label": "HTTP call to :3001" }
  ],
  "axis": "milliseconds",
  "ticks": [0, 20, 40, 60],
  "rows": [
    { "label": "(a) transaction", "segments": [ { "from": 0, "to": 66, "label": "open, lines locked", "role": "backend", "accent": true } ] },
    { "label": "(a) HTTP calls", "segments": [ { "from": 3, "to": 49, "label": "POST 1", "role": "neutral" }, { "from": 49, "to": 63, "label": "POST 2", "role": "neutral" } ] },
    { "label": "(b) transaction", "segments": [ { "from": 0, "to": 3, "role": "backend" } ] },
    { "label": "(b) HTTP calls", "segments": [ { "from": 3, "to": 49, "label": "POST 1", "role": "neutral" }, { "from": 49, "to": 63, "label": "POST 2", "role": "neutral" } ] }
  ],
  "markers": [ { "t": 3, "label": "commit (b)" } ]
}
```

The POST times in Figure 38.5 come from a real run: each notification's `receivedAt` minus the transfer's `occurredAt`, 49 ms and 63 ms. The 3 ms transaction is a round assumption, and row (a) is the same two calls moved inside it.

What the officer should do instead is what a careful bank clerk does: finish the job, and only once the ink is dry, tell the messenger. But the officer cannot know when the ink is dry. The door assistant inks the job after the officer's method has returned; inside the method, nothing has been committed yet.

### Announcing instead of calling

Picture the officer pinning a slip to the till as he works: "Transfer LDG-A373-1 done, 40.00 from account 1 to account 2". He does not carry it anywhere. When the job is inked, the pinned slips go to the post room, where the messenger picks them up. If the job is rubbed out, the slips go in the bin with the pencil.

Spring calls such a slip an **application event**: any object handed to the container's publisher with `publishEvent(…)`. The container delivers it to every bean method that has declared it listens for that type.

The publisher is the container itself (lesson 03's manager), injected like any other colleague under the type name `ApplicationEventPublisher`. The officer says "this happened"; he does not know, or care, who listens.

The event is a plain record in `ledger-core`, next to the transfer code:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferCompletedEvent.java
package dev.ledger.transfer;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * "A transfer happened" — a plain fact, published by {@link TransferService} from inside its transaction.
 * The service does not know who listens (today: the notifier in ledger-app; tomorrow: an audit log, a fraud check).
 * An event is just an object: no base class, no annotation.
 */
public record TransferCompletedEvent(String reference, Long fromAccountId, Long toAccountId, BigDecimal amount, Instant occurredAt) {}
```

`TransferService` gains one constructor parameter of that publisher type (and the field that goes with it), and one line just before the end of `transfer`:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java (the end of transfer)
    transactions.save(Transaction.transferOut(from.getId(), normalised, from.getBalance(), now, reference));
    transactions.save(Transaction.transferIn(to.getId(), normalised, to.getBalance(), now, reference));

    // Published INSIDE the transaction, while nothing is committed yet. Listeners decide when they run:
    // a @TransactionalEventListener(AFTER_COMMIT) is held back until this method's transaction has committed
    // (and is dropped if it rolls back) — so nobody is told about money that never moved.
    events.publishEvent(new TransferCompletedEvent(reference, from.getId(), to.getId(), normalised, now));

    return new TransferResult(reference, from.getId(), to.getId(), normalised, now, from.getBalance(), to.getBalance());
```

The slip is pinned while the pencil is still out. Who acts on it, and when, is the listener's choice, and there are two kinds of listener.

A plain listener, marked `@EventListener`, runs immediately, inside the publish call. The Spring documentation: "by default, event listeners receive events synchronously. This means that the publishEvent() method blocks until all listeners have finished processing the event." That would put the messenger back inside the transaction, row (a) of Figure 38.5.

A **transactional event listener**, marked `@TransactionalEventListener`, is tied to the publishing transaction instead. The documentation:

:::docs https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html
"If you need to bind it to the transaction, use @TransactionalEventListener. When you do so, the listener is bound to the commit phase of the transaction by default. … The valid phases are BEFORE_COMMIT, AFTER_COMMIT (default), AFTER_ROLLBACK, as well as AFTER_COMPLETION … If no transaction is running, the listener is not invoked at all, since we cannot honor the required semantics."
:::

`AFTER_COMMIT` is the post room: the slip waits on the till and is delivered only once the ink is dry. The other phases are lookup.

```diagram
{
  "figure": "38.6",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A transaction-bound event waits on the open transaction and is delivered only if the transaction commits.",
  "look": "Look at the arrow in (b): it is the only call to the notifier in the three panels, and it exists only after the commit. In (c) the event is thrown away with the rubbed-out lines.",
  "legend": [
    { "role": "backend", "label": "Spring" },
    { "role": "failure", "label": "rolled back" },
    { "box": "dashed", "label": "not called" }
  ],
  "panels": [
    { "title": "(a) after publishEvent(): the slip is pinned to the open transaction", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tx", "label": "transaction: pencil", "sub": "TransferCompletedEvent waiting", "role": "backend", "x": 0, "y": 10, "w": 220, "h": 44, "accent": true },
        { "id": "n", "label": "TransferNotifier", "sub": "not called yet", "role": "backend", "mono": true, "dashed": true, "x": 340, "y": 10, "w": 180, "h": 44 }
      ] } },
    { "title": "(b) after the commit: the listener runs", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tx", "label": "transaction: inked", "sub": "lines written, locks released", "role": "backend", "x": 0, "y": 10, "w": 220, "h": 44 },
        { "id": "n", "label": "TransferNotifier", "sub": "sends two notifications", "role": "backend", "mono": true, "x": 340, "y": 10, "w": 180, "h": 44 }
      ],
      "edges": [ { "from": "tx", "to": "n", "label": "AFTER_COMMIT", "mono": true, "style": "accent" } ] } },
    { "title": "(c) if it is rubbed out instead: the slip goes in the bin", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tx", "label": "transaction: rolled back", "sub": "event discarded", "role": "failure", "x": 0, "y": 10, "w": 220, "h": 44, "accent": true },
        { "id": "n", "label": "TransferNotifier", "sub": "never called", "role": "backend", "mono": true, "dashed": true, "x": 340, "y": 10, "w": 180, "h": 44 }
      ] } }
  ]
}
```

:::keyidea Announce inside, act after the ink is dry
`TransferService` states a fact while it holds the transaction; a `@TransactionalEventListener` with phase `AFTER_COMMIT` holds the fact back until the database has made it true, and drops it if the database says no. The outside world hears only about money that moved.
:::

The listener lives in `ledger-app`, next to the client configuration, not in `ledger-core`. So the arrows between modules keep the direction lesson 07 set: `ledger-core` publishes a fact and knows nothing about who listens; `ledger-app` connects the fact to the printed client.

```diagram
{
  "figure": "38.7",
  "type": "boxes",
  "width": 520,
  "caption": "The event lets the rules module announce a transfer without knowing that a notifications office exists; only ledger-app connects the two.",
  "look": "Look at what is missing: no arrow leaves TransferService towards anything HTTP. Adding an audit log tomorrow means a second listener, and no edit to ledger-core.",
  "legend": [
    { "role": "backend", "label": "Spring module code" },
    { "line": "accent", "label": "the new link" }
  ],
  "nodes": [
    { "id": "svc", "label": "TransferService", "sub": "ledger-core", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "evt", "label": "TransferCompletedEvent", "sub": "ledger-core", "role": "backend", "mono": true, "x": 0, "y": 130, "w": 200, "h": 44 },
    { "id": "n", "label": "TransferNotifier", "sub": "ledger-app", "role": "backend", "mono": true, "x": 320, "y": 130, "w": 200, "h": 44 },
    { "id": "api", "label": "NotificationsApi", "sub": "ledger-contract, printed", "role": "backend", "mono": true, "x": 320, "y": 270, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "svc", "to": "evt", "label": "publishes" },
    { "from": "n", "to": "evt", "label": "listens to", "style": "accent" },
    { "from": "n", "to": "api", "label": "calls" }
  ],
  "notes": [ { "x": 0, "y": 230, "w": 280, "text": "ledger-core depends on neither box on the right." } ]
}
```

:::yourturn Move the publish above the withdrawal
In `TransferService.transfer`, imagine the publish line moved to just before the withdrawal (with the reference and the time computed earlier). Bob then tries to send 500.00 from an account holding 10.00, and the withdrawal throws. How many notifications reach the office (a) with the after-commit listener as written, (b) with a plain `@EventListener`?
---
(a) Zero. The event is published, but the withdrawal throws, the transaction is rubbed out, and an `AFTER_COMMIT` listener for a rolled-back transaction is never called (Figure 38.6c).

(b) Two. A plain listener runs inside the publish call, before the withdrawal has even been attempted, so both account holders would be told about a transfer that is about to fail.

When the builder ran the real test suite with a plain `@EventListener`, the test `aRolledBackTransferNotifiesNobody` failed with "No more calls expected."
:::

:::trap The 422 test is not proof of AFTER_COMMIT
The lesson's test `aRolledBackTransferNotifiesNobody` sends 500.00 from an account holding 10.00 and expects no notification. With the code as written, the withdrawal throws before the `publishEvent` line is reached, so no event exists at all, and even a plain `@EventListener` would pass that test. The phase earns its keep when something fails after the publish, the commit itself included. That is why the course check also reads the source and refuses a plain `@EventListener` on the notifier.
:::

## The office is closed: the transfer must still succeed

Here is the listener, the messenger himself:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java
package dev.ledger.notifications;

import dev.ledger.money.Money;
import dev.ledger.notifications.api.NotificationsApi;
import dev.ledger.notifications.model.NewNotification;
import dev.ledger.notifications.model.NotificationType;
import dev.ledger.transfer.TransferCompletedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.client.RestClientException;

/**
 * Tells the notifications service about a transfer — AFTER the database transaction has committed.
 *
 * <p>Two rules live here. (1) Never notify about money that did not move: the listener is bound to
 * {@code AFTER_COMMIT}, so a rollback means it never runs. (2) Never let a side effect break the main effect:
 * the money has already moved when this runs, so a failing notifications service is logged and swallowed —
 * the user still gets their 201.
 */
@Component
public class TransferNotifier {

  private static final Logger log = LoggerFactory.getLogger(TransferNotifier.class);

  private final NotificationsApi notifications;

  public TransferNotifier(NotificationsApi notifications) {
    this.notifications = notifications;
  }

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
    send(new NewNotification()
        .accountId(event.toAccountId())
        .type(NotificationType.TRANSFER_RECEIVED)
        .amount(event.amount())
        .reference(event.reference())
        .message("You received " + amount + " from account " + event.fromAccountId())
        .occurredAt(event.occurredAt()));
  }

  /** One HTTP call per account. Each is isolated: if the first fails, the second is still attempted. */
  private void send(NewNotification notification) {
    try {
      notifications.createNotification(notification);
    } catch (RestClientException e) {
      // Connection refused, timeout (ResourceAccessException) or a 4xx/5xx answer (RestClientResponseException).
      log.warn("Transfer {} is committed, but account {} could not be notified: {}",
          notification.getReference(), notification.getAccountId(), e.getMessage());
    }
  }
}
```

It is a `@Component`, hired by the manager like any member of staff, and its one injected colleague is the printed `NotificationsApi`. Its listening method takes the event and fills in two forms, one per account, with the printed model's chained setters. Each form goes through `send`, and `send` is where the bank decides what a failed trip means: every row of the failure table ends in a `RestClientException`, which is caught and turned into one warning line. The money has already moved; there is nothing to undo, and nothing to tell Alice except that her transfer worked.

With both programs running, this is what Alice's transfer looked like on the wire (a real run; Alice's token is cut):

```terminal
POST :8080/api/transfers  {"fromAccountId":1,"toAccountId":2,"amount":"40.00"}
→ 201 {"reference":"LDG-A373-1","fromAccountId":1,"toAccountId":2,"amount":"40.00","occurredAt":"2026-12-13T02:51:08.505401Z","fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}

GET :3001/notifications?accountId=1
→ [{"id":1,"accountId":1,"type":"TRANSFER_SENT","amount":"40.00","reference":"LDG-A373-1","message":"You sent 40.00 to account 2","occurredAt":"2026-12-13T02:51:08.505401Z","receivedAt":"2026-12-13T02:51:08.554Z"}]
GET :3001/notifications?accountId=2
→ [{"id":2,"accountId":2,"type":"TRANSFER_RECEIVED","amount":"40.00","reference":"LDG-A373-1","message":"You received 40.00 from account 1","occurredAt":"2026-12-13T02:51:08.505401Z","receivedAt":"2026-12-13T02:51:08.568Z"}]
```

The notification lesson 37 posted by hand is now posted by the bank, with the same fields. The reference is lesson 12's cheque number, and the amount is the string `"40.00"` because the client was built from Boot's builder.

:::worked What the try/catch actually protects
You might expect that without the `catch`, a failed call would turn Alice's 201 into a 500. The builder tried it: the `catch` was changed to an exception type that never matches, and the lesson's tests were run. In the test `a500FromTheNotificationsServiceDoesNotFailTheTransfer`, a fake office answers 500 to both calls. What happens?

**Solution.**

| Step | What happens |
|---|---|
| 1 | the transfer commits; balances 75.00 and 25.00 |
| 2 | the listener's first `createNotification` gets 500, and an exception is thrown |
| 3 | nothing in `send` catches it, so `onTransferCompleted` stops; the second call is never made |
| 4 | Spring's transaction machinery catches the exception and logs `ERROR … TransactionSynchronizationUtils : TransactionSynchronization.afterCompletion threw exception`, with a stack trace |
| 5 | the controller still writes 201 |
| 6 | the test's check that both calls were attempted fails: `Further request(s) expected leaving 1 unsatisfied expectation(s).` |

So the 201 survived without the `catch`: Spring itself does not let an after-commit listener's exception reach the reply, because the money has already moved. What the `catch` buys is that each notification is attempted on its own, so Bob is still told when Alice's notification fails, and that a failure is one readable warning line instead of a stack trace.
:::

### Alice waits for the messenger

"After the commit" means after the money moved. It does not mean after Alice got her answer. The listener runs on the same worker that is handling Alice's request (lesson 13's worker, a Tomcat thread; the log showed it on `exec-8`), after the commit and before the controller writes the 201.

```diagram
{
  "figure": "38.8",
  "type": "sequence",
  "width": 520,
  "caption": "The listener runs on the request's own thread after the commit, so both notifications are sent before Alice's 201 is written.",
  "look": "Look at where the crimson 201 sits: below both POSTs. Alice's browser waits for the messenger's two trips.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring and Express" },
    { "line": "dashed", "label": "reply" }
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

A closed office costs almost nothing: a refused connection fails at once, and in the real run with the office stopped the transfer answered 201 in 0.008 s. A hung office is the expensive case, and the two timeouts are what bound it. The alternative, handing the slips to a queue or an "outbox" table that another thread or program empties later, makes Alice wait for nothing at all; Ledger does not build it, and lesson 46 sends several messengers at once, in parallel, which is a smaller step in the same direction.

:::yourturn The price of a hanging neighbour
With `connect-timeout: 1s` and `read-timeout: 2s`, how long can the notifications step add to one transfer's response in the worst case (a) when the office accepts connections and never answers, (b) when its machine silently drops every packet? (c) What does Alice see in each case?
---
(a) Each of the two calls connects at once and then waits the full read timeout: 2 × 2 s = 4 s.

(b) Each call waits the full connect timeout: 2 × 1 s = 2 s.

(c) A 201 with moved balances in both cases, only late: the failures are caught and logged. Without the timeouts, case (a) would hold Tomcat's thread, and Alice's response, indefinitely. (Computed from the configured values; not measured.)
:::

:::tryit Stop the office and send money
**Predict first.** Start all three programs, each in its own terminal, with `npx nx serve` followed by the project name: notifications, ledger-api, ledger-web. Log in as Alice and send 40.00 from account 1 to account 2. What will account 2's list at the office contain?

Then stop the notifications process with Ctrl+C and send 10.00. What status does the second transfer get, and how many warning lines appear in Spring's log?

**Where to look.** The office's list (the third curl command of lesson 37's "What it answers", with `accountId=2`): one received notification for 40.00. The browser's Network tab: 201 both times.

Spring's console: two lines like `WARN … TransferNotifier : Transfer LDG-74FB-1 is committed, but account 7 could not be notified: I/O error on POST request for "http://localhost:13001/notifications": null` (from our run on spare ports; the final null is the empty message of Java's "connection refused" error). Then start the office again and list account 2: the earlier notification is gone, because the office's cabinet is in memory (lesson 37), and the 10.00 transfer's notification was never delivered.
:::

That last observation is the honest limit of this design: a notification that fails is logged and lost, not retried. For a "you sent 40.00" message that is acceptable; for anything that must arrive, it is not, and that is where queues and outboxes come in.

With this, the backend's microservice layer is complete, and it fits in three sentences. The office exists as a second program so that a broken or closed message service can never stop money from moving (lesson 37). The bank reaches it only through the office's contract, as an HTTP call made by a client printed from that contract and sent after the commit (this lesson). When the office is down, the transfer still succeeds, Alice still waits for the two failed trips (at once when the connection is refused, up to the timeouts when the office hangs), and the notices are lost.

## Rehearsing without the office

The lesson's two test classes come with the start of the lesson, and neither starts Express. Both replace the network with **`MockRestServiceServer`**, a fake office plugged into the `RestClient.Builder` itself, so no request reaches a port. This is lesson 04's rehearsal at a closed window, with a stand-in office instead of a stand-in officer, and it is the third reason the client must be built from Boot's builder: a client with its own `RestClient` would walk straight past the fake.

- `NotificationsClientTest` checks the printed client alone. It tells the fake office to expect a POST whose body is exactly the contract's JSON, with the amount written as the string 40.00 even though the Java value was 40.0000.
- `TransferNotificationTest` starts the whole bank, makes transfers through the controller, and counts what reaches the fake office: two notifications after a commit, none after a 422, two attempts and still a 201 when the office answers 500, and a 201 when the connection is refused.

The test annotations and the fake's expectation syntax are lookup; they come from the new test starter, added with test scope (lesson 08).

One side effect is worth knowing: the transfer tests of lessons 12 and 13 now also fire the notifier against port 3001. With nothing listening there, each call is refused, caught and logged, and the tests pass. If your own office happens to be running during the tests, it receives the test accounts' notifications, which is harmless and disappears at its next restart.

:::tryit With your assistant: review a notifier
**Predict first.** Ask an assistant: "Write a Spring component that sends a notification to the notifications service after each transfer." Before reading it, list the three things you will check.

**Where to look.** (1) When it sends: a `@TransactionalEventListener` (after commit by default), not a call inside `TransferService` and not a plain `@EventListener`. (2) What happens on failure: each call caught as `RestClientException` and logged, so a closed office cannot fail or roll back a transfer. (3) How the client is built: from the injected `RestClient.Builder` (or the bean you already have), never `new ApiClient()`. An answer that gets all three right still needs the fourth check from this lesson: does it live in `ledger-app`, so that `ledger-core` stays free of HTTP?
:::

## Your task

The start of the lesson brings the two test classes into `ledger-app/src/test/java/dev/ledger/notifications/`. At the start they do not even compile: the printed client does not exist yet.

:::recipe Send two notifications after every committed transfer
Work in `practice/`. Run the Maven commands in the server folder, `apps/ledger-api`; file paths below are relative to `practice/`.

1. In the Build tab press Start lesson; it brings the two test classes. Then, in `apps/ledger-api`, run the lesson's tests:

   ```bash
   ./mvnw test -Dgroups=lesson-38
   ```

   It stops at test compilation with `package dev.ledger.notifications.api does not exist`.

2. Print the client. In `apps/ledger-api/ledger-contract/pom.xml`, add the second execution from "The messenger's printed form" directly after the end of the `generate-ledger-api` execution, inside the same list of executions. In the same file, add this dependency as the last one in the dependency list; the printed client imports it:

   ```xml apps/ledger-api/ledger-contract/pom.xml (new dependency, last in <dependencies>)
       <dependency>
         <groupId>tools.jackson.core</groupId>
         <artifactId>jackson-databind</artifactId>
       </dependency>
   ```

   Then run `./mvnw -pl ledger-contract compile`. It prints the client; `ledger-contract/target/generated-sources/notifications-client/src/main/java/dev/ledger/notifications/api/NotificationsApi.java` now exists.

3. Add the two starters to `apps/ledger-api/ledger-app/pom.xml`. Put the first directly after the dependency on `spring-boot-starter-security-oauth2-resource-server`; it makes Boot create the `RestClient.Builder`:

   ```xml apps/ledger-api/ledger-app/pom.xml (after the resource-server starter)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-restclient</artifactId>
       </dependency>
   ```

   Put the second among the other test-scoped dependencies, for example directly before the one for `spring-boot-starter-webmvc-test`; it brings the fake office for the tests:

   ```xml apps/ledger-api/ledger-app/pom.xml (with the other test dependencies)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-restclient-test</artifactId>
         <scope>test</scope>
       </dependency>
   ```

4. Give the office's address and the time limits. Open `apps/ledger-api/ledger-app/src/main/resources/application.yaml`.

   Add the first block inside the section that starts with `spring:`, directly after its block for the database layer, and indented like that block.

   Add the second block at the very end of the file, inside the `ledger` section, indented like its `security` block:

   ```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (two additions)
     http:
       clients:
         connect-timeout: 1s
         read-timeout: 2s
   ```

   ```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (end of the ledger: block)
     notifications:
       base-url: http://localhost:3001
   ```

   In `apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java`, add a fifth component to the record and one nested record, so that the record's header and its end read:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java (excerpt)
   public record LedgerProperties(
       String bankName,
       @DefaultValue("CAD") String currency,
       @DefaultValue Limits limits,
       @DefaultValue Security security,
       @DefaultValue Notifications notifications) {

     // … Limits and Security stay as they are …

     /** {@code ledger.notifications.*}: where the notifications microservice lives. Another process, another port. */
     public record Notifications(@DefaultValue("http://localhost:3001") String baseUrl) {}
   }
   ```

5. Hire the messenger. Create `apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java` with the listing from "Hiring the messenger". It makes the printed client two beans, built from Boot's builder.

6. Pin the slip. Create `apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferCompletedEvent.java` with the listing from "Announcing instead of calling". Then edit `TransferService.java` in the same folder:
   - add the import `import org.springframework.context.ApplicationEventPublisher;`;
   - add a field `private final ApplicationEventPublisher events;`;
   - add `ApplicationEventPublisher events` as the last constructor parameter, and `this.events = events;` at the end of the constructor;
   - add the `events.publishEvent(…)` line (with its comment, if you like) just before the `return` of `transfer`, as in the excerpt.

7. Write the listener. Create `apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java` with the listing from "The office is closed: the transfer must still succeed".

8. Tell Nx the bank now depends on the second contract, so lesson 32's cache and affected commands follow it. In `apps/ledger-api/project.json`, change the `implicitDependencies` list to:

   ```json apps/ledger-api/project.json (excerpt)
     "implicitDependencies": [
       "api-contract",
       "notifications-contract"
     ],
   ```

9. Run the tests of this lesson and of the two transfer lessons:

   ```bash
   ./mvnw test -Dgroups=lesson-38,lesson-12,lesson-13
   ```

   Expect `BUILD SUCCESS`. Some `WARN … could not be notified` lines in the output are expected: the transfer tests of lessons 12 and 13 have no office to talk to.

10. Commit your work, then press Check my work at the top of the lesson (or, from the course folder, run `npm run check -- 38`). The checks run the tests and read your sources: the second execution, the client built from the builder, the event published by `TransferService`, the listener bound to the commit, and the Nx dependency.
:::

## Takeaways

1. A call from one service to another is an HTTP round trip that can succeed, be refused, be answered with an error or hang; the calling code sets timeouts and catches `RestClientException`, the parent of every failed trip, so the caller decides what a failure means.
2. The bank's messenger is printed from the office's contract by a second execution of the same generator plugin (`java`, library `restclient`); it is made a bean from Boot's `RestClient.Builder` so it carries the bank's money format, timeouts and test fake, never with `new ApiClient()`.
3. `TransferService` publishes a `TransferCompletedEvent` inside its transaction and a `@TransactionalEventListener` acts only after the commit, so the office hears only about money that moved, a closed office never cancels a transfer, and `ledger-core` never learns that the office exists.

## Suggested reading

- [Spring Framework — REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html): `RestClient` and its error handling, and the "HTTP Service Clients" section for the hand-written `@HttpExchange` alternative.
- [Spring Boot — Calling REST services](https://docs.spring.io/spring-boot/reference/io/rest-client.html): the prototype `RestClient.Builder`, the `spring.http.clients` timeouts, and how Boot registers HTTP service interfaces.
- [Spring Framework — Transaction-bound events](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html): one short page; the phases and the no-transaction rule quoted above.
- [Spring Framework — Standard and custom events](https://docs.spring.io/spring-framework/reference/core/beans/context-introduction.html): publishing events and the synchronous-delivery sentence quoted above (search the page for `publishEvent`).
- [OpenAPI Generator — java](https://openapi-generator.tech/docs/generators/java/): the generator behind the second execution; its `library` values and options are lookup.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): `@RestClientTest` and `MockRestServiceServer`, for when you need to write such a test yourself.
