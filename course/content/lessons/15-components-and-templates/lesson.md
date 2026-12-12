---
id: "15"
slug: "15-components-and-templates"
title: "Standalone components and templates"
phase: 3
minutes: 60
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
figures: 3
---

## The one thing to remember

An Angular **component** is three things tied together by one decorator: a TypeScript **class** that holds data, an HTML **template** that says how to draw it, and a **selector**, the custom tag (`<ledger-account-card>`) that places it on the page. You never touch the DOM: you describe a card *for any account*, the parent hands Carol's account in through an **input**, and Angular draws it and keeps it drawn.

:::keyidea
**A template describes the screen as a function of the component's state; it is not a sequence of DOM edits.** Data enters a component through its inputs, flows down the tree, and the template re-renders when it changes.
:::

## Questions this lesson answers

- What is a component, and why does `AccountCard` need no constructor and no `render()` method?
- How does the list hand each card its account, and what stops you from forgetting to?
- Why does `@for` refuse to compile without `track`?
- Money arrives as the string `"7.50"`: what does that cost the badge rule?

## Components: a class, a template, a selector

*Question: what is the smallest piece of an Angular screen, and how does Angular know where to put it?*

:::intuition
**A component is a rubber stamp: design it once, press it wherever its tag appears.** Ledger's branch has one customer-card design: name left, balance right, a red sticker when the balance is low. The design is the template, the stamp's name is the selector, and every `<ledger-account-card>` is one press, inked with a different account.
:::

TypeScript you need today:

| TypeScript | Python equivalent |
|---|---|
| `export interface Account { id: number; balance: string }` | `class Account(TypedDict)`: a shape, erased at run time |
| `import { Account } from './account'` | `from .account import Account` |
| `readonly account = …` (class field) | an attribute nobody may rebind (compiler-enforced) |
| `protected lowBalance` | `_low_balance`, but enforced; templates may read it |
| `input.required<Account>()` | `<Account>` is a type argument, like `list[Account]` |
| `() => Number(x) < 10` | `lambda: float(x) < 10` |

:::jargon Decorator, selector, host element, standalone
- A **decorator** is `@Name(...)` above a class. Like Python's, it receives the class; `@Component({...})` attaches **metadata** (`selector`, `templateUrl`, `styleUrl`, `imports`) that the Angular compiler reads at build time.
- A **selector** names the tag that creates the component. The `ledger-` prefix is this project's ESLint rule.
- The **host element** is the actual `<ledger-account-card>` in the page; the template renders inside it.
- **Standalone** (the default since Angular 19): the component lists everything its template uses in its own `imports`.
:::

When Angular meets `<ledger-account-card [account]="account" />` in the list's template:

1. **Build time:** the compiler finds the tag among `AccountList`'s `imports` and type-checks the binding.
2. **Run time:** Angular creates the host element and an `AccountCard`; you never call `new`.
3. It sets the `account` input from the parent's expression.
4. It renders `account-card.html` inside the host, styled by `account-card.css` (scoped to this component).

```diagram
{
  "figure": "3.1",
  "caption": "Ledger's first screen is a three-level component tree, and data enters each level only through the input binding drawn on its connector.",
  "look": "Look at what the cards do not know: none of them knows where its account came from. Today App holds a hard-coded array; in lesson 17 the API fills it. AccountCard does not change by a single line, and Carol's card (outlined) is the only one with a badge.",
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

The smallest runnable component is three lines of metadata and a class:

```ts
@Component({
  selector: 'ledger-greeting',
  template: `<p>Hello, {{ name }}!</p>`,   // ← inline template; Ledger keeps templates in .html files
})
export class Greeting {
  protected name = 'Alice';                 // ← the template can read protected members
}
// any component with Greeting in its imports can now write <ledger-greeting />
```

Ledger's first file is the shape every component shares, mirroring the backend's `AccountResponse`:

**`apps/ledger-web/src/app/accounts/account.ts`**

```ts
/**
 * One bank account as the Ledger API returns it (`GET /api/accounts` → `AccountResponse[]`).
 * `balance` is a string on purpose: JSON numbers are floats, and "100.10" must stay exactly "100.10".
 */
