---
id: "31"
slug: "31-authorization-ownership"
title: "Authorization: ownership and method security"
phase: 5
minutes: 90
concepts:
  - { name: "Spring Security — Method security", url: "https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html" }
  - { name: "Spring Security — Resource server JWT: configuring authorization", url: "https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html#oauth2resourceserver-jwt-authorization" }
  - { name: "Spring Security — Testing JWT with MockMvc", url: "https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/oauth2.html#testing-jwt" }
  - { name: "Spring Security — Multi-factor authentication (factor authorities)", url: "https://docs.spring.io/spring-security/reference/servlet/authentication/mfa.html" }
files:
  - "apps/ledger-api/ledger-core/src/main/resources/db/migration/V7__accounts_owner_user.sql"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountAccessDeniedException.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionQueryService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/CurrentUser.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/account/AccountController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transfer/TransferController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/transaction/TransactionController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/admin/AdminAccountsController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java"
  - "libs/api-contract/openapi/ledger-api.yaml"
prereqs: ["30", "29", "28", "25", "12", "10"]
figures: 6
---

:::questions
1. **The account that is not there.** Logged in as Bob, `GET /api/accounts/2` answers 200 with his account. `GET /api/accounts/1` answers `404` with `"detail":"No account with id 1"`, the same body, word for word, as `GET /api/accounts/999`. Account 1 is Alice's and certainly exists. Why does the server pretend otherwise, rather than answer 403?
2. **But the transfer says 403.** Bob posts a 40.00 transfer from account 1 to his account 2 and gets `403` with `"detail":"Account 1 does not belong to bob"`. From account 999 he gets 404. Does that not give away exactly what the GET hid?
3. **Missing in one test, present in the app.** Remove `proxyTargetClass = true` from `@EnableMethodSecurity`. The six end-to-end `OwnershipTest`s still pass, Alice still lists every account at `/api/admin/accounts`, but `AdminAccountsControllerTest` gets `404` for that same endpoint. Why only there?

*Guess first. The first answer is about what a status code tells a stranger. The second is about what a transfer must reveal anyway. The third is about the object Spring wraps around a controller, and who decides what kind it is.*
:::

Lessons 29 and 30 taught Ledger who is calling: every request carries a JWT whose `sub` is `alice` or `bob`. Knowing who is not deciding what. Log in as Bob at the end of lesson 30 and the accounts page shows his 50.00 and Alice's 100.00, because `AccountService.listAccounts()` still returns every row; Bob could also deposit into account 1, read its history and move Alice's money to himself. This lesson adds **authorization**, the question after "who are you": "may you do this?". It comes in two kinds. **Ownership** depends on the row: account 1 belongs to Alice. A **role** depends only on the caller: Alice is an `ADMIN`, so she may list every account in the bank. The example carried through is Alice versus Bob: what Bob may see, what he may move, and what only Alice may list. Figure 31.1 shows the change at the first endpoint.

```diagram
{
  "figure": "31.1",
  "caption": "The same request with the same token answers differently after this lesson, because the account list is now filtered by the caller in the database query itself.",
  "look": "Look at what is missing on the right: Alice's row never leaves the database for Bob's request. Nothing filters it out afterwards in Java; the SQL never selects it.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Bob's account" },
    { "role": "failure", "label": "Alice's account, shown to Bob" }
  ],
  "left": { "title": "lesson 30: Bob's `GET /api/accounts`", "spec": { "type": "boxes", "nodes": [
    { "id": "q", "label": "findAll…()", "role": "neutral", "mono": true, "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "a", "label": "1 · Alice · 100.00", "role": "failure", "mono": true, "x": 0, "y": 60, "w": 200, "h": 34 },
    { "id": "b", "label": "2 · Bob · 50.00", "role": "backend", "mono": true, "x": 0, "y": 104, "w": 200, "h": 34 } ],
    "edges": [ { "from": "q", "to": "a", "label": "both rows" } ] } },
  "right": { "title": "lesson 31: the same request", "spec": { "type": "boxes", "nodes": [
    { "id": "q", "label": "…ByOwnerUserId(2)", "role": "neutral", "mono": true, "accent": true, "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "b", "label": "2 · Bob · 50.00", "role": "backend", "mono": true, "x": 0, "y": 60, "w": 200, "h": 34 } ],
    "edges": [ { "from": "q", "to": "b", "label": "one row" } ] } }
}
```

