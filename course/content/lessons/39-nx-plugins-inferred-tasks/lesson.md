---
id: "39"
slug: "39-nx-plugins-inferred-tasks"
title: "Plugins and inferred tasks (incl. the experimental @nx/maven)"
phase: 6
minutes: 85
format: 3
concepts:
  - { name: "Nx — Nx plugins", url: "https://nx.dev/docs/features/nx-plugins" }
  - { name: "Nx — Run tasks: inferred tasks and the configuration layers", url: "https://nx.dev/docs/features/run-tasks" }
  - { name: "Nx — Nx with Maven (experimental @nx/maven)", url: "https://nx.dev/docs/technologies/java/maven/introduction" }
  - { name: "Maven — Project aggregation vs inheritance", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation" }
files:
  - "pom.xml"
  - "nx.json"
prereqs: ["38", "35", "20", "08", "09", "10"]
figures: 7
deferred:
  - { what: "`install` used for real: handing a module to builds outside this one, and cleaning up afterwards", where: "lesson 46" }
---

Since lesson 20 you have known how Nx runs a job: each project has a `project.json`, a list of named jobs called targets, and `npx nx test ledger-api` reads the server's sheet, finds the job called `test` and starts the tool it names, a `./mvnw` command in the server's folder. Lessons 36 to 38 then ran a job that is on no sheet at all: `lint`, on six projects whose `project.json` files never mention it. This lesson explains where such jobs come from. They are worked out by a **plugin** that reads the files your tools already have. You then point the same mechanism at Maven, with Nx's official but experimental Maven plugin, and read what it works out from Ledger's POMs: lesson 08's modules appear in Nx's project graph, with more than a hundred jobs nobody wrote. Ledger's behaviour does not change, and you will not run any of those new jobs, for a reason lesson 08 already gave you.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "api",
  "builtThrough": "39",
  "figure": "39.1",
  "caption": "This lesson is about how Nx learns what lives inside a folder; its new subject is the server, which Nx has seen as one sealed box since lesson 01.",
  "look": "Look at the crimson box and the three boxes in the MODULES group under it, ledger-contract, ledger-core and ledger-app. The map has always drawn them; Nx, the bar along the bottom, has never seen them. After this lesson it does."
}
```

Figure 39.1 is the workspace map. The crimson box is the server's folder. Lesson 08 split it into modules, and lesson 35 drew a hand-made arrow from it to the contract because Nx could not read a POM. This lesson gives Nx a way to read one.

## A job that is on no job sheet

Lesson 20's picture: Nx is the site office that keeps each project's job sheets and sends the right contractor when you name a project and a job. The job sheet is `project.json`. Here is what the ui library's sheet declares, in short: two targets, `build` and `test`.

Now ask Nx what it knows about the same project. `npx nx show project web-ui --json` prints the project as Nx resolved it (shortened here):

```terminal
$ npx nx show project web-ui --json
… "targets": { "lint": { "executor": "nx:run-commands",
                         "options": { "cwd": "libs/web/ui", "command": "eslint ." },
                         "cache": true,
                         "metadata": { "technologies": ["eslint"], "description": "Runs ESLint on project" } },
               "build": { … }, "test": { … } } …
