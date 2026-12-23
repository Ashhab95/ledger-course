# Lesson 30 — answer-key notes (P2)

## Start delta (`lesson-29-solution..lesson-30-start`)
- NEW `ledger-app/src/test/java/dev/ledger/SwaggerUiTest.java` — `@SpringBootTest(webEnvironment = RANDOM_PORT)` + `@AutoConfigureRestTestClient` + `RestTestClient`: `/swagger-ui/index.html` 200, `/openapi/ledger-api.yaml` 200 containing `openapi: 3.0.3`, `/v3/api-docs` lists `"/api/accounts"`.
- NEW `ledger-app/src/test/java/dev/ledger/ContractDriftTest.java` shipped as a SKELETON whose only test body is `fail("implement me")`; the Javadoc is the recipe (SnakeYAML `new Yaml().load(text)`, `JsonMapper` bean, `containsAll`). This is the one check file the learner edits by design (the structural check refuses the skeleton string). At start all 4 tests fail (three 404s + the skeleton).
- No stubs, no dependency changes in the start commit. `RestTestClient` needs NO extra dependency: `spring-boot-starter-webmvc-test` (present since L05) depends on `spring-boot-resttestclient` (verified in `~/.m2/.../spring-boot-starter-webmvc-test-4.1.2.pom`).

