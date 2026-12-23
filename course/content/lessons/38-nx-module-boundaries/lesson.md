---
id: "38"
slug: "38-nx-module-boundaries"
title: "Module boundaries"
phase: 6
minutes: 85
format: 3
concepts:
  - { name: "Nx — Enforce module boundaries", url: "https://nx.dev/docs/features/enforce-module-boundaries" }
  - { name: "Nx — Tag in multiple dimensions", url: "https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions" }
  - { name: "Nx — Enforce module boundaries rule (options)", url: "https://nx.dev/docs/kb/enforce-module-boundaries" }
  - { name: "TypeScript — Type compatibility (structural typing)", url: "https://www.typescriptlang.org/docs/handbook/type-compatibility.html" }
files:
  - "eslint.config.mjs"
  - "apps/ledger-web/project.json"
  - "apps/ledger-api/project.json"
  - "libs/api-client/project.json"
  - "libs/api-contract/project.json"
  - "libs/web/data-access/project.json"
  - "libs/web/feature-accounts/project.json"
  - "libs/web/feature-auth/project.json"
  - "libs/web/ui/project.json"
  - "libs/web/ui/package.json"
  - "libs/web/ui/src/index.ts"
  - "libs/web/ui/src/lib/account.ts"
  - "libs/web/ui/src/lib/account-card.ts"
  - "libs/web/ui/src/lib/account-list.ts"
  - "libs/web/ui/src/lib/account-card.spec.ts"
prereqs: ["37"]
figures: 6
deferred:
  - { what: "where each project's `lint` target comes from, although no project.json declares it", where: "lesson 39" }
  - { what: "the tags the experimental Maven plugin adds by itself (`maven:…`)", where: "lesson 39" }
  - { what: "a tag and a rule for the notifications service (`type:service`)", where: "lesson 40" }
---

