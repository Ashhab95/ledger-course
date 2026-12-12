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
