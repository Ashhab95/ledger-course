---
id: "36"
slug: "36-nx-plugins-inferred-tasks"
title: "Plugins and inferred tasks (incl. the experimental @nx/maven)"
phase: 6
minutes: 80
concepts:
  - { name: "Nx — Nx plugins", url: "https://nx.dev/docs/features/nx-plugins" }
  - { name: "Nx — Run tasks: inferred tasks and the configuration layers", url: "https://nx.dev/docs/features/run-tasks#inferred-tasks" }
  - { name: "Nx — Reducing configuration boilerplate", url: "https://nx.dev/docs/getting-started/tutorials/reducing-configuration-boilerplate" }
  - { name: "Nx — Nx with Maven (experimental @nx/maven)", url: "https://nx.dev/docs/technologies/java/maven/introduction" }
  - { name: "Nx — @nx/maven executors", url: "https://nx.dev/docs/technologies/java/maven/executors" }
  - { name: "Maven — Project aggregation vs inheritance", url: "https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-aggregation" }
files:
  - "pom.xml"
  - "nx.json"
prereqs: ["35", "32", "07", "43"]
figures: 7
---

:::questions
1. **105 targets nobody wrote.** After one new 29-line `pom.xml` at the workspace root and one entry in `nx.json`, `npx nx show projects` lists 12 projects instead of 8, and `dev.ledger:ledger-app` has 105 targets. No file in the repository names a single one of them. Where do they come from?
2. **One task, or eighty-one.** `npx nx run ledger-api:test --graph=tasks.json` plans 1 task. `npx nx run dev.ledger:ledger-app:mvn-test --graph=tasks.json` plans 81, and three of them are called `mvn-install`. What would running the second one leave in `~/.m2`, and why did lessons 07 and 43 warn you about exactly that?
3. **The parent is an edge; the aggregator is an island.** In the new graph `dev.ledger:ledger-core → ledger-api` is an edge, yet the new root POM, whose `<modules>` lists `apps/ledger-api`, has no edges at all. Why does Nx draw one Maven relationship and not the other?

*Write a guess down. The first answer is a program that reads your tools' own files; the second, one Maven phase you have never run on purpose; the third, the two arrows of Figure 1.6 in lesson 01.*
:::

Since lesson 01, Nx has known the backend as one project, `ledger-api`, whose five hand-written targets each run a `./mvnw` command (Figure 1.8 in lesson 01; lesson 32 made three cacheable). Nx sees nothing inside: not lesson 07's modules, not lesson 08's dependency tree. Yet lesson 35 ran `lint` on six projects whose `project.json` files never mention it. This lesson explains where that target comes from, a **plugin** that infers tasks, and points the same mechanism at Maven with the official but **experimental** `@nx/maven`, which needs a root aggregator POM. Ledger's behaviour does not change; its project graph gains the Maven reactor. The honest outcome: you add the plugin, read what it infers, and keep running your own targets, for a reason lessons 07 and 43 already gave you.

## A target that no project.json declares

`libs/web/ui/project.json` declares two targets, `build` and `test`. Ask Nx for the resolved project:

```text
$ npx nx show project web-ui --json
… "targets": { "lint": { "executor": "nx:run-commands",
                         "options": { "cwd": "libs/web/ui", "command": "eslint ." },
                         "cache": true,
                         "inputs": ["default", "^default", "{workspaceRoot}/eslint.config.mjs",
                                    "{workspaceRoot}/libs/web/ui/eslint.config.mjs", …,
                                    { "externalDependencies": ["eslint"] }],
                         "metadata": { "technologies": ["eslint"], "description": "Runs ESLint on project" } },
               "build": { … }, "test": { … } } …
```

(Without `--json`, an interactive terminal opens the project view in a browser.) The `lint` target came from a plugin listed in `nx.json` since the workspace was created:

```json
"plugins": [
  { "plugin": "@nx/eslint/plugin", "options": { "targetName": "lint" } }
]
```

