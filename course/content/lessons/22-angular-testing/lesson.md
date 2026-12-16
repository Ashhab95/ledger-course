---
id: "22"
slug: "22-angular-testing"
title: "Testing Angular: TestBed, fixtures, harnesses"
phase: 3
minutes: 80
concepts:
  - { name: "Angular — Testing overview", url: "https://angular.dev/guide/testing" }
  - { name: "Angular — Basics of testing components", url: "https://angular.dev/guide/testing/components-basics" }
  - { name: "Angular — Component testing scenarios", url: "https://angular.dev/guide/testing/components-scenarios" }
  - { name: "Angular — Testing services", url: "https://angular.dev/guide/testing/services" }
  - { name: "Angular — Testing utility APIs", url: "https://angular.dev/guide/testing/utility-apis" }
  - { name: "Angular — Component harnesses overview", url: "https://angular.dev/guide/testing/component-harnesses-overview" }
  - { name: "Angular — Zoneless: testing", url: "https://angular.dev/guide/zoneless" }
  - { name: "Angular — HTTP: testing requests", url: "https://angular.dev/guide/http/testing" }
files:
  - "apps/ledger-web/src/app/accounts/account-card.spec.ts"
  - "apps/ledger-web/src/app/accounts/accounts-store.spec.ts"
  - "apps/ledger-web/src/app/accounts/deposit-form.spec.ts"
prereqs: ["21", "20", "19", "16", "15"]
figures: 5
---

:::questions
1. **Empty until awaited.** A spec creates lesson 15's `AccountCard` and sets Bob's account (balance 5.00). Right after `setInput`, the fixture's text is `""`; after `await fixture.whenStable()` it is `Bob$5.00Low balance`. What happened in between, and why is there no `detectChanges()`?
2. **A bank that is a notepad.** Your deposit-form spec posts 25 and sees Alice's balance become 125.00, with no Spring Boot running. Who answered the request?
3. **Green and useless.** A badge test that only checks that `$5.00` appears passes against the real card. The course flips `< 10` to `> 10` and runs it again: still green, and the check prints `✘ your account-card.spec.ts still PASSES with the threshold flipped`. What should the test assert, and which second case is needed to catch `<= 10`?

*Guess first. The first answer is a promise you must await; the second, a provider that replaces the network; the third, a deliberately broken copy of your code.*
:::

Since lesson 15 every "Check my work" has run specs the course wrote, and in lessons 19 to 21 you broke your own code to watch them fail. You have not yet written one. After it, `apps/ledger-web/src/app/accounts/` holds three spec files of your own, seven tests covering `AccountCard`, `AccountsStore` and `DepositForm`, and the course checks not only that they pass but that they **fail** when the code they describe is broken. The example throughout is Alice's and Bob's accounts in those three classes: the card that shows a "Low balance" badge below 10, the store that totals 150.00, and the form that turns Alice's 100.00 into 125.00.

## A spec builds a tiny app around one component

To test `AccountCard` you need Angular to create, inject, bind and render it as in the real app, without the rest of the app or a browser. **`TestBed`** is that: a test-only Angular environment, configured per test, with its own injector. It is a training branch with one teller: the same rules as a real branch, but only the staff you hire for the test and no customers except you.

