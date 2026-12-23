---
id: "19"
slug: "19-signals-services-di"
title: "Signals, services, DI — and events"
phase: 3
minutes: 120
format: 3
concepts:
  - { name: "Angular — Signals (essentials)", url: "https://angular.dev/essentials/signals" }
  - { name: "Angular — Signals guide", url: "https://angular.dev/guide/signals" }
  - { name: "Angular — Dependency injection (essentials)", url: "https://angular.dev/essentials/dependency-injection" }
  - { name: "Angular — Creating and using services", url: "https://angular.dev/guide/di/creating-and-using-services" }
  - { name: "Angular — Custom events with outputs", url: "https://angular.dev/guide/components/outputs" }
  - { name: "Angular — Pipes", url: "https://angular.dev/guide/templates/pipes" }
  - { name: "Angular — Angular without ZoneJS (zoneless)", url: "https://angular.dev/guide/zoneless" }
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
prereqs: ["18"]
figures: 7
deferred:
  - { what: "`HttpClient` and `provideHttpClient`: filling the store from the server", where: "lesson 20" }
  - { what: "`provideRouter` and the router", where: "lesson 21" }
  - { what: "a form that changes a balance through the store's `upsert`", where: "lesson 22" }
  - { what: "how the given specs are written (`TestBed.inject`, `whenStable`, the providers at their top)", where: "lesson 25" }
  - { what: "moving the store into a library of its own", where: "lesson 36" }
---

