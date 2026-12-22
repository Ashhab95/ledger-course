# Lesson 45 — answer-key notes (P2)

**What changes in the app:** nothing a user sees. The build conventions every Ledger Java service should share now live in ONE published artefact, `dev.ledger-platform:ledger-parent`, which `apps/ledger-api` inherits by coordinates and version. Lesson 46's new Spring service inherits the same parent.

## What is simulated and what is identical (say this early and plainly)
- Simulated: at work the parent lives in its OWN git repository and is published to a repository manager (Nexus/Artifactory). Here it is a folder of the same workspace (`platform/ledger-parent/`) and the "repository manager" is a folder in Maven's repository layout (`platform/repo/`), committed to git.
- Identical: the parent has its own coordinates and version line, is NOT a module of any reactor, is published with `deploy`, and is resolved by the services from a repository (`<relativePath/>` empty) — the resolution, the version bump workflow and every override rule are exactly what they are at work.

## Start delta
EMPTY commit. Nothing compiles differently; the checks live in the course repo.

## Solution delta
| File | Change |
|---|---|
| NEW `platform/ledger-parent/pom.xml` | `dev.ledger-platform:ledger-parent:1.1.0`, `<packaging>pom</packaging>`, parent `spring-boot-starter-parent:4.1.2` (`<relativePath/>`). Properties `java.version 21`, `openapi-generator.version 7.27.0`, `maven.install.skip true`. `pluginManagement`: `spring-boot-maven-plugin` `<skip>true</skip>`, `versions-maven-plugin` `<generateBackupPoms>false</generateBackupPoms>` (new in 1.1.0), `openapi-generator-maven-plugin` `<version>${openapi-generator.version}</version>`. `<build><plugins>`: enforcer execution `enforce-java` (phase `validate`) with `requireJavaVersion [21,)` and — new in 1.1.0 — `requireMavenVersion [3.9,)`. |
| NEW `platform/ledger-parent/.mvn/maven.config` | one line `--no-transfer-progress`; its real job is to give the parent its own `.mvn` (see gotcha 2) |
| NEW `platform/repo/dev/ledger-platform/ledger-parent/{1.0.0,1.1.0}/ledger-parent-<v>.pom` (+ `.md5/.sha1`), `maven-metadata.xml` | the two published releases |
| NEW `platform/project.json` | Nx project `ledger-parent` (root `platform/`, tags `type:platform`, `scope:shared`), targets `validate` and `publish` (`../../apps/ledger-api/mvnw -B -ntp deploy -DaltDeploymentRepository=ledger-platform::file:../repo`, cwd `platform/ledger-parent`) |
| `apps/ledger-api/pom.xml` | `<parent>` is now `dev.ledger-platform:ledger-parent:1.1.0` with `<relativePath/>`; REMOVED: `java.version`, `openapi-generator.version`, `maven.install.skip`, the whole `<build>` (Boot-plugin `pluginManagement` and the enforcer execution). Kept: `springdoc.version`, `<modules>`, `dependencyManagement` (own modules + guava-bom import) |
| `apps/ledger-api/ledger-contract/pom.xml` | the generator plugin loses its `<version>` (managed by the parent) |
| `apps/ledger-api/.mvn/settings.xml` | profile `ledger-platform` (repository id `ledger-platform`, `<url>file:../../platform/repo</url>`, releases + snapshots enabled) listed under `<activeProfiles>` |
| NEW `.mvn/maven.config` + `.mvn/settings.xml` at the WORKSPACE ROOT | same repository as `file:platform/repo` (gotcha 1) |
| `apps/ledger-api/project.json` | `implicitDependencies` += `ledger-parent` |
| `eslint.config.mjs` | `{ sourceTag: 'type:platform', onlyDependOnLibsWithTags: [] }`; `type:api` may depend on `type:platform` |

