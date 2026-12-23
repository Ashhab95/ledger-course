// Lesson 34 check: ownership is data (a foreign key) enforced in the domain; roles are claims enforced by method security.
import { createRequire } from 'node:module';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
const repoDir = path.resolve(apiDir, '../..');
const require = createRequire(path.join(repoDir, 'package.json'));
const yaml = require('js-yaml');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const code = (s) => s.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/[^\n]*/g, '$1');
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target', 'node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`) && !f.includes('generated-sources'));
const testJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}test${path.sep}`));

// 1. Ownership is a column with a foreign key, backfilled before it becomes NOT NULL.
const migDir = path.join(apiDir, 'ledger-core/src/main/resources/db/migration');
const v7name = existsSync(migDir) ? readdirSync(migDir).find((f) => /^V7__.+\.sql$/.test(f)) : undefined;
const v7 = v7name ? read(path.join(migDir, v7name)) : '';
v7 ? ok(`V7 migration present (${v7name})`) : bad('create ledger-core/src/main/resources/db/migration/V7__accounts_owner_user.sql');
/ALTER TABLE accounts\s+ADD(\s+COLUMN)?\s+owner_user_id\s+BIGINT/i.test(v7) ? ok('adds accounts.owner_user_id BIGINT') : bad('ALTER TABLE accounts ADD COLUMN owner_user_id BIGINT …');
/REFERENCES\s+users\s*\(\s*id\s*\)/i.test(v7) ? ok('…with a foreign key to users(id)') : bad('owner_user_id must REFERENCES users (id) — ownership is a relationship, let the database guard it');
/UPDATE accounts[\s\S]*alice/i.test(v7) && /UPDATE accounts[\s\S]*bob/i.test(v7) ? ok('backfills the two demo accounts (Alice → alice, Bob → bob)') : bad("backfill: UPDATE accounts SET owner_user_id = (SELECT id FROM users WHERE username = 'alice') WHERE owner_name = 'Alice' (and bob)");
/ALTER\s+COLUMN\s+owner_user_id\s+SET\s+NOT\s+NULL/i.test(v7) ? ok('then makes the column NOT NULL (every account has an owner from now on)') : bad('after the backfill: ALTER TABLE accounts ALTER COLUMN owner_user_id SET NOT NULL — add nullable, fill, then constrain');
const v7idx = v7.indexOf('SET NOT NULL'); const v7upd = v7.search(/UPDATE accounts/i);
v7idx > v7upd && v7upd >= 0 ? ok('order: add → backfill → NOT NULL') : bad('the NOT NULL step must come AFTER the backfill, or the migration fails on the seeded rows');

// 2. Entity + services: the domain owns the rule.
const account = read(mainJava('Account') ?? '');
/ownerUserId/.test(account) && /@Column\(name\s*=\s*"owner_user_id"\s*,\s*nullable\s*=\s*false/.test(account) ? ok('Account.ownerUserId mapped to owner_user_id (nullable = false)') : bad('add `@Column(name = "owner_user_id", nullable = false) private Long ownerUserId;` to Account with a getter and a constructor parameter');
const svc = code(read(mainJava('AccountService') ?? ''));
/listAccounts\s*\(\s*String\s+username\s*\)/.test(svc) ? ok('AccountService.listAccounts(String username) — only the caller\'s accounts') : bad('add listAccounts(String username) returning only accounts owned by that user');
/getAccount\s*\(\s*Long\s+\w+\s*,\s*String\s+username\s*\)/.test(svc) ? ok('getAccount(id, username)') : bad('getAccount(Long id, String username) must treat another user\'s account exactly like a missing one');
/AccountNotFoundException/.test(svc) && !/AccessDenied[\s\S]*getAccount|getAccount[\s\S]{0,400}AccessDenied/.test(svc) ? ok('a foreign account is a 404 (AccountNotFoundException), never a 403 — existence is not revealed') : bad('getAccount must throw AccountNotFoundException for accounts the user does not own (not an access-denied exception)');
/openAccount\s*\([^)]*String\s+username\s*\)/.test(svc) ? ok('openAccount(..., username) — the caller becomes the owner') : bad('openAccount must take the username and set the new account\'s owner to that user');
/deposit\s*\([^)]*String\s+username\s*\)/.test(svc) ? ok('deposit(..., username)') : bad('deposit must take the username and go through getAccount(id, username)');
/UserRepository/.test(svc) ? ok('AccountService resolves the username through UserRepository (no Spring Security types in ledger-core)') : bad('inject UserRepository into AccountService to turn the username into the owner\'s id');
const tsvc = code(read(mainJava('TransferService') ?? ''));
/transfer\s*\([^)]*String\s+username\s*\)/.test(tsvc) ? ok('TransferService.transfer(..., username)') : bad('transfer(Long from, Long to, BigDecimal amount, String username)');
const denied = mainJava('AccountAccessDeniedException');
denied && /ledger-core/.test(denied) ? ok('AccountAccessDeniedException is a ledger-core domain exception') : bad('add dev.ledger.account.AccountAccessDeniedException (ledger-core, extends RuntimeException) for "not your account"');
/AccountAccessDeniedException/.test(tsvc) ? ok('transferring FROM an account you do not own throws AccountAccessDeniedException (403)') : bad('TransferService must throw AccountAccessDeniedException when the source account is not owned by the caller');
const core = read(path.join(apiDir, 'ledger-core/pom.xml'));
!/spring-security|spring-boot-starter-security/.test(core) ? ok('ledger-core still has no Spring Security dependency') : bad('keep Spring Security out of ledger-core — pass the username down from ledger-app');
const qsvc = code(read(mainJava('TransactionQueryService') ?? ''));
/history\s*\([^)]*String\s+username\s*\)/.test(qsvc) ? ok('TransactionQueryService.history(..., username) — history is private too') : bad('history(...) must take the username and 404 for accounts the caller does not own');

