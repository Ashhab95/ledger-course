---
id: "01"
slug: "01-the-pom"
title: "The POM: your project's contract with Maven"
phase: 1
minutes: 50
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
figures: 3
---

## The one thing to remember

A `pom.xml` is not a build script. It is a **declaration**: who this project is, what it is made of, and who its parent is. Maven reads it, walks up the chain of parents, merges everything into one big model called the **effective POM**, and *that* is what actually runs. Ledger's parent POM is 30 lines; the effective POM Maven builds from it is 10,410 lines. Everything in those other 10,380 lines was inherited.

:::keyidea
**Maven never builds the POM you wrote. It builds the effective POM: your file merged with every parent above it, child values winning.** When something in the build surprises you, look at the effective POM, not at your file.
:::

## Questions this lesson answers

- Why does a 30-line `pom.xml` already know the Java version, the file encoding and about 1,900 library versions?
- What is `./mvnw`, and why commit a script instead of saying "install Maven 3.9.15"?
- Ledger's backend has two POMs. What does each one do, and which way do they point?

## The POM and its parents

*Question: where do all the settings you never wrote come from?*

:::intuition
**A parent POM is a family recipe card: every child inherits it and writes down only what it changes.** Ledger works the same way as a real bank: head office publishes the standard terms (currency, fees, opening hours), and a branch's own rulebook says only "same as head office, except we open at 8". Maven reads the branch rulebook, then head office's, then the industry regulator's, and the most local rule wins.
:::

If you know Python packaging, most of Maven maps onto something you have used:

| Python | Maven | Note |
|---|---|---|
| `pyproject.toml` | `pom.xml` | declares the project; Maven's also declares the build |
| `name==version` on PyPI | `groupId:artifactId:version` on Maven Central | three parts instead of two |
| `pip install` into a venv | resolve into `~/.m2/repository` | one shared cache; no venv, the classpath is computed per build |
| `.python-version` + pyenv | the Maven Wrapper (`mvnw`) | pins the *tool* version (next section) |
| `make build`, `tox` | lifecycle phases (`validate`, `compile`, `package`) | lesson 02 |

### Anatomy: the five things every POM has

| Element | What it says | Ledger's parent POM |
|---|---|---|
| `modelVersion` | the POM format version | `4.0.0` (the only supported value) |
| `groupId` | the organisation, reverse-domain style | `dev.ledger` |
| `artifactId` | this project's name inside the group | `ledger-api` |
| `version` | which build of it | `0.1.0-SNAPSHOT` |
| `packaging` | what the build produces (default `jar`) | `pom`: no code, just settings and a module list |

:::jargon Coordinates, artifact, SNAPSHOT
An **artifact** is a file a build produces and others consume, usually a jar. Its **coordinates** are `groupId:artifactId:version`, its unique address, e.g. `org.springframework.boot:spring-boot-starter-parent:4.1.2`. A version ending in **`-SNAPSHOT`** means "work in progress, may change under the same number"; a version without it is a release and never changes.
:::

:::docs https://maven.apache.org/pom.html
"`groupId:artifactId:version` are all required fields (although, groupId and version do not need to be explicitly defined if they are inherited from a parent - more on inheritance later). The three fields act much like an address and timestamp in one."
:::

### Inheritance: how a child gets its settings

When Maven loads `ledger-app/pom.xml`, this happens:

1. It reads the `<parent>` element: `dev.ledger:ledger-api:0.1.0-SNAPSHOT`.
2. It looks at `<relativePath>` (`../pom.xml`), finds our parent POM on disk and checks that its coordinates match.
3. Our parent names *its* parent, `spring-boot-starter-parent:4.1.2`, with an **empty** `<relativePath/>`. Maven skips the disk and fetches it from the local repository, or downloads it from Maven Central into `~/.m2/repository` on first use.
4. That POM's parent is `spring-boot-dependencies` (a list of ~1,900 managed library versions), whose parent is Maven's built-in **Super POM** (default folders like `src/main/java`, the Central repository).
5. Maven merges top-down. Wherever two levels set the same value, the lower (more specific) one wins.

