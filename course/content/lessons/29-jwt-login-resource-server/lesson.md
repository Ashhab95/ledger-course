---
id: "29"
slug: "29-jwt-login-resource-server"
title: "Issuing and validating JWTs"
phase: 5
minutes: 110
format: 3
concepts:
  - { name: "Spring Security — OAuth 2.0 Resource Server JWT", url: "https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html" }
  - { name: "Spring Security API — NimbusJwtEncoder", url: "https://docs.spring.io/spring-security/site/docs/current/api/org/springframework/security/oauth2/jwt/NimbusJwtEncoder.html" }
  - { name: "Spring Boot — OAuth2 resource server", url: "https://docs.spring.io/spring-boot/reference/security/oauth2.html" }
  - { name: "RFC 7519 — JSON Web Token", url: "https://www.rfc-editor.org/rfc/rfc7519" }
files:
  - "libs/api-contract/openapi/ledger-api.yaml"
  - "apps/ledger-api/ledger-app/pom.xml"
  - "apps/ledger-api/ledger-app/src/main/resources/application.yaml"
  - "apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/JwtConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/TokenService.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/AuthController.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java"
  - "apps/ledger-api/ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java"
prereqs: ["28", "23"]
figures: 7
deferred:
  - { what: "the Angular login page, keeping the token in the browser and attaching it to every request", where: "lesson 30" }
  - { what: "turning the `roles` claim back into authorities, and the first rules that answer 403", where: "lesson 31" }
  - { what: "supplying the real secret to the packaged application instead of the dev value in the file", where: "lesson 41" }
  - { what: "checking the issuer claim, and signing with a private key so other services can verify without being able to issue", where: "lesson 47" }
---

After lesson 28, Ledger has a guard at the door. Every request must carry Alice's name and password, and the guard checks the password against a slow BCrypt hash, about 80 ms, every single time. The Angular app of lesson 30 would have to keep her password in the browser to send it again and again. This lesson changes the kind of proof. Alice shows her password once, at a new endpoint `POST /api/auth/login`, and gets back a token: a short string, stamped by the bank, that says "this is alice until 08:04". Every later request carries the token, and the guard checks the stamp in a few microseconds, without looking anything up. By the end you can decode a real token from Ledger and read it, say what its stamp guarantees and what it does not, and tell from a rejected request which check refused it.

```diagram
{
  "type": "map",
  "view": "click-path",
  "highlight": "security",
  "builtThrough": "29",
  "figure": "29.1",
  "caption": "This lesson rebuilds the guard of lesson 28: it now checks a stamped token on every request, and a password only once, at login.",
  "look": "Look at what sits under the crimson box: the controller, the service, the database. A token request is let through or refused before any of them, exactly like lesson 28's, but the guard no longer needs the database to decide."
}
```

Figure 29.1 is the click path once more, with the guard in crimson. Nothing below the guard changes in this lesson. What changes is what Alice carries through the door, and what the guard does with it.

## Why a password on every request is the wrong proof

Lesson 28's worked example measured it: every request that carries a password costs about 80 ms of BCrypt, on purpose, and a request without credentials costs about 3. With HTTP Basic, every request carries the password. A page that shows Alice's accounts and her history sends several requests, so she pays the slow check several times for one click.

The cost in time is the smaller problem. To send the password with every request, the browser must keep it, readable, for as long as Alice uses the app; any code that runs on the page can read it, and a password works everywhere and for ever. A password is the wrong thing to hand round the building.

Picture a better branch. At the front desk, once, a clerk checks Alice's password the slow way. Then the bank gives her a card: her name, her roles, an expiry time, and the bank's stamp, which nobody outside the bank can make. At every door after that, the guard looks at two things only: is the stamp genuine, and has the card expired? He phones nobody. If the card is lost, it stops working at the expiry time, and it never opened anything a password would not.

That card is a **token**: a value the server gives a client after checking its credentials, which the client then presents instead of the credentials. Ledger's kind is a **bearer token**: whoever bears it is treated as Alice, the way whoever holds a cinema ticket gets in. That makes it valuable, which is why it expires.

```diagram
{
  "figure": "29.2",
  "type": "sequence",
  "width": 520,
  "caption": "One login pays for BCrypt once and returns a stamped token; every later request is checked by recomputing the stamp, which takes microseconds.",
  "look": "Look at message 4: the password never travels again. What the guard checks is a stamp it can recompute from its own secret, without touching the users table.",
  "legend": [
    { "role": "neutral", "label": "client" },
    { "role": "backend", "label": "Ledger's server" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "c", "label": "curl", "role": "neutral", "mono": true },
    { "id": "ac", "label": "login", "sub": "controller", "role": "backend" },
    { "id": "am", "label": "checker", "sub": "BCrypt", "role": "backend" },
    { "id": "ts", "label": "issuer", "sub": "stamps", "role": "backend" },
    { "id": "bf", "label": "guard", "sub": "checks stamp", "role": "backend" }
  ],
  "messages": [
    { "from": "c", "to": "ac", "label": "POST /api/auth/login", "mono": true, "step": 1 },
    { "from": "ac", "to": "am", "label": "check ≈ 80 ms", "step": 2 },
    { "from": "ac", "to": "ts", "label": "issue(alice)", "mono": true, "step": 3 },
    { "from": "ac", "to": "c", "label": "200 + token", "style": "dashed" },
    { "from": "c", "to": "bf", "label": "GET + token", "style": "accent", "step": 4 },
    { "from": "bf", "to": "bf", "label": "stamp, expiry", "step": 5 },
    { "from": "bf", "to": "c", "label": "200 ≈ 4 ms", "style": "dashed" }
  ]
}
```

The rest of the lesson follows that one token: how login issues it, what it looks like inside, what its stamp is, how the guard checks it, and how it dies.

## Login issues the card

The card is issued at a new endpoint, and since lesson 23 every endpoint starts in the contract. The contract gains one operation, `POST /api/auth/login`, whose body is `{"username": …, "password": …}` and whose answer is `{"accessToken": …, "expiresAt": …}`. Writing operations and schemas is lesson 23's skill, and the task lists the YAML.

One new thing in the contract is worth understanding. The file now declares a security scheme named bearerAuth, meaning "send the token in an Authorization header, after the word Bearer". It says at the top that every operation needs it, and lets the two public operations opt out with an empty list, `security: []`.

These lines describe; they enforce nothing. Spring's filter chain decides who gets in. The description tells Swagger UI to show a padlock and a field for the token, and tells the generated Angular client which calls should carry one. If the description and the chain ever disagree, the chain wins and the documentation is wrong.

