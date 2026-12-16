---
id: "42"
slug: "42-repositories-settings-release"
title: "Repositories, settings.xml, and SNAPSHOT vs release"
phase: 8
minutes: 100
concepts:
  - { name: "Maven — Introduction to repositories", url: "https://maven.apache.org/guides/introduction/introduction-to-repositories.html" }
  - { name: "Maven — Settings reference", url: "https://maven.apache.org/settings.html" }
  - { name: "Maven — Using mirrors for repositories", url: "https://maven.apache.org/guides/mini/guide-mirror-settings.html" }
  - { name: "Maven — Configuring Maven (.mvn/maven.config)", url: "https://maven.apache.org/configure.html" }
  - { name: "Maven — Getting started: what is a SNAPSHOT version?", url: "https://maven.apache.org/guides/getting-started/index.html" }
  - { name: "Maven — POM reference: Version Order Specification", url: "https://maven.apache.org/pom.html#Version_Order_Specification" }
  - { name: "Versions Maven Plugin — versions:set", url: "https://www.mojohaus.org/versions/versions-maven-plugin/set-mojo.html" }
  - { name: "Maven Deploy Plugin — Usage", url: "https://maven.apache.org/plugins/maven-deploy-plugin/usage.html" }
  - { name: "Maven Deploy Plugin — deploy:deploy (altDeploymentRepository)", url: "https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html" }
  - { name: "Maven Install Plugin — install:install (skip)", url: "https://maven.apache.org/plugins/maven-install-plugin/install-mojo.html" }
files:
  - "apps/ledger-api/.mvn/settings.xml"
  - "apps/ledger-api/.mvn/maven.config"
  - "apps/ledger-api/pom.xml"
  - "apps/ledger-api/ledger-contract/pom.xml"
  - "apps/ledger-api/ledger-core/pom.xml"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "README.md"
prereqs: ["41", "36", "43", "08", "07", "02", "01"]
figures: 6
---

:::questions
1. **Same command, one folder lower.** In `apps/ledger-api`, `./mvnw help:effective-settings` prints `<mirrorOf>central</mirrorOf>`. From `apps/ledger-api/ledger-app`, Maven stops at once: `The specified user settings file does not exist: …/ledger-app/.mvn/settings.xml`. Why does the directory you stand in matter, and why does Maven call a project file a *user* settings file?
2. **Two deploys, two names.** Deploying version `1.1.0-SNAPSHOT` twice into a file repository leaves `ledger-app-1.1.0-20261213.180204-1.jar` and `ledger-app-1.1.0-20261213.180220-2.jar`, and no file called `ledger-app-1.1.0-SNAPSHOT.jar`. Deploying `1.0.0` leaves exactly `ledger-app-1.0.0.jar`. Why does one command invent new names for one version and not for the other?
3. **Deploy without install.** `deploy` is the last phase of the default lifecycle, so `install` runs before it. Yet after the release, `~/.m2/repository/dev/ledger` holds 24 small index files and not one `.jar` or `.pom`. What stopped `install`, and why does Ledger want it stopped?

*Write a guess down. The answers: a path read relative to the wrong folder, a version that is a promise to change, and one property in the parent POM.*
:::

After lesson 41, one `ledger-app-0.1.0-SNAPSHOT.jar` serves Alice's Angular app, the API and the notifications gateway. As a product it is unfinished: its version says "work in progress", nobody can fetch the jar without building it, and the instructions for running it are spread across 43 lessons. This lesson follows a jar out of lesson 01's reactor, through repositories, into a release. After it, Ledger 1.0.0 exists as files that never change, the POMs have moved on to `1.1.0-SNAPSHOT`, and the workspace README is a manual someone else could follow.

## Every jar comes from a repository, and Maven asks the one on your disk first

Lesson 08 declared `spring-boot-starter-webmvc` without saying where its jar comes from. Maven's answer: "A repository in Maven holds build artifacts of varying types", and there are "exactly two types": **local** and **remote**. The local repository "is a directory on the computer where Maven runs. It caches remote downloads and contains temporary build artifacts that you have not yet released." Its default location is `${user.home}/.m2/repository`. On this machine it holds 727 jars (405 MB), each one downloaded by some earlier lesson.

