---
id: "44"
slug: "44-one-transfer-end-to-end"
title: "One transfer end to end: generated models in three tiers and a correlation id"
phase: 7
minutes: 90
concepts:
  - { name: "Spring Framework — Servlet filters (OncePerRequestFilter)", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html" }
  - { name: "Spring Boot — registering Filter beans and their order", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Logback — Mapped Diagnostic Context", url: "https://logback.qos.ch/manual/mdc.html" }
  - { name: "SLF4J manual — MDC", url: "https://www.slf4j.org/manual.html#mdc" }
  - { name: "Spring Framework — transaction-bound events", url: "https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html" }
  - { name: "Angular — HTTP interceptors", url: "https://angular.dev/guide/http/interceptors" }
  - { name: "Express — writing middleware", url: "https://expressjs.com/en/guide/writing-middleware.html" }
  - { name: "MDN — Crypto.randomUUID()", url: "https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID" }
  - { name: "W3C — Trace Context", url: "https://www.w3.org/TR/trace-context/" }
files:
  - "libs/web/data-access/src/lib/correlation-interceptor.ts"
  - "libs/web/data-access/src/index.ts"
  - "apps/ledger-web/src/app/app.config.ts"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/CorrelationIdFilter.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/notifications/src/middleware/correlation.ts"
  - "apps/notifications/src/app.ts"
  - "libs/api-contract/openapi/ledger-api.yaml"
  - "libs/notifications-contract/openapi/notifications-api.yaml"
prereqs: ["39", "38", "37", "30", "29", "26", "17"]
figures: 6
---

:::questions
1. **Three logs, one click.** Alice sends 40.00 to Bob. After this lesson the string `10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe` appears on the request in the browser's Network tab, on two lines of Spring's log and on two lines of Express's log. The browser made it up. How did Express learn it, when the browser never talks to Express during a transfer?
2. **Before or after the 201?** Spring logs `Transfer LDG-2F63-1 committed: notifying accounts 1 and 2` and Express logs `POST /notifications -> 201` twice. Does Alice's browser receive its `201 Created` before Express has stored the notifications, or after? Both Spring lines name the thread `nio-8095-exec-2`.
3. **One header, no new arguments.** Declared as a request parameter in the notifications contract, `X-Request-Id` turns the generated Java method `createNotification(NewNotification)` into `createNotification(NewNotification, String xRequestId)`. The solution declares it only as a response header and still sends it on every call. Where does it come from?

*Write a guess down. The first answer is a relay of three small functions; the second is the name of a thread; the third is a per-thread notebook.*
:::

Since lesson 39, one click on Send money crosses three processes and code from a dozen earlier lessons, each piece built and tested alone. This lesson follows one 40.00 transfer from Alice (account 1) to Bob (account 2) through all of them, then fixes what the walk shows is missing: nothing ties Spring's log lines to Express's. After it, every request carries an `X-Request-Id` from the browser to Express, and one search finds a click in all three logs.

## One click is thirteen hops, and each hop holds a different type

The table lists every hop in order, with the type the code holds there and who wrote that type.

| # | Where | Type in hand | Produced by |
|---|---|---|---|
| 1 | `TransferForm` submission action | form model, `amount: 40` (a `number`) → `"40.00"` | hand-written (L20) |
| 2 | `TransfersApi` → generated `TransfersService.transfer({ transferRequest })` | `TransferRequest` (TS interface) | `typescript-angular` (L26) |
| 3 | `correlationInterceptor`, then `authInterceptor` | `HttpRequest` + `X-Request-Id`, `Authorization` | hand-written (L44, L30) |
| 4 | dev proxy `/api` → `:8080` | bytes | `proxy.conf.json` (L17) |
| 5 | `CorrelationIdFilter`, then the Spring Security chain | `HttpServletRequest`, JWT | hand-written (L44, L29) |
| 6 | `TransferController implements TransfersApi` | `dev.ledger.api.model.TransferRequest`, `BigDecimal amount` | `spring` generator (L24) |
| 7 | `TransferService.transfer(...)`: two locks, two balances, two ledger rows | `Account`, `Transaction` entities | hand-written (L12, L13, L31) |
| 8 | `events.publishEvent(...)`, still inside the transaction | `TransferCompletedEvent` record | hand-written (L38) |
| 9 | the `@Transactional` proxy commits | — | Spring |
| 10 | `TransferNotifier` → generated `NotificationsApi.createNotification` ×2 | `NewNotification` (Java) | `java`/`restclient` (L38) |
| 11 | Express: `correlation` → `express.json()` → `parseNewNotification` → `store.add` | `NewNotification` (TS, erased at run time) | `typescript-fetch` (L37) |
| 12 | `ApiMapper.toApi(result)` → `201` → the form shows the receipt | `Transfer` (Java, then TS) | generated both sides |
| 13 | later: `NotificationsPanel` → `listNotifications({ accountId })` via `/notify` | `Notification[]` (TS) | `typescript-angular` (L39) |

Figure 44.1 draws the same walk as messages between processes.

```diagram
{
  "figure": "44.1",
  "type": "sequence",
  "width": 520,
  "caption": "One Send money click is a chain of requests across three processes, and the two calls to Express happen before Spring answers the browser.",
  "look": "Look at message 6, in crimson: it leaves the service after the commit but before any dashed reply reaches the browser.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "Spring and Express" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "ui", "label": "Angular", "role": "frontend" },
    { "id": "dev", "label": "ng serve", "role": "build", "mono": true },
    { "id": "web", "label": "Spring", "sub": "web layer", "role": "backend" },
    { "id": "svc", "label": "Service", "role": "backend" },
    { "id": "db", "label": "H2", "role": "infra" },
    { "id": "ex", "label": "Express", "role": "backend" }
  ],
  "messages": [
    { "from": "ui", "to": "dev", "label": "POST /api/transfers", "mono": true, "step": 1 },
    { "from": "dev", "to": "web", "label": "to :8080", "mono": true, "step": 2 },
    { "from": "web", "to": "svc", "label": "transfer()", "mono": true, "step": 3 },
    { "from": "svc", "to": "db", "label": "lock, update", "step": 4 },
    { "from": "svc", "to": "svc", "label": "COMMIT", "step": 5 },
    { "from": "svc", "to": "ex", "label": "POST ×2", "mono": true, "style": "accent", "step": 6 },
    { "from": "ex", "to": "svc", "label": "201 ×2", "style": "dashed" },
    { "from": "svc", "to": "web", "label": "TransferResult", "mono": true, "style": "dashed" },
    { "from": "web", "to": "dev", "label": "201", "style": "dashed" },
    { "from": "dev", "to": "ui", "label": "201", "style": "dashed", "step": 7 }
  ],
  "activations": [{ "actor": "svc", "from": 2, "to": 7 }],
  "notes": [{ "over": ["svc", "ex"], "after": 4, "text": "TransferNotifier, same thread" }]
}
```

:::keyidea One schema, re-typed at every border
A click is a chain of requests, and at every process border the same data becomes bytes and then a different type. The contracts keep those types in agreement.
:::

```diagram
{
  "figure": "44.2",
  "type": "boxes",
  "width": 520,
  "caption": "Two contracts generate five types used by the walk; the notification shape alone exists as Java in Spring, as a TypeScript interface in Express and as another in Angular.",
  "look": "Look at the lower contract: three arrows leave it, one into each tier, and none of the three generated copies imports another.",
  "legend": [
    { "role": "build", "label": "OpenAPI contract" },
    { "role": "frontend", "label": "Angular type" },
    { "role": "backend", "label": "Spring or Express type" }
  ],
  "nodes": [
    { "id": "c1", "label": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 30, "w": 170, "h": 44 },
    { "id": "c2", "label": "notifications-api.yaml", "role": "build", "mono": true, "x": 0, "y": 210, "w": 170, "h": 44 },
    { "id": "g1", "label": "TransferRequest", "sub": "TS · typescript-angular", "role": "frontend", "mono": true, "x": 300, "y": 0, "w": 220, "h": 44 },
    { "id": "g2", "label": "TransferRequest", "sub": "Java · spring, execution 1", "role": "backend", "mono": true, "x": 300, "y": 62, "w": 220, "h": 44 },
    { "id": "g3", "label": "NewNotification", "sub": "Java · java/restclient", "role": "backend", "mono": true, "x": 300, "y": 150, "w": 220, "h": 44 },
    { "id": "g4", "label": "NewNotification", "sub": "TS · typescript-fetch", "role": "backend", "mono": true, "x": 300, "y": 212, "w": 220, "h": 44 },
    { "id": "g5", "label": "Notification", "sub": "TS · typescript-angular", "role": "frontend", "mono": true, "x": 300, "y": 274, "w": 220, "h": 44 }
  ],
  "edges": [
    { "from": "c1", "to": "g1", "style": "muted" },
    { "from": "c1", "to": "g2", "style": "muted" },
    { "from": "c2", "to": "g3", "style": "muted" },
    { "from": "c2", "to": "g4", "style": "muted" },
    { "from": "c2", "to": "g5", "style": "muted" }
  ]
}
```

:::worked 40.00 through every type
Follow only the amount. What is it at each hop, and where can you see that?

**Solution.** The value never changes; its representation does five times.

| Hop | Representation | Evidence |
|---|---|---|
| form model | `40` (`number`) | `amount.toFixed(2)` in `TransferForm` |
| JSON on the wire | `"40.00"` (string) | contract: `type: string, format: number` |
| `TransferRequest` (Java) | `BigDecimal 40.00` | `request.getAmount()` |
| `accounts.balance` column | `NUMERIC(19, 4)` | the 422 below says "short by 440.0000" |
| `NewNotification` → Express | `"40.00"`, checked by `/^\d+\.\d{2}$/` | `parseNewNotification` |

When we ran it, the response body was `{"reference":"LDG-2F63-1",…,"amount":"40.00",…,"fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}`. A second transfer of 500.00 from the remaining 60.00 answered `422` with `"detail":"Account 1 is short by 440.0000"`: the exception message prints the database scale, while the JSON field `"shortfall":"440.00"` goes through the money serializer.
:::

## Spring answers only after Express has answered

Hops 10 and 11 come before hop 12, which is not obvious. Lesson 38's `@TransactionalEventListener` is, in the Spring docs' words, "bound to the commit phase of the transaction by default". That says when it runs, not on which thread. Ledger's listener has no `@Async`, so it runs on the request's own thread, after the commit and before the controller gets its `TransferResult` back. Both log lines below name `nio-8095-exec-2`, Tomcat's worker for this request.

```text
2026-12-16T04:20:57.682-05:00  INFO 27823 --- [ledger] [nio-8095-exec-2] [10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] dev.ledger.support.ReferenceGenerator    : ReferenceGenerator ready (prefix LDG-2F63)
2026-12-16T04:20:57.705-05:00  INFO 27823 --- [ledger] [nio-8095-exec-2] [10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] d.ledger.notifications.TransferNotifier  : Transfer LDG-2F63-1 committed: notifying accounts 1 and 2
```

(Our run used spare ports 8095 and 3095.) So the browser waits for both Express calls; lesson 38's timeouts (`connect-timeout: 1s`, `read-timeout: 2s`) cap the wait. A slow Express makes transfers slow, never failed.

```diagram
{
  "figure": "44.3",
  "type": "timeline",
  "width": 520,
  "caption": "The request thread runs the transaction, commits, then makes both calls to Express before it writes the 201, so the browser's wait includes Express.",
  "look": "Look at the browser row: it does not end at COMMIT. It ends after the crimson segment, when the request thread is free again. Steps, not to scale.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "Spring and Express" },
    { "role": "infra", "label": "database" }
  ],
  "rows": [
    { "label": "browser", "segments": [ { "from": 0, "to": 6, "label": "waiting for 201", "role": "frontend" } ] },
    { "label": "exec-2", "segments": [
      { "from": 0, "to": 1, "label": "filters", "role": "backend" },
      { "from": 1, "to": 3, "label": "@Transactional", "role": "backend" },
      { "from": 3, "to": 5, "label": "TransferNotifier", "role": "backend", "accent": true },
      { "from": 5, "to": 6, "label": "201", "role": "backend" }
    ] },
    { "label": "H2", "segments": [ { "from": 1, "to": 3, "label": "rows locked", "role": "infra" } ] },
    { "label": "Express", "segments": [
      { "from": 3.2, "to": 3.9, "label": "POST", "role": "backend" },
      { "from": 4.2, "to": 4.9, "label": "POST", "role": "backend" }
    ] }
  ],
  "markers": [ { "t": 3, "label": "COMMIT" } ],
  "ticks": [ { "t": 0, "label": "arrive" }, { "t": 6, "label": "sent" } ]
}
```

Each hop also fails in its own way (Figure 44.4), and the commit divides the failures that undo the transfer from those that cannot.

```diagram
{
  "figure": "44.4",
  "type": "stack",
  "width": 520,
  "caption": "A failure before the commit undoes the transfer and the browser sees an error; a failure after it is logged and the browser still sees 201.",
  "look": "Look at the crimson layer: it is the only one below the commit, and the only one whose failure the user never sees.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "build", "label": "dev server" },
    { "role": "backend", "label": "Spring and Express" }
  ],
  "layers": [
    { "id": "ng", "label": "interceptors", "role": "frontend" },
    { "id": "proxy", "label": "ng serve proxy", "role": "build" },
    { "id": "sec", "label": "Spring Security chain", "role": "backend" },
    { "id": "ctl", "label": "TransferController", "role": "backend", "mono": true },
    { "id": "svc", "label": "TransferService + H2", "role": "backend", "mono": true },
    { "id": "ntf", "label": "TransferNotifier", "sub": "after commit", "role": "backend", "mono": true, "accent": true },
    { "id": "ex", "label": "Express", "role": "backend" }
  ],
  "side": [
    { "layer": "proxy", "text": "502 if the backend is down" },
    { "layer": "sec", "text": "401, no controller runs" },
    { "layer": "ctl", "text": "400 validation problem" },
    { "layer": "svc", "text": "422 / 403 / 404, rollback" },
    { "layer": "ntf", "text": "WARN in the log, still 201" },
    { "layer": "ex", "text": "400 problem → WARN in Spring" }
  ]
}
```

:::worked Three failures, three answers
With Alice logged in and 60.00 left after the first transfer, we sent (a) 500.00, (b) `-1`, (c) 1.00 with Express stopped. What came back, and what did the transaction do?

**Solution.**

| Request | Status | Body / log | Money moved? |
|---|---|---|---|
| (a) 500.00 | `422` | `"title":"Insufficient funds"`, `"shortfall":"440.00"` | no: `withdraw` threw, rollback |
| (b) `-1` | `400` | `"amount"`: "must be greater than or equal to 0.01" | no: the service never ran |
| (c) 1.00, Express down | `201` | two `WARN … could not be notified: I/O error on POST request` | yes: `fromBalanceAfter` `59.00` |
:::

:::yourturn Where would you look?
Using Figure 44.4, say which process's log you would read first for each complaint. (a) "Send money says my session expired." (b) "My transfer went through but Bob never saw a notification." (c) "The page says Could not load notifications."

---

(a) Neither server log: the browser's Network tab. Spring's security chain answered 401 without writing a line, and lesson 30's interceptor logged Alice out. Nothing reached the controller. (b) Spring's first: a `WARN … could not be notified` line for that reference. It appears both when Express was down and when Express rejected the POST; in the second case Express's log shows `POST /notifications -> 400` under the same id. If Spring has no such line, Express stored both notifications, and Bob has not pressed Refresh: lesson 39's panel only pulls. (c) The browser's Network tab, then the dev server: lesson 39's panel shows that message for a 502 from the proxy when Express is not running; Spring is not involved at all.
:::

## Three logs cannot be joined by time

Answer (b) hides a problem: it assumes someone knows the reference. Usually they know only that it went wrong around 14:03. Spring serves many requests at once; Express logs in another process with its own clock. Lines from different files within the same millisecond cannot be matched by timestamp, and a 422 never gets a reference at all.

A **correlation id** is a string invented once, at the first hop, copied onto every request the chain makes and printed on every log line written for it. An airline does this with a bag: the tag is printed at check-in, and every scanner on every conveyor logs it.

:::keyidea A correlation id is a baggage tag
Invent it at the edge, copy it at every hop, print it on every line. Each tier needs two small pieces: one that reads the id from the incoming request (or invents it), and one that writes it on every outgoing request and log line.
:::

The header name is `X-Request-Id`, a widespread convention rather than a standard. The standard is W3C Trace Context, which "defines standard HTTP headers and a value format to propagate context information that enables distributed tracing scenarios": a `traceparent` header such as `00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`, which tracing libraries (Micrometer Tracing in Spring) produce for you. Ledger builds the plain version by hand, to see the relays.

```diagram
{
  "figure": "44.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The relay is built in three steps, and after each one the id reaches exactly one more place.",
  "look": "Look at the crimson arrow in each panel: (a) the browser sends the id, (b) Spring hands it back, (c) Spring passes it on. Before (c) the arrow to Express carries nothing.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring and Express" },
    { "line": "dashed", "label": "no id yet" }
  ],
  "panels": [
    { "title": "(a) after correlationInterceptor", "spec": { "type": "boxes",
      "nodes": [
        { "id": "br", "label": "Browser", "role": "frontend", "x": 0, "y": 0, "w": 90, "h": 40 },
        { "id": "sp", "label": "Spring", "role": "backend", "x": 215, "y": 0, "w": 90, "h": 40 },
        { "id": "ex", "label": "Express", "role": "backend", "x": 430, "y": 0, "w": 90, "h": 40 }
      ],
      "edges": [
        { "from": "br", "to": "sp", "label": "X-Request-Id", "mono": true, "style": "accent" },
        { "from": "sp", "to": "ex", "style": "dashed" }
      ] } },
    { "title": "(b) after CorrelationIdFilter", "spec": { "type": "boxes",
      "nodes": [
        { "id": "br", "label": "Browser", "role": "frontend", "x": 0, "y": 0, "w": 90, "h": 40 },
        { "id": "sp", "label": "Spring", "sub": "MDC, log lines", "role": "backend", "x": 215, "y": 0, "w": 90, "h": 40 },
        { "id": "ex", "label": "Express", "role": "backend", "x": 430, "y": 0, "w": 90, "h": 40 }
      ],
      "edges": [
        { "from": "sp", "to": "br", "label": "echo", "style": "accent" },
        { "from": "sp", "to": "ex", "style": "dashed" }
      ] } },
    { "title": "(c) after the RestClient interceptor", "spec": { "type": "boxes",
      "nodes": [
        { "id": "br", "label": "Browser", "role": "frontend", "x": 0, "y": 0, "w": 90, "h": 40 },
        { "id": "sp", "label": "Spring", "role": "backend", "x": 215, "y": 0, "w": 90, "h": 40 },
        { "id": "ex", "label": "Express", "sub": "logs, echoes", "role": "backend", "x": 430, "y": 0, "w": 90, "h": 40 }
      ],
      "edges": [
        { "from": "br", "to": "sp" },
        { "from": "sp", "to": "ex", "label": "X-Request-Id", "mono": true, "style": "accent" }
      ] } }
  ]
}
```

## The browser invents the id

The first relay is lesson 30's tool again: a functional interceptor. Angular's docs: "Interceptors are middleware that allows common patterns around retrying, caching, logging, and authentication to be abstracted away from individual requests."

```typescript
export const REQUEST_ID_HEADER = 'X-Request-Id';

export const correlationInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.headers.has(REQUEST_ID_HEADER)) {
    return next(req);                                            // ← a caller chose an id: keep it
  }
  return next(req.clone({ headers: req.headers.set(REQUEST_ID_HEADER, crypto.randomUUID()) }));
};
```

(`correlation-interceptor.ts` without its doc comment; exported from `libs/web/data-access/src/index.ts`.) Requests are immutable, so the header goes on a `clone`. **`crypto.randomUUID()`** generates a random version-4 UUID; MDN limits it to secure contexts, and `http://localhost` is one. `app.config.ts` registers it first:

```typescript
provideHttpClient(withInterceptors([correlationInterceptor, authInterceptor])),
```

"The interceptors you configure are chained together in the order that you've listed them in the providers." Every request now has an id, `/notify/…` included: the panel's `GET` gets its own.

:::trap A correlation id is not a transfer id
The id names one request chain, not a user or a transfer. In the captured browser run the transfer's `POST` carried `10a1b1b8-…` and the panel's later `GET` carried `b9258397-…`. The transfer's identity is its `reference`.
:::

:::yourturn Swap the two interceptors
Suppose `app.config.ts` said `[authInterceptor, correlationInterceptor]`. Reason it through before you try it in the Network tab. (a) Does any request lose a header? (b) Does lesson 30's 401 handling still log Alice out? (c) Would the lesson-44 spec notice? (d) Why put `correlationInterceptor` first anyway?

---

(a) No. Each interceptor clones the request and adds its own header; the order changes only which clone is made first. (b) Yes: `authInterceptor`'s `catchError` sees the 401 on the way back whatever its position. (c) No: the spec builds its own chain in `TestBed` with `withInterceptors([correlationInterceptor, authInterceptor])`; only `trace-shape` reads `app.config.ts`, and it checks that both are registered, not their order. When we swapped them, `trace-shape` and all 22 `web-data-access` tests still passed. (d) The outermost interceptor sees everything the others do. If a later interceptor retried a request with `next(req)`, the retry would carry the same id, which is what you want when reading the logs.
:::

## Spring keeps the id in a per-thread notebook

Spring must hand the id back, print it on every log line of this request, and copy it onto the calls to Express. Log lines come from classes that never see the `HttpServletRequest`, so the id needs a home any code on the request's path can reach: the **MDC**, the Mapped Diagnostic Context of SLF4J and Logback. Logback's manual: "The MDC manages contextual information on a per thread basis." It is a `Map<String, String>` per thread, printed by `%X{key}` in a log pattern; in Python terms, a `threading.local()` dict the logging formatter reads.

A servlet **filter** fills it. Spring's docs: "you can add a `jakarta.servlet.Filter` to apply interception-style logic before and after the rest of the processing chain of filters and the target `Servlet`." **`OncePerRequestFilter`** is Spring's base class that runs once per request even if the request is forwarded internally.

```java
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CorrelationIdFilter extends OncePerRequestFilter {

  public static final String HEADER = "X-Request-Id";
  public static final String MDC_KEY = "requestId";

  private static final Pattern SAFE_ID = Pattern.compile("[A-Za-z0-9._-]{1,64}");

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String incoming = request.getHeader(HEADER);
    String requestId = incoming != null && SAFE_ID.matcher(incoming).matches() ? incoming : UUID.randomUUID().toString();

    MDC.put(MDC_KEY, requestId);
    response.setHeader(HEADER, requestId); // set BEFORE the chain runs: afterwards the response may be committed
    try {
      chain.doFilter(request, response);
    } finally {
      MDC.remove(MDC_KEY);                  // ← Tomcat reuses this thread for the next request
    }
  }
}
```

(`dev/ledger/web/CorrelationIdFilter.java` without imports and doc comments.)

- **`@Component`** makes it a bean, and Boot registers "any `Servlet`, `Filter`, or servlet `*Listener` instance that is a Spring bean" with Tomcat, mapped to `/*`.
- **`@Order(Ordered.HIGHEST_PRECEDENCE)`** puts it first. Boot's security filter chain sits at `spring.security.filter.order`, default `-100` (Boot 4.1.2's configuration metadata); `HIGHEST_PRECEDENCE` is `Integer.MIN_VALUE`, so even a 401 carries an id. Boot's docs warn against a filter that reads the request *body* at this order; this one reads one header.
- **`SAFE_ID`**: the id comes from outside and ends up in log files, so anything long or containing spaces or line breaks is replaced by a UUID.
- **`finally MDC.remove`**: a Tomcat thread serves request after request; a leftover entry would label a stranger's lines.

The log pattern needs one line of `application.yaml`:

```yaml
logging:
  pattern:
    correlation: "[%X{requestId:-}] "
```

**`logging.pattern.correlation`** is Boot's property described as "Appender pattern for log correlation" (configuration metadata); Boot inserts it into its default console pattern after the thread name. `%X{requestId:-}` prints the entry or, after `:-`, nothing. That is why startup lines show `[]` and the transfer's lines show `[10a1b1b8-…]`.

:::worked Three requests at the door
We sent three requests to the running filter. What did each get back?

**Solution.**

| Request | Header sent | Response | `X-Request-Id` back |
|---|---|---|---|
| `GET /api/accounts`, no token | `no-token-1` | `401` | `no-token-1` |
| `POST /api/transfers`, no token | `bad id with spaces` | `401` | `1854e8a6-c073-4901-854f-ca05aabee5e9` |
| `POST /api/transfers`, 40.00 | `10a1b1b8-…` | `201` | `10a1b1b8-…` |

Row 1 shows the order: Security rejected the request, and the id was already on the response. Row 2 shows `SAFE_ID` replacing an id with spaces.
:::

:::yourturn Predict the 422's log
Case (a) of the earlier worked example sent 500.00 with `X-Request-Id: too-much-1` and got a 422 carrying that id. How many lines containing `too-much-1` did Spring's log have, and how many did Express's?

---

None in either, which is what we found. The id is only printed on lines that are written. `ReferenceGenerator` logs when a reference is created, which happens after `withdraw`; `withdraw` threw first, the transaction rolled back, no event was published, and Express was never called. The response header still had `too-much-1`, so the browser side can be matched. A team that wants every failed request in the log adds one line per request, as Express does next.
:::

## The id leaves Spring with the outgoing call

The third relay is on the generated client from lesson 38. `RestClient.Builder` accepts a **`ClientHttpRequestInterceptor`**, the outgoing twin of Angular's interceptor: it sees each request before it is sent.

```java
@Bean
ApiClient notificationsApiClient(RestClient.Builder builder, LedgerProperties properties) {
  RestClient restClient = builder.requestInterceptor(forwardRequestId()).build();
  return new ApiClient(restClient).setBasePath(properties.notifications().baseUrl());
}

private static ClientHttpRequestInterceptor forwardRequestId() {
  return (request, body, execution) -> {
    String requestId = MDC.get(CorrelationIdFilter.MDC_KEY);     // ← read from THIS thread's MDC
    if (requestId != null) {
      request.getHeaders().set(CorrelationIdFilter.HEADER, requestId);
    }
    return execution.execute(request, body);
  };
}
```

(Excerpt of `NotificationsClientConfig.java`.) Neither the generated `NotificationsApi` nor `TransferNotifier` (apart from its new `log.info`) changed. It works because `MDC.get` reads the current thread's map and the listener runs on the request's thread.

```diagram
{
  "figure": "44.6",
  "type": "compare",
  "width": 520,
  "caption": "The relay depends on the listener running on the request's thread; moved to a thread pool, the same code finds an empty MDC and forwards nothing.",
  "look": "Look at the right-hand map: nothing in Ledger's code changed, yet MDC.get returns null because the thread changed.",
  "legend": [
    { "role": "backend", "label": "Spring" },
    { "role": "failure", "label": "id lost" },
    { "line": "dashed", "label": "not built in Ledger" }
  ],
  "left": { "title": "(a) Ledger: same thread", "spec": { "type": "boxes",
    "nodes": [
      { "id": "t", "label": "exec-2 MDC", "sub": "requestId=10a1…", "role": "backend", "mono": true, "x": 20, "y": 0, "w": 180, "h": 44 },
      { "id": "n", "label": "TransferNotifier", "role": "backend", "mono": true, "x": 20, "y": 120, "w": 180, "h": 40 }
    ],
    "edges": [ { "from": "n", "to": "t", "label": "MDC.get → 10a1…", "mono": true } ]
  } },
  "right": { "title": "(b) with @Async", "spec": { "type": "boxes",
    "nodes": [
      { "id": "t", "label": "task-1 MDC", "sub": "empty", "role": "failure", "mono": true, "x": 20, "y": 0, "w": 180, "h": 44, "dashed": true },
      { "id": "n", "label": "TransferNotifier", "role": "backend", "mono": true, "x": 20, "y": 120, "w": 180, "h": 40, "dashed": true }
    ],
    "edges": [ { "from": "n", "to": "t", "label": "MDC.get → null", "mono": true, "style": "dashed" } ]
  } }
}
```

:::yourturn Make the notifier asynchronous
Someone proposes `@Async` on `onTransferCompleted`, so the browser no longer waits for Express (Figure 44.3). Do not build it; reason it through. (a) What happens to the 201's timing? (b) What does Express log for the two POSTs? (c) What would restore the relay?

---

(a) The 201 is written as soon as the listener has been handed to a pool thread, so Express no longer sits in the browser's wait. (b) Lines with a fresh UUID each, generated by Express's middleware: the pool thread's MDC is empty (Figure 44.6), so `forwardRequestId` sends no header, and the two POSTs no longer match the click. Logback's manual warns about exactly this: "a child thread does not automatically inherit a copy of the mapped diagnostic context of its parent". (c) Copy the map across: `MDC.getCopyOfContextMap()` on the request thread, `MDC.setContextMap(...)` on the worker, which Spring offers as a `TaskDecorator` on the executor. This is reasoning from the docs; the course did not build or run it.
:::

## Express reads it first and logs it last

The last relay is an Express middleware. Express's guide: a middleware that does not end the cycle "must call `next()` … Otherwise, the request will be left hanging."

```typescript
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

export const correlation: RequestHandler = (req, res, next) => {
  const incoming = req.get(REQUEST_ID_HEADER);
  const requestId = incoming !== undefined && SAFE_ID.test(incoming) ? incoming : randomUUID();

  res.locals['requestId'] = requestId;                 // ← per-request scratch space for later handlers
  res.set(REQUEST_ID_HEADER, requestId);
  res.on('finish', () => {
    console.log(`[${requestId}] ${req.method} ${req.originalUrl} -> ${res.statusCode}`);
  });
  next();
};
```

(`apps/notifications/src/middleware/correlation.ts`; `randomUUID` from `node:crypto`.) `finish` fires once the response is sent, so the line knows the final status. `createApp()` registers it with `app.use(correlation)` before `express.json()`: "middleware functions that are loaded first are also executed first", so 400s and 404s produced further down carry the id too. Express runs all its JavaScript on one thread, interleaving requests, so a per-thread map would be useless; the id lives in the closure and in `res.locals`.

What Express logged for the click, on our spare port:

```text
notifications listening on http://localhost:3095
[10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] POST /notifications -> 201
[10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] POST /notifications -> 201
```

:::yourturn Register it second
Commit first. Move `app.use(correlation)` below `app.use(express.json())` and run `npx nx test notifications`. (a) Do the lesson-44 specs still pass? (b) Which real request now gets an answer without an id? (c) Which check catches the move? Revert with `git checkout -- apps/notifications/src/app.ts`.

---

(a) Yes, all 19 passed when we ran it: the spec's 400 sends `{}`, which `express.json()` parses fine, so the request still reaches `correlation`. (b) A body that is not valid JSON. `express.json()` calls `next(err)`, Express skips every ordinary middleware and jumps to the error handler, and the 400 problem goes out with no `X-Request-Id` and no log line. We sent `{"accountId": 1,` with `X-Request-Id: bad-json-1`: a `400 application/problem+json` without the header, and nothing in the log, while `{}` with `empty-1` was logged as `[empty-1] POST /notifications -> 400`. (c) `trace-shape`: it requires `app.use(correlation)` before `express.json()`, because the order of `app.use` calls is the pipeline.
:::

## A header in the contract is documentation, not a parameter

The builder first declared the header the obvious way, as an `in: header` parameter of `createNotification`. The Java client became `createNotification(NewNotification newNotification, String xRequestId)`, the Spring server interface gained `@RequestHeader(value = "X-Request-Id", required = false) String xRequestId`, and the Angular request object gained `xRequestId?: string`. On `POST /api/transfers` it would also change `TransfersApi.transfer(...)`, which `TransferController` overrides. The solution declares a reusable response header instead:

```yaml
components:
  headers:
    RequestId:
      description: |
        The correlation id of this request: the X-Request-Id the caller sent, or a UUID the server generated when
        there was none. …
      schema:
        type: string
        example: 7b1c6f0e-2d0a-4c51-9a5e-3f1d2c4b5a69
```

(Excerpt of `ledger-api.yaml`; the `201` of `POST /api/transfers` adds `headers: X-Request-Id: $ref: '#/components/headers/RequestId'`. The notifications contract does the same for `POST /notifications` 201 and `GET /notifications` 200.)

:::trap A header in the contract is not free
A declared request parameter becomes an argument of the generated methods in every language, and every caller must pass it. A cross-cutting value belongs in an interceptor, filter or middleware; the contract documents it as a response header.
:::

:::tryit Follow one click through three logs
Start three terminals: `npx nx serve notifications`, `npx nx serve ledger-api`, `npx nx serve ledger-web`. Log in as `alice` and send 40.00 from account 1 to account 2.

**Predict first.** How many times will the transfer's id appear in Spring's log, and in Express's? Will the notifications panel's request on `/accounts/1` share it?

**Where to look.** DevTools → Network → the `transfers` row → Request Headers and Response Headers: the same `x-request-id`. Copy it and search both terminals: two Spring lines (`ReferenceGenerator`, `TransferNotifier`) and two Express lines. The `notifications?accountId=1` row has a different id.
:::

## Your task

:::recipe
The start tag added `CorrelationIdFilterTest`, two lesson-44 tests in `TransferNotificationTest`, `correlation.lesson-44.spec.ts` and `correlation-interceptor.lesson-44.spec.ts`. The Java tests compile and fail; the TypeScript specs fail on a missing import or header.
1. **Angular:** create `libs/web/data-access/src/lib/correlation-interceptor.ts` (`REQUEST_ID_HEADER`, `correlationInterceptor`), export it from `index.ts`, and register `withInterceptors([correlationInterceptor, authInterceptor])` in `app.config.ts`.
2. **Spring, in:** create `dev.ledger.web.CorrelationIdFilter` in `ledger-app` as listed (`@Component`, `@Order(Ordered.HIGHEST_PRECEDENCE)`, `SAFE_ID`, MDC put, response header, `finally` remove). Add `logging.pattern.correlation: "[%X{requestId:-}] "` to `application.yaml`.
3. **Spring, out:** in `NotificationsClientConfig`, build the `RestClient` with `builder.requestInterceptor(forwardRequestId())`; add the `log.info("Transfer {} committed: …")` line to `TransferNotifier.onTransferCompleted`.
4. **Express:** create `apps/notifications/src/middleware/correlation.ts` and register `app.use(correlation)` first in `createApp()`.
5. **Contracts:** add `components.headers.RequestId` to both YAML files and reference it as `X-Request-Id` on the responses listed above; never as a request parameter.
6. Press **Check my work** (or `npm run check -- 44 --repo practice`).
:::

:::answers
1. Through Spring. The browser's interceptor sets `X-Request-Id`; `CorrelationIdFilter` puts it in the MDC; the `RestClient` interceptor on the generated `NotificationsApi` copies it onto both POSTs; Express's middleware logs it.
2. After. The after-commit listener runs on the request's own thread (`nio-8095-exec-2` on both lines), after the commit and before the controller writes the 201, so the browser's wait includes both calls to Express.
3. From the MDC of the request thread, read by a `ClientHttpRequestInterceptor`. Cross-cutting code adds the header, so no generated signature changes; the contracts declare it only as a response header.

*Invent the id at the edge, carry it in the plumbing, and print it everywhere.*
:::

## Takeaways

1. One click is a chain of requests; at every border the data is re-typed, and models generated from one contract keep the types in agreement.
2. The user waits for every synchronous hop, including an after-commit listener on the request thread. Failures before the commit roll back; after it they can only be logged.
3. A correlation id needs one reader and one writer per tier: an interceptor in Angular, a filter plus the MDC and a client interceptor in Spring, a first middleware in Express. Keep it out of generated signatures.

## Suggested reading

- [Spring Framework — Filters](https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html): `OncePerRequestFilter`.
- [Spring Boot — Servlets, Filters and Listeners as beans](https://docs.spring.io/spring-boot/reference/web/servlet.html): registration and order; `logging.level.web=debug` lists it.
- [Logback — MDC](https://logback.qos.ch/manual/mdc.html): per-thread storage and the thread-pool caveat behind Figure 44.6.
- [Spring Framework — Transaction-bound events](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html): the phases of `@TransactionalEventListener`.
- [Angular — Interceptors](https://angular.dev/guide/http/interceptors): ordering and `clone()`.
- [Express — Writing middleware](https://expressjs.com/en/guide/writing-middleware.html): `next()` and load order.
- [W3C — Trace Context](https://www.w3.org/TR/trace-context/): the standard `traceparent` header.
