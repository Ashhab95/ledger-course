# Lesson 06 — writer notes (P4, W2)

## Sources of truth
- Diff: `git -C reference diff lesson-06-start lesson-06-solution` (7 files) + start delta (`ApiErrorsTest`, updated `AccountControllerTest`).
- Real output from a throwaway worktree of `lesson-06-solution` (removed afterwards): curl bodies for 400 validation, 404, malformed JSON (no `type`), 405, 415; `--debug` conditions report; `./mvnw -q -B test -Dgroups=lesson-06 …` → `Checked: 4 test(s) in 1 class(es) ran in this invocation.`

## Docs fetched (2026-11-09)
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html (7.0.10): abstractions, Render rules (instance from path, problem+json), "To enable RFC 9457 responses … extend ResponseEntityExceptionHandler…" (quoted), Non-Standard Fields (mixin), Boot property note ("order is 0").
- https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-methods/requestbody.html (7.0.10): `@Valid` → `MethodArgumentNotValidException` → 400 (quoted).
- https://docs.spring.io/spring-boot/reference/web/servlet.html (4.1.2): "This support can be enabled by setting `spring.mvc.problemdetails.enabled` to `true`."
- https://docs.spring.io/spring-boot/reference/io/validation.html (4.1.2).
- https://jakarta.ee/specifications/bean-validation/3.1/ and javadoc pages NotBlank, NotNull, DecimalMin (incl. "null elements are considered valid", inclusive default), Valid (fetched with curl after WebFetch rate-limited).
- https://www.rfc-editor.org/rfc/rfc9457: members, about:blank default (quoted), obsoletes RFC 7807, avoid exposing stack dumps.
- https://docs.spring.io/spring-framework/docs/current/javadoc-api/org/springframework/http/ProblemDetail.html (7.0.10): properties map rendering with/without Jackson (quoted).
- https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.0-Release-Notes: Jackson 3 default, Jackson 2 deprecated, Bean Validation 3.1 / Hibernate Validator 9.x.
- https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide: no problem-details-specific change found.

## Verified by inspection (not in prose docs)
- `spring.mvc.problemdetails.enabled` metadata in `spring-boot-webmvc-4.1.2.jar`: default `false`, source type `org.springframework.boot.webmvc.autoconfigure.WebMvcProperties$Problemdetails` (module move = the Boot 3→4 difference stated in the gotcha).
- `--debug` on the solution: `ProblemDetailsErrorHandlingConfiguration#problemDetailsExceptionHandler: Did not match: @ConditionalOnMissingBean (types: org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler; …) found beans … apiExceptionHandler`. So in Ledger the switch has no visible effect while the advice exists. The lesson states this explicitly (docs compress it).
- spring-web 7.0.10 bytecode: `JacksonJsonHttpMessageConverter` (Jackson 3) references `ProblemDetailJacksonMixin`; the mixin uses `com.fasterxml.jackson.annotation` annotations (jackson-annotations 2.21 ships next to jackson-databind 3.1.7 in BOOT-INF/lib).
- Hibernate Validator version 9.1.5.Final from the packaged jar's BOOT-INF/lib.

## Deviations / observations
- CURRICULUM says domain exceptions are in the domain; at this lesson `AccountNotFoundException` lives in ledger-app (`dev.ledger.account`); it moves to ledger-core in L07. The lesson follows the answer key.
- The curl in the recipe uses port 8080; outputs were captured on a different port to avoid clashing with other agents (bodies are port-independent except `Location`, which the lesson does not quote).

## Unverified
- None load-bearing.
