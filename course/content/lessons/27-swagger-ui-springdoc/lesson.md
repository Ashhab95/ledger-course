---
id: "27"
slug: "27-swagger-ui-springdoc"
title: "Swagger UI with springdoc and drift detection"
phase: 4
minutes: 60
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
prereqs: ["26", "24"]
figures: 6
---

:::questions
1. **Two documents, one API.** After this lesson the server answers both `/openapi/ledger-api.yaml` (11,560 bytes) and `/v3/api-docs` (5,606 bytes). The second says that a deposit answers `200`. A real deposit of 25.00 into Alice's account answers `201`. Which document is wrong, and why keep both?
2. **One edit compiles, one does not.** Add `DELETE /api/accounts/{id}` to the contract under the `Accounts` tag and `./mvnw compile` fails. Add `GET /api/statements` under a new `Statements` tag and the build is green. Why the difference, and what notices the second one?
3. **A file that is not in `src`.** The packaged jar contains `BOOT-INF/classes/static/openapi/ledger-api.yaml`, yet `src/main/resources` has no such file. Who put it there, and at which moment of the build?

*Write a guess for each before you read on. The first answer is a reflection that cannot see everything. The second is a class nobody wrote. The third is a plugin execution you add yourself.*
:::

Lesson 26 finished the contract-first loop: `libs/api-contract/openapi/ledger-api.yaml` generates the Spring interfaces that `AccountController` and its three siblings implement, and the Angular client that the accounts page calls. Two gaps remain. The contract is read by two generators and by nobody else: a teammate who wants to try `POST /api/transfers` must read 11 KB of YAML and assemble a `curl` by hand. And nothing checks that the running server actually serves every path the contract lists. This lesson closes both. By the end, `http://localhost:8080/swagger-ui.html` shows the contract as a page you can click through and call, the contract travels inside the jar, and a test called `ContractDriftTest` goes red when a contract path has no implementation. The example carried through is one operation: Alice's deposit, `POST /api/accounts/{id}/deposits`.

```diagram
{
  "figure": "27.1",
  "caption": "After this lesson the server publishes two descriptions of itself: the contract it was built from, and the one springdoc derives from the running controllers; a test compares them.",
  "look": "Look at the two arrows into `ContractDriftTest`. One comes from the file the generators read, the other from what Spring actually registered; the test is the only place the two meet.",
  "type": "boxes",
  "width": 520,
  "height": 214,
  "legend": [
    { "role": "build", "label": "contract and tooling" },
    { "role": "infra", "label": "file inside the jar" },
    { "role": "backend", "label": "running Spring app" },
    { "role": "frontend", "label": "browser" },
    { "line": "dashed", "label": "generated code" }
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
    { "from": "spec", "to": "ctl", "label": "generates, L24", "style": "dashed" },
    { "from": "ctl", "to": "docs", "label": "read by" },
    { "from": "docs", "to": "drift", "label": "paths" },
    { "from": "copy", "to": "drift", "label": "paths", "via": [ { "x": 290, "y": 100 }, { "x": 456, "y": 100 } ] }
  ]
}
```

## A library that describes the code from the outside

**springdoc-openapi** is a library that, in its own words, "works by examining an application at runtime to infer API semantics". It walks the controllers Spring registered, reads their mappings and parameter types, and builds an OpenAPI document that it serves at **`/v3/api-docs`**. Its `-ui` starter also bundles **Swagger UI**, a JavaScript page that renders any OpenAPI document as a list of operations with forms to call them, at **`/swagger-ui.html`**.

Spring Boot's BOM, which lesson 08 used to manage versions, does not manage springdoc. So the version is pinned once, as a property in the parent POM, exactly as lesson 24 pinned `openapi-generator.version`:

```xml
<!-- apps/ledger-api/pom.xml, inside <properties> -->
<!-- springdoc is not in Boot's BOM either. 3.x is the Spring Boot 4 line. -->
<springdoc.version>3.2.0</springdoc.version>

<!-- apps/ledger-api/ledger-app/pom.xml, inside <dependencies> -->
<dependency>
  <groupId>org.springdoc</groupId>
  <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
  <version>${springdoc.version}</version>
</dependency>
```