An **Nx plugin** is a package that teaches Nx about one tool: it reads files the tool already owns and returns projects and targets; a target produced that way is an **inferred task**. `@nx/eslint/plugin` finds ESLint configuration files (`**/eslint.config.*`), and every project at or below one that contains lintable files gets a target named by `targetName`, running `eslint .` in the project folder with inputs derived from the configs (Figure 36.1). So `api-contract` (YAML) and `ledger-api` (Java) have no `lint`; the six TypeScript projects do.

```diagram
{
  "figure": "36.1",
  "caption": "web-ui's three targets come from two sources: two from the project.json you can read, and one that a plugin derives from the ESLint configuration on every graph computation.",
  "look": "Look at the crimson arrow: it starts at a file that belongs to ESLint, not to Nx. Edit or delete that configuration and the target changes with it; no Nx file has to be touched.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Nx" },
    { "role": "infra", "label": "files in the repository" },
    { "role": "frontend", "label": "resolved project" }
  ],
  "nodes": [
    { "id": "pj", "label": "libs/web/ui/project.json", "sub": "build, test", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 210, "h": 44 },
    { "id": "esl", "label": "eslint.config.mjs", "sub": "root + libs/web/ui", "role": "infra", "mono": true, "x": 0, "y": 120, "w": 210, "h": 44 },
    { "id": "plugin", "label": "@nx/eslint/plugin", "sub": "registered in nx.json", "role": "build", "mono": true, "x": 0, "y": 230, "w": 210, "h": 44 },
    { "id": "proj", "label": "web-ui", "sub": "lint, build, test", "role": "frontend", "mono": true, "x": 360, "y": 120, "w": 160, "h": 44 }
  ],
  "edges": [
    { "from": "pj", "to": "proj", "label": "declares", "via": [ { "x": 440, "y": 22 } ] },
    { "from": "esl", "to": "plugin", "label": "found by glob", "style": "muted" },
    { "from": "plugin", "to": "proj", "label": "infers lint", "style": "accent", "via": [ { "x": 440, "y": 252 } ] }
  ]
}
```

:::keyidea Inferred means derived from the tool's own file
A plugin reads configuration that a tool already needs (an ESLint config, a `vite.config.ts`, a `pom.xml`) and turns it into Nx targets, recomputed whenever the project graph is. Nothing is written into `project.json`. A clerk who reads the branch's existing ledgers to draw up the duty roster saves you writing a second roster that drifts from the first.
:::

:::yourturn Delete the lint config
Commit first. Delete `libs/web/ui/eslint.config.mjs` and run `npx nx show project web-ui --json`. (a) Is `lint` still listed? (b) Why? (c) What would remove it? Restore with `git checkout -- libs/web/ui/eslint.config.mjs`.

---

(a) Yes; when we ran it the targets were still `lint build test`, and `npx nx run-many -t lint` still ran on 6 projects. (b) The root `eslint.config.mjs` also covers `libs/web/ui`: the plugin adds `lint` to every project at or below a config file that has lintable files, which is how `api-client`, with no config of its own, got one in lesson 35. Only the Angular-specific rules (`flat/angular`, `@nx/dependency-checks`) were lost. (c) Removing `@nx/eslint/plugin` from `nx.json` (every inferred `lint` disappears), or leaving the project without lintable files.
:::

## Three layers, and the file you wrote wins

A target can now come from three places. The docs fix the order:

:::docs https://nx.dev/docs/features/run-tasks#inferred-tasks
"Nx merges task configuration from three sources, from lowest to highest precedence: Task configuration inferred by plugins registered in nx.json. targetDefaults in nx.json. The project's own configuration in package.json or project.json."
:::

Lesson 32 used the middle layer (`targetDefaults.build.dependsOn = ["^build"]`), lesson 17 the top one. When a plugin infers a target with the same name as one in `project.json`, the `project.json` values override it (Figure 36.2).

