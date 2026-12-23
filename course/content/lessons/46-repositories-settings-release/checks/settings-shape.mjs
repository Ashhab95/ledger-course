// Lesson 46 check (structure): project settings with a mirror, wired through .mvn/maven.config, and the versions after the release.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { platformParentPom, platformParentInheritsBoot } from '../../../../../scripts/lib/pom-chain.mjs';

const apiDir = process.argv[2];
const repoDir = path.resolve(apiDir, '../..');
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const read = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '');
const noXmlComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

const settings = noXmlComments(read(path.join(apiDir, '.mvn/settings.xml')));
if (!settings) bad('apps/ledger-api/.mvn/settings.xml missing');
else {
  /<settings[\s>]/.test(settings) ? ok('.mvn/settings.xml is a <settings> document') : bad('.mvn/settings.xml must have a <settings> root element');
  const mirror = settings.match(/<mirror>[\s\S]*?<\/mirror>/)?.[0] ?? '';
  /<mirrorOf>\s*central\s*<\/mirrorOf>/.test(mirror) ? ok('a mirror with <mirrorOf>central</mirrorOf>') : bad('declare <mirrors><mirror>…<mirrorOf>central</mirrorOf></mirror></mirrors>');
  /<id>\s*[\w.-]+\s*<\/id>/.test(mirror) && /<url>\s*https:\/\/[^<]+<\/url>/.test(mirror) ? ok('the mirror has an id and an https URL') : bad('the mirror needs an <id> and an https <url>');
  !/<password>|<privateKey>/.test(settings) ? ok('no credentials in the committed settings file') : bad('never commit credentials: remove <password>/<privateKey> from .mvn/settings.xml (they belong in ~/.m2/settings.xml)');
}
const config = read(path.join(apiDir, '.mvn/maven.config'));
const args = config.split(/\s+/).filter(Boolean);
const i = args.findIndex((a) => a === '-s' || a === '--settings');
i >= 0 && /(^|\/)\.mvn\/settings\.xml$/.test(args[i + 1] ?? '') ? ok('.mvn/maven.config: -s .mvn/settings.xml') : bad('.mvn/maven.config must contain the two lines "-s" and ".mvn/settings.xml" (one argument per line)');
/^-s\s*$/m.test(config) || /^--settings\s*$/m.test(config) ? ok('one argument per line (Maven 3.9 reads maven.config line by line)') : bad('put -s and its value on separate lines in .mvn/maven.config');

const version = (file, re) => (noXmlComments(read(path.join(apiDir, file))).match(re) ?? [])[1];
const parentVersion = version('pom.xml', /<artifactId>ledger-api<\/artifactId>\s*<version>([^<]+)<\/version>/);
parentVersion === '1.1.0-SNAPSHOT' ? ok('parent POM: 1.1.0-SNAPSHOT') : bad(`apps/ledger-api/pom.xml should be at 1.1.0-SNAPSHOT after the release (found ${parentVersion}) — ./mvnw versions:set -DnewVersion=1.1.0-SNAPSHOT`);
for (const module of ['ledger-contract', 'ledger-core', 'ledger-app']) {
  const v = version(`${module}/pom.xml`, /<parent>[\s\S]*?<artifactId>ledger-api<\/artifactId>\s*<version>([^<]+)<\/version>/);
  v === '1.1.0-SNAPSHOT' ? ok(`${module}: parent reference 1.1.0-SNAPSHOT`) : bad(`${module}/pom.xml still points at parent version ${v} — versions:set updates all modules when run from apps/ledger-api`);
}
!['pom.xml', 'ledger-contract/pom.xml', 'ledger-core/pom.xml', 'ledger-app/pom.xml'].some((f) => existsSync(path.join(apiDir, `${f}.versionsBackup`))) ? ok('no pom.xml.versionsBackup files left behind') : bad('delete the pom.xml.versionsBackup files (./mvnw versions:commit, or use -DgenerateBackupPoms=false)');
/<maven\.install\.skip>\s*true\s*<\/maven\.install\.skip>/.test(noXmlComments(read(path.join(apiDir, 'pom.xml'))) + platformParentPom(apiDir)) ? ok('parent POM: maven.install.skip = true (deploy passes through install without writing Ledger into ~/.m2)') : bad('add <maven.install.skip>true</maven.install.skip> to the parent POM properties');

const readme = read(path.join(repoDir, 'README.md'));
for (const [what, re] of [['the three serve commands', /nx serve notifications[\s\S]*nx serve ledger-api[\s\S]*nx serve ledger-web|nx serve ledger-web[\s\S]*nx serve ledger-api/], ['package-prod', /package-prod/], ['running the jar', /java\s+-jar/], ['the deploy command', /altDeploymentRepository/]]) re.test(readme) ? ok(`README.md documents ${what}`) : bad(`README.md should document ${what} — it is the finished app's manual`);
console.log(failures === 0 ? '\nChecked: settings, versions, and a README someone else could follow.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
