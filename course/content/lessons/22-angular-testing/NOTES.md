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
