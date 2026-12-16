---
id: "32"
slug: "32-nx-graph-cache-affected"
title: "The project graph, caching and affected"
phase: 6
minutes: 75
concepts:
  - { name: "Nx — How Nx works", url: "https://nx.dev/docs/getting-started/how-nx-works" }
  - { name: "Nx — Explore your workspace (nx graph)", url: "https://nx.dev/docs/features/explore-graph" }
  - { name: "Nx — Cache task results", url: "https://nx.dev/docs/features/cache-task-results" }
  - { name: "Nx — Run only tasks affected by a change", url: "https://nx.dev/docs/features/ci-features/affected" }
  - { name: "Nx — nx.json reference (namedInputs, targetDefaults)", url: "https://nx.dev/docs/reference/nx-json" }
  - { name: "Nx — Inputs reference", url: "https://nx.dev/docs/reference/inputs" }
  - { name: "Nx — Project configuration (implicitDependencies, dependsOn)", url: "https://nx.dev/docs/reference/project-configuration" }
  - { name: "Nx — Commands reference", url: "https://nx.dev/docs/reference/nx-commands" }
files:
  - "nx.json"
  - "apps/ledger-api/project.json"
prereqs: ["26", "31"]
figures: 7
---

:::questions
1. **One template, five tasks.** You add a `title` to the "Low balance" badge in `account-card.html` and run `npx nx run-many -t build test`. Nx lists five tasks, runs two of them in 3.8 s and takes three from its cache. Which two ran, and how did Nx decide without being told?
2. **Twenty-nine seconds or twenty-three milliseconds.** `npx nx run ledger-api:test --output-style=static` took 29.5 s. The same command again took 23 ms, Maven never started, and yet the terminal showed Maven's `BUILD SUCCESS` with timestamps from the first run. Where did that log come from?
3. **The backend that did not notice.** At the start of this lesson, `npx nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml` prints `["api-contract","api-client","ledger-web"]`. The Java build generates its interfaces from that very file, yet `ledger-api` is missing. Why can Nx not see it, and what does it take to fix?

*Write a guess for each. The first answer is a list of files Nx hashed; the second, a folder in your home directory; the third, an arrow Nx cannot draw by itself.*
:::

## Where Ledger stands: one bank, four projects, everything rebuilt every time

Five phases have built one working, secured bank. Phase 1 made the Maven reactor and the Spring Boot app (lessons 01–08), phase 2 stored Alice's and Bob's accounts, deposits, locked transfers and paged history in H2 (09–14), phase 3 built the Angular app that lists, deposits, transfers and pages through the dev proxy (15–22), phase 4 made one OpenAPI contract generate both tiers (23–27), and phase 5 made the server ask who is calling and whether Bob may touch Alice's money (28–31).

All of it lives in one **Nx workspace**: a repository whose tool, Nx, knows the **projects** inside it (`ledger-web`, `ledger-api`, `api-client`, `api-contract`) and the **targets** each one has (`build`, `test`, `serve`, …), as lesson 17 showed when you edited `project.json`. So far Nx has been a launcher: `nx test ledger-api` runs `./mvnw test` every time, whatever you changed. Only lesson 26's `api-client:generate` is cached. Phase 6 makes Nx earn its place: this lesson teaches it which tasks a change can reach and lets it skip the rest; lessons 33 and 34 split the Angular app into libraries; lesson 35 forbids the wrong arrows between them; lesson 36 lets plugins write configuration for you (Figure 32.1).

