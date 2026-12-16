---
id: "15"
slug: "15-components-and-templates"
title: "Standalone components and templates"
phase: 3
minutes: 75
concepts:
  - { name: "Angular — Components (essentials)", url: "https://angular.dev/essentials/components" }
  - { name: "Angular — Anatomy of a component", url: "https://angular.dev/guide/components" }
  - { name: "Angular — Accepting data with input properties", url: "https://angular.dev/guide/components/inputs" }
  - { name: "Angular — Template syntax", url: "https://angular.dev/guide/templates" }
  - { name: "Angular — Binding dynamic text, properties and attributes", url: "https://angular.dev/guide/templates/binding" }
  - { name: "Angular — Control flow (@if, @for, track)", url: "https://angular.dev/guide/templates/control-flow" }
  - { name: "Angular — Style guide", url: "https://angular.dev/style-guide" }
  - { name: "Angular — Angular without ZoneJS (zoneless)", url: "https://angular.dev/guide/zoneless" }
files:
  - "apps/ledger-web/src/app/accounts/account.ts"
  - "apps/ledger-web/src/app/accounts/account-card.ts"
  - "apps/ledger-web/src/app/accounts/account-card.html"
  - "apps/ledger-web/src/app/accounts/account-card.css"
  - "apps/ledger-web/src/app/accounts/account-list.ts"
  - "apps/ledger-web/src/app/accounts/account-list.html"
  - "apps/ledger-web/src/app/app.ts"
  - "apps/ledger-web/src/app/app.html"
  - "apps/ledger-web/src/styles.css"
prereqs: ["01"]
figures: 7
---

:::questions
1. **One rule, three cards.** Alice has 100.00, Bob 50.00, Carol 7.50. Only Carol's card shows a "Low balance" badge, and no line of code mentions Carol. Where is that decision made, and what makes it run again?
2. **The binding you forgot.** Delete `[account]="account"` from the list's template and the build stops with `NG8008` before a browser opens. Why a compile error and not a blank card?
3. **Same people, new objects.** Reload the list with fresh objects: Alice now 125.00, Bob unchanged, Carol gone, Dave new. With `track account.id` Angular keeps 2 cards; with `track account` it keeps 0. What does the key decide?

*The first answer is a function of one input, the second a type checker that reads HTML, the third a lookup by key. Write a guess down first.*
:::

Fourteen lessons built a bank that only `curl` can see: every answer it gives is JSON on port 8080. This phase gives it a face. Before this lesson `apps/ledger-web` is the welcome page the Nx scaffold generated. After it, the page shows one card per account, with a badge on the poor one, drawn from a hard-coded array. Lesson 17 replaces that array with the real `GET /api/accounts`, and not one line you write today changes when it does.

## Fourteen lessons of backend, and nothing to look at

Phase 1 built the server: the POM (01), the application context that hands `AccountService` its repository (03), `GET /api/accounts` (04), 404s as `ProblemDetail` (06), and the `ledger-core`/`ledger-app` modules (07–08). Phase 2 made the data real: JPA and H2 (09), Flyway (10), deposits with money as an exact decimal (11), transfers (12) under a lock (13), and paged history (14). Each lesson in this phase calls one of those endpoints from the browser:

| Endpoint (built in lesson) | Returns | Used in |
|---|---|---|
| `GET /api/accounts` (04) | `AccountResponse[]` | 17 |
| `GET /api/accounts/{id}` (04, 06) | `AccountResponse` or 404 | 18 |
| `POST /api/accounts/{id}/deposits` (11) | `TransactionResponse` | 19 |
| `POST /api/transfers` (12–13) | `TransferResponse` or 422 | 20 |
| `GET /api/accounts/{id}/transactions` (14) | `PageResponse<…>` | 21 |

