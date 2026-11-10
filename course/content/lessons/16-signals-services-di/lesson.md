---
id: "16"
slug: "16-signals-services-di"
title: "Signals, services, DI — and events"
phase: 3
minutes: 70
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
figures: 3
---

## The one thing to remember

State that more than one component needs moves out of components into a **service**: a plain class that Angular creates once and hands to whoever asks with `inject()`. Inside it, state lives in **signals**, values that remember who read them, so the total and the screen update by themselves when a balance changes. Children never change that state; they emit **events** upward with `output()`, and the page that owns the state decides what an event means.

:::keyidea
**Data flows down through inputs, events flow up through outputs, and shared state lives in one injected store built on signals.** Every component either reads signals or emits events; only the store writes.
:::

## Questions this lesson answers

- How does the total update when one balance changes, without anyone calling "recalculate"?
- Two components `inject(AccountsStore)`. Do they get two stores?
- When you click Bob's card, how does the page find out, if the card cannot touch the page's state?

One click on Bob's card, stage by stage:

| Stage | What happens | Where | Section |
|---|---|---|---|
| 1 | the host `(click)` listener calls `select()` | `AccountCard` | Events |
| 2 | `selected.emit(2)` | `AccountCard` → `AccountList` | Events |
| 3 | the list re-emits; the page runs `selectedId.set(2)` | `AccountsPage` | Events, Signals |
| 4 | `selected` recomputes; the template re-renders | `AccountsPage` | Signals |
| 5 | `[selectedId]` flows down; Bob's card gets `highlighted` | inputs | Events |

## Signals: values that know who reads them

*Question: how does `total` stay right without anyone telling it to recalculate?*

:::intuition
**A signal is a spreadsheet cell; `computed` is a formula cell.** Ledger's branch keeps a sheet: one cell per balance, and `=SUM(B2:B4)` at the bottom. Type a new balance and the sum is right the next time anyone looks. Nobody calls "recalculate", and the sum never re-adds cells that did not change.
:::

:::definition Signal, computed, effect
- `signal(initial)` creates a **writable signal**. Read it by calling it, `accounts()`; change it with `.set(value)` or `.update(old => new)`.
- `computed(() => …)` creates a read-only **derived** signal. Angular records which signals the function read and recomputes only when one of them changes, and only when someone reads it (**lazy and memoized**).
- `effect(() => …)` runs a side effect (logging, saving to `localStorage`) whenever the signals it read change. Ledger has none yet, on purpose.
- `.asReadonly()` gives out a view that can be read but not set.
:::

How a change travels, step by step:

1. `store.upsert(bob)` calls `_accounts.update(…)`, which returns a **new** array.
2. The signal compares old and new with `Object.is`. Different reference, so it marks everything that read it as stale: `total`, the page's `selected`, and the page template.
3. Nothing is recomputed yet. Angular schedules a render (zoneless, lesson 15).
4. During the render the template calls `store.total()`. `total` is stale, so it re-runs its function once and caches the result.