The pieces around it come from the toolchain. **Vitest** is the test runner (Angular's default for new projects since v21; `npx nx test ledger-web` runs it), and it runs in Node with **jsdom**, a JavaScript imitation of the browser DOM: elements, events and `textContent`, no pixels. A **spec** is a `*.spec.ts` file. Inside it `describe('…', fn)` groups tests, `it('title', fn)` is one test, `expect(x).toBe(y)` asserts, and `beforeEach`/`afterEach` run around every test. In pytest terms, `it` is a `test_` function, `expect` is `assert`, and `beforeEach` is a fixture; they are globals, with no import (Figure 22.1).

```diagram
{
  "figure": "22.1",
  "caption": "A component spec stacks a runner, a test injector and a fixture on one real component rendered into a fake DOM.",
  "look": "Look at where the waiting happens: on the fixture, not on the component or the DOM. Nothing below it renders until you await `whenStable()`, which is why every course spec awaits it after `setInput` and after every event.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "build", "label": "test tooling" },
    { "role": "frontend", "label": "Angular" },
    { "role": "infra", "label": "simulated browser" }
  ],
  "layers": [
    { "label": "Vitest", "sub": "runs *.spec.ts in Node", "role": "build" },
    { "label": "TestBed", "sub": "a test injector with your providers", "role": "frontend", "mono": true },
    { "label": "ComponentFixture", "sub": "componentRef · nativeElement · whenStable()", "role": "frontend", "mono": true, "accent": true },
    { "label": "AccountCard", "sub": "the real component, unchanged", "role": "frontend", "mono": true },
    { "label": "jsdom", "sub": "DOM without a browser", "role": "infra" }
  ],
  "arrows": [
    { "from": 0, "to": 1, "label": "it(…)", "mono": true },
    { "from": 1, "to": 2, "label": "createComponent()", "mono": true },
    { "from": 2, "to": 3, "label": "setInput()", "mono": true },
    { "from": 3, "to": 4, "label": "renders" }
  ],
  "side": [
    { "layer": 1, "text": "`configureTestingModule(…)`" },
    { "layer": 2, "text": "`await whenStable()`: wait for the render" },
    { "layer": 4, "text": "query with `nativeElement`" }
  ]
}
```

`TestBed.createComponent(AccountCard)` creates the component inside a host element in jsdom and returns a **`ComponentFixture`**, the handle you test through. `fixture.componentRef.setInput('account', bob)` does what a parent's `[account]="bob"` does. `fixture.nativeElement` is the host element, which you query like any DOM; `fixture.componentInstance` is the component object, which you need for outputs. None of these render anything. Rendering is change detection, and in a **zoneless** app like Ledger change detection is scheduled, not run on every call: setting an input marks the component dirty, and Angular renders on its next pass. `await fixture.whenStable()` waits for that pass and for any other pending work. It replaces the `fixture.detectChanges()` calls you will see in older code.

:::worked What the fixture holds, line by line
A throwaway spec created the card, set Bob's account at 5.00, waited, then changed his balance to 50.00 and waited again. What did the host element contain after each line?

**Solution.** Read the DOM after every step; only the awaits render.

| After | `nativeElement` | badge |
|---|---|---|
| `createComponent(AccountCard)` | a `DIV` host, text `""` | none |
| `setInput('account', bob)` (5.00) | text `""` | none |
| `await whenStable()` | text `Bob$5.00Low balance` | **yes** |
| `setInput` with balance 50.00 | old render still shown | **still yes** |
| `await whenStable()` | re-rendered | none |

Look at the fourth row: the input says 50.00 and the screen still shows the 5.00 badge. A spec that asserts there sees the past. (The host is a `DIV` that TestBed creates, not a `<ledger-account-card>` tag; the card's own `<article>` is inside it.)
:::

```diagram
{
  "figure": "22.2",
  "caption": "`createComponent` and `setInput` change the component but not the DOM; only awaiting `whenStable()` renders what you set.",
  "look": "Look at the DOM box in (b): it is still empty although the input is set. The crimson arrow in (c) is the only one that reaches the DOM.",
  "type": "panels",
  "width": 520,
  "columns": 3,
  "legend": [
    { "role": "frontend", "label": "component state" },
    { "role": "infra", "label": "jsdom" },
    { "line": "accent", "label": "the render" }
  ],
  "panels": [
    { "title": "(a) `createComponent`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "AccountCard", "sub": "account unset", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "d", "label": "DIV host", "sub": "text \"\"", "role": "infra", "mono": true, "x": 0, "y": 90, "w": 150, "h": 44 }
      ] } },
    { "title": "(b) `setInput`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "AccountCard", "sub": "Bob · 5.00", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "d", "label": "DIV host", "sub": "text \"\"", "role": "infra", "mono": true, "x": 0, "y": 90, "w": 150, "h": 44 }
      ] } },
    { "title": "(c) `await whenStable()`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "AccountCard", "sub": "Bob · 5.00", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "d", "label": "DIV host", "sub": "Bob $5.00 Low balance", "role": "infra", "mono": true, "x": 0, "y": 90, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "c", "to": "d", "label": "render", "style": "accent" } ] } }
  ]
}
```

:::keyidea Act, then await, then look
Every step that can change the screen (`setInput`, a DOM event, a flushed response) is followed by `await fixture.whenStable()` before any assertion reads the DOM. The rule is mechanical, and breaking it gives the confusing failures: assertions that see an empty template, or the previous render.
:::

:::docs https://angular.dev/guide/zoneless
"To ensure tests have the most similar behavior to production code, avoid using fixture.detectChanges() when possible."
:::

Here is the answer key's spec for `AccountCard`, the model for your other two. Its helper does create, set and wait once, so each test reads as arrange, act, assert.

**`apps/ledger-web/src/app/accounts/account-card.spec.ts`**

```ts
import { TestBed } from '@angular/core/testing';
import { Account } from './account';
import { AccountCard } from './account-card';

// Lesson 22: the learner's own spec for AccountCard (3 cases from the behaviour description).
const alice: Account = { id: 1, ownerName: 'Alice', balance: '100.00', openedAt: '2026-01-15T10:00:00Z' };

/** Create the card with a given account and wait for the first render (zoneless: no detectChanges()). */
async function render(account: Account) {
  const fixture = TestBed.createComponent(AccountCard);
  fixture.componentRef.setInput('account', account);   // ← what a parent's [account]="…" does
  await fixture.whenStable();                           // ← without this, the template is still empty
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('AccountCard', () => {
  it('renders the owner name and the formatted balance', async () => {
    const { el } = await render(alice);
    expect(el.querySelector('.owner')?.textContent).toContain('Alice');
    expect(el.querySelector('.balance')?.textContent).toContain('$100.00'); // the money pipe, not the raw string
  });

  it('shows the low-balance badge when the balance is below 10', async () => {
    const low = await render({ ...alice, balance: '5.00' });
    expect(low.el.querySelector('.badge')?.textContent).toMatch(/low balance/i);   // ← the assertion with teeth

    const boundary = await render({ ...alice, balance: '10.00' });
    expect(boundary.el.querySelector('.badge')).toBeNull(); // 10 itself is not "below 10"
  });

  it('emits selected with the account id when clicked', async () => {
    const { fixture, el } = await render(alice);
    const emitted: number[] = [];
    fixture.componentInstance.selected.subscribe((id) => emitted.push(id));   // ← output() refs notify synchronously

    el.click(); // the host element is the clickable card
    expect(emitted).toEqual([1]);
  });
});
```

`?.` (optional chaining) turns a missing element into `undefined`, so the assertion fails with a message instead of a crash. The click test needs no wait: the output emits synchronously.

:::yourturn Forget one await
In the `render` helper, delete the `await` before `fixture.whenStable()` (keep the call). Predict which of the three tests fail and what they print, then run `npx nx test ledger-web --include='**/accounts/account-card.spec.ts' --output-style=static`. Restore the `await`.

---

Two fail. When we ran it: `AssertionError: expected '' to contain 'Alice'` for the first test and `TypeError: .toMatch() expects to receive a string, but got undefined` for the badge test, `Tests 2 failed | 1 passed (3)`. The promise was created and nobody waited for it, so the assertions read the empty host of row 2 in the worked example. The click test passes because it never reads the DOM.
:::

## The bank can be replaced by a notepad

`AccountCard` depends on nothing. The other two classes do: `AccountsStore` is a root service, and `DepositForm` injects `AccountsApi`, which injects `HttpClient`, which wants a server. The question is how much of that chain to keep.

The store is easy: a `providedIn: 'root'` service needs no setup, and `TestBed.inject(AccountsStore)` returns the test injector's instance. TestBed builds a **fresh** environment for every test, so each `it` gets a new, empty store, and one test's `setAccounts([alice, bob])` cannot leak into the next. Your store spec's whole setup is this:

```ts
beforeEach(() => {
  store = TestBed.inject(AccountsStore); // a fresh root injector per test → a fresh, empty store
});
```

For the form, the network is the part to replace, and Angular replaces it at the lowest level. `provideHttpClient()` followed by `provideHttpClientTesting()` (in that order: the testing one overrides parts of the real one) keeps the real `HttpClient`, the real `AccountsApi` and the real form, and swaps only the backend for **`HttpTestingController`**, a clerk with a notepad. It writes down every request the form sends and lets the spec dictate the answer. `http.expectOne({ method, url })` demands exactly one matching request and returns it; `req.request.body` is what the form sent; `req.flush(body, { status, statusText })` answers it, a receipt or a refusal. `afterEach(() => http.verify())` fails the test if any request was left unanswered. That is question 2: nobody answered; your spec did (Figure 22.3).

```diagram
{
  "figure": "22.3",
  "caption": "In the deposit spec everything down to `HttpClient` is real; only the backend is replaced by `HttpTestingController`, which the spec both reads and answers.",
  "look": "Look at the dashed Spring Boot box: no arrow reaches it. The crimson `flush` arrow comes from the spec itself, which is why the test knows exactly what the server said.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "real Angular code" },
    { "role": "build", "label": "test code" },
    { "box": "dashed", "label": "not involved" },
    { "line": "accent", "label": "the answer the spec chooses" }
  ],
  "nodes": [
    { "id": "spec", "label": "deposit-form.spec.ts", "sub": "types 25, submits", "role": "build", "mono": true, "x": 0, "y": 0, "w": 220, "h": 44 },
    { "id": "form", "label": "DepositForm", "role": "frontend", "mono": true, "x": 0, "y": 90, "w": 220, "h": 36 },
    { "id": "client", "label": "AccountsApi → HttpClient", "role": "frontend", "mono": true, "x": 0, "y": 170, "w": 220, "h": 36 },
    { "id": "ctl", "label": "HttpTestingController", "sub": "records requests", "role": "build", "mono": true, "x": 310, "y": 163, "w": 200, "h": 50 },
    { "id": "boot", "label": "Spring Boot", "role": "backend", "dashed": true, "x": 310, "y": 250, "w": 200, "h": 36 }
  ],
  "edges": [
    { "from": "spec", "to": "form", "label": "fires events" },
    { "from": "form", "to": "client", "label": "deposit(1, '25.00')", "mono": true },
    { "from": "client", "to": "ctl", "label": "POST" },
    { "from": "spec", "to": "ctl", "label": "expectOne · flush(201)", "mono": true, "style": "accent", "via": [ { "x": 410, "y": 22 } ] }
  ]
}
```

Those providers go to **`TestBed.configureTestingModule({ providers: [...] })`**, which sets up the test's injector as `app.config.ts` sets up the app's, before the first `inject` or `createComponent`. The answer key's `deposit-form.spec.ts` up to its two tests; the helper types like a user, submits and returns the request:

```ts
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Account } from './account';
import { AccountsStore } from './accounts-store';
import { DepositForm } from './deposit-form';

// Lesson 22: the learner's own spec for DepositForm (2 cases). The backend is replaced by HttpTestingController.
const alice: Account = { id: 1, ownerName: 'Alice', balance: '100.00', openedAt: '2026-01-15T10:00:00Z' };

describe('DepositForm', () => {
  let fixture: ComponentFixture<DepositForm>;
  let el: HTMLElement;
  let http: HttpTestingController;
  let store: AccountsStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(AccountsStore);
    store.setAccounts([alice]);

    fixture = TestBed.createComponent(DepositForm);
    fixture.componentRef.setInput('account', alice);
    await fixture.whenStable();
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => http.verify());

  /** Type an amount, submit, and hand back the request the form made. */
  async function deposit(amount: string): Promise<TestRequest> {
    const input = el.querySelector('#deposit-amount') as HTMLInputElement;
    input.value = amount;
    input.dispatchEvent(new Event('input')); // what the formControlName directive listens to
    await fixture.whenStable();

    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    return http.expectOne({ method: 'POST', url: '/api/accounts/1/deposits' });
  }

  // … the two it(…) tests
});
```

Replacing a whole service is possible, `providers: [{ provide: AccountsApi, useValue: fakeApi }]`, but the testing guide prefers HTTP-level mocks: a fake `AccountsApi` would not notice the real one posting the wrong URL. A **component harness**, a class that drives a component through a user-level API (`await button.getText()`), is a third option; Ledger's specs query the DOM directly.

`whenStable()` is not the only wait you have met. Which one a spec needs depends on what sits between the action and the screen:

| Between the action and the screen | Wait with | Seen in |
|---|---|---|
| Angular rendering only (`setInput`, DOM events, `flush`) | `await fixture.whenStable()` | every spec |
| a resource's effect that sends the request | `TestBed.tick()` first, `whenStable()` only after `flush` | lesson 21 |
| your own promise chain (Signal Forms' async action) | one macrotask (`setTimeout`), then `whenStable()` | lesson 20's `settle()` |

`whenStable()` tracks Angular's pending work, not your promises.

:::trap A protected method is not the component's interface
Calling `submit()` from the spec, or reading the private `pending` signal, tests how the class works today. The form's interface is what a user and a parent can observe: what is rendered, which outputs fire, which requests leave, what the store holds. Every course spec types into inputs and dispatches `submit` for that reason, which is why lesson 19's spec survived every refactor of `DepositForm`.
:::

:::yourturn Write the 400 test
Your `deposit-form.spec.ts` needs the test `shows the ProblemDetail detail when the server answers 400`. Using the `deposit()` helper, write it: deposit 25, answer with a ProblemDetail whose `detail` is `Amount must be positive` and status 400, and assert both what Alice sees and what did not change.

---

The answer key's version:

```ts
it('shows the ProblemDetail detail when the server answers 400', async () => {
  const req = await deposit('25');
  req.flush(
    { type: 'https://ledger.dev/problems/validation-failed', title: 'Validation failed', status: 400, detail: 'Amount must be positive' },
    { status: 400, statusText: 'Bad Request' },
  );
  await fixture.whenStable();

  expect(el.querySelector('.error')?.textContent?.trim()).toBe('Amount must be positive');
  expect(store.accounts()[0].balance).toBe('100.00'); // nothing changed
});
```

The second `expect` is the one people forget. A form that showed the error *and* credited the account would pass a spec that checks only the banner.
:::

:::yourturn Order does not matter
Your store spec's first test calls `setAccounts([alice, bob])`; its second also starts with `setAccounts`. Suppose the second test began with `expect(store.accounts()).toEqual([])` instead. Would it pass if it ran after the first? Why can the store spec rely on that?

---

Yes. TestBed resets its environment after every test, so `TestBed.inject(AccountsStore)` in the next `beforeEach` builds a new root injector and a new store whose signal starts at `[]`. A two-test scratch spec confirmed it, `Tests 2 passed (2)`. The same reset is what the `Cannot configure the test module …` error in lesson 21 reported when an `afterEach` threw before it could run.
:::

## A test earns its keep by failing

All seven of your tests can pass and still prove nothing. A test is evidence only if it would **fail** when the behaviour it names breaks, and the direct way to find out is to break the behaviour on purpose: make a **mutant**, a copy of the code with one deliberate bug, and see whether any test notices. A test that notices **kills** the mutant. This is mutation testing, done by hand.

The course's sabotage check does it for the badge rule. `checks/sabotage.mjs` backs up `account-card.ts` to a temporary folder (printing the path, in case of a hard kill), replaces the first `< 10` with `> 10`, and runs only your file, `npx nx test ledger-web --include=**/account-card.spec.ts --skip-nx-cache`. The course's own lesson-15 spec is not included, because it would fail too and hide a weak spec of yours. The check passes only if that run reports a failing test (a compile error does not count), and it restores the file in a `finally` block and on Ctrl-C. On the answer key it printed `✔ your account-card.spec.ts FAILED against the sabotaged component — it really checks the badge rule` and `✔ account-card.ts restored` (Figure 22.4).

```diagram
{
  "figure": "22.4",
  "caption": "The same spec passes against the real `AccountCard` and fails against the mutant, which is exactly what makes it worth keeping.",
  "look": "Look at the third row, the first one a spec can see: a `.badge` on the left, none on the right. A spec that never queries `.badge` sees no difference between the columns, and the sabotage check reports it.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "what the spec sees" },
    { "role": "failure", "label": "assertion fails" }
  ],
  "left": { "title": "Real card: < 10", "spec": {
    "type": "stack",
    "layers": [
      { "label": "render balance 5.00", "role": "frontend" },
      { "label": "lowBalance(): 5 < 10", "sub": "true", "role": "frontend" },
      { "label": ".badge: Low balance", "role": "frontend" },
      { "label": "toMatch(/low balance/i)", "sub": "pass", "role": "frontend" }
    ],
    "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ]
  } },
  "right": { "title": "Mutant: > 10", "spec": {
    "type": "stack",
    "layers": [
      { "label": "render balance 5.00", "role": "frontend" },
      { "label": "lowBalance(): 5 > 10", "sub": "false", "role": "frontend" },
      { "label": "no .badge", "role": "failure" },
      { "label": "toMatch(…) gets undefined", "sub": "1 failed", "role": "failure", "accent": true }
    ],
    "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ]
  } }
}
```

:::keyidea A test that cannot fail is not a test
A green run says "nothing I checked is broken". To learn what was checked, break the code and watch. If no test goes red, the alarm is broken, not the kitchen.
:::

:::worked Four mutants against the answer key
We made four one-line mutants of Ledger and ran the answer key's specs against each. Which test kills which mutant, and with what message?

**Solution.** Each run changed one line and was restored afterwards.

| Mutant | Line changed | Killed by | Message |
|---|---|---|---|
| A | `< 10` → `> 10` in `lowBalance` | badge test, 5.00 case | `TypeError: .toMatch() expects to receive a string, but got undefined` |
| B | `< 10` → `<= 10` | badge test, 10.00 case | `AssertionError: expected <span …(2)></span> to be null` |
| C | `total` sums `Number(balance)` without cents | total test, `0.10 + 0.20` | `AssertionError: expected 0.30000000000000004 to be 0.3` |
| D | `upsert` always appends | upsert test | `expected [ { id: 1, …(3) }, …(2) ] to have a length of 2 but got 3` |

Every mutant died, each in a different assertion. Look at B: the 5.00 case cannot see it, because 5 is below 10 under both rules. Only an assertion *at* the boundary separates `<` from `<=` (Figure 22.5).
:::

```diagram
{
  "figure": "22.5",
  "caption": "Each mutant is killed by a different assertion, and the off-by-one mutant only by the boundary case at exactly 10.00.",
  "look": "Look at mutant B: its only incoming arrow comes from the 10.00 case. Delete that one assertion and B survives while every test stays green.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "your assertions" },
    { "role": "failure", "label": "mutants" },
    { "line": "accent", "label": "the only kill" }
  ],
  "nodes": [
    { "id": "t1", "label": "badge: 5.00 case", "role": "build", "x": 0, "y": 0, "w": 190, "h": 36 },
    { "id": "t2", "label": "badge: 10.00 case", "role": "build", "x": 0, "y": 60, "w": 190, "h": 36 },
    { "id": "t3", "label": "total: 0.10 + 0.20", "role": "build", "x": 0, "y": 120, "w": 190, "h": 36 },
    { "id": "t4", "label": "upsert: length 2", "role": "build", "x": 0, "y": 180, "w": 190, "h": 36 },
    { "id": "a", "label": "A: > 10", "role": "failure", "mono": true, "x": 330, "y": 0, "w": 190, "h": 36 },
    { "id": "b", "label": "B: <= 10", "role": "failure", "mono": true, "x": 330, "y": 60, "w": 190, "h": 36 },
    { "id": "c", "label": "C: no cents", "role": "failure", "x": 330, "y": 120, "w": 190, "h": 36 },
    { "id": "d", "label": "D: always append", "role": "failure", "x": 330, "y": 180, "w": 190, "h": 36 }
  ],
  "edges": [
    { "from": "t1", "to": "a", "label": "kills" },
    { "from": "t2", "to": "b", "label": "kills", "style": "accent" },
    { "from": "t3", "to": "c", "label": "kills" },
    { "from": "t4", "to": "d", "label": "kills" }
  ]
}
```

:::trap A green test is not a tested rule
"The badge test passes" and "the badge rule is tested" are different claims. A test that renders a 5.00 account and asserts only `toContain('$5.00')` passes against the real card and against mutant A alike, because it never looks at `.badge`. The mirror-image mistake is a missing case: with the 10.00 lines deleted, the answer key's spec reported `Tests 3 passed (3)` against `<= 10`.
:::

:::yourturn The weak badge test
Replace the first assertion of your badge test with `expect(low.el.textContent).toContain('$5.00')` and run only the sabotage check, `npm run check -- 22 --only sabotage` from the course root (or press Check). (a) What does the check print? (b) Does `npx nx test ledger-web` notice anything? Restore your assertion.

---

(a) When we ran it, three lines: the threshold-flipped confirmation, then `✘ your account-card.spec.ts still PASSES with the threshold flipped — the "below 10" test is not asserting the badge`, then `✔ account-card.ts restored`.

(b) No. The ordinary run is green before and after the change: the weak test passes against the real card. Only breaking the code reveals that the test was not looking at the badge. That is question 3: assert on `.badge`, and keep the 10.00 case for `<= 10`.
:::

:::tryit The mutant on the running app
In your `account-card.ts`, change `< 10` to `> 10`, run `npx nx serve ledger-web` with the backend up, and open the accounts page. Then run `npx nx test ledger-web --include='**/accounts/account-card.spec.ts' --output-style=static`. Change it back.

**Predict first.** Which of Alice's (100.00) and Bob's (50.00 on a fresh start) cards show "Low balance" under the mutant, and which of your three tests goes red?

**Where to look.** The account cards, then the test summary. Under `> 10` both balances are above 10, so both cards wear the badge while the real rule gives neither one; your badge test fails with the `.toMatch()` message from mutant A and the other two pass.
:::

## Your task

:::recipe
Lesson 22's start adds no files: you write three spec files in `apps/ledger-web/src/app/accounts/`, next to the code they test. Each must `import { TestBed } from '@angular/core/testing'`, contain these `it(…)` titles **character for character**, have at least one `expect(…)` per test, and skip nothing (`it.skip` and `xit` are rejected).

1. **`account-card.spec.ts`** (`describe('AccountCard', …)`), modelled on the listing above:
   - `it('renders the owner name and the formatted balance', …)`: Alice (`'100.00'`) → `.owner` contains `Alice`, `.balance` contains `$100.00`.
   - `it('shows the low-balance badge when the balance is below 10', …)`: `'5.00'` → `.badge` text matches `/low balance/i`; `'10.00'` → no `.badge`.
   - `it('emits selected with the account id when clicked', …)`: subscribe to `fixture.componentInstance.selected`, `el.click()`, expect `[1]`.
2. **`accounts-store.spec.ts`** (`describe('AccountsStore', …)`), `store = TestBed.inject(AccountsStore)` in `beforeEach`:
   - `it('computes the total of all balances', …)`: empty → `0`; Alice + Bob → `150`; `'0.10'` + `'0.20'` → exactly `0.3`.
   - `it('upsert replaces an existing account and appends a new one', …)`: after `setAccounts([alice, bob])`, upserting Bob at `'75.00'` keeps 2 accounts with Bob at `'75.00'`; upserting Carol (id 3, `'7.50'`) gives ids `[1, 2, 3]` and `total()` `182.5`.
3. **`deposit-form.spec.ts`**: start from the setup listed in "The bank can be replaced by a notepad", then add:
   - `it('posts the amount as a money string and updates the store', …)`: `deposit('25')` → body `{ amount: '25.00' }`; flush `201` with a transaction whose `balanceAfter` is `'125.00'` → store balance `'125.00'`, `.success` contains `$125.00`.
   - `it('shows the ProblemDetail detail when the server answers 400', …)`: as in Your turn 22.2.
4. **Run your three files:**
   ```bash
   npx nx test ledger-web --include='**/accounts/account-card.spec.ts' --include='**/accounts/accounts-store.spec.ts' --include='**/accounts/deposit-form.spec.ts' --output-style=static
   ```
5. **Sabotage it yourself** as in the Try-it box.
6. Press **Check my work**, or run `npm run check -- 22 --repo practice`.
:::

Checked: the answer key's three files → `Test Files 3 passed (3) · Tests 7 passed (7)`.
Checked: `npx nx run-many -t test --output-style=static` → ledger-web `Test Files 14 passed (14) · Tests 47 passed (47)`, ledger-api `BUILD SUCCESS`.
Checked: `node checks/sabotage.mjs` on the answer key → `✔ your account-card.spec.ts FAILED against the sabotaged component — it really checks the badge rule` · `✔ account-card.ts restored`.

The checks verify the titles and `expect(` counts, run every project's tests, and run the sabotage. Keep the rule in `account-card.ts` written literally as `< 10`: the check refuses to run if it cannot find it.

:::answers
1. Nothing rendered until change detection ran. In a zoneless app `setInput` only marks the component dirty; `await fixture.whenStable()` waits for Angular's render pass, which is what the zoneless guide recommends instead of `detectChanges()`.
2. Your spec. `provideHttpClientTesting()` replaced the backend with `HttpTestingController`; the form's real `HttpClient` request was recorded, `expectOne` handed it to the spec, and `flush` answered it with the `201` you wrote.
3. That the `.badge` element exists with "Low balance" at 5.00 (killing `> 10`), and that it is absent at exactly 10.00 (killing `<= 10`). A test that only reads `$5.00` passes against both the card and the mutant.

*A test is a claim about behaviour; break the behaviour and see whether the claim notices.*
:::

## Takeaways

1. `TestBed` builds a fresh mini-app per test; `createComponent` returns a fixture, `setInput` plays the parent, and `await fixture.whenStable()` after every change is what renders, in a zoneless app.
2. Replace the network, not your code: `provideHttpClient()` plus `provideHttpClientTesting()` keeps every real class and lets the spec read and answer each request, with `verify()` catching the ones left open.
3. A test counts only if a deliberate bug makes it fail. Assert on what a user observes, include the boundary case, and check your tests by sabotage.

## Suggested reading

- [Angular — Testing overview](https://angular.dev/guide/testing): Vitest and jsdom as the defaults, and how `ng test` finds specs.
- [Angular — Basics of testing components](https://angular.dev/guide/testing/components-basics): `TestBed`, `ComponentFixture`, `whenStable()` for the first render.
- [Angular — Component testing scenarios](https://angular.dev/guide/testing/components-scenarios): `setInput`, outputs, DOM events, and the advice on test doubles.
- [Angular — Testing services](https://angular.dev/guide/testing/services): `TestBed.inject` and `{ provide, useValue }`.
- [Angular — Testing utility APIs](https://angular.dev/guide/testing/utility-apis): the reference for every `TestBed` and fixture method used here.
- [Angular — Component harnesses overview](https://angular.dev/guide/testing/component-harnesses-overview): when a harness beats CSS selectors.
- [Angular — Zoneless](https://angular.dev/guide/zoneless): the testing section and why `detectChanges()` is discouraged.
- [Angular — Testing HTTP requests](https://angular.dev/guide/http/testing): provider order, `expectOne`, `flush`, `verify`.
