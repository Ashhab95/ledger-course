---
id: "50"
slug: "50-security-across-services"
title: "Security across services: token relay, and every microservice checks the token itself"
phase: 8
minutes: 120
format: 3
concepts:
  - { name: "Spring Security — Bearer Token Propagation", url: "https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/bearer-tokens.html" }
  - { name: "Spring Security — OAuth 2.0 Resource Server JWT", url: "https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html" }
  - { name: "Node.js — crypto (createHmac, timingSafeEqual)", url: "https://nodejs.org/docs/latest-v24.x/api/crypto.html" }
  - { name: "RFC 7519 — JSON Web Token (registered claims)", url: "https://www.rfc-editor.org/rfc/rfc7519" }
  - { name: "RFC 8725 — JSON Web Token Best Current Practices", url: "https://datatracker.ietf.org/doc/html/rfc8725" }
files:
  - "libs/notifications-contract/openapi/notifications-api.yaml"
  - "libs/rates-contract/openapi/rates-api.yaml"
  - "apps/rates-service/pom.xml"
  - "apps/rates-service/src/main/java/dev/rates/RatesSecurityConfig.java"
  - "apps/rates-service/src/main/resources/application.yaml"
  - "apps/notifications/src/middleware/auth.ts"
  - "apps/notifications/src/app.ts"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java"
  - "libs/web/feature-accounts/src/lib/notifications-panel.ts"
  - "libs/web/feature-accounts/src/lib/notifications-panel.html"
prereqs: ["49", "48", "43", "42", "41", "40", "34", "32"]
figures: 7
deferred: []
---