```diagram
{
  "figure": "36.2",
  "caption": "A target's final configuration is merged from three layers, and project.json, the one you wrote, has the last word.",
  "look": "Look at the crimson layer at the bottom: it overrides both layers above it. That is why a plugin can never silently replace `ledger-api:test`, which you wrote in lesson 01 and made cacheable in lesson 32.",
  "type": "stack",
  "width": 520,
  "legend": [ { "role": "build", "label": "Nx configuration" }, { "role": "infra", "label": "your file" } ],
  "layers": [
    { "id": "inf", "label": "1. inferred by plugins", "sub": "@nx/eslint/plugin, @nx/maven", "role": "build" },
    { "id": "td", "label": "2. targetDefaults in nx.json", "sub": "by target name or executor (lesson 32)", "role": "build" },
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

## Maven needs a root to stand on

`@nx/maven` does for `pom.xml` what `@nx/eslint/plugin` does for ESLint configs. Its page opens with "The @nx/maven plugin is currently experimental. Features and APIs may change." It requires Java ≥ 17, Maven ≥ 3.6.0, and one file Ledger lacks: "A root pom.xml at the workspace root is required so the analyzer can resolve the Maven project tree." Ledger's POMs start one level down, in `apps/ledger-api`. The new root `pom.xml`:

```xml
<project xmlns="http://maven.apache.org/POM/4.0.0" …>
  <modelVersion>4.0.0</modelVersion>
  <!-- Workspace aggregator. It builds nothing itself … It is NOT a parent:
       apps/ledger-api/pom.xml still inherits from spring-boot-starter-parent, not from this file. -->
  <groupId>dev.ledger</groupId>
  <artifactId>ledger-workspace</artifactId>
  <version>0.1.0-SNAPSHOT</version>
  <packaging>pom</packaging>                    <!-- required for any POM with <modules> -->
  <name>Ledger workspace (aggregator)</name>

  <modules>
    <module>apps/ledger-api</module>           <!-- a directory, relative to this file -->
  </modules>
</project>
```

This is lesson 01's **aggregation** without **inheritance**: nothing names the root as its `<parent>`.

:::docs https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-aggregation
"Project Aggregation is similar to Project Inheritance. But instead of specifying the parent POM from the module, it specifies the modules from the parent POM. By doing so, the parent project now knows its modules, and if a Maven command is invoked against the parent project, that Maven command will then be executed to the parent's modules as well."
:::

```diagram
{
  "figure": "36.3",
  "caption": "The new root POM adds one downward arrow to lesson 07's POM family and no upward one: it aggregates apps/ledger-api but is nobody's parent.",
  "look": "Look at the crimson arrow and the arrow that is missing: there is no inherit arrow from `apps/ledger-api/pom.xml` up to the root. Its settings still come from `spring-boot-starter-parent`, exactly as in lesson 01.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "POM in this repository" },
    { "role": "infra", "label": "POM from Maven Central" },
    { "line": "primary", "label": "<modules>: build too" },
    { "line": "dashed", "label": "<parent>: inherit" }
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
    { "from": "root", "to": "api", "label": "<module>", "mono": true, "style": "accent" },
    { "from": "api", "to": "boot", "label": "<parent>", "mono": true, "style": "dashed" },
    { "from": "api", "to": "contract" },
    { "from": "api", "to": "core" },
    { "from": "api", "to": "app" }
  ],
  "notes": [ { "x": 0, "y": 305, "w": 520, "text": "Each module also names apps/ledger-api/pom.xml as its <parent> (lesson 07); not drawn." } ]
}
```

:::worked The reactor seen from the root
Run plain Maven from the workspace root: `mvn -B -ntp validate`. How many projects are in the reactor, and in what order?

**Solution.** Apply lesson 07's rules. The root aggregates `apps/ledger-api`, which aggregates three modules: five projects. Modules depend on their parent; `ledger-app` depends on core and contract; the root depends on nothing and nothing depends on it.

| Position | Project | Why there |
|---|---|---|
| 1 | Ledger API (parent) `[pom]` | parent of the three modules |
| 2–3 | Ledger Contract, Ledger Core `[jar]` | depend only on the parent |
| 4 | Ledger App `[jar]` | depends on core and contract |
| 5 | Ledger workspace (aggregator) `[pom]` | no edge places it; Maven put it last |

When we ran it: `Reactor Build Order:` exactly those five, each `SUCCESS`, then `BUILD SUCCESS`. Look at row 5: aggregation adds the root to the run but creates no ordering edge, which is the third opening question in Maven's own words.
:::

:::yourturn Does the root's dependencyManagement reach ledger-core?
Suppose someone adds a `<dependencyManagement>` block to the root `pom.xml` that pins `commons-lang3` to an older version. (a) Does lesson 08's `dependency:tree` for `ledger-core` change? (b) Why does this lesson's check forbid dependencies in the root POM anyway?

---

(a) No. Managed versions travel down `<parent>` links only, and `apps/ledger-api/pom.xml` inherits from `spring-boot-starter-parent`, not from the root. The root's block would govern only the root itself, which has no dependencies. This is lesson 01's rule: inheritance points up, aggregation points down, and the two are independent. (b) Because it misleads: a reader sees a version pin that has no effect. Ledger's versions live in `apps/ledger-api/pom.xml` and in Boot's BOM (lesson 08), and the aggregator stays a list of directories.
:::

## The plugin turns POMs into projects

`@nx/maven` has been in `devDependencies` since lesson 01, so `npx nx add` only registers it. The builder's run:

```text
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

