// Lesson 10 check: the three deliberate breaks are repaired, and (when the learner has written the lab's
// TROUBLESHOOTING.md) the .mvn config files and the write-up exist with the expected content.
//
// Lesson 10 lives on a side branch from lesson-09-solution, so later lessons never carry TROUBLESHOOTING.md or the
// lab's .mvn/maven.config. The POM assertions below are therefore unconditional (they hold at every later lesson),
// while the TROUBLESHOOTING.md / .mvn assertions run only when apps/ledger-api/TROUBLESHOOTING.md is present.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { platformParentPom, platformParentInheritsBoot } from '../../../../../scripts/lib/pom-chain.mjs';

const apiDir = process.argv[2];
let failures = 0;
const ok = (m) => console.log(`  ✔ ${m}`);
const bad = (m) => { failures++; console.log(`  ✘ ${m}`); };
const info = (m) => console.log(`  ℹ ${m}`);
const read = (rel) => (existsSync(path.join(apiDir, rel)) ? readFileSync(path.join(apiDir, rel), 'utf8') : null);

// --- 1) Break (a): the parent version. Read the <parent> block of the parent POM, not any other <version>. ---
const parentPom = read('pom.xml');
if (parentPom === null) bad('apps/ledger-api/pom.xml is missing');
else {
  const parentBlock = (parentPom.match(/<parent>([\s\S]*?)<\/parent>/) || [])[1] ?? '';
  const parentVersion = (parentBlock.match(/<version>\s*([^<\s]+)\s*<\/version>/) || [])[1] ?? '(none)';
  (/spring-boot-starter-parent/.test(parentBlock) && parentVersion === '4.1.2') || platformParentInheritsBoot(apiDir) /* lesson 47: through ledger-parent */
    ? ok('parent POM inherits spring-boot-starter-parent 4.1.2 (a version that exists on Maven Central)')
    : bad(`parent POM should inherit org.springframework.boot:spring-boot-starter-parent:4.1.2, found version "${parentVersion}" — "Non-resolvable parent POM" means Maven could not download the parent you named`);

  // --- 2) Break (c): the module list. ---
  const modulesBlock = (parentPom.match(/<modules>([\s\S]*?)<\/modules>/) || [])[1] ?? '';
  const modules = [...modulesBlock.matchAll(/<module>\s*([^<\s]+)\s*<\/module>/g)].map((m) => m[1]);
  modules.includes('ledger-core') ? ok('<modules> lists ledger-core') : bad(`<modules> should list ledger-core, got [${modules.join(', ')}]`);
  modules.includes('ledger-app')
    ? ok('<modules> lists ledger-app (so `-pl ledger-app` can find it in the reactor)')
    // the lab is about DIAGNOSING: name the symptom to look for, not the edit (the hints carry the answer)
    : bad('break (a) is still there: a build that selects a module with -pl stops with "Could not find the selected project in the reactor" — read that first error line and find which POM decides what is in the reactor');
}

// --- 3) Break (b): the commons-text version in ledger-core. ---
const corePom = read('ledger-core/pom.xml');
if (corePom === null) bad('apps/ledger-api/ledger-core/pom.xml is missing');
else {
  const ctVersion = (corePom.match(/<artifactId>commons-text<\/artifactId>\s*<version>\s*([^<\s]+)\s*<\/version>/) || [])[1] ?? '(none)';
  ctVersion === '1.15.0'
    ? ok('ledger-core declares org.apache.commons:commons-text 1.15.0 (a release that exists)')
    : bad('break (b) is still there: the build of ledger-core stops with "Could not resolve dependencies …" — the first [ERROR] line names the artifact Maven could not find; work out why it cannot exist');
}

// --- 4) The write-up and the .mvn configuration: only when the lab's TROUBLESHOOTING.md exists. ---
const troubleshooting = read('TROUBLESHOOTING.md');
if (troubleshooting === null) {
  info('apps/ledger-api/TROUBLESHOOTING.md not present — skipping the write-up and .mvn/maven.config, .mvn/jvm.config assertions (lesson 10 lives on a side branch; later lessons do not carry them)');
} else {
  const mavenConfig = read('.mvn/maven.config') ?? '';
  const configLines = mavenConfig.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  configLines.includes('--batch-mode') ? ok('.mvn/maven.config contains --batch-mode (one argument per line)') : bad('.mvn/maven.config should contain the line --batch-mode');
  configLines.includes('--fail-at-end') ? ok('.mvn/maven.config contains --fail-at-end') : bad('.mvn/maven.config should contain the line --fail-at-end');
  configLines.includes('--no-transfer-progress') ? ok('.mvn/maven.config still contains --no-transfer-progress') : info('.mvn/maven.config does not contain --no-transfer-progress (optional, but the lesson keeps it)');
  const badLines = configLines.filter((l) => /\s/.test(l));
  badLines.length === 0 ? ok('every maven.config line is a single argument') : bad(`maven.config lines must hold ONE argument each (Maven reads the file line by line), found: ${badLines.map((l) => `"${l}"`).join(', ')}`);

  const jvmConfig = read('.mvn/jvm.config');
  jvmConfig !== null && jvmConfig.trim().length > 0 ? ok(`.mvn/jvm.config exists (${jvmConfig.trim().split(/\s+/).join(' ')})`) : bad('.mvn/jvm.config should exist and hold JVM options for the Maven process, e.g. -Xmx1g');

  const text = troubleshooting.toLowerCase();
  const phrases = [
    ['non-resolvable parent pom', 'the parent-POM symptom ("Non-resolvable parent POM")'],
    ['could not resolve', 'the dependency symptom ("Could not resolve dependencies …")'],
    ['could not find the selected project', 'the reactor symptom ("Could not find the selected project in the reactor")'],
    ['-x', 'the -X debug flag'],
    ['-u', 'the -U force-update flag'],
    ['effective-pom', 'help:effective-pom'],
    ['dependency:tree', 'dependency:tree'],
  ];
  for (const [needle, label] of phrases) {
    text.includes(needle) ? ok(`TROUBLESHOOTING.md mentions ${label}`) : bad(`TROUBLESHOOTING.md should mention ${label}`);
  }
  /\|.*\|.*\|.*\|/.test(troubleshooting) ? ok('TROUBLESHOOTING.md is laid out as a table (symptom | command | cause | fix)') : bad('write TROUBLESHOOTING.md as a Markdown table: Symptom | Diagnostic command | Cause | Fix');
}

console.log(failures === 0 ? '\nChecked: the reactor is repaired and the lab artefacts are in shape.' : `\n${failures} problem(s) found.`);
process.exit(failures === 0 ? 0 : 1);
