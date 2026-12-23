# Lesson 08 — writer notes (P4, W2)

## Sources of truth
- Diff: `git -C reference diff -M lesson-08-start lesson-08-solution` (8 renames at 100% similarity, new `ledger-core/pom.xml`, parent + app POM edits, `project.json` serve command; the other project.json targets were only reformatted). Start delta: `ReactorSmokeTest`.
- Real output from a throwaway worktree of `lesson-08-solution` (removed afterwards). `~/.m2/repository/dev/ledger` did not exist, so `-pl ledger-app` alone genuinely fails.

## Docs fetched (2026-11-09)
- https://maven.apache.org/guides/mini/guide-multiple-modules.html: reactor duties (quoted), sorting rules incl. "`dependencyManagement` and `pluginManagement` elements do not cause a change to the reactor sort order", `--projects/--also-make/--also-make-dependents`.
- https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation: aggregation vs inheritance, `${project.version}`.
- https://maven.apache.org/ref/3.9.15/maven-embedder/cli.html (+ `./mvnw --help` on 3.9.15): `-pl`, `-am`, `-amd`, `-N`, `-o` descriptions (quoted).
- https://maven.apache.org/surefire/maven-surefire-plugin/examples/single-test.html and /test-mojo.html (3.6.1 docs): `-Dtest`, `#method` ("supported for junit 4.x and TestNg"), `failIfNoSpecifiedTests` default true, user property `surefire.failIfNoSpecifiedTests`.
- https://docs.spring.io/spring-boot/maven-plugin/run.html (4.1.2): `skip` parameter, user property `spring-boot.run.skip`, default false.

