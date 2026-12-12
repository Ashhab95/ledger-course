---
id: "20"
slug: "20-signal-forms-transfer"
title: "Signal Forms: the transfer form"
phase: 3
minutes: 70
concepts:
  - { name: "Angular — Signal Forms overview", url: "https://angular.dev/guide/forms/signals/overview" }
  - { name: "Angular — Signal Forms: form models", url: "https://angular.dev/guide/forms/signals/models" }
  - { name: "Angular — Signal Forms: validation", url: "https://angular.dev/guide/forms/signals/validation" }
  - { name: "Angular — Signal Forms: field state management", url: "https://angular.dev/guide/forms/signals/field-state-management" }
  - { name: "Angular — Signal Forms: form submission", url: "https://angular.dev/guide/forms/signals/form-submission" }
  - { name: "Angular — Signal Forms: comparison with other form systems", url: "https://angular.dev/guide/forms/signals/comparison" }
files:
  - "apps/ledger-web/src/app/transfers/transfer.ts"
  - "apps/ledger-web/src/app/transfers/transfers-api.ts"
  - "apps/ledger-web/src/app/transfers/transfer-form.ts"
  - "apps/ledger-web/src/app/transfers/transfer-form.html"
  - "apps/ledger-web/src/app/transfers/transfer-form.css"
  - "apps/ledger-web/src/app/app.routes.ts"
  - "apps/ledger-web/src/app/app.html"
prereqs: ["19", "18", "16", "12"]
figures: 2
---

## The one thing to remember

Signal Forms flips lesson 19's ownership. **You keep the data in an ordinary `signal()`**; `form(model, schema)` builds a tree of fields *over* it; every field is a function that returns its state as signals (`value()`, `errors()`, `touched()`). The rules live in one schema function and re-run by themselves whenever a value they read changes. Submission is an async **action** that runs only when every rule passes and *returns* errors instead of throwing them.

:::keyidea
**The model signal is the source of truth; the form is a reactive view of it.** A rule that reads two fields ("accounts must differ") re-checks itself when either changes, for the same reason a `computed` does.
:::

## Questions this lesson answers

- What changes compared with lesson 19's `FormGroup` when the data lives in your own signal?
- How does a rule on the "to" account know to re-run when you edit the "from" account?
- Bob (balance 50.00) tries to send 75.00. Where does the server's `422` end up, and when does it disappear?

## The model and `form()`

*Question: who owns the transfer's data, and how does an input reach it?*

:::intuition
**The form is a transparent overlay on your own transfer slip.** In lesson 19 the teller kept the official slip (the `FormGroup`). Here the slip is yours, a plain signal. The overlay laid on top marks lines red when a rule fails and shows the "processing" lamp, but it never keeps a copy: write on the overlay and you are writing on the slip.
:::

| | Reactive forms (L19) | Signal Forms (this lesson) |
|---|---|---|
| Source of truth | `FormControl`/`FormGroup` | your writable signal |
| Validation | validator list per control | schema with path-based rules |
| State | properties + Observables | signals |
| Status | stable | stable (v22+) |

Step by step:

1. Describe the data: `TransferModel` with `number | null` per field. `null` means "nothing typed yet", which `required()` treats as empty.
2. Own it: `model = signal<TransferModel>({ ...EMPTY_TRANSFER })`.
3. Wrap it: `form(this.model, schemaFn, options)` returns a **field tree** shaped like the model, so `transferForm.amount` exists because `amount` does.
4. Bind it: `[formField]="transferForm.amount"` syncs both ways: typing writes `model().amount`; `model.set(…)` updates the box.
5. Read it: calling a field gives its state, `transferForm.amount().errors()`; calling the root, `transferForm()`, gives the whole form's (`valid()`, `submitting()`).

:::jargon Field tree, FieldState, schema path, FormField, FormRoot
A **field tree** is the object `form()` returns: one property per model property, each a function. Calling one returns a **`FieldState`**, a bundle of signals (`value`, `valid`, `invalid`, `errors`, `touched`, `dirty`, `submitting`). A **schema path** (`schemaPath.amount`) names a field *inside the schema function*, where rules are declared; it holds no value. **`FormField`** is the directive behind `[formField]`; **`FormRoot`** is the directive behind `<form [formRoot]>` that turns the browser's submit event into a submission.
:::

