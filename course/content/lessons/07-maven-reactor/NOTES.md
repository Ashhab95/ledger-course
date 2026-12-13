# Lesson 07 — writer notes (P4, W2)

## Sources of truth
- Diff: `git -C reference diff -M lesson-07-start lesson-07-solution` (8 renames at 100% similarity, new `ledger-core/pom.xml`, parent + app POM edits, `project.json` serve command; the other project.json targets were only reformatted). Start delta: `ReactorSmokeTest`.
- Real output from a throwaway worktree of `lesson-07-solution` (removed afterwards). `~/.m2/repository/dev/ledger` did not exist, so `-pl ledger-app` alone genuinely fails.

## Docs fetched (2026-11-09)
- https://maven.apache.org/guides/mini/guide-multiple-modules.html: reactor duties (quoted), sorting rules incl. "`dependencyManagement` and `pluginManagement` elements do not cause a change to the reactor sort order", `--projects/--also-make/--also-make-dependents`.
- https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation: aggregation vs inheritance, `${project.version}`.
- https://maven.apache.org/ref/3.9.15/maven-embedder/cli.html (+ `./mvnw --help` on 3.9.15): `-pl`, `-am`, `-amd`, `-N`, `-o` descriptions (quoted).
- https://maven.apache.org/surefire/maven-surefire-plugin/examples/single-test.html and /test-mojo.html (3.6.1 docs): `-Dtest`, `#method` ("supported for junit 4.x and TestNg"), `failIfNoSpecifiedTests` default true, user property `surefire.failIfNoSpecifiedTests`.
- https://docs.spring.io/spring-boot/maven-plugin/run.html (4.1.2): `skip` parameter, user property `spring-boot.run.skip`, default false.

