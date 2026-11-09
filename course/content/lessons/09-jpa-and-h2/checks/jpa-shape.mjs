// Lesson 09 check: the persistence layer is wired the Spring Data JPA way.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => readFileSync(f, 'utf8');
const core = path.join(apiDir, 'ledger-core');

const entity = path.join(core, 'src/main/java/dev/ledger/account/Account.java');
if (!existsSync(entity)) bad('ledger-core/src/main/java/dev/ledger/account/Account.java missing');
else {
  const s = read(entity);
  /@Entity/.test(s) ? ok('Account is a JPA @Entity') : bad('annotate Account with @Entity');
  /@Table\(\s*name\s*=\s*"accounts"\s*\)/.test(s) ? ok('mapped to table "accounts"') : bad('add @Table(name = "accounts") — plural snake_case table names, singular class names');
  /@Id\s*\n?\s*@GeneratedValue\(\s*strategy\s*=\s*GenerationType\.IDENTITY\s*\)/.test(s) ? ok('id is @Id @GeneratedValue(IDENTITY) — the database assigns it') : bad('mark id with @Id @GeneratedValue(strategy = GenerationType.IDENTITY)');
  /precision\s*=\s*19\s*,\s*scale\s*=\s*4/.test(s) ? ok('balance column is NUMERIC(19,4) via @Column(precision = 19, scale = 4)') : bad('give balance @Column(precision = 19, scale = 4) — money needs an exact decimal column');
  /protected\s+Account\s*\(\s*\)/.test(s) ? ok('protected no-arg constructor kept for Hibernate') : bad('JPA needs a no-arg constructor (protected is fine)');
}
const repo = path.join(core, 'src/main/java/dev/ledger/account/AccountRepository.java');
if (!existsSync(repo)) bad('AccountRepository.java missing');
else {
  const s = read(repo);
  /extends\s+JpaRepository<\s*Account\s*,\s*Long\s*>/.test(s) ? ok('AccountRepository extends JpaRepository<Account, Long> — Spring Data writes the implementation') : bad('make AccountRepository extend JpaRepository<Account, Long>');
  /findByOwnerNameIgnoreCase\s*\(/.test(s) ? ok('derived query findByOwnerNameIgnoreCase declared') : bad('declare Optional<Account> findByOwnerNameIgnoreCase(String ownerName) — the name IS the query');
}
!existsSync(path.join(core, 'src/main/java/dev/ledger/account/InMemoryAccountRepository.java')) ? ok('InMemoryAccountRepository deleted (the map is gone)') : bad('delete InMemoryAccountRepository — two beans of type AccountRepository would be ambiguous');
existsSync(path.join(core, 'src/test/java/dev/ledger/CoreTestApplication.java')) ? ok('ledger-core has a test-only @SpringBootApplication for its slice tests to find') : bad('add ledger-core/src/test/java/dev/ledger/CoreTestApplication.java annotated @SpringBootApplication (test scope only)');

const pom = read(path.join(core, 'pom.xml'));
/<artifactId>spring-boot-starter-data-jpa<\/artifactId>/.test(pom) ? ok('ledger-core depends on spring-boot-starter-data-jpa') : bad('add spring-boot-starter-data-jpa to ledger-core');
/<artifactId>h2<\/artifactId>\s*<scope>runtime<\/scope>/.test(pom) ? ok('h2 is runtime-scoped (code never imports it)') : bad('add com.h2database:h2 with <scope>runtime</scope>');
/<artifactId>spring-boot-starter-data-jpa-test<\/artifactId>\s*<scope>test<\/scope>/.test(pom) ? ok('spring-boot-starter-data-jpa-test present (Boot 4: @DataJpaTest lives there)') : bad('add spring-boot-starter-data-jpa-test (test scope)');

const tree = execFileSync('./mvnw', ['-q','-B','-ntp','-pl','ledger-core','dependency:tree','-DoutputFile=target/deptree.txt'], { cwd: apiDir, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }) && read(path.join(core, 'target/deptree.txt'));
/com\.h2database:h2:jar:[\d.]+:runtime/.test(tree) ? ok('dependency:tree confirms h2 resolves at runtime scope') : bad('dependency:tree should show com.h2database:h2:jar:…:runtime');

const appYaml = read(path.join(apiDir, 'ledger-app/src/main/resources/application.yaml'));
/jdbc:h2:mem:[^;\s]+;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH/.test(appYaml) ? ok('datasource URL puts H2 in PostgreSQL compatibility mode') : bad('set spring.datasource.url to jdbc:h2:mem:ledger;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH');
/open-in-view:\s*false/.test(appYaml) ? ok('spring.jpa.open-in-view is false (no lazy loading from the web layer)') : bad('set spring.jpa.open-in-view: false');
const coreTestYaml = path.join(core, 'src/test/resources/application.yaml');
existsSync(coreTestYaml) && /MODE=PostgreSQL/.test(read(coreTestYaml)) ? ok('ledger-core test config uses the same PostgreSQL-mode URL') : bad('add ledger-core/src/test/resources/application.yaml with the PostgreSQL-mode H2 URL (use ${random.uuid} in the name for isolation)');

console.log(failures === 0 ? '\nChecked: JPA + H2 are wired correctly.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
