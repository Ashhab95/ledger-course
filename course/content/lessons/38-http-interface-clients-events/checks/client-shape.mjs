// Lesson 38 check: Spring calls the notifications microservice through a client GENERATED from its contract,
// and only after the transfer's transaction has committed.
// Run after `./mvnw -pl ledger-contract generate-sources` (the check command does that). Global across later lessons.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const apiDir = process.argv[2]; // apps/ledger-api
const repoDir = path.resolve(apiDir, '../..');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const noComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const find = (dir, name, out = []) => { if (!existsSync(dir)) return out; for (const e of readdirSync(dir)) { const f = path.join(dir, e); if (statSync(f).isDirectory()) find(f, name, out); else if (e === name) out.push(f); } return out; };

// 1. ledger-contract: a second execution of the generator plugin.
const contractPom = noComments(read(path.join(apiDir, 'ledger-contract/pom.xml')));
const plugin = contractPom.match(/<plugin>(?:(?!<\/plugin>)[\s\S])*openapi-generator-maven-plugin[\s\S]*?<\/plugin>/)?.[0] ?? '';
const executions = [...plugin.matchAll(/<execution>[\s\S]*?<\/execution>/g)].map((m) => m[0]);
executions.length >= 2 ? ok(`openapi-generator-maven-plugin has ${executions.length} executions (one plugin, two contracts)`) : bad('add a SECOND <execution> to the openapi-generator-maven-plugin in ledger-contract/pom.xml (do not declare the plugin twice)');
const client = executions.find((e) => /notifications-api\.yaml/.test(e)) ?? '';
if (!client) bad('no execution reads libs/notifications-contract/openapi/notifications-api.yaml');
else {
  const ids = executions.map((e) => e.match(/<id>([^<]*)<\/id>/)?.[1]);
  new Set(ids).size === ids.length && ids.every(Boolean) ? ok(`execution ids are distinct: ${ids.join(', ')}`) : bad('every <execution> needs its own <id>');
  /<inputSpec>\$\{project\.basedir\}[^<]*notifications-api\.yaml<\/inputSpec>/.test(client) ? ok('inputSpec is anchored on ${project.basedir}') : bad('anchor <inputSpec> on ${project.basedir}/../../../libs/notifications-contract/openapi/notifications-api.yaml');
  /<generatorName>java<\/generatorName>/.test(client) ? ok('generatorName: java (a client, not the spring server generator)') : bad('the notifications execution must use <generatorName>java</generatorName>');
  /<library>restclient<\/library>/.test(client) ? ok('library: restclient (Spring RestClient underneath)') : bad('set <library>restclient</library>');
  /<apiPackage>dev\.ledger\.notifications\.api<\/apiPackage>/.test(client) ? ok('apiPackage dev.ledger.notifications.api') : bad('<apiPackage> must be dev.ledger.notifications.api');
  /<modelPackage>dev\.ledger\.notifications\.model<\/modelPackage>/.test(client) ? ok('modelPackage dev.ledger.notifications.model') : bad('<modelPackage> must be dev.ledger.notifications.model');
  /<useSpringBoot4>true<\/useSpringBoot4>/.test(client) && /<useJackson3>true<\/useJackson3>/.test(client) ? ok('useSpringBoot4 + useJackson3 (Spring Framework 7, tools.jackson)') : bad('configOptions need <useSpringBoot4>true</useSpringBoot4> and <useJackson3>true</useJackson3> — Boot 4 ships Jackson 3');
}
const gen = path.join(apiDir, 'ledger-contract/target/generated-sources');
const apiFile = find(gen, 'NotificationsApi.java').find((f) => f.includes(path.join('dev', 'ledger', 'notifications', 'api')));
const modelFile = find(gen, 'NewNotification.java').find((f) => f.includes(path.join('dev', 'ledger', 'notifications', 'model')));
apiFile ? ok(`generated: ${path.relative(apiDir, apiFile)}`) : bad('dev/ledger/notifications/api/NotificationsApi.java was not generated under ledger-contract/target/generated-sources');
modelFile ? ok(`generated: ${path.relative(apiDir, modelFile)}`) : bad('dev/ledger/notifications/model/NewNotification.java was not generated under ledger-contract/target/generated-sources');
if (apiFile) { const s = read(apiFile); /createNotification\s*\(/.test(s) && /RestClient/.test(s) ? ok('NotificationsApi.createNotification(...) is built on Spring RestClient') : bad('the generated NotificationsApi should have createNotification(...) and use RestClient (library=restclient)'); }
const still = find(path.join(gen), 'TransfersApi.java').length > 0;
still ? ok('the first execution still generates the Ledger server interfaces (TransfersApi)') : bad('the Ledger API interfaces (TransfersApi) are no longer generated — keep the first execution');
let tracked = '';
try { tracked = execFileSync('git', ['ls-files', 'apps/ledger-api'], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch { /* not a git repo: skip */ }
!/dev\/ledger\/notifications\/(api|model|client)\//.test(tracked) ? ok('no generated client source is committed (it lives under target/)') : bad('generated client classes are committed under src/ — delete them; the build regenerates them into target/');

// 2. ledger-app: starters, configuration, beans.
const appPom = noComments(read(path.join(apiDir, 'ledger-app/pom.xml')));
const dep = (artifact) => appPom.match(new RegExp(`<dependency>(?:(?!</dependency>)[\\s\\S])*<artifactId>${artifact}</artifactId>[\\s\\S]*?</dependency>`))?.[0];
const rc = dep('spring-boot-starter-restclient');
rc && !/<scope>test<\/scope>/.test(rc) && !/<version>/.test(rc) ? ok('ledger-app depends on spring-boot-starter-restclient (version from the BOM)') : bad('add spring-boot-starter-restclient to ledger-app (no <version>, no test scope)');
const rct = dep('spring-boot-starter-restclient-test');
rct && /<scope>test<\/scope>/.test(rct) ? ok('spring-boot-starter-restclient-test in test scope') : bad('add spring-boot-starter-restclient-test with <scope>test</scope> to ledger-app');
const yaml = read(path.join(apiDir, 'ledger-app/src/main/resources/application.yaml'));
/^\s+notifications:\s*\n\s+(#.*\n\s+)*base-url:\s*\S+/m.test(yaml) ? ok('application.yaml sets ledger.notifications.base-url') : bad('application.yaml needs ledger.notifications.base-url (http://localhost:3001)');
const appSrc = path.join(apiDir, 'ledger-app/src/main/java/dev/ledger');
const cfg = noComments(read(path.join(appSrc, 'notifications/NotificationsClientConfig.java')));
if (!cfg) bad('ledger-app/src/main/java/dev/ledger/notifications/NotificationsClientConfig.java missing');
else {
  /RestClient\.Builder/.test(cfg) ? ok('NotificationsClientConfig takes the auto-configured RestClient.Builder') : bad('inject RestClient.Builder into NotificationsClientConfig — it carries the app\'s JSON mapper, the timeouts and the test hook');
  /new\s+ApiClient\(\s*[^)\s]/.test(cfg) && !/new\s+ApiClient\(\s*\)/.test(cfg) ? ok('new ApiClient(<RestClient>) — not the no-arg constructor') : bad('build the client with new ApiClient(builder.build()) — the no-arg constructor creates its own RestClient and mapper');
  /setBasePath\(/.test(cfg) ? ok('base path set from configuration') : bad('call setBasePath(...) with the value of ledger.notifications.base-url');
  /NotificationsApi/.test(cfg) && (cfg.match(/@Bean/g) ?? []).length >= 2 ? ok('ApiClient and NotificationsApi are beans') : bad('declare two @Bean methods: the ApiClient and the NotificationsApi');
}
const notifier = noComments(read(path.join(appSrc, 'notifications/TransferNotifier.java')));
if (!notifier) bad('ledger-app/src/main/java/dev/ledger/notifications/TransferNotifier.java missing');
else {
  /@TransactionalEventListener/.test(notifier) && !/TransactionPhase\.(BEFORE_COMMIT|AFTER_ROLLBACK|AFTER_COMPLETION)/.test(notifier) ? ok('@TransactionalEventListener (AFTER_COMMIT)') : bad('TransferNotifier must listen with @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)');
  !/@EventListener\b/.test(notifier) ? ok('no plain @EventListener (that would run before the commit)') : bad('replace @EventListener with @TransactionalEventListener — a plain listener runs inside the transaction');
  /TransferCompletedEvent/.test(notifier) && /createNotification\(/.test(notifier) ? ok('handles TransferCompletedEvent by calling the generated createNotification(...)') : bad('TransferNotifier should receive a TransferCompletedEvent and call NotificationsApi.createNotification(...)');
  /catch\s*\(\s*(final\s+)?(RestClientException|RuntimeException|Exception)\b/.test(notifier) ? ok('failures of the HTTP call are caught (logged, not rethrown)') : bad('catch RestClientException around the call: a broken notifications service must not surface in the transfer');
}

// 3. ledger-core: the event, published by the service; core stays ignorant of the notifications client.
const core = path.join(apiDir, 'ledger-core/src/main/java/dev/ledger');
existsSync(path.join(core, 'transfer/TransferCompletedEvent.java')) ? ok('TransferCompletedEvent lives in ledger-core (dev.ledger.transfer)') : bad('ledger-core/src/main/java/dev/ledger/transfer/TransferCompletedEvent.java missing');
const service = noComments(read(path.join(core, 'transfer/TransferService.java')));
/ApplicationEventPublisher/.test(service) && /publishEvent\(\s*new\s+TransferCompletedEvent/.test(service) ? ok('TransferService publishes the event through ApplicationEventPublisher') : bad('TransferService must inject ApplicationEventPublisher and publishEvent(new TransferCompletedEvent(...))');
!/dev\.ledger\.notifications/.test(service) && !/RestClient/.test(service) ? ok('TransferService knows nothing about HTTP or the notifications client') : bad('TransferService must not import dev.ledger.notifications.* or RestClient — it only publishes an event');
const corePom = noComments(read(path.join(apiDir, 'ledger-core/pom.xml')));
!/<artifactId>ledger-contract<\/artifactId>/.test(corePom) ? ok('ledger-core does not depend on ledger-contract') : bad('ledger-core must not depend on ledger-contract');

// 4. Nx: the backend now also follows the notifications contract.
const pj = JSON.parse(read(path.join(apiDir, 'project.json')) || '{}');
(pj.implicitDependencies ?? []).includes('notifications-contract') ? ok('ledger-api implicitly depends on notifications-contract (cache and affected follow the second contract)') : bad('add "notifications-contract" to implicitDependencies in apps/ledger-api/project.json');

console.log(failures === 0 ? '\nChecked: generated Java client, wired from configuration, called after the commit.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
