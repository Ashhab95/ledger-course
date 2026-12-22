---
id: "19"
slug: "19-reactive-forms-deposit"
title: "Reactive forms: the deposit form"
phase: 3
minutes: 90
format: 3
concepts:
  - { name: "Angular — Forms overview", url: "https://angular.dev/guide/forms" }
  - { name: "Angular — Reactive forms", url: "https://angular.dev/guide/forms/reactive-forms" }
  - { name: "Angular — Typed forms", url: "https://angular.dev/guide/forms/typed-forms" }
  - { name: "Angular — Validating form input", url: "https://angular.dev/guide/forms/form-validation" }
  - { name: "Angular — HTTP: making requests", url: "https://angular.dev/guide/http/making-requests" }
files:
  - "apps/ledger-web/src/app/transactions/transaction.ts"
  - "apps/ledger-web/src/app/shared/problem-detail.ts"
  - "apps/ledger-web/src/app/accounts/accounts-api.ts"
  - "apps/ledger-web/src/app/accounts/deposit-form.ts"
  - "apps/ledger-web/src/app/accounts/deposit-form.html"
  - "apps/ledger-web/src/app/accounts/deposit-form.css"
  - "apps/ledger-web/src/app/accounts/account-detail-page.ts"
  - "apps/ledger-web/src/app/accounts/account-detail-page.html"
prereqs: ["18", "17", "11", "06"]
figures: 7
deferred:
  - { what: "Signal Forms, Angular's newer form API, and why the course shows two", where: "lesson 20" }
  - { what: "a refusal from the bank's rules (422, insufficient funds) shown on a form", where: "lesson 20" }
  - { what: "how the course spec drives the form: TestBed, fake HTTP replies, dispatching DOM events", where: "lesson 22" }
  - { what: "hand-copied response types such as `Transaction`, replaced by types generated from the contract", where: "lesson 26" }
  - { what: "whether Alice may deposit into this account at all (ownership)", where: "lesson 31" }
---

After lesson 18, Ledger's frontend can show the bank but cannot change it. The accounts page lists Alice's and Bob's accounts, and Alice's own page shows her account with its balance of 100.00, but nothing on any page can send a request that moves money. The server has accepted deposits since lesson 50 (`POST /api/accounts/1/deposits` with an amount), and lesson 06 taught it to refuse a bad one on a standard rejection slip. This lesson adds the first slip Alice can fill in on the counter: a deposit form under her balance. After it, Alice types 25, presses Deposit, and the page shows 125.00 without asking the server for the account again; and when the server refuses, its own sentence appears in red under the form. That one deposit of 25.00 into Alice's account is the example the whole lesson follows.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "angular",
  "builtThrough": "19",
  "figure": "19.1",
  "caption": "The deposit form lives at the top of the click path, in the Angular app, and is the first part of the frontend that sends something down the path instead of only reading.",
  "look": "Look at how far a deposit travels once the form sends it: through every box below the crimson one. The form is the start of the trip, and it is not where the trip is decided."
}
```

Figure 19.1 is lesson 00's path of one click, with the Angular app in crimson. Lessons 15 to 18 built that box as a reader: components that draw accounts, a store that holds them, an accounts desk that fetches them, and signs that send each address to its page. Today the box gets its first slip to fill in, and the lesson's main question is what that slip may decide on its own and what it must leave to the boxes below it.

## What a form is, before any Angular

Go back to the counter of the bank branch. On it are printed slips. Alice takes a deposit slip, writes 25 in the amount box, and pushes it through the window. Behind the glass, the window clerk checks the slip is filled in properly (lesson 06), and the officer applies the bank's rules and changes the balance (lessons 11 and 12).

Now imagine the slip itself could glance at what Alice writes. While she writes, it knows three kinds of thing. It knows what is written in each box. It knows whether that is acceptable: an amount of 0 is not, an amount of 25 is. And it knows how far Alice has got: whether she has written in a box at all, and whether she has finished with it and moved on. A slip that knows these things can do two useful favours. It can grey out the Deposit button while the amount is unacceptable, and it can print a polite note under a box, at the right moment, saying what is wrong.

That is all a form is in Angular. A **form model** is an object in your component's TypeScript class that holds the slip's contents and that state, and that re-checks the contents every time they change. The `<input>` box on the screen is only the place where Alice writes; the model is where the slip's facts live and where every decision about it is taken.

| What the slip knows | Angular's name | For the deposit, right after the page loads |
|---|---|---|
| what is written | the **value** | `0` |
| whether it is acceptable | **valid** or **invalid**, plus the list of **errors** | invalid: 0 is below 0.01 |
| whether Alice has changed it | **dirty** (changed) or **pristine** (not yet) | pristine |
| whether Alice has been in the box and left it | **touched** or **untouched** | untouched |

If you have used Django forms or WTForms in Python, this is the same object: Django's `form.is_valid()` and `form.errors` are the second row. The difference is timing. A Django form is checked once, on the server, when the slip arrives. An Angular form lives in the browser and re-checks itself on every keystroke, which is what lets it grey out a button while Alice is still typing.

:::keyidea The form is a model of the slip
A form model is an object in the component class that holds what is written on the slip and what state it is in: its value, whether it is valid and why not, and whether the person has touched it. The input on the screen only shows and edits that model; every decision about the slip is taken in the class.
:::

## Reactive forms: the slip built from objects

Angular offers more than one way to build that model, and the code differs between them while the idea does not. This lesson uses **reactive forms**, the form API that most existing Angular code uses. (Angular has an older, lighter style called template-driven forms, recognisable by `[(ngModel)]` in HTML, and a newer one called Signal Forms, which lesson 20 uses for the transfer form and compares with this one.)

A reactive form is built from two kinds of object. A **`FormControl`** is one box of the slip: it holds one value and that value's state.

A **`FormGroup`** is the slip: a named set of controls, valid only when every control in it is valid. The deposit slip has one box, so its group holds one control, called amount.

The rules come as **validators**: small functions that look at a control's value and answer either "fine" or "here is what is wrong". What you own is where they sit: on the control, in the class.

Angular ships the common ones ready-made. The deposit needs `Validators.required` (something must be written) and `Validators.min(0.01)` (the number must be at least 0.01). Their names are lookup: you will find them in the docs or ask for them when you need them.

Here is the deposit's one box on its own, with no page at all. The values in the comments were printed by a throwaway test against Angular 22:

```ts
const amount = new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0.01)] });
amount.valid;    // false
amount.errors;   // { min: { min: 0.01, actual: 0 } }   ← one entry per rule that failed, named after the rule
amount.setValue(25);
amount.valid;    // true, and errors is null
amount.reset();
amount.value;    // 0, the starting value
```

Read it as a story. The box is created holding 0, and its rules run at once: `min` fails, so the control is invalid and its errors say which rule failed and why. Writing 25 into it makes the rules run again, and now both pass. Nothing in those five lines touches a page, which is the point: the rule "at least 0.01" is decided in plain TypeScript, where a test can check it without drawing anything.

The `nonNullable: true` in that line is a detail you will see again in a moment. It says what resetting the box puts back: the starting value, 0, instead of null, JavaScript's "empty". Without it, Angular's types warn you, correctly, that the amount might be `null` whenever you read it. Treat it as lookup; the course's check asks for it.

Figure 19.2 shows the whole component as two halves joined by bindings.

```diagram
{
  "figure": "19.2",
  "caption": "The form model sits in the class, where the rules run; the template only connects HTML elements to parts of the model.",
  "look": "Look at where the Validators box is: in the class, next to the control it guards. The template side has no rules at all, which is why the course can test the form's rules without looking at a single pixel.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular (class and template)" },
    { "box": "accent", "label": "the box Alice writes in" }
  ],
  "groups": [
    { "label": "deposit-form.ts · the class", "nodes": ["fg", "amount", "val"] },
    { "label": "deposit-form.html · the view", "nodes": ["ftag", "inp", "btn"] }
  ],
  "nodes": [
    { "id": "fg", "label": "form", "sub": "FormGroup · the slip", "mono": true, "role": "frontend", "x": 10, "y": 30, "w": 196, "h": 44 },
    { "id": "amount", "label": "amount", "sub": "FormControl · value 25", "mono": true, "role": "frontend", "accent": true, "x": 10, "y": 120, "w": 196, "h": 44 },
    { "id": "val", "label": "Validators", "sub": "required · min(0.01)", "mono": true, "role": "frontend", "x": 10, "y": 210, "w": 196, "h": 44 },
    { "id": "ftag", "label": "<form>", "sub": "bound to the group", "mono": true, "role": "frontend", "x": 264, "y": 30, "w": 216, "h": 44 },
    { "id": "inp", "label": "<input>", "sub": "bound to amount", "mono": true, "role": "frontend", "x": 264, "y": 120, "w": 216, "h": 44 },
    { "id": "btn", "label": "<button>", "sub": "greyed out while invalid", "mono": true, "role": "frontend", "x": 264, "y": 210, "w": 216, "h": 44 }
  ],
  "edges": [
    { "from": "ftag", "to": "fg", "label": "binds" },
    { "from": "inp", "to": "amount", "label": "value", "dir": "both" },
    { "from": "fg", "to": "amount", "label": "contains" },
    { "from": "val", "to": "amount", "label": "run on change" }
  ]
}
```

The two-way arrow is the only busy one. When Alice types, the input sends each change to the control, turned from text into a number; when the code sets the control, the input shows the new value. Angular does that conversion for you, so you never read the input's text yourself.

## Connecting the model to the page

Here is the real component, `DepositForm`. It is a component in the sense of lesson 15: a class plus a template, placed on a page by its selector. Read the class first for its shape, not line by line.

```ts apps/ledger-web/src/app/accounts/deposit-form.ts
import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MoneyPipe } from '../shared/money-pipe';
import { problemMessage } from '../shared/problem-detail';
import { Transaction } from '../transactions/transaction';
import { Account } from './account';
import { AccountsApi } from './accounts-api';
import { AccountsStore } from './accounts-store';

