---
id: "44"
slug: "44-one-transfer-end-to-end"
title: "One transfer end to end: generated models in three tiers and a correlation id"
phase: 7
minutes: 120
format: 3
concepts:
  - { name: "Spring Framework — Servlet filters (OncePerRequestFilter)", url: "https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html" }
  - { name: "Spring Boot — registering Filter beans and their order", url: "https://docs.spring.io/spring-boot/reference/web/servlet.html" }
  - { name: "Logback — Mapped Diagnostic Context", url: "https://logback.qos.ch/manual/mdc.html" }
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
figures: 8
deferred:
  - { what: "a mystery shopper: a test that drives the real browser through the whole transfer", where: "lesson 40" }
  - { what: "the shipping container that also carries the counter (one packaged jar, no dev server)", where: "lesson 41" }
  - { what: "keeping the id when work moves to other threads (a front desk that sends several runners at once)", where: "lesson 46" }
  - { what: "the office's own guard, and Alice's card passed along to it", where: "lesson 47" }
---

After lesson 39, Ledger is a working bank. Alice logs in, sends Bob 40.00, sees her new balance, reads "You sent 40.00 to account 2" in her notice tray, and downloads December's statement. Every piece of that was built in its own lesson, tested on its own, and pictured as one person or object in one bank branch. This lesson builds almost nothing new. It follows one slip, Alice's 40.00 transfer, from her hand to the ledger book and back, and names at every stage who handles it, what they hold, and which lesson built them. Then it fixes the one thing the walk shows to be missing: the three programs each keep their own log, and nothing ties a line in one to a line in another. After this lesson every request carries one id from the browser through Spring to the notifications office, and one search finds a click in all three logs. The lesson ends with the skill the walk is for: given a symptom, say which stage is at fault and where to look first.

```diagram
{
  "type": "map",
  "view": "click-path",
  "builtThrough": "44",
  "figure": "44.1",
  "caption": "The path of one click, with every part built: this is the map lesson 00 promised, now solid from the browser to the database and across to the notifications service.",
  "look": "Look at what is missing compared with lesson 00's version: nothing is dashed any more. One box has joined it, the dev server, the forwarding desk of lessons 17 and 39 that sends `/api` to the server and `/notify` to the office. Every box on this map is code or configuration in your practice folder, and each stage below points at the lesson that built it."
}
```

Lesson 00 drew this map with almost everything dashed and said that every later lesson would open by pointing at one box. All the boxes now exist. The dashboard's wide architecture view shows the same parts by project and folder; this lesson stays with the click path, because a slip travels along it.

## Before the doors open: what was assembled

The slip travels through a branch that was fitted out before it opened, and it helps to see the fit-out once as a whole, because every failure you meet in a build happens here and not on the click path.

```diagram
{
  "type": "map",
  "view": "stack",
  "builtThrough": "44",
  "figure": "44.2",
  "caption": "The server the slip will travel through is a stack assembled before it runs: your code on Spring Boot on Spring Framework on libraries on the JVM, with Maven beside it.",
  "look": "Look at Maven, beside the stack: by the time Alice clicks, it has done its work and is gone. A build failure stops the branch from opening; it never shows up as a refused slip."
}
```

| Picture | Real thing | Built in |
|---|---|---|
| The building the branch operates in | the JVM | lesson 00 |
| The franchise kit, ordered by one line on head office's form per package | Spring Boot and its starters | lessons 01, 08 |
| The branch manager, who hires the staff and hands each one the colleagues they need | the Spring container | lesson 03 |
| Staff and equipment from outside agencies, in sealed, labelled boxes | libraries, packed as jars | lessons 00, 02 |
| The contractor, the plan, and head office's standard plan it builds on | Maven, the POM, the parent POM | lessons 02, 49 |
| Sections of the building, built in the order they lean on each other | modules and the reactor | lesson 07 |
| The central warehouse, your stockroom shelf, head office's approved-editions list | Maven Central, `~/.m2`, the BOM | lessons 02, 08 |
| The print shop, printing from the master template the clerk's checklist and the counter's slip pads | the OpenAPI contract and the generated code | lessons 23, 24, 26 |
| Numbered alteration orders for the ledger book's layout | Flyway migrations | lesson 10 |
| The settings binder, read once at opening time | `application.yaml` | lesson 05 |
| The site office that keeps the job sheets and sends the right contractor | Nx targets | lessons 17, 32 |

