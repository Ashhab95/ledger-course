---
id: "04"
slug: "04-rest-controllers"
title: "REST controllers: exposing accounts over HTTP"
phase: 1
minutes: 70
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
figures: 5
---

:::questions
1. **Seven hands, one request.** `curl -X POST /api/accounts` with Carol's JSON comes back `201 Created` with `Location: http://localhost:8080/api/accounts/3`. `AccountService.openAccount` has never heard of HTTP. Who turned the JSON into a Java call, and the result into a 201?
2. **Mallory picks her own id.** A client posts `{"id":99,"ownerName":"Mallory","openingBalance":5,"openedAt":"2000-01-01T00:00:00Z"}`. The response carries the next free id, not 99, and today's date. What threw the id and the date away?
3. **Four tests, no port.** `AccountControllerTest` checks a 201, a `Location` header and three JSON bodies in 1.16 s without opening a port or touching the real `AccountService`. What did it start instead?

*Write a guess for each before you read on. The first answer is a servlet you never wrote. The second is a record with four fields missing. The third is a slice.*
:::

Lesson 03 left Alice (100.00) and Bob (50.00) in an in-memory repository, reachable from Java and from nowhere else: `curl http://localhost:8080/api/accounts` still gets lesson 02's JSON 404. This lesson opens the bank's front counter. Three endpoints, listing accounts, reading one, and opening a new one, turn HTTP requests into calls on lesson 03's `AccountService` and its results back into JSON. They are the endpoints the Angular app will call from lesson 17 on. The example carried through is one request: Carol opening an account with 25.00.

## A resource is a URL, a verb and a status code

HTTP APIs in the **REST** style expose each thing as a **resource** with its own URL (`/api/accounts/3`), use the HTTP method as the verb (`GET` reads, `POST` creates, `PUT` and `PATCH` change, `DELETE` removes), and answer with a three-digit **status code**: `2xx` success, `4xx` the client's mistake, `5xx` the server's. Paths are plural nouns. Ledger's account resource:

| Request | Means | Success | Failure today |
|---|---|---|---|
| `GET /api/accounts` | list all | `200` + JSON array | none |
| `GET /api/accounts/{id}` | one account | `200` + JSON object | `404`, empty body |
| `POST /api/accounts` | open one | `201` + `Location` + JSON | `400` bad JSON, `415` wrong `Content-Type` |

`201 Created` with a `Location` header is the standard way to say "made it, and here is where it lives" (RFC 9110, section 15.3.2). The empty 404 body is temporary; lesson 06 replaces it with a JSON problem description. In FastAPI, the third row is `@app.post("/api/accounts", status_code=201)` on a function taking a Pydantic model. Spring spreads that one decorator over several annotations, on this class:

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

  private final AccountService accountService;

  public AccountController(AccountService accountService) {
    this.accountService = accountService;
  }

  @GetMapping
  public List<AccountResponse> list() {
    return accountService.listAccounts().stream().map(AccountResponse::from).toList();
  }

  @GetMapping("/{id}")
  public ResponseEntity<AccountResponse> get(@PathVariable Long id) {
    return accountService.findAccount(id)
        .map(account -> ResponseEntity.ok(AccountResponse.from(account)))
        .orElseGet(() -> ResponseEntity.notFound().build());
  }

  @PostMapping
  public ResponseEntity<AccountResponse> open(@RequestBody OpenAccountRequest request) {
    Account account = accountService.openAccount(request.ownerName(), request.openingBalance());
    URI location = ServletUriComponentsBuilder.fromCurrentRequest().path("/{id}").buildAndExpand(account.getId()).toUri();
    return ResponseEntity.created(location).body(AccountResponse.from(account));
  }
}
```

Read it annotation by annotation. **`@RestController`** marks a bean, found by lesson 03's component scan, whose methods' return values are written to the response body as JSON. **`@RequestMapping("/api/accounts")`** on the class is a path prefix shared by every method. **`@GetMapping`** and **`@PostMapping`** each bind a method to one HTTP method, with an optional path suffix such as `"/{id}"`. **`@PathVariable Long id`** converts the `{id}` segment of the URL into a `Long`. **`@RequestBody`** turns the JSON body into an `OpenAccountRequest`. **`ResponseEntity<T>`** is a body plus a status and headers you choose: `ok(…)`, `notFound()`, `created(location)`. The controller receives `AccountService` through its constructor, exactly as `DemoDataLoader` did in lesson 03.

`ServletUriComponentsBuilder.fromCurrentRequest()` starts from the URL being handled, `http://localhost:8080/api/accounts`; `.path("/{id}")` appends a template and `buildAndExpand(3)` fills it, so the `Location` is right whatever host and port the app runs on.

