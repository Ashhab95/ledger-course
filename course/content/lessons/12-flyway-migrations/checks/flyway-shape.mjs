// Lesson 12 check: schema is owned by versioned migrations, not by Hibernate.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => readFileSync(f, 'utf8');
const core = path.join(apiDir, 'ledger-core');

/<artifactId>spring-boot-starter-flyway<\/artifactId>/.test(read(path.join(core, 'pom.xml'))) ? ok('ledger-core depends on spring-boot-starter-flyway (Boot 4: Flyway needs its own starter)') : bad('add spring-boot-starter-flyway to ledger-core');

const migDir = path.join(core, 'src/main/resources/db/migration');
const files = existsSync(migDir) ? readdirSync(migDir).sort() : [];
files.some((f) => /^V1__.+\.sql$/.test(f)) ? ok(`V1 migration present (${files.find((f) => f.startsWith('V1__'))})`) : bad('create ledger-core/src/main/resources/db/migration/V1__create_accounts.sql');
files.some((f) => /^V2__.+\.sql$/.test(f)) ? ok(`V2 migration present (${files.find((f) => f.startsWith('V2__'))})`) : bad('create V2__seed_demo_accounts.sql');
const badNames = files.filter((f) => !/^V\d+(_\d+)*__[A-Za-z0-9_-]+\.sql$/.test(f));
badNames.length === 0 ? ok('all migration file names follow V<version>__<description>.sql (two underscores!)') : bad(`bad migration names: ${badNames.join(', ')}`);
const v1 = files.find((f) => f.startsWith('V1__'));
if (v1) {
  const sql = read(path.join(migDir, v1)).toLowerCase();
  /create\s+table\s+accounts/.test(sql) ? ok('V1 creates the accounts table') : bad('V1 should CREATE TABLE accounts');
  /numeric\s*\(\s*19\s*,\s*4\s*\)/.test(sql) ? ok('balance is NUMERIC(19,4)') : bad('balance column should be NUMERIC(19, 4)');
  /timestamp(\(6\))?\s+with\s+time\s+zone/.test(sql) ? ok('opened_at is TIMESTAMP WITH TIME ZONE (what Hibernate maps Instant to)') : bad('opened_at should be TIMESTAMP(6) WITH TIME ZONE');
}
const v2 = files.find((f) => f.startsWith('V2__'));
if (v2) { const sql = read(path.join(migDir, v2)); /insert\s+into\s+accounts/i.test(sql) && /Alice/.test(sql) && /Bob/.test(sql) ? ok('V2 seeds Alice and Bob') : bad('V2 should INSERT the two demo accounts (Alice 100.00, Bob 50.00)'); }

const appYaml = read(path.join(apiDir, 'ledger-app/src/main/resources/application.yaml'));
/ddl-auto:\s*validate/.test(appYaml) ? ok('spring.jpa.hibernate.ddl-auto is validate in the app') : bad('set spring.jpa.hibernate.ddl-auto: validate — Hibernate checks the schema, Flyway builds it');
const coreTestYaml = path.join(core, 'src/test/resources/application.yaml');
!/create-drop/.test(existsSync(coreTestYaml) ? read(coreTestYaml) : '') ? ok('ledger-core tests no longer use create-drop') : bad('remove ddl-auto: create-drop from ledger-core test config (set validate) — Flyway runs in slice tests too');
!existsSync(path.join(apiDir, 'ledger-app/src/main/java/dev/ledger/DemoDataLoader.java')) ? ok('DemoDataLoader deleted — seed data is a migration now') : bad('delete DemoDataLoader; V2 seeds the demo accounts');

console.log(failures === 0 ? '\nChecked: Flyway owns the schema.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
