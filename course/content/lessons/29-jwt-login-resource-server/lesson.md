---
id: "29"
slug: "29-jwt-login-resource-server"
title: "Issuing and validating JWTs"
phase: 5
minutes: 80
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
figures: 5
---

:::questions
1. **Readable, not writable.** The middle third of Alice's token decodes, with no key at all, to `{"iss":"ledger","sub":"alice",…,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}`. Change `alice` to `bob`, re-encode it and send it: `401`, `Signed JWT rejected: Invalid signature`. If anyone can read the token, why can nobody change it?
2. **80 ms once, 4 ms after.** In lesson 28 every request with Alice's Basic credentials took about 80 ms. Now her login takes 82 ms, and each later `GET /api/accounts` with the token about 4 ms. Where did the BCrypt check go?
3. **The server forgot; the token did not.** We stopped the backend, started it again, and sent the token issued before the restart: `200`. The server keeps no sessions. How does it know the token is genuine, and what single change would make every outstanding token fail at once?

*Write a guess for each before you read on. The first answer is a signature. The second is a check that happens once instead of always. The third is a key that only the server holds.*
:::

Lesson 28 made Ledger ask who is calling, with HTTP Basic: the client sends `alice:password` on every request and the server runs BCrypt every time. That has two costs. Every request pays about 80 ms, and the Angular app of lesson 30 would have to keep Alice's password in the browser in order to resend it. This lesson splits the two jobs. Alice proves her password once, at a new endpoint `POST /api/auth/login`, and receives a **token**: a short string, signed by the server, that says "this is alice until 18:42". Every later request carries the token in an `Authorization: Bearer` header, and the server checks the signature, which is fast, instead of the password, which is slow on purpose. The example carried through is one login and what happens to its token: used, decoded, tampered with, and expired.

```diagram
{
  "figure": "29.1",
  "caption": "One login pays for BCrypt once and returns a signed token; every later request is checked with an HMAC, which costs microseconds.",
  "look": "Look at message 4: the password never travels again. What the filter checks is a signature it can recompute from its own key, without touching the users table.",
  "type": "sequence",
  "width": 520,
  "legend": [
    { "role": "neutral", "label": "client" },
    { "role": "backend", "label": "Spring Security / your code" },
    { "line": "dashed", "label": "response" }
  ],
  "actors": [
    { "id": "c", "label": "curl", "role": "neutral", "mono": true },
    { "id": "ac", "label": "Auth", "sub": "controller", "role": "backend" },
    { "id": "am", "label": "AuthManager", "sub": "BCrypt", "role": "backend" },
    { "id": "ts", "label": "TokenService", "sub": "JwtEncoder", "role": "backend" },
    { "id": "bf", "label": "Bearer filter", "sub": "JwtDecoder", "role": "backend" }
  ],
  "messages": [
    { "from": "c", "to": "ac", "label": "POST /api/auth/login", "mono": true, "step": 1 },
    { "from": "ac", "to": "am", "label": "authenticate ≈ 80 ms", "mono": true, "step": 2 },
    { "from": "ac", "to": "ts", "label": "issue(alice)", "mono": true, "step": 3 },
    { "from": "ac", "to": "c", "label": "200 accessToken", "mono": true, "style": "dashed" },
    { "from": "c", "to": "bf", "label": "GET + Bearer eyJ…", "mono": true, "style": "accent", "step": 4 },
    { "from": "bf", "to": "bf", "label": "HMAC, exp", "step": 5 },
    { "from": "bf", "to": "c", "label": "200 accounts ≈ 4 ms", "mono": true, "style": "dashed" }
  ]
}
```

## A password buys a token, once

The contract comes first, as it has since lesson 23. It gains an `Auth` tag with one operation, a global security requirement, and a description of the scheme:

```yaml
tags:
  - name: Bank
    description: Who you are talking to
  - name: Auth
    description: Logging in — exchange a password for a bearer token
  # … Accounts, Transactions, Transfers unchanged

# Every operation requires a bearer token unless it says otherwise (security: [] opts out).
security:
  - bearerAuth: []

paths:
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

  /api/bank:
    get:
      tags: [Bank]
      summary: Bank information
      operationId: getBankInfo
      security: []           # public: the login page shows the bank's name before anyone is signed in
      # … responses unchanged; the other paths are unchanged

components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
      description: "Authorization: Bearer <accessToken from /api/auth/login>"

  parameters:
    # … unchanged
  responses:
    # … BadRequest unchanged
    Unauthorized:
      description: Missing, expired or invalid credentials
      content:
        application/problem+json:
          schema:
            $ref: '#/components/schemas/ProblemDetail'
    # … NotFound, UnprocessableEntity unchanged
  schemas:
    # … Money unchanged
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
    # … BankInfo and the rest (ProblemDetail last) unchanged
```

Every addition, in file order; `# …` marks unchanged parts. A top-level **`security`** list applies to every operation; **`security: []`** on an operation removes the requirement for that operation only. Neither line changes what Spring enforces (that is `SecurityConfig`'s job); they tell Swagger UI and the generated clients which calls need a token. Lesson 24's plugin now generates an `AuthApi` interface, and the controller implementing it is short:

```java
@RestController
public class AuthController implements AuthApi {

  private final AuthenticationManager authenticationManager;
  private final TokenService tokens;

  public AuthController(AuthenticationManager authenticationManager, TokenService tokens) {
    this.authenticationManager = authenticationManager;
    this.tokens = tokens;
  }

  @Override
  public ResponseEntity<TokenResponse> login(LoginRequest request) {
    Authentication authentication = authenticationManager.authenticate(
        UsernamePasswordAuthenticationToken.unauthenticated(request.getUsername(), request.getPassword()));
    TokenService.IssuedToken token = tokens.issue(authentication);
    return ResponseEntity.ok(new TokenResponse().accessToken(token.value()).expiresAt(token.expiresAt()));
  }
}
```

The **`AuthenticationManager`** is the same `ProviderManager` that lesson 28's Basic filter called: it runs `JpaUserDetailsService` and the BCrypt check. Spring builds it but does not expose it as a bean, so `SecurityConfig` adds one, `configuration.getAuthenticationManager()` from the injected `AuthenticationConfiguration`. When the password is wrong, `authenticate` throws an `AuthenticationException`; a new handler in lesson 06's `ApiExceptionHandler` turns that into a `ProblemDetail`. The real exchanges:

```text
$ curl -s -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' \
    -d '{"username":"alice","password":"password"}'
{"accessToken":"eyJraWQiOiJQazRIbHFHWUZn…","expiresAt":"2026-12-12T18:42:18.635884Z"}
$ curl -si -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' \
    -d '{"username":"alice","password":"wrong"}'
HTTP/1.1 401
Content-Type: application/problem+json
{"detail":"Username or password is incorrect.","instance":"/api/auth/login","status":401,"title":"Bad credentials","type":"https://ledger.dev/problems/bad-credentials"}
```

`mallory` gets the identical body. The timing does not give her away either: three failed logins each for `alice` and `mallory` took 78–82 ms, because for an unknown user Spring still hashes a dummy password.

## Three parts, and two of them are readable

The `accessToken` is a **JSON Web Token**, "a compact, URL-safe means of representing claims to be transferred between two parties" (RFC 7519). In the compact form it is three **Base64url** segments joined by dots: Base64 with `-` and `_` instead of `+` and `/`, and no `=` padding, so it fits in a URL or a header unescaped.

:::worked Decode Alice's token
Take the token from the login above and decode each segment with nothing but Node:
`node -e 'for (const p of process.argv[1].split(".").slice(0,2)) console.log(Buffer.from(p,"base64url").toString())' "$TOKEN"`. What does each part hold?

**Solution.** The run printed the first two parts; the third is 43 characters that decode to 32 raw bytes.

| Part | Length | Decoded |
|---|---|---|
| header | 106 chars | `{"kid":"Pk4HlqGYFgzVd2iErUzZzCXur_lVB0-uD5Xgrj9rJvM","typ":"JWT","alg":"HS256"}` |
| payload | 143 chars | `{"iss":"ledger","sub":"alice","exp":1797100938,"iat":1797097338,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}` |
| signature | 43 chars | 32 bytes: HMAC-SHA256 of `header.payload` |

The payload's fields are **claims**. Four are registered by the RFC: `iss`, "the principal that issued the JWT"; `sub`, "the principal that is the subject of the JWT"; `iat`, "the time at which the JWT was issued"; and `exp`, the time "on or after which the JWT MUST NOT be accepted". Times are seconds since 1970: `iat` is 17:42:18 UTC and `exp` 18:42:18, one hour later. `roles` is Ledger's own claim; its third entry, `FACTOR_PASSWORD`, is there because Spring Security 7 adds that authority to every password login and `TokenService` copies all authorities into the claim (see the Your turn "Where FACTOR_PASSWORD came from"). The header's `alg` names the signing algorithm, and `kid` is a key identifier that Nimbus derived from the key.
:::

```diagram
{
  "figure": "29.2",
  "caption": "A JWT is two readable JSON documents and a signature over both; only the signature needs the key.",
  "look": "Look at the three arrows into the signature: it is computed from the first two parts plus the secret, so changing one character of the payload invalidates it.",
  "type": "boxes",
  "width": 520,
  "height": 170,
  "legend": [
    { "role": "infra", "label": "Base64url text anyone can decode" },
    { "role": "build", "label": "needs the secret" },
    { "line": "muted", "label": "input to the signature" }
  ],
  "nodes": [
    { "id": "h", "label": "eyJraWQi…", "sub": "header · 106 chars", "role": "infra", "mono": true, "x": 0, "y": 0, "w": 150, "h": 44 },
    { "id": "p", "label": "eyJpc3Mi…", "sub": "payload · 143 chars", "role": "infra", "mono": true, "x": 185, "y": 0, "w": 150, "h": 44 },
    { "id": "s", "label": "4r3QQPmm…", "sub": "signature · 43 chars", "role": "build", "mono": true, "accent": true, "x": 370, "y": 0, "w": 150, "h": 44 },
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
Anyone who sees Alice's token can read every claim in it, as the Worked example did without a key. Signing guarantees that the claims were written by the holder of the secret and not changed since; it hides nothing. Never put a secret, a balance or anything private in a JWT payload, and treat the token itself like a password: whoever holds it *is* Alice until it expires.
:::

## One secret signs, and the same secret verifies

**HS256** is HMAC with SHA-256: a keyed hash, where the same key produces the signature and checks it. Ledger's key comes from configuration, bound to a new nested record in lesson 05's `LedgerProperties`, `Security(String jwtSecret, @DefaultValue("PT1H") Duration tokenTtl)`:

```yaml
# apps/ledger-api/ledger-app/src/main/resources/application.yaml, under ledger:
  security:
    # DEV ONLY. HS256 needs a key of at least 256 bits (32 bytes). Production MUST inject its own secret
    # (env var LEDGER_SECURITY_JWT_SECRET or a vault) — anyone who knows this string can mint tokens.
    jwt-secret: ledger-dev-only-secret-change-me-in-production-0123456789
    token-ttl: PT1H   # ISO-8601 duration: tokens die after one hour
```

That string is public, committed in a course repository; it exists so that the dev loop works with no setup, and its only correct use outside your machine is to be replaced. One class turns it into the two beans:

```java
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

  /** Mints tokens. Algorithm defaults to HS256 for a SecretKey (NimbusJwtEncoder.SecretKeyJwtEncoderBuilder). */
  @Bean
  JwtEncoder jwtEncoder(SecretKey key) {
    return NimbusJwtEncoder.withSecretKey(key).build();
  }

  /** Verifies tokens: signature with the same key, then the default validators (exp/nbf with 60 s clock skew). */
  @Bean
  JwtDecoder jwtDecoder(SecretKey key) {
    return NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
  }
}
```

**`NimbusJwtEncoder.withSecretKey`** (new in Spring Security 7.0) and **`NimbusJwtDecoder.withSecretKey`** wrap the Nimbus JOSE library that `spring-boot-starter-security-oauth2-resource-server` brings, so Ledger needs no third-party JWT library. `TokenService.issue` builds the claims and encodes them:

```java
JwtClaimsSet claims = JwtClaimsSet.builder()
    .issuer("ledger")
    .subject(authentication.getName())
    .issuedAt(now)
    .expiresAt(expiresAt)                  // now + ledger.security.token-ttl
    .claim("roles", roles)                 // authorities with "ROLE_" stripped
    .build();