After lesson 49, Alice's account page shows her balance in three other currencies and her recent activity, and it gets all of it from one request to Ledger's server. Behind that request the server has become a front desk: it sends one runner to the rates office on window 8081 and another to the notifications office across the street on window 3001, and hands Alice one combined reply. Only the front desk checks her card. The two offices answer anyone who reaches their windows, and lesson 45's `/notify` door lets anyone read anyone's notices. This lesson gives every office its own guard. The front desk passes Alice's card along with each runner, each office checks the card's stamp itself, and at the end you can look at a refusal and say which of the three programs wrote it.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "security",
  "builtThrough": "50",
  "figure": "50.1",
  "caption": "The guard of lessons 31 to 34 is the box this lesson copies: after it, the same check on Alice's card runs in every program that serves her, not only in Ledger's server.",
  "look": "Look at the two boxes on the right, the notifications service and the rates service of lesson 48: their arrows come straight from the service, with no security box in front of either. Those two missing guards are what this lesson adds."
}
```

Figure 50.1 is the click path with the guard in crimson. Everything you built for the guard still holds: the card is a JWT issued at login (lesson 32), the counter clips it to every slip (lesson 33), and the officer compares the name on it with the account's owner (lesson 34). What is new is that a request no longer ends inside one program, so the question "who is asking?" has to be answered again at every program the request reaches.

Several earlier lessons parked a piece of this here. Lessons 40, 42 and 48 left an office without a guard; lessons 34, 41, 43 and 49 sent runners across without Alice's card; lesson 45 opened the `/notify` door to anyone; lesson 42 left the statement download without a card. This lesson picks up each of them.

## Open windows across the street

Start with what lesson 48 left. Its Try it asked the rates office for a table with no card at all, and got one:

```terminal
$ curl -si "localhost:8081/rates?base=CAD"
HTTP/1.1 200
{"base":"CAD","asOf":"2026-12-01T00:00:00Z","rates":[{"currency":"EUR","rate":"0.6700"},…]}
```

Exchange rates are not secret, so that answer looks harmless. The notifications office is a different matter. Lesson 40 said it plainly when it built the office: anyone who can reach port 3001 can read any account's notices, because the office has no guard. Ask it for account 1 and it lists Alice's transfers to whoever asked.

**But why does it matter, if only the front desk calls the offices?** Because nothing makes that true. On your machine any program can open a connection to 3001. On a company network the offices sit on machines that many other programs can reach, and "only our own server calls this" is a belief, not a rule anything enforces. Security people call the line between "checked" and "not checked" a **trust boundary**. Until now Ledger's trust boundary ran around the front desk. Everything behind it was trusted, including two programs the front desk does not control.

```diagram
{
  "figure": "50.2",
  "type": "boxes",
  "width": 500,
  "caption": "After lesson 49 only the front desk checks Alice's card; the offices behind it answer anyone who reaches their windows, with or without a card.",
  "look": "Look at the crimson arrow: a request that never passed the front desk's guard reaches the notifications office directly and gets Alice's notices. Nothing in the office can tell it apart from the front desk's runner.",
  "legend": [
    { "role": "frontend", "label": "Alice's browser" },
    { "role": "backend", "label": "Ledger's programs" },
    { "role": "failure", "label": "a caller nobody checked" }
  ],
  "nodes": [
    { "id": "alice", "label": "Alice's browser", "sub": "has her card", "role": "frontend", "x": 0, "y": 0, "w": 110, "h": 44 },
    { "id": "desk", "label": "Front desk :8080", "sub": "guard checks card", "role": "backend", "x": 175, "y": 0, "w": 130, "h": 44 },
    { "id": "rates", "label": "Rates :8081", "sub": "no guard", "role": "backend", "x": 390, "y": 0, "w": 110, "h": 44 },
    { "id": "office", "label": "Notifications :3001", "sub": "no guard", "role": "backend", "x": 360, "y": 120, "w": 140, "h": 44 },
    { "id": "anyone", "label": "any program", "sub": "no card", "role": "failure", "x": 0, "y": 120, "w": 125, "h": 44 }
  ],
  "edges": [
    { "from": "alice", "to": "desk", "label": "card" },
    { "from": "desk", "to": "rates", "label": "no card" },
    { "from": "desk", "to": "office", "label": "no card" },
    { "from": "anyone", "to": "office", "label": "?accountId=1", "mono": true, "style": "accent" }
  ]
}
```

The `/notify` door makes the same hole visible from the browser side. Lesson 45 built it so that the packaged jar could pass `/notify/...` requests on to the office, and it permitted those requests without a card because the office itself had none. Its text promised that "who may read whose notifications" would be answered here.

## Three ways an office could know who is asking

There are three honest answers to "how does the office know who is calling?", and real systems use all three.

**The office could trust the network.** Put the offices on machines that only the front desk can reach, and every request that arrives must have come through the front desk. This is common in production and it is a good second layer. As the only layer it is fragile: one misconfigured firewall rule, or one other program on the same network, and the office is open again, with nothing inside it noticing.

**The office could have its own customer list.** Alice would need a password at each office, and the front desk would have to keep her passwords to log in on her behalf: lesson 32's argument against handing passwords around, three times over.

**The front desk could pass Alice's card along.** Alice already holds a card stamped by the bank, and lesson 32 showed that a guard checks a card by recomputing its stamp, without phoning anyone. So the front desk clips Alice's own card to every runner's slip, and every office posts its own guard at its own door who checks the stamp exactly the way the front desk's guard does. That is the picture for the rest of this lesson, and it is what Ledger builds.

Passing the caller's token on to the next service is called **token relay**. Spring Security's documentation calls it bearer token propagation; it is the same thing. Each office that checks the relayed card becomes a **resource server**, lesson 32's word for "an API that accepts bearer tokens and checks them". The word belongs to OAuth, not to Spring, so an Express program can be a resource server too.

```diagram
{
  "figure": "50.3",
  "type": "sequence",
  "width": 520,
  "caption": "With token relay, Alice's one card travels with every runner, and each of the three programs checks its stamp for itself before doing anything.",
  "look": "Look at the three self-arrows: there are three independent checks of one card, and none of them asks another program whether the card is good.",
  "legend": [
    { "role": "frontend", "label": "browser" },
    { "role": "backend", "label": "Ledger's programs" },
    { "line": "dashed", "label": "the answer" }
  ],
  "actors": [
    { "id": "br", "label": "Browser", "role": "frontend" },
    { "id": "desk", "label": "Front desk", "sub": ":8080", "role": "backend" },
    { "id": "rates", "label": "Rates office", "sub": ":8081", "role": "backend" },
    { "id": "off", "label": "Notifications", "sub": ":3001", "role": "backend" }
  ],
  "messages": [
    { "from": "br", "to": "desk", "label": "overview + card", "step": 1 },
    { "from": "desk", "to": "desk", "label": "check stamp", "step": 2 },
    { "from": "desk", "to": "rates", "label": "same card", "step": 3, "style": "accent" },
    { "from": "rates", "to": "rates", "label": "check stamp", "step": 4 },
    { "from": "desk", "to": "off", "label": "same card", "step": 5 },
    { "from": "off", "to": "off", "label": "check stamp", "step": 6 },
    { "from": "rates", "to": "desk", "label": "rates", "style": "dashed" },
    { "from": "off", "to": "desk", "label": "notices", "style": "dashed" },
    { "from": "desk", "to": "br", "label": "one reply", "style": "dashed" }
  ]
}
```

The relay has one large advantage over the other two answers: each office now knows *who* the request is for. The notifications office sees `sub: alice` and Alice's roles, so it can apply rules about the person, and its log can say whose request it served. It also has a limit, which gets its own section below: the card says who Alice is, not which accounts are hers.

:::keyidea One login, the same card checked at every door
The browser proves who Alice is once, at login, and gets a stamped card. Every program that serves her checks that card's stamp itself; the front desk passes the card on with each runner rather than vouching for her. No office trusts a request because of where it came from, only because of what it carries.
:::

## What every guard must share to trust the card

A guard can check a stamp only if it knows how the stamp was made. Lesson 32 put all of that knowledge into one program. With three guards it has to exist three times, and it helps to list exactly what "the same knowledge" means.

| What the guards must agree on | Why | Where it lives |
|---|---|---|
| The secret the stamp is made with | HS256 recomputes the stamp from the secret; a different secret means "Invalid signature" | `ledger.security.jwt-secret` in Ledger; `rates.security.jwt-secret` in the rates office; the `JWT_SECRET` variable in the notifications office |
| The stamping method, fixed to HS256 | a guard must never let the card choose how it is checked (the Express section shows why) | written in each guard's code |
| The issuer's name, `ledger` | a card is accepted only if the bank issued it | written in each guard's code |
| The claim names: `sub`, `roles`, `exp` | each guard reads the name, the roles and the expiry from the same fields | the card's payload, as lesson 32's worked example decoded it |
| Roughly the same time on every clock | `exp` is compared with each machine's own clock | the operating system |

All three programs default to the same development secret, the one lesson 32 printed from `application.yaml`. For the packaged app, lesson 45 moved Ledger's real secret into an environment variable; now three programs must each receive the same value, one variable each (`LEDGER_SECURITY_JWT_SECRET`, `RATES_SECURITY_JWT_SECRET`, `JWT_SECRET`). The exact property syntax is lookup; what you must own is that the three values have to be equal, and what happens when they are not, which the debugging section shows with real output.

### The issuer check

Lesson 32 parked two things for this lesson. The first is checking the `iss` claim. RFC 7519 defines it in one sentence: "The "iss" (issuer) claim identifies the principal that issued the JWT." Lesson 32's worked example signed a card for `mallory`, issuer `somebody-else`, with Ledger's secret, and Ledger's guard accepted it, because its decoder checks only the signature and the expiry.

Be honest about what the issuer check buys while one secret is shared. Anyone who holds the secret can also write `"iss":"ledger"`, so the check does not stop a forger who has the key. It stops cards made by some other system that happens to use the same key (a test tool, a second environment configured carelessly), and it costs one comparison. It becomes essential in the arrangement described next, where several issuers can exist and the issuer's name decides which keys to check against. The two new guards check it; Ledger's own guard, built in lesson 32, still does not, and nothing in this lesson's checks requires it to.

### Why a shared secret, and what public-key signing would change

The second parked item is signing with a private key. The shared secret has one property that matters now that three programs hold it: **whoever can check a card can also make one**. With HS256 the checking computation and the stamping computation are the same HMAC with the same secret. So the rates office, which only ever needs to check cards, holds everything needed to mint a card for any user with any roles. A leak from any of the three programs is a leak of the bank's stamp.

Public-key signing separates the two jobs. Picture the bank keeping the one stamp locked in head office, and sending every guard a printed specimen of its imprint: a guard can compare a card's imprint with the specimen and see that it matches, but the specimen cannot stamp anything. In software, the issuer signs with a **private key** that never leaves it, and every guard verifies with the matching **public key**, which can be handed to anyone. The algorithms have names like RS256 and ES256 instead of HS256.

```diagram
{
  "figure": "50.4",
  "type": "compare",
  "width": 520,
  "caption": "With one shared secret every program that checks cards could also make them; with a private key only the issuer can sign, and the offices hold keys that can only verify.",
  "look": "Look at the crimson box on each side. On the left it is copied into every program; on the right it exists once, and what the offices receive is something else.",
  "legend": [
    { "role": "backend", "label": "Ledger's programs" },
    { "role": "infra", "label": "key material" }
  ],
  "left": { "title": "(a) one shared secret (Ledger)", "spec": { "type": "boxes", "nodes": [
    { "id": "k", "label": "the secret", "sub": "signs and checks", "role": "infra", "accent": true, "x": 55, "y": 0, "w": 130, "h": 44 },
    { "id": "d", "label": "Desk", "role": "backend", "x": 0, "y": 120, "w": 70, "h": 40 },
    { "id": "r", "label": "Rates", "role": "backend", "x": 85, "y": 120, "w": 70, "h": 40 },
    { "id": "o", "label": "Office", "role": "backend", "x": 170, "y": 120, "w": 70, "h": 40 } ],
    "edges": [ { "from": "k", "to": "d", "label": "copy" }, { "from": "k", "to": "r", "label": "copy" }, { "from": "k", "to": "o", "label": "copy" } ] } },
  "right": { "title": "(b) private key, public keys", "spec": { "type": "boxes", "nodes": [
    { "id": "k", "label": "private key", "sub": "issuer only: signs", "role": "infra", "accent": true, "x": 55, "y": 0, "w": 130, "h": 44 },
    { "id": "d", "label": "Desk", "role": "backend", "x": 0, "y": 120, "w": 70, "h": 40 },
    { "id": "r", "label": "Rates", "role": "backend", "x": 85, "y": 120, "w": 70, "h": 40 },
    { "id": "o", "label": "Office", "role": "backend", "x": 170, "y": 120, "w": 70, "h": 40 } ],
    "edges": [ { "from": "k", "to": "d", "label": "public" }, { "from": "k", "to": "r", "label": "public" }, { "from": "k", "to": "o", "label": "public" } ] } },
  "verdict": "Shared secret: one string, three copies, three places to leak. Key pair: one secret, any number of verifiers."
}
```

What would change in Ledger, concept only:

- **Who issues cards.** Usually a separate program, an **authorization server** (Keycloak, Auth0, Okta and the like), takes over login. Ledger's front desk becomes one more resource server.
- **How guards get the public keys.** The authorization server publishes them at an address, as a JSON document called a JWK Set. Spring Security's documentation describes the resource server validating each card's "signature against a public key obtained from the `jwks_url` endpoint during startup or on first request". The configuration names that address instead of a secret.
- **What the offices hold.** Nothing secret. Losing the rates office's configuration leaks nothing that can make a card.
- **What it costs.** One more program to run, and keys to rotate, which is why this course keeps the shared secret: three programs on one machine, one string, and the whole mechanism visible.

For this lesson the shared secret is a teaching simplification, and the code says so in its comments. Treat it as one in any design you review.

## The front desk clips the card to every runner

Now the relay itself, in the front desk. Where should "attach Alice's card" live? Lesson 43 answered the same question for the correlation id: the front desk makes all its outgoing calls through one `RestClient`, Spring's tool for HTTP calls, and that client has an interceptor that copies the id from the worker's pocket onto every request. Alice's card goes on the same client, as a second interceptor:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java (excerpt)
  @Bean
  RestClient downstreamRestClient(RestClient.Builder builder) {
    return builder.requestInterceptor(forwardRequestId()).requestInterceptor(relayBearerToken()).build();
  }

  private static ClientHttpRequestInterceptor relayBearerToken() {
    return (request, body, execution) -> {
      Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
      if (authentication instanceof JwtAuthenticationToken jwt && !request.getHeaders().containsHeader(HttpHeaders.AUTHORIZATION)) {
        request.getHeaders().setBearerAuth(jwt.getToken().getTokenValue());   // the card Alice sent, unchanged
      }
      return execution.execute(request, body);
    };
  }
```

Read the interceptor as the front desk's routine for every runner. Look at the note the guard pinned to this request (lesson 34's security context, read through `SecurityContextHolder`). If the note was made from a JWT, take the original card from it and clip it to the outgoing request as `Authorization: Bearer …`. If there is no note, or it was not made from a card, add nothing. Then send the request on.