In development you open the branch with three commands, one per building: `npx nx serve notifications` (the office across the street, window 3001), `npx nx serve ledger-api` (the branch, window 8080) and `npx nx serve ledger-web` (the counter's own door, 4200). The packed shipping container of lesson 02 is not used yet; lesson 41 packs the counter into it too.

## The slip, stage by stage

Here is the whole trip as one table, the stage table lesson 00 promised. Each row is one stage of one request, `POST /api/transfers` with the body `{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}`, and the sections after it zoom in where something non-obvious happens.

| # | Stage | Who, in the branch | What they hold | Built in |
|---|---|---|---|---|
| 1 | The transfer form | the slip at the lobby counter, with courtesy checks | a form model with `amount: 40`, a number | lessons 15, 19, 20 |
| 2 | `TransfersApi` → printed `TransfersService` | the counter's slip pad | a `TransferRequest` with `amount: "40.00"`, a string | lessons 50, 20, 26 |
| 3 | The interceptor | the clip that attaches Alice's ID card | the request plus an `Authorization` header | lessons 29, 30 |
| 4 | `HttpClient` | the runner who carries the slip | the request on its way | lesson 17 |
| 5 | The dev-server proxy | the forwarding desk at the counter's door (4200) | bytes, sent on to window 8080 | lesson 17 |
| 6 | Tomcat on port 8080 | the window, held by the web server; a free worker takes the slip | the raw HTTP request | lessons 01, 13 |
| 7 | The security filter chain | the guard at the door, who checks the stamp on the card | the token; "alice" if the stamp is good | lessons 28, 29 |
| 8 | The `DispatcherServlet` | the sorter and his sorting rack | the request, matched to `POST /api/transfers` | lesson 04 |
| 9 | `TransferController implements TransfersApi` | the window clerk, who signed the printed checklist | the Java `TransferRequest`, `amount` a `BigDecimal`, checked by Bean Validation | lessons 06, 24, 25 |
| 10 | `TransferService.transfer(...)` | the officer, reached through the assistant at his door | two account ids, 40.00, the username from the card | lessons 03, 11, 12 |
| 11 | Locks, ownership, the rule | the "page in use" markers, smaller id first; the name on the card against the name on the page; "enough money?" | two `Account` entities | lessons 13, 31, 12 |
| 12 | Repositories and the database | the archivist, his index cards, the ledger book | rows: Alice 60.00, Bob 90.00, two journal lines with one cheque number | lessons 09, 10, 12 |
| 13 | Commit | the officer inks every line at once | — | lessons 11, 12 |
| 14 | `TransferNotifier` → printed `NotificationsApi` | the messenger, sent only after the ink is dry, with the office's printed form | two `NewNotification` objects | lesson 38 |
| 15 | Express on port 3001 | the office across the street, which checks the form and files it | a checked notice in memory | lesson 37 |
| 16 | The reply | the clerk copies the answer onto a reply slip in the standard layout | `201 Created` and the `Transfer` JSON | lessons 01, 04, 25 |
| 17 | Back at the counter | the runner returns; the display boards change | `TransferResponse`; two new balances | lessons 16, 17, 20 |
| 18 | Later: the notice tray | the tray, filled from the office across the street when Alice asks | `Notification[]` | lesson 39 |

Read the "what they hold" column top to bottom and one thing stands out: the same 40.00 takes five forms without changing value. It is a number in the form, a string on the wire, a `BigDecimal` in Java, a `NUMERIC(19,4)` in the book, and a string again on its way to the office. Lesson 50 made that so, and the contract (lesson 23) keeps the two ends agreeing about it.

### At the counter (stages 1 to 5)

Alice stands at the lobby counter, the Angular app in her browser (lesson 15). The transfer form is a slip with courtesy checks (lessons 19 and 20): it refuses an empty amount or the same account twice before anything leaves the counter, and lesson 20 was blunt about what that is worth: nothing, as a rule. Alice controls her browser and can send any slip she likes with curl. The checks that count are behind the glass.

When she presses Send, the form's action hands the three values to `TransfersApi`, the counter's adapter over the slip pad printed from the contract (lesson 26). The pad writes the request the contract describes, with the amount as the string `"40.00"` (lesson 50: money is never a floating-point number on the wire). On its way out, the request passes the interceptor of lesson 30, the clip that attaches Alice's ID card, the token she was given at login (lesson 29). `HttpClient`, the runner of lesson 17, carries it to the counter's own door, port 4200, where the forwarding desk reads the path, sees `/api`, and sends it on to window 8080. The browser never talks to 8080 itself; lesson 17's same-origin rule would seal the answer.

### Behind the glass (stages 6 to 13)

On port 8080 the web server, Tomcat, holds the window (lesson 01). It hands the slip to one of its workers, a thread (lesson 13), who carries this one slip through every desk behind the glass and back. Remember that worker; the second half of this lesson depends on it.

The first desk is the guard at the door, Spring Security's filter chain (lesson 28). He checks the stamp on Alice's card without phoning anyone (lesson 29): if the signature is good and the card has not expired, the request goes in as "alice"; if not, the guard writes a 401 himself and no clerk ever sees the slip.

Next is the sorter, the `DispatcherServlet` (lesson 04), who owns the sorting rack: `POST /api/transfers` goes to `TransferController`. The rack's label is not written in the controller at all. Since lesson 25 the controller implements the interface printed from the contract, the clerk's signed checklist, and the mapping and the validation rules come with it. An incomplete slip (an amount of `-1`) is refused here with a 400 rejection slip written by the one rejection desk (lesson 06), before the officer ever sees it.

The clerk turns the slip into one method call: `transferService.transfer(1, 2, 40.00, "alice")`. The officer was hired by the branch manager and handed his archivists on his first day (lesson 03). Between the clerk and the officer stands the assistant at the officer's door, the `@Transactional` proxy (lesson 11), who opens the pencil session. Inside, the officer puts a "page in use" marker on both account pages, the smaller id first so that two opposite transfers cannot wait on each other forever (lesson 13). He compares the name on the card with the owner of account 1 (lesson 31: a 403 if Alice tries to debit Bob's account). He asks the account itself whether it can give 40.00 (lesson 12: the rule belongs to the account; a 422 if not). He asks for a fresh reference from a temp hired for this one transfer (lesson 12), the cheque number written on both journal lines. The archivist (lesson 09) brings the index cards for the two accounts, the officer changes them, and two new journal lines are filed. The ledger book is H2, laid out by Flyway's numbered alteration orders (lesson 10).

Then the assistant at the door inks everything at once: the transaction commits. Until that moment, nothing the officer wrote was visible to anyone else, and any refusal above would have rubbed all of it out.

### Across the street and back (stages 14 to 18)

Inside the pencil session the officer also pinned a slip to the till: "transfer LDG-… completed", lesson 38's application event. Lesson 38 made sure the messenger acts on that slip only after the ink is dry, so no one is ever told about money that did not move. The messenger is `TransferNotifier`, and he carries the office's printed form, the Java client printed from the office's contract. He makes two trips across the street to window 3001, one notice for Alice and one for Bob. The office (lesson 37) checks each form by hand, because its TypeScript types vanish when it runs, and files it.

Then the clerk copies the officer's answer onto a reply slip in the bank's standard layout (lesson 04), using the desk that copies between the two `Transfer` objects (lesson 25), with the status `201 Created` in the corner (lesson 01). The reply goes back through the guard's door, through the forwarding desk, and the runner hands it to the form. The form shows "Sent $40.00 from #1 to #2 — reference LDG-86D6-1." and asks the accounts desk for fresh balances, so the display boards (lesson 16) show Alice 60.00 and Bob 90.00. Later, when Alice presses Refresh on her notice tray, a separate request goes through the desk's `/notify` rule straight to the office (lesson 39).

