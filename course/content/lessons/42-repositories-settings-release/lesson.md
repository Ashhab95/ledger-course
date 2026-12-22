---
id: "42"
slug: "42-repositories-settings-release"
title: "Repositories, settings.xml, and SNAPSHOT vs release"
phase: 8
minutes: 110
format: 3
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
figures: 8
deferred:
  - { what: "a company parent POM published to a repository with its own edition numbers, and a service that names the edition it builds on", where: "lesson 45" }
  - { what: "credentials for a protected company repository, matched by id in your own settings file, used for real", where: "lesson 45" }
---

After lesson 41, one jar serves Alice's Angular app, the API and the notifications door, and it starts on a business day with its ledger book in a file. As a product it is still unfinished in three ways. Its version says `0.1.0-SNAPSHOT`, which means "work in progress". Nobody can get it without checking out the code and building it. And the instructions for running it are spread across forty-odd lessons. This lesson finishes the product. It explains where Maven really gets jars from and how a company changes that, how Maven hands a finished jar on to others, and what the last word of Ledger's version has been promising since lesson 02. By the end, Ledger 1.0.0 exists as files that will never change, the code has moved on to the next work-in-progress version, and the workspace README is a manual someone else could follow.

```diagram
{
  "type": "map",
  "view": "stack",
  "highlight": "maven",
  "builtThrough": "42",
  "figure": "42.1",
  "caption": "This lesson is about Maven again, the box beside the stack: not how it builds the jar, but where it gets jars from and where it hands its own jar to.",
  "look": "Look at Maven's arrow into the libraries: lesson 02 drew it from one warehouse, Maven Central. This lesson shows that the warehouse is a setting of the machine, and that Maven can also deliver in the other direction."
}
```

Figure 42.1 is the stack from lessons 00 and 02. Nothing in the running program changes in this lesson; every change is in how the contractor works. In lesson 02's picture, the contractor fetched every part from the supplier's central warehouse onto your own stockroom shelf. Real companies have a warehouse of their own, and the finished branch is itself a part that someone else may want to order.

## Where jars come from: the shelf first, a warehouse on a miss

Lesson 02 set out the rule, and it still holds. When a build needs a jar, Maven looks on your stockroom shelf, the **local repository** `~/.m2/repository`, in the folder named after the jar's coordinates. Only if the jar is not there does it go to a **remote repository**, a server that stores jars under the same folder scheme, download it, and put it on the shelf for next time. Maven's own guide says there are "exactly two types" of repository, local and remote, and that downloading "is triggered by a project declaring a dependency that is not present in the local repository".

Lesson 02 named one remote repository, **Maven Central**, and parked the question of where else jars can come from. Central is simply the remote repository Maven knows by default: it is built into Maven under the id `central`. Nothing in Ledger's POMs mentions it. The shelf on this machine holds 727 jars, 405 MB, and every one of them came from Central during an earlier lesson.

```diagram
{
  "figure": "42.2",
  "type": "sequence",
  "width": 520,
  "caption": "Maven resolves a jar by asking the shelf first; only a miss reaches the network, and the download is stored together with a note of which repository it came from.",
  "look": "Look at message 3: it is the only one that leaves the machine. On the next build message 1 is answered at once and messages 2 to 5 never happen.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "repository" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "mvn", "label": "Maven", "sub": "building ledger-app", "role": "build" },
    { "id": "local", "label": "your shelf", "sub": "~/.m2/repository", "role": "infra" },
    { "id": "remote", "label": "remote repository", "sub": "id central", "role": "infra" }
  ],
  "messages": [
    { "from": "mvn", "to": "local", "label": "spring-boot 4.1.2?", "mono": true, "step": 1 },
    { "from": "local", "to": "mvn", "label": "miss", "style": "dashed", "step": 2 },
    { "from": "mvn", "to": "remote", "label": "GET the .pom, .jar", "style": "accent", "step": 3 },
    { "from": "remote", "to": "mvn", "label": "files + checksums", "style": "dashed", "step": 4 },
    { "from": "mvn", "to": "local", "label": "store, note the id", "step": 5 }
  ]
}
```

Step 5 has a detail lesson 02 did not need. Next to each downloaded file, Maven writes a small file called `_remote.repositories` that records the id of the repository the file came from. The shelf remembers not only what it holds but where each piece came from. That detail is about to matter.

### The company's own warehouse

Why would a build ever go anywhere but Central? Picture a company with forty developers and a build server. If every machine orders every part straight from the supplier's central warehouse, the company depends on that warehouse's opening hours and on the road to it; it cannot store parts of its own there; and nobody can say which parts entered the company. So companies keep a warehouse of their own between their builds and Central. It keeps a copy of everything ever fetched from Central, so a part is fetched from outside once per company rather than once per machine, and it also stores the company's own parts, which Central must never see. The program that runs such a warehouse is called a **repository manager**; Nexus and Artifactory are the common ones. To a build, the company warehouse is just another remote repository with an address.

Most builds then need one instruction: "whenever you would order from the central warehouse, order from our warehouse instead". Maven calls that instruction a **mirror**. A mirror names a repository by its id and gives the address that answers for it instead. In the mirror guide's words, the purpose is "to replace a particular repository with your own internal repository which you have greater control over". Every POM stays as it is; the project still needs the repository with id `central`, and the mirror decides which address answers for it.

