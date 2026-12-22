// Lesson 51 check (structure): the composition — one presentation operation with its own models, composed from two generated clients.
// Run after generate-sources in apps/ledger-api (ledger-contract) — the check command does it.
// Global across later lessons (47 adds security to the contracts, 48 a field).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const xml = (f) => read(f).replace(/<!--[\s\S]*?-->/g, '');
const java = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };
const walk = (dir, test, out = []) => { if (!existsSync(dir)) return out; for (const e of readdirSync(dir)) { const f = path.join(dir, e); if (statSync(f).isDirectory()) { if (!['node_modules', 'target', 'dist', 'generated'].includes(e)) walk(f, test, out); } else if (test(f)) out.push(f); } return out; };
const find = (dir, name, out = []) => { if (!existsSync(dir)) return out; for (const e of readdirSync(dir)) { const f = path.join(dir, e); if (statSync(f).isDirectory()) find(f, name, out); else if (e === name) out.push(f); } return out; };

const contracts = { presentation: 'libs/api-contract/openapi/ledger-api.yaml', notifications: 'libs/notifications-contract/openapi/notifications-api.yaml', rates: 'libs/rates-contract/openapi/rates-api.yaml' };
const spec = Object.fromEntries(Object.entries(contracts).map(([k, f]) => [k, read(p(f))]));
const gen = p('apps/ledger-api/ledger-contract/target/generated-sources');
const appMain = p('apps/ledger-api/ledger-app/src/main/java/dev/ledger');
const mainFiles = walk(appMain, (f) => f.endsWith('.java')).map((f) => ({ f: path.relative(appMain, f), s: java(read(f)) }));
/operationId:\s*getAccountOverview\b/.test(spec.presentation) ? ok('presentation contract: operation getAccountOverview') : bad('ledger-api.yaml needs GET /api/accounts/{id}/overview with operationId: getAccountOverview');
for (const schema of ['AccountOverview', 'ConvertedBalance', 'ActivityItem']) new RegExp(`^\\s{4}${schema}:\\s*$`, 'm').test(spec.presentation) ? ok(`presentation model ${schema}`) : bad(`ledger-api.yaml: schema ${schema} missing`);
!/^\s{4}(RateTable|Rate|Notification|NewNotification):\s*$/m.test(spec.presentation) ? ok('the presentation contract does not copy a downstream model (RateTable, Rate, Notification)') : bad('ledger-api.yaml must not declare RateTable/Rate/Notification — the presentation contract has its OWN models');
/unavailable:/.test(spec.presentation) && /convertedBalances:/.test(spec.presentation) && !/required:\s*\[[^\]]*convertedBalances/.test(spec.presentation) ? ok('partial failure is in the contract: `unavailable` is listed, `convertedBalances`/`recentActivity` are optional') : bad('AccountOverview: add `unavailable` and keep convertedBalances/recentActivity OUT of `required`');
find(gen, 'OverviewApi.java').length > 0 ? ok('generated from the presentation contract: OverviewApi') : bad('OverviewApi.java was not generated — is the overview operation tagged Overview in ledger-api.yaml?');
const controllers = mainFiles.filter(({ f }) => /Controller\.java$/.test(f));
const leaking = controllers.filter(({ s }) => /import\s+dev\.ledger\.(rates|notifications)\.model\./.test(s)).map(({ f }) => f);
leaking.length === 0 ? ok('no controller imports a downstream model (dev.ledger.rates.model / dev.ledger.notifications.model)') : bad(`controllers must speak presentation models only; these import downstream models: ${leaking.join(', ')}`);
const both = mainFiles.filter(({ s }) => /import\s+dev\.ledger\.rates\.model\./.test(s) && /import\s+dev\.ledger\.api\.model\./.test(s)).map(({ f }) => f);
both.length >= 1 && both.length <= 2 ? ok(`the seam between downstream and presentation models is ${both.join(' and ')}`) : bad(`keep the downstream → presentation mapping in one or two classes (found ${both.length}: ${both.join(', ')})`);
/implements\s+OverviewApi\b/.test(mainFiles.map(({ s }) => s).join('\n')) ? ok('a controller implements the generated OverviewApi') : bad('implement the generated OverviewApi in a controller');
// 4. The browser knows one contract.
const overviewTs = read(p('libs/web/feature-accounts/src/lib/account-overview.ts'));
/import\s+\{[^}]*\bOverviewService\b[^}]*\}\s+from\s+['"]@ledger\/api-client['"]/.test(overviewTs) && /getAccountOverview\(/.test(overviewTs) ? ok('AccountOverview (Angular) calls the generated OverviewService.getAccountOverview') : bad('libs/web/feature-accounts/src/lib/account-overview.ts must use OverviewService from @ledger/api-client');
!existsSync(p('libs/rates-client')) ? ok('there is no Angular client for the rates contract: the browser never calls that service') : bad('delete libs/rates-client — the browser reaches rates only through the presentation API');
const webTs = walk(p('libs/web'), (f) => /\.(ts|html)$/.test(f) && !/\.spec\.ts$/.test(f)).concat(walk(p('apps/ledger-web/src'), (f) => /\.(ts|html)$/.test(f) && !/\.spec\.ts$/.test(f))).map(read).join('\n');
!/8081|rates-api|\/rates\b/.test(webTs) ? ok('no web source mentions the rates service, its port or its paths') : bad('the web code must not reference the rates service (port 8081, /rates)');
/<ledger-account-overview\b/.test(read(p('libs/web/feature-accounts/src/lib/account-detail-page.html'))) ? ok('the account page shows the overview') : bad('render <ledger-account-overview [accountId]="account.id" /> on the account detail page');
// The composition's settings and the fourth e2e process.
/default-property-inclusion:\s*non_null/.test(read(p('apps/ledger-api/ledger-app/src/main/resources/application.yaml'))) ? ok('application.yaml: spring.jackson.default-property-inclusion: non_null (an optional part that is missing is ABSENT, not null)') : bad('set spring.jackson.default-property-inclusion: non_null — the contract says optional, not nullable');
const overviewSvc = mainFiles.find(({ f }) => /AccountOverviewService\.java$/.test(f))?.s ?? '';
/CompletableFuture|supplyAsync|submit\(/.test(overviewSvc) ? ok('AccountOverviewService asks the two services at the same time') : bad('AccountOverviewService: call rates and notifications in parallel (CompletableFuture.supplyAsync on the application task executor)');
/MDC\./.test(overviewSvc) ? ok('…and carries the request id (MDC) onto the worker threads') : bad('AccountOverviewService: the MDC is per thread — copy the request id onto the threads that make the downstream calls');
/18081/.test(read(p('apps/ledger-web-e2e/playwright.config.mts'))) && /rates-service/.test(read(p('apps/ledger-web-e2e/playwright.config.mts'))) ? ok('the e2e suite starts a fourth process: rates-service on 18081') : bad('apps/ledger-web-e2e/playwright.config.mts: add a webServer entry for apps/rates-service on port 18081 and pass --ledger.rates.base-url to ledger-api');

console.log(failures === 0 ? '\nChecked: one composed answer, in the presentation contract\'s own models; the browser knows one contract.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