```diagram
{
  "figure": "3.4",
  "caption": "The accounts page is a small dependency graph: two writable signals at the top, two computed signals in the middle, one template that reads them.",
  "look": "Look at what is not connected: selectedId has no arrow to total. Clicking a card recomputes selected and nothing else; a balance change (lesson 19's deposit) recomputes total and selected, and never touches selectedId.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "line": "muted", "label": "dependency of a computed" }, { "line": "primary", "label": "read by the template" }, { "box": "accent", "label": "today's key piece" } ],
  "nodes": [
    { "id": "acc", "label": "_accounts", "sub": "store · signal<Account[]>", "role": "frontend", "mono": true, "x": 150, "y": 0, "w": 180, "h": 46 },
    { "id": "sel", "label": "selectedId", "sub": "page · signal<number | null>", "role": "frontend", "mono": true, "x": 355, "y": 0, "w": 155, "h": 46 },
    { "id": "total", "label": "total", "sub": "store · computed", "role": "frontend", "mono": true, "accent": true, "x": 10, "y": 120, "w": 150, "h": 46 },
    { "id": "selected", "label": "selected", "sub": "page · computed", "role": "frontend", "mono": true, "x": 360, "y": 120, "w": 150, "h": 46 },
    { "id": "tpl", "label": "accounts-page.html", "sub": "re-renders when a signal it read changes", "role": "frontend", "mono": true, "x": 130, "y": 240, "w": 260, "h": 46 }
  ],
  "edges": [
    { "from": "acc", "to": "total", "label": "read by", "style": "muted", "via": [ { "x": 85, "y": 23 } ] },
    { "from": "acc", "to": "selected", "label": "read by", "style": "muted", "via": [ { "x": 340, "y": 46 }, { "x": 340, "y": 100 }, { "x": 380, "y": 100 } ], "labelPos": 0.45 },
    { "from": "sel", "to": "selected", "label": "read by", "style": "muted" },
    { "from": "acc", "to": "tpl", "label": "accounts()", "mono": true },
    { "from": "total", "to": "tpl", "label": "total()", "mono": true, "via": [ { "x": 85, "y": 263 } ], "labelPos": 0.35 },
    { "from": "selected", "to": "tpl", "label": "selected()", "mono": true, "via": [ { "x": 435, "y": 263 } ], "labelPos": 0.35 }
  ]
}
```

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
  private readonly _accounts = signal<Account[]>(DEMO_ACCOUNTS);   // ← writable, private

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
        ? accounts.map((a) => (a.id === account.id ? account : a))   // ← map() returns a new array
        : [...accounts, account],                                     // ← spread copies into a new array
    );
  }
}
```

:::gotcha
**Mutating the array in place updates nothing on screen.** Rewrite `upsert` as `accounts[i] = account; return accounts;` and the page spec fails: `expected '…Total across all accounts: $1…' to contain '175.00'`, received `$150.00`. The signal saw the *same* array (`Object.is` says equal), so it told nobody, and `total` kept its cached 150. Always hand `set`/`update` a new array or object.
:::

:::docs https://angular.dev/guide/signals/effect
"Avoid using effects for propagation of state changes." … "use computed signals to model state that depends on other state."
:::

## Services and `inject()`: one store for the whole app

*Question: two components ask for `AccountsStore`; how many stores exist?*

:::intuition
**The injector is the branch's vault manager: you ask for "the accounts ledger" by name, and everyone is handed the same book.** Nobody builds their own ledger, and the manager only fetches it from the archive the first time someone asks. Spring's application context from lesson 03 is the same manager; it just opens the vault at startup.
:::

:::jargon Service, injector, provider, injection context
- A **service** is a plain class with one job (here: hold account state). `@Injectable({ providedIn: 'root' })` registers it with the **root injector**.
- The **injector** is Angular's container: it creates instances and hands them out. Root-provided services are singletons for the whole app.
- A **provider** tells an injector how to make something. `providedIn: 'root'` is one; the `provide…()` calls in `app.config.ts` (`provideRouter`, and `provideHttpClient` next lesson) are others.
- `inject(AccountsStore)` asks the current injector. It works only in an **injection context**: a field initializer or constructor of something Angular creates.
:::

What happens the first time `AccountsPage` is created:

1. Angular constructs `AccountsPage`; the field initializer runs `inject(AccountsStore)`.
2. The injector has no `AccountsStore` yet, so it constructs one (the demo accounts load).
3. Any later `inject(AccountsStore)`, from any component or test, gets that same instance. Verified with a probe service: zero instances before the first `inject()`, one after two components injected it.

```diagram
{
  "figure": "3.5",
  "caption": "Angular's root injector and Spring's application context do the same job, one shared instance handed to whoever asks; they differ in when they build it and how you ask.",
  "look": "Look at the top box on each side: Spring builds every singleton when the context starts, Angular builds AccountsStore only when the first inject() runs, and a service nobody injects is left out of the bundle entirely.",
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

If you know FastAPI, `inject()` is `Depends()` without the function parameter: `def page(store: Store = Depends(get_store))` becomes a field `store = inject(AccountsStore)`.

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

  protected readonly selectedId = signal<number | null>(null);   // ← page-local UI state

  /** Derived from two signals; re-evaluates if the selection OR the store changes (e.g. a new balance). */
  protected readonly selected = computed(
    () => this.store.accounts().find((account) => account.id === this.selectedId()) ?? null,
  );
}
```

:::gotcha
**Two Angular-22 surprises in the DI docs.** (1) You'll see this in older code: `constructor(private store: AccountsStore) {}`. It still works with `@Injectable`, but the style guide says "Prefer using the inject function over injecting constructor parameters", and this lesson's check rejects constructor-parameter injection. (2) The v22 docs now show a shorter `@Service()` decorator, documented as the equivalent of `@Injectable({ providedIn: 'root' })` that supports only `inject()`. Ledger keeps `@Injectable({ providedIn: 'root' })`, which the check requires and nearly all existing code uses.
:::

## Events: `output()` up, inputs down

*Question: the card knows Bob was clicked; the page owns `selectedId`. How does the news travel?*

:::intuition
**An output is a bell on the counter, not a key to the vault.** The card rings "account 2!" and stops there. The teller passes the message on, and only the manager (the page) decides that a ring means "select Bob". The card never touches the page's state, so it works on any page that wants to listen.
:::

1. `selected = output<number>()` declares a custom event carrying a number.
2. A **host listener** (`'(click)': 'select()'` in the `host` metadata) runs when the `<ledger-account-card>` element itself is clicked or gets Enter.
3. `select()` calls `this.selected.emit(this.account().id)`.
4. The parent listens with **event binding**, `(selected)="…"`. Inside the quotes, `$event` is the emitted value, here `2`.
5. Angular custom events **do not bubble** through the DOM, so `AccountList` re-emits: `(selected)="selected.emit($event)"`.
6. The page runs `selectedId.set($event)`. The new value flows back down as `[selectedId]` → `[highlighted]` → the host class `highlighted`.

```diagram
{
  "figure": "3.6",
  "caption": "Inputs carry state down the tree, outputs carry events up it, and the two never travel the same arrow.",
  "look": "Look at the crimson arrow: the card's only way to influence anything is to announce selected(2). It never calls the page or the store, and AccountList has to pass the event on by hand because custom events do not bubble.",
  "type": "boxes",
  "width": 520,
  "legend": [ { "line": "primary", "label": "input binding (down)" }, { "line": "accent", "label": "output event (up)" }, { "line": "muted", "label": "event passed on" } ],
  "nodes": [
    { "id": "page", "label": "AccountsPage", "sub": "owns selectedId", "role": "frontend", "mono": true, "x": 130, "y": 0, "w": 260, "h": 46 },
    { "id": "list", "label": "AccountList", "sub": "forwards, owns nothing", "role": "frontend", "mono": true, "x": 130, "y": 130, "w": 260, "h": 46 },
    { "id": "card", "label": "AccountCard (Bob)", "sub": "host (click) → select()", "role": "frontend", "mono": true, "x": 130, "y": 260, "w": 260, "h": 46 }
  ],
  "edges": [
    { "from": "page", "to": "list", "label": "[accounts] [selectedId]", "mono": true, "via": [ { "x": 190, "y": 46 }, { "x": 190, "y": 130 } ], "labelPos": 0.35 },
    { "from": "list", "to": "card", "label": "[account] [highlighted]", "mono": true, "via": [ { "x": 190, "y": 176 }, { "x": 190, "y": 260 } ], "labelPos": 0.35 },
    { "from": "card", "to": "list", "label": "selected.emit(2)", "style": "accent", "mono": true, "via": [ { "x": 330, "y": 260 }, { "x": 330, "y": 176 } ], "labelPos": 0.35 },
    { "from": "list", "to": "page", "label": "(selected) re-emits 2", "style": "muted", "mono": true, "via": [ { "x": 330, "y": 130 }, { "x": 330, "y": 46 } ], "labelPos": 0.35 }
  ]
}
```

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
    role: 'button',                          // ← plain attributes on <ledger-account-card>
    tabindex: '0',                           // ← focusable with Tab
    '(click)': 'select()',                   // ← (event): listener
    '(keydown.enter)': 'select()',           // ← key filter: only the Enter key
    '[class.highlighted]': 'highlighted()',  // ← [class.x]: class present while the expression is truthy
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

In `account-card.html` one line changes: `<p class="balance">{{ account().balance | money }}</p>`.

**`apps/ledger-web/src/app/accounts/account-list.ts`** (the class; imports gain `output`)

```ts
export class AccountList {
  /** The accounts to render — the list owns no data, it only displays what its parent hands it. */
  readonly accounts = input.required<Account[]>();

