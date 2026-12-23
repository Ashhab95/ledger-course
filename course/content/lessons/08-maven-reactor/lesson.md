---
id: "08"
slug: "08-maven-reactor"
title: "The reactor: multi-module builds and module selection"
phase: 1
minutes: 90
format: 3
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
prereqs: ["04", "07"]
figures: 8
deferred:
  - { what: "the full list of versions behind the parent (a BOM), and the version table `<dependencyManagement>` in general", where: "lesson 09" }
  - { what: "the inside of the runnable jar, where ledger-core's jar sits among the libraries", where: "lesson 09" }
  - { what: "a third module, generated from the contract", where: "lesson 27" }
  - { what: "`project.json` and the `serve` command Nx runs", where: "lesson 20" }
  - { what: "resuming a failed multi-module build and building offline", where: "lesson 10" }
  - { what: "`./mvnw install`: handing a module to builds outside this one", where: "lesson 46" }
---

Since lesson 01, all of Ledger's server code has lived in one part of the build, the folder `ledger-app`: the window clerks (the controllers), the officer (the account service), the archivist (the repository), the settings record from lesson 06 and the rejection desk from lesson 07. It works, and nothing in it stops the officer from reaching for a clerk's tools. This lesson splits the server into two parts. The bank's rules and storage move into a new part, `ledger-core`, that cannot see the web at all; the old part keeps the windows and the starting class, and uses the new one. One Maven command still builds both, in the right order. Along the way you finally learn what the first flag in your run command has been selecting since lesson 01.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "core",
  "builtThrough": "08",
  "figure": "8.1",
  "caption": "On disk, the server folder `apps/ledger-api` gains a second module, `ledger-core`, which `ledger-app` uses.",
  "look": "Look at the bottom right: two solid module boxes under the server, and the arrow between them says `ledger-app` uses `ledger-core`, never the other way. Every dashed box arrives later in the course (the Angular app in lesson 18, the contract in lesson 26)."
}
```

Figure 8.1 is the third standing map, the one that shows folders rather than layers: where each part of Ledger lives on disk. Lesson 00 kept it out of sight because almost nothing on it existed. Today only the two boxes at the bottom right matter, and the crimson one is new. The frame around everything is the course's one folder, which the tool Nx looks after from lesson 18 on; ignore it for now.

## Why one module is no longer enough

Look at the list of what `ledger-app` holds today and ask which classes need the web.

| Class | Needs HTTP, JSON, the web server? |
|---|---|
| `AccountController`, `BankController`, `ApiExceptionHandler` | yes: they are the window |
| `OpenAccountRequest`, `AccountResponse` | yes: they are the shape of the slips |
| `LedgerApplication`, `DemoDataLoader`, `LedgerConfig` | they start and set up the program |
| `Account`, `AccountService`, `AccountRepository`, `InMemoryAccountRepository` | **no**: they are the bank itself |
| `AccountNotFoundException`, `LedgerProperties`, `ReferenceGenerator` | **no** |

The bank's rules do not need HTTP. Lesson 00's click path put the service below the controller for exactly that reason: the officer applies the rules, and whether the request arrived through a web page, a test or a command line is the clerk's business. Lesson 04's `AccountServiceTest` already relies on it, testing the service with no web server anywhere.

Today that separation is a habit, not a rule. Every class in `ledger-app` can see every library `ledger-app` names, and `ledger-app` names the web starter. So nothing stops someone, or an assistant in a hurry, from making `AccountService` return a `ResponseEntity` or import a request record. The code would compile, the tests would pass, and the rules would quietly start to depend on the web. Habits erode; a rule the compiler enforces does not.

There is a second reason, which the course needs soon. Phase 2 gives the bank a real ledger book, a database, and that machinery belongs with the rules, not with the windows. Lesson 27 adds a third module generated from the contract. A server made of parts, each with a clear job, has room for both.

## What a module is, and what it can see

In lesson 00's branch, Maven is the contractor who fits out the branch from a plan, the POM. Until now the branch has had one section and one plan. A large building is not built from a single sheet: each section has its own plan, saying what that section is and what goes into it, and the contractor builds the sections in the order they lean on each other. A **module** is one such section: a folder with its own POM, its own source folder, and its own list of dependencies.

That list is what makes the split a rule. When Maven compiles a module, the compiler sees exactly two things: the module's own classes, and the jars its POM names (with what those bring in turn, as lesson 02 showed). Nothing else exists for it. If `ledger-core`'s POM never names the web starter, then no class in `ledger-core` can mention a controller annotation, a `ResponseEntity` or Tomcat: the compiler cannot find them. The habit "the officer does not touch the window's tools" becomes a compile error.

```diagram
{
  "figure": "8.2",
  "type": "compare",
  "width": 500,
  "caption": "In one module any class may import any other; in two modules the bank's rules cannot see the web, because the web is not on their list.",
  "look": "Look at the right-hand side for an arrow from `ledger-core` up into `ledger-app`. There is none, and there cannot be one: the compiler would not find the classes.",
  "legend": [
    { "role": "backend", "label": "a Ledger class" },
    { "line": "dashed", "label": "possible, unwanted" }
  ],
  "left": { "title": "before: one module", "spec": { "type": "boxes",
    "groups": [ { "label": "ledger-app", "nodes": ["c", "s", "h"], "role": "backend" } ],
    "nodes": [
      { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 10, "y": 24, "w": 180, "h": 34 },
      { "id": "s", "label": "AccountService", "role": "backend", "mono": true, "x": 10, "y": 124, "w": 180, "h": 34 },
      { "id": "h", "label": "ApiExceptionHandler", "role": "backend", "mono": true, "x": 10, "y": 176, "w": 180, "h": 34 } ],
    "edges": [ { "from": "s", "to": "c", "label": "may import", "style": "dashed" } ] } },
  "right": { "title": "after: two modules", "spec": { "type": "boxes",
    "groups": [ { "label": "ledger-app", "nodes": ["h", "c"], "role": "backend" }, { "label": "ledger-core", "nodes": ["s"], "role": "backend" } ],
    "nodes": [
      { "id": "h", "label": "ApiExceptionHandler", "role": "backend", "mono": true, "x": 10, "y": 24, "w": 180, "h": 34 },
      { "id": "c", "label": "AccountController", "role": "backend", "mono": true, "x": 10, "y": 68, "w": 180, "h": 34 },
      { "id": "s", "label": "AccountService", "role": "backend", "mono": true, "accent": true, "x": 10, "y": 176, "w": 180, "h": 34 } ],
    "edges": [ { "from": "c", "to": "s", "label": "calls" } ] } }
}
```

If you have used a Python workspace (uv or Poetry) with a local `core` package that an `app` package installs by path, this is the same arrangement: `app` lists `core` as a dependency, and `core` has no idea `app` exists.

Here is the split the answer key makes. The left column moves; nothing else changes.

| Moves to `ledger-core` | Stays in `ledger-app` |
|---|---|
| `Account`, `AccountRepository`, `InMemoryAccountRepository`, `AccountService`, `AccountNotFoundException` | the controllers, the request and response records, `ApiExceptionHandler` |
| `LedgerProperties`, `ReferenceGenerator` | `LedgerApplication`, `DemoDataLoader`, `LedgerConfig` |
| the test `AccountServiceTest` | the controller tests, and this lesson's new `ReactorSmokeTest` |

:::trap A package is not a module
The classes move to a different folder, but their package stays `dev.ledger.account`; not one line of Java changes. A package is the name inside the code (the `package` line at the top of each file). A module is the section of the build the file sits in. The two are independent: after the split, the package `dev.ledger.account` is spread over two modules, and that is fine. It is also why Spring still finds `AccountService` when the application starts: lesson 04's scanning looks for classes by package, starting from the package of the starting class, wherever the class files came from.
:::

:::worked A controller in the back office
After the split, someone puts a class annotated `@RestController` into `ledger-core` and compiles only that module. What happens, and why?

**Solution.** Follow what `ledger-core`'s compiler can see.

| Question | Answer |
|---|---|
| What does `ledger-core/pom.xml` name? | Spring's core starter, with no web part (the next section shows it) |
| Where does `@RestController` live? | in Spring's web library, brought by the web starter |
| Is the web starter on `ledger-core`'s list? | no |

So the class cannot compile. When we tried it, the build stopped with `CoreController.java:[3,47] package org.springframework.web.bind.annotation does not exist`, then `cannot find symbol` at the annotation. It is the same shape as the errors in lessons 01 and 02 (code mentions a library that no dependency provides), and this time the error is the point: the rule that used to be a code-review comment is now enforced by the compiler.
:::

## The new module's plan

`ledger-core` needs a plan of its own: a `pom.xml` in the new folder `apps/ledger-api/ledger-core`. Read it in bands, as lesson 02 taught you to read `ledger-app`'s.

```xml apps/ledger-api/ledger-core/pom.xml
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
      <artifactId>spring-boot-starter</artifactId>
    </dependency>

    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
  </dependencies>
