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

## Prof-notes rewrite (2026-12-12)
**What changed.** lesson.md rewritten in the prof-notes style: questions, connecting paragraph, three claim-titled sections (the data is yours → a rule re-runs when anything it read changes → the submission action returns its errors), answers, three takeaways, annotated reading. Boxes: 2 keyidea, 2 worked, 4 yourturn, 2 trap, 1 tryit, 2 docs. Figures 2 → 6, numbered 20.1–20.6 (map before/after; reactive vs Signal Forms; cross-field snapshot panels; field tree after 422; submission timeline; await vs subscribe compare). Prose 2,498 words (old lesson was ~3,500, over the new limit). quiz.json and hints.json unchanged.
**Answer key.** Listings re-checked against `reference@lesson-20-solution` (differences are `// ←` annotations only). No answer-key change affects L20.
**Re-verified / newly captured (throwaway worktree @ lesson-20-solution, 2026-12-12):**
- Lesson-20 spec `Tests 4 passed (4)`.
- Without `value() !== null &&`: spec still `Tests 4 passed (4)`; a throwaway spec submitting an empty form printed `.field-error` texts `["Enter the account to debit","Enter the account to credit","Accounts must differ","Enter an amount"]` (with the guard: the same without "Accounts must differ"), and `expectNone(POST)` held — confirms submit marks fields touched and the action does not run on an invalid form.
- `subscribe` with an `error` callback inside the action (previously unverified reasoning): the 422 test fails with `AssertionError: the given combination of arguments (undefined and string) is invalid for this assertion`, `Tests 1 failed | 3 passed (4)`; success test passes.
- No `refreshBalances()` after success: `Error: Expected one matching request for criteria "Match method: GET, URL: /api/accounts", found none.`
- Live backend (reference@lesson-21-solution on port 8091, stopped afterwards), curl: Bob→Alice 75.00 → 422 `{"detail":"Account 2 is short by 25.0000",…,"title":"Insufficient funds","type":"https://ledger.dev/problems/insufficient-funds","accountId":2,"shortfall":"25.00"}`; 2→2 → 400 `Cannot transfer from account 2 to itself`; Alice→Bob 40.00 → 201 `{"reference":"LDG-A69C-1",…,"fromBalanceAfter":"110.00","toBalanceAfter":"90.00"}`.
**Unverified.** "submitting() drops before the request lands" in the subscribe trap is reasoning from the action's Promise contract (the action resolves immediately); only the missing banner was observed. The Try-it was not run in a browser; banner text is derived from the curl body through `problemMessage`.
**Answer-key observation (not fixed).** The backend's insufficient-funds `detail` prints the shortfall with scale 4 (`25.0000`, from `shortfall.toPlainString()` in `InsufficientFundsException`) while the `shortfall` property is `"25.00"`. The lesson quotes it as is.
**Validator.** 0 errors, 0 warnings (with link check). Render-check pending (no course server on 4300).
**Kit.** Figure 20.6 would be clearer as two `sequence` diagrams (action / RxJS / form lifelines) once the validator accepts that type.

## Figure pass (2026-12-12)
- 20.1 (the 16 render-check failures): `POST /api/transfers` wrapped onto two lines and its sub-line fell out of the box in both panels; boxes widened/re-spaced so every label sits on one line and every pill stays on its edge; the diagonal "refresh" arrow is now an orthogonal route.
- 20.5 (label collision): the first "Send money" segment was too narrow for its label; the event axis is stretched (valid 0, submit 2, 422 4, edit 6) so all three button labels fit. Same events, same order.
- 20.6: redrawn as two stacked `sequence` panels (transferForm / action / Spring Boot): (a) `await firstValueFrom` returns `{ kind: 'server' }` to the form; (b) `subscribe({ error })` returns `undefined` at once (the panel's accent) and the later error callback's return loops back into the action. Look rewritten to match.
- 20.2–20.5: backtick code spans in captions/looks; `@for errors()` label set in monospace.
- render-check ✔ (6 figures, 0 problems); validator 0 errors, 0 warnings.

## Intuition-first rewrite (format 3, 2026-12-22)
**Idea list, in order.** (1) Why a second form API, honestly: reactive = existing code (and most assistant output), Signal Forms = newer, "Stable (v22+)", the docs' own when-to-use lines; a table lines both APIs up against lesson 19's slip model, ending with the row that does not change (all checks are a browser courtesy). (2) The slip is yours, the form is a transparent sheet over it: model signal with nulls, field tree, field state signals, `[formField]`; compare figure; write-through Your turn; types and runner. (3) Rules in one schema function, re-run like a `computed`; worked trace; cross-field panels; null-guard Your turn (framed as an assistant-style bug); "the rules a form cannot have": table of Bob's attempts through the three gates (form / officer 400 same-account, 404, 422). (4) Sending is part of the form's life: FormRoot's four steps mapped to lesson 19's hand-written equivalents; the action as an async function returning a Promise of its errors; firstValueFrom; error attached to the root; fieldTree mentioned; trace, timeline, await-vs-subscribe figure and trap; refresh after two balances changed. (5) Full class and template listings, NG8022 trap, route and nav link.
**Lesson 12 deferral picked up.** "the Angular transfer form, and how it shows a 422 refusal to Alice": the lead says so; section "Sending is part of the form's life" is the answer.
**Pictures.** The counter slip with courtesy checks (pictures.md 19–20); Signal Forms as a transparent sheet laid over your own slip (marks lines red, a "processing" lamp) — a refinement inside the slip picture, not a new family; clerk/officer gates from 06/12.
**Modelled on.** angular.dev Signal Forms guide order (models → validation → field state → submission → comparison). Own words.
**Deferral ledger.** settle()/test mechanics → 22; hand-copied transfer types → 26; ownership of account 1 → 31. Lookup (named, not drilled): ready-made rule names and options, `fieldTree` targeting, `patchValue`, select/drop-down conversion.
**Run (2026-12-22).** Scratch worktree of reference@lesson-20-start, files pasted from the lesson's listings (byte-identical to reference@lesson-20-solution), empty CSS file, route and link added as the recipe says: `npm run check -- 20 --repo .course-state/rewrite/wt-20` → 3/3. Earlier recorded outputs (2026-12-12 notes above) reused for the sabotage Your turns, NG8022, the 422 trace, and the live curl bodies. Docs re-fetched 2026-12-22: comparison table ("Stable (v22+)", when-to-use lines), form submission (FormRoot disables browser validation; action not run when invalid; fields marked touched; submitting(); errors assigned to submitted field; fieldTree; submission errors clear on edit), validation (0 is not empty for required).
**Fixed vs the old lesson.** The CSS file was "optional" in the old recipe; `styleUrl` makes it required (same defect found by the lesson 19 dry run). Recipe step 6 says it must exist.
**Reasoned, not run.** Try it balances "60.00 and 90.00" assume a freshly started server (seed Alice 100.00, Bob 50.00); the Try it was not run in a browser.
**Lost its home.** The `:::docs` quotes (form model; submission) are gone; the "From the docs" sentence on actions survives inline. The `firstValueFrom`-vs-callback detail is kept as a trap because it is the bug an assistant writes.
**Quiz.** q2 (NG8022 syntax, now a trap) replaced by a judgement question on a "balance rule in the form" proposal. Hints updated (CSS file, await not subscribe).
**Stats.** ~4,230 prose words, 6 figures, validator 0/0, render-check ✔. No split recommended.