```diagram
{
  "figure": "4.1",
  "caption": "The class-level prefix and the method-level mappings combine into three routes, each ending at one Java method.",
  "look": "Look at the two GET leaves: the same verb reaches different methods because the paths differ. The crimson leaf is the only route that creates anything.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "AccountController" }
  ],
  "nodes": [
    { "id": "root", "label": "/api/accounts", "sub": "@RequestMapping", "role": "backend", "mono": true, "x": 0, "y": 90, "w": 150, "h": 44 },
    { "id": "list", "label": "list()", "sub": "200 + array", "role": "backend", "mono": true, "x": 270, "y": 0, "w": 140, "h": 44 },
    { "id": "open", "label": "open(request)", "sub": "201 + Location", "role": "backend", "mono": true, "accent": true, "x": 270, "y": 90, "w": 140, "h": 44 },
    { "id": "id", "label": "/{id}", "sub": "@PathVariable", "role": "backend", "mono": true, "x": 270, "y": 180, "w": 100, "h": 44 },
    { "id": "get", "label": "get(id)", "sub": "200 or 404", "role": "backend", "mono": true, "x": 430, "y": 180, "w": 90, "h": 44 }
  ],
  "edges": [
    { "from": "root", "to": "list", "label": "GET", "mono": true, "via": [ { "x": 210, "y": 112 }, { "x": 210, "y": 22 } ], "labelPos": 0.8 },
    { "from": "root", "to": "open", "label": "POST", "mono": true },
    { "from": "root", "to": "id", "style": "muted", "via": [ { "x": 210, "y": 112 }, { "x": 210, "y": 202 } ] },
    { "from": "id", "to": "get", "label": "GET", "mono": true }
  ]
}
```

:::docs https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann.html
"`@RestController` is a composed annotation that is itself meta-annotated with `@Controller` and `@ResponseBody` to indicate a controller whose every method inherits the type-level `@ResponseBody` annotation and, therefore, writes directly to the response body versus view resolution and rendering with an HTML template."
:::

## One request passes through seven hands

What happens between `curl` and the repository when Carol opens her account? The **`DispatcherServlet`**, which lesson 02's auto-configuration created, is Spring MVC's single entry point: every request reaches it first, and it decides which method handles it. Follow `POST /api/accounts` with `{"ownerName":"Carol","openingBalance":25.00}`:

| Stage | Who | What happens |
|---|---|---|
| 1 | Tomcat | accepts the connection on 8080 and parses the HTTP request |
| 2 | `DispatcherServlet` | matches `POST` + `/api/accounts` to `AccountController.open` |
| 3 | Jackson 3 | reads the JSON body into an `OpenAccountRequest`, because of `@RequestBody` |
| 4 | `AccountController.open` | calls `openAccount("Carol", 25.00)` |
| 5 | `AccountService`, repository | builds the `Account`, saves it, id 3 assigned |
| 6 | `AccountController.open` | builds `Location: …/api/accounts/3`, wraps an `AccountResponse` in `created(…)` |
| 7 | Jackson 3, Tomcat | write the record as JSON with status 201 |