```diagram
{
  "figure": "3.13",
  "caption": "Reactive forms keep the value inside the form object; Signal Forms keep it in your signal and lay the form over it.",
  "look": "Look at the bottom box on each side. On the left your code has to ask the FormControl for the value; on the right the value already lives in a signal you declared, and the field tree only writes through to it.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "box": "accent", "label": "the source of truth you own" }
  ],
  "left": { "title": "Reactive (deposit, L19)", "spec": {
    "type": "stack",
    "layers": [
      { "label": "<input formControlName>", "role": "frontend", "mono": true },
      { "label": "FormControl<number>", "sub": "owns value and validators", "role": "frontend", "mono": true },
      { "label": "submit()", "sub": "asks form.getRawValue()", "role": "frontend", "mono": true }
    ],
    "arrows": [
      { "from": 0, "to": 1, "label": "writes" },
      { "from": 1, "to": 2, "label": "read on demand" }
    ]
  } },
  "right": { "title": "Signal Forms (transfer, L20)", "spec": {
    "type": "stack",
    "layers": [
      { "label": "<input [formField]>", "role": "frontend", "mono": true },
      { "label": "transferForm", "sub": "field tree: state signals", "role": "frontend", "mono": true },
      { "label": "model = signal(…)", "sub": "owns the value: yours", "role": "frontend", "mono": true, "accent": true }
    ],
    "arrows": [
      { "from": 0, "to": 1, "label": "writes" },
      { "from": 1, "to": 2, "label": "writes through" }
    ]
  } }
}
```

The request and response types and the adapter mirror lesson 19's `AccountsApi`:

**`apps/ledger-web/src/app/transfers/transfer.ts`**

```ts
/** Body of `POST /api/transfers`. Ids are numbers, money is a string. */
export interface TransferRequest {
  fromAccountId: number;
  toAccountId: number;
  amount: string;
}

/** `201` answer of `POST /api/transfers` (`TransferResponse`). */
export interface TransferResponse {
  reference: string;
  fromAccountId: number;
  toAccountId: number;
  amount: string;
  occurredAt: string;
  fromBalanceAfter: string;
  toBalanceAfter: string;
}
```

**`apps/ledger-web/src/app/transfers/transfers-api.ts`**

```ts
import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { TransferRequest, TransferResponse } from './transfer';

/** Adapter for the transfers endpoint — same shape as AccountsApi: typed in, typed Observable out. */
@Injectable({ providedIn: 'root' })
export class TransfersApi {
  private readonly http = inject(HttpClient);

  transfer(request: TransferRequest): Observable<TransferResponse> {
    return this.http.post<TransferResponse>('/api/transfers', request);
  }
}
```

:::docs https://angular.dev/guide/forms/signals/models
"A form model is a writable signal created with Angular's `signal()` function."
:::

## Schema rules, including one across two fields

*Question: how does "accounts must differ" know to re-run when you edit the "from" account?*

:::intuition
**The schema is the rulebook pinned above the counter, not a checklist the teller runs on request.** Each rule watches the lines it reads. Change a line, and every rule that read it re-checks itself, including the rule on the "to" line that peeks at the "from" line.
:::

1. The second argument of `form()` is the **schema function**. Angular calls it once with `schemaPath` and records the rules you declare.
2. `required(path, { message })` fails on `null`, `undefined`, `''`, `false` or `NaN`; `0` counts as a value, so an amount of `0` passes `required` and fails `min(path, 0.01, …)`.
3. `validate(path, fn)` is a custom rule. `fn` receives a context: `value()` is this field's value, `valueOf(otherPath)` reads another field. Return `{ kind, message }` to fail, `null` to pass.
4. Every signal read inside a rule becomes a dependency, exactly like a `computed` (lesson 16). The rule on `toAccountId` read `fromAccountId` through `valueOf`, so editing either re-runs it.

A small example (inside a component, or `TestBed.runInInjectionContext`: `form()` needs an injection context and throws `NG0203` outside one). The outputs are real:

