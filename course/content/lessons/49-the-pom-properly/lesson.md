---
id: "01"
slug: "01-the-pom"
title: "The POM: your project's contract with Maven"
phase: 1
minutes: 60
concepts:
  - { name: "Maven — Introduction to the POM", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html" }
  - { name: "Maven — POM Reference", url: "https://maven.apache.org/pom.html" }
  - { name: "Maven — Getting Started Guide", url: "https://maven.apache.org/guides/getting-started/index.html" }
  - { name: "Maven Wrapper", url: "https://maven.apache.org/wrapper/" }
  - { name: "maven-wrapper-plugin — wrapper:wrapper", url: "https://maven.apache.org/wrapper/maven-wrapper-plugin/wrapper-mojo.html" }
  - { name: "maven-help-plugin — help:effective-pom", url: "https://maven.apache.org/plugins/maven-help-plugin/effective-pom-mojo.html" }
  - { name: "Spring Boot Maven Plugin — Inheriting the starter parent", url: "https://docs.spring.io/spring-boot/maven-plugin/using.html" }
  - { name: "Nx — How Nx works", url: "https://nx.dev/docs/getting-started/how-nx-works" }
files:
  - "apps/ledger-api/mvnw"
  - "apps/ledger-api/mvnw.cmd"
  - "apps/ledger-api/.mvn/wrapper/maven-wrapper.properties"
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-app/pom.xml"
prereqs: []
figures: 8
---

:::questions
1. **Thirty lines, ten thousand.** Ledger's parent POM is 30 lines. `./mvnw -N help:effective-pom` prints 10,410, and `maven.compiler.release` comes out as `21` although no line you wrote mentions it. Where did the rest come from?
2. **The Maven nobody installed.** A teammate has Maven 3.8.1. They clone Ledger, run `./mvnw -v`, and it prints `Apache Maven 3.9.15`. Where did 3.9.15 come from, and how much of it is in git?
3. **One character, two files.** Ledger's backend has two POMs, and `./mvnw validate` builds both. Change `0.1.0` to `0.2.0` in the child's `<parent>` block and the build fails with "points at wrong local POM". Which file points at which?

*Write a guess for each before you read on. The first answer is a family tree. The second is a script that fetches its own tool. The third is two arrows pointing in opposite directions.*
:::

You will build one application in this course: Ledger, a small bank where Alice and Bob open accounts, deposit, transfer money to each other and get notified. Today it is an empty Nx workspace, and `apps/ledger-api`, where the Java backend will live, holds a `project.json`, a `.mvn/maven.config` and nothing else. The backend is built by Maven, and before Maven can compile a single class it needs to know what the project is called, what it is made of and which settings it starts from. That is the job of `pom.xml`. By the end of this lesson `apps/ledger-api` has two of them, a pinned copy of Maven to read them, and `./mvnw validate` reports `BUILD SUCCESS` for a two-module backend that contains no code yet.

## Phase 1 builds the backend from the bottom up

If you have shipped a Python project you have met most of Maven already, spread across tools: `pyproject.toml` declares the project, `pip` fetches dependencies, `make` or `tox` runs the steps. Maven does all three from one file.

| Python | Maven | Lesson |
|---|---|---|
| `pyproject.toml` | `pom.xml` | 01 |
| `.python-version` + pyenv | the Maven Wrapper, `./mvnw` | 01 |
| `make build`, `tox` | lifecycle phases `compile`, `test`, `package` | 02 |
| `pip install` into a venv | jars resolved into `~/.m2/repository` | 08 |

Phase 1 (lessons 01 to 08, then the troubleshooting lab, lesson 43) builds the backend's skeleton: an API that keeps Alice's and Bob's accounts in memory, answers `GET /api/accounts`, validates input and is split into Maven modules. Figure 1.1 places it in the finished app.

```diagram
{
  "figure": "1.1",
  "caption": "Phase 1 builds only the Maven half of Ledger's backend, and today's lesson builds the piece the rest of that half stands on.",
  "look": "Look at the arrow from Nx to the crimson box, today's work: Nx never compiles Java. It runs `./mvnw`, and Maven does the work. Everything on the left is muted because none of it exists yet.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "build", "label": "build tooling" },
    { "line": "dashed", "label": "generates code" },
    { "state": "active", "label": "built in Phase 1" },
    { "state": "muted", "label": "later phases" }
  ],
  "groups": [ { "label": "apps/ledger-api · Maven", "nodes": ["app", "core", "db", "pom"], "role": "backend" } ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "apps/ledger-web", "role": "frontend", "state": "muted", "x": 0, "y": 40, "w": 140, "h": 44 },
    { "id": "notify", "label": "Notifications", "sub": "apps/notifications", "role": "backend", "state": "muted", "x": 165, "y": 40, "w": 140, "h": 44 },
    { "id": "spec", "label": "OpenAPI contract", "sub": "libs/api-contract", "role": "build", "state": "muted", "x": 165, "y": 190, "w": 140, "h": 44 },
    { "id": "client", "label": "API client", "sub": "libs/api-client", "role": "frontend", "state": "muted", "x": 0, "y": 270, "w": 140, "h": 44 },
    { "id": "nx", "label": "Nx workspace", "sub": "project.json targets", "role": "build", "state": "muted", "x": 0, "y": 350, "w": 140, "h": 44 },
    { "id": "app", "label": "ledger-app", "sub": "controllers · main", "role": "backend", "state": "active", "mono": true, "x": 352, "y": 40, "w": 150, "h": 44 },
    { "id": "core", "label": "ledger-core", "sub": "lesson 07", "role": "backend", "state": "active", "mono": true, "x": 352, "y": 150, "w": 150, "h": 44 },
    { "id": "db", "label": "H2 + Flyway", "sub": "phase 2", "role": "infra", "state": "muted", "x": 352, "y": 250, "w": 150, "h": 44 },
    { "id": "pom", "label": "parent POM + mvnw", "sub": "today", "role": "build", "accent": true, "x": 352, "y": 350, "w": 150, "h": 44 }
  ],
  "edges": [
    { "from": "web", "to": "app", "label": "HTTP /api", "style": "muted", "via": [ { "x": 70, "y": 120 }, { "x": 330, "y": 120 }, { "x": 330, "y": 62 } ], "labelPos": 0.3 },
    { "from": "spec", "to": "client", "style": "dashed" },
    { "from": "nx", "to": "pom", "label": "runs ./mvnw", "style": "muted", "mono": true }
  ]
}
```

## A POM declares; it does not instruct

A Makefile is a list of commands. A `pom.xml` is a **declaration** of what the project is, and Maven decides what to run from it. The smallest POM in Ledger, `ledger-app/pom.xml`, which you will write today, makes the point:

```xml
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
</project>
```

There is no command in it. `modelVersion` is the POM format's version (`4.0.0` is the only value Maven 3 accepts); the rest says who this is and who its parent is. Yet Maven knows more about the module than the file says:

```text
$ ./mvnw -q -pl ledger-app help:evaluate -Dexpression=project.groupId -DforceStdout
dev.ledger
$ ./mvnw -q -pl ledger-app help:evaluate -Dexpression=project.packaging -DforceStdout
jar
```

`help:evaluate` prints one value from Maven's model of a project: `-q` silences the log, `-pl ledger-app` selects the module, `-DforceStdout` prints the bare value, and `-D` in general sets a property for one run. The group came from the parent; the packaging `jar` is Maven's default when a POM says nothing.

:::jargon Coordinates, artifact, SNAPSHOT
An **artifact** is a file one build produces and others consume, usually a jar. Its **coordinates** are `groupId:artifactId:version`: organisation, name within it, and which build. A version ending in **`-SNAPSHOT`** is work in progress and may be rebuilt under the same number; a release never changes once published.
:::

Coordinates are an address. Maven turns them into a path, first in your local repository, `~/.m2/repository` (a cache shared by every project on the machine), then at the same path on Maven Central. Figure 1.2 follows the coordinates of Ledger's own parent to the file Maven downloaded.

```diagram
{
  "figure": "1.2",
  "caption": "Coordinates are an address: each part becomes a folder level, so Maven finds an artifact without searching.",
  "look": "Look at the groupId's dots: they become slashes, so one coordinate is three folders. Exactly one path fits three coordinates, which is why a mismatch in any one of them is fatal rather than fuzzy.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "coordinate in the POM" },
    { "role": "infra", "label": "folder or file on disk" }
  ],
  "nodes": [
    { "id": "g", "label": "groupId", "sub": "org.springframework.boot", "role": "build", "x": 0, "y": 56, "w": 165, "h": 42 },
    { "id": "a", "label": "artifactId", "sub": "spring-boot-starter-parent", "role": "build", "x": 0, "y": 112, "w": 165, "h": 42 },
    { "id": "v", "label": "version", "sub": "4.1.2", "role": "build", "x": 0, "y": 168, "w": 165, "h": 42 },
    { "id": "root", "label": "~/.m2/repository/", "role": "infra", "mono": true, "x": 240, "y": 0, "w": 270, "h": 34 },
    { "id": "gp", "label": "org/springframework/boot/", "role": "infra", "mono": true, "x": 240, "y": 60, "w": 270, "h": 34 },
    { "id": "ap", "label": "spring-boot-starter-parent/", "role": "infra", "mono": true, "x": 240, "y": 116, "w": 270, "h": 34 },
    { "id": "vp", "label": "4.1.2/", "role": "infra", "mono": true, "x": 240, "y": 172, "w": 270, "h": 34 },
    { "id": "file", "label": "spring-boot-starter-parent-4.1.2.pom", "role": "infra", "mono": true, "accent": true, "x": 240, "y": 236, "w": 270, "h": 34 }
  ],
  "edges": [
    { "from": "g", "to": "gp", "label": ". → /", "mono": true },
    { "from": "a", "to": "ap" },
    { "from": "v", "to": "vp" },
    { "from": "vp", "to": "file", "style": "muted" }
  ]
}
```

:::yourturn What the module inherits
`ledger-app/pom.xml` declares only an `artifactId`. (a) What does Maven report for its `project.version`? (b) Is its `jar` packaging inherited from the parent? (c) Which coordinate must every POM write itself?

---

(a) `0.1.0-SNAPSHOT`, inherited from `dev.ledger:ledger-api`; `./mvnw -q -pl ledger-app help:evaluate -Dexpression=project.version -DforceStdout` prints exactly that. (b) No. Packaging is not inherited; if it were, the module would be `pom` like its parent and build no jar. A POM that states no packaging gets the default, `jar`. (c) The `artifactId`. A child inherits `groupId` and `version`, but its name within the group is what makes it a different artifact from its parent.
:::

## Your file is the bottom of a five-level chain

Now the parent, the 30 lines you will write at `apps/ledger-api/pom.xml`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <!-- Inherit Spring Boot's curated dependency versions and plugin defaults. -->
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.1.2</version>
    <relativePath/> <!-- look the parent up in the repository, not on disk -->
  </parent>

  <!-- Our own coordinates: every module inherits groupId and version from here. -->
  <groupId>dev.ledger</groupId>
  <artifactId>ledger-api</artifactId>
  <version>0.1.0-SNAPSHOT</version>
  <packaging>pom</packaging>
  <name>Ledger API (parent)</name>
  <description>Parent POM for the Ledger bank backend: shared versions, plugins and the module list.</description>

  <properties>
    <java.version>21</java.version>
  </properties>

  <modules>
    <module>ledger-app</module>
  </modules>
</project>
```

`<packaging>pom</packaging>` means this project produces no jar; it holds settings and a module list. `<properties>` declares named values that anything in the model can read as `${name}`. And the `<parent>` block makes this file a child too. Its parent is Spring Boot's **starter parent**, published by the Spring team with defaults for Boot applications. That POM's parent, `spring-boot-dependencies`, pins the versions of about 1,900 libraries known to work with Boot 4.1.2. Above it sits the **Super POM**, built into Maven and inherited by every POM whether it says so or not; the default source folder `src/main/java` and the address of Maven Central come from there.

Maven walks this chain to the top, then merges downward into one in-memory model, the **effective POM**. Where two levels set the same value, the lower one wins, as a bank branch's rulebook says "same as head office, except we open at 8" and the local rule applies.

```diagram
{
  "figure": "1.3",
  "caption": "ledger-app sits at the bottom of a five-level inheritance chain, and almost everything it knows is written in POMs you never edit.",
  "look": "Look at the crimson box, `ledger-api`: of the five levels it is the only level that overrides something set above it (`java.version`). The Java release, UTF-8 and every managed library version arrive from above.",
  "type": "tree",
  "width": 520,
  "legend": [
    { "role": "build", "label": "POM you inherit (downloaded)" },
    { "role": "backend", "label": "POM you write" },
    { "box": "dashed", "label": "implicit, never named" }
  ],
  "root": { "label": "Super POM", "sub": "built into Maven", "role": "build", "dashed": true, "children": [
    { "label": "spring-boot-dependencies", "sub": "~1,900 managed versions", "role": "build", "mono": true, "edge": "parent of", "children": [
      { "label": "spring-boot-starter-parent", "sub": "java.version 17 · UTF-8 · plugins", "role": "build", "mono": true, "edge": "parent of", "children": [
        { "label": "ledger-api", "sub": "packaging pom · java.version 21", "role": "backend", "mono": true, "accent": true, "edge": "parent of", "children": [
          { "label": "ledger-app", "sub": "artifactId only", "role": "backend", "mono": true, "edge": "parent of" }
        ] }
      ] }
    ] }
  ] }
}
```

:::keyidea Maven builds the effective POM, not your file
Maven never runs the POM you wrote. It runs the effective POM: your file merged with every parent above it, the most local value winning. When the build does something no line of yours asked for, read the effective POM before you read your file.
:::

:::worked Where 21 comes from
`maven.compiler.release` tells the Java compiler which Java version to target. No Ledger POM mentions it, yet the effective POM says `21`. Where was it written, and where did the number come from?

**Solution.** Write the effective POM with a comment on each line naming its origin (`-N` = this POM only, not its modules; `-Dverbose` = origin comments; `-Doutput` = to a file):

```bash
./mvnw -N help:effective-pom -Dverbose -Doutput=target/effective-pom.xml
grep -E '<java.version>|<maven.compiler.release>' target/effective-pom.xml
```

```text
<java.version>21</java.version>  <!-- dev.ledger:ledger-api:0.1.0-SNAPSHOT, line 24 -->
<maven.compiler.release>21</maven.compiler.release>  <!-- org.springframework.boot:spring-boot-starter-parent:4.1.2, line 16 -->
```

| Step | POM | Sets | State after the step |
|---|---|---|---|
| 1 | starter parent, line 14 | `java.version` = `17` | `java.version` 17 |
| 2 | starter parent, line 16 | `maven.compiler.release` = `${java.version}` | a reference, not a number |
| 3 | `ledger-api`, line 24 | `java.version` = `21` | 21: the lower level wins |
| 4 | interpolation | `${java.version}` filled in | `maven.compiler.release` 21 |

The property lives in a file you never opened and uses the number you wrote, because `${…}` references are filled in after the merge. The file we generated had 10,410 lines; yours has 30.
:::

```diagram
{
  "figure": "1.4",
  "caption": "A child overrides a property, and a reference written in the parent picks up the child's value, because references are resolved after the merge.",
  "look": "Look at `maven.compiler.release` across the three panels: Ledger never edits it, yet it reads 21 in (c). The only box that changes between (a) and (b) is `java.version`.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "set by spring-boot-starter-parent" },
    { "role": "backend", "label": "set by ledger-api" }
  ],
  "panels": [
    { "title": "(a) after reading spring-boot-starter-parent", "spec": { "type": "boxes",
      "nodes": [
        { "id": "jv", "label": "java.version = 17", "role": "build", "mono": true, "x": 0, "y": 0, "w": 190, "h": 40 },
        { "id": "rel", "label": "maven.compiler.release", "sub": "= ${java.version}", "role": "build", "mono": true, "x": 290, "y": 0, "w": 230, "h": 40 }
      ],
      "edges": [ { "from": "rel", "to": "jv", "label": "refers to", "style": "muted" } ]
    } },
    { "title": "(b) after merging ledger-api: the child wins", "spec": { "type": "boxes",
      "nodes": [
        { "id": "jv", "label": "java.version = 21", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 0, "w": 190, "h": 40 },
        { "id": "rel", "label": "maven.compiler.release", "sub": "= ${java.version}", "role": "build", "mono": true, "x": 290, "y": 0, "w": 230, "h": 40 }
      ],
      "edges": [ { "from": "rel", "to": "jv", "label": "refers to", "style": "muted" } ]
    } },
    { "title": "(c) after interpolation: the reference is filled in", "spec": { "type": "boxes",
      "nodes": [
        { "id": "jv", "label": "java.version = 21", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 190, "h": 40 },
        { "id": "rel", "label": "maven.compiler.release", "sub": "= 21", "role": "build", "mono": true, "accent": true, "x": 290, "y": 0, "w": 230, "h": 40 }
      ]
    } }
  ]
}
```

That is why Ledger sets `java.version` and leaves the compiler property to the starter parent: one number, and every setting that reads it follows.

:::yourturn Remove the override
Commit your POMs first. Delete `<java.version>21</java.version>` from the parent and run `./mvnw -q -N help:evaluate -Dexpression=maven.compiler.release -DforceStdout`. Predict the output.

---

It prints `17`. Without the override, step 3 of the worked example never happens, so `java.version` keeps the starter parent's value and the reference resolves to it. Spring Boot 4 requires Java 17 or later, hence that default; Ledger chooses 21 deliberately. Restore the line with `git checkout -- apps/ledger-api/pom.xml` before you continue.
:::

:::trap help:evaluate's java.version is not your POM's java.version
`./mvnw -q -N help:evaluate -Dexpression=java.version -DforceStdout` printed `25.0.2` on our machine: the JDK running Maven, not your `21`. `java.version` is also a standard Java system property, and `help:evaluate` answered with that one, while the effective POM and `maven.compiler.release` still say `21`. Ask about `maven.compiler.release` instead; the course's own check reads `<java.version>` from the file text for this reason.
:::

## The parent must be found before the child can win

"Child wins" describes the merge, and the merge only starts once every parent is found. Each `<parent>` block names the parent's coordinates and optionally a `<relativePath>`, a place on disk to look first; for `ledger-app` it is `../pom.xml`. Maven uses the file there only if all three coordinates match. Otherwise it tries the repositories, and if they have nothing, the build stops.

:::worked One character breaks the parent
Change `ledger-app`'s parent version to `0.2.0-SNAPSHOT` and run `./mvnw -q validate`. What does Maven try, and what does it print?

**Solution.** Follow the lookup for `dev.ledger:ledger-api:0.2.0-SNAPSHOT`:

| Try | Where | Found | Result |
|---|---|---|---|
| 1 | `../pom.xml` | `ledger-api` `0.1.0-SNAPSHOT` | version differs: refused |
| 2 | `~/.m2/repository/dev/ledger/ledger-api/0.2.0-SNAPSHOT/` | nothing | not there |
| 3 | Maven Central, same path | nothing | not there |

When we ran it Maven printed `The project dev.ledger:ledger-app:0.2.0-SNAPSHOT (…/ledger-app/pom.xml) has 1 error`, caused by `Non-resolvable parent POM … 'parent.relativePath' points at wrong local POM`. The child already calls itself `0.2.0-SNAPSHOT`: it takes its version from what it believes its parent is.
:::

```diagram
{
  "figure": "1.5",
  "caption": "relativePath only says where to look first; a POM found there is used only if all three coordinates match.",
  "look": "Look at the crimson arrow in (b): Maven reached the right file and refused it. The repositories have nothing either, so a version typo surfaces as a missing parent, not as a visible mismatch.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "Ledger's POMs" },
    { "role": "infra", "label": "repositories" },
    { "role": "failure", "label": "build stops" }
  ],
  "panels": [
    { "title": "(a) parent version 0.1.0-SNAPSHOT", "spec": { "type": "boxes",
      "nodes": [
        { "id": "child", "label": "ledger-app", "sub": "parent ledger-api 0.1.0-SNAPSHOT", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
        { "id": "par", "label": "../pom.xml", "sub": "ledger-api 0.1.0-SNAPSHOT", "role": "backend", "mono": true, "x": 320, "y": 0, "w": 200, "h": 44 }
      ],
      "edges": [ { "from": "child", "to": "par", "label": "match" } ]
    } },
    { "title": "(b) parent version 0.2.0-SNAPSHOT", "spec": { "type": "boxes",
      "nodes": [
        { "id": "child", "label": "ledger-app", "sub": "parent ledger-api 0.2.0-SNAPSHOT", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
        { "id": "par", "label": "../pom.xml", "sub": "ledger-api 0.1.0-SNAPSHOT", "role": "backend", "mono": true, "x": 320, "y": 0, "w": 200, "h": 44 },
        { "id": "repo", "label": "~/.m2 and Central", "sub": "no 0.2.0-SNAPSHOT", "role": "infra", "x": 320, "y": 84, "w": 200, "h": 44 },
        { "id": "err", "label": "Non-resolvable parent POM", "role": "failure", "x": 0, "y": 84, "w": 220, "h": 44 }
      ],
      "edges": [
        { "from": "child", "to": "par", "label": "refused", "style": "accent", "step": 1 },
        { "from": "par", "to": "repo", "step": 2 },
        { "from": "repo", "to": "err", "label": "nothing", "step": 3 }
      ]
    } }
  ]
}
```

Ledger's parent uses the same mechanism the other way round: its own parent, the starter parent, must only ever come from a repository, and the empty `<relativePath/>` says so.

:::trap An empty relativePath is not a missing relativePath
Without the element Maven tries `../pom.xml` first; with an empty `<relativePath/>` Maven 3 goes straight to the repositories. Today `apps/pom.xml` does not exist, so deleting it changes nothing visible. The day someone adds an unrelated POM there, every build warns `'parent.relativePath' of POM dev.ledger:ledger-api … points at … instead of org.springframework.boot:spring-boot-starter-parent` before falling back.
:::

:::docs https://maven.apache.org/pom.html
"Without it, Maven looks in `../pom.xml`, and uses the POM it finds there only if its coordinates match the `<parent>` element. With an empty `<relativePath/>`, Maven 3 skips the file system and searches the repositories"
:::

## Inheritance points up; aggregation points down

Nothing so far explains why `./mvnw validate` in `apps/ledger-api` touches `ledger-app` at all. The child's `<parent>` block cannot be the reason; the parent never reads its children's files. The reason is the parent's `<modules>` list. Validate prints the set it will build, in order:

```text
[INFO] Reactor Build Order:
[INFO] 
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger App                                                         [jar]
...
[INFO] BUILD SUCCESS
```

That set is the **reactor**: every project one Maven command builds together. Listing modules is **aggregation**, a separate relationship from inheritance that happens to use the same two files. Each `<module>` is a directory relative to the parent. Lesson 07 adds `ledger-core` and spends a lesson on the reactor's ordering.

```diagram
{
  "figure": "1.6",
  "caption": "The two POMs are joined by two arrows that point in opposite directions and are written in different files.",
  "look": "Look at where each arrow starts. `<parent>` is written in the child and carries settings down to it; `<modules>` is written in the parent and carries commands down. Delete either and the other still works.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Ledger's POMs" },
    { "box": "dashed", "label": "arrives in lesson 07" }
  ],
  "nodes": [
    { "id": "parent", "label": "apps/ledger-api/pom.xml", "sub": "packaging pom", "role": "backend", "mono": true, "x": 110, "y": 0, "w": 300, "h": 44 },
    { "id": "app", "label": "ledger-app/pom.xml", "sub": "packaging jar (default)", "role": "backend", "mono": true, "x": 10, "y": 170, "w": 220, "h": 44 },
    { "id": "core", "label": "ledger-core/pom.xml", "sub": "not yet", "role": "backend", "mono": true, "dashed": true, "x": 300, "y": 170, "w": 210, "h": 44 }
  ],
  "edges": [
    { "from": "app", "to": "parent", "label": "<parent>: inherit", "mono": true, "curve": 30, "labelPos": 0.3 },
    { "from": "parent", "to": "app", "label": "<modules>: build too", "style": "accent", "mono": true, "curve": 30, "labelPos": 0.3 },
    { "from": "parent", "to": "core", "label": "lesson 07", "style": "muted" }
  ]
}
```

:::keyidea Inheritance points up, aggregation points down
Inheritance is written in the child (`<parent>`) and gives it the parent's settings. Aggregation is written in the parent (`<modules>`, which requires packaging `pom`) and makes a command run on the parent run on each module too. Ledger's parent does both, the usual setup, but they are independent.
:::

:::yourturn Forget the module
Commit first, then delete `<module>ledger-app</module>` and run `./mvnw validate`. (a) Which projects does Maven build? (b) Does `ledger-app` still inherit `dev.ledger`?

---

(a) Only the parent. When we ran it the output had one `Building Ledger API (parent) 0.1.0-SNAPSHOT` line and `BUILD SUCCESS`, with no reactor build order, since one project has nothing to order. `ledger-app` was silently skipped, which is what makes this mistake easy to miss. (b) Yes; inheritance lives in the child. `./mvnw -q -f ledger-app/pom.xml help:evaluate -Dexpression=project.groupId -DforceStdout` still printed `dev.ledger`. Revert with `git checkout -- apps/ledger-api/pom.xml`; the checks need both projects in the reactor.
:::

:::yourturn A parent that builds a jar
Commit first, change the parent's packaging to `jar` and run `./mvnw -q validate`. What happens, and why?

---

Maven refuses to read the project: `'packaging' with value 'jar' is invalid. Aggregator projects require 'pom' as packaging. @ line 19, column 14`. A POM with `<modules>` is an aggregator; it has no source of its own to put in a jar, and its build is the sum of its modules' builds. Revert with `git checkout -- apps/ledger-api/pom.xml`.
:::

## The Maven version is part of the build too

The POMs pin Boot to 4.1.2 and Java to 21, but not the Maven that reads them, and Maven versions differ in defaults and bundled plugins. "Install Maven 3.9.15 first" in a README fails the way such instructions always fail: somebody has 3.8.1. The fix is the **Maven Wrapper**, a script committed next to the POM that downloads one exact Maven on first use and runs it every time: pyenv's `.python-version` with the download built in.

You create it once with any installed Maven, using the maven-wrapper-plugin's `wrapper` goal; `-Dmaven=3.9.15` sets the goal's `maven` parameter. It works before a POM exists (Maven prints `Building Maven Stub Project (No POM)`) and writes `mvnw` for macOS and Linux, `mvnw.cmd` for Windows, and the pin:

```properties
wrapperVersion=3.3.4
distributionType=only-script
distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.15/apache-maven-3.9.15-bin.zip
```

`distributionUrl` is the whole pin. `only-script`, the default type, means no helper jar: the scripts download the zip with `curl`, `wget` or PowerShell.

```diagram
{
  "figure": "1.7",
  "caption": "`./mvnw` downloads the pinned Maven once per machine and runs the cached copy from then on, so git holds two scripts and a text file instead of a 9 MB distribution.",
  "look": "Look at the crimson arrow in (a): the download from Maven Central is the only thing missing from (b). Reading the pin and running `bin/mvn` happen on every run.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "build", "label": "Maven tooling" },
    { "role": "infra", "label": "files and repositories" },
    { "box": "dashed", "label": "not used on this run" }
  ],
  "panels": [
    { "title": "(a) first run on a machine", "spec": { "type": "boxes",
      "nodes": [
        { "id": "mvnw", "label": "./mvnw", "sub": "committed", "role": "build", "mono": true, "x": 0, "y": 0, "w": 150, "h": 42 },
        { "id": "props", "label": "maven-wrapper.properties", "sub": "committed", "role": "infra", "mono": true, "x": 300, "y": 0, "w": 220, "h": 42 },
        { "id": "central", "label": "Maven Central", "sub": "apache-maven-3.9.15-bin.zip", "role": "infra", "x": 0, "y": 92, "w": 200, "h": 42 },
        { "id": "dists", "label": "~/.m2/wrapper/dists/", "sub": "apache-maven-3.9.15", "role": "infra", "mono": true, "x": 300, "y": 92, "w": 220, "h": 42 },
        { "id": "mvn", "label": "Maven 3.9.15", "sub": "reads pom.xml", "role": "build", "x": 300, "y": 184, "w": 220, "h": 42 }
      ],
      "edges": [
        { "from": "mvnw", "to": "props", "label": "reads the pin", "step": 1 },
        { "from": "mvnw", "to": "central", "label": "download", "style": "accent", "step": 2 },
        { "from": "central", "to": "dists", "label": "unpack", "step": 3 },
        { "from": "dists", "to": "mvn", "label": "runs bin/mvn", "mono": true, "step": 4 }
      ]
    } },
    { "title": "(b) every later run", "spec": { "type": "boxes",
      "nodes": [
        { "id": "mvnw", "label": "./mvnw", "sub": "committed", "role": "build", "mono": true, "x": 0, "y": 0, "w": 150, "h": 42 },
        { "id": "props", "label": "maven-wrapper.properties", "sub": "committed", "role": "infra", "mono": true, "x": 300, "y": 0, "w": 220, "h": 42 },
        { "id": "central", "label": "Maven Central", "sub": "not contacted", "role": "infra", "dashed": true, "x": 0, "y": 92, "w": 200, "h": 42 },
        { "id": "dists", "label": "~/.m2/wrapper/dists/", "sub": "already there", "role": "infra", "mono": true, "x": 300, "y": 92, "w": 220, "h": 42 },
        { "id": "mvn", "label": "Maven 3.9.15", "sub": "reads pom.xml", "role": "build", "x": 300, "y": 184, "w": 220, "h": 42 }
      ],
      "edges": [
        { "from": "mvnw", "to": "props", "label": "reads the pin", "step": 1 },
        { "from": "mvnw", "to": "dists", "label": "finds the cache", "step": 2 },
        { "from": "dists", "to": "mvn", "label": "runs bin/mvn", "mono": true, "step": 3 }
      ]
    } }
  ]
}
```

:::keyidea Pin the tool as well as the libraries
A build is reproducible only if everything that reads the build file is pinned too. The POMs pin Boot and Java; `maven-wrapper.properties` pins Maven. Once the wrapper exists, type `./mvnw`, never `mvn`.
:::

:::tryit Find the Maven you are really running
In `apps/ledger-api` run `./mvnw -v`, then `ls ~/.m2/wrapper/dists/`.

**Predict first.** Which line of the `-v` output proves the wrapper is running, not your system Maven? How many folders will `ls` show?

**Where to look.** The `Maven home:` line. On our machine it read `~/.m2/wrapper/dists/apache-maven-3.9.15/9925cc1d`, under `Apache Maven 3.9.15 (98b2cdbfdb5f1ac8781f537ea9acccaed7922349)`; `mvn -v` points at the system installation instead. `ls` shows one folder per Maven version any wrapper on this machine has pinned, so other projects can leave theirs there too.
:::

:::trap ./mvnw is not on your PATH
`./mvnw` means "the file `mvnw` in this folder", and the wrapper lives in `apps/ledger-api`, not at the workspace root. From the root the shell answers `no such file or directory: ./mvnw`, and a system `mvn` fails with `there is no POM in this directory`. `cd apps/ledger-api` first, or let Nx do it.
:::

## Nx starts Maven; it does not replace it

The practice repository is an **Nx workspace**: one git repository holding several projects, plus a task runner that runs each project's tasks. Nx learns about the backend from `apps/ledger-api/project.json`. Its **targets** are named tasks, each a shell command run by the `nx:run-commands` executor in a given folder:

```json
"validate": {
  "executor": "nx:run-commands",
  "options": { "cwd": "apps/ledger-api", "command": "./mvnw -B -ntp validate" }
}
```

So `npx nx run ledger-api:validate`, from anywhere in the workspace, becomes your `./mvnw validate` plus `-B` (batch mode: no prompts or colours) and `-ntp` (no download progress). `.mvn/maven.config` contains `--no-transfer-progress` too; Maven adds each line of that file to every command in this project.

```diagram
{
  "figure": "1.8",
  "caption": "An Nx target is a shell command in a folder, so Nx and a terminal reach the same Maven through the same wrapper.",
  "look": "Look at the crimson layer: `./mvnw` is where the two entry points meet. Nothing below it knows whether a person or Nx typed the command.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "build", "label": "build tooling" },
    { "role": "backend", "label": "Ledger's POMs" }
  ],
  "layers": [
    { "id": "nx", "label": "npx nx run ledger-api:validate", "role": "build", "mono": true, "sub": "reads apps/ledger-api/project.json" },
    { "id": "exec", "label": "nx:run-commands", "role": "build", "mono": true, "sub": "cwd apps/ledger-api" },
    { "id": "mvnw", "label": "./mvnw -B -ntp validate", "role": "build", "mono": true, "accent": true, "sub": "or typed by hand in that folder" },
    { "id": "mvn", "label": "Maven 3.9.15", "role": "build", "sub": "from ~/.m2/wrapper/dists" },
    { "id": "poms", "label": "pom.xml + ledger-app/pom.xml", "role": "backend", "mono": true, "sub": "merged into effective POMs" }
  ],
  "arrows": [
    { "from": "nx", "to": "exec", "label": "target" },
    { "from": "exec", "to": "mvnw", "label": "shell command" },
    { "from": "mvnw", "to": "mvn", "label": "runs bin/mvn" },
    { "from": "mvn", "to": "poms", "label": "reads" }
  ]
}
```

Nx stays in the background until phase 6, where it starts deciding which projects need rebuilding at all.

:::yourturn Upgrading Maven next year
The team wants a newer Maven, say 3.9.16. (a) Which command makes the change? (b) Which committed file changes? (c) What happens on each teammate's machine at their next `./mvnw`?

---

(a) `./mvnw wrapper:wrapper -Dmaven=3.9.16` in `apps/ledger-api`; the wrapper goal runs through the wrapper as well as through a system `mvn`. (b) `.mvn/wrapper/maven-wrapper.properties`: its `distributionUrl` now ends in `apache-maven-3.9.16-bin.zip`. (c) The first run finds no 3.9.16 folder under `~/.m2/wrapper/dists/`, downloads it once and uses it from then on; the 3.9.15 copy stays on disk, unused.
:::

## Your task

:::recipe
All commands run in the IDE terminal, which opens at the practice repo root.

1. `cd apps/ledger-api && ls -a`: `project.json` and `.mvn/`, no POM.
2. `mvn wrapper:wrapper -Dmaven=3.9.15` with the system Maven. Expect `BUILD SUCCESS` and three new files: `mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties`.
3. `./mvnw -v` must print `Apache Maven 3.9.15`. From now on use `./mvnw`.
4. Write `apps/ledger-api/pom.xml`: the listing in *Your file is the bottom of a five-level chain*.
5. `mkdir ledger-app` and write `ledger-app/pom.xml`: the listing in *A POM declares; it does not instruct*. No `<groupId>`, `<version>` or `<packaging>`.
6. `./mvnw validate` shows the two-project build order and `BUILD SUCCESS`; `./mvnw -q validate` prints nothing.
7. Run the two commands of Worked example *Where 21 comes from* and confirm `maven.compiler.release` is `21`.
8. Optional: from the repo root, `npx nx run ledger-api:validate --output-style=static`. Without **`--output-style=static`**, Nx shows the task's log only while the task runs and then leaves a summary (`1 task: 1 succeeded`); with it, Maven's log stays in the terminal and the run ends `Successfully ran target validate for project ledger-api`. Every `npx nx` command in this course whose output the text quotes carries the flag.
9. Press **Check my work**, or run `npm run check -- 01 --repo practice` from the course folder.
:::

Checked: `npx nx run ledger-api:validate --output-style=static` → `Successfully ran target validate for project ledger-api`.

:::answers
1. From three POMs above yours: `spring-boot-starter-parent`, `spring-boot-dependencies` (about 1,900 managed versions) and Maven's Super POM. Maven merges the chain into the effective POM, your values winning; `maven.compiler.release` is written in the starter parent as `${java.version}` and picks up your `21` after the merge.
2. From `distributionUrl` in `.mvn/wrapper/maven-wrapper.properties`. `./mvnw` downloaded Maven 3.9.15 into `~/.m2/wrapper/dists/` on the first run and runs that copy, ignoring the system 3.8.1. Git holds two scripts and a three-line file.
3. `ledger-app/pom.xml` points up with `<parent>`; the parent points down with `<modules>`. `<parent>` is an address: Maven accepts `../pom.xml` only if all three coordinates match, so at `0.2.0-SNAPSHOT` it refuses the file, finds nothing in the repositories and cannot build the child.

*Maven reads a family tree, not a file: know who your parents are and which way each arrow points.*
:::

## Takeaways

1. A POM is a declaration. Maven merges it with every parent above it into the effective POM, the most local value winning; `help:effective-pom` shows the result.
2. Inheritance (`<parent>`, in the child) carries settings down and needs an exact coordinate match; aggregation (`<modules>`, in a packaging-`pom` parent) makes one command build every module.
3. The Maven Wrapper pins Maven itself, downloading it once per machine; Nx targets are shell commands that call the same `./mvnw`.

## Suggested reading

- [Maven — Introduction to the POM](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html): the Super POM in full; read "Project Inheritance" and "Project Aggregation".
- [Maven — POM Reference](https://maven.apache.org/pom.html): every element; the "Inheritance" section holds the `relativePath` rules.
- [Maven — Getting Started Guide](https://maven.apache.org/guides/getting-started/index.html): a second explanation of coordinates and the local repository.
- [Maven Wrapper](https://maven.apache.org/wrapper/) and [wrapper:wrapper](https://maven.apache.org/wrapper/maven-wrapper-plugin/wrapper-mojo.html): distribution types and the `maven` parameter.
- [help:effective-pom](https://maven.apache.org/plugins/maven-help-plugin/effective-pom-mojo.html): the `verbose` and `output` parameters.
- [Spring Boot — Inheriting the starter parent](https://docs.spring.io/spring-boot/maven-plugin/using.html): what the starter parent sets (Java 17 by default, UTF-8, plugin defaults).
- [Nx — How Nx works](https://nx.dev/docs/getting-started/how-nx-works): projects, targets and the task runner.