export interface Account {
  id: number;
  ownerName: string;
  balance: string;          // ← lesson 11's decision: money travels as "100.00"
  openedAt: string;         // ← ISO-8601 timestamp, also a string in JSON
}
```

:::gotcha
**A component used in a template but missing from `imports` is a build error.** Drop `AccountCard` from `AccountList`'s `imports` and the build stops with `NG8001: 'ledger-account-card' is not a known element` and `NG8002: Can't bind to 'account' since it isn't a known property of 'ledger-account-card'`. Nothing is global.
:::

You'll see this in older code: `@NgModule({ declarations: [AccountCard] })` files and `standalone: false`. Ledger has no NgModules.

## Templates and inputs: how data reaches the card

*Question: how does a value get from a class into the page, and from a parent into its child?*

:::intuition
**An input is a labelled slot on the card: the parent slides a file in; the card can read it but never write on it.** The teller (`AccountList`) slides Carol's file into the slot marked `account`; forget the file and the branch manager (the compiler) refuses to open the branch.
:::

Templates look like Jinja2, but are compiled to JavaScript and type-checked against the class:

| Syntax | Name | Ledger example | Meaning |
|---|---|---|---|
| `{{ expr }}` | interpolation | `{{ account().ownerName }}` | render as text |
| `[name]="expr"` | property binding | `[account]="account"` | set a DOM property or input |
| `@if (expr) { … }` | control flow | `@if (lowBalance()) { … }` | render when truthy |
| `@for (x of xs; track key) { … } @empty { … }` | control flow | `track account.id` | one block per item |

`input()` returns an `InputSignal`: a read-only box you read **by calling it**, `this.account()`. (A **signal**, lesson 16's subject, is a value read with `()` whose readers Angular remembers.) `input.required` has no default, so a parent that forgets `[account]` fails the build: `NG8008: Required input 'account' from component AccountCard must be specified`. `computed(() => …)` is a **derived** signal: `lowBalance` re-evaluates only when `account` changes.

```diagram
{
  "figure": "3.2",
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

**`apps/ledger-web/src/app/accounts/account-card.ts`**

```ts
import { Component, computed, input } from '@angular/core';
import { Account } from './account';

@Component({
  selector: 'ledger-account-card',          // ← the tag: <ledger-account-card>
  templateUrl: './account-card.html',       // ← path relative to THIS file
  styleUrl: './account-card.css',           // ← styles apply to this component only
})
export class AccountCard {                  // ← no "Component" suffix (style guide: file account-card.ts → class AccountCard)
  /** The account to show. Required: a parent that forgets `[account]` gets a compile error, not a blank card. */
  readonly account = input.required<Account>();

  /** Derived state lives in a computed, so the template never repeats the rule. Money is a string → Number() first. */
  protected readonly lowBalance = computed(() => Number(this.account().balance) < 10);
}
```

**`apps/ledger-web/src/app/accounts/account-card.html`**

```html
<article class="card">
  <h3 class="owner">{{ account().ownerName }}</h3>   <!-- ← call the signal: account(), not account -->
  <p class="balance">{{ account().balance }}</p>
  @if (lowBalance()) {
    <span class="badge">Low balance</span>             <!-- ← the spec looks for class "badge" -->
  }
</article>
```

Style guide: `account-card.ts` holds `AccountCard` (template and styles share the name), `protected` for template-only members, `readonly` for what Angular initialises.

:::docs https://angular.dev/guide/components/inputs
"If you try to use a component without specifying all of its required inputs, Angular reports an error at build-time."
:::

:::gotcha
**Forgetting the `()` on a signal.** `{{ account.ownerName }}` fails with `TS2339: Property 'ownerName' does not exist on type 'InputSignal<Account>'`: `account` is the box, `account()` its contents. And `this.account().balance < 10` compares a string with a number: `TS2365: Operator '<' cannot be applied to types 'string' and 'number'`. Convert first, and keep the literal `< 10`: lesson 22 flips it to prove your tests notice.
:::

You'll see this in older code: `@Input() account!: Account;`, read without `()`. Still supported; new code uses `input()`.

### When does the screen update? Zoneless, in one paragraph

Older apps loaded **zone.js**, which patched every browser event and timer so Angular could re-check the whole page after *anything*. Angular 22 is **zoneless**: it re-renders when something it can see changes (a signal the template read, a bound event listener, `setInput` in a test). So on-screen state lives in signals from lesson 16 on.

:::docs https://angular.dev/guide/zoneless
"Zoneless is the default in Angular v21+ so you do not need to do anything to enable it."
:::

## Control flow: `@if`, and `@for` with `track`

*Question: how does a template show something only sometimes, or once per item, without rebuilding the page?*

:::intuition
**`track` is the account number printed on each card: it tells "Bob's balance changed" apart from "Bob left and a stranger sat down".** A clerk who checks numbers keeps Bob's card and rewrites the balance; one who can't tell cards apart shreds the lot and prints new ones.
:::

`@for (account of accounts(); track account.id)` repeats its block per account; `track` names a unique, stable key. When the array changes Angular compares keys: same key, reuse the DOM block and update its bindings; new key, create one; missing key, destroy it. `@empty` renders for an empty array.

:::worked
**Input:** the list shows ids `[1, 2, 3]`, then receives a **new** array `[1, 2, 4]` in which account 1's balance changed (fresh objects, as an API response always is).

| Key | Before | After | With `track account.id` |
|---|---|---|---|
| 1 | Alice 100.00 | Alice 125.00 | block kept, balance text updated |
| 2 | Bob 50.00 | Bob 50.00 | block kept, nothing to do |
| 3 | Carol 7.50 | (gone) | block destroyed |
| 4 | (none) | Dave 20.00 | block created |

With `track account` (object identity) every new object is a stranger: three cards destroyed, three created. Invisible in a demo, costly in a 500-row history.
:::

**`apps/ledger-web/src/app/accounts/account-list.ts`**

```ts
import { Component, input } from '@angular/core';
import { Account } from './account';
import { AccountCard } from './account-card';

@Component({
  selector: 'ledger-account-list',
  imports: [AccountCard],                  // ← everything this template uses, listed here
  templateUrl: './account-list.html',
})
export class AccountList {
  /** The accounts to render — the list owns no data, it only displays what its parent hands it. */
  readonly accounts = input.required<Account[]>();
}
```

**`apps/ledger-web/src/app/accounts/account-list.html`**

```html
<section class="account-list">
  @for (account of accounts(); track account.id) {     <!-- ← key = the account id -->
    <ledger-account-card [account]="account" />         <!-- ← self-closing tag is fine for components -->
  } @empty {
    <p class="empty">No accounts yet.</p>              <!-- ← the spec expects "no accounts" -->
  }
</section>
```

Finally `App`, the root component `main.ts` bootstraps as `<ledger-root>`, owns the demo data and replaces the Nx welcome page.

**`apps/ledger-web/src/app/app.ts`**

```ts
import { Component } from '@angular/core';
import { Account } from './accounts/account';
import { AccountList } from './accounts/account-list';

@Component({
  imports: [AccountList],                  // ← NxWelcome and RouterModule are gone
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
  <ledger-account-list [accounts]="accounts" />   <!-- ← a plain array, so no () here -->
</main>
```

:::gotcha
**`track` is not optional.** Delete it: `NG5002: @for loop must have a "track" expression`. The trap is silencing it with a bad key: `track $index` keeps cards by position (after a re-sort, each card's DOM and focus now show another customer); `track account` re-creates every card whenever fresh objects arrive, i.e. every API response. Use the server's id. Older code wrote `*ngFor="let a of accounts; trackBy: byId"`, with `trackBy` optional and usually forgotten, and `*ngIf`; the check rejects both.
:::

## Your task

:::jargon Spec, TestBed, fixture (you will read these before lesson 22 teaches them)
- A **spec** (`*.spec.ts`) is a test file; `describe`/`it`/`expect` come from **Vitest**, the runner (pytest functions plus `assert`).
- **TestBed** is a throwaway Angular app built inside the test, so a component can be created without a browser page.
- `TestBed.createComponent(AccountCard)` returns a **fixture**, a handle on one rendered component: `fixture.nativeElement` is its DOM, `fixture.componentRef.setInput('account', …)` binds an input as a parent would.
- `await fixture.whenStable()` waits until Angular has finished rendering: zoneless for "now look".
:::

:::recipe
Run commands from the practice repo root.

1. **See the failure.** Read `apps/ledger-web/src/app/accounts/account-card.lesson-15.spec.ts` and `account-list.lesson-15.spec.ts`, then run
   ```bash
   npx nx test ledger-web --include='**/*.lesson-15.spec.ts'
   ```
   It fails with `Could not resolve "./account-card"`. (`--include` limits the run to matching spec files.)
2. **Create `apps/ledger-web/src/app/accounts/account.ts`** with the `Account` interface shown above.
3. **Create the card:** `accounts/account-card.ts` and `accounts/account-card.html` exactly as listed above. Then `accounts/account-card.css` (styling only, not checked):
   ```css
   .card { border: 1px solid #d0d4da; border-radius: 8px; padding: 0.75rem 1rem; display: grid; grid-template-columns: 1fr auto; gap: 0.25rem 1rem; align-items: center; }
   .owner { margin: 0; font-size: 1rem; }
   .balance { margin: 0; font-variant-numeric: tabular-nums; text-align: right; }
   .badge { grid-column: 1 / -1; justify-self: start; font-size: 0.75rem; padding: 0.1rem 0.5rem; border-radius: 999px; background: #ff8a8a; color: #15181d; }
   ```
4. **Create the list:** `accounts/account-list.ts` and `accounts/account-list.html` as listed above.
5. **Rewire the root:** replace `app/app.ts` and `app/app.html` with the listings above, then delete `app/nx-welcome.ts` (nothing imports it any more).
6. **Optional global styles:** replace the comment in `apps/ledger-web/src/styles.css` with
   ```css
   :root { color-scheme: light; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #15181d; background: #f3f4f6; }
   body { margin: 0; }
   .shell { max-width: 48rem; margin: 0 auto; padding: 1.5rem 1rem; display: grid; gap: 1rem; }
   .account-list { display: grid; gap: 0.75rem; }
   ```
7. **Run the specs again** (same command as step 1), then `npx nx build ledger-web`.
8. **Look at it:** `npx nx serve ledger-web`, open http://localhost:4200: three cards, a badge on Carol's only. Ctrl+C stops it.
9. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-15.spec.ts'` → `Test Files 2 passed (2)` · `Tests 5 passed (5)`.
Checked: `npx nx build ledger-web` → `main-….js 201.36 kB` raw, `55.30 kB` estimated transfer, Angular included.
Checked: `npx nx run-many -t test` → `Successfully ran target test for 2 projects` (ledger-web and the Maven backend).

What the automated checks verify:

- **Lesson 15 specs pass (account-card + account-list .lesson-15.spec.ts):** owner and `100.00` rendered; a `.badge` "Low balance" at `5.00`, none at `10.00`; one `<ledger-account-card>` per account, "No accounts" when empty.
- **Every project's tests still pass (npx nx run-many -t test):** these specs plus every backend test from phases 1–2.
- **Component shape: Account interface, input.required, @if/@for with track, style-guide file names:** `balance: string`, the selector, `input.required` (no `@Input()`), the literal `< 10`, `class="badge"` inside `@if`, `@for … track`, no `*ngIf`/`*ngFor` or `.component.ts` names.

## Where this fits

Phases 1–2 built a bank with no face: a Spring Boot 4.1 API on port 8080 that opens accounts, takes deposits, moves money under locks and pages history. Phase 3 gives it a face, `apps/ledger-web`, and each lesson calls an endpoint you built:

| Endpoint (built in lesson) | Returns | Frontend lesson |
|---|---|---|
| `GET /api/accounts` (04) | `AccountResponse[]` | 17: load the list |
| `GET /api/accounts/{id}` (04, 404 from 06) | `AccountResponse` or a 404 problem | 18: detail page |
| `POST /api/accounts/{id}/deposits` (11) | `TransactionResponse` (201) | 19: deposit form |
| `POST /api/transfers` (12–13) | `TransferResponse`, or 422 insufficient funds | 20: transfer form |
| `GET /api/accounts/{id}/transactions?page=` (14) | `PageResponse<TransactionResponse>` | 21: history |

Today's `Account` copies `AccountResponse` from the shared API shapes sheet; `balance: string` is lesson 11's money decision arriving across the wire. Phase 4 generates these interfaces from the OpenAPI contract; until then you keep them in sync by hand.

```diagram
{
  "figure": "3.3",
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
    { "state": "built", "label": "phases 1–2" },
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
    { "id": "app", "label": "ledger-app", "sub": "controllers · :8080", "role": "backend", "state": "built", "mono": true, "x": 375, "y": 40, "w": 135, "h": 46 },
    { "id": "core", "label": "ledger-core", "sub": "entities · services", "role": "backend", "state": "built", "mono": true, "x": 375, "y": 126, "w": 135, "h": 40 },
    { "id": "flyway", "label": "Flyway", "role": "infra", "state": "built", "x": 375, "y": 180, "w": 64, "h": 28 },
    { "id": "h2", "label": "H2", "role": "infra", "state": "built", "x": 446, "y": 180, "w": 64, "h": 28 },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "state": "muted", "mono": true, "x": 375, "y": 222, "w": 135, "h": 28 },
    { "id": "security", "label": "JWT security", "role": "backend", "state": "muted", "x": 375, "y": 258, "w": 135, "h": 28 },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "state": "built", "x": 375, "y": 294, "w": 135, "h": 28 }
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

## Answers to the opening questions

- **Class + template + selector**, tied by `@Component`. Angular constructs the card per tag and re-renders it when the signals it reads change.
- **`[account]="account"` on each card**; `input.required` makes a forgotten binding build error NG8008.
- **`track` maps DOM blocks to items** so cards are kept, not rebuilt; it is mandatory (NG5002) because a bad key is a silent performance bug.
- **Strings stay exact**, but the rule must convert: `Number(this.account().balance) < 10`, or TS2365.
