# Lesson 35 — answer-key notes (P2)

## Start delta (`lesson-34-solution..lesson-35-start`, 2 files)
- EDITED (import line only): `libs/web/ui/src/lib/account-card.lesson-15.spec.ts`, `account-list.lesson-15.spec.ts` now `import { Account } from './account';` instead of `@ledger/web/data-access` — course specs may not violate the rule the lesson introduces. (`./account` does not exist in ui yet → web-ui's tests do not compile at the start state.)
- The learner's own `libs/web/ui/src/lib/account-card.spec.ts` has the same import and is fixed BY THE LEARNER (lint names it).

## Solution delta
1. Tags in all eight `project.json` files (`"tags": ["type:…", "scope:…"]`):
   | project | tags |
   |---|---|
   | ledger-web | type:app, scope:web |
   | web-feature-accounts, web-feature-auth | type:feature, scope:web |
   | web-ui | type:ui, scope:web |
   | web-data-access | type:data-access, scope:web |
   | api-client | type:client, scope:web |
   | api-contract | type:contract, scope:shared |
   | ledger-api | type:api, scope:api |
   (`type:service` from CURRICULUM arrives with the notifications service in L37; its builder must tag it and add a constraint — the L35 check requires a tag pair on EVERY project and a constraint for every tag in use.)
2. Root `eslint.config.mjs`: the generated catch-all `{ sourceTag: '*', onlyDependOnLibsWithTags: ['*'] }` is replaced by ten constraints:
   - `type:app` → feature, ui, data-access, client · `type:feature` → ui, data-access, client · `type:ui` → ui · `type:data-access` → data-access, client · `type:client` → contract · `type:api` → contract · `type:contract` → `[]`
   - `scope:web` → web, shared · `scope:api` → api, shared · `scope:shared` → shared
   `enforceBuildableLibDependency: true` and the `allow` regex for eslint configs were already there (workspace preset) and stay.
3. Same file: `ignores: ['**/dist', '**/out-tsc', '**/src/generated/**']` — generated client code is not linted.
4. Fix the violations: NEW `libs/web/ui/src/lib/account.ts` (`export interface Account { id; ownerName; balance: string; openedAt }` — the shape the components render), exported from ui's `index.ts`; `account-card.ts`, `account-list.ts` and the learner's `account-card.spec.ts` import `./account`. Features keep passing data-access accounts into `<ledger-account-list>`: TypeScript is structural, no mapping code. `libs/web/ui/package.json` loses the `@ledger/web/data-access` peer dependency (`nx lint web-ui --fix`, rule `@nx/dependency-checks`).

## Real output
- After steps 1–2, before step 4 — `npx nx run-many -t lint` (6 projects have a lint target: ledger-web, api-client, four libs; ledger-api and api-contract have none): only `web-ui:lint` fails, with five identical errors:
  `…/libs/web/ui/src/lib/account-card.ts  3:1  error  A project tagged with "type:ui" can only depend on libs tagged with "type:ui"  @nx/enforce-module-boundaries` (also `account-list.ts 2:1`, `account-card.lesson-15.spec.ts 2:1`, `account-list.lesson-15.spec.ts 2:1`, `account-card.spec.ts 2:1`) — `✖ 5 problems (5 errors, 0 warnings)`.
- After step 4: `libs/web/ui/package.json  7:5  error  The "@ledger/web/data-access" package is not used by "web-ui" project  @nx/dependency-checks` → `--fix` → `Successfully ran target lint for 6 projects`.
- Before step 3 (state since L26): `api-client:lint` → `✖ 134 problems (44 errors, 90 warnings)` from generated files (e.g. `'keyAndValues' is never reassigned. Use 'const' instead  prefer-const`, `Unexpected any  @typescript-eslint/no-explicit-any`).
- Probes (temp files, removed) — exact messages:
  - ui imports `@ledger/api-client`: `A project tagged with "type:ui" can only depend on libs tagged with "type:ui"`
  - data-access imports `@ledger/web/ui`: `A project tagged with "type:data-access" can only depend on libs tagged with "type:data-access", "type:client"`
  - feature-accounts imports `@ledger/web/feature-auth`: `A project tagged with "type:feature" can only depend on libs tagged with "type:ui", "type:data-access", "type:client"`
  - app imports `@ledger/web/feature-accounts` STATICALLY: `Static imports of lazy-loaded libraries are forbidden.` (no tag involved)
  - feature imports `'../../../ui/src/lib/money-pipe'`: `Projects cannot be imported by a relative or absolute path, and must begin with a npm scope` (no tag involved)
  - every probe also triggers `The "<project>" project uses the following packages, but they are missing from "peerDependencies":` (`@nx/dependency-checks` on the library's package.json) — a second, unrelated error on the same run; tell the learner which line is the boundary one.
- Graph after the fix: `web-ui → (nothing)`. `nx show projects --affected -t test --files=libs/web/data-access/src/lib/accounts-store.ts` no longer lists web-ui.
- Circular dependencies ("flagged even without tags" in CURRICULUM): NOT reproduced here (would need two libraries importing each other); the message text is UNVERIFIED — do not quote one.

## Docs fetched live (2026-12-12)
- https://nx.dev/docs/features/enforce-module-boundaries — rule `@nx/enforce-module-boundaries`; flat-config block with `files` + `rules`; tags in project.json (`"tags": ["scope:client"]`); "Projects without any tags cannot depend on any other projects." (unless a constraint allows `"*"`); sample message `A project tagged with "scope:admin" can only depend on projects tagged with …` — NOTE the page says "projects tagged", Nx 24.0.5's ESLint rule prints "**libs** tagged" (observed). The page also mentions a language-agnostic alternative `@nx/conformance/enforce-project-boundaries` (Nx Enterprise/conformance; not used).
- https://nx.dev/docs/guides/enforce-module-boundaries/tag-multiple-dimensions — one tag per dimension (`["scope:client", "type:feature"]`); type rules in the guide: app → feature/ui/util, feature → ui/util (not app, not another feature), ui → ui (+util), util → util; `allSourceTags`: "Each tag in the array must be matched for a constraint to be applied."
- https://nx.dev/docs/guides/enforce-module-boundaries/ban-dependencies-with-tags — `notDependOnLibsWithTags` "will also follow down the _entire dependency tree_".
- https://nx.dev/docs/kb/enforce-module-boundaries — option table: `allow` `[]`, `depConstraints` `[]`, `enforceBuildableLibDependency` default `false` ("Enable to restrict the buildable libs from importing non-buildable libraries"), `checkDynamicDependenciesExceptions`, `banTransitiveDependencies`, `allowCircularSelfDependency`, `buildTargets` `["build"]`; constraint keys `sourceTag` / `allSourceTags` / `onlyDependOnLibsWithTags` / `notDependOnLibsWithTags` / `allowedExternalImports` / `bannedExternalImports`; "When several constraints match a source project, all of them apply" (paraphrase of the fetched summary — re-read before quoting verbatim).
- NOT fetched: https://nx.dev/docs/guides/enforce-module-boundaries/tags-allow-list (CURRICULUM link). `bannedExternalImports` is documented in the kb page above but NOT used in the answer key (CURRICULUM lists "banning external imports" as a concept only).

## Deviations / notes for the writer
- CURRICULUM says "app → anything"; the key lists four types explicitly so an app can never import another app or `type:api`.
- The ESLint rule only sees `import` statements in linted files. The `ledger-api → api-contract` edge is an `implicitDependencies` entry and Java is not linted, so the `type:api`/`scope:api` constraints are declarations of intent today; they start to bite when a TypeScript project gets those tags. Say so.
- The lint target is inferred (`@nx/eslint/plugin`, `eslint .` in each project that has an eslint config, plus `api-client`, which sits under the root config) — the bridge to L36.
- Two different `Account` interfaces now exist (ui's render shape, data-access's API shape). This is the lesson's design point (structural typing at the seam), not an accident; `scripts/lib/web-layout.mjs` concatenates same-named files so the L15/L17 checks see both.

## Prof-notes rewrite (lesson writer, 2026-12-12)
- **Written from scratch** in the prof-notes style: lesson.md (6 figures: boxes ×2, sequence, panels ×2, compare), quiz.json (4 questions), hints.json (3 levels). Title = curriculum title "Module boundaries" (validator requires it).
- **New real output captured** (throwaway worktree of lesson-35-solution, Nx 24.0.5, NX_DAEMON=false, all probes reverted):
  - ui → FEATURE probe (the assignment's "ui imports a feature" error). `account-card.ts` + `import { authRoutes } from '@ledger/web/feature-auth'`: `4:1 error A project tagged with "type:ui" can only depend on libs tagged with "type:ui" @nx/enforce-module-boundaries`, plus `4:3 … missing from "peerDependencies": - @ledger/web/feature-auth @nx/dependency-checks` on `libs/web/ui/package.json`; `✖ 2 problems`. With the import in place `nx test web-ui` still passes (4 files / 11 tests) and `nx graph` shows `web-ui → web-feature-auth (static)`.
  - Same probe with lesson 34's catch-all eslint.config.mjs: only the dependency-checks error (boundary rule silent).
  - ui → `@ledger/web/feature-accounts`: `Circular dependency between "web-ui" and "web-feature-accounts" detected: web-ui -> web-feature-accounts -> web-ui` + "Circular file chain" list — identical with the catch-all config. **This verifies the "circular dependencies flagged even without tags" concept the builder left unverified.** The cycle is reported INSTEAD of the tag message.
  - Both constraints apply: api-client temporarily retagged `scope:api` → data-access lint: `A project tagged with "scope:web" can only depend on libs tagged with "scope:web", "scope:shared"` (×4).
  - Untagged data-access: its imports → `A project without tags matching at least one constraint cannot depend on any libraries` (4 errors); feature-auth's imports of it → the type:feature message (2 errors).
  - Structural typing: deleting `openedAt` from data-access's Account → `nx test web-feature-accounts`: `TS2322: Type 'import("libs/web/data-access/src/lib/account").Account[]' is not assignable to type 'import("libs/web/ui/src/lib/account").Account[]'. Property 'openedAt' is missing …` at `accounts-page.html:12:3` (+ TS2353 from spec literals).
  - Affected: `--files=libs/web/data-access/src/lib/accounts-store.ts -t test` → L34: 5 projects incl. web-ui; L35: 4, no web-ui.
  - Start state: `nx test web-ui` → `TS2307: Cannot find module './account'`; lint passes. Solution: `run-many -t lint` 6 projects in 3.0 s; web tests 11+17+23+4+8 = 63.
  - `nx show project web-ui --json` tags include an inferred `npm:private` (from package.json `private: true`) — not mentioned in L35, available to L36.
- **Docs fetched live (curl):** nx.dev features/enforce-module-boundaries, guides/…/tag-multiple-dimensions, …/tags-allow-list (builder had not fetched it), …/ban-dependencies-with-tags, kb/enforce-module-boundaries; typescriptlang.org handbook type-compatibility (quoted verbatim).
- **Unverified / reasoning only:** Your turn "util library" (c) — that a tag without a constraint leaves only the other dimension's rule in force is reasoned from the rule semantics, not run. The kb page does not state "all matching constraints apply" in one sentence; the lesson states it as observed behaviour (scope probe above).
- Validator: 0 errors, 0 warnings (2,575 words incl. Your-turn solutions). Link check: 6/6 ok. Render-check: ✔ at 2560×1440 and 1512×982, IDE open/closed, both themes, 640/1400 columns.

## Intuition-first rewrite (format 3, 2026-12-22, lesson writer)
- **Idea order:** the order exists only in folder names (the one wrong arrow, why arrows matter for affected) → what a linter is, ESLint, and the boundary rule's catch-all (a rule enforces only what you write down) → tag = label on the door, constraint = house rule written in terms of labels; the two dimensions; "a project with two tags must pass every matching constraint" → reading a refusal (block per file, rule id, line, message that names the importer's tag) + the dependency-checks trap → **the code is wrong, or the rule is** (the decision the brief asked the learner to own; util library as the rule-is-incomplete case) → cycles refused without configuration → untagged projects → the fix (ui owns its Account; structural typing) → what the rule cannot see (Java; generated code ignored).
- **Pictures:** lesson 33's rooms with doors; new for 35 per pictures.md: house rules about which rooms may open a door into which; the tag is the sign on the door, the constraint a house rule written in terms of signs ("rooms signed nursery may only open doors into rooms signed nursery or bathroom"). Proposed pictures.md addition: lesson 35, "the sign on a room's door" = a tag.
- **Modelled on:** Nx's enforce-module-boundaries feature page + tag-multiple-dimensions guide for order; the decision section in the style of the Prof-Notes "which is wrong" reasoning. Own words.
- **Run (2026-12-22):** worktree `.course-state/rewrite/wt-35` at lesson-35-start (node_modules symlinked). Start: `nx run-many -t lint` passed for 6 projects while `libs/api-client/src/generated` was absent; after `nx run api-client:generate`, `nx lint api-client` → `✖ 134 problems (44 errors, 90 warnings)` (the recipe says "if the generated client is present"). Tags applied with the table (project.json files byte-identical to the solution), eslint.config.mjs from the listing (= solution). `nx lint web-ui` → exactly three boundary errors (account-card.spec.ts 2:1, account-card.ts 3:1, account-list.ts 2:1), `✖ 3 problems`. After account.ts + index export + three import edits (files identical to the solution): `7:5 error The "@ledger/web/data-access" package is not used by "web-ui" project @nx/dependency-checks`; `--fix` → package.json identical to the solution. `npm run check -- 35 --repo .course-state/rewrite/wt-35` → 4/4 passed. Worktree removed.
- **Reused from the 2026-12-12 notes (answer key unchanged):** probe outputs (ui → feature-auth five-problem block, feature → feature message, data-access → ui message, static import of a lazy library `Static imports of lazy-loaded libraries are forbidden.`, cycle message with and without tags, scope retag message, untagged message), TS2322 at accounts-page.html:12:3, affected 5 → 4.
- **Docs fetched live 2026-12-22:** nx.dev features/enforce-module-boundaries ("Projects without any tags cannot depend on any other projects."); guides/enforce-module-boundaries/tag-multiple-dimensions; typescriptlang handbook type-compatibility (quote unchanged).
- **Deferral ledger:** origin of the `lint` target and the `maven:` tags → lesson 36; `type:service` for notifications → lesson 37 (its builder already tags it per the old notes). Picked up here from lesson 34: the static-import-of-a-lazy-library rule (in the "Which project would lint catch?" Your turn).
- **Unverified:** util Your turn (c) is reasoned, as before, and says so.
- **Lost its home:** the old "notDependOnLibsWithTags" / allow-list paragraph is reduced to one lookup sentence; the old Figure 35.6 (affected compare) became one paragraph.
- **Map need:** same as lesson 34 (no `web-libs` part in the workspace view).
- **Split:** not recommended (≈3,900 words).
