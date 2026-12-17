---
id: "24"
slug: "24-generate-spring-interfaces"
title: "Plugins and executions: generating Spring interfaces"
phase: 4
minutes: 75
concepts:
  - { name: "openapi-generator — Maven plugin", url: "https://openapi-generator.tech/docs/plugins" }
  - { name: "openapi-generator — spring generator options", url: "https://openapi-generator.tech/docs/generators/spring" }
  - { name: "openapi-generator-maven-plugin README (all parameters)", url: "https://github.com/OpenAPITools/openapi-generator/blob/master/modules/openapi-generator-maven-plugin/README.md" }
  - { name: "Maven — Guide to configuring plug-ins", url: "https://maven.apache.org/guides/mini/guide-configuring-plugins.html" }
  - { name: "Maven — Introduction to plugins", url: "https://maven.apache.org/guides/introduction/introduction-to-plugins.html" }
  - { name: "Maven — Guide to generating sources", url: "https://maven.apache.org/guides/mini/guide-generating-sources.html" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-contract/pom.xml"
prereqs: ["23", "08", "07", "02"]
figures: 5
---

:::questions
1. **Sixteen files nobody wrote.** `./mvnw -pl ledger-contract compile` logs `Compiling 16 source files with javac` in a module that has no `src/` folder at all. Where did the sixteen files come from, and who told `javac` to look there?
2. **Rewritten every time.** Run `generate-sources` twice without touching the YAML. The log says `writing file` sixteen times on the second run too, and an edit you made to `DepositRequest.java` in between is gone. Why is that the right behaviour?
3. **Works from one folder, fails from another.** With `<inputSpec>../../../libs/api-contract/openapi/ledger-api.yaml</inputSpec>`, running Maven from `apps/ledger-api` fails with `failed to read resource listing`. The path is correct relative to the POM. Relative to what is it being read?

*Write a guess for each before you read on. The first answer is a booking on a calendar. The second is the difference between a source and an output. The third is a folder Maven never told the plugin about.*
:::

Lesson 23 wrote `ledger-api.yaml`, and nothing reads it yet. Alice's 25.00 deposit still arrives in `ledger-app` as the hand-written record `DepositRequest(BigDecimal amount)` from lesson 11. This lesson adds a third Maven module, `ledger-contract`, that contains no hand-written code: on every build it turns the YAML into Java, `dev.ledger.api.AccountsApi` with its `deposit(Long id, DepositRequest depositRequest)` method and the model class `dev.ledger.api.model.DepositRequest`, and compiles them. Nothing uses those classes until lesson 25 makes the controllers implement them; today's job is to make them appear, reliably, in the right place and at the right moment.

## A phase does nothing until a goal is bound to it

Lesson 02 introduced the **default lifecycle**: an ordered list of **phases** (`validate`, `generate-sources`, `process-resources`, `compile`, `test`, `package`, …). Asking for a phase runs every earlier phase too. A phase is only a name, though. Work happens in **goals**, and a goal belongs to a **plugin**: "A Mojo is really just the Java implementation of a **goal** in Maven, and plug-ins consist of any number of goals / Mojos." You have been running goals all along: `compiler:compile` is bound to `compile` by default, `surefire:test` to `test`.

To make a plugin's goal run at a phase of your choosing, you add an **execution** to the POM. An execution names one or more goals, binds them to a phase, and carries the configuration for that run (Figure 24.1). openapi-generator's plugin has a goal called `generate`, and Ledger books it into `generate-sources`, the phase the lifecycle reserves for writing source code that `compile` will then read.

:::keyidea An execution is a booking on the build's calendar
A plugin is a contractor firm, a goal is one job on its price list, and an execution books that job for one day of the build, with written instructions. You never phone the firm; you run `./mvnw compile`, and the calendar reaches `generate-sources` on the way.
:::

```diagram
{
  "figure": "24.1",
  "caption": "An execution is the glue: it names one goal of the plugin, binds it to one phase, and carries the configuration for that run.",
  "look": "Look at where the configuration hangs: on the execution, not on the plugin. A second execution of the same plugin (lesson 38 adds one) gets its own `inputSpec` and generator without touching this one.",
  "type": "boxes",
  "width": 520,
  "height": 256,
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
    { "id": "out", "label": "dev.ledger.api.*", "sub": "target/generated-sources/openapi", "role": "backend", "mono": true, "x": 335, "y": 184, "w": 185, "h": 40 }
  ],
  "edges": [
    { "from": "plugin", "to": "exec", "label": "<executions>", "mono": true },
    { "from": "exec", "to": "goal", "label": "names", "via": [ { "x": 125, "y": 161 }, { "x": 52, "y": 161 } ] },
    { "from": "exec", "to": "phase", "label": "binds to", "via": [ { "x": 125, "y": 161 }, { "x": 190, "y": 161 } ] },
    { "from": "exec", "to": "spec", "label": "reads", "style": "muted" },
    { "from": "phase", "to": "out", "label": "writes", "style": "muted" }
  ],
  "notes": [ { "x": 115, "y": 234, "text": "runs when the build reaches it" } ]
}
```

An `<execution>` has an **`<id>`** (any name, unique per plugin; it shows up in the log as `(generate-ledger-api)`), a **`<phase>`**, a list of **`<goals>`** and an optional **`<configuration>`**. Configuration *inside* the execution applies only to that execution. Configuration directly under `<plugin>` applies to every execution and to command-line calls of the plugin; the Maven guide describes having "to move a configuration section outside of the executions section to apply it globally to all invocations of the plugin." The plugin's docs add that the `generate` goal's "default phase is `generate-sources` phase", so `<phase>` could be left out. Ledger writes it anyway: the binding is the point of the lesson, and the check asserts it.

:::yourturn Which runs generate?
From `apps/ledger-api`, which of these commands run the `generate` goal in `ledger-contract`? (a) `./mvnw -pl ledger-contract validate` (b) `./mvnw -pl ledger-contract generate-sources` (c) `./mvnw -pl ledger-contract test` (d) `./mvnw -pl ledger-contract clean`

---

(b) and (c). Asking for a phase runs every phase up to it, and `generate-sources` comes before `compile` and `test`. (a) stops at `validate`, the first phase: when we ran it, the only goal in the log was `enforcer:3.6.3:enforce (enforce-java)`, and no `target/` folder appeared. (d) runs the separate *clean* lifecycle, whose only work here is `clean:3.5.0:clean`, which deletes `target/`.
:::

## The module with no source folder

The new module's POM declares three things: the dependencies the *generated* code imports, the execution, and the fact that there is nothing to test. An excerpt of `apps/ledger-api/ledger-contract/pom.xml` at the solution tag, with the right-hand comments added for reading (the file's own comments are left out):

