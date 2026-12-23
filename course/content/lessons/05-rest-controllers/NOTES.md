# Lesson 05 — writer notes

## Sources of truth used
- `git -C reference diff lesson-05-start lesson-05-solution` (`spring-boot-starter-webmvc-test` in `ledger-app/pom.xml`, `AccountController`, `AccountResponse`, `OpenAccountRequest`; all shown verbatim, plus `←` teaching comments); start delta adds `AccountControllerTest` (check file, excerpted in the lesson).
- `checks.json` + `checks/rest-shape.mjs`.

## Real output captured (worktree of reference @ lesson-05-solution, app run with `timeout … ./mvnw -B -pl ledger-app spring-boot:run`)
- `GET /api/accounts` → `200`, `[{"id":1,"ownerName":"Alice","balance":100.00,"openedAt":"2026-11-10T02:10:13.801397Z"},{"id":2,"ownerName":"Bob","balance":50.00,…}]`.
- `GET /api/accounts/42` → `404`, `Content-Length: 0`.
- `POST` Carol 25.00 → `201`, `Location: http://localhost:8080/api/accounts/3`, body `{"id":3,"ownerName":"Carol","balance":25.00,"openedAt":"2026-11-10T02:10:33.169301Z"}`; `"openingBalance":"10.50"` (string) is accepted too.
- `text/plain` body → `415` (`Content-Type 'text/plain;charset=UTF-8' is not supported`); `curl -d` without `-H` → `415` (`Content-Type 'application/x-www-form-urlencoded;charset=UTF-8' is not supported`); truncated JSON → `400` (`JSON parse error: Unexpected end-of-input within/between Object entries`); `DELETE /api/accounts/1` → `405`, `Allow: GET`.
- `./mvnw test -Dgroups=lesson-05` → `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0 … in dev.ledger.account.AccountControllerTest`.
- `dependency:tree` → `spring-boot-starter-webmvc-test:4.1.2:test` → `spring-boot-webmvc-test:4.1.2:test`; the L02 tree shows `tools.jackson.core:jackson-databind:3.1.7` with `com.fasterxml.jackson.core:jackson-annotations:2.21` (Jackson GOTCHA).
- Experiments (reverted): without the webmvc-test starter → `package org.springframework.boot.webmvc.test.autoconfigure does not exist`; without `@MockitoBean` → `Parameter 0 of constructor in dev.ledger.account.AccountController required a bean of type 'dev.ledger.account.AccountService' that could not be found.`

## Deviations / decisions
- Figure 1.9 dropped the drawn response arrow (a spanning arrow's label overflowed the kit's left gutter); the response is stated in a side note on the client layer.
- `ResponseEntity.notFound()`'s empty 404 body is called out as temporary (lesson 07 adds ProblemDetail).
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

## Prof-notes rewrite (2026-12-12)
- **What changed:** body rewritten in the prof-notes style: `:::questions` (Carol's 201 + Location, Mallory's ignored id, the 1.16 s slice), connecting paragraph from lesson 04, four claim-titled sections, `:::answers`, three takeaways, annotated reading. Boxes: 1 keyidea, 2 worked (What curl sees; Mallory picks her own id), 3 yourturn, 2 trap, 1 tryit, 2 docs. Figures 2 → 5, numbered 4.1–4.5, width 520: route map (boxes), POST walkthrough as a `sequence` diagram (replaces the old 640-px stack), framework rejections (new), DTO flow (redrawn as a U so labels fit), app vs `@WebMvcTest` slice compare (new). Code listings are now verbatim from `lesson-05-solution` (the old `←` comments are gone); the test is shown as a marked excerpt (one of four tests).
- **Re-verified by running** (worktree of reference @ lesson-05-solution, jar on port 8094; nothing installed into ~/.m2):
  - `./mvnw test -Dgroups=lesson-05` → `Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 1.163 s -- in dev.ledger.account.AccountControllerTest`.
  - list 200 (Alice, Bob); `/42` 404 `Content-Length: 0`; POST Carol → 201 `Location: …/api/accounts/3`; `"openingBalance":"10.50"` accepted (201).
  - **New:** POST with `id` 99 and `openedAt` 2000 → 201, id 5, today's `openedAt`, `"balance":5` (Worked example "Mallory"); POST `{}` → 201 with `ownerName`/`balance` null (Your turn "An empty body"); `GET /api/accounts/abc` → 400, log `MethodArgumentTypeMismatchException … For input string: "abc"`.
  - No Content-Type → 415 (`Content-Type 'application/x-www-form-urlencoded;charset=UTF-8' is not supported`); truncated JSON → 400 (`JSON parse error: Unexpected end-of-input: expected close marker for Object`); DELETE → 405 `Allow: GET`.
  - Missing `@MockitoBean` / missing webmvc-test starter messages reused from the previous writer's run.
- **Unverified (unchanged):** Jackson annotations staying in `com.fasterxml.jackson.annotation` (inferred from the dependency tree); curl `-d` default content type (verified by the server log only). "a version number for locking (lesson 16)" follows CURRICULUM L16, not checked against that tag.
- **Kit:** no further features needed. Validator 0 errors, 0 warnings, 2,065 words, links 11/11. **Render-check pending** (no server on :4300); figures inspected in both palettes with a local Playwright render of the kit.
- quiz.json and hints.json unchanged (consistent with the new text).

**Figure pass (2026-12-12).** All five figures inspected at 1512×982 in both themes; layouts were already clean (4.2 is a sequence diagram with step badges). Only change: captions of 4.2 and 4.3 put code in backticks. Render-check ✔ (5 figures); validator 0 errors, 0 warnings.

## Format 3 rewrite: intuition first (2026-12-22)