Nothing else is needed for both endpoints to exist. Start the backend and ask:

```text
$ curl -si localhost:8080/swagger-ui.html | head -2
HTTP/1.1 302
Location: /swagger-ui/index.html
$ curl -s localhost:8080/v3/api-docs | head -c 120
{"openapi":"3.1.0","info":{"title":"OpenAPI definition","version":"v0"},"servers":[{"url":"http://localhost:8080",…
```

The startup log also prints two warnings: `SpringDoc /v3/api-docs endpoint is enabled by default. To disable it in production, set the property 'springdoc.api-docs.enabled=false'`, and the same for `/swagger-ui.html`. Ledger keeps both on: the contract is public anyway, and lesson 28 decides who may call what.

## What the code says about itself is not the contract

Look again at the first line of that JSON. The contract is `openapi: 3.0.3` titled `Ledger API`; this document is 3.1.0 titled `OpenAPI definition`. Its tags are class names (`account-controller`, …) and it has no summaries: lesson 24 generated the interfaces with `documentationProvider=none`, so no annotation carries the contract's summaries into the code.

:::worked One deposit, three answers
What do the contract, `/v3/api-docs` and the running server each say about `POST /api/accounts/{id}/deposits`?

**Solution.** Read the three side by side. The contract is the YAML; the derived document came from `curl -s localhost:8080/v3/api-docs`; the last column is a real deposit of `{"amount":"25.00"}` into account 1.

| | contract (`ledger-api.yaml`) | derived (`/v3/api-docs`) | server, when called |
|---|---|---|---|
| tag | `Accounts` | `account-controller` | — |
| summary | Deposit money into an account | none | — |
| success status | `201` | `200` | `HTTP/1.1 201` |
| error statuses | `400`, `404` as `ProblemDetail` | none | `400`, `404` (lesson 06) |

The derived document lists `200` for every one of the seven operations. The controller returns `ResponseEntity.status(HttpStatus.CREATED)`, a status chosen inside a method body, which a library that reads signatures and annotations cannot see. The contract is right; the reflection is incomplete.
:::

```diagram
{
  "figure": "27.2",
  "caption": "The same deposit operation as the contract states it and as springdoc reconstructs it from the controller: the paths agree, the details do not.",
  "look": "Look at the response rows on the right. The 201 became 200 and the two error responses vanished, because neither is visible in a Java method signature.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "build", "label": "stated in the contract" },
    { "role": "backend", "label": "derived from the code" },
    { "box": "dashed", "label": "missing" }
  ],
  "left": { "title": "ledger-api.yaml", "spec": { "type": "boxes",
    "nodes": [
      { "id": "p", "label": "POST …/{id}/deposits", "role": "build", "mono": true, "x": 0, "y": 0, "w": 220, "h": 34 },
      { "id": "t", "label": "tag Accounts", "role": "build", "x": 0, "y": 46, "w": 220, "h": 30 },
      { "id": "r1", "label": "201 Transaction", "role": "build", "mono": true, "x": 0, "y": 88, "w": 220, "h": 30 },
      { "id": "r2", "label": "400 / 404 ProblemDetail", "role": "build", "mono": true, "x": 0, "y": 130, "w": 220, "h": 30 }
    ] } },
  "right": { "title": "/v3/api-docs", "spec": { "type": "boxes",
    "nodes": [
      { "id": "p", "label": "POST …/{id}/deposits", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 220, "h": 34 },
      { "id": "t", "label": "tag account-controller", "role": "backend", "x": 0, "y": 46, "w": 220, "h": 30 },
      { "id": "r1", "label": "200 Transaction", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 88, "w": 220, "h": 30 },
      { "id": "r2", "label": "no error responses", "role": "backend", "dashed": true, "x": 0, "y": 130, "w": 220, "h": 30 }
    ] } }
}
```

