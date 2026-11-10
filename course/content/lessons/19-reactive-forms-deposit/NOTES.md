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
- Diagram `width` is **470**, not the 520 suggested in the brief: the kit adds an 8 px margin on each side, so 520 renders 536 px wide and `course/tools/render-check.mjs` fails it at both column widths (530 and 487; lesson 01's 640-wide figures fail the same way). 470 → 486 px fits both. Render-check: `✔ lesson 19: 2 figures render within the column at 530/487px with text ≥ 11px in both palettes.`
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