After lesson 37, Ledger's frontend is a thin shell and four libraries: `web-ui` with the panels, `web-data-access` with the runners and stores, and the two feature libraries that hold the pages. The folder names promise an order: pages use panels and runners, panels draw what they are given and know nothing about the server. Nothing checks that promise. Any library may import any other, and one of them already breaks it. This lesson writes the promise down as rules the tools enforce: every project gets two labels, one file turns the labels into rules about who may import whom, and the lint step refuses an import that breaks them. You will read the refusal, decide whether the code or the rule is wrong, and fix the one place in Ledger where the code is. Ledger's behaviour does not change.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "web-libs",
  "builtThrough": "38",
  "figure": "38.1",
  "caption": "This lesson adds no code to any box of the workspace; it adds rules about which arrows between the web projects may exist.",
  "look": "Look at the crimson box, `libs/web/*`: the rules are mostly about the libraries that lessons 36 and 37 cut out of the app, and the arrows between them and the app. The server's box gets a label too, but, as the last section shows, the rule cannot see inside it."
}
```

Figure 38.1 is the workspace map again. The new rules live in one file at the top of the workspace, beside every box, and they speak about the arrows between the web projects that lessons 36 and 37 created.

## The order exists only in the folder names

Lessons 36 and 37 used the picture of rooms with doors. Each library is a room; its `index.ts` is its one door; another project can use a library only by coming in through that door, and Nx draws one arrow in the project graph per room that does.

Now picture a house in which every room has a door to every other room, and the only thing that says "the nursery does not open onto the workshop" is the name painted on each door. Nobody would notice the first time someone cut a door through. That is Ledger's frontend today. Here are the arrows Nx draws at the start of this lesson (from `npx nx graph --file=graph.json`):

```diagram
{
  "figure": "38.2",
  "caption": "At the start of lesson 38 the project graph already has the layered shape, and one arrow points from the panels into the runners.",
  "look": "Look at the crimson arrow: AccountCard imports the Account type from data-access, so a panel that only draws a card depends on the library that holds the store, the HTTP calls and the generated client. Nothing in the workspace marks that arrow as different from the others.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular project" },
    { "role": "backend", "label": "Spring Boot" },
    { "role": "build", "label": "OpenAPI contract" },
    { "line": "dashed", "label": "lazy or implicit arrow" }
  ],
  "nodes": [
    { "id": "web", "label": "ledger-web", "role": "frontend", "mono": true, "x": 185, "y": 0, "w": 150, "h": 40 },
    { "id": "fa", "label": "web-feature-accounts", "role": "frontend", "mono": true, "x": 20, "y": 90, "w": 180, "h": 40 },
    { "id": "fu", "label": "web-feature-auth", "role": "frontend", "mono": true, "x": 330, "y": 90, "w": 170, "h": 40 },
    { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 0, "y": 190, "w": 110, "h": 40 },
    { "id": "da", "label": "web-data-access", "role": "frontend", "mono": true, "x": 200, "y": 190, "w": 160, "h": 40 },
    { "id": "client", "label": "api-client", "role": "frontend", "mono": true, "x": 200, "y": 280, "w": 160, "h": 40 },
    { "id": "api", "label": "ledger-api", "role": "backend", "mono": true, "x": 400, "y": 280, "w": 120, "h": 40 },
    { "id": "contract", "label": "api-contract", "role": "build", "mono": true, "x": 290, "y": 370, "w": 150, "h": 40 }
  ],
  "edges": [
    { "from": "web", "to": "fa", "style": "dashed" },
    { "from": "web", "to": "fu", "style": "dashed" },
    { "from": "web", "to": "da" },
    { "from": "fa", "to": "ui" },
    { "from": "fa", "to": "da" },
    { "from": "fu", "to": "da" },
    { "from": "ui", "to": "da", "label": "Account", "mono": true, "style": "accent" },
    { "from": "da", "to": "client" },
    { "from": "client", "to": "contract", "style": "dashed" },
    { "from": "api", "to": "contract", "style": "dashed" }
  ],
  "notes": [ { "x": 0, "y": 420, "w": 520, "text": "Not drawn: ledger-web and both features also import api-client directly." } ]
}
```

Most arrows point down, from pages to panels and runners, from runners to the generated client, from the client to the contract. One points sideways and wrong: `web-ui → web-data-access`. Lesson 36 wrote it on purpose. `AccountCard` needed a type describing an account, the type already lived in data-access, and importing it there is what almost everyone writes first. It compiles, the tests pass, and the card now depends on the room that holds the store and the HTTP calls. If the panels ever need to be reused somewhere without Ledger's server, that arrow comes along.

**But why care, if it works?** Because arrows are what Nx reasons with. Lesson 35's `affected` follows them backwards: while `web-ui` points at `web-data-access`, every change to the store also re-runs the panels' tests. And an arrow added once is copied: the next person who needs something from data-access inside a panel sees that the card already does it.

## A rule that reads every import: the lint step

Something must look at every import and say "this door may not be opened". That is a job for a **linter**: a program that reads source code without running it and reports patterns the team has decided against. If you have used `ruff` or `flake8` on Python code, you have used a linter.

For TypeScript the standard linter is **ESLint**. The lint step you ran in lessons 36 and 37, to fill in the libraries' package lists, was ESLint at work.

Each project has a target called `lint`. Where it comes from is lesson 39's subject; for now read `npx nx lint web-ui` as "run ESLint over the ui library".

ESLint itself knows nothing about Nx projects. Nx ships an extra ESLint rule, **`@nx/enforce-module-boundaries`**, which takes every import it finds, works out which project the import leads to through the project graph, and checks that arrow against rules you write. The rule has been switched on in the workspace's root `eslint.config.mjs` since the workspace was created. It has never complained because its only rule says yes to everything:

```js eslint.config.mjs (excerpt, at the start of the lesson)
'@nx/enforce-module-boundaries': [
  'error',
  {
    enforceBuildableLibDependency: true,
    allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
    depConstraints: [
      { sourceTag: '*', onlyDependOnLibsWithTags: ['*'] },
    ],
  },
],
```

Read the whole block as "the boundary rule, reporting errors, with one house rule: anyone may open any door". The first two settings inside it are boilerplate for now: one is lesson 36's rule that a buildable library may only import buildable ones, the other exempts ESLint's own config files.

The line to own is the entry in the list, a **dependency constraint**. It has two halves. The first half says which projects the rule is about; the second says which projects they may import.

Both halves are written in terms of labels called tags, and the `*` in both means "any". So the one rule reads: any project may import any project.

:::keyidea The rule enforces only what you write down
The boundary rule already runs on every lint, sees every import and knows the whole project graph. It forbids nothing until you write a constraint that forbids something. House rules work the same way: rooms are separate long before anyone writes "children may not enter the workshop" on the door.
:::

## A tag is a label on the door; a constraint is a house rule

A **tag** is a free-form label in a project's `project.json`, a line such as `"tags": ["type:ui", "scope:web"]`. Nx attaches it to the project's box in the graph and does nothing else with it.

The shape "name, colon, value" is only a habit. The Nx guide on tagging recommends one tag per question you want to ask about a project, and Ledger asks two:

| Dimension | Question it answers | Values in Ledger |
|---|---|---|
| `type:` | what kind of room is this? | `app`, `feature`, `ui`, `data-access`, `client`, `contract`, `api` |
| `scope:` | which side of the system is it on? | `web`, `api`, `shared` |

Each of the eight projects gets one label of each kind:

| Project | Tags |
|---|---|
| `ledger-web` | `type:app`, `scope:web` |
| `web-feature-accounts`, `web-feature-auth` | `type:feature`, `scope:web` |
| `web-ui` | `type:ui`, `scope:web` |
| `web-data-access` | `type:data-access`, `scope:web` |
| `api-client` | `type:client`, `scope:web` |
| `api-contract` | `type:contract`, `scope:shared` |
| `ledger-api` | `type:api`, `scope:api` |

In the house picture, the tag is the sign on the door ("workshop", "nursery"), and a constraint is a house rule written in terms of signs: "rooms signed *nursery* may only open doors into rooms signed *nursery* or *bathroom*". The rule never names a particular room, so a new room obeys the rules as soon as it has a sign.

Ledger's house rules replace the catch-all with ten constraints, one for every tag in use. You will paste them in the task; the part to own is what each line permits, not how to type it.

```js eslint.config.mjs (the ten constraints, as the answer key has them)
depConstraints: [
  // Dimension 1 — type: what KIND of project is it? Arrows only point down the layers.
  {
    sourceTag: 'type:app',
    onlyDependOnLibsWithTags: ['type:feature', 'type:ui', 'type:data-access', 'type:client'],
  },
  {
    sourceTag: 'type:feature',
    onlyDependOnLibsWithTags: ['type:ui', 'type:data-access', 'type:client'],
  },
  // Presentation knows nothing about state, HTTP or the generated client.
  { sourceTag: 'type:ui', onlyDependOnLibsWithTags: ['type:ui'] },
  {
    sourceTag: 'type:data-access',
    onlyDependOnLibsWithTags: ['type:data-access', 'type:client'],
  },
  { sourceTag: 'type:client', onlyDependOnLibsWithTags: ['type:contract'] },
  { sourceTag: 'type:api', onlyDependOnLibsWithTags: ['type:contract'] },
  { sourceTag: 'type:contract', onlyDependOnLibsWithTags: [] },
  // Dimension 2 — scope: which SIDE of the system? Web and API only meet in scope:shared (the contract).
  { sourceTag: 'scope:web', onlyDependOnLibsWithTags: ['scope:web', 'scope:shared'] },
  { sourceTag: 'scope:api', onlyDependOnLibsWithTags: ['scope:api', 'scope:shared'] },
  { sourceTag: 'scope:shared', onlyDependOnLibsWithTags: ['scope:shared'] },
],
```

Read the `type:` block from the top and it is the layering of Figure 38.2 as a list: the app may use features, panels, runners and the client; a feature may use panels, runners and the client, but not another feature; panels may use only other panels; runners may use other runners and the client; the client may use only the contract; the contract uses nothing. The `scope:` block says something different: the web side and the server side meet only in what is shared, the contract.

One fact about how the rules combine is worth owning, because it decides every verdict: **a project with two tags must pass every constraint that matches either tag**. `web-data-access` is checked once as `type:data-access` and once as `scope:web`, and an import is allowed only if both checks pass. We confirmed it by giving `api-client` the label `scope:api` for a moment: lint in data-access then failed with `A project tagged with "scope:web" can only depend on libs tagged with "scope:web", "scope:shared"`, although its type rule was still satisfied.

```diagram
{
  "figure": "38.3",
  "caption": "The type constraints allow arrows only downward through the layers; an import from the panels into a page would point upward.",
  "look": "Look at the crimson arrow: it is the only upward arrow in the figure, and the next section provokes exactly that import. The small loop on type:ui is the whole of the panels' allowance.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "web projects" },
    { "role": "backend", "label": "Spring Boot" },
    { "role": "build", "label": "contract" },
    { "line": "accent", "label": "forbidden" }
  ],
  "nodes": [
    { "id": "app", "label": "type:app", "sub": "ledger-web", "role": "frontend", "mono": true, "x": 180, "y": 0, "w": 160, "h": 44 },
    { "id": "feat", "label": "type:feature", "sub": "feature-accounts, -auth", "role": "frontend", "mono": true, "x": 180, "y": 100, "w": 160, "h": 44 },
    { "id": "ui", "label": "type:ui", "sub": "web-ui", "role": "frontend", "mono": true, "x": 20, "y": 200, "w": 130, "h": 44 },
    { "id": "da", "label": "type:data-access", "sub": "web-data-access", "role": "frontend", "mono": true, "x": 350, "y": 200, "w": 160, "h": 44 },
    { "id": "client", "label": "type:client", "sub": "api-client", "role": "frontend", "mono": true, "x": 350, "y": 300, "w": 160, "h": 44 },
    { "id": "api", "label": "type:api", "sub": "ledger-api", "role": "backend", "mono": true, "x": 20, "y": 400, "w": 130, "h": 44 },
    { "id": "contract", "label": "type:contract", "sub": "api-contract", "role": "build", "mono": true, "x": 350, "y": 400, "w": 160, "h": 44 }
  ],
  "edges": [
    { "from": "app", "to": "feat", "label": "loadChildren" },
    { "from": "feat", "to": "ui" },
    { "from": "feat", "to": "da" },
    { "from": "ui", "to": "ui", "loop": "bottom", "label": "ui only" },
    { "from": "da", "to": "client" },
    { "from": "client", "to": "contract" },
    { "from": "api", "to": "contract", "style": "muted" },
    { "from": "ui", "to": "feat", "label": "forbidden", "style": "accent", "curve": -40 }
  ],
  "notes": [ { "x": 0, "y": 470, "w": 520, "text": "Also allowed, not drawn: app → ui, data-access, client; feature → client." } ]
}
```

:::worked Three imports against ten rules
For each import, list the constraints that apply to the importing project and decide whether lint passes: (a) `web-data-access` imports `@ledger/api-client`; (b) `web-feature-accounts` imports `@ledger/web/feature-auth`; (c) `web-ui` imports `@ledger/web/feature-auth`.

**Solution.** Look up both tags of the importer, then check the imported project's tags against each list.

| Import | Importer's constraints | Imported project's tags | Verdict |
|---|---|---|---|
| (a) data-access → api-client | `type:data-access` → data-access, client; `scope:web` → web, shared | `type:client`, `scope:web` | both lists match: allowed |
| (b) feature-accounts → feature-auth | `type:feature` → ui, data-access, client; `scope:web` → web, shared | `type:feature`, `scope:web` | scope matches, type does not: error |
| (c) ui → feature-auth | `type:ui` → ui; `scope:web` → web, shared | `type:feature`, `scope:web` | type does not match: error |

Row (b) is the one to remember: staying on the same side of the system is not enough. When we tried (b) with a temporary file, lint printed `A project tagged with "type:feature" can only depend on libs tagged with "type:ui", "type:data-access", "type:client"`.
:::

## Reading the refusal

The skill this lesson is really about is reading what the rule says when it refuses, and then deciding what to do. Here is a refusal to read. With the tags and the ten constraints in place, add a line to the card that has no business there, `import { authRoutes } from '@ledger/web/feature-auth';`, use it once, and run `npx nx lint web-ui`. This is what we got:

```terminal
$ npx nx lint web-ui
libs/web/ui/package.json
  4:3  error  The "web-ui" project uses the following packages, but they are missing from "peerDependencies":
    - @ledger/web/feature-auth  @nx/dependency-checks

