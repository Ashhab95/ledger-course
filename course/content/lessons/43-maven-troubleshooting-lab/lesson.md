---
id: "43"
slug: "43-maven-troubleshooting-lab"
title: "Maven troubleshooting lab: reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh"
phase: 1
minutes: 95
concepts:
  - { name: "Maven — Command line options (-e, -X, -U, -o, -q, -B, -ntp, -fae, -rf, -pl, -am, -N)", url: "https://maven.apache.org/ref/current/maven-embedder/cli.html" }
  - { name: "Maven — Configuring Apache Maven (.mvn/maven.config, .mvn/jvm.config, MAVEN_OPTS)", url: "https://maven.apache.org/configure.html" }
  - { name: "Maven — Guide to configuring Maven (local repository, settings)", url: "https://maven.apache.org/guides/mini/guide-configuring-maven.html" }
  - { name: "Maven Help Plugin (effective-pom, effective-settings, describe, evaluate)", url: "https://maven.apache.org/plugins/maven-help-plugin/" }
  - { name: "Maven Dependency Plugin — dependency:analyze", url: "https://maven.apache.org/plugins/maven-dependency-plugin/analyze-mojo.html" }
  - { name: "Maven — Project inheritance (parent, relativePath)", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance" }
  - { name: "Maven Resolver — Local repository (*.lastUpdated, cached errors)", url: "https://maven.apache.org/resolver/local-repository.html" }
  - { name: "VS Code — Java project management (clean the workspace)", url: "https://code.visualstudio.com/docs/java/java-project" }
  - { name: "Language Support for Java by Red Hat — commands and settings", url: "https://github.com/redhat-developer/vscode-java" }
files:
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-core/pom.xml"
  - "apps/ledger-api/.mvn/maven.config"
  - "apps/ledger-api/.mvn/jvm.config"
  - "apps/ledger-api/TROUBLESHOOTING.md"
prereqs: ["08"]
figures: 7
---

:::questions
1. **Same command, new message.** Run `./mvnw validate` on the broken lab twice. On a machine that never tried this parent, the first run says `Could not find artifact … in central`; the second, that the parent `was not found … during a previous attempt`. You changed nothing. What did change?
2. **Green with two breaks.** With the parent fixed, `./mvnw validate` prints `BUILD SUCCESS`, though `commons-text` `1.99.0` was never released and `ledger-app` has left the build. How?
3. **One missing jar, two failures.** Delete the `commons-text` dependency: `./mvnw test` prints `Nothing to compile - all classes are up to date` and two tests die with `NoClassDefFound`; `./mvnw clean test` gives a compilation error instead. Why two different places?

*Write a guess down. The first answer is a small file in `~/.m2`; the second, the order in which Maven needs things; the third, a folder Maven trusts too much.*
:::

Lessons 01 to 08 built Ledger's backend as a Maven reactor: a parent POM on `spring-boot-starter-parent` 4.1.2, the modules `ledger-core` and `ledger-app`, and lesson 08's `commons-text` and Guava, which `AccountService` uses to turn `"  alice SMITH "` into `Alice Smith`. Real POMs break; this lesson breaks yours in three places at once. By the end you read a Maven failure from its first line, the reactor is repaired, and `apps/ledger-api` carries its own build defaults and a `TROUBLESHOOTING.md`.

## A failure is forty lines, and one of them matters

One real failure on this project, in full (Maven 3.9.15, blank lines removed):

```text
[INFO] Scanning for projects...
[ERROR] [ERROR] Could not find the selected project in the reactor: ledger-app @
[ERROR] Could not find the selected project in the reactor: ledger-app -> [Help 1]
[ERROR] To see the full stack trace of the errors, re-run Maven with the -e switch.
[ERROR] Re-run Maven using the -X switch to enable full debug logging.
[ERROR] For more information about the errors and possible solutions, please read the following articles:
[ERROR] [Help 1] http://cwiki.apache.org/confluence/display/MAVEN/MavenExecutionException
```

Only the first two `[ERROR]` lines are about your project, and they say one thing twice (hence the doubled prefix and the dangling `@`). The rest is a footer printed after every failure: a `[Help 1]` wiki link for the exception class, the switches that print more and, in a reactor, a last line `mvn <args> -rf :module` to resume. Longer failures insert a reactor summary and dozens of `[ERROR]` lines that mostly restate the first. The first `[ERROR]` or `[FATAL]` line that names something in your project is the diagnosis (a generic header such as `Some problems were encountered while processing the POMs:` is not); the rest is commentary.

:::jargon -e, -X, mojo
`-e` (`--errors`, "Produce execution error messages") adds the exception chain. `-X` (`--debug`, "Produce execution debug output") logs the settings read, the repositories asked and, for every **mojo** (one goal of one plugin, such as `compiler:compile`), the plugin version and each parameter's final value: 869 lines for one module's `compile`.
:::

Which first line you get depends on how far Maven got. Maven works in a fixed order (Figure 43.1), each stage fails in its own words, and a failure stops every later stage, so the breaks behind it stay invisible.

```diagram
{
  "figure": "43.1",
  "caption": "Maven fails in the stage it has reached, and a failure in an early stage hides every break in the later ones.",
  "look": "Look at stage 1, the crimson one: the lab's parent break stops Maven there, so the dropped module (stage 2) and the unreleased commons-text (stage 4) cannot show until it is fixed. Nothing in the log says that more breaks are waiting.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Maven stage" },
    { "box": "accent", "label": "where the lab's first break stops Maven" }
  ],
  "layers": [
    { "id": "s1", "label": "1  read the POMs", "sub": "parse XML · fetch the parent · check versions", "role": "build", "accent": true },
    { "id": "s2", "label": "2  select the reactor", "sub": "<modules> · -pl · -am", "role": "build" },
    { "id": "s3", "label": "3  resolve plugins, run validate", "sub": "plugin jars · enforcer rule (lesson 02)", "role": "build" },
    { "id": "s4", "label": "4  compile", "sub": "resolve dependencies · run javac", "role": "build" },
    { "id": "s5", "label": "5  test", "sub": "surefire runs JUnit", "role": "build" }
  ],
  "arrows": [
    { "from": "s1", "to": "s2", "label": "model" },
    { "from": "s2", "to": "s3", "label": "project list" },
    { "from": "s3", "to": "s4", "label": "classpath needed" },
    { "from": "s4", "to": "s5", "label": "target/classes" }
  ],
  "side": [
    { "layer": "s1", "text": "Non-parseable POM · Non-resolvable parent POM · version is missing" },
    { "layer": "s2", "text": "Could not find the selected project" },
    { "layer": "s3", "text": "Plugin … could not be resolved · RequireJavaVersion failed" },
    { "layer": "s4", "text": "Could not resolve dependencies ·\npackage … does not exist" },
    { "layer": "s5", "text": "There are test failures" }
  ]
}
```

:::keyidea Read the first line, name the stage, run one command
Read the first `[ERROR]` or `[FATAL]` line that names your project, decide which stage of Figure 43.1 produced it, and run the one command that shows what Maven saw at that stage (Figure 43.2). Fix that one cause and run the same command again: the next break may only now become visible.
:::

```diagram
{
  "figure": "43.2",
  "caption": "Each first line points at one stage, and each stage has one command that shows what Maven saw there.",
  "look": "Look at how few distinct commands the right column holds: two rows share help:effective-pom, and the Reactor Build Order costs nothing because every build without -q already prints it.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "failure", "label": "first error line" },
    { "role": "build", "label": "command to run next" },
    { "box": "accent", "label": "always start here" }
  ],
  "nodes": [
    { "id": "first", "label": "read the first [ERROR] / [FATAL] line", "x": 0, "y": 0, "w": 520, "h": 32, "accent": true },
    { "id": "e1", "label": "Non-parseable POM", "x": 0, "y": 50, "w": 270, "h": 32, "role": "failure" },
    { "id": "e2", "label": "dependency.version … is missing", "x": 0, "y": 92, "w": 270, "h": 32, "role": "failure" },
    { "id": "e3", "label": "Non-resolvable parent POM", "x": 0, "y": 134, "w": 270, "h": 32, "role": "failure" },
    { "id": "e4", "label": "… cached … previous attempt", "x": 0, "y": 176, "w": 270, "h": 32, "role": "failure" },
    { "id": "e5", "label": "Could not find the selected project", "x": 0, "y": 218, "w": 270, "h": 32, "role": "failure" },
    { "id": "e6", "label": "Plugin … could not be resolved", "x": 0, "y": 260, "w": 270, "h": 32, "role": "failure" },
    { "id": "e7", "label": "Could not resolve dependencies", "x": 0, "y": 302, "w": 270, "h": 32, "role": "failure" },
    { "id": "e8", "label": "NoClassDefFound in a test", "x": 0, "y": 344, "w": 270, "h": 32, "role": "failure" },
    { "id": "e9", "label": "There are test failures", "x": 0, "y": 386, "w": 270, "h": 32, "role": "failure" },
    { "id": "e10", "label": "RequireJavaVersion failed", "x": 0, "y": 428, "w": 270, "h": 32, "role": "failure" },
    { "id": "c1", "label": "open the file at line:column", "x": 330, "y": 50, "w": 190, "h": 32, "role": "build" },
    { "id": "c2", "label": "help:effective-pom", "x": 330, "y": 92, "w": 190, "h": 32, "role": "build", "mono": true },
    { "id": "c3", "label": "-e · browse Central", "x": 330, "y": 134, "w": 190, "h": 32, "role": "build", "mono": true },
    { "id": "c4", "label": "-U", "x": 330, "y": 176, "w": 190, "h": 32, "role": "build", "mono": true },
    { "id": "c5", "label": "Reactor Build Order (no -q)", "x": 330, "y": 218, "w": 190, "h": 32, "role": "build" },
    { "id": "c6", "label": "help:effective-pom", "x": 330, "y": 260, "w": 190, "h": 32, "role": "build", "mono": true },
    { "id": "c7", "label": "dependency:tree · -am?", "x": 330, "y": 302, "w": 190, "h": 32, "role": "build", "mono": true },
    { "id": "c8", "label": "clean", "x": 330, "y": 344, "w": 190, "h": 32, "role": "build", "mono": true },
    { "id": "c9", "label": "surefire-reports · -Dtest", "x": 330, "y": 386, "w": 190, "h": 32, "role": "build", "mono": true },
    { "id": "c10", "label": "./mvnw -v", "x": 330, "y": 428, "w": 190, "h": 32, "role": "build", "mono": true }
  ],
  "edges": [
    { "from": "e1", "to": "c1" },
    { "from": "e2", "to": "c2" },
    { "from": "e3", "to": "c3" },
    { "from": "e4", "to": "c4" },
    { "from": "e5", "to": "c5" },
    { "from": "e6", "to": "c6" },
    { "from": "e7", "to": "c7" },
    { "from": "e8", "to": "c8" },
    { "from": "e9", "to": "c9" },
    { "from": "e10", "to": "c10" }
  ]
}
```

:::yourturn Which line is the diagnosis?
A failed `./mvnw test` on this project ends like this (real output, shortened):

```text
[ERROR] Tests run: 2, Failures: 1, Errors: 0, Skipped: 0 … <<< FAILURE! -- in dev.ledger.account.AccountServiceNormalisationTest
[INFO] Ledger Core ........................................ FAILURE [  3.431 s]
[INFO] Ledger App ......................................... SKIPPED
[ERROR] Failed to execute goal org.apache.maven.plugins:maven-surefire-plugin:3.5.6:test (default-test) on project ledger-core: There are test failures.
[ERROR]   mvn <args> -rf :ledger-core
```

(a) Which stage failed, and in which module? (b) Why was `Ledger App` skipped rather than built?

---

(a) Stage 5, test, in `ledger-core`: the first line is a JUnit count, the goal named is `maven-surefire-plugin:3.5.6:test`, and both "on project ledger-core" and the resume hint name the module. (b) `ledger-app` depends on `ledger-core`. A module whose dependency failed is skipped, because building it would mean testing against a `ledger-core` known to be broken. This holds even with `--fail-at-end`, which continues only modules that do not depend on the failed one.
:::

## Before anything builds, Maven has to read the POMs

Stage 1 turns XML into a **model**, Maven's in-memory picture of each project after inheritance: it parses every POM, fetches every parent and checks that every dependency has a version. Failures here stop right after `Scanning for projects...` with `The build could not read 1 project`.

:::worked A typo in a closing tag
`pom.xml` gets `<module>ledger-app</modul>`. What does `./mvnw validate` say, and what do you run next?

**Solution.**

| step | what you see or do |
|---|---|
| first line | `[FATAL] Non-parseable POM …/apps/ledger-api/pom.xml: end tag name </modul> must match start tag name <module> from line 30 … @ line 30, column 31` |
| stage, command | 1, parsing; none: the message gives line 30, column 31 |
| fix | close the tag as `</module>` |

Closed, `./mvnw validate` was green: here the first line is the whole answer.
:::

:::worked A dependency with no version
In `ledger-core/pom.xml`, someone deletes `<version>1.15.0</version>` from `commons-text`, reasoning that Guava has no `<version>` either.

**Solution.**

| step | what you see or do |
|---|---|
| first line | `[ERROR] 'dependencies.dependency.version' for org.apache.commons:commons-text:jar is missing. @ line 32, column 17` |
| stage | 1, model checking |
| command | `./mvnw -q -N help:effective-pom -Doutput=target/effective-pom.xml`, then `grep -c commons-text target/effective-pom.xml` |
| fix | put the version back |

The grep printed `0`. Guava may omit its version because the parent imports `guava-bom`; no BOM manages `commons-text`.
:::

That command is the most useful one here. The **effective POM** is your POM after inheritance, profiles and defaults: the model Maven actually runs. `-N` ("Do not recurse into sub-projects") keeps it to the parent; `-Doutput` writes it to a file.

| Thing | Really | Scaled |
|---|---|---|
| the parent POM you typed | 92 lines | one page |
| its effective POM | 10,453 lines | a 114-page book |

Almost all of your build was written by someone else, so "where does this value come from?" is answered by searching the effective POM. `-Dverbose` annotates each element with its origin: `<maven.compiler.release>21</maven.compiler.release>  <!-- org.springframework.boot:spring-boot-starter-parent:4.1.2, line 16 -->`.

The third stage-1 failure is the lab's first break.

:::yourturn Break (a) in your own reactor
Start lesson 43, then run `./mvnw validate` from `apps/ledger-api`. (a) Copy the first `[FATAL]` line. (b) What is missing, and where did Maven look? (c) Why can `help:effective-pom` not help? (d) Fix it.

---

(a) `[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:0.1.0-SNAPSHOT: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): Could not find artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 in central (https://repo.maven.apache.org/maven2) and 'parent.relativePath' points at no local POM @ line 8, column 11`.

(b) The parent. `<relativePath/>` is empty, which means "do not look on disk", so Maven looked in `~/.m2/repository`, then in Central, and found `4.1.99` in neither (Figure 43.3). `./mvnw -e validate` ends the exception chain with `Caused by: org.eclipse.aether.transfer.ArtifactNotFoundException`: "not found", not "network down". Central's folder `https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-starter-parent/` has no `4.1.99`.

(c) The effective POM is built from the parent. Without the parent there is no model to print, and the goal fails with the same `[FATAL]`.

(d) `<version>4.1.2</version>` in the `<parent>` block of `pom.xml`, the version every earlier lesson used. `./mvnw validate` is now green, and that green hides the other two breaks (see "A green validate proves less than you think" below).
:::

```diagram
{
  "figure": "43.3",
  "caption": "Ledger's POM reaches its BOM through two parents, and each parent is fetched from `~/.m2` or Central, never from disk.",
  "look": "Look at the dashed BOM: with 4.1.99 requested, Maven never reads it. The whole inheritance chain stops at the crimson lookup, the one question Central cannot answer.",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "our POM" },
    { "role": "build", "label": "Boot's POMs" },
    { "role": "infra", "label": "repository" },
    { "box": "dashed", "label": "never read" },
    { "box": "accent", "label": "where it breaks" }
  ],
  "root": { "label": "apps/ledger-api/pom.xml", "role": "backend", "mono": true, "children": [
    { "label": "spring-boot-starter-parent", "sub": "4.1.99 requested", "role": "build", "mono": true, "edge": "<parent>", "children": [
      { "label": "spring-boot-dependencies", "sub": "the BOM: ~1,900 versions", "role": "build", "mono": true, "dashed": true, "edge": "<parent>" }
    ] },
    { "label": "~/.m2/repository", "sub": "only a .lastUpdated marker", "role": "infra", "mono": true, "edge": "looked up in", "children": [
      { "label": "Maven Central", "sub": "has no 4.1.99", "role": "infra", "accent": true, "edge": "on a miss" }
    ] }
  ] }
}
```

## The second run tells a different story

Run the broken build a second time, before fixing it, and the first line changes:

```text
[FATAL] Non-resolvable parent POM … spring-boot-starter-parent:pom:4.1.99 (absent): org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 was not found in https://repo.maven.apache.org/maven2 during a previous attempt. This failure was cached in the local repository and resolution is not reattempted until the update interval of central has elapsed or updates are forced …
```

Nothing in the POM changed; `~/.m2` did. The first run left a marker where the parent would have been, `…/spring-boot-starter-parent/4.1.99/spring-boot-starter-parent-4.1.99.pom.lastUpdated`:

```text
#NOTE: This is a Maven Resolver internal implementation file, its format can be changed without prior notice.
https\://repo.maven.apache.org/maven2/.error=
https\://repo.maven.apache.org/maven2/.lastUpdated=1794275490391
```

**Maven Resolver**, the library inside Maven that downloads artifacts, wrote it as its memory of a failed download; the empty `.error` means "not found". On the second run Resolver reads the marker and does not ask Central at all (Figure 43.4).

:::docs https://maven.apache.org/resolver/local-repository.html
"In Maven 3 resolver errors of type 1 are always cached and the ones of type 2 are never cached." Type 1 is "not found"; for it the `.error` value "is empty".
:::

This is Maven's "refresh". `-U` ("Forces a check for missing releases and updated snapshots on remote repositories") ignores the markers and asks again; `./mvnw -U validate` brings back the first-run wording, as does deleting that one file. If even your first run said `previous attempt`, an earlier build on this machine wrote the marker. The same interval is why a teammate's new `-SNAPSHOT` reaches you only after a day, or with `-U`.

```diagram
{
  "figure": "43.4",
  "caption": "A failed download is remembered in `~/.m2`, so the second run never reaches Central until `-U` forces it to.",
  "look": "Look at panel (b): there is no arrow to Central. The changed message comes from that missing arrow, not from anything Central said.",
  "type": "panels",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "repository" },
    { "box": "dashed", "label": "not asked" },
    { "line": "accent", "label": "the refresh" }
  ],
  "panels": [
    { "title": "(a) first run", "spec": { "type": "boxes",
      "nodes": [
        { "id": "m", "label": "./mvnw", "x": 0, "y": 0, "w": 150, "h": 32, "role": "build", "mono": true },
        { "id": "l", "label": "~/.m2", "sub": "writes .lastUpdated", "x": 0, "y": 80, "w": 150, "h": 40, "role": "infra", "mono": true },
        { "id": "c", "label": "Central", "sub": "not found: no 4.1.99", "x": 0, "y": 168, "w": 150, "h": 40, "role": "infra" }
      ],
      "edges": [
        { "from": "m", "to": "l", "label": "look up" },
        { "from": "l", "to": "c", "label": "miss: ask" }
      ] } },
    { "title": "(b) second run", "spec": { "type": "boxes",
      "nodes": [
        { "id": "m", "label": "./mvnw", "x": 0, "y": 0, "w": 150, "h": 32, "role": "build", "mono": true },
        { "id": "l", "label": "~/.m2", "sub": "marker found", "x": 0, "y": 80, "w": 150, "h": 40, "role": "infra", "mono": true },
        { "id": "c", "label": "Central", "sub": "never asked", "x": 0, "y": 168, "w": 150, "h": 40, "role": "infra", "dashed": true }
      ],
      "edges": [
        { "from": "m", "to": "l", "label": "look up" }
      ] } },
    { "title": "(c) with -U", "spec": { "type": "boxes",
      "nodes": [
        { "id": "m", "label": "./mvnw -U", "x": 0, "y": 0, "w": 150, "h": 32, "role": "build", "mono": true },
        { "id": "l", "label": "~/.m2", "sub": "marker ignored", "x": 0, "y": 80, "w": 150, "h": 40, "role": "infra", "mono": true },
        { "id": "c", "label": "Central", "sub": "asked again", "x": 0, "y": 168, "w": 150, "h": 40, "role": "infra" }
      ],
      "edges": [
        { "from": "m", "to": "l", "label": "look up" },
        { "from": "l", "to": "c", "label": "ask again", "style": "accent" }
      ] } }
  ]
}
```

:::trap -U is not a repair
`-U` re-asks the remote; it cannot make `4.1.99` exist. Use it when the remote really changed: a new snapshot, a late release, a mirror that was down. Never "refresh" by deleting all of `~/.m2`, which holds gigabytes of good jars; for a corrupt jar, delete that one version folder.
:::

:::yourturn Offline, on purpose
With break (a) still in place, predict the first line of `./mvnw -o validate` (`-o`, `--offline`, "Work offline"). Then say what `./mvnw -o test` proves when it passes on the repaired reactor.

---

Offline mode forbids every remote lookup, so only the reason changes: `… 4.1.99 (absent): Cannot access central (https://repo.maven.apache.org/maven2) in offline mode and the artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 has not been downloaded from it before.` The parent is still missing. When `./mvnw -o test` passes, every artifact the build needs is already in `~/.m2`, so the build needs no network: a useful check before a flight or on a locked-down CI runner.
:::

## A green validate proves less than you think

With the parent fixed, `./mvnw validate` is green with two breaks in place, and Figure 43.1 says why. `validate` never needs the compile classpath, so it never resolves `commons-text`; and it builds only what is in the reactor. The clue opens every build not run with `-q`:

```text
[INFO] Reactor Build Order:
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger Core                                                        [jar]
```

Two projects, where lesson 07 left three.

:::yourturn Break (c): the module that left
Run the checks' command: `./mvnw -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false`. (a) First `[ERROR]`? (b) Stage? (c) Find the cause without downloading anything. (d) Fix it.

---

(a) `[ERROR] [ERROR] Could not find the selected project in the reactor: ledger-app @`, repeated without the doubled prefix on the next line.

(b) Stage 2, reactor selection: Maven has not resolved or compiled anything yet.

(c) `-pl` ("Comma-delimited list of specified reactor projects to build instead of all projects") selects from the reactor, and the reactor is the parent plus its `<modules>`. A plain `./mvnw validate` lists only `Ledger API (parent)` and `Ledger Core`, and `./mvnw -q -N help:evaluate -Dexpression=project.modules -DforceStdout` prints, after four JDK `sun.misc.Unsafe` warnings from a library inside the help plugin, a `<strings>` element holding one `<string>ledger-core</string>`. `ledger-app/pom.xml` is on disk, but no `<module>` line points at it, so Maven never reads it.

(d) Put `<module>ledger-app</module>` back under `<modules>` in `pom.xml`.
:::

A quiet build is not a complete one: `-q` ("Quiet output - only show errors") drops the `Reactor Build Order:` block, and the course checks run with `-q`. When a module "disappears", run without `-q` and count the projects.

Stage 2 also decides what comes along with the module you select. Forgetting lesson 07's `-am` ("also build projects required by the list") looks like a download problem.

:::worked Building one module alone
On the repaired reactor, you run `./mvnw -pl ledger-app test` to save time.

**Solution.**

| step | what you see or do |
|---|---|
| first line | `[ERROR] Failed to execute goal on project ledger-app: Could not resolve dependencies for project dev.ledger:ledger-app:jar:0.1.0-SNAPSHOT`, then `dependency: dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT (compile)` and `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT` |
| stage | 4, dependency resolution |
| command | `ls ~/.m2/repository/dev/ledger` printed `No such file or directory` |
| fix | add `-am` |

Without `-am`, Maven looks for `ledger-core` in `~/.m2`, and this course never runs `install` (Figure 43.5).
:::

```diagram
{
  "figure": "43.5",
  "caption": "Without `-am`, `ledger-app` looks for `ledger-core` in `~/.m2`, where nothing in this course ever installed it.",
  "look": "Look at where the arrow from ledger-app ends: inside the reactor in (a), in ~/.m2 in (b). The POMs are identical in both panels; only the command line changed.",
  "type": "panels",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Ledger module" },
    { "role": "infra", "label": "local repository" },
    { "box": "dashed", "label": "not used" },
    { "line": "accent", "label": "the lookup that fails" }
  ],
  "panels": [
    { "title": "(a) `-pl ledger-app -am`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "app", "label": "ledger-app", "x": 20, "y": 30, "w": 190, "h": 34, "role": "backend", "mono": true },
        { "id": "core", "label": "ledger-core", "sub": "built first", "x": 20, "y": 130, "w": 190, "h": 42, "role": "backend", "mono": true },
        { "id": "m2", "label": "~/.m2/repository", "sub": "no dev/ledger folder", "x": 20, "y": 230, "w": 190, "h": 42, "role": "infra", "mono": true, "dashed": true }
      ],
      "edges": [
        { "from": "app", "to": "core", "label": "needs ledger-core" }
      ],
      "groups": [ { "label": "reactor", "nodes": ["app", "core"] } ] } },
    { "title": "(b) `-pl ledger-app`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "app", "label": "ledger-app", "x": 20, "y": 30, "w": 190, "h": 34, "role": "backend", "mono": true },
        { "id": "core", "label": "ledger-core", "sub": "not in the reactor", "x": 20, "y": 130, "w": 190, "h": 42, "role": "backend", "mono": true, "dashed": true },
        { "id": "m2", "label": "~/.m2/repository", "sub": "no dev/ledger folder", "x": 20, "y": 230, "w": 190, "h": 42, "role": "infra", "mono": true }
      ],
      "edges": [
        { "from": "app", "to": "m2", "label": "0.1.0-SNAPSHOT?", "mono": true, "style": "accent", "labelPos": 0.72, "via": [ { "x": 0, "y": 47 }, { "x": 0, "y": 251 } ] }
      ],
      "groups": [ { "label": "reactor", "nodes": ["app"] } ] } }
  ]
}
```

With the reactor whole, the check command meets the last break.

:::yourturn Break (b): the version that was never released
With (a) and (c) fixed, run the check command again. (a) First `[ERROR]`, and the warning before it? (b) Reproduce it in the module that owns it. (c) Why did `validate` pass? (d) Fix it; what does the last line offer?

---

(a) `[ERROR] Failed to execute goal on project ledger-core: Could not resolve dependencies for project dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT`, then `dependency: org.apache.commons:commons-text:jar:1.99.0 (compile)` and `Could not find artifact org.apache.commons:commons-text:jar:1.99.0 in central`. Before it: `[WARNING] The POM for org.apache.commons:commons-text:jar:1.99.0 is missing, no dependency information available`.

(b) `./mvnw -pl ledger-core compile` fails the same way in `ledger-core` alone (so does `dependency:resolve`). `dependency:tree` does not: it reads POMs only, so it prints the warning, a `commons-text:jar:1.99.0:compile` node and `BUILD SUCCESS`. A tree shows where a version came from; only a goal that needs the jar proves it exists.

(c) Dependencies are resolved only when a plugin needs the classpath; the first such plugin is the compiler in stage 4, and `validate` ends before it.

(d) `<version>1.15.0</version>`, the release lesson 08 chose. The last line, `mvn <args> -rf :ledger-core`, is the **resume hint**: `-rf` ("Resume reactor from specified project") restarts the reactor at the module that failed instead of at the top. The check command then passes with `Tests run: 2` in `dev.ledger.LedgerApplicationTests`.
:::

Stage 3 fails when a plugin cannot be downloaded.

:::worked A plugin version that does not exist
Someone pins lesson 02's enforcer plugin by adding `<version>3.99.0</version>` under its `<artifactId>` in `pom.xml`.

**Solution.**

| step | what you see or do |
|---|---|
| first line | `[ERROR] Plugin org.apache.maven.plugins:maven-enforcer-plugin:3.99.0 or one of its dependencies could not be resolved:` then `Could not find artifact org.apache.maven.plugins:maven-enforcer-plugin:jar:3.99.0 in central` |
| stage | 3, plugin resolution |
| command | `./mvnw -q -N help:effective-pom -Doutput=target/effective-pom.xml` and search for `maven-enforcer-plugin`: line 10117 says `3.6.3` (the parent's `<pluginManagement>`), line 10344 says `3.99.0` (yours) |
| fix | delete your `<version>` and inherit 3.6.3 |

The effective POM still builds, because plugins are downloaded only when about to run. Central's `maven-metadata.xml` lists `<release>3.7.0</release>`; 3.99.0 never existed, and your value beat the managed one.
:::

## When the compiler does not run

In stages 4 and 5 Maven only relays what javac and JUnit said, and sometimes javac does not run at all. Delete the `commons-text` `<dependency>` from `ledger-core/pom.xml` after a green build, then run `./mvnw test`:

```text
[INFO] Nothing to compile - all classes are up to date.
[ERROR]   AccountServiceNormalisationTest.ownerNamesAreTrimmedAndCapitalised:31 » NoClassDefFound org/apache/commons/text/WordUtils
[ERROR]   AccountServiceTest.openAccountStampsTheOpeningTimeFromTheInjectedClock:36 » NoClassDefFound org/apache/commons/text/WordUtils
```

The compiler plugin recompiles only when a source file is newer than its class in `target/classes`. No `.java` file changed, so it kept `AccountService.class`, which still refers to `WordUtils`; the jar is gone, so the JVM fails when a test calls `openAccount`. JUnit counts this as an **error** (an unexpected exception), not a **failure** (an assertion that did not hold). `./mvnw clean test` deletes `target/` first, javac runs, and the real problem appears:

```text
[ERROR] …/ledger-core/src/main/java/dev/ledger/account/AccountService.java:[8,31] package org.apache.commons.text does not exist
[ERROR] …/ledger-core/src/main/java/dev/ledger/account/AccountService.java:[44,30] cannot find symbol
```

```diagram
{
  "figure": "43.6",
  "caption": "Removing a jar changes no `.java` file, so the compiler keeps the old classes and the failure surfaces late, in the tests.",
  "look": "Look at javac in panel (a): it is dashed because it never ran. The error in (a) is real but late; clean moves it to the stage where it belongs.",
  "type": "panels",
  "width": 520,
  "legend": [
    { "role": "infra", "label": "files" },
    { "role": "build", "label": "Maven step" },
    { "role": "failure", "label": "what you see" },
    { "box": "dashed", "label": "skipped or deleted" },
    { "box": "accent", "label": "runs again after clean" }
  ],
  "panels": [
    { "title": "(a) `./mvnw test`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "AccountService.java", "sub": "unchanged", "x": 10, "y": 0, "w": 210, "h": 40, "role": "infra", "mono": true },
        { "id": "javac", "label": "javac", "sub": "Nothing to compile", "x": 10, "y": 76, "w": 210, "h": 40, "role": "build", "dashed": true },
        { "id": "cls", "label": "target/classes", "sub": "old AccountService.class", "x": 10, "y": 152, "w": 210, "h": 40, "role": "infra", "mono": true },
        { "id": "out", "label": "NoClassDefFound in 2 tests", "x": 10, "y": 228, "w": 210, "h": 34, "role": "failure" }
      ],
      "edges": [
        { "from": "src", "to": "javac" },
        { "from": "javac", "to": "cls", "style": "dashed" },
        { "from": "cls", "to": "out", "label": "no jar at test time" }
      ] } },
    { "title": "(b) `./mvnw clean test`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "src", "label": "AccountService.java", "sub": "unchanged", "x": 10, "y": 0, "w": 210, "h": 40, "role": "infra", "mono": true },
        { "id": "javac", "label": "javac", "sub": "compiles 7 files", "x": 10, "y": 76, "w": 210, "h": 40, "role": "build", "accent": true },
        { "id": "cls", "label": "target/classes", "sub": "deleted by clean", "x": 10, "y": 152, "w": 210, "h": 40, "role": "infra", "mono": true, "dashed": true },
        { "id": "out", "label": "package … does not exist", "x": 10, "y": 228, "w": 210, "h": 34, "role": "failure" }
      ],
      "edges": [
        { "from": "src", "to": "javac" },
        { "from": "javac", "to": "out", "label": "stage 4", "labelPos": 0.75, "via": [ { "x": 236, "y": 96 }, { "x": 236, "y": 245 } ] }
      ] } }
  ]
}
```

:::trap Nothing to compile is not proof that the code compiles
It means "no source file is newer than its class", nothing more. After a POM change (a removed dependency, a new Java release), run `./mvnw clean` before you trust the result: it is the refresh for `target/`.
:::

A genuine test failure reads differently.

:::worked A test that fails
`AccountService` is changed to call `WordUtils.capitalize` instead of `capitalizeFully`. Run `./mvnw test`.

**Solution.**

| step | what you see or do |
|---|---|
| first line | `[ERROR] Tests run: 2, Failures: 1, Errors: 0, Skipped: 0 … <<< FAILURE! -- in dev.ledger.account.AccountServiceNormalisationTest` |
| the assertion | `expected: "Alice Smith"` / `but was: "Alice SMITH"` |
| stage | 5; the goal line ends `There are test failures.` |
| command | `./mvnw -pl ledger-core test -Dtest=AccountServiceNormalisationTest` re-runs one class (4 s here); the full report is in `ledger-core/target/surefire-reports/` |
| fix | `capitalizeFully` again: `capitalize` upper-cases first letters and leaves `SMITH` alone |

The report file keeps the assertion and stack trace after the console has scrolled away.
:::

:::tryit Break a test, then resume
On the repaired reactor, make the `capitalize` change above and run `./mvnw test`.

**Predict first.** Which modules end as `SUCCESS`, `FAILURE` and `SKIPPED`, and what does the last `[ERROR]` line tell you to run?

**Where to look.** The `Reactor Summary` block and the last line, `mvn <args> -rf :ledger-core`. Restore with `git checkout -- ledger-core/src/main/java/dev/ledger/account/AccountService.java`, then run `./mvnw test -rf :ledger-core`: it starts at `Ledger Core`.
:::

## The IDE keeps its own copy

VS Code's Java support (the Red Hat extension, which runs a **Java language server**) imports the POMs into its own workspace. After a POM edit that copy can be stale: `import org.apache.commons.text.WordUtils` is red while `./mvnw test` passes. `./mvnw` re-reads the POMs every run, so the terminal is the reference. In the IDE:

1. **Java: Reload Projects** (Command Palette) "forces project configuration / classpath updates (eg. dependency changes or Java compilation level), according to the project build descriptor".
2. **Java: Clean Java Language Server Workspace** when a reload is not enough; **Java: Open Java Language Server Log File** shows the server's errors.
3. `"java.configuration.updateBuildConfiguration": "automatic"` (or `disabled`, `interactive`) re-imports on every POM save.

:::keyidea Refresh the copy that is stale
"Refresh" is three operations on three copies: `-U` re-asks the remote for `~/.m2`, `clean` rebuilds `target/`, **Java: Reload Projects** re-imports the POMs into the IDE. Name the stale copy before you pick one (Figure 43.7).
:::

```diagram
{
  "figure": "43.7",
  "caption": "Each refresh rebuilds one stale copy from its own source, so the first question is which copy is stale.",
  "look": "Look at the three arrows: none crosses to another column. -U never fixes the IDE, and Reload Projects never fixes ~/.m2.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "source of truth" },
    { "role": "infra", "label": "cached copy" },
    { "line": "accent", "label": "this section's refresh" }
  ],
  "nodes": [
    { "id": "pom", "label": "pom.xml files", "x": 0, "y": 0, "w": 160, "h": 34, "role": "backend", "mono": true },
    { "id": "central", "label": "Maven Central", "x": 180, "y": 0, "w": 160, "h": 34, "role": "backend" },
    { "id": "src", "label": "src/main/java", "x": 360, "y": 0, "w": 160, "h": 34, "role": "backend", "mono": true },
    { "id": "ide", "label": "IDE project model", "sub": "stale after a POM edit", "x": 0, "y": 120, "w": 160, "h": 44, "role": "infra" },
    { "id": "m2", "label": "~/.m2/repository", "sub": "remembers 'not found'", "x": 180, "y": 120, "w": 160, "h": 44, "role": "infra", "mono": true },
    { "id": "tgt", "label": "target/classes", "sub": "old classes survive", "x": 360, "y": 120, "w": 160, "h": 44, "role": "infra", "mono": true }
  ],
  "edges": [
    { "from": "pom", "to": "ide", "label": "Reload Projects", "style": "accent" },
    { "from": "central", "to": "m2", "label": "-U", "mono": true },
    { "from": "src", "to": "tgt", "label": "clean", "mono": true }
  ]
}
```

One environment problem remains.

:::yourturn A teammate's JDK
A teammate pastes `[ERROR] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion failed with message:` followed by `Detected JDK /Library/Java/JavaVirtualMachines/amazon-corretto-11.jdk/Contents/Home is version 11.0.24 which is not in the allowed range [21,).` (a) Stage and plugin? (b) Which command shows the JDK Maven really uses? (c) What do they change?

---

(a) Stage 3: lesson 02's `maven-enforcer-plugin` rule `requireJavaVersion [21,)` in the parent POM, run at `validate`. (b) `./mvnw -v`, which prints `Java version: …, runtime: …`; the wrapper takes `JAVA_HOME` first, then the `java` on `PATH`. (c) Point `JAVA_HOME` at JDK 21 or newer (`source scripts/env.sh` selects JDK 25, or `export JAVA_HOME=$(/usr/libexec/java_home -v 25)`) and re-run `./mvnw -v` until it reports it. A `JAVA_HOME` that is not a JDK at all fails even earlier, in the wrapper: `The JAVA_HOME environment variable is not defined correctly`.
:::

## A project can carry its own defaults

:::jargon .mvn/maven.config, .mvn/jvm.config
Files in `apps/ledger-api/.mvn/`, committed with the code. `maven.config` holds options added to every run; since Maven 3.9.0 "each single argument must be put on a new line". `jvm.config` holds options for the JVM running Maven itself, such as `-Xmx1g`; in Maven 3, `MAVEN_OPTS` wins when both set one.
:::

Ledger's gets `--batch-mode`, `--no-transfer-progress` and `--fail-at-end` ("allow all non-impacted builds to continue"), so a larger reactor reports every independent failure in one run.

## Your task

:::recipe
Work in `apps/ledger-api`; diagnose each break from its first line, not from the diff.

1. **Break (a).** `./mvnw validate` twice, then `-e`; fix the parent version in `pom.xml`.
2. **Break (c).** `./mvnw -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false`; read a plain `./mvnw validate`'s `Reactor Build Order:`; fix `<modules>`.
3. **Break (b).** Step 2 again; reproduce with `./mvnw -pl ledger-core compile`; fix `commons-text` in `ledger-core/pom.xml`. Step 2 now ends in `BUILD SUCCESS`.
4. **Effective POM.** `./mvnw -N help:effective-pom -Doutput=target/effective-pom.xml`; find `spring-boot-starter-parent` and `4.1.2`.
5. **Defaults.** Add `--batch-mode` and `--fail-at-end` to the existing `.mvn/maven.config`, one per line. `.mvn/jvm.config`: `-Xmx1g`.
6. **`TROUBLESHOOTING.md`.** A table `| Symptom | Diagnostic command | Cause | Fix |`: one row per break, quoting "Non-resolvable parent POM", "Could not resolve dependencies" and "Could not find the selected project", plus rows for `-U`, `-X`, `help:effective-pom`, `dependency:tree`. Later lessons drop this file; keep a copy.
7. **IDE.** **Java: Reload Projects**; `AccountService.java` shows no red imports.
8. **Check.** The course UI's **Check** button, or `npm run check -- 43 --repo practice`.
:::

Checked: step 2's command runs `Tests run: 2` in `dev.ledger.LedgerApplicationTests`. **Check** runs `validate`, step 2 plus a test-ran guard, step 4's search, and `lab-shape.mjs` (the POM repairs; the `.mvn` files and table when `TROUBLESHOOTING.md` exists).

:::answers
1. `~/.m2` changed. The first run wrote a `.lastUpdated` marker recording that Central had no 4.1.99; the second run read it and never asked Central.
2. `validate` ends before the stages that would fail: it builds only the reactor, which no longer listed `ledger-app`, and never resolves the compile classpath, so `commons-text` waits for `compile`.
3. Removing a jar changes no source, so `./mvnw test` kept the old `AccountService.class` and failed at test time; `clean` deleted it, javac ran and reported `package org.apache.commons.text does not exist`.

*Maven reports the first stage that failed, from the copy it trusted; find the stage, then find the copy.*
:::

## Takeaways

1. The first `[ERROR]` or `[FATAL]` line that names your project is the diagnosis. Its words name the stage that failed, and an early stage hides every break behind it.
2. Each stage has one command that shows what Maven saw: the line and column, `help:effective-pom`, `-e`, the `Reactor Build Order`, `dependency:tree`, the surefire report, `./mvnw -v`.
3. "Refresh" is three operations on three copies: `-U` for `~/.m2`, `clean` for `target/`, **Java: Reload Projects** for the IDE. The terminal build is the reference.

## Suggested reading

- [Maven command line options](https://maven.apache.org/ref/current/maven-embedder/cli.html): every flag quoted here.
- [Configuring Apache Maven](https://maven.apache.org/configure.html): `.mvn/maven.config`, `.mvn/jvm.config`, `MAVEN_OPTS`.
- [Guide to configuring Maven](https://maven.apache.org/guides/mini/guide-configuring-maven.html): where `~/.m2/repository` comes from.
- [Maven Help Plugin](https://maven.apache.org/plugins/maven-help-plugin/): `effective-pom`, `effective-settings`, `describe`, `evaluate`.
- [dependency:analyze](https://maven.apache.org/plugins/maven-dependency-plugin/analyze-mojo.html): unused and undeclared dependencies, from bytecode; it calls every Spring Boot starter "unused".
- [Project inheritance](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance): `<parent>` and `<relativePath>`, behind break (a).
- [Maven Resolver: local repository](https://maven.apache.org/resolver/local-repository.html): `*.lastUpdated` and which errors are cached.
- [VS Code: Java project management](https://code.visualstudio.com/docs/java/java-project) and [the Red Hat Java extension](https://github.com/redhat-developer/vscode-java): the reload and clean commands.
