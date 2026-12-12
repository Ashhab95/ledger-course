---
id: "24"
slug: "24-generate-spring-interfaces"
title: "Plugins and executions: generating Spring interfaces"
phase: 4
minutes: 65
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
figures: 2
---

## The one thing to remember

A Maven **plugin** is a bundle of **goals**; an **execution** books one goal into one **phase** of the lifecycle, with its own configuration. Ledger's new module `ledger-contract` contains no Java at all: it has one execution that runs openapi-generator's `generate` goal in the `generate-sources` phase. So every `compile`, `test` or `package` first rewrites `target/generated-sources/openapi` from `ledger-api.yaml`, and then compiles what it wrote. The YAML is what you commit; the Java is rebuilt every time.

:::keyidea
**Generated code is a build output, like a `.class` file.** It lives under `target/`, is regenerated on every build, and is never edited or committed. To change it, change the contract or the plugin configuration.
:::

## Questions this lesson answers

1. What are a plugin, a goal, an execution and a phase, and how do they fit together?
2. When exactly is the Java generated, where does it land, and how does `javac` find it?
3. Why must `inputSpec` start with `${project.basedir}`?
4. What does each generator option change in the Java you get?

## Plugins, goals, executions, phases

*How does a tool you never call by hand end up running on every build?*

:::intuition
**A plugin is a contractor firm, a goal is one job on its price list, and an execution is a booking: "do *this* job, on *this* day of the build, with *these* instructions".** Ledger books the openapi-generator firm for its `generate` job on the `generate-sources` day. You never phone them yourself; you just run `./mvnw compile`, and the calendar (the lifecycle) reaches that day.
:::

From lesson 02: the default lifecycle is an ordered list of **phases** (`validate`, `generate-sources`, `process-resources`, `compile`, `test`, `package`, …). Asking for a phase runs every earlier phase too. A phase does nothing by itself; work happens only in the goals bound to it.

:::docs https://maven.apache.org/guides/introduction/introduction-to-plugins.html
"A Mojo is really just the Java implementation of a **goal** in Maven, and plug-ins consist of any number of goals / Mojos."
:::

```diagram
{
  "figure": "4.4",
  "caption": "An execution is the glue: it names one goal of the plugin, binds it to one phase, and carries the configuration for that run.",
  "look": "Look at where the configuration hangs: on the execution, not on the plugin. A second execution of the same plugin (lesson 38 adds one) gets its own inputSpec and generator without touching this one.",
  "type": "boxes",
  "width": 520,
  "height": 230,
  "legend": [
    { "role": "build", "label": "Maven / plugin" },
    { "role": "infra", "label": "files" },
    { "role": "backend", "label": "generated Java" }
  ],
  "nodes": [
    { "id": "plugin", "label": "openapi-generator-maven-plugin", "sub": "7.27.0 · goals: generate, …", "role": "build", "mono": true, "x": 0, "y": 0, "w": 250, "h": 46 },
    { "id": "exec", "label": "<execution>", "sub": "id generate-ledger-api", "role": "build", "mono": true, "accent": true, "x": 0, "y": 92, "w": 250, "h": 46 },
    { "id": "goal", "label": "goal: generate", "role": "build", "mono": true, "x": 0, "y": 184, "w": 115, "h": 40 },
    { "id": "phase", "label": "phase: generate-sources", "role": "build", "mono": true, "x": 125, "y": 184, "w": 175, "h": 40 },
    { "id": "spec", "label": "ledger-api.yaml", "sub": "inputSpec", "role": "infra", "mono": true, "x": 330, "y": 92, "w": 190, "h": 46 },
    { "id": "out", "label": "dev.ledger.api.*", "sub": "target/generated-sources/openapi", "role": "backend", "mono": true, "x": 330, "y": 184, "w": 190, "h": 40 }
  ],
  "edges": [
    { "from": "plugin", "to": "exec", "label": "<executions>", "mono": true },
    { "from": "exec", "to": "spec", "label": "reads", "style": "muted" },
    { "from": "phase", "to": "out", "label": "writes", "style": "muted" }
  ],
  "notes": [ { "x": 270, "y": 160, "text": "runs when the build reaches it" } ]
}
```