```diagram
{
  "figure": "44.3",
  "type": "sequence",
  "width": 520,
  "caption": "One Send click is a chain of requests across three processes, and the two calls to the office happen before Spring answers the browser.",
  "look": "Look at message 6, in crimson: it leaves the service after the commit but before any dashed reply reaches the browser.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "build", "label": "the forwarding desk" },
    { "role": "backend", "label": "Spring and Express" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "ui", "label": "Angular", "role": "frontend" },
    { "id": "dev", "label": "Desk", "sub": ":4200", "role": "build" },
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
  "notes": [{ "over": ["svc", "ex"], "after": 4, "text": "the messenger, same worker" }]
}
```

### Three printed copies of one form

One detail of the table is worth a picture of its own. Two master templates feed this walk, and the print shop has printed five pieces of code from them, in two languages, for three programs. The notice shape alone exists three times: as a Java class the messenger fills in, as a TypeScript interface the office checks against, and as another TypeScript interface the notice tray reads. None of the three copies imports another; each was printed from the same template, which is why they agree.

```diagram
{
  "figure": "44.4",
  "type": "boxes",
  "width": 520,
  "caption": "Two contracts print five types used by the walk; the notice shape alone exists as Java in Spring, as a TypeScript interface in Express and as another in Angular.",
  "look": "Look at the lower contract: three arrows leave it, one into each program, and none of the three printed copies points at another.",
  "legend": [
    { "role": "build", "label": "OpenAPI contract" },
    { "role": "frontend", "label": "Angular type" },
    { "role": "backend", "label": "Spring or Express type" }
  ],
  "nodes": [
    { "id": "c1", "label": "ledger-api.yaml", "role": "build", "mono": true, "x": 0, "y": 30, "w": 170, "h": 44 },
    { "id": "c2", "label": "notifications-api.yaml", "role": "build", "mono": true, "x": 0, "y": 210, "w": 170, "h": 44 },
    { "id": "g1", "label": "TransferRequest", "sub": "TS · typescript-angular", "role": "frontend", "mono": true, "x": 300, "y": 0, "w": 220, "h": 44 },
    { "id": "g2", "label": "TransferRequest", "sub": "Java · spring generator", "role": "backend", "mono": true, "x": 300, "y": 62, "w": 220, "h": 44 },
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

:::keyidea One form, re-printed at every border
A click is a chain of requests, and at every border between programs the same data becomes bytes and then a different type in a different language. The contracts are what keep those types in agreement; nothing else checks it.
:::

:::worked 40.00 through every form it takes
Follow only the amount. What is it at each stage, and where can you see that?

**Solution.** The value never changes; it takes five forms.

| Stage | Form | Where you see it |
|---|---|---|
| the form model | `40`, a number | `amount.toFixed(2)` in `TransferForm` (lesson 20) |
| JSON on the wire | `"40.00"`, a string | the contract: `type: string, format: number` (lesson 23) |
| the Java `TransferRequest` | `BigDecimal` 40.00 | `request.getAmount()` in the controller |
| the `accounts.balance` column | `NUMERIC(19, 4)` | the 422 below says "short by 440.0000" |
| the notice sent to the office | `"40.00"`, checked against "digits, a dot, two digits" | the office's hand check (lesson 37) |

When we ran it, the response body was `{"reference":"LDG-2F63-1",…,"amount":"40.00",…,"fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}`. A second transfer of 500.00 from the remaining 60.00 answered `422` with `"detail":"Account 1 is short by 440.0000"`. The message prints the book's four decimal places, while the JSON field `"shortfall":"440.00"` went through lesson 50's money serializer, an honest leak of the database's form into a message.
:::

## Spring answers only after the office has answered

Stage 14 comes before stage 16, and that is not obvious from the picture of a messenger. Lesson 38 showed why, in "Alice waits for the messenger": an after-commit listener is, in the Spring docs' words, "bound to the commit phase of the transaction by default", which says when it runs and not who runs it. Ledger's listener asks for no separate worker, so the worker who carried the slip in runs it: after the commit, before the clerk gets the officer's result back.

The log of this lesson's run shows it again. Both lines below name the same worker, `nio-8095-exec-2` (Tomcat's thread for this request; our run used the spare port 8095):

```terminal
2026-12-16T04:20:57.682-05:00  INFO 27823 --- [ledger] [nio-8095-exec-2] [10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] dev.ledger.support.ReferenceGenerator    : ReferenceGenerator ready (prefix LDG-2F63)
2026-12-16T04:20:57.705-05:00  INFO 27823 --- [ledger] [nio-8095-exec-2] [10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] d.ledger.notifications.TransferNotifier  : Transfer LDG-2F63-1 committed: notifying accounts 1 and 2
```

Ignore the long bracketed id for now; it is what this lesson adds, and the next sections explain it. So the browser waits for both trips across the street. Lesson 38's timeouts (one second to connect, two to read) cap that wait, so a slow office makes transfers slow, never failed.

