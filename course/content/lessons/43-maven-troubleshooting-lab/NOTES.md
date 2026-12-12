# Lesson 43 — builder notes (answer key, phase P2)

Lesson 43 is the Maven troubleshooting lab. It is ordered **after lesson 08** (`course/content/curriculum.json`, phase 1)
and lives on a **side branch** of the reference repo: branch `maven-lab`, worktree `reference-lab43/`, forked from
`lesson-08-solution`. Later lessons (09+) do not contain it (DECISIONS.md D-017, D-P2L43-01…04).

| Tag | Commit | Content |
|---|---|---|
| `lesson-43-start` | `add4fa4` | lesson-08-solution with the reactor broken in three independent ways (2 files, +2/−3 lines) |
| `lesson-43-solution` | `06a4bfb` | POMs byte-identical to lesson-08-solution again; `.mvn/maven.config` (3 lines), `.mvn/jvm.config`, `TROUBLESHOOTING.md` |

`git -C reference diff lesson-43-start lesson-43-solution --stat`: `.mvn/jvm.config +1`, `.mvn/maven.config +2`, `TROUBLESHOOTING.md +42`, `ledger-core/pom.xml 1/1`, `pom.xml 2/1`.

## The start delta (what the learner's repo receives)

Unlike every other lesson, the start delta **modifies two existing files** instead of adding new ones — a breakage lab
cannot be expressed as added files. The course app 3-way-merges non-check files, so the learner's healthy POMs become
the broken POMs on "start lesson 43". Flagged for the orchestrator: if the learner has local POM edits, the merge may
conflict on exactly those hunks (the parent `<version>`, `<modules>`, the `commons-text` `<version>`).

```
apps/ledger-api/pom.xml             -    <version>4.1.2</version>         +    <version>4.1.99</version>      (a)
apps/ledger-api/pom.xml             -    <module>ledger-app</module>                                            (c)
apps/ledger-api/ledger-core/pom.xml -      <version>1.15.0</version>       +      <version>1.99.0</version>     (b)
```

The breaks are independent, but **(a) masks (b) and (c)**: Maven cannot build the model at all until the parent
resolves. (c) only shows on `-pl ledger-app -am …`; a plain `./mvnw validate` with (b)+(c) is GREEN (reactor =
parent + ledger-core; dependencies are only resolved when a plugin needs them, first at `compile`). Diagnosis order
the lesson should teach: a → c (read the `Reactor Build Order:` block) → b.

## Exact `[ERROR]` lines captured (Maven 3.9.15, JDK 25.0.2, run from `apps/ledger-api`)

### (a) `./mvnw -B -ntp validate` — first run (exit 1)
```
[INFO] Scanning for projects...
[ERROR] [ERROR] Some problems were encountered while processing the POMs:
[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:0.1.0-SNAPSHOT: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): Could not find artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 in central (https://repo.maven.apache.org/maven2) and 'parent.relativePath' points at no local POM @ line 8, column 11
 @
[ERROR] The build could not read 1 project -> [Help 1]
[ERROR]
[ERROR]   The project dev.ledger:ledger-api:0.1.0-SNAPSHOT (/…/apps/ledger-api/pom.xml) has 1 error
[ERROR]     Non-resolvable parent POM for dev.ledger:ledger-api:0.1.0-SNAPSHOT: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): Could not find artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 in central (https://repo.maven.apache.org/maven2) and 'parent.relativePath' points at no local POM @ line 8, column 11 -> [Help 2]
[ERROR]
[ERROR] To see the full stack trace of the errors, re-run Maven with the -e switch.
[ERROR] Re-run Maven using the -X switch to enable full debug logging.
[ERROR]
[ERROR] For more information about the errors and possible solutions, please read the following articles:
[ERROR] [Help 1] http://cwiki.apache.org/confluence/display/MAVEN/ProjectBuildingException
[ERROR] [Help 2] http://cwiki.apache.org/confluence/display/MAVEN/UnresolvableModelException
```