Ledger has no company warehouse, and this machine can reach only Central. So Ledger's mirror points at Central's own address: the mechanism is real, the detour is not. Here is the file, which your task creates:

```xml apps/ledger-api/.mvn/settings.xml
<?xml version="1.0" encoding="UTF-8"?>
<!-- PROJECT settings, passed to every build by .mvn/maven.config (-s). Settings describe the MACHINE and the
     network (where to download from, credentials), never the project itself — that is the POM's job. -->
<settings xmlns="http://maven.apache.org/SETTINGS/1.2.0"
          xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
          xsi:schemaLocation="http://maven.apache.org/SETTINGS/1.2.0 https://maven.apache.org/xsd/settings-1.2.0.xsd">
  <mirrors>
    <!-- A mirror REPLACES a repository: every request Maven would send to the repository with id "central"
         goes to this URL instead. Companies point this at their own repository manager (Nexus, Artifactory).
         We have none, so the "mirror" is Central's own address — the mechanism is real, the detour is not. -->
    <mirror>
      <id>ledger-central-mirror</id>
      <name>Ledger's mirror of Maven Central</name>
      <url>https://repo.maven.apache.org/maven2</url>
      <mirrorOf>central</mirrorOf>
    </mirror>
  </mirrors>
</settings>
```

The opening lines are the standard header of a settings file, as the first lines of a POM are (lesson 49): boilerplate. The mirror itself is three facts. `<mirrorOf>` says which repository id it stands in for, here `central`. `<url>` says which address really answers.

The third fact, `<id>`, is the mirror's own name, under which the requests now travel. The value in `<mirrorOf>` is matched as a name, never as an address; other forms exist (every repository, a list of several) and are lookup.

