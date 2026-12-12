---
id: "43"
slug: "43-maven-troubleshooting-lab"
title: "Maven troubleshooting lab: reading errors, -X/-e/-U/-o, effective POM, resume, IDE refresh"
phase: 1
minutes: 70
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
figures: 2
---

## The one thing to remember

A Maven failure is a long log with **one line that matters: the first `[ERROR]` or `[FATAL]`**. It tells you the *kind* of failure (resolution, reactor selection, compilation, test, plugin), and each kind has one command that tells you more: `-e`, `-X`, `-U`, `help:effective-pom`, `dependency:tree`, or the `Reactor Build Order:` block. Here the reactor arrives broken three ways; you repair it and write the recipe down.

:::keyidea
**Read the first error, classify it, run the one command for that class.** Never fix the last `[ERROR]` line, never delete all of `~/.m2` first, and never trust the IDE over `./mvnw`.
:::

## Questions this lesson answers

1. On "Non-resolvable parent POM", why can't even `help:effective-pom` run?
2. The same broken build, run twice, prints two *different* messages. What changed?
3. `./mvnw validate` is green, yet `./mvnw -pl ledger-app -am test` says "Could not find the selected project in the reactor". How can both be true?
4. VS Code shows red imports while `./mvnw test` passes. Who is right?

## The diagnostic recipe

*Where do you start when 40 lines of red scroll past?*

:::intuition
**Triage like a bank's fraud desk: one alert, one category, one tool.** An analyst reads the alert, decides "card skimmed" or "account takeover", and opens the matching tool, not the whole history. Maven's first `[ERROR]` is the alert; the `[Help 1]` link, the `-e`/`-X` hints and `-rf :module` are a footer every failure prints.
:::

1. **Find the first `[ERROR]` or `[FATAL]` line.** Not the last one.
2. **Classify it** with Figure 1.20: resolution (parent, dependency, plugin), reactor selection, compilation, test, JDK.
3. **Run the command for that class** (it tells you *what Maven saw*).
4. **Fix the one cause**, re-run the *same* command, repeat. Breaks hide each other: a broken parent stops Maven before it reads the module list.

```diagram
{
  "figure": "1.20",
  "caption": "Every Maven failure starts with one line, and each class of line has one command that tells you more.",
  "look": "Look at the top bar, not the rows: everything below it only helps once you have picked the first error. The two resolution rows share the same cure for stale caches, -U.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "failure", "label": "error message" },
    { "role": "build", "label": "command to run next" },
    { "box": "accent", "label": "always start here" }
  ],
  "nodes": [
    { "id": "first", "label": "read the first [ERROR] / [FATAL] line", "x": 0, "y": 0, "w": 520, "h": 34, "accent": true },
    { "id": "s1", "label": "Non-resolvable parent POM", "x": 0, "y": 56, "w": 250, "h": 40, "role": "failure" },
    { "id": "s2", "label": "Could not resolve dependencies", "x": 0, "y": 106, "w": 250, "h": 40, "role": "failure" },
    { "id": "s3", "label": "Plugin … could not be resolved", "x": 0, "y": 156, "w": 250, "h": 40, "role": "failure" },
    { "id": "s4", "label": "Could not find the selected project", "x": 0, "y": 206, "w": 250, "h": 40, "role": "failure" },
    { "id": "s5", "label": "package … does not exist", "x": 0, "y": 256, "w": 250, "h": 40, "role": "failure" },
    { "id": "s6", "label": "RequireJavaVersion failed", "x": 0, "y": 306, "w": 250, "h": 40, "role": "failure" },
    { "id": "t1", "label": "-e  ·  -U", "sub": "does the version exist?", "x": 320, "y": 56, "w": 200, "h": 40, "role": "build", "mono": true },
    { "id": "t2", "label": "dependency:tree", "sub": "-pl <module>  ·  -U", "x": 320, "y": 106, "w": 200, "h": 40, "role": "build", "mono": true },
    { "id": "t3", "label": "help:describe", "sub": "-Dplugin=…", "x": 320, "y": 156, "w": 200, "h": 40, "role": "build", "mono": true },
    { "id": "t4", "label": "Reactor Build Order", "sub": "run without -q", "x": 320, "y": 206, "w": 200, "h": 40, "role": "build" },
    { "id": "t5", "label": "-X", "sub": "compile classpath", "x": 320, "y": 256, "w": 200, "h": 40, "role": "build", "mono": true },
    { "id": "t6", "label": "./mvnw -v", "sub": "which JDK really runs", "x": 320, "y": 306, "w": 200, "h": 40, "role": "build", "mono": true }
  ],
  "edges": [
    { "from": "s1", "to": "t1", "label": "parent" },
    { "from": "s2", "to": "t2", "label": "dep" },
    { "from": "s3", "to": "t3", "label": "plugin" },
    { "from": "s4", "to": "t4", "label": "reactor" },
    { "from": "s5", "to": "t5", "label": "compile" },
    { "from": "s6", "to": "t6", "label": "JDK" }
  ]
}
```

