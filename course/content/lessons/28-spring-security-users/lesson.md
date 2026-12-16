---
id: "28"
slug: "28-spring-security-users"
title: "Spring Security fundamentals and users"
phase: 5
minutes: 75
concepts:
  - { name: "Spring Security — Servlet architecture (filters, FilterChainProxy, SecurityFilterChain)", url: "https://docs.spring.io/spring-security/reference/servlet/architecture.html" }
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
figures: 5
---

:::questions
1. **Same request, three answers.** `curl localhost:8080/api/accounts` gets `401` with an empty body and `WWW-Authenticate: Basic realm="Realm", charset="UTF-8"`. Add `-u alice:password` and you get Alice's and Bob's accounts. Delete one line, `.httpBasic(withDefaults())`, and *both* requests get `403`. Who chooses between 401 and 403, and why does deleting that line lock Alice out too?
2. **Eighty milliseconds.** On our machine `GET /api/accounts` with Alice's credentials took 80–91 ms; the anonymous `GET /api/bank` took 2–3 ms. Both hit an in-memory database. Where do the extra 80 ms go, and why is that on purpose?
3. **Mallory looks like Alice.** A wrong password for `alice` and any password for a user `mallory` who does not exist get byte-identical `401` responses. The server log tells them apart: `password does not match stored value` versus `Failed to find user 'mallory'`. Why is the client not told?

*Write a guess for each before you read on. The first answer is a filter that never ran. The second is a hash that is slow by design. The third is a rule about what an attacker may learn.*
:::

## Where Ledger stands: everything works, for everyone

Four phases have built one working bank: a Spring Boot reactor with hand-written controllers and `ProblemDetail` errors (lessons 01–08), Alice's and Bob's accounts in H2 with transactional deposits, transfers and history (09–14), the Angular app that drives them through the dev proxy (15–22), and one OpenAPI contract that generates both tiers (23–27).

None of it asks who is calling. Against the lesson-27 server, with no credentials of any kind:

```text
$ curl -si -X POST localhost:8080/api/transfers -H 'Content-Type: application/json' \
    -d '{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}'
HTTP/1.1 201
{"reference":"LDG-EE71-1","fromAccountId":1,"toAccountId":2,"amount":"40.00",…,"fromBalanceAfter":"60.00","toBalanceAfter":"90.00"}
```

Anyone who can reach port 8080 can move Alice's money. Phase 5 fixes that in four steps: this lesson makes the server ask *who are you?* (users, passwords, the filter chain); lesson 29 replaces the password on every request with a signed token; lesson 30 gives the Angular app a login page; lesson 31 asks *may you?*, so Bob cannot spend Alice's money. Figure 28.1 shows where the new piece sits.

