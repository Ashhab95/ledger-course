# Lesson 10 — builder notes (answer key, phase P2)

Lesson 10 is the Maven troubleshooting lab. It is ordered **after lesson 09** (`course/content/curriculum.json`, phase 1)
and lives on a **side branch** of the reference repo: branch `maven-lab`, worktree `reference-lab43/`, forked from
`lesson-09-solution`. Later lessons (09+) do not contain it (DECISIONS.md D-017, D-P2L43-01…04).

| Tag | Commit | Content |
|---|---|---|
| `lesson-10-start` | `add4fa4` | lesson-09-solution with the reactor broken in three independent ways (2 files, +2/−3 lines) |
| `lesson-10-solution` | `06a4bfb` | POMs byte-identical to lesson-09-solution again; `.mvn/maven.config` (3 lines), `.mvn/jvm.config`, `TROUBLESHOOTING.md` |

`git -C reference diff lesson-10-start lesson-10-solution --stat`: `.mvn/jvm.config +1`, `.mvn/maven.config +2`, `TROUBLESHOOTING.md +42`, `ledger-core/pom.xml 1/1`, `pom.xml 2/1`.

## The start delta (what the learner's repo receives)

Unlike every other lesson, the start delta **modifies two existing files** instead of adding new ones — a breakage lab
cannot be expressed as added files. The course app 3-way-merges non-check files, so the learner's healthy POMs become
the broken POMs on "start lesson 10". Flagged for the orchestrator: if the learner has local POM edits, the merge may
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
L02 4/4, L04 2/2, L05 2/2, L06 2/2, L07 2/2, L08 3/3, L09 2/2 — nothing broken; L01's wrapper check downloaded nothing new.
Verified the conditional design end to end: lesson 10's checks run against a temporary detached worktree of
`lesson-11-solution` (no TROUBLESHOOTING.md, `.mvn/maven.config` = `--no-transfer-progress`) → `4/4`, with the
`ℹ … not present — skipping …` line printed by `lab-shape`. Also verified that `reactor-end-to-end` is not vacuous: with
all `surefire-reports/TEST-*.xml` deleted first, the command runs `Tests run: 2 … in dev.ledger.LedgerApplicationTests`
(ledger-core: `Tests run: 0` — no lesson-02 tests there) and `surefire-ran.mjs` counts 2.

**Conditional design (D-P2L43-01).** `lab-shape.mjs` asserts the POM repairs unconditionally (parent `4.1.2`, `<modules>`
has `ledger-core` AND `ledger-app`, `commons-text` `1.15.0` — all true from lesson 09 onwards). It checks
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

**Real output used:** every `[ERROR]`/`[FATAL]` line is quoted from the builder's captures above (not re-broken). Fresh output was captured once in a throwaway worktree of `lesson-10-solution` (scratchpad, removed afterwards; reference/ untouched):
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

---

## Prof-notes rewrite (2026-12-12)

**What changed.** `lesson.md` rewritten in the prof-notes style (WRITER-BRIEF.md): `:::questions` opener (the cached second message, the green `validate` with two breaks, the stale `target/classes`), connecting paragraph, claim-titled sections organised by Maven's stages (Figure 10.1), every failure as a Worked example (symptom → first `[ERROR]` line → the command that explains it → fix), and the lab's three breaks turned into Your turns the learner diagnoses on their own reactor (full solutions behind the disclosure). Figures renumbered per lesson (43.1–43.7; old 1.20/1.21 became 43.2/43.3). `minutes` 70 → 95. `quiz.json` and `hints.json` unchanged (still consistent with the text). Validator: 2,594 prose words, 7 figures, 0 errors, 0 warnings; link check 11/11 ok.

Boxes: 2 keyidea, 5 worked, 6 yourturn, 2 trap, 1 tryit, 2 jargon, 1 docs.