</project>
```

The opening lines and the `<parent>` block are the same as in `ledger-app`'s POM, word for word. Lesson 03 read that block: it says "this plan builds on the plan one folder up", the server's parent POM. So the new module inherits what `ledger-app` inherits: the group, the version, Java 21, the enforcer rule, and the list of tested versions that lets Spring Boot's starters appear without a version.

Then comes who this module is. Its `artifactId` is `ledger-core`; with the inherited group and version, its coordinates (lesson 02) are `dev.ledger:ledger-core:0.1.0-SNAPSHOT`. That three-part name is how `ledger-app` will ask for it.

Skip the `<properties>` block for now; it belongs to the last section of the lesson, where the app is started.

Last, what the module needs. This is the band that enforces the split. `spring-boot-starter` is Spring Boot's core starter: Spring's container, so that the labels from lesson 04 (the ones that mark a service or a repository) work, plus settings support and logging, and nothing for the web. Compare it with `ledger-app`'s list, which names `spring-boot-starter-webmvc`. The test starter is the one from lesson 02, marked for tests only; `AccountServiceTest` moves here and needs it.

## Two arrows in opposite directions

`ledger-core` now has a plan. Two things are still missing: the parent does not know the new section exists, and `ledger-app` does not know it may use it. Each is one link between two POMs, and the two links point in opposite directions.

**The parent lists its modules.** The parent POM, `apps/ledger-api/pom.xml`, has carried a short list since lesson 01, with one entry. It gains a line:

```xml apps/ledger-api/pom.xml (the module list)
  <!-- Reactor: Maven sorts these by their dependencies, so ledger-core always builds before ledger-app. -->
  <modules>
    <module>ledger-core</module>
    <module>ledger-app</module>
  </modules>
