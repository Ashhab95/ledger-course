---
id: "02"
slug: "02-what-maven-did"
title: "What Maven did: the POM, where jars come from, the lifecycle and a jar you can run"
phase: 1
minutes: 70
format: 3
concepts:
  - { name: "Maven — What is Maven?", url: "https://maven.apache.org/what-is-maven.html" }
  - { name: "Maven — Introduction to the build lifecycle", url: "https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html" }
  - { name: "Maven — Introduction to repositories", url: "https://maven.apache.org/guides/introduction/introduction-to-repositories.html" }
  - { name: "Spring Boot Maven Plugin — Packaging executable archives", url: "https://docs.spring.io/spring-boot/maven-plugin/packaging.html" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
prereqs: ["01"]
figures: 7
deferred:
  - { what: "the `<parent>` block, `<relativePath>`, and why the server has two POM files", where: "lesson 49" }
  - { what: "the standard opening lines of every POM (`<project xmlns=…>`, `<modelVersion>`)", where: "lesson 49" }
  - { what: "what `SNAPSHOT` in a version promises", where: "lesson 49" }
  - { what: "plugins: the tool named on each `--- name:version:goal ---` log line, and how a step is bound to a stage", where: "lesson 49" }
  - { what: "the lifecycle's other stages (`validate`, `verify`, `install`, …)", where: "lesson 49" }
  - { what: "`./mvnw` and the Maven version it pins", where: "lesson 49" }
  - { what: "the `Reactor Summary` and `Reactor Build Order` lines", where: "lesson 07" }
  - { what: "`<scope>test</scope>`: libraries for tests only", where: "lesson 08" }
  - { what: "reading the whole dependency tree: transitive dependencies, conflicts, and the list of versions behind the parent (a BOM)", where: "lesson 08" }
  - { what: "the inside of the runnable jar (`BOOT-INF`, the launcher)", where: "lesson 08" }
  - { what: "`@SpringBootTest` and what the given test checks", where: "lesson 03" }
  - { what: "`application.yaml` and the settings in it (`spring.application.name`, `server.port`)", where: "lesson 05" }
  - { what: "where else jars can come from: other repositories and `settings.xml`", where: "lesson 42" }
---

After lesson 01, Ledger's server runs, but only when Maven starts it, and Maven was a black box: you typed one line, and a few seconds later a web server was listening. This lesson opens the box. It explains what a build tool is, what Maven read, where the 34 libraries came from and where they are now, and what the steps scrolling past in Maven's half of the log were. By the end you will use Maven on purpose: to run the test the course gives you, and to produce one file, a jar, that starts Ledger's server with plain Java and no Maven at all.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "maven",
  "builtThrough": "02",
  "figure": "2.1",
  "caption": "This lesson is about Maven, the box beside the stack: it fetched the libraries, compiled your class and started the result.",
  "look": "Look at Maven's two arrows. One reaches into your code (compile, test), the other into the libraries (download). Nothing in the stack points back, which is why the jar at the end of this lesson runs without Maven."
}
```

Figure 2.1 is the same stack as in lessons 00 and 01. Every layer in it is real now. This lesson is about the crimson box beside it, which is not part of the running program at all.

## What a build tool is

Start with what Maven saved you from in lesson 01. Suppose you had to build Ledger's server by hand. You would need, in order:

1. The right version of `spring-boot-starter-webmvc`, then every library it names, then every library those name, until nothing new appears: 34 jars for today's server, each downloaded from the right place in the right version.
2. A run of `javac` on your class with all 34 jars listed for it, because the compiler must see Spring's classes to check that the ones your class mentions exist.
3. A run of the tests, with the same 34 jars plus the testing libraries.
4. Something that packs the result so another machine can start it.

That is an afternoon the first time and a source of mistakes every time after: a wrong version, a missing jar, a teammate who did step 2 differently. And it has to be redone whenever the list changes.

A **build tool** turns those chores into one command.

Think of a general contractor building a house. You hand over the plan, which says what you want: three bedrooms, a kitchen, this kind of window. The contractor knows how: which materials to order from which supplier, in which order the trades come in, and that the plumbing is tested before the walls close. You never tell the contractor to pour the foundation before the roof; that order is the contractor's job. Maven is the contractor, and the plan is a file called the **POM** (`pom.xml`, for Project Object Model). The POM says what; Maven knows how.

```diagram
{
  "figure": "2.2",
  "type": "boxes",
  "width": 510,
  "caption": "Maven reads the POM, which says what the project is and needs, and carries out the how: fetch, compile, test, pack.",
  "look": "Look at what the POM does not contain: there is no arrow from it to the four steps. The POM never lists the steps; Maven brings them, in a fixed order, to every project.",
  "legend": [
    { "role": "build", "label": "Maven and its plan" },
    { "role": "backend", "label": "your code" },
    { "role": "infra", "label": "what comes out" }
  ],
  "nodes": [
    { "id": "pom", "label": "pom.xml", "sub": "what: name, needs", "role": "build", "mono": true, "x": 0, "y": 60, "w": 120, "h": 44 },
    { "id": "src", "label": "src/main/java", "sub": "your classes", "role": "backend", "mono": true, "x": 0, "y": 140, "w": 120, "h": 44 },
    { "id": "mvn", "label": "Maven", "sub": "the how", "role": "build", "x": 180, "y": 90, "w": 100, "h": 64, "accent": true },
    { "id": "s1", "label": "1 fetch", "role": "build", "x": 340, "y": 0, "w": 80, "h": 32 },
    { "id": "s2", "label": "2 compile", "role": "build", "x": 340, "y": 50, "w": 80, "h": 32 },
    { "id": "s3", "label": "3 test", "role": "build", "x": 340, "y": 100, "w": 80, "h": 32 },
    { "id": "s4", "label": "4 pack", "role": "build", "x": 340, "y": 150, "w": 80, "h": 32 },
    { "id": "jar", "label": "a jar", "role": "infra", "x": 450, "y": 150, "w": 60, "h": 32 }
  ],
  "edges": [
    { "from": "pom", "to": "mvn", "label": "reads" },
    { "from": "src", "to": "mvn", "label": "reads" },
    { "from": "mvn", "to": "s1", "style": "muted" },
    { "from": "mvn", "to": "s2", "style": "muted" },
    { "from": "mvn", "to": "s3", "style": "muted" },
    { "from": "mvn", "to": "s4", "style": "muted" },
    { "from": "s4", "to": "jar" }
  ]
}
```

In Python terms, Maven is pip, the pyproject.toml that pip reads, a test runner and the packaging step, in one tool, with one difference that matters: Maven insists on a fixed project layout, the same in every Maven project.

- Your Java code goes in `src/main/java`.
- Test code goes in `src/test/java`.
- Settings files go in `src/main/resources`.
- Everything Maven produces goes in a folder called `target`.

That is why lesson 01's class had to live under `src/main/java`: Maven looks there and nowhere else, so no POM ever has to say where the code is. The layout is the first half of "Maven knows how".

:::keyidea The POM says what; Maven knows how
A build tool turns "fetch the libraries, compile, test, pack" into one command. The POM describes the project and what it needs; the steps, their order and the folder layout are Maven's, the same for every project. When you read a POM, look for what the project is and what it needs, never for instructions.
:::

## What the POM says

Here is the POM of `ledger-app` as lesson 01 left it. You added the last block; the rest came with the project.

```xml apps/ledger-api/ledger-app/pom.xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <!-- This module's parent is OUR parent POM, one directory up. -->
  <parent>
    <groupId>dev.ledger</groupId>
    <artifactId>ledger-api</artifactId>
    <version>0.1.0-SNAPSHOT</version>
    <relativePath>../pom.xml</relativePath>
  </parent>

  <!-- groupId and version are inherited; only the artifactId is ours. -->
  <artifactId>ledger-app</artifactId>
  <name>Ledger App</name>
  <description>The runnable Spring Boot application.</description>

  <dependencies>
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
  </dependencies>