```diagram
{
  "figure": "44.5",
  "type": "timeline",
  "width": 520,
  "caption": "The worker runs the transaction, commits, then makes both calls to the office before it writes the 201, so the browser's wait includes the office.",
  "look": "Look at the browser row: it does not end at COMMIT. It ends after the crimson segment, when the worker is free again. Steps, not to scale.",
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

The commit also divides every failure on the path into two kinds. Before it, a failure rubs out the pencil work, nothing moved, and the browser sees an error. After it, the money has moved, so a failure can only be logged: the browser still sees 201. Figure 44.6 lists each stage with the answer you get when it fails. It is the map you will use at the end of the lesson.

```diagram
{
  "figure": "44.6",
  "type": "stack",
  "width": 520,
  "caption": "A failure before the commit undoes the transfer and the browser sees an error; a failure after it is logged and the browser still sees 201.",
  "look": "Look at the crimson layer: it is the only one after the commit, and the only one whose failure Alice never sees.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "build", "label": "the forwarding desk" },
    { "role": "backend", "label": "Spring and Express" }
  ],
  "layers": [
    { "id": "ng", "label": "form and interceptors", "role": "frontend" },
    { "id": "proxy", "label": "dev-server proxy", "role": "build" },
    { "id": "sec", "label": "Spring Security chain", "role": "backend" },
    { "id": "ctl", "label": "TransferController", "role": "backend", "mono": true },
    { "id": "svc", "label": "TransferService + H2", "role": "backend", "mono": true },
    { "id": "ntf", "label": "TransferNotifier", "sub": "after commit", "role": "backend", "mono": true, "accent": true },
    { "id": "ex", "label": "Express", "role": "backend" }
  ],
  "side": [
    { "layer": "proxy", "text": "502 if the server is down" },
    { "layer": "sec", "text": "401, no controller runs" },
    { "layer": "ctl", "text": "400 validation problem" },
    { "layer": "svc", "text": "422 / 403 / 404, rollback" },
    { "layer": "ntf", "text": "WARN in the log, still 201" },
    { "layer": "ex", "text": "400 problem → WARN in Spring" }
  ]
}
```

:::worked Three failures, three answers
With Alice logged in and 60.00 left after the first transfer, we sent (a) 500.00, (b) `-1`, (c) 1.00 with the office stopped. What came back, and what did the transaction do?

**Solution.**

| Request | Status | Body or log | Money moved? |
|---|---|---|---|
| (a) 500.00 | `422` | `"title":"Insufficient funds"`, `"shortfall":"440.00"` | no: the account refused, everything rolled back |
| (b) `-1` | `400` | `"amount"`: "must be greater than or equal to 0.01" | no: the officer never ran |
| (c) 1.00, office down | `201` | two `WARN … could not be notified: I/O error on POST request` lines in Spring's log | yes: `fromBalanceAfter` is `59.00` |

Case (c) answered in 15 ms: a stopped office refuses the connection at once, so the one-second connect timeout never came into play.
:::

## Three logs cannot be joined by time

The walk has a blind spot, and case (c) shows it. Someone reports "my transfer went through, but Bob never got a notice". You know roughly when, say around 14:03. Three programs were involved, and each one writes its own log, in its own terminal, with its own clock. Spring serves many slips at once, so the log has lines from several workers interleaved. The office's log is in another process entirely. Lines from different programs in the same millisecond cannot be matched by their timestamps, and a refused request (the 422 above) never even gets a cheque number you could search for.

Picture each building keeping a day-book, in which every member of staff writes a line for each thing they do. To follow one slip through three day-books, you need a number on the slip that everyone copies into the margin of their line. That number is a **docket number**: stamped on the slip at the counter when it leaves, copied by every desk that writes about it, copied by the messenger onto the office's form, and copied by the office into its own day-book. In software it is called a **correlation id**: a string invented once, at the first hop, copied onto every request the chain makes, and printed on every log line written for it.

:::trap A docket number is not a cheque number
Lesson 12's transfer reference (LDG-86D6-1 in our run) is the cheque number: it identifies one transfer, forever, in the ledger book. The docket number identifies one request, and only so that its log lines can be found. They differ in practice: in the captured run the transfer's request carried one docket number and the notice tray's later request carried a different one, although both concern the same transfer. And a refused transfer has a docket but no cheque number.
:::

The header that carries it is `X-Request-Id`, a widespread convention rather than a standard. The standard is W3C Trace Context, which "defines standard HTTP headers and a value format to propagate context information that enables distributed tracing scenarios", in a header called `traceparent` that tracing libraries produce for you (Micrometer Tracing, in Spring's case). Ledger builds the plain version by hand, so that you can see each relay.

:::keyidea Stamp it at the edge, copy it at every hop, print it on every line
Each program needs two small pieces: one that reads the docket number from an incoming request (or stamps a new one if there is none), and one that writes it on every outgoing request and every log line. Three programs, so six pieces, and each is a few lines.
:::

```diagram
{
  "figure": "44.7",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The relay is built in three steps, and after each one the docket number reaches exactly one more place.",
  "look": "Look at the crimson arrow in each panel: (a) the browser sends the number, (b) Spring hands it back and writes it in its log, (c) Spring passes it on. Before (c) the arrow to Express carries nothing.",
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring and Express" },
    { "line": "dashed", "label": "no id yet" }
  ],
  "panels": [
    { "title": "(a) after the Angular interceptor", "spec": { "type": "boxes",
      "nodes": [
        { "id": "br", "label": "Browser", "role": "frontend", "x": 0, "y": 0, "w": 90, "h": 40 },
        { "id": "sp", "label": "Spring", "role": "backend", "x": 215, "y": 0, "w": 90, "h": 40 },
        { "id": "ex", "label": "Express", "role": "backend", "x": 430, "y": 0, "w": 90, "h": 40 }
      ],
      "edges": [
        { "from": "br", "to": "sp", "label": "X-Request-Id", "mono": true, "style": "accent" },
        { "from": "sp", "to": "ex", "style": "dashed" }
      ] } },
    { "title": "(b) after Spring's filter", "spec": { "type": "boxes",
      "nodes": [
        { "id": "br", "label": "Browser", "role": "frontend", "x": 0, "y": 0, "w": 90, "h": 40 },
        { "id": "sp", "label": "Spring", "sub": "log lines", "role": "backend", "x": 215, "y": 0, "w": 90, "h": 40 },
        { "id": "ex", "label": "Express", "role": "backend", "x": 430, "y": 0, "w": 90, "h": 40 }
      ],
      "edges": [
        { "from": "sp", "to": "br", "label": "echo", "style": "accent" },
        { "from": "sp", "to": "ex", "style": "dashed" }
      ] } },
    { "title": "(c) after the messenger's interceptor", "spec": { "type": "boxes",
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

## The counter stamps the number

Lesson 30 parked "a second interceptor in the chain, which stamps every request with a tracking id"; here it is. You know the tool: lesson 30's clip is an interceptor, a function `HttpClient` calls for every request before sending it. The docket stamp is a second one, standing next to the clip at the counter's outgoing tray:

```ts libs/web/data-access/src/lib/correlation-interceptor.ts
import { HttpInterceptorFn } from '@angular/common/http';

/** The header that carries one id through every program that touches a request. */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Gives every outgoing request a correlation id. A request that already has one keeps it. */
export const correlationInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.headers.has(REQUEST_ID_HEADER)) {
    return next(req);
  }
  // Requests are immutable: clone() returns a copy with the extra header.
  return next(req.clone({ headers: req.headers.set(REQUEST_ID_HEADER, crypto.randomUUID()) }));
};
```

It reads like lesson 30's: if the slip already has a number, send it on; otherwise send a copy with a number added (lesson 30 explained why it is a copy). The number is a random UUID from the browser's `crypto.randomUUID()`, which works on `http://localhost` (browsers allow it only on secure pages, and localhost counts as one). It is registered first in the chain, in `app.config.ts`:

```ts apps/ledger-web/src/app/app.config.ts (excerpt)
provideHttpClient(withInterceptors([correlationInterceptor, authInterceptor])),
```

Lesson 30 quoted the rule: interceptors "are chained together in the order that you've listed them". Every request now gets a number, the notice tray's `/notify` requests included.

:::yourturn Swap the two interceptors
Suppose `app.config.ts` said `[authInterceptor, correlationInterceptor]`. Reason it out before you try it. (a) Does any request lose a header? (b) Does lesson 30's 401 handling still log Alice out? (c) Why put the docket stamp first anyway?
---
(a) No. Each interceptor makes its own copy with its own header; the order only changes which copy is made first. (b) Yes: the clip sees the 401 on the way back whatever its position. When we swapped them, the lesson's checks and all the data-access tests still passed. (c) The outermost interceptor sees everything the others do. If a later interceptor ever retried a request, the retry would carry the same number, which is what you want when you read the logs: one click, one docket.
:::

## Spring keeps the number in the worker's pocket

Spring's side has three jobs: read the number from the incoming request (or stamp a new one), print it on every log line written for this request, and copy it onto the messenger's two trips across the street. The second job is the interesting one. Log lines are written by classes that never see the HTTP request, the officer's `ReferenceGenerator` and the messenger among them. How can their lines carry a number that only arrived in a header?

Go back to the worker of stage 6. One worker carries one slip through every desk, from the guard to the messenger and back (lesson 13, and the log above showed it). So the number can travel in the worker's pocket: a card the worker carries while handling this slip, which every day-book line they write copies automatically, and which is wiped before they take the next slip. The logging library Spring uses offers exactly that pocket, called the **MDC**, the Mapped Diagnostic Context. Logback's manual: "The MDC manages contextual information on a per thread basis." It is a small map of strings per thread, and the log pattern can print an entry from it. In Python terms it is a `threading.local()` dictionary that the logging formatter reads.

Something must fill the pocket when the slip arrives. Lesson 28 showed that the guard is one desk in a row of filters, small pieces of code that see every request before the sorter does. Ledger adds one more filter, at the very front of the row, in front of even the guard:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/CorrelationIdFilter.java
package dev.ledger.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Gives every request a correlation id, puts it in the MDC for the log, and echoes it on the response. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CorrelationIdFilter extends OncePerRequestFilter {

  public static final String HEADER = "X-Request-Id";
  public static final String MDC_KEY = "requestId";

  /** The id is written into log lines: accept only short, plain values from the outside world. */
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
      // Tomcat reuses this thread for the next request; a leftover entry would label someone else's log lines.
      MDC.remove(MDC_KEY);
    }
  }
}
```

Read the method as the doorkeeper's routine, in four steps. Take the number from the slip, or stamp a new UUID if there is none or it looks wrong. Put it in the worker's pocket (the `MDC.put` line). Write it on the reply slip now, because once the rest of the branch has started answering it may be too late to add a header. Pass the slip on down the row, and whatever happens, wipe the pocket afterwards: that is what the try and finally are for.

Three details carry meaning; the rest of the file is the standard shape of a filter (the base class, `OncePerRequestFilter`, is Spring's helper that makes sure the filter runs once per request; it is lookup).

- **`@Component`** makes the filter a bean, and Spring Boot puts every filter bean into Tomcat's row for every request.
- **`@Order(Ordered.HIGHEST_PRECEDENCE)`** places it first in the row, in front of Spring Security's chain, so even a slip the guard refuses with a 401 gets a number and an echo.
- **`SAFE_ID`** exists because the number comes from outside and ends up in log files. Anything long, or containing spaces or line breaks, is replaced by a fresh UUID, so nobody can write fake lines into the day-book by sending a cleverly chosen header.

The pocket is printed by one line in the settings binder:

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (added at the end)
logging:
  pattern:
    # Boot inserts this fragment into its default console pattern, right after the thread name.
    # %X{requestId:-} prints the MDC entry CorrelationIdFilter sets, or nothing outside a request (startup lines).
    correlation: "[%X{requestId:-}] "
```

The property is Spring Boot's own ("Appender pattern for log correlation", in Boot's property list). Inside the quotes, `%X{requestId}` means "the MDC entry called requestId", and the colon-dash after the name means "or nothing if there is none". That is why start-up lines show empty brackets and the transfer's lines show the number.