The rule: "Downloading in Maven is triggered by a project declaring a dependency that is not present in the local repository (or for a `SNAPSHOT`, when the remote repository contains one that is newer)." So Maven always looks on disk first, under a path built from the coordinates (`org/springframework/boot/spring-boot/4.1.2/`), and goes to the network only on a miss. The remote repository it goes to, unless told otherwise, is **Central**, a repository whose id `central` is built into Maven itself.

```diagram
{
  "figure": "42.1",
  "type": "sequence",
  "width": 520,
  "caption": "Maven resolves an artifact by asking the local repository first; only a miss reaches the network, and the download is stored with a note of which repository id it came from.",
  "look": "Look at message 3: it is the only one that leaves the machine. On the next build message 1 is answered at once and messages 2 to 5 never happen.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "repository" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "mvn", "label": "Maven", "sub": "building ledger-app", "role": "build" },
    { "id": "local", "label": "local repository", "sub": "~/.m2/repository", "role": "infra" },
    { "id": "remote", "label": "remote repository", "sub": "id central", "role": "infra" }
  ],
  "messages": [
    { "from": "mvn", "to": "local", "label": "spring-boot 4.1.2?", "mono": true, "step": 1 },
    { "from": "local", "to": "mvn", "label": "miss", "style": "dashed", "step": 2 },
    { "from": "mvn", "to": "remote", "label": "GET the .pom, .jar", "style": "accent", "step": 3 },
    { "from": "remote", "to": "mvn", "label": "files + .sha1", "style": "dashed", "step": 4 },
    { "from": "mvn", "to": "local", "label": "store, note the id", "step": 5 }
  ]
}
```

:::keyidea The local repository is a cache with a memory
Every artifact a build uses is read from `~/.m2/repository`; the network only fills it. Next to each downloaded file Maven keeps `_remote.repositories`, which records the id of the repository it came from, so the cache also remembers *where* each file is valid.
:::

The cache has a second job: `./mvnw install` copies your own modules into it, and later builds resolve them like downloads. An installed `ledger-core` older than your source is the stale jar lesson 43 had you diagnose; keep that in mind for `deploy`.

## A mirror replaces a repository without touching the POM

Companies usually run a **repository manager** (Nexus, Artifactory) that caches Central and holds their own artifacts, and send every build there. The redirect is a **mirror**: a settings entry saying "every request meant for repository id X goes to this URL instead" (the mirror guide: "You want to replace a particular repository with your own internal repository which you have greater control over"). Ledger's project settings file declares one:

```xml
<settings xmlns="http://maven.apache.org/SETTINGS/1.2.0" …>
  <mirrors>
    <mirror>
      <id>ledger-central-mirror</id>                      <!-- new name the requests travel under -->
      <name>Ledger's mirror of Maven Central</name>
      <url>https://repo.maven.apache.org/maven2</url>     <!-- where they really go -->
      <mirrorOf>central</mirrorOf>                         <!-- which repository id it replaces -->
    </mirror>
  </mirrors>
</settings>
```

(Excerpt of `apps/ledger-api/.mvn/settings.xml`, comments shortened.) We have no repository manager, so the URL is Central's own: the mechanism is real, the detour is not. `<mirrorOf>` takes a repository **id**, not a URL: `central`, a list `repo1,repo2`, `*`, or `external:*` (all but localhost and `file:` repositories).

```diagram
{
  "figure": "42.2",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A mirror is matched by repository id: Maven still wants central, and the settings file decides which URL answers for it.",
  "look": "Look at the left two boxes in (a) and (b): identical. No POM changed, and the project still asks for the repository with id central.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "repository" }
  ],
  "panels": [
    { "title": "(a) no project settings", "spec": { "type": "boxes",
      "nodes": [
        { "id": "mvn", "label": "Maven", "role": "build", "x": 0, "y": 0, "w": 80, "h": 44 },
        { "id": "c", "label": "central", "sub": "built-in id", "role": "infra", "mono": true, "x": 130, "y": 0, "w": 110, "h": 44 },
        { "id": "url", "label": "repo.maven.apache.org", "role": "infra", "mono": true, "x": 310, "y": 80, "w": 210, "h": 40 }
      ],
      "edges": [ { "from": "mvn", "to": "c" }, { "from": "c", "to": "url", "label": "its url" } ]
    } },
    { "title": "(b) with .mvn/settings.xml", "spec": { "type": "boxes",
      "nodes": [
        { "id": "mvn", "label": "Maven", "role": "build", "x": 0, "y": 0, "w": 80, "h": 44 },
        { "id": "c", "label": "central", "sub": "built-in id", "role": "infra", "mono": true, "x": 130, "y": 0, "w": 110, "h": 44 },
        { "id": "m", "label": "ledger-central-mirror", "sub": "mirrorOf central", "role": "infra", "mono": true, "accent": true, "x": 310, "y": 0, "w": 210, "h": 44 },
        { "id": "url", "label": "repo.maven.apache.org", "role": "infra", "mono": true, "x": 310, "y": 80, "w": 210, "h": 40 }
      ],
      "edges": [ { "from": "mvn", "to": "c" }, { "from": "c", "to": "m", "style": "dashed" }, { "from": "m", "to": "url" } ]
    } }
  ]
}
```

