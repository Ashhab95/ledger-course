---
id: "16"
slug: "16-signals-services-di"
title: "Signals, services, DI — and events"
phase: 3
minutes: 80
concepts:
  - { name: "Angular — Signals (essentials)", url: "https://angular.dev/essentials/signals" }
  - { name: "Angular — Signals guide", url: "https://angular.dev/guide/signals" }
  - { name: "Angular — Effects", url: "https://angular.dev/guide/signals/effect" }
  - { name: "Angular — Dependency injection (essentials)", url: "https://angular.dev/essentials/dependency-injection" }
  - { name: "Angular — Dependency injection guide", url: "https://angular.dev/guide/di" }
  - { name: "Angular — Creating and using services", url: "https://angular.dev/guide/di/creating-and-using-services" }
  - { name: "Angular — Custom events with outputs", url: "https://angular.dev/guide/components/outputs" }
  - { name: "Angular — Adding event listeners", url: "https://angular.dev/guide/templates/event-listeners" }
  - { name: "Angular — Component host elements", url: "https://angular.dev/guide/components/host-elements" }
  - { name: "Angular — Pipes", url: "https://angular.dev/guide/templates/pipes" }
  - { name: "Angular — Styling components", url: "https://angular.dev/guide/components/styling" }
files:
  - "apps/ledger-web/src/app/accounts/accounts-store.ts"
  - "apps/ledger-web/src/app/accounts/accounts-page.ts"
  - "apps/ledger-web/src/app/accounts/accounts-page.html"
  - "apps/ledger-web/src/app/accounts/account-card.ts"
  - "apps/ledger-web/src/app/accounts/account-card.html"
  - "apps/ledger-web/src/app/accounts/account-card.css"
  - "apps/ledger-web/src/app/accounts/account-list.ts"
  - "apps/ledger-web/src/app/accounts/account-list.html"
  - "apps/ledger-web/src/app/shared/money-pipe.ts"
  - "apps/ledger-web/src/app/app.ts"
  - "apps/ledger-web/src/app/app.html"
prereqs: ["15"]
figures: 5
---

:::questions
1. **Who recalculates?** The accounts page draws a total of $157.50. You click Bob's card, then Alice's balance becomes 125.00 and the total reads $182.50. We counted: the total's formula ran twice in all, the "selected account" formula three times. Nobody called "recalculate". What decided which formula ran, and when?
2. **Two askers, one store?** `AccountsPage` and a spec both write `inject(AccountsStore)`. Before the first `inject()` we counted 0 stores; after two components asked, 1. Who builds it, and why only once?
3. **The card cannot select.** Bob's card knows it was clicked, but the selected id belongs to the page two levels up. How does the number 2 travel there, and why must `AccountList` pass it on by hand?

*The first answer is a dependency graph that keeps itself up to date. The second is Spring's application context, built lazily. The third is a bell, not a key. Guess first.*
:::

