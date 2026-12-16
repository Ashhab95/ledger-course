---
id: "07"
slug: "07-maven-reactor"
title: "The reactor: multi-module builds and module selection"
phase: 1
minutes: 90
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
figures: 9
---

:::questions
1. **Same command, two outcomes.** Right after the split, `./mvnw test` passes and `./mvnw -pl ledger-app test` fails with `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT`. On a machine where somebody once ran `./mvnw install`, the second command passes. What differs between the two machines, and which outcome is the honest one?
2. **Typed backwards.** List `<module>ledger-app</module>` before `<module>ledger-core</module>` in the parent POM. The build still prints `Ledger API (parent)`, `Ledger Core`, `Ledger App`, in that order. Who reorders it, and from what information?
3. **Three projects, one main class.** `./mvnw -pl ledger-app -am spring-boot:run` runs the Boot plugin's `run` goal in three projects, and two of them have no `main` method. Why does the command not fail, and which line in which POM decides?

*The first answer is a lookup with three places to look. The second is a sort. The third is a setting that a parent writes and a child overrides.*
:::

Since lesson 01 the backend has been one module, `ledger-app`, under a parent POM that held settings and a one-line module list. Everything lives in that module: `AccountController` next to `AccountService`, `ApiExceptionHandler` (lesson 06) next to `LedgerProperties` (lesson 05). Nothing stops the service from importing a controller or Jackson; only discipline keeps the domain free of HTTP, and discipline erodes. After this lesson the domain lives in its own module, `ledger-core`, whose classpath has no web stack at all, and one Maven command builds both modules in the right order. Phase 2 gives `ledger-core` a database; lesson 24 adds a third module to this same build.

## One Module Lets Anything Import Anything

A **module** in Maven is a project with its own POM, its own `src/` tree and its own classpath. Two modules are two departments with their own doors: the back office (`ledger-core`: accounts, rules, money) and the front counter (`ledger-app`: HTTP, JSON, `main`). The counter calls the back office; the back office never walks to the counter. Python has the same idea in a uv or Poetry workspace, where `app` depends on a local `core` package by path.

The split moves files, not code. **Packages stay the same**; only the module directory changes.

| moves to `ledger-core` | stays in `ledger-app` |
|---|---|
| `Account`, `AccountRepository`, `InMemoryAccountRepository`, `AccountService`, `AccountNotFoundException` | `LedgerApplication`, `DemoDataLoader`, `LedgerConfig` (the `Clock` bean) |
| `LedgerProperties`, `ReferenceGenerator` | controllers, request and response records, `ApiExceptionHandler` |
| test: `AccountServiceTest` | controller tests and the new `ReactorSmokeTest` |

```diagram
{
  "figure": "7.1",
  "caption": "Splitting the module turns a convention into a rule: after the split, the domain cannot import the web layer because the web classes are not on its classpath.",
  "look": "Look at the right-hand picture for an arrow from ledger-core up to ledger-app. There is none, and there cannot be one: the compiler would not find the classes.",
  "type": "compare",
  "width": 468,
  "legend": [
    { "role": "backend", "label": "Ledger class" },
    { "line": "dashed", "label": "allowed, unwanted" }
  ],
  "left": { "title": "before: one module", "spec": { "type": "boxes",
    "groups": [ { "label": "ledger-app", "nodes": ["c", "s", "h", "p"], "role": "backend" } ],
    "nodes": [
      { "id": "c", "label": "AccountController", "x": 10, "y": 24, "w": 180, "h": 32, "role": "backend", "mono": true },
      { "id": "s", "label": "AccountService", "x": 10, "y": 112, "w": 180, "h": 32, "role": "backend", "mono": true },
      { "id": "h", "label": "ApiExceptionHandler", "x": 10, "y": 156, "w": 180, "h": 32, "role": "backend", "mono": true },
      { "id": "p", "label": "LedgerProperties", "x": 10, "y": 200, "w": 180, "h": 32, "role": "backend", "mono": true } ],
    "edges": [ { "from": "s", "to": "c", "label": "may import", "style": "dashed" } ] } },
  "right": { "title": "after: two modules", "spec": { "type": "boxes",
    "groups": [ { "label": "ledger-app", "nodes": ["h", "c"], "role": "backend" }, { "label": "ledger-core", "nodes": ["s", "p"], "role": "backend" } ],
    "nodes": [
      { "id": "h", "label": "ApiExceptionHandler", "x": 10, "y": 24, "w": 180, "h": 32, "role": "backend", "mono": true },
      { "id": "c", "label": "AccountController", "x": 10, "y": 64, "w": 180, "h": 32, "role": "backend", "mono": true },
      { "id": "s", "label": "AccountService", "x": 10, "y": 156, "w": 180, "h": 32, "role": "backend", "mono": true, "accent": true },
      { "id": "p", "label": "LedgerProperties", "x": 10, "y": 196, "w": 180, "h": 32, "role": "backend", "mono": true } ],
    "edges": [ { "from": "c", "to": "s", "label": "calls" } ] } }
}
```