libs/web/ui/src/lib/account-card.spec.ts
  2:1  error  A project tagged with "type:ui" can only depend on libs tagged with "type:ui"  @nx/enforce-module-boundaries

libs/web/ui/src/lib/account-card.ts
  3:1  error  A project tagged with "type:ui" can only depend on libs tagged with "type:ui"  @nx/enforce-module-boundaries
  4:1  error  A project tagged with "type:ui" can only depend on libs tagged with "type:ui"  @nx/enforce-module-boundaries

libs/web/ui/src/lib/account-list.ts
  2:1  error  A project tagged with "type:ui" can only depend on libs tagged with "type:ui"  @nx/enforce-module-boundaries

✖ 5 problems (5 errors, 0 warnings)
```

ESLint prints one block per file: the file's path, then one line per problem with `line:column`, the word `error`, a message, and at the right-hand end the **rule id**, the name of the rule that complained. Read it in that order.

| What to read | Here | What it tells you |
|---|---|---|
| the rule id | `@nx/enforce-module-boundaries` on four lines | these four are about which door was opened |
| the file and line | `account-card.ts`, line 4 | line 4 is the import we just added; the three at `2:1` and `3:1` were there before it |
| the message | `tagged with "type:ui" can only depend on … "type:ui"` | names the importer's tag and its allowed list; it never names the imported project, so read the import on that line to see where it leads |
| the other rule id | `@nx/dependency-checks` on `package.json` | a different rule, about the library's package list; see the trap below |

Two facts in that output are easy to miss. The compiler and the tests were happy with the new import: `npx nx test web-ui` still passed, and `nx graph` drew a new arrow `web-ui → web-feature-auth`. TypeScript accepts any import that leads somewhere; only the lint step knows which arrows are meant to exist. And three of the errors were there before the probe: they are the card's, the list's and your own spec's import of `Account` from data-access, the crimson arrow of Figure 38.2. Remove the probe line before going on; those three are the real work of this lesson.

```diagram
{
  "figure": "38.4",
  "caption": "The boundary rule never reads project.json itself: it maps the import to a project through the Nx graph, reads both projects' tags there, and compares them with the constraints.",
  "look": "Look at message 3: the rule asks the project graph, so the same graph that powers affected decides lint errors. Changing a tag in project.json changes the verdict without touching any TypeScript.",
  "type": "sequence",
  "width": 520,
  "legend": [ { "role": "build", "label": "Nx and ESLint" }, { "line": "dashed", "label": "answer" } ],
  "actors": [
    { "id": "nx", "label": "nx lint web-ui", "role": "build", "mono": true },
    { "id": "eslint", "label": "ESLint", "sub": "in libs/web/ui", "role": "build" },
    { "id": "rule", "label": "boundary rule", "role": "build" },
    { "id": "graph", "label": "project graph", "role": "build" }
  ],
  "messages": [
    { "from": "nx", "to": "eslint", "label": "eslint .", "mono": true, "step": 1 },
    { "from": "eslint", "to": "rule", "label": "import on line 4", "step": 2 },
    { "from": "rule", "to": "graph", "label": "who owns the alias?", "step": 3 },
    { "from": "graph", "to": "rule", "label": "web-feature-auth: type:feature", "style": "dashed", "mono": true },
    { "from": "rule", "to": "rule", "label": "type:ui allows type:ui", "mono": true, "step": 4 },
    { "from": "rule", "to": "eslint", "label": "error 4:1", "style": "accent", "mono": true, "step": 5 },
    { "from": "eslint", "to": "nx", "label": "exit 1", "style": "dashed", "mono": true }
  ]
}
```

:::trap The package.json error is not the boundary error
Every new import into a library also produces an `@nx/dependency-checks` error, because the library now uses a package its `package.json` does not list, and it is printed first. Running `npx nx lint web-ui --fix` silences it by adding the forbidden library to the list, which records the mistake instead of fixing it. Read the rule id at the end of each line: only `@nx/enforce-module-boundaries` speaks about direction. Fix that one by removing or moving the import; the package error then goes away by itself. An assistant asked to "make lint pass" may well reach for `--fix` first.
:::

## The code is wrong, or the rule is

A boundary error says that an import and a house rule disagree. It does not say which of the two is wrong, and that decision is yours. Ask what the import is for.

If the import makes a lower room depend on a higher one, or a room depend on something it should not know about, **the code is wrong**. The card importing a page, the runners importing a panel to format a total, one feature importing another: each would tie together things the layering keeps apart. The fix moves code, not rules: the shared piece goes down to a room both may use, or the job goes up to the room that may see both.

If the import is something every reasonable version of the design would need, and no current tag fits it, **the rule is wrong**, or rather incomplete. A small library of helper functions that every layer should be able to call is the standard example, and the Nx guide gives it its own kind, `type:util`. Then the fix is a new tag and a change to the house rules, made on purpose and reviewed like code.

Two signs separate the cases in practice. If the fix you are tempted to make is "add this tag to that list", ask whether the list would still describe a layering afterwards; `type:ui` allowed to depend on `type:data-access` would no longer say anything. And if the rule is about to be changed so that one import passes, look for a second import that the change would also allow without anyone noticing.

:::yourturn Where would a util library go?
Suppose Ledger extracts the small `problemMessage()` helper, which turns an error reply into a sentence, into `libs/web/util`, tagged `type:util, scope:web`, so that panels, runners and pages can all use it. (a) Which existing constraints must change, and how? (b) What constraint does the new tag itself need? (c) What happens if you add the tag but forget (b)?
---
(a) Every type that should use the helpers gets `'type:util'` added to its list: app, feature, ui and data-access. This is the "rule is incomplete" case: helpers that depend on nothing are useful everywhere and endanger no layering.

(b) `{ sourceTag: 'type:util', onlyDependOnLibsWithTags: ['type:util'] }`. Helpers may use other helpers and nothing else. Without that, a util could import the store and carry state back into the panels by a side door.

(c) Lint does not complain about a tag without a constraint, but then no type rule selects the library, so it may import any kind of project; only its `scope:web` rule still applies. We reasoned this from how constraints combine rather than running it. This lesson's `boundaries-shape` check refuses that state: it wants a constraint for every tag in use.
:::

:::yourturn Which project would lint catch?
For each change, say whether `npx nx run-many -t lint` fails, in which project, and whether the code or the rule is wrong. (a) `AccountsStore` in data-access imports `MoneyPipe` from `@ledger/web/ui` to format a total. (b) `ledger-web`'s `app.ts` imports `@ledger/web/feature-accounts` the ordinary way to read a route title. (c) A Java class in `ledger-core` reads `libs/web/ui/src/lib/account.ts` as a file.
---
(a) `web-data-access` fails: `type:data-access` may depend on data-access and client only. The message is `A project tagged with "type:data-access" can only depend on libs tagged with "type:data-access", "type:client"`. The code is wrong: formatting for the screen belongs in a panel or a page, not in the store.

(b) `ledger-web` fails, but not because of tags: an app may use a feature. The rule prints `Static imports of lazy-loaded libraries are forbidden.`, because an ordinary import would pull lesson 37's lazy room into the initial bundle. Lesson 37 parked this rule for today. The code is wrong; read the title from the router, or keep it in data-access.

(c) Nothing fails. Java is not linted, and reading a file is not an import. The boundary rule covers TypeScript imports only (the last section).
:::

## Some arrows are refused before any tag is read

Try one more import from the card, into the other feature this time: `import { accountsRoutes } from '@ledger/web/feature-accounts';`. Lint again, and the message does not mention a tag at all:

```terminal
libs/web/ui/src/lib/account-card.ts
  4:1  error  Circular dependency between "web-ui" and "web-feature-accounts" detected: web-ui -> web-feature-accounts -> web-ui
