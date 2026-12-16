---
id: "19"
slug: "19-reactive-forms-deposit"
title: "Reactive forms: the deposit form"
phase: 3
minutes: 75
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
figures: 6
---

:::questions
1. **Invalid, but silent.** The deposit form opens with `0` in the box. The rule says at least `0.01`, and the Deposit button is disabled, yet no red message appears. What is the form waiting for?
2. **25 or "25.00"?** Spring accepts both `{"amount":25}` and `{"amount":"25.00"}` with a `201`; we sent each with `curl`. Why does the course spec fail with `expected { amount: '25' } to deeply equal { amount: '25.00' }` when the form sends `String(amount)`?
3. **Whose words?** Send `0.00` and Spring answers `400`. Angular's `err.message` reads `Http failure response for /api/accounts/1/deposits: 400 Bad Request`. Where is the bank's own sentence, `amount must be at least 0.01`?

*Write a guess down for each. The first answer is a flag that a blur sets; the second, a rule about money older than this lesson; the third, a property name that is easy to read past.*
:::

At the end of lesson 18 the detail page at `/accounts/1` showed Alice's account, read through a `computed` from the `AccountsStore` of lesson 16 and filled by lesson 17's `AccountsApi.get(id)`. Since lesson 11 the backend has accepted `POST /api/accounts/{id}/deposits`, but nothing in the browser can send it: the frontend reads the bank and cannot write to it. After this lesson Alice types `25` under her balance, presses **Deposit**, and the page shows `$125.00` without fetching the account again; when the server refuses, its own sentence appears in red. That one deposit of 25 into Alice's account (id 1, balance 100.00) is the example throughout (Figure 19.1).

```diagram
{
  "figure": "19.1",
  "caption": "Lesson 18's detail page could only read Alice's account; lesson 19 adds a form whose one new arrow writes to the bank.",
  "look": "Look at the crimson `DepositForm` in (b): its arrows go to `AccountsApi` and back into the same store the page already reads. The page itself gains no arrow, which is why its balance can change without a second GET.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular, in the browser" },
    { "role": "backend", "label": "Spring Boot" },
    { "box": "dashed", "label": "exists, never called from the UI" },
    { "box": "accent", "label": "new in this lesson" }
  ],
  "panels": [
    { "title": "(a) after lesson 18: read only", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountDetailPage", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 140, "h": 44 },
        { "id": "store", "label": "AccountsStore", "sub": "Alice · 100.00", "role": "frontend", "mono": true, "x": 200, "y": 0, "w": 120, "h": 44 },
        { "id": "api", "label": "AccountsApi", "sub": "list · get · open", "role": "frontend", "mono": true, "x": 200, "y": 90, "w": 120, "h": 44 },
        { "id": "boot", "label": "POST …/deposits", "sub": "since lesson 11", "role": "backend", "mono": true, "dashed": true, "x": 380, "y": 90, "w": 140, "h": 44 }
      ],
      "edges": [
        { "from": "store", "to": "page", "label": "reads" },
        { "from": "api", "to": "store", "label": "upsert", "mono": true }
      ] } },
    { "title": "(b) after lesson 19: the form writes", "spec": { "type": "boxes",
      "nodes": [
        { "id": "page", "label": "AccountDetailPage", "role": "frontend", "mono": true, "x": 0, "y": 0, "w": 140, "h": 44 },
        { "id": "store", "label": "AccountsStore", "sub": "Alice · 125.00", "role": "frontend", "mono": true, "x": 200, "y": 0, "w": 120, "h": 44 },
        { "id": "form", "label": "DepositForm", "sub": "inside the page", "role": "frontend", "mono": true, "accent": true, "x": 0, "y": 90, "w": 130, "h": 44 },
        { "id": "api", "label": "AccountsApi", "sub": "+ deposit(id, amt)", "role": "frontend", "mono": true, "x": 200, "y": 90, "w": 120, "h": 44 },
        { "id": "boot", "label": "POST …/deposits", "sub": "201 · balanceAfter", "role": "backend", "mono": true, "x": 380, "y": 90, "w": 140, "h": 44 }
      ],
      "edges": [
        { "from": "store", "to": "page", "label": "reads" },
        { "from": "form", "to": "api", "label": "string" },
        { "from": "api", "to": "boot", "label": "POST" },
        { "from": "form", "to": "store", "label": "upsert", "mono": true }
      ] } }
  ]
}
```

