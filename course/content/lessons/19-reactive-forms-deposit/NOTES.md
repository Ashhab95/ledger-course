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