The root POM gained a `<build><plugins>` entry for `dev.nx.maven:nx-maven-plugin` `0.0.19`, the analyzer, which Maven downloads into `~/.m2/repository/dev/nx/` the first time Nx computes the graph. `nx.json` gained the string `"@nx/maven"`, which you turn into an object (the last section explains why):

```json
{ "plugin": "@nx/maven", "options": { "targetNamePrefix": "mvn-" } }
```

Now compare the project lists, before and after, as we ran them:

```text
before: ["web-feature-accounts","web-feature-auth","web-data-access","api-contract","api-client","ledger-api","ledger-web","web-ui"]
after:  ["dev.ledger:ledger-contract","dev.ledger:ledger-core","dev.ledger:ledger-app", …the same eight…, "dev.ledger:ledger-workspace"]
```

Four POMs became four names, each a `groupId:artifactId` coordinate from lesson 01. `apps/ledger-api/pom.xml` did not become a fifth: its directory already holds `ledger-api`'s `project.json`, so Nx merged both sources into one project, now tagged `maven:dev.ledger`, `maven:pom`, `type:api`, `scope:api`. The plugin tags every Maven project with its group and packaging; lesson 35's check reports the four inferred projects, which have no `type:`/`scope:` tags, without grading them: they have no `project.json` and no TypeScript for ESLint to read.

## The graph reads `<parent>` and `<dependency>`, not `<modules>`

The new project graph's backend half, from `npx nx graph --file=graph.json` (Figure 36.4):

```text
dev.ledger:ledger-app      → dev.ledger:ledger-core, dev.ledger:ledger-contract, ledger-api
dev.ledger:ledger-core     → ledger-api
dev.ledger:ledger-contract → ledger-api
ledger-api                 → api-contract (implicit)
dev.ledger:ledger-workspace  (no edges)
```