@Component({
  selector: 'ledger-deposit-form',
  imports: [ReactiveFormsModule, MoneyPipe],
  templateUrl: './deposit-form.html',
  styleUrl: './deposit-form.css',
})
export class DepositForm {
  /** The account to credit. */
  readonly account = input.required<Account>();

  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AccountsApi);
  private readonly store = inject(AccountsStore);

  /**
   * A typed form: `amount` is a FormControl<number>. `nonNullable` means reset() goes back to 0, never null.
   * (An emptied <input type="number"> still yields null at runtime — that is what Validators.required catches.)
   */
  protected readonly form = this.fb.nonNullable.group({
    amount: [0, [Validators.required, Validators.min(0.01)]],
  });

  protected readonly pending = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly lastDeposit = signal<Transaction | null>(null);

  protected submit(): void {
    if (this.form.invalid || this.pending()) {
      this.form.markAllAsTouched(); // make the field error visible even if the user never focused the input
      return;
    }
    const amount = this.form.getRawValue().amount.toFixed(2); // number in the form, money STRING on the wire
    this.pending.set(true);
    this.error.set(null);
    this.api.deposit(this.account().id, amount).subscribe({
      next: (transaction) => {
        // The response carries the new balance; update the shared store so every page re-renders.
        this.store.upsert({ ...this.account(), balance: transaction.balanceAfter });
        this.lastDeposit.set(transaction);
        this.form.reset();
        this.pending.set(false);
      },
      error: (err: unknown) => {
        this.error.set(problemMessage(err, 'The deposit could not be completed.'));
        this.pending.set(false);
      },
    });
  }
}
```

The class has four parts, and you have met the tools of three of them already.

| Part | Lines | What it is |
|---|---|---|
| What it is given | `account = input.required<Account>()` | an input (lesson 15): the detail page hands the form the account to credit, so the form never has to work out which account it is on |
| Who it works with | the three `inject(…)` lines | colleagues handed over by Angular (lesson 16): `FormBuilder`, a small factory for building groups; `AccountsApi`, lesson 17's accounts desk, the one place that knows account addresses and sends their requests; `AccountsStore`, lesson 16's shared store of accounts |
| The slip | `form = this.fb.nonNullable.group({ amount: [0, [...]] })` | the form model: a group with one control called amount, starting at 0, with the two validators; the same control as the five-line example, written in a shorthand whose spelling is lookup |
| The memory of the last trip | `pending`, `error`, `lastDeposit` | signals (lesson 16): whether a request is under way, the server's sentence if it refused, and the receipt of the last deposit |

Above the class, the decorator's imports list names what the template uses (lesson 15): `ReactiveFormsModule` brings the form attributes you are about to see, and the pipe brings the money formatting.

The three in the last row are signals and not plain fields for a reason lesson 16 gave: Ledger's Angular app repaints when a signal it read changes, and a plain field could change without the page noticing.

`submit()` is the method the form calls when Alice presses Deposit, and it is the rest of this lesson: when to complain, what to send, and what to do with each kind of reply.

Two symbols in it and in the template below are JavaScript's spelling of Python's words: `||` is or, and `&&` is and.

Now the template. Every attribute on it connects one piece of HTML to one piece of the model or the class. The exact attribute names are reactive-forms vocabulary you can look up; the table after the listing says what each line is for, and the course's check looks for those names.

```html apps/ledger-web/src/app/accounts/deposit-form.html
<form class="deposit" [formGroup]="form" (ngSubmit)="submit()" novalidate>
  <h2>Make a deposit</h2>
  <div class="row">
    <label for="deposit-amount">Amount</label>
    <input id="deposit-amount" type="number" step="0.01" min="0.01" formControlName="amount" />
    <button type="submit" [disabled]="form.invalid || pending()">
      @if (pending()) {
        Depositing…
      } @else {
        Deposit
      }
    </button>
  </div>

  @if (form.controls.amount.touched && form.controls.amount.invalid) {
    <p class="field-error">Enter an amount of at least 0.01.</p>
  }
  @if (error(); as message) {
    <p class="error" role="alert">{{ message }}</p>
  }
  @if (lastDeposit(); as transaction) {
    <p class="success">Deposited {{ transaction.amount | money }} — new balance {{ transaction.balanceAfter | money }}.</p>
  }
