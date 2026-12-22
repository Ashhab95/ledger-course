---
id: "28"
slug: "28-spring-security-users"
title: "Spring Security fundamentals and users"
phase: 5
minutes: 110
format: 3
concepts:
  - { name: "Spring Security — Servlet architecture (filters, the filter chain, ExceptionTranslationFilter)", url: "https://docs.spring.io/spring-security/reference/servlet/architecture.html" }
  - { name: "Spring Security — Authorize HTTP requests", url: "https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html" }
  - { name: "Spring Security — Password storage", url: "https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html" }
  - { name: "Spring Boot — Spring Security (defaults and back-off)", url: "https://docs.spring.io/spring-boot/reference/web/spring-security.html" }
  - { name: "Spring Security — Testing method security (@WithMockUser)", url: "https://docs.spring.io/spring-security/reference/servlet/test/method.html" }
files:
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V6__create_users.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/user/User.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/user/UserRepository.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/JpaUserDetailsService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java"
prereqs: ["27", "09", "10"]
figures: 8
deferred:
  - { what: "logging in once and carrying a stamped token instead of sending the password with every request", where: "lesson 29" }
  - { what: "a server that keeps no memory between requests, compared properly with one that keeps sessions", where: "lesson 29" }
  - { what: "the login page in the Angular app, and attaching the proof of identity to every request it sends", where: "lesson 30" }
  - { what: "\"may you?\": Bob may not touch Alice's account, Alice as administrator may list every account, and the 403 answer they get", where: "lesson 31" }
  - { what: "using the `ROLE_` authorities in rules (`hasRole`)", where: "lesson 31" }
---

After lesson 27, Ledger is a complete small bank behind one contract: accounts, deposits, transfers and history, an Angular app that drives them, and a page that documents every endpoint. It also believes everyone. Any program that can reach window 8080 can move Alice's money, without saying who it is. This lesson puts a guard at the door. After it, a request that does not say who is asking is turned away before any of Ledger's code runs, Alice and Bob exist as users with passwords, and the bank never stores those passwords, only something it can check them against. Whether Bob may touch Alice's account is a different question, and it waits for lesson 31.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "security",
  "builtThrough": "28",
  "figure": "28.1",
  "caption": "Phase 5 fills in the one box of the click path that every earlier lesson walked past: security, between the HTTP request and the controller.",
  "look": "Look at where the crimson box sits: above the controller. Whatever it decides, it decides before the window clerk sees the slip, so a refused request never reaches a single line of Ledger's own code."
}
```

Figure 28.1 is lesson 00's click path. Its security box has been there since lesson 00, named "the guard at the door, who checks Alice's ID card", and until now it was empty: every request went straight from HTTP to the controller. Phase 5 builds that box in four steps. This lesson makes the server ask "who are you?" and check the answer against a list of users. Lesson 29 replaces the password on every request with a stamped card, lesson 30 gives the Angular app a login page, and lesson 31 asks the second question, "may you?".

## The hole

Here is the request Alice's Send button produces, sent by hand to the server as lesson 27 left it, with no name, no password, nothing:

```terminal
$ curl -si -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' \
    -d '{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}'