```diagram
{
  "figure": "15.1",
  "caption": "Phase 3 builds the whole left column, the Angular app and its dev proxy, on top of the backend that phases 1 and 2 finished.",
  "look": "Look at the single arrow crossing from the blue column into the green one: everything phase 3 builds sits to its left, and no green box changes. Today's lesson is the top-left box; the proxy that the arrow leaves from arrives in lesson 17.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "build", "label": "Build tooling" },
    { "role": "infra", "label": "Database" },
    { "state": "current", "label": "this lesson" },
    { "state": "active", "label": "phase 3" },
    { "state": "built", "label": "built in phases 1–2" },
    { "state": "muted", "label": "later" },
    { "line": "dashed", "label": "generates code" }
  ],
  "groups": [
    { "label": "apps/ledger-web", "nodes": ["web", "proxy", "client", "e2e"], "role": "frontend" },
    { "label": "apps/ledger-api", "nodes": ["app", "core", "flyway", "h2", "contract", "security", "pom"], "role": "backend" }
  ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "components · signals · forms", "role": "frontend", "state": "current", "x": 20, "y": 40, "w": 150, "h": 46 },
    { "id": "proxy", "label": "Dev proxy", "sub": "/api → :8080 · lesson 17", "role": "frontend", "state": "active", "x": 20, "y": 126, "w": 150, "h": 40 },
    { "id": "client", "label": "Generated client", "sub": "libs/api-client", "role": "frontend", "state": "muted", "x": 20, "y": 206, "w": 150, "h": 40 },
    { "id": "e2e", "label": "Playwright e2e", "role": "frontend", "state": "muted", "x": 20, "y": 286, "w": 150, "h": 32 },
    { "id": "notify", "label": "Express notifications", "sub": ":3001", "role": "backend", "state": "muted", "x": 195, "y": 40, "w": 145, "h": 46 },
    { "id": "spec", "label": "OpenAPI contract", "sub": "libs/api-contract", "role": "build", "state": "muted", "x": 195, "y": 206, "w": 145, "h": 40 },
    { "id": "nx", "label": "Nx workspace", "role": "build", "state": "muted", "x": 195, "y": 286, "w": 145, "h": 32 },
    { "id": "app", "label": "ledger-app", "sub": "controllers · :8080", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 40, "w": 135, "h": 46 },
    { "id": "core", "label": "ledger-core", "sub": "entities · services", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 126, "w": 135, "h": 40 },
    { "id": "flyway", "label": "Flyway", "role": "infra", "state": "built", "x": 370, "y": 180, "w": 64, "h": 28 },
    { "id": "h2", "label": "H2", "role": "infra", "state": "built", "x": 441, "y": 180, "w": 64, "h": 28 },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "state": "muted", "x": 370, "y": 222, "w": 135, "h": 28 },
    { "id": "security", "label": "JWT security", "role": "backend", "state": "muted", "x": 370, "y": 258, "w": 135, "h": 28 },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "state": "built", "x": 370, "y": 294, "w": 135, "h": 28 }
  ],
  "edges": [
    { "from": "web", "to": "proxy", "label": "fetch /api/**", "mono": true },
    { "from": "proxy", "to": "app", "label": "HTTP :8080", "via": [ { "x": 357, "y": 146 }, { "x": 357, "y": 63 } ], "labelPos": 0.3 },
    { "from": "app", "to": "core", "label": "calls" },
    { "from": "spec", "to": "client", "style": "dashed" },
    { "from": "spec", "to": "contract", "style": "dashed", "via": [ { "x": 357, "y": 226 }, { "x": 357, "y": 236 } ] }
  ]
}
```

Today's interface copies the first shape, `AccountResponse`, by hand; phase 4 generates such interfaces from a contract.

## A component is a class, a template and a tag

The first file is the shape of the data, copied from `AccountResponse`:

**`apps/ledger-web/src/app/accounts/account.ts`**

```ts
/**
 * One bank account as the Ledger API returns it (`GET /api/accounts` → `AccountResponse[]`).
 * `balance` is a string on purpose: JSON numbers are floats, and "100.10" must stay exactly "100.10".
 */
export interface Account {
  id: number;
  ownerName: string;
  balance: string;
  openedAt: string;
}
```

A TypeScript `interface` is a **shape the compiler checks and then erases**, like a Python `TypedDict`: at run time there is only plain JSON. `balance: string` is lesson 11's decision arriving across the wire: the backend sends `"7.50"` in quotes because a JSON number is a float.

An Angular **component** is a class with the **decorator** `@Component({...})` on top. Like a Python decorator it receives the class; what it attaches is **metadata** the compiler reads at build time: the tag, the HTML and the CSS.

**`apps/ledger-web/src/app/accounts/account-card.ts`**

```ts
import { Component, computed, input } from '@angular/core';
import { Account } from './account';

@Component({
  selector: 'ledger-account-card',
  templateUrl: './account-card.html',
  styleUrl: './account-card.css',
})
export class AccountCard {
  /** The account to show. Required: a parent that forgets `[account]` gets a compile error, not a blank card. */
  readonly account = input.required<Account>();

  /** Derived state lives in a computed, so the template never repeats the rule. Money is a string → Number() first. */
  protected readonly lowBalance = computed(() => Number(this.account().balance) < 10);
}
```

**`apps/ledger-web/src/app/accounts/account-card.html`**

```html
<article class="card">
  <h3 class="owner">{{ account().ownerName }}</h3>
  <p class="balance">{{ account().balance }}</p>
  @if (lowBalance()) {
    <span class="badge">Low balance</span>
  }
</article>
```

