# Lesson 27 — answer-key notes (P2)

## Start delta (`lesson-26-solution..lesson-27-start`)
- NEW `ledger-app/src/test/java/dev/ledger/SwaggerUiTest.java` — `@SpringBootTest(webEnvironment = RANDOM_PORT)` + `@AutoConfigureRestTestClient` + `RestTestClient`: `/swagger-ui/index.html` 200, `/openapi/ledger-api.yaml` 200 containing `openapi: 3.0.3`, `/v3/api-docs` lists `"/api/accounts"`.
- NEW `ledger-app/src/test/java/dev/ledger/ContractDriftTest.java` shipped as a SKELETON whose only test body is `fail("implement me")`; the Javadoc is the recipe (SnakeYAML `new Yaml().load(text)`, `JsonMapper` bean, `containsAll`). This is the one check file the learner edits by design (the structural check refuses the skeleton string). At start all 4 tests fail (three 404s + the skeleton).
- No stubs, no dependency changes in the start commit. `RestTestClient` needs NO extra dependency: `spring-boot-starter-webmvc-test` (present since L04) depends on `spring-boot-resttestclient` (verified in `~/.m2/.../spring-boot-starter-webmvc-test-4.1.2.pom`).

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
- Real output: `./mvnw -q -B test -Dgroups=lesson-27` → `Tests run: 4, Failures: 0`; the structural check prints 13 ✔.
- GOTCHA material: springdoc's document comes from the controllers, so with `documentationProvider=none` in the generator the operation summaries/descriptions are missing from `/v3/api-docs` — another reason the UI should load the contract. The copy happens at build time; `src/main/resources/static/openapi/` must NOT exist (the check fails if it does).
- `/swagger-ui.html` answers with a redirect to `/swagger-ui/index.html`; the test hits the final URL to avoid depending on redirect handling.