Component scanning (lesson 03) still finds `AccountService`, because it scans the *package* `dev.ledger`, and after the split that package is spread over two classpath entries. The start tag's `ReactorSmokeTest` proves where the class now comes from: it asks the JVM for `AccountService.class.getProtectionDomain().getCodeSource().getLocation()` and requires the path to contain `ledger-core`.

:::worked A controller in the back office
Put a class annotated `@RestController` into `ledger-core` and compile only that module with `./mvnw -q -pl ledger-core compile`. What happens, and why?

**Solution.** Follow what `ledger-core`'s classpath contains.

| step | fact |
|---|---|
| `ledger-core/pom.xml` declares | `spring-boot-starter` (core Spring, no web) |
| `@RestController` lives in | `org.springframework.web.bind.annotation`, shipped by the web starter |
| web starter on `ledger-core`'s classpath? | no |

We ran it: `[ERROR] …/CoreController.java:[3,47] package org.springframework.web.bind.annotation does not exist`, then `cannot find symbol` at the annotation. The rule that used to be a code-review comment is now a compiler error. Delete the class afterwards.
:::

## The New Module Is a POM With a Parent

`ledger-core` needs exactly what `ledger-app` got in lesson 01: a POM that names the shared parent and says only what is different.

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <parent>                                         <!-- ← comments marked ← are ours -->
    <groupId>dev.ledger</groupId>
    <artifactId>ledger-api</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <relativePath>../pom.xml</relativePath>
  </parent>

  <artifactId>ledger-core</artifactId>             <!-- ← groupId and version are inherited -->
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
      <artifactId>spring-boot-starter</artifactId>  <!-- ← not -webmvc: the domain stays HTTP-free -->
    </dependency>

    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

The new module joins the inheritance chain you met in lesson 01 (Figure 1.3) as a second child of the same parent. Everything it does not say, it inherits: the `dev.ledger` groupId, the version, `java.version` 21, the enforcer rule from lesson 02, and Spring Boot's managed versions, which is why the two starters above carry no `<version>`.

```diagram
{
  "figure": "7.2",
  "caption": "ledger-core joins the inheritance tree as a sibling of ledger-app, so both modules get the same Java release, plugins and managed versions from one place.",
  "look": "Look at what the two leaves share: everything above ledger-api. Change java.version once in the parent and both modules move together.",
  "type": "tree",
  "direction": "down",
  "width": 468,
  "legend": [
    { "role": "build", "label": "POM you inherit" },
    { "role": "backend", "label": "your module" }
  ],
  "root": { "label": "spring-boot-dependencies", "sub": "~1,900 managed versions", "role": "build", "mono": true, "children": [
    { "label": "spring-boot-starter-parent", "sub": "plugin defaults", "role": "build", "mono": true, "edge": "parent of", "children": [
      { "label": "ledger-api", "sub": "java.version 21, enforcer", "role": "build", "mono": true, "edge": "parent of", "children": [
        { "label": "ledger-core", "sub": "new", "role": "backend", "mono": true, "accent": true },
        { "label": "ledger-app", "sub": "since lesson 01", "role": "backend", "mono": true }
      ] }
    ] }
  ] }
}
```

The parent plays two roles at once, and they point in opposite directions. **Inheritance** is written in the child (`<parent>`) and makes settings flow down. **Aggregation** is written in the parent (`<modules>`) and makes one command run on every listed module. A third relationship, the **dependency** from `ledger-app` to `ledger-core`, is written in `ledger-app`'s `<dependencies>` and has nothing to do with the other two.