```

Three targets. The third, `lint`, runs `eslint .` in the library's folder, and is cached. No file you can open in `libs/web/ui` declares it. It came from this entry in `nx.json`, which has been there since the workspace was created:

```json nx.json (the plugins list, at the start of the lesson)
"plugins": [
  { "plugin": "@nx/eslint/plugin", "options": { "targetName": "lint" } }
]
```

## What a plugin is: the surveyor

Picture a surveyor who walks through the building before anyone writes job sheets. In each room the surveyor reads the plans that are already pinned to the wall (the wiring diagram, the plumbing drawing) and writes down which jobs exist there: "this room has wiring, so it can have an electrical inspection". Nobody has to keep a second list of jobs that drifts away from the plans, because the list is worked out from the plans every time.

An **Nx plugin** is that surveyor for one tool. It looks for the files that tool already owns, reads them, and tells Nx which projects and targets exist. A target worked out this way is an **inferred task**. Nx's docs describe the point of it: a plugin "works out which files a task reads and where it writes output. Otherwise you write that configuration yourself and keep it in sync with the tool's own config."

`@nx/eslint/plugin` is the surveyor for ESLint. It looks for ESLint configuration files anywhere in the workspace, and every project at or below one that contains code ESLint can read gets a target called `lint` (the name comes from `targetName` in the entry above). That is why the six TypeScript projects have `lint`, and why `api-contract` (a YAML file) and `ledger-api` (Java) do not.

```diagram
{
  "figure": "39.2",
  "caption": "web-ui's three targets come from two sources: two from the job sheet you can read, and one that a plugin works out from ESLint's own configuration every time Nx draws the graph.",
  "look": "Look at the crimson arrow: it starts at a file that belongs to ESLint, not to Nx. Edit or delete that configuration and the target changes with it, without any Nx file being touched.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Nx" },
    { "role": "infra", "label": "files in the repository" },
    { "role": "frontend", "label": "the project as Nx sees it" }
  ],
  "nodes": [
    { "id": "pj", "label": "libs/web/ui/project.json", "sub": "build, test", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 210, "h": 44 },
    { "id": "esl", "label": "eslint.config.mjs", "sub": "root + libs/web/ui", "role": "infra", "mono": true, "x": 0, "y": 120, "w": 210, "h": 44 },
    { "id": "plugin", "label": "@nx/eslint/plugin", "sub": "listed in nx.json", "role": "build", "mono": true, "x": 0, "y": 230, "w": 210, "h": 44 },
    { "id": "proj", "label": "web-ui", "sub": "lint, build, test", "role": "frontend", "mono": true, "x": 360, "y": 120, "w": 160, "h": 44 }
  ],
  "edges": [
    { "from": "pj", "to": "proj", "label": "declares", "via": [ { "x": 440, "y": 22 } ] },
    { "from": "esl", "to": "plugin", "label": "found and read", "style": "muted" },
    { "from": "plugin", "to": "proj", "label": "infers lint", "style": "accent", "via": [ { "x": 440, "y": 252 } ] }
  ]
}
```

:::keyidea Inferred means worked out from the tool's own files
A plugin reads configuration a tool already needs (an ESLint config, a Vite config, a `pom.xml`) and turns it into Nx projects and targets. Nothing is written into `project.json`, and the result is worked out again whenever Nx recomputes the project graph, so it cannot drift from the tool's file.
:::

:::yourturn Delete the ui library's ESLint config
Commit first. Delete `libs/web/ui/eslint.config.mjs` and run `npx nx show project web-ui --json`. (a) Is `lint` still there? (b) Why? (c) What would make it disappear? Restore with `git checkout -- libs/web/ui/eslint.config.mjs`.
---
(a) Yes. When we ran it, the targets were still `lint`, `build` and `test`, and `npx nx run-many -t lint` still ran on six projects.

(b) The root `eslint.config.mjs` also covers `libs/web/ui`: the plugin adds `lint` to every project at or below a config file, as long as the project has code ESLint reads. That is also how `api-client`, which has no config of its own, has a `lint` target. What the deletion lost were the Angular-specific rules and lesson 36's package check, which lived in the library's own config.

(c) Removing `@nx/eslint/plugin` from `nx.json` (every inferred `lint` would disappear at once), or a project with no code ESLint reads.
:::

That also closes the loose end of lessons 36 and 37, where a lint run with `--fix` filled in each new library's package list. The target was this inferred `lint`, which runs ESLint. The work was done by the rule lesson 38 met in its trap, `@nx/dependency-checks`, which the generator switched on in each library's own ESLint config: it compares the packages the library's code imports with the list in the library's package file, and the fix option lets ESLint write the missing entries in. The list (its field is called peer dependencies) matters only to someone installing the built package; inside the workspace it is a record of what the library uses, kept honest by the rule.

## Three layers, and the job sheet you wrote wins

A target can now come from three places: a plugin, the shared defaults in `nx.json` that lesson 35 used to make every build build its dependencies first (`targetDefaults`), and the project's own `project.json`. When two of them describe the same target, which one counts? The Nx docs fix the order:

:::docs https://nx.dev/docs/features/run-tasks
"Nx merges task configuration from three sources, from lowest to highest precedence: Task configuration inferred by plugins registered in nx.json. targetDefaults in nx.json. The project's own configuration in package.json or project.json."
:::

So the surveyor's list is the bottom layer, the office's house defaults go on top of it, and the job sheet you wrote for a project has the last word. This order matters for the rest of the lesson: when a plugin infers a target with the same name as one you wrote, yours wins. A surveyor can never quietly replace `ledger-api:test`, the target from lesson 20 that lesson 35 made cacheable.

```diagram
{
  "figure": "39.3",
  "caption": "A target's final configuration is merged from three layers, and project.json, the one you wrote, has the last word.",
  "look": "Look at the crimson layer at the bottom: it overrides both layers above it. That is why a plugin cannot silently replace a target you wrote.",
  "type": "stack",
  "width": 520,
  "legend": [ { "role": "build", "label": "Nx configuration" }, { "role": "infra", "label": "your file" } ],
  "layers": [
    { "id": "inf", "label": "1. inferred by plugins", "sub": "@nx/eslint/plugin, later @nx/maven", "role": "build" },
    { "id": "td", "label": "2. targetDefaults in nx.json", "sub": "shared defaults (lesson 35)", "role": "build" },
    { "id": "pj", "label": "3. project.json", "sub": "ledger-api: test = ./mvnw -B -ntp test", "role": "infra", "accent": true }
  ],
  "arrows": [
    { "from": "inf", "to": "td", "label": "overridden by" },
    { "from": "td", "to": "pj", "label": "overridden by" }
  ],
  "side": [
    { "layer": "inf", "text": "lowest precedence" },
    { "layer": "pj", "text": "highest precedence" }
  ]
}
```

## A surveyor for Maven needs a front door

Nx sees the server as one project, `ledger-api`, with five hand-written targets that each run a `./mvnw` command (lessons 20 and 35). It does not see lesson 08's three modules, and lesson 35 had to draw the server's arrow to the contract by hand. A surveyor that can read POMs would change that.

Nx has one: **`@nx/maven`**. Its documentation opens with a warning worth taking at face value:

:::docs https://nx.dev/docs/technologies/java/maven/introduction
"The @nx/maven plugin is currently experimental. Features and APIs may change." … "The plugin infers targets from Maven phases and plugin goals defined in your pom.xml files." … "A root pom.xml at the workspace root is required so the analyzer can resolve the Maven project tree."
:::

"Experimental" means what it says: the plugin works on Ledger, but its behaviour may change between Nx versions, and this lesson shows one place where it does something Ledger must not allow.

Read the last sentence of the quote with lesson 08 in mind. Ledger's POMs start one level down, in `apps/ledger-api`. Maven can only find a family of POMs by starting at one of them and following its module list, so the surveyor needs a POM at the top of the workspace that points down at the server. Ledger needs a front door.

### The front door: an aggregator, not a parent

Lesson 08 drew two arrows between POMs that point in opposite directions (Figure 8.3). **Aggregation** points down: a POM's module list says "when Maven runs here, build these folders too". **Inheritance** points up: a module's `<parent>` block says "my plan builds on that one" (lesson 03). They are independent; a POM can do one without the other.

The new root POM does only the first. Here it is, as the answer key has it before the plugin touches it:

```xml pom.xml (at the workspace root)
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>

  <!--
    Workspace aggregator. It builds nothing itself: its only job is to tell Maven (and the @nx/maven plugin, which
    needs a pom.xml at the workspace root) where the Maven projects of this repository live.
    It is NOT a parent: apps/ledger-api/pom.xml still inherits from spring-boot-starter-parent, not from this file.
  -->
  <groupId>dev.ledger</groupId>
  <artifactId>ledger-workspace</artifactId>
  <version>0.1.0-SNAPSHOT</version>
  <packaging>pom</packaging>
  <name>Ledger workspace (aggregator)</name>

  <modules>
    <module>apps/ledger-api</module>
  </modules>

