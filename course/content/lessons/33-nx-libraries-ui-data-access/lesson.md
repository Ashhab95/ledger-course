---
id: "33"
slug: "33-nx-libraries-ui-data-access"
title: "Libraries and generators I: ui and data-access"
phase: 6
minutes: 100
format: 3
concepts:
  - { name: "Nx — Project dependency rules (library types)", url: "https://nx.dev/docs/kb/project-dependency-rules" }
  - { name: "Nx — Monorepo folder structure", url: "https://nx.dev/docs/kb/folder-structure" }
  - { name: "Nx — Generate code", url: "https://nx.dev/docs/features/generate-code" }
  - { name: "Nx — Angular generators (library)", url: "https://nx.dev/docs/technologies/angular/generators" }
  - { name: "Nx — Crafting your workspace", url: "https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace" }
  - { name: "Nx — Project configuration (dependsOn)", url: "https://nx.dev/docs/reference/project-configuration" }
files:
  - "libs/web/ui/src/index.ts"
  - "libs/web/ui/project.json"
  - "libs/web/data-access/src/index.ts"
  - "libs/web/data-access/project.json"
  - "libs/api-client/project.json"
  - "tsconfig.base.json"
  - "nx.json"
  - "apps/ledger-web/src/app/accounts/deposit-form.ts"
prereqs: ["32"]
figures: 7
deferred:
  - { what: "feature libraries: moving the pages, the forms and the login page out of the app, which then becomes a thin shell", where: "lesson 34" }
  - { what: "when a library should be buildable and when not", where: "lesson 34" }
  - { what: "forbidding the ui library's import from data-access: tags and the lint rule that enforces which library may use which", where: "lesson 35" }
  - { what: "the `lint` target the generator's ESLint file creates, and the rule that fills a library's `peerDependencies`", where: "lesson 36" }
---

After lesson 32, Nx knows which projects depend on which, skips the ones a change cannot reach, and replays results it has already computed. But it can only skip whole projects, and Ledger's frontend is one project. Every page, form, store, API adapter and Alice's account card live in `apps/ledger-web`, so a one-word change to the card's template reruns every web test: 63 of them, the store's and the login page's included. This lesson cuts the app's reusable parts out into two **libraries**: one for the pieces that draw things, one for the pieces that fetch and hold data. Alice sees exactly the same bank afterwards. What changes is the shape Nx reasons with: after this lesson the same template edit runs 46 tests instead of 63, and each part of the frontend has one public door through which the rest of the code must come.

```diagram
{
  "type": "map",
  "view": "workspace",
  "highlight": "web-libs",
  "builtThrough": "33",
  "figure": "33.1",
  "caption": "This lesson cuts the Angular app's reusable parts out into libraries, the new box between the app and the generated client.",
  "look": "Look at where the crimson box sits: under `apps/ledger-web`, which imports it, and above the generated client, which it imports. Until this lesson the app held all of it, and Nx could only treat the app as one unit."
}
```

Figure 33.1 is lesson 32's workspace map with one new box, in crimson: `libs/web/*`, the frontend libraries. The map draws them as one box; this lesson makes two of them (lesson 34 adds the "features"), and Figure 33.2 draws the two separately, with every import between them.

## One big room cannot be partly affected

Lesson 32 ended with a rule: Nx decides per project. It looks at which project a changed file belongs to and follows the arrows from there. The unit of skipping is the project, never a file inside it.

That rule is why the frontend is still slow to retest. In the renovation picture, the whole Angular app is one enormous room. Retile a corner of it, Alice's card, and the inspector must go over the whole room again, the store, the transfer form and the login page included, because the plan does not say which corner is which. A second inspection is no cheaper than the first.

There is a second cost, and it matters more when you work with an assistant. In one big room every file can reach every other. Nothing stops the account card from reaching into the store and changing a balance, or the store from importing a page. Lesson 07 had the same problem in the server: before `ledger-core` existed, nothing stopped the rules from touching HTTP, and the cure was a module that could not see the web. Habits erode; walls do not.

The cure is the same here. Cut the app into smaller rooms, each a project of its own, with walls between them and a door in each wall.

```diagram
{
  "figure": "33.2",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "Two libraries turn the frontend from one box into three, and every arrow between them is an import Nx can follow.",
  "look": "Look at the crimson box in (b): web-data-access sits between the app and the generated client, so a change to a store reaches the app and the ui library, while a change to the card never reaches the store.",
  "legend": [
    { "role": "frontend", "label": "Angular projects" },
    { "role": "build", "label": "the contract" },
    { "line": "dashed", "label": "implicit" }
  ],
  "panels": [
    { "title": "(a) before: the frontend is one project", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "pages, card, stores, APIs", "role": "frontend", "mono": true, "x": 0, "y": 20, "w": 170, "h": 44 },
        { "id": "client", "label": "api-client", "role": "frontend", "mono": true, "x": 230, "y": 20, "w": 120, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "build", "mono": true, "x": 400, "y": 20, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "client" },
        { "from": "client", "to": "contract", "style": "dashed" }
      ]
    } },
    { "title": "(b) after: two libraries cut out of it", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web", "sub": "pages, forms, shell", "role": "frontend", "mono": true, "x": 0, "y": 20, "w": 170, "h": 44 },
        { "id": "ui", "label": "web-ui", "sub": "card, list, pipe", "role": "frontend", "mono": true, "x": 0, "y": 120, "w": 170, "h": 44 },
        { "id": "da", "label": "web-data-access", "sub": "stores, APIs, auth", "role": "frontend", "mono": true, "accent": true, "x": 230, "y": 120, "w": 140, "h": 44 },
        { "id": "client", "label": "api-client", "role": "frontend", "mono": true, "x": 230, "y": 20, "w": 120, "h": 44 },
        { "id": "contract", "label": "api-contract", "role": "build", "mono": true, "x": 400, "y": 20, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "client" },
        { "from": "web", "to": "ui" },
        { "from": "web", "to": "da" },
        { "from": "ui", "to": "da" },
        { "from": "da", "to": "client" },
        { "from": "client", "to": "contract", "style": "dashed" }
      ]
    } }
  ]
}
```