```xml
  <artifactId>ledger-contract</artifactId>
  <name>Ledger Contract</name>
  <description>Java interfaces and models GENERATED from libs/api-contract/openapi/ledger-api.yaml. Nothing in here is hand-written.</description>

  <properties>
    <spring-boot.run.skip>true</spring-boot.run.skip>             <!-- no main class here (lesson 07) -->
  </properties>

  <dependencies>
    <dependency>                                                   <!-- @RequestMapping, ResponseEntity -->
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
    <dependency>                                                   <!-- @NotNull, @Valid, @Pattern -->
      <groupId>jakarta.validation</groupId>
      <artifactId>jakarta.validation-api</artifactId>
    </dependency>
    <dependency>                                                   <!-- @JsonProperty: still com.fasterxml in Jackson 3 -->
      <groupId>com.fasterxml.jackson.core</groupId>
      <artifactId>jackson-annotations</artifactId>
    </dependency>
    <dependency>                                                   <!-- @Generated -->
      <groupId>jakarta.annotation</groupId>
      <artifactId>jakarta.annotation-api</artifactId>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <plugin>                                                     <!-- this module has no tests -->
        <groupId>org.apache.maven.plugins</groupId>
        <artifactId>maven-surefire-plugin</artifactId>
        <configuration>
          <skipTests>true</skipTests>
        </configuration>
      </plugin>
      <plugin>
        <groupId>org.openapitools</groupId>
        <artifactId>openapi-generator-maven-plugin</artifactId>
        <version>${openapi-generator.version}</version>           <!-- not in Boot's BOM: pinned in the parent -->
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
              <apiPackage>dev.ledger.api</apiPackage>                   <!-- the *Api interfaces -->
              <modelPackage>dev.ledger.api.model</modelPackage>         <!-- one class per schema -->
              <generateSupportingFiles>false</generateSupportingFiles>  <!-- no Application class, no pom -->
              <generateApiTests>false</generateApiTests>
              <generateModelTests>false</generateModelTests>
              <generateApiDocumentation>false</generateApiDocumentation>
              <generateModelDocumentation>false</generateModelDocumentation>
              <typeMappings>
                <typeMapping>DateTime=Instant</typeMapping>            <!-- date-time → Instant -->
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
```

