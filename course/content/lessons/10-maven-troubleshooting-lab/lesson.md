---
id: "10"
slug: "10-maven-troubleshooting-lab"
title: "Maven troubleshooting lab: reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh"
phase: 1
minutes: 90
format: 3
concepts:
  - { name: "Maven — Command line options (-e, -X, -U, -o, -q, -B, -ntp, -fae, -rf, -pl, -am, -N)", url: "https://maven.apache.org/ref/current/maven-embedder/cli.html" }
  - { name: "Maven — Configuring Apache Maven (.mvn/maven.config, .mvn/jvm.config, MAVEN_OPTS)", url: "https://maven.apache.org/configure.html" }
  - { name: "Maven Help Plugin (effective-pom, effective-settings, describe, evaluate)", url: "https://maven.apache.org/plugins/maven-help-plugin/" }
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
prereqs: ["09"]
figures: 7
deferred:
  - { what: "where Maven looks for jars besides Central (mirrors, company repositories, `settings.xml`)", where: "lesson 46" }
  - { what: "SNAPSHOT versions that do not update, and why `-U` is the everyday fix for them", where: "lesson 46" }
---

Through lesson 09, Ledger's server grew into a two-module Maven build: a parent POM that inherits Spring Boot's, the modules `ledger-core` and `ledger-app`, and lesson 09's two libraries. Every build so far was green, or red in exactly the way the lesson expected. Real builds break in ways nobody announced, and the message that explains the break is buried in forty lines of output. This lab breaks your server's build in three places at once. You will not be told where. By the end you have read each failure from the line that names its cause, said which part of the build was wrong, repaired all three, and written the method down in a file next to the build so that the next person (or your assistant) can use it.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "maven",
  "builtThrough": "10",
  "figure": "10.1",
  "caption": "This lab is about Maven, the box beside the stack: when the build fails, nothing in the stack has run yet, and every clue comes from Maven.",
  "look": "Look at what is not involved: none of the stack's layers runs during a failed build. A build failure is always a question about Maven's inputs (the POMs, the shelf of jars, your source files), never about the running server."
}
```

Figure 10.1 is the stack again, with Maven in crimson. Until now Maven has mostly been something you asked for a result. In this lab you read its reasoning, because a failed build is Maven telling you which of its inputs it could not use.

## A failed build is an inspector's report

Picture the inspector who checks the branch before it opens. When something is wrong, the report is several pages long: a header, a summary table of every room, a paragraph per problem, and at the end a page of standard advice printed on every report. Only one paragraph says what is actually wrong. A good reader finds that paragraph and ignores the rest until they need it.

A failed Maven build has the same shape. Here is a real one from this project, for a break you will not meet in the lab: someone pinned the enforcer plugin of lesson 03 to a version that was never released (blank lines and timings removed):

```terminal
$ ./mvnw validate
[INFO] Scanning for projects...
[INFO] Reactor Build Order:
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger Core                                                        [jar]
[INFO] Ledger App                                                         [jar]
[INFO] Building Ledger API (parent) 0.1.0-SNAPSHOT                        [1/3]
[WARNING] The POM for org.apache.maven.plugins:maven-enforcer-plugin:jar:3.99.0 is missing, no dependency information available
[INFO] Reactor Summary for Ledger API (parent) 0.1.0-SNAPSHOT:
[INFO] Ledger API (parent) ................................ FAILURE [  0.669 s]
[INFO] Ledger Core ........................................ SKIPPED
[INFO] Ledger App ......................................... SKIPPED
[INFO] BUILD FAILURE
[ERROR] Plugin org.apache.maven.plugins:maven-enforcer-plugin:3.99.0 or one of its dependencies could not be resolved:
[ERROR] 	Could not find artifact org.apache.maven.plugins:maven-enforcer-plugin:jar:3.99.0 in central (https://repo.maven.apache.org/maven2)
[ERROR] -> [Help 1]
[ERROR] To see the full stack trace of the errors, re-run Maven with the -e switch.
[ERROR] Re-run Maven using the -X switch to enable full debug logging.
[ERROR] For more information about the errors and possible solutions, please read the following articles:
[ERROR] [Help 1] http://cwiki.apache.org/confluence/display/MAVEN/PluginResolutionException
```

Read it in four bands, top to bottom.

The **header** says what Maven was about to do: the list of modules in build order (lesson 08's reactor) and which module it started. It tells you how far Maven got.

The **summary** is the table of rooms: one line per module, marked success, failure or skipped. A module is skipped when a module it leans on failed; building it would mean building on something known to be broken. The summary tells you where, never why.

The **cause** is the first error line after the words BUILD FAILURE that names something in your project or something it needs. Here it says that the enforcer plugin at version 3.99.0 could not be found in Central, the warehouse of lesson 02.

The warning line higher up was an early hint of the same thing. Warnings are worth a glance, but they never replace the cause line.

The **footer** is the standard advice. It is printed after every failure and says nothing about this one: switches that print more detail, a link to a general wiki page about the kind of error, and in multi-module builds a line about resuming. You read it only when the cause line is not enough.

```diagram
{
  "figure": "10.2",
  "type": "stack",
  "width": 500,
  "caption": "A failed build reads in four bands, and only one of them says what is wrong.",
  "look": "Look at the crimson band: it sits below BUILD FAILURE and above the footer, and in a long log it is the only part worth reading first. The summary above it says where; it never says why.",
  "legend": [
    { "role": "neutral", "label": "context" },
    { "role": "failure", "label": "the diagnosis" },
    { "role": "build", "label": "standard advice" }
  ],
  "layers": [
    { "id": "h", "label": "Header", "sub": "Reactor Build Order · Building …", "role": "neutral" },
    { "id": "s", "label": "Summary", "sub": "SUCCESS · FAILURE · SKIPPED per module", "role": "neutral" },
    { "id": "c", "label": "Cause", "sub": "first [ERROR] / [FATAL] that names a thing", "role": "failure", "accent": true },
    { "id": "f", "label": "Footer", "sub": "-e · -X · [Help 1] · resume hint", "role": "build" }
  ],
  "side": [
    { "layer": "h", "text": "how far Maven got" },
    { "layer": "s", "text": "where it failed" },
    { "layer": "c", "text": "why it failed" },
    { "layer": "f", "text": "printed on every failure" }
  ]
}
```

:::keyidea Read the first line that names a cause
In a failed build, find the first `[ERROR]` or `[FATAL]` line that names an artifact, a file or a module, and read it word by word before anything else. Everything below it is mostly the same problem restated, and the footer is the same on every failure. A generic header such as "Some problems were encountered while processing the POMs:" is not the cause; the line after it is.
:::

## The build has stages, and the cause names its stage

The cause line tells you what is wrong. To fix it you also need to know where to look, and for that it helps to know that Maven works in a fixed order and stops at the first stage that fails.

Think of the contractor's day again. Before any trade arrives, the contractor reads the plans, including head office's plan the branch's plan builds on. Then the contractor decides which sections of the building are part of today's job. Then the tradespeople are called in, then the parts are ordered and the building work starts, and at the end comes the inspection. If the plans cannot be read, nobody orders a single part, so a wrong part number in the plans stays invisible until the plans are fixed.

Maven's order, for the commands you use, is:

1. **Read the POMs.** Parse each file, fetch every parent (lesson 03's chain), check that every dependency has a version. This builds the model: Maven's picture of the project after inheritance, the effective POM of lesson 03.
2. **Choose the reactor.** Decide which modules take part, from the parent's module list and the module-selection options of lesson 08.
3. **Fetch the plugins and run the early phases.** Each job in the lifecycle is done by a plugin (lesson 03), which is itself a jar that may have to be downloaded. `validate` runs here, with lesson 03's enforcer rule.
4. **Fetch the dependencies and compile.** Only when a plugin needs the classpath, the compiler being the first, does Maven resolve lesson 09's dependency tree and download what is missing.
5. **Test.** The tests run on what was compiled.

These stages are not the lifecycle phases of lesson 02, even though lesson 02 described a phase as "one stage of the build". They are Maven's own order of work around the phases: stages 1 and 2 happen before any phase runs, and stages 3 to 5 are where the phases you asked for (validate, compile, test) do their jobs. "Stage" is this lab's word, not Maven's.

```diagram
{
  "figure": "10.3",
  "caption": "Maven fails in the stage it has reached, and a failure in an early stage hides every break in the later ones.",
  "look": "Look at stage 1, the crimson one: a broken parent stops Maven there, so a missing module (stage 2) or a missing jar (stage 4) cannot show until it is fixed. Nothing in the log says that more breaks are waiting.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Maven stage" },
    { "box": "accent", "label": "where an early break stops Maven" }
  ],
  "layers": [
    { "id": "s1", "label": "1  read the POMs", "sub": "parse XML · fetch the parent · check versions", "role": "build", "accent": true },
    { "id": "s2", "label": "2  choose the reactor", "sub": "<modules> · -pl · -am", "role": "build" },
    { "id": "s3", "label": "3  fetch plugins, run validate", "sub": "plugin jars · enforcer rule (lesson 03)", "role": "build" },
    { "id": "s4", "label": "4  fetch dependencies, compile", "sub": "lesson 09's tree · javac", "role": "build" },
    { "id": "s5", "label": "5  test", "sub": "the test runner runs JUnit", "role": "build" }
  ],
  "arrows": [
    { "from": "s1", "to": "s2", "label": "model" },
    { "from": "s2", "to": "s3", "label": "module list" },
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

Each stage fails in its own words, and Figure 10.3 puts the usual words beside each stage. The enforcer example above failed in stage 3, with "Plugin … could not be resolved". That tells you more than "something is broken": the POMs were read and the reactor was chosen, so the fault is in the plugin's coordinates, and the place to look is wherever a plugin version is written.

Two consequences follow, and the lab is built on both.

**An early break hides later ones.** Fix the first, and the next one may only now appear. The second failure is not caused by your fix; it was there all along.

**A green early phase proves little.** `./mvnw validate` stops after stage 3. It never fetches lesson 09's dependencies and never compiles, so a dependency version that does not exist passes `validate` without a word.

:::worked Locate the stage
Three first lines, each from this project. For each, name the stage and the file you would open first.
(a) `[FATAL] Non-parseable POM …/apps/ledger-api/pom.xml: end tag name </modul> must match start tag name <module> from line 30 … @ line 30, column 31`
(b) `[ERROR] 'dependencies.dependency.version' for org.apache.commons:commons-text:jar is missing. @ line 32, column 17`
(c) `[ERROR] Tests run: 2, Failures: 1, Errors: 0, Skipped: 0 … <<< FAILURE! -- in dev.ledger.account.AccountServiceNormalisationTest`

**Solution.**

| | Stage | What the words say | Open first |
|---|---|---|---|
| (a) | 1, reading the POMs | the XML itself is broken: a closing tag is misspelled | the parent `pom.xml` at line 30, column 31 |
| (b) | 1, checking versions | a dependency has no version and no list supplies one (lesson 09) | the POM that declares `commons-text`, at line 32 |
| (c) | 5, test | everything built; a test's expectation did not hold | the test report and the code it tests |

In (a) and (b) the message even gives the line and column. In (c) the build machinery is fine; the problem is behaviour, and the next lines of the log print what the test expected and what it got.
:::

### Break one: run it and read it

Now the lab. When you press Start lesson, the course changes two of your POMs. Do not look at what changed (no `git diff`): the point is to find each break from the build's own words. From `apps/ledger-api`:

:::yourturn Break one
Run `./mvnw validate`. (a) Copy the first line that names a cause. (b) Which stage failed? (c) What is missing, and where did Maven look for it? (d) Fix it, and run `./mvnw validate` again.
---
(a) On a machine that never tried this before, Maven prints `[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:0.1.0-SNAPSHOT: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): Could not find artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 in central (https://repo.maven.apache.org/maven2) and 'parent.relativePath' points at no local POM @ line 8, column 11`. (If yours says "during a previous attempt" instead, the next section explains why; the cause is the same.)

(b) Stage 1: Maven could not even build the model, because the parent is part of it.

(c) The parent POM `spring-boot-starter-parent` at version 4.1.99. The parent's `<relativePath/>` is empty, which (lesson 03) means "not on disk; look in the repositories", so Maven looked on your shelf, then in Central, and found it in neither. Spring Boot 4.1.99 was never released.

(d) In the parent block of the server's parent POM, put the version back to 4.1.2, the one every earlier lesson used. `./mvnw validate` is now green. Hold that thought: two breaks are still in place, and `validate` cannot see them.
:::

```diagram
{
  "figure": "10.4",
  "caption": "Ledger's POM reaches Spring Boot's list through two parents, and each parent is fetched from the shelf or Central, never from disk.",
  "look": "Look at the dashed BOM: with 4.1.99 requested, Maven never reads it. The whole chain of lesson 03 stops at the crimson lookup, the one question Central cannot answer.",
  "type": "tree",
  "direction": "down",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "our POM" },
    { "role": "build", "label": "Spring Boot's POMs" },
    { "role": "infra", "label": "repository" },
    { "box": "dashed", "label": "never read" },
    { "box": "accent", "label": "where it breaks" }
  ],
  "root": { "label": "apps/ledger-api/pom.xml", "role": "backend", "mono": true, "children": [
    { "label": "spring-boot-starter-parent", "sub": "4.1.99 requested", "role": "build", "mono": true, "edge": "<parent>", "children": [
      { "label": "spring-boot-dependencies", "sub": "the BOM of lesson 09", "role": "build", "mono": true, "dashed": true, "edge": "<parent>" }
    ] },
    { "label": "~/.m2/repository", "sub": "not on the shelf", "role": "infra", "mono": true, "edge": "looked up in", "children": [
      { "label": "Maven Central", "sub": "has no 4.1.99", "role": "infra", "accent": true, "edge": "on a miss" }
    ] }
  ] }
}
```

### The shelf remembers a failed order

Run the broken build a second time, before fixing it, and the cause line changes although you changed nothing:

```terminal
[FATAL] Non-resolvable parent POM … spring-boot-starter-parent:pom:4.1.99 (absent): org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 was not found in https://repo.maven.apache.org/maven2 during a previous attempt. This failure was cached in the local repository and resolution is not reattempted until the update interval of central has elapsed or updates are forced …
```

The POM did not change; your shelf did. When the first run failed to find the parent, Maven left a small note on the shelf where the parent would have been: `~/.m2/repository/org/springframework/boot/spring-boot-starter-parent/4.1.99/spring-boot-starter-parent-4.1.99.pom.lastUpdated`. It is a text file that says, in effect, "asked Central at this time; not found". On the second run Maven reads the note and does not ask Central again until a waiting period has passed, normally a day. A stockroom clerk who wrote "out of stock, asked this morning" on the empty shelf would behave the same way.

The forced re-ask is the option `-U` ("update"): `./mvnw -U validate` ignores the notes and asks Central again, and prints the first-run wording. It cannot make 4.1.99 exist. It is the right tool when the warehouse really changed since you last asked: a version published an hour ago, or a network that was down. Lesson 46 comes back to it for versions that change on purpose.

```diagram
{
  "figure": "10.5",
  "caption": "A failed download is remembered on the shelf, so the second run never reaches Central until -U forces it to.",
  "look": "Look at panel (b): there is no arrow to Central. The changed message comes from that missing arrow, not from anything Central said.",
  "type": "panels",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "repository" },
    { "box": "dashed", "label": "not asked" },
    { "line": "accent", "label": "the forced re-ask" }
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
        { "id": "l", "label": "~/.m2", "sub": "note found", "x": 0, "y": 80, "w": 150, "h": 40, "role": "infra", "mono": true },
        { "id": "c", "label": "Central", "sub": "never asked", "x": 0, "y": 168, "w": 150, "h": 40, "role": "infra", "dashed": true }
      ],
      "edges": [
        { "from": "m", "to": "l", "label": "look up" }
      ] } },
    { "title": "(c) with -U", "spec": { "type": "boxes",
      "nodes": [
        { "id": "m", "label": "./mvnw -U", "x": 0, "y": 0, "w": 150, "h": 32, "role": "build", "mono": true },
        { "id": "l", "label": "~/.m2", "sub": "note ignored", "x": 0, "y": 80, "w": 150, "h": 40, "role": "infra", "mono": true },
        { "id": "c", "label": "Central", "sub": "asked again", "x": 0, "y": 168, "w": 150, "h": 40, "role": "infra" }
      ],
      "edges": [
        { "from": "m", "to": "l", "label": "look up" },
        { "from": "l", "to": "c", "label": "ask again", "style": "accent" }
      ] } }
  ]
}
```

:::trap A refresh is not a repair
"Delete `~/.m2` and rebuild" is the most common advice on the internet for any Maven error, and assistants repeat it. The shelf holds every jar every project on your machine has downloaded, hundreds of megabytes of good parts, and deleting it cannot make a missing version exist. If one download is really damaged, delete that one version's folder. If the warehouse changed, use `-U`. If the version does not exist, fix the version.
:::

## Green is not healthy

With the parent fixed, `./mvnw validate` prints `BUILD SUCCESS`. Two breaks are still in place. Figure 10.3 says why that is possible: `validate` ends at stage 3, and the other two breaks live in stages a validate run either never reaches or never looks at.

The course's own check for this lab builds the app module and the module it leans on, and runs one test (the lesson-02 test, chosen by its tag so the run stays short):

```bash
./mvnw -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false
```

Read it as "build `ledger-app` and what it needs, and run only lesson 02's test". The last two options select the test by its tag and silence a complaint the test runner makes only when tests are picked by name (`-Dtest`), so the second changes nothing here; you copy them, you do not need to remember them.

:::yourturn Break two
Run that command. (a) Copy the first line that names a cause. (b) Which stage failed? (c) `ledger-app/pom.xml` is still on disk. Find out, without downloading anything, why Maven cannot find the module. (d) Fix it.
---
(a) `[ERROR] [ERROR] Could not find the selected project in the reactor: ledger-app @`, repeated on the next line without the doubled prefix.

(b) Stage 2, choosing the reactor. Nothing was downloaded or compiled.

(c) `-pl` chooses from the reactor, and the reactor is the parent plus the modules its `<modules>` list names (lesson 08). Run a plain `./mvnw validate` and read its header:

```terminal
[INFO] Reactor Build Order:
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger Core                                                        [jar]
```

Two projects, where lesson 08 left three. The file exists, but no `<module>` line points at it, so Maven never reads it.

(d) Put the `ledger-app` module line back into the module list of the server's parent POM, after the line for `ledger-core`.
:::

One option hides that clue. `-q` ("quiet") prints only errors, so the `Reactor Build Order` block disappears; the course's checks run with `-q` to keep their output short. When a module seems to have vanished, run without `-q` and count the projects in the header.

:::yourturn Break three
With breaks one and two fixed, run the check command again. (a) Copy the first line that names a cause, and the warning just above the summary. (b) Which stage failed, and in which module? (c) Why did `validate` pass with this break in place? (d) Fix it, and read the last line of the failed log before you rerun.
---
(a) `[ERROR] Failed to execute goal on project ledger-core: Could not resolve dependencies for project dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT`, followed by `dependency: org.apache.commons:commons-text:jar:1.99.0 (compile)` and `Could not find artifact org.apache.commons:commons-text:jar:1.99.0 in central`. The warning before it: `The POM for org.apache.commons:commons-text:jar:1.99.0 is missing, no dependency information available`.

(b) Stage 4, fetching dependencies, in `ledger-core`; `ledger-app` is `SKIPPED` because it leans on `ledger-core`.

(c) `validate` never needs the classpath, so it never fetches dependencies. The version is written in the POM (no list is needed, unlike lesson 09's missing-version error), so stage 1 is satisfied; only stage 4 asks Central for the jar.

(d) Put the `commons-text` version in the core module's POM back to 1.15.0, the release lesson 09 chose. Rerun the check command: it ends in success, with two tests run in lesson 02's test class.

The last line of the failed log was `mvn <args> -rf :ledger-core`, the **resume hint**.

Its option `-rf` ("resume from") restarts a multi-module build at the module that failed instead of at the top, which saves time in a large build.
:::

:::trap A tree is not proof that a jar exists
Lesson 09's tree command reads POMs only. With break three in place, the tree for the core module prints the warning, a line for commons-text 1.99.0, and success, because it never needed the jar itself.

A tree shows which version was chosen and why; only a job that needs the jar, such as compiling, proves the jar exists.
:::

## Three copies that go stale

Two of the lab's surprises came from copies. Maven trusted the shelf's note instead of asking Central. The same thing happens in two more places, and every "refresh" you will ever do is about one of them.

**The workshop floor, the target folder.** The compiler recompiles a source file only when the file is newer than its compiled class. That saves time, and it means a change that touches no Java source file (a dependency removed from a POM) leaves the old classes in place.

Lesson 02 said the target folder is disposable; `./mvnw clean` sweeps it.

:::worked A jar removed, a failure in the wrong place
On the repaired build, someone deletes the `commons-text` dependency from the core module's POM and runs the tests. Then they run the tests again after `clean`. What does each run print, and why do they differ?

**Solution.**

| Command | What you see | Why |
|---|---|---|
| `./mvnw test` | `Nothing to compile - all classes are up to date.`, then two tests fail with `NoClassDefFound org/apache/commons/text/WordUtils` | no `.java` file changed, so the old `AccountService.class`, which uses `WordUtils`, was kept; the jar is gone, so the class blows up when a test calls `openAccount` |
| `./mvnw clean test` | `package org.apache.commons.text does not exist`, pointing at the import line of `AccountService.java` | `clean` deleted `target`, the compiler ran, and the problem appears where it belongs: in stage 4, as a compile error |

The first failure is real but late and misleading: it points at a test. The second points at the cause. Put the dependency back before you continue.
:::

```diagram
{
  "figure": "10.6",
  "caption": "Removing a jar changes no .java file, so the compiler keeps the old classes and the failure surfaces late, in the tests.",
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
    { "title": "(a) ./mvnw test", "spec": { "type": "boxes",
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
    { "title": "(b) ./mvnw clean test", "spec": { "type": "boxes",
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

**The IDE's own model.** The editor's Java support (the Red Hat extension in the IDE tab) reads your POMs into a model of its own, to know which classes exist. After a POM edit that model can lag: an import shows red while the terminal build is green. The terminal build reads the POMs fresh on every run, so it is the reference.

In the IDE, the command **Java: Reload Projects** (Command Palette) re-reads the POMs. If that is not enough, the clean-workspace command rebuilds the model from scratch, and a setting can make the IDE reload on every POM save; both are lookup, linked at the end.

```diagram
{
  "figure": "10.7",
  "caption": "Each refresh rebuilds one stale copy from its own source, so the first question is which copy is stale.",
  "look": "Look at the three arrows: none crosses to another column. -U never fixes the IDE, and Reload Projects never fixes the shelf.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "source of truth" },
    { "role": "infra", "label": "cached copy" },
    { "line": "accent", "label": "the IDE's refresh" }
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

:::keyidea Name the stale copy before you refresh
"Refresh" is three different operations on three copies: `-U` re-asks Central instead of trusting the shelf's notes, `clean` throws away `target/` so everything is compiled again, and Reload Projects makes the IDE re-read the POMs. Each fixes only its own copy. Say which copy you suspect, and why, before you run any of them.
:::

## When the short message is not enough

Most failures are settled by the cause line. When they are not, Maven offers three ways to see more, and the footer names two of them. You will not memorise their output; you need to know which question each one answers.

- **`-e`** ("errors") adds the chain of causes behind the error, the Java exceptions Maven caught. For break one it ends with `ArtifactNotFoundException`: Central answered "not found", which is different from a network failure. That distinction decides whether to fix the version or the network.
- **`-X`** ("debug") prints everything Maven decides: which settings it read, which repositories it asked, and for every plugin job the version used and the final value of each setting. One module's compile produced 869 lines on this project. Use it to answer "which value actually won?", and search it rather than read it.
- **`help:effective-pom`** (lesson 03) writes the model Maven built in stage 1. It answers "where does this value come from?" for anything inherited, as long as stage 1 succeeds; with break one in place there is no model to print.

Two more options are useful on their own. **`-o`** ("offline") forbids every network lookup: if a test run with it passes, everything the build needs is already on your shelf.

**`--fail-at-end`** changes what happens after a module fails: instead of stopping, Maven continues with the modules that do not lean on the failed one, so one run shows every independent failure. In Ledger, `ledger-app` leans on `ledger-core`, so it is still skipped; the option pays off in larger builds.

## Checking a fix someone proposes

You will rarely type a fix for a build error from memory. You will paste the error to an assistant, or find an answer online, and decide whether the proposed fix is right. That decision uses everything above: what the cause line says, which stage it came from, which copy might be stale.

:::yourturn Judge the fix
For each error, an assistant proposed a fix. Say whether it is right, and why.

(a) Break two, the module that cannot be found in the reactor. Proposed: "Run `./mvnw install` first so Maven can find ledger-app."

(b) Break three, the commons-text jar that cannot be found. Proposed: "Remove the version line; Spring Boot's dependency management will pick the right version."

(c) Break one, second run ("… during a previous attempt. This failure was cached …"). Proposed: "Your local repository is corrupted. Delete `~/.m2` and run again."

(d) A test fails, expecting "Alice Smith" but getting "Alice SMITH". Proposed: "Add `-DskipTests` to the command to get past it."
---
(a) Wrong. The error is stage 2: `ledger-app` is not in the reactor, because `<modules>` does not list it. Installing copies built jars onto the shelf (lesson 08) and does nothing for the module list; with the module missing, there is nothing to install anyway. The fix is the `<module>` line.

(b) Wrong, and lesson 09 says why: no list covers `commons-text`, so without a version stage 1 fails with `'dependencies.dependency.version' for org.apache.commons:commons-text:jar is missing.` The fix is a version that exists, 1.15.0.

(c) Wrong. The shelf is fine; it remembered a true answer, "4.1.99 does not exist". Deleting it throws away every good jar on the machine and leads to the same first-run error. Fix the version.

(d) Wrong. Skipping tests makes the build green by not inspecting; the officer would still store "Alice SMITH". A failing test is stage 5 telling you about behaviour: read what it expected, then fix the code (here, `capitalize` was used where lesson 09's `capitalizeFully` lowers the rest of each word).
:::

:::tryit With your assistant: one error, two ways to ask
**Predict first.** Recreate break three in a scratch edit (version 1.99.0) and paste only the last ten lines of the failed log to your assistant: the footer and the resume hint. Then paste only the first line that names a cause. Predict which answer will be more specific.

**Where to look.** The footer-only question usually gets generic advice: "run with -e or -X", "check your network", "delete ~/.m2". The cause line gets the actual answer: version 1.99.0 of commons-text does not exist; use a released one. What you paste decides what you get back; paste the cause line and the command you ran. Put 1.15.0 back afterwards.
:::

## A project can carry its own defaults

The last part of the lab makes the build easier to use for everyone who comes after you. A folder `.mvn` next to `./mvnw` can hold two small files that Maven reads on every run in this project, so the options travel with the code instead of living in someone's memory:

- **`.mvn/maven.config`** holds command-line options added to every `./mvnw` run, one option per line (Maven 3.9 requires one per line). Ledger's already has one, which hides the download progress bars. The lab adds `--batch-mode` (no colours or questions, the way the course's checks run) and `--fail-at-end` from the previous section.
- **`.mvn/jvm.config`** holds options for the JVM that runs Maven itself, not your tests and not your server. The lab sets `-Xmx1g`, which caps that JVM at one gigabyte of memory.

The second artefact is `TROUBLESHOOTING.md`, a table beside the build: one row per failure you met, with the symptom (the cause line, quoted), the command that shows more, the cause, and the fix. Writing it is the lab's real exercise. It turns "I fixed it once" into something the next person, or the next assistant you point at the file, can use.

## Your task

:::recipe Diagnose and repair three breaks, then write the method down
Work in `practice/` with the IDE tab's terminal. Diagnose each break from the build's output, not from a diff.

1. Start the lesson: open the Build tab and press **Start lesson**. This breaks two of your POMs in three places.

2. Move into the server folder:

   ```bash
   cd apps/ledger-api
   ```

3. Break one: run `./mvnw validate` twice and compare the two cause lines (the second may say "during a previous attempt"). Fix the version in the `<parent>` block of `pom.xml` (Your turn "Break one"). Run `./mvnw validate` until it is green.

4. Break two: run the check command

   ```bash
   ./mvnw -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false
   ```

   read its cause line, read the `Reactor Build Order` of a plain `./mvnw validate`, and fix `<modules>` in `pom.xml` (Your turn "Break two").

5. Break three: run the check command again, read the cause line, and fix the `commons-text` version in `ledger-core/pom.xml` (Your turn "Break three"). The check command now ends in `BUILD SUCCESS`.

6. Write the effective POM to a file and confirm the parent version it built from:

   ```bash
   ./mvnw -N help:effective-pom -Doutput=target/effective-pom.xml
   grep -n "spring-boot-starter-parent" -A1 target/effective-pom.xml
   ```

   (`-N` keeps it to the parent POM, as in lesson 03; the `grep` prints each matching line and the one after it.) Expect `4.1.2` on the line after the artifactId.

7. Add two lines to the existing `.mvn/maven.config`, so it reads exactly:

   ```text apps/ledger-api/.mvn/maven.config
   --no-transfer-progress
   --batch-mode
   --fail-at-end
   ```

   and create `.mvn/jvm.config` with the single line `-Xmx1g`. These give every run of this build the same options.

8. Create `apps/ledger-api/TROUBLESHOOTING.md` from this skeleton and fill in the Cause and Fix columns in your own words, from what you saw:

   ```markdown apps/ledger-api/TROUBLESHOOTING.md
   # Maven troubleshooting — apps/ledger-api

   Read the first [ERROR]/[FATAL] line that names a cause; name the stage; then run one command.

   | Symptom | Diagnostic command | Cause | Fix |
   |---|---|---|---|
   | `Non-resolvable parent POM … spring-boot-starter-parent:pom:4.1.99` | `./mvnw -e validate` | | |
   | `… during a previous attempt. This failure was cached …` | `./mvnw -U validate` | | |
   | `Could not find the selected project in the reactor: ledger-app` | `./mvnw validate` without -q, read Reactor Build Order | | |
   | `Could not resolve dependencies … commons-text:jar:1.99.0` | `./mvnw -pl ledger-core compile` (`dependency:tree` does not prove the jar exists) | | |
   | "Which value won?" | `./mvnw -X …`, or `./mvnw -N help:effective-pom -Doutput=target/effective-pom.xml` | | |
   | IDE shows red imports, terminal build is green | Java: Reload Projects | | |
   ```

9. In the IDE, run **Java: Reload Projects** from the Command Palette and check that `AccountService.java` shows no red imports.

10. Press **Check my work** at the top of the lesson (from a terminal: `npm run check -- 10` in the course folder). The checks run `validate`, the check command, the effective-POM search, and a script that reads the repaired POMs and, because `TROUBLESHOOTING.md` exists, the two `.mvn` files and the table.

Later lessons start from lesson 09's state, not from this lab's, so `TROUBLESHOOTING.md` and the two config lines will not be in your copy from lesson 11 on. Keep a copy of the file somewhere outside `practice/` if you want it.
:::

## Takeaways

1. A failed build is read from the first `[ERROR]` or `[FATAL]` line that names a cause; the summary says where, the footer is printed on every failure, and a generic header is not the cause.
2. Maven works in stages (read the POMs, choose the reactor, fetch plugins, fetch dependencies and compile, test), the cause line names its stage, an early break hides later ones, and a green `validate` proves nothing about stages it never reaches.
3. "Refresh" means three different things for three stale copies (`-U` for the shelf's notes, `clean` for `target/`, Reload Projects for the IDE); name the copy before you refresh, and judge any proposed fix by whether it touches the stage and the copy the cause line points at.

## Suggested reading

- [Maven command line options](https://maven.apache.org/ref/current/maven-embedder/cli.html): one line per option, including every one used here; the place to look anything up.
- [Configuring Apache Maven](https://maven.apache.org/configure.html): `.mvn/maven.config` and `.mvn/jvm.config`, short.
- [Maven Help Plugin](https://maven.apache.org/plugins/maven-help-plugin/): `effective-pom` and its siblings.
- [Project inheritance](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance): `<parent>` and `<relativePath>`, behind break one.
- [Maven Resolver: local repository](https://maven.apache.org/resolver/local-repository.html): the `.lastUpdated` notes and which failures are remembered; technical, read the first half.
- [VS Code: Java project management](https://code.visualstudio.com/docs/java/java-project) and [the Red Hat Java extension](https://github.com/redhat-developer/vscode-java): the reload and clean-workspace commands.
