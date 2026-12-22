---
id: "04"
slug: "04-rest-controllers"
title: "REST controllers: exposing accounts over HTTP"
phase: 1
minutes: 90
format: 3
concepts:
  - { name: "Spring Framework — Spring Web MVC", url: "https://docs.spring.io/spring-framework/reference/web/webmvc.html" }
  - { name: "Spring Framework — DispatcherServlet", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html" }
  - { name: "Spring Framework — Annotated controllers", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html" }
  - { name: "Spring Framework — Request mapping", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html" }
  - { name: "Spring Framework — ResponseEntity", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html" }
  - { name: "Spring Boot — Servlet web applications", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Spring Boot — Testing Spring Boot applications (@WebMvcTest)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountResponse.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java"
prereqs: ["03"]
figures: 7
deferred:
  - { what: "the fields of Spring's JSON error body, and replacing the empty 404 with a described one", where: "lesson 06" }
  - { what: "refusing an incomplete request (an account with no owner) before the officer sees it", where: "lesson 06" }
  - { what: "`<scope>test</scope>`: what a test-only dependency is", where: "lesson 08" }
  - { what: "money as a JSON string (`\"100.00\"`) instead of a JSON number", where: "lesson 50" }
  - { what: "the controller for transfers", where: "lesson 12" }
  - { what: "the browser side calling these endpoints", where: "lesson 17" }
  - { what: "generated request and response classes replacing the hand-written records", where: "lesson 25" }
---

After lesson 03, Ledger's server holds two accounts, Alice's (100.00) and Bob's (50.00). The manager has hired an archivist who keeps them in memory and an officer, `AccountService`, who can list them, find one and open a new one. But all of that is behind the glass. Ask the server for the accounts from outside and the answer is still lesson 01's "nothing here". This lesson puts the first window clerk behind the glass. By the end, three requests work from any terminal: list the accounts, show one account, and open a new one for Carol with 25.00. They are the same requests the Angular app will send from lesson 17 on.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "controller",
  "builtThrough": "04",
  "figure": "4.1",
  "caption": "This lesson builds the controller, the layer where an HTTP request stops being HTTP and becomes a Java method call.",
  "look": "Look at the two boxes directly around the crimson one: the request arrives from above as HTTP, and leaves downwards as a method call to the service from lesson 03. The repository is drawn dashed because the real one, backed by a database, comes in lesson 09; today a map in memory stands in for it."
}
```

Figure 4.1 is the path of one click from lesson 00. Everything above the controller is the outside world, which speaks HTTP. Everything below it is plain Java, which has never heard of HTTP. The controller is the one place where the two meet, and that is the whole job this lesson is about.

## The gap: the officer exists, nobody can reach him

Start the server as it stands after lesson 03 and ask for the accounts:

```terminal
$ curl -i localhost:8080/api/accounts
HTTP/1.1 404
Content-Type: application/json

{"timestamp":"2026-12-22T05:59:31.806Z","status":404,"error":"Not Found","path":"/api/accounts"}
```

(In this lesson's outputs the date and transfer-encoding headers are cut; they never matter here.) The log of the same run says "Seeded 2 demo accounts", so Alice and Bob exist. They are in the archivist's memory, the officer can fetch them, and still the answer is 404. Nothing is broken. Nobody has been given the job of taking a slip that says "GET /api/accounts" and asking the officer for the list.

Notice what the officer cannot do for you. `AccountService.listAccounts()` returns Java objects, a list of accounts. A request that arrives on port 8080 is text: a method, a path, some headers and perhaps a body.

Somebody has to read that text, decide which Java method it means, call it, and turn whatever comes back into text again. In lesson 00's branch that somebody is the **window clerk**, and in Spring the clerk is a class called a **controller**.

:::keyidea The controller translates; it does not decide
A controller turns an HTTP request into an ordinary Java method call on a service, and turns the result back into an HTTP response. It holds no bank rules. "Does the account exist?", "has Alice enough money?" belong to the officer; the clerk only copies slips into instructions and answers into reply slips.
:::

Why keep the rules out of the controller, when it would be shorter to put them there? Because the same rule will be needed by more than one door. The officer's method for opening an account is called today by the demo loader at start-up and, after this lesson, by the clerk. A rule written in the clerk would apply to one door only.

There is a second reason. Lesson 03's test of the officer ran with no web server at all; it could only do that because the officer knows nothing about HTTP.

## Who stands behind window 8080

Before writing the clerk, it helps to know who hands the slip to him, because those are the names you will see in logs and error messages.

Lesson 01 said that Tomcat holds port 8080 and that, with no clerk, every slip gets the reply "nothing here". That was a simplification. Behind the window there has been a second figure all along: a **sorter** with a rack of pigeonholes. Each pigeonhole is labelled with a kind of slip and the name of the clerk who handles it. The sorter takes each slip from the window, reads its kind, and drops it in the matching pigeonhole. Until today the rack was empty, so the sorter sent every slip back with "nothing here". That is the 404 you have been getting.

In Java terms there are three pieces, one inside the other.

**Tomcat** is the window. It holds the port, reads the raw HTTP text and turns it into a Java object that describes the request. It knows nothing about Ledger.

**A servlet** is the standard shape of the code Tomcat hands requests to. Java's web world agreed long ago on one interface, called `Servlet`, with roughly one method: "here is a request, here is an empty response, fill it in". Any web server that understands this interface can run any code written against it.

That is what lesson 01's log line "Starting Servlet engine: [Apache Tomcat/11.0.27]" meant: Tomcat starting its machinery for calling servlets. If you have used Python web servers, this is the role ASGI plays between uvicorn and FastAPI: a fixed agreement between the program that holds the port and the program that answers.

**The `DispatcherServlet`** is Spring's one servlet, the sorter. Spring Boot registers it with Tomcat at start-up, and every request to Ledger goes through it. It owns the rack: for each request it finds the controller method whose label matches, calls it, and writes what comes back into the response.

:::docs https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html
"Spring MVC, as many other web frameworks, is designed around the front controller pattern where a central `Servlet`, the `DispatcherServlet`, provides a shared algorithm for request processing, while actual work is performed by configurable delegate components."
:::

The documentation's "front controller" is the sorter, and its "delegate components" include your controllers. Two words in it need a sentence each.

**Spring MVC** is the part of Spring Framework that answers HTTP: the sorter and everything it uses. The starter you added in lesson 01, `spring-boot-starter-webmvc`, is named after it.

**MVC** stands for Model–View–Controller, an old way of dividing programs with a user interface: the model is the data, the view draws it, the controller takes the user's input and decides what happens. Spring's web part was first built for servers that send back finished HTML pages, so it has all three. Ledger's server has no view: the Angular app in the browser draws everything, and the server's answer is the data itself, as JSON. That is why our controllers are "REST controllers", which the next section explains. The name MVC stays; only the M and the C are in use.

```diagram
{
  "figure": "4.2",
  "type": "stack",
  "width": 520,
  "caption": "A request to Ledger passes through three layers before any of your code runs: Tomcat reads the text, the DispatcherServlet picks the method, and the controller calls the service.",
  "look": "Look at where HTTP stops: the arrows above the controller carry requests, and the arrow below it carries an ordinary method call. Below that line, nothing knows that a web server exists.",
  "legend": [
    { "role": "neutral", "label": "the client" },
    { "role": "infra", "label": "a library (Tomcat)" },
    { "role": "backend", "label": "Spring and your code" }
  ],
  "layers": [
    { "id": "client", "label": "curl or the browser", "role": "neutral" },
    { "id": "tomcat", "label": "Tomcat", "sub": "holds port 8080 · the servlet engine", "role": "infra" },
    { "id": "ds", "label": "DispatcherServlet", "sub": "Spring MVC's one servlet: the sorter", "role": "backend", "mono": true, "accent": true },
    { "id": "ctl", "label": "AccountController", "sub": "the window clerk: written in this lesson", "role": "backend", "mono": true },
    { "id": "svc", "label": "AccountService", "sub": "the officer, from lesson 03", "role": "backend", "mono": true }
  ],
  "arrows": [
    { "from": "client", "to": "tomcat", "label": "HTTP text" },
    { "from": "tomcat", "to": "ds", "label": "request object" },
    { "from": "ds", "to": "ctl", "label": "calls list()", "mono": true },
    { "from": "ctl", "to": "svc", "label": "listAccounts()", "mono": true }
  ]
}
```

You can watch the sorter arrive. The first time the server answers any request, three lines appear in its log, on a different line of work from start-up (`exec-1` instead of `main`: Tomcat handles each request on one of its own worker threads):

```terminal
INFO … [nio-8080-exec-1] o.a.c.c.C.[Tomcat].[localhost].[/] : Initializing Spring DispatcherServlet 'dispatcherServlet'
INFO … [nio-8080-exec-1] o.s.web.servlet.DispatcherServlet  : Initializing Servlet 'dispatcherServlet'
INFO … [nio-8080-exec-1] o.s.web.servlet.DispatcherServlet  : Completed initialization in 1 ms
```

These are the lines lesson 01 parked. The first is Tomcat saying it is starting a servlet; the other two are the `DispatcherServlet` setting up its rack. It does this once, lazily, on the first request, which is why the lines never appear in a run that receives no request.

:::trap A 404 from the server is not proof the server is idle
Since lesson 01 you have read every 404 as "nobody here handles this path". Until today that was true for every path; from now on it is not. After this lesson there are two different 404s. One means the sorter found no pigeonhole for the slip; the other means a clerk took the slip, asked the officer, and the officer had no such account. The next sections show both, and how to tell them apart.
:::

## The sorting rack: annotations that label a method

Here is the clerk in its smallest useful form: one class with one method, which answers `GET /api/accounts` with the list.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java (first version)
package dev.ledger.account;

import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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
}
```

Most of this is lesson 03. The constructor asks for an `AccountService`, so the manager hands the clerk the officer on the first day: constructor injection, exactly as `DemoDataLoader` received it. What is new is three annotations, and each one is a label on the rack.

**`@RestController`** on the class does two things. First, it is a stereotype like lesson 03's `@Service`: it pins up a job description, so component scanning finds the class and the manager hires one clerk and keeps him on the roster.

Second, it tells the sorter that every method of this class answers with data: whatever the method returns is written into the response body, as JSON. A plain `@Controller` would instead treat the return value as the name of an HTML page to draw, the V of MVC. Ledger never wants that.

**`@RequestMapping("/api/accounts")`** on the class is the start of every label in this clerk's pigeonholes. Every method below adds to it.

**`@GetMapping`** on the method finishes the label: this method takes GET requests to the class's path, /api/accounts, with nothing added. Its siblings are named the same way, one per HTTP method (`@PostMapping` is the one you will use next). When Spring starts, the sorter reads these labels from every controller on the roster and fills its rack.

If you have used FastAPI, you have written the same thing as `@app.get("/api/accounts")` on a function. Spring splits the path into a class part and a method part, so that a clerk's related requests share one prefix. The difference that matters is the one from lesson 01: these annotations are labels that the sorter reads, not decorators that run.

The method's one line is ordinary Java. The officer returns accounts, and the clerk turns each into an `AccountResponse` (next section) and collects the results into a list. In Python you would write it as a list comprehension, `[AccountResponse.from_(a) for a in service.list_accounts()]`.

In Java, `.stream().map(…).toList()` says the same thing: go through the accounts, convert each, collect a list. Inside it, `AccountResponse::from` names the conversion method without calling it, the way you can pass a function to Python's map.

:::jargon REST, resource
**REST** is a style for designing HTTP APIs, and almost every JSON API you will meet follows it loosely. Each kind of thing the server keeps is a **resource** with its own path, named by a plural noun (/api/accounts), and one item of it gets the path plus its id (/api/accounts/3). The HTTP method says what to do with it: GET reads, POST creates, PUT and PATCH change, DELETE removes. "REST controller" in Spring just means a controller that answers with data in this style rather than with pages.
:::

Ledger's account resource, when this lesson is done, has three entries on the rack:

| Request | Means | Java method | Answer when it works |
|---|---|---|---|
| `GET /api/accounts` | list all accounts | `list()` | 200 and a JSON array |
| `GET /api/accounts/{id}` | one account | `get(id)` | 200 and one JSON object |
| `POST /api/accounts` | open an account | `open(request)` | 201 and the new account |

```diagram
{
  "figure": "4.3",
  "type": "boxes",
  "width": 520,
  "caption": "The class label and the method labels combine into three entries on the sorter's rack, each ending at one Java method.",
  "look": "Look at the two GET entries: the same HTTP method reaches two different Java methods because the paths differ. The sorter matches on method and path together. The crimson entry is the only one that creates anything.",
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

With only the first version of the class in place (and the two records of the next section), the list already works:

```terminal
$ curl -i localhost:8080/api/accounts
HTTP/1.1 200
Content-Type: application/json
Content-Length: 172

[{"id":1,"ownerName":"Alice","balance":100.00,"openedAt":"2026-12-22T06:00:01.543815Z"},{"id":2,"ownerName":"Bob","balance":50.00,"openedAt":"2026-12-22T06:00:01.543829Z"}]
```

You wrote no code that produces status 200, the `Content-Type` header or a single bracket of JSON. A method that returns normally gets 200; the rest is the next section.

:::yourturn One pigeonhole, two paths
With only the first version of the controller running, predict the status and body of two requests:

```bash
curl -i localhost:8080/api/accounts/1
curl -i -X POST localhost:8080/api/accounts
```

(a) the first, (b) the second (`-X POST` makes curl send a POST instead of a GET). (c) Which piece answered each request, the sorter or the clerk?
---
(a) 404, with Spring's standard JSON body. On our run:

```terminal
{"timestamp":"…","status":404,"error":"Not Found","path":"/api/accounts/1"}
```

The rack has an entry for GET /api/accounts only; /api/accounts/1 is a different path, so no pigeonhole matches. (b) Not 404: the path does match an entry, but not for POST. The sorter answers 405 Method Not Allowed and adds a header, "Allow: GET", which lists the methods it does have for that path. (c) The sorter, both times. Your `list()` method ran for neither. A clerk only ever sees slips the rack sends him.
:::

## The reply slip: how a Java object becomes JSON

The picture for this step: the officer hands the clerk an answer written on an internal form, and the clerk copies it onto a reply slip in the bank's standard layout before passing it through the window. Two things are hidden in that sentence, the layout and the copying.

### The layout: a record that says what the outside may see

The officer returns `Account` objects, lesson 03's class. The clerk could hand them straight out. He does not, because the inside of the bank and the reply slip are different things that only happen to look alike today. `Account` will soon carry database markings (lesson 09) and a version number for safe updates (lesson 13); none of that belongs on a slip a customer reads. So the clerk copies only the fields the outside may see onto a separate class, `AccountResponse`:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountResponse.java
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

A **record** is a Java class that is declared by its fields alone. From the one line `record AccountResponse(…)`, Java writes the constructor, a method to read each field, and the usual equals, hashCode and toString, and it makes the fields unchangeable after construction. In Python it is a frozen dataclass. Records arrived in Java 16, so school Java may not have shown them.

One naming detail you will trip over: a record's read methods are named after the field, so it is `ownerName()`, not getOwnerName() as on `Account`.

`from` is the one place where the inside of the bank and the reply slip meet: give it an `Account`, get an `AccountResponse`. If `Account` changes later, this line is where you decide whether the outside sees the change. Classes like this one, made only to carry data across the boundary, are often called **DTOs** (data transfer objects); you will see that word in Spring examples and in assistants' answers.

### The copying: Jackson

The record is a layout; something still has to write the JSON text. That is **Jackson**, the JSON library the web starter brought in lesson 01 (Figure 1.4). When a REST controller's method returns an object, the sorter hands it to Jackson. Jackson reads the record's fields by name and writes one JSON field per record field, and the sorter labels the response as JSON (the Content-Type header).

Turning an object into text like this is called **serialisation**; the opposite direction, which opening an account needs, is deserialisation.

```diagram
{
  "figure": "4.4",
  "type": "stack",
  "width": 520,
  "caption": "On the way out, the officer's Account is copied onto the AccountResponse layout, and Jackson writes that record as JSON text.",
  "look": "Look at the middle layer: it is the only thing Jackson ever sees. Whatever is added to Account later reaches the wire only if someone adds it to AccountResponse and to the from line.",
  "legend": [
    { "role": "backend", "label": "Java objects in the server" },
    { "role": "neutral", "label": "text on the wire" }
  ],
  "layers": [
    { "id": "acct", "label": "Account", "sub": "the officer's object: inside the bank", "role": "backend", "mono": true },
    { "id": "resp", "label": "AccountResponse", "sub": "the reply-slip layout: four fields", "role": "backend", "mono": true, "accent": true },
    { "id": "json", "label": "{\"id\":1,\"ownerName\":\"Alice\",…}", "sub": "the response body", "role": "neutral", "mono": true }
  ],
  "arrows": [
    { "from": "acct", "to": "resp", "label": "AccountResponse.from(…)", "mono": true },
    { "from": "resp", "to": "json", "label": "Jackson writes JSON" }
  ]
}
```

Two details of Alice's JSON are worth one sentence each. The balance came out as 100.00, a JSON number that kept its two decimals; lesson 50 changes money on the wire to a string, "100.00", for reasons that belong there. The time came out as the standard ISO-8601 text form of a moment in time, which every browser can read.

:::tryit With your assistant: Jackson 2 versus Jackson 3
**Predict first.** Ask an assistant to "write a Spring Boot test that turns an AccountResponse into a JSON string". The answer will almost certainly use Jackson's main class, traditionally called `ObjectMapper`. Before reading it, decide: does an example written for Spring Boot 3 work unchanged in a Spring Boot 4 project?

**Where to look.** The import lines. Most examples on the web, and so most assistant answers, are for Spring Boot 3, which used Jackson 2, whose packages start com.fasterxml.jackson. Spring Boot 4 uses Jackson 3, whose packages start `tools.jackson`. An answer that imports `com.fasterxml.jackson.databind.ObjectMapper` will not compile here; ask for the Jackson 3 version (its main class is called JsonMapper). One exception, so the error does not surprise you: Jackson's annotations, such as @JsonProperty, kept their old package.
:::

## Reading input: a number from the path, a body from the slip

Two of the three rack entries need something from the request: `get` needs the id in the path, and `open` needs the owner's name and opening balance from the body. Here is the finished class, with both added.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java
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

### One account: a path variable, and choosing the status yourself

`@GetMapping("/{id}")` adds `/{id}` to the class's label, so this pigeonhole takes GET /api/accounts/1, /api/accounts/2 and so on. The braces mark a placeholder.

**`@PathVariable`** on the parameter `Long id` asks the sorter to cut that piece out of the path, convert the text "1" to the number 1, and pass it in. Without the annotation the sorter would not know where the parameter's value comes from.

The officer's `findAccount(id)` returns an `Optional<Account>`: Java's standard box that holds one account or nothing, where a Python function would return the account or `None`. Lesson 03's listing used it without comment. The clerk must answer differently in the two cases: 200 and the account if the box is full, 404 if it is empty.

A method that returns a plain object always gets 200, so here the clerk returns the whole reply slip instead of only its contents. **`ResponseEntity`** is that whole reply slip: a status code, headers and a body, built by the method. In the listing, ok makes a 200 with a body and notFound a 404 with no body.

The two lines in between are the Java way of "if the box holds an account, do this; otherwise do that". The map line says what to do with an account if there is one. The `account -> …` inside it is a lambda, Java's form of Python's `lambda account: …`. The orElseGet line says what to answer when the box is empty.

Here are the two 404s that the trap earlier promised:

```terminal
$ curl -i localhost:8080/api/accounts/42
HTTP/1.1 404
Content-Length: 0
```

| Request | Who answered | Status | Body |
|---|---|---|---|
| `GET /api/accounts/1` before `get` existed | the sorter: no pigeonhole | 404 | Spring's JSON: `"error":"Not Found","path":…` |
| `GET /api/accounts/42` now | the clerk: the officer has no account 42 | 404 | empty, `Content-Length: 0` |

An empty body is a poor answer: the client cannot tell "no such account" from "no such path". It is temporary. Lesson 06 replaces it with a JSON description of the problem, and explains the fields of Spring's error body while it is at it.

### Opening an account: a body, and 201 Created

To open an account, the client sends a POST whose body is JSON, for Carol `{"ownerName":"Carol","openingBalance":25.00}`. **`@RequestBody`** on the parameter asks the sorter to hand that body to Jackson and have it filled into the request record. This is the reply slip's twin: a record that says which fields a client may send.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/OpenAccountRequest.java
package dev.ledger.account;

import java.math.BigDecimal;

/** The JSON body a client sends to open an account. Validation arrives in lesson 06. */
public record OpenAccountRequest(String ownerName, BigDecimal openingBalance) {}
```

Jackson matches JSON fields to record fields by name: `ownerName` to `ownerName`, `openingBalance` to `openingBalance`. The clerk passes the two plain values to the officer, who opens the account and returns it with an id.

The answer is not a plain 200. HTTP has a code for "I made a new thing": **201 Created**. A 201 also carries a header, `Location`, that gives the address of the new thing, so the client knows where to find it later. The listing's last line builds exactly that: a 201, the location, and the new account as the body.

The line before it computes the location: it takes the address of the current request and appends the new id. Treat it as a fixed recipe ("the URL of the thing I just created") that you will copy, not write; ask your assistant or the Spring docs if you ever need a variation.

Here is Carol's account being opened. Take the curl command as given: it sends a POST with Carol's JSON as the body and a header saying that the body is JSON.

```terminal
$ curl -i -X POST localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{"ownerName":"Carol","openingBalance":25.00}'
HTTP/1.1 201
Location: http://localhost:8080/api/accounts/3
Content-Type: application/json

{"id":3,"ownerName":"Carol","balance":25.00,"openedAt":"2026-12-22T06:00:18.210836Z"}
```

Carol got id 3 because the archivist's counter had reached 2 with Bob. A `GET` on the `Location` address returns the same account.

```diagram
{
  "figure": "4.5",
  "type": "sequence",
  "width": 520,
  "caption": "One POST to open Carol's account crosses five parts of the server, and only the controller knows it was HTTP.",
  "look": "Look at message 4, the crimson one: the controller hands the service two plain Java values, a name and an amount, not a request. Everything to the right of that arrow would work the same if the call came from a test or from DemoDataLoader.",
  "legend": [
    { "role": "neutral", "label": "client" },
    { "role": "infra", "label": "Tomcat and Spring MVC" },
    { "role": "backend", "label": "Ledger's classes" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "curl", "label": "curl", "role": "neutral", "mono": true },
    { "id": "ds", "label": "Dispatcher", "sub": "Tomcat + MVC", "role": "infra" },
    { "id": "ctl", "label": "Controller", "role": "backend" },
    { "id": "svc", "label": "Service", "role": "backend" },
    { "id": "repo", "label": "Repository", "role": "backend" }
  ],
  "messages": [
    { "from": "curl", "to": "ds", "label": "POST + JSON", "mono": true, "step": 1 },
    { "from": "ds", "to": "ds", "label": "match, read JSON", "step": 2 },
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

:::worked Mallory picks her own id
A client posts `{"id":99,"ownerName":"Mallory","openingBalance":5,"openedAt":"2000-01-01T00:00:00Z"}` to `/api/accounts`. Will Mallory's account have id 99 and an opening date in the year 2000?

**Solution.** Follow each JSON field to the record that Jackson fills, `OpenAccountRequest`.

| JSON field | Is it a field of `OpenAccountRequest`? | What happened to it |
|---|---|---|
| `ownerName` | yes | passed to the officer |
| `openingBalance` | yes | passed to the officer |
| `id` | no | ignored by Jackson |
| `openedAt` | no | ignored by Jackson |

The officer assigned the next free id and stamped the clock's time. On our run, right after Carol: `201`, `Location: …/api/accounts/4`, body `{"id":4,"ownerName":"Mallory","balance":5,"openedAt":"2026-12-22T06:00:18.282040Z"}`. Had `open` taken an `Account` instead of the record, the client's `id` and `openedAt` would have had somewhere to land. With the record, they have nowhere to go. That is the second job of the request record: it is the list of what a customer is allowed to fill in.
:::

:::yourturn An empty slip
Predict the answer to `curl -i -X POST localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{}'`. Is it acceptable for a bank, and which layer should have refused it?
---
201 Created. On our run (the id depends on how many accounts you have opened):

```terminal
{"id":5,"ownerName":null,"balance":null,"openedAt":"2026-12-22T06:00:18.291483Z"}
```

Fields missing from the JSON become null in the record, nothing checks them, and the officer opens an account with no owner and no balance. It is not acceptable. In the branch picture, the clerk should refuse an incomplete slip at the window, before the officer ever sees it; lesson 06 adds exactly that check to the request record, and the request then gets a 400 with a description of each missing field.
:::

## What the sorter refuses before your code runs

Several kinds of bad request never reach `AccountController` at all. The sorter, or Jackson on its behalf, refuses them first and answers with a 4xx code. You did not write any of these answers, and that matters when you debug: if your method never ran, there is no point looking inside it.

These are the ones we sent to the finished server, with the line each one left in the server's log (shortened):

| Request | Status | The log says |
|---|---|---|
| `POST` with JSON but no `Content-Type` header | 415 Unsupported Media Type | `Content-Type 'application/x-www-form-urlencoded;charset=UTF-8' is not supported` |
| `POST` with JSON cut short, `{"ownerName":"Eve"` | 400 Bad Request | `JSON parse error: Unexpected end-of-input: expected close marker for Object` |
| `DELETE /api/accounts/1` | 405 Method Not Allowed, header `Allow: GET` | `Request method 'DELETE' is not supported` |
| `GET /api/accounts/abc` | 400 Bad Request | `Method parameter 'id': Failed to convert value of type 'java.lang.String' to required type 'java.lang.Long'; For input string: "abc"` |

Each of these log lines is a `WARN` that begins `Resolved [org.springframework…Exception: …]`, which means "Spring caught this problem and turned it into a 4xx reply". The response bodies are Spring's standard JSON error body, the same shape as the 404 from lesson 01.

```diagram
{
  "figure": "4.6",
  "type": "boxes",
  "width": 520,
  "caption": "Wrong content types, broken JSON, unknown methods and ids that are not numbers are refused by Spring MVC before AccountController is called.",
  "look": "Look at the controller box at the bottom: no arrow reaches it. Every 4xx here was produced by the framework, and the server's log names the reason in a WARN line.",
  "legend": [
    { "role": "frontend", "label": "the request" },
    { "role": "infra", "label": "Spring MVC" },
    { "role": "failure", "label": "refused" },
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
`-d` sends a body, but unless you say otherwise curl labels it `application/x-www-form-urlencoded`, the format of an HTML form. Leave out `-H 'Content-Type: application/json'` and Ledger answers 415, although the JSON itself was fine; the label on it was wrong. The sorter chooses how to read a body by its label, never by looking at it.
:::

:::worked Which layer said no?
Four requests went wrong for a teammate. For each, say whether the sorter (Spring MVC) or Ledger's own code produced the answer, and what to look at next.

- (a) 415 on a POST to /api/accounts.
- (b) 404 with an empty body (`Content-Length: 0`) on GET /api/accounts/7.
- (c) 404 with Spring's JSON body, whose path is /api/account.
- (d) 201, but the body says the owner is null.

**Solution.** Use the body and the log, not only the status.

| | Who answered | Why | Look at |
|---|---|---|---|
| (a) | the sorter | the body's label is not JSON | the request's `Content-Type` header |
| (b) | your clerk | the officer has no account 7 | which accounts exist (`GET /api/accounts`) |
| (c) | the sorter | no pigeonhole for `/api/account` (singular) | the client's URL: a typo |
| (d) | your code, wrongly | nothing checks the fields yet | the request body; the fix is lesson 06 |

Only (b) and (d) ran your method, and only (d) is a bug in the server.
:::

## Testing the clerk alone

The course checks your controller with a test that arrived when you started the lesson, `AccountControllerTest`. It is worth knowing what kind of test it is, because you will meet the same shape in lessons 05, 06 and 11, and because it is the shape an assistant will produce when you ask for "a controller test".

Lesson 03 tested the officer with no Spring at all: build an `AccountService` with a stand-in repository and call it. A clerk cannot be tested that way, because his job is to be called by the sorter with real HTTP rules: does `GET /api/accounts/42` reach `get`, does a missing account come out as 404, does `POST` produce a 201 with a `Location`. Starting the whole application for that would start Tomcat on a port and the real officer with Alice and Bob in memory.

The middle way is a rehearsal at a closed window. The sorter and the clerk are real; the officer behind them is a stand-in reading from a script; no window opens to the street. Spring calls this a **test slice**: a Spring container holding one layer of the application and nothing else.

```java apps/ledger-api/ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java (excerpt: one of four tests)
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

Read it in three bands, as you read the POM in lesson 02.

The top band sets the stage. **`@WebMvcTest(AccountController.class)`** starts a container with Spring MVC's parts (the sorter, Jackson) and this one controller; services and repositories are not hired. `@Tag("lesson-04")` is a label the course uses to pick this lesson's tests; it changes nothing about how the test runs.

The middle band casts the players. **`@MockitoBean`** on the `AccountService` field puts a stand-in officer on the roster, a Mockito mock like the stand-in repository in lesson 03's test, so the clerk's constructor still gets an officer.

The `mvc` field is the tool that pushes slips straight to the sorter in memory, with no port. `@Autowired` on a test field asks Spring to fill it in, which is fine in tests (lesson 03's rule against it is about the application's own classes).

The bottom band is one scene. `when(…).thenReturn(…)` gives the stand-in its script: asked for account 42, answer "nothing". Then the test sends `GET /api/accounts/42` and checks that the reply is 404. The other three tests do the same for the list, for account 1 and for Carol's `POST`, and they check only the JSON and the status, never Java classes, so they keep passing when lesson 25 replaces your records with generated ones.

```diagram
{
  "figure": "4.7",
  "type": "compare",
  "width": 520,
  "caption": "The running application hires every Ledger class; the web slice hires the MVC layer and one controller, with a stand-in where the officer would be.",
  "look": "Look at the crimson box on the right: the mock takes exactly the place the real AccountService has on the left. The repository and DemoDataLoader are not hired in the slice, so Alice and Bob never exist there; the test scripts every answer itself.",
  "legend": [
    { "role": "infra", "label": "Tomcat and Spring MVC" },
    { "role": "backend", "label": "Ledger class" },
    { "role": "build", "label": "Mockito stand-in" },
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
    { "id": "r", "label": "not created", "dashed": true, "x": 0, "y": 176, "w": 230, "h": 32 } ] } }
}
```

On the builder's machine the four tests ran in 1.16 seconds, against about a second for lesson 03's `@SpringBootTest` that starts the whole container. Today the gap is small; it grows with every lesson, and from lesson 09 the full container also starts a database.

The slice needs one more dependency in the POM of ledger-app. In Spring Boot 4 the test slices were split into one package per technology, and `@WebMvcTest` lives in its own starter, `spring-boot-starter-webmvc-test`.

It is marked as a test dependency, like lesson 02's test starter: needed for tests, never shipped in the jar. Lesson 08 explains these markings, called scopes, properly.

:::trap A broken test is not only the test's problem
After pressing Start lesson, the server will not start, even though you have not touched any server code. The usual run command stops with BUILD FAILURE and errors inside the new test file:

```terminal
[ERROR] …/AccountControllerTest.java:[15,58] package org.springframework.boot.webmvc.test.autoconfigure does not exist
[ERROR] …/AccountControllerTest.java:[27,13] cannot find symbol
[ERROR]   symbol: class AccountController
```

The reason is how `spring-boot:run` works: before starting the application it runs the build up to and including compiling the tests (the testCompile job from lesson 02's log; lesson 02 said "up to compiling", and the precise stopping point is the test-compile phase), and the new test mentions a starter and a class that do not exist yet. Add the dependency and create the controller, and the server starts again. A test that does not compile stops every Maven command that compiles tests.
:::

:::yourturn Without the stand-in
Reason it out, or try it and then revert: (a) If you delete the line `@MockitoBean AccountService accountService;` from the test, does the slice start? What does the error say? (b) If instead `spring-boot-starter-webmvc-test` is missing from the POM, at which Maven job does the build fail?
---
(a) No. The slice does not hire services, so nobody can give the clerk's constructor an officer. The real message:

```terminal
Parameter 0 of constructor in dev.ledger.account.AccountController required a bean of type 'dev.ledger.account.AccountService' that could not be found.
```

It is the same message lesson 03 showed for a missing archivist, because it is the same problem: a constructor the manager cannot fill. (b) At testCompile, with "package org.springframework.boot.webmvc.test.autoconfigure does not exist". The test cannot even be compiled, so no test runs. If you tried it, put both files back from `apps/ledger-api` (check files must end unedited):

```bash
git checkout -- ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java ledger-app/pom.xml
```
:::

:::tryit Carol does not survive a restart
Start the server, open Carol's account as above, then `curl -i localhost:8080/api/accounts/3`. Stop the server with Ctrl+C, start it again and repeat the `GET`.

**Predict first.** Which status does each `GET` return? After the restart, is Alice still account 1?

**Where to look.** The status line of each `curl -i`, and the `Seeded 2 demo accounts` line in the second start-up log. The first `GET` returns 200, the second 404 with an empty body (the clerk answered: the officer has no account 3). Alice is account 1 again because `DemoDataLoader` seeds an empty memory at every start. The archivist keeps the book in memory until lesson 09 gives him a database.
:::

## Your task

:::recipe Put the first window clerk behind the glass
Work in `practice/` with the IDE tab's terminal (lesson 00, "How you work in this course"). File paths below are relative to `apps/ledger-api`.

1. Start the lesson. Open the Build tab and press Start lesson in its Task tab. This adds the course's test, `ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java`; read it, never edit it. From now until step 4 is done, the server will not start (see the trap "A broken test is not only the test's problem").

2. Move into the server folder, where every command below runs:

   ```bash
   cd apps/ledger-api
   ```

3. Add the web test starter. In `ledger-app/pom.xml`, inside the dependencies block, after the closing tag of the test starter from lesson 02, add:

   ```xml apps/ledger-api/ledger-app/pom.xml (inside <dependencies>)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-webmvc-test</artifactId>
         <scope>test</scope>
       </dependency>
   ```

   This brings `@WebMvcTest`, which the new test uses.

4. Create the two records and the first version of the clerk, all three in the folder `ledger-app/src/main/java/dev/ledger/account/`, next to the officer's file:
   - `OpenAccountRequest.java` and `AccountResponse.java`, exactly as listed in this lesson. These are what a client may send and what it gets back.
   - `AccountController.java`, as in the listing headed "(first version)". This answers GET /api/accounts.

5. Run it. Start the server, and wait for the line saying the application started:

   ```bash
   ./mvnw -pl ledger-app spring-boot:run
   ```

   In a second terminal, ask for the list and for one account:

   ```bash
   curl -i localhost:8080/api/accounts
   curl -i localhost:8080/api/accounts/1
   ```

   Expect 200 with Alice and Bob as JSON for the first, and a 404 from the sorter, with Spring's JSON body, for the second. Stop the server with Ctrl+C.

6. Finish the clerk. Replace the content of `AccountController.java` with the complete listing from "Reading input" (it adds `get` and `open`, and their imports). This adds reading one account and opening a new one.

7. Run the tests. This compiles everything and runs every test of the server so far:

   ```bash
   ./mvnw test
   ```

   Expect "Tests run: 4, Failures: 0, Errors: 0, Skipped: 0" on the line that ends with `AccountControllerTest`, and BUILD SUCCESS at the end.

8. Try it by hand. Start the server again and, in the second terminal, open Carol's account and read it back:

   ```bash
   curl -i -X POST localhost:8080/api/accounts -H 'Content-Type: application/json' -d '{"ownerName":"Carol","openingBalance":25.00}'
   curl -i localhost:8080/api/accounts/3
   curl -i localhost:8080/api/accounts/42
   ```

   Expect 201 with a Location ending in /api/accounts/3, then 200 with Carol, then 404 with an empty body. Stop the server with Ctrl+C.

9. Check your work. Press **Check my work** at the top of the lesson. The checks run `AccountControllerTest` and read your files for the annotations, the two records and the test starter. (From a terminal: `npm run check -- 04` in the course folder, the folder that contains `practice/`.)
:::

## Takeaways

1. A request to Ledger reaches your code through three layers: Tomcat holds the port and reads the text, the `DispatcherServlet` (Spring MVC's one servlet) matches method and path against the labels on its rack, and a `@RestController` method turns the request into a plain call on a service, which holds the rules.
2. Records at the boundary decide what crosses: the request record lists what a client may fill in, the response record lists what it may see, and Jackson turns them into and out of JSON; `ResponseEntity` is how a method chooses its status and headers, such as 404 or 201 with a `Location`.
3. When a request fails, first ask who answered: the framework refuses wrong content types, broken JSON, unknown methods and unconvertible ids before your method runs (and logs a `Resolved […]` line), so a 4xx is a bug in your code only if your method actually ran.

## Suggested reading

- [Spring Framework — DispatcherServlet](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html): the first two paragraphs are the "sorter" of this lesson in the documentation's words; the rest is configuration you will not need.
- [Spring Framework — Annotated controllers](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html) and [Request mapping](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html): every labelling annotation and what it can match; a page to look things up in.
- [Spring Framework — ResponseEntity](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html): one short page on choosing status and headers.
- [Spring Boot — Servlet web applications](https://docs.spring.io/spring-boot/reference/web/servlet.html): what Spring Boot sets up for Spring MVC, including Jackson; read the opening example.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): find the section on auto-configured Spring MVC tests for `@WebMvcTest` and `@MockitoBean`.