:::worked The first build under the mirror
Every jar Ledger needs is already in `~/.m2/repository`. You add the mirror and run `./mvnw -B -DskipTests package`. Does Maven download anything?

**Solution.** No download, but it goes online: the cached files were recorded under id `central`, which is now hidden behind the mirror.

| Moment | `_remote.repositories` of `maven-install-plugin-3.1.4` | Network |
|---|---|---|
| before the mirror | `…jar>central=` | none (cache hit) |
| first build with it | `…jar>central=` | one check per artifact |
| afterwards | `…jar>central=` and `…jar>ledger-central-mirror=` | none |

The first build printed, once per artifact: `Artifact org.apache.maven.plugins:maven-install-plugin:pom:3.1.4 is present in the local repository, but cached from a remote repository ID that is unavailable in current build context, verifying that is downloadable from [ledger-central-mirror (https://repo.maven.apache.org/maven2, default, releases)]`. The third row is what the file held afterwards. Reasoned, not run: that first build cannot work with `-o` (offline).
:::

:::yourturn Two mirrors, one id
(a) A colleague adds a second `<mirror>` with `<mirrorOf>central</mirrorOf>` below Ledger's, pointing at a faster host. Which one does Maven use? (b) The effective settings also show a mirror you never wrote: `maven-default-http-blocker`, `<mirrorOf>external:http:*</mirrorOf>`, `<blocked>true</blocked>`. Where does it come from and what is it for? (c) Why would `<mirrorOf>*</mirrorOf>` on Ledger's mirror be risky once someone adds a `file:` repository for tests?

---

(a) The first. The guide: "there can be at most one mirror for a given repository … Maven will not aggregate the mirrors but simply picks the first match." (b) From the global settings file of the Maven distribution the wrapper downloaded (`~/.m2/wrapper/dists/apache-maven-3.9.15/…/conf/settings.xml`, lines 160–166). It mirrors every plain-`http` repository to a blocked address, so a dependency's POM cannot quietly pull artifacts over an unencrypted connection: mirrors are also how Maven refuses a repository. (c) `*` matches every repository id, including the test repository, and redirects it to Central, where those artifacts do not exist. `external:*` exists to leave localhost and `file:` repositories alone.
:::

## Settings describe the machine, so Maven looks for them outside the project

Why not put the mirror in the POM? Settings "configure Maven execution in various ways, like the `pom.xml`, but should not be bundled to any specific project, or distributed to an audience." A POM says what Ledger *is*; settings say how *this computer* reaches the network, where its local repository lives, and which passwords it holds. Maven 3.9 reads them from two places: "The Maven install: `${maven.home}/conf/settings.xml`" (**global**) and "A user's install: `${user.home}/.m2/settings.xml`" (**user**). "If both files exist, their contents get merged, with the user-specific `settings.xml` being dominant."

Neither is in git, so a mirror written there would exist only on your machine. The command line has a way round: `mvn --help` lists `-s,--settings <arg>  Alternate path for the user settings file`. And lesson 01's wrapper already reads `.mvn/maven.config`, which "contains the configuration options for the mvn command line". Ledger's had one line since lesson 01; now it has three:

```text
--no-transfer-progress
-s
.mvn/settings.xml
```

**One argument per line.** Maven 3.9 treats each line as a single argument, so `-s` and its value must be separated (a `Your turn` below shows what one line does). The settings reference notes that Maven 4 reads `.mvn/settings.xml` as project settings by itself; on 3.9 the `-s` line is how a project ships settings.