</form>
```

Read it from the top, one sentence per line that matters:

| Line | What it does |
|---|---|
| `<form [formGroup]="form" (ngSubmit)="submit()" novalidate>` | ties this HTML form to the class's `form` group, and calls `submit()` when the form is submitted (button or Enter key) |
| `<input … formControlName="amount">` | ties this box to the control named `amount` inside the group |
| `<button … [disabled]="form.invalid \|\| pending()">` | greys the button out while the slip is invalid or a request is under way |
| `@if (… touched && … invalid)` | prints the polite note under the box, but only at the right moment (next section) |
| `@if (error(); as message)` | prints the server's sentence when there is one; `as message` gives the value a short name inside the block |
| `@if (lastDeposit(); as transaction)` | prints the receipt after a deposit, through lesson 16's `money` pipe |

Two attributes are about the browser's own checks. `novalidate` switches off the browser's built-in validation bubbles, so Angular's model is the only thing that judges the slip (Angular adds it to every form anyway; writing it makes the intent visible). The `min="0.01"` on the input is a hint for the browser's number box, and Angular also reads it as a second copy of the min rule; the rule that counts for the course's check is `Validators.min(0.01)` in the class.

Finally the form needs a home. It goes on lesson 18's detail page, below the facts about the account. The page imports `DepositForm` (adds it to its `imports` list) and places it inside the block that runs only once the account is known:

```html apps/ledger-web/src/app/accounts/account-detail-page.html (inside @if (account(); as account), after </dl>)
  <ledger-deposit-form [account]="account" />
