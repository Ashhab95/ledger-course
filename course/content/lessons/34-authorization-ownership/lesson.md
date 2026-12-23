---
id: "34"
slug: "34-authorization-ownership"
title: "Authorization: ownership and method security"
phase: 5
minutes: 110
format: 3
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
prereqs: ["33", "32", "31", "28", "15", "12"]
figures: 7
deferred:
  - { what: "the same ownership question in the notifications service, which checks no card at all yet", where: "lesson 42" }
  - { what: "carrying Alice's card from one service to the next, each with its own guard", where: "lesson 50" }
---

After lesson 33, Ledger knows who is calling. Alice logs in at the counter, her card is clipped to every slip, and the guard at the door turns away any slip without a valid card. But knowing who is calling is not the same as deciding what they may do. Log in as Bob at the end of lesson 33 and his accounts page shows Alice's account next to his own. Worse, Bob can deposit into account 1, read its history, and send Alice's money to himself, because every server method still serves every account to anyone with a valid card. This lesson adds the second half of security that lesson 31 named: authorization, the question that comes after "who are you?", namely "may you do this?". Afterwards Bob sees only his own account, Alice's account looks to him as if it did not exist, money can leave an account only at its owner's request, and Alice, who is the bank's administrator, has one extra page that lists every account.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "service",
  "builtThrough": "34",
  "figure": "34.1",
  "caption": "The question 'whose account is this?' is answered in the service, not at the door: the guard knows who is asking, only the officer knows whose account it is.",
  "look": "Look at the security box above the crimson one. It already checked Bob's card and lets him through; it does not change in this lesson. The new check sits two boxes lower, where the account itself is in hand."
}
```

Figure 34.1 is the click path once more. You might expect this lesson to highlight the security box, since it is the security phase. It does not, and the reason for that is the main idea of the lesson.

## Who you are, and what you may do

Picture Bob at the branch. He shows his card at the door; the guard checks the bank's stamp and lets him in. That is authentication, lessons 31 and 32: establishing who someone is. Bob then hands in a slip that says "move 40.00 from account 1 to account 2". The guard has no objection: the card is real, Bob is Bob. The question the guard cannot answer is whether account 1 is Bob's to empty. Only the officer, who has the account's page from the ledger book open in front of him, can compare the name on Bob's card with the owner written on that page. That comparison is authorization.

In Python terms, if you have written a FastAPI app with logins: authentication is the dependency that turns the token into `current_user`; authorization is every later line that asks "does this row belong to `current_user`?". The first is written once for the whole app. The second has to be written wherever data is touched, because it depends on the data.

Ledger needs two kinds of authorization, and they differ in what they look at.

- **Ownership** depends on the row. Account 1 belongs to Alice, account 2 to Bob. Whether Bob may read account 1 can only be answered by looking at account 1.
- A **role** depends only on the person. Alice is an administrator, Bob is not. Whether Alice may list every account in the bank can be answered from her card alone, without looking at any account.

| Question | Kind | What it needs to know | Where that is known |
|---|---|---|---|
| Is this really Bob? | authentication | the card and its stamp | the guard at the door (lessons 31–32) |
| May Bob read account 1? | ownership | Bob, and the owner of account 1 | the officer, with the account in hand |
| May Bob move money out of account 1? | ownership | the same | the officer |
| May Alice list every account? | role | Alice's roles | anywhere the card is known |

Most of this lesson is about ownership, because it is the rule that protects money and it is the one most often put in the wrong place. Roles come at the end, and they are short.

```diagram
{
  "figure": "34.2",
  "caption": "The same request with the same card answers differently after this lesson, because Bob's account list is now chosen by owner in the database query itself.",
  "look": "Look at what is missing on the right: Alice's row never leaves the database for Bob's request. Nothing filters it out afterwards; the query never selects it.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Bob's account" },
    { "role": "failure", "label": "Alice's account, shown to Bob" }
  ],
  "left": { "title": "lesson 33: Bob's GET /api/accounts", "spec": { "type": "boxes", "nodes": [
    { "id": "q", "label": "every account", "role": "neutral", "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "a", "label": "1 · Alice · 100.00", "role": "failure", "mono": true, "x": 0, "y": 60, "w": 200, "h": 34 },
    { "id": "b", "label": "2 · Bob · 50.00", "role": "backend", "mono": true, "x": 0, "y": 104, "w": 200, "h": 34 } ],
    "edges": [ { "from": "q", "to": "a", "label": "both rows" } ] } },
  "right": { "title": "lesson 34: the same request", "spec": { "type": "boxes", "nodes": [
    { "id": "q", "label": "accounts owned by user 2", "role": "neutral", "accent": true, "x": 0, "y": 0, "w": 200, "h": 36 },
    { "id": "b", "label": "2 · Bob · 50.00", "role": "backend", "mono": true, "x": 0, "y": 60, "w": 200, "h": 34 } ],
    "edges": [ { "from": "q", "to": "b", "label": "one row" } ] } }
}
```

## The check must live behind the glass

The first place people put an ownership rule is the screen. The accounts page already knows who is logged in (lesson 33's top bar shows "bob"), so why not show only the accounts whose owner matches? The whole check would be one line of TypeScript.

Lesson 00 answered this before Ledger had a line of code: the browser runs on Bob's computer, and Bob controls his computer. The page can hide Alice's account, but the server would still send it, and Bob can read every reply in the browser's Network tab. He can also skip the page altogether:

```bash
curl -H "Authorization: Bearer $BOB_TOKEN" http://localhost:8080/api/accounts/1
```

`$BOB_TOKEN` stands for Bob's card, copied from his login reply as in lesson 32. That request never touches Angular. If the rule lives only in the page, this command returns Alice's balance, and the same kind of request, sent to `/api/transfers`, moves her money. Lesson 33's route guard taught the same lesson about the lobby signage: a check in the browser is a courtesy, never a protection.

:::keyidea Authorization is decided where the data is, on the server
A rule that protects data must run on the server, at the point where the data is read or changed, using the caller's identity from the verified card. Anything the browser does with the same rule is a courtesy for honest users. If the server would hand over the data to a `curl` command with Bob's card, the data is not protected.
:::

:::yourturn Spot the mistake
You ask an assistant to "make sure Bob cannot see Alice's accounts". It proposes this change to the Angular accounts store, and nothing else:

```ts
readonly mine = computed(() => this.accounts().filter((a) => a.ownerName.toLowerCase() === this.auth.username()));
```

(a) Does Bob still receive Alice's balance? (b) Name two other ways this rule fails even as a display rule. (c) Where should the rule go, and what is the one-line test you would ask for?
---
(a) Yes. `GET /api/accounts` still returns both rows; the filter only hides one of them after it has arrived. It is in the Network tab, and `curl` with Bob's card returns it directly. (b) It compares the account's *display name* ("Bob", "Bob Savings") with the *username* ("bob"): an account Bob opened as "Bob Savings" would vanish from his own page, and an account someone named "Bob" would appear on it. And it covers only the list: the detail page, the history, deposits and transfers would still serve account 1 to Bob. (c) In the server's service layer, keyed on the owner recorded in the database, as this lesson does. The test: "with Bob's token, `GET /api/accounts/1` must not return Alice's account" (lesson 34's `OwnershipTest` contains exactly that).
:::

## Which room behind the glass

So the check goes on the server. The server is four rooms in a row (the guard, the clerk, the officer, the archivist), and the check needs two facts: who is asking, and who owns the account. Ask each room what it knows, as lesson 00's worked example did for "enough money?".

```diagram
{
  "figure": "34.3",
  "caption": "Only one layer knows both who is asking and whose account it is: the service, which receives the caller's name from above and the account from below.",
  "look": "Look at the side notes: the security filter knows Bob but has never seen an account, and the repository holds the row but has no idea who asked. The crimson service is where the two facts meet.",
  "type": "stack",
  "width": 520,
  "legend": [
    { "role": "frontend", "label": "in Bob's browser" },
    { "role": "backend", "label": "on the server" },
    { "role": "infra", "label": "database" }
  ],
  "layers": [
    { "id": "ng", "label": "Angular app", "sub": "the counter", "role": "frontend" },
    { "id": "sec", "label": "Security filter", "sub": "the guard at the door", "role": "backend" },
    { "id": "ctl", "label": "Controller", "sub": "the window clerk", "role": "backend" },
    { "id": "svc", "label": "Service", "sub": "the officer", "role": "backend", "accent": true },
    { "id": "repo", "label": "Repository", "sub": "the archivist", "role": "backend" },
    { "id": "db", "label": "Database", "sub": "accounts.owner_user_id", "role": "infra" }
  ],
  "side": [
    { "layer": "ng", "text": "Bob controls it" },
    { "layer": "sec", "text": "knows: bob. Accounts: never seen" },
    { "layer": "ctl", "text": "translates; passes the name down" },
    { "layer": "svc", "text": "knows bob AND the owner: decides" },
    { "layer": "repo", "text": "finds rows as told" },
    { "layer": "db", "text": "stores who owns what" }
  ]
}
```

The guard at the door knows Bob, but only from his card. Spring Security's filter chain can check URL patterns ("anything under `/api/admin` needs an administrator"), but `/api/accounts/1` says nothing about who owns account 1. To decide, the filter would have to load the account, which is the officer's job done in the wrong room.

The window clerk, the controller, translates the HTTP request into a method call. It could look the account up and compare, but then every controller that touches accounts (accounts, deposits, history, transfers) would repeat the comparison, and a new endpoint that forgot it would leak. Worse, the service would still hand Alice's account to any caller that did not go through that controller.

The officer, the service, is where lesson 00 put the bank's rules, and "money may only leave an account at its owner's request" is a bank rule. The service has the account in hand from the repository, and if the controller passes the caller's name down, it has both facts. Every way into an account (read, deposit, history, transfer) goes through the service, so one rule there covers them all.

The archivist and the ledger book help in a specific way. The service can *ask* the repository for "account 1, if its owner is Bob", and the database then does the filtering in the query. That is not a second decision-maker; it is the service's decision expressed as a query, and it has one advantage you will see shortly: a row that is not Bob's never leaves the database.

So the plan for the rest of the lesson is three steps, bottom up. The ledger book must record an owner for every account. The service must learn who is asking. And the service must use both, for every operation.

## Every account needs an owner in the book

Ownership is a fact about each row, so it must be stored in the row. The accounts table from lesson 12 has an owner's name column, but that is display text, "Alice", which anyone can type when opening an account. Nothing links it to the users table of lesson 31, where alice is user 1 and bob is user 2.

The link is a new column, `owner_user_id`, holding the id of a row in the users table.

The column is declared as a foreign key, which lesson 17 met in the history table: a promise, enforced by the database, that every value in it names an existing row of another table. Picture the account page in the ledger book gaining a box "owner's customer number", and the archivist refusing to write a number that is not on the customer list.

New columns arrive as a Flyway migration, lesson 12's numbered alteration orders for the book's layout, so this one is `V7__accounts_owner_user.sql`. The table already holds rows, Alice's and Bob's accounts, and that makes the obvious one-line migration fail. The order has to be: add the column allowing empty values, fill it in for the existing rows, and only then forbid empty values.

```sql apps/ledger-api/ledger-core/src/main/resources/db/migration/V7__accounts_owner_user.sql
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
  "figure": "34.4",
  "caption": "The migration widens the table, fills the new column, and only then tightens it, because a rule that existing rows break cannot be added in one step.",
  "look": "Look at panel (b): for a moment both rows have no owner, which is allowed only because the column still accepts empty values. Panel (d) adds no data at all, only the rule, and it is the step that would have failed first.",
  "type": "panels",
  "width": 520,
  "columns": 2,
  "legend": [
    { "role": "infra", "label": "row in accounts" },
    { "box": "dashed", "label": "owner unknown" }
  ],
  "panels": [
    { "title": "(a) after V6", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · 100.0000", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · 50.0000", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 } ] } },
    { "title": "(b) ADD COLUMN, empty allowed", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · owner null", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · owner null", "role": "infra", "mono": true, "dashed": true, "x": 0, "y": 44, "w": 230, "h": 32 } ] } },
    { "title": "(c) two UPDATEs fill it in", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · owner 1", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · owner 2", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 } ] } },
    { "title": "(d) SET NOT NULL + index", "spec": { "type": "boxes", "nodes": [
      { "id": "r1", "label": "1 · Alice · owner 1", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 230, "h": 32 },
      { "id": "r2", "label": "2 · Bob · owner 2", "role": "infra", "mono": true, "x": 0, "y": 44, "w": 230, "h": 32 },
      { "id": "rule", "label": "NOT NULL · FK → users(id)", "role": "neutral", "mono": true, "accent": true, "x": 0, "y": 88, "w": 230, "h": 30 } ] } }
  ]
}
```

The last line, `CREATE INDEX`, is lesson 17's card index for the archivist: "all accounts of user 2" becomes the most common question, so the database keeps a sorted list of owners to answer it without reading every row.

:::worked The migration in the wrong order
What does H2, in Ledger's PostgreSQL mode, say if V7 adds the column as `NOT NULL` in one statement, or forbids empty values before the backfill?

**Solution.** We ran V1 to V6 into a scratch H2 database, then tried each order against the two seeded rows:

| Statement | Result |
|---|---|
| `ADD COLUMN owner_user_id BIGINT NOT NULL REFERENCES users (id)` | `NULL not allowed for column "owner_user_id"` |
| `ADD COLUMN owner_user_id BIGINT REFERENCES users (id)` | ok; both rows empty |
| `ALTER COLUMN owner_user_id SET NOT NULL` before the updates | `Column "owner_user_id" contains null values` |
| the two `UPDATE`s | `Update count: 1`, twice |
| `SET NOT NULL`, then `CREATE INDEX` | ok |

Look at the first row. On an empty test database the one-statement version would have passed; it fails only because real rows exist. That is the reason the demo data is worth having: it makes the migration meet the same situation a production database would.
:::

The entity follows the table, as in lesson 11. `Account` gains a field for the new column, a fourth constructor argument, and one method that answers the ownership question:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/Account.java (additions, excerpt)
  /** FK to users.id — WHO may see and move this money. Plain id, not a @ManyToOne: the account never needs the User object. */
  @Column(name = "owner_user_id", nullable = false)
  private Long ownerUserId;

  /** Ownership is a domain question, so the entity answers it. */
  public boolean isOwnedBy(Long userId) {
    return ownerUserId != null && ownerUserId.equals(userId);
  }
```