The **selector** `ledger-account-card` is the custom tag that creates a card (the `ledger-` prefix is a workspace lint rule). Wherever a template writes it, Angular creates that **host element**, constructs an `AccountCard` (you never call `new`) and renders `account-card.html` inside, styled by `account-card.css` for this component only. No constructor, no `render()`: the template already describes the card for *any* account.

```diagram
{
  "figure": "15.2",
  "caption": "One tag in a parent's template becomes a card in four steps, the first at build time and the other three at run time, and none of them is code you write.",
  "look": "Look at where the account enters: at badge 3, after the instance exists and before anything is drawn. The class never fetches its own data.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "role": "build", "label": "build time" }, { "role": "frontend", "label": "run time" } ],
  "nodes": [
    { "id": "tag", "label": "<ledger-account-card>", "sub": "[account] · account-list.html", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 205, "h": 44 },
    { "id": "cmp", "label": "Angular compiler", "sub": "finds the tag in imports", "role": "build", "x": 340, "y": 0, "w": 170, "h": 44 },
    { "id": "host", "label": "new AccountCard", "sub": "inside a new host element", "role": "frontend", "mono": true, "x": 340, "y": 100, "w": 170, "h": 44 },
    { "id": "in", "label": "account input set", "sub": "from the parent", "role": "frontend", "accent": true, "x": 340, "y": 200, "w": 170, "h": 44 },
    { "id": "dom", "label": "account-card.html rendered", "sub": "inside the host element", "role": "frontend", "x": 0, "y": 200, "w": 205, "h": 44 }
  ],
  "edges": [
    { "from": "tag", "to": "cmp", "label": "type-check", "step": 1 },
    { "from": "cmp", "to": "host", "label": "create", "step": 2 },
    { "from": "host", "to": "in", "label": "bind", "step": 3 },
    { "from": "in", "to": "dom", "label": "render", "step": 4 }
  ]
}
```

New TypeScript forms in these files:

| TypeScript | Python equivalent |
|---|---|
| `readonly account = …` | an attribute nobody may rebind, compiler-enforced |
| `protected lowBalance` | `_low_balance`, enforced; the template may still read it |
| `input.required<Account>()` | a type argument, like `list[Account]` |
| `() => Number(x) < 10` | `lambda: float(x) < 10` |

The file `account-card.ts` holds the class `AccountCard`, no `Component` suffix: the style guide asks only that the file name reflect the class name. Older code says `account-card.component.ts`; the shape check rejects it.

:::keyidea A template is the screen as a function of state
`account-card.html` is not a list of DOM edits. It describes the card for whatever `account()` holds; Angular applies it to draw the card and again whenever something it read changes.
:::

```diagram
{
  "figure": "15.3",
  "caption": "Ledger's first screen is a three-level component tree, and data enters each level only through the input binding drawn on its connector.",
  "look": "Look at what the cards do not know: none of them knows where its account came from. Today App holds a hard-coded array; in lesson 17 the API fills it, and AccountCard does not change by a single line. Carol's card (outlined) is the only one with a badge.",
  "type": "tree",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular component" }, { "box": "accent", "label": "the card with the badge" } ],
  "root": { "label": "App", "sub": "<ledger-root> · owns the array", "role": "frontend", "mono": true, "children": [
    { "label": "AccountList", "sub": "<ledger-account-list>", "role": "frontend", "mono": true, "edge": "[accounts]", "children": [
      { "label": "AccountCard", "sub": "Alice · 100.00", "role": "frontend", "mono": true, "edge": "[account]" },
      { "label": "AccountCard", "sub": "Bob · 50.00", "role": "frontend", "mono": true, "edge": "[account]" },
      { "label": "AccountCard", "sub": "Carol · 7.50 · badge", "role": "frontend", "mono": true, "accent": true, "edge": "[account]" }
    ] }
  ] }
}
```

The root has no parent template: the scaffold's `main.ts` calls `bootstrapApplication(App, appConfig)`, and `App`'s selector `ledger-root` matches the one tag in `index.html`. Everything below it is created by templates.

## The card reads its account through an input, and cannot write it

Next: how does a particular account get into a particular card? Templates look like Jinja2, but Angular compiles them and **type-checks them against the class**. Four constructs carry this lesson:

| Syntax | Name | Meaning |
|---|---|---|
| `{{ account().ownerName }}` | interpolation | render as text |
| `[account]="account"` | property binding | set a DOM property or an input |
| `@if (lowBalance()) { … }` | control flow | render when truthy |
| `@for (… ; track account.id) { … } @empty { … }` | control flow | one block per item |