```

The `[account]="account"` hands the form the account the page is already showing, the one it reads from the store.

## When to speak: invalid is not the same as shown

The form now knows when 0 is wrong. The next question is when to say so. If the page showed the red note whenever the slip was invalid, Alice would be greeted by "Enter an amount of at least 0.01" before she had typed anything, because the slip starts at 0 and 0 already breaks the rule. A good clerk does not scold you for a blank slip the moment you pick it up. They wait until you have filled in the box and moved on, or until you try to hand the slip in.

That is what **touched** is for. A control becomes touched when Alice has been in the box and left it: the browser fires a **blur** event when focus leaves an element (she presses Tab or clicks elsewhere), and Angular sets the flag.

Dirty is the other flag from the table at the top of the lesson: it turns on at the first change to the value. Validity, meanwhile, is recomputed after every change regardless. The template shows the note only where two facts overlap: the control is invalid and touched.

:::worked Five events on a fresh form
Alice opens `/accounts/1`, types `2`, then `5`, presses Tab, clears the box, and presses Enter. What is the control's state after each event, and when does the red note appear?

**Solution.** Validators run on every change; touched changes only on blur.

| Event | value | status | dirty | touched | button | red note |
|---|---|---|---|---|---|---|
| page loads | `0` | invalid (min) | no | no | greyed | hidden |
| type `2` | `2` | valid | yes | no | enabled | hidden |
| type `5` | `25` | valid | yes | no | enabled | hidden |
| Tab (blur) | `25` | valid | yes | **yes** | enabled | hidden |
| clear the box | `null` | invalid (required) | yes | yes | greyed | **shown** |
| Enter | `null` | invalid | yes | yes | greyed | shown; nothing sent (a greyed-out submit button means the browser does not submit on Enter) |

A throwaway test printed the errors at the two invalid moments: `{"min":{"min":0.01,"actual":0}}` on load and `{"required":true}` once the box was empty. An emptied number box gives `null`, which is the case `Validators.required` exists for. Look at the Tab row: nothing about the slip's validity changed, only the flag that decides whether to speak.
:::

```diagram
{
  "figure": "19.3",
  "caption": "The red note appears only where invalid and touched overlap, not the moment the slip is invalid.",
  "look": "Look at the stretch before \"type 2\": the slip is already invalid (0 is below 0.01) and the note row is empty, because the box is untouched. The note switches on only after \"clear\", when the box is both invalid and touched.",
  "type": "timeline",
  "width": 520,
  "legend": [
    { "role": "failure", "label": "invalid / note shown" },
    { "role": "frontend", "label": "value set / flag on" },
    { "role": "neutral", "label": "initial state" }
  ],
  "rows": [
    { "label": "value", "segments": [
      { "from": 0, "to": 2, "label": "0", "role": "neutral" },
      { "from": 2, "to": 3, "label": "2", "role": "frontend" },
      { "from": 3, "to": 5, "label": "25", "role": "frontend" },
      { "from": 5, "to": 7, "label": "null", "role": "frontend" } ] },
    { "label": "status", "segments": [
      { "from": 0, "to": 2, "label": "INVALID", "role": "failure" },
      { "from": 2, "to": 5, "label": "VALID", "role": "frontend" },
      { "from": 5, "to": 7, "label": "INVALID", "role": "failure" } ] },
    { "label": "dirty", "segments": [
      { "from": 0, "to": 2, "label": "pristine", "role": "neutral" },
      { "from": 2, "to": 7, "label": "dirty", "role": "frontend" } ] },
    { "label": "touched", "segments": [
      { "from": 0, "to": 4, "label": "untouched", "role": "neutral" },
      { "from": 4, "to": 7, "label": "touched", "role": "frontend" } ] },
    { "label": ".field-error", "mono": true, "segments": [
      { "from": 5, "to": 7, "label": "shown", "role": "failure", "accent": true } ] }
  ],
  "ticks": [ { "t": 0, "label": "load" }, { "t": 2, "label": "type 2" }, { "t": 3, "label": "type 5" }, { "t": 4, "label": "Tab" }, { "t": 5, "label": "clear" } ],
  "axis": "events →"
}
```

One case is left: `submit()` being called while the slip is invalid and nobody has touched the box. From the page itself that is hard to do, because the button is greyed out and a browser does not submit a form by the Enter key when its submit button is disabled. But the button is not the only way in (see the trap below; the course's own test does exactly this). The first lines of `submit()` cover it: if the form is invalid, `markAllAsTouched()` sets every control's touched flag, so the note appears, and the method returns before sending anything. Trying to hand in the slip counts as being finished with it.

:::trap A greyed-out button is not a guard
Greying out stops one button and nothing else. A submit can come from elsewhere: a script on the page, a second button someone adds later, a test; the course's own test fires the form's submit event directly, without the button. So `submit()` checks the form's validity itself before doing anything. The button is a courtesy to Alice; the check in the class is the rule the frontend actually keeps. (The pending half of that check stops a second deposit leaving while the first is still on its way.)
:::

:::yourturn Who makes the note appear?
In `deposit-form.ts`, delete the line `this.form.markAllAsTouched();` and run the lesson's test (step 6 of the task). Before you run it, predict: is a request sent when the empty slip is submitted, and does the red note appear? Put the line back afterwards.
---
No request is sent: the guard still returns early. But one test fails. When we ran it:

```terminal
 FAIL  ledger-web … > DepositForm (lesson 19) > does not call the API when the form is invalid
AssertionError: expected null not to be null
      Tests  1 failed | 3 passed (4)