HTTP/1.1 201
{"reference":"LDG-EE71-1","fromAccountId":1,"toAccountId":2,"amount":"40.00",…,"fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}
```

`201 Created`: forty dollars left Alice's account. The bank's rules all ran (both accounts exist, Alice had the money, both writes happened together), and none of them asks who sent the slip. In lesson 00's terms, the branch has an officer who applies the rules and an archivist who keeps the book, and its front door stands open with nobody beside it. Anyone in the street can push a slip through any window.

The fix has two parts, and it helps to separate them before writing any code.

## Two questions: who are you, and may you?

Picture the guard at a bank's door. A customer arrives. The guard first asks for an ID card and checks it: is this really Alice? That is one question. Later, at the officer's desk, Alice asks to move money out of account 1, and the officer checks his own rule: is account 1 hers? That is a second, different question, asked by a different person, using what the first answer established.

Security software separates the two the same way.

- **Authentication** answers "who are you?". The caller presents something (a password, a card) and the server decides which user, if any, is asking.
- **Authorization** answers "may you do this?". It takes the user that authentication established and decides whether this user may make this request.

The two words differ by a few letters, and mixing them up causes most of the confusion around security. Keep the guard and the officer in mind: authentication is checking the card, authorization is deciding what the card allows.

HTTP has a status code for each failure, and a status code is the printed code in the corner of the reply slip (lesson 01). **401 Unauthorized** means "I do not know who you are; prove it". **403 Forbidden** means "I know exactly who you are, and the answer is no". The name of 401 is a historical accident: it is about authentication, not authorization. The rule to own is the one in the table.

| Question that failed | Status | What the caller should do |
|---|---|---|
| Who are you? (authentication) | 401 | prove who you are: log in, or send credentials |
| May you? (authorization) | 403 | nothing: logging in again changes nothing |

```diagram
{
  "figure": "28.2",
  "type": "boxes",
  "width": 520,
  "caption": "A request must pass two questions, in this order, and each one has its own refusal.",
  "look": "Look at the order: the 403 arrow can only start after the first question has been answered. A server that answers 403 has already decided who you are.",
  "legend": [
    { "role": "neutral", "label": "the caller" },
    { "role": "backend", "label": "the server" },
    { "role": "failure", "label": "a refusal" }
  ],
  "nodes": [
    { "id": "req", "label": "a request", "sub": "any caller", "role": "neutral", "x": 0, "y": 40, "w": 90, "h": 44 },
    { "id": "who", "label": "Who are you?", "sub": "authentication", "role": "backend", "x": 125, "y": 40, "w": 115, "h": 44, "accent": true },
    { "id": "may", "label": "May you?", "sub": "authorization", "role": "backend", "x": 300, "y": 40, "w": 95, "h": 44 },
    { "id": "ctl", "label": "clerk", "sub": "controller", "role": "backend", "x": 447, "y": 40, "w": 73, "h": 44 },
    { "id": "r401", "label": "401", "sub": "prove it", "role": "failure", "x": 125, "y": 150, "w": 115, "h": 44 },
    { "id": "r403", "label": "403", "sub": "no", "role": "failure", "x": 300, "y": 150, "w": 95, "h": 44 }
  ],
  "edges": [
    { "from": "req", "to": "who" },
    { "from": "who", "to": "may", "label": "Alice" },
    { "from": "may", "to": "ctl", "label": "yes" },
    { "from": "who", "to": "r401", "label": "unknown" },
    { "from": "may", "to": "r403", "label": "not allowed" }
  ]
}
```

This lesson builds the first question completely and the second only in its simplest form: "any known user may do anything". That form is enough to close the hole, because the anonymous transfer above becomes a 401. Real "may you?" rules, the kind that stop Bob from moving Alice's money, are lesson 31's.

## Where the guard stands: a row of filters

A guard needs a place to stand. For lesson 04 you followed a request through three layers: Tomcat holds the port and reads the text, the sorter (Spring's `DispatcherServlet`) matches the method and path against its rack, and the controller's method runs. The guard must stand before the sorter, so that a refused request never reaches any controller.

Tomcat has exactly such a place. Before it hands a request to the sorter, it passes the request along a row of **filters**: small pieces of code, each of which sees the request on its way in, may look at it or add something to it, and then either passes it on to the next filter or stops it and writes the reply itself. The row is called a **filter chain**. Picture the corridor between the street door and the windows, with a few checkpoints along it. Each checkpoint can read the slip, pin a note to it, or turn the customer back. The window clerk only ever sees customers who made it to the end of the corridor.

Spring Security's documentation puts the whole design in one sentence: "Spring Security's Servlet support is based on Servlet Filters". If you have written web code in Python, you know this shape as middleware: Django's middleware list, or a FastAPI middleware function that runs before your route function and may return a response without calling it.

```diagram
{
  "figure": "28.3",
  "type": "boxes",
  "width": 520,
  "caption": "Every request now walks a corridor of security filters between Tomcat and the sorter, and any checkpoint can send it back.",
  "look": "Look at the crimson arrow: the refusal leaves from inside the filter chain and goes straight back to the caller. The sorter and the controller below never hear that the request existed.",
  "legend": [
    { "role": "neutral", "label": "the caller" },
    { "role": "infra", "label": "Tomcat" },
    { "role": "backend", "label": "Spring Security and Spring MVC" },
    { "role": "failure", "label": "refusal" }
  ],
  "groups": [ { "label": "Spring Security's filter chain", "nodes": ["f1", "f2", "f3"] } ],
  "nodes": [
    { "id": "c", "label": "curl", "role": "neutral", "x": 0, "y": 62, "w": 60, "h": 40 },
    { "id": "t", "label": "Tomcat", "sub": "port 8080", "role": "infra", "x": 85, "y": 60, "w": 80, "h": 44 },
    { "id": "f1", "label": "read the ID", "role": "backend", "x": 195, "y": 20, "w": 110, "h": 32 },
    { "id": "f2", "label": "…", "role": "backend", "x": 195, "y": 64, "w": 110, "h": 32 },
    { "id": "f3", "label": "check the rules", "role": "backend", "x": 195, "y": 108, "w": 110, "h": 32 },
    { "id": "d", "label": "sorter", "sub": "DispatcherServlet", "role": "backend", "x": 390, "y": 102, "w": 120, "h": 44 },
    { "id": "ctl", "label": "clerk", "sub": "controller", "role": "backend", "x": 390, "y": 14, "w": 120, "h": 44 },
    { "id": "no", "label": "401 reply", "role": "failure", "x": 0, "y": 180, "w": 90, "h": 36 }
  ],
  "edges": [
    { "from": "c", "to": "t" },
    { "from": "t", "to": "f1" },
    { "from": "f3", "to": "d", "label": "allowed" },
    { "from": "d", "to": "ctl" },
    { "from": "f3", "to": "no", "label": "refused", "style": "accent" }
  ]
}
```

You will never write one of these filters. Spring Security ships them, about a dozen in a typical chain, and puts them in the right order for you (the filter that reads the ID card must run before the filter that checks the rules). What you write is a description of the chain you want, in one configuration class, and Spring Security builds the row from it. The plumbing that connects Tomcat's row to Spring Security's own chain has names of its own (`DelegatingFilterProxy`, `FilterChainProxy`); they appear in logs and stack traces, and you can look them up when you meet them.

:::keyidea Security happens before your code
Spring Security is a row of filters that every request walks through before the sorter. A request it refuses never reaches a controller, a service or the database. Everything below the guard can therefore rely on one fact: whoever got this far has already been asked who they are.
:::

## What happens the moment the starter arrives

Spring Security comes the way everything else came since lesson 01: one starter on ledger-app's dependency list, `spring-boot-starter-security`. Lesson 00 called Spring Boot the franchise kit, and lesson 05 showed how the kit works: hundreds of small configuration classes, each fitting one standard part unless you brought your own. Security is one more part of the kit, and its standard version is strict. The Spring Boot reference says so plainly: "If Spring Security is on the classpath, then web applications are secured by default."

Before writing any configuration, see what the kit does on its own. We added only the starter to the lesson-28 start state and started the server. Among the start-up lines:

```terminal
Using generated security password: 41afc3fe-a721-4e5b-8a12-1fd0d30ef8b3

This generated password is for development use only. Your security configuration must be updated before running your application in production.
```

Head office has fitted a standard guard with a standard customer list of one: a user called `user`, with a password made up at random on every start and printed in the log. Then we sent four requests. (curl's `-u` option sends a name and a password; the box after the table shows how.)

| Request | Answer | What happened |
|---|---|---|
| `GET /api/bank`, no credentials | `401`, `WWW-Authenticate: Basic realm="Realm"` | even the public bank description is now locked |
| `GET /api/accounts` with `-u user:<printed password>` | `200` | the standard user gets in |
| the same `GET`, as a browser asking for a web page | `302`, "go to `/login` instead", a page titled "Please sign in" | the kit includes a login form for browsers |
| `POST /api/transfers` with `-u user:<printed password>` | `401` | refused, even with the right password (see below) |

So the kit closed the hole, and it closed far too much. The bank's public description is locked. There is one made-up user instead of Alice and Bob. And the last row is the strangest: the right password, and still refused. The server's trace log gave the reason: `Invalid CSRF token found for http://localhost:…/api/transfers`. The kit includes a defence against a kind of attack on websites that log their users in with cookies, explained in the next section; Ledger will not use such cookies, and the defence refuses every `POST` that lacks a token Ledger's clients will never send.

Every row also carried `Set-Cookie: JSESSIONID=…`, the server handing out a cookie to remember the caller. Hold that thought too.

:::jargon Credentials, and the `-u` option
**Credentials** are whatever a caller presents to prove who it is: here a username and a password. curl's `-u alice:password` sends them in a request header called Authorization.

The form of that header is defined by **HTTP Basic** authentication: the word Basic, then the name and password joined by a colon and written in Base64. For Alice the header reads `Authorization: Basic YWxpY2U6cGFzc3dvcmQ=`.

Base64 is a way of writing bytes as plain letters; Python's base64.b64encode prints the same thing. It is not encryption: anyone can turn it back. Basic authentication sends the password, readable, with every request.
:::

The `WWW-Authenticate` header on each 401 is the server saying how to prove yourself: "Basic" means "send credentials the Basic way". A 401 should always say how; that is part of what makes it "prove it" rather than "no".

## Replacing the kit's guard with Ledger's own

Lesson 05 taught the rule that makes every Boot default replaceable: most of the kit's parts are fitted "only if the branch did not bring its own", so putting your own bean of the same type on the roster makes Boot's version back off. Security follows the rule. From the Spring Boot reference: "To completely switch off the default web application security configuration … add a bean of type `SecurityFilterChain`". A **`SecurityFilterChain`** bean is the description of the chain you want, and Spring Security builds the filters from it.

Ledger's description lives in one class. Read it once for its shape; the parts that matter are explained underneath.

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java (the chain)
@Configuration(proxyBeanMethods = false)
public class SecurityConfig {

  @Bean
  SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    http
        // No HTTP session: every request must carry its own credentials (Basic now, a JWT from lesson 29).
        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        // CSRF protects session cookies from being replayed by another site. We have no session cookie.
        .csrf(csrf -> csrf.disable())
        .authorizeHttpRequests(authorize -> authorize
            .requestMatchers("/api/bank").permitAll()                 // who are we talking to? — public
            .requestMatchers("/api/auth/**").permitAll()              // you cannot be logged in before you log in
            .requestMatchers("/swagger-ui/**", "/swagger-ui.html").permitAll()
            .requestMatchers("/v3/api-docs", "/v3/api-docs/**", "/openapi/**").permitAll()
            .anyRequest().authenticated())
        // The entry point: anonymous callers get 401 + "WWW-Authenticate: Basic". Without one, Spring answers 403.
        .httpBasic(withDefaults());
    return http.build();
  }
```

The frame is lesson 03's: a `@Configuration` class is the manager's notebook, and a `@Bean` method is an entry in it for staff that cannot be hired from a job description ("hire a guard built like this"). The words proxyBeanMethods = false in the brackets are a small optimisation that changes nothing you can see; treat them as boilerplate.

Spring hands the method an `HttpSecurity`, a builder for the chain, and each call on it switches a piece of the chain on, off, or configures it. Each call takes a small function (session -> …), the style Spring Security 7 requires. Older tutorials, and some assistants, still chain the calls with and(), which no longer compiles.

The exact method names are lookup. You will not memorise them, and an assistant will write them for you. What you must be able to read in this block is four decisions.

### Decision 1: the rule list, read top to bottom

`authorizeHttpRequests` holds Ledger's "may you?" rules for now, as pairs of "requests that look like this" and "need this". The documentation is precise about how the list is read: the pairs are processed "in the order listed, applying only the first match to the request".

So Ledger lists its public paths first, each with `permitAll()`: anyone, even with no credentials. It closes the list with `anyRequest().authenticated()`: everything not named above needs a known user.

That last line makes the chain **deny by default**. A path someone adds next month is protected without anyone remembering to protect it.

The public paths are the bank's description, everything under /api/auth (empty today; lesson 29 puts the login there, and you cannot be logged in before you log in), and lesson 27's Swagger UI and contract files.

### Decision 2: how the guard reads an ID card

`httpBasic(withDefaults())` switches on the filter that reads Basic headers, with its standard settings (withDefaults means "no changes"). It also tells the chain how to ask for credentials, which turns out to decide between 401 and 403; a section below shows how.

### Decisions 3 and 4: no memory, and no CSRF defence

The STATELESS line says the server keeps no session, and the csrf line switches off the defence that refused the kit's `POST`. The next section explains both, because they are one idea.

## Why Ledger keeps no memory of a visit

The JSESSIONID line in the kit's answers was the kit's way of remembering a visitor.

A **session** is the server's memory of one visitor across several requests: after Alice's first successful request, the server writes "this visitor is Alice" into a note it keeps, gives the note a random number, and sends the number back as a **cookie**, a small value the browser stores and sends back automatically with every later request to the same server. On the next request the server reads the number, finds its note, and knows it is Alice without asking for the password again.

Picture a cloakroom ticket: the branch keeps your coat, you keep a numbered stub.

Ledger switches this off. Each request must carry its own credentials, and the server forgets the caller as soon as it has answered. The gain, which lesson 29 develops, is that the server then holds no memory that could be lost: a restart, or a second copy of the server, changes nothing for Alice.

Switching sessions off also makes the CSRF defence pointless. **CSRF** (cross-site request forgery) is an attack on cookies: while Alice is logged in to her bank in one tab, a page on another site makes her browser send a request to the bank, and the browser attaches the bank's cookie automatically, so the forged request arrives looking like Alice's.

The defence the kit fitted demands an extra secret token in every `POST`, which a forged request cannot know. Ledger's requests carry their proof explicitly, in a header that a page on another site cannot make the browser add without the bank's permission, so there is nothing for CSRF to forge, and the defence only got in the way, as the kit's refused `POST` showed. If Ledger ever went back to session cookies, CSRF protection would have to come back with them.

Lesson 03 called two more bean scopes lookup because Ledger does not use them, and this is where you can see why. Next to singleton and prototype, Spring has a session scope (one bean per visitor's session: a temp hired for each customer visit and kept while the visit lasts) and a request scope (a temp for each single request). With `STATELESS` there is no session for a session-scoped bean to belong to, and the one piece of per-request state that security needs, the note saying who is asking, is kept by Spring Security itself, as the next section shows. You will meet both scopes in applications that keep sessions; they are look-up material for Ledger.

```diagram
{
  "figure": "28.4",
  "type": "compare",
  "width": 520,
  "caption": "A session server remembers Alice between requests and needs a cookie to find its note; a stateless server makes every request prove itself again.",
  "look": "Look at what the right-hand server keeps between Alice's two requests: nothing. That absence is why Ledger needs no CSRF defence, and it is what lesson 29 builds on.",
  "legend": [
    { "role": "frontend", "label": "Alice's browser" },
    { "role": "backend", "label": "the server" },
    { "role": "infra", "label": "kept in server memory" }
  ],
  "left": { "title": "with sessions (the kit's default)", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "browser", "sub": "keeps the cookie", "role": "frontend", "x": 0, "y": 0, "w": 105, "h": 44 },
    { "id": "s", "label": "server", "role": "backend", "x": 175, "y": 0, "w": 65, "h": 44 },
    { "id": "n", "label": "note: Alice", "sub": "JSESSIONID=4EC7…", "role": "infra", "accent": true, "x": 115, "y": 110, "w": 125, "h": 44 } ],
    "edges": [ { "from": "b", "to": "s", "label": "cookie" }, { "from": "s", "to": "n", "label": "looks up" } ] } },
  "right": { "title": "stateless (Ledger)", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "client", "sub": "proves it each time", "role": "frontend", "x": 0, "y": 0, "w": 115, "h": 44 },
    { "id": "s", "label": "server", "role": "backend", "x": 175, "y": 0, "w": 65, "h": 44 },
    { "id": "n", "label": "nothing kept", "role": "infra", "dashed": true, "x": 115, "y": 110, "w": 125, "h": 44 } ],
    "edges": [ { "from": "b", "to": "s", "label": "proof" } ] } },
  "verdict": "No session, no cookie, nothing for CSRF to forge."
}
```

## Following one request through the guard

Now watch the chain work. Alice's request and an anonymous one arrive at the server built in this lesson, both for `GET /api/accounts`. The filters pass a note along with the request, saying who is asking. Spring Security calls the note the **`SecurityContext`**, and what is written on it an **`Authentication`**.

An `Authentication` holds the user's name and a list of **authorities**: short strings naming what the user is, such as ROLE_USER. Picture the note pinned to the slip at the door, carrying the customer's name and those few short words, read by everyone further along.

Three filters matter for the first question, and one for the second.

1. A filter near the start sets up an empty note.
2. The Basic filter looks for an `Authorization: Basic …` header. If there is one, it checks the name and password (the next sections show how) and, if they are right, writes Alice onto the note. If there is no header, it does nothing.
3. A filter further on finds the note still empty and writes "anonymousUser" on it. "Nobody" becomes an explicit identity that rules can refuse.
4. The last filter applies the rule list. For `/api/accounts` the first matching rule is `anyRequest().authenticated()`, so it asks: is the note a real, authenticated user?

```diagram
{
  "figure": "28.5",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The note pinned to two requests for /api/accounts, snapshot by snapshot: the same filters run for both, and one entry decides the outcome.",
  "look": "Look at panel (b): only the request that carried a Basic header gets a name. In (c) the anonymous request is given anonymousUser, which is an identity, just not an authenticated user, and in (d) the rule refuses exactly that.",
  "legend": [
    { "role": "backend", "label": "what the note says" },
    { "role": "failure", "label": "refused" },
    { "box": "dashed", "label": "empty" }
  ],
  "panels": [
    { "title": "(a) the note is set up empty", "spec": { "type": "boxes", "nodes": [
      { "id": "anon", "label": "curl (no header)", "sub": "empty", "role": "backend", "dashed": true, "x": 0, "y": 0, "w": 240, "h": 44 },
      { "id": "alice", "label": "curl -u alice:password", "sub": "empty", "role": "backend", "dashed": true, "mono": true, "x": 280, "y": 0, "w": 240, "h": 44 } ] } },
    { "title": "(b) after the Basic filter", "spec": { "type": "boxes", "nodes": [
      { "id": "anon", "label": "curl (no header)", "sub": "no header: nothing to check", "role": "backend", "dashed": true, "x": 0, "y": 0, "w": 240, "h": 44 },
      { "id": "alice", "label": "alice", "sub": "ROLE_ADMIN, ROLE_USER", "role": "backend", "mono": true, "accent": true, "x": 280, "y": 0, "w": 240, "h": 44 } ] } },
    { "title": "(c) after the anonymous filter", "spec": { "type": "boxes", "nodes": [
      { "id": "anon", "label": "anonymousUser", "sub": "ROLE_ANONYMOUS", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 0, "w": 240, "h": 44 },
      { "id": "alice", "label": "alice", "sub": "already a user: untouched", "role": "backend", "mono": true, "x": 280, "y": 0, "w": 240, "h": 44 } ] } },
    { "title": "(d) the rule: anyRequest().authenticated()", "spec": { "type": "boxes", "nodes": [
      { "id": "anon", "label": "refused → 401", "sub": "never reaches the controller", "role": "failure", "accent": true, "x": 0, "y": 0, "w": 240, "h": 44 },
      { "id": "alice", "label": "allowed → 200", "sub": "AccountController runs", "role": "backend", "x": 280, "y": 0, "w": 240, "h": 44 } ] } }
  ]
}
```

:::worked Alice's request, in the server's own words
With the logging for `org.springframework.security` turned up to its most detailed level (`TRACE`), the server writes one line per step. Which filter does what to Alice's request, and what does the note hold at the end?

**Solution.** The lines from our run, cut to the part after the logger's name:

| Who speaks | Log line | The note |
|---|---|---|
| the chain | `Securing GET /api/accounts` | empty |
| the Basic filter | `Found username 'alice' in Basic Authorization header` | empty |
| the password check | `Authenticated user` | empty |
| the Basic filter | `Set SecurityContextHolder to UsernamePasswordAuthenticationToken [… Username=alice …, Granted Authorities=[ROLE_ADMIN, ROLE_USER …]]` | alice |
| the anonymous filter | `Did not set SecurityContextHolder since already authenticated …` | alice |
| the rule filter | `Checking authorization on GET /api/accounts using … AuthenticatedAuthorizationManager` | alice |
| the chain | `Secured GET /api/accounts` | alice |

The answer was `200` with the accounts. Two things in the fourth row are worth knowing when you read such logs. `UsernamePasswordAuthenticationToken` is the class of the `Authentication` written on the note; "token" there is Spring's word for "an identity claim", not the token of lesson 29. And your log also shows `FactorGrantedAuthority [authority=FACTOR_PASSWORD, …]` among the authorities: Spring Security 7 records *how* the user proved who they are. Ledger's rules ignore it.
:::

To get this log yourself, add `--logging.level.org.springframework.security=TRACE` to the server's start arguments (lesson 05: settings on the command line). It is the first thing to switch on when a request is refused and you do not know why.

## 401 and 403 are written by the same desk

The anonymous request was refused in panel (d). Who wrote the reply, and why was it 401 and not 403?

One filter near the end of the chain, `ExceptionTranslationFilter`, wraps the rule filter. When the rule filter refuses, it throws an exception, and this filter catches it and decides what the reply says. Its rule, from the Spring Security documentation: "If the user is not authenticated or it is an AuthenticationException, then *Start Authentication*. Otherwise, if it is an AccessDeniedException, then *Access Denied*." (The two names are the exceptions for "bad credentials" and "refused".)

In plain words: if the caller is anonymous or their credentials were wrong, tell them how to log in, which is a 401; if a known user was refused, say no, which is a 403. It is the same idea as lesson 06's one desk that writes every rejection slip, for the guard's refusals.

"Tell them how to log in" is the job of the chain's **entry point**, and `httpBasic(withDefaults())` registered one: it answers 401 with the challenge header.

```terminal
$ curl -si localhost:8080/api/accounts | head -2
HTTP/1.1 401
WWW-Authenticate: Basic realm="Realm", charset="UTF-8"
```

What if there were no entry point? We deleted the `httpBasic` line, restarted, and asked twice.

```diagram
{
  "figure": "28.6",
  "type": "compare",
  "width": 520,
  "caption": "With httpBasic the chain can both read credentials and ask for them; without it, it can do neither, and every refusal becomes 403.",
  "look": "Look at Alice's row on the right: her correct password is refused, because the filter that would have read her header no longer exists, so she arrives as anonymousUser.",
  "legend": [
    { "role": "backend", "label": "allowed" },
    { "role": "failure", "label": "refused" }
  ],
  "left": { "title": "with .httpBasic(withDefaults())", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "no credentials", "sub": "401 + WWW-Authenticate", "role": "failure", "x": 0, "y": 0, "w": 230, "h": 44 },
    { "id": "b", "label": "-u alice:password", "sub": "200, two accounts", "role": "backend", "mono": true, "x": 0, "y": 60, "w": 230, "h": 44 } ] } },
  "right": { "title": "line deleted", "spec": { "type": "boxes", "nodes": [
    { "id": "a", "label": "no credentials", "sub": "403, no challenge", "role": "failure", "x": 0, "y": 0, "w": 230, "h": 44 },
    { "id": "b", "label": "-u alice:password", "sub": "403: header never read", "role": "failure", "mono": true, "accent": true, "x": 0, "y": 60, "w": 230, "h": 44 } ] } }
}
```

The line did two jobs, and removing it lost both. No filter read the Basic header, so Alice was anonymous. And with no entry point, the chain had no way to say "prove it", so it fell back to an answer that only says no. (The 403 is what we observed; the documentation describes the entry point but not this fallback in so many words.)

:::trap 403 is not "you are not logged in"
A 403 for a request that carried no credentials almost always means the chain has no entry point, not that the user lacks a permission. A client that treats 403 as "go to the login page" sends Alice to log in, she does, and she gets 403 again, forever. Ledger's rule from now on, and the one lesson 30's Angular code relies on: 401 means "authenticate", 403 means "authenticated and not allowed".
:::

:::yourturn Order the rules
A teammate, or an assistant, "tidies" the rule list so that `.anyRequest().authenticated()` comes first, followed by `.requestMatchers("/api/bank").permitAll()`. (a) Reading the rules the way the documentation describes, what would `GET /api/bank` without credentials get? (b) In fact the server does not start. Why would Spring Security refuse this list outright rather than run it?
---
(a) 401. The rules are tried in order and the first match wins; the catch-all matches everything, so the bank's description would need a known user and its permitAll would never be reached.

(b) Because a rule after `anyRequest()` can never be reached, the list can only be a mistake. Building the chain throws `IllegalStateException: Can't configure requestMatchers after anyRequest`, a message we found compiled into spring-security-config 7.1.2. The fixed order, specific rules first and the catch-all last, is the thing to check whenever you review a rule list.
:::

