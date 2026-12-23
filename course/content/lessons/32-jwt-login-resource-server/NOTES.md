# Lesson 32 — answer-key notes (P2)

## Start delta (`lesson-31-solution..lesson-32-start`)
- NEW `ledger-app/src/test/java/dev/ledger/security/AuthFlowTest.java` (RANDOM_PORT, JSON only): login alice → 200, token has 3 segments, `expiresAt` in the future, base64url payload has `sub=alice`, `iss=ledger`, `roles` contains ADMIN; wrong password and unknown user → 401 `application/problem+json` (`$.status` 401); bob's token → 200 on `/api/accounts`; tampered signature → 401 with `WWW-Authenticate: Bearer … invalid_token …`; no token → 401 `Bearer`.
- EDITED (policy) `SecurityBaselineTest`: anonymous challenge must match `Bearer.*`; the two Basic cases replaced by "Basic credentials are no longer accepted" (401). At start the suite fails: no `/api/auth/login` (401 from the chain, not 200) and the challenge is still `Basic`.

## Solution delta
- Contract (`libs/api-contract/openapi/ledger-api.yaml`): tag `Auth`; `POST /api/auth/login` (`operationId: login`, `security: []`, 200 TokenResponse / 400 / 401); `security: []` on `GET /api/bank`; top-level `security: [bearerAuth: []]`; `components.securitySchemes.bearerAuth` (http/bearer/JWT); `responses.Unauthorized`; schemas `LoginRequest`, `TokenResponse`.
- `ledger-app/pom.xml`: `spring-boot-starter-security-oauth2-resource-server`.
- `LedgerProperties`: nested `Security(String jwtSecret, @DefaultValue("PT1H") Duration tokenTtl)`; `application.yaml`: `ledger.security.jwt-secret` (58 bytes, DEV ONLY comment) and `token-ttl: PT1H`.
- `dev.ledger.security.JwtConfig` (`SecretKeySpec(bytes, "HmacSHA256")` bean, `NimbusJwtEncoder.withSecretKey(key).build()`, `NimbusJwtDecoder.withSecretKey(key).macAlgorithm(HS256).build()`), `TokenService` (`JwtClaimsSet` iss/sub/iat/exp + `roles` without the `ROLE_` prefix; `IssuedToken(value, expiresAt)`), `AuthController implements AuthApi` (`AuthenticationManager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(...))`).
- `SecurityConfig`: `@Import(JwtConfig.class)`, `.oauth2ResourceServer(oauth2 -> oauth2.jwt(withDefaults()))` replaces `httpBasic`, `@Bean AuthenticationManager` from `AuthenticationConfiguration`.
- `ApiExceptionHandler`: `AuthenticationException` → 401 problem.

