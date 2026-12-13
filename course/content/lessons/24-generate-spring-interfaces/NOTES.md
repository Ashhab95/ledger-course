# Lesson 24 — writer notes (P4)

## Sources of truth
- Diff: `git -C reference diff lesson-24-start lesson-24-solution` (new `ledger-contract/pom.xml`; parent: `openapi-generator.version` property + first `<module>`). Start commit adds no files.
- Generated code read from a throwaway worktree of `lesson-24-solution` after `./mvnw -pl ledger-contract generate-sources` (removed afterwards): `AccountsApi.java`, `model/Account.java`, `model/TransactionType.java`, `TransactionsApi.java`.
- Check: `checks/plugin-shape.mjs` described item by item.

## Real output used
- `./mvnw -pl ledger-contract compile` → `openapi-generator:7.27.0:generate (generate-ledger-api)`, `resources:3.5.0`, `compiler:3.15.0:compile`, `Compiling 16 source files with javac [debug parameters release 21]`.
- `./mvnw validate` → reactor order parent, Contract, Core, App. `help:evaluate -N project.modules` → contract, core, app.
- Second `generate-sources` run rewrites all 16 files (no skip by default; README: `skipIfSpecIsUnchanged` default false).
- Relative `<inputSpec>../../../libs/…` from `apps/ledger-api` → `[ERROR] failed to read resource listing` + `Code generation failed` (tested in the throwaway worktree; file restored).
- `-X` → `(f) inputSpec = …/ledger-contract/../../../libs/api-contract/openapi/ledger-api.yaml`, `(f) addCompileSourceRoot = true`.
- Generated `Account.java` at this tag: `id` has no `@NotNull` (readOnly), `balance` has `@NotNull @Valid @Pattern(regexp = "^-?\\d+\\.\\d{2}$")` (Money's pattern), `openedAt` is `Instant` with `@DateTimeFormat`.

## Docs fetched (2026-12-11)
- https://openapi-generator.tech/docs/plugins — "default phase is `generate-sources` phase" (quoted).
- https://openapi-generator.tech/docs/generators/spring — option descriptions and defaults for every option in the table (interfaceOnly, useSpringBoot4, useTags, skipDefaultInterface, openApiNullable default true, documentationProvider default springdoc, annotationLibrary default swagger2, useBeanValidation, useResponseEntity, dateLibrary java8).
- openapi-generator-maven-plugin README — addCompileSourceRoot (quoted), output default `${project.build.directory}/generated-sources/openapi`, typeMappings/importMappings, generateSupportingFiles/ApiTests defaults true, skipIfSpecIsUnchanged default false.
- https://maven.apache.org/guides/mini/guide-configuring-plugins.html — execution id rules, configuration outside executions (quoted).
- https://maven.apache.org/guides/introduction/introduction-to-plugins.html — Mojo/goal (quoted).
- https://maven.apache.org/guides/mini/guide-generating-sources.html — generate-sources then compile.

## Deviations / unverified
- CURRICULUM says `spring-boot-starter-webmvc` "provided"; the answer key uses default (compile) scope. The lesson follows the answer key.
- Answer key also sets `annotationLibrary=none`, `useBeanValidation`, `useResponseEntity`, `dateLibrary=java8` beyond the curriculum list; all documented in the table.
- "DateTime defaults to OffsetDateTime" is from observation (generated imports include `java.time.OffsetDateTime`), not from a docs table.
- "readOnly drops @NotNull" is observed generator behaviour (Account.getId()), not quoted from docs.

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style; carried example is the phase's deposit (`DepositRequest` → `DepositRequest.java`, `AccountsApi.deposit`). 5 figures (24.1 execution glue, 24.2 inputSpec resolution compare, 24.3 snapshot panels of ledger-contract after clean / generate-sources / compile, 24.4 reactor timeline, 24.5 DepositRequest schema → class anatomy). Boxes: 2 keyidea, 2 worked, 4 yourturn, 1 trap, 1 tryit. Prose 2,141 words.
- POM listing is now marked as an excerpt with reading comments (the file's own comments omitted); everything else is line-for-line from lesson-24-solution.
- Re-verified in throwaway worktrees (lesson-24-solution and lesson-26-solution, removed afterwards):
  - L24 tag `./mvnw -pl ledger-contract compile`: enforcer:3.6.3, openapi-generator:7.27.0:generate (generate-ledger-api), resources:3.5.0, compiler:3.15.0, `Compiling 16 source files with javac [debug parameters release 21]`, BUILD SUCCESS, Total time 1.582 s; 16 .class files under target/classes/dev/ledger/api.
  - L24 tag `DepositRequest.getAmount()` carries `@NotNull @Valid @Pattern(regexp = "^-?\\d+\\.\\d{2}$")`.
  - Appending `// my edit` to the generated DepositRequest.java, then `generate-sources`: `writing file` ×16 and the edit is gone.
  - `./mvnw -pl ledger-contract validate`: only `enforcer:3.6.3:enforce (enforce-java)`, no target/ created. `clean` → `clean:3.5.0:clean`, deletes target.
  - Generated Transaction.getId() has `@NotNull` (not readOnly), Account.getId() has none.
  - `.gitignore` line 52 is `target/` at lesson-24-solution.
- Docs re-fetched 2026-12-12: spring generator page (option descriptions/defaults quoted in the table: interfaceOnly, useTags, skipDefaultInterface, useBeanValidation, useResponseEntity, openApiNullable, useSpringBoot4).
- Unverified: "the generator drops @NotNull for readOnly properties because a client never sends them" — the behaviour is observed, the reason is our reading.
- CURRICULUM.md says webmvc `provided`; the answer key uses compile scope; the lesson follows the answer key (says "compile scope, Maven's default").
- Kit wishes: 24.3 would benefit from panel-to-panel links; 24.1 "writes" pill is lifted (cosmetic).
- Validator: 0 errors, 3 cosmetic warnings (edge labels lifted). Links 6/6 ok. Render-check pending (nothing listening on 4300); figures eyeballed via a local kit render in the light palette.

## Figure pass (2026-12-12)
- 24.1: the goal and phase boxes hung under `<execution>` with no arrow, though the caption says the execution names the goal and binds the phase; added "names" and "binds to" arrows (orthogonal, sharing one trunk). Boxes re-spaced so the "writes" pill stays on its line (validator warning); the note moved under the phase box and the figure height raised to 256 (with height 230 the note was drawn over the legend). Legend entry for the muted file arrows.
- 24.3: per-panel accent — (b) `generate`, (c) `javac` — and the look names them; boxes re-spaced and the "generate" label set in sans so no pill is lifted (2 validator warnings). Panel titles in monospace.
- 24.2, 24.4, 24.5: backtick code spans in captions/looks.
- render-check ✔ (5 figures, 0 problems); validator 0 errors, 0 warnings.
