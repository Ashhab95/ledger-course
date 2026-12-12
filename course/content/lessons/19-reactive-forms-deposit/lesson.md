---
id: "19"
slug: "19-reactive-forms-deposit"
title: "Reactive forms: the deposit form"
phase: 3
minutes: 60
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
figures: 2
---

## The one thing to remember

A reactive form is **a model of the form that lives in the component class**: a tree of `FormControl` objects, each holding a value, a validity status and two interaction flags (touched, dirty). The `<input>` is only a window onto that model. Every decision (is this valid, may we submit, what goes on the wire) is made in TypeScript. For the deposit: a **number** in the form, a **money string** (`"25.00"`) on the wire, and the server's **ProblemDetail** sentence on screen when it says no.

:::keyidea
**In a reactive form the source of truth is the component class, not the template.** The template binds; the class validates, decides and converts. That is why a spec can drive the whole form by typing into one input.
:::

## Questions this lesson answers

- Angular has three form systems. Why is the deposit form a *reactive* one, and what does "typed" add?
- The amount starts at `0`, which is invalid. Why is there no error message when the page opens?
- You type `25` and press **Deposit**. What travels to the server, and what happens on a `400`?

One deposit, four stages:

| Stage | What happens | Section |
|---|---|---|
| 1. you type `25` | the `amount` control's value becomes `25`, status `VALID` | Typed reactive forms |
| 2. you leave the field | the control becomes *touched*; errors may now show | Validation and interaction state |
| 3. you press Deposit | `"25.00"` goes to `POST /api/accounts/1/deposits` | Submitting and server errors |
| 4. the server answers | `201` → store update; `400` → `.error` banner | Submitting and server errors |

## Typed reactive forms

*Question: where does the form's state live, and what type does it have?*

:::intuition
**The teller keeps the official deposit slip; the input box is the customer's pen.** The customer writes, but the teller holds the slip and checks it against the rules before any money moves. In a reactive form the `FormGroup` is the slip, one `FormControl` per line.
:::

| | Template-driven | **Reactive** | Signal Forms |
|---|---|---|---|
| Form model | implicit, created by `ngModel` directives | explicit `FormGroup`/`FormControl` in the class | a `signal()` you own, wrapped by `form()` |
| Validation | directives in the template | functions (`Validators.*`) | a schema function |
| In Ledger | — (older code, tiny forms) | the deposit form | the transfer form (lesson 20) |

If you know **Django forms** or **WTForms**, it is the same shape (a form object in code, validators per field, `form.is_valid()` ↔ `form.valid`), except it runs in the browser on every keystroke. Spring still validates again (lesson 06).

:::jargon FormControl, FormGroup, FormBuilder, ControlValueAccessor
A **`FormControl`** holds one field's value, its status (`VALID`/`INVALID`), its errors and its interaction flags. A **`FormGroup`** holds named controls and is valid only when all of them are. **`FormBuilder`** is an injectable factory that builds both from `{ name: [initialValue, validators] }`. A **ControlValueAccessor** connects a DOM element to a control: for `<input type="number">` it turns each `input` event into a number (or `null` when the box is empty) and writes the control's value back on `reset()`.
:::

**Typed** (the default since Angular 14) means the value type is inferred from the initial value and checked by the compiler. `fb.nonNullable.group({ amount: [0, …] })` makes `amount` a `FormControl<number>`; without `nonNullable` it is `FormControl<number | null>`, because a plain control's `reset()` sets it to `null`. A runnable example with no template (values printed by a throwaway spec):

```ts
import { FormControl, Validators } from '@angular/forms';

const amount = new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0.01)] });
amount.valid;    // false
amount.errors;   // { min: { min: 0.01, actual: 0 } }   ← keyed by the validator that failed
amount.setValue(25);
amount.valid;    // true, errors === null
amount.reset();
amount.value;    // 0      ← a control built without nonNullable resets to null
```

