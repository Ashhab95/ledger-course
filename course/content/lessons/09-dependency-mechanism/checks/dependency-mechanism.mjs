// Lesson 09 check: read the REAL resolved tree and the REAL jar, not just the POM text.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const mvn = (...args) => execFileSync('./mvnw', ['-q', '-B', '-ntp', ...args], { cwd: apiDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// 1) verbose tree of ledger-app (reactor-aware with -am; each module writes target/deptree-verbose.txt)
mvn('-pl', 'ledger-app', '-am', 'dependency:tree', '-Dverbose', '-DoutputFile=target/deptree-verbose.txt');
const tree = readFileSync(path.join(apiDir, 'ledger-app/target/deptree-verbose.txt'), 'utf8');
/org\.apache\.commons:commons-text:jar:[\d.]+:compile/.test(tree) ? ok('commons-text is on the compile classpath (declared with an explicit version — Boot does not manage it)') : bad('commons-text missing from ledger-app\'s dependency tree');
const lang3 = tree.split('\n').find((l) => l.includes('org.apache.commons:commons-lang3:jar'));
if (!lang3) bad('commons-lang3 (transitive via commons-text) not found in the tree');
else {
  /commons-lang3:jar:3\.20\.0/.test(lang3) ? ok('commons-lang3 resolves to 3.20.0 — the version the Spring Boot BOM manages') : bad(`commons-lang3 should resolve to the BOM-managed 3.20.0, got: ${lang3.trim()}`);
  /version managed from/.test(lang3) ? ok(`verbose tree says so explicitly: "${lang3.trim().replace(/^[\s|+\\-]+/, '')}"`) : console.log('  ℹ no "(version managed from …)" note: commons-text already asked for the managed version');
}
/com\.google\.guava:guava:jar:[\d.]+-jre:compile/.test(tree) ? ok('Guava resolved on the compile classpath with a version supplied by the imported guava-bom') : bad('Guava missing or has no resolved version');
!/j2objc-annotations/.test(tree.split('\n').filter((l) => !/omitted/.test(l)).join('\n')) ? ok('j2objc-annotations is excluded (annotation-only artifact, not needed)') : bad('j2objc-annotations still resolves — add <exclusions> on the guava dependency in ledger-core');

// 2) POM shape
const parent = readFileSync(path.join(apiDir, 'pom.xml'), 'utf8');
/<artifactId>guava-bom<\/artifactId>\s*<version>[^<]+<\/version>\s*<type>pom<\/type>\s*<scope>import<\/scope>/.test(parent) ? ok('parent imports guava-bom (type pom, scope import) in dependencyManagement') : bad('import com.google.guava:guava-bom in the parent dependencyManagement with <type>pom</type><scope>import</scope>');
const core = readFileSync(path.join(apiDir, 'ledger-core/pom.xml'), 'utf8');
/<artifactId>guava<\/artifactId>\s*(?:<exclusions>|<\/dependency>)/.test(core) || /<artifactId>guava<\/artifactId>\s*<exclusions>/.test(core) ? ok('ledger-core declares guava without a version (the BOM decides)') : bad('declare com.google.guava:guava in ledger-core with NO <version> — the imported BOM provides it');
/<artifactId>commons-text<\/artifactId>\s*<version>[\d.]+<\/version>/.test(core) ? ok('ledger-core gives commons-text an explicit version (nobody manages it)') : bad('commons-text needs an explicit <version> in ledger-core — it is not in any BOM you import');

// 3) scopes → what ships in the jar
mvn('-DskipTests', 'package');
// The jar is named after the project version (0.1.0-SNAPSHOT until lesson 46 changes it): read it from the parent POM.
const projectVersion = (parent.match(/<artifactId>ledger-api<\/artifactId>\s*<version>([^<]+)<\/version>/) ?? [])[1] ?? '0.1.0-SNAPSHOT';
const jar = path.join(apiDir, `ledger-app/target/ledger-app-${projectVersion}.jar`);
const lib = execFileSync('unzip', ['-Z1', jar], { encoding: 'utf8' }).split('\n').filter((l) => l.startsWith('BOOT-INF/lib/'));
lib.some((l) => /commons-text-/.test(l)) ? ok('BOOT-INF/lib contains commons-text (compile scope ships)') : bad('commons-text jar missing from BOOT-INF/lib');
const leaked = lib.filter((l) => /junit-jupiter|mockito-core|assertj-core/.test(l));
leaked.length === 0 ? ok('no test-scoped jars (junit/mockito/assertj) leaked into BOOT-INF/lib') : bad(`test-scoped jars leaked into the runtime jar: ${leaked.join(', ')}`);
!lib.some((l) => /j2objc-annotations/.test(l)) ? ok('excluded artifact is absent from the jar too') : bad('j2objc-annotations ended up in BOOT-INF/lib');

console.log(failures === 0 ? '\nChecked: scopes, transitives, BOM management and exclusions behave as the lesson describes.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