## The form lives in the class, not in the input

The first need is a place to keep what Alice types and decide whether it is acceptable. The obvious attempt, reading the `<input>` when the button is pressed, falls apart quickly: validity must be recomputed on every keystroke to enable the button, error messages need to know whether Alice has visited the box, and a spec would have to render HTML to check any rule. Angular's answer is a **reactive form**: a model of the form, built from objects in the component class, that the input only displays.

The model is a tree. A **`FormControl`** holds one field's value, its status (`VALID` or `INVALID`), the errors of the rules that failed, and two interaction flags. A **`FormGroup`** holds named controls and is valid only when all of them are. The rules are **validators**, plain functions such as `Validators.required` and `Validators.min(0.01)` that look at a control's value and return either `null` (fine) or an error object. Here is the deposit's one control on its own, with no template; the values in the comments were printed by a throwaway spec:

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

Nothing here touches the page: the rule "at least 0.01" is decided in TypeScript, so a spec can check it. Django forms and WTForms have the same shape (`form.valid` where Django says `form.is_valid()`), except that this one re-validates in the browser on every change. Spring still validates on the server (lesson 06); its answer is the last section.

:::keyidea The class owns the slip
A reactive form is a deposit slip kept by the teller, one `FormControl` per line; the `<input>` is the customer's pen. The customer writes, but every decision (valid? submit? what goes on the wire?) is taken by the class.
:::

Angular has three form systems. **Template-driven forms** (`[(ngModel)]`) build the model implicitly from template directives and appear in older code. **Reactive forms**, used here, make it explicit in the class. **Signal Forms** keep the data in a signal you own; lesson 20 builds the transfer form with them, so you can compare the two on one app.

Since Angular 14 reactive forms are **typed**: each control's type is inferred from its initial value. **`FormBuilder`**, an injectable factory that builds groups from `{ name: [initialValue, validators] }`, has a `nonNullable` variant. A plain control can be `reset()` to `null`, so `fb.group({ amount: [0] })` gives a `FormControl<number | null>`; `fb.nonNullable.group(…)` resets to the initial value, giving `FormControl<number>`.

Figure 19.2 shows the two halves of the component and the one binding between them that matters.

