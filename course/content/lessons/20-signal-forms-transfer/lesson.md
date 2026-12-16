---
id: "20"
slug: "20-signal-forms-transfer"
title: "Signal Forms: the transfer form"
phase: 3
minutes: 75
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
figures: 6
---

:::questions
1. **Whose data?** In lesson 19 you asked the form for the amount with `getRawValue()`. In the transfer form the three values live in a `signal()` you declared. Call `model.set({ fromAccountId: 2, toAccountId: 1, amount: 75 })`: what happens to the three boxes on screen?
2. **One rule, two fields.** Bob types `2` in From and `2` in To, and "Accounts must differ" appears under To. He changes From to `1` and the message vanishes, though nobody touched To. How did a rule attached to To know?
3. **Nobody's field is wrong.** Bob (balance 50.00) sends 75.00 to Alice. Spring answers `422` with `Account 2 is short by 25.0000`. All three inputs are valid. Where does the refusal land, and what makes it go away?

*Guess first. The first answer is "nothing to copy"; the second is the same mechanism as lesson 16's `computed`; the third is a field you did not know the form had.*
:::

Lesson 19 gave Alice's detail page a deposit form, built as a reactive form: the `FormGroup` owned the amount, and `submit()` asked it for the value. Since lesson 12 the backend has also offered `POST /api/transfers`, which moves money between two accounts in one database transaction and refuses with a ProblemDetail when the sender is short. No page can send it yet. This lesson adds a `/transfer` page whose form is built with **Signal Forms**, Angular's newest form system, stable since v22. After it, Ledger can move 40.00 from Alice to Bob, refuse a transfer from Bob to himself before any request is sent, and show the bank's refusal when Bob tries to send 75.00 with 50.00 in his account (Figure 20.1). That refused 75.00 is the example carried through the lesson.

```diagram
{
  "figure": "20.1",
  "caption": "Lesson 19 wrote to one account from its detail page; lesson 20 adds a page of its own that moves money between two accounts.",
  "look": "Look at the second arrow out of `TransferForm` in (b): after a transfer it does not patch the store from the response, as the deposit form did, but asks for the whole account list again, because two balances changed.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot" },
    { "box": "dashed", "label": "exists, no UI yet" },
    { "box": "accent", "label": "new in this lesson" }
  ],
  "panels": [
    { "title": "(a) after lesson 19", "spec": { "type": "boxes",
      "nodes": [
        { "id": "dep", "label": "DepositForm", "sub": "/accounts/:id", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 130, "h": 44 },
        { "id": "api", "label": "AccountsApi", "role": "frontend", "mono": true, "x": 195, "y": 0, "w": 130, "h": 44 },
        { "id": "d", "label": "POST …/deposits", "role": "backend", "mono": true, "x": 390, "y": 0, "w": 130, "h": 44 },
        { "id": "t", "label": "POST /api/transfers", "sub": "since lesson 12", "role": "backend", "mono": true, "dashed": true, "x": 345, "y": 70, "w": 175, "h": 44 }
      ],
      "edges": [ { "from": "dep", "to": "api", "label": "deposit" }, { "from": "api", "to": "d", "label": "POST" } ] } },
    { "title": "(b) after lesson 20", "spec": { "type": "boxes",
      "nodes": [
        { "id": "tf", "label": "TransferForm", "sub": "/transfer", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 0, "w": 105, "h": 44 },
        { "id": "tapi", "label": "TransfersApi", "role": "frontend", "mono": true, "x": 180, "y": 0, "w": 105, "h": 44 },
        { "id": "t", "label": "POST /api/transfers", "sub": "201 · 422 · 400", "role": "backend", "mono": true, "x": 355, "y": 0, "w": 165, "h": 44 },
        { "id": "api", "label": "AccountsApi.list()", "role": "frontend", "mono": true, "x": 180, "y": 80, "w": 160, "h": 44 },
        { "id": "store", "label": "AccountsStore", "role": "frontend", "mono": true, "x": 400, "y": 80, "w": 120, "h": 44 }
      ],
      "edges": [
        { "from": "tf", "to": "tapi", "label": "transfer" },
        { "from": "tapi", "to": "t", "label": "POST" },
        { "from": "tf", "to": "api", "label": "refresh", "via": [ { "x": 52, "y": 102 } ] },
        { "from": "api", "to": "store", "label": "set" }
      ] } }
  ]
}
```

