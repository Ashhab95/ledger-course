---
id: "24"
slug: "24-generate-spring-interfaces"
title: "Plugins and executions: generating Spring interfaces"
phase: 4
minutes: 85
format: 3
concepts:
  - { name: "openapi-generator — Maven plugin", url: "https://openapi-generator.tech/docs/plugins" }
  - { name: "openapi-generator — spring generator options", url: "https://openapi-generator.tech/docs/generators/spring" }
  - { name: "openapi-generator-maven-plugin README (all parameters)", url: "https://github.com/OpenAPITools/openapi-generator/blob/master/modules/openapi-generator-maven-plugin/README.md" }
  - { name: "Maven — Guide to configuring plug-ins", url: "https://maven.apache.org/guides/mini/guide-configuring-plugins.html" }
  - { name: "Maven — Guide to generating sources", url: "https://maven.apache.org/guides/mini/guide-generating-sources.html" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-contract/pom.xml"
prereqs: ["23", "08", "07", "49"]
figures: 7
deferred:
  - { what: "`ledger-app` depending on `ledger-contract`, and controllers that implement the generated interfaces", where: "lesson 25" }
  - { what: "what the generated `@Pattern` on a `BigDecimal` does when a request arrives", where: "lesson 25" }
  - { what: "the same contract printed as TypeScript for the Angular app", where: "lesson 26" }
  - { what: "springdoc and Swagger UI, which this generator's `documentationProvider=none` leaves out", where: "lesson 27" }
  - { what: "a second execution of the same plugin, generating a client from another contract", where: "lesson 38" }
---

After lesson 23, Ledger has a contract: one OpenAPI file that describes every request the server accepts and every reply it gives. Nothing reads it yet. The server still runs on the records you wrote by hand in phases 1 and 2, and the Java compiler has never seen the YAML. This lesson connects the contract to the server's build. A Maven plugin reads the file on every build and writes Java from it, interfaces for the operations and classes for the schemas, into a third module of the server called `ledger-contract`. Nothing uses that Java until lesson 25; today's job is to make it appear, reliably, in the right place and at the right moment.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "contract",
  "builtThrough": "24",
  "figure": "24.1",
  "caption": "This lesson adds the module `ledger-contract` to the server folder, and fills it from the contract in `libs/api-contract`.",
  "look": "Look at the dashed arrow from the contract into the crimson module: the module's content is generated, never written by hand. The other dashed arrow, to the browser side, waits for lesson 26."
}
```

Figure 24.1 is lesson 23's workspace map with one more box drawn solid. The contract sits between the two applications; today the arrow on the server's side becomes real. (The thin line from `ledger-core` to the new module is drawn in advance and wrongly: as this lesson explains, `ledger-core` never uses the generated code, and in lesson 25 it is `ledger-app` that does.)

## The print shop

Lesson 23 left a gap. The contract is a YAML file, and the Java compiler reads only Java. Someone has to turn "an operation called `deposit`, POST on this path, with this body and these replies" into Java that the compiler can hold the server's code to. If a person did it, we would be back to copying by hand, which is the problem lesson 23 started from.

Go back to the bank's master template. The bank does not have a clerk retype the checklist whenever head office changes the slip form. It sends the template to a **print shop**, which prints the checklist from it, the same way every time. Change the template and the next print run follows.

A **code generator** is that print shop: a program that writes source code from a description. Ledger's is openapi-generator, the same tool whose validator you ran in lesson 23. If you have met a Python tool that writes Pydantic models from an OpenAPI file, this is the same idea.

openapi-generator has one press per kind of output, and it calls each press a generator. The one named `spring` prints Java for a Spring server. Lesson 26 uses another press of the same shop to print TypeScript for the browser.

### What comes out, first

Here is what this lesson's build produces, before any explanation of how. After the task, the new module's output folder holds sixteen Java files:

```terminal
$ ls ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api/model
…/dev/ledger/api:
AccountsApi.java  BankApi.java  model  TransactionsApi.java  TransfersApi.java

…/dev/ledger/api/model:
Account.java  BankInfo.java  DepositRequest.java  FieldError.java  OpenAccountRequest.java  PageMeta.java
ProblemDetail.java  Transaction.java  TransactionPage.java  TransactionType.java  Transfer.java  TransferRequest.java
```

Two kinds of file, and each maps onto something you wrote in lesson 23:

- **One interface per tag.** The contract has four groups (Bank, Accounts, Transactions, Transfers), and each became an interface named after it: `AccountsApi` and the rest.
- **One class per schema.** Each schema of lesson 23 (the deposit body, the transaction, the account and the others) became a class in a folder called model. Money is the exception, because it is not an object: it became the type of every money field instead.

Together the sixteen files are about 2,100 lines of Java, printed from a 416-line YAML file. Here is the part of `AccountsApi.java` that came from your deposit operation (the file's comments are left out):

```java ledger-contract/target/generated-sources/…/dev/ledger/api/AccountsApi.java (excerpt)
@Validated
public interface AccountsApi {

