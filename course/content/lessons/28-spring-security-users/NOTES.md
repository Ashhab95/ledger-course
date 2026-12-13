# Lesson 28 — answer-key notes (P2)

## Start delta (`lesson-27-solution..lesson-28-start`)
- NEW `ledger-app/src/test/java/dev/ledger/security/SecurityBaselineTest.java` (RANDOM_PORT + RestTestClient): anonymous `GET /api/accounts` → 401 with `WWW-Authenticate`; Basic `alice:password` → 200; wrong password → 401; `/api/bank`, `/swagger-ui/index.html`, `/openapi/ledger-api.yaml`, `/v3/api-docs` anonymous → 200.
- NEW `…/security/JpaUserDetailsServiceTest.java` (@SpringBootTest): alice → `ROLE_USER`,`ROLE_ADMIN`; bob's hash starts with `{bcrypt}$2` and `passwordEncoder.matches("password", …)`; unknown → `UsernameNotFoundException`.
- EDITED (check-file policy) `AccountControllerTest`, `ApiErrorsTest`, `DepositControllerTest`, `TransferControllerTest`, `TransactionControllerTest`: `@Import(SecurityConfig.class)` + `@WithMockUser`. `BankControllerTest`: `@Import(SecurityConfig.class)` only (anonymous, proves the permit list). At start these do not compile (SecurityConfig, spring-security-test missing) — same pattern as L12's start.

## Solution delta
- `ledger-app/pom.xml`: `spring-boot-starter-security`; `spring-boot-starter-security-test` (test). See D-P2S-01 for why not plain `spring-security-test`.
- `ledger-core`: `V6__create_users.sql` (users: id, username UNIQUE, password_hash, display_name, roles VARCHAR(100)); `dev.ledger.user.User` (@Entity, `getRoles()` splits the CSV), `UserRepository.findByUsername`.
- `ledger-app`: `dev.ledger.security.JpaUserDetailsService` (`User.withUsername(...).password(hash).roles(...)`, `UsernameNotFoundException`), `SecurityConfig` (lambda DSL, STATELESS, CSRF off, permit `/api/bank`, `/api/auth/**`, `/swagger-ui/**`, `/swagger-ui.html`, `/v3/api-docs`, `/v3/api-docs/**`, `/openapi/**`, `anyRequest().authenticated()`, `httpBasic(withDefaults())`, `PasswordEncoderFactories.createDelegatingPasswordEncoder()`).

## BCrypt hashes (password = "password", BCryptPasswordEncoder strength 10, generated 2026-12-11 with spring-security-crypto 7.0.5)
- alice: `{bcrypt}$2a$10$gbqBViaYk6cp7M6GE/hh7uQUJfDBTSk.GpbHk0q2oJ6XpysfzaSZ.`
- bob:   `{bcrypt}$2a$10$eg7r3y7J4t9E8Nmr6frYkuawNVJqs.CIY7MH4n8r3z9Gc/X6ImuEu`
- Verified: `createDelegatingPasswordEncoder().matches("password", "{bcrypt}"+hash)` → true for both, false for "wrong". The structural check requires ≥2 hashes matching `{bcrypt}$2[aby]$NN$<53 chars>`.

## Exact bodies for the lesson
- Anonymous `GET /api/accounts` → `401`, header `WWW-Authenticate: Basic realm="Realm"`, empty body (BasicAuthenticationEntryPoint). After L29 this becomes `WWW-Authenticate: Bearer`.
- Bad Basic credentials → `401` + the same challenge. Unknown user and wrong password are indistinguishable (Spring hides `UsernameNotFoundException` behind `BadCredentialsException`).

## Verified live (docs)
- https://docs.spring.io/spring-boot/reference/web/spring-security.html — defining a `SecurityFilterChain` bean switches the default off; a `UserDetailsService` bean switches the in-memory user off.
- https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html — `{id}encodedPassword`, `PasswordEncoderFactories.createDelegatingPasswordEncoder()`, `{bcrypt}$2a$10$…` example.
- https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html — `requestMatchers(...).permitAll()` / `anyRequest().authenticated()`, favour permitAll over ignoring.
- https://docs.spring.io/spring-boot/how-to/testing.html — `@WebMvcTest` + `@WithMockUser` example; `@Configuration` classes must be `@Import`ed into slices.
- https://repo1.maven.org/maven2/org/springframework/boot/spring-boot-starter-security-test/4.1.2/ — exists; depends on spring-boot-starter-security, spring-boot-starter-test, spring-boot-security-test.