```diagram
{
  "figure": "42.3",
  "type": "boxes",
  "width": 520,
  "caption": "On Maven 3.9 the project settings file enters through the user slot: maven.config adds -s, -s replaces the user file, and the global file is still merged underneath.",
  "look": "Look at the dashed arrow: with -s in force, ~/.m2/settings.xml is not read at all, not merged. Anything only that file provided is gone for this build.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "settings file" },
    { "line": "dashed", "label": "not read" }
  ],
  "nodes": [
    { "id": "g", "label": "conf/settings.xml", "sub": "global: http blocker", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
    { "id": "u", "label": "~/.m2/settings.xml", "sub": "user", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 80, "w": 220, "h": 44 },
    { "id": "p", "label": ".mvn/settings.xml", "sub": "takes the user slot", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 160, "w": 220, "h": 44 },
    { "id": "cfg", "label": ".mvn/maven.config", "sub": "-s .mvn/settings.xml", "role": "build", "mono": true, "x": 0, "y": 250, "w": 220, "h": 44 },
    { "id": "eff", "label": "effective settings", "sub": "help:effective-settings", "role": "build", "x": 330, "y": 120, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "g", "to": "eff", "label": "merged" },
    { "from": "u", "to": "eff", "style": "dashed" },
    { "from": "p", "to": "eff", "label": "dominant" },
    { "from": "cfg", "to": "p", "step": 1 }
  ]
}
```

:::trap A path in maven.config is not relative to the project
The `-s` value is resolved against the directory Maven was **started in**. From `apps/ledger-api` it finds the file. From `apps/ledger-api/ledger-app` (`../mvnw …`) and from the workspace root (`apps/ledger-api/mvnw -f apps/ledger-api/pom.xml …`) the wrapper still finds `maven.config`, then fails: `The specified user settings file does not exist: …/ledger-app/.mvn/settings.xml` and `…/wt42/.mvn/settings.xml`, both of which we saw. Every `ledger-api` Nx target sets `cwd: apps/ledger-api`, so the course never hits it.
:::

That answers question 1: `-s` *is* the user settings file, so the error calls it one. Secrets follow the same rule. Deploying to a protected repository needs a `<server>` whose "`id` … matches the `id` element of the repository/mirror that Maven tries to connect to", with a username and password. They belong in your own `~/.m2/settings.xml`, never in `.mvn/settings.xml` (the check fails on a `<password>` there). With Ledger's `-s` in force your user file is not read at all, so a team that needs credentials would copy the mirror into each developer's user file rather than ship `-s`.

:::yourturn One line instead of two
Commit first. (a) Put `-s .mvn/settings.xml` on one line in `.mvn/maven.config` and run `./mvnw -B help:effective-settings`. Predict the error. (b) Which setting from Figure 42.3 survives when you then run plain `mvn` (no wrapper) from `apps/ledger-api`? Revert with `git checkout -- apps/ledger-api/.mvn/maven.config`.

---

(a) `The specified user settings file does not exist: …/apps/ledger-api/ .mvn/settings.xml`, with a space before `.mvn`. Maven read the line as one argument, `-s` glued to its value ` .mvn/settings.xml`, and the leading space became part of the path. (b) The system `mvn` 3.9.15 reads `.mvn/maven.config` too (it is a feature of the `mvn` launcher, not of the wrapper), so the mirror is still there; what changes is the global file, now the one under the Homebrew installation. Lesson 36's `@nx/maven` runs the system `mvn` from the workspace root against the root `pom.xml`, where no `.mvn/` exists, so its analysis never sees Ledger's mirror.
:::

## A SNAPSHOT is a promise to change; a release is a promise not to

Ledger's version has said `0.1.0-SNAPSHOT` since lesson 01. Maven's definition: "The `SNAPSHOT` value refers to the 'latest' code along a development branch, and provides no guarantee the code is stable or unchanging." A **release** version (`1.0.0`) promises the opposite: once published, its bytes never change. The getting-started guide describes the dance this lesson performs: "a version of **x.y-SNAPSHOT** changes to **x.y**. The release process also increments the development version to **x.(y+1)-SNAPSHOT**." In ordering, the Version Order Specification puts `1-snapshot` just below `1`, so `1.1.0-SNAPSHOT` is older than `1.1.0` and newer than `1.0.0`.

Editing four `<version>` lines by hand is how a child ends up pointing at a parent version that no longer exists. The **versions-maven-plugin** does it in one goal: `versions:set` "Sets the current project's version and based on that change propagates that change onto any child modules as necessary". Boot's parent manages its version, so our POM does not name it.