Lesson 15 left `App` holding three accounts in a plain array and handing them down. That works for one screen that never changes. It fails as soon as two parts of the app need the same accounts (lesson 19's deposit form changes a balance the list must show) or anything changes while the page is open (a zoneless app redraws only when it is notified). After this lesson the accounts live in one `AccountsStore` that any component can ask for, the page shows a live total, cards can be clicked and highlighted, and balances read `$100.00`. Lesson 17 then fills the store from the API without touching any component.

## A total that nobody recalculates

Start with the state itself. A **signal** is a box holding a value: `signal(initial)` creates one, calling it, `accounts()`, reads it, and `.set(value)` or `.update(old => new)` replaces the value. What makes it more than a variable is that **Angular records who read it**. A template that called `accounts()` is re-rendered when the value changes. A **computed** signal, `computed(() => …)`, is a read-only signal whose value is a function of other signals; Angular records which signals the function read and re-runs it only when one of them changes.

:::keyidea A signal graph is a spreadsheet
`_accounts` is a column of cells and `total` is `=SUM()` at the bottom. Change a cell and the sum is right the next time anyone looks; nobody presses "recalculate", and a sum whose cells did not change is not re-added. The docs' version: "Only the signals actually read during the derivation are tracked."
:::

The store holds the accounts and derives the total:

**`apps/ledger-web/src/app/accounts/accounts-store.ts`**

```ts
import { Injectable, computed, signal } from '@angular/core';
import { Account } from './account';

/** Until lesson 17 wires the API, the store starts with the same demo data the backend seeds. */
const DEMO_ACCOUNTS: Account[] = [
  { id: 1, ownerName: 'Alice', balance: '100.00', openedAt: '2026-01-15T10:00:00Z' },
  { id: 2, ownerName: 'Bob', balance: '50.00', openedAt: '2026-01-16T10:00:00Z' },
  { id: 3, ownerName: 'Carol', balance: '7.50', openedAt: '2026-01-17T10:00:00Z' },
];

/**
 * The single place that holds account state. Components read the signals; only the store writes them.
 * `providedIn: 'root'` = one instance for the whole app, created on first inject().
 */
@Injectable({ providedIn: 'root' })
export class AccountsStore {
  private readonly _accounts = signal<Account[]>(DEMO_ACCOUNTS);

  /** Read-only view for components: they can call it, but not set() it. */
  readonly accounts = this._accounts.asReadonly();

  /** Recomputed only when `accounts` changes. Summed in integer cents so 0.10 + 0.20 is not 0.30000000000000004. */
  readonly total = computed(
    () => this._accounts().reduce((cents, account) => cents + Math.round(Number(account.balance) * 100), 0) / 100,
  );

  setAccounts(accounts: Account[]): void {
    this._accounts.set(accounts);
  }

  /** Replace the account with the same id, or append it. Always a NEW array: signals compare by reference. */
  upsert(account: Account): void {
    this._accounts.update((accounts) =>
      accounts.some((a) => a.id === account.id)
        ? accounts.map((a) => (a.id === account.id ? account : a))
        : [...accounts, account],
    );
  }
}
```

The writable signal `_accounts` is private; components get `accounts`, made with **`asReadonly()`**, which can be called but not `set()`. Only the store's own methods write. The total sums integer cents, because the balances are lesson 11's decimal strings and `0.1 + 0.2` in floating point is `0.30000000000000004`.

The page adds one signal of its own, the selected id, and a second computed that combines it with the store:

**`apps/ledger-web/src/app/accounts/accounts-page.ts`**

```ts
import { Component, computed, inject, signal } from '@angular/core';
import { MoneyPipe } from '../shared/money-pipe';
import { AccountList } from './account-list';
import { AccountsStore } from './accounts-store';

@Component({
  selector: 'ledger-accounts-page',
  imports: [AccountList, MoneyPipe],
  templateUrl: './accounts-page.html',
})
export class AccountsPage {
  /** inject() asks the injector for the one AccountsStore — the same instance every component sees. */
  protected readonly store = inject(AccountsStore);

  protected readonly selectedId = signal<number | null>(null);

  /** Derived from two signals; re-evaluates if the selection OR the store changes (e.g. a new balance). */
  protected readonly selected = computed(
    () => this.store.accounts().find((account) => account.id === this.selectedId()) ?? null,
  );
}
```

Together they form a small graph (Figure 16.1): two writable signals at the top, two computed signals that read them, one template that reads everything.

```diagram
{
  "figure": "16.1",
  "caption": "The accounts page is a dependency graph: two writable signals at the top, two computed signals in the middle, one template that reads them.",
  "look": "Look at what is not connected: `selectedId` has no arrow to `total`. Clicking a card can therefore never make the total recompute.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "line": "muted", "label": "read by a computed" }, { "line": "primary", "label": "read by the template" }, { "box": "accent", "label": "today's key piece" } ],
  "nodes": [
    { "id": "acc", "label": "_accounts", "sub": "store · signal<Account[]>", "role": "frontend", "mono": true, "x": 150, "y": 0, "w": 180, "h": 46 },
    { "id": "sel", "label": "selectedId", "sub": "page · signal<number | null>", "role": "frontend", "mono": true, "x": 355, "y": 0, "w": 155, "h": 46 },
    { "id": "total", "label": "total", "sub": "store · computed", "role": "frontend", "mono": true, "accent": true, "x": 10, "y": 120, "w": 150, "h": 46 },
    { "id": "selected", "label": "selected", "sub": "page · computed", "role": "frontend", "mono": true, "x": 360, "y": 120, "w": 150, "h": 46 },
    { "id": "tpl", "label": "accounts-page.html", "sub": "re-renders when a signal it read changes", "role": "frontend", "mono": true, "x": 130, "y": 240, "w": 260, "h": 46 }
  ],
  "edges": [
    { "from": "acc", "to": "total", "style": "muted", "via": [ { "x": 85, "y": 23 } ] },
    { "from": "acc", "to": "selected", "style": "muted", "via": [ { "x": 310, "y": 80 }, { "x": 400, "y": 80 } ] },
    { "from": "sel", "to": "selected", "style": "muted" },
    { "from": "acc", "to": "tpl", "label": "accounts()", "mono": true },
    { "from": "total", "to": "tpl", "label": "total()", "mono": true, "via": [ { "x": 85, "y": 263 } ], "labelPos": 0.35 },
    { "from": "selected", "to": "tpl", "label": "selected()", "mono": true, "via": [ { "x": 435, "y": 263 } ], "labelPos": 0.35 }
  ]
}
```

What happens when one signal changes? A `set` or `update` marks everything that read the signal as stale, and nothing more. No formula runs at that moment. The next render reads `total()`; a stale computed re-runs its function once and caches the result, a fresh one returns its cached value. The docs put the lazy half plainly: the derivation "does not run to calculate its value until the first time you read" it.

:::worked Counting the recomputes
**Question.** The page renders with the demo accounts, you click Bob's card, then the store runs `upsert` with Alice at 125.00. How many times does each computed's function run, and what does the page show after each step?

**Solution.** Follow the arrows of Figure 16.1 from whatever changed. We instrumented a copy of the solution with a run counter inside each computed's function and drove the page from a spec:

| Step | What changed | `total` runs (cumulative) | `selected` runs | Page shows |
|---|---|---|---|---|
| `inject(AccountsStore)` | nothing read yet | 0 | 0 | — |
| first render | everything read once | 1 | 1 | Total $157.50 |
| click Bob | `selectedId` 2 | 1 | 2 | Selected: #2 Bob ($50.00) |
| `upsert(Alice 125.00)` | `_accounts` | 2 | 3 | Total $182.50 |
| two more upserts (together +5.00), then one render | `_accounts` twice | 3 | 4 | Total $187.50 |

Look at the third row: the click re-ran `selected` and left `total` alone, because `selectedId` has no arrow to it. Look at the last row: two changes before a render cost one run, because nothing read `total` in between.
:::

```diagram
{
  "figure": "16.2",
  "caption": "The same graph at three moments: a set marks only the signals downstream of what changed, and only those formulas run again.",
  "look": "Look at `total` in panel (b): its box is dashed because its formula did not run, and it still answers 157.50 from its cache.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "frontend", "label": "signal that changed or recomputed" }, { "box": "dashed", "label": "untouched, cached value" }, { "box": "accent", "label": "what was set in this step" } ],
  "panels": [
    { "title": "(a) after the first render", "spec": { "type": "boxes",
      "nodes": [
        { "id": "acc", "label": "_accounts", "sub": "Alice 100 · Bob 50 · Carol 7.50", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 230, "h": 44 },
        { "id": "sel", "label": "selectedId", "sub": "null", "role": "frontend", "mono": true, "x": 290, "y": 0, "w": 230, "h": 44 },
        { "id": "total", "label": "total", "sub": "157.50 · runs 1", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 230, "h": 44 },
        { "id": "selected", "label": "selected", "sub": "null · runs 1", "role": "frontend", "mono": true, "x": 290, "y": 90, "w": 230, "h": 44 }
      ],
      "edges": [ { "from": "acc", "to": "total", "style": "muted" }, { "from": "acc", "to": "selected", "style": "muted" }, { "from": "sel", "to": "selected", "style": "muted" } ] } },
    { "title": "(b) after `selectedId.set(2)`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "acc", "label": "_accounts", "sub": "unchanged", "role": "frontend", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 230, "h": 44 },
        { "id": "sel", "label": "selectedId", "sub": "2", "role": "frontend", "mono": true, "accent": true, "x": 290, "y": 0, "w": 230, "h": 44 },
        { "id": "total", "label": "total", "sub": "157.50 · runs 1 (cached)", "role": "frontend", "mono": true, "dashed": true, "x": 0, "y": 90, "w": 230, "h": 44 },
        { "id": "selected", "label": "selected", "sub": "Bob · runs 2", "role": "frontend", "mono": true, "x": 290, "y": 90, "w": 230, "h": 44 }
      ],
      "edges": [ { "from": "acc", "to": "total", "style": "dashed" }, { "from": "acc", "to": "selected", "style": "dashed" }, { "from": "sel", "to": "selected", "label": "stale" } ] } },
    { "title": "(c) after `upsert(Alice 125.00)`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "acc", "label": "_accounts", "sub": "a new array", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 0, "w": 230, "h": 44 },
        { "id": "sel", "label": "selectedId", "sub": "2, unchanged", "role": "frontend", "mono": true, "dashed": true, "x": 290, "y": 0, "w": 230, "h": 44 },
        { "id": "total", "label": "total", "sub": "182.50 · runs 2", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 230, "h": 44 },
        { "id": "selected", "label": "selected", "sub": "Bob · runs 3", "role": "frontend", "mono": true, "x": 290, "y": 90, "w": 230, "h": 44 }
      ],
      "edges": [ { "from": "acc", "to": "total", "label": "stale" }, { "from": "acc", "to": "selected", "label": "stale" }, { "from": "sel", "to": "selected", "style": "dashed" } ] } }
  ]
}
```

There is a third kind of signal consumer, **`effect(() => …)`**, which runs a side effect (logging, writing to `localStorage`) whenever the signals it read change. Ledger has none, on purpose. The [effects guide](https://angular.dev/guide/signals/effect): "Avoid using effects for propagation of state changes", and "use computed signals to model state that depends on other state."

:::yourturn A third computed
The page should say "1 account below $10". (a) Write the computed, and say where it belongs. (b) Which steps of the worked example would make it run?

---

(a) `readonly lowCount = computed(() => this._accounts().filter((a) => Number(a.balance) < 10).length);` in `AccountsStore`, next to `total`, because it is a fact about the accounts that any page may want. (b) The first render (it is read for the first time) and each `upsert` render. The click on Bob does not: the function never reads `selectedId`.
:::

## A signal only notices a new value

`upsert` goes out of its way to build a new array with `map` or the spread `[...accounts, account]`. That is not style. When you `set` a value, the signal compares it with the old one, and "By default, signals use referential equality" (`Object.is`). Hand it the same array object, even with different contents, and the signal decides nothing changed and tells nobody.

```diagram
{
  "figure": "16.3",
  "caption": "`update()` notifies only when it returns a different object, so mutating the array in place changes the data and leaves every reader holding a stale answer.",
  "look": "Look at the dashed, silent arrow in (b): the array really does contain 125.00, but the comparison says same object, so no notification is sent and `total` is never marked stale.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [ { "role": "frontend", "label": "Angular signal" }, { "role": "failure", "label": "stale answer on screen" }, { "line": "dashed", "label": "no notification" } ],
  "panels": [
    { "title": "(a) `accounts.map(…)` returns a new array", "spec": { "type": "boxes",
      "nodes": [
        { "id": "upd", "label": "update(fn)", "sub": "old ≠ new (Object.is false)", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 210, "h": 44 },
        { "id": "total", "label": "total", "sub": "marked stale → 175.00", "role": "frontend", "mono": true, "x": 310, "y": 0, "w": 210, "h": 44 }
      ],
      "edges": [ { "from": "upd", "to": "total", "label": "notifies", "style": "accent" } ] } },
    { "title": "(b) `accounts[i] = account; return accounts`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "upd", "label": "update(fn)", "sub": "old === new (Object.is true)", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 210, "h": 44 },
        { "id": "total", "label": "total", "sub": "cached → still 150.00", "role": "failure", "mono": true, "x": 310, "y": 0, "w": 210, "h": 44 }
      ],
      "edges": [ { "from": "upd", "to": "total", "label": "silent", "style": "dashed" } ] } }
  ]
}
```

:::trap Changing the array is not setting the signal
Rewrite `upsert` to assign into the existing array and return it, and the page spec fails: `expected '…Total across all accounts: $1…' to contain '175.00'`; the page still showed `$150.00`. The store spec, oddly, still passed, because each of its tests creates a fresh store and reads `total` for the first time after the change. Always hand `set` and `update` a new array or object.
:::

:::yourturn Which updates notify?
For each body of `_accounts.update(...)`, say whether the page's total changes: (a) `a => a.map(x => x)` (b) `a => { a.push(carol); return a; }` (c) `a => [...a]` (d) `a => a`

---

(a) Yes: `map` returns a new array, so the signal notifies; `total` re-runs and gets the same number, and the screen shows the same total. (b) No: the same array object comes back, so `Object.is` says unchanged, even though Carol was added. (c) Yes, a new array. (d) No, the same object. Notifying depends on identity, not contents: (a) and (c) cost a recompute for nothing, (b) loses a real change.
:::

## One store for the whole app: services and inject()

The store has state; now components need to reach the same instance. A **service** is a plain class with one job that Angular creates for you. `@Injectable({ providedIn: 'root' })` registers `AccountsStore` with the **root injector**, Angular's container for the whole app. A component asks for it with **`inject(AccountsStore)`** in a field initializer, and the injector hands back its one instance, creating it the first time anyone asks.

This is lesson 03 again. Spring's application context hired `AccountService` and handed it to `AccountController`'s constructor; Angular's root injector hires `AccountsStore` and hands it to `AccountsPage`'s field. If you know FastAPI, `inject()` is `Depends()` without the function parameter. The differences are when and how (Figure 16.4).

```diagram
{
  "figure": "16.4",
  "caption": "Angular's root injector and Spring's application context do the same job, one shared instance handed to whoever asks; they differ in when they build it and how you ask.",
  "look": "Look at the top box on each side: Spring builds its singletons when the context starts, Angular builds `AccountsStore` only when the first `inject()` runs.",
  "type": "compare",
  "width": 520,
  "legend": [ { "role": "backend", "label": "Spring (phase 1)" }, { "role": "frontend", "label": "Angular" } ],
  "left": { "title": "Spring ApplicationContext", "spec": { "type": "boxes", "nodes": [
    { "id": "ctx", "label": "ApplicationContext", "sub": "builds singletons at startup", "role": "backend", "x": 8, "y": 0, "w": 230, "h": 44 },
    { "id": "svc", "label": "AccountService", "sub": "@Service", "role": "backend", "mono": true, "x": 8, "y": 96, "w": 230, "h": 44 },
    { "id": "ctl", "label": "AccountController", "sub": "constructor parameter", "role": "backend", "mono": true, "x": 8, "y": 192, "w": 230, "h": 44 }
  ], "edges": [
    { "from": "ctx", "to": "svc", "label": "creates (eager)" },
    { "from": "svc", "to": "ctl", "label": "constructor(…)", "mono": true }
  ] } },
  "right": { "title": "Angular root injector", "spec": { "type": "boxes", "nodes": [
    { "id": "inj", "label": "root injector", "sub": "builds on first request", "role": "frontend", "x": 8, "y": 0, "w": 230, "h": 44 },
    { "id": "store", "label": "AccountsStore", "sub": "providedIn: 'root'", "role": "frontend", "mono": true, "x": 8, "y": 96, "w": 230, "h": 44 },
    { "id": "page", "label": "AccountsPage", "sub": "field initializer", "role": "frontend", "mono": true, "x": 8, "y": 192, "w": 230, "h": 44 }
  ], "edges": [
    { "from": "inj", "to": "store", "label": "creates (lazy)" },
    { "from": "store", "to": "page", "label": "inject(AccountsStore)", "mono": true }
  ] } },
  "verdict": "Same pattern, both singletons: you are handed the tool instead of building it."
}
```

We checked the lazy half with a probe service: zero instances before the first `inject()`, exactly one after two components had asked. The docs add that a root service is "excluded from the final production bundle if your code never explicitly uses it". `inject()` works only in an **injection context**, which for now means a field initializer or constructor of a class Angular creates. A **provider** is any instruction that tells an injector how to make something: `providedIn: 'root'` is one, and the `provide…()` calls in `app.config.ts` (`provideRouter`, and `provideHttpClient` next lesson) are others.

:::trap @Service() is not a different kind of service
The Angular 22 DI guides now show `@Service()`, which the docs call "a modern, ergonomic shorthand for the traditional `@Injectable({ providedIn: 'root' })` syntax"; it "only supports the `inject()` function". It makes the same root singleton. Ledger writes `@Injectable({ providedIn: 'root' })` because the lesson's check requires it and nearly all existing code uses it. Older code also injects through constructor parameters, `constructor(private store: AccountsStore) {}`; the style guide says "Prefer using the inject function over injecting constructor parameters", and the check rejects it.
:::

:::yourturn Why two cards, not three?
The page spec runs `TestBed.inject(AccountsStore).setAccounts([alice, bob])` and only then `TestBed.createComponent(AccountsPage)`. The store's initial value is `DEMO_ACCOUNTS`, three accounts. Why does the page render two cards? What would it render if the two lines were swapped (and the spec then awaited `whenStable()`)?

---

`TestBed.inject` asks the test's root injector, which creates the store and returns it; `setAccounts` replaces the three demo accounts with two. When the page's field initializer calls `inject(AccountsStore)`, the same injector hands back that same instance, so the page reads two accounts. Swapped, the page would be created first and see three; `setAccounts` would then set the signal the template already read, Angular would be notified, and after `whenStable()` the page would show two cards. The order changes what is on screen in between, not the end result.
:::

## The card announces; the page decides

The page owns `selectedId`. The card knows when it is clicked. The card must not reach up into the page, because then it could only ever live inside that page. Instead it declares an **output**, a custom event, and emits it:

**`apps/ledger-web/src/app/accounts/account-card.ts`**

```ts
import { Component, computed, input, output } from '@angular/core';
import { MoneyPipe } from '../shared/money-pipe';
import { Account } from './account';

@Component({
  selector: 'ledger-account-card',
  imports: [MoneyPipe],
  templateUrl: './account-card.html',
  styleUrl: './account-card.css',
  // The whole card is the clickable thing, so the listeners live on the host element (and it stays keyboard-usable).
  host: {
    role: 'button',
    tabindex: '0',
    '(click)': 'select()',
    '(keydown.enter)': 'select()',
    '[class.highlighted]': 'highlighted()',
  },
})
export class AccountCard {
  /** The account to show. Required: a parent that forgets `[account]` gets a compile error, not a blank card. */
  readonly account = input.required<Account>();

  /** Optional input with a default — the parent decides which card is highlighted. */
  readonly highlighted = input(false);

  /** Child → parent: the card announces "I was picked" and passes the id; it never changes app state itself. */
  readonly selected = output<number>();

  /** Derived state lives in a computed, so the template never repeats the rule. Money is a string → Number() first. */
  protected readonly lowBalance = computed(() => Number(this.account().balance) < 10);

  protected select(): void {
    this.selected.emit(this.account().id);
  }
}
```

`output<number>()` declares an event that carries a number. The **`host`** metadata binds things on the `<ledger-account-card>` element itself: `role` and `tabindex` are plain attributes that make it a focusable button, `'(click)': 'select()'` is an **event listener** (parentheses mean "when this event fires, run this"), `(keydown.enter)` is the same for the Enter key only, and `'[class.highlighted]'` adds the class while `highlighted()` is true. `input(false)` is an optional input with a default.

A parent listens with **event binding**, `(selected)="…"`; inside the quotes, **`$event`** is whatever was emitted. Angular's custom events **do not bubble** up the DOM the way a browser `click` does, so the list, which sits between card and page, re-emits:

**`apps/ledger-web/src/app/accounts/account-list.html`**

```html
<section class="account-list">
  @for (account of accounts(); track account.id) {
    <ledger-account-card
      [account]="account"
      [highlighted]="account.id === selectedId()"
      (selected)="selected.emit($event)"
    />
  } @empty {
    <p class="empty">No accounts yet.</p>
  }
</section>
```

`AccountList` gains `output` in its `@angular/core` import and two members (excerpt of `account-list.ts`):

```ts
  /** Which card to highlight (null = none). */
  readonly selectedId = input<number | null>(null);

  /** Re-emits a card's `selected` so the parent page does not have to know about cards at all. */
  readonly selected = output<number>();
```

**`apps/ledger-web/src/app/accounts/accounts-page.html`**

```html
<h1>Accounts</h1>
<p class="total">Total across all accounts: <strong>{{ store.total() | money }}</strong></p>

<ledger-account-list
  [accounts]="store.accounts()"
  [selectedId]="selectedId()"
  (selected)="selectedId.set($event)"
/>

@if (selected(); as account) {
  <p class="selected">Selected: #{{ account.id }} {{ account.ownerName }} ({{ account.balance | money }})</p>
} @else {
  <p class="hint">Click an account to select it.</p>
}
```

`@if (selected(); as account)` names the truthy value for use inside the block. Finally `App` shrinks to `imports: [AccountsPage]`, an empty class `export class App {}`, and `<ledger-accounts-page />` inside `<main class="shell">` in `app.html`.

```diagram
{
  "figure": "16.5",
  "caption": "One click on Bob's card travels up as two emits and one set, and comes back down as two input bindings; no component ever calls another.",
  "look": "Look at message 3: the only write in the whole trip happens in the page, the one component that owns `selectedId`.",
  "type": "sequence",
  "width": 520,
  "legend": [ { "role": "frontend", "label": "Angular component" }, { "line": "dashed", "label": "input binding, flowing down" } ],
  "actors": [
    { "id": "card", "label": "AccountCard", "sub": "Bob", "role": "frontend", "mono": true },
    { "id": "list", "label": "AccountList", "role": "frontend", "mono": true },
    { "id": "page", "label": "AccountsPage", "sub": "owns selectedId", "role": "frontend", "mono": true }
  ],
  "messages": [
    { "from": "card", "to": "card", "label": "host (click) → select()", "mono": true, "step": 1 },
    { "from": "card", "to": "list", "label": "(selected) 2", "mono": true, "step": 2 },
    { "from": "list", "to": "page", "label": "selected.emit(2)", "mono": true, "step": 2 },
    { "from": "page", "to": "page", "label": "selectedId.set(2)", "mono": true, "style": "accent", "step": 3 },
    { "from": "page", "to": "list", "label": "[selectedId] = 2", "mono": true, "style": "dashed", "step": 4 },
    { "from": "list", "to": "card", "label": "[highlighted] = true", "mono": true, "style": "dashed", "step": 4 }
  ]
}
```

:::worked One click on Bob
**Question.** Bob's card is clicked. List every signal and input that changes, in order, and say what the page shows afterwards.

**Solution.** Follow Figure 16.5, then the graph of Figure 16.1.

| Step | Where | What runs | What changes |
|---|---|---|---|
| 1 | card host | `select()` | nothing yet |
| 2 | card → list → page | `selected.emit(2)`, twice | nothing stored; events carry, they do not hold |
| 3 | page | `selectedId.set(2)` | the page's one writable signal |
| 4 | next render | `selected` recomputes; inputs re-bound | `[selectedId]` 2, Bob's `[highlighted]` true |

The spec clicks the second card and finds "Bob" in `.selected`; in our run the paragraph read `Selected: #2 Bob ($50.00)` and only Bob's host element had the class `highlighted`.
:::

:::trap $event is not always a DOM event
In `(selected)="selectedId.set($event)"`, `$event` is the number 2, because that is what the card emitted. On a native `(click)` it would be a `MouseEvent`. Name outputs as plain words, `selected`, not `onSelected`: the docs say "Avoid prefixing output names with "on"". Older code writes `@Output() selected = new EventEmitter<number>();`; the check rejects it.
:::

:::yourturn The list forgets to forward
Commit your work, then delete `(selected)="selected.emit($event)"` from `account-list.html`. (a) Does the build succeed? (b) What happens when you click Bob? (c) Which spec fails? Revert with `git checkout -- apps/ledger-web/src/app/accounts/account-list.html`.

---

(a) Yes. The card still declares its output and the page still binds `(selected)` on the list; nobody is obliged to listen to an output. (b) The card emits, nothing listens, and the event ends at the list. `selectedId` stays `null`, the hint "Click an account to select it." stays, and no card is highlighted. (c) `accounts-page.lesson-16.spec.ts`, "marks the clicked card as selected": `.selected` never appears. When we tried it the build passed and exactly that test failed: the step-1 command printed `Tests 1 failed | 9 passed (10)`. Custom events stop at the first parent; each level must pass them on.
:::

:::tryit Click, Tab, Enter
Run `npx nx serve ledger-web` and open http://localhost:4200. Click Bob, then press Tab until Carol's card has a crimson focus ring and press Enter.

**Predict first.** What does the "Selected" line say after each, and how many cards are highlighted at once?

**Where to look.** The line under the list, and the Elements panel: the `class="highlighted"` attribute should move from one `<ledger-account-card>` to another, never two at a time, because exactly one `selectedId` drives every card's `[highlighted]`.
:::

## Money is formatted once, by a pipe

Every balance and the total should read `$100.00`, not `100.00`. A **pipe** transforms a value inside a template, `{{ store.total() | money }}`. Angular ships a `CurrencyPipe`; Ledger wraps the same formatting function so that no template repeats the currency, locale and digit settings:

**`apps/ledger-web/src/app/shared/money-pipe.ts`**

```ts
import { formatCurrency } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';

/** The bank's currency. The API reports it on GET /api/bank; the frontend keeps one constant for now. */
export const LEDGER_CURRENCY = 'CAD';
/** How that currency is written on screen. A constant, because the bank has exactly one currency. */
export const LEDGER_CURRENCY_SYMBOL = '$';

/**
 * `{{ account.balance | money }}` → "$100.00".
 * A thin wrapper over Angular's `formatCurrency` so no template repeats the symbol, currency code,
 * locale and digit settings. Accepts the API's money *strings* as well as numbers (the store's total).
 */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') return '';
    return formatCurrency(Number(value), 'en-US', LEDGER_CURRENCY_SYMBOL, LEDGER_CURRENCY, '1.2-2');
  }
}
```

`@Pipe({ name: 'money' })` gives the template name; `implements PipeTransform` makes the compiler check that `transform` exists. `formatCurrency`'s arguments are the number, the locale, the symbol to print, the ISO currency code, and the digits rule `'1.2-2'`: at least one integer digit, exactly two decimals. A pipe is **pure** by default: Angular calls `transform` again only when its input value changes. Like a component, a pipe is used only where it is imported: `MoneyPipe` goes into the `imports` of both `AccountCard` (for `{{ account().balance | money }}`) and `AccountsPage`.

:::yourturn What does the pipe print?
Using the listing, give the output for (a) `'7.5'` (b) `157.5` (c) `''` (d) `'abc'`.

---

(a) `$7.50`: the string becomes 7.5 and the digits rule pads to two decimals. (b) `$157.50`; numbers are accepted because the store's total is one. (c) `''`, from the guard line. (a)–(c) are exactly the spec's cases. (d) is not tested: `Number('abc')` is `NaN`, which the guard does not catch, and when we ran it the pipe printed `$NaN`. The API only ever sends decimal strings, so the spec does not try; a stricter pipe would guard with `Number.isNaN`.
:::

Last, the card's look. Component styles are **scoped**: `account-card.css` reaches only elements in the card's own template. To style the host element itself, the stylesheet uses `:host`, and `:host(.highlighted)` matches while the host has that class:

```css
:host { display: block; cursor: pointer; border-radius: 8px; }
:host(:focus-visible) { outline: 2px solid #c8102e; outline-offset: 2px; }
:host(.highlighted) .card { border-color: #c8102e; background: #cfe4f2; }
```

From here on `AccountsStore` is the app's single source of account state: lesson 17 fills it from the API, lesson 19's deposit form calls `upsert`, and lesson 33 moves it into a library, and no component that displays accounts changes for any of them.

## Your task

:::recipe
1. **See the failure:** `npx nx test ledger-web --include='**/*.lesson-16.spec.ts' --output-style=static` cannot resolve `./accounts-store`, `./accounts-page` and `../shared/money-pipe`.
2. **Store:** create `accounts/accounts-store.ts` as listed.
3. **Pipe:** create `apps/ledger-web/src/app/shared/money-pipe.ts` as listed.
4. **Card:** replace `account-card.ts` as listed; in `account-card.html` change the balance line to `<p class="balance">{{ account().balance | money }}</p>`; in `account-card.css` put the first two `:host` rules at the top, add `background: #fff;` to `.card` after `padding`, and put the `:host(.highlighted) .card` rule right after `.card` (one declaration per line, as in the rest of the file).
5. **List:** add `output` to the import in `account-list.ts`, the two members shown, and replace `account-list.html`.
6. **Page:** create `accounts/accounts-page.ts` and `.html` as listed.
7. **Root:** `app.ts` imports `AccountsPage` from `./accounts/accounts-page`, `imports: [AccountsPage]`, `export class App {}`; `app.html` is `<main class="shell">` containing `<ledger-accounts-page />`.
8. Run the step-1 command again, then `npx nx serve ledger-web` and do the Try-it above.
9. **Check:** **Check my work** in the course app, or `npm run check -- 16 --repo practice`.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-16.spec.ts' --output-style=static` → `Test Files 3 passed (3)` · `Tests 10 passed (10)`; `npx nx build ledger-web --output-style=static` → `221.31 kB` raw (201.36 kB in lesson 15). The checks also run every web project's tests and a shape check: a `providedIn: 'root'` store with `signal`/`computed`/`setAccounts`/`upsert` and no RxJS `Subject`; `inject(AccountsStore)` and no constructor injection; `output<number>()` and no `@Output`/`EventEmitter`; `| money` on the card and the page; `MoneyPipe implements PipeTransform`.

:::answers
1. The signal graph. A `set` marks only the computeds that read the changed signal as stale, and each stale computed re-runs once, when the next render reads it. Clicking Bob changed `selectedId`, which `total` never reads; Alice's new balance replaced the `_accounts` array, which both read.
2. The root injector. `@Injectable({ providedIn: 'root' })` registers one instance, built on the first `inject()` and handed to every later asker, like Spring's context but lazy.
3. As an output: the card emits `selected(2)`, the list re-emits it because custom events do not bubble, and the page, which owns the state, runs `selectedId.set(2)`. The new id flows back down as inputs.

*Keep state in one place, derive the rest, and let children announce rather than act.*
:::

## Takeaways

1. A signal is a value whose readers Angular records; a computed re-runs, lazily and once, only when a signal it read was given a different value, so always hand `set`/`update` a new array or object.
2. Shared state lives in a root service obtained with `inject()`: one lazily created instance for the whole app, Angular's version of Spring's application context.
3. Inputs carry state down, outputs carry events up, and only the component that owns a piece of state writes it.

## Suggested reading

- [Signals guide](https://angular.dev/guide/signals): `computed` laziness, dynamic dependencies, equality, `asReadonly`.
- [Effects](https://angular.dev/guide/signals/effect): when an effect is right, and why not for derived state.
- [Creating and using services](https://angular.dev/guide/di/creating-and-using-services): `providedIn: 'root'`, `@Service()` and its limits.
- [Dependency injection guide](https://angular.dev/guide/di): injectors, providers, injection context.
- [Custom events with outputs](https://angular.dev/guide/components/outputs) and [Adding event listeners](https://angular.dev/guide/templates/event-listeners): `output()`, `$event`, key filters.
- [Component host elements](https://angular.dev/guide/components/host-elements): the `host` metadata used on the card.
- [Pipes](https://angular.dev/guide/templates/pipes) and [Styling components](https://angular.dev/guide/components/styling): pure pipes, `:host`, scoped styles.
- [Signals (essentials)](https://angular.dev/essentials/signals) and [DI (essentials)](https://angular.dev/essentials/dependency-injection): the short versions.
