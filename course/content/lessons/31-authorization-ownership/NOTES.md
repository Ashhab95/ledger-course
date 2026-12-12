# Lesson 31 — answer-key notes (P2)

## Start delta (`lesson-30-solution..lesson-31-start`, 14 files)
- NEW `ledger-app/src/test/java/dev/ledger/security/OwnershipTest.java` (RANDOM_PORT, real tokens for alice and bob): bob's list contains only "Bob"; bob → `GET /api/accounts/1` 404 problem `…/account-not-found` (also `/transactions` and a deposit); bob's transfer 1→2 → 403 `application/problem+json` type `…/forbidden`; alice's 1→2 → 201; an account bob opens is 200 for bob and 404 for alice; `/api/admin/accounts` 403 problem for bob, 200 with Alice+Bob for alice.
- NEW `…/admin/AdminAccountsControllerTest.java` (`@WebMvcTest` + `@Import(SecurityConfig.class)`): uses `SecurityMockMvcRequestPostProcessors.jwt().jwt(j -> j.subject(..).claim("roles", …)).authorities(rolesConverter)` with the app's own `JwtGrantedAuthoritiesConverter` bean → 200 for ADMIN, 403 problem for USER, 401 anonymous.
- EDITED (policy): `AccountServiceTest`, `AccountServiceNormalisationTest` (ctor gains `UserRepository`, `openAccount(..., "alice")`, `new Account(..., 1L)`), `AccountRepositoryTest`, `TransactionRepositoryTest` (owner id of the seeded alice), `DepositServiceTest`, `TransferServiceTest`, `ConcurrentTransferTest` (`"alice"` on every service call), `AccountControllerTest`, `ApiErrorsTest`, `DepositControllerTest`, `TransferControllerTest`, `TransactionControllerTest` (mocks take `"user"`, the `@WithMockUser` default username).

## Solution delta
- Contract: tag `Admin`; `GET /api/admin/accounts` (`operationId: listAllAccounts`, 200 Account[], 401, 403); `components.responses.Forbidden`; 403 added to `POST /api/transfers`.
- `V7__accounts_owner_user.sql`: add `owner_user_id BIGINT REFERENCES users (id)` → backfill Alice/Bob → `SET NOT NULL` → index. `Account.ownerUserId` (+ `isOwnedBy`, 4-arg constructor), `AccountRepository.findAllByOwnerUserIdOrderByIdAsc` / `findByIdAndOwnerUserId`, `AccountAccessDeniedException` (ledger-core).
- `AccountService` (+`UserRepository`): `listAccounts()` all / `listAccounts(username)` / `getAccount(id, username)` / `openAccount(.., username)` / `deposit(.., username)`; `TransferService.transfer(.., username)` (403 when the source is not owned; the destination only has to exist); `TransactionQueryService.history(.., username)`.
- ledger-app: `security.CurrentUser` (bean in `SecurityConfig`), controllers pass `currentUser.username()`; `admin.AdminAccountsController implements AdminApi` with `@PreAuthorize("hasRole('ADMIN')")`; `SecurityConfig`: `@EnableMethodSecurity(proxyTargetClass = true)`, `JwtGrantedAuthoritiesConverter` (`roles` → `ROLE_`) + `JwtAuthenticationConverter` registered via `jwt.jwtAuthenticationConverter(...)`; `ApiExceptionHandler`: `AccountAccessDeniedException` and `AccessDeniedException` → 403 problems.

## Exact bodies for the lesson
- bob → `GET /api/accounts/1`: `404 application/problem+json` `{"type":"https://ledger.dev/problems/account-not-found","title":"Account not found","status":404,"detail":"No account with id 1","instance":"/api/accounts/1","accountId":1}` — identical to a non-existent id on purpose.
- bob → `POST /api/transfers` from 1: `403` `{"type":"https://ledger.dev/problems/forbidden","title":"Forbidden","status":403,"detail":"Account 1 does not belong to bob","instance":"/api/transfers","accountId":1}`.
- bob → `GET /api/admin/accounts`: `403` `{"type":"https://ledger.dev/problems/forbidden","title":"Forbidden","status":403,"detail":"You are not allowed to do that.","instance":"/api/admin/accounts"}` (from `@ExceptionHandler(AccessDeniedException.class)`; `AuthorizationDeniedException` extends it).

## Verified live (docs)
- https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html — `@EnableMethodSecurity`, `@PreAuthorize("hasRole('ADMIN')")`, denial → `AccessDeniedException` → 403 via `ExceptionTranslationFilter` (we answer it in the advice first).
- https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html — `JwtGrantedAuthoritiesConverter.setAuthoritiesClaimName(...)` / `setAuthorityPrefix("ROLE_")`, `JwtAuthenticationConverter.setJwtGrantedAuthoritiesConverter`, `jwt.jwtAuthenticationConverter(...)`.
- https://docs.spring.io/spring-security/reference/servlet/test/mockmvc/oauth2.html — `jwt()`, `jwt().jwt(j -> j.claim(...))`, `jwt().authorities(Converter)`; default mock JWT has `sub=user`, `scope=read`.
- `EnableMethodSecurity.proxyTargetClass()` confirmed with `javap` on spring-security-config 7.0.5.

## Real output / gotchas for the writer
- Full backend run at the solution: 64 tests, 0 failures (`-Dgroups=lesson-31,03,04,06,08,09,10,11,12,13,14,25,27,28,29`); structural check 36 ✔.
- GOTCHA observed: with `@EnableMethodSecurity` defaults the `@WebMvcTest` slice returned 404 for `/api/admin/accounts` — JDK proxy hid `@RestController`. `proxyTargetClass = true` fixes it (D-P2S-04).
- GOTCHA observed (L29 test, fixed by rebase): flipping the last base64url character of an HS256 signature may not invalidate it (padding bits). The lesson can use this as a WORKED EXAMPLE of base64url.
- `ContractConformanceTest` (L25) still checks the four original interfaces; `AuthApi`/`AdminApi` are covered by `ContractDriftTest` (every contract path appears in `/v3/api-docs`).