### (a) **second** run — the message changes (the failure is now cached in `~/.m2`)
```
[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:0.1.0-SNAPSHOT: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 was not found in https://repo.maven.apache.org/maven2 during a previous attempt. This failure was cached in the local repository and resolution is not reattempted until the update interval of central has elapsed or updates are forced and 'parent.relativePath' points at no local POM @ line 8, column 11
```
`./mvnw -U validate` goes back to the first-run wording ("Could not find artifact …") — it re-asks Central. The learner
WILL see the second wording (checks run the build more than once), so the lesson must show both.

### (a) with `-e` (stack-trace chain, 3 lines worth quoting)
```
org.apache.maven.project.ProjectBuildingException: Some problems were encountered while processing the POMs:
org.apache.maven.model.resolution.UnresolvableModelException: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): …
Caused by: org.eclipse.aether.transfer.ArtifactNotFoundException: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 was not found in https://repo.maven.apache.org/maven2 during a previous attempt. …
```

### (a) with `-o` (offline)
```
[FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:0.1.0-SNAPSHOT: The following artifacts could not be resolved: org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 (absent): Cannot access central (https://repo.maven.apache.org/maven2) in offline mode and the artifact org.springframework.boot:spring-boot-starter-parent:pom:4.1.99 has not been downloaded from it before. and 'parent.relativePath' points at no local POM @ line 8, column 11
```

### What (a) leaves in `~/.m2` (real file, real content)
```
~/.m2/repository/org/springframework/boot/spring-boot-starter-parent/4.1.99/spring-boot-starter-parent-4.1.99.pom.lastUpdated
#NOTE: This is a Maven Resolver internal implementation file, its format can be changed without prior notice.
#Mon Nov 09 20:51:30 EST 2026
https\://repo.maven.apache.org/maven2/.error=
https\://repo.maven.apache.org/maven2/.lastUpdated=1794275490391
```
(b) leaves `commons-text/1.99.0/commons-text-1.99.0.jar.lastUpdated` and `….pom.lastUpdated` the same way. For contrast,
a REAL artifact directory (`commons-text/1.15.0/`) holds `commons-text-1.15.0.{jar,jar.sha1,pom,pom.sha1}` plus
`_remote.repositories` containing `commons-text-1.15.0.jar>central=` / `commons-text-1.15.0.pom>central=`.

### (b) `./mvnw -B -ntp compile` with (a) fixed (exit 1) — note `validate` passes with (b)
```
[INFO] Reactor Build Order:
[INFO]
[INFO] Ledger API (parent)                                                [pom]
[INFO] Ledger Core                                                        [jar]
…
[WARNING] The POM for org.apache.commons:commons-text:jar:1.99.0 is missing, no dependency information available
[INFO] ------------------------------------------------------------------------
[INFO] Reactor Summary for Ledger API (parent) 0.1.0-SNAPSHOT:
[INFO]
[INFO] Ledger API (parent) ................................ SUCCESS [  0.125 s]
[INFO] Ledger Core ........................................ FAILURE [  0.498 s]
[INFO] ------------------------------------------------------------------------
[INFO] BUILD FAILURE
…
[ERROR] Failed to execute goal on project ledger-core: Could not resolve dependencies for project dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT
[ERROR] dependency: org.apache.commons:commons-text:jar:1.99.0 (compile)
[ERROR] 	Could not find artifact org.apache.commons:commons-text:jar:1.99.0 in central (https://repo.maven.apache.org/maven2)
[ERROR] -> [Help 1]
[ERROR]
[ERROR] To see the full stack trace of the errors, re-run Maven with the -e switch.
[ERROR] Re-run Maven using the -X switch to enable full debug logging.
[ERROR]
[ERROR] For more information about the errors and possible solutions, please read the following articles:
[ERROR] [Help 1] http://cwiki.apache.org/confluence/display/MAVEN/DependencyResolutionException
[ERROR]
[ERROR] After correcting the problems, you can resume the build with the command
[ERROR]   mvn <args> -rf :ledger-core
```
(The reactor lists only two projects because (c) is still in place — a visible clue for the attentive learner.)

