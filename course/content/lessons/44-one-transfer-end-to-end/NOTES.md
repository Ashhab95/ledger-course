# Lesson 44 — answer-key notes (P2)

**What the app can do after this lesson:** one click on "Send money" can be followed through all three processes by one string. The browser invents an `X-Request-Id`, Spring logs it on every line of that request and forwards it on both calls to Express, Express logs and echoes it. This is the walkthrough lesson: the code delta is small, the lesson's body is the stage table of ONE transfer. Everything below was captured from a real run (Chromium via Playwright → `nx serve ledger-web` :4200 → `spring-boot:run` :8080 → `node apps/notifications/src/main.ts` :3001) at the solution state.

## Start delta (`lesson-39-solution..lesson-44-start`, 4 files)
- NEW `ledger-app/src/test/java/dev/ledger/web/CorrelationIdFilterTest.java` (`@WebMvcTest(BankController.class)` + `@Import(SecurityConfig.class)`, `@Tag("lesson-44")`, 4 tests): echoes a supplied id; generates distinct UUIDs when absent; a 401 on `/api/accounts` still carries the id; a 200-character id is replaced by a UUID.
- EDITED (policy) `…/notifications/TransferNotificationTest.java` (lesson 38's check file): two new tests tagged `lesson-44` — the `X-Request-Id: 7b1c6f0e-click-1` sent with `POST /api/transfers` is the header of BOTH requests the mock notifications server receives and of the response; without a header, the generated id on the response equals the forwarded one.
- NEW `apps/notifications/src/correlation.lesson-44.spec.ts` (5 tests): echo; UUID when absent; present on 404 and 400 problem responses; over-long id replaced; `console.log` is called with a line containing the id, method, path and status.
- NEW `libs/web/data-access/src/lib/correlation-interceptor.lesson-44.spec.ts` (5 tests): UUID header on `/api/transfers` and on `/notify/notifications`; distinct per request; an existing header is kept; coexists with `authInterceptor`. **Fixed names:** `correlationInterceptor` in `./correlation-interceptor`, header `X-Request-Id`.
- Start state: the Java tests compile (no new classes are referenced) and FAIL on assertions; the two TS specs fail on a missing import / missing header.

## Solution delta
- Angular: `libs/web/data-access/src/lib/correlation-interceptor.ts` (`REQUEST_ID_HEADER`, `correlationInterceptor: HttpInterceptorFn` — keep an existing header, else `req.clone({ headers: req.headers.set('X-Request-Id', crypto.randomUUID()) })`), exported from `index.ts`; `app.config.ts`: `withInterceptors([correlationInterceptor, authInterceptor])`.
- Spring: `dev.ledger.web.CorrelationIdFilter` (`@Component @Order(Ordered.HIGHEST_PRECEDENCE) extends OncePerRequestFilter`; constants `HEADER = "X-Request-Id"`, `MDC_KEY = "requestId"`; accepts `[A-Za-z0-9._-]{1,64}` else `UUID.randomUUID()`; `MDC.put` → `response.setHeader` → `chain.doFilter` → `finally MDC.remove`); `NotificationsClientConfig`: `builder.requestInterceptor(forwardRequestId()).build()` where the `ClientHttpRequestInterceptor` copies `MDC.get("requestId")` onto the outgoing request; `TransferNotifier`: one `log.info("Transfer {} committed: notifying accounts {} and {}", …)`; `application.yaml`: `logging.pattern.correlation: "[%X{requestId:-}] "`.
- Express: `src/middleware/correlation.ts` (`correlation: RequestHandler`: `req.get('X-Request-Id')` if it matches `/^[A-Za-z0-9._-]{1,64}$/` else `randomUUID()` from `node:crypto`; `res.locals['requestId']`; `res.set(...)`; `res.on('finish', () => console.log(`[${requestId}] ${req.method} ${req.originalUrl} -> ${res.statusCode}`))`; `next()`), registered FIRST in `createApp()` (before `express.json()`), so 400s and 404s carry the id too.
- Contracts: both gain `components.headers.RequestId` and reference it as `X-Request-Id` on the success responses of the walkthrough operations (Ledger: `POST /api/transfers` 201; notifications: `POST /notifications` 201 and `GET /notifications` 200), plus one sentence in `info.description`.

## Deviations from CURRICULUM.md (D-P2M-03)
1. **The header is declared as a RESPONSE header, not as a request parameter.** Tried for real (openapi-generator 7.27.0, the header added as `in: header` parameter of `createNotification`): the Java client becomes `public Notification createNotification(@jakarta.annotation.Nonnull NewNotification newNotification, @jakarta.annotation.Nullable String xRequestId)` (and sends it with `if (xRequestId != null) headerParams.add("X-Request-Id", …)`), the Spring server interface becomes `ResponseEntity<Notification> createNotification(@Valid @RequestBody NewNotification newNotification, @RequestHeader(value = "X-Request-Id", required = false) @Nullable String xRequestId)`, and the Angular `CreateNotificationRequestParams` gains `xRequestId?: string`. A cross-cutting header declared per operation threads an argument through every generated method in three languages — and in Ledger it would change `TransfersApi.transfer(...)`, which `TransferController` overrides. So the id is handled where cross-cutting things belong (interceptor / filter / middleware) and the contracts document it as a response header. **This is a good Common trap box** ("a header in the contract is not free"); the three signatures above are real and may be quoted.
2. **No `logback-spring.xml`.** Boot's documented property `logging.pattern.correlation` ("Appender pattern for log correlation. Its default value varies according to the logging system." — `spring-boot-4.1.2.jar` configuration metadata) inserts the fragment into the default console pattern; one YAML line instead of a copied XML pattern. The `trace-shape` check accepts either.
3. `TransferNotifier` gains a log line (not in the curriculum's file list) so that the id is visible on a line that means something.

## THE RUN (use these numbers and strings; one click = id `10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe`)
Browser network log (Playwright `page.on('response')`), alice logging in and sending 40.00 from #1 to #2, then opening /accounts/1:
```
POST /api/auth/login                    req X-Request-Id=2b01bc97-9b52-4dff-955a-1894e79d2477 → 200  resp X-Request-Id=2b01bc97-9b52-4dff-955a-1894e79d2477
GET  /api/accounts                      req X-Request-Id=8275dbc7-e9d1-4585-9d50-7ff181000833 → 200  resp (same)
POST /api/transfers                     req X-Request-Id=10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe → 201  resp X-Request-Id=10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe
GET  /api/accounts                      req X-Request-Id=6ce74b29-91f0-4c68-9485-823ed4704bd2 → 200  resp (same)
GET  /api/accounts/1                    req X-Request-Id=52a5efb7-04ae-44fc-a40c-beaa27e9ba49 → 200  resp (same)
GET  /notify/notifications?accountId=1  req X-Request-Id=b9258397-71e6-4ed4-a065-86c65df7e506 → 200  resp (same)
```
Transfer response body: `{"reference":"LDG-86D6-1","fromAccountId":1,"toAccountId":2,"amount":"40.00","occurredAt":"2026-12-13T03:04:02.361171Z","fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}`
Page after submit: `Sent $40.00 from #1 to #2 — reference LDG-86D6-1.`
Panel on /accounts/1: `Notifications | Refresh | You sent 40.00 to account 2 | LDG-86D6-1 · Dec 12, 2026, 10:04:02 PM | Download this month's statement` (link `/notify/statements/1?month=2026-12`).
Spring log (captured BEFORE the `TransferNotifier` info line was added, so only this line carried the id; with the solution there is one more line `… [10a1b1b8-…] d.ledger.notifications.TransferNotifier : Transfer LDG-86D6-1 committed: notifying accounts 1 and 2` — format inferred from the pattern, not re-captured):
```
2026-12-12T22:04:02.362-05:00  INFO 49969 --- [ledger] [nio-8080-exec-5] [10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] dev.ledger.support.ReferenceGenerator    : ReferenceGenerator ready (prefix LDG-86D6)
2026-12-12T22:03:44.654-05:00  INFO 49969 --- [ledger] [           main] [] dev.ledger.LedgerApplication             : Started LedgerApplication in 2.692 seconds (process running for 2.857)
```
(the startup line shows the empty `[]` outside a request). Express log, whole file:
```
notifications listening on http://localhost:3001
[5b5ca953-a76f-4083-aec9-83e3404a85ef] GET /health -> 200
[10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] POST /notifications -> 201
[10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] POST /notifications -> 201
[b9258397-71e6-4ed4-a065-86c65df7e506] GET /notifications?accountId=1 -> 200
```
**Look at:** the id of the click appears in the browser, once in Spring, twice in Express; the panel's later GET has a DIFFERENT id (a different request — a correlation id identifies one request chain, not one user or one transfer; the transfer's own identity is its `reference`).
With curl and a chosen id: `curl -si -X POST localhost:8080/api/transfers -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -H 'X-Request-Id: demo-click-42' -d '{"fromAccountId":1,"toAccountId":2,"amount":"1.00"}'` → `HTTP/1.1 201`, `X-Request-Id: demo-click-42`; Spring: `… [io-8080-exec-10] [demo-click-42] dev.ledger.support.ReferenceGenerator : ReferenceGenerator ready (prefix LDG-A95A)`; Express: `[demo-click-42] POST /notifications -> 201` twice. Without a token: `curl -si localhost:8080/api/accounts -H 'X-Request-Id: no-token-1'` → `HTTP/1.1 401`, `X-Request-Id: no-token-1`, `WWW-Authenticate: Bearer resource_metadata="http://localhost:8080/.well-known/oauth-protected-resource"`.
Statement through the proxy: `curl -si "localhost:4200/notify/statements/1?month=2026-12" -H "X-Request-Id: manual-curl-1"` → `200`, `x-request-id: manual-curl-1`, `content-disposition: attachment; filename=statement-1-2026-12.txt`.
Run commands for the Try-it: three terminals — `npx nx serve notifications`, `npx nx serve ledger-api`, `npx nx serve ledger-web`; DevTools → Network → the `transfers` row → Request Headers / Response Headers.

## The stage table of one Send Money click (which type exists at each hop, and who generated it)
| # | Where | Code | Type in hand | Produced by |
|---|---|---|---|---|
| 1 | Angular form | `TransferForm` submission action (`libs/web/feature-accounts`) | form model `{fromAccountId, toAccountId, amount: number}` → `amount.toFixed(2)` | hand-written (lesson 20) |
| 2 | Angular adapter → client | `TransfersApi.transfer(...)` → generated `TransfersService.transfer({ transferRequest })` | `TransferRequest` (TS interface) | `typescript-angular` from `ledger-api.yaml` (lesson 26) |
| 3 | Interceptors | `correlationInterceptor` then `authInterceptor` | `HttpRequest` + `X-Request-Id`, `Authorization` | hand-written (lessons 44, 30) |
| 4 | Dev proxy | `/api` → `http://localhost:8080` | bytes | `proxy.conf.json` (lesson 17) |
| 5 | Servlet filters | `CorrelationIdFilter` → Spring Security chain (JWT) | `HttpServletRequest`; MDC `requestId` | hand-written (lessons 44, 29) |
| 6 | Controller | `TransferController implements TransfersApi` | `dev.ledger.api.model.TransferRequest` (Java, `BigDecimal amount`) | `spring` generator, Maven execution 1 (lesson 24) |
| 7 | Service | `TransferService.transfer(from, to, amount, username)` — locks, two balances, two ledger rows | entities `Account`, `Transaction`; `TransferResult` record | hand-written (lessons 12, 13, 31) |
| 8 | Event | `events.publishEvent(new TransferCompletedEvent(...))` — still inside the transaction | `TransferCompletedEvent` record | hand-written (lesson 38) |
| 9 | COMMIT | `@Transactional` proxy commits | — | Spring |
| 10 | After commit | `TransferNotifier.onTransferCompleted` → `NotificationsApi.createNotification(NewNotification)` ×2, RestClient interceptor adds `X-Request-Id` | `dev.ledger.notifications.model.NewNotification` (Java) | `java`/`restclient` generator, Maven execution 2, from `notifications-api.yaml` (lesson 38) |
| 11 | Express | `correlation` → `express.json()` → `notificationsRouter` → `parseNewNotification` → `store.add` | `NewNotification` → `Notification` (TS interfaces, erased at run time) | `typescript-fetch` models from `notifications-api.yaml` (lesson 37) |
| 12 | Response to the browser | `ApiMapper.toApi(result)` → 201 | `dev.ledger.api.model.Transfer` → TS `Transfer` | generated both sides |
| 13 | Panel (a later request) | `NotificationsPanel` → generated `NotificationsService.listNotifications({ accountId })` via `/notify` | `Notification[]` (TS) | `typescript-angular` from `notifications-api.yaml` (lesson 39) |
Hops 10–11 happen BEFORE hop 12: the after-commit listener is synchronous on the request thread (thread `nio-8080-exec-5` in both the transfer's and the notifier's log lines). Failure at each hop: 5 → 401; 6 → 400 problem (Bean Validation on the generated model); 7 → 404/403/422 problem + ROLLBACK, hops 8–11 never happen (lesson 38's `aRolledBackTransferNotifiesNobody`); 10/11 → logged WARN, user still gets 201 (lesson 38); 13 → the panel's `.error` state, the rest of the page works (lesson 39's spec). One `NewNotification` shape exists as Java (execution 2), as a TS interface in Express and as a TS interface in the Angular client — three generated copies of one schema; `TransferRequest`/`Transfer` exist twice (Java, TS).

## Facts worth a box
- **MDC is per thread.** The forwarding interceptor works because `@TransactionalEventListener` runs on the request thread. Move the listener to `@Async` (not done) and `MDC.get` returns null on the pool thread — the relay silently breaks. (Stated from how MDC works, slf4j manual; not run.)
- `@Order(Ordered.HIGHEST_PRECEDENCE)` matters: the test `evenA401FromTheSecurityChainCarriesTheId` and the real 401 above show the filter runs before Spring Security's chain (Boot registers that at order -100; not looked up in the docs — the behaviour is what was verified).
- `@WebMvcTest` registers `Filter` beans, so the slice test exercises the real filter with no extra import.
- The id is untrusted input that ends up in log lines → both servers validate it (`[A-Za-z0-9._-]{1,64}`) and replace anything else.
- `crypto.randomUUID()` worked in the Vitest/jsdom specs and in Chromium on `http://localhost` (it requires a secure context; localhost counts).
- `X-Request-Id` is a convention, not a standard; W3C Trace Context (`traceparent`) is the standard and what Micrometer Tracing would produce — mention only.

## Checks (4)
`junit-lesson-44` (`-Dgroups=lesson-44,lesson-38`, ≥13 tests) · `vitest-express` · `vitest-angular` (`nx run-many -t test --exclude=ledger-api` + the lesson spec alone) · `trace-shape` (interceptor shape + export + registration; filter: bean, order, MDC put/remove in finally, response header; `requestInterceptor` + `MDC.get` in the client config; `%X{requestId` in application.yaml or logback-spring.xml; Express middleware registered before `express.json()`; both contracts: `components.headers` referenced as `X-Request-Id`, and NOT declared as a request parameter).

## Docs
- Fetched live: the Boot property name via the 4.1.2 jar metadata (above). https://docs.spring.io/spring-boot/reference/features/logging.html was downloaded but my text extraction found no "correlation" passage — **the writer must read that page before quoting it**.
- NOT fetched: Spring Framework filters page, slf4j MDC manual, Express "writing middleware", angular.dev interceptors, W3C trace context (all listed in CURRICULUM) — fetch before quoting.

## Lesson content (writer, 2026-12-16)
- lesson.md: 2,579 prose words (validator count), 6 figures (44.1 sequence of the whole click, 44.2 generated types per contract, 44.3 timeline sync vs after-commit, 44.4 failure stack, 44.5 relay snapshot panels, 44.6 compare MDC same thread vs @Async). Boxes: 2 keyidea, 3 worked, 5 yourturn, 2 trap, 1 tryit. quiz.json 5 questions, hints.json 3 levels.
- **Re-captured at the solution state** (scratch worktree of lesson-44-solution, Spring on :8095, Express on :3095, curl; worktree removed): the `TransferNotifier` info line now exists and was captured, not inferred — `… [nio-8095-exec-2] [10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] d.ledger.notifications.TransferNotifier  : Transfer LDG-2F63-1 committed: notifying accounts 1 and 2`, same thread as the `ReferenceGenerator` line (confirms the synchronous after-commit hop). Also captured: 422 `"detail":"Account 1 is short by 440.0000"` / `"shortfall":"440.00"` (id `too-much-1`, zero log lines in either service); 400 for amount `-1`; `bad id with spaces` → UUID on a 401; Express stopped → 201 in 15 ms + two `WARN … could not be notified: I/O error on POST request for "http://localhost:3095/notifications": null` carrying the id. The lesson's code listings say ports differ (8095/3095) where they appear.
- Docs fetched live and quoted: Logback MDC ("The MDC manages contextual information on a per thread basis."; "a child thread does not automatically inherit…"), Spring Framework filters page, Spring Boot servlet page (Filter beans registration, ordering, HIGHEST_PRECEDENCE body warning), transaction events page, angular.dev interceptors (ordering sentence), Express writing-middleware, MDN randomUUID (secure context), W3C Trace Context (abstract + traceparent example). `spring.security.filter.order` default -100 and `logging.pattern.correlation` description read from the Boot 4.1.2 jars' configuration metadata. The Boot logging reference page itself does not mention `logging.pattern.correlation`; the lesson cites only the metadata.
- Unverified (stated as reasoning, marked in the text): the @Async Your-turn (MDC empty on a pool thread; TaskDecorator fix) — not built or run. "Swap the interceptors" and "register correlation after express.json()" answers are reasoned from the code (errors.ts maps body-parser errors; error path skips ordinary middleware), not run.
- Validator: pass (one link warning: w3.org returns 403 to the link checker; the page was fetched fine with WebFetch). Render-check: pass at 2560×1440 and 1512×982, IDE open/closed, both themes.