```diagram
{
  "figure": "32.1",
  "caption": "Phase 6 adds nothing a bank customer can see: it works on the Nx workspace that holds every other box, starting with the graph Nx keeps of them.",
  "look": "Look at the crimson box at the bottom of the middle column. Every other box is a project or part of one; this lesson changes only the two configuration files that tell Nx how those projects relate.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "build", "label": "Build tooling" },
    { "role": "infra", "label": "Database" },
    { "state": "current", "label": "this lesson" },
    { "state": "built", "label": "phases 1–5" },
    { "state": "muted", "label": "later" }
  ],
  "groups": [
    { "label": "apps/ledger-web", "nodes": ["web", "proxy", "client", "auth", "e2e"], "role": "frontend" },
    { "label": "apps/ledger-api", "nodes": ["security", "app", "core", "flyway", "h2", "contract", "pom"], "role": "backend" }
  ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "components · signals · forms", "role": "frontend", "state": "built", "x": 20, "y": 40, "w": 150, "h": 46 },
    { "id": "proxy", "label": "Dev proxy", "sub": "/api → :8080", "role": "frontend", "state": "built", "x": 20, "y": 108, "w": 150, "h": 40 },
    { "id": "client", "label": "Generated client", "sub": "libs/api-client", "role": "frontend", "state": "built", "x": 20, "y": 168, "w": 150, "h": 40 },
    { "id": "auth", "label": "Login · guard", "sub": "lesson 30", "role": "frontend", "state": "built", "x": 20, "y": 226, "w": 150, "h": 40 },
    { "id": "e2e", "label": "Playwright e2e", "role": "frontend", "state": "muted", "x": 20, "y": 284, "w": 150, "h": 32 },
    { "id": "notify", "label": "Express notifications", "sub": ":3001", "role": "backend", "state": "muted", "x": 195, "y": 40, "w": 145, "h": 46 },
    { "id": "spec", "label": "OpenAPI contract", "sub": "libs/api-contract", "role": "build", "state": "built", "x": 195, "y": 168, "w": 145, "h": 40 },
    { "id": "nx", "label": "Nx workspace", "sub": "graph · cache · affected", "role": "build", "state": "current", "x": 195, "y": 272, "w": 145, "h": 44 },
    { "id": "security", "label": "Security filter chain", "sub": "lessons 28–31", "role": "backend", "state": "built", "x": 370, "y": 40, "w": 135, "h": 46 },
    { "id": "app", "label": "ledger-app", "sub": "controllers", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 108, "w": 135, "h": 40 },
    { "id": "core", "label": "ledger-core", "sub": "entities · services", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 168, "w": 135, "h": 40 },
    { "id": "flyway", "label": "Flyway", "role": "infra", "state": "built", "x": 370, "y": 222, "w": 64, "h": 28 },
    { "id": "h2", "label": "H2", "role": "infra", "state": "built", "x": 441, "y": 222, "w": 64, "h": 28 },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 256, "w": 135, "h": 28 },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "state": "built", "x": 370, "y": 290, "w": 135, "h": 28 }
  ],
  "edges": [
    { "from": "web", "to": "proxy", "label": "/api/**", "mono": true },
    { "from": "proxy", "to": "security", "label": "HTTP :8080", "via": [ { "x": 355, "y": 128 }, { "x": 355, "y": 63 } ], "labelPos": 0.25 },
    { "from": "security", "to": "app", "label": "if allowed" },
    { "from": "app", "to": "core", "label": "calls" },
    { "from": "spec", "to": "client", "style": "dashed" }
  ]
}
```

## Nx already keeps a map of who uses whom

Before Nx can skip anything it has to know what depends on what. It builds a **project graph**: one node per project, one arrow from each project to every project it uses. Most arrows it finds by reading source code. `apps/ledger-web/src/app/app.config.ts` contains `import { provideApi } from '@ledger/api-client';`, `tsconfig.base.json` maps that name to `libs/api-client`, and so Nx draws `ledger-web → api-client`, a **static** dependency. The graph can be drawn in the browser with `npx nx graph`, or written to a file:

```text
$ npx nx graph --file=graph.json          # then printed graph.dependencies, one line per project
api-contract ->
api-client -> api-contract(implicit)
ledger-web -> api-client(static)
ledger-api ->
```

The `implicit` arrow is lesson 26's work. No TypeScript file imports a YAML file, so you declared it by hand in `libs/api-client/project.json` with `"implicitDependencies": ["api-contract"]`; the docs' reason is that "Some dependencies cannot be deduced statically". The last line is the problem of this lesson: `ledger-api` uses nothing (Figure 32.2).

```diagram
{
  "figure": "32.2",
  "caption": "At the end of phase 5 the project graph has two arrows, and the Java backend floats free of the contract it is generated from.",
  "look": "Look at what is missing under the contract: no arrow from ledger-api. Nx reads TypeScript imports; a path inside a POM is invisible to it.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "role": "build", "label": "contract" },
    { "role": "backend", "label": "Maven project" },
    { "line": "dashed", "label": "implicit, declared by hand" }
  ],
  "nodes": [
    { "id": "web", "label": "ledger-web", "sub": "app", "role": "frontend", "mono": true, "x": 0, "y": 30, "w": 130, "h": 44 },
    { "id": "client", "label": "api-client", "sub": "generated TS", "role": "frontend", "mono": true, "x": 195, "y": 30, "w": 130, "h": 44 },
    { "id": "contract", "label": "api-contract", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 390, "y": 30, "w": 130, "h": 44 },
    { "id": "api", "label": "ledger-api", "sub": "Maven reactor", "role": "backend", "mono": true, "x": 390, "y": 140, "w": 130, "h": 44 }
  ],
  "edges": [
    { "from": "web", "to": "client", "label": "static" },
    { "from": "client", "to": "contract", "label": "implicit", "style": "dashed" }
  ],
  "notes": [
    { "x": 0, "y": 150, "w": 360, "text": "No arrow: ledger-contract/pom.xml names the YAML in `<inputSpec>`, which Nx never reads." }
  ]
}
```