```diagram
{
  "figure": "4.2",
  "caption": "One `POST /api/accounts` crosses five components, and only the controller knows it was HTTP.",
  "look": "Look at message 4, the crimson one: the controller hands the service two plain Java values, not a request. Below that arrow nothing knows HTTP exists, which is why lesson 03's AccountServiceTest needed no web code.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "client" },
    { "role": "infra", "label": "server runtime" },
    { "role": "backend", "label": "Ledger beans" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "curl", "label": "curl", "role": "frontend", "mono": true },
    { "id": "ds", "label": "Dispatcher", "sub": "Tomcat + MVC", "role": "infra" },
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "svc", "label": "Service", "role": "backend" },
    { "id": "repo", "label": "Repository", "role": "backend" }
  ],
  "messages": [
    { "from": "curl", "to": "ds", "label": "POST + JSON", "mono": true, "step": 1 },
    { "from": "ds", "to": "ds", "label": "route, read JSON", "step": 2 },
    { "from": "ds", "to": "ctl", "label": "open(req)", "mono": true, "step": 3 },
    { "from": "ctl", "to": "svc", "label": "openAccount", "mono": true, "style": "accent", "step": 4 },
    { "from": "svc", "to": "repo", "label": "save", "mono": true, "step": 5 },
    { "from": "repo", "to": "svc", "label": "id 3", "style": "dashed" },
    { "from": "svc", "to": "ctl", "label": "Account", "style": "dashed", "mono": true },
    { "from": "ctl", "to": "ds", "label": "201 + Location", "style": "dashed", "step": 6 },
    { "from": "ds", "to": "curl", "label": "JSON", "style": "dashed", "step": 7 }
  ]
}
```

:::keyidea The controller translates; it does not decide
HTTP verbs, paths, status codes and JSON shapes live in the controller and its records; rules about accounts live in the service. The controller is the counter clerk who copies a customer's request onto the bank's internal form and hands back a receipt. Keep that split and either side can change without the other noticing.
:::

:::worked What curl sees
Start the app (`./mvnw -pl ledger-app spring-boot:run`) and send four requests in this order. Predict each status before you look.

**Solution.** From our run (timestamps shortened):

| # | Request | Status | What came back |
|---|---|---|---|
| 1 | `curl -i http://localhost:8080/api/accounts` | 200 | `[{"id":1,"ownerName":"Alice","balance":100.00,…},{"id":2,"ownerName":"Bob","balance":50.00,…}]` |
| 2 | `curl -i …/api/accounts/42` | 404 | no body, `Content-Length: 0` |
| 3 | `curl -i -X POST …/api/accounts -H 'Content-Type: application/json' -d '{"ownerName":"Carol","openingBalance":25.00}'` | 201 | `Location: http://localhost:8080/api/accounts/3`, `{"id":3,"ownerName":"Carol","balance":25.00,…}` |
| 4 | `curl -i …/api/accounts/3` | 200 | Carol |

(`-i` prints the status and headers, `-X POST` sets the method, `-H` adds a header, `-d` sends a body.) Carol got id 3 because the repository's counter had reached 2 with Bob. Restart the app and request 4 returns 404: the accounts live in a map in memory until phase 2.
:::

Spring MVC also says no on your behalf. Several malformed requests are answered by the `DispatcherServlet` before any Ledger method runs; Figure 4.3 collects the ones we sent.

```diagram
{
  "figure": "4.3",
  "caption": "Wrong content types, broken JSON, unknown methods and unconvertible ids are rejected by Spring MVC before `AccountController` is called.",
  "look": "Look at the controller box: no arrow from the four failures reaches it. Every 4xx here was produced by the framework, and the log line names the exception it resolved.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "request" },
    { "role": "infra", "label": "Spring MVC" },
    { "role": "failure", "label": "rejected" },
    { "role": "backend", "label": "Ledger" },
    { "box": "dashed", "label": "never called" }
  ],
  "nodes": [
    { "id": "r1", "label": "POST, no Content-Type", "role": "frontend", "x": 0, "y": 0, "w": 190, "h": 32 },
    { "id": "r2", "label": "POST, truncated JSON", "role": "frontend", "x": 0, "y": 48, "w": 190, "h": 32 },
    { "id": "r3", "label": "DELETE /api/accounts/1", "role": "frontend", "mono": true, "x": 0, "y": 96, "w": 190, "h": 32 },
    { "id": "r4", "label": "GET /api/accounts/abc", "role": "frontend", "mono": true, "x": 0, "y": 144, "w": 190, "h": 32 },
    { "id": "ds", "label": "DispatcherServlet", "role": "infra", "mono": true, "x": 230, "y": 60, "w": 150, "h": 56 },
    { "id": "e1", "label": "415", "role": "failure", "mono": true, "x": 440, "y": 0, "w": 80, "h": 32 },
    { "id": "e2", "label": "400", "role": "failure", "mono": true, "x": 440, "y": 48, "w": 80, "h": 32 },
    { "id": "e3", "label": "405", "sub": "Allow: GET", "role": "failure", "mono": true, "x": 440, "y": 92, "w": 80, "h": 40 },
    { "id": "e4", "label": "400", "role": "failure", "mono": true, "x": 440, "y": 144, "w": 80, "h": 32 },
    { "id": "ctl", "label": "AccountController", "sub": "never called", "role": "backend", "mono": true, "dashed": true, "accent": true, "x": 215, "y": 200, "w": 180, "h": 44 }
  ],
  "edges": [
    { "from": "r1", "to": "ds", "style": "muted" },
    { "from": "r2", "to": "ds", "style": "muted" },
    { "from": "r3", "to": "ds", "style": "muted" },
    { "from": "r4", "to": "ds", "style": "muted" },
    { "from": "ds", "to": "e1", "style": "muted" },
    { "from": "ds", "to": "e2", "style": "muted" },
    { "from": "ds", "to": "e3", "style": "muted" },
    { "from": "ds", "to": "e4", "style": "muted" }
  ]
}
```