An **input** is a property a parent sets with a property binding. `input()` returns an `InputSignal`, a read-only box whose value you get **by calling it**: `this.account()`. (A **signal** is a value read with `()` whose readers Angular remembers; lesson 16 is about nothing else.) `input.required` has no default, so the parent must bind it, and the compiler checks that it does. `computed(() => …)` is a **derived signal**: it remembers which signals its function read (here `account`) and runs again only when one of them changes. The low-balance rule lives there, once.

```diagram
{
  "figure": "15.4",
  "caption": "Data crosses from the list's template into the card only through the input, and from the input into the card's template only through reads.",
  "look": "Look at what is missing: no arrow climbs back up to account-list.html. An input is read-only inside the card, so the only way to change Carol's card is for the parent to bind a different account.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular component" }, { "box": "accent", "label": "the input (today's new piece)" } ],
  "groups": [ { "label": "AccountCard class · account-card.ts", "nodes": ["input", "computed"], "role": "frontend" } ],
  "nodes": [
    { "id": "parent", "label": "AccountList's template", "sub": "account-list.html", "role": "frontend", "x": 280, "y": 0, "w": 210, "h": 46 },
    { "id": "input", "label": "account", "sub": "input.required<Account>()", "role": "frontend", "mono": true, "accent": true, "x": 280, "y": 110, "w": 210, "h": 46 },
    { "id": "computed", "label": "lowBalance", "sub": "computed(() => … < 10)", "role": "frontend", "mono": true, "x": 20, "y": 110, "w": 180, "h": 46 },
    { "id": "template", "label": "AccountCard's template", "sub": "account-card.html", "role": "frontend", "x": 280, "y": 236, "w": 210, "h": 46 }
  ],
  "edges": [
    { "from": "parent", "to": "input", "label": "[account]=\"account\"", "mono": true },
    { "from": "input", "to": "computed", "label": "reads" },
    { "from": "input", "to": "template", "label": "account().ownerName", "mono": true },
    { "from": "computed", "to": "template", "label": "@if (lowBalance())", "mono": true, "via": [ { "x": 130, "y": 259 } ], "labelPos": 0.6 }
  ]
}
```

:::worked Three accounts, one rule
**Question.** Trace `lowBalance` for the three cards, then say what the spec checks at the boundary.

**Solution.** Each card has its own input and its own `lowBalance`; the rule converts the string first.

| Card | `account().balance` | `Number(…)` | `< 10` | Badge rendered |
|---|---|---|---|---|
| Alice | `"100.00"` | 100 | false | no |
| Bob | `"50.00"` | 50 | false | no |
| Carol | `"7.50"` | 7.5 | true | yes |

The spec renders a card at `"5.00"` and expects a "Low balance" `.badge`, then one at `"10.00"` and expects none. At the solution tag both lesson-15 specs report `Tests 5 passed (5)`.
:::

:::trap account is not account()
`account` is the box; `account()` is the `Account` inside. `{{ account.ownerName }}` fails the build with `TS2339: Property 'ownerName' does not exist on type 'InputSignal<Account>'`. Skipping the conversion, `this.account().balance < 10`, fails with `TS2365: Operator '<' cannot be applied to types 'string' and 'number'`. Keep the literal `< 10` when you convert: lesson 22 flips exactly that comparison to prove your tests notice.
:::

:::worked The binding you forgot
**Question.** In `account-list.html`, change `<ledger-account-card [account]="account" />` to `<ledger-account-card />`. What happens, and when?

**Solution.** Nothing reaches the browser. The compiler checks every use of the tag against the class behind it:

| Step | What the compiler knows | Result |
|---|---|---|
| reads `<ledger-account-card />` | the tag is `AccountCard`'s selector | resolved through `imports` |
| reads `AccountCard`'s inputs | `account` is required | needs a binding |
| looks for `[account]` on the tag | none | error |

The build printed `NG8008: Required input 'account' from component AccountCard must be specified`, as the docs promise: "If you try to use a component without specifying all of its required inputs, Angular reports an error at build-time." Put the binding back.
:::

Older code writes `@Input() account!: Account;`, read without `()`. It still works; the shape check rejects it.

:::yourturn Where is the badge boundary?
For each balance string, say whether Carol's card shows the badge, and why: (a) `"9.99"` (b) `"10"` (c) `"10.00"` (d) `""` (an empty string, which a buggy backend might send).

---

`Number` parses the string first, then the comparison is numeric. (a) 9.99 < 10: badge. (b) `Number("10")` is 10, not below 10: no badge. (c) 10 again: no badge; the trailing zeros do not matter once converted. (d) `Number("")` is **0**, so 0 < 10 and the badge appears. An empty balance looks like an empty account. The type `string` cannot rule this out; only what the backend promises to send can, which is why phase 4 writes that promise down as a contract.
:::

## Nothing is global: a template sees only what its component imports

