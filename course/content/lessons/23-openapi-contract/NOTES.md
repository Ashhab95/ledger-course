# Lesson 23 — writer notes (P4)

## Sources of truth
- Diff: `git -C reference diff lesson-23-start lesson-23-solution` (YAML: deposits, transactions, transfers paths + 7 schemas; new `libs/api-contract/project.json`, `openapitools.json`). Start delta: the partial YAML (bank + accounts as the worked example).
- Generated names in the name table (AccountsApi.deposit(Long, DepositRequest), AccountsService.deposit({ id, depositRequest })) were read from real generator output at lesson-24/26-solution, not guessed.
- Checks: `checks/contract-shape.mjs` described field by field.

## Real output (throwaway worktree of lesson-23-solution, removed afterwards)
- `npx nx run api-contract:validate --skip-nx-cache` → `Validating spec (…)` / `No validation issues detected.` / `Successfully ran target validate for project api-contract`.
- Typo `TransferRequst` in one `$ref` → `Errors: - attribute paths.'/api/transfers'(post)…#/components/schemas/TransferRequst is missing`, `Warnings: - Unused model: TransferRequest`, `[error] Spec has 1 errors.`
- contract-shape.mjs passes: `Checked: the contract is complete and precise.`

## Docs fetched (2026-12-11)
- https://spec.openapis.org/oas/v3.0.3 — operationId (quoted), format "open string-valued property" (quoted), Components "Holds a set of reusable objects…" (quoted), readOnly "Declares the property as “read only”" (quoted).
- https://learn.openapis.org/ — quoted in FROM THE DOCS.
- https://openapi-generator.tech/docs/usage#validate — validate description (quoted), `-i` description.
- https://openapi-generator.tech/docs/installation — npm package "cross-platform wrapper around the .jar artifact" (quoted).
- https://nx.dev/docs/reference/project-configuration — targets/executors.

## Unverified / deviations
- The installation page does not mention `openapitools.json`; its role (the wrapper's config file whose `generator-cli.version` selects the jar) is from the wrapper's behaviour and its `config.schema.json`, not from a fetched doc page.
- "openapi-generator reads string+number as a decimal → BigDecimal / string" is verified from generated output (Account.java `private BigDecimal balance`, account.ts `balance: string`), not from a docs table (the spring docs page has no type-mapping table for it).
- CURRICULUM lists prereq L14 only; I added 17 (the hand-written TS interfaces phase 4 replaces).
- The L23 solution keeps `pattern` on Money; lesson 25 removes it. The lesson tells the learner to leave it.