The field is a plain number, not a reference to a whole `User` object, the same choice lesson 13 made for the journal line's account id: an account never needs to know Alice's password hash, only the answer to "is this yours?".

:::yourturn After V7
(a) A later migration runs `INSERT INTO accounts (owner_name, balance, opened_at) VALUES ('Carol', 7.50, CURRENT_TIMESTAMP)`. What happens? (b) And with `owner_user_id` set to `99`?
---
(a) It fails with `NULL not allowed for column "owner_user_id"`: every account now needs an owner. (b) It fails with `Referential integrity constraint violation: "CONSTRAINT_80: public.accounts FOREIGN KEY(owner_user_id) REFERENCES public.users(id) (CAST(99 AS BIGINT))"`, because no user has id 99. Both are what H2 printed when we ran them after V7. The database itself now refuses an account without a real owner, whatever the Java code does.
:::

## The name comes from the card, never from the slip

The service now needs the caller's name for every operation. Where does it come from?

Not from the request. A field such as `"username": "bob"` in the body, or `?owner=bob` in the address, is written by whoever sends the slip, and Bob can write `alice` there as easily as `bob`. The only trustworthy source is the card, and the card has already been checked: by the time a request reaches the clerk, the guard has verified the stamp and the expiry.

Spring Security keeps the result of that check for the duration of the request: lesson 31's note, pinned to the slip at the door ("this is bob, checked"), which travels with the slip through every room and is thrown away when the reply leaves.

