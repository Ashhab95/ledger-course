# Lesson 16 — writer notes (P4)

## Sources
- Diff: `git -C reference diff lesson-16-start lesson-16-solution` (accounts-store.ts, money-pipe.ts, accounts-page.ts/.html new; account-card.ts/.html/.css, account-list.ts/.html, app.ts/.html changed). Start delta: three `*.lesson-16.spec.ts` specs.
- Checks: `checks.json` (3 checks), `checks/signals-shape.mjs`, BUILD-NOTES L16.

## Real output (worktree at `lesson-16-solution`, `--skip-nx-cache`)
- `npx nx test ledger-web --include='**/*.lesson-16.spec.ts'` → `Test Files 3 passed (3)`, `Tests 10 passed (10)`.
- `npx nx build ledger-web` → `main-EME4YYUM.js 221.31 kB` raw / `61.83 kB` transfer.
- In-place mutation experiment (upsert rewritten to `accounts[i] = account; return accounts;`): page spec fails with `AssertionError: expected 'AccountsTotal across all accounts: $1…' to contain '175.00'`, received `$150.00`; the store spec still passed (a fresh store per test reads `total` for the first time after the mutation). File restored.
- Lazy root service: a temporary probe spec showed 0 instances before the first `inject()` and exactly 1 shared instance after two components injected it. Spec deleted.

## Docs fetched
- https://angular.dev/essentials/signals · https://angular.dev/guide/signals · https://angular.dev/guide/signals/effect (quoted) · https://angular.dev/essentials/dependency-injection · https://angular.dev/guide/di · https://angular.dev/guide/di/creating-and-using-services · https://angular.dev/guide/components/outputs (quoted) · https://angular.dev/guide/templates/event-listeners · https://angular.dev/guide/templates/pipes · https://angular.dev/guide/components/host-elements · https://angular.dev/guide/components/styling · https://angular.dev/style-guide (quoted: "Prefer using the inject function over injecting constructor parameters").

## Deviations / things the orchestrator should know
- **`getCurrencySymbol` is deprecated** (`@deprecated 18.0` in `@angular/common` 22.2.5 typings: "Angular recommends relying on the Intl API"). The answer key's `MoneyPipe` uses it; the lesson shows the real file and flags it in a GOTCHA, offering the literal `'$'` as an alternative. Consider replacing it in the answer key (spec output is identical).
- **`@Service()` decorator (Angular 22):** the current DI docs (essentials, creating-and-using-services) teach `@Service()` as the shorthand for `@Injectable({ providedIn: 'root' })`; it exists in 22.2.5 (`declare const Service: ServiceDecorator`). The check requires `@Injectable({ providedIn: 'root' })`; the lesson explains both in a GOTCHA. The essentials DI page no longer shows `@Injectable` at all.
- CURRICULUM.md says "the currency pipe"; the answer key builds a custom `MoneyPipe` over `formatCurrency` instead. The lesson mentions the built-in `CurrencyPipe` once and teaches the custom pipe.
- `effect` is listed in the curriculum concepts but not used in the code; taught in the DEFINITION box and a quiz question only.
- Lazy creation of root services is not stated on the creating-and-using-services page; verified experimentally (see above).
- The docs styling page does not document `:host(<selector>)` (only `:host` and `:host-context()`); `:host(.highlighted)` is standard CSS Scoping syntax and works in the answer key (spec + build green).
- Figures 3.4 (boxes, signal graph), 3.5 (compare, injector vs Spring), 3.6 (boxes, events up / inputs down). Render-checked dark + light at 520: no overflow/overlap.