```diagram
{
  "figure": "7.3",
  "caption": "Three relationships connect the same three POMs, each written in a different file, and only the dependency arrow decides which module needs which.",
  "look": "Look at the dependency arrow: it runs between the two children and never touches the parent. The parent lists both modules but neither needs it at compile time.",
  "type": "boxes",
  "width": 468,
  "legend": [
    { "role": "build", "label": "parent POM" },
    { "role": "backend", "label": "jar module" },
    { "line": "dashed", "label": "<parent>: inherits" },
    { "line": "muted", "label": "<module>: aggregates" }
  ],
  "nodes": [
    { "id": "p", "label": "ledger-api", "sub": "packaging pom", "x": 158, "y": 0, "w": 140, "h": 44, "role": "build", "mono": true },
    { "id": "c", "label": "ledger-core", "x": 0, "y": 150, "w": 140, "h": 44, "role": "backend", "mono": true },
    { "id": "a", "label": "ledger-app", "x": 316, "y": 150, "w": 140, "h": 44, "role": "backend", "mono": true }
  ],
  "edges": [
    { "from": "c", "to": "p", "label": "<parent>", "mono": true, "style": "dashed", "labelPos": 0.72, "via": [ { "x": 20, "y": 22 } ] },
    { "from": "a", "to": "p", "label": "<parent>", "mono": true, "style": "dashed", "labelPos": 0.72, "via": [ { "x": 436, "y": 22 } ] },
    { "from": "p", "to": "c", "label": "<module>", "mono": true, "style": "muted", "via": [ { "x": 198, "y": 96 }, { "x": 70, "y": 96 } ] },
    { "from": "p", "to": "a", "label": "<module>", "mono": true, "style": "muted", "via": [ { "x": 258, "y": 96 }, { "x": 386, "y": 96 } ] },
    { "from": "a", "to": "c", "label": "depends on", "style": "accent" }
  ]
}
```

In the parent, the module list gains a line, and a new section pins the version of our own module:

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

**`<dependencyManagement>`** is a table of versions, nothing more: it adds no jar to any classpath until a module declares the dependency. `ledger-app` then declares it without a version, as its first dependency:

```xml
<!-- Our domain module. Version comes from the parent's dependencyManagement. -->
<dependency>
  <groupId>dev.ledger</groupId>
  <artifactId>ledger-core</artifactId>
</dependency>
```

`${project.version}` is a **property reference**, replaced by the POM's own `<version>` when the model is built. The effective POM of `ledger-app` (`help:effective-pom -Dverbose`, lesson 01) shows both halves and where each came from: `<artifactId>ledger-core</artifactId>  <!-- dev.ledger:ledger-app:0.1.0-SNAPSHOT, line 24 -->` and `<version>0.1.0-SNAPSHOT</version>  <!-- dev.ledger:ledger-api:0.1.0-SNAPSHOT, line 39 -->`.

:::yourturn Releasing 0.2.0-SNAPSHOT
The team bumps the backend to `0.2.0-SNAPSHOT`. (a) Which `<version>` elements must change, in which files? (b) Which version-related line does *not* change, and why? (c) What happens if `ledger-core/pom.xml` is forgotten?
---
(a) Three: the parent's own `<version>`, and the `<version>` inside `<parent>` in each of `ledger-core/pom.xml` and `ledger-app/pom.xml` (lesson 01: a child's parent version must match exactly). (b) `<version>${project.version}</version>` in the parent's `dependencyManagement`: it is re-evaluated as `0.2.0-SNAPSHOT`, so `ledger-app` asks for the new `ledger-core` without an edit. (c) `ledger-core` still points at a parent `0.1.0-SNAPSHOT`, which no longer exists on disk; Maven reports a non-resolvable parent POM (the failure lesson 43 makes you diagnose).
:::

## Maven Sorts the Build, Not You

With two jar modules, order matters: `ledger-app` cannot compile until `ledger-core`'s classes exist. The part of Maven that runs one command over many projects is the **reactor**.

:::docs https://maven.apache.org/guides/mini/guide-multiple-modules.html
"The mechanism in Maven that handles multi-module projects is referred to as the *reactor*. This part of the Maven core does the following: Collects all the available modules to build; Sorts the projects into the correct build order; Builds the selected projects in order." Among the sorting rules, "a project dependency on another module in the build" comes first, and "the order declared in the `<modules>` element (if no other rule applies)" last.
:::

:::worked Typing the modules backwards
Swap the two `<module>` lines so that `ledger-app` is listed first, and run `./mvnw validate`. What is the build order?

**Solution.** Apply the reactor's rules in order.

| rule | what it finds | consequence |
|---|---|---|
| project dependency | `ledger-app` depends on `ledger-core` | core before app |
| parent | both modules name `ledger-api` as parent | parent before both |
| `<modules>` order | app, core | not consulted: no tie left to break |

We ran it with the swapped list: `Reactor Build Order: Ledger API (parent) [pom]`, `Ledger Core [jar]`, `Ledger App [jar]`. The list you type is a set of directories to include; the dependencies decide the order. Swap the lines back.
:::

