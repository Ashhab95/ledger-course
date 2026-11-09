// Lesson 02 check: the packaged jar must be a Spring Boot "fat" jar (repackaged), containing our main class.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const jar = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };

if (!existsSync(jar)) { bad(`jar not found at ${jar} — did "./mvnw package" run for ledger-app?`); process.exit(1); }
const listing = execFileSync('unzip', ['-Z1', jar], { encoding: 'utf8' });
const manifest = execFileSync('unzip', ['-p', jar, 'META-INF/MANIFEST.MF'], { encoding: 'utf8' });

listing.includes('BOOT-INF/classes/dev/ledger/LedgerApplication.class') ? ok('contains BOOT-INF/classes/dev/ledger/LedgerApplication.class') : bad('LedgerApplication.class not found under BOOT-INF/classes/dev/ledger/ (is the main class in package dev.ledger?)');
/BOOT-INF\/lib\/spring-webmvc-[\d.]+\.jar/.test(listing) ? ok('bundles its dependencies under BOOT-INF/lib (spring-webmvc present)') : bad('BOOT-INF/lib/spring-webmvc-*.jar missing — not a repackaged Boot jar, or the webmvc starter is missing');
/Main-Class: org\.springframework\.boot\.loader\.launch\.JarLauncher/.test(manifest) ? ok('MANIFEST Main-Class is Spring Boot\'s JarLauncher (so "java -jar" works)') : bad('MANIFEST Main-Class should be org.springframework.boot.loader.launch.JarLauncher — did spring-boot-maven-plugin repackage run?');
/Start-Class: dev\.ledger\.LedgerApplication/.test(manifest) ? ok('MANIFEST Start-Class is dev.ledger.LedgerApplication') : bad('MANIFEST Start-Class should be dev.ledger.LedgerApplication');

console.log(failures === 0 ? '\nChecked: ledger-app-0.1.0-SNAPSHOT.jar is an executable Spring Boot jar.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