`account-list.html` writes `<ledger-account-card>`, and the compiler found `AccountCard` behind that tag. It found it in exactly one place: the `imports` array of the component whose template uses it.

**`apps/ledger-web/src/app/accounts/account-list.ts`**

```ts
import { Component, input } from '@angular/core';
import { Account } from './account';
import { AccountCard } from './account-card';

@Component({
  selector: 'ledger-account-list',
  imports: [AccountCard],
  templateUrl: './account-list.html',
})
export class AccountList {
  /** The accounts to render — the list owns no data, it only displays what its parent hands it. */
  readonly accounts = input.required<Account[]>();
}
```

This is what **standalone** means (the default since Angular 19): each component lists in its own `imports` every component, directive and pipe its template uses. The TypeScript `import` at the top makes the class name available to the file; `imports: [AccountCard]` makes the tag available to the template. You need both.

```diagram
{
  "figure": "15.5",
  "caption": "The compiler resolves a tag only through the imports of the component whose template uses it, so removing one entry turns a working card into two build errors.",
  "look": "Look at panel (b): the template has not changed by a character. The only difference is the missing arrow from the imports array, and the compiler reports it before anything runs.",
  "type": "panels",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular code" }, { "role": "failure", "label": "build error" } ],
  "panels": [
    { "title": "(a) `imports: [AccountCard]`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tpl", "label": "<ledger-account-card>", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 34 },
        { "id": "imp", "label": "imports: [AccountCard]", "role": "frontend", "mono": true, "x": 0, "y": 84, "w": 200, "h": 34 },
        { "id": "ok", "label": "AccountCard", "sub": "compiled into the list", "role": "frontend", "mono": true, "x": 0, "y": 168, "w": 200, "h": 40 }
      ],
      "edges": [ { "from": "tpl", "to": "imp", "label": "looks up" }, { "from": "imp", "to": "ok", "label": "found" } ] } },
    { "title": "(b) `imports: []`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tpl", "label": "<ledger-account-card>", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 34 },
        { "id": "imp", "label": "imports: []", "role": "frontend", "mono": true, "x": 0, "y": 84, "w": 200, "h": 34 },
        { "id": "err", "label": "NG8001 · NG8002", "sub": "not a known element", "role": "failure", "mono": true, "accent": true, "x": 0, "y": 168, "w": 200, "h": 40 }
      ],
      "edges": [ { "from": "tpl", "to": "imp", "label": "looks up" }, { "from": "imp", "to": "err", "label": "nothing", "style": "dashed" } ] } }
  ]
}
```

Drop `AccountCard` from the array and the build stops with `NG8001: 'ledger-account-card' is not a known element` and `NG8002: Can't bind to 'account' since it isn't a known property of 'ledger-account-card'`. Older code declared components in `@NgModule` classes instead; Ledger has none. The list's template is the loop:

**`apps/ledger-web/src/app/accounts/account-list.html`**

```html
<section class="account-list">
  @for (account of accounts(); track account.id) {
    <ledger-account-card [account]="account" />
  } @empty {
    <p class="empty">No accounts yet.</p>
  }
</section>
```

And `App`, the root, owns the data for now and replaces the Nx welcome page:

**`apps/ledger-web/src/app/app.ts`**

```ts
import { Component } from '@angular/core';
import { Account } from './accounts/account';
import { AccountList } from './accounts/account-list';

@Component({
  imports: [AccountList],
  selector: 'ledger-root',
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  /** Hard-coded for now; lesson 17 replaces this array with a call to the real API. */
  protected readonly accounts: Account[] = [
    { id: 1, ownerName: 'Alice', balance: '100.00', openedAt: '2026-01-15T10:00:00Z' },
    { id: 2, ownerName: 'Bob', balance: '50.00', openedAt: '2026-01-16T10:00:00Z' },
    { id: 3, ownerName: 'Carol', balance: '7.50', openedAt: '2026-01-17T10:00:00Z' },
  ];
}
```

**`apps/ledger-web/src/app/app.html`**

```html
<main class="shell">
  <h1>Ledger</h1>
  <ledger-account-list [accounts]="accounts" />
</main>
```

`App`'s `accounts` is a plain array, so `app.html` binds it without `()`; inside `AccountList` it arrives as an input, read as `accounts()`.

:::yourturn What does App import?
(a) `App`'s template creates both an `AccountList` and, indirectly, three `AccountCard`s. Should `App`'s `imports` contain `AccountCard`? (b) What error would you get with `imports: []` in `App`?

---

(a) No. `App`'s template contains only `<ledger-account-list>`; the cards are created by `AccountList`'s template, and the compiler resolves those tags through `AccountList`'s own `imports`. Each component imports what *its* template uses, nothing more. (b) `NG8001: 'ledger-account-list' is not a known element`, plus `NG8002` for the `[accounts]` binding on it, the same pair as Figure 15.5(b) one level up.
:::