## The data is yours; the form is laid over it

The transfer has three values: the account to debit, the account to credit, and the amount. Lesson 19's answer would be a `FormGroup` with three controls, and it would work. Its cost is that the values live inside the form object, so every reader has to ask the form (`getRawValue()`), and the rest of the app, built on signals since lesson 16, sees the form as a foreign object with its own Observables. Signal Forms turns the ownership around. You keep the data in an ordinary writable signal, the **model**, and `form(model, schema)` builds a **field tree** over it: one property per model property, shaped like the model, that reads and writes *through* to your signal and keeps no copy.

Here is the model of a transfer and the adapter that sends one; the adapter mirrors lesson 19's `AccountsApi`.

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

The form's own model is not a `TransferRequest`. Before Bob types anything there is no account and no amount, and the model has to say so honestly: each field is `number | null`, where `null` means "nothing typed yet". Calling a field of the tree, `transferForm.amount()`, returns its **`FieldState`**, a bundle of signals: `value()`, `valid()`, `errors()`, `touched()`, `dirty()`. Calling the root, `transferForm()`, returns the state of the whole form, including `submitting()`. In the template, `[formField]="transferForm.amount"` binds an input to a field in both directions: typing writes `model().amount`, and `model.set(…)` updates the box. Figure 20.2 puts the two systems side by side.