```

Each `<module>` names a folder next to the parent POM. The list says "when someone runs Maven here, these sections are part of the job". Maven calls that relationship **aggregation**: the parent gathers its modules into one build. This arrow points down, from the parent to each module, and it is written in the parent.

Lesson 03 followed the other arrow, `<parent>`, which points up, from a module to the plan it builds on, and is written in the module. The two are easy to confuse because Ledger's parent does both jobs. They are independent: `<parent>` carries settings down to a module; `<modules>` makes a command run on the parent also run on each module.

**`ledger-app` names `ledger-core` as a dependency.** To `ledger-app`, the new module is a library like any other, named by coordinates. Its POM gains, as the first entry of its list:

```xml apps/ledger-api/ledger-app/pom.xml (first in <dependencies>)
    <!-- Our domain module. Version comes from the parent's dependencyManagement. -->
    <dependency>
      <groupId>dev.ledger</groupId>
      <artifactId>ledger-core</artifactId>
    </dependency>
```

This third link has nothing to do with the parent. It runs sideways, between the two modules, and it is the only one of the three that says which module needs which.

```diagram
{
  "figure": "8.3",
  "type": "boxes",
  "width": 500,
  "caption": "Three links connect the same three POMs, each written in a different file, and only the dependency says which module needs which.",
  "look": "Look at the crimson arrow: it runs between the two modules and never touches the parent. The parent lists both modules and gives both its settings, but neither module needs the parent's code, because it has none.",
  "legend": [
    { "role": "build", "label": "the parent POM" },
    { "role": "backend", "label": "a module that makes a jar" },
    { "line": "dashed", "label": "<parent>: builds on" },
    { "line": "muted", "label": "<module>: part of the build" }
  ],
  "nodes": [
    { "id": "p", "label": "ledger-api", "sub": "the parent", "role": "build", "mono": true, "x": 180, "y": 0, "w": 140, "h": 44 },
    { "id": "c", "label": "ledger-core", "role": "backend", "mono": true, "x": 0, "y": 150, "w": 140, "h": 44 },
    { "id": "a", "label": "ledger-app", "role": "backend", "mono": true, "x": 360, "y": 150, "w": 140, "h": 44 }
  ],
  "edges": [
    { "from": "c", "to": "p", "label": "<parent>", "mono": true, "style": "dashed", "labelPos": 0.72, "via": [ { "x": 20, "y": 22 } ] },
    { "from": "a", "to": "p", "label": "<parent>", "mono": true, "style": "dashed", "labelPos": 0.72, "via": [ { "x": 480, "y": 22 } ] },
    { "from": "p", "to": "c", "label": "<module>", "mono": true, "style": "muted", "via": [ { "x": 220, "y": 96 }, { "x": 70, "y": 96 } ] },
    { "from": "p", "to": "a", "label": "<module>", "mono": true, "style": "muted", "via": [ { "x": 280, "y": 96 }, { "x": 430, "y": 96 } ] },
    { "from": "a", "to": "c", "label": "depends on", "style": "accent" }
  ]
}
```

### Where the version comes from

The dependency above has no `<version>`, like the Spring Boot starters. Lesson 02 told you why those need none: a list of tested versions up the parent chain supplies them. Ledger's own module is not on Spring Boot's list, so the parent POM adds a small list of its own, a section called `<dependencyManagement>`:

```xml apps/ledger-api/pom.xml (after </modules>)
  <!-- Versions for our OWN modules live here, so children declare them without a <version>. -->
  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>dev.ledger</groupId>
        <artifactId>ledger-core</artifactId>
        <version>${project.version}</version>
      </dependency>
    </dependencies>
  </dependencyManagement>