```diagram
{
  "figure": "1.1",
  "caption": "ledger-app sits at the bottom of a five-level inheritance chain, and almost everything it knows comes from above.",
  "look": "Look at how little the bottom box says: ledger-app declares only its artifactId. Java 17→21, UTF-8 and every managed version flow down from the boxes above it, and you wrote only the bottom two.",
  "type": "tree",
  "width": 640,
  "legend": [
    { "role": "build", "label": "POM you inherit (downloaded)" },
    { "role": "backend", "label": "POM you write" },
    { "line": "dashed", "label": "implicit, never named" }
  ],
  "root": { "label": "Super POM", "sub": "built into Maven", "role": "build", "dashed": true, "children": [
    { "label": "spring-boot-dependencies", "sub": "~1,900 managed versions", "role": "build", "mono": true, "edge": "parent of", "children": [
      { "label": "spring-boot-starter-parent", "sub": "java.version 17 · UTF-8 · plugins", "role": "build", "mono": true, "edge": "parent of", "children": [
        { "label": "ledger-api", "sub": "packaging pom · java.version 21", "role": "backend", "mono": true, "accent": true, "edge": "parent of", "children": [
          { "label": "ledger-app", "sub": "packaging jar (default)", "role": "backend", "mono": true, "edge": "parent of + listed in <modules>" }
        ] }
      ] }
    ] }
  ] }
}
```

Here is the parent POM you will write. The comments marked `←` explain the *why*:

**`apps/ledger-api/pom.xml`**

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
    <version>4.1.2</version>                <!-- ← the ONLY place the Boot version is written -->
    <relativePath/> <!-- look the parent up in the repository, not on disk -->
  </parent>

  <!-- Our own coordinates: every module inherits groupId and version from here. -->
  <groupId>dev.ledger</groupId>
  <artifactId>ledger-api</artifactId>
  <version>0.1.0-SNAPSHOT</version>
  <packaging>pom</packaging>                <!-- ← builds no jar itself; it only holds settings + the module list -->
  <name>Ledger API (parent)</name>
  <description>Parent POM for the Ledger bank backend: shared versions, plugins and the module list.</description>

  <properties>
    <java.version>21</java.version>         <!-- ← overrides the starter parent's default of 17 -->
  </properties>

  <modules>
    <module>ledger-app</module>             <!-- ← a DIRECTORY name, relative to this file -->
  </modules>
