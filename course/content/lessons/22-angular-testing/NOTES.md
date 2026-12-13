# Lesson 22 — writer notes

## Sources of truth used
- `git -C reference diff lesson-22-start lesson-22-solution` (the three learner specs; the start commit is empty, D-P2A-09).
- `checks.json`, `checks/required-specs.mjs` + `required-specs.json` (titles printed verbatim in the recipe), `checks/sabotage.mjs`.
- BUILD-NOTES.md (L22, cross-cutting zoneless recipe), DECISIONS.md D-P2A-07/08/09.

## Real output captured (throwaway worktree of reference @ lesson-22-solution)
- `required-specs.mjs` → all ✔, `Checked: all required specs are present with the expected titles.`
- The three learner specs (three `--include` flags) → `Test Files 3 passed (3)`, `Tests 7 passed (7)`.
- `npx nx run-many -t test --skip-nx-cache` → ledger-web `Test Files 14 passed (14)`, `Tests 47 passed (47)`; ledger-api `BUILD SUCCESS`; `Successfully ran target test for 2 projects`.
- `sabotage.mjs` on the answer key → `✔ your account-card.spec.ts FAILED against the sabotaged component — it really checks the badge rule`, `✔ account-card.ts restored`.
- Manual flip `< 10` → `> 10` + answer-key spec → `× shows the low-balance badge when the balance is below 10`, `TypeError: .toMatch() expects to receive a string, but got undefined`, `Tests 1 failed | 2 passed (3)`.
- Weak spec (badge test asserting only `toContain('$5.00')`) + `sabotage.mjs` → `✘ your account-card.spec.ts still PASSES with the threshold flipped — the "below 10" test is not asserting the badge`; file restored.
- Helper without `await` on `whenStable()` → `AssertionError: expected '' to contain 'Alice'`, `TypeError: .toMatch() …`, `Tests 2 failed | 1 passed (3)`.
- Two-test scratch spec confirmed TestBed gives a fresh root `AccountsStore` per test (`Tests 2 passed (2)`).

## Deviations / decisions
- The lesson shows the answer key's `account-card.spec.ts` in full as the model, but only helpers (`beforeEach` for the store, the `deposit()` helper) of the other two; the recipe describes each required test's arrange/act/assert so it is completable without copying. Hint level 3 shows one complete `it()` (the 400 case).
- The waiting-rules table draws on L20 (`settle()`, D-P2A-07: "without it the 422 test was flaky-fail") and L21 (`TestBed.tick()`, D-P2A-08).
- Placeholder scanner flagged the word for skipped-test variants in the recipe; reworded to "`it.skip` and `xit` are rejected" (the check also rejects `.todo`).
- Diagram width 520 (coordinator instruction).

## Unverified / approximations
- "Angular Material ships one harness per component" and "the CDK provides harnesses" are general knowledge; the harness overview page fetched did not name the packages.
- "Vitest default since v21" rests on CLAUDE.md's verified toolchain; the testing overview says new projects include vitest and jsdom by default, without a version.

## Docs fetched (live, 2026-11-09)
- https://angular.dev/guide/testing (vitest + jsdom by default, Node environment, include defaults, Karma still supported)
- https://angular.dev/guide/testing/components-basics (TestBed, ComponentFixture, nativeElement, whenStable for the initial render, don't reconfigure after createComponent)
- https://angular.dev/guide/testing/components-scenarios (createComponent does not trigger CD synchronously, setInput, OutputEmitterRef.subscribe notifies synchronously, dispatchEvent('input'), test doubles sparingly, HTTP-level mocks, fakeAsync no longer recommended)
- https://angular.dev/guide/testing/services (TestBed.inject in beforeEach, `{ provide, useValue }` stubs)
- https://angular.dev/guide/testing/utility-apis (inject, createComponent, whenStable, detectChanges, componentInstance, nativeElement)
- https://angular.dev/guide/testing/component-harnesses-overview (definition and benefits of harnesses)
- https://angular.dev/guide/zoneless (testing section; FROM THE DOCS quote on avoiding detectChanges; TestBed zoneless by default)
- https://angular.dev/guide/http/testing (provider order, expectOne/expectNone/match, flush with status, verify in afterEach)

## Prof-notes rewrite (2026-12-12)
**What changed.** lesson.md rewritten: questions, connecting paragraph, three claim-titled sections (a spec builds a tiny app around one component → the bank can be replaced by a notepad → a test earns its keep by failing), answers, three takeaways, annotated reading. Boxes: 2 keyidea, 2 worked, 4 yourturn, 2 trap, 1 tryit, 1 docs. Figures 2 → 5 (22.1 spec stack; 22.2 fixture snapshot panels createComponent/setInput/whenStable; 22.3 the deposit spec with HttpTestingController in place of Spring; 22.4 real vs mutant; 22.5 which assertion kills which mutant). Prose 2,591 words. The seven required `it()` titles are kept verbatim in the recipe (checked against `checks/required-specs.json`). quiz.json and hints.json unchanged.
**Correction to the old text.** The old lesson said `createComponent` creates a `<ledger-account-card>` host element; a probe showed `fixture.nativeElement.tagName` is `DIV` (TestBed's root host). The new text says so.
**Verified (throwaway worktree @ lesson-22-solution, 2026-12-12):**
- Three learner specs → `Test Files 3 passed (3)`, `Tests 7 passed (7)`.
- `checks/sabotage.mjs` on the answer key → `✔ threshold flipped …`, `✔ your account-card.spec.ts FAILED against the sabotaged component — it really checks the badge rule`, `✔ account-card.ts restored`.
- Weak badge assertion (`toContain('$5.00')`) + sabotage.mjs → `✘ your account-card.spec.ts still PASSES with the threshold flipped — the "below 10" test is not asserting the badge`.
- Mutants vs answer-key specs: `> 10` → `TypeError: .toMatch() expects to receive a string, but got undefined`, `Tests 1 failed | 2 passed (3)`; `<= 10` → `AssertionError: expected <span …(2)></span> to be null`; total without cents → `AssertionError: expected 0.30000000000000004 to be 0.3`; upsert always appends → `expected [ { id: 1, …(3) }, …(2) ] to have a length of 2 but got 3`. Without the 10.00 case, `<= 10` survives: `Tests 3 passed (3)`.
- Probe: after `createComponent` host `DIV` text `""`; after `setInput` (Bob 5.00) still `""`; after `await whenStable()` `Bob$5.00Low balance`; `setInput` 50.00 → badge still present until the next `whenStable()`, then gone.
- Missing `await` and fresh-store-per-test results are from the earlier notes (not re-run).
**Unverified.** Try-it (mutant on the running app) not run in a browser; badge outcome derived from the rule and the demo balances (Alice 100.00, Bob 50.00). Earlier unverified items (CDK/Material harness packaging, "Vitest default since v21" version) still stand; the harness sentence no longer names packages.
**Validator.** 0 errors, 0 warnings (link check run once). Render-check pending (no course server on 4300).

## Figure pass (2026-12-12)
- 22.3: `AccountsApi → HttpClient` wrapped onto two lines in a 36px box; left column widened to 220. Edge labels that were wider than their pills ("input + submit events", "expectOne · flush 201") became "fires events" and the monospace `expectOne · flush(201)`.
- 22.1: arrow labels `it(…)`, `createComponent()`, `setInput()` set in monospace (the sans pill was narrower than its text); the wrapping side note shortened to `configureTestingModule(…)`.
- 22.1–22.4: backtick code spans in captions, looks, panel titles and side notes. 22.5 unchanged.
- render-check ✔ (5 figures, 0 problems); validator 0 errors, 0 warnings.