Two details carry meaning. The front desk does not make a new card: it forwards the exact string Alice sent, so the office sees her expiry time and her roles, and a card that expires mid-request expires everywhere at once. And the `instanceof JwtAuthenticationToken` test is what keeps the earlier tests working: tests that use `@WithMockUser` (lessons 41, 43, 49) have a note that is not a card, so nothing is attached and the fake downstream servers do not care.

**Why one interceptor and not one line at each call?** Because there are three callers and the next one is easy to forget. Every request the front desk sends downstream goes through `downstreamRestClient`:

| Caller | Built in | What it asks the office | Runs on |
|---|---|---|---|
| `AccountOverviewService` | 49 | rates and recent activity for the overview | two worker threads from a pool |
| `TransferNotifier` | 41 | "a transfer happened", twice, after the commit | the request's own thread |
| `NotifyGatewayController` | 45 | whatever the browser asked at `/notify/...` | the request's own thread |

The generated Java clients would also let you set a token per client (the generated `ApiClient` gained a place for one when the contracts declared bearer security). Ledger does not use it, because the gateway does not go through a generated client at all, and the interceptor covers all three callers in one place.

The table's last column is where the first bug hides.

## The note belongs to the worker

Lesson 43 found that the correlation id lives in the worker's pocket, the MDC, which belongs to one thread. The guard's note is kept the same way. Spring Security's `SecurityContextHolder` holds the note per thread by default, so code running on the request's own worker finds it, and code running on any other worker finds nothing.

Lesson 49's overview asks its two offices at the same time by handing each call to a worker from a pool, and it already carries the correlation id across in `guarded(...)`. If the note is not carried across too, the interceptor on the pool's worker finds no note and sends no card. We tried exactly that.

:::worked Forget to carry the note
In the finished code we commented out the one line that sets the note on the pool's worker, started the three programs, logged in as Alice and asked for her overview with `X-Request-Id: lost-card-1`. What came back, and what did each program log?

**Solution.** The reply, the front desk's log, and each office's one line per request (dates cut):

```terminal
{"account":{"id":1,"ownerName":"Alice","balance":"100.00","openedAt":"2026-01-05T09:00:00Z"},"unavailable":["RATES","NOTIFICATIONS"]}

WARN … [task-1] [lost-card-1] d.l.overview.AccountOverviewService : Overview without rates: 401 Unauthorized: [no body]
WARN … [task-2] [lost-card-1] d.l.overview.AccountOverviewService : Overview without notifications: 401 Unauthorized: "{"type":"https://ledger.dev/problems/unauthorized",…,"detail":"A bearer token is requ…
rates:          [lost-card-1] dev.rates.RequestIdFilter : GET /rates?base=CAD -> 401
notifications:  [lost-card-1] GET /notifications?accountId=1 -> 401
```