```diagram
{
  "figure": "28.1",
  "caption": "Phase 5 puts a security layer in front of every controller Ledger already has; this lesson builds its first version.",
  "look": "Look at the arrow from the dev proxy: it used to end at `ledger-app`, and now every request meets the security filter chain first. Nothing behind it changes in this lesson.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "Angular" },
    { "role": "backend", "label": "Spring Boot / Express" },
    { "role": "build", "label": "Build tooling" },
    { "role": "infra", "label": "Database" },
    { "state": "current", "label": "this lesson" },
    { "state": "active", "label": "phase 5" },
    { "state": "built", "label": "phases 1–4" },
    { "state": "muted", "label": "later" },
    { "line": "dashed", "label": "generates code" }
  ],
  "groups": [
    { "label": "apps/ledger-web", "nodes": ["web", "proxy", "client", "auth", "e2e"], "role": "frontend" },
    { "label": "apps/ledger-api", "nodes": ["security", "app", "core", "flyway", "h2", "contract", "pom"], "role": "backend" }
  ],
  "nodes": [
    { "id": "web", "label": "Angular app", "sub": "components · forms", "role": "frontend", "state": "built", "x": 20, "y": 40, "w": 150, "h": 46 },
    { "id": "proxy", "label": "Dev proxy", "sub": "/api → :8080", "role": "frontend", "state": "built", "x": 20, "y": 108, "w": 150, "h": 40 },
    { "id": "client", "label": "Generated client", "sub": "libs/api-client", "role": "frontend", "state": "built", "x": 20, "y": 168, "w": 150, "h": 40 },
    { "id": "auth", "label": "Login · guard", "sub": "lesson 30", "role": "frontend", "state": "active", "x": 20, "y": 226, "w": 150, "h": 40 },
    { "id": "e2e", "label": "Playwright e2e", "role": "frontend", "state": "muted", "x": 20, "y": 284, "w": 150, "h": 32 },
    { "id": "notify", "label": "Express notifications", "sub": ":3001", "role": "backend", "state": "muted", "x": 195, "y": 40, "w": 145, "h": 46 },
    { "id": "spec", "label": "OpenAPI contract", "sub": "libs/api-contract", "role": "build", "state": "built", "x": 195, "y": 168, "w": 145, "h": 40 },
    { "id": "nx", "label": "Nx workspace", "role": "build", "state": "muted", "x": 195, "y": 284, "w": 145, "h": 32 },
    { "id": "security", "label": "Security filter chain", "sub": "users · lessons 28–31", "role": "backend", "state": "current", "x": 370, "y": 40, "w": 135, "h": 46 },
    { "id": "app", "label": "ledger-app", "sub": "controllers", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 108, "w": 135, "h": 40 },
    { "id": "core", "label": "ledger-core", "sub": "entities · services", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 168, "w": 135, "h": 40 },
    { "id": "flyway", "label": "Flyway", "role": "infra", "state": "built", "x": 370, "y": 222, "w": 64, "h": 28 },
    { "id": "h2", "label": "H2", "role": "infra", "state": "built", "x": 441, "y": 222, "w": 64, "h": 28 },
    { "id": "contract", "label": "ledger-contract", "role": "backend", "state": "built", "mono": true, "x": 370, "y": 256, "w": 135, "h": 28 },
    { "id": "pom", "label": "Parent POM + mvnw", "role": "build", "state": "built", "x": 370, "y": 290, "w": 135, "h": 28 }
  ],
  "edges": [
    { "from": "web", "to": "proxy", "label": "/api/**", "mono": true },
    { "from": "proxy", "to": "security", "label": "HTTP :8080", "via": [ { "x": 355, "y": 128 }, { "x": 355, "y": 63 } ], "labelPos": 0.25 },
    { "from": "security", "to": "app", "label": "if allowed" },
    { "from": "app", "to": "core", "label": "calls" },
    { "from": "spec", "to": "client", "style": "dashed" }
  ]
}
```

## Every request now passes a row of filters first

A **servlet filter** is code that Tomcat runs around a request before it reaches Spring MVC's `DispatcherServlet`, and can stop it there. If you know Python web frameworks, it is WSGI or ASGI middleware. The docs put it in one sentence: "Spring Security's Servlet support is based on Servlet Filters". Tomcat holds one filter, a `DelegatingFilterProxy`, which hands each request to a Spring bean called **`FilterChainProxy`**, which in turn runs the filters of the **`SecurityFilterChain`** that matches the request. You never write those filters. You describe the chain, and Spring Security builds and orders them.

Adding `spring-boot-starter-security` to `ledger-app` alone is enough to change everything: "If Spring Security is on the classpath, then web applications are secured by default", with a single user whose random password is printed at startup as `Using generated security password: …`. Ledger replaces that default with its own chain. "To completely switch off the default web application security configuration … add a bean of type `SecurityFilterChain`":

```java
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

  @Bean
  PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
  }
}
```

Each **`HttpSecurity`** method adds, configures or removes filters, and takes a lambda (a `Customizer`). In Spring Security 7 that is the only form (`javap` on 7.1.2 shows no `and()`), so tutorials that chain `.httpBasic().and()` no longer compile. **`withDefaults()`** is the customizer that changes nothing. **`STATELESS`** means no HTTP session, so every request must prove itself. **CSRF** protection defends session cookies against forged cross-site requests; with no cookie it has nothing to protect, so it is off and the chain has no `CsrfFilter`.