:::trap /v3/api-docs is not the contract
springdoc's document is always in sync with the code, but only with what the code *shows*: paths, methods, parameter and body types. Statuses set inside method bodies, errors produced by `@RestControllerAdvice` and every summary are absent or wrong. Ledger uses it for one job, the list of paths that really exist.
:::

:::keyidea Show the promise, measure the reality
The contract is the promise; `/v3/api-docs` is a reflection of the reality, accurate about which doors exist and vague about what is behind them. People should read the promise, so Swagger UI shows the contract. A test should compare the doors, so the drift test reads both.
:::

## Show the contract, not the reflection

Swagger UI loads whatever document its configuration names. springdoc exposes that choice as a property whose documented meaning is "the path of a custom OpenAPI file":

```yaml
# apps/ledger-api/ledger-app/src/main/resources/application.yaml
# springdoc: Swagger UI loads the CONTRACT (copied into the jar by the build), not the code-derived document.
# /v3/api-docs stays on: ContractDriftTest compares it against the contract.
springdoc:
  swagger-ui:
    url: /openapi/ledger-api.yaml
```

Checked: `/v3/api-docs/swagger-config`, where the page reads its settings, now contains `"url":"/openapi/ledger-api.yaml"`. The property only names a URL, though. Something must answer `GET /openapi/ledger-api.yaml`, and the contract lives in `libs/api-contract`, outside the Maven module entirely.

Spring Boot already answers such requests for any file in the right place: "By default, Spring Boot serves static content from a directory called `/static` … in the classpath", mapped on `/**`. A file at `classpath:/static/openapi/ledger-api.yaml` is served at `/openapi/ledger-api.yaml` with no controller. The classpath of `ledger-app` is `target/classes`, so the contract has to end up in `target/classes/static/openapi/`.

The obvious way is to copy the YAML into `src/main/resources/static/openapi/` and commit it. That gives Ledger two contracts. The generators read one, Swagger UI shows the other, and the first edit made to only one of them is exactly the drift this lesson exists to prevent (Figure 27.3).

```diagram
{
  "figure": "27.3",
  "caption": "A committed copy of the contract is a second source of truth; a copy made by every build is not.",
  "look": "Look at panel (a): the generators and Swagger UI read different files, and only discipline keeps them equal. In (b) the only file anyone edits is the one in libs, and the copy is regenerated each build.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "contract and tooling" },
    { "role": "infra", "label": "files in ledger-app" },
    { "role": "failure", "label": "a second source of truth" },
    { "role": "frontend", "label": "browser" },
    { "line": "dashed", "label": "copied by hand, once" }
  ],
  "panels": [
    { "title": "(a) copied by hand into `src/main/resources`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "spec", "label": "libs/…/ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 10, "w": 190, "h": 40 },
        { "id": "gen", "label": "generators", "role": "build", "x": 0, "y": 90, "w": 190, "h": 36 },
        { "id": "dup", "label": "src/…/static/openapi/…yaml", "role": "failure", "mono": true, "x": 290, "y": 10, "w": 230, "h": 40 },
        { "id": "ui", "label": "Swagger UI", "role": "frontend", "x": 290, "y": 90, "w": 230, "h": 36 }
      ],
      "edges": [
        { "from": "spec", "to": "gen", "label": "reads" },
        { "from": "spec", "to": "dup", "label": "cp (once)", "mono": true, "style": "dashed" },
        { "from": "dup", "to": "ui", "label": "reads" }
      ] } },
    { "title": "(b) copied by the build into `target/classes`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "spec", "label": "libs/…/ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 10, "w": 190, "h": 40 },
        { "id": "gen", "label": "generators", "role": "build", "x": 0, "y": 90, "w": 190, "h": 36 },
        { "id": "tgt", "label": "target/classes/static/openapi/", "role": "infra", "mono": true, "x": 290, "y": 10, "w": 230, "h": 40 },
        { "id": "ui", "label": "Swagger UI", "role": "frontend", "x": 290, "y": 90, "w": 230, "h": 36 }
      ],
      "edges": [
        { "from": "spec", "to": "gen", "label": "reads" },
        { "from": "spec", "to": "tgt", "label": "every build", "style": "accent" },
        { "from": "tgt", "to": "ui", "label": "reads" }
      ] } }
  ]
}
```

