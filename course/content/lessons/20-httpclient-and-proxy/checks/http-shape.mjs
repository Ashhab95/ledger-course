// Lesson 20 check: HttpClient is provided and used the Angular 22 way, and the dev proxy is real config, not prose.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { webLayout } from '../../../../../scripts/lib/web-layout.mjs';

const webDir = process.argv[2];
const app = path.join(webDir, 'src', 'app');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
// Lesson 36+: files move from apps/ledger-web/src/app into libs/web/* — `read`/`exists` find them in either place.
const layout = webLayout(webDir);
const { read, exists } = layout;

// Lesson 29 onwards: the adapters delegate to the GENERATED client (libs/api-client) instead of calling HttpClient themselves.
const clientMode = existsSync(path.join(webDir, '..', '..', 'libs', 'api-client', 'project.json'));
if (clientMode) console.log('  ℹ client mode (lesson 29+): AccountsApi/TransfersApi are adapters over the generated services');

// 1. The adapter service.
const api = read(path.join(app, 'accounts', 'accounts-api.ts'));
if (!api) bad('accounts/accounts-api.ts is missing');
else {
  /export\s+class\s+AccountsApi\b/.test(api) ? ok('class AccountsApi') : bad('name the class AccountsApi');
  /@Injectable\(\s*\{\s*providedIn:\s*['"]root['"]\s*\}\s*\)/.test(api) ? ok('AccountsApi is providedIn: \'root\'') : bad('decorate AccountsApi with @Injectable({ providedIn: \'root\' })');
  if (clientMode) (/from '@ledger\/api-client'/.test(api) && /inject\(\s*AccountsService\s*\)/.test(api)) ? ok('AccountsApi injects the generated AccountsService (which wraps HttpClient)') : bad('AccountsApi should inject the generated AccountsService from @ledger/api-client');
  else /inject\(\s*HttpClient\s*\)/.test(api) ? ok('HttpClient obtained with inject(HttpClient)') : bad('get the client with `private readonly http = inject(HttpClient);`');
  for (const m of ['list', 'get', 'open']) new RegExp(`\\b${m}\\s*\\(`).test(api) ? ok(`has ${m}()`) : bad(`add a ${m}() method`);
  /Observable<\s*Account\[\]\s*>/.test(api) ? ok('list() is typed Observable<Account[]>') : bad('annotate list(): Observable<Account[]> (and use http.get<Account[]>)');
  if (clientMode) ok('URLs come from the contract via the generated service (base path provided as \'\' → relative)');
  else /['"`]\/api\/accounts/.test(api) ? ok('requests go to /api/accounts (relative URL → the dev proxy forwards it)') : bad('use the relative path /api/accounts, not http://localhost:8080/… (the proxy handles the host)');
  !/['"`]https?:\/\/localhost:8080/.test(api) ? ok('no hard-coded host in the service') : bad('remove localhost:8080 from the service — that is what proxy.conf.json is for');
}
/export\s+interface\s+OpenAccountRequest\b/.test(read(path.join(app, 'accounts', 'account.ts'))) ? ok('account.ts exports OpenAccountRequest') : bad('add `export interface OpenAccountRequest { ownerName: string; openingBalance: string }` to accounts/account.ts');

// 2. The provider.
const config = read(path.join(app, 'app.config.ts'));
/provideHttpClient\(/.test(config) ? ok('app.config.ts provides HttpClient') : bad('add provideHttpClient(…) to the providers in app.config.ts');
/withFetch\(/.test(config) ? bad('drop withFetch(): it is deprecated since fetch became the default HttpClient backend — plain provideHttpClient() is enough') : ok('…with the default fetch backend (no deprecated withFetch())');

// 3. The page loads from the API.
const page = read(path.join(app, 'accounts', 'accounts-page.ts'));
/inject\(\s*AccountsApi\s*\)/.test(page) ? ok('AccountsPage injects AccountsApi') : bad('AccountsPage should inject(AccountsApi)');
/\.list\(\)/.test(page) ? ok('AccountsPage calls api.list()') : bad('call this.api.list() when the page starts and push the result into the store');

// 4. The dev proxy, wired into the serve target.
const proxyPath = path.join(webDir, 'proxy.conf.json');
if (!existsSync(proxyPath)) bad('apps/ledger-web/proxy.conf.json is missing');
else {
  try {
    const proxy = JSON.parse(readFileSync(proxyPath, 'utf8'));
    const apiRule = proxy['/api'];
    apiRule ? ok('proxy.conf.json has a "/api" rule') : bad('proxy.conf.json needs a "/api" key');
    apiRule?.target === 'http://localhost:8080' ? ok('…targeting http://localhost:8080 (Spring Boot)') : bad(`"/api".target should be "http://localhost:8080", got ${JSON.stringify(apiRule?.target)}`);
    apiRule?.secure === false ? ok('…with secure: false') : bad('set "secure": false on the /api rule (plain http target)');
  } catch (e) {
    bad(`proxy.conf.json is not valid JSON: ${e.message}`);
  }
}
const projectPath = path.join(webDir, 'project.json');
try {
  const project = JSON.parse(readFileSync(projectPath, 'utf8'));
  const serve = project.targets?.serve ?? {};
  const candidates = [serve.options?.proxyConfig, ...Object.values(serve.configurations ?? {}).map((c) => c?.proxyConfig)].filter(Boolean);
  candidates.length > 0 ? ok(`serve target references proxyConfig (${candidates.join(', ')})`) : bad('project.json: add "proxyConfig": "apps/ledger-web/proxy.conf.json" to targets.serve.options (or its development configuration)');
  /* lesson 44 adds an e2e serve configuration with its own proxy file: every referenced file must exist, and the dev one stays proxy.conf.json */ candidates.some((c) => /(^|\/)proxy\.conf\.json$/.test(c)) && candidates.every((c) => /\.json$/.test(c) && existsSync(path.join(webDir, '..', '..', c))) ? ok('proxyConfig path resolves from the workspace root') : bad('proxyConfig must be workspace-relative: apps/ledger-web/proxy.conf.json');
  serve.executor === '@angular/build:dev-server' ? ok('serve executor is @angular/build:dev-server (accepts proxyConfig)') : bad(`serve executor should stay @angular/build:dev-server, got ${serve.executor}`);
} catch (e) {
  bad(`project.json unreadable: ${e.message}`);
}

console.log(failures === 0 ? '\nChecked: HttpClient is provided with fetch, the API adapter is typed, and /api is proxied to :8080 in development.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