From the contract, lesson 24's plugin generates an `AuthApi` interface with one method, `login`, and the controller implements it (lesson 25's pattern):

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/AuthController.java (the method)
  @Override
  public ResponseEntity<TokenResponse> login(LoginRequest request) {
    Authentication authentication = authenticationManager.authenticate(
        UsernamePasswordAuthenticationToken.unauthenticated(request.getUsername(), request.getPassword()));
    TokenService.IssuedToken token = tokens.issue(authentication);
    return ResponseEntity.ok(new TokenResponse().accessToken(token.value()).expiresAt(token.expiresAt()));
  }
```

Read it as three lines of the front desk. The first asks Spring's **`AuthenticationManager`** to check the name and password. It is the same checker as lesson 28's Figure 28.8: it calls your adapter and compares the BCrypt hash, so all of lesson 28's work is reused, now once per login instead of once per request. The long expression inside the call only wraps the name and the password in the form the checker accepts; you met its class name in lesson 28's trace, where "token" is Spring's word for an identity claim, not the JWT of this lesson.

The second line hands the checked identity to `TokenService`, which stamps the card (the next sections open it). The third sends the token back with its expiry time.

Spring builds that checker but does not put it on the roster by default, so `SecurityConfig` gains a three-line `@Bean` method that exposes it. That method is boilerplate you paste; the task lists it.

When the password is wrong, `authenticate` throws an `AuthenticationException`. Lesson 06's one desk that writes every rejection slip gets one more method for it: a 401 problem document that says "Username or password is incorrect." The real exchanges:

```terminal
$ curl -s -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' \
    -d '{"username":"alice","password":"password"}'
{"accessToken":"eyJraWQiOiJQazRIbHFHWUZnelZkMmlFclV6WnpD…","expiresAt":"2026-12-22T08:04:27.…Z"}
$ curl -si -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' \
    -d '{"username":"alice","password":"wrong"}'
HTTP/1.1 401
Content-Type: application/problem+json