</project>
```

Do not read it line by line. Read it in three bands, top to bottom.

The first five lines are the standard opening of every POM: they say "this is a Maven project file, in format 4.0.0". Treat them as you treated `public static void main` on your first day of Java. You will copy them, never write them, and lesson 49 says what they are for.

The middle band says **who this project is**. Its name is `ledger-app`, and the `<parent>` block says it builds on another POM, the one one folder up that describes the whole server. A child POM takes everything its parent says and adds to it, the way a family recipe card is copied and adjusted; that is why this file is so short. Lesson 49 reads the parent chain properly.

The last band says **what this project needs**: one dependency, the web starter from lesson 01. That is the part of a POM you will change most often, and it is the part that sends Maven to fetch jars.

### Coordinates: every jar's three-part name

Each dependency, and each project, is named the same way, by three parts that together are called its **coordinates**:

- `groupId`, who publishes it: the Spring Boot project for the starter, us for Ledger;
- `artifactId`, what it is called: `spring-boot-starter-webmvc`, or `ledger-app`;
- `version`, which edition: `4.1.2`, or `0.1.0-SNAPSHOT` for Ledger (SNAPSHOT means "a version still being worked on"; lesson 49 says what that promises).

Written in one line with colons, `org.springframework.boot:spring-boot-starter-webmvc:4.1.2` names exactly one jar in the world, the way a publisher, a title and an edition name exactly one book. You will see coordinates written like that in logs and error messages.

You may notice that the dependency in your POM has no version. That is the parent's work: somewhere up the parent chain sits a list of versions for hundreds of libraries that Spring Boot has tested together, and any dependency without a version gets its version from that list. It is why the whole of Ledger moves to a new Spring Boot release by changing one number in one file. Lesson 08 opens that list, and lesson 49 shows the chain it comes through.

:::trap A version you add is not a version you control
Ask an assistant to add a library and it often writes a `<version>` line, out of habit. For Spring Boot's own libraries in this project that is the wrong move: it overrides the tested list the parent provides, and the next Spring Boot upgrade leaves that one library behind. When you review such an answer, check that any `org.springframework.boot` dependency has no version line. (Libraries that are not on Spring Boot's list do need one; lesson 08 shows how to tell.)
:::

## Where jars come from, and where they live

A dependency in the POM is only a name. Something has to turn the name into a file on your disk.

Picture a central warehouse and your kitchen shelf. The warehouse stocks every edition of every jar anyone has published, each in a bin labelled with its coordinates. The first time a recipe needs flour, someone drives to the warehouse and puts a bag on your shelf. Every later recipe takes flour from the shelf. The shelf is shared by everything you cook.

For Maven, the warehouse is **Maven Central**, the public repository that almost every Java library is published to. The shelf is the **local repository**.

The local repository is a folder in your home directory, `~/.m2/repository`. When a build needs a jar, Maven looks on the shelf first and goes to the warehouse only if the jar is not there. So the first build on a new machine downloads every jar once, which is why lesson 01's first run was slower, and every later build, of any project on that machine, reads the shelf.

```diagram
{
  "figure": "2.3",
  "type": "boxes",
  "width": 520,
  "caption": "Maven downloads each jar once from Maven Central into your local repository, and every later build on the machine reads it from there.",
  "look": "Look at the second build: its arrow stops at the shelf. Only a jar that is not on the shelf yet ever makes Maven go to the network.",
  "legend": [
    { "role": "infra", "label": "where jars are kept" },
    { "role": "build", "label": "a build" },
    { "line": "dashed", "label": "only when missing" }
  ],
  "nodes": [
    { "id": "central", "label": "Maven Central", "sub": "the warehouse", "role": "infra", "x": 0, "y": 70, "w": 120, "h": 48 },
    { "id": "m2", "label": "~/.m2/repository", "sub": "your shelf", "role": "infra", "mono": true, "x": 245, "y": 70, "w": 140, "h": 48, "accent": true },
    { "id": "b1", "label": "this build", "role": "build", "x": 430, "y": 10, "w": 90, "h": 40 },
    { "id": "b2", "label": "later builds", "role": "build", "x": 430, "y": 140, "w": 90, "h": 40 }
  ],
  "edges": [
    { "from": "central", "to": "m2", "label": "download once", "style": "dashed" },
    { "from": "m2", "to": "b1", "label": "read" },
    { "from": "m2", "to": "b2", "label": "read" }
  ]
}
```

The shelf is ordinary folders, and their path is the coordinates: the `groupId` with its dots turned into folders, then the `artifactId`, then the version. Here is the shelf's copy of the starter you added in lesson 01:

```terminal
$ ls ~/.m2/repository/org/springframework/boot/spring-boot-starter-webmvc/4.1.2/
_remote.repositories                       spring-boot-starter-webmvc-4.1.2.jar.sha1
spring-boot-starter-webmvc-4.1.2.jar       spring-boot-starter-webmvc-4.1.2.pom
spring-boot-starter-webmvc-4.1.2.jar.sha1  spring-boot-starter-webmvc-4.1.2.pom.sha1
```

Two files matter: the jar, and next to it a `.pom`, because every published jar comes with its own POM saying what it needs in turn. (The `.sha1` files are checksums Maven uses to detect a damaged download.)

Lesson 01 promised a look inside the starter. Its jar is 4,749 bytes, and it holds no code at all: only a manifest, a licence and a notice. The starter is purely its `.pom`, and that POM lists five dependencies, among them a starter for Jackson and a starter for Tomcat. Those have POMs of their own, which list more. Maven follows the lists until nothing new appears, and that is how one line in your POM became 34 jars. The libraries you get because a library you named needs them are called **transitive dependencies**.

```diagram
{
  "figure": "2.4",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "The one dependency you wrote, followed through the POMs on the shelf: each starter names more libraries, and Maven fetches the whole tree.",
  "look": "Look at Tomcat at the far right, two levels from anything you wrote. Nothing in Ledger names it; it is on the shelf only because the tree leads to it.",
  "legend": [
    { "role": "build", "label": "what you wrote" },
    { "role": "backend", "label": "Spring" },
    { "role": "infra", "label": "other libraries" }
  ],
  "root": { "label": "starter-webmvc", "role": "build", "mono": true, "children": [
    { "label": "starter", "role": "backend", "mono": true, "children": [
      { "label": "logging, yaml", "role": "infra" } ] },
    { "label": "starter-jackson", "role": "backend", "mono": true, "children": [
      { "label": "jackson-databind", "role": "infra", "mono": true } ] },
    { "label": "starter-tomcat", "role": "backend", "mono": true, "children": [
      { "label": "tomcat-embed-core", "role": "infra", "mono": true, "accent": true } ] },
    { "label": "boot-webmvc", "role": "backend", "mono": true, "children": [
      { "label": "spring-webmvc", "role": "backend", "mono": true } ] }
  ] }
}
```

:::tryit Print the tree yourself
**Predict first.** In the server folder, run `./mvnw -pl ledger-app dependency:tree` (the same part-selection as in lesson 01). Before it prints, guess: which line will be the first one indented under your project, and on what line will Tomcat appear (under which starter)?

**Where to look.** The lines after the first one, which names your own project. The first indented line is the one dependency you wrote, `org.springframework.boot:spring-boot-starter-webmvc:jar:4.1.2:compile`; Tomcat appears two levels further in, under `spring-boot-starter-tomcat`. Each line is a set of coordinates. Reading the whole tree, including the last word on each line, is lesson 08's subject.
:::

:::yourturn Where does it live?
(a) Without running anything, write the folder in which the shelf keeps `tomcat-embed-core` version 11.0.27, published under the `groupId` `org.apache.tomcat.embed`. (b) You delete the project folder and clone it again. Does the next build download Tomcat again? (c) A second Spring Boot project on the same laptop needs Tomcat 11.0.27 too. Where does its build get it?
---
(a) `~/.m2/repository/org/apache/tomcat/embed/tomcat-embed-core/11.0.27/`: the `groupId` with dots as folders, then the `artifactId`, then the version. On our machine that folder holds `tomcat-embed-core-11.0.27.jar`, 3,656,521 bytes. (b) No. The shelf lives in your home directory, not in the project, so deleting the project leaves it alone. (c) From the same shelf. The local repository is shared by every Maven build on the machine; that is the "once per machine" of Figure 2.3.
:::

## The lifecycle: a fixed sequence of stages

The POM never lists the steps, so Maven must bring its own. It does, as an ordered list of stages called the **lifecycle**. The ones you need now come in this order: compile the code, test it, package it. Each stage assumes the ones before it have happened: there is no sense in testing code that was not compiled, or packing code whose tests were not run.

So you never ask Maven for "a step". You ask it how far to go, and it runs every stage up to and including that one. Think of a set menu: if you order the dessert, the kitchen serves the starter and the main course first, in that order, because the dessert is course three. Each command is a later stop on the same line:

- `./mvnw compile` stops after compiling.
- `./mvnw test` compiles, then tests.
- `./mvnw package` compiles, tests, then packs.

```diagram
{
  "figure": "2.5",
  "type": "panels",
  "width": 500,
  "caption": "Asking for a stage runs every stage before it: three commands are three stopping points on the same line.",
  "look": "Look at panel (c): you asked only for `package`, yet compile and test ran too, in that order. No command runs a later stage without the earlier ones.",
  "legend": [
    { "role": "build", "label": "a stage that runs" },
    { "box": "accent", "label": "the stage you asked for" },
    { "box": "dashed", "label": "not reached" }
  ],
  "panels": [
    { "title": "(a) ./mvnw compile", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "compile", "role": "build", "x": 0, "y": 0, "w": 120, "h": 34, "accent": true },
      { "id": "t", "label": "test", "role": "neutral", "x": 0, "y": 70, "w": 120, "h": 34, "dashed": true },
      { "id": "p", "label": "package", "role": "neutral", "x": 0, "y": 140, "w": 120, "h": 34, "dashed": true } ],
      "edges": [ { "from": "c", "to": "t", "style": "dashed" }, { "from": "t", "to": "p", "style": "dashed" } ] } },
    { "title": "(b) ./mvnw test", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "compile", "role": "build", "x": 0, "y": 0, "w": 120, "h": 34 },
      { "id": "t", "label": "test", "role": "build", "x": 0, "y": 70, "w": 120, "h": 34, "accent": true },
      { "id": "p", "label": "package", "role": "neutral", "x": 0, "y": 140, "w": 120, "h": 34, "dashed": true } ],
      "edges": [ { "from": "c", "to": "t" }, { "from": "t", "to": "p", "style": "dashed" } ] } },
    { "title": "(c) ./mvnw package", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "compile", "role": "build", "x": 0, "y": 0, "w": 120, "h": 34 },
      { "id": "t", "label": "test", "role": "build", "x": 0, "y": 70, "w": 120, "h": 34 },
      { "id": "p", "label": "package", "role": "build", "x": 0, "y": 140, "w": 120, "h": 34, "accent": true } ],
      "edges": [ { "from": "c", "to": "t" }, { "from": "t", "to": "p" } ] } }
  ]
}
```

The full lifecycle has more stages than these three, before compile and after package, and lesson 49 reads the list. Compile, test and package are the ones you will ask for nearly every day.

Every stage leaves its output in `target`: compiled classes in `target/classes`, test reports, and at the end the packed jar. Nothing in `target` is precious. It is rebuilt from your sources on every run, `./mvnw clean` deletes it, and git ignores it. If a build ever behaves strangely, deleting `target` is always safe.

### Reading Maven's half of the log

The stages are what scroll past in Maven's half of the log, the half lesson 01 told you to skip. Here is `./mvnw test` once this lesson's task is done, cut to the lines that matter:

```terminal
$ ./mvnw test
[INFO] --- resources:3.5.0:resources (default-resources) @ ledger-app ---
[INFO] --- compiler:3.15.0:compile (default-compile) @ ledger-app ---
[INFO] --- resources:3.5.0:testResources (default-testResources) @ ledger-app ---
[INFO] --- compiler:3.15.0:testCompile (default-testCompile) @ ledger-app ---
[INFO] --- surefire:3.5.6:test (default-test) @ ledger-app ---
[INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.861 s -- in dev.ledger.LedgerApplicationTests
[INFO] BUILD SUCCESS
```

Each `---` line is one step starting, and it reads as "tool : version : job @ which project". `compiler:3.15.0:compile` is the compiler tool doing the compile job for `ledger-app`; `surefire:3.5.6:test` is Maven's test runner, called Surefire, running the tests.

The other three lines are preparation: two copy settings files into `target` next to the classes, and one compiles the tests. So the line is compile, then test, each with its small preparation step before it.

Each of those tools is a **plugin**, a small add-on that does one kind of job; which plugin does which stage is lesson 49's subject.

This also explains lesson 01's command. Its last word, `spring-boot:run`, is not a stage. It names one job of Spring Boot's plugin directly: start the application. That job needs compiled classes, so Maven first runs the stages up to compiling (lesson 01's log said so in a line ending `> test-compile`), and then the plugin starts your program. It is why the server could start before any jar existed. What you own now is the order, and how to read the end of the log:

- `BUILD SUCCESS` means every stage you asked for ran and passed.
- `BUILD FAILURE` means one stage failed; the last `---` line above the first `[ERROR]` tells you which stage, and therefore what kind of problem it is: a compile error is your code or a missing dependency, a test failure is behaviour.

The rest of the lines, which name the two parts of the server project in a `Reactor Summary`, belong to lesson 07.

:::worked One error, located by its stage
At the start of this lesson the course adds one file to your copy of Ledger: a test, `ledger-app/src/test/java/dev/ledger/LedgerApplicationTests.java`, which you read but never edit. Running `./mvnw test` on that state printed, in part:

```terminal
[INFO] --- compiler:3.15.0:testCompile (default-testCompile) @ ledger-app ---
[ERROR] COMPILATION ERROR :
[ERROR] …/LedgerApplicationTests.java:[3,35] package org.assertj.core.api does not exist
[ERROR] …/LedgerApplicationTests.java:[5,29] package org.junit.jupiter.api does not exist
[ERROR] …/LedgerApplicationTests.java:[8,45] package org.springframework.boot.test.context does not exist
[INFO] BUILD FAILURE
```

Which stage failed, what does that say about the kind of problem, and what is the fix?

**Solution.** Read up from the first `[ERROR]` to the last `---` line.

| Question | Answer from the log |
|---|---|
| Which stage? | `testCompile`: compiling the tests. `compile` above it passed, so your own class is fine. |
| What kind of problem? | A compile error, "package … does not exist": the test mentions libraries the compiler cannot see. |
| Which libraries? | JUnit (`org.junit.jupiter`), AssertJ (`org.assertj`) and Spring's test support: the tools the test is written with. |
| Fix | Name them in the POM. Spring Boot has one starter for all of them, `spring-boot-starter-test`. |

It is the same shape as lesson 01's "Which half is missing?": code mentions a library, and no dependency names it. Only the stage differs, so only the code that mentions the library differs. Your task adds the test starter, marked as needed for tests only; what that marking does is lesson 08's subject.
:::

The test itself starts the whole application the way `main` would, except that it opens no port, and then checks two things: that Spring started, and that the application is named ledger. Lesson 03 reads how.

The name comes from a settings file Spring Boot reads at start-up, `src/main/resources/application.yaml`, which does not exist yet. With the test starter added but no settings file, the second check fails with `expected: "ledger" but was: null`. Creating that file is the second step of your task, and lesson 05 is about the settings that go in it.

## The jar: the packed result

The last stage, package, packs the program into a **jar**: one file holding the compiled classes and settings, which you can copy to another machine and start with Java alone, no Maven and no source code needed.

Run `./mvnw package` after the tests pass, then check the jar's size (`wc -c` prints a file's size in bytes) and try to start it:

```terminal
$ wc -c ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
    2650 ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
$ java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
no main manifest attribute, in ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar
```

A jar of 2,650 bytes, and it will not start. (Your byte counts will differ by a few dozen, here and below, because every jar also carries a copy of your POM, and no two POMs are typed identically.) Both facts have the same cause. The package stage packed exactly what is in `target/classes`: your one class (727 bytes) and `application.yaml`. It did not pack Spring, Tomcat or any of the other 34 jars, because they are on the shelf, not in your project. And it did not write down which class to start from.

That second part is what the error is about. Every jar carries a small text file, its **manifest**, like the label on a box. When asked to run a jar, Java reads one line of that label, `Main-Class`, to know which class to start. This jar's label has no such line, so Java refuses: "no main manifest attribute". Even if it had the line, the start would fail a moment later, because the Spring classes that your class imports are not in the file.

The plain jar is not a mistake. It is the right shape for a library, which other projects put on their own list and run on their own JVM. A server you want to start on its own needs a different shape: your classes, every jar they need, and a label that says where to start. Spring Boot supplies one more step for the package stage that produces exactly that, and you switch it on by naming Spring Boot's Maven plugin in the POM. With it, `./mvnw package` prints one more step at the end:

```terminal
[INFO] --- jar:3.5.1:jar (default-jar) @ ledger-app ---
[INFO] --- spring-boot:4.1.2:repackage (repackage) @ ledger-app ---
[INFO] Replacing main artifact …/ledger-app-0.1.0-SNAPSHOT.jar with repackaged archive, adding nested dependencies in BOOT-INF/.
[INFO] BUILD SUCCESS
```

`repackage` takes the plain jar and builds a new one around it: your classes, all 34 library jars inside it, and a small starter program from Spring Boot that knows how to load jars nested in a jar. The manifest of the new jar says:

```terminal
Main-Class: org.springframework.boot.loader.launch.JarLauncher
Start-Class: dev.ledger.LedgerApplication
```

So `java -jar` starts Spring Boot's launcher, the launcher makes the 34 inner jars available, and then calls the `main` of the class named in `Start-Class`, which is yours. From there it is lesson 01's start-up, line for line.

```diagram
{
  "figure": "2.6",
  "type": "compare",
  "width": 510,
  "caption": "The plain jar holds only your class and has no label saying where to start; the repackaged jar holds everything and starts on its own.",
  "look": "Look at the line missing on the left: no `Main-Class`. That one absent line is the whole of the error `no main manifest attribute`.",
  "legend": [
    { "role": "backend", "label": "your code" },
    { "role": "infra", "label": "libraries and launcher" },
    { "role": "failure", "label": "missing" }
  ],
  "left": { "title": "plain jar · 2,650 bytes", "spec": { "type": "boxes", "nodes": [
    { "id": "m", "label": "manifest", "sub": "no Main-Class", "role": "failure", "x": 0, "y": 0, "w": 200, "h": 44, "accent": true },
    { "id": "c", "label": "LedgerApplication.class", "role": "backend", "mono": true, "x": 0, "y": 64, "w": 200, "h": 34 },
    { "id": "y", "label": "application.yaml", "role": "backend", "mono": true, "x": 0, "y": 112, "w": 200, "h": 34 } ] } },
  "right": { "title": "executable jar · 19,963,355 bytes", "spec": { "type": "boxes", "nodes": [
    { "id": "m", "label": "manifest", "sub": "Main-Class · Start-Class", "role": "infra", "x": 0, "y": 0, "w": 210, "h": 44 },
    { "id": "l", "label": "Spring Boot launcher", "role": "infra", "x": 0, "y": 64, "w": 210, "h": 34 },
    { "id": "c", "label": "your class + yaml", "role": "backend", "x": 0, "y": 112, "w": 210, "h": 34 },
    { "id": "j", "label": "34 library jars", "role": "infra", "x": 0, "y": 160, "w": 210, "h": 34, "accent": true } ] } },
  "verdict": "Same classes of yours; the difference is everything around them."
}
```

After the repackage, the target folder holds two jars: the runnable one, 19,963,355 bytes, and the plain one, 2,750 bytes, kept under the same name with `.original` added. Your one class is 727 bytes of the runnable jar's 19,963,355, about 0.004%. That ratio is lesson 00's stack measured in bytes: a thin layer of yours on a thick layer of other people's work.

```diagram
{
  "figure": "2.7",
  "type": "compare",
  "width": 500,
  "caption": "Lesson 01 needed Maven and the source folder to start the server; the executable jar needs only Java.",
  "look": "Look at what disappears on the right: Maven and the source files. The jar is the thing you would copy to a server, and the server needs nothing but a JVM.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "backend", "label": "Ledger" },
    { "role": "infra", "label": "the JVM" }
  ],
  "left": { "title": "./mvnw … spring-boot:run", "spec": { "type": "boxes", "nodes": [
    { "id": "m", "label": "Maven + sources", "role": "build", "x": 0, "y": 0, "w": 180, "h": 36 },
    { "id": "j", "label": "JVM", "role": "infra", "x": 0, "y": 90, "w": 180, "h": 36 },
    { "id": "a", "label": "Ledger's server", "role": "backend", "x": 0, "y": 180, "w": 180, "h": 36 } ],
    "edges": [ { "from": "m", "to": "j", "label": "compiles, starts" }, { "from": "j", "to": "a", "label": "runs" } ] } },
  "right": { "title": "java -jar ledger-app-….jar", "spec": { "type": "boxes", "nodes": [
    { "id": "f", "label": "one jar file", "role": "infra", "x": 0, "y": 0, "w": 180, "h": 36, "accent": true },
    { "id": "j", "label": "JVM", "role": "infra", "x": 0, "y": 90, "w": 180, "h": 36 },
    { "id": "a", "label": "Ledger's server", "role": "backend", "x": 0, "y": 180, "w": 180, "h": 36 } ],
    "edges": [ { "from": "f", "to": "j", "label": "java -jar" }, { "from": "j", "to": "a", "label": "runs" } ] } },
  "verdict": "Maven builds the jar; Java runs it."
}
```

If you know Python packaging, the difference is the one between a wheel and a bundled application. A wheel holds your code and a list of what it needs, and pip must install those first; the plain jar is like that. A tool such as PyInstaller produces one file with everything inside that starts on its own; the repackaged jar is that.

:::yourturn Predict the package
For each change, predict what `./mvnw package` produces and what `java -jar` on the result prints. (a) You remove the Spring Boot plugin block from the POM again. (b) You keep the plugin but delete `application.yaml`. (c) You run `./mvnw compile` instead of `package`.
---
(a) A plain jar again, about 2.7 kB, and `no main manifest attribute`: without the plugin the package stage has no repackage step, so nothing adds the libraries or the label. (b) Nothing gets packed: `package` runs the tests first, and the test that checks the application's name fails (`expected: "ledger" but was: null`), so the build stops with `BUILD FAILURE` before the package stage. Any jar in `target` is a leftover from an earlier run. (c) No new jar: `compile` is the first stage and stops there. `target/classes` gets your compiled class; `java -jar` on an old jar, if one is there, runs whatever that old jar contains.
:::

:::trap A green build is not a runnable program
`BUILD SUCCESS` after `./mvnw package` says every stage ran and passed. It says nothing about whether the jar can be started on its own: the plain jar of this lesson built successfully and still could not run. When the goal is "a jar I can start", the proof is `java -jar` starting the server, which is exactly what this lesson's last check does.
:::

:::tryit With your assistant: the manifest error
**Predict first.** Before adding the plugin, paste the line `no main manifest attribute, in ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar` to your assistant and ask why it happens and how to fix it in this project. Write down what a good answer must mention.

**Where to look.** A good answer names the Spring Boot Maven plugin and its repackage step, and says that no version is needed because the parent manages it. Two plausible answers are wrong for this project: hand-writing the manifest file, `MANIFEST.MF`, with a `Main-Class` line (Java would then start your class and fail on the missing Spring classes), and adding a different packaging plugin such as the "shade" plugin (it builds a different kind of all-in-one jar that Spring Boot does not expect).
:::

## Your task

:::recipe Run the tests, then build a jar that starts on its own
All commands run in `apps/ledger-api` of your copy of Ledger. The course has already added the test file `ledger-app/src/test/java/dev/ledger/LedgerApplicationTests.java`; do not edit it.

1. Run `./mvnw test`. It compiles and tests; expect `BUILD FAILURE` with "package org.junit.jupiter.api does not exist" during `testCompile`, as in the Worked example.

2. Add the test starter. In `ledger-app/pom.xml`, inside the dependencies block, after the web starter's closing tag, add:

   ```xml apps/ledger-api/ledger-app/pom.xml (inside <dependencies>)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-test</artifactId>
         <scope>test</scope>
       </dependency>
   ```

   This names JUnit, AssertJ and Spring's test support, for the tests only.

3. Run `./mvnw test` again. Expect `Tests run: 2, Failures: 1`: the application is not named yet (`expected: "ledger" but was: null`).

4. Create the settings file `ledger-app/src/main/resources/application.yaml` (create the `resources` folder too) with exactly:

   ```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml
   spring:
     application:
       name: ledger

   server:
     port: 8080
   ```

   This names the application `ledger` and states the port the server uses.

5. Run `./mvnw test`. Expect `Tests run: 2, Failures: 0` and `BUILD SUCCESS`. Some warnings from the JDK about Mockito and agents appear in the middle; they are harmless.

6. Run `./mvnw package`, then `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`. This builds the plain jar and tries to start it; expect `no main manifest attribute`.

7. Add Spring Boot's Maven plugin. In `ledger-app/pom.xml`, after `</dependencies>` and before `</project>`, add:

   ```xml apps/ledger-api/ledger-app/pom.xml (after </dependencies>)
     <build>
       <plugins>
         <plugin>
           <groupId>org.springframework.boot</groupId>
           <artifactId>spring-boot-maven-plugin</artifactId>
         </plugin>
       </plugins>
     </build>
   ```

   This adds the repackage step to the package stage.

8. Run `./mvnw package` again and `ls -l ledger-app/target`. Expect a `repackage` line in the log, a jar of about 20 MB, and beside it the 2.7 kB plain jar, renamed with .original at the end.

9. Run `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`. This starts the server with no Maven involved; wait for the line saying Tomcat started on port 8080, then run `curl -i localhost:8080/` in a second terminal (expect lesson 01's 404), then stop it with Ctrl+C. If the port is taken, a server from lesson 01 is still running: stop it first.

10. Check your work with the **Check my work** button, or `npm run check -- 02` in the course folder. The checks run the lesson's test, inspect the jar's insides, and start the jar on a free port and stop it again.
:::

## Takeaways

1. A build tool turns "fetch the libraries, compile, test, pack" into one command: the POM says what the project is and what it needs, by coordinates, and Maven brings the how, the same steps and folder layout for every project.
2. Jars come from Maven Central once per machine and live on the local shelf, `~/.m2/repository`, in folders named after their coordinates; one dependency you write can bring dozens of transitive ones.
3. The lifecycle is a fixed order of stages, and asking for a later stage runs the earlier ones; its last stage packs a jar, and Spring Boot's plugin makes that jar executable by putting every library and a start label inside it, so `java -jar` runs the server with no Maven at all.

## Suggested reading

- [Maven — What is Maven?](https://maven.apache.org/what-is-maven.html): Maven's own two-page summary of what it is for; it will now read as a recap.
- [Maven — Introduction to the build lifecycle](https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html): the full list of stages (the docs call them phases) and the rule that a phase runs all phases before it; read the first section only.
- [Maven — Introduction to repositories](https://maven.apache.org/guides/introduction/introduction-to-repositories.html): the official word on Central and the local repository, short.
- [Spring Boot Maven Plugin — Packaging executable archives](https://docs.spring.io/spring-boot/maven-plugin/packaging.html): what `repackage` does and why the plain jar is kept with `.original`; skip the configuration options.