The anatomy, on the reactor break (real output, Maven 3.9.15):

```text
[ERROR] Could not find the selected project in the reactor: ledger-app -> [Help 1]   ← the alert
[ERROR] To see the full stack trace of the errors, re-run Maven with the -e switch.  ← footer
[ERROR] Re-run Maven using the -X switch to enable full debug logging.             ← footer
[ERROR] [Help 1] http://cwiki.apache.org/confluence/display/MAVEN/MavenExecutionException
```

:::jargon -e, -X, mojo
`-e` (`--errors`, "Produce execution error messages") adds the Java exception chain. `-X` (`--debug`, "Produce execution debug output") logs everything: settings files read, repositories asked, and for each **mojo** (one plugin goal, e.g. `compiler:compile`) its plugin version and the final value of every parameter. One module's `compile` under `-X`: 869 lines.
:::

## Break (a): "Non-resolvable parent POM"

*Why does the build stop before "Building …" appears?*

```text
[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:0.1.0-SNAPSHOT: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): Could not find artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 in central (https://repo.maven.apache.org/maven2) and 'parent.relativePath' points at no local POM @ line 8, column 11
```

:::worked
**Input:** `./mvnw -B -ntp validate` on the lab's start state.

1. **Class:** resolution of the *parent*. Without it there is no model, so nothing else runs (modules, plugins, `help:effective-pom`), and breaks (b) and (c) stay invisible.
2. **More detail:** `./mvnw -e validate` shows the chain `ProjectBuildingException` → `UnresolvableModelException` → `Caused by: org.eclipse.aether.transfer.ArtifactNotFoundException`. "Not found", not "network down".
3. **Where it looked:** `<relativePath/>` is empty, so no disk lookup; then `~/.m2/repository`; then Central. Central has no `4.1.99` (browse `https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-starter-parent/`).
4. **Fix:** `<version>4.1.2</version>` in the parent block of `pom.xml`. `./mvnw validate` → `BUILD SUCCESS`.
:::

Run the broken build a second time and the message changes:

```text
… spring-boot-starter-parent:pom:4.1.99 was not found in https://repo.maven.apache.org/maven2 during a previous attempt. This failure was cached in the local repository and resolution is not reattempted until the update interval of central has elapsed or updates are forced …
```

The first run left a marker file, `~/.m2/repository/org/springframework/boot/spring-boot-starter-parent/4.1.99/spring-boot-starter-parent-4.1.99.pom.lastUpdated`:

```text
#NOTE: This is a Maven Resolver internal implementation file, its format can be changed without prior notice.
https\://repo.maven.apache.org/maven2/.error=
https\://repo.maven.apache.org/maven2/.lastUpdated=1794275490391
```

:::docs https://maven.apache.org/resolver/local-repository.html
"In Maven 3 resolver errors of type 1 are always cached and the ones of type 2 are never cached." Type 1 is "not found"; the file's `.error` value "is empty (for type 1 resolver errors)".
:::