:::trap curl -d is not JSON
`-d` sends a body labelled `application/x-www-form-urlencoded` unless you say otherwise. Leave out `-H 'Content-Type: application/json'` and Ledger answers `415 Unsupported Media Type`; the log reads `Content-Type 'application/x-www-form-urlencoded;charset=UTF-8' is not supported`. The JSON was fine. The label on it was wrong.
:::

:::yourturn An id that is not a number
With the app running, predict the status of `curl -i http://localhost:8080/api/accounts/abc`, and which part of Spring produces it.

---

`400 Bad Request`, with lesson 02's default JSON error body. `@PathVariable Long id` asks Spring to convert `"abc"` to a `Long`; the conversion fails before `get` is called, and the log shows `MethodArgumentTypeMismatchException: Method parameter 'id': Failed to convert value of type 'java.lang.String' to required type 'java.lang.Long'; For input string: "abc"`. That is what our run printed.
:::

## Records at the boundary decide what crosses

Why does `open` take an `OpenAccountRequest` and return an `AccountResponse`, instead of taking and returning `Account`? Because what a client may send, what the API promises to return, and what the bank stores internally are three different things. `Account` will soon carry database annotations (lesson 09) and a version number for locking (lesson 13); none of that belongs on the wire. The objects that do cross are **DTOs** (data transfer objects), written as Java **records**: immutable data classes whose header lists the components, with constructor, accessors (`ownerName()`, not `getOwnerName()`), `equals`, `hashCode` and `toString` generated by the compiler. A record is the closest Java has to a Pydantic model without validation (validation arrives in lesson 06).

```java
package dev.ledger.account;

import java.math.BigDecimal;

/** The JSON body a client sends to open an account. Validation arrives in lesson 06. */
public record OpenAccountRequest(String ownerName, BigDecimal openingBalance) {}
```

```java
package dev.ledger.account;

import java.math.BigDecimal;
import java.time.Instant;

/** What the API shows the outside world. A record: immutable, and Jackson 3 serialises it as-is. */
public record AccountResponse(Long id, String ownerName, BigDecimal balance, Instant openedAt) {

  static AccountResponse from(Account account) {
    return new AccountResponse(account.getId(), account.getOwnerName(), account.getBalance(), account.getOpenedAt());
  }
}
```

`from` is the one place the domain and the wire meet, and it is package-private: only code in `dev.ledger.account` can call it. **Jackson 3**, the JSON library Boot 4 configures (packages `tools.jackson.*`), reads and writes records by component name: `ownerName` in JSON is `ownerName()` in Java. Alice comes out as `{"id":1,"ownerName":"Alice","balance":100.00,"openedAt":"2026-12-12T17:56:23.538233Z"}`: the balance is a JSON number that keeps `BigDecimal`'s two decimals, and the time is an ISO-8601 string.