:::jargon execution id, plugin vs execution configuration
An **`<execution>`** has an **`<id>`** (any name, unique per plugin in a POM; shows up in the log as `(generate-ledger-api)`), a **`<phase>`**, a list of **`<goals>`** and an optional **`<configuration>`**. Configuration **inside** the execution applies only to that execution; configuration **directly under `<plugin>`** applies to every execution and to command-line calls of the plugin. The Maven guide puts it as having "to move a configuration section outside of the executions section to apply it globally to all invocations of the plugin."
:::

The plugins page says the `generate` goal's "default phase is `generate-sources` phase", so `<phase>` could be omitted. Ledger writes it anyway: the binding is the lesson, and the check asserts it.

## When and where the Java appears

*What happens, step by step, when you type `./mvnw -pl ledger-contract compile`?*

1. **`validate`**: the parent's enforcer checks the Java version (lesson 02).
2. **`generate-sources`**: `openapi-generator:7.27.0:generate (generate-ledger-api)` reads the YAML and writes 16 files under `ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api/`: four interfaces (`AccountsApi`, `BankApi`, `TransactionsApi`, `TransfersApi`) and twelve models in `model/`.
3. The plugin **adds that folder as a compile source root**: its `addCompileSourceRoot` parameter (README: "Add the output directory to the project as a source root, so that the generated java types are compiled") defaults to `true`. No `build-helper` plugin needed.
4. **`process-resources`**, then **`compile`**: `javac` compiles your `src/main/java` (empty here) plus the generated root.

Checked: `./mvnw -pl ledger-contract compile` logs `--- openapi-generator:7.27.0:generate (generate-ledger-api) @ ledger-contract ---`, then `--- compiler:3.15.0:compile (default-compile) @ ledger-contract ---` and `Compiling 16 source files with javac [debug parameters release 21]`.

```diagram
{
  "figure": "4.5",
  "caption": "In the reactor, ledger-contract generates and compiles first, so the modules after it compile against fresh interfaces.",
  "look": "Look at the crimson segment: it exists only in the ledger-contract row. ledger-core and ledger-app have no generate-sources work; they receive the result as an ordinary dependency (from lesson 25 on).",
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

Checked: `./mvnw validate` prints the reactor order `Ledger API (parent) [pom]` → `Ledger Contract [jar]` → `Ledger Core [jar]` → `Ledger App [jar]`.

:::gotcha
**`target/` is disposable, so never edit a generated file.** `./mvnw clean` deletes it, and the next build overwrites it anyway: every run rewrites all 16 files (the log says `writing file …` 16 times, even when the YAML did not change). Each file also carries `@Generated(…, date = "…")` with the generation time, which is one more reason it never belongs in git.
:::

## The module POM

*What does a module that contains only generated code need?*

The dependencies are exactly what the generated imports need, nothing more:

**`apps/ledger-api/ledger-contract/pom.xml`** (new)
```xml
<project …>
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
    <spring-boot.run.skip>true</spring-boot.run.skip>          <!-- ← no main class here (lesson 07) -->
  </properties>

  <dependencies>
    <dependency>                                                <!-- ← @RequestMapping, ResponseEntity, @Validated -->
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
    <dependency>                                                <!-- ← @NotNull, @Valid, @Pattern, @DecimalMin -->
      <groupId>jakarta.validation</groupId>
      <artifactId>jakarta.validation-api</artifactId>
    </dependency>
    <dependency>                                                <!-- ← @JsonProperty: still com.fasterxml in Jackson 3 -->
      <groupId>com.fasterxml.jackson.core</groupId>
      <artifactId>jackson-annotations</artifactId>
    </dependency>
    <dependency>                                                <!-- ← @Generated -->
      <groupId>jakarta.annotation</groupId>
      <artifactId>jakarta.annotation-api</artifactId>
    </dependency>
  </dependencies>

  <build>
    <plugins>
      <plugin>
        <groupId>org.openapitools</groupId>
        <artifactId>openapi-generator-maven-plugin</artifactId>
        <version>${openapi-generator.version}</version>        <!-- ← not in Boot's BOM: pinned in the parent -->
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
              <apiPackage>dev.ledger.api</apiPackage>               <!-- ← the *Api interfaces -->
              <modelPackage>dev.ledger.api.model</modelPackage>     <!-- ← the schema classes -->
              <generateSupportingFiles>false</generateSupportingFiles>  <!-- ← no Application class, no pom -->
              <generateApiTests>false</generateApiTests>
              <generateModelTests>false</generateModelTests>
              <generateApiDocumentation>false</generateApiDocumentation>
              <generateModelDocumentation>false</generateModelDocumentation>
              <typeMappings>
                <typeMapping>DateTime=Instant</typeMapping>        <!-- ← date-time → Instant, not OffsetDateTime -->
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