| Step | Where | What happened |
|---|---|---|
| 1 | request thread | the guard accepted Alice's card and pinned the note |
| 2 | `task-1`, `task-2` | the two calls ran on pool workers; their notes were empty |
| 3 | interceptor | no note, so no `Authorization` header |
| 4 | both offices | "no card": 401 |
| 5 | `guarded(...)` | each failure became "no answer" plus a WARN line (lesson 49's policy) |
| 6 | browser | `200`, with both parts missing and both offices named in `unavailable` |

Look at row 6: Alice gets no error at all, only a thinner page. Then we started the same broken code with `--ledger.overview.parallel=false`, which makes the two calls one after the other on the request's own thread: the overview came back complete. The bug exists only in the parallel mode, which is the default.
:::

The fix is the same three moves lesson 49 made for the correlation id: read the note on the request thread, put it on the pool's worker before the call, and put the worker's own note back afterwards, because pool workers are reused for other people's requests.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java (the method, after the change)
  private <T> Supplier<Optional<T>> guarded(String service, Supplier<T> call) {
    String requestId = MDC.get(CorrelationIdFilter.MDC_KEY); // read here, on the request thread
    SecurityContext caller = SecurityContextHolder.getContext(); // …and so is "who is asking" (the token to relay, lesson 50)
    return () -> {
      String previous = MDC.get(CorrelationIdFilter.MDC_KEY);
      SecurityContext previousContext = SecurityContextHolder.getContext();
      if (requestId != null) {
        MDC.put(CorrelationIdFilter.MDC_KEY, requestId);
      }
      SecurityContextHolder.setContext(caller);
      try {
        return Optional.of(call.get());
      } catch (RuntimeException e) {
        log.warn("Overview without {}: {}", service, e.getMessage());
        return Optional.empty();
      } finally {
        SecurityContextHolder.setContext(previousContext);
        if (previous == null) {
          MDC.remove(CorrelationIdFilter.MDC_KEY);
        } else {
          MDC.put(CorrelationIdFilter.MDC_KEY, previous);
        }
      }
    };
  }
```

```diagram
{
  "figure": "50.5",
  "type": "compare",
  "width": 520,
  "caption": "The relay reads the guard's note from the current worker; on a pool worker the note must be put there first, or the same code finds nothing and sends no card.",
  "look": "Look at the right-hand side: the interceptor's code is identical, and only the worker changed. That is why the bug appeared with parallel calls and vanished with sequential ones.",
  "legend": [
    { "role": "backend", "label": "Spring" },
    { "role": "failure", "label": "card lost" },
    { "line": "dashed", "label": "the broken version" }
  ],
  "left": { "title": "(a) request worker, or note carried over", "spec": { "type": "boxes", "nodes": [
    { "id": "n", "label": "exec-4 note", "sub": "alice's card", "role": "backend", "mono": true, "x": 20, "y": 0, "w": 190, "h": 44 },
    { "id": "i", "label": "relayBearerToken", "role": "backend", "mono": true, "x": 20, "y": 120, "w": 190, "h": 40 } ],
    "edges": [ { "from": "i", "to": "n", "label": "reads → card" } ] } },
  "right": { "title": "(b) pool worker, nothing carried", "spec": { "type": "boxes", "nodes": [
    { "id": "n", "label": "task-1 note", "sub": "empty", "role": "failure", "mono": true, "dashed": true, "x": 20, "y": 0, "w": 190, "h": 44 },
    { "id": "i", "label": "relayBearerToken", "role": "backend", "mono": true, "dashed": true, "x": 20, "y": 120, "w": 190, "h": 40 } ],
    "edges": [ { "from": "i", "to": "n", "label": "reads → nothing", "style": "dashed" } ] } }
}
```

The other two callers need nothing. The notifier runs after the commit but on the request's own thread (lesson 41 chose a synchronous listener), so Alice's note is still there; the gateway runs inside the request. The given test `TokenRelayTest` checks all three: the overview's two calls, the notifier's two calls and the gateway's one call must each carry `Bearer <alice's token>`.

:::yourturn When there is no Alice
Lesson 43's Your turn imagined putting `@Async` on the notifier so that it runs on a separate pool. (a) After this lesson, what would the notifications office answer to the notifier's two requests? (b) What would Alice see? (c) Work with no user at all, such as a nightly job that sends statements, cannot relay anyone's card. What does such a caller need instead?
---
(a) `401` twice: the pool worker has no note, so the interceptor attaches no card. (b) Nothing different: her transfer still returns `201`, because the notifier logs and swallows failures (lesson 41). The notices are silently missing, and the front desk's log shows two WARN lines with `401 Unauthorized`. (c) A card of its own. In OAuth this is the client credentials grant: the calling program logs in to the authorization server as itself and receives a token whose subject is the program, usually with scopes rather than user roles. The office then applies rules for programs, not people. Ledger does not build this; it is the standard answer when no user is on the thread.
:::

## A Spring office's guard: the rates service as a resource server

The rates office is a Spring Boot program, so its guard is lesson 32's guard built a second time. It needs the same starter Ledger uses, `spring-boot-starter-security-oauth2-resource-server`, and one configuration class:

```java apps/rates-service/src/main/java/dev/rates/RatesSecurityConfig.java (excerpt)
  @Bean
  SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    http
        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(authorize -> authorize.anyRequest().hasAnyRole("USER", "ADMIN"))
        .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(rolesFromToken())));
    return http.build();
  }

  @Bean
  JwtDecoder jwtDecoder(@Value("${rates.security.jwt-secret}") String secret) {
    …                                                    // the key from the secret, refused if under 32 bytes
    NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
    decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<Jwt>(JwtValidators.createDefaultWithIssuer("ledger")));
    return decoder;
  }
```

Most of it you have read before; the whole class is in the task, to paste. Read it for three decisions:

- **Every request needs a role.** The `hasAnyRole("USER", "ADMIN")` rule leaves no public address in this office: no card is a 401, and a genuine card with neither role is a 403. The converter at the end is lesson 34's: it reads the `roles` claim the way Spring expects roles.
- **The decoder checks the stamp with the shared secret and HS256**, the same construction as Ledger's `JwtConfig`, and it refuses to start with a secret shorter than 32 bytes, as Ledger's does.
- **The issuer is checked.** The `createDefaultWithIssuer("ledger")` line keeps the default checks (the expiry, with lesson 32's 60 seconds of clock skew) and adds one: `iss` must be `ledger`. Spring Security's reference documentation uses the same call.

**Why write it again instead of sharing Ledger's class?** Lesson 48 built the rates service by that rule, and its own copy of the correlation-id filter says so in a comment: the services share contracts and, now, a secret, but not code. The rates service depends on nothing of Ledger's, so it cannot even import Ledger's classes, and the lesson's check makes sure it does not. A shared security library would tie the two builds together, so that a change for one forces a rebuild and redeploy of the other, which is what splitting them was meant to avoid.

The real answers from our run, calling the rates office directly (the first two rows from this lesson's run, the rest from the answer key's notes; port numbers written as the defaults):

```terminal
no token  → HTTP/1.1 401   WWW-Authenticate: Bearer resource_metadata="http://localhost:8081/.well-known/oauth-protected-resource"
alice     → HTTP/1.1 200   {"base":"CAD","asOf":"2026-12-01T00:00:00Z","rates":[…]}
forged    → HTTP/1.1 401   WWW-Authenticate: Bearer error="invalid_token", error_description="… Signed JWT rejected: Invalid signature", …
no role   → HTTP/1.1 403   WWW-Authenticate: Bearer error="insufficient_scope", error_description="The request requires higher privileges than provided by the access token.", …
```

Notice the first row's challenge: it names the office's own address, `localhost:8081`. Ledger's front desk names `localhost:8080` in the same place. That small difference turns out to be useful when you are working out which program refused.

:::trap Declaring security in the contract is not enforcing it
Both offices' contracts now declare the card the way lesson 32's contract did: a scheme named bearerAuth, required by every operation unless it opts out. Regenerate and look at what changed in the rates office's generated server interface: one line of Javadoc mentioning 401. No annotation, no parameter, no check. Without the configuration class above, the contract would still promise a padlock and the office would answer everyone. The contract tells people and generated clients what to send; only the guard decides who gets in, and only a test that sends bad cards proves the guard exists.
:::

## An office without Spring: checking the stamp by hand in Express

The notifications office runs on Node and Express (lesson 40), so it has no Spring Security to lean on. It does not need much. Lesson 32's worked example "Recompute the stamp" checked Alice's card in three lines of Node: split the card at the dots, compute the HMAC-SHA256 of the first two pieces with the secret, compare with the third. The office's guard is that worked example made strict, as one Express middleware, `requireUser`, in `apps/notifications/src/middleware/auth.ts`.

It runs its checks in a fixed order, and the order is the design:

| # | Check | On failure |
|---|---|---|
| 1 | an `Authorization: Bearer …` header is present | 401 "A bearer token is required." |
| 2 | the card has three pieces | 401 "The token is not a JWT." |
| 3 | the header piece says `alg` is `HS256` | 401 "Unsupported token algorithm." |
| 4 | the recomputed HMAC equals the third piece, compared in constant time | 401 "The token signature is not valid." |
| 5 | only now: decode the payload; `exp` is in the future | 401 "The token has expired." |
| 6 | `iss` is `ledger` and `sub` is a string | 401 "The token was not issued by Ledger." |
| 7 | `roles` contains `USER` or `ADMIN` | **403** "The token carries no role this service accepts." |

Then it keeps the caller's name and roles in the per-request scratch space lesson 43's correlation middleware used, and passes the request on.

Three rows deserve the "But why?".

**Row 3: why must the office fix the algorithm?** Because the header piece is written by whoever made the card, and the JWT standard allows a header that says the card has no stamp at all (`"alg": "none"`). RFC 8725, the best-practice rules for JWTs, describes the attack in one line: "The algorithm can be changed to "none" by an attacker, and some libraries would trust this value and "validate" the JWT without checking any signature." The office knows that Ledger stamps with HS256, so it accepts nothing else; the given spec sends an unstamped card claiming the ADMIN role and expects 401.

**Row 4: why a special comparison?** An ordinary comparison (`===`) stops at the first character that differs, so it answers slightly sooner the earlier the difference is, and an attacker who can time many attempts could in principle learn a correct stamp one byte at a time. Node's `timingSafeEqual` takes the same time whatever the bytes are; its documentation calls it "suitable for comparing HMAC digests". It requires both inputs to have the same length, so the code compares lengths first. You need not recall its name; you need to recognise `===` on a signature as a defect when an assistant writes it.

**Row 5: why read the payload only after the stamp?** Because before the stamp is checked, the payload is an unverified claim from a stranger. Reading `exp` or `roles` first and acting on them would be trusting what anyone can write.

Here is the heart of the function; the whole file, with the small helpers that write the 401 and 403 replies, is in the task:

```ts apps/notifications/src/middleware/auth.ts (excerpt)
export function requireUser(secret: string = process.env['JWT_SECRET'] ?? DEV_SECRET): RequestHandler {
  return (req, res, next) => {
    // … checks 1 and 2: a Bearer header, three pieces …
    const [encodedHeader, encodedPayload, signature] = parts as [string, string, string];
    // … check 3: decode(encodedHeader).alg must be 'HS256' …
    const expected = createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      unauthorized(res, 'The token signature is not valid.');
      return;
    }
    payload = decode(encodedPayload) as typeof payload; // only read AFTER the signature has been checked
    // … checks 5 to 7: exp, iss and sub, roles (403) …
    res.locals['caller'] = caller;
    next();
  };
}
```

**Why no JWT library?** Checking one fixed algorithm with a shared secret is one HMAC and a few comparisons, and writing it once shows that a JWT has no magic in it; the lesson's check refuses a JWT library so that you do write it. A real service would normally use a well-tested library, configured to accept HS256 only and to check the issuer, because the rules above are exactly the ones such libraries learned the hard way.

### Where the guard stands is the rule

Lesson 40 said that the order of the `app.use` lines is the request pipeline, and lesson 43 relied on it to put the correlation id first. Here the position decides who may enter which room. The guard is registered after `/health` and before the two routers:

```ts apps/notifications/src/app.ts (excerpt)
  app.get('/health', (_req, res) => {
    const health: Health = { status: 'UP', notifications: store.size };
    res.json(health);
  });

  // Everything registered BELOW this line needs a valid Ledger token (lesson 50). /health, above, stays open.
  app.use(requireUser());

  // A Router is a mini-application: its paths are relative to the mount point.
  app.use('/notifications', notificationsRouter(store));
  app.use('/statements', statementsRouter(store));
```

```diagram
{
  "figure": "50.6",
  "type": "stack",
  "width": 480,
  "caption": "A request walks the office's middleware from the top, and the guard's position in the list decides which routes need a card.",
  "look": "Look at the line just above the crimson guard: /health is answered before the guard is reached, which is why a liveness probe works without a card, and why the correlation id is on every 401.",
  "legend": [
    { "role": "backend", "label": "middleware, in registration order" }
  ],
  "layers": [
    { "id": "corr", "label": "correlation", "sub": "number every request (lesson 43)", "role": "backend", "mono": true },
    { "id": "json", "label": "express.json()", "sub": "parse the body", "role": "backend", "mono": true },
    { "id": "health", "label": "GET /health", "sub": "answered here: open", "role": "backend", "mono": true },
    { "id": "guard", "label": "requireUser()", "sub": "401 or 403 stops here", "role": "backend", "mono": true, "accent": true },
    { "id": "routes", "label": "/notifications, /statements", "sub": "only with a valid card", "role": "backend", "mono": true },
    { "id": "err", "label": "notFound, errorHandler", "sub": "whatever is left", "role": "backend", "mono": true }
  ]
}
```

A liveness probe, the program a hosting platform uses to ask "is this process up?", has no user and must not need one. That is why `/health` stays above the guard, and why its operation in the contract says `security: []`.

:::yourturn Spot the mistake an assistant might make
Asked to "add JWT checking to the Express service", an assistant produces a middleware that (1) decodes the payload and rejects the card if `exp` has passed, (2) then checks `payload.roles`, (3) then computes `createHmac(header.alg === 'HS512' ? 'sha512' : 'sha256', secret)` over the first two pieces and compares the result with the third piece using `===`, and is registered with `app.use(requireUser())` as the first line of `createApp()`. List every problem.
---
Four problems. First, the order: `exp` and `roles` are read and acted on before the stamp is checked, so the code trusts unverified claims (it happens to refuse in the end only if the signature check runs at all on every path, which is fragile). Second, the card chooses the algorithm: the header decides between SHA-512 and SHA-256, so the guard's behaviour is controlled by the caller; fix it to HS256 and refuse anything else, including `none`. Third, `===` on the signature instead of a constant-time comparison. Fourth, registering the guard first puts it above the correlation middleware and above `/health`: every 401 would leave without an `X-Request-Id` (the given spec checks that a 401 keeps its id), and the liveness probe would need a card. Register it after `/health` and before the routers.
:::

:::tryit With your assistant: review the office's guard
**Predict first.** Ask your assistant to explain `apps/notifications/src/middleware/auth.ts` after you have written it, and to name the check that would let a card with `"alg":"none"` through if it were removed. Before reading the answer, write down which row of the table above you think it should name.

**Where to look.** The answer should name row 3, the fixed algorithm, and also say that row 4 would still refuse such a card in this file, because an empty third piece cannot equal a 32-byte HMAC. That second point is the kind of detail an assistant either gets right or glosses over. Then ask it to list what the guard trusts after `next()`: the answer should be `sub` and `roles` from a verified payload, and nothing from the query string.
:::

## A valid card does not say which accounts are yours

Every office now knows who is asking. Does that settle who may read what? Consider Bob. He logs in, gets his own perfectly valid card, and sends it, not to the front desk, but straight to the notifications office, asking for account 1. From our run:

```terminal
$ curl -si "localhost:3001/notifications?accountId=1" -H "Authorization: Bearer $BOB"
HTTP/1.1 200 OK
[{"id":1,"accountId":1,"type":"TRANSFER_SENT","amount":"40.00","reference":"LDG-A426-1","message":"You sent 40.00 to account 2",…}]
```

The office's guard did its job: the stamp is genuine and Bob has the role `USER`. What the office cannot know is that account 1 is not Bob's. The card says **who** Bob is (`sub`, `roles`); which accounts belong to whom is in Ledger's database, in the `owner_user_id` column lesson 34 added, and only the front desk can read it. Authentication travelled with the card. Ownership did not.

So ownership is decided where the data is, before the runner leaves. The overview already did this in lesson 49 (it loads the account through lesson 34's `getAccount(id, username)` first, so Bob's request for account 1 is a 404 before either office hears of it). The `/notify` gateway gets the same rule in this lesson: before it forwards a request that names an account, it asks `AccountService` whether the account belongs to the caller.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java (excerpt)
  private void requireOwnAccount(String path, HttpServletRequest request) {
    Matcher statement = STATEMENT_PATH.matcher(path);
    String accountId = statement.matches() ? statement.group(1) : path.equals("/notifications") ? request.getParameter("accountId") : null;
    if (accountId != null && accountId.matches("\\d+")) {
      accounts.getAccount(Long.valueOf(accountId), currentUser.username()); // throws AccountNotFoundException → 404 problem
    }
  }
```

The method picks the account number out of the two kinds of address the gateway passes on, `/statements/1` and `/notifications?accountId=1`, and hands it to the same owner-scoped lookup every other read in Ledger uses. Someone else's account becomes lesson 34's 404, exactly as if it did not exist. The same Bob, through the front door:

```terminal
$ curl -si "localhost:8080/notify/notifications?accountId=1" -H "Authorization: Bearer $BOB"
HTTP/1.1 404
{"detail":"No account with id 1","instance":"/notify/notifications","status":404,"title":"Account not found","type":"https://ledger.dev/problems/account-not-found","accountId":1}
```

Finally, the rule lesson 45 wrote to let anyone through the `/notify` door comes out of the security configuration. Those requests then fall through to lesson 31's last rule, "any other request needs a known user", so no card at that door is a 401 before the gateway runs.

:::trap A valid card is not permission to every account
The office's 200 for Bob is not a bug in the office's guard; it is the limit of what a card can say. There are three ways to close it, each with a cost: make the office reachable only through the front desk (the usual production answer, a network rule outside the code); put the user's account numbers into the card (stale as soon as an account is opened, and the card lives an hour); or let the office ask Ledger on every request (a call back to the front desk for each notice). Ledger does none of them, so say so when you describe its security. Also true in development: lesson 42's dev-server proxy sends `/notify` straight to the office, not through the gateway, so the ownership check runs only in the packaged app, where the gateway is the door.
:::

## The browser's own trip across the street

One more request carries no card, and it is the browser's. Lesson 42's panel offers the month's statement as a plain link, `<a class="statement" [href]="statementUrl()" download>`. When Alice clicks a plain link, the browser itself makes the request. Lesson 33's interceptor clips the card only to requests made through Angular's `HttpClient`, so the link's request leaves without one, and the office now answers it with 401.

The fix keeps the link (so it still shows where the statement lives) and takes over the click: the panel fetches the statement through the generated `StatementsService`, which goes through `HttpClient`, so the interceptor attaches the card; then it hands the text to the browser as a file.

```ts libs/web/feature-accounts/src/lib/notifications-panel.ts (the click handler)
  protected downloadStatement(event: Event): void {
    event.preventDefault();                                          // the browser must not follow the plain link
    const accountId = this.accountId();
    const month = this.month();
    this.statementsApi.getStatement({ accountId, month }).subscribe((text) => {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));   // a temporary address for the text
      const link = document.createElement('a');
      link.href = url;
      link.download = `statement-${accountId}-${month}.txt`;
      link.click();                                                  // this link points at the text in memory
      URL.revokeObjectURL(url);
    });
  }