```diagram
{
  "figure": "36.4",
  "caption": "Before the plugin, Nx saw the backend as one box; after it, the Maven reactor appears inside the graph, with module-to-parent and module-to-module edges.",
  "look": "Look at the root aggregator in (b): it is in the graph and connected to nothing. And look at the dashed edge to the contract: it is still lesson 32's hand-written implicit dependency, because the plugin did not discover the `<inputSpec>` path.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "Maven project" },
    { "role": "infra", "label": "OpenAPI contract" },
    { "line": "primary", "label": "<dependency>" },
    { "line": "muted", "label": "<parent>" },
    { "line": "dashed", "label": "implicit dependency" }
  ],
  "panels": [
    { "title": "(a) lesson 35: one project, five hand-written targets", "spec": { "type": "boxes",
      "nodes": [
        { "id": "api", "label": "ledger-api", "sub": "build validate test serve clean", "role": "backend", "mono": true, "x": 100, "y": 10, "w": 230, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "infra", "mono": true, "x": 400, "y": 10, "w": 120, "h": 44 }
      ],
      "edges": [ { "from": "api", "to": "contract", "style": "dashed" } ]
    } },
    { "title": "(b) lesson 36: the reactor, inferred from four POMs", "spec": { "type": "boxes",
      "nodes": [
        { "id": "ws", "label": "dev.ledger:ledger-workspace", "sub": "root, maven:pom", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "5 explicit + 54 mvn-*", "role": "backend", "mono": true, "x": 100, "y": 100, "w": 230, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "infra", "mono": true, "x": 400, "y": 100, "w": 120, "h": 44 },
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

:::worked Which POM line made which edge?
For each edge in the listing, find the POM element it came from. Then explain why the root has none.

**Solution.** Read each module's POM as in lessons 07 and 08.

| Edge | POM element in the source | Lesson |
|---|---|---|
| `ledger-app → ledger-core` | `<dependency>` `dev.ledger:ledger-core` in `ledger-app/pom.xml` | 07 |
| `ledger-app → ledger-contract` | `<dependency>` `dev.ledger:ledger-contract` | 25 |
| `ledger-core → ledger-api` (and the other two) | `<parent>` `ledger-api` in each module | 07 |
| `ledger-api → api-contract` | `implicitDependencies` in `project.json`, not a POM | 32 |
| root: none | `<modules>` is not a dependency in either direction | 01 |

Nx edges mean "needs that one first": a module needs its parent's POM, `ledger-app` needs `ledger-core`'s classes. An aggregator needs nothing from its modules and gives them nothing; it only lists them, which is Figure 1.6 in graph form.
:::

The plugin read more than edges: `ledger-app`'s `mvn-test` inputs end with 103 `externalDependencies`, among them `maven:org.apache.commons:commons-text` and `maven:org.apache.commons:commons-lang3`, lesson 08's library and its transitive dependency, now part of a task hash.

:::yourturn A BOM bump and the cache
A Spring Boot upgrade changes the managed `commons-lang3` version (lesson 08, Question 1). (a) Which inferred `mvn-test` targets would have a new hash? (b) Would your explicit `ledger-api:test` from lesson 32 notice?

---

(a) Those whose `externalDependencies` list contains `commons-lang3`: `dev.ledger:ledger-core` (55 entries, including it) and `dev.ledger:ledger-app` (103, including it). (This follows from the inferred inputs; we did not run a version bump.) (b) Yes, by a different route: its `maven` named input hashes `{projectRoot}/**/pom.xml`, and a Boot upgrade is an edit to `apps/ledger-api/pom.xml`. The explicit target is coarser: any POM edit invalidates the whole reactor's test run.
:::

## Every phase becomes a task, and the chain ends in install

`npx nx show project dev.ledger:ledger-app --json` lists 105 targets, all run by the executor `@nx/maven:maven`: one per lifecycle phase (`mvn-validate` through `mvn-deploy`, plus the clean and site lifecycles), one per plugin goal in the effective POM (`mvn-surefire:test@default-test`, `mvn-spring-boot:run`, `mvn-enforcer:enforce@enforce-java`, …), `-ci` variants, and 21 per-test-class targets for 23 test classes, seven misnamed after a comment word (`…--dev.ledger.account.runs.runs`, from "this class runs"): the experimental analyzer takes the first `class <word>` in each file. `mvn-test` is:

```json
"mvn-test": {
  "executor": "@nx/maven:maven",
  "options": { "phase": "test", "goals": ["surefire:test@default-test"], "project": "dev.ledger:ledger-app" },
  "cache": true,
  "dependsOn": [
    { "target": "mvn-install", "dependencies": true, "params": "forward" },
    { "target": "mvn-process-test-classes", "params": "forward" }
  ],
  "outputs": ["{projectRoot}/target/surefire-reports", "{projectRoot}/target/nx-build-state.json"]
}
```

Lesson 02's lifecycle runs every earlier phase when you ask for `test`; the plugin makes each phase its own Nx task and chains them with `dependsOn`. Read the first entry: before testing `ledger-app`, run **`mvn-install`** on every project it depends on.

:::tryit Plan the task graph without running it
In the practice repo after the task below, run `npx nx run dev.ledger:ledger-app:mvn-test --graph=tasks.json`, then `node -p "Object.keys(require('./tasks.json').tasks.tasks).length"`. Delete `tasks.json` afterwards.

**Predict first.** How many tasks, and how many of them install something? Then do the same for `ledger-api:test`.

**Where to look.** The count (81 when we ran it, versus 1 for `ledger-api:test`) and the task names containing `install`: `ledger-api:mvn-install`, `dev.ledger:ledger-contract:mvn-install`, `dev.ledger:ledger-core:mvn-install`. `--graph=<file>` writes the plan and runs nothing; `ls ~/.m2/repository/dev/ledger` still says `No such file or directory`.
:::

:::worked Counting the 81 tasks
Why 81? Count the phases each project must pass through.

**Solution.** The `default` lifecycle from `validate` to `install` has 22 phases. Each upstream project needs all of them; `ledger-app` needs only those up to `test`.

| Project | Phases run | Tasks |
|---|---|---|
| `ledger-api` (parent POM) | validate … install | 22 |
| `ledger-contract` | validate … install | 22 |
| `ledger-core` | validate … install | 22 |
| `ledger-app` | validate … test | 15 |
| total | | 81 |

The builder ran it once, on a throwaway copy: `Successfully ran target mvn-test for project dev.ledger:ledger-app and 80 tasks it depends on`, 28.0 s, `Tests run: 73, Failures: 0`. Your `nx test ledger-api` runs the whole reactor in one task, 29.5 s on a cold cache in lesson 32. Figure 36.5 draws where the three installs go.
:::

```diagram
{
  "figure": "36.5",
  "caption": "The inferred mvn-test reaches ledger-app only after installing the parent POM, ledger-contract and ledger-core into the local repository.",
  "look": "Look at the crimson arrow: `ledger-core` ends its chain by installing a jar into `~/.m2`, and `ledger-app` then resolves it from there. In lesson 43 that folder held no `dev/ledger` directory at all, and the lab depended on it staying empty.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Nx tasks for one Maven project" },
    { "role": "infra", "label": "local repository" }
  ],
  "nodes": [
    { "id": "api", "label": "ledger-api", "sub": "22 tasks → mvn-install", "role": "backend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44 },
    { "id": "lc", "label": "ledger-contract", "sub": "22 tasks → mvn-install", "role": "backend", "mono": true, "x": 0, "y": 90, "w": 230, "h": 44 },
    { "id": "core", "label": "ledger-core", "sub": "22 tasks → mvn-install", "role": "backend", "mono": true, "x": 0, "y": 180, "w": 230, "h": 44 },
    { "id": "app", "label": "ledger-app", "sub": "15 tasks → mvn-test", "role": "backend", "mono": true, "x": 0, "y": 290, "w": 230, "h": 44 },
    { "id": "m2", "label": "~/.m2/repository/dev/ledger", "sub": "parent POM + 2 jars", "role": "infra", "mono": true, "x": 300, "y": 90, "w": 220, "h": 44 }
  ],
  "edges": [
    { "from": "api", "to": "m2", "label": "install" },
    { "from": "lc", "to": "m2", "label": "install" },
    { "from": "core", "to": "m2", "label": "install", "style": "accent" },
    { "from": "m2", "to": "app", "label": "resolved from here", "style": "muted", "via": [ { "x": 410, "y": 312 } ] }
  ]
}
```

## Why this lesson reads the plugin instead of running it

The builder's run left `~/.m2/repository/dev/ledger/{ledger-api,ledger-contract,ledger-core}/0.1.0-SNAPSHOT/` behind. Lesson 07's trap ("A passing -pl build is not proof") and lesson 43's lab rest on that folder never existing: once a `ledger-core` jar is installed, `./mvnw -pl ledger-app compile` without `-am` silently succeeds against whatever was installed last (Figure 36.6).

```diagram
{
  "figure": "36.6",
  "caption": "Your explicit target resolves ledger-core inside one reactor run; the inferred chain resolves it through ~/.m2, where a stale copy then outlives the run.",
  "look": "Look at where ledger-app's arrow ends on each side: at fresh classes in `target/` on the left, at an installed jar on the right. The jar is still there tomorrow, after you have changed `ledger-core`.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "backend", "label": "Maven module" }, { "role": "infra", "label": "where ledger-core is found" } ],
  "left": { "title": "nx test ledger-api (1 task)", "spec": { "type": "stack",
    "layers": [
      { "id": "a", "label": "./mvnw -B -ntp test", "role": "backend", "mono": true },
      { "id": "b", "label": "ledger-app", "role": "backend", "mono": true },
      { "id": "c", "label": "ledger-core/target/classes", "sub": "this reactor run", "role": "infra", "mono": true, "accent": true }
    ],
    "arrows": [ { "from": "a", "to": "b", "label": "one JVM" }, { "from": "b", "to": "c", "label": "sibling" } ]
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

:::keyidea Inside the reactor, or through ~/.m2
Lesson 07: "A sibling module is found fresh only if it is in the same reactor run; otherwise Maven falls back to whatever copy `~/.m2` holds." The inferred targets split the reactor into separate invocations, so siblings travel through `~/.m2`: reasonable for a cache-friendly CI, wrong for a course that teaches `-am` by keeping `~/.m2` free of Ledger.
:::

:::trap -Dmaven.repo.local after -- is not a safety net
The builder forwarded `-- -Dmaven.repo.local=<scratch>` to keep the installs elsewhere. The scratch folder stayed empty and the artifacts landed in `~/.m2` anyway: arguments after `--` did not reach the install steps. If you ever run an inferred phase target, delete `~/.m2/repository/dev/ledger` afterwards; the lesson's check fails until you do.
:::

## The prefix is what keeps it harmless

Without `targetNamePrefix`, inferred targets take the phase names. The builder tried it: `ledger-api` kept its own `test`, `validate`, `build` and `clean` (layer 3 wins) but gained `compile`, `install` and the rest, and the three modules got targets literally named `test` (Figure 36.7).

```diagram
{
  "figure": "36.7",
  "caption": "With the prefix, the course's run-many -t test selects only web projects; without it, the same command also selects the Maven modules' inferred test, which installs.",
  "look": "Look at panel (b): the command is unchanged and only a target name differs, yet `ledger-app` joins the run with its 80-task chain behind it.",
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
`run-many -t test` and `affected -t test` select every project with a target of that name, inferred or not. The docs present `targetNamePrefix` as a way "to avoid name collisions in polyglot workspaces"; in Ledger it keeps lesson 35's `npx nx run-many -t test --exclude=ledger-api` from installing three artifacts.
:::

Two more costs. The plugin picks `mvnd`, else `mvnw` at the workspace root, else `mvn` on the `PATH`; Ledger's wrapper lives in `apps/ledger-api`, so the analyzer uses the system Maven (3.9.15 here), not the version lesson 01 pinned. And the analyzer runs whenever Nx recomputes the graph: after `nx reset`, `npx nx show projects` took a median of 1.8 s without the plugin and 2.4 s with it (three runs each, no daemon).

:::yourturn Which Maven does what?
After this lesson, which Maven runs (a) `npx nx test ledger-api`, (b) the analyzer behind `npx nx show projects`, (c) `mvn -B -ntp validate` typed at the workspace root? (d) On a teammate's laptop with no system Maven and no `mvnd`, which of the three still works?

---

(a) The wrapper: the target runs `./mvnw -B -ntp test` in `apps/ledger-api`, so it uses the version in `.mvn/wrapper/maven-wrapper.properties` (lesson 01). (b) The system `mvn` on the `PATH`, because there is no `mvnw` at the workspace root. (c) The system `mvn` too, by construction. (d) Only (a). (b) presumably fails, and every Nx command with it, since the graph cannot be computed; we did not test a machine without Maven, so treat that as unverified. Moving or copying the wrapper to the workspace root would change (b).
:::

What the plugin gives Ledger is visibility: lesson 07's reactor in the same graph as the Angular libraries. Ledger keeps it registered (lessons 37 onward run with it) and keeps running its explicit targets. The Maven page says it plainly: "You can use Maven with Nx without the plugin and still get task caching, task orchestration, and the project graph."

## Your task

:::recipe
1. **See the start:** `npx nx show projects` lists 8 projects; `npx nx show project web-ui --json` shows an inferred `lint` that `libs/web/ui/project.json` does not declare.
2. **Root aggregator:** create `pom.xml` at the workspace root as listed: `dev.ledger:ledger-workspace:0.1.0-SNAPSHOT`, `<packaging>pom</packaging>`, `<modules><module>apps/ledger-api</module></modules>`, no `<parent>`, no dependencies. Do not touch `apps/ledger-api/pom.xml`.
3. **Optional check of step 2:** `mvn -B -ntp validate` at the root shows the five-project reactor.
4. **Register the plugin:** `npx nx add @nx/maven` (adds the `nx-maven-plugin` analyzer to the root POM and `"@nx/maven"` to `nx.json`; the first run downloads the analyzer from Maven Central).
5. **Prefix the targets:** replace the string `"@nx/maven"` in `nx.json` with `{ "plugin": "@nx/maven", "options": { "targetNamePrefix": "mvn-" } }`. Keep `@nx/eslint/plugin`.
6. **Read what was inferred:** `npx nx show projects` (12), `npx nx show project dev.ledger:ledger-app --json` (`mvn-test` with executor `@nx/maven:maven`), `npx nx show project ledger-api --json` (your five targets, unchanged, next to `mvn-*` ones).
7. **Do not run any `mvn-*` target.** If you did, `rm -rf ~/.m2/repository/dev/ledger`.
8. Press **Check my work** (or `npm run check -- 36 --repo practice`).
:::

Checked: at lesson-36-solution, `npx nx show projects` → 12 projects; `dev.ledger:ledger-app` → 105 targets; `ledger-api` → 59 (5 explicit + 54 inferred); `ls ~/.m2/repository/dev` → only `nx`.

:::answers
1. From the `@nx/maven` plugin. On every graph computation it runs its analyzer over the reactor that the root POM makes reachable and returns one project per POM, named by `groupId:artifactId`, with a target per lifecycle phase and plugin goal. `@nx/eslint/plugin` has been doing the same for `lint` since lesson 01.
2. The three `mvn-install` tasks copy the parent POM, `ledger-contract` and `ledger-core` into `~/.m2/repository/dev/ledger`. Lesson 07 showed that an installed `ledger-core` lets `-pl ledger-app` builds succeed against stale code, and lesson 43's lab assumed that folder does not exist. So the lesson reads the inferred targets with `--json` and `--graph=<file>` and never runs them.
3. Nx edges mean "needs that project first". A module needs its parent POM (`<parent>`) and its dependencies (`<dependency>`); an aggregator's `<modules>` only lists directories and is needed by nobody, so the root is in the graph without edges, as it is last and unconnected in Maven's own reactor order.

*A plugin can read your build; whether you let it run your build is a separate decision.*
:::

## Takeaways

1. A plugin infers targets from files a tool already owns (ESLint configs, POMs); inferred configuration is the lowest layer, below `targetDefaults` and `project.json`, so the targets you wrote keep winning.
2. `@nx/maven` (experimental) needs a root aggregator POM and maps the reactor into the project graph: `<parent>` and `<dependency>` become edges, `<modules>` does not.
3. Its phase targets chain through `mvn-install`, which writes Ledger into `~/.m2` and breaks lesson 07's `-am` discipline; keep `targetNamePrefix` and run your explicit `./mvnw` targets.

## Suggested reading

- [Nx — Nx plugins](https://nx.dev/docs/features/nx-plugins): what a plugin infers, `nx add`, and where to see each target's source.
- [Nx — Run tasks: inferred tasks](https://nx.dev/docs/features/run-tasks#inferred-tasks): the three configuration layers, quoted above.
- [Nx — Reducing configuration boilerplate](https://nx.dev/docs/getting-started/tutorials/reducing-configuration-boilerplate): the cascade in a tutorial, and its list of when to stay explicit (Ledger's backend is the "unique build setup" case).
- [Nx — Nx with Maven](https://nx.dev/docs/technologies/java/maven/introduction): the experimental warning, the root-POM requirement, `targetNamePrefix`, `include`/`exclude`.
- [Nx — @nx/maven executors](https://nx.dev/docs/technologies/java/maven/executors): the `maven` executor's `phase`, `goals` and `args`.
- [Maven — Introduction to the POM](https://maven.apache.org/guides/introduction/introduction-to-the-pom.html#project-aggregation): aggregation versus inheritance, the distinction this lesson's graph makes visible.