After lesson 18, Ledger's counter shows three account cards, drawn from an array typed into `App` and handed down the component tree. Nothing on that page can change while it is open, and nothing can be clicked. That is about to matter: lesson 20 fills the accounts from the server, lesson 22 adds a deposit form that changes a balance the list must show at once, and both need a way to change data and have every panel that shows it follow. This lesson adds that way. At the end, the accounts live in one shared store that any panel can ask for, the page shows a total that keeps itself right, clicking a card selects it, and every amount reads `$100.00`.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "angular",
  "builtThrough": "19",
  "figure": "19.1",
  "caption": "This lesson stays inside the Angular box: it is about how the counter keeps its own data and how its panels share it.",
  "look": "Look at the arrow under the crimson box: still dashed. Everything in this lesson happens in the browser; the store you build here is what lesson 20 fills from the server."
}
```

Figure 19.1 is the click path again, with the same box in crimson as in lesson 18. Lesson 18 built the panels; this lesson builds what sits behind them inside the browser: the data they show and the way it reaches them.

## What makes the screen change

Lesson 18 said that Angular keeps the screen in step with the data. That raises the question it never answered: how does Angular know the data changed?

We tested it on a two-line component that shows Alice's balance twice: once from a plain field, and once from the kind of box lesson 18 called an input, which this lesson names a signal. Both start at 100.00. A timer then sets the plain field to 60.00, the balance after her 40.00 transfer, and we let Angular finish any work it had. Then a second timer sets the box to 60.00. The page showed:

```terminal
after plain:  100.00 / 100.00
after signal: 60.00 / 60.00
```

After the first change the screen still said 100.00, although the field held 60.00. Nothing told Angular, so Angular did nothing. After the second change both values were redrawn: setting the box told Angular to redraw the component, and while redrawing it also read the plain field's new value.

So Angular does not watch your variables. It redraws a component when it is told that something that component shows has changed. In Angular 22 the messages that count are few: a signal that a template read was given a new value, an event the template listens to fired (a click, later in this lesson), or a parent set a new input. Angular's guide states the setting plainly: "Zoneless is the default in Angular v21+ so you do not need to do anything to enable it." Older Angular apps loaded a helper library, Zone.js, that re-checked the whole page after every click and every timer; "zoneless" means an app without it. You will meet it in older code and answers, and Ledger does not use it.

```diagram
{
  "figure": "19.2",
  "type": "compare",
  "width": 520,
  "caption": "Changing a plain field tells Angular nothing, so the screen keeps the old number; setting a signal is itself the message that makes Angular redraw.",
  "look": "Look at the dashed arrow on the left: the value changed, but no message reached Angular, so the screen still shows 100.00.",
  "legend": [
    { "role": "frontend", "label": "Angular code" },
    { "role": "failure", "label": "a stale screen" },
    { "line": "dashed", "label": "no message" }
  ],
  "left": { "title": "a plain field", "spec": { "type": "boxes", "nodes": [
    { "id": "set", "label": "balance = '60.00'", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "ng", "label": "Angular", "sub": "hears nothing", "role": "frontend", "x": 0, "y": 90, "w": 200, "h": 44 },
    { "id": "scr", "label": "screen: 100.00", "role": "failure", "x": 0, "y": 186, "w": 200, "h": 36 } ],
    "edges": [ { "from": "set", "to": "ng", "label": "silent", "style": "dashed" }, { "from": "ng", "to": "scr", "label": "no redraw", "style": "dashed" } ] } },
  "right": { "title": "a signal", "spec": { "type": "boxes", "nodes": [
    { "id": "set", "label": "balance.set('60.00')", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "ng", "label": "Angular", "sub": "redraws its readers", "role": "frontend", "x": 0, "y": 90, "w": 200, "h": 44 },
    { "id": "scr", "label": "screen: 60.00", "role": "frontend", "accent": true, "x": 0, "y": 186, "w": 200, "h": 36 } ],
    "edges": [ { "from": "set", "to": "ng", "label": "tells" }, { "from": "ng", "to": "scr", "label": "redraw" } ] } },
  "verdict": "Data that changes while the page is open lives in signals."
}
```

## A signal is a display board

Picture a display board on the wall of the lobby, showing a number. Any panel of the counter can look at it. When someone changes the number on the board, every panel that is looking at it shows the new number, and the panels that never looked are not disturbed. Nobody has to walk round the counter telling each panel what changed: the board knows who is looking.

A **signal** is that board: a box that holds one value, remembers who read it, and tells them when it is given a new value. Angular's definition is short: "A signal is a lightweight wrapper around a value." Three operations are all you use:

| You write | It does | Picture |
|---|---|---|
| `signal(initial)` | creates a board showing `initial` | put up a board |
| `selectedId()` | reads the value, and records who read it | look at the board |
| `selectedId.set(2)` | replaces the value and tells every reader | change the number |

A fourth operation, `update(old => new)`, sets a value computed from the old one.

Reading by calling is the bracket rule of lesson 18. An input is a signal that the parent sets and the child can only read, which is why the card's account needed its brackets. The docs: "Read a signal value by calling it—signals are functions."

Here is the first signal you write, on the page that will hold the cards. It records which account Alice has clicked, and starts empty:

```ts apps/ledger-web/src/app/accounts/accounts-page.ts (excerpt)
protected readonly selectedId = signal<number | null>(null);
```

The type in angle brackets says what the board can show: a number, or `null` for "nothing selected". The vertical bar means "or".

When a template reads `selectedId()`, Angular writes that template on the board's list of readers. When something calls `selectedId.set(2)`, the board tells everyone on the list, and Angular redraws exactly those components. That is the whole mechanism behind lesson 18's promise.

:::keyidea Whatever can change on screen lives in a signal
Angular redraws a component only when it is told that something the component shows has changed. A signal does the telling: reading it puts the reader on its list, setting it notifies the list. A plain field that changes while the page is open is invisible to Angular until something else happens to trigger a redraw.
:::

:::trap A screen that updates is not proof that the code is right
Look again at the probe: after the signal was set, the plain field's 60.00 appeared too. Code that keeps a value in a plain field often seems to work, because some other signal or click happens to cause a redraw soon after. Then one day nothing else happens, and the screen shows a stale balance. If a value changes while the page is open, put it in a signal; do not rely on a neighbour's redraw.
:::

## A board worked out from other boards: computed

The page also needs a total of all balances. You could keep a second board and remember to change it whenever an account changes. That is the hand-written bookkeeping lesson 18 wanted to escape, and sooner or later someone forgets it.

Instead the total is a board whose number is worked out from other boards. A **computed signal** is created with a function; Angular runs the function, notes which signals it read, and works the value out again only when one of those changes. It is read-only: "A computed signal is read-only; it does not have a set or an update method." It behaves like a total cell at the bottom of a spreadsheet column: nobody types into it, and it is right whenever you look.

These are the store's two boards (the class around them is the subject of "One store for every panel"):

```ts apps/ledger-web/src/app/accounts/accounts-store.ts (excerpt)
private readonly _accounts = signal<Account[]>(DEMO_ACCOUNTS);