```diagram
{
  "figure": "7.4",
  "caption": "The reactor turns an unordered list of modules into a build order by reading the dependencies inside each module's POM.",
  "look": "Look at panel (a) and panel (c): the order typed and the order built are opposite. Panel (b), the one arrow, is the only input that mattered.",
  "type": "panels",
  "width": 468,
  "legend": [
    { "role": "build", "label": "POM" },
    { "role": "backend", "label": "jar module" }
  ],
  "panels": [
    { "title": "(a) as typed", "spec": { "type": "stack", "layers": [
      { "label": "<modules>", "role": "build", "mono": true },
      { "label": "1. ledger-app", "role": "backend", "mono": true },
      { "label": "2. ledger-core", "role": "backend", "mono": true } ] } },
    { "title": "(b) as read", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "ledger-app", "x": 6, "y": 0, "w": 120, "h": 36, "role": "backend", "mono": true },
      { "id": "c", "label": "ledger-core", "x": 6, "y": 110, "w": 120, "h": 36, "role": "backend", "mono": true } ],
      "edges": [ { "from": "a", "to": "c", "label": "depends on", "style": "accent" } ] } },
    { "title": "(c) as built", "spec": { "type": "stack", "layers": [
      { "label": "1. ledger-api", "role": "build", "mono": true },
      { "label": "2. ledger-core", "role": "backend", "mono": true },
      { "label": "3. ledger-app", "role": "backend", "mono": true } ] } }
  ]
}
```

The reactor builds one project at a time in that order, running the whole requested lifecycle (lesson 02) in each before starting the next. The summary at the end of `./mvnw test` shows it:

```text
[INFO] Reactor Summary for Ledger API (parent) 0.1.0-SNAPSHOT:
[INFO] Ledger API (parent) ................................ SUCCESS [  0.122 s]
[INFO] Ledger Core ........................................ SUCCESS [  1.125 s]
[INFO] Ledger App ......................................... SUCCESS [  2.609 s]
```

```diagram
{
  "figure": "7.5",
  "caption": "One `./mvnw test` is three builds in a row, and ledger-app's compile starts only after ledger-core's tests have passed.",
  "look": "Look at the marker: ledger-app starts at 1.25 s, the moment ledger-core finishes. A failing test in ledger-core would stop the run there, and ledger-app would never compile.",
  "type": "timeline",
  "width": 468,
  "legend": [
    { "role": "build", "label": "parent POM" },
    { "role": "backend", "label": "jar module" }
  ],
  "rows": [
    { "label": "ledger-api", "mono": true, "segments": [ { "from": 0, "to": 0.122, "label": "0.12 s", "role": "build" } ] },
    { "label": "ledger-core", "mono": true, "segments": [ { "from": 0.122, "to": 1.247, "label": "1.13 s", "role": "backend" } ] },
    { "label": "ledger-app", "mono": true, "segments": [ { "from": 1.247, "to": 3.856, "label": "2.61 s", "role": "backend" } ] }
  ],
  "markers": [ { "t": 1.247, "label": "core done", "accent": true } ],
  "ticks": [ { "t": 0, "label": "0 s" }, { "t": 1, "label": "1 s" }, { "t": 2, "label": "2 s" }, { "t": 3, "label": "3 s" } ],
  "axis": "wall clock →"
}
```

:::trap A reactor is not a loop
Sorting needs a direction. Add a dependency on `ledger-app` to `ledger-core/pom.xml` and nothing builds at all: `The projects in the reactor contain a cyclic reference: … dev.ledger:ledger-core:0.1.0-SNAPSHOT --> dev.ledger:ledger-app:0.1.0-SNAPSHOT --> dev.ledger:ledger-core:0.1.0-SNAPSHOT`. (We added it, ran `./mvnw validate`, and removed it.) If two modules need each other, the shared part belongs in a third module both depend on.
:::

## Inside the Reactor, or Nowhere

Now the first question. When Maven compiles `ledger-app`, it needs the artifact `dev.ledger:ledger-core:0.1.0-SNAPSHOT`, and it looks in three places, in order: the projects of **this reactor run** (then it uses `ledger-core/target/classes`, fresh from this build), the **local repository** `~/.m2/repository` (filled only by `install` or by downloads), and the **remote repositories** (Maven Central). Our module was never published anywhere.

```diagram
{
  "figure": "7.6",
  "caption": "Maven resolves a sibling module by looking in the current reactor first, then in `~/.m2`, then in Maven Central, which is why a sibling outside the run is usually not found at all.",
  "look": "Look at the top layer: it is the only place that holds the code currently on disk. Both lower layers can only hold a copy from some earlier moment, or nothing.",
  "type": "stack",
  "width": 468,
  "legend": [
    { "role": "backend", "label": "this build" },
    { "role": "infra", "label": "repository" },
    { "line": "muted", "label": "not found: look lower" }
  ],
  "layers": [
    { "id": "r", "label": "this reactor run", "sub": "ledger-core/target/classes", "role": "backend", "accent": true },
    { "id": "l", "label": "local repository", "sub": "~/.m2/repository/dev/ledger/…", "role": "infra" },
    { "id": "c", "label": "Maven Central", "sub": "never published there", "role": "infra" }
  ],
  "arrows": [
    { "from": "r", "to": "l", "label": "not in the run", "style": "muted" },
    { "from": "l", "to": "c", "label": "not installed", "style": "muted" }
  ],
  "side": [
    { "layer": "r", "text": "-am puts core here" },
    { "layer": "l", "text": "only after install" },
    { "layer": "c", "text": "BUILD FAILURE" }
  ]
}
```