</project>
```

The opening lines are lesson 03's standard opening of every POM. The coordinates name the file (lesson 02). `<packaging>pom</packaging>` says "this project produces no jar, only a plan", the same line the server's outer POM carries (lesson 03). And the module list has one entry: the server's folder. There is no `<parent>`, so nothing inherits from this file, and `apps/ledger-api/pom.xml` keeps building on Spring Boot's parent exactly as before.

```diagram
{
  "figure": "39.4",
  "caption": "The new root POM adds one downward arrow to lesson 08's family of POMs and no upward one: it aggregates the server but is nobody's parent.",
  "look": "Look at the crimson arrow and at the arrow that is missing: there is no inherit arrow from apps/ledger-api/pom.xml up to the root. Its settings still come from spring-boot-starter-parent.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "POM in this repository" },
    { "role": "infra", "label": "POM from Maven Central" },
    { "line": "primary", "label": "modules: build these too" },
    { "line": "dashed", "label": "parent: inherit from" }
  ],
  "nodes": [
    { "id": "root", "label": "pom.xml", "sub": "ledger-workspace, new", "role": "build", "mono": true, "x": 0, "y": 0, "w": 200, "h": 44 },
    { "id": "boot", "label": "spring-boot-starter-parent", "sub": "4.1.2", "role": "infra", "mono": true, "x": 280, "y": 0, "w": 240, "h": 44 },
    { "id": "api", "label": "apps/ledger-api/pom.xml", "sub": "Ledger API (parent)", "role": "build", "mono": true, "x": 140, "y": 120, "w": 240, "h": 44 },
    { "id": "contract", "label": "ledger-contract", "role": "build", "mono": true, "x": 0, "y": 250, "w": 150, "h": 40 },
    { "id": "core", "label": "ledger-core", "role": "build", "mono": true, "x": 185, "y": 250, "w": 150, "h": 40 },
    { "id": "app", "label": "ledger-app", "role": "build", "mono": true, "x": 370, "y": 250, "w": 150, "h": 40 }
  ],
  "edges": [
    { "from": "root", "to": "api", "label": "module", "style": "accent" },
    { "from": "api", "to": "boot", "label": "parent", "style": "dashed" },
    { "from": "api", "to": "contract" },
    { "from": "api", "to": "core" },
    { "from": "api", "to": "app" }
  ],
  "notes": [ { "x": 0, "y": 305, "w": 520, "text": "Each module also names apps/ledger-api/pom.xml as its parent (lesson 08); not drawn." } ]
}
```

:::worked The reactor seen from the front door
Run plain Maven from the workspace root: `mvn -B -ntp validate` (the system-wide Maven, with the two quieting flags you know from lesson 20's job sheets). How many projects are in the reactor, and in what order?

**Solution.** Apply lesson 08's rule: the reactor builds the sections in the order they lean on each other. The root aggregates the server, which aggregates three modules: five projects. Each module leans on its parent, `ledger-app` leans on core and contract, and nothing leans on the root.

| Position | Project | Why there |
|---|---|---|
| 1 | Ledger API (parent) `[pom]` | the three modules build on it |
| 2–3 | Ledger Contract, Ledger Core `[jar]` | lean only on the parent |
| 4 | Ledger App `[jar]` | leans on core and contract |
| 5 | Ledger workspace (aggregator) `[pom]` | leans on nothing, and nothing leans on it; Maven put it last |

When we ran it, Maven printed `Reactor Build Order:` with exactly those five, and `BUILD SUCCESS`. Row 5 is the one to look at: aggregation brought the root into the run, but it created no ordering arrow. Keep that in mind for the graph below.
:::

:::yourturn Does the root reach ledger-core's versions?
Someone adds a `<dependencyManagement>` block to the new root `pom.xml` that pins `commons-lang3` to an older edition. (a) Does lesson 09's dependency tree for `ledger-core` change? (b) Why does this lesson's check forbid dependencies in the root POM anyway?
---
(a) No. Managed versions travel down `<parent>` arrows only (lesson 09, "The list behind the parent: a BOM"), and `apps/ledger-api/pom.xml` inherits from `spring-boot-starter-parent`, not from the root. The root's block would govern only the root, which has no dependencies.

(b) Because it would mislead: a reader would see a version pin that changes nothing. Ledger's versions live in `apps/ledger-api/pom.xml` and in Spring Boot's list (lesson 09); the front door stays a list of folders.
:::

## The surveyor turns POMs into projects

`@nx/maven` has been in the workspace's `package.json` since lesson 01, so registering it is one command, which the course's answer key ran:

```terminal
$ npx nx add @nx/maven
Installing @nx/maven@24.0.5...
Initializing @nx/maven...
 NX  Generating @nx/maven:init
