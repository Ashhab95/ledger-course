---
id: "35"
slug: "35-nx-module-boundaries"
title: "Module boundaries"
phase: 6
minutes: 75
concepts:
  - { name: "Nx — Enforce module boundaries", url: "https://nx.dev/docs/features/enforce-module-boundaries" }
  - { name: "Nx — Tag in multiple dimensions", url: "https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions" }
  - { name: "Nx — Ban dependencies with certain tags", url: "https://nx.dev/docs/guides/enforce-module-boundaries/ban-dependencies-with-tags" }
  - { name: "Nx — Tags allow list", url: "https://nx.dev/docs/guides/enforce-module-boundaries/tags-allow-list" }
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
prereqs: ["34"]
figures: 6
---

:::questions
1. **It compiles, lint says no.** Add `import { authRoutes } from '@ledger/web/feature-auth'` to `AccountCard`. The compiler accepts it and `nx graph` draws a new edge `web-ui → web-feature-auth`, yet with this lesson's rules `npx nx lint web-ui` fails. Which file says no, and what does it read to decide?
2. **Same mistake, different message.** Import from `@ledger/web/feature-accounts` instead and the error never mentions a tag: `Circular dependency between "web-ui" and "web-feature-accounts" detected`. Why does this import fail even with lesson 34's "anything goes" configuration?
3. **Two Accounts, no mapping code.** After the fix, `libs/web/ui` declares its own `Account` interface and `libs/web/data-access` keeps another. `AccountsPage` passes data-access accounts straight into `<ledger-account-list>`. Why does that compile, and where does the build break if the two drift apart?

*Write a guess down. The first answer is a label in every `project.json` plus ten lines of ESLint configuration; the second, an arrow that already points the other way; the third, a type system that compares shapes, not names.*
:::

Lessons 33 and 34 split Ledger's frontend into a thin shell and four libraries: `web-ui` (the `AccountCard` and `AccountList` you wrote in lesson 15, and the `MoneyPipe` from lesson 16), `web-data-access` (`AccountsStore`, `AccountsApi`, the auth interceptor and guard), and the two feature libraries that own the routes. The folders say "presentation", "state" and "pages", but nothing enforces it: the workspace's ESLint rule allows any project to import any other, and `AccountCard` already imports its `Account` type from data-access (lesson 33 did that on purpose). After this lesson every project carries two labels, the root ESLint configuration turns those labels into ten rules, `nx run-many -t lint` refuses an import that points the wrong way, and `web-ui` depends on nothing at all. The app's behaviour does not change.

## The layers exist only in the folder names

Run `npx nx graph --file=graph.json` at the start of this lesson and read the edges: `ledger-web` reaches both features with `dynamic` edges (the `loadChildren` imports from lesson 34), the features use `web-ui` and `web-data-access`, everything web-side ends at `api-client`, and the contract sits at the bottom (Figure 35.1). One edge stands out: `web-ui → web-data-access`.