Arrows point from the user to the used. Read backwards, they answer: if I change *this*, who could notice?

:::yourturn Reading the arrows
(a) Which line of which file gives Nx the arrow `ledger-web → api-client`? (b) If you deleted `implicitDependencies` from `libs/api-client/project.json`, which line of the `nx graph` output would change? (c) Why does no arrow point from `api-client` to `ledger-web`?

---

(a) `import { provideApi } from '@ledger/api-client';` in `apps/ledger-web/src/app/app.config.ts` (and the other files that import the alias), resolved through `tsconfig.base.json`'s `paths` to a file inside `libs/api-client`. (b) `api-client -> api-contract(implicit)` would become `api-client ->`, and Figure 32.2 would lose its dashed arrow. (c) Arrows mean "uses". The client knows nothing about the app; the app imports the client.
:::

## A change spreads backwards along the arrows

The graph turns "what did I change?" into "what could break?". You edit Alice's card template, `apps/ledger-web/src/app/accounts/account-card.html`. That file belongs to `ledger-web`, and no project uses `ledger-web`, so the answer is one project:

```text
$ npx nx show projects --affected --files=apps/ledger-web/src/app/accounts/account-card.html --json
["ledger-web"]
```

**`nx show projects --affected`** lists the projects a set of changed files can reach. **`--files`** names the changes by hand; without it Nx compares two Git states, by default "your `main` branch" (the **base**) and "your current file system" (the **head**), and **`--uncommitted`** limits it to edits you have not committed yet. The same flags work on **`nx affected -t test`**, which runs the target in every affected project instead of listing them.

:::keyidea Only retest the rooms you renovated
A bank renovating one branch office does not re-inspect every building it owns. It re-inspects the renovated room and every room wired to it. The project graph is the wiring plan, and `nx affected` is the inspector who reads it: a change to Alice's card reaches `ledger-web` and stops, because nothing is wired to the app.
:::

Now the edit that matters most in this workspace, the contract:

```text
$ npx nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml --json
["api-contract","api-client","ledger-web"]
```

The ripple follows Figure 32.2's arrows backwards and stops at the app. Yet a renamed field in that YAML breaks `ApiMapper.java`, as lesson 26 showed: an inspector who skips the backend after a contract change is worse than none.

## Nx cannot read a POM, so you draw the arrow

The fix is the one lesson 26 used for the client, one key in `apps/ledger-api/project.json`:

```json
"implicitDependencies": ["api-contract"],
```

After it, the same command prints `["api-contract","api-client","ledger-web","ledger-api"]` and `nx graph` gains `ledger-api -> api-contract(implicit)` (Figure 32.3).