```

After checking that nothing was sent, the test looks for the red note and finds nothing, because the control is invalid but untouched, and the template only speaks when both are true. The guard prevents the wrong request; `markAllAsTouched()` is what explains the refusal to Alice.
:::

## Courtesy at the counter, rules behind the glass

The form now refuses 0 by itself. It is tempting to conclude that the deposit rules are enforced. They are not, and this section is the reason the lesson exists.

Lesson 00 made the point with the branch: Alice controls the counter. The Angular app runs in her browser, on her computer. She can open the browser's developer tools and edit the page, or skip the page and push her own slip through the window with a tool such as `curl` (lesson 01). Every check that runs in the browser is a check she can step around. So the form's validators are a **courtesy**: they save Alice a wasted trip to the window and tell her at once what to fix, and they decide nothing.

The binding checks are behind the glass, and you built both of them. Lesson 06 gave the window clerk Bean Validation: the `DepositRequest` record from lesson 50 carries a minimum of 0.01 on its amount, and a slip that breaks it is handed back with status 400 before the officer ever sees it. Lessons 11 and 12 gave the officer the bank's rules, the ones that need the ledger book: does this account exist, has the sender enough money. Those come back as 404 or 422. Figure 19.4 puts the three gates on one line.

```diagram
{
  "figure": "19.4",
  "caption": "A deposit passes three gates, and only the two behind the glass are binding, because the first one runs on Alice's own computer and can be skipped.",
  "look": "Look at the crimson arrow from curl: it reaches the window without passing the form's checks at all. That arrow is why the clerk repeats the form's rule, and why the form's rule can only ever be a courtesy.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "the counter: Alice's browser" },
    { "role": "backend", "label": "behind the glass" },
    { "role": "failure", "label": "a refusal" },
    { "line": "accent", "label": "the way around the counter" }
  ],
  "nodes": [
    { "id": "form", "label": "Deposit form", "sub": "required · min(0.01)", "role": "frontend", "x": 0, "y": 0, "w": 130, "h": 46 },
    { "id": "curl", "label": "curl or edited page", "sub": "Alice's own slip", "role": "frontend", "x": 0, "y": 130, "w": 130, "h": 46 },
    { "id": "clerk", "label": "Clerk: controller", "sub": "@DecimalMin(0.01)", "role": "backend", "x": 215, "y": 65, "w": 125, "h": 46 },
    { "id": "officer", "label": "Officer: service", "sub": "account exists?", "role": "backend", "x": 415, "y": 65, "w": 105, "h": 46 },
    { "id": "r400", "label": "400 rejection slip", "role": "failure", "x": 215, "y": 180, "w": 125, "h": 36 },
    { "id": "r404", "label": "404 rejection slip", "role": "failure", "x": 395, "y": 180, "w": 125, "h": 36 }
  ],
  "edges": [
    { "from": "form", "to": "clerk", "label": "if valid" },
    { "from": "curl", "to": "clerk", "label": "anything", "style": "accent" },
    { "from": "clerk", "to": "officer", "label": "passes" },
    { "from": "clerk", "to": "r400", "label": "too small" },
    { "from": "officer", "to": "r404", "label": "no such account" }
  ]
}
```

You can watch the clerk do its job without the form. With the server running, we sent Alice's account a deposit of 0.00 directly, the slip the form would never let through:

```terminal
$ curl -s -X POST localhost:8080/api/accounts/1/deposits -H 'Content-Type: application/json' -d '{"amount":"0.00"}'
{"detail":"One or more fields are invalid.","instance":"/api/accounts/1/deposits","status":400,"title":"Validation failed","type":"https://ledger.dev/problems/validation-failed","errors":[{"field":"amount","message":"amount must be at least 0.01"}]}
```

That is lesson 06's rejection slip, refusing a slip that never went near the counter. The rule "at least 0.01" now lives in two places: once in the form, so Alice hears about it as she types, and once at the window, where it is binding. The duplication is deliberate. The two copies do different jobs.

Why have the courtesy at all, then? Because a trip to the window costs something. Alice waits for the network, the server does work, and the answer comes back as a sentence after the fact instead of a greyed-out button while she types. The courtesy makes the honest case fast. The binding check makes the dishonest or broken case safe.

:::keyidea The counter is polite; the window decides
Checks in the browser run on the customer's computer, so they are a courtesy: they give fast feedback and refuse nothing that matters. Every rule that must hold is checked again behind the glass, by the clerk (the shape of the slip, 400) or the officer (the bank's rules, 404 or 422), and the form must be ready to show those refusals too.
:::

:::yourturn Which gate says no?
For each deposit attempt, say which gate refuses it (the form, the clerk, the officer) or that it succeeds, and what Alice sees.

(a) In the form on `/accounts/1`, Alice clears the box and presses Enter.
(b) With `curl`, a deposit of `{"amount":"-5.00"}` into account 1.
(c) With `curl`, a deposit of `{"amount":"25.00"}` into account 99, which does not exist.
(d) In the form, Alice deposits 25 while the server is stopped.
---
(a) The form. The control is invalid (`required`), `submit()` marks it touched and returns, so the red note appears and nothing is sent.

(b) The clerk. The form never saw this slip. Bean Validation on `DepositRequest` refuses −5.00 with a 400 problem whose `errors` entry says `amount must be at least 0.01`.

(c) The officer. The slip is well formed, so the clerk passes it on; the service looks for account 99, finds nothing and throws, and lesson 06's handler answers 404. Only the gate that can read the ledger book could know this.

(d) None of the bank's gates: the request never reaches the window. The development server's forwarding desk (lesson 17) answers 502 with a plain-text body, the form's `error` callback runs, and Alice sees the fallback sentence "The deposit could not be completed." The last section of this lesson shows why it is the fallback and not the server's words.
:::

## Sending the slip: a number on the slip, a string on the wire

The form refuses 0 and accepts 25. Next, what leaves the browser. Two small pieces arrive first: a type for the reply, and one new method on lesson 17's accounts desk.

The server answers a deposit with the new ledger line, lesson 50's `TransactionResponse`. The frontend describes that shape in TypeScript, copied by hand for now (lesson 26 replaces such copies with types generated from the contract):

```ts apps/ledger-web/src/app/transactions/transaction.ts
/** One ledger entry as the API returns it (`TransactionResponse`). Money fields are strings. */
export interface Transaction {
  id: number;
  accountId: number;
  type: 'DEPOSIT' | 'TRANSFER_IN' | 'TRANSFER_OUT';
  amount: string;
  balanceAfter: string;
  occurredAt: string;
  reference: string;
}
```

The type line lists the only three strings that field may hold; anything else is a compile error. Lesson 17's `AccountsApi`, the one place in the frontend that knows account URLs, gains one method next to the three it has:

```ts apps/ledger-web/src/app/accounts/accounts-api.ts (the new method; also import Transaction at the top)
import { Transaction } from '../transactions/transaction';
// …
  /** `amount` is already a money string ("25.00"): the caller formats, the wire never sees a float. */
  deposit(id: number, amount: string): Observable<Transaction> {
    return this.http.post<Transaction>(`${this.base}/${id}/deposits`, { amount });
  }
```

It is the same shape as the method that opens an account in lesson 17: a POST to a URL, a body, and an Observable that delivers the typed reply when someone subscribes. The body `{ amount }` is TypeScript shorthand for an object with one field called amount holding the variable amount.

The interesting word is `string`. Inside the form the amount is a number: that is what the number box produces and what the min rule compares. On the wire it must be a string with exactly two decimals, "25.00", because lesson 50 made money a JSON string.

The reason is the one lesson 50 gave for the server: a JavaScript number is a binary floating-point number, and most decimal amounts cannot be stored in one exactly. In Node 24, asking for 1.005 with two decimals gives "1.00", because the number stored for 1.005 is a hair below it. A two-decimal string says exactly which amount Alice meant, and Jackson turns it into a `BigDecimal` on the other side.

So the amount changes form exactly once, at the edge, in `submit()`. There, `getRawValue()` reads the whole slip as a plain object, { amount: 25 }, and `toFixed(2)` writes the number with two decimals, "25.00". Because the new method declares its amount as a string, passing it a number by mistake is a compile error.

```diagram
{
  "figure": "19.5",
  "caption": "The deposit is a number until submit(), a string from AccountsApi to the server, and a BigDecimal only behind the glass.",
  "look": "Look at the crimson message: it is the only moment the amount is on the network, and it is a string there. The dashed replies coming back carry the new balance, which is all the page needs.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "Spring Boot" },
    { "role": "infra", "label": "database" },
    { "line": "accent", "label": "on the wire" },
    { "line": "dashed", "label": "reply" }
  ],
  "actors": [
    { "id": "form", "label": "DepositForm", "sub": "amount 25", "role": "frontend", "mono": true },
    { "id": "api", "label": "AccountsApi", "sub": "HttpClient.post", "role": "frontend", "mono": true },
    { "id": "dev", "label": "dev server", "sub": ":4200 proxy", "role": "build" },
    { "id": "ctl", "label": "Controller", "sub": "and service", "role": "backend" },
    { "id": "db", "label": "H2", "sub": "balance", "role": "infra" }
  ],
  "messages": [
    { "from": "form", "to": "form", "label": "toFixed(2)", "mono": true },
    { "from": "form", "to": "api", "label": "'25.00'", "mono": true },
    { "from": "api", "to": "dev", "label": "{\"amount\":\"25.00\"}", "mono": true, "style": "accent" },
    { "from": "dev", "to": "ctl", "label": "forwarded", "style": "muted" },
    { "from": "ctl", "to": "db", "label": "BigDecimal 25.00", "mono": true },
    { "from": "ctl", "to": "dev", "label": "201", "mono": true, "style": "dashed" },
    { "from": "dev", "to": "api", "label": "201 · '125.00'", "mono": true, "style": "dashed" },
    { "from": "api", "to": "form", "label": "next(transaction)", "mono": true, "style": "dashed" }
  ],
  "notes": [ { "over": ["ctl", "db"], "after": 4, "text": "100.00 → 125.00" } ]
}
```

:::worked What 25 becomes on the way to the bank
Alice types `25` and presses Deposit. Follow the amount through every form it takes until the new balance is on screen.

**Solution.** Each row is a different program, or a different part of one, holding the value.

| Where | Holds | As |
|---|---|---|
| the number box | `"25"` | text on the page |
| the `amount` control | `25` | a `number` |
| `submit()` | `"25.00"` | a `string`, from `toFixed(2)` |
| the request body | `{"amount":"25.00"}` | JSON |
| `DepositRequest` in Spring | `25.00` | a `BigDecimal` |
| the response | `"balanceAfter":"125.00"` | a JSON string |
| `AccountsStore` | `{ id: 1, …, balance: '125.00' }` | an `Account` |

We sent the same body with `curl` to a running server and got `201` with `{"id":2,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"150.00",…,"reference":"DEP-B8FCEA48"}` (150.00 because an earlier deposit had already run). The server also accepted `{"amount":25}`, a bare number: Jackson can read either into a `BigDecimal`. The string is Ledger's rule for money on the wire, not a limit of Spring, which is why the course's test checks for it.
:::

:::yourturn Why not String()?
(a) In `submit()`, replace the `toFixed(2)` call with `String(…)` around the amount, and run the lesson's test. Predict which test fails. (b) What do the two give for 25.5? (c) The server accepts what (a) sends. Why is the test right to fail anyway? Put `toFixed(2)` back.
---
(a) The test that checks the request body. When we ran it:

```terminal
 FAIL  ledger-web … > DepositForm (lesson 19) > POSTs the amount as a money string and updates the store from balanceAfter