```diagram
{
  "figure": "35.1",
  "caption": "At the start of lesson 35 the project graph already has the layered shape, and one edge that points from presentation into state.",
  "look": "Look at the crimson edge: `AccountCard` imports `Account` from data-access, so a component that only draws a card now depends on the library that holds the store, the HTTP calls and the generated client. Nothing in the workspace marks that edge as different from the others.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular project" },
    { "role": "backend", "label": "Spring Boot" },
    { "role": "infra", "label": "OpenAPI contract" },
    { "line": "dashed", "label": "lazy or implicit edge" }
  ],
  "nodes": [
    { "id": "web", "label": "ledger-web", "role": "frontend", "mono": true, "x": 185, "y": 0, "w": 150, "h": 40 },
    { "id": "fa", "label": "web-feature-accounts", "role": "frontend", "mono": true, "x": 20, "y": 90, "w": 180, "h": 40 },
    { "id": "fu", "label": "web-feature-auth", "role": "frontend", "mono": true, "x": 330, "y": 90, "w": 170, "h": 40 },
    { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 0, "y": 190, "w": 110, "h": 40 },
    { "id": "da", "label": "web-data-access", "role": "frontend", "mono": true, "x": 200, "y": 190, "w": 160, "h": 40 },
    { "id": "client", "label": "api-client", "role": "frontend", "mono": true, "x": 200, "y": 280, "w": 160, "h": 40 },
    { "id": "api", "label": "ledger-api", "role": "backend", "mono": true, "x": 400, "y": 280, "w": 120, "h": 40 },
    { "id": "contract", "label": "api-contract", "role": "infra", "mono": true, "x": 290, "y": 370, "w": 150, "h": 40 }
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

The rule that could object has been in the workspace since lesson 01. `eslint.config.mjs` at the root configures **`@nx/enforce-module-boundaries`**, an ESLint rule shipped by Nx that checks every `import` against the project graph. The workspace generator configured it like this:

```js
'@nx/enforce-module-boundaries': [
  'error',
  {
    enforceBuildableLibDependency: true,       // lesson 33: buildable libs may not import non-buildable ones
    allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
    depConstraints: [
      { sourceTag: '*', onlyDependOnLibsWithTags: ['*'] },   // any project may import any project
    ],
  },
],
```

A **dependency constraint** (`depConstraints` entry) says what projects carrying one label may import. The single generated entry says "any project may depend on projects with any label". Lint has passed since lesson 01 because the rule had nothing to forbid.

:::keyidea The rule enforces only what you write down
`@nx/enforce-module-boundaries` already runs on every lint, sees every import and knows the whole project graph. With the catch-all constraint it has no opinion about direction. A bank's floor plan works the same way: the vault, the back office and the counter are separate rooms, but until doors get locks and badges, anyone walks anywhere.
:::

:::tryit Import a page into a card
Commit first. Add `import { authRoutes } from '@ledger/web/feature-auth';` to `libs/web/ui/src/lib/account-card.ts` and use it once, for example `protected readonly loginPath = authRoutes[0].path;`. Run `npx nx test web-ui`, then `npx nx lint web-ui`.

**Predict first.** Does either command complain about the new import at this point in the lesson, before any tags exist?

**Where to look.** The test run fails, but only with the two `TS2307: Cannot find module './account'` errors the course specs have had since the start (recipe step 1); nothing mentions `feature-auth`. Then the lint output: the only error, `✖ 1 problem`, is `@nx/dependency-checks` complaining that `@ledger/web/feature-auth` is missing from `libs/web/ui/package.json`. That rule audits the library's `package.json` (lesson 33's `--fix`), not the direction of the import. Revert with `git checkout -- libs/web/ui/src/lib/account-card.ts`.
:::

## A tag is a label; a constraint is a rule about labels

A **tag** is a free-form string in a project's `project.json`: `"tags": ["type:ui", "scope:web"]`. Nx attaches it to the project's node in the graph and does nothing else with it. The `name:value` shape is a convention, and the docs' guide on multiple dimensions recommends one tag per question you want to ask about a project. Ledger asks two:

| Dimension | Question it answers | Values in Ledger |
|---|---|---|
| `type:` | what kind of code is this? | `app`, `feature`, `ui`, `data-access`, `client`, `contract`, `api` |
| `scope:` | which side of the system? | `web`, `api`, `shared` |

Each of the eight `project.json` files gets one of each: `ledger-web` is `type:app, scope:web`; both features `type:feature, scope:web`; `web-ui` `type:ui, scope:web`; `web-data-access` `type:data-access, scope:web`; `api-client` `type:client, scope:web`; `api-contract` `type:contract, scope:shared`; `ledger-api` `type:api, scope:api`.

Tags alone change nothing. The catch-all is replaced by ten constraints, one for every tag in use:

```js
depConstraints: [
  // Dimension 1 — type: what KIND of project is it? Arrows only point down the layers.
  { sourceTag: 'type:app', onlyDependOnLibsWithTags: ['type:feature', 'type:ui', 'type:data-access', 'type:client'] },
  { sourceTag: 'type:feature', onlyDependOnLibsWithTags: ['type:ui', 'type:data-access', 'type:client'] },
  // Presentation knows nothing about state, HTTP or the generated client.
  { sourceTag: 'type:ui', onlyDependOnLibsWithTags: ['type:ui'] },
  { sourceTag: 'type:data-access', onlyDependOnLibsWithTags: ['type:data-access', 'type:client'] },
  { sourceTag: 'type:client', onlyDependOnLibsWithTags: ['type:contract'] },
  { sourceTag: 'type:api', onlyDependOnLibsWithTags: ['type:contract'] },
  { sourceTag: 'type:contract', onlyDependOnLibsWithTags: [] },
  // Dimension 2 — scope: which SIDE of the system? Web and API only meet in scope:shared (the contract).
  { sourceTag: 'scope:web', onlyDependOnLibsWithTags: ['scope:web', 'scope:shared'] },
  { sourceTag: 'scope:api', onlyDependOnLibsWithTags: ['scope:api', 'scope:shared'] },
  { sourceTag: 'scope:shared', onlyDependOnLibsWithTags: ['scope:shared'] },
],
```

(The answer key wraps the long lines.) `sourceTag` selects the importing project; `onlyDependOnLibsWithTags` lists the tags an imported project may carry. A project that carries several tags must satisfy **every** constraint whose `sourceTag` it has, so `web-data-access` is checked once as `type:data-access` and once as `scope:web`. Retagging `api-client` as `scope:api` for a moment proved it: lint failed with `A project tagged with "scope:web" can only depend on libs tagged with "scope:web", "scope:shared"`.

```diagram
{
  "figure": "35.2",
  "caption": "The type constraints allow arrows only downward through the layers; the one import this lesson provokes points upward, from ui into a feature.",
  "look": "Look at the crimson arrow: it is the only upward edge in the figure, and it is exactly the import from the Try-it box. The self-loop on `type:ui` is the whole of ui's allowance.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "web projects" },
    { "role": "backend", "label": "Spring Boot" },
    { "role": "infra", "label": "contract" },
    { "line": "accent", "label": "forbidden" }
  ],
  "nodes": [
    { "id": "app", "label": "type:app", "sub": "ledger-web", "role": "frontend", "mono": true, "x": 180, "y": 0, "w": 160, "h": 44 },
    { "id": "feat", "label": "type:feature", "sub": "feature-accounts, -auth", "role": "frontend", "mono": true, "x": 180, "y": 100, "w": 160, "h": 44 },
    { "id": "ui", "label": "type:ui", "sub": "web-ui", "role": "frontend", "mono": true, "x": 20, "y": 200, "w": 130, "h": 44 },
    { "id": "da", "label": "type:data-access", "sub": "web-data-access", "role": "frontend", "mono": true, "x": 350, "y": 200, "w": 160, "h": 44 },
    { "id": "client", "label": "type:client", "sub": "api-client", "role": "frontend", "mono": true, "x": 350, "y": 300, "w": 160, "h": 44 },
    { "id": "api", "label": "type:api", "sub": "ledger-api", "role": "backend", "mono": true, "x": 20, "y": 400, "w": 130, "h": 44 },
    { "id": "contract", "label": "type:contract", "sub": "api-contract", "role": "infra", "mono": true, "x": 350, "y": 400, "w": 160, "h": 44 }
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

**Solution.** Look up both tags of the importer, then check the target's tags against each list.

| Import | Importer's constraints | Target's tags | Verdict |
|---|---|---|---|
| (a) data-access → api-client | `type:data-access` → data-access, client; `scope:web` → web, shared | `type:client`, `scope:web` | both lists match: allowed |
| (b) feature-accounts → feature-auth | `type:feature` → ui, data-access, client; `scope:web` → web, shared | `type:feature`, `scope:web` | scope matches, type does not: error |
| (c) ui → feature-auth | `type:ui` → ui; `scope:web` → web, shared | `type:feature`, `scope:web` | type does not match: error |

Look at row (b): staying on the same side of the system is not enough. The builder probed (b) with a temporary file and lint printed `A project tagged with "type:feature" can only depend on libs tagged with "type:ui", "type:data-access", "type:client"`; row (c) is the next section's error.
:::

:::yourturn Where would a util library go?
The Nx guide adds a fourth kind, `type:util`, for plain helper functions that every layer may use. Suppose Ledger extracts `problemMessage()` into `libs/web/util` tagged `type:util, scope:web`. (a) Which existing constraints must change, and how? (b) What constraint does the new tag itself need? (c) What happens if you add the tag but forget (b)?

---

(a) Every type that should use helpers gets `'type:util'` added to its list: app, feature, ui and data-access (the guide lets everyone depend on util). (b) `{ sourceTag: 'type:util', onlyDependOnLibsWithTags: ['type:util'] }`: helpers may use other helpers and nothing else, otherwise a util could import the store and drag state back into ui. (c) Lint itself does not complain about an unused tag, but the library could then import anything type-wise, since no type constraint selects it; only its `scope:web` rule would apply. This lesson's `boundaries-shape` check refuses that state: it requires a constraint for every tag in use.
:::

## Reading the refusal

With the tags and constraints in place, repeat the Try-it import of `authRoutes` into `AccountCard` and lint again. When we ran it:

```text
$ npx nx lint web-ui --output-style=static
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

Only `account-card.ts` line 4 is the probe; the three errors at `2:1` and `3:1` were there before it, and the section after next deals with them. ESLint prints one block per file: the path, then `line:column`, severity, message and, at the right edge, the **rule id**. Line 4, column 1 is the start of the `import` statement. The message names the importer's tag and the allowed list; it never names the imported project, so you read that from the import on line 4. (The Nx docs show the message as "can only depend on projects tagged with"; Nx 24.0.5 prints "libs".) Figure 35.3 shows how the rule reaches its verdict.

```diagram
{
  "figure": "35.3",
  "caption": "The boundary rule never reads project.json itself: it maps the import to a project through the Nx graph, reads both projects' tags there, and compares them with depConstraints.",
  "look": "Look at message 3: the rule asks the project graph, so the same graph that powers `nx affected` decides lint errors. A tag edit in `project.json` changes the verdict without touching any TypeScript.",
  "type": "sequence",
  "width": 520,
  "legend": [ { "role": "build", "label": "Nx and ESLint" }, { "line": "dashed", "label": "answer" } ],
  "actors": [
    { "id": "nx", "label": "nx lint web-ui", "role": "build", "mono": true },
    { "id": "eslint", "label": "ESLint", "sub": "cwd libs/web/ui", "role": "build" },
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
  ],
  "activations": [ { "actor": "rule", "from": 1, "to": 5 } ]
}
```

:::trap The package.json error is not the boundary error
Every forbidden import also produces the `@nx/dependency-checks` error, because the library now uses a package its `package.json` does not list, and it comes first in the output. `npx nx lint web-ui --fix` silences it by adding the forbidden library to `peerDependencies`, which records the mistake instead of fixing it. Read the rule id at the end of each line: only `@nx/enforce-module-boundaries` speaks about direction. Fix that one by removing the import; the other then disappears on its own.
:::

The test build raised nothing new about the import and `nx graph` showed `web-ui → web-feature-auth (static)`. The compiler accepts any import that resolves; only lint knows which edges are meant to exist.

## Some edges are wrong before any tag is read

Now import from the other feature, `import { accountsRoutes } from '@ledger/web/feature-accounts';`, and lint again:

```text
libs/web/ui/src/lib/account-card.ts
  4:1  error  Circular dependency between "web-ui" and "web-feature-accounts" detected: web-ui -> web-feature-accounts -> web-ui

Circular file chain:
- libs/web/ui/src/lib/account-card.ts
- [
    libs/web/feature-accounts/package.json,
    libs/web/feature-accounts/src/lib/account-detail-page.ts,
    libs/web/feature-accounts/src/lib/accounts-page.ts,
    …
  ]  @nx/enforce-module-boundaries
```

No tag in sight. `web-feature-accounts` already imports `web-ui` (its pages render `<ledger-account-list>`), so the new import closes a loop (Figure 35.4). With lesson 34's catch-all configuration swapped back in, the probe gave the identical error. The cycle check runs regardless of tags, and when it fires the rule reports the cycle rather than the tag mismatch.

```diagram
{
  "figure": "35.4",
  "caption": "The forbidden import into feature-accounts closes a loop with an edge that already exists, so the rule reports a cycle before it ever compares tags.",
  "look": "Look at panel (a): the arrow from the feature to ui was there all along. Panel (b) adds one arrow, and the pair now has no first project to build or test.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [ { "role": "frontend", "label": "Angular library" } ],
  "panels": [
    { "title": "(a) since lesson 34", "spec": { "type": "boxes",
      "nodes": [
        { "id": "fa", "label": "web-feature-accounts", "role": "frontend", "mono": true, "x": 20, "y": 10, "w": 190, "h": 40 },
        { "id": "ui", "label": "web-ui", "role": "frontend", "mono": true, "x": 55, "y": 150, "w": 120, "h": 40 }
      ],
      "edges": [ { "from": "fa", "to": "ui", "label": "AccountList", "mono": true, "curve": 30, "style": "accent" } ]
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

:::keyidea Direction is a rule; acyclicity is a law
Tags express the direction your team chose, and you can change them. Cycles are refused unconditionally, because a loop between two libraries leaves no valid order to build, test or reason about them. Lesson 07's Maven reactor refuses the same thing for modules (`The projects in the reactor contain a cyclic reference`).
:::

:::yourturn A project nobody tagged
Commit first. Empty `web-data-access`'s tags (`"tags": []`) and run `npx nx run-many -t lint -p web-data-access web-feature-auth --output-style=static`. (a) Which project fails, (b) with which message, and (c) why does a project that did nothing wrong fail too? Revert with `git checkout -- libs/web/data-access/project.json`.

---

(a) Both. (b) In data-access, each import of `@ledger/api-client` fails with `A project without tags matching at least one constraint cannot depend on any libraries`; in feature-auth, the imports of data-access fail with `A project tagged with "type:feature" can only depend on libs tagged with "type:ui", "type:data-access", "type:client"`. That is what we saw: 4 errors in one project and 2 in the other. (c) The importer's list requires a tag that the target no longer carries. The docs put it bluntly: "Projects without any tags cannot depend on any other projects", and untagged projects are equally unreachable from tagged ones.
:::

## Your own import from lesson 33 is now an error

The forbidden edge in Figure 35.1 is real code. With tags and constraints in place and nothing else changed, `npx nx lint web-ui --output-style=static` fails with three identical errors:

```text
libs/web/ui/src/lib/account-card.ts  3:1  error  A project tagged with "type:ui" can only depend on libs tagged with "type:ui"  @nx/enforce-module-boundaries
```

The other two are `account-list.ts` and your lesson-22 `account-card.spec.ts`, `✖ 3 problems (3 errors, 0 warnings)`. The two course specs cannot cross the boundary: they already import `./account`, which is why `npx nx test web-ui --output-style=static` fails at the start with `TS2307: Cannot find module './account'`. The fix is to give `web-ui` the type it renders. New file `libs/web/ui/src/lib/account.ts`:

```ts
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

`src/index.ts` gains `export * from './lib/account';`, and the three files import `{ Account } from './account'` instead of `'@ledger/web/data-access'`. Then `npx nx lint web-ui --fix` lets `@nx/dependency-checks` remove the `@ledger/web/data-access` peer dependency from `libs/web/ui/package.json`. When we ran `npx nx run-many -t lint` afterwards: `Successfully ran target lint for 6 projects`. Figure 35.5 sets the two states side by side.

```diagram
{
  "figure": "35.5",
  "caption": "The fix moves no component: ui gains its own four-field Account, and the feature, which may see both libraries, is where the two shapes meet.",
  "look": "Look at what panel (b) is missing: there is no arrow out of `web-ui`. The crimson arrow in (b) carries data-access accounts into ui's input, and it type-checks because the shapes match.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "frontend", "label": "Angular library" } ],
  "panels": [
    { "title": "(a) start: ui imports the API's Account (5 lint errors)", "spec": { "type": "boxes",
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
    { "title": "(b) solution: ui owns the shape it renders", "spec": { "type": "boxes",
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

Why does `[accounts]="store.accounts()"` in `accounts-page.html` still compile, when `store.accounts()` returns data-access's `Account[]` and the input expects ui's `Account[]`? TypeScript compares shapes, not names.

:::docs https://www.typescriptlang.org/docs/handbook/type-compatibility.html
"Type compatibility in TypeScript is based on structural subtyping. Structural typing is a way of relating types based solely on their members. This is in contrast with nominal typing."
:::

In Java, two classes named `Account` in different packages are unrelated types; in TypeScript, two interfaces with the same four fields are interchangeable, much as Python's `typing.Protocol` accepts any object with the right members.

:::worked Removing a field from the API's Account
Delete `openedAt` from `libs/web/data-access/src/lib/account.ts` and run `npx nx test web-feature-accounts --output-style=static`. Where does compilation fail, and which library's code is reported?

**Solution.** Follow the assignment the template makes.

| Step | Code | Type |
|---|---|---|
| 1 | `store.accounts()` | data-access `Account[]`: `id`, `ownerName`, `balance` |
| 2 | `input.required<Account[]>()` in `AccountList` | ui `Account[]`: those three plus `openedAt` |
| 3 | `[accounts]="store.accounts()"` | step 1 must fit step 2: `openedAt` is missing |

When we ran it: `TS2322: Type 'import("libs/web/data-access/src/lib/account").Account[]' is not assignable to type 'import("libs/web/ui/src/lib/account").Account[]'. Property 'openedAt' is missing …`, pointing at `accounts-page.html:12:3` (plus `TS2353` errors from specs that build accounts with `openedAt`). The error lands in the feature, the only project allowed to see both shapes. Restore the field with `git checkout -- libs/web/data-access/src/lib/account.ts`.
:::

:::trap Two interfaces named Account is not duplication by accident
It looks like copy-paste. It is a seam: ui states what it needs to draw a card, data-access states what the API returns, and the feature connects them. If ui ever needs a field the API lacks, the compiler says so in the feature, not in a component that should know nothing about HTTP.
:::

The fix also changes `affected`, from lesson 32. `npx nx show projects --affected -t test --files=libs/web/data-access/src/lib/accounts-store.ts` listed five projects at lesson 34 and four now (Figure 35.6).

```diagram
{
  "figure": "35.6",
  "caption": "Removing ui's edge into data-access takes web-ui out of every affected run triggered by a store change.",
  "look": "Look at the right-hand list: `web-ui` is gone. Its 11 tests no longer run when `AccountsStore` changes, because no file in ui can see the store.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "affected project" } ],
  "left": { "title": "lesson 34", "spec": { "type": "stack", "layers": [
    { "label": "web-data-access", "role": "frontend", "mono": true },
    { "label": "web-feature-accounts", "role": "frontend", "mono": true },
    { "label": "web-feature-auth", "role": "frontend", "mono": true },
    { "label": "ledger-web", "role": "frontend", "mono": true },
    { "label": "web-ui", "role": "frontend", "mono": true, "accent": true }
  ] } },
  "right": { "title": "lesson 35", "spec": { "type": "stack", "layers": [
    { "label": "web-data-access", "role": "frontend", "mono": true },
    { "label": "web-feature-accounts", "role": "frontend", "mono": true },
    { "label": "web-feature-auth", "role": "frontend", "mono": true },
    { "label": "ledger-web", "role": "frontend", "mono": true }
  ] } },
  "verdict": "Same change to accounts-store.ts; one project fewer to test."
}
```

## What the rule cannot see

The rule reads `import` statements in files ESLint lints, and nothing else. `ledger-api` is Java and its edge to `api-contract` is lesson 32's `implicitDependencies` entry, so `type:api` and `scope:api` are declarations of intent today; they start to bite when a TypeScript project carries them. For boundaries across languages the docs point to a separate conformance plugin, which Ledger does not use.

Generated code needs the opposite treatment. Before this lesson `nx lint api-client` reported `✖ 134 problems (44 errors, 90 warnings)` from files the generator rewrites on every run (`prefer-const`, `no-explicit-any`). The root config now ignores them:

```js
{
  // Generated code is not ours to lint: it is rewritten by `nx run api-client:generate`.
  ignores: ['**/dist', '**/out-tsc', '**/src/generated/**'],
},
```

For exceptions, `notDependOnLibsWithTags` forbids tags anywhere down the tree and a project-level `allow` list whitelists import paths; Ledger needs neither.

:::yourturn Which project would lint catch?
For each change, say whether `npx nx run-many -t lint` fails and in which project. (a) `AccountsStore` in data-access imports `MoneyPipe` from `@ledger/web/ui` to format a total. (b) `ledger-web`'s `app.ts` statically imports `@ledger/web/feature-accounts` to read a route title. (c) A Java class in `ledger-core` reads `libs/web/ui/src/lib/account.ts` as a resource.

---

(a) `web-data-access` fails: `type:data-access` may depend on data-access and client only. The builder's probe printed `A project tagged with "type:data-access" can only depend on libs tagged with "type:data-access", "type:client"`. Formatting belongs in ui or in the feature. (b) `ledger-web` fails, but not because of tags: app → feature is allowed. The rule prints `Static imports of lazy-loaded libraries are forbidden.`, because a static import would pull the lazy chunk from lesson 34 back into `main`. (c) Nothing fails: Java is not linted, and a resource path is not an import. Boundaries cover TypeScript imports only.
:::

The `lint` target that ran all of these is in none of the eight `project.json` files; lesson 36 shows where it comes from.

## Your task

:::recipe
1. **See the red state:** `npx nx test web-ui --output-style=static` fails with `TS2307: Cannot find module './account'`; `npx nx run-many -t lint` fails only in `api-client`, with the generated code's `✖ 134 problems (44 errors, 90 warnings)` (step 4 removes them); the other projects pass, because nothing is forbidden yet.
2. **Tag** all eight projects in their `project.json` (`"tags": [...]` next to `projectType`), using the table under "A tag is a label".
3. **Constrain:** in the root `eslint.config.mjs`, replace the catch-all `depConstraints` entry with the ten constraints listed above; keep `enforceBuildableLibDependency` and `allow`.
4. **Ignore generated code:** set the `ignores` entry to `['**/dist', '**/out-tsc', '**/src/generated/**']`.
5. **Read the violations:** `npx nx run-many -t lint --output-style=static` reports three errors, all in `web-ui`.
6. **Fix them:** create `libs/web/ui/src/lib/account.ts` as listed, export it from `libs/web/ui/src/index.ts`, and import `Account` from `./account` in `account-card.ts`, `account-list.ts` and your `account-card.spec.ts`.
7. **Clean up the peer dependency:** `npx nx lint web-ui --fix`.
8. `npx nx run-many -t lint` and `npx nx run-many -t test --exclude=ledger-api` both pass.
9. Press **Check my work** (or `npm run check -- 35 --repo practice`). The probe check writes two forbidden imports into temporary files, expects lint to refuse both, and deletes them.
:::

Checked: `npx nx run-many -t lint --output-style=static` → `Successfully ran target lint for 6 projects` (3.0 s, no cache); web tests unchanged at 63.

:::answers
1. The root `eslint.config.mjs`. `@nx/enforce-module-boundaries` maps the import to `web-feature-auth` through the project graph, reads its `type:feature` tag and finds it missing from `type:ui`'s list, which is only `type:ui`. The compiler stays quiet and the graph gains the edge because TypeScript accepts any import that resolves.
2. `web-feature-accounts` already imports `web-ui`, so the new import closes a loop. The rule checks for cycles whatever the constraints say, and reports the cycle instead of the tag mismatch, even with the catch-all configuration.
3. TypeScript is structurally typed: data-access's `Account` has every field ui's `Account` requires, so the assignment in the template type-checks. If they drift, the error appears in the feature's template (`accounts-page.html:12:3` when we removed `openedAt`), where the two shapes meet.

*Folders suggest an architecture; tags and constraints make lint enforce it.*
:::

## Takeaways

1. A tag is a label in `project.json`; a `depConstraints` entry is a rule about labels, and a project with several tags must satisfy every rule that selects one of them.
2. `@nx/enforce-module-boundaries` checks TypeScript imports against the project graph on every lint; cycles are refused even without tags, and the `@nx/dependency-checks` error next to a boundary error is a symptom, not the cause.
3. Let the lower layer own the shape it needs (ui's four-field `Account`) and let the layer that sees both connect them; structural typing makes that free.

## Suggested reading

- [Nx — Enforce module boundaries](https://nx.dev/docs/features/enforce-module-boundaries): tags, the flat-config rule block, tag formats (`*`, exact, regex, glob) and the untagged-project rule.
- [Nx — Tag in multiple dimensions](https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions): the `type`/`scope` split this lesson uses, and `allSourceTags`.
- [Nx — Ban dependencies with certain tags](https://nx.dev/docs/guides/enforce-module-boundaries/ban-dependencies-with-tags): `notDependOnLibsWithTags`, which follows the whole dependency tree.
- [Nx — Tags allow list](https://nx.dev/docs/guides/enforce-module-boundaries/tags-allow-list): the per-project escape hatch for one import path.
- [Nx — Enforce module boundaries rule](https://nx.dev/docs/kb/enforce-module-boundaries): every option, including `enforceBuildableLibDependency` from lesson 33 and `bannedExternalImports`.
- [TypeScript — Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html): why two `Account` interfaces with the same members are interchangeable.