readonly total = computed(
  () => this._accounts().reduce((cents, account) => cents + Math.round(Number(account.balance) * 100), 0) / 100,
);
```

The first is the list of accounts, starting with the same three demo accounts lesson 18 typed into `App`. The second adds up the balances. Read the long line as "turn each balance into whole cents, add them up, and divide by 100 at the end"; `reduce` is JavaScript's fold, Python's `functools.reduce`. Why cents is the subject of the trap below.

Lesson 18's card already had one computed: `lowBalance` read the account input and redid the comparison when the account changed. The page adds a third, which finds the selected account by reading two boards:

```ts apps/ledger-web/src/app/accounts/accounts-page.ts (excerpt)
protected readonly selected = computed(
  () => this.store.accounts().find((account) => account.id === this.selectedId()) ?? null,
);
```

It reads the account list and the selected id, and gives the matching account, or `null` if there is none (`??` means "if the left side is missing, use the right side").

The triple equals sign, `===`, is JavaScript's equality test: use it where Python writes a double equals sign. Its opposite, not equal, is `!==`.

```diagram
{
  "figure": "19.3",
  "type": "boxes",
  "width": 520,
  "caption": "The accounts page is a small graph of boards: two that are set, two that are worked out from them, and one template that reads them all.",
  "look": "Look at what is not connected: `selectedId` has no arrow to `total`. Clicking a card can therefore never make the total be worked out again.",
  "legend": [
    { "role": "frontend", "label": "a signal" },
    { "line": "muted", "label": "read by a computed" },
    { "line": "primary", "label": "read by the template" },
    { "box": "accent", "label": "a computed board" }
  ],
  "nodes": [
    { "id": "acc", "label": "_accounts", "sub": "store · set", "role": "frontend", "mono": true, "x": 150, "y": 0, "w": 180, "h": 46 },
    { "id": "sel", "label": "selectedId", "sub": "page · set", "role": "frontend", "mono": true, "x": 355, "y": 0, "w": 155, "h": 46 },
    { "id": "total", "label": "total", "sub": "store · computed", "role": "frontend", "mono": true, "accent": true, "x": 10, "y": 120, "w": 150, "h": 46 },
    { "id": "selected", "label": "selected", "sub": "page · computed", "role": "frontend", "mono": true, "x": 360, "y": 120, "w": 150, "h": 46 },
    { "id": "tpl", "label": "accounts-page.html", "sub": "redrawn when a board it read changes", "role": "frontend", "mono": true, "x": 130, "y": 240, "w": 260, "h": 46 }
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

One more property matters when you read code: a computed is lazy. Setting a board only marks the boards that read it as out of date; nothing is worked out at that moment. The next time someone reads an out-of-date computed, its function runs once and the result is kept; read it again with nothing changed and the kept value comes back. The guide: a computed does not run its function "until the first time you read" it, and "The calculated value is then cached."

:::worked Counting the recomputes
The page shows the demo accounts. Alice clicks Bob's card, then Alice's balance becomes 125.00. How many times does each computed's function run, and what does the page show after each step?

**Solution.** Follow the arrows of Figure 19.3 from whatever changed. We put a counter inside each computed's function in a copy of the answer key and drove the page from a test:

| Step | What changed | `total` runs (so far) | `selected` runs | Page shows |
|---|---|---|---|---|
| the page asks for the store | nothing read yet | 0 | 0 | nothing yet |
| first drawing | everything read once | 1 | 1 | Total $157.50 |
| click Bob | `selectedId` becomes 2 | 1 | 2 | Selected: #2 Bob ($50.00) |
| Alice becomes 125.00 | `_accounts` | 2 | 3 | Total $182.50 |
| two more changes (together +5.00), then one drawing | `_accounts`, twice | 3 | 4 | Total $187.50 |

The third row is the click: it re-ran `selected` and left `total` alone, because `selectedId` has no arrow to it. The last row shows the laziness: two changes before a drawing cost one run, because nobody read the total in between.
:::

```diagram
{
  "figure": "19.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The same graph at three moments: a set marks only the boards downstream of what changed, and only those are worked out again.",
  "look": "Look at `total` in panel (b): its box is dashed because its function did not run, and it still answers 157.50 from what it kept.",
  "legend": [
    { "role": "frontend", "label": "changed or worked out again" },
    { "box": "dashed", "label": "untouched, kept value" },
    { "box": "accent", "label": "what was set in this step" }
  ],
  "panels": [
    { "title": "(a) after the first drawing", "spec": { "type": "boxes",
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
        { "id": "total", "label": "total", "sub": "157.50 · runs 1 (kept)", "role": "frontend", "mono": true, "dashed": true, "x": 0, "y": 90, "w": 230, "h": 44 },
        { "id": "selected", "label": "selected", "sub": "Bob · runs 2", "role": "frontend", "mono": true, "x": 290, "y": 90, "w": 230, "h": 44 }
      ],
      "edges": [ { "from": "acc", "to": "total", "style": "dashed" }, { "from": "acc", "to": "selected", "style": "dashed" }, { "from": "sel", "to": "selected", "label": "out of date" } ] } },
    { "title": "(c) after Alice becomes 125.00", "spec": { "type": "boxes",
      "nodes": [
        { "id": "acc", "label": "_accounts", "sub": "a new array", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 0, "w": 230, "h": 44 },
        { "id": "sel", "label": "selectedId", "sub": "2, unchanged", "role": "frontend", "mono": true, "dashed": true, "x": 290, "y": 0, "w": 230, "h": 44 },
        { "id": "total", "label": "total", "sub": "182.50 · runs 2", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 230, "h": 44 },
        { "id": "selected", "label": "selected", "sub": "Bob · runs 3", "role": "frontend", "mono": true, "x": 290, "y": 90, "w": 230, "h": 44 }
      ],
      "edges": [ { "from": "acc", "to": "total", "label": "out of date" }, { "from": "acc", "to": "selected", "label": "out of date" }, { "from": "sel", "to": "selected", "style": "dashed" } ] } }
  ]
}
```

:::trap The browser's total is not the bank's total
Lesson 14 set a rule: the browser displays money and never does arithmetic on it, because JavaScript numbers are binary floating-point and 0.1 + 0.2 comes out as 0.30000000000000004. The total is the one place where this lesson bends that rule, and it bends it carefully. Each balance is turned into whole cents first (`Math.round(… * 100)`), whole numbers add exactly, and only the final sum is divided by 100. Even so, the total is a display convenience: it is never sent to the server, and no decision is made from it. The bank's figures are the ones the server computes with `BigDecimal`. An assistant asked for "a total of the balances" will usually write a plain sum of the numbers; that is the line to change.
:::

:::yourturn A third computed
The page should say "1 account below $10". (a) Write the computed, and say where it belongs. (b) Which steps of the worked example would make it run?
---
(a) In the store, next to the total, because it is a fact about the accounts that any page may want:

```ts
readonly lowCount = computed(() => this._accounts().filter((a) => Number(a.balance) < 10).length);
```

`filter` keeps the elements for which the arrow function is true, like a Python list comprehension with an if.

(b) The first drawing (it is read for the first time) and each drawing after the accounts changed. The click on Bob does not: the function never reads `selectedId`.
:::

## A board notices a new value, not a changed one

The store needs a way to replace one account, for example when lesson 22's deposit form gets Alice's new balance back from the server. Here is that method, `upsert` ("update or insert"):

```ts apps/ledger-web/src/app/accounts/accounts-store.ts (excerpt)
upsert(account: Account): void {
  this._accounts.update((accounts) =>
    accounts.some((a) => a.id === account.id)
      ? accounts.map((a) => (a.id === account.id ? account : a))
      : [...accounts, account],
  );
}
```

Read it as: "if an account with this id is already in the list, give back a copy of the list with that one replaced; otherwise give back a copy with the new account added at the end". Three pieces of JavaScript carry it:

- the question mark and colon form a choice, Python's "a if condition else b";
- `map` builds a new array by applying a function to every element;
- the three dots in `[...accounts, account]` spread the old elements into a new array, followed by one more.

Every branch builds a new array. That is not a matter of style. When a signal is given a value, it compares the new value with the old one, and "By default, signals use referential equality". It asks "is this the same object?", Python's `is`, not "does it hold the same things?". Hand it the same array with Alice's balance changed inside, and the board decides nothing changed and tells nobody.

```diagram
{
  "figure": "19.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "A signal notifies only when it is given a different object, so changing the array in place changes the data and leaves every reader showing the old answer.",
  "look": "Look at the dashed arrow in (b): the array really does hold 125.00, but the comparison says same object, so no message is sent and `total` keeps 150.00.",
  "legend": [
    { "role": "frontend", "label": "Angular signal" },
    { "role": "failure", "label": "stale answer on screen" },
    { "line": "dashed", "label": "no message" }
  ],
  "panels": [
    { "title": "(a) `map(…)` returns a new array", "spec": { "type": "boxes",
      "nodes": [
        { "id": "upd", "label": "update(fn)", "sub": "old and new differ", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 210, "h": 44 },
        { "id": "total", "label": "total", "sub": "out of date → 175.00", "role": "frontend", "mono": true, "x": 310, "y": 0, "w": 210, "h": 44 }
      ],
      "edges": [ { "from": "upd", "to": "total", "label": "notifies", "style": "accent" } ] } },
    { "title": "(b) change one element, return the same array", "spec": { "type": "boxes",
      "nodes": [
        { "id": "upd", "label": "update(fn)", "sub": "old is new", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 210, "h": 44 },
        { "id": "total", "label": "total", "sub": "kept → still 150.00", "role": "failure", "mono": true, "x": 310, "y": 0, "w": 210, "h": 44 }
      ],
      "edges": [ { "from": "upd", "to": "total", "label": "silent", "style": "dashed" } ] } }
  ]
}
```

:::trap Changing the array is not setting the signal
We rewrote `upsert` to put Alice's new account into the existing array and return that same array. The page test failed: it expected the text to contain 175.00, and the page still showed $150.00. The store's own test, oddly, still passed, because each of its tests creates a fresh store and reads `total` for the first time after the change. This is the bug an assistant is most likely to hand you, because pushing into an array is the obvious way to add to a list. Always give `set` and `update` a new array or object.
:::

:::yourturn Which updates notify?
For each body of `_accounts.update(…)`, say whether the page's total is worked out again:

- (a) `a => a.map(x => x)`
- (b) `a => { a.push(carol); return a; }`
- (c) `a => [...a]`
- (d) `a => a`
---
- (a) Yes: `map` returns a new array, so the board notifies; the total is worked out again and comes to the same number.
- (b) No: the same array comes back, so the comparison says "unchanged", even though Carol was added. A real change is lost.
- (c) Yes, a new array.
- (d) No, the same object.

Notifying depends on identity, not contents: (a) and (c) cost a recompute for nothing, (b) loses a real change.
:::

## One store for every panel: a service

The boards need a home. In lesson 18 the accounts lived in `App` and travelled down the tree through inputs. That works for one page. It stops working when two panels in different places need the same accounts: the account list and, from lesson 22, a deposit form on another page. The form must change a balance that the list shows, and neither of them is the other's parent.

The usual answer is one shared place that both can reach. In the branch picture, it is the counter's shared back-office runner: one person behind the counter who keeps the list of accounts, whom every panel can ask, and who is the only one allowed to change the list. (Lesson 20 meets a second runner, the one who carries slips to window 8080.)

In Angular such a shared object is a **service**: a plain class with one job, which Angular creates and hands to whoever asks. The docs: "Services are reusable pieces of code that can be injected." Ledger's first service is the store:

```ts apps/ledger-web/src/app/accounts/accounts-store.ts
import { Injectable, computed, signal } from '@angular/core';
import { Account } from './account';

/** Until lesson 20 wires the API, the store starts with the same demo data the backend seeds. */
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

You know most of it from the last three sections. Two pieces are new.

The board that can be set is `private`. Panels get a second field, made with `asReadonly()`: a view of the same board that can be read but not set. "The readonly signal reflects any changes made to the original writable signal."

So only the store's own two methods can change the list. In the picture, panels can look at the runner's board but only the runner writes on it.

The line above the class, `@Injectable({ providedIn: 'root' })`, is the job description pinned up for the counter's manager, the subject of the next section.

## Who hands the panel its store: Angular's own manager

Lesson 04 told this story behind the glass. The officer, `AccountService`, never builds its own archivist; it lists what it needs in its constructor, and the branch manager, Spring's container, hires one archivist and hands it over. Nobody writes `new`.

The counter has the same problem and the same solution, with its own manager. Angular's **injector** is the counter's branch manager: it creates services and hands each one to whoever asks. It is not Spring's container. Spring runs on the server, in a JVM; the injector runs in Alice's browser, in JavaScript. The two never share an object, any more than the branch manager hires staff for the lobby's printed forms.

The page asks for the store with `inject`:

```ts apps/ledger-web/src/app/accounts/accounts-page.ts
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

`inject(AccountsStore)` means "manager, hand me the store". It is written as a field's starting value, not as a constructor parameter; both work in Angular, and Angular's style guide says "Prefer using the inject function over injecting constructor parameters". It can only be called while Angular is creating the class, which in practice means in a field like this one.

`providedIn: 'root'` on the store tells the manager two things: this class may be handed out, and there is one of it for the whole app. The docs list the benefit as "Creates a single, shared instance for the entire application." We checked when that instance is made, with a test service: none existed before the first `inject`, and exactly one existed after two components had asked. So Spring hires its permanent staff when the branch opens; Angular's manager hires each one the first time someone asks.

```diagram
{
  "figure": "19.6",
  "type": "compare",
  "width": 520,
  "caption": "Spring's container and Angular's injector do the same job, one shared object handed to whoever asks, in two different programs; they differ in when they build it and how you ask.",
  "look": "Look at the top box on each side: Spring builds its singletons when the server starts, Angular builds `AccountsStore` only when the first `inject` runs.",
  "legend": [
    { "role": "backend", "label": "server: Spring (lesson 04)" },
    { "role": "frontend", "label": "browser: Angular" }
  ],
  "left": { "title": "behind the glass", "spec": { "type": "boxes", "nodes": [
    { "id": "ctx", "label": "Spring container", "sub": "hires at opening time", "role": "backend", "x": 8, "y": 0, "w": 230, "h": 44 },
    { "id": "svc", "label": "AccountService", "sub": "@Service", "role": "backend", "mono": true, "x": 8, "y": 96, "w": 230, "h": 44 },
    { "id": "ctl", "label": "AccountController", "sub": "asks in its constructor", "role": "backend", "mono": true, "x": 8, "y": 192, "w": 230, "h": 44 }
  ], "edges": [
    { "from": "ctx", "to": "svc", "label": "creates" },
    { "from": "svc", "to": "ctl", "label": "handed over" }
  ] } },
  "right": { "title": "at the counter", "spec": { "type": "boxes", "nodes": [
    { "id": "inj", "label": "Angular injector", "sub": "hires on first request", "role": "frontend", "x": 8, "y": 0, "w": 230, "h": 44, "accent": true },
    { "id": "store", "label": "AccountsStore", "sub": "providedIn: 'root'", "role": "frontend", "mono": true, "x": 8, "y": 96, "w": 230, "h": 44 },
    { "id": "page", "label": "AccountsPage", "sub": "asks with inject(…)", "role": "frontend", "mono": true, "x": 8, "y": 192, "w": 230, "h": 44 }
  ], "edges": [
    { "from": "inj", "to": "store", "label": "creates" },
    { "from": "store", "to": "page", "label": "handed over" }
  ] } },
  "verdict": "Same pattern on both sides: you are handed your colleague instead of building it."
}
```

### The setup list: providers and `app.config.ts`

Lesson 18 parked `app.config.ts`, the list that `main.ts` passes to Angular when it starts. It is the manager's list of extra instructions:

```ts apps/ledger-web/src/app/app.config.ts (given, unchanged)
export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(appRoutes)],
};
```

A **provider** is an instruction that tells the injector how to make something it may be asked for. `providedIn: 'root'` is a provider written on the class itself. The entries in this list are providers that Angular's own packages ship as functions: one makes errors in the browser reach Angular's error handling, the other sets up the router (lesson 21). Lesson 20 adds one more line here, for the runner that talks to the server.

:::trap @Service() is not a different kind of service
If you read today's Angular documentation, or ask an assistant, you will see services written `@Service()` instead of `@Injectable({ providedIn: 'root' })`. The docs call it "a modern, ergonomic shorthand for the traditional" form: it makes the same single, shared instance. Ledger writes the longer form because this lesson's check looks for it and because nearly all existing Angular code uses it. Older code also asks for a service through a constructor parameter, `constructor(private store: AccountsStore) {}`; that still works, and the check rejects it in favour of `inject`.
:::

:::yourturn Why two cards, not three?
The given page test first runs `TestBed.inject(AccountsStore).setAccounts([alice, bob])` (ask the test's injector for the store and put two accounts in it), and only then creates the page. The store starts with three demo accounts. (a) Why does the page show two cards? (b) What would it show if the two steps were swapped, and the test then waited for Angular to finish?
---
(a) The test's injector creates the store on the first request and hands it back; the test replaces the three demo accounts with two. When the page's field asks with `inject(AccountsStore)`, the same injector hands back that same object, so the page reads two accounts.

(b) The page would be created first and show three cards. Then `setAccounts` would set the board the page's template had read, the board would tell Angular, and after the wait the page would show two cards. The order changes what is on screen in between, not the end result.
:::

## The card announces, the page decides: outputs

Alice clicks Bob's card. The page owns `selectedId`; the card knows it was clicked. Who sets the board?

The card must not reach up into the page and set it. A card that knows about the page can only ever live inside that page, and lesson 18 built the card to work with whatever its parent hands it. So information goes back up the tree by a different route. In the picture, the panel has a buzzer: it can announce "I was picked, number 2", and whoever placed the panel decides what that means.

An **output** is that buzzer: a custom event that a component can fire, carrying a value. The card declares one and fires it when clicked:

```ts apps/ledger-web/src/app/accounts/account-card.ts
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

Three additions to lesson 18's card:

- `selected = output<number>()` declares the buzzer, which carries a number; the card's own method fires it with `emit`, passing the account id.
- `highlighted = input(false)` is a second input, optional this time, starting at `false`: the parent decides which card is highlighted.
- The `host` block attaches things to the card's own tag. Its key line is `'(click)': 'select()'`: "when this tag is clicked, call the card's select method". The other lines do the same for the Enter key, mark the tag as a button that the keyboard can reach (standard web accessibility attributes; lookup), and give it a CSS class while the highlight input is true.

Round brackets are the counterpart of lesson 18's square brackets. Square brackets send data down into a child. `(event)="statement"` is an **event binding**: it runs the statement when the event fires.

Inside the statement, `$event` is the value the event carried.

The list sits between the card and the page, and it must pass the buzz on, because Angular's custom events go only to the direct parent. They do not travel further up by themselves, the way a browser's own click does. The list gains one input and one output of its own:

```ts apps/ledger-web/src/app/accounts/account-list.ts (the two new members; `output` joins the import line)
  /** Which card to highlight (null = none). */
  readonly selectedId = input<number | null>(null);

  /** Re-emits a card's `selected` so the parent page does not have to know about cards at all. */
  readonly selected = output<number>();
```

```html apps/ledger-web/src/app/accounts/account-list.html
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

And the page, the one panel that owns the selection, is the one that sets it:

```html apps/ledger-web/src/app/accounts/accounts-page.html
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

The `@if` line gives the selected account a name for use inside the block, and `@else` is shown when there is none. The parts after a vertical bar are the last section's subject.

```diagram
{
  "figure": "19.7",
  "type": "sequence",
  "width": 520,
  "caption": "One click on Bob's card travels up as two buzzes and one set, and comes back down as two input bindings; no component ever calls another.",
  "look": "Look at step 3: the only change of data in the whole trip happens in the page, the one component that owns `selectedId`.",
  "legend": [
    { "role": "frontend", "label": "Angular component" },
    { "line": "dashed", "label": "input binding, flowing down" }
  ],
  "actors": [
    { "id": "card", "label": "AccountCard", "sub": "Bob", "role": "frontend", "mono": true },
    { "id": "list", "label": "AccountList", "role": "frontend", "mono": true },
    { "id": "page", "label": "AccountsPage", "sub": "owns selectedId", "role": "frontend", "mono": true }
  ],
  "messages": [
    { "from": "card", "to": "card", "label": "(click) → select()", "mono": true, "step": 1 },
    { "from": "card", "to": "list", "label": "(selected) 2", "mono": true, "step": 2 },
    { "from": "list", "to": "page", "label": "selected.emit(2)", "mono": true, "step": 2 },
    { "from": "page", "to": "page", "label": "selectedId.set(2)", "mono": true, "style": "accent", "step": 3 },
    { "from": "page", "to": "list", "label": "[selectedId] = 2", "mono": true, "style": "dashed", "step": 4 },
    { "from": "list", "to": "card", "label": "[highlighted] = true", "mono": true, "style": "dashed", "step": 4 }
  ]
}
```

:::keyidea Data goes down as inputs, news goes up as outputs
A parent hands data to a child with square brackets; a child announces what happened with an output, bound with round brackets. Only the component that owns a piece of state changes it. The card never selects itself, and the list never decides anything: it passes data down and news up.
:::

:::yourturn The list forgets to pass it on
Commit your work first. Then delete from the list's template the line that passes the card's buzz on (the one with `selected.emit`). (a) Does the build succeed? (b) What happens when you click Bob? (c) Which given test fails? Put the line back with `git checkout -- apps/ledger-web/src/app/accounts/account-list.html`.
---
(a) Yes. The card still declares its output and the page still listens to the list's; nobody is obliged to listen to an output.

(b) The card buzzes, nobody listens, and the news ends at the list. `selectedId` stays empty, the line "Click an account to select it." stays, and no card is highlighted.

(c) The page test "marks the clicked card as selected": the element with class selected never appears. When we tried it, the build passed and exactly that test failed (`Tests 1 failed | 3 passed (4)` for the page's test file).
:::

Last, the card's look. A component's stylesheet applies only to the elements in its own template; other components are untouched by it. To style the card's own tag, the one the host block decorates, the stylesheet writes `:host`, and the same word with a class in brackets means "the tag, while it has this class". The task gives you the three rules to add; CSS beyond that is lookup.

## Money written once, one way: a pipe

Every amount on the page should read `$100.00`, and the total `$157.50`, not `100.00` and `157.5`. You could format the number in each template, but the bank has one way of writing money and it should live in one place.

A **pipe** is that place: a small formatter used inside a template with a vertical bar, `{{ store.total() | money }}`, read as "the total, formatted as money". In the picture it is the bank's rubber stamp for amounts: every slip gets the same stamp, so every amount looks the same.

```ts apps/ledger-web/src/app/shared/money-pipe.ts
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

Read it in two bands. The label `@Pipe({ name: 'money' })` gives the pipe the name templates write after the bar, and the words after the class name make the compiler check that the class has the method a pipe needs.

That method, `transform`, is the whole pipe: empty values become empty text, and anything else goes to Angular's own currency formatter with Ledger's settings. Those settings (the locale, the symbol, the currency code, and "exactly two decimals") are lookup: you will not memorise them.

Lesson 14 parked the question of how the browser shows the money strings it receives without doing arithmetic on them. This is the answer. The pipe turns the string into a number only to print it with two decimals, and amounts like Ledger's print exactly. Nothing it produces is stored or sent anywhere; the string from the server stays the value, and the pipe only decides how it looks.

Like a component, a pipe can be used only in templates whose component lists it in `imports`: the card and the page both import `MoneyPipe`, as the listings above show.

:::yourturn What does the pipe print?
Using the listing, give the output for (a) the text 7.5, (b) the number 157.5, (c) an empty text, (d) the text abc.
---
- (a) `$7.50`: the text becomes 7.5 and "exactly two decimals" pads it.
- (b) `$157.50`; numbers are accepted because the store's total is one.
- (c) An empty text, from the first line of `transform`.
- (d) Not tested: the text becomes `NaN` ("not a number"), which the first line does not catch, and when we ran it the pipe printed `$NaN`. The server only ever sends decimal strings, so the given test does not try it; a stricter pipe would check for it.

(a) to (c) are exactly the given test's cases.
:::

From here on `AccountsStore` is the counter's single source of account data. Lesson 20 fills it from the server, lesson 22's deposit form calls `upsert`, and lesson 36 moves it into a library; no component that shows accounts changes for any of them.

## Your task

Start lesson brings three test files: one for the store (it holds accounts, adds up the total, replaces or appends with `upsert`), one for the pipe (the cases of the last Your turn), and one for the page (two cards from the store, the total 150.00, a click on Bob's card shows Bob in the element with class selected, and an `upsert` shows up without a reload). The page test also lists some setup at its top that lessons 20 and 21 will need, so that it keeps passing then; lesson 25 explains how such tests are written.

:::recipe Give the counter a store, a selection and money formatting
Work in `practice/`. All paths below are relative to it, and every command runs from `practice/` itself.

1. Press **Start lesson** in the Build tab, then run this lesson's tests and watch them fail:

   ```bash
   npx nx test ledger-web --include='**/*.lesson-19.spec.ts'
   ```

   They fail before running anything: the store, the page and the pipe they test do not exist yet.

2. Create `apps/ledger-web/src/app/accounts/accounts-store.ts` with the full listing in "One store for every panel". This is the shared store.

3. Create the folder `apps/ledger-web/src/app/shared` and in it `money-pipe.ts` with the listing in "Money written once, one way". This is the money stamp.

4. Replace the whole of `apps/ledger-web/src/app/accounts/account-card.ts` with the listing in "The card announces, the page decides". This gives the card its buzzer, its highlight input and its click handling.

5. In `apps/ledger-web/src/app/accounts/account-card.html`, change the balance line to:

   ```html
   <p class="balance">{{ account().balance | money }}</p>
   ```

6. In `apps/ledger-web/src/app/accounts/account-card.css`, add these two rules at the very top of the file (the card's own tag: clickable, with a focus ring for the keyboard):

   ```css
   :host {
     display: block;
     cursor: pointer;
     border-radius: 8px;
   }

   :host(:focus-visible) {
     outline: 2px solid #c8102e;
     outline-offset: 2px;
   }
   ```

   Then, inside the card rule, add the line `background: #fff;` after its padding line, and add this rule right after the card rule (the highlighted card's colours):

   ```css
   :host(.highlighted) .card {
     border-color: #c8102e;
     background: #cfe4f2;
   }
   ```

7. In `apps/ledger-web/src/app/accounts/account-list.ts`, add the word output to the names in the first line's braces, and add the two members shown in the section's excerpt inside the class, after the existing input. Then replace the whole of the list's template with the listing in the same section. The list now passes the highlight down and the buzz up.

8. Create the page: `apps/ledger-web/src/app/accounts/accounts-page.ts` with the listing in "Who hands the panel its store", and `accounts-page.html` next to it with the listing in "The card announces, the page decides".

9. Make the root show the page. Replace `apps/ledger-web/src/app/app.ts` with:

   ```ts apps/ledger-web/src/app/app.ts
   import { Component } from '@angular/core';
   import { AccountsPage } from './accounts/accounts-page';

   @Component({
     imports: [AccountsPage],
     selector: 'ledger-root',
     templateUrl: './app.html',
     styleUrl: './app.css',
   })
   export class App {}
   ```

   and `apps/ledger-web/src/app/app.html` with:

   ```html apps/ledger-web/src/app/app.html
   <main class="shell">
     <ledger-accounts-page />
   </main>
   ```

   The typed-in array is gone from `App`: the store holds the accounts now.

10. Run the tests of step 1 again. Expect `Test Files 3 passed (3)` and `Tests 10 passed (10)`.

11. Look at it: start the development server as in lesson 18 and open the page on port 4200. You should see "Total across all accounts: $157.50", three cards with dollar amounts, and the line "Click an account to select it." Click Bob: the line says `Selected: #2 Bob ($50.00)` and his card turns blue. Press Tab until Carol's card has a red focus ring and press Enter: the selection moves to Carol, and only one card is ever highlighted, because one board drives all of them. Stop the server with Ctrl+C.

12. Check your work: press **Check my work** (or `npm run check -- 19` in the course folder). The checks run this lesson's tests, every frontend test, and a shape check: a root store with a signal, a computed and the two methods, `inject` rather than a constructor parameter, an output on the card, and the money pipe on the card and the page.
:::

Checked: with the files above, the lesson-19 specs report `Tests 10 passed (10)` and `npm run check -- 19` passes 3/3; the release build grows from 201.36 kB to 221.31 kB.

## Takeaways

1. Angular redraws a component only when it is told something it shows has changed; a signal is a display board that does the telling, a computed is a board worked out from other boards (lazily, and kept until they change), and a board notices only a new object, so always give it a new array.
2. Shared data lives in a service, a class with one job that Angular's own injector, the counter's manager, creates once for the whole app and hands to whoever calls `inject`, as Spring's container does behind the glass, but in a different program and only on first request.
3. Data goes down the tree as inputs and news comes up as outputs, so only the component that owns a piece of state changes it; a pipe formats values in templates, which is how the counter shows the server's money strings without doing the bank's arithmetic.

## Suggested reading

- [Angular — Signals (essentials)](https://angular.dev/essentials/signals): the official one-page version of "A signal is a display board".
- [Angular — Signals guide](https://angular.dev/guide/signals): computed laziness, equality and read-only signals in full; the source of the quotes in this lesson.
- [Angular — Dependency injection (essentials)](https://angular.dev/essentials/dependency-injection) and [Creating and using services](https://angular.dev/guide/di/creating-and-using-services): services, `inject`, and the `@Service()` shorthand.
- [Angular — Custom events with outputs](https://angular.dev/guide/components/outputs): the buzzer, with the naming advice the card follows.
- [Angular — Pipes](https://angular.dev/guide/templates/pipes): built-in pipes and how to write your own; a page to look things up in.
- [Angular — Angular without ZoneJS](https://angular.dev/guide/zoneless): the list of messages that make Angular redraw, and what the older helper did.