Figure 7.6 has the same shape as Figure 5.1 in lesson 05: a ranked list, first hit wins. Three flags choose which projects are in the run. From `./mvnw --help` (Maven 3.9.15): **`-pl`, `--projects`**, "Comma-delimited list of specified reactor projects to build instead of all projects"; **`-am`, `--also-make`**, "also build projects required by the list"; **`-amd`, `--also-make-dependents`**, "also build projects that depend on projects on the list".

| command (from `apps/ledger-api`) | projects in the run | result |
|---|---|---|
| `./mvnw test` | parent, core, app | everything |
| `./mvnw -pl ledger-app test` | app | core must come from `~/.m2` |
| `./mvnw -pl ledger-app -am test` | parent, core, app | what you use daily |
| `./mvnw -pl ledger-core -amd validate` | core, app | "I changed core: what could break?" |

```diagram
{
  "figure": "7.7",
  "caption": "Each command fills some reactor slots, and `-pl ledger-app` alone leaves the ledger-core slot to be filled from `~/.m2`, which on a clean machine fails.",
  "look": "Look at the second row: ledger-core is not built, only looked up. Adding -am in the third row fills that slot from the source on disk.",
  "type": "timeline",
  "width": 468,
  "legend": [
    { "role": "build", "label": "parent POM" },
    { "role": "backend", "label": "built in this run" },
    { "role": "infra", "label": "looked up in ~/.m2" },
    { "role": "failure", "label": "build fails" }
  ],
  "rows": [
    { "label": "(no -pl)", "mono": true, "segments": [ { "from": 0, "to": 1, "label": "pom", "role": "build" }, { "from": 1, "to": 2, "label": "built", "role": "backend" }, { "from": 2, "to": 3, "label": "built", "role": "backend" } ] },
    { "label": "-pl ledger-app", "mono": true, "segments": [ { "from": 1, "to": 2, "label": "~/.m2?", "role": "infra" }, { "from": 2, "to": 3, "label": "not found", "role": "failure", "accent": true } ] },
    { "label": "-pl ledger-app -am", "mono": true, "segments": [ { "from": 0, "to": 1, "label": "pom", "role": "build" }, { "from": 1, "to": 2, "label": "built", "role": "backend" }, { "from": 2, "to": 3, "label": "built", "role": "backend" } ] },
    { "label": "-pl ledger-core -amd", "mono": true, "segments": [ { "from": 1, "to": 2, "label": "built", "role": "backend" }, { "from": 2, "to": 3, "label": "built", "role": "backend" } ] }
  ],
  "ticks": [ { "t": 0.5, "label": "parent" }, { "t": 1.5, "label": "core" }, { "t": 2.5, "label": "app" } ],
  "axis": "reactor order →"
}
```

On a clean machine the second row fails with `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT`. Notice the last row: `-amd` from `ledger-core` does not include the parent, because the parent does not depend on `ledger-core`; we checked, and the order printed was `Ledger Core`, `Ledger App`.

:::keyidea A sibling is visible only inside the run
A sibling module is found fresh only if it is in the same reactor run; otherwise Maven falls back to whatever copy `~/.m2` holds, if any. When `-pl` alone says "Could not find artifact dev.ledger:ledger-core", the fix is `-am`, not `install`.
:::

:::trap A passing -pl build is not proof
`./mvnw install` copies `ledger-core-0.1.0-SNAPSHOT.jar` into `~/.m2`, after which `-pl ledger-app` "works", compiling against whatever core was installed last. We met this while writing the lesson: another build on the same machine had installed a later `ledger-core`, a 15-class jar from a future lesson, and `./mvnw -pl ledger-app compile` succeeded against it without a word; `dependency:list` resolved `dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT:compile` from the local repository. Prefer `-am`; install only when a build outside this reactor must consume the module.
:::

:::yourturn Which command after a signature change?
You change the signature of `AccountService.openAccount` in `ledger-core`. (a) Which command tests `ledger-core` and every module that could break, and nothing else? (b) Which plausible command would pass while the build is actually broken?
---
(a) `./mvnw -pl ledger-core -amd test`: core plus its dependents, which today is `ledger-app` (whose controller calls `openAccount`). (b) `./mvnw -pl ledger-core test` passes, because core on its own compiles; the broken call site lives in `ledger-app`, which is not in the run. Plain `./mvnw test` would also catch it, at the cost of building everything.
:::