**`authorizeHttpRequests`** is the rule list: "`AuthorizationFilter` processes these pairs in the order listed, applying only the first match to the request". So the public paths come first and `anyRequest().authenticated()` closes the list. With the security logger at `DEBUG`, startup prints the twelve filters this bean built:

```text
Will secure any request with filters: DisableEncodeUrlFilter, WebAsyncManagerIntegrationFilter,
SecurityContextHolderFilter, HeaderWriterFilter, LogoutFilter, BasicAuthenticationFilter, RequestCacheAwareFilter,
SecurityContextHolderAwareRequestFilter, AnonymousAuthenticationFilter, SessionManagementFilter,
ExceptionTranslationFilter, AuthorizationFilter
```

Figure 28.2 keeps the six that matter for `GET /api/accounts`.

```diagram
{
  "figure": "28.2",
  "caption": "`GET /api/accounts` now crosses twelve security filters before `DispatcherServlet`; six of them decide its fate.",
  "look": "Look at the order: the filter that reads credentials runs before the one that fills in `anonymousUser`, and the one that turns failures into responses wraps the one that says no.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "infra", "label": "servlet container" },
    { "role": "backend", "label": "Spring Security / Spring MVC" }
  ],
  "layers": [
    { "label": "Tomcat :8080", "sub": "GET /api/accounts", "role": "infra" },
    { "label": "FilterChainProxy", "sub": "picks the SecurityFilterChain bean", "role": "backend", "mono": true },
    { "label": "SecurityContextHolderFilter (3/12)", "sub": "starts with an empty SecurityContext", "role": "backend", "mono": true },
    { "label": "BasicAuthenticationFilter (6/12)", "sub": "reads Authorization: Basic …", "role": "backend", "mono": true, "accent": true },
    { "label": "AnonymousAuthenticationFilter (9/12)", "sub": "fills an empty context with anonymousUser", "role": "backend", "mono": true },
    { "label": "ExceptionTranslationFilter (11/12)", "sub": "turns a refusal into 401 or 403", "role": "backend", "mono": true },
    { "label": "AuthorizationFilter (12/12)", "sub": "first matching rule: authenticated()?", "role": "backend", "mono": true },
    { "label": "DispatcherServlet → AccountController", "role": "backend", "mono": true }
  ]
}
```

:::keyidea Security happens before your code
A request that fails security never reaches `AccountController` or anything below it. The filter chain is a row of checkpoints in the corridor to the vault, and each checkpoint either stamps the visitor's badge or turns them back. The badge is the **`SecurityContext`**, and everything below is about who writes on it and who reads it.
:::

## Two questions, two kinds of filter

Spring Security separates **authentication**, *who are you?*, from **authorization**, *may you do this?*. Authentication filters write an **`Authentication`**, the identity plus its **granted authorities** (strings such as `ROLE_USER`), into the request's `SecurityContext`; `AuthorizationFilter` reads it. Here the only authenticator is `BasicAuthenticationFilter`, which checks an `Authorization: Basic …` header, `username:password` in Base64 (`alice:password` is `YWxpY2U6cGFzc3dvcmQ=`). `AnonymousAuthenticationFilter` makes "nobody" an explicit identity, `anonymousUser` with `ROLE_ANONYMOUS`, which rules can refuse.

We ran both requests with the logger `org.springframework.security` at `TRACE`. Figure 28.3 shows what the context held after each step, in the words of the log.