```ts
const model = signal<{ from: number | null; to: number | null }>({ from: 1, to: 1 });
const f = form(model, (p) => {
  validate(p.to, ({ value, valueOf }) =>
    value() !== null && value() === valueOf(p.from) ? { kind: 'sameAccount', message: 'Accounts must differ' } : null);
});
f.to().errors();                          // [{ kind: 'sameAccount', message: 'Accounts must differ' }]
model.set({ from: 1, to: 2 });            // f.to().errors() → []
model.update((m) => ({ ...m, from: 2 })); // f.to().errors() → sameAccount again: only `from` changed
f.to().value.set(3);                      // model() → { from: 2, to: 3 }: the field writes through
```

Now the real component. The schema is the second argument; the third is the options object with the submission action (next section).

**`apps/ledger-web/src/app/transfers/transfer-form.ts`**

```ts
import { Component, inject, signal } from '@angular/core';
import { FormField, FormRoot, form, min, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { AccountsApi } from '../accounts/accounts-api';
import { AccountsStore } from '../accounts/accounts-store';
import { MoneyPipe } from '../shared/money-pipe';
import { problemMessage } from '../shared/problem-detail';
import { TransferResponse } from './transfer';
import { TransfersApi } from './transfers-api';

/** The form model is plain data in a signal. `null` means "nothing typed yet" — required() treats it as empty. */
interface TransferModel {
  fromAccountId: number | null;
  toAccountId: number | null;
  amount: number | null;
}

const EMPTY_TRANSFER: TransferModel = { fromAccountId: null, toAccountId: null, amount: null };

@Component({
  selector: 'ledger-transfer-form',
  imports: [FormField, FormRoot, MoneyPipe],   // ← the two directives the template uses
  templateUrl: './transfer-form.html',
  styleUrl: './transfer-form.css',
})
export class TransferForm {
  private readonly transfers = inject(TransfersApi);
  private readonly accounts = inject(AccountsApi);
  protected readonly store = inject(AccountsStore);   // ← protected: the template lists the balances

  protected readonly lastTransfer = signal<TransferResponse | null>(null);

  /** Source of truth. The form below is a reactive VIEW over this signal, not a copy of it. */
  protected readonly model = signal<TransferModel>({ ...EMPTY_TRANSFER });   // ← a copy, so reset never mutates the constant

  protected readonly transferForm = form(
    this.model,
    // The schema declares the rules once; Angular re-evaluates them as the model changes.
    (schemaPath) => {
      required(schemaPath.fromAccountId, { message: 'Enter the account to debit' });
      required(schemaPath.toAccountId, { message: 'Enter the account to credit' });
      required(schemaPath.amount, { message: 'Enter an amount' });
      min(schemaPath.amount, 0.01, { message: 'Amount must be at least 0.01' });
      // Cross-field rule: valueOf() reads a sibling field, so this re-runs when EITHER account changes.
      validate(schemaPath.toAccountId, ({ value, valueOf }) =>
        value() !== null && value() === valueOf(schemaPath.fromAccountId)   // ← null === null must not count as "same"
          ? { kind: 'sameAccount', message: 'Accounts must differ' }
          : null,
      );
    },
    {
      submission: {
        // Runs only when every rule passes. Return nothing for success, or an error to attach to the form.
        action: async (field) => {
          const { fromAccountId, toAccountId, amount } = field().value();
          if (fromAccountId === null || toAccountId === null || amount === null) return; // unreachable: required() gates submission
          let receipt: TransferResponse;
          try {
            receipt = await firstValueFrom(   // ← Observable → Promise: resolves with the response, rejects on HTTP error
              this.transfers.transfer({ fromAccountId, toAccountId, amount: amount.toFixed(2) }),
            );
          } catch (error: unknown) {
            return { kind: 'server', message: problemMessage(error, 'The transfer could not be completed.') };   // ← lands in transferForm().errors()
          }
          this.lastTransfer.set(receipt);
          field().reset({ ...EMPTY_TRANSFER }); // clears touched/dirty and puts the model back to empty
          this.refreshBalances(); // two balances changed, so reload the list instead of guessing
          return;
        },
      },
    },
  );

  constructor() {
    if (this.store.accounts().length === 0) this.refreshBalances(); // landed here directly: fill the account hints
  }

  private refreshBalances(): void {
    this.accounts.list().subscribe({
      next: (accounts) => this.store.setAccounts(accounts),
      error: () => undefined, // the balance list is a convenience; a failed refresh must not undo a successful transfer
    });
  }
}
```

