# Lesson 19 — writer notes

## Sources of truth used
- `git -C reference diff lesson-19-start lesson-19-solution` (deposit-form.ts/.html/.css, accounts-api.ts, account-detail-page.ts/.html, shared/problem-detail.ts, transactions/transaction.ts) and `lesson-19-start:…/deposit-form.lesson-19.spec.ts`.
- `checks.json` + `checks/forms-shape.mjs` (described in "What the checks verify").
- BUILD-NOTES.md (L19 section) and DECISIONS.md D-P2A-06.

## Real output captured (throwaway worktree of reference @ lesson-19-solution, Node 24, `source scripts/env.sh`)
- `npx nx test ledger-web --include='**/*.lesson-19.spec.ts' --output-style=static --skip-nx-cache` → `Test Files 1 passed (1)`, `Tests 4 passed (4)`. (Without `--skip-nx-cache` Nx replayed a cache hit from reference-angular, so the fresh run is the one quoted.)
- `npx nx run-many -t test --output-style=static` → ledger-web `Test Files 9 passed (9)`, `Tests 30 passed (30)`; ledger-api `BUILD SUCCESS`; `Successfully ran target test for 2 projects`.
- `node checks/forms-shape.mjs <wt>/apps/ledger-web` → all ✔, `Checked: a typed reactive form posts money as a string …`.
- Experiment: `this.fb.nonNullable.group(` → `this.fb.group(`, then `npx tsc -p apps/ledger-web/tsconfig.app.json --noEmit` → `apps/ledger-web/src/app/accounts/deposit-form.ts(41,20): error TS2531: Object is possibly 'null'.` (file restored).
- Throwaway Vitest spec (deleted afterwards) printing FormControl state: `new FormControl(0, {nonNullable, validators: [required, min(0.01)]})` → value 0, valid false, errors `{"min":{"min":0.01,"actual":0}}`; after `setValue(25)` → valid true, errors null; after `reset()` → 0; a plain `new FormControl(0)` resets to null; `setValue(null)` → `{"required":true}`. These are the values in the lesson's small example.
- `HttpErrorResponse.message` format read from `@angular/common` 22.2.5 (`Http failure response for ${url}: ${status} ${statusText}`).
- `MinValidator` selector `input[type=number][min][formControlName]` read from `@angular/forms` 22.2.5: with ReactiveFormsModule the `min="0.01"` attribute is also a validator (the lesson says so rather than calling the attribute decorative).

## Deviations / decisions
- Diagram `width` is 520, per the coordinator's later instruction (the column is 540 px; 1:1 render). An earlier draft used 470 because the old render-check compared against a 530 px column; `node course/tools/validate-content.mjs --lesson NN --skip-links` passes with 520.
- Figure 3.12 uses ticks instead of timeline markers: marker lines crossed the "25" and "touched" segment labels.
- The "three form systems" table follows the docs' reactive vs template-driven table (forms overview) plus the Signal Forms column from the signal-forms comparison page, reduced to two rows.
- The optional CSS in the recipe is a two-rule subset of the answer key's `deposit-form.css` (nothing checks styles).
- `prereqs` lists 18 (detail page), 17 (HttpClient/Observables), 11 (deposit endpoint, money as string), 06 (ProblemDetail).

## Unverified / approximations
- "Try it" step (live backend + `nx serve`) was not run end to end in this session; the API shape follows `course/content/_shared/ledger-api-shapes.md` and the demo data (Alice 100.00).
- The claim that Angular repaints after template events and signal writes in zoneless mode is from the zoneless guide's list of change-detection notifications (fetched in the L22 research), not re-tested here.

## Docs fetched (live, 2026-11-09)
- https://angular.dev/guide/forms (approach descriptions, reactive vs template-driven table)
- https://angular.dev/guide/forms/reactive-forms (FormControl/FormGroup, FormBuilder.group, inject(), ngSubmit on native submit, markAllAsTouched)
- https://angular.dev/guide/forms/typed-forms (typed by default since v14, reset() → null, nonNullable, NonNullableFormBuilder, value is Partial / getRawValue; FROM THE DOCS quote)
- https://angular.dev/guide/forms/form-validation (sync vs async validators, dirty on change, touched on blur, check dirty/touched before showing errors)
- https://angular.dev/guide/forms/signals/comparison (Signal Forms column of the table)
- https://angular.dev/guide/http/testing (HttpTestingController semantics used in the spec description)
- https://angular.dev/guide/http/making-requests ("Backend errors have the failing status code returned by the backend, and the error response as the error."; status 0 for network errors; no request until subscribed)

