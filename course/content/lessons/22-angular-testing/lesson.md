---
id: "22"
slug: "22-angular-testing"
title: "Testing Angular: TestBed, fixtures, harnesses"
phase: 3
minutes: 95
format: 3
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
figures: 7
deferred:
  - { what: "a test that drives the whole running app, browser to database, with nothing faked", where: "lesson 40" }
---

Since lesson 15, every press of Check my work has run test files the course wrote, and in lessons 19 to 21 you broke your own code on purpose and watched them go red. You have not yet written one, and you have not been told what the pieces in them are. This lesson does both. By the end, `apps/ledger-web/src/app/accounts/` holds three test files of your own, seven tests covering three parts of Ledger you already built: lesson 15's account card with its "Low balance" badge, lesson 16's store that totals the balances, and lesson 19's deposit form that turns Alice's 100.00 into 125.00. The course then checks not only that your tests pass, but that one of them **fails** when the code it describes is broken. That second check is the point of the lesson: most of the tests you will meet in your career will be written by someone else, often by an assistant, and the skill you need is to tell a test that checks something from one that only looks as if it does.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "angular",
  "builtThrough": "22",
  "figure": "22.1",
  "caption": "A component test exercises one piece of the crimson box and nothing outside it: no dev server, no network, no server, no database.",
  "look": "Look at the two arrows leaving the Angular box, `sends` and `in development`: in every test of this lesson, something inside the test catches the request before it takes either one, and answers in the server's place."
}
```

Figure 22.1 is the click path again. Everything in this lesson lives inside the Angular box, and the tests deliberately cut it off from everything else on the path, the dev server included. Lesson 40 does the opposite, a test that drives the whole running app from browser to database; this lesson is about the small, fast tests that make up most of a project.

## What a component test is

Start with the need. You changed lesson 15's account card in lesson 16, again in lesson 17, and lesson 33 will move it to another folder. After each change, how do you know the badge still appears below 10.00 and nowhere else? You could start the server and the dev server, open the accounts page, find an account with a low balance, and look. That takes a minute, it checks only the accounts that happen to exist, and nobody does it after every change.

Picture a theatre the afternoon before opening night. The director does not rehearse the whole play to check one scene. She puts one actor on the stage, gives him his props, has a stagehand read the other characters' lines from the wings, and watches. If the scene goes wrong, it is this actor's scene that is wrong, because everything around him was a stand-in that does exactly what the script says.

For Ledger, the actor is one panel of the counter, one Angular component. A **component test** builds that one component on its own, hands it its inputs as its parent would, lets it draw itself, and then checks what it drew. Anything the component would normally talk to outside the browser, above all the server, is replaced by a stand-in that the test controls. In the branch picture, it is a dress rehearsal of one panel with a stand-in window: the slip goes through the window, and the test itself, standing behind it, writes the reply.

```diagram
{
  "figure": "22.2",
  "type": "compare",
  "width": 520,
  "caption": "In the running app the deposit form's request travels to Spring; in its test the same form, the same service and the same `HttpClient` run, and only the far end of the wire is a stand-in.",
  "look": "Look at the bottom of each column: the only box that differs is the last one. Everything the test checks above it is the real Ledger code.",
  "legend": [
    { "role": "frontend", "label": "Ledger's Angular code" },
    { "role": "backend", "label": "the real server" },
    { "role": "build", "label": "the test's stand-in" }
  ],
  "left": { "title": "running app", "spec": { "type": "stack",
    "layers": [
      { "label": "DepositForm", "role": "frontend", "mono": true },
      { "label": "AccountsApi", "role": "frontend", "mono": true },
      { "label": "HttpClient", "role": "frontend", "mono": true },
      { "label": "Spring Boot", "sub": "port 8080", "role": "backend" }
    ],
    "arrows": [
      { "from": 0, "to": 1, "label": "deposit()", "mono": true },
      { "from": 1, "to": 2, "label": "post()", "mono": true },
      { "from": 2, "to": 3, "label": "POST" }
    ] } },
  "right": { "title": "its test", "spec": { "type": "stack",
    "layers": [
      { "label": "DepositForm", "role": "frontend", "mono": true },
      { "label": "AccountsApi", "role": "frontend", "mono": true },
      { "label": "HttpClient", "role": "frontend", "mono": true },
      { "label": "stand-in", "sub": "the test answers", "role": "build", "accent": true }
    ],
    "arrows": [
      { "from": 0, "to": 1, "label": "deposit()", "mono": true },
      { "from": 1, "to": 2, "label": "post()", "mono": true },
      { "from": 2, "to": 3, "label": "POST" }
    ] } },
  "verdict": "Same code under test; only the far end is a stand-in."
}
```

Why replace the server at all? Because a test must give the same verdict every time it runs. If the deposit-form test sent a real request, it would fail whenever port 8080 was closed, whenever Alice's balance had been changed by an earlier run, and whenever the machine was slow; it would be testing your laptop, not your form. With a stand-in, the test decides exactly what the server says, so it can also try the answers that are hard to arrange for real, such as a 400 refusal. And it runs in milliseconds.

The price is honest to name: a stand-in only says what the test told it to say. If the real server changed its reply, the component test would not notice. That gap is what lesson 23's contract closes from one side and lesson 40's end-to-end test from the other.

:::keyidea A component test is a rehearsal with stand-ins
A component test builds one component on its own, gives it its inputs, lets it draw, and checks what it drew. Its neighbours outside the browser are replaced by stand-ins the test controls, so the verdict depends only on the component's own code.
:::

## The test runner: Vitest

Three tools make up an Angular test, and it helps to meet them one at a time, from the bottom.

The first is the **test runner**, the program that finds test files, runs them and reports. For Python you used pytest: it finds the test files, runs every test function in them, and prints which passed.

Angular projects use **Vitest** for the same job. The Angular documentation says new projects get it by default:

:::docs https://angular.dev/guide/testing
"New projects include `vitest` and `jsdom` by default."
:::

Vitest finds files whose names end in `.spec.ts`. A **spec**, short for specification, is such a test file; the name says what it is for, a written statement of how the code must behave. Inside a spec, three functions carry the structure:

| Vitest | What it is | pytest equivalent |
|---|---|---|
| `describe('AccountCard', () => { … })` | a named group of tests | a test class, or the file itself |
| `it('shows the badge…', async () => { … })` | one test, with a sentence for a name | a `test_…` function |
| `expect(actual).toBe(expected)` | one check; a failed check fails the test | `assert actual == expected` |

There is also `beforeEach` and `afterEach`, which run before and after every test in the group, like a pytest fixture. You do not import any of these; they are available in every spec file.

Vitest runs in Node, not in a browser. A component draws HTML elements, though, so the tests need something that behaves like a page. That is **jsdom**, a JavaScript imitation of the browser's page: elements, text, clicks, `querySelector`, all in memory, with no window on screen and no pixels. A test can ask "is there an element with the class `badge`, and what text does it hold?" and get the same answer a browser would give.

You have run these all along. Run one now on purpose and read what it says. From `practice/`:

```bash
npx nx test ledger-web --include='**/account-card.lesson-15.spec.ts' --reporters=verbose --output-style=static
```

Treat the line as "run this one spec file and list each test by name": `nx test ledger-web` runs the web app's tests (lesson 32 explains Nx), `--include` picks the file, and `--reporters=verbose` asks Vitest to print every test rather than only the totals. On our machine the end of the output read:

```terminal
 ✓ |ledger-web| apps/ledger-web/src/app/accounts/account-card.lesson-15.spec.ts > AccountCard (lesson 15) > renders the owner name and the balance 20ms
 ✓ |ledger-web| apps/ledger-web/src/app/accounts/account-card.lesson-15.spec.ts > AccountCard (lesson 15) > shows the low-balance badge when the balance is below 10 3ms
 ✓ |ledger-web| apps/ledger-web/src/app/accounts/account-card.lesson-15.spec.ts > AccountCard (lesson 15) > does not show the badge at 10 or above 2ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```

Each line is one `it`, named by the file, the `describe` and the test's sentence, with its time. Three tests in about 25 milliseconds: that is why a project can afford hundreds of them, and why you can run them after every change.

## TestBed: a small Angular just for the test

Vitest can call functions, but a component is not a function you call. In the real app Angular creates it, hands it what it injects (lesson 16), sets its inputs from the parent's template (lesson 15), and draws its template into the page. A test needs all of that done the same way, without the rest of the app.

**TestBed** is that: a small Angular environment, built inside the test, that can create one component and provide its dependencies. Back in the theatre, it is the stage crew for the rehearsal: it sets up only what this scene needs. In practice:

- `TestBed.createComponent(AccountCard)` builds the card inside an empty element on the jsdom page and returns a **fixture**, the handle the test holds the component by. The documentation calls it "a test harness for interacting with the created component and its corresponding element".
- `fixture.componentRef.setInput('account', bob)` does what a parent's `[account]="bob"` does in a template.
- `fixture.nativeElement` is the element the card drew into, which you search like any page: `querySelector('.badge')`.
- `await fixture.whenStable()` waits until Angular has finished drawing.

TestBed also starts fresh for every test. Each `it` gets a new environment, so a new, empty `AccountsStore` and new components; nothing one test changes can leak into the next.

```diagram
{
  "figure": "22.3",
  "caption": "A component test stacks the runner, a test-only Angular and a fixture on top of one real component drawn into a pretend page.",
  "look": "Look at the crimson layer: the fixture is the only thing your test touches. It sets the inputs going down and reads the page coming up.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "build", "label": "test tooling" },
    { "role": "frontend", "label": "Angular and your code" },
    { "role": "infra", "label": "pretend browser page" }
  ],
  "layers": [
    { "label": "Vitest", "sub": "finds and runs *.spec.ts in Node", "role": "build" },
    { "label": "TestBed", "sub": "a small Angular just for this test", "role": "frontend", "mono": true },
    { "label": "fixture", "sub": "setInput · nativeElement · whenStable", "role": "frontend", "mono": true, "accent": true },
    { "label": "AccountCard", "sub": "the real component, unchanged", "role": "frontend", "mono": true },
    { "label": "jsdom", "sub": "elements and text, no pixels", "role": "infra" }
  ],
  "arrows": [
    { "from": 0, "to": 1, "label": "it(…)", "mono": true },
    { "from": 1, "to": 2, "label": "createComponent()", "mono": true },
    { "from": 2, "to": 3, "label": "setInput()", "mono": true },
    { "from": 3, "to": 4, "label": "draws into" }
  ]
}
```

### Nothing is drawn until you wait

One detail decides whether your tests work, so it gets a section of its own. Setting an input does not draw anything. Ledger is a zoneless Angular app (lesson 16): Angular does not redraw after every line of code; it notes that something changed and redraws soon after, in one batch. In the browser "soon" is a fraction of a millisecond and you never see the gap. In a test, the next line runs inside that gap. So the test must wait for the redraw before it looks, and `await fixture.whenStable()` is that wait.

:::worked What the page holds, line by line
A throwaway spec created the card, set Bob's account at 5.00, waited, then set his balance to 50.00 and waited again. What did the card's element contain after each line?

**Solution.** We printed the element's text after every step; only the waits drew anything.

| After | element's text | badge |
|---|---|---|
| `createComponent(AccountCard)` | `""` | none |
| `setInput('account', bob)` with 5.00 | `""` | none |
| `await whenStable()` | `Bob$5.00Low balance` | **yes** |
| `setInput` with balance 50.00 | still `Bob$5.00Low balance` | **still yes** |
| `await whenStable()` | `Bob$50.00` | none |

Look at the fourth row: the component's input already says 50.00 and the page still shows the 5.00 badge. A check made at that moment sees the past.
:::

```diagram
{
  "figure": "22.4",
  "caption": "`createComponent` and `setInput` change the component but not the page; only awaiting `whenStable()` draws what you set.",
  "look": "Look at the page box in (b): still empty although the input is set. The crimson arrow in (c) is the only one that reaches the page.",
  "type": "panels",
  "width": 520,
  "columns": 3,
  "legend": [
    { "role": "frontend", "label": "the component" },
    { "role": "infra", "label": "the pretend page" }
  ],
  "panels": [
    { "title": "(a) `createComponent`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "AccountCard", "sub": "no account yet", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "d", "label": "page", "sub": "text \"\"", "role": "infra", "x": 0, "y": 90, "w": 150, "h": 44 }
      ] } },
    { "title": "(b) `setInput`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "AccountCard", "sub": "Bob · 5.00", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "d", "label": "page", "sub": "text \"\"", "role": "infra", "x": 0, "y": 90, "w": 150, "h": 44 }
      ] } },
    { "title": "(c) `await whenStable()`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "c", "label": "AccountCard", "sub": "Bob · 5.00", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
        { "id": "d", "label": "page", "sub": "Bob $5.00 Low balance", "role": "infra", "x": 0, "y": 90, "w": 150, "h": 44 }
      ],
      "edges": [ { "from": "c", "to": "d", "label": "draw", "style": "accent" } ] } }
  ]
}
```

:::keyidea Act, then wait, then look
Every step that can change the page (setting an input, a click, an answer from the stand-in server) is followed by `await fixture.whenStable()` before any check reads the page. Forgetting it gives the confusing failures: checks that see an empty page, or the previous drawing.
:::

You will see `fixture.detectChanges()` in older code and in many assistants' answers. It forces a redraw on the spot. The zoneless guide advises against it: "To ensure tests have the most similar behavior to production code, avoid using fixture.detectChanges() when possible." It works, but it draws at moments the real app never would, so a test can pass for a reason that does not exist in the browser. Prefer the wait.

### The model spec: the account card

Here is the answer key's spec for lesson 15's card, complete. It is the model for your other two files.

```ts apps/ledger-web/src/app/accounts/account-card.spec.ts
import { TestBed } from '@angular/core/testing';
import { Account } from './account';
import { AccountCard } from './account-card';

