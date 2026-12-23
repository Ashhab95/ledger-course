---
id: "47"
slug: "47-shared-parent-pom"
title: "A shared parent POM: published, inherited, overridden, bumped"
phase: 8
minutes: 110
format: 3
concepts:
  - { name: "Maven — POM reference: Inheritance (parent, relativePath, pluginManagement)", url: "https://maven.apache.org/pom.html" }
  - { name: "Maven — Introduction to the POM: project inheritance", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html" }
  - { name: "Maven — Introduction to the dependency mechanism (import scope, BOMs)", url: "https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html" }
  - { name: "Maven — Introduction to repositories (internal repositories)", url: "https://maven.apache.org/guides/introduction/introduction-to-repositories.html" }
  - { name: "Maven — Settings reference (profiles, servers)", url: "https://maven.apache.org/settings.html" }
  - { name: "Versions Maven Plugin — versions:display-parent-updates", url: "https://www.mojohaus.org/versions/versions-maven-plugin/display-parent-updates-mojo.html" }
  - { name: "Versions Maven Plugin — versions:update-parent", url: "https://www.mojohaus.org/versions/versions-maven-plugin/update-parent-mojo.html" }
  - { name: "Maven Deploy Plugin — deploy:deploy (altDeploymentRepository)", url: "https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html" }
files:
  - "platform/ledger-parent/pom.xml"
  - "platform/ledger-parent/.mvn/maven.config"
  - "platform/project.json"
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-contract/pom.xml"
  - "apps/ledger-api/.mvn/settings.xml"
  - ".mvn/maven.config"
  - ".mvn/settings.xml"
  - "apps/ledger-api/project.json"
  - "eslint.config.mjs"
  - "README.md"
prereqs: ["46", "10", "39", "35", "09", "08", "03", "02"]
figures: 7
deferred:
  - { what: "a second Java service that inherits the same platform parent", where: "lesson 48" }
---

After lesson 46, Ledger 1.0.0 is released and the code has moved on to `1.1.0-SNAPSHOT`. Its outer POM, `apps/ledger-api/pom.xml`, mixes two kinds of decision. Some belong to this server alone: which modules it is made of, the springdoc version, Guava's list of editions from lesson 09. Others are not really about Ledger's server at all; they are company rules: build for Java 21, use generator 7.27.0, refuse an old Java (lesson 03's enforcer), never install (lesson 46), keep the Spring Boot plugin off unless a module asks (lesson 08). Lesson 48 adds a second Java service, which needs the company rules and none of the server's own choices. This lesson moves the rules into a parent POM of their own, publishes it under edition numbers, makes the server name the edition it builds on, overrides a line of it, and moves to its next edition.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "platform-parent",
  "builtThrough": "47",
  "figure": "47.1",
  "caption": "This lesson adds a box under Maven, beside the stack: the plan Maven reads now has a second author, a shared parent POM fetched from a repository like any jar.",
  "look": "Look at the crimson box under Maven and the arrow into it, `inherits`: the server's POM takes the company's rules from it. The stack itself does not change, and the running server behaves exactly as before. Everything in this lesson changes who writes the plan, and nothing about what the plan says."
}
```

Figure 47.1 is the stack of lessons 00, 02 and 46, with one new box under Maven: the shared parent POM, in crimson. Nothing in the running program changes; the effective POM, the plan Maven really builds from, will turn out to be the same one with a few lines moved. What changes is where those lines are written, who owns them, and how a change to them reaches the server.

## Two services, one set of rules

Start with the problem lesson 48 is about to create. A second Java service, `apps/rates-service`, needs a POM. The quick way is to copy the `<properties>` and the `<build>` section of `apps/ledger-api/pom.xml` into it. That works on the first day. On the ninetieth day someone raises the Java level in one copy, or adds an enforcer rule to the other, and the two services quietly disagree about rules that were meant to be the same. Nobody decided that they should differ; the copies drifted. A rule written in two places is two rules.

Lesson 03 parked "a parent POM of your own, published and shared by several projects" for this lesson; here it is. That lesson already gave the picture for a parent: head office's standard plan, which a branch's own plan builds on, changing only the lines that are special to it. Until now, Ledger's "head office plan" was simply the file one folder up. For several services that is not enough, because a second service does not live one folder up from anything of Ledger's. So head office does what it does with every other standard part: it keeps the plan in the **company warehouse**, the repository of lesson 46, under **edition numbers**. A branch's plan names the edition it builds on, "head office's standard plan, edition 1.1.0", and the contractor fetches exactly that edition. When head office improves the plan, it files a new edition; each branch moves to it when it chooses.

That is all a **shared parent POM** is: a parent with its own coordinates and its own version line, published to a repository and inherited by coordinates, the same way Spring Boot's starter parent has been inherited since lesson 01. Python teams solve the same problem the same way when they publish their shared tool configuration as a versioned package and pin it in every project; nobody copies the file.

:::keyidea A shared parent is a released part, not a folder
A parent that several projects share has its own coordinates, its own version line and its own release. Each project names it by `groupId:artifactId:version`, like a dependency, and Maven fetches it from a repository. Where its source happens to live does not matter to the projects that use it.
:::

Which lines go into the shared parent? The test is the one from above: would the second service need the same line, for the same reason? Here is the sorting for `apps/ledger-api/pom.xml` at the start of this lesson.

| Line in `apps/ledger-api/pom.xml` | Who decides it | Goes to |
|---|---|---|
| `java.version` 21 | the company | the shared parent |
| `openapi-generator.version` 7.27.0 | the company (every service generates code from a contract, lesson 48) | the shared parent |
| `maven.install.skip` true | the company (lesson 46's rule) | the shared parent |
| the Spring Boot plugin skipped by default | the company (lesson 08's rule) | the shared parent |
| the enforcer execution `enforce-java` | the company (lesson 03's rule) | the shared parent |
| `<modules>`, management of `ledger-core` and `ledger-contract` | this server | stays |
| `springdoc.version`, Guava's BOM | this server | stays |

The left half of the table becomes `dev.ledger-platform:ledger-parent`. The right half stays where it is.

## Where the parent lives

At a company, the shared parent has its own git repository, separate from every service, usually owned by a small platform team. Its build ends with lesson 46's `deploy`, which hands the POM to the company warehouse, a repository manager such as Nexus or Artifactory. Services never see the parent's source. They see only what is in the warehouse.

This course has one workspace and no warehouse server, so two folders play those parts:

- **`platform/ledger-parent/`** plays the parent's own repository: one `pom.xml`, built by itself.
- **`platform/repo/`** plays the company warehouse: a plain folder laid out exactly as a remote repository is, folders named after coordinates. It is committed to git so the checks and your future self can see what was published.

What is simulated is only the transport. Lesson 46 already showed that a `file:` address is a valid repository and that deploying to a folder is the same `deploy` as deploying to a server. What is identical is everything this lesson teaches: the parent is not a module of any service, it is published with `deploy`, services resolve it from a repository by coordinates, and the rules for bumping and overriding it are exactly what you will meet at work.

```diagram
{
  "figure": "47.2",
  "type": "boxes",
  "width": 520,
  "caption": "The platform parent is built and published on its own, and every service gets it from the repository by coordinates, never from the parent's source folder.",
  "look": "Look at what has no arrow: nothing joins platform/ledger-parent to apps/ledger-api. The only way into a service is through the warehouse, platform/repo.",
  "legend": [
    { "role": "build", "label": "the parent's source" },
    { "role": "infra", "label": "the repository (warehouse)" },
    { "role": "backend", "label": "a service" },
    { "box": "dashed", "label": "lesson 48" }
  ],
  "nodes": [
    { "id": "src", "label": "platform/ledger-parent", "sub": "pom.xml, its own version", "role": "build", "mono": true, "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "repo", "label": "platform/repo", "sub": "plays Nexus or Artifactory", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 130, "w": 200, "h": 44 },
    { "id": "api", "label": "apps/ledger-api", "sub": "parent ledger-parent:1.1.0", "role": "backend", "mono": true, "x": 330, "y": 60, "w": 190, "h": 44 },
    { "id": "rates", "label": "apps/rates-service", "sub": "same parent", "role": "backend", "mono": true, "dashed": true, "x": 330, "y": 190, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "src", "to": "repo", "label": "deploy", "step": 1 },
    { "from": "repo", "to": "api", "label": "resolve 1.1.0", "step": 2 },
    { "from": "repo", "to": "rates", "label": "resolve", "style": "dashed" }
  ]
}
```

### What the parent's POM says

Read the parent in the three bands of lesson 02 (excerpt; the whole file is given in Your task):

```xml platform/ledger-parent/pom.xml (excerpt, as first released)
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.1.2</version>
    <relativePath/>
  </parent>

  <groupId>dev.ledger-platform</groupId>
  <artifactId>ledger-parent</artifactId>
  <version>1.0.0</version>
  <packaging>pom</packaging>

  <properties>
    <java.version>21</java.version>
    <openapi-generator.version>7.27.0</openapi-generator.version>
    <maven.install.skip>true</maven.install.skip>
  </properties>
```

The `<parent>` block says this plan itself builds on Spring Boot's starter parent. So the chain is not cut: everything Boot provides (the 1,900 managed versions of lesson 09, the plugin settings of lesson 03) still flows to the services, now through one more POM.

The middle band says who it is. The groupId is `dev.ledger-platform`, not `dev.ledger`. That is deliberate: lessons 08 and 46 promised that `~/.m2/repository/dev/ledger/` never holds a Ledger module, and the parent will be cached on your shelf like any part fetched from a warehouse. A groupId of its own keeps it in a different folder, so the promise keeps its exact meaning.

The version is a release, `1.0.0`, with no `-SNAPSHOT`; why that matters is the subject of the section on bumping. `<packaging>pom</packaging>` is lesson 03's "this project only holds settings for others": it builds no jar.

The last band is the left half of the table. Below the excerpt, the file has a `<build>` section with the same three plugin entries the server's POM had: the Spring Boot plugin's `<skip>true</skip>` and the generator's version under `<pluginManagement>`, and the enforcer execution under `<plugins>`. Lesson 03's distinction decides which goes where. The enforcer must run in every service, so it is booked (`<plugins>`); the Boot plugin and the generator are only described (`<pluginManagement>`), for whichever module names them. The parent has no `<modules>` section: it is a plan for others to build on, not a building with sections.

## Publishing: deploy hands one file to the warehouse

The parent is published with lesson 46's `deploy`, run in its own folder. It borrows the server's wrapper, because the parent has no `mvnw` of its own:

```terminal
$ cd platform/ledger-parent
$ ../../apps/ledger-api/mvnw -B deploy -DaltDeploymentRepository=ledger-platform::file:../repo
[INFO] Building Ledger platform parent 1.0.0
[INFO] --- enforcer:3.6.3:enforce (enforce-java) @ ledger-parent ---
[INFO] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion passed
[INFO] --- install:3.1.4:install (default-install) @ ledger-parent ---
[INFO] Skipping artifact installation
[INFO] --- deploy:3.1.4:deploy (default-deploy) @ ledger-parent ---
[INFO] Using alternate deployment repository ledger-platform::file:../repo
[INFO] BUILD SUCCESS
```

You read the command in lesson 46: deliver to a warehouse given on the command line, here the folder `platform/repo`, under the id `ledger-platform`. Two lines of the log are worth a look. The enforcer ran on the parent itself, because a POM's own `<plugins>` apply to its own build too. And `Skipping artifact installation` is the parent obeying its own `maven.install.skip`.

What arrived in the warehouse:

```terminal
$ find ../repo -type f
../repo/dev/ledger-platform/ledger-parent/maven-metadata.xml          (+ .md5, .sha1)
../repo/dev/ledger-platform/ledger-parent/1.0.0/ledger-parent-1.0.0.pom (+ .md5, .sha1)
```

A `pom`-packaged project deploys exactly one file, its POM, copied byte for byte, in the folder its coordinates name. Beside the version folders sits `maven-metadata.xml`, the warehouse's index for this part: it lists the published versions and names the newest release. That index is what will later let Maven answer "is there a newer edition?".

## The service names its edition

Now the server's POM changes its parent. Spring Boot's starter parent is replaced by the platform parent, and every line the parent now provides is deleted:

```xml apps/ledger-api/pom.xml (excerpt: the parent block, as first adopted)
  <!-- The parent is the PLATFORM parent, named by coordinates and version. <relativePath/> is empty on purpose:
       Maven must not look for it on disk; it resolves the parent's POM from a repository
       (declared in .mvn/settings.xml), exactly as it resolves spring-boot-starter-parent from Central.
       Chain: this POM → ledger-parent → spring-boot-starter-parent → spring-boot-dependencies. -->
  <parent>
    <groupId>dev.ledger-platform</groupId>
    <artifactId>ledger-parent</artifactId>
    <version>1.0.0</version>
    <relativePath/>
  </parent>
```

(The answer key's file says `1.1.0` here: that is the bump at the end of this lesson. You start on `1.0.0`.)

Lesson 03 explained the empty `<relativePath/>`: "do not look on disk at all; this parent only ever comes from a repository". It mattered little for Spring Boot's parent, because no POM sat one folder up from `apps/ledger-api`. Here it states the rule of this lesson: even though the parent's source is in the same workspace, the server must not use it. It must use what was published, exactly as a service in a different git repository would.

### How Maven finds the parent

Lesson 46 gave the order in which Maven looks for any part: your own shelf first, then each remote repository the build knows about. A parent is no different. For `dev.ledger-platform:ledger-parent:1.0.0` the search goes:

| Try | Where | On the first build |
|---|---|---|
| 1 | the shelf, `~/.m2/repository/dev/ledger-platform/ledger-parent/1.0.0/` | nothing there yet |
| 2 | the remote repository `ledger-platform`, `platform/repo` | found: copied to the shelf |
| 3 | Maven Central (through lesson 46's mirror) | not asked: found already |

Try 2 is new. Out of the box, Maven knows only one remote repository, Central, and Central has never heard of `dev.ledger-platform`. Someone has to tell Maven that the company warehouse exists.

```diagram
{
  "figure": "47.3",
  "type": "boxes",
  "width": 520,
  "caption": "With an empty relativePath Maven looks for the parent on your shelf, then in the remote repositories that settings declare; the parent's source folder is never consulted.",
  "look": "Look at step 2: the miss goes to the ledger-platform repository, which exists for this build only because the settings file declares it. Without that declaration the search would end at Central, which has never heard of the parent.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "where parts are kept" },
    { "line": "dashed", "label": "never consulted" }
  ],
  "nodes": [
    { "id": "src", "label": "platform/ledger-parent", "sub": "the source", "role": "neutral", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 240, "h": 44 },
    { "id": "local", "label": "~/.m2/repository", "sub": "your shelf: asked first", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 240, "h": 44 },
    { "id": "plat", "label": "ledger-platform", "sub": "file:../../platform/repo", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 240, "w": 240, "h": 44 },
    { "id": "mvn", "label": "Maven reads <parent>", "sub": "ledger-parent:1.0.0", "role": "build", "x": 370, "y": 110, "w": 150, "h": 44 }
  ],
  "edges": [
    { "from": "mvn", "to": "src", "label": "skipped", "style": "dashed" },
    { "from": "mvn", "to": "local", "label": "look", "step": 1 },
    { "from": "local", "to": "plat", "label": "miss", "step": 2 },
    { "from": "plat", "to": "mvn", "label": "found, cached", "step": 3 }
  ]
}
```

### The warehouse is declared in settings

Lesson 46 set the rule for this kind of fact: where a warehouse is, and how to get into it, describes the machine and the network, not the project, so it goes in the settings file, the card pinned in the stockroom. Ledger's project settings file, `apps/ledger-api/.mvn/settings.xml`, gets one more block after the mirror:

```xml apps/ledger-api/.mvn/settings.xml (excerpt: after </mirrors>)
  <profiles>
    <profile>
      <id>ledger-platform</id>
      <repositories>
        <repository>
          <id>ledger-platform</id>
          <name>Ledger platform repository</name>
          <url>file:../../platform/repo</url>
          <releases><enabled>true</enabled></releases>
          <snapshots><enabled>true</enabled></snapshots>
        </repository>
      </repositories>
    </profile>
  </profiles>
  <activeProfiles>
    <activeProfile>ledger-platform</activeProfile>
  </activeProfiles>
```

Read it as two statements. The inner one, `<repository>`, says "there is a warehouse with the id `ledger-platform` at this address, and it may hold releases and drafts". The outer one is a wrapper that settings require. A settings file cannot list a repository on its own; it can only list one inside a **profile**, a named bundle of settings that is off unless something switches it on. `<activeProfiles>` switches this one on for every build. You will meet the word profile for a different thing in Spring (lesson 06) and in POMs (lesson 45); here it only means "a named group of settings". The other options a profile can carry are lookup.

The `<id>` of a repository is its name in logs and error messages, and it is the key for credentials, as the section on locked warehouses shows. The `<url>` is relative, and lesson 46's trap applies: it is read from the folder Maven was started in, `apps/ledger-api`, two levels below the workspace.

Could the POM declare the repository instead? On Maven 3.9.15 it can: with the profile removed and the same `<repository>` written into the server's POM, a build with an empty shelf still found the parent. But then the warehouse's address would be written into every service's POM, and moving the warehouse would mean editing every service. Settings are the right home, for lesson 46's reason.

### Two more `.mvn` folders, both forced by real failures

Two Maven runs do not start in `apps/ledger-api`, and both broke when we first built this lesson.

The first is Nx. Lesson 39's `@nx/maven` plugin runs Maven at the **workspace root** to read every POM, and from there `apps/ledger-api/.mvn/settings.xml` is invisible.

On a machine whose shelf already held the parent, every `nx` command worked. On a machine whose shelf did not, every `nx` command failed while reading the POMs. So the workspace root gets the same two files the server has: `.mvn/maven.config` with the `-s` line, and `.mvn/settings.xml` with the same repository at the address seen from the root, `file:platform/repo`.

The second is the parent's own build. Maven looks for a `.mvn` folder in the folder it was started in, and if there is none, in each folder above it. Started in `platform/ledger-parent`, it walked up to the root's new `.mvn`, read its `-s .mvn/settings.xml`, looked for that file relative to where it started, and stopped:

```text
[ERROR] The specified user settings file does not exist: …/platform/ledger-parent/.mvn/settings.xml
```

The fix is a `.mvn` folder of the parent's own, which ends the upward search. It holds one harmless line, `--no-transfer-progress`; its real job is to exist. The general rule: every Maven project that is built on its own carries its own `.mvn`. Lesson 48's service gets one too.

:::trap A cached parent is not a resolvable parent
Once any build has fetched `ledger-parent-1.0.0.pom` onto your shelf, every later build finds it at try 1 and never asks the warehouse. A broken or missing repository declaration is then invisible on your machine and fails on the first clean machine, a new teammate's laptop or CI. That is how the Nx failure above hid: the builder's shelf already held the parent. It is lesson 10's "works on my machine", one level up the chain. To test a declaration honestly, build with an empty shelf, as the next exercise does.
:::

:::yourturn The profile that was not there
Commit first. Delete the `<profiles>` and `<activeProfiles>` sections from `apps/ledger-api/.mvn/settings.xml`, and run, in `apps/ledger-api`, `./mvnw -q validate -Dmaven.repo.local=/tmp/m2-empty` (the option makes Maven use an empty folder as its shelf; it will download Spring Boot's POMs into it). (a) Predict the first `[FATAL]` line. (b) Which repository does it name, and why only that one? (c) Why does the same command without the `-D` option succeed?
---
(a) `[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:1.1.0-SNAPSHOT: The following artifacts could not be resolved: dev.ledger-platform:ledger-parent:pom:1.0.0 (absent): Could not find artifact dev.ledger-platform:ledger-parent:pom:1.0.0 in ledger-central-mirror (https://repo.maven.apache.org/maven2) and 'parent.relativePath' points at no local POM @ line 11, column 11`. (When we ran it the version in the message was the one in our POM; yours names the one in yours.) (b) Only `ledger-central-mirror`, lesson 46's mirror standing in for Central: without the profile, Central is the only remote repository the build knows. (c) Your real shelf, `~/.m2`, already holds the parent from earlier builds, so try 1 succeeds and no warehouse is asked: the trap above. Revert with `git checkout -- apps/ledger-api/.mvn/settings.xml` and delete `/tmp/m2-empty`.
:::

### Did moving the rules change anything?

Lines were deleted from the server's POM and written into a POM in a warehouse. The promise was that the plan Maven builds from stays the same. Lesson 03's effective POM lets you check that promise instead of trusting it.

:::worked The same plan, written in a different place
Write the server's effective POM before the change (Spring Boot's parent, all rules in `apps/ledger-api/pom.xml`) and after it (platform parent 1.0.0), and compare the two files. What differs?

**Solution.** In `apps/ledger-api`, `./mvnw -q -N help:effective-pom -Doutput=…` once on each state (lesson 03's command; `-N` keeps it on the outer POM), then `diff`. Both files are about 10,470 lines. The whole difference, from our run:

| Difference | Before | After | Meaning |
|---|---|---|---|
| the parent line | `spring-boot-starter-parent` 4.1.2 | `ledger-parent` 1.0.0 | the change itself |
| a new `<pluginManagement>` entry | none | `openapi-generator-maven-plugin` `<version>7.27.0</version>` | the generator's version is now decided once, in the parent, instead of in `ledger-contract` |
| two inherited `<url>` lines | `…/spring-boot/ledger-api` | `…/spring-boot/ledger-parent/ledger-api` | Maven appends each child's artifactId to an inherited URL; harmless |

Look at what is not in the table. `java.version`, `maven.install.skip`, the Boot plugin's `<skip>`, the enforcer execution: all identical, line for line. They moved from one POM to another and arrived in the same effective POM. That is the whole idea of inheritance, proved on Ledger.
:::

## Who decided this line?

The chain is now one POM longer than lesson 03 drew it. Read it from the bottom, as Maven does:

```diagram
{
  "figure": "47.4",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "caption": "Above the server's own POM, Ledger's modules now inherit through three published POMs and Maven's built-in one, and only the bottom two levels are files in the server's folder.",
  "look": "Look at the crimson box: it is the only POM in the chain that Ledger's company writes and publishes. The two above it come from Central, the two below it are on disk.",
  "legend": [
    { "role": "build", "label": "resolved from a repository" },
    { "role": "backend", "label": "on disk, in the reactor" },
    { "box": "dashed", "label": "built into Maven" }
  ],
  "root": { "label": "Super POM", "sub": "built into Maven", "role": "build", "dashed": true, "children": [
    { "label": "spring-boot-dependencies", "sub": "4.1.2 · Central · versions", "role": "build", "mono": true, "children": [
      { "label": "spring-boot-starter-parent", "sub": "4.1.2 · Central · plugin settings", "role": "build", "mono": true, "children": [
        { "label": "ledger-parent", "sub": "1.1.0 · platform/repo · company rules", "role": "build", "mono": true, "accent": true, "children": [
          { "label": "ledger-api", "sub": "disk · modules, springdoc, Guava BOM", "role": "backend", "mono": true, "children": [
            { "label": "ledger-contract", "role": "backend", "mono": true },
            { "label": "ledger-core", "role": "backend", "mono": true },
            { "label": "ledger-app", "role": "backend", "mono": true }
          ] }
        ] }
      ] }
    ] }
  ] }
}
```

With five authors for one plan, the everyday question becomes "which of them wrote this line?". You will ask it when a build does something nobody in your team remembers asking for, and an assistant will often guess wrong, because the answer is in files that are not in your repository.

Maven answers it for you. The effective-POM command of lesson 03 takes one more option, `-Dverbose`, and then writes beside every line a comment naming the POM and the line number it came from. Treat the whole command as "show me the plan, with its authors"; you will search its output, never read it.

:::worked Who wrote each value
After this lesson, run in `apps/ledger-api`: `./mvnw -B -N help:effective-pom -Dverbose -Doutput=target/eff.xml`, then search `target/eff.xml` for five properties. Which POM set each one?

**Solution.** Our run (10,484 lines) printed, for example, `<java.version>21</java.version>  <!-- dev.ledger-platform:ledger-parent:1.1.0, line 27 -->`. The five:

| Effective line | Written in | Line |
|---|---|---|
| `java.version` 21 | `ledger-parent:1.1.0` | 27 |
| `maven.compiler.release` 21 | `spring-boot-starter-parent:4.1.2` | 16 |
| `maven.install.skip` true | `ledger-parent:1.1.0` | 32 |
| `springdoc.version` 3.2.0 | `ledger-api:1.1.0-SNAPSHOT` | 30 |
| `commons-lang3.version` 3.20.0 | `spring-boot-dependencies:4.1.2` | 46 |

Look at the second row. Lesson 03 showed that the starter parent writes the compiler's setting as `${java.version}`, a reference filled in after the merge. It still does; only the POM that supplies the number has changed. Two POMs from two organisations cooperate on one value, and the comment names the one that wrote the line, not the one that wrote the number in it.
:::

That gives a method you can hand to anyone, including an assistant: **to find who decided a setting, write the verbose effective POM, search for the setting, and read the comment.** The comment gives coordinates and a line number. If the coordinates are your own POM, edit it; if they are the platform parent, the change is the platform team's (or yours, through an override, next section); if they are Spring Boot's, you override or you live with it.

:::yourturn Three more authors
Use the same file. (a) Which POM writes the `<skip>true</skip>` of the Spring Boot plugin? (b) Which writes the enforcer's `<version>[21,)</version>`? (c) `ledger-app` runs the Boot plugin, so its effective POM must say `<skip>false</skip>`. Which command would show you who wrote that, and what would the comment name?
---
(a) `ledger-parent:1.1.0`, line 44, inside `<pluginManagement>`: lesson 08's rule that a module is a library unless it says otherwise, now a company rule. (b) `ledger-parent:1.1.0`, line 78, inside the `enforce-java` execution. (c) The same command for the module: `./mvnw -B -pl ledger-app help:effective-pom -Dverbose -Doutput=target/eff-app.xml` (without `-N`, which means "the outer POM only"). Ours named `dev.ledger:ledger-app:1.1.0-SNAPSHOT, line 152`, the module's own POM, while the `<skip>true</skip>` it beat is still listed under `<pluginManagement>` with `ledger-parent`'s name: the lowest POM won, which is the next section's rule.
:::

## Overriding one line

A service will sometimes need to differ from the company plan in one line: a library edition the platform has not moved to yet, a rule one module cannot meet today. You do not copy the plan for that. You override the line, in the lowest POM that needs it, and lesson 03's rule decides: **the lower POM wins**. The dependency guide puts it as "the current POM's declaration takes precedence over its parent's declaration".

There are four kinds of line you will override, and each is overridden in its own way.

- **A version on Spring Boot's list, through its property.** Lesson 09 showed that `spring-boot-dependencies` writes each edition as a property, `<commons-lang3.version>3.20.0</commons-lang3.version>`, and uses it in the list. A child that declares the same property with another value wins, and the list uses the child's value. This is the override lesson 09 parked: one line in `<properties>`, no change to any dependency.
- **A managed version, directly.** A `<dependencyManagement>` entry in the child for the same artifact beats the one it inherits. We added `commons-lang3` 3.18.0 to the server's `<dependencyManagement>`, and `ledger-app` resolved `commons-lang3:jar:3.18.0`.
- **A plugin setting.** Plugin configuration is merged setting by setting, the child winning. You have relied on this since lesson 08: `ledger-app`'s `<skip>false</skip>` beats the `<skip>true</skip>` it inherits, which now comes from the platform parent.
- **An inherited booking.** A plugin execution is matched by its `<id>`. A child that declares an execution with the same id, `enforce-java`, merges into the inherited one, and can for example move it to the phase `none`, which unbooks it.

The first kind is the one you will use most, and it has a catch that surprises nearly everyone.

### An override works only for the POM that builds

Take the carried example of this lesson. `ledger-core` declares `commons-text` 1.15.0 (lesson 09), which needs `commons-lang3`, whose edition Spring Boot's list fixes at 3.20.0. That jar ends up inside the runnable jar that `ledger-app` builds. Suppose a security notice tells you to try 3.19.0 instead, and you add the property to the module that uses the library, `ledger-core/pom.xml`.

```diagram
{
  "figure": "47.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A version property overrides the list only in the POM that declares it and in that POM's children, so an override in ledger-core never reaches the jar that ledger-app builds.",
  "look": "Look at ledger-app in (b): still 3.20.0, although the module it gets commons-lang3 through now says 3.19.0. Only (c), with the property one level higher, changes what ships.",
  "legend": [
    { "role": "build", "label": "where the version is set" },
    { "role": "backend", "label": "what each module resolves" }
  ],
  "panels": [
    { "title": "(a) as built: Spring Boot's list decides", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "spring-boot-dependencies", "sub": "commons-lang3.version 3.20.0", "role": "build", "mono": true, "x": 0, "y": 20, "w": 230, "h": 44 },
        { "id": "core", "label": "ledger-core", "sub": "3.20.0", "role": "backend", "mono": true, "x": 330, "y": 0, "w": 190, "h": 40 },
        { "id": "app", "label": "ledger-app", "sub": "3.20.0", "role": "backend", "mono": true, "x": 330, "y": 60, "w": 190, "h": 40 }
      ],
      "edges": [ { "from": "src", "to": "core" }, { "from": "src", "to": "app" } ] } },
    { "title": "(b) property in ledger-core/pom.xml", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "spring-boot-dependencies", "sub": "commons-lang3.version 3.20.0", "role": "build", "mono": true, "x": 0, "y": 20, "w": 230, "h": 44 },
        { "id": "core", "label": "ledger-core", "sub": "own property: 3.19.0", "role": "backend", "mono": true, "x": 330, "y": 0, "w": 190, "h": 40 },
        { "id": "app", "label": "ledger-app", "sub": "3.20.0, and it ships", "role": "backend", "mono": true, "accent": true, "x": 330, "y": 60, "w": 190, "h": 40 }
      ],
      "edges": [ { "from": "src", "to": "app" } ] } },
    { "title": "(c) property in apps/ledger-api/pom.xml", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "ledger-api", "sub": "commons-lang3.version 3.19.0", "role": "build", "mono": true, "accent": true, "x": 0, "y": 20, "w": 230, "h": 44 },
        { "id": "core", "label": "ledger-core", "sub": "3.19.0", "role": "backend", "mono": true, "x": 330, "y": 0, "w": 190, "h": 40 },
        { "id": "app", "label": "ledger-app", "sub": "3.19.0", "role": "backend", "mono": true, "x": 330, "y": 60, "w": 190, "h": 40 }
      ],
      "edges": [ { "from": "src", "to": "core" }, { "from": "src", "to": "app" } ] } }
  ]
}
```

:::worked The override that stops at the door
Add `<commons-lang3.version>3.19.0</commons-lang3.version>` to the `<properties>` of `ledger-core/pom.xml` only, and print the dependency tree of `ledger-app` and the modules it needs, filtered to that one library: `./mvnw -pl ledger-app -am dependency:tree -Dincludes=org.apache.commons:commons-lang3`. What does each module resolve, and which edition ships?

**Solution.** The tree prints one block per module. Ours:

| Module | Whose effective POM decides | Resolved |
|---|---|---|
| `ledger-core` | its own: the property is there | `commons-lang3:jar:3.19.0` |
| `ledger-app` | its own: inherits from `ledger-api`, not from `ledger-core` | `commons-lang3:jar:3.20.0` |

`ledger-app` builds the runnable jar, so 3.20.0 ships. The reason is in Figure 47.4: `ledger-core` is a *dependency* of `ledger-app`, not its parent. When Maven works out `ledger-app`'s tree, it applies `ledger-app`'s own list of editions to everything in it, however deep, and lesson 09's rule says the list beats whatever a dependency asked for. `ledger-core`'s property is part of `ledger-core`'s plan only; it governed `ledger-core`'s own compile and tests, and nothing downstream. With the property in `apps/ledger-api/pom.xml` instead, both modules printed 3.19.0, and the verbose effective POM named its author: `dev.ledger:ledger-api:1.1.0-SNAPSHOT, line 31`. Revert the edit.
:::

:::trap An override in ledger-core is not an override for ledger-app
A version set in a library module changes that module's own build and tests and nothing that uses it. To change what ships, set it in a POM that `ledger-app` inherits from (the server's outer POM, or the platform parent for every service), or in `ledger-app` itself. When an assistant "fixes" a vulnerable library by adding a version where the library is used, check which module builds the jar.
:::

Some things cannot be overridden at all. A child cannot remove a plugin or a dependency it inherits; it can only make it harmless (unbook an execution, skip a plugin, give a dependency a narrower scope or exclude it). And a child cannot change its parent's parent: if the platform parent builds on Spring Boot 4.1.2, the server builds on Spring Boot 4.1.2, unless it overrides individual editions. How two plugin configurations are merged in unusual cases, for example whether a child's list replaces or extends a parent's list, is controlled by attributes you will look up when you need them (`combine.children`, `combine.self` in the POM reference).

:::yourturn Switch the rule off in one module
Commit first. In `ledger-core/pom.xml`, inside `<build><plugins>`, add a `maven-enforcer-plugin` with one execution whose `<id>` is `enforce-java` and whose `<phase>` is `none`. (a) Predict what `./mvnw -B -pl ledger-core validate` prints about the enforcer. (b) What happens if you write `<id>enforce-jdk</id>` instead? (c) Why is a platform team usually unhappy to see this?
---
(a) Nothing at all. Before the change the log had `--- enforcer:3.6.3:enforce (enforce-java) @ ledger-core ---` and the rules' `passed` lines; after it there is no enforcer line, and `BUILD SUCCESS`. The child's execution has the inherited id, so the two merge, and the child's phase, `none`, wins. (b) A second, empty execution is added beside the inherited one, which still runs: the id is the only thing that matches an execution to the one it overrides. (c) The rule exists so every service builds on the same Java and Maven; a silent opt-out in one module is exactly the drift the shared parent was created to end. Overrides are legitimate, and they belong in review, with a reason in a comment. Revert with `git checkout -- apps/ledger-api/ledger-core/pom.xml`.
:::

## Bumping: a change to the parent is a new edition

The platform team now wants two improvements. Lesson 46 made `.mvn/maven.config` read one argument per line, which only Maven 3.9 does, so the enforcer should also refuse a Maven older than 3.9. And the versions plugin should stop leaving backup copies of POMs behind (lesson 46's `-DgenerateBackupPoms=false`, which everyone forgets). Both are a few lines in the parent. How do those lines reach the server?

Not by editing `1.0.0`. Lesson 46 drew the line between a draft and a signed edition: a release is written once and never changes, and every machine that fetched it keeps its copy on the shelf forever, without asking again. If the platform team edited the published `1.0.0` in place, machines that had fetched it would keep the old content and fresh machines would get the new one: one edition number, two different plans, and no way to tell from the POM which one a build used. So the rule is: **every change to the parent is a new version**, here `1.1.0`.

A bump is then two separate events, done by two different people.

```diagram
{
  "figure": "47.6",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A parent bump is two separate events: the platform team publishes a new edition, and each service decides when to name it.",
  "look": "Look at ledger-api in (b): nothing about it changed. Publishing 1.1.0 affects no service at all until that service's own POM says 1.1.0, in (c).",
  "legend": [
    { "role": "build", "label": "the parent's source" },
    { "role": "infra", "label": "the repository" },
    { "role": "backend", "label": "a service" }
  ],
  "panels": [
    { "title": "(a) 1.0.0 published and used", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "ledger-parent", "sub": "source at 1.0.0", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "repo", "label": "platform/repo", "sub": "1.0.0", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 180, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "<parent> 1.0.0", "role": "backend", "mono": true, "x": 330, "y": 110, "w": 190, "h": 44 }
      ],
      "edges": [ { "from": "src", "to": "repo", "label": "deploy" }, { "from": "repo", "to": "api", "label": "resolves 1.0.0" } ] } },
    { "title": "(b) platform: versions:set 1.1.0, edit, deploy", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "ledger-parent", "sub": "source at 1.1.0", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "repo", "label": "platform/repo", "sub": "1.0.0 · 1.1.0", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 110, "w": 180, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "<parent> 1.0.0", "role": "backend", "mono": true, "x": 330, "y": 110, "w": 190, "h": 44 }
      ],
      "edges": [ { "from": "src", "to": "repo", "label": "deploy" }, { "from": "repo", "to": "api", "label": "resolves 1.0.0" } ] } },
    { "title": "(c) service: versions:update-parent", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "ledger-parent", "sub": "source at 1.1.0", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "repo", "label": "platform/repo", "sub": "1.0.0 · 1.1.0", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 180, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "<parent> 1.1.0", "role": "backend", "mono": true, "accent": true, "x": 330, "y": 110, "w": 190, "h": 44 }
      ],
      "edges": [ { "from": "src", "to": "repo", "label": "deploy" }, { "from": "repo", "to": "api", "label": "resolves 1.1.0" } ] } }
  ]
}
```

### The platform side: publish 1.1.0

In `platform/ledger-parent`, the version line is changed with lesson 46's versions plugin, then the two improvements are added, then the parent is deployed again:

```terminal
$ ../../apps/ledger-api/mvnw -B versions:set -DnewVersion=1.1.0 -DgenerateBackupPoms=false
[INFO] Processing change of dev.ledger-platform:ledger-parent:1.0.0 -> 1.1.0
[INFO] BUILD SUCCESS
$ # … add the two blocks (Your task, step 7) …
$ ../../apps/ledger-api/mvnw -B deploy -DaltDeploymentRepository=ledger-platform::file:../repo
[INFO] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion passed
[INFO] Rule 1: org.apache.maven.enforcer.rules.version.RequireMavenVersion passed
[INFO] BUILD SUCCESS
```

The warehouse now holds both editions side by side, and its index says which is newest:

```xml platform/repo/dev/ledger-platform/ledger-parent/maven-metadata.xml (excerpt)
    <release>1.1.0</release>
    <versions>
      <version>1.0.0</version>
      <version>1.1.0</version>
    </versions>
```

The `1.0.0` folder was not touched. A service that names `1.0.0` builds exactly as it did yesterday, which is the point.

### The service side: find it, predict it, adopt it

The server's team learns about the new edition from the index, through the versions plugin. The `-N` option keeps the command on the outer POM, the only POM in the server whose parent is `ledger-parent` (the modules' parent is `ledger-api`):

```terminal
$ ./mvnw -B -N versions:display-parent-updates
[INFO] The parent project has a newer version:
[INFO]   dev.ledger-platform:ledger-parent .................. 1.0.0 -> 1.1.0
```

Before adopting an edition, a careful team asks what it will change. The honest answer is not in the parent's release notes; it is in the effective POM. Write it before and after, and compare.

:::worked What does 1.1.0 change for the server?
With `<version>1.0.0</version>` and then `<version>1.1.0</version>` in the server's `<parent>`, write the effective POM each time (`./mvnw -q -N help:effective-pom -Doutput=…`) and `diff` the two files. Predict the difference first.

**Solution.** The complete diff, from our run (10,478 lines before, 10,484 after):

```diff
-    <version>1.0.0</version>
+    <version>1.1.0</version>
…
+          <configuration>
+            <generateBackupPoms>false</generateBackupPoms>
+          </configuration>
…
+                <requireMavenVersion>
+                  <version>[3.9,)</version>
+                </requireMavenVersion>
```

Three changes and nothing else: the parent line, the versions plugin's new default, and the new enforcer rule. Every library edition, every other plugin setting, the Java level: unchanged. A bump whose diff is this small is safe to adopt; a bump whose diff shows hundreds of changed library editions (a new Spring Boot underneath, for example) is a real upgrade and deserves a full test run and a careful read.
:::

Adopting is one command, which rewrites the version line of the `<parent>` block:

```terminal
$ ./mvnw -B -N versions:update-parent -DgenerateBackupPoms=false
[INFO] BUILD SUCCESS
$ git diff --stat
 apps/ledger-api/pom.xml | 2 +-
```

The documentation describes the goal in one sentence: it "Sets the parent version to the latest parent version". Notice the option at the end. When we ran the command without it, a `pom.xml.versionsBackup` file appeared beside the POM, because at that moment the server still built on `1.0.0`, which does not yet set the plugin's default. From now on the parent supplies it, and the option is no longer needed: the first visible effect of the bump.

The second effect shows in any module, even one that never mentions the enforcer:

```terminal
$ ./mvnw -B -pl ledger-core validate
[INFO] --- enforcer:3.6.3:enforce (enforce-java) @ ledger-core ---
[INFO] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion passed
[INFO] Rule 1: org.apache.maven.enforcer.rules.version.RequireMavenVersion passed
```

A line changed in a POM in the warehouse, one version line changed in the server, and a new rule runs in every module.

:::keyidea A change to the parent is a new version, adopted by choice
Once an edition is published, its content is fixed; any change to the parent is a new version. Publishing a new edition changes no service. Each service adopts it by changing one line, its `<parent>` version, after looking at what the effective POM will gain. The check `parent-shape` makes the first half mechanical: the published POM of the source's version must be byte for byte the source file, so editing the parent without a new version fails.
:::

What if a service names an edition nobody published? We set `<version>1.2.0</version>` with only 1.0.0 and 1.1.0 in the warehouse:

```text
[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:1.1.0-SNAPSHOT: The following artifacts could not be resolved: dev.ledger-platform:ledger-parent:pom:1.2.0 (absent): Could not find artifact dev.ledger-platform:ledger-parent:pom:1.2.0 in ledger-platform (file:../../platform/repo) and 'parent.relativePath' points at no local POM @ line 11, column 11
[ERROR] The build could not read 1 project -> [Help 1]
```

Read it with lesson 10's method, from the first line that names a cause. It names the part (`ledger-parent:pom:1.2.0`), the warehouse it looked in (`ledger-platform`, at its address), and the line of your POM that asked (line 11). Nothing was compiled: without its parent, Maven cannot even assemble the plan.

:::worked The release that was published twice
What actually happens when someone breaks the rule? In a scratch copy we released 1.3.0, built the server on it, then changed the parent's `java.version` to 25 and deployed it again as 1.3.0. Which value does the server see?

**Solution.** We read the verbose effective POM after each step.

| Moment | the warehouse's 1.3.0 says | this machine's shelf says | effective `java.version` |
|---|---|---|---|
| first deploy, first build | 21 | 21 | 21 |
| second deploy of 1.3.0 | 25 | 21 | 21 |
| same build with `-U` | 25 | 21 | 21 |

Lesson 46's `-U` forces a check of drafts and of remembered misses; a release already on the shelf is neither, so it is never fetched again. A colleague whose shelf did not have 1.3.0 yet got 25. The second deploy said `BUILD SUCCESS`: a folder warehouse refuses nothing (lesson 46's trap), while real repository managers normally refuse to overwrite a release. The fix is always the same: release 1.3.1.
:::

:::yourturn Two editions ahead
The warehouse holds 1.1.0, 1.2.0 and 1.3.0, and the server is on 1.1.0. (a) What does `versions:display-parent-updates` print? (b) What does `versions:update-parent` write? (c) The team wants exactly 1.2.0, because 1.3.0 is not tested yet. What is the simplest way?
---
(a) `dev.ledger-platform:ledger-parent .................. 1.1.0 -> 1.3.0`, which is what our scratch copy printed: the goal reports the newest edition, not the next one. (b) `<version>1.3.0</version>`, and no backup file, because 1.1.0 already sets the plugin's default. (c) Edit the one line by hand to `1.2.0`: it is a version in a POM, nothing more, and the next build fetches that edition. The goal also has options for choosing a version; they are lookup.
:::

## A parent that is still a draft: SNAPSHOT

Everything so far used releases. A parent can also be a SNAPSHOT, lesson 03's draft on the drafting table, and there is a real use for it: while the platform team works on 1.2.0, one service may want to try the draft before it is signed. Lesson 46 showed what a warehouse does with drafts: each deploy stores a new timestamped file, and the name `1.2.0-SNAPSHOT` means "the newest of them". It also showed the other half: a build checks for a newer draft at most once a day unless you pass `-U`.

For a parent, that second half is the dangerous one, because a parent decides things for the whole build. We tried it in a scratch copy, with two different shelves standing for two machines.

:::worked A draft parent changes under you
The platform side deploys `ledger-parent:1.2.0-SNAPSHOT` three times, changing `java.version` each time. The server names `1.2.0-SNAPSHOT` and builds after each deploy. What Java level does the server's plan say?

**Solution.** From our run, reading the verbose effective POM:

| Step | newest draft in the warehouse | the server's plan says |
|---|---|---|
| draft 1 deployed (21), server builds | `ledger-parent-1.2.0-20261222.110541-1.pom` | 21 |
| draft 2 deployed from the same machine (25), server builds | `…110549-2.pom` | 25 |
| draft 3 deployed by a colleague, from another machine (23), server builds | `…110602-3.pom` | 25 |
| same build with `-U` | `…110602-3.pom` | 23 |

Row 2 surprised us: a deploy updates the deploying machine's own index, so that machine sees its own draft at once. Row 3 is the everyday case: the colleague's draft sits in the warehouse, and your build keeps the draft it checked earlier today, until `-U` or tomorrow. The same POM, the same command, three different plans in one afternoon.
:::

So the rule for parents is stricter than for libraries. A draft parent is fine for an experiment on a branch. Anything that is merged, released or deployed names a released parent, so that the same commit always builds from the same plan. The `parent-shape` check enforces this for Ledger: `platform/repo` may not contain a SNAPSHOT of the parent, and the server must name a release.

## A warehouse with a lock

Lesson 46 parked one detail for this lesson: a company warehouse usually has a lock. Anyone may be allowed to fetch from it inside the company network, but publishing, and often fetching too, needs a login. Ledger's folder warehouse has no lock, so nothing in this section was run; it describes what you will meet on your first day at work.

The key is the repository's `<id>`. Settings have a `<servers>` section, and the settings reference defines the id of a server entry as the id "that matches the `id` element of the repository/mirror that Maven tries to connect to". So the login for Ledger's platform warehouse would look like this:

```xml ~/.m2/settings.xml (sketch, not used by Ledger)
<servers>
  <server>
    <id>ledger-platform</id>                       <!-- the same id as the <repository> -->
    <username>alice</username>
    <password>${env.LEDGER_REPO_TOKEN}</password>  <!-- read from an environment variable -->
  </server>
</servers>
```

Whenever Maven talks to the repository with id `ledger-platform`, fetching the parent or deploying to it (the `ledger-platform` before the `::` in the deploy command is the same id), it uses this login. Three things follow:

- **The password never goes in git**, not in a POM, not in `.mvn/settings.xml`. Settings may read a value from an environment variable, as above (`${env.NAME}`), or hold an encrypted password; encryption is lookup.
- **Ids must match exactly.** A typo in either id gives no warning; the build simply connects without a login and the warehouse answers "not authorised" or "not found".
- **Mind lesson 46's caveat about `-s`.** While `.mvn/maven.config` passes `-s .mvn/settings.xml`, your own `~/.m2/settings.xml` is not read, so a server entry there would be ignored. A team with a locked warehouse either puts the entry in the project settings with the password taken from an environment variable, as above, or stops shipping `-s` and gives every developer the repository in their own settings.

:::tryit With your assistant: a 401 from the warehouse
**Predict first.** A teammate's build fails with `status code: 401` while fetching `dev.ledger-platform:ledger-parent:pom:1.1.0`. Before asking an assistant, write down which file the cause is most likely in, and which two values in it you would compare.

**Where to look.** The repository id in the error message, then the `<server>` ids in the settings file Maven really used (`./mvnw help:effective-settings` prints it; passwords are hidden). A 401 means the warehouse wanted a login and got none or a wrong one. If you ask an assistant to fix it, check that its answer does not put a password into the POM or into a committed settings file.
:::

## Parent or BOM?

Lesson 09 imported Guava's list of editions as a **BOM** because a POM has exactly one parent, and Ledger's was already Spring Boot's. The server's POM now uses both mechanisms side by side, and the difference decides where a shared setting can travel.

```diagram
{
  "figure": "47.7",
  "type": "compare",
  "width": 520,
  "caption": "A parent hands down everything, properties, plugin settings, bookings and versions, to a project that inherits it, while a BOM hands down only a list of editions, to as many projects as import it.",
  "look": "Look at the labels on the two arrows: exactly one, any number. That count is why a team that already has a parent can still take a list of editions from someone else.",
  "legend": [
    { "role": "build", "label": "published POM" },
    { "role": "backend", "label": "the server's POM" }
  ],
  "left": { "title": "parent: inherited", "spec": { "type": "boxes",
    "nodes": [
      { "id": "p", "label": "ledger-parent", "sub": "properties, plugins, versions", "role": "build", "mono": true, "accent": true, "x": 0, "y": 0, "w": 220, "h": 44 },
      { "id": "c", "label": "ledger-api", "sub": "<parent>", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 220, "h": 44 }
    ],
    "edges": [ { "from": "p", "to": "c", "label": "exactly one" } ] } },
  "right": { "title": "BOM: imported", "spec": { "type": "boxes",
    "nodes": [
      { "id": "b", "label": "guava-bom", "sub": "a list of editions only", "role": "build", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
      { "id": "c", "label": "ledger-api", "sub": "<scope>import</scope>", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 220, "h": 44 }
    ],
    "edges": [ { "from": "b", "to": "c", "label": "any number" } ] } },
  "verdict": "Build rules travel by inheritance; lists of editions travel by import."
}
```

The rule of thumb follows from the figure. Build rules (Java level, enforcer rules, plugin settings, "never install") can only travel through a parent, because an imported BOM brings nothing but its `<dependencyManagement>` list. "These library editions belong together" can travel either way, and travels further as a BOM, because any project can import one, whatever its parent.

:::yourturn A service with someone else's parent
A team at the company must inherit its framework vendor's parent POM. (a) Which of `ledger-parent`'s settings can it still get, and how? (b) What would the platform team have to publish to help it?
---
(a) None through inheritance: a POM has one parent, and that slot is taken. Library editions could arrive through an imported BOM, but `ledger-parent` publishes no list of its own (its editions come from Spring Boot's chain). The Java level, the generator's plugin version, the enforcer execution and the install skip are not a list of editions, so no BOM can carry them; the team would have to copy them, which is the drift this lesson set out to end. (b) A separate `ledger-bom` (packaging `pom`, only `<dependencyManagement>`) for editions. Build rules would need other tools (a Maven extension, a shared enforcer configuration), which are lookup and not built in this course.
:::

## Nx cannot see into a warehouse

Lesson 35 had the same problem with the contract: Nx draws arrows it can discover from files, and no file in the server says "I use the platform parent" in a way Nx understands, because the parent arrives from a repository. So the arrow is declared by hand.

`platform/project.json` makes the parent an Nx project named `ledger-parent`, with two jobs, `validate` and `publish` (the deploy command above), and the server's job sheet gains one entry: `"implicitDependencies": [ …, "ledger-parent" ]`.

The house rules of lesson 38 need one line too: the parent carries the tag `type:platform`, the server (`type:api`) may depend on it, and it may depend on nothing.

With the arrow, `npx nx show projects --affected --files=platform/repo/dev/ledger-platform/ledger-parent/maven-metadata.xml` printed `ledger-parent, ledger-api, dev.ledger:ledger-contract, dev.ledger:ledger-app, dev.ledger:ledger-core, ledger-web-e2e`, and not `ledger-web` or `notifications`.

In lesson 35's renovation picture: a new edition of head office's plan means re-inspecting every room built from that plan, and only those. Because the server's cache inputs include its dependencies, publishing a parent also invalidates the server's cached `build` and `test`: a parent bump is a change CI must build.

## The whole life of a shared parent

Put the pieces of this lesson side by side and the life of a company parent fits in one paragraph. It lives as a released POM in the company warehouse, under its coordinates and edition numbers; its source is somewhere else, and no service ever reads that source. A service finds it the way Maven finds any part: its `<parent>` names the coordinates and edition, the empty `<relativePath/>` forbids a search on disk, and a repository declared in settings tells Maven which warehouse to ask after the shelf. A service overrides a line by writing the same line lower down, a property, a managed version, a plugin setting or an execution with the same id, and the lowest POM in the chain wins, but only for the POMs that inherit from the one where the override is written. And the parent is bumped in two steps by two teams: the platform team publishes a new edition and never touches an old one; each service moves its one `<parent>` version line when it chooses, after diffing the effective POM to see what the new edition brings.

## Your task

:::recipe Publish a platform parent, move the server onto it, then release and adopt 1.1.0
Work in `practice/` with the IDE tab's terminal. The start of this lesson adds no files; the checks read your workspace and rehearse one more bump in a throw-away copy.

1. Start the lesson (Build tab, Start lesson). Make sure the server builds before you begin: in `apps/ledger-api`, `./mvnw -q validate` prints nothing.

2. Create the parent. Make the folder `platform/ledger-parent/` and in it `pom.xml` with exactly this content (copy it; it is edition 1.0.0, with the comments the answer key uses):

   ```xml platform/ledger-parent/pom.xml (edition 1.0.0)
   <?xml version="1.0" encoding="UTF-8"?>
   <project xmlns="http://maven.apache.org/POM/4.0.0"
            xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
            xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
     <modelVersion>4.0.0</modelVersion>

     <!-- The platform parent inherits Spring Boot's: everything Boot manages (dependency versions, plugin versions,
          resource filtering with @…@) flows THROUGH this POM to every Ledger service. -->
     <parent>
       <groupId>org.springframework.boot</groupId>
       <artifactId>spring-boot-starter-parent</artifactId>
       <version>4.1.2</version>
       <relativePath/>
     </parent>

     <!-- Its own coordinates and its own version line. It is not a module of any service's reactor: it is built and
          published by itself, and services name it by these coordinates. At work this folder is its own git
          repository and `deploy` sends it to Nexus or Artifactory; here platform/repo plays the repository manager. -->
     <groupId>dev.ledger-platform</groupId>
     <artifactId>ledger-parent</artifactId>
     <version>1.0.0</version>
     <packaging>pom</packaging>
     <name>Ledger platform parent</name>
     <description>Build conventions shared by every Ledger Java service: Java level, tool versions, enforcer rules, plugin defaults.</description>

     <properties>
       <java.version>21</java.version>
       <!-- Not managed by Spring Boot's BOM: pinned here once for every service (same version as openapitools.json). -->
       <openapi-generator.version>7.27.0</openapi-generator.version>
       <!-- `deploy` runs every phase before it, including `install`. Ledger services never install themselves into
            ~/.m2 (a stale installed module is the trap of lessons 8 and 10). -->
       <maven.install.skip>true</maven.install.skip>
     </properties>

     <build>
       <pluginManagement>
         <plugins>
           <!-- A module is a library unless it says otherwise: the Boot plugin is skipped by default; the one
                module that IS an application switches it back on with <skip>false</skip>. -->
           <plugin>
             <groupId>org.springframework.boot</groupId>
             <artifactId>spring-boot-maven-plugin</artifactId>
             <configuration>
               <skip>true</skip>
             </configuration>
           </plugin>
           <!-- The generator's version is decided here; a service that uses it writes no <version>. -->
           <plugin>
             <groupId>org.openapitools</groupId>
             <artifactId>openapi-generator-maven-plugin</artifactId>
             <version>${openapi-generator.version}</version>
           </plugin>
         </plugins>
       </pluginManagement>
       <plugins>
         <!-- Declared under <plugins>, not only managed: every project that inherits this parent RUNS the rule. -->
         <plugin>
           <groupId>org.apache.maven.plugins</groupId>
           <artifactId>maven-enforcer-plugin</artifactId>
           <executions>
             <execution>
               <id>enforce-java</id>
               <phase>validate</phase>
               <goals>
                 <goal>enforce</goal>
               </goals>
               <configuration>
                 <rules>
                   <requireJavaVersion>
                     <version>[21,)</version>
                   </requireJavaVersion>
                 </rules>
               </configuration>
             </execution>
           </executions>
         </plugin>
       </plugins>
     </build>
   </project>
   ```

   Also create `platform/ledger-parent/.mvn/maven.config` containing the single line `--no-transfer-progress`. This gives the parent its own `.mvn`, so its build never picks up the workspace root's.

3. Publish 1.0.0. This builds the parent and copies its POM into the warehouse folder:

   ```bash
   cd platform/ledger-parent
   ../../apps/ledger-api/mvnw -B deploy -DaltDeploymentRepository=ledger-platform::file:../repo
   ```

   Expect `BUILD SUCCESS` and the file `platform/repo/dev/ledger-platform/ledger-parent/1.0.0/ledger-parent-1.0.0.pom`.

4. Declare the warehouse for the server. In `apps/ledger-api/.mvn/settings.xml`, after `</mirrors>` and before `</settings>`, paste the `<profiles>` and `<activeProfiles>` block from "The warehouse is declared in settings" above.

5. Declare it for Maven runs started at the workspace root (Nx). Create `.mvn/maven.config` at the workspace root with these two lines:

   ```text .mvn/maven.config
   -s
   .mvn/settings.xml
   ```

   and `.mvn/settings.xml` at the workspace root with:

   ```xml .mvn/settings.xml
   <?xml version="1.0" encoding="UTF-8"?>
   <!-- Settings for Maven runs started at the WORKSPACE ROOT. The only one is Nx's @nx/maven analyzer (lesson 39): it
        reads the root pom.xml and every POM below it, so it must be able to resolve the platform parent too.
        Same repository as apps/ledger-api/.mvn/settings.xml; the path differs because the starting directory differs. -->
   <settings xmlns="http://maven.apache.org/SETTINGS/1.2.0"
             xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
             xsi:schemaLocation="http://maven.apache.org/SETTINGS/1.2.0 https://maven.apache.org/xsd/settings-1.2.0.xsd">
     <profiles>
       <profile>
         <id>ledger-platform</id>
         <repositories>
           <repository>
             <id>ledger-platform</id>
             <url>file:platform/repo</url>
             <releases><enabled>true</enabled></releases>
             <snapshots><enabled>true</enabled></snapshots>
           </repository>
         </repositories>
       </profile>
     </profiles>
     <activeProfiles>
       <activeProfile>ledger-platform</activeProfile>
     </activeProfiles>
   </settings>
   ```

6. Move the server onto the parent. In `apps/ledger-api/pom.xml`:
   - replace the whole `<parent>` block, with the comment above it, by the block in "The service names its edition" (version `1.0.0`);
   - in `<properties>`, delete `java.version`, `openapi-generator.version` and `maven.install.skip` with their comments, and keep `springdoc.version` (you may replace the comments above it by the answer key's: "Java level, the openapi-generator version, the enforcer rule, "never install" and the Boot-plugin default are no longer written here: they are inherited from ledger-parent …");
   - delete the whole `<build>` … `</build>` section.

   In `apps/ledger-api/ledger-contract/pom.xml`, in the `openapi-generator-maven-plugin` block, replace the line `<version>${openapi-generator.version}</version>` by the comment `<!-- no <version>: ledger-parent's pluginManagement decides it -->`.

   Then, in `apps/ledger-api`, run `./mvnw -q validate`. It prints nothing when the parent was found and every module is valid.

7. Release 1.1.0. In `platform/ledger-parent`, set the new version:

   ```bash
   ../../apps/ledger-api/mvnw -B versions:set -DnewVersion=1.1.0 -DgenerateBackupPoms=false
   ```

   Then add two blocks to `pom.xml`. Inside `<pluginManagement><plugins>`, between the Spring Boot plugin and the generator:

   ```xml platform/ledger-parent/pom.xml (inside <pluginManagement><plugins>, new in 1.1.0)
           <!-- New in 1.1.0: versions:set / versions:update-parent leave no pom.xml.versionsBackup files behind. -->
           <plugin>
             <groupId>org.codehaus.mojo</groupId>
             <artifactId>versions-maven-plugin</artifactId>
             <configuration>
               <generateBackupPoms>false</generateBackupPoms>
             </configuration>
           </plugin>
   ```

   and inside the enforcer's `<rules>`, after `</requireJavaVersion>`:

   ```xml platform/ledger-parent/pom.xml (inside <rules>, new in 1.1.0)
                   <!-- New in 1.1.0: .mvn/maven.config is read one argument per line only from Maven 3.9 on. -->
                   <requireMavenVersion>
                     <version>[3.9,)</version>
                   </requireMavenVersion>
   ```

   Publish it with the deploy command of step 3. Expect `Rule 1: … RequireMavenVersion passed` and a `1.1.0` folder beside `1.0.0` in `platform/repo`. Never edit the parent again without a new version: the check compares the published POM with your source byte for byte.

8. Adopt it. In `apps/ledger-api`:

   ```bash
   ./mvnw -B -N versions:display-parent-updates
   ./mvnw -B -N versions:update-parent -DgenerateBackupPoms=false
   ./mvnw -B -pl ledger-core validate
   ```

   The first prints `1.0.0 -> 1.1.0`; the second changes the `<parent>` version to `1.1.0`; the third shows both enforcer rules passing in a module that never mentions them.

9. Tell Nx. Create `platform/project.json`:

   ```json platform/project.json
   {
     "name": "ledger-parent",
     "$schema": "../node_modules/nx/schemas/project-schema.json",
     "projectType": "library",
     "sourceRoot": "platform/ledger-parent",
     "tags": ["type:platform", "scope:shared"],
     "targets": {
       "validate": {
         "executor": "nx:run-commands",
         "options": {
           "cwd": "platform/ledger-parent",
           "command": "../../apps/ledger-api/mvnw -B -ntp validate"
         }
       },
       "publish": {
         "executor": "nx:run-commands",
         "options": {
           "cwd": "platform/ledger-parent",
           "command": "../../apps/ledger-api/mvnw -B -ntp deploy -DaltDeploymentRepository=ledger-platform::file:../repo"
         }
       }
     }
   }
   ```

   In `apps/ledger-api/project.json`, add `"ledger-parent"` to the `implicitDependencies` list. In `eslint.config.mjs`, change the `type:api` rule to `onlyDependOnLibsWithTags: ['type:contract', 'type:platform']` and add, after the `type:contract` rule, `{ sourceTag: 'type:platform', onlyDependOnLibsWithTags: [] },`.

10. Optional, as in the answer key: add a short "The platform parent" section to the workspace `README.md` with the publish and adopt commands of steps 7 and 8.

11. Commit, then press **Check my work** (or `npm run check -- 47` in the course folder). The checks read the parent and the warehouse, the server's POM and both settings files, ask Nx what a parent change affects, read the verbose effective POM, rehearse a 1.2.0 release in a throw-away copy, and run the whole server's tests.
:::

## Takeaways

1. A parent shared by several services is a released part of its own: it has its own coordinates and version line, is published to a repository with `deploy`, and services inherit it by coordinates with an empty `<relativePath/>`, finding it through a repository declared in settings.
2. To find who decided a setting, read the verbose effective POM; to change it for one service, override it in the lowest POM that builds what you care about, remembering that an override in a library module does not reach the module that ships.
3. Every change to the parent is a new version, and publishing it changes nothing until a service adopts it with a one-line edit; compare the effective POM before and after to know what the bump brings, and build only on released parents, never on drafts.

## Suggested reading

- [Maven — POM reference](https://maven.apache.org/pom.html): the "Inheritance" section (what a child inherits, `relativePath`) and "Plugin Management"; the `combine.children` / `combine.self` attributes are there for when you need them.
- [Maven — Introduction to the POM](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html): project inheritance versus aggregation, short and with examples.
- [Maven — Introduction to the dependency mechanism](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html): importing a BOM and why a project has only one parent.
- [Maven — Introduction to repositories](https://maven.apache.org/guides/introduction/introduction-to-repositories.html): internal (company) repositories and `file:` addresses.
- [Maven — Settings reference](https://maven.apache.org/settings.html): profiles, `activeProfiles`, and `servers` (the id that matches a repository); skim, then look things up.
- [versions:display-parent-updates](https://www.mojohaus.org/versions/versions-maven-plugin/display-parent-updates-mojo.html) and [versions:update-parent](https://www.mojohaus.org/versions/versions-maven-plugin/update-parent-mojo.html): the two goals of a bump; the option tables are lookup.
- [Maven Deploy Plugin — deploy:deploy](https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html): `altDeploymentRepository`, the one-off warehouse used here.
