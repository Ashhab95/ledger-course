---
id: "45"
slug: "45-shared-parent-pom"
title: "A shared parent POM: published, inherited, overridden, bumped"
phase: 8
minutes: 110
concepts:
  - { name: "Maven — POM reference: Inheritance (parent, relativePath, pluginManagement)", url: "https://maven.apache.org/pom.html" }
  - { name: "Maven — Introduction to the POM: project inheritance", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html" }
  - { name: "Maven — Introduction to the dependency mechanism (import scope, BOMs)", url: "https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html" }
  - { name: "Maven — Introduction to repositories (internal repositories)", url: "https://maven.apache.org/guides/introduction/introduction-to-repositories.html" }
  - { name: "Versions Maven Plugin — versions:display-parent-updates", url: "https://www.mojohaus.org/versions/versions-maven-plugin/display-parent-updates-mojo.html" }
  - { name: "Versions Maven Plugin — versions:update-parent", url: "https://www.mojohaus.org/versions/versions-maven-plugin/update-parent-mojo.html" }
  - { name: "Versions Maven Plugin — versions:set-property", url: "https://www.mojohaus.org/versions/versions-maven-plugin/set-property-mojo.html" }
  - { name: "Versions Maven Plugin — versions:display-property-updates", url: "https://www.mojohaus.org/versions/versions-maven-plugin/display-property-updates-mojo.html" }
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
prereqs: ["42", "43", "36", "32", "08", "07", "01"]
figures: 7
---

:::questions
1. **A value with no file.** After this lesson `apps/ledger-api/pom.xml` has no `java.version` and no `<build>` section, and no folder of the reactor contains the line. Yet `./mvnw -N help:effective-pom -Dverbose` prints `<java.version>21</java.version>  <!-- dev.ledger-platform:ledger-parent:1.1.0, line 27 -->`. Where did Maven read line 27, and why must `<relativePath/>` be empty for that to work?
2. **An override that stops at the door.** Put `<commons-lang3.version>3.19.0</commons-lang3.version>` into `ledger-core/pom.xml`. `dependency:tree` then shows `commons-lang3:jar:3.19.0` under `ledger-core` and `commons-lang3:jar:3.20.0` under `ledger-app`. Which one ends up in the jar Alice's bank runs, and why did the override not travel?
3. **One version, two contents.** The platform team edits `ledger-parent` (Java 25 instead of 21) and deploys it again as `1.3.0`, over the `1.3.0` already published. Your build keeps printing `java.version` 21 from `ledger-parent:1.3.0`, even with `-U`. A colleague who never built the service gets 25. Why, and what should the platform team have done?

*Write a guess down. The answers: a repository, a rule about which POM builds the jar, and a promise that a release makes.*
:::

After lesson 42, Ledger 1.0.0 is released and the reactor is at `1.1.0-SNAPSHOT`. Its parent POM mixes two kinds of decision. Some belong to this service alone: the module list, `springdoc.version`, the Guava BOM of lesson 08. Others are company rules: Java 21, generator 7.27.0, lesson 02's enforcer rule, lesson 42's "never install", lesson 07's "the Boot plugin is off unless a module says otherwise". Lesson 46 adds a second Java service that needs the rules but not the modules. This lesson moves the rules into a parent POM that is its own released artefact, `dev.ledger-platform:ledger-parent`. Afterwards it exists as 1.0.0 and 1.1.0, Ledger inherits 1.1.0 by coordinates, and you can override it and move to its next version.

## A rule copied into two services is two rules

Copying `<properties>` and `<build>` into the second service works on day one. On day ninety someone raises the Java level in one copy, and the services quietly disagree. Python teams solve the same problem by publishing shared tool configuration as a versioned package and pinning it. In Maven the shared part is a **parent POM**, and lesson 01 showed that a parent need not live on your disk: `spring-boot-starter-parent` comes from Central by coordinates. Ledger's platform parent works the same way, one level lower.

:::keyidea A parent is a released artefact, not a folder
A shared parent has its own coordinates, version line and release process. Services name it by `groupId:artifactId:version`, like any dependency, and Maven fetches it from a repository, wherever its source sits.
:::

What is simulated: at a company the parent has its own git repository and `deploy` sends it to a **repository manager** (Nexus, Artifactory: a server that stores the company's artefacts and caches Central). Here the source is `platform/ledger-parent/` and the repository manager is `platform/repo/`, a folder in Maven's repository layout, committed to git. Maven's repository guide: an internal repository "can be downloaded using HTTPS or the file system (with a `file://` URL)", and "As far as Maven is concerned, there is nothing special about this repository". Resolution, bumping and overriding are exactly what you would meet at work.

```diagram
{
  "figure": "45.1",
  "type": "boxes",
  "width": 520,
  "caption": "The platform parent is built and deployed on its own, and every service resolves it from the repository by coordinates, never from the parent's source folder.",
  "look": "Look at what has no arrow: nothing connects the parent's source folder to apps/ledger-api. The only way in is through platform/repo.",
  "legend": [
    { "role": "build", "label": "parent source" },
    { "role": "infra", "label": "repository" },
    { "role": "backend", "label": "service" },
    { "box": "dashed", "label": "lesson 46" }
  ],
  "nodes": [
    { "id": "src", "label": "platform/ledger-parent", "sub": "pom.xml, version 1.1.0", "role": "build", "mono": true, "x": 0, "y": 0, "w": 200, "h": 44 },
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

## The parent is a project of its own

The parent is a short POM (excerpt of `platform/ledger-parent/pom.xml`, comments shortened):

```xml
<parent>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-parent</artifactId>
  <version>4.1.2</version>
  <relativePath/>                                   <!-- from a repository, never from disk -->
</parent>

<groupId>dev.ledger-platform</groupId>               <!-- not dev.ledger: see below -->
<artifactId>ledger-parent</artifactId>
<version>1.1.0</version>                            <!-- its own version line -->
<packaging>pom</packaging>                          <!-- produces no jar, only this POM -->

<properties>
  <java.version>21</java.version>
  <openapi-generator.version>7.27.0</openapi-generator.version>
  <maven.install.skip>true</maven.install.skip>
</properties>
```

Below sit the `<build>` sections lifted out of the reactor POM: `pluginManagement` with the Boot plugin's `<skip>true</skip>` and the generator's `<version>${openapi-generator.version}</version>`, and under `<plugins>` the enforcer execution `enforce-java`. There is no `<modules>`. The groupId `dev.ledger-platform` keeps the parent out of `~/.m2/repository/dev/ledger/`, so lessons 07, 36 and 42's promise that no Ledger module is ever installed there still holds.

Publishing is lesson 42's `deploy`, run in `platform/ledger-parent` with the reactor's wrapper:

```text
$ ../../apps/ledger-api/mvnw -B -ntp deploy -DaltDeploymentRepository=ledger-platform::file:../repo
[INFO] --- install:3.1.4:install (default-install) @ ledger-parent ---
[INFO] Skipping artifact installation
[INFO] BUILD SUCCESS
```

A `pom`-packaged project deploys one file, its POM: `platform/repo/dev/ledger-platform/ledger-parent/1.0.0/ledger-parent-1.0.0.pom`, plus checksums and a `maven-metadata.xml` listing the published versions. `platform/project.json` makes it the Nx project `ledger-parent` with targets `validate` and `publish`.

## The service names its parent; Maven has to find it

In `apps/ledger-api/pom.xml` the Boot parent is replaced by the platform parent, and its properties and the whole `<build>` section are deleted:

```xml
<parent>
  <groupId>dev.ledger-platform</groupId>
  <artifactId>ledger-parent</artifactId>
  <version>1.1.0</version>
  <relativePath/>
</parent>
```

Lesson 01's trap explained the empty element; the POM reference: "With an empty `<relativePath/>`, Maven 3 skips the file system and searches the repositories". The search then follows lesson 42's rule: local repository first, remote repositories on a miss (Figure 45.2).

```diagram
{
  "figure": "45.2",
  "type": "boxes",
  "width": 520,
  "caption": "With an empty relativePath Maven looks for the parent in the local repository and then in the remote repositories that settings declare; the source folder of the parent is never consulted.",
  "look": "Look at step 2: the miss goes to the ledger-platform repository, which exists only because a settings profile declares it. Remove the profile and the chain ends at Central.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "repository" },
    { "line": "dashed", "label": "not consulted" }
  ],
  "nodes": [
    { "id": "rp", "label": "<relativePath/>", "sub": "empty: no file lookup", "role": "neutral", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 240, "h": 44 },
    { "id": "local", "label": "~/.m2/repository", "sub": "local: asked first", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 240, "h": 44 },
    { "id": "plat", "label": "ledger-platform", "sub": "file:../../platform/repo", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 240, "w": 240, "h": 44 },
    { "id": "mvn", "label": "Maven reads <parent>", "sub": "ledger-parent:1.1.0", "role": "build", "x": 370, "y": 110, "w": 150, "h": 44 }
  ],
  "edges": [
    { "from": "mvn", "to": "rp", "label": "skipped", "style": "dashed" },
    { "from": "mvn", "to": "local", "label": "look", "step": 1 },
    { "from": "local", "to": "plat", "label": "miss", "step": 2 },
    { "from": "plat", "to": "mvn", "label": "found, cached", "step": 3 }
  ]
}
```

The repository is declared in `apps/ledger-api/.mvn/settings.xml`, the project settings file of lesson 42, as a profile that is always active:

```xml
<profiles>
  <profile>
    <id>ledger-platform</id>
    <repositories>
      <repository>
        <id>ledger-platform</id>
        <name>Ledger platform repository</name>
        <url>file:../../platform/repo</url>            <!-- relative to where Maven starts -->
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

Could the POM declare the repository itself? On Maven 3.9.15, yes: with the profile deleted and the same `<repository>` in `ledger-api`'s own `<repositories>`, `validate` resolved the parent. Settings are still the right home, for lesson 42's reason: where the company's repository is, and the password for it, describe the machine, not the project.

Two more `.mvn` folders were forced by real failures. Lesson 36's `@nx/maven` runs the system `mvn` at the workspace root, where `apps/ledger-api/.mvn` is invisible, so the root gained `.mvn/maven.config` (`-s`, `.mvn/settings.xml`) and `.mvn/settings.xml` with `file:platform/repo`. That broke the parent's own build: Maven searches the start directory and its ancestors for `.mvn/`, found the root one, and failed with `The specified user settings file does not exist: …/platform/ledger-parent/.mvn/settings.xml`. So the parent has its own `.mvn/maven.config` (`--no-transfer-progress`), which ends the search. Every independently built Maven project carries its own `.mvn`.

:::trap A cached parent is not a resolvable parent
Before the root settings existed, `npx nx show projects` worked on the builder's machine only because `~/.m2` already held `ledger-parent-1.1.0.pom`; with a local repository that lacked it, every `nx` command ended in `UnresolvableModelException`. The cache hides a missing repository until a clean machine or CI asks: lesson 43's works-on-my-machine story, with a parent.
:::

:::yourturn The profile that was not there
Commit first. Delete the `<profiles>` and `<activeProfiles>` sections from `apps/ledger-api/.mvn/settings.xml`, and run `./mvnw -q validate -Dmaven.repo.local=/tmp/m2-empty` (an empty local repository; Maven downloads Boot's POMs into it). (a) Predict the first `[FATAL]` line. (b) Which repository does it name, and why only that one? (c) Why does the same command without the `-D` flag succeed?

---

(a) `[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:1.1.0-SNAPSHOT: The following artifacts could not be resolved: dev.ledger-platform:ledger-parent:pom:… (absent): Could not find artifact dev.ledger-platform:ledger-parent:pom:… in ledger-central-mirror (https://repo.maven.apache.org/maven2) and 'parent.relativePath' points at no local POM @ line 11, column 11` (our run asked for `1.3.0`, a version in no cache; yours names `1.1.0`). (b) Only `ledger-central-mirror`: without the profile, Central (through lesson 42's mirror) is the only remote repository. (c) `~/.m2` already holds `ledger-parent-1.1.0.pom` from your earlier builds, so the local repository answers and no remote repository is asked: the trap above. Delete `/tmp/m2-empty` afterwards. Revert with `git checkout -- apps/ledger-api/.mvn/settings.xml`.
:::

## Five POMs write one effective POM

The chain is now one level longer than lesson 01's (Figure 45.3). `help:evaluate` confirms it: `project.parent.artifactId` is `ledger-parent`, `project.parent.parent.artifactId` is `spring-boot-starter-parent`, and one more `.parent` gives `spring-boot-dependencies`.

```diagram
{
  "figure": "45.3",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "caption": "Ledger's modules now inherit through five POMs, and the three at the top come from repositories while only the reactor parent and its modules are on disk.",
  "look": "Look at the second row from the bottom: ledger-api is the only parent that is resolved from disk. Everything above it arrives by coordinates.",
  "legend": [
    { "role": "build", "label": "resolved from a repository" },
    { "role": "backend", "label": "on disk, in the reactor" }
  ],
  "root": { "label": "spring-boot-dependencies", "sub": "4.1.2 · Central · versions", "role": "build", "mono": true, "edge": "parent of", "children": [
    { "label": "spring-boot-starter-parent", "sub": "4.1.2 · Central · plugin defaults", "role": "build", "mono": true, "edge": "parent of", "children": [
      { "label": "ledger-parent:1.1.0", "sub": "platform/repo · Ledger's conventions", "role": "build", "mono": true, "accent": true, "edge": "parent of", "children": [
        { "label": "ledger-api:1.1.0-SNAPSHOT", "sub": "disk · modules, springdoc, Guava BOM", "role": "backend", "mono": true, "edge": "parent of", "children": [
          { "label": "ledger-contract", "role": "backend", "mono": true },
          { "label": "ledger-core", "role": "backend", "mono": true },
          { "label": "ledger-app", "role": "backend", "mono": true }
        ] }
      ] }
    ] }
  ] }
}
```

:::worked Who wrote each value
Run `./mvnw -B -N help:effective-pom -Dverbose -Doutput=target/eff.xml` in `apps/ledger-api` and grep five properties. Which POM set each one?

**Solution.** `-Dverbose` writes the origin of every line as a comment. Our run (10,484 lines) gave:

| Effective line | Written in | Line |
|---|---|---|
| `java.version` 21 | `ledger-parent:1.1.0` | 27 |
| `maven.compiler.release` 21 | `spring-boot-starter-parent:4.1.2` | 16 |
| `maven.install.skip` true | `ledger-parent:1.1.0` | 32 |
| `springdoc.version` 3.2.0 | `ledger-api:1.1.0-SNAPSHOT` | 30 |
| `commons-lang3.version` 3.20.0 | `spring-boot-dependencies:4.1.2` | 46 |

Look at the second row. The starter parent writes `maven.compiler.release` as `${java.version}`, and the platform parent supplies the number: two POMs from two organisations cooperate on one value, as `ledger-api` and the starter parent did in lesson 01.
:::

The last row is this lesson's carried example. `ledger-core` declares `commons-text` 1.15.0 (lesson 08), which pulls in `commons-lang3`, whose version Boot's BOM manages. `./mvnw -pl ledger-app -am dependency:tree -Dincludes=org.apache.commons:commons-lang3` shows `ledger-app` → `ledger-core` → `commons-text:1.15.0` → `commons-lang3:jar:3.20.0`: a number written four POMs up lands on `ledger-app`'s classpath.

:::yourturn Three more origins
(a) Which POM writes `<generateBackupPoms>false</generateBackupPoms>` into the effective POM, and inside which plugin? (b) Which writes the `[3.9,)` version range? (c) `./mvnw -q -N help:evaluate -Dexpression=java.version -DforceStdout` prints neither 21 nor anything from the table. What does it print?

---

(a) `ledger-parent:1.1.0`, line 52, inside `pluginManagement` for `versions-maven-plugin`: one of 1.1.0's two changes. (b) `ledger-parent:1.1.0`, line 82: the `requireMavenVersion` rule of the enforcer execution, the other change (line 78 is `[21,)`). (c) `25.0.2` on our machine: lesson 01's trap. A Java system property named `java.version` (the running JDK) shadows the POM property in `help:evaluate`; the verbose effective POM is the honest source.
:::

## The nearest POM wins, but only for the POM that builds

Overriding follows one rule, in the dependency guide's words: "the current POM's declaration takes precedence over its parent's declaration".

- **A managed version** is usually overridden through its property: `<commons-lang3.version>` in a child's `<properties>` beats the line in `spring-boot-dependencies`.
- **A `dependencyManagement` entry** in the child beats the entry it inherits for the same artifact. We added `commons-lang3` 3.18.0 to `ledger-api`'s `dependencyManagement`, and `ledger-app` resolved `commons-lang3:jar:3.18.0`.
- **Plugin configuration** merges element by element, child winning; `pluginManagement` "only configures plugins that are actually referenced within the plugins element", and "The children have every right to override `pluginManagement` definitions." `ledger-app`'s `<skip>false</skip>` now beats `ledger-parent`'s `<skip>true</skip>`, as it beat `ledger-api`'s in lesson 07.
- **An inherited execution** is matched by its `<id>`. Redeclaring `enforce-java` with `<phase>none</phase>` unbinds it.

The catch: precedence is decided per POM, for the project that POM builds (Figure 45.4).

```diagram
{
  "figure": "45.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A version property overrides the managed version only in the POM that declares it and in that POM's children, so an override in ledger-core never reaches the jar that ledger-app builds.",
  "look": "Look at ledger-app in (b): still 3.20.0, although the library it gets commons-lang3 from now says 3.19.0. Only (c), with the property one level higher, changes what ships.",
  "legend": [
    { "role": "build", "label": "where the property is set" },
    { "role": "backend", "label": "module's resolved version" }
  ],
  "panels": [
    { "title": "(a) as built: Boot's BOM decides", "spec": { "type": "boxes",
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
        { "id": "app", "label": "ledger-app", "sub": "3.20.0, ships", "role": "backend", "mono": true, "accent": true, "x": 330, "y": 60, "w": 190, "h": 40 }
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
Add `<commons-lang3.version>3.19.0</commons-lang3.version>` to `ledger-core/pom.xml` only, and run the `dependency:tree` command from the previous section. What does each module resolve?

**Solution.**

| Module | Whose effective POM decides | Resolved |
|---|---|---|
| `ledger-core` | its own: the property is there | `commons-lang3:jar:3.19.0` |
| `ledger-app` | its own: inherits `ledger-api`, not `ledger-core` | `commons-lang3:jar:3.20.0` |

`ledger-core` is a *dependency* of `ledger-app`, not its parent. `ledger-app`'s own `dependencyManagement` manages the transitive `commons-lang3`, and lesson 08's rule applies: management beats the path. With the property in `apps/ledger-api/pom.xml` instead, both printed 3.19.0, origin `dev.ledger:ledger-api:1.1.0-SNAPSHOT, line 31`.
:::

:::trap An override in ledger-core is not an override for ledger-app
A version set in a library module governs that module's own build and tests, and nothing downstream. To change what ships, set it in the POM that `ledger-app` inherits from, or in `ledger-app`.
:::

Some things cannot be overridden cleanly. A child cannot remove an inherited plugin or dependency, only neutralise it (`<phase>none</phase>`, `<skip>`, a scope, an exclusion), and it cannot change its parent's parent. `<inherited>false</inherited>` is "only meaningful to parent POMs".

:::yourturn Switch the rule off in one module
Commit first. In `ledger-core/pom.xml` add a `maven-enforcer-plugin` with one execution: `<id>enforce-java</id>` and `<phase>none</phase>`. (a) Predict what `./mvnw -B -pl ledger-core validate` prints about the enforcer. (b) What happens if you write `<id>enforce-jdk</id>` instead? (c) Why is a platform team usually unhappy to see this?

---

(a) Nothing: before the change the log had `--- enforcer:3.6.3:enforce (enforce-java) @ ledger-core ---` and two `Rule … passed` lines; after it there is no enforcer line at all, and `BUILD SUCCESS`. The child's execution has the inherited id, so the two merge and the child's phase wins. (b) A second execution with no phase and no rules is added next to the inherited one, which still runs: ids are the only match key. (c) The rule exists so every service builds on the same Java and Maven; a silent opt-out in one module is the drift the parent was created to end. Revert with `git checkout -- apps/ledger-api/ledger-core/pom.xml`.
:::

## A change to the parent is a new version

Release 1.1.0 adds `requireMavenVersion [3.9,)` (lesson 42's one-argument-per-line `maven.config` needs 3.9) and the versions-plugin default `generateBackupPoms=false`. The platform side runs `versions:set -DnewVersion=1.1.0` in `platform/ledger-parent`, makes the two edits and deploys; `maven-metadata.xml` now says `<release>1.1.0</release>`. The service side adopts it, with `-N` ("Do not recurse into sub-projects") because the modules' parent is `ledger-api`:

```text
$ ./mvnw -B -N versions:display-parent-updates
[INFO] The parent project has a newer version:
[INFO]   dev.ledger-platform:ledger-parent .................. 1.0.0 -> 1.1.0
$ ./mvnw -B -N versions:update-parent -DgenerateBackupPoms=false
[INFO] BUILD SUCCESS
```

`update-parent` "Sets the parent version to the latest parent version": one line of `pom.xml`. The backup flag is needed this once; from 1.1.0 on, the parent supplies it. `./mvnw -B -pl ledger-core validate` then printed `Rule 1: org.apache.maven.enforcer.rules.version.RequireMavenVersion passed`, in a module that never mentions the enforcer.

```diagram
{
  "figure": "45.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A parent bump is two separate events: the platform publishes a new version, and each service decides when to point at it.",
  "look": "Look at ledger-api in (b): nothing changed. Publishing 1.1.0 affects no service until its own POM says 1.1.0 in (c).",
  "legend": [
    { "role": "build", "label": "parent source" },
    { "role": "infra", "label": "repository" },
    { "role": "backend", "label": "service" }
  ],
  "panels": [
    { "title": "(a) 1.0.0 published and used", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "ledger-parent", "sub": "source at 1.0.0", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "repo", "label": "platform/repo", "sub": "1.0.0", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 180, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "<parent> 1.0.0", "role": "backend", "mono": true, "x": 330, "y": 110, "w": 190, "h": 44 }
      ],
      "edges": [ { "from": "src", "to": "repo", "label": "deploy" }, { "from": "repo", "to": "api", "label": "resolves 1.0.0" } ] } },
    { "title": "(b) after versions:set 1.1.0 and deploy", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "ledger-parent", "sub": "source at 1.1.0", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "repo", "label": "platform/repo", "sub": "1.0.0 · 1.1.0", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 110, "w": 180, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "<parent> 1.0.0", "role": "backend", "mono": true, "x": 330, "y": 110, "w": 190, "h": 44 }
      ],
      "edges": [ { "from": "src", "to": "repo", "label": "deploy" }, { "from": "repo", "to": "api", "label": "resolves 1.0.0" } ] } },
    { "title": "(c) after versions:update-parent", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "ledger-parent", "sub": "source at 1.1.0", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 44 },
        { "id": "repo", "label": "platform/repo", "sub": "1.0.0 · 1.1.0", "role": "infra", "mono": true, "x": 0, "y": 110, "w": 180, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "<parent> 1.1.0", "role": "backend", "mono": true, "accent": true, "x": 330, "y": 110, "w": 190, "h": 44 }
      ],
      "edges": [ { "from": "src", "to": "repo", "label": "deploy" }, { "from": "repo", "to": "api", "label": "resolves 1.1.0" } ] } }
  ]
}
```

Pointing at a version nobody published fails before anything builds. With `<version>1.2.0</version>`:

```text
[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:1.1.0-SNAPSHOT: The following artifacts could not be resolved: dev.ledger-platform:ledger-parent:pom:1.2.0 (absent): Could not find artifact dev.ledger-platform:ledger-parent:pom:1.2.0 in ledger-platform (file:../../platform/repo) and 'parent.relativePath' points at no local POM @ line 11, column 11
[ERROR] The build could not read 1 project -> [Help 1]
```

It is lesson 43's break (a) one level lower: the model cannot be read, and the line names the repository, the version and the POM line to fix.

:::keyidea A change to the parent is a new version
Once `1.1.0` is published, its bytes are fixed; any change is `1.1.1` or `1.2.0`. Every machine that has resolved a release keeps its copy forever, so changing a release in place gives one version two contents. The `parent-shape` check makes this mechanical: the published POM of the source's version must be byte-identical to `platform/ledger-parent/pom.xml`.
:::

:::worked The release that was published twice
We released 1.3.0 in a scratch copy, built the service on it, then changed the parent's `java.version` to 25 and deployed it again as 1.3.0. Which value does the service see?

**Solution.**

| Moment | `platform/repo/…/1.3.0/…pom` | private local repository | effective `java.version` |
|---|---|---|---|
| first deploy, first build | 21 | 21 (`_remote.repositories`: `>ledger-platform=`) | 21, from `ledger-parent:1.3.0, line 27` |
| second deploy of 1.3.0 | 25 | 21 | 21 |
| same build with `-U` | 25 | 21 | 21 |

`-U` "Forces a check for missing releases and updated snapshots"; a release already present is neither. A fresh machine reads 25. The second deploy said `BUILD SUCCESS`: a `file:` repository refuses nothing (lesson 42's trap), while repository managers normally reject it.
:::

:::yourturn Two versions ahead
`platform/repo` holds 1.1.0, 1.2.0 and 1.3.0, and `ledger-api` is on 1.1.0. (a) What does `versions:display-parent-updates` print? (b) What does `versions:update-parent` write? (c) How would you adopt exactly 1.2.0?

---

(a) `dev.ledger-platform:ledger-parent .................. 1.1.0 -> 1.3.0`, which is what our scratch copy printed: the goal reports the newest version, not the next. (b) `<version>1.3.0</version>`, and no `pom.xml.versionsBackup`, because 1.1.0 already sets `generateBackupPoms=false`. (c) Edit the line by hand, or, per the goal page (not run here), pass `-DparentVersion=1.2.0 -DskipResolution=true`: `parentVersion` alone is only "the *bottom* version considered", and `skipResolution` "Skips version resolution, only valid if `parentVersion` is set." `display-parent-updates` also takes `allowMajorUpdates`/`allowMinorUpdates` (both default `true`) to stay on one line.
:::

`versions:set-property -Dproperty=springdoc.version -DnewVersion=…` edits a property this POM defines; it cannot reach `openapi-generator.version`, which lives in the parent (declare it in the service POM to override). `versions:display-property-updates` lists property-managed versions with newer releases on Central; we did not run it.

:::tryit Bump a version through the parent
In a scratch copy of the workspace (as the `bump-rehearsal` check does), add `<commons-lang3.version>3.19.0</commons-lang3.version>` to `platform/ledger-parent/pom.xml`, release it as 1.4.0, and run `versions:update-parent` in `apps/ledger-api`.

**Predict first.** The version `ledger-app` resolves, and the origin comment on `commons-lang3.version` in the verbose effective POM.

**Where to look.** The `dependency:tree` line under `@ ledger-app`, and `commons-lang3.version` in the verbose effective POM. Ours: `commons-lang3:jar:3.19.0`, origin `dev.ledger-platform:ledger-parent:1.4.0, line 28`: the platform changed what ships, and Ledger changed one `<version>` line.
:::

## A parent is inherited; a BOM is imported

Lesson 08 imported `guava-bom` because "a project can only inherit from a single parent". Both mechanisms now sit in `ledger-api`'s POM (Figure 45.6).

```diagram
{
  "figure": "45.6",
  "type": "compare",
  "width": 520,
  "caption": "A parent hands down everything, properties, plugin configuration, executions and versions, to the one project that inherits it, while a BOM hands down dependency versions only, to as many projects as import it.",
  "look": "Look at the labels on the two arrows: exactly one, any number. That count is why a team that already has a parent can still use a BOM.",
  "legend": [
    { "role": "build", "label": "published POM" },
    { "role": "backend", "label": "service POM" }
  ],
  "left": { "title": "parent: inherited", "spec": { "type": "boxes",
    "nodes": [
      { "id": "p", "label": "ledger-parent", "sub": "properties, plugins, versions", "role": "build", "mono": true, "accent": true, "x": 0, "y": 0, "w": 220, "h": 44 },
      { "id": "c", "label": "ledger-api", "sub": "<parent>", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 220, "h": 44 }
    ],
    "edges": [ { "from": "p", "to": "c", "label": "exactly one" } ] } },
  "right": { "title": "BOM: imported", "spec": { "type": "boxes",
    "nodes": [
      { "id": "b", "label": "guava-bom", "sub": "dependencyManagement only", "role": "build", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
      { "id": "c", "label": "ledger-api", "sub": "<scope>import</scope>", "role": "backend", "mono": true, "x": 0, "y": 120, "w": 220, "h": 44 }
    ],
    "edges": [ { "from": "b", "to": "c", "label": "any number" } ] } },
  "verdict": "Build conventions travel by inheritance; sets of library versions travel by import."
}
```

`import` replaces the entry "with the effective list of dependencies in the specified POM's `<dependencyManagement>` section". So a BOM can carry `commons-lang3` 3.19.0, but not Java 21, an enforcer rule or a plugin version.

:::yourturn A service with someone else's parent
A team's service must inherit its framework vendor's parent. (a) Which of `ledger-parent`'s settings can it still get, and how? (b) What would the platform team have to publish for it?

---

(a) None by inheritance: one parent per POM. Dependency versions could arrive through an imported BOM, but `ledger-parent` publishes none of its own; its versions come from Boot's chain. Java level, the generator's plugin version, the enforcer execution and the install skip are not dependency management, so no BOM can carry them; the team would copy them, which is the drift this lesson removed. (b) A separate `ledger-bom` (packaging `pom`, only `dependencyManagement`) for versions; for build rules, a Maven extension or a shared enforcer configuration. Not built in this course.
:::

## Nx cannot see a parent that comes from a repository

As with the contract in lesson 32, Nx cannot see a `<parent>` resolved from a repository, so `apps/ledger-api/project.json` lists `ledger-parent` in `implicitDependencies` (and `eslint.config.mjs` lets `type:api` depend on `type:platform`). Then `npx nx show projects --affected --files=platform/repo/dev/ledger-platform/ledger-parent/maven-metadata.xml` printed `ledger-parent, ledger-api, dev.ledger:ledger-contract, dev.ledger:ledger-app, dev.ledger:ledger-core, ledger-web-e2e`. Since `ledger-api`'s inputs include `^production`, a parent release also invalidates its cached `build` and `test`: CI must build it.

```diagram
{
  "figure": "45.7",
  "type": "boxes",
  "width": 520,
  "caption": "Nx learns that the backend depends on the platform parent only from an implicitDependencies entry, and that one arrow decides what a parent release makes affected.",
  "look": "Look at the right column: the e2e project depends on the Angular app and the notifications service, but they have no path to ledger-parent, so a parent release never re-tests them.",
  "legend": [
    { "role": "build", "label": "platform" },
    { "role": "backend", "label": "service" },
    { "role": "frontend", "label": "web" },
    { "box": "dashed", "label": "not affected" },
    { "line": "muted", "label": "e2e's other dependencies" }
  ],
  "nodes": [
    { "id": "par", "label": "ledger-parent", "sub": "type:platform", "role": "build", "mono": true, "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "api", "label": "ledger-api", "sub": "and its 3 modules", "role": "backend", "mono": true, "x": 0, "y": 130, "w": 200, "h": 44 },
    { "id": "e2e", "label": "ledger-web-e2e", "role": "frontend", "mono": true, "x": 0, "y": 260, "w": 200, "h": 40 },
    { "id": "web", "label": "ledger-web", "role": "frontend", "mono": true, "dashed": true, "x": 320, "y": 130, "w": 200, "h": 40 },
    { "id": "not", "label": "notifications", "role": "backend", "mono": true, "dashed": true, "x": 320, "y": 260, "w": 200, "h": 40 }
  ],
  "edges": [
    { "from": "api", "to": "par", "label": "implicit", "style": "accent" },
    { "from": "e2e", "to": "api", "label": "implicit" },
    { "from": "e2e", "to": "web", "style": "muted" },
    { "from": "e2e", "to": "not", "style": "muted" }
  ]
}
```

## Your task

:::recipe
The start tag adds nothing; the checks read your workspace and rehearse a bump in a temporary copy. `M` below is `../../apps/ledger-api/mvnw`, run in `platform/ledger-parent`.
1. **The parent:** create `platform/ledger-parent/pom.xml` (`dev.ledger-platform:ledger-parent:1.0.0`, packaging `pom`, parent `spring-boot-starter-parent:4.1.2`, `<relativePath/>`). Move in `java.version`, `openapi-generator.version`, `maven.install.skip`, the Boot-plugin `pluginManagement` entry and `enforce-java`; manage the generator plugin's version. Add its `.mvn/maven.config` (`--no-transfer-progress`).
2. **Publish:** `M -B deploy -DaltDeploymentRepository=ledger-platform::file:../repo`.
3. **Re-parent the service:** point `apps/ledger-api/pom.xml` at `ledger-parent:1.0.0` with `<relativePath/>`, delete what is now inherited, drop the generator's `<version>` in `ledger-contract/pom.xml`. Add the `ledger-platform` profile to `apps/ledger-api/.mvn/settings.xml`, and the root `.mvn/maven.config` + `.mvn/settings.xml`. Check with `./mvnw -q validate`.
4. **Release 1.1.0:** `M versions:set -DnewVersion=1.1.0 -DgenerateBackupPoms=false`, add `requireMavenVersion [3.9,)` and the versions-plugin `generateBackupPoms=false` default, deploy.
5. **Adopt it:** `./mvnw -N versions:display-parent-updates`, then `./mvnw -N versions:update-parent -DgenerateBackupPoms=false`.
6. **Nx:** `platform/project.json` (tags `type:platform`, `scope:shared`; targets `validate`, `publish`), the `implicitDependencies` entry, the `eslint.config.mjs` rules; a README section.
7. Commit, then press **Check my work** (or `npm run check -- 45 --repo practice`).
:::

:::answers
1. From `platform/repo`, the `ledger-platform` repository declared by the always-active settings profile, then cached under `~/.m2/repository/dev/ledger-platform/`. The empty `<relativePath/>` makes Maven 3 skip the file system: no POM on disk is the parent.
2. 3.20.0. `ledger-app` builds the jar from its own effective POM, which inherits from `ledger-api`, not from `ledger-core`; its `dependencyManagement` manages the transitive `commons-lang3`. A property set in `apps/ledger-api/pom.xml` changes both.
3. A release is resolved once and never re-checked, `-U` included, so the cached 1.3.0 wins on your machine and the new bytes win on a fresh one. The change should have been released as 1.3.1 or 1.4.0 and adopted with `versions:update-parent`.

*Share the rules by coordinates; change them only by version.*
:::

## Takeaways

1. A shared parent is its own artefact with its own version line, deployed to a repository; a service inherits it by coordinates with an empty `<relativePath/>`, and the repository comes from settings.
2. The nearest POM wins, per module: properties, managed versions, plugin configuration and executions (by id) can be overridden, but only in the POM that builds what you care about.
3. A parent change is a new release, found with `versions:display-parent-updates` and adopted with `versions:update-parent`. Conventions go in a parent, version sets in a BOM.

## Suggested reading

- [Maven — POM reference](https://maven.apache.org/pom.html): "Inheritance" (what is and is not inherited, `relativePath`), `pluginManagement`, `combine.children`/`combine.self` (not used by Ledger).
- [Maven — Introduction to the POM](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html): project inheritance vs aggregation.
- [Maven — Introduction to the dependency mechanism](https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html): `import` scope, BOMs, precedence of the current POM.
- [Maven — Introduction to repositories](https://maven.apache.org/guides/introduction/introduction-to-repositories.html): internal repositories, `file://` URLs.
- [versions:display-parent-updates](https://www.mojohaus.org/versions/versions-maven-plugin/display-parent-updates-mojo.html) and [versions:update-parent](https://www.mojohaus.org/versions/versions-maven-plugin/update-parent-mojo.html): `parentVersion`, `skipResolution`, `allowMajorUpdates`.
- [versions:set-property](https://www.mojohaus.org/versions/versions-maven-plugin/set-property-mojo.html) and [versions:display-property-updates](https://www.mojohaus.org/versions/versions-maven-plugin/display-property-updates-mojo.html): property-level updates.
- [Maven Deploy Plugin — deploy:deploy](https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html): `altDeploymentRepository`.