  /** Which card to highlight (null = none). */
  readonly selectedId = input<number | null>(null);

  /** Re-emits a card's `selected` so the parent page does not have to know about cards at all. */
  readonly selected = output<number>();
}
```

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

**`apps/ledger-web/src/app/accounts/accounts-page.html`**

```html
<h1>Accounts</h1>
<p class="total">Total across all accounts: <strong>{{ store.total() | money }}</strong></p>

<ledger-account-list
  [accounts]="store.accounts()"
  [selectedId]="selectedId()"
  (selected)="selectedId.set($event)"
/>

@if (selected(); as account) {              <!-- ← "as" names the truthy value for the block -->
  <p class="selected">Selected: #{{ account.id }} {{ account.ownerName }} ({{ account.balance | money }})</p>
} @else {
  <p class="hint">Click an account to select it.</p>
}
```

:::gotcha
**`$event` is whatever was emitted, not a DOM event.** In `(selected)="selectedId.set($event)"` it is the number `2`; in a native `(click)` it would be a `MouseEvent`. And name outputs as plain camelCase verbs or nouns: the docs say "Avoid prefixing output names with "on"", so `selected`, not `onSelected`. You'll see this in older code: `@Output() selected = new EventEmitter<number>();`, which the check rejects.
:::

## Pipes and component styles

A **pipe** transforms a value inside a template: `{{ store.total() | money }}`. `@Pipe({ name: 'money' })` names it; `transform()` does the work. Pipes are **pure** by default: Angular re-runs one only when its input value (or reference) changes. Angular ships a `CurrencyPipe`; Ledger wraps the same formatting so no template repeats currency, locale and digits.

**`apps/ledger-web/src/app/shared/money-pipe.ts`**

```ts
import { formatCurrency, getCurrencySymbol } from '@angular/common';
import { Pipe, PipeTransform } from '@angular/core';