// Lesson 22: the learner's own spec for AccountCard (3 cases from the behaviour description).
const alice: Account = { id: 1, ownerName: 'Alice', balance: '100.00', openedAt: '2026-01-15T10:00:00Z' };

/** Create the card with a given account and wait for the first render (zoneless: no detectChanges()). */
async function render(account: Account) {
  const fixture = TestBed.createComponent(AccountCard);
  fixture.componentRef.setInput('account', account);
  await fixture.whenStable();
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
    expect(low.el.querySelector('.badge')?.textContent).toMatch(/low balance/i);

    const boundary = await render({ ...alice, balance: '10.00' });
    expect(boundary.el.querySelector('.badge')).toBeNull(); // 10 itself is not "below 10"
  });

  it('emits selected with the account id when clicked', async () => {
    const { fixture, el } = await render(alice);
    const emitted: number[] = [];
    fixture.componentInstance.selected.subscribe((id) => emitted.push(id));

    el.click(); // the host element is the clickable card
    expect(emitted).toEqual([1]);
  });
});
```

Read it in three layers. At the top, one test account, Alice, in lesson 15's `Account` shape. Then a helper, `render`, that does create, set, wait once, so that every test starts from a drawn card.

Then three tests, each in the same three-step shape that most tests share: **arrange** (draw the card with some account), **act** (here, only in the third: click), **assert** (check what is on the page).

Three small things are new:

- **`?.`** after `querySelector(…)` turns a missing element into `undefined`, so the check fails with a readable message ("expected undefined to match …") instead of crashing.
- **`{ ...alice, balance: '5.00' }`** is a copy of Alice with one field changed, the same spread lesson 19's deposit form uses to copy an account with a new balance.
- The third test reads lesson 16's `selected` output directly. `fixture.componentInstance` is the component object itself, and subscribing to an output delivers each value as soon as it is sent, so no wait is needed: nothing is drawn.

:::yourturn Forget one wait
In the `render` helper, delete the word `await` in front of `fixture.whenStable()` and keep the call. (a) Predict which of the three tests fail and what they print. (b) Run `npx nx test ledger-web --include='**/accounts/account-card.spec.ts' --output-style=static` to see. Then put the `await` back.
---
(a) and (b): two fail. When we ran it: `AssertionError: expected '' to contain 'Alice'` for the first test, and `TypeError: .toMatch() expects to receive a string, but got undefined` for the badge test, `Tests 2 failed | 1 passed (3)`. The wait was started and nobody waited for it, so the checks read the empty element of row 2 in the worked example. The click test passes, because it never reads the page.
:::

## What to fake and what to keep real

The card depends on nothing outside itself, so its test fakes nothing. The other two classes have neighbours, and here the real decision of test writing appears: which neighbours do you replace?

**The store** (`AccountsStore`, lesson 16) is plain code with signals. It has no neighbour worth replacing, so the test uses it as it is: `TestBed.inject(AccountsStore)` asks the test's Angular for the store, as `inject` does in a component. Because TestBed starts fresh for every test, each test gets a new, empty store:

```ts apps/ledger-web/src/app/accounts/accounts-store.spec.ts (excerpt)
let store: AccountsStore;