    String PATH_DEPOSIT = "/api/accounts/{id}/deposits";
    @RequestMapping(
        method = RequestMethod.POST,
        value = AccountsApi.PATH_DEPOSIT,
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    ResponseEntity<Transaction> deposit(
         @PathVariable("id") Long id,
         @Valid @RequestBody DepositRequest depositRequest
    );

    // … getAccount, listAccounts, openAccount
}
```

Do not read the annotations one by one; read what the whole thing is. It is a Java **interface**: a list of methods with no bodies. Each method is one operation of the contract, named after its operation id, with the URL, the HTTP method and the content types attached as annotations of the kind lesson 04 taught you to write on a controller. The deposit method takes the account id from the path and a deposit body, and returns a transaction: exactly the operation you wrote in lesson 23, now in Java.

In the branch picture, this interface is the clerk's checklist. It lists every slip the window must handle and what each slip carries; it says nothing about what the officer does with it. In lesson 25 each controller signs up to its checklist (`implements AccountsApi`), and from then on the compiler refuses a controller that misses an item. Today the checklist is only printed.

:::keyidea The contract is printed into Java on every build
A Maven plugin reads `ledger-api.yaml` and writes one Java interface per tag and one class per schema. The interfaces carry the operations (names, paths, parameters, reply types) and no logic; the server's code will implement them. Because the printing happens in every build, the Java can never be older than the contract.
:::

## Where the printed code goes: a third module

Lesson 07 split the server into two modules, each a section of the building with its own plan: `ledger-core` holds the bank's rules and storage and cannot see the web; `ledger-app` holds the windows (controllers) and the starting class, and uses `ledger-core`. Lesson 07 also parked "a third module, generated from the contract". Here it is.

`ledger-contract` is a module that contains no code anyone wrote. Its folder holds one file, its POM. Everything else in it is produced by the build, under `target/`. Why give it a module of its own, rather than generating into one of the other two?

- **Not into `ledger-core`.** Look at the printed interface again: it is full of web annotations, the kind lesson 04 put on controllers. Lesson 07's rule is that the core never sees the web. Generated code that speaks HTTP belongs on the web side of that line.
- **Not into `ledger-app` either.** Generated and hand-written code mixed in one module are hard to tell apart, and the generated part has its own build step and its own libraries. A module whose whole content is printed keeps that obvious: nothing in it is ever edited.
- **It must exist before the windows are built.** In lesson 25, `ledger-app` will depend on `ledger-contract`, the way it depends on `ledger-core` today. A module that others depend on is built first, and the reactor works that out for you.

```diagram
{
  "figure": "24.2",
  "type": "boxes",
  "width": 520,
  "caption": "The server becomes three modules: the windows use the core and, from lesson 25, implement the printed checklists; the core sees neither the web nor the contract.",
  "look": "Look at what has no arrow: nothing connects `ledger-core` to `ledger-contract`. The bank's rules never depend on the shape of the HTTP messages.",
  "legend": [
    { "role": "backend", "label": "a module of the server" },
    { "role": "build", "label": "the contract" },
    { "line": "dashed", "label": "generated, or not yet (lesson 25)" }
  ],
  "nodes": [
    { "id": "yaml", "label": "ledger-api.yaml", "sub": "libs/api-contract", "role": "build", "mono": true, "x": 330, "y": 0, "w": 190, "h": 44 },
    { "id": "contract", "label": "ledger-contract", "sub": "printed: interfaces + models", "role": "backend", "mono": true, "accent": true, "x": 330, "y": 110, "w": 190, "h": 44 },
    { "id": "app", "label": "ledger-app", "sub": "controllers · main", "role": "backend", "mono": true, "x": 0, "y": 110, "w": 190, "h": 44 },
    { "id": "core", "label": "ledger-core", "sub": "rules · storage", "role": "backend", "mono": true, "x": 0, "y": 220, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "yaml", "to": "contract", "label": "generates", "style": "dashed" },
    { "from": "app", "to": "contract", "label": "implements", "style": "dashed" },
    { "from": "app", "to": "core", "label": "uses" }
  ]
}
```

The new module still needs some libraries, and the reason is worth one sentence: the printed Java imports Spring's web annotations, the validation annotations, Jackson's annotations and one more for `@Generated`, so the module must have those jars to compile, the way a printed checklist in Spring's vocabulary needs Spring's dictionary beside it. The exact four dependencies are given in the task; which library supplies which annotation is lookup.

When the parent POM lists the new module, the reactor of lesson 07 puts it in the build order. Here is the order after the task, from `./mvnw validate`:

```terminal
$ ./mvnw validate
[INFO] Reactor Build Order:
[INFO]
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger Contract                                                    [jar]
[INFO] Ledger Core                                                        [jar]
[INFO] Ledger App                                                         [jar]
```

Today nothing depends on `ledger-contract` yet, so its place before the core comes from the `<modules>` list, where the task puts it first. From lesson 25 the dependency of `ledger-app` on it would keep it ahead of `ledger-app` anyway.

## Booking the press: an execution

Lesson 49 explained how work gets into Maven's build. A phase is an empty slot in the contractor's schedule. The work done in it is a plugin's goal, and a goal runs in a phase because something booked it there: either Maven's default table, or a booking written in a POM, which Maven calls an execution. Lesson 49 read an existing booking (the enforcer, in the first phase) and parked "writing a new execution from scratch" for this lesson. This one prints Java.

Here is the plugin block of the new POM, with its instructions trimmed to the first four lines (the task gives the whole file):

```xml apps/ledger-api/ledger-contract/pom.xml (excerpt)
      <plugin>
        <groupId>org.openapitools</groupId>
        <artifactId>openapi-generator-maven-plugin</artifactId>
        <version>${openapi-generator.version}</version>
        <executions>
          <execution>
            <id>generate-ledger-api</id>
            <phase>generate-sources</phase>
            <goals>
              <goal>generate</goal>
            </goals>
            <configuration>
              <inputSpec>${project.basedir}/../../../libs/api-contract/openapi/ledger-api.yaml</inputSpec>
              <generatorName>spring</generatorName>
              <apiPackage>dev.ledger.api</apiPackage>
              <modelPackage>dev.ledger.api.model</modelPackage>
              <!-- … more instructions: which files to print and how (see below) -->
            </configuration>
          </execution>
        </executions>
      </plugin>
```

Read it as lesson 49 read the enforcer's booking form, in three bands:

| Band | Lines | In plain words |
|---|---|---|
| which worker | the plugin's coordinates and version | openapi-generator's Maven plugin, in the version the parent pins |
| when | the execution: id `generate-ledger-api`, phase `generate-sources`, goal `generate` | book the `generate` goal into the `generate-sources` slot, and call this booking `generate-ledger-api` |
| with what instructions | the configuration | read this contract, use the spring press, put interfaces and models in these Java packages |

Two lines need a word each.

**The version** is a property, set once in the parent POM. Lesson 08 showed that Spring Boot's list of tested versions supplies the version of every library and plugin it knows about. openapi-generator is not on that list, so Ledger must name its version itself. The task sets it in the parent as `7.27.0`, the same number lesson 23 wrote in `openapitools.json`, so the validator and the printer are the same release.

**The phase** is `generate-sources`. It is one of the early phases of lesson 49's list, before compile, and it exists for exactly this: writing source code that the compiler should then compile. Because asking for a phase runs every phase before it, every build that compiles, tests or packs now prints the Java first and compiles it right after. You never ask for the printing; the schedule reaches it on the way.

```diagram
{
  "figure": "24.3",
  "type": "boxes",
  "width": 520,
  "height": 256,
  "caption": "An execution is the booking: it names one goal of the plugin, puts it in one phase, and carries the instructions for that run.",
  "look": "Look at where the instructions hang: on the execution, not on the plugin. A second booking of the same plugin (lesson 38 adds one) gets its own input file and press without touching this one.",
  "legend": [
    { "role": "build", "label": "Maven / plugin" },
    { "role": "infra", "label": "files" },
    { "role": "backend", "label": "generated Java" },
    { "line": "muted", "label": "file read or written" }
  ],
  "nodes": [
    { "id": "plugin", "label": "openapi-generator-maven-plugin", "sub": "7.27.0 · goals: generate, …", "role": "build", "mono": true, "x": 0, "y": 0, "w": 250, "h": 46 },
    { "id": "exec", "label": "<execution>", "sub": "id generate-ledger-api", "role": "build", "mono": true, "accent": true, "x": 0, "y": 92, "w": 250, "h": 46 },
    { "id": "goal", "label": "goal: generate", "role": "build", "mono": true, "x": 0, "y": 184, "w": 105, "h": 40 },
    { "id": "phase", "label": "phase: generate-sources", "role": "build", "mono": true, "x": 115, "y": 184, "w": 150, "h": 40 },
    { "id": "spec", "label": "ledger-api.yaml", "sub": "inputSpec", "role": "infra", "mono": true, "x": 330, "y": 92, "w": 190, "h": 46 },
    { "id": "out", "label": "dev.ledger.api.*", "sub": "target/generated-sources/openapi", "role": "backend", "mono": true, "x": 325, "y": 184, "w": 195, "h": 40 }
  ],
  "edges": [
    { "from": "plugin", "to": "exec", "label": "<executions>", "mono": true },
    { "from": "exec", "to": "goal", "label": "names", "via": [ { "x": 125, "y": 161 }, { "x": 52, "y": 161 } ] },
    { "from": "exec", "to": "phase", "label": "books into", "via": [ { "x": 125, "y": 161 }, { "x": 190, "y": 161 } ] },
    { "from": "exec", "to": "spec", "label": "reads", "style": "muted" },
    { "from": "phase", "to": "out", "label": "writes", "style": "muted" }
  ],
  "notes": [ { "x": 115, "y": 234, "text": "runs when the build reaches it" } ]
}
```

The plugin's own documentation says the `generate` goal's "default phase is `generate-sources` phase", so the `<phase>` line could be left out, as lesson 49's `repackage` booking left its phase out. Ledger writes it anyway, because a reader of the POM should not need to know the plugin's defaults to see when it runs. The lesson's check asks for it.

The instructions sit inside `<execution>`, which means they belong to this booking alone. That matters when a plugin is booked twice: lesson 38 books this same plugin a second time to print a different contract, and each booking carries its own input file.

:::yourturn Which commands print the Java?
From the server folder, you run `./mvnw -pl ledger-contract` followed by one phase (lesson 07's `-pl` picks the module). Which of these four phases run the generate goal? (a) validate (b) generate-sources (c) test (d) clean
---
(b) and (c). Asking for a phase runs every phase up to it, and `generate-sources` comes before `compile` and `test`.

(a) stops at `validate`, the first phase: when we ran it, the only goal in the log was `enforcer:3.6.3:enforce (enforce-java)`, lesson 49's booking, and no `target/` folder appeared.

(d) runs the separate clean lifecycle (lesson 49 mentioned it), whose only work is `clean:3.5.0:clean`: it deletes `target/`, printed Java included.
:::

### The rest of the instructions: own three, look up the others

The full configuration in the task has a block of options for the spring press. Each one changes what gets printed, and the generator's documentation lists them all with their defaults. You need three in your head, because lesson 25 depends on them:

| Option | Ledger sets | What it means for you |
|---|---|---|
| `interfaceOnly` | `true` | print the checklists (interfaces) and the models, not finished controllers or an application class: Ledger already has those |
| `useTags` | `true` | one interface per tag, named after it: `AccountsApi`, `TransfersApi` |
| `skipDefaultInterface` | `true` | every method is printed without a body, so a controller that forgets one does not compile (lesson 25) |

The others are lookup: they switch off what Ledger does not use (test files, documentation files, an extra library for optional fields, Swagger annotations that lesson 27 handles differently), tell the press to write for Spring Boot 4, and keep Bean Validation annotations and `ResponseEntity` return types switched on, as they are by default. Two lines outside that block map one type: they make the contract's timestamps come out as `Instant`, the type Ledger's entities have used since lesson 09, instead of the generator's default. The [spring generator page](https://openapi-generator.tech/docs/generators/spring) has the full list when you need it.

:::trap A relative input path is not relative to the POM
The input path in the POM starts with `${project.basedir}`, Maven's name for the folder that holds this POM. It looks removable, and it is not. The plugin resolves a plain relative path against the folder Maven was started from, not against the POM. When we wrote the path without that start and printed from the server folder, the build failed with `[ERROR] failed to read resource listing`: from the server folder, three levels up is outside the workspace.

An IDE, Nx or a teammate may start Maven from yet another folder. A path that starts at the POM's own folder lands in the same place from anywhere (Figure 24.4).
:::

```diagram
{
  "figure": "24.4",
  "type": "compare",
  "width": 520,
  "caption": "The same three `../` steps land outside the workspace when they start from the shell's folder, and at the workspace root when they start from the module.",
  "look": "Look at the first row of each column: the starting folder is the only difference, and on the left it is chosen by whoever ran Maven, not by the POM.",
  "legend": [
    { "role": "build", "label": "path resolution" },
    { "role": "infra", "label": "found" },
    { "role": "failure", "label": "not found" }
  ],
  "left": { "title": "bare ../../../libs/…", "spec": { "type": "stack", "layers": [
    { "label": "apps/ledger-api", "sub": "where ./mvnw was run", "role": "build", "mono": true },
    { "label": "../../../", "role": "build", "mono": true },
    { "label": "outside the workspace", "sub": "failed to read resource listing", "role": "failure" }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 } ] } },
  "right": { "title": "${project.basedir}/../../../libs/…", "spec": { "type": "stack", "layers": [
    { "label": "…/ledger-contract", "sub": "the POM's own folder", "role": "build", "mono": true, "accent": true },
    { "label": "../../../", "role": "build", "mono": true },
    { "label": "libs/api-contract/…", "sub": "ledger-api.yaml", "role": "infra", "mono": true }
  ], "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 } ] } },
  "verdict": "Anchor every path a plugin reads on ${project.basedir}."
}
```

### A module with no tests says so

The new POM has one more plugin block, before the generator, and it switches the test runner off for this module:

```xml apps/ledger-api/ledger-contract/pom.xml (excerpt)
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-surefire-plugin</artifactId>
        <configuration>
          <skipTests>true</skipTests>
        </configuration>
      </plugin>
```

The reason is one real failure. The module has no tests, since everything in it is printed, and normally Surefire (the test runner of lesson 49's table) notices that and does nothing. But the IDE's Java support creates an empty test folder in `target/` when it opens the project, Surefire then starts here, and the tag filter that the course's checks use (lesson 07's `-Dgroups`) fails in a module that has no JUnit at all. When we left the block out, a later check stopped on this module with an error saying that tag filters require JUnit 5; with the block, Maven prints "Tests are skipped." for this module and goes on. Saying "no tests here" in the POM is clearer than relying on Surefire to notice.

## What the build does to the disk

Now trace one build of the new module, from a clean folder. The command asks for `compile`, so every phase up to it runs.

:::worked Sixteen files appear and compile
Trace `./mvnw -pl ledger-contract compile` from `apps/ledger-api`, starting with no `target/` folder. Which goal writes which files, and how does the compiler find them?

**Solution.** One line of the real log per goal, in order:

| Phase | Log line | On disk afterwards |
|---|---|---|
| `validate` | `enforcer:3.6.3:enforce (enforce-java)` | nothing: the Java version is checked (lesson 49) |
| `generate-sources` | `openapi-generator:7.27.0:generate (generate-ledger-api)` | 4 interfaces and 12 models under `target/generated-sources/openapi` |
| `process-resources` | `resources:3.5.0:resources (default-resources)` | nothing: the module has no settings files |
| `compile` | `compiler:3.15.0:compile (default-compile)`, then `Compiling 16 source files with javac [debug parameters release 21] to target/classes` | 16 `.class` files under `target/classes` |

The run ended `BUILD SUCCESS` in under two seconds. Your booking appears in the second row with its name in brackets, exactly as lesson 49 taught you to read a log line.

How did the compiler know to look in `target/generated-sources`? Lesson 02 said Maven compiles what is in the standard source folder, and this module has no source folder at all. The plugin told it: by default, it adds its output folder to the list of folders the compiler reads, which its documentation calls a "compile source root". No other configuration is needed.
:::

Figure 24.5 shows the same build as three snapshots of the module's folder.

```diagram
{
  "figure": "24.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "`ledger-contract` after `clean`, after `generate-sources` and after `compile`: the plugin writes sources the module never had, and the compiler turns them into classes.",
  "look": "Look at panel (a): the module's only real file is its POM. Each later panel's crimson arrow is the one step that ran. Everything in (b) and (c) can be deleted and rebuilt from the YAML, which is why none of it is committed.",
  "legend": [
    { "role": "build", "label": "contract / POM" },
    { "role": "backend", "label": "generated Java" },
    { "box": "dashed", "label": "does not exist yet" }
  ],
  "panels": [
    { "title": "(a) after `./mvnw -pl ledger-contract clean`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "sub": "pom.xml beside it", "role": "build", "mono": true, "x": 0, "y": 0, "w": 118, "h": 44 },
        { "id": "g", "label": "generated-sources", "sub": "absent", "role": "backend", "mono": true, "dashed": true, "x": 200, "y": 0, "w": 137, "h": 44 },
        { "id": "c", "label": "target/classes", "sub": "absent", "role": "backend", "mono": true, "dashed": true, "x": 405, "y": 0, "w": 115, "h": 44 }
      ]
    } },
    { "title": "(b) after `generate-sources`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "sub": "pom.xml beside it", "role": "build", "mono": true, "x": 0, "y": 0, "w": 118, "h": 44 },
        { "id": "g", "label": "generated-sources", "sub": "4 *Api + 12 models", "role": "backend", "mono": true, "x": 200, "y": 0, "w": 137, "h": 44 },
        { "id": "c", "label": "target/classes", "sub": "absent", "role": "backend", "mono": true, "dashed": true, "x": 405, "y": 0, "w": 115, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "g", "label": "generate", "style": "accent" } ]
    } },
    { "title": "(c) after `compile`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "y", "label": "ledger-api.yaml", "sub": "pom.xml beside it", "role": "build", "mono": true, "x": 0, "y": 0, "w": 118, "h": 44 },
        { "id": "g", "label": "generated-sources", "sub": "rewritten again", "role": "backend", "mono": true, "x": 200, "y": 0, "w": 137, "h": 44 },
        { "id": "c", "label": "target/classes", "sub": "16 .class files", "role": "backend", "mono": true, "x": 405, "y": 0, "w": 115, "h": 44 }
      ],
      "edges": [ { "from": "y", "to": "g", "label": "generate" }, { "from": "g", "to": "c", "label": "javac", "mono": true, "style": "accent" } ]
    } }
  ]
}
```

In a build of the whole server, the same happens module by module, in reactor order. Only the contract module has work in `generate-sources`; the other two start at `compile` (Figure 24.6).

```diagram
{
  "figure": "24.6",
  "type": "timeline",
  "width": 520,
  "caption": "In the reactor, `ledger-contract` prints and compiles first, so the modules after it can compile against fresh interfaces.",
  "look": "Look at the crimson segment: it exists only in the `ledger-contract` row. `ledger-core` and `ledger-app` have nothing to print; from lesson 25 on, `ledger-app` receives the result as an ordinary dependency.",
  "legend": [
    { "role": "build", "label": "plugin goal" },
    { "role": "backend", "label": "javac / tests" },
    { "role": "neutral", "label": "phase with no work" }
  ],
  "rows": [
    { "label": "ledger-contract", "mono": true, "segments": [
      { "from": 0, "to": 1, "label": "generate", "role": "build", "accent": true },
      { "from": 1, "to": 2, "label": "compile 16", "role": "backend" },
      { "from": 2, "to": 3, "label": "no tests", "role": "neutral" } ] },
    { "label": "ledger-core", "mono": true, "segments": [
      { "from": 0, "to": 1, "label": "—", "role": "neutral" },
      { "from": 1, "to": 2, "label": "compile", "role": "backend" },
      { "from": 2, "to": 3, "label": "test", "role": "backend" } ] },
    { "label": "ledger-app", "mono": true, "segments": [
      { "from": 0, "to": 1, "label": "—", "role": "neutral" },
      { "from": 1, "to": 2, "label": "compile", "role": "backend" },
      { "from": 2, "to": 3, "label": "test", "role": "backend" } ] }
  ],
  "ticks": [ { "t": 0.5, "label": "generate-sources" }, { "t": 1.5, "label": "compile" }, { "t": 2.5, "label": "test" } ],
  "axis": "phases, per module, in reactor order ↓"
}
```

## Printed code is an output, like a class file

Lesson 02 called `target/` the workshop floor: everything in it is produced by the build, `./mvnw clean` sweeps it away, and the next build makes it again. The printed Java lives there, beside the class files compiled from it, and it is exactly as disposable.

The plugin does not even check whether the YAML changed since the last run. Its option for skipping an unchanged contract is off by default, so every build rewrites all sixteen files, and each one is stamped `@Generated(…, date = "…")` with the moment it was written.

:::keyidea Change the contract, never the generated file
The YAML and the POM are the sources; the sixteen `.java` files are a build output, like the `.class` files beside them. They are rewritten on every build, never edited and never committed. To change them, change the contract or the plugin's instructions. Each file says so itself in its first lines: "Do not edit the class manually."
:::

:::yourturn The edit that vanished
After the task, open the printed deposit class in the IDE and add a comment line at the end. Then print again, counting the files written (`grep -c` counts the matching lines):

```bash
./mvnw -pl ledger-contract generate-sources | grep -c "writing file"
```

(a) What number does it print? (b) Is your comment still there? (c) What does git status say about the file, before and after?
---
(a) `16`: when we ran it, every file was written again, the edited one included.

(b) No. The new `DepositRequest.java` ends with the generator's closing brace, and the edit is gone.

(c) Nothing, both times. The workspace's `.gitignore` lists `target/`, so git never sees anything in it. That is the behaviour you want: if a printed file could be edited and kept, the Java and the YAML could disagree, and the contract would stop being the one source.
:::

## Reading what came out: one model class

Lesson 23 said that reading code an assistant or a tool produces is a skill to own. Here is the class the press made from your three-line `DepositRequest` schema, with the routine parts (the standard equality and printing methods, and the comments) cut and the short methods put on one line:

```java ledger-contract/target/generated-sources/…/dev/ledger/api/model/DepositRequest.java (excerpt)
public class DepositRequest {