```

`web-feature-accounts` already imports `web-ui`, because its pages draw `<ledger-account-list>`. The new import closes a loop (Figure 38.5). We swapped the say-yes-to-everything configuration from the start of this lesson back in and got the identical error: the rule refuses cycles whatever the constraints say, and when it finds one it reports the cycle instead of the tag mismatch.

```diagram
{
  "figure": "38.5",
  "caption": "The import into feature-accounts closes a loop with an arrow that already exists, so the rule reports a cycle before it compares any tags.",
  "look": "Look at panel (a): the arrow from the feature to the panels was there all along. Panel (b) adds one arrow, and the pair now has no first project to build or test.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [ { "role": "frontend", "label": "Angular library" } ],
  "panels": [
    { "title": "(a) since lesson 37", "spec": { "type": "boxes",
      "nodes": [
        { "id": "fa", "label": "web-feature-accounts", "role": "frontend", "mono": true, "x": 20, "y": 10, "w": 190, "h": 40 },
        { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 55, "y": 150, "w": 120, "h": 40 }
      ],
      "edges": [ { "from": "fa", "to": "ui", "label": "AccountList", "mono": true, "curve": 30 } ]
    } },
    { "title": "(b) after the probe import", "spec": { "type": "boxes",
      "nodes": [
        { "id": "fa", "label": "web-feature-accounts", "role": "frontend", "mono": true, "x": 20, "y": 10, "w": 190, "h": 40 },
        { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 55, "y": 150, "w": 120, "h": 40 }
      ],
      "edges": [
        { "from": "fa", "to": "ui", "label": "AccountList", "mono": true, "curve": 30 },
        { "from": "ui", "to": "fa", "label": "accountsRoutes", "mono": true, "curve": 30, "style": "accent" }
      ]
    } }
  ]
}
```

:::keyidea Direction is a house rule; no loops is a law
Tags express the direction your team chose, and you may change them when the design changes. Cycles are refused without any configuration, because a loop between two libraries leaves no order in which to build or test them, and no answer to "which one is lower". Lesson 08's Maven reactor refuses the same thing for modules, for the same reason.
:::

A project that carries no tags at all is the last case worth knowing, because it happens whenever someone generates a library and forgets the labels. The Nx docs say it plainly: "Projects without any tags cannot depend on any other projects." We emptied `web-data-access`'s tags for a moment. Its own imports failed with `A project without tags matching at least one constraint cannot depend on any libraries`, and the feature that imports it failed too, because `type:feature`'s list needs a tag that data-access no longer carried. Two projects red for one missing line: when a whole neighbourhood of the graph goes red at once, look for a project that lost its tags.

## Fixing Ledger's one wrong arrow

Back to the three real errors. The card, the list and your spec from lesson 25 import `Account` from data-access. By the test of the previous section, the code is wrong: a panel has no business knowing the room that talks to the server. But the panel does need to know what an account looks like, or it cannot draw one. Where should that knowledge live?

With the panel. The card does not need "the account as the server sends it"; it needs "the four things I draw". So the ui library gets its own description of exactly that, in a new file:

```ts libs/web/ui/src/lib/account.ts
/**
 * The shape the account components RENDER — owned by the ui library, so ui depends on nothing but itself.
 * It is not "the API's Account" (that one lives in data-access). TypeScript is structurally typed: any object
 * with these four fields fits, so a feature can hand data-access accounts straight to <ledger-account-list>.
 * If the API's Account ever loses one of these fields, the FEATURE stops compiling — at the seam, where it should.
 */