```

Read it as two halves. The first half is the idea: stop the browser's own request, and fetch the same address through the path that carries the card. The second half (a Blob, an object URL, a temporary link) is the standard browser recipe for "save this text as a file"; it is lookup, and it is the same in every framework.

Lesson 42 said it chose a plain link over the generated `getStatement()`. That choice was right until the office had a guard; this is where it changes.

## Which of the three programs said no

You now have three guards, and a refusal can come from any of them. Lessons 32 and 34 taught you to read a 401 and a 403 from one program; with three, the first question is which one wrote it. We broke the arrangement on purpose to see: the notifications office restarted with `JWT_SECRET` set to a different value from the other two programs. Everything else stayed correct.

:::worked One wrong secret, three different symptoms
With the office's secret different, Alice (holding a fresh, valid card) did three things: opened her overview, sent 5.00 to Bob, and opened the notices panel through the `/notify` door. What did each return, and what did the logs say?

**Solution.** From our run (dates and repeated fields cut; each request had its own `X-Request-Id`):

```terminal
overview  → 200  {"account":{…"balance":"60.00"…},"unavailable":["NOTIFICATIONS"],"convertedBalances":[…],"ratesAsOf":"2026-12-01T00:00:00Z"}
transfer  → 201
/notify   → HTTP/1.1 401
            Content-Type: application/problem+json;charset=utf-8
            {"type":"https://ledger.dev/problems/unauthorized","title":"Unauthorized","status":401,"detail":"The token signature is not valid."}