## The screen redraws only when Angular is told something changed

A template is a function of state, so something must decide when to apply it again. Older apps loaded **zone.js**, which patched every browser event and timer so Angular could re-check the page after *anything*. Angular 22 is **zoneless**: "Zoneless is the default in Angular v21+ so you do not need to do anything to enable it." It re-renders on notifications it can see: a signal a template read has changed, a listener bound in a template fired, a test called `setInput`, or something called `markForCheck()` (the `async` pipe does).

```diagram
{
  "figure": "15.6",
  "caption": "Zone.js re-checked the page after every event it had patched; a zoneless app re-renders only when a notification reaches Angular, which is why on-screen state lives in signals from lesson 16 on.",
  "look": "Look at the dashed arrow on the right: a plain field assigned inside a timer sends no notification, so nothing redraws until something else does.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular" }, { "role": "neutral", "label": "browser" }, { "line": "dashed", "label": "no notification" } ],
  "left": { "title": "with zone.js (older apps)", "spec": { "type": "boxes",
    "nodes": [
      { "id": "ev", "label": "any event or timer", "role": "neutral", "x": 0, "y": 0, "w": 200, "h": 34 },
      { "id": "zone", "label": "zone.js patch", "role": "neutral", "x": 0, "y": 84, "w": 200, "h": 34 },
      { "id": "cd", "label": "check the page", "role": "frontend", "x": 0, "y": 168, "w": 200, "h": 34 }
    ],
    "edges": [ { "from": "ev", "to": "zone", "label": "intercepted" }, { "from": "zone", "to": "cd", "label": "always" } ] } },
  "right": { "title": "zoneless (Angular 22)", "spec": { "type": "boxes",
    "nodes": [
      { "id": "sig", "label": "signal set · (click) · setInput", "role": "frontend", "x": 0, "y": 0, "w": 220, "h": 34 },
      { "id": "plain", "label": "this.x = 1 in setTimeout", "role": "neutral", "mono": true, "x": 0, "y": 84, "w": 220, "h": 34 },
      { "id": "cd", "label": "schedule a render", "role": "frontend", "accent": true, "x": 0, "y": 168, "w": 220, "h": 34 }
    ],
    "edges": [ { "from": "sig", "to": "cd", "label": "notifies", "labelPos": 0.3, "via": [ { "x": 236, "y": 17 }, { "x": 236, "y": 185 } ] }, { "from": "plain", "to": "cd", "label": "silent", "style": "dashed" } ] } }
}
```

Today the only data is an input set once, so this costs nothing. From lesson 16 on, anything that changes while the page is open lives in a signal, so that changing it is itself the notification.

