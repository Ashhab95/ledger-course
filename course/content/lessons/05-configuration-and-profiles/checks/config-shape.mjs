// Lesson 05 check: configuration is typed, externalised and profile-aware.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
function walk(dir, out = []) { for (const e of readdirSync(dir)) { const p = path.join(dir, e); if (statSync(p).isDirectory()) { if (!['target','node_modules'].includes(e)) walk(p, out); } else out.push(p); } return out; }
const files = walk(apiDir);
const mainJava = (n) => files.find((f) => f.endsWith(`${path.sep}${n}.java`) && f.includes(`${path.sep}main${path.sep}`));
const read = (f) => readFileSync(f, 'utf8');

const props = mainJava('LedgerProperties');
if (!props) bad('LedgerProperties.java is missing');
else {
  const s = read(props);
  /@ConfigurationProperties\(\s*(prefix\s*=\s*)?"ledger"\s*\)/.test(s) ? ok('LedgerProperties is bound to the "ledger" prefix') : bad('annotate LedgerProperties with @ConfigurationProperties("ledger")');
  /record\s+LedgerProperties\s*\(/.test(s) ? ok('LedgerProperties is a record (constructor binding, immutable)') : bad('make LedgerProperties a record so Boot uses constructor binding');
  !/@Value\(/.test(s) ? ok('no @Value sprinkled in the properties class') : bad('do not use @Value here — the whole point is one typed object');
  /@DefaultValue/.test(s) ? ok('defaults are declared with @DefaultValue') : bad('use @DefaultValue for currency / limits so missing properties still bind');
}
const app = mainJava('LedgerApplication'); const cfg = mainJava('LedgerConfig');
const enabled = (app && /@ConfigurationPropertiesScan/.test(read(app))) || (cfg && /@EnableConfigurationProperties\(\s*LedgerProperties\.class\s*\)/.test(read(cfg)));
enabled ? ok('properties class is registered (@ConfigurationPropertiesScan or @EnableConfigurationProperties)') : bad('register LedgerProperties: @ConfigurationPropertiesScan on LedgerApplication (or @EnableConfigurationProperties(LedgerProperties.class))');

const res = path.join(apiDir, 'ledger-app/src/main/resources');
const yaml = existsSync(path.join(res, 'application.yaml')) ? read(path.join(res, 'application.yaml')) : '';
/^\s*ledger:\s*$/m.test(yaml) && /bank-name:/.test(yaml) ? ok('application.yaml has a ledger: section with bank-name') : bad('application.yaml should contain a ledger: section with bank-name, currency, limits.daily-transfer');
const dev = path.join(res, 'application-dev.yaml');
existsSync(dev) && /bank-name:/.test(read(dev)) ? ok('application-dev.yaml overrides bank-name for the dev profile') : bad('create application-dev.yaml overriding ledger.bank-name (profile-specific files win over application.yaml)');

const pom = read(path.join(apiDir, 'ledger-app/pom.xml'));
/<artifactId>spring-boot-maven-plugin<\/artifactId>[\s\S]*?<profiles>\s*<profile>dev<\/profile>/.test(pom) ? ok('spring-boot:run activates the dev profile by default (plugin <profiles>)') : bad('configure spring-boot-maven-plugin with <configuration><profiles><profile>dev</profile></profiles></configuration>');

const loader = mainJava('DemoDataLoader');
if (!loader) ok('DemoDataLoader already replaced by Flyway seed migrations (lesson 10+ state)');
else /@ConditionalOnProperty\([^)]*ledger\.demo-data\.enabled/.test(read(loader)) ? ok('DemoDataLoader backs off via @ConditionalOnProperty(ledger.demo-data.enabled) — auto-configuration in miniature') : bad('annotate DemoDataLoader with @ConditionalOnProperty(name = "ledger.demo-data.enabled", havingValue = "true", matchIfMissing = true)');
const bank = mainJava('BankController');
bank && /\/api\/bank/.test(read(bank)) ? ok('BankController exposes GET /api/bank') : bad('add BankController with GET /api/bank returning the bank name, currency and daily transfer limit');

console.log(failures === 0 ? '\nChecked: configuration is typed, defaulted, and profile-aware.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