```diagram
{
  "figure": "28.3",
  "caption": "The `SecurityContext` of two requests for `/api/accounts`, snapshot by snapshot: the same filters run for both, and one entry decides the outcome.",
  "look": "Look at panel (b): only the request that carried a Basic header gets an identity from `BasicAuthenticationFilter`. In (c) the anonymous one is given `anonymousUser`, which is still an identity, just not an authenticated user.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "backend", "label": "SecurityContext contents" },
    { "role": "failure", "label": "refused" },
    { "box": "dashed", "label": "empty" }
  ],
  "panels": [
    { "title": "(a) after `SecurityContextHolderFilter`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "anon", "label": "curl (no header)", "sub": "Null authentication", "role": "backend", "dashed": true, "x": 0, "y": 0, "w": 240, "h": 44 },
        { "id": "alice", "label": "curl -u alice:password", "sub": "Null authentication", "role": "backend", "dashed": true, "x": 280, "y": 0, "w": 240, "h": 44 }
      ] } },
    { "title": "(b) after `BasicAuthenticationFilter`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "anon", "label": "curl (no header)", "sub": "no header: nothing to check", "role": "backend", "dashed": true, "x": 0, "y": 0, "w": 240, "h": 44 },
        { "id": "alice", "label": "alice", "sub": "ROLE_ADMIN, ROLE_USER", "role": "backend", "mono": true, "accent": true, "x": 280, "y": 0, "w": 240, "h": 44 }
      ] } },
    { "title": "(c) after `AnonymousAuthenticationFilter`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "anon", "label": "anonymousUser", "sub": "ROLE_ANONYMOUS", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 0, "w": 240, "h": 44 },
        { "id": "alice", "label": "alice", "sub": "already authenticated: untouched", "role": "backend", "mono": true, "x": 280, "y": 0, "w": 240, "h": 44 }
      ] } },
    { "title": "(d) `AuthorizationFilter`: `anyRequest().authenticated()`", "spec": { "type": "boxes",
      "nodes": [
        { "id": "anon", "label": "denied → 401", "sub": "AuthorizationDeniedException", "role": "failure", "accent": true, "x": 0, "y": 0, "w": 240, "h": 44 },
        { "id": "alice", "label": "granted → 200", "sub": "AccountController runs", "role": "backend", "x": 280, "y": 0, "w": 240, "h": 44 }
      ] } }
  ]
}
```

:::worked Alice's request, line by line
Trace `curl -u alice:password localhost:8080/api/accounts` through the `TRACE` log. Which filter does what, and what does the context hold at the end?

**Solution.** The log lines, shortened to the part after the logger name:

| Filter | Log line | `SecurityContext` |
|---|---|---|
| `FilterChainProxy` | `Securing GET /api/accounts` | — |
| `BasicAuthenticationFilter` | `Found username 'alice' in Basic Authorization header` | empty |
| `DaoAuthenticationProvider` | `Authenticated user` | — |
| `BasicAuthenticationFilter` | `Set SecurityContextHolder to UsernamePasswordAuthenticationToken [… Username=alice …, Granted Authorities=[ROLE_ADMIN, ROLE_USER …]]` | alice |
| `AnonymousAuthenticationFilter` | `Did not set SecurityContextHolder since already authenticated …` | alice |
| `AuthorizationFilter` | `Checking authorization on GET /api/accounts using … AuthenticatedAuthorizationManager` | alice |
| `FilterChainProxy` | `Secured GET /api/accounts` | alice |

The response was `200` with Alice's and Bob's accounts. Your log will also show `FactorGrantedAuthority [authority=FACTOR_PASSWORD, …]` among the authorities: Spring Security 7's record of *how* the user proved who they are, which Ledger's rules ignore.
:::

## 401 and 403 are written by the same filter

The anonymous request in Figure 28.3(d) was refused by `AuthorizationFilter`, which throws an exception. **`ExceptionTranslationFilter`** sits just before it and catches it. Its rule, from the docs: "If the user is not authenticated or it is an `AuthenticationException`, then *Start Authentication*. Otherwise, if it is an `AccessDeniedException`, then *Access Denied*." Starting authentication means calling the chain's **`AuthenticationEntryPoint`**, whose job is to tell the client how to log in. `httpBasic(withDefaults())` registers `BasicAuthenticationEntryPoint`, which answers `401 Unauthorized` with the challenge header:

```text
$ curl -si localhost:8080/api/accounts | head -2
HTTP/1.1 401
WWW-Authenticate: Basic realm="Realm", charset="UTF-8"
```

**401** means "I do not know who you are; here is how to tell me". **403 Forbidden** means "I know who you are, and the answer is no". When no authentication mechanism registers an entry point, Spring falls back to one that sends 403 for everyone. We removed the `httpBasic` line and restarted (Figure 28.4).

