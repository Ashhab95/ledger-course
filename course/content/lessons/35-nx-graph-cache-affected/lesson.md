---
id: "35"
slug: "35-nx-graph-cache-affected"
title: "The project graph, caching and affected"
phase: 6
minutes: 90
format: 3
concepts:
  - { name: "Nx — How Nx works", url: "https://nx.dev/docs/getting-started/how-nx-works" }
  - { name: "Nx — Explore your workspace (nx graph)", url: "https://nx.dev/docs/features/explore-graph" }
  - { name: "Nx — Cache task results", url: "https://nx.dev/docs/features/cache-task-results" }
  - { name: "Nx — Run only tasks affected by a change", url: "https://nx.dev/docs/features/ci-features/affected" }
  - { name: "Nx — Inputs reference", url: "https://nx.dev/docs/reference/inputs" }
  - { name: "Nx — nx.json reference (namedInputs, targetDefaults)", url: "https://nx.dev/docs/reference/nx-json" }
  - { name: "Nx — Project configuration (implicitDependencies, dependsOn)", url: "https://nx.dev/docs/reference/project-configuration" }
  - { name: "Nx — Commands reference", url: "https://nx.dev/docs/reference/nx-commands" }
files:
  - "nx.json"
  - "apps/ledger-api/project.json"
prereqs: ["29", "34"]
figures: 9
deferred:
  - { what: "libraries inside the frontend, and the first `^build` that has real work to do", where: "lesson 36" }
  - { what: "rules about which project may use which (tags and the lint rule that enforces them)", where: "lesson 38" }
  - { what: "Nx plugins that write targets for you (inferred tasks, such as `lint`)", where: "lesson 39" }
---

