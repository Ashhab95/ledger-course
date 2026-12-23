# Lesson 02 — notes for the writer (answer-key side, INTUITION FIRST pilot)

**Before:** a server that runs when Maven starts it. **After:** the reader can say what Maven is and what it just did, can run the given test with it, and has ONE file — a jar — that runs the server with plain `java -jar`, no Maven. (The older notes of the pre-restructure lesson are kept beside this file as `NOTES.before-intuition-first.md`; their verified numbers still hold where they concern the same commands.)

## Ideas, in teaching order (three — if it grows past these, cut, do not compress)
1. **What a build tool is and why one exists.** Your program needs ~35 other people's libraries, a compiler run, tests, and a single file to ship. By hand that is hours and mistakes; Maven does it from one instruction sheet. Python bridge: `pip` + `pyproject.toml` + `python -m build`, in one tool. Map: Maven stands BESIDE the stack; it assembles it and leaves.
2. **The POM says WHAT, Maven knows HOW — and where jars come from.** A POM names the project (`groupId:artifactId:version` — coordinates) and lists what it needs, also by coordinates. Maven downloads each jar ONCE from a public warehouse (Maven Central) into a folder in your home directory (`~/.m2/repository`), and every later build reads it from there. One dependency you wrote brought many jars (a starter).
3. **The lifecycle: a fixed sequence of steps, and you name how far to go.** `./mvnw test` = compile, then test. `./mvnw package` = compile, test, then pack a jar. Asking for a later step runs the earlier ones. The last step in this lesson produces the runnable jar.

## Exact states
**`lesson-02-start`** = `lesson-01-solution` + ONE course-owned file: `ledger-app/src/test/java/dev/ledger/LedgerApplicationTests.java` (`@SpringBootTest`, `@Tag("lesson-02")`; two tests: the Spring context starts and contains the bean `ledgerApplication`; the property `spring.application.name` is `ledger`). The learner reads it, never edits it.
**Task (three small edits, each followed by a run):**
1. `ledger-app/pom.xml`, inside `<dependencies>`: the test starter
   ```xml
       <!-- JUnit Jupiter, AssertJ, Mockito, Spring's test support. Only on the test classpath. -->
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-test</artifactId>
         <scope>test</scope>
       </dependency>
   ```
2. NEW `ledger-app/src/main/resources/application.yaml`:
   ```yaml
   spring:
     application:
       name: ledger

   server:
     port: 8080
   ```
3. `ledger-app/pom.xml`, after `</dependencies>`: the Boot plugin
   ```xml
     <build>
       <plugins>
         <!-- Adds the "repackage" goal to the package phase: turns the thin jar into an executable fat jar. -->
         <plugin>
           <groupId>org.springframework.boot</groupId>
           <artifactId>spring-boot-maven-plugin</artifactId>
         </plugin>
       </plugins>
     </build>
   ```
**`lesson-02-solution`** = start + those. (The parent POM is untouched in lessons 01 and 02.)