## Solution delta
- Parent `pom.xml`: `<springdoc.version>3.2.0</springdoc.version>` (not managed by Boot's BOM).
- `ledger-app/pom.xml`: `org.springdoc:springdoc-openapi-starter-webmvc-ui:${springdoc.version}`; `maven-resources-plugin` execution `copy-openapi-contract` (phase `generate-resources`, goal `copy-resources`, `${project.basedir}/../../../libs/api-contract/openapi` → `${project.build.outputDirectory}/static/openapi`, include `ledger-api.yaml`, no filtering).
- `application.yaml`: `springdoc.swagger-ui.url: /openapi/ledger-api.yaml` — Swagger UI renders the CONTRACT; `/v3/api-docs` stays code-derived for the drift test.
- `ContractDriftTest`: GET both documents, `paths` keys of the YAML ⊆ `paths` keys of `/v3/api-docs` (Jackson 3 `JsonNode.propertyNames()`).

## Verified live (docs)
- https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html — `@AutoConfigureRestTestClient` is in `org.springframework.boot.resttestclient.autoconfigure`; `RestTestClient` in `org.springframework.test.web.servlet.client`; example `restClient.get().uri("/").exchange().expectStatus().isOk().expectBody(String.class)`.
- https://springdoc.org/ — artifact `springdoc-openapi-starter-webmvc-ui`, defaults `/swagger-ui.html` → `/swagger-ui/index.html`, `/v3/api-docs`; `springdoc.swagger-ui.url` = "custom OpenAPI file for Swagger UI to load" (ignored if `urls` is used). Site currently shows 3.2.1; the course pins 3.2.0 (CLAUDE.md toolchain) and it works with Boot 4.1.2.
- https://maven.apache.org/plugins/maven-resources-plugin/examples/copy-resources.html — execution shape (`copy-resources`, `outputDirectory`, `resources/resource/directory`).

## For the lesson writer
- Real output: `./mvnw -q -B test -Dgroups=lesson-30` → `Tests run: 4, Failures: 0`; the structural check prints 13 ✔.
- GOTCHA material: springdoc's document comes from the controllers, so with `documentationProvider=none` in the generator the operation summaries/descriptions are missing from `/v3/api-docs` — another reason the UI should load the contract. The copy happens at build time; `src/main/resources/static/openapi/` must NOT exist (the check fails if it does).
- `/swagger-ui.html` answers with a redirect to `/swagger-ui/index.html`; the test hits the final URL to avoid depending on redirect handling.

## Prof-notes rewrite (2026-12-12) — lesson written from scratch
- New lesson.md (prof-notes style: questions → sections → answers/takeaways), quiz.json (5 q), hints.json (3 levels).
- Re-verified by running the solution tag in a throwaway worktree (backend on :8127):
  - `/swagger-ui.html` → `302 Location: /swagger-ui/index.html`; `/v3/api-docs` = 5,606 bytes, `openapi 3.1.0`, title `OpenAPI definition` v0, tags `*-controller`, every operation documented as `200` only, no summaries; contract = 11,560 bytes. Real deposit → `HTTP/1.1 201`.
  - `/v3/api-docs/swagger-config` contains `"url":"/openapi/ledger-api.yaml"`. Startup WARNs about api-docs / swagger-ui enabled by default (quoted).
  - Swagger UI (Playwright): title `Ledger API 0.1.0 OAS 3.0`, sections Bank | Accounts | Transactions | Transfers, server dropdown `http://localhost:8080 - Local development`; after Explore `/v3/api-docs`: `OpenAPI definition v0 OAS 3.1`, four `-controller` sections, empty summaries.
  - `process-resources` log order: `resources:3.5.0:copy-resources (copy-openapi-contract)` then `resources:3.5.0:resources (default-resources)`; packaged jar contains `BOOT-INF/classes/static/openapi/ledger-api.yaml` (11,560 bytes).
  - Drift experiment: `GET /api/statements` under new tag `Statements` → BUILD SUCCESS, `StatementsApi.java` and `statements.service.ts` generated, `ContractDriftTest` fails with `… could not find the following element(s): ["/api/statements"]`, SwaggerUiTest 3/3. `DELETE /api/accounts/{id}` under Accounts → compile error `AccountController is not abstract and does not override abstract method closeAccount(java.lang.Long)`.
  - Start tag: 4/4 fail (3× `Status expected:<200 OK> but was:<404 NOT_FOUND>`, 1× `AssertionError: implement me`). Solution: 3 + 1 pass.
  - Filtering experiment: effective POM gives the resources plugin `<delimiter>@</delimiter>`, `useDefaultDelimiters=false` (from spring-boot-starter-parent). With `<filtering>true</filtering>` the copied contract is byte-identical today; a test line `@project.version@ and ${project.version}` became `0.1.0-SNAPSHOT and ${project.version}`.
- Docs quoted live: springdoc.org ("works by examining an application at runtime…", `springdoc.swagger-ui.url` = "the path of a custom OpenAPI file"); Boot servlet docs ("serves static content from a directory called /static…", mapped on `/**`); Boot testing docs (RANDOM_PORT "Embedded servers are started and listen on a random port", `@AutoConfigureRestTestClient`).
- Unverified: none beyond the builder's notes. *Try it out* → Execute in Swagger UI was not clicked by Playwright; the 201 claim comes from the identical curl request.
- Figures: 6 (27.1 boxes, 27.2 compare, 27.3 panels, 27.4 stack, 27.5 panels, 27.6 sequence with step badges). Rendered locally through the kit (scratch preview script, dark + light) — no overlaps seen. Render-check pending (no course server on :4300).
- Validator: 0 errors, 0 warnings; links 4/4 ok.
- Check-message nit (not fixed, check files are course-owned): springdoc-shape.mjs says filtering would rewrite `${…}`; under Boot's parent it rewrites `@…@` tokens instead.

## Figure pass (2026-12-12)
- 27.6: return labels shortened ("200 · YAML", "200 · derived JSON"): the sans pills were narrower than their text, so the dashed lines ran into the letters; `containsAll?` in monospace.
- 27.3: "cp, once" pill had the same problem; now the monospace `cp (once)`. Panel titles in monospace.
- 27.1: legend entry for the dashed "generates" edge; label "generates, L27".
- 27.4, 27.5: backtick code spans in captions/looks/titles. 27.2 unchanged.
- render-check ✔ (6 figures, 0 problems); validator 0 errors, 0 warnings.

## Intuition-first rewrite (format 3), 2026-12-22
- **Idea list, in order:** (1) a display copy of the form book: Swagger UI and springdoc, two new addresses; (2) two descriptions of one server: the contract (promise) vs `/v3/api-docs` (derived from running code; exact about paths, blind to statuses chosen in method bodies, error replies, summaries) → Swagger UI shows the contract; (3) getting the contract into the jar: Boot's static folder, the build makes the copy (resources-plugin execution booked into `generate-resources`, XML as lookup), filtering trap; (4) the drift the compilers cannot see: a new tag = a checklist nobody signed; promise ⊆ reality; (5) the drift test the learner writes (read as the Python they would write); (6) phase 4 joined up: one file, four uses (table + flow figure 30.6).
- **Pictures:** display copy of the form book at the window (pictures.md, lesson 30); unsigned checklist (lesson 28's picture) for a new tag. Where it stops fitting: the display copy also sends real requests to the real server (Try it out changes Alice's balance), said in the Try it.
- **Book modelled on:** Walls, *Spring in Action*, ch. 7's order (REST endpoint → documenting it → testing it over HTTP); springdoc's own Getting Started for the two addresses. No text quoted.
- **Run for real (scratch worktree `.course-state/rewrite/wt-27` at `lesson-30-start`, removed afterwards):** task done from the lesson text (POM blocks, YAML block and test body extracted from lesson.md) → `node scripts/check.mjs 27 --repo <wt>` 2/2 passed (four tests green; springdoc-shape 13 ✔). Reused from the builder's and earlier notes (answer key unchanged): curl outputs (302, `/v3/api-docs` header line), the "three answers" table, process-resources log order, jar entry size 11,560, the statements experiment and its failure message, closeAccount compile error, start-state failures, Swagger UI page contents (Playwright), filtering behaviour.
- **Unverified:** Your turn "The other direction" is reasoning from the assertion, said in the solution.
- **Deferral ledger:** → lesson 31 (the guard lets `/swagger-ui/**`, `/v3/api-docs/**`, `/openapi/**` through), → lesson 45 (filtering on purpose). Picked up from lessons 28 and 29: the unimplemented new tag and the server-vs-contract comparison.
- **Lost its home:** the lifecycle stack figure (old 27.4; replaced by the real log lines), the "Revert the experiment" Your turn (folded into the worked example), `@SuppressWarnings` detail (one sentence, boilerplate).
- **Map:** workspace view, highlight `spec`, builtThrough 27 (every box solid). The map has no part for "the contract inside the jar"; the look says so. Not a blocker; no map change requested beyond lesson 28's wrong `ledger-core → ledger-contract` edge.
- Validator 0 errors; render-check ✔ (6 figures). Words ≈ 3,000 (short because the copy plugin and the test boilerplate are lookup by design). No split.