front desk:  WARN [task-4]  [wrong-secret-1] AccountOverviewService : Overview without notifications: 401 Unauthorized: "{…"detail":"The token signature is not valid."}"
front desk:  WARN [exec-6]  [wrong-secret-2] TransferNotifier : Transfer LDG-508D-1 is committed, but account 1 could not be notified: 401 Unauthorized: …
front desk:  WARN [exec-6]  [wrong-secret-2] TransferNotifier : Transfer LDG-508D-1 is committed, but account 2 could not be notified: 401 Unauthorized: …
office:      [wrong-secret-1] GET /notifications?accountId=1 -> 401
office:      [wrong-secret-2] POST /notifications -> 401   (twice)
office:      [wrong-secret-3] GET /notifications?accountId=1 -> 401
```

| Alice's action | What she sees | Why |
|---|---|---|
| overview | a page without recent activity | lesson 49's policy turns a failed office into `unavailable` |
| transfer | success | lesson 41's notifier logs and swallows failures; the money moved |
| notices panel | thrown out to the login page | the gateway hands the office's answer back unchanged, the browser gets a 401, and lesson 33's interceptor reacts to every 401 by deleting the card |

Look at the third row. Alice's card is perfectly good, and she is logged out anyway, because a 401 written by the office reached the browser through the front desk. The front desk's own guard never refused anything.
:::

```diagram
{
  "figure": "50.7",
  "type": "boxes",
  "width": 520,
  "caption": "An office's 401 reaches Alice in three different shapes, depending on which caller in the front desk received it, and only one of them looks like a security error.",
  "look": "Look at the crimson box: it is the only path on which the browser sees a 401 at all, and there it causes a logout for a card that is valid. On the other two paths the refusal is visible only in the front desk's log.",
  "legend": [
    { "role": "failure", "label": "refusal" },
    { "role": "backend", "label": "front desk code" },
    { "role": "frontend", "label": "what Alice gets" }
  ],
  "nodes": [
    { "id": "off", "label": "office says 401", "sub": "wrong secret", "role": "failure", "x": 0, "y": 85, "w": 120, "h": 44 },
    { "id": "ov", "label": "AccountOverviewService", "role": "backend", "mono": true, "x": 165, "y": 0, "w": 185, "h": 40 },
    { "id": "nt", "label": "TransferNotifier", "role": "backend", "mono": true, "x": 165, "y": 87, "w": 185, "h": 40 },
    { "id": "gw", "label": "NotifyGatewayController", "role": "backend", "mono": true, "x": 165, "y": 174, "w": 185, "h": 40 },
    { "id": "o1", "label": "200, part missing", "role": "frontend", "x": 380, "y": 0, "w": 140, "h": 40 },
    { "id": "o2", "label": "201, WARN in log", "role": "frontend", "x": 380, "y": 87, "w": 140, "h": 40 },
    { "id": "o3", "label": "401: logged out", "role": "failure", "accent": true, "x": 380, "y": 174, "w": 140, "h": 40 }
  ],
  "edges": [
    { "from": "off", "to": "ov" },
    { "from": "off", "to": "nt" },
    { "from": "off", "to": "gw" },
    { "from": "ov", "to": "o1" },
    { "from": "nt", "to": "o2" },
    { "from": "gw", "to": "o3" }
  ]
}
```

So "which program said no?" is answered by marks each program leaves. These are the ones to own:

| Mark | Front desk's guard (Spring) | Rates office's guard (Spring) | Notifications office's guard (Express) |
|---|---|---|---|
| `WWW-Authenticate` on a 401 | `Bearer …`, naming `localhost:8080` when no card arrived, or `error="invalid_token", error_description="…"` | the same shape, naming `localhost:8081` | `Bearer` and nothing else (lost entirely when the gateway passes the answer on) |
| Body of a 401 | empty | empty (the overview's WARN says `[no body]`) | a problem document with a `detail` sentence |
| Seen by the browser? | yes, directly | never: the browser does not call it | through the gateway or the dev proxy; to the front desk's code otherwise |
| Logged where | the front desk's log | the office's own line, `GET /rates?base=CAD -> 401` | the office's own line, `GET /notifications?accountId=1 -> 401` |

The method that follows from it extends lesson 32's "How to debug a rejected token" by one step at the front:

1. **Find the program.** Take the `X-Request-Id` from the failing reply or the front desk's WARN line (lesson 43 made every program write it) and look for it in each program's log. The program that logged `-> 401` or `-> 403` for that number is the one that refused. If the browser saw a 401 with a problem body and no challenge header, start at the office.
2. **Then read the refusal in that program's terms**, as lesson 32 taught: no card arrived, a broken stamp ("Invalid signature", "The token signature is not valid."), an expired card, the wrong issuer, or (403) no acceptable role.
3. **Ask what the guards should share.** A card that one program accepts and another rejects as a bad signature, with nobody having edited it, means the two programs hold different secrets. A card rejected only on pool workers means the note was not carried across. A card that arrives nowhere downstream means the relay is missing.

:::yourturn Which program refused?
For each symptom name the program that refused and the most likely cause. (a) The overview shows Alice's activity but no converted balances; the front desk's log has `Overview without rates: 401 Unauthorized: [no body]`, and the notifications office logged `200` for the same request id. (b) Alice is sent to the login page whenever she opens an account page in the packaged app, but logging in again works and transfers work. (c) In development, `GET /notify/notifications?accountId=1` in the browser's Network tab returns 401 with `WWW-Authenticate: Bearer` and the body detail "A bearer token is required.", although every `/api` request from the same page succeeds.
---
(a) The rates office: `[no body]` is a Spring guard's empty 401, and the office's `-> 401` line will carry the same request id. The relay worked for the notifications call, so the card was carried; the likely cause is the rates office holding a different secret (or an issuer other than `ledger` expected). (b) The notifications office, through the gateway: its 401 is handed back unchanged and the interceptor deletes Alice's card. Transfers work because the notifier swallows the same 401. Compare `JWT_SECRET` given to the Express bundle with Ledger's secret. (c) The office (problem body, bare challenge) says no card arrived. In development the dev proxy forwards the browser's own request, so the browser sent none: either the request was not made through `HttpClient` (a plain link, as the statement was before this lesson), or the interceptor is not registered for it. The `/api` requests prove the interceptor works for those calls.
:::

:::tryit Three guards, one card
Start the four programs as lesson 49 did, each in its own terminal from `practice/`: `npx nx serve notifications`, `npx nx serve rates-service`, `npx nx serve ledger-api`, and `npx nx serve ledger-web`. In a fifth terminal, log Alice in and keep her card, with lesson 32's command:

```bash
TOKEN=$(curl -s -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' -d '{"username":"alice","password":"password"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).accessToken')
```

Then send `curl -si "localhost:8081/rates?base=CAD"` and `curl -si "localhost:3001/notifications?accountId=1"`, first without a card, then each with `-H "Authorization: Bearer $TOKEN"`.

**Predict first.** For each of the four requests write down the status, whether there is a `WWW-Authenticate` header, and whether there is a body. Then predict which of the two offices puts a sentence in its 401.

**Where to look.** Without a card: 401 from both; the rates office's challenge names `localhost:8081` and has no body, the notifications office's challenge is a bare `Bearer` and its body says "A bearer token is required.". With the card: 200 from both. Each office's terminal shows one line per request with its status. Then open Alice's account page in the browser at `localhost:4200`: the overview has converted balances and activity, which means the front desk's relay carried her card to both offices. Stop all four with Ctrl+C.
:::

## Your task

:::recipe Give every office its own guard, and pass Alice's card along
Work in `practice/`. Commands run from `practice/` unless a step says otherwise.

1. **Start the lesson.** Press **Start lesson** in the Build tab. It adds the course's tests: `RatesSecurityTest` in the rates service (no card, a forged card, an expired card and a foreign issuer are 401, no role is 403, Alice's card is 200, a 401 keeps its `X-Request-Id`); `TokenRelayTest` in `ledger-app` (the overview, the notifier and the gateway relay Alice's card; Bob cannot reach account 1 through `/notify`; no card at `/notify` is 401); `auth.lesson-50.spec.ts` with a helper `testing/token.ts` that makes test cards, in the notifications service; `notifications-panel.lesson-50.spec.ts` in the web feature library. It also changes the earlier tests that called the offices without a card so that they send one. Until step 4 the rates service's tests do not compile, because they name `RatesSecurityConfig`, which does not exist yet.

2. **Both offices' contracts declare the card.** In `libs/notifications-contract/openapi/notifications-api.yaml`:
   - just above `paths:`, add the top-level requirement:

     ```yaml libs/notifications-contract/openapi/notifications-api.yaml (above paths:)
     # Every operation requires a bearer token unless it says otherwise (security: [] opts out) — as in ledger-api.yaml.
     security:
       - bearerAuth: []
     ```

   - in `GET /health`, directly under `operationId: getHealth`, add `security: []           # a liveness probe has no user`;
   - in each of the three other operations (`POST /notifications`, `GET /notifications`, `GET /statements/{accountId}`), after the `'400'` response, add:

     ```yaml
             '401':
               $ref: '#/components/responses/Unauthorized'
     ```

   - directly under `components:`, add the scheme (before `headers:`), and under `responses:` add `Unauthorized` before `BadRequest`:

     ```yaml libs/notifications-contract/openapi/notifications-api.yaml (inside components:)
       securitySchemes:
         bearerAuth:
           type: http
           scheme: bearer
           bearerFormat: JWT
           description: |
             A token issued by the Ledger API (POST /api/auth/login). This service does not issue tokens and has no
             users of its own: it verifies the signature, the expiry and the issuer, and trusts the claims inside.
             Callers are the Ledger API (which relays its user's token) and, through a proxy or gateway, the browser.
     ```

     ```yaml libs/notifications-contract/openapi/notifications-api.yaml (under responses:)
         Unauthorized:
           description: No bearer token, or one that is forged, expired or not issued by Ledger
           content:
             application/problem+json:
               schema:
                 $ref: '#/components/schemas/ProblemDetail'
     ```

   In `libs/rates-contract/openapi/rates-api.yaml`, add the same top-level `security:` block above `paths:` (comment: `# Every operation requires a bearer token issued by the Ledger API.`), the same `securitySchemes:` block directly under `components:`, and in `getRates`, between the `'400'` and `'404'` responses:

   ```yaml libs/rates-contract/openapi/rates-api.yaml (in getRates responses)
           '401':
             description: No bearer token, or one that is forged, expired or not issued by Ledger
           '403':
             description: A valid token that carries no role this service accepts
   ```

   This documents the guard for people and for the generated clients; it enforces nothing.

3. **The rates office gets the resource-server starter.** In `apps/rates-service/pom.xml`, after the `spring-boot-starter-validation` dependency, add:

   ```xml apps/rates-service/pom.xml (in <dependencies>)
       <!-- A resource server: validates the bearer tokens Ledger issues (lesson 32's starter, in a second service). -->
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-security-oauth2-resource-server</artifactId>
       </dependency>
   ```

   and after `spring-boot-starter-test`, the test helpers:

   ```xml apps/rates-service/pom.xml (in <dependencies>)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-security-test</artifactId>
         <scope>test</scope>
       </dependency>
   ```

   In `apps/rates-service/src/main/resources/application.yaml`, inside the `rates:` block (after the `table:` entries, indented two spaces like `table:`), add the secret:

   ```yaml apps/rates-service/src/main/resources/application.yaml (inside rates:)
     security:
       # The secret Ledger signs its tokens with. DEV ONLY default, identical to ledger-api's; in production every
       # service receives the same value from outside (RATES_SECURITY_JWT_SECRET here).
       jwt-secret: ledger-dev-only-secret-change-me-in-production-0123456789
   ```

4. **The rates office's guard.** Create `apps/rates-service/src/main/java/dev/rates/RatesSecurityConfig.java`:

   ```java apps/rates-service/src/main/java/dev/rates/RatesSecurityConfig.java
   package dev.rates;

   import java.nio.charset.StandardCharsets;
   import javax.crypto.SecretKey;
   import javax.crypto.spec.SecretKeySpec;
   import org.springframework.beans.factory.annotation.Value;
   import org.springframework.context.annotation.Bean;
   import org.springframework.context.annotation.Configuration;
   import org.springframework.security.config.annotation.web.builders.HttpSecurity;
   import org.springframework.security.config.http.SessionCreationPolicy;
   import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
   import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
   import org.springframework.security.oauth2.jwt.Jwt;
   import org.springframework.security.oauth2.jwt.JwtDecoder;
   import org.springframework.security.oauth2.jwt.JwtValidators;
   import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
   import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
   import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
   import org.springframework.security.web.SecurityFilterChain;

   /**
    * The rates service is a RESOURCE SERVER too (lesson 32, second time): it never issues tokens and has no users of
    * its own — it validates the tokens Ledger issued and trusts the claims inside.
    *
    * <p>Same construction as ledger-api's JwtConfig/SecurityConfig, written again here: services share contracts and
    * a secret, not code. One shared HS256 secret is a teaching simplification (whoever can verify can also forge);
    * a company uses an authorization server that signs with a private key and publishes the public keys (JWKS).
    */
   @Configuration(proxyBeanMethods = false)
   public class RatesSecurityConfig {

     @Bean
     SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
       http
           .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
           .csrf(csrf -> csrf.disable())
           // Nothing here is public. A caller needs a valid Ledger token AND one of the roles Ledger hands out.
           .authorizeHttpRequests(authorize -> authorize.anyRequest().hasAnyRole("USER", "ADMIN"))
           .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(rolesFromToken())));
       return http.build();
     }

     /** Signature (the shared secret), expiry, and the issuer: a token that Ledger did not issue is not accepted. */
     @Bean
     JwtDecoder jwtDecoder(@Value("${rates.security.jwt-secret}") String secret) {
       byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
       if (bytes.length < 32) {
         throw new IllegalStateException("rates.security.jwt-secret must be at least 32 bytes (256 bits) for HS256");
       }
       SecretKey key = new SecretKeySpec(bytes, "HmacSHA256");
       NimbusJwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
       decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<Jwt>(JwtValidators.createDefaultWithIssuer("ledger")));
       return decoder;
     }

     /** Ledger's tokens carry roles: ["USER", "ADMIN"]; Spring wants authorities named ROLE_USER, ROLE_ADMIN (lesson 34). */
     private static JwtAuthenticationConverter rolesFromToken() {
       JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
       roles.setAuthoritiesClaimName("roles");
       roles.setAuthorityPrefix("ROLE_");
       JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
       converter.setJwtGrantedAuthoritiesConverter(roles);
       return converter;
     }
   }
   ```

   Run the office's tests: `cd apps/rates-service && ../ledger-api/mvnw -q test`, then `cd ../..` to return to `practice/`. All of them pass, lesson 48's included.

5. **The notifications office's guard.** Create `apps/notifications/src/middleware/auth.ts`:

   ```ts apps/notifications/src/middleware/auth.ts
   import { createHmac, timingSafeEqual } from 'node:crypto';
   import type { RequestHandler, Response } from 'express';

   /**
    * The secret Ledger signs its tokens with (HS256 = HMAC-SHA256: the SAME key signs and verifies).
    * Every service that validates Ledger's tokens must be given the same value: here through JWT_SECRET.
    * The default is the development secret from ledger-api's application.yaml — never a production value.
    */
   const DEV_SECRET = 'ledger-dev-only-secret-change-me-in-production-0123456789';

   /** What this service keeps from a verified token. It trusts THESE claims — not an id sent as a parameter. */
   export interface Caller {
     username: string;
     roles: string[];
   }

   function unauthorized(res: Response, detail: string): void {
     // 401 + WWW-Authenticate: the same answer Spring's resource server gives (lesson 32).
     res
       .status(401)
       .set('WWW-Authenticate', 'Bearer')
       .type('application/problem+json')
       .json({ type: 'https://ledger.dev/problems/unauthorized', title: 'Unauthorized', status: 401, detail });
   }

   const decode = (part: string): unknown => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

   /**
    * Verifies "Authorization: Bearer <jwt>" by hand, with node:crypto and nothing else. A JWT is three base64url
    * parts, header.payload.signature; for HS256 the signature is HMAC-SHA256(secret, "header.payload").
    * Checks, in this order: a token is there → it has three parts → the header says HS256 → the signature is ours
    * (constant-time comparison) → it has not expired → Ledger issued it → the caller has a role.
    */
   export function requireUser(secret: string = process.env['JWT_SECRET'] ?? DEV_SECRET): RequestHandler {
     return (req, res, next) => {
       const header = req.get('Authorization') ?? '';
       if (!header.startsWith('Bearer ')) {
         unauthorized(res, 'A bearer token is required.');
         return;
       }
       const parts = header.slice('Bearer '.length).split('.');
       if (parts.length !== 3) {
         unauthorized(res, 'The token is not a JWT.');
         return;
       }
       const [encodedHeader, encodedPayload, signature] = parts as [string, string, string];
       let payload: { sub?: unknown; exp?: unknown; iss?: unknown; roles?: unknown };
       try {
         const jwtHeader = decode(encodedHeader) as { alg?: unknown };
         // Never let the TOKEN choose the algorithm: "alg": "none" is a classic forgery.
         if (jwtHeader.alg !== 'HS256') {
           unauthorized(res, 'Unsupported token algorithm.');
           return;
         }
         const expected = createHmac('sha256', secret).update(`${encodedHeader}.${encodedPayload}`).digest();
         const actual = Buffer.from(signature, 'base64url');
         // timingSafeEqual throws when the lengths differ, so compare lengths first.
         if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
           unauthorized(res, 'The token signature is not valid.');
           return;
         }
         payload = decode(encodedPayload) as typeof payload; // only read AFTER the signature has been checked
       } catch {
         unauthorized(res, 'The token could not be read.');
         return;
       }
       if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) {
         unauthorized(res, 'The token has expired.');
         return;
       }
       if (payload.iss !== 'ledger' || typeof payload.sub !== 'string') {
         unauthorized(res, 'The token was not issued by Ledger.');
         return;
       }
       const roles = Array.isArray(payload.roles) ? payload.roles.filter((role): role is string => typeof role === 'string') : [];
       if (!roles.includes('USER') && !roles.includes('ADMIN')) {
         // Authenticated, but not allowed: 403, not 401.
         res
           .status(403)
           .type('application/problem+json')
           .json({ type: 'https://ledger.dev/problems/forbidden', title: 'Forbidden', status: 403, detail: 'The token carries no role this service accepts.' });
         return;
       }
       const caller: Caller = { username: payload.sub, roles };
       res.locals['caller'] = caller;
       next();
     };
   }
   ```

6. **Post the guard at the office's door.** In `apps/notifications/src/app.ts`, add `import { requireUser } from './middleware/auth.ts';` as the first import after the `Health` import, and between the `app.get('/health', …)` block and `app.use('/notifications', …)` add:

   ```ts apps/notifications/src/app.ts (between /health and the routers)
     // Everything registered BELOW this line needs a valid Ledger token (lesson 50). /health, above, stays open.
     app.use(requireUser());
   ```

   Run `npx nx test notifications`: every spec passes, lesson 50's ten included.

7. **The front desk relays the card.** In `apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java`:
   - add the imports `org.springframework.http.HttpHeaders`, `org.springframework.security.core.Authentication`, `org.springframework.security.core.context.SecurityContextHolder` and `org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken`;
   - change the body of `downstreamRestClient` to `return builder.requestInterceptor(forwardRequestId()).requestInterceptor(relayBearerToken()).build();`
   - add this method at the end of the class, before its closing brace:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java (new method)
     /**
      * TOKEN RELAY (lesson 50): the downstream services no longer answer anonymous callers, and Ledger has no identity
      * of its own to show them — so it passes on the USER's token, the one the browser sent with this very request.
      * Each service validates it again by itself. No user on the thread (or a test's mock user) → no header is added.
      * Like the MDC, the SecurityContext belongs to the thread: work moved to another thread must carry it along.
      */
     private static ClientHttpRequestInterceptor relayBearerToken() {
       return (request, body, execution) -> {
         Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
         if (authentication instanceof JwtAuthenticationToken jwt && !request.getHeaders().containsHeader(HttpHeaders.AUTHORIZATION)) {
           request.getHeaders().setBearerAuth(jwt.getToken().getTokenValue());
         }
         return execution.execute(request, body);
       };
     }
   ```

8. **Carry the note to the pool's workers.** In `apps/ledger-api/ledger-app/src/main/java/dev/ledger/overview/AccountOverviewService.java`, add the imports `org.springframework.security.core.context.SecurityContext` and `org.springframework.security.core.context.SecurityContextHolder`, and replace the `guarded` method with the version listed in "The note belongs to the worker" above (four new lines: `caller`, `previousContext`, `setContext(caller)`, `setContext(previousContext)`).

9. **Close the `/notify` door to strangers.** In `apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java`, delete the comment line about the gateway and the line `.requestMatchers(HttpMethod.GET, "/notify/**").permitAll()`, and put this comment in their place:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java (in authorizeHttpRequests)
               // /notify/** (the gateway to the notifications service) is NOT in this list any more (lesson 50): it falls
               // through to anyRequest().authenticated(), and the gateway relays the caller's token downstream.
   ```

10. **The gateway checks ownership before forwarding.** In `apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java`:
    - add the imports `dev.ledger.account.AccountService`, `dev.ledger.security.CurrentUser`, `java.util.regex.Matcher` and `java.util.regex.Pattern`;
    - under `private static final String PREFIX = "/notify";` add `private static final Pattern STATEMENT_PATH = Pattern.compile("^/statements/(\\d+)$");`
    - add two fields and two constructor parameters, so the constructor reads:

    ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java (fields and constructor)
      private final RestClient downstreamRestClient;
      private final String baseUrl;
      private final AccountService accounts;
      private final CurrentUser currentUser;

      public NotifyGatewayController(RestClient downstreamRestClient, LedgerProperties properties, AccountService accounts, CurrentUser currentUser) {
        this.downstreamRestClient = downstreamRestClient;
        this.baseUrl = properties.notifications().baseUrl();
        this.accounts = accounts;
        this.currentUser = currentUser;
      }
    ```

    - add the `requireOwnAccount` method listed in "A valid card does not say which accounts are yours" between the constructor and `forward`, with this comment above it: `/** OWNERSHIP is decided here, not downstream (lesson 50): the service can verify WHO is calling, not WHICH accounts are theirs. */`
    - in `forward`, right after the line that computes `path`, add `requireOwnAccount(path, request);`

    Run the backend's tests for this lesson: `cd apps/ledger-api && ./mvnw -q test -Dgroups=lesson-50 && cd ../..`. It takes well under a minute once Maven has its libraries.

11. **The statement download carries the card.** In `libs/web/feature-accounts/src/lib/notifications-panel.ts`:
    - change the import to `import { BASE_PATH, NotificationsService, StatementsService } from '@ledger/notifications-client';`
    - under the `notificationsApi` field add `private readonly statementsApi = inject(StatementsService);`
    - replace the `statementUrl` property (its comment and its `computed`) with:

    ```ts libs/web/feature-accounts/src/lib/notifications-panel.ts (replaces statementUrl)
      /** "2026-12" (UTC), the format the contract asks for. */
      private readonly month = computed(() => new Date().toISOString().slice(0, 7));

      /** Where this month's statement lives. Shown as the link's href; the click below does the actual download. */
      protected readonly statementUrl = computed(() => `${this.basePath}/statements/${this.accountId()}?month=${this.month()}`);
    ```

    - add the `downloadStatement` method listed in "The browser's own trip across the street" after it (the inline comments there are optional).

    In `notifications-panel.html`, add the click handler to the link, so it reads:

    ```html libs/web/feature-accounts/src/lib/notifications-panel.html (the last paragraph)
      <p><a class="statement" [href]="statementUrl()" download (click)="downloadStatement($event)">Download this month's statement</a></p>
    ```

12. **Check your work.** Press **Check my work** at the top of the lesson (from a terminal in the course folder: `npm run check -- 50`). The checks read the contracts and the new code, run the rates office's tests, `TokenRelayTest` with lessons 41, 45, 43, 48 and 49, the notifications specs, every web spec, and finally the end-to-end suite, which starts all four programs and logs in, transfers and reads the overview and both notices with every office demanding a card. The backend and end-to-end checks take several minutes; a cold first end-to-end run can time out while the four programs start, and passes when run again.
:::

## Takeaways

1. With token relay the browser logs in once and the front desk passes Alice's own card on with every downstream call; each office checks the card's stamp itself, as a resource server, and trusts the claims in it rather than where the request came from.
2. To trust one card, every guard must share the secret, the fixed algorithm, the issuer's name and the claim names; a shared HS256 secret is simple but lets every checker forge, which public-key signing (a private key at the issuer, public keys at the offices) removes.
3. With three guards, first find which program refused, using the request id in each program's log and the shape of the reply (Spring's challenge naming its port with an empty body, Express's problem document); then read the refusal as lesson 32 taught, and remember that a card says who is asking, never which accounts are theirs.

## Suggested reading

- [Spring Security — Bearer Token Propagation](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/bearer-tokens.html): the official name for this lesson's relay and Spring's built-in version of it for `WebClient`; Ledger's interceptor does the same for `RestClient`.
- [Spring Security — OAuth 2.0 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html): the sections on the issuer, on `jwk-set-uri` (public keys) and on trusting a single symmetric key, which is what all three of Ledger's guards do.
- [Node.js — crypto](https://nodejs.org/docs/latest-v24.x/api/crypto.html): `createHmac` and `timingSafeEqual`, the two functions the office's guard is built from.
- [RFC 7519 — JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519): section 4.1 defines `iss`, `sub` and `exp` in a paragraph each.
- [RFC 8725 — JSON Web Token Best Current Practices](https://datatracker.ietf.org/doc/html/rfc8725): section 2 is a short catalogue of the attacks this lesson's Express guard defends against, `alg: none` among them; worth reading before reviewing any JWT code an assistant writes.