**Ideas, in order (one per section):** (1) the gap: the officer exists but nobody turns HTTP into a call, so the controller = window clerk, translation only (Key concept); (2) who stands behind window 8080: Tomcat (the window) → servlet (the standard interface; ASGI comparison) → the `DispatcherServlet` (the sorter with the rack) → Spring MVC and what MVC means (only M and C used); the three first-request log lines; (3) the sorting rack: `@RestController`, `@RequestMapping`, `@GetMapping`, run the first version (list only); REST/resource jargon box; (4) the reply slip: records as the layout (`AccountResponse`, frozen dataclass), Jackson as the copying (serialisation); Jackson 3 vs 2 as a "With your assistant" try-it; (5) reading input: `@PathVariable` + `ResponseEntity` (the two 404s), `@RequestBody` + 201 Created/Location, Mallory worked example, empty-body Your turn; (6) what the sorter refuses before your code runs (415/400/405/400) + "Which layer said no?" worked example; (7) testing the clerk alone: `@WebMvcTest` slice as a rehearsal at a closed window with a stand-in officer, `@MockitoBean`, the webmvc-test starter.

**Pictures used (pictures.md):** window clerk = controller; sorting rack = request mapping (the `DispatcherServlet` is "the sorter" who owns the rack: a refinement, lesson 01 said "nobody behind the window", here corrected explicitly: the sorter was there all along with an empty rack); reply slip in the bank's standard layout = JSON serialisation (record = layout, Jackson = copying); stand-in officer reading a script = Mockito mock (lesson 04); "rehearsal at a closed window" = web slice test (close to lesson 25's "dress rehearsal of one panel with a stand-in window"; proposed as a family entry). Where the picture stops fitting: none flagged beyond the sorter refinement.

**Book chapters modelled on:** Spilcă, *Spring Start Here*, ch. 7 (servlet container → DispatcherServlet → controller, in that order, before any annotation), ch. 8 (request parameters, path variables) and ch. 10 (REST endpoints, `ResponseEntity`, `@RequestBody`, DTOs). Wording is ours.

**Deferrals picked up:** from lesson 01: "Servlet engine", the `DispatcherServlet` lines on the first request, what MVC means (section "Who stands behind window 8080"). From lesson 00: controllers, how an HTTP request becomes a method call.

**Deferral ledger (this lesson's frontmatter):** error-body fields and a described 404 → 06; refusing an incomplete request → 06; `<scope>test</scope>` → 08; money as a JSON string → 11; transfers controller → 12; the browser calling these endpoints → 17; generated records replacing hand-written ones → 25. Marked as lookup (no lesson): `ServletUriComponentsBuilder` (the Location recipe), MockMvcTester's assertion API.

**What was run (scratch worktree of reference @ lesson-05-start, port 18040; the lesson shows 8080):**
- Start state with `spring-boot:run`: BUILD FAILURE at `testCompile` (`[15,58] package org.springframework.boot.webmvc.test.autoconfigure does not exist`, `[27,13] cannot find symbol … class AccountController`): `spring-boot:run` compiles tests first. This became the trap "A broken test is not only the test's problem" and step 1's warning.
- With tests skipped (to see lesson 04's state): `GET /api/accounts` → 404 JSON with `"path":"/api/accounts"`; log has `Seeded 2 demo accounts`; first request logs `Initializing Spring DispatcherServlet 'dispatcherServlet'`, `Initializing Servlet 'dispatcherServlet'`, `Completed initialization in 0 ms` on thread `[io-18040-exec-1]` (shown as `[nio-8080-exec-1]`, Tomcat's thread name truncated the same way for port 8080). Log lines now carry `[ledger]` (spring.application.name, picked up in lesson 06).
- First version (list only): `GET /api/accounts` → 200, `Content-Length: 172`, Alice and Bob; `GET /api/accounts/1` → 404 with Spring's JSON body (no mapping).
- Finished: `/1` → 200; `/42` → 404 `Content-Length: 0`; POST Carol → 201 `Location: …/api/accounts/3`; `/3` → 200; POST without Content-Type → 415 (`Content-Type 'application/x-www-form-urlencoded;charset=UTF-8' is not supported`); truncated JSON → 400 (`JSON parse error: Unexpected end-of-input: expected close marker for Object …`); DELETE → 405 `Allow: GET`; `/abc` → 400 (`MethodArgumentTypeMismatchException … For input string: "abc"`); Mallory → 201 id 4; `{}` → 201 id 5 with nulls. All logged as `WARN … DefaultHandlerExceptionResolver : Resolved […]`.
- `./mvnw test -Dgroups=lesson-05` → `Tests run: 4, Failures: 0`. (Timing on this run was 498 s because eight agents were building; the lesson keeps the builder's 1.16 s from the earlier run.)
- Task followed from the text alone (listings extracted from lesson.md, POM block inserted after the test starter) in a fresh `lesson-05-start` worktree; files byte-identical to `lesson-05-solution` except the POM comment line; `npm run check -- 05 --repo …/wt-04` → 2/2 passed.

**Unverified:** "1.16 s for the slice vs about a second for lesson 04's `@SpringBootTest`" uses earlier recorded timings (1.163 s here, 0.937 s in lesson 04's notes), not a fresh measurement. Jackson annotations staying in `com.fasterxml.jackson.annotation` (from the dependency tree, unchanged from before).

**Lost its home:** the FROM THE DOCS quote on `@RestController` (its content is now in the prose); the `:::answers` panel and opening questions (format 3); the docs quote on `@WebMvcTest` (the slice is explained in prose).

**Split:** not recommended. ~5,000 prose words, three big ideas (the request path to a controller; records + JSON + status; the slice test).

**Validation:** validator 0 errors 0 warnings; terms-first-use reviewed; render-check ✔ (7 figures, both themes, both screens, IDE open/closed).