## A second plugin execution copies the contract

Lesson 24 bound `openapi-generator-maven-plugin`'s `generate` goal to the `generate-sources` phase. The same mechanism copies a file. **`maven-resources-plugin`** is already in every build: its `resources` goal, bound by default to `process-resources`, is what copies `src/main/resources` into `target/classes`. Its other goal, **`copy-resources`**, copies any directory to any destination, and runs only when an `<execution>` binds it to a phase:

```xml
<!-- apps/ledger-api/ledger-app/pom.xml, inside <build><plugins> -->
<plugin>
  <groupId>org.apache.maven.plugins</groupId>
  <artifactId>maven-resources-plugin</artifactId>
  <executions>
    <execution>
      <id>copy-openapi-contract</id>                 <!-- the name Maven prints in the log -->
      <phase>generate-resources</phase>              <!-- runs before process-resources -->
      <goals>
        <goal>copy-resources</goal>
      </goals>
      <configuration>
        <outputDirectory>${project.build.outputDirectory}/static/openapi</outputDirectory>   <!-- target/classes/… -->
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

There is no `<version>`: `spring-boot-starter-parent` manages this plugin (3.5.0 in the log below). **`${project.build.outputDirectory}`** is Maven's name for `target/classes`, and `${project.basedir}` anchors the source path on the module directory for the same reason lesson 24 anchored `inputSpec`: a relative path would be resolved against wherever `mvn` was started. Figure 27.4 places the new execution in the lifecycle.

```diagram
{
  "figure": "27.4",
  "caption": "The copy runs in `generate-resources`, one phase before Maven's own resource copy, so the contract is on the classpath before anything compiles, tests or packages.",
  "look": "Look at the order of the two resources-plugin rows: the execution you declared runs first, then the default one, and both write into `target/classes`.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Maven phase and the goal bound to it" }
  ],
  "layers": [
    { "label": "validate", "sub": "enforcer:enforce", "role": "build", "mono": true },
    { "label": "generate-resources", "sub": "resources:copy-resources (copy-openapi-contract)", "role": "build", "mono": true, "accent": true },
    { "label": "process-resources", "sub": "resources:resources (default-resources)", "role": "build", "mono": true },
    { "label": "compile · test", "sub": "compiler:compile · surefire:test", "role": "build", "mono": true },
    { "label": "package", "sub": "jar:jar · spring-boot:repackage", "role": "build", "mono": true }
  ],
  "side": [
    { "layer": 1, "text": "libs/…/openapi → target/classes/static/openapi" },
    { "layer": 3, "text": "the drift test needs the copy here" }
  ]
}
```

Checked: `./mvnw -B -ntp -pl ledger-app process-resources` prints, in this order, `--- resources:3.5.0:copy-resources (copy-openapi-contract) @ ledger-app ---`, `Copying 1 resource from ../../../libs/api-contract/openapi to target/classes/static/openapi`, then `--- resources:3.5.0:resources (default-resources) @ ledger-app ---`. After `package`, `unzip -l` lists `BOOT-INF/classes/static/openapi/ledger-api.yaml`, 11,560 bytes.

:::yourturn Why no filtering
The `<resource>` above has no `<filtering>true</filtering>`, and the course check fails if you add it. Resource filtering makes Maven replace placeholders in copied files with property values; `./mvnw help:effective-pom` shows that Boot's parent configures this plugin with `<delimiter>@</delimiter>` and `<useDefaultDelimiters>false</useDefaultDelimiters>`. (a) With filtering on, what would a line `x: "@project.version@ and ${project.version}"` in the contract become in `target/classes`? (b) Today's contract comes out byte-identical either way. Why is it still right to leave filtering off?

---

(a) `x: "0.1.0-SNAPSHOT and ${project.version}"`, which is what we got when we tried it: only the `@…@` form is a placeholder under Boot's parent. (b) Filtering would make the served file depend on Maven properties and on whatever text happens to sit between two `@` signs; the contract already mentions `@DecimalMin` and `@Pattern` in its comments. The file Swagger UI shows must be the file the generators read, byte for byte. Lesson 41 turns filtering on deliberately, for `@…@` placeholders in application configuration, where substitution is the point.
:::

:::tryit The contract in a browser
Commit, then start the backend (`npx nx serve ledger-api`) and open http://localhost:8080/swagger-ui.html.

**Predict first.** How many tag sections does the page show, and with which names? Expand `POST /api/accounts/{id}/deposits`, press *Try it out*, set `id` to `1` and the body to `{"amount":"25.00"}`, then *Execute*. Which status comes back, and does the page list it among the documented responses? Now type `/v3/api-docs` into the box at the top and press *Explore*: what changes?

**Where to look.** The contract's page shows four sections, `Bank`, `Accounts`, `Transactions`, `Transfers`, with the summaries from the YAML, and the server dropdown reads `http://localhost:8080 - Local development` from the contract's `servers`. The deposit answers `201` with `"balanceAfter":"125.00"`, a documented response. After *Explore* the title becomes `OpenAPI definition v0 OAS 3.1` and the sections become the four `-controller` names with empty summaries.
:::