## What a library is: a room with doors

A **library**, in Nx's sense, is a project that has no starting point of its own. The app has a file that the browser runs first; a library has none. It exists to be imported by other projects. You have already used one without the name: the generated client from lesson 26 is a library that the app imports.

Picture each library as a room in the house with walls and one door. Visitors from other rooms come in through the door and see only what has been put out for them in the doorway. The filing cabinets further in are private. Because every visitor must use the door, you can count the visits, and a renovation inside the room is safe as long as what stands in the doorway does not change.

The door is a real file. Every library has a `src/index.ts`, and whatever it exports is the library's **public API**: the names other projects may import. Everything else in the library's folder is private. Here is the ui library's door after this lesson:

```ts libs/web/ui/src/index.ts
// The PUBLIC API of the ui library. Other projects import from '@ledger/web/ui' and see only what is exported
// here; everything else under src/lib is private to the library.
export * from './lib/account-card';
export * from './lib/account-list';
export * from './lib/money-pipe';
```

Each line says "make every name exported by that file available through this door". In Python terms, `index.ts` is a package's `__init__.py` that re-exports the names the package wants to offer, and a file it does not mention is like a module whose name starts with an underscore, except that here the rule is enforced.

```diagram
{
  "figure": "33.3",
  "type": "boxes",
  "width": 520,
  "caption": "A library is a room whose only door is index.ts: other projects import the library's name, and only what the door exports comes through.",
  "look": "Look at the arrow from the deposit form: it ends at the door, never at a file inside. The form does not know, and must not know, which file inside the room the card lives in.",
  "legend": [
    { "role": "frontend", "label": "Angular code" },
    { "box": "accent", "label": "the public API" }
  ],
  "groups": [
    { "label": "libs/web/ui", "nodes": ["door", "card", "list", "pipe"], "role": "frontend" }
  ],
  "nodes": [
    { "id": "form", "label": "deposit-form.ts", "sub": "in the app", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 130, "h": 44 },
    { "id": "door", "label": "src/index.ts", "sub": "the door", "role": "frontend", "mono": true, "accent": true, "x": 220, "y": 90, "w": 110, "h": 44 },
    { "id": "card", "label": "account-card.ts", "role": "frontend", "mono": true, "x": 380, "y": 30, "w": 120, "h": 34 },
    { "id": "list", "label": "account-list.ts", "role": "frontend", "mono": true, "x": 380, "y": 95, "w": 120, "h": 34 },
    { "id": "pipe", "label": "money-pipe.ts", "role": "frontend", "mono": true, "x": 380, "y": 160, "w": 120, "h": 34 }
  ],
  "edges": [
    { "from": "form", "to": "door", "label": "imports" },
    { "from": "door", "to": "card", "style": "muted" },
    { "from": "door", "to": "list", "style": "muted" },
    { "from": "door", "to": "pipe", "style": "muted" }
  ]
}
```

**But why bother with a door?** Three reasons, and each one is something you will rely on.

The first is the graph. Nx draws an arrow wherever one project imports another. If every import comes through the door, the graph is exactly the list of doors each room uses, and lesson 32's affected and cache are as precise as the rooms are small.

The second is freedom inside. The ui library can rename a private helper, split a file in two or move it to a subfolder, and no other project can break, because no other project ever named those files. Only a change to what the door exports can affect a visitor.

The third is review. When you ask an assistant to add something and the change touches only one room's private files, you know before reading further that no other project's behaviour can change. When it changes a door, you know to look at every room that uses it.

:::keyidea A library's door is its index.ts
A library is a project that other projects import. Its `src/index.ts` is its public API: only the names exported there can be imported from outside, and everything else in the library is private. Every import from another project goes through that door, which is what makes the project graph exact and lets the inside of a room change without breaking its neighbours.
:::

## Which code goes in which room

Cutting the app into rooms raises the next question: where does each piece go? The Nx docs name four kinds of library, and they map onto the branch picture cleanly.

