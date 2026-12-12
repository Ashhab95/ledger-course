// Lesson 29 check: the login endpoint is in the CONTRACT first; tokens are minted and verified with Spring Security's own Nimbus support.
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

// 1. Contract first.
const spec = yaml.load(read(path.join(repoDir, 'libs/api-contract/openapi/ledger-api.yaml')));
const login = spec.paths?.['/api/auth/login']?.post;
login ? ok('POST /api/auth/login is in the contract') : bad('add POST /api/auth/login to libs/api-contract/openapi/ledger-api.yaml');
login?.operationId === 'login' ? ok('operationId login (→ AuthApi.login / AuthService.login)') : bad('operationId must be "login"');
JSON.stringify(login?.tags) === '["Auth"]' ? ok('tagged Auth (→ AuthApi interface, AuthService client)') : bad('the operation needs tags: [Auth] — exactly one tag');
(spec.tags ?? []).some((t) => t.name === 'Auth') ? ok('Auth tag declared at the top') : bad('declare the Auth tag in the top-level tags list');
const lr = spec.components?.schemas?.LoginRequest; lr?.required?.includes('username') && lr?.required?.includes('password') && lr.properties?.username && lr.properties?.password ? ok('LoginRequest { username, password } both required') : bad('add schema LoginRequest with required username and password');
const tr = spec.components?.schemas?.TokenResponse; tr?.properties?.accessToken && tr?.properties?.expiresAt?.format === 'date-time' && (tr.required ?? []).includes('accessToken') ? ok('TokenResponse { accessToken, expiresAt: date-time }') : bad('add schema TokenResponse { accessToken: string (required), expiresAt: string date-time }');
const r401 = login?.responses?.['401']; const resolve401 = r401?.$ref ? r401.$ref.split('/').slice(1).reduce((o, k) => o?.[k], spec) : r401;
/ProblemDetail$/.test(resolve401?.content?.['application/problem+json']?.schema?.$ref ?? '') ? ok('401 is an application/problem+json ProblemDetail') : bad('login must declare a 401 response referencing ProblemDetail (add components.responses.Unauthorized)');
const scheme = spec.components?.securitySchemes?.bearerAuth;
scheme?.type === 'http' && scheme?.scheme === 'bearer' && /jwt/i.test(scheme?.bearerFormat ?? '') ? ok('securitySchemes.bearerAuth: http / bearer / JWT') : bad('add components.securitySchemes.bearerAuth { type: http, scheme: bearer, bearerFormat: JWT }');
JSON.stringify(spec.security ?? []).includes('bearerAuth') ? ok('bearerAuth applied globally (top-level security:)') : bad('add top-level security: [{ bearerAuth: [] }] so every operation is protected by default');
Array.isArray(login?.security) && login.security.length === 0 ? ok('login overrides with security: [] (you cannot be logged in before you log in)') : bad('login needs `security: []` to opt out of the global requirement');
Array.isArray(spec.paths?.['/api/bank']?.get?.security) && spec.paths['/api/bank'].get.security.length === 0 ? ok('GET /api/bank overrides with security: [] (public)') : bad('GET /api/bank needs `security: []` — it is in the permit list');