  private BigDecimal amount;                                 // Money (string, format number) → BigDecimal

  public DepositRequest() { super(); }
  public DepositRequest(BigDecimal amount) { this.amount = amount; }   // "only required parameters"

  public DepositRequest amount(BigDecimal amount) {          // a setter that returns this, for chaining
    this.amount = amount;
    return this;
  }

  @NotNull @Valid @Pattern(regexp = "^-?\\d+\\.\\d{2}$")
  @JsonProperty("amount")
  public BigDecimal getAmount() { return amount; }
  // setAmount, equals, hashCode, toString
}
```

It is a plain Java class, of the kind lesson 11's record replaced with one line. Two things in it came from the contract, and they are the ones to look at: the type of the field, and the annotations on the getter.

```diagram
{
  "figure": "24.7",
  "type": "boxes",
  "width": 520,
  "height": 236,
  "caption": "Three lines of schema become a class: a field, two constructors, a chaining setter and an annotated getter.",
  "look": "Look at the crimson getter: its `@Pattern` came from Money's pattern, and it sits on a `BigDecimal`. It compiles today; lesson 25 shows what it does when a request arrives.",
  "legend": [
    { "role": "build", "label": "ledger-api.yaml" },
    { "role": "backend", "label": "DepositRequest.java" }
  ],
  "nodes": [
    { "id": "s", "label": "DepositRequest", "sub": "required: [amount] · amount: $ref Money", "role": "build", "mono": true, "x": 0, "y": 84, "w": 180, "h": 66 },
    { "id": "f", "label": "private BigDecimal amount", "role": "backend", "mono": true, "x": 240, "y": 0, "w": 280, "h": 36 },
    { "id": "k", "label": "DepositRequest(BigDecimal amount)", "role": "backend", "mono": true, "x": 240, "y": 48, "w": 280, "h": 36 },
    { "id": "a", "label": "amount(BigDecimal) returns this", "role": "backend", "mono": true, "x": 240, "y": 96, "w": 280, "h": 36 },
    { "id": "g", "label": "getAmount()", "sub": "@NotNull @Valid @Pattern(…)", "role": "backend", "mono": true, "accent": true, "x": 240, "y": 144, "w": 280, "h": 42 },
    { "id": "e", "label": "equals · hashCode · toString", "role": "backend", "mono": true, "x": 240, "y": 198, "w": 280, "h": 36 }
  ],
  "edges": [
    { "from": "s", "to": "f", "style": "muted", "via": [ { "x": 210, "y": 18 } ] },
    { "from": "s", "to": "k", "style": "muted", "via": [ { "x": 210, "y": 66 } ] },
    { "from": "s", "to": "a", "style": "muted", "via": [ { "x": 210, "y": 114 } ] },
    { "from": "s", "to": "g", "style": "muted", "via": [ { "x": 210, "y": 165 } ] },
    { "from": "s", "to": "e", "style": "muted", "via": [ { "x": 210, "y": 216 } ] }
  ]
}
```

:::worked Keyword by keyword
For each word of the contract that touches `amount`, which line of `DepositRequest.java` did it produce?

**Solution.** One row per word:

| In the contract | In the printed Java |
|---|---|
| `type: string, format: number` (through `$ref Money`) | the field and the getter are `BigDecimal` |
| `required: [amount]` | `@NotNull` on the getter, and the one-argument constructor |
| `$ref` to a schema | `@Valid` on the getter (validate inside the value too) |
| `pattern` on `Money` | `@Pattern(regexp = "^-?\\d+\\.\\d{2}$")` |
| the property name `amount` | `@JsonProperty("amount")`, `getAmount`, `setAmount`, `amount(…)` |

The validation annotations are the ones lesson 06 taught you to write by hand; now the contract chooses them. That is what "the contract decides the rules at the window" means from lesson 25 on, and it has a price. `@Pattern` is a rule for text, and here it sits on a number type. The compiler does not mind, and all sixteen files compiled. What happens when the first deposit arrives is lesson 25's opening question.
:::

:::yourturn Predict the annotations
Without opening the files, predict whether each getter carries `@NotNull`, then check in the printed model folder. (a) The account's `getId()`. (b) The transaction's `getId()`. (c) The account's `getBalance()`. Hint: compare the two id properties in the contract.
---
(a) No `@NotNull`, only the JSON name annotation. The account's id is read-only in the contract, and the generator leaves the not-null rule off read-only properties; our reading of why is that a client opening an account never sends an id, so requiring one would refuse every valid request.

(b) Yes, `@NotNull`: `Transaction.id` is required and not read-only.

(c) Yes, `@NotNull` and `@Valid`, plus the same `@Pattern` as the deposit's amount, since the balance also points at Money. All three are what we found in the printed files.
:::

:::tryit With your assistant: reviewing a generator setup
Ask your assistant: "Add openapi-generator to a Maven module so that it generates Spring interfaces from `libs/api-contract/openapi/ledger-api.yaml`."

**Predict first.** Before reading the answer, write down the three things in it that would break Ledger's build or its later lessons if they were wrong.

**Where to look.** Compare with this lesson's POM. The booking must be in the `<plugins>` section, not only in `<pluginManagement>` (lesson 49's silent rule). The input path must start at `${project.basedir}`, not be bare relative. The plugin version must match `openapitools.json`. And `interfaceOnly` must be `true`: an answer that generates whole controllers, or that tells you to commit the generated files or edit them, fights the contract instead of using it.
:::

:::yourturn A second booking
Lesson 38 will print a second set of Java from a different contract with the same plugin. Where should that run's input file and press go: inside a new execution, or directly under the plugin? What would go wrong with the other choice?
---
Inside a new execution with its own id, because instructions inside an execution belong to that booking alone. Directly under the plugin, the instructions apply to every booking of the plugin; there would be room for only one `inputSpec`, so both bookings would print the same file. Instructions that really are the same for both runs could move up to `<plugin>` to avoid writing them twice.
:::

## Your task

The start of this lesson adds no files: the step is a new module and two lines in the parent POM. Everything below runs in `practice/apps/ledger-api`.

:::recipe
1. **Start the lesson.** Open the Build tab and press Start lesson in its Task tab. Nothing new appears in your files; this only moves the course to lesson 24.

2. **Move into the server folder** in the IDE's terminal:

   ```bash
   cd apps/ledger-api
   ```

3. **Pin the generator's version in the parent.** In the parent POM, `apps/ledger-api/pom.xml`, find the properties section and add this line after the Java version line. It names the plugin's version once, for every module:

   ```xml
       <openapi-generator.version>7.27.0</openapi-generator.version>
   ```

4. **List the new module first.** In the same file, add `<module>ledger-contract</module>` as the first entry of `<modules>`, so the list reads:

   ```xml
     <modules>
       <module>ledger-contract</module>
       <module>ledger-core</module>
       <module>ledger-app</module>
     </modules>
   ```

5. **Create the module's POM.** Create the folder `ledger-contract` next to `ledger-core`, and in it a POM with this content. It is the whole module: the standard opening and parent block (as in the core's POM), the four libraries the printed Java imports, the switch that says this module has no tests, and the booking of the generator. Copy it as it is; there is no `src` folder to create.

```xml apps/ledger-api/ledger-contract/pom.xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <parent>
    <groupId>dev.ledger</groupId>
    <artifactId>ledger-api</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <relativePath>../pom.xml</relativePath>
  </parent>

  <artifactId>ledger-contract</artifactId>
  <name>Ledger Contract</name>
  <description>Java interfaces and models GENERATED from libs/api-contract/openapi/ledger-api.yaml. Nothing in here is hand-written.</description>

  <properties>
    <spring-boot.run.skip>true</spring-boot.run.skip>
  </properties>

  <dependencies>
    <!-- What the generated code imports: Spring MVC annotations + ResponseEntity … -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
    <!-- … Bean Validation annotations (@NotNull, @Valid) … -->
    <dependency>
      <groupId>jakarta.validation</groupId>
      <artifactId>jakarta.validation-api</artifactId>
    </dependency>
    <!-- … @JsonProperty & co. (the annotations stayed in com.fasterxml even in Jackson 3) … -->
    <dependency>
      <groupId>com.fasterxml.jackson.core</groupId>
      <artifactId>jackson-annotations</artifactId>
    </dependency>
    <!-- … and @Generated. -->
    <dependency>
      <groupId>jakarta.annotation</groupId>
      <artifactId>jakarta.annotation-api</artifactId>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <!-- This module has no tests: every class in it is generated. Say so, instead of leaving it to chance.
           Surefire normally notices "no test classes" and does nothing — but an IDE creates target/test-classes
           here, Surefire then starts, and a tag filter (-Dgroups=lesson-NN) fails the build because this module
           has no JUnit on its test classpath. -->
      <plugin>
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-surefire-plugin</artifactId>
        <configuration>
          <skipTests>true</skipTests>
        </configuration>
      </plugin>
      <!-- A plugin EXECUTION: the `generate` goal, bound to the generate-sources phase, with this configuration.
           Every `./mvnw compile` (and later) therefore regenerates the Java from the contract first. -->
      <plugin>
        <groupId>org.openapitools</groupId>
        <artifactId>openapi-generator-maven-plugin</artifactId>
        <version>${openapi-generator.version}</version>
        <executions>
          <execution>
            <id>generate-ledger-api</id>
            <phase>generate-sources</phase>
            <goals>
              <goal>generate</goal>
            </goals>
            <configuration>
              <!-- Anchored on this module's directory: the plugin resolves a bare relative path against the CWD. -->
              <inputSpec>${project.basedir}/../../../libs/api-contract/openapi/ledger-api.yaml</inputSpec>
              <generatorName>spring</generatorName>
              <apiPackage>dev.ledger.api</apiPackage>
              <modelPackage>dev.ledger.api.model</modelPackage>
              <generateSupportingFiles>false</generateSupportingFiles>
              <generateApiTests>false</generateApiTests>
              <generateModelTests>false</generateModelTests>
              <generateApiDocumentation>false</generateApiDocumentation>
              <generateModelDocumentation>false</generateModelDocumentation>
              <!-- The contract's date-time values become java.time.Instant, the type our domain already uses. -->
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
    </plugins>
  </build>