{"detail":"Username or password is incorrect.","instance":"/api/auth/login","status":401,"title":"Bad credentials","type":"https://ledger.dev/problems/bad-credentials"}
```

A login for the unknown name `mallory` gets a byte-identical body, and takes the same 80 ms, for the reasons lesson 28 gave: the client is never told which half was wrong. The login endpoint itself is public, because lesson 28's rule list already permitted everything under `/api/auth`: you cannot be logged in before you log in.

## What the card looks like: a JWT

The `accessToken` is a **JWT**, a JSON Web Token: the standard format for such cards, defined in RFC 7519 as "a compact, URL-safe means of representing claims to be transferred between two parties". It is three pieces of text joined by dots: a header, a payload, and a signature.

The first two pieces are JSON written in **Base64url**, lesson 28's Base64 with two characters swapped and the trailing = signs dropped, so that the text is safe inside a URL and a header. Base64 is not encryption, so anyone holding the token can read them. Do it now.

:::worked Decode Alice's token
Take the token from the login above, kept in a shell variable `TOKEN` (the Try-it later in this lesson shows the one-line way to do that), and turn its first two pieces back into text, with Node and nothing else:

```bash
node -e 'for (const p of process.argv[1].split(".").slice(0,2)) console.log(Buffer.from(p,"base64url").toString())' "$TOKEN"
```

What does each piece hold?

**Solution.** The run printed the first two pieces; the third is 43 characters that stand for 32 raw bytes.

| Piece | Length | Decoded |
|---|---|---|
| header | 106 characters | `{"kid":"Pk4HlqGYFgzVd2iErUzZzCXur_lVB0-uD5Xgrj9rJvM","typ":"JWT","alg":"HS256"}` |
| payload | 143 characters | `{"iss":"ledger","sub":"alice","exp":1797926667,"iat":1797923067,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}` |
| signature | 43 characters | 32 bytes: the stamp, explained next |

The payload is what the card says. Its fields are called **claims**, and four of them are standard names from the RFC:

| Claim | Stands for | Alice's value |
|---|---|---|
| `iss` | issuer: who made the card | `ledger` |
| `sub` | subject: whom the card is about | `alice` |
| `iat` | issued at, in seconds since 1970 | 07:04:27 UTC |
| `exp` | expires: the time "on or after which the JWT MUST NOT be accepted" | 08:04:27 UTC, one hour later |

`roles` is Ledger's own claim. Its third entry, FACTOR_PASSWORD, is the record of how Alice proved who she was, which lesson 28's trace showed among her authorities; `TokenService` copies every authority into the claim.

The header says which stamping method was used (alg, here HS256) and carries a key identifier (kid) the library derived from the key. Both are lookup.
:::

```diagram
{
  "figure": "29.3",
  "type": "boxes",
  "width": 520,
  "height": 170,
  "caption": "A JWT is two readable JSON documents and a signature over both; only the signature needs the secret.",
  "look": "Look at the arrows into the signature: it is computed from the first two pieces plus the secret, so changing one character of the payload makes it wrong.",
  "legend": [
    { "role": "infra", "label": "Base64url text anyone can decode" },
    { "role": "build", "label": "needs the secret" },
    { "line": "muted", "label": "input to the signature" }
  ],
  "nodes": [
    { "id": "h", "label": "eyJraWQi…", "sub": "header · 106 chars", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
    { "id": "p", "label": "eyJpc3Mi…", "sub": "payload · 143 chars", "role": "infra", "mono": true, "x": 185, "y": 0, "w": 150, "h": 44 },
    { "id": "s", "label": "knzQJESE…", "sub": "signature · 43 chars", "role": "build", "mono": true, "accent": true, "x": 370, "y": 0, "w": 150, "h": 44 },
    { "id": "hd", "label": "alg HS256, typ JWT", "sub": "kid", "role": "infra", "x": 0, "y": 110, "w": 150, "h": 44 },
    { "id": "pd", "label": "sub alice, iss ledger", "sub": "iat, exp, roles", "role": "infra", "x": 185, "y": 110, "w": 150, "h": 44 },
    { "id": "key", "label": "jwt-secret", "sub": "server only", "role": "build", "mono": true, "x": 370, "y": 110, "w": 150, "h": 44 }
  ],
  "edges": [
    { "from": "h", "to": "hd", "label": "decode" },
    { "from": "p", "to": "pd", "label": "decode" },
    { "from": "key", "to": "s", "label": "HMAC-SHA256", "mono": true },
    { "from": "h", "to": "s", "style": "muted", "via": [ { "x": 75, "y": -24 }, { "x": 445, "y": -24 } ] },
    { "from": "p", "to": "s", "label": "signed", "style": "muted", "via": [ { "x": 260, "y": -24 }, { "x": 445, "y": -24 } ] }
  ]
}
```

:::trap A signed token is not an encrypted token
Anyone who sees Alice's token can read every claim in it, as the worked example did without any key. The stamp proves who wrote the claims and that nobody changed them; it hides nothing. Never put a secret, a balance or anything private in a payload. And treat the token itself like a password while it lives: whoever holds it is Alice until it expires.
:::

## What the stamp is: a signature

If anyone can read the payload, anyone can also edit it: change `"sub":"alice"` to `"sub":"bob"`, encode it again, and send it. What stops that is the third piece.

Lesson 28 gave you the fingerprint picture of a hash: the same text always gives the same fingerprint, and the fingerprint cannot be turned back into the text. Now mix a secret into the text before taking the fingerprint. Anyone can take the fingerprint of the header and payload, but only someone who knows the secret can produce *this* fingerprint. A fingerprint with a secret mixed in is an **HMAC**, and a token's third piece made that way is its **signature**. Ledger's method, HS256 in the header, is HMAC with the SHA-256 hash, and the secret is a string in Ledger's configuration that never leaves the server.

To check a token, the server recomputes the signature from the header and payload it received, with its own secret, and compares. Edit one character of the payload and the recomputed signature differs from the one in the token; producing a matching one would need the secret.

:::worked Recompute the stamp
Is the signature really nothing but an HMAC of the first two pieces? Compute it outside Spring and compare.

**Solution.** In Node, with the dev secret from `application.yaml` (shown later in this lesson):

```bash
node -e 'const c=require("crypto"); const [h,p,s]=process.argv[1].split(".");
  const mine=c.createHmac("sha256","ledger-dev-only-secret-change-me-in-production-0123456789").update(h+"."+p).digest("base64url");
  console.log(mine, s, mine===s)' "$TOKEN"
```

| | value |
|---|---|
| computed | `knzQJESE_aPAIhRKKSS_-FjwQ4zc1LA0baaYCno1m_M` |
| third piece of the token | `knzQJESE_aPAIhRKKSS_-FjwQ4zc1LA0baaYCno1m_M` |
| equal | `true` |

So the guard's main check is one HMAC over about 250 characters: microseconds. The same run shows the price of this design. Any program that knows the secret can make tokens the server will accept. We signed a payload for `mallory`, a user who does not exist, with the issuer `somebody-else`, and the server answered `200`.
:::

That last result says exactly what the stamp is worth, and the table is the part of this lesson to own.

| The signature guarantees | The signature does not guarantee |
|---|---|
| the claims were written by someone holding the secret | that the claims are secret (anyone can read them) |
| nobody changed a character since | that the user still exists, or still has those roles |
| | that the token has not been copied or stolen |
| | that the token was issued by Ledger's login, rather than by any other holder of the secret |

The last row is why the secret is the whole of the scheme's security, and why it must never be committed for production. Checking the `iss` claim against "ledger", and using a private key to sign so that other services can verify tokens without being able to make them, belong to lesson 47, where several services share one login.

```diagram
{
  "figure": "29.4",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "caption": "The guard checks a token in a fixed order, and the first failed check decides the 401.",
  "look": "Look at panel (b): the payload decodes perfectly and its expiry is fine, but the check before them already failed. An edited token is refused before its claims are trusted.",
  "legend": [
    { "role": "infra", "label": "token sent" },
    { "role": "backend", "label": "check passed" },
    { "role": "failure", "label": "check failed → 401" },
    { "box": "dashed", "label": "not reached" }
  ],
  "panels": [
    { "title": "(a) Alice's token, as issued", "spec": { "type": "boxes", "nodes": [
      { "id": "t", "label": "sub alice", "role": "infra", "x": 0, "y": 0, "w": 110, "h": 40 },
      { "id": "sig", "label": "signature ✓", "role": "backend", "x": 137, "y": 0, "w": 110, "h": 40 },
      { "id": "exp", "label": "exp ✓", "role": "backend", "x": 274, "y": 0, "w": 110, "h": 40 },
      { "id": "r", "label": "200", "sub": "authenticated", "role": "backend", "accent": true, "x": 410, "y": 0, "w": 110, "h": 40 } ],
      "edges": [ { "from": "t", "to": "sig" }, { "from": "sig", "to": "exp" }, { "from": "exp", "to": "r" } ] } },
    { "title": "(b) payload edited to sub bob", "spec": { "type": "boxes", "nodes": [
      { "id": "t", "label": "sub bob", "role": "infra", "x": 0, "y": 0, "w": 110, "h": 40 },
      { "id": "sig", "label": "signature ✗", "sub": "Invalid signature", "role": "failure", "accent": true, "x": 137, "y": 0, "w": 110, "h": 40 },
      { "id": "exp", "label": "exp", "role": "backend", "dashed": true, "x": 274, "y": 0, "w": 110, "h": 40 },
      { "id": "r", "label": "401", "sub": "invalid_token", "role": "failure", "x": 410, "y": 0, "w": 110, "h": 40 } ],
      "edges": [ { "from": "t", "to": "sig" }, { "from": "sig", "to": "r", "via": [ { "x": 192, "y": 58 }, { "x": 465, "y": 58 } ] } ] } },
    { "title": "(c) stamped correctly, exp two minutes ago", "spec": { "type": "boxes", "nodes": [
      { "id": "t", "label": "sub alice", "role": "infra", "x": 0, "y": 0, "w": 110, "h": 40 },
      { "id": "sig", "label": "signature ✓", "role": "backend", "x": 137, "y": 0, "w": 110, "h": 40 },
      { "id": "exp", "label": "exp ✗", "sub": "Jwt expired at …", "role": "failure", "accent": true, "x": 274, "y": 0, "w": 110, "h": 40 },
      { "id": "r", "label": "401", "sub": "invalid_token", "role": "failure", "x": 410, "y": 0, "w": 110, "h": 40 } ],
      "edges": [ { "from": "t", "to": "sig" }, { "from": "sig", "to": "exp" }, { "from": "exp", "to": "r" } ] } }
  ]
}
```

:::keyidea The stamp, not the claims, is what the server trusts
A JWT's claims are readable by anyone; its signature can only be made with the server's secret. The server trusts a token because it can recompute the signature, so it trusts exactly as far as the secret is kept: whoever has the secret can be anyone.
:::

## The guard checks the stamp without phoning anyone

The issuing side is done. The checking side replaces one line of lesson 28's chain. Where the chain said `httpBasic(withDefaults())`, it now says:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java (the new line in the chain)
        .oauth2ResourceServer(oauth2 -> oauth2.jwt(withDefaults()));
```

Spring Security borrows a word from **OAuth 2.0**, the standard most token systems are built on: an API that accepts bearer tokens and checks them is a **resource server**. In OAuth the tokens usually come from a separate login service; Ledger issues its own, so it is both the front desk and the guard. That is allowed, and it keeps everything in one program. The method's name is lookup, like the rest of the chain's vocabulary; what you must recognise is that this line is "the guard now reads tokens".

The line swaps the filter that reads credentials. The start-up list of filters now has thirteen entries; the Basic filter is gone, and in its place are `BearerTokenAuthenticationFilter` and one that publishes a small description of the resource server (lookup). The new filter does what the documentation lists in five numbered steps, which come down to: read the bearer header, pass the token to a **`JwtDecoder`** that "decodes, verifies, and validates" it, and if it passes, write the user on the note of lesson 28.

The decoder is the part that knows the secret. Ledger builds it, and the matching encoder that `TokenService` stamps with, in one configuration class, `JwtConfig`, from the same secret:

```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/JwtConfig.java (the two beans)
  @Bean
  JwtEncoder jwtEncoder(SecretKey key) {
    return NimbusJwtEncoder.withSecretKey(key).build();
  }

  @Bean
  JwtDecoder jwtDecoder(SecretKey key) {
    return NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
  }
```

The full class is boilerplate given in the task. The one idea to see in it is that both beans are built from the same `SecretKey`, which is what HS256 means: one secret stamps and the same secret checks. (The two classes come from Spring Security, wrapping a JWT library called Nimbus that the resource-server starter brings; Ledger needs no other JWT library.)

The decoder runs its checks in the order of Figure 29.4: the signature first, then the expiry. It checks nothing else by default. It does not look Alice up in the users table, which is the point: the server can check a token with nothing but its secret and a clock.

:::worked Alice's token at the door, in the server's own words
With security logging at `TRACE` (lesson 28), send `GET /api/accounts` with Alice's token. What do the lines say, how long does it take, and what is on the note?

**Solution.** The lines from our run:

```terminal
Invoking BearerTokenAuthenticationFilter (7/13)
Authenticating request with JwtAuthenticationProvider (1/2)
Returning no authorities since could not find any claims that might contain scopes
Authenticated token
Set SecurityContextHolder to JwtAuthenticationToken [Principal=… Granted Authorities=[FactorGrantedAuthority [authority=FACTOR_BEARER, …]]]
Secured GET /api/accounts
```

The answer was `200`. Timed with curl, three requests with the token took 21 ms (the first after start-up), then 3.9 and 4.0 ms; three logins took 79–80 ms each. The slow check moved to the login and stayed there.

Look at the third line. The decoder knows to turn a claim named `scope` into authorities (the documentation: it prefixes "each scope with the string 'SCOPE_'"); Ledger's claim is called `roles`, which it does not know, so the authenticated Alice has no `ROLE_ADMIN` on her note yet. Every rule so far only asks "is this a known user?", so nothing breaks today. Teaching the guard to read `roles` is lesson 31.
:::

:::tryit A token in your own terminal
**Predict first.** With your finished server running (started from apps/ledger-api the usual way, as in lesson 28), you will log Bob in and use his token. Before running anything, write down Bob's roles claim, and whether listing accounts with his token will take nearer 4 ms or 80 ms. In a second terminal, the first command logs Bob in and keeps his token in a shell variable; the second lists accounts with it:

```bash
TOKEN=$(curl -s -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' -d '{"username":"bob","password":"password"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).accessToken')
curl -s -o /dev/null -w "%{http_code} %{time_total}\n" -H "Authorization: Bearer $TOKEN" localhost:8080/api/accounts
```

**Where to look.** The status is 200 and the time a few milliseconds (the very first request after start-up is slower). Decode the payload with the worked example's command: Bob's roles claim is `["USER","FACTOR_PASSWORD"]`. Then change one character in the middle of the token's last piece and send it again: 401, and `curl -si` shows "Invalid signature" in the challenge. (Change a middle character: the last character of a 43-character piece carries padding bits, and some edits there decode to the same bytes.) Stop the server with Ctrl+C.
:::

## Stateless: the server remembers nothing

Lesson 28 switched sessions off and promised that this lesson would say why that pays. Here is the payoff, as three experiments from the builder's run.

- **A restart changes nothing.** We stopped the server, started it again, and sent the token issued before the restart: `200`. The server had no note about Alice to lose; the token carried everything, and the secret was the same.
- **Changing the secret logs everyone out.** We restarted with a different secret: the old token got `401 … Invalid signature`, and a fresh login worked. Every token ever issued died at once.
- **Nothing else can end a token.** There is no list of valid tokens on the server, so there is no entry to delete. A token stops working when its `exp` passes, and not before.

Compare lesson 28's cloakroom picture. With sessions, the server holds the coat and Alice holds a numbered stub; to log her out, the server throws the coat away. With tokens, Alice carries everything herself, stamped; the server holds only the stamp. A second copy of the server, or a restarted one, checks her card just as well, because it has the same stamp. That is what **stateless** buys, and what it costs is control: a card already handed out cannot be taken back.

```diagram
{
  "figure": "29.5",
  "type": "compare",
  "width": 520,
  "caption": "A session server keeps what it knows about Alice and can forget it at once; a token server keeps only its secret, so any copy can check her, and nothing can recall a token early.",
  "look": "Look at the right-hand side: the only thing in server memory is the secret. That is why a restart changes nothing, and why logging out cannot reach a copied token.",
  "legend": [
    { "role": "frontend", "label": "what Alice carries" },
    { "role": "backend", "label": "the server" },
    { "role": "infra", "label": "kept in server memory" }
  ],
  "left": { "title": "session (lesson 28's kit)", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "cookie", "sub": "a number only", "role": "frontend", "x": 0, "y": 0, "w": 95, "h": 44 },
    { "id": "s", "label": "server", "role": "backend", "x": 175, "y": 0, "w": 65, "h": 44 },
    { "id": "n", "label": "note: Alice", "sub": "delete = logout", "role": "infra", "x": 115, "y": 110, "w": 125, "h": 44 } ],
    "edges": [ { "from": "b", "to": "s", "label": "number" }, { "from": "s", "to": "n", "label": "looks up" } ] } },
  "right": { "title": "token (Ledger)", "spec": { "type": "boxes", "nodes": [
    { "id": "b", "label": "JWT", "sub": "all of it, stamped", "role": "frontend", "x": 0, "y": 0, "w": 105, "h": 44 },
    { "id": "s", "label": "server", "role": "backend", "x": 175, "y": 0, "w": 65, "h": 44 },
    { "id": "n", "label": "the secret", "sub": "nothing per user", "role": "infra", "accent": true, "x": 115, "y": 110, "w": 125, "h": 44 } ],
    "edges": [ { "from": "b", "to": "s", "label": "token" }, { "from": "s", "to": "n", "label": "recomputes" } ] } },
  "verdict": "Sessions can be revoked one by one; tokens can only expire, or all die together when the secret changes."
}
```

So the expiry time is the main safety lever, and Ledger's is one hour. The decoder is slightly lenient about it. Clocks on different machines disagree by a few seconds, so by default, in the documentation's words, "Resource Server configures a clock skew of 60 seconds": a token is still accepted for up to a minute after its `exp`. We signed tokens by hand to see the edge.

```diagram
{
  "figure": "29.6",
  "type": "timeline",
  "width": 520,
  "caption": "A token is accepted until its exp plus 60 seconds of clock skew; after that every request with it is a 401.",
  "look": "Look at the band between 0 and +60 s: the token is already past its exp and still accepted. The token we sent at +30 s got 200; the one at +120 s got 401.",
  "legend": [
    { "role": "backend", "label": "accepted" },
    { "role": "build", "label": "accepted only because of clock skew" },
    { "role": "failure", "label": "401 Jwt expired" }
  ],
  "rows": [
    { "label": "Alice's token", "segments": [
      { "from": -180, "to": 0, "label": "valid", "role": "backend" },
      { "from": 0, "to": 60, "role": "build" },
      { "from": 60, "to": 180, "role": "failure" }
    ] }
  ],
  "ticks": [ { "t": -180, "label": "−3 min" }, { "t": 0, "label": "exp" }, { "t": 60, "label": "+60 s" }, { "t": 180, "label": "+3 min" } ],
  "markers": [
    { "t": 30, "label": "+30 s: 200" },
    { "t": 120, "label": "+120 s: 401", "accent": true }
  ],
  "axis": "time relative to the token's exp"
}
```

:::trap Logging out does not revoke a JWT
Lesson 30's "Log out" button deletes the token in the browser. That stops *that browser* from sending it. A copy of the token, in a log file, a screenshot or a stolen laptop, keeps working until its `exp` plus 60 seconds. What remains are a short lifetime and, in an emergency, changing the secret, which logs everyone out.
:::

## Where the secret lives

The secret is a setting, so it lives where lesson 05 put Ledger's settings: under `ledger:` in `application.yaml`, bound into `LedgerProperties`.

```yaml apps/ledger-api/ledger-app/src/main/resources/application.yaml (end of the file)
ledger:
  bank-name: Ledger Bank
  currency: CAD
  limits:
    daily-transfer: 5000.00
  security:
    # DEV ONLY. HS256 needs a key of at least 256 bits (32 bytes). Production MUST inject its own secret
    # (env var LEDGER_SECURITY_JWT_SECRET or a vault) — anyone who knows this string can mint tokens.
    jwt-secret: ledger-dev-only-secret-change-me-in-production-0123456789
    token-ttl: PT1H   # ISO-8601 duration: tokens die after one hour
```

Two settings: the secret, and the token's lifetime, `PT1H`, which is "one hour" in a standard notation for durations (PT15M would be fifteen minutes). The secret printed here is public: it is in this course's repository, which is exactly why its comment says to replace it.

Lesson 05's rule makes the replacement easy: an environment variable overrides the file. We started the server with `LEDGER_SECURITY_JWT_SECRET` set to another 40-character value, and that value was used. (Lesson 05's rule would spell it with the dash removed, LEDGER_SECURITY_JWTSECRET; the spelling in the comment also bound when we tried it.) How the packaged application gets its real secret is lesson 41.