```

Read it as a table of versions, nothing more. It adds no library to any module. It only says "if a module asks for `dev.ledger:ledger-core` without a version, here is the version". Spring Boot's own list of about 1,900 versions is the same kind of table, inherited from further up; lesson 09 opens it.

The version itself is written `${project.version}`: a reference of the kind lesson 03 showed in the starter parent, which Maven replaces with this POM's own version, `0.1.0-SNAPSHOT`. When the team moves the server to a new version, this line follows by itself.

:::yourturn Moving to 0.2.0-SNAPSHOT
The team moves the server's version from `0.1.0-SNAPSHOT` to `0.2.0-SNAPSHOT`. (a) Which `<version>` lines must change, and in which files? (b) Which version line does not need to change, and why? (c) What goes wrong if `ledger-core/pom.xml` is forgotten?
---
(a) Three: the parent's own `<version>`, and the version inside the `<parent>` block of each module's POM. Lesson 03 showed that a module's `<parent>` block is an exact address: all three coordinates must match the parent it points at. (b) The `${project.version}` line in the parent's `<dependencyManagement>`. It is a placeholder for the parent's own version, so it becomes `0.2.0-SNAPSHOT` with no edit, and `ledger-app` then asks for the new `ledger-core`. (c) `ledger-core` still points at a parent `0.1.0-SNAPSHOT`, which the file one folder up no longer is. Maven refuses the address and cannot read `ledger-core`'s plan at all, with the `Non-resolvable parent POM` message of lesson 03's Worked example "One character breaks the parent". Lesson 10 practises reading failures of this kind.
:::

## The reactor builds the sections in the order they lean on each other

With two modules, order matters. `ledger-app` cannot compile until `ledger-core`'s classes exist, because the controller calls `AccountService`. Somebody has to work out that `ledger-core` comes first. That somebody is the part of Maven called the **reactor**: when one command covers several projects, the reactor collects them, sorts them, and builds them one after another.

:::docs https://maven.apache.org/guides/mini/guide-multiple-modules.html
"The mechanism in Maven that handles multi-module projects is referred to as the *reactor*. This part of the Maven core does the following: Collects all the available modules to build; Sorts the projects into the correct build order; Builds the selected projects in order."
:::

You have seen its output since lesson 02, which parked the lines `Reactor Build Order` and `Reactor Summary` for this lesson. Here they are from the test command once the split is done:

```terminal
$ ./mvnw test
[INFO] Reactor Build Order:
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger Core                                                        [jar]
[INFO] Ledger App                                                         [jar]
…
[INFO] Reactor Summary for Ledger API (parent) 0.1.0-SNAPSHOT:
[INFO] Ledger API (parent) ................................ SUCCESS [  0.101 s]
[INFO] Ledger Core ........................................ SUCCESS [  1.659 s]
[INFO] Ledger App ......................................... SUCCESS [  2.525 s]
[INFO] BUILD SUCCESS
```

The first block, printed before any work, is the plan: the projects in the order they will be built, each with what it produces: the parent produces no jar, each module a jar. The names come from the name line of each POM. The second block, printed at the end, is the report: one line per project, with its result and how long it took. Before this lesson both blocks had two lines, the parent and `ledger-app`.

### How the reactor decides the order

The order did not come from the `<modules>` list. To prove it, swap the two `<module>` lines so that `ledger-app` is listed first, and run `./mvnw validate` (the first phase of the lifecycle, which only checks the plans and is fast):

:::worked Typing the modules backwards
With `<module>ledger-app</module>` listed before `<module>ledger-core</module>`, what does `Reactor Build Order` print?

**Solution.** The reactor sorts by what each project needs, and uses the typed order only to break a tie.

| What the reactor reads | What it concludes |
|---|---|
| `ledger-app` depends on `ledger-core` | core before app |
| both modules name `ledger-api` as their parent | the parent before both |
| the `<modules>` list says app, core | not consulted: no tie is left to break |

We ran it, and the order was unchanged: the parent, then Ledger Core, then Ledger App. The `<modules>` list says which folders are part of the build; the dependencies decide the order. Swap the lines back afterwards.
:::

```diagram
{
  "figure": "8.4",
  "type": "panels",
  "width": 500,
  "caption": "The reactor turns a list of modules into a build order by reading what each module depends on.",
  "look": "Look at panels (a) and (c): the order typed and the order built are opposite. The one arrow in panel (b) is the only input that decided it.",
  "legend": [
    { "role": "build", "label": "the parent POM" },
    { "role": "backend", "label": "a module" }
  ],
  "panels": [
    { "title": "(a) as typed", "spec": { "type": "stack", "layers": [
      { "label": "<modules>", "role": "build", "mono": true },
      { "label": "1. ledger-app", "role": "backend", "mono": true },
      { "label": "2. ledger-core", "role": "backend", "mono": true } ] } },
    { "title": "(b) as read", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "ledger-app", "role": "backend", "mono": true, "x": 6, "y": 0, "w": 120, "h": 36 },
      { "id": "c", "label": "ledger-core", "role": "backend", "mono": true, "x": 6, "y": 110, "w": 120, "h": 36 } ],
      "edges": [ { "from": "a", "to": "c", "label": "depends on", "style": "accent" } ] } },
    { "title": "(c) as built", "spec": { "type": "stack", "layers": [
      { "label": "1. ledger-api", "role": "build", "mono": true },
      { "label": "2. ledger-core", "role": "backend", "mono": true },
      { "label": "3. ledger-app", "role": "backend", "mono": true } ] } }
  ]
}
```

### Each section is finished before the next begins

Lesson 02 said that asking for a phase runs every phase before it. In a multi-module build, the reactor does that for one project at a time: the whole of `./mvnw test`, compile and test, runs in `ledger-core` before anything happens in `ledger-app`.

```diagram
{
  "figure": "8.5",
  "type": "timeline",
  "width": 500,
  "caption": "One `./mvnw test` is three builds in a row, and `ledger-app` starts compiling only after `ledger-core`'s tests have passed.",
  "look": "Look at the marker: `ledger-app` starts at 1.76 s, the moment `ledger-core` finishes. A failing test in `ledger-core` would end the run there, and `ledger-app` would never be compiled.",
  "legend": [
    { "role": "build", "label": "the parent POM" },
    { "role": "backend", "label": "a module" }
  ],
  "rows": [
    { "label": "ledger-api", "mono": true, "segments": [ { "from": 0, "to": 0.101, "label": "0.1 s", "role": "build" } ] },
    { "label": "ledger-core", "mono": true, "segments": [ { "from": 0.101, "to": 1.76, "label": "1.66 s", "role": "backend" } ] },
    { "label": "ledger-app", "mono": true, "segments": [ { "from": 1.76, "to": 4.285, "label": "2.53 s", "role": "backend" } ] }
  ],
  "markers": [ { "t": 1.76, "label": "core done", "accent": true } ],
  "ticks": [ { "t": 0, "label": "0 s" }, { "t": 1, "label": "1 s" }, { "t": 2, "label": "2 s" }, { "t": 3, "label": "3 s" }, { "t": 4, "label": "4 s" } ],
  "axis": "wall clock →"
}
```

That is the contractor's order on site: a section that leans on another is not started until the other has passed inspection. Here the building picture stops fitting in one place. The sections are built separately, but they do not stay separate: when `ledger-app` is packed into its runnable jar (lesson 02), `ledger-core`'s jar goes inside it, among the libraries, and the server still runs as one program. On our machine `ledger-core-0.1.0-SNAPSHOT.jar` (10,881 bytes) sits in the runnable jar next to Spring's jars; lesson 09 opens the jar.

:::trap A reactor is not a loop
Sorting needs a direction. If `ledger-core` also named `ledger-app` as a dependency, neither could be built first, and Maven refuses before building anything. We added that dependency and ran `./mvnw validate`: `The projects in the reactor contain a cyclic reference: … dev.ledger:ledger-core:0.1.0-SNAPSHOT --> dev.ledger:ledger-app:0.1.0-SNAPSHOT …`. An assistant that "fixes" a missing class in `ledger-core` by adding `ledger-app` to its dependencies produces exactly this. If two modules seem to need each other, the shared part belongs in the lower one.
:::

## Choosing what to build: `-pl` and `-am`

Since lesson 01 you have started the server with `./mvnw -pl ledger-app spring-boot:run`, and lessons 01 and 02 parked the `-pl ledger-app` part for today. Now there is something to select between.

`-pl` stands for "projects list". It tells the reactor: of all the projects this folder's build contains, take only these. With one module, `-pl ledger-app` left out nothing but the parent, so it never mattered. Now it leaves out `ledger-core` too. Watch what happens when you ask for the tests of `ledger-app` alone:

```terminal
$ ./mvnw -pl ledger-app test
[INFO] Building Ledger App 0.1.0-SNAPSHOT
[INFO] BUILD FAILURE
[ERROR] Failed to execute goal on project ledger-app: Could not resolve dependencies for project dev.ledger:ledger-app:jar:0.1.0-SNAPSHOT
[ERROR] dependency: dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT (compile)
[ERROR] 	Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT
```

`ledger-core` is right there on disk, one folder over, and Maven says it cannot find it. Why?

Because, to Maven, a dependency is a jar named by coordinates, and it looks for that jar in a fixed order of places. First it looks among the projects of **this run**: if `ledger-core` is being built by the same command, Maven uses its fresh output directly. Then it looks on the shelf, the local repository `~/.m2/repository` from lesson 02. Then it asks the warehouse, Maven Central. `-pl ledger-app` took `ledger-core` out of the run; nobody ever put a `ledger-core` on your shelf; and Ledger was never published to Central. Three places, three misses.

```diagram
{
  "figure": "8.6",
  "type": "stack",
  "width": 500,
  "caption": "Maven looks for a sibling module in the current run first, then on your shelf, then in Maven Central, so a sibling left out of the run is usually not found at all.",
  "look": "Look at the top layer: it is the only place that holds the code currently on your disk. The two below can only hold a copy from some earlier moment, or nothing.",
  "legend": [
    { "role": "backend", "label": "this build" },
    { "role": "infra", "label": "a repository" },
    { "line": "muted", "label": "not found: look lower" }
  ],
  "layers": [
    { "id": "r", "label": "the projects of this run", "sub": "ledger-core, built just now", "role": "backend", "accent": true },
    { "id": "l", "label": "your shelf", "sub": "~/.m2/repository", "role": "infra", "mono": true },
    { "id": "c", "label": "Maven Central", "sub": "Ledger is never published there", "role": "infra" }
  ],
  "arrows": [
    { "from": "r", "to": "l", "label": "not in the run", "style": "muted" },
    { "from": "l", "to": "c", "label": "not on the shelf", "style": "muted" }
  ],
  "side": [
    { "layer": "r", "text": "-am puts core here" },
    { "layer": "c", "text": "BUILD FAILURE" }
  ]
}
```

The fix is a second flag, `-am`, "also make": take the projects I listed, and also every project they need. `ledger-app` needs `ledger-core` (its dependency) and the parent (it builds on it), so `-pl ledger-app -am` puts all three back in the run, in the reactor's order:

```terminal
$ ./mvnw -pl ledger-app -am validate
[INFO] Reactor Build Order:
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger Core                                                        [jar]
[INFO] Ledger App                                                         [jar]
```

The flag has a mirror, `-amd`, "also make dependents": take the listed projects and every project that depends on them. It answers the question you ask after changing the rules: "I changed `ledger-core`; what could break?"

```terminal
$ ./mvnw -pl ledger-core -amd validate
[INFO] Reactor Build Order:
[INFO] Ledger Core                                                        [jar]
[INFO] Ledger App                                                         [jar]
```

The parent is absent from that list: it does not depend on `ledger-core`, it only lists it. The whole selection fits in one table, and the table is the part to own; the flags' long names are on Maven's command-line reference when you need them.

| Command (in `apps/ledger-api`) | Projects in the run | Use it when |
|---|---|---|
| `./mvnw test` | parent, core, app | you want everything |
| `./mvnw -pl ledger-app test` | app only | almost never: core must come from the shelf |
| `./mvnw -pl ledger-app -am test` | parent, core, app | you work on the app and want what it needs |
| `./mvnw -pl ledger-core -amd test` | core, app | you changed the rules and want everything that uses them |

:::keyidea A sibling module is fresh only inside the run
Maven uses a module's current code only when that module is built by the same command. Otherwise it falls back to whatever copy is on your shelf, if any. When `-pl` on its own says `Could not find artifact dev.ledger:ledger-core`, the fix is to add `-am`, so that the module it needs is built too.
:::

:::trap A passing -pl build is not proof
There is a second, worse fix for that error: `./mvnw install`, which copies the module's jar onto your shelf. After it, `-pl ledger-app` "works", because Maven now finds a `ledger-core` on the shelf. But it is the copy from the moment you installed, not your current code. Change `AccountService` tomorrow, run `-pl ledger-app test`, and the app is tested against yesterday's rules without a word of warning. We met a version of this while writing the course: another build on the same machine had put a different `ledger-core` on the shelf, and a `-pl` build compiled against it silently. Prefer `-am`. Installing has real uses, for builds outside this folder, and lesson 46 covers them.
:::

:::yourturn Which command after changing the rules?
You change the signature of `AccountService.openAccount` in `ledger-core`. (a) Which command tests `ledger-core` and everything that could break because of the change, and nothing else? (b) Which plausible command passes while the build is in fact broken?
---
(a) `./mvnw -pl ledger-core -amd test`: `ledger-core` and its dependents, which today means `ledger-app`, whose controller calls `openAccount`. (b) `./mvnw -pl ledger-core test`. `ledger-core` on its own compiles and its tests pass; the call that no longer matches is in `ledger-app`, which is not in the run. Plain `./mvnw test` would also catch it, by building everything.
:::

:::tryit One test, in one module
**Predict first.** `-Dtest=` names the test classes to run (Surefire, the test runner from lesson 02, reads it; you look up its patterns when you need them). Predict the outcome of each command, module by module:

```bash
./mvnw -pl ledger-core test -Dtest=AccountServiceTest
./mvnw -pl ledger-app -am test -Dtest=AccountServiceTest
```

**Where to look.** The lines that count tests, and the last line. The first command runs the three tests of `AccountServiceTest` in `ledger-core` and succeeds. The second also runs them in `ledger-core`, and then fails in `ledger-app`, where no class matches the name:

```terminal
[ERROR] Failed to execute goal …maven-surefire-plugin:3.5.6:test (default-test) on project ledger-app: No tests matching pattern "AccountServiceTest" were executed! (Set -Dsurefire.failIfNoSpecifiedTests=false to ignore this error.)
```

The setting that message suggests is the one you will see in the course's own check commands. It turns "no match in this module" into a pass, and the course then makes sure separately that at least one test really ran.
:::

Lesson 04 parked one more way of choosing tests, the one the course's checks use most. Every course test class carries a tag annotation naming its lesson, and, like every annotation, the tag does nothing by itself: JUnit, the test framework underneath, reads it. Where the test option above picks tests by class name, `-Dgroups=lesson-04` asks Surefire to run only the tests tagged for lesson 04, in every module of the run. The check commands pair it with the setting from the message above, and you copy the pair as one unit.

## Starting the application from a two-module build

The server still has to start. Lesson 01's command with `-pl ledger-app` alone now fails like the test above, so the command becomes:

```bash
./mvnw -pl ledger-app -am spring-boot:run
```

Before this lesson's last edit, that command fails too, in a way you have seen before:

```terminal
[INFO] Building Ledger API (parent) 0.1.0-SNAPSHOT                        [1/3]
[INFO] --- spring-boot:4.1.2:run (default-cli) @ ledger-api ---
[INFO] BUILD FAILURE
[ERROR] Failed to execute goal org.springframework.boot:spring-boot-maven-plugin:4.1.2:run (default-cli) on project ledger-api: Unable to find a suitable main class, please add a 'mainClass' property
```

`Unable to find a suitable main class` is the message lesson 01's Try-it produced before you had written the starting class. Now it comes from the parent.

Lesson 02 explained the last word of the command: it is not a phase, it calls one job of Spring Boot's plugin directly. A job named on the command line runs in *every* project of the run, and `-am` put three projects in it. The parent has no `main` method, and neither does `ledger-core`; only `ledger-app` does. So the job must start the application in one project and do nothing in the other two.

The plugin has a setting for that, `skip`. The parent sets it to `true` for every project, in its build section:

```xml apps/ledger-api/pom.xml (at the start of <build>, before <plugins>)
    <!-- pluginManagement: configuration applied to a plugin WHEREVER it runs in the reactor, without declaring it.
         `./mvnw -pl ledger-app -am spring-boot:run` also selects this parent and ledger-core, which have no main class,
         so the Boot plugin is skipped everywhere by default; ledger-app switches it back on. -->
    <pluginManagement>
      <plugins>
        <plugin>
          <groupId>org.springframework.boot</groupId>
          <artifactId>spring-boot-maven-plugin</artifactId>
          <configuration>
            <skip>true</skip>
          </configuration>
        </plugin>
      </plugins>
    </pluginManagement>