The note is the `Authentication` of lesson 31, and the place it is pinned is the security context. Any code handling that request can read it through a class with a long name, `SecurityContextHolder`, which you will not need beyond the one class below. For a card from lesson 32, the note's name is the card's subject claim: bob.

Ledger reads it in one small class in `ledger-app`:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/CurrentUser.java
package dev.ledger.security;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * "Who is calling?" — answered once, here, from the thread's SecurityContext, so controllers pass a
 * plain username into the domain and ledger-core never imports Spring Security.
 *
 * <p>{@code getName()} works for every kind of Authentication: a real {@code JwtAuthenticationToken}
 * (name = the {@code sub} claim), {@code @WithMockUser} and the {@code jwt()} test post-processor alike.
 * Registered as a bean in {@link SecurityConfig} so @WebMvcTest slices get it with the chain.
 */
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

The security configuration declares it as a bean (lesson 04's manager's notebook), so the controllers can ask for it in their constructors. Each controller then passes a plain string down, for example `accountService.getAccount(id, currentUser.username())`.

Notice the direction: the name crosses from `ledger-app`, which knows about Spring Security, into `ledger-core`, which does not. The services only know usernames and owners. That keeps the bank's rules testable with a plain string and free of any security library, which is lesson 08's reason for splitting the modules in the first place.

```diagram
{
  "figure": "34.5",
  "caption": "Bob's name travels from the checked card into the security context, and from there as a plain string into the query that decides what he can see.",
  "look": "Look at message 3, where the name enters the service: as an ordinary string argument. Below the controller nothing knows a card was involved, and the decision is the crimson repository call, which asks for the account and its owner together.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "Spring Boot" },
    { "role": "infra", "label": "database" },
    { "line": "dashed", "label": "return" }
  ],
  "actors": [
    { "id": "f", "label": "guard", "sub": "checks the card", "role": "backend" },
    { "id": "ctx", "label": "context", "sub": "the pinned note", "role": "backend" },
    { "id": "ctl", "label": "controller", "sub": "CurrentUser", "role": "backend" },
    { "id": "svc", "label": "service", "sub": "ledger-core", "role": "backend" },
    { "id": "repo", "label": "repository", "role": "backend" },
    { "id": "db", "label": "H2", "sub": "accounts", "role": "infra" }
  ],
  "messages": [
    { "from": "f", "to": "ctx", "label": "card ok: bob", "step": 1 },
    { "from": "ctl", "to": "ctx", "label": "username()", "mono": true, "step": 2 },
    { "from": "ctx", "to": "ctl", "label": "\"bob\"", "mono": true, "style": "dashed" },
    { "from": "ctl", "to": "svc", "label": "getAccount(1, \"bob\")", "mono": true, "step": 3 },
    { "from": "svc", "to": "repo", "label": "id 1 AND owner 2", "style": "accent", "step": 4 },
    { "from": "repo", "to": "db", "label": "… AND owner_user_id = 2", "mono": true, "step": 5 },
    { "from": "db", "to": "repo", "label": "no row", "style": "dashed" },
    { "from": "repo", "to": "svc", "label": "empty", "style": "dashed" },
    { "from": "svc", "to": "ctl", "label": "not found → 404", "style": "dashed" }
  ],
  "notes": [ { "over": ["ctx", "ctl"], "after": 2, "text": "the only Spring Security call" } ]
}
```