return new IssuedToken(encoder.encode(JwtEncoderParameters.from(claims)).getTokenValue(), expiresAt);
```

Excerpt: `now` comes from lesson 11's injected `Clock`, and `roles` is every authority of the `Authentication` with a leading `ROLE_` removed.

:::worked Recompute the signature
Is the signature really nothing but HMAC-SHA256 of the first two parts? Compute it outside Spring, reading the key from the dev configuration, and compare.

**Solution.** `crypto.createHmac("sha256", secret).update(header + "." + payload).digest("base64url")` in Node, with `secret` read from `application.yaml`:

| | value |
|---|---|
| computed | `4r3QQPmmT-v6qaCFc3rx3LgT3ZAOWfrjgJ2IYfUH_w0` |
| third part of the token | `4r3QQPmmT-v6qaCFc3rx3LgT3ZAOWfrjgJ2IYfUH_w0` |
| equal | `true` |

So the decoder's main check is one HMAC over 250 characters, microseconds of work. It also shows the cost of HS256: any program that knows the secret can produce tokens the server will accept. We signed `{"iss":"somebody-else","sub":"mallory",…}` that way; the server answered `200`, although no user `mallory` exists.
:::

```diagram
{
  "figure": "29.3",
  "caption": "HS256 uses one shared secret to sign and to verify; RS256 signs with a private key and verifies with a public one, so verifiers cannot mint.",
  "look": "Look at the right-hand verifier: it holds only the public key, so it can check tokens but never create one. On the left, signer and verifier hold the same secret, which is fine only because Ledger is both.",
  "type": "compare",
  "width": 520,
  "legend": [
    { "role": "build", "label": "key material" },
    { "role": "backend", "label": "Spring component" }
  ],
  "left": { "title": "HS256 (Ledger)", "spec": { "type": "boxes",
    "nodes": [
      { "id": "k", "label": "jwt-secret", "role": "build", "mono": true, "accent": true, "x": 50, "y": 0, "w": 140, "h": 36 },
      { "id": "e", "label": "JwtEncoder", "sub": "login", "role": "backend", "mono": true, "x": 0, "y": 90, "w": 110, "h": 44 },
      { "id": "d", "label": "JwtDecoder", "sub": "every request", "role": "backend", "mono": true, "x": 125, "y": 90, "w": 110, "h": 44 }
    ],
    "edges": [
      { "from": "k", "to": "e", "label": "signs" },
      { "from": "k", "to": "d", "label": "verifies" }
    ] } },
  "right": { "title": "RS256 (separate issuer)", "spec": { "type": "boxes",
    "nodes": [
      { "id": "pk", "label": "private key", "role": "build", "x": 0, "y": 0, "w": 110, "h": 36 },
      { "id": "pub", "label": "public key", "role": "build", "x": 125, "y": 0, "w": 110, "h": 36 },
      { "id": "e", "label": "auth server", "sub": "mints", "role": "backend", "x": 0, "y": 90, "w": 110, "h": 44 },
      { "id": "d", "label": "resource server", "sub": "verifies only", "role": "backend", "x": 125, "y": 90, "w": 110, "h": 44 }
    ],
    "edges": [
      { "from": "pk", "to": "e", "label": "signs" },
      { "from": "pub", "to": "d", "label": "verifies" }
    ] } },
  "verdict": "One process that both issues and checks tokens can share a secret; several services that only check should get a public key."
}
```

## The resource server replaces Basic

On the request side, Spring Security calls an API that accepts bearer tokens a **resource server** (a term from OAuth 2.0). One line in lesson 28's chain swaps the mechanism:

```java
        // Resource server: read "Authorization: Bearer <jwt>", verify the signature and expiry with the JwtDecoder,
        // turn the claims into an Authentication. Its entry point answers anonymous callers with
        // 401 + "WWW-Authenticate: Bearer" (and `error="invalid_token"` for a bad token). HTTP Basic is gone:
        // a password only buys a token at /api/auth/login.
        .oauth2ResourceServer(oauth2 -> oauth2.jwt(withDefaults()));