```diagram
{
  "figure": "3.11",
  "caption": "The FormControl in the class holds the deposit's value and status; the input only mirrors it.",
  "look": "Look at where the Validators box sits: in the class, next to the control it guards. The template side only binds, which is why a spec (or you, in a console) can validate the form without rendering a pixel.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular (class and template)" },
    { "box": "accent", "label": "the control you type into" }
  ],
  "groups": [
    { "label": "deposit-form.ts · the class", "nodes": ["fg", "amount", "val"] },
    { "label": "deposit-form.html · the view", "nodes": ["ftag", "inp", "btn"] }
  ],
  "nodes": [
    { "id": "fg", "label": "form", "sub": "FormGroup · VALID", "mono": true, "role": "frontend", "x": 10, "y": 30, "w": 196, "h": 44 },
    { "id": "amount", "label": "amount", "sub": "FormControl<number> · 25", "mono": true, "role": "frontend", "accent": true, "x": 10, "y": 120, "w": 196, "h": 44 },
    { "id": "val", "label": "Validators", "sub": "required · min(0.01)", "mono": true, "role": "frontend", "x": 10, "y": 210, "w": 196, "h": 44 },
    { "id": "ftag", "label": "<form [formGroup]>", "sub": "(ngSubmit) → submit()", "mono": true, "role": "frontend", "x": 264, "y": 30, "w": 196, "h": 44 },
    { "id": "inp", "label": "formControlName", "sub": "<input type=\"number\">", "mono": true, "role": "frontend", "x": 264, "y": 120, "w": 196, "h": 44 },
    { "id": "btn", "label": "<button [disabled]>", "sub": "form.invalid || pending()", "mono": true, "role": "frontend", "x": 264, "y": 210, "w": 196, "h": 44 }
  ],
  "edges": [
    { "from": "ftag", "to": "fg", "label": "binds" },
    { "from": "inp", "to": "amount", "label": "value", "dir": "both" },
    { "from": "fg", "to": "amount", "label": "contains" },
    { "from": "val", "to": "amount", "label": "run on change" }
  ]
}
```

The real component. `inject(FormBuilder)` works because `FormBuilder` is provided in the root injector, like your `AccountsStore` (lesson 16).

**`apps/ledger-web/src/app/accounts/deposit-form.ts`**