AssertionError: expected { amount: '25' } to deeply equal { amount: '25.00' }
```

(b) "25.50" and "25.5". Only the first has the two decimals Ledger promises.

(c) The test is the frontend's half of the agreement "money is a two-decimal string" (lesson 50; lesson 23 writes it into the contract). That today's server is lenient does not make "25" a valid amount; a stricter server, or another program reading these requests, would be entitled to refuse it.
:::

### After the 201: tell the store, not the page

When the server answers 201, the reply carries the new balance in `balanceAfter`. The `next` callback (lesson 17: the callback that receives an Observable's value) does four things with it: it writes the account with its new balance into the shared store, keeps the receipt for the green line, resets the slip to 0, and clears `pending`.

The first of those is the one that moves the balance on screen. Lesson 18's detail page does not keep its own copy of Alice's account; it reads it from `AccountsStore` through a `computed` (lesson 16). So the form does not need to know the page exists.

It calls the store's `upsert` with a new account object: every field of the old account copied over (the three dots in the listing spread the old object's fields), with the balance replaced by the reply's balanceAfter. The store's signal changes, the page's computed value re-derives, and the page repaints. No second request for the account is needed: the server has just said what the balance is.

```diagram
{
  "figure": "19.6",
  "caption": "After the 201, the form writes the new balance into the shared store, and the page repaints from the store without asking the server again.",
  "look": "Look at the dashed AccountsApi.get box in (b): it is never called. The only change between the panels is the crimson upsert arrow and the balance it carries.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "box": "dashed", "label": "not called" },
    { "line": "dashed", "label": "does not happen" },
    { "line": "accent", "label": "the one change" }
  ],
  "panels": [
    { "title": "(a) before the deposit", "spec": { "type": "boxes",
      "nodes": [
        { "id": "form", "label": "DepositForm", "sub": "amount 25", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 120, "h": 44 },
        { "id": "store", "label": "AccountsStore", "sub": "Alice · '100.00'", "role": "frontend", "mono": true, "x": 195, "y": 0, "w": 130, "h": 44 },
        { "id": "page", "label": "AccountDetailPage", "sub": "Balance $100.00", "role": "frontend", "mono": true, "x": 390, "y": 0, "w": 130, "h": 44 }
      ],
      "edges": [ { "from": "store", "to": "page", "label": "reads" } ] } },
    { "title": "(b) after 201 with balanceAfter '125.00'", "spec": { "type": "boxes",
      "nodes": [
        { "id": "form", "label": "DepositForm", "sub": "reset() → 0", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 120, "h": 44 },
        { "id": "store", "label": "AccountsStore", "sub": "Alice · '125.00'", "role": "frontend", "mono": true, "x": 195, "y": 0, "w": 130, "h": 44 },
        { "id": "page", "label": "AccountDetailPage", "sub": "Balance $125.00", "role": "frontend", "mono": true, "x": 390, "y": 0, "w": 130, "h": 44 },
        { "id": "get", "label": "AccountsApi.get(1)", "role": "frontend", "mono": true, "dashed": true, "x": 380, "y": 104, "w": 140, "h": 36 }
      ],
      "edges": [
        { "from": "form", "to": "store", "label": "upsert", "mono": true, "style": "accent" },
        { "from": "store", "to": "page", "label": "reads" },
        { "from": "page", "to": "get", "label": "no second GET", "style": "dashed" }
      ] } }
  ]
}
```

:::yourturn The balance that did not move
Delete the `this.store.upsert(…)` line and run the lesson's test. (a) What does it report? (b) On the running app, what would Alice see after a successful deposit, and what would make the right balance appear? Put the line back.
---
(a) One failure, in the money-string test: "AssertionError: expected '100.00' to be '125.00'". The request was right; the store was never told.

(b) The green line "Deposited $25.00 — new balance $125.00." (it reads `lastDeposit`), and just above it the old Balance, $100.00, because the page reads the store. Reloading the page fetches the account again (lesson 18) and shows $125.00. Two numbers on one screen that disagree is exactly the bug a single shared store exists to prevent.
:::

## When the bank says no: the rejection slip comes back to the counter

Lesson 06 ended with a promise: the server's standard rejection slip, with its list of what is wrong field by field, would one day be shown in the Angular form. This is that day. When the clerk or the officer refuses a deposit, the reply is a problem detail, lesson 06's JSON body with a title, a status, a human-readable detail sentence, and, for a slip that failed Bean Validation, a list of errors with one entry per field. The form must find that body and show its words.

When a request fails, lesson 17's `HttpClient` calls the `error` callback with an **`HttpErrorResponse`**, and it helps to picture it as an envelope with the rejection slip inside. Three of its properties matter here, and they are easy to mix up.

| Property | What it holds for the 0.00 deposit | Whose words |
|---|---|---|
| `status` | `400` | the number on the reply |
| `message` | `Http failure response for /api/accounts/1/deposits: 400 Bad Request` | Angular's, built from the URL and status |
| `error` | the parsed body: the problem detail, with `detail` and `errors` | the bank's |

Only the last one contains the bank's sentence. `message` reads like an explanation, which is why it is the first thing people print, but it is Angular's summary of the envelope and is identical for every 400 this address ever returns.

```diagram
{
  "figure": "19.7",
  "caption": "An HttpErrorResponse carries Angular's sentence in message and the server's rejection slip in error; only the slip reaches the red banner.",
  "look": "Look at the dashed arrow to message: it is the property that is easiest to read, and it never mentions the amount. The crimson path runs through error, the parsed body.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "failure", "label": "the failed request" },
    { "role": "frontend", "label": "Angular code" },
    { "line": "dashed", "label": "not shown to Alice" },
    { "line": "accent", "label": "the bank's words" }
  ],
  "nodes": [
    { "id": "err", "label": "HttpErrorResponse", "sub": "status 400", "role": "failure", "mono": true, "x": 0, "y": 70, "w": 140, "h": 44 },
    { "id": "msg", "label": "message", "sub": "Http failure response … 400", "role": "neutral", "mono": true, "x": 250, "y": 0, "w": 270, "h": 44 },
    { "id": "body", "label": "error (the body)", "sub": "problem detail · detail · errors[]", "role": "failure", "mono": true, "x": 250, "y": 70, "w": 270, "h": 44 },
    { "id": "pm", "label": "problemMessage(err, fallback)", "role": "frontend", "mono": true, "x": 250, "y": 150, "w": 270, "h": 36 },
    { "id": "banner", "label": ".error", "sub": "amount must be at least 0.01", "role": "frontend", "mono": true, "x": 0, "y": 146, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "err", "to": "msg", "label": "Angular's", "style": "dashed" },
    { "from": "err", "to": "body", "label": "server's" },
    { "from": "body", "to": "pm", "label": "isProblemDetail", "mono": true, "style": "accent" },
    { "from": "pm", "to": "banner", "label": "set", "mono": true }
  ]
}
```

There is one more twist. Not every failure is a rejection slip. If the server is stopped, lesson 17's forwarding desk answers 502 with a line of plain text, and if Alice's network drops, there is no body at all. So the code that reads the slip must first check that the body really is one. That code lives in a small shared helper, because lesson 20's transfer form needs exactly the same thing:

```ts apps/ledger-web/src/app/shared/problem-detail.ts
import { HttpErrorResponse } from '@angular/common/http';