:::gotcha
**A cached "not found" survives until the update interval passes.** If the artifact really was published after your first attempt, `-U` re-asks Central (`./mvnw -U validate` restores the first-run wording); deleting the `*.lastUpdated` file does the same. Neither helps when the version does not exist. Healthy artifact folders hold jars, `.sha1` files and `_remote.repositories` (which repository each file came from). For a corrupt jar delete that one version folder; never wipe all of `~/.m2` first.
:::

## Break (c): "Could not find the selected project"

*How can `validate` be green while `-pl ledger-app` fails?*

:::worked
**Input:** with (a) fixed, `./mvnw -B -ntp -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false`.

1. **Output:** `[ERROR] Could not find the selected project in the reactor: ledger-app`. **Class:** reactor selection; no download happened.
2. **More detail:** plain `./mvnw validate` passes, but its `Reactor Build Order:` lists only `Ledger API (parent)` and `Ledger Core`. `./mvnw -q -N help:evaluate -Dexpression=project.modules -DforceStdout` prints `<strings><string>ledger-core</string></strings>`.
3. **Cause:** `-pl` selects from the reactor: the parent plus its `<modules>`. `ledger-app/pom.xml` is on disk, unlisted.
4. **Fix:** put `<module>ledger-app</module>` back under `<modules>`.
:::

:::gotcha
**`-q` hides the clue.** Quiet mode ("only show errors") drops the `Reactor Build Order:` block, so a module that silently left the build looks fine. When a module "disappears", rerun without `-q`.
:::

## Break (b): "Could not resolve dependencies"

*Why did nobody notice the bad version until `compile`?*

:::worked
**Input:** the same `-pl ledger-app -am test` command, now that the reactor holds three projects.

1. **Output** (a warning first, then the error):
   ```text
   [WARNING] The POM for org.apache.commons:commons-text:jar:1.99.0 is missing, no dependency information available
   [ERROR] Failed to execute goal on project ledger-core: Could not resolve dependencies for project dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT
   [ERROR] dependency: org.apache.commons:commons-text:jar:1.99.0 (compile)
   [ERROR] 	Could not find artifact org.apache.commons:commons-text:jar:1.99.0 in central (https://repo.maven.apache.org/maven2)
   …
   [ERROR]   mvn <args> -rf :ledger-core
   ```
2. **Class:** resolution of a *dependency*, in one module. `./mvnw -pl ledger-core dependency:tree` reproduces it in that module alone.
3. **Cause:** `commons-text` `1.99.0` was never released. `validate` passed because dependencies are resolved only when a plugin needs the classpath, first at `compile`.
4. **Fix:** `<version>1.15.0</version>`. The last line is the resume hint: `-rf :ledger-core` restarts at the failed module, not the top.
:::

## The toolbox

| Tool | What it does (docs wording where quoted) | Reach for it when |
|---|---|---|
| `-e` | "Produce execution error messages" | you need the exception chain |
| `-X` | "Produce execution debug output" | "which version/property/plugin won?" |
| `-U` | "Forces a check for missing releases and updated snapshots on remote repositories" | a cached "not found", a stale SNAPSHOT |
| `-o` | "Work offline" | proving the build needs no network |
| `-q` / `-B` / `-ntp` | quiet / batch, no colour / no download progress | CI logs |
| `-fae` | "allow all non-impacted builds to continue" | every module's failure in one run |
| `-rf :ledger-core` | "Resume reactor from specified project" | a long reactor failed in the middle |
| `-pl x -am` | `x` plus the modules it needs (lesson 07) | one module, no `install` |
| `help:effective-pom` | your POM after inheritance, profiles, defaults | "where does this setting come from?" |
| `help:effective-settings` | merged `settings.xml` | wrong mirror or `localRepository` |
| `help:describe -Dplugin=compiler` | a plugin's version and goals | an unfamiliar plugin error |
| `dependency:tree -Dverbose` | resolved graph and losers (lesson 08) | `NoSuchMethodError` |
| `dependency:analyze` | "used and undeclared; unused and declared" | pruning dependencies |
| `./mvnw clean` | deletes `target/` | stale generated code |