beforeEach(() => {
  store = TestBed.inject(AccountsStore); // a fresh root injector per test → a fresh, empty store
});
```

A store test has no page to draw, so it calls the store's methods and checks its signals: `store.setAccounts([alice, bob])`, then `expect(store.total()).toBe(150)`.

**The deposit form** is different. It injects `AccountsApi` (lesson 17), which injects `HttpClient`, which wants a server. The chain is the one in Figure 22.2. You could cut it at any link. Where?

The rule that makes the choice: **fake only what lies outside the code you are testing; keep every piece of your own code real.** The server is outside: it is another program, it is slow, and its state changes between runs. `AccountsApi` is yours: it holds the URL `/api/accounts/1/deposits`, and a mistake in that URL is exactly the kind of bug the test should catch. So the cut goes at the bottom, below `HttpClient`. The Angular documentation gives the same advice:

:::docs https://angular.dev/guide/testing/components-scenarios
"Be aware that using test doubles makes the test behave differently from production so use them sparingly."
:::

and, for HTTP, "it is recommended to return mock responses at the HTTP level with the HttpTestingController."

### The stand-in window: HttpTestingController

Lesson 17's spec already used the stand-in, and lesson 21's spec relied on it to play the server. Here it is properly. Two lines in the test's setup swap the bottom of `HttpClient` for a recorder:

```ts
TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
http = TestBed.inject(HttpTestingController);
```

`configureTestingModule` is the test's version of lesson 17's `app.config.ts`: it lists what the test's Angular provides, and it must run before the test asks TestBed for anything.

Inside it, the first provider is the same one lesson 17 put in the app; the second replaces the part of it that would talk to the network. The order matters: the documentation says to "provide provideHttpClient() before provideHttpClientTesting()", because the second overwrites parts of the first.

**`HttpTestingController`** is the rehearsal's stagehand, standing behind the stand-in window. It writes down every request that arrives and lets the test read out the reply. Three of its methods are all you need:

- **`expectOne({ method, url })`** demands that exactly one matching request was sent, and hands it to the test; if none or two match, the test fails right there.
- **`req.flush(body, { status, statusText })`** answers that request: a reply slip with a body and a status code, 201 for a receipt, 400 for a refusal.
- **`verify()`** fails the test if any request is still unanswered. It goes in `afterEach`, so that a stray request in any test is caught.

```diagram
{
  "figure": "22.5",
  "caption": "In the deposit test the spec plays both the customer and the server: it fires events into the real form, and answers the real request it caused.",
  "look": "Look at the dashed Spring Boot box: no arrow reaches it. The crimson arrow comes from the spec itself, which is why the test knows exactly what the server said.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "real Angular code" },
    { "role": "build", "label": "test code" },
    { "box": "dashed", "label": "not involved" }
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

Here is the answer key's deposit-form spec up to its two tests. The helper at the bottom types like a user, submits, and hands back the request the form sent:

```ts apps/ledger-web/src/app/accounts/deposit-form.spec.ts (everything except the two tests)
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

Read the `beforeEach` as setting the stage: the stand-in server, the store with Alice in it, the form drawn for Alice. Read `deposit` as the customer: put text in the amount box, tell the form its value changed (a real keystroke sends that same `input` event), submit, and collect what went through the window. Notice what it does not do: it never calls the form's `submit()` method directly. It does what a user does and checks what a user, or the server, could see.

With the helper, each test is short. Here is the first, as the answer key has it:

```ts
it('posts the amount as a money string and updates the store', async () => {
  const req = await deposit('25');
  expect(req.request.body).toEqual({ amount: '25.00' }); // a string, never 25

  req.flush(
    { id: 10, accountId: 1, type: 'DEPOSIT', amount: '25.00', balanceAfter: '125.00', occurredAt: '2026-02-01T09:30:00Z', reference: 'DEP-0001' },
    { status: 201, statusText: 'Created' },
  );
  await fixture.whenStable();

  expect(store.accounts()[0].balance).toBe('125.00');
  expect(el.querySelector('.success')?.textContent).toContain('$125.00');
});
```

Its checks are the lesson-19 rules, seen from outside: what left the counter (`"25.00"` as a string, lesson 50's rule for money on the wire, which lesson 19 applied), and, after the receipt, what changed (the store and the success line).

:::tryit Break the URL, keep the test
**Predict first.** In `accounts-api.ts`, change the deposit path from `/deposits` to `/deposit` (one letter). Which of the two deposit-form tests fail, and what does the first failure say? Would a test that replaced `AccountsApi` with a fake have noticed?

**Where to look.** The first error. When we did this, both tests failed, and the first error read `Expected one matching request for criteria "Match method: POST, URL: /api/accounts/1/deposits", found none. Requests received are: POST /api/accounts/1/deposit.` The stand-in shows you the request that did go out, which points straight at the bug. A fake `AccountsApi` would have accepted any call to its `deposit` method and never seen the URL: the bug lives in the very code it replaced. Put the `s` back before you continue (`git checkout -- apps/ledger-web/src/app/accounts/accounts-api.ts`).
:::

### One failure, many red tests

When you did that experiment, the run printed three errors for two tests. The other two are echoes, and lesson 21 parked the reason for this lesson. The first test's `expectOne` found nothing, so it failed. Its `afterEach` then ran `verify()`, which found the wrong request still unanswered, and failed too. Because the clean-up threw, TestBed was not reset, and the next test's `beforeEach` could not set up a fresh environment: it failed with `Cannot configure the test module when the test module has already been instantiated`, before reaching a check of its own.

:::trap The last error is not the cause
In a run with several failures, read the **first** error first. The later ones are often the clean-up and the next test tripping over what the first left behind; lesson 21's "seven failures from one glued query string" was that chain. Fix the first, run again, and most of the rest disappear.
:::

### Three ways to wait, and which one a test needs

`whenStable()` waits for Angular's own pending work. Two lessons before this one needed something else, and now you can see why:

| Between the action and the page | Wait with | Seen in |
|---|---|---|
| only Angular's drawing (an input, an event, a `flush`) | `await fixture.whenStable()` | every spec |
| a resource that sends its request when Angular next runs its effects | `TestBed.tick()` first, which runs them on the spot; `whenStable()` only after `flush` | lesson 21 |
| your own chain of promises (lesson 20's submit action) | one pause with `setTimeout`, then `whenStable()` | lesson 20's `settle()` |

The middle row is the surprising one. A resource that is loading counts as pending work, so `whenStable()` before the answer waits for an answer only the test can give: our trace in lesson 21 printed `whenStable before flush: still pending after 2000 ms`. The lesson-21 spec therefore calls `TestBed.tick()` to make the resource send its request, answers it with `flush`, and only then waits. The http-resource guide's own example does the same. You will not memorise this table; you need to know that "the test hangs" and "the check sees the old page" are both waiting problems, and to look here.

## Does this test check anything?

All seven of your tests can pass and still prove very little. A test is evidence only if it would **fail** when the behaviour it names is broken. Green means "nothing I checked is broken"; it says nothing about what was not checked.

The direct way to find out is to break the code on purpose. Make a copy of the code with one deliberate bug, a **mutant**, and run the tests against it. A test that goes red **kills** the mutant; a mutant that survives shows a behaviour no test is watching. This is called mutation testing; tools exist that do it automatically, and doing it by hand on the one rule you care about is already most of the value.

The course's third check does it for the badge. It copies the card's code aside, flips the rule from "below 10" to "above 10", runs only your card spec, and restores the file whatever happens. It passes only if your spec fails against the mutant. On the answer key it printed `✔ your account-card.spec.ts FAILED against the sabotaged component — it really checks the badge rule` and `✔ account-card.ts restored`. (This is why lesson 15 asked you to keep the literal `< 10`: the check looks for it.)

```diagram
{
  "figure": "22.6",
  "caption": "The same spec passes against the real card and fails against the mutant, which is exactly what makes it worth keeping.",
  "look": "Look at the third row, the first one a test can see: a badge on the left, none on the right. A test that never looks for `.badge` sees no difference between the columns.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "what the test sees" },
    { "role": "failure", "label": "check fails" }
  ],
  "left": { "title": "Real card: < 10", "spec": {
    "type": "stack",
    "layers": [
      { "label": "draw balance 5.00", "role": "frontend" },
      { "label": "5 < 10", "sub": "true", "role": "frontend" },
      { "label": ".badge: Low balance", "role": "frontend" },
      { "label": "toMatch(/low balance/i)", "sub": "pass", "role": "frontend" }
    ],
    "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ]
  } },
  "right": { "title": "Mutant: > 10", "spec": {
    "type": "stack",
    "layers": [
      { "label": "draw balance 5.00", "role": "frontend" },
      { "label": "5 > 10", "sub": "false", "role": "frontend" },
      { "label": "no .badge", "role": "failure" },
      { "label": "toMatch(…) gets undefined", "sub": "1 failed", "role": "failure", "accent": true }
    ],
    "arrows": [ { "from": 0, "to": 1 }, { "from": 1, "to": 2 }, { "from": 2, "to": 3 } ]
  } }
}
```

:::keyidea A test that cannot fail is not a test
To learn what a test checks, break the code it describes and watch. If nothing goes red, the alarm is broken, not the code. Every test you accept, yours or an assistant's, should be one you can name a mutant for.
:::

:::worked Four mutants against the answer key
We made four one-line mutants of Ledger and ran the answer key's specs against each. Which test kills which mutant, and with what message?

**Solution.** Each run changed one line and was restored afterwards.

| Mutant | Line changed | Killed by | Message |
|---|---|---|---|
| A | `< 10` → `> 10` in the badge rule | badge test, 5.00 case | `TypeError: .toMatch() expects to receive a string, but got undefined` |
| B | `< 10` → `<= 10` | badge test, 10.00 case | `AssertionError: expected <span …(2)></span> to be null` |
| C | the total adds `Number(balance)` instead of whole cents | total test, 0.10 + 0.20 | `AssertionError: expected 0.30000000000000004 to be 0.3` |
| D | `upsert` always appends | upsert test | `expected [ { id: 1, …(3) }, …(2) ] to have a length of 2 but got 3` |

Every mutant died, each in a different check. Look at B: the 5.00 case cannot see it, because 5 is below 10 under both rules. Only a check exactly at the boundary, 10.00, separates `<` from `<=`. With the 10.00 lines deleted, the answer key's spec reported `Tests 3 passed (3)` against mutant B.
:::

```diagram
{
  "figure": "22.7",
  "caption": "Each mutant is killed by a different check, and the off-by-one mutant only by the case at exactly 10.00.",
  "look": "Look at mutant B: its only incoming arrow comes from the 10.00 case. Delete that one check and B survives while every test stays green.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "build", "label": "your checks" },
    { "role": "failure", "label": "mutants" }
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
"The badge test passes" and "the badge rule is tested" are different claims. A test that draws a 5.00 account and checks only `toContain('$5.00')` passes against the real card and against mutant A alike, because it never looks at the badge. Lesson 20 met the same thing from the other side: its spec stayed green with a broken "accounts must differ" rule, because no test submitted an empty form.
:::

### Reading a test someone else wrote

You now have the questions to ask of any test, and they are the ones to ask of every test an assistant hands you:

1. **What does it check?** Find the `expect` lines. A check on something a user or a neighbour can observe (the page, an output, the request that left, the store) is worth having; `expect(component).toBeTruthy()` only proves the object exists.
2. **Would it fail if the rule were wrong?** Name a one-line mutant (flip a comparison, drop a field, change a URL) and say which check would catch it. If you cannot name one, the test is decoration. When in doubt, make the mutant and run it.
3. **Is the edge covered?** For a rule with a threshold, a case exactly on the threshold.
4. **Does it check what must not change?** After a refusal, the balance must be what it was.
5. **Does it go through the front door?** Typing and submitting, not calling the component's own methods or reading its private signals. A test tied to the inside breaks on every harmless rewrite and passes through real bugs in the wiring between template and class.

:::yourturn Review an assistant's test
You ask an assistant for "a test for DepositForm". It answers:

```ts
describe('DepositForm', () => {
  it('deposits money', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(DepositForm);
    fixture.componentRef.setInput('account', alice);
    await fixture.whenStable();

    const form = fixture.componentInstance as any;
    form.form.setValue({ amount: 25 });
    form.submit();

    expect(fixture.componentInstance).toBeTruthy();
  });
});
```

(a) Predict whether it passes. (b) Predict whether it passes with the one-letter URL bug from the Try it above. (c) List what is wrong with it, using the five questions.
---
(a) It passes: `Tests 1 passed (1)` when we ran it. (b) It still passes: we ran it with `/deposit` in place of `/deposits` and got `Tests 1 passed (1)` again. (c) Question 1: its only check is that the component exists, which was true before the deposit and would be true if the deposit did nothing; it can never fail. Question 2: no mutant of the deposit logic kills it, as (b) showed. Question 4: it never answers the request, so nothing about the receipt or the store is checked, and with no `verify()` in an `afterEach` the unanswered request goes unnoticed. Question 5: it reaches into the component (`as any` switches off TypeScript's checks so that it can call the protected `submit()` and set the form directly), so it would not notice a template whose submit button or input is not wired at all. The answer key's two tests are the repaired version: they type and submit like a user, check the request body, answer with 201 or 400, and check the store and the page.
:::

:::yourturn Write the 400 test
Your deposit-form spec needs the test `shows the ProblemDetail detail when the server answers 400`. Using the `deposit()` helper, write it: deposit 25, answer with a ProblemDetail (lesson 06's standard rejection slip) whose `detail` is `Amount must be positive` and status 400, and check both what Alice sees and what did not change.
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

The second check is the one people forget. A form that showed the error and also credited the account would pass a test that checks only the message.
:::

:::tryit With your assistant: ask for tests, then sabotage them
**Predict first.** Ask your assistant to write tests for lesson 21's `TransactionsPage`. Before running them, pick one rule of the page (for example, "Previous is disabled on page 0") and write down the one-line mutant that breaks it.

**Where to look.** Make the mutant (`this.page() > 0` → `this.page() >= 0` in `hasPrevious`), run only the assistant's file, and see whether anything goes red. If nothing does, show the assistant the mutant and ask for a test that kills it. Then undo the mutant with `git checkout -- apps/ledger-web/src/app/transactions/transactions-page.ts`, and delete the assistant's file unless you want to keep it (the checks do not look at it).
:::

### Harnesses, in one paragraph

The lesson's title names one more tool. A **component harness** is, in the documentation's words, "a class that allows tests to interact with components the way an end user does via a supported API": `await button.click()` instead of finding an element by a CSS selector like `.badge`. "Angular Material provides a test harness for each component in the library", (Angular Material is Google's library of ready-made buttons, menus and tables), so tests of screens built from them do not break when Material changes its internal HTML. Ledger's components are its own and small, and its specs query the page directly. When you meet harnesses in a project, read them as "selectors with names"; the overview in Suggested reading is enough to start. Lesson 18's spec used a relative from the router package, `RouterTestingHarness`: it navigates the test's Angular to an address and hands back the page the router drew, so the spec can check which component an address produced.

## Your task

:::recipe Write three specs that can fail
Work in `practice/`. This lesson's start adds no files: you write three spec files in `apps/ledger-web/src/app/accounts/`, next to the code they test. Each must import `TestBed` from `@angular/core/testing`, contain the `it(…)` titles below **character for character**, have at least one `expect(…)` per test, and skip nothing (`it.skip` and `xit` are rejected).

1. **The card spec.** Create `account-card.spec.ts` with the complete listing from "The model spec: the account card". Its three titles:
   - `renders the owner name and the formatted balance`
   - `shows the low-balance badge when the balance is below 10`
   - `emits selected with the account id when clicked`

2. **The store spec.** Create `accounts-store.spec.ts` with `describe('AccountsStore', …)`, the `beforeEach` from "What to fake and what to keep real", and three test accounts: Alice (id 1, `'100.00'`), Bob (id 2, `'50.00'`), Carol (id 3, `'7.50'`), written like the card spec's `alice`. Then two tests, which call the store's methods and check its signals:
   - `it('computes the total of all balances', …)`: an empty store totals `0`; after `setAccounts([alice, bob])` it totals `150`; with two accounts at `'0.10'` and `'0.20'` it totals exactly `0.3`.
   - `it('upsert replaces an existing account and appends a new one', …)`: after `setAccounts([alice, bob])`, upserting Bob at `'75.00'` leaves 2 accounts with Bob at `'75.00'`; upserting Carol then gives the ids `[1, 2, 3]` and a total of `182.5`.

3. **The deposit-form spec.** Create `deposit-form.spec.ts` from the listing in "The stand-in window: HttpTestingController", and add the two tests in place of the comment: `posts the amount as a money string and updates the store` (shown right after the listing) and `shows the ProblemDetail detail when the server answers 400` (your solution to "Write the 400 test").

4. **Run your three files.** From `practice/`:

   ```bash
   npx nx test ledger-web --include='**/accounts/account-card.spec.ts' --include='**/accounts/accounts-store.spec.ts' --include='**/accounts/deposit-form.spec.ts' --output-style=static
   ```

   This runs only your specs. Expect `Test Files 3 passed (3)` and `Tests 7 passed (7)`.

5. **Sabotage your own card spec.** In `account-card.ts`, change `< 10` to `> 10` and run the card spec alone (`npx nx test ledger-web --include='**/accounts/account-card.spec.ts' --output-style=static`). Expect the badge test to fail with the message of mutant A. Change it back to `< 10`; the check needs the literal.

6. **Check your work.** Press **Check my work**, or run `npm run check -- 22` in the course folder. The checks confirm the files and titles, run every web project's tests, and run the sabotage: your card spec must fail against the flipped threshold.
:::

## Takeaways

1. A component test is a rehearsal of one panel: Vitest runs it, TestBed builds a small Angular around one real component, the fixture sets its inputs and reads the page it drew, and in a zoneless app nothing is drawn until you `await fixture.whenStable()`.
2. Fake only what lies outside the code under test, and keep your own code real: for HTTP that means `provideHttpClientTesting()` and `HttpTestingController`, which let the test read every request and write every reply, with `verify()` catching the ones left open.
3. A test counts only if a deliberate bug makes it fail. Check what a user or a neighbour can observe, include the boundary case and what must not change, and review every test, yours or an assistant's, by naming the mutant it would kill.

## Suggested reading

- [Angular — Testing overview](https://angular.dev/guide/testing): Vitest and jsdom as the defaults, and which files count as specs.
- [Angular — Basics of testing components](https://angular.dev/guide/testing/components-basics): TestBed, the fixture, and `whenStable()` for the first drawing.
- [Angular — Component testing scenarios](https://angular.dev/guide/testing/components-scenarios): setting inputs, outputs and DOM events, and the advice to use test doubles sparingly.
- [Angular — Testing HTTP requests](https://angular.dev/guide/http/testing): provider order, `expectOne`, `flush`, `verify`; the page to keep open while writing HTTP tests.
- [Angular — Zoneless](https://angular.dev/guide/zoneless): its testing section, and why `detectChanges()` is discouraged.
- [Angular — Testing services](https://angular.dev/guide/testing/services) and [Testing utility APIs](https://angular.dev/guide/testing/utility-apis): reference pages for `TestBed.inject` and every fixture method; lookup, not reading.
- [Angular — Component harnesses overview](https://angular.dev/guide/testing/component-harnesses-overview): what a harness is and when it beats CSS selectors.