```diagram
{
  "figure": "4.4",
  "caption": "JSON is read into one record, the service works with plain values and the domain class, and a second record is written back out.",
  "look": "Look at AccountResponse: it is the only way an Account reaches the wire. No arrow joins Account to the JSON on the left, and the request record has no id or openedAt for a client to fill.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "JSON on the wire" },
    { "role": "backend", "label": "Java in ledger-app" }
  ],
  "nodes": [
    { "id": "jin", "label": "request JSON", "sub": "ownerName, openingBalance", "role": "frontend", "x": 0, "y": 0, "w": 170, "h": 44 },
    { "id": "req", "label": "OpenAccountRequest", "sub": "record, 2 fields", "role": "backend", "mono": true, "x": 300, "y": 0, "w": 200, "h": 44 },
    { "id": "svc", "label": "AccountService", "sub": "openAccount(name, balance)", "role": "backend", "mono": true, "x": 300, "y": 134, "w": 200, "h": 44 },
    { "id": "jout", "label": "response JSON", "sub": "4 fields", "role": "frontend", "x": 0, "y": 134, "w": 170, "h": 44 },
    { "id": "resp", "label": "AccountResponse", "sub": "record, 4 fields", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 268, "w": 170, "h": 44 },
    { "id": "acct", "label": "Account", "sub": "domain class", "role": "backend", "mono": true, "x": 300, "y": 268, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "jin", "to": "req", "label": "Jackson", "step": 1 },
    { "from": "req", "to": "svc", "label": "2 values", "step": 2 },
    { "from": "svc", "to": "acct", "label": "returns", "step": 3 },
    { "from": "acct", "to": "resp", "label": "from()", "mono": true, "step": 4 },
    { "from": "resp", "to": "jout", "label": "Jackson", "step": 5 }
  ]
}
```

:::worked Mallory picks her own id
Post `{"id":99,"ownerName":"Mallory","openingBalance":5,"openedAt":"2000-01-01T00:00:00Z"}` to `/api/accounts`. What does the response contain, and why?

**Solution.** Follow each JSON field to the record:

| JSON field | `OpenAccountRequest` component? | What happened |
|---|---|---|
| `ownerName` | yes | passed to the service |
| `openingBalance` | yes | passed to the service |
| `id` | no | ignored by Jackson |
| `openedAt` | no | ignored by Jackson |

The service assigned the next free id and stamped the clock's time. Right after Carol that id is 4; our run had opened one more account first, so it said 5: the answer was `201`, `Location: …/api/accounts/5`, body `{"id":5,"ownerName":"Mallory","balance":5,"openedAt":"2026-12-12T17:56:24.014971Z"}`. Had `open` accepted an `Account`, the client's fields would have been a request to overwrite them; with the record, they have nowhere to go.
:::

:::yourturn An empty body
Predict the response to `curl -i -X POST http://localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{}'`. Is that acceptable for a bank?

---

`201 Created` with `{"id":6,"ownerName":null,"balance":null,…}` on our run (the id depends on how many accounts you opened). Missing record components become `null`, and nothing checks them: the controller passes nulls to the service, which stores an account with no owner and no balance. It is not acceptable; lesson 06 adds Bean Validation to `OpenAccountRequest` so this request gets a `400` with a description of each problem.
:::

:::trap Jackson 3 is not com.fasterxml.jackson
Boot 4 uses Jackson 3, whose Maven group and packages are `tools.jackson` (`tools.jackson.databind.json.JsonMapper`), not Boot 3's `com.fasterxml.jackson.databind.ObjectMapper`. The annotations did not move: `dependency:tree` shows `tools.jackson.core:jackson-databind:3.1.7` beside `com.fasterxml.jackson.core:jackson-annotations:2.21`, so `@JsonProperty` is still imported from `com.fasterxml.jackson.annotation`. An `ObjectMapper` import copied from a Boot 3 answer does not compile here.
:::

## A test slice starts the web layer and nothing else

Lesson 03 tested the service with no Spring at all. A controller cannot be tested that way: its job is to be called by the `DispatcherServlet` with real HTTP semantics. Starting the whole application for that would start Tomcat and the real service with Alice and Bob in it. The check file `AccountControllerTest`, which arrived with this lesson, uses a **test slice** instead: a Spring context with only one layer in it. An excerpt, one of its four tests:

