# Lesson 07 — writer notes (P4, W2)

## Sources of truth
- Diff: `git -C reference diff lesson-07-start lesson-07-solution` (7 files) + start delta (`ApiErrorsTest`, updated `AccountControllerTest`).
- Real output from a throwaway worktree of `lesson-07-solution` (removed afterwards): curl bodies for 400 validation, 404, malformed JSON (no `type`), 405, 415; `--debug` conditions report; `./mvnw -q -B test -Dgroups=lesson-07 …` → `Checked: 4 test(s) in 1 class(es) ran in this invocation.`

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
- CURRICULUM says domain exceptions are in the domain; at this lesson `AccountNotFoundException` lives in ledger-app (`dev.ledger.account`); it moves to ledger-core in L08. The lesson follows the answer key.
- The curl in the recipe uses port 8080; outputs were captured on a different port to avoid clashing with other agents (bodies are port-independent except `Location`, which the lesson does not quote).

## Unverified
- None load-bearing.

## Prof-notes rewrite (2026-12-12)
- Rewritten in the prof-notes style around one carried example: the blank-owner `-5` request and `GET /api/accounts/42`. Boxes: 1 keyidea (plus the claim in the questions), 3 worked, 3 yourturn, 1 trap, 1 tryit, 3 docs. 6 figures (6.1–6.6), was 2. Code listings match `lesson-07-solution`; `ApiExceptionHandler`'s import block is summarised in prose instead of listed.
- New real output, from a throwaway worktree (port 8472, removed afterwards):
  - lesson-07-start (built with `-Dmaven.test.skip=true`, since its tests do not compile by design): blank owner and `-5` → `201` with `"ownerName":"   ","balance":-5`; `GET /42` → `404` with `Content-Length: 0`; truncated JSON → `400` with `{"timestamp":…,"status":400,"error":"Bad Request","path":"/api/accounts"}` (Figure 7.1, question 1).
  - lesson-07-solution: blank owner and `-5` → two errors, ownerName first (the order is not guaranteed by the validator; the text says so); `{"ownerName":"Carol"}` → `openingBalance is required`; `/abc` → 400 `Failed to convert 'id' with value: 'abc'`; DELETE → 405 with `Allow: GET, POST`; text/plain → 415.
  - ApiExceptionHandler deleted, switch kept: blank owner → 400 problem `"detail":"Invalid request content."` without `errors`; `GET /42` → 500 `{"timestamp":…,"error":"Internal Server Error"}` (worked example 7.3). Before, this was only inferred from `--debug`.
- Render check passes (scratch server on 4391 serving `devDiagramsHtml`; course server not running): min text 11.0px, every figure 484px. Validator: 0 errors.
- Kit wishes: Figure 7.4 is a natural `sequence` diagram (client → DispatcherServlet → controller → service, the exception returning to the advice).
- Unverified: the 422 choice for lesson 15 is taken from the curriculum, not checked here.

**Figure pass (2026-12-12).** Figure 7.4 upgraded from boxes to a `sequence` diagram (Client, Dispatcher, Controller, Service, Advice): the old drawing sent the dashed "throws" arrow straight from the service to the handler, contradicting the Look paragraph's "the DispatcherServlet hands it to ApiExceptionHandler"; the sequence shows the exception passing back through the controller and the servlet, with step badges 1–6 equal to the stages of the worked example that follows, and a "no try/catch" note on the controller. Figure 7.3: `accountId` was filled red (the legend's "problem document" colour) although it is a member; now neutral like the other members, accent kept. Backticks in 6.2/6.3 captions and Look paragraphs. Render-check ✔ (6 figures); validator 0 errors, 0 warnings.

---

## Intuition-first rewrite, format 3 (2026-12-22)