## Prof-notes rewrite (2026-12-12)
**What changed.** lesson.md rewritten in the prof-notes style: `:::questions` opener, connecting paragraph, four claim-titled sections (form lives in the class → invalid is not shown → number in the form, string on the wire → the server's sentence is in the body), `:::answers`, three takeaways, annotated reading. Boxes: 2 keyidea, 3 worked, 5 yourturn, 2 trap, 1 tryit, 1 docs. Figures renumbered per lesson and grown from 2 to 6 (19.1 before/after map of the detail page; 19.2 class vs view; 19.3 flag timeline; 19.4 the deposit down the stack; 19.5 store before/after upsert with the GET that never happens; 19.6 HttpErrorResponse anatomy). Prose 2,588 words. quiz.json and hints.json unchanged (still consistent).
**Answer key.** Listings re-checked line for line against `reference@lesson-19-solution` (only `// ←` annotation comments added). No answer-key change affected L19.
**Re-verified / newly captured (throwaway worktree of reference@lesson-19-solution, Node 24, 2026-12-12):**
- Lesson-19 spec: `Tests 4 passed (4)`.
- Sabotage runs used in the Your-turns (file restored after each): no `markAllAsTouched()` → `does not call the API…` fails, `AssertionError: expected null not to be null`, `Tests 1 failed | 3 passed (4)`; `String(amount)` instead of `toFixed(2)` → `expected { amount: '25' } to deeply equal { amount: '25.00' }`; `(err as Error).message` → `expected 'Http failure response for /api/accoun…' to contain 'Amount must be positive'`, Received `"Http failure response for /api/accounts/1/deposits: 400 Bad Request"`; no `store.upsert` → `expected '100.00' to be '125.00'`.
- Node 24: `(25).toFixed(2)`=`25.00`, `(25.5).toFixed(2)`=`25.50`, `(1.005).toFixed(2)`=`1.00`, `String(25)`=`25`.
- Live backend (reference@lesson-21-solution, `./mvnw -pl ledger-app -am spring-boot:run -Dspring-boot.run.arguments=--server.port=8091`, stopped afterwards), with curl: `{"amount":"0.00"}` → 400 `{"detail":"One or more fields are invalid.",…,"errors":[{"field":"amount","message":"amount must be at least 0.01"}]}`; `{"amount":25}` → 201 (`DepositRequest` binds number or string); `{"amount":"25.00"}` → 201 `balanceAfter "150.00"` (second deposit).
- Throwaway spec: `problemMessage` on that 400 body → `One or more fields are invalid. — amount: amount must be at least 0.01`; on a 502 text body → fallback; `err.message` → `Http failure response for /api/accounts/1/deposits: 400 Bad Request`.
**Unverified.** The Try-it (browser Network tab against `nx serve`) was not run in a browser; it is predicted from the code and from the curl run. Zoneless repaint triggers still rest on the zoneless guide (see earlier notes).
**Validator.** `validate-content.mjs --lesson 19` (with link check): 0 errors, 0 warnings. Render-check pending (no course server on 4300).
**Kit.** Figure 19.4 would read better as a `sequence` figure (request down, 201 back up) once the validator accepts that type.

## Figure pass (2026-12-12)
- 19.4: redrawn as a `sequence` (DepositForm → AccountsApi → dev server → Controller → H2 and back) instead of a stack with up-and-down arrows; `toFixed(2)` is a self-call, the JSON body is the one accent, the 201 carries `'125.00'` back. Look and the sentence that introduces the figure ("across the layers and the receipt back") updated.
- 19.5: the floating `AccountsApi.get(1)` box now has a dashed "no second GET" arrow from the page (legend entry added), so "never called" is drawn, not implied.
- 19.6: the `.error` box's sub-line wrapped and spilled over the box's bottom edge; box widened to 190.
- 19.1, 19.2, 19.5 (b) title, 19.6: backtick code spans in captions/looks/titles. 19.3 unchanged.
- render-check ✔ (6 figures, 0 problems); validator 0 errors, 0 warnings.

## Intuition-first rewrite (format 3, 2026-12-22)
**Idea list, in order.** (1) What a form is before any Angular: a model of the slip with value / valid+errors / dirty / touched (table), Django-forms comparison. (2) Reactive forms: FormControl = one box, FormGroup = the slip, validators sit on the control in the class; five-line standalone control example (verified outputs from the 2026-12-12 throwaway spec). (3) Connecting model to page: class shown as a four-row table (given / colleagues / slip / memory of the last trip), template as a line-purpose table; attribute names declared lookup. (4) When to speak: touched vs invalid; worked trace; timeline; markAllAsTouched; trap "a greyed-out button is not a guard". (5) Courtesy at the counter, rules behind the glass: the three gates (form / clerk 400 / officer 404, 422 in lesson 20), curl bypass with the real 400 body; Your turn "Which gate says no?". (6) Number on the slip, string on the wire; store update from balanceAfter. (7) The rejection slip back on the counter: HttpErrorResponse message vs error, problemMessage, type predicate.
**Pictures used.** The counter's slip (pictures.md row "Courtesy checks at the counter …; the binding check is still the clerk's and the officer's", lessons 19–20); the clerk and officer from 06/11/12; lesson 06's rejection slip; HttpErrorResponse as an envelope with the slip inside (kept inside the branch family). Where the picture stops fitting: a real paper slip cannot check itself; said explicitly ("Now imagine the slip itself could glance …").
**Modelled on.** angular.dev's forms overview → reactive forms → validation order (model first, then template, then validation display); Spilcă, *Spring Start Here* (its REST-services chapters) for the order "the client may skip the frontend, so the server validates". Own words throughout.
**Lesson 06 deferral picked up.** "showing the server's rejection slip, field by field, in the Angular form": section "When the bank says no …" says so explicitly; Ledger shows field errors inside the one banner (`field: message`), and points to lesson 20 for pinning a server error to a field.
**Deferral ledger (frontmatter `deferred`).** Signal Forms → 20; 422 shown on a form → 20; how the spec drives the form (TestBed, fake HTTP, DOM events) → 22; hand-copied `Transaction` type → generated types, 26; ownership of the account → 31. Declared lookup (not deferred): validator names, FormBuilder shorthand, `nonNullable`, the three template attribute names, ControlValueAccessor (no longer named), `@if … as`.
**Run (2026-12-22).** Scratch worktree of reference@lesson-19-start, recipe followed from the text alone, `npm run check -- 19 --repo .course-state/rewrite/wt-19` → 3/3. The dry run found a defect the old lesson also had: the CSS file was called optional, but `styleUrl` makes the build fail without it (`NG2008: Could not find stylesheet file './deposit-form.css'`); step 7 now says the file must exist (may be empty). Sabotage re-run: no `markAllAsTouched()` → `× does not call the API when the form is invalid`, `AssertionError: expected null not to be null`, `Tests 1 failed | 3 passed (4)`; `String(amount)` → `expected { amount: '25' } to deeply equal { amount: '25.00' }`. Verified in @angular/forms 22.2.5: `ɵNgNoValidate` (selector `form:not([ngNoForm]):not([ngNativeValidate])`) is part of the shared directives of ReactiveFormsModule, so `novalidate` is added anyway.
**Corrected from the old lesson.** The old text said Enter submits an invalid form; per the HTML spec implicit submission does nothing when the form's default (submit) button is disabled, so the trace row and the markAllAsTouched paragraph now say the button-less paths (script, test) are what the guard is for.
**Reasoned, not run.** Quiz 19-q1: with the server's minimum removed, a 0.00 deposit would reach `Account.deposit`, which throws `IllegalArgumentException`; no handler maps it (only AccountNotFound, InsufficientFunds, SameAccountTransfer are mapped), so the reply would be a 500. Your turn (d) (server stopped → dev proxy 502 → fallback sentence) rests on lesson 17's recorded run. Try it not run in a browser.
**Lost its home.** The typed-forms experiment (`fb.group` → TS2531) and the `getRawValue()` vs `value` distinction: now lookup (one sentence on nonNullable). The `:::docs` quote on nonNullable dropped.
**Stats.** ~5,100 prose words (validator), 7 figures, render-check ✔ at both target viewports, both themes. No split recommended.