```diagram
{
  "figure": "42.3",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A mirror is matched by repository id: Maven still asks for central, and the settings file decides which address answers for it.",
  "look": "Look at the first two boxes of (a) and (b): identical. No POM changed, and the project still asks for the repository with id central.",
  "legend": [
    { "role": "build", "label": "Maven" },
    { "role": "infra", "label": "repository" }
  ],
  "panels": [
    { "title": "(a) no settings file", "spec": { "type": "boxes",
      "nodes": [
        { "id": "mvn", "label": "Maven", "role": "build", "x": 0, "y": 0, "w": 80, "h": 44 },
        { "id": "c", "label": "central", "sub": "built-in id", "role": "infra", "mono": true, "x": 130, "y": 0, "w": 110, "h": 44 },
        { "id": "url", "label": "repo.maven.apache.org", "role": "infra", "mono": true, "x": 310, "y": 80, "w": 210, "h": 40 }
      ],
      "edges": [ { "from": "mvn", "to": "c" }, { "from": "c", "to": "url", "label": "its address" } ]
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
Every jar Ledger needs is already on the shelf. You add the mirror and run `./mvnw -B -DskipTests package`, a package build without the tests. Does Maven download anything?

**Solution.** It downloads nothing, but it does go online. The shelf's copies were recorded as coming from `central`, and in this build `central` is answered by `ledger-central-mirror`. The first build printed one line like this per jar it touched:

```text
[INFO] Artifact org.apache.maven.plugins:maven-install-plugin:pom:3.1.4 is present in the local repository, but cached from a remote repository ID that is unavailable in current build context, verifying that is downloadable from [ledger-central-mirror (https://repo.maven.apache.org/maven2, default, releases)]
```

| Moment | `_remote.repositories` beside that plugin on the shelf | Network |
|---|---|---|
| before the mirror | the line ends `>central=` | none |
| first build with it | unchanged | one check per jar |
| afterwards | lines for `>central=` and `>ledger-central-mirror=` | none |

Look at the last column. The shelf's "where did this come from" note is why the first build under a new mirror asks the network about every jar; once each is confirmed, builds are quiet again. (The "afterwards" row is what the file held when we looked; the "before" row is inferred from the message.) If a colleague's first build after switching warehouses is slow and chatty, this is why.
:::

:::yourturn Two mirrors, one id
(a) A colleague adds a second `<mirror>` with `<mirrorOf>central</mirrorOf>` below Ledger's, pointing at a faster address. Which one does Maven use? (b) `./mvnw help:effective-settings` (the settings Maven really uses, after merging) also shows a mirror you never wrote: `maven-default-http-blocker`, mirror of `external:http:*`, marked `<blocked>true</blocked>`. What is it for?
---
(a) The first one. The guide: "there can be at most one mirror for a given repository … Maven will not aggregate the mirrors but simply picks the first match." The second entry is silently ignored, which is worth knowing when a "faster mirror" changes nothing. (b) It stands in for every repository reached over plain `http`, unencrypted, and points it at an address that is blocked, so a library's POM cannot quietly make your build download jars over an unencrypted connection. It comes from the settings file inside the Maven distribution the wrapper downloaded (the global settings of the next section). Mirrors are also how Maven refuses a repository.
:::

## Settings describe the machine, not the project

Why put the mirror in a separate settings file and not in the POM? Because it is not a fact about Ledger. The POM says what the project is and what it needs; that is the same on every machine. Which warehouse a machine should order from, and with which password, depends on where the machine is: the company's warehouse inside the office network, maybe a different one on the build server, Central itself on a laptop at home. Maven's settings reference draws the same line: settings "configure Maven execution in various ways, like the `pom.xml`, but should not be bundled to any specific project, or distributed to an audience".

In the stockroom picture, the POM is the plan for the job; `settings.xml` is the card pinned in this stockroom telling the clerk which warehouse to phone and which account number to give. Every job done in this stockroom uses the card.

Maven 3.9 reads that card from two places: the **global** settings inside the Maven installation (`conf/settings.xml`), and the **user** settings in your home folder, `~/.m2/settings.xml`. If both exist they are merged, "with the user-specific `settings.xml` being dominant". Neither is in the project or in git.

That leaves a problem for a course: a mirror written into your user settings would exist on your machine only, and the checks could not see it. So Ledger ships its settings with the project and tells Maven to use them. Maven's command line has the option `-s <file>`, "alternate path for the user settings file", and Maven reads a file of standard command-line options on every run in this project, lesson 49's `.mvn/maven.config`, which so far holds only `--no-transfer-progress`. Your task adds two lines:

```text apps/ledger-api/.mvn/maven.config
--no-transfer-progress
-s
.mvn/settings.xml
```

One rule is worth owning, because it fails in a confusing way: **one argument per line**. Maven 3.9 reads each line as a single argument, so `-s` and its value must be on separate lines. The settings reference adds that Maven 4 will read `.mvn/settings.xml` as project settings by itself; on 3.9 the `-s` line is how a project ships its own.

```diagram
{
  "figure": "42.4",
  "type": "boxes",
  "width": 520,
  "caption": "On Maven 3.9 the project's settings file takes the user slot: maven.config adds -s, -s replaces the user file, and the global file is still merged underneath.",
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
The `.mvn/settings.xml` in `maven.config` is read relative to the folder Maven was **started in**, not relative to the project. From `apps/ledger-api` it finds the file. From `apps/ledger-api/ledger-app` (running `../mvnw …`), the wrapper still finds `maven.config` and then stops at once: `The specified user settings file does not exist: …/apps/ledger-api/ledger-app/.mvn/settings.xml`. The same happens from the workspace folder when Maven is pointed at the server's POM with `-f apps/ledger-api/pom.xml`. We saw both. Every Nx target of `ledger-api` sets `cwd: apps/ledger-api`, so the course's own commands never hit it; a command an assistant suggests from another folder may.
:::

That also explains why the error calls a project file a *user* settings file: `-s` is defined as the alternate user settings file, and the project's file takes exactly that slot.

**Passwords never go in the project.** A company warehouse usually needs a login to accept deliveries. Settings have a `<servers>` section for that: an entry whose `id` matches the id of the repository or mirror Maven connects to, with a username and password. Those belong in your own `~/.m2/settings.xml`, never in `.mvn/settings.xml` and never in git (the check fails if it finds a `<password>` there). Note the consequence of Figure 42.4: while `-s` is in force, your user file is not read, so a team that needs credentials gives each developer the mirror in their user file instead of shipping `-s`. Lesson 45 meets a real protected repository; Ledger's warehouse has no lock.

:::yourturn One line instead of two
Commit first. (a) Put `-s .mvn/settings.xml` on one line in `.mvn/maven.config` and run `./mvnw -B help:effective-settings`. Predict the error before you run it. (b) Revert with `git checkout -- apps/ledger-api/.mvn/maven.config` and run the same command. What should you see in its output?
---
(a) `The specified user settings file does not exist: …/apps/ledger-api/ .mvn/settings.xml`, with a space before `.mvn`. Maven read the line as one argument: `-s` glued to the value ` .mvn/settings.xml`, and the leading space became part of the path. (b) The effective settings include Ledger's mirror, `<mirrorOf>central</mirrorOf>` with `<id>ledger-central-mirror</id>`, followed by the global file's http blocker. That is also what one of this lesson's checks looks for.
:::

## install puts a box on your shelf; deploy hands it to the warehouse

So far the shelf and the warehouses only supplied parts to Ledger. The other direction exists too. Lesson 49 listed the two phases that come after `package` and `verify` and promised this lesson for them:

- **`install`** copies the finished jar, and its POM, onto your own shelf, `~/.m2/repository`, so that other projects *on this machine* can name it as a dependency.
- **`deploy`** uploads them to a remote repository, the company's warehouse, so that projects on *other* machines can.

In the picture, install is putting your own sealed box on your own stockroom shelf; deploy is delivering it to the company warehouse, labelled with its catalogue number, where every branch of the company can order it.

Lesson 07 warned against `install` and parked its real uses for this lesson, and lesson 36 parked them again, together with cleaning up afterwards. Here they are. Inside one reactor nobody needs it: lesson 07 showed that Maven uses a sibling module's current code only when the same command builds it, and that an installed `ledger-core` is a copy from the moment you installed, which a `-pl` build will silently use instead of today's code. Lesson 43's troubleshooting lab met that stale copy as a real failure. Installing is for handing a module to builds *outside* this folder on the same machine, a second project that depends on `ledger-core` for example. Ledger has no such project, and its rule stays: never install Ledger.

That rule collides with `deploy`. Lesson 02's lifecycle rule says that asking for a phase runs every phase before it, and `install` comes right before `deploy`. A plain deploy would therefore install every module on the way. The install plugin has a switch for exactly this, and Ledger's parent POM sets it once for all four modules:

```xml apps/ledger-api/pom.xml (excerpt: inside <properties>)
    <!-- The install plugin's own switch (user property maven.install.skip). `deploy` runs every phase before it,
         including `install` — and an installed ledger-core in ~/.m2 is exactly the stale copy that fooled us in
         lessons 7 and 43. Inside the reactor nobody needs it, so Ledger never installs itself. -->
    <maven.install.skip>true</maven.install.skip>
```

With the switch, the install step still runs and logs `Skipping artifact installation`, and writes no jar.

```diagram
{
  "figure": "42.5",
  "type": "stack",
  "width": 520,
  "caption": "deploy runs every phase of the lifecycle in order, so the install step would copy Ledger onto your shelf on the way unless it is told to skip.",
  "look": "Look at the install layer: it still runs and logs a line, but the switch makes it write nothing. The deploy layer below is the only one that delivers a jar anywhere.",
  "legend": [
    { "role": "build", "label": "lifecycle phase" },
    { "role": "infra", "label": "repository written" }
  ],
  "layers": [
    { "label": "validate … package", "sub": "compile, test, jar, repackage", "role": "build", "mono": true },
    { "label": "verify", "role": "build", "mono": true },
    { "id": "inst", "label": "install", "sub": "maven.install.skip: Skipping artifact installation", "role": "build", "mono": true, "accent": true },
    { "id": "dep", "label": "deploy", "sub": "uploads to the remote repository", "role": "build", "mono": true },
    { "id": "repo", "label": "target/staging-repo", "sub": "a folder acting as the warehouse", "role": "infra", "mono": true }
  ],
  "arrows": [ { "from": "dep", "to": "repo", "label": ".pom, .jar, metadata" } ]
}
```

Where does deploy deliver to? A real project names its warehouse in the POM (a `<distributionManagement>` section); the deploy plugin's usage page calls that "the usual way". For a single delivery it also accepts one on the command line, `-DaltDeploymentRepository=id::url`. And a remote repository can be a plain folder: a `file:` address is a valid repository URL. So Ledger can rehearse a release with no server at all:

```bash
./mvnw -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo
```

Read the whole line as "build everything without running the tests, and deliver it to a warehouse that is the folder `target/staging-repo`". The `local` before the `::` is the repository's id, which would pick a `<servers>` entry with the same id for credentials; the relative path is read from where Maven started, so all four modules deliver into one warehouse under `apps/ledger-api/target/`.

:::trap Skipping install is not leaving no trace
Even with the switch, `deploy` leaves a little bookkeeping on your shelf: after this lesson's commands, `~/.m2/repository/dev/ledger/` exists and holds 24 small index files (`maven-metadata-local.xml` and `resolver-status.properties`, per module and per version), and no `.jar` or `.pom`. So the `No such file or directory` that lessons 07 and 43 showed for that folder is no longer literally true. Nothing can be resolved from those files: no build can pick up a Ledger module from your shelf, which is what the rule protects. Our own first version of this lesson's release check ran `deploy` without the switch and installed real Ledger jars there; its next run failed on them. That is why the check now refuses to start unless the parent POM carries the switch.
:::

## A SNAPSHOT is a draft; a release is a signed edition

Every Ledger POM has said `0.1.0-SNAPSHOT` since lesson 01. Lesson 49 gave Maven's definition: a SNAPSHOT version "refers to the 'latest' code along a development branch, and provides no guarantee the code is stable or unchanging", while a version without the suffix, a **release**, is unchanging. In lesson 49's picture, a SNAPSHOT is the plan still on the drafting table, and a release is a plan signed and filed. Lesson 49 said the difference starts to matter when Ledger makes its first release. Now it does, in two places: in what a warehouse stores, and in what a build that depends on it gets.

### What the warehouse stores

The release dance has a fixed shape, given in Maven's getting-started guide: the release version is the SNAPSHOT version without the suffix (`1.0.0`), and afterwards "the release process also increments the development version" to the next SNAPSHOT (`1.1.0-SNAPSHOT`). Maven's rules for ordering versions put `1.1.0-SNAPSHOT` after `1.0.0` and just before `1.1.0`.

Ledger has four POMs: the parent and three modules. Changing their version lines by hand is how a module ends up pointing at a parent version that no longer exists. The **versions plugin** does it in one command, which "sets the current project's version and based on that change propagates that change onto any child modules as necessary":

```terminal
$ ./mvnw -B versions:set -DnewVersion=1.0.0 -DgenerateBackupPoms=false
[INFO] Processing change of dev.ledger:ledger-api:0.1.0-SNAPSHOT -> 1.0.0
[INFO] Processing dev.ledger:ledger-app
[INFO]     Updating parent dev.ledger:ledger-api
[INFO] Processing dev.ledger:ledger-contract
[INFO]     Updating parent dev.ledger:ledger-api
[INFO] Processing dev.ledger:ledger-core
[INFO]     Updating parent dev.ledger:ledger-api
```

(Trimmed.) `git diff --stat` afterwards: four `pom.xml` files, one line each. The modules declare only their parent's version and inherit their own (lesson 49). The `-DgenerateBackupPoms=false` at the end stops the plugin leaving a backup copy beside every POM; without it you get four `pom.xml.versionsBackup` files, which `./mvnw versions:revert` would use to undo the change.

Then the rehearsal: deploy 1.0.0, move to `1.1.0-SNAPSHOT`, deploy twice. Here is what the warehouse folder holds for `ledger-app` after each step.

:::worked The release rehearsal
In `apps/ledger-api`, with all POMs at `1.0.0`: run the deploy command above, then `versions:set -DnewVersion=1.1.0-SNAPSHOT`, then the same deploy twice. What is under `target/staging-repo/dev/ledger/ledger-app/` after each step?

**Solution.**

| After | `1.0.0/` | `1.1.0-SNAPSHOT/` | `ledger-app/maven-metadata.xml` |
|---|---|---|---|
| deploy of 1.0.0 | `ledger-app-1.0.0.jar`, `.pom` | — | `<release>1.0.0</release>` |
| first snapshot deploy | unchanged | `ledger-app-1.1.0-20261213.180204-1.jar`, `.pom` | adds `1.1.0-SNAPSHOT` |
| second snapshot deploy | unchanged | adds `ledger-app-1.1.0-20261213.180220-2.jar`, `.pom` | unchanged |

Look at the middle column. There is no file called `ledger-app-1.1.0-SNAPSHOT.jar`. Each SNAPSHOT deploy stores a new file whose name replaces `SNAPSHOT` with the time of the deploy and a build number, and a small index file inside `1.1.0-SNAPSHOT/` points at the newest one (its `<buildNumber>` went from 1 to 2). The `1.0.0/` folder was written once and never touched again.
:::

```diagram
{
  "figure": "42.6",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A release folder is written once and then left alone, while a SNAPSHOT folder gains a timestamped file per deploy and its index moves to the newest.",
  "look": "Look at the 1.0.0 box in (b) and (c): it does not change. The only thing that changes from (b) to (c) is a new file and where the index points.",
  "legend": [
    { "role": "infra", "label": "file in the warehouse" },
    { "role": "build", "label": "index (maven-metadata.xml)" }
  ],
  "panels": [
    { "title": "(a) after deploy of 1.0.0", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "1.0.0/ledger-app-1.0.0.jar", "role": "infra", "mono": true, "accent": true, "x": 0, "y": 0, "w": 250, "h": 40 }
      ] } },
    { "title": "(b) after the first 1.1.0-SNAPSHOT deploy", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "1.0.0/ledger-app-1.0.0.jar", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 250, "h": 40 },
        { "id": "md", "label": "index", "sub": "buildNumber 1", "role": "build", "x": 400, "y": 0, "w": 120, "h": 44 },
        { "id": "s1", "label": "…180204-1.jar", "role": "infra", "mono": true, "accent": true, "x": 400, "y": 80, "w": 120, "h": 40 }
      ],
      "edges": [ { "from": "md", "to": "s1", "label": "latest" } ] } },
    { "title": "(c) after the second", "spec": { "type": "boxes",
      "nodes": [
        { "id": "r", "label": "1.0.0/ledger-app-1.0.0.jar", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 250, "h": 40 },
        { "id": "md", "label": "index", "sub": "buildNumber 2", "role": "build", "x": 400, "y": 0, "w": 120, "h": 44 },
        { "id": "s1", "label": "…180204-1.jar", "role": "infra", "mono": true, "x": 260, "y": 80, "w": 120, "h": 40 },
        { "id": "s2", "label": "…180220-2.jar", "role": "infra", "mono": true, "accent": true, "x": 400, "y": 80, "w": 120, "h": 40 }
      ],
      "edges": [ { "from": "md", "to": "s2", "label": "latest" } ] } }
  ]
}
```

:::keyidea A SNAPSHOT is a name; a release is a file
`1.1.0-SNAPSHOT` is not a file in a warehouse. It is a name that the warehouse's index turns into the newest timestamped build, so a build that depends on a SNAPSHOT can get different code from one day to the next. `1.0.0` is one file, written once. Depending on a release is reproducible; depending on a SNAPSHOT is following someone's drafts.
:::

### What a build that depends on it gets: the SNAPSHOT that does not update

Now look from the other side, a project that *uses* a SNAPSHOT from a company warehouse. Say a colleague's service depends on `ledger-core` `1.1.0-SNAPSHOT`, and you deploy a fix at ten in the morning. The colleague builds at eleven and still gets the old code. Nothing is broken; this is the shelf doing its job.

For a release, the shelf never needs to ask again: version `1.0.0` cannot change, so a copy on the shelf is the copy. For a SNAPSHOT, Maven does ask again, but not on every build. Each remote repository has an update policy, and the settings reference gives its default: `daily`. Within a day of its last check, Maven uses the SNAPSHOT already on the shelf. Lesson 43 met the same kind of note for a failed download (`.lastUpdated`, "not reattempted until the update interval … has elapsed") and parked this case here. The everyday fix is the same option: **`-U`** ("update snapshots") makes Maven check every SNAPSHOT and every remembered miss against the warehouse now.

```diagram
{
  "figure": "42.7",
  "type": "timeline",
  "width": 520,
  "caption": "A SNAPSHOT dependency is re-checked against the warehouse at most once a day by default, so a fix deployed after your last check reaches your build only on the next check, or at once with -U.",
  "look": "Look at the 11:00 build: the fix is already in the warehouse, and the build still uses the shelf's older copy. Nothing failed; the shelf had not been told to ask.",
  "legend": [
    { "role": "infra", "label": "warehouse" },
    { "role": "build", "label": "your builds" }
  ],
  "rows": [
    { "label": "warehouse", "segments": [ { "from": 0, "to": 10, "label": "build 1", "role": "infra" }, { "from": 10, "to": 24, "label": "build 2: the fix", "role": "infra", "accent": true } ] },
    { "label": "your shelf", "segments": [ { "from": 9, "to": 24, "label": "build 1, checked at 9:00", "role": "build" } ] }
  ],
  "ticks": [ { "t": 0, "label": "0:00" }, { "t": 9, "label": "9:00" }, { "t": 12, "label": "12:00" }, { "t": 24, "label": "24:00" } ],
  "markers": [ { "t": 11, "label": "build at 11:00: still build 1" } ]
}
```

That is the whole reason to put releases, not SNAPSHOTs, into anything that must behave the same twice: a release build that worked yesterday works today. Lesson 45 does exactly that with a company parent POM, delivered to a warehouse with edition numbers that services name explicitly.

:::trap A release is not unchangeable because of its name
We deployed `1.0.0` a second time into the same folder warehouse: `BUILD SUCCESS`, the files silently overwritten. Nothing in `deploy` checks. Real repository managers, and Central, refuse a second upload of a release; that refusal is what makes a release trustworthy, not the absence of `-SNAPSHOT`. A folder warehouse guarantees nothing, and an assistant's "just redeploy 1.0.0 with the fix" is the wrong answer: release 1.0.1.
:::

:::yourturn Releasing one module alone
A colleague wants to release only `ledger-core`, as 1.0.1: `./mvnw versions:set -DnewVersion=1.0.1 -pl ledger-core`. (a) `ledger-core`'s POM has no `<version>` of its own, only its parent's. What would go wrong? (b) Why is releasing all four modules as one version the sensible default for Ledger?
---
(a) Changing `ledger-core`'s version means changing the parent version it points at, to a parent `1.0.1` that does not exist; the next build fails to find `dev.ledger:ledger-api:pom:1.0.1`. Giving it a version line of its own would mean adding a `<version>` element and from then on keeping two version lines in step. (b) `ledger-app` is built from exactly the `ledger-core` and `ledger-contract` of the same commit; lesson 08 showed the runnable jar even carries `ledger-core`'s jar inside it, named with the same version. One version names one consistent set, which is what the release check asserts: four `1.0.0` POMs from one deploy.
:::

## The finished app, and a manual for it

Look at what now exists. `npx nx run ledger-api:package-prod` writes `ledger-app-1.1.0-SNAPSHOT.jar`, and the version also travels inside it, in the manifest (`Implementation-Version: 1.1.0-SNAPSHOT`). Ledger 1.0.0 sits in the rehearsal warehouse as files that will never be rewritten, at least by anyone following the rules. The last piece is the one a new colleague reads first: the README in the workspace folder, which until now was the generic page Nx wrote when the workspace was created. Your task replaces it with Ledger's manual: what the three processes are, how to run them for development, how to test, how to package and run the jar, and how to release.

Following that manual on a fresh clone of the answer key, the builder ran the packaged app as two processes:

```terminal
$ npx nx build notifications && npx nx run ledger-api:package-prod
$ PORT=3001 node dist/apps/notifications/main.mjs &
$ LEDGER_SECURITY_JWT_SECRET="$(openssl rand -hex 32)" java -jar apps/ledger-api/ledger-app/target/ledger-app-1.1.0-SNAPSHOT.jar
No active profile set, falling back to 1 default profile: "prod"
Started LedgerApplication in 3.33 seconds
```

In the browser on `http://localhost:8080`, logged in as `alice`, a transfer of 40.00 from account 1 to account 2 showed `Sent $40.00 from #1 to #2 — reference LDG-9A57-1.`, the account page's panel showed `You sent 40.00 to account 2`, and the statement download came back through the jar's `/notify` door ending `Sent:     40.00`. Alice holds 60.00 and Bob 90.00, in `./data/ledger.mv.db`.

```diagram
{
  "figure": "42.8",
  "type": "boxes",
  "width": 520,
  "caption": "The finished Ledger is two processes and one database file, and every box and arrow in it was built by a named lesson of this course.",
  "look": "Look at the jar: it is the only thing Alice's browser ever talks to. Express, the database and the contract that shaped both sit behind it.",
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

Read the figure as the course in one picture. Lesson 01's two POMs grew into lesson 07's reactor with lesson 08's managed dependencies. Lessons 09 to 14 gave Alice and Bob rows, transactions and a lock, so the 40.00 transfer cannot lose money. Lessons 23 to 27 generate both sides from one contract; 28 to 31 put a stamped card on every `/api` call. The Angular side grew from lesson 15's first component to lesson 34's feature libraries, fenced by lesson 35 and cached by lesson 32. Lessons 37 to 39 and 44 added notifications and the correlation id, lesson 40 the mystery shopper, lesson 41 the one-door jar, and this lesson a version that means something.

Four lessons follow, each about what changes when Ledger is one of several services. Lesson 45 moves the company rules out of Ledger's parent POM into a parent of its own, released to a warehouse with edition numbers. Lesson 46 adds a second back office, a rates service with a contract of its own, and lesson 51 puts a front desk in front of the offices that composes their answers. Lesson 47 makes every one of those services check Alice's card itself.

:::tryit Watch a SNAPSHOT move
After your task, in `apps/ledger-api`, run the deploy command twice, a minute apart.

**Predict first.** How many jars `target/staging-repo/dev/ledger/ledger-app/1.1.0-SNAPSHOT/` holds afterwards, which build number its index names, and whether `1.0.0/` changed.

**Where to look.** `ls` that folder; the `<buildNumber>` in its `maven-metadata.xml`; `ls -l` the `1.0.0/` files for their times. `./mvnw clean` deletes the whole rehearsal warehouse, because it lives under `target/`; that is why the course's check rehearses the release on a copy of your project instead of looking for your folder.
:::

## Your task

:::recipe Ship settings with the project, release 1.0.0, move on to 1.1.0-SNAPSHOT
Work in `practice/`. Every Maven command runs in `apps/ledger-api` (see the trap about `maven.config`). The start of this lesson adds no files.

1. **Start the lesson.** Press Start lesson in the Build tab, then `cd apps/ledger-api`.

2. **The project's settings.** Create `apps/ledger-api/.mvn/settings.xml` with the listing from "The company's own warehouse". No `<servers>`, no passwords.

3. **Wire it in.** In `apps/ledger-api/.mvn/maven.config`, below `--no-transfer-progress`, add the two lines `-s` and `.mvn/settings.xml`, each on its own line (the listing in "Settings describe the machine"). Check: `./mvnw -B help:effective-settings` shows `<mirrorOf>central</mirrorOf>`.

4. **Never install Ledger.** In `apps/ledger-api/pom.xml`, inside `<properties>`, after `<springdoc.version>`, add the `maven.install.skip` lines from "install puts a box on your shelf".

5. **Release 1.0.0.** Run `./mvnw versions:set -DnewVersion=1.0.0 -DgenerateBackupPoms=false`, which sets all four POMs to 1.0.0. Then `./mvnw -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo`, which delivers the four modules to the folder warehouse; expect `Skipping artifact installation` in the log and `BUILD SUCCESS`. Look at `target/staging-repo/dev/ledger/ledger-app/1.0.0/`.

6. **Move on.** Run `./mvnw versions:set -DnewVersion=1.1.0-SNAPSHOT -DgenerateBackupPoms=false`, then the same deploy command again, and find the timestamped jar in `target/staging-repo/dev/ledger/ledger-app/1.1.0-SNAPSHOT/`. Run `git status --short`: the four POMs are modified, and there must be no `*.versionsBackup` file.

7. **The manual.** Replace the workspace's `README.md` (in the folder with `nx.json`) with Ledger's own. It must say how to run the three processes for development (`npx nx serve notifications`, `npx nx serve ledger-api`, `npx nx serve ledger-web`), how to package (`npx nx run ledger-api:package-prod`) and start the jar with `java -jar` and the secret, and how to release (the commands of steps 5 and 6, including `-DaltDeploymentRepository`). You may write your own, or start from the answer key's, which is:

   ````markdown README.md
   # Ledger

   A small bank, built one lesson at a time: accounts, deposits, transfers, a transaction history, logins —
   and a notifications service that hears about every transfer.

   | Process | What it is | Port |
   |---|---|---|
   | `apps/ledger-web` | Angular 22 single-page app (libraries under `libs/web`) | 4200 (dev server) |
   | `apps/ledger-api` | Spring Boot 4 backend, a Maven reactor: `ledger-contract` (generated), `ledger-core`, `ledger-app` | 8080 |
   | `apps/notifications` | Express 5 service in TypeScript, in-memory | 3001 |

   Two OpenAPI contracts are the source of truth: `libs/api-contract/openapi/ledger-api.yaml` (browser ↔ Spring) and
   `libs/notifications-contract/openapi/notifications-api.yaml` (Spring ↔ Express, browser ↔ Express).
   Everything under a `generated/` folder or `target/` is produced from them and never committed.

   Demo users: `alice` (owns account 1, admin) and `bob` (owns account 2), password `password`.

   ## Prerequisites

   Node 24, a JDK 21 or newer (`JAVA_HOME` set), and `npm install` once. Maven comes with the wrapper (`apps/ledger-api/mvnw`).

   ## Run it for development (three terminals)

   ```sh
   npx nx serve notifications     # Express on :3001  (node --watch, TypeScript run directly by Node)
   npx nx serve ledger-api        # Spring Boot on :8080, profile "dev", in-memory database
   npx nx serve ledger-web        # Angular dev server on :4200, proxies /api → :8080 and /notify → :3001
   ```

   Open <http://localhost:4200>, log in as `alice`, send money on **Transfer**, then open account 1: the
   notification is there, and so is the statement download. Every request carries an `X-Request-Id`; search both
   server logs for the id of one click. API docs: <http://localhost:8080/swagger-ui.html>.

   ## Test it

   ```sh
   npx nx run-many -t lint test --exclude=ledger-api   # ESLint + Vitest: Angular libraries, the app, the Express service
   npx nx test ledger-api                              # the whole Maven reactor (JUnit)
   npx nx e2e ledger-web-e2e                           # Playwright: starts all three processes on 14200 / 18080 / 13001
   ```

   ## Package it and run the packaged app (two processes)

   ```sh
   npx nx build notifications             # → dist/apps/notifications/main.mjs
   npx nx run ledger-api:package-prod     # builds the Angular app, then ./mvnw -Pprod package → one jar with the SPA inside

   PORT=3001 node dist/apps/notifications/main.mjs &
   LEDGER_SECURITY_JWT_SECRET="$(openssl rand -hex 32)" \
     java -jar apps/ledger-api/ledger-app/target/ledger-app-1.1.0-SNAPSHOT.jar
   ```

   Open <http://localhost:8080>. The jar serves the Angular app, answers `/api/**`, and forwards `/notify/**` to the
   notifications service (`ledger.notifications.base-url`, default `http://localhost:3001`). It starts in the `prod`
   profile: a file database under `./data` (override with `--ledger.data-dir=…`) and no built-in JWT secret — without
   `LEDGER_SECURITY_JWT_SECRET` it refuses to start.

   ## Release it

   Run Maven from `apps/ledger-api` (its `.mvn/maven.config` supplies the project `settings.xml`).

   ```sh
   cd apps/ledger-api
   ./mvnw versions:set -DnewVersion=1.0.0 -DgenerateBackupPoms=false
   ./mvnw -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo   # ledger-app-1.0.0.jar, never redeployed
   ./mvnw versions:set -DnewVersion=1.1.0-SNAPSHOT -DgenerateBackupPoms=false
   ./mvnw -DskipTests deploy -DaltDeploymentRepository=local::file:target/staging-repo   # ledger-app-1.1.0-<timestamp>-1.jar
   ```

   Ledger never installs itself into `~/.m2` (`maven.install.skip` in the parent POM): inside the reactor nobody needs
   it, and a stale installed module is a classic source of "it works on my machine".

   ## Where things are

   ```
   apps/ledger-web            the shell: routes, config, proxy
   apps/ledger-web-e2e        Playwright tests and page objects
   apps/ledger-api            parent POM + ledger-contract / ledger-core / ledger-app
   apps/notifications         Express app: src/app.ts, routes/, middleware/, store.ts
   libs/api-contract          ledger-api.yaml
   libs/api-client            Angular client generated from it            (nx run api-client:generate)
   libs/notifications-contract notifications-api.yaml + generated TS models (nx run notifications-contract:generate-ts)
   libs/notifications-client  Angular client generated from it            (nx run notifications-client:generate)
   libs/web/{ui,data-access,feature-accounts,feature-auth}
   ```

   `npx nx graph` draws how they depend on each other.
   ````

8. **Commit, then check your work.** Commit your changes in `practice/`, then press **Check my work** (from a terminal: `npm run check -- 42` in the course folder). The checks read the settings, `maven.config`, the four versions, the switch and the README; ask Maven for the effective settings and the version; rehearse a release and two SNAPSHOT deploys on a temporary copy of your project with a private shelf, so nothing lands in your `~/.m2`; and run the whole reactor's tests at the new version.
:::

## Takeaways

1. Maven takes every jar from your shelf, `~/.m2/repository`, and goes to a remote repository only on a miss; Central is just the default one, a company warehouse (a repository manager) is another, and a mirror in the settings redirects a repository id such as `central` to another address without touching any POM.
2. Settings describe the machine, not the project: global and user files, the user's dominant, credentials only in your own; Ledger ships its mirror through `.mvn/maven.config` with `-s` on its own line, read from where Maven starts.
3. `install` copies a jar to your own shelf and `deploy` delivers it to a warehouse, running `install` on the way unless it is switched off; a release such as `1.0.0` is one file written once, while a SNAPSHOT is a name for the newest timestamped build, re-checked daily by default, and `-U` forces the check.

## Suggested reading

- [Maven — Introduction to repositories](https://maven.apache.org/guides/introduction/introduction-to-repositories.html): local versus remote, and when Maven downloads; short.
- [Maven — Settings reference](https://maven.apache.org/settings.html): the two settings locations, mirrors, servers, and the update policy; read the overview, look the rest up.
- [Maven — Using mirrors for repositories](https://maven.apache.org/guides/mini/guide-mirror-settings.html): why mirrors exist and the first-match rule; the pattern syntax is lookup.
- [Maven — Configuring Maven](https://maven.apache.org/configure.html): what `.mvn/maven.config` is for.
- [Maven — Getting started](https://maven.apache.org/guides/getting-started/index.html): the section "What is a SNAPSHOT version?".
- [Maven — Version Order Specification](https://maven.apache.org/pom.html#Version_Order_Specification): why `1.1.0-SNAPSHOT` sorts between `1.0.0` and `1.1.0`.
- [Versions Maven Plugin — versions:set](https://www.mojohaus.org/versions/versions-maven-plugin/set-mojo.html): the one goal used here.
- [Maven Deploy Plugin — Usage](https://maven.apache.org/plugins/maven-deploy-plugin/usage.html) and [deploy:deploy](https://maven.apache.org/plugins/maven-deploy-plugin/deploy-mojo.html): where a deploy goes, and `altDeploymentRepository`.
- [Maven Install Plugin — install:install](https://maven.apache.org/plugins/maven-install-plugin/install-mojo.html): the `skip` switch.