- The `if (… === null) return;` line is for the compiler: the model's type allows `null`, and TypeScript cannot know that `required()` already ruled it out.
- Python readers: a Pydantic `@model_validator` that re-runs on every change instead of once at construction.

:::gotcha
**The docs and the compiler disagree about attributes.** The validation guide says `required()`, `min()` and friends "set the `required`, `min`, `max`, `minlength`, and `maxlength` attributes"; it never says you may not write them yourself. You may not. Lesson 19's habit of `min="0.01"` on the input gives `✘ [ERROR] NG8022: Setting the 'min' attribute is not allowed on nodes using the '[formField]' directive`. The same goes for `max`, `name`, `required`, `disabled`, `readonly` (`step` is fine). The directive writes them from the schema; the rendered input is `<input id="transfer-amount" type="number" step="0.01" min="0.01" name="a.form0.amount" required="">`. Because the directive owns `name`, the spec finds inputs by **id**.
:::

## Field state and the submission action

*Question: what happens between "Send money" and the receipt, or the red banner?*

:::intuition
**`submitting()` is the "processing" lamp over the counter.** If any rule fails, the slip comes straight back with the bad lines marked. Otherwise the lamp goes on, head office is called, and it goes off with a receipt or a refusal clipped to the whole slip, not to one line.
:::

1. `<form [formRoot]="transferForm">`: `FormRoot` sets `novalidate`, listens for `submit`, cancels the page reload and submits the field tree.
2. Submitting marks every interactive field touched, so hidden errors appear. If any rule fails, it stops: **the action does not run**.
3. Otherwise `submitting()` becomes `true` and the action runs. `firstValueFrom` (RxJS) subscribes to the Observable and gives back a Promise of its first value; an HTTP error rejects it, which `catch` turns into `{ kind: 'server', message }`.
4. Whatever the action returns is assigned to the field that was submitted, here the root, so it shows up in `transferForm().errors()`. `submitting()` goes back to `false`.

```diagram
{
  "figure": "3.14",
  "caption": "Every field is a function returning its state as signals; after a 422 the rejection sits on the root field, not on a child.",
  "look": "Look at the three child fields: all valid, all error-free. Only the root is invalid, because the server's error was assigned to the field that was submitted, and the template renders the root's errors() as the .error banner.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "field state (signals)" },
    { "role": "failure", "label": "error shown to the user" },
    { "line": "muted", "label": "child field" }
  ],
  "nodes": [
    { "id": "root", "label": "transferForm()", "sub": "valid() false\nsubmitting() false\nerrors() [server]", "mono": true, "role": "frontend", "accent": true, "x": 0, "y": 60, "w": 196, "h": 74 },
    { "id": "from", "label": "fromAccountId()", "sub": "value() 2 · errors() []", "mono": true, "role": "frontend", "x": 260, "y": 0, "w": 210, "h": 50 },
    { "id": "to", "label": "toAccountId()", "sub": "value() 1 · errors() []", "mono": true, "role": "frontend", "x": 260, "y": 72, "w": 210, "h": 50 },
    { "id": "amount", "label": "amount()", "sub": "value() 75 · errors() []", "mono": true, "role": "frontend", "x": 260, "y": 144, "w": 210, "h": 50 },
    { "id": "banner", "label": ".error", "sub": "Insufficient funds: account 2\nis short by 25.00", "mono": true, "role": "failure", "x": 0, "y": 180, "w": 196, "h": 58 }
  ],
  "edges": [
    { "from": "root", "to": "from", "style": "muted", "via": [ { "x": 228, "y": 97 }, { "x": 228, "y": 25 } ] },
    { "from": "root", "to": "to", "style": "muted" },
    { "from": "root", "to": "amount", "style": "muted", "via": [ { "x": 228, "y": 97 }, { "x": 228, "y": 169 } ] },
    { "from": "root", "to": "banner", "label": "@for errors()" }
  ]
}
```