## The commands, in order, with real output
(`M` = `../../apps/ledger-api/mvnw`, run in `platform/ledger-parent`; the service commands run in `apps/ledger-api`.)
1. Publish 1.0.0: `M -B -ntp deploy -DaltDeploymentRepository=ledger-platform::file:../repo` → `[INFO] --- install:3.1.4:install (default-install) @ ledger-parent ---` / `[INFO] Skipping artifact installation` / `BUILD SUCCESS`. Result: `platform/repo/dev/ledger-platform/ledger-parent/1.0.0/ledger-parent-1.0.0.pom` and `…/maven-metadata.xml`. A `pom`-packaged project deploys exactly one file: its POM.
2. Point the reactor at it (edit `<parent>`, delete what is inherited, add the repository to settings), then `./mvnw -q -B validate` → silent success; `./mvnw -q -B -N help:evaluate -Dexpression=project.parent.version -DforceStdout` → `1.0.0`; `…-Dexpression=maven.compiler.release…` → `21`.
3. Bump the parent: `M -B -ntp versions:set -DnewVersion=1.1.0 -DgenerateBackupPoms=false` → `Processing change of dev.ledger-platform:ledger-parent:1.0.0 -> 1.1.0`; add the two changes; deploy again. `platform/repo/…/maven-metadata.xml` now has `<release>1.1.0</release>` and versions `1.0.0`, `1.1.0`.
4. In the service: `./mvnw -B -N versions:display-parent-updates` →
   ```
   [INFO] The parent project has a newer version:
   [INFO]   dev.ledger-platform:ledger-parent .................. 1.0.0 -> 1.1.0
   ```
   `./mvnw -B -N versions:update-parent -DgenerateBackupPoms=false` → `BUILD SUCCESS`, `pom.xml` now says `<version>1.1.0</version>` in `<parent>`. (`-N`: only this POM; the modules' parent is the reactor POM, not ledger-parent.) After adopting 1.1.0 the `-DgenerateBackupPoms=false` flag is no longer needed — that is one of 1.1.0's two changes, a nice "the bump did something" moment.
5. `./mvnw -B -pl ledger-core validate` after the bump: `[INFO] --- enforcer:3.6.3:enforce (enforce-java) @ ledger-core ---` / `Rule 0: org.apache.maven.enforcer.rules.version.RequireJavaVersion passed` / `Rule 1: org.apache.maven.enforcer.rules.version.RequireMavenVersion passed` — the new rule runs in a module that never mentions the enforcer.

## Where a value comes from — `./mvnw -B -N help:effective-pom -Dverbose` (real lines, leading spaces trimmed)
```
<java.version>21</java.version>  <!-- dev.ledger-platform:ledger-parent:1.1.0, line 27 -->
<maven.compiler.release>21</maven.compiler.release>  <!-- org.springframework.boot:spring-boot-starter-parent:4.1.2, line 16 -->
<maven.install.skip>true</maven.install.skip>  <!-- dev.ledger-platform:ledger-parent:1.1.0, line 32 -->
<openapi-generator.version>7.27.0</openapi-generator.version>  <!-- dev.ledger-platform:ledger-parent:1.1.0, line 29 -->
<springdoc.version>3.2.0</springdoc.version>  <!-- dev.ledger:ledger-api:1.1.0-SNAPSHOT, line 30 -->
<generateBackupPoms>false</generateBackupPoms>  <!-- dev.ledger-platform:ledger-parent:1.1.0, line 52 -->
<version>[21,)</version>  <!-- dev.ledger-platform:ledger-parent:1.1.0, line 78 -->
<commons-lang3.version>3.20.0</commons-lang3.version>  <!-- org.springframework.boot:spring-boot-dependencies:4.1.2, line 46 -->
```
`maven.compiler.release` is the nice one: starter-parent defines it as `${java.version}`, ledger-parent supplies `java.version` — two POMs cooperate on one value.

### Inheritance chain table (for the tree figure)
| POM | Coordinates | Resolved from | Contributes |
|---|---|---|---|
| module | `dev.ledger:ledger-app` (also `-core`, `-contract`) | disk (`<relativePath>../pom.xml`) | its dependencies, its plugins |
| reactor parent | `dev.ledger:ledger-api:1.1.0-SNAPSHOT` | disk | `<modules>`, `springdoc.version`, management of own modules, guava-bom import |
| platform parent | `dev.ledger-platform:ledger-parent:1.1.0` | repository `ledger-platform` (`platform/repo`), cached in `~/.m2` | Java level, generator version, enforcer rules, never-install, Boot-plugin default, versions-plugin default |
| Boot parent | `org.springframework.boot:spring-boot-starter-parent:4.1.2` | Central (through the mirror) | plugin versions/config, `@…@` filtering, `maven.compiler.release` |
| Boot BOM | `org.springframework.boot:spring-boot-dependencies:4.1.2` | Central | every managed dependency version (`*.version` properties) |
Checked with `help:evaluate`: `project.parent.artifactId` = `ledger-parent`, `project.parent.parent.artifactId` = `spring-boot-starter-parent`, `project.parent.parent.parent.artifactId` = `spring-boot-dependencies`.

## Overriding — four experiments run on the answer key (each reverted afterwards; none is part of the solution)
1. **A property in ONE module.** `<commons-lang3.version>3.19.0</commons-lang3.version>` added to `ledger-core/pom.xml` only. `./mvnw -B -pl ledger-core dependency:tree -Dincludes=org.apache.commons:commons-lang3`: before `\- org.apache.commons:commons-lang3:jar:3.20.0:compile`, after `…:3.19.0:compile`. BUT `./mvnw -B -pl ledger-app -am dependency:tree -Dincludes=…` then shows `@ ledger-core … 3.19.0` and `@ ledger-app … commons-lang3:jar:3.20.0:compile`: the jar that ships is built by ledger-app, whose own effective POM still says 3.20.0. **A version override in a library module does not travel to its consumers** — to bump it for the service, set the property in the reactor parent (or in ledger-app). This is the best worked example of the lesson.
2. **Switching an inherited execution off.** In `ledger-core`: `<plugin>maven-enforcer-plugin<executions><execution><id>enforce-java</id><phase>none</phase></execution>…`. `./mvnw -B -pl ledger-core validate` before: the three enforcer lines above; after: no enforcer line at all, `BUILD SUCCESS`. The execution is matched by its `<id>`; `<phase>none</phase>` unbinds it.
3. **`versions:set-property`**: `./mvnw -B -N versions:set-property -Dproperty=springdoc.version -DnewVersion=3.2.0` → `[INFO] --- versions:2.21.0:set-property (default-cli) @ ledger-api ---` / `BUILD SUCCESS` (same value, no change written). It edits a property where it is DEFINED in this POM; it cannot edit `openapi-generator.version`, which now lives in the parent — to override that one in the service you would declare the property in the service POM (child wins).
4. **A parent version nobody published** (`<version>1.2.0</version>`): 
   ```
   [FATAL] Non-resolvable parent POM for dev.ledger:ledger-api:1.1.0-SNAPSHOT: The following artifacts could not be resolved: dev.ledger-platform:ledger-parent:pom:1.2.0 (absent): Could not find artifact dev.ledger-platform:ledger-parent:pom:1.2.0 in ledger-platform (file:../../platform/repo) and 'parent.relativePath' points at no local POM @ line 11, column 11
   [ERROR] The build could not read 1 project -> [Help 1]
   ```
   Tie back to lesson 43: the error names the repository it looked in and the exact line of the POM. Note "(absent)" and that NOTHING was built — the model could not even be read.
- NOT run (prose only, mark as such): `dependencyManagement` nearest-wins between ledger-api and ledger-parent; the order of two imported BOMs; `combine.children="append"` / `combine.self="override"` on plugin configuration; a SNAPSHOT parent (`1.2.0-SNAPSHOT` deployed and re-resolved); `versions:display-property-updates` (it queries Central for every property-managed dependency; not run to keep the build offline-friendly). Do not present any of these with invented output.
- What cannot be overridden cleanly: a child cannot REMOVE an inherited plugin declaration or dependency (it can only neutralise it: `<phase>none</phase>`, `<skip>`, `<scope>`/exclusions); it cannot change the parent's `<parent>`; and (experiment 1) a module cannot override a version for its consumers.

## Parent vs BOM (one honest paragraph + the example that is already in the code)
A parent is INHERITED: one per POM, and it brings everything — properties, plugin configuration, executions, dependency management. A BOM is IMPORTED (`<scope>import</scope>` in `dependencyManagement`): as many as you like, and it brings dependency versions only. Ledger does both today: `apps/ledger-api/pom.xml` inherits `ledger-parent` (→ Boot's parent) and imports `guava-bom` (lesson 8). Rule of thumb: build conventions → parent; "these library versions belong together" → BOM. A team that cannot change its parent (it already has one) can still use the platform's versions if the platform also publishes a BOM — not built here.

## Real gotchas hit while building (all reproducible)
1. **Every `nx` command broke on a machine without the cached parent.** `@nx/maven`'s analyzer starts the system `mvn` at the workspace root and reads every POM under the root aggregator; it does not see `apps/ledger-api/.mvn/settings.xml`, so it cannot resolve `ledger-parent`: `npx nx show projects` ended with `[ERROR] [Help 2] …/UnresolvableModelException` (tested with a copy of the local repository that lacked the parent, via `MAVEN_ARGS=-Dmaven.repo.local=<copy>`). On my own machine it "worked" only because an earlier `./mvnw validate` had cached the POM in `~/.m2` — exactly the works-on-my-machine trap of lesson 43. Fix: `.mvn/maven.config` (`-s`, `.mvn/settings.xml`) and `.mvn/settings.xml` at the workspace root with `<url>file:platform/repo</url>`; with them the same test lists all projects and resolves `ledger-parent/1.1.0` into the copy.
2. **…and that root `.mvn` then broke the parent's own build.** Maven looks for `.mvn/` in the start directory and its ancestors; started in `platform/ledger-parent` it found the ROOT one and failed: `[ERROR] The specified user settings file does not exist: …/reference/platform/ledger-parent/.mvn/settings.xml` (the path in `maven.config` is relative to the start directory). Fix: `platform/ledger-parent/.mvn/maven.config` — the parent's own `.mvn`, which stops the upward search. Each independently built Maven project needs its own `.mvn` (lesson 46's service gets one too).
3. A relative `file:` URL (`file:../../platform/repo`) is resolved against the directory Maven is started in. All course commands and Nx targets run from `apps/ledger-api`, so it holds; an absolute URL would contain this workspace's path (and a space).
4. The first resolution writes into the local repository: `~/.m2/repository/dev/ledger-platform/ledger-parent/1.1.0/{ledger-parent-1.1.0.pom, .sha1, _remote.repositories}` plus `maven-metadata-ledger-platform.xml`/`resolver-status.properties` one level up. That is what a local repository is for (a cache of things resolved from remote repositories). **`~/.m2/repository/dev/ledger/` is untouched** — the parent's groupId `dev.ledger-platform` was chosen so the promise of lessons 7, 36 and 43 ("no Ledger service module is ever installed") keeps its exact meaning and lesson 36's check needs no change. Sentences to adjust in other lessons: NONE for 07/36/43 (they talk about `~/.m2/repository/dev/ledger`); lesson 42 may add one forward pointer ("the platform parent of lesson 45 IS cached under `dev/ledger-platform` — resolved from a repository, not installed").

## Nx
- `npx nx show projects --affected --files=platform/repo/dev/ledger-platform/ledger-parent/maven-metadata.xml` → `ledger-parent, ledger-api, dev.ledger:ledger-contract, dev.ledger:ledger-app, dev.ledger:ledger-core, ledger-web-e2e`. Nx cannot see that a POM inherits something resolved from a repository; the edge exists only because `ledger-api` lists `ledger-parent` in `implicitDependencies` (same move as lesson 32's contract edge). `ledger-web`, the libraries and `notifications` are not affected.
- Because `ledger-api`'s cache inputs include `^production`, publishing a parent version (files under `platform/`) invalidates `ledger-api:validate/build/test` — "a parent bump is a code change CI must build", and here it is.

## Checks (4)
- `parent-shape`: parent coordinates/packaging/release version/Boot parent; the five conventions present; enforcer under `<plugins>` with both rules; no `<modules>`; `platform/repo` holds 1.0.0 and 1.1.0, no SNAPSHOT; **the published POM of the source's version is byte-identical to `platform/ledger-parent/pom.xml`** (editing the parent without a new version fails the check — the lesson's rule made mechanical); reactor parent = ledger-parent, a published version newer than 1.0.0, empty `<relativePath/>`, nothing repeated, not a module anywhere; both settings files + root `maven.config` + the parent's own `.mvn`; `nx show projects --affected --files=platform/ledger-parent/pom.xml` contains `ledger-parent` and `ledger-api`, not `ledger-web`/`notifications`.
- `effective-pom`: origins of five properties (as in the listing above), both enforcer rules present, parent chain via `help:evaluate`.
- `bump-rehearsal` (temp copy of `platform/`, `apps/ledger-api`, the contracts; private local repository with `maven.repo.local.tail` → writes nothing under `~/.m2` or in the workspace): releases 1.2.0 into the copied repo, `display-parent-updates` must report `<current> -> 1.2.0`, `update-parent` must rewrite the POM, `validate` must pass, then a 9.9.9 parent must fail with `Non-resolvable parent POM`.
- `reactor-still-green`: surefire-guard, `./mvnw -q -B test`, ≥80 tests.
- Earlier checks adapted because values moved into the parent: see D-P2M-08 (lessons 01, 07, 24, 42 and the lesson-42 rehearsal read the inherited chain).

## Docs
NOT fetched in this pass: maven.apache.org "Introduction to the POM" (inheritance, `relativePath`), "Introduction to the Dependency Mechanism" (import scope), the versions-maven-plugin goal pages (`update-parent`, `display-parent-updates`, `set-property`, `display-property-updates`), "Guide to configuring plugins" (`combine.children`). Every behaviour above is from real runs on Maven 3.9.15 / versions-maven-plugin 2.21.0 / enforcer 3.6.3; the writer must fetch those pages before quoting them.

## Lesson writer (2026-12-20)
- Wrote `lesson.md` (2,571 prose words, 7 figures: boxes, boxes, tree, panels, panels, compare, boxes; 3 key concepts, 3 worked examples, 5 Your turns, 2 traps, 1 Try it), `quiz.json` (5), `hints.json` (3). Validator: 0 errors, 0 warnings, links 10/10 ok. Render-check passed (own server on 4345/4346, stopped afterwards).
- Docs fetched live and quoted: pom.html (relativePath, inheritance list, pluginManagement, `inherited`), introduction-to-the-pom, introduction-to-dependency-mechanism (import, single parent, "current POM's declaration takes precedence"), introduction-to-repositories (internal repository, `file://`), versions goal pages (update-parent, display-parent-updates, set-property, display-property-updates). The goal pages show plugin 2.26.0; Ledger runs 2.21.0 (Boot-managed) — the parameters used exist in both.
- Re-run by the writer in a scratch worktree of lesson-45-solution with a private local repository: verbose effective POM (all five origin lines match the builder's), release 1.2.0/1.3.0, `display-parent-updates` → `1.1.0 -> 1.3.0` (newest, not next), `update-parent` (no backup file, because 1.1.0 sets the default), enforcer Rule 0/1 in ledger-core, commons-lang3 property in the reactor POM (both modules 3.19.0, origin `ledger-api … line 31`), a `dependencyManagement` entry 3.18.0 in the reactor POM (ledger-app 3.18.0), a parent 1.4.0 that sets `commons-lang3.version` 3.19.0 (ledger-app 3.19.0, origin `ledger-parent:1.4.0, line 28`), and a release re-deployed over itself (1.3.0 with java.version 25: cached copy keeps 21, also with `-U`).
- **Answer-key finding (comment only, no behaviour change):** `apps/ledger-api/pom.xml`'s comment and `apps/ledger-api/.mvn/settings.xml`'s comment say a POM cannot tell Maven where to find its own parent (CURRICULUM.md L45 says the same). On Maven 3.9.15 it can: with the settings profile removed and the same `<repository>` in ledger-api's own `<repositories>`, `./mvnw validate` resolved an unpublished-elsewhere `ledger-parent:1.3.0` from a fresh local repository. The lesson says so and keeps settings as the right home for lesson 42's reason. Also the reactor POM comment says "resolves ledger-parent-1.0.0.pom" while `<version>` is 1.1.0.
- Not run, marked in the text: `versions:display-property-updates`, `update-parent -DparentVersion=… -DskipResolution=true`, BOM import order, `combine.*`.

## Answer-key builder (2026-12-22): the comment finding above is FIXED in the answer key
- History rewritten from `lesson-45-solution` (backup branch `backup/pre-l45fix-main`); tags `lesson-45-solution`, `46-start/solution`, `47-start/solution` moved; comment-only, no behaviour change. `lesson-45-start` is unchanged.
- `apps/ledger-api/pom.xml` now says: "Maven must not look for it on disk; it resolves the parent's POM from a repository (declared in .mvn/settings.xml), exactly as it resolves spring-boot-starter-parent from Central." (no version number in the comment; `<version>` is 1.1.0).
- `apps/ledger-api/.mvn/settings.xml` now says: "WHERE a repository lives is a fact about the machine and the network, not about the project, so it is declared here, in settings, and switched on for every build. (A <repository> inside the POM would also be consulted for the parent — and would hard-code the location into every service.)"
- Same correction in `CURRICULUM.md` L45 and the section comment of `checks/parent-shape.mjs`. Any listing in `lesson.md` that quotes the two old comments must be re-copied from the tag.