### (c) `./mvnw -B -ntp -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false` with (a),(b) fixed (exit 1)
```
[INFO] Scanning for projects...
[ERROR] [ERROR] Could not find the selected project in the reactor: ledger-app @
[ERROR] Could not find the selected project in the reactor: ledger-app -> [Help 1]
[ERROR]
[ERROR] To see the full stack trace of the errors, re-run Maven with the -e switch.
[ERROR] Re-run Maven using the -X switch to enable full debug logging.
[ERROR]
[ERROR] For more information about the errors and possible solutions, please read the following articles:
[ERROR] [Help 1] http://cwiki.apache.org/confluence/display/MAVEN/MavenExecutionException
```
Meanwhile `./mvnw validate` → `BUILD SUCCESS` with `Reactor Build Order:` = `Ledger API (parent)`, `Ledger Core` only, and
`./mvnw -q -N help:evaluate -Dexpression=project.modules -DforceStdout` prints `<strings><string>ledger-core</string></strings>`.

## Other real outputs captured for the toolbox rows (healthy state unless noted)

- `-rf`: `./mvnw validate -rf :ledger-app` → only `Building Ledger App 0.1.0-SNAPSHOT`, `BUILD SUCCESS`.
- `-o` on a warm `~/.m2`: `./mvnw -o validate` → `BUILD SUCCESS`.
- `-X`: `./mvnw -X -pl ledger-core compile` = 869 lines; the useful ones:
  `[DEBUG] Reading global settings from ~/.m2/wrapper/dists/apache-maven-3.9.15/9925cc1d/conf/settings.xml`,
  `[DEBUG] Using local repository at ~/.m2/repository`,
  `[DEBUG] Goal:          org.apache.maven.plugins:maven-compiler-plugin:3.15.0:compile (default-compile)`,
  `[DEBUG]   (s) release = 21`, `(f) source = 1.8`, `(s) target = 1.8` (release wins over source/target),
  `[DEBUG]       org.apache.commons:commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)`.
- `help:effective-pom -N -Doutput=target/effective-pom.xml`: 10,451 lines; line 17–18 `<artifactId>spring-boot-starter-parent</artifactId>` / `<version>4.1.2</version>`; line 171 `<maven.compiler.release>21</maven.compiler.release>`.
- `dependency:tree -Dverbose` (ledger-core): `+- org.apache.commons:commons-text:jar:1.15.0:compile` → `\- org.apache.commons:commons-lang3:jar:3.20.0:compile (version managed from 3.20.0)`; `+- com.google.guava:guava:jar:33.8.0-jre:compile`.
- `dependency:analyze -pl ledger-app -am -DskipTests` (exit 0, warnings only): ledger-core "Used undeclared": `junit-jupiter-api:6.0.3:test`, `assertj-core:3.27.7:test`, `jakarta.annotation-api:3.0.0`, `slf4j-api:2.0.20`, `spring-boot:4.1.2`, `mockito-core:5.23.0:test`, `spring-context:7.0.10`; "Unused declared": `spring-boot-starter:4.1.2`, `spring-boot-starter-test:4.1.2:test` — the starter false positive (bytecode analysis) is a GOTCHA for the lesson.
- Wrong `JAVA_HOME`, two real messages: `JAVA_HOME=/nonexistent/jdk ./mvnw -v` → `The JAVA_HOME environment variable is not defined correctly,` / `this environment variable is needed to run this program.`; `JAVA_HOME=<Corretto 11> ./mvnw validate` → `[ERROR] Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion failed with message:` / `[ERROR] Detected JDK /Library/Java/JavaVirtualMachines/amazon-corretto-11.jdk/Contents/Home is version 11.0.24 which is not in the allowed range [21,).` (enforcer 3.6.3, the L02 rule).
- `./mvnw -v` → `Apache Maven 3.9.15 (98b2cdbfdb5f1ac8781f537ea9acccaed7922349)` / `Java version: 25.0.2, vendor: Homebrew, runtime: /opt/homebrew/Cellar/openjdk/25.0.2/libexec/openjdk.jdk/Contents/Home`.