```diagram
{
  "figure": "28.4",
  "caption": "With `httpBasic` the chain can both read credentials and ask for them; without it, it can do neither, and every refusal becomes 403.",
  "look": "Look at Alice's row on the right: her correct password is refused, because the filter that would have read the header no longer exists, so she arrives as `anonymousUser`.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "allowed" },
    { "role": "failure", "label": "refused" }
  ],
  "left": { "title": "with `.httpBasic(withDefaults())`", "spec": { "type": "boxes",
    "nodes": [
      { "id": "a", "label": "no credentials", "sub": "401 + WWW-Authenticate", "role": "failure", "x": 0, "y": 0, "w": 230, "h": 44 },
      { "id": "b", "label": "-u alice:password", "sub": "200, two accounts", "role": "backend", "mono": true, "x": 0, "y": 60, "w": 230, "h": 44 }
    ] } },
  "right": { "title": "line deleted", "spec": { "type": "boxes",
    "nodes": [
      { "id": "a", "label": "no credentials", "sub": "403, no challenge", "role": "failure", "x": 0, "y": 0, "w": 230, "h": 44 },
      { "id": "b", "label": "-u alice:password", "sub": "403: header never read", "role": "failure", "mono": true, "accent": true, "x": 0, "y": 60, "w": 230, "h": 44 }
    ] } }
}
```

:::trap 403 is not "you are not logged in"
A 403 for a request that carried no credentials almost always means the chain has no entry point, not that the user lacks a permission. A client that treats 403 as "go to the login page" loops forever. Ledger's rule from here on: 401 means authenticate, 403 means authenticated and not allowed (lesson 31).
:::

:::yourturn Order the rules
A teammate "simplifies" the rule list to `.anyRequest().authenticated()` followed by `.requestMatchers("/api/bank").permitAll()`. (a) What happens when the application starts? (b) If Spring accepted the list anyway, what would `GET /api/bank` without credentials return, and why?

---

(a) It does not start: building the chain throws `IllegalStateException: Can't configure requestMatchers after anyRequest`, a message compiled into `spring-security-config` 7.1.2. (b) `401`. Rules are applied first-match-wins, `anyRequest()` matches everything, so `/api/bank` would require authentication and its `permitAll` would never be consulted. The fixed order (specific rules first, `anyRequest` last) is the reason for the exception.
:::

## Users live in a table; passwords never do

`BasicAuthenticationFilter` found a username and a password; something has to say whether they are right. Spring Security's answer is a chain of small interfaces, shown in Figure 28.5. The filter calls an **`AuthenticationManager`** (`ProviderManager`), which asks each **`AuthenticationProvider`**; the one for username and password, `DaoAuthenticationProvider`, needs two things from you. A **`UserDetailsService`** loads a user by name, and a **`PasswordEncoder`** compares the typed password with the stored one. "To also switch off the UserDetailsService configuration, add a bean of type UserDetailsService", so declaring ours also removes Boot's generated user.

```diagram
{
  "figure": "28.5",
  "caption": "Checking Alice's Basic header: Spring's provider loads her row through your `UserDetailsService` and lets the `PasswordEncoder` compare, and the comparison is where the time goes.",
  "look": "Look at message 4: the plain password travels to the encoder and is compared against a hash; nothing in the database ever holds the word password.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Spring Security / your code" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "f", "label": "Basic filter", "role": "backend" },
    { "id": "p", "label": "DaoAuth…", "sub": "provider", "role": "backend" },
    { "id": "u", "label": "JpaUser…", "sub": "your adapter", "role": "backend" },
    { "id": "db", "label": "users", "sub": "H2 table", "role": "infra", "mono": true },
    { "id": "e", "label": "encoder", "sub": "{bcrypt}", "role": "backend" }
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

The users go in the database through a new Flyway migration in `ledger-core`, the sixth since lesson 10:

```sql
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