:::worked Three slips at the door
We sent three requests to the running server. What did each get back?

**Solution.**

| Request | Header sent | Status | `X-Request-Id` on the reply |
|---|---|---|---|
| `GET /api/accounts`, no token | `no-token-1` | `401` | `no-token-1` |
| `POST /api/transfers`, no token | `bad id with spaces` | `401` | `1854e8a6-c073-4901-854f-ca05aabee5e9` |
| `POST /api/transfers`, 40.00 | `10a1b1b8-…` | `201` | `10a1b1b8-…` |

Row 1 shows the order: the guard refused the slip, and the number was already on the reply. Row 2 shows `SAFE_ID` replacing a number with spaces in it.
:::

:::yourturn Predict the 422's log
Case (a) of "Three failures" sent 500.00 with `X-Request-Id: too-much-1` and got a 422 carrying that number. How many lines containing `too-much-1` were in Spring's log, and how many in the office's?
---
None in either, which is what we found. The number is printed only on lines that are written. `ReferenceGenerator` writes its line when it hands out a cheque number, which happens after the account's check; the check threw first, the pencil work was rubbed out, no note was posted, and the messenger never went. The reply still carried `too-much-1`, so the browser's side can be matched. A team that wants every refused request in the log adds one line per request, which is what the office does in the last relay.
:::

## The messenger copies the number onto the office's form

