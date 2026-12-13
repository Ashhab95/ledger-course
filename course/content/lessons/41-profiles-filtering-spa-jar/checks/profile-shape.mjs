// Lesson 41 check (structure): build-time profiles and filtering, and what the jar needs to serve the SPA.
// Global across lesson states (lesson 42 changes versions and adds settings).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const noXmlComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const noYamlComments = (s) => s.replace(/^\s*#.*$/gm, '');

const pom = noXmlComments(read(path.join(apiDir, 'ledger-app/pom.xml')));
const profile = pom.match(/<profile>\s*<id>prod<\/id>[\s\S]*?<\/profile>/)?.[0] ?? '';
profile ? ok('ledger-app/pom.xml has a Maven profile with <id>prod</id>') : bad('add <profiles><profile><id>prod</id>…</profile></profiles> to ledger-app/pom.xml');
!/<activeByDefault>\s*true/.test(profile) ? ok('prod is not active by default (it is chosen with -Pprod)') : bad('do not make the prod profile activeByDefault');
const outside = pom.replace(profile, '');
/<activated\.profile>[^<]+<\/activated\.profile>/.test(outside) && !/<activated\.profile>\s*prod\s*<\/activated\.profile>/.test(outside) ? ok('default value of the activated.profile property outside the profile') : bad('declare <activated.profile>default</activated.profile> in <properties> (outside the profile)');
/<activated\.profile>\s*prod\s*<\/activated\.profile>/.test(profile) ? ok('the prod profile overrides activated.profile = prod') : bad('inside the prod profile set <properties><activated.profile>prod</activated.profile></properties>');
const copy = profile.match(/<execution>[\s\S]*?<\/execution>/g)?.find((e) => /copy-resources/.test(e)) ?? '';
/maven-resources-plugin/.test(profile) && copy ? ok('the profile adds a maven-resources-plugin copy-resources execution') : bad('the prod profile needs a maven-resources-plugin execution with the copy-resources goal');
/\$\{project\.basedir\}[^<]*dist\/apps\/ledger-web\/browser/.test(copy) ? ok('…from ${project.basedir}/../../../dist/apps/ledger-web/browser') : bad('copy from ${project.basedir}/../../../dist/apps/ledger-web/browser (anchored on the module, like the contract path)');
/<outputDirectory>\$\{project\.build\.outputDirectory\}\/static<\/outputDirectory>/.test(copy) ? ok('…into ${project.build.outputDirectory}/static') : bad('copy into ${project.build.outputDirectory}/static — Boot serves classpath:/static/** at /');
/<phase>(generate-resources|process-resources|compile|process-classes|prepare-package)<\/phase>/.test(copy) ? ok('…in a phase before package') : bad('bind the copy to a phase before package (prepare-package), or the jar is built without the files');

const yaml = read(path.join(apiDir, 'ledger-app/src/main/resources/application.yaml'));
/default:\s*['"]@activated\.profile@['"]/.test(noYamlComments(yaml)) ? ok("application.yaml: spring.profiles.default: '@activated.profile@' (quoted — @ cannot start a plain YAML scalar)") : bad("application.yaml needs spring.profiles.default: '@activated.profile@' (in quotes)");
const prod = noYamlComments(read(path.join(apiDir, 'ledger-app/src/main/resources/application-prod.yaml')));
if (!prod.trim()) bad('ledger-app/src/main/resources/application-prod.yaml missing');
else {
  /jdbc:h2:file:/.test(prod) && /MODE=PostgreSQL/.test(prod) ? ok('application-prod.yaml: file-based H2, still in PostgreSQL mode') : bad('application-prod.yaml must set spring.datasource.url to a jdbc:h2:file:… URL with the same MODE=PostgreSQL flags');
  /\$\{ledger\.data-dir(:[^}]*)?\}/.test(prod) ? ok('the database folder comes from ledger.data-dir') : bad('use ${ledger.data-dir:./data} in the datasource URL so the operator chooses the folder');
  /jwt-secret:\s*\$\{[A-Z_]+\}\s*$/m.test(prod) ? ok('the JWT secret comes from an environment variable, with no default') : bad('application-prod.yaml: ledger.security.jwt-secret: ${LEDGER_SECURITY_JWT_SECRET} (no fallback value)');
}

const spa = noComments(read(path.join(apiDir, 'ledger-app/src/main/java/dev/ledger/web/SpaForwardController.java')));
if (!spa) bad('ledger-app/src/main/java/dev/ledger/web/SpaForwardController.java missing');
else {
  /@Controller\b/.test(spa) && !/@RestController\b/.test(spa) ? ok('SpaForwardController is a @Controller (the return value is a view name)') : bad('SpaForwardController must be a plain @Controller — a @RestController would send the text "forward:/index.html" as the body');
  /["']forward:\/index\.html["']/.test(spa) ? ok('returns "forward:/index.html"') : bad('return "forward:/index.html"');
}
// Only line comments are stripped here: the matchers "/*.js" and "/media/**" look like block comments to a naive regex.
const security = read(path.join(apiDir, 'ledger-app/src/main/java/dev/ledger/security/SecurityConfig.java')).replace(/^\s*(\/\/|\*|\/\*\*).*$/gm, '');
/anyRequest\(\)\.authenticated\(\)/.test(security) ? ok('SecurityConfig still ends with anyRequest().authenticated()') : bad('keep anyRequest().authenticated() as the last rule — permit the SPA explicitly instead of opening everything');
/index\.html/.test(security) ? ok('the SPA files are permitted explicitly') : bad('permit the SPA: requestMatchers(HttpMethod.GET, "/", "/index.html", "/*.js", "/*.css", …).permitAll()');
existsSync(path.join(apiDir, 'ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java')) ? ok('NotifyGatewayController (the jar forwards /notify/** itself)') : bad('ledger-app/src/main/java/dev/ledger/notifications/NotifyGatewayController.java missing');

let pj = {}; try { pj = JSON.parse(read(path.join(apiDir, 'project.json'))); } catch { /* reported below */ }
const t = pj.targets?.['package-prod'];
if (!t) bad('apps/ledger-api/project.json needs a "package-prod" target');
else {
  /-Pprod\b/.test(JSON.stringify(t.options ?? {})) && /\bpackage\b/.test(JSON.stringify(t.options ?? {})) ? ok('package-prod runs ./mvnw -Pprod … package') : bad('package-prod must run ./mvnw … -Pprod … package');
  (t.dependsOn ?? []).some((d) => typeof d === 'object' && (d.projects ?? []).includes('ledger-web') && d.target === 'build') ? ok('dependsOn: [{ projects: ["ledger-web"], target: "build" }] — a cross-project task dependency') : bad('package-prod needs "dependsOn": [{ "projects": ["ledger-web"], "target": "build" }] so the bundle exists before Maven copies it');
}
console.log(failures === 0 ? '\nChecked: one Maven profile, one filtered property, one Spring profile, one jar.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