```text
$ ./mvnw -B versions:set -DnewVersion=1.0.0 -DgenerateBackupPoms=false
[INFO] Processing change of dev.ledger:ledger-api:0.1.0-SNAPSHOT -> 1.0.0
[INFO] Processing dev.ledger:ledger-app
[INFO]     Updating parent dev.ledger:ledger-api
[INFO] Processing dev.ledger:ledger-contract
[INFO]     Updating parent dev.ledger:ledger-api
[INFO] Processing dev.ledger:ledger-core
[INFO]     Updating parent dev.ledger:ledger-api
```

(Trimmed.) `git diff --stat`: four `pom.xml` files, one line each, because lesson 01's children declare only their parent's version and inherit their own.

:::yourturn The backup files
(a) Run `./mvnw -B versions:set -DnewVersion=1.0.0` without `-DgenerateBackupPoms=false` and list `git status --short`. (b) How do you undo it? (c) The workspace root also has a `pom.xml` (lesson 36's aggregator, `ledger-workspace:0.1.0-SNAPSHOT`). Did `versions:set` change it?

---

(a) Eight lines: the four modified POMs and four untracked `pom.xml.versionsBackup` files, one per POM (`generateBackupPoms` defaults to `true`). (b) `./mvnw versions:revert` restores the backups (we ran it: clean status afterwards); `versions:commit` deletes them and keeps the change. The lesson's check fails if a backup is left behind. (c) No. Maven started in `apps/ledger-api` and only saw that reactor; the root aggregator is not its parent and keeps its own version.
:::

## deploy passes through install, so Ledger switches install off

Lesson 02's rule: asking for a lifecycle phase runs every phase before it. `install` copies the artifacts into the local repository; `deploy` copies them to a remote one, which its usage page says you must provide: "The usual way is a `<distributionManagement/>` section in the POM", or `-DaltDeploymentRepository=id::url`. A `file:` URL is a valid remote repository, so we can rehearse without a server.

```diagram
{
  "figure": "42.4",
  "type": "stack",
  "width": 520,
  "caption": "deploy runs every phase of the default lifecycle in order, so the install step would copy Ledger into ~/.m2 on the way unless it is told to skip.",
  "look": "Look at the install layer: it still runs and logs a line, but the property makes it write nothing. The deploy layer below is the only one that writes artifacts anywhere.",
  "legend": [
    { "role": "build", "label": "lifecycle phase" },
    { "role": "infra", "label": "repository written" }
  ],
  "layers": [
    { "label": "validate … package", "sub": "lessons 02, 24, 41: compile, test, jar, repackage", "role": "build", "mono": true },
    { "label": "verify", "role": "build", "mono": true },
    { "id": "inst", "label": "install", "sub": "maven.install.skip = true: Skipping artifact installation", "role": "build", "mono": true, "accent": true },
    { "id": "dep", "label": "deploy", "sub": "deploy:deploy", "role": "build", "mono": true },
    { "id": "repo", "label": "target/staging-repo", "sub": "file: repository, id local", "role": "infra", "mono": true }
  ],
  "arrows": [ { "from": "dep", "to": "repo", "label": "upload .pom, .jar, metadata" } ]
}
```

The skip is one parent-POM property, inherited by all four modules:

```xml
<properties>
  …
  <maven.install.skip>true</maven.install.skip>   <!-- the install plugin's own switch -->
</properties>
```

The install plugin documents `skip` with "User Property: `maven.install.skip`", default `false`; a POM property with that name sets it.

Our first release check ran `deploy` without the switch and installed `ledger-app-0.1.0-SNAPSHOT.jar` and `ledger-api-1.0.0.pom` into `~/.m2/repository/dev/ledger`; its next run failed on them. With the switch, no `.jar` or `.pom` lands there, but `deploy` still writes resolver bookkeeping: `maven-metadata-local.xml` (+ `.sha1`) and `resolver-status.properties` per module and per version, 24 files. So the `No such file or directory` that lessons 07, 36 and 43 showed for that folder is no longer literally true. Nothing resolves from those files; `rm -rf ~/.m2/repository/dev/ledger` removes them at no cost.

:::worked The release rehearsal
Starting from `1.0.0` in all POMs, in `apps/ledger-api`, run `./mvnw -B -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo`, then `versions:set -DnewVersion=1.1.0-SNAPSHOT` and the same deploy twice. What is under `target/staging-repo/dev/ledger/ledger-app/` after each step?

**Solution.** `local::file:target/staging-repo` is `id::url`: id `local` (which would select a `<server>` with that id for credentials), URL relative to the starting directory, so all four modules share one repository.

| After | `1.0.0/` | `1.1.0-SNAPSHOT/` | `maven-metadata.xml` |
|---|---|---|---|
| deploy of 1.0.0 | `ledger-app-1.0.0.jar`, `.pom` | — | `<release>1.0.0</release>` |
| first snapshot deploy | unchanged | `…-1.1.0-20261213.180204-1.jar`, `.pom` | adds `1.1.0-SNAPSHOT` |
| second snapshot deploy | unchanged | adds `…-20261213.180220-2.jar`, `.pom` | unchanged |

Inside `1.1.0-SNAPSHOT/`, its own `maven-metadata.xml` moved from `<timestamp>20261213.180204</timestamp><buildNumber>1</buildNumber>` to build number 2. (Names from our run; the check's own rehearsal later printed `…-20261216.094130-1.jar` and `…-094134-2.jar`.)
:::

```diagram
{
  "figure": "42.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A release directory is written once and then left alone, while a SNAPSHOT directory gains a timestamped file per deploy and its metadata pointer moves to the newest.",
  "look": "Look at the 1.0.0 box in (b) and (c): it does not change. The only thing that changes from (b) to (c) is a new file and where the pointer points.",
  "legend": [
    { "role": "infra", "label": "file in the staging repository" },
    { "role": "build", "label": "maven-metadata.xml" }
  ],
  "panels": [
    { "title": "(a) after deploy of 1.0.0", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "1.0.0/ledger-app-1.0.0.jar", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 0, "w": 250, "h": 40 }
      ] } },
    { "title": "(b) after the first 1.1.0-SNAPSHOT deploy", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "1.0.0/ledger-app-1.0.0.jar", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 250, "h": 40 },
        { "id": "md", "label": "metadata", "sub": "buildNumber 1", "role": "build", "x": 400, "y": 0, "w": 120, "h": 44 },
        { "id": "s1", "label": "…180204-1.jar", "role": "infra", "mono": true, "accent": true, "x": 400, "y": 80, "w": 120, "h": 40 }
      ],
      "edges": [ { "from": "md", "to": "s1", "label": "latest" } ] } },
    { "title": "(c) after the second", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "1.0.0/ledger-app-1.0.0.jar", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 250, "h": 40 },
        { "id": "md", "label": "metadata", "sub": "buildNumber 2", "role": "build", "x": 400, "y": 0, "w": 120, "h": 44 },
        { "id": "s1", "label": "…180204-1.jar", "role": "infra", "mono": true, "x": 260, "y": 80, "w": 120, "h": 40 },
        { "id": "s2", "label": "…180220-2.jar", "role": "infra", "mono": true, "accent": true, "x": 400, "y": 80, "w": 120, "h": 40 }
      ],
      "edges": [ { "from": "md", "to": "s2", "label": "latest" } ] } }
  ]
}
```

:::keyidea A SNAPSHOT is a name; a release is a file
No remote repository holds a file called `ledger-app-1.1.0-SNAPSHOT.jar`. `1.1.0-SNAPSHOT` is a name the metadata resolves to the newest timestamped build, so a SNAPSHOT dependency can change between two builds (re-checked per `updatePolicy`, `daily` by default). `1.0.0` is a file; depending on it is reproducible.
:::

:::trap A release is not immutable because of its name
We deployed `1.0.0` twice into the same file repository: `BUILD SUCCESS`, files silently overwritten. Repository managers and Central *enforce* immutability by refusing a second upload; `deploy:deploy` does not check, and a file repository guarantees nothing.
:::

:::tryit Watch a SNAPSHOT move
In `apps/ledger-api`, at `1.1.0-SNAPSHOT`, run the deploy command twice, a minute apart.

**Predict first.** How many jars `target/staging-repo/dev/ledger/ledger-app/1.1.0-SNAPSHOT/` holds afterwards, which build number the metadata names, and whether `1.0.0/` (if you deployed it) changed.

**Where to look.** `ls` that folder and the `<buildNumber>` in its `maven-metadata.xml`; `ls -l` the `1.0.0/` files for their times. `./mvnw clean` deletes the staging repository, which is why the check rehearses on a copy.
:::

:::yourturn Releasing ledger-core alone
A colleague wants to release only `ledger-core` as 1.0.1: `./mvnw versions:set -DnewVersion=1.0.1 -pl ledger-core`. (a) What would go wrong with a module whose `<version>` is inherited? (b) Why is releasing the reactor as one version the sensible default for Ledger?

---

(a) `ledger-core` has no `<version>` of its own, only `<parent><version>`; changing it means pointing the child at a parent version 1.0.1 that does not exist, and the next build fails to resolve `dev.ledger:ledger-api:pom:1.0.1`. Giving it an independent version means adding a `<version>` element and from then on maintaining two version lines. (b) `ledger-app` is built from exactly the `ledger-core` and `ledger-contract` of the same commit; the repackaged jar even contains `BOOT-INF/lib/ledger-core-1.1.0-SNAPSHOT.jar`. One version names one consistent set, which is what the rehearsal check asserts: four 1.0.0 POMs from one deploy.
:::

## The finished app: two processes, one jar, one README

`npx nx run ledger-api:package-prod` now writes `ledger-app-1.1.0-SNAPSHOT.jar`, and the version travels inside it (manifest: `Implementation-Version: 1.1.0-SNAPSHOT`). The new README describes exactly what we ran on a clean clone of the answer key:

```text
$ npx nx build notifications && npx nx run ledger-api:package-prod
$ PORT=3001 node dist/apps/notifications/main.mjs &
$ LEDGER_SECURITY_JWT_SECRET="$(openssl rand -hex 32)" java -jar apps/ledger-api/ledger-app/target/ledger-app-1.1.0-SNAPSHOT.jar
No active profile set, falling back to 1 default profile: "prod"
Started LedgerApplication in 3.33 seconds
```

In the browser on `http://localhost:8080`, logged in as `alice`, Send Money of 40.00 from account 1 to account 2 showed `Sent $40.00 from #1 to #2 — reference LDG-9A57-1.`, the account page's panel showed `You sent 40.00 to account 2`, and `curl -si "localhost:8080/notify/statements/1?month=2026-12"` returned `200` with `Content-Disposition: attachment; filename=statement-1-2026-12.txt`, ending `Sent:     40.00`. Alice holds 60.00, Bob 90.00, in `./data/ledger.mv.db`.

```diagram
{
  "figure": "42.6",
  "type": "boxes",
  "width": 520,
  "caption": "The finished Ledger is two processes and one database file, and every box and arrow in it was built by a named lesson of this course.",
  "look": "Look at the jar: it is the only thing a user's browser ever talks to. Express, the database and the contract that shaped both sit behind it.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "server process" },
    { "role": "infra", "label": "file" }
  ],
  "nodes": [
    { "id": "br", "label": "Angular app", "sub": "lessons 15–22, 30, 33–35", "role": "frontend", "x": 160, "y": 0, "w": 200, "h": 44 },
    { "id": "jar", "label": "ledger-app-1.1.0-SNAPSHOT.jar", "sub": "lessons 02–14, 23–31, 41, 42", "role": "backend", "mono": true, "accent": true, "x": 130, "y": 120, "w": 260, "h": 44 },
    { "id": "db", "label": "data/ledger.mv.db", "sub": "Flyway, lesson 10", "role": "infra", "mono": true, "x": 0, "y": 250, "w": 180, "h": 44 },
    { "id": "ex", "label": "notifications", "sub": "Express, lessons 37–39, 44", "role": "backend", "x": 330, "y": 250, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "br", "to": "jar", "label": "/api + JWT, /notify", "mono": true },
    { "from": "jar", "to": "db", "label": "JDBC" },
    { "from": "jar", "to": "ex", "label": "after commit" }
  ]
}
```

Read the figure as the course in one picture. Lesson 01's parent POM became lesson 07's reactor and lesson 08's managed dependencies. Lessons 09–14 gave Alice and Bob rows, migrations, transactions and a lock, so the 40.00 transfer cannot lose money. Lessons 23–27 made `ledger-api.yaml` the contract both sides are generated from; 28–31 put a JWT on every `/api` call. The Angular side grew from lesson 15's first component to lesson 34's feature libraries, fenced by lesson 35 and cached by lesson 32. Lessons 37–39 and 44 added notifications and the correlation id, lesson 40 the test that clicks through that transfer, lesson 41 the one-origin jar, and this lesson a version that means something.

## Your task

:::recipe
The start tag adds nothing; the checks run against your workspace and a temporary copy of it. Run every Maven command from `apps/ledger-api`.
1. **Project settings:** create `apps/ledger-api/.mvn/settings.xml` with one `<mirror>`: id `ledger-central-mirror`, `<mirrorOf>central</mirrorOf>`, URL `https://repo.maven.apache.org/maven2`. No credentials.
2. **Wire it:** in `.mvn/maven.config`, below `--no-transfer-progress`, add `-s` and `.mvn/settings.xml` as two separate lines. Check with `./mvnw -B help:effective-settings`.
3. **Never install Ledger:** add `<maven.install.skip>true</maven.install.skip>` to the parent POM's `<properties>`.
4. **Release:** `./mvnw versions:set -DnewVersion=1.0.0 -DgenerateBackupPoms=false`, then `./mvnw -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo`. Look at `target/staging-repo/dev/ledger/ledger-app/1.0.0/`.
5. **Next development version:** `versions:set -DnewVersion=1.1.0-SNAPSHOT -DgenerateBackupPoms=false`, deploy again, and find the timestamped jar.
6. **README:** replace Nx's generated README with Ledger's manual: the three processes, `npx nx serve` for each, tests, `package-prod` and `java -jar`, the release commands.
7. Commit, then press **Check my work** (or `npm run check -- 42 --repo practice`).
:::

:::answers
1. `-s .mvn/settings.xml` in `maven.config` is resolved against the directory Maven was started in, so one folder lower it names a file that does not exist. `-s` is defined as the alternate *user* settings file, which is the slot the project file takes on Maven 3.9.
2. A SNAPSHOT is a moving name: each deploy stores a new `1.1.0-<timestamp>-<build>` file and the metadata points at the newest. A release is a fixed name, stored once as `ledger-app-1.0.0.jar`.
3. `<maven.install.skip>true</maven.install.skip>` in the parent POM: `install` runs and logs `Skipping artifact installation`. An installed `ledger-core` is the stale copy that misleads a later `-pl` build, so Ledger never installs itself; only resolver index files appear.

*Settings say where things come from; the version says whether they may change.*
:::

## Takeaways

1. Maven resolves every artifact from `~/.m2/repository` first and downloads on a miss; a mirror in settings redirects a repository id such as `central` to another URL without changing any POM.
2. Settings belong to the machine (global, then user, user dominant); a project ships its own on Maven 3.9 through `.mvn/maven.config` with `-s` on its own line, resolved relative to where Maven starts.
3. A release is `x.y.z`, deployed once; development continues at `x.(y+1).0-SNAPSHOT`, which each deploy stores under a new timestamp. `versions:set` changes the whole reactor, and `maven.install.skip` keeps `deploy` from installing Ledger.

## Suggested reading

- [Maven — Introduction to repositories](https://maven.apache.org/guides/introduction/introduction-to-repositories.html): local vs remote, `-o`.
- [Maven — Settings reference](https://maven.apache.org/settings.html): `<mirrors>`, `<servers>`, `updatePolicy`.
- [Maven — Using mirrors for repositories](https://maven.apache.org/guides/mini/guide-mirror-settings.html): `mirrorOf` patterns and the first-match rule.
- [Maven — Configuring Maven](https://maven.apache.org/configure.html): `.mvn/maven.config`.
- [Maven — Getting started](https://maven.apache.org/guides/getting-started/index.html): "What is a SNAPSHOT version?".
- [Maven — Version Order Specification](https://maven.apache.org/pom.html#Version_Order_Specification): why `1.1.0-SNAPSHOT` sorts before `1.1.0`.
- [Versions Maven Plugin — versions:set](https://www.mojohaus.org/versions/versions-maven-plugin/set-mojo.html): `newVersion`, `generateBackupPoms`.
- [Maven Deploy Plugin — Usage](https://maven.apache.org/plugins/maven-deploy-plugin/usage.html) and [deploy:deploy](https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html): `distributionManagement`, `altDeploymentRepository`, credentials by id.
- [Maven Install Plugin — install:install](https://maven.apache.org/plugins/maven-install-plugin/install-mojo.html): `skip` / `maven.install.skip`.