:::trap The usual idiom does not fit a generated interface
Spring's docs usually show the caller arriving as a method parameter: `getAccount(Long id, @AuthenticationPrincipal Jwt jwt)`, which hands the controller the verified card. Ledger's controllers implement interfaces generated from the contract (lesson 28), and a method that overrides an interface method cannot add a parameter the interface does not have. Hence `CurrentUser`, which reads the context instead. If an assistant proposes the parameter form for a Ledger controller, the code will not compile; that is the reason.
:::

## Someone else's account should look like no account at all

With an owner in every row and the caller's name in the service, the service can refuse Bob's `GET /api/accounts/1`. Lesson 07 parked the question of what the refusal should look like; here it is.

There are two honest-sounding answers. `403 Forbidden` says "this exists, and it is not yours". `404 Not Found` says "there is nothing here for you". Think about what each tells a stranger. With 403 for Alice's account and 404 for a missing one, Bob can count upwards from 1 and learn which account numbers exist, how many customers the bank has, and roughly when each account was opened. A 403 is a locked door with a nameplate on it. A 404 is a wall.

So for anything Bob can only *read*, Ledger answers 404, and makes it exactly the same 404 as for an id that never existed. The cleanest way to guarantee "exactly the same" is not to write two branches at all, but to ask the archivist for both conditions at once:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountRepository.java (additions)
  /** Scoping by owner happens in the QUERY, so a user's list can never contain someone else's row. */
  List<Account> findAllByOwnerUserIdOrderByIdAsc(Long ownerUserId);

  /** "This id AND this owner" in one lookup: a foreign account is simply not found. */
  Optional<Account> findByIdAndOwnerUserId(Long id, Long ownerUserId);
```

Spring Data writes both queries from the method names, as in lesson 11. The service uses the second one where it used `findById` before:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java (excerpt)
  public Account getAccount(Long id, String username) {
    return repository.findByIdAndOwnerUserId(id, owner(username).getId()).orElseThrow(() -> new AccountNotFoundException(id));
  }
```

The helper `owner(username)` looks the user up with lesson 31's user repository. A foreign account and a missing one now take the same road: no row, the same not-found exception from lesson 07, the same desk writing the same rejection slip.

Deposits call this same `getAccount` first, the account list uses the first new method, and the history service makes the same check, so balances, deposits and history are equally private.

:::worked Bob reads three accounts
Bob's card, three requests against the finished lesson. Which replies differ, and by how much?

**Solution.** `curl` with Bob's token:

| Request | Status | Body |
|---|---|---|
| `GET /api/accounts/2` | 200 | `{"id":2,"ownerName":"Bob","balance":"50.00",…}` |
| `GET /api/accounts/1` | 404 | `{"detail":"No account with id 1","instance":"/api/accounts/1","status":404,"title":"Account not found","type":"https://ledger.dev/problems/account-not-found","accountId":1}` |
| `GET /api/accounts/999` | 404 | the same, with `999` in place of `1` |

Look at rows two and three: apart from the number Bob typed himself, they are identical. A deposit into account 1 and its history answered 404 as well, and `GET /api/accounts` returned only `[{"id":2,"ownerName":"Bob",…}]`.
:::

## Moving money out is the one place a 403 is honest

Transfers are different, and lesson 15 parked exactly this: "checking that the person asking really owns the account the money leaves". A transfer names two accounts, and the destination may belong to anyone; paying someone else is the point. So the rule is one-sided: money may only *leave* an account the caller owns.

Should a transfer out of Alice's account also be a 404? Consider what the transfer endpoint already reveals. To pay Bob, Alice must name his account, and if she names one that does not exist, the bank must say so (404). So anyone can already learn whether account 1 exists by sending it one cent. Given that, hiding the source account behind a 404 hides nothing, and it would be a lie the bank tells about itself: "account 1 does not exist", while a transfer *to* account 1 succeeds. The honest answer is 403: the account exists, you are known, and the answer is no.

`TransferService.transfer` gains a `username` parameter and one check, placed after both rows have been locked in id order as in lesson 16:

```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transfer/TransferService.java (the new check, excerpt)
    if (!from.isOwnedBy(caller.getId())) {
      throw new AccountAccessDeniedException(fromAccountId, username); // 403: exists, but not yours to debit
    }
```

`AccountAccessDeniedException` is a new exception in `ledger-core` with the message "Account 1 does not belong to bob", and the one desk from lesson 07 gets a handler that writes it as a 403 rejection slip of type `…/forbidden`.

