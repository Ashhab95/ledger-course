---
id: "23"
slug: "23-signal-forms-transfer"
title: "Signal Forms: the transfer form"
phase: 3
minutes: 90
format: 3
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
prereqs: ["22", "21", "19", "15"]
figures: 6
deferred:
  - { what: "why the course test waits one extra tick before checking the page (`settle()`), and testing forms in general", where: "lesson 25" }
  - { what: "hand-copied `TransferRequest` / `TransferResponse`, replaced by types generated from the contract", where: "lesson 29" }
  - { what: "whether the person sending really owns account 1 (the officer compares the card with the account)", where: "lesson 34" }
---

After lesson 22, Alice can deposit money from her account page: a reactive form holds the slip, refuses an amount below 0.01 before anything is sent, sends the amount as a two-decimal string, and shows the bank's rejection slip when the server says no. The server has offered a second action since lesson 15, the transfer: `POST /api/transfers` moves money between two accounts in one database transaction, and refuses with 422 when the sender is short. No page can send it yet; lesson 15 parked "the Angular transfer form, and how it shows a 422 refusal to Alice" for this lesson. After it, Ledger has a Transfer page where Alice sends 40.00 to Bob, where a transfer from Bob to Bob is refused before any request leaves, and where Bob's attempt to send 75.00 with 50.00 in his account comes back with the officer's refusal printed on the slip. That refused 75.00 is the example the lesson follows.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "angular",
  "builtThrough": "23",
  "figure": "23.1",
  "caption": "The transfer form is the second slip on the counter, in the same Angular box as the deposit form, and its most interesting refusal comes from the service four boxes further down.",
  "look": "Look at the distance between the crimson box and the service. The form can check the slip's shape; only the service can know Bob's balance, so the refusal that matters most has to travel all the way back up."
}
```

Figure 23.1 is the same picture lesson 22 opened with: the Angular app in crimson. The box does not change today. What changes is the tool used inside it: this form is built with Angular's second form API, and the first section says honestly why the course shows two.

## Why a second form API

Angular has two current ways to build a form model, and you will meet both. **Reactive forms**, which lesson 22 used, are what most existing Angular code is written with; if you join a team with an Angular app today, its forms are probably reactive. **Signal Forms** are the newer API, built on the signals of lesson 19, and Angular's own comparison page lists them as "Stable (v22+)". That page also says when to pick each: Signal Forms when "You're building new signal-based applications (Angular v22+)", reactive forms when "You're working on an existing reactive forms codebase".

So the course shows both, on purpose. Ledger is a new signal-based application, so Signal Forms are the natural choice for it; but you will read reactive forms in other people's code, and an assistant will often write them for you because most of the code it learned from uses them. You need to recognise both and see that they express one idea.

That idea is lesson 22's: a form is a model of the slip, kept in the class, which knows what is written, whether it is acceptable, and how far the person has got. The table lines up the two APIs against it. You do not need to memorise either column; the names are lookup.

| The idea (lesson 22) | Reactive forms (deposit) | Signal Forms (transfer) |
|---|---|---|
| where the slip's data lives | inside the form object (`FormGroup`) | in a signal you declare yourself |
| one box of the slip | a `FormControl` | a field of the form |
| the rules | validators passed to each control | one schema function listing every rule |
| value, valid, errors, touched | properties of the control | signals on the field: `value()`, `valid()`, … |
| connecting an input | `formControlName="amount"` | `[formField]="transferForm.amount"` |
| sending the slip | your own `submit()` method | a submission action the form runs for you |
| where the checks run | in Alice's browser: a courtesy | in Alice's browser: a courtesy |

The last row is the one that does not change, and the one most worth keeping. Whichever API builds the slip, the rules it checks run on Alice's computer and decide nothing. Lesson 22's three gates still hold: the form, then the clerk (400), then the officer (404 or 422).

## The slip is yours; the form is laid over it

The first row of the table is the real difference. In lesson 22 the slip belonged to the form object: to know the amount, `submit()` had to ask the form for it with `getRawValue()`. Signal Forms turn that around. You keep the slip's data in an ordinary writable signal, the **model**, and Angular lays the form over it like a transparent sheet. The sheet marks lines in red when a rule fails and lights a "processing" lamp while the slip is at the window, but it keeps no copy of what is written: write on the sheet and you are writing on the slip; change the slip and the sheet shows it.

Here is the transfer slip as a model. Before Bob types anything there is no account and no amount, and the model says so honestly: each field is a number or `null`, and null means "nothing typed yet".

```ts
interface TransferModel {
  fromAccountId: number | null;
  toAccountId: number | null;
  amount: number | null;
}

