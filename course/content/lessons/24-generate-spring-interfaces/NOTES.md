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
