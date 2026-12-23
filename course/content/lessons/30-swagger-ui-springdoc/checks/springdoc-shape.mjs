// Lesson 30 check: Swagger UI shows the CONTRACT (not the code), and the contract travels inside the jar.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');

const parent = read(path.join(apiDir, 'pom.xml'));
const app = read(path.join(apiDir, 'ledger-app/pom.xml'));
const yaml = read(path.join(apiDir, 'ledger-app/src/main/resources/application.yaml'));

// 1. The dependency, with a version WE own (Boot's BOM does not manage springdoc).
/<artifactId>springdoc-openapi-starter-webmvc-ui<\/artifactId>/.test(app) ? ok('ledger-app depends on org.springdoc:springdoc-openapi-starter-webmvc-ui') : bad('add org.springdoc:springdoc-openapi-starter-webmvc-ui to ledger-app (it brings springdoc + Swagger UI webjar)');
const prop = parent.match(/<springdoc\.version>\s*([^<\s]+)\s*<\/springdoc\.version>/);
prop && /^3\.\d+\.\d+$/.test(prop[1]) ? ok(`parent property springdoc.version = ${prop[1]} (3.x is the Spring Boot 4 line)`) : bad('declare <springdoc.version>3.2.0</springdoc.version> in the PARENT <properties> — springdoc is not in Boot\'s BOM, so you pin it once for every module');
/<artifactId>springdoc-openapi-starter-webmvc-ui<\/artifactId>\s*<version>\$\{springdoc\.version\}<\/version>/.test(app) ? ok('the dependency uses ${springdoc.version} (one place to bump)') : bad('the springdoc dependency should say <version>${springdoc.version}</version>');

// 2. The contract is copied into the jar by a plugin execution bound to a lifecycle phase.
const resourcesPlugin = app.match(/<artifactId>maven-resources-plugin<\/artifactId>[\s\S]*?<\/plugin>/);
if (!resourcesPlugin) bad('declare maven-resources-plugin in ledger-app with an <execution> that copies the contract (goal copy-resources)');
else {
  const p = resourcesPlugin[0];
  /<goal>copy-resources<\/goal>/.test(p) ? ok('execution goal: copy-resources') : bad('the execution needs <goal>copy-resources</goal>');
  /<phase>(generate-resources|process-resources|validate|initialize)<\/phase>/.test(p) ? ok(`execution bound to a phase (${p.match(/<phase>([^<]+)<\/phase>/)[1]}) — it runs on every build, before packaging`) : bad('bind the execution to a phase that runs before `package` (generate-resources or process-resources)');
  /<outputDirectory>\$\{project\.build\.outputDirectory\}\/static\/openapi\/?<\/outputDirectory>/.test(p) ? ok('copies into ${project.build.outputDirectory}/static/openapi (Boot serves classpath:/static/** at /)') : bad('outputDirectory must be ${project.build.outputDirectory}/static/openapi — that is target/classes/static/openapi, which Boot serves at /openapi/…');
  /<directory>\$\{project\.basedir\}\/\.\.\/\.\.\/\.\.\/libs\/api-contract\/openapi<\/directory>/.test(p) ? ok('source directory anchored on ${project.basedir} (same trick as the generator\'s inputSpec)') : bad('the <resource><directory> must be ${project.basedir}/../../../libs/api-contract/openapi');
  !/<filtering>true<\/filtering>/.test(p) ? ok('no resource filtering (an @…@ token inside the YAML would otherwise be rewritten)') : bad('do not enable <filtering> for the contract — with Spring Boot\'s parent, Maven would substitute any @…@ token it finds in the YAML');
}
!existsSync(path.join(apiDir, 'ledger-app/src/main/resources/static/openapi/ledger-api.yaml')) ? ok('no hand-copied contract in src/main/resources (one source of truth; the build copies it)') : bad('delete src/main/resources/static/openapi/ledger-api.yaml — the plugin execution copies the contract at build time, a second copy drifts');

// 3. Swagger UI reads the contract, springdoc still generates /v3/api-docs from the code (the drift test compares them).
/springdoc:\s*\n(?:[ \t].*\n)*?[ \t]+swagger-ui:\s*\n(?:[ \t].*\n)*?[ \t]+url:\s*\/openapi\/ledger-api\.yaml/.test(yaml) ? ok('springdoc.swagger-ui.url = /openapi/ledger-api.yaml (the UI shows the contract)') : bad('set springdoc.swagger-ui.url: /openapi/ledger-api.yaml in application.yaml so Swagger UI loads the CONTRACT, not the code-generated document');
!/api-docs:\s*\n(?:[ \t].*\n)*?[ \t]+enabled:\s*false/.test(yaml) ? ok('/v3/api-docs stays enabled (the drift test needs the code-derived document)') : bad('keep springdoc.api-docs.enabled true — ContractDriftTest compares the contract against what the code really exposes');

// 4. The drift test is real, not the shipped skeleton.
const drift = read(path.join(apiDir, 'ledger-app/src/test/java/dev/ledger/ContractDriftTest.java'));
drift ? ok('ContractDriftTest.java present') : bad('ledger-app/src/test/java/dev/ledger/ContractDriftTest.java missing');
drift && !/fail\(\s*"implement me"\s*\)/.test(drift) ? ok('ContractDriftTest no longer fails with "implement me"') : bad('ContractDriftTest still contains fail("implement me") — replace the skeleton body with the real comparison');
drift && /\/v3\/api-docs/.test(drift) && /\/openapi\/ledger-api\.yaml|ledger-api\.yaml/.test(drift) ? ok('ContractDriftTest reads both the contract and /v3/api-docs') : bad('ContractDriftTest must fetch the contract YAML and GET /v3/api-docs, then compare their paths');

console.log(failures === 0 ? '\nChecked: Swagger UI serves the contract, the contract ships in the jar, and drift is a failing test.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