/** RFC 9457 error body — what the Spring backend sends for every 4xx/5xx (`application/problem+json`). */
export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  /** Bean Validation failures add one entry per invalid field. */
  errors?: { field: string; message: string }[];
}

export function isProblemDetail(body: unknown): body is ProblemDetail {
  return typeof body === 'object' && body !== null && 'title' in body && 'status' in body;
}

/** The sentence to show a user for a failed HTTP call: the server's own words when it sent a ProblemDetail, else `fallback`. */
export function problemMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && isProblemDetail(error.error)) {
    const problem = error.error;
    const fieldErrors = problem.errors?.map((e) => `${e.field}: ${e.message}`).join('; ');
    return [problem.detail, fieldErrors].filter(Boolean).join(' — ') || problem.title;
  }
  return fallback;
}
```

Read it as three steps. One word first: both functions take a value of type `unknown`, TypeScript's honest "could be anything", which the compiler lets you use only after you have checked what it is.

1. `ProblemDetail` describes lesson 06's rejection slip in TypeScript. The question marks mark fields that may be missing.
2. `isProblemDetail` looks at an unknown body and answers "is this a rejection slip?" by checking that it is an object with a title and a status. Its unusual return type is a TypeScript **type predicate**: when it returns true, the compiler treats the body as a `ProblemDetail` from then on, much as a Python type checker narrows a variable after an isinstance check.
3. `problemMessage` takes whatever the `error` callback received. If it is an `HttpErrorResponse` whose body is a rejection slip, it builds one sentence from the slip: the `detail`, then each field error as `field: message`. Anything else gets the fallback sentence the caller provides.

The form's `error` callback is then a single line: `this.error.set(problemMessage(err, 'The deposit could not be completed.'))`. The signal changes, and the template's `@if (error(); as message)` prints it in red.

:::worked The 400 the form never sends
The form never sends 0.00, but `curl` did, earlier in this lesson. What does `problemMessage` make of that reply?

**Solution.** The body, from the terminal above:

```json
{"detail":"One or more fields are invalid.","instance":"/api/accounts/1/deposits","status":400,"title":"Validation failed","type":"https://ledger.dev/problems/validation-failed","errors":[{"field":"amount","message":"amount must be at least 0.01"}]}
```

| Step | Value |
|---|---|
| `error instanceof HttpErrorResponse` | `true` |
| `isProblemDetail(error.error)` | `true`: it has `title` and `status` |
| `problem.detail` | `One or more fields are invalid.` |
| `fieldErrors` | `amount: amount must be at least 0.01` |
| joined with ` — ` | `One or more fields are invalid. — amount: amount must be at least 0.01` |

Fed this body in a throwaway test, `problemMessage` returned the last row. Fed a 502 with a plain-text body, it returned the fallback, `The deposit could not be completed.` The `type` is an identifier, not a page you can open; lesson 06 explains that the standard does not require it to lead anywhere.
:::

Ledger shows the field errors inside the one red banner, each named by its field. That is enough for a slip with one box. On a longer slip you would want each server error under its own box; lesson 20 shows that Signal Forms can pin a server error to a particular field.

:::trap err.message is not the server's message
For an `HttpErrorResponse`, `message` is Angular's description of the envelope: the URL and the status. It never contains the bank's reason. The reason is in `err.error`, the parsed body, once you have checked that the body is a rejection slip. This is also the most common mistake in error-handling code an assistant writes for you; read which property it picks.
:::

:::yourturn Read the wrong field
In the `error` callback, replace the `problemMessage(…)` call with `(err as Error).message` (the word as tells the compiler to treat the value as that type without checking, a cast) and run the lesson's test. Which test fails, and what does it print? Put the call back.
---
The test of the 400 reply. When we ran it:

```terminal
 FAIL  ledger-web … > DepositForm (lesson 19) > shows the ProblemDetail detail when the server answers 400