## The compiler catches most drift, but not a missing class

Now the second gap. Since lesson 25 every controller `implements` a generated interface, and lesson 24 set `skipDefaultInterface=true`, so every operation is an abstract method. Adding an operation to an existing tag therefore breaks the build at the controller:

```text
$ ./mvnw -q -pl ledger-app -am compile      # after adding DELETE /api/accounts/{id} (operationId closeAccount)
[ERROR] …/AccountController.java:[22,8] dev.ledger.account.AccountController is not abstract and does not
        override abstract method closeAccount(java.lang.Long) in dev.ledger.api.AccountsApi
```

A new *tag* is different. The generator writes one interface per tag, so `GET /api/statements` under `Statements` produces a new `StatementsApi.java` with an abstract `listStatements()`. No class implements it, and an interface that nobody implements is not an error in Java. The build is green, the generated Angular client gains a `StatementsService` whose calls will meet a 404, and Spring never registers a handler for the path (Figure 27.5).

```diagram
{
  "figure": "27.5",
  "caption": "An operation added to an existing tag breaks the build at its controller; an operation under a new tag produces an interface that nothing implements, and the build stays green.",
  "look": "Look at panel (b): `StatementsApi` has no arrow from any controller, and that missing arrow is exactly what the compiler cannot see.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "generated from the contract" },
    { "role": "backend", "label": "your controllers" },
    { "role": "failure", "label": "build fails" },
    { "box": "dashed", "label": "does not exist" }
  ],
  "panels": [
    { "title": "(a) `DELETE /api/accounts/{id}` under Accounts", "spec": { "type": "boxes",
      "nodes": [
        { "id": "api", "label": "AccountsApi", "sub": "+ closeAccount(Long)", "role": "build", "mono": true, "x": 0, "y": 10, "w": 200, "h": 44 },
        { "id": "ctl", "label": "AccountController", "sub": "does not override it", "role": "failure", "mono": true, "x": 320, "y": 10, "w": 200, "h": 44 }
      ],
      "edges": [
        { "from": "ctl", "to": "api", "label": "implements", "style": "accent" }
      ] } },
    { "title": "(b) `GET /api/statements` under a new Statements tag", "spec": { "type": "boxes",
      "nodes": [
        { "id": "api", "label": "StatementsApi", "sub": "listStatements()", "role": "build", "mono": true, "x": 0, "y": 10, "w": 200, "h": 44 },
        { "id": "ctl", "label": "StatementsController", "sub": "nobody wrote it", "role": "backend", "mono": true, "dashed": true, "x": 320, "y": 10, "w": 200, "h": 44 }
      ],
      "notes": [ { "x": 0, "y": 72, "w": 520, "text": "BUILD SUCCESS · /v3/api-docs has 6 paths · the contract has 7" } ] } }
  ]
}
```

