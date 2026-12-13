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

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style: three opening questions, claim headings, carried example for the whole phase (Alice, account 1, deposits 25.00: `POST /api/accounts/1/deposits {"amount":"25.00"}` → 201, `"balanceAfter":"125.00"`), 6 figures numbered 23.1–23.6 (map, three-copies-vs-one panels, two generators, document tree, Account schema → Account.java / account.ts, validator grammar-vs-meaning panels), 2 keyidea, 2 worked, 3 yourturn, 2 traps, 1 tryit; prose 2,569 words. Recipe unchanged in substance.
- Re-verified on a throwaway worktree of lesson-26-solution (removed afterwards), backend on port 8087:
  - `curl` deposit `{"amount":"25.00"}` → `201`, `{"id":1,"accountId":1,"type":"DEPOSIT","amount":"25.00","balanceAfter":"125.00",…,"reference":"DEP-E304DFDF"}`; `{"amount":25.5}` (a JSON number) → 201, `"balanceAfter":"150.50"`; `{"amount":"0.00"}` → 400 problem `"errors":[{"field":"amount","message":"must be greater than or equal to 0.01"}]`.
  - `node -e 'console.log(150.50+0.1+0.2)'` → `150.79999999999998`; `(100.1).toFixed(20)` → `100.09999999999999431566`.
  - validate with duplicate operationId (transfer → deposit) → `- attribute paths.'/api/transfers'(post).operationId is repeated`, `[error] Spec has 1 errors.`
  - validate with unquoted `404:` keys → `No validation issues detected.`; contract-shape.mjs still passes.
  - validate with `Transactio` typo in the deposit 201 → error names `paths.'/api/accounts/{id}/deposits'(post).responses.201…Transactio is missing`, no Unused-model warning (Transaction is still used by TransactionPage).
  - `balance: type: integer` → validate passes; contract-shape.mjs prints `✘ Account.balance must be { type: string, format: number } …`.
  - Answer 1's compile errors (ApiMapper.java:[26,9], TS2322 in accounts-api.ts) were measured at lesson-26-solution with `balance` → `currentBalance`.
- Unverified: none new beyond the items above.
- Kit wishes: Figure 23.5 would read better as a true three-column table figure; Figure 23.2 could use edges between panels (kit `links`) to show "(a) becomes (b)".
- Validator (updated version, prof-notes directives accepted): 0 errors, 1 warning (23.3 "inputSpec" label lifted, cosmetic). Links: 5/5 ok. Render-check pending: nothing answered on port 4300 (ERR_CONNECTION_REFUSED); figures were checked by rendering the kit to PNG locally in the light palette.

## Figure pass (2026-12-12)
- 23.2: now uses `panels.links`: a muted "replaced by" arrow runs from (a)'s `ledger-api-shapes.md` to (b)'s crimson `ledger-api.yaml`, which is the story of the figure. (b)'s title shortened so the link does not cross it; look extended to name the arrow.
- 23.3: the lifted "inputSpec" pill sat on the YAML box's corner (validator warning); both generator edges are now orthogonal routes with their labels on the horizontal segments.
- 23.1: Angular app sub-line shortened ("components · forms") — it overflowed its 150px box by a pixel.
- 23.6: "Spec has 1 errors." box widened; panel titles in monospace.
- 23.4–23.6: backtick code spans in captions/looks.
- render-check ✔ (6 figures, 0 problems); validator 0 errors, 0 warnings.