```diagram
{
  "figure": "32.3",
  "caption": "One hand-drawn arrow is the difference between a contract change reaching three projects and reaching all four.",
  "look": "Look at the ledger-api box in each panel: dashed and untouched in (a), affected in (b), and the only thing that changed is the crimson arrow.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "role": "build", "label": "contract" },
    { "role": "backend", "label": "Maven project" },
    { "box": "dashed", "label": "not affected" }
  ],
  "panels": [
    { "title": "(a) lesson 31: you edit `ledger-api.yaml`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "affected", "role": "frontend", "mono": true, "x": 0, "y": 20, "w": 130, "h": 44 },
        { "id": "client", "label": "api-client", "sub": "affected", "role": "frontend", "mono": true, "x": 195, "y": 20, "w": 130, "h": 44 },
        { "id": "contract", "label": "api-contract", "sub": "changed", "role": "build", "mono": true, "accent": true, "x": 390, "y": 20, "w": 130, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "not affected", "role": "backend", "mono": true, "dashed": true, "x": 390, "y": 110, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "client" },
        { "from": "client", "to": "contract", "style": "dashed" }
      ]
    } },
    { "title": "(b) after `implicitDependencies: [\"api-contract\"]`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "affected", "role": "frontend", "mono": true, "x": 0, "y": 20, "w": 130, "h": 44 },
        { "id": "client", "label": "api-client", "sub": "affected", "role": "frontend", "mono": true, "x": 195, "y": 20, "w": 130, "h": 44 },
        { "id": "contract", "label": "api-contract", "sub": "changed", "role": "build", "mono": true, "x": 390, "y": 20, "w": 130, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "affected", "role": "backend", "mono": true, "x": 390, "y": 110, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "client" },
        { "from": "client", "to": "contract", "style": "dashed" },
        { "from": "api", "to": "contract", "label": "implicit", "style": "accent" }
      ]
    } }
  ]
}
```

Ask a sharper question, though, and the arrow is not enough. Nx 24 does not run "every task of an affected project"; that was Nx 23 and earlier. It selects tasks: "Nx selects a task when your change touches one of its inputs, not by the task hierarchy in the task graph." With only the arrow added, `npx nx show projects --affected -t test --files=…/ledger-api.yaml` still printed `["ledger-web"]`. The project is affected; its `test` task is not, because that task does not yet say the contract is one of its **inputs**.

:::yourturn Predict the ripple
At the lesson-31 state (no arrow yet), predict `npx nx show projects --affected --files=<file> --json` for (a) `libs/api-client/project.json`, (b) `apps/ledger-api/ledger-core/pom.xml`, (c) the workspace `README.md`.

---

(a) `["api-client","ledger-web"]`: the file belongs to `api-client`, and the app uses the client. (b) `["ledger-api"]`: a file inside `apps/ledger-api` belongs to that project, and nothing uses the backend. (c) `[]`: the root README belongs to no project and is not a workspace-wide input, so nothing is affected. These are the outputs we got.
:::

## A task's fingerprint is its inputs

Lesson 26 gave `api-client:generate` an `inputs` list: the files whose contents form the task's **hash**, a fingerprint Nx computes before running anything.

:::keyidea One list answers two questions
`nx affected` asks "did a changed file land in this task's inputs?"; the cache asks "have I seen this exact fingerprint before?". Both read the same inputs list, so a missing input breaks both at once.
:::

The docs list what goes in: "Project source files and files from project dependencies", "Relevant workspace configuration", "Versions of external dependencies", "Runtime values" and "Command-line arguments passed to the task".

`nx.json` names reusable file lists once, in **`namedInputs`**:

```jsonc
"namedInputs": {
  "default": ["{projectRoot}/**/*", "sharedGlobals"],        // every file of the project
  "production": [
    "default",
    "!{projectRoot}/.eslintrc.json",
    "!{projectRoot}/eslint.config.mjs",
    "!{projectRoot}/**/*.spec.ts",                            // NEW: a spec cannot change the shipped app
    "!{projectRoot}/tsconfig.spec.json"                       // NEW
  ],
  "maven": [                                                  // NEW: what ./mvnw actually reads
    "{projectRoot}/**/pom.xml",
    "{projectRoot}/**/src/**/*",
    "{projectRoot}/.mvn/**/*",
    "{projectRoot}/mvnw",
    { "env": "JAVA_HOME" }                                     // a different JDK is a different result
  ],
  "sharedGlobals": []
},
```

A pattern starting with **`!`** subtracts files. **`{ "env": "JAVA_HOME" }`** puts the variable's value into the hash. And in a target, **`^`** means "of my dependencies": `"^production"` "references the named input from all project dependencies". Each of the backend's three cacheable targets in `apps/ledger-api/project.json` now reads:

```jsonc
"test": {
  "executor": "nx:run-commands",
  "cache": true,
  "inputs": ["maven", "^production"],                        // my Maven files + the contract's files
  "outputs": ["{projectRoot}/*/target/surefire-reports"],    // what a hit restores
  "options": { "cwd": "apps/ledger-api", "command": "./mvnw -B -ntp test" }
},
```

`validate` and `build` get the same `cache` and `inputs`; `build`'s outputs are `["{projectRoot}/*/target"]` and `validate`'s are `[]` (it writes nothing worth restoring). `serve` and `clean` stay uncached: a running server has no result to replay. Now `^production` reaches `api-contract` along the new arrow, `ledger-api.yaml` is an input of `ledger-api:test`, and the task-level query prints `["ledger-api","ledger-web"]`. You can see the resolved list with **`npx nx show target inputs ledger-api:test`**; Figure 32.4 shows what it feeds.

```diagram
{
  "figure": "32.4",
  "caption": "Everything that can change the result of ledger-api:test is folded into one hash, and that hash is the key under which the result is stored.",
  "look": "Look at the second box from the top: the contract enters the backend's fingerprint only through ^production, which needs the arrow from Figure 32.3 to have anything to follow.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "inputs" },
    { "role": "infra", "label": "cache on disk" }
  ],
  "nodes": [
    { "id": "maven", "label": "maven", "sub": "pom.xml · src/** · mvnw", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 40 },
    { "id": "prod", "label": "^production", "sub": "api-contract's files", "role": "build", "mono": true, "accent": true, "x": 0, "y": 52, "w": 180, "h": 40 },
    { "id": "env", "label": "env JAVA_HOME", "sub": "the JDK's path", "role": "build", "mono": true, "x": 0, "y": 104, "w": 180, "h": 40 },
    { "id": "cmd", "label": "command + config", "sub": "./mvnw -B -ntp test", "role": "build", "x": 0, "y": 156, "w": 180, "h": 40 },
    { "id": "ext", "label": "external deps", "sub": "package-lock.json", "role": "build", "x": 0, "y": 208, "w": 180, "h": 40 },
    { "id": "hash", "label": "hash", "sub": "one number", "role": "neutral", "x": 230, "y": 104, "w": 90, "h": 40 },
    { "id": "cache", "label": "local cache", "sub": "~/.nx/<id>/cache", "role": "infra", "mono": true, "x": 400, "y": 104, "w": 120, "h": 40 }
  ],
  "edges": [
    { "from": "maven", "to": "hash" },
    { "from": "prod", "to": "hash" },
    { "from": "env", "to": "hash" },
    { "from": "cmd", "to": "hash" },
    { "from": "ext", "to": "hash" },
    { "from": "hash", "to": "cache", "label": "look up" }
  ]
}
```

The last box is a surprise. The resolved inputs end with `"external": ["AllExternalDependencies"]`: with no `externalDependencies` input, Nx "will include the hash of all external dependencies", so an npm upgrade misses the Maven cache too (`--files=package-lock.json -t test` lists `ledger-api`).

:::worked One template edit, five tasks
After a full warm run, you add `title="Balance under 10.00"` to the badge in `account-card.html` and run `npx nx run-many -t build test`. For each task, is the file among its inputs, and what does Nx do?

**Solution.** `run-many` asks for `build` and `test` on every project that has them, plus `api-client:generate`, which lesson 26 made a dependency of the web targets.

| Task | Inputs include `account-card.html`? | Hash | Result |
|---|---|---|---|
| `api-client:generate` | no (contract, `openapitools.json`, ignore file) | unchanged | `[local cache]` |
| `ledger-api:build` | no (`maven`, `^production`) | unchanged | `[local cache]` |
| `ledger-api:test` | no | unchanged | `[local cache]` |
| `ledger-web:build` | yes (`production` = every app file but specs) | new | ran |
| `ledger-web:test` | yes (`default`) | new | ran |

When we ran it Nx printed `Cache: 3/5 hit (60%)`, `Run duration: 3.8s`. Reverting the edit and running again gave `Cache: 5/5 hit (100%)` in 54 ms (Figure 32.6's warm run: 55 ms): the old hashes were still stored. The scheme now answers question 1.
:::

:::yourturn A spec is not the app
Append a comment to `account-card.spec.ts` (commit first; revert with `git checkout -- apps/ledger-web/src/app/accounts/account-card.spec.ts`). (a) Which of `ledger-web:build` and `ledger-web:test` misses? (b) What would the lesson-31 `nx.json` have done? (c) Why is the exclusion safe?

---

(a) Only `test`. `--files=…/account-card.spec.ts -t build` prints `[]`, and our run printed `ledger-web:build:production [local cache]` with `Cache: 4/5 hit (80%)`. (b) It rebuilt the app: at lesson 31, `production` did not subtract specs and the same query printed `["ledger-web"]`. (c) The Angular build compiles from `main.ts` and never imports a `*.spec.ts`, so a spec cannot change a byte of `dist/apps/ledger-web`. Tests use `default`, which keeps the specs.
:::

## A hit replays the result; it does not run anything

When the hash is found, Nx does not run the command. A cache entry holds "Terminal output written to standard output and standard error", the files matched by the target's `outputs`, and the hash; "On a cache hit, Nx restores the cached output files and prints the stored terminal output." On this machine the entries live in `~/.nx/<workspace id>/cache`, one folder per hash plus a `terminalOutputs` folder. Figure 32.5 is the decision.

```diagram
{
  "figure": "32.5",
  "caption": "Every cacheable task goes through the same two steps, and only a new fingerprint lets the real command start.",
  "look": "Look at the crimson branch: on a hit the Maven box is never entered, so its timestamps in the terminal are the ones stored with the first run.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "Nx" },
    { "role": "backend", "label": "Maven runs" },
    { "role": "infra", "label": "restored from disk" }
  ],
  "nodes": [
    { "id": "run", "label": "nx run", "sub": "ledger-api:test", "role": "build", "mono": true, "x": 0, "y": 70, "w": 110, "h": 44 },
    { "id": "hash", "label": "hash", "sub": "inputs", "role": "build", "x": 150, "y": 70, "w": 80, "h": 44 },
    { "id": "seen", "label": "seen before?", "role": "neutral", "x": 270, "y": 70, "w": 100, "h": 44 },
    { "id": "hit", "label": "restore + replay", "sub": "23 ms", "role": "infra", "x": 400, "y": 0, "w": 120, "h": 44 },
    { "id": "miss", "label": "./mvnw test", "sub": "29.5 s, then store", "role": "backend", "mono": true, "x": 400, "y": 140, "w": 120, "h": 44 }
  ],
  "edges": [
    { "from": "run", "to": "hash", "step": 1 },
    { "from": "hash", "to": "seen", "step": 2 },
    { "from": "seen", "to": "hit", "label": "yes", "style": "accent" },
    { "from": "seen", "to": "miss", "label": "no" }
  ]
}
```

:::worked Twenty-nine seconds, then twenty-three milliseconds
Run `ledger-api:test` once with the cache bypassed, then normally. What is stored after the first run, and what happens in the second?

**Solution.**

| Run | Command | Hash found? | What happened | Nx summary |
|---|---|---|---|---|
| 1 | `nx run ledger-api:test --skip-nx-cache` | not looked up | Maven compiled and ran every module's tests; entry stored | `Run duration: 29.5s`, `Cache: Skipped (--skip-nx-cache)` |
| 2 | `nx run ledger-api:test` | yes | `surefire-reports` restored, log printed | `Run duration: 23ms`, `Cache: 1/1 hit (100%)` |

Run 2 printed `Nx read the output from the cache instead of running the command for 1 out of 1 tasks.` above the replayed `BUILD SUCCESS`. The wall clock said 1.08 s, almost all of it Nx starting up. Across our sessions the uncached run took between 14 and 30 s depending on machine load; the hit was always under 25 ms. That is question 2: the log came from `terminalOutputs`.
:::

Scale it so the hit takes one second:

| Operation | Really | If the hit took 1 second |
|---|---|---|
| `ledger-api:test`, cache hit | 23 ms | 1 second |
| `ledger-api:test`, real Maven run | 29.5 s | about **21 minutes** |
| the five tasks of `run-many -t build test`, all hits | 55 ms | 2.4 seconds |

Check the middle row: 29.5 s ÷ 0.023 s ≈ 1,283, and 1,283 s is 21 minutes (Figure 32.6).

```diagram
{
  "figure": "32.6",
  "caption": "A cold run of every build and test task is dominated by the Maven tests; the warm run of the same command fits before the first tick.",
  "look": "Look at the marker at zero: all five tasks of the second run finished in 55 ms, so the crimson bar, 20.4 s of Maven in this session (29.5 s in question 2's), does not happen.",
  "type": "timeline",
  "width": 520,
  "axis": "seconds (each bar measured alone with --skip-nx-cache; overlap as Nx schedules three at a time)",
  "legend": [ { "role": "build", "label": "generator" }, { "role": "frontend", "label": "Angular tasks" }, { "role": "backend", "label": "Maven tasks" } ],
  "ticks": [0, 5, 10, 15, 20],
  "markers": [ { "t": 0, "label": "warm: 5/5 hits, 55 ms" }, { "t": 20.4, "label": "cold done" } ],
  "rows": [
    { "label": "api-client:generate", "segments": [ { "from": 0, "to": 2.0, "role": "build" } ] },
    { "label": "ledger-web:build", "segments": [ { "from": 2.0, "to": 4.1, "role": "frontend" } ] },
    { "label": "ledger-web:test", "segments": [ { "from": 2.0, "to": 5.1, "role": "frontend" } ] },
    { "label": "ledger-api:build", "segments": [ { "from": 0, "to": 4.0, "role": "backend" } ] },
    { "label": "ledger-api:test", "segments": [ { "from": 0, "to": 20.4, "label": "./mvnw test", "role": "backend", "accent": true } ] }
  ]
}
```

:::trap A replayed log is not a fresh run
The second run prints Maven's log, test counts and `BUILD SUCCESS` with yesterday's timestamps, and nothing ran. That is correct whenever the inputs list is complete, and wrong the moment it is not: a file Maven reads that `maven` does not list (say a new `config/` folder beside `src/`) can change without changing the hash. When in doubt, `--skip-nx-cache` forces a real run and `npx nx reset` empties the cache. The course checks for backend lessons call `./mvnw` directly, so they never see a cached result.
:::

:::yourturn What the hash covers
Predict hit or miss for `npx nx run ledger-api:validate` after a warm run, each case on its own: (a) `JAVA_HOME=/x npx nx run ledger-api:validate`; (b) you edit the root `README.md`; (c) you add a comment line to `ledger-api.yaml`, run it, then delete the line and run again.

---

(a) Miss: `JAVA_HOME` is an `env` input, so another value is another hash. When the answer key's builder tried it, Maven then failed, because `/x` is no JDK. (b) Hit: the root README belongs to no project and is not in the resolved inputs (`--files=README.md` affects nothing). (c) Miss, then hit. The comment changes the contract's hash, which reaches `ledger-api` through `^production`; deleting it restores the old contents, the old hash, and the stored result. This lesson's third check does exactly this.
:::

## Tasks wait for the tasks they need

One question is left: in what order? A **task** is one target of one project (`ledger-api:build`), and Nx turns the project graph into a **task graph** using each target's **`dependsOn`**. Lesson 26 wrote the explicit form, "before `ledger-web:build`, run `generate` on `api-client`". The solution adds the general form to `nx.json`:

```json
"targetDefaults": {
  "build": { "dependsOn": ["^build"] },
```

**`targetDefaults`** apply to every target with that name unless `project.json` says otherwise, and **`^build`** means "build my dependencies first"; in the docs' words, "before it can build `mylib` it needs to make sure that `mylib`'s dependencies are built as well." `nx show project ledger-api --json` confirms that `ledger-api:build` inherited `"dependsOn":["^build"]` (Figure 32.7).

```diagram
{
  "figure": "32.7",
  "caption": "The task graph for run-many -t build test: the web tasks wait for the generator, and ledger-api:build now asks for its dependency's build, which does not exist yet.",
  "look": "Look at the crimson arrow into the dashed box: ^build follows the new arrow to api-contract and finds no build target, so it runs nothing today. It starts doing work in lesson 33.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "task" },
    { "box": "dashed", "label": "target does not exist" }
  ],
  "nodes": [
    { "id": "wb", "label": "ledger-web:build", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 40 },
    { "id": "wt", "label": "ledger-web:test", "role": "build", "mono": true, "x": 0, "y": 80, "w": 130, "h": 40 },
    { "id": "gen", "label": "api-client:generate", "role": "build", "mono": true, "x": 215, "y": 40, "w": 140, "h": 40 },
    { "id": "at", "label": "ledger-api:test", "role": "build", "mono": true, "x": 385, "y": 0, "w": 135, "h": 40 },
    { "id": "ab", "label": "ledger-api:build", "role": "build", "mono": true, "x": 385, "y": 80, "w": 135, "h": 40 },
    { "id": "cb", "label": "api-contract:build", "sub": "no such target", "role": "build", "mono": true, "dashed": true, "x": 385, "y": 180, "w": 135, "h": 44 }
  ],
  "edges": [
    { "from": "wb", "to": "gen", "label": "dependsOn" },
    { "from": "wt", "to": "gen" },
    { "from": "ab", "to": "cb", "label": "^build", "style": "accent", "mono": true }
  ]
}
```

:::trap dependsOn is not what makes a task affected
`dependsOn` orders tasks that are already selected; it does not select them. The docs say it plainly: "dependsOn alone doesn't make a task affected." That is why `ledger-api:test` needed `^production` in its inputs even after the arrow existed, and why `ledger-web:build` needs `^production` too (it has it, from the `@angular/build:application` default).
:::

The default does nothing yet; lesson 33's buildable libraries are what it is for. One wrinkle from the `nx.json` reference: a default keyed by executor wins over one keyed by target name, and `project.json` overrides both, so `ledger-web:build` keeps lesson 26's `dependsOn`.

:::tryit Watch the cache replay Maven
In `practice/`, after your task passes, run `npx nx run ledger-api:test --output-style=static` twice, then `ls ~/.nx/*/cache | head`.

**Predict first.** How long does each run take, and do the timestamps in Maven's log differ between the two runs?

**Where to look.** The `Run duration` and `Cache:` lines at the bottom, and the first log line of each run. When we ran it the timestamps were identical to the millisecond, because the second run printed the stored log. The cache folder holds one numbered directory per hash.
:::

## Your task

:::recipe
1. **See the failure:** `npm run check -- 32 --repo practice` (or **Check my work**): the graph check reports missing named inputs and `ledger-api` absent from the contract's affected list.
2. **`nx.json`:** add the two spec exclusions to `namedInputs.production`, add `namedInputs.maven` as listed, and add `"build": { "dependsOn": ["^build"] }` as the first entry of `targetDefaults`.
3. **`apps/ledger-api/project.json`:** add `"implicitDependencies": ["api-contract"]`; give `validate`, `build` and `test` `"cache": true`, `"inputs": ["maven", "^production"]` and `outputs` (`[]`, `["{projectRoot}/*/target"]`, `["{projectRoot}/*/target/surefire-reports"]`). Leave `serve` and `clean` alone, and do not set `dependsOn` on `build`.
4. **Confirm:** `npx nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml` lists all four projects; with `-t test` it lists `ledger-api` and `ledger-web`; `npx nx graph --file=graph.json` contains `ledger-api → api-contract`.
5. **Cache:** run `npx nx run ledger-api:validate --output-style=static` twice; the second says `Nx read the output from the cache`.
6. Press **Check my work**. The third check edits the contract, expects a miss, then restores it and expects a hit.
:::

Checked: at `lesson-32-solution`, the contract query prints `["api-contract","api-client","ledger-web","ledger-api"]`, `-t test` prints `["ledger-api","ledger-web"]`, and `--files=apps/ledger-web/src/main.ts -t test` prints `["ledger-web"]`.

:::answers
1. `ledger-web:build` and `ledger-web:test`. Their inputs (`production`, `default`) contain every file of the app, so the template edit changed their hashes; the generator's and the backend's inputs do not contain it, so their stored results were reused.
2. From Nx's local cache under `~/.nx/<id>/cache`. The first run stored the surefire reports and the terminal output under the task's hash; the second computed the same hash, restored the files and printed the stored log. Maven never started.
3. Nx draws arrows from TypeScript imports, and the backend reaches the YAML through a path in `pom.xml`. `implicitDependencies: ["api-contract"]` draws the arrow; `"^production"` in the targets' inputs puts the contract into their hash, which is what task-based `affected` and the cache both read.

*Nx knows only what you let it see: declare the arrows and the inputs, and it can safely skip everything else.*
:::

## Takeaways

1. The project graph has an arrow from each project to what it uses, found from imports or declared with `implicitDependencies`; a change spreads backwards along those arrows.
2. A task's inputs are its fingerprint. `nx affected` (task-based in Nx 24) picks the tasks whose inputs contain a changed file; the cache replays a task whose hash it has seen.
3. A hit restores `outputs` and replays the log without running anything, which is only safe when the inputs list everything the command reads; `dependsOn` orders tasks but never selects them.

## Suggested reading

- [Nx — How Nx works](https://nx.dev/docs/getting-started/how-nx-works): project graph, task graph and cache on one page.
- [Nx — Explore your workspace](https://nx.dev/docs/features/explore-graph): `nx graph`, `--focus`, `--file`, and `nx show project --web`.
- [Nx — Cache task results](https://nx.dev/docs/features/cache-task-results): what the hash contains and what a hit restores.
- [Nx — Run only tasks affected by a change](https://nx.dev/docs/features/ci-features/affected): task-based selection, base and head, `--files`, and the lock-file warning.
- [Nx — Inputs reference](https://nx.dev/docs/reference/inputs): `!`, `^`, `env` and `externalDependencies` inputs.
- [Nx — nx.json reference](https://nx.dev/docs/reference/nx-json): `namedInputs` and how `targetDefaults` keyed by executor and by name combine.
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): `implicitDependencies`, `dependsOn` and `outputs`.
- [Nx — Commands reference](https://nx.dev/docs/reference/nx-commands): `nx show`, `nx affected`, `nx reset`.