## Real output
- `./mvnw -q -B test -Dgroups=lesson-28,lesson-04,lesson-05,lesson-06,lesson-11,lesson-12,lesson-14` → 25 tests, 0 failures; structural check 30 ✔.
- GOTCHA observed while building: with plain `spring-security-test` the slices failed with `No qualifying bean of type 'org.springframework.security.config.annotation.web.builders.HttpSecurity'`.

## Prof-notes rewrite (2026-12-12) — lesson written from scratch
- New lesson.md (phase-5 opener: refresher of phases 1–4 + Ledger map Figure 28.1 with the security chain as "current"), quiz.json (5 q), hints.json (3 levels).
- Re-verified by running tags in throwaway worktrees (backend on :8128 with `--logging.level.org.springframework.security=TRACE`):
  - Gap demo at lesson-27-solution: anonymous `POST /api/transfers` 40.00 Alice→Bob → `HTTP/1.1 201`, `fromBalanceAfter":"60.00"`.
  - Startup: `Will secure any request with filters:` 12 filters (no CsrfFilter): DisableEncodeUrl, WebAsyncManagerIntegration, SecurityContextHolder, HeaderWriter, Logout, BasicAuthentication, RequestCacheAware, SecurityContextHolderAwareRequest, AnonymousAuthentication, SessionManagement, ExceptionTranslation, Authorization.
  - Anonymous `/api/accounts` → `401`, `WWW-Authenticate: Basic realm="Realm", charset="UTF-8"` (the builder's note omitted `charset`), empty body; TRACE shows `AuthorizationDeniedException: Access Denied` → `BasicAuthenticationEntryPoint`.
  - Alice → 200; TRACE lines quoted in Worked example 1; authorities `[ROLE_ADMIN, ROLE_USER, FactorGrantedAuthority [authority=FACTOR_PASSWORD …]]`.
  - Wrong password vs mallory: identical 401; log `Failed to authenticate since password does not match stored value` vs `Failed to find user 'mallory'` + `UsernameNotFoundException: No user named mallory`.
  - Timing, 6 runs each: `/api/bank` 2.0–3.1 ms, anonymous `/api/accounts` 2.5–3.0 ms, Alice 80–91 ms.
  - Variant without `.httpBasic(withDefaults())`: anonymous → 403, Alice with correct Basic → 403.
  - Variant without `@WithMockUser` on AccountControllerTest: 4/4 fail, every status `but was: 401`.
  - Start tag: test compilation fails (`package org.springframework.security.test.context.support does not exist`, `cannot find symbol` SecurityConfig).
  - `javap` on spring-security-config 7.1.2: `HttpSecurity` has only `httpBasic(Customizer)` / `csrf(Customizer)`, no `and()`; the class `AbstractRequestMatcherRegistry` contains `Can't configure requestMatchers after anyRequest`. spring-security-core 7.1.2 `DaoAuthenticationProvider` contains `UserDetailsService returned null, which is an interface contract violation`.
- Docs quoted live: Security architecture (filters, FilterChainProxy, ExceptionTranslationFilter rule), authorize-http-requests (first match), password storage (`{id}encodedPassword`, ~1 second work factor, strength 10 default), Boot security (secured by default, back-off beans), method testing (@WithMockUser defaults).
- Not verified: the claim that a chain without any entry point uses a 403 entry point is stated from observation (403 seen), not from a docs quote. The Security 7 migration page does not mention the `and()` removal; the claim rests on javap.
- Figures: 5 (28.1 map, 28.2 stack of filters, 28.3 SecurityContext snapshot panels, 28.4 compare 401/403, 28.5 sequence of the password check). Rendered locally via the kit in dark + light; no overlaps seen. Render-check pending (no course server on :4300).
- Validator: 0 errors, 0 warnings; links 5/5 ok.
- Answer-key observation for L29/L31 (not fixed): `FACTOR_PASSWORD` is a granted authority after password authentication in Security 7, and TokenService copies all authorities into the `roles` claim (see lesson 29 NOTES).

## Figure pass (2026-12-12)
- 28.1: Angular app sub-line shortened ("components · forms", it overflowed its box); legend entry for the dashed "generates code" edge.
- 28.5: the accented `matches(…) ≈ 80 ms` and the `true → alice` return set in monospace — as sans pills they were narrower than their text and the lines ran into the letters.
- 28.3 already had one accent per panel (b, c, d), which the kit now allows; panel titles now in monospace.
- 28.1–28.5: backtick code spans in captions/looks/titles. 28.2's structure unchanged.
- render-check ✔ (5 figures, 0 problems); validator 0 errors, 0 warnings.
