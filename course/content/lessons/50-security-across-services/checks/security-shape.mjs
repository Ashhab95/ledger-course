// Lesson 50 check (structure): authentication does not stop at the presentation service.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const yaml = (s) => s.replace(/^\s*#.*$/gm, '');

// 1. The contracts say it.
for (const [name, file] of [['notifications', 'libs/notifications-contract/openapi/notifications-api.yaml'], ['rates', 'libs/rates-contract/openapi/rates-api.yaml']]) {
  const spec = yaml(read(p(file)));
  /securitySchemes:\s*\n\s+bearerAuth:\s*\n\s+type:\s*http\s*\n\s+scheme:\s*bearer/.test(spec) ? ok(`${name} contract: securitySchemes.bearerAuth (http, bearer)`) : bad(`${file}: declare components.securitySchemes.bearerAuth { type: http, scheme: bearer, bearerFormat: JWT }`);
  /^security:\s*\n\s+-\s+bearerAuth:\s*\[\]/m.test(spec) ? ok(`${name} contract: bearerAuth required by default (top-level security)`) : bad(`${file}: add a top-level "security: [- bearerAuth: []]"`);
}
/operationId:\s*getHealth\s*\n\s+security:\s*\[\]/.test(yaml(read(p('libs/notifications-contract/openapi/notifications-api.yaml')))) ? ok('notifications contract: /health opts out (security: [])') : bad('notifications-api.yaml: GET /health should opt out with "security: []" right under its operationId');