protected readonly model = signal<TransferModel>({ fromAccountId: null, toAccountId: null, amount: null });
protected readonly transferForm = form(this.model, /* the rules, next section */);
```

The call to `form` builds what the docs call a **field tree**: an object shaped like the model, with one field per property, so the amount field is the tree's amount property.

Each field is a function, and calling it returns the field's state as signals, the four facts of lesson 22's table:

| Read | Gives |
|---|---|
| `transferForm.amount().value()` | what is written in the amount box |
| `transferForm.amount().valid()` and `.errors()` | whether it passes its rules, and what is wrong |
| `transferForm.amount().touched()` | whether Bob has been in the box and left |
| `transferForm()` | the same facts for the whole slip: the form is a field too |

On the page, `[formField]="transferForm.amount"` connects an input to a field in both directions, the same job `formControlName` did in lesson 22. Typing into the box writes `model().amount`; setting the model changes what the box shows.

```diagram
{
  "figure": "23.2",
  "caption": "Reactive forms keep the slip's value inside the form object; Signal Forms keep it in your own signal and lay the form over it.",
  "look": "Look at the bottom box on each side. On the left your code has to ask the form object for the value; on the right the value already lives in a signal you declared, and the form only writes through to it.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "box": "accent", "label": "the slip you own" }
  ],
  "left": { "title": "Reactive (deposit, L22)", "spec": {
    "type": "stack",
    "layers": [
      { "label": "<input formControlName>", "role": "frontend", "mono": true },
      { "label": "FormControl", "sub": "owns the value and rules", "role": "frontend", "mono": true },
      { "label": "submit()", "sub": "asks form.getRawValue()", "role": "frontend", "mono": true }
    ],
    "arrows": [
      { "from": 0, "to": 1, "label": "writes" },
      { "from": 1, "to": 2, "label": "read on demand" }
    ]
  } },
  "right": { "title": "Signal Forms (transfer, L23)", "spec": {
    "type": "stack",
    "layers": [
      { "label": "<input [formField]>", "role": "frontend", "mono": true },
      { "label": "transferForm", "sub": "field tree: state signals", "role": "frontend", "mono": true },
      { "label": "model = signal(…)", "sub": "the value: yours", "role": "frontend", "mono": true, "accent": true }
    ],
    "arrows": [
      { "from": 0, "to": 1, "label": "writes" },
      { "from": 1, "to": 2, "label": "writes through" }
    ]
  } }
}
```

:::keyidea The model is yours; the form is a view over it
In Signal Forms the slip's data is a signal you declare. `form(model, rules)` lays a field tree over it whose fields read and write through to that signal and add state of their own (valid, errors, touched, submitting). There is nothing to copy out of the form: the model already holds what Bob typed.
:::

:::yourturn Write on the slip
Imagine two lines in the component, run after the form is built:

```ts
this.model.set({ fromAccountId: 2, toAccountId: 1, amount: 75 });
// … later
this.transferForm.toAccountId().value.set(3);
```

(a) What do the three boxes on the page show after the first line? (b) What does the model hold after the second? (c) In lesson 22's reactive form, which object would you have had to change to get the effect of (a)?
---
(a) 2, 1 and 75. The inputs show the fields' values, and the fields' values are the model's properties, so the boxes follow the signal.

(b) `{ fromAccountId: 2, toAccountId: 3, amount: 75 }`. Writing through a field writes into the model. A throwaway test checked the same write-through on a two-field form: setting the field to 3 made the model `{"from":2,"to":3}`.

(c) The form object itself (`this.form.setValue(…)` or `patchValue(…)` in reactive forms): there, the controls own the values, and an object of your own would not be connected to any input.
:::

### The types and the transfers desk

Before the rules, two small pieces that mirror lesson 22's. The request and the reply get TypeScript types, copied by hand from lesson 15's Java records (lesson 29 replaces these copies with generated ones):

```ts apps/ledger-web/src/app/transfers/transfer.ts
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