## Where Alice and Bob live: a users table

The Basic filter found a name and a password. Something must now say whether they belong together. In the branch picture, the guard phones the back office: "do you have a customer called alice, and what is on her card?". Spring Security's side of that phone call is an interface you implement, **`UserDetailsService`**. It has one method, loadUserByUsername, which returns Spring's description of that user (`UserDetails`: the name, the stored password value, the authorities) or throws if there is no such user.

The comparison of the password itself is done by Spring, with a tool the next section opens.

Ledger keeps its users the way it keeps its accounts: rows in a table, a Flyway migration that creates the table (lesson 10), an entity class and a repository (lesson 09). The migration is the sixth one:

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V6__create_users.sql
-- V6: who can log in. Passwords are NEVER stored: only a BCrypt hash, prefixed with the encoder id that produced it
-- ({bcrypt}…), so Spring's DelegatingPasswordEncoder knows how to verify it and we can migrate algorithms later.
-- roles is a comma-separated list (USER, ADMIN) — small enough that a join table would be ceremony.
CREATE TABLE users (
    id            BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    username      VARCHAR(60)  NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    display_name  VARCHAR(120) NOT NULL,
    roles         VARCHAR(100) NOT NULL
);

-- Demo users. Both passwords are "password" (dev only); the hashes were generated with BCryptPasswordEncoder (strength 10).
INSERT INTO users (username, password_hash, display_name, roles) VALUES
    ('alice', '{bcrypt}$2a$10$gbqBViaYk6cp7M6GE/hh7uQUJfDBTSk.GpbHk0q2oJ6XpysfzaSZ.', 'Alice', 'USER,ADMIN'),
    ('bob',   '{bcrypt}$2a$10$eg7r3y7J4t9E8Nmr6frYkuawNVJqs.CIY7MH4n8r3z9Gc/X6ImuEu', 'Bob',   'USER');
