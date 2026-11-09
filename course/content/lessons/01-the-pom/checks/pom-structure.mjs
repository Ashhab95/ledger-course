// Lesson 01 check: inspect the REAL Maven model (via help:evaluate on the effective POM), not just the XML text.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const apiDir = process.argv[2];
let failures = 0;
const ok = (msg) => console.log(`  ✔ ${msg}`);
const bad = (msg) => { failures++; console.log(`  ✘ ${msg}`); };

function evaluate(expr, cwd = apiDir, extra = []) {
  return execFileSync('./mvnw', ['-q', '-B', '-ntp', 'help:evaluate', `-Dexpression=${expr}`, '-DforceStdout', ...extra], { cwd, encoding: 'utf8' }).trim();
}

// Parent (aggregator) POM
const gid = evaluate('project.groupId');
const aid = evaluate('project.artifactId');
const ver = evaluate('project.version');
const pkg = evaluate('project.packaging');
const parentAid = evaluate('project.parent.artifactId');
const parentVer = evaluate('project.parent.version');
const javaVersion = evaluate('java.version');
const release = evaluate('maven.compiler.release');
const modules = evaluate('project.modules');

gid === 'dev.ledger' ? ok(`groupId is dev.ledger`) : bad(`groupId should be dev.ledger, got "${gid}"`);
aid === 'ledger-api' ? ok(`artifactId is ledger-api`) : bad(`artifactId should be ledger-api, got "${aid}"`);
/^0\.1\.0-SNAPSHOT$/.test(ver) ? ok(`version is 0.1.0-SNAPSHOT`) : bad(`version should be 0.1.0-SNAPSHOT, got "${ver}"`);
pkg === 'pom' ? ok(`packaging is pom (an aggregator/parent builds no jar itself)`) : bad(`parent POM packaging should be "pom", got "${pkg}"`);
parentAid === 'spring-boot-starter-parent' ? ok(`inherits spring-boot-starter-parent`) : bad(`parent should be spring-boot-starter-parent, got "${parentAid}"`);
parentVer === '4.1.2' ? ok(`Spring Boot 4.1.2`) : bad(`spring-boot-starter-parent version should be 4.1.2, got "${parentVer}"`);
javaVersion === '21' ? ok(`java.version property is 21`) : bad(`<java.version> should be 21, got "${javaVersion}"`);
release === '21' ? ok(`maven.compiler.release resolves to 21 (inherited from the starter parent via java.version)`) : bad(`maven.compiler.release should resolve to 21, got "${release}"`);
/ledger-app/.test(modules) ? ok(`modules include ledger-app`) : bad(`<modules> should list ledger-app, got "${modules}"`);

// Module POM: must inherit from our parent, not directly from Spring Boot
const modDir = path.join(apiDir, 'ledger-app');
const mAid = evaluate('project.artifactId', modDir);
const mParent = evaluate('project.parent.artifactId', modDir);
const mPkg = evaluate('project.packaging', modDir);
const mGid = evaluate('project.groupId', modDir);
mAid === 'ledger-app' ? ok(`module artifactId is ledger-app`) : bad(`module artifactId should be ledger-app, got "${mAid}"`);
mParent === 'ledger-api' ? ok(`module's parent is dev.ledger:ledger-api (the family recipe card)`) : bad(`module parent should be ledger-api, got "${mParent}"`);
mPkg === 'jar' ? ok(`module packaging is jar`) : bad(`module packaging should be jar (the default), got "${mPkg}"`);
mGid === 'dev.ledger' ? ok(`module inherits groupId dev.ledger`) : bad(`module groupId should be inherited as dev.ledger, got "${mGid}"`);

// Wrapper pinned
const props = readFileSync(path.join(apiDir, '.mvn/wrapper/maven-wrapper.properties'), 'utf8');
/apache-maven-3\.9\.\d+/.test(props) ? ok(`Maven Wrapper pins Maven 3.9.x`) : bad(`maven-wrapper.properties should pin a Maven 3.9.x distribution`);

console.log(failures === 0 ? '\nChecked: the effective POM matches the lesson contract.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
