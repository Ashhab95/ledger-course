---
id: "30"
slug: "30-swagger-ui-springdoc"
title: "Swagger UI with springdoc and drift detection"
phase: 4
minutes: 80
format: 3
concepts:
  - { name: "springdoc-openapi — getting started and properties", url: "https://springdoc.org/" }
  - { name: "Spring Boot — Servlet web applications (static content)", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Maven Resources Plugin — copy resources", url: "https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html" }
  - { name: "Spring Boot — Testing Spring Boot applications (RANDOM_PORT, RestTestClient)", url: "https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-app/src/test/java/dev/ledger/ContractDriftTest.java"
prereqs: ["29", "28", "27"]
figures: 7
deferred:
  - { what: "who may call which operation in Swagger UI: the guard at the door lets the display copy through and checks everything else", where: "lesson 31" }
  - { what: "Maven filling in placeholders in copied files on purpose (resource filtering)", where: "lesson 45" }
---

After lesson 29, Ledger's contract is printed twice on every build, into Java for the window clerks and into TypeScript for the counter, and a contract change that either side does not follow stops that side's build. Two gaps remain. The contract is still a YAML file that only the print shops read: a teammate who wants to try a transfer has to read eleven kilobytes of it and build a `curl` command by hand. And one kind of drift slips past both compilers: an operation the contract promises that no clerk handles at all. This lesson puts a display copy of the form book at the window, a page in the browser where anyone can read every slip and push one through, and adds a test that compares what the running server actually answers with what the contract promises. Phase 4 ends here.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "spec",
  "builtThrough": "30",
  "figure": "30.1",
  "caption": "This lesson is about the contract itself: it now also travels into the server's jar, where people read it as a page and a test checks the running server against it.",
  "look": "Look at the crimson contract in the middle and its two printed copies below it. Every box of the contract's story is now built (only `apps/notifications`, lesson 40, is still dashed); what this lesson adds is a third use of the contract, inside `apps/ledger-api`, that the map does not draw as a box: a copy people read, and a test that reads it too."
}
```

Figure 30.1 is the workspace map, complete for the first time: nothing on it is dashed any more. The crimson box is the contract, the one file both printed sides come from. Today the server learns to serve that file, show it, and check itself against it.

## A display copy of the form book

Picture a bank branch where the printed slip forms are kept in a binder behind the glass. The clerks know every form; a customer, or a new member of staff, does not. A good branch keeps a display copy of the form book at the window: every slip, with what each field means and what the reply looks like, and a blank you can fill in and push through to see what happens.

For an HTTP API, that display copy is **Swagger UI**: a web page that reads an OpenAPI document and shows every operation as a row you can expand, with its fields, its possible replies and a *Try it out* button that sends a real request. It is the same page you will meet in front of almost every OpenAPI-described service.

Ledger gets it from a library called **springdoc-openapi** (springdoc for short). It is one dependency in `ledger-app`, and once it is on the list, the running server answers two new addresses with no code of yours:

- `/swagger-ui.html`, which forwards to the Swagger UI page;
- `/v3/api-docs`, an OpenAPI document that springdoc builds itself, at runtime, by looking at the controllers Spring registered.

springdoc's version is not on Spring Boot's tested version list (lesson 09), so the parent POM pins it once as a property, the way lesson 27 pinned the generator's version, and `ledger-app` names that property. Your task has the exact lines.

You can see both addresses answer. With the dependency added, start the server and ask:

```terminal
$ curl -si localhost:8080/swagger-ui.html | head -2
HTTP/1.1 302
Location: /swagger-ui/index.html
$ curl -s localhost:8080/v3/api-docs | head -c 120
{"openapi":"3.1.0","info":{"title":"OpenAPI definition","version":"v0"},"servers":[{"url":"http://localhost:8080",…
```

The first reply is a redirect (status `302`): "the page is at `/swagger-ui/index.html`", which the browser follows by itself. The second is the start of a JSON document. Look at it closely, because it is not the contract.

## Two descriptions of one server

The contract, `ledger-api.yaml`, says `openapi: 3.0.3` and is titled `Ledger API`. The document springdoc served says `3.1.0` and is titled `OpenAPI definition`. They are two different documents describing the same server, made in two different ways.

- **The contract** is written by people before the code, and is the promise. Lesson 26 wrote it.
- **The derived document** at `/v3/api-docs` is built by springdoc from the code that is running. springdoc, in its own words, "works by examining an application at runtime to infer API semantics": it walks the registered controllers, reads their paths, verbs and parameter types, and writes down what it finds.

The derived document is always in step with the code, but only with what the code shows on the outside. A library that reads method signatures and annotations cannot see a decision made inside a method body.

:::worked One deposit, three answers
What do the contract, `/v3/api-docs` and the running server each say about `POST /api/accounts/{id}/deposits`?

**Solution.** Side by side; the last column is a real deposit of `{"amount":"25.00"}` into Alice's account.

| | the contract | derived (`/v3/api-docs`) | the server, when called |
|---|---|---|---|
| group | `Accounts` | `account-controller` | — |
| summary | Deposit money into an account | none | — |
| success status | `201` | `200` | `HTTP/1.1 201` |
| error replies | `400`, `404`, as problem documents | none | `400`, `404` (lesson 07) |

The derived document says `200` for every one of the seven operations. The controller chooses `201` with `ResponseEntity.status(HttpStatus.CREATED)`, inside the method body, where springdoc cannot look; the error replies come from lesson 07's rejection desk, which no controller method mentions. The summaries are missing because lesson 27 told the print shop not to copy them into the Java. The contract is right; the reflection is incomplete.
:::

```diagram
{
  "figure": "30.2",
  "type": "compare",
  "width": 520,
  "caption": "The same deposit operation as the contract states it and as springdoc reconstructs it from the running controller: the path agrees, the details do not.",
  "look": "Look at the reply rows on the right. The 201 became 200 and the error replies vanished, because neither is visible in a Java method's signature.",
  "legend": [
    { "role": "build", "label": "stated in the contract" },
    { "role": "backend", "label": "derived from the code" },
    { "box": "dashed", "label": "missing" }
  ],
  "left": { "title": "ledger-api.yaml", "spec": { "type": "boxes",
    "nodes": [
      { "id": "p", "label": "POST …/{id}/deposits", "role": "build", "mono": true, "x": 0, "y": 0, "w": 220, "h": 34 },
      { "id": "t", "label": "group Accounts", "role": "build", "x": 0, "y": 46, "w": 220, "h": 30 },
      { "id": "r1", "label": "201 Transaction", "role": "build", "mono": true, "x": 0, "y": 88, "w": 220, "h": 30 },
      { "id": "r2", "label": "400 / 404 ProblemDetail", "role": "build", "mono": true, "x": 0, "y": 130, "w": 220, "h": 30 }
    ] } },
  "right": { "title": "/v3/api-docs", "spec": { "type": "boxes",
    "nodes": [
      { "id": "p", "label": "POST …/{id}/deposits", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 220, "h": 34 },
      { "id": "t", "label": "group account-controller", "role": "backend", "x": 0, "y": 46, "w": 220, "h": 30 },
      { "id": "r1", "label": "200 Transaction", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 88, "w": 220, "h": 30 },
      { "id": "r2", "label": "no error replies", "role": "backend", "dashed": true, "x": 0, "y": 130, "w": 220, "h": 30 }
    ] } }
}
```

So which one should the display copy show? People should read the promise, with its summaries, its `201` and its error replies. Ledger therefore points Swagger UI at the contract, with one setting in `application.yaml`:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (added)
springdoc:
  swagger-ui:
    url: /openapi/ledger-api.yaml     # show the contract, not the derived document
```

The derived document stays switched on, because it is reliable about one thing, and that thing is exactly what the last section of this lesson needs: the list of paths the running server really answers.

:::keyidea Show the promise, measure the reality
The contract is the promise; `/v3/api-docs` is a reflection of the running code, accurate about which doors exist and vague about what happens behind them. People read the promise, so Swagger UI shows the contract. A test compares the doors, so the drift test reads both.
:::

## Getting the contract into the jar

The setting above only names an address, `/openapi/ledger-api.yaml`. Something must answer it, and the contract lives in `libs/api-contract`, outside the server's Maven modules altogether.

Spring Boot already answers such addresses for any file in the right place. It serves the contents of a folder called `static` on the classpath (the folder of compiled classes and settings that the running server reads, `target/classes` during a build and the inside of the jar later) as plain files, with no controller: in the docs' words, "By default, Spring Boot serves static content from a directory called `/static` … in the classpath". A file at `static/openapi/ledger-api.yaml` on the classpath is served at `/openapi/ledger-api.yaml`. So the contract has to end up in `target/classes/static/openapi/` on every build.

The obvious way is to copy the YAML into `src/main/resources/static/openapi/` by hand and commit the copy. That gives Ledger two contracts. The print shops read one, Swagger UI shows the other, and the first edit made to only one of them is exactly the drift this phase was built to prevent.

```diagram
{
  "figure": "30.3",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A copy of the contract committed by hand is a second source of truth; a copy the build makes every time is not.",
  "look": "Look at panel (a): the print shops and Swagger UI read different files, and only discipline keeps them equal. In (b) the only file anyone edits is the one in `libs`, and the copy is made fresh on every build.",
  "legend": [
    { "role": "build", "label": "the contract and its readers" },
    { "role": "infra", "label": "files the build makes" },
    { "role": "failure", "label": "a second source of truth" },
    { "role": "frontend", "label": "browser" },
    { "line": "dashed", "label": "copied by hand, once" }
  ],
  "panels": [
    { "title": "(a) copied by hand into `src/main/resources`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "spec", "label": "libs/…/ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 10, "w": 190, "h": 40 },
        { "id": "gen", "label": "print shops", "role": "build", "x": 0, "y": 100, "w": 190, "h": 36 },
        { "id": "dup", "label": "src/…/static/openapi/…yaml", "role": "failure", "mono": true, "x": 290, "y": 10, "w": 230, "h": 40 },
        { "id": "ui", "label": "Swagger UI", "role": "frontend", "x": 290, "y": 100, "w": 230, "h": 36 }
      ],
      "edges": [
        { "from": "spec", "to": "gen", "label": "reads" },
        { "from": "spec", "to": "dup", "label": "cp (once)", "mono": true, "style": "dashed" },
        { "from": "dup", "to": "ui", "label": "reads" }
      ] } },
    { "title": "(b) copied by the build into `target/classes`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "spec", "label": "libs/…/ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 10, "w": 190, "h": 40 },
        { "id": "gen", "label": "print shops", "role": "build", "x": 0, "y": 100, "w": 190, "h": 36 },
        { "id": "tgt", "label": "target/classes/static/openapi/", "role": "infra", "mono": true, "x": 290, "y": 10, "w": 230, "h": 40 },
        { "id": "ui", "label": "Swagger UI", "role": "frontend", "x": 290, "y": 100, "w": 230, "h": 36 }
      ],
      "edges": [
        { "from": "spec", "to": "gen", "label": "reads" },
        { "from": "spec", "to": "tgt", "label": "every build", "style": "accent" },
        { "from": "tgt", "to": "ui", "label": "reads" }
      ] } }
  ]
}
```

So the build makes the copy. You already know the mechanism from lesson 27: a plugin's job, booked into a phase of the lifecycle with an `<execution>`. The plugin here is one that every build already uses. Maven's resources plugin is the worker that copies `src/main/resources` into `target/classes` on every build (the `resources:resources` line in every log since lesson 02). It has a second job, `copy-resources`, which copies any folder you name to any destination, and runs only where an execution books it. Your task books it into the phase `generate-resources`, which comes just before Maven's own resource copy, so the contract is on the classpath before anything is compiled, tested or packed:

```terminal
$ ./mvnw -pl ledger-app process-resources
[INFO] --- resources:3.5.0:copy-resources (copy-openapi-contract) @ ledger-app ---
[INFO] Copying 1 resource from ../../../libs/api-contract/openapi to target/classes/static/openapi
[INFO] --- resources:3.5.0:resources (default-resources) @ ledger-app ---
```

The first line is your booking at work: the execution's name, `copy-openapi-contract`, is what Maven prints. After `package`, the jar holds `BOOT-INF/classes/static/openapi/ledger-api.yaml`, 11,560 bytes, the very file the print shops read. The execution's XML (which folder, which file, where to) is in your task; it is the kind of block you copy or ask for, and the one thing to check in it is that the source folder is written from `${project.basedir}`, the module's own folder, for the reason lesson 27 gave for the generator's input: a bare relative path would be read from wherever Maven was started.

:::trap A copied file is not a filtered file
Maven can also fill in placeholders while it copies, a feature called filtering, and a copy-files block found online often switches it on. Leave it off for the contract: with Spring Boot's parent, any text between two `@` signs in the YAML would be treated as a placeholder, and the contract mentions annotations such as `@DecimalMin` in its comments. The file Swagger UI shows must be the file the print shops read, byte for byte; the lesson's check refuses filtering here. Lesson 45 turns filtering on deliberately, for settings files where filling in is the point.
:::

:::tryit The contract in a browser
After your task, start the server (`./mvnw -pl ledger-app spring-boot:run`) and open http://localhost:8080/swagger-ui.html.

**Predict first.** How many groups does the page show, and with which names? Expand `POST /api/accounts/{id}/deposits`, press *Try it out*, set `id` to `1` and the body to `{"amount":"25.00"}`, then *Execute*. Which status comes back, and is it among the documented replies? Then type `/v3/api-docs` into the box at the top of the page and press *Explore*: what changes?

**Where to look.** The group headings and the reply table under the operation. The contract's page shows four groups, `Bank`, `Accounts`, `Transactions` and `Transfers`, with the summaries from the YAML, and the server list reads `http://localhost:8080 - Local development`, from the contract's `servers`. The deposit answers `201` with `"balanceAfter":"125.00"`, a documented reply. After *Explore*, the title becomes `OpenAPI definition v0 OAS 3.1` and the groups become the four `…-controller` names, with no summaries: the derived document of Figure 30.2. Stop the server with Ctrl+C.
:::

## The drift the compilers cannot see

Now the second gap. Since lesson 28, every controller implements a printed interface, and every method of those interfaces is abstract. So adding an operation to an existing group of slips breaks the build at the clerk who signed that group's checklist. When we added `DELETE /api/accounts/{id}` (operationId `closeAccount`) under `Accounts`:

```terminal
$ ./mvnw -q -pl ledger-app -am compile
[ERROR] …/AccountController.java:[22,8] dev.ledger.account.AccountController is not abstract and does not
        override abstract method closeAccount(java.lang.Long) in dev.ledger.api.AccountsApi
```

A brand-new group is different. The print shop writes one checklist per group, so `GET /api/statements` under a new group `Statements` produces a new interface, `StatementsApi`, with an abstract `listStatements()`. No clerk has signed it, and an interface that nobody implements is perfectly legal Java. The build is green. The counter's printed client even gains a `StatementsService` whose calls will meet a 404, because Spring never registered anything at that path. The checklist exists; nobody stands behind that window.

```diagram
{
  "figure": "30.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "An operation added to an existing group breaks the build at the clerk who signed that group's checklist; an operation in a new group produces a checklist nobody signed, and the build stays green.",
  "look": "Look at panel (b): `StatementsApi` has no arrow from any controller, and that missing arrow is exactly what the compiler cannot see.",
  "legend": [
    { "role": "backend", "label": "server Java: printed, or your controllers" },
    { "role": "failure", "label": "build fails" },
    { "box": "dashed", "label": "does not exist" }
  ],
  "panels": [
    { "title": "(a) `DELETE /api/accounts/{id}` in Accounts", "spec": { "type": "boxes",
      "nodes": [
        { "id": "api", "label": "AccountsApi", "sub": "printed · + closeAccount(Long)", "role": "backend", "mono": true, "x": 0, "y": 10, "w": 200, "h": 44 },
        { "id": "ctl", "label": "AccountController", "sub": "does not override it", "role": "failure", "mono": true, "x": 320, "y": 10, "w": 200, "h": 44 }
      ],
      "edges": [ { "from": "ctl", "to": "api", "label": "implements", "style": "accent" } ] } },
    { "title": "(b) `GET /api/statements` in a new Statements group", "spec": { "type": "boxes",
      "nodes": [
        { "id": "api", "label": "StatementsApi", "sub": "printed · listStatements()", "role": "backend", "mono": true, "x": 0, "y": 10, "w": 200, "h": 44 },
        { "id": "ctl", "label": "StatementsController", "sub": "nobody wrote it", "role": "backend", "mono": true, "dashed": true, "x": 320, "y": 10, "w": 200, "h": 44 }
      ],
      "notes": [ { "x": 0, "y": 72, "w": 520, "text": "BUILD SUCCESS · /v3/api-docs has 6 paths · the contract has 7" } ] } }
  ]
}
```

What notices (b) is a comparison of two lists of paths. The contract's paths are the promise. The paths in `/v3/api-docs` are the doors Spring actually registered, which is the one thing the derived document gets exactly right. If every path in the contract is among the paths of the running server, no promised door is missing.

:::keyidea Promise ⊆ reality
The drift test asserts that the set of contract paths is a subset of the set of paths the running server answers. The compilers cover every operation in a group a clerk has signed; this test covers the rest. Together they mean that a path in `ledger-api.yaml` that no running code answers cannot pass the build.
:::

## The drift test, which you write

Every lesson so far gave you its tests complete, and you made them pass. This one gives you a skeleton. Start lesson adds two tests to `ledger-app`. `SwaggerUiTest` is complete: it asks the running server for the Swagger UI page, the contract file and `/v3/api-docs`, and expects each to answer `200`. `ContractDriftTest` is a skeleton whose only test method contains `fail("implement me")`; you write its body. The check runs it like any other test and also refuses the skeleton's text, so it cannot pass by being left alone.

Both tests need a real running server, not the rehearsal at a closed window that lesson 05's controller tests used (`@WebMvcTest`): static files and springdoc's addresses exist only when the whole application runs with its web server. Two annotations at the top of the test class, already in the skeleton, arrange that. `@SpringBootTest(webEnvironment = RANDOM_PORT)` starts the whole application on a free port for the test, and `@AutoConfigureRestTestClient` hands the test a `RestTestClient`, Spring Boot's HTTP client for tests, which sends its requests to that port. Treat both as the standard opening of a test that needs a live server; you will ask for them, not memorise them.

The test you write has three steps, and each is something you have done in Python: fetch a document, parse it, compare two sets.

```java apps/ledger-api/ledger-app/src/test/java/dev/ledger/ContractDriftTest.java (the fields and the test method)
@Autowired RestTestClient client;

@Autowired JsonMapper jsonMapper;                              // Jackson's JSON reader, a bean Spring Boot provides

@Test
void everyContractPathIsImplemented() {
  // 1. The promise: the contract, served from the jar, parsed as YAML.
  String yaml = client.get().uri("/openapi/ledger-api.yaml").exchange()
      .expectStatus().isOk()
      .returnResult(String.class).getResponseBody();
  Map<String, Object> contract = new Yaml().load(yaml);         // like Python's yaml.safe_load
  @SuppressWarnings("unchecked")
  Set<String> contractPaths = ((Map<String, Object>) contract.get("paths")).keySet();
  assertThat(contractPaths).as("the contract declares paths").isNotEmpty();

  // 2. The reality: the paths springdoc found in the running controllers.
  String json = client.get().uri("/v3/api-docs").exchange()
      .expectStatus().isOk()
      .returnResult(String.class).getResponseBody();
  JsonNode paths = jsonMapper.readTree(json).path("paths");
  Set<String> codePaths = new java.util.TreeSet<>();
  paths.propertyNames().forEach(codePaths::add);                // the keys of the "paths" object

  // 3. Promise ⊆ reality.
  assertThat(codePaths).as("paths the running code exposes").containsAll(contractPaths);
}
```

Read it as the Python you would write. Step 1 is `requests.get(...)`, then `yaml.safe_load`, then `contract["paths"].keys()`; `Yaml` is SnakeYAML, the library Spring Boot already uses to read `application.yaml`. Step 2 is `json.loads(...)["paths"].keys()`, with Jackson, the JSON library behind every reply slip since lesson 05. Step 3 is `assert contract_paths <= code_paths`, in AssertJ's words (lesson 02). The cast with `@SuppressWarnings` is Java's way of saying "trust me, this map holds a map"; it is boilerplate. The `isNotEmpty()` line keeps the test honest: an empty contract would make "every contract path is present" true of nothing at all.

```diagram
{
  "figure": "30.5",
  "type": "sequence",
  "width": 520,
  "caption": "The drift test starts the whole server on a free port, asks it for both documents over real HTTP, and compares their sets of paths.",
  "look": "Look at message 3: springdoc builds its document on request, from the controllers registered in that running server, so the test sees exactly the doors a client would find.",
  "legend": [
    { "role": "build", "label": "the test" },
    { "role": "backend", "label": "the server on a random port" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "test", "label": "ContractDriftTest", "role": "build", "mono": true },
    { "id": "tomcat", "label": "Tomcat", "sub": "random port", "role": "backend" },
    { "id": "doc", "label": "springdoc", "role": "backend" }
  ],
  "messages": [
    { "from": "test", "to": "tomcat", "label": "GET /openapi/ledger-api.yaml", "mono": true, "step": 1 },
    { "from": "tomcat", "to": "test", "label": "200 · YAML", "style": "dashed" },
    { "from": "test", "to": "doc", "label": "GET /v3/api-docs", "mono": true, "step": 2 },
    { "from": "doc", "to": "doc", "label": "inspect controllers", "step": 3 },
    { "from": "doc", "to": "test", "label": "200 · derived JSON", "style": "dashed" },
    { "from": "test", "to": "test", "label": "containsAll?", "mono": true, "style": "accent", "step": 4 }
  ],
  "notes": [ { "over": ["test", "doc"], "after": 5, "text": "today 6 ⊆ 6, green; with /api/statements, 7 ⊄ 6, red" } ]
}
```

:::worked The drift test catches the missing clerk
With the task done, add the `GET /api/statements` operation of Figure 30.4(b) to the contract and run `./mvnw -q -B test -Dgroups=lesson-30`. What happens at each step, and what does the failure say?

**Solution.**

| Step | What happens | Result |
|---|---|---|
| print (lesson 27) | `StatementsApi.java` printed next to `AccountsApi.java` | 5 interfaces |
| compile | no class implements `StatementsApi`; that is legal | success |
| copy (this lesson) | the edited YAML copied into `static/openapi` | 7 contract paths |
| test, step 2 | springdoc finds the four controllers | 6 server paths |
| test, step 3 | `containsAll` | fails |

When we ran it, `SwaggerUiTest` passed 3 of 3 and `ContractDriftTest` failed with `[paths the running code exposes] Expecting TreeSet: ["/api/accounts", "/api/accounts/{id}", "/api/accounts/{id}/deposits", "/api/accounts/{id}/transactions", "/api/bank", "/api/transfers"] to contain: [...] but could not find the following element(s): ["/api/statements"]`. The `as(...)` description is the first thing in the message, which is why it is worth writing. Revert with `git checkout -- libs/api-contract`; the next build stops printing `StatementsApi`, and the next client print run stops writing `statements.service.ts`.
:::

:::yourturn The other direction
A teammate adds `@GetMapping("/api/debug")` to `BankController`: a hand-written door that is not in the contract. (a) Does `ContractDriftTest` fail? (b) Does the compiler complain? (c) What one-line change to the assertion would catch it, and what would that cost Ledger later?
---
(a) No. `/api/debug` appears in `/v3/api-docs`, so the server's set gains an element; `containsAll(contractPaths)` only checks that nothing promised is missing. (b) No: adding a method to a class that implements an interface is always legal. (c) Assert that the two sets are equal: `assertThat(codePaths).containsExactlyInAnyOrderElementsOf(contractPaths)`. The cost is that every door must then be in the contract, including ones that are deliberately not part of the public API. Ledger keeps the subset check, because the dangerous drift is the promised door that answers 404 in front of a printed client. (Reasoned from the test's logic, not run.)
:::

:::yourturn Read the start state
Before you change anything, run `./mvnw -q -B test -Dgroups=lesson-30` at the lesson's start. Predict how many of the four tests fail, and with which messages.
---
All four. The three `SwaggerUiTest` methods each fail with `Status expected:<200 OK> but was:<404 NOT_FOUND>`: without springdoc there is no Swagger UI page and no `/v3/api-docs`, and without the copy there is no `/openapi/ledger-api.yaml`. `ContractDriftTest` fails with `java.lang.AssertionError: implement me`, the skeleton's own message. Those are the results we got.
:::

## Phase 4, joined up

Step back and look at what the contract now does, because this is the answer to "how do Spring, OpenAPI and Angular come together":

| The contract … | made by | lesson |
|---|---|---|
| is printed as Java checklists and slips, which the clerks sign | Maven and the `spring` generator | 27, 28 |
| is printed as TypeScript slip pads, which the counter's adapters use | Nx and the `typescript-angular` generator | 29 |
| travels inside the jar and is shown to people at `/swagger-ui.html` | Maven's resources plugin, springdoc, Swagger UI | 30 |
| is compared with the running server's doors on every test run | `ContractDriftTest` | 30 |

```diagram
{
  "figure": "30.6",
  "caption": "The server now carries two descriptions of itself: the contract it was printed from, copied into the jar for people, and the document springdoc derives from the running controllers; the drift test is where the two meet.",
  "look": "Look at the two arrows into `ContractDriftTest`. One comes from the file the print shops read, the other from what Spring actually registered; the test is the only place the promise and the reality are compared.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "the contract and the test" },
    { "role": "infra", "label": "made by the build" },
    { "role": "backend", "label": "the running server" },
    { "role": "frontend", "label": "browser" },
    { "line": "dashed", "label": "printed from" }
  ],
  "nodes": [
    { "id": "spec", "label": "ledger-api.yaml", "sub": "libs/api-contract", "role": "build", "mono": true, "x": 0, "y": 0, "w": 132, "h": 44 },
    { "id": "copy", "label": "static/openapi/", "sub": "in the jar", "role": "infra", "mono": true, "x": 196, "y": 0, "w": 128, "h": 44 },
    { "id": "ui", "label": "Swagger UI", "sub": "/swagger-ui.html", "role": "frontend", "x": 392, "y": 0, "w": 128, "h": 44 },
    { "id": "ctl", "label": "controllers", "sub": "implement *Api", "role": "backend", "x": 0, "y": 150, "w": 128, "h": 44 },
    { "id": "docs", "label": "/v3/api-docs", "sub": "springdoc", "role": "backend", "mono": true, "x": 196, "y": 150, "w": 128, "h": 44 },
    { "id": "drift", "label": "ContractDriftTest", "sub": "contract ⊆ code?", "role": "build", "mono": true, "accent": true, "x": 392, "y": 150, "w": 128, "h": 44 }
  ],
  "edges": [
    { "from": "spec", "to": "copy", "label": "copied" },
    { "from": "copy", "to": "ui", "label": "loads" },
    { "from": "spec", "to": "ctl", "label": "printed, L27", "style": "dashed" },
    { "from": "ctl", "to": "docs", "label": "read by" },
    { "from": "docs", "to": "drift", "label": "paths" },
    { "from": "copy", "to": "drift", "label": "paths", "via": [ { "x": 290, "y": 100 }, { "x": 456, "y": 100 } ] }
  ]
}
```

That table answers the question from the contract's side. To draw the whole picture from memory, add the two other things you know: which tool runs what, and what is left when the application runs.

```diagram
{
  "figure": "30.7",
  "type": "boxes",
  "width": 520,
  "caption": "Spring, OpenAPI and Angular in one repository: at build time one contract is printed twice, by Maven and by Nx; at run time only the Angular bundle and the Spring server remain, talking JSON.",
  "look": "Look at the bottom row: neither the contract nor either generator is there. They do their work before anything runs, and what reaches the browser and the server is code that was printed to agree.",
  "legend": [
    {
      "role": "build",
      "label": "the contract and the build tools"
    },
    {
      "role": "frontend",
      "label": "Angular, printed or yours"
    },
    {
      "role": "backend",
      "label": "Spring, printed or yours"
    },
    {
      "line": "dashed",
      "label": "prints"
    }
  ],
  "groups": [
    {
      "label": "one git repository (the Nx workspace)",
      "nodes": [
        "nx",
        "yaml",
        "mvn",
        "ts",
        "java",
        "web",
        "app"
      ]
    }
  ],
  "nodes": [
    {
      "id": "nx",
      "label": "Nx",
      "sub": "runs all targets",
      "role": "build",
      "x": 12,
      "y": 30,
      "w": 120,
      "h": 44
    },
    {
      "id": "yaml",
      "label": "ledger-api.yaml",
      "sub": "libs/api-contract",
      "role": "build",
      "mono": true,
      "accent": true,
      "x": 200,
      "y": 30,
      "w": 120,
      "h": 44
    },
    {
      "id": "mvn",
      "label": "Maven",
      "sub": "apps/ledger-api",
      "role": "build",
      "x": 388,
      "y": 30,
      "w": 120,
      "h": 44
    },
    {
      "id": "ts",
      "label": "libs/api-client",
      "sub": "printed TypeScript",
      "role": "frontend",
      "mono": true,
      "x": 12,
      "y": 130,
      "w": 120,
      "h": 44
    },
    {
      "id": "java",
      "label": "ledger-contract",
      "sub": "printed Java",
      "role": "backend",
      "mono": true,
      "x": 388,
      "y": 130,
      "w": 120,
      "h": 44
    },
    {
      "id": "web",
      "label": "apps/ledger-web",
      "sub": "your Angular code",
      "role": "frontend",
      "mono": true,
      "x": 12,
      "y": 230,
      "w": 120,
      "h": 44
    },
    {
      "id": "app",
      "label": "ledger-app",
      "sub": "your controllers",
      "role": "backend",
      "mono": true,
      "x": 388,
      "y": 230,
      "w": 120,
      "h": 44
    },
    {
      "id": "br",
      "label": "browser",
      "sub": "page from :4200",
      "role": "frontend",
      "x": 12,
      "y": 350,
      "w": 120,
      "h": 44
    },
    {
      "id": "srv",
      "label": "Spring Boot",
      "sub": "server on :8080",
      "role": "backend",
      "x": 388,
      "y": 350,
      "w": 120,
      "h": 44
    }
  ],
  "edges": [
    {
      "from": "yaml",
      "to": "nx",
      "label": "input"
    },
    {
      "from": "yaml",
      "to": "mvn",
      "label": "input"
    },
    {
      "from": "nx",
      "to": "ts",
      "label": "generate",
      "style": "dashed"
    },
    {
      "from": "mvn",
      "to": "java",
      "label": "generate-sources",
      "style": "dashed"
    },
    {
      "from": "web",
      "to": "ts",
      "label": "imports",
      "style": "muted"
    },
    {
      "from": "app",
      "to": "java",
      "label": "implements",
      "style": "muted"
    },
    {
      "from": "web",
      "to": "br",
      "label": "built into"
    },
    {
      "from": "app",
      "to": "srv",
      "label": "packed into"
    },
    {
      "from": "br",
      "to": "srv",
      "label": "JSON via /api proxy",
      "dir": "both"
    }
  ],
  "notes": [
    {
      "x": 180,
      "y": 300,
      "text": "build time ↑ · run time ↓"
    }
  ]
}
```

Read Figure 30.7 in three bands.

**The repository** holds everything: the contract in `libs/`, the Angular app and the server in `apps/`. Nx keeps a job sheet for every project in it and runs the TypeScript print run before each build, serve and test of the app (lesson 29); Maven builds the server's three modules and runs the Java print run in `generate-sources` (lesson 27). Nx can start Maven too (lesson 20's `nx serve ledger-api`), but the Java print run belongs to Maven's build, so it happens however Maven was started.

**Build time** is the upper half: one file, two print runs, and each side's hand-written code built against what was printed, so a disagreement stops a compiler.

**Run time** is the bottom row: the browser runs the bundle that Angular's builder made, the server runs the jar that Maven packed, and during development the dev server's proxy forwards `/api` from port 4200 to port 8080 (lesson 20). The YAML itself reaches run time only as the display copy and the drift test of this lesson.

One file, four uses, and each use is checked by a build or a test. Phase 5 puts a guard at the door that this display copy now advertises: lesson 31 decides who may call which operation, and lets the display copy itself through to anyone.

## Your task

:::recipe Show the contract and test the server against it
Work in `practice/`, in the IDE tab's terminal, in the server folder `apps/ledger-api`.

1. Start the lesson (Build tab → Start lesson). This adds `ledger-app/src/test/java/dev/ledger/SwaggerUiTest.java` and the skeleton `ContractDriftTest.java` in the same folder.

2. Run `./mvnw -q -B test -Dgroups=lesson-30` (runs only this lesson's tests). Expect four failures: three `404 NOT_FOUND`, one `implement me`.

3. In the parent `pom.xml`, inside `<properties>`, after the `openapi-generator.version` line, pin springdoc:

   ```xml apps/ledger-api/pom.xml (inside <properties>)
       <!-- springdoc is not in Boot's BOM either. 3.x is the Spring Boot 4 line. -->
       <springdoc.version>3.2.0</springdoc.version>
   ```

4. In `ledger-app/pom.xml`, inside `<dependencies>`, add springdoc:

   ```xml apps/ledger-api/ledger-app/pom.xml (inside <dependencies>)
       <!-- springdoc: /v3/api-docs from the running controllers, and Swagger UI at /swagger-ui.html. -->
       <dependency>
         <groupId>org.springdoc</groupId>
         <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
         <version>${springdoc.version}</version>
       </dependency>
   ```

5. In `ledger-app/pom.xml`, inside `<build><plugins>`, before the Spring Boot plugin, book the copy of the contract. Do not create `src/main/resources/static/openapi/`; the check fails if a hand-made copy exists.

   ```xml apps/ledger-api/ledger-app/pom.xml (inside <build><plugins>)
         <!-- Copy the contract into target/classes/static/openapi during generate-resources: served at /openapi/. -->
         <plugin>
           <groupId>org.apache.maven.plugins</groupId>
           <artifactId>maven-resources-plugin</artifactId>
           <executions>
             <execution>
               <id>copy-openapi-contract</id>
               <phase>generate-resources</phase>
               <goals>
                 <goal>copy-resources</goal>
               </goals>
               <configuration>
                 <outputDirectory>${project.build.outputDirectory}/static/openapi</outputDirectory>
                 <resources>
                   <resource>
                     <directory>${project.basedir}/../../../libs/api-contract/openapi</directory>
                     <includes>
                       <include>ledger-api.yaml</include>
                     </includes>
                   </resource>
                 </resources>
               </configuration>
             </execution>
           </executions>
         </plugin>
   ```

6. In `ledger-app/src/main/resources/application.yaml`, after the `server:` block, add the `springdoc:` block shown in "Two descriptions of one server". Do not switch `/v3/api-docs` off.

7. In `ledger-app/src/test/java/dev/ledger/ContractDriftTest.java`, add the `jsonMapper` field and replace the body of `everyContractPathIsImplemented` with the listing in "The drift test, which you write". Then fix the imports: delete `import static org.assertj.core.api.Assertions.fail;` and add

   ```java apps/ledger-api/ledger-app/src/test/java/dev/ledger/ContractDriftTest.java (imports)
   import static org.assertj.core.api.Assertions.assertThat;

   import java.util.Map;
   import java.util.Set;
   import org.yaml.snakeyaml.Yaml;
   import tools.jackson.databind.JsonNode;
   import tools.jackson.databind.json.JsonMapper;
   ```

8. Run step 2's command again. Expect `Tests run: 4, Failures: 0` across the two test classes and `BUILD SUCCESS`.

9. Try the page as the Try-it box describes.

10. Press **Check my work** (or, from the course folder, `npm run check -- 30`). The checks run the four tests, then read your POMs (springdoc pinned through the parent property, the copy booked into a phase, no filtering, no hand-made copy), `application.yaml` (the UI names the contract, `/v3/api-docs` still on) and `ContractDriftTest` (reads both documents, no longer the skeleton).
:::

## Takeaways

1. springdoc adds Swagger UI, a display copy of the form book where anyone can read every operation and try it, and `/v3/api-docs`, a document derived from the running controllers that is exact about paths and incomplete about statuses, errors and summaries; so Swagger UI is pointed at the contract.
2. Spring Boot serves files under `static` on the classpath as they are, and a resources-plugin execution booked into `generate-resources` copies the contract there on every build, so the jar carries the very file the print shops read and there is never a second copy to drift.
3. The compilers catch drift in any group of operations a clerk has signed; `ContractDriftTest`, the one test you write yourself, catches the rest by asserting that every contract path is among the paths the running server answers.

## Suggested reading

- [springdoc-openapi](https://springdoc.org/): "Getting Started" for the dependency and the two default addresses; the properties table is lookup (`springdoc.swagger-ui.url` is the one Ledger sets). The site documents the latest release; Ledger pins 3.2.0.
- [Spring Boot — Servlet web applications](https://docs.spring.io/spring-boot/reference/web/servlet.html): the "Static Content" section, the rule that serves `/openapi/ledger-api.yaml` without a controller.
- [Maven Resources Plugin — copying resources](https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html): the `copy-resources` execution this lesson books; one page.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): starting the whole server on a random port and the `RestTestClient` example both of this lesson's tests follow; read that section only.