Added nx-maven-analyzer plugin to root pom.xml
Added @nx/maven to plugins array in nx.json
UPDATE pom.xml
UPDATE nx.json
 NX   Package @nx/maven added successfully.
```

It made two edits. The root POM gained a `<build>` block naming one Maven plugin, `dev.nx.maven:nx-maven-plugin`: the analyzer, a small program that runs inside Maven and reports the project tree to Nx. Maven downloads it from Maven Central onto your shelf, `~/.m2/repository/dev/nx/`, the first time Nx draws the graph. And `nx.json` gained the plain string `"@nx/maven"` in its plugin list, which the task turns into an entry with one option; the section "The prefix is what keeps it harmless" explains why.

Now ask Nx for its projects, before and after, as we ran it:

```terminal
before: ["web-feature-accounts","web-feature-auth","web-data-access","api-contract","api-client","ledger-api","ledger-web","web-ui"]
after:  ["dev.ledger:ledger-contract","dev.ledger:ledger-core","dev.ledger:ledger-app", …the same eight…, "dev.ledger:ledger-workspace"]
```

Eight projects became twelve. Three are lesson 08's modules and the fourth is the front door, each named by its Maven group and artifact, the first two parts of its coordinates (lesson 02). The server's own POM did not become a thirteenth: its folder already holds `ledger-api`'s `project.json`, so Nx merged the two descriptions into one project. That project now carries the plugin's labels next to lesson 38's: `maven:dev.ledger`, `maven:pom`, `type:api`, `scope:api`. The plugin labels every Maven project with its group and its packaging. Lesson 38's check reports the four purely inferred projects without grading their tags: they have no `project.json` and no TypeScript for the boundary rule to read.

## The graph reads `<parent>` and `<dependency>`, not `<modules>`

Here is the server's half of the new project graph, from `npx nx graph --file=graph.json`:

```terminal
dev.ledger:ledger-app      → dev.ledger:ledger-core, dev.ledger:ledger-contract, ledger-api
dev.ledger:ledger-core     → ledger-api
dev.ledger:ledger-contract → ledger-api
ledger-api                 → api-contract (implicit)
dev.ledger:ledger-workspace  (no arrows)
```

```diagram
{
  "figure": "39.5",
  "caption": "Before the plugin, Nx saw the server as one box; after it, lesson 08's modules appear inside the graph, with arrows from each module to its parent and between modules.",
  "look": "Look at the front door in (b): it is in the graph and connected to nothing. And look at the dashed arrow to the contract: it is still lesson 35's hand-drawn arrow, because the plugin did not find that link in any POM.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "Maven project" },
    { "role": "build", "label": "OpenAPI contract" },
    { "line": "primary", "label": "dependency" },
    { "line": "muted", "label": "parent" },
    { "line": "dashed", "label": "drawn by hand (lesson 35)" }
  ],
  "panels": [
    { "title": "(a) lesson 38: one project, five hand-written targets", "spec": { "type": "boxes",
      "nodes": [
        { "id": "api", "label": "ledger-api", "sub": "build validate test serve clean", "role": "backend", "mono": true, "x": 100, "y": 10, "w": 230, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "build", "mono": true, "x": 400, "y": 10, "w": 120, "h": 44 }
      ],
      "edges": [ { "from": "api", "to": "contract", "style": "dashed" } ]
    } },
    { "title": "(b) lesson 39: the reactor, inferred from four POMs", "spec": { "type": "boxes",
      "nodes": [
        { "id": "ws", "label": "dev.ledger:ledger-workspace", "sub": "front door", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "5 written + 54 mvn-*", "role": "backend", "mono": true, "x": 100, "y": 100, "w": 230, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "build", "mono": true, "x": 400, "y": 100, "w": 120, "h": 44 },
        { "id": "lc", "label": "ledger-contract", "role": "backend", "mono": true, "x": 0, "y": 220, "w": 140, "h": 40 },
        { "id": "core", "label": "ledger-core", "role": "backend", "mono": true, "x": 190, "y": 220, "w": 140, "h": 40 },
        { "id": "app", "label": "ledger-app", "sub": "105 mvn-* targets", "role": "backend", "mono": true, "x": 100, "y": 320, "w": 230, "h": 44, "accent": true }
      ],
      "edges": [
        { "from": "api", "to": "contract", "style": "dashed" },
        { "from": "lc", "to": "api", "style": "muted" },
        { "from": "core", "to": "api", "style": "muted" },
        { "from": "app", "to": "lc" },
        { "from": "app", "to": "core" },
        { "from": "app", "to": "api", "style": "muted", "via": [ { "x": 165, "y": 300 }, { "x": 165, "y": 165 } ] }
      ],
      "notes": [ { "x": 250, "y": 10, "w": 270, "text": "The three module names carry the dev.ledger: prefix." } ]
    } }
  ]
}
```

:::worked Which POM line made which arrow?
For each arrow in the listing, find the POM element it came from. Then explain why the front door has none.

**Solution.** Read each module's POM as in lessons 08 and 09.

| Arrow | Where it comes from | Lesson |
|---|---|---|
| `ledger-app → ledger-core` | a `<dependency>` on `dev.ledger:ledger-core` in `ledger-app/pom.xml` | 08 |
| `ledger-app → ledger-contract` | a `<dependency>` on `dev.ledger:ledger-contract` | 28 |
| `ledger-core → ledger-api` (and the other two) | the `<parent>` block in each module | 08 |
| `ledger-api → api-contract` | `implicitDependencies` in `project.json`, not a POM | 35 |
| front door: none | a module list is not a dependency in either direction | 08 |

An Nx arrow means "needs that one first". A module needs its parent's plan, and `ledger-app` needs `ledger-core`'s classes. An aggregator needs nothing from the folders it lists and gives them nothing; it only lists them. That is row 5 of the reactor table, in graph form.
:::

The new projects have one side effect that is easy to miss. Nx gives each file to the project whose folder holds it most closely, so every Java file now belongs to one of the modules, not to `ledger-api`, and the table above has no arrow from a module to `ledger-api`. Lesson 35's affected command follows arrows to the projects that depend on a change, so a change to `TransferService` no longer selects the server's `test` target. We asked Nx for the affected projects of that one file: before this lesson the answer was `ledger-api`; after it, only the two modules, neither of which has a target called `test`. The cache is not fooled, because the inputs of `ledger-api`'s `test` target still cover every source file of the server; only the choice of what to run is blind. Lesson 51 measures this and repairs it with one `implicitDependencies` line.

## Every phase becomes a job, and the chain runs through install

Now look inside one of the new projects. `npx nx show project dev.ledger:ledger-app --json` lists **105 targets**, every one of them run by the same executor, `@nx/maven:maven`. Lesson 20 called the executor the tool that does a target's job; this one starts Maven with a phase or a goal. The 105 are, roughly:

- one target per lifecycle phase, from `mvn-validate` through `mvn-compile`, `mvn-test` and `mvn-package` to `mvn-install` and `mvn-deploy` (lesson 02's phases, plus the ones lesson 03 named);
- one per plugin goal booked in the plan, such as `mvn-surefire:test@default-test` or `mvn-spring-boot:run` (lesson 03's bookings);
- variants meant for build servers, and one target per test class.

You will not memorise any of these names; `nx show project … --json` lists them when you need one. The thing to own is how they are chained. Here is the inferred `mvn-test`, shortened:

```json dev.ledger:ledger-app, target mvn-test (excerpt)
"mvn-test": {
  "executor": "@nx/maven:maven",
  "options": { "phase": "test", "goals": ["surefire:test@default-test"], "project": "dev.ledger:ledger-app" },
  "cache": true,
  "dependsOn": [
    { "target": "mvn-install", "dependencies": true, "params": "forward" },
    { "target": "mvn-process-test-classes", "params": "forward" }
  ]
}
```

`dependsOn` is lesson 35's "tasks wait for the tasks they need". Read its first entry in plain words: before testing `ledger-app`, run **`mvn-install`** in every project `ledger-app` depends on. Lesson 02's lifecycle ran every earlier phase inside one Maven run when you asked for `test`. The plugin cuts the lifecycle into one Nx task per phase and per project, and joins the projects through `install`.

Compare that with the job sheet you have run since lesson 20. `ledger-api:test` is one task: one `./mvnw -B -ntp test` in the server's folder, which builds the whole reactor in a single Maven run.

:::tryit Plan the task graph without running it
In `practice/` after the task, run `npx nx run dev.ledger:ledger-app:mvn-test --graph=tasks.json`, then count the planned tasks with `node -p "Object.keys(require('./tasks.json').tasks.tasks).length"`. Do the same for `npx nx run ledger-api:test --graph=tasks.json`. Delete `tasks.json` afterwards.

**Predict first.** How many tasks does each plan contain, and how many tasks in the first plan install something?

**Where to look.** The two counts, and the task names that contain `install`. When we ran it: 81 tasks against 1, and three installs, `ledger-api:mvn-install`, `dev.ledger:ledger-contract:mvn-install` and `dev.ledger:ledger-core:mvn-install`. The `--graph=<file>` option writes the plan and runs nothing, so your shelf is untouched: `find ~/.m2/repository/dev/ledger -name '*.jar' -o -name '*.pom'` prints nothing. (The folder may exist with Maven's bookkeeping files only; the check accepts that.)
:::

:::worked Counting the 81 tasks
Why 81? Count the phases each project must pass through.

**Solution.** The lifecycle from `validate` to `install` has 22 phases. Each project `ledger-app` depends on must go all the way to `install`; `ledger-app` itself only up to `test`.

| Project | Phases planned | Tasks |
|---|---|---|
| `ledger-api` (parent POM) | validate … install | 22 |
| `ledger-contract` | validate … install | 22 |
| `ledger-core` | validate … install | 22 |
| `ledger-app` | validate … test | 15 |
| total | | 81 |

The course's builder ran it once, on a throwaway copy: `Successfully ran target mvn-test for project dev.ledger:ledger-app and 80 tasks it depends on`, 28.0 s, `Tests run: 73, Failures: 0`. The tests are the same tests your one-task `nx test ledger-api` runs. What differs is what the 80 other tasks leave behind.
:::

## Why this lesson reads the jobs instead of running them

Lesson 08 showed you where Maven looks for a sibling module (Figure 8.6): first among the projects of the current run, then on your shelf, `~/.m2/repository`, then in Maven Central. It ended with a trap, "A passing -pl build is not proof": once a copy of `ledger-core` sits on your shelf, `./mvnw -pl ledger-app test` without `-am` finds it there and silently tests the app against that copy, which may be days old.

The builder's one run of `mvn-test` left exactly such copies behind: the parent POM and the jars of `ledger-contract` and `ledger-core`, in `~/.m2/repository/dev/ledger/`. The inferred chain does not keep siblings inside one run; it passes them from task to task through the shelf, which is what `install` means. Lesson 10's lab also relies on that folder holding no Ledger jar. So this lesson reads the plugin's work and runs none of it.

```diagram
{
  "figure": "39.6",
  "caption": "Your written target finds ledger-core inside one Maven run; the inferred chain finds it on the shelf, where the copy outlives the run.",
  "look": "Look at where ledger-app's arrow ends on each side: at fresh classes in target/ on the left, at an installed jar on the right. The jar is still there tomorrow, after you have changed ledger-core.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "backend", "label": "Maven module" }, { "role": "infra", "label": "where ledger-core is found" } ],
  "left": { "title": "nx test ledger-api (1 task)", "spec": { "type": "stack",
    "layers": [
      { "id": "a", "label": "./mvnw -B -ntp test", "role": "backend", "mono": true },
      { "id": "b", "label": "ledger-app", "role": "backend", "mono": true },
      { "id": "c", "label": "ledger-core/target/classes", "sub": "this run", "role": "infra", "mono": true, "accent": true }
    ],
    "arrows": [ { "from": "a", "to": "b", "label": "one run" }, { "from": "b", "to": "c", "label": "sibling" } ]
  } },
  "right": { "title": "…:mvn-test (81 tasks)", "spec": { "type": "stack",
    "layers": [
      { "id": "a", "label": "mvn-install ×3", "role": "backend", "mono": true },
      { "id": "b", "label": "ledger-app", "role": "backend", "mono": true },
      { "id": "c", "label": "~/.m2/…/ledger-core.jar", "sub": "outlives the run", "role": "infra", "mono": true, "accent": true }
    ],
    "arrows": [ { "from": "a", "to": "b", "label": "separate runs" }, { "from": "b", "to": "c", "label": "installed copy" } ]
  } },
  "verdict": "Same tests, same result today; only the right side changes what -pl does tomorrow."
}
```

:::keyidea Inside one run, or through the shelf
Maven uses a sibling module's current code only when that module is built in the same run (lesson 08). The plugin's phase targets split the build into separate runs and pass siblings through `~/.m2` with `install`. That design suits a build server that starts from an empty machine every time; on your machine it leaves stale copies that later `-pl` builds silently use. Ledger keeps running its written targets.
:::

:::trap An extra argument after `--` is not a safety net
The builder tried to send the installs elsewhere by adding `-- -Dmaven.repo.local=<scratch folder>` to the run. The scratch folder stayed empty and the jars landed on the shelf anyway: the argument did not reach the install steps. If you ever do run an inferred phase target, delete `~/.m2/repository/dev/ledger` afterwards; this lesson's check fails until you do.
:::

## The prefix is what keeps it harmless

The task turns the plugin's entry in `nx.json` from a plain string into this:

```json nx.json (the new plugin entry)
{ "plugin": "@nx/maven", "options": { "targetNamePrefix": "mvn-" } }
```

The documentation describes the option as a way to "Prefix all inferred Maven targets to avoid name collisions in polyglot workspaces". In Ledger it does more than avoid a clash. Without the prefix, the inferred targets take the bare phase names, so the three modules get targets literally called `test`. The builder tried it: `ledger-api` kept its own `test`, `validate`, `build` and `clean` (your job sheet wins, Figure 39.3), but the modules' new `test` targets joined every command that asks for `test` by name.

That matters because `npx nx run-many -t test` and lesson 35's `affected -t test` select **every project that has a target of that name**, inferred or written. The course's web-test command, `npx nx run-many -t test --exclude=ledger-api`, would then also run `dev.ledger:ledger-app:test`, with its 80-task chain and three installs behind it.

```diagram
{
  "figure": "39.7",
  "caption": "With the prefix, the course's run-many -t test selects only web projects; without it, the same command also selects a Maven module's inferred test, which installs.",
  "look": "Look at panel (b): the command is unchanged and only a target name differs, yet ledger-app joins the run with its install chain behind it.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "build", "label": "command" }, { "role": "frontend", "label": "web project" }, { "role": "backend", "label": "Maven module" }, { "box": "dashed", "label": "not selected" } ],
  "panels": [
    { "title": "(a) targetNamePrefix \"mvn-\"", "spec": { "type": "boxes",
      "nodes": [
        { "id": "cmd", "label": "nx run-many -t test --exclude=ledger-api", "role": "build", "mono": true, "x": 0, "y": 0, "w": 520, "h": 36 },
        { "id": "web", "label": "5 web projects", "sub": "test", "role": "frontend", "mono": true, "x": 40, "y": 90, "w": 180, "h": 44 },
        { "id": "app", "label": "dev.ledger:ledger-app", "sub": "mvn-test", "role": "backend", "mono": true, "dashed": true, "x": 300, "y": 90, "w": 200, "h": 44 }
      ],
      "edges": [ { "from": "cmd", "to": "web", "label": "selects", "style": "accent" } ]
    } },
    { "title": "(b) no prefix", "spec": { "type": "boxes",
      "nodes": [
        { "id": "cmd", "label": "nx run-many -t test --exclude=ledger-api", "role": "build", "mono": true, "x": 0, "y": 0, "w": 520, "h": 36 },
        { "id": "web", "label": "5 web projects", "sub": "test", "role": "frontend", "mono": true, "x": 40, "y": 90, "w": 180, "h": 44 },
        { "id": "app", "label": "dev.ledger:ledger-app", "sub": "test → install ×3", "role": "backend", "mono": true, "x": 300, "y": 90, "w": 200, "h": 44 }
      ],
      "edges": [
        { "from": "cmd", "to": "web", "label": "selects" },
        { "from": "cmd", "to": "app", "label": "selects too", "style": "accent" }
      ]
    } }
  ]
}
```

:::trap An inferred target is not a harmless extra
A target that a plugin worked out is selected by name exactly like one you wrote. Before you add a plugin, ask which of its target names your existing commands already use. In Ledger the prefix is what keeps the course's own test command from writing to your shelf.
:::

Two more costs, both small. The plugin chooses which Maven to run by looking for `mvnd` (a faster, long-running Maven, if you installed one), then a wrapper at the workspace root, then the Maven installed on your machine. Ledger's wrapper, lesson 03's note stapled to the plan naming the exact contractor, lives in `apps/ledger-api`, not at the root, so the analyzer uses whatever Maven is installed system-wide (3.9.15 on the machine that built the course). And the analyzer runs whenever Nx recomputes the graph: after clearing Nx's cache with `nx reset`, `npx nx show projects` took a median of 2.4 s with the plugin against 1.8 s without it.

:::yourturn Which Maven does what?
After this lesson, which Maven runs (a) `npx nx test ledger-api`, (b) the analyzer behind `npx nx show projects`, (c) `mvn -B -ntp validate` typed at the workspace root? (d) On a teammate's laptop with no Maven installed system-wide, which of the three still works?
---
(a) The wrapper. The target runs `./mvnw -B -ntp test` in `apps/ledger-api`, so it uses the version the wrapper pins (lesson 03).

(b) The system-wide `mvn`, because there is no wrapper at the workspace root.

(c) The system-wide `mvn` too, since that is what you typed.

(d) Only (a). (b) presumably fails, and every Nx command with it, because the graph cannot be computed; we did not test a machine without Maven, so treat that as unverified. A wrapper at the workspace root would change (b).
:::

What the plugin gives Ledger is visibility: lesson 08's reactor in the same graph as the Angular libraries, with arrows that Nx found by itself. Ledger keeps the plugin registered (lessons 40 onward run with it) and keeps running its written targets. The Maven page itself says the plugin is optional: "You can use Maven with Nx without the plugin and still get task caching, task orchestration, and the project graph."

:::tryit With your assistant: "just run the Maven target"
**Predict first.** Ask your assistant, in `practice/`, how to run `ledger-app`'s tests through Nx now that the Maven plugin is registered. Before reading the answer, decide which command you would accept.

**Where to look.** A good answer gives `npx nx test ledger-api`, the target you wrote, or `./mvnw -pl ledger-app -am test` in the server's folder (lesson 08). An answer that suggests `npx nx run dev.ledger:ledger-app:mvn-test` should make you ask what that installs; if you ran it anyway, `rm -rf ~/.m2/repository/dev/ledger` puts your shelf back.
:::

## Your task

:::recipe Give Maven a front door, register the plugin, and read what it infers
Work in `practice/` from the IDE terminal (lesson 00). Every command runs in `practice/` itself.

1. Start the lesson: Build tab → Task → **Start lesson** (this lesson adds no files). See the start: `npx nx show projects` lists 8 projects, and `npx nx show project web-ui --json` shows a `lint` target that `libs/web/ui/project.json` does not declare.

2. Create the front door: a new file `pom.xml` at the top of `practice/` with the listing under "The front door: an aggregator, not a parent". Do not touch `apps/ledger-api/pom.xml`.

3. Optional: run `mvn -B -ntp validate` (needs a system-wide Maven) and compare the reactor order with the Worked example.

4. Register the plugin: `npx nx add @nx/maven`. It adds the analyzer to the root POM and `"@nx/maven"` to `nx.json`; the first Nx command afterwards downloads the analyzer from Maven Central.

5. Prefix the inferred targets: in `nx.json`, replace the string `"@nx/maven"` in the plugins list with the entry under "The prefix is what keeps it harmless". Keep the `@nx/eslint/plugin` entry above it.

6. Read what was inferred: `npx nx show projects` (12 projects), `npx nx show project dev.ledger:ledger-app --json` (look for `mvn-test` and its executor `@nx/maven:maven`), and `npx nx show project ledger-api --json` (your five targets, unchanged, next to `mvn-*` ones).

7. Do not run any `mvn-*` target. If you did, run `rm -rf ~/.m2/repository/dev/ledger`.

8. Press **Check my work** (from a terminal in the course folder: `npm run check -- 39`). The checks read the root POM and the plugin entry, look for the inferred Maven projects and targets, make sure your written `ledger-api` targets still win and still hit the cache, confirm that nothing of Ledger's was installed on your shelf, and rerun lint and the web tests.
:::

## Takeaways

1. A plugin is a surveyor: it reads files a tool already owns (an ESLint config, a POM) and infers projects and targets from them; inferred configuration is the lowest layer, below `targetDefaults` and `project.json`, so the job sheets you wrote keep winning.
2. `@nx/maven` (experimental) needs an aggregator POM at the workspace root and brings lesson 08's modules into the project graph: `<parent>` and `<dependency>` become arrows, a module list does not.
3. Its phase targets pass sibling modules through `~/.m2` with `install`, which breaks lesson 08's rule of keeping siblings inside one run; keep the `mvn-` prefix, read the inferred targets, and run your written `./mvnw` targets.

## Suggested reading

- [Nx — Nx plugins](https://nx.dev/docs/features/nx-plugins): what a plugin infers, with a before-and-after example, and how `nx add` registers one.
- [Nx — Run tasks](https://nx.dev/docs/features/run-tasks): the three sources of task configuration and their order, quoted above.
- [Nx — Nx with Maven](https://nx.dev/docs/technologies/java/maven/introduction): the experimental warning, the root-POM requirement and the plugin's options; read it again before relying on the plugin in a real project.
- [Maven — Inheritance vs aggregation](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-inheritance-vs-project-aggregation): lesson 08's two arrows, which this lesson's graph makes visible.