What notices (b) is a comparison of path lists. The contract's `paths` keys are the promise; the `paths` keys of `/v3/api-docs` are the doors Spring actually registered. This is the one job springdoc's document does well. If every contract path is among the code's paths, nothing is missing.

:::keyidea Promise ⊆ reality
The drift test asserts that the set of contract paths is a subset of the set of registered paths. Compile errors cover operations under existing tags; this test covers the rest. Together they mean a path in `ledger-api.yaml` that no running code answers cannot reach `main`.
:::

## The drift test: the one check file you finish yourself

Every lesson so far shipped its tests complete; you made them pass. `ContractDriftTest` is different by design. The start tag ships it as a skeleton whose only body is `fail("implement me")`, with the recipe in its Javadoc, and you write the comparison. The course check runs it like any other test and additionally refuses the skeleton string, so it cannot pass by being deleted or left empty.

The test needs a real server, not lesson 04's `@WebMvcTest` slice: static files and springdoc's endpoints exist only in a full web environment. **`@SpringBootTest(webEnvironment = RANDOM_PORT)`** starts the whole application with an embedded Tomcat on a free port ("Embedded servers are started and listen on a random port"). **`@AutoConfigureRestTestClient`** gives the test a **`RestTestClient`**, Boot 4's HTTP client for tests, whose relative URLs resolve to that port. It comes with `spring-boot-starter-webmvc-test`, already on the test classpath since lesson 04. Here is the finished method, with the two fields it uses:

```java
@Autowired RestTestClient client;

@Autowired JsonMapper jsonMapper;

@Test
void everyContractPathIsImplemented() {
  // 1. The promise: the contract YAML, served from the jar.
  String yaml = client.get().uri("/openapi/ledger-api.yaml").exchange()
      .expectStatus().isOk()
      .returnResult(String.class).getResponseBody();
  Map<String, Object> contract = new Yaml().load(yaml);
  @SuppressWarnings("unchecked")
  Set<String> contractPaths = ((Map<String, Object>) contract.get("paths")).keySet();
  assertThat(contractPaths).as("the contract declares paths").isNotEmpty();

  // 2. The reality: what springdoc sees in the controllers.
  String json = client.get().uri("/v3/api-docs").exchange()
      .expectStatus().isOk()
      .returnResult(String.class).getResponseBody();
  JsonNode paths = jsonMapper.readTree(json).path("paths");
  Set<String> codePaths = new java.util.TreeSet<>();
  paths.propertyNames().forEach(codePaths::add);

  // 3. Promise ⊆ reality.
  assertThat(codePaths).as("paths the running code exposes").containsAll(contractPaths);
}
```

`new Yaml().load(text)` is **SnakeYAML**, already on the classpath because Spring Boot reads `application.yaml` with it; it returns plain `Map`s and `List`s, like Python's `yaml.safe_load`. `JsonMapper` is Jackson 3's mapper (package `tools.jackson`), which Boot registers as a bean; `propertyNames()` iterates the keys of a JSON object. The `isNotEmpty()` guard keeps the test honest: an empty contract would make `containsAll` pass vacuously. Figure 27.6 shows the conversation the test has with its own server.

