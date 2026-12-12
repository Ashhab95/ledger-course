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