</project>
```

6. **Print the Java.** Run the new module up to the printing phase; expect `BUILD SUCCESS` and a line `openapi-generator:7.27.0:generate (generate-ledger-api)`:

   ```bash
   ./mvnw -pl ledger-contract generate-sources
   ```

7. **Look at what was printed.** List the two output folders; expect the four interfaces and the twelve models shown in the section "What comes out, first". Then open `model/DepositRequest.java` in the IDE and find each row of the Worked example "Keyword by keyword".

   ```bash
   ls ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api/model
   ```

8. **Compile it.** This builds the parent and the new module and compiles the sixteen files; `-q` keeps Maven quiet unless something fails, so expect only the generator's own banner (a box of lines asking for donations) and a return to the prompt:

   ```bash
   ./mvnw -q -pl ledger-contract -am compile
   ```

9. **Check.** Press Check my work, or run `npm run check -- 24` in the course folder. It prints the Java from a clean module, reads the module order and your POM, inspects a few printed files, and compiles the module.
:::

## Takeaways

1. A code generator is the print shop of the contract: openapi-generator's `spring` press writes one Java interface per tag (the operations, with their paths and types, and no logic) and one class per schema, and Ledger keeps that output in its own module, `ledger-contract`, on the web side of lesson 07's line.
2. The printing is a plugin goal booked into the `generate-sources` phase by an execution, lesson 49's booking written from scratch: which worker, when, with what instructions; so every compile prints first, and the plugin hands its output folder to the compiler.
3. Printed code lives under `target/` and is an output like a class file: rewritten on every build, never edited, never committed; to change it, change the contract, and anchor every path a plugin reads on `${project.basedir}`.

## Suggested reading

- [openapi-generator — Maven plugin](https://openapi-generator.tech/docs/plugins): the minimal booking this lesson's POM grows from.
- [openapi-generator — spring generator options](https://openapi-generator.tech/docs/generators/spring): every option of the spring press with its default; the place to look up the ones this lesson called lookup.
- [openapi-generator-maven-plugin README](https://github.com/OpenAPITools/openapi-generator/blob/master/modules/openapi-generator-maven-plugin/README.md): the plugin's own parameters, including the compile source root and the type mappings.
- [Maven — Guide to configuring plug-ins](https://maven.apache.org/guides/mini/guide-configuring-plugins.html): the section on the executions tag says where an execution's instructions apply.
- [Maven — Guide to generating sources](https://maven.apache.org/guides/mini/guide-generating-sources.html): why generated code belongs in `generate-sources` and under `target/`.