```

Alice is an ordinary user and the bank's administrator; Bob is an ordinary user. Both demo passwords are the word `password`, and the column that should hold it holds a long string instead. That string is the subject of the next section.

The entity, `User` in the package dev.ledger.user, is a plain JPA class over this table, like lesson 09's Account; its one helper, getRoles, splits "USER,ADMIN" into a list.

The repository, `UserRepository`, adds one method, findByUsername, whose query Spring Data writes from the method's name (lesson 09). Both live in ledger-core, the module that holds the bank's data and rules (lesson 07), and neither mentions Spring Security.

The piece that does mention it is the adapter, in `ledger-app`:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/JpaUserDetailsService.java (the method)
  @Override
  @Transactional(readOnly = true)
  public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
    return users.findByUsername(username)
        .map(user -> org.springframework.security.core.userdetails.User.withUsername(user.getUsername())
            .password(user.getPasswordHash())
            .roles(user.getRoles().toArray(String[]::new))
            .build())
        // Spring deliberately reports this as "Bad credentials" to the caller: never reveal which usernames exist.
        .orElseThrow(() -> new UsernameNotFoundException("No user named " + username));
  }
```

Read it as one sentence: find the row by name; if there is one, copy its name, its stored password value and its roles into Spring's `UserDetails`; if not, throw the exception Spring expects. The class is a `@Service` with the repository injected through its constructor (lesson 03), and `@Transactional(readOnly = true)` is lesson 11's annotation in its reading form.