**`apps/ledger-web/src/app/transfers/transfer-form.html`**

```html
<h1>Transfer money</h1>

<form class="transfer" [formRoot]="transferForm">                       <!-- ← FormRoot: submit → the action -->
  <div class="field">
    <label for="transfer-from">From account #</label>
    <input id="transfer-from" type="number" [formField]="transferForm.fromAccountId" />   <!-- ← no min/name/required here -->
    @if (transferForm.fromAccountId().touched() && transferForm.fromAccountId().invalid()) {
      @for (error of transferForm.fromAccountId().errors(); track error.kind) {
        <p class="field-error">{{ error.message }}</p>
      }
    }
  </div>

  <div class="field">
    <label for="transfer-to">To account #</label>
    <input id="transfer-to" type="number" [formField]="transferForm.toAccountId" />
    @if (transferForm.toAccountId().touched() && transferForm.toAccountId().invalid()) {
      @for (error of transferForm.toAccountId().errors(); track error.kind) {
        <p class="field-error">{{ error.message }}</p>
      }
    }
  </div>

  <div class="field">
    <label for="transfer-amount">Amount</label>
    <input id="transfer-amount" type="number" step="0.01" [formField]="transferForm.amount" />   <!-- ← step is allowed -->
    @if (transferForm.amount().touched() && transferForm.amount().invalid()) {
      @for (error of transferForm.amount().errors(); track error.kind) {
        <p class="field-error">{{ error.message }}</p>
      }
    }
  </div>

  <button type="submit" [disabled]="transferForm().submitting()">        <!-- ← the root's state: call the form itself -->
    @if (transferForm().submitting()) {
      Sending…
    } @else {
      Send money
    }
  </button>

  <!-- Errors the submission action returned (the server said no) land on the root field. -->
  @for (error of transferForm().errors(); track error.kind) {
    <p class="error" role="alert">{{ error.message }}</p>
  }
</form>

@if (lastTransfer(); as receipt) {
  <p class="success">
    Sent {{ receipt.amount | money }} from #{{ receipt.fromAccountId }} to #{{ receipt.toAccountId }} — reference
    {{ receipt.reference }}.
  </p>
}

<section class="reference">
  <h2>Accounts</h2>
  <ul>
    @for (account of store.accounts(); track account.id) {
      <li>#{{ account.id }} {{ account.ownerName }} — {{ account.balance | money }}</li>
    } @empty {
      <li>No accounts loaded.</li>
    }
  </ul>
</section>
```

Account ids are `<input type="number">`, not a `<select>`: a select hands the directive strings, and the model wants `number | null`.