```

It replaces `.httpBasic(withDefaults())`; the class also gains `@Import(JwtConfig.class)` and the `AuthenticationManager` bean. The startup list now has thirteen filters: `BasicAuthenticationFilter` is gone, and in its place are `OAuth2ProtectedResourceMetadataFilter` and **`BearerTokenAuthenticationFilter`**. What the latter does, in the docs' numbered steps, is pass the token to the `AuthenticationManager`, whose `JwtAuthenticationProvider` "decodes, verifies, and validates the `Jwt` using a `JwtDecoder`", converts it into authorities, and stores a `JwtAuthenticationToken` in the `SecurityContext`. The `TRACE` log for Alice's token:

```text
Invoking BearerTokenAuthenticationFilter (7/13)
Authenticating request with JwtAuthenticationProvider (1/2)
Returning no authorities since could not find any claims that might contain scopes
Authenticated token
Set SecurityContextHolder to JwtAuthenticationToken [… Granted Authorities=[FactorGrantedAuthority [authority=FACTOR_BEARER …]]]
Secured GET /api/accounts
```

The third line matters for lesson 31. By default the converter maps a `scope` or `scp` claim to `SCOPE_…` authorities; Ledger's claim is called `roles`, so the authenticated Alice has no `ROLE_ADMIN` yet. Every rule so far only asks `authenticated()`, so nothing breaks today.

```diagram
{
  "figure": "29.4",
  "caption": "The decoder checks a token in a fixed order, and the first failed check decides the 401's `error_description`.",
  "look": "Look at panel (b): the payload decodes perfectly and its expiry is fine, but the check before them already failed; an edited token never gets as far as being read.",
  "type": "panels",
  "width": 520,
  "columns": 1,
  "legend": [
    { "role": "infra", "label": "token sent" },
    { "role": "backend", "label": "check passed" },
    { "role": "failure", "label": "check failed → 401" },
    { "box": "dashed", "label": "not reached" }
  ],
  "panels": [
    { "title": "(a) Alice's token, as issued", "spec": { "type": "boxes",
      "nodes": [
        { "id": "t", "label": "sub alice", "role": "infra", "x": 0, "y": 0, "w": 110, "h": 40 },
        { "id": "sig", "label": "signature ✓", "role": "backend", "x": 137, "y": 0, "w": 110, "h": 40 },
        { "id": "exp", "label": "exp ✓", "role": "backend", "x": 274, "y": 0, "w": 110, "h": 40 },
        { "id": "r", "label": "200", "sub": "authenticated", "role": "backend", "accent": true, "x": 410, "y": 0, "w": 110, "h": 40 }
      ],
      "edges": [ { "from": "t", "to": "sig" }, { "from": "sig", "to": "exp" }, { "from": "exp", "to": "r" } ] } },
    { "title": "(b) payload edited to sub bob", "spec": { "type": "boxes",
      "nodes": [
        { "id": "t", "label": "sub bob", "role": "infra", "x": 0, "y": 0, "w": 110, "h": 40 },
        { "id": "sig", "label": "signature ✗", "sub": "Invalid signature", "role": "failure", "accent": true, "x": 137, "y": 0, "w": 110, "h": 40 },
        { "id": "exp", "label": "exp", "role": "backend", "dashed": true, "x": 274, "y": 0, "w": 110, "h": 40 },
        { "id": "r", "label": "401", "sub": "invalid_token", "role": "failure", "x": 410, "y": 0, "w": 110, "h": 40 }
      ],
      "edges": [ { "from": "t", "to": "sig" }, { "from": "sig", "to": "r", "via": [ { "x": 192, "y": 58 }, { "x": 465, "y": 58 } ] } ] } },
    { "title": "(c) signed correctly, exp two minutes ago", "spec": { "type": "boxes",
      "nodes": [
        { "id": "t", "label": "sub alice", "role": "infra", "x": 0, "y": 0, "w": 110, "h": 40 },
        { "id": "sig", "label": "signature ✓", "role": "backend", "x": 137, "y": 0, "w": 110, "h": 40 },
        { "id": "exp", "label": "exp ✗", "sub": "Jwt expired at …", "role": "failure", "accent": true, "x": 274, "y": 0, "w": 110, "h": 40 },
        { "id": "r", "label": "401", "sub": "invalid_token", "role": "failure", "x": 410, "y": 0, "w": 110, "h": 40 }
      ],
      "edges": [ { "from": "t", "to": "sig" }, { "from": "sig", "to": "exp" }, { "from": "exp", "to": "r" } ] } }
  ]
}
```

Every refusal now carries a `Bearer` challenge instead of `Basic`, and the reason is in the header:

```text
$ curl -si localhost:8080/api/accounts | sed -n 2p                       # no token
WWW-Authenticate: Bearer resource_metadata="http://localhost:8080/.well-known/oauth-protected-resource"
$ curl -si -H "Authorization: Bearer $TAMPERED" localhost:8080/api/accounts | sed -n 2p
WWW-Authenticate: Bearer error="invalid_token", error_description="An error occurred while attempting to decode
  the Jwt: Signed JWT rejected: Invalid signature", error_uri="https://tools.ietf.org/html/rfc6750#section-3.1", …