```diagram
{
  "figure": "20.2",
  "caption": "Reactive forms keep the value inside the form object; Signal Forms keep it in your signal and lay the form over it.",
  "look": "Look at the bottom box on each side. On the left your code has to ask the `FormControl` for the value; on the right the value already lives in a signal you declared, and the field tree only writes through to it.",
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

:::keyidea The model is yours; the form is a view over it
The form is a transparent overlay on your own transfer slip. It marks lines red when a rule fails and shows a "processing" lamp, but it never keeps a copy: write on the overlay and you are writing on the slip, change the slip and the overlay shows it.
:::

:::docs https://angular.dev/guide/forms/signals/models
"A form model is a writable signal created with Angular's `signal()` function."
:::

:::yourturn Write on the slip
In the component, after the form is built, imagine two lines: `this.model.set({ fromAccountId: 2, toAccountId: 1, amount: 75 })`, and later `this.transferForm.toAccountId().value.set(3)`. (a) What do the three inputs show after the first line? (b) What is `model()` after the second? (c) Which object would lesson 19 have needed to update for (a)?

---

(a) `2`, `1` and `75`. The `[formField]` bindings read the field values, and the field values *are* the model's properties, so the boxes follow the signal.

(b) `{ fromAccountId: 2, toAccountId: 3, amount: 75 }`. A throwaway spec checked the same write-through on a two-field form: `f.to().value.set(3)` made `model()` `{"from":2,"to":3}`.

(c) The `FormGroup`, with `form.setValue(…)` or `patchValue(…)`: in a reactive form the controls own the values, and a separate object of yours would not be bound to anything.
:::

## A rule re-runs when anything it read changes

The transfer has four rules. Each account and the amount are required; the amount is at least 0.01; and the two accounts must differ. The first three concern one field each. The last concerns two, and that is the interesting one: a message under To that must appear or disappear when Bob edits From.

Signal Forms declares rules in a **schema function**, the second argument of `form()`. Angular calls it once with a `schemaPath`, an object shaped like the model whose properties name fields without holding values, and records the rules you declare against those paths. `required(path, { message })` fails on `null`, `undefined`, `''`, `false` or a non-finite number (`NaN`, `±Infinity`); `0` counts as a value, so an amount of `0` passes `required` and fails `min(path, 0.01, …)`. `validate(path, fn)` is a custom rule: `fn` receives a context whose `value()` is this field's value and whose `valueOf(otherPath)` reads another field, and it returns `{ kind, message }` to fail or `null` to pass.

The mechanism behind question 2 is lesson 16's. A rule runs in a reactive context, so every signal it reads becomes a dependency, exactly as in a `computed`. The rule on `toAccountId` reads `fromAccountId` through `valueOf`, so a change to either re-runs it. A Python reader can think of a Pydantic `@model_validator` that re-runs on every change instead of once at construction.

:::worked From 2 to 2, then 1
A two-field version of the rule, run inside `TestBed.runInInjectionContext` (`form()` needs an injection context and throws `NG0203` outside one). What does `f.to().errors()` return after each line?

```ts
const model = signal<{ from: number | null; to: number | null }>({ from: 1, to: 1 });
const f = form(model, (p) => {
  validate(p.to, ({ value, valueOf }) =>
    value() !== null && value() === valueOf(p.from) ? { kind: 'sameAccount', message: 'Accounts must differ' } : null);
});
model.set({ from: 1, to: 2 });
model.update((m) => ({ ...m, from: 2 }));
```

**Solution.** Re-evaluate the rule whenever `value()` or `valueOf(p.from)` would return something new.

| After | `model()` | rule reads | `f.to().errors()` |
|---|---|---|---|
| `form(…)` | `{1, 1}` | to 1, from 1 | `[{ kind: 'sameAccount', message: 'Accounts must differ' }]` |
| `model.set` | `{1, 2}` | to 2, from 1 | `[]` |
| `model.update` (from only) | `{2, 2}` | to 2, from 2 | `[{ kind: 'sameAccount', … }]` |

The throwaway spec printed exactly these three results. Look at the last row: only `from` changed, and the error on `to` came back.
:::

```diagram
{
  "figure": "20.3",
  "caption": "The rule declared on To reads From through `valueOf`, so editing From alone re-runs it and clears the error under To.",
  "look": "Look at the To field: its value is 2 in both panels. Only the From value changes, and the crimson read arrow is why the error under To disappears without anyone touching To.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [
    { "role": "frontend", "label": "field state" },
    { "role": "failure", "label": "error shown" },
    { "line": "accent", "label": "the dependency" }
  ],
  "panels": [
    { "title": "(a) From 2, To 2", "spec": { "type": "boxes",
      "nodes": [
        { "id": "from", "label": "fromAccountId", "sub": "value 2", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 120, "h": 44 },
        { "id": "to", "label": "toAccountId", "sub": "value 2", "role": "frontend", "mono": true, "x": 130, "y": 0, "w": 110, "h": 44 },
        { "id": "rule", "label": "validate(to, …)", "role": "frontend", "mono": true, "x": 60, "y": 80, "w": 130, "h": 36 },
        { "id": "err", "label": "Accounts must differ", "role": "failure", "x": 60, "y": 150, "w": 150, "h": 36 }
      ],
      "edges": [
        { "from": "from", "to": "rule", "label": "valueOf", "style": "muted" },
        { "from": "to", "to": "rule", "style": "muted" },
        { "from": "rule", "to": "err", "label": "sameAccount" }
      ] } },
    { "title": "(b) From edited to 1", "spec": { "type": "boxes",
      "nodes": [
        { "id": "from", "label": "fromAccountId", "sub": "value 1", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 120, "h": 44 },
        { "id": "to", "label": "toAccountId", "sub": "value 2", "role": "frontend", "mono": true, "x": 130, "y": 0, "w": 110, "h": 44 },
        { "id": "rule", "label": "validate(to, …)", "role": "frontend", "mono": true, "x": 60, "y": 80, "w": 130, "h": 36 },
        { "id": "err", "label": "errors() []", "role": "frontend", "mono": true, "dashed": true, "x": 60, "y": 150, "w": 150, "h": 36 }
      ],
      "edges": [
        { "from": "from", "to": "rule", "label": "re-run", "style": "accent" },
        { "from": "to", "to": "rule", "style": "muted" },
        { "from": "rule", "to": "err", "label": "null" }
      ] } }
  ]
}
```

Now the real component. The schema is the second argument of `form()`; the third is an options object holding the submission action, the subject of the next section.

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

The `if (… === null) return;` line is for the compiler: the model's type allows `null`, and TypeScript cannot know that `required()` already ruled it out. The amount leaves as `amount.toFixed(2)`, the same number-in-the-form, string-on-the-wire rule as lesson 19, and the error text comes from lesson 19's `problemMessage`.

:::yourturn Why value() !== null?
Remove `value() !== null &&` from the cross-field rule, open a fresh form and press Send money without typing anything. Predict the list of `.field-error` messages, then compare with the real one. Does the lesson-20 spec notice? Restore the guard.

---

With the guard, a throwaway spec printed `["Enter the account to debit", "Enter the account to credit", "Enter an amount"]`. Without it: `["Enter the account to debit", "Enter the account to credit", "Accounts must differ", "Enter an amount"]`. Two empty fields are both `null`, and `null === null` is `true`, so the rule claims two accounts that do not exist are the same one. The lesson-20 spec still passed, `Tests 4 passed (4)`: none of its tests submits an empty form. A passing spec only proves what it asks; lesson 22 is about asking more.
:::

## The submission action returns its errors

Rules on fields cannot catch the most common refusal. Bob's form is perfect: From 2, To 1, amount 75. Only the bank knows he has 50.00. So submitting has to be part of the form's life, with a state of its own (in flight) and a place to put the server's answer.

In the template, `<form [formRoot]="transferForm">` applies the **`FormRoot`** directive. It sets `novalidate`, listens for the native `submit` event, cancels the page reload, and submits the field tree. Submitting first marks every interactive field touched, so hidden errors appear. If any rule fails, it stops there and **the action does not run**. Otherwise the root's `submitting()` becomes `true` and the action you passed in `submission.action` runs. It is an `async` function, so it returns a Promise. `firstValueFrom` (from RxJS) subscribes to the HTTP Observable and gives back a Promise of its first value; an HTTP error rejects that Promise, and the `catch` turns it into `{ kind: 'server', message }`. Whatever the action resolves to is assigned to the field that was submitted, here the root. `submitting()` returns to `false` when the Promise settles.

:::keyidea The action returns its errors
A submission action is a function from "a valid form" to "a Promise of what went wrong, if anything". Nothing is thrown at the template and no error signal of your own is needed: the root field's `errors()` is where the bank's refusal lives, next to the rule errors of its children.
:::

:::docs https://angular.dev/guide/forms/signals/form-submission
"By default, errors returned from the action are assigned to the submitted field (the field tree you passed to submit())."
:::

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

Account ids are typed into number inputs, not chosen from a `<select>`: a select hands the directive strings, and the model wants `number | null`.

:::trap A [formField] input is not a plain input
Lesson 19's habit of writing `min="0.01"` on the input breaks the build here: `✘ [ERROR] NG8022: Setting the 'min' attribute is not allowed on nodes using the '[formField]' directive`. The same goes for `max`, `name`, `required`, `disabled` and `readonly` (`step` is fine). The validation guide says the rules "set" those attributes; it does not say you may not, and the compiler does. The directive writes them from the schema: the rendered input is `<input id="transfer-amount" type="number" step="0.01" min="0.01" name="a.form0.amount" required="">`. Because the directive owns `name`, the spec finds inputs by **id**.
:::

:::worked Bob's 75.00, step by step
Bob (#2, balance 50.00) first types 2 in both account boxes, fixes To to 1, enters 75 and sends; the server refuses; he changes the amount to 40. Trace the model, the field state and the screen. (The `422` body is the course spec's.)

**Solution.** States printed by a throwaway spec against the answer key:

| Step | Event | `model()` | Field state | Screen |
|---|---|---|---|---|
| 1 | from `2`, to `2`, Tab | `{2, 2, null}` | `toAccountId().errors()` = `[sameAccount]`; root `valid()` false | "Accounts must differ" under To |
| 2 | to `1`, amount `75` | `{2, 1, 75}` | every field `errors()` = `[]`; root `valid()` true | no messages |
| 3 | submit event | unchanged | root `submitting()` true | button says "Sending…" |
| 4 | action awaits | unchanged | body `{"fromAccountId":2,"toAccountId":1,"amount":"75.00"}` | unchanged |
| 5 | `422` arrives | unchanged | root `errors()` = `[{ kind: 'server', message: 'Insufficient funds: account 2 is short by 25.00' }]`, `valid()` false, `submitting()` false; children `[]` | `.error` banner |
| 6 | amount edited to `40` | `{2, 1, 40}` | root `errors()` = `[]`, `valid()` true | banner gone |

Look at step 5: the children are clean and the root is invalid; that is Figure 20.4. Step 6 is the second half of question 3: a server error is not sticky, and changing a value clears it. To pin an error to one input instead, the action can return `{ kind, message, fieldTree: field.amount }`.
:::

```diagram
{
  "figure": "20.4",
  "caption": "Every field is a function returning its state as signals; after a 422 the refusal sits on the root field, not on a child.",
  "look": "Look at the three child fields: all valid, all error-free. Only the root is invalid, because the server's error was assigned to the field that was submitted, and the template renders the root's `errors()` as the `.error` banner.",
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
    { "from": "root", "to": "banner", "label": "@for errors()", "mono": true }
  ]
}
```

Figure 20.5 puts the same run on a time axis, which shows what `submitting()` is for.

```diagram
{
  "figure": "20.5",
  "caption": "`submitting()` is true exactly while the action's Promise is pending, and the root error exists from the 422 until the next edit.",
  "look": "Look at the gap between \"submit\" and \"422\": the button is disabled for exactly that stretch, so a double click cannot send the same transfer twice.",
  "type": "timeline",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "state on" },
    { "role": "backend", "label": "request at the server" },
    { "role": "failure", "label": "root error" }
  ],
  "rows": [
    { "label": "submitting()", "mono": true, "segments": [ { "from": 2, "to": 4, "label": "true", "role": "frontend" } ] },
    { "label": "POST /api/transfers", "mono": true, "segments": [ { "from": 2.3, "to": 4, "label": "in flight", "role": "backend" } ] },
    { "label": "root errors()", "mono": true, "segments": [ { "from": 4, "to": 6, "label": "[server]", "role": "failure", "accent": true } ] },
    { "label": "button", "segments": [ { "from": 0, "to": 2, "label": "Send money", "role": "neutral" }, { "from": 2, "to": 4, "label": "Sending…", "role": "frontend" }, { "from": 4, "to": 7, "label": "Send money", "role": "neutral" } ] }
  ],
  "ticks": [ { "t": 0, "label": "valid" }, { "t": 2, "label": "submit" }, { "t": 4, "label": "422" }, { "t": 6, "label": "edit" } ],
  "axis": "events →"
}
```

The action has to keep the request *inside* its Promise. The tempting alternative, familiar from lesson 19, is to call `subscribe` with an `error` callback inside the action and return from the callback. Figure 20.6 shows why that cannot work.

```diagram
{
  "figure": "20.6",
  "caption": "An action that awaits the request returns the server's error to the form; an action that subscribes returns before the request has even left.",
  "look": "Look at the last message in (b): the error callback's return value loops back into the action and never reaches the form. Nobody called that callback expecting an answer, so the object it returns is dropped, and the form already recorded success at the crimson `return undefined`.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "answer, later" }
  ],
  "panels": [
    { "title": "(a) `await firstValueFrom(…)`: the form waits", "spec": { "type": "sequence",
      "actors": [
        { "id": "form", "label": "transferForm", "sub": "submit()", "role": "frontend", "mono": true },
        { "id": "act", "label": "action", "sub": "async", "role": "frontend" },
        { "id": "api", "label": "Spring Boot", "sub": "POST /api/transfers", "role": "backend" }
      ],
      "messages": [
        { "from": "form", "to": "act", "label": "call, await" },
        { "from": "act", "to": "api", "label": "firstValueFrom(post)", "mono": true },
        { "from": "api", "to": "act", "label": "422 → rejects", "style": "dashed" },
        { "from": "act", "to": "form", "label": "{ kind: 'server' }", "mono": true, "style": "accent" }
      ],
      "activations": [ { "actor": "act", "from": 0, "to": 3 } ]
    } },
    { "title": "(b) `subscribe({ error })`: the form does not wait", "spec": { "type": "sequence",
      "actors": [
        { "id": "form", "label": "transferForm", "sub": "submit()", "role": "frontend", "mono": true },
        { "id": "act", "label": "action", "sub": "async", "role": "frontend" },
        { "id": "api", "label": "Spring Boot", "sub": "POST /api/transfers", "role": "backend" }
      ],
      "messages": [
        { "from": "form", "to": "act", "label": "call, await" },
        { "from": "act", "to": "api", "label": "subscribe({ error })", "mono": true },
        { "from": "act", "to": "form", "label": "return undefined", "mono": true, "style": "accent" },
        { "from": "api", "to": "act", "label": "422 → error()", "style": "dashed" },
        { "from": "act", "to": "act", "label": "return { kind }", "mono": true }
      ]
    } }
  ]
}
```

:::trap Returning from a callback is not returning from the action
Inside `subscribe({ error: (e) => ({ kind: 'server', … }) })` the `return` belongs to the callback, which RxJS calls and ignores. The action itself ends at once with `undefined`: Signal Forms records a success, `submitting()` drops before the request lands, and the banner never appears. `await` inside `try/catch` keeps the request inside the action.
:::

:::yourturn Subscribe inside the action
Replace the `try { await firstValueFrom(…) } catch …` block with `this.transfers.transfer(…).subscribe({ next: …, error: (error) => ({ kind: 'server', message: problemMessage(error, '…') }) })` and run the lesson-20 spec. (a) Which test fails, and why that one? (b) Why does the success test still pass? Restore the file.

---

(a) `shows the server problem when the transfer is rejected (422 insufficient funds)`. When we ran it: `AssertionError: the given combination of arguments (undefined and string) is invalid for this assertion`, `Tests 1 failed | 3 passed (4)`. `el.querySelector('.error')?.textContent` was `undefined`: no banner, because the error object was returned to RxJS, not to the form.

(b) The `next` callback still sets `lastTransfer`, resets the form and refreshes the balances; the spec checks those effects, not `submitting()`. The bug only shows on the failure path, which is why the spec has a failure test.
:::

:::yourturn Forget the refresh
Delete the `this.refreshBalances();` line in the action and run the lesson-20 spec. What fails, with what message, and why does the deposit form not need this line?

---

`POSTs numeric ids and a money-string amount, then refreshes the store` fails with `Error: Expected one matching request for criteria "Match method: GET, URL: /api/accounts", found none.` The spec expects the list to be reloaded after the `201`. A deposit changes one account and its response carries that account's new balance, so lesson 19 patched the store with `upsert`. A transfer changes two; the response does carry `fromBalanceAfter` and `toBalanceAfter`, but rebuilding two accounts from a receipt is guessing at the store's shape, and one `GET /api/accounts` is cheap.
:::

:::tryit Send 75.00 from Bob, then 40.00 from Alice
Run the backend and `npx nx serve ledger-web`, follow the new **Transfer** link, and send 75 from #2 to #1. Then send 40 from #1 to #2.

**Predict first.** What exact sentence does the red banner show for Bob's attempt? How many requests does Alice's successful transfer cause, and which balances change in the Accounts list?

**Where to look.** The banner and the Network tab. The real backend's `422` body is `{"detail":"Account 2 is short by 25.0000",…,"title":"Insufficient funds","shortfall":"25.00"}`, so `problemMessage` shows `Account 2 is short by 25.0000` (the course spec uses its own wording). Alice's transfer is a `POST /api/transfers` answered `201` with a reference, then a `GET /api/accounts`; both balances in the list change.
:::

## Your task

:::recipe
Work in `apps/ledger-web/src/app/`. Starting the lesson adds the course spec `transfers/transfer-form.lesson-20.spec.ts`.

1. **Types and adapter.** Create `transfers/transfer.ts` and `transfers/transfers-api.ts` as listed.
2. **Form class.** Create `transfers/transfer-form.ts` as listed: imports from `'@angular/forms/signals'`, `imports: [FormField, FormRoot, MoneyPipe]`, the model signal, `form(this.model, schema, { submission: { action } })`.
3. **Template.** Create `transfers/transfer-form.html` as listed. Keep the ids `transfer-from`, `transfer-to`, `transfer-amount` and the classes `field-error`, `error`, `success`; add no `min`, `name` or `required` attributes.
4. **Styles (optional).** `transfers/transfer-form.css`, e.g. `.field-error { color: #c8102e; margin: 0; }`.
5. **Route.** In `app.routes.ts`, before the `'**'` route:
   ```ts
   {
     path: 'transfer',
     loadComponent: () => import('./transfers/transfer-form').then((m) => m.TransferForm),
     title: 'Transfer · Ledger',
   },
   ```
6. **Nav.** In `app.html`, after the Accounts link: `<a routerLink="/transfer" routerLinkActive="active">Transfer</a>`.
7. **Run the spec:** `npx nx test ledger-web --include='**/*.lesson-20.spec.ts' --output-style=static`. Its `settle()` helper waits one macrotask before `whenStable()`, because the action is a promise chain Angular's stability tracking cannot see; lesson 22 returns to this.
8. **Try it live** as in the Try-it box.
9. Press **Check my work**, or run `npm run check -- 20 --repo practice`.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-20.spec.ts' --skip-nx-cache --output-style=static` → `Test Files 1 passed (1) · Tests 4 passed (4)`.
Checked: `min="0.01"` added to `#transfer-amount`, then `npx nx build ledger-web --output-style=static` → `✘ [ERROR] NG8022: Setting the 'min' attribute is not allowed on nodes using the '[formField]' directive`.

The checks run the lesson-20 spec (same account and amount `0` send nothing; a valid form posts `{ fromAccountId: 1, toAccountId: 2, amount: '25.00' }` and reloads the accounts; a `422` fills `.error` and leaves the store alone), every project's tests, and a shape check: `@angular/forms/signals` without `FormBuilder`, `required`, `min(…, 0.01`, `validate` with `valueOf`, `[formRoot]`, three `[formField]` inputs gated on `touched()`, `submitting()`, `TransfersApi`, the route and the nav link.

:::answers
1. They show `2`, `1` and `75`. The model is the form's data; the field tree reads and writes through to it, so there is nothing to copy and no `setValue` to call.
2. The rule on To reads From through `valueOf`, and every signal read inside a rule becomes a dependency, as in a `computed`. Changing From re-ran the rule, which returned `null`.
3. On the root field. The action caught the rejected Promise and returned `{ kind: 'server', message }`, which Signal Forms assigns to the submitted field; `transferForm().errors()` drives the banner. Editing any value clears it.

*Rules that read signals re-run themselves; errors the server returns belong to whatever was submitted.*
:::

## Takeaways

1. Signal Forms keep the data in your own `signal()`; `form(model, schema)` lays a field tree of state signals over it, and `[formField]` binds inputs to fields both ways.
2. Rules live in one schema function and track what they read, so a cross-field rule written with `valueOf` re-runs when either field changes; guard `null` so that two empty fields are not "the same".
3. Submission is an async action that runs only on a valid form and returns its errors; await the request inside it, and expect those errors on the root field.

## Suggested reading

- [Angular — Signal Forms overview](https://angular.dev/guide/forms/signals/overview): imports and what the API covers.
- [Angular — Form models](https://angular.dev/guide/forms/signals/models): the model as a writable signal and the field tree over it.
- [Angular — Validation](https://angular.dev/guide/forms/signals/validation): `required`, `min`, `validate` and `valueOf`, and which values count as empty.
- [Angular — Field state management](https://angular.dev/guide/forms/signals/field-state-management): the state signals, touched, and `reset()`.
- [Angular — Form submission](https://angular.dev/guide/forms/signals/form-submission): `FormRoot`, `submission.action`, `submitting()`, and targeting a field with `fieldTree`.
- [Angular — Comparison with other form systems](https://angular.dev/guide/forms/signals/comparison): the reactive versus Signal Forms table behind Figure 20.2.