## Checks (`checks.json` + `checks/lab-shape.mjs`), all with `cwd: apps/ledger-api`

| id | what | start | solution |
|---|---|---|---|
| `mvn-validate` | `./mvnw -q -B validate` | ✘ (a) | ✔ |
| `reactor-end-to-end` | `./mvnw -q -B -pl ledger-app -am test -Dgroups=lesson-02 -Dsurefire.failIfNoSpecifiedTests=false && node $LEDGER_ROOT/scripts/surefire-ran.mjs . 1` | ✘ | ✔ |
| `effective-pom` | `-N help:effective-pom -Doutput=target/effective-pom.xml` + grep `spring-boot-starter-parent` and `<version>4.1.2</version>` | ✘ | ✔ |
| `lab-shape` | `node $LESSON_DIR/checks/lab-shape.mjs $PWD` | ✘ 3 problems | ✔ |

Results: start `0/4` (exit 1); solution `4/4` (exit 0). Earlier lessons at the solution state (`for n in 01..08`): L01 4/4,
L02 4/4, L03 2/2, L04 2/2, L05 2/2, L06 2/2, L07 3/3, L08 2/2 — nothing broken; L01's wrapper check downloaded nothing new.
Verified the conditional design end to end: lesson 43's checks run against a temporary detached worktree of
`lesson-09-solution` (no TROUBLESHOOTING.md, `.mvn/maven.config` = `--no-transfer-progress`) → `4/4`, with the
`ℹ … not present — skipping …` line printed by `lab-shape`. Also verified that `reactor-end-to-end` is not vacuous: with
all `surefire-reports/TEST-*.xml` deleted first, the command runs `Tests run: 2 … in dev.ledger.LedgerApplicationTests`
(ledger-core: `Tests run: 0` — no lesson-02 tests there) and `surefire-ran.mjs` counts 2.