After lesson 34, Ledger is a working, secured bank: Alice logs in, sees only her own accounts and sends Bob 40.00. All of it lives in one folder, and since lesson 18 you have typed commands that start with `npx nx` there without being told what Nx really is. Lesson 20 showed the job sheets Nx reads, and that is all Nx has done so far: start the tool a job sheet names. Every run of the server's tests through Nx runs every Java test again, about 21 seconds each time, whatever you changed or did not change. This lesson explains what the folder is, why a tool like Nx exists for it, and teaches Nx two things: which projects depend on which, so a change retests exactly the projects it can reach, and when a result can be replayed instead of recomputed. After it, changing the contract retests both the server and the frontend, and repeating an unchanged test run takes milliseconds.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "nx",
  "builtThrough": "35",
  "figure": "35.1",
  "caption": "This lesson is about the folder that holds every other part of Ledger, and about Nx, the tool along its bottom that knows every project in it and runs their tasks.",
  "look": "Look at the crimson bar along the bottom, and then at the two dashed arrows out of the contract in the middle. Nx knows about the arrow to the generated client; by the end of this lesson it also knows about the one into the Java server."
}
```

Figure 35.1 is the third view of the standing map, the one lesson 08 introduced and lessons 26 to 30 used: where things live on disk. The stack view (your code on Spring Boot on Spring Framework on the JVM, Maven beside it) is still true; it describes one box of this picture, `apps/ledger-api`. Phase 6 is about the outer frame, the box labelled "Nx workspace", and the crimson bar along its bottom, Nx itself, which nobody using the bank ever sees.

## One folder, four projects

Open the course's top folder in your copy of Ledger and count what is in it. There is an Angular app, a Java server, a contract file and a client generated from it. Each is what lesson 20 called a project, a folder with its own `project.json`, and Nx can list them for you:

```text
$ npx nx show projects
["api-contract","api-client","ledger-api","ledger-web"]
```

| Project | Folder | What it is | Which tool builds it |
|---|---|---|---|
| `ledger-web` | `apps/ledger-web` | the Angular app, the counter in the lobby | Angular's build tools |
| `ledger-api` | `apps/ledger-api` | the Spring Boot server, everyone behind the glass | Maven |
| `api-contract` | `libs/api-contract` | the OpenAPI contract, the bank's printed slip form | nothing: it is a file other projects read |
| `api-client` | `libs/api-client` | the TypeScript client generated from the contract | the OpenAPI generator (lesson 29) |

A **monorepo** is one repository that holds several projects like this, instead of one repository per project. If you have kept a Python backend and a JavaScript frontend in two separate repositories, you know the alternative: a change to a field name means two pull requests in two places, merged in the right order, with a window between them where the two sides disagree. In one repository, the contract change, the regenerated client and the server that implements it go in as one commit. That is why lesson 26's contract could become the single source both sides are generated from: they live side by side.

**But why does this need a special tool?** Because a monorepo creates a problem of its own. One folder now holds four projects built by three different tools, and every change raises the question "what must I rebuild and retest?". There are two obvious answers, and both are bad.

The first is "everything, every time". It is safe and slow, and it gets slower as the folder grows. Today it means the Java tests, the Angular build and the Angular tests after a one-word change to a page's heading. The second is "only what I think I touched", decided by hand. It is fast until the day you forget. Lesson 29 showed the case that matters: a renamed field in the contract breaks the Java server and the Angular app at the same time, and the person who edited a YAML file has no reason to think of either.

Picture a house under renovation, the image lesson 00 used. After you redo the kitchen you do not re-inspect the whole house. You re-inspect the kitchen and every room that shares its plumbing, and you need the plumbing plan to know which rooms those are. And a room that was inspected last week and has not been touched since still has a valid certificate; inspecting it again would tell you nothing new. Those two sentences are this lesson: the plumbing plan is the project graph, re-inspecting only the rooms the work touched is "affected", and the certificate that stays valid while the room is unchanged is the cache.

## What Nx is, and where it sits

**Nx** is a task runner for a monorepo. It does not compile Java or TypeScript and it does not run a single test itself. It keeps the job sheets of every project, works out which jobs a request needs and in what order, and sends the right tool to do each one. Lesson 20 put it in the branch picture: if Maven is the contractor who fits out the branch, Nx is the site office that keeps the job sheets for every building on the estate and sends the right contractor when you name a building and a job.

That gives Nx a place on the map. Maven stands beside the server's stack, building it and gone when it runs. Nx stands one step further out, beside everything: above Maven, above Angular's build tools and above the OpenAPI generator, because it is the one that calls them.

"Angular's build tools" (the Angular builder in Figure 35.2) are the compiler, test runner and dev server from Angular's `@angular/build` package. Lesson 20's serve target named one of them as its executor, and Nx starts them that way. Maven and the generator it starts the plainest way, with `nx:run-commands`, as a shell command. Either way the pattern is the same: Nx picks the job and the tool does it.

```diagram
{
  "figure": "35.2",
  "type": "boxes",
  "width": 520,
  "caption": "Nx builds nothing itself: for each job it starts the tool written on that project's job sheet, and the tool does the work.",
  "look": "Look at the arrows out of Nx: every one ends at another tool, never at the code. Nx decides what runs and in which order; Maven, Angular's builder and the generator do the running.",
  "legend": [
    { "role": "build", "label": "build tools" },
    { "role": "backend", "label": "the server" },
    { "role": "frontend", "label": "the frontend" }
  ],
  "nodes": [
    { "id": "nx", "label": "Nx", "sub": "job sheets · graph · cache", "role": "build", "x": 170, "y": 0, "w": 180, "h": 46, "accent": true },
    { "id": "mvn", "label": "Maven", "sub": "./mvnw test", "role": "build", "x": 0, "y": 110, "w": 150, "h": 44 },
    { "id": "ng", "label": "Angular builder", "sub": "build · test · serve", "role": "build", "x": 185, "y": 110, "w": 150, "h": 44 },
    { "id": "gen", "label": "OpenAPI generator", "sub": "generate", "role": "build", "x": 370, "y": 110, "w": 150, "h": 44 },
    { "id": "api", "label": "apps/ledger-api", "role": "backend", "mono": true, "x": 0, "y": 210, "w": 150, "h": 40 },
    { "id": "web", "label": "apps/ledger-web", "role": "frontend", "mono": true, "x": 185, "y": 210, "w": 150, "h": 40 },
    { "id": "cli", "label": "libs/api-client", "role": "frontend", "mono": true, "x": 370, "y": 210, "w": 150, "h": 40 }
  ],
  "edges": [
    { "from": "nx", "to": "mvn", "label": "starts" },
    { "from": "nx", "to": "ng", "label": "starts" },
    { "from": "nx", "to": "gen", "label": "starts" },
    { "from": "mvn", "to": "api", "label": "builds", "style": "muted" },
    { "from": "ng", "to": "web", "label": "builds", "style": "muted" },
    { "from": "gen", "to": "cli", "label": "writes", "style": "muted" }
  ]
}
```

Put this together with Figure 30.7 in lesson 30 and you have the whole of how one repository holds Spring, OpenAPI and Angular. The contract sits in `libs/`, owned by neither side. When you ask Nx for the server's build or tests, it starts Maven, and Maven prints the Java side from the contract inside its own build (lesson 27). When you ask for the app's build, tests or dev server, Nx runs the generator target first (lesson 29) and then starts Angular's builder. Nx, above all three, decides which of these jobs a change needs, in which order, and which it can skip. The rest of this lesson is how it decides.

### Projects, targets and tasks

Lesson 20 gave you two of Nx's words. A project's `project.json` lists its targets, the named jobs that can be done to it (build, test, serve), and each target names an executor, the tool that does the job.

This lesson needs one more word. A **task** is one target of one project, written with a colon: `ledger-api:test` is "the test job of the server". When you type the familiar command to test the server, you are asking for that one task.

Sometimes Nx prints a third part, as in `ledger-web:build:production`. That last word is a **configuration**, the thing lesson 20 parked when it showed you the block of that name in the app's job sheet: a named set of options laid over the target's normal ones. The Angular build has a production flavour (small, optimised files) and a development flavour (fast to build, easy to debug), and the build picks production when you name neither. You need to be able to read the name; which options a configuration changes is lookup.

### The same idea as the reactor, one floor up

You have met a tool that does part of this job. In lesson 08, Maven's reactor read the server's modules, saw that `ledger-app` uses `ledger-core`, and built them in that order. The reactor knows what depends on what inside the Java server. It knows nothing outside it: not the Angular app, not the contract file, not the generated client.

Nx does the same thing one floor up. Its unit is a whole project, and it knows about every project in the folder, whatever language it is written in. The two do not compete. When Nx decides that `ledger-api:test` must run, it starts `./mvnw test`, and from then on the reactor orders the modules inside, exactly as in lesson 08.

```diagram
{
  "figure": "35.3",
  "type": "boxes",
  "width": 520,
  "caption": "Nx orders whole projects across the workspace; inside one of them, the Java server, Maven's reactor orders the modules.",
  "look": "Look at the edge of the inner box. Nx sees ledger-api as one box and never looks inside it; the reactor sees only what is inside and never looks out.",
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "role": "backend", "label": "the server and its modules" },
    { "role": "build", "label": "the contract" }
  ],
  "groups": [
    { "label": "Nx: the whole workspace", "nodes": ["web", "client", "spec", "api", "app", "core", "contract"] },
    { "label": "Maven's reactor", "nodes": ["app", "core", "contract"], "role": "backend" }
  ],
  "nodes": [
    { "id": "web", "label": "ledger-web", "role": "frontend", "mono": true, "x": 10, "y": 30, "w": 130, "h": 40 },
    { "id": "client", "label": "api-client", "role": "frontend", "mono": true, "x": 10, "y": 120, "w": 130, "h": 40 },
    { "id": "spec", "label": "api-contract", "role": "build", "mono": true, "x": 10, "y": 210, "w": 130, "h": 40 },
    { "id": "api", "label": "ledger-api", "sub": "one project to Nx", "role": "backend", "mono": true, "x": 175, "y": 30, "w": 130, "h": 44 },
    { "id": "app", "label": "ledger-app", "role": "backend", "mono": true, "x": 380, "y": 60, "w": 120, "h": 36 },
    { "id": "core", "label": "ledger-core", "role": "backend", "mono": true, "x": 380, "y": 135, "w": 120, "h": 36 },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "mono": true, "x": 380, "y": 210, "w": 120, "h": 36 }
  ],
  "edges": [
    { "from": "web", "to": "client", "label": "uses" },
    { "from": "client", "to": "spec", "label": "made from", "style": "dashed" },
    { "from": "api", "to": "app", "label": "runs", "style": "muted" },
    { "from": "app", "to": "core", "label": "uses" },
    { "from": "core", "to": "contract", "label": "uses" }
  ]
}
```

If you met `make` in a C course, Nx is closer to it than to pip: a list of jobs, what each job depends on, and the rule "do not redo a job whose ingredients have not changed". The difference is that `make` compares file timestamps and Nx compares file contents, which the cache section explains.

## The project graph: who uses whom

Nx can only skip work if it knows what depends on what. It keeps a **project graph**: one box per project, and an arrow from each project to every project it uses. The arrow means "uses"; read it as "`ledger-web` uses `api-client`".

Where do the arrows come from? Mostly from your code. The app's configuration file, `app.config.ts`, contains this line:

```ts apps/ledger-web/src/app/app.config.ts (one import)
import { provideApi } from '@ledger/api-client';
```

Nx reads the TypeScript files of every project, finds imports like this one, works out which project the imported name belongs to (the name is an alias that lesson 29 pointed at the client's folder; lesson 36 opens that mechanism up), and draws the arrow. Nobody declares it. Nx calls such an arrow **static**: it was found in the source.

Some arrows cannot be found that way. No TypeScript file imports a YAML file, so Nx can never discover that the generated client is made from the contract. Lesson 29 declared that arrow by hand, with one line in the client's job sheet: `"implicitDependencies": ["api-contract"]`. Nx calls a declared arrow **implicit**. The Nx docs give the reason in one sentence: "Some dependencies cannot be deduced statically".

You can ask Nx for the graph. The first command below opens it as a picture in your browser; the second writes it to a file instead.

```bash
npx nx graph
npx nx graph --file=graph.json
```

Here are the dependencies from that file at the start of this lesson, one line per project:

```text
api-contract ->
api-client -> api-contract(implicit)
ledger-api ->
ledger-web -> api-client(static)
```

```diagram
{
  "figure": "35.4",
  "type": "boxes",
  "width": 520,
  "caption": "At the start of this lesson the project graph has two arrows, and the Java server floats free of the contract it is generated from.",
  "look": "Look at what is missing under the contract: no arrow from ledger-api. The server does read the YAML, but through a path written in a POM, and Nx does not read POMs.",
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "role": "build", "label": "the contract" },
    { "role": "backend", "label": "the Maven project" },
    { "line": "dashed", "label": "implicit, declared by hand" }
  ],
  "nodes": [
    { "id": "web", "label": "ledger-web", "sub": "the app", "role": "frontend", "mono": true, "x": 0, "y": 30, "w": 120, "h": 44 },
    { "id": "client", "label": "api-client", "sub": "generated TS", "role": "frontend", "mono": true, "x": 185, "y": 30, "w": 120, "h": 44 },
    { "id": "contract", "label": "api-contract", "sub": "ledger-api.yaml", "role": "build", "mono": true, "x": 390, "y": 30, "w": 130, "h": 44 },
    { "id": "api", "label": "ledger-api", "sub": "Maven reactor", "role": "backend", "mono": true, "x": 390, "y": 150, "w": 130, "h": 44, "accent": true }
  ],
  "edges": [
    { "from": "web", "to": "client", "label": "static" },
    { "from": "client", "to": "contract", "label": "implicit", "style": "dashed" }
  ],
  "notes": [
    { "x": 0, "y": 160, "w": 360, "text": "No arrow: ledger-contract/pom.xml names the YAML file, and Nx never reads it." }
  ]
}
```

Lesson 27 wired the Java side: the POM of `ledger-contract` names the YAML file, and Maven generates the Java interfaces from it on every build. That is a real dependency, and it is invisible to Nx. Nx reads TypeScript imports and `project.json` files. A path inside a POM is, to Nx, text in a file it has no reason to open.

Arrows point from the user to the used. Read them backwards and they answer the question this lesson is about: **if I change this project, who could notice?** A change to `api-client` could break `ledger-web`, which uses it. A change to `ledger-web` can break nobody else, because no arrow points at it.

:::keyidea The graph is the plumbing plan
The project graph has one box per project and an arrow from each project to what it uses, found in imports or declared by hand. Read backwards, the arrows say who could notice a change. An arrow Nx does not know about is a pipe missing from the plan: work on one room will never send the inspector to the other.
:::

:::yourturn Reading the arrows
Use Figure 35.4. (a) Which line of which file gives Nx the arrow from `ledger-web` to `api-client`? (b) If you deleted `implicitDependencies` from `libs/api-client/project.json`, which line of the graph output would change, and how? (c) Why does no arrow point from `api-client` to `ledger-web`?
---
(a) The import of `provideApi` in the app's `app.config.ts`, listed above (and every other app file that imports from the same name). Nx resolves the name to a file inside the client's folder and draws the arrow.

(b) `api-client -> api-contract(implicit)` would become `api-client ->`, and Figure 35.4 would lose its dashed arrow. A contract change would then reach only `api-contract` itself.

(c) The arrow means "uses". The app imports the client; the client imports nothing from the app and does not know it exists.
:::

## Affected: retest the rooms the work touched

With the graph, Nx can answer "what could this change break?" without running anything. The command is `npx nx show projects --affected`. It looks at which files changed, finds the project each file belongs to, and follows the arrows backwards.

By default it works out the changed files by comparing your working folder with the main branch of your repository. The `--files` option names a file by hand instead, which is how you ask "what if I changed this?".

Start with Alice's account card, a template inside the app:

```text
$ npx nx show projects --affected --files=apps/ledger-web/src/app/accounts/account-card.html --json
["ledger-web"]
```

The file belongs to `ledger-web`, nothing points at `ledger-web`, so the answer is one project. Nx would not run a single Java test for this change, and it is right not to: nothing in the server can see a template.

Now the file that matters most in this workspace, the contract:

```text
$ npx nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml --json
["api-contract","api-client","ledger-web"]
```

The change spreads from the contract to the client (the dashed arrow) and from the client to the app (the solid one), and stops. `ledger-api` is missing. Yet lesson 29 renamed a field in this very file and watched the Java build fail at `ApiMapper.java`. An inspector who skips the server after a contract change is worse than no inspector, because you trust the green result.

:::trap "Not affected" is not "cannot break"
`nx affected` knows only the arrows in its graph. When it leaves a project out, it means "no arrow I know of leads there", and the missing pipe of Figure 35.4 is exactly such a case. Before you trust an affected list, ask whether every way one project reads another is either an import Nx can see or an arrow someone declared.
:::

### Drawing the missing arrow

The fix is the one lesson 29 used for the client: tell Nx in `apps/ledger-api/project.json` that the server depends on the contract.

```json apps/ledger-api/project.json (excerpt)
"implicitDependencies": ["api-contract"],
```

After that line, the same question gets the right answer, and the graph file gains `ledger-api -> api-contract(implicit)`:

```text
$ npx nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml --json
["api-contract","api-client","ledger-web","ledger-api"]
```

```diagram
{
  "figure": "35.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "One declared arrow is the difference between a contract change reaching three projects and reaching all four.",
  "look": "Look at ledger-api in each panel: dashed and skipped in (a), affected in (b). The only thing that changed between them is the crimson arrow.",
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "role": "build", "label": "the contract" },
    { "role": "backend", "label": "the Maven project" },
    { "box": "dashed", "label": "not affected" }
  ],
  "panels": [
    { "title": "(a) start of the lesson: you edit ledger-api.yaml", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "affected", "role": "frontend", "mono": true, "x": 0, "y": 20, "w": 130, "h": 44 },
        { "id": "client", "label": "api-client", "sub": "affected", "role": "frontend", "mono": true, "x": 195, "y": 20, "w": 130, "h": 44 },
        { "id": "contract", "label": "api-contract", "sub": "changed", "role": "build", "mono": true, "x": 390, "y": 20, "w": 130, "h": 44 },
        { "id": "api", "label": "ledger-api", "sub": "not affected", "role": "backend", "mono": true, "dashed": true, "x": 390, "y": 110, "w": 130, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "client" },
        { "from": "client", "to": "contract", "style": "dashed" }
      ]
    } },
    { "title": "(b) after implicitDependencies in ledger-api", "spec": { "type": "boxes",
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

The command that actually runs the work, rather than listing it, is `npx nx affected -t test`: run the test target of everything affected. Adding the same target to the listing question asks a sharper thing, "which test tasks are affected?", and that question still comes back without the server, even with the arrow in place. Why is the subject of the next section: in the version of Nx this course uses, a task is affected only when a changed file is among its inputs, and the server's tasks do not have any yet.

:::yourturn Predict the ripple
At the start of this lesson (no arrow from the server yet), predict what the affected question of this section prints when `--files` names (a) the client's job sheet, `libs/api-client/project.json`, (b) the POM of the server's core module, (c) the README in the workspace's top folder.
---
(a) `["api-client","ledger-web"]`: the file belongs to `api-client`, and the app uses the client.

(b) `["ledger-api"]`: a file inside `apps/ledger-api` belongs to that project, and nothing uses the server. Note that Nx does not know or care that this is the POM of one module; to Nx the whole folder is one project.

(c) `[]`: the top-level README belongs to no project, so nothing is affected. These are the outputs we got.
:::

## The cache: a certificate that stays valid while nothing changes

Affected answers "which projects might this change break". The cache answers a different question: "have I already done exactly this job?". Try it at the start of the lesson. Run the server's tests twice in a row, changing nothing in between:

```text
$ npx nx run ledger-api:test --output-style=static     # first time
Tests run: 73, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
Run duration: 4m 28s
Cache:        0/1 hit (0%)
$ npx nx run ledger-api:test --output-style=static     # again, nothing changed
Tests run: 73, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
Run duration: 21.0s
Cache:        0/1 hit (0%)
```

(Output shortened to the lines that matter. `nx run` followed by a task name is the long form of the familiar test command, and `--output-style=static` asks for plain output.) The first run was slow because the machine was busy with other builds; the timing to look at is the second. It did 21 seconds of work, compiling and running all 73 tests, to reach the same answer as the first, and Nx's summary says why: zero hits, nothing was taken from a cache. Nothing it read had changed, so nothing it could print could have changed either. That is the inspector re-inspecting a room nobody has touched since last week.

The renovation picture gives the rule. A room's inspection certificate stays valid for as long as the room is unchanged. Change one tile, and the certificate is void. So the question is never "when was this inspected?" but "is this room exactly as it was when it was inspected?". For a task, the room is its **inputs**: every file and setting whose contents can change the task's result.

### The fingerprint

You have met this mechanism once already. Lesson 29 pictured it, for the one generate target, as the print shop's drawer labelled with a fingerprint of the order. The inspection certificate is the same mechanism seen across the whole house: one certificate per task, valid while that task's inputs are unchanged.

To answer "exactly as it was" quickly, Nx computes the hash of the inputs, lesson 29's fingerprint, before running anything. A hash is a short fingerprint calculated from the contents of the inputs: the same contents always give the same fingerprint, and changing any byte of any input gives a different one. If you know Python's `functools.cache`, which remembers a function's result for each set of arguments it has seen, the idea is the same, with two differences: the "arguments" are file contents, and the remembered results are kept on disk, so they survive closing the terminal.

The Nx docs list what goes into the fingerprint: "Project source files and files from project dependencies", "Relevant workspace configuration", "Versions of external dependencies", "Runtime values, such as the operating system and CPU architecture" and "Command-line arguments passed to the task". A task opts in with three keys on its target:

- **`"cache": true`** turns caching on for this task.
- **`"inputs"`** lists the files and values that make up the fingerprint.
- **`"outputs"`** names the folders the task writes and Nx should store, so they can be put back later.

These are the three keys lesson 29 put on the generator's target, with the same meanings. Here they go on the server's targets. This is the `test` target of `apps/ledger-api/project.json` after this lesson:

```json apps/ledger-api/project.json (the test target)
"test": {
  "executor": "nx:run-commands",
  "cache": true,
  "inputs": ["maven", "^production"],
  "outputs": ["{projectRoot}/*/target/surefire-reports"],
  "options": {
    "cwd": "apps/ledger-api",
    "command": "./mvnw -B -ntp test"
  }
},
```

The executor and options lines are lesson 20's: run this command in that folder. The three new lines are what this section is about. The output folder, `surefire-reports`, is where Maven's test runner writes each module's test results.

### Named lists of inputs

The two entries in the inputs list are names, not files. Writing the same file list into every target would be tedious and easy to get wrong, so `nx.json`, the workspace's settings file, defines named lists once, and targets refer to them by name. Two names were already there, and this lesson adds a third:

```jsonc nx.json (namedInputs, after this lesson)
"namedInputs": {
  "default": ["{projectRoot}/**/*", "sharedGlobals"],    // every file of the project
  "production": [
    "default",
    "!{projectRoot}/.eslintrc.json",
    "!{projectRoot}/eslint.config.mjs",
    "!{projectRoot}/**/*.spec.ts",                       // new: a test file cannot change the shipped app
    "!{projectRoot}/tsconfig.spec.json"                  // new
  ],
  "maven": [                                             // new: the files ./mvnw reads
    "{projectRoot}/**/pom.xml",
    "{projectRoot}/**/src/**/*",
    "{projectRoot}/.mvn/**/*",
    "{projectRoot}/mvnw",
    { "env": "JAVA_HOME" }                               // which JDK: another JDK, another result
  ],
  "sharedGlobals": []
},
```

Read the patterns as file globs, like the ones Python's glob module takes: two stars mean "any depth of folders". `{projectRoot}` stands for the project's own folder, so the same list works for any project.

A pattern that starts with an exclamation mark takes files away. So:

- **`default`** is every file in the project's folder.
- **`production`** is `default` minus the files that cannot change what ships: lint settings and test files. Editing a spec should rerun the tests, never the build.
- **`maven`** is exactly what Maven reads in the server: every POM, every module's source folder, the wrapper and its settings, and the value of `JAVA_HOME`, the setting that says which Java installation to use.

`maven` deliberately leaves out each module's `target` folder. That folder is what Maven writes, and an output must never be an input, or every run would invalidate its own certificate.

### `^`: the files of what I depend on

One symbol remains: the `^` in `"^production"`. It means "of my dependencies": the `production` files of every project this one has an arrow to. The Nx inputs reference puts it as: `^production` "references the named input from all project dependencies".

This is where the graph and the cache meet. The server's only arrow, after this lesson, goes to `api-contract`. So `^production` for `ledger-api` means "the contract's files", and the YAML becomes part of the fingerprint of every server task. That also answers the question left open in the last section. With `"^production"` in its inputs, `ledger-api:test` is an affected task after a contract change:

```text
$ npx nx show projects --affected -t test --files=libs/api-contract/openapi/ledger-api.yaml --json
["ledger-api","ledger-web"]
```

```diagram
{
  "figure": "35.6",
  "type": "boxes",
  "width": 520,
  "caption": "Everything that can change the result of ledger-api:test is folded into one fingerprint, and that fingerprint is the key under which the result is stored.",
  "look": "Look at the crimson input: the contract enters the server's fingerprint only through ^production, which follows the arrow drawn in Figure 35.5. Without the arrow, ^production would have nothing to follow.",
  "legend": [
    { "role": "build", "label": "inputs" },
    { "role": "infra", "label": "the cache on disk" }
  ],
  "nodes": [
    { "id": "maven", "label": "maven", "sub": "POMs · src · mvnw", "role": "build", "mono": true, "x": 0, "y": 0, "w": 180, "h": 40 },
    { "id": "prod", "label": "^production", "sub": "the contract's files", "role": "build", "mono": true, "accent": true, "x": 0, "y": 52, "w": 180, "h": 40 },
    { "id": "env", "label": "env JAVA_HOME", "sub": "which JDK", "role": "build", "mono": true, "x": 0, "y": 104, "w": 180, "h": 40 },
    { "id": "cmd", "label": "command + settings", "sub": "./mvnw -B -ntp test", "role": "build", "x": 0, "y": 156, "w": 180, "h": 40 },
    { "id": "ext", "label": "npm package versions", "sub": "package-lock.json", "role": "build", "x": 0, "y": 208, "w": 180, "h": 40 },
    { "id": "hash", "label": "hash", "sub": "fingerprint", "role": "neutral", "x": 225, "y": 104, "w": 80, "h": 40 },
    { "id": "cache", "label": "local cache", "sub": "~/.nx/<id>/cache", "role": "infra", "mono": true, "x": 390, "y": 104, "w": 130, "h": 40 }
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

The last input in Figure 35.6 is a surprise worth knowing. Unless a target says otherwise, Nx adds the versions of every npm package in the workspace to every fingerprint, the Java server's included. So an npm upgrade, which changes `package-lock.json`, also invalidates the server's cached tests. The affected docs say it directly: "By default, a change to your package manager's lock file affects every task." How to narrow that is lookup.

:::keyidea One list answers two questions
A task's inputs answer both of Nx's questions. Affected asks "did a changed file land in this task's inputs?"; the cache asks "have I seen this exact fingerprint of the inputs before?". Both read the same list, so a missing input breaks both at once: the task is skipped when it should run, and replayed when it should rerun.
:::

The two halves of the fix also explain each other. The arrow alone (`implicitDependencies`) puts the server on the list of affected **projects**. The inputs alone would have nothing to follow, because `^` walks the arrows. Only both together make the contract part of the server's tasks. The affected docs say the same about Nx's current behaviour: "Nx selects a task when your change touches one of its inputs, not by the task hierarchy in the task graph." Older versions of Nx (23 and earlier) reran every task of an affected project; this course uses Nx 24, which selects task by task.

:::worked One template edit, five tasks
After a run in which everything has been cached, you add a tooltip ("Balance under 10.00") to the "Low balance" badge in Alice's account card template, `account-card.html`, and run `npx nx run-many -t build test`, which asks for build and test in every project that has them. Nx lists five tasks: the two web tasks, the two server tasks, and the generator's task, which lesson 29 made run before every web task. For each, is the edited file among its inputs, and what does Nx do?

**Solution.** Go task by task and ask only "is `account-card.html` in this task's inputs?".

| Task | Its inputs | Contains the template? | Fingerprint | What Nx does |
|---|---|---|---|---|
| `api-client:generate` | the contract, the generator's settings | no | unchanged | replays from the cache |
| `ledger-api:build` | `maven`, `^production` | no | unchanged | replays from the cache |
| `ledger-api:test` | `maven`, `^production` | no | unchanged | replays from the cache |
| `ledger-web:build` | `production`: every app file except tests | yes | new | runs the Angular build |
| `ledger-web:test` | `default`: every app file | yes | new | runs the Angular tests |

When we ran it, Nx's summary said 3 of 5 tasks were cache hits and the run took 3.8 s. Reverting the edit and running again gave 5 of 5 hits in 54 ms: the old fingerprints were still stored, so the old results came back too.
:::

:::yourturn A test file is not the app
Commit first. Then add a comment line to `apps/ledger-web/src/app/accounts/account-card.spec.ts` (your lesson-25 spec) and run `npx nx run-many -t build test` again. (a) Which of `ledger-web:build` and `ledger-web:test` runs, and which is replayed? (b) What would the `nx.json` from the start of this lesson have done? (c) Why is leaving test files out of the build's inputs safe? Undo the edit afterwards with `git checkout -- apps/ledger-web/src/app/accounts/account-card.spec.ts`.
---
(a) Only `ledger-web:test` runs. The build's inputs are `production`, which now subtracts every file ending in .spec.ts, so its fingerprint did not change. Our run marked the web build "[local cache]" and reported 4 of 5 hits.

(b) It would have rebuilt the app too. At the start of the lesson `production` did not subtract test files, and `--files=…/account-card.spec.ts -t build` listed `ledger-web`.

(c) The Angular build starts from `main.ts` and follows imports from there; no shipped file imports a `*.spec.ts`. A test file cannot change a byte of what the build produces. The tests use `default`, which keeps the specs, so a spec edit still reruns them.
:::

## A hit replays the result; it does not run anything

What does Nx do when it finds a fingerprint it has seen? It does not run the command at all. A cache entry holds three things, in the docs' words: "Terminal output written to standard output and standard error", the files matched by the target's `outputs`, and "The task hash that identifies the entry". And: "On a cache hit, Nx restores the cached output files and prints the stored terminal output."

On this machine the entries live in your home folder, under `~/.nx/<workspace id>/cache`: one folder per fingerprint, plus a folder of stored terminal output.

```diagram
{
  "figure": "35.7",
  "type": "boxes",
  "width": 520,
  "caption": "Every cacheable task goes through the same two steps, and only a fingerprint Nx has never seen lets the real command start.",
  "look": "Look at the crimson branch: on a hit the Maven box is never entered. The test counts and BUILD SUCCESS in your terminal are the ones stored by an earlier run.",
  "legend": [
    { "role": "build", "label": "Nx" },
    { "role": "backend", "label": "Maven runs" },
    { "role": "infra", "label": "restored from disk" }
  ],
  "nodes": [
    { "id": "run", "label": "nx run", "sub": "ledger-api:test", "role": "build", "mono": true, "x": 0, "y": 70, "w": 110, "h": 44 },
    { "id": "hash", "label": "hash", "sub": "the inputs", "role": "build", "x": 150, "y": 70, "w": 80, "h": 44 },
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
With this lesson's changes in place, run `ledger-api:test` once with the cache bypassed, then once normally. What is stored after the first run, and what happens in the second?

**Solution.** `--skip-nx-cache` tells Nx to run the command whatever the cache holds.

| Run | Command | Fingerprint looked up? | What happened | Nx's summary |
|---|---|---|---|---|
| 1 | `npx nx run ledger-api:test --skip-nx-cache` | no | Maven compiled and ran every module's tests; Nx stored the reports and the output under the fingerprint | `Run duration: 29.5s` |
| 2 | `npx nx run ledger-api:test` | yes, found | the stored `surefire-reports` folders were put back and the stored output printed | `Run duration: 23ms`, `Cache: 1/1 hit (100%)` |

Run 2 printed `Nx read the output from the cache instead of running the command for 1 out of 1 tasks.` above Maven's familiar `BUILD SUCCESS`. The timestamps inside that Maven output were the first run's, to the millisecond, because it was the first run's output. The whole command took about a second by the wall clock, almost all of it Nx starting up. Across our sessions the uncached run took between 14 and 30 seconds, depending on how busy the machine was; the hit was always under 25 ms.
:::

Scale it so that the hit takes one second, and the size of the saving becomes visible:

| Operation | Really | If the hit took 1 second |
|---|---|---|
| `ledger-api:test`, cache hit | 23 ms | 1 second |
| `ledger-api:test`, Maven actually runs | 29.5 s | about **21 minutes** |
| all five tasks of `run-many -t build test`, all hits | 55 ms | 2.4 seconds |

The middle row is the one to remember: 29.5 s ÷ 0.023 s ≈ 1,283, and 1,283 seconds is 21 minutes. Figure 35.8 shows the same comparison for the whole `run-many` command.

```diagram
{
  "figure": "35.8",
  "type": "timeline",
  "width": 520,
  "caption": "A run of every build and test task with nothing cached is dominated by the Java tests; the same command with everything cached finishes before the first tick.",
  "look": "Look at the marker at zero: all five tasks of the cached run finished in 55 ms, so the crimson bar, 20.4 s of Maven in this session, never happens. (Each bar was timed alone with the cache bypassed and drawn overlapping, as Nx runs up to three tasks at once.)",
  "axis": "seconds, each task timed alone",
  "legend": [ { "role": "build", "label": "generator" }, { "role": "frontend", "label": "Angular tasks" }, { "role": "backend", "label": "Maven tasks" } ],
  "ticks": [0, 5, 10, 15, 20],
  "markers": [ { "t": 0, "label": "cached: 5/5 hits, 55 ms" }, { "t": 20.4, "label": "uncached done" } ],
  "rows": [
    { "label": "api-client:generate", "segments": [ { "from": 0, "to": 2.0, "role": "build" } ] },
    { "label": "ledger-web:build", "segments": [ { "from": 2.0, "to": 4.1, "role": "frontend" } ] },
    { "label": "ledger-web:test", "segments": [ { "from": 2.0, "to": 5.1, "role": "frontend" } ] },
    { "label": "ledger-api:build", "segments": [ { "from": 0, "to": 4.0, "role": "backend" } ] },
    { "label": "ledger-api:test", "segments": [ { "from": 0, "to": 20.4, "label": "./mvnw test", "role": "backend", "accent": true } ] }
  ]
}
```

### When a hit is safe, and when it is not

A replayed result is exactly as trustworthy as the inputs list. If every file and setting the command reads is in the inputs, then an unchanged fingerprint means unchanged ingredients, and a deterministic job given the same ingredients produces the same result: replaying it loses nothing. That is why a hit is safe, and it is the whole argument.

It stops being safe the moment the list is incomplete. Suppose someone adds a `config/` folder beside `src/` in a server module, and a test reads a file from it. `maven` does not list `config/`, so editing that file leaves the fingerprint unchanged, and Nx replays yesterday's green result for code that now fails. Nothing warns you. The same applies to anything outside the files: a test that calls a real service on the network, or reads the clock, is not a pure function of its inputs, and its cached result can be stale.

:::trap A replayed log is not a fresh run
A cache hit prints Maven's log, the test counts and `BUILD SUCCESS`, and nothing ran. That is correct when the inputs list everything the command reads, and silently wrong when they do not. When a result looks suspicious, run the task with `--skip-nx-cache` to force a real run, or empty the cache with `npx nx reset`. The course's checks for the server's lessons call `./mvnw` directly, so they never see a cached result.
:::

Some targets should never be cached at all. `serve` starts a server that keeps running; there is no finished result to store and replay. `clean` deletes folders; replaying "deleted" would delete nothing. Both stay as they are.

:::yourturn What the fingerprint covers
After this lesson's task, run `npx nx run ledger-api:validate` until it is a hit. Then predict hit or miss for each case on its own: (a) you run the same command with `JAVA_HOME=/x` in front of it; (b) you edit the README in the top folder, then run it; (c) you add a comment line to the contract file, run it, then delete the line and run it again.
---
(a) Miss. `JAVA_HOME` is an input (the `env` entry in `maven`), so another value gives another fingerprint. Maven then fails, because `/x` is not a Java installation; the miss is what lets you see that.

(b) Hit. The top-level README belongs to no project and is not among the server's inputs.

(c) Miss, then hit. The comment changes the contract's contents, which reach the server's fingerprint through `^production`. Deleting it restores the old contents, therefore the old fingerprint, and the result stored for it. The cache does not know or care that the comment changed nothing in the generated code: it compares bytes, not meaning. This lesson's third check does exactly this experiment.
:::

:::tryit With your assistant: caching a new target
**Predict first.** Ask your assistant: "Make the `build` target of my Maven project in `apps/ledger-api/project.json` cacheable in Nx." Before reading the answer, write down the three keys it must add and the one input that is easiest to forget.

**Where to look.** The answer should add the three caching keys. Check the inputs against the question "what does the build command read?": the POMs, every module's source folder, the wrapper, the JDK, and the contract (through `^production`, which only works if the arrow to the contract exists). An answer whose inputs are "every file in the project" includes the target folders, so every build voids its own certificate; an answer with no contract in the inputs replays a stale build after a contract change. And check that the outputs point at the target folders, or a hit restores nothing.
:::

## Tasks wait for the tasks they need

One question is left: in what order do tasks run? Nx turns the project graph into a **task graph**: one box per task, with an arrow from a task to every task that must finish before it starts. The arrows come from a target's `dependsOn`. Lesson 29 wrote one: before `ledger-web:build`, run `api-client:generate`, because the app cannot compile against a client that does not exist yet.

This lesson adds a general rule to `nx.json`, in the `targetDefaults` section, which holds settings applied to every target of a given name unless a `project.json` says otherwise:

```json nx.json (targetDefaults, the new entry)
"build": { "dependsOn": ["^build"] },
```

Read it with the `^` you know from inputs: "before building a project, build the projects it depends on". The Nx docs put it as: "before it can build `mylib` it needs to make sure that `mylib`'s dependencies are built as well." It is the same idea as the reactor building `ledger-core` before `ledger-app`, written once for the whole workspace.

```diagram
{
  "figure": "35.9",
  "type": "boxes",
  "width": 520,
  "caption": "The task graph for run-many -t build test: the web tasks wait for the generator, and ledger-api:build now asks for its dependency's build, which does not exist yet.",
  "look": "Look at the crimson arrow into the dashed box. ^build follows the new arrow to api-contract and finds no build target there, so today it runs nothing; it starts doing work in lesson 36.",
  "legend": [
    { "role": "build", "label": "task" },
    { "box": "dashed", "label": "target does not exist" }
  ],
  "nodes": [
    { "id": "wb", "label": "ledger-web:build", "role": "build", "mono": true, "x": 0, "y": 0, "w": 130, "h": 40 },
    { "id": "wt", "label": "ledger-web:test", "role": "build", "mono": true, "x": 0, "y": 80, "w": 130, "h": 40 },
    { "id": "gen", "label": "api-client:generate", "role": "build", "mono": true, "x": 230, "y": 40, "w": 140, "h": 40 },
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

Today the rule has nothing to do. The server's only dependency is the contract, and the contract has no `build` target, so Nx finds nothing to run first. The rule is written now because lesson 36 splits the Angular app into libraries that each have a build, and from then on `^build` builds them in the right order without anyone listing them.

:::trap dependsOn is not what makes a task affected
`dependsOn` orders tasks that have already been chosen; it never chooses them. The docs say it plainly: "dependsOn alone doesn't make a task affected." That is why `ledger-api:test` needed `^production` in its inputs even after the arrow existed. When you wonder why a task did or did not run, look at its inputs; when you wonder why it ran before or after another, look at `dependsOn`.
:::

## Your task

:::recipe Teach Nx about the server: one arrow, three cacheable targets, one rule
Work in `practice/`, the top folder of the workspace; every command below runs there. This lesson changes two settings files and no Java or TypeScript.

1. Start the lesson. Open the Build tab and press Start lesson. This lesson adds no files to your repository; its checks live in the course.

2. See what is missing. Press **Check my work** (or run `npm run check -- 35` in the course folder). The first check lists the missing named inputs and reports that `ledger-api` is not affected by a contract change.

3. Edit `nx.json`. Replace its `namedInputs` block with the listing in "Named lists of inputs" (without the `//` comments: `nx.json` is plain JSON). Then add the entry from "Tasks wait for the tasks they need" as the first entry inside `targetDefaults`, keeping the two Angular entries after it. This gives the workspace the `maven` list, leaves test files out of `production`, and makes every build build its dependencies first.

4. Replace the whole of `apps/ledger-api/project.json` with:

   ```json apps/ledger-api/project.json
   {
     "name": "ledger-api",
     "$schema": "../../node_modules/nx/schemas/project-schema.json",
     "projectType": "application",
     "sourceRoot": "apps/ledger-api",
     "tags": [],
     "implicitDependencies": ["api-contract"],
     "targets": {
       "validate": {
         "executor": "nx:run-commands",
         "cache": true,
         "inputs": ["maven", "^production"],
         "outputs": [],
         "options": { "cwd": "apps/ledger-api", "command": "./mvnw -B -ntp validate" }
       },
       "build": {
         "executor": "nx:run-commands",
         "cache": true,
         "inputs": ["maven", "^production"],
         "outputs": ["{projectRoot}/*/target"],
         "options": { "cwd": "apps/ledger-api", "command": "./mvnw -B -ntp -DskipTests package" }
       },
       "test": {
         "executor": "nx:run-commands",
         "cache": true,
         "inputs": ["maven", "^production"],
         "outputs": ["{projectRoot}/*/target/surefire-reports"],
         "options": { "cwd": "apps/ledger-api", "command": "./mvnw -B -ntp test" }
       },
       "serve": {
         "executor": "nx:run-commands",
         "continuous": true,
         "options": { "cwd": "apps/ledger-api", "command": "./mvnw -B -ntp -pl ledger-app -am spring-boot:run" }
       },
       "clean": {
         "executor": "nx:run-commands",
         "options": { "cwd": "apps/ledger-api", "command": "./mvnw -B -ntp clean" }
       }
     }
   }
   ```

   The commands are the ones you had; what is new is the arrow to the contract and the three caching keys on `validate`, `build` and `test`. `validate` writes nothing worth keeping, so its `outputs` list is empty. `serve` and `clean` stay uncached, and `build` gets no `dependsOn` of its own: it takes `^build` from `nx.json`. The other top lines are the ones the file already had; `tags` stays empty until lesson 38.

5. Check the graph:

   ```bash
   npx nx show projects --affected --files=libs/api-contract/openapi/ledger-api.yaml --json
   npx nx show projects --affected -t test --files=libs/api-contract/openapi/ledger-api.yaml --json
   ```

   The first should list all four projects; the second `["ledger-api","ledger-web"]`. If the second lacks `ledger-api`, the `"^production"` input is missing.

6. Watch the cache. Run `npx nx run ledger-api:validate --output-style=static` twice. The second run should end with `Nx read the output from the cache instead of running the command`.

7. Press **Check my work**. The checks read your settings as Nx resolves them, ask the two affected questions of step 5, confirm the cache hit of step 6, and then edit the contract, expect a miss, restore it and expect a hit.
:::

## Takeaways

1. A monorepo holds several projects in one repository, so one change can need several of them rebuilt and retested; Nx is the task runner that decides which, and it builds nothing itself: it starts Maven, Angular's builder or the generator, the way the reactor orders modules inside the Java server.
2. The project graph has an arrow from each project to what it uses, found in imports or declared with `implicitDependencies`; a change spreads backwards along the arrows, and an arrow Nx cannot see (a path in a POM) must be declared, or affected silently skips a project that can break.
3. A task's inputs are its fingerprint: affected selects the tasks whose inputs contain a changed file, and a cache hit restores the stored outputs and log without running anything, which is safe exactly when the inputs list everything the command reads.

## Suggested reading

- [Nx — How Nx works](https://nx.dev/docs/getting-started/how-nx-works): the project graph, the task graph and the cache on one page, in Nx's own words.
- [Nx — Explore your workspace](https://nx.dev/docs/features/explore-graph): `nx graph` in the browser and as a file; worth opening once on your own workspace.
- [Nx — Cache task results](https://nx.dev/docs/features/cache-task-results): what the fingerprint contains and what a hit restores; the source of this lesson's quotes.
- [Nx — Run only tasks affected by a change](https://nx.dev/docs/features/ci-features/affected): task-by-task selection, the default comparison with `main`, and the lock-file rule.
- [Nx — Inputs reference](https://nx.dev/docs/reference/inputs): every kind of input (`!`, `^`, `env` and the rest); lookup, for the day a target reads something unusual.
- [Nx — nx.json reference](https://nx.dev/docs/reference/nx-json): `namedInputs` and `targetDefaults`, including which default wins when several apply.
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): `implicitDependencies`, `dependsOn` and `outputs`.
- [Nx — Commands reference](https://nx.dev/docs/reference/nx-commands): `nx show`, `nx affected`, `nx reset`.
