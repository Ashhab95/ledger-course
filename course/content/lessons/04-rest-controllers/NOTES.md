# Lesson 04 — writer notes

## Sources of truth used
- `git -C reference diff lesson-04-start lesson-04-solution` (`spring-boot-starter-webmvc-test` in `ledger-app/pom.xml`, `AccountController`, `AccountResponse`, `OpenAccountRequest`; all shown verbatim, plus `←` teaching comments); start delta adds `AccountControllerTest` (check file, excerpted in the lesson).
- `checks.json` + `checks/rest-shape.mjs`.

## Real output captured (worktree of reference @ lesson-04-solution, app run with `timeout … ./mvnw -B -pl ledger-app spring-boot:run`)
- `GET /api/accounts` → `200`, `[{"id":1,"ownerName":"Alice","balance":100.00,"openedAt":"2026-11-10T02:10:13.801397Z"},{"id":2,"ownerName":"Bob","balance":50.00,…}]`.
- `GET /api/accounts/42` → `404`, `Content-Length: 0`.
- `POST` Carol 25.00 → `201`, `Location: http://localhost:8080/api/accounts/3`, body `{"id":3,"ownerName":"Carol","balance":25.00,"openedAt":"2026-11-10T02:10:33.169301Z"}`; `"openingBalance":"10.50"` (string) is accepted too.
- `text/plain` body → `415` (`Content-Type 'text/plain;charset=UTF-8' is not supported`); `curl -d` without `-H` → `415` (`Content-Type 'application/x-www-form-urlencoded;charset=UTF-8' is not supported`); truncated JSON → `400` (`JSON parse error: Unexpected end-of-input within/between Object entries`); `DELETE /api/accounts/1` → `405`, `Allow: GET`.
- `./mvnw test -Dgroups=lesson-04` → `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0 … in dev.ledger.account.AccountControllerTest`.
- `dependency:tree` → `spring-boot-starter-webmvc-test:4.1.2:test` → `spring-boot-webmvc-test:4.1.2:test`; the L02 tree shows `tools.jackson.core:jackson-databind:3.1.7` with `com.fasterxml.jackson.core:jackson-annotations:2.21` (Jackson GOTCHA).
- Experiments (reverted): without the webmvc-test starter → `package org.springframework.boot.webmvc.test.autoconfigure does not exist`; without `@MockitoBean` → `Parameter 0 of constructor in dev.ledger.account.AccountController required a bean of type 'dev.ledger.account.AccountService' that could not be found.`

## Deviations / decisions
- Figure 1.9 dropped the drawn response arrow (a spanning arrow's label overflowed the kit's left gutter); the response is stated in a side note on the client layer.
- `ResponseEntity.notFound()`'s empty 404 body is called out as temporary (lesson 06 adds ProblemDetail).
- No WORKED EXAMPLE box; the POST walkthrough is a stage table (stage / layer / what happens), per the LESSON STYLE rule for multi-angle flows.

## Unverified
- "Jackson 3 annotations stay in `com.fasterxml.jackson.annotation`" is inferred from the real dependency tree (`com.fasterxml.jackson.core:jackson-annotations:2.21` beside Jackson 3 databind), not quoted from Jackson docs.
- "curl `-d` sends `application/x-www-form-urlencoded` by default" is verified only by the real server log above, not by curl's manual.

## Docs fetched (live, 2026-11-09; curl + text extraction)
- https://docs.spring.io/spring-boot/reference/web/servlet.html (@RestController example, HttpMessageConverters)
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann.html (FROM THE DOCS quote: @RestController)
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html (shortcut variants, class-level mapping)
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/responseentity.html
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html (front controller)
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-uri-building.html (ServletUriComponentsBuilder)
- https://docs.spring.io/spring-boot/reference/features/json.html (Jackson 3 default, JsonMapper bean)
- https://docs.spring.io/spring-boot/reference/testing/spring-boot-applications.html (@WebMvcTest scope; FROM THE DOCS quote)
- https://docs.spring.io/spring-boot/reference/testing/test-modules.html (`spring-boot-webmvc-test` provides `@WebMvcTest`)
- https://docs.spring.io/spring-framework/reference/testing/mockmvc/assertj.html (MockMvcTester)
- https://docs.spring.io/spring-framework/reference/testing/annotations/integration-spring/annotation-mockitobean.html
- https://www.rfc-editor.org/rfc/rfc9110.html §15.3.2 (201 Created + Location)
