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
  - { name: "Angular — HTTP: handling request failure", url: "https://angular.dev/guide/http/making-requests" }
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

A reactive form is **a model of the form that lives in the component class**: a tree of `FormControl` objects, each holding a value, a validity status and two interaction flags (touched, dirty). The `<input>` in the template is only a window onto that model. Every decision (is this valid, may we submit, what goes on the wire) is made in TypeScript. For the deposit that means: a **number** in the form, a **money string** (`"25.00"`) on the wire, and the server's **ProblemDetail** sentence on screen when it says no.

:::keyidea
**In a reactive form the source of truth is the component class, not the template.** The template binds; the class validates, decides and converts. That is why a spec can drive the whole form by typing into one input.
:::

## Questions this lesson answers

- Angular has three ways to build a form. Why is the deposit form a *reactive* one, and what does "typed" add?
- The amount field starts at `0`, which is invalid. Why is there no error message on screen when the page opens?
- You type `25` and press **Deposit**. What travels to the server, and what does the page do when the server answers `400`?

One deposit, four stages; each section below is one of them:

| Stage | What happens | Section |
|---|---|---|
| 1. you type `25` | the `amount` control's value becomes `25`, status `VALID` | Typed reactive forms |
| 2. you leave the field | the control becomes *touched*; errors may now show | Validation and interaction state |
| 3. you press Deposit | `"25.00"` goes to `POST /api/accounts/1/deposits` | Submitting and server errors |
| 4. the server answers | `201` → store update; `400` → `.error` banner | Submitting and server errors |

## Typed reactive forms

*Question: where does the form's state live, and what type does it have?*

:::intuition
**The class keeps the official deposit slip; the input box is the customer's pen.** At a Ledger branch the customer writes, but the teller holds the slip and checks it against the rules before anything moves. In a reactive form the `FormGroup` is that slip, one `FormControl` per line, and the template only lets the customer write on it.
:::

Angular ships three form systems. You will build one deposit form with the second and one transfer form with the third (lesson 20):

| | Template-driven | **Reactive** | Signal Forms |
|---|---|---|---|
| Form model | implicit, created by directives (`ngModel`) | explicit `FormGroup`/`FormControl` in the class | a `signal()` you own, wrapped by `form()` |
| Validation | directives in the template | functions (`Validators.*`) | a schema function |
| Ledger uses it for | — (older code, simple forms) | the deposit form | the transfer form |

If you have used **Django forms** or **WTForms**, reactive forms will feel familiar: a form object declared in code, a list of validators per field, a template that renders the fields, and `form.is_valid()`/`form.errors` ↔ `form.valid`/`control.errors`. The difference is that this one runs in the browser on every keystroke; the Spring backend still validates again (lesson 06).

:::jargon FormControl, FormGroup, FormBuilder, ControlValueAccessor
A **`FormControl`** holds one field's value plus its status (`VALID`/`INVALID`), its errors and its interaction flags. A **`FormGroup`** holds named controls and is valid only when all of them are. **`FormBuilder`** is an injectable factory that builds both from a compact `{ name: [initialValue, validators] }` literal. A **ControlValueAccessor** is the adapter between a DOM element and a control: for `<input type="number">` it turns the `input` event into a number (or `null` when the box is empty) and writes the control's value back into the box on `reset()`.
:::

**Typed** means the control's value type is inferred from its initial value and checked by the TypeScript compiler (the default since Angular 14). `fb.nonNullable.group({ amount: [0, …] })` gives `amount` the type `FormControl<number>`. Without `nonNullable` it would be `FormControl<number | null>`, because a plain control's `reset()` sets it to `null`.

A small runnable example first: the control without any template.

```ts
import { FormControl, Validators } from '@angular/forms';

const amount = new FormControl(0, { nonNullable: true, validators: [Validators.required, Validators.min(0.01)] });
amount.valid;    // false
amount.errors;   // { min: { min: 0.01, actual: 0 } }   ← the error object names the validator that failed
amount.setValue(25);
amount.valid;    // true, errors === null
amount.reset();
amount.value;    // 0      ← back to the initial value; a control built without nonNullable resets to null
```

Those values are real: they were printed by a throwaway Vitest spec against the answer key.