// 2. The Spring microservice is a resource server.
const ratesPom = read(p('apps/rates-service/pom.xml')).replace(/<!--[\s\S]*?-->/g, '');
/spring-boot-starter-security-oauth2-resource-server/.test(ratesPom) ? ok('rates-service: spring-boot-starter-security-oauth2-resource-server') : bad('add spring-boot-starter-security-oauth2-resource-server to apps/rates-service/pom.xml');
const ratesMain = p('apps/rates-service/src/main');
const ratesSecurity = code(read(path.join(ratesMain, 'java/dev/rates/RatesSecurityConfig.java')));
if (!ratesSecurity) bad('apps/rates-service/src/main/java/dev/rates/RatesSecurityConfig.java missing');
else {
  /NimbusJwtDecoder\s*\.withSecretKey\(/.test(ratesSecurity) && /MacAlgorithm\.HS256/.test(ratesSecurity) ? ok('JwtDecoder: NimbusJwtDecoder.withSecretKey(...).macAlgorithm(HS256) — the lesson-32 construction, in a second service') : bad('build the JwtDecoder with NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256)');
  /createDefaultWithIssuer\(\s*"ledger"\s*\)|JwtIssuerValidator\(\s*"ledger"\s*\)/.test(ratesSecurity) ? ok('…and only tokens issued by "ledger" are accepted') : bad('validate the issuer: decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer("ledger"))');
  /oauth2ResourceServer\(/.test(ratesSecurity) && !/anyRequest\(\)\.permitAll\(\)/.test(ratesSecurity) ? ok('every request must be authenticated (oauth2ResourceServer, no permitAll catch-all)') : bad('RatesSecurityConfig: .oauth2ResourceServer(jwt) and no anyRequest().permitAll()');
  /hasAnyRole\(|hasRole\(|hasAuthority\(|hasAnyAuthority\(/.test(ratesSecurity) && /setAuthoritiesClaimName\(\s*"roles"\s*\)/.test(ratesSecurity) ? ok('authorization from the token\'s roles claim') : bad('authorize by the token\'s claims: read "roles" (JwtGrantedAuthoritiesConverter) and require a role');
  !/import\s+dev\.ledger\./.test(ratesSecurity) ? ok('no code shared with ledger-api (its own copy of the configuration)') : bad('rates-service must not import dev.ledger.* — copy the configuration, do not share code');
}
/jwt-secret:/.test(read(path.join(ratesMain, 'resources/application.yaml'))) ? ok('rates-service: the signing secret comes from configuration (rates.security.jwt-secret)') : bad('configure rates.security.jwt-secret in the service\'s application.yaml');

// 3. The Node microservice verifies the token by hand.
const auth = code(read(p('apps/notifications/src/middleware/auth.ts')));
if (!auth) bad('apps/notifications/src/middleware/auth.ts missing');
else {
  /from\s+['"]node:crypto['"]/.test(auth) && /createHmac\(\s*['"]sha256['"]/.test(auth) ? ok('HS256 verified with node:crypto createHmac("sha256", secret)') : bad('verify the signature with createHmac(\'sha256\', secret) from node:crypto');
  /timingSafeEqual\(/.test(auth) ? ok('signatures compared with timingSafeEqual (constant time)') : bad('compare signatures with crypto.timingSafeEqual, not ===');
  /['"]HS256['"]/.test(auth) ? ok('the algorithm is fixed to HS256 (the token does not get to choose)') : bad('reject any token whose header alg is not HS256');
  /\bexp\b/.test(auth) && /Date\.now\(\)/.test(auth) ? ok('expiry checked') : bad('reject expired tokens (payload.exp is in seconds)');
  /['"]ledger['"]/.test(auth) ? ok('issuer checked') : bad('accept only tokens whose iss is "ledger"');
  /401/.test(auth) && /WWW-Authenticate/.test(auth) && /application\/problem\+json/.test(auth) ? ok('rejections are 401 problem documents with a WWW-Authenticate challenge') : bad('answer 401 with WWW-Authenticate: Bearer and an application/problem+json body');
  /JWT_SECRET/.test(auth) ? ok('the secret comes from the JWT_SECRET environment variable') : bad('read the secret from process.env.JWT_SECRET');
}
const pkg = read(p('package.json'));
!/"jsonwebtoken"|"jose"|"passport/.test(pkg) ? ok('no JWT library was added to package.json') : bad('do not add a JWT library — node:crypto is enough for HS256 verification');
const appTs = code(read(p('apps/notifications/src/app.ts')));
const iAuth = appTs.search(/app\.use\(\s*requireUser\(/); const iHealth = appTs.search(/['"]\/health['"]/); const iRoutes = appTs.search(/app\.use\(\s*['"]\/notifications['"]/);
iAuth >= 0 && iHealth >= 0 && iHealth < iAuth && iAuth < iRoutes ? ok('app.ts: /health, THEN app.use(requireUser()), THEN the routers — middleware order is the access rule') : bad('register app.use(requireUser()) after the /health route and before the /notifications and /statements routers');

// 4. The presentation service relays the caller's token and decides ownership.
const app = p('apps/ledger-api/ledger-app/src/main/java/dev/ledger');
const clientCfg = code(read(path.join(app, 'notifications/NotificationsClientConfig.java')));
/JwtAuthenticationToken/.test(clientCfg) && /setBearerAuth\(|AUTHORIZATION/.test(clientCfg) && (clientCfg.match(/requestInterceptor\(/g) ?? []).length >= 2 ? ok('the shared RestClient has a second interceptor that relays the caller\'s JWT (next to the correlation-id one)') : bad('add a RestClient request interceptor that copies the current JwtAuthenticationToken\'s token into Authorization: Bearer');
const overview = code(read(path.join(app, 'overview/AccountOverviewService.java')));
/SecurityContextHolder\.setContext\(|DelegatingSecurityContext/.test(overview) ? ok('the overview carries the security context onto its worker threads') : bad('AccountOverviewService: the calls run on executor threads — carry the SecurityContext along (as the request id is)');
const security = read(path.join(app, 'security/SecurityConfig.java')).replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '');
!/"\/notify\/\*\*"\s*\)\s*\.permitAll\(\)/.test(security) ? ok('/notify/** is no longer permitAll') : bad('remove the permitAll rule for /notify/** from SecurityConfig');
const gateway = code(read(path.join(app, 'notifications/NotifyGatewayController.java')));
/getAccount\(/.test(gateway) ? ok('the gateway checks that the account belongs to the caller before forwarding') : bad('NotifyGatewayController: check ownership (AccountService.getAccount(id, username)) before passing a request on');

// 5. The browser sends its token with the statement download.
const panel = code(read(p('libs/web/feature-accounts/src/lib/notifications-panel.ts')));
/StatementsService/.test(panel) && /getStatement\(/.test(panel) && /preventDefault\(\)/.test(panel) ? ok('NotificationsPanel downloads the statement with the generated StatementsService (HttpClient → the token interceptor runs)') : bad('the statement link must be fetched through HttpClient (generated StatementsService.getStatement) — a plain link sends no Authorization header');

console.log(failures === 0 ? '\nChecked: one login, one token, verified three times.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