**Conditional design (D-P2L43-01).** `lab-shape.mjs` asserts the POM repairs unconditionally (parent `4.1.2`, `<modules>`
has `ledger-core` AND `ledger-app`, `commons-text` `1.15.0` — all true from lesson 08 onwards). It checks
`.mvn/maven.config` (`--batch-mode`, `--fail-at-end`, one argument per line), `.mvn/jvm.config` and the
`TROUBLESHOOTING.md` phrases (case-insensitive: "Non-resolvable parent POM", "Could not resolve", "Could not find the
selected project", "-X", "-U", "effective-pom", "dependency:tree", plus a `|…|…|…|` table row) **only when
`apps/ledger-api/TROUBLESHOOTING.md` exists**; otherwise it prints
`ℹ apps/ledger-api/TROUBLESHOOTING.md not present — skipping …` and passes. Reason: every later lesson's solution state
has no TROUBLESHOOTING.md and a one-line `.mvn/maven.config` (`--no-transfer-progress`), and verify-all runs every
lesson's checks against later states. The three build-health checks stay mandatory everywhere.

## Official docs read (WebFetch, 2026-11-09) and what each verified

- https://maven.apache.org/ref/current/maven-embedder/cli.html — verbatim option texts: `-X` "Produce execution debug output", `-e` "Produce execution error messages", `-U` "Forces a check for missing releases and updated snapshots on remote repositories", `-o` "Work offline", `-q` "Quiet output - only show errors", `-B` "Run in non-interactive (batch) mode (disables output color)", `-ntp` "Do not display transfer progress when downloading or uploading", `-fae` "Only fail the build afterwards; allow all non-impacted builds to continue", `-rf` "Resume reactor from specified project", `-pl` "Comma-delimited list of specified reactor projects to build instead of all projects…", `-am` "If project list is specified, also build projects required by the list", `-N` "Do not recurse into sub-projects". (`-r/--resume` is NOT on the page — not used.)
- https://maven.apache.org/configure.html — `.mvn/maven.config` (3.3.1+; **3.9.0+: each argument on its own line**; 3.9.3+: `#` comments; works in the root of a multi-module build), `.mvn/jvm.config` (3.3.1+; Maven 3 takes `MAVEN_OPTS` over it when both set; no `#` comments in Maven 3 → `Could not find or load main class #`), `MAVEN_ARGS` (3.9.0+), settings locations (`${maven.home}/conf/settings.xml`, `${user.home}/.m2/settings.xml`).
- https://maven.apache.org/guides/mini/guide-configuring-maven.html — `localRepository` (default `${user.home}/.m2/repository/`, must be absolute), proxies in settings, `MAVEN_OPTS` example. (No offline section there — `-o` is documented on the CLI page.)
- https://maven.apache.org/plugins/maven-help-plugin/ (3.5.2) — `effective-pom` "displays the effective POM as an XML for the current build, with the active profiles factored in. If verbose, a comment is added to each XML element describing the origin of the line."; `effective-settings`, `describe`, `evaluate` descriptions.
- https://maven.apache.org/plugins/maven-dependency-plugin/analyze-mojo.html — "Analyzes the dependencies of this project and determines which are: used and declared; used and undeclared; unused and declared. This goal is intended to be used standalone. Thus, it always executes the `test-compile` phase."; bytecode-level analyzer; `failOnWarning`, `ignoreNonCompile`, `ignoredUnusedDeclaredDependencies` (default false / false / none).
- https://maven.apache.org/resolver/local-repository.html — `*.lastUpdated` is a properties file keyed `<canonical-remote-url>.error`; "In Maven 3 resolver errors of type 1 [not found] are always cached"; enhanced LRM treats an artifact cached from a repository not declared in the build as absent. (`_remote.repositories` is not named on this page — the file name is from observation.)
- IDE row: https://code.visualstudio.com/docs/java/java-build (the URL in CURRICULUM) covers only the Maven explorer/goals/History — it does NOT mention the clean-workspace command or `java.configuration.updateBuildConfiguration`. Verified instead at https://github.com/redhat-developer/vscode-java (commands **Java: Reload Projects** "forces project configuration / classpath updates (eg. dependency changes or Java compilation level), according to the project build descriptor", **Java: Clean Java Language Server Workspace**, **Java: Open Java Language Server Log File**; setting values `disabled` / `interactive` / `automatic`) and https://code.visualstudio.com/docs/java/java-project ("In some rare cases, you may need to clean the Java workspace by executing the **Java: Clean Java Language Server Workspace** command from the Command Palette"). Lesson writers: cite these two for the IDE claims.

## Notes for the lesson writer

- Teach reading order: first `[ERROR]`/`[FATAL]` line, the `-> [Help N]` wiki link, the `-e`/`-X` hints, the `-rf` resume hint at the very end.
- GOTCHA: `validate` is green with a non-existent dependency version — resolution happens at the first phase whose plugin needs the classpath (`compile`).
- GOTCHA: the second run of the same broken build prints a different message ("…during a previous attempt. This failure was cached…"); `-U` resets it; `*.lastUpdated` files are the cache.
- GOTCHA: `-q` hides the `Reactor Build Order:` block that reveals break (c); run without `-q` when a module "disappears".
- GOTCHA: `dependency:analyze` reports Spring Boot starters as "unused declared" (POM-only aggregators) — expected.
- `-rf :ledger-app` needs `ledger-core` built in this checkout (reactor resolution falls back to `target/` / `~/.m2`).
- `scripts/env.sh` exports `MAVEN_ARGS="--batch-mode --no-transfer-progress"`, so course checks are batch-mode even before the learner writes `.mvn/maven.config` — the lab's `.mvn/maven.config` makes the project itself carry those defaults for anyone running `./mvnw` by hand.
- Scaled analogy candidates: effective POM 10,451 lines vs 90 typed (≈ 115×); `-X` log 869 lines for one module compile.

---

## Writer notes (phase P4, lesson content)

**Files written:** `lesson.md` (1,799 prose words per the validator; 2 figures: 1.20 `boxes` error message → next command, 1.21 `tree` POM → starter-parent → BOM / ~/.m2 → Central with Central as the accent), `quiz.json` (5 questions), `hints.json` (3 levels). `checks.json`, `checks/` and the builder notes above are untouched.

**Diagnosis order taught:** a → c → b (as recommended above): the parent break masks the other two, and with (b) still present `-pl ledger-app` fails at reactor selection before any dependency resolution, so (c) shows before (b).

**Real output used:** every `[ERROR]`/`[FATAL]` line is quoted from the builder's captures above (not re-broken). Fresh output was captured once in a throwaway worktree of `lesson-43-solution` (scratchpad, removed afterwards; reference/ untouched):
- `./mvnw -q -N help:effective-pom -Dverbose -Doutput=target/ep.xml` → `<commons-lang3.version>3.20.0</commons-lang3.version>  <!-- org.springframework.boot:spring-boot-dependencies:4.1.2, line 46 -->`, `<java.version>21</java.version>  <!-- dev.ledger:ledger-api:0.1.0-SNAPSHOT, line 24 -->`, `<maven.compiler.release>21</maven.compiler.release>  <!-- org.springframework.boot:spring-boot-starter-parent:4.1.2, line 16 -->`.
- `./mvnw -N help:describe -Dplugin=compiler` → `org.apache.maven.plugins:maven-compiler-plugin:3.15.0`, 3 goals (`compile`, `help`, `testCompile`).
- `./mvnw -N help:effective-settings` → `<localRepository>…/.m2/repository</localRepository>`, BUILD SUCCESS.
- `spring-boot-starter-parent-4.1.2.pom`'s `<parent>` is `spring-boot-dependencies:4.1.2`, whose POM has 652 `<dependency>` entries (the "652 managed deps" label in Figure 1.21 counts `<dependency>` elements in that file, imports included).
- `apps/ledger-api/pom.xml` is 92 lines (`wc -l`); scaled analogy 10,451 / 92 ≈ 114 (one page → a 114-page book).

**Docs fetched live (WebFetch, this session):** maven-embedder/cli.html (all flag wordings quoted), configure.html (`maven.config` one-argument-per-line since 3.9.0; `jvm.config`; MAVEN_OPTS wins in Maven 3), guide-configuring-maven.html, maven-help-plugin/ (goal descriptions), analyze-mojo.html, resolver/local-repository.html (type-1 errors always cached in Maven 3; `.error` empty for type 1), introduction-to-the-pom.html#project-inheritance (relativePath), code.visualstudio.com/docs/java/java-project (clean-workspace sentence), github.com/redhat-developer/vscode-java (Reload Projects / Clean workspace / log file / `updateBuildConfiguration` values), code.visualstudio.com/docs/java/java-build (confirmed: no mention of those commands → GOTCHA in the lesson).

**Unverified / caveats:**
- `_remote.repositories` is named from observation only (not on the resolver page) — the lesson describes it in one clause.
- The redhat vscode-java README gives no default for `java.configuration.updateBuildConfiguration`; the lesson does not state one.
- The Figure 1.20 rows "Plugin … could not be resolved" → `help:describe`, "package … does not exist" → `-X` (compile classpath) and "RequireJavaVersion failed" → `./mvnw -v` are taught as triage pointers; only the RequireJavaVersion message was captured on this project (builder notes); no plugin-resolution or compilation failure was reproduced.
- Figures use `"width": 520` as briefed; `render-check.mjs` passes but notes the rendered 536px figure scrolls sideways in the 530/487px columns ("~" warnings, not failures). Shrinking to the kit default 468 would remove the scroll.