</project>
```

`<properties>` declares named values (like constants); anything in the POM can read one as `${name}`. `java.version` is Spring Boot's convention, not Maven's: the starter parent turns it into `maven.compiler.release`, which the compiler plugin reads.

:::worked
**Input:** where does `maven.compiler.release = 21` come from? Ask Maven to annotate every line of the effective POM with its origin:

```bash
./mvnw -N help:effective-pom -Dverbose -Doutput=target/effective-pom.xml
grep -E '<java.version>|<maven.compiler.release>' target/effective-pom.xml
```

1. `spring-boot-starter-parent` line 14 sets `java.version` to `17`.
2. Our POM line 24 sets `java.version` to `21`. Lower level wins, so `21`.
3. `spring-boot-starter-parent` line 16 sets `maven.compiler.release` to `${java.version}`, which is evaluated *after* merging, so it becomes `21`.

Real output (`-N` = only this POM, not its modules; `-Dverbose` = add origin comments; `-Doutput` = write to a file):

```text
<java.version>21</java.version>  <!-- dev.ledger:ledger-api:0.1.0-SNAPSHOT, line 24 -->
<maven.compiler.release>21</maven.compiler.release>  <!-- org.springframework.boot:spring-boot-starter-parent:4.1.2, line 16 -->
```

The value was defined in a file you never opened, but it uses the number you wrote.
:::

:::gotcha
**`<relativePath/>` (empty) and no `<relativePath>` at all are different.** Without the element, Maven first looks at `../pom.xml` and uses it if its coordinates match; otherwise it warns and falls back to the repository. Today `apps/pom.xml` doesn't exist, so deleting the empty element changes nothing you can see. The day someone adds a POM there, every build prints `'parent.relativePath' of POM dev.ledger:ledger-api … points at … instead of org.springframework.boot:spring-boot-starter-parent`. The empty element says "never look on disk for this one".
:::

:::docs https://maven.apache.org/pom.html
"Without it, Maven looks in `../pom.xml`, and uses the POM it finds there only if its coordinates match the `<parent>` element. With an empty `<relativePath/>`, Maven 3 skips the file system and searches the repositories"
:::

### Aggregation: the parent that lists its children

Inheritance points **up**: a child names its parent. Aggregation points **down**: the parent lists its modules in `<modules>`, and a command run on the parent runs on every module too. Ledger's parent does both, which is the usual setup.

| | Inheritance | Aggregation |
|---|---|---|
| Written in | the child: `<parent>` | the parent: `<modules>` |
| Gives you | settings flow down | one command builds all modules |
| Requires | parent coordinates match exactly | parent has `<packaging>pom</packaging>` |

The set of modules built together by one command is called the **reactor**. Lesson 07 covers it properly; for now, `./mvnw validate` prints its build order:

```text
[INFO] Reactor Build Order:
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger App                                                         [jar]
```

**`apps/ledger-api/ledger-app/pom.xml`**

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
    <version>0.1.0-SNAPSHOT</version>       <!-- ← must equal the parent's <version> exactly -->
    <relativePath>../pom.xml</relativePath> <!-- ← this is the default; written out for clarity -->
  </parent>

  <!-- groupId and version are inherited; only the artifactId is ours. -->
  <artifactId>ledger-app</artifactId>        <!-- ← no <packaging>: defaults to jar -->
  <name>Ledger App</name>
  <description>The runnable Spring Boot application.</description>
</project>
```

:::gotcha
**The version in the child's `<parent>` must match the parent's own `<version>` character for character.** Change it to `0.2.0-SNAPSHOT` and `./mvnw validate` fails with `Non-resolvable parent POM for dev.ledger:ledger-app:0.2.0-SNAPSHOT … 'parent.relativePath' points at wrong local POM`. Maven found `../pom.xml`, saw a different version, refused it, and found nothing in the repository either.
:::

## The Maven Wrapper

*Question: how do you guarantee that everyone builds Ledger with the same Maven?*

:::intuition
**The wrapper is a pinned tool, delivered on first use.** Imagine every Ledger branch's manual saying "count cash with machine model 3.9.15", plus a courier slip: the first time a teller needs it, the courier fetches that exact model from the warehouse and leaves it in the back room. Every later shift uses the one already there. Nobody has to install anything, and nobody counts with a different model.
:::

Step by step, the first time anyone runs `./mvnw`:

1. The script reads `.mvn/wrapper/maven-wrapper.properties` and finds `distributionUrl=…/apache-maven-3.9.15-bin.zip`.
2. It checks `~/.m2/wrapper/dists/` for an unpacked copy of that exact distribution.
3. **First run only:** it downloads the zip from Maven Central (with `curl` or `wget`) and unpacks it there.
4. It runs that copy's `bin/mvn` with your arguments. Every later run starts at step 4 after a quick check.

You create these files once, using a system-installed `mvn` and the `wrapper` goal of the maven-wrapper-plugin. `-Dmaven=3.9.15` sets the plugin's `maven` parameter (`-D` defines a property for that run).