Notice that `TransferRequest` is not the model. The request has no nulls and its amount is a string, because by the time it is sent the slip is complete and the amount has crossed the edge, exactly as in lesson 22. The model is the slip while it is being filled in; the request is the slip as it leaves.

The transfers desk is a twin of lesson 20's accounts desk, `AccountsApi`: one class, one method, one URL, and the only place in the frontend that knows the transfer address.

```ts apps/ledger-web/src/app/transfers/transfers-api.ts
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

## Rules in one place, re-run when what they read changes

The transfer slip has four rules. Each of the three boxes must be filled in; the amount must be at least 0.01; and the two accounts must differ. The first rules each concern one box. The last concerns two, and it is the interesting one: a note under To that must appear or disappear when Bob edits From.

Signal Forms list every rule in one **schema function**, the second argument of the `form` call. Angular calls it once, when the form is built.

It hands the function a `schemaPath`: an object shaped like the model whose properties name the fields without holding their values, the way a column heading names a column. Each line of the function attaches one rule to one named field:

```ts
(schemaPath) => {
  required(schemaPath.fromAccountId, { message: 'Enter the account to debit' });
  required(schemaPath.toAccountId, { message: 'Enter the account to credit' });
  required(schemaPath.amount, { message: 'Enter an amount' });
  min(schemaPath.amount, 0.01, { message: 'Amount must be at least 0.01' });
  validate(schemaPath.toAccountId, ({ value, valueOf }) =>
    value() !== null && value() === valueOf(schemaPath.fromAccountId)
      ? { kind: 'sameAccount', message: 'Accounts must differ' }
      : null,
  );
}
```

The first four lines use ready-made rules, and their names and options are lookup. One detail of the required rule is worth knowing, because it differs from what you might guess: it treats null, an empty string and a few other values as empty, but 0 counts as written. So an amount of 0 passes the required rule and fails the minimum, and Bob sees "Amount must be at least 0.01" rather than "Enter an amount".

The last line is a rule of your own. `validate` attaches a check function to the To field. The function receives the field's current value as `value()` and can read any other field with `valueOf(…)`.

The braces in its parameter list, `({ value, valueOf })`, pick those two named pieces out of the one object Angular passes in, as if Python unpacked two attributes into two variables in one step. JavaScript calls it destructuring; the action below does the same after `const`.

It returns an error object when the rule fails, and null when it passes. The error object has two parts: a kind, a short machine name such as sameAccount, and a message, the sentence Bob reads.

Now the mechanism that makes the cross-field rule work, and it is one you already own from lesson 19. A rule runs the way a `computed` does: Angular records every signal it reads while it runs, and runs it again when any of them changes. The rule on To reads To through `value()` and From through `valueOf()`. So a change to either box re-runs it, and the note under To can disappear although nobody touched To.

:::worked From 2 to 2, then 1
A cut-down version of the rule on a model with two fields, from and to, both starting at 1. The model is then set to from 1, to 2; and then only from is changed to 2. What do the To field's errors hold after each step?

**Solution.** Re-run the rule whenever either value it read changes.

| After | model | the rule reads | To's errors |
|---|---|---|---|
| the form is built | `{1, 1}` | to 1, from 1 | `[{ kind: 'sameAccount', message: 'Accounts must differ' }]` |
| model set to `{1, 2}` | `{1, 2}` | to 2, from 1 | `[]` |
| only from changed to 2 | `{2, 2}` | to 2, from 2 | `[{ kind: 'sameAccount', … }]` |

A throwaway test printed exactly these three results. Look at the last row: only From changed, and the error on To came back.
:::

```diagram
{
  "figure": "23.3",
  "caption": "The rule attached to To reads From as well, so editing From alone re-runs it and clears the note under To.",
  "look": "Look at the To field: its value is 2 in both panels. Only the From value changes, and the crimson arrow from From to the rule is why the note under To disappears without anyone touching To.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [
    { "role": "frontend", "label": "field state" },
    { "role": "failure", "label": "note shown" },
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

:::yourturn Why the null check?
The rule starts with `value() !== null &&`. Remove that part, open a fresh form and press Send money without typing anything. Predict the list of red notes, then compare with the solution. Does the lesson's test notice? Put the check back.
---
With the check, a throwaway test printed the notes `["Enter the account to debit", "Enter the account to credit", "Enter an amount"]`. Without it: `["Enter the account to debit", "Enter the account to credit", "Accounts must differ", "Enter an amount"]`. Two empty boxes are both null, and null equals null, so the rule claims that two accounts that do not exist are the same one.

The lesson's test still passed, 4 of 4: none of its tests submits an empty form. A passing test only proves what it asks. This is also the kind of slip an assistant's code makes: a rule that is right for every filled-in form and wrong for the empty one. Lesson 25 is about writing tests that ask more.
:::

### The rules a form cannot have

One rule is missing from the schema, and it is the one Bob is about to break: "the sender has enough money". No rule on the slip can check it. The slip knows what Bob wrote, not what is in the ledger book; and even if the page had loaded Bob's balance, that number could be out of date by the time the slip reaches the window, and Bob could skip the page anyway (lesson 22). Lesson 15 put this rule where it belongs, in the officer's hands. The table follows Bob's attempts through the three gates.

| Bob's slip | Refused by | What comes back |
|---|---|---|
| From 2, To 2, 25.00 | the form (same-account rule) | nothing is sent; "Accounts must differ" under To |
| From 2, To 1, 0 | the form (min rule) | nothing is sent; "Amount must be at least 0.01" |
| same as the first row, sent with `curl` | the officer, before fetching accounts | 400, `Cannot transfer from account 2 to itself` |
| From 2, To 99, 25.00 | the officer: no such account | 404 |
| From 2, To 1, 75.00 | the officer: Bob holds 50.00 | **422**, insufficient funds |

The same-account rule appears twice, once as a courtesy in the form and once, binding, in the service; it is lesson 22's lesson applied to a new rule. The last row has no courtesy copy at all. Its only gate is behind the glass, so the form must be ready to receive the refusal and show it. That is what the next section builds.

## Sending is part of the form's life

In lesson 22, sending was your own business: `submit()` checked validity, kept a `pending` signal, subscribed to the request, and put the server's sentence into an `error` signal. Signal Forms take that whole sequence into the form, so that "being at the window" becomes part of the slip's state, with a place to put the reply.

It works in four steps, and each one is something lesson 22 did by hand.

1. On the page, `<form [formRoot]="transferForm">` hands the HTML form to Signal Forms. When the form is submitted (the button or the Enter key), it switches off the browser's own validation and cancels the page reload, as lesson 22's form attributes did.
2. It marks every field as touched, so any hidden note appears. That is lesson 22's `markAllAsTouched()`.
3. If any rule fails, it stops: "When validation fails, the `action` function does not run", in the docs' words. That is lesson 22's guard.
4. Otherwise it calls the **submission action**, a function you supplied, and while that action is running the whole form's `submitting()` signal is true. That is lesson 22's `pending`.

The action is the part you write. It is an async function, the same idea as an async function in Python: it can await something slow, such as a reply from the server, and it returns a **Promise**, JavaScript's object for "a result that will exist later".

Whatever the action finally returns tells the form how the trip went. Return nothing, and the submission counts as a success. Return an error object with a kind and a message, and the form attaches that error to the slip, next to the errors of its own rules.

That last sentence is how the officer's refusal gets back onto the slip. Here is the action from Ledger's transfer form:

```ts
action: async (field) => {
  const { fromAccountId, toAccountId, amount } = field().value();
  if (fromAccountId === null || toAccountId === null || amount === null) return; // unreachable: required() gates submission
  let receipt: TransferResponse;
  try {
    receipt = await firstValueFrom(
      this.transfers.transfer({ fromAccountId, toAccountId, amount: amount.toFixed(2) }),
    );
  } catch (error: unknown) {
    return { kind: 'server', message: problemMessage(error, 'The transfer could not be completed.') };
  }
  this.lastTransfer.set(receipt);
  field().reset({ ...EMPTY_TRANSFER }); // clears touched/dirty and puts the model back to empty
  this.refreshBalances(); // two balances changed, so reload the list instead of guessing
  return;
},
```

Read it in the order things happen.

| Part | What it does |
|---|---|
| the slip | `field().value()` is the model's current value. The `if … === null` line is for the compiler, not for Bob: the model's type allows null, and TypeScript cannot know that the required rules have already ruled it out. |
| the trip | `this.transfers.transfer(…)` is the transfers desk's Observable (lesson 20), with the amount turned into a two-decimal string at the edge, as in lesson 22. `firstValueFrom` comes from RxJS, the library behind Observables, and turns that Observable into a Promise of its first value, so the action can `await` it. If the server answers with an error status, the Promise fails, and `await` throws the `HttpErrorResponse` into the `catch`. |
| the refusal | The `catch` turns the failed reply into an error object of kind server, using lesson 22's `problemMessage` to find the bank's words in the rejection slip. Returning it is what puts it on the slip. |
| the success | Keep the receipt for a green line, reset the slip to empty (which also clears touched and dirty), and reload the balances. |

By default the form attaches a returned error to the field that was submitted, here the whole form, so the refusal sits on the root of the field tree: `transferForm().errors()`. The template shows those in a red banner. Figure 23.4 shows the field tree just after Bob's 75.00 was refused.

```diagram
{
  "figure": "23.4",
  "caption": "After the 422, every box of Bob's slip is valid and the refusal sits on the slip as a whole, where the action's returned error was attached.",
  "look": "Look at the three child fields: all valid, no errors. Only the root is invalid, because the server's error was attached to the field that was submitted, and the template prints the root's errors as the red banner.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "field state (signals)" },
    { "role": "failure", "label": "shown to Bob" },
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

A refusal attached this way is not permanent. The docs say a submission error clears when the person edits the field it is attached to; we saw the banner go as soon as Bob changed his amount. And if you wanted the refusal under one particular box instead of in the banner, the action could return it with a `fieldTree` property naming that field, for example the amount. Ledger keeps it in the banner, because "you are short by 25.00" is about the whole transfer, not one box.

:::keyidea The action returns its errors
A submission action is a function from "a valid slip" to "a Promise of what went wrong, if anything". It runs only when the slip passes its own rules, `submitting()` is true while it runs, and an error it returns is attached to the slip. That is how a refusal only the officer could make (422) arrives on the form, next to the courtesy notes the form makes itself.
:::

:::worked Bob's 75.00, step by step
Bob (account 2, balance 50.00) types 2 into both account boxes and moves on, fixes To to 1, enters 75 and sends; the server refuses; he changes the amount to 40. Trace the model, the form's state and the screen. (The 422 body is the one the course test plays back.)

**Solution.** States printed by a throwaway test against the answer key:

| Step | Event | model | Form state | Screen |
|---|---|---|---|---|
| 1 | From 2, To 2, Tab | `{2, 2, null}` | To's errors: sameAccount; the form is invalid | "Accounts must differ" under To |
| 2 | To 1, amount 75 | `{2, 1, 75}` | no field has errors; the form is valid | no notes |
| 3 | submit | unchanged | `submitting()` true | the button reads "Sending…" |
| 4 | the action awaits | unchanged | body `{"fromAccountId":2,"toAccountId":1,"amount":"75.00"}` | unchanged |
| 5 | the 422 arrives | unchanged | root errors: `server`, "Insufficient funds: account 2 is short by 25.00"; `submitting()` false; children clean | the red banner |
| 6 | amount edited to 40 | `{2, 1, 40}` | root errors empty; valid | the banner is gone |

Look at step 5: every box is valid and the slip as a whole is not. That is Figure 23.4.
:::

Figure 23.5 puts the same run on a time axis, which shows what `submitting()` is for.

```diagram
{
  "figure": "23.5",
  "caption": "submitting() is true exactly while the action's Promise is pending, and the root error exists from the 422 until the next edit.",
  "look": "Look at the stretch between \"submit\" and \"422\": the button is greyed out for exactly that stretch, so a double click cannot send the same transfer twice.",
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

### Why the action must await

There is a tempting way to write the action that looks right and is not, and it comes straight from lesson 22: call `subscribe` on the desk's Observable with an `error` callback, and return the error object from that callback. Figure 23.6 shows why it cannot work.

```diagram
{
  "figure": "23.6",
  "caption": "An action that awaits the request returns the server's error to the form; an action that subscribes returns before the request has even left.",
  "look": "Look at the crimson return in (b): the action ends at once with nothing, which the form records as success. The error callback's return value later loops back into the action, where nobody is waiting for it.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot" },
    { "line": "dashed", "label": "reply, later" }
  ],
  "panels": [
    { "title": "(a) await firstValueFrom(…): the form waits", "spec": { "type": "sequence",
      "actors": [
        { "id": "form", "label": "transferForm", "sub": "submit", "role": "frontend", "mono": true },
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
    { "title": "(b) subscribe({ error }): the form does not wait", "spec": { "type": "sequence",
      "actors": [
        { "id": "form", "label": "transferForm", "sub": "submit", "role": "frontend", "mono": true },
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
Inside a subscribe call with an error callback, a return statement belongs to the callback, which RxJS calls later and whose result it ignores. The action itself reaches its end at once and returns nothing, which the form treats as a successful submission, so the banner never appears. Keep the request inside the action: await it inside `try … catch`, and return the error from the action's own body. When an assistant writes a submission action for you, this is the first thing to check.
:::

:::yourturn Subscribe inside the action
Replace the `try … catch` block with a call to `this.transfers.transfer(…).subscribe({ next: …, error: (error) => ({ kind: 'server', message: problemMessage(error, '…') }) })` and run the lesson's test. (a) Predict which test fails, and why that one. (b) Why does the success test still pass? Put the original block back.
---
(a) The test of the 422. When we ran it:

```terminal
 FAIL  ledger-web … > TransferForm (lesson 23) > shows the server problem when the transfer is rejected (422 insufficient funds)
AssertionError: the given combination of arguments (undefined and string) is invalid for this assertion
      Tests  1 failed | 3 passed (4)
```

The test looked for the red banner's text and found no banner at all (undefined): the error object was returned to RxJS, not to the form.

(b) On success the `next` callback still keeps the receipt, resets the slip and reloads the balances, and the test checks those effects. The bug shows only on the failure path, which is why the test has a failure case.
:::

### After a success: two balances changed

A deposit changes one account, and its reply carries that account's new balance, so lesson 22 wrote it straight into the store. A transfer changes two. The reply does carry both new balances, but rebuilding two accounts from a receipt means guessing at the store's shape, and one request for the account list is cheap.

So the action calls `refreshBalances()`, a small method of the component that asks lesson 20's accounts desk for every account and replaces the store's list with the answer. Every page that reads the store repaints, including the list of balances on the transfer page itself.

:::yourturn Forget the refresh
Delete the `this.refreshBalances();` line in the action and run the lesson's test. What fails, with what message?
---
The success test: `Error: Expected one matching request for criteria "Match method: GET, URL: /api/accounts", found none.` The test expects the account list to be fetched again after the 201. Without it, the store keeps Alice at 100.00 and Bob at 50.00 after money has moved, the same "two numbers on one screen disagree" bug as lesson 22's missing `upsert`.
:::

## The component and its page

Here is the whole class. You have now seen every part of it; the new lines are the imports from `@angular/forms/signals`, the model, and the `form(…)` call with its three arguments: the model, the rules, and the options that carry the action.

```ts apps/ledger-web/src/app/transfers/transfer-form.ts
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
  imports: [FormField, FormRoot, MoneyPipe],
  templateUrl: './transfer-form.html',
  styleUrl: './transfer-form.css',
})
export class TransferForm {
  private readonly transfers = inject(TransfersApi);
  private readonly accounts = inject(AccountsApi);
  protected readonly store = inject(AccountsStore);