**`${project.basedir}`** is the directory holding this POM (`apps/ledger-api/ledger-contract`); three `..` climb to the workspace root. **`typeMappings`** replaces the type the generator would use for an OpenAPI type (`DateTime` defaults to `OffsetDateTime`); **`importMappings`** tells it which import that new type needs. Ledger's entities already use `Instant` (lesson 09), so the mapper in lesson 25 copies values without converting.

:::gotcha
**A bare relative `inputSpec` is resolved against the directory you ran Maven from, not the module.** Checked: with `<inputSpec>../../../libs/…</inputSpec>`, `./mvnw -pl ledger-contract generate-sources` run from `apps/ledger-api` fails with `[ERROR] failed to read resource listing` and `Code generation failed`, because from there `../../..` leaves the workspace. Anchor it on `${project.basedir}`. To see what the plugin really received, run with **`-X`** (debug output): it prints `(f) inputSpec = …/ledger-contract/../../../libs/api-contract/openapi/ledger-api.yaml`.
:::

## What each option does to the Java

*Why these `configOptions` and not the defaults?*

| Option (spring generator) | Default | Ledger | Effect on the generated code |
|---|---|---|---|
| `interfaceOnly` | `false` | `true` | interfaces only; no controller classes, no `Application` |
| `useSpringBoot4` | `false` | `true` | Boot 4 / Jakarta imports |
| `useTags` | `false` | `true` | one interface per tag: `AccountsApi`, not one per path prefix |
| `skipDefaultInterface` | `false` | `true` | abstract methods: a missing method is a compile error, not a runtime 501 |
| `openApiNullable` | `true` | `false` | plain types, no `JsonNullable<…>` wrapper |
| `documentationProvider` / `annotationLibrary` | `springdoc` / `swagger2` | `none` / `none` | no Swagger annotations (lesson 27 adds springdoc separately) |
| `useBeanValidation` | `true` | `true` | `@Valid`, `@NotNull`, `@Min`… from the schema |
| `useResponseEntity` | `true` | `true` | methods return `ResponseEntity<T>`, so you choose 201 + `Location` |

The `deposit` operation from lesson 23, as generated:

**`ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api/AccountsApi.java`** (excerpt)
```java
@Generated(value = "org.openapitools.codegen.languages.SpringCodegen", date = "…", comments = "Generator version: 7.27.0")
@Validated                                                   // ← Spring method validation for @Min on query params
public interface AccountsApi {                               // ← useTags: tag "Accounts" + "Api"

    String PATH_DEPOSIT = "/api/accounts/{id}/deposits";
    @RequestMapping(
        method = RequestMethod.POST,
        value = AccountsApi.PATH_DEPOSIT,                    // ← the full path: no class-level prefix needed
        produces = { "application/json", "application/problem+json" },
        consumes = { "application/json" }
    )
    ResponseEntity<Transaction> deposit(                     // ← operationId; abstract (skipDefaultInterface)
         @PathVariable("id") Long id,                        // ← AccountId: integer/int64 → Long
         @Valid @RequestBody DepositRequest depositRequest   // ← required body, validated
    );
    // … getAccount, listAccounts, openAccount
}
```

:::worked Tracing `Account` from YAML to Java (and, in lesson 26, to TypeScript)
Input: the `Account` schema, `required: [id, ownerName, balance, openedAt]`. Output: `dev/ledger/api/model/Account.java` (real, trimmed). One row per property:

| YAML | Java field | Getter annotations | TypeScript (lesson 26) |
|---|---|---|---|
| `id: integer, int64, readOnly` | `Long id` | `@JsonProperty("id")` only: readOnly drops `@NotNull` | `readonly id: number` |
| `ownerName: string` | `String ownerName` | `@NotNull` | `ownerName: string` |
| `balance: $ref Money` (string/number + `pattern`) | `BigDecimal balance` | `@NotNull @Valid @Pattern(regexp = "^-?\\d+\\.\\d{2}$")` | `balance: string` |
| `openedAt: string, date-time` | `Instant openedAt` (typeMappings) | `@NotNull @Valid` + field `@DateTimeFormat` | `openedAt: string` |