## Checked outputs used in the text
- `./mvnw -pl ledger-app test` → `Could not find artifact dev.ledger:ledger-core:jar:0.1.0-SNAPSHOT`.
- `./mvnw -pl ledger-app -am test -Dgroups=lesson-07 …` → Reactor Build Order parent/core/app; ReactorSmokeTest `Tests run: 2, Failures: 0`.
- `./mvnw -pl ledger-core -amd validate` → Ledger Core, Ledger App (no parent).
- `-pl ledger-core test -Dtest=AccountServiceTest` → `Tests run: 3`; `#listAccountsDelegatesToTheRepository` → `Tests run: 1` (JUnit Jupiter, Surefire 3.5.6 as managed by Boot 4.1.2: the docs' "junit 4.x and TestNg" note is outdated, flagged as a gotcha).
- `-pl ledger-app -am test -Dtest=AccountServiceTest` → fails in app: `No tests matching pattern "AccountServiceTest" were executed! (Set -Dsurefire.failIfNoSpecifiedTests=false to ignore this error.)`; passes with the flag.
- `help:evaluate -N project.modules` → ledger-core, ledger-app. reactor-structure.mjs passes on the solution.

## Answer-key defect: found, fixed by the orchestrator, lesson updated
- Originally `./mvnw -pl ledger-app -am spring-boot:run` failed: `Failed to execute goal org.springframework.boot:spring-boot-maven-plugin:4.1.2:run (default-cli) on project ledger-api: Unable to find a suitable main class`. `-am` also selects the parent, and only ledger-core skipped the run goal.
- Fix in the rewritten lesson-07-solution: the parent `<build><pluginManagement>` configures `spring-boot-maven-plugin` with `<skip>true</skip>`, and `ledger-app`'s plugin `<configuration>` has `<skip>false</skip>`. `ledger-core` keeps its `spring-boot.run.skip` property.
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
- Observed: `git diff lesson-07-start lesson-07-solution` now also lists `libs/api-client/src/generated/**` (about 30 files), probably a side effect of the history rewrite. The lesson ignores them.

## Deviations / observations
- Fig 1.16 uses kit type `boxes` instead of the plan's `tree`, because the tree type cannot draw the cross edge ledger-app → ledger-core that the figure is about.
- After the move, `ledger-core` has no `spring-boot-configuration-processor`, so IDE metadata for `ledger.*` keys is no longer generated (LedgerProperties now lives in core). Not mentioned in the lesson; harmless for checks.

## Unverified
- The `install`/stale-SNAPSHOT gotcha is standard Maven resolution behaviour; not run here on purpose (installing into the shared `~/.m2` would mask `-pl` failures for other agents' verification runs).

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style, with the most figures of the four lessons: 9 (7.1–7.9), was 2. 7.1 is the one-module vs two-module comparison; 7.2 the POM inheritance tree; 7.3 parent/module/dependency, three relationships; 7.4 reactor sorting in panels; 7.5 the reactor-summary timeline; 7.6 the sibling lookup (reactor → ~/.m2 → Central); 7.7 module selection; 7.8 pluginManagement skip panels; 7.9 the run.
- Boxes: 2 keyidea, 3 worked, 3 yourturn, 2 trap, 1 tryit, 1 docs. Code listings match `lesson-07-solution`; `←` comments are marked as ours.
- New real output from a throwaway worktree of `lesson-07-solution` (removed afterwards):
  - `./mvnw test` Reactor Summary: parent 0.122 s, core 1.125 s, app 2.609 s (Figure 7.5).
  - With `<modules>` swapped (app first): build order is still parent, core, app (worked example 7.2).
  - Adding a `ledger-app` dependency to `ledger-core`: `The projects in the reactor contain a cyclic reference: … ledger-core --> ledger-app --> ledger-core` (the trap).
  - A `@RestController` class in ledger-core: `package org.springframework.web.bind.annotation does not exist` (worked example 7.1).
  - `-pl ledger-core -amd validate`: Ledger Core, Ledger App (no parent).
  - `help:effective-pom -Dverbose` for ledger-app: plugin version from spring-boot-dependencies line 3746, repackage execution and mainClass from spring-boot-starter-parent lines 212/217, `<skip>false</skip>` from ledger-app line 69, `<profile>dev</profile>` from line 72, and the parent's `<skip>true</skip>` (ledger-api line 54) only in the pluginManagement copy; the ledger-core dependency's version comes from ledger-api line 39 (worked example 7.3).
  - `-pl ledger-app -am spring-boot:run`: `--- spring-boot:4.1.2:run (default-cli) @ ledger-api ---`, then core, then the app answers `/api/bank`.
- **Environment problem (reported to the orchestrator, not fixed):** `~/.m2/repository/dev/ledger/{ledger-api,ledger-app,ledger-core}` exist, installed 2026-12-12 12:39–12:43 by some other process, and hold a 15-class ledger-core from a later lesson. As a result, `./mvnw -pl ledger-app compile` SUCCEEDS at lesson-07-solution (checked; `dependency:list` resolves ledger-core from the local repo). The lesson's question 1 and its failure claim assume a clean `~/.m2`, so on this machine a learner will not see the failure until those directories are removed. The lesson now says so (trap "A passing -pl build is not proof", and the try-it). The `Could not find artifact` text is the earlier writer's captured output from a clean `~/.m2`.
- Render check passes (scratch server on 4391 serving `devDiagramsHtml`): min text 11.0px, all 484px. Validator: 0 errors, 0 warnings.
- Kit wishes: 7.3 would benefit from curved edges, so the `<parent>`/`<module>` pairs do not need hand-routed corners; 7.9 is a natural `sequence` diagram; 7.4 wants arrows between panels (a)→(b)→(c).

**Figure pass (2026-12-12).** Figure 7.9 upgraded from boxes to a `sequence` diagram (./mvnw, ledger-api, ledger-core, ledger-app, curl): the old figure did not show the parent at all, although the caption says the goal is skipped twice; now messages 1–2 are the two skipped runs, message 3 (accent) is `target/classes` reaching ledger-app, 4–5 start the app and call it. Figure 7.3 re-laid out symmetrically: both `<parent>` pills sit on the top horizontals and both `<module>` pills on the middle horizontals (one was on a vertical, one lifted). Figure 7.1: more room between AccountController and AccountService so the "may import" pill no longer covers its whole arrow. Captions 7.5–7.7 put code in backticks. 7.4 panel links considered and not added (the three panels read left to right without them). Render-check ✔ (9 figures); validator 0 errors, 0 warnings.