:::tryit Make Bob poor
With `npx nx serve ledger-web` running (http://localhost:4200), change Bob's balance in `app.ts` from `'50.00'` to `'9.99'` and save.

**Predict first.** How many badges, on which cards?

**Where to look.** The tab reloads itself when the dev server rebuilds. In the developer tools' Elements panel, find the three `<ledger-account-card>` host elements; a badge is a `<span class="badge">` inside the `<article>`. Revert with `git checkout -- apps/ledger-web/src/app/app.ts` if you committed the lesson's work first, or retype `'50.00'`.
:::

## A list needs a key to tell an update from a replacement

`@for (account of accounts(); track account.id)` repeats its block per account; `@empty` renders for an empty array. The **`track`** expression names each item's key. When the array changes, Angular compares keys: a known key keeps its DOM block and updates its bindings, a new key gets a new block, a vanished key loses its block. The key tells "Alice's balance changed" apart from "Alice left and someone sat down in her place". From lesson 17 on this matters, because every API response is a fresh array of fresh objects.

:::worked Reloading with fresh objects
**Question.** The list shows Alice 100.00, Bob 50.00, Carol 7.50, then receives new objects: Alice 125.00, Bob 50.00, Dave 20.00 (id 4). Which card elements survive under each key?

**Solution.** Ids compare by value; objects compare by identity, and a new object never equals an old one.

| Item | Before | After | `track account.id` | `track account` |
|---|---|---|---|---|
| id 1 | Alice 100.00 | Alice 125.00 | kept, balance text updated | destroyed, re-created |
| id 2 | Bob 50.00 | Bob 50.00 | kept, nothing to do | destroyed, re-created |
| id 3 | Carol 7.50 | (gone) | destroyed | destroyed |
| id 4 | (none) | Dave 20.00 | created | created |

We ran this as a throwaway spec against the solution's `AccountList`, comparing host elements by identity: `track account.id: cards kept 2, created 1, destroyed 1`; `track account: cards kept 0, created 3, destroyed 3`. Both screens read the same; only the work differs. With three cards the difference is invisible; on a long list it is the difference between updating one text node and rebuilding every row.
:::

```diagram
{
  "figure": "15.7",
  "caption": "The same reload with two keys: tracking by id keeps the DOM of every account that is still there, tracking by object identity throws all of it away.",
  "look": "Look at Bob's row in (b) and (c): his data did not change at all, yet in (c) his card is destroyed and rebuilt because the object holding his data is new.",
  "type": "panels",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "block kept" }, { "role": "failure", "label": "block destroyed and re-created" }, { "box": "dashed", "label": "block created new" } ],
  "panels": [
    { "title": "(a) before", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "1 · Alice 100.00", "role": "frontend", "x": 0, "y": 0, "w": 140, "h": 32 },
      { "id": "b", "label": "2 · Bob 50.00", "role": "frontend", "x": 0, "y": 44, "w": 140, "h": 32 },
      { "id": "c", "label": "3 · Carol 7.50", "role": "frontend", "x": 0, "y": 88, "w": 140, "h": 32 }
    ] } },
    { "title": "(b) `track account.id`", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "1 · Alice 125.00", "role": "frontend", "x": 0, "y": 0, "w": 140, "h": 32 },
      { "id": "b", "label": "2 · Bob 50.00", "role": "frontend", "x": 0, "y": 44, "w": 140, "h": 32 },
      { "id": "d", "label": "4 · Dave 20.00", "role": "frontend", "dashed": true, "x": 0, "y": 88, "w": 140, "h": 32 }
    ] } },
    { "title": "(c) `track account`", "spec": { "type": "boxes", "nodes": [
      { "id": "a", "label": "1 · Alice 125.00", "role": "failure", "x": 0, "y": 0, "w": 140, "h": 32 },
      { "id": "b", "label": "2 · Bob 50.00", "role": "failure", "accent": true, "x": 0, "y": 44, "w": 140, "h": 32 },
      { "id": "d", "label": "4 · Dave 20.00", "role": "frontend", "dashed": true, "x": 0, "y": 88, "w": 140, "h": 32 }
    ] } }
  ]
}
```

:::keyidea The key is the item's identity, not its position
`track` must name something unique among the items that stays the same for the same real-world thing across reloads: for Ledger, the server's id. Object identity fails the moment data comes from a network; the loop index fails the moment the list is sorted.
:::

`track` is not optional: delete it and the build fails with `NG5002: @for loop must have a "track" expression`. Older code wrote `*ngFor` with an optional, usually forgotten `trackBy`, and `*ngIf`; the shape check rejects both.

:::trap A loop index is not an identity
`track $index` silences `NG5002` and looks harmless. The same reload reports `cards kept 3, created 0, destroyed 0`: the element that was Carol's now shows Dave, and anything that lived in it, such as keyboard focus, now belongs to a different customer. The control-flow guide offers `$index` only "for collections that never change"; its advice for everything else is to "select a property that uniquely identifies each item".
:::

:::yourturn Sort by balance
Suppose `App` sorted the array by balance, smallest first, and Carol then receives 100.00, moving from first place to last. (a) With `track account.id`, which card elements move or are re-created? (b) With `track $index`? (c) Under which key does keyboard focus on Carol's card stay with Carol?

---

(a) Ids 3, 2, 1 become 2, 1, 3: Alice and Bob keep their order, and Carol, now 107.50 and the largest, goes last. No key is new and none disappeared, so all three elements are kept; Angular moves Carol's element from first to last and updates her balance text. (b) Positions 0, 1, 2 stay 0, 1, 2, so all three elements are kept *in place* and each gets new text: the first element, which was Carol's, now shows Bob. (c) Only `track account.id`. Under `$index` the focus stays on the first element, which now belongs to Bob.
:::

:::yourturn What changes in lesson 17?
Lesson 17 loads the accounts from `GET /api/accounts` instead of the hard-coded array. List the files from today that must change, and the ones that need no change at all. Justify each in one sentence.

---

Only the place that owns the data changes: today that is `App`. (In lesson 16 the array moves into an `AccountsStore`, and in lesson 17 `AccountsPage` fills that store from the API.) `AccountList` needs no change, because it displays whatever array it is handed. `AccountCard` needs no change, because it draws whatever account it is handed. `account.ts` needs no change, because it already copies `AccountResponse`, including `balance: string`. And `track account.id` was chosen today precisely so that reloading from the API keeps the cards.
:::

## Your task

:::jargon Spec, TestBed, fixture (you will read these before lesson 22 teaches them)
- A **spec** (`*.spec.ts`) is a test file; `describe`/`it`/`expect` come from **Vitest** (pytest plus `assert`).
- **TestBed** is a throwaway Angular app inside the test.
- `TestBed.createComponent(AccountCard)` returns a **fixture**: `fixture.nativeElement` is its DOM, and `fixture.componentRef.setInput('account', …)` binds an input as a parent would.
- `await fixture.whenStable()` waits until Angular has rendered.
:::

:::recipe
Run commands from the practice repo root.

1. **See the failure.** Read `apps/ledger-web/src/app/accounts/account-card.lesson-15.spec.ts` and `account-list.lesson-15.spec.ts`, then run
   ```bash
   npx nx test ledger-web --include='**/*.lesson-15.spec.ts' --output-style=static
   ```
   It fails with `Could not resolve "./account-card"` (`--include` limits the run to matching specs).
2. **Create `apps/ledger-web/src/app/accounts/account.ts`** with the `Account` interface shown above.
3. **Create the card:** `accounts/account-card.ts` and `.html` as listed above, and `account-card.css` (not checked, but it must exist because `styleUrl` names it):
   ```css
   .card { border: 1px solid #d0d4da; border-radius: 8px; padding: 0.75rem 1rem; display: grid; grid-template-columns: 1fr auto; gap: 0.25rem 1rem; align-items: center; }
   .owner { margin: 0; font-size: 1rem; }
   .balance { margin: 0; font-variant-numeric: tabular-nums; text-align: right; }
   .badge { grid-column: 1 / -1; justify-self: start; font-size: 0.75rem; padding: 0.1rem 0.5rem; border-radius: 999px; background: #ff8a8a; color: #15181d; }
   ```
4. **Create the list:** `accounts/account-list.ts` and `accounts/account-list.html` as listed above.
5. **Rewire the root:** replace `app/app.ts` and `app/app.html` with the listings above; delete `app/nx-welcome.ts`.
6. **Optional global styles** in `apps/ledger-web/src/styles.css`:
   ```css
   :root { color-scheme: light; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #15181d; background: #f3f4f6; }
   body { margin: 0; }
   .shell { max-width: 48rem; margin: 0 auto; padding: 1.5rem 1rem; display: grid; gap: 1rem; }
   .account-list { display: grid; gap: 0.75rem; }
   ```
7. **Run the specs again** (same command as step 1), then `npx nx build ledger-web --output-style=static`.
8. **Look at it:** `npx nx serve ledger-web`, http://localhost:4200: three cards, one badge.
9. **Check:** **Check my work** in the course app, or `npm run check -- 15 --repo practice` from the course root.
:::

Checked: the lesson-15 specs → `Tests 5 passed (5)`; `npx nx build ledger-web --output-style=static` → `201.36 kB` raw. The checks also run every web project's tests and a shape check (`balance: string`, `input.required`, the literal `< 10`, `@for … track`, no `*ngIf`/`*ngFor`/`@Input()`/`.component.ts`).

:::answers
1. In each card's `lowBalance`, a `computed` that reads the `account` input and evaluates `Number(balance) < 10`; only Carol's is true. It re-runs when the input it read changes.
2. Templates are type-checked against the classes they use: the compiler resolves the tag through `imports`, sees `input.required`, finds no binding and stops at build time.
3. Whether a DOM block belongs to the same item after a reload. Ids are equal across reloads, so cards are kept; fresh objects never equal old ones, so tracking by object discards every card.

*Describe the card once, for any account; let the data and its keys decide the rest.*
:::

## Takeaways

1. A component is a class, a template and a selector tied by `@Component`; its template is the screen as a function of its state.
2. Data enters a component only through its inputs, read by calling them; `input.required` and the type-checker turn forgotten bindings into build errors.
3. `@for` needs a `track` key that is the item's real identity, Ledger's server id, so fresh API data updates cards instead of replacing them.

## Suggested reading

- [Components (essentials)](https://angular.dev/essentials/components): the short version of the first section.
- [Anatomy of a component](https://angular.dev/guide/components): selectors, `templateUrl`/`styleUrl`, and the standalone default.
- [Accepting data with input properties](https://angular.dev/guide/components/inputs): `input()`, `input.required`, the build-time error.
- [Template syntax](https://angular.dev/guide/templates) and [Binding](https://angular.dev/guide/templates/binding): interpolation and property binding in full.
- [Control flow](https://angular.dev/guide/templates/control-flow): `@if`, `@for`, `@empty`, and choosing a `track` expression.
- [Style guide](https://angular.dev/style-guide): file and class naming, `protected` for template-only members.
- [Angular without ZoneJS](https://angular.dev/guide/zoneless): which notifications make a zoneless app re-render.