Two details carry weight. First, two classes are called User: Ledger's entity and Spring's builder, which is why the builder is written with its full package name. When an assistant's code mixes them up, the symptom is a compile error about a missing `withUsername` method.

Second, the builder's `roles(…)` adds the prefix ROLE_ to each name, which is where the trace's ROLE_ADMIN and ROLE_USER came from. Rules that use roles arrive in lesson 31.

```diagram
{
  "figure": "28.7",
  "type": "boxes",
  "width": 520,
  "caption": "The user data stays in ledger-core and knows nothing of security; the adapter that translates it for Spring Security lives in ledger-app, beside the chain.",
  "look": "Look at the one arrow that crosses between the modules: it points from ledger-app into ledger-core, never back. ledger-core could keep its users if Ledger changed security frameworks tomorrow.",
  "legend": [
    { "role": "backend", "label": "Ledger's code" },
    { "role": "infra", "label": "the database" },
    { "role": "build", "label": "Spring Security" }
  ],
  "groups": [
    { "label": "ledger-app", "nodes": ["cfg", "uds"] },
    { "label": "ledger-core", "nodes": ["repo", "user"] }
  ],
  "nodes": [
    { "id": "sec", "label": "Spring Security", "sub": "the filters", "role": "build", "x": 0, "y": 20, "w": 110, "h": 44 },
    { "id": "cfg", "label": "SecurityConfig", "sub": "the chain", "role": "backend", "mono": true, "x": 150, "y": 20, "w": 160, "h": 44 },
    { "id": "uds", "label": "JpaUserDetailsService", "sub": "the adapter", "role": "backend", "mono": true, "accent": true, "x": 150, "y": 110, "w": 160, "h": 44 },
    { "id": "repo", "label": "UserRepository", "role": "backend", "mono": true, "x": 385, "y": 112, "w": 123, "h": 40 },
    { "id": "user", "label": "User", "sub": "entity", "role": "backend", "mono": true, "x": 385, "y": 20, "w": 123, "h": 44 },
    { "id": "tbl", "label": "users table", "sub": "V6 migration", "role": "infra", "x": 385, "y": 200, "w": 123, "h": 44 }
  ],
  "edges": [
    { "from": "sec", "to": "uds", "label": "load user" },
    { "from": "uds", "to": "repo", "label": "by name" },
    { "from": "repo", "to": "tbl", "label": "SQL" }
  ]
}
```

