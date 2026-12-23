// Lesson 31 check: the filter chain is explicit, stateless and lambda-only; users live in the database with BCrypt hashes.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target', 'node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (mod, n) => files.find((f) => f.includes(`${path.sep}${mod}${path.sep}`) && f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`) && !f.includes('generated-sources'));

// 1. Dependencies: the starter in ledger-app, the test support in test scope. ledger-core stays free of Spring Security.
const app = read(path.join(apiDir, 'ledger-app/pom.xml'));
const core = read(path.join(apiDir, 'ledger-core/pom.xml'));
/<artifactId>spring-boot-starter-security<\/artifactId>/.test(app) ? ok('ledger-app depends on spring-boot-starter-security (the filter chain + auto-configuration)') : bad('add org.springframework.boot:spring-boot-starter-security to ledger-app');
/<artifactId>spring-boot-starter-security-test<\/artifactId>\s*<scope>test<\/scope>/.test(app) ? ok('spring-boot-starter-security-test in test scope (spring-security-test + the MockMvc security auto-configuration for @WebMvcTest)') : bad('add org.springframework.boot:spring-boot-starter-security-test with <scope>test</scope> to ledger-app — in Boot 4 plain spring-security-test is not enough: the slice would have no HttpSecurity bean');
!/spring-boot-starter-security|spring-security-core/.test(core) ? ok('ledger-core does not depend on Spring Security (User/UserRepository are plain JPA; the UserDetailsService adapter lives in ledger-app)') : bad('keep Spring Security out of ledger-core — put JpaUserDetailsService in ledger-app (dev.ledger.security) and leave User/UserRepository as plain JPA');

// 2. The migration: users table with roles, seeded with REAL bcrypt hashes.
const mig = path.join(apiDir, 'ledger-core/src/main/resources/db/migration/V6__create_users.sql');
const sql = read(mig);
if (!sql) bad('ledger-core/src/main/resources/db/migration/V6__create_users.sql missing');
else {
  /CREATE TABLE users/i.test(sql) ? ok('V6 creates the users table') : bad('V6 must CREATE TABLE users');
  for (const col of ['username', 'password_hash', 'display_name', 'roles']) new RegExp(`\\b${col}\\b`, 'i').test(sql) ? ok(`column ${col}`) : bad(`users needs a ${col} column`);
  /username[^,\n]*UNIQUE|UNIQUE\s*\(\s*username\s*\)/i.test(sql) ? ok('username is UNIQUE (it is the login key)') : bad('make username UNIQUE');
  const hashes = sql.match(/\{bcrypt\}\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}/g) ?? [];
  hashes.length >= 2 ? ok(`${hashes.length} real BCrypt hashes with the {bcrypt} prefix (DelegatingPasswordEncoder format)`) : bad('seed alice and bob with REAL BCrypt hashes in the form {bcrypt}$2a$10$… (60-char hash). Generate them with BCryptPasswordEncoder; never store "password"');
  !/password_hash[\s\S]*'password'/i.test(sql) ? ok('no plaintext password in the migration') : bad("the migration stores the literal 'password' — store the BCrypt hash");
  /alice[\s\S]*?USER,\s*ADMIN|alice[\s\S]*?ADMIN,\s*USER/i.test(sql) ? ok('alice has USER and ADMIN') : bad("alice's roles must be 'USER,ADMIN'");
  /bob[^\n]*'USER'/i.test(sql) ? ok('bob has USER only') : bad("bob's roles must be 'USER'");
}