| Kind | Nx's definition | In the branch | In Ledger |
|---|---|---|---|
| **ui** | "A UI library is a collection of related presentational components." | the counter's display panels: they show what they are handed | the account card, the account list, the money pipe |
| **data-access** | "Data-access libraries contain code that function as client-side delegate layers to server tier APIs." | the counter's back office: the runners to the window and the boards that hold the answers | the stores, the API adapters, the auth plumbing, the types they speak |
| **feature** | "A feature library contains a set of files that configure a business use case or a page in an application." | one desk of the counter, with its own panels and its own runner | the accounts page, the transfer form, the login page (lesson 34) |
| **util** | "A utility library contains low level code used by many libraries." | the pencils and rubber stamps every desk uses | none yet |

The test for **ui** is "does it only draw what it is given?". Alice's account card takes an account through an input and announces a click through an output; it never asks a server for anything and never changes the bank's state. That makes it ui.

The test for **data-access** is "does it talk to the server, or hold the answers?". `AccountsStore` is lesson 16's display board, the one place that holds the list of accounts; `AccountsApi` is lesson 17's accounts desk, the one place that knows the account addresses. Both belong there, together with the types that describe what the server sends back, such as the account and the transaction.

Lesson 30 parked a question that this table answers. Its login page, its `AuthStore`, its interceptor (the clip that attaches Alice's card to every slip) and its route guard had to live somewhere when the app was split. Three of the four are data-access: the store holds who is logged in, the interceptor changes outgoing requests, and the guard decides access from the store; none of them draws anything. The login page is a page, a feature, and it stays in the app until lesson 34 gives features their own libraries.

```diagram
{
  "figure": "33.4",
  "type": "tree",
  "direction": "right",
  "width": 520,
  "caption": "After the move, the ui library holds what draws, the data-access library holds what fetches and remembers, and the pages stay in the app for now.",
  "look": "Look at what is left in the app: pages and forms only. Every one of them now reaches the card and the store through a door instead of a relative path.",
  "legend": [
    { "role": "frontend", "label": "Angular code" },
    { "role": "neutral", "label": "folder" }
  ],
  "root": { "label": "frontend", "role": "neutral", "children": [
    { "label": "libs/web/ui", "sub": "draws", "role": "frontend", "mono": true, "accent": true, "children": [
      { "label": "card, list", "role": "frontend" },
      { "label": "money-pipe", "role": "frontend", "mono": true }
    ] },
    { "label": "libs/web/data-access", "sub": "fetches", "role": "frontend", "mono": true, "children": [
      { "label": "stores, APIs", "role": "frontend" },
      { "label": "auth", "role": "frontend", "mono": true },
      { "label": "types", "role": "frontend", "mono": true }
    ] },
    { "label": "apps/ledger-web", "sub": "pages", "role": "frontend", "mono": true, "children": [
      { "label": "pages, forms", "role": "frontend" }
    ] }
  ] }
}
```

:::yourturn Which room?
Using the table, put each of these pieces in ui, data-access, or "stays in the app for now": (a) the account card component, (b) the accounts store, (c) the accounts page, (d) the auth guard, (e) the money pipe, (f) the transaction type.
---
(a) ui. It draws one account from its input and emits `selected` when clicked; it calls no service.

(b) data-access. It is state: the one board that holds the accounts.

(c) Stays in the app. It injects the store and the API, fetches the accounts when it opens and decides what to draw from them. That makes it a container for one use case, a feature; lesson 34 moves it.

(d) data-access. It reads the auth store and allows or refuses a route; it draws nothing.

(e) ui. A pure presentation helper that templates use to format money.

(f) data-access. It is a type the server speaks. The course keeps all the server's types (account, transaction, transfer) with the adapters that return them.
:::

The Nx docs add a rule about which kind may use which: a ui library may depend on "ui, util", a data-access library on "data-access, util", and a feature on "Any type". Keep it in mind for the next Your turn.

## How an import finds a library

The deposit form is still in the app, and it needs the money pipe (now in the ui room) and the store (now in the data-access room). Here is how its imports change:

```ts apps/ledger-web/src/app/accounts/deposit-form.ts (imports, before)
import { MoneyPipe } from '../shared/money-pipe';
import { problemMessage } from '../shared/problem-detail';
import { Transaction } from '../transactions/transaction';
import { Account } from './account';
import { AccountsApi } from './accounts-api';
import { AccountsStore } from './accounts-store';
```

```ts apps/ledger-web/src/app/accounts/deposit-form.ts (imports, after)
import { MoneyPipe } from '@ledger/web/ui';
import { Account, AccountsApi, AccountsStore, problemMessage, Transaction } from '@ledger/web/data-access';
```

Six paths that named files became two lines that name rooms. But there is no folder called `@ledger` anywhere, not even among the downloaded packages. How does the compiler find the code?

Through a path alias, which lesson 26 introduced for the generated client: a line in `tsconfig.base.json`, the compiler settings that every project in the workspace builds on, that says "when you see this name, read that file". After this lesson there are three:

```json tsconfig.base.json (the paths block)
"paths": {
  "@ledger/api-client": ["./libs/api-client/src/index.ts"],
  "@ledger/web/ui": ["./libs/web/ui/src/index.ts"],
  "@ledger/web/data-access": ["./libs/web/data-access/src/index.ts"]
}
```

Each alias points at a library's door, never inside the room. The Angular build, the test runner and Nx all read the same file, so they all agree on what `@ledger/web/ui` means. In Python terms, an alias does the job of putting a package on `sys.path` under a chosen name.

:::worked One import, resolved
The deposit form says `import { AccountsStore } from '@ledger/web/data-access';`. Trace how the compiler finds the class, and how Nx learns that the app depends on the library.

**Solution.**

| Step | Who | What happens |
|---|---|---|
| 1 | the TypeScript compiler | the name does not start with `.`, so it is not a relative path; the compiler looks it up in the aliases before the downloaded packages |
| 2 | `tsconfig.base.json` | the alias maps it to `./libs/web/data-access/src/index.ts` |
| 3 | the library's `index.ts` | `export * from './lib/accounts-store'` passes the class on |
| 4 | the compiler | `AccountsStore` is the same class lesson 16 wrote; Angular still makes one instance for the whole app |
| 5 | Nx | reads the same import and the same alias, and draws the arrow `ledger-web → web-data-access` |

The graph file at the end of this lesson shows all the arrows such imports produce:

```text
ledger-web -> web-ui(static), web-data-access(static), api-client(static)
web-ui -> web-data-access(static)
web-data-access -> api-client(static)
api-client -> api-contract(implicit)
ledger-api -> api-contract(implicit)
```
:::

```diagram
{
  "figure": "33.5",
  "type": "stack",
  "width": 520,
  "caption": "An alias import travels through tsconfig.base.json to the library's index.ts, and only names exported there come back.",
  "look": "Look at the crimson layer: the whole mapping is one line of settings, and the import never names a folder inside the library, which is what keeps src/lib private.",
  "legend": [ { "role": "frontend", "label": "Angular code" }, { "role": "build", "label": "settings" } ],
  "layers": [
    { "id": "form", "label": "deposit-form.ts", "sub": "from '@ledger/web/data-access'", "role": "frontend", "mono": true },
    { "id": "paths", "label": "tsconfig.base.json", "sub": "alias → libs/web/data-access/src/index.ts", "role": "build", "mono": true, "accent": true },
    { "id": "index", "label": "src/index.ts", "sub": "export * from './lib/accounts-store'", "role": "frontend", "mono": true },
    { "id": "store", "label": "src/lib/accounts-store.ts", "sub": "class AccountsStore (lesson 16)", "role": "frontend", "mono": true }
  ],
  "arrows": [
    { "from": "form", "to": "paths", "label": "a name", "step": 1 },
    { "from": "paths", "to": "index", "label": "a file", "step": 2 },
    { "from": "index", "to": "store", "label": "re-export", "step": 3 }
  ]
}
```

### Relative inside a room, the alias across rooms

That gives one rule for every import you write from now on. Inside a library, files import each other with relative paths, as they always have: the account card imports `'./money-pipe'`, because both are in the ui room. Across projects, only the alias. A path such as `'../../../../libs/web/ui/src/lib/money-pipe'` would compile, but it walks around the door: it hides the arrow from the public API, it breaks the day the file moves, and this lesson's check rejects it.

:::trap A relative path that leaves its project is not an import, it is a break-in
An assistant fixing a "cannot find module" error will sometimes write the long relative path, because it works at once. It reaches past the door into a private file, and nobody reviewing the library's `index.ts` can see that someone depends on that file. Inside a room, relative; across rooms, the alias, and only the alias root (`@ledger/web/ui`, never `@ledger/web/ui/src/lib/…`).
:::

:::yourturn The card needs an Account
After the move, `account-card.ts` in the ui library still needs the `Account` type, which now lives in data-access. (a) Write its import. (b) Which arrow does that add to the graph? (c) Is it allowed by the docs' rule about which kind may use which?
---
(a) `import { Account } from '@ledger/web/data-access';`. The type is in another project, so the alias.

(b) `web-ui → web-data-access`, the arrow from the card's room in Figure 33.2(b).

(c) No: a ui library may depend on "ui, util", and data-access is neither. The answer key does exactly this on purpose, because it works and it is what most people write first. Lesson 35 turns the rule into a lint check, watches this import fail, and moves the type to where the rule allows.
:::

:::trap @ledger/web/ui is not a valid npm package name
The generator's help says the import path "Must be a valid npm name", and npm names have at most one slash (`@scope/name`); `@ledger/web/ui` has two. The generator, the compiler and the library packager all accept it, and these libraries are marked private and never published, so the course keeps the names. A library you meant to publish would need a name such as `@ledger/web-ui`.
:::

## A generator builds the empty room

A library needs more than an `index.ts`. It needs a `project.json` with its targets, three or four compiler settings files, test settings, lint settings, an alias in `tsconfig.base.json` and new entries in `nx.json`. Writing those by hand would be slow and easy to get subtly wrong, so Nx writes them for you.

A **generator** is a program that writes or edits files in the workspace for you, from a template and a few options. The Nx docs: "generators are just functions with a specific signature and input options that get invoked by Nx". In Python terms it is like `cookiecutter`, with one difference: a generator also edits files that already exist, such as the alias list. Lesson 15's app came from a generator, which is why its first page said "Welcome ledger-web".

Here is the command for the ui library. Read the whole line as "make an Angular library in `libs/web/ui`, called `web-ui`, imported as `@ledger/web/ui`":

```bash
npx nx g @nx/angular:library libs/web/ui --name=web-ui --importPath=@ledger/web/ui \
  --buildable --unitTestRunner=vitest-angular --prefix=ledger
```

The options are lookup; ask your assistant or the Nx docs when you need a different one. One is worth knowing now: `--buildable` gives the library a `build` target of its own, so it can be compiled and packaged alone, which the next section explains. The course needs it because the test setup used here requires it.

Adding `--dry-run` to the end makes the generator print what it would do and touch nothing. That is the safe way to read a generator before trusting it:

```text
UPDATE nx.json
CREATE libs/web/ui/project.json
CREATE libs/web/ui/README.md
CREATE libs/web/ui/ng-package.json
CREATE libs/web/ui/package.json
CREATE libs/web/ui/tsconfig.json
CREATE libs/web/ui/tsconfig.lib.json
CREATE libs/web/ui/tsconfig.lib.prod.json
CREATE libs/web/ui/src/index.ts
CREATE libs/web/ui/tsconfig.spec.json
UPDATE tsconfig.base.json
CREATE libs/web/ui/src/lib/web-ui/web-ui.css
CREATE libs/web/ui/src/lib/web-ui/web-ui.spec.ts
CREATE libs/web/ui/src/lib/web-ui/web-ui.ts
CREATE libs/web/ui/src/lib/web-ui/web-ui.html
CREATE libs/web/ui/eslint.config.mjs
UPDATE package.json

NOTE: The "dryRun" flag means no changes were made.
```

The CREATE lines are the empty room: settings files you will not edit, plus a placeholder component (`web-ui`) that you delete, since the room's real furniture is Ledger's. The three UPDATE lines are the ones to read, because they change files the whole workspace shares:

- **`tsconfig.base.json`** gains the alias, the line of the previous section.
- **`nx.json`** gains defaults for the library's build and test tools: both cached, the build after its dependencies' builds (lesson 32's `^build`, now with real work to do).
- **`package.json`** gains a few development packages, including the tool that packages Angular libraries; the real run then installs them, so you need the network once.

:::tryit With your assistant: generate, then read the UPDATE lines
**Predict first.** Ask your assistant: "Generate an Nx Angular library for Ledger's data-access code." Before it runs anything, write down which files outside `libs/` you expect it to change, and what you would refuse.

**Where to look.** A good answer uses the `@nx/angular:library` generator (ideally with `--dry-run` first) rather than creating the files by hand, and you can check its UPDATE lines against the three above. Refuse an answer that writes a library folder by hand with no `project.json` (Nx would not know it is a project) or no alias (every import would need a long relative path). Then check the alias points at `src/index.ts`, and that the import path is the one the course uses, `@ledger/web/data-access`.
:::

## Buildable: each room must stand on its own

With the libraries generated, the files moved and the imports fixed, every web test passes. The answer key's builder then tried the new build target of the data-access library, and it failed:

```text
$ npx nx build web-data-access --output-style=static
error TS6059: File '…/libs/api-client/src/generated/encoder.ts' is not under 'rootDir'
'…/libs/web/data-access/src'. 'rootDir' is expected to contain all source files.
```

(one such error per generated file.) Green tests and a red build: what does the build check that the tests never do?

The tests, like the app's own build, compile everything from source, following the aliases from one room's door to the next; the generated client's TypeScript is simply part of the program they compile. A library's own `build` target works differently. It packages one room, on its own, from that room's folder only, into a ready-made package in the workspace's dist folder. Anything outside the room must arrive as a package that has already been built. The data-access library uses the generated client, and the client had no `build` target, so there was nothing to arrive. The house rule is: **a buildable library may only use buildable libraries.** The workspace's lint tool, a program that checks source code against rules without running it (lesson 35 introduces it properly), says the same in its own words: "Buildable libraries cannot import or export from non-buildable libraries".

So the generated client becomes buildable too. It needs the same small settings files the generator wrote for the other two libraries, and one `build` target. The listings are in the task; they are copies of the data-access library's files with one folder level less in each path. The one line worth reading in the client's new target is `"dependsOn": ["generate"]`. With no caret in front, it means "this project's own generate target first": the client's sources must be generated before they can be packaged.

Now lesson 32's `^build` has work to do. Building the ui library builds its whole chain first:

```text
$ rm -rf dist && npx nx build web-ui --output-style=static
 NX   Running target build for project web-ui and 3 tasks it depends on:
> nx run api-client:generate  [local cache]
> nx run api-client:build:production
✔ Built @ledger/api-client
> nx run web-data-access:build:production
✔ Built @ledger/web/data-access
> nx run web-ui:build:production
✔ Built @ledger/web/ui
  Run duration:      3.0s
```

```diagram
{
  "figure": "33.6",
  "type": "boxes",
  "width": 520,
  "caption": "Building the ui library now builds its whole chain first, because ^build follows the graph down to the generated client.",
  "look": "Look at the crimson arrow: it is the only plain dependsOn in the chain. Every other arrow is ^build, the default from lesson 32 that had nothing to do until today.",
  "legend": [ { "role": "build", "label": "task" }, { "role": "infra", "label": "dist output" } ],
  "nodes": [
    { "id": "ui", "label": "web-ui:build", "role": "build", "mono": true, "x": 0, "y": 0, "w": 175, "h": 40 },
    { "id": "da", "label": "web-data-access:build", "role": "build", "mono": true, "x": 0, "y": 90, "w": 175, "h": 40 },
    { "id": "cb", "label": "api-client:build", "role": "build", "mono": true, "x": 0, "y": 180, "w": 175, "h": 40 },
    { "id": "gen", "label": "api-client:generate", "role": "build", "mono": true, "x": 310, "y": 180, "w": 175, "h": 40 },
    { "id": "dist", "label": "dist/libs/web/ui", "sub": "a ready-made package", "role": "infra", "mono": true, "x": 310, "y": 0, "w": 200, "h": 44 }
  ],
  "edges": [
    { "from": "ui", "to": "da", "label": "^build", "mono": true },
    { "from": "da", "to": "cb", "label": "^build", "mono": true },
    { "from": "cb", "to": "gen", "label": "generate", "style": "accent", "mono": true },
    { "from": "ui", "to": "dist", "label": "writes", "style": "muted" }
  ]
}
```

:::trap A buildable library is not how the app uses it
`npx nx build ledger-web` does not build the libraries first and never reads `dist/libs`. The Angular app's build compiles the libraries' source files as part of its own program, through the aliases, exactly as before the split. Being buildable here buys two things: the test setup the course uses, and a check that each room stands on its own. It does not make the app build faster. Whether a library should be buildable at all is lesson 34's question.
:::

One more gap shows on a fresh copy of the workspace, where the generated client's folder does not exist yet (it is never committed, lesson 26). The app's targets run the generator first, because lesson 26 told them to; the new libraries' test targets do not, and their tests fail with "Cannot find module './generated'". The fix is one entry in `nx.json`, on the default for the libraries' test tool: `"dependsOn": ["^generate"]`, "run `generate` on the projects I depend on first". Nx looks through projects that have no such target, so even the ui library's tests, which reach the client only through data-access, get a generated client first.

## What the split bought

Now repeat lesson 32's experiment. The tooltip on the "Low balance" badge goes into the card's template, which now lives in the ui room:

```text
$ npx nx show projects --affected -t test --files=libs/web/ui/src/lib/account-card.html --json
["ledger-web","web-ui"]
```

The data-access library is not on the list. Its inputs do not include the ui library, because no arrow points from data-access to ui: the store never imports the card. Running the affected tests, the ui library ran 11 tests and the app 35. The store's 17 tests did not run, and they could not have noticed the change.

```diagram
{
  "figure": "33.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same template edit selects one big test task before the split and two of three smaller ones after it; the store's 17 tests no longer run for a change to the card.",
  "look": "Look at the dashed box in (b): web-data-access is skipped because no arrow leads from it to the edited library. The crimson box is where the edit landed.",
  "legend": [ { "role": "frontend", "label": "test task runs" }, { "box": "dashed", "label": "not selected" } ],
  "panels": [
    { "title": "(a) before: edit account-card.html in the app", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web:test", "sub": "18 files · 63 tests", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 10, "w": 200, "h": 44 }
      ],
      "edges": []
    } },
    { "title": "(b) after: edit it in libs/web/ui", "spec": { "type": "boxes",
      "nodes": [
        { "id": "web", "label": "ledger-web:test", "sub": "9 files · 35 tests", "role": "frontend", "mono": true, "x": 0, "y": 10, "w": 160, "h": 44 },
        { "id": "ui", "label": "web-ui:test", "sub": "4 files · 11 tests", "role": "frontend", "mono": true, "accent": true, "x": 180, "y": 10, "w": 160, "h": 44 },
        { "id": "da", "label": "web-data-access:test", "sub": "5 files · 17 tests", "role": "frontend", "mono": true, "dashed": true, "x": 360, "y": 10, "w": 160, "h": 44 }
      ],
      "edges": [
        { "from": "web", "to": "ui", "style": "muted" },
        { "from": "ui", "to": "da", "style": "muted" }
      ]
    } }
  ]
}
```

:::worked Where the 63 tests went
Before the split, the app alone ran every web test. Add them up after the split: was any test lost?

**Solution.** Run every web project's tests, as the task's last step does:

| Project | Test files | Tests |
|---|---|---|
| `web-ui` | 4 | 11 |
| `web-data-access` | 5 | 17 |
| `ledger-web` | 9 | 35 |
| total | 18 | 63 |

Before the split the app reported 18 test files and 63 tests. The same 18 files now run in three projects, in 6.3 s when nothing is cached. Most tests are still in the app, because the pages and forms are still there; lesson 34 moves them out, and from then on a card edit stops running the page tests too.
:::

:::yourturn Predict the selection
At the end of this lesson, predict the affected test projects for an edit to (a) the store, `accounts-store.ts`, (b) the app's root component, `app.ts`, (c) `tsconfig.base.json`.
---
(a) All three: `["web-data-access","ledger-web","web-ui"]`. The store is data-access's own file, and both other web projects have an arrow to data-access.

(b) `["ledger-web"]` only: nothing has an arrow to the app.

(c) Every project, the Java server included: `["web-data-access","ledger-api","ledger-web","web-ui"]`. Nx treats this shared settings file as an input of every task. Adding a library edits it, so the commit that adds a library retests everything once. These are the outputs we got.
:::

## Your task

:::recipe Split the app into a ui library and a data-access library
Work in `practice/`, the top folder of the workspace; every command runs there. The generator installs packages, so you need the network once.

1. Start the lesson. Open the Build tab and press Start lesson. It moves the course's own spec files for the card, the list, the pipe, the store, the API and the interceptor into the two library folders, where the code is about to go, and updates the imports of the course specs that stay in the app. Your app now fails to compile, with "Cannot find module '@ledger/web/data-access'": that is the red you turn green.

2. Commit what you have, so every file below is tracked by Git and the moves are easy to review:

   ```bash
   git add -A && git commit -m "lesson 33 start"
   ```

3. Generate the two libraries (each command runs `npm install` at the end):

   ```bash
   npx nx g @nx/angular:library libs/web/ui --name=web-ui --importPath=@ledger/web/ui \
     --buildable --unitTestRunner=vitest-angular --prefix=ledger
   npx nx g @nx/angular:library libs/web/data-access --name=web-data-access --importPath=@ledger/web/data-access \
     --buildable --unitTestRunner=vitest-angular --prefix=ledger
   ```

4. Delete the placeholders and move the code into the rooms. This block does it with `git mv`, so Git records moves rather than deletions:

   ```bash
   rm -rf libs/web/ui/src/lib/web-ui libs/web/data-access/src/lib/web-data-access
   A=apps/ledger-web/src/app
   UI=libs/web/ui/src/lib
   DA=libs/web/data-access/src/lib
   git mv $A/accounts/account-card.ts $A/accounts/account-card.html $A/accounts/account-card.css \
          $A/accounts/account-card.spec.ts $A/accounts/account-list.ts $A/accounts/account-list.html \
          $A/shared/money-pipe.ts  $UI/
   git mv $A/accounts/account.ts $A/accounts/accounts-api.ts $A/accounts/accounts-store.ts \
          $A/accounts/accounts-store.spec.ts $A/transactions/transaction.ts \
          $A/transfers/transfer.ts $A/transfers/transfers-api.ts $A/shared/problem-detail.ts \
          $A/auth/auth-store.ts $A/auth/auth-interceptor.ts $A/auth/auth-guard.ts  $DA/
   ```

   Your own lesson-22 specs for the card and the store move with their code; the deposit form's spec stays with the form. The app's shared folder is now empty and disappears.

5. Write the two doors. Replace `libs/web/ui/src/index.ts` with the listing in "What a library is", and `libs/web/data-access/src/index.ts` with:

   ```ts libs/web/data-access/src/index.ts
   // The PUBLIC API of the data-access library: state (stores), the API adapters, the auth plumbing and the
   // types they speak. Import from '@ledger/web/data-access' — never from a file path inside the library.
   export * from './lib/account';
   export * from './lib/accounts-api';
   export * from './lib/accounts-store';
   export * from './lib/auth-guard';
   export * from './lib/auth-interceptor';
   export * from './lib/auth-store';
   export * from './lib/problem-detail';
   export * from './lib/transaction';
   export * from './lib/transfer';
   export * from './lib/transfers-api';
   ```

6. Fix the imports, with the rule: relative inside a room, the alias across rooms, one import line per library. Only lines that import Ledger's own code change; the Angular imports stay. Every change, to check your work against:

   | File | Its imports of Ledger code become |
   |---|---|
   | `apps/…/accounts/deposit-form.ts` | as in "How an import finds a library" |
   | `apps/…/accounts/deposit-form.spec.ts` | `{ Account, AccountsStore }` from data-access |
   | `apps/…/accounts/accounts-page.ts` | `{ AccountList, MoneyPipe }` from ui; `{ AccountsApi, AccountsStore }` from data-access |
   | `apps/…/accounts/account-detail-page.ts` | `{ MoneyPipe }` from ui; `{ AccountsApi, AccountsStore }` from data-access |
   | `apps/…/transactions/transactions-page.ts` | `{ MoneyPipe }` from ui; `{ Page, Transaction }` from data-access |
   | `apps/…/transfers/transfer-form.ts` | `{ MoneyPipe }` from ui; `{ AccountsApi, AccountsStore, problemMessage, TransferResponse, TransfersApi }` from data-access |
   | `apps/…/auth/login-page.ts` | `{ AuthStore, problemMessage }` from data-access |
   | `apps/…/app.ts` | `{ AuthStore }` from data-access |
   | `apps/…/app.config.ts` | `{ authInterceptor }` from data-access (the `provideApi` import stays) |
   | `apps/…/app.routes.ts` | `{ authGuard }` from data-access |
   | `libs/web/ui/…/account-card.ts` | `{ MoneyPipe }` from `'./money-pipe'`; `{ Account }` from data-access |
   | `libs/web/ui/…/account-card.spec.ts`, `account-list.ts` | `{ Account }` from data-access |
   | `libs/web/data-access/…/accounts-api.ts` | `{ Transaction }` from `'./transaction'` |

   ("from ui" means `from '@ledger/web/ui'`; "from data-access" means `from '@ledger/web/data-access'`.)

7. Make the generated client buildable. Create these five files in `libs/api-client`:

   ```json libs/api-client/ng-package.json
   {
     "$schema": "../../node_modules/ng-packagr/ng-package.schema.json",
     "dest": "../../dist/libs/api-client",
     "lib": {
       "entryFile": "src/index.ts"
     }
   }
   ```

   ```json libs/api-client/package.json
   {
     "name": "@ledger/api-client",
     "version": "0.0.1",
     "peerDependencies": {
       "@angular/common": "^22.2.0",
       "@angular/core": "^22.2.0",
       "rxjs": "~7.8.0"
     },
     "sideEffects": false,
     "private": true
   }
   ```

   ```json libs/api-client/tsconfig.json
   {
     "extends": "../../tsconfig.base.json",
     "compilerOptions": {
       "isolatedModules": true,
       "target": "es2022",
       "strict": true,
       "emitDecoratorMetadata": false,
       "module": "preserve"
     },
     "angularCompilerOptions": {
       "enableI18nLegacyMessageIdFormat": false,
       "strictInjectionParameters": true,
       "strictInputAccessModifiers": true,
       "strictTemplates": true
     },
     "files": [],
     "include": [],
     "references": [
       {
         "path": "./tsconfig.lib.json"
       }
     ]
   }
   ```

   ```json libs/api-client/tsconfig.lib.json
   {
     "extends": "./tsconfig.json",
     "compilerOptions": {
       "outDir": "../../dist/out-tsc",
       "declaration": true,
       "declarationMap": true,
       "inlineSources": true,
       "types": []
     },
     "include": ["src/**/*.ts"],
     "exclude": ["src/**/*.spec.ts", "src/**/*.test.ts"]
   }
   ```

   ```json libs/api-client/tsconfig.lib.prod.json
   {
     "extends": "./tsconfig.lib.json",
     "compilerOptions": {
       "declarationMap": false
     },
     "angularCompilerOptions": {}
   }
   ```

   Then add a `build` target to `libs/api-client/project.json`, after the `generate` target (mind the comma between them):

   ```json libs/api-client/project.json (inside "targets")
   "build": {
     "executor": "@nx/angular:ng-packagr-lite",
     "outputs": ["{workspaceRoot}/dist/{projectRoot}"],
     "dependsOn": ["generate"],
     "defaultConfiguration": "production",
     "options": {
       "project": "libs/api-client/ng-package.json",
       "tsConfig": "libs/api-client/tsconfig.lib.json"
     },
     "configurations": {
       "production": { "tsConfig": "libs/api-client/tsconfig.lib.prod.json" },
       "development": {}
     }
   }
   ```

8. In `nx.json`, find the entry the generator added under `targetDefaults` for `"@nx/angular:unit-test"` and add `"dependsOn": ["^generate"]` to it, so the libraries' tests generate the client first.

9. Let the lint tool fill in what each library uses (a step lesson 36 explains):

   ```bash
   npx nx run-many -t lint -p web-ui web-data-access --fix
   ```

10. Run everything. Every web test should pass (11, 17 and 35 tests), then both builds:

   ```bash
   npx nx run-many -t test --exclude=ledger-api
   npx nx build web-ui
   npx nx build ledger-web
   ```

   If a test fails with "Cannot find module", an import still has an old path: apply step 6's rule to the file it names.

11. Press **Check my work** (or `npm run check -- 33` in the course folder). The checks look at the two libraries, their doors, the aliases, the imports and the graph; run every web project's tests; and build the app and the ui library's chain.
:::

## Takeaways

1. A library is a project with no starting point of its own, imported by other projects; splitting the app into libraries gives Nx smaller rooms, so a change reruns only the tests of the rooms it can reach (46 instead of 63 for a card edit).
2. A library's `src/index.ts` is its public API, reached through a path alias in `tsconfig.base.json`: import relative inside a room and through the alias across rooms, so the graph stays exact and the inside of a room can change freely.
3. A ui library draws what it is given and a data-access library talks to the server and holds the answers; a generator writes a library's settings, and a buildable library must stand on its own, so everything it uses must be buildable too.

## Suggested reading

- [Nx — Project dependency rules](https://nx.dev/docs/kb/project-dependency-rules): the four kinds of library, in the words quoted in this lesson.
- [Nx — Monorepo folder structure](https://nx.dev/docs/kb/folder-structure): which kind may depend on which; lesson 35 enforces it.
- [Nx — Generate code](https://nx.dev/docs/features/generate-code): what a generator is and how to run one.
- [Nx — Angular generators](https://nx.dev/docs/technologies/angular/generators): every option of the library generator; lookup, for the day you need a different one.
- [Nx — Crafting your workspace](https://nx.dev/docs/getting-started/tutorials/crafting-your-workspace): how Nx suggests laying out apps and libraries.
- [Nx — Project configuration](https://nx.dev/docs/reference/project-configuration): `dependsOn` with and without `^`.