```diagram
{
  "figure": "34.6",
  "caption": "A transfer checks existence before ownership, so a missing account is a 404 for everyone, and only an existing account the caller does not own becomes a 403.",
  "look": "Look at the destination: no arrow asks whose it is. Only the source is compared with the caller, at badge 2, after the existence check of badge 1, which is why Bob can pay Alice but not pay himself from her account.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "TransferService step" },
    { "role": "failure", "label": "refusal (rejection slip)" }
  ],
  "nodes": [
    { "id": "lock", "label": "lock both rows, ascending id", "role": "backend", "x": 0, "y": 0, "w": 210, "h": 40 },
    { "id": "own", "label": "from.isOwnedBy(caller)?", "role": "backend", "mono": true, "accent": true, "x": 0, "y": 90, "w": 210, "h": 40 },
    { "id": "move", "label": "withdraw, deposit, 2 lines", "sub": "201 Created", "role": "backend", "x": 0, "y": 180, "w": 210, "h": 44 },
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

Checked: Bob's `POST /api/transfers` with `{"fromAccountId":1,"toAccountId":2,"amount":"40.00"}` answered `403 application/problem+json` with `{"detail":"Account 1 does not belong to bob","instance":"/api/transfers","status":403,"title":"Forbidden","type":"https://ledger.dev/problems/forbidden","accountId":1}`. His 5.00 from account 2 to account 1 answered `201` with `"fromBalanceAfter":"45.00","toBalanceAfter":"105.00"`.

:::yourturn Does the 403 leak?
(a) What do Bob's transfers `2 → 1` and `2 → 999` answer? (b) Using those two answers, argue whether the 403 for `1 → 2` tells Bob anything he could not already find out.
---
(a) `2 → 1` answered 201 (the 5.00 above) and `2 → 999` answered 404 with `"detail":"No account with id 999"`. (b) It tells him nothing new. Paying someone requires the destination to exist, so the transfer endpoint already reveals which ids exist, to anyone with a card. Given that, the 403 costs nothing and gives an honest reason. Hiding existence completely would need a different design, for example transfers addressed by something other than the account number.
:::

## Reading a refusal: 401, 403 or 404

Ledger now has three refusals that a client must not confuse, and each comes from a different room. This is the part to own: when you see one in the Network tab or a test, it tells you where to look.

| Status | Meaning in Ledger | Who said it | What the counter does |
|---|---|---|---|
| `401` | "I do not know who you are": no card, an expired card or a forged one | the guard at the door, before any of your code runs | lesson 33's interceptor throws the card away and shows the login form |
| `403` | "I know who you are, and the answer is no": money out of an account you do not own, or a page for administrators | the officer (ownership) or the door assistant of the method (role, next section) | nothing special: the page shows the message |
| `404` | "There is nothing here for you": a missing id, or someone else's account when you only read | the officer, through the owner-scoped query | the page shows "not found" |

```diagram
{
  "figure": "34.7",
  "caption": "The three refusals come from different rooms, so the status code alone tells you whether the card, the ownership rule or the role check said no.",
  "look": "Look at where the 401 leaves: at the door, before the controller. A 401 can never be caused by your service code, and a 403 or 404 can never be caused by a missing card.",
  "type": "boxes",
  "width": 520,
  "legend": [
    { "role": "backend", "label": "a room behind the glass" },
    { "role": "failure", "label": "refusal" }
  ],
  "nodes": [
    { "id": "req", "label": "Bob's request", "role": "neutral", "x": 0, "y": 0, "w": 160, "h": 36 },
    { "id": "door", "label": "guard at the door", "sub": "is the card valid?", "role": "backend", "x": 0, "y": 76, "w": 160, "h": 44 },
    { "id": "svc", "label": "officer", "sub": "whose account?", "role": "backend", "accent": true, "x": 0, "y": 166, "w": 160, "h": 44 },
    { "id": "ok", "label": "200 / 201", "role": "backend", "x": 0, "y": 256, "w": 160, "h": 36 },
    { "id": "r401", "label": "401", "sub": "who are you?", "role": "failure", "x": 330, "y": 76, "w": 190, "h": 44 },
    { "id": "r404", "label": "404", "sub": "read: not yours or missing", "role": "failure", "x": 330, "y": 146, "w": 190, "h": 44 },
    { "id": "r403", "label": "403", "sub": "debit from not yours", "role": "failure", "x": 330, "y": 210, "w": 190, "h": 44 }
  ],
  "edges": [
    { "from": "req", "to": "door" },
    { "from": "door", "to": "r401", "label": "no / bad card" },
    { "from": "door", "to": "svc", "label": "card ok" },
    { "from": "svc", "to": "r404", "label": "no row" },
    { "from": "svc", "to": "r403", "label": "not owner" },
    { "from": "svc", "to": "ok", "label": "owner" }
  ]
}
```

:::trap A 403 is not a 401
It is tempting to answer "not your account" with 401, since it is about security. Do not. `401` means "log in again", and lesson 33's interceptor reacts to it by throwing Bob's perfectly valid card away. A refused transfer would log him out. Lesson 31 set the rule for the whole course: 401 means authenticate, 403 means authenticated and not allowed.
:::

:::yourturn Which room said no?
For each symptom, name the room that refused and the first thing you would check. (a) Bob opens his own account page and is sent to the login form. (b) Bob's transfer from account 2 shows "Account 2 does not belong to bob". (c) Alice's detail page for account 2 shows "No account with id 2".
---
(a) The guard at the door: a 401 made the interceptor log him out. Check his card: expired (more than an hour old plus the 60 s of skew), or the server restarted with a different signing secret (lesson 32). (b) The officer: a 403 from the ownership check. Check `accounts.owner_user_id` for account 2: if it is not Bob's user id, the migration's backfill or the account's creation assigned the wrong owner. (c) The officer again, and it is correct: account 2 is Bob's, and for Alice reading it, someone else's account is a 404 by design.
:::

## Roles: a rule about the person, not the row

Ownership covers Bob. Alice, as the bank's administrator, needs the opposite: a page listing every account in the bank. That rule depends on no account at all, only on her role, and lesson 32 already wrote her roles onto her card. Her token's payload includes `"roles":["ADMIN","USER","FACTOR_PASSWORD"]`. (The third one is added by Spring Security 7 to record that she logged in with a password; nothing in Ledger checks it.)

The new endpoint is `GET /api/admin/accounts`, added to the contract with its own tag, `Admin`, so lesson 27's generator produces an `AdminApi` interface for it. Its controller is three lines of work and one line of rule:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/admin/AdminAccountsController.java (excerpt)
  @Override
  @PreAuthorize("hasRole('ADMIN')")                              // the notice on the door
  public ResponseEntity<List<Account>> listAllAccounts() {
    return ResponseEntity.ok(accountService.listAccounts().stream().map(ApiMapper::toApi).toList());
  }
```

**`@PreAuthorize`** puts the rule on the method itself. Spring Security's docs say what it means: "the method can only be invoked if the provided expression `hasRole('ADMIN')` passes".

Who checks it? Lesson 13 introduced the assistant the manager posts at the officer's door, the proxy that opens and commits a transaction around a `@Transactional` method. Method security works the same way. Once the configuration carries **`@EnableMethodSecurity`**, Spring puts an assistant in front of every bean with such a notice; the assistant reads the caller's roles from the security context and either lets the call through or refuses.

On a refusal, in the docs' words, it "throws an `AccessDeniedException`". Ledger's exception desk turns that into a 403 rejection slip, "You are not allowed to do that.", so that every refusal in Ledger looks the same.

Why is this rule on the controller method, when ownership lives in the service? Because it needs nothing but the card. The role is known the moment the request is let in, so the check can run before any work starts, and the notice on the method says plainly, where the endpoint is defined, who may use it. The docs frame the choice the same way: "The main tradeoff seems to be where you want your authorization rules to live." Ownership could not live there, because the controller does not have the account; roles can.

One piece of translation is needed, and it is lookup. Spring Security compares roles as strings that start with `ROLE_`: `hasRole('ADMIN')` is, in the docs' words, "a shortcut for hasAuthority that prefixes ROLE_".

By default, though, it reads permissions from a different claim (`scope`), not from Ledger's `roles` claim. So the security configuration gets a small converter bean that says "read the claim `roles` and put `ROLE_` in front of each entry", and the resource server is told to use it. The two bean methods follow the docs' own recipe with Ledger's claim name; they are listed in full in Your task, and you will not need to remember their names.

