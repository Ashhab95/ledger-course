# Lesson 25 — writer notes (P4)

## Sources of truth
- Diff: `git -C reference diff lesson-25-start lesson-25-solution` (4 controllers, `ApiMapper`, 8 records deleted, POMs, YAML fixes). Start delta: `ContractConformanceTest` + one stale import removed from `DepositControllerTest`.
- Generated code read in a throwaway worktree of `lesson-25-solution` (and lesson-24/26 for comparison), removed afterwards.
- Checks: `checks/contract-impl.mjs` and the JUnit group command in checks.json.

## Real output used (all in throwaway worktrees; spec edits reverted with git checkout)
- Check command on the answer key: ledger-app `Tests run: 28, Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS`; surefire-ran → `31 test(s) in 10 class(es)`; contract-impl.mjs passes.
- Money `pattern` restored + `DepositRequest.amount: $ref Money` → `DepositControllerTest` 3/3 fail: `UnexpectedTypeException: HV000030: No validator could be found for constraint 'jakarta.validation.constraints.Pattern' validating type 'java.math.BigDecimal'. Check configuration for 'amount'`.
- `operationId: getAccount` → `fetchAccount` → `AccountController.java:[22,8] … is not abstract and does not override abstract method fetchAccount(java.lang.Long) in dev.ledger.api.AccountsApi` and `[35,3] method does not override or implement a method from a supertype`.
- Throwaway test (deleted): `context.getBean(AccountsApi.class).getClass()` = `dev.ledger.account.AccountController$$SpringCGLIB$$0`, `isAnnotationPresent(RestController.class)` = false.
- Generated annotations at this tag: OpenAccountRequest.ownerName `@NotNull @Pattern(regexp = "^.*\\S.*$") @Size(min = 1, max = 120)`, openingBalance `@NotNull @Valid @DecimalMin(value = "0")`, DepositRequest/TransferRequest.amount `@DecimalMin(value = "0.01")`; listTransactions size `@Min(1)` only (lesson 24 had `@Max(100)` too).

## Docs fetched (2026-12-11)
- https://openapi-generator.tech/docs/generators/spring — interfaceOnly, skipDefaultInterface, useBeanValidation.
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html — "If a controller has a class level @Validated, then method validation is applied through an AOP proxy." (quoted); the page also recommends removing class-level @Validated to use MVC's built-in method validation (Spring 6.1+). We cannot remove it: the generator puts it on the interface. Not flagged further in the lesson.
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods.html (concept link) and ann-requestmapping.html: the latter documents interface-declared mappings only for @HttpExchange, not for @RequestMapping on interfaces. Inheritance of @RequestMapping from the interface is verified by the passing controller tests, not by a quoted doc sentence.
- https://spec.openapis.org/oas/v3.0.3 — Schema Object keywords.

## Deviations / unverified
- curriculum.json title is "Implementing the contract" (CURRICULUM.md adds "— and reading the generated models"); frontmatter uses curriculum.json.
- "TypeScript keeps no validation" verified on the generated files (deposit-request.ts has `amount: string` only).
- `@RestController` not being `@Inherited` is inferred from the observed `false`; consistent with Spring's annotation definition but not quoted.

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style around the phase's carried example (Alice deposits 25.00): 6 figures (25.1 the deposit's path through ledger-app as a stack, 25.2 controller before/after compare, 25.3 renamed-operation ripple, 25.4 pattern vs minimum panels, 25.5 ApiMapper seam, 25.6 CGLIB proxy). Boxes: 2 keyidea, 2 worked, 3 yourturn, 2 trap, 1 tryit. Prose 2,289 words.
- Re-verified in a throwaway worktree of lesson-26-solution (backend on port 8087; removed afterwards):
  - curl deposit `"25.00"` → 201 `…"amount":"25.00","balanceAfter":"125.00"…"reference":"DEP-E304DFDF"`; `"0.00"` → 400 `"errors":[{"field":"amount","message":"must be greater than or equal to 0.01"}]`; JSON number `25.5` → 201 `"amount":"25.50","balanceAfter":"150.50"`.
  - YAML `DepositRequest.amount` → `value`: `AccountController.java:[49,109] cannot find symbol / symbol: method getAmount() / location: variable request of type dev.ledger.api.model.DepositRequest`.
  - YAML `Account.balance` → `currentBalance`: `ApiMapper.java:[26,9] cannot find symbol / symbol: method balance(java.math.BigDecimal) / location: class dev.ledger.api.model.Account`.
  - YAML adds required `memo` to DepositRequest: `ledger-app` compiles (BUILD SUCCESS); `-Dgroups=lesson-11` → DepositControllerTest 3/3 fail: `expected: 201 but was: 400`, `expected: 404 but was: 400`, `expected: "amount" but was: "memo"`.
  - Lesson-22 message "amount must be at least 0.01" is read from the lesson-22 record's `@DecimalMin(message = …)` and ApiExceptionHandler's use of `getDefaultMessage()` (code read, not re-run at lesson 22).
- Docs fetched 2026-12-12: Spring MVC @RequestBody page (two sentences quoted: HttpMessageConverter deserialisation; @Valid → MethodArgumentNotValidException → 400).
- Unverified: Your turn "Three questions to the bean" (a) `instanceof` = true is from Java subclass semantics, not run.
- Kit wishes: 25.1 is a natural `sequence` figure (browser → Jackson → controller → service → mapper) with step badges once the kit's sequence type is validated.
- Validator: 0 errors, 1 cosmetic warning. Links 5/5 ok. Render-check pending (no server on 4300); figures eyeballed via local kit render.

## Figure pass (2026-12-12)
- 25.6: the "returns" pill was lifted off a 40px edge (validator warning); the three boxes are now a vertical chain (getBean → CGLIB subclass → your class) with both labels on their own segments. Legend entry for the muted relationship arrow.
- 25.4: "pattern on Money" wrapped in its box; left column widened. Panel titles use code spans.
- 25.1 deliberately kept as a `stack` (not converted to `sequence`): its look argues about layers ("generated at the top and bottom, hand-written in between"), which a lifeline diagram would not show; the request goes one way through it with no interesting returns.
- 25.1–25.6: backtick code spans in captions and looks.
- render-check ✔ (6 figures, 0 problems); validator 0 errors, 0 warnings.