// 3. Domain: a JPA entity and repository, no security types.
const user = read(mainJava('ledger-core', 'User') ?? '');
user ? (/@Entity/.test(user) && /@Table\(name\s*=\s*"users"\)/.test(user) ? ok('ledger-core User is a JPA @Entity mapped to "users"') : bad('User must be @Entity @Table(name = "users")')) : bad('ledger-core dev/ledger/user/User.java missing');
user && !/org\.springframework\.security/.test(user) ? ok('User imports nothing from Spring Security (the domain does not know how it is authenticated)') : user && bad('User must not import Spring Security types — the adapter in ledger-app translates');
const repo = read(mainJava('ledger-core', 'UserRepository') ?? '');
repo && /findByUsername\s*\(/.test(repo) ? ok('UserRepository.findByUsername(...) (derived query)') : bad('add ledger-core dev/ledger/user/UserRepository with Optional<User> findByUsername(String username)');

// 4. The adapter and the filter chain in ledger-app.
const uds = read(mainJava('ledger-app', 'JpaUserDetailsService') ?? '');
uds ? (/implements\s+UserDetailsService/.test(uds) ? ok('JpaUserDetailsService implements UserDetailsService') : bad('JpaUserDetailsService must implement UserDetailsService')) : bad('ledger-app dev/ledger/security/JpaUserDetailsService.java missing');
uds && /UsernameNotFoundException/.test(uds) ? ok('unknown users raise UsernameNotFoundException (Spring turns it into "bad credentials", never "no such user")') : uds && bad('throw UsernameNotFoundException for unknown usernames');
const cfg = read(mainJava('ledger-app', 'SecurityConfig') ?? '');
if (!cfg) bad('ledger-app dev/ledger/security/SecurityConfig.java missing');
else {
  /@Bean[\s\S]*?SecurityFilterChain\s+\w+\s*\(\s*HttpSecurity/.test(cfg) ? ok('a @Bean SecurityFilterChain built from HttpSecurity (defining it switches Boot\'s default chain off)') : bad('declare @Bean SecurityFilterChain securityFilterChain(HttpSecurity http)');
  !/\.and\(\)/.test(cfg) ? ok('lambda DSL only (no .and() — removed in Security 7)') : bad('remove .and() chaining: Security 7 only has the lambda DSL');
  /SessionCreationPolicy\.STATELESS/.test(cfg) ? ok('sessions STATELESS (no JSESSIONID; every request carries its own credentials)') : bad('configure sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))');
  /csrf\(\s*\w+\s*->\s*\w+\.disable\(\)\s*\)|csrf\(\s*AbstractHttpConfigurer::disable\s*\)/.test(cfg) ? ok('CSRF disabled (no cookie session → nothing for CSRF to protect)') : bad('disable CSRF with csrf(csrf -> csrf.disable()) — a stateless token API has no session cookie to forge');
  /authorizeHttpRequests\(/.test(cfg) ? ok('authorizeHttpRequests(...) rules') : bad('use authorizeHttpRequests(authorize -> ...)');
  for (const p of ['/api/bank', '/api/auth/**', '/swagger-ui/**', '/swagger-ui.html', '/v3/api-docs/**', '/openapi/**']) new RegExp(`"${p.replace(/[*.]/g, (c) => '\\' + c)}"`).test(cfg) ? ok(`permits ${p}`) : bad(`permitAll for ${p} (requestMatchers("...").permitAll())`);
  /anyRequest\(\)\.authenticated\(\)/.test(cfg) ? ok('anyRequest().authenticated() — deny by default') : bad('end the rules with anyRequest().authenticated()');
  /httpBasic\(|oauth2ResourceServer\(/.test(cfg) ? ok('an authentication entry point is configured (httpBasic in L31; the JWT resource server replaces it in L32) so anonymous requests get 401, not 403') : bad('call httpBasic(withDefaults()) — without an entry point Spring Security answers anonymous requests with 403 instead of 401');
  /PasswordEncoderFactories\.createDelegatingPasswordEncoder\(\)/.test(cfg) ? ok('PasswordEncoder = PasswordEncoderFactories.createDelegatingPasswordEncoder() (reads the {bcrypt} prefix)') : bad('expose @Bean PasswordEncoder passwordEncoder() { return PasswordEncoderFactories.createDelegatingPasswordEncoder(); }');
}

// 5. Earlier controller slices run as a user; the public bank slice stays anonymous.
const testJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}test${path.sep}`));
const code = (s) => s.replace(/(^|\s)\/\*[\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/[^\n]*/g, '$1'); // comments do not count
for (const t of ['AccountControllerTest', 'ApiErrorsTest', 'DepositControllerTest', 'TransferControllerTest', 'TransactionControllerTest']) {
  const s = code(read(testJava(t) ?? ''));
  /@WithMockUser/.test(s) ? ok(`${t} runs @WithMockUser`) : bad(`${t} needs @WithMockUser (the slice is now secured)`);
}
!/@WithMockUser/.test(code(read(testJava('BankControllerTest') ?? ''))) ? ok('BankControllerTest stays anonymous (/api/bank is public)') : bad('BankControllerTest must stay anonymous: /api/bank is in the permit list');

console.log(failures === 0 ? '\nChecked: an explicit, stateless filter chain; database users with BCrypt hashes; 401 for anonymous callers.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