Declaring the adapter has one more effect. The kit's single user `user` came from its own `UserDetailsService`, and the Spring Boot reference says that adding a bean of that type switches it off. With the chain and the adapter both in place, nothing of the kit's guard is left: no generated password in the log, no login page, no session cookie.

## Why the table holds no passwords

A bank's users table is the most valuable thing an attacker can copy. Copies happen: a stolen backup, a database left open, a query that leaks rows. If the table held passwords, every one of them would be usable at once, on this bank and on every other site where the same person used the same password. So the bank must be able to check a password without being able to read one.

Picture a fingerprint. Given a finger, anyone can take its print and compare it with the print on file. Given only the print, nobody can make the finger. A **hash function** is the software version: it turns any text into a fixed-length value, the same text always gives the same value, and there is no practical way back from the value to the text. The table stores the hash. At login the server hashes the typed password and compares the two hashes. Python's `hashlib.sha256(b"password").hexdigest()` is a hash function; it is not the kind a password table should use, for the reason two paragraphs down.

Two more ideas turn a plain hash into a password hash.

- **A salt.** Before hashing, the server mixes in a random value made up for this user and stores it next to the hash. Alice and Bob both have the password "password", and their stored values are completely different (gbqBViaYk6… and eg7r3y7J4t…). Without the salt, everyone with the same password would share a hash, and one guess could be tested against the whole table at once.
- **Slowness on purpose.** A guess costs an attacker one hash computation. The Spring Security documentation explains why that matters: "with modern hardware we can perform billions of hash calculations a second", which makes a fast hash such as SHA-256 easy to attack one guess at a time. Password hashes are "intentionally resource-intensive", with a "work factor" that can be raised as hardware gets faster.

Ledger uses **BCrypt**, the standard choice in Spring. A stored value reads like this:

| Part | In Alice's row | Meaning |
|---|---|---|
| `{bcrypt}` | `{bcrypt}` | which algorithm produced the rest |
| `$2a$` | `$2a$` | BCrypt's version marker |
| `10$` | `10$` | the work factor: 2¹⁰ rounds |
| the next 22 characters | `gbqBViaYk6cp7M6GE/hh7u` | the salt |
| the last 31 characters | `QUJfDBTSk.GpbHk0q2oJ6XpysfzaSZ.` | the hash |

The `{bcrypt}` prefix is Spring's convention, documented as `{id}encodedPassword`, and the tool that reads it is the last bean in `SecurityConfig`:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java (the password tool)
  @Bean
  PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
  }