```java
@WebMvcTest(AccountController.class)
@Tag("lesson-04")
class AccountControllerTest {

  @Autowired MockMvcTester mvc;

  @MockitoBean AccountService accountService;

  @Test
  void getUnknownAccountIs404() {
    when(accountService.findAccount(42L)).thenReturn(Optional.empty());

    assertThat(mvc.get().uri("/api/accounts/42")).hasStatus(HttpStatus.NOT_FOUND);
  }
}
```

**`@WebMvcTest(AccountController.class)`** starts Spring MVC's machinery (the `DispatcherServlet`, Jackson, converters) and that one controller; services and repositories are not scanned. The controller's constructor still needs an `AccountService`, so **`@MockitoBean`** puts a Mockito mock in the context in its place, and each test scripts it with `when(…)`. **`MockMvcTester`** sends requests straight into the `DispatcherServlet` in memory, without a port, and its results plug into AssertJ's `assertThat`. The other three tests assert on JSON paths such as `$[1].ownerName` and never on Java classes, so they keep passing when lesson 25 swaps the records for generated ones. `@Autowired` on a test field is fine: JUnit creates test instances, so there is no constructor to inject into, and lesson 03's rule is about main code.

```diagram
{
  "figure": "4.5",
  "caption": "The full application builds every Ledger bean; the web slice builds the MVC layer and one controller, with a mock where the service would be.",
  "look": "Look at the crimson box on the right: the mock occupies exactly the slot the real service fills on the left. The repository and DemoDataLoader do not exist in the slice, so Alice and Bob are never seeded.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "infra", "label": "Spring MVC" },
    { "role": "backend", "label": "Ledger bean" },
    { "role": "build", "label": "Mockito mock" },
    { "box": "dashed", "label": "not created" }
  ],
  "left": { "title": "the app: spring-boot:run", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "Tomcat :8080", "role": "infra", "x": 0, "y": 0, "w": 230, "h": 32 },
    { "id": "ds", "label": "DispatcherServlet", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 },
    { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 0, "y": 88, "w": 230, "h": 32 },
    { "id": "s", "label": "AccountService", "role": "backend", "mono": true, "x": 0, "y": 132, "w": 230, "h": 32 },
    { "id": "r", "label": "repository, DemoDataLoader", "role": "backend", "x": 0, "y": 176, "w": 230, "h": 32 } ] } },
  "right": { "title": "the slice: @WebMvcTest", "spec": { "type": "boxes", "nodes": [
    { "id": "t", "label": "no port", "dashed": true, "x": 0, "y": 0, "w": 230, "h": 32 },
    { "id": "ds", "label": "DispatcherServlet", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 },
    { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 0, "y": 88, "w": 230, "h": 32 },
    { "id": "s", "label": "@MockitoBean AccountService", "role": "build", "mono": true, "accent": true, "x": 0, "y": 132, "w": 230, "h": 32 },
    { "id": "r", "label": "not scanned", "dashed": true, "x": 0, "y": 176, "w": 230, "h": 32 } ] } }
}
```

Boot 4 moved `@WebMvcTest` into its own module, so `ledger-app/pom.xml` needs one more test dependency, after `spring-boot-starter-test`:

```xml
    <!-- Boot 4 split the test slices into per-technology modules: @WebMvcTest lives here. -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc-test</artifactId>
      <scope>test</scope>
    </dependency>
```

:::docs https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html
"Often, `@WebMvcTest` is limited to a single controller and is used in combination with `@MockitoBean` to provide mock implementations for required collaborators. `@WebMvcTest` also auto-configures `MockMvc`. Mock MVC offers a powerful way to quickly test MVC controllers without needing to start a full HTTP server."
:::

:::yourturn Without the mock
Reason it out, or commit first and try it: (a) delete the `@MockitoBean AccountService accountService;` line from `AccountControllerTest` and run the lesson's tests. Does the slice start? (b) What happens if instead the webmvc-test starter is missing from the POM?

---