## An account cannot be someone's until the table says whose

Ownership is a fact about each row, so it has to live in the row. The `accounts` table from lesson 10 has `id`, `owner_name`, `balance`, `opened_at` and lesson 13's `version`. `owner_name` is display text, "Alice", and nothing links it to the `users` table of lesson 28, whose rows are `1 alice USER,ADMIN` and `2 bob USER`. The link is a new column, `owner_user_id`, a **foreign key** to `users.id`: the database itself refuses a value that names no user.

The table already has rows, which makes the obvious migration fail. Flyway runs each migration once against whatever data exists, so `V7__accounts_owner_user.sql` (lesson 10's naming: version 7, then a description) takes three steps:

```sql
-- V7: every account belongs to a user. Three steps, in this order, because the table already has rows:
-- 1. add the column nullable, 2. backfill the demo accounts, 3. only then forbid NULL. (A NOT NULL column with no
-- default would make step 1 fail on the seeded rows.)
ALTER TABLE accounts ADD COLUMN owner_user_id BIGINT REFERENCES users (id);

UPDATE accounts SET owner_user_id = (SELECT id FROM users WHERE username = 'alice') WHERE owner_name = 'Alice';
UPDATE accounts SET owner_user_id = (SELECT id FROM users WHERE username = 'bob')   WHERE owner_name = 'Bob';

ALTER TABLE accounts ALTER COLUMN owner_user_id SET NOT NULL;

-- "my accounts" is now the most common query.
CREATE INDEX idx_accounts_owner ON accounts (owner_user_id);
```

```diagram
{
  "figure": "31.2",
  "caption": "The migration widens the table, fills the new column, and only then tightens it, because a rule that the existing rows break cannot be added in one step.",
  "look": "Look at panel (b): for one moment both rows have no owner, which is legal only because the column is still nullable. Panel (d) adds no data at all, only the rule, and it is the step that would have failed first.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [
    { "role": "infra", "label": "row in accounts (H2)" },
    { "box": "dashed", "label": "owner unknown" }
  ],
  "panels": [
    { "title": "(a) after V6", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · 100.0000", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · 50.0000", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 } ] } },
    { "title": "(b) `ADD COLUMN`, nullable", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · owner null", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · owner null", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 44, "w": 230, "h": 32 } ] } },
    { "title": "(c) two UPDATEs backfill", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · owner 1", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · owner 2", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 } ] } },
    { "title": "(d) `SET NOT NULL` + index", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · owner 1", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · owner 2", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 },
      { "id": "rule", "label": "NOT NULL · FK → users(id)", "role": "neutral", "mono": true, "accent": true, "x": 0, "y": 88, "w": 230, "h": 30 } ] } }
  ]
}
```

:::worked The migration in the wrong order
What does H2, in Ledger's PostgreSQL mode, say if V7 adds the column as `NOT NULL` in one statement, or sets `NOT NULL` before the backfill?

**Solution.** We ran V1 to V6 into a scratch H2 database with `org.h2.tools.RunScript`, then tried each order with `org.h2.tools.Shell`:

| Statement, on the two seeded rows | Result |
|---|---|
| `ADD COLUMN owner_user_id BIGINT NOT NULL REFERENCES users (id)` | `NULL not allowed for column "owner_user_id"` |
| `ADD COLUMN owner_user_id BIGINT REFERENCES users (id)` | ok; both rows `null` |
| `ALTER COLUMN owner_user_id SET NOT NULL` before the UPDATEs | `Column "owner_user_id" contains null values` |
| the two UPDATEs | `Update count: 1`, twice; rows now `1` and `2` |
| `SET NOT NULL`, then `CREATE INDEX` | ok |

Look at the first row: H2 adds a column by copying the table, and the copy fails on the first existing row. On an empty test database the one-statement version would have passed, which is why the seeded demo rows are worth having.
:::

:::yourturn After V7
(a) A later migration runs `INSERT INTO accounts (owner_name, balance, opened_at) VALUES ('Carol', 7.50, CURRENT_TIMESTAMP)`. What happens? (b) And with `owner_user_id` set to `99`?

---

(a) It fails with `NULL not allowed for column "owner_user_id"`: every account now needs an owner. (b) It fails with `Referential integrity constraint violation: "CONSTRAINT_80: public.accounts FOREIGN KEY(owner_user_id) REFERENCES public.users(id) (CAST(99 AS BIGINT))"`, because no user has id 99. Both outputs are what H2 printed when we ran them after V7.
:::

The entity follows the table. `Account` gains `@Column(name = "owner_user_id", nullable = false) private Long ownerUserId;`, a fourth constructor argument, and one method:

```java
  /** Ownership is a domain question, so the entity answers it. */
  public boolean isOwnedBy(Long userId) {
    return ownerUserId != null && ownerUserId.equals(userId);
  }
```

The field is a plain `Long`, not a `@ManyToOne User`, the same choice lesson 11 made for `Transaction.accountId`: an account never needs the user object, only the answer to "is this yours?".

## The caller comes from the token, never from the request

Every service method now needs the caller's name. It must not come from the request body or a query parameter, which Bob controls; it must come from the token Spring has already verified. Spring Security keeps the current **`Authentication`** in a per-request holder, the `SecurityContextHolder`; after the resource server has checked the JWT, `getName()` on it returns the `sub` claim. `ledger-app` reads it in one small class, `security/CurrentUser.java`:

```java
public class CurrentUser {

  public String username() {
    Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
    if (authentication == null || !authentication.isAuthenticated()) {
      throw new IllegalStateException("No authenticated user — is the endpoint missing from the permit list on purpose?");
    }
    return authentication.getName();
  }
}
```

(The class comment is omitted.) `SecurityConfig` declares it as a `@Bean`, so `@WebMvcTest` slices that `@Import(SecurityConfig.class)` get it too. Controllers inject it and pass a plain `String` down: `accountService.getAccount(id, currentUser.username())`. `ledger-core` therefore never imports Spring Security; it only knows usernames and owners.

:::trap @AuthenticationPrincipal does not fit a generated interface
Spring's usual idiom is a controller parameter, `getAccount(Long id, @AuthenticationPrincipal Jwt jwt)`, which hands the method the verified token. Ledger's controllers implement interfaces generated from the contract in lesson 25, and an `@Override` cannot add a parameter the interface does not have. Hence `CurrentUser`, which asks the holder instead.
:::

```diagram
{
  "figure": "31.3",
  "caption": "Bob's name travels from the signed token through Spring's filter into the security context, and from there as a plain string into the query that decides what he can see.",
  "look": "Look at message 3, where the username enters `ledger-core`: as a `String` argument. Below the controller nothing knows that a JWT was involved, and the decision is the crimson repository call, a `WHERE` clause.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Spring Boot (ledger-app, ledger-core)" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "f", "label": "filter", "sub": "Bearer JWT", "role": "backend" },
    { "id": "ctx", "label": "context", "sub": "holds auth", "role": "backend" },
    { "id": "ctl", "label": "controller", "sub": "CurrentUser", "role": "backend" },
    { "id": "svc", "label": "service", "sub": "ledger-core", "role": "backend" },
    { "id": "repo", "label": "repository", "sub": "Spring Data", "role": "backend" },
    { "id": "db", "label": "H2", "sub": "accounts", "role": "infra" }
  ],
  "messages": [
    { "from": "f", "to": "ctx", "label": "JWT ok, sub bob", "step": 1 },
    { "from": "ctl", "to": "ctx", "label": "username()", "mono": true, "step": 2 },
    { "from": "ctx", "to": "ctl", "label": "\"bob\"", "mono": true, "style": "dashed" },
    { "from": "ctl", "to": "svc", "label": "getAccount(1, \"bob\")", "mono": true, "step": 3 },
    { "from": "svc", "to": "repo", "label": "findByIdAndOwnerUserId(1, 2)", "mono": true, "style": "accent", "step": 4 },
    { "from": "repo", "to": "db", "label": "… AND owner_user_id = 2", "mono": true, "step": 5 },
    { "from": "db", "to": "repo", "label": "no row", "style": "dashed" },
    { "from": "repo", "to": "svc", "label": "Optional.empty()", "mono": true, "style": "dashed" },
    { "from": "svc", "to": "ctl", "label": "404", "mono": true, "style": "dashed" }
  ],
  "notes": [ { "over": ["ctx", "ctl"], "after": 2, "text": "the only Spring Security call" } ]
}
```

## Someone else's account should look like no account at all

With the owner known, there are two ways to refuse Bob's `GET /api/accounts/1`. One is `403 Forbidden`: "it exists, and it is not yours". The other is `404 Not Found`: "there is nothing here for you". The first tells a stranger which ids are real, and counting from 1 upwards would map every account in the bank. Ledger answers reads with 404, and makes the 404 identical to a missing id by asking for both conditions in one lookup:

```java
  /** "This id AND this owner" in one lookup: a foreign account is simply not found. */
  Optional<Account> findByIdAndOwnerUserId(Long id, Long ownerUserId);
```

```java
  public Account getAccount(Long id, String username) {
    return repository.findByIdAndOwnerUserId(id, owner(username).getId()).orElseThrow(() -> new AccountNotFoundException(id));
  }
```

(Excerpts from `AccountRepository` and `AccountService`; `owner(username)` looks the user up with lesson 28's `UserRepository.findByUsername`.) Spring Data derives the query from the method name, as in lesson 09. `listAccounts(username)` uses `findAllByOwnerUserIdOrderByIdAsc`, `deposit` calls `getAccount(id, username)` first, and `TransactionQueryService.history` does the same check, so balance, deposits and history are equally private.

:::keyidea A 404 is a door that is not there
A 403 is a locked door with a nameplate: Bob learns that someone lives there. A 404 is a wall. For anything Bob can only read, Ledger shows him a wall, and makes it the same wall as for an id that never existed, down to the JSON.
:::

:::worked Bob reads three accounts
Bob's token, three GETs against the running solution. Which bodies differ?

**Solution.** `curl` against `lesson-31-solution` on port 8232:

| Request | Status | Body |
|---|---|---|
| `GET /api/accounts/2` | 200 | `{"id":2,"ownerName":"Bob","balance":"50.00",…}` |
| `GET /api/accounts/1` | 404 | `{"detail":"No account with id 1","instance":"/api/accounts/1","status":404,"title":"Account not found","type":"https://ledger.dev/problems/account-not-found","accountId":1}` |
| `GET /api/accounts/999` | 404 | the same, with `999` in `detail`, `instance` and `accountId` |

Look at rows two and three: apart from the id Bob typed himself, they are identical. A deposit into account 1 and its history answered 404 as well, and `GET /api/accounts` returned only `[{"id":2,"ownerName":"Bob",…}]`.
:::

## Moving money out is the one place a 403 is honest

Transfers are different. A transfer names two accounts, and the destination may belong to anyone; that is what paying someone means. So the rule is one-sided: money may only leave an account the caller owns. `TransferService.transfer` gained a `username` parameter and one check, after both rows are locked in id order as in lesson 13:

```java
    if (!from.isOwnedBy(caller.getId())) {
      throw new AccountAccessDeniedException(fromAccountId, username); // 403: exists, but not yours to debit
    }
```

(Excerpt: `caller` is looked up by username at the top of the method.) `ApiExceptionHandler` maps the new exception to a problem document:

```java
  @ExceptionHandler(AccountAccessDeniedException.class)
  ProblemDetail handleAccountAccessDenied(AccountAccessDeniedException ex) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, ex.getMessage());
    problem.setTitle("Forbidden");
    problem.setType(FORBIDDEN);
    problem.setProperty("accountId", ex.getAccountId());
    return problem;
  }
```

Checked: Bob's `POST /api/transfers` with `{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}` answered `403 application/problem+json` `{"detail":"Account 1 does not belong to bob","instance":"/api/transfers","status":403,"title":"Forbidden","type":"https://ledger.dev/problems/forbidden","accountId":1}`; his 5.00 from 2 to 1 answered `201` with `"fromBalanceAfter":"45.00","toBalanceAfter":"105.00"`.

```diagram
{
  "figure": "31.4",
  "caption": "A transfer checks existence before ownership, so a missing account is a 404 for everyone and only an existing account that the caller does not own becomes a 403.",
  "look": "Look at the destination: no arrow ever asks whose it is. Only the source is checked against the caller, at badge 2, after the existence check of badge 1, which is why Bob can pay Alice but not pay himself from her account.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "TransferService step" },
    { "role": "failure", "label": "refusal (problem document)" }
  ],
  "nodes": [
    { "id": "lock", "label": "lock both rows, ascending id", "role": "backend", "x": 0, "y": 0, "w": 210, "h": 40 },
    { "id": "own", "label": "from.isOwnedBy(caller)?", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 90, "w": 210, "h": 40 },
    { "id": "move", "label": "withdraw, deposit, 2 rows", "sub": "201 Created", "role": "backend", "x": 0, "y": 180, "w": 210, "h": 44 },
    { "id": "nf", "label": "404 account-not-found", "sub": "999 → 2, or 2 → 999", "role": "failure", "mono": true, "x": 330, "y": 0, "w": 190, "h": 44 },
    { "id": "fb", "label": "403 forbidden", "sub": "Bob: 1 → 2", "role": "failure", "mono": true, "x": 330, "y": 88, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "lock", "to": "nf", "label": "missing", "step": 1 },
    { "from": "lock", "to": "own", "label": "both exist" },
    { "from": "own", "to": "fb", "label": "no", "step": 2 },
    { "from": "own", "to": "move", "label": "yes", "step": 3 }
  ]
}
```

:::yourturn Does the 403 leak?
Question 2 suspected that the 403 reveals what the GET hid. (a) What do Bob's transfers `2 → 1` and `2 → 999` answer? (b) What does that say about the cost of the 403?

---

(a) `2 → 1` answered 201 (the 5.00 above) and `2 → 999` answered `404` with `"detail":"No account with id 999"`. (b) The transfer endpoint already tells any caller whether an id exists, because paying someone requires the destination to exist and the API must say so when it does not. Bob could learn that account 1 exists by sending it one cent. The 403 for a foreign source therefore reveals nothing new, and it gives an honest reason where a 404 would claim that account 1 does not exist while a transfer to it succeeds. Hiding existence entirely would need a different design, such as transfers addressed by something other than the account id.
:::

:::trap 403 is not 401
`401` means "I do not know who you are", and lesson 30's interceptor logs the user out on it. `403` means "I know who you are, and the answer is no". A 401 here would make Bob's browser throw away a valid token.
:::

## Roles live in the token, and Spring needs a translator

Ownership covers Bob. Alice, as the bank's administrator, needs the opposite: a list of every account. That rule does not depend on any row, only on her role, and lesson 29 already put the roles into her token, without Spring's `ROLE_` prefix. Checked: Alice's token payload is `{"iss":"ledger","sub":"alice","exp":…,"iat":…,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}`.

Spring's resource server does not read that claim by default. Its docs: Resource Server "will attempt to coerce these scopes into a list of granted authorities, prefixing each scope with the string `SCOPE_`", taking them from the `scope` or `scp` claim, which Ledger's tokens do not have. An **authority** is a string Spring Security attaches to the `Authentication`; a **role** is an authority that starts with `ROLE_`, and `hasRole('ADMIN')` is "a shortcut for `hasAuthority` that prefixes `ROLE_`". So `SecurityConfig` gets a translator, exactly the docs' recipe with our claim name:

```java
  @Bean
  JwtGrantedAuthoritiesConverter rolesConverter() {
    JwtGrantedAuthoritiesConverter converter = new JwtGrantedAuthoritiesConverter();
    converter.setAuthoritiesClaimName("roles");
    converter.setAuthorityPrefix("ROLE_");
    return converter;
  }

  @Bean
  JwtAuthenticationConverter jwtAuthenticationConverter(JwtGrantedAuthoritiesConverter rolesConverter) {
    JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(rolesConverter);
    return converter;
  }
```

and the chain uses it: `.oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter)))`.

:::yourturn hasRole or hasAuthority
(a) With `rolesConverter` in place, would `@PreAuthorize("hasAuthority('ADMIN')")` let Alice list every account? (b) With the original annotation but `converter.setAuthorityPrefix("")`?

---

(a) No. Her authorities are `ROLE_ADMIN`, `ROLE_USER` and `ROLE_FACTOR_PASSWORD`, and `hasAuthority` compares the whole string, so `'ADMIN'` matches nothing and she gets the 403 problem. `hasAuthority('ROLE_ADMIN')` would pass. (b) Also no: the authorities become `ADMIN`, `USER` and `FACTOR_PASSWORD`, while `hasRole('ADMIN')` looks for `ROLE_ADMIN`. The prefix on one side and the shortcut on the other must agree.
:::

```diagram
{
  "figure": "31.5",
  "caption": "The `roles` claim becomes `ROLE_` authorities only when a converter is told which claim to read and which prefix to add; without it, `hasRole('ADMIN')` has nothing to match.",
  "look": "Look at the third authority on the right: `FACTOR_PASSWORD`, which Spring Security 7 adds to every password login, comes back as `ROLE_FACTOR_PASSWORD`. Nothing checks for it, so it is harmless, but it shows the converter copies whatever the claim holds.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [
    { "role": "backend", "label": "authority on Alice's Authentication" },
    { "box": "dashed", "label": "nothing found" }
  ],
  "panels": [
    { "title": "(a) default: reads `scope` / `scp`", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "roles: [ADMIN, USER, …]", "role": "neutral", "mono": true, "x": 0, "y": 0, "w": 230, "h": 34 },
      { "id": "none", "label": "no SCOPE_ or ROLE_ authority", "role": "neutral", "dashed": true, "x": 0, "y": 70, "w": 230, "h": 34 } ],
      "edges": [ { "from": "c", "to": "none", "label": "claim ignored", "style": "muted" } ] } },
    { "title": "(b) `rolesConverter`: `roles` + `ROLE_`", "spec": { "type": "boxes", "nodes": [
      { "id": "c", "label": "roles: [ADMIN, USER, …]", "role": "neutral", "mono": true, "x": 0, "y": 0, "w": 230, "h": 34 },
      { "id": "a", "label": "ROLE_ADMIN", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 70, "w": 230, "h": 30 },
      { "id": "u", "label": "ROLE_USER", "role": "backend", "mono": true, "x": 0, "y": 108, "w": 230, "h": 30 },
      { "id": "f", "label": "ROLE_FACTOR_PASSWORD", "role": "backend", "mono": true, "x": 0, "y": 146, "w": 230, "h": 30 } ],
      "edges": [ { "from": "c", "to": "a", "label": "prefix each" } ] } }
  ]
}
```

## @PreAuthorize puts the rule on the method

The admin endpoint is new in the contract: tag `Admin`, `GET /api/admin/accounts` with `operationId: listAllAccounts`, answers 200, 401 and a new shared `Forbidden` response, which `POST /api/transfers` now lists too. Regenerating gives an `AdminApi` interface, and the controller implements it:

```java
@RestController
public class AdminAccountsController implements AdminApi {

  private final AccountService accountService;

  public AdminAccountsController(AccountService accountService) {
    this.accountService = accountService;
  }

  @Override
  @PreAuthorize("hasRole('ADMIN')")
  public ResponseEntity<List<Account>> listAllAccounts() {
    return ResponseEntity.ok(accountService.listAccounts().stream().map(ApiMapper::toApi).toList());
  }
}
```

(The class comment is omitted.) **`@PreAuthorize`** is **method security**: "the method can only be invoked if the provided expression `hasRole('ADMIN')` passes". It does nothing until a configuration class carries **`@EnableMethodSecurity`**. Then Spring wraps each bean with such annotations in a **proxy**, an object that stands in for the bean, runs the check, and only then calls the real method. On a failed check "the interceptor publishes an `AuthorizationDeniedEvent` and throws an `AccessDeniedException`". Ledger catches that in `ApiExceptionHandler` too, so Bob gets a problem document instead of an empty 403: `{"detail":"You are not allowed to do that.","instance":"/api/admin/accounts","status":403,"title":"Forbidden","type":"https://ledger.dev/problems/forbidden"}`. Alice got both accounts; an anonymous caller still gets 401 from the filter chain, before any proxy is reached.

:::keyidea Two kinds of no
Ownership is checked in the service, against data, and answers 404 for reads and 403 for debits. Roles are checked on the method, against the token, and answer 403. One is a question about the row, the other about the caller; Ledger keeps each where its information lives.
:::

The same rule is tested without a real token. The slice test sends a mock JWT through the app's own converter:

```java
    MvcTestResult result = mvc.get().uri("/api/admin/accounts")
        .with(jwt().jwt(j -> j.subject("bob").claim("roles", List.of("USER"))).authorities(rolesConverter))
        .exchange();
```

`jwt()`, from `SecurityMockMvcRequestPostProcessors`, will "create a mock `Jwt`, passing it correctly through any authentication APIs"; `.jwt(...)` sets claims and `.authorities(converter)` derives the authorities with the injected `rolesConverter` bean, so the test exercises the real translation.

```diagram
{
  "figure": "31.6",
  "caption": "In the web slice, method security wraps the controller in an interface proxy unless told otherwise, and Spring MVC does not register that proxy as a controller, so the endpoint vanishes.",
  "look": "Look at the left: the proxy implements `AdminApi` but is not an `AdminAccountsController`, so the request finds no handler and becomes a 404, not a 403. The full application never shows this because Boot's AOP auto-configuration defaults to class proxies.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "bean in the context" },
    { "role": "failure", "label": "what the slice test saw" }
  ],
  "left": { "title": "`@EnableMethodSecurity` (slice)", "spec": { "type": "boxes", "nodes": [
    { "id": "p", "label": "JDK proxy", "sub": "implements AdminApi", "role": "backend", "x": 0, "y": 0, "w": 210, "h": 44 },
    { "id": "r", "label": "404, both tests", "role": "failure", "x": 0, "y": 90, "w": 210, "h": 36 } ],
    "edges": [ { "from": "p", "to": "r", "label": "no handler" } ] } },
  "right": { "title": "`proxyTargetClass = true`", "spec": { "type": "boxes", "nodes": [
    { "id": "p", "label": "CGLIB subclass", "sub": "of AdminAccountsController", "role": "backend", "accent": true, "x": 0, "y": 0, "w": 210, "h": 44 },
    { "id": "r", "label": "200 / 403 as expected", "role": "backend", "x": 0, "y": 90, "w": 210, "h": 36 } ],
    "edges": [ { "from": "p", "to": "r", "label": "mapped" } ] } }
}
```

:::worked The attribute that only one test needed
The answer key's first version used plain `@EnableMethodSecurity`. Run `AdminAccountsControllerTest` and `OwnershipTest` with it, then with `proxyTargetClass = true`.

**Solution.** We edited `SecurityConfig` in a throwaway worktree of `lesson-31-solution` and ran `./mvnw test -pl ledger-app -am -Dtest=…`:

| Configuration | `AdminAccountsControllerTest` | `OwnershipTest` (full app, real HTTP) |
|---|---|---|
| `@EnableMethodSecurity` | 1 of 3 passed: admin and plain user both got `Status = 404`; anonymous still 401 | 6 of 6 passed |
| `@EnableMethodSecurity(proxyTargetClass = true)` | 3 of 3 passed | 6 of 6 passed |

Why only the slice? A class that implements an interface gets a **JDK dynamic proxy** by default, a generated class that implements the same interfaces and forwards calls; `proxyTargetClass = true` asks for a **CGLIB** proxy instead, a generated subclass of the controller. In the full application Boot's `AopAutoConfiguration` applies `spring.aop.proxy-target-class`, whose default is `true` ("Whether subclass-based (CGLIB) proxies are to be created (true), as opposed to standard Java interface-based proxies (false)", from Boot's configuration metadata). The `@WebMvcTest` slice imports a short list of auto-configurations, and `AopAutoConfiguration` is not on it, so there the interface proxy appeared, MVC did not map it, and the request found no handler. Look at the anonymous row: its 401 comes from the filter chain, which runs before handler lookup, so that one test passed either way.
:::

:::yourturn The admin and Bob's new account
Bob opens an account `{"ownerName":"Bob Savings","openingBalance":"5.00"}`. (a) Who owns it? (b) Alice, who is an `ADMIN`, requests `GET /api/accounts/{its id}`. What does she get? (c) Where can she see it?

---

(a) Bob: `openAccount` takes the owner from `currentUser.username()`, never from the body, so `ownerName` is only a label. (b) `404`. `getAccount` checks ownership only; being an admin changes nothing there, because roles are checked on `/api/admin/**` alone. `OwnershipTest.aNewAccountBelongsToWhoeverOpenedIt` asserts exactly this: 200 for Bob, 404 for Alice. (c) In `GET /api/admin/accounts`, which lists every account.
:::

:::tryit Bob in the browser
Run both servers, log in to the Angular app as `bob` / `password`, and look at the accounts page. Then type `/accounts/1` into the address bar.

**Predict first.** How many cards does the accounts page show now? What status does the detail page's request get, and is it the same as for `/accounts/999`?

**Where to look.** The Network tab: `GET /api/accounts` returns one element; `GET /api/accounts/1` and `GET /api/accounts/999` both return `404 application/problem+json` with `type` `…/account-not-found`. The 404 is not a 401, so lesson 30's interceptor leaves Bob logged in.
:::

## Your task

:::recipe
1. **See the failure:** from `apps/ledger-api`, `./mvnw -q test -Dgroups=lesson-31` stops at test compilation: the start state already updated the course-owned tests to the new signatures (`new Account(…, 1L)`, `openAccount(…, "alice")`, `transfer(…, "alice")`), plus new `OwnershipTest` and `AdminAccountsControllerTest`.
2. **Contract:** in `libs/api-contract/openapi/ledger-api.yaml` add the `Admin` tag, `GET /api/admin/accounts` (`operationId: listAllAccounts`, 200 array of `Account`, 401 `Unauthorized`, 403 `Forbidden`), `components.responses.Forbidden` (problem+json `ProblemDetail`) and a `403` on `POST /api/transfers`.
3. **Migration and entity:** add `V7__accounts_owner_user.sql` as listed; give `Account` the `ownerUserId` column, the four-argument constructor, `isOwnedBy` and a getter; add `findAllByOwnerUserIdOrderByIdAsc` and `findByIdAndOwnerUserId` to `AccountRepository`; create `AccountAccessDeniedException(Long accountId, String username)` with `getAccountId()`.
4. **Services:** inject `UserRepository` into the three services; keep `listAccounts()`, add `listAccounts(username)`, and give `getAccount`, `openAccount`, `deposit`, `transfer` and `history` a trailing `String username`.
5. **Web layer:** add `CurrentUser` (a `@Bean` in `SecurityConfig`) and pass `currentUser.username()` from the three controllers; add `AdminAccountsController`; add 403 handlers for `AccountAccessDeniedException` and `AccessDeniedException` (detail "You are not allowed to do that.").
6. **Security:** in `SecurityConfig` add `@EnableMethodSecurity(proxyTargetClass = true)`, the two converter beans and `jwt.jwtAuthenticationConverter(...)`, which replaces `withDefaults()`; delete its now-unused static import.
7. Run step 1 again.
8. Press **Check my work**, or run `npm run check -- 31 --repo practice`.
:::

Checked: `OwnershipTest` (6 tests) and `AdminAccountsControllerTest` (3) pass at `lesson-31-solution`.

:::answers
1. Because a 403 would confirm that account 1 exists, and Bob could map the bank by counting. `findByIdAndOwnerUserId` asks for the id and the owner in one query, so a foreign account and a missing one both end in the same `AccountNotFoundException` and the same 404 body.
2. No more than the transfer endpoint already does. A transfer must name a destination that exists, so `2 → 999` answers 404 and `2 → 1` succeeds; anyone can probe ids that way. Given that, an honest 403 for a source you do not own costs nothing and explains the refusal.
3. Because only the `@WebMvcTest` slice gets an interface (JDK) proxy. The full application loads `AopAutoConfiguration`, whose `spring.aop.proxy-target-class` defaults to `true`; the slice does not, so `@EnableMethodSecurity` falls back to an interface proxy that MVC does not map, and the endpoint answers 404. `proxyTargetClass = true` makes both the same.

*Authentication says who is calling; authorization is a separate decision, made where the information it needs lives.*
:::

## Takeaways

1. Ownership is data: a foreign key on the row, a migration that adds it nullable, backfills and then tightens it, and queries that filter by owner in SQL. For reads, someone else's row is a 404 identical to a missing one.
2. Roles are claims: a `JwtGrantedAuthoritiesConverter` maps `roles` to `ROLE_` authorities, and `@PreAuthorize("hasRole('ADMIN')")` under `@EnableMethodSecurity` checks them before the method runs; the denial becomes a 403 problem.
3. Method security works through proxies. On controllers that implement generated interfaces, ask for class proxies with `proxyTargetClass = true`, or a test slice will quietly lose the endpoint.

## Suggested reading

- [Spring Security — Method security](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html): "How method security works" (the proxy and the `AccessDeniedException`) and the `@PreAuthorize` section.
- [Spring Security — Resource server JWT: configuring authorization](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html#oauth2resourceserver-jwt-authorization): the `SCOPE_` default, then "Extracting Authorities Manually", the source of `rolesConverter`.
- [Spring Security — Testing JWT with MockMvc](https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/oauth2.html#testing-jwt): `jwt()`, its default claims, and `.authorities(converter)`.
- [Spring Security — Multi-factor authentication](https://docs.spring.io/spring-security/reference/servlet/authentication/mfa.html): where `FACTOR_PASSWORD` in Alice's token comes from.