## Checked outputs used in the text
- `./mvnw -pl ledger-app test` → `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT`.
- `./mvnw -pl ledger-app -am test -Dgroups=lesson-08 …` → Reactor Build Order parent/core/app; ReactorSmokeTest `Tests run: 2, Failures: 0`.
- `./mvnw -pl ledger-core -amd validate` → Ledger Core, Ledger App (no parent).
- `-pl ledger-core test -Dtest=AccountServiceTest` → `Tests run: 3`; `#listAccountsDelegatesToTheRepository` → `Tests run: 1` (JUnit Jupiter, Surefire 3.5.6 as managed by Boot 4.1.2: the docs' "junit 4.x and TestNg" note is outdated, flagged as a gotcha).
- `-pl ledger-app -am test -Dtest=AccountServiceTest` → fails in app: `No tests matching pattern "AccountServiceTest" were executed! (Set -Dsurefire.failIfNoSpecifiedTests=false to ignore this error.)`; passes with the flag.
- `help:evaluate -N project.modules` → ledger-core, ledger-app. reactor-structure.mjs passes on the solution.

## Answer-key defect: found, fixed by the orchestrator, lesson updated
- Originally `./mvnw -pl ledger-app -am spring-boot:run` failed: `Failed to execute goal org.springframework.boot:spring-boot-maven-plugin:4.1.2:run (default-cli) on project ledger-api: Unable to find a suitable main class`. `-am` also selects the parent, and only ledger-core skipped the run goal.
- Fix in the rewritten lesson-08-solution: the parent `<build><pluginManagement>` configures `spring-boot-maven-plugin` with `<skip>true</skip>`, and `ledger-app`'s plugin `<configuration>` has `<skip>false</skip>`. `ledger-core` keeps its `spring-boot.run.skip` property.
- Re-verified in a new worktree of the moved tag:
  - `-pl ledger-app -am spring-boot:run` runs the goal in ledger-api and ledger-core (skipped silently), then starts the app; `/api/bank` answers.
  - `-DskipTests package` still repackages ledger-app (`Start-Class: dev.ledger.LedgerApplication`).
  - reactor-structure.mjs passes, including its new checks for the two `skip` settings.
- Lesson changes:
  - The "Running the app from the reactor" section now shows both POM edits and explains why `-am` pulls in the parent.
  - New JARGON box: pluginManagement vs plugins.
  - The gotcha now explains what happens without the skips and that `-pl ledger-core,ledger-app spring-boot:run` also works.
  - The recipe has new steps 4 and 5 for the two edits.
  - The description of the reactor-structure check mentions both `skip` settings.
- Observed: `git diff lesson-08-start lesson-08-solution` now also lists `libs/api-client/src/generated/**` (about 30 files), probably a side effect of the history rewrite. The lesson ignores them.

## Deviations / observations
- Fig 1.16 uses kit type `boxes` instead of the plan's `tree`, because the tree type cannot draw the cross edge ledger-app → ledger-core that the figure is about.
- After the move, `ledger-core` has no `spring-boot-configuration-processor`, so IDE metadata for `ledger.*` keys is no longer generated (LedgerProperties now lives in core). Not mentioned in the lesson; harmless for checks.

## Unverified
- The `install`/stale-SNAPSHOT gotcha is standard Maven resolution behaviour; not run here on purpose (installing into the shared `~/.m2` would mask `-pl` failures for other agents' verification runs).

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style, with the most figures of the four lessons: 9 (7.1–7.9), was 2. 7.1 is the one-module vs two-module comparison; 7.2 the POM inheritance tree; 7.3 parent/module/dependency, three relationships; 7.4 reactor sorting in panels; 7.5 the reactor-summary timeline; 7.6 the sibling lookup (reactor → ~/.m2 → Central); 7.7 module selection; 7.8 pluginManagement skip panels; 7.9 the run.
- Boxes: 2 keyidea, 3 worked, 3 yourturn, 2 trap, 1 tryit, 1 docs. Code listings match `lesson-08-solution`; `←` comments are marked as ours.
- New real output from a throwaway worktree of `lesson-08-solution` (removed afterwards):
  - `./mvnw test` Reactor Summary: parent 0.122 s, core 1.125 s, app 2.609 s (Figure 8.5).
  - With `<modules>` swapped (app first): build order is still parent, core, app (worked example 8.2).
  - Adding a `ledger-app` dependency to `ledger-core`: `The projects in the reactor contain a cyclic reference: … ledger-core --> ledger-app --> ledger-core` (the trap).
  - A `@RestController` class in ledger-core: `package org.springframework.web.bind.annotation does not exist` (worked example 8.1).
  - `-pl ledger-core -amd validate`: Ledger Core, Ledger App (no parent).
  - `help:effective-pom -Dverbose` for ledger-app: plugin version from spring-boot-dependencies line 3746, repackage execution and mainClass from spring-boot-starter-parent lines 212/217, `<skip>false</skip>` from ledger-app line 69, `<profile>dev</profile>` from line 72, and the parent's `<skip>true</skip>` (ledger-api line 54) only in the pluginManagement copy; the ledger-core dependency's version comes from ledger-api line 39 (worked example 8.3).
  - `-pl ledger-app -am spring-boot:run`: `--- spring-boot:4.1.2:run (default-cli) @ ledger-api ---`, then core, then the app answers `/api/bank`.
- **Environment problem (reported to the orchestrator, not fixed):** `~/.m2/repository/dev/ledger/{ledger-api,ledger-app,ledger-core}` exist, installed 2026-12-12 12:39–12:43 by some other process, and hold a 15-class ledger-core from a later lesson. As a result, `./mvnw -pl ledger-app compile` SUCCEEDS at lesson-08-solution (checked; `dependency:list` resolves ledger-core from the local repo). The lesson's question 1 and its failure claim assume a clean `~/.m2`, so on this machine a learner will not see the failure until those directories are removed. The lesson now says so (trap "A passing -pl build is not proof", and the try-it). The `Could not find artifact` text is the earlier writer's captured output from a clean `~/.m2`.
- Render check passes (scratch server on 4391 serving `devDiagramsHtml`): min text 11.0px, all 484px. Validator: 0 errors, 0 warnings.
- Kit wishes: 7.3 would benefit from curved edges, so the `<parent>`/`<module>` pairs do not need hand-routed corners; 7.9 is a natural `sequence` diagram; 7.4 wants arrows between panels (a)→(b)→(c).

**Figure pass (2026-12-12).** Figure 8.9 upgraded from boxes to a `sequence` diagram (./mvnw, ledger-api, ledger-core, ledger-app, curl): the old figure did not show the parent at all, although the caption says the goal is skipped twice; now messages 1–2 are the two skipped runs, message 3 (accent) is `target/classes` reaching ledger-app, 4–5 start the app and call it. Figure 8.3 re-laid out symmetrically: both `<parent>` pills sit on the top horizontals and both `<module>` pills on the middle horizontals (one was on a vertical, one lifted). Figure 8.1: more room between AccountController and AccountService so the "may import" pill no longer covers its whole arrow. Captions 7.5–7.7 put code in backticks. 7.4 panel links considered and not added (the three panels read left to right without them). Render-check ✔ (9 figures); validator 0 errors, 0 warnings.

---

## Intuition-first rewrite, format 3 (2026-12-22)

**Ideas, in order.** (1) Why one module is no longer enough: a table of which classes need the web; the separation is a habit, not a rule. (2) What a module is and what it can see: picks up lesson 01's deferral ("modules: why the server is split into parts, each with its own POM") with the building-sections picture; a module's compiler sees only its own classes and its dependency list, so the split becomes a compile error; Python workspace comparison; the move table; trap "a package is not a module" (and why component scanning still finds the classes); worked example "a controller in the back office". (3) The new module's plan, read in bands (opening and `<parent>` point back at lesson 03; coordinates at lesson 02; `<properties>` parked to the last section; `spring-boot-starter` vs `-webmvc`). (4) Two arrows in opposite directions: `<modules>` (aggregation, written in the parent, points down) vs `<parent>` (lesson 03, points up), plus the sideways dependency; `<dependencyManagement>` as a plain version table and `${project.version}` (the general mechanism parked to lesson 09). (5) The reactor: picks up lesson 02's deferral (`Reactor Build Order` / `Reactor Summary`), sorting by dependencies (worked example with swapped modules), one project finished before the next (timeline), where the building picture stops fitting (core's jar ends up inside the app's jar), trap on cycles. (6) `-pl` and `-am`: picks up the pilot's deferrals (`-pl ledger-app` in lessons 01/02, and `-am`); the three places Maven looks (this run → `~/.m2` → Central), `-amd`, the selection table, key idea, trap on `install`, Your turn, Try-it on `-Dtest` and the `failIfNoSpecifiedTests` setting seen in check commands. (7) Starting the app from a two-module build: lesson 01's "Unable to find a suitable main class" again, now from the parent; a job named on the command line runs in every project of the run (lesson 02); `<pluginManagement>` as an inherited default (lesson 03 showed "configured is not run"), `<skip>false</skip>` in the app; `project.json` serve line (parked to 17, with `-B -ntp` named as output tuning).

**Pictures.** pictures.md row 07 ("a building with several sections, each with its own plan, built in the order they lean on each other" = the reactor) and the "Before the branch opens" row for a module. Refinement: the back-office section (`ledger-core`) vs the public hall (`ledger-app`), inspection before the next section is started. Where it stops fitting: the sections end up packed as one program (core's jar inside the runnable jar).

**Map.** Figure 8.1 uses the `workspace` view, `highlight: core`, `builtThrough: 07`, as the pilot writer suggested in 00's NOTES. **Map need (not edited):** the workspace view has no edge from `apps/ledger-api` to its modules `ledger-core`/`ledger-app` (only a "modules" edge to `ledger-contract`, which is dashed until lesson 27), so at lesson 08 nothing visually ties the two modules to the server folder. Suggest adding `api → core` and `api → app` edges labelled "modules" (or grouping the three) in `map.json`. The Nx frame label is explained in one sentence and parked ("Nx from lesson 18").

**Book modelled on (sequencing only, nothing quoted).** Sonatype, *Maven by Example*, the multi-module chapter (why split → the parent's module list → inter-module dependency → building from the top); *Maven: The Complete Reference*, the section on the reactor and `-pl/-am/-amd` for the selection table.

**What was run (2026-12-22, scratch worktree `.course-state/rewrite/wt-07`, port 18070, removed afterwards).**
- lesson-08-start `./mvnw test`: `ReactorSmokeTest` fails, location `…/ledger-app/target/classes/` does not contain `ledger-core`.
- After moving files but before wiring: `compile` → `cannot find symbol` in `DemoDataLoader`, `AccountController`, … (not used in the text).
- After the split: `./mvnw test` Reactor Build Order parent/core/app; Reactor Summary 0.101 s / 1.659 s / 2.525 s, total 4.405 s (Figure 8.5).
- `-pl ledger-app test` → `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT` (the shelf holds only `ledger-core` 1.0.0 and 1.1.0-SNAPSHOT from other runs, so the failure is honest on this machine today); `-pl ledger-app -am validate` → three projects; `-pl ledger-core -amd validate` → Ledger Core, Ledger App.
- Modules swapped → order unchanged. Cycle → `The projects in the reactor contain a cyclic reference: … ledger-core:0.1.0-SNAPSHOT --> ledger-app:0.1.0-SNAPSHOT …`. `@RestController` in core → `package org.springframework.web.bind.annotation does not exist`.
- Without the skip settings: `-pl ledger-app -am spring-boot:run` → `… on project ledger-api: Unable to find a suitable main class, please add a 'mainClass' property`. With them: the run goal is printed for ledger-api and ledger-core and silently skipped, the app starts, `/api/bank` answers.
- `-pl ledger-core test -Dtest=AccountServiceTest` → 3 tests; `-pl ledger-app -am test -Dtest=AccountServiceTest` → passes in core, fails in app with `No tests matching pattern …`.
- `-DskipTests package` → `BOOT-INF/lib/ledger-core-0.1.0-SNAPSHOT.jar`, 10,881 bytes, inside the runnable jar.
- Recipe followed from the text in a fresh reset of the worktree; POMs byte-identical to `lesson-08-solution`; `npm run check -- 08 --repo <wt-07>` → 3/3.

**Unverified.** None load-bearing.

**Deferral ledger.** Picked up here: modules and why the split (from 01), `Reactor Summary`/`Reactor Build Order` (from 02), `-pl ledger-app` (from 01 and 02), `-am`. Parked: BOM and `<dependencyManagement>` in general → 08; the inside of the runnable jar → 08; a third, generated module → 24; `project.json` and Nx's serve command → 17; resuming a failed build and offline builds → 43; `install` → 42.

**From the old lesson, no longer here.** The `help:effective-pom -Dverbose` "one plugin, four authors" worked example (effective POM is lesson 03's tool; too much for one idea here); the `ReactorSmokeTest` code-source explanation (reduced to one sentence in the task); `-o` offline (parked to 43); the old Figure 8.2 inheritance tree up to `spring-boot-dependencies` (lesson 03's subject).

**Validation.** validate-content 0 errors / 0 warnings, 4,221 prose words, 8 figures; terms-first-use reviewed; render-check ✔.

**Split?** Not needed at this length. If one were wanted, cut before "Starting the application from a two-module build" (the skip/pluginManagement part could join lesson 09's start).