```diagram
{
  "figure": "1.2",
  "caption": "./mvnw downloads the pinned Maven exactly once, then runs the cached copy forever after.",
  "look": "Look at the dashed arrow: it is the only network traffic in the picture, and it happens only on the first run on each machine. Everything committed to git is a small text file or a script; the 10 MB distribution never enters the repo.",
  "type": "boxes",
  "width": 640,
  "legend": [
    { "role": "build", "label": "Maven tooling" },
    { "role": "infra", "label": "files / remote repository" },
    { "line": "dashed", "label": "first run only" }
  ],
  "groups": [ { "label": "committed to git (apps/ledger-api)", "nodes": ["mvnw", "props"] } ],
  "nodes": [
    { "id": "mvnw", "label": "./mvnw", "sub": "shell script", "role": "build", "mono": true, "accent": true, "x": 20, "y": 40, "w": 150, "h": 44 },
    { "id": "props", "label": "maven-wrapper.properties", "sub": ".mvn/wrapper/", "role": "infra", "mono": true, "x": 340, "y": 40, "w": 270, "h": 44 },
    { "id": "central", "label": "Maven Central", "sub": "repo.maven.apache.org", "role": "infra", "x": 20, "y": 180, "w": 170, "h": 44 },
    { "id": "dists", "label": "~/.m2/wrapper/dists/", "sub": "apache-maven-3.9.15/9925cc1d", "role": "infra", "mono": true, "x": 340, "y": 180, "w": 270, "h": 44 },
    { "id": "mvn", "label": "Maven 3.9.15", "sub": "reads pom.xml, runs the build", "role": "build", "x": 340, "y": 300, "w": 270, "h": 44 }
  ],
  "edges": [
    { "from": "mvnw", "to": "props", "label": "reads distributionUrl" },
    { "from": "mvnw", "to": "central", "label": "download zip", "style": "dashed" },
    { "from": "central", "to": "dists", "label": "unpack", "style": "dashed" },
    { "from": "dists", "to": "mvn", "label": "exec bin/mvn" }
  ]
}
```

**`apps/ledger-api/.mvn/wrapper/maven-wrapper.properties`** (generated, not typed)

```properties
wrapperVersion=3.3.4
distributionType=only-script
distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.15/apache-maven-3.9.15-bin.zip
```

- `distributionType=only-script` is the default type: no `maven-wrapper.jar`, just `mvnw` (macOS/Linux) and `mvnw.cmd` (Windows), which download Maven with `curl`/`wget` or PowerShell.
- `distributionUrl` is the pin. Upgrading Maven later means re-running `mvn wrapper:wrapper -Dmaven=<new version>` and committing the changed line.
- The folder already holds `.mvn/maven.config`, containing `--no-transfer-progress`. Maven adds every line of that file to each command run in this project, which is why you don't see download progress bars.

:::docs https://maven.apache.org/wrapper/
"The Maven Wrapper is an easy way to ensure a user of your Maven build has everything necessary to run your Maven build."
:::

:::gotcha
**`./mvnw` only works from the folder that holds it (or with a path to it).** The wrapper and the POM live in `apps/ledger-api`, not at the workspace root. Running `./mvnw` from the root gives `no such file or directory`, and running Maven where no `pom.xml` exists gives `The goal you specified requires a project to execute but there is no POM in this directory`. `mvn wrapper:wrapper` itself is the exception: it runs without a POM (Maven prints `Building Maven Stub Project (No POM)`), which is why you can create the wrapper first.
:::

## Your task

:::recipe
All commands run in the IDE terminal. It opens at the practice repo root.

1. **Look around.** `cd apps/ledger-api && ls -a`. You'll see `project.json` (Nx's view of this project, see *Where this fits*) and `.mvn/maven.config`. There is no POM yet.
2. **Generate the wrapper** with the system Maven (`mvn -v` shows 3.9.x):
   ```bash
   mvn wrapper:wrapper -Dmaven=3.9.15
   ```
   Expect `Configuring .mvn/wrapper/maven-wrapper.properties to use Maven 3.9.15` and `BUILD SUCCESS`. Three files appear: `mvnw`, `mvnw.cmd`, `.mvn/wrapper/maven-wrapper.properties`.