/** The bank's currency. The API reports it on GET /api/bank; the frontend keeps one constant for now. */
export const LEDGER_CURRENCY = 'CAD';

/**
 * `{{ account.balance | money }}` → "$100.00".
 * A thin wrapper over Angular's own currency formatting so no template repeats the currency, locale
 * and digit settings. Accepts the API's money *strings* as well as numbers (the store's total).
 */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {           // ← PipeTransform: the compiler checks transform()
  transform(value: string | number | null | undefined, currency = LEDGER_CURRENCY): string {
    if (value === null || value === undefined || value === '') return '';
    const symbol = getCurrencySymbol(currency, 'narrow', 'en-US');            // ← "$" rather than "CA$"
    return formatCurrency(Number(value), 'en-US', symbol, currency, '1.2-2'); // ← '1.2-2': at least 1 integer digit, exactly 2 decimals
  }
}
```

Component styles are **scoped** (emulated encapsulation): `account-card.css` only reaches elements in the card's own template. To style the host element itself, use `:host`; `:host(.highlighted)` matches while the host has that class. Add to the top of `account-card.css`:

```css
:host { display: block; cursor: pointer; border-radius: 8px; }
:host(:focus-visible) { outline: 2px solid #c8102e; outline-offset: 2px; }
:host(.highlighted) .card { border-color: #c8102e; background: #cfe4f2; }
```

and `background: #fff;` inside the existing `.card` rule.

:::gotcha
**Your editor will strike through `getCurrencySymbol`.** In Angular 22 it is marked `@deprecated 18.0`, with the advice to use the browser's `Intl` API. It still works and the answer key keeps it; the spec only checks the output (`'100.00'` → `'$100.00'`, `157.5` → `'$157.50'`, `null` → `''`). If you prefer, pass the literal `'$'` as the third argument of `formatCurrency` instead.
:::

## Your task

:::recipe
1. **See the failure:** `npx nx test ledger-web --include='**/*.lesson-16.spec.ts'` fails to resolve `./accounts-store`, `./accounts-page` and `../shared/money-pipe`.
2. **Store:** create `accounts/accounts-store.ts` as listed under *Signals*.
3. **Pipe:** create `apps/ledger-web/src/app/shared/money-pipe.ts` as listed above.
4. **Card:** replace `account-card.ts` with the listing under *Events*; add `| money` to the balance line in `account-card.html`; add the three `:host` rules and `background: #fff;` to `account-card.css`.
5. **List:** add `output` to the `@angular/core` import in `account-list.ts`, add `selectedId` and `selected` as listed, and replace `account-list.html`.
6. **Page:** create `accounts/accounts-page.ts` and `accounts/accounts-page.html` as listed.
7. **Root:** in `app.ts`, import `AccountsPage` (from `./accounts/accounts-page`) instead of `AccountList` and `Account`, set `imports: [AccountsPage]`, and empty the class: `export class App {}`. In `app.html`, replace the `<h1>` and the list with `<ledger-accounts-page />` inside `<main class="shell">`.
8. Run the step-1 command again, then `npx nx serve ledger-web`: click Bob, see "Selected: #2 Bob ($50.00)" and his card highlighted; Tab to a card and press Enter.
9. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-16.spec.ts'` → `Test Files 3 passed (3)` · `Tests 10 passed (10)`.
Checked: `npx nx build ledger-web` → `main-….js 221.31 kB` raw (201.36 kB in lesson 15).

What the automated checks verify:

- **Lesson 16 specs pass (accounts-store, money-pipe, accounts-page .lesson-16.spec.ts):** `accounts()`/`total()` after `setAccounts` (150), `upsert` replaces (175) and appends (157.5); the pipe's three cases; the page renders two cards and "150.00", clicking the second card puts "Bob" in `.selected`, and a store `upsert` re-renders the total (175.00). The page spec already provides HTTP and router test providers so it keeps passing in lessons 17–18.
- **Every project's tests still pass (npx nx run-many -t test).**
- **Signals & DI shape: providedIn root store with signal/computed, inject() not constructor params, output() on the card, money pipe:** `@Injectable({ providedIn: 'root' })`, `signal(`, `computed(`, `setAccounts`, `upsert`, no RxJS `Subject`; `inject(AccountsStore)` and no constructor-parameter injection; `(selected)=` and `| money` in the page template; `output<number>()` (no `@Output`/`EventEmitter`), a `(click)`, `| money` on the card; `@Pipe({ name: 'money' })`, `MoneyPipe implements PipeTransform`.

## Where this fits

`AccountsStore` is the app's single source of account state from now on: lesson 17 fills it from `GET /api/accounts`, lesson 19's deposit form calls `upsert`, and lesson 20's transfer form reloads it, and none of them touches a component that displays accounts. Lesson 33 moves it into the `web-data-access` library.

## Answers to the opening questions

- **`total` is a `computed`.** It recorded that it reads `_accounts`; a new array marks it stale, and it recomputes once when the template next reads it.
- **One store.** `providedIn: 'root'` registers a singleton with the root injector, created on the first `inject()` and shared after that.
- **The card emits `selected(2)`** through `output()`; `AccountList` re-emits it (custom events do not bubble), and the page turns it into `selectedId.set(2)`. The card never sees the page's state.