```diagram
{
  "figure": "3.11",
  "caption": "The FormControl in the class holds the deposit's value and status; the input only mirrors it.",
  "look": "Look at where the Validators box sits: in the class, next to the control it guards. The template side only binds, which is why a spec (or you, in a console) can validate the form without rendering a pixel.",
  "type": "boxes",
  "width": 470,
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

The real component. `inject(FormBuilder)` works because `FormBuilder` is provided in the root injector, exactly like your `AccountsStore` (lesson 16).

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

  protected readonly pending = signal(false);                       // ← request in flight
  protected readonly error = signal<string | null>(null);           // ← the server's sentence, or null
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

`getRawValue()` returns every control's value with the full type (`{ amount: number }`). Its sibling `form.value` leaves out disabled controls, so its type is `Partial<{ amount: number }>` and `amount` would be `number | undefined`.

:::gotcha
**Drop `nonNullable` and the compiler stops you at `toFixed`.** With `this.fb.group(…)` the control is `FormControl<number | null>`, and `tsc` reports `deposit-form.ts(41,20): error TS2531: Object is possibly 'null'.` That's the type system doing its job: a plain control really does become `null` on `reset()`. The opposite trap is that `nonNullable` is a promise about `reset()`, not about the browser: emptying the number box still puts `null` into the control at runtime. `Validators.required` turns that into `INVALID`, and `submit()` refuses invalid forms, so `toFixed` never sees it.
:::

:::docs https://angular.dev/guide/forms/typed-forms
"This option affects the runtime behavior of your form when `.reset()` is called, and should be flipped with care."
:::

> **You'll see this in older code:** template-driven forms (`FormsModule`, `[(ngModel)]="amount"`), untyped `FormGroup`s from before Angular 14 (now spelled `UntypedFormGroup`), and `constructor(private fb: FormBuilder)` instead of `inject(FormBuilder)`.

## Validation and interaction state

*Question: when should "Enter an amount of at least 0.01" appear?*

:::intuition
**A good teller doesn't reject a blank slip the moment it's handed over.** They wait until you've written on it and handed it back, or until you insist on depositing. Angular gives you the two facts you need to behave the same way: has the user changed this field (**dirty**), and have they left it (**touched**)?
:::

Every control carries three independent pairs of flags:

| Flag | Becomes true when | Ledger uses it for |
|---|---|---|
| `valid` / `invalid` | validators run after **every** value change | disabling the button |
| `dirty` / `pristine` | the user changes the value in the field | (not needed here) |
| `touched` / `untouched` | the user **blurs** (leaves) the field | showing `.field-error` |

Step by step, from page load to an error:

1. The page renders with `amount = 0`. `Validators.min(0.01)` fails, so the control is `INVALID` and the button is disabled. Nothing red appears: the field is untouched.
2. You type `2`, then `5`. Each `input` event sets the value; the validators re-run; the control becomes `VALID` and `dirty`.
3. You press Tab. The `blur` event marks the control `touched`.
4. You clear the box. The value becomes `null`, `Validators.required` fails, and now `touched && invalid` is true: `.field-error` appears.
5. If you submit an untouched invalid form (the spec does this by firing a `submit` event), `submit()` calls `markAllAsTouched()` so the message appears anyway.

```diagram
{
  "figure": "3.12",
  "caption": "The field error appears only where invalid and touched overlap, not the moment the form is invalid.",
  "look": "Look at the stretch before \"type 2\": the form is already INVALID (0 is below 0.01) and the error row is empty, because the field is untouched. The message switches on only after 'clear', when the box is both invalid and touched.",
  "type": "timeline",
  "width": 470,
  "legend": [
    { "role": "failure", "label": "invalid / error shown" },
    { "role": "frontend", "label": "flag is on" },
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

The template. `@if (…; as message)` (lesson 15) names the value it tested so the block can use it.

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
  @if (error(); as message) {
    <p class="error" role="alert">{{ message }}</p>                       <!-- ← the server's words -->
  }
  @if (lastDeposit(); as transaction) {
    <p class="success">Deposited {{ transaction.amount | money }} — new balance {{ transaction.balanceAfter | money }}.</p>
  }
</form>
```

- `(ngSubmit)` is an output of the `[formGroup]` directive. It fires on the form's native `submit` event (a submit button or Enter in the field) and cancels the browser's default page reload.
- `step="0.01"` makes the browser's arrows move in cents. `min="0.01"` is a hint for the browser; `ReactiveFormsModule` also reads it as a validator, but the rule the checks look for is `Validators.min(0.01)` in the class.
- The class names `.field-error`, `.error` and `.success` and the id `deposit-amount` are part of the check contract.

:::gotcha
**A disabled button is decoration, not a guard.** Anything that fires the form's `submit` event (a script, a test, a second button you add later) bypasses `[disabled]`. The course spec does exactly that, which is why `submit()` re-checks `this.form.invalid` itself. And because Ledger is **zoneless**, Angular repaints after template events and signal writes: that's why `pending`, `error` and `lastDeposit` are signals, while the control's own flags (plain properties, not signals) are read during those repaints.
:::

## Submitting and server errors

*Question: what happens, step by step, when you click Deposit?*

:::intuition
**The slip goes into the pneumatic tube and the window closes until it comes back.** Either a receipt drops out (new balance) or a rejection note does, written by head office in its own words. The teller reads the note out loud instead of inventing one.
:::

1. `(ngSubmit)` calls `submit()`. The form is valid and nothing is pending, so it carries on.
2. `getRawValue().amount` is the number `25`; `.toFixed(2)` makes the string `"25.00"`. Money stays a string on the wire (lesson 11): a JSON number is a binary float.
3. `pending.set(true)`: the button reads "Depositing…" and is disabled, so a double click cannot send two deposits.
4. `api.deposit(1, "25.00")` returns a cold Observable; `subscribe()` sends `POST /api/accounts/1/deposits` with body `{"amount":"25.00"}`.
5. **`201`:** the body is a `TransactionResponse`. The form rebuilds the account from `balanceAfter` and calls `store.upsert(…)`. The detail page reads its account from the store through a `computed`, so the balance on screen changes with no second request. `form.reset()` puts `0` back.
6. **`400`/`404`/`5xx`:** `HttpClient` calls `error` with an `HttpErrorResponse`. Its `.error` property holds the parsed response body, which for Spring is a ProblemDetail. `problemMessage()` turns that into one sentence for the `.error` banner.

**`apps/ledger-web/src/app/accounts/accounts-api.ts`** (the new method, and its import at the top of the file)

```ts
import { Transaction } from '../transactions/transaction';
// …
  /** `amount` is already a money string ("25.00"): the caller formats, the wire never sees a float. */
  deposit(id: number, amount: string): Observable<Transaction> {
    return this.http.post<Transaction>(`${this.base}/${id}/deposits`, { amount });   // ← { amount } is { amount: amount }
  }
```

**`apps/ledger-web/src/app/transactions/transaction.ts`** (lesson 21 reuses it)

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

export function isProblemDetail(body: unknown): body is ProblemDetail {   // ← a type guard: true narrows body to ProblemDetail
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

`body is ProblemDetail` is a **type predicate**: when the function returns `true`, TypeScript treats `body` as a `ProblemDetail` in the calling branch, much like `isinstance()` narrowing in a typed Python checker.

Finally, the detail page hosts the form. Add `DepositForm` to its `imports` array (`imports: [RouterLink, DatePipe, MoneyPipe, DepositForm]`, plus `import { DepositForm } from './deposit-form';`) and one line to its template:

**`apps/ledger-web/src/app/accounts/account-detail-page.html`** (inside the `@if (account(); as account)` block, after `</dl>`)

```html
  <ledger-deposit-form [account]="account" />   <!-- ← the account from the store, not from the route -->
```

:::gotcha
**`err.message` is Angular's sentence, not the bank's.** For a `400` it reads `Http failure response for /api/accounts/1/deposits: 400 Bad Request`. The bank's explanation (`"Amount must be positive"`) is in `err.error.detail`, because `HttpErrorResponse.error` is the parsed body. Only read it after checking its shape: a proxy `502` or a dropped connection has no ProblemDetail at all, and that's when the fallback text is used.
:::

## Your task

:::recipe
Work in `apps/ledger-web/src/app/`. Start the lesson first: it adds the course's spec `accounts/deposit-form.lesson-19.spec.ts`.

1. **Types.** Create `transactions/transaction.ts` with the `Transaction` interface and `shared/problem-detail.ts` with `ProblemDetail`, `isProblemDetail` and `problemMessage`, both exactly as listed above.
2. **Adapter.** In `accounts/accounts-api.ts`, import `Transaction` and add `deposit(id: number, amount: string): Observable<Transaction>` posting `{ amount }` to `` `${this.base}/${id}/deposits` ``. Keep the parameter type `string`: the check reads the signature.
3. **The form class.** Create `accounts/deposit-form.ts` from the listing in *Typed reactive forms*: selector `ledger-deposit-form`, `imports: [ReactiveFormsModule, MoneyPipe]`, `account = input.required<Account>()`, the `fb.nonNullable.group({ amount: [0, [Validators.required, Validators.min(0.01)]] })`, the three signals and `submit()`.
4. **The template.** Create `accounts/deposit-form.html` from the listing in *Validation and interaction state*. Keep `id="deposit-amount"`, `type="number"`, `formControlName="amount"`, `(ngSubmit)="submit()"` and the classes `field-error`, `error`, `success`.
5. **Styles (optional).** Create `accounts/deposit-form.css`; nothing checks it. A minimal start: `.field-error { color: #c8102e; margin: 0; }` and `.success { background: #7de8ac; padding: 0.5rem 0.75rem; border-radius: 6px; }`.
6. **Host it.** In `accounts/account-detail-page.ts` import `DepositForm` and add it to `imports`; in `account-detail-page.html` add `<ledger-deposit-form [account]="account" />` after the `</dl>`.
7. **Run the spec** from the repo root:
   ```bash
   npx nx test ledger-web --include='**/*.lesson-19.spec.ts'
   ```
   `--include` is a glob passed to the Vitest runner: only matching spec files run.
8. **Try it for real (optional).** Terminal 1: `cd apps/ledger-api && ./mvnw -pl ledger-app -am spring-boot:run`. Terminal 2: `npx nx serve ledger-web`. Open `http://localhost:4200/accounts/1`, deposit `25`, and watch Alice's balance change from $100.00 to $125.00. Then type `-5` and Tab away: the field error appears.
9. Press **Check my work**.
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-19.spec.ts' --skip-nx-cache` → `Test Files 1 passed (1) · Tests 4 passed (4)`.
Checked: `npx nx run-many -t test` → `Successfully ran target test for 2 projects` (ledger-web: 9 spec files, 30 tests; ledger-api: Maven `BUILD SUCCESS`).
Checked: replacing `this.fb.nonNullable.group(` with `this.fb.group(` → `deposit-form.ts(41,20): error TS2531: Object is possibly 'null'.`

What the automated checks verify:

- **Lesson 19 spec passes**: the submit button is disabled until the amount is at least 0.01; submitting an untouched, invalid form sends no request and shows `.field-error`; typing `25` sends `POST /api/accounts/1/deposits` with body `{ amount: '25.00' }`, and after a `201` the store holds `"125.00"` for account 1 and the page shows it; a `400` ProblemDetail puts its `detail` in `.error` and leaves the store at `"100.00"`.
- **Every project's tests still pass**: `npx nx run-many -t test` across the workspace (all earlier Angular specs and the Maven build).
- **Reactive-forms shape**: `DepositForm` imports `ReactiveFormsModule`, builds with `nonNullable.group(`, uses `Validators.required` and `Validators.min(0.01)`, injects `AccountsApi` and `AccountsStore` (no `HttpClient`), calls `.upsert(`; the template has `[formGroup]`, `formControlName="amount"`, `(ngSubmit)`, `type="number"`, `.error` and `.field-error` and no `ngModel`; `deposit(id: number, amount: string)` posts to `/deposits`; `ProblemDetail` and `Transaction` exist; the detail page renders `<ledger-deposit-form`.

## Where this fits

This is the first time the Angular app *writes* to the bank: lesson 11's `POST /deposits` endpoint now has a user interface, and lesson 06's ProblemDetail errors finally reach a human. Lesson 20 builds the transfer form with Signal Forms so you can compare the two systems on the same app, and lesson 22 has you write your own spec for this deposit form.

## Answers to the opening questions

- **Why reactive, and what "typed" adds:** the form model is explicit in the class, so validation and the number-to-money-string conversion are plain TypeScript that a spec can drive. "Typed" means the compiler knows `amount` is a `number` (a `FormControl<number>` thanks to `nonNullable`) and rejects `toFixed` on a value that might be `null`.
- **No error at page load:** the control *is* invalid from the start, but the template shows `.field-error` only when the control is invalid **and touched**, and touched needs a blur (or `markAllAsTouched()` on submit).
- **What travels, and the 400:** the body `{"amount":"25.00"}` (a string, made by `toFixed(2)`). On `201` the store is updated from `balanceAfter`; on `400` the ProblemDetail's `detail` is shown in the `.error` banner and the store is untouched.