The dependencies carry no `<scope>`, so they are `compile` scope, Maven's default (lesson 08): needed to compile this module and passed on to whoever depends on it. **`${project.basedir}`** is the directory holding this POM, `apps/ledger-api/ledger-contract`; three `..` climb to the workspace root. **`typeMappings`** replaces the Java type the generator would use for an OpenAPI type (without it, `date-time` becomes `OffsetDateTime`), and **`importMappings`** names the import the new type needs. Ledger's entities already store `Instant` (lesson 09), so lesson 25's mapper copies timestamps without converting them.

The Surefire block looks redundant, since every class in this module is generated and there is no `src/test` folder. Normally it is: Surefire sees no test classes and does nothing. But the embedded IDE's Java support creates `target/test-classes` when it imports the project, Surefire then starts, and the tag filters the later checks use fail on a module with no JUnit on its test classpath.

:::trap No test classes is not the same as no tests to run
Without the block, after the IDE had created the folder, a later check's command, `./mvnw test -Dgroups=lesson-31 -Dsurefire.failIfNoSpecifiedTests=false`, stopped on this module:

```text
[ERROR] Failed to execute goal org.apache.maven.plugins:maven-surefire-plugin:3.5.6:test (default-test) on project ledger-contract: groups/excludedGroups require TestNG, JUnit48+ or JUnit 5 (a specific engine required on classpath) on project test classpath
```

With it, the same command prints `Tests are skipped.` for `ledger-contract` and ends `BUILD SUCCESS`. Lesson 02's `-DskipTests` was typed on the command line and skipped every module's tests for that one run; `<skipTests>` in this POM skips only this module's, always, and says so to the next reader.
:::

:::trap A relative inputSpec is not relative to the POM
The plugin resolves a bare relative path against the directory Maven was *started* from. When we put `<inputSpec>../../../libs/…</inputSpec>` in the POM and ran `./mvnw -pl ledger-contract generate-sources` from `apps/ledger-api`, it failed with `[ERROR] failed to read resource listing` and `Code generation failed`: from `apps/ledger-api`, three `..` leave the workspace. An IDE or Nx may start Maven from yet another folder. `${project.basedir}` makes the path the same from everywhere (Figure 24.2).
:::