:::yourturn The admin and Bob's new account
Bob opens an account with `{"ownerName":"Bob Savings","openingBalance":"5.00"}`. (a) Who owns it? (b) Alice, an administrator, requests `GET /api/accounts/{its id}`. What does she get? (c) Where can she see it?
---
(a) Bob: `openAccount` takes the owner from `currentUser.username()`, never from the body, so `ownerName` is only a label. (b) `404`. Being an administrator changes nothing on the ordinary endpoints: `getAccount` checks ownership only, and roles are checked on the admin endpoint alone. `OwnershipTest` asserts exactly this: 200 for Bob, 404 for Alice. (c) In `GET /api/admin/accounts`, which lists every account.
:::

:::trap A test slice can lose the endpoint without the right kind of assistant
With plain `@EnableMethodSecurity`, the full application served `/api/admin/accounts` correctly, but the lesson's `@WebMvcTest` slice test (lesson 05's rehearsal at a closed window) answered 404 for it. The assistant Spring built for the controller in the slice was the kind that only imitates the controller's *interface*, and Spring MVC did not recognise it as a controller, so the address had no handler. The attribute `proxyTargetClass = true` asks for the other kind, a generated subclass of the controller, which MVC does recognise. The full app already defaults to that kind; the slice does not. Ledger sets the attribute so both behave the same. When a slice test returns 404 for an endpoint that works in the running app, suspect this.
:::

:::tryit Bob in the browser
Start both servers (Your task step 11), log in to the Angular app as `bob` / `password` and look at the accounts page. Then type `/accounts/1` into the address bar, then `/accounts/999`.

**Predict first.** How many cards does the accounts page show? What status does each detail page's request get, and are the two replies different?

**Where to look.** The Network tab: `GET /api/accounts` returns one account. `GET /api/accounts/1` and `GET /api/accounts/999` both return `404 application/problem+json` with type `…/account-not-found`, identical apart from the number. Bob stays logged in, because a 404 is not a 401 and lesson 33's interceptor leaves it alone. Log in as `alice` and the accounts page shows only Alice's account; she sees Bob's only through the admin endpoint.
:::

:::tryit With your assistant: review an ownership change
**Predict first.** Ask your assistant to "add an endpoint that closes an account, `DELETE /api/accounts/{id}`". Before reading its answer, write down the three things it must get right.

**Where to look.** Check that (1) the rule lives in `AccountService`, not only in the controller and never only in Angular; (2) the caller comes from `CurrentUser`, not from a field in the request; (3) someone else's account answers 404, like every other read-or-change of a single account, by going through `getAccount(id, username)` or the owner-scoped query. Also check that it adds the endpoint to the contract first (lesson 26) rather than writing a controller by hand. A version that loads the account with `findById` and compares owners in the controller works today and leaks the day someone adds a second controller.
:::

## Your task

The start state updates every course-owned backend test to the new method signatures (services take a trailing username; `Account` takes an owner id) and adds two test classes. **OwnershipTest** starts the whole server and uses real tokens for Alice and Bob: Bob's list contains only Bob; Bob gets 404 for account 1, its history and a deposit into it; Bob's transfer out of account 1 is a 403 rejection slip; Alice's transfer works; an account Bob opens is 200 for him and 404 for Alice; the admin list is 403 for Bob and 200 for Alice. **AdminAccountsControllerTest** is a web slice test that sends mock cards for an administrator, a plain user and nobody. At the start, the test run stops while compiling, because the new signatures do not exist yet.

:::recipe Add ownership and one administrator page
Work in `practice/` with the IDE's terminal. Paths below are relative to `practice/apps/ledger-api` unless they start with `libs/`.

1. Start the lesson: in the Build tab, press **Start lesson**.

2. The contract. In `practice/libs/api-contract/openapi/ledger-api.yaml`:
   - under `tags:`, after the `Transfers` tag, add:

     ```yaml ledger-api.yaml (tag to add)
       - name: Admin
         description: Bank-wide views — ROLE_ADMIN only
     ```

   - in `POST /api/transfers`, between the `'400'` and `'404'` responses, add:

     ```yaml ledger-api.yaml (response to add under /api/transfers)
             '403':
               $ref: '#/components/responses/Forbidden'
     ```

   - after the whole `/api/transfers` path, just before the top-level `components:` line, add the new path:

     ```yaml ledger-api.yaml (path to add)
       /api/admin/accounts:
         get:
           tags: [Admin]
           summary: Every account in the bank (admins only)
           operationId: listAllAccounts
           responses:
             '200':
               description: All accounts, whoever owns them
               content:
                 application/json:
                   schema:
                     type: array
                     items:
                       $ref: '#/components/schemas/Account'
             '401':
               $ref: '#/components/responses/Unauthorized'
             '403':
               $ref: '#/components/responses/Forbidden'
     ```

   - under `components:` → `responses:`, just before `NotFound:`, add:

     ```yaml ledger-api.yaml (response definition to add)
         Forbidden:
           description: Authenticated, but not allowed to do this (not your account, or not an admin)
           content:
             application/problem+json:
               schema:
                 $ref: '#/components/schemas/ProblemDetail'
     ```

   The next Maven build generates `AdminApi` from it.

3. The migration: create `ledger-core/src/main/resources/db/migration/V7__accounts_owner_user.sql` with the listing in "Every account needs an owner in the book".

4. The entity. In `ledger-core/src/main/java/dev/ledger/account/Account.java`:
   - after the `openedAt` field, add the `ownerUserId` field from the excerpt above;
   - give the constructor a fourth parameter and set it:

     ```java Account.java (the constructor)
       public Account(String ownerName, BigDecimal openingBalance, Instant openedAt, Long ownerUserId) {
         this.ownerName = ownerName;
         this.balance = Money.normalize(openingBalance);
         this.openedAt = openedAt;
         this.ownerUserId = ownerUserId;
       }
     ```

   - add the `isOwnedBy` method from the excerpt after the constructor, and a getter at the end of the class:

     ```java Account.java (getter to add)
       public Long getOwnerUserId() {
         return ownerUserId;
       }
     ```

5. The repository: add the import `java.util.List` and the two methods from "Someone else's account should look like no account at all" to `ledger-core/src/main/java/dev/ledger/account/AccountRepository.java`.