```

A **`PasswordEncoder`** is Spring's interface for "hash this new password" and "does this typed password match this stored value?". The one built here reads the {id} at the front of each stored value and hands the comparison to the right algorithm, so a bank that moves to a newer algorithm later can keep its old rows until each user next logs in.

If you have used Django, its users table works the same way, with pbkdf2_sha256 and a dollar sign at the front of every stored password.

```diagram
{
  "figure": "28.8",
  "type": "sequence",
  "width": 520,
  "caption": "Checking Alice's Basic header: Spring loads her row through Ledger's adapter and lets the PasswordEncoder compare, and the comparison is where the time goes.",
  "look": "Look at message 4: the typed password travels to the encoder and is compared against a hash. Nothing that ever reaches the database contains the word password.",
  "legend": [
    { "role": "backend", "label": "Spring Security and Ledger's code" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "answer" }
  ],
  "actors": [
    { "id": "f", "label": "Basic filter", "role": "backend" },
    { "id": "p", "label": "checker", "sub": "Spring's", "role": "backend" },
    { "id": "u", "label": "adapter", "sub": "Ledger's", "role": "backend" },
    { "id": "db", "label": "users", "sub": "table", "role": "infra", "mono": true },
    { "id": "e", "label": "encoder", "sub": "BCrypt", "role": "backend" }
  ],
  "messages": [
    { "from": "f", "to": "p", "label": "alice, password", "step": 1 },
    { "from": "p", "to": "u", "label": "load(\"alice\")", "mono": true, "step": 2 },
    { "from": "u", "to": "db", "label": "by username", "step": 3 },
    { "from": "db", "to": "p", "label": "{bcrypt}$2a$10$…", "style": "dashed", "mono": true },
    { "from": "p", "to": "e", "label": "matches(…) ≈ 80 ms", "mono": true, "style": "accent", "step": 4 },
    { "from": "e", "to": "f", "label": "true → alice", "mono": true, "style": "dashed" }
  ]
}
```

:::worked What slow costs, and whom
How slow is "slow on purpose" in Ledger, and who pays? We timed five kinds of request against the running lesson-28 server, six times each.

**Solution.**

| Request | Does BCrypt run? | Measured, 6 runs |
|---|---|---|
| `GET /api/bank`, public | no | 2.0–3.1 ms |
| `GET /api/accounts`, no credentials → 401 | no | 2.5–3.0 ms |
| `GET /api/accounts`, `-u alice:password` → 200 | yes, once | 83–90 ms |
| `GET /api/accounts`, `-u alice:nope` → 401 | yes, once | 81–88 ms |
| `GET /api/accounts`, `-u mallory:password` → 401 | yes, against a dummy | 79–83 ms |

Every request that carries credentials costs about 80 ms, right or wrong; a request without credentials costs about 3. Now scale it to the attacker who copied the table. At 80 ms per guess, one processor core tries 12.5 guesses a second. A list of the 10 million most common passwords, on 8 cores, takes 10,000,000 / (12.5 × 8) = 100,000 seconds, about 28 hours, for one user, and the salt means the work starts again for the next user. With a fast hash at a billion guesses a second, the same list would take a hundredth of a second.

Look at the last row: `mallory` does not exist, and her request is as slow as Alice's. For an unknown name Spring still runs a BCrypt check against a made-up value, so a stopwatch cannot tell "no such user" from "wrong password". The documentation would like it slower still: "We recommend that the 'work factor' be tuned to take about one second to verify a password on your system." Ledger keeps the default factor, 10, so that its tests stay fast.
:::

:::keyidea A password is checked, never stored, and slowly
The users table stores a salted BCrypt hash, which can confirm a password and cannot reveal one. Checking costs about 80 ms on purpose, which an honest user pays once per check and an attacker pays for every guess. With HTTP Basic, every single request is a check, which is the main reason lesson 29 exists.
:::

:::yourturn Two failures that look alike
In the trace log, a wrong password for alice produced `Failed to authenticate since password does not match stored value`, and the name mallory produced `Failed to find user 'mallory'`. Yet both callers received the identical 401.

(a) What would an attacker gain if the two replies differed? (b) Look at the adapter. Which line makes sure the unknown name is reported the way Spring expects, and what would change if it returned null instead?
---
(a) A list of valid usernames, one request per name: the first half of every password-guessing attack, and in a bank also a list of who has an account. (b) The orElseThrow line. Spring catches that exception and reports `Bad credentials`, exactly as for a wrong password; the server log keeps the difference for you, the client never sees it. Returning null breaks the interface's promise: Spring then fails with `UserDetailsService returned null, which is an interface contract violation`, a different error from a wrong password, which is precisely the difference the attacker wanted. This is a plausible-looking change an assistant could make while "simplifying" the method.
:::

## The old controller tests need a user too

Lesson 04's controller tests run each controller in a small test container (a web slice) and send it requests such as `GET /api/accounts`, without credentials. Now the guard stands in front of every controller, and those requests would get 401. So the start of this lesson changes five of those test classes (they are course files; you do not edit them) by adding two lines to each:

```java apps/ledger-api/ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java (excerpt)
@WebMvcTest(AccountController.class)
// Lesson 28: a @WebMvcTest slice does not pick up @Configuration classes, so the real filter chain is imported here.
@Import(SecurityConfig.class)
@WithMockUser // …and every request in this class runs as an authenticated user (the endpoints are no longer public)
@Tag("lesson-04")
class AccountControllerTest {
```

`@Import(SecurityConfig.class)` puts Ledger's chain into the small test container, so the tests meet the same guard the real server has.

`@WithMockUser` writes a made-up user on the note before each test (named `user`, with `ROLE_USER`; it "does not have to exist", in the documentation's words), so the requests arrive already identified. BankControllerTest imports the chain and deliberately has no mock user: its passing anonymous request is the proof that the bank's description is public.

`@WithMockUser` comes from a test library that Spring Boot 4 wraps in a starter of its own, `spring-boot-starter-security-test`. With only the bare library, the slices fail with `No qualifying bean of type '…HttpSecurity'`: the starter also brings the setup that gives a slice the chain's builder. Until `SecurityConfig` and that starter exist, these test classes do not even compile, which is the state the lesson starts in.

:::yourturn Forget the mock user
Without running anything, predict: if the `@WithMockUser` line were removed from `AccountControllerTest`, how many of its four tests would fail, and with which status? One of them expects 404 for an account that does not exist. Does it get 404?
---
All four fail, each with "but was: 401" (we ran it). The chain answers before the controller runs, so even the test expecting 404 for a missing account gets 401: the question "does account 99 exist?" is never asked of an anonymous caller. That is the corridor of Figure 28.3 inside a test. (If you try it, restore the file afterwards: in apps/ledger-api, `git checkout -- ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java`.)
:::

:::tryit With your assistant: ask with and without credentials
**Predict first.** With your finished server running (step 8 of the task), you will send four requests: no credentials; `-u alice:password`; `-u alice:nope`; `-u mallory:password`. For each, write down the status, whether it carries `WWW-Authenticate`, and whether it takes about 3 ms or about 80 ms. If you want, ask your assistant for the four curl commands that print the status and the total time; check that what comes back uses `-u` and curl's `-w "%{http_code} %{time_total}"` and nothing that sends a body.

**Where to look.** The first prints 401 with the Basic challenge in a few milliseconds. Alice's is 200; the wrong password and mallory are both 401 with the same challenge, and all three take about 80 ms.

Then try `curl -si localhost:8080/api/bank`: 200, no credentials needed, and no Set-Cookie line anywhere, because the server keeps no session.
:::

## Your task

The start state adds this lesson's two test classes in `ledger-app` and edits the earlier controller tests:

- **SecurityBaselineTest** starts the whole server on a random port and checks, over real HTTP: an anonymous `GET /api/accounts` gets 401 with a `WWW-Authenticate` header; Alice with her password gets 200; a wrong password gets 401; `/api/bank`, Swagger UI and the contract files are public.
- **JpaUserDetailsServiceTest** asks the adapter for alice (roles ROLE_USER and ROLE_ADMIN), checks that bob's stored value starts with {bcrypt}$2 and matches "password" but not "Password", and that an unknown name throws `UsernameNotFoundException`.
- Five earlier controller tests gain `@Import(SecurityConfig.class)` and `@WithMockUser`; `BankControllerTest` gains only the import.

At the start the test run stops while compiling, because `SecurityConfig` and the security test support do not exist yet.

:::recipe Put a guard at the door: users, hashes and a filter chain
Work in `practice/` with the IDE's terminal. Paths below are relative to `practice/apps/ledger-api`.

1. Start the lesson: in the Build tab, press **Start lesson**. This adds and edits the test classes listed above.

2. Move into the server folder:

   ```bash
   cd apps/ledger-api
   ```

3. Add the two starters to `ledger-app/pom.xml`. In its list of dependencies, after the validation starter's entry, add the security starter:

   ```xml apps/ledger-api/ledger-app/pom.xml (after the validation starter)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-security</artifactId>
       </dependency>
   ```

   and, after the `spring-boot-starter-test` entry, the test support:

   ```xml apps/ledger-api/ledger-app/pom.xml (after the test starter)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-security-test</artifactId>
         <scope>test</scope>
       </dependency>
   ```

   The first brings Spring Security into the running server; the second gives the tests `@WithMockUser`. No versions: Spring Boot's list provides them (lesson 08).

4. Create the users table: the file `ledger-core/src/main/resources/db/migration/V6__create_users.sql` with exactly the content listed in "Where Alice and Bob live". Copy the two hashes character for character; they are the only form of the word `password` the bank keeps.

5. Create the entity and the repository in `ledger-core`, in a new folder `ledger-core/src/main/java/dev/ledger/user`:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/user/User.java
   package dev.ledger.user;

   import jakarta.persistence.Column;
   import jakarta.persistence.Entity;
   import jakarta.persistence.GeneratedValue;
   import jakarta.persistence.GenerationType;
   import jakarta.persistence.Id;
   import jakarta.persistence.Table;
   import java.util.Arrays;
   import java.util.List;

   /**
    * A person who can log in. Plain JPA: this class knows nothing about Spring Security — the adapter
    * in ledger-app ({@code JpaUserDetailsService}) translates it into what the framework expects.
    */
   @Entity
   @Table(name = "users")
   public class User {

     @Id
     @GeneratedValue(strategy = GenerationType.IDENTITY)
     private Long id;

     @Column(nullable = false, unique = true, length = 60)
     private String username;

     /** Encoded, never plain: {@code {bcrypt}$2a$10$…}. The prefix names the algorithm. */
     @Column(name = "password_hash", nullable = false, length = 100)
     private String passwordHash;

     @Column(name = "display_name", nullable = false, length = 120)
     private String displayName;

     /** Comma-separated role names without the ROLE_ prefix: {@code USER,ADMIN}. */
     @Column(nullable = false, length = 100)
     private String roles;

     protected User() {
       // JPA
     }

     public User(String username, String passwordHash, String displayName, String roles) {
       this.username = username;
       this.passwordHash = passwordHash;
       this.displayName = displayName;
       this.roles = roles;
     }

     public Long getId() {
       return id;
     }

     public String getUsername() {
       return username;
     }

     public String getPasswordHash() {
       return passwordHash;
     }

     public String getDisplayName() {
       return displayName;
     }

     /** The roles column split into names: "USER,ADMIN" → [USER, ADMIN]. */
     public List<String> getRoles() {
       return Arrays.stream(roles.split(",")).map(String::trim).filter(r -> !r.isEmpty()).toList();
     }
   }
   ```

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/user/UserRepository.java
   package dev.ledger.user;