**New real output captured for this rewrite** (throwaway worktree of `lesson-10-solution` in the scratchpad, Maven 3.9.15 / JDK 25.0.2, `source scripts/env.sh`; each break reverted with `git checkout -- .`; worktree removed afterwards; `~/.m2/repository/dev/ledger` checked empty afterwards):
- `</modul>` typo in `pom.xml` → `[FATAL] Non-parseable POM …/pom.xml: end tag name </modul> must match start tag name <module> from line 30 (position: TEXT seen ...<module>ledger-app</modul>... @30:31)  @ line 30, column 31`.
- `commons-text` `<version>` deleted → `[ERROR] 'dependencies.dependency.version' for org.apache.commons:commons-text:jar is missing. @ line 32, column 17`; `grep -c commons-text target/effective-pom.xml` (parent, `-N`) → `0`.
- `maven-enforcer-plugin` pinned to `3.99.0` → `[ERROR] Plugin org.apache.maven.plugins:maven-enforcer-plugin:3.99.0 or one of its dependencies could not be resolved:` / `Could not find artifact org.apache.maven.plugins:maven-enforcer-plugin:jar:3.99.0 in central …` (`[Help 1]` = PluginResolutionException). With the bad version in place `help:effective-pom` still succeeds: line 10117 `<version>3.6.3</version>` (pluginManagement), line 10344 `<version>3.99.0</version>` (build/plugins). Central `maven-metadata.xml`: `<latest>3.7.0</latest>`, `<release>3.7.0</release>`.
- `commons-text` dependency removed after a green build, `./mvnw test` → `[INFO] Nothing to compile - all classes are up to date.` (both modules), then `AccountServiceNormalisationTest.ownerNamesAreTrimmedAndCapitalised:31 » NoClassDefFound org/apache/commons/text/WordUtils` and `AccountServiceTest.openAccountStampsTheOpeningTimeFromTheInjectedClock:36 » NoClassDefFound …` (`Tests run: 5, Failures: 0, Errors: 2`); `Ledger App … SKIPPED` although `.mvn/maven.config` has `--fail-at-end`. `./mvnw clean test` → `Compiling 7 source files with javac [debug parameters release 21]`, `AccountService.java:[8,31] package org.apache.commons.text does not exist`, `[44,30] cannot find symbol`.
- `capitalizeFully` → `capitalize` → `Tests run: 2, Failures: 1 … in dev.ledger.account.AccountServiceNormalisationTest`, `expected: "Alice Smith"` / `but was: "Alice SMITH"`, `maven-surefire-plugin:3.5.6:test … There are test failures.`, report in `ledger-core/target/surefire-reports/`. `./mvnw -pl ledger-core test -Dtest=AccountServiceNormalisationTest` → `real 4.05` s.
- `./mvnw -pl ledger-app test` (no `-am`) on the healthy reactor → `Could not resolve dependencies for project dev.ledger:ledger-app:jar:0.1.0-SNAPSHOT` / `dependency: dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT (compile)` / `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT`; `ls ~/.m2/repository/dev/ledger` → `No such file or directory`.
- `help:effective-pom -N` of the healthy parent is now 10,453 lines (the builder measured 10,451); the lesson uses 10,453, scaled 10,453 / 92 ≈ 114 pages.

**Re-used from the builder/writer notes above** (not re-run): the three lab breaks' messages, the second-run cached message, the `.lastUpdated` content, `-e` chain, `-o` message, the `help:evaluate` modules output, the `-Dverbose` origin comments, the RequireJavaVersion / JAVA_HOME messages, the 869-line `-X` log, the docs quotes.

**Unverified / caveats.**
- The `-rf :ledger-core` resume run in the Try it ("starts at `Ledger Core`") follows the CLI docs and the builder's `-rf :ledger-app` capture; the `-rf :ledger-core` run itself was not captured.
- "With the tag closed, `./mvnw validate` was green again" relies on the healthy solution state being green (verified: `./mvnw -pl ledger-app -am test` exit 0 before the experiments), not on a separate run after the typo fix.
- IDE commands are quoted from the Red Hat vscode-java README / VS Code docs (see builder notes); no IDE was driven.
- Figure 10.4 sub-label "not found: no 4.1.99": the HTTP status Central returned was not captured, so no status code is shown.

**Figures that want kit features later.** Figure 10.4 (cache panels) and 43.5 (`-am`) would read better as `sequence` diagrams (./mvnw → ~/.m2 → Central with the missing message in (b)); the kit has the type in `types.ts`, but the content validator's `KIT_TYPES` does not accept `sequence` yet, so they stay `panels`.

**Validator / render-check.** The validator already understands the new directives (no expected-only messages). Render-check pending: no course server was listening on port 4300 when the lesson was finished (it was up earlier in the session and went away), so per the brief none was started. All 7 figures were rendered through the kit (`renderDiagram`) into a static page and screenshotted in both palettes at 560 px: no clipped or overlapping labels; at `width: 520` they render 536 px and will show the known "scrolls at 487 px" warning.

**Figure pass (2026-12-12).** Figure 10.1 (render-check ✘ text-outside-figure at 1512×982): the stage-4 side note wrapped into a line wider than the drawing (the kit underestimates italic side-note width); it now breaks explicitly after "dependencies ·". Figure 10.5: the crimson "0.1.0-SNAPSHOT?" pill sat on the dashed ledger-core box's border; moved down the arrow (`labelPos`) into the free gap above ~/.m2 and set in mono. Figure 10.6: the "stage 4" pill overlapped target/classes' right edge; moved down the routed arrow. Panel titles and captions of 43.3–43.6 put code in backticks. 43.4/43.5 kept as snapshot panels (the absence of an arrow is the point, which panels show better than a sequence). Render-check ✔ (7 figures); validator 0 errors, 0 warnings.

