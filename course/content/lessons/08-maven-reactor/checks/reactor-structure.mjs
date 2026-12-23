// Lesson 08 check: the reactor is shaped right (asks Maven for the model, reads the POMs for the rest).
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { platformParentPom, platformParentInheritsBoot } from '../../../../../scripts/lib/pom-chain.mjs';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const evaluate = (expr, pom = 'pom.xml') => execFileSync('./mvnw', ['-q','-B','-ntp','-N','-f',pom,'help:evaluate',`-Dexpression=${expr}`,'-DforceStdout'], { cwd: apiDir, encoding: 'utf8', stdio: ['ignore','pipe','ignore'] }).trim();

const modules = evaluate('project.modules');
/ledger-core[\s\S]*ledger-app/.test(modules) ? ok('parent lists modules ledger-core, ledger-app (Maven orders the reactor by dependencies anyway)') : bad(`parent <modules> should list ledger-core and ledger-app, got: ${modules}`);

for (const m of ['ledger-core', 'ledger-app']) existsSync(path.join(apiDir, m, 'pom.xml')) ? ok(`${m}/pom.xml exists`) : bad(`${m}/pom.xml is missing`);

const appPom = readFileSync(path.join(apiDir, 'ledger-app/pom.xml'), 'utf8');
/<artifactId>ledger-core<\/artifactId>\s*(?!<version>)/.test(appPom) && !/<artifactId>ledger-core<\/artifactId>\s*<version>/.test(appPom) ? ok('ledger-app depends on ledger-core WITHOUT a version (managed by the parent)') : bad('ledger-app should declare dev.ledger:ledger-core with no <version> — manage it in the parent dependencyManagement');

const parentPom = readFileSync(path.join(apiDir, 'pom.xml'), 'utf8');
/<dependencyManagement>[\s\S]*<artifactId>ledger-core<\/artifactId>\s*<version>\$\{project\.version\}<\/version>/.test(parentPom) ? ok('parent dependencyManagement pins ledger-core to ${project.version}') : bad('add ledger-core to the parent <dependencyManagement> with <version>${project.version}</version>');

const corePom = existsSync(path.join(apiDir, 'ledger-core/pom.xml')) ? readFileSync(path.join(apiDir, 'ledger-core/pom.xml'), 'utf8') : '';
/<spring-boot\.run\.skip>true<\/spring-boot\.run\.skip>/.test(corePom) ? ok('ledger-core sets spring-boot.run.skip=true (belt) …') : bad('set <spring-boot.run.skip>true</spring-boot.run.skip> in ledger-core/pom.xml properties');
/<pluginManagement>[\s\S]*<artifactId>spring-boot-maven-plugin<\/artifactId>[\s\S]*?<skip>true<\/skip>/.test(parentPom + platformParentPom(apiDir)) ? ok('… and the parent\'s pluginManagement skips the Boot plugin for every module by default (braces): `-am` also selects the parent, which has no main class') : bad('in the parent <build><pluginManagement>, configure spring-boot-maven-plugin with <skip>true</skip> — `./mvnw -pl ledger-app -am spring-boot:run` selects the parent and ledger-core too');
/<artifactId>spring-boot-maven-plugin<\/artifactId>[\s\S]*?<skip>false<\/skip>/.test(appPom) ? ok('ledger-app switches the Boot plugin back on (<skip>false</skip>) — it is THE application') : bad('ledger-app/pom.xml: add <skip>false</skip> to the spring-boot-maven-plugin <configuration> so run and repackage happen for the app');
!/<artifactId>spring-boot-starter-webmvc<\/artifactId>/.test(corePom) ? ok('ledger-core has no web dependency (domain stays HTTP-free)') : bad('ledger-core must not depend on spring-boot-starter-webmvc — controllers belong in ledger-app');

const svcCore = existsSync(path.join(apiDir, 'ledger-core/src/main/java/dev/ledger/account/AccountService.java'));
const svcApp = existsSync(path.join(apiDir, 'ledger-app/src/main/java/dev/ledger/account/AccountService.java'));
svcCore && !svcApp ? ok('AccountService lives in ledger-core only') : bad('move AccountService (and the domain) into ledger-core/src/main/java/dev/ledger/account');
existsSync(path.join(apiDir, 'ledger-core/src/test/java/dev/ledger/account/AccountServiceTest.java')) ? ok('AccountServiceTest moved with the code into ledger-core') : bad('move AccountServiceTest into ledger-core/src/test/java/dev/ledger/account');

const projectJson = JSON.parse(readFileSync(path.join(apiDir, 'project.json'), 'utf8'));
const serve = projectJson.targets?.serve?.options?.command ?? '';
/-pl ledger-app -am spring-boot:run/.test(serve) ? ok('ledger-api:serve runs `-pl ledger-app -am spring-boot:run`') : bad(`project.json serve should run ./mvnw -pl ledger-app -am spring-boot:run (got: ${serve})`);

console.log(failures === 0 ? '\nChecked: the reactor is split correctly.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