```diagram
{
  "figure": "24.2",
  "caption": "The same three `../` segments land outside the workspace when they start from the shell's folder, and at the workspace root when they start from the module.",
  "look": "Look at the first row of each column: that starting folder is the only difference, and it is chosen by whoever ran Maven, not by the POM.",
  "type": "compare",
  "width": 520,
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

:::tryit Ask Maven what the plugin received
From `apps/ledger-api`, run `./mvnw -X -pl ledger-contract generate-sources | grep -E "\(f\) (inputSpec|addCompileSourceRoot)"`. **`-X`** switches on Maven's debug output, which prints every parameter a goal receives, each prefixed `(f)`.

**Predict first.** Will `inputSpec` be printed as you wrote it, with `${project.basedir}`, or expanded? And what is `addCompileSourceRoot`, which you never set?

**Where to look.** The two `(f)` lines. When we ran it: `(f) inputSpec = …/ledger-contract/../../../libs/api-contract/openapi/ledger-api.yaml`, an absolute path, and `(f) addCompileSourceRoot = true`, a default you meet in the next section.
:::

## What compile does to the disk, step by step

Now the first opening question. Here is what happens when you type `./mvnw -pl ledger-contract compile`, read from the real log:

:::worked Sixteen files appear and compile
Trace `./mvnw -pl ledger-contract compile` from a clean module. Which goal writes which files, and how does `javac` find them?

**Solution.** One log line per goal, in order:

| Phase | Log line | On disk afterwards |
|---|---|---|
| `validate` | `enforcer:3.6.3:enforce (enforce-java)` | nothing: the Java version is checked (lesson 02) |
| `generate-sources` | `openapi-generator:7.27.0:generate (generate-ledger-api)` | `target/generated-sources/openapi/src/main/java/dev/ledger/api/`: 4 interfaces, 12 models |
| `process-resources` | `resources:3.5.0:resources (default-resources)` | nothing: the module has no resources |
| `compile` | `compiler:3.15.0:compile (default-compile)`, `Compiling 16 source files with javac [debug parameters release 21]` | `target/classes/dev/ledger/api/…`: 16 `.class` files |

`javac` found the generated folder because the plugin registered it as a **compile source root**: its `addCompileSourceRoot` parameter, "Add the output directory to the project as a source root, so that the generated java types are compiled", defaults to `true`. No extra plugin is needed. The run ended `BUILD SUCCESS` in 1.6 s.
:::

Figure 24.3 shows the same three moments as snapshots of the module's folder. The four interfaces are `AccountsApi`, `BankApi`, `TransactionsApi` and `TransfersApi`, one per tag; the twelve models are `Account`, `BankInfo`, `DepositRequest`, `FieldError`, `OpenAccountRequest`, `PageMeta`, `ProblemDetail`, `Transaction`, `TransactionPage`, `TransactionType`, `Transfer` and `TransferRequest`, one per schema except `Money`.

```diagram
{
  "figure": "24.3",
  "caption": "`ledger-contract` after `clean`, after `generate-sources` and after `compile`: the generator writes sources the module never had, and `javac` turns them into classes.",
  "look": "Look at panel (a): the only file in the module is the POM. Each later panel's crimson arrow is the one step that ran. Everything in (b) and (c) can be deleted and rebuilt from the YAML, which is why none of it is committed.",
  "type": "panels",
  "width": 520,
  "columns": 1,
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

In the full reactor the module builds first, which is why lesson 25 can make `ledger-app` depend on it. Running `./mvnw validate` prints the order `Ledger API (parent) [pom]` → `Ledger Contract [jar]` → `Ledger Core [jar]` → `Ledger App [jar]` (Figure 24.4).

```diagram
{
  "figure": "24.4",
  "caption": "In the reactor, `ledger-contract` generates and compiles first, so the modules after it compile against fresh interfaces.",
  "look": "Look at the crimson segment: it exists only in the `ledger-contract` row. `ledger-core` and `ledger-app` have no `generate-sources` work; from lesson 25 on, `ledger-app` receives the result as an ordinary dependency.",
  "type": "timeline",
  "width": 520,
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

## Generated code is an output, like a .class file

Everything under `target/` is disposable: `./mvnw clean` deletes it, and the next build recreates it. The generator does not even check whether the YAML changed. Its `skipIfSpecIsUnchanged` parameter defaults to `false`, so every run rewrites all sixteen files, and each one carries `@Generated(…, date = "…")` with the time it was written.

:::keyidea Change the contract, never the generated file
The YAML and the POM are the sources; the sixteen `.java` files are a build output, like the `.class` files beside them. They live under `target/`, are regenerated on every build, and are never edited or committed. To change them, change the contract or the plugin configuration.
:::

:::yourturn The edit that vanished
Append the line `// my edit` to `target/generated-sources/openapi/src/main/java/dev/ledger/api/model/DepositRequest.java`, then run `./mvnw -pl ledger-contract generate-sources | grep -c "writing file"`. (a) What number does it print? (b) Is your line still there? (c) What does `git status` say about the file, before and after?

---

(a) `16`: when we ran it, every file was written again, the edited one included. (b) No: the new `DepositRequest.java` ends with the generator's closing brace, and the edit is gone. (c) Nothing, both times. The root `.gitignore` contains `target/` (line 52 at this tag), so git never sees anything in it. This is the behaviour you want: if a generated file could be edited and kept, the Java and the YAML could disagree, and the contract would stop being the single source.
:::

## DepositRequest.java, annotation by annotation

What did the generator make of the deposit body? The relevant part of `model/DepositRequest.java`, as generated at this tag, is short:

```java
public class DepositRequest {

  private BigDecimal amount;                                 // Money (string/number) → BigDecimal

  public DepositRequest() { super(); }
  public DepositRequest(BigDecimal amount) { this.amount = amount; }   // "only required parameters"

  public DepositRequest amount(BigDecimal amount) {          // fluent setter, returns this
    this.amount = amount;
    return this;
  }

  @NotNull @Valid @Pattern(regexp = "^-?\\d+\\.\\d{2}$")
  @JsonProperty("amount")
  public BigDecimal getAmount() { return amount; }
  // setAmount, equals, hashCode, toString
}
```

(Excerpt: constructors and the getter are reformatted onto single lines; the generated file spreads them over several.) Figure 24.5 lays out where each piece came from.

```diagram
{
  "figure": "24.5",
  "caption": "Three lines of schema become a class: a field, two constructors, a fluent setter and an annotated getter.",
  "look": "Look at the crimson getter: its `@Pattern` came from `Money`'s pattern, and it sits on a `BigDecimal`. It compiles today; lesson 25 shows what it does when a request arrives.",
  "type": "boxes",
  "width": 520,
  "height": 236,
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
For each schema keyword that touches `amount`, which line of `DepositRequest.java` did it produce?

**Solution.** One row per keyword:

| Keyword in the YAML | Generated Java |
|---|---|
| `type: string, format: number` (via `$ref Money`) | field and getter typed `BigDecimal` |
| `required: [amount]` | `@NotNull` on the getter, and the one-argument constructor |
| `$ref` to a schema | `@Valid` on the getter (cascade validation into the value) |
| `pattern: '^-?\d+\.\d{2}$'` on `Money` | `@Pattern(regexp = "^-?\\d+\\.\\d{2}$")` |
| property name `amount` | `@JsonProperty("amount")`, `getAmount`, `setAmount`, `amount(…)` |

`Money` itself produced no class: a `$ref` to a schema that is not an object is inlined into each property that uses it. When we compiled, all sixteen files compiled, `@Pattern` on a `BigDecimal` included. Bean Validation only checks `@Pattern` on character sequences, so that annotation is a time bomb with a fuse that lesson 25 lights.
:::

The options in `<configOptions>` each change what you just read. Their descriptions come from the generator's documentation page:

| Option | Default | Ledger | What it changes |
|---|---|---|---|
| `interfaceOnly` | `false` | `true` | "only API interface stubs without the server files": no controllers, no `Application` |
| `useSpringBoot4` | `false` | `true` | Boot 4 dependencies and `jakarta` imports |
| `useTags` | `false` | `true` | "use tags for creating interface and controller classnames": `AccountsApi` |
| `skipDefaultInterface` | `false` | `true` | no "default implementations": every method is abstract |
| `openApiNullable` | `true` | `false` | no `JsonNullable<…>` wrapper and no extra library |
| `documentationProvider`, `annotationLibrary` | `springdoc`, `swagger2` | `none` | no Swagger annotations (lesson 27 adds springdoc separately) |
| `useBeanValidation` | `true` | `true` | `@NotNull`, `@Valid`, `@Pattern`… from the schema |
| `useResponseEntity` | `true` | `true` | methods return `ResponseEntity<T>`, so the controller chooses `201` |

The deposit operation, as generated into `AccountsApi.java` (excerpt):

```java
@Validated
public interface AccountsApi {                               // useTags: tag "Accounts" + "Api"

    String PATH_DEPOSIT = "/api/accounts/{id}/deposits";
    @RequestMapping(
        method = RequestMethod.POST,
        value = AccountsApi.PATH_DEPOSIT,
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    ResponseEntity<Transaction> deposit(                     // operationId; abstract (skipDefaultInterface)
         @PathVariable("id") Long id,
         @Valid @RequestBody DepositRequest depositRequest
    );
    // … getAccount, listAccounts, openAccount
}
```

:::yourturn Predict the annotations
Without opening the files, predict for each getter whether it carries `@NotNull`, then check in `target/generated-sources`. (a) `Account.getId()` (b) `Transaction.getId()` (c) `Account.getBalance()`. Hint: compare the two `id` properties in the YAML.

---

(a) No `@NotNull`, only `@JsonProperty("id")`: `Account.id` is `readOnly: true`, and the generator drops the not-null rule for read-only properties, because a client creating an account never sends an id. (b) Yes, `@NotNull`: `Transaction.id` is required and not read-only. (c) Yes, `@NotNull @Valid` plus, at this tag, the same `@Pattern` as `DepositRequest.getAmount()`, since `balance` also points at `Money`. All three are what we saw in the generated files.
:::

:::yourturn A second booking
Lesson 38 will generate a second client from a different YAML file with the same plugin. Where should that run's `inputSpec` and `generatorName` go: inside a new `<execution>`, or directly under `<plugin>`? What would go wrong with the other choice?

---

Inside a new `<execution>` with its own `<id>`, because configuration inside an execution applies only to that execution. If both `inputSpec`s were put directly under `<plugin>`, there could be only one value, shared by every execution, and both runs would read the same file. Settings genuinely common to both runs, such as `generateApiTests=false`, could move up to `<plugin>` to avoid repeating them.
:::

## Your task

:::recipe
Work in `apps/ledger-api`. The start tag adds no files: the step is a new module.

1. **Parent `pom.xml`**: in `<properties>`, after `<java.version>`, add `<openapi-generator.version>7.27.0</openapi-generator.version>` (the same version as `openapitools.json`).
2. **Parent `pom.xml`**: add `<module>ledger-contract</module>` as the **first** entry in `<modules>`.
3. Create **`ledger-contract/pom.xml`**: the same XML header and `<parent>` block as `ledger-core/pom.xml`, then everything in the excerpt above, including the `maven-surefire-plugin` block with `<skipTests>true</skipTests>` as the first plugin (the check asks for it). There is no `src/` folder.
4. Generate: `./mvnw -pl ledger-contract generate-sources`, then `ls ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api/model`. Open `model/DepositRequest.java` and find each row of the "Keyword by keyword" table.
5. Compile: `./mvnw -q -pl ledger-contract -am compile`.
6. Press **Check my work** (or `npm run check -- 24 --repo practice`).
:::

Checked on the answer key: step 4 lists `AccountsApi.java BankApi.java TransactionsApi.java TransfersApi.java model` and the twelve models; `help:effective-pom` shows the execution `generate-ledger-api` with `<phase>generate-sources</phase>` and `<goal>generate</goal>`. **Check my work** runs `clean generate-sources` and looks for `AccountsApi.java` and `model/Account.java`; reads the module order (contract, core, app), your POM (the Surefire `skipTests` block, pinned version, phase, goal, `${project.basedir}` input, `spring`, the options above, the `Instant` mappings, both packages) and the generated code (`private BigDecimal balance`, `private Instant openedAt`, `ResponseEntity<Account> getAccount(`, no `default ResponseEntity` bodies); then runs `./mvnw -pl ledger-contract -am compile`.

:::answers
1. From the `generate` goal of openapi-generator's plugin, which the execution `generate-ledger-api` binds to `generate-sources`; it writes them to `target/generated-sources/openapi`. The same plugin registers that folder as a compile source root (`addCompileSourceRoot`, default `true`), so the `compile` phase that follows hands them to `javac`.
2. The sixteen files are an output of the YAML, like `.class` files are an output of `.java` files. Rewriting them on every run (`skipIfSpecIsUnchanged` defaults to `false`) guarantees they match the contract, and an edit to them is lost by design. They live under `target/`, which git ignores.
3. Against the directory Maven was started from. From `apps/ledger-api`, `../../../` leaves the workspace. `${project.basedir}` is the module's own folder, so the path resolves the same from a shell, an IDE or Nx; `-X` shows the expanded value.

*The contract is the source; everything the generator writes is as disposable as a compiled class.*
:::

## Takeaways

1. A plugin's goal runs only where an `<execution>` binds it to a phase; configuration inside the execution belongs to that run alone.
2. `ledger-contract` has no source folder: on every build, `generate-sources` rewrites sixteen `.java` files under `target/` from the YAML and `compile` compiles them. They are outputs, never edited or committed.
3. Each schema keyword becomes a piece of Java (`required` → `@NotNull`, `$ref Money` → `BigDecimal`, `pattern` → `@Pattern`), and anchoring `inputSpec` on `${project.basedir}` makes the build independent of where it was started.

## Suggested reading

- [Maven — Introduction to plugins](https://maven.apache.org/guides/introduction/introduction-to-plugins.html): goals and Mojos, in one page.
- [Maven — Guide to configuring plug-ins](https://maven.apache.org/guides/mini/guide-configuring-plugins.html): the "Using the executions Tag" section, on execution ids and where configuration applies.
- [Maven — Guide to generating sources](https://maven.apache.org/guides/mini/guide-generating-sources.html): why generated code belongs in `generate-sources` and under `target/`.
- [openapi-generator — Maven plugin](https://openapi-generator.tech/docs/plugins): the minimal `generate` execution this lesson extends.
- [openapi-generator-maven-plugin README](https://github.com/OpenAPITools/openapi-generator/blob/master/modules/openapi-generator-maven-plugin/README.md): every parameter, including `addCompileSourceRoot`, `typeMappings` and `skipIfSpecIsUnchanged`.
- [openapi-generator — spring generator options](https://openapi-generator.tech/docs/generators/spring): the source of the options table.