  protected readonly lastTransfer = signal<TransferResponse | null>(null);

  /** Source of truth. The form below is a reactive VIEW over this signal, not a copy of it. */
  protected readonly model = signal<TransferModel>({ ...EMPTY_TRANSFER });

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
        value() !== null && value() === valueOf(schemaPath.fromAccountId)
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
            receipt = await firstValueFrom(
              this.transfers.transfer({ fromAccountId, toAccountId, amount: amount.toFixed(2) }),
            );
          } catch (error: unknown) {
            return { kind: 'server', message: problemMessage(error, 'The transfer could not be completed.') };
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

Three small things the earlier sections did not cover. `EMPTY_TRANSFER` is the empty slip, written once and copied with `{ ...EMPTY_TRANSFER }` wherever a fresh one is needed, so the constant itself is never changed. The constructor fills the store if Bob opened the transfer page directly, so the list of accounts under the form is never blank. And a failed refresh is ignored on purpose: the money has already moved, and a list that could not be reloaded must not turn a successful transfer into an error.

Now the template. It repeats one pattern three times, once per box: the input with its `[formField]` connection, then the notes for that field, shown only when the field is touched and invalid, as in lesson 22. `@for` (lesson 18) prints one note per error, because a field can break more than one rule.

```html apps/ledger-web/src/app/transfers/transfer-form.html
<h1>Transfer money</h1>

<form class="transfer" [formRoot]="transferForm">
  <div class="field">
    <label for="transfer-from">From account #</label>
    <input id="transfer-from" type="number" [formField]="transferForm.fromAccountId" />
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
    <input id="transfer-amount" type="number" step="0.01" [formField]="transferForm.amount" />
    @if (transferForm.amount().touched() && transferForm.amount().invalid()) {
      @for (error of transferForm.amount().errors(); track error.kind) {
        <p class="field-error">{{ error.message }}</p>
      }
    }
  </div>

  <button type="submit" [disabled]="transferForm().submitting()">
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

Two differences from lesson 22's template. The button is greyed out only while the slip is at the window, not while it is invalid: with Signal Forms an invalid submit is harmless, because it marks the fields touched and never runs the action, so letting Bob press the button is how he sees every note at once. And the red banner is a loop over the root's `errors()`, where the action's returned error lands.

:::trap An input with [formField] is not a plain input
Lesson 22's habit of writing a min attribute on the input breaks the build here. When we tried it:

```terminal
✘ [ERROR] NG8022: Setting the 'min' attribute is not allowed on nodes using the '[formField]' directive
```

The same goes for max, name, required, disabled and readonly; step is allowed. The reason is that Signal Forms write those attributes themselves, from the schema: the rendered amount box carried min="0.01", required and a generated name without anyone typing them. The rules live in the schema and nowhere else. Because the form owns the name, the course test finds the boxes by their ids.
:::

Account numbers are typed into number boxes rather than chosen from a drop-down list. A drop-down hands the form strings, and the model wants numbers; making it work is a detail this lesson leaves out.

The page needs an address and a link, both in the style of lesson 21. The route loads the component lazily, like the account page, and goes before the catch-all route, because the router takes the first match:

```ts apps/ledger-web/src/app/app.routes.ts (the new route, before the '**' route)
  {
    path: 'transfer',
    loadComponent: () => import('./transfers/transfer-form').then((m) => m.TransferForm),
    title: 'Transfer · Ledger',
  },
```

```html apps/ledger-web/src/app/app.html (in the nav, after the Accounts link)
    <a routerLink="/transfer" routerLinkActive="active">Transfer</a>
```

:::tryit With your assistant: Bob's 75.00, then Alice's 40.00
Start the server and the Angular development server as in lesson 20, each in its own terminal from `practice/`:

```bash
npx nx serve ledger-api
```

```bash
npx nx serve ledger-web
```

Open http://localhost:4200, follow the new Transfer link, and send 75 from account 2 to account 1. Then send 40 from account 1 to account 2.

**Predict first.** What sentence does the red banner show for Bob's attempt? How many requests does Alice's transfer cause, and which balances change in the list under the form?

**Where to look.** The banner and the browser's Network tab. The real server's 422 body is `{"detail":"Account 2 is short by 25.0000",…,"title":"Insufficient funds","shortfall":"25.00"}`, so the banner shows `Account 2 is short by 25.0000` (the course test plays back its own wording; the four decimals come from lesson 15's exception message). Alice's transfer is one POST answered 201 with a reference, followed by one GET of the account list; both balances in the list change, to 60.00 and 90.00. If you paste the 422 response to your assistant and ask where in Ledger it was decided, check that the answer names the service (the officer), not the form or the controller.
:::

## Your task

:::recipe Give Ledger a transfer page
Work in `practice/` in the IDE tab's terminal; every command below runs from `practice/`, and every file path is under `apps/ledger-web/src/app/`.

1. Start the lesson (Build tab → Task → **Start lesson**). This adds the course's test in a new transfers folder, `transfers/transfer-form.lesson-23.spec.ts`; read it if you like, never edit it.
2. Create `transfers/transfer.ts` with the listing from "The types and the transfers desk". This describes the request and the reply.
3. Create `transfers/transfers-api.ts` with the listing from the same section. This is the desk that sends a transfer.
4. Create `transfers/transfer-form.ts` with the class listing from "The component and its page". The lines that carry this lesson are the model, the five rules in the schema, and the action with its `await` inside `try … catch`; read them as you paste.
5. Create `transfers/transfer-form.html` with the template listing from the same section. Keep the three ids, the class names and the form-field connections exactly as listed, and add no min, name or required attributes (the trap above says why).
6. Create `transfers/transfer-form.css`. It must exist, because the class names it as its stylesheet; it may be empty, and nothing checks what goes in it.
7. In `app.routes.ts`, add the transfer route from the listing, before the catch-all route. This gives the page its address.
8. In `app.html`, add the Transfer link after the Accounts link. This puts the page in the navigation.
9. Run the lesson's test (only the spec files whose names end in `.lesson-23.spec.ts`):

   ```bash
   npx nx test ledger-web --include='**/*.lesson-23.spec.ts' --output-style=static
   ```

   Expect `Tests  4 passed (4)`.
10. Optional: the Try it above, on the running app.
11. Press **Check my work** (from a terminal in the course folder: `npm run check -- 23`). The checks run this lesson's test, every web test of earlier lessons, and a shape check that the form uses Signal Forms with the required, minimum and same-account rules, a submission action, the transfers desk, the route and the link.
:::

## Takeaways

1. Reactive forms and Signal Forms are two APIs for one idea, a model of the slip with its state and rules; reactive forms are what existing code uses, and Signal Forms, stable since Angular 22, keep the slip in your own signal and lay a field tree over it.
2. All the rules live in one schema function and run like a `computed`, so a rule that reads two fields re-runs when either changes; and every one of them is still a courtesy that runs in the browser.
3. A submission action runs only on a valid slip, makes `submitting()` true while it awaits the server, and returns the server's refusal as an error, which the form attaches to the slip; that is how the officer's 422 reaches Bob, provided the action awaits the request instead of subscribing to it.

## Suggested reading

- [Angular: Signal Forms overview](https://angular.dev/guide/forms/signals/overview): what the API covers and where it is imported from.
- [Angular: Form models](https://angular.dev/guide/forms/signals/models): the model as a writable signal and the field tree laid over it.
- [Angular: Validation](https://angular.dev/guide/forms/signals/validation): the ready-made rules, custom rules with `validate` and `valueOf`, and what counts as empty; a lookup page.
- [Angular: Field state management](https://angular.dev/guide/forms/signals/field-state-management): the state signals on each field, touched and dirty, and `reset()`.
- [Angular: Form submission](https://angular.dev/guide/forms/signals/form-submission): what the form does on submit, the action and its return value, `submitting()`, and how to attach an error to one field.
- [Angular: Comparison with other form systems](https://angular.dev/guide/forms/signals/comparison): the table behind this lesson's first section, including when to choose each API.