The third relay is on the messenger's printed client from lesson 38. Its `RestClient`, Spring's tool for making HTTP calls, accepts an interceptor of its own, the outgoing twin of the counter's: a small function that sees each request before it is sent. Lesson 38's `NotificationsClientConfig` builds the client; this lesson adds the interceptor to it:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java (excerpt)
  @Bean
  ApiClient notificationsApiClient(RestClient.Builder builder, LedgerProperties properties) {
    RestClient restClient = builder.requestInterceptor(forwardRequestId()).build();
    return new ApiClient(restClient).setBasePath(properties.notifications().baseUrl());
  }

  /** Runs for every outgoing request of this client: copies the worker's correlation id onto it. */
  private static ClientHttpRequestInterceptor forwardRequestId() {
    return (request, body, execution) -> {
      String requestId = MDC.get(CorrelationIdFilter.MDC_KEY);   // read from THIS worker's pocket
      if (requestId != null) {
        request.getHeaders().set(CorrelationIdFilter.HEADER, requestId);
      }
      return execution.execute(request, body);
    };
  }
```

Neither the printed `NotificationsApi` nor the messenger's own code had to change, apart from one new log line in `TransferNotifier`, so that the number appears on a line that means something:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java (excerpt)
    String amount = Money.format(event.amount());
    log.info("Transfer {} committed: notifying accounts {} and {}", event.reference(), event.fromAccountId(), event.toAccountId());
```

**But why does it work at all?** `MDC.get` reads the current worker's pocket. It finds the number because of the fact lesson 38 found and this lesson's log showed again: the messenger runs on the same worker who carried the slip in. The relay depends on that fact and says nothing about it.

```diagram
{
  "figure": "44.8",
  "type": "compare",
  "width": 520,
  "caption": "The relay depends on the messenger running on the slip's own worker; handed to a different worker, the same code finds an empty pocket and forwards nothing.",
  "look": "Look at the right-hand side: nothing in Ledger's code changed, yet MDC.get returns null, because the worker changed.",
  "legend": [
    { "role": "backend", "label": "Spring" },
    { "role": "failure", "label": "id lost" },
    { "line": "dashed", "label": "not built in Ledger" }
  ],
  "left": { "title": "(a) Ledger: same worker", "spec": { "type": "boxes",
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

:::yourturn Send the messenger off on his own
Someone proposes putting `@Async` on the messenger's method, a Spring annotation that hands the method to a separate pool of workers, so the browser no longer waits for the office (Figure 44.5). Do not build it; reason it through. (a) What happens to the 201's timing? (b) What does the office log for the two notices? (c) What would restore the relay?
---
(a) The 201 is written as soon as the job has been handed to the pool, so the office no longer sits inside the browser's wait. (b) Lines with a fresh UUID each, stamped by the office itself: the pool worker's pocket is empty (Figure 44.8), so the interceptor sends no header, and the two notices no longer match the click. Logback's manual warns about exactly this: "a child thread does not automatically inherit a copy of the mapped diagnostic context of its parent". (c) Copy the pocket across when the job changes hands: read the whole map on the slip's worker and set it on the pool worker. Lesson 46 meets this for real, when a front desk sends several runners at once. (This answer is reasoning from the docs; the course did not build or run the @Async version.)
:::

## The office writes the number in its day-book

The last relay is in Express, and you know its shape from lesson 37: a middleware, a function every request passes through in the order the `app.use` lines are written. This one goes first:

```ts apps/notifications/src/middleware/correlation.ts
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

export const REQUEST_ID_HEADER = 'X-Request-Id';

/** Ids come from outside: accept only something short and plain, so nobody can inject text into our log lines. */
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/** Reads the caller's X-Request-Id or makes one up, echoes it, and logs one line per request when it is answered. */
export const correlation: RequestHandler = (req, res, next) => {
  const incoming = req.get(REQUEST_ID_HEADER);
  const requestId = incoming !== undefined && SAFE_ID.test(incoming) ? incoming : randomUUID();

  res.locals['requestId'] = requestId; // per-request scratch space for later middleware and handlers
  res.set(REQUEST_ID_HEADER, requestId);
  res.on('finish', () => {
    console.log(`[${requestId}] ${req.method} ${req.originalUrl} -> ${res.statusCode}`);
  });
  next(); // without next() the request would hang here forever
};
```

It does the same four things as Spring's filter, in JavaScript: take or stamp the number, echo it on the reply, write one day-book line when the reply has gone out (the `finish` event, so the line knows the final status), and pass the request on. Express's guide is plain about the last line: a middleware that does not answer the request "must call `next()` … Otherwise, the request will be left hanging."

Why no pocket here? Lesson 37 explained that Node runs all of the office's JavaScript on one thread, taking turns between requests, so a per-thread pocket would mix everyone's numbers. The number lives in the function's own variables instead, and in `res.locals` for any later code that wants it.

It is registered first in `createApp()`, before `express.json()`:

```ts apps/notifications/src/app.ts (excerpt)
  // First, so that EVERY response — including the 400s and 404s produced further down — carries the id.
  app.use(correlation);

  // Parses "Content-Type: application/json" bodies into req.body. Without it req.body is undefined.
  app.use(express.json());