3. **Prove the pin.** `./mvnw -v`. The first run downloads Maven, then prints `Apache Maven 3.9.15`. From now on, use `./mvnw`, never `mvn`.
4. **Write the parent POM.** Create `apps/ledger-api/pom.xml` with the listing under *Inheritance* above (the `←` comments are optional). Check the three values the checks read: `<packaging>pom</packaging>`, `<java.version>21</java.version>`, `<module>ledger-app</module>`.
5. **Write the module POM.** `mkdir ledger-app`, then create `apps/ledger-api/ledger-app/pom.xml` with the listing under *Aggregation* above. Do not add a `<groupId>`, `<version>` or `<packaging>`; they must be inherited or defaulted.
6. **Validate the reactor.** `./mvnw validate` (shows the build order and `BUILD SUCCESS`), then `./mvnw -q validate` (`-q` = quiet: only errors). Silence and exit code 0 mean the model is consistent.
7. **Read the effective POM.** Run the two commands from the worked example and confirm `maven.compiler.release` is `21`. For a single value, ask directly:
   ```bash
   ./mvnw -q -N help:evaluate -Dexpression=maven.compiler.release -DforceStdout
   ```
   (`help:evaluate` prints one expression from the effective POM; `-DforceStdout` prints only the value.)
8. **Run it through Nx** (optional): from the repo root, `npx nx run ledger-api:validate` runs the same `./mvnw validate` as an Nx task.
9. Press **Check my work**.
:::

Checked: `./mvnw -v` → `Apache Maven 3.9.15 (98b2cdbfdb5f1ac8781f537ea9acccaed7922349)`, `Maven home: ~/.m2/wrapper/dists/apache-maven-3.9.15/9925cc1d`.
Checked: `./mvnw validate` → `Reactor Build Order: Ledger API (parent) [pom] · Ledger App [jar]` … `BUILD SUCCESS`.
Checked: `./mvnw -N help:effective-pom` → the 30-line `pom.xml` becomes a 10,410-line effective POM.
Checked: `npx nx run ledger-api:validate` → `Successfully ran target validate for project ledger-api` (reported as `1 task: 1 succeeded`).

What the automated checks verify:

- **Maven Wrapper generated and pinned to 3.9.15 (./mvnw -v)**: `mvnw` is executable, `mvnw.cmd` exists, the properties file names `apache-maven-3.9.15`, and `./mvnw -v` reports it.
- **Parent POM and ledger-app module POM exist**: both files are in place.
- **./mvnw validate succeeds for the reactor**: `./mvnw -q -B validate` exits 0 (`-B` = batch mode, no prompts or colours).
- **Coordinates, parent, module list and Java release are right (effective POM)**: via `help:evaluate -N`, checks `dev.ledger:ledger-api:0.1.0-SNAPSHOT`, packaging `pom`, parent `spring-boot-starter-parent:4.1.2`, `<java.version>21</java.version>` declared, `maven.compiler.release` resolving to `21`, module `ledger-app` with parent `ledger-api`, packaging `jar` and inherited groupId `dev.ledger`.

## Where this fits

The practice repo is an **Nx workspace**: one git repo holding several projects, plus a task runner that knows how to build each. You'll use it lightly until Phase 6.

- `apps/ledger-web`: the Angular frontend (Phase 3).
- `apps/ledger-api`: the Spring Boot backend, built by Maven. Nx finds it through `apps/ledger-api/project.json`, whose **targets** (`validate`, `build`, `test`, `serve`, `clean`) are shell commands run by the `nx:run-commands` executor in `apps/ledger-api`. The `validate` target is literally `./mvnw -B -ntp validate`.
- `nx.json` at the root holds workspace-wide settings; `libs/` will hold shared libraries from Phase 4.