// 3. ledger-app: who is calling, and what may they do.
const cu = code(read(mainJava('CurrentUser') ?? ''));
cu ? ok('CurrentUser helper present (ledger-app)') : bad('add dev.ledger.security.CurrentUser with String username() reading the SecurityContext');
/SecurityContextHolder|Authentication/.test(cu) ? ok('CurrentUser reads the Authentication (works for a real JWT and for @WithMockUser / jwt() in tests)') : bad('CurrentUser.username() should come from SecurityContextHolder.getContext().getAuthentication().getName()');
const ctrl = code(read(mainJava('AccountController') ?? ''));
/CurrentUser/.test(ctrl) && /username\(\)/.test(ctrl) ? ok('AccountController passes currentUser.username() down') : bad('AccountController must inject CurrentUser and pass username() to every service call');
const tctrl = code(read(mainJava('TransferController') ?? ''));
/username\(\)/.test(tctrl) ? ok('TransferController passes the username') : bad('TransferController must pass currentUser.username() to transfer(...)');
const cfg = code(read(mainJava('SecurityConfig') ?? ''));
/@EnableMethodSecurity/.test(cfg) ? ok('@EnableMethodSecurity (so @PreAuthorize is enforced)') : bad('annotate SecurityConfig with @EnableMethodSecurity');
/JwtGrantedAuthoritiesConverter/.test(cfg) && /setAuthoritiesClaimName\(\s*"roles"\s*\)/.test(cfg) && /setAuthorityPrefix\(\s*"ROLE_"\s*\)/.test(cfg) ? ok('JwtGrantedAuthoritiesConverter: claim "roles" → "ROLE_" + name') : bad('configure a JwtGrantedAuthoritiesConverter with setAuthoritiesClaimName("roles") and setAuthorityPrefix("ROLE_")');
/JwtAuthenticationConverter/.test(cfg) && /jwtAuthenticationConverter\(/.test(cfg) ? ok('…wrapped in a JwtAuthenticationConverter and registered with jwt.jwtAuthenticationConverter(...)') : bad('wrap it in a JwtAuthenticationConverter and register it: oauth2.jwt(jwt -> jwt.jwtAuthenticationConverter(converter))');
const admin = code(read(mainJava('AdminAccountsController') ?? ''));
admin ? ok('AdminAccountsController present') : bad('add dev.ledger.admin.AdminAccountsController (ledger-app)');
/implements\s+AdminApi/.test(admin) ? ok('AdminAccountsController implements the generated AdminApi') : bad('AdminAccountsController must implement dev.ledger.api.AdminApi');
/@PreAuthorize\(\s*"hasRole\('ADMIN'\)"\s*\)/.test(admin) ? ok("@PreAuthorize(\"hasRole('ADMIN')\")") : bad("guard the handler with @PreAuthorize(\"hasRole('ADMIN')\")");
const handler = code(read(mainJava('ApiExceptionHandler') ?? ''));
/AccessDeniedException/.test(handler) && /FORBIDDEN/.test(handler) ? ok('AccessDeniedException → 403 ProblemDetail (method security denials are problem+json like everything else)') : bad('handle org.springframework.security.access.AccessDeniedException in ApiExceptionHandler with a 403 ProblemDetail');
/AccountAccessDeniedException/.test(handler) && /problems\/forbidden/.test(handler) ? ok('AccountAccessDeniedException → 403 problem type …/forbidden') : bad('map AccountAccessDeniedException to a 403 ProblemDetail with type https://ledger.dev/problems/forbidden');

// 4. Contract.
const spec = yaml.load(read(path.join(repoDir, 'libs/api-contract/openapi/ledger-api.yaml')));
const adminOp = spec.paths?.['/api/admin/accounts']?.get;
adminOp && adminOp.operationId === 'listAllAccounts' && JSON.stringify(adminOp.tags) === '["Admin"]' ? ok('GET /api/admin/accounts (operationId listAllAccounts, tag Admin)') : bad('add GET /api/admin/accounts with operationId listAllAccounts and tags: [Admin]');
const resolve = (r) => (r?.$ref ? r.$ref.split('/').slice(1).reduce((o, k) => o?.[k], spec) : r);
/ProblemDetail$/.test(resolve(adminOp?.responses?.['403'])?.content?.['application/problem+json']?.schema?.$ref ?? '') ? ok('admin 403 is a ProblemDetail') : bad('declare a 403 application/problem+json ProblemDetail response on the admin operation (components.responses.Forbidden)');
/ProblemDetail$/.test(resolve(spec.paths?.['/api/transfers']?.post?.responses?.['403'])?.content?.['application/problem+json']?.schema?.$ref ?? '') ? ok('POST /api/transfers declares 403 (transfer from an account you do not own)') : bad('add the 403 Forbidden response to POST /api/transfers');

// 5. Tests use the jwt() post-processor somewhere in a slice.
const sliceWithJwt = files.filter((f) => f.endsWith('.java') && f.includes(`${path.sep}test${path.sep}`)).some((f) => { const s = read(f); return /@WebMvcTest/.test(s) && /SecurityMockMvcRequestPostProcessors\.jwt|\bjwt\(\)/.test(s); });
sliceWithJwt ? ok('at least one @WebMvcTest slice authenticates with the jwt() post-processor') : bad('use SecurityMockMvcRequestPostProcessors.jwt() in a @WebMvcTest (e.g. AdminAccountsControllerTest)');

console.log(failures === 0 ? '\nChecked: ownership enforced in the domain, roles enforced by method security, both answered as problem+json.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
