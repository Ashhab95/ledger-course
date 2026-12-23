// Lesson 27 check: a plugin execution bound to a phase, configured for Spring Boot 4, producing the right Java types.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { platformParentPom, platformParentInheritsBoot } from '../../../../../scripts/lib/pom-chain.mjs';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => readFileSync(f, 'utf8');
const evaluate = (expr, pom = 'pom.xml') => execFileSync('./mvnw', ['-q','-B','-ntp','-N','-f',pom,'help:evaluate',`-Dexpression=${expr}`,'-DforceStdout'], { cwd: apiDir, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim();

const modules = evaluate('project.modules');
/ledger-contract[\s\S]*ledger-core[\s\S]*ledger-app/.test(modules) ? ok('reactor order: ledger-contract, ledger-core, ledger-app') : bad(`parent <modules> should list ledger-contract before ledger-core and ledger-app (got ${modules.replace(/\s+/g, ' ')})`);
const pomPath = path.join(apiDir, 'ledger-contract/pom.xml');
if (!existsSync(pomPath)) { bad('ledger-contract/pom.xml missing'); process.exit(1); }
const pom = read(pomPath);
/<artifactId>openapi-generator-maven-plugin<\/artifactId>/.test(pom) ? ok('openapi-generator-maven-plugin declared') : bad('declare org.openapitools:openapi-generator-maven-plugin in ledger-contract');
/<version>7\.27\.0<\/version>/.test(pom) || /\$\{openapi-generator\.version\}/.test(pom) || /<pluginManagement>[\s\S]*openapi-generator-maven-plugin<\/artifactId>\s*<version>/.test(platformParentPom(apiDir)) /* lesson 47: managed by the platform parent */ ? ok('plugin version pinned (7.27.0, same as openapitools.json)') : bad('pin the plugin version to 7.27.0 (Maven does not manage this plugin for you)');
/<phase>generate-sources<\/phase>/.test(pom) ? ok('execution explicitly bound to the generate-sources phase') : bad('bind the <execution> to <phase>generate-sources</phase> (that is where source-producing plugins belong)');
/<goal>generate<\/goal>/.test(pom) ? ok('goal: generate') : bad('the execution needs <goal>generate</goal>');
/<inputSpec>\$\{project\.basedir\}\/\.\.\/\.\.\/\.\.\/libs\/api-contract\/openapi\/ledger-api\.yaml<\/inputSpec>/.test(pom) ? ok('inputSpec is anchored on ${project.basedir} (the plugin resolves paths against the CWD otherwise)') : bad('inputSpec must be ${project.basedir}/../../../libs/api-contract/openapi/ledger-api.yaml');
/<generatorName>spring<\/generatorName>/.test(pom) ? ok('generatorName spring') : bad('generatorName should be spring');
// A module without tests says so (blocker B1 of the learner test): an IDE creates ledger-contract/target/test-classes, Surefire then
// runs here, and every later check that filters by tag (-Dgroups=lesson-NN) would fail with "groups/excludedGroups require TestNG,
// JUnit48+ or JUnit 5 … on project test classpath", because this module has no JUnit dependency.
{
  const surefire = pom.replace(/<!--[\s\S]*?-->/g, '').match(/<plugin>(?:(?!<\/plugin>)[\s\S])*<artifactId>maven-surefire-plugin<\/artifactId>[\s\S]*?<\/plugin>/)?.[0] ?? '';
  /<skipTests>\s*true\s*<\/skipTests>/.test(surefire) ? ok('maven-surefire-plugin: <skipTests>true</skipTests> — this module has no tests and says so') : bad('ledger-contract has no tests: add maven-surefire-plugin with <configuration><skipTests>true</skipTests></configuration> to its <build><plugins> (otherwise an IDE-created target/test-classes folder makes every -Dgroups build fail in this module)');
}
for (const [opt, val, why] of [['interfaceOnly', 'true', 'interfaces only — our controllers implement them'], ['useSpringBoot4', 'true', 'Spring Boot 4 / jakarta imports'], ['useTags', 'true', 'one *Api interface per tag'], ['skipDefaultInterface', 'true', 'no default 501 bodies: forgetting a method is a compile error'], ['openApiNullable', 'false', 'plain Java types, no JsonNullable wrapper'], ['documentationProvider', 'none', 'no springdoc annotations in generated code (lesson 30 adds springdoc separately)']]) {
  new RegExp(`<${opt}>${val}</${opt}>`).test(pom) ? ok(`configOptions.${opt}=${val} (${why})`) : bad(`set <configOptions><${opt}>${val}</${opt}> — ${why}`);
}
/<typeMappings>[\s\S]*DateTime=Instant/.test(pom) && /<importMappings>[\s\S]*Instant=java\.time\.Instant/.test(pom) ? ok('typeMappings/importMappings turn date-time into java.time.Instant (what the domain uses)') : bad('map OffsetDateTime=Instant in <typeMappings> and Instant=java.time.Instant in <importMappings>');
/<apiPackage>dev\.ledger\.api<\/apiPackage>/.test(pom) && /<modelPackage>dev\.ledger\.api\.model<\/modelPackage>/.test(pom) ? ok('packages dev.ledger.api / dev.ledger.api.model') : bad('set apiPackage dev.ledger.api and modelPackage dev.ledger.api.model');

const gen = path.join(apiDir, 'ledger-contract/target/generated-sources/openapi/src/main/java/dev/ledger/api');
const acct = path.join(gen, 'model/Account.java');
if (existsSync(acct)) {
  const s = read(acct);
  /private\s+BigDecimal\s+balance/.test(s) ? ok('generated Account.balance is a BigDecimal (from Money: string/number)') : bad('generated Account.balance should be BigDecimal — check the Money schema is type string, format number');
  /private\s+Instant\s+openedAt/.test(s) ? ok('generated Account.openedAt is a java.time.Instant (typeMappings worked)') : bad('generated Account.openedAt should be Instant');
  /@NotNull/.test(s) ? ok('required properties carry @NotNull (Bean Validation from the contract)') : bad('generated models should carry @NotNull for required properties (useBeanValidation)');
} else bad('generated model Account.java not found — run ./mvnw -pl ledger-contract generate-sources');
for (const api of ['AccountsApi', 'BankApi', 'TransactionsApi', 'TransfersApi']) existsSync(path.join(gen, `${api}.java`)) ? ok(`generated ${api}`) : bad(`generated interface ${api} missing (useTags + tags in the contract)`);
const accountsApi = path.join(gen, 'AccountsApi.java');
if (existsSync(accountsApi)) { const s = read(accountsApi); /ResponseEntity<\s*Account\s*>\s+getAccount\s*\(/.test(s) ? ok('AccountsApi.getAccount returns ResponseEntity<Account>') : bad('AccountsApi should declare ResponseEntity<Account> getAccount(Long id)'); !/default\s+ResponseEntity/.test(s) ? ok('no default method bodies (skipDefaultInterface)') : bad('generated interface still has default bodies — set skipDefaultInterface=true'); }
console.log(failures === 0 ? '\nChecked: the contract module generates the right Java at the right phase.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