## Intuition-first rewrite (format 3, 2026-12-22)

**Ideas, in order.** (1) A failed build is an inspector's report (pictures.md mapping for 43): four bands (header, summary, cause, footer), read from the first `[ERROR]`/`[FATAL]` line that names a cause; anatomy shown on a NON-lab failure (enforcer pinned to 3.99.0, captured fresh) so the lab's own breaks are not given away. (2) The build has stages (read POMs → choose reactor → fetch plugins/validate → fetch dependencies/compile → test) and the cause line names its stage; early breaks hide later ones; green validate proves little. The three lab breaks are Your turns placed in this flow (a → shelf memory/-U → c → b), with full solutions. (3) Three copies go stale (shelf notes, target/, IDE model); "name the stale copy before you refresh". Then a short lookup-level section on -e/-X/help:effective-pom/-o/--fail-at-end (what question each answers, no option tables), a judgement section (Your turn "Judge the fix": four plausible assistant fixes, all wrong, with reasons; Try it: paste the footer vs the cause line), and the .mvn defaults + TROUBLESHOOTING.md.
3,550 prose words, 7 figures. No split recommended.

**Pictures.** The inspector's report (planned mapping); the contractor's day for the stage order; the stockroom clerk's "out of stock, asked this morning" note for `.lastUpdated`; lesson 02's workshop floor for target/. All within the branch family.

**Modelled on:** Sonatype, *Maven: The Complete Reference*, ch. 6 (Running Maven: options) only for which options exist; the diagnose-by-stage order is our own, from Figure 10.3.

**Task done from the text alone** in a scratch worktree of `lesson-10-start` (removed): first validate → `[FATAL] Non-resolvable parent POM … 4.1.99` (this machine already had the marker, so later runs showed the cached wording); after the parent fix validate green with only parent + Ledger Core in Reactor Build Order; check command → `Could not find the selected project in the reactor: ledger-app`; after `<modules>` fix → `[WARNING] The POM for …commons-text:jar:1.99.0 is missing…`, `Ledger Core … FAILURE`, `Ledger App … SKIPPED`, `Could not resolve dependencies …`; after 1.15.0 → `Tests run: 2 … LedgerApplicationTests`, BUILD SUCCESS; effective-pom grep → lines 17–18 `spring-boot-starter-parent` / `4.1.2`; recipe's `.mvn` files and the TROUBLESHOOTING.md skeleton (cause/fix filled in briefly) → `npm run check -- 10 --repo …` 4/4. The skeleton alone already contains every phrase lab-shape.mjs requires; the judgement is in filling Cause/Fix, which the check does not grade.
New capture: enforcer `<version>3.99.0</version>` in the healthy parent → full log quoted in "A failed build is an inspector's report" (`[Help 1] … PluginResolutionException`, parent FAILURE, Core/App SKIPPED).
Reused from the notes above: first/second-run wording, `.lastUpdated` path, -e chain ending `ArtifactNotFoundException`, `</modul>` and missing-version lines, NoClassDefFound/clean outputs, 869-line -X log, IDE command names.

**Deferral ledger.** Nothing in DEFERRALS-PILOT names 43. Lesson 09 parks "reading a failed build in general, and the markers a failed download leaves on the shelf" here: picked up (sections 1–2 and "The shelf remembers a failed order"). Parked from here: other repositories/mirrors/settings.xml → 42; SNAPSHOTs that do not update and -U for them → 42. Lookup (no lesson): -X output, help:describe/evaluate/effective-settings, dependency:analyze, clean-workspace command, `java.configuration.updateBuildConfiguration`, MAVEN_OPTS.

**Lost its home:** the offline Your turn (now one sentence on -o), the `-am`-forgotten worked example and figure (lesson 08 owns it), the plugin-version worked example as a diagnosis (it became the anatomy example), the "help:evaluate project.modules" command (break two is found from Reactor Build Order alone), the JDK/enforcer Your turn (lesson 03 shows the RequireJavaVersion failure), `dependency:analyze`, the 10,453-line scaled table.
**Quiz/hints:** unchanged; re-read against the new text — every question tests something taught here or in 07/08/49 (q5's explanation names the clean-workspace command and the setting, which the lesson now treats as lookup; harmless).
**Validator:** 0 errors; 3 density warnings remain, all on paragraphs that quote real error lines for the reader to read (worked example "Locate the stage", Break three's solution, the resume-hint sentence); the "terms" there are log lines, not new concepts.