```

What the office logged for Alice's click, on our spare port:

```terminal
notifications listening on http://localhost:3095
[10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] POST /notifications -> 201
[10a1b1b8-1bfb-42ca-b0cb-e9d3a014cabe] POST /notifications -> 201
```

The browser's number, `10a1b1b8-…`, now appears in the browser's Network tab, on two lines of Spring's log and on two lines of the office's.

:::yourturn Register it second
Suppose `app.use(correlation)` sat below `app.use(express.json())`. (a) Would the course's office specs still pass? (b) Which real request would then get an answer without a number? (c) Which check catches the move?
---
(a) Yes, all of them passed when the builder tried it: the spec's bad request sends `{}`, which `express.json()` parses fine, so the request still reaches the correlation middleware. (b) A body that is not valid JSON. `express.json()` reports an error, Express skips every ordinary middleware and jumps to the error handler, and the 400 goes out with no `X-Request-Id` and no log line. We sent `{"accountId": 1,` with `X-Request-Id: bad-json-1`: a 400 problem document without the header, and nothing in the log. (c) The lesson's shape check, which requires the correlation middleware before `express.json()`, because the order of `app.use` lines is the pipeline (lesson 37).
:::

## A header in the contract is documentation, not a parameter

Both contracts should say that the number exists, so that anyone reading the printed form knows about it. The obvious way is wrong, and the builder of this course tried it first. Declared as a request parameter of an operation (`in: header`), `X-Request-Id` became an argument of every printed method for that operation, in every language: the messenger's Java client became `createNotification(NewNotification newNotification, String xRequestId)`, the Spring server interface gained a matching parameter, and the Angular request object gained `xRequestId?: string`. Declared on `POST /api/transfers` it would also change the method `TransferController` implements, so the clerk would have to sign a new checklist for something no clerk ever looks at.

The number is handled by the doorkeeper, the stamp and the middleware, for every request, so the contracts document it as a reusable **response header** instead:

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt: new, at the top of components)
components:
  headers:
    RequestId:
      description: |
        The correlation id of this request: the X-Request-Id the caller sent, or a UUID the server generated when
        there was none. The server logs it on every line it writes for the request and forwards it to the
        notifications service. It is deliberately NOT declared as a request parameter of each operation: it is
        handled by a filter for every endpoint, and a declared parameter would add an argument to every generated method.
      schema:
        type: string
        example: 7b1c6f0e-2d0a-4c51-9a5e-3f1d2c4b5a69
```

and points at it from the responses of the walk's operations:

```yaml libs/api-contract/openapi/ledger-api.yaml (excerpt: the 201 of POST /api/transfers)
        '201':
          description: The completed transfer
          headers:
            X-Request-Id:
              $ref: '#/components/headers/RequestId'
```

`$ref` is lesson 23's "write a shape once, point at it from everywhere". The office's contract gets the same `components.headers.RequestId` (with its own description) and the same `headers:` block on two responses: the `201` of `POST /notifications` and the `200` of `GET /notifications`. A response header changes no printed method, so nothing has to be regenerated by hand.

:::trap A header in the contract is not free
A declared request parameter becomes an argument of the printed methods in every language, and every caller must pass it. A value that every request carries belongs in an interceptor, filter or middleware; the contract documents it as a response header. When an assistant "adds the header to the contract", check which of the two it did.
:::

:::tryit Follow one click through three day-books
Start the three buildings in three terminals: `npx nx serve notifications`, `npx nx serve ledger-api`, `npx nx serve ledger-web`. Log in as alice and send 40.00 from account 1 to account 2.

**Predict first.** How many times will the transfer's number appear in Spring's log, and in the office's? Will the notice tray's request on Alice's account page share it?

**Where to look.** Developer tools → Network → the `transfers` row → Request Headers and Response Headers: the same `x-request-id`. Copy it and search both terminals: two Spring lines (`ReferenceGenerator`, `TransferNotifier`) and two office lines. The `notifications?accountId=1` row has a different number: a different request.
:::

## Locate the layer

This is the skill the whole map was for. When something goes wrong, the first question is never "what is the bug?" but "which stage of the walk is at fault?", because that tells you which program's log to open, which file to read, and what to ask an assistant. The tools are Figure 44.6 (which stage answers what when it fails), the Network tab (status, who answered, the docket number), and now the docket number itself.

Three habits make it quick:

- **Did the slip leave the counter, and who answered it?** The Network tab says whether a request was sent, its status, and its body. A plain-text 502 came from the forwarding desk; a problem document came from a server; HTML where JSON was expected came from the desk's fall-through.
- **Before or after the ink?** A 4xx means the bank refused before the commit and nothing moved. A 201 with a missing side effect means the failure is after the commit, in the messenger or the office.
- **Search by the docket number.** Copy `x-request-id` from the reply and search both server logs. Where the number stops appearing is where the slip stopped.

:::worked Where did Bob's notice go?
Alice sent 40.00 at about 14:03 and got her receipt. Bob says his tray shows nothing. Locate the stage.

**Solution.** Walk Figure 44.6 from the top and ask each stage one question.

| Question | What we found | Conclusion |
|---|---|---|
| Did the transfer commit? | Alice saw a 201 with a reference; Bob's balance went up | stages 1 to 13 worked |
| Did the messenger go? | Spring's log has the `Transfer … committed` line with Alice's docket number | stage 14 started |
| Did the office file it? | the office's log has two `POST /notifications -> 201` lines with the same number | stage 15 worked |
| Did Bob's tray ask? | Bob's Network tab shows no `notifications` request since he opened the page | stage 18: he never pressed Refresh |

The notice was there all along; lesson 39's tray only pulls. Had the office's log had no lines with the number, the next look would have been Spring's log for a `WARN … could not be notified` line under the same number.
:::

:::yourturn Five symptoms, five stages
For each report, name the stage of the walk at fault and the first thing you would look at. (a) "Send money says my session expired." (b) "The tray says: Could not load notifications. Is the notifications service running on port 3001?" (c) "I pressed Send and got: Account 1 is short by 440.0000." (d) "The accounts page shows a parsing error mentioning `<!doctype html>`." (e) "My transfer went through but my own tray never shows it; Spring's log has a WARN for that reference."
---
(a) Stage 7, the guard, with stage 3 (the clip) as the suspect: the card is missing, expired or rejected. First look: the Network tab, status 401 on the request, and whether an `Authorization` header was sent. No server log helps here; the guard answers a 401 without writing a line, and nothing reached the clerk.

(b) Stage 18 and the desk: the tray's request failed. First look: the Network tab. A 502 in plain text means the desk could not reach port 3001, so the office is not running; Spring is not involved at all.

(c) Not a fault: stage 11, the account's own rule (lesson 12), refused a transfer larger than the balance, with a 422 and a rollback. If the user believes they had enough, look at the balance in the ledger book, not at the code.

(d) Stage 5, the forwarding desk: a request matched no proxy rule and the dev server answered with the app's own page (lesson 39's case (a)). First look: the request's path in the Network tab and `proxy.conf.json`, then restart the dev server.

(e) Stage 14 or 15, after the ink: the money moved and the messenger failed. Search for that line's docket number in the office's log. No lines: the office was down or unreachable when it happened. A `POST /notifications -> 400` line: the office refused the form, and its problem document says which field.
:::