Around the fields the generator writes a no-arg constructor, a constructor with the required properties, fluent setters (`new Account().id(1L).balance(…)`, used in lesson 25), getters/setters, `equals`, `hashCode` and `toString`. The `Money` schema itself produces **no class**: a `$ref` to a non-object schema is inlined into each property that uses it. Notice the `@Pattern` on a `BigDecimal`: it compiles, but lesson 25 shows it blowing up at runtime.
:::

:::docs https://openapi-generator.tech/docs/generators/spring
`skipDefaultInterface`: "Whether to skip generation of default implementations for java8 interfaces". `interfaceOnly`: "Whether to generate only API interface stubs without the server files."
:::

## Your task

:::recipe
Work in `apps/ledger-api`. The start tag adds no files: the step is a new module.

1. **Parent `pom.xml`**: in `<properties>`, after `<java.version>`, add `<openapi-generator.version>7.27.0</openapi-generator.version>` (the same version as `openapitools.json`).
2. **Parent `pom.xml`**: add `<module>ledger-contract</module>` as the **first** entry in `<modules>`.
3. Create **`ledger-contract/pom.xml`** exactly as shown above (the `<project …>` line is the same XML header as `ledger-core/pom.xml`). There is no `src/` folder: this module has no hand-written code.
4. Generate: `./mvnw -pl ledger-contract generate-sources`, then `ls ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api/model`. Open `model/Account.java` and find the four rows of the worked example.
5. Compile: `./mvnw -q -pl ledger-contract -am compile`.
6. Press **Check my work**.
:::

Checked: step 4 lists `AccountsApi.java BankApi.java TransactionsApi.java TransfersApi.java model` and 12 models (`Account`, `BankInfo`, `DepositRequest`, `FieldError`, `OpenAccountRequest`, `PageMeta`, `ProblemDetail`, `Transaction`, `TransactionPage`, `TransactionType`, `Transfer`, `TransferRequest`); `help:effective-pom` shows the execution `generate-ledger-api` with `<phase>generate-sources</phase>` and `<goal>generate</goal>`.

What **Check my work** runs:

- **generate-sources produces dev.ledger.api.\*Api interfaces and models**: `./mvnw -q -pl ledger-contract clean generate-sources`, then asserts `AccountsApi.java` and `model/Account.java` exist.
- **ledger-contract module first in the reactor; plugin execution bound to generate-sources with the right generator options; generated models use BigDecimal + Instant**: `help:evaluate` reads the module order (contract, core, app); the script reads your POM for the plugin, a pinned version, `<phase>generate-sources</phase>`, `<goal>generate</goal>`, the `${project.basedir}` input spec, `spring`, the six `configOptions` above, the `Instant` mappings and both packages; then it reads the generated code: `private BigDecimal balance`, `private Instant openedAt`, `@NotNull`, all four interfaces, `ResponseEntity<Account> getAccount(`, and no `default ResponseEntity` bodies.
- **./mvnw -pl ledger-contract -am compile passes**: the generated root really compiles.

## Where this fits

Nothing uses `ledger-contract` yet: `ledger-app` still has its hand-written controllers and records. Lesson 25 adds the dependency, makes each controller `implements` its interface, and deletes the records in favour of the models you just generated.

## Answers to the opening questions

1. **A plugin is a set of goals; a goal is one unit of work; a phase is a step of the lifecycle; an execution binds a goal to a phase with its own configuration.** Here: the plugin's `generate` goal, bound to `generate-sources` by the execution `generate-ledger-api`.
2. **At `generate-sources`, on every build that reaches it**, into `ledger-contract/target/generated-sources/openapi`. The plugin adds that folder as a compile source root (`addCompileSourceRoot`, default `true`), so `compile` picks it up with no extra configuration.
3. **The plugin resolves a bare relative path against the working directory**, which differs between `./mvnw` from `apps/ledger-api` and an IDE or Nx run. `${project.basedir}` makes it absolute.
4. **`interfaceOnly` + `useTags`** give one interface per tag, **`skipDefaultInterface`** makes every operation abstract, **`useBeanValidation`** turns schema rules into annotations, **`useResponseEntity`** wraps returns, **`openApiNullable=false`** and the two `none`s keep the code free of extra libraries, and **`typeMappings`** turns `date-time` into `Instant`.