```diagram
{
  "figure": "27.6",
  "caption": "`ContractDriftTest` starts the whole app on a random port and asks it for both documents over real HTTP before comparing their path sets.",
  "look": "Look at message 3: springdoc builds its document on request, from the controllers registered in that running context, so the test sees exactly what a client would see.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "build", "label": "test" },
    { "role": "backend", "label": "Spring app on a random port" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "test", "label": "ContractDriftTest", "role": "build", "mono": true },
    { "id": "tomcat", "label": "Tomcat", "sub": "port 0 → random", "role": "backend" },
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

:::worked The drift test catches the missing class
Add the `GET /api/statements` operation of Figure 27.5(b) to the contract and run `./mvnw -q -B test -Dgroups=lesson-27`. What happens at each step, and what does the failure say?

**Solution.**

| Step | What happens | Result |
|---|---|---|
| `generate-sources` | `StatementsApi.java` generated next to `AccountsApi.java` | 5 interfaces |
| `compile` | no class implements `StatementsApi` | success |
| `generate-resources` | the edited YAML copied to `static/openapi` | 7 contract paths |
| test, step 2 | springdoc finds the four controllers | 6 code paths |
| test, step 3 | `containsAll` | fails |

When we ran it, `SwaggerUiTest` passed 3 of 3 and `ContractDriftTest` failed with `[paths the running code exposes] Expecting TreeSet: ["/api/accounts", "/api/accounts/{id}", "/api/accounts/{id}/deposits", "/api/accounts/{id}/transactions", "/api/bank", "/api/transfers"] to contain: [...] but could not find the following element(s): ["/api/statements"]`. The `as(...)` description is the first thing in the message, which is why it is worth writing.
:::

:::yourturn The other direction
A teammate adds `@GetMapping("/api/debug")` to `BankController`, a hand-written endpoint that is not in the contract. (a) Does `ContractDriftTest` fail? (b) Does the compiler complain? (c) What one-line change to the assertion would catch it, and what would that change cost Ledger later?

---

(a) No. `/api/debug` appears in `/v3/api-docs`, so `codePaths` gains an element; `containsAll(contractPaths)` only checks that nothing promised is missing. (b) No: adding a method to a class that implements an interface is always legal. (c) Assert equality instead: `assertThat(codePaths).containsExactlyInAnyOrderElementsOf(contractPaths)`. The cost is that every endpoint must then be in the contract, including ones that are deliberately not part of the public API, such as anything a framework registers under `/api`. Ledger keeps the subset check, because the dangerous drift is the promised path that 404s in front of a generated client.
:::

:::yourturn Read the start state
Before you change anything, run `./mvnw -q -B test -Dgroups=lesson-27` at the lesson's start. Predict how many of the four tests fail and with which messages.

---

All four. The three `SwaggerUiTest` methods each fail with `Status expected:<200 OK> but was:<404 NOT_FOUND>`: without springdoc there is no `/swagger-ui/index.html` and no `/v3/api-docs`, and without the copy there is no `/openapi/ledger-api.yaml`. `ContractDriftTest` fails with `java.lang.AssertionError: implement me`, the skeleton's own message.
:::

:::yourturn Revert the experiment
If you tried the `/api/statements` edit, the contract in your repo is now wrong for lesson 28. Which command restores it, and which two generated artefacts disappear once you rebuild?

---

`git checkout -- libs/api-contract/openapi/ledger-api.yaml`. On the next build `StatementsApi.java` is no longer generated (lesson 24's `target/` is disposable and regenerated), and the next `nx run api-client:generate` no longer writes `statements.service.ts` (generated client files are never committed, lesson 26).
:::

## Your task

:::recipe
Work in `apps/ledger-api`.

1. **See the failure:** `./mvnw -q -B test -Dgroups=lesson-27` → four failures (three 404s, one `implement me`).
2. **Pin springdoc:** add `<springdoc.version>3.2.0</springdoc.version>` to the parent `pom.xml` `<properties>`.
3. **Dependency:** add `org.springdoc:springdoc-openapi-starter-webmvc-ui` with `<version>${springdoc.version}</version>` to `ledger-app/pom.xml`.
4. **Copy the contract:** add the `maven-resources-plugin` execution `copy-openapi-contract` shown above to `ledger-app/pom.xml`. Do not create `src/main/resources/static/openapi/`; the check fails if that copy exists.
5. **Point Swagger UI at it:** add `springdoc.swagger-ui.url: /openapi/ledger-api.yaml` to `ledger-app/src/main/resources/application.yaml`. Leave `/v3/api-docs` enabled.
6. **Finish the drift test:** replace the body of `everyContractPathIsImplemented` in `ledger-app/src/test/java/dev/ledger/ContractDriftTest.java` as listed, with the imports `java.util.Map`, `java.util.Set`, `org.yaml.snakeyaml.Yaml`, `tools.jackson.databind.JsonNode`, `tools.jackson.databind.json.JsonMapper` and `static org.assertj.core.api.Assertions.assertThat` (remove the `fail` import).
7. Run step 1 again, then try the page from the Try-it box.
8. Press **Check my work**, or run `npm run check -- 27 --repo practice` from the course root.
:::

Checked: `./mvnw -q -B test -Dgroups=lesson-27` at the solution → `SwaggerUiTest` 3 run, 0 failures; `ContractDriftTest` 1 run, 0 failures. The structural check prints 13 ✔ and `Checked: Swagger UI serves the contract, the contract ships in the jar, and drift is a failing test.`

What the automated checks verify: the four tests pass; springdoc is pinned through a parent property; the `copy-resources` execution has the source, destination and phase above and no filtering; no hand-made copy exists; the UI names the contract; `/v3/api-docs` stays enabled; and `ContractDriftTest` reads both documents and is no longer the skeleton.

This closes phase 4: one YAML file now generates both tiers, documents itself to people, and is checked against the running server. Phase 5 starts putting a lock on the doors it lists.

:::answers
1. Neither lies about the paths, but `/v3/api-docs` is wrong about the details. springdoc reads signatures and annotations, so a status chosen inside a method body (`201`) and the error responses produced by the exception handler are invisible to it, and it reports `200`. Ledger keeps both because they answer different questions: the contract says what was promised and is what people read in Swagger UI; the derived document is the only reliable list of paths that actually exist, which the drift test needs.
2. A new operation under an existing tag adds an abstract method to an interface a controller already implements, so the controller stops compiling. A new tag produces a new interface; an interface nobody implements is legal Java, so the build passes and the path simply has no handler. `ContractDriftTest` notices, because `/api/statements` is in the contract's paths and not in `/v3/api-docs`.
3. The `copy-resources` goal of `maven-resources-plugin`, through the `copy-openapi-contract` execution, in the `generate-resources` phase, one phase before the default resource copy. It writes into `target/classes/static/openapi`, which Boot serves at `/openapi/` and `package` puts into the jar.

*Show people the promise, test the reality, and copy the one file instead of keeping two.*
:::

## Takeaways

1. springdoc derives `/v3/api-docs` from the running controllers and bundles Swagger UI; `springdoc.swagger-ui.url` makes the UI show the contract instead, because the derived document misses statuses, errors and summaries.
2. A file under `classpath:/static/` is served at the matching URL; a `maven-resources-plugin` `copy-resources` execution bound to `generate-resources` puts the contract there on every build, so there is never a second copy to drift.
3. Generated interfaces turn most contract drift into compile errors; `ContractDriftTest`, the check file you complete yourself, catches the rest by asserting that every contract path is among the paths the running server exposes.

## Suggested reading

- [springdoc-openapi](https://springdoc.org/): "Getting Started" for the starter and the two default URLs, and the properties table for `springdoc.swagger-ui.url` and `springdoc.api-docs.enabled`. The site documents the latest release; Ledger pins 3.2.0.
- [Spring Boot — Servlet web applications](https://docs.spring.io/spring-boot/reference/web/servlet.html): the "Static Content" section, the rule that serves `/openapi/ledger-api.yaml` without a controller.
- [Maven Resources Plugin — copying resources](https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html): the `copy-resources` execution shape used above, with `outputDirectory` and `resources`.
- [Spring Boot — Testing Spring Boot applications](https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html): `webEnvironment = RANDOM_PORT` and the `RestTestClient` example that both lesson-27 tests follow.