```

Lesson 03 showed you `<pluginManagement>` in its unhelpful role: a plugin listed there is configured but does not run by itself. Here that is exactly what is wanted. The block hires nobody; it only says "wherever Spring Boot's plugin does run, in the parent or any module that inherits from it, its default is skip". The parent and `ledger-core` inherit the default and skip. `ledger-app`, the one real application, overrides it in its own plugin configuration, which it has had since lesson 02:

```xml apps/ledger-api/ledger-app/pom.xml (inside the spring-boot-maven-plugin's <configuration>, first)
          <!-- The parent's pluginManagement skips the Boot plugin for library modules; this is THE application. -->
          <skip>false</skip>
```

A module's own setting wins over the one it inherits, so the job runs in `ledger-app` alone. `ledger-core` also carries the `spring-boot.run.skip` property you skipped earlier: it is the same switch, set a second way, for the run job only. It is redundant with the parent's default and harmless; the course's check looks for both.

```diagram
{
  "figure": "8.7",
  "type": "panels",
  "width": 500,
  "caption": "The same inherited setting reaches all three projects of the run, and only `ledger-app` overrides it, so the application starts exactly once.",
  "look": "Look at panel (c): the only box that changes is the one whose own POM says `skip` false. The parent and `ledger-core` never mention the job and still obey the default.",
  "legend": [
    { "role": "build", "label": "a setting" },
    { "role": "backend", "label": "the application starts" },
    { "box": "dashed", "label": "job skipped" }
  ],
  "panels": [
    { "title": "(a) ledger-api", "spec": { "type": "boxes", "nodes": [
      { "id": "s", "label": "skip = true", "sub": "the default", "role": "build", "x": 0, "y": 0, "w": 132, "h": 40 },
      { "id": "r", "label": "run", "sub": "skipped", "dashed": true, "x": 0, "y": 100, "w": 132, "h": 40 } ],
      "edges": [ { "from": "s", "to": "r", "label": "applies" } ] } },
    { "title": "(b) ledger-core", "spec": { "type": "boxes", "nodes": [
      { "id": "s", "label": "skip = true", "sub": "inherited", "role": "build", "x": 0, "y": 0, "w": 132, "h": 40 },
      { "id": "r", "label": "run", "sub": "skipped", "dashed": true, "x": 0, "y": 100, "w": 132, "h": 40 } ],
      "edges": [ { "from": "s", "to": "r", "label": "inherits" } ] } },
    { "title": "(c) ledger-app", "spec": { "type": "boxes", "nodes": [
      { "id": "s", "label": "skip = false", "sub": "its own setting", "role": "build", "accent": true, "x": 0, "y": 0, "w": 132, "h": 40 },
      { "id": "r", "label": "run", "sub": "starts Ledger", "role": "backend", "x": 0, "y": 100, "w": 132, "h": 40 } ],
      "edges": [ { "from": "s", "to": "r", "label": "overrides" } ] } }
  ]
}
```

With both settings in place, the same command builds the parent and `ledger-core`, skips the job in both without a word, and starts the application with `ledger-core`'s fresh classes:

```diagram
{
  "figure": "8.8",
  "type": "sequence",
  "width": 520,
  "caption": "`./mvnw -pl ledger-app -am spring-boot:run` skips the job twice, then starts the one application with the classes `ledger-core` just compiled.",
  "look": "Look at message 3, in crimson: the classes `ledger-app` starts with come from `ledger-core`'s build in this run, not from your shelf. Messages 1 and 2 are the two skipped runs.",
  "legend": [
    { "role": "build", "label": "Maven and the parent" },
    { "role": "backend", "label": "a module" },
    { "role": "frontend", "label": "the client" },
    { "line": "dashed", "label": "the answer" }
  ],
  "actors": [
    { "id": "m", "label": "./mvnw", "sub": "the reactor", "role": "build", "mono": true },
    { "id": "p", "label": "ledger-api", "sub": "parent", "role": "build" },
    { "id": "c", "label": "ledger-core", "role": "backend" },
    { "id": "a", "label": "ledger-app", "role": "backend" },
    { "id": "h", "label": "curl", "role": "frontend", "mono": true }
  ],
  "messages": [
    { "from": "m", "to": "p", "label": "run: skipped", "step": 1 },
    { "from": "m", "to": "c", "label": "compile; run: skipped", "step": 2 },
    { "from": "c", "to": "a", "label": "fresh classes", "style": "accent", "step": 3 },
    { "from": "m", "to": "a", "label": "spring-boot:run", "mono": true, "step": 4 },
    { "from": "h", "to": "a", "label": "GET /api/bank", "mono": true, "step": 5 },
    { "from": "a", "to": "h", "label": "Ledger Bank (dev)", "style": "dashed" }
  ],
  "activations": [ { "actor": "a", "from": 3, "to": 5 } ]
}
```

One more file runs this command for you. `apps/ledger-api/project.json` belongs to Nx, the workspace tool you start using in lesson 18; lesson 20 reads this file properly. One of its lines is the command Nx uses to start the server, and it still says lesson 01's `-pl ledger-app spring-boot:run`. The task changes that line to the new command and nothing else.

:::tryit With your assistant: the missing artifact
**Predict first.** Paste the line `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT` to your assistant with the command that produced it, `./mvnw -pl ledger-app test`, and ask for a fix. Write down the fix you expect from this lesson, and the plausible fix you would refuse.

**Where to look.** The right answer adds `-am` (or drops `-pl`), so that `ledger-core` is built in the same run. The answer to refuse is "run `./mvnw install` first": it makes the error go away by putting a copy of `ledger-core` on your shelf, and from then on `-pl` builds use that copy, however old it gets. A third answer, "add a `<version>` to the dependency", misreads the error: the version is already in the message.
:::

## Your task

:::recipe Split the server into ledger-core and ledger-app
Work in `practice/`, in the IDE's terminal. Every command runs in `apps/ledger-api`, and every path below is relative to it.

1. Press Start lesson in the Build tab. It adds `ReactorSmokeTest.java` to `ledger-app`'s tests: it checks that `AccountService` is loaded from `ledger-core`, so it fails until the split is done. Read it; never edit it.

2. Move into the server folder (skip if you are there) and run the tests:

   ```bash
   cd apps/ledger-api
   ./mvnw test
   ```

   Expect `BUILD FAILURE` with one failing test: `ReactorSmokeTest` expected the class's location to contain `ledger-core`, and it was `ledger-app/target/classes`.

3. Create the folder `ledger-core` and in it `pom.xml`, pasting the listing from "The new module's plan". This is the new section's plan.

4. Move the classes and their test. Paste these lines into the terminal; `git mv` moves a file and tells git it was moved:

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

   The classes are in their new section; not a line of Java changed.

5. In the parent, `pom.xml`, add `<module>ledger-core</module>` to the module list, before `ledger-app`, so that it reads as in "Two arrows in opposite directions". Then paste the `<dependencyManagement>` block from "Where the version comes from" right after `</modules>`. The parent now knows the section and its version.

6. Still in the parent `pom.xml`, paste the `<pluginManagement>` block from "Starting the application from a two-module build" inside `<build>`, right after the opening `<build>` line and before `<plugins>`. This makes skipping the run job the default.

7. In `ledger-app/pom.xml`, paste the dependency on `ledger-core` from "Two arrows in opposite directions" as the first entry of its dependency list. The app now uses the core.

8. In the same file, find the block for Spring Boot's plugin and paste the skip line with its comment (from "Starting the application from a two-module build") as the first entry of its configuration. The app is now the one project that starts.

9. In `project.json`, find the target named serve and change its command so that it reads as below; only the `-am` is new. (The two flags at the front tune Maven's output for a tool rather than a person; lesson 20 comes back to this file.)

   ```text
   "command": "./mvnw -B -ntp -pl ledger-app -am spring-boot:run"
   ```

   Nx's way of starting the server now matches yours.

10. Run the tests again with the same command. Expect three projects in the build order (parent, core, app), two passing tests in `ReactorSmokeTest`, and success at the end.

11. Try two rows of the selection table. The first should fail with `Could not find artifact dev.ledger:ledger-core`; the second should succeed:

    ```bash
    ./mvnw -pl ledger-app test
    ./mvnw -pl ledger-app -am test
    ```

12. Start the server with the new command, then ask it about the bank from a second terminal:

    ```bash
    ./mvnw -pl ledger-app -am spring-boot:run      # first terminal: from now on, this starts Ledger's server
    curl localhost:8080/api/bank                   # second terminal
    ```

    Expect the bank's description, `{"bankName":"Ledger Bank (dev)",…}`. Stop the server with Ctrl+C.

13. Press Check my work. It asks Maven for the module list and reads the three POMs and `project.json`, runs this lesson's test in a `-pl ledger-app -am` build, and runs `AccountServiceTest` alone in `ledger-core`. (From a terminal: `npm run check -- 08` in the course folder.)
:::

## Takeaways

1. A module is a section of the build with its own POM, its own source folder and its own list of dependencies; because a module's code can see only what its list names, putting the bank's rules in `ledger-core`, without the web starter, turns "the rules do not touch HTTP" into a compile error.
2. The reactor is the part of Maven that builds several projects in one command: the parent's `<modules>` list says which projects are in the build, the dependencies between them decide the order, and each project is built completely before the next begins.
3. `-pl` picks projects from the build and `-am` adds the projects they need; a sibling module is up to date only when it is built in the same run, so `-pl ledger-app -am` is the everyday form and `install` is not a fix.

## Suggested reading

- [Maven — Guide to working with multiple modules](https://maven.apache.org/guides/mini/guide-multiple-modules.html): the reactor's three duties and its sorting rules, on one short page.
- [Maven — Inheritance vs aggregation](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation): the two arrows of Figure 8.3 with small examples; read this section only.
- [Maven 3.9.15 — Command line options](https://maven.apache.org/ref/3.9.15/maven-embedder/cli.html): where every flag of this lesson is listed with its long name; the place to look up any other flag.
- [Surefire — Running a single test](https://maven.apache.org/surefire/maven-surefire-plugin/examples/single-test.html): the patterns `-Dtest` accepts, for when you need more than one class name.
- [Spring Boot Maven Plugin — spring-boot:run](https://docs.spring.io/spring-boot/maven-plugin/run.html): the `skip` setting and its property, in the parameter table.