`JwtConfig` refuses to start with a secret shorter than 32 bytes, because HS256 needs a 256-bit key; Ledger's dev secret is 57. That guard is the kind of line worth keeping when an assistant writes configuration for you: a short or empty secret should stop the server, not weaken it silently.

:::tryit With your assistant: rotate the secret
**Predict first.** With your finished server, log in as Alice and keep the token (the task's last step shows the command). Then stop the server and start it again with a different secret of at least 32 characters, by putting `LEDGER_SECURITY_JWT_SECRET=<your value>` in front of the usual start command. Before sending anything, predict: does the old token still work? Does a new login work? If you ask your assistant for the command, check that it sets the variable for that one command only and does not edit `application.yaml`.

**Where to look.** The old token gets `401`, and the `WWW-Authenticate` header ends its description with `Invalid signature`: its stamp was made with the old secret. A new login works, and its token passes. Restart without the variable afterwards, so the dev secret is back.
:::

## Reading a rejected token

Most of the time you meet this lesson's machinery as a refusal: the Angular app says "Could not load accounts", or a test fails with 401. The answer to "why?" is almost always written in the reply, in the `WWW-Authenticate` header. Here is every way we could make the guard refuse, from the builder's run (the header is one long line; the shared parts are cut):

| What was sent | Status | `WWW-Authenticate` says |
|---|---|---|
| no `Authorization` header | 401 | `Bearer resource_metadata="…"` |
| `-u alice:password` (Basic) | 401 | the same as no header: nothing reads Basic any more |
| `Bearer abc` | 401 | `error="invalid_token", error_description="… Malformed token"` |
| Alice's token with `sub` edited to bob | 401 | `error="invalid_token", error_description="… Signed JWT rejected: Invalid signature"` |
| a correctly stamped token, `exp` two minutes ago | 401 | `error="invalid_token", error_description="… Jwt expired at 2026-12-22T07:02:27Z"` |
| a token stamped with another secret | 401 | `… Invalid signature` |
| a valid token | 200 | (no header) |

Every row of that table is a 401, and that is the point to own. A 401 means the guard could not establish who is asking: no token, a broken one, a forged one, an expired one. A **403** would mean the guard knew exactly who was asking and a rule said no. Ledger has no such rule yet: every rule so far is "permit all" or "any known user", so today a 403 can only mean a misconfigured chain (lesson 28's missing entry point). From lesson 31 on, 403 means what it should: Bob, correctly identified, asking for Alice's account.

```diagram
{
  "figure": "29.7",
  "type": "boxes",
  "width": 520,
  "caption": "A rejected request names its layer: a 401 comes from the guard's identity check, a 403 from a rule about a known user, anything else from behind the guard.",
  "look": "Look at where each status leaves the path. The two refusals come from the security box, and only 'May you?' can write a 403; a 404 or 422 means the request got past the guard entirely.",
  "legend": [
    { "role": "neutral", "label": "the request" },
    { "role": "backend", "label": "the server" },
    { "role": "failure", "label": "where the refusal was written" }
  ],
  "nodes": [
    { "id": "r", "label": "request", "sub": "+ token?", "role": "neutral", "x": 0, "y": 40, "w": 90, "h": 44 },
    { "id": "who", "label": "token valid?", "sub": "signature, exp", "role": "backend", "x": 125, "y": 40, "w": 115, "h": 44, "accent": true },
    { "id": "may", "label": "May you?", "sub": "rules", "role": "backend", "x": 300, "y": 40, "w": 95, "h": 44 },
    { "id": "c", "label": "clerk", "sub": "controller", "role": "backend", "x": 447, "y": 40, "w": 73, "h": 44 },
    { "id": "e1", "label": "401", "sub": "read the header", "role": "failure", "x": 125, "y": 150, "w": 115, "h": 44 },
    { "id": "e2", "label": "403", "sub": "lesson 31", "role": "failure", "x": 300, "y": 150, "w": 95, "h": 44 },
    { "id": "e3", "label": "404, 422 …", "sub": "past the guard", "role": "failure", "x": 425, "y": 150, "w": 95, "h": 44 }
  ],
  "edges": [
    { "from": "r", "to": "who" },
    { "from": "who", "to": "may", "label": "alice" },
    { "from": "may", "to": "c", "label": "yes" },
    { "from": "who", "to": "e1", "label": "no" },
    { "from": "may", "to": "e2", "label": "no" },
    { "from": "c", "to": "e3" }
  ]
}
```

### How to debug a rejected token

1. Read the status. 401: the guard did not accept the token, go on. 403: a rule refused a known user (lesson 31). Anything else: the request passed the guard; look behind it.
2. Read `WWW-Authenticate` with `curl -si`. No `error=` at all means no token arrived: check that the client sends `Authorization: Bearer <token>` (lesson 30's interceptor does this), with the word Bearer and one space.
3. If it has an error description, its last words name the failed check: "Malformed token" (not a JWT: often a quote or a newline copied with it), "Invalid signature" (edited, or stamped with another secret: was the server restarted with a different one?), "Jwt expired at" (log in again).
4. If the cause is still unclear, decode the payload as in the worked example and look at `exp` and `sub`; then turn on security `TRACE` logging and read the lines of the bearer filter.

:::yourturn Which check refused it?
Three requests come back 401. For each, say which check refused it and what you would do.

(a) The challenge is `Bearer resource_metadata="http://localhost:8080/.well-known/oauth-protected-resource"`.

(b) The challenge's description ends "Jwt expired at 2026-12-22T09:15:00Z".

(c) The description ends "Signed JWT rejected: Invalid signature", for a token that worked ten minutes ago, and nobody edited it.
---
(a) No token was read at all: there is no `error=`. The client sent no `Authorization: Bearer` header (or sent Basic credentials, which nothing reads now). Fix the client, not the server. (b) The decoder accepted the stamp and refused the expiry: the token is older than its `exp` plus 60 seconds. Log in again for a fresh token; that is lesson 30's "send Alice back to the login page on 401". (c) An unedited token whose stamp no longer checks means the server's secret changed: someone restarted it with a different `LEDGER_SECURITY_JWT_SECRET`, or a second copy runs with another secret. Every token issued before the change fails the same way; log in again, and find out why the secret changed.
:::

:::yourturn Spot the mistake an assistant might make
Asked to "add the user's email to the token so the frontend can show it", an assistant changes `TokenService` to add `.claim("email", …)` and also `.claim("balance", account.getBalance())` "so the dashboard loads faster". (a) Is the email claim acceptable? (b) What two things are wrong with the balance claim?
---
(a) Acceptable in principle: an email is not a secret from Alice herself, though anyone who sees the token can read it, so the habit is to put in only what is needed. (b) First, the payload is readable by anyone holding the token: a balance is private data and leaks to every log or screenshot the token reaches. Second, the token is a snapshot frozen for an hour: after a transfer the claim is wrong, and nothing can update a token already handed out. Balances come from the server on each request, from the database, as they do today.
:::

## Your task

The start state adds and changes two test classes in `ledger-app`:

- **AuthFlowTest** (new) starts the server on a random port. Alice's login returns 200 with a three-piece token, an expiry in the future, and a payload with sub alice, iss ledger and a roles claim containing ADMIN. A wrong password and an unknown user both get a 401 problem document. Bob's token lists accounts with 200. A token with an edited signature gets 401 with an invalid_token challenge, and no token gets 401 with a Bearer challenge.
- **SecurityBaselineTest** (changed) now expects the challenge to start with `Bearer`, and expects Basic credentials to be refused.

At the start, all six login tests fail (there is no login endpoint yet, so the server answers 404) and two baseline tests fail (the challenge still says Basic).

:::recipe Log in once, carry a stamped token
Work in `practice/` with the IDE's terminal.

1. Start the lesson: in the Build tab, press **Start lesson**. This adds and updates the two test classes.

2. Add the login to the contract, `libs/api-contract/openapi/ledger-api.yaml` (in `practice/`, not in the server folder). Five additions:

   (a) In the top-level `tags:` list, after the Bank tag:

   ```yaml libs/api-contract/openapi/ledger-api.yaml (tags, after Bank)
     - name: Auth
       description: Logging in — exchange a password for a bearer token
   ```

   (b) Between the end of the `tags:` list and the line `paths:`, the rule that every operation needs a token:

   ```yaml libs/api-contract/openapi/ledger-api.yaml (before paths:)
   # Every operation requires a bearer token unless it says otherwise (security: [] opts out).
   security:
     - bearerAuth: []
   ```

   (c) Right after `paths:`, as the first path, the login operation:

   ```yaml libs/api-contract/openapi/ledger-api.yaml (first entry under paths:)
     /api/auth/login:
       post:
         tags: [Auth]
         summary: Log in with username and password
         operationId: login
         security: []           # you cannot be logged in before you log in
         requestBody:
           required: true
           content:
             application/json:
               schema:
                 $ref: '#/components/schemas/LoginRequest'
         responses:
           '200':
             description: A signed JWT and the moment it stops working
             content:
               application/json:
                 schema:
                   $ref: '#/components/schemas/TokenResponse'
           '400':
             $ref: '#/components/responses/BadRequest'
           '401':
             $ref: '#/components/responses/Unauthorized'
   ```

   and in the existing `/api/bank` operation, right after its line `operationId: getBankInfo`, at the same indentation:

   ```yaml libs/api-contract/openapi/ledger-api.yaml (in /api/bank, after operationId)
         security: []           # public: the login page shows the bank's name before anyone is signed in
   ```

   (d) Right after `components:`, before `parameters:`, the scheme itself:

   ```yaml libs/api-contract/openapi/ledger-api.yaml (first entry under components:)
     securitySchemes:
       bearerAuth:
         type: http
         scheme: bearer
         bearerFormat: JWT
         description: "Authorization: Bearer <accessToken from /api/auth/login>"

   ```

   (e) Under components, in the responses list after BadRequest, the 401 answer; and in the schemas list after Money, the request and the reply:

   ```yaml libs/api-contract/openapi/ledger-api.yaml (responses, after BadRequest)
       Unauthorized:
         description: Missing, expired or invalid credentials
         content:
           application/problem+json:
             schema:
               $ref: '#/components/schemas/ProblemDetail'
   ```

   ```yaml libs/api-contract/openapi/ledger-api.yaml (schemas, after Money)
       LoginRequest:
         type: object
         required: [username, password]
         properties:
           username:
             type: string
             minLength: 1
             maxLength: 60
             example: alice
           password:
             type: string
             minLength: 1
             format: password
             example: password

       TokenResponse:
         type: object
         required: [accessToken, expiresAt]
         properties:
           accessToken:
             type: string
             description: Compact JWS (header.payload.signature), HS256-signed
             example: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhbGljZSJ9.signature
           expiresAt:
             type: string
             format: date-time
             example: "2026-01-05T10:00:00Z"
   ```

   This is the login as the contract describes it; the build generates `AuthApi`, `LoginRequest` and `TokenResponse` from it.

3. Move into the server folder for the rest of the Java steps:

   ```bash
   cd apps/ledger-api
   ```

4. Add the resource-server starter to `ledger-app/pom.xml`, right after the `spring-boot-starter-security` entry from lesson 28:

   ```xml apps/ledger-api/ledger-app/pom.xml (after the security starter)
       <dependency>
         <groupId>org.springframework.boot</groupId>
         <artifactId>spring-boot-starter-security-oauth2-resource-server</artifactId>
       </dependency>
   ```

   This brings the bearer-token filter and the JWT encoder and decoder.

5. Add the two settings. In `ledger-app/src/main/resources/application.yaml`, under ledger, add the security block exactly as listed in "Where the secret lives".

   In `ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java`, add the import java.time.Duration, a fourth record component and the nested record, so the record reads:

   ```java apps/ledger-api/ledger-core/src/main/java/dev/ledger/config/LedgerProperties.java (the record)
   public record LedgerProperties(
       String bankName,
       @DefaultValue("CAD") String currency,
       @DefaultValue Limits limits,
       @DefaultValue Security security) {

     public record Limits(@DefaultValue("5000.00") BigDecimal dailyTransfer) {}

     /** ledger.security.*: the secret signs and verifies our JWTs; tokenTtl is how long a token stays valid. */
     public record Security(String jwtSecret, @DefaultValue("PT1H") Duration tokenTtl) {}
   }
   ```

6. Create the stamp and the checker, `ledger-app/src/main/java/dev/ledger/security/JwtConfig.java` (boilerplate: paste it):

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/JwtConfig.java
   package dev.ledger.security;

   import dev.ledger.config.LedgerProperties;
   import java.nio.charset.StandardCharsets;
   import javax.crypto.SecretKey;
   import javax.crypto.spec.SecretKeySpec;
   import org.springframework.boot.context.properties.EnableConfigurationProperties;
   import org.springframework.context.annotation.Bean;
   import org.springframework.context.annotation.Configuration;
   import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
   import org.springframework.security.oauth2.jwt.JwtDecoder;
   import org.springframework.security.oauth2.jwt.JwtEncoder;
   import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
   import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

   /** One symmetric key, two directions: the SAME secret signs tokens (login) and verifies them (every request). */
   @Configuration(proxyBeanMethods = false)
   @EnableConfigurationProperties(LedgerProperties.class) // lets a @WebMvcTest slice that imports SecurityConfig bind ledger.* too
   public class JwtConfig {

     @Bean
     SecretKey jwtSecretKey(LedgerProperties properties) {
       byte[] bytes = properties.security().jwtSecret().getBytes(StandardCharsets.UTF_8);
       if (bytes.length < 32) {
         throw new IllegalStateException("ledger.security.jwt-secret must be at least 32 bytes (256 bits) for HS256");
       }
       return new SecretKeySpec(bytes, "HmacSHA256");
     }

     /** Mints tokens. Algorithm defaults to HS256 for a SecretKey. */
     @Bean
     JwtEncoder jwtEncoder(SecretKey key) {
       return NimbusJwtEncoder.withSecretKey(key).build();
     }

     /** Verifies tokens: signature with the same key, then expiry (60 s clock skew). */
     @Bean
     JwtDecoder jwtDecoder(SecretKey key) {
       return NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
     }
   }
   ```

7. Create the card printer, `ledger-app/src/main/java/dev/ledger/security/TokenService.java`. Read the `issue` method before pasting: it is the payload of the worked example, claim by claim.

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/TokenService.java
   package dev.ledger.security;

   import dev.ledger.config.LedgerProperties;
   import java.time.Clock;
   import java.time.Instant;
   import java.util.List;
   import org.springframework.security.core.Authentication;
   import org.springframework.security.core.GrantedAuthority;
   import org.springframework.security.oauth2.jwt.JwtClaimsSet;
   import org.springframework.security.oauth2.jwt.JwtEncoder;
   import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
   import org.springframework.stereotype.Service;

   /** Turns a successful authentication into a signed JWT: who, who says so, when issued, when it dies, roles. */
   @Service
   public class TokenService {

     /** What a token looks like to the rest of the app: the compact string and its expiry. */
     public record IssuedToken(String value, Instant expiresAt) {}

     private final JwtEncoder encoder;
     private final LedgerProperties properties;
     private final Clock clock;

     public TokenService(JwtEncoder encoder, LedgerProperties properties, Clock clock) {
       this.encoder = encoder;
       this.properties = properties;
       this.clock = clock;
     }

     public IssuedToken issue(Authentication authentication) {
       Instant now = Instant.now(clock);
       Instant expiresAt = now.plus(properties.security().tokenTtl());
       // ROLE_ADMIN → ADMIN: the token carries plain role names; lesson 31 adds the prefix again on the way in.
       List<String> roles = authentication.getAuthorities().stream()
           .map(GrantedAuthority::getAuthority)
           .map(a -> a.startsWith("ROLE_") ? a.substring("ROLE_".length()) : a)
           .toList();
       JwtClaimsSet claims = JwtClaimsSet.builder()
           .issuer("ledger")
           .subject(authentication.getName())
           .issuedAt(now)
           .expiresAt(expiresAt)
           .claim("roles", roles)
           .build();
       return new IssuedToken(encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue(), expiresAt);
     }
   }
   ```

   The `Clock` is the one lesson 03's LedgerConfig puts on the roster, so tests can fix the time.

8. Create the front desk, `ledger-app/src/main/java/dev/ledger/security/AuthController.java`: the `login` method from "Login issues the card" inside this frame.

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/AuthController.java (the frame)
   package dev.ledger.security;

   import dev.ledger.api.AuthApi;
   import dev.ledger.api.model.LoginRequest;
   import dev.ledger.api.model.TokenResponse;
   import org.springframework.http.ResponseEntity;
   import org.springframework.security.authentication.AuthenticationManager;
   import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
   import org.springframework.security.core.Authentication;
   import org.springframework.web.bind.annotation.RestController;

   /** POST /api/auth/login: the one place a password is ever seen after lesson 29. */
   @RestController
   public class AuthController implements AuthApi {

     private final AuthenticationManager authenticationManager;
     private final TokenService tokens;

     public AuthController(AuthenticationManager authenticationManager, TokenService tokens) {
       this.authenticationManager = authenticationManager;
       this.tokens = tokens;
     }

     // the login method from "Login issues the card"
   }
   ```

   Then teach the rejection desk about bad credentials. In `ledger-app/src/main/java/dev/ledger/web/ApiExceptionHandler.java`, add the import `org.springframework.security.core.AuthenticationException`, a constant next to the other problem types, and one handler method next to the others:

   ```java ApiExceptionHandler.java (the constant)
     private static final URI BAD_CREDENTIALS = URI.create("https://ledger.dev/problems/bad-credentials");
   ```

   ```java ApiExceptionHandler.java (the handler)
     /** 401 from the login endpoint: wrong password and unknown user deliberately look identical. */
     @ExceptionHandler(AuthenticationException.class)
     ProblemDetail handleAuthentication(AuthenticationException ex) {
       ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.UNAUTHORIZED, "Username or password is incorrect.");
       problem.setTitle("Bad credentials");
       problem.setType(BAD_CREDENTIALS);
       return problem;
     }
   ```

9. Change the guard, in `ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java`. Four edits:

   - add three imports:

     ```java SecurityConfig.java (imports to add)
     import org.springframework.context.annotation.Import;
     import org.springframework.security.authentication.AuthenticationManager;
     import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
     ```

   - put `@Import(JwtConfig.class)` on the class, under the `@Configuration` line, so the chain (also inside the controller tests) gets the decoder that matches the encoder;
   - replace the line `.httpBasic(withDefaults());` with the resource-server line from "The guard checks the stamp without phoning anyone";
   - add this method next to `passwordEncoder()`:

   ```java apps/ledger-api/ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java (the checker, exposed)
     /** The checker lesson 28's Basic filter used; exposed so the login endpoint can call authenticate(...). */
     @Bean
     AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
       return configuration.getAuthenticationManager();
     }
   ```

   After this, the guard reads tokens and nothing else. Then run, build and check, in three commands. In `apps/ledger-api`, the tests of this lesson and the two before it (a passing run prints nothing; the builder's verbose run counted 17 tests, none failing):

   ```bash
   ./mvnw -q -B test -Dgroups=lesson-29,lesson-28,lesson-27
   ```

   Back in `practice/` (`cd ../..`), regenerate the Angular client, which writes an `AuthService` with a `login` method into libs/api-client for lesson 30's login page:

   ```bash
   npx nx run api-client:generate
   ```

   Finally press **Check my work** at the top of the lesson. The checks run the tests above, look at the shape of the contract, the starter, the settings and the four classes, and regenerate the client to see `AuthService`. (From a terminal: `npm run check -- 29` in the course folder.) The Try-it "A token in your own terminal" is the way to see it all by hand.
:::

## Takeaways

1. A token replaces the password after one login: Ledger's login checks the password once with BCrypt and returns a JWT, three Base64url pieces (header, readable claims such as `sub` and `exp`, and a signature), which every later request carries as `Authorization: Bearer`.
2. The signature is an HMAC of the header and payload made with the server's secret: it proves who wrote the claims and that nobody changed them, hides nothing, and is worth exactly as much as the secret, so the secret must never ship from the repository.
3. The resource server checks the signature and the expiry with no lookup and no memory, so a restart changes nothing, a token dies only at its `exp` (plus 60 seconds) or when the secret changes, and every failure of that check is a 401 whose `WWW-Authenticate` header names the cause; a 403 is left for rules about a known user.

## Suggested reading

- [Spring Security — OAuth 2.0 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html): "How JWT Authentication Works" (the five steps summarised in this lesson), "Trusting a Single Symmetric Key", and the clock-skew paragraph; the authorities section is lesson 31's starting point.
- [RFC 7519 — JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519): section 4.1 defines `iss`, `sub`, `exp` and `iat` in a page; worth reading once so the names stop looking arbitrary.
- [Spring Boot — OAuth2 resource server](https://docs.spring.io/spring-boot/reference/security/oauth2.html): what Boot sets up for a resource server when you give it settings instead of beans; look it up when you meet a project that does it that way.
- [Spring Security API — NimbusJwtEncoder](https://docs.spring.io/spring-security/site/docs/current/api/org/springframework/security/oauth2/jwt/NimbusJwtEncoder.html): the class behind `JwtConfig`'s encoder; reference, not reading.