**Ideas, in order.** (1) What Ledger does with a bad slip today: run three bad requests against lesson 06's server (Try-it), Figure 7.2, and the split "badly filled slip / slip about a missing account / unreadable JSON" with who can tell and where on the map. (2) Refusing an incomplete slip at the window: the need (scattered `if`s), the printed-form picture, Bean Validation (Pydantic comparison), the three annotations as a table, `@Valid` (annotation = passive label, from lesson 01), the starter; a step table of what Spring does before `open()`; where the picture stops fitting (the check runs in Spring before the clerk's code). (3) Saying "no such account" by throwing: lesson 05's `Optional` branch, the officer's note, `AccountNotFoundException`, unchecked vs checked (Python has only unchecked), `getAccount`, the one-line controller, and why an unhandled exception would be a 500. (4) One standard rejection slip: picks up lesson 01's deferral (the four fields of Spring Boot's fallback error body), then RFC 9457 fields, `application/problem+json`, extension members, `about:blank`, `ProblemDetail`. (5) One desk writes every rejection slip: controller advice, the listing read in three parts (class line; Ledger's own handler; the override, whose signature and last line are called boilerplate), sequence figure, worked trace, key idea, two-doors compare, Spring's own refusals. (6) The switch that changes nothing today, via lesson 06's "head office fits a standard part only if you did not bring your own"; worked example "taking the desk away".

**Pictures.** From `_shared/pictures.md` row 06: the clerk refuses an incomplete slip at the window (Bean Validation), the bank's one standard rejection slip (ProblemDetail). Refinements: the slip form "with the rules printed on it" (the record's annotations); the officer's "note" handed back (an exception). **Proposed addition to pictures.md (not edited):** "the one desk at the front that writes every rejection slip" = the `@RestControllerAdvice`. The lesson says where the window picture stops fitting.

**Book modelled on (sequencing only, nothing quoted).** Walls, *Spring in Action*, the validation section of the web chapter (declare rules on the model, `@Valid` on the parameter, then error handling); Spilcă, *Spring Start Here*, ch. 10 "Implementing REST services" (exceptions and a controller advice after the happy path).

**What was run (2026-12-22, scratch worktree `.course-state/rewrite/wt-06`, port 18060, removed afterwards).**
- lesson-07-start: `./mvnw test` → testCompile failure, `symbol: class AccountNotFoundException`, `symbol: method getAccount(long)`; `spring-boot:run` also stops at testCompile (confirmed: the plugin's run goal compiles tests first). Server started with `-Dmaven.test.skip=true`: blank/-5 → 201 `{"id":3,"ownerName":"   ","balance":-5,…}`; `/42` → 404 `Content-Length: 0`; truncated JSON → 400 `{"timestamp":…,"status":400,"error":"Bad Request","path":"/api/accounts"}`; `/` → 404 fallback body.
- After following the recipe from the text: blank/-5 → 400 problem with both errors (this run: openingBalance first); `/42` → 404 problem with `accountId`; truncated JSON → `{"detail":"Failed to read request",…,"title":"Bad Request"}`; `/` → `{"detail":"No static resource .","instance":"/","status":404,"title":"Not Found"}`; Your-turn bodies (a)–(d); DELETE 405 with `Allow: GET, POST`; `/abc` 400; 0.00 → 201.
- `npm run check -- 07 --repo <wt-06>` → 2/2 passed.
- "Advice deleted, switch on" rows reused from the 2026-12-12 notes above (captured then from a rebuilt jar; the answer key is unchanged).

**Unverified.** None load-bearing. "FastAPI answers validation failures with 422" is FastAPI's documented default, not run here.

**Deferral ledger (frontmatter `deferred`).** 422 for refusals on the bank's rules → lesson 15; showing the server's rejection slip in the Angular form → lesson 22; the contract declaring every error as a problem document → lesson 26; the 403 slip for an account that is not yours → lesson 34. Picked up here: lesson 01's "the fields of Spring's JSON error body". `-pl` in the lesson-06 run command is marked "lesson 08 explains -pl".

**From the old lesson, no longer here.** The Jackson mixin that flattens `setProperty` extras to top level (lookup; old quiz Q5 replaced); the `--debug` conditions-report line for the switch (the mechanism is told through lesson 06's picture instead); the `:::docs` quotes; the "Read the whole letter" try-it (folded into the opening Try-it and recipe step 12).

**Validation.** validate-content 0 errors / 0 warnings, 4,723 prose words, 7 figures; terms-first-use reviewed; render-check ✔ (2560×1440 and 1512×982, IDE open/closed, both themes, 640/1600 columns).

**Split?** No. Three ideas (refuse at the window; refuse by throwing; one slip from one desk) plus a short coda on the setting.