## One Test, in One Module

Fast feedback means running less. Surefire's **`-Dtest`** parameter selects test classes by name pattern, and `Class#method` narrows it to one method:

```text
$ ./mvnw -pl ledger-core test -Dtest=AccountServiceTest
Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
$ ./mvnw -pl ledger-core test -Dtest='AccountServiceTest#listAccountsDelegatesToTheRepository'
Tests run: 1, Failures: 0, Errors: 0, Skipped: 0
```

(Surefire's docs say of the `#method` filter: "This feature is supported only for Junit 4.x and TestNG." That is out of date, and it worked with Surefire 3.5.6 and JUnit Jupiter, as shown.)

:::yourturn A filter across two modules
Predict the outcome of `./mvnw -pl ledger-app -am test -Dtest=AccountServiceTest`, module by module. Then say what the extra flag in every lesson's check command does.
---
The parent has no tests. In `ledger-core` the pattern matches and three tests pass. In `ledger-app` no class matches, and Surefire fails the build: `No tests matching pattern "AccountServiceTest" were executed! (Set -Dsurefire.failIfNoSpecifiedTests=false to ignore this error.)` (checked). The flag `-Dsurefire.failIfNoSpecifiedTests=false` turns "no match in this module" into a pass, which is why every `-Dgroups=lesson-NN` check command carries it; the course's `surefire-ran.mjs` then makes sure at least one test really ran somewhere.
:::

## A Goal You Type Runs Everywhere in the Run

The app still has to start. `spring-boot:run` is a goal typed on the command line, so Maven runs it in every project of the reactor, and `-pl ledger-app -am` selects three projects: the parent counts as something `ledger-app` needs, because it inherits from it. The log shows the goal reaching each one:

```text
[INFO] Building Ledger API (parent) 0.1.0-SNAPSHOT                        [1/3]
[INFO] --- spring-boot:4.1.2:run (default-cli) @ ledger-api ---
[INFO] Building Ledger Core 0.1.0-SNAPSHOT                                [2/3]
```

Neither the parent nor `ledger-core` has a `main` class, so the plugin must do nothing there. Without a guard the run dies at the first project: `Failed to execute goal org.springframework.boot:spring-boot-maven-plugin:4.1.2:run (default-cli) on project ledger-api: Unable to find a suitable main class`. The guard is written once, in the parent, using a section you have not needed before:

```xml
<build>
  <!-- pluginManagement: configuration applied to a plugin WHEREVER it runs in the reactor, without declaring it.
       `./mvnw -pl ledger-app -am spring-boot:run` also selects this parent and ledger-core, which have no main class,
       so the Boot plugin is skipped everywhere by default; ledger-app switches it back on. -->
  <pluginManagement>
    <plugins>
      <plugin>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-maven-plugin</artifactId>
        <configuration>
          <skip>true</skip>                        <!-- ← the default for every project in the reactor -->
        </configuration>
      </plugin>
    </plugins>
  </pluginManagement>
```

and in `ledger-app`'s plugin `<configuration>`, as the first element, `<skip>false</skip>` with the comment `<!-- The parent's pluginManagement skips the Boot plugin for library modules; this is THE application. -->`.

:::keyidea pluginManagement configures; plugins declare
`<build><plugins>` **declares** a plugin: it runs in this project and, from a parent, in every child (lesson 02's enforcer). `<build><pluginManagement>` only **configures** one: its version and `<configuration>` apply wherever the plugin does run, but it never makes the plugin run by itself. Configuration merges from parent to child, and the child's value wins. `<dependencyManagement>` is the same idea for dependencies: versions, not membership.
:::

```diagram
{
  "figure": "7.8",
  "caption": "The same managed setting reaches all three projects of the run, and only ledger-app overrides it, so the app starts exactly once.",
  "look": "Look at panel (c): the only box that changes colour is the one whose own POM says skip false. The parent and ledger-core never mention the goal and still obey the parent's default.",
  "type": "panels",
  "width": 468,
  "legend": [
    { "role": "build", "label": "configuration" },
    { "role": "backend", "label": "app started" },
    { "box": "dashed", "label": "goal skipped" }
  ],
  "panels": [
    { "title": "(a) ledger-api", "spec": { "type": "boxes", "nodes": [
      { "id": "s", "label": "skip = true", "sub": "pluginManagement", "x": 0, "y": 0, "w": 132, "h": 40, "role": "build" },
      { "id": "r", "label": "run", "sub": "skipped", "x": 0, "y": 100, "w": 132, "h": 40, "dashed": true } ],
      "edges": [ { "from": "s", "to": "r", "label": "inherits" } ] } },
    { "title": "(b) ledger-core", "spec": { "type": "boxes", "nodes": [
      { "id": "s", "label": "skip = true", "sub": "from the parent", "x": 0, "y": 0, "w": 132, "h": 40, "role": "build" },
      { "id": "r", "label": "run", "sub": "skipped", "x": 0, "y": 100, "w": 132, "h": 40, "dashed": true } ],
      "edges": [ { "from": "s", "to": "r", "label": "inherits" } ] } },
    { "title": "(c) ledger-app", "spec": { "type": "boxes", "nodes": [
      { "id": "s", "label": "skip = false", "sub": "own <configuration>", "x": 0, "y": 0, "w": 132, "h": 40, "role": "build", "accent": true },
      { "id": "r", "label": "run", "sub": "starts the app", "x": 0, "y": 100, "w": 132, "h": 40, "role": "backend" } ],
      "edges": [ { "from": "s", "to": "r", "label": "overrides" } ] } }
  ]
}
```

:::worked One plugin, four authors
Where does each line of `ledger-app`'s effective `spring-boot-maven-plugin` come from? Run `./mvnw -pl ledger-app help:effective-pom -Dverbose -Doutput=target/eff.xml` and read the origin comments.

**Solution.** The verbose effective POM annotates every line with the file and line that set it:

| effective line | written in | line |
|---|---|---|
| `<version>4.1.2</version>` | `spring-boot-dependencies:4.1.2` | 3746 |
| `<goal>repackage</goal>` execution | `spring-boot-starter-parent:4.1.2` | 212 |
| `<mainClass>${start-class}</mainClass>` | `spring-boot-starter-parent:4.1.2` | 217 |
| `<skip>false</skip>` | `ledger-app` | 69 |
| `<profile>dev</profile>` | `ledger-app` | 72 |

The parent's `<skip>true</skip>` (`ledger-api`, line 54) appears in the same file, but only inside the `pluginManagement` copy; in the plugin that actually runs, `ledger-app`'s value replaced it. Four POMs wrote one plugin's configuration, and the most specific one won the one setting they disagreed on.
:::

`ledger-core` additionally keeps the `spring-boot.run.skip` property, the user property behind the `run` goal's `skip` parameter ("Skip the execution", default `false`). It is redundant with the parent's default, and harmless. The Nx `serve` target in `apps/ledger-api/project.json` now uses exactly this command:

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

```diagram
{
  "figure": "7.9",
  "caption": "`./mvnw -pl ledger-app -am spring-boot:run` builds core, skips the goal twice, and starts the one application with core's fresh classes on its classpath.",
  "look": "Look at message 3, the crimson one: the classes `ledger-app` starts with come from `ledger-core/target/classes` in this run, not from `~/.m2`. Messages 1 and 2 are the two skipped runs.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "backend", "label": "module" },
    { "role": "frontend", "label": "HTTP client" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "m", "label": "./mvnw", "sub": "reactor", "role": "build", "mono": true },
    { "id": "p", "label": "ledger-api", "sub": "parent", "role": "build" },
    { "id": "c", "label": "ledger-core", "role": "backend" },
    { "id": "a", "label": "ledger-app", "role": "backend" },
    { "id": "h", "label": "curl", "sub": ":8080", "role": "frontend", "mono": true }
  ],
  "messages": [
    { "from": "m", "to": "p", "label": "run: skipped", "step": 1 },
    { "from": "m", "to": "c", "label": "compile; run: skipped", "step": 2 },
    { "from": "c", "to": "a", "label": "target/classes", "mono": true, "style": "accent", "step": 3 },
    { "from": "m", "to": "a", "label": "spring-boot:run", "mono": true, "step": 4 },
    { "from": "a", "to": "a", "label": "LedgerApplication" },
    { "from": "h", "to": "a", "label": "GET /api/bank", "mono": true, "step": 5 },
    { "from": "a", "to": "h", "label": "Ledger Bank (dev)", "style": "dashed" }
  ],
  "activations": [ { "actor": "a", "from": 3, "to": 6 } ]
}
```

:::tryit Watch the reactor decide
From `apps/ledger-api`, run `./mvnw -pl ledger-core -amd validate`, then `./mvnw -pl ledger-app -am validate`, then (on a clean `~/.m2` only) `./mvnw -pl ledger-app test`.

**Predict first.** For each command, the list printed under `Reactor Build Order`, and whether the third succeeds on your machine.

**Where to look.** The `Reactor Build Order:` block at the top of each run and the `BUILD SUCCESS`/`BUILD FAILURE` line at the end. If the third command passes, run `ls ~/.m2/repository/dev/ledger` and you will see why.
:::

## Your task

:::recipe
Run everything from `apps/ledger-api`. The start tag added `ledger-app/src/test/java/dev/ledger/ReactorSmokeTest.java` (tagged `lesson-07`).

1. Create **`ledger-core/pom.xml`** exactly as shown (without the `←` comments).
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
3. **`pom.xml`** (parent): put `<module>ledger-core</module>` before `ledger-app`, and add the `<dependencyManagement>` block after `</modules>`.
4. **`pom.xml`** (parent): at the start of `<build>`, before `<plugins>`, add the `<pluginManagement>` block.
5. **`ledger-app/pom.xml`**: add the `ledger-core` dependency (no `<version>`) as the first entry in `<dependencies>`, and `<skip>false</skip>` as the first element of `spring-boot-maven-plugin`'s `<configuration>`.
6. **`project.json`**: change the `serve` command to `./mvnw -B -ntp -pl ledger-app -am spring-boot:run`.
7. Run `./mvnw -q -B -pl ledger-app -am test -Dgroups=lesson-07 -Dsurefire.failIfNoSpecifiedTests=false`, then `./mvnw -q -B -pl ledger-core test -Dtest=AccountServiceTest`, then `./mvnw -q -B test`. Or press **Check**, or run `npm run check -- 07 --repo practice` from the course root.
8. Start the API with `./mvnw -pl ledger-app -am spring-boot:run` and `curl localhost:8080/api/bank`; stop with Ctrl+C.
:::

Checked: step 7's first command (without `-q`) shows the three-project build order and `Tests run: 2, Failures: 0, Errors: 0, Skipped: 0` for `ReactorSmokeTest`; the second shows `Tests run: 3`; step 8 answers `{"bankName":"Ledger Bank (dev)","currency":"CAD","dailyTransferLimit":5000.0}`.

**Check** runs three things: a script that asks Maven for `project.modules` and reads the three POMs (module order, the version-less dependency, `${project.version}` in the parent, both `skip` settings, no web starter in core, `AccountService` only in core, the `serve` command); the `lesson-07` tests in a `-pl ledger-app -am` run; and `AccountServiceTest` alone in `ledger-core`, which must run at least three tests.

:::answers
1. Whether `~/.m2` holds a `ledger-core`. `-pl ledger-app` puts only `ledger-app` in the run, so Maven looks for core in the local repository and then Maven Central. On a clean machine there is none and the build fails, which is the honest outcome; after an `install` it silently uses an old copy.
2. The reactor. It reads every module's POM, sees that `ledger-app` depends on `ledger-core` and that both inherit from `ledger-api`, and sorts by those facts; the `<modules>` order would only break a tie.
3. The parent's `<pluginManagement>` sets the Boot plugin's `<skip>true</skip>` for every project in the run, and `ledger-app/pom.xml` overrides it with `<skip>false</skip>`. The goal runs three times and starts an application once.

*Modules list what is in the build; dependencies decide its order; the reactor is the only place a sibling is fresh.*
:::

## Takeaways

1. A multi-module build is one reactor run over several POMs: aggregation (`<modules>`) chooses the projects, inheritance (`<parent>`) shares settings, and dependencies sort them.
2. A sibling module is resolved from the current run first and from `~/.m2` otherwise; use `-pl … -am` to build a module with what it needs, and treat a `-pl` build that "works" after `install` with suspicion.
3. `pluginManagement` and `dependencyManagement` configure without adding anything; a child's own value wins, which is how one application opts back in to `spring-boot:run`.

## Suggested reading

- [Maven — Guide to working with multiple modules](https://maven.apache.org/guides/mini/guide-multiple-modules.html): the reactor's three duties and the full list of sorting rules.
- [Maven — Introduction to the POM, inheritance vs aggregation](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation): the two relationships of Figure 7.3, with examples.
- [Maven 3.9.15 — Command line options](https://maven.apache.org/ref/3.9.15/maven-embedder/cli.html): `-pl`, `-am`, `-amd`, `-rf`, `-o`.
- [Surefire — Running a single test](https://maven.apache.org/surefire/maven-surefire-plugin/examples/single-test.html): `-Dtest` patterns and the `Class#method` syntax.
- [Surefire — `surefire:test` parameters](https://maven.apache.org/surefire/maven-surefire-plugin/test-mojo.html): `failIfNoSpecifiedTests` (user property `surefire.failIfNoSpecifiedTests`, default `true`).
- [Spring Boot Maven Plugin — spring-boot:run](https://docs.spring.io/spring-boot/maven-plugin/run.html): the `skip` parameter and its user property.