   import java.util.Optional;
   import org.springframework.data.jpa.repository.JpaRepository;

   public interface UserRepository extends JpaRepository<User, Long> {

     Optional<User> findByUsername(String username);
   }
   ```

   This is the bank's customer list as data: one entity over the table, one lookup by name. (The public four-argument constructor is used by lesson 31's tests.)

6. Create the adapter in `ledger-app`, in a new folder `ledger-app/src/main/java/dev/ledger/security`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/JpaUserDetailsService.java
   package dev.ledger.security;

   import dev.ledger.user.UserRepository;
   import org.springframework.security.core.userdetails.UserDetails;
   import org.springframework.security.core.userdetails.UserDetailsService;
   import org.springframework.security.core.userdetails.UsernameNotFoundException;
   import org.springframework.stereotype.Service;
   import org.springframework.transaction.annotation.Transactional;

   /** The guard's phone line to the customer list: Ledger's User row → Spring's UserDetails. */
   @Service
   public class JpaUserDetailsService implements UserDetailsService {

     private final UserRepository users;

     public JpaUserDetailsService(UserRepository users) {
       this.users = users;
     }

     @Override
     @Transactional(readOnly = true)
     public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
       return users.findByUsername(username)
           .map(user -> org.springframework.security.core.userdetails.User.withUsername(user.getUsername())
               .password(user.getPasswordHash())
               .roles(user.getRoles().toArray(String[]::new))
               .build())
           // Spring deliberately reports this as "Bad credentials" to the caller: never reveal which usernames exist.
           .orElseThrow(() -> new UsernameNotFoundException("No user named " + username));
     }
   }
   ```

   This answers the guard's question "who is alice, and what is on her card?".

7. Create the chain, `ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java`. It is the two listings above, the chain and the password tool, inside this frame:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java (the frame)
   package dev.ledger.security;

   import static org.springframework.security.config.Customizer.withDefaults;

   import org.springframework.context.annotation.Bean;
   import org.springframework.context.annotation.Configuration;
   import org.springframework.security.config.annotation.web.builders.HttpSecurity;
   import org.springframework.security.config.http.SessionCreationPolicy;
   import org.springframework.security.crypto.factory.PasswordEncoderFactories;
   import org.springframework.security.crypto.password.PasswordEncoder;
   import org.springframework.security.web.SecurityFilterChain;

   /** The filter chain, spelled out. Defining this bean replaces Boot's default security. */
   @Configuration(proxyBeanMethods = false)
   public class SecurityConfig {

     // the securityFilterChain method from "Replacing the kit's guard with Ledger's own" (from @Bean to its closing brace)

     // the passwordEncoder method from "Why the table holds no passwords"
   }
   ```

   Before you paste the rule list, say out loud which rule comes last and why. This is the guard: public paths open, everything else needs a known user, credentials read the Basic way, no session.

8. Run the tests this lesson touches:

   ```bash
   ./mvnw -q -B test -Dgroups=lesson-28,lesson-04,lesson-05,lesson-06,lesson-11,lesson-50,lesson-12,lesson-14
   ```

   This runs this lesson's tests and the older tests whose classes it changed. A passing run prints nothing (the builder's run, made verbose, reported 3 tests in ledger-core and 40 in ledger-app, none failing).

   Then start the server the usual way and do the Try-it above; stop it with Ctrl+C:

   ```bash
   ./mvnw -pl ledger-app -am spring-boot:run
   ```

9. Check your work: press **Check my work** at the top of the lesson. The checks run the tests of step 8 and look at the files' shape: the two starters, the V6 table with two real BCrypt hashes and the roles, the entity and repository in `ledger-core` with no security imports, the adapter and the chain in `ledger-app`. (From a terminal: `npm run check -- 28` in the course folder.)
:::

## Takeaways

1. Authentication asks "who are you?" and a failure is a 401 that says how to prove it; authorization asks "may you?" and a failure is a 403; Spring Security answers both in a chain of filters that runs before the sorter, so a refused request never reaches Ledger's code.
2. The security starter alone locks everything behind one generated user; a `SecurityFilterChain` bean replaces that default with Ledger's own rules, read top to bottom with the first match winning and `anyRequest().authenticated()` last, and with no session, so each request proves itself and CSRF protection has nothing to protect.
3. Users live in a table behind a `UserDetailsService`, and their passwords are stored as salted BCrypt hashes that can confirm a password but not reveal one, slow on purpose, with an unknown name refused exactly like a wrong password.

## Suggested reading

- [Spring Security — Servlet architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html): the filter chain with pictures, the printed filter list, and `ExceptionTranslationFilter`'s rule quoted in this lesson; read the first half.
- [Spring Security — Authorize HTTP requests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html): first-match-wins rules, and "Favor permitAll over ignoring", which is why Swagger UI is permitted rather than left out of the chain.
- [Spring Security — Password storage](https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html): the short history of password storage at the top is the best explanation of why hashes must be slow; then `{id}encodedPassword`.
- [Spring Boot — Spring Security](https://docs.spring.io/spring-boot/reference/web/spring-security.html): what the kit fits by default, and which beans of yours make it back off.
- [Spring Security — Testing method security](https://docs.spring.io/spring-security/reference/servlet/test/method.html): what `@WithMockUser` puts on the note by default; look it up when a test needs a different user.