```

(The header is one line; it is wrapped here.) A token of `abc` gets `Malformed token`, and one whose header says `"alg":"none"` with an empty signature gets `Unsupported algorithm of none`: the decoder was built with `macAlgorithm(HS256)` and accepts nothing else. Basic credentials, `-u alice:password`, now get the same `Bearer resource_metadata=…` challenge as no credentials at all, because no filter reads them any more.

:::keyidea Checked, not remembered
The server stores nothing about Alice's login. Every request carries its own proof, and the proof is checked by recomputing a signature with a key only the server holds. Restart the server and the same token still works (we got `200`); change the key and every token ever issued fails at once (we got `401`).
:::

## Expiry is the only way a token dies

Because nothing is stored, nothing can be deleted. A token that leaks stays valid until its `exp`, which is why Ledger's lifetime is one hour (`token-ttl: PT1H`, an ISO-8601 duration). The decoder's default validators check `exp` (and `nbf`, "not before", if present) with a tolerance: "By default, Resource Server configures a clock skew of 60 seconds", the RFC's "small leeway … to account for clock skew" between machines. Figure 29.5 shows what we measured with tokens signed by hand.

```diagram
{
  "figure": "29.5",
  "caption": "A token is accepted until its exp plus 60 seconds of clock skew; after that every request with it is a 401.",
  "look": "Look at the band between 0 and +60 s: the token is already past its exp and still accepted. The token we sent at +30 s got 200; the one at +120 s got 401.",
  "type": "timeline",
  "width": 520,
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
A "log out" button that deletes the token in the browser (lesson 30) stops *that browser* from sending it. A copy of the token, in a log file or a stolen backup, keeps working until `exp` plus 60 seconds. The levers that remain are a short lifetime and, for emergencies, rotating the secret, which logs everyone out.
:::

:::yourturn Rotate the secret
Start the backend with a different secret, `LEDGER_SECURITY_JWT_SECRET=<any 40 characters> npx nx serve ledger-api`. (a) Does a token issued before the restart still work? (b) Does a fresh login work? (c) Why does Spring accept the environment variable for a property spelled `jwt-secret`?

---

(a) No: `401`, `Invalid signature`. The old token's HMAC was computed with the old key, and the decoder recomputes with the new one. (b) Yes: the encoder and decoder share the new key, and a check with Node confirmed the new token's signature matches the new secret, not the dev one. (c) Spring Boot's relaxed binding lets environment variables override properties: uppercase, `.` becomes `_`. The documented canonical form drops dashes (`LEDGER_SECURITY_JWTSECRET`); the spelling in `application.yaml`'s comment, `LEDGER_SECURITY_JWT_SECRET`, also bound to `jwt-secret` when we tried it. That is how production supplies the key without it ever being in a file.
:::

:::yourturn Who may mint
The Worked example signed a token for `mallory`, a user who does not exist, with issuer `somebody-else`, and got `200`. (a) Which two checks would you expect to stop it, and why did neither run? (b) Why is this not a hole in Ledger as long as the secret stays secret?

---

(a) An issuer check (`iss` must be `ledger`) and a user lookup. `NimbusJwtDecoder.withSecretKey(...).build()` installs only the timestamp validators; checking `iss` needs a validator such as `JwtValidators.createDefaultWithIssuer("ledger")`, which Ledger does not configure. And the resource server never consults `users`: that is the point of a self-contained token. (b) Producing that signature requires the secret. The server trusts the key, not the claims; anyone who has the key is, by construction, the issuer. Lesson 31 adds checks of what an authenticated subject may do, which a forged `mallory` would also face.
:::

:::yourturn Where FACTOR_PASSWORD came from
Alice's `roles` claim is `["ADMIN","USER","FACTOR_PASSWORD"]`, but her row in `users` says `USER,ADMIN`. (a) Where does the third entry come from? (b) Is it harmful today?

---

(a) From lesson 28's trace: after a password login, Spring Security 7 adds a `FactorGrantedAuthority` named `FACTOR_PASSWORD` to the `Authentication`, a record of how the user proved their identity. `TokenService` copies every authority whose name it sees, stripping only `ROLE_`, so the factor lands in the claim too. (b) No: nothing reads `roles` yet (the trace says "Returning no authorities"). When lesson 31 maps `roles` back to authorities, the extra entry would become an extra authority; filtering to names that started with `ROLE_` would keep the claim to what `users.roles` says.
:::

:::tryit A token in your own terminal
Start the backend. Log in and keep the token: `TOKEN=$(curl -s -X POST localhost:8080/api/auth/login -H 'Content-Type: application/json' -d '{"username":"bob","password":"password"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).accessToken')`. Then call `curl -s -o /dev/null -w "%{http_code} %{time_total}\n" -H "Authorization: Bearer $TOKEN" localhost:8080/api/accounts`, and once more after changing one character in the middle of `$TOKEN`'s last segment.

**Predict first.** Bob's `roles` claim; both statuses; whether the first call is closer to 4 ms or 80 ms.

**Where to look.** Decode the payload as in the Worked example: `["USER","FACTOR_PASSWORD"]`. The first call is `200` in a few milliseconds; the edited one is `401`, and `curl -si` shows `error_description="… Invalid signature"`. (Change a middle character: the last character of a 43-character segment carries padding bits, and some edits there decode to the same bytes, as `AuthFlowTest`'s comment explains.)
:::

The regenerated Angular client now has an `AuthService` with `login(requestParameters: LoginRequestParams, …): Observable<TokenResponse>`, generated from the same `login` operation. Lesson 30 builds the login page on it.

## Your task

:::recipe
The start state fails 8 tests: all six of `AuthFlowTest` (no `/api/auth/login` yet: `404`) and two of `SecurityBaselineTest` (the challenge is still `Basic`).

1. **Contract** (`libs/api-contract/openapi/ledger-api.yaml`): every addition in the YAML listing above, at the places it shows.
2. **Dependency:** `spring-boot-starter-security-oauth2-resource-server` in `ledger-app/pom.xml`.
3. **Properties:** add `@DefaultValue Security security` and the nested `Security` record to `LedgerProperties`; add `ledger.security.jwt-secret` and `token-ttl: PT1H` to `application.yaml`.
4. **Beans:** `dev.ledger.security.JwtConfig` and `TokenService` as shown (the full `TokenService` also defines `record IssuedToken(String value, Instant expiresAt)` and injects `JwtEncoder`, `LedgerProperties` and `Clock`).
5. **Endpoint:** `AuthController implements AuthApi`; in `ApiExceptionHandler`, `@ExceptionHandler(AuthenticationException.class)` returning a 401 `ProblemDetail` with title `Bad credentials`, detail `Username or password is incorrect.` and type `https://ledger.dev/problems/bad-credentials`.
6. **Chain:** in `SecurityConfig`, `@Import(JwtConfig.class)`, replace `.httpBasic(withDefaults())` with `.oauth2ResourceServer(oauth2 -> oauth2.jwt(withDefaults()))`, and add `@Bean AuthenticationManager authenticationManager(AuthenticationConfiguration configuration)`.
7. **Run:** `./mvnw -q -B test -Dgroups=lesson-29,lesson-28,lesson-27` in `apps/ledger-api`, then `npx nx run api-client:generate` at the root.
8. Press **Check my work**, or run `npm run check -- 29 --repo practice` from the course root.
:::

Checked: at the solution the step-7 Maven command runs 17 tests (`AuthFlowTest` 6, `SecurityBaselineTest` 4, `JpaUserDetailsServiceTest` 3, and lesson 27's `SwaggerUiTest` 3 and `ContractDriftTest` 1) with 0 failures, and `nx run api-client:generate` writes `libs/api-client/src/generated/api/auth.service.ts`.

What the automated checks verify: `AuthFlowTest` (login → three-part token with future `expiresAt` and `sub`/`iss`/`roles` claims; wrong password and unknown user → 401 `application/problem+json`; Bob's token → 200; tampered signature → 401 with `Bearer … invalid_token`; no token → 401 `Bearer`) and the updated `SecurityBaselineTest`; the shape of the contract, starter, properties, `JwtConfig`, `TokenService`, `AuthController` and chain; and that the regenerated client has `AuthService.login` and `TokenResponse`.

:::answers
1. Because the third part is an HMAC-SHA256 of the first two, keyed with a secret only the server has. Reading needs only Base64url; producing a matching signature for an edited payload needs the key, so `JwtDecoder` recomputes the signature, finds a mismatch and rejects the token before it reads a single claim.
2. Into the login. `POST /api/auth/login` runs the BCrypt check once (about 80 ms); every later request is checked by `BearerTokenAuthenticationFilter` with one HMAC and a timestamp comparison, so `GET /api/accounts` costs about 4 ms.
3. It recomputes the signature with its key; the token carries everything else, so no session is needed and a restart loses nothing. Changing `ledger.security.jwt-secret` invalidates every outstanding token at once: we restarted with a different secret and the old token got `401 Invalid signature`.

*Check the password once, sign what it proved, and let the signature do the remembering.*
:::

## Takeaways

1. A JWT is a Base64url header and payload of claims plus a signature over both; anyone can read it, only the key holder can produce it, and `exp` is the only thing that ends it.
2. Ledger issues tokens with `NimbusJwtEncoder.withSecretKey` at `POST /api/auth/login` (BCrypt once) and verifies them on every request with `oauth2ResourceServer(o -> o.jwt(...))` and `NimbusJwtDecoder.withSecretKey`: signature, then `exp` with 60 s of clock skew.
3. HS256 shares one secret between signer and verifier, so the secret is the whole security of the scheme: dev-only in `application.yaml`, injected in production, and rotating it logs everyone out.

## Suggested reading

- [Spring Security — OAuth 2.0 Resource Server JWT](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html): "How JWT Authentication Works" (the five steps quoted above), "Trusting a Single Symmetric Key", and the clock-skew section; the authorities section is lesson 31's starting point.
- [Spring Security API — NimbusJwtEncoder](https://docs.spring.io/spring-security/site/docs/current/api/org/springframework/security/oauth2/jwt/NimbusJwtEncoder.html): `withSecretKey(SecretKey)` (since 7.0) and `encode(JwtEncoderParameters)`.
- [Spring Boot — OAuth2 resource server](https://docs.spring.io/spring-boot/reference/security/oauth2.html): what Boot auto-configures for a resource server, and what a hand-made `JwtDecoder` bean replaces.
- [RFC 7519 — JSON Web Token](https://www.rfc-editor.org/rfc/rfc7519): section 4.1 for the registered claims `iss`, `sub`, `exp` and `iat`, including the clock-skew leeway.