export interface Account {
  id: number;
  ownerName: string;
  balance: string;
  openedAt: string;
}
```

The library's door lets it out (`export * from './lib/account';` in `libs/web/ui/src/index.ts`), and the three files change one import line each, from `'@ledger/web/data-access'` to `'./account'`, because inside a room you use relative paths (lesson 36). The course's own tests for the card and the list already import `./account`; that is why `npx nx test web-ui` failed at the start of this lesson with `TS2307: Cannot find module './account'`. They were waiting for this file.

One question remains, and it is the interesting one. The accounts page still does this, in its template: `[accounts]="store.accounts()"`. The store returns data-access's `Account[]`; the list's input now expects ui's `Account[]`. Two different interfaces that happen to share a name. Why does that still compile?

:::docs https://www.typescriptlang.org/docs/handbook/type-compatibility.html
"Type compatibility in TypeScript is based on structural subtyping. Structural typing is a way of relating types based solely on their members. This is in contrast with nominal typing."
:::

TypeScript compares **shapes, not names**. Data-access's `Account` has every field ui's `Account` asks for, so it fits. If you know Python's `typing.Protocol`, it is the same idea: any object with the right members will do. Java works the other way: two classes called `Account` in different packages are unrelated types, and you would need mapping code between them.

```diagram
{
  "figure": "38.6",
  "caption": "The fix moves no component: the panels gain their own four-field Account, and the page, which may see both rooms, is where the two shapes meet.",
  "look": "Look at what panel (b) is missing: there is no arrow out of web-ui. The crimson arrow in (b) carries data-access accounts into the list's input, and it type-checks because the shapes match.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "frontend", "label": "Angular library" } ],
  "panels": [
    { "title": "(a) start: the panels import the server's Account (3 errors)", "spec": { "type": "boxes",
      "nodes": [
        { "id": "fa", "label": "web-feature-accounts", "sub": "AccountsPage", "role": "frontend", "mono": true, "x": 160, "y": 0, "w": 200, "h": 44 },
        { "id": "ui", "label": "web-ui", "sub": "AccountList", "role": "frontend", "mono": true, "x": 0, "y": 130, "w": 160, "h": 44 },
        { "id": "da", "label": "web-data-access", "sub": "Account, AccountsStore", "role": "frontend", "mono": true, "x": 340, "y": 130, "w": 180, "h": 44 }
      ],
      "edges": [
        { "from": "fa", "to": "ui" },
        { "from": "fa", "to": "da" },
        { "from": "ui", "to": "da", "label": "import { Account }", "mono": true, "style": "accent" }
      ]
    } },
    { "title": "(b) solution: the panels own the shape they draw", "spec": { "type": "boxes",
      "nodes": [
        { "id": "fa", "label": "web-feature-accounts", "sub": "AccountsPage", "role": "frontend", "mono": true, "x": 160, "y": 0, "w": 200, "h": 44 },
        { "id": "ui", "label": "web-ui", "sub": "Account, AccountList", "role": "frontend", "mono": true, "x": 0, "y": 130, "w": 160, "h": 44 },
        { "id": "da", "label": "web-data-access", "sub": "Account, AccountsStore", "role": "frontend", "mono": true, "x": 340, "y": 130, "w": 180, "h": 44 }
      ],
      "edges": [
        { "from": "fa", "to": "ui", "label": "[accounts]", "mono": true, "style": "accent" },
        { "from": "fa", "to": "da", "label": "store.accounts()", "mono": true }
      ]
    } }
  ]
}
```

:::worked What happens when the two shapes drift apart
Delete `openedAt` from data-access's `Account` (`libs/web/data-access/src/lib/account.ts`) and run `npx nx test web-feature-accounts`. Where does compilation fail, and in which library's code?

**Solution.** Follow the assignment the template makes.

| Step | Code | Type |
|---|---|---|
| 1 | `store.accounts()` | data-access `Account[]`: `id`, `ownerName`, `balance` |
| 2 | the list's `accounts` input | ui `Account[]`: those three plus `openedAt` |
| 3 | `[accounts]="store.accounts()"` | step 1 must fit step 2: `openedAt` is missing |

When we ran it: `TS2322: Type 'import("libs/web/data-access/src/lib/account").Account[]' is not assignable to type 'import("libs/web/ui/src/lib/account").Account[]'. Property 'openedAt' is missing …`, pointing at `accounts-page.html:12:3`. The error lands in the page, the only room allowed to see both shapes, which is exactly where someone has to decide what to do about it. Restore the field with `git checkout -- libs/web/data-access/src/lib/account.ts`.
:::

:::trap Two interfaces named Account is not accidental duplication
It looks like copy-paste, and an assistant tidying the code may offer to "remove the duplicate" by importing one from the other, which is the arrow this lesson removed. It is a seam: the panels state what they need to draw a card, data-access states what the server returns, and the page connects them. If the panels ever need a field the server lacks, the compiler says so in the page, not in a panel that should know nothing about the server.
:::

The last line of the fix is the package list. Once the import is gone, `npx nx lint web-ui` reports `The "@ledger/web/data-access" package is not used by "web-ui" project` from `@nx/dependency-checks`, and here `--fix` is exactly right: it removes the stale entry from `libs/web/ui/package.json`. After it, `npx nx run-many -t lint` prints `Successfully ran target lint for 6 projects`.

The arrow's removal shows up in lesson 35's `affected` as well. `npx nx show projects --affected -t test --files=libs/web/data-access/src/lib/accounts-store.ts` listed five projects at lesson 37, including `web-ui`. It lists four now. A change to the store no longer re-runs the panels' 11 tests, because no file in the panels can see the store.

## What the rule cannot see

The boundary rule reads `import` lines in the files ESLint lints, and nothing else. Two consequences.

`ledger-api` is Java. Its arrow to the contract is the hand-drawn dependency from lesson 35, not an import, and no linter here reads Java. Its tags, `type:api` and `scope:api`, are a statement of intent today: they would start to bite only if a TypeScript project carried them. The house rules guard the web side of the house.

Generated code needs the opposite treatment. The client from lesson 29 is rewritten by the generator on every run, and ESLint has many opinions about it: once the generated files are present, `npx nx lint api-client` reports `✖ 134 problems (44 errors, 90 warnings)`, none of them yours to fix. The root config gains one entry that tells ESLint to skip any `src/generated` folder:

```js eslint.config.mjs (the ignores entry)
{
  // Generated code is not ours to lint: it is rewritten by `nx run api-client:generate`.
  ignores: ['**/dist', '**/out-tsc', '**/src/generated/**'],
},
```

The rule has more options (forbidding a tag anywhere down the tree, exceptions for single import paths, banning outside packages). Ledger needs none of them; they are lookup, on the rule's reference page.

:::tryit With your assistant: judging a "fix" for a boundary error
**Predict first.** Put back the probe import of `authRoutes` into `account-card.ts`, paste the lint output to your assistant and ask it to make lint pass. Before reading the answer, write down what a good fix looks like and the two bad fixes you expect.

**Where to look.** A good answer removes the import and asks what the card needed from the login room (nothing it should have). The two bad answers are the ones this lesson warned about: running `--fix`, which lists the login room as a dependency of the panels, and editing the `type:ui` constraint to allow `type:feature`, which makes the rule meaningless. Revert with `git checkout -- libs/web/ui/src/lib/account-card.ts`.
:::

## Your task

:::recipe Write the house rules down, and fix the one wrong arrow
Work in `practice/` from the IDE terminal (lesson 00). Every command runs in `practice/` itself.

1. Start the lesson: Build tab → Task → **Start lesson**. It changes one import line in each of the course's two ui specs, which now expect a file `./account` in the ui library.

2. See the start: `npx nx test web-ui` fails with `TS2307: Cannot find module './account'`. `npx nx run-many -t lint` passes for every project except, if the generated client is present, `api-client`, with about 134 problems from generated code (step 5 removes them). Nothing is forbidden yet.

3. Tag the eight projects. In each `project.json` below, replace `"tags": []` with the line given (it adds the two labels):

   | File | New line |
   |---|---|
   | `apps/ledger-web/project.json` | `"tags": ["type:app", "scope:web"],` |
   | `libs/web/feature-accounts/project.json` | `"tags": ["type:feature", "scope:web"],` |
   | `libs/web/feature-auth/project.json` | `"tags": ["type:feature", "scope:web"],` |
   | `libs/web/ui/project.json` | `"tags": ["type:ui", "scope:web"],` |
   | `libs/web/data-access/project.json` | `"tags": ["type:data-access", "scope:web"],` |
   | `libs/api-client/project.json` | `"tags": ["type:client", "scope:web"],` |
   | `libs/api-contract/project.json` | `"tags": ["type:contract", "scope:shared"],` |
   | `apps/ledger-api/project.json` | `"tags": ["type:api", "scope:api"],` |

4. Write the house rules. In the root `eslint.config.mjs`, replace the whole `depConstraints: [ … ],` entry (the catch-all) with the ten constraints listed under "A tag is a label on the door". Keep `enforceBuildableLibDependency` and `allow` as they are.

5. In the same file, replace the line `ignores: ['**/dist', '**/out-tsc'],` with the `ignores` entry under "What the rule cannot see" (skips generated code).

6. Read the violations: `npx nx run-many -t lint`. Expect exactly three boundary errors, all in `web-ui`: `account-card.ts`, `account-list.ts` and your `account-card.spec.ts`.

7. Give the panels their own shape: create `libs/web/ui/src/lib/account.ts` with the listing under "Fixing Ledger's one wrong arrow", and add `export * from './lib/account';` to `libs/web/ui/src/index.ts`.

8. In `account-card.ts`, `account-list.ts` and `account-card.spec.ts` (all in `libs/web/ui/src/lib/`), change `import { Account } from '@ledger/web/data-access';` to `import { Account } from './account';`.

9. Remove the stale package entry: `npx nx lint web-ui --fix`.

10. Run `npx nx run-many -t lint` (expect `Successfully ran target lint for 6 projects`) and `npx nx run-many -t test --exclude=ledger-api` (all 63 web tests pass).

11. Press **Check my work** (from a terminal in the course folder: `npm run check -- 38`). One check writes two forbidden imports into temporary files, expects lint to refuse both, and deletes them again.
:::

## Takeaways

1. A tag is a label on a project; a dependency constraint is a house rule about labels, and a project with two tags must satisfy every rule that matches either of them.
2. The boundary rule checks every TypeScript import against the project graph on every lint; read the rule id first, treat the `@nx/dependency-checks` line as a symptom, and know that cycles are refused with no configuration at all.
3. A boundary error means the code or the rule is wrong, and deciding which is your job: Ledger's was the code, fixed by letting the lower room own the shape it needs and letting the page, which sees both, connect them through structural typing.

## Suggested reading

- [Nx — Enforce module boundaries](https://nx.dev/docs/features/enforce-module-boundaries): tags, the rule in ESLint's configuration, and the untagged-project rule quoted above.
- [Nx — Tag in multiple dimensions](https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions): the type-and-scope split this lesson uses, with the guide's own version of the layering and the `type:util` kind.
- [Nx — Enforce module boundaries rule](https://nx.dev/docs/kb/enforce-module-boundaries): every option of the rule; lookup, for the day a design needs one.
- [TypeScript — Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html): why two `Account` interfaces with the same members are interchangeable; the first two sections are enough.