```ts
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
  imports: [ReactiveFormsModule, MoneyPipe],   // ← ReactiveFormsModule brings [formGroup], formControlName, (ngSubmit)
  templateUrl: './deposit-form.html',
  styleUrl: './deposit-form.css',
})
export class DepositForm {
  /** The account to credit. */
  readonly account = input.required<Account>();   // ← the detail page passes the whole account in

  private readonly fb = inject(FormBuilder);
  private readonly api = inject(AccountsApi);
  private readonly store = inject(AccountsStore);

  /**
   * A typed form: `amount` is a FormControl<number>. `nonNullable` means reset() goes back to 0, never null.
   * (An emptied <input type="number"> still yields null at runtime — that is what Validators.required catches.)
   */
  protected readonly form = this.fb.nonNullable.group({
    amount: [0, [Validators.required, Validators.min(0.01)]],   // ← [initial value, validators]
  });

  protected readonly pending = signal(false);                        // ← request in flight
  protected readonly error = signal<string | null>(null);            // ← the server's sentence, or null
  protected readonly lastDeposit = signal<Transaction | null>(null); // ← the receipt for the .success line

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
        this.form.reset();                 // ← back to 0, pristine, untouched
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

`getRawValue()` returns every control's value with the full type (`{ amount: number }`). `form.value` leaves out disabled controls, so its type is `Partial<{ amount: number }>`.

:::gotcha
**Drop `nonNullable` and the compiler stops you at `toFixed`.** With `this.fb.group(…)`, `tsc` reports `deposit-form.ts(41,20): error TS2531: Object is possibly 'null'.` The reverse trap: `nonNullable` is a promise about `reset()`, not about the browser. Emptying the number box still puts `null` into the control at runtime; `Validators.required` marks that `INVALID` and `submit()` refuses it, so `toFixed` never sees it.
:::

:::docs https://angular.dev/guide/forms/typed-forms
"This option affects the runtime behavior of your form when `.reset()` is called, and should be flipped with care."
:::

> **You'll see this in older code:** template-driven forms (`FormsModule`, `[(ngModel)]="amount"`), untyped forms from before Angular 14 (now `UntypedFormGroup`), and `constructor(private fb: FormBuilder)` instead of `inject(FormBuilder)`.

## Validation and interaction state

*Question: when should "Enter an amount of at least 0.01" appear?*

:::intuition
**A good teller doesn't reject a blank slip the moment it's handed over.** They wait until you've written on it and handed it back, or until you insist on depositing. Angular tells you both facts: has the user changed this field (**dirty**), and have they left it (**touched**)?
:::

| Flag pair | Becomes true when | Ledger uses it for |
|---|---|---|
| `valid` / `invalid` | validators run after **every** value change | disabling the button |
| `dirty` / `pristine` | the user changes the value | (not needed here) |
| `touched` / `untouched` | the user **blurs** (leaves) the field | showing `.field-error` |

1. The page renders with `amount = 0`. `Validators.min(0.01)` fails: the control is `INVALID` and the button disabled, but nothing red appears because the field is untouched.
2. You type `2`, then `5`. Each `input` event sets the value and re-runs the validators: `VALID` and `dirty`.
3. You press Tab. `blur` marks the control `touched`.
4. You clear the box. The value becomes `null`, `required` fails, and `touched && invalid` is true: `.field-error` appears.
5. Submitting an untouched invalid form calls `markAllAsTouched()`, so the message appears anyway.

```diagram
{
  "figure": "3.12",
  "caption": "The field error appears only where invalid and touched overlap, not the moment the form is invalid.",
  "look": "Look at the stretch before \"type 2\": the form is already INVALID (0 is below 0.01) and the error row is empty, because the field is untouched. The message switches on only after 'clear', when the box is both invalid and touched.",
  "type": "timeline",
  "width": 520,
  "legend": [
    { "role": "failure", "label": "invalid / error shown" },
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

**`apps/ledger-web/src/app/accounts/deposit-form.html`**

```html
<form class="deposit" [formGroup]="form" (ngSubmit)="submit()" novalidate>   <!-- ← novalidate: Angular validates, not the browser -->
  <h2>Make a deposit</h2>
  <div class="row">
    <label for="deposit-amount">Amount</label>
    <input id="deposit-amount" type="number" step="0.01" min="0.01" formControlName="amount" />  <!-- ← bound to form.controls.amount -->
    <button type="submit" [disabled]="form.invalid || pending()">
      @if (pending()) {
        Depositing…
      } @else {
        Deposit
      }
    </button>
  </div>

  @if (form.controls.amount.touched && form.controls.amount.invalid) {   <!-- ← Figure 3.12's last row -->
    <p class="field-error">Enter an amount of at least 0.01.</p>
  }
  @if (error(); as message) {                                             <!-- ← `as` names the tested value -->
    <p class="error" role="alert">{{ message }}</p>
  }
  @if (lastDeposit(); as transaction) {
    <p class="success">Deposited {{ transaction.amount | money }} — new balance {{ transaction.balanceAfter | money }}.</p>
  }
</form>
```

- `(ngSubmit)` is an output of the `[formGroup]` directive. It fires on the form's native `submit` event (submit button or Enter) and cancels the browser's page reload.
- `step="0.01"` makes the arrows move in cents. `min="0.01"` is a browser hint that `ReactiveFormsModule` also reads as a validator, but the rule the checks look for is `Validators.min(0.01)` in the class.
- `id="deposit-amount"` and the classes `field-error`, `error`, `success` are part of the check contract.

:::gotcha
**A disabled button is decoration, not a guard.** Anything that fires the form's `submit` event (a script, a test, a second button) bypasses `[disabled]`; the course spec does exactly that, so `submit()` re-checks `this.form.invalid` itself. Also, Ledger is **zoneless**: Angular repaints after template events and signal writes, which is why `pending`, `error` and `lastDeposit` are signals rather than plain fields.
:::

## Submitting and server errors

*Question: what happens, step by step, when you click Deposit?*

:::intuition
**The slip goes into the pneumatic tube and the window closes until it comes back.** Out drops either a receipt (new balance) or head office's rejection note, which the teller reads out word for word.
:::

1. `(ngSubmit)` calls `submit()`. `getRawValue().amount` is the number `25`; `.toFixed(2)` makes `"25.00"`, because money stays a string on the wire (lesson 11).
2. `pending.set(true)`: the button reads "Depositing…" and is disabled, so a double click cannot send two deposits.
3. `subscribe()` sends `POST /api/accounts/1/deposits` with `{"amount":"25.00"}`.
4. **`201`:** the `TransactionResponse` carries `balanceAfter`; `store.upsert(…)` replaces Alice's account. The detail page reads its account from the store through a `computed`, so the balance changes with no second request.
5. **Error:** `HttpClient` calls `error` with an `HttpErrorResponse`. Its `.error` property is the parsed body, a ProblemDetail for Spring; `problemMessage()` turns it into the `.error` banner.

**`apps/ledger-web/src/app/accounts/accounts-api.ts`** (new method; import `Transaction` at the top)

```ts
import { Transaction } from '../transactions/transaction';
// …
  /** `amount` is already a money string ("25.00"): the caller formats, the wire never sees a float. */
  deposit(id: number, amount: string): Observable<Transaction> {
    return this.http.post<Transaction>(`${this.base}/${id}/deposits`, { amount });   // ← { amount } is { amount: amount }
  }
```

**`apps/ledger-web/src/app/transactions/transaction.ts`**

```ts
/** One ledger entry as the API returns it (`TransactionResponse`). Money fields are strings. */
export interface Transaction {
  id: number;
  accountId: number;
  type: 'DEPOSIT' | 'TRANSFER_IN' | 'TRANSFER_OUT';   // ← a union of string literals: only these three compile
  amount: string;
  balanceAfter: string;
  occurredAt: string;
  reference: string;
}
```

**`apps/ledger-web/src/app/shared/problem-detail.ts`** (lesson 20 reuses it)

```ts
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

export function isProblemDetail(body: unknown): body is ProblemDetail {   // ← type predicate: true narrows body
  return typeof body === 'object' && body !== null && 'title' in body && 'status' in body;
}

/** The sentence to show a user for a failed HTTP call: the server's own words when it sent a ProblemDetail, else `fallback`. */
export function problemMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse && isProblemDetail(error.error)) {   // ← .error = the parsed body
    const problem = error.error;
    const fieldErrors = problem.errors?.map((e) => `${e.field}: ${e.message}`).join('; ');
    return [problem.detail, fieldErrors].filter(Boolean).join(' — ') || problem.title;
  }
  return fallback;   // ← network down, proxy 502 with a text body, …
}
```

`body is ProblemDetail` is a **type predicate**: a `true` result narrows `body` to `ProblemDetail` in the caller, like `isinstance()` in a typed Python checker.

The detail page hosts the form: add `import { DepositForm } from './deposit-form';`, put `DepositForm` in its `imports` array, and add one line to its template.

**`apps/ledger-web/src/app/accounts/account-detail-page.html`** (inside `@if (account(); as account)`, after `</dl>`)

```html
  <ledger-deposit-form [account]="account" />   <!-- ← the account from the store, not from the route -->
```

:::gotcha
**`err.message` is Angular's sentence, not the bank's.** For a `400` it reads `Http failure response for /api/accounts/1/deposits: 400 Bad Request`. The bank's explanation (`"Amount must be positive"`) is in `err.error.detail`. Check the shape before reading it: a proxy `502` or a dropped connection has no ProblemDetail, and then the fallback text is shown.
:::

## Your task

:::recipe
Work in `apps/ledger-web/src/app/`. Starting the lesson adds the course spec `accounts/deposit-form.lesson-19.spec.ts`.

1. **Types.** Create `transactions/transaction.ts` and `shared/problem-detail.ts` exactly as listed above.
2. **Adapter.** In `accounts/accounts-api.ts`, add `deposit(id: number, amount: string): Observable<Transaction>` (the check reads this signature).
3. **Form class.** Create `accounts/deposit-form.ts` from the listing in *Typed reactive forms*.
4. **Template.** Create `accounts/deposit-form.html` from the listing in *Validation and interaction state*.
5. **Styles (optional, unchecked).** Create `accounts/deposit-form.css`, e.g. `.field-error { color: #c8102e; margin: 0; }` and `.success { background: #7de8ac; padding: 0.5rem 0.75rem; border-radius: 6px; }`.
6. **Host it.** Import `DepositForm` into `accounts/account-detail-page.ts` and render `<ledger-deposit-form [account]="account" />` after the `</dl>`.
7. **Run the spec** from the repo root (`--include` is a glob: only matching spec files run):
   ```bash
   npx nx test ledger-web --include='**/*.lesson-19.spec.ts'
   ```
8. **Try it (optional).** `cd apps/ledger-api && ./mvnw -pl ledger-app -am spring-boot:run` in one terminal, `npx nx serve ledger-web` in another, open `http://localhost:4200/accounts/1` and deposit `25`: Alice goes from $100.00 to $125.00.
9. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-19.spec.ts' --skip-nx-cache` → `Test Files 1 passed (1) · Tests 4 passed (4)`.
Checked: `npx nx run-many -t test` → `Successfully ran target test for 2 projects` (ledger-web: 9 spec files, 30 tests; ledger-api: `BUILD SUCCESS`).
Checked: `this.fb.group(` instead of `this.fb.nonNullable.group(` → `deposit-form.ts(41,20): error TS2531: Object is possibly 'null'.`

What the checks verify:

- **Lesson 19 spec**: the button stays disabled until the amount is ≥ 0.01; an invalid submit sends nothing and shows `.field-error`; typing `25` posts `{ amount: '25.00' }` to `/api/accounts/1/deposits`, and after `201` the store and page show `125.00`; a `400` ProblemDetail puts its `detail` in `.error` and leaves the store at `100.00`.
- **Every project's tests**: `npx nx run-many -t test` stays green workspace-wide.
- **Reactive-forms shape**: what the spec cannot see: `nonNullable.group(` with both validators, the injected adapter and store (no `HttpClient`), the template bindings (no `ngModel`), the `deposit(id: number, amount: string)` signature, the two new types, and `<ledger-deposit-form` on the detail page.

## Where this fits

The Angular app now *writes* to the bank: lesson 11's deposit endpoint gets a UI and lesson 06's ProblemDetail errors reach a human. Lesson 20 builds the transfer form with Signal Forms so you can compare the two systems on one app; lesson 22 has you write your own spec for this form.

## Answers to the opening questions

- **Reactive, typed:** the model is explicit in the class, so validation and conversion are plain TypeScript a spec can drive; "typed" lets the compiler reject `toFixed` on a value that might be `null`.
- **No error at load:** the control *is* invalid, but `.field-error` needs invalid **and touched**, and touched needs a blur (or `markAllAsTouched()` on submit).
- **What travels:** `{"amount":"25.00"}`. On `201` the store is updated from `balanceAfter`; on `400` the ProblemDetail's `detail` fills `.error` and the store is untouched.
