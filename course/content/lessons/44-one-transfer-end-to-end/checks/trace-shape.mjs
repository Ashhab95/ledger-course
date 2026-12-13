// Lesson 44 check: one correlation id travels browser → Spring → Express and is visible in every tier.
// Global across lesson states (later lessons add e2e and packaging).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// 1. Angular: the interceptor exists, is exported, and is in the chain.
const interceptor = noComments(read(p('libs/web/data-access/src/lib/correlation-interceptor.ts')));
if (!interceptor) bad('libs/web/data-access/src/lib/correlation-interceptor.ts missing');
else {
  /export\s+const\s+correlationInterceptor\s*:\s*HttpInterceptorFn/.test(interceptor) ? ok('correlationInterceptor is a functional HttpInterceptorFn') : bad('export const correlationInterceptor: HttpInterceptorFn = (req, next) => …');
  /X-Request-Id/.test(interceptor) && /\.clone\(/.test(interceptor) ? ok('sets X-Request-Id on a clone of the request') : bad('clone the request and set the X-Request-Id header');
  /randomUUID\(\)/.test(interceptor) ? ok('the id is crypto.randomUUID()') : bad('generate the id with crypto.randomUUID()');
}
/correlation-interceptor/.test(read(p('libs/web/data-access/src/index.ts'))) ? ok('exported from @ledger/web/data-access') : bad("export * from './lib/correlation-interceptor' in libs/web/data-access/src/index.ts");
const config = noComments(read(p('apps/ledger-web/src/app/app.config.ts')));
/withInterceptors\(\s*\[[^\]]*\bcorrelationInterceptor\b[^\]]*\]/.test(config) && /withInterceptors\(\s*\[[^\]]*\bauthInterceptor\b[^\]]*\]/.test(config) ? ok('app.config.ts: withInterceptors([correlationInterceptor, authInterceptor])') : bad('register correlationInterceptor next to authInterceptor in withInterceptors([...])');

// 2. Spring: filter in, MDC, header out; interceptor on the outgoing client; the log pattern.
const app = p('apps/ledger-api/ledger-app/src/main');
const filter = noComments(read(path.join(app, 'java/dev/ledger/web/CorrelationIdFilter.java')));
if (!filter) bad('ledger-app/src/main/java/dev/ledger/web/CorrelationIdFilter.java missing');
else {
  /extends\s+OncePerRequestFilter|implements\s+Filter/.test(filter) ? ok('CorrelationIdFilter is a servlet filter') : bad('CorrelationIdFilter should extend OncePerRequestFilter');
  /@Component/.test(filter) ? ok('registered as a bean (@Component)') : bad('annotate the filter with @Component so Boot registers it');
  /@Order\(\s*Ordered\.HIGHEST_PRECEDENCE/.test(filter) ? ok('@Order(Ordered.HIGHEST_PRECEDENCE): in front of the security filter chain') : bad('add @Order(Ordered.HIGHEST_PRECEDENCE) — otherwise 401 responses from Spring Security carry no id');
  /MDC\.put\(/.test(filter) && /MDC\.(remove|clear)\(/.test(filter) && /finally/.test(filter) ? ok('MDC.put before the chain, MDC.remove in finally (threads are reused)') : bad('put the id in the MDC before chain.doFilter and remove it in a finally block');
  /setHeader\(|addHeader\(/.test(filter) ? ok('echoes the id on the response') : bad('set the X-Request-Id response header');
}
const clientConfig = noComments(read(path.join(app, 'java/dev/ledger/notifications/NotificationsClientConfig.java')));
/requestInterceptor\(/.test(clientConfig) && /MDC\.get\(/.test(clientConfig) ? ok('the notifications RestClient has a request interceptor that reads the id from the MDC') : bad('add builder.requestInterceptor(...) in NotificationsClientConfig that copies MDC.get("requestId") into X-Request-Id');
const yaml = read(path.join(app, 'resources/application.yaml'));
const logback = read(path.join(app, 'resources/logback-spring.xml'));
/%X\{requestId/.test(yaml) || /%X\{requestId/.test(logback) ? ok('the log pattern prints %X{requestId}') : bad('make the id visible in the log: logging.pattern.correlation: "[%X{requestId:-}] " in application.yaml (or a logback-spring.xml pattern)');

// 3. Express: the middleware, registered before everything else.
const mw = noComments(read(p('apps/notifications/src/middleware/correlation.ts')));
if (!mw) bad('apps/notifications/src/middleware/correlation.ts missing');
else {
  /X-Request-Id/i.test(mw) && /randomUUID\(\)/.test(mw) && /next\(\)/.test(mw) ? ok('correlation middleware: read or generate, then next()') : bad('the middleware must read X-Request-Id (or randomUUID()) and call next()');
  /res\.(set|setHeader|header)\(/.test(mw) ? ok('echoes the id on the response') : bad('set the X-Request-Id response header in the middleware');
}
const appTs = noComments(read(p('apps/notifications/src/app.ts')));
const iCorr = appTs.search(/app\.use\(\s*correlation\b/); const iJson = appTs.search(/app\.use\(\s*express\.json\(\)/);
iCorr >= 0 && iJson >= 0 && iCorr < iJson ? ok('app.use(correlation) comes before express.json() and the routes') : bad('register app.use(correlation) FIRST in createApp(), before express.json() — middleware order is the pipeline');

// 4. Both contracts document the header.
for (const [name, file] of [['Ledger', 'libs/api-contract/openapi/ledger-api.yaml'], ['notifications', 'libs/notifications-contract/openapi/notifications-api.yaml']]) {
  const spec = read(p(file));
  /^\s{2}headers:\s*\n\s{4}\w+:/m.test(spec) && /X-Request-Id:\s*\n\s+\$ref:\s*['"]#\/components\/headers\//.test(spec) ? ok(`${name} contract: X-Request-Id declared as a reusable response header (components.headers) and referenced by an operation`) : bad(`${name} contract (${file}): declare the header under components.headers and reference it from the response of the transfer/notification operation`);
  !/-\s*name:\s*X-Request-Id/.test(spec) ? ok(`${name} contract: not declared as a per-operation request parameter (generated signatures stay unchanged)`) : bad(`${name} contract: do not declare X-Request-Id as a request parameter — every generated method would grow an argument`);
}
console.log(failures === 0 ? '\nChecked: one id, three tiers, visible in headers and logs.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