## Exact bodies / headers for the lesson
- `POST /api/auth/login` with a wrong password → `401 Content-Type: application/problem+json` body `{"type":"https://ledger.dev/problems/bad-credentials","title":"Bad credentials","status":401,"detail":"Username or password is incorrect.","instance":"/api/auth/login"}`.
- Anonymous `GET /api/accounts` → `401`, `WWW-Authenticate: Bearer`, empty body. Tampered token → `401`, `WWW-Authenticate: Bearer error="invalid_token", error_description="…", error_uri="https://tools.ietf.org/html/rfc6750#section-3.1"` (the test asserts the `Bearer.*invalid_token.*` pattern).
- Token payload example (decoded): `{"iss":"ledger","sub":"alice","iat":…,"exp":…,"roles":["USER","ADMIN"]}` (ROLE_ prefix stripped on the way out; L34's converter adds it back).

## Verified live (docs)
- https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html — `NimbusJwtDecoder.withSecretKey(this.key).build()`; `.oauth2ResourceServer((oauth2) -> oauth2.jwt(Customizer.withDefaults()))`; custom claim / prefix via `JwtGrantedAuthoritiesConverter` (used in L34).
- https://docs.spring.io/spring-security/site/docs/current/api/org/springframework/security/oauth2/jwt/NimbusJwtEncoder.html — `withSecretKey(SecretKey)` since 7.0; `encode(JwtEncoderParameters)`.
- …/NimbusJwtEncoder.SecretKeyJwtEncoderBuilder.html — `algorithm(...)` "Defaults to JWSAlgorithm.HS256"; `build()`.
- …/NimbusJwtDecoder.SecretKeyJwtDecoderBuilder.html — `macAlgorithm(MacAlgorithm)` (HS256/384/512), `build()`.
- https://docs.spring.io/spring-boot/reference/web/spring-security.html — `UserDetailsService` auto-config backs off when `spring-security-oauth2-resource-server` is on the classpath (ours is explicit, so nothing changes).

## Real output
- `-Dgroups=lesson-32,lesson-31,lesson-30` → 15 tests, 0 failures. `nx run api-client:generate` → `libs/api-client/src/generated/api/auth.service.ts` with `login(requestParameters: LoginRequestParams, …)`, `model/token-response.ts`, `model/login-request.ts`.
- GOTCHA for the writer: `JwtClaimsSet` `issuer("ledger")` is a plain string, not a URL — fine for HS256; the decoder does NOT validate `iss` unless `JwtValidators.createDefaultWithIssuer` is configured (not done here; expiry IS validated with 60 s skew).

## Prof-notes rewrite (2026-12-12) — lesson written from scratch
- New lesson.md, quiz.json (5 q), hints.json (3 levels). Follows one login end to end: login → decoded token → Bearer GET → decoder checks → tampered → 401 → expiry/skew → secret rotation.
- Re-verified by running lesson-32-solution in a throwaway worktree (backend on :8129, security TRACE):
  - Startup filter list: 13 filters, `OAuth2ProtectedResourceMetadataFilter` + `BearerTokenAuthenticationFilter` replace `BasicAuthenticationFilter`.
  - Login alice → 200 `{"accessToken":"eyJraWQi…","expiresAt":"2026-12-12T18:42:18.635884Z"}`; header decodes to `{"kid":"Pk4Hlq…","typ":"JWT","alg":"HS256"}`, payload `{"iss":"ledger","sub":"alice","exp":1797100938,"iat":1797097338,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}` (segments 106/143/43 chars, signature 32 bytes). Bob: `["USER","FACTOR_PASSWORD"]`.
  - Wrong password / unknown user → identical 401 problem body (quoted). Failed-login timing alice 78–80 ms (first 208 ms warm-up), mallory 78–82 ms (DaoAuthenticationProvider has a `userNotFoundEncodedPassword` — timing equalised).
  - Anonymous / Basic → `401 WWW-Authenticate: Bearer resource_metadata="http://localhost:8129/.well-known/oauth-protected-resource"` (NOT a bare `Bearer` as the builder's note says). `/.well-known/oauth-protected-resource` is public and returns `{"resource":…,"bearer_methods_supported":["header"],…}`.
  - Bearer GET → 200 in 4.1–4.7 ms (login 82–86 ms). TRACE: `Returning no authorities since could not find any claims that might contain scopes`; authorities = `[FACTOR_BEARER]` only.
  - HMAC recomputed in Node with the dev secret = token's signature (`true`). Dev secret is 57 bytes (builder note said 58).
  - Tampered payload (sub→bob) and tampered signature → `invalid_token … Signed JWT rejected: Invalid signature`; `abc` → `Malformed token`; `alg:none` → `Unsupported algorithm of none`.
  - Hand-signed tokens: exp = now−30 s → 200 (skew), now−120 s → 401 `Jwt expired at …`; iss `somebody-else`, sub `mallory` (no such user) → 200 (issuer not validated, users not consulted).
  - Token survives a restart (200); restart with `LEDGER_SECURITY_JWT_SECRET=<other>` → old token 401, new token signed with the env secret.
  - `token-ttl: -PT2M` makes login fail with `IllegalArgumentException: expiresAt must be after issuedAt` (500) — not used in the lesson.
  - Start tag: AuthFlowTest 6/6 fail (login answers 404, not 401 as the builder's note says), SecurityBaselineTest 2/4 fail (challenge still Basic). Solution: `-Dgroups=lesson-32,lesson-31,lesson-30` runs 17 tests, 0 failures (builder's note said 15). `nx run api-client:generate` writes `auth.service.ts` with `login(requestParameters: LoginRequestParams, …)`.
- Docs quoted live: Spring Security resource-server JWT page (five steps, `withSecretKey`, 60 s clock skew, SCOPE_ default), RFC 7519 (abstract, iss/sub/exp/iat, leeway).
- Unverified: the claim that Boot's canonical env-var form is `LEDGER_SECURITY_JWTSECRET` is from memory of the Boot externalized-configuration docs (the `_JWT_SECRET` spelling was verified to work by running).
- Figures: 5 (29.1 sequence login + bearer, 29.2 token anatomy boxes, 29.3 compare HS256/RS256, 29.4 decoder-check snapshot panels, 29.5 expiry/skew timeline). Rendered locally through the kit in both palettes; no overlaps. Render-check pending (no course server on :4300).
- Validator: 0 errors, 0 warnings; links 4/4 ok.
- Answer-key observations (not fixed): (1) TokenService copies `FACTOR_PASSWORD` into `roles` — lesson 34's converter will turn it into an extra authority unless TokenService keeps only `ROLE_*` authorities. (2) The issuer is not validated (`JwtValidators.createDefaultWithIssuer` not configured); the lesson presents this honestly.

## Figure pass (2026-12-12)
- 29.2: the caption and look say the signature is computed from the header, the payload and the secret, but only the secret had an arrow; added muted "signed" arrows from both Base64url parts (one trunk above the row) with a legend entry, and the look now says "the three arrows".
- 29.1: step-2 label and both returns in monospace (the sans pills were narrower than their text; badge 2 sat on the first letter).
- 29.5: the "skew" and "rejected" segment labels were struck through by the +30 s and +120 s marker lines (each marker sits at its segment's centre); those two labels dropped, the legend already names both bands.
- 29.4: backtick code span in the caption. 29.3 unchanged.
- render-check ✔ (5 figures, 0 problems); validator 0 errors, 0 warnings.

## Intuition-first rewrite (format 3, 2026-12-22)
- Ideas in order: why a password per request is the wrong proof (80 ms, password kept in the browser) → the stamped card = token, bearer token → login issues it (contract describes, chain enforces; AuthenticationManager reuses lesson 31) → JWT anatomy, decoded from a real Ledger token → the stamp = HMAC (lesson 31's fingerprint with a secret mixed in), recomputed by hand; what it guarantees and what it does not → resource server: the guard checks the stamp with no lookup; decoder/encoder from one secret → stateless: restart, rotation, expiry and clock skew; sessions compared → where the secret lives → reading a rejected token (401 table from WWW-Authenticate, 403 reserved for lesson 34), debugging steps.
- Pictures: stamped ID card with expiry, the guard who phones nobody (pictures.md, lesson 32 mapping); lesson 31's fingerprint reused for the HMAC; cloakroom ticket for sessions (from lesson 31).
- Sequencing modelled on Spilcă, *Spring Security in Action* 2nd ed., the JWT/resource-server chapters (issue a token, then configure the resource server to validate it), and the Spring Security reference "OAuth 2.0 Resource Server JWT". Own words.
- Run on 2026-12-22 (lesson-32-solution worktree, port 18290, TRACE): 13 filters (BearerTokenAuthenticationFilter, OAuth2ProtectedResourceMetadataFilter replace Basic); token lengths 106/143/43, header `{"kid":"Pk4HlqGYFgzVd2iErUzZzCXur_lVB0-uD5Xgrj9rJvM","typ":"JWT","alg":"HS256"}`, payload `{"iss":"ledger","sub":"alice","exp":1797926667,"iat":1797923067,"roles":["ADMIN","USER","FACTOR_PASSWORD"]}` (07:04:27 → 08:04:27 UTC); HMAC recomputed in Node = `knzQJESE_aPAIhRKKSS_-FjwQ4zc1LA0baaYCno1m_M` (true); bearer GET 21 ms first, then 3.9/4.0 ms; logins 79–80 ms; WWW-Authenticate for none / Basic / `abc` / sub edited / exp −120 s quoted verbatim in the table; wrong-password problem body; TRACE lines of the worked example including `Returning no authorities …` and `FACTOR_BEARER`.
- Reused from the 2026-12-12 run: restart keeps the token valid; restart with another secret → old token 401 Invalid signature, env var `LEDGER_SECURITY_JWT_SECRET` bound; skew edge (hand-signed tokens: exp 30 s ago → 200, exp 120 s ago → 401 `Jwt expired at …`); hand-signed mallory/somebody-else token → 200; mallory login timing.
- Recipe followed from the text alone in a scratch worktree (YAML/Java blocks extracted and placed as the steps say): contract and application.yaml came out byte-identical to the answer key; `npm run check -- 32 --repo …/wt-29` → 3/3 (the client check needed node_modules linked into the scratch worktree; in practice/ they exist).
- Deferral ledger: Angular login/token storage → 30; roles → authorities and 403 rules → 31; production secret → 41; issuer validation and public-key signing → 47.
- Recipe kept to 9 steps on purpose: list items numbered 10+ need 4-space fences, which the validator's term scan reads as paragraphs. The by-hand Bob session moved into a Try-it.
- Dropped from the old lesson: the HS256 vs RS256 compare figure (RS256 now one sentence, parked to 47); the "Where FACTOR_PASSWORD came from" Your turn (kept as one sentence in the worked example); the Your turn on env-var spelling (folded into "Where the secret lives"); `alg:none` row (kept only in these notes: `Unsupported algorithm of none`).
- Validator 0 errors 0 warnings; terms-first-use reviewed; render-check ✔ (7 figures).
