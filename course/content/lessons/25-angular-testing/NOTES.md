# Lesson 25 — writer notes

## Sources of truth used
- `git -C reference diff lesson-25-start lesson-25-solution` (the three learner specs; the start commit is empty, D-P2A-09).
- `checks.json`, `checks/required-specs.mjs` + `required-specs.json` (titles printed verbatim in the recipe), `checks/sabotage.mjs`.
- BUILD-NOTES.md (L25, cross-cutting zoneless recipe), DECISIONS.md D-P2A-07/08/09.

## Real output captured (throwaway worktree of reference @ lesson-25-solution)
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
- The waiting-rules table draws on L23 (`settle()`, D-P2A-07: "without it the 422 test was flaky-fail") and L24 (`TestBed.tick()`, D-P2A-08).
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
**Verified (throwaway worktree @ lesson-25-solution, 2026-12-12):**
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

## Intuition-first rewrite (format 3, 2026-12-22)
**Idea list, in order.** (1) What a component test is: the need (the badge after every refactor), the picture, what it is, why fake the server, and the honest price (stand-ins only say what they are told; lessons 26 and 44). (2) Vitest from zero: runner, spec, describe/it/expect with a pytest table, jsdom; run the lesson-18 spec first and read its verbose output. (3) TestBed and the fixture; nothing is drawn until you wait (zoneless), worked trace; the model card spec read as arrange/act/assert; Your turn "forget one wait". (4) What to fake and what to keep real: store real; deposit form cut below HttpClient; HttpTestingController (expectOne/flush/verify) properly; Try it "break the URL"; the echo failures (picked up from lesson 24); the three waits table (picks up lesson 24's TestBed.tick and lesson 23's settle()). (5) Does this test check anything: mutants, the sabotage check, four mutants, the reviewer's five questions, Your turn "review an assistant's test", Your turn "write the 400 test", With-your-assistant Try it (sabotage an assistant's tests). (6) Harnesses in one paragraph (the title promises them; Ledger does not use them).
**Pictures.** pictures.md lesson 25 mapping: a dress rehearsal of one panel with a stand-in window; the stand-in clerk behind the window (HttpTestingController). The theatre (director, stagehand reading lines, stage crew = TestBed) is the rehearsal picture's own vocabulary; proposed for pictures.md as the lesson-25 picture's detail.
**Modelled on.** angular.dev testing guides for order (runner → TestBed → fixture → HTTP testing); pytest comparison for the learner's Python background.
**Removed / no longer has a home.** `:::questions`/`:::answers`; the "order does not matter" Your turn (fresh TestBed per test is now a sentence in the TestBed section); the `{ provide, useValue }` stub sentence (lookup via Testing services in Suggested reading).
**Run (worktree of reference @ lesson-25-start, 2026-12-22), following the recipe from the text alone.**
- Lesson-18 spec with `--reporters=verbose`: three `✓` lines, `Test Files 1 passed (1)`, `Tests 3 passed (3)` (output quoted).
- Throwaway trace (re-run today): text after createComponent `""`, after setInput `""`, after whenStable `Bob$5.00Lowbalance` (whitespace stripped), after setInput 50.00 still the 5.00 text, after whenStable `Bob$50.00`.
- Assistant-style weak spec (`as any`, `submit()`, `toBeTruthy()`): `Tests 1 passed (1)`; with `/deposit` instead of `/deposits` in accounts-api.ts: still `Tests 1 passed (1)`.
- Answer-key deposit spec with the `/deposit` mutant: both tests fail; errors `Expected one matching request for criteria "Match method: POST, URL: /api/accounts/1/deposits", found none. Requests received are: POST /api/accounts/1/deposit.`, `Expected no open requests, found 1: POST /api/accounts/1/deposit`, `Cannot configure the test module when the test module has already been instantiated…`.
- Learner files written from the lesson text (card + deposit listings extracted, store spec written from the recipe's description): `Test Files 3 passed (3)`, `Tests 7 passed (7)`; `> 10` mutant → `TypeError: .toMatch() expects to receive a string, but got undefined`, `Tests 1 failed | 2 passed (3)`; `npm run check -- 25 --repo .course-state/rewrite/wt-22` → 3/3.
- Reused from earlier notes: the missing-await result, the four mutants table, the boundary deletion (`Tests 3 passed (3)` against `<= 10`), the sabotage check's printed lines, `whenStable before flush: still pending after 2000 ms` (lesson 24's trace).
**Docs fetched live (2026-12-22).** angular.dev/guide/testing ("New projects include `vitest` and `jsdom` by default"), components-basics (fixture = "a test harness for interacting with the created component and its corresponding element"), components-scenarios ("use them sparingly"; HTTP-level mocks recommended), http/testing (provider order quote), zoneless (detectChanges quote; TestBed zoneless by default), component-harnesses-overview (definition and "Angular Material provides a test harness for each component in the library" — the old unverified Material item is now verified).
**Unverified.** The With-your-assistant Try it depends on the assistant's output; the mutant suggested (`>= 0` in `hasPrevious`) was not run.
**Validator.** 0 errors; density warnings left are outputs, recipe items and code tokens in the reviewer checklist. Render-check ✔ (7 figures).
**Deferral ledger.** Picked up: lesson 24's spec waiting rules and the echo failures; lesson 23's `settle()`; lesson 18's jargon box (Spec, TestBed, fixture); lesson 20's HttpTestingController, now properly. Parked: the full-app test → lesson 44. Not picked up on purpose: lesson 04 parked "Mockito in detail and `@MockitoBean`" for lesson 25 by mistake (22 is Angular testing); flagged to the orchestrator.
**Split?** No. ~4,600 prose words, three ideas (component test + tools, what to fake, does it fail).
