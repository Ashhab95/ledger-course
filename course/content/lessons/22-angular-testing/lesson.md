---
id: "22"
slug: "22-angular-testing"
title: "Testing Angular: TestBed, fixtures, harnesses"
phase: 3
minutes: 75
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
figures: 2
---

## The one thing to remember

A component test builds a **tiny Angular app around one component** (`TestBed`), renders it into a simulated DOM, drives it the way a parent or a user would (`setInput`, DOM events, a fake backend), **waits for Angular to render** (`await fixture.whenStable()`), and asserts on what a user would see. You have been reading such specs since lesson 15; now you write three. And a test only counts if it **fails when the behaviour it names breaks**: the course proves it by breaking `account-card.ts` and running your spec.

:::keyidea
**A test that cannot fail is not a test.** The sabotage check flips `< 10` to `> 10` in `AccountCard`; your "below 10" test must go red, or the check fails.
:::

## Questions this lesson answers

- What does `TestBed.createComponent` hand you, and why do the specs `await fixture.whenStable()` instead of calling `detectChanges()`?
- How do you test a component that talks to the bank without a bank?
- How do you know your test would catch a real bug?

## TestBed, the fixture, and waiting for the render

*Question: how do you run one component without the whole app?*

:::intuition
**`TestBed` is a training branch with one teller.** It has the same rules as a real branch (Angular's DI and rendering), but only the staff you hire for the test, and no customers except you. You hand the teller an account (`setInput`), wait until they've finished writing (`whenStable`), then read the counter display (`nativeElement`).
:::

:::jargon Vitest, jsdom, spec, describe / it / expect
**Vitest** is Angular's default test runner since v21 (`npx nx test ledger-web` runs it via the `@angular/build:unit-test` executor), in Node with **jsdom**, a JavaScript imitation of the browser DOM: elements, events, `textContent`, no pixels. A **spec** is a `*.spec.ts` file; `describe` groups tests, `it('title', fn)` is one test, `expect(x).toBe(y)` asserts, `beforeEach`/`afterEach` run around each test. In pytest terms: `it` ≈ a `test_` function, `expect` ≈ `assert`, `beforeEach` ≈ a fixture. They are globals; no import.
:::

1. `TestBed.configureTestingModule({ providers: […] })` sets up the test injector (optional if only root services are needed; always before `createComponent`).
2. `TestBed.createComponent(AccountCard)` creates the component and its host element `<ledger-account-card>` in jsdom and returns a **`ComponentFixture`**. Nothing is rendered yet.
3. `fixture.componentRef.setInput('account', alice)` does what a parent's `[account]="alice"` does.
4. `await fixture.whenStable()` lets Angular render and resolves when nothing is pending; in a zoneless app it replaces `fixture.detectChanges()`.
5. Query `fixture.nativeElement` (the host element) like any DOM; use `fixture.componentInstance` for outputs.

```diagram
{
  "figure": "3.17",
  "caption": "A component spec stacks a runner, a test injector and a fixture on one real component rendered into a fake DOM.",
  "look": "Look at where the waiting happens: on the fixture, not on the component or the DOM. Nothing below it renders until you await whenStable(), which is why every course spec awaits it after setInput and after every event.",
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
    { "from": 0, "to": 1, "label": "it(…)" },
    { "from": 1, "to": 2, "label": "createComponent()" },
    { "from": 2, "to": 3, "label": "setInput()" },
    { "from": 3, "to": 4, "label": "renders" }
  ],
  "side": [
    { "layer": 1, "text": "configureTestingModule({ providers })" },
    { "layer": 2, "text": "await whenStable() = wait for the render" },
    { "layer": 4, "text": "query with nativeElement" }
  ]
}
```

Here is the answer key's spec for `AccountCard`, the model for the other two. Its helper does steps 2–4 once, so each test reads as arrange → act → assert.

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

`?.` (optional chaining) turns a missing element into `undefined`, so the assertion fails readably instead of crashing. The click test needs no wait: the host listener emits synchronously.

:::gotcha
**Forget one `await` and the template is empty.** With `fixture.whenStable();` (no `await`) in the helper, two tests fail: `AssertionError: expected '' to contain 'Alice'` and `TypeError: .toMatch() expects to receive a string, but got undefined`. The promise was created but nobody waited for the render. The third test still passes, because it never reads the DOM.
:::

:::docs https://angular.dev/guide/zoneless
"To ensure tests have the most similar behavior to production code, avoid using fixture.detectChanges() when possible."
:::

> **You'll see this in older code:** Karma + Jasmine (`ng test` opening Chrome, `jasmine.createSpyObj`), `fixture.detectChanges()` after every step, `fakeAsync`/`tick()` from zone.js testing, and `declarations: [Component]` in `configureTestingModule`. Karma is still supported; Vitest is the default for new projects.

## Services, providers and a fake bank

*Question: how do you test a store, and a form that posts to the API, without a server?*

:::intuition
**Head office is replaced by a clerk with a notepad.** `HttpTestingController` writes down every request the form sends and lets you dictate the answer: a receipt (`201`) or a refusal (`400`). Nothing leaves the building, and at the end you check that no request is left unanswered.
:::

1. **A root service** needs no setup: `TestBed.inject(AccountsStore)`. TestBed resets after every test, so each `it` gets a fresh, empty store.
2. **HTTP:** provide `provideHttpClient()` then `provideHttpClientTesting()` (the testing one overrides parts of the real one, so order matters) and inject `HttpTestingController`.
3. **Act like a user:** set `input.value`, dispatch `input`, `await fixture.whenStable()`, dispatch `submit` on the `<form>`.
4. **Answer:** `http.expectOne({ method, url })` demands exactly one matching pending request; check `req.request.body`; reply with `req.flush(body, { status, statusText })`.
5. **Clean up:** `afterEach(() => http.verify())` fails if a request was never answered.
6. **Stubs:** `providers: [{ provide: AccountsApi, useValue: fakeApi }]` swaps a service; the docs prefer HTTP-level mocks and sparing use of doubles.

The waits differ by what sits between your action and the render, and the course specs use all three:

| Between the action and the screen | Wait with | Seen in |
|---|---|---|
| Angular rendering only (`setInput`, DOM events, `flush`) | `await fixture.whenStable()` | every spec |
| a resource's effect that sends the request | `TestBed.tick()` first, `whenStable()` only after `flush` | lesson 21 |
| your own promise chain (Signal Forms' async action) | one macrotask (`setTimeout`), then `whenStable()` | lesson 20's `settle()` |

`whenStable()` tracks Angular's pending work, not your promises; without `settle()`, lesson 20's `422` test was flaky.

:::jargon Component harness
A **component harness** is a class that drives a component through a user-level API (`await button.getText()`) instead of CSS selectors, so markup changes don't break tests. The Angular CDK provides them (Angular Material ships one per component); Ledger has no library components, so its specs query the DOM.
:::

The store spec is plain TypeScript around `TestBed.inject`:

```ts
beforeEach(() => {
  store = TestBed.inject(AccountsStore); // a fresh root injector per test → a fresh, empty store
});
```

The deposit-form spec reuses lesson 19's moves. Its helper types, submits and returns the captured request:

```ts
async function deposit(amount: string): Promise<TestRequest> {
  const input = el.querySelector('#deposit-amount') as HTMLInputElement;
  input.value = amount;
  input.dispatchEvent(new Event('input')); // what the formControlName directive listens to
  await fixture.whenStable();

  (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  await fixture.whenStable();
  return http.expectOne({ method: 'POST', url: '/api/accounts/1/deposits' });
}
```

:::gotcha
**Test what a user or a parent can observe, not how the class does it.** Rendered text, emitted outputs, requests sent and store contents survive refactoring; calling a `protected` method or asserting on a private signal does not. That is why every course spec types into inputs and fires `submit` instead of calling `submit()`: it describes what the user does, so it survives a rewrite of the class.
:::

## Tests with teeth: what the sabotage check proves

*Question: how do you know your "below 10" test would catch a real bug?*

:::intuition
**A smoke alarm you never test is decoration.** The course holds a match under yours: it changes one character of `account-card.ts` and runs your spec. If the alarm stays silent, the alarm is broken, not the kitchen.
:::

`checks/sabotage.mjs`, step by step:

1. Backs up `account-card.ts` to the OS temp folder (path printed, in case of a hard kill).
2. Replaces the first `< 10` with `> 10`. Now `lowBalance()` is `Number('5.00') > 10`, which is `false`, so a 5.00 account gets **no** badge.
3. Runs only your file: `npx nx test ledger-web --include=**/accounts/account-card.spec.ts --skip-nx-cache` (no cache; the course's lesson-15 spec is excluded because it would fail too and hide a weak spec).
4. Passes only if that run **fails** with a `N failed` summary. A compile error does not count.
5. Restores the file in `finally` and on Ctrl-C.

```diagram
{
  "figure": "3.18",
  "caption": "The same spec passes against the real AccountCard and fails against the mutant, which is exactly what makes it worth keeping.",
  "look": "Look at the third row, the first one a spec can see: a .badge on the left, none on the right. A spec that never queries .badge sees no difference between the columns, and the sabotage check reports it.",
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

Against the mutant, the answer key's spec reports `TypeError: .toMatch() expects to receive a string, but got undefined` and `Tests 1 failed | 2 passed (3)`. Replace that test's body with `expect(low.el.textContent).toContain('$5.00')` and the check answers `✘ your account-card.spec.ts still PASSES with the threshold flipped`: right account, wrong assertion.

:::gotcha
**The boundary case catches a different bug.** `> 10` is caught by the 5.00 case; `<= 10` (an off-by-one) is caught only by the 10.00 case, which must show **no** badge. Keep both. And keep the rule in `account-card.ts` written literally as `< 10`: the check refuses to run if it can't find it.
:::

## Your task

:::recipe
Lesson 22's start adds no files: you write three spec files in `apps/ledger-web/src/app/accounts/`, next to the code they test. Each must `import { TestBed } from '@angular/core/testing'`, contain these `it(…)` titles **character for character**, have at least one `expect(…)` per test, and skip nothing (`it.skip` and `xit` are rejected).

1. **`account-card.spec.ts`** (`describe('AccountCard', …)`): the listing above is the model.
   - `it('renders the owner name and the formatted balance', …)`: Alice (balance `'100.00'`) → `.owner` contains `Alice`, `.balance` contains `$100.00`.
   - `it('shows the low-balance badge when the balance is below 10', …)`: balance `'5.00'` → `.badge` text matches `/low balance/i`; balance `'10.00'` → no `.badge`.
   - `it('emits selected with the account id when clicked', …)`: subscribe to `fixture.componentInstance.selected`, `el.click()`, expect `[1]`.
2. **`accounts-store.spec.ts`** (`describe('AccountsStore', …)`), with `store = TestBed.inject(AccountsStore)` in `beforeEach`:
   - `it('computes the total of all balances', …)`: empty store → `total()` is `0`; Alice `'100.00'` + Bob `'50.00'` → `150`; `'0.10'` + `'0.20'` → exactly `0.3` (the store sums in cents).
   - `it('upsert replaces an existing account and appends a new one', …)`: after `setAccounts([alice, bob])`, upserting Bob at `'75.00'` keeps 2 accounts with Bob at `'75.00'`; upserting Carol (id 3, `'7.50'`) gives ids `[1, 2, 3]` and `total()` `182.5`.
3. **`deposit-form.spec.ts`** (`describe('DepositForm', …)`): providers `provideHttpClient(), provideHttpClientTesting()`; in `beforeEach` set the store to `[alice]`, create the form, `setInput('account', alice)`, `await fixture.whenStable()`; `afterEach(() => http.verify())`; the `deposit()` helper above (import `TestRequest` from `@angular/common/http/testing`).
   - `it('posts the amount as a money string and updates the store', …)`: `deposit('25')` → body `{ amount: '25.00' }`; flush `201` with a `TransactionResponse` whose `balanceAfter` is `'125.00'` → store balance `'125.00'`, `.success` contains `$125.00`.
   - `it('shows the ProblemDetail detail when the server answers 400', …)`: flush `{ type: 'https://ledger.dev/problems/validation-failed', title: 'Bad Request', status: 400, detail: 'Amount must be positive' }` with status `400` → `.error` text is `Amount must be positive`, store still `'100.00'`.
4. **Run your three files:**
   ```bash
   npx nx test ledger-web --include='**/accounts/account-card.spec.ts' --include='**/accounts/accounts-store.spec.ts' --include='**/accounts/deposit-form.spec.ts'
   ```
5. **Sabotage it yourself (optional).** In `account-card.ts` change `< 10` to `> 10`, run only `--include='**/accounts/account-card.spec.ts'`, watch it fail, change it back.
6. Press **Check my work**.
:::

Checked: the answer key's three files → `Test Files 3 passed (3) · Tests 7 passed (7)`.
Checked: `npx nx run-many -t test` → ledger-web `Test Files 14 passed (14) · Tests 47 passed (47)`, ledger-api `BUILD SUCCESS`, `Successfully ran target test for 2 projects`.
Checked: `node checks/sabotage.mjs` on the answer key → `✔ your account-card.spec.ts FAILED against the sabotaged component — it really checks the badge rule` · `✔ account-card.ts restored`.

What the checks verify:

- **Required specs**: the three files exist; every title above appears in an `it(`/`test(` call, un-skipped; each file has at least as many `expect(` calls as tests and imports `@angular/core/testing`.
- **Every project's tests pass, including yours**: `npx nx run-many -t test` across the workspace.
- **Sabotage**: with `< 10` flipped to `> 10`, your `account-card.spec.ts` must FAIL (a failing-test summary, not a compile error); `account-card.ts` is restored afterwards.

## Where this fits

This closes the Angular phase (components, signals, HTTP, routing, two form systems, resources, tests). Phase 4 replaces hand-written request types with code generated from an OpenAPI contract; these specs will tell you the swap broke nothing.

## Answers to the opening questions

- **`createComponent` and waiting:** a `ComponentFixture` (host element, `componentRef.setInput`, `whenStable`). Nothing renders until change detection runs; zoneless tests `await fixture.whenStable()` for it, as the docs advise.
- **Without a bank:** `provideHttpClient()` + `provideHttpClientTesting()` swap the network for `HttpTestingController`; you assert on the request it recorded and `flush` the answer yourself, then `verify()` that nothing is left.
- **Catching real bugs:** break the code on purpose. The sabotage check flips `< 10` to `> 10` and requires your spec to fail; one that only checks the balance passes anyway and is reported.
