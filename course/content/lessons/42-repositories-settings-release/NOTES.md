# Lesson 42 — answer-key notes (P2)

**What the app can do after this lesson:** it has been released once. The reactor carries its own Maven settings (a mirror of Central), version 1.0.0 was deployed to a file repository as immutable files, the POMs moved on to 1.1.0-SNAPSHOT, and the workspace README is a manual someone else could follow. This is the last lesson: `lesson-42-solution` is the finished application.

## Start delta
EMPTY commit (`git commit --allow-empty`, as in lesson 36). No test file can express "you performed a release"; the checks live in the course repo. At the start state `settings-shape` fails (no `.mvn/settings.xml`, versions at 0.1.0-SNAPSHOT) and `effective-settings` fails.

## Solution delta (7 files)
1. NEW `apps/ledger-api/.mvn/settings.xml` — one `<mirror>`: id `ledger-central-mirror`, `<mirrorOf>central</mirrorOf>`, url `https://repo.maven.apache.org/maven2` (Central's own address: no second repository is reachable offline-safe from this machine, so the mechanism is real and the detour is not — say exactly that).
2. `apps/ledger-api/.mvn/maven.config` — was one line (`--no-transfer-progress`); now three: `--no-transfer-progress`, `-s`, `.mvn/settings.xml` (Maven 3.9 reads ONE ARGUMENT PER LINE; `-s .mvn/settings.xml` on one line would be taken as a single unknown option — not run, stated from the 3.9 release notes behaviour the wrapper file already follows).
3. `apps/ledger-api/pom.xml` — `<maven.install.skip>true</maven.install.skip>` in `<properties>`; version `1.1.0-SNAPSHOT`.
4. `ledger-contract/pom.xml`, `ledger-core/pom.xml`, `ledger-app/pom.xml` — `<parent><version>1.1.0-SNAPSHOT`.
5. `README.md` (workspace root) — replaces Nx's generated README: the three processes, prerequisites, dev run (three `nx serve`), tests, e2e, package + run the jar, release commands, where things are.

## The commands, in order, with real output (run in `apps/ledger-api`)
```
./mvnw -B help:effective-settings
  <mirrors>
    <mirror>
      <mirrorOf>central</mirrorOf>
      <name>Ledger's mirror of Maven Central</name>
      <url>https://repo.maven.apache.org/maven2</url>
      <id>ledger-central-mirror</id>
    </mirror>
    <mirror>
      <mirrorOf>external:http:*</mirrorOf>
      <name>Pseudo repository to mirror external repositories initially using HTTP.</name>
      <url>http://0.0.0.0/</url>
      <blocked>true</blocked>
      <id>maven-default-http-blocker</id>
```
(the second mirror is Maven's built-in HTTP blocker — a nice "mirrors are also how Maven blocks plain http" aside.)
```
./mvnw -B versions:set -DnewVersion=1.0.0 -DgenerateBackupPoms=false
[INFO] Processing change of dev.ledger:ledger-api:0.1.0-SNAPSHOT -> 1.0.0
[INFO] Processing dev.ledger:ledger-api
[INFO]     Updating project dev.ledger:ledger-api
[INFO] Processing dev.ledger:ledger-app
[INFO]     Updating parent dev.ledger:ledger-api
[INFO] Processing dev.ledger:ledger-contract
[INFO]     Updating parent dev.ledger:ledger-api
[INFO] Processing dev.ledger:ledger-core
[INFO]     Updating parent dev.ledger:ledger-api
```
`git status` afterwards: the four `pom.xml` files modified (one `<version>` line each). `versions-maven-plugin` needs no `<version>`: Boot's parent manages it (`<versions-maven-plugin.version>2.21.0` in the effective POM).
```
./mvnw -B -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo
[INFO] --- install:3.1.4:install (default-install) @ ledger-app ---
[INFO] Skipping artifact installation
[INFO] BUILD SUCCESS
```
`find target/staging-repo -type f` (checksums `.md5`/`.sha1` next to every file omitted):
```
target/staging-repo/dev/ledger/ledger-api/1.0.0/ledger-api-1.0.0.pom
target/staging-repo/dev/ledger/ledger-api/maven-metadata.xml
target/staging-repo/dev/ledger/ledger-app/1.0.0/ledger-app-1.0.0.jar
target/staging-repo/dev/ledger/ledger-app/1.0.0/ledger-app-1.0.0.pom
target/staging-repo/dev/ledger/ledger-app/maven-metadata.xml
target/staging-repo/dev/ledger/ledger-contract/1.0.0/ledger-contract-1.0.0.jar   (+ .pom, maven-metadata.xml)
target/staging-repo/dev/ledger/ledger-core/1.0.0/ledger-core-1.0.0.jar           (+ .pom, maven-metadata.xml)
```
The relative `file:target/staging-repo` resolved against the directory Maven was started in, for all four modules (one repository under `apps/ledger-api/target/`, not one per module).
```
./mvnw -B versions:set -DnewVersion=1.1.0-SNAPSHOT -DgenerateBackupPoms=false
[INFO] Processing change of dev.ledger:ledger-api:1.0.0 -> 1.1.0-SNAPSHOT
./mvnw -B -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo      (twice)
ls target/staging-repo/dev/ledger/ledger-app/1.1.0-SNAPSHOT/
ledger-app-1.1.0-20261213.180204-1.jar
ledger-app-1.1.0-20261213.180204-1.pom
ledger-app-1.1.0-20261213.180220-2.jar
ledger-app-1.1.0-20261213.180220-2.pom
maven-metadata.xml
```
`1.1.0-SNAPSHOT/maven-metadata.xml` after the FIRST snapshot deploy (verbatim): `<versioning><lastUpdated>20261213180204</lastUpdated><snapshot><timestamp>20261213.180204</timestamp><buildNumber>1</buildNumber></snapshot><snapshotVersions><snapshotVersion><extension>pom</extension><value>1.1.0-20261213.180204-1</value>…<snapshotVersion><extension>jar</extension><value>1.1.0-20261213.180204-1</value>…`. `ledger-app/maven-metadata.xml`: `<release>1.0.0</release><versions><version>1.0.0</version><version>1.1.0-SNAPSHOT</version></versions>`.
**The punchline to draw (snapshot panels):** `1.0.0/` holds one jar whatever you do; `1.1.0-SNAPSHOT/` grows a new timestamped jar per deploy and the metadata's pointer moves. Nobody ever downloads a file called `…-SNAPSHOT.jar` from a remote repository.

## Real behaviour worth a box
- **The mirror makes Maven re-verify what it already has.** First build after adding the settings file: `[INFO] Artifact org.apache.maven.plugins:maven-install-plugin:pom:3.1.4 is present in the local repository, but cached from a remote repository ID that is unavailable in current build context, verifying that is downloadable from [ledger-central-mirror (https://repo.maven.apache.org/maven2, default, releases)]` — one such line per artifact the build touches. The local repository remembers WHICH repository id each file came from (`_remote.repositories` next to the jar); `central` is no longer in the picture, `ledger-central-mirror` is. Each artifact is checked once (network needed), then builds are quiet again. Consequence for `-o` (offline): the very first build after switching mirrors cannot be done offline (reasoned from the message; `-o` not run).
- **`deploy` passes through `install`.** That is why the parent POM sets `maven.install.skip` (install plugin docs: "User Property: maven.install.skip"; log line `Skipping artifact installation`). Even so, deploy leaves BOOKKEEPING in the local repository: `~/.m2/repository/dev/ledger/<module>/maven-metadata-local.xml` and `resolver-status.properties` — no jar, no pom. Lesson 36's check used to demand that the directory not exist at all; it now fails only on a `.jar`/`.pom` there (the thing that actually bites, lessons 7 and 43).
- **A file repository does not protect a release.** Deploying 1.0.0 a second time: `BUILD SUCCESS`, files silently overwritten. Immutability of releases is a rule repository managers (and Central) ENFORCE, not something Maven's deploy does by itself. Good Common trap: "a release is not immutable because of its name".
- `-s` REPLACES the user settings file (`~/.m2/settings.xml`) for this build; it does not merge with it (Maven CLI semantics; this machine has no user settings, so not observed). The lesson should say where credentials would go (`<servers>` in the USER file, matched by the `id` of `altDeploymentRepository=id::url` — deploy docs: "The id can be used to pick up the correct credentials from the settings.xml") and that they are never committed.
- `.mvn/maven.config` holds a path relative to the directory Maven is STARTED in. Every course command runs from `apps/ledger-api` (the Nx targets set `cwd`), so it resolves. `./mvnw -f apps/ledger-api/pom.xml …` from the workspace root would not find it (not run) — the curriculum's planned GOTCHA.
- `@nx/maven` (lesson 36) analyses the reactor through the ROOT `pom.xml` with the system `mvn` from the workspace root; that invocation does not read `apps/ledger-api/.mvn/`. The root aggregator stays `ledger-workspace:0.1.0-SNAPSHOT` — `versions:set` was run in `apps/ledger-api` and never saw it. `nx show projects` still works at the final state (lesson 36's check passes).
- Jar name: `ledger-app/target/ledger-app-1.1.0-SNAPSHOT.jar` from now on; an old `ledger-app-0.1.0-SNAPSHOT.jar` may linger in `target/` until `./mvnw clean`.

## Checks (4) — and why the release is checked on a copy
- `settings-shape`: settings file (mirror of central with id + https URL, no credentials), `maven.config` (`-s` and the path on separate lines), all four versions `1.1.0-SNAPSHOT`, no `*.versionsBackup`, `maven.install.skip`, README mentions the serve commands, `package-prod`, `java -jar`, `altDeploymentRepository`.
- `effective-settings`: `help:effective-settings` contains `<mirrorOf>central</mirrorOf>`; `help:evaluate project.version` = `1.1.0-SNAPSHOT`.
- `release-rehearsal` (`checks/release-rehearsal.mjs`, ~15 s warm): copies `apps/ledger-api` (without `target/`) and both contracts' `openapi/` folders into a temp directory with the same relative layout, then in the COPY: two snapshot deploys → `ledger-app-1.1.0-<ts>-1.jar` and `…-2.jar`, metadata buildNumber 2, no literal `-SNAPSHOT.jar`; `versions:set -DnewVersion=1.0.0` + deploy → `ledger-app-1.0.0.jar`/`.pom`, the other three modules' 1.0.0 POMs, `<release>1.0.0</release>`, jar > 10 MB (the repackaged one); no artifact under `~/.m2/repository/dev/ledger`. The temp directory is always removed. A check cannot observe that the learner once deployed 1.0.0 (their `target/staging-repo` dies with `clean`, and a fresh checkout of the solution has none), so it proves instead that THEIR POMs and settings produce a correct release and snapshot.
- `reactor-still-green`: `./mvnw -q -B test` + ≥80 tests.
- Earlier checks generalised for the version change: lesson 01 (`0.1.0-SNAPSHOT`, or any `x.y.z-SNAPSHOT` once `.mvn/settings.xml` exists), lesson 02 (jar path from `help:evaluate project.version`), lesson 08 (jar path from the parent POM's version), lesson 41's jar smoke (newest `ledger-app-*.jar`).

## Incident while building the check (the writer can use it as the "our first version did exactly that" trap)
The first version of `release-rehearsal.mjs` ran at the START state too (parent POM without `maven.install.skip`, version 0.1.0-SNAPSHOT) — and its own `deploy` calls installed `ledger-api/0.1.0-SNAPSHOT/ledger-api-0.1.0-SNAPSHOT.pom`, `ledger-app/0.1.0-SNAPSHOT/ledger-app-0.1.0-SNAPSHOT.jar`, `ledger-api/1.0.0/ledger-api-1.0.0.pom`, … into `~/.m2/repository/dev/ledger`; the next run of the same check then failed with "Ledger artifacts were installed into ~/.m2". The rehearsal now refuses to start until the parent POM carries the switch ("The rehearsal was not run."). The artifacts are gone from `~/.m2` now (only `maven-metadata-local.xml`/`resolver-status.properties` bookkeeping remains there); I did not delete anything under `~/.m2` in the resumed session.

## Deviations from CURRICULUM.md (D-P2M-06)
- `maven.install.skip` in the parent POM (not in the curriculum) — required to keep the course's "never install Ledger" rule true while teaching `deploy`.
- The curriculum's check "`target/staging-repo/…/ledger-app-1.0.0.jar` exists" became the rehearsal on a copy (above).
- `-o`, `<servers>`, reproducible builds (`project.build.outputTimestamp`) are prose only; nothing built.
- The README rewrite is added here (the task's "shipping the finished, runnable app").

## FINAL-STATE VERIFICATION (clean checkout of `lesson-42-solution`, following its own README)
See the section appended at the end of this file by the final run.

## Docs fetched live (2026-12-13)
- https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html — `altDeploymentRepository`: "Specifies an alternative repository to which the project artifacts should be deployed (other than those specified in <distributionManagement>). Format: id::url … The id can be used to pick up the correct credentials from the settings.xml … Note: In version 2.x, the format was id::layout::url … since 3.0.0 the layout part has been removed".
- https://maven.apache.org/plugins/maven-install-plugin/install-mojo.html — `skip` … "User Property: maven.install.skip", default false.
- https://maven.apache.org/guides/mini/guide-mirror-settings.html — "Note that there can be at most one mirror for a given repository. In other words, you cannot map a single repository to a group of mirrors that all define the same <mirrorOf> value. Maven will not aggregate the mirrors but simply picks the first match."
- https://maven.apache.org/configure.html — ".mvn/maven.config … contains the configuration options for the mvn command line … The .mvn/maven.config is located in the project's top level .mvn directory and also works in the root of a multi module build."
- NOT fetched: settings.html, introduction-to-repositories, the Version Order Specification, versions:set mojo page — fetch before quoting.
