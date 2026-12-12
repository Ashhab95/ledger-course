# Lesson 20 — writer notes

## Sources of truth used
- `git -C reference diff lesson-20-start lesson-20-solution` (transfer-form.ts/.html/.css, transfer.ts, transfers-api.ts, app.routes.ts, app.html) and `lesson-20-start:…/transfer-form.lesson-20.spec.ts`.
- `checks.json` + `checks/signal-forms-shape.mjs`.
- BUILD-NOTES.md (L20) and DECISIONS.md D-P2A-07 (NG8022, ids instead of name, number inputs instead of <select>, FormRoot + submission.action, settle()).

## Real output captured (throwaway worktree of reference @ lesson-20-solution)
- `npx nx test ledger-web --include='**/*.lesson-20.spec.ts' --output-style=static --skip-nx-cache` → `Test Files 1 passed (1)`, `Tests 4 passed (4)`.
- `node checks/signal-forms-shape.mjs` → all ✔.
- NG8022: added `min="0.01"` to `#transfer-amount`, `npx nx build ledger-web --skip-nx-cache` → `✘ [ERROR] NG8022: Setting the 'min' attribute is not allowed on nodes using the '[formField]' directive [plugin angular-compiler]` (file restored). Message text also matches `formFieldUnsupportedBinding` in `@angular/compiler-cli` 22.2.5.
- Throwaway spec (deleted) tracing TransferForm through a 422 — the WORKED EXAMPLE table is copied from it: rendered amount input `<input id="transfer-amount" type="number" step="0.01" min="0.01" name="a.form0.amount" required="">`; from=2,to=2 → `toAccountId().errors()` `[{"kind":"sameAccount","message":"Accounts must differ"}]`; to=1, amount=75 → all `[]`, root `valid()` true; right after the submit event `submitting()` true; POST body `{"fromAccountId":2,"toAccountId":1,"amount":"75.00"}`; after the 422 flush root `errors()` `[{"kind":"server","message":"Insufficient funds: account 2 is short by 25.00"}]`, root `valid()` false, `submitting()` false, children `[]`; after editing amount to 40 root `errors()` `[]`, `valid()` true.
- Throwaway spec (deleted) for the small example: `form()` outside an injection context → `NG0203: The Injector token injection failed…`; inside `TestBed.runInInjectionContext`: `[{"kind":"sameAccount",…}]` → `[]` after `model.set({from:1,to:2})` → `sameAccount` again after changing only `from` → `f.to().value.set(3)` makes `model()` `{"from":2,"to":3}`.
- Types read from `@angular/forms` 22.2.5 (`FormSubmitOptions.action` returns `Promise<TreeValidationResult>`; `FormRoot` "Sets novalidate … prevents the default behavior, and calls submit()").

## Deviations / decisions
- Diagram `width` is 520, per the coordinator's later instruction (the column is 540 px; 1:1 render). An earlier draft used 470 because the old render-check compared against a 530 px column; `node course/tools/validate-content.mjs --lesson NN --skip-links` passes with 520.
- The worked example uses the course spec's 422 body (`detail: 'Insufficient funds: account 2 is short by 25.00'`). The real backend's `detail` is the exception message `Account <id> is short by <shortfall>` (title "Insufficient funds"), so the "Try it" step says only that the server's detail appears.
- The gotcha on returning errors from `subscribe` inside the action is reasoning from the action's documented contract (a Promise of the result) and plain JS semantics; I did not run a broken variant.
- The reactive vs Signal Forms table uses three rows of the docs' comparison table (source of truth, validation, state management) plus status "Stable (v22+)".

## Unverified / approximations
- "Try it" against the live backend was not run in this session.
- The docs' form-submission page does not mention that server errors are cleared when a value changes; that statement rests on the traced run above (Angular 22.2.5).

## Docs fetched (live, 2026-11-09)
- https://angular.dev/guide/forms/signals/overview (import path, FormField import, prerequisites v21+)
- https://angular.dev/guide/forms/signals/models (model is a writable signal — FROM THE DOCS quote; field tree; `[formField]` two-way; each field is a function returning FieldState)
- https://angular.dev/guide/forms/signals/validation (schema fn as 2nd argument, required/min signatures and messages, validate returns {kind, message} or null, valueOf, "Validation runs on every value change for interactive fields.", what required treats as empty, rules set required/min/max/minlength/maxlength attributes)
- https://angular.dev/guide/forms/signals/field-state-management (state signal list, touched = focus + blur, root form is also a field, reset() clears touched/dirty and can set the model)
- https://angular.dev/guide/forms/signals/form-submission (FormRoot sets novalidate + prevents navigation, submission.action, action not run when invalid, submitting(), errors assigned to the submitted field — FROM THE DOCS quote, fieldTree targeting, arrays)
- https://angular.dev/guide/forms/signals/comparison (comparison table, "Stable (v22+)")
