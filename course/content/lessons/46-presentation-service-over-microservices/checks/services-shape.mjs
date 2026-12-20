// Lesson 46 check (structure): a presentation service composing two microservices, each behind its own contract.
// Run after generate-sources in apps/ledger-api (ledger-contract) and apps/rates-service (the check command does both).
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

// 1. Three contracts, each a self-contained file.
const contracts = { presentation: 'libs/api-contract/openapi/ledger-api.yaml', notifications: 'libs/notifications-contract/openapi/notifications-api.yaml', rates: 'libs/rates-contract/openapi/rates-api.yaml' };
const spec = Object.fromEntries(Object.entries(contracts).map(([k, f]) => [k, read(p(f))]));
for (const [name, f] of Object.entries(contracts)) spec[name] ? ok(`${name} contract: ${f}`) : bad(`${f} missing`);
/operationId:\s*getRates\b/.test(spec.rates) && /^\s{4}RateTable:\s*$/m.test(spec.rates) ? ok('rates contract: operation getRates, schema RateTable') : bad('rates-api.yaml needs GET /rates (operationId: getRates) answering a RateTable');
Object.values(spec).every((s) => !/\$ref:\s*['"]?[^#'"\s]/.test(s)) ? ok('no contract $refs another file: each service owns a complete document') : bad('a contract must not $ref another contract\'s file — that would couple the services through a shared file');
/operationId:\s*getAccountOverview\b/.test(spec.presentation) ? ok('presentation contract: operation getAccountOverview') : bad('ledger-api.yaml needs GET /api/accounts/{id}/overview with operationId: getAccountOverview');
for (const schema of ['AccountOverview', 'ConvertedBalance', 'ActivityItem']) new RegExp(`^\\s{4}${schema}:\\s*$`, 'm').test(spec.presentation) ? ok(`presentation model ${schema}`) : bad(`ledger-api.yaml: schema ${schema} missing`);
!/^\s{4}(RateTable|Rate|Notification|NewNotification):\s*$/m.test(spec.presentation) ? ok('the presentation contract does not copy a downstream model (RateTable, Rate, Notification)') : bad('ledger-api.yaml must not declare RateTable/Rate/Notification — the presentation contract has its OWN models');
/unavailable:/.test(spec.presentation) && /convertedBalances:/.test(spec.presentation) && !/required:\s*\[[^\]]*convertedBalances/.test(spec.presentation) ? ok('partial failure is in the contract: `unavailable` is listed, `convertedBalances`/`recentActivity` are optional') : bad('AccountOverview: add `unavailable` and keep convertedBalances/recentActivity OUT of `required`');

// 2. The rates service: its own Maven project, a generated server, no Ledger code.
const ratesPom = xml(p('apps/rates-service/pom.xml'));
if (!ratesPom) bad('apps/rates-service/pom.xml missing');
else {
  /<parent>[\s\S]*<artifactId>ledger-parent<\/artifactId>[\s\S]*<relativePath\s*\/>[\s\S]*<\/parent>/.test(ratesPom) ? ok('rates-service inherits the platform parent by coordinates (lesson 45)') : bad('rates-service should inherit dev.ledger-platform:ledger-parent with an empty <relativePath/>');
  /<generatorName>spring<\/generatorName>/.test(ratesPom) && /rates-api\.yaml/.test(ratesPom) && /<interfaceOnly>true<\/interfaceOnly>/.test(ratesPom) ? ok('it generates SERVER interfaces from rates-api.yaml (generator spring, interfaceOnly)') : bad('rates-service must run the openapi generator (spring, interfaceOnly) on libs/rates-contract/openapi/rates-api.yaml');
  !/<groupId>dev\.ledger<\/groupId>/.test(ratesPom.replace(/<parent>[\s\S]*?<\/parent>/, '')) ? ok('no dependency on any dev.ledger module: the services share a contract, not code') : bad('rates-service must not depend on a dev.ledger artifact');
  !/<module>/.test(ratesPom) && !new RegExp('<module>[^<]*rates-service').test(xml(p('apps/ledger-api/pom.xml'))) ? ok('not a module of the ledger-api reactor: built and started on its own') : bad('rates-service must not be a <module> of apps/ledger-api');
  existsSync(p('apps/rates-service/.mvn/settings.xml')) && /-s\s*\n\.mvn\/settings\.xml/.test(read(p('apps/rates-service/.mvn/maven.config'))) ? ok('its own .mvn (settings with the platform repository)') : bad('apps/rates-service needs .mvn/maven.config (-s, .mvn/settings.xml) and .mvn/settings.xml pointing at file:../../platform/repo');
}
find(p('apps/rates-service/target/generated-sources'), 'RatesApi.java').length > 0 ? ok('generated in rates-service: the RatesApi INTERFACE (the server side of the contract)') : bad('no generated RatesApi.java under apps/rates-service/target/generated-sources');
const ratesSrc = walk(p('apps/rates-service/src/main/java'), (f) => f.endsWith('.java')).map((f) => java(read(f))).join('\n');
/implements\s+RatesApi\b/.test(ratesSrc) ? ok('a controller implements the generated RatesApi') : bad('the rates controller must implement the generated RatesApi');
!/import\s+dev\.ledger\./.test(ratesSrc) ? ok('rates-service imports nothing from dev.ledger') : bad('rates-service sources must not import dev.ledger.*');
/server:\s*\n\s+port:\s*8081/.test(read(p('apps/rates-service/src/main/resources/application.yaml'))) ? ok('its own port: 8081') : bad('rates-service should listen on 8081 (server.port)');

// 3. ledger-api: a generated client per downstream contract, one RestClient, a mapper at the seam.
const contractPom = xml(p('apps/ledger-api/ledger-contract/pom.xml'));
const executions = [...contractPom.matchAll(/<execution>[\s\S]*?<\/execution>/g)].map((m) => m[0]);
const ratesExec = executions.find((e) => /rates-api\.yaml/.test(e)) ?? '';
const notifExec = executions.find((e) => /notifications-api\.yaml/.test(e)) ?? '';
executions.length >= 3 && ratesExec ? ok(`ledger-contract runs the generator ${executions.length} times: one server (ledger-api.yaml) and one client per downstream contract`) : bad('add a third <execution> to ledger-contract: a java/restclient client from rates-api.yaml');
/<generatorName>java<\/generatorName>/.test(ratesExec) && /<library>restclient<\/library>/.test(ratesExec) ? ok('rates client: generator java, library restclient') : bad('the rates execution must use generatorName java and library restclient');
const inv = (e) => (e.match(/<invokerPackage>([^<]+)<\/invokerPackage>/) ?? [])[1];
const out = (e) => (e.match(/<output>([^<]+)<\/output>/) ?? [])[1];
inv(ratesExec) && inv(ratesExec) !== inv(notifExec) && out(ratesExec) && out(ratesExec) !== out(notifExec) ? ok(`its own invokerPackage (${inv(ratesExec)}) and output folder: two ApiClient classes, no collision`) : bad('give the rates client its own <invokerPackage> and <output> — both generated clients contain a class called ApiClient');
const gen = p('apps/ledger-api/ledger-contract/target/generated-sources');
find(gen, 'RatesApi.java').some((f) => f.includes(path.join('dev', 'ledger', 'rates', 'api'))) && find(gen, 'RateTable.java').some((f) => f.includes(path.join('dev', 'ledger', 'rates', 'model'))) ? ok('generated in ledger-contract: dev.ledger.rates.api.RatesApi (a CLASS that calls the service) + dev.ledger.rates.model.RateTable') : bad('dev/ledger/rates/api/RatesApi.java and model/RateTable.java were not generated in ledger-contract');
find(gen, 'OverviewApi.java').length > 0 ? ok('generated from the presentation contract: OverviewApi') : bad('OverviewApi.java was not generated — is the overview operation tagged Overview in ledger-api.yaml?');
const appMain = p('apps/ledger-api/ledger-app/src/main/java/dev/ledger');
const mainFiles = walk(appMain, (f) => f.endsWith('.java')).map((f) => ({ f: path.relative(appMain, f), s: java(read(f)) }));
const builders = mainFiles.filter(({ s }) => /RestClient\.Builder/.test(s)).map(({ f }) => f);
builders.length === 1 ? ok(`exactly one place builds a RestClient from RestClient.Builder (${builders[0]}): every downstream call shares mapper, timeouts and interceptors`) : bad(`RestClient.Builder should be used in ONE configuration class and the resulting RestClient shared (found in: ${builders.join(', ') || 'none'})`);
const ratesCfg = mainFiles.find(({ f }) => /RatesClientConfig\.java$/.test(f))?.s ?? '';
/new\s+ApiClient\(\s*[^)\s]/.test(ratesCfg) && /setBasePath\(/.test(ratesCfg) && /RatesApi/.test(ratesCfg) ? ok('RatesClientConfig: new ApiClient(<the shared RestClient>).setBasePath(ledger.rates.base-url), RatesApi bean') : bad('dev/ledger/rates/RatesClientConfig.java must build the generated ApiClient from the shared RestClient, set the base path from configuration, and expose a RatesApi bean');
/^\s+rates:\s*\n(\s+#.*\n)*\s+base-url:/m.test(read(p('apps/ledger-api/ledger-app/src/main/resources/application.yaml'))) ? ok('application.yaml: ledger.rates.base-url') : bad('application.yaml needs ledger.rates.base-url');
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

// 5. Nx: projects, tags, and who is affected by which contract.
const ratesContract = json(p('libs/rates-contract/project.json')); const ratesService = json(p('apps/rates-service/project.json'));
(ratesContract?.tags ?? []).includes('type:contract') && (ratesContract?.tags ?? []).includes('scope:shared') ? ok('rates-contract: type:contract, scope:shared') : bad('libs/rates-contract/project.json: tags type:contract and scope:shared');
(ratesService?.tags ?? []).some((t) => t.startsWith('type:')) && (ratesService?.tags ?? []).some((t) => t.startsWith('scope:')) && (ratesService?.implicitDependencies ?? []).includes('rates-contract') ? ok(`rates-service: ${ratesService.tags.join(', ')}; implicit dependency on rates-contract`) : bad('apps/rates-service/project.json: one type: and one scope: tag, and "implicitDependencies": ["rates-contract", …]');
(json(p('apps/ledger-api/project.json'))?.implicitDependencies ?? []).includes('rates-contract') ? ok('ledger-api implicitly depends on rates-contract') : bad('add "rates-contract" to ledger-api\'s implicitDependencies');
const affected = (file) => { try { return JSON.parse(execFileSync('npx', ['nx', 'show', 'projects', '--affected', `--files=${file}`, '--json'], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } }).toString()); } catch (e) { bad(`nx show projects --affected failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); return []; } };
const byRates = affected(contracts.rates);
['rates-contract', 'rates-service', 'ledger-api'].every((x) => byRates.includes(x)) ? ok('editing rates-api.yaml affects rates-contract, rates-service and ledger-api (both sides of the contract)') : bad(`editing rates-api.yaml should affect rates-contract, rates-service and ledger-api (got ${byRates.filter((x) => !x.startsWith('dev.')).join(', ')})`);
!['ledger-web', 'api-client', 'web-feature-accounts', 'notifications'].some((x) => byRates.includes(x)) ? ok('…and NOT ledger-web, api-client or notifications: the presentation contract absorbs a downstream change') : bad('a change to rates-api.yaml must not affect ledger-web, api-client, web-feature-accounts or notifications');
const byPresentation = affected(contracts.presentation);
['api-client', 'ledger-api', 'ledger-web'].every((x) => byPresentation.includes(x)) && !byPresentation.includes('rates-service') && !byPresentation.includes('notifications') ? ok('editing ledger-api.yaml affects ledger-api, api-client and ledger-web — not the two microservices') : bad(`editing ledger-api.yaml should affect ledger-api, api-client, ledger-web and neither microservice (got ${byPresentation.filter((x) => !x.startsWith('dev.')).join(', ')})`);

console.log(failures === 0 ? '\nChecked: three contracts, two generated clients, one generated server each side, one composed answer.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
