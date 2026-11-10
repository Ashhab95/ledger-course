---
id: "04"
slug: "04-rest-controllers"
title: "REST controllers: exposing accounts over HTTP"
phase: 1
minutes: 65
concepts:
  - { name: "Spring Boot — Servlet web applications (Spring MVC)", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Spring Framework — Annotated controllers", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html" }
  - { name: "Spring Framework — Request mapping", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html" }
  - { name: "Spring Framework — ResponseEntity", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html" }
  - { name: "Spring Framework — DispatcherServlet", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html" }
  - { name: "Spring Boot — JSON (Jackson 3)", url: "https://docs.spring.io/spring-boot/reference/features/json.html" }
  - { name: "Spring Boot — Testing Spring Boot applications (@WebMvcTest)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
  - { name: "Spring Boot — Test modules", url: "https://docs.spring.io/spring-boot/reference/testing/test-modules.html" }
  - { name: "Spring Framework — MockMvcTester (AssertJ integration)", url: "https://docs.spring.io/spring-framework/reference/testing/mockmvc/assertj.html" }
  - { name: "Spring Framework — @MockitoBean", url: "https://docs.spring.io/spring-framework/reference/testing/annotations/integration-spring/annotation-mockitobean.html" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java"
prereqs: ["03"]
figures: 2
---

## The one thing to remember

A REST controller is a **translator at the bank's front counter**. It turns an HTTP request (method, path, JSON body) into a plain Java call on `AccountService`, and turns the result back into an HTTP response (status code, headers, JSON). It holds no business rules. What crosses the wire are small dedicated records, **DTOs** (data transfer objects), never the `Account` domain class itself.

:::keyidea
**The controller translates; it does not decide.** HTTP verbs, paths, status codes and JSON shapes live in the controller and its records. Rules about accounts live in the service. Keep that split and each side can change without breaking the other.
:::

## Questions this lesson answers

- When someone `POST`s a new account, what happens, step by step, between Tomcat and the repository?
- Why does the API return `AccountResponse` records instead of `Account` objects?
- How do you test a controller without starting Tomcat or the real service, and what moved in Boot 4?

## From HTTP request to service call

*Question: who receives `POST /api/accounts`, and how does it reach `AccountService.openAccount`?*

:::intuition
**The `DispatcherServlet` is reception; your controller is the counter clerk.** Every visitor to a Ledger branch arrives at one reception desk, which reads their ticket ("open an account") and sends them to the one counter that handles it. The clerk fills in the bank's internal form (calls the service) and hands back a receipt with a reference number: a `201 Created` with a `Location` pointing at the new account.
:::

:::jargon REST, resource, status code
**REST** is a style for HTTP APIs. Each thing the API exposes is a **resource** with its own URL (`/api/accounts/3`); the standard HTTP methods are the verbs (`GET` reads, `POST` creates, `PUT`/`PATCH` change, `DELETE` removes); and the three-digit **status code** says how it went: `2xx` success, `4xx` the client's fault, `5xx` the server's.
:::

Ledger's account resource follows the usual REST conventions: plural nouns for paths, the HTTP method as the verb, status codes for the outcome.

| Request | Means | Success | Failure today |
|---|---|---|---|
| `GET /api/accounts` | list all accounts | `200` + JSON array | none |
| `GET /api/accounts/{id}` | one account | `200` + JSON object | `404`, empty body (lesson 06 adds a JSON error) |
| `POST /api/accounts` | open an account | `201` + `Location` + JSON | `400` malformed JSON, `415` wrong `Content-Type` |

`201 Created` plus a `Location` header is the standard way to say "made it, and here is where it lives" (RFC 9110 §15.3.2).

What happens for `POST /api/accounts` with `{"ownerName":"Carol","openingBalance":25.00}`:

| Stage | Layer | What happens |
|---|---|---|
| 1 | Embedded Tomcat | accepts the TCP connection on `:8080`, parses HTTP |
| 2 | `DispatcherServlet` | Spring MVC's single entry point finds the handler: class `@RequestMapping("/api/accounts")` + method `@PostMapping` |
| 3 | Jackson 3 | reads the body into an `OpenAccountRequest` record (because of `@RequestBody`) |
| 4 | `AccountController.open` | calls `accountService.openAccount("Carol", 25.00)` |
| 5 | `AccountService` → repository | builds the `Account`, saves it, id `3` assigned |
| 6 | `AccountController.open` | builds `Location: …/api/accounts/3`, wraps an `AccountResponse` in `ResponseEntity.created(…)` |
| 7 | Jackson 3 → Tomcat | writes the record as JSON; status `201` goes back |

```diagram
{
  "figure": "1.9",
  "caption": "One POST /api/accounts passes down through five layers, and only the controller knows it was HTTP.",
  "look": "Look at the arrow from the controller to the service: it carries two plain Java values, not a request object. Below that line nothing knows HTTP exists, which is why lesson 03's AccountServiceTest needed no web code.",
  "type": "stack",
  "width": 640,
  "legend": [
    { "role": "frontend", "label": "client" },
    { "role": "infra", "label": "server runtime" },
    { "role": "backend", "label": "Spring beans in ledger-app" }
  ],
  "layers": [
    { "id": "client", "label": "HTTP client", "sub": "curl today · Angular in Phase 3", "role": "frontend" },
    { "id": "tomcat", "label": "Embedded Tomcat", "sub": ":8080", "role": "infra" },
    { "id": "ds", "label": "DispatcherServlet", "sub": "picks the handler · Jackson reads/writes JSON", "role": "backend", "mono": true },
    { "id": "ctrl", "label": "AccountController", "sub": "@RestController", "role": "backend", "mono": true, "accent": true },
    { "id": "svc", "label": "AccountService", "role": "backend", "mono": true },
    { "id": "repo", "label": "InMemoryAccountRepository", "role": "backend", "mono": true }
  ],
  "arrows": [
    { "from": "client", "to": "tomcat", "label": "POST /api/accounts + JSON", "mono": true },
    { "from": "tomcat", "to": "ds", "label": "HTTP request" },
    { "from": "ds", "to": "ctrl", "label": "open(OpenAccountRequest)", "mono": true },
    { "from": "ctrl", "to": "svc", "label": "openAccount(\"Carol\", 25.00)", "mono": true },
    { "from": "svc", "to": "repo", "label": "save(account)", "mono": true }
  ],
  "side": [
    { "layer": "client", "text": "Gets back 201 + Location + JSON." },
    { "layer": "ctrl", "text": "Translates HTTP ↔ Java. No business rules." },
    { "layer": "repo", "text": "Unchanged since lesson 03." }
  ]
}
```

In FastAPI, the same endpoint is `@app.post("/api/accounts", status_code=201)` on a function taking a Pydantic model. Spring splits the decorator's job across annotations:

| Annotation / type | Job |
|---|---|
| `@RestController` | a `@Controller` whose every method's return value is written as the response body (JSON), not a view name |
| `@RequestMapping("/api/accounts")` on the class | path prefix shared by every method |
| `@GetMapping`, `@PostMapping("…")` | shortcut for `@RequestMapping` restricted to one HTTP method, adding a path suffix |
| `@PathVariable Long id` | binds the `{id}` segment of the path, converting it to `Long` |
| `@RequestBody OpenAccountRequest request` | deserialises the JSON body into the record |
| `ResponseEntity<T>` | a body plus status and headers you choose (`ok`, `created`, `notFound`) |

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java`**

```java
package dev.ledger.account;

import java.net.URI;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

/**
 * HTTP in, JSON out. The controller translates between the web and the service; it holds no
 * business rules. {@code @RestController} = {@code @Controller} + {@code @ResponseBody} on every method.
 */
@RestController
@RequestMapping("/api/accounts")
public class AccountController {

  private final AccountService accountService;          // ← constructor injection, as in lesson 03

  public AccountController(AccountService accountService) {
    this.accountService = accountService;
  }

  @GetMapping                                            // ← GET /api/accounts
  public List<AccountResponse> list() {                  // ← a List becomes a JSON array
    return accountService.listAccounts().stream().map(AccountResponse::from).toList();
  }

  @GetMapping("/{id}")                                   // ← GET /api/accounts/1
  public ResponseEntity<AccountResponse> get(@PathVariable Long id) {
    return accountService.findAccount(id)
        .map(account -> ResponseEntity.ok(AccountResponse.from(account)))   // ← 200 + body
        .orElseGet(() -> ResponseEntity.notFound().build());                // ← 404, no body (until lesson 06)
  }

  @PostMapping                                           // ← POST /api/accounts
  public ResponseEntity<AccountResponse> open(@RequestBody OpenAccountRequest request) {
    Account account = accountService.openAccount(request.ownerName(), request.openingBalance());
    URI location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(account.getId()).toUri();
    return ResponseEntity.created(location).body(AccountResponse.from(account));   // ← 201 + Location
  }
}
```

`ServletUriComponentsBuilder.fromCurrentRequest()` starts from the URL of the request being handled (`http://localhost:8080/api/accounts`), so the `Location` is correct whatever host or port the app runs on; `.path("/{id}")` appends a template and `buildAndExpand(3)` fills it in.

:::docs https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann.html
"`@RestController` is a composed annotation that is itself meta-annotated with `@Controller` and `@ResponseBody` to indicate a controller whose every method inherits the type-level `@ResponseBody` annotation and, therefore, writes directly to the response body versus view resolution and rendering with an HTML template."
:::

:::gotcha
**`@RequestBody` only reads bodies whose `Content-Type` it can convert.** Leave out `-H 'Content-Type: application/json'` (curl's `-d` then labels the body as a form) and the answer is `415 Unsupported Media Type`, with the log line `Content-Type 'application/x-www-form-urlencoded;charset=UTF-8' is not supported`. Truncated JSON gives `400 Bad Request` (`JSON parse error: Unexpected end-of-input`), and `DELETE /api/accounts/1` gives `405 Method Not Allowed` with `Allow: GET`. Spring MVC produces all three for you, before your method is ever called.
:::

## DTOs: records at the boundary

*Question: why not just return `Account` from the controller?*

:::intuition
**A DTO is the receipt, not the ledger page.** The customer leaves with a receipt showing their account number, name, balance and opening date. They never see the bank's internal page with its internal annotations. `Account` will soon carry JPA annotations, a version column for locking and package-private setters; none of that belongs in the API.
:::

1. **Request DTO.** `OpenAccountRequest` has exactly the fields a client may send. It has no `id` and no `openedAt`, so a client cannot choose them.
2. **Response DTO.** `AccountResponse` has exactly the fields the API promises. Changing `Account` does not silently change the JSON.
3. **Mapping.** `AccountResponse.from(account)` is the one place the two shapes meet.
4. **Jackson 3** (packages `tools.jackson.*`, auto-configured by Boot as a `JsonMapper` bean) reads and writes records by their component names: `ownerName` in JSON is `ownerName()` in Java.

```diagram
{
  "figure": "1.10",
  "caption": "JSON is read into one record, the service works with plain values and the domain class, and a second record is written back out.",
  "look": "Look at AccountResponse: it is the only way an Account reaches the wire. No arrow goes from Account straight to the JSON on the left.",
  "type": "boxes",
  "width": 640,
  "legend": [
    { "role": "frontend", "label": "JSON on the wire" },
    { "role": "backend", "label": "Java in ledger-app" }
  ],
  "groups": [
    { "label": "web layer: DTO records", "nodes": ["req", "resp"] },
    { "label": "domain", "nodes": ["svc", "acct"] }
  ],
  "nodes": [
    { "id": "jin", "label": "request JSON", "sub": "ownerName, openingBalance", "role": "frontend", "x": 0, "y": 40, "w": 190, "h": 44 },
    { "id": "req", "label": "OpenAccountRequest", "sub": "record", "role": "backend", "mono": true, "x": 255, "y": 40, "w": 150, "h": 44 },
    { "id": "svc", "label": "AccountService", "sub": "openAccount(name, balance)", "role": "backend", "mono": true, "x": 460, "y": 40, "w": 180, "h": 44 },
    { "id": "jout", "label": "response JSON", "sub": "id, ownerName, balance, openedAt", "role": "frontend", "x": 0, "y": 170, "w": 190, "h": 44 },
    { "id": "resp", "label": "AccountResponse", "sub": "record", "role": "backend", "mono": true, "accent": true, "x": 255, "y": 170, "w": 150, "h": 44 },
    { "id": "acct", "label": "Account", "sub": "domain class, id assigned", "role": "backend", "mono": true, "x": 460, "y": 170, "w": 180, "h": 44 }
  ],
  "edges": [
    { "from": "jin", "to": "req", "label": "Jackson" },
    { "from": "req", "to": "svc", "label": "2 values" },
    { "from": "svc", "to": "acct", "label": "returns" },
    { "from": "acct", "to": "resp", "label": "from()", "mono": true },
    { "from": "resp", "to": "jout", "label": "Jackson" }
  ]
}
```

A Java **record** is an immutable data class: the header declares the components, and the compiler generates the constructor, accessors (`ownerName()`, not `getOwnerName()`), `equals`, `hashCode` and `toString`. It is the closest thing Java has to a Pydantic model without validation (validation arrives in lesson 06).

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java`**

```java
package dev.ledger.account;

import java.math.BigDecimal;

/** The JSON body a client sends to open an account. Validation arrives in lesson 06. */
public record OpenAccountRequest(String ownerName, BigDecimal openingBalance) {}
```

**`apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountResponse.java`**

```java
package dev.ledger.account;

import java.math.BigDecimal;
import java.time.Instant;

/** What the API shows the outside world. A record: immutable, and Jackson 3 serialises it as-is. */
public record AccountResponse(Long id, String ownerName, BigDecimal balance, Instant openedAt) {

  static AccountResponse from(Account account) {         // ← the single mapping point, package-private
    return new AccountResponse(account.getId(), account.getOwnerName(), account.getBalance(), account.getOpenedAt());
  }
}
```

What Jackson 3 actually writes for Alice:

```json
{"id":1,"ownerName":"Alice","balance":100.00,"openedAt":"2026-11-10T02:10:13.801397Z"}
```

`balance` is a JSON number that keeps `BigDecimal`'s two decimals; `openedAt` is an ISO-8601 string. Lesson 11 switches money to a JSON string (`"100.00"`) so no client ever parses it into a floating-point number.

:::gotcha
**Jackson 3 moved, mostly.** Boot 4 uses Jackson 3, whose group and packages are `tools.jackson` (`tools.jackson.databind.json.JsonMapper`), not Boot 3's `com.fasterxml.jackson`. The annotations did *not* move: `dependency:tree` shows `tools.jackson.core:jackson-databind:3.1.7` next to `com.fasterxml.jackson.core:jackson-annotations:2.21`, so `@JsonProperty` is still imported from `com.fasterxml.jackson.annotation`. Copying an `ObjectMapper` import from a Boot 3 answer compiles only if Jackson 2 happens to be on the classpath.
:::

## Testing the web layer alone

*Question: how do you test the controller without Tomcat and without the real service?*

The start of this lesson added `AccountControllerTest`, a check file. It uses a **test slice**: a Spring context containing only one layer.

1. `@WebMvcTest(AccountController.class)` starts Spring MVC's infrastructure (`DispatcherServlet`, Jackson, converters) and only that controller. Plain `@Component`/`@Service` beans are **not** scanned.
2. The controller's constructor still needs an `AccountService`, so `@MockitoBean AccountService accountService` puts a Mockito mock into the context in its place.
3. `MockMvcTester` sends requests straight into the `DispatcherServlet` in memory; no port is opened. Its results plug into AssertJ's `assertThat(...)`.
4. Each test scripts the mock (`when(accountService.findAccount(1L)).thenReturn(...)`) and asserts on status, headers and **JSON paths only**, never on Java DTO classes, so the test survives lesson 25, when the controller starts using generated models.

```java
@WebMvcTest(AccountController.class)                 // ← from spring-boot-webmvc-test (Boot 4)
@Tag("lesson-04")
class AccountControllerTest {

  @Autowired MockMvcTester mvc;                      // ← in-memory requests, AssertJ assertions

  @MockitoBean AccountService accountService;        // ← replaces the real bean in this context

  @Test
  void getUnknownAccountIs404() {
    when(accountService.findAccount(42L)).thenReturn(Optional.empty());

    assertThat(mvc.get().uri("/api/accounts/42")).hasStatus(HttpStatus.NOT_FOUND);
  }
  // … plus: list → $[1].ownerName == "Bob"; GET /1 → id, ownerName, balance, openedAt;
  //       POST → 201, Location ending /api/accounts/3, $.ownerName == "Carol"
}
```

`@Autowired` on a *test* field is fine: JUnit creates test instances, so constructor injection is not available there. The `di-style` rule from lesson 03 is about main code.

Boot 4 split the test slices into per-technology modules, so the module needs one more test dependency:

**`apps/ledger-api/ledger-app/pom.xml`** (inside `<dependencies>`, after `spring-boot-starter-test`)

```xml
    <!-- Boot 4 split the test slices into per-technology modules: @WebMvcTest lives here. -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc-test</artifactId>
      <scope>test</scope>
    </dependency>
```

:::gotcha
**Two Boot 4 changes break Boot 3 controller tests.** Without `spring-boot-starter-webmvc-test`, the test does not compile: `package org.springframework.boot.webmvc.test.autoconfigure does not exist`. And `@MockBean` is gone; use `@MockitoBean` from `org.springframework.test.context.bean.override.mockito`. Drop the mock entirely and the slice fails to start: `Parameter 0 of constructor in dev.ledger.account.AccountController required a bean of type 'dev.ledger.account.AccountService' that could not be found.`, because slices do not scan services.
:::

:::docs https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
"Often, `@WebMvcTest` is limited to a single controller and is used in combination with `@MockitoBean` to provide mock implementations for required collaborators. `@WebMvcTest` also auto-configures `MockMvc`. Mock MVC offers a powerful way to quickly test MVC controllers without needing to start a full HTTP server."
:::

## Your task

:::recipe
Work in `apps/ledger-api`. Do not edit the check file `ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java`.

1. **Test starter.** In `ledger-app/pom.xml`, add the `spring-boot-starter-webmvc-test` dependency (scope `test`) shown above, after `spring-boot-starter-test`.
2. **Records.** Create `ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java` and `AccountResponse.java` as listed. Both must be `record`s; the check looks for `record OpenAccountRequest(` and `record AccountResponse(`.
3. **Controller.** Create `ledger-app/src/main/java/dev/ledger/account/AccountController.java` as listed: class-level `@RequestMapping("/api/accounts")`, `@GetMapping("/{id}")` with `@PathVariable Long id`, and `ResponseEntity.created(location)` for `POST`.
4. **Run the slice test.** `./mvnw test -Dgroups=lesson-04`, expect `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0`.
5. **Try it for real.** Start the app with `./mvnw -pl ledger-app spring-boot:run`, then in a second terminal:
   ```bash
   curl -i http://localhost:8080/api/accounts
   curl -i http://localhost:8080/api/accounts/42
   curl -i -X POST http://localhost:8080/api/accounts \
        -H 'Content-Type: application/json' \
        -d '{"ownerName":"Carol","openingBalance":25.00}'
   curl -i http://localhost:8080/api/accounts/3
   ```
   (`-i` prints status and headers, `-X POST` sets the method, `-H` adds a header, `-d` sends a body.) Stop the app with Ctrl+C; accounts live in memory and vanish on restart.
6. Press **Check my work**.
:::

Checked: `GET /api/accounts` → `200`, `[{"id":1,"ownerName":"Alice","balance":100.00,…},{"id":2,"ownerName":"Bob","balance":50.00,…}]`.
Checked: `GET /api/accounts/42` → `404` with `Content-Length: 0`.
Checked: `POST /api/accounts` (Carol, 25.00) → `201`, `Location: http://localhost:8080/api/accounts/3`, `{"id":3,"ownerName":"Carol","balance":25.00,"openedAt":"2026-11-10T02:10:33.169301Z"}`.
Checked: `./mvnw test -Dgroups=lesson-04` → `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0 … in dev.ledger.account.AccountControllerTest`.

What the automated checks verify:

- **AccountControllerTest (@WebMvcTest slice) passes**: the list returns a JSON array (`$[1].ownerName` is `Bob`); `GET /1` returns `id`, `ownerName`, `balance` (number or string) and `openedAt`; an unknown id is `404`; `POST` returns `201` with a `Location` ending in `/api/accounts/3`.
- **Controller shape: @RestController under /api/accounts, record DTOs, Boot 4 webmvc-test starter**: `@RestController`, class-level `@RequestMapping("/api/accounts")`, `@GetMapping("/{id}")`, `@PostMapping` + `@RequestBody`, `ResponseEntity.created(`, handlers returning `AccountResponse`, both DTOs as records, and the `spring-boot-starter-webmvc-test` dependency.

## Where this fits

Lesson 03's `AccountService` is now reachable over HTTP; Figure 1.9's bottom half is unchanged. Lesson 05 adds configuration and a second endpoint (`GET /api/bank`), and lesson 06 replaces today's empty `404` and bare `400` with RFC 9457 problem details and validates `OpenAccountRequest`. In Phase 3 the Angular app calls exactly these endpoints, and in Phase 4 the controller will implement an interface generated from an OpenAPI contract.

## Answers to the opening questions

- **`POST /api/accounts`:** Tomcat → `DispatcherServlet` (finds the `@PostMapping` handler) → Jackson reads `OpenAccountRequest` → `AccountController.open` → `AccountService.openAccount` → repository; then `201`, `Location` and the `AccountResponse` JSON go back.
- **DTO records** decouple the wire format from the domain: clients can send only allowed fields, and `Account` can gain JPA annotations without changing the JSON.
- **`@WebMvcTest`** starts only the MVC layer with that controller, `@MockitoBean` stands in for the service, and `MockMvcTester` sends in-memory requests. In Boot 4 the slice lives in `spring-boot-webmvc-test` and `@MockBean` became `@MockitoBean`.