6. The new refusal, `ledger-core/src/main/java/dev/ledger/account/AccountAccessDeniedException.java`:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountAccessDeniedException.java
   package dev.ledger.account;

   /**
    * The caller is authenticated and the account EXISTS, but it is not theirs to act on — the one case
    * where we deliberately say 403 instead of 404: moving money OUT of an account you can name but do
    * not own. The API layer maps it to a 403 problem of type …/forbidden.
    */
   public class AccountAccessDeniedException extends RuntimeException {

     private final Long accountId;

     public AccountAccessDeniedException(Long accountId, String username) {
       super("Account " + accountId + " does not belong to " + username);
       this.accountId = accountId;
     }

     public Long getAccountId() {
       return accountId;
     }
   }
   ```

7. The services, in `ledger-core`. Replace `AccountService.java` with:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/account/AccountService.java
   package dev.ledger.account;

   import dev.ledger.money.Money;
   import dev.ledger.transaction.Transaction;
   import dev.ledger.transaction.TransactionRepository;
   import dev.ledger.user.User;
   import dev.ledger.user.UserRepository;
   import java.math.BigDecimal;
   import java.time.Clock;
   import java.time.Instant;
   import java.util.List;
   import java.util.Optional;
   import java.util.UUID;
   import org.apache.commons.text.WordUtils;
   import org.springframework.stereotype.Service;
   import org.springframework.transaction.annotation.Transactional;

   import com.google.common.base.Preconditions;

   /**
    * Business operations on accounts. Everything it needs arrives through the constructor:
    * the container builds this object AFTER its dependencies exist and hands them in.
    *
    * <p>Since lesson 34 every operation is scoped to the CALLER: the web layer passes the authenticated
    * username down, and this class decides what that user may see. The domain knows nothing about
    * tokens or Spring Security — only about usernames and owners.
    */
   @Service
   public class AccountService {

     private final AccountRepository repository;
     private final TransactionRepository transactions;
     private final UserRepository users;
     private final Clock clock;

     public AccountService(AccountRepository repository, TransactionRepository transactions, UserRepository users, Clock clock) {
       this.repository = repository;
       this.transactions = transactions;
       this.users = users;
       this.clock = clock;
     }

     /** EVERY account — for administrators and internal use only. The API exposes it under /api/admin. */
     public List<Account> listAccounts() {
       return repository.findAll();
     }

     /** The caller's accounts and nothing else: the filter is in the SQL, not in a loop afterwards. */
     public List<Account> listAccounts(String username) {
       return repository.findAllByOwnerUserIdOrderByIdAsc(owner(username).getId());
     }

     public Optional<Account> findAccount(Long id) {
       return repository.findById(id);
     }

     /**
      * The caller's account, or {@link AccountNotFoundException}. Someone else's account gets the SAME
      * exception as a non-existent id: a 404 never confirms that the account exists (a 403 would).
      */
     public Account getAccount(Long id, String username) {
       return repository.findByIdAndOwnerUserId(id, owner(username).getId()).orElseThrow(() -> new AccountNotFoundException(id));
     }

     /** The new account belongs to whoever opened it — the owner is never taken from the request body. */
     public Account openAccount(String ownerName, BigDecimal openingBalance, String username) {
       // Defence in depth: the web layer validates the request, the domain still refuses nonsense.
       Preconditions.checkArgument(openingBalance.signum() >= 0, "openingBalance must not be negative: %s", openingBalance);
       String normalisedOwner = WordUtils.capitalizeFully(ownerName.trim());
       Account account = new Account(normalisedOwner, openingBalance, Instant.now(clock), owner(username).getId());
       return repository.save(account);
     }

     /**
      * One transaction, two writes. If the ledger INSERT fails, the balance UPDATE is rolled back too:
      * Spring wraps this call in a database transaction because of {@code @Transactional}, and any
      * RuntimeException escaping the method marks it rollback-only.
      */
     @Transactional
     public Transaction deposit(Long accountId, BigDecimal amount, String username) {
       Account account = getAccount(accountId, username); // not yours → 404, exactly like a missing account
       account.deposit(amount); // validates amount > 0, updates the managed entity (flushed on commit)
       Transaction entry = Transaction.deposit(accountId, Money.normalize(amount), account.getBalance(), Instant.now(clock), nextReference("DEP"));
       return transactions.save(entry);
     }

     /** The token's subject always names a real user; if it does not, something is badly wrong — fail loudly. */
     private User owner(String username) {
       return users.findByUsername(username).orElseThrow(() -> new IllegalArgumentException("No user named " + username));
     }

     private static String nextReference(String prefix) {
       return prefix + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
     }
   }
   ```

   Replace `ledger-core/src/main/java/dev/ledger/transaction/TransactionQueryService.java` with:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/transaction/TransactionQueryService.java
   package dev.ledger.transaction;

   import dev.ledger.account.AccountNotFoundException;
   import dev.ledger.account.AccountRepository;
   import dev.ledger.user.UserRepository;
   import java.time.Instant;
   import org.springframework.data.domain.Page;
   import org.springframework.data.domain.Pageable;
   import org.springframework.stereotype.Service;
   import org.springframework.transaction.annotation.Transactional;

   /** Read side of the ledger. readOnly = true: no dirty checking, and the driver may optimise. */
   @Service
   public class TransactionQueryService {

     private final AccountRepository accounts;
     private final TransactionRepository transactions;
     private final UserRepository users;

     public TransactionQueryService(AccountRepository accounts, TransactionRepository transactions, UserRepository users) {
       this.accounts = accounts;
       this.transactions = transactions;
       this.users = users;
     }

     /** History is as private as the balance: another user's account is a 404 here too. */
     @Transactional(readOnly = true)
     public Page<Transaction> history(Long accountId, Instant from, Instant to, Pageable pageable, String username) {
       Long ownerId = users.findByUsername(username).orElseThrow(() -> new IllegalArgumentException("No user named " + username)).getId();
       if (accounts.findByIdAndOwnerUserId(accountId, ownerId).isEmpty()) {
         throw new AccountNotFoundException(accountId);
       }
       return transactions.findHistory(accountId, from, to, pageable);
     }
   }
   ```

   In `ledger-core/src/main/java/dev/ledger/transfer/TransferService.java`:
   - add three imports: `dev.ledger.account.AccountAccessDeniedException`, `dev.ledger.user.User`, `dev.ledger.user.UserRepository`;
   - add a field `private final UserRepository users;`, a constructor parameter `UserRepository users` right after `TransactionRepository transactions`, and `this.users = users;` in the constructor;
   - give `transfer` a fourth parameter, `String username`;
   - right after the `SameAccountTransferException` check, look the caller up:

     ```java TransferService.java (line to add)
         User caller = users.findByUsername(username).orElseThrow(() -> new IllegalArgumentException("No user named " + username));
     ```

   - right after the line `Account to = from == first ? second : first;`, add the ownership check from "Moving money out is the one place a 403 is honest".

8. Who is calling, in `ledger-app`: create `ledger-app/src/main/java/dev/ledger/security/CurrentUser.java` with the listing in "The name comes from the card, never from the slip".

9. The controllers pass the name down. In each of the three, add the import `dev.ledger.security.CurrentUser`, a field `private final CurrentUser currentUser;`, a second constructor parameter `CurrentUser currentUser` with `this.currentUser = currentUser;`, and `currentUser.username()` as the new last argument of every service call:
   - `account/AccountController.java`: `listAccounts(currentUser.username())`, `getAccount(id, currentUser.username())`, `openAccount(request.getOwnerName(), request.getOpeningBalance(), currentUser.username())`, `deposit(id, request.getAmount(), currentUser.username())`;
   - `transfer/TransferController.java`: `transfer(request.getFromAccountId(), request.getToAccountId(), request.getAmount(), currentUser.username())`;
   - `transaction/TransactionController.java`: `history(id, from, to, pageable, currentUser.username())`.

10. The administrator page and the security configuration.
    - Create `ledger-app/src/main/java/dev/ledger/admin/AdminAccountsController.java`:

      ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/admin/AdminAccountsController.java
      package dev.ledger.admin;

      import dev.ledger.account.AccountService;
      import dev.ledger.api.AdminApi;
      import dev.ledger.api.model.Account;
      import dev.ledger.web.ApiMapper;
      import java.util.List;
      import org.springframework.http.ResponseEntity;
      import org.springframework.security.access.prepost.PreAuthorize;
      import org.springframework.web.bind.annotation.RestController;

      /**
       * GET /api/admin/accounts — the bank-wide view. ROLE-based, not ownership-based: the rule is a
       * declaration on the method, evaluated by method security BEFORE the body runs. A caller without
       * ROLE_ADMIN gets an AccessDeniedException → 403 problem; the service is never called.
       */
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

    - In `ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java`: delete the line `import static org.springframework.security.config.Customizer.withDefaults;` (no longer used); add three imports:

      ```java SecurityConfig.java (imports to add)
      import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
      import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
      import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
      ```

      put `@EnableMethodSecurity(proxyTargetClass = true)` on the line above `@Import(JwtConfig.class)`; change the chain method's signature to `SecurityFilterChain securityFilterChain(HttpSecurity http, JwtAuthenticationConverter jwtAuthenticationConverter) throws Exception`; replace `.oauth2ResourceServer(oauth2 -> oauth2.jwt(withDefaults()));` with

      ```java SecurityConfig.java (the changed line)
              .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter)));
      ```

      and add these three beans right after the chain method:

      ```java SecurityConfig.java (beans to add)
        /** Reads the token's `roles` claim and prefixes ROLE_, which is what hasRole('ADMIN') looks for. */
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

        /** The "who is calling" helper, as a bean: controllers inject it, @WebMvcTest slices get it through this config. */
        @Bean
        CurrentUser currentUser() {
          return new CurrentUser();
        }
      ```

11. The two 403 rejection slips. In `ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java`, add the imports `dev.ledger.account.AccountAccessDeniedException` and `org.springframework.security.access.AccessDeniedException`, a constant under the existing ones:

    ```java ApiExceptionHandler.java (constant to add)
      private static final URI FORBIDDEN = URI.create("https://ledger.dev/problems/forbidden");
    ```

    and, after the handler for `SameAccountTransferException`, two handlers:

    ```java ApiExceptionHandler.java (handlers to add)
      /** 403 from the domain: the account exists, the caller is known, and the answer is still no. */
      @ExceptionHandler(AccountAccessDeniedException.class)
      ProblemDetail handleAccountAccessDenied(AccountAccessDeniedException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, ex.getMessage());
        problem.setTitle("Forbidden");
        problem.setType(FORBIDDEN);
        problem.setProperty("accountId", ex.getAccountId());
        return problem;
      }

      /** 403 from method security (@PreAuthorize): keeps every refusal a problem document. */
      @ExceptionHandler(AccessDeniedException.class)
      ProblemDetail handleAccessDenied(AccessDeniedException ex) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, "You are not allowed to do that.");
        problem.setTitle("Forbidden");
        problem.setType(FORBIDDEN);
        return problem;
      }
    ```

12. Run the tests, from `apps/ledger-api`:

    ```bash
    ./mvnw test
    ```

    This regenerates the interfaces from the contract, compiles everything and runs every backend test, this lesson's and all earlier ones. Expect `Failures: 0, Errors: 0` and `BUILD SUCCESS`. To try it by hand, run `npx nx serve ledger-api` and `npx nx serve ledger-web` from `practice/` and do the Try it "Bob in the browser".

13. Press **Check my work** at the top of the lesson. The checks run the backend tests of this and every earlier backend lesson and read your sources: the migration's order, the owner-scoped service methods, `CurrentUser`, the converter, method security, the admin controller, the two 403 handlers and the contract. (From a terminal: `npm run check -- 34` in the course folder.)
:::

Checked: at the solution, `OwnershipTest` (6 tests) and `AdminAccountsControllerTest` (3) pass, and the full backend run of lessons 04 to 34 reports 0 failures.

## Takeaways

1. Authentication says who is calling; authorization decides what they may do, and it is decided on the server where the needed facts are: the caller's name from the checked card (never from the request) and the account's owner from the database. A check that lives only in the browser protects nothing.
2. Ownership depends on the row, so it lives in the service and is expressed in the query: someone else's account, when you only read it, is the same 404 as a missing one, while moving money out of an account you can name but do not own is an honest 403.
3. Read refusals by their status: 401 comes from the door (the card), 403 from a rule that knows who you are, 404 from a lookup that found nothing for you; a role, which depends only on the card, can be checked on the method with `@PreAuthorize`.

## Suggested reading

- [Spring Security — Method security](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html): "How method security works" (the proxy and the `AccessDeniedException`), `@PreAuthorize`, and the comparison of request-level and method-level rules.
- [Spring Security — Resource server JWT: configuring authorization](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html#oauth2resourceserver-jwt-authorization): the `SCOPE_` default, then the custom claim name and prefix recipes that `rolesConverter` follows.
- [Spring Security — Testing JWT with MockMvc](https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/oauth2.html#testing-jwt): how `AdminAccountsControllerTest` sends a mock card through the app's own converter.
- [Spring Security — Multi-factor authentication](https://docs.spring.io/spring-security/reference/servlet/authentication/mfa.html): where `FACTOR_PASSWORD` in Alice's token comes from.