```diagram
{
  "figure": "19.2",
  "caption": "The `FormControl` in the class holds the deposit's value and status; the input only mirrors it.",
  "look": "Look at where the `Validators` box sits: in the class, next to the control it guards. The template side only binds, which is why a spec can validate the form without inspecting a pixel.",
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

The two-way arrow is a **ControlValueAccessor**, the adapter between a DOM element and a control: for a number input it turns each `input` event into a number (or `null` when empty). The real component follows; `inject(FormBuilder)` works because `FormBuilder` is provided in the root injector, like your `AccountsStore`.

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
  imports: [ReactiveFormsModule, MoneyPipe],   // ← brings [formGroup], formControlName, (ngSubmit)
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

`getRawValue()` returns every value with the full type, `{ amount: number }`; `form.value` omits disabled controls, so it is `Partial<{ amount: number }>`.

:::yourturn Drop nonNullable
Change `this.fb.nonNullable.group(` to `this.fb.group(` and run `npx tsc -p apps/ledger-web/tsconfig.app.json --noEmit`. (a) What is the type of the `amount` control now? (b) Which line does the compiler reject, and with what message? (c) `nonNullable` is back. Can the control still hold `null` at runtime? Revert with `git checkout -- apps/ledger-web/src/app/accounts/deposit-form.ts` if you were working on a committed file.

---

(a) `FormControl<number | null>`: a plain control's `reset()` really does set it to `null`, so typed forms widen the type.

(b) The `toFixed` line. When we ran it: `deposit-form.ts(41,20): error TS2531: Object is possibly 'null'.`

(c) Yes. `nonNullable` is a promise about `reset()`, not about the browser. Emptying the number box makes the ControlValueAccessor write `null` into the control. `Validators.required` turns that into `{ required: true }`, the form becomes invalid, and `submit()` returns before `toFixed` runs. The type is honest about what *your* code can do; the validator covers what the *user* can do.
:::

:::docs https://angular.dev/guide/forms/typed-forms
"… this option affects the runtime behavior of your form when `.reset()` is called, and should be flipped with care."
:::

## Invalid is not the same as shown

The form now knows when `0` is wrong. The next question is when to *say* so. Showing an error whenever the form is invalid would greet Alice with red text before she typed anything, since `0` already fails `min(0.01)`. A good teller does not reject a blank slip the moment it is handed over; they wait until you hand it back, or insist on depositing.

Angular tracks those facts per control. A control is **dirty** once the user has changed its value (**pristine** before) and **touched** once the user has left the field, after a **blur** event (**untouched** before). Validity is recomputed after every change regardless. Ledger shows the field error only when the control is invalid and touched:

**`apps/ledger-web/src/app/accounts/deposit-form.html`**

```html
<form class="deposit" [formGroup]="form" (ngSubmit)="submit()" novalidate>   <!-- ← Angular validates, not the browser -->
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

  @if (form.controls.amount.touched && form.controls.amount.invalid) {   <!-- ← Figure 19.3's last row -->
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

`(ngSubmit)` is an output of the `[formGroup]` directive: it fires on the form's native `submit` event (button or Enter) and cancels the page reload. `novalidate` silences the browser's own validation bubbles. The `min="0.01"` attribute is more than a hint: Angular's `MinValidator` directive matches `input[type=number][min][formControlName]` and adds a second rule, but the checks look for `Validators.min(0.01)` in the class. The id `deposit-amount` and the classes `field-error`, `error`, `success` are part of the check contract.

:::worked Four keystrokes on a fresh form
Alice types `2`, then `5`, presses Tab, clears the box, and presses Enter. What are the control's value, status and flags after each event, and when does the red message appear?

**Solution.** Validators run on every change; `touched` changes only on blur.

| Event | `value` | status | dirty | touched | button | `.field-error` |
|---|---|---|---|---|---|---|
| render | `0` | `INVALID` (min) | no | no | disabled | hidden |
| type `2` | `2` | `VALID` | yes | no | enabled | hidden |
| type `5` | `25` | `VALID` | yes | no | enabled | hidden |
| Tab (blur) | `25` | `VALID` | yes | **yes** | enabled | hidden |
| clear | `null` | `INVALID` (required) | yes | yes | disabled | **shown** |
| Enter | `null` | `INVALID` | yes | yes | disabled | shown; no request |

The first row is question 1. A throwaway spec printed `{"min":{"min":0.01,"actual":0}}` at render and `{"required":true}` after `setValue(null)`. Look at the Tab row: validity did not change, only the flag that decides whether to speak.
:::

```diagram
{
  "figure": "19.3",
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

One case is left. Alice presses Enter without ever visiting the box: invalid and untouched, so the template stays silent. The first lines of `submit()` handle it: `markAllAsTouched()` sets every touched flag, and the message appears.

:::trap A disabled button is not a guard
`[disabled]` stops clicks on one button. Anything else that fires the form's `submit` event (a script, a test, Enter) reaches `submit()` anyway; the course spec does so on purpose. So `submit()` checks `this.form.invalid || this.pending()` itself. The button is a courtesy; the check in the class is the rule.
:::

:::yourturn Who makes the message appear?
Delete the line `this.form.markAllAsTouched();` and run `npx nx test ledger-web --include='**/*.lesson-19.spec.ts' --output-style=static`. Predict first: which of the four tests fails, and does any request get sent? Restore the line afterwards.

---

One test fails: `does not call the API when the form is invalid`. When we ran it the report said `AssertionError: expected null not to be null` and `Tests 1 failed | 3 passed (4)`. The guard still returned early, so `http.expectNone(…)` passed: no request was sent. What failed is the next line, `expect(el.querySelector('.field-error')).not.toBeNull()`. The control was invalid but untouched, so the template never rendered the message. The guard prevents the wrong request; `markAllAsTouched()` explains the refusal.
:::

Ledger is **zoneless**: Angular repaints after template events and signal writes, so `pending`, `error` and `lastDeposit` are signals, not plain fields.

## A number in the form, a string on the wire

The form now refuses `0` and accepts `25`. Next, what leaves the browser. The response gets a type mirroring lesson 11's `TransactionResponse`, and lesson 17's adapter gains one method:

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

**`apps/ledger-web/src/app/accounts/accounts-api.ts`** (new method; `Transaction` imported at the top)

```ts
import { Transaction } from '../transactions/transaction';
// …
  /** `amount` is already a money string ("25.00"): the caller formats, the wire never sees a float. */
  deposit(id: number, amount: string): Observable<Transaction> {
    return this.http.post<Transaction>(`${this.base}/${id}/deposits`, { amount });   // ← { amount } is { amount: amount }
  }
```

The signature says `amount: string` because lesson 11 made money a JSON string: a JavaScript number is binary floating point, and most decimal amounts are not exactly representable. `(1.005).toFixed(2)` is `"1.00"` in Node 24, because the stored double is slightly below 1.005. A two-decimal string says exactly which amount Alice meant; Jackson turns it into a `BigDecimal` on the other side.

:::keyidea Money crosses the wire as a string
Inside the browser the amount is a `number`, which is what the input produces and `Validators.min` compares. At the boundary it becomes a two-decimal string, once, in `submit()`, and the adapter's signature makes any other route a compile error. Strings in, `BigDecimal` behind, strings out.
:::

Figure 19.4 follows the 25 across the layers and the receipt back.

```diagram
{
  "figure": "19.4",
  "caption": "The deposit is a number until `submit()`, a string from `AccountsApi` to Spring, and a `BigDecimal` only inside the backend.",
  "look": "Look at the crimson message: it is the only place the amount is on the network, and it is a string there. The dashed answers coming back carry the new balance, which is all the page needs.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "infra", "label": "dev server / database" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "accent", "label": "on the wire" },
    { "line": "dashed", "label": "answer" }
  ],
  "actors": [
    { "id": "form", "label": "DepositForm", "sub": "amount 25", "role": "frontend", "mono": true },
    { "id": "api", "label": "AccountsApi", "sub": "HttpClient.post", "role": "frontend", "mono": true },
    { "id": "dev", "label": "dev server", "sub": ":4200 proxy", "role": "infra" },
    { "id": "ctl", "label": "Controller", "sub": "@PostMapping", "role": "backend" },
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
Alice types `25` and presses Deposit. Trace the amount through every representation until the new balance is on screen.

**Solution.** Each row is a different program holding the value.

| Where | Holds | As |
|---|---|---|
| `<input type="number">` | `"25"` | DOM text |
| `amount` control | `25` | `number` (ControlValueAccessor) |
| `submit()` | `"25.00"` | `string` (`toFixed(2)`) |
| request body | `{"amount":"25.00"}` | JSON |
| `DepositRequest` in Spring | `25.00` | `BigDecimal` |
| response | `"balanceAfter":"125.00"` | JSON string |
| `AccountsStore` | `{ id: 1, …, balance: '125.00' }` | `Account` |

We sent this body with `curl` to a running backend: `201`, `{"id":2,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"150.00",…,"reference":"DEP-B8FCEA48"}` (150.00 because an earlier deposit had run). `{"amount":25}` also got a `201`: `DepositRequest` binds a string or a number into `BigDecimal`. The string is Ledger's contract, not Spring's limitation, so the spec checks it.
:::

:::yourturn Why not String()?
(a) Replace `.toFixed(2)` with a call to `String(…)` around the amount and run the lesson-19 spec. Which test fails, and with what message? (b) What do `toFixed(2)` and `String` produce for `25.5`? (c) Spring accepts the result of (a). Why is the spec right to fail anyway? Revert the change before you continue.

---

(a) `POSTs the amount as a money string and updates the store from balanceAfter`. When we ran it: `AssertionError: expected { amount: '25' } to deeply equal { amount: '25.00' }`.

(b) `"25.50"` and `"25.5"`. Only one of them has the two decimals the contract promises.

(c) The spec is the frontend's half of the contract "money is a two-decimal string" (lesson 11, and the OpenAPI file in lesson 23 declares it `type: string, format: number`). That Spring is lenient today does not make `"25"` a valid amount in the contract; a stricter backend, or another client reading these requests, would be entitled to reject it.
:::

On `201`, `submit()` calls `store.upsert({ ...this.account(), balance: transaction.balanceAfter })`, replacing Alice's entry with a new object. The store's signal changes, the page's `computed` re-derives, and the balance changes. No `GET /api/accounts/1` is needed: the server already said what the new balance is (Figure 19.5).

```diagram
{
  "figure": "19.5",
  "caption": "After the 201 the form writes the new balance into the shared store, and the page re-renders from the store without asking the server again.",
  "look": "Look at the dashed `AccountsApi.get` box in (b): it is never called. The only change between the panels is the crimson upsert arrow and the value it carries.",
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
    { "title": "(b) after `201 { balanceAfter: '125.00' }`", "spec": { "type": "boxes",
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
Delete the `this.store.upsert(…)` line and run the lesson-19 spec. (a) What does it report? (b) On the running app, what does Alice see after a successful deposit, and what would make the right balance appear? Restore the line.

---

(a) One failure in the money-string test: `AssertionError: expected '100.00' to be '125.00'`, from `store.accounts().find((a) => a.id === 1)?.balance`. The request was correct; the store was never told.

(b) The green line "Deposited $25.00 — new balance $125.00." (it reads `lastDeposit`), and directly above it the old Balance, `$100.00`, because the page reads the store. Reloading the page refetches the account through lesson 18's `toObservable(this.id)` pipeline and shows `$125.00`. Two numbers on one screen that disagree is the bug a single source of truth exists to prevent.
:::

:::tryit Watch one deposit cross the wire
Run the backend (`cd apps/ledger-api && ./mvnw -pl ledger-app -am spring-boot:run`) and `npx nx serve ledger-web`, open `http://localhost:4200/accounts/1`, open the developer tools on the Network tab, and deposit `25`.

**Predict first.** How many requests follow the click, with what payload and status? Does the balance change before or after the response?

**Where to look.** Filter the Network tab by `deposits`: one `POST`, payload `{"amount":"25.00"}`, status `201`, `balanceAfter` in the response. Clear the filter: no `GET /api/accounts/1` follows. The balance changes when the response arrives, because `upsert` runs in `next`.
:::

## The server's sentence is in the body, not in the message

The client's rules are a convenience; the server's are the law, and it can refuse for reasons the browser cannot know. Lesson 06 made every Spring error an RFC 9457 **ProblemDetail**: a JSON body with `type`, `title`, `status`, `detail` and, for validation failures, an `errors` array. The form must show that body's words.

When a request fails, `HttpClient` calls `error` with an **`HttpErrorResponse`**. Its `message` is Angular's own sentence, built from URL and status; `status` is the number; `error` is the **parsed response body**, here the ProblemDetail. Only the last contains the bank's sentence (Figure 19.6).

```diagram
{
  "figure": "19.6",
  "caption": "An `HttpErrorResponse` carries Angular's sentence in `message` and the server's `ProblemDetail` in `error`; only the second reaches the red banner.",
  "look": "Look at the dashed arrow to `message`: it is the property that is easiest to read and it never mentions the amount. The crimson path runs through `error`, the parsed body.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "failure", "label": "the failed request" },
    { "role": "frontend", "label": "Angular code" },
    { "line": "dashed", "label": "not shown to Alice" },
    { "line": "accent", "label": "the server's words" }
  ],
  "nodes": [
    { "id": "err", "label": "HttpErrorResponse", "sub": "status 400", "role": "failure", "mono": true, "x": 0, "y": 70, "w": 140, "h": 44 },
    { "id": "msg", "label": "message", "sub": "Http failure response … 400", "role": "neutral", "mono": true, "x": 250, "y": 0, "w": 270, "h": 44 },
    { "id": "body", "label": "error (the body)", "sub": "ProblemDetail · detail · errors[]", "role": "failure", "mono": true, "x": 250, "y": 70, "w": 270, "h": 44 },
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

The helper that picks the right property lives in `shared/` because lesson 20's transfer form reuses it:

**`apps/ledger-web/src/app/shared/problem-detail.ts`**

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

`body is ProblemDetail` is a **type predicate**: a `true` result narrows `body` to `ProblemDetail` in the caller, as `isinstance()` does for a typed Python checker. The shape check matters: with the backend stopped, lesson 17's proxy answers `502` with a plain-text body.

:::worked The 400 the form never sends
The form never sends `0.00`, so we sent it with `curl`. What does Spring return, and what does `problemMessage` make of it?

**Solution.** The response, status `400`:

```json
{"detail":"One or more fields are invalid.","instance":"/api/accounts/1/deposits","status":400,"title":"Validation failed","type":"https://ledger.dev/problems/validation-failed","errors":[{"field":"amount","message":"amount must be at least 0.01"}]}
```

| Step | Value |
|---|---|
| `error instanceof HttpErrorResponse` | `true` |
| `isProblemDetail(error.error)` | `true` (has `title` and `status`) |
| `problem.detail` | `One or more fields are invalid.` |
| `fieldErrors` | `amount: amount must be at least 0.01` |
| joined with ` — ` | `One or more fields are invalid. — amount: amount must be at least 0.01` |

The `type` is an identifier, not a page; RFC 9457 does not require it to resolve. Fed this body in a throwaway spec, `problemMessage` returned the last row; a `502` with a text body returned the fallback, `The deposit could not be completed.`
:::

:::trap err.message is not the server's message
`err.message` reads like an explanation, so it is the first thing people print. For an `HttpErrorResponse` it is Angular's summary of URL and status, identical for every `400` this endpoint returns. The server's explanation is in `err.error`, once you have checked it is a ProblemDetail.
:::

:::yourturn Read the wrong field
In the `error` callback, replace the `problemMessage(…)` call with `(err as Error).message` and run the lesson-19 spec. Which test fails, and what does it print? Restore the line.

---

`shows the ProblemDetail detail when the server answers 400`. When we ran it: `AssertionError: expected 'Http failure response for /api/accoun…' to contain 'Amount must be positive'`, with `Received: "Http failure response for /api/accounts/1/deposits: 400 Bad Request"`. The spec flushes its own ProblemDetail whose `detail` is `Amount must be positive`; the banner showed Angular's sentence instead. The store test in the same spec still passed: the error path never touched the store, which is correct.
:::

The detail page hosts the form: import `DepositForm`, add it to the page's `imports` array, and render it once the account is known:

**`apps/ledger-web/src/app/accounts/account-detail-page.html`** (inside `@if (account(); as account)`, after `</dl>`)

```html
  <ledger-deposit-form [account]="account" />   <!-- ← the account from the store, not from the route -->
```

## Your task

:::recipe
Work in `apps/ledger-web/src/app/`. Starting the lesson adds the course spec `accounts/deposit-form.lesson-19.spec.ts`.

1. **Types.** Create `transactions/transaction.ts` and `shared/problem-detail.ts` as listed.
2. **Adapter.** Add `deposit(id: number, amount: string): Observable<Transaction>` to `accounts/accounts-api.ts`.
3. **Form.** Create `accounts/deposit-form.ts` and `accounts/deposit-form.html` as listed.
4. **Styles (optional).** `accounts/deposit-form.css`, e.g. `.field-error { color: #c8102e; margin: 0; }`.
5. **Host it.** Add `DepositForm` to the detail page's `imports` and render `<ledger-deposit-form [account]="account" />` after `</dl>`.
6. **Run the spec** (`--include` is a glob): `npx nx test ledger-web --include='**/*.lesson-19.spec.ts' --output-style=static`.
7. **Try it live** as in the Try-it box.
8. Press **Check my work** (or `npm run check -- 19 --repo practice`).
:::

Checked: `npx nx test ledger-web --include='**/*.lesson-19.spec.ts' --skip-nx-cache --output-style=static` → `Test Files 1 passed (1) · Tests 4 passed (4)`.
Checked: `npx nx run-many -t test --output-style=static` → `Successfully ran target test for 2 projects` (ledger-web: 9 spec files, 30 tests; ledger-api: `BUILD SUCCESS`).

The checks run the lesson-19 spec, every project's tests, and a shape check for what the spec cannot see: `nonNullable.group(` with both validators, no `HttpClient` or `ngModel` in the form, the `deposit(id: number, amount: string)` signature, the two types, and `<ledger-deposit-form` on the detail page.

:::answers
1. A blur. The control is invalid from the first render (`0` fails `min(0.01)`), hence the disabled button, but `.field-error` needs invalid **and touched**, and touched needs a blur or `markAllAsTouched()`.
2. The contract says money is a two-decimal string, and the spec enforces the frontend's half: `String(25)` is `"25"`, `(25).toFixed(2)` is `"25.00"`. Spring's leniency does not make `"25"` valid.
3. In `err.error`, the parsed response body: a ProblemDetail whose `detail` and `errors[]` give `One or more fields are invalid. — amount: amount must be at least 0.01`. `err.message` is Angular's sentence and never contains it.

*The browser decides when to speak; the server decides what is true.*
:::

## Takeaways

1. A reactive form is a typed model in the class (`FormControl`s with validator functions) that the template binds to; `nonNullable` keeps `reset()` from introducing `null`.
2. Validity and visibility are separate: show a field error when it is invalid and touched, call `markAllAsTouched()` when a submit is refused, and re-check validity in `submit()` because a disabled button is not a guard.
3. Convert money to a two-decimal string at the boundary, update the shared store from the response, and read a failure's explanation from `HttpErrorResponse.error` after checking it is a ProblemDetail.

## Suggested reading

- [Angular — Forms overview](https://angular.dev/guide/forms): reactive versus template-driven, and when each fits.
- [Angular — Reactive forms](https://angular.dev/guide/forms/reactive-forms): grouping controls, `FormBuilder`, `(ngSubmit)`.
- [Angular — Typed forms](https://angular.dev/guide/forms/typed-forms): `number | null`, `nonNullable`, `value` versus `getRawValue()`.
- [Angular — Validating form input](https://angular.dev/guide/forms/form-validation): built-in validators; check dirty or touched before showing errors.
- [Angular — HTTP: making requests](https://angular.dev/guide/http/making-requests): handling request failure; the backend's body is the error's `error`.
