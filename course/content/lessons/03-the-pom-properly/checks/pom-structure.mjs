// Lesson 01 check: inspect the REAL Maven model (via help:evaluate on the effective POM), not just the XML text.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { platformParentPom, platformParentInheritsBoot } from '../../../../../scripts/lib/pom-chain.mjs';

const apiDir = process.argv[2];
let failures = 0;
const ok = (msg) => console.log(`  ✔ ${msg}`);
const bad = (msg) => { failures++; console.log(`  ✘ ${msg}`); };

// -N = non-recursive: evaluate ONLY the POM we point at, not every module in the reactor.
function evaluate(expr, pomFile = 'pom.xml') {
  return execFileSync('./mvnw', ['-q', '-B', '-ntp', '-N', '-f', pomFile, 'help:evaluate', `-Dexpression=${expr}`, '-DforceStdout'], { cwd: apiDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

// Parent (aggregator) POM
const gid = evaluate('project.groupId');
const aid = evaluate('project.artifactId');
const ver = evaluate('project.version');
const pkg = evaluate('project.packaging');
const parentAid = evaluate('project.parent.artifactId');
const parentVer = evaluate('project.parent.version');
// NOTE: help:evaluate -Dexpression=java.version would return the JVM's system property, so read the declaration from the POM text.
const parentPomText = readFileSync(path.join(apiDir, 'pom.xml'), 'utf8');
const javaVersion = (parentPomText.match(/<java\.version>\s*([^<\s]+)\s*<\/java\.version>/) || [])[1] ?? '(missing)';
const release = evaluate('maven.compiler.release');
const modules = evaluate('project.modules');

gid === 'dev.ledger' ? ok(`groupId is dev.ledger`) : bad(`groupId should be dev.ledger, got "${gid}"`);
aid === 'ledger-api' ? ok(`artifactId is ledger-api`) : bad(`artifactId should be ledger-api, got "${aid}"`);
// Lesson 46 releases 1.0.0 and moves on to 1.1.0-SNAPSHOT; its marker is the project settings file. Until then the version is 0.1.0-SNAPSHOT.
const afterRelease = existsSync(path.join(apiDir, '.mvn', 'settings.xml'));
(afterRelease ? /^\d+\.\d+\.\d+-SNAPSHOT$/ : /^0\.1\.0-SNAPSHOT$/).test(ver) ? ok(`version is ${ver}`) : bad(`version should be 0.1.0-SNAPSHOT, got "${ver}"`);
pkg === 'pom' ? ok(`packaging is pom (an aggregator/parent builds no jar itself)`) : bad(`parent POM packaging should be "pom", got "${pkg}"`);
const viaPlatform = parentAid === 'ledger-parent' && platformParentInheritsBoot(apiDir); // lesson 47: Boot's parent is inherited THROUGH the platform parent
(parentAid === 'spring-boot-starter-parent' || viaPlatform) ? ok(viaPlatform ? 'inherits spring-boot-starter-parent through ledger-parent (lesson 47)' : `inherits spring-boot-starter-parent`) : bad(`parent should be spring-boot-starter-parent, got "${parentAid}"`);
(parentVer === '4.1.2' || viaPlatform) ? ok(`Spring Boot 4.1.2`) : bad(`spring-boot-starter-parent version should be 4.1.2, got "${parentVer}"`);
(javaVersion === '21' || /<java\.version>\s*21\s*<\/java\.version>/.test(platformParentPom(apiDir))) ? ok(`<java.version>21</java.version> is declared in the parent POM`) : bad(`parent POM should declare <java.version>21</java.version>, found "${javaVersion}"`);
release === '21' ? ok(`maven.compiler.release resolves to 21 (inherited from the starter parent via java.version)`) : bad(`maven.compiler.release should resolve to 21, got "${release}"`);
/ledger-app/.test(modules) ? ok(`modules include ledger-app`) : bad(`<modules> should list ledger-app, got "${modules}"`);

// Module POM: must inherit from our parent, not directly from Spring Boot
const modPom = 'ledger-app/pom.xml';
const mAid = evaluate('project.artifactId', modPom);
const mParent = evaluate('project.parent.artifactId', modPom);
const mPkg = evaluate('project.packaging', modPom);
const mGid = evaluate('project.groupId', modPom);
mAid === 'ledger-app' ? ok(`module artifactId is ledger-app`) : bad(`module artifactId should be ledger-app, got "${mAid}"`);
mParent === 'ledger-api' ? ok(`module's parent is dev.ledger:ledger-api (the family recipe card)`) : bad(`module parent should be ledger-api, got "${mParent}"`);
mPkg === 'jar' ? ok(`module packaging is jar`) : bad(`module packaging should be jar (the default), got "${mPkg}"`);
mGid === 'dev.ledger' ? ok(`module inherits groupId dev.ledger`) : bad(`module groupId should be inherited as dev.ledger, got "${mGid}"`);

// Wrapper pinned
const props = readFileSync(path.join(apiDir, '.mvn/wrapper/maven-wrapper.properties'), 'utf8');
/apache-maven-3\.9\.\d+/.test(props) ? ok(`Maven Wrapper pins Maven 3.9.x`) : bad(`maven-wrapper.properties should pin a Maven 3.9.x distribution`);

console.log(failures === 0 ? '\nChecked: the effective POM matches the lesson contract.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
