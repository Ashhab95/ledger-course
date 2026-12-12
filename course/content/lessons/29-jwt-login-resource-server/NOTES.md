# Lesson 29 — answer-key notes (P2)

## Start delta (`lesson-28-solution..lesson-29-start`)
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
- Token payload example (decoded): `{"iss":"ledger","sub":"alice","iat":…,"exp":…,"roles":["USER","ADMIN"]}` (ROLE_ prefix stripped on the way out; L31's converter adds it back).

## Verified live (docs)
- https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html — `NimbusJwtDecoder.withSecretKey(this.key).build()`; `.oauth2ResourceServer((oauth2) -> oauth2.jwt(Customizer.withDefaults()))`; custom claim / prefix via `JwtGrantedAuthoritiesConverter` (used in L31).
- https://docs.spring.io/spring-security/site/docs/current/api/org/springframework/security/oauth2/jwt/NimbusJwtEncoder.html — `withSecretKey(SecretKey)` since 7.0; `encode(JwtEncoderParameters)`.
- …/NimbusJwtEncoder.SecretKeyJwtEncoderBuilder.html — `algorithm(...)` "Defaults to JWSAlgorithm.HS256"; `build()`.
- …/NimbusJwtDecoder.SecretKeyJwtDecoderBuilder.html — `macAlgorithm(MacAlgorithm)` (HS256/384/512), `build()`.
- https://docs.spring.io/spring-boot/reference/web/spring-security.html — `UserDetailsService` auto-config backs off when `spring-security-oauth2-resource-server` is on the classpath (ours is explicit, so nothing changes).

## Real output
- `-Dgroups=lesson-29,lesson-28,lesson-27` → 15 tests, 0 failures. `nx run api-client:generate` → `libs/api-client/src/generated/api/auth.service.ts` with `login(requestParameters: LoginRequestParams, …)`, `model/token-response.ts`, `model/login-request.ts`.
- GOTCHA for the writer: `JwtClaimsSet` `issuer("ledger")` is a plain string, not a URL — fine for HS256; the decoder does NOT validate `iss` unless `JwtValidators.createDefaultWithIssuer` is configured (not done here; expiry IS validated with 60 s skew).
