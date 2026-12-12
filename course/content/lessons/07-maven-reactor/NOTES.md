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