:::yourturn Review what an assistant wrote
You ask an assistant to "make the correlation id reach the office". It changes three things: it adds `X-Request-Id` as a required request parameter of `POST /notifications` in the office's contract; it registers its Express middleware after `express.json()`; and in Spring it reads the header with `request.getHeader("X-Request-Id")` inside `TransferNotifier`. Which of the three would you send back, and why?
---
All three. (1) A request parameter in the contract adds an argument to every printed client and server method for that operation, in Java and TypeScript; the number belongs in plumbing, documented as a response header. (2) After `express.json()`, a request with a broken body is answered by the error handler before the middleware runs, so exactly the failures you most want to find carry no number. (3) `TransferNotifier` has no HTTP request in hand: it runs after the commit, called by Spring's event system, not by a controller. The worker's pocket (the MDC), filled by the filter and read by the client's interceptor, is how the number reaches it without changing any signature.
:::

## Your task

:::recipe Stamp, carry and print one docket number
Work in `practice/`, in the IDE tab's terminal, from the workspace root (the folder that holds `nx.json`). Paths below start there.

1. Start the lesson (Build tab → Start lesson). It adds `CorrelationIdFilterTest` and two new tests in `TransferNotificationTest` (Java), `apps/notifications/src/correlation.lesson-44.spec.ts` and `libs/web/data-access/src/lib/correlation-interceptor.lesson-44.spec.ts`. The Java tests compile and fail; the TypeScript specs fail on a missing file or a missing header.

2. The counter. Create `libs/web/data-access/src/lib/correlation-interceptor.ts` exactly as listed in "The counter stamps the number". In `libs/web/data-access/src/index.ts`, add the line `export * from './lib/correlation-interceptor';` next to the other exports. In `apps/ledger-web/src/app/app.config.ts`, change the import from `@ledger/web/data-access` to `import { authInterceptor, correlationInterceptor } from '@ledger/web/data-access';` and the interceptor list to `withInterceptors([correlationInterceptor, authInterceptor])`.

3. Spring, the way in. Create `apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/CorrelationIdFilter.java` exactly as listed in "Spring keeps the number in the worker's pocket". Add the `logging:` block from the same section at the end of `apps/ledger-api/ledger-app/src/main/resources/application.yaml` (at the left margin, not inside `ledger:`).

4. Spring, the way out. In `apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java`, replace the body of `notificationsApiClient` and add the `forwardRequestId` method, both as listed in "The messenger copies the number". Add these imports at the top:

   ```java
   import dev.ledger.web.CorrelationIdFilter;
   import org.slf4j.MDC;
   import org.springframework.http.client.ClientHttpRequestInterceptor;
   ```

   In `TransferNotifier.java`, add the `log.info(…)` line from the same section as the second line of `onTransferCompleted`, directly after the `String amount = …` line.

5. The office. Create `apps/notifications/src/middleware/correlation.ts` exactly as listed in "The office writes the number in its day-book". In `apps/notifications/src/app.ts`, add `import { correlation } from './middleware/correlation.ts';` with the other imports, and the line `app.use(correlation);` directly before `app.use(express.json());`.

6. The contracts. In `libs/api-contract/openapi/ledger-api.yaml`, add the `headers:` block with `RequestId` as the first entry under `components:` (before `securitySchemes:`), and add the three-line `headers:` block (with `X-Request-Id` and its `$ref`) to the `'201'` response of `POST /api/transfers`, between its `description` and `content`, both as listed in the last section. In `libs/notifications-contract/openapi/notifications-api.yaml`, do the same: `components.headers.RequestId` first under `components:` (you may reuse the description), and the `headers:` block on the `'201'` response of `POST /notifications` and the `'200'` response of `GET /notifications`. Never add it under `parameters:`.

7. Run the three test suites: `npx nx run-many -t test --exclude=ledger-api --output-style=static` (the web projects and the office), then, in `apps/ledger-api`, `./mvnw -q -B test -Dgroups=lesson-44,lesson-38`, which runs only the server tests tagged for lessons 44 and 38, quietly (expect them all to pass).

8. Press **Check my work** (or, from the course folder, `npm run check -- 44`). The checks run the Java tests for lessons 44 and 38, the office's and the counter's specs, and a shape check that reads the interceptor registration, the filter, the client interceptor, the log pattern, the middleware's position and both contracts.
:::

## Takeaways

1. One click is a chain of requests through eighteen stages and three programs, and every stage is a piece you built in an earlier lesson; at every border the same data is re-printed as a different type, and the contracts are what keep those types in agreement.
2. Alice waits for every synchronous stage, including the messenger that runs after the commit on the slip's own worker; failures before the commit roll everything back and show as 4xx, failures after it can only be logged.
3. A correlation id needs one reader and one writer in each program (an interceptor in Angular, a filter plus the worker's pocket and a client interceptor in Spring, a first middleware in Express); with it, locating the failing stage starts with copying one header and searching two logs.

## Suggested reading

- [Spring Framework — Filters](https://docs.spring.io/spring-framework/reference/web/webmvc/filters.html): where `OncePerRequestFilter` sits among Spring's web pieces.
- [Spring Boot — Servlets, Filters and Listeners as beans](https://docs.spring.io/spring-boot/reference/web/servlet.html): how a filter bean is registered and ordered.
- [Logback — MDC](https://logback.qos.ch/manual/mdc.html): the per-thread map and the warning about child threads behind Figure 44.8.
- [Spring Framework — Transaction-bound events](https://docs.spring.io/spring-framework/reference/data-access/transaction/event.html): the phases of `@TransactionalEventListener`, the messenger's timing.
- [Angular — Interceptors](https://angular.dev/guide/http/interceptors): ordering and `clone()`.
- [Express — Writing middleware](https://expressjs.com/en/guide/writing-middleware.html): `next()` and why load order is the pipeline.
- [MDN — Crypto.randomUUID()](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID): the secure-context condition.
- [W3C — Trace Context](https://www.w3.org/TR/trace-context/): the standard `traceparent` header that tracing libraries use instead of `X-Request-Id`.