// 2. Dependencies and properties.
const app = read(path.join(apiDir, 'ledger-app/pom.xml'));
/<artifactId>spring-boot-starter-security-oauth2-resource-server<\/artifactId>/.test(app) ? ok('spring-boot-starter-security-oauth2-resource-server (BearerTokenAuthenticationFilter, JwtDecoder support, Nimbus)') : bad('add org.springframework.boot:spring-boot-starter-security-oauth2-resource-server to ledger-app');
const appYaml = read(path.join(apiDir, 'ledger-app/src/main/resources/application.yaml'));
const secret = appYaml.match(/jwt-secret:\s*["']?([^"'\n#]+)/);
secret && Buffer.byteLength(secret[1].trim()) >= 32 ? ok(`ledger.security.jwt-secret set (${Buffer.byteLength(secret[1].trim())} bytes ≥ 32: HS256 needs a 256-bit key)`) : bad('set ledger.security.jwt-secret in application.yaml with at least 32 bytes (HS256 = HMAC-SHA-256 needs a 256-bit key)');
/token-ttl:\s*PT/.test(appYaml) ? ok('ledger.security.token-ttl is an ISO-8601 duration (PT1H)') : bad('set ledger.security.token-ttl: PT1H');
/prod|production|inject|environment|LEDGER_SECURITY_JWT_SECRET/i.test(appYaml) ? ok('the secret carries a comment that production must inject its own') : bad('add a comment next to jwt-secret: this is a DEV value; production injects LEDGER_SECURITY_JWT_SECRET');
const props = read(mainJava('LedgerProperties') ?? '');
/jwtSecret/.test(props) && /tokenTtl/.test(props) && /Duration/.test(props) ? ok('LedgerProperties binds security.jwtSecret and security.tokenTtl (Duration)') : bad('add a nested Security record (String jwtSecret, Duration tokenTtl) to LedgerProperties');

// 3. The Java pieces.
const jwt = read(mainJava('JwtConfig') ?? '');
jwt ? ok('JwtConfig present') : bad('ledger-app dev/ledger/security/JwtConfig.java missing');
/NimbusJwtEncoder\.withSecretKey\(/.test(jwt) ? ok('JwtEncoder = NimbusJwtEncoder.withSecretKey(key).build() (Security 7.0+, HS256 by default)') : bad('build the encoder with NimbusJwtEncoder.withSecretKey(secretKey).build()');
/NimbusJwtDecoder\.withSecretKey\(/.test(jwt) ? ok('JwtDecoder = NimbusJwtDecoder.withSecretKey(key)…build()') : bad('build the decoder with NimbusJwtDecoder.withSecretKey(secretKey).build()');
/new SecretKeySpec\(/.test(jwt) && /HmacSHA256/.test(jwt) ? ok('the SecretKey is a SecretKeySpec(bytes, "HmacSHA256")') : bad('turn the configured secret into a key: new SecretKeySpec(secret.getBytes(UTF_8), "HmacSHA256")');
const ts = read(mainJava('TokenService') ?? '');
ts ? ok('TokenService present') : bad('ledger-app dev/ledger/security/TokenService.java missing');
/JwtClaimsSet\.builder\(\)/.test(ts) && /\.issuer\(\s*"ledger"\s*\)/.test(ts) && /\.subject\(/.test(ts) && /\.expiresAt\(/.test(ts) && /\.claim\(\s*"roles"/.test(ts) ? ok('claims: issuer "ledger", subject, issuedAt/expiresAt, roles') : bad('build JwtClaimsSet.builder().issuer("ledger").subject(username).issuedAt(now).expiresAt(now + ttl).claim("roles", …)');
/Clock/.test(ts) ? ok('TokenService takes time from the Clock bean (testable expiry)') : bad('inject the Clock bean for issuedAt/expiresAt');
/JwtEncoderParameters\.from\(/.test(ts) ? ok('encoder.encode(JwtEncoderParameters.from(claims))') : bad('encode with jwtEncoder.encode(JwtEncoderParameters.from(claims)).getTokenValue()');
const ac = read(mainJava('AuthController') ?? '');
ac ? ok('AuthController present') : bad('ledger-app dev/ledger/security/AuthController.java missing');
/implements\s+AuthApi/.test(ac) ? ok('AuthController implements the generated AuthApi') : bad('AuthController must implement dev.ledger.api.AuthApi');
/AuthenticationManager/.test(ac) && /UsernamePasswordAuthenticationToken/.test(ac) ? ok('login authenticates through the AuthenticationManager with a UsernamePasswordAuthenticationToken') : bad('call authenticationManager.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(username, password))');
const cfg = code(read(mainJava('SecurityConfig') ?? ''));
/oauth2ResourceServer\(\s*\w+\s*->\s*\w+\.jwt\(/.test(cfg) ? ok('oauth2ResourceServer(oauth2 -> oauth2.jwt(...)) — bearer tokens are the credential now') : bad('replace httpBasic with .oauth2ResourceServer(oauth2 -> oauth2.jwt(withDefaults()))');
!/httpBasic\(/.test(cfg) ? ok('httpBasic removed (one authentication mechanism)') : bad('remove httpBasic(...) — the resource server is the entry point now (its challenge is WWW-Authenticate: Bearer)');
/AuthenticationConfiguration/.test(cfg) && /AuthenticationManager/.test(cfg) ? ok('AuthenticationManager exposed as a bean from AuthenticationConfiguration') : bad('expose @Bean AuthenticationManager authenticationManager(AuthenticationConfiguration config) { return config.getAuthenticationManager(); }');
const handler = read(mainJava('ApiExceptionHandler') ?? '');
/AuthenticationException/.test(handler) || /AuthenticationException/.test(ac) ? ok('bad credentials become a 401 ProblemDetail (AuthenticationException handled)') : bad('map AuthenticationException to a 401 ProblemDetail (ApiExceptionHandler) so login failures are problem+json like every other error');

console.log(failures === 0 ? '\nChecked: contract-first login, HS256 tokens minted and verified by Spring Security itself.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
