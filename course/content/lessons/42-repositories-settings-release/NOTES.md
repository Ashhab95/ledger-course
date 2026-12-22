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
- `release-rehearsal` (`checks/release-rehearsal.mjs`, ~15 s warm): copies `apps/ledger-api` (without `target/`) and both contracts' `openapi/` folders into a temp directory with the same relative layout, then in the COPY: two snapshot deploys → `ledger-app-1.1.0-<ts>-1.jar` and `…-2.jar`, metadata buildNumber 2, no literal `-SNAPSHOT.jar`; `versions:set -DnewVersion=1.0.0` + deploy → `ledger-app-1.0.0.jar`/`.pom`, the other three modules' 1.0.0 POMs, `<release>1.0.0</release>`, jar > 10 MB (the repackaged one); no artifact under `~/.m2/repository/dev/ledger`. The rehearsal uses its own local repository inside the temp directory (`-Dmaven.repo.local=<tmp>/local-repo -Dmaven.repo.local.tail=$HOME/.m2/repository`) and refuses to start if the parent POM lacks `maven.install.skip`. The temp directory is always removed. A check cannot observe that the learner once deployed 1.0.0 (their `target/staging-repo` dies with `clean`, and a fresh checkout of the solution has none), so it proves instead that THEIR POMs and settings produce a correct release and snapshot.
- `reactor-still-green`: `./mvnw -q -B test` + ≥80 tests.
- Earlier checks generalised for the version change: lesson 01 (`0.1.0-SNAPSHOT`, or any `x.y.z-SNAPSHOT` once `.mvn/settings.xml` exists), lesson 02 (jar path from `help:evaluate project.version`), lesson 08 (jar path from the parent POM's version), lesson 41's jar smoke (newest `ledger-app-*.jar`).

## Incident while building the check (the writer can use it as the "our first version did exactly that" trap)
The first version of `release-rehearsal.mjs` ran at the START state too (parent POM without `maven.install.skip`, version 0.1.0-SNAPSHOT) — and its own `deploy` calls installed `ledger-api/0.1.0-SNAPSHOT/ledger-api-0.1.0-SNAPSHOT.pom`, `ledger-app/0.1.0-SNAPSHOT/ledger-app-0.1.0-SNAPSHOT.jar`, `ledger-api/1.0.0/ledger-api-1.0.0.pom`, … into `~/.m2/repository/dev/ledger`; the next run of the same check then failed with "Ledger artifacts were installed into ~/.m2". The rehearsal now refuses to start until the parent POM carries the switch ("The rehearsal was not run."). The artifacts are gone from `~/.m2` now (only `maven-metadata-local.xml`/`resolver-status.properties` bookkeeping remains there); I did not delete anything under `~/.m2` in the resumed session.

## Deviations from CURRICULUM.md (D-P2M-06)
- `maven.install.skip` in the parent POM (not in the curriculum) — required to keep the course's "never install Ledger" rule true while teaching `deploy`.
- The curriculum's check "`target/staging-repo/…/ledger-app-1.0.0.jar` exists" became the rehearsal on a copy (above).
- `-o`, `<servers>`, reproducible builds (`project.build.outputTimestamp`) are prose only; nothing built.
- The README rewrite is added here (the task's "shipping the finished, runnable app").

## What a learner's `~/.m2` looks like after this lesson (observed, state it exactly like this)
`deploy` writes resolver BOOKKEEPING into the local repository even though the install step is skipped. After the lesson's four commands (`versions:set 1.0.0`, deploy, `versions:set 1.1.0-SNAPSHOT`, deploy) `~/.m2/repository/dev/ledger/` EXISTS and holds, for each of `ledger-api`, `ledger-app`, `ledger-contract`, `ledger-core`:
```
<module>/maven-metadata-local.xml        (+ .sha1)     ← lists <release>1.0.0</release> and versions 1.1.0-SNAPSHOT, 1.0.0
<module>/resolver-status.properties
<module>/1.1.0-SNAPSHOT/maven-metadata-local.xml (+ .sha1)
<module>/1.1.0-SNAPSHOT/resolver-status.properties
```
24 small files, **no `.jar` and no `.pom`** — nothing another build could resolve as a Ledger module. So lessons 7, 36 and 43, which show `ls ~/.m2/repository/dev/ledger` → "No such file or directory", are true until lesson 42 and no longer literally true after it; lesson 42 should say so in one sentence ("the folder now exists, with index files only; `rm -rf ~/.m2/repository/dev/ledger` removes it and costs nothing"). Lesson 36's check passes in this state (it fails only on a `.jar`/`.pom` there; confirmed: all 44 lessons' checks pass at the final state with the folder present). A way to leave NOTHING there, verified on the check's own run: add `-Dmaven.repo.local=<some temp dir> -Dmaven.repo.local.tail=$HOME/.m2/repository` to the deploy command (Maven 3.9 chained local repository: the real one is read, the temp one is written). Too heavy for the learner's command line in my judgement; the check script uses it.
- The release-rehearsal check itself writes nothing under `~/.m2` (private local repository in its temp folder; verified by comparing a listing with mtimes before and after).
- NOT done by me: deleting `~/.m2/repository/dev/ledger`. A command of mine containing that `rm -rf` was declined by the user, so the folder is left for the user/orchestrator to remove.

## FINAL-STATE VERIFICATION (2026-12-16; clean `git clone --branch lesson-42-solution` + `npm ci` (51 s), following its own README)
- `scripts/verify-all.sh --from 37 --skip-earlier`: 43, 37, 38, 39, 44, 41, 42 → `[start: fails ✔] [solution: passes ✔]`; lesson 40's solution failed in that run with `port(s) 18080 (ledger-api), 13001 (notifications) already in use` (another process on the machine held them at that moment); re-run alone (`--from 40 --to 40`): `lesson 40 [start: fails ✔] [solution: passes ✔]`, `verify-all: 0 problem(s)`.
- Every lesson's checks at the final state, course order (01…08, 43, 09…39, 44, 40, 41, 42): 44 × ok, 0 FAIL.
- **Development mode, three processes** (`npx nx serve notifications`, `npx nx serve ledger-api`, `npx nx serve ledger-web`; all three answered after 14 s): Chromium (Playwright) logged in as alice, sent 40 from #1 to #2, opened /accounts/1:
  - receipt `Sent $40.00 from #1 to #2 — reference LDG-F8ED-1.`; response `{"reference":"LDG-F8ED-1","fromAccountId":1,"toAccountId":2,"amount":"40.00","occurredAt":"2026-12-16T09:41:52.963745Z","fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}`
  - panel `Notifications | Refresh | You sent 40.00 to account 2 | LDG-F8ED-1 · Dec 16, 2026, 4:41:52 AM | Download this month's statement`
  - `POST /api/transfers  req X-Request-Id=6bbb134c-1fd5-4caa-baac-e04d903381a8 → 201  resp X-Request-Id=6bbb134c-…` (same id)
  - Spring: `2026-12-16T04:41:52.964-05:00  INFO 96409 --- [ledger] [nio-8080-exec-7] [6bbb134c-1fd5-4caa-baac-e04d903381a8] dev.ledger.support.ReferenceGenerator    : ReferenceGenerator ready (prefix LDG-F8ED)` and `… [nio-8080-exec-7] [6bbb134c-1fd5-4caa-baac-e04d903381a8] d.ledger.notifications.TransferNotifier  : Transfer LDG-F8ED-1 committed: notifying accounts 1 and 2` (this is the real form of the notifier line lesson 44's notes could only infer; note the correlation fragment sits after the THREAD name, not after the application name as the comment in application.yaml says)
  - Express: `[6bbb134c-1fd5-4caa-baac-e04d903381a8] POST /notifications -> 201` twice, then `[27844f09-106e-49ba-b20e-58f3d937821a] GET /notifications?accountId=1 -> 200`.
- **Packaged mode, two processes** (`npx nx build notifications` → `dist/apps/notifications/main.mjs  7.8kb`; `npx nx run ledger-api:package-prod` → `ledger-app-1.1.0-SNAPSHOT.jar`; `PORT=3001 node dist/apps/notifications/main.mjs &`; `LEDGER_SECURITY_JWT_SECRET="$(openssl rand -hex 32)" java -jar …`), browser on http://localhost:8080:
  - `No active profile set, falling back to 1 default profile: "prod"`, `Started LedgerApplication in 3.33 seconds`, `./data/ledger.mv.db` created, `/api/bank` → `"Ledger Bank"`.
  - receipt `Sent $40.00 from #1 to #2 — reference LDG-9A57-1.`; panel shows `You sent 40.00 to account 2 | LDG-9A57-1`; `GET /notify/notifications?accountId=1 → 200` through the jar's gateway; `curl -si "localhost:8080/notify/statements/1?month=2026-12"` → `HTTP/1.1 200`, `Content-Disposition: attachment; filename=statement-1-2026-12.txt`, `Content-Type: text/plain;charset=utf-8`, body ends `Sent:     40.00`.
  - Express log: `[3f8d16ff-f4aa-43ad-9f3f-1fb45b63ef20] POST /notifications -> 201` ×2 (the browser's id for that transfer), `[16e812c4-…] GET /notifications?accountId=1 -> 200`, `[6fefcbdb-…] GET /statements/1?month=2026-12 -> 200`.
- All processes were stopped afterwards; ports 3001, 8080, 4200, 13001, 18080, 14200 verified free.

## Docs fetched live (2026-12-13)
- https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html — `altDeploymentRepository`: "Specifies an alternative repository to which the project artifacts should be deployed (other than those specified in <distributionManagement>). Format: id::url … The id can be used to pick up the correct credentials from the settings.xml … Note: In version 2.x, the format was id::layout::url … since 3.0.0 the layout part has been removed".
- https://maven.apache.org/plugins/maven-install-plugin/install-mojo.html — `skip` … "User Property: maven.install.skip", default false.
- https://maven.apache.org/guides/mini/guide-mirror-settings.html — "Note that there can be at most one mirror for a given repository. In other words, you cannot map a single repository to a group of mirrors that all define the same <mirrorOf> value. Maven will not aggregate the mirrors but simply picks the first match."
- https://maven.apache.org/configure.html — ".mvn/maven.config … contains the configuration options for the mvn command line … The .mvn/maven.config is located in the project's top level .mvn directory and also works in the root of a multi module build."
- NOT fetched: settings.html, introduction-to-repositories, the Version Order Specification, versions:set mojo page — fetch before quoting.

## Lesson writer (2026-12-16): lesson.md, quiz.json, hints.json
- Prose 2,594 words (validator count), 6 figures (sequence 42.1, panels 42.2 and 42.5, boxes 42.3 and 42.6, stack 42.4), 2 key concepts, 2 worked examples, 4 Your turns, 2 traps, 1 Try it. Validator: 0 errors, 0 warnings, 11/11 links ok. Render-check: pass (both themes, 2560×1440 and 1512×982, IDE open/closed, 640/1600 px columns).
- Re-run by the writer in a scratch worktree of `lesson-42-solution` (removed afterwards; nothing installed, `~/.m2/repository/dev/ledger` still has no .jar/.pom, not deleted):
  - `./mvnw -B help:effective-settings` from `apps/ledger-api`: both mirrors (as above).
  - From `apps/ledger-api/ledger-app` (`../mvnw …`): `[ERROR] The specified user settings file does not exist: …/apps/ledger-api/ledger-app/.mvn/settings.xml`. From the workspace root (`apps/ledger-api/mvnw -f apps/ledger-api/pom.xml …`): same error with `…/wt42/.mvn/settings.xml`. Confirms the planned GOTCHA (now run, not only reasoned).
  - `-s .mvn/settings.xml` on ONE line in maven.config: `The specified user settings file does not exist: …/apps/ledger-api/ .mvn/settings.xml` (leading space in the path). Used in a Your turn.
  - `versions:set -DnewVersion=1.0.0` without `-DgenerateBackupPoms=false`: 4 modified POMs + 4 `pom.xml.versionsBackup`; `versions:revert` restores a clean status.
  - System `mvn` (Homebrew 3.9.15) from `apps/ledger-api` also shows the mirror (the `mvn` launcher reads `.mvn/maven.config`).
  - `mvn --help`: `-s,--settings <arg>  Alternate path for the user settings file`.
  - The http blocker mirror is defined in the wrapper distribution's `conf/settings.xml` (lines 160–166), i.e. the GLOBAL settings, which stays merged under `-s`.
  - `_remote.repositories` of maven-install-plugin 3.1.4 now lists both `>central=` and `>ledger-central-mirror=`. ~/.m2/repository: 727 jars, 405 MB.
  - release-rehearsal check at the solution: all ✔ (`ledger-app-1.1.0-20261216.094130-1.jar`, `…094134-2.jar`), ~15 s.
  - Packaged run (ports 8142/3142): prod profile, `/api/bank` "Ledger Bank", login alice, transfer 40.00 → `fromBalanceAfter 60.00, toBalanceAfter 90.00`, `/notify/notifications?accountId=1` shows `TRANSFER_SENT`; jar manifest `Implementation-Version: 1.1.0-SNAPSHOT`, `BOOT-INF/lib/ledger-core-1.1.0-SNAPSHOT.jar`. The closing section quotes the builder's FINAL-STATE run (port 8080, LDG-9A57-1, statement download).
- Docs fetched live 2026-12-16 and quoted: settings.html (two locations + merge sentence, "should not be bundled", server id, mirror id/mirrorOf, updatePolicy daily, and "Maven 4 also reads project settings from .mvn/settings.xml … ignores … server credentials", checked verbatim with curl), introduction-to-repositories (local/remote definitions, download trigger, `-o`), guide-mirror-settings (reasons, patterns, first match), getting-started (SNAPSHOT definition, x.y → x.(y+1)-SNAPSHOT), pom.html Version Order (`1-snapshot` < `1`), versions set-mojo (goal description, generateBackupPoms default true; plugin page is at 2.26.0, Boot manages 2.21.0), deploy usage (distributionManagement, altDeploymentRepository, server id matching).
- Unverified / reasoned only: the first build under a new mirror cannot run with `-o` (from the "verifying that is downloadable" message); the "before the mirror" row of Worked example 42.1 (`_remote.repositories` held only `>central=`) is inferred, the "after" row is observed.
- Answer-key nit (not fixed, not mine): the solution README's release section comments the 1.0.0 deploy as "immutable"; a file repository silently overwrites a redeployed release (builder's observation). The lesson's trap says so; consider rewording the README comment to "never redeployed".
- Kit: no limitation hit.

## Intuition-first rewrite (format 3), 2026-12-22

- **Idea list, in order:** (1) where jars come from: the shelf first, a remote repository on a miss; Central is just the built-in default (picks up lesson 02's "other repositories"); the company warehouse (repository manager) and the mirror (picks up 08 and 43: mirrors, company repositories); (2) settings describe the machine, not the project: global/user, `-s` through `.mvn/maven.config`, one argument per line, the path trap, credentials only in the user file (picks up 02 and 43: `settings.xml`); (3) `install` vs `deploy`, `maven.install.skip`, the folder warehouse (picks up 07 `./mvnw install`, 08 `install`, 49 install/deploy used for real); (4) SNAPSHOT vs release in the warehouse (`versions:set`, timestamped snapshots, index) and in a consuming build (daily update policy, `-U`; picks up 43's "SNAPSHOTs that do not update, and `-U`" and 49's "releasing a SNAPSHOT as a fixed version"); (5) the finished app, the README, pointers to 45, 46, 47.
- **Pictures:** pictures.md mapping for 42 (handing the sealed box to the company's own warehouse with an edition number); lesson 02's warehouse and shelf; mirror = standing instruction to order from the company warehouse instead; settings = the card pinned in this stockroom; install = your own box on your own shelf; SNAPSHOT/release = lesson 49's draft vs signed plan. Proposed additions for pictures.md: repository manager = the company's own warehouse; mirror; settings card.
- **Modelled on:** Sonatype, *Maven: The Complete Reference* (repositories, settings, release chapters) for the order shelf → remote → settings → deploy → versions. Own words.
- **Map:** stack view, highlight `maven`. No map need.
- **Run:** scratch worktree at lesson-42-start with the lesson's files (settings.xml, maven.config and README listings are identical to the solution, checked by script; POM edits equal the solution diff). The `deploy` steps were NOT run against the real `~/.m2` (rule); the course's `release-rehearsal` check runs them on a copy with a private local repository. `npm run check -- 42 --repo .course-state/rewrite/wt-42` → 4/4 passed (release rehearsal on a copy with a private local repository). All other outputs reused from the builder's and the 2026-12-16 writer's recorded runs (answer key unchanged).
- **Unverified (reasoning/docs only):** Figure 42.7's scenario (a colleague's SNAPSHOT dependency, daily update policy, `-U`) is from the settings reference, not run: Ledger has no remote SNAPSHOT dependency. The "before" row of the mirror worked example is inferred (stated in the text). The old text's offline (`-o`) replay is dropped (it was marked unverified in these notes).
- **Deferral ledger:** picked up 02 (other repositories, `settings.xml`), 07 (`./mvnw install`), 08 (company repositories, mirrors, `install`), 43 (mirrors, company repositories, `settings.xml`; SNAPSHOTs that do not update, `-U`), 49 (`install`/`deploy` used for real, releasing a SNAPSHOT). Parked → 45: a company parent POM published with editions; credentials for a protected repository used for real.
- **Lost its home:** the `external:*` / `*` mirror patterns (one clause, lookup); the system `mvn` vs `@nx/maven` reading `.mvn/` (Your turn part dropped); the backup-files Your turn (now one sentence in the text); the `versions:set` on the root aggregator question.
- Validator 0 errors; render-check ✔.
