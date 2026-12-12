---
id: "07"
slug: "07-maven-reactor"
title: "The reactor: multi-module builds and module selection"
phase: 1
minutes: 60
concepts:
  - { name: "Maven — Guide to working with multiple modules", url: "https://maven.apache.org/guides/mini/guide-multiple-modules.html" }
  - { name: "Maven — Project inheritance vs project aggregation", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation" }
  - { name: "Maven 3.9.15 — Command line options", url: "https://maven.apache.org/ref/3.9.15/maven-embedder/cli.html" }
  - { name: "Surefire — Running a single test", url: "https://maven.apache.org/surefire/maven-surefire-plugin/examples/single-test.html" }
  - { name: "Spring Boot Maven Plugin — spring-boot:run (skip)", url: "https://docs.spring.io/spring-boot/maven-plugin/run.html" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-core/pom.xml"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/InMemoryAccountRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountNotFoundException.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/support/ReferenceGenerator.java"
  - "apps/ledger-api/ledger-core/src/test/java/dev/ledger/account/AccountServiceTest.java"
  - "apps/ledger-api/project.json"
prereqs: ["03", "06"]
figures: 2
---

## The one thing to remember

A multi-module build is **one Maven run over several projects**, sorted so that every module is built after the modules it needs. Inside that run, called the **reactor**, `ledger-app` gets `ledger-core`'s classes straight from `ledger-core/target`. Outside it, Maven can only look in repositories (your `~/.m2` folder, then Maven Central), and nobody ever put `ledger-core` there. That single fact explains every module-selection flag: `-pl` picks modules, `-am` adds what they depend on, `-amd` adds what depends on them.

:::keyidea
**A sibling module is visible only if it is in the same reactor run (or was installed into `~/.m2` earlier).** When `-pl ledger-app` alone fails with "Could not find artifact dev.ledger:ledger-core", add `-am`; do not reach for `install`.
:::

## Questions this lesson answers

1. Right after the split, why does `./mvnw -pl ledger-app test` fail while `./mvnw test` works?
2. In which order are the modules built, and who decides it: you or Maven?
3. How do you run exactly one test class (or one test method) in exactly one module?

## Why split the backend into modules

*What does a second module buy you?*

:::intuition
**A module is a department with its own door.** The back office (`ledger-core`: accounts, rules, money) and the front counter (`ledger-app`: HTTP, JSON, `main`). The counter calls the back office; the back office never walks to the counter. Maven enforces the direction: `ledger-core`'s POM has no web dependency, so a controller class would not even compile there. Python analogy: a uv or Poetry workspace where `app` depends on the local `core` package by path.
:::

What moves, and what stays. **Packages do not change**; only the module directory does.

| Moves to `ledger-core` | Stays in `ledger-app` |
|---|---|
| `dev.ledger.account`: `Account`, `AccountRepository`, `InMemoryAccountRepository`, `AccountService`, `AccountNotFoundException` | `LedgerApplication`, `DemoDataLoader` |
| `dev.ledger.config.LedgerProperties` | `dev.ledger.config.LedgerConfig` (the `Clock` bean) |
| `dev.ledger.support.ReferenceGenerator` | controllers, request/response records, `ApiExceptionHandler` |
| test: `AccountServiceTest` | tests: controller tests, `ReactorSmokeTest` (new) |

Component scanning still finds `AccountService`: it scans the *package* `dev.ledger`, and after the split that package is spread over two classpath entries. The start tag's `ReactorSmokeTest` proves where the class now comes from: `AccountService.class.getProtectionDomain().getCodeSource().getLocation()` must contain `ledger-core`.

```diagram
{
  "figure": "1.16",
  "caption": "The parent aggregates two modules; the only dependency between them points from ledger-app to ledger-core.",
  "look": "Look at what is missing: no arrow leaves ledger-core towards ledger-app or the web starter, so nothing in the domain can import a controller, Jackson or Tomcat.",
  "type": "boxes",
  "height": 276,
  "legend": [
    { "role": "build", "label": "parent POM" },
    { "role": "backend", "label": "our jar module" },
    { "role": "infra", "label": "external artifact" },
    { "line": "dashed", "label": "listed in <modules>" }
  ],
  "nodes": [
    { "id": "parent", "label": "ledger-api", "sub": "parent · packaging pom", "x": 160, "y": 0, "w": 200, "h": 44, "role": "build", "mono": true },
    { "id": "core", "label": "ledger-core", "sub": "domain · services · jar", "x": 10, "y": 110, "w": 180, "h": 48, "role": "backend", "mono": true },
    { "id": "app", "label": "ledger-app", "sub": "controllers · main · jar", "x": 325, "y": 110, "w": 180, "h": 48, "role": "backend", "mono": true },
    { "id": "starter", "label": "spring-boot-starter", "x": 10, "y": 232, "w": 180, "h": 40, "role": "infra", "mono": true },
    { "id": "web", "label": "spring-boot-starter-webmvc", "x": 310, "y": 232, "w": 210, "h": 40, "role": "infra", "mono": true }
  ],
  "edges": [
    { "from": "parent", "to": "core", "label": "<module>", "style": "dashed", "mono": true, "via": [ { "x": 260, "y": 78 }, { "x": 100, "y": 78 } ] },
    { "from": "parent", "to": "app", "label": "<module>", "style": "dashed", "mono": true, "via": [ { "x": 260, "y": 78 }, { "x": 415, "y": 78 } ] },
    { "from": "app", "to": "core", "label": "depends on", "style": "accent" },
    { "from": "core", "to": "starter", "label": "compile" },
    { "from": "app", "to": "web", "label": "compile" }
  ]
}
```

**`apps/ledger-api/ledger-core/pom.xml`** (new)
```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <parent>                                         <!-- ← inheritance: same parent as ledger-app -->
    <groupId>dev.ledger</groupId>
    <artifactId>ledger-api</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <relativePath>../pom.xml</relativePath>
  </parent>

  <artifactId>ledger-core</artifactId>
  <name>Ledger Core</name>
  <description>Domain model, services and (later) persistence. Knows nothing about HTTP.</description>

  <properties>
    <!-- A library has no main class: tell `./mvnw -pl ledger-app -am spring-boot:run` to skip this module. -->
    <spring-boot.run.skip>true</spring-boot.run.skip>
  </properties>

  <dependencies>
    <!-- Core Spring (context, DI, stereotypes, @ConfigurationProperties, logging). No web stack. -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter</artifactId>      <!-- ← not -webmvc: the domain stays HTTP-free -->
    </dependency>

    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

## The reactor: one run, many projects

*Who decides the build order?*

:::intuition
**The reactor is the branch's opening checklist: the vault opens before the counters, whatever order the list was typed in.** Maven reads every module's POM, sees that `ledger-app` needs `ledger-core`, and sorts. Listing `ledger-core` first in `<modules>` is tidy, but it is not what guarantees the order.
:::

:::docs https://maven.apache.org/guides/mini/guide-multiple-modules.html
"The mechanism in Maven that handles multi-module projects is referred to as the *reactor*. This part of the Maven core does the following: Collects all the available modules to build; Sorts the projects into the correct build order; Builds the selected projects in order." Among the sorting rules: "a project dependency on another module in the build", and only last "the order declared in the `<modules>` element (if no other rule applies)".
:::

Checked: `./mvnw -pl ledger-app -am test` prints `Reactor Build Order: Ledger API (parent) [pom] → Ledger Core [jar] → Ledger App [jar]`.

**`apps/ledger-api/pom.xml`** (the new parts)
```xml
<!-- Reactor: Maven sorts these by their dependencies, so ledger-core always builds before ledger-app. -->
<modules>
  <module>ledger-core</module>                   <!-- ← a directory name, not an artifactId -->
  <module>ledger-app</module>
</modules>

<!-- Versions for our OWN modules live here, so children declare them without a <version>. -->
<dependencyManagement>
  <dependencies>
    <dependency>
      <groupId>dev.ledger</groupId>
      <artifactId>ledger-core</artifactId>
      <version>${project.version}</version>        <!-- ← 0.1.0-SNAPSHOT, kept in step automatically -->
    </dependency>
  </dependencies>
</dependencyManagement>
```

**`apps/ledger-api/ledger-app/pom.xml`** (first dependency)
```xml
<!-- Our domain module. Version comes from the parent's dependencyManagement. -->
<dependency>
  <groupId>dev.ledger</groupId>
  <artifactId>ledger-core</artifactId>           <!-- ← no <version>: the check rejects one here -->
</dependency>
```

:::jargon Aggregation, inheritance, dependencyManagement
**Aggregation**: a `pom`-packaged project lists `<modules>`, so one command run on it runs on all of them. **Inheritance**: a module names a `<parent>` and inherits its settings. Ledger's parent does both, but they are independent ideas. **`<dependencyManagement>`** is a table of versions only: it adds nothing to any classpath until a module declares the dependency (without a version). **`${project.version}`** is interpolated from the POM's own `<version>`. The reactor ignores `dependencyManagement` when sorting: only real dependencies order the build.
:::

## Selecting modules: `-pl`, `-am`, `-amd`

*How do you build only part of the reactor, and why can `-pl` alone fail?*

How Maven finds `dev.ledger:ledger-core:0.1.0-SNAPSHOT` for `ledger-app`:

1. **Is it a project in this reactor run?** Use its fresh output (`ledger-core/target/classes`).
2. Otherwise, the **local repository** `~/.m2/repository/dev/ledger/ledger-core/…`, filled only by `install`.
3. Otherwise, the **remote repositories** (Maven Central). Not there: `BUILD FAILURE`.

| Command (from `apps/ledger-api`) | Modules in the reactor | Result |
|---|---|---|
| `./mvnw test` | parent, core, app | everything |
| `./mvnw -pl ledger-app test` | app | fails: `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT` |
| `./mvnw -pl ledger-app -am test` | parent, core, app | what you use daily |
| `./mvnw -pl ledger-core -amd validate` | core, app (no parent) | "I changed core: what could break?" |

```diagram
{
  "figure": "1.17",
  "caption": "Each command selects reactor slots; -pl ledger-app alone leaves the ledger-core slot empty, so Maven looks for core in ~/.m2 and fails.",
  "look": "Look at the second row: ledger-core is not built, only looked up in the local repository, which is empty. Adding -am fills that slot from the reactor.",
  "type": "timeline",
  "legend": [
    { "role": "build", "label": "parent POM" },
    { "role": "backend", "label": "built in this run" },
    { "role": "infra", "label": "looked up in ~/.m2" },
    { "role": "failure", "label": "build fails" }
  ],
  "rows": [
    { "label": "(no -pl)", "mono": true, "segments": [ { "from": 0, "to": 1, "label": "pom", "role": "build" }, { "from": 1, "to": 2, "label": "built", "role": "backend" }, { "from": 2, "to": 3, "label": "built", "role": "backend" } ] },
    { "label": "-pl ledger-app", "mono": true, "segments": [ { "from": 1, "to": 2, "label": "~/.m2: none", "role": "infra" }, { "from": 2, "to": 3, "label": "not found ✗", "role": "failure", "accent": true } ] },
    { "label": "-pl ledger-app -am", "mono": true, "segments": [ { "from": 0, "to": 1, "label": "pom", "role": "build" }, { "from": 1, "to": 2, "label": "built", "role": "backend" }, { "from": 2, "to": 3, "label": "built", "role": "backend" } ] },
    { "label": "-pl ledger-core -amd", "mono": true, "segments": [ { "from": 1, "to": 2, "label": "built", "role": "backend" }, { "from": 2, "to": 3, "label": "built", "role": "backend" } ] }
  ],
  "ticks": [ { "t": 0.5, "label": "parent" }, { "t": 1.5, "label": "ledger-core" }, { "t": 2.5, "label": "ledger-app" } ],
  "axis": "reactor order →"
}
```

:::jargon -pl, -am, -amd, -N, -o
From `./mvnw --help` (Maven 3.9.15): **`-pl`, `--projects`**: "Comma-delimited list of specified reactor projects to build instead of all projects", by relative path or `[groupId]:artifactId`. **`-am`, `--also-make`**: "also build projects required by the list". **`-amd`, `--also-make-dependents`**: "also build projects that depend on projects on the list". **`-N`, `--non-recursive`**: "Do not recurse into sub-projects" (just the parent; the checks use it). **`-o`, `--offline`**: "Work offline", using only what `~/.m2` already holds.
:::

:::gotcha
**`install` hides mistakes.** `./mvnw install` copies `ledger-core-0.1.0-SNAPSHOT.jar` into `~/.m2`, after which `-pl ledger-app` "works", silently compiling against whatever core you installed last, not the code on disk. Prefer `-am`; install only when a build *outside* this reactor must consume the module.
:::

## Running one module's tests, or one test

*How do you run exactly `AccountServiceTest` and nothing else?*

`-Dtest` sets Surefire's `test` parameter, a class-name pattern; `Class#method` narrows it to one method.

- `./mvnw -pl ledger-core test -Dtest=AccountServiceTest`. Checked: `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0`.
- `./mvnw -pl ledger-core test -Dtest='AccountServiceTest#listAccountsDelegatesToTheRepository'`. Checked: `Tests run: 1`.

:::gotcha
**`-Dtest` across several modules fails in the modules that lack the class.** Checked: `./mvnw -pl ledger-app -am test -Dtest=AccountServiceTest` passes in core, then fails in app with `No tests matching pattern "AccountServiceTest" were executed! (Set -Dsurefire.failIfNoSpecifiedTests=false to ignore this error.)`. That flag is why every lesson's check command carries it. Also: Surefire's docs say the `#method` filter is "supported for junit 4.x and TestNg", which is out of date; with Surefire 3.5.6 and JUnit Jupiter it worked, as checked above.
:::

## Running the app from the reactor

*Why does `-pl ledger-app -am spring-boot:run` need two extra settings?*

`spring-boot:run` is a goal you type on the command line, so Maven runs it in **every** project of the reactor. With `-pl ledger-app -am` that is three projects, not two: `ledger-app` *inherits* from the parent POM, and a parent that is part of the build counts as something the module needs. Checked: the reactor order starts with `Ledger API (parent) [pom]`. Neither the parent nor `ledger-core` has a `main` class, so the Boot plugin must do nothing there:

1. The parent's `<pluginManagement>` configures `spring-boot-maven-plugin` with `<skip>true</skip>`: off everywhere by default.
2. `ledger-app`'s own plugin `<configuration>` says `<skip>false</skip>`: the one application switches it back on, for `run` and for `repackage`.
3. `ledger-core` also keeps the `spring-boot.run.skip` property (the user property behind the `run` goal's `skip` parameter: "Skip the execution", default `false`). Belt and braces.

**`apps/ledger-api/pom.xml`** (start of `<build>`)
```xml
<build>
  <!-- pluginManagement: configuration applied to a plugin WHEREVER it runs in the reactor, without declaring it.
       `./mvnw -pl ledger-app -am spring-boot:run` also selects this parent and ledger-core, which have no main class,
       so the Boot plugin is skipped everywhere by default; ledger-app switches it back on. -->
  <pluginManagement>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>   <!-- ← configured, NOT declared: it does not run because of this -->
        <configuration>
          <skip>true</skip>                                <!-- ← the default for every project in the reactor -->
        </configuration>
      </plugin>
    </plugins>
  </pluginManagement>
  <plugins>
    <!-- the maven-enforcer-plugin from lesson 02, unchanged -->
```

**`apps/ledger-api/ledger-app/pom.xml`** (the Boot plugin)
```xml
<plugin>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-maven-plugin</artifactId>
  <configuration>
    <!-- The parent's pluginManagement skips the Boot plugin for library modules; this is THE application. -->
    <skip>false</skip>                                     <!-- ← child value wins over the parent's true -->
    <!-- `./mvnw spring-boot:run` starts with the dev profile; override with -Dspring-boot.run.profiles=... -->
    <profiles>
      <profile>dev</profile>
    </profiles>
  </configuration>
</plugin>
```

:::jargon pluginManagement vs plugins
`<build><plugins>` **declares** a plugin: it runs in this project and, from a parent, in every child (lesson 02's enforcer). `<build><pluginManagement>` only **configures** it: the version and `<configuration>` apply wherever the plugin *does* run, either because a module declares it or because you typed one of its goals (`spring-boot:run`), but pluginManagement never makes it run by itself. Configuration merges from parent to child, and the child's value wins: that is how `ledger-app`'s `<skip>false</skip>` beats the parent's `true`.
:::

Checked: `./mvnw -pl ledger-app -am spring-boot:run` runs the goal `@ ledger-api` and `@ ledger-core` (both skipped silently), then starts the app from `ledger-app`; `/api/bank` answers `{"bankName":"Ledger Bank (dev)",…}`. The Nx `serve` target uses exactly that command:

**`apps/ledger-api/project.json`** (`serve` target; the other targets were only reformatted)
```json
"serve": {
  "executor": "nx:run-commands",
  "continuous": true,
  "options": {
    "cwd": "apps/ledger-api",
    "command": "./mvnw -B -ntp -pl ledger-app -am spring-boot:run"
  }
}
```

:::gotcha
**Without the two skips, the run dies at the first project.** Checked on the POMs without them: `Failed to execute goal org.springframework.boot:spring-boot-maven-plugin:4.1.2:run (default-cli) on project ledger-api: Unable to find a suitable main class`. `ledger-core`'s property alone does not help, because the parent is in the reactor too. Another way out is to leave the parent out of the run: `./mvnw -pl ledger-core,ledger-app spring-boot:run` (a comma-separated `-pl` list, no `-am`) also worked. The parent POM is still *read* through `relativePath` for inheritance, it is just not *built*, and core skips via its property. The skip settings let the standard `-am` form work instead.
:::

## Your task

:::recipe
Run everything from `apps/ledger-api`. The start tag added `ledger-app/src/test/java/dev/ledger/ReactorSmokeTest.java` (tagged `lesson-07`).

1. Create **`ledger-core/pom.xml`** exactly as shown above.
2. Move the domain with `git mv` (packages stay the same):
```bash
mkdir -p ledger-core/src/main/java/dev/ledger/account ledger-core/src/main/java/dev/ledger/config \
         ledger-core/src/main/java/dev/ledger/support ledger-core/src/test/java/dev/ledger/account
for f in Account AccountRepository InMemoryAccountRepository AccountService AccountNotFoundException; do
  git mv ledger-app/src/main/java/dev/ledger/account/$f.java ledger-core/src/main/java/dev/ledger/account/
done
git mv ledger-app/src/main/java/dev/ledger/config/LedgerProperties.java ledger-core/src/main/java/dev/ledger/config/
git mv ledger-app/src/main/java/dev/ledger/support/ReferenceGenerator.java ledger-core/src/main/java/dev/ledger/support/
git mv ledger-app/src/test/java/dev/ledger/account/AccountServiceTest.java ledger-core/src/test/java/dev/ledger/account/
```
3. **`pom.xml`** (parent): put `<module>ledger-core</module>` before `ledger-app`, and add the `<dependencyManagement>` block after `</modules>` (both shown above).
4. **`pom.xml`** (parent): at the start of `<build>`, before `<plugins>`, add the `<pluginManagement>` block that sets the Boot plugin's `<skip>true</skip>` (shown in "Running the app from the reactor").
5. **`ledger-app/pom.xml`**: add the `ledger-core` dependency (no `<version>`) as the first entry in `<dependencies>`, and add `<skip>false</skip>` as the first element of `spring-boot-maven-plugin`'s `<configuration>`.
6. **`project.json`**: change the `serve` command to `./mvnw -B -ntp -pl ledger-app -am spring-boot:run`.
7. See the failure once: `./mvnw -pl ledger-app test` (expect `Could not find artifact dev.ledger:ledger-core`). Then run `./mvnw -q -B -pl ledger-app -am test -Dgroups=lesson-07 -Dsurefire.failIfNoSpecifiedTests=false`.
8. One class in one module: `./mvnw -q -B -pl ledger-core test -Dtest=AccountServiceTest`.
9. Everything still green: `./mvnw -q -B test`. Then start the API with `./mvnw -pl ledger-app -am spring-boot:run` and `curl localhost:8080/api/bank`; stop with Ctrl+C.
:::

Checked: step 7 (with `-am`, without `-q`) shows the three-module build order and `Tests run: 2, Failures: 0, Errors: 0, Skipped: 0` for `ReactorSmokeTest`; step 8 shows `Tests run: 3` when run without `-q`.

What **Check my work** runs:

- **Reactor has ledger-core then ledger-app; app depends on core; core skips spring-boot:run; serve uses -pl ledger-app -am**: asks Maven for `project.modules` with `help:evaluate -N`, then reads the POMs: both module POMs exist, `ledger-app` declares `ledger-core` without a version, the parent manages it at `${project.version}`, `ledger-core` sets `spring-boot.run.skip` and has no `spring-boot-starter-webmvc`, the parent's `<pluginManagement>` gives `spring-boot-maven-plugin` `<skip>true</skip>` and `ledger-app` sets `<skip>false</skip>`, `AccountService` and `AccountServiceTest` live only in `ledger-core`, and `project.json`'s `serve` runs `-pl ledger-app -am spring-boot:run`.
- **./mvnw -pl ledger-app -am test runs core before app and ReactorSmokeTest passes**: the `lesson-07` tests in a `-pl ledger-app -am` reactor.
- **./mvnw -pl ledger-core test -Dtest=AccountServiceTest runs just that class in just that module**: and at least 3 tests must actually have run in `ledger-core`.

## Where this fits

Lesson 08 adds third-party libraries to `ledger-core` and follows them through the dependency tree. Lesson 09 gives `ledger-core` JPA and a database while `ledger-app` stays web-only, and lesson 24 adds a third module, `ledger-contract`, to this same reactor.

## Answers to the opening questions

1. **`-pl ledger-app` builds a one-module reactor.** `ledger-core` is not in it, so Maven looks in `~/.m2` and Maven Central, finds nothing, and fails. `./mvnw test` (or `-pl ledger-app -am`) puts `ledger-core` in the reactor, where its fresh classes are used directly.
2. **Maven decides.** The reactor sorts by real dependencies (and parents); `<modules>` order only breaks ties. Hence parent, core, app.
3. **`./mvnw -pl ledger-core test -Dtest=AccountServiceTest`**, or `-Dtest='AccountServiceTest#methodName'` for one method. Spanning several modules, add `-Dsurefire.failIfNoSpecifiedTests=false`.