`npx nx <target> <project>` (e.g. `npx nx validate ledger-api`) and `npx nx run <project>:<target>` mean the same thing. Maven still does all the Java work; Nx only starts it.

```diagram
{
  "figure": "1.3",
  "caption": "Phase 1 builds the backend's skeleton: the Maven parent, the runnable ledger-app module, and (in lesson 07) ledger-core.",
  "look": "Look at the bottom-right box with the crimson outline: the parent POM and wrapper are the foundation every other backend box sits on, and they are what you build today.",
  "type": "boxes",
  "width": 640,
  "height": 440,
  "legend": [
    { "role": "backend", "label": "Spring Boot module" },
    { "role": "build", "label": "build tooling" },
    { "state": "active", "label": "Phase 1 (lessons 01–08)" },
    { "state": "muted", "label": "later phases" }
  ],
  "groups": [ { "label": "apps/ledger-api · Maven", "nodes": ["app", "security", "contract", "core", "db", "pom"], "role": "backend" } ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "apps/ledger-web", "role": "frontend", "state": "muted", "x": 10, "y": 30, "w": 170, "h": 44 },
    { "id": "client", "label": "Generated client", "sub": "libs/api-client", "role": "frontend", "state": "muted", "x": 10, "y": 200, "w": 170, "h": 44 },
    { "id": "notify", "label": "Express notifications", "sub": "apps/notifications", "role": "backend", "state": "muted", "x": 220, "y": 30, "w": 170, "h": 44 },
    { "id": "spec", "label": "OpenAPI contract", "sub": "libs/api-contract", "role": "build", "state": "muted", "x": 220, "y": 200, "w": 170, "h": 44 },
    { "id": "nx", "label": "Nx workspace", "sub": "project.json targets", "role": "build", "state": "muted", "x": 220, "y": 300, "w": 170, "h": 44 },
    { "id": "app", "label": "ledger-app", "sub": "controllers · main", "role": "backend", "state": "active", "mono": true, "x": 450, "y": 30, "w": 170, "h": 44 },
    { "id": "security", "label": "JWT security", "role": "backend", "state": "muted", "x": 450, "y": 115, "w": 170, "h": 34 },
    { "id": "contract", "label": "ledger-contract", "sub": "generated interfaces", "role": "backend", "state": "muted", "mono": true, "x": 450, "y": 200, "w": 170, "h": 44 },
    { "id": "core", "label": "ledger-core", "sub": "services · repositories", "role": "backend", "state": "active", "mono": true, "x": 450, "y": 285, "w": 170, "h": 44 },
    { "id": "db", "label": "H2 + Flyway", "role": "infra", "state": "muted", "x": 450, "y": 345, "w": 170, "h": 30 },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "state": "active", "accent": true, "x": 450, "y": 395, "w": 170, "h": 34 }
  ],
  "edges": [
    { "from": "web", "to": "app", "label": "HTTP /api", "style": "muted", "via": [ { "x": 95, "y": 100 }, { "x": 420, "y": 100 }, { "x": 420, "y": 52 } ], "labelPos": 0.35 },
    { "from": "spec", "to": "client", "label": "generates", "style": "dashed" },
    { "from": "spec", "to": "contract", "label": "generates", "style": "dashed" },
    { "from": "nx", "to": "pom", "label": "runs ./mvnw", "style": "muted", "via": [ { "x": 305, "y": 412 } ] }
  ]
}
```

## Answers to the opening questions

- **The 30-line POM knows a lot** because it inherits from `spring-boot-starter-parent` → `spring-boot-dependencies` → the Super POM, and Maven builds the merged effective POM.
- **`./mvnw`** is a committed script that downloads and runs the exact Maven named in `maven-wrapper.properties` (3.9.15), so every machine builds with the same tool.
- **Two POMs:** `apps/ledger-api/pom.xml` is the parent (settings flow down) *and* the aggregator (`<modules>` points down); `ledger-app/pom.xml` points up with `<parent>` and inherits everything except its name.