AssertionError: expected 'Http failure response for /api/accoun…' to contain 'Amount must be positive'
Received: "Http failure response for /api/accounts/1/deposits: 400 Bad Request"
```

The test plays the server and replies with its own problem detail whose detail sentence is "Amount must be positive"; the banner showed Angular's sentence instead. In the same test the store still held 100.00, which is correct: a refused deposit must not touch the balance.
:::

:::tryit With your assistant: one deposit on the wire
Start the server and the Angular development server as in lesson 17, each in its own terminal from `practice/`:

```bash
npx nx serve ledger-api
```

```bash
npx nx serve ledger-web
```

Open http://localhost:4200/accounts/1, open the browser's developer tools on the Network tab, and deposit 25. Then stop the server (Control-C in its terminal) and deposit 25 again.

**Predict first.** How many requests follow the first click, with what body and status? Does the balance change before or after the reply arrives? What does the red banner say the second time?

**Where to look.** Filter the Network tab by `deposits`: one POST, request body `{"amount":"25.00"}`, status 201, `balanceAfter` in the response. Clear the filter: no GET for account 1 follows it. The balance changes when the reply arrives, because the store is updated in `next`. The second time the request is answered 502 by the development server, and the banner shows the fallback sentence. If you paste the Network tab's details to your assistant and ask "why did this deposit fail?", check that its answer names the 502 and the stopped server, not the form.
:::

## Your task

:::recipe Give Alice a deposit form
Work in `practice/` in the IDE tab's terminal; every command below runs from `practice/`, and every file path is under `apps/ledger-web/src/app/`.

1. Start the lesson (Build tab → Task → **Start lesson**). This adds the course's test, `accounts/deposit-form.lesson-19.spec.ts`; read it if you like, never edit it.
2. Create `transactions/transaction.ts` (the `transactions` folder is new) with the listing from "Sending the slip". This describes the server's reply to a deposit.
3. Create `shared/problem-detail.ts` with the listing from "When the bank says no". This is the helper that finds the bank's words in a failed reply.
4. In `accounts/accounts-api.ts`, add the import line at the top and the new method next to the others, from the listing in "Sending the slip". This lets the frontend send a deposit.
5. Create `accounts/deposit-form.ts` with the class listing from "Connecting the model to the page". The lines that carry this lesson are the form group with its two validators, the guard at the top of submit, the two-decimal conversion, the store update on success and the helper call on error; read them as you paste.
6. Create `accounts/deposit-form.html` with the template listing from the same section. Keep the id, the class names and the attribute that names the amount control exactly as listed: the test finds the form by them.
7. Create `accounts/deposit-form.css`. It must exist, because the class names it as its stylesheet, and the build fails without it; it may be empty. What goes in it is yours (for example a crimson colour for the red note); nothing checks styles.
8. Put the form on the detail page. In `accounts/account-detail-page.ts`, import `DepositForm` from `./deposit-form` and add it to the component's imports list, next to the pipes already there.
9. In `accounts/account-detail-page.html`, add the one line from the end of "Connecting the model to the page" right after the closing tag of the facts list, inside the block that runs once the account is known.
10. Run the lesson's test. This runs only the spec files whose names end in `.lesson-19.spec.ts`:

   ```bash
   npx nx test ledger-web --include='**/*.lesson-19.spec.ts' --output-style=static
   ```

   Expect `Test Files  1 passed (1)` and `Tests  4 passed (4)`.
11. Optional: the Try it above, to watch a real deposit.
12. Press **Check my work** (from a terminal in the course folder: `npm run check -- 19`). The checks run this lesson's test, every web test of earlier lessons, and a shape check that the form is a reactive form with both validators, that the new method takes the amount as a string, that the two types exist, and that the detail page shows the form.
:::

## Takeaways

1. A form is a model of the slip kept in the component class: what is written, whether it is valid and why not, and whether the person has touched it; a reactive form builds that model from `FormControl`s and `FormGroup`s with validator functions, and the template only connects inputs to it.
2. Checks in the browser are a courtesy that runs on the customer's computer: they decide when to show a note (invalid and touched) and keep honest mistakes off the network, while the binding checks stay behind the glass with the clerk (400) and the officer (404, 422).
3. The amount becomes a two-decimal string once, at the edge; a success updates the shared store from the reply, and a refusal is read from `HttpErrorResponse.error`, the rejection slip, never from `message`.

## Suggested reading

- [Angular: Forms overview](https://angular.dev/guide/forms): the form styles Angular offers and when each fits; read the first section.
- [Angular: Reactive forms](https://angular.dev/guide/forms/reactive-forms): controls, groups, `FormBuilder` and submitting; a lookup page for the syntax this lesson called vocabulary.
- [Angular: Typed forms](https://angular.dev/guide/forms/typed-forms): why a control's type can include `null`, and what `nonNullable` changes.
- [Angular: Validating form input](https://angular.dev/guide/forms/form-validation): the built-in validators and the advice to check touched or dirty before showing an error.
- [Angular: HTTP, making requests](https://angular.dev/guide/http/making-requests): the section on handling request failure, where the server's body is the error's `error`.