Wrong `JAVA_HOME` shows as `The JAVA_HOME environment variable is not defined correctly` (no JDK there) or as lesson 02's enforcer rule: `… is version 11.0.24 which is not in the allowed range [21,).` `./mvnw -v` prints the JDK Maven really uses.

:::gotcha
**`dependency:analyze` reports every Spring Boot starter as "Unused declared".** It reads bytecode, and no class of yours references a starter (a POM that only brings other jars). Real run: `spring-boot-starter:4.1.2` "unused", `spring-context:7.0.10` "used undeclared". Expected, not a bug.
:::

:::jargon .mvn/maven.config, .mvn/jvm.config
Files next to `./mvnw`, checked into the repo. `maven.config` holds command-line options added to every run; since Maven 3.9.0 "each single argument must be put on a new line". `jvm.config` holds options for the JVM running *Maven itself* (not your tests), e.g. `-Xmx1g`; if `MAVEN_OPTS` sets the same option, Maven 3 uses `MAVEN_OPTS`.
:::

## Parent POMs: where Maven looks

*How do you find out which ancestor set a value?*

:::intuition
**A parent POM is the family recipe card; the effective POM is the dish actually cooked.** Ledger's card inherits `spring-boot-starter-parent`, which inherits `spring-boot-dependencies` (the BOM). No first card, no dish.
:::

```diagram
{
  "figure": "1.21",
  "caption": "Ledger's POM reaches its BOM through two parents, and every parent is fetched from ~/.m2 or Central.",
  "look": "Look at the dashed BOM: Maven never even reads it. The whole inheritance chain stops at the crimson lookup, the one question Central cannot answer.",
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
      { "label": "spring-boot-dependencies", "sub": "the BOM: 652 managed deps", "role": "build", "mono": true, "dashed": true, "edge": "<parent>" }
    ] },
    { "label": "~/.m2/repository", "sub": "only a .lastUpdated marker", "role": "infra", "mono": true, "edge": "looked up in", "children": [
      { "label": "Maven Central", "sub": "has no 4.1.99", "role": "infra", "accent": true, "edge": "on a miss" }
    ] }
  ] }
}
```

`<relativePath/>` (empty) means "skip the disk", hence `'parent.relativePath' points at no local POM`. With the parent healthy, ask where each value came from:

```bash
./mvnw -q -N help:effective-pom -Dverbose -Doutput=target/effective-pom.xml
grep -E '<java.version>|<maven.compiler.release>|<commons-lang3.version>' target/effective-pom.xml
```

```text
<commons-lang3.version>3.20.0</commons-lang3.version>  <!-- org.springframework.boot:spring-boot-dependencies:4.1.2, line 46 -->
<java.version>21</java.version>  <!-- dev.ledger:ledger-api:0.1.0-SNAPSHOT, line 24 -->
<maven.compiler.release>21</maven.compiler.release>  <!-- org.springframework.boot:spring-boot-starter-parent:4.1.2, line 16 -->
```

Each comment names the POM and line that won, one per level of Figure 1.21. For what a *plugin* received, `-X` prints `Goal: org.apache.maven.plugins:maven-compiler-plugin:3.15.0:compile`, then `(s) release = 21`.

| Thing | Really | Scaled |
|---|---|---|
| the parent POM you typed | 92 lines | one page |
| its effective POM | 10,451 lines | a 114-page book |

Almost all of your build was written by someone else: read the effective POM before guessing.

## When the IDE and `./mvnw` disagree

*Red squiggles, green build: who is right?*

:::intuition
**The terminal reads the POMs fresh every run; the IDE works from a photocopy.** VS Code's Java language server imports the POMs into its own workspace; a stale copy shows `package org.apache.commons.text does not exist` while `./mvnw test` passes.
:::