(a) No. The slice does not scan services, so the controller's constructor has nothing to receive: `Parameter 0 of constructor in dev.ledger.account.AccountController required a bean of type 'dev.ledger.account.AccountService' that could not be found.`, the same message as lesson 03's missing repository. (b) The test does not even compile: `package org.springframework.boot.webmvc.test.autoconfigure does not exist`. Both are real messages from this codebase. Revert with `git checkout -- apps/ledger-api/ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java apps/ledger-api/ledger-app/pom.xml`; the check file must end unedited.
:::

:::tryit Carol does not survive a restart
Start the app, `POST` Carol as in Worked example *What curl sees*, then `GET /api/accounts/3`. Stop the app with Ctrl+C, start it again and repeat the `GET`.

**Predict first.** Which statuses will the two `GET`s return? Will Alice still be id 1 after the restart?

**Where to look.** The status line of each `curl -i`. The first `GET` returns 200, the second 404; Alice is id 1 again because `DemoDataLoader` re-seeds an empty map. Phase 2 moves accounts into a database so Carol stays.
:::

## Your task

:::recipe
Work in `apps/ledger-api`. Do not edit `ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java`.

1. In `ledger-app/pom.xml`, add the `spring-boot-starter-webmvc-test` dependency after `spring-boot-starter-test`.
2. Create `ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java` and `AccountResponse.java` as listed. Both must be `record`s.
3. Create `ledger-app/src/main/java/dev/ledger/account/AccountController.java` as listed.
4. `./mvnw test -Dgroups=lesson-04` reports `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0`.
5. Start the app with `./mvnw -pl ledger-app spring-boot:run` and send the four requests from Worked example *What curl sees*.
6. Press **Check my work**, or run `npm run check -- 04 --repo practice`.
:::

Checked: `./mvnw test -Dgroups=lesson-04` → `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 1.163 s -- in dev.ledger.account.AccountControllerTest`.

:::answers
1. Spring MVC. Tomcat parsed the request; the `DispatcherServlet` matched `POST /api/accounts` to `AccountController.open`; Jackson read the body into an `OpenAccountRequest`; the controller called `openAccount("Carol", 25.00)` and wrapped the result in `ResponseEntity.created(location)`; Jackson wrote the `AccountResponse` as JSON with status 201.
2. The request record. `OpenAccountRequest` has only `ownerName` and `openingBalance`, so Jackson had nowhere to put `id` and `openedAt` and ignored them; the service assigned the next free id and stamped the clock's time.
3. A web slice. `@WebMvcTest(AccountController.class)` started the `DispatcherServlet`, Jackson and that controller only; `@MockitoBean` supplied a mock `AccountService`; `MockMvcTester` sent requests into the servlet in memory, so no port opened.

*Translate at the edge, decide in the middle, and test each where it lives.*
:::

## Takeaways

1. A `@RestController` maps HTTP onto Java: class and method mappings choose the method, `@PathVariable` and `@RequestBody` convert the input, `ResponseEntity` sets status and headers; business rules stay in the service.
2. Request and response records decide exactly what may cross the wire, so clients cannot set internal fields and the domain class can change without changing the JSON.
3. `@WebMvcTest` with `@MockitoBean` and `MockMvcTester` tests the web layer alone, without a port; in Boot 4 it needs `spring-boot-starter-webmvc-test`.

## Suggested reading

- [Spring Boot — Servlet web applications](https://docs.spring.io/spring-boot/reference/web/servlet.html): the `@RestController` example and the message converters Boot configures.
- [Annotated controllers](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html) and [Request mapping](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html): the shortcut annotations and class-level prefixes.
- [ResponseEntity](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html): status and headers alongside the body.
- [DispatcherServlet](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html): the front controller behind Figure 4.2.
- [Spring Boot — JSON](https://docs.spring.io/spring-boot/reference/features/json.html): Jackson 3 as the default and the `JsonMapper` bean.
- [Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html) and [Test modules](https://docs.spring.io/spring-boot/reference/testing/test-modules.html): `@WebMvcTest` and the module it lives in.
- [MockMvcTester](https://docs.spring.io/spring-framework/reference/testing/mockmvc/assertj.html) and [@MockitoBean](https://docs.spring.io/spring-framework/reference/testing/annotations/integration-spring/annotation-mockitobean.html): the test API used by the check file.