## Commands and REAL output (clean checkout, warm caches, in `apps/ledger-api`)
- **At the start state, `./mvnw -B test`** → `[ERROR] COMPILATION ERROR :` in `LedgerApplicationTests.java` (the test imports JUnit and Spring's test support; nothing has fetched them). Same shape as lesson 01's missing-starter error: code mentions a library, no dependency names it. (The individual error lines were cut in my capture; re-run before quoting them.)
- **After edit 1 and 2, `./mvnw -B test`** (2.4 s wall, `Total time: 1.854 s`) — the lines to show, in this order:
  ```
  [INFO] --- resources:3.5.0:resources (default-resources) @ ledger-app ---
  [INFO] --- compiler:3.15.0:compile (default-compile) @ ledger-app ---
  [INFO] --- resources:3.5.0:testResources (default-testResources) @ ledger-app ---
  [INFO] --- compiler:3.15.0:testCompile (default-testCompile) @ ledger-app ---
  [INFO] --- surefire:3.5.6:test (default-test) @ ledger-app ---
  [INFO] Tests run: 2, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 0.861 s -- in dev.ledger.LedgerApplicationTests
  [INFO] BUILD SUCCESS
  ```
  Each `---` line is one step. This is the lifecycle, printed. (Without edit 2 the second test fails: the name is not `ledger` — a nice predict-then-run; the failure text was not captured.)
- **`./mvnw -B package` BEFORE edit 3** (i.e. at lesson 01's state too): a jar of **2,411 bytes** appears in `ledger-app/target/`, and `java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar` answers **`no main manifest attribute, in ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`**. That jar holds your one class and nothing else: no Tomcat, no Spring, and no note saying where to start. THIS is the reason for edit 3 — show the failure first.
- **`./mvnw -B package` after edit 3** (`Total time: 1.821 s`): the same five steps, then
  ```
  [INFO] --- jar:3.5.1:jar (default-jar) @ ledger-app ---
  [INFO] --- spring-boot:4.1.2:repackage (repackage) @ ledger-app ---
  [INFO] Replacing main artifact …/ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar …
  [INFO] Reactor Summary for Ledger API (parent) 0.1.0-SNAPSHOT:
  [INFO] Ledger API (parent) ................................ SUCCESS [  0.001 s]
  [INFO] Ledger App ......................................... SUCCESS [  1.719 s]
  ```
  `ls -l ledger-app/target`: `ledger-app-0.1.0-SNAPSHOT.jar` **19,963,355 bytes** and `ledger-app-0.1.0-SNAPSHOT.jar.original` **2,750 bytes** (the small jar, kept), plus folders `classes`, `test-classes`, `surefire-reports`, `generated-sources`, `maven-archiver`, `maven-status`.
  Inside the big jar (`unzip -l`): `BOOT-INF/classes/dev/ledger/LedgerApplication.class` (yours), **34** jars under `BOOT-INF/lib/` (e.g. `tomcat-embed-core-11.0.27.jar`, `spring-boot-4.1.2.jar`, `spring-webmvc-7.0.10.jar`), and `org/springframework/boot/loader/launch/JarLauncher.class`; its `META-INF/MANIFEST.MF` says `Main-Class: org.springframework.boot.loader.launch.JarLauncher` and `Start-Class: dev.ledger.LedgerApplication`.
- **`java -jar ledger-app/target/ledger-app-0.1.0-SNAPSHOT.jar`** starts the same server (same log as lesson 01, no Maven lines before the banner). The check does exactly this on a free port.
- **Where the jars live:** `ls ~/.m2/repository/org/springframework/boot/spring-boot-starter-webmvc/4.1.2/` → `spring-boot-starter-webmvc-4.1.2.jar`, `…-4.1.2.pom`, `…jar.sha1`, `_remote.repositories`. The folder path IS the coordinates.
- **One dependency, many jars:** `./mvnw -B -pl ledger-app dependency:tree` begins
  ```
  [INFO] dev.ledger:ledger-app:jar:0.1.0-SNAPSHOT
  [INFO] +- org.springframework.boot:spring-boot-starter-webmvc:jar:4.1.2:compile
  [INFO] |  +- org.springframework.boot:spring-boot-starter-tomcat:jar:4.1.2:compile
  [INFO] |  \- org.springframework.boot:spring-boot-webmvc:jar:4.1.2:compile
  [INFO] \- org.springframework.boot:spring-boot-starter-test:jar:4.1.2:test
  ```
  (use it as a picture of "a starter stands for a set"; the full reading of this tree is lesson 09).
- First-run download size/time on a cold `~/.m2`: not measured here; the older notes file has figures from the original build of this lesson — reuse only what is still the same command.

## Deferral ledger
| Seen in lesson 02 | Say now | Explained in |
|---|---|---|
| `<parent>` at the top of both POMs, `<relativePath>` | "the sheet this sheet builds on; it is why you write no versions" — standard opening | **49** |
| `<modules>`, `<packaging>pom</packaging>`, two POMs | "the project has an outer sheet and one part" | **49** (what the two files are), 07 (modules properly) |
| `0.1.0-SNAPSHOT` | "a version still being worked on" | **49** (one sentence more), 42 (properly) |
| `<scope>test</scope>` | "needed for tests only; not packed into the jar" | 08 |
| plugins, goals (`surefire:3.5.6:test`, `jar:3.5.1:jar`, `spring-boot:…:repackage`) | "each step is done by a small add-on called a plugin; the name after the colon is the job" | **49** (a plugin goal bound to a phase; configured vs run), 24 (executions) |
| how `repackage` lays out the jar (`BOOT-INF`, the launcher) | "Boot's plugin repacks the small jar with all libraries and a starter program" | 08 (what ships in `BOOT-INF/lib`), 41 (packaging the whole app) |
| `mvnw` and the wrapper files | "the project's own Maven launcher" | **49** |
| Maven Central, other repositories, settings | "the public warehouse" | 42, 45 |
| `@SpringBootTest`, the test's two assertions | "starts the application the way `main` would, without the port" | 03 (the context), 04 (slice tests), 22-style testing lessons |
| `application.yaml`, `server.port` | "the application's settings file" | 05 |
| `-B` in commands | "batch mode: plain log lines" (or leave it out of the learner's commands) | 43 |

## Checks (3)
`junit-lesson-02` (`./mvnw -q -B -pl ledger-app -am test -Dgroups=lesson-02 …` + `surefire-ran.mjs . 1`) · `executable-jar` (`./mvnw -q -B -ntp -DskipTests package` then `checks/jar-structure.mjs` on the version's jar: launcher, `BOOT-INF/classes/dev/ledger/LedgerApplication.class`, libraries, `Start-Class`) · `runs-from-jar` (lesson 01's `server-answers.mjs <dir> jar`: `java -jar` on a free port, must answer, stopped afterwards).
At `lesson-02-start` all three fail (test compilation; a 2.4 kB jar with no launcher; `no main manifest attribute`).

## Own vs lookup
- **Own:** what a build tool does (fetch, compile, test, pack) and that it is not part of the running program; a POM lists what, by coordinates; jars are downloaded once into `~/.m2/repository`; the lifecycle is ordered and "later includes earlier"; `target/` is disposable output; the difference between the small jar and the runnable jar and why `java -jar` failed on the first; reading a build log top to bottom: which step, which project, success or the first ERROR.
- **Lookup:** XML of dependency/plugin blocks, plugin names and versions, the exact phase list beyond compile → test → package, jar internals' folder names, flags.

## With your assistant
1. "Ask: 'Why does `java -jar` say no main manifest attribute?'" — a correct answer names the Spring Boot Maven plugin's repackage (or an executable-jar manifest); check it does NOT tell you to hand-write a `MANIFEST.MF` or add a shade plugin (plausible, wrong for this project).
2. "Ask it to add JUnit so `./mvnw test` runs." — check the answer adds `spring-boot-starter-test` with `<scope>test</scope>` and NO `<version>`; an assistant that pins a version here is fighting the parent (lesson 09 says why).

## Sources / unverified
Maven docs (Introduction to the Build Lifecycle; POM reference) and Boot's Maven plugin page (repackage) NOT fetched in this pass; quotes in the older notes file were fetched when the original lesson was built — re-fetch before quoting. All output above is real (Maven 3.9.15, Boot 4.1.2, JDK 25.0.2).

---

## Writer's notes — intuition-first pilot (2026-12-20)

The old `lesson.md` (prof-notes style, rejected) is replaced; facts reused from it and from `NOTES.before-intuition-first.md`: 34 jars, 19,963,355 / 2,750 bytes, the repackage log line, the manifest's `Main-Class`/`Start-Class`, `expected: "ledger"` failure shape. Nothing of its structure or sentences is kept. The old Boot 3→4 table, the enforcer material and the conditions report (`--debug`) have no home here: the enforcer is lesson 03's task, auto-configuration is lessons 04/06.

**Idea list, in order.** (1) What a build tool is: the by-hand build of today's server (34 jars, javac with all of them, tests, pack), the general contractor picture (the POM says what, Maven knows how), Maven's fixed folder layout (picks up lesson 01's `src/main/java` promise). (2) What the POM says, read in three bands (standard opening → parked to 49; who this project is → parent parked to 49; what it needs), coordinates as publisher/title/edition, why no version (the parent's tested list → 08/49; picks up lesson 01's promise), a trap for assistants that pin versions. (3) Where jars come from and live: warehouse (Maven Central) and shelf (`~/.m2/repository`), once per machine, folder path = coordinates, the starter opened (4,749 bytes, no code, a POM naming five dependencies), transitive dependencies. (4) The lifecycle as a set menu: asking for a stage runs the ones before it; `target` is disposable; reading Maven's half of the log (each `---` line = tool:version:job; plugins named and parked to 49); `spring-boot:run` explained as a plugin job that first runs the stages up to compiling (picks up lesson 01's promise). (5) The jar: the plain jar (2,650 bytes, `no main manifest attribute`), the manifest as the box's label, why the plain shape is right for libraries, Spring Boot's repackage step, the executable jar, Maven gone at run time; wheel vs PyInstaller bridge. Ideas 4 and 5 are one idea in the brief (the lifecycle's last stage is the jar); I kept them as two sections because the jar needs its own picture. No split recommended.

**Figures (7):** 2.1 stack map highlight `maven`, builtThrough 02; 2.2 what Maven does (POM + sources → Maven → fetch/compile/test/pack → jar); 2.3 warehouse and shelf; 2.4 the starter's dependency tree (simplified, Tomcat in crimson); 2.5 lifecycle snapshot panels (a) compile (b) test (c) package; 2.6 plain jar vs executable jar (compare); 2.7 run by Maven vs `java -jar` (compare).

**Exercises:** Try-it "print the tree yourself" (`dependency:tree`, real first lines); Your turn "Where does it live?" (folder from coordinates; tomcat-embed-core 11.0.27 = 3,656,521 bytes on our shelf); Worked example "one error, located by its stage" (the real testCompile errors at `lesson-02-start`); Your turn "Predict the package" (no plugin / no yaml / compile only); Try-it "With your assistant: the manifest error" (right answer: Boot plugin repackage; wrong: hand-written MANIFEST.MF, shade plugin). Traps: "a version you add is not a version you control", "a green build is not a runnable program".

**What was run (scratch worktrees, JDK 25.0.2, Maven 3.9.15, spare port 8094/8097):** at `lesson-02-start` `./mvnw test` → testCompile errors (`[3,35] package org.assertj.core.api does not exist`, `[5,29] package org.junit.jupiter.api does not exist`, `[8,45] package org.springframework.boot.test.context does not exist`, …); test starter only → `Tests run: 2, Failures: 1` with `expected: "ledger"` / `but was: null`; with yaml → `Tests run: 2, Failures: 0`, `BUILD SUCCESS`, the five `---` lines quoted; package without plugin → plain jar 2,650 bytes (11 entries: manifest, `LedgerApplication.class` 727 bytes, `application.yaml`, Maven metadata) and `no main manifest attribute`; with plugin → `repackage` line, 19,963,355 + 2,750 `.original`, 34 jars in `BOOT-INF/lib`, manifest lines quoted; `java -jar … --server.port=8094` → `Started LedgerApplication`, curl → 404 JSON; `./mvnw compile` → only resources + compile (Figure 2.5a); `./mvnw clean` → `Deleting ledger-app/target`; `~/.m2/repository/.../spring-boot-starter-webmvc/4.1.2/` listing; starter jar contents (MANIFEST, LICENSE, NOTICE) and its POM's five dependencies; `dependency:tree` first lines. `target/` is git-ignored (`.gitignore` line 52 in the answer key).
**Learner test:** followed "Your task" literally in a fresh worktree of `lesson-02-start` (every expected output in the recipe appeared) → `npm run check -- 02 --repo <worktree>` 3/3 ✔. Byte counts there were 2,599 / 19,963,244 / 2,639 because that POM carried the answer key's comment; the lesson now says the learner's counts will differ by a few dozen bytes (each jar embeds the POM).

**Books modelled on:** Sonatype, *Maven by Example*, ch. 1 "Introducing Apache Maven" (convention over configuration; a build tool as declarative description + standard lifecycle) for "What a build tool is", and ch. 3 "A Simple Maven Project" (the POM, coordinates, repositories, the lifecycle, in that order) for the section order; Spilcă, *Spring Start Here*, ch. 1 (what Spring Boot adds to packaging) for the executable jar; *Head First Java* (the jar and its manifest, explained as a label before any syntax) for "The jar".

**Deferral ledger (frontmatter, 13 entries):** parent/relativePath/two POMs, POM opening lines, SNAPSHOT, plugins and goal binding, the other lifecycle stages, `./mvnw` → 49; Reactor lines → 07; `<scope>test</scope>`, the whole dependency tree and the BOM, `BOOT-INF`/launcher → 08; `@SpringBootTest` → 03; `application.yaml` settings → 05; other repositories/`settings.xml` → 42. Lesson 01's promises to 02 are all picked up (POM and coordinates, `spring-boot:run`, Maven's log half, `src/main/java`, the missing version).

**Validator / terms / render:** 0 errors, 0 warnings, ≈3,700 prose words, 7 figures, quiz 5 (rewritten: stages, the shelf, the manifest, locating an error by stage, why 20 MB), hints 3 (rewritten for the new task: no enforcer, no main class); terms list reviewed; render-check ✔ (both viewports, IDE open/closed, both themes, 640/1600 columns).

**Unsure:** the POM listing in "What the POM says" shows the learner's file as lesson 01 left it (without the answer key's comment `No <version>: the parent's BOM manages it.`); the Check flow's "differs but checks pass" verdict will show that comment as a difference. Harmless, but the comment says "BOM" before lesson 09.

---

## Pilot fixes after the cold-reader review (2026-12-20, second pass)
- **Pictures, all from the branch family** (`_shared/pictures.md`):
  - Maven is the contractor; the POM is the plan; the parent is head office's standard plan.
  - Coordinates are a supplier's catalogue number; Central and `~/.m2` are the warehouse and the stockroom shelf.
  - The lifecycle is the contractor's phases (frame, inspect, hand over), replacing the set menu.
  - Plugins are the tradespeople sent to each phase. NEW Figure 2.6, "Phases are slots; plugins are the workers", shows the Spring Boot plugin as an extra worker under package, before the task asks for it.
  - The jar is a sealed, labelled box, and the manifest is its packing label.
  - repackage is the shipping container, and the **launcher** is the foreman (never called a starter).
  - `target` is the workshop floor.
- **Phase.** Maven's word **phase** is used throughout and said once to mean a stage of the build. Job names (`compile`, `testCompile`, `test`) are kept apart from phases. A new trap, "a job name is not a phase", quotes the real error `Unknown lifecycle phase "testCompile"` and names the `test-compile` phase (output captured).
- **Log reading** is reduced to "each `---` line is one job starting; recognise compile / testCompile / test; the resources lines are preparation". The field-by-field reading is gone. The Worked example now locates the error by its job.
- **Jar definition fixed:** a jar is the same kind of file as the library jars, and whether it can be started is a separate question.
- **Numbers re-measured on the learner's real path.** The POM is as lesson 01's text leaves it (without the answer key's comment), and `lesson-02-start`'s test was added by hand as Start lesson would. Plain jar 2,550 bytes, `.original` 2,589 (39 bytes more because the embedded POM copy now holds the plugin block), executable jar 19,963,194. All three are stable across rebuilds, and all are explained in the text. The old 2,650 / 2,750 / 19,963,355 came from the answer key's POM.
- **Smaller fixes:**
  - Figure 2.4 has five children and says it is simplified (`http-converter` → `spring-web` per the real tree).
  - "five dependencies" now agrees with the figure.
  - "manifest" is avoided before its definition (now "a small label file").
  - The `name:job` form gets one clause at the Try-it.
  - The two extra words of a dependency-tree line are named, and the last one is parked to 08.
  - `clean` is described as a separate command, not a phase.
  - The IDE hides `target` (from `ide.ts` files.exclude).
  - JUnit = Java's pytest; AssertJ = readable `assertThat`; Mockito = a testing library the test starter brings.
  - "Maven looks there by default".
  - The `spring-boot:run` paragraph no longer cites a log line lesson 01 never showed.
  - Module is named once.
  - `-pl` is in the deferral ledger (07).
- **Task.** It starts with Start lesson (Build → Task), which brings the test file, then `cd apps/ledger-api`. Check my work is the main route, with `npm run check -- 02` as the alternative.
- **Quiz.** Q1's correct option no longer mentions preparation steps. Stage wording is changed to phase or job everywhere, including the hints.
- **Re-run.** The learner's path in one fresh worktree: lesson 01's text, then the lesson-02 test file, then this recipe step by step. Every expected output in the recipe appeared verbatim. Checks 3/3 ✔. Validator 0/0. Render-check ✔ (8 figures).