`dev.ledger.user.User` is a plain JPA entity over that table, with a `getRoles()` that splits `"USER,ADMIN"` into a list, and `UserRepository extends JpaRepository<User, Long>` adds one derived query, `Optional<User> findByUsername(String username)` (lesson 09's naming rule). Neither knows Spring Security exists; that keeps `ledger-core` free of it. The translation lives in `ledger-app`:

```java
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

Two names collide here: Ledger's entity is `dev.ledger.user.User`, and Spring's `UserDetails` implementation is also called `User`, hence the fully qualified builder. **`roles("USER", "ADMIN")`** prefixes each name, giving the authorities `ROLE_USER` and `ROLE_ADMIN` seen in the trace.

The stored value `{bcrypt}$2a$10$gbqB…` has two parts. The docs' storage format is `{id}encodedPassword`: the **`{id}`** names the algorithm, and **`DelegatingPasswordEncoder`**, which `createDelegatingPasswordEncoder()` returns, reads it to pick the right checker, so a future move to another algorithm needs no data migration. After it comes a **BCrypt** hash: `$2a$` is the BCrypt version, `10` is the **cost** (2¹⁰ rounds of key expansion), and the rest is a random salt and the hash. To check a password, the encoder hashes the typed one with the same salt and compares.

:::worked Where the 80 ms go
Time five kinds of request against the running lesson-28 server, six times each, with `curl -w "%{time_total}"`.

**Solution.**

| Request | BCrypt runs? | Measured (6 runs) |
|---|---|---|
| `GET /api/bank`, public | no | 2.0–3.1 ms |
| `GET /api/accounts`, anonymous → 401 | no | 2.5–3.0 ms |
| `GET /api/accounts`, `-u alice:password` → 200 | yes, once | 83–90 ms |
| `GET /api/accounts`, `-u alice:nope` → 401 | yes, once | 81–88 ms |
| `GET /api/accounts`, `-u mallory:password` → 401 | yes, against a dummy hash | 79–83 ms |

Look at the last two rows: a wrong answer costs as much as a right one; only a request *without* credentials is cheap. For a user who does not exist, `DaoAuthenticationProvider` checks the password against a dummy hash anyway (its private `mitigateAgainstTimingAttack`), so a stopwatch cannot tell "no such user" from "wrong password". The docs want it slower still: "We recommend that the 'work factor' be tuned to take about one second to verify a password on your system." Ledger keeps strength 10 for a fast dev loop.
:::

:::keyidea Slow on purpose
A password hash is the one piece of code you want to be slow. An honest user pays 80 ms once per login; someone who has stolen the `users` table must pay 80 ms per guess per core. Lesson 29 exists partly because of this column: with Basic, every single request is a login.
:::

:::yourturn A stolen table
Someone copies the `users` table. (a) At 80 ms per check, how many guesses per second can one core try against Alice's hash? (b) How long does a list of the 10 million most common passwords take on 8 cores? (c) Why can the attacker not test one guess against Alice and Bob at once?

---

(a) 1 / 0.080 s = 12.5 guesses per second. (b) 10,000,000 / (12.5 × 8) = 100,000 s, about 28 hours, for *one* user. A fast unsalted hash at, say, a billion guesses per second would take a hundredth of a second. (c) Each hash has its own random salt (`gbqBViaYk6cp7M6GE/hh7u…` for Alice, `eg7r3y7J4t9E8Nmr6frYku…` for Bob), so the same guess produces a different hash per user; every guess must be recomputed per user. That is why both demo users have the same password and different hashes.
:::

:::tryit Ask with and without a badge
Start the backend (`npx nx serve ledger-api`) and run, from any directory:
`curl -si localhost:8080/api/accounts | head -3`, then `curl -s -o /dev/null -w "%{http_code} %{time_total}\n" -u alice:password localhost:8080/api/accounts`, then the same with `-u alice:nope` and with `-u mallory:password`.

**Predict first.** The status of each, which one carries `WWW-Authenticate`, and which of the four are slow.

**Where to look.** The first prints `HTTP/1.1 401` and the challenge `WWW-Authenticate: Basic realm="Realm", charset="UTF-8"`, in a few milliseconds. The other three all take about 80 ms: Alice's `200` and both wrong ones, `401` with the same challenge, mallory included. For the reason behind the last two, restart with `--logging.level.org.springframework.security=TRACE` appended to the run arguments (`-Dspring-boot.run.arguments=…`) and read the `DaoAuthenticationProvider` lines.
:::

:::yourturn Two failures that look alike
In the `TRACE` log, the wrong password produced `Failed to authenticate since password does not match stored value` and mallory produced `Failed to find user 'mallory'`, yet both responses were the same 401. (a) What would an attacker gain if the responses differed? (b) Which line of `JpaUserDetailsService` would leak the difference if it returned `null` instead of throwing?

---

(a) A list of valid usernames, the first half of every password-guessing attack, from a single request per name. (b) The `.orElseThrow(...)`. The contract of `UserDetailsService` is to throw `UsernameNotFoundException`; `DaoAuthenticationProvider` then reports `Bad credentials` exactly as for a wrong password (the log shows `Authentication failed with provider DaoAuthenticationProvider since Bad credentials` for both). Returning `null` breaks that contract: the provider then throws `InternalAuthenticationServiceException` with the message `UserDetailsService returned null, which is an interface contract violation`, a different failure from a wrong password.
:::

## The old controller tests need a user too

Lesson 04's `@WebMvcTest` slices call `/api/accounts` without credentials, and now they meet the chain. The start of this lesson edits five of them (check files are course-owned) and adds two annotations:

```java
@WebMvcTest(AccountController.class)
// Lesson 28: a @WebMvcTest slice does not pick up @Configuration classes, so the real filter chain is imported here.
@Import(SecurityConfig.class)
@WithMockUser // …and every request in this class runs as an authenticated user (the endpoints are no longer public)
@Tag("lesson-04")
class AccountControllerTest {
```

**`@Import(SecurityConfig.class)`** puts Ledger's chain into the slice; without it Boot's default chain applies, CSRF included, and every `POST` gets 403. **`@WithMockUser`** fills the `SecurityContext` before each test with a user that "does not have to exist", named `user`, authority `ROLE_USER`. `BankControllerTest` imports the chain without `@WithMockUser`: its anonymous `200` proves `/api/bank` is public.

`@WithMockUser` lives in `spring-security-test`, but in Boot 4 that library alone fails the slices with `No qualifying bean of type '…HttpSecurity'`; **`spring-boot-starter-security-test`** adds the auto-configuration that provides one. Until `SecurityConfig` and this starter exist, the edited tests do not compile.

:::yourturn Forget the mock user
Delete the `@WithMockUser` line from `AccountControllerTest` and run `./mvnw -q -B test -Dgroups=lesson-04`. Predict how many of its four tests fail and with which status. Then restore the file with `git checkout -- ledger-app/src/test/java/dev/ledger/account/AccountControllerTest.java`.

---

All four fail, each with `expected: 200` (or `201`, `404`) `but was: 401`. The imported chain's `BasicAuthenticationEntryPoint` answers before the controller runs, so even the test expecting a 404 for a missing account gets 401: security is decided before the question "does account 99 exist" is ever asked.
:::

## Your task

:::recipe
Work in `apps/ledger-api`. The start state does not compile: five controller tests now reference `SecurityConfig` and `@WithMockUser`.

1. **Dependencies** in `ledger-app/pom.xml`: `org.springframework.boot:spring-boot-starter-security`, and `spring-boot-starter-security-test` with `<scope>test</scope>`. No versions: Boot's BOM manages both.
2. **Migration:** `ledger-core/src/main/resources/db/migration/V6__create_users.sql` as listed, with the two BCrypt hashes exactly as shown.
3. **Entity and repository** in `ledger-core`, package `dev.ledger.user`: `User` (`@Entity @Table(name = "users")`, fields `id`, `username`, `passwordHash` mapped to `password_hash`, `displayName` to `display_name`, `roles`; a protected no-arg constructor for JPA and a public `User(String username, String passwordHash, String displayName, String roles)`, which lesson 31's tests call; `getRoles()` returning the trimmed, non-empty parts of the CSV) and `UserRepository` with `findByUsername`.
4. **Adapter:** `ledger-app/src/main/java/dev/ledger/security/JpaUserDetailsService.java` as listed.
5. **Chain:** `ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java` as listed (imports: `HttpSecurity`, `SessionCreationPolicy`, `SecurityFilterChain`, `PasswordEncoderFactories`, `PasswordEncoder`, and `static org.springframework.security.config.Customizer.withDefaults`).
6. **Run:** `./mvnw -q -B test -Dgroups=lesson-28,lesson-04,lesson-05,lesson-06,lesson-11,lesson-12,lesson-14`, then the Try-it above.
7. Press **Check my work**, or run `npm run check -- 28 --repo practice` from the course root.
:::

Checked: the step-6 command at the solution, with `-q` dropped, prints `Tests run: 3` for `ledger-core` and `Tests run: 40` for `ledger-app`, 0 failures (with `-q` a passing run prints no test summary); the structural check prints 30 ✔. Against the running solution: `/api/bank`, `/swagger-ui/index.html`, `/openapi/ledger-api.yaml`, `/v3/api-docs` → `200` anonymously; `/api/accounts`, `/api/accounts/1`, `/api/transfers` → `401`.

The automated checks run `SecurityBaselineTest`, `JpaUserDetailsServiceTest` and the earlier slices, and check the files' shape.

:::answers
1. `ExceptionTranslationFilter` chooses. When `AuthorizationFilter` refuses an unauthenticated request, it calls the chain's entry point; `httpBasic` registers one that answers 401 with the Basic challenge. Delete the line and two things go: the entry point, so the fallback answers 403, and `BasicAuthenticationFilter` itself, so Alice's header is never read and she arrives as `anonymousUser`, refused like everyone else.
2. In BCrypt. Every request with credentials, right or wrong, makes `DaoAuthenticationProvider` call `PasswordEncoder.matches`, which recomputes a cost-10 BCrypt hash, about 80 ms here; for an unknown user it hashes against a dummy. It is slow so that an attacker with the stored hashes can test only about 12 guesses per second per core.
3. Because a different answer would tell an attacker which usernames exist. `JpaUserDetailsService` throws `UsernameNotFoundException`, and `DaoAuthenticationProvider` reports it as `Bad credentials`, the same as a wrong password, after a dummy BCrypt check that makes it take the same time; only the server log keeps the difference.

*Spring Security decides before your code runs; tell clients how to log in, never which half they got wrong.*
:::

## Takeaways

1. A `SecurityFilterChain` bean replaces Boot's default security; its filters run before `DispatcherServlet`, authentication filters write an `Authentication` into the `SecurityContext`, and `AuthorizationFilter` applies the first matching rule.
2. `ExceptionTranslationFilter` turns refusals into 401 through the entry point (here `httpBasic`'s) or 403 through access denied; a chain with no entry point answers 403 to everyone.
3. Users live in a table as `{bcrypt}` hashes behind a `UserDetailsService`; BCrypt is slow on purpose, and unknown users fail exactly like wrong passwords.

## Suggested reading

- [Spring Security — Servlet architecture](https://docs.spring.io/spring-security/reference/servlet/architecture.html): the figures of `DelegatingFilterProxy`, `FilterChainProxy` and `SecurityFilterChain`, the printed filter list, and `ExceptionTranslationFilter`'s pseudocode quoted above.
- [Spring Security — Authorize HTTP requests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html): first-match-wins rules, and the section "Favor permitAll over ignoring", which is why Swagger UI is permitted rather than ignored.
- [Spring Security — Password storage](https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html): `{id}encodedPassword`, `DelegatingPasswordEncoder`, and the one-second work-factor advice.
- [Spring Boot — Spring Security](https://docs.spring.io/spring-boot/reference/web/spring-security.html): the generated password, and which beans make Boot's defaults back off.
- [Spring Security — Testing method security](https://docs.spring.io/spring-security/reference/servlet/test/method.html): what `@WithMockUser` puts in the context by default.
