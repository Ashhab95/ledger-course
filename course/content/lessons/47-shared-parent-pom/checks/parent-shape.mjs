// Lesson 47 check (structure): a shared parent POM that lives outside the services' reactor, is published to a
// repository, and is inherited by coordinates. Global across later lessons (they add services that inherit it too).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const repoDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const p = (...s) => path.join(repoDir, ...s);
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const xml = (f) => read(f).replace(/<!--[\s\S]*?-->/g, '');
const tag = (s, name) => (s.match(new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`)) ?? [])[1];

// 1. The parent itself.
const parentFile = p('platform/ledger-parent/pom.xml');
const parent = xml(parentFile);
if (!parent) { bad('platform/ledger-parent/pom.xml missing'); }
const ownHead = parent.replace(/<parent>[\s\S]*?<\/parent>/, '');
const parentBlock = parent.match(/<parent>[\s\S]*?<\/parent>/)?.[0] ?? '';
const [g, a, v] = [tag(ownHead, 'groupId'), tag(ownHead, 'artifactId'), tag(ownHead, 'version')];
g === 'dev.ledger-platform' && a === 'ledger-parent' ? ok('coordinates dev.ledger-platform:ledger-parent') : bad(`the parent's coordinates must be dev.ledger-platform:ledger-parent (found ${g}:${a}) — a groupId of its own keeps it apart from the services' dev.ledger artifacts`);
tag(ownHead, 'packaging') === 'pom' ? ok('packaging pom') : bad('a parent POM has <packaging>pom</packaging>');
/^\d+\.\d+\.\d+$/.test(v ?? '') ? ok(`version ${v} (a release, its own version line)`) : bad(`the parent's version should be a release like 1.1.0 (found ${v})`);
tag(parentBlock, 'artifactId') === 'spring-boot-starter-parent' && tag(parentBlock, 'version') === '4.1.2' ? ok('it inherits spring-boot-starter-parent 4.1.2 (Boot\'s management flows through it)') : bad('ledger-parent must itself inherit org.springframework.boot:spring-boot-starter-parent:4.1.2');
/<java\.version>21<\/java\.version>/.test(parent) ? ok('java.version 21 is decided in the parent') : bad('declare <java.version>21</java.version> in ledger-parent');
/<openapi-generator\.version>[^<]+<\/openapi-generator\.version>/.test(parent) && /<pluginManagement>[\s\S]*openapi-generator-maven-plugin[\s\S]*<\/pluginManagement>/.test(parent) ? ok('openapi-generator: version property + pluginManagement entry') : bad('manage openapi-generator-maven-plugin in ledger-parent (property + <pluginManagement>)');
/<maven\.install\.skip>\s*true\s*<\/maven\.install\.skip>/.test(parent) ? ok('maven.install.skip = true for every service') : bad('move <maven.install.skip>true</maven.install.skip> into ledger-parent');
const plugins = parent.replace(/<pluginManagement>[\s\S]*?<\/pluginManagement>/, '');
/maven-enforcer-plugin[\s\S]*requireJavaVersion/.test(plugins) ? ok('the enforcer rule is under <build><plugins> (it RUNS in every child, it is not only managed)') : bad('declare the maven-enforcer-plugin execution with requireJavaVersion under <build><plugins> of ledger-parent');
/requireMavenVersion/.test(plugins) ? ok('1.1.0\'s new rule requireMavenVersion is there') : bad('release 1.1.0 adds a <requireMavenVersion> rule to the enforcer execution');
!/<modules>/.test(parent) ? ok('no <modules>: a parent is not an aggregator') : bad('ledger-parent must not list <modules>');

// 2. The repository it is published to.
const repoArtifact = p('platform/repo/dev/ledger-platform/ledger-parent');
const published = existsSync(repoArtifact) ? readdirSync(repoArtifact).filter((d) => /^\d/.test(d)).sort() : [];
['1.0.0', '1.1.0'].every((x) => published.includes(x) && existsSync(path.join(repoArtifact, x, `ledger-parent-${x}.pom`))) ? ok(`platform/repo holds the published versions: ${published.join(', ')}`) : bad(`platform/repo must contain ledger-parent 1.0.0 and 1.1.0 (found: ${published.join(', ') || 'nothing'}) — deploy each release with -DaltDeploymentRepository=ledger-platform::file:../repo`);
!published.some((x) => /SNAPSHOT/.test(x)) ? ok('no SNAPSHOT of the parent is published') : bad('remove the SNAPSHOT parent from platform/repo: services inherit releases');
if (v && existsSync(path.join(repoArtifact, v, `ledger-parent-${v}.pom`))) {
  read(path.join(repoArtifact, v, `ledger-parent-${v}.pom`)) === read(parentFile) ? ok(`the published ${v} POM is identical to platform/ledger-parent/pom.xml (a release is never edited under the same version)`) : bad(`platform/ledger-parent/pom.xml differs from the published ledger-parent-${v}.pom — a change to the parent needs a NEW version (versions:set), then deploy`);
} else if (v) bad(`ledger-parent ${v} is not published in platform/repo — run the deploy`);

// 3. The service reactor inherits it by coordinates.
const api = xml(p('apps/ledger-api/pom.xml'));
const apiParent = api.match(/<parent>[\s\S]*?<\/parent>/)?.[0] ?? '';
tag(apiParent, 'groupId') === 'dev.ledger-platform' && tag(apiParent, 'artifactId') === 'ledger-parent' ? ok('apps/ledger-api/pom.xml: parent is dev.ledger-platform:ledger-parent') : bad('apps/ledger-api/pom.xml must name dev.ledger-platform:ledger-parent as its <parent>');
published.includes(tag(apiParent, 'version')) && tag(apiParent, 'version') !== '1.0.0' ? ok(`…version ${tag(apiParent, 'version')} (adopted with versions:update-parent)`) : bad(`the reactor should inherit a published parent newer than 1.0.0 (found ${tag(apiParent, 'version')}) — ./mvnw -N versions:update-parent`);
/<relativePath\s*\/>|<relativePath>\s*<\/relativePath>/.test(apiParent) ? ok('<relativePath/> is empty: resolved from the repository, never from disk') : bad('give the <parent> an empty <relativePath/> — otherwise Maven looks for ../pom.xml first');
const apiOwn = api.replace(/<parent>[\s\S]*?<\/parent>/, '');
!/<java\.version>/.test(apiOwn) && !/<openapi-generator\.version>/.test(apiOwn) && !/<maven\.install\.skip>/.test(apiOwn) ? ok('the reactor POM no longer repeats java.version / openapi-generator.version / maven.install.skip') : bad('delete from apps/ledger-api/pom.xml what ledger-parent now provides: <java.version>, <openapi-generator.version>, <maven.install.skip>');
!/maven-enforcer-plugin/.test(apiOwn) ? ok('…nor the enforcer execution') : bad('delete the maven-enforcer-plugin execution from apps/ledger-api/pom.xml — it is inherited');
!/<module>[^<]*platform/.test(api) && !/<module>[^<]*ledger-parent/.test(xml(p('pom.xml'))) ? ok('ledger-parent is not a module of the services\' reactor (nor of the workspace aggregator)') : bad('do not add ledger-parent as a <module>: it is built and published on its own');

// 4. Settings: WHERE the repository lives is a fact about the machine, so it is declared in settings, not in the POM
//    (a <repository> in the POM would also be consulted for the parent on Maven 3.9, and would hard-code the location).
for (const [file, url] of [['apps/ledger-api/.mvn/settings.xml', 'file:../../platform/repo'], ['.mvn/settings.xml', 'file:platform/repo']]) {
  const s = xml(p(file));
  s.includes(`<url>${url}</url>`) && /<activeProfile>/.test(s) ? ok(`${file}: repository ${url} in an active profile`) : bad(`${file} must declare a repository with <url>${url}</url> inside a profile listed under <activeProfiles>`);
}
/(^|\n)-s\s*\n\.mvn\/settings\.xml/.test(read(p('.mvn/maven.config'))) ? ok('.mvn/maven.config at the workspace root passes those settings (Nx\'s Maven analyzer starts there)') : bad('the workspace root needs .mvn/maven.config with "-s" and ".mvn/settings.xml" — without it every nx command fails on a machine that has not cached the parent yet');
existsSync(p('platform/ledger-parent/.mvn')) ? ok('platform/ledger-parent has its own .mvn folder (it does not pick up the workspace root\'s maven.config)') : bad('create platform/ledger-parent/.mvn/maven.config — otherwise Maven walks up to the workspace root\'s .mvn and looks for a settings file that is not there');

// 5. Nx.
try {
  const affected = JSON.parse(execFileSync('npx', ['nx', 'show', 'projects', '--affected', '--files=platform/ledger-parent/pom.xml', '--json'], { cwd: repoDir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, NX_DAEMON: 'false' } }).toString());
  affected.includes('ledger-parent') && affected.includes('ledger-api') ? ok('nx: editing the parent affects ledger-parent and ledger-api (the dependency is declared, Nx cannot see into a repository-resolved parent)') : bad(`nx show projects --affected --files=platform/ledger-parent/pom.xml should list ledger-parent and ledger-api (got ${affected.join(', ')}) — add a project.json under platform/ and "ledger-parent" to ledger-api's implicitDependencies`);
  !affected.includes('ledger-web') && !affected.includes('notifications') ? ok('…and leaves ledger-web and notifications alone') : bad('a parent POM change must not affect ledger-web or notifications');
} catch (e) { bad(`nx show projects --affected failed: ${String(e.stderr ?? e.message).trim().split('\n').pop()}`); }
console.log(failures === 0 ? '\nChecked: one parent, published twice, inherited by coordinates.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