:::worked
**Input:** Bob (#2, balance 50.00) sends 75 to Alice (#1); the server rejects it. States printed by a throwaway spec against the answer key (the `422` body is the course spec's):

| Step | Event | `model()` (from, to, amount) | Field state | Screen |
|---|---|---|---|---|
| 1 | from `2`, to `2`, Tab | `{2, 2, null}` | `toAccountId().errors()` = `[{ kind: 'sameAccount' }]`; root `valid()` false | "Accounts must differ" under To |
| 2 | to `1`, amount `75` | `{2, 1, 75}` | every field `errors()` = `[]`; root `valid()` true | no messages |
| 3 | submit event | unchanged | root `submitting()` true; action running | button says "Sending…" |
| 4 | action awaits | unchanged | request body `{"fromAccountId":2,"toAccountId":1,"amount":"75.00"}` | — |
| 5 | `422` arrives | unchanged | root `errors()` = `[{ kind: 'server', message: 'Insufficient funds: account 2 is short by 25.00' }]`, `valid()` false, `submitting()` false; children still `[]` | `.error` banner |
| 6 | amount edited to `40` | `{2, 1, 40}` | root `errors()` = `[]`, `valid()` true | banner gone |

Step 5 is Figure 3.14. Step 6: a server error is not sticky; changing a value clears it. To pin an error to one input, return `{ kind, message, fieldTree: field.amount }`.
:::

:::gotcha
**Return errors from the action, don't set them from a `subscribe` callback.** The action must return a Promise of its result. If you call `this.transfers.transfer(…).subscribe({ error: () => … })` inside it, the action returns `undefined` immediately: Signal Forms records a success, `submitting()` drops to `false` before the request lands, and the error object you return from the callback goes nowhere. `await firstValueFrom(…)` inside `try/catch` keeps the whole request inside the action.
:::

:::docs https://angular.dev/guide/forms/signals/form-submission
"By default, errors returned from the action are assigned to the submitted field (the field tree you passed to submit())."
:::

## Your task

:::recipe
Work in `apps/ledger-web/src/app/`. Starting the lesson adds the course spec `transfers/transfer-form.lesson-20.spec.ts`.

1. **Types and adapter.** Create `transfers/transfer.ts` and `transfers/transfers-api.ts` from the listings in *The model and `form()`*.
2. **Form class.** Create `transfers/transfer-form.ts` from the listing in *Schema rules*: imports from `'@angular/forms/signals'`, `imports: [FormField, FormRoot, MoneyPipe]`, the model signal, `form(this.model, schema, { submission: { action } })`.
3. **Template.** Create `transfers/transfer-form.html` from the listing above. Keep the ids `transfer-from`, `transfer-to`, `transfer-amount` and the classes `field-error`, `error`, `success`. Do not add `min`, `name` or `required` attributes (NG8022).
4. **Styles (optional, unchecked).** `transfers/transfer-form.css`, e.g. `.field-error { color: #c8102e; margin: 0; }`.
5. **Route.** In `app.routes.ts`, before the `'**'` route:
   ```ts
   {
     path: 'transfer',
     loadComponent: () => import('./transfers/transfer-form').then((m) => m.TransferForm),
     title: 'Transfer · Ledger',
   },
   ```
6. **Nav.** In `app.html`, after the Accounts link: `<a routerLink="/transfer" routerLinkActive="active">Transfer</a>`.
7. **Run the spec:** `npx nx test ledger-web --include='**/*.lesson-20.spec.ts'`. Its `settle()` helper waits one macrotask before `whenStable()`, because the action is a promise chain Angular's stability tracking can't see; lesson 22 comes back to this.
8. **Try it (optional).** With the backend and `npx nx serve ledger-web` running, open `http://localhost:4200/transfer`, send 75 from #2 to #1 (the server's `detail` appears in the banner), then 25 (the receipt shows a reference and both balances reload).
9. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-20.spec.ts' --skip-nx-cache` → `Test Files 1 passed (1) · Tests 4 passed (4)`.
Checked: `min="0.01"` added to `#transfer-amount`, then `npx nx build ledger-web` → `✘ [ERROR] NG8022: Setting the 'min' attribute is not allowed on nodes using the '[formField]' directive`.

What the checks verify:

- **Lesson 20 spec**: from = to sends no `POST` and shows "accounts must differ"; amount `0` sends nothing and shows "at least 0.01"; a valid form posts `{ fromAccountId: 1, toAccountId: 2, amount: '25.00' }`, then reloads `GET /api/accounts`, updates the store and shows the receipt reference; a `422` shows "Insufficient funds" in `.error` and leaves the store unchanged.
- **Every project's tests**: `npx nx run-many -t test` stays green.
- **Signal Forms shape**: the names behind the behaviour: `@angular/forms/signals` (no `FormBuilder`), `form(this.model, …)` with `required`, `min(…, 0.01`, `validate` + `valueOf`, `submitting()`, `[formRoot]`, `toFixed(2)`, three `[formField]` inputs gated on `touched()`, `TransfersApi`, the two types, the route and the nav link.

## Where this fits

Lesson 12's transfer endpoint and its ProblemDetails now have a UI, and you have one form of each kind. Lesson 21 turns to *reading* data with `httpResource`; lesson 22 explains the `whenStable()` and `settle()` waits the specs rely on.

## Answers to the opening questions

- **Ownership:** the data is your `model` signal and `form()` lays a field tree of state signals over it. No `getRawValue()`: `model()` is the value.
- **Cross-field re-runs:** the rule reads `fromAccountId` through `valueOf`, which makes it a dependency like inside a `computed`; changing either account re-runs it.
- **The `422`:** the action returns `{ kind: 'server', message }`, which lands on the submitted field (the root); `transferForm().errors()` drives the `.error` banner, and editing any value clears it.