1. Trust the terminal: `./mvnw validate`.
2. Command Palette → **Java: Reload Projects**: "forces project configuration / classpath updates (eg. dependency changes or Java compilation level)".
3. Still wrong: **Java: Clean Java Language Server Workspace**; **Java: Open Java Language Server Log File** shows the server's errors.
4. Prevent it: `"java.configuration.updateBuildConfiguration": "automatic"` (values `disabled`, `interactive`, `automatic`).

:::docs https://code.visualstudio.com/docs/java/java-project
"In some rare cases, you may need to clean the Java workspace by executing the **Java: Clean Java Language Server Workspace** command from the Command Palette."
:::

:::gotcha
**VS Code's Maven page (`docs/java/java-build`) never mentions these commands.** The Red Hat Java extension's README (github.com/redhat-developer/vscode-java) does.
:::

## Your task

:::recipe
Work in `apps/ledger-api`. Starting the lesson breaks your POMs three ways. Diagnose; don't read the diff.

1. `./mvnw validate`: read the first `[FATAL]`, then `./mvnw -e validate`; run it twice and `ls` the `4.1.99` folder in `~/.m2`. Fix the parent version.
2. `./mvnw -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false`; read a plain `./mvnw validate`'s `Reactor Build Order:`. Fix `<modules>`.
3. Step 2's command again; reproduce with `./mvnw -pl ledger-core dependency:tree`; fix `commons-text`. Now `BUILD SUCCESS`.
4. `./mvnw -N help:effective-pom -Doutput=target/effective-pom.xml`; find `spring-boot-starter-parent` and `4.1.2`.
5. **`.mvn/maven.config`:** three lines, one argument each: `--batch-mode`, `--no-transfer-progress`, `--fail-at-end`. **`.mvn/jvm.config`:** one line, `-Xmx1g`.
6. **`TROUBLESHOOTING.md`:** a table `| Symptom | Diagnostic command | Cause | Fix |`, one row per break quoting "Non-resolvable parent POM", "Could not resolve dependencies", "Could not find the selected project", plus rows for `-U`, `-X`, `help:effective-pom`, `dependency:tree`.
7. **IDE:** **Java: Reload Projects**; `AccountService.java` shows no red imports.
:::

Checked: on the repaired reactor, step 2's command runs `Tests run: 2` in `dev.ledger.LedgerApplicationTests`; the effective POM's `<parent>` reads `<version>4.1.2</version>`.

What **Check my work** runs (all from `apps/ledger-api`):

- **validate succeeds**: `./mvnw -q -B validate` (the parent resolves).
- **reactor end to end**: step 2's command passes and `surefire-ran.mjs` confirms a test really ran (`ledger-app` is in the reactor, `commons-text` resolves).
- **effective POM**: `target/effective-pom.xml` contains `spring-boot-starter-parent` and `4.1.2`.
- **lab shape** (`lab-shape.mjs`): the three POM repairs; when `TROUBLESHOOTING.md` exists, `--batch-mode` and `--fail-at-end` each on their own line, a non-empty `jvm.config`, and a table naming the three symptoms, `-X`, `-U`, `effective-pom`, `dependency:tree`.

## Where this fits

This lab closes the Maven lessons (01–08) before persistence (09). Lesson 24's code-generating plugin is where `help:describe` and `./mvnw clean` pay off; lesson 42's mirrors are where `help:effective-settings` does. Later lessons do not carry this lab's `TROUBLESHOOTING.md`; keep a copy.

## Answers to the opening questions

1. **The parent is part of the model.** With `spring-boot-starter-parent:4.1.99` in neither `~/.m2` nor Central (and `<relativePath/>` empty), there is no model to validate or print.
2. **`~/.m2` cached the failure** as `….pom.lastUpdated`; the second run read that marker instead of asking Central. `-U` makes Maven ask again.
3. **`validate` never needed `ledger-app`.** Unlisted in `<modules>`, it is outside the reactor: `validate` checks two healthy projects, `-pl ledger-app` asks for a missing one.
4. **The terminal**, which rereads the POMs every run. **Java: Reload Projects** (then **Java: Clean Java Language Server Workspace**) re-imports them; `updateBuildConfiguration: automatic` keeps them in sync.
